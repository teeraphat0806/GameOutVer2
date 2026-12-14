// เรียก sync โพสต์ Facebook ของเว็บที่ deploy แล้ว — ใช้กับ Railway Cron
//   ต้องมี SITE_URL (เช่น https://gameout.up.railway.app) และ CRON_SECRET
import 'dotenv/config';

const site = process.env.SITE_URL;
const secret = process.env.CRON_SECRET;
if (!site || !secret) {
  console.error('ต้องตั้งค่า SITE_URL และ CRON_SECRET');
  process.exit(1);
}

const res = await fetch(new URL('/api/facebook/sync', site), {
  method: 'POST',
  headers: { Authorization: `Bearer ${secret}` },
});
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error('sync ไม่สำเร็จ:', data.error || res.status);
  process.exit(1);
}
console.log(`ดึงโพสต์ ${data.fetched} รายการ: ใหม่ ${data.imported.length}, ข้าม ${data.skipped}`);
