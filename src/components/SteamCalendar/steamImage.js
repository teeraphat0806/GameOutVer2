import { getSteamImageCandidates } from '../../services/steamApi';

function createSteamImageFallback(name = 'Steam Game') {
  const safeName = String(name).replace(/[<>&"']/g, '').slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215" viewBox="0 0 460 215">
    <rect width="460" height="215" fill="#171717"/>
    <circle cx="230" cy="82" r="28" fill="#e10000"/>
    <path d="M230 62l12 24h-24z" fill="#fff"/>
    <text x="230" y="148" fill="#fff" font-family="Arial,sans-serif" font-size="22" font-weight="700" text-anchor="middle">${safeName}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// ถ้ารูปโหลดไม่ได้ ลองรูปสำรองของ Steam ทีละตัว สุดท้ายใช้รูปชื่อเกม
export function handleSteamImageError(event, game) {
  const image = event.currentTarget;
  const candidates = game.appid
    ? getSteamImageCandidates(game.appid, game.iconUrl || game.image, game.headerUrl || game.capsule)
    : [];
  const nextIndex = Number(image.dataset.imageCandidateIndex || 0) + 1;
  if (nextIndex < candidates.length) {
    image.dataset.imageCandidateIndex = String(nextIndex);
    image.src = candidates[nextIndex];
    return;
  }
  image.onerror = null;
  image.src = createSteamImageFallback(game.name);
}
