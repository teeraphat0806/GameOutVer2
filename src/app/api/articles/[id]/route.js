import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { errorJson, json, withStaff } from '@/lib/api';

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isSafeInteger(numId)) return errorJson('id ไม่ถูกต้อง');

  return withStaff(async () => {
    await getDb().delete(schema.articles).where(eq(schema.articles.id, numId));
    return json({ ok: true });
  });
}
