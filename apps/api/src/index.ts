import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { closeDb } from '@socialvert/db';
import { closeQueues, redis } from './lib/redis.js';
import { verifyInternalAuth } from './lib/auth.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerLogRoutes } from './routes/logs.js';
import { registerClientRoutes } from './routes/clients.js';
import { registerTaskRoutes } from './routes/tasks.js';
import { registerTeamRoutes } from './routes/team.js';
import { registerReportRoutes } from './routes/reports.js';
import { registerStreamRoutes } from './routes/stream.js';

export async function buildApiServer() {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
  });

  await app.register(cors, {
    origin: process.env.WEB_URL ?? true,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
    redis,
  });

  // Protect internal mutation routes when INTERNAL_SERVICE_SECRET is set
  app.addHook('onRequest', async (request, reply) => {
    if (request.url.startsWith('/api/v1/logs/') && request.method === 'POST') {
      await verifyInternalAuth(request, reply);
    }
  });

  await registerHealthRoutes(app);
  await registerLogRoutes(app);
  await registerClientRoutes(app);
  await registerTaskRoutes(app);
  await registerTeamRoutes(app);
  await registerReportRoutes(app);
  await registerStreamRoutes(app);

  return app;
}

if (process.argv[1]?.endsWith('index.js') || process.argv[1]?.endsWith('index.ts')) {
  const port = Number(process.env.API_PORT ?? 4000);
  const app = await buildApiServer();

  const shutdown = async () => {
    await app.close();
    await closeQueues();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port, host: '0.0.0.0' });
}
