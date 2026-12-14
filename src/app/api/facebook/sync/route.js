import { timingSafeEqual } from 'node:crypto';
import { getStaff } from '@/auth';
import { errorJson, json, staffName } from '@/lib/api';
import { syncFacebookPosts } from '@/lib/facebook';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// อนุญาตให้ Cron เรียกได้ด้วย header: Authorization: Bearer <CRON_SECRET>
function isCronRequest(request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get('authorization') || '';
  if (!secret || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ดึงโพสต์ใหม่จากเพจ Facebook มาเป็นบทความ (ทีมงาน หรือ Cron)
export async function POST(request) {
  let actor = 'facebook-sync';
  if (!isCronRequest(request)) {
    const staff = await getStaff();
    if (!staff) return errorJson('ต้องเข้าสู่ระบบทีมงานก่อน', 401);
    actor = staffName(staff);
  }

  try {
    const result = await syncFacebookPosts({ max: 25, actor });
    return json(result);
  } catch (err) {
    console.error('Facebook sync error:', err);
    return errorJson(err?.message || 'ดึงโพสต์จาก Facebook ไม่สำเร็จ', 502);
  }
}
