'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, ExternalLink, Gift, RefreshCw, Timer } from 'lucide-react';
import { fetchFreeGames } from '../../services/dealsApi';
import { handleSteamImageError } from './steamImage';

const STORE_LABELS = { epic: 'Epic Games', steam: 'Steam' };
const TIMELINE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function toDate(iso) {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function formatDate(iso) {
  const date = toDate(iso);
  if (!date) return '';
  return date.toLocaleString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// "2 วัน 5 ชม." / "3 ชม. 20 นาที"
function formatRemaining(ms) {
  if (ms <= 0) return 'หมดเวลาแล้ว';
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days} วัน ${hours} ชม.`;
  if (hours > 0) return `${hours} ชม. ${mins} นาที`;
  return `${mins} นาที`;
}

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/* ---------- การ์ดใหญ่: แจกฟรีตอนนี้ ---------- */
function FeaturedFree({ game, now }) {
  const end = toDate(game.endDate);
  const start = toDate(game.startDate);
  const total = end && start ? end - start : 0;
  const left = end ? end - now : 0;
  const progress = total > 0 ? Math.min(100, Math.max(0, ((now - start) / total) * 100)) : 0;
  const urgent = end && left < DAY_MS;

  return (
    <article className="free-hero">
      <a href={game.url} target="_blank" rel="noopener noreferrer" className="free-hero__media">
        <img src={game.image} alt={game.name} loading="lazy" onError={(e) => handleSteamImageError(e, game)} />
        <span className="free-hero__ribbon"><Gift size={14} /> ฟรี</span>
      </a>

      <div className="free-hero__body">
        <span className={`free-store free-store--${game.store}`}>{STORE_LABELS[game.store]}</span>
        <h3 className="free-hero__name">{game.name}</h3>
        {game.description && <p className="free-hero__desc">{game.description}</p>}

        <div className="free-hero__price">
          {game.originalPrice && game.originalPrice !== '0' && <s>{game.originalPrice}</s>}
          <strong>ฟรี</strong>
          <span>กดรับฟรี ตัวเกมเข้าคลังเป็นของคุณ</span>
        </div>

        {end && (
          <div className={`free-countdown ${urgent ? 'free-countdown--urgent' : ''}`}>
            <div className="free-countdown__row">
              <span><Timer size={15} /> เหลือเวลาอีก</span>
              <strong>{formatRemaining(left)}</strong>
            </div>
            <div className="free-countdown__track">
              <span style={{ width: `${progress}%` }} />
            </div>
            <span className="free-countdown__until">รับได้ถึง {formatDate(game.endDate)}</span>
          </div>
        )}

        <a href={game.url} target="_blank" rel="noopener noreferrer" className="free-hero__cta">
          รับฟรีที่ {STORE_LABELS[game.store]} <ExternalLink size={15} />
        </a>
      </div>
    </article>
  );
}

/* ---------- การ์ดเล็ก: รอบถัดไป ---------- */
function UpcomingFree({ game, now }) {
  const start = toDate(game.startDate);
  return (
    <a href={game.url} target="_blank" rel="noopener noreferrer" className="free-next">
      <div className="free-next__media">
        <img src={game.image} alt="" loading="lazy" onError={(e) => handleSteamImageError(e, game)} />
        <span className="free-next__lock">เร็วๆ นี้</span>
      </div>
      <div className="free-next__body">
        <span className={`free-store free-store--${game.store}`}>{STORE_LABELS[game.store]}</span>
        <span className="free-next__name">{game.name}</span>
        {start && (
          <span className="free-next__when">
            <CalendarClock size={14} /> เริ่มแจก {formatDate(game.startDate)}
            <em>อีก {formatRemaining(start - now)}</em>
          </span>
        )}
      </div>
    </a>
  );
}

/* ---------- ปฏิทินช่วงเวลาแจก (14 วัน) ---------- */
function FreeTimeline({ games, now }) {
  const startOfToday = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [now]);

  const days = Array.from({ length: TIMELINE_DAYS }, (_, i) => new Date(startOfToday + i * DAY_MS));
  const rangeEnd = startOfToday + TIMELINE_DAYS * DAY_MS;

  const rows = games
    .map((game) => {
      const s = toDate(game.startDate)?.getTime() ?? startOfToday;
      const e = toDate(game.endDate)?.getTime() ?? rangeEnd;
      if (e <= startOfToday || s >= rangeEnd) return null;
      const from = Math.max(0, Math.floor((s - startOfToday) / DAY_MS));
      const to = Math.min(TIMELINE_DAYS - 1, Math.floor((Math.min(e, rangeEnd) - 1 - startOfToday) / DAY_MS));
      return { game, from, to, live: s <= now && now < e };
    })
    .filter(Boolean);

  if (!rows.length) return null;

  return (
    <div className="free-timeline">
      <div className="free-timeline__scroll">
        <div className="free-timeline__grid" style={{ '--days': TIMELINE_DAYS }}>
          {days.map((d, i) => (
            <div
              key={d.getTime()}
              className={`free-timeline__day ${i === 0 ? 'free-timeline__day--today' : ''} ${[0, 6].includes(d.getDay()) ? 'free-timeline__day--weekend' : ''}`}
              style={{ gridColumn: i + 1 }}
            >
              <span>{i === 0 ? 'วันนี้' : WEEKDAYS[d.getDay()]}</span>
              <strong>{d.getDate()}</strong>
            </div>
          ))}

          {/* เส้นพื้นหลังของแต่ละวัน */}
          {days.map((d, i) => (
            <div
              key={`bg-${d.getTime()}`}
              className={`free-timeline__col ${i === 0 ? 'free-timeline__col--today' : ''}`}
              style={{ gridColumn: i + 1, gridRow: `2 / span ${rows.length}` }}
            />
          ))}

          {rows.map(({ game, from, to, live }, index) => (
            <a
              key={game.id}
              href={game.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`free-timeline__bar ${live ? 'free-timeline__bar--live' : 'free-timeline__bar--soon'}`}
              style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: index + 2 }}
              title={`${game.name}: ${formatDate(game.startDate)} – ${formatDate(game.endDate)}`}
            >
              <span>{game.name}</span>
            </a>
          ))}
        </div>
      </div>

      <div className="free-timeline__legend">
        <span><i className="free-timeline__key free-timeline__key--live" /> กำลังแจก</span>
        <span><i className="free-timeline__key free-timeline__key--soon" /> รอบถัดไป</span>
      </div>
    </div>
  );
}

export default function FreeGames() {
  const [data, setData] = useState({ now: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const now = useNow();

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchFreeGames({ forceRefresh: true }));
    } catch (err) {
      setError(err?.message || 'ไม่สามารถดึงรายการเกมแจกฟรีได้');
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    fetchFreeGames()
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err?.message || 'ไม่สามารถดึงรายการเกมแจกฟรีได้'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const allGames = [...data.now, ...data.upcoming];

  return (
    <div className="free">
      <div className="gcal__toolbar">
        <div>
          <h2 className="gcal__month-label free__title">เกมแจกฟรี</h2>
          <p className="gcal__summary">ใครยังไม่ได้กดรับ รีบจัดก่อนหมดเวลานะ เกมจะเข้าคลังถาวรทันที ช้าอด</p>
        </div>
        <button
          type="button"
          className={`gcal__icon-btn ${loading ? 'gcal__icon-btn--spin' : ''}`}
          onClick={refresh}
          disabled={loading}
          aria-label="รีเฟรชข้อมูล"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {error && <div className="gcal__error" role="alert">{error}</div>}

      {loading ? (
        <div className="free-hero free-hero--skeleton">
          <div className="skeleton free-hero__media" />
          <div className="free-hero__body">
            <div className="skeleton gcal-game__skel-line" />
            <div className="skeleton gcal-game__skel-line gcal-game__skel-line--short" />
          </div>
        </div>
      ) : (
        <>
          <FreeTimeline games={allGames} now={now} />

          <h3 className="gcal-list__title gcal-list__title--spaced">
            แจกฟรีตอนนี้ <span>{data.now.length} เกม</span>
          </h3>
          {data.now.length ? (
            <div className="free-hero-list">
              {data.now.map((game) => <FeaturedFree key={game.id} game={game} now={now} />)}
            </div>
          ) : (
            <div className="gcal__empty gcal__empty--small">
              <Gift size={28} aria-hidden="true" />
              <p>ตอนนี้ยังไม่มีเกมแจกฟรี</p>
              <span>ดูรอบถัดไปด้านล่าง หรือกลับมาเช็คใหม่ภายหลัง</span>
            </div>
          )}

          {data.upcoming.length > 0 && (
            <>
              <h3 className="gcal-list__title gcal-list__title--spaced">
                แจกฟรีรอบถัดไป <span>{data.upcoming.length} เกม</span>
              </h3>
              <div className="free-next-list">
                {data.upcoming.map((game) => <UpcomingFree key={game.id} game={game} now={now} />)}
              </div>
            </>
          )}
        </>
      )}

      <p className="gcal__source">ข้อมูลจาก Epic Games Store และ Steam</p>
    </div>
  );
}
