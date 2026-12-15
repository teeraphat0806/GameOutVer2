const STAFF_PATHS = ['/add-news', '/addnews', '/admin', '/staff'];

// ทำ path ให้อยู่ในรูปเดียวกัน (ตัด query, ถอดรหัส, ตัด / ท้าย) สำหรับเก็บสถิติ
// คืน null ถ้าเป็นหน้าที่ไม่ควรนับ (API, ไฟล์ระบบ, หน้าหลังบ้านทีมงาน)
export function normalizeStatsPath(raw) {
  if (typeof raw !== 'string') return null;
  let path = raw.trim();
  // รับ URL เต็มได้ด้วย เช่น https://gameout.example/article/5
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  if (!path.startsWith('/')) return null;
  path = path.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // คง path เดิมถ้าถอดรหัสไม่ได้
  }
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (path.startsWith('/api') || path.startsWith('/_next')) return null;
  if (STAFF_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  return path.slice(0, 200) || '/';
}
