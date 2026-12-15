import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { json, withStaff } from '@/lib/api';
import { thaiDay } from '@/lib/thaiDay';

export const dynamic = 'force-dynamic';

const DAY_MS = 24 * 60 * 60 * 1000;
const rows = (result) => (Array.isArray(result) ? result : result?.rows || []);

// ตารางที่ยังไม่ถูกสร้าง (ยังไม่ได้รัน migration) → ถือว่าไม่มีข้อมูล แทนที่จะทำให้ทั้งหน้าพัง
const isMissingTable = (err) => (err?.cause?.code || err?.code) === '42P01';
async function optionalRows(promise, fallback = []) {
  try {
    return rows(await promise);
  } catch (err) {
    if (isMissingTable(err)) return fallback;
    throw err;
  }
}

// สรุปยอดเข้าชมเว็บ (ทีมงานเท่านั้น)
// ยอดรวม = ยอดที่เว็บนับเอง (page_views/daily_visitors) + ยอดที่นำเข้าจาก CSV (stats_imports)
export async function GET(request) {
  return withStaff(async () => {
    const days = Math.min(366, Math.max(7, Number(request.nextUrl.searchParams.get('days')) || 30));
    const now = new Date();
    const today = thaiDay(now);
    const yesterday = thaiDay(new Date(now.getTime() - DAY_MS));
    const from7 = thaiDay(new Date(now.getTime() - 6 * DAY_MS));
    const fromRange = thaiDay(new Date(now.getTime() - (days - 1) * DAY_MS));
    const db = getDb();

    // ยิงทีละคำสั่ง (ไม่ใช้ Promise.all) เพื่อลดการแย่ง connection
    const summarize = async (from, to) => {
      const [v] = rows(await db.execute(sql`
        select coalesce(sum(views), 0)::int as views from page_views where day between ${from} and ${to}`));
      const [u] = rows(await db.execute(sql`
        select count(distinct visitor_id)::int as visitors from daily_visitors where day between ${from} and ${to}`));
      const [im] = await optionalRows(db.execute(sql`
        select coalesce(sum(views), 0)::int as views, coalesce(sum(visitors), 0)::int as visitors
        from stats_imports where day between ${from} and ${to}`));
      return { views: (v?.views || 0) + (im?.views || 0), visitors: (u?.visitors || 0) + (im?.visitors || 0) };
    };

    const todayStats = await summarize(today, today);
    const yesterdayStats = await summarize(yesterday, yesterday);
    const last7 = await summarize(from7, today);
    const range = await summarize(fromRange, today);
    const allTime = await summarize('2000-01-01', today);

    const dailyViews = rows(await db.execute(sql`
      select day::text as day, sum(views)::int as views
      from page_views where day between ${fromRange} and ${today} group by day`));
    const dailyVisitors = rows(await db.execute(sql`
      select day::text as day, count(*)::int as visitors
      from daily_visitors where day between ${fromRange} and ${today} group by day`));

    const dailyImports = await optionalRows(db.execute(sql`
      select day::text as day, sum(views)::int as views, sum(visitors)::int as visitors
      from stats_imports where day between ${fromRange} and ${today} group by day`));

    const viewsByDay = new Map(dailyViews.map((r) => [r.day, r.views]));
    const visitorsByDay = new Map(dailyVisitors.map((r) => [r.day, r.visitors]));
    for (const r of dailyImports) {
      viewsByDay.set(r.day, (viewsByDay.get(r.day) || 0) + r.views);
      visitorsByDay.set(r.day, (visitorsByDay.get(r.day) || 0) + r.visitors);
    }
    const daily = Array.from({ length: days }, (_, i) => {
      const day = thaiDay(new Date(now.getTime() - (days - 1 - i) * DAY_MS));
      return { day, views: viewsByDay.get(day) || 0, visitors: visitorsByDay.get(day) || 0 };
    });

    const topPagesQuery = (withImports) => db.execute(sql`
      select pv.path, sum(pv.views)::int as views, max(a.title) as title
      from (
        select path, views from page_views where day between ${fromRange} and ${today}
        ${withImports ? sql`union all
        select path, views from stats_imports where day between ${fromRange} and ${today}` : sql``}
      ) pv
      left join articles a
        on pv.path ~ '^/article/[0-9]+$' and a.id = substring(pv.path from '[0-9]+$')::bigint
      group by pv.path
      having sum(pv.views) > 0
      order by views desc
      limit 10`);
    const topPages = await optionalRows(topPagesQuery(true), null) ?? rows(await topPagesQuery(false));

    const [imported] = await optionalRows(
      db.execute(sql`
        select count(*)::int as rows, min(day)::text as "from", max(day)::text as "to",
               coalesce(sum(views), 0)::int as views
        from stats_imports`),
      [{ rows: 0, from: null, to: null, views: 0 }]
    );

    return json({
      days,
      imported,
      today: todayStats,
      yesterday: yesterdayStats,
      last7,
      range,
      allTime,
      daily,
      topPages,
    });
  });
}
