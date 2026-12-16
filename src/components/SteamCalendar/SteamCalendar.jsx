'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  Gift,
  Percent,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  STEAM_GENRE_CATEGORIES,
  THAI_MONTHS,
  fetchSteamCalendarGames,
  getMonthCalendarMeta,
  getTodayCalendarParts,
} from '../../services/steamApi';
import { handleSteamImageError } from './steamImage';
import SaleGames from './SaleGames';
import FreeGames from './FreeGames';
import './SteamCalendar.css';

const WEEKDAYS_TH = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const LIST_STEP = 10;
const MONTH_ONLY = 'month';

const TABS = [
  { id: 'release', label: 'เกมออกใหม่', icon: CalendarDays },
  { id: 'sale', label: 'เกมลดราคา', icon: Percent },
  { id: 'free', label: 'เกมแจกฟรี', icon: Gift },
];

export default function SteamCalendar() {
  const [tab, setTab] = useState('release');

  return (
    <section className="gcal" aria-label="ปฏิทินเกม เกมลดราคา และเกมแจกฟรี">
      <div className="gcal__tabs" role="tablist" aria-label="เลือกประเภท">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`gcal__tab ${tab === id ? 'gcal__tab--active' : ''}`}
            onClick={() => setTab(id)}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div className="gcal__panel" role="tabpanel">
        {tab === 'release' && <ReleaseCalendar />}
        {tab === 'sale' && <SaleGames />}
        {tab === 'free' && <FreeGames />}
      </div>
    </section>
  );
}

function ReleaseCalendar() {
  const today = useMemo(() => getTodayCalendarParts(), []);

  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState(null);
  const [visibleCount, setVisibleCount] = useState(LIST_STEP);

  const [data, setData] = useState({ datedGamesByDay: new Map(), monthOnlyGames: [], source: 'live' });
  const requestKey = `${year}-${month}-${category}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const isLoading = isRefreshing || loadedKey !== requestKey;

  const load = useCallback(async (y, m, c, forceRefresh) => {
    try {
      const result = await fetchSteamCalendarGames({ year: y, month: m, categoryId: c, forceRefresh });
      return { key: `${y}-${m}-${c}`, result, error: '' };
    } catch (err) {
      return { key: `${y}-${m}-${c}`, result: null, error: err?.message || 'ไม่สามารถดึงข้อมูลจาก Steam ได้ในขณะนี้' };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    load(year, month, category, false).then(({ key, result, error }) => {
      if (cancelled) return;
      if (result) setData(result);
      setErrorMsg(error);
      setLoadedKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [year, month, category, load]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    const { key, result, error } = await load(year, month, category, true);
    if (result) setData(result);
    setErrorMsg(error);
    setLoadedKey(key);
    setIsRefreshing(false);
  };

  const isCurrentMonth = year === today.year && month === today.month;

  // เลือกวันอัตโนมัติ: วันนี้ (ถ้ามีเกม) หรือวันแรกที่ถัดไปที่มีเกม
  const searchTerm = search.trim().toLocaleLowerCase();
  const days = useMemo(() => {
    if (!searchTerm) return data.datedGamesByDay;
    return new Map(
      [...data.datedGamesByDay.entries()]
        .map(([day, games]) => [
          day,
          games.filter((game) => game.name.toLocaleLowerCase().includes(searchTerm)),
        ])
        .filter(([, games]) => games.length > 0)
    );
  }, [data.datedGamesByDay, searchTerm]);
  const monthOnlyGames = useMemo(
    () => searchTerm
      ? data.monthOnlyGames.filter((game) => game.name.toLocaleLowerCase().includes(searchTerm))
      : data.monthOnlyGames,
    [data.monthOnlyGames, searchTerm]
  );
  const autoDay = useMemo(() => {
    const withGames = [...days.keys()].filter((d) => days.get(d)?.length).sort((a, b) => a - b);
    if (!withGames.length) return monthOnlyGames.length ? MONTH_ONLY : null;
    if (isCurrentMonth) return withGames.find((d) => d >= today.day) ?? withGames[withGames.length - 1];
    return withGames[0];
  }, [days, monthOnlyGames.length, isCurrentMonth, today.day]);

  const activeDay = selectedDay ?? autoDay;

  const changeMonth = (delta) => {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setYear(y);
    setMonth(m);
    setSelectedDay(null);
    setVisibleCount(LIST_STEP);
  };

  const jumpToday = () => {
    setYear(today.year);
    setMonth(today.month);
    setSelectedDay(null);
    setVisibleCount(LIST_STEP);
  };

  const pickDay = (day) => {
    setSelectedDay(day);
    setVisibleCount(LIST_STEP);
  };

  const updateSearch = (event) => {
    setSearch(event.target.value);
    setSelectedDay(null);
    setVisibleCount(LIST_STEP);
  };

  const { daysInMonth, firstWeekday } = useMemo(() => getMonthCalendarMeta(year, month), [year, month]);

  const totalDated = useMemo(() => {
    let total = 0;
    for (const list of days.values()) total += list.length;
    return total;
  }, [days]);

  const games = activeDay === MONTH_ONLY ? monthOnlyGames : (days.get(activeDay) || []);
  const listTitle = activeDay === MONTH_ONLY
    ? `ภายใน${THAI_MONTHS[month - 1]} (ยังไม่ระบุวัน)`
    : activeDay
      ? `${activeDay} ${THAI_MONTHS[month - 1]} ${year}`
      : '';

  return (
    <div className="gcal-release">
      <div className="gcal__toolbar">
        <div className="gcal__month-nav">
          <button type="button" className="gcal__icon-btn" onClick={() => changeMonth(-1)} aria-label="เดือนก่อนหน้า">
            <ChevronLeft size={18} />
          </button>
          <h2 className="gcal__month-label">{THAI_MONTHS[month - 1]} {year}</h2>
          <button type="button" className="gcal__icon-btn" onClick={() => changeMonth(1)} aria-label="เดือนถัดไป">
            <ChevronRight size={18} />
          </button>
          {!isCurrentMonth && (
            <button type="button" className="gcal__text-btn" onClick={jumpToday}>เดือนนี้</button>
          )}
        </div>

        <div className="gcal__toolbar-right">
          <label className="gcal__toolbar-search">
            <Search size={16} aria-hidden="true" />
            <span className="gcal__sr-only">ค้นหาเกมออกใหม่</span>
            <input
              type="search"
              value={search}
              onChange={updateSearch}
              placeholder="ค้นหาชื่อเกม..."
            />
          </label>
          <label className="gcal__sr-only" htmlFor="gcal-genre">หมวดหมู่เกม</label>
          <select
            id="gcal-genre"
            className="gcal__select"
            value={category}
            onChange={(e) => { setCategory(e.target.value); setSelectedDay(null); }}
          >
            {STEAM_GENRE_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.id === 'all' ? 'ทุกแนวเกม' : cat.label}</option>
            ))}
          </select>
          <button
            type="button"
            className={`gcal__icon-btn ${isLoading ? 'gcal__icon-btn--spin' : ''}`}
            onClick={handleRefresh}
            disabled={isLoading}
            aria-label="รีเฟรชข้อมูล"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      <p className="gcal__summary">
        {isLoading
          ? 'กำลังโหลดรายชื่อเกมจาก Steam…'
          : searchTerm
            ? <>พบ <strong>{totalDated + monthOnlyGames.length}</strong> เกมที่ตรงกับคำค้นหาในเดือนนี้</>
            : <>เดือนนี้มี <strong>{totalDated + monthOnlyGames.length}</strong> เกมกำหนดวางจำหน่าย กดเลือกวันเพื่อดูรายชื่อเกม</>}
      </p>

      {errorMsg && <div className="gcal__error" role="alert">{errorMsg}</div>}

      <div className="gcal-release__layout">
        {/* ปฏิทิน: แสดงแค่วันที่และจำนวนเกม */}
        <div className="gcal-month">
          <div className="gcal-month__weekdays" aria-hidden="true">
            {WEEKDAYS_TH.map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="gcal-month__grid">
            {Array.from({ length: firstWeekday }).map((_, i) => <span key={`e${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const count = isLoading ? 0 : (days.get(day)?.length || 0);
              const isToday = isCurrentMonth && day === today.day;
              const isActive = day === activeDay;
              return (
                <button
                  key={day}
                  type="button"
                  className={[
                    'gcal-month__day',
                    count ? 'gcal-month__day--has' : '',
                    isToday ? 'gcal-month__day--today' : '',
                    isActive ? 'gcal-month__day--active' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => pickDay(day)}
                  disabled={!count}
                  aria-pressed={isActive}
                  aria-label={`วันที่ ${day}${count ? ` มี ${count} เกม` : ''}`}
                >
                  <span className="gcal-month__num">{day}</span>
                  {count > 0 && <span className="gcal-month__count">{count}</span>}
                </button>
              );
            })}
          </div>

          {!isLoading && monthOnlyGames.length > 0 && (
            <button
              type="button"
              className={`gcal-month__tba ${activeDay === MONTH_ONLY ? 'gcal-month__tba--active' : ''}`}
              onClick={() => pickDay(MONTH_ONLY)}
            >
              ยังไม่ระบุวัน <span>{monthOnlyGames.length} เกม</span>
            </button>
          )}

          <div className="gcal-month__legend">
            <span><i className="gcal-month__dot gcal-month__dot--today" /> วันนี้</span>
            <span><i className="gcal-month__dot gcal-month__dot--has" /> มีเกมออก</span>
          </div>
        </div>

        {/* รายชื่อเกมของวันที่เลือก */}
        <div className="gcal-list">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="gcal-game gcal-game--skeleton">
                <div className="skeleton gcal-game__img" />
                <div className="gcal-game__body">
                  <div className="skeleton gcal-game__skel-line" />
                  <div className="skeleton gcal-game__skel-line gcal-game__skel-line--short" />
                </div>
              </div>
            ))
          ) : games.length === 0 ? (
            <div className="gcal__empty">
              <Gamepad2 size={36} aria-hidden="true" />
              <p>
                {searchTerm
                  ? 'ไม่พบเกมที่ตรงกับคำค้นหาในเดือนนี้'
                  : `ยังไม่มีเกมที่ประกาศวางจำหน่ายใน${THAI_MONTHS[month - 1]} ${year}`}
              </p>
              <span>{searchTerm ? 'ลองเปลี่ยนคำค้นหา' : 'ลองเปลี่ยนแนวเกมหรือเลือกเดือนอื่น'}</span>
            </div>
          ) : (
            <>
              <h3 className="gcal-list__title">
                {listTitle} <span>{games.length} เกม</span>
              </h3>
              {games.slice(0, visibleCount).map((game) => (
                <a
                  key={game.appid}
                  href={game.steamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="gcal-game"
                >
                  <img
                    src={game.iconUrl}
                    alt=""
                    className="gcal-game__img"
                    loading="lazy"
                    onError={(event) => handleSteamImageError(event, game)}
                  />
                  <div className="gcal-game__body">
                    <span className="gcal-game__name">{game.name}</span>
                    <span className="gcal-game__meta">
                      {(game.genres || []).slice(0, 3).join(' · ') || 'Steam'}
                      {game.price ? ` · ${game.price}` : ''}
                    </span>
                  </div>
                  <ExternalLink size={15} className="gcal-game__ext" aria-hidden="true" />
                </a>
              ))}
              {games.length > visibleCount && (
                <button type="button" className="gcal__more-btn" onClick={() => setVisibleCount((n) => n + LIST_STEP)}>
                  แสดงเพิ่มอีก {Math.min(LIST_STEP, games.length - visibleCount)} เกม
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <p className="gcal__source">
        ข้อมูลจาก Steam{data.source !== 'live' ? ' (ข้อมูลสำรอง)' : ''} · กดที่เกมเพื่อเปิดหน้าร้านค้า
      </p>
    </div>
  );
}
