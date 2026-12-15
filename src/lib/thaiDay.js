// วันที่ตามเวลาไทย (UTC+7) รูปแบบ YYYY-MM-DD
export function thaiDay(date = new Date()) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
