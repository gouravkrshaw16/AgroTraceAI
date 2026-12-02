import { GoogleGenAI } from '@google/genai';
import type { SignOptions } from 'jsonwebtoken';

export class EnvironmentConfigurationError extends Error {
  public readonly statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'EnvironmentConfigurationError';
  }
}

const MIN_PRODUCTION_JWT_LENGTH = 32;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new EnvironmentConfigurationError(
      'JWT_SECRET environment variable is required. Configure a permanent secret in .env or Settings > Secrets.'
    );
  }
  if (process.env.NODE_ENV === 'production' && secret.length < MIN_PRODUCTION_JWT_LENGTH) {
    throw new EnvironmentConfigurationError(
      `JWT_SECRET must be at least ${MIN_PRODUCTION_JWT_LENGTH} characters in production.`
    );
  }
  return secret;
}

export function getJwtExpiresIn(): SignOptions['expiresIn'] {
  const raw = process.env.JWT_EXPIRES_IN?.trim();
  if (!raw) return '24h';
  if (/^\d+(s|m|h|d)$/i.test(raw)) {
    return raw as SignOptions['expiresIn'];
  }
  const asNum = Number(raw);
  if (Number.isFinite(asNum) && asNum > 0) {
    return asNum;
  }
  return '24h';
}

export function isJwtConfigured(): boolean {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) return false;
  if (process.env.NODE_ENV === 'production' && secret.length < MIN_PRODUCTION_JWT_LENGTH) {
    return false;
  }
  return true;
}

export interface EnvValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateStartupEnv(): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const requiredDbVars = ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'] as const;
  for (const key of requiredDbVars) {
    if (!process.env[key]?.trim()) {
      errors.push(`Missing required PostgreSQL environment variable: ${key}`);
    }
  }

  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    const msg =
      'Missing required JWT_SECRET environment variable. Email/password JWT signing and verification will be disabled until JWT_SECRET is configured.';
    if (process.env.NODE_ENV === 'production') {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  } else if (jwtSecret.length < MIN_PRODUCTION_JWT_LENGTH) {
    const msg = `JWT_SECRET is shorter than ${MIN_PRODUCTION_JWT_LENGTH} characters; use at least ${MIN_PRODUCTION_JWT_LENGTH} random bytes/chars.`;
    if (process.env.NODE_ENV === 'production') {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
    warnings.push(
      'GEMINI_API_KEY is not configured. AI label OCR and multilingual advisory routes will return HTTP 503 until configured.'
    );
  }

  if (!process.env.APP_URL?.trim()) {
    warnings.push('APP_URL is not set; falling back to request origin for QR verification links.');
  }

  if (errors.length > 0) {
    throw new Error(`Startup environment validation failed:\n- ${errors.join('\n- ')}`);
  }

  if (warnings.length > 0) {
    console.warn(`[AgroTrace Env Warning]\n- ${warnings.join('\n- ')}`);
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
