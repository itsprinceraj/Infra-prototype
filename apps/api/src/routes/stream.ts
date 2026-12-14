import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import { EVENTS_CHANNEL } from '../lib/redis.js';

export async function registerStreamRoutes(app: FastifyInstance) {
  app.get('/api/v1/stream/events', async (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    const sub = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      maxRetriesPerRequest: null,
    });

    const sendEvent = (event: string, data: string) => {
      reply.raw.write(`event: ${event}\ndata: ${data}\n\n`);
    };

    sendEvent('connected', JSON.stringify({ status: 'subscribed' }));

    await sub.subscribe(EVENTS_CHANNEL);
    sub.on('message', (_channel, message) => {
      sendEvent('ops-event', message);
    });

    const heartbeat = setInterval(() => {
      reply.raw.write(': heartbeat\n\n');
    }, 20_000);

    request.raw.on('close', async () => {
      clearInterval(heartbeat);
      await sub.unsubscribe(EVENTS_CHANNEL);
      await sub.quit();
    });

    return reply;
  });
}
