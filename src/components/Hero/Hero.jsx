'use client';

import { useState, useEffect } from 'react';
import { Link } from '@/lib/router';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Play } from 'lucide-react';
import { formatReadTime } from '@/lib/readTime';
import { thaiRelativeDay } from '@/lib/thaiDay';
import { normalizeVideoUrl } from '@/lib/gameInfo';
import { useNews } from '@/context/NewsContext';
import { categories } from '@/data/mockData';
import './Hero.css';

const MAX_SLIDES = 5;
const categoryLabel = (id) => {
  const c = categories.find((cat) => cat.id === id);
  return c ? `${c.icon} ${c.name}` : id;
};

export default function Hero() {
  const { articles, featured } = useNews();
  // ข่าวเด่นที่ทีมงานเลือก (ใหม่สุดก่อน) ถ้ายังไม่มีเลย ใช้ข่าวล่าสุดแทน
  const featuredNews = (featured.length ? featured : articles).slice(0, MAX_SLIDES);
  const slideCount = featuredNews.length;
  const [slideIndex, setCurrentSlide] = useState(0);
  const currentSlide = slideCount ? slideIndex % slideCount : 0;
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % Math.max(1, slideCount));
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + slideCount) % Math.max(1, slideCount));

  useEffect(() => {
    if (!isAutoPlaying || slideCount < 2) return;
    const interval = setInterval(() => setCurrentSlide((prev) => (prev + 1) % slideCount), 5000);
    return () => clearInterval(interval);
  }, [isAutoPlaying, slideCount]);

  const article = featuredNews[currentSlide];
  if (!article) return null;
  const videoUrl = article.gameInfo?.videoEnabled
    ? normalizeVideoUrl(article.gameInfo.videoUrl)
    : '';

  return (
    <section className="hero">
      <div className="hero__slider">
        {featuredNews.map((item, index) => (
          <div
            key={item.id}
            className={`hero__slide ${index === currentSlide ? 'hero__slide--active' : ''}`}
          >
            <div className="hero__image-wrapper">
              <img src={item.image} alt={item.title} className="hero__image" />
              <div className="hero__overlay" />
            </div>
          </div>
        ))}

        {/* Content */}
        <div className="hero__content">
          <div className="hero__content-inner">
            <span className="hero__category">{categoryLabel(article.category)}</span>
            <h1 className="hero__title">{article.title}</h1>
            <p className="hero__excerpt">{article.excerpt}</p>
            <div className="hero__meta">
              <span className="hero__meta-item">
                <CalendarDays size={14} />
                {/* วันที่สัมพัทธ์ขึ้นกับเวลาเครื่องผู้อ่าน อาจต่างจากตอน render ฝั่งเซิร์ฟเวอร์ได้ */}
                <span suppressHydrationWarning>ลงข่าว {thaiRelativeDay(article.createdAt || article.date)}</span>
              </span>
              <span className="hero__meta-item">
                <Clock size={14} />
                อ่าน {formatReadTime(article.readTime)}
              </span>
            </div>
            <div className="hero__actions">
              <Link to={`/article/${article.id}`} state={{ from: '/' }} className="hero__btn hero__btn--primary">
                อ่านเพิ่มเติม
              </Link>
              {videoUrl && (
                <a
                  href={videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hero__btn hero__btn--secondary"
                  aria-label={`ดูวิดีโอ: ${article.title}`}
                >
                  <Play size={16} />
                  ดูวิดีโอ
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Navigation */}
        <div className="hero__nav">
          <button className="hero__nav-btn" onClick={prevSlide} aria-label="ก่อนหน้า">
            <ChevronLeft size={24} />
          </button>
          <button className="hero__nav-btn" onClick={nextSlide} aria-label="ถัดไป">
            <ChevronRight size={24} />
          </button>
        </div>

        {/* Dots */}
        <div className="hero__dots">
          {featuredNews.map((_, index) => (
            <button
              key={index}
              className={`hero__dot ${index === currentSlide ? 'hero__dot--active' : ''}`}
              onClick={() => {
                setCurrentSlide(index);
                setIsAutoPlaying(false);
              }}
              aria-label={`Slide ${index + 1}`}
            />
          ))}
        </div>

        {/* Progress Bar */}
        <div className="hero__progress">
          <div
            className="hero__progress-bar"
            key={currentSlide}
            style={{ animationDuration: isAutoPlaying ? '5s' : '0s' }}
          />
        </div>
      </div>
    </section>
  );
}
