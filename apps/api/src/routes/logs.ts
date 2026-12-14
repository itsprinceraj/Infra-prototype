import type { FastifyInstance } from 'fastify';
import { getDb, users, clients, tasks, dailyLogs, eq, and, desc } from '@socialvert/db';
import {
  SodSubmissionSchema,
  EodSubmissionSchema,
  BlockerReportSchema,
  getLocalDateString,
} from '@socialvert/shared';
import { enqueueSheetsSync, publishRealtimeEvent, queues, redis } from '../lib/redis.js';

export async function registerLogRoutes(app: FastifyInstance) {
  const db = getDb();

  // POST /api/v1/logs/sod
  app.post('/api/v1/logs/sod', async (request, reply) => {
    const parsed = SodSubmissionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const input = parsed.data;

    // Idempotency check
    const existingByIdem = await db
      .select()
      .from(dailyLogs)
      .where(eq(dailyLogs.idempotencyKey, input.idempotencyKey));
    if (existingByIdem.length > 0) {
      return reply.code(200).send({ status: 'duplicate_ignored', log: existingByIdem[0] });
    }

    // Resolve or auto-register Discord user as CONTENT_STRATEGIST fallback
    let [user] = await db.select().from(users).where(eq(users.discordId, input.discordId));
    if (!user) {
      [user] = await db
        .insert(users)
        .values({
          discordId: input.discordId,
          fullName: input.displayName ?? `DiscordUser-${input.discordId.slice(-4)}`,
          role: 'CONTENT_STRATEGIST',
        })
        .returning();
    }

    const logDate = input.logDate ?? getLocalDateString(new Date(), user.timezone);

    // Update or create planned tasks for today
    for (const item of input.tasks) {
      if (item.taskId) {
        await db
          .update(tasks)
          .set({ status: 'IN_PROGRESS', lastProgressAt: new Date() })
          .where(eq(tasks.id, item.taskId));
      } else {
        const [client] = await db
          .select()
          .from(clients)
          .where(eq(clients.code, item.clientCode.toUpperCase()));
        if (client) {
          await db.insert(tasks).values({
            clientId: client.id,
            assigneeId: user.id,
            title: item.title,
            category: user.role === 'VIDEO_EDITOR' ? 'VIDEO_EDIT' : 'SCRIPT',
            status: 'IN_PROGRESS',
            dueAt: new Date(Date.now() + 12 * 3600_000),
          });
        }
      }
    }

    const [savedLog] = await db
      .insert(dailyLogs)
      .values({
        idempotencyKey: input.idempotencyKey,
        userId: user.id,
        logDate,
        type: 'SOD',
        summary: input.summary,
        blockersRaw: input.earlyBlockerNote ?? null,
        structuredPayload: input.tasks,
      })
      .onConflictDoUpdate({
        target: [dailyLogs.userId, dailyLogs.logDate, dailyLogs.type],
        set: {
          idempotencyKey: input.idempotencyKey,
          summary: input.summary,
          blockersRaw: input.earlyBlockerNote ?? null,
          structuredPayload: input.tasks,
        },
      })
      .returning();

    await redis.del(`cache:clients:overview`, `cache:user:tasks:${input.discordId}`);
    await enqueueSheetsSync('Daily_SOD_EOD');
    await publishRealtimeEvent({
      type: 'SOD_SUBMITTED',
      payload: {
        userName: user.fullName,
        role: user.role,
        logDate,
        taskCount: input.tasks.length,
        summary: input.summary,
      },
    });

    return reply.code(201).send({ status: 'accepted', log: savedLog });
  });

  // POST /api/v1/logs/eod
  app.post('/api/v1/logs/eod', async (request, reply) => {
    const parsed = EodSubmissionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const existingByIdem = await db
      .select()
      .from(dailyLogs)
      .where(eq(dailyLogs.idempotencyKey, input.idempotencyKey));
    if (existingByIdem.length > 0) {
      return reply.code(200).send({ status: 'duplicate_ignored', log: existingByIdem[0] });
    }

    let [user] = await db.select().from(users).where(eq(users.discordId, input.discordId));
    if (!user) {
      [user] = await db
        .insert(users)
        .values({
          discordId: input.discordId,
          fullName: input.displayName ?? `DiscordUser-${input.discordId.slice(-4)}`,
          role: 'VIDEO_EDITOR',
        })
        .returning();
    }

    const logDate = input.logDate ?? getLocalDateString(new Date(), user.timezone);
    const blockerNotes: string[] = [];

    for (const item of input.tasks) {
      if (item.blockerReason) {
        blockerNotes.push(`[${item.clientCode}] (${item.blockerType}) ${item.blockerReason}`);
      }
      if (item.taskId) {
        const [existingTask] = await db.select().from(tasks).where(eq(tasks.id, item.taskId));
        const nextHours = Number(existingTask?.actualHours ?? 0) + item.hoursSpent;
        await db
          .update(tasks)
          .set({
            status: item.status,
            progressPct: item.status === 'COMPLETED' ? 100 : item.progressPct,
            actualHours: nextHours.toFixed(2),
            blockerType: item.blockerType,
            blockerReason: item.blockerReason ?? null,
            lastProgressAt: new Date(),
            completedAt: item.status === 'COMPLETED' ? new Date() : null,
          })
          .where(eq(tasks.id, item.taskId));
      } else {
        const [client] = await db
          .select()
          .from(clients)
          .where(eq(clients.code, item.clientCode.toUpperCase()));
        if (client) {
          await db.insert(tasks).values({
            clientId: client.id,
            assigneeId: user.id,
            title: item.title,
            category: user.role === 'VIDEO_EDITOR' ? 'VIDEO_EDIT' : 'SCRIPT',
            status: item.status,
            progressPct: item.status === 'COMPLETED' ? 100 : item.progressPct,
            actualHours: item.hoursSpent.toFixed(2),
            blockerType: item.blockerType,
            blockerReason: item.blockerReason ?? null,
            dueAt: new Date(Date.now() + 24 * 3600_000),
            completedAt: item.status === 'COMPLETED' ? new Date() : null,
          });
        }
      }
    }

    const blockersRaw = blockerNotes.length > 0 ? blockerNotes.join(' | ') : null;

    const [savedLog] = await db
      .insert(dailyLogs)
      .values({
        idempotencyKey: input.idempotencyKey,
        userId: user.id,
        logDate,
        type: 'EOD',
        summary: input.summary,
        blockersRaw,
        moodScore: input.moodScore ?? null,
        structuredPayload: input.tasks,
      })
      .onConflictDoUpdate({
        target: [dailyLogs.userId, dailyLogs.logDate, dailyLogs.type],
        set: {
          idempotencyKey: input.idempotencyKey,
          summary: input.summary,
          blockersRaw,
          moodScore: input.moodScore ?? null,
          structuredPayload: input.tasks,
        },
      })
      .returning();

    await redis.del(`cache:clients:overview`, `cache:user:tasks:${input.discordId}`);
    await enqueueSheetsSync('ALL');

    if (blockersRaw) {
      await queues.aiSynthesis.add(
        'classify-blocker',
        { logId: savedLog.id, userName: user.fullName, role: user.role, blockersRaw },
        { attempts: 4, backoff: { type: 'exponential', delay: 3000 } }
      );
    }

    await publishRealtimeEvent({
      type: 'EOD_SUBMITTED',
      payload: {
        userName: user.fullName,
        role: user.role,
        logDate,
        hasBlocker: Boolean(blockersRaw),
        summary: input.summary,
      },
    });

    return reply.code(201).send({ status: 'accepted', log: savedLog });
  });

  // POST /api/v1/logs/blocker
  app.post('/api/v1/logs/blocker', async (request, reply) => {
    const parsed = BlockerReportSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const input = parsed.data;

    const [user] = await db.select().from(users).where(eq(users.discordId, input.discordId));
    if (input.taskId) {
      await db
        .update(tasks)
        .set({
          status: 'BLOCKED',
          blockerType: input.attribution,
          blockerReason: input.reason,
          lastProgressAt: new Date(),
        })
        .where(eq(tasks.id, input.taskId));
    }

    await queues.notifications.add('blocker-alert', {
      userName: user?.fullName ?? input.discordId,
      clientCode: input.clientCode,
      taskTitle: input.taskTitle,
      attribution: input.attribution,
      urgency: input.urgency,
      reason: input.reason,
    });

    await redis.del(`cache:clients:overview`);
    await enqueueSheetsSync('Delayed_Tasks');
    await publishRealtimeEvent({
      type: 'BLOCKER_FLAGGED',
      payload: {
        userName: user?.fullName ?? input.discordId,
        clientCode: input.clientCode,
        urgency: input.urgency,
        attribution: input.attribution,
        reason: input.reason,
      },
    });

    return reply.code(202).send({ status: 'blocker_queued' });
  });

  // GET /api/v1/logs/recent
  app.get('/api/v1/logs/recent', async () => {
    const rows = await db
      .select({
        id: dailyLogs.id,
        logDate: dailyLogs.logDate,
        type: dailyLogs.type,
        summary: dailyLogs.summary,
        blockersRaw: dailyLogs.blockersRaw,
        structuredPayload: dailyLogs.structuredPayload,
        createdAt: dailyLogs.createdAt,
        userName: users.fullName,
        userRole: users.role,
      })
      .from(dailyLogs)
      .innerJoin(users, eq(dailyLogs.userId, users.id))
      .orderBy(desc(dailyLogs.createdAt))
      .limit(20);

    return { logs: rows };
  });
}
