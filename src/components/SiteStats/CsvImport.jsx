'use client';

import { useRef, useState } from 'react';
import { Upload, Download, Trash2, FileSpreadsheet, X } from 'lucide-react';
import { CSV_TEMPLATE, parseStatsCsv } from '@/lib/statsCsv';

const nf = (n) => Number(n || 0).toLocaleString('th-TH');
const MAX_BYTES = 5 * 1024 * 1024;

function downloadTemplate() {
  const blob = new Blob([`﻿${CSV_TEMPLATE}\n`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gameout-views-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// นำเข้ายอดเข้าชมย้อนหลังจากไฟล์ CSV
export default function CsvImport({ imported, onImported }) {
  const inputRef = useRef(null);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const reset = () => {
    setParsed(null);
    setFileName('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (file) => {
    setMessage(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setMessage({ type: 'error', text: 'ไฟล์ใหญ่เกิน 5MB' });
      return;
    }
    setFileName(file.name);
    setParsed(parseStatsCsv(await file.text()));
  };

  const handleImport = async () => {
    if (!parsed?.rows.length) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/stats/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rows: parsed.rows }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `นำเข้าไม่สำเร็จ (${res.status})`);
      setMessage({
        type: 'ok',
        text: `นำเข้าแล้ว ${nf(data.imported)} แถว · ${nf(data.views)} ครั้ง · ช่วง ${data.from} ถึง ${data.to}`,
      });
      reset();
      onImported?.();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm(`ลบข้อมูลที่นำเข้าจาก CSV ทั้งหมด ${nf(imported?.rows)} แถว?\nยอดที่เว็บนับเองจะไม่ถูกลบ และย้อนกลับไม่ได้`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/stats/import', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `ลบไม่สำเร็จ (${res.status})`);
      setMessage({ type: 'ok', text: `ลบข้อมูลที่นำเข้าแล้ว ${nf(data.deleted)} แถว` });
      onImported?.();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const rows = parsed?.rows || [];
  const days = rows.map((r) => r.day).sort();
  const totalViews = rows.reduce((s, r) => s + r.views, 0);

  return (
    <div className="site-stats__card csv-import">
      <div className="site-stats__card-head">
        <h4><FileSpreadsheet size={18} /> นำเข้ายอดเข้าชมจาก CSV</h4>
        <button type="button" className="site-stats__link" onClick={downloadTemplate}>
          <Download size={14} /> ไฟล์ตัวอย่าง
        </button>
      </div>

      <p className="csv-import__hint">
        คอลัมน์: <code>date</code> (วันที่), <code>views</code> (ยอดเข้าชม), <code>visitors</code> (จำนวนคน, ไม่ใส่ก็ได้),{' '}
        <code>path</code> (หน้าเว็บ เช่น /article/12, ไม่ใส่ = หน้าแรก) · หัวคอลัมน์ภาษาไทยก็ได้ · วันที่ใช้ 2026-12-01, 01/12/2569
        หรือ 20261201 ได้ · ยอดที่นำเข้าจะ<strong>บวกรวม</strong>กับยอดที่เว็บนับเอง · นำเข้าวันและหน้าเดิมซ้ำจะ<strong>เขียนทับ</strong>ของเก่า
        ไม่บวกซ้ำ
      </p>

      {imported?.rows > 0 && (
        <div className="csv-import__current">
          <span>
            ข้อมูลที่นำเข้าไว้: {nf(imported.rows)} แถว · {nf(imported.views)} ครั้ง · {imported.from} ถึง {imported.to}
          </span>
          <button type="button" className="csv-import__delete" onClick={handleDeleteAll} disabled={busy}>
            <Trash2 size={14} /> ลบที่นำเข้าทั้งหมด
          </button>
        </div>
      )}

      {!parsed ? (
        <label
          className="csv-import__drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <Upload size={22} />
          <span>เลือกไฟล์ CSV หรือลากมาวางที่นี่</span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv,.txt"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
      ) : (
        <div className="csv-import__preview">
          <div className="csv-import__preview-head">
            <strong>{fileName}</strong>
            <button type="button" className="csv-import__close" onClick={reset} aria-label="ยกเลิกไฟล์นี้">
              <X size={16} />
            </button>
          </div>
          {rows.length > 0 && (
            <>
              <p>
                อ่านได้ {nf(rows.length)} แถว · รวม {nf(totalViews)} ครั้ง · ช่วง {days[0]} ถึง {days[days.length - 1]}
              </p>
              <div className="site-stats__table-wrap csv-import__table">
                <table className="site-stats__table">
                  <thead>
                    <tr><th>วันที่</th><th>หน้า</th><th>ยอดเข้าชม</th><th>คน</th></tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 8).map((r, i) => (
                      <tr key={i}><td>{r.day}</td><td>{r.path}</td><td>{nf(r.views)}</td><td>{nf(r.visitors)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 8 && <p className="csv-import__more">และอีก {nf(rows.length - 8)} แถว</p>}
            </>
          )}
          {parsed.errors.length > 0 && (
            <div className="csv-import__errors">
              <strong>ข้ามไป {nf(parsed.errors.length)} บรรทัด:</strong>
              <ul>
                {parsed.errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}
              </ul>
              {parsed.errors.length > 5 && <span>และอีก {nf(parsed.errors.length - 5)} บรรทัด</span>}
            </div>
          )}
          <div className="csv-import__actions">
            <button type="button" className="csv-import__cancel" onClick={reset} disabled={busy}>ยกเลิก</button>
            <button type="button" className="csv-import__submit" onClick={handleImport} disabled={busy || !rows.length}>
              {busy ? 'กำลังนำเข้า…' : `นำเข้า ${nf(rows.length)} แถว`}
            </button>
          </div>
        </div>
      )}

      {message && <div className={`csv-import__msg csv-import__msg--${message.type}`}>{message.text}</div>}
    </div>
  );
}
