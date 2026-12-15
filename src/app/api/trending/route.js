import { getDb, schema } from '@/db';
import { errorJson, json, staffName, withStaff } from '@/lib/api';
import { MAX_NAME, MAX_TRENDING, normalizeTrendingUrl } from '@/lib/trending';
import { loadTrending } from '@/lib/trendingData';

export const dynamic = 'force-dynamic';

// รายการแถบ Trending (สาธารณะ)
export async function GET() {
  return json({ items: await loadTrending() });
}

// บันทึกทั้งรายการ (ลำดับใน array = อันดับ) — ทีมงานเท่านั้น
export async function PUT(request) {
  return withStaff(async (staff) => {
    const body = await request.json().catch(() => null);
    const input = Array.isArray(body?.items) ? body.items : null;
    if (!input) return errorJson('ข้อมูลไม่ถูกต้อง');
    if (input.length > MAX_TRENDING) return errorJson(`ใส่ได้สูงสุด ${MAX_TRENDING} รายการ`);

    const items = [];
    for (const [i, item] of input.entries()) {
      const name = String(item?.name ?? '').trim();
      const searches = Number(item?.searches ?? 0);
      const url = normalizeTrendingUrl(item?.url);
      if (!name) return errorJson(`อันดับ ${i + 1}: ต้องใส่ชื่อเกม`);
      if (name.length > MAX_NAME) return errorJson(`อันดับ ${i + 1}: ชื่อยาวเกิน ${MAX_NAME} ตัวอักษร`);
      if (!Number.isInteger(searches) || searches < 0 || searches > 2_000_000_000) {
        return errorJson(`อันดับ ${i + 1}: ยอดค้นหาไม่ถูกต้อง`);
      }
      if (url === null) return errorJson(`อันดับ ${i + 1}: ลิงก์ไม่ถูกต้อง (ใช้ https://... หรือ /หน้าในเว็บ)`);
      items.push({ name, searches, url, position: i });
    }

    const db = getDb();
    try {
      await db.transaction(async (tx) => {
        await tx.delete(schema.trendingTopics);
        if (items.length) await tx.insert(schema.trendingTopics).values(items);
        await tx.insert(schema.activityLogs).values({
          action: 'update',
          actor: staffName(staff),
          articleTitle: 'แถบ Trending หน้าแรก',
          summary: `อัปเดตแถบ Trending ${items.length} รายการ: ${items.map((t) => t.name).join(', ')}`.slice(0, 500),
        });
      });
    } catch (err) {
      if ((err?.cause?.code || err?.code) === '42P01') {
        return errorJson('ฐานข้อมูลยังไม่มีตาราง trending_topics — ต้องรัน migration (npm run db:migrate) ก่อน', 503);
      }
      throw err;
    }

    return json({ items: await loadTrending() });
  });
}
