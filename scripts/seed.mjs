// ใส่บทความตัวอย่างจาก src/data/mockData.js ลงตาราง articles (ทำเฉพาะตอนตารางว่าง)
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import { count } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from '../src/db/schema.js';
import { articleToRow } from '../src/db/mappers.js';
import { latestNews } from '../src/data/mockData.js';

const client = postgres(process.env.DATABASE_URL, { max: 1 });
const db = drizzle(client, { schema });

const [{ value }] = await db.select({ value: count() }).from(schema.articles);
if (value > 0) {
  console.log(`ตาราง articles มีข้อมูลแล้ว ${value} แถว — ข้าม`);
} else {
  const rows = latestNews.map((art, idx) =>
    articleToRow({ ...art, createdAt: new Date(Date.now() - idx * 60000).toISOString() })
  );
  await db.insert(schema.articles).values(rows);
  console.log(`ใส่บทความตัวอย่าง ${rows.length} รายการแล้ว`);
}
await client.end();
