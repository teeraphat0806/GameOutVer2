'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  RefreshCw,
  Tag,
} from 'lucide-react';
import {
  STEAM_GENRE_CATEGORIES,
  THAI_MONTHS,
  fetchSteamCalendarGames,
  getSteamImageCandidates,
  getMonthCalendarMeta,
  getTodayCalendarParts,
} from '../../services/steamApi';
import './SteamCalendar.css';

const WEEKDAYS_TH = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const MAX_ICONS_PER_CELL = 6;

function createSteamImageFallback(name = 'Steam Game') {
  const safeName = String(name).replace(/[<>&"']/g, '').slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215" viewBox="0 0 460 215">
    <rect width="460" height="215" fill="#171717"/>
    <rect x="1" y="1" width="458" height="213" rx="10" fill="none" stroke="#3a3a3a" stroke-width="2"/>
    <circle cx="230" cy="82" r="28" fill="#e10000"/>
    <path d="M230 62l12 24h-24z" fill="#fff"/>
    <text x="230" y="148" fill="#fff" font-family="Arial,sans-serif" font-size="22" font-weight="700" text-anchor="middle">${safeName}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function handleSteamImageError(event, game) {
  const image = event.currentTarget;
  const candidates = getSteamImageCandidates(game.appid, game.iconUrl, game.headerUrl);
  const nextIndex = Number(image.dataset.imageCandidateIndex || 0) + 1;
  if (nextIndex < candidates.length) {
    image.dataset.imageCandidateIndex = String(nextIndex);
    image.src = candidates[nextIndex];
    return;
  }
  image.dataset.imageFallback = '1';
  image.onerror = null;
  image.src = createSteamImageFallback(game.name);
}

export default function SteamCalendar() {
  const today = useMemo(() => getTodayCalendarParts(), []);

  const [selectedYear, setSelectedYear] = useState(today.year);
  const [selectedMonth, setSelectedMonth] = useState(today.month);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [calendarData, setCalendarData] = useState({
    datedGamesByDay: new Map(),
    monthOnlyGames: [],
    totalCount: 0,
    source: 'live',
  });
  const requestKey = `${selectedYear}-${selectedMonth}-${selectedCategory}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const isLoading = isRefreshing || loadedKey !== requestKey;

  const yearOptions = useMemo(() => {
    const start = today.year - 2;
    return [start, start + 1, start + 2, start + 3, start + 4];
  }, [today.year]);

  const executeFetch = useCallback(async (year, month, categoryId, forceRefresh) => {
    const key = `${year}-${month}-${categoryId}`;
    try {
      const result = await fetchSteamCalendarGames({
        year,
        month,
        categoryId,
        forceRefresh,
      });
      return { key, result, error: '' };
    } catch (err) {
      return {
        key,
        result: null,
        error: err?.message || 'ไม่สามารถดึงข้อมูลจาก Steam API ได้ในขณะนี้',
      };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    executeFetch(selectedYear, selectedMonth, selectedCategory, false).then(({ key, result, error }) => {
      if (cancelled) return;
      if (result) setCalendarData(result);
      setErrorMsg(error);
      setLoadedKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedYear, selectedMonth, selectedCategory, executeFetch]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setErrorMsg('');
    const { key, result, error } = await executeFetch(
      selectedYear,
      selectedMonth,
      selectedCategory,
      true
    );
    if (result) setCalendarData(result);
    setErrorMsg(error);
    setLoadedKey(key);
    setIsRefreshing(false);
  };

  const handleSelectMonth = (month) => {
    setSelectedMonth(month);
  };

  const handleSelectYear = (year) => {
    setSelectedYear(year);
  };

  const handleSelectCategory = (catId) => {
    setSelectedCategory(catId);
  };

  const { daysInMonth, firstWeekday } = useMemo(
    () => getMonthCalendarMeta(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const calendarCells = useMemo(() => {
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ type: 'empty', key: `empty-start-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        type: 'day',
        day,
        key: `day-${selectedYear}-${selectedMonth}-${day}`,
        games: calendarData.datedGamesByDay.get(day) || [],
      });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i += 1) {
      cells.push({ type: 'empty', key: `empty-end-${i}` });
    }
    return cells;
  }, [firstWeekday, daysInMonth, selectedYear, selectedMonth, calendarData.datedGamesByDay]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      const minYear = yearOptions[0];
      if (selectedYear > minYear) {
        setSelectedYear((y) => y - 1);
        setSelectedMonth(12);
      }
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      const maxYear = yearOptions[yearOptions.length - 1];
      if (selectedYear < maxYear) {
        setSelectedYear((y) => y + 1);
        setSelectedMonth(1);
      }
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setSelectedYear(today.year);
    setSelectedMonth(today.month);
  };

  const activeCategoryObj =
    STEAM_GENRE_CATEGORIES.find((c) => c.id === selectedCategory) || STEAM_GENRE_CATEGORIES[0];

  const exactDatedCount = useMemo(() => {
    let total = 0;
    for (const list of calendarData.datedGamesByDay.values()) {
      total += list.length;
    }
    return total;
  }, [calendarData.datedGamesByDay]);

  return (
    <section className="steam-cal" aria-label="ปฏิทินเกมวางจำหน่ายบน Steam">
      {/* Top Toolbar */}
      <div className="steam-cal__header">
        <div className="steam-cal__title-group">
          <div className="steam-cal__badge-row">
            <span className="steam-cal__steam-badge">
              <Gamepad2 size={14} aria-hidden="true" />
              Steam Store API
            </span>
            <span
              className={`steam-cal__source-pill ${
                calendarData.source === 'live'
                  ? 'steam-cal__source-pill--live'
                  : 'steam-cal__source-pill--fallback'
              }`}
            >
              {calendarData.source === 'live' ? 'ข้อมูลสดจาก Steam' : 'ข้อมูลสำรอง Steam'}
            </span>
          </div>
          <h2 className="steam-cal__heading">
            <CalendarIcon size={24} className="steam-cal__heading-icon" aria-hidden="true" />
            <span>
              ปฏิทินเกมวางจำหน่าย — {THAI_MONTHS[selectedMonth - 1]} {selectedYear}
            </span>
          </h2>
          <p className="steam-cal__subheading">
            คลิกที่ไอคอนเกมเพื่อเปิดหน้าร้านค้า Steam ทันที • พบ{' '}
            <strong>{exactDatedCount}</strong> เกมที่ระบุวันชัดเจน
            {calendarData.monthOnlyGames.length > 0 && (
              <> และอีก <strong>{calendarData.monthOnlyGames.length}</strong> เกมภายในเดือนนี้</>
            )}
          </p>
        </div>

        {/* Date Controls: Month, Year, Prev/Next, Today, Refresh */}
        <div className="steam-cal__controls">
          <div className="steam-cal__nav-group">
            <button
              type="button"
              className="steam-cal__icon-btn"
              onClick={handlePrevMonth}
              aria-label="เดือนก่อนหน้า"
              title="เดือนก่อนหน้า"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="steam-cal__select-wrap">
              <label htmlFor="steam-cal-month" className="steam-cal__sr-only">
                เลือกเดือน
              </label>
              <select
                id="steam-cal-month"
                name="month"
                className="steam-cal__select"
                value={selectedMonth}
                onChange={(e) => handleSelectMonth(Number(e.target.value))}
              >
                {THAI_MONTHS.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="steam-cal__select-wrap">
              <label htmlFor="steam-cal-year" className="steam-cal__sr-only">
                เลือกปี
              </label>
              <select
                id="steam-cal-year"
                name="year"
                className="steam-cal__select steam-cal__select--year"
                value={selectedYear}
                onChange={(e) => handleSelectYear(Number(e.target.value))}
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="steam-cal__icon-btn"
              onClick={handleNextMonth}
              aria-label="เดือนถัดไป"
              title="เดือนถัดไป"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="steam-cal__action-group">
            <button type="button" className="steam-cal__today-btn" onClick={handleJumpToday}>
              เดือนปัจจุบัน
            </button>
            <button
              type="button"
              className={`steam-cal__icon-btn ${isLoading ? 'steam-cal__icon-btn--spinning' : ''}`}
              onClick={handleRefresh}
              aria-label="รีเฟรชข้อมูลจาก Steam"
              title="รีเฟรชข้อมูลจาก Steam"
              disabled={isLoading}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="steam-cal__categories" role="region" aria-label="กรองหมวดหมู่เกม Steam">
        <div className="steam-cal__cat-header">
          <span className="steam-cal__cat-title">
            <Tag size={15} aria-hidden="true" />
            หมวดหมู่เกม:
          </span>
          <div className="steam-cal__cat-select-mobile">
            <label htmlFor="steam-cal-category" className="steam-cal__sr-only">
              เลือกหมวดหมู่เกม
            </label>
            <select
              id="steam-cal-category"
              name="category"
              className="steam-cal__select"
              value={selectedCategory}
              onChange={(e) => handleSelectCategory(e.target.value)}
            >
              {STEAM_GENRE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="steam-cal__cat-pills">
          {STEAM_GENRE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`steam-cal__cat-pill ${
                selectedCategory === cat.id ? 'steam-cal__cat-pill--active' : ''
              }`}
              onClick={() => handleSelectCategory(cat.id)}
              aria-pressed={selectedCategory === cat.id}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="steam-cal__error" role="alert">
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Calendar Grid */}
      <div className="steam-cal__board-wrapper">
        <div className="steam-cal__weekdays" aria-hidden="true">
          {WEEKDAYS_TH.map((dayName, idx) => (
            <div
              key={dayName}
              className={`steam-cal__weekday ${idx === 0 || idx === 6 ? 'steam-cal__weekday--weekend' : ''}`}
            >
              {dayName}
            </div>
          ))}
        </div>

        {isLoading ? (
          <div className="steam-cal__grid" aria-busy="true" aria-label="กำลังโหลดปฏิทินเกม">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={`skel-${i}`} className="steam-cal__cell steam-cal__cell--loading">
                <div className="skeleton steam-cal__skel-day" />
                <div className="steam-cal__skel-icons">
                  <div className="skeleton steam-cal__skel-icon" />
                  <div className="skeleton steam-cal__skel-icon" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="steam-cal__grid">
            {calendarCells.map((cell) => {
              if (cell.type === 'empty') {
                return <div key={cell.key} className="steam-cal__cell steam-cal__cell--empty" />;
              }

              const isToday =
                selectedYear === today.year &&
                selectedMonth === today.month &&
                cell.day === today.day;
              const visibleGames = cell.games.slice(0, MAX_ICONS_PER_CELL);
              const overflowCount = cell.games.length - visibleGames.length;

              return (
                <div
                  key={cell.key}
                  className={[
                    'steam-cal__cell',
                    isToday ? 'steam-cal__cell--today' : '',
                    cell.games.length > 0 ? 'steam-cal__cell--has-games' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="steam-cal__cell-top">
                    <span className="steam-cal__day-btn" aria-label={`วันที่ ${cell.day}`}>
                      <span className="steam-cal__day-num">{cell.day}</span>
                      {isToday && <span className="steam-cal__today-tag">วันนี้</span>}
                    </span>

                    {cell.games.length > 0 && (
                      <span className="steam-cal__count-badge">
                        {cell.games.length} เกม
                      </span>
                    )}
                  </div>

                  {cell.games.length > 0 && (
                    <div className="steam-cal__icons-grid">
                      {visibleGames.map((game) => (
                        <a
                          key={game.appid}
                          href={game.steamUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="steam-cal__game-link"
                          aria-label={`${game.name} — เปิดหน้า Steam`}
                          title={`${game.name} (คลิกเพื่อไปหน้า Steam)`}
                        >
                          <img
                            src={game.iconUrl}
                            alt={game.name}
                            className="steam-cal__game-icon"
                            loading="lazy"
                            onError={(event) => handleSteamImageError(event, game)}
                          />
                        </a>
                      ))}

                      {overflowCount > 0 && (
                        <span
                          className="steam-cal__more-btn"
                          aria-label={`ดูเพิ่มอีก ${overflowCount} เกมในวันที่ ${cell.day}`}
                        >
                          +{overflowCount}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

      </div>

      {!isLoading && calendarData.monthOnlyGames.length > 0 && (
        <div className="steam-cal__month-only">
          <h3 className="steam-cal__month-only-title">
            กำหนดวางจำหน่ายภายใน {THAI_MONTHS[selectedMonth - 1]} {selectedYear} (รอระบุวันชัดเจน)
          </h3>
          <div className="steam-cal__month-only-list">
            {calendarData.monthOnlyGames.map((game) => (
              <a
                key={game.appid}
                href={game.steamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="steam-cal__month-chip"
                title={`${game.name} — เปิดหน้า Steam`}
              >
                <img
                  src={game.iconUrl}
                  alt={game.name}
                  className="steam-cal__month-chip-img"
                  loading="lazy"
                  onError={(event) => handleSteamImageError(event, game)}
                />
                <span className="steam-cal__month-chip-name">{game.name}</span>
                <ExternalLink size={13} className="steam-cal__month-chip-icon" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Empty Month State */}
      {!isLoading && exactDatedCount === 0 && calendarData.monthOnlyGames.length === 0 && (
        <div className="steam-cal__empty-month">
          <Gamepad2 size={36} aria-hidden="true" />
          <p>
            ยังไม่มีเกมหมวดหมู่ <strong>{activeCategoryObj.label}</strong> ที่ระบุวันวางจำหน่ายในเดือน{' '}
            {THAI_MONTHS[selectedMonth - 1]} {selectedYear} บน Steam
          </p>
          <span>ลองเปลี่ยนหมวดหมู่เป็น &ldquo;ทั้งหมด&rdquo; หรือเลือกเดือนอื่นเพื่อดูเกมเพิ่มเติม</span>
        </div>
      )}

    </section>
  );
}
