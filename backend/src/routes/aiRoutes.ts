import { Router } from 'express';
import { Type } from '@google/genai';
import { desc, eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import {
  agriculturalBatches,
  crops,
  mrlStandards,
  pesticideApplications,
  pesticideLabels,
  pesticides,
} from '../../../src/db/schema.ts';
import { calculatePhiStatus } from '../../../src/lib/compliance.ts';
import { getGeminiClient } from '../config/env.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { createRateLimiter } from '../middleware/security.ts';
import { parseAllowedEnum, sanitizeOptionalText, sanitizeRequiredText } from '../middleware/validate.ts';
import { ensureSeedData } from '../services/seedService.ts';

const router = Router();
const ALLOWED_LANGUAGES = ['en', 'hi', 'or'] as const;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyPrefix: 'ai',
  message: 'AI assistant rate limit reached. Please wait a minute before sending another request.',
});

// AI Agricultural & Multilingual Voice Assistant (Authenticated, Grounded strictly in PostgreSQL datasets)
router.post('/ai/chat', requireAuth, aiRateLimiter, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const { message, language = 'en', batchCode } = req.body || {};
    const cleanMessage = sanitizeRequiredText(message, 2000);
    if (!cleanMessage) {
      return res.status(400).json({ error: 'Question or voice transcript is required (max 2000 characters).' });
    }

    const validLanguage = parseAllowedEnum(language, ALLOWED_LANGUAGES) || 'en';
    const cleanBatchCode = sanitizeOptionalText(batchCode, 80);

    // Gather verified regulatory datasets from PostgreSQL; scope batch & spray context by role
    const role = req.user!.role;
    const mrlRows = await db.select().from(mrlStandards);
    const pesticideRows = await db.select().from(pesticides);
    const labelRows = await db.select().from(pesticideLabels);
    const allBatchRows =
      role === 'FARMER'
        ? await db
            .select()
            .from(agriculturalBatches)
            .where(eq(agriculturalBatches.farmerId, req.user!.id))
            .orderBy(desc(agriculturalBatches.createdAt))
        : await db.select().from(agriculturalBatches).orderBy(desc(agriculturalBatches.createdAt));

    const batchRows =
      role === 'EXPORTER'
        ? allBatchRows.filter((b) => Boolean(b.exportDestination && b.exportDestination.trim()))
        : role === 'LABORATORY'
        ? []
        : allBatchRows;

    const cropRows = await db.select().from(crops);
    const allowedBatchIds = new Set(batchRows.map((b) => b.id));
    const sprayRows =
      role === 'FARMER'
        ? await db
            .select()
            .from(pesticideApplications)
            .where(eq(pesticideApplications.farmerId, req.user!.id))
            .orderBy(desc(pesticideApplications.applicationDate))
        : role === 'LABORATORY'
        ? []
        : (
            await db
              .select()
              .from(pesticideApplications)
              .orderBy(desc(pesticideApplications.applicationDate))
          ).filter((s) => allowedBatchIds.has(s.batchId));

    const today = new Date().toISOString().slice(0, 10);

    // Build grounded spray + PHI context for batches
    const relevantBatches = cleanBatchCode
      ? batchRows.filter((b) => b.batchCode.toLowerCase() === cleanBatchCode.toLowerCase())
      : batchRows.slice(0, 4);

    const groundedSprayContext = relevantBatches.map((b) => {
      const crop = cropRows.find((c) => c.id === b.cropId)?.name || 'Ginger';
      const sprays = sprayRows
        .filter((s) => s.batchId === b.id)
        .map((s) => {
          const phi = calculatePhiStatus(s.applicationDate, s.phiDaysApplied, today);
          return {
            pesticideName: s.pesticideName,
            activeIngredient: s.activeIngredient,
            applicationDate: s.applicationDate,
            phiDays: phi.phiDays,
            earliestHarvestDate: phi.earliestHarvestDate,
            remainingDays: phi.remainingDays,
            status: phi.status,
          };
        });
      return {
        batchCode: b.batchCode,
        crop,
        exportDestination: b.exportDestination,
        sprays,
      };
    });

    const groundedLabels = labelRows.map((l) => {
      const p = pesticideRows.find((pr) => pr.id === l.pesticideId);
      return {
        brandName: p?.brandName || 'Unknown',
        activeIngredient: p?.activeIngredient || 'Unknown',
        crop: l.cropName,
        phiDays: l.phiDays,
        maxDosagePerAcre: l.maxDosagePerAcre,
        regulatoryRef: l.regulatoryRef,
      };
    });

    const groundedMrls = mrlRows.map((m) => ({
      crop: m.cropName,
      activeIngredient: m.activeIngredient,
      destination: m.destination,
      mrlLimit: m.mrlLimit !== null ? `${m.mrlLimit} ${m.unit}` : 'Data unavailable',
      source: m.regulatorySource,
      lastUpdated: m.lastUpdated,
      notes: m.notes,
    }));

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Gemini AI service is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const langInstruction =
      validLanguage === 'or'
        ? 'Respond primarily in Odia (ଓଡ଼ିଆ script, with clear transliteration or key regulatory terms in English where helpful for farm/export accuracy).'
        : validLanguage === 'hi'
        ? 'Respond in clear, natural Hindi (हिन्दी script) with accurate technical terms.'
        : 'Respond in clear, concise English.';

    const systemInstruction = `You are AgroTrace AI, an agricultural export compliance and pesticide residue advisor for Odisha farmers (Kandhamal & Koraput districts growing Ginger, Turmeric, and Vegetables).

CRITICAL SAFETY & GROUNDING RULES:
1. NEVER invent or guess pesticide dosages, Pre-Harvest Intervals (PHI), or Maximum Residue Limits (MRLs).
2. Answer ONLY using the verified database records provided below in JSON. If a specific pesticide, crop, or destination limit is missing from the provided dataset, explicitly state "Data unavailable in verified registry" and recommend consulting a NABL laboratory or Directorate of Horticulture officer.
3. For harvest timing questions (including Odia transliterated questions like "Mu kete dina pare ada harvest kariparibi?" meaning "After how many days can I harvest ginger?"), cite the exact batch code, last spray date, verified label PHI days, earliest eligible harvest date, and remaining waiting days from the VERIFIED_BATCH_PHI_RECORDS below.
4. Always include a "Verified Sources" section listing the exact regulatory sources from the context.
5. ${langInstruction}
6. Current reference date: ${today}.`;

    const promptPayload = `USER QUESTION (${validLanguage}): ${cleanMessage}

VERIFIED_MRL_STANDARDS:
${JSON.stringify(groundedMrls, null, 2)}

VERIFIED_PESTICIDE_LABELS:
${JSON.stringify(groundedLabels, null, 2)}

VERIFIED_BATCH_PHI_RECORDS:
${JSON.stringify(groundedSprayContext, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptPayload,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Grounded, clear agricultural compliance response in the requested language.',
            },
            speechText: {
              type: Type.STRING,
              description: 'Short natural spoken version of the answer suitable for Text-to-Speech.',
            },
            sources: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'List of exact regulatory sources or verified batch/label references used.',
            },
            detectedIntent: {
              type: Type.STRING,
              description: 'One of: PHI_HARVEST_TIMING, MRL_EXPORT_CHECK, PESTICIDE_LABEL_GUIDANCE, GENERAL_COMPLIANCE',
            },
          },
          required: ['reply', 'speechText', 'sources', 'detectedIntent'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      reply: parsed.reply || 'Unable to generate grounded response.',
      speechText: parsed.speechText || parsed.reply || '',
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      detectedIntent: parsed.detectedIntent || 'GENERAL_COMPLIANCE',
      language: validLanguage,
    });
  } catch (error) {
    return next(error);
  }
});

// OCR Pesticide Bottle Label Scanning via Gemini Multimodal Vision
router.post('/ai/scan-label', requireAuth, aiRateLimiter, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Pesticide bottle label image is required.' });
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    if (!cleanBase64 || cleanBase64.length > 8_000_000) {
      return res.status(400).json({ error: 'Uploaded label image is empty or exceeds the 6 MB limit.' });
    }

    const safeMime =
      typeof mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(mimeType.toLowerCase())
        ? mimeType.toLowerCase()
        : 'image/jpeg';

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini AI service is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanBase64,
            },
          },
          {
            text: 'Perform OCR on this agricultural pesticide bottle label image. Extract only text visibly present on the label: productName, activeIngredient, manufacturer, and available label instructions/warnings. Do not invent values not shown on the label; return "Not visible on label" if absent.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            productName: { type: Type.STRING },
            activeIngredient: { type: Type.STRING },
            manufacturer: { type: Type.STRING },
            labelInstructions: { type: Type.STRING },
            confidenceNote: { type: Type.STRING },
          },
          required: ['productName', 'activeIngredient', 'manufacturer', 'labelInstructions'],
        },
      },
    });

    const extracted = JSON.parse(response.text || '{}');

    // Cross-reference with verified pesticide registry in PostgreSQL
    const allPesticides = await db.select().from(pesticides);
    const matched = allPesticides.find(
      (p) =>
        (extracted.activeIngredient &&
          p.activeIngredient.toLowerCase().includes(String(extracted.activeIngredient).toLowerCase())) ||
        (extracted.productName &&
          p.brandName.toLowerCase().includes(String(extracted.productName).toLowerCase()))
    );

    let verifiedLabels: Array<typeof pesticideLabels.$inferSelect> = [];
    if (matched) {
      verifiedLabels = await db
        .select()
        .from(pesticideLabels)
        .where(eq(pesticideLabels.pesticideId, matched.id));
    }

    return res.json({
      extracted,
      matchedPesticide: matched || null,
      verifiedLabels,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
