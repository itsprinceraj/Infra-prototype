import type { FastifyInstance } from 'fastify';
import { getDb, aiReports, desc, eq } from '@socialvert/db';
import { queues } from '../lib/redis.js';

export async function registerReportRoutes(app: FastifyInstance) {
  const db = getDb();

  // GET /api/v1/reports/weekly
  app.get('/api/v1/reports/weekly', async () => {
    const reports = await db
      .select()
      .from(aiReports)
      .where(eq(aiReports.scope, 'WEEKLY_TEAM'))
      .orderBy(desc(aiReports.createdAt))
      .limit(10);

    return { reports };
  });

  // POST /api/v1/reports/weekly/generate
  app.post('/api/v1/reports/weekly/generate', async (request, reply) => {
    const body = (request.body as { forceRefresh?: boolean } | undefined) ?? {};
    const job = await queues.aiSynthesis.add(
      'generate-weekly-report',
      { forceRefresh: Boolean(body.forceRefresh), triggeredAt: new Date().toISOString() },
      { attempts: 4, backoff: { type: 'exponential', delay: 3000 } }
    );

    return reply.code(202).send({ status: 'queued', jobId: job.id });
  });
}
