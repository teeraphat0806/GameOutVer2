import { count } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { articleToRow, rowToArticle } from '@/db/mappers';
import { json, withStaff } from '@/lib/api';

// ใส่บทความตั้งต้นเมื่อตารางยังว่าง (ทีมงานเท่านั้น) — พฤติกรรมเดียวกับของเดิม
export async function POST(request) {
  return withStaff(async () => {
    const db = getDb();
    const [{ value }] = await db.select({ value: count() }).from(schema.articles);
    if (value > 0) return json({ articles: null });

    const body = await request.json();
    const list = Array.isArray(body?.articles) ? body.articles : [];
    if (list.length === 0) return json({ articles: [] });

    const rows = list.map((art, idx) =>
      articleToRow({ ...art, createdAt: art.createdAt || new Date(Date.now() - idx * 60000).toISOString() })
    );
    const seeded = await db.insert(schema.articles).values(rows).onConflictDoNothing().returning();
    return json({ articles: seeded.map(rowToArticle) });
  });
}
