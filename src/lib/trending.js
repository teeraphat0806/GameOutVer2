// ตัวช่วยของแถบ Trending (ใช้ได้ทั้งฝั่งเว็บและเซิร์ฟเวอร์)

export const MAX_TRENDING = 20;
export const MAX_NAME = 60;

// 125000 → "125K", 1250000 → "1.3M"
export function formatSearches(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${+(v / 1_000).toFixed(v >= 100_000 ? 0 : 1)}K`;
  return String(v);
}

// รับ "125K", "1.2M", "98,000" หรือ 98000 → ตัวเลข (อ่านไม่ได้ = null)
export function parseSearches(input) {
  const s = String(input ?? '').trim().replace(/[,\s]/g, '').toUpperCase();
  if (s === '') return 0;
  const m = s.match(/^(\d+(?:\.\d+)?)([KM])?$/);
  if (!m) return null;
  const mult = m[2] === 'M' ? 1_000_000 : m[2] === 'K' ? 1_000 : 1;
  const v = Math.round(Number(m[1]) * mult);
  return v <= 2_000_000_000 ? v : null;
}

// ลิงก์ที่ยอมรับ: ว่าง (ไม่มีลิงก์), /หน้าในเว็บ หรือ http(s)://...
// ใส่แค่ example.com ก็ได้ ระบบเติม https:// ให้
export function normalizeTrendingUrl(input) {
  const s = String(input ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 500);
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.href.slice(0, 500);
  } catch {
    return null;
  }
}

export const isExternalUrl = (url) => /^https?:\/\//i.test(url || '');
