import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { articleToRow, rowToArticle } from '@/db/mappers';
import { errorJson, json, withStaff } from '@/lib/api';
import { MOCK_ARTICLES } from '@/lib/mockArticles';

export const dynamic = 'force-dynamic';
const MAX_FEATURED = 5;

// อ่านบทความทั้งหมด (สาธารณะ)
export async function GET() {
  if (process.env.USE_MOCK_DB === 'true') {
    return json({ articles: MOCK_ARTICLES });
  }
  try {
    const rows = await getDb()
      .select()
      .from(schema.articles)
      .orderBy(desc(schema.articles.createdAt));
    return json({ articles: rows.map(rowToArticle) });
  } catch (err) {
    console.error(err);
    return errorJson('เชื่อมต่อฐานข้อมูลไม่สำเร็จ', 503);
  }
}

// เพิ่มหรือแก้ไขบทความ (ทีมงานเท่านั้น)
export async function POST(request) {
  return withStaff(async () => {
    const body = await request.json();
    const row = articleToRow(body?.article || {});
    if (process.env.USE_MOCK_DB === 'true') {
      return json({ article: rowToArticle({ ...row, createdAt: new Date() }) });
    }
    const { id, ...rest } = row;
    const db = getDb();
    const [saved] = await db
      .insert(schema.articles)
      .values(row)
      .onConflictDoUpdate({ target: schema.articles.id, set: rest })
      .returning();

    // จำกัดข่าวเด่นในฐานข้อมูลไม่ให้เกิน 5 ข่าว (ปลดข่าวเก่าที่เกินออกอัตโนมัติ)
    if (saved.featured) {
      const others = await db
        .select({ id: schema.articles.id })
        .from(schema.articles)
        .where(and(eq(schema.articles.featured, true), ne(schema.articles.id, saved.id)))
        .orderBy(desc(schema.articles.createdAt));

      const excessIds = others.slice(MAX_FEATURED - 1).map((o) => o.id);
      if (excessIds.length) {
        await db
          .update(schema.articles)
          .set({ featured: false })
          .where(inArray(schema.articles.id, excessIds));
      }
    }

    return json({ article: rowToArticle(saved) });
  });
}
