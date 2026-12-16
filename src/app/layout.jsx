import { Suspense } from 'react';
import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { rowToArticle } from '@/db/mappers';
import { MOCK_ARTICLES } from '@/lib/mockArticles';
import ClientShell from './ClientShell';
import '@/styles/index.css';
import '@/styles/App.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'GAMEOUT | เว็บข่าวเกม รีวิว ข้อมูลอีสปอร์ตอ และ เราคือเพื่อนกัน',
  description: 'อัปเดตข่าวเกม รีวิวเกม ไกด์การเล่น และข่าวสารอีสปอร์ตทันใจ สไตล์ขาว-แดง โดดเด่นไม่ซ้ำใคร',
};

// ใส่คลาส .dark ก่อน React โหลด เพื่อไม่ให้หน้าจอกระพริบสีขาวในโหมดมืด
const darkModeScript = `try{if(JSON.parse(localStorage.getItem('darkMode')))document.documentElement.classList.add('dark')}catch(e){}`;

async function loadArticles() {
  if (process.env.USE_MOCK_DB === 'true') {
    return { articles: MOCK_ARTICLES, error: null };
  }
  try {
    const rows = await getDb().select().from(schema.articles).orderBy(desc(schema.articles.createdAt));
    return { articles: rows.map(rowToArticle), error: null };
  } catch (err) {
    console.error('โหลดบทความจาก Postgres ไม่สำเร็จ:', err?.message);
    return { articles: null, error: 'เชื่อมต่อฐานข้อมูลไม่สำเร็จ' };
  }
}

export default async function RootLayout({ children }) {
  const { articles, error } = await loadArticles();

  return (
    <html lang="th" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Kanit:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,300&family=Inter:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: darkModeScript }} />
      </head>
      <body>
        <div id="root">
          <ClientShell initialArticles={articles} initialDbError={error}>
            <Suspense>{children}</Suspense>
          </ClientShell>
        </div>
      </body>
    </html>
  );
}
