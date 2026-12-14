import { Redis } from 'ioredis';
import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@socialvert/shared';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

export const pubRedis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
});

export const EVENTS_CHANNEL = 'socialvert:events';

export const queues = {
  ingestLogs: new Queue(QUEUE_NAMES.INGEST_LOGS, { connection: redis }),
  slaScanner: new Queue(QUEUE_NAMES.SLA_SCANNER, { connection: redis }),
  sheetsSync: new Queue(QUEUE_NAMES.SHEETS_SYNC, { connection: redis }),
  aiSynthesis: new Queue(QUEUE_NAMES.AI_SYNTHESIS, { connection: redis }),
  notifications: new Queue(QUEUE_NAMES.NOTIFICATIONS, { connection: redis }),
};

export async function publishRealtimeEvent(event: {
  type: string;
  payload: Record<string, unknown>;
}) {
  await pubRedis.publish(
    EVENTS_CHANNEL,
    JSON.stringify({
      ...event,
      timestamp: new Date().toISOString(),
    })
  );
}

/**
 * Coalesced BullMQ job enqueue for Google Sheets sync.
 * Multiple rapid updates within 10s coalesce into a single batchUpdate call per tab.
 */
export async function enqueueSheetsSync(tab: 'Daily_SOD_EOD' | 'Client_Progress' | 'Delayed_Tasks' | 'Weekly_KPIs' | 'ALL' = 'ALL') {
  const bucket = Math.floor(Date.now() / 10_000);
  await queues.sheetsSync.add(
    `sync-${tab}`,
    { tab },
    {
      jobId: `sheets-sync-${tab}-${bucket}`,
      delay: 10_000,
      attempts: 8,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    }
  );
}

export async function closeQueues() {
  await Promise.all([
    queues.ingestLogs.close(),
    queues.slaScanner.close(),
    queues.sheetsSync.close(),
    queues.aiSynthesis.close(),
    queues.notifications.close(),
    redis.quit(),
    pubRedis.quit(),
  ]);
}
