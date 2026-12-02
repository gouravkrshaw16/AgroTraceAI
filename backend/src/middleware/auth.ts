import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db, isDatabaseConnectionError } from '../../../src/db/index.ts';
import { users } from '../../../src/db/schema.ts';
import { adminAuth } from '../config/firebase-admin.ts';
import { EnvironmentConfigurationError, getJwtSecret, isJwtConfigured } from '../config/env.ts';

export const SESSION_COOKIE_NAME = 'agrotrace_session';
export const JWT_ISSUER = 'agrotrace-ai';
export const JWT_AUDIENCE = 'agrotrace-api';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'FARMER' | 'EXPORTER' | 'LABORATORY' | 'ADMIN';
  district: string | null;
  organization: string | null;
  languagePref: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authSource?: 'bearer-jwt' | 'cookie-jwt' | 'firebase';
}

interface CustomJwtPayload {
  userId: number;
  uid: string;
  role: string;
  tokenType: string;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  return Boolean(req.secure || proto === 'https');
}

export function setSessionCookie(res: Response, req: Request, token: string, maxAgeSeconds = 86400) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, req: Request) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

function verifyCookieMutationOrigin(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

function inspectJwtHeaderAlg(token: string): { alg?: string; kid?: string } {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return {};
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return {
      alg: typeof header?.alg === 'string' ? header.alg : undefined,
      kid: typeof header?.kid === 'string' ? header.kid : undefined,
    };
  } catch {
    return {};
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token = '';
  let source: 'bearer' | 'cookie' | null = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
    source = 'bearer';
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME].trim();
      source = 'cookie';
    }
  }

  if (!token || !source) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  if (source === 'cookie' && isMutatingMethod(req.method) && !verifyCookieMutationOrigin(req)) {
    return res.status(403).json({ error: 'Cross-site request validation failed.' });
  }

  const headerMeta = inspectJwtHeaderAlg(token);
  const isCustomHs256Token = headerMeta.alg === 'HS256' || (source === 'cookie' && !headerMeta.kid);

  if (isCustomHs256Token) {
    try {
      const secret = getJwtSecret();
      const decoded = jwt.verify(token, secret, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }) as Partial<CustomJwtPayload>;

      if (
        typeof decoded?.userId !== 'number' ||
        typeof decoded?.uid !== 'string' ||
        decoded?.tokenType !== 'access'
      ) {
        return res.status(401).json({ error: 'Invalid authentication token claims.' });
      }

      const [dbUser] = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          district: users.district,
          organization: users.organization,
          languagePref: users.languagePref,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.id, decoded.userId))
        .limit(1);

      if (!dbUser) {
        return res.status(401).json({ error: 'Account not found.' });
      }
      if (!dbUser.isActive) {
        return res.status(403).json({ error: 'Account has been deactivated by an administrator.' });
      }

      req.user = {
        id: dbUser.id,
        uid: dbUser.uid,
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role as AuthenticatedUser['role'],
        district: dbUser.district,
        organization: dbUser.organization,
        languagePref: dbUser.languagePref,
      };
      req.authSource = source === 'cookie' ? 'cookie-jwt' : 'bearer-jwt';
      return next();
    } catch (err: unknown) {
      if (err instanceof EnvironmentConfigurationError) {
        return res.status(503).json({ error: err.message });
      }
      if (isDatabaseConnectionError(err)) {
        return res.status(503).json({ error: 'Database service temporarily unavailable.' });
      }
      if (err instanceof jwt.TokenExpiredError) {
        if (source === 'cookie') clearSessionCookie(res, req);
        return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      }
      if (source === 'cookie') clearSessionCookie(res, req);
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }
  }

  // Verify Firebase ID Token (Google Sign-In, RS256 with kid)
  if (source === 'cookie') {
    clearSessionCookie(res, req);
    return res.status(401).json({ error: 'Invalid session cookie.' });
  }

  try {
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const email = (decodedFirebase.email || `${decodedFirebase.uid}@agrotrace.in`).toLowerCase();
    const fullName = decodedFirebase.name || email.split('@')[0];

    const [syncedUser] = await db
      .insert(users)
      .values({
        uid: decodedFirebase.uid,
        email,
        fullName,
        role: 'FARMER',
        district: 'Kandhamal',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        district: users.district,
        organization: users.organization,
        languagePref: users.languagePref,
        isActive: users.isActive,
      });

    if (!syncedUser.isActive) {
      return res.status(403).json({ error: 'Account has been deactivated by an administrator.' });
    }

    req.user = {
      id: syncedUser.id,
      uid: syncedUser.uid,
      email: syncedUser.email,
      fullName: syncedUser.fullName,
      role: syncedUser.role as AuthenticatedUser['role'],
      district: syncedUser.district,
      organization: syncedUser.organization,
      languagePref: syncedUser.languagePref,
    };
    req.authSource = 'firebase';
    return next();
  } catch (err: unknown) {
    if (isDatabaseConnectionError(err)) {
      return res.status(503).json({ error: 'Database service temporarily unavailable.' });
    }
    if (!isJwtConfigured() && !headerMeta.kid) {
      return res.status(503).json({ error: 'JWT_SECRET environment variable is required.' });
    }
    console.error('Firebase token verification failed:', err instanceof Error ? err.message : err);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireRole(...allowedRoles: Array<'FARMER' | 'EXPORTER' | 'LABORATORY' | 'ADMIN'>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}
