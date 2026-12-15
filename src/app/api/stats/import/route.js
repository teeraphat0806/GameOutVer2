import { sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { errorJson, json, withStaff } from '@/lib/api';
import { normalizeStatsPath } from '@/lib/statsPath';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 20000;
const MAX_COUNT = 100_000_000;
const CAN_IMPORT = ['admin', 'editor'];
const MISSING_TABLE = 'ฐานข้อมูลยังไม่มีตาราง stats_imports — ต้องรัน migration (npm run db:migrate) ก่อน';
const isMissingTable = (err) => (err?.cause?.code || err?.code) === '42P01';

function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day && day >= '2000-01-01';
}

function count(value) {
  const n = Number(value ?? 0);
  return Number.isInteger(n) && n >= 0 && n <= MAX_COUNT ? n : null;
}

// นำเข้ายอดเข้าชมจาก CSV (หน้าเว็บแปลง CSV เป็นแถวแล้วส่งมา)
// แถวที่วัน+หน้าซ้ำกับที่เคยนำเข้า จะถูกเขียนทับ (นำเข้าไฟล์เดิมซ้ำได้โดยยอดไม่เบิ้ล)
export async function POST(request) {
  return withStaff(async (staff) => {
    if (!CAN_IMPORT.includes(staff.role)) return errorJson('เฉพาะผู้ดูแลระบบหรือบรรณาธิการเท่านั้น', 403);

    const body = await request.json().catch(() => null);
    const input = Array.isArray(body?.rows) ? body.rows : null;
    if (!input?.length) return errorJson('ไม่มีข้อมูลให้นำเข้า');
    if (input.length > MAX_ROWS) return errorJson(`นำเข้าได้สูงสุด ${MAX_ROWS.toLocaleString()} แถวต่อครั้ง`);

    // รวมแถวที่วัน+หน้าซ้ำกันในไฟล์เดียวกัน
    const merged = new Map();
    for (const [i, row] of input.entries()) {
      const day = row?.day;
      const path = row?.path ? normalizeStatsPath(row.path) : '/';
      const views = count(row?.views);
      const visitors = count(row?.visitors);
      if (!validDay(day)) return errorJson(`แถวที่ ${i + 1}: วันที่ไม่ถูกต้อง`);
      if (!path) return errorJson(`แถวที่ ${i + 1}: หน้าเว็บไม่ถูกต้อง`);
      if (views === null || visitors === null) return errorJson(`แถวที่ ${i + 1}: ตัวเลขไม่ถูกต้อง`);
      const key = `${day}|${path}`;
      const prev = merged.get(key);
      merged.set(key, prev
        ? { ...prev, views: prev.views + views, visitors: prev.visitors + visitors }
        : { day, path, views, visitors });
    }

    const rows = [...merged.values()];
    const db = getDb();
    const t = schema.statsImports;
    try {
      for (let i = 0; i < rows.length; i += 500) {
        await db
          .insert(t)
          .values(rows.slice(i, i + 500))
          .onConflictDoUpdate({
            target: [t.day, t.path],
            set: { views: sql`excluded.views`, visitors: sql`excluded.visitors`, importedAt: sql`now()` },
          });
      }
    } catch (err) {
      if (isMissingTable(err)) return errorJson(MISSING_TABLE, 503);
      throw err;
    }

    const days = rows.map((r) => r.day).sort();
    return json({
      imported: rows.length,
      views: rows.reduce((s, r) => s + r.views, 0),
      visitors: rows.reduce((s, r) => s + r.visitors, 0),
      from: days[0],
      to: days[days.length - 1],
    });
  });
}

// ลบข้อมูลที่นำเข้าทั้งหมด (ไม่แตะยอดที่เว็บนับเอง)
export async function DELETE() {
  return withStaff(async (staff) => {
    if (!CAN_IMPORT.includes(staff.role)) return errorJson('เฉพาะผู้ดูแลระบบหรือบรรณาธิการเท่านั้น', 403);
    try {
      const deleted = await getDb().delete(schema.statsImports).returning({ day: schema.statsImports.day });
      return json({ deleted: deleted.length });
    } catch (err) {
      if (isMissingTable(err)) return errorJson(MISSING_TABLE, 503);
      throw err;
    }
  });
}
