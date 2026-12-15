import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { json, withStaff } from '@/lib/api';
import { thaiDay } from '@/lib/thaiDay';

export const dynamic = 'force-dynamic';

const DAY_MS = 24 * 60 * 60 * 1000;
const rows = (result) => (Array.isArray(result) ? result : result?.rows || []);

// สรุปยอดเข้าชมเว็บ (ทีมงานเท่านั้น)
export async function GET(request) {
  return withStaff(async () => {
    const days = Math.min(90, Math.max(7, Number(request.nextUrl.searchParams.get('days')) || 30));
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
      return { views: v?.views || 0, visitors: u?.visitors || 0 };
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

    const viewsByDay = new Map(dailyViews.map((r) => [r.day, r.views]));
    const visitorsByDay = new Map(dailyVisitors.map((r) => [r.day, r.visitors]));
    const daily = Array.from({ length: days }, (_, i) => {
      const day = thaiDay(new Date(now.getTime() - (days - 1 - i) * DAY_MS));
      return { day, views: viewsByDay.get(day) || 0, visitors: visitorsByDay.get(day) || 0 };
    });

    const topPages = rows(await db.execute(sql`
      select pv.path, sum(pv.views)::int as views, max(a.title) as title
      from page_views pv
      left join articles a
        on pv.path ~ '^/article/[0-9]+$' and a.id = substring(pv.path from '[0-9]+$')::bigint
      where pv.day between ${fromRange} and ${today}
      group by pv.path
      order by views desc
      limit 10`));

    return json({
      days,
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
