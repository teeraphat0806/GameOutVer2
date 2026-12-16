import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { rowToLog } from '@/db/mappers';
import { errorJson, json, staffName, withStaff } from '@/lib/api';

export const dynamic = 'force-dynamic';

const ACTIONS = new Set(['create', 'update', 'delete', 'upload_image']);

export async function GET(request) {
  return withStaff(async () => {
    if (process.env.USE_MOCK_DB === 'true') {
      return json({ logs: [] });
    }
    const limit = Math.min(Number(new URL(request.url).searchParams.get('limit')) || 100, 500);
    const rows = await getDb()
      .select()
      .from(schema.activityLogs)
      .orderBy(desc(schema.activityLogs.createdAt))
      .limit(limit);
    return json({ logs: rows.map(rowToLog) });
  });
}

export async function POST(request) {
  return withStaff(async (staff) => {
    const body = await request.json();
    if (!ACTIONS.has(body?.action)) return errorJson('action ไม่ถูกต้อง');

    const articleId = Number(body.articleId);
    const [saved] = await getDb()
      .insert(schema.activityLogs)
      .values({
        articleId: Number.isSafeInteger(articleId) && articleId > 0 ? articleId : null,
        action: body.action,
        // ผู้กระทำมาจาก session ฝั่งเซิร์ฟเวอร์ ไม่เชื่อค่าจาก client
        actor: staffName(staff),
        articleTitle: String(body.articleTitle || ''),
        summary: String(body.summary || ''),
        previousText: body.previousText ?? null,
        newText: body.newText ?? null,
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
      })
      .returning();
    return json({ log: rowToLog(saved) });
  });
}
