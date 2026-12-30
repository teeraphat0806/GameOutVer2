'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useLocation } from '@/lib/router';
import { motion } from 'framer-motion';
import './NewsFeed.css';

const categoryLabels = {
  news: 'ข่าว',
  articles: 'บทความ',
  reviews: 'รีวิว',
  guides: 'ไกด์',
  esports: 'อีสปอร์ต',
  videos: 'วิดีโอ',
  upcoming: 'เกมเร็วๆ นี้',
};

const DAY = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 6;

// เลขหน้าที่จะแสดง เช่น 1 … 4 5 6 … 10
function pageItems(page, total) {
  const items = [];
  for (let p = 1; p <= total; p += 1) {
    if (p === 1 || p === total || Math.abs(p - page) <= 1) items.push(p);
    else if (items[items.length - 1] !== 'gap') items.push('gap');
  }
  return items;
}

// ภายใน 24 ชม. แสดงแบบ "x นาทีที่แล้ว" เกินกว่านั้นแสดงวันที่และเวลา
function formatPublished(article) {
  const created = article.createdAt ? new Date(article.createdAt) : null;
  const date = created && !Number.isNaN(created.getTime())
    ? created
    : (article.date ? new Date(`${article.date}T00:00:00`) : null);
  if (!date || Number.isNaN(date.getTime())) return '';

  const diff = Date.now() - date.getTime();
  if (diff >= 0 && diff < DAY) {
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'เมื่อสักครู่';
    if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
    return `${Math.floor(minutes / 60)} ชั่วโมงที่แล้ว`;
  }

  return date.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// จอคอม: รายการข่าวแบบแถว (รูปซ้าย หัวข้อขวา) (มือถือใช้แบบเดียวกันแต่ย่อขนาด) · แบ่งหน้าละ PAGE_SIZE ข่าว
export default function NewsFeed({ articles }) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(articles.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const pageArticles = articles.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const changePage = (next) => {
    setPage(next);
    document.getElementById('news-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <div className="news-list">
        {pageArticles.map((article, index) => {
          const href = `/article/${article.id}`;
          const tags = (article.tags || [])
            .filter((tag) => typeof tag === 'string' && tag.trim())
            .map((tag) => tag.replace(/^#+/, ''))
            .slice(0, 2);

          return (
            <motion.article
              key={article.id}
              className="news-row"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.05 }}
            >
              <Link to={href} state={{ from: returnTo }} className="news-row__thumb" aria-label={article.title}>
                <img src={article.image} alt={article.title} loading="lazy" />
                {article.score ? <span className="news-row__score">{article.score}</span> : null}
              </Link>

              <div className="news-row__body">
                <Link to={href} state={{ from: returnTo }}>
                  <h3 className="news-row__title">{article.title}</h3>
                </Link>

                <div className="news-row__meta">
                  {article.author && <span>โดย {article.author}</span>}
                  <Link to={`/${article.category || 'news'}`} className="news-row__label">
                    {categoryLabels[article.category] || article.category}
                  </Link>
                  {tags.map((tag) => (
                    <Link key={tag} to={`/tag/${encodeURIComponent(tag)}`} className="news-row__label">
                      {tag}
                    </Link>
                  ))}
                  <time className="news-row__date" dateTime={article.createdAt} suppressHydrationWarning>
                    {formatPublished(article)}
                  </time>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <nav className="news-pagination" aria-label="เลือกหน้า">
          <button
            type="button"
            className="news-pagination__btn"
            onClick={() => changePage(current - 1)}
            disabled={current === 1}
            aria-label="หน้าก่อนหน้า"
          >
            <ChevronLeft size={16} />
          </button>
          {pageItems(current, totalPages).map((item, i) => (item === 'gap' ? (
            <span key={`gap-${i}`} className="news-pagination__gap">…</span>
          ) : (
            <button
              key={item}
              type="button"
              className={`news-pagination__btn ${item === current ? 'news-pagination__btn--active' : ''}`}
              onClick={() => changePage(item)}
              aria-current={item === current ? 'page' : undefined}
            >
              {item}
            </button>
          )))}
          <button
            type="button"
            className="news-pagination__btn"
            onClick={() => changePage(current + 1)}
            disabled={current === totalPages}
            aria-label="หน้าถัดไป"
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </>
  );
}
