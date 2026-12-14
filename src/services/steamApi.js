/**
 * Steam Store API service for fetching upcoming and released games by month, year, and genre tag.
 * Uses Vite dev/preview proxies (/api/steam-store, /api/steam-web) to avoid browser CORS blocks,
 * with caching and structured parsing that avoids timezone date drift.
 */

export const STEAM_GENRE_CATEGORIES = [
  { id: 'all', label: 'ทั้งหมด', tagId: null, badge: 'All' },
  { id: 'fps', label: 'FPS', tagId: 1663, badge: 'FPS' },
  { id: 'horror', label: 'Horror', tagId: 1667, badge: 'Horror' },
  { id: 'action', label: 'Action', tagId: 19, badge: 'Action' },
  { id: 'rpg', label: 'RPG', tagId: 122, badge: 'RPG' },
  { id: 'adventure', label: 'Adventure', tagId: 21, badge: 'Adventure' },
  { id: 'strategy', label: 'Strategy', tagId: 9, badge: 'Strategy' },
  { id: 'simulation', label: 'Simulation', tagId: 599, badge: 'Sim' },
  { id: 'survival', label: 'Survival', tagId: 1662, badge: 'Survival' },
  { id: 'open-world', label: 'Open World', tagId: 1695, badge: 'Open World' },
  { id: 'indie', label: 'Indie', tagId: 492, badge: 'Indie' },
  { id: 'anime', label: 'Anime', tagId: 4085, badge: 'Anime' },
  { id: 'coop', label: 'Co-op', tagId: 1685, badge: 'Co-op' },
  { id: 'racing', label: 'Racing', tagId: 699, badge: 'Racing' },
  { id: 'sports', label: 'Sports', tagId: 701, badge: 'Sports' },
];

export const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const ENGLISH_MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const TAG_ID_TO_LABEL = new Map(
  STEAM_GENRE_CATEGORIES.filter((c) => c.tagId !== null).map((c) => [c.tagId, c.label])
);

const MEMORY_CACHE = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Returns today's calendar { year, month, day } using Temporal when available,
 * falling back to local Date fields without UTC string drift.
 */
export function getTodayCalendarParts() {
  if (typeof globalThis.Temporal !== 'undefined') {
    const today = globalThis.Temporal.Now.plainDateISO();
    return { year: today.year, month: today.month, day: today.day };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/**
 * Returns { daysInMonth, firstWeekday (0=Sun..6=Sat) } using Temporal when supported.
 */
export function getMonthCalendarMeta(year, month) {
  if (typeof globalThis.Temporal !== 'undefined') {
    const first = globalThis.Temporal.PlainDate.from({ year, month, day: 1 });
    // Temporal dayOfWeek: 1=Mon..7=Sun -> convert to 0=Sun..6=Sat
    const firstWeekday = first.dayOfWeek === 7 ? 0 : first.dayOfWeek;
    return {
      daysInMonth: first.daysInMonth,
      firstWeekday,
    };
  }
  const firstDate = new Date(year, month - 1, 1);
  const lastDate = new Date(year, month, 0);
  return {
    daysInMonth: lastDate.getDate(),
    firstWeekday: firstDate.getDay(),
  };
}

/**
 * Formats YYYY-MM-DD key from numeric calendar parts without timezone shifting.
 */
export function toDateKey(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Converts Steam's Unix timestamp (seconds) into calendar { year, month, day }
 * in Valve/Steam Store's Pacific Timezone so dates match Steam Store pages.
 */
function unixSecondsToSteamDateParts(unixSeconds) {
  if (!unixSeconds || unixSeconds <= 0) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(unixSeconds * 1000));

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

/**
 * Parses Steam release date text such as "3 Dec, 2026", "Dec 3, 2026", "December 2026".
 * Returns { year, month, day: number | null, precision: 'day' | 'month' } or null.
 */
export function parseSteamReleaseText(rawText) {
  if (!rawText) return null;
  const text = rawText.replace(/\s+/g, ' ').trim();

  // Pattern: "3 Dec, 2026" or "03 Dec 2026"
  const dmy = text.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = ENGLISH_MONTH_MAP[dmy[2].toLowerCase()];
    const year = Number(dmy[3]);
    if (month && day >= 1 && day <= 31) {
      return { year, month, day, precision: 'day' };
    }
  }

  // Pattern: "Dec 3, 2026"
  const mdy = text.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdy) {
    const month = ENGLISH_MONTH_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    const year = Number(mdy[3]);
    if (month && day >= 1 && day <= 31) {
      return { year, month, day, precision: 'day' };
    }
  }

  // Pattern: "Dec 2026" or "December 2026"
  const my = text.match(/^([A-Za-z]+),?\s+(\d{4})$/);
  if (my) {
    const month = ENGLISH_MONTH_MAP[my[1].toLowerCase()];
    const year = Number(my[2]);
    if (month) {
      return { year, month, day: null, precision: 'month' };
    }
  }

  return null;
}

function buildSteamAssetUrl(assetFormat, filename, fallbackUrl) {
  if (assetFormat && filename) {
    const resolved = assetFormat.replace('${FILENAME}', filename);
    return `https://shared.fastly.steamstatic.com/store_item_assets/${resolved}`;
  }
  return fallbackUrl;
}

export function getSteamImageCandidates(appid, primaryUrl = '', headerUrl = '') {
  const id = Number(appid);
  const base = `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}`;
  const alternateBase = `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}`;
  return [
    primaryUrl,
    headerUrl,
    `${base}/header.jpg`,
    `${alternateBase}/header.jpg`,
    `${base}/capsule_616x353.jpg`,
    `${alternateBase}/capsule_616x353.jpg`,
    `${base}/capsule_231x87.jpg`,
    `${alternateBase}/capsule_231x87.jpg`,
    `${base}/library_600x900.jpg`,
    `${alternateBase}/library_600x900.jpg`,
  ].filter((url, index, urls) =>
    typeof url === 'string'
    && url.length > 0
    && !url.startsWith('undefined')
    && urls.indexOf(url) === index
  );
}

function mapTagIdsToLabels(tagIds = []) {
  const labels = [];
  for (const id of tagIds) {
    const label = TAG_ID_TO_LABEL.get(Number(id));
    if (label && !labels.includes(label)) {
      labels.push(label);
    }
    if (labels.length >= 3) break;
  }
  return labels;
}

/**
 * Queries Steam's IStoreQueryService/Query/v1 JSON API via Vite proxy.
 */
async function fetchStoreQueryService({
  start = 0,
  count = 100,
  sort = 30,
  comingSoonOnly = true,
  releasedOnly = false,
  tagId = null,
}) {
  const filters = {
    type_filters: { include_games: true },
  };
  if (comingSoonOnly) filters.coming_soon_only = true;
  if (releasedOnly) filters.released_only = true;
  if (tagId) {
    filters.tagids_must_match = [{ tagids: [Number(tagId)] }];
  }

  const inputJson = JSON.stringify({
    query: { start, count, sort, filters },
    context: { language: 'english', country_code: 'TH', steam_realm: '1' },
    data_request: {
      include_basic_info: true,
      include_release: true,
      include_assets: true,
      include_platforms: true,
      include_tag_count: 6,
    },
  });

  const url = `/api/steam-web/IStoreQueryService/Query/v1/?input_json=${encodeURIComponent(inputJson)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Steam Web API error: ${res.status}`);
  }
  const json = await res.json();
  const items = json?.response?.store_items || [];

  const parsed = [];
  for (const item of items) {
    if (!item?.visible || !item?.appid || !item?.name) continue;
    const display = item.release?.coming_soon_display || '';
    const ts = item.release?.steam_release_date;

    // Skip imprecise year/quarter placeholders so they don't pollute Dec 31 or Mar 31
    if (item.is_coming_soon && display !== 'date_full' && display !== 'date_month') {
      continue;
    }

    const dateParts = unixSecondsToSteamDateParts(ts);
    if (!dateParts) continue;

    const precision = item.is_coming_soon && display === 'date_month' ? 'month' : 'day';
    const appid = Number(item.appid);
    const fmt = item.assets?.asset_url_format;
    const iconUrl = buildSteamAssetUrl(
      fmt,
      item.assets?.small_capsule,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/capsule_231x87.jpg`
    );
    const headerUrl = buildSteamAssetUrl(
      fmt,
      item.assets?.header,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`
    );

    const price = item.best_purchase_option?.formatted_final_price
      || (item.is_free_game ? 'Free' : '');

    parsed.push({
      appid,
      name: item.name,
      steamUrl: item.store_url_path
        ? `https://store.steampowered.com/${item.store_url_path}`
        : `https://store.steampowered.com/app/${appid}/`,
      iconUrl,
      headerUrl,
      year: dateParts.year,
      month: dateParts.month,
      day: precision === 'day' ? dateParts.day : null,
      precision,
      isComingSoon: Boolean(item.is_coming_soon),
      tagIds: item.tagids || [],
      genres: mapTagIdsToLabels(item.tagids),
      description: item.basic_info?.short_description || '',
      developer: item.basic_info?.developers?.[0]?.name || '',
      price,
      platforms: {
        windows: Boolean(item.platforms?.windows),
        mac: Boolean(item.platforms?.mac),
        linux: Boolean(item.platforms?.linux),
      },
    });
  }

  return parsed;
}

/**
 * Parses HTML items returned by store.steampowered.com/search/results/?infinite=1
 * using native DOMParser without injecting into the live document.
 */
function parseSearchResultsHtml(html) {
  if (!html || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('a.search_result_row');
  const games = [];

  rows.forEach((row) => {
    const rawAppId = row.getAttribute('data-ds-appid') || '';
    const appid = Number(rawAppId.split(',')[0]);
    if (!appid) return;

    const name = row.querySelector('.search_name .title')?.textContent?.trim();
    const releaseText = row.querySelector('.search_released')?.textContent?.trim() || '';
    const dateParts = parseSteamReleaseText(releaseText);
    if (!name || !dateParts) return;

    const imgEl = row.querySelector('.search_capsule img');
    const rawIconUrl = imgEl?.getAttribute('src') || '';
    const iconUrl = rawIconUrl
      ? (rawIconUrl.startsWith('//') ? `https:${rawIconUrl}` : rawIconUrl)
      : `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/capsule_231x87.jpg`;
    const headerUrl = iconUrl.includes('capsule_231x87')
      ? iconUrl.replace(/capsule_231x87[^?]*/, 'header.jpg')
      : `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;

    let tagIds = [];
    try {
      const rawTags = row.getAttribute('data-ds-tagids');
      if (rawTags) tagIds = JSON.parse(rawTags);
    } catch {
      tagIds = [];
    }

    const rawHref = row.getAttribute('href') || `https://store.steampowered.com/app/${appid}/`;
    const cleanHref = rawHref.split('?')[0];
    const priceText = row.querySelector('.discount_final_price')?.textContent?.trim() || '';

    games.push({
      appid,
      name,
      steamUrl: cleanHref,
      iconUrl,
      headerUrl,
      year: dateParts.year,
      month: dateParts.month,
      day: dateParts.day,
      precision: dateParts.precision,
      isComingSoon: true,
      tagIds,
      genres: mapTagIdsToLabels(tagIds),
      description: '',
      developer: '',
      price: priceText,
      platforms: {
        windows: Boolean(row.querySelector('.platform_img.win')),
        mac: Boolean(row.querySelector('.platform_img.mac')),
        linux: Boolean(row.querySelector('.platform_img.linux')),
      },
    });
  });

  return games;
}

async function fetchStoreSearch({ filter = '', sortBy = '', tagId = null, start = 0, count = 100 }) {
  const params = new URLSearchParams({
    query: '',
    start: String(start),
    count: String(count),
    category1: '998', // Games only
    infinite: '1',
    cc: 'TH',
    l: 'english',
  });
  if (filter) params.set('filter', filter);
  if (sortBy) params.set('sort_by', sortBy);
  if (tagId) params.set('tags', String(tagId));

  const res = await fetch(`/api/steam-store/search/results/?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Steam Search error: ${res.status}`);
  }
  const data = await res.json();
  if (!data?.results_html) return [];
  return parseSearchResultsHtml(data.results_html);
}

/**
 * Deduplicates and merges game records by appid, preserving richer metadata.
 */
function mergeGames(lists) {
  const byId = new Map();
  for (const list of lists) {
    for (const game of list) {
      const existing = byId.get(game.appid);
      if (!existing) {
        byId.set(game.appid, game);
        continue;
      }
      byId.set(game.appid, {
        ...existing,
        ...game,
        description: game.description || existing.description,
        developer: game.developer || existing.developer,
        price: game.price || existing.price,
        genres: game.genres?.length ? game.genres : existing.genres,
        tagIds: game.tagIds?.length ? game.tagIds : existing.tagIds,
        iconUrl: game.iconUrl || existing.iconUrl,
        headerUrl: game.headerUrl || existing.headerUrl,
      });
    }
  }
  return Array.from(byId.values());
}

/**
 * Curated fallback list of real Steam titles when proxy/network is unavailable
 * (e.g., static build without backend proxy).
 */
const FALLBACK_STEAM_GAMES = [
  { appid: 1209970, name: 'Blind Descent', year: 2026, month: 12, day: 2, tagIds: [1662, 1695, 21, 1685] },
  { appid: 2272360, name: 'Warhammer 40,000: Dawn of War IV', year: 2026, month: 12, day: 3, tagIds: [9, 1685, 19] },
  { appid: 4004820, name: 'FreeStyle Football 2', year: 2026, month: 12, day: 3, tagIds: [701, 1685] },
  { appid: 4084710, name: 'Rayman Legends Retold', year: 2026, month: 12, day: 3, tagIds: [19, 21, 1685] },
  { appid: 5288650, name: 'Love Locks', year: 2026, month: 12, day: 3, tagIds: [21, 492, 1667] },
  { appid: 4200960, name: 'Thief: The Dark Project Remastered', year: 2026, month: 12, day: 4, tagIds: [19, 21] },
  { appid: 4018610, name: 'A Game About Digging A Hole Together', year: 2026, month: 12, day: 4, tagIds: [599, 492, 1685] },
  { appid: 3734220, name: 'Guns of Eschaton', year: 2026, month: 12, day: 8, tagIds: [1663, 19, 492] },
  { appid: 5377410, name: 'King Dies Rich', year: 2026, month: 12, day: 8, tagIds: [9, 122, 492] },
  { appid: 5191240, name: 'Tidy Up The Christmas Shop', year: 2026, month: 12, day: 8, tagIds: [599, 492] },
  { appid: 4522670, name: 'PBA Pro Bowling 2027', year: 2026, month: 12, day: 18, tagIds: [701, 599] },
  { appid: 4578730, name: 'Massive Frontier', year: 2027, month: 1, day: 1, tagIds: [1663, 19, 1695] },
  { appid: 4308420, name: 'Arizona Sunshine (2027 Edition)', year: 2027, month: 1, day: 21, tagIds: [1663, 1667, 1685] },
].map((g) => ({
  ...g,
  steamUrl: `https://store.steampowered.com/app/${g.appid}/`,
  iconUrl: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.appid}/capsule_231x87.jpg`,
  headerUrl: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.appid}/header.jpg`,
  precision: 'day',
  isComingSoon: true,
  genres: mapTagIdsToLabels(g.tagIds),
  description: '',
  developer: '',
  price: '',
  platforms: { windows: true, mac: false, linux: false },
}));

/**
 * Probes IStoreQueryService at a given start offset with minimal payload to read release timestamps.
 */
async function probeReleaseAtOffset(start, tagId) {
  const filters = {
    released_only: true,
    type_filters: { include_games: true },
  };
  if (tagId) {
    filters.tagids_must_match = [{ tagids: [Number(tagId)] }];
  }

  const inputJson = JSON.stringify({
    query: { start, count: 3, sort: 40, filters },
    context: { language: 'english', country_code: 'TH', steam_realm: '1' },
    data_request: { include_release: true },
  });

  const url = `/api/steam-web/IStoreQueryService/Query/v1/?input_json=${encodeURIComponent(inputJson)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Steam probe error: ${res.status}`);
  const json = await res.json();
  const total = Number(json?.response?.metadata?.total_matching_records || 0);
  const items = json?.response?.store_items || [];
  const validItem = items.find((it) => it?.release?.steam_release_date > 0);
  return {
    total,
    ts: validItem ? Number(validItem.release.steam_release_date) : null,
  };
}

/**
 * Binary searches sorted descending released games (sort: 40) to find the first offset
 * where steam_release_date <= targetTs.
 */
async function binarySearchReleaseOffset(targetTs, loInit, hiInit, tagId) {
  let lo = loInit;
  let hi = hiInit;
  let best = hiInit;

  for (let step = 0; step < 14 && lo <= hi; step += 1) {
    const mid = Math.floor((lo + hi) / 2);
    const { ts } = await probeReleaseAtOffset(mid, tagId);
    if (ts === null) {
      hi = mid - 1;
      continue;
    }
    if (ts <= targetTs) {
      best = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return best;
}

/**
 * Fetches Steam games released in a past (year, month) using binary search on sort: 40
 * so any month in 2024/2025/2026 returns real Steam games across the whole month.
 */
async function fetchPastMonthGames({ year, month, tagId }) {
  // Month boundaries in Valve/Steam Store timezone (UTC-8)
  const monthStartTs = Math.floor(Date.UTC(year, month - 1, 1, 8, 0, 0) / 1000);
  const nextMonthStartTs = Math.floor(Date.UTC(year, month, 1, 8, 0, 0) / 1000) - 1;

  const head = await probeReleaseAtOffset(0, tagId);
  if (!head.total) return [];

  const maxSearchHi = Math.min(head.total - 1, tagId ? head.total - 1 : 95000);
  const endMonthOffset = await binarySearchReleaseOffset(nextMonthStartTs, 0, maxSearchHi, tagId);
  const startMonthOffset = await binarySearchReleaseOffset(
    monthStartTs - 1,
    endMonthOffset,
    maxSearchHi,
    tagId
  );

  const span = Math.max(1, startMonthOffset - endMonthOffset);
  const batchOffsets = [];

  if (span <= 500) {
    for (let offset = Math.max(0, endMonthOffset - 5); offset <= startMonthOffset; offset += 200) {
      batchOffsets.push(offset);
      if (batchOffsets.length >= 3) break;
    }
  } else {
    // Sample evenly across the month so every day 1..31 gets populated
    const sampleCount = 5;
    for (let i = 0; i < sampleCount; i += 1) {
      const ratio = i / (sampleCount - 1);
      const offset = Math.max(0, Math.floor(endMonthOffset + ratio * Math.max(0, span - 80)));
      batchOffsets.push(offset);
    }
  }

  const batchSize = span <= 500 ? 200 : 100;
  const settled = await Promise.allSettled(
    batchOffsets.map((start) =>
      fetchStoreQueryService({
        start,
        count: batchSize,
        sort: 40,
        comingSoonOnly: false,
        releasedOnly: true,
        tagId,
      })
    )
  );

  const lists = settled
    .filter((r) => r.status === 'fulfilled' && Array.isArray(r.value))
    .map((r) => r.value);

  return mergeGames(lists);
}

/**
 * Fetches Steam games for a given year, month (1-12), and category ID.
 * Returns { datedGamesByDay: Map<dayNumber, Game[]>, monthOnlyGames: Game[], totalCount: number, source: 'live' | 'fallback' }.
 */
export async function fetchSteamCalendarGames({ year, month, categoryId = 'all', forceRefresh = false }) {
  const category = STEAM_GENRE_CATEGORIES.find((c) => c.id === categoryId) || STEAM_GENRE_CATEGORIES[0];
  const tagId = category.tagId;
  const cacheKey = `${year}-${month}-${categoryId}`;

  if (!forceRefresh) {
    const cached = MEMORY_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.payload;
    }
  }

  const today = getTodayCalendarParts();
  const isPastMonth = year < today.year || (year === today.year && month < today.month);
  const isCurrentMonth = year === today.year && month === today.month;
  const isFarFuture = year > today.year + 1 || (year === today.year + 1 && month > 3);

  let allGames = [];
  let source = 'live';

  try {
    if (isPastMonth) {
      allGames = await fetchPastMonthGames({ year, month, tagId });
      if (allGames.length === 0) {
        // Also try Store Search Released_DESC as an additional check for very recent past days
        const recent = await fetchStoreSearch({ sortBy: 'Released_DESC', tagId, start: 0, count: 100 });
        allGames = recent;
      }
    } else {
      const requests = [
        fetchStoreSearch({ filter: 'popularcomingsoon', tagId, start: 0, count: 100 }),
        fetchStoreSearch({ filter: 'comingsoon', tagId, start: 0, count: 100 }),
        fetchStoreQueryService({
          start: 0,
          count: 150,
          sort: isFarFuture ? 40 : 30,
          comingSoonOnly: true,
          tagId,
        }),
      ];

      if (isCurrentMonth) {
        // Include games already released earlier in the current month
        requests.push(
          fetchStoreQueryService({ start: 0, count: 150, sort: 40, comingSoonOnly: false, releasedOnly: true, tagId })
        );
      }

      const settled = await Promise.allSettled(requests);
      const fulfilledLists = settled
        .filter((r) => r.status === 'fulfilled' && Array.isArray(r.value))
        .map((r) => r.value);

      if (fulfilledLists.length === 0) {
        throw new Error('All Steam endpoints unavailable');
      }

      allGames = mergeGames(fulfilledLists);

      // If user selected a future month within next ~2-3 months and chronological list hasn't reached it yet,
      // paginate comingsoon up to 2 extra pages to fill more day icons.
      if (!isCurrentMonth && !isFarFuture) {
        const targetGamesCount = allGames.filter((g) => g.year === year && g.month === month).length;
        if (targetGamesCount < 15) {
          try {
            const [p1, p2] = await Promise.allSettled([
              fetchStoreSearch({ filter: 'comingsoon', tagId, start: 100, count: 100 }),
              fetchStoreSearch({ filter: 'comingsoon', tagId, start: 200, count: 100 }),
            ]);
            const extra = [];
            if (p1.status === 'fulfilled') extra.push(p1.value);
            if (p2.status === 'fulfilled') extra.push(p2.value);
            if (extra.length) {
              allGames = mergeGames([allGames, ...extra]);
            }
          } catch {
            // Non-fatal pagination error
          }
        }
      }
    }
  } catch {
    source = 'fallback';
    allGames = FALLBACK_STEAM_GAMES.filter((g) => !tagId || g.tagIds.includes(tagId));
  }

  const monthGames = allGames.filter((g) => g.year === year && g.month === month);
  const datedGamesByDay = new Map();
  const monthOnlyGames = [];

  for (const game of monthGames) {
    if (game.precision === 'day' && game.day) {
      const list = datedGamesByDay.get(game.day) || [];
      list.push(game);
      datedGamesByDay.set(game.day, list);
    } else {
      monthOnlyGames.push(game);
    }
  }

  // Sort each day's games alphabetically for consistent UI order
  for (const [day, list] of datedGamesByDay.entries()) {
    list.sort((a, b) => a.name.localeCompare(b.name));
    datedGamesByDay.set(day, list);
  }

  const payload = {
    datedGamesByDay,
    monthOnlyGames,
    totalCount: monthGames.length,
    source,
  };

  MEMORY_CACHE.set(cacheKey, { timestamp: Date.now(), payload });
  return payload;
}
