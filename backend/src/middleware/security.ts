import { Request, Response, NextFunction } from 'express';

export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  // Allow Google Sign-In OAuth popups while isolating window opener
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(self), microphone=(self)');
  next();
}

function normalizeOrigin(origin: string): string | null {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.protocol}//${parsed.host}`.toLowerCase();
  } catch {
    return null;
  }
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();

  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl) {
    const norm = normalizeOrigin(configuredAppUrl);
    if (norm) allowed.add(norm);
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req.headers.host;
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) || req.protocol || 'http';

  if (hostHeader) {
    allowed.add(`${proto}://${hostHeader}`.toLowerCase());
    allowed.add(`https://${hostHeader}`.toLowerCase());
    allowed.add(`http://${hostHeader}`.toLowerCase());
  }

  if (process.env.NODE_ENV !== 'production') {
    const port = Number(process.env.PORT) || 3000;
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
  }

  return allowed;
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const originHeader = req.headers.origin;
  if (!originHeader) {
    return next();
  }

  const normalizedOrigin = normalizeOrigin(originHeader);
  const allowedOrigins = getAllowedOrigins(req);

  if (!normalizedOrigin || !allowedOrigins.has(normalizedOrigin)) {
    if (req.path.startsWith('/api/')) {
      return res.status(403).json({ error: 'Cross-origin request blocked by CORS policy.' });
    }
    return next();
  }

  res.setHeader('Access-Control-Allow-Origin', originHeader);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  return next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > options.max) {
      const retrySeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySeconds));
      return res.status(429).json({
        error: options.message || 'Too many requests. Please wait a moment and try again.',
      });
    }

    return next();
  };
}
