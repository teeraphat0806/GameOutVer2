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

const FAVICON =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23E10000'><path d='M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4-3c-.83 0-1.5-.67-1.5-1.5S18.67 9 19.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'/></svg>";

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
        <link rel="icon" type="image/svg+xml" href={FAVICON} />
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
