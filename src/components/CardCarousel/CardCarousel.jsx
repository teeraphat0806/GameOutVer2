'use client';

import { Children, useRef, useState } from 'react';
import './CardCarousel.css';

// จอใหญ่แสดงการ์ดเป็นตาราง / มือถือ (≤768px) เป็น carousel ปัดซ้าย-ขวา พร้อมจุดบอกตำแหน่ง
export default function CardCarousel({ children, label = 'การ์ด' }) {
  const slides = Children.toArray(children);
  const trackRef = useRef(null);
  const [active, setActive] = useState(0);

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || !track.children.length) return;
    const first = track.children[0];
    const step = (track.children[1]?.offsetLeft ?? first.offsetLeft + first.offsetWidth) - first.offsetLeft;
    if (!step) return;
    const index = Math.round(track.scrollLeft / step);
    setActive(Math.max(0, Math.min(slides.length - 1, index)));
  };

  const goTo = (index) => {
    const track = trackRef.current;
    const slide = track?.children[index];
    if (slide) track.scrollTo({ left: slide.offsetLeft - track.children[0].offsetLeft, behavior: 'smooth' });
  };

  return (
    <div className="card-carousel">
      <div className="card-carousel__track" ref={trackRef} onScroll={handleScroll}>
        {slides.map((slide, index) => (
          <div key={slide.key ?? index} className="card-carousel__slide">
            {slide}
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <div className="card-carousel__dots">
          {slides.map((slide, index) => (
            <button
              key={slide.key ?? index}
              type="button"
              className={`card-carousel__dot ${index === active ? 'card-carousel__dot--active' : ''}`}
              onClick={() => goTo(index)}
              aria-label={`ไปที่${label}ที่ ${index + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
