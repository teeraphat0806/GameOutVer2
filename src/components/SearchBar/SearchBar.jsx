'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { Search, X, TrendingUp } from 'lucide-react';
import { Link, useNavigate } from '@/lib/router';
import { useNews } from '../../context/NewsContext';
import './SearchBar.css';

const MAX_SUGGESTED_TAGS = 8;

function getSuggestedTags(articles) {
  const tagStats = new Map();
  for (const article of articles) {
    for (const rawTag of Array.isArray(article.tags) ? article.tags : []) {
      if (typeof rawTag !== 'string') continue;
      const name = rawTag.trim().replace(/^#+/, '');
      if (!name) continue;

      const key = name.toLocaleLowerCase();
      const current = tagStats.get(key) || { name, count: 0, views: 0 };
      current.count += 1;
      current.views += Number(article.views) || 0;
      tagStats.set(key, current);
    }
  }

  const popularTags = [...tagStats.values()]
    .sort((a, b) => b.views - a.views || b.count - a.count || a.name.localeCompare(b.name))
    .map((tag) => tag.name);
  return popularTags.slice(0, MAX_SUGGESTED_TAGS);
}

export default function SearchBar({ onClose }) {
  const navigate = useNavigate();
  const { articles } = useNews();
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const suggestedTags = useMemo(() => getSuggestedTags(articles), [articles]);

  useEffect(() => {
    inputRef.current?.focus();
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const searchTerm = query.trim().replace(/\s+/g, ' ');
    if (!searchTerm) return;

    navigate(`/?q=${encodeURIComponent(searchTerm)}`);
    onClose?.();
  };

  return (
    <div className="search-bar">
      <div className="search-bar__container">
        <form className="search-bar__input-wrapper" onSubmit={handleSubmit} role="search">
          <Search size={20} className="search-bar__icon" />
          <input
            ref={inputRef}
            type="search"
            className="search-bar__input"
            placeholder="ค้นหาข่าว, รีวิว, ไกด์..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="ค้นหาเนื้อหาในเว็บไซต์"
          />
          {query && (
            <button type="button" className="search-bar__clear" onClick={() => setQuery('')} aria-label="ล้างคำค้นหา">
              <X size={18} />
            </button>
          )}
          <button type="submit" className="search-bar__submit" aria-label="ค้นหา">
            ค้นหา
          </button>
        </form>

        <div className="search-bar__trending">
          <div className="search-bar__trending-header">
            <TrendingUp size={16} />
            <span>แท็กแนะนำ</span>
          </div>
          <div className="search-bar__trending-tags">
            {suggestedTags.map((tag) => (
              <Link
                key={tag}
                to={`/tag/${encodeURIComponent(tag.replace(/^#+/, ''))}`}
                className="search-bar__tag"
                onClick={onClose}
              >
                #{tag.replace(/^#+/, '')}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
