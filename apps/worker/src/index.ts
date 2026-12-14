import { Redis } from 'ioredis';
import { Worker, Queue } from 'bullmq';
import {
  QUEUE_NAMES,
  evaluateTaskEscalation,
  isWithinQuietHours,
  type TaskCategory,
} from '@socialvert/shared';
import { getDb, closeDb, tasks, clients, users, slaAlerts, eq, ne } from '@socialvert/db';
import { syncToGoogleSheets } from './services/sheets.js';
import { classifyBlockerWithAI, generateWeeklyReportWithMapReduce } from './services/ai.js';
import { sendDiscordChannelMessage, sendDiscordDirectMessage } from './services/discord-notify.js';
import pino from 'pino';

const logger = pino({ name: 'socialvert-worker' });
const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

const slaQueue = new Queue(QUEUE_NAMES.SLA_SCANNER, { connection });
const notifQueue = new Queue(QUEUE_NAMES.NOTIFICATIONS, { connection });
const sheetsQueue = new Queue(QUEUE_NAMES.SHEETS_SYNC, { connection });

// Register repeatable SLA scan every 15 minutes
await slaQueue.add(
  'scan-overdue-tasks',
  {},
  {
    repeat: { pattern: '*/15 * * * *' },
    jobId: 'sla-scanner-cron',
    removeOnComplete: 50,
  }
);

// Worker 1: SLA & Delay Scanner
const slaWorker = new Worker(
  QUEUE_NAMES.SLA_SCANNER,
  async () => {
    const db = getDb();
    const now = new Date();
    const openTasks = await db.select().from(tasks).where(ne(tasks.status, 'COMPLETED'));
    const allUsers = await db.select().from(users);
    const allClients = await db.select().from(clients);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const clientMap = new Map(allClients.map((c) => [c.id, c]));

    const quietStart = Number(process.env.QUIET_HOURS_START ?? 22);
    const quietEnd = Number(process.env.QUIET_HOURS_END ?? 8);
    let escalatedCount = 0;

    for (const task of openTasks) {
      const assignee = userMap.get(task.assigneeId);
      const client = clientMap.get(task.clientId);
      const inQuietHours = isWithinQuietHours(
        now,
        assignee?.timezone ?? process.env.DEFAULT_TIMEZONE ?? 'Asia/Kolkata',
        quietStart,
        quietEnd
      );

      const decision = evaluateTaskEscalation({
        now,
        dueAt: task.dueAt,
        lastProgressAt: task.lastProgressAt,
        currentLevel: task.slaEscalationLevel,
        category: task.category as TaskCategory,
        blockerType: task.blockerType,
        inQuietHours,
      });

      if (!decision.shouldEscalate) continue;

      await db
        .update(tasks)
        .set({
          status: task.status === 'BLOCKED' ? 'BLOCKED' : 'DELAYED',
          slaEscalationLevel: decision.targetLevel,
        })
        .where(eq(tasks.id, task.id));

      const alertChannel =
        decision.targetLevel === 1
          ? `DM:${assignee?.discordId ?? 'unknown'}`
          : process.env.DISCORD_OPS_ALERT_CHANNEL_ID ?? '#ops-alerts';

      await db.insert(slaAlerts).values({
        taskId: task.id,
        level: decision.targetLevel,
        reason: decision.reason,
        notifiedChannel: alertChannel,
      });

      await notifQueue.add('sla-escalation', {
        level: decision.targetLevel,
        discordId: assignee?.discordId,
        userName: assignee?.fullName ?? 'Assignee',
        clientCode: client?.code ?? 'CLIENT',
        taskTitle: task.title,
        reason: decision.reason,
        blockerType: task.blockerType,
      });

      escalatedCount++;
    }

    if (escalatedCount > 0) {
      await sheetsQueue.add(
        'sync-Delayed_Tasks',
        { tab: 'Delayed_Tasks' },
        { jobId: `sheets-sync-Delayed_Tasks-${Math.floor(Date.now() / 10_000)}`, delay: 10_000 }
      );
    }

    logger.info({ scanned: openTasks.length, escalatedCount }, 'Completed SLA scan cycle');
    return { scanned: openTasks.length, escalatedCount };
  },
  { connection, concurrency: 2 }
);

// Worker 2: Coalesced Google Sheets Sync
const sheetsWorker = new Worker(
  QUEUE_NAMES.SHEETS_SYNC,
  async () => {
    return await syncToGoogleSheets();
  },
  { connection, concurrency: 1 }
);

// Worker 3: AI Synthesis (Blocker classification + Weekly Map-Reduce)
const aiWorker = new Worker(
  QUEUE_NAMES.AI_SYNTHESIS,
  async (job) => {
    if (job.name === 'classify-blocker') {
      const classification = await classifyBlockerWithAI(job.data);
      logger.info({ logId: job.data.logId, classification }, 'Classified EOD blocker via AI');
      return classification;
    }

    if (job.name === 'generate-weekly-report') {
      const result = await generateWeeklyReportWithMapReduce(Boolean(job.data?.forceRefresh));
      const reportChannel = process.env.DISCORD_WEEKLY_REPORT_CHANNEL_ID;
      await sendDiscordChannelMessage(
        reportChannel,
        `📊 **Socialvert AI Weekly Productivity Report**\n${result.report.markdownSummary}`
      );
      return { reportId: result.report.id, cached: result.cached };
    }
  },
  {
    connection,
    concurrency: 5,
    limiter: { max: 30, duration: 60_000 },
  }
);

// Worker 4: Notifications Dispatcher
const notificationsWorker = new Worker(
  QUEUE_NAMES.NOTIFICATIONS,
  async (job) => {
    const opsChannel = process.env.DISCORD_OPS_ALERT_CHANNEL_ID;

    if (job.name === 'sla-escalation') {
      const { level, discordId, userName, clientCode, taskTitle, reason, blockerType } = job.data;
      const tag = blockerType === 'CLIENT_DEPENDENCY' ? '🟡 [CLIENT WAIT]' : '🔴 [INTERNAL SLA]';
      const msg = `${tag} **Tier-${level} Alert** | **${clientCode}** — *${taskTitle}* (${userName}): ${reason}`;

      if (level === 1 && discordId) {
        await sendDiscordDirectMessage(discordId, `⏰ Friendly reminder: ${msg}`);
      } else {
        await sendDiscordChannelMessage(opsChannel, msg);
      }
    } else if (job.name === 'blocker-alert') {
      const { userName, clientCode, taskTitle, attribution, urgency, reason } = job.data;
      await sendDiscordChannelMessage(
        opsChannel,
        `🚨 **Blocker Escalated [${urgency}]** by **${userName}** | **${clientCode}** (${attribution})\nTask: *${taskTitle}*\nReason: ${reason}`
      );
    }
  },
  { connection, concurrency: 10 }
);

for (const w of [slaWorker, sheetsWorker, aiWorker, notificationsWorker]) {
  w.on('failed', (job, err) => {
    logger.error({ queue: w.name, jobId: job?.id, err: err.message }, 'Worker job failed');
  });
}

logger.info('Socialvert BullMQ workers started (sla-scanner, sheets-sync, ai-synthesis, notifications)');

const shutdown = async () => {
  await Promise.all([
    slaWorker.close(),
    sheetsWorker.close(),
    aiWorker.close(),
    notificationsWorker.close(),
    slaQueue.close(),
    notifQueue.close(),
    sheetsQueue.close(),
    connection.quit(),
    closeDb(),
  ]);
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
