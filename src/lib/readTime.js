// เวลาอ่าน: รับได้ทั้ง "5", 5 หรือ "5 นาที" แล้วคืนเป็น "5 นาที" เสมอ
export function formatReadTime(value, fallback = '5 นาที') {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  return /^\d+$/.test(text) ? `${text} นาที` : text;
}
