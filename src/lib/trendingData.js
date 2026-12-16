import 'server-only';
import { asc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { trendingTopics as fallbackTopics } from '@/data/mockData';
import { parseSearches } from '@/lib/trending';

const FALLBACK = fallbackTopics.map((t, i) => ({
  id: t.id,
  name: t.name,
  searches: parseSearches(t.count) || 0,
  url: '',
  position: i,
}));

// รายการแถบ Trending เรียงตามอันดับ; ถ้ายังไม่มีตาราง (ยังไม่ migrate) หรือฐานข้อมูลล่ม ใช้ข้อมูลเดิม
export async function loadTrending() {
  if (process.env.USE_MOCK_DB === 'true') {
    return FALLBACK;
  }
  try {
    const t = schema.trendingTopics;
    return await getDb()
      .select({ id: t.id, name: t.name, searches: t.searches, url: t.url, position: t.position })
      .from(t)
      .orderBy(asc(t.position), asc(t.id));
  } catch (err) {
    console.error('โหลดแถบ Trending ไม่สำเร็จ:', err?.cause?.message || err?.message);
    return FALLBACK;
  }
}
