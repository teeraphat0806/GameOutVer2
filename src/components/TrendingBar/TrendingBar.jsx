'use client';

import Link from 'next/link';
import { Flame } from 'lucide-react';
import { formatSearches, isExternalUrl } from '@/lib/trending';
import './TrendingBar.css';

function TrendingItem({ topic, rank, hidden }) {
  const content = (
    <>
      <span className="trending-bar__rank">#{rank}</span>
      <span className="trending-bar__name">{topic.name}</span>
      {topic.searches > 0 && <span className="trending-bar__count">{formatSearches(topic.searches)}</span>}
    </>
  );
  // ชุดที่สองมีไว้ให้วนต่อเนื่องเท่านั้น ซ่อนจาก screen reader และปุ่ม Tab
  const a11y = hidden ? { 'aria-hidden': true, tabIndex: -1 } : {};

  if (!topic.url) {
    return <span className="trending-bar__item trending-bar__item--static" {...a11y}>{content}</span>;
  }
  if (isExternalUrl(topic.url)) {
    return (
      <a href={topic.url} target="_blank" rel="noopener noreferrer" className="trending-bar__item" {...a11y}>
        {content}
      </a>
    );
  }
  return (
    <Link href={topic.url} className="trending-bar__item" {...a11y}>
      {content}
    </Link>
  );
}

// แถบ Trending หน้าแรก — รายการมาจากหน้าทีมงาน (แท็บ "แถบ Trending")
// preview: ใช้ในหน้าทีมงานเพื่อดูตัวอย่าง (ลิงก์ยังกดได้ แต่ไม่วิ่งถ้าผู้ใช้ตั้งค่าลดการเคลื่อนไหว)
export default function TrendingBar({ items = [], preview = false }) {
  if (!items.length) return null;
  // ความเร็วคงที่ไม่ว่าจะมีกี่รายการ (~5 วินาทีต่อรายการ)
  const duration = Math.max(20, items.length * 5);

  return (
    <div className={`trending-bar ${preview ? 'trending-bar--preview' : ''}`}>
      <div className="trending-bar__container">
        <div className="trending-bar__label">
          <Flame size={16} className="trending-bar__icon" />
          <span>Trending</span>
        </div>
        <div className="trending-bar__scroll">
          <div className="trending-bar__track" style={{ animationDuration: `${duration}s` }}>
            {[0, 1].map((copy) =>
              items.map((topic, index) => (
                <TrendingItem key={`${copy}-${topic.id ?? index}`} topic={topic} rank={index + 1} hidden={copy === 1} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
