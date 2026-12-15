'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Percent } from 'lucide-react';
import { fetchSteamSpecials } from '../../services/dealsApi';
import { handleSteamImageError } from './steamImage';

// Steam แบ่งหน้าผลค้นหาทีละ 25 รายการ (start ต้องเป็นผลคูณของ 25)
const PAGE = 25;

export default function SaleGames() {
  const [items, setItems] = useState([]);
  const [nextStart, setNextStart] = useState(PAGE);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchSteamSpecials({ start: 0, count: PAGE, forceRefresh });
      setItems(result.items);
      setTotal(result.total);
      setNextStart(PAGE);
    } catch (err) {
      setError(err?.message || 'ไม่สามารถดึงรายการเกมลดราคาได้');
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    fetchSteamSpecials({ start: 0, count: PAGE })
      .then((result) => {
        if (cancelled) return;
        setItems(result.items);
        setTotal(result.total);
      })
      .catch((err) => !cancelled && setError(err?.message || 'ไม่สามารถดึงรายการเกมลดราคาได้'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const result = await fetchSteamSpecials({ start: nextStart, count: PAGE });
      setItems((prev) => {
        const seen = new Set(prev.map((g) => g.id));
        return [...prev, ...result.items.filter((g) => !seen.has(g.id))];
      });
      setNextStart((n) => n + PAGE);
    } catch (err) {
      setError(err?.message || 'โหลดเพิ่มไม่สำเร็จ');
    }
    setLoadingMore(false);
  };

  return (
    <div>
      <div className="gcal__toolbar">
        <div>
          <h2 className="gcal__month-label">เกมลดราคาบน Steam</h2>
          <p className="gcal__summary">
            {loading ? 'กำลังโหลด…' : <>ตอนนี้มีเกมลดราคา <strong>{total.toLocaleString('th-TH')}</strong> เกม เรียงตามความนิยม</>}
          </p>
        </div>
        <button
          type="button"
          className={`gcal__icon-btn ${loading ? 'gcal__icon-btn--spin' : ''}`}
          onClick={() => load(true)}
          disabled={loading}
          aria-label="รีเฟรชข้อมูล"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {error && <div className="gcal__error" role="alert">{error}</div>}

      <div className="gcal-deals">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="gcal-deal">
              <div className="skeleton gcal-deal__img" />
              <div className="gcal-deal__body">
                <div className="skeleton gcal-game__skel-line" />
                <div className="skeleton gcal-game__skel-line gcal-game__skel-line--short" />
              </div>
            </div>
          ))
          : items.map((game) => (
            <a key={game.id} href={game.url} target="_blank" rel="noopener noreferrer" className="gcal-deal">
              <div className="gcal-deal__media">
                <img
                  src={game.image}
                  alt=""
                  className="gcal-deal__img"
                  loading="lazy"
                  onError={(event) => handleSteamImageError(event, game)}
                />
                {game.discount > 0 && <span className="gcal-deal__badge">-{game.discount}%</span>}
              </div>
              <div className="gcal-deal__body">
                <span className="gcal-deal__name">{game.name}</span>
                <span className="gcal-deal__prices">
                  {game.originalPrice && <s>{game.originalPrice}</s>}
                  <strong>{game.discount >= 100 ? 'ฟรี' : game.finalPrice}</strong>
                </span>
              </div>
            </a>
          ))}
      </div>

      {!loading && items.length === 0 && !error && (
        <div className="gcal__empty">
          <Percent size={36} aria-hidden="true" />
          <p>ตอนนี้ยังไม่มีเกมลดราคา</p>
        </div>
      )}

      {!loading && items.length > 0 && nextStart < total && (
        <button type="button" className="gcal__more-btn" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'กำลังโหลด…' : 'โหลดเกมลดราคาเพิ่ม'}
        </button>
      )}

      <p className="gcal__source">ราคาเป็นเงินบาทจาก Steam ประเทศไทย · กดที่เกมเพื่อเปิดหน้าร้านค้า</p>
    </div>
  );
}
