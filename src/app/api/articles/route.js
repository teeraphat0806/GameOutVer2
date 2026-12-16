import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { articleToRow, rowToArticle } from '@/db/mappers';
import { errorJson, json, withStaff } from '@/lib/api';
import { MOCK_ARTICLES } from '@/lib/mockArticles';

export const dynamic = 'force-dynamic';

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
    const { id, ...rest } = row;
    const [saved] = await getDb()
      .insert(schema.articles)
      .values(row)
      .onConflictDoUpdate({ target: schema.articles.id, set: rest })
      .returning();
    return json({ article: rowToArticle(saved) });
  });
}
