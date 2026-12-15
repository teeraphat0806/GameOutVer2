// ============================================================
// Mock Data - ข้อมูลจำลองสำหรับเว็บข่าวเกม
// ============================================================

export const categories = [
  { id: 'all', name: 'ทั้งหมด', icon: '🎮' },
  { id: 'news', name: 'ข่าว', icon: '📰' },
  { id: 'reviews', name: 'รีวิว', icon: '⭐' },
  { id: 'guides', name: 'ไกด์', icon: '📖' },
  { id: 'esports', name: 'อีสปอร์ต', icon: '🏆' },
  { id: 'videos', name: 'วิดีโอ', icon: '🎬' },
  { id: 'upcoming', name: 'เกมเร็วๆ นี้', icon: '🚀' },
];

export const trendingTopics = [
  { id: 1, name: 'GTA VI', count: '125K' },
  { id: 2, name: 'PS6', count: '98K' },
  { id: 3, name: 'Nintendo Switch 2', count: '87K' },
  { id: 4, name: 'Elden Ring DLC', count: '76K' },
  { id: 5, name: 'Valorant VCT', count: '65K' },
  { id: 6, name: 'Monster Hunter Wilds', count: '54K' },
];

export const upcomingGames = [
  {
    id: 1,
    title: 'GTA VI',
    developer: 'Rockstar Games',
    releaseDate: 'Q4 2026',
    platforms: ['PS5', 'Xbox Series X/S', 'PC'],
    image: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=400&h=300&fit=crop',
    hype: 99,
  },
  {
    id: 2,
    title: 'The Elder Scrolls VI',
    developer: 'Bethesda',
    releaseDate: '2027',
    platforms: ['PS6', 'Xbox', 'PC'],
    image: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=400&h=300&fit=crop',
    hype: 96,
  },
  {
    id: 3,
    title: 'Hollow Knight: Silksong',
    developer: 'Team Cherry',
    releaseDate: 'TBA',
    platforms: ['PC', 'Switch', 'PS5', 'Xbox'],
    image: 'https://images.unsplash.com/photo-1535223289827-42f1e9919769?w=400&h=300&fit=crop',
    hype: 94,
  },
  {
    id: 4,
    title: 'Metroid Prime 4',
    developer: 'Retro Studios',
    releaseDate: 'Q2 2027',
    platforms: ['Switch 2'],
    image: 'https://images.unsplash.com/photo-1578303512597-81e6cc155b3e?w=400&h=300&fit=crop',
    hype: 91,
  },
];
