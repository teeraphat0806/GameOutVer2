'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Percent, RefreshCw, Search } from 'lucide-react';
import { fetchSteamSpecials } from '../../services/dealsApi';
import { STEAM_GENRE_CATEGORIES } from '../../services/steamApi';
import { handleSteamImageError } from './steamImage';

const FETCH_COUNT = 100;
const DISPLAY_PAGE_SIZE = 24;
const MAX_FETCH_PAGES_PER_BATCH = 6;
const COUNT_PAGE_DELAY_MS = 3000;
const RATE_LIMIT_RETRY_DELAYS = [5000, 15000, 30000];
const MATCH_COUNT_CACHE_TTL_MS = 10 * 60 * 1000;
const MATCH_COUNT_CACHE = new Map();
const PRICE_FILTERS = [
  { id: 'all', label: 'ทุกราคา', minPrice: null, maxPrice: null },
  { id: 'under-100', label: 'ต่ำกว่า ฿100', minPrice: 0, maxPrice: 100 },
  { id: '100-299', label: '฿100–฿299', minPrice: 100, maxPrice: 300 },
  { id: '300-499', label: '฿300–฿499', minPrice: 300, maxPrice: 500 },
  { id: '500-plus', label: '฿500 ขึ้นไป', minPrice: 500, maxPrice: null },
];

function filterGamesByTitle(games, query) {
  const searchTerm = query.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  if (!searchTerm) return games;
  return games.filter((game) => game.name.toLocaleLowerCase().includes(searchTerm));
}

function getFinalPrice(game) {
  const finalPrice = game.finalPrice || '';
  if (game.discount >= 100 || /^(ฟรี|free)$/i.test(finalPrice.trim())) return 0;
  const normalizedPrice = finalPrice.replace(/[^\d.,]/g, '').replace(/,/g, '');
  const price = Number(normalizedPrice);
  return normalizedPrice && Number.isFinite(price) ? price : null;
}

function filterGamesByPrice(games, priceFilterId) {
  const range = PRICE_FILTERS.find((filter) => filter.id === priceFilterId) || PRICE_FILTERS[0];
  if (range.id === 'all') return games;
  return games.filter((game) => {
    const price = getFinalPrice(game);
    return price !== null
      && (range.minPrice === null || price >= range.minPrice)
      && (range.maxPrice === null || price < range.maxPrice);
  });
}

function getMatchingGames(games, filters) {
  return filterGamesByPrice(filterGamesByTitle(games, filters.query), filters.priceFilterId);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchCountPage(params) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fetchSteamSpecials(params);
    } catch (err) {
      if (!err?.message?.includes('(429)') || attempt >= RATE_LIMIT_RETRY_DELAYS.length) {
        throw err;
      }
      await wait(RATE_LIMIT_RETRY_DELAYS[attempt]);
    }
  }
}

async function fetchMatchingBatch({
  start,
  filters,
  forceRefresh = false,
  isCurrent,
  targetCount = DISPLAY_PAGE_SIZE,
}) {
  const items = [];
  const seen = new Set();
  const scannedItems = [];
  const scannedIds = new Set();
  let nextStart = start;
  let total = 0;
  let pagesFetched = 0;

  while (items.length < targetCount && pagesFetched < MAX_FETCH_PAGES_PER_BATCH) {
    if (!isCurrent()) break;

    const result = await fetchSteamSpecials({
      start: nextStart,
      count: FETCH_COUNT,
      forceRefresh,
      query: filters.query,
      tagId: filters.tagId,
    });
    if (!isCurrent()) break;

    total = result.total;
    for (const game of result.items) {
      if (scannedIds.has(game.id)) continue;
      scannedIds.add(game.id);
      scannedItems.push(game);
    }

    for (const game of getMatchingGames(result.items, filters)) {
      if (seen.has(game.id)) continue;
      seen.add(game.id);
      items.push(game);
    }

    pagesFetched += 1;
    nextStart += FETCH_COUNT;
    if (result.items.length === 0 || nextStart >= total) break;
  }

  return { items, scannedItems, total, nextStart };
}

async function countMatchingGames({
  start,
  total,
  filters,
  scannedItems,
  forceRefresh = false,
  isCurrent,
}) {
  const cacheKey = `${filters.query}\u0000${filters.tagId || ''}`;
  const cachedCounts = MATCH_COUNT_CACHE.get(cacheKey);
  if (!forceRefresh && cachedCounts && Date.now() - cachedCounts.at < MATCH_COUNT_CACHE_TTL_MS) {
    return cachedCounts.counts[filters.priceFilterId];
  }

  const seen = new Set();
  const counts = Object.fromEntries(PRICE_FILTERS.map((filter) => [filter.id, 0]));
  const recordItems = (games) => {
    for (const game of filterGamesByTitle(games, filters.query)) {
      if (seen.has(game.id)) continue;
      seen.add(game.id);
      counts.all += 1;
      const price = getFinalPrice(game);
      if (price === null) continue;
      for (const filter of PRICE_FILTERS.slice(1)) {
        if (
          (filter.minPrice === null || price >= filter.minPrice)
          && (filter.maxPrice === null || price < filter.maxPrice)
        ) {
          counts[filter.id] += 1;
        }
      }
    }
  };
  recordItems(scannedItems);
  let nextStart = start;
  let currentTotal = total;

  while (nextStart < currentTotal) {
    if (!isCurrent()) return null;

    await wait(COUNT_PAGE_DELAY_MS);
    if (!isCurrent()) return null;

    const result = await fetchCountPage({
      start: nextStart,
      count: FETCH_COUNT,
      forceRefresh,
      query: filters.query,
      tagId: filters.tagId,
    });
    if (!isCurrent()) return null;
    if (result.items.length === 0) {
      throw new Error('ไม่สามารถนับจำนวนเกมที่ตรงกับตัวกรองได้ เนื่องจากข้อมูลจาก Steam ไม่ครบ');
    }

    recordItems(result.items);

    currentTotal = result.total;
    nextStart += FETCH_COUNT;
  }

  MATCH_COUNT_CACHE.set(cacheKey, { at: Date.now(), counts });
  return counts[filters.priceFilterId];
}

export default function SaleGames() {
  const [items, setItems] = useState([]);
  const [nextStart, setNextStart] = useState(0);
  const [visibleCount, setVisibleCount] = useState(DISPLAY_PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [matchingCount, setMatchingCount] = useState(null);
  const [counting, setCounting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [genreId, setGenreId] = useState('all');
  const [priceFilterId, setPriceFilterId] = useState('all');
  const requestId = useRef(0);

  const filters = useMemo(() => {
    const genre = STEAM_GENRE_CATEGORIES.find((category) => category.id === genreId);
    return {
      query: search.trim().replace(/\s+/g, ' '),
      tagId: genre?.tagId,
      priceFilterId,
    };
  }, [genreId, priceFilterId, search]);

  useEffect(() => {
    const currentRequestId = ++requestId.current;
    const requiresLocalCount = Boolean(filters.query || filters.priceFilterId !== 'all');
    const timer = setTimeout(async () => {
      if (currentRequestId !== requestId.current) return;
      setMatchingCount(null);
      setCounting(requiresLocalCount);
      try {
        const result = await fetchMatchingBatch({
          start: 0,
          filters,
          isCurrent: () => currentRequestId === requestId.current,
        });
        if (currentRequestId !== requestId.current) return;
        setItems(result.items);
        setTotal(result.total);
        setNextStart(result.nextStart);
        setVisibleCount(DISPLAY_PAGE_SIZE);
        setLoading(false);
        if (requiresLocalCount) {
          const count = await countMatchingGames({
            start: result.nextStart,
            total: result.total,
            filters,
            scannedItems: result.scannedItems,
            isCurrent: () => currentRequestId === requestId.current,
          });
          if (currentRequestId === requestId.current && count !== null) setMatchingCount(count);
        }
      } catch (err) {
        if (currentRequestId === requestId.current) {
          setError(err?.message || 'ไม่สามารถดึงรายการเกมลดราคาได้');
        }
      } finally {
        if (currentRequestId === requestId.current) {
          setLoading(false);
          setCounting(false);
        }
      }
    }, filters.query ? 300 : 0);

    return () => {
      clearTimeout(timer);
      if (currentRequestId === requestId.current) requestId.current += 1;
    };
  }, [filters]);

  const updateFilter = (setter) => (event) => {
    requestId.current += 1;
    setter(event.target.value);
    setItems([]);
    setTotal(0);
    setNextStart(0);
    setMatchingCount(null);
    setCounting(false);
    setVisibleCount(DISPLAY_PAGE_SIZE);
    setLoading(true);
    setLoadingMore(false);
    setError('');
  };

  const displayItems = items.slice(0, visibleCount);

  const load = async (forceRefresh = false) => {
    const currentRequestId = ++requestId.current;
    const requiresLocalCount = Boolean(filters.query || filters.priceFilterId !== 'all');
    setLoading(true);
    setMatchingCount(null);
    setCounting(requiresLocalCount);
    setError('');
    try {
      const result = await fetchMatchingBatch({
        start: 0,
        filters,
        forceRefresh,
        isCurrent: () => currentRequestId === requestId.current,
      });
      if (currentRequestId !== requestId.current) return;
      setItems(result.items);
      setTotal(result.total);
      setNextStart(result.nextStart);
      setVisibleCount(DISPLAY_PAGE_SIZE);
      setLoading(false);
      if (requiresLocalCount) {
        const count = await countMatchingGames({
          start: result.nextStart,
          total: result.total,
          filters,
          scannedItems: result.scannedItems,
          forceRefresh,
          isCurrent: () => currentRequestId === requestId.current,
        });
        if (currentRequestId === requestId.current && count !== null) setMatchingCount(count);
      }
    } catch (err) {
      if (currentRequestId === requestId.current) {
        setError(err?.message || 'ไม่สามารถดึงรายการเกมลดราคาได้');
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
        setCounting(false);
      }
    }
  };

  const loadMore = async () => {
    if (items.length > visibleCount) {
      setVisibleCount((count) => count + DISPLAY_PAGE_SIZE);
      return;
    }

    const currentRequestId = requestId.current;
    setLoadingMore(true);
    try {
      const result = await fetchMatchingBatch({
        start: nextStart,
        filters,
        isCurrent: () => currentRequestId === requestId.current,
      });
      if (currentRequestId !== requestId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((game) => game.id));
        return [...prev, ...result.items.filter((game) => !seen.has(game.id))];
      });
      setNextStart(result.nextStart);
      setVisibleCount((count) => count + DISPLAY_PAGE_SIZE);
    } catch (err) {
      if (currentRequestId === requestId.current) {
        setError(err?.message || 'โหลดเพิ่มไม่สำเร็จ');
      }
    } finally {
      if (currentRequestId === requestId.current) setLoadingMore(false);
    }
  };

  const hasActiveFilters = search.trim() || genreId !== 'all' || priceFilterId !== 'all';
  const isLocallyFiltered = filters.query || priceFilterId !== 'all';
  const canLoadMore = items.length > visibleCount || nextStart < total;

  return (
    <div>
      <div className="gcal-sale-toolbar">
        <div className="gcal-sale-toolbar__heading">
          <h2 className="gcal__month-label">เกมลดราคาบน Steam</h2>
          <p className="gcal__summary">
            {loading
              ? 'กำลังโหลด…'
              : isLocallyFiltered
                ? counting
                  ? 'กำลังนับเกมที่ตรงกับตัวกรอง…'
                  : matchingCount === null
                    ? 'ไม่สามารถนับจำนวนเกมที่ตรงกับตัวกรองได้'
                    : <>พบแล้ว <strong>{matchingCount.toLocaleString('th-TH')}</strong> เกมที่ตรงกับตัวกรอง</>
                : <>พบเกมลดราคา <strong>{total.toLocaleString('th-TH')}</strong> เกม เรียงตามความนิยม</>}
          </p>
        </div>

        <div className="gcal-sale-filters">
          <label className="gcal-sale-filters__search">
            <Search size={16} aria-hidden="true" />
            <span className="gcal__sr-only">ค้นหาเกมลดราคา</span>
            <input
              type="search"
              value={search}
              onChange={updateFilter(setSearch)}
              placeholder="ค้นหาชื่อเกม..."
            />
          </label>

          <label className="gcal-sale-filters__field">
            <span className="gcal__sr-only">ประเภทเกม</span>
            <select className="gcal__select" value={genreId} onChange={updateFilter(setGenreId)}>
              {STEAM_GENRE_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>{category.id === 'all' ? 'ทุกประเภท' : category.label}</option>
              ))}
            </select>
          </label>

          <label className="gcal-sale-filters__field">
            <span className="gcal__sr-only">ช่วงราคา</span>
            <select className="gcal__select" value={priceFilterId} onChange={updateFilter(setPriceFilterId)}>
              {PRICE_FILTERS.map((filter) => (
                <option key={filter.id} value={filter.id}>{filter.label}</option>
              ))}
            </select>
          </label>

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
          : displayItems.map((game) => (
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

      {!loading && displayItems.length === 0 && !error && (
        <div className="gcal__empty">
          <Percent size={36} aria-hidden="true" />
          <p>{hasActiveFilters ? 'ไม่พบเกมที่ตรงกับตัวกรอง' : 'ตอนนี้ยังไม่มีเกมลดราคา'}</p>
        </div>
      )}

      {!loading && canLoadMore && (
        <button type="button" className="gcal__more-btn" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'กำลังโหลด…' : 'โหลดเกมลดราคาเพิ่ม'}
        </button>
      )}

      <p className="gcal__source">ราคาเป็นเงินบาทจาก Steam ประเทศไทย · กดที่เกมเพื่อเปิดหน้าร้านค้า</p>
    </div>
  );
}
