import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { and, desc, eq, or } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agriculturalBatches,
  auditLogs,
  crops,
  farmerProfiles,
  farms,
  laboratoryReports,
  mrlStandards,
  pesticideApplications,
  traceabilityRecords,
  users,
} from '../../../src/db/schema.ts';
import {
  calculatePhiStatus,
  evaluateExportGateBatch,
  evaluateMrlResult,
  maskFarmerIdentity,
  normalizeResidueUnit,
} from '../../../src/lib/compliance.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import {
  parseAllowedEnum,
  parseIsoDate,
  parseNonNegativeNumber,
  parsePositiveInt,
  parsePositiveNumber,
  sanitizeOptionalText,
  sanitizeRequiredText,
} from '../middleware/validate.ts';
import { ensureSeedData, logAudit } from '../services/seedService.ts';

const router = Router();

// MRL Standards dataset retrieval & Admin updates
router.get('/mrl', async (req, res, next) => {
  try {
    await ensureSeedData();
    const { cropName, activeIngredient, destination } = req.query;
    const rows = await db.select().from(mrlStandards).orderBy(mrlStandards.id);

    const filtered = rows.filter((r) => {
      if (cropName && r.cropName.toLowerCase() !== String(cropName).toLowerCase()) return false;
      if (activeIngredient && !r.activeIngredient.toLowerCase().includes(String(activeIngredient).toLowerCase()))
        return false;
      if (destination && r.destination.toLowerCase() !== String(destination).toLowerCase()) return false;
      return true;
    });

    const history = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityId: auditLogs.entityId,
        details: auditLogs.details,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.entityType, 'MRLStandard'))
      .orderBy(desc(auditLogs.createdAt))
      .limit(20);

    return res.json({ standards: filtered, auditHistory: history });
  } catch (error) {
    return next(error);
  }
});

const ALLOWED_DESTINATIONS = ['European Union', 'United States', 'Codex Alimentarius'] as const;

router.post('/mrl', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const {
      cropName,
      activeIngredient,
      destination,
      mrlLimit,
      unit,
      regulatorySource,
      effectiveDate,
      regulatoryException,
      notes,
    } = req.body || {};
    const cleanCrop = sanitizeRequiredText(cropName, 80);
    const cleanIngredient = sanitizeRequiredText(activeIngredient, 160);
    const cleanDest = parseAllowedEnum(destination, ALLOWED_DESTINATIONS);
    const cleanSource = sanitizeRequiredText(regulatorySource, 200);

    if (!cleanCrop || !cleanIngredient || !cleanDest || !cleanSource) {
      return res.status(400).json({
        error: 'Crop, active ingredient, valid destination (European Union, United States, Codex Alimentarius), and regulatory source are required.',
      });
    }

    const parsedUnit = normalizeResidueUnit(typeof unit === 'string' ? unit : 'mg/kg');
    if (!parsedUnit) {
      return res.status(400).json({ error: 'Measurement unit must be mg/kg, ppm, or ppb.' });
    }

    const validEffectiveDate = effectiveDate ? parseIsoDate(effectiveDate) : new Date().toISOString().slice(0, 10);
    if (!validEffectiveDate) {
      return res.status(400).json({ error: 'Effective date must be a valid YYYY-MM-DD date.' });
    }

    let parsedLimit: number | null = null;
    if (mrlLimit !== '' && mrlLimit !== null && mrlLimit !== undefined) {
      parsedLimit = parseNonNegativeNumber(mrlLimit, 10000);
      if (parsedLimit === null) {
        return res.status(400).json({ error: 'MRL limit must be a non-negative number or blank.' });
      }
    }

    const [created] = await db
      .insert(mrlStandards)
      .values({
        cropName: cleanCrop,
        activeIngredient: cleanIngredient,
        destination: cleanDest,
        mrlLimit: parsedLimit,
        unit: parsedUnit,
        regulatorySource: cleanSource,
        effectiveDate: validEffectiveDate,
        lastUpdated: new Date().toISOString().slice(0, 10),
        regulatoryException: sanitizeOptionalText(regulatoryException, 400),
        notes: sanitizeOptionalText(notes, 1000),
      })
      .returning();

    await logAudit(
      req.user!.id,
      req.user!.email,
      'MRL_STANDARD_ADDED',
      'MRLStandard',
      String(created.id),
      `Added ${created.cropName} / ${created.activeIngredient} (${created.destination}): ${created.mrlLimit !== null ? `${created.mrlLimit} ${created.unit}` : 'Data Unavailable'} [eff. ${created.effectiveDate}]`
    );

    return res.status(201).json({ standard: created });
  } catch (error) {
    return next(error);
  }
});

router.put('/mrl/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid MRL standard ID.' });
    }

    const [existing] = await db.select().from(mrlStandards).where(eq(mrlStandards.id, id)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'MRL standard not found.' });
    }

    const { mrlLimit, unit, regulatorySource, effectiveDate, regulatoryException, notes } = req.body || {};
    let parsedLimit: number | null = existing.mrlLimit;
    if (mrlLimit !== undefined) {
      if (mrlLimit === '' || mrlLimit === null) {
        parsedLimit = null;
      } else {
        const num = parseNonNegativeNumber(mrlLimit, 10000);
        if (num === null) {
          return res.status(400).json({ error: 'MRL limit must be a non-negative number or blank.' });
        }
        parsedLimit = num;
      }
    }

    const nextUnit = unit !== undefined ? normalizeResidueUnit(String(unit)) : existing.unit;
    if (!nextUnit) {
      return res.status(400).json({ error: 'Measurement unit must be mg/kg, ppm, or ppb.' });
    }

    const nextEffective =
      effectiveDate !== undefined ? parseIsoDate(effectiveDate) : existing.effectiveDate;
    if (!nextEffective) {
      return res.status(400).json({ error: 'Effective date must be a valid YYYY-MM-DD date.' });
    }

    const [updated] = await db
      .update(mrlStandards)
      .set({
        mrlLimit: parsedLimit,
        unit: nextUnit,
        regulatorySource: sanitizeOptionalText(regulatorySource, 200) || existing.regulatorySource,
        effectiveDate: nextEffective,
        regulatoryException:
          regulatoryException !== undefined
            ? sanitizeOptionalText(regulatoryException, 400)
            : existing.regulatoryException,
        notes: notes !== undefined ? sanitizeOptionalText(notes, 1000) : existing.notes,
        lastUpdated: new Date().toISOString().slice(0, 10),
      })
      .where(eq(mrlStandards.id, id))
      .returning();

    const prevStr = existing.mrlLimit !== null ? `${existing.mrlLimit} ${existing.unit}` : 'Data Unavailable';
    const nextStr = updated.mrlLimit !== null ? `${updated.mrlLimit} ${updated.unit}` : 'Data Unavailable';

    await logAudit(
      req.user!.id,
      req.user!.email,
      'MRL_STANDARD_UPDATED',
      'MRLStandard',
      String(id),
      `Updated ${updated.cropName} / ${updated.activeIngredient} (${updated.destination}): ${prevStr} -> ${nextStr} [eff. ${updated.effectiveDate}]`
    );
    return res.json({ standard: updated });
  } catch (error) {
    return next(error);
  }
});

// MRL Check endpoint (clearly distinguishes spray history vs lab residue result, handles unit conversion & exceptions)
router.post('/mrl/check', async (req, res, next) => {
  try {
    await ensureSeedData();
    const { cropName, activeIngredient, destination, labResidueValue, unit, testDate } = req.body || {};
    const cleanCrop = sanitizeRequiredText(cropName, 80);
    const cleanIngredient = sanitizeRequiredText(activeIngredient, 160);
    const cleanDest = sanitizeRequiredText(destination, 100);

    if (!cleanCrop || !cleanIngredient || !cleanDest) {
      return res.status(400).json({ error: 'Crop, active ingredient, and export destination are required.' });
    }

    const detectedUnit = typeof unit === 'string' && unit.trim() ? unit.trim() : 'mg/kg';
    const validTestDate = testDate ? parseIsoDate(testDate) : new Date().toISOString().slice(0, 10);
    if (!validTestDate) {
      return res.status(400).json({ error: 'testDate must be a valid YYYY-MM-DD date.' });
    }

    const allRows = await db.select().from(mrlStandards);
    const standard = allRows.find(
      (r) =>
        r.cropName.toLowerCase() === cleanCrop.toLowerCase() &&
        r.activeIngredient.toLowerCase() === cleanIngredient.toLowerCase() &&
        r.destination.toLowerCase() === cleanDest.toLowerCase()
    );

    if (!standard) {
      return res.json({
        cropName: cleanCrop,
        activeIngredient: cleanIngredient,
        destination: cleanDest,
        mrlLimit: null,
        displayLimit: 'Data Unavailable',
        unit: 'mg/kg',
        enteredResidue: labResidueValue ?? null,
        enteredUnit: detectedUnit,
        regulatorySource: 'No verified dataset entry found',
        effectiveDate: null,
        lastUpdated: null,
        regulatoryException: null,
        assessment: evaluateMrlResult(null, null),
      });
    }

    let parsedLab: number | null = null;
    if (labResidueValue !== '' && labResidueValue !== null && labResidueValue !== undefined) {
      parsedLab = parseNonNegativeNumber(labResidueValue, 1000000);
      if (parsedLab === null) {
        return res.status(400).json({ error: 'Laboratory residue value must be a valid non-negative number.' });
      }
    }

    const assessment = evaluateMrlResult(parsedLab, standard.mrlLimit, {
      detectedUnit,
      mrlUnit: standard.unit,
      effectiveDate: standard.effectiveDate,
      referenceDate: validTestDate,
      regulatoryException: standard.regulatoryException,
    });

    return res.json({
      cropName: standard.cropName,
      activeIngredient: standard.activeIngredient,
      destination: standard.destination,
      mrlLimit: standard.mrlLimit,
      displayLimit: standard.mrlLimit !== null ? `${standard.mrlLimit} ${standard.unit}` : 'Data Unavailable',
      unit: standard.unit,
      enteredResidue: parsedLab,
      enteredUnit: detectedUnit,
      regulatorySource: standard.regulatorySource,
      effectiveDate: standard.effectiveDate,
      lastUpdated: standard.lastUpdated,
      regulatoryException: standard.regulatoryException,
      notes: standard.notes,
      assessment,
    });
  } catch (error) {
    return next(error);
  }
});

// Helper to enrich batches with full Smart Export Gate evaluation
async function loadEnrichedBatches(options: { farmerFilterId?: number; exporterOnly?: boolean; maskProducerName?: boolean } = {}) {
  const { farmerFilterId, exporterOnly = false, maskProducerName = false } = options;
  const batchRows = farmerFilterId
    ? await db
        .select()
        .from(agriculturalBatches)
        .where(eq(agriculturalBatches.farmerId, farmerFilterId))
        .orderBy(desc(agriculturalBatches.createdAt))
    : await db.select().from(agriculturalBatches).orderBy(desc(agriculturalBatches.createdAt));

  const authorizedBatchRows = exporterOnly
    ? batchRows.filter((b) => Boolean(b.exportDestination && b.exportDestination.trim()))
    : batchRows;

  const farmRows = await db.select().from(farms);
  const cropRows = await db.select().from(crops);
  const sprayRows = await db.select().from(pesticideApplications);
  const labRows = await db.select().from(laboratoryReports);
  const userRows = await db.select({ id: users.id, fullName: users.fullName, district: users.district }).from(users);
  const traceRows = await db.select().from(traceabilityRecords);
  const mrlRows = await db.select().from(mrlStandards);

  const today = new Date().toISOString().slice(0, 10);

  return authorizedBatchRows.map((batch) => {
    const farm = farmRows.find((f) => f.id === batch.farmId);
    const crop = cropRows.find((c) => c.id === batch.cropId);
    const farmer = userRows.find((u) => u.id === batch.farmerId);
    const batchSprays = sprayRows
      .filter((s) => s.batchId === batch.id)
      .map((s) => ({
        ...s,
        phiStatus: calculatePhiStatus(s.applicationDate, s.phiDaysApplied, today),
      }));
    const batchLabs = labRows
      .filter((l) => l.batchId === batch.id)
      .map((l) => {
        const matchedMrl = mrlRows.find(
          (m) =>
            m.cropName.toLowerCase() === (crop?.name || 'Ginger').toLowerCase() &&
            m.activeIngredient.toLowerCase() === l.activeIngredient.toLowerCase() &&
            m.destination.toLowerCase() === l.destination.toLowerCase()
        );
        return {
          ...l,
          mrlUnit: matchedMrl?.unit || 'mg/kg',
        };
      });
    const trace = traceRows.find((t) => t.batchId === batch.id);

    const exportGate = evaluateExportGateBatch({
      hasSprayRecords: batchSprays.length > 0,
      sprayRecords: batchSprays.map((s) => ({
        pesticideName: s.pesticideName,
        activeIngredient: s.activeIngredient,
        applicationDate: s.applicationDate,
        phiDaysApplied: s.phiDaysApplied,
      })),
      labReports: batchLabs.map((l) => ({
        activeIngredient: l.activeIngredient,
        detectedResidue: l.detectedResidue,
        unit: l.unit,
        mrlLimitAtTest: l.mrlLimitAtTest,
        mrlUnit: l.mrlUnit,
        status: l.status,
        destination: l.destination,
      })),
      exportDestination: batch.exportDestination,
      hasMissingDocs: false,
      referenceDate: today,
    });

    const farmerNameDisplay = maskProducerName
      ? maskFarmerIdentity(farmer?.fullName || 'Odisha Grower', farm?.district || 'Kandhamal').producerDisplay
      : farmer?.fullName || 'Odisha Grower';

    return {
      ...batch,
      farmName: farm?.name || 'Registered Farm',
      district: farm?.district || farmer?.district || 'Kandhamal',
      block: farm?.block || '',
      cropName: crop?.name || 'Ginger',
      botanicalName: crop?.botanicalName || '',
      farmerName: farmerNameDisplay,
      sprayCount: batchSprays.length,
      sprays: batchSprays,
      labReports: batchLabs,
      traceability: trace || null,
      exportGate,
    };
  });
}

router.get('/batches', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const role = req.user!.role;
    const batches = await loadEnrichedBatches({
      farmerFilterId: role === 'FARMER' ? req.user!.id : undefined,
      exporterOnly: role === 'EXPORTER',
      maskProducerName: role === 'LABORATORY',
    });
    return res.json({ batches });
  } catch (error) {
    return next(error);
  }
});

router.get('/batches/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const idParam = sanitizeRequiredText(req.params.id, 100);
    if (!idParam) {
      return res.status(400).json({ error: 'Invalid batch identifier.' });
    }
    const role = req.user!.role;
    const all = await loadEnrichedBatches({
      farmerFilterId: role === 'FARMER' ? req.user!.id : undefined,
      exporterOnly: role === 'EXPORTER',
      maskProducerName: role === 'LABORATORY',
    });
    const found = all.find((b) => String(b.id) === idParam || b.batchCode === idParam);
    if (!found) {
      return res.status(404).json({ error: 'Batch not found.' });
    }
    return res.json({ batch: found });
  } catch (error) {
    return next(error);
  }
});

router.post('/batches', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const { farmId, cropId, plantingDate, expectedHarvestDate, quantityKg, exportDestination } = req.body || {};

    const validFarmId = parsePositiveInt(farmId);
    const validCropId = parsePositiveInt(cropId);
    const validPlanting = parseIsoDate(plantingDate);
    const validHarvest = parseIsoDate(expectedHarvestDate);
    const qty = parsePositiveNumber(quantityKg, 1_000_000);

    if (!validFarmId || !validCropId || !validPlanting || !validHarvest || !qty) {
      return res.status(400).json({
        error: 'Valid farm, crop, YYYY-MM-DD planting/harvest dates, and positive quantity (kg) are required.',
      });
    }

    const [farm] = await db.select().from(farms).where(eq(farms.id, validFarmId)).limit(1);
    if (!farm) return res.status(404).json({ error: 'Farm not found.' });

    if (req.user!.role === 'FARMER' && farm.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only register batches on your own farms.' });
    }

    const [crop] = await db.select().from(crops).where(eq(crops.id, validCropId)).limit(1);
    if (!crop) return res.status(404).json({ error: 'Crop not found.' });

    const distPrefix = farm.district === 'Koraput' ? 'KPT' : 'KND';
    const cropPrefix = crop.name.slice(0, 3).toUpperCase();
    const randomSuffix = crypto.randomInt(100, 999);
    const batchCode = `BTH-${distPrefix}-${cropPrefix}-2026-${randomSuffix}`;
    const qrHash = `qr-${distPrefix.toLowerCase()}-${cropPrefix.toLowerCase()}-${Date.now().toString(36)}`;

    const [created] = await db
      .insert(agriculturalBatches)
      .values({
        batchCode,
        farmId: farm.id,
        cropId: crop.id,
        farmerId: farm.farmerId,
        plantingDate: validPlanting,
        expectedHarvestDate: validHarvest,
        quantityKg: qty,
        exportDestination: sanitizeOptionalText(exportDestination, 100) || 'European Union',
        status: 'ACTIVE',
        qrHash,
      })
      .returning();

    await db.insert(traceabilityRecords).values({
      batchId: created.id,
      qrToken: qrHash,
      farmerPrivacyMasked: true,
      scanCount: 0,
    });

    await logAudit(
      req.user!.id,
      req.user!.email,
      'BATCH_CREATED',
      'AgriculturalBatch',
      created.batchCode,
      `Created batch ${created.batchCode} (${crop.name}, ${qty} kg)`
    );

    const enriched = await loadEnrichedBatches({
      farmerFilterId: req.user!.role === 'FARMER' ? req.user!.id : undefined,
    });
    const batch = enriched.find((b) => b.id === created.id);
    return res.status(201).json({ batch });
  } catch (error) {
    return next(error);
  }
});

// Public QR Traceability endpoint (with Farmer PII masking)
router.get('/traceability/:batchId', async (req, res, next) => {
  try {
    await ensureSeedData();
    const lookup = sanitizeRequiredText(req.params.batchId, 120);
    if (!lookup) {
      return res.status(400).json({ error: 'Valid batch ID or QR token is required.' });
    }

    const numericId = parsePositiveInt(lookup);
    const [batch] = await db
      .select()
      .from(agriculturalBatches)
      .where(
        numericId
          ? or(
              eq(agriculturalBatches.batchCode, lookup),
              eq(agriculturalBatches.qrHash, lookup),
              eq(agriculturalBatches.id, numericId)
            )
          : or(eq(agriculturalBatches.batchCode, lookup), eq(agriculturalBatches.qrHash, lookup))
      )
      .limit(1);

    if (!batch) {
      return res.status(404).json({ error: 'Traceability record not found for this batch ID or QR token.' });
    }

    const [farm] = await db.select().from(farms).where(eq(farms.id, batch.farmId)).limit(1);
    const [crop] = await db.select().from(crops).where(eq(crops.id, batch.cropId)).limit(1);
    const [farmer] = await db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(eq(users.id, batch.farmerId))
      .limit(1);
    const [farmerProf] = await db
      .select()
      .from(farmerProfiles)
      .where(eq(farmerProfiles.userId, batch.farmerId))
      .limit(1);

    const sprays = await db
      .select()
      .from(pesticideApplications)
      .where(eq(pesticideApplications.batchId, batch.id))
      .orderBy(desc(pesticideApplications.applicationDate));

    const labs = await db
      .select()
      .from(laboratoryReports)
      .where(eq(laboratoryReports.batchId, batch.id))
      .orderBy(desc(laboratoryReports.testedAt));

    const [traceRec] = await db
      .select()
      .from(traceabilityRecords)
      .where(eq(traceabilityRecords.batchId, batch.id))
      .limit(1);

    if (traceRec) {
      await db
        .update(traceabilityRecords)
        .set({ scanCount: traceRec.scanCount + 1, lastScannedAt: new Date() })
        .where(eq(traceabilityRecords.id, traceRec.id));
    }

    const masked = maskFarmerIdentity(
      farmer?.fullName || 'Odisha Farmer',
      farm?.district || 'Kandhamal',
      farmerProf?.fpoName
    );

    const mrlRows = await db.select().from(mrlStandards);
    const today = new Date().toISOString().slice(0, 10);
    const labsWithUnit = labs.map((l) => {
      const matchedMrl = mrlRows.find(
        (m) =>
          m.cropName.toLowerCase() === (crop?.name || 'Ginger').toLowerCase() &&
          m.activeIngredient.toLowerCase() === l.activeIngredient.toLowerCase() &&
          m.destination.toLowerCase() === l.destination.toLowerCase()
      );
      return {
        ...l,
        mrlUnit: matchedMrl?.unit || 'mg/kg',
      };
    });

    const exportGate = evaluateExportGateBatch({
      hasSprayRecords: sprays.length > 0,
      sprayRecords: sprays.map((s) => ({
        pesticideName: s.pesticideName,
        activeIngredient: s.activeIngredient,
        applicationDate: s.applicationDate,
        phiDaysApplied: s.phiDaysApplied,
      })),
      labReports: labsWithUnit.map((l) => ({
        activeIngredient: l.activeIngredient,
        detectedResidue: l.detectedResidue,
        unit: l.unit,
        mrlLimitAtTest: l.mrlLimitAtTest,
        mrlUnit: l.mrlUnit,
        status: l.status,
        destination: l.destination,
      })),
      exportDestination: batch.exportDestination,
      hasMissingDocs: false,
      referenceDate: today,
    });

    return res.json({
      traceability: {
        batchCode: batch.batchCode,
        qrToken: batch.qrHash,
        cropName: crop?.name || 'Ginger',
        botanicalName: crop?.botanicalName || 'Zingiber officinale',
        farmLocation: `${farm?.block || 'Phulbani'}, ${farm?.district || 'Kandhamal'}, Odisha`,
        organicStatus: farm?.organicStatus || 'GAP Compliant',
        producerMasked: masked.producerDisplay,
        fpoRegistrationCode: farmerProf?.registrationCode || 'FPO-OD-VERIFIED',
        plantingDate: batch.plantingDate,
        expectedHarvestDate: batch.expectedHarvestDate,
        actualHarvestDate: batch.actualHarvestDate,
        quantityKg: batch.quantityKg,
        exportDestination: batch.exportDestination,
        scanCount: (traceRec?.scanCount || 0) + 1,
        pesticideHistory: sprays.map((s) => ({
          id: s.id,
          pesticideName: s.pesticideName,
          activeIngredient: s.activeIngredient,
          applicationDate: s.applicationDate,
          quantityApplied: `${s.quantityApplied} ${s.unit}`,
          applicationMethod: s.applicationMethod,
          phiDays: s.phiDaysApplied,
          earliestHarvestDate: s.earliestHarvestDate,
          phiStatus: calculatePhiStatus(s.applicationDate, s.phiDaysApplied, today),
        })),
        laboratoryResults: labsWithUnit.map((l) => ({
          reportCode: l.reportCode,
          activeIngredient: l.activeIngredient,
          detectedResidue: l.detectedResidue,
          unit: l.unit,
          mrlLimitAtTest: l.mrlLimitAtTest,
          mrlUnit: l.mrlUnit,
          destination: l.destination,
          status: l.status,
          testedAt: l.testedAt,
          reportNotes: l.reportNotes,
        })),
        complianceAssessment: exportGate,
        privacyNotice: 'Personal farmer phone, residential address, and identity are masked per AgroTrace AI privacy controls.',
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/traceability/generate-qr', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { batchCode, originUrl } = req.body || {};
    const cleanCode = sanitizeRequiredText(batchCode, 100);
    if (!cleanCode) {
      return res.status(400).json({ error: 'Valid batchCode is required.' });
    }

    const [batch] = await db
      .select({
        id: agriculturalBatches.id,
        farmerId: agriculturalBatches.farmerId,
        exportDestination: agriculturalBatches.exportDestination,
      })
      .from(agriculturalBatches)
      .where(eq(agriculturalBatches.batchCode, cleanCode))
      .limit(1);

    if (!batch) {
      return res.status(404).json({ error: 'Agricultural batch not found.' });
    }
    if (req.user!.role === 'FARMER' && batch.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only generate QR codes for your own batches.' });
    }
    if (req.user!.role === 'EXPORTER' && !batch.exportDestination?.trim()) {
      return res.status(403).json({ error: 'Access denied: batch is not authorized for export.' });
    }

    let baseUrl = process.env.APP_URL?.trim() || 'http://localhost:3000';
    if (originUrl && typeof originUrl === 'string') {
      try {
        const parsed = new URL(originUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          baseUrl = `${parsed.protocol}//${parsed.host}`;
        }
      } catch {
        // Fallback to configured APP_URL
      }
    }

    const verifyUrl = `${baseUrl}/trace/${encodeURIComponent(cleanCode)}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#166534', light: '#FFFFFF' },
    });

    return res.json({ batchCode: cleanCode, verifyUrl, qrDataUrl });
  } catch (error) {
    return next(error);
  }
});

export default router;
