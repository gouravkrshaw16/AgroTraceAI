import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../../src/db/index.ts';
import { farmerProfiles, laboratories, users } from '../../../src/db/schema.ts';
import { getJwtExpiresIn, getJwtSecret } from '../config/env.ts';
import {
  AuthRequest,
  clearSessionCookie,
  JWT_AUDIENCE,
  JWT_ISSUER,
  requireAuth,
  setSessionCookie,
} from '../middleware/auth.ts';
import { createRateLimiter } from '../middleware/security.ts';
import {
  parseAllowedEnum,
  parseValidEmail,
  sanitizeOptionalText,
  sanitizeRequiredText,
} from '../middleware/validate.ts';
import { ensureSeedData, logAudit } from '../services/seedService.ts';

const router = Router();

const ALLOWED_SELF_ROLES = ['FARMER', 'EXPORTER', 'LABORATORY'] as const;
const ALLOWED_DISTRICTS = ['Kandhamal', 'Koraput'] as const;
const ALLOWED_LANGUAGES = ['en', 'hi', 'or'] as const;

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

function signToken(userId: number, uid: string, role: string): string {
  return jwt.sign(
    { userId, uid, role, tokenType: 'access' },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn: getJwtExpiresIn(),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    await ensureSeedData();
    const { email, password, fullName, role, district, organization, phone, languagePref } = req.body || {};

    const normalizedEmail = parseValidEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }
    const cleanName = sanitizeRequiredText(fullName, 120);
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name is required (at least 2 characters).' });
    }

    const normalizedRole = parseAllowedEnum(String(role || 'FARMER').toUpperCase(), ALLOWED_SELF_ROLES);
    if (!normalizedRole) {
      return res.status(400).json({
        error: 'Self-registration is available for FARMER, EXPORTER, or LABORATORY roles.',
      });
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const validDistrict = parseAllowedEnum(district, ALLOWED_DISTRICTS) || 'Kandhamal';
    const validLanguage = parseAllowedEnum(languagePref, ALLOWED_LANGUAGES) || 'en';
    const cleanOrg = sanitizeOptionalText(organization, 160);
    const cleanPhone = sanitizeOptionalText(phone, 32);

    const passwordHash = await bcrypt.hash(password, 10);
    const uid = `usr-${crypto.randomUUID()}`;
    const tokenSecretCheck = getJwtSecret();
    if (!tokenSecretCheck) {
      return res.status(503).json({ error: 'JWT_SECRET is not configured on the server.' });
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        passwordHash,
        fullName: cleanName,
        role: normalizedRole,
        district: validDistrict,
        organization: cleanOrg,
        phone: cleanPhone,
        languagePref: validLanguage,
      })
      .returning();

    if (normalizedRole === 'FARMER') {
      await db.insert(farmerProfiles).values({
        userId: created.id,
        fpoName: cleanOrg || `${validDistrict} Growers Collective`,
        registrationCode: `FPO-${validDistrict.slice(0, 3).toUpperCase()}-${created.id}-${Date.now().toString().slice(-4)}`,
        kycVerified: false,
        primaryDistrict: validDistrict,
        totalAcres: 0,
      });
    } else if (normalizedRole === 'LABORATORY') {
      await db.insert(laboratories).values({
        userId: created.id,
        labName: cleanOrg || `${cleanName} Residue Lab`,
        accreditationCode: `NABL-REG-${created.id}`,
        location: `${validDistrict}, Odisha`,
        contactEmail: normalizedEmail,
      });
    }

    await logAudit(created.id, created.email, 'USER_REGISTERED', 'User', String(created.id), `Registered as ${normalizedRole}`);

    const token = signToken(created.id, created.uid, created.role);
    setSessionCookie(res, req, token);

    return res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        district: created.district,
        organization: created.organization,
        phone: created.phone,
        languagePref: created.languagePref,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    await ensureSeedData();
    const { email, password } = req.body || {};

    const normalizedEmail = parseValidEmail(email);
    if (!normalizedEmail || typeof password !== 'string' || !password || password.length > 128) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    }

    const token = signToken(user.id, user.uid, user.role);
    setSessionCookie(res, req, token);

    await logAudit(user.id, user.email, 'USER_LOGIN', 'User', String(user.id), `Signed in (${user.role})`);

    return res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        district: user.district,
        organization: user.organization,
        phone: user.phone,
        languagePref: user.languagePref,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res, req);
  return res.json({ ok: true });
});

router.get('/profile', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await ensureSeedData();
    const [user] = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        district: users.district,
        organization: users.organization,
        phone: users.phone,
        languagePref: users.languagePref,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, req.user!.id))
      .limit(1);

    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    const [farmerProfile] = await db
      .select()
      .from(farmerProfiles)
      .where(eq(farmerProfiles.userId, req.user!.id))
      .limit(1);

    const [lab] = await db
      .select()
      .from(laboratories)
      .where(eq(laboratories.userId, req.user!.id))
      .limit(1);

    return res.json({ user, farmerProfile: farmerProfile || null, laboratory: lab || null });
  } catch (error) {
    return next(error);
  }
});

router.put('/profile', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { fullName, district, organization, phone, languagePref } = req.body || {};
    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (fullName !== undefined) {
      const cleanName = sanitizeRequiredText(fullName, 120);
      if (!cleanName || cleanName.length < 2) {
        return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      }
      updates.fullName = cleanName;
    }
    if (district !== undefined) {
      const validDistrict = parseAllowedEnum(district, ALLOWED_DISTRICTS);
      if (!validDistrict) {
        return res.status(400).json({ error: 'District must be Kandhamal or Koraput.' });
      }
      updates.district = validDistrict;
    }
    if (organization !== undefined) {
      updates.organization = sanitizeOptionalText(organization, 160);
    }
    if (phone !== undefined) {
      updates.phone = sanitizeOptionalText(phone, 32);
    }
    if (languagePref !== undefined) {
      const validLang = parseAllowedEnum(languagePref, ALLOWED_LANGUAGES);
      if (!validLang) {
        return res.status(400).json({ error: 'Language preference must be en, hi, or or.' });
      }
      updates.languagePref = validLang;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, req.user!.id))
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        district: users.district,
        organization: users.organization,
        phone: users.phone,
        languagePref: users.languagePref,
      });

    return res.json({ user: updated });
  } catch (error) {
    return next(error);
  }
});

export default router;
