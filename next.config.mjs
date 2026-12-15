/** @type {import('next').NextConfig} */
const nextConfig = {
  // Steam API ต้องการ URL ที่ลงท้ายด้วย / (เช่น /search/results/) จึงปิดการตัด / ท้าย URL ของ Next
  skipTrailingSlashRedirect: true,
  // แทน proxy ของ Vite เดิม: ส่งต่อคำขอ Steam API ฝั่งเซิร์ฟเวอร์เพื่อเลี่ยง CORS
  async rewrites() {
    return [
      { source: '/api/steam-store/:path*', destination: 'https://store.steampowered.com/:path*' },
      { source: '/api/steam-web/:path*', destination: 'https://api.steampowered.com/:path*' },
      // รายการเกมแจกฟรีของ Epic Games Store
      {
        source: '/api/epic-free',
        destination: 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=TH&allowCountries=TH',
      },
    ];
  },
};

export default nextConfig;
