import { useState, useEffect } from 'react';

// Next.js render ฝั่งเซิร์ฟเวอร์ก่อน จึงอ่าน localStorage หลัง mount
// (คลาส .dark ถูกใส่ไว้ก่อนแล้วด้วยสคริปต์ใน app/layout.jsx เพื่อไม่ให้หน้าจอกระพริบ)
export function useDarkMode() {
  const [isDark, setIsDark] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('darkMode');
      if (saved !== null) setIsDark(saved === 'true');
    } catch (error) {
      console.error('ไม่สามารถอ่านค่าธีมที่บันทึกไว้ได้:', error);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('darkMode', JSON.stringify(isDark));
    } catch (error) {
      console.error('ไม่สามารถบันทึกค่าธีมได้:', error);
    }
  }, [isDark, loaded]);

  const toggle = () => setIsDark(prev => !prev);

  return [isDark, toggle];
}
