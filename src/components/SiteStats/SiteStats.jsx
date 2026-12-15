'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw, Users, Eye, CalendarDays, TrendingUp } from 'lucide-react';
import { categories } from '@/data/mockData';
import CsvImport from './CsvImport';
import './SiteStats.css';

const RANGES = [7, 30, 90, 365];
const nf = (n) => Number(n || 0).toLocaleString('th-TH');
const dayLabel = (day, opts) =>
  new Date(`${day}T00:00:00+07:00`).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', ...opts });

const PAGE_NAMES = {
  '/': 'หน้าแรก',
  '/about': 'เกี่ยวกับเรา',
  '/community': 'คอมมูนิตี้',
  '/content': 'เนื้อหาทั้งหมด',
  ...Object.fromEntries(categories.filter((c) => c.id !== 'all').map((c) => [`/${c.id}`, `หมวด${c.name}`])),
};

function pathLabel(row) {
  if (row.title) return row.title;
  if (PAGE_NAMES[row.path]) return PAGE_NAMES[row.path];
  if (row.path.startsWith('/tag/')) return `แท็ก #${row.path.slice(5)}`;
  if (row.path.startsWith('/article/')) return `ข่าวที่ถูกลบแล้ว (${row.path.slice(9)})`;
  return row.path;
}

// สรุปยอดเข้าชมเว็บสำหรับทีมงาน (ข้อมูลจาก /api/stats)
export default function SiteStats({ canImport = false }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [hover, setHover] = useState(null);
  const [showTable, setShowTable] = useState(false);

  const load = useCallback(async (range) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/stats?days=${range}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `โหลดสถิติไม่สำเร็จ (${res.status})`);
      setData(json);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดข้อมูลจาก API เมื่อเปลี่ยนช่วงวัน
    load(days);
  }, [days, load]);

  const daily = data?.daily || [];
  const max = Math.max(1, ...daily.map((d) => d.views));
  const tickStep = days <= 7 ? 1 : days <= 30 ? 5 : days <= 90 ? 15 : 60;

  const tiles = data
    ? [
        { icon: <Eye size={18} />, label: 'ยอดเข้าชมวันนี้', value: data.today.views, sub: `${nf(data.today.visitors)} คน · เมื่อวาน ${nf(data.yesterday.views)}` },
        { icon: <CalendarDays size={18} />, label: '7 วันล่าสุด', value: data.last7.views, sub: `${nf(data.last7.visitors)} คน` },
        { icon: <TrendingUp size={18} />, label: `${data.days} วันล่าสุด`, value: data.range.views, sub: `${nf(data.range.visitors)} คน` },
        { icon: <Users size={18} />, label: 'ทั้งหมดตั้งแต่เริ่มนับ', value: data.allTime.views, sub: `${nf(data.allTime.visitors)} คน` },
      ]
    : [];

  return (
    <div className="site-stats">
      <div className="site-stats__head">
        <div>
          <h3><BarChart3 size={20} /> สถิติผู้เข้าชมเว็บ</h3>
          <p>นับทุกครั้งที่มีคนเปิดหน้าใดก็ได้ในเว็บ · "คน" = ผู้เข้าชมไม่ซ้ำ (นับจากเบราว์เซอร์)</p>
        </div>
        <div className="site-stats__controls">
          <div className="site-stats__range" role="group" aria-label="ช่วงเวลา">
            {RANGES.map((r) => (
              <button key={r} type="button" className={r === days ? 'is-active' : ''} onClick={() => setDays(r)}>
                {r} วัน
              </button>
            ))}
          </div>
          <button type="button" className="site-stats__refresh" onClick={() => load(days)} aria-label="รีเฟรช" disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {error && <div className="site-stats__error">{error}</div>}

      {data && (
        <>
          <div className="site-stats__tiles">
            {tiles.map((t) => (
              <div key={t.label} className="site-stats__tile">
                <span className="site-stats__tile-label">{t.icon} {t.label}</span>
                <strong>{nf(t.value)}</strong>
                <span className="site-stats__tile-sub">{t.sub}</span>
              </div>
            ))}
          </div>

          <div className="site-stats__card">
            <div className="site-stats__card-head">
              <h4>ยอดเข้าชมรายวัน</h4>
              <button type="button" className="site-stats__link" onClick={() => setShowTable((v) => !v)}>
                {showTable ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง'}
              </button>
            </div>

            {showTable ? (
              <div className="site-stats__table-wrap">
                <table className="site-stats__table">
                  <thead><tr><th>วันที่</th><th>ยอดเข้าชม</th><th>คน</th></tr></thead>
                  <tbody>
                    {[...daily].reverse().map((d) => (
                      <tr key={d.day}><td>{dayLabel(d.day, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>{nf(d.views)}</td><td>{nf(d.visitors)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="site-stats__chart" onMouseLeave={() => setHover(null)}>
                <div className="site-stats__yaxis">
                  <span>{nf(max)}</span>
                  <span>{nf(Math.round(max / 2))}</span>
                  <span>0</span>
                </div>
                <div className="site-stats__plot">
                  <div className="site-stats__grid"><i /><i /><i /></div>
                  <div className={`site-stats__bars ${daily.length > 120 ? 'site-stats__bars--dense' : ''}`} style={{ gridTemplateColumns: `repeat(${daily.length}, minmax(0, 1fr))` }}>
                    {daily.map((d, i) => (
                      <div
                        key={d.day}
                        className={`site-stats__bar-hit ${hover === i ? 'is-hover' : ''}`}
                        onMouseEnter={() => setHover(i)}
                        onFocus={() => setHover(i)}
                        onBlur={() => setHover(null)}
                        tabIndex={0}
                        aria-label={`${dayLabel(d.day, { day: 'numeric', month: 'short' })}: ${nf(d.views)} ครั้ง ${nf(d.visitors)} คน`}
                      >
                        <div className="site-stats__bar" style={{ height: `${(d.views / max) * 100}%` }} />
                      </div>
                    ))}
                  </div>
                  {hover !== null && daily[hover] && (
                    <div
                      className="site-stats__tooltip"
                      style={{ left: `${((hover + 0.5) / daily.length) * 100}%` }}
                    >
                      <b>{dayLabel(daily[hover].day, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
                      <span>{nf(daily[hover].views)} ครั้ง</span>
                      <span>{nf(daily[hover].visitors)} คน</span>
                    </div>
                  )}
                  <div className="site-stats__xaxis" style={{ gridTemplateColumns: `repeat(${daily.length}, minmax(0, 1fr))` }}>
                    {daily.map((d, i) => (
                      <span key={d.day}>
                        {(daily.length - 1 - i) % tickStep === 0 ? dayLabel(d.day, { day: 'numeric', month: days > 7 ? 'short' : undefined, weekday: days <= 7 ? 'short' : undefined }) : ''}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="site-stats__card">
            <div className="site-stats__card-head"><h4>หน้าที่มีคนเข้ามากที่สุด ({data.days} วัน)</h4></div>
            {data.topPages.length === 0 ? (
              <p className="site-stats__empty">ยังไม่มีข้อมูล ระบบเริ่มนับตั้งแต่เปิดใช้ฟีเจอร์นี้</p>
            ) : (
              <ol className="site-stats__top">
                {data.topPages.map((p) => (
                  <li key={p.path}>
                    <a href={p.path} target="_blank" rel="noreferrer" title={p.path}>{pathLabel(p)}</a>
                    <span className="site-stats__top-bar"><i style={{ width: `${(p.views / data.topPages[0].views) * 100}%` }} /></span>
                    <b>{nf(p.views)}</b>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {canImport && <CsvImport imported={data.imported} onImported={() => load(days)} />}
        </>
      )}

      {!data && loading && <div className="site-stats__empty">กำลังโหลดสถิติ…</div>}
    </div>
  );
}
