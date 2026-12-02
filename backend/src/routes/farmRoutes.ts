import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { crops, farmPlots, farms, pesticides, pesticideLabels } from '../../../src/db/schema.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import {
  parseAllowedEnum,
  parsePositiveInt,
  parsePositiveNumber,
  sanitizeOptionalText,
  sanitizeRequiredText,
} from '../middleware/validate.ts';
import { ensureSeedData, logAudit } from '../services/seedService.ts';

const router = Router();
const ALLOWED_DISTRICTS = ['Kandhamal', 'Koraput'] as const;

// Reference endpoints for dropdowns
router.get('/crops', async (_req, res, next) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(crops).orderBy(crops.id);
    return res.json({ crops: rows });
  } catch (error) {
    return next(error);
  }
});

router.get('/pesticides', async (_req, res, next) => {
  try {
    await ensureSeedData();
    const pesticideRows = await db.select().from(pesticides).orderBy(pesticides.id);
    const labelRows = await db.select().from(pesticideLabels).orderBy(pesticideLabels.id);
    const enriched = pesticideRows.map((p) => ({
      ...p,
      labels: labelRows.filter((l) => l.pesticideId === p.id),
    }));
    return res.json({ pesticides: enriched });
  } catch (error) {
    return next(error);
  }
});

// Farms CRUD
router.get('/farms', requireAuth, requireRole('FARMER', 'EXPORTER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const isFarmer = req.user!.role === 'FARMER';
    const farmRows = isFarmer
      ? await db.select().from(farms).where(eq(farms.farmerId, req.user!.id)).orderBy(desc(farms.createdAt))
      : await db.select().from(farms).orderBy(desc(farms.createdAt));

    const plotRows = await db.select().from(farmPlots).orderBy(farmPlots.id);
    const cropRows = await db.select().from(crops);

    const enriched = farmRows.map((farm) => ({
      ...farm,
      plots: plotRows
        .filter((p) => p.farmId === farm.id)
        .map((p) => ({
          ...p,
          cropName: cropRows.find((c) => c.id === p.cropId)?.name || 'Mixed Horticulture',
        })),
    }));

    return res.json({ farms: enriched });
  } catch (error) {
    return next(error);
  }
});

router.get('/farms/:id', requireAuth, requireRole('FARMER', 'EXPORTER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const farmId = parsePositiveInt(req.params.id);
    if (!farmId) {
      return res.status(400).json({ error: 'Invalid farm ID.' });
    }
    const [farm] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
    if (!farm) {
      return res.status(404).json({ error: 'Farm not found.' });
    }
    if (req.user!.role === 'FARMER' && farm.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only view your own farms.' });
    }
    const plotRows = await db.select().from(farmPlots).where(eq(farmPlots.farmId, farm.id)).orderBy(farmPlots.id);
    return res.json({ farm: { ...farm, plots: plotRows } });
  } catch (error) {
    return next(error);
  }
});

router.post('/farms', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const { name, district, block, village, latitude, longitude, totalAreaAcres, organicStatus, initialCropId } =
      req.body || {};

    const cleanName = sanitizeRequiredText(name, 140);
    const cleanBlock = sanitizeRequiredText(block, 100);
    const cleanVillage = sanitizeRequiredText(village, 100);
    if (!cleanName || !cleanBlock || !cleanVillage) {
      return res.status(400).json({ error: 'Farm name, block, and village are required.' });
    }

    const validDistrict = parseAllowedEnum(district, ALLOWED_DISTRICTS);
    if (!validDistrict) {
      return res.status(400).json({ error: 'District must be Kandhamal or Koraput.' });
    }

    const area = parsePositiveNumber(totalAreaAcres, 50000);
    if (!area) {
      return res.status(400).json({ error: 'Valid farm area in acres is required.' });
    }

    const defaultCoords =
      validDistrict === 'Kandhamal' ? { lat: 20.4781, lng: 84.2335 } : { lat: 18.8135, lng: 82.7123 };

    const rawLat = latitude !== undefined && latitude !== '' ? Number(latitude) : NaN;
    const rawLng = longitude !== undefined && longitude !== '' ? Number(longitude) : NaN;
    const lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : defaultCoords.lat;
    const lng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : defaultCoords.lng;

    let validatedCropId: number | null = null;
    if (initialCropId !== undefined && initialCropId !== null && initialCropId !== '') {
      validatedCropId = parsePositiveInt(initialCropId);
      if (!validatedCropId) {
        return res.status(400).json({ error: 'Invalid initial crop identifier.' });
      }
      const [cropRow] = await db.select({ id: crops.id }).from(crops).where(eq(crops.id, validatedCropId)).limit(1);
      if (!cropRow) {
        return res.status(404).json({ error: 'Selected initial crop not found.' });
      }
    }

    const [created] = await db
      .insert(farms)
      .values({
        farmerId: req.user!.id,
        name: cleanName,
        district: validDistrict,
        block: cleanBlock,
        village: cleanVillage,
        latitude: lat,
        longitude: lng,
        totalAreaAcres: area,
        organicStatus: sanitizeOptionalText(organicStatus, 100) || 'GAP Compliant',
      })
      .returning();

    let createdPlot = null;
    if (validatedCropId) {
      const [plot] = await db
        .insert(farmPlots)
        .values({
          farmId: created.id,
          cropId: validatedCropId,
          plotCode: `${validDistrict.slice(0, 3).toUpperCase()}-P${created.id}`,
          soilType: 'Red Laterite Loam',
          irrigationType: 'Drip + Rainfed',
          areaAcres: area,
        })
        .returning();
      createdPlot = plot;
    }

    await logAudit(
      req.user!.id,
      req.user!.email,
      'FARM_CREATED',
      'Farm',
      String(created.id),
      `Registered ${created.name} (${validDistrict})`
    );

    return res.status(201).json({ farm: { ...created, plots: createdPlot ? [createdPlot] : [] } });
  } catch (error) {
    return next(error);
  }
});

router.put('/farms/:id', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const farmId = parsePositiveInt(req.params.id);
    if (!farmId) {
      return res.status(400).json({ error: 'Invalid farm ID.' });
    }

    const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Farm not found.' });
    }
    if (req.user!.role === 'FARMER' && existing.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only edit your own farms.' });
    }

    const { name, district, block, village, totalAreaAcres, organicStatus } = req.body || {};
    const validArea = totalAreaAcres !== undefined ? parsePositiveNumber(totalAreaAcres, 50000) : existing.totalAreaAcres;
    if (!validArea) {
      return res.status(400).json({ error: 'Valid positive area in acres is required.' });
    }

    const [updated] = await db
      .update(farms)
      .set({
        name: sanitizeOptionalText(name, 140) || existing.name,
        district: parseAllowedEnum(district, ALLOWED_DISTRICTS) || existing.district,
        block: sanitizeOptionalText(block, 100) || existing.block,
        village: sanitizeOptionalText(village, 100) || existing.village,
        totalAreaAcres: validArea,
        organicStatus: sanitizeOptionalText(organicStatus, 100) || existing.organicStatus,
      })
      .where(eq(farms.id, farmId))
      .returning();

    return res.json({ farm: updated });
  } catch (error) {
    return next(error);
  }
});

router.delete('/farms/:id', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const farmId = parsePositiveInt(req.params.id);
    if (!farmId) {
      return res.status(400).json({ error: 'Invalid farm ID.' });
    }

    const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Farm not found.' });
    }
    if (req.user!.role === 'FARMER' && existing.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'You can only delete your own farms.' });
    }

    await db.delete(farms).where(eq(farms.id, farmId));
    await logAudit(req.user!.id, req.user!.email, 'FARM_DELETED', 'Farm', String(farmId), `Deleted ${existing.name}`);
    return res.json({ deleted: true, id: farmId });
  } catch (error) {
    return next(error);
  }
});

router.post('/farms/:id/plots', requireAuth, requireRole('FARMER', 'ADMIN'), async (req: AuthRequest, res, next) => {
  try {
    const farmId = parsePositiveInt(req.params.id);
    if (!farmId) {
      return res.status(400).json({ error: 'Invalid farm ID.' });
    }

    const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Farm not found.' });
    }
    if (req.user!.role === 'FARMER' && existing.farmerId !== req.user!.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { plotCode, soilType, irrigationType, areaAcres, cropId } = req.body || {};
    const cleanPlotCode = sanitizeRequiredText(plotCode, 40);
    const validArea = parsePositiveNumber(areaAcres, 50000);
    if (!cleanPlotCode || !validArea) {
      return res.status(400).json({ error: 'Valid plot code and positive area in acres are required.' });
    }

    let validCropId: number | null = null;
    if (cropId !== undefined && cropId !== null && cropId !== '') {
      validCropId = parsePositiveInt(cropId);
      if (!validCropId) {
        return res.status(400).json({ error: 'Invalid crop ID.' });
      }
    }

    const [created] = await db
      .insert(farmPlots)
      .values({
        farmId,
        cropId: validCropId,
        plotCode: cleanPlotCode,
        soilType: sanitizeOptionalText(soilType, 80) || 'Red Laterite Loam',
        irrigationType: sanitizeOptionalText(irrigationType, 80) || 'Rainfed',
        areaAcres: validArea,
      })
      .returning();

    return res.status(201).json({ plot: created });
  } catch (error) {
    return next(error);
  }
});

export default router;
