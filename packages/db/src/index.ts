import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

const { Pool } = pg;

export function createDbPool(connectionString?: string) {
  return new Pool({
    connectionString:
      connectionString ??
      process.env.DATABASE_URL ??
      'postgresql://postgres:postgres@localhost:5432/socialvert_ops',
    max: 15,
    idleTimeoutMillis: 30_000,
  });
}

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let cachedPool: pg.Pool | null = null;

export function getDb(connectionString?: string) {
  if (!cachedDb) {
    cachedPool = createDbPool(connectionString);
    cachedDb = drizzle(cachedPool, { schema });
  }
  return cachedDb;
}

export async function closeDb() {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}

export * from './schema.js';
export { eq, and, desc, asc, gte, lte, ne, inArray, sql } from 'drizzle-orm';
