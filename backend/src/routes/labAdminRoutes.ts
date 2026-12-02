import { Router } from 'express';
import crypto from 'crypto';
import { count, desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agriculturalBatches,
  auditLogs,
  complianceAssessments,
  crops,
  farms,
  laboratories,
  laboratoryReports,
  mrlStandards,
  notifications,
  pesticideApplications,
  pesticides,
  users,
} from '../../../src/db/schema.ts';
import { evaluateMrlResult, normalizeResidueUnit } from '../../../src/lib/compliance.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import {
  parseAllowedEnum,
  parseIsoDate,
  parseNonNegativeNumber,
  parsePositiveInt,
  sanitizeOptionalText,
  sanitizeRequiredText,
} from '../middleware/validate.ts';
import { ensureSeedData, logAudit } from '../services/seedService.ts';

const router = Router();
const ALLOWED_ROLES = ['FARMER', 'EXPORTER', 'LABORATORY', 'ADMIN'] as const;

// Laboratory Reports
router.get('/laboratory/reports', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const reports = await db.select().from(laboratoryReports).orderBy(desc(laboratoryReports.createdAt));
    const batches = await db.select().from(agriculturalBatches);
    const cropRows = await db.select().from(crops);
    const farmRows = await db.select().from(farms);
    const labRows = await db.select().from(laboratories);
    const mrlRows = await db.select().from(mrlStandards);

    const role = req.user!.role;
    let visibleReports = reports;
    if (role === 'FARMER') {
      const allowedBatchIds = new Set(batches.filter((b) => b.farmerId === req.user!.id).map((b) => b.id));
      visibleReports = reports.filter((r) => allowedBatchIds.has(r.batchId));
    } else if (role === 'EXPORTER') {
      const allowedBatchIds = new Set(
        batches.filter((b) => Boolean(b.exportDestination && b.exportDestination.trim())).map((b) => b.id)
      );
      visibleReports = reports.filter((r) => allowedBatchIds.has(r.batchId));
    } else if (role === 'LABORATORY') {
      const userLab = labRows.find((l) => l.userId === req.user!.id);
      visibleReports = reports.filter(
        (r) => r.analystId === req.user!.id || (userLab && r.labId === userLab.id)
      );
    }

    const enriched = visibleReports.map((r) => {
      const batch = batches.find((b) => b.id === r.batchId);
      const crop = cropRows.find((c) => c.id === batch?.cropId);
      const farm = farmRows.find((f) => f.id === batch?.farmId);
      const lab = labRows.find((l) => l.id === r.labId);
      const cropName = crop?.name || 'Ginger';
      const matchedMrl = mrlRows.find(
        (m) =>
          m.cropName.toLowerCase() === cropName.toLowerCase() &&
          m.activeIngredient.toLowerCase() === r.activeIngredient.toLowerCase() &&
          m.destination.toLowerCase() === r.destination.toLowerCase()
      );
      return {
        ...r,
        batchCode: batch?.batchCode || 'N/A',
        cropName,
        district: farm?.district || 'Kandhamal',
        labName: lab?.labName || 'Odisha State Residue Testing Lab',
        mrlUnit: matchedMrl?.unit || 'mg/kg',
        regulatorySource: matchedMrl?.regulatorySource || null,
        effectiveDate: matchedMrl?.effectiveDate || null,
        regulatoryException: matchedMrl?.regulatoryException || null,
      };
    });

    return res.json({ reports: enriched });
  } catch (error) {
    return next(error);
  }
});

router.get('/laboratory/reports/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid laboratory report ID.' });
    }
    const [report] = await db.select().from(laboratoryReports).where(eq(laboratoryReports.id, id)).limit(1);
    if (!report) {
      return res.status(404).json({ error: 'Laboratory report not found.' });
    }

    if (req.user!.role === 'FARMER') {
      const [batch] = await db
        .select({ farmerId: agriculturalBatches.farmerId })
        .from(agriculturalBatches)
        .where(eq(agriculturalBatches.id, report.batchId))
        .limit(1);
      if (!batch || batch.farmerId !== req.user!.id) {
        return res.status(403).json({ error: 'Access denied to another farmer’s laboratory report.' });
      }
    } else if (req.user!.role === 'EXPORTER') {
      const [batch] = await db
        .select({ exportDestination: agriculturalBatches.exportDestination })
        .from(agriculturalBatches)
        .where(eq(agriculturalBatches.id, report.batchId))
        .limit(1);
      if (!batch || !batch.exportDestination?.trim()) {
        return res.status(403).json({ error: 'Access denied: batch is not authorized for export review.' });
      }
    } else if (req.user!.role === 'LABORATORY') {
      const [userLab] = await db
        .select({ id: laboratories.id })
        .from(laboratories)
        .where(eq(laboratories.userId, req.user!.id))
        .limit(1);
      if (report.analystId !== req.user!.id && (!userLab || report.labId !== userLab.id)) {
        return res.status(403).json({ error: 'Access denied to another laboratory’s report.' });
      }
    }

    return res.json({ report });
  } catch (error) {
    return next(error);
  }
});

router.put(
  '/laboratory/reports/:id',
  requireAuth,
  requireRole('LABORATORY', 'ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        return res.status(400).json({ error: 'Invalid laboratory report ID.' });
      }
      const [existing] = await db.select().from(laboratoryReports).where(eq(laboratoryReports.id, id)).limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'Laboratory report not found.' });
      }

      if (req.user!.role === 'LABORATORY') {
        const [userLab] = await db
          .select({ id: laboratories.id })
          .from(laboratories)
          .where(eq(laboratories.userId, req.user!.id))
          .limit(1);
        if (existing.analystId !== req.user!.id && (!userLab || existing.labId !== userLab.id)) {
          return res.status(403).json({ error: 'You can only update reports issued by your laboratory.' });
        }
      }

      const { detectedResidue, unit, testedAt, reportNotes } = req.body || {};
      const nextResidue =
        detectedResidue !== undefined ? parseNonNegativeNumber(detectedResidue, 1000000) : existing.detectedResidue;
      if (nextResidue === null) {
        return res.status(400).json({ error: 'Detected residue must be a valid non-negative number.' });
      }

      const nextUnit =
        unit !== undefined ? normalizeResidueUnit(typeof unit === 'string' ? unit : '') : existing.unit;
      if (!nextUnit) {
        return res.status(400).json({ error: 'Measurement unit must be mg/kg, ppm, or ppb.' });
      }

      const nextTestedAt = testedAt !== undefined ? parseIsoDate(testedAt) : existing.testedAt;
      if (!nextTestedAt) {
        return res.status(400).json({ error: 'testedAt must be a valid YYYY-MM-DD date.' });
      }

      const [batch] = await db
        .select()
        .from(agriculturalBatches)
        .where(eq(agriculturalBatches.id, existing.batchId))
        .limit(1);
      const [crop] = batch
        ? await db.select().from(crops).where(eq(crops.id, batch.cropId)).limit(1)
        : [];
      const cropName = crop?.name || 'Ginger';
      const allMrl = await db.select().from(mrlStandards);
      const mrl = allMrl.find(
        (m) =>
          m.cropName.toLowerCase() === cropName.toLowerCase() &&
          m.activeIngredient.toLowerCase() === existing.activeIngredient.toLowerCase() &&
          m.destination.toLowerCase() === existing.destination.toLowerCase()
      );

      const mrlLimit = mrl ? mrl.mrlLimit : existing.mrlLimitAtTest;
      const evaluation = evaluateMrlResult(nextResidue, mrlLimit, {
        detectedUnit: nextUnit,
        mrlUnit: mrl?.unit || 'mg/kg',
        effectiveDate: mrl?.effectiveDate,
        referenceDate: nextTestedAt,
        regulatoryException: mrl?.regulatoryException,
      });
      const nextStatus = evaluation.status === 'GREEN' ? 'PASS' : evaluation.status === 'RED' ? 'FAIL' : 'PENDING';

      const [updated] = await db
        .update(laboratoryReports)
        .set({
          detectedResidue: nextResidue,
          unit: nextUnit,
          testedAt: nextTestedAt,
          mrlLimitAtTest: mrlLimit,
          status: nextStatus,
          reportNotes:
            reportNotes !== undefined
              ? sanitizeOptionalText(reportNotes, 1000) || evaluation.reason
              : existing.reportNotes,
        })
        .where(eq(laboratoryReports.id, id))
        .returning();

      const nextBatchStatus =
        nextStatus === 'PASS' ? 'EXPORT_VERIFIED' : nextStatus === 'FAIL' ? 'NON_COMPLIANT' : 'LAB_PENDING';
      await db
        .update(agriculturalBatches)
        .set({ status: nextBatchStatus })
        .where(eq(agriculturalBatches.id, existing.batchId));

      await logAudit(
        req.user!.id,
        req.user!.email,
        'LAB_REPORT_UPDATED',
        'LaboratoryReport',
        existing.reportCode,
        `Updated ${existing.reportCode} (${nextStatus}, ${nextResidue} ${nextUnit})`
      );

      return res.json({
        report: {
          ...updated,
          mrlUnit: mrl?.unit || 'mg/kg',
          regulatorySource: mrl?.regulatorySource || null,
          effectiveDate: mrl?.effectiveDate || null,
          regulatoryException: mrl?.regulatoryException || null,
        },
        evaluation,
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  '/laboratory/reports',
  requireAuth,
  requireRole('LABORATORY', 'ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      await ensureSeedData();
      const { batchId, pesticideTested, activeIngredient, detectedResidue, unit, destination, testedAt, reportNotes } =
        req.body || {};

      const validBatchId = parsePositiveInt(batchId);
      const cleanPesticideTested = sanitizeRequiredText(pesticideTested, 160);
      const cleanIngredient = sanitizeRequiredText(activeIngredient, 160);
      const residueVal = parseNonNegativeNumber(detectedResidue, 1000000);
      const cleanDest = sanitizeRequiredText(destination, 100);

      if (!validBatchId || !cleanPesticideTested || !cleanIngredient || residueVal === null || !cleanDest) {
        return res.status(400).json({
          error: 'Valid batch ID, pesticide tested, active ingredient, non-negative residue, and destination are required.',
        });
      }

      const validUnit = normalizeResidueUnit(typeof unit === 'string' && unit.trim() ? unit : 'mg/kg');
      if (!validUnit) {
        return res.status(400).json({ error: 'Measurement unit must be mg/kg, ppm, or ppb.' });
      }

      const validTestDate = testedAt ? parseIsoDate(testedAt) : new Date().toISOString().slice(0, 10);
      if (!validTestDate) {
        return res.status(400).json({ error: 'testedAt must be a valid YYYY-MM-DD date.' });
      }

      const [batch] = await db
        .select()
        .from(agriculturalBatches)
        .where(eq(agriculturalBatches.id, validBatchId))
        .limit(1);
      if (!batch) {
        return res.status(404).json({ error: 'Agricultural batch not found.' });
      }

      const [crop] = await db.select().from(crops).where(eq(crops.id, batch.cropId)).limit(1);
      const cropName = crop?.name || 'Ginger';

      // Compare against verified MRL standard (case-insensitive)
      const allMrl = await db.select().from(mrlStandards);
      const mrl = allMrl.find(
        (m) =>
          m.cropName.toLowerCase() === cropName.toLowerCase() &&
          m.activeIngredient.toLowerCase() === cleanIngredient.toLowerCase() &&
          m.destination.toLowerCase() === cleanDest.toLowerCase()
      );

      const mrlLimitAtTest = mrl?.mrlLimit ?? null;
      const mrlUnit = mrl?.unit || 'mg/kg';
      const evaluation = evaluateMrlResult(residueVal, mrlLimitAtTest, {
        detectedUnit: validUnit,
        mrlUnit,
        effectiveDate: mrl?.effectiveDate,
        referenceDate: validTestDate,
        regulatoryException: mrl?.regulatoryException,
      });
      const status = evaluation.status === 'GREEN' ? 'PASS' : evaluation.status === 'RED' ? 'FAIL' : 'PENDING';

      const [lab] = await db
        .select()
        .from(laboratories)
        .where(eq(laboratories.userId, req.user!.id))
        .limit(1);

      const reportCode = `LAB-OD-2026-${crypto.randomInt(100, 9999)}`;

      const [created] = await db
        .insert(laboratoryReports)
        .values({
          batchId: batch.id,
          labId: lab?.id || null,
          analystId: req.user!.id,
          reportCode,
          pesticideTested: cleanPesticideTested,
          activeIngredient: cleanIngredient,
          detectedResidue: residueVal,
          unit: validUnit,
          mrlLimitAtTest,
          destination: cleanDest,
          status,
          testedAt: validTestDate,
          reportNotes: sanitizeOptionalText(reportNotes, 1000) || evaluation.reason,
        })
        .returning();

      // Sync batch status and compliance assessment
      const nextBatchStatus =
        status === 'PASS' ? 'EXPORT_VERIFIED' : status === 'FAIL' ? 'NON_COMPLIANT' : 'LAB_PENDING';
      await db
        .update(agriculturalBatches)
        .set({ status: nextBatchStatus })
        .where(eq(agriculturalBatches.id, batch.id));

      await db.insert(complianceAssessments).values({
        batchId: batch.id,
        destination: cleanDest,
        overallStatus: evaluation.status,
        phiCompliant: true,
        mrlCompliant: status === 'PASS',
        labVerified: status === 'PASS',
        docsComplete: true,
        summaryReason: evaluation.reason,
        assessedById: req.user!.id,
      });

      await db.insert(notifications).values({
        userId: batch.farmerId,
        title: `Lab Report ${reportCode}: ${status}`,
        message: `${batch.batchCode} tested for ${cleanIngredient} (${residueVal} ${created.unit}). ${evaluation.reason}`,
        severity: status === 'FAIL' ? 'ALERT' : 'INFO',
        relatedBatchCode: batch.batchCode,
      });

      await logAudit(
        req.user!.id,
        req.user!.email,
        'LAB_REPORT_SUBMITTED',
        'LaboratoryReport',
        reportCode,
        `Submitted ${status} report for ${batch.batchCode} (${residueVal} ${validUnit} vs MRL ${
          mrlLimitAtTest !== null ? `${mrlLimitAtTest} ${mrlUnit}` : 'Data Unavailable'
        })`
      );

      return res.status(201).json({
        report: {
          ...created,
          batchCode: batch.batchCode,
          cropName,
          labName: lab?.labName || 'Accredited Residue Lab',
          mrlUnit,
          regulatorySource: mrl?.regulatorySource || null,
          effectiveDate: mrl?.effectiveDate || null,
          regulatoryException: mrl?.regulatoryException || null,
        },
        evaluation,
      });
    } catch (error) {
      return next(error);
    }
  }
);

// Notifications
router.get('/notifications', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const isAdmin = req.user!.role === 'ADMIN';
    const rows = isAdmin
      ? await db.select().from(notifications).orderBy(desc(notifications.createdAt))
      : await db
          .select()
          .from(notifications)
          .where(eq(notifications.userId, req.user!.id))
          .orderBy(desc(notifications.createdAt));

    return res.json({ notifications: rows });
  } catch (error) {
    return next(error);
  }
});

router.put('/notifications/:id/read', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }

    const [existing] = await db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Notification not found.' });
    if (req.user!.role !== 'ADMIN' && existing.userId !== req.user!.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id))
      .returning();

    return res.json({ notification: updated });
  } catch (error) {
    return next(error);
  }
});

// Admin Analytics & Management
router.get('/admin/analytics', requireAuth, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    await ensureSeedData();
    const allUsers = await db.select({ id: users.id, role: users.role }).from(users);
    const allFarms = await db.select().from(farms);
    const allBatches = await db.select().from(agriculturalBatches);
    const allSprays = await db.select().from(pesticideApplications);
    const allLabs = await db.select().from(laboratories);
    const allReports = await db.select().from(laboratoryReports);
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(25);

    const farmersCount = allUsers.filter((u) => u.role === 'FARMER').length;
    const exportersCount = allUsers.filter((u) => u.role === 'EXPORTER').length;
    const labsCount = allLabs.length;
    const verifiedBatches = allBatches.filter((b) => b.status === 'EXPORT_VERIFIED').length;
    const nonCompliantBatches = allBatches.filter((b) => b.status === 'NON_COMPLIANT').length;
    const pendingTests = allBatches.filter(
      (b) => !allReports.some((r) => r.batchId === b.id) || b.status === 'LAB_PENDING'
    ).length;

    const districtStats = ['Kandhamal', 'Koraput'].map((district) => {
      const distFarms = allFarms.filter((f) => f.district === district);
      const distFarmIds = new Set(distFarms.map((f) => f.id));
      const distBatches = allBatches.filter((b) => distFarmIds.has(b.farmId));
      const distSprays = allSprays.filter((s) => distFarmIds.has(s.farmId));
      return {
        district,
        farms: distFarms.length,
        totalAcres: Number(distFarms.reduce((acc, f) => acc + f.totalAreaAcres, 0).toFixed(1)),
        batches: distBatches.length,
        verifiedBatches: distBatches.filter((b) => b.status === 'EXPORT_VERIFIED').length,
        sprayRecords: distSprays.length,
      };
    });

    const [{ value: mrlCount }] = await db.select({ value: count() }).from(mrlStandards);

    return res.json({
      summary: {
        totalFarmers: farmersCount,
        totalExporters: exportersCount,
        registeredLabs: labsCount,
        totalFarms: allFarms.length,
        totalBatches: allBatches.length,
        totalSprayRecords: allSprays.length,
        pendingLabTests: pendingTests,
        verifiedBatches,
        nonCompliantBatches,
        mrlStandardsCount: mrlCount,
      },
      districtStats,
      auditLogs: logs,
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/admin/users', requireAuth, requireRole('ADMIN'), async (_req, res, next) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        district: users.district,
        organization: users.organization,
        phone: users.phone,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    return res.json({ users: rows });
  } catch (error) {
    return next(error);
  }
});

router.put('/admin/users/:id', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const { isActive, role } = req.body || {};
    const validRole = role !== undefined ? parseAllowedEnum(role, ALLOWED_ROLES) : undefined;
    if (role !== undefined && !validRole) {
      return res.status(400).json({ error: 'Invalid role value.' });
    }

    if (id === req.user!.id && (isActive === false || (validRole && validRole !== 'ADMIN'))) {
      return res.status(400).json({ error: 'Administrators cannot deactivate or demote their own active account.' });
    }

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (typeof isActive === 'boolean') updates.isActive = isActive;
    if (validRole) updates.role = validRole;

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      });

    if (!updated) return res.status(404).json({ error: 'User not found.' });
    await logAudit(req.user!.id, req.user!.email, 'USER_UPDATED', 'User', String(id), `Updated user ${updated.email}`);
    return res.json({ user: updated });
  } catch (error) {
    return next(error);
  }
});

router.post('/admin/crops', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const { name, botanicalName, category, defaultHarvestDays, exportDemandRegions } = req.body || {};
    const cleanName = sanitizeRequiredText(name, 80);
    const cleanBotanical = sanitizeRequiredText(botanicalName, 120);
    const cleanCategory = sanitizeRequiredText(category, 80);
    const harvestDays = parsePositiveInt(defaultHarvestDays);

    if (!cleanName || !cleanBotanical || !cleanCategory || !harvestDays || harvestDays > 1000) {
      return res.status(400).json({ error: 'Valid crop name, botanical name, category, and harvest days are required.' });
    }
    const [created] = await db
      .insert(crops)
      .values({
        name: cleanName,
        botanicalName: cleanBotanical,
        category: cleanCategory,
        defaultHarvestDays: harvestDays,
        exportDemandRegions: sanitizeOptionalText(exportDemandRegions, 200) || 'European Union, United States',
      })
      .returning();
    await logAudit(req.user!.id, req.user!.email, 'CROP_ADDED', 'Crop', String(created.id), `Added crop ${created.name}`);
    return res.status(201).json({ crop: created });
  } catch (error) {
    return next(error);
  }
});

router.post('/admin/pesticides', requireAuth, requireRole('ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const { brandName, activeIngredient, formulation, category, manufacturer, approvedCrops } = req.body || {};
    const cleanBrand = sanitizeRequiredText(brandName, 160);
    const cleanIngredient = sanitizeRequiredText(activeIngredient, 160);
    const cleanFormulation = sanitizeRequiredText(formulation, 80);
    const cleanCategory = sanitizeRequiredText(category, 80);
    const cleanManufacturer = sanitizeRequiredText(manufacturer, 160);

    if (!cleanBrand || !cleanIngredient || !cleanFormulation || !cleanCategory || !cleanManufacturer) {
      return res.status(400).json({ error: 'All pesticide reference fields are required.' });
    }
    const [created] = await db
      .insert(pesticides)
      .values({
        brandName: cleanBrand,
        activeIngredient: cleanIngredient,
        formulation: cleanFormulation,
        category: cleanCategory,
        manufacturer: cleanManufacturer,
        approvedCrops: sanitizeOptionalText(approvedCrops, 200) || 'Ginger, Turmeric, Vegetables',
      })
      .returning();
    await logAudit(
      req.user!.id,
      req.user!.email,
      'PESTICIDE_ADDED',
      'Pesticide',
      String(created.id),
      `Added pesticide ${created.brandName} (${created.activeIngredient})`
    );
    return res.status(201).json({ pesticide: created });
  } catch (error) {
    return next(error);
  }
});

export default router;
