import type { FastifyInstance } from 'fastify';
import { getDb, tasks, clients, users, eq, inArray, asc } from '@socialvert/db';
import { CreateTaskSchema } from '@socialvert/shared';
import { enqueueSheetsSync, publishRealtimeEvent, redis } from '../lib/redis.js';

export async function registerTaskRoutes(app: FastifyInstance) {
  const db = getDb();

  // GET /api/v1/tasks/delayed
  app.get<{
    Querystring: { clientCode?: string; attribution?: string; role?: string };
  }>('/api/v1/tasks/delayed', async (request) => {
    const rows = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        category: tasks.category,
        status: tasks.status,
        progressPct: tasks.progressPct,
        blockerType: tasks.blockerType,
        blockerReason: tasks.blockerReason,
        dueAt: tasks.dueAt,
        slaEscalationLevel: tasks.slaEscalationLevel,
        clientCode: clients.code,
        clientName: clients.name,
        assigneeName: users.fullName,
        assigneeRole: users.role,
      })
      .from(tasks)
      .innerJoin(clients, eq(tasks.clientId, clients.id))
      .innerJoin(users, eq(tasks.assigneeId, users.id))
      .where(inArray(tasks.status, ['DELAYED', 'BLOCKED']))
      .orderBy(asc(tasks.dueAt));

    const { clientCode, attribution, role } = request.query;
    const filtered = rows.filter((r) => {
      if (clientCode && r.clientCode !== clientCode.toUpperCase()) return false;
      if (attribution && r.blockerType !== attribution) return false;
      if (role && r.assigneeRole !== role) return false;
      return true;
    });

    return { tasks: filtered };
  });

  // GET /api/v1/tasks/user/:discordId (for Discord Bot Select Menus)
  app.get<{ Params: { discordId: string } }>('/api/v1/tasks/user/:discordId', async (request) => {
    const { discordId } = request.params;
    const cacheKey = `cache:user:tasks:${discordId}`;
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const [user] = await db.select().from(users).where(eq(users.discordId, discordId));
    if (!user) return { user: null, tasks: [] };

    const openTasks = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        progressPct: tasks.progressPct,
        dueAt: tasks.dueAt,
        clientCode: clients.code,
      })
      .from(tasks)
      .innerJoin(clients, eq(tasks.clientId, clients.id))
      .where(eq(tasks.assigneeId, user.id));

    const active = openTasks.filter((t) => t.status !== 'COMPLETED');
    const payload = { user, tasks: active };
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 60);
    return payload;
  });

  // POST /api/v1/tasks
  app.post('/api/v1/tasks', async (request, reply) => {
    const parsed = CreateTaskSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const [client] = await db
      .select()
      .from(clients)
      .where(eq(clients.code, input.clientCode.toUpperCase()));
    if (!client) {
      return reply.code(404).send({ error: `Client ${input.clientCode} not found` });
    }

    const [assignee] = await db
      .select()
      .from(users)
      .where(eq(users.discordId, input.assigneeDiscordId));
    if (!assignee) {
      return reply.code(404).send({ error: `Assignee Discord ID ${input.assigneeDiscordId} not found` });
    }

    const dueAt = new Date(Date.now() + input.dueHoursFromNow * 3600_000);
    const [created] = await db
      .insert(tasks)
      .values({
        clientId: client.id,
        assigneeId: assignee.id,
        title: input.title,
        category: input.category,
        estimatedHours: input.estimatedHours.toFixed(2),
        dueAt,
      })
      .returning();

    await redis.del(`cache:clients:overview`, `cache:user:tasks:${input.assigneeDiscordId}`);
    await enqueueSheetsSync('Client_Progress');
    await publishRealtimeEvent({
      type: 'TASK_CREATED',
      payload: { clientCode: client.code, title: created.title, assignee: assignee.fullName },
    });

    return reply.code(201).send({ task: created });
  });
}
