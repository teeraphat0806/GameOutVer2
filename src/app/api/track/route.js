import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { thaiDay } from '@/lib/thaiDay';
import { normalizeStatsPath } from '@/lib/statsPath';

export const dynamic = 'force-dynamic';

const VISITOR_COOKIE = 'go_vid';
const ONE_YEAR = 60 * 60 * 24 * 365;
const BOT_PATTERN = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|headless|lighthouse|curl|wget|python|axios|node-fetch/i;

// นับยอดเข้าชม 1 ครั้งต่อการเปิดหน้า (เรียกจาก PageViewTracker ฝั่งหน้าเว็บ)
export async function POST(request) {
  const response = new NextResponse(null, { status: 204 });

  const userAgent = request.headers.get('user-agent') || '';
  if (!userAgent || BOT_PATTERN.test(userAgent)) return response;

  let body;
  try {
    body = await request.json();
  } catch {
    return response;
  }
  const path = normalizeStatsPath(body?.path);
  if (!path) return response;

  let visitorId = request.cookies.get(VISITOR_COOKIE)?.value;
  if (!visitorId || !/^[a-f0-9-]{36}$/.test(visitorId)) {
    visitorId = randomUUID();
  }
  response.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: ONE_YEAR,
    path: '/',
  });

  const day = thaiDay();
  if (process.env.USE_MOCK_DB === 'true') {
    return response;
  }
  try {
    const db = getDb();
    await db.execute(sql`
      insert into page_views (day, path, views) values (${day}, ${path}, 1)
      on conflict (day, path) do update set views = page_views.views + 1`);
    await db.execute(sql`
      insert into daily_visitors (day, visitor_id, first_path, pages) values (${day}, ${visitorId}, ${path}, 1)
      on conflict (day, visitor_id) do update set pages = daily_visitors.pages + 1`);

    // เปิดหน้าข่าว = เพิ่มยอดวิวของข่าวนั้นด้วย
    const articleMatch = path.match(/^\/article\/(\d{1,18})$/);
    if (articleMatch) {
      await db.execute(sql`update articles set views = views + 1 where id = ${Number(articleMatch[1])}`);
    }
  } catch (err) {
    // การนับยอดต้องไม่ทำให้หน้าเว็บพัง
    console.error('track failed:', err?.message || err);
  }

  return response;
}
