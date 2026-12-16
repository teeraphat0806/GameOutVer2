// ข้อมูลเกมของบทความ (watch = แสดงในการ์ด "เกมที่น่าจับตามอง" หน้าแรก)

const clean = (v, max) => String(v ?? '').trim().slice(0, max);

export function normalizeVideoUrl(value) {
  const videoUrl = clean(value, 2048);
  try {
    const url = new URL(videoUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export function normalizeGameInfo(input) {
  const info = input && typeof input === 'object' ? input : {};
  const videoUrl = normalizeVideoUrl(info.videoUrl);
  const platforms = (Array.isArray(info.platforms) ? info.platforms : String(info.platforms ?? '').split(','))
    .map((p) => clean(p, 40))
    .filter(Boolean)
    .slice(0, 10);
  const hypeNum = Math.round(Number(info.hype));
  return {
    watch: info.watch === true,
    videoEnabled: info.videoEnabled === true,
    videoUrl,
    name: clean(info.name, 80),
    developer: clean(info.developer, 80),
    releaseDate: clean(info.releaseDate, 40),
    platforms,
    hype: Number.isFinite(hypeNum) ? Math.min(100, Math.max(0, hypeNum)) : 0,
  };
}

export const hasGameInfo = (info) =>
  Boolean(info && (info.developer || info.releaseDate || info.platforms?.length || info.hype));

export function hypeColor(hype) {
  if (hype >= 95) return '#E10000';
  if (hype >= 90) return '#F97316';
  if (hype >= 80) return '#FFD700';
  return '#10B981';
}
