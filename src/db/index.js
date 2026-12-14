import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

// ใช้ connection เดิมซ้ำระหว่าง hot reload ตอน dev
const globalForDb = globalThis;

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('ยังไม่ได้ตั้งค่า DATABASE_URL');
  return postgres(url, { max: 10, prepare: false });
}

export function getDb() {
  if (!globalForDb.__gameoutDb) {
    globalForDb.__gameoutDb = drizzle(createClient(), { schema });
  }
  return globalForDb.__gameoutDb;
}

export { schema };
