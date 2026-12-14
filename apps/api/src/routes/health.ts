import type { FastifyInstance } from 'fastify';
import { getDb, sql } from '@socialvert/db';
import { queues, redis } from '../lib/redis.js';

export async function registerHealthRoutes(app: FastifyInstance) {
  const db = getDb();

  app.get('/health', async (_request, reply) => {
    try {
      await db.execute(sql`SELECT 1`);
      const pong = await redis.ping();
      const [ingestCounts, sheetsCounts, aiCounts] = await Promise.all([
        queues.ingestLogs.getJobCounts(),
        queues.sheetsSync.getJobCounts(),
        queues.aiSynthesis.getJobCounts(),
      ]);

      return {
        status: 'ok',
        postgres: 'connected',
        redis: pong === 'PONG' ? 'connected' : 'degraded',
        queues: {
          ingestLogs: ingestCounts,
          sheetsSync: sheetsCounts,
          aiSynthesis: aiCounts,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      return reply.code(503).send({
        status: 'error',
        error: err instanceof Error ? err.message : 'Health check failed',
      });
    }
  });
}
