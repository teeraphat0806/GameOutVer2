// วันที่ตามเวลาไทย (UTC+7) รูปแบบ YYYY-MM-DD
export function thaiDay(date = new Date()) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const DAY_MS = 24 * 60 * 60 * 1000;

// "วันนี้", "เมื่อวาน", "เมื่อวานซืน", "3 วันที่แล้ว" (ถึง 6 วัน) แล้วเป็นวันที่ เช่น "8 ธ.ค. 2569"
// นับตามวันปฏิทินเวลาไทย; รับ ISO timestamp หรือ YYYY-MM-DD
export function thaiRelativeDay(value, now = new Date()) {
  if (!value) return '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Math.round((Date.parse(thaiDay(now)) - Date.parse(thaiDay(date))) / DAY_MS);
  if (diff <= 0) return 'วันนี้';
  if (diff === 1) return 'เมื่อวาน';
  if (diff === 2) return 'เมื่อวานซืน';
  if (diff < 7) return `${diff} วันที่แล้ว`;
  return date.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' });
}
