import type { FastifyInstance } from 'fastify';
import { getDb, clients, tasks, users, eq } from '@socialvert/db';
import { redis } from '../lib/redis.js';

export async function registerClientRoutes(app: FastifyInstance) {
  const db = getDb();

  // GET /api/v1/clients/overview
  app.get('/api/v1/clients/overview', async () => {
    const cacheKey = 'cache:clients:overview';
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const allClients = await db.select().from(clients);
    const allTasks = await db.select().from(tasks);
    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u]));

    const overview = allClients.map((client) => {
      const clientTasks = allTasks.filter((t) => t.clientId === client.id);
      const completed = clientTasks.filter((t) => t.status === 'COMPLETED').length;
      const inProgress = clientTasks.filter(
        (t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW' || t.status === 'PLANNED'
      ).length;
      const delayedOrBlocked = clientTasks.filter(
        (t) => t.status === 'DELAYED' || t.status === 'BLOCKED'
      );
      const clientSideDelays = delayedOrBlocked.filter(
        (t) => t.blockerType === 'CLIENT_DEPENDENCY'
      ).length;
      const internalDelays = delayedOrBlocked.length - clientSideDelays;

      const avgProgress =
        clientTasks.length > 0
          ? Math.round(clientTasks.reduce((acc, t) => acc + t.progressPct, 0) / clientTasks.length)
          : 0;

      const lead = client.accountLeadId ? userMap.get(client.accountLeadId) : null;

      return {
        id: client.id,
        code: client.code,
        name: client.name,
        accountLead: lead?.fullName ?? 'Unassigned',
        healthScore: client.healthScore,
        monthlyVideoQuota: client.monthlyVideoQuota,
        monthlyScriptQuota: client.monthlyScriptQuota,
        metrics: {
          totalTasks: clientTasks.length,
          completed,
          inProgress,
          delayed: delayedOrBlocked.length,
          clientSideDelays,
          internalDelays,
          avgProgressPct: avgProgress,
        },
      };
    });

    const response = { clients: overview };
    await redis.set(cacheKey, JSON.stringify(response), 'EX', 30);
    return response;
  });

  // GET /api/v1/clients/:code/tasks
  app.get<{ Params: { code: string } }>('/api/v1/clients/:code/tasks', async (request, reply) => {
    const code = request.params.code.toUpperCase();
    const [client] = await db.select().from(clients).where(eq(clients.code, code));
    if (!client) {
      return reply.code(404).send({ error: `Client ${code} not found` });
    }

    const clientTasks = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        category: tasks.category,
        status: tasks.status,
        progressPct: tasks.progressPct,
        blockerType: tasks.blockerType,
        blockerReason: tasks.blockerReason,
        dueAt: tasks.dueAt,
        assigneeName: users.fullName,
        assigneeRole: users.role,
      })
      .from(tasks)
      .innerJoin(users, eq(tasks.assigneeId, users.id))
      .where(eq(tasks.clientId, client.id));

    return { client, tasks: clientTasks };
  });
}
