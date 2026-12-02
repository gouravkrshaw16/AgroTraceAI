import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agriculturalBatches,
  crops,
  farms,
  notifications,
  pesticideApplications,
  pesticideLabels,
  pesticides,
} from '../../../src/db/schema.ts';
import { calculatePhiStatus } from '../../../src/lib/compliance.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import {
  parseIsoDate,
  parsePositiveInt,
  parsePositiveNumber,
  sanitizeOptionalText,
  sanitizeRequiredText,
} from '../middleware/validate.ts';
import { ensureSeedData, logAudit } from '../services/seedService.ts';

const router = Router();

router.get('/sprays', requireAuth, requireRole('FARMER', 'EXPORTER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const isFarmer = req.user!.role === 'FARMER';
    const sprayRows = isFarmer
      ? await db
          .select()
          .from(pesticideApplications)
          .where(eq(pesticideApplications.farmerId, req.user!.id))
          .orderBy(desc(pesticideApplications.applicationDate), desc(pesticideApplications.id))
      : await db
          .select()
          .from(pesticideApplications)
          .orderBy(desc(pesticideApplications.applicationDate), desc(pesticideApplications.id));

    const batchRows = await db.select().from(agriculturalBatches);
    const farmRows = await db.select().from(farms);
    const cropRows = await db.select().from(crops);

    const today = new Date().toISOString().slice(0, 10);
    const enriched = sprayRows.map((s) => {
      const batch = batchRows.find((b) => b.id === s.batchId);
      const farm = farmRows.find((f) => f.id === s.farmId);
      const crop = cropRows.find((c) => c.id === batch?.cropId);
      const phi = calculatePhiStatus(s.applicationDate, s.phiDaysApplied, today);
      return {
        ...s,
        batchCode: batch?.batchCode || 'N/A',
        cropName: crop?.name || 'Ginger',
        farmName: farm?.name || 'Odisha Farm',
        district: farm?.district || 'Kandhamal',
        phiStatus: phi,
      };
    });

    return res.json({ sprays: enriched });
  } catch (error) {
    return next(error);
  }
});

router.get('/sprays/:id', requireAuth, requireRole('FARMER', 'EXPORTER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid spray record ID.' });
    }

    const [spray] = await db
      .select()
      .from(pesticideApplications)
      .where(eq(pesticideApplications.id, id))
      .limit(1);
    if (!spray) {
      return res.status(404).json({ error: 'Spray record not found.' });
    }
    if (req.user!.role === 'FARMER' && spray.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    return res.json({ spray });
  } catch (error) {
    return next(error);
  }
});

router.post('/sprays', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const {
      batchId,
      pesticideId,
      pesticideName,
      activeIngredient,
      applicationDate,
      quantityApplied,
      unit,
      applicationMethod,
      ocrExtractedJson,
      ocrVerified,
      notes,
    } = req.body || {};

    const validBatchId = parsePositiveInt(batchId);
    const cleanPesticideName = sanitizeRequiredText(pesticideName, 160);
    const cleanIngredient = sanitizeRequiredText(activeIngredient, 160);
    const validAppDate = parseIsoDate(applicationDate);
    const qty = parsePositiveNumber(quantityApplied, 100000);
    const cleanMethod = sanitizeRequiredText(applicationMethod, 120);

    if (!validBatchId || !cleanPesticideName || !cleanIngredient || !validAppDate || !qty || !cleanMethod) {
      return res.status(400).json({
        error: 'Valid batch, pesticide name, active ingredient, YYYY-MM-DD date, positive quantity, and method are required.',
      });
    }

    const [batch] = await db
      .select()
      .from(agriculturalBatches)
      .where(eq(agriculturalBatches.id, validBatchId))
      .limit(1);

    if (!batch) {
      return res.status(404).json({ error: 'Agricultural batch not found.' });
    }
    if (req.user!.role === 'FARMER' && batch.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only log sprays for your own batches.' });
    }

    const [crop] = await db.select().from(crops).where(eq(crops.id, batch.cropId)).limit(1);
    const cropName = crop?.name || 'Ginger';

    // Lookup verified label PHI; NEVER invent PHI if absent
    let resolvedPesticideId = pesticideId ? parsePositiveInt(pesticideId) : null;
    if (!resolvedPesticideId) {
      const allPesticides = await db.select().from(pesticides);
      const match = allPesticides.find(
        (p) =>
          p.activeIngredient.toLowerCase() === cleanIngredient.toLowerCase() ||
          p.brandName.toLowerCase() === cleanPesticideName.toLowerCase()
      );
      if (match) resolvedPesticideId = match.id;
    }

    let verifiedPhiDays: number | null = null;
    if (resolvedPesticideId) {
      const [label] = await db
        .select()
        .from(pesticideLabels)
        .where(
          and(
            eq(pesticideLabels.pesticideId, resolvedPesticideId),
            eq(pesticideLabels.cropName, cropName)
          )
        )
        .limit(1);
      if (label) {
        verifiedPhiDays = label.phiDays;
      } else {
        const [anyCropLabel] = await db
          .select()
          .from(pesticideLabels)
          .where(eq(pesticideLabels.pesticideId, resolvedPesticideId))
          .limit(1);
        if (anyCropLabel) {
          verifiedPhiDays = anyCropLabel.phiDays;
        }
      }
    }

    const phiCalc = calculatePhiStatus(validAppDate, verifiedPhiDays);
    const cleanOcrJson = sanitizeOptionalText(
      typeof ocrExtractedJson === 'string' ? ocrExtractedJson : undefined,
      4000
    );

    const [created] = await db
      .insert(pesticideApplications)
      .values({
        batchId: batch.id,
        farmId: batch.farmId,
        farmerId: req.user!.id,
        pesticideId: resolvedPesticideId,
        pesticideName: cleanPesticideName,
        activeIngredient: cleanIngredient,
        applicationDate: validAppDate,
        quantityApplied: qty,
        unit: sanitizeOptionalText(unit, 32) || 'ml/acre',
        applicationMethod: cleanMethod,
        ocrExtractedJson: cleanOcrJson,
        ocrVerified: Boolean(ocrVerified),
        phiDaysApplied: phiCalc.phiDays,
        earliestHarvestDate: phiCalc.earliestHarvestDate,
        notes: sanitizeOptionalText(notes, 1000),
      })
      .returning();

    if (phiCalc.status === 'WAITING') {
      await db.insert(notifications).values({
        userId: req.user!.id,
        title: `PHI Waiting Period Active — ${batch.batchCode}`,
        message: `${created.pesticideName} applied on ${created.applicationDate}. Earliest eligible harvest date is ${phiCalc.earliestHarvestDate} (${phiCalc.remainingDays} days remaining).`,
        severity: 'WARNING',
        relatedBatchCode: batch.batchCode,
      });
    }

    await logAudit(
      req.user!.id,
      req.user!.email,
      'SPRAY_LOG_CREATED',
      'PesticideApplication',
      String(created.id),
      `Recorded ${created.pesticideName} on batch ${batch.batchCode}`
    );

    return res.status(201).json({
      spray: {
        ...created,
        batchCode: batch.batchCode,
        cropName,
        phiStatus: phiCalc,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/phi/calculate', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const { pesticideId, cropName, applicationDate } = req.body || {};

    const validPesticideId = parsePositiveInt(pesticideId);
    const cleanCropName = sanitizeRequiredText(cropName, 80);
    const validAppDate = parseIsoDate(applicationDate);

    if (!validPesticideId || !cleanCropName || !validAppDate) {
      return res.status(400).json({ error: 'Valid pesticide ID, crop name, and YYYY-MM-DD application date are required.' });
    }

    const [pesticide] = await db
      .select()
      .from(pesticides)
      .where(eq(pesticides.id, validPesticideId))
      .limit(1);

    if (!pesticide) {
      return res.status(404).json({ error: 'Selected pesticide not found in verified registry.' });
    }

    const [label] = await db
      .select()
      .from(pesticideLabels)
      .where(
        and(
          eq(pesticideLabels.pesticideId, validPesticideId),
          eq(pesticideLabels.cropName, cleanCropName)
        )
      )
      .limit(1);

    if (!label) {
      const calc = calculatePhiStatus(validAppDate, null);
      return res.json({
        pesticideName: pesticide.brandName,
        activeIngredient: pesticide.activeIngredient,
        cropName: cleanCropName,
        labelAvailable: false,
        regulatoryRef: 'Verified crop-specific PHI label unavailable',
        phiCalculation: calc,
      });
    }

    const calc = calculatePhiStatus(validAppDate, label.phiDays);
    return res.json({
      pesticideName: pesticide.brandName,
      activeIngredient: pesticide.activeIngredient,
      cropName: cleanCropName,
      labelAvailable: true,
      maxDosagePerAcre: label.maxDosagePerAcre,
      instructions: label.instructions,
      regulatoryRef: label.regulatoryRef,
      lastVerifiedAt: label.lastVerifiedAt,
      phiCalculation: calc,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
