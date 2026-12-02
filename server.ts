import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateStartupEnv } from './backend/src/config/env.ts';
import { corsMiddleware, securityHeaders } from './backend/src/middleware/security.ts';
import { apiNotFoundHandler, globalErrorHandler } from './backend/src/middleware/errorHandler.ts';
import { checkDatabaseConnection, closeDatabasePool } from './src/db/index.ts';
import authRoutes from './backend/src/routes/authRoutes.ts';
import farmRoutes from './backend/src/routes/farmRoutes.ts';
import sprayPhiRoutes from './backend/src/routes/sprayPhiRoutes.ts';
import mrlExportRoutes from './backend/src/routes/mrlExportRoutes.ts';
import labAdminRoutes from './backend/src/routes/labAdminRoutes.ts';
import aiRoutes from './backend/src/routes/aiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Validate required environment variables at startup
validateStartupEnv();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(corsMiddleware);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check verifying live PostgreSQL connectivity
app.get('/api/health', async (_req, res) => {
  const dbHealth = await checkDatabaseConnection();
  const statusCode = dbHealth.ok ? 200 : 503;
  return res.status(statusCode).json({
    status: dbHealth.ok ? 'ok' : 'degraded',
    service: 'AgroTrace AI API',
    database: dbHealth.ok ? 'connected' : 'unavailable',
    latencyMs: dbHealth.latencyMs,
  });
});

// Mount REST API routes
app.use('/api/auth', authRoutes);
app.use('/api', farmRoutes);
app.use('/api', sprayPhiRoutes);
app.use('/api', mrlExportRoutes);
app.use('/api', labAdminRoutes);
app.use('/api', aiRoutes);

// Catch unmatched /api/* endpoints before SPA fallback
app.use(apiNotFoundHandler);

let httpServer: http.Server | null = null;

async function startServer() {
  const dbHealth = await checkDatabaseConnection();
  if (!dbHealth.ok) {
    console.error(`[AgroTrace DB Error] Initial PostgreSQL connectivity check failed: ${dbHealth.error}`);
  } else {
    console.log(`AgroTrace PostgreSQL connection verified (${dbHealth.latencyMs}ms).`);
  }

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized error handling middleware
  app.use(globalErrorHandler);

  httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgroTrace AI server listening on http://0.0.0.0:${PORT}`);
  });
}

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down AgroTrace AI gracefully...`);
  if (httpServer) {
    await new Promise<void>((resolve) => {
      httpServer!.close(() => resolve());
    });
  }
  await closeDatabasePool();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

startServer().catch(async (err) => {
  console.error('Failed to start AgroTrace AI server:', err);
  await closeDatabasePool();
  process.exit(1);
});
