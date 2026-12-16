/**
 * ดึงข้อมูลเกมลดราคา (Steam) และเกมแจกฟรี (Epic Games Store + Steam ลด 100%)
 * เรียกผ่าน rewrites ใน next.config.mjs เพื่อเลี่ยง CORS
 */

const CACHE = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

async function cached(key, loader, forceRefresh = false) {
  const hit = CACHE.get(key);
  if (!forceRefresh && hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await loader();
  CACHE.set(key, { at: Date.now(), value });
  return value;
}

const steamHeader = (appid) =>
  `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/header.jpg`;

function absUrl(url) {
  if (!url) return '';
  return url.startsWith('//') ? `https:${url}` : url;
}

// แปลง results_html ของหน้าค้นหา Steam เป็นรายการเกมพร้อมราคา
function parseSteamDealsHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const items = [];
  const seen = new Set();
  doc.querySelectorAll('a.search_result_row').forEach((row) => {
    const appid = Number((row.getAttribute('data-ds-appid') || '').split(',')[0]);
    const name = row.querySelector('.search_name .title')?.textContent?.trim();
    if (!appid || !name || seen.has(appid)) return;
    seen.add(appid);

    const discountEl = row.querySelector('.discount_block');
    const discount = Number(discountEl?.getAttribute('data-discount') || 0);
    const capsule = absUrl(row.querySelector('.search_capsule img')?.getAttribute('src') || '');

    items.push({
      id: `steam-${appid}`,
      appid,
      name,
      store: 'steam',
      url: (row.getAttribute('href') || `https://store.steampowered.com/app/${appid}/`).split('?')[0],
      image: steamHeader(appid),
      capsule,
      discount,
      originalPrice: row.querySelector('.discount_original_price')?.textContent?.trim() || '',
      finalPrice: row.querySelector('.discount_final_price')?.textContent?.trim() || '',
    });
  });
  return items;
}

async function fetchSteamSearch(params) {
  const query = new URLSearchParams({
    query: '',
    category1: '998', // เฉพาะเกม
    infinite: '1',
    cc: 'TH',
    l: 'english',
    ...params,
  });
  const res = await fetch(`/api/steam-store/search/results/?${query.toString()}`);
  if (!res.ok) throw new Error(`Steam ตอบกลับผิดพลาด (${res.status})`);
  const data = await res.json();
  return {
    items: data?.results_html ? parseSteamDealsHtml(data.results_html) : [],
    total: Number(data?.total_count || 0),
  };
}

/** เกมลดราคาบน Steam เรียงตามความนิยม */
export function fetchSteamSpecials({
  start = 0,
  count = 24,
  forceRefresh = false,
  query = '',
  tagId = null,
} = {}) {
  const params = {
    specials: '1',
    start: String(start),
    count: String(count),
  };
  const normalizedQuery = query.trim();

  if (normalizedQuery) params.term = normalizedQuery;
  if (tagId) params.tags = String(tagId);

  return cached(
    `specials-${new URLSearchParams(params).toString()}`,
    () => fetchSteamSearch(params),
    forceRefresh
  );
}

function epicUrl(game) {
  const slug =
    game.catalogNs?.mappings?.find((m) => m.pageType === 'productHome')?.pageSlug ||
    game.offerMappings?.[0]?.pageSlug ||
    (typeof game.productSlug === 'string' ? game.productSlug.replace(/\/home$/, '') : '');
  return slug && slug !== '[]'
    ? `https://store.epicgames.com/th/p/${slug}`
    : 'https://store.epicgames.com/th/free-games';
}

function epicImage(game) {
  const images = game.keyImages || [];
  const pick = (type) => images.find((img) => img.type === type)?.url;
  return pick('OfferImageWide') || pick('DieselStoreFrontWide') || pick('Thumbnail') || images[0]?.url || '';
}

// ข้อเสนอที่ทำให้เกมเป็น 0 บาท (discountPercentage = 0 หมายถึงราคาสุดท้ายเป็น 0%)
function findFreeOffer(groups = []) {
  for (const group of groups) {
    for (const offer of group?.promotionalOffers || []) {
      if (offer?.discountSetting?.discountPercentage === 0) return offer;
    }
  }
  return null;
}

async function fetchEpicFreeGames() {
  const res = await fetch('/api/epic-free');
  if (!res.ok) throw new Error(`Epic Games ตอบกลับผิดพลาด (${res.status})`);
  const data = await res.json();
  const elements = data?.data?.Catalog?.searchStore?.elements || [];
  const now = [];
  const upcoming = [];

  for (const game of elements) {
    const promos = game.promotions;
    if (!promos) continue;
    const current = findFreeOffer(promos.promotionalOffers);
    const next = findFreeOffer(promos.upcomingPromotionalOffers);
    const isMystery = /mystery game/i.test(game.title || '');
    const base = {
      id: `epic-${game.id}`,
      name: isMystery ? 'เกมปริศนา (เปิดเผยวันแจก)' : game.title,
      store: 'epic',
      url: epicUrl(game),
      image: epicImage(game),
      originalPrice: game.price?.totalPrice?.fmtPrice?.originalPrice || '',
      description: isMystery ? 'Epic Games จะเปิดเผยชื่อเกมเมื่อถึงเวลาแจก' : (game.description || ''),
    };
    if (current) now.push({ ...base, startDate: current.startDate, endDate: current.endDate });
    else if (next) upcoming.push({ ...base, startDate: next.startDate, endDate: next.endDate });
  }
  return { now, upcoming };
}

/** เกมแจกฟรี: Epic (ตอนนี้ + เร็วๆ นี้) และ Steam ที่ลด 100% */
export function fetchFreeGames({ forceRefresh = false } = {}) {
  return cached(
    'free-games',
    async () => {
      const [epic, steam] = await Promise.allSettled([
        fetchEpicFreeGames(),
        fetchSteamSearch({ specials: '1', maxprice: 'free', start: '0', count: '24' }),
      ]);
      if (epic.status === 'rejected' && steam.status === 'rejected') {
        throw new Error('ไม่สามารถดึงรายการเกมแจกฟรีได้ในขณะนี้');
      }
      const steamFree = steam.status === 'fulfilled'
        ? steam.value.items.filter((item) => item.discount >= 100)
        : [];
      return {
        now: [...(epic.status === 'fulfilled' ? epic.value.now : []), ...steamFree],
        upcoming: epic.status === 'fulfilled' ? epic.value.upcoming : [],
      };
    },
    forceRefresh
  );
}
