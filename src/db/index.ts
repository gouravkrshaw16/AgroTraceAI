import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function getPoolConfig() {
  const host = process.env.SQL_HOST?.trim();
  const isUnixSocket = Boolean(host && host.startsWith('/'));
  const useSsl = !isUnixSocket && process.env.SQL_SSL === 'true';

  return {
    host,
    ...(isUnixSocket ? {} : { port: Number(process.env.SQL_PORT) || 5432 }),
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ssl: useSsl ? { rejectUnauthorized: true } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(getPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL pool client:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export interface DatabaseHealth {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

export async function checkDatabaseConnection(): Promise<DatabaseHealth> {
  const start = Date.now();
  try {
    await pool.query('SELECT 1');
    return {
      ok: true,
      latencyMs: Date.now() - start,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Database connectivity check failed';
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: message,
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}

const PG_CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08003',
  '08006',
]);

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  const code = record.code || record.cause?.code;
  return Boolean(code && PG_CONNECTION_ERROR_CODES.has(code));
}
