import type { FastifyReply, FastifyRequest } from 'fastify';

export async function verifyInternalAuth(request: FastifyRequest, reply: FastifyReply) {
  const expected = process.env.INTERNAL_SERVICE_SECRET;
  if (!expected) return; // Allow local dev if unset

  const header = request.headers['x-service-secret'] ?? request.headers.authorization;
  const token = typeof header === 'string' ? header.replace(/^Bearer\s+/i, '') : '';

  if (token !== expected) {
    return reply.code(401).send({ error: 'Unauthorized internal service request' });
  }
}
