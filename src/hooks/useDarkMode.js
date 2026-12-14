import { useState, useEffect, useRef } from 'react';

// Next.js render ฝั่งเซิร์ฟเวอร์ก่อน จึงอ่าน localStorage หลัง mount
// (คลาส .dark ถูกใส่ไว้ก่อนแล้วด้วยสคริปต์ใน app/layout.jsx เพื่อไม่ให้หน้าจอกระพริบ)
export function useDarkMode() {
  const [isDark, setIsDark] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('darkMode');
      if (saved) setIsDark(JSON.parse(saved));
    } catch {
      // ignore
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    localStorage.setItem('darkMode', JSON.stringify(isDark));
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  const toggle = () => setIsDark(prev => !prev);

  return [isDark, toggle];
}
