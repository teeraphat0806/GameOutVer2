// แปลงไฟล์ CSV ยอดเข้าชม เป็นแถว { day, path, views, visitors }
// รองรับหัวคอลัมน์ไทย/อังกฤษ, ตัวคั่น , ; หรือ Tab, วันที่ได้หลายแบบ (รวมปี พ.ศ.)

export const CSV_TEMPLATE = [
  'date,views,visitors,path',
  '2026-11-01,1520,640,/',
  '2026-11-01,310,190,/article/12',
  '2026-11-02,1384,602,/',
].join('\n');

function detectDelimiter(firstLine) {
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length]);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

// แยก CSV โดยรองรับ "ช่อง, ที่มีเครื่องหมายคั่น" และ "" แทน "
function parseCsvText(text) {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const delim = detectDelimiter(firstLine);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

const pad = (n) => String(n).padStart(2, '0');

function toIso(y, m, d) {
  if (y > 2400) y -= 543; // ปี พ.ศ.
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseCsvDate(raw) {
  const s = String(raw || '').trim().split(/[ T]/)[0];
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return toIso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return toIso(+m[1], +m[2], +m[3]); // 20261201 (Google Analytics)
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) {
    // วัน/เดือน/ปี แบบไทย; ปี 2 หลัก: มากกว่า 50 ถือเป็น พ.ศ. (69 = 2569)
    let y = +m[3];
    if (m[3].length === 2) y = y > 50 ? 2500 + y : 2000 + y;
    return toIso(y, +m[2], +m[1]);
  }
  return null;
}

function parseCount(raw) {
  const s = String(raw ?? '').replace(/[,\s]/g, '');
  if (s === '') return 0;
  if (!/^\d+(\.0+)?$/.test(s)) return null;
  return Math.round(Number(s));
}

const COLUMN_PATTERNS = {
  day: /date|day|วันที่|^วัน$/i,
  visitors: /visitor|user|unique|ผู้เข้าชม|ผู้ใช้|^คน$|จำนวนคน/i,
  views: /view|hit|ยอด|ครั้ง|เข้าชม|count/i,
  path: /path|page|url|link|หน้า|ลิงก์/i,
};

function mapHeader(header) {
  const cols = {};
  header.forEach((h, i) => {
    for (const key of ['day', 'visitors', 'views', 'path']) {
      if (cols[key] === undefined && COLUMN_PATTERNS[key].test(h)) {
        cols[key] = i;
        return;
      }
    }
  });
  return cols;
}

/**
 * @returns {{ rows: {day,path,views,visitors}[], errors: string[], totalLines: number }}
 */
export function parseStatsCsv(text) {
  const table = parseCsvText(text);
  if (!table.length) return { rows: [], errors: ['ไฟล์ว่าง'], totalLines: 0 };

  let cols;
  let start = 0;
  if (!parseCsvDate(table[0][0]) && !parseCsvDate(table[0][1])) {
    cols = mapHeader(table[0]);
    start = 1;
    if (cols.day === undefined) return { rows: [], errors: ['ไม่พบคอลัมน์วันที่ (date / วันที่)'], totalLines: table.length - 1 };
    if (cols.views === undefined) return { rows: [], errors: ['ไม่พบคอลัมน์ยอดเข้าชม (views / ยอดเข้าชม)'], totalLines: table.length - 1 };
  } else {
    // ไม่มีหัวคอลัมน์: date, views, visitors, path (หรือ date, path, views, visitors)
    cols = table[0][1]?.startsWith('/')
      ? { day: 0, path: 1, views: 2, visitors: 3 }
      : { day: 0, views: 1, visitors: 2, path: 3 };
  }

  const rows = [];
  const errors = [];
  for (let i = start; i < table.length; i++) {
    const line = table[i];
    const lineNo = i + 1;
    const day = parseCsvDate(line[cols.day]);
    const views = parseCount(line[cols.views]);
    const visitors = cols.visitors === undefined ? 0 : parseCount(line[cols.visitors]);
    let path = cols.path === undefined ? '/' : line[cols.path] || '/';
    if (/^https?:\/\//i.test(path)) {
      try { path = new URL(path).pathname; } catch { path = ''; }
    }
    if (!day) { errors.push(`บรรทัด ${lineNo}: วันที่ "${line[cols.day] || ''}" อ่านไม่ได้`); continue; }
    if (views === null) { errors.push(`บรรทัด ${lineNo}: ยอดเข้าชม "${line[cols.views]}" ไม่ใช่ตัวเลข`); continue; }
    if (visitors === null) { errors.push(`บรรทัด ${lineNo}: จำนวนคน "${line[cols.visitors]}" ไม่ใช่ตัวเลข`); continue; }
    if (!path.startsWith('/')) { errors.push(`บรรทัด ${lineNo}: หน้าเว็บ "${path}" ต้องขึ้นต้นด้วย /`); continue; }
    rows.push({ day, path, views, visitors });
  }
  return { rows, errors, totalLines: table.length - start };
}
