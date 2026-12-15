'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar/Navbar';
import Footer from '@/components/Footer/Footer';
import { NewsProvider } from '@/context/NewsContext';
import { useDarkMode } from '@/hooks/useDarkMode';

// ช่วยเลื่อนหน้าจอขึ้นบนสุดเมื่อเปลี่ยน Route
function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

// นับยอดเข้าชมทุกครั้งที่เปิดหน้าใหม่ (รวมการเปลี่ยนหน้าภายในเว็บ)
function PageViewTracker() {
  const pathname = usePathname();
  const lastTracked = useRef('');

  useEffect(() => {
    // กันนับซ้ำจาก effect ที่รันสองรอบตอน dev (Strict Mode)
    if (!pathname || lastTracked.current === pathname) return;
    lastTracked.current = pathname;
    fetch('/api/track', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}

// ทางลัดคีย์บอร์ดเฉพาะทีมงาน: กด Ctrl + Shift + A เพื่อเปิดหน้าเพิ่มข่าว/รีวิว
function StaffKeyboardShortcut() {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        router.push('/add-news');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);

  return null;
}

// เทียบเท่า App.jsx เดิม (ส่วน Layout) — หน้าแต่ละหน้ามาจาก app/**/page.jsx
export default function ClientShell({ children, initialArticles, initialDbError }) {
  const [isDark, toggleDark] = useDarkMode();

  return (
    <NewsProvider initialArticles={initialArticles} initialDbError={initialDbError}>
      <ScrollToTop />
      <PageViewTracker />
      <StaffKeyboardShortcut />
      <div className="app-wrapper">
        <Navbar isDark={isDark} toggleDark={toggleDark} />
        <div className="main-content">{children}</div>
        <Footer />
      </div>
    </NewsProvider>
  );
}
