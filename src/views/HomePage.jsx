'use client';

import { useEffect } from 'react';
import { Link, useSearchParams } from '@/lib/router';
import Hero from '../components/Hero/Hero';
import TrendingBar from '../components/TrendingBar/TrendingBar';
import CategoryFilter from '../components/CategoryFilter/CategoryFilter';
import NewsFeed from '../components/NewsFeed/NewsFeed';
import GameCard from '../components/GameCard/GameCard';
import CardCarousel from '../components/CardCarousel/CardCarousel';
import SteamCalendar from '../components/SteamCalendar/SteamCalendar';
import Newsletter from '../components/Newsletter/Newsletter';
import { useNews } from '../context/NewsContext';
import { htmlToText } from '@/lib/contentFormat';
import { Flame, Newspaper, Gamepad, ArrowRight, ChartBarIncreasing, Calendar } from 'lucide-react';
import './HomePage.css';

const newsSectionTitles = {
  all: 'เนื้อหาข้อมูลทั้งหมด',
  news: 'เนื้อหาข่าวสารเกมใหม่ล่าสุด',
  articles: 'บทความเกมล่าสุด',
  reviews: 'รีวิวเกมล่าสุด',
  guides: 'ไกด์และคู่มือเกมล่าสุด',
  esports: 'ข่าวอีสปอร์ตล่าสุด',
  videos: 'วิดีโอเกมล่าสุด',
  upcoming: 'ข่าวเกมที่กำลังจะเปิดตัว',
};

export default function HomePage({ trending }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'all';
  const searchQuery = (searchParams.get('q') || '').trim().replace(/\s+/g, ' ');

  const { articles } = useNews();
  const sectionTitle = searchQuery
    ? `ผลการค้นหา "${searchQuery}"`
    : newsSectionTitles[activeCategory] || newsSectionTitles.all;

  useEffect(() => {
    if (searchQuery) {
      document.getElementById('news-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [searchQuery]);

  // เปลี่ยนหมวดหมู่พร้อมบันทึกลง URL เพื่อให้ปุ่มย้อนกลับจากเมาส์จำค่าหมวดหมู่เดิมได้แม่นยำ
  const handleCategoryChange = (catId) => {
    if (catId === 'all') {
      setSearchParams({}, { replace: false });
    } else {
      setSearchParams({ category: catId }, { replace: false });
    }
  };

  // เกมที่น่าจับตามอง = ข่าวที่เปิดสวิตช์ในฟอร์ม (ใหม่สุดก่อน, สูงสุด 8)
  const upcomingGames = articles
    .filter((a) => a.gameInfo?.watch)
    .slice(0, 8)
    .map((a) => ({
      id: a.id,
      title: a.gameInfo?.name || a.title,
      developer: a.gameInfo?.developer || '',
      releaseDate: a.gameInfo?.releaseDate || '',
      platforms: a.gameInfo?.platforms || [],
      hype: a.gameInfo?.hype ?? 0,
      image: a.image,
    }));

  const categoryNews = activeCategory === 'all'
    ? articles
    : articles.filter((item) => item.category === activeCategory);
  const normalizedQuery = searchQuery.toLocaleLowerCase();
  const filteredNews = normalizedQuery
    ? categoryNews.filter((article) => {
        const searchableText = [
          article.title,
          article.excerpt,
          article.contentFormat === 'html' ? htmlToText(article.content) : article.content,
          article.author,
          ...(Array.isArray(article.tags) ? article.tags : []),
          article.gameInfo?.name,
          article.gameInfo?.developer,
        ]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase();
        return searchableText.includes(normalizedQuery);
      })
    : categoryNews;

  return (
    <main className="home">
      {/* Hero Section */}
      <Hero />

      {/* Trending Bar */}
      <TrendingBar items={trending} />

      {/* Main Content */}
      <div className="home__content container">
        {/* Section Header */}
        <div className="home__section-header">
          <div className="home__section-title-wrapper">
            <ChartBarIncreasing size={24} className="home__section-icon" />
            <h2 className="home__section-title">หมวดหมู่</h2>
          </div>
          <a href="#news-section" className="home__view-all">
            ดูทั้งหมด ({filteredNews.length})
            <ArrowRight size={16} />
          </a>
        </div>

        {/* Category Filter */}
        <CategoryFilter
          activeCategory={activeCategory}
          onCategoryChange={handleCategoryChange}
        />

        {/* Steam Release Calendar when Upcoming category button is selected */}
        {activeCategory === 'upcoming' && (
          <section className="home__upcoming-calendar">
            <SteamCalendar />
          </section>
        )}

        {/* Upcoming Games Section */}
        {activeCategory === 'all' && upcomingGames.length > 0 && (
          <section className="home__upcoming">
            <div className="home__section-header">
              <div className="home__section-title-wrapper">
                <Flame size={24} className="home__section-icon" />
                <h2 className="home__section-title">เกมที่น่าจับตามอง</h2>
              </div>
              <Link to="/upcoming" className="home__view-all">
                <Calendar size={16} />
                ปฏิทินเกม Steam
                <ArrowRight size={16} />
              </Link>
            </div>

            <CardCarousel label="เกม">
              {upcomingGames.map((game, index) => (
                <GameCard key={game.id} game={game} index={index} href={`/article/${game.id}`} />
              ))}
            </CardCarousel>
          </section>
        )}

        {/* News Grid */}
        <section className="home__upcoming">
          <div className="home__section-header">
            <div className="home__section-title-wrapper">
              <Newspaper size={24} className="home__section-icon" />
              <h2 className="home__section-title">{sectionTitle}</h2>
            </div>
          </div>

          <div id="news-section">
            {filteredNews.length > 0 ? (
              <NewsFeed key={`${activeCategory}:${searchQuery}`} articles={filteredNews} />
            ) : (
              <div className="home__empty">
                <Gamepad size={48} />
                <p>{searchQuery ? 'ไม่พบเนื้อหาที่ตรงกับคำค้นหา' : 'ไม่พบข่าวในหมวดนี้'}</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Newsletter 
      <Newsletter />*/}
    </main>
  );
}
