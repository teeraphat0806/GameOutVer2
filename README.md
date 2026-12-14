# 🎮 GAMEOUT — Next.js + Postgres (Railway)

เวอร์ชันใหม่ของเว็บข่าวเกม GAMEOUT ย้ายจาก React + Vite + Supabase มาเป็น **Next.js (App Router) + Postgres บน Railway**
Component และ CSS ทั้งหมดยกมาจากโปรเจคต้นแบบ (`D:\GameOut\GAMEOUT`) **โดยไม่เปลี่ยน style**

## Tech Stack

| ส่วน | เดิม | ใหม่ |
| --- | --- | --- |
| Framework | React 19 + Vite | **Next.js 16** (App Router) |
| Routing | React Router v7 | App Router (`src/app/**/page.jsx`) |
| Database | Supabase Postgres | **Postgres บน Railway** |
| ORM | supabase-js | **Drizzle ORM** + drizzle-kit (migration) |
| Auth ทีมงาน | Supabase Auth (`app_metadata.role`) | **Auth.js v5** (Credentials + ตาราง `users`) |
| เก็บรูป | Supabase Storage | **Railway Storage Bucket** (S3-compatible) |
| Steam API proxy | Vite proxy | Next.js `rewrites` |

## โครงสร้าง

```text
src/
├── app/                    # Route ของ Next.js (แต่ละไฟล์แค่ render หน้าเดิม)
│   ├── layout.jsx          # HTML shell, ฟอนต์, ดึงบทความจาก Postgres ตอน SSR
│   ├── ClientShell.jsx     # = App.jsx เดิม (Navbar, Footer, NewsProvider, คีย์ลัด Ctrl+Shift+A)
│   ├── api/                # Backend: articles, activity-logs, upload, images, auth
│   └── ...                 # /, /article/[id], /tag/[tag], /[category], /add-news ฯลฯ
├── components/             # ยกมาจากโปรเจคเดิม (style เดิม)
├── views/                  # = src/pages เดิม (เปลี่ยนชื่อเพราะ Next จองชื่อ pages/)
├── context/NewsContext.jsx # เปลี่ยนจาก Supabase เป็นเรียก API ของเรา
├── services/apiDb.js       # ฝั่ง client คุยกับ API (แทน supabaseDb.js)
├── lib/router.jsx          # ตัวแปลง react-router-dom -> Next (Link, useNavigate, useParams ...)
├── lib/storage.js          # Railway Bucket (S3 SDK)
├── db/schema.js            # Drizzle schema: articles, activity_logs, users
└── auth.js                 # Auth.js config
drizzle/                    # ไฟล์ migration SQL
scripts/                    # seed.mjs, create-staff.mjs
```

> สิ่งที่แก้ใน component เดิม มีแค่: เปลี่ยน `import ... from 'react-router-dom'` เป็น `'@/lib/router'`,
> ใส่ `'use client'` บนสุด และใน `Addnews.jsx` เปลี่ยนฟังก์ชัน login/ข้อความสถานะจาก Supabase เป็นระบบใหม่

## รันในเครื่อง

```bash
npm install
cp .env.example .env        # ใส่ DATABASE_URL (ใช้ DATABASE_PUBLIC_URL ของ Railway) และ AUTH_SECRET
npx auth secret             # สร้าง AUTH_SECRET ให้อัตโนมัติ
npm run db:migrate          # สร้างตาราง
npm run db:seed             # (ไม่บังคับ) ใส่บทความตัวอย่างจาก mockData
npm run staff:create -- you@example.com "รหัสผ่านยาวๆ" admin
npm run dev                 # http://localhost:3000
```

หน้าทีมงานยังเข้าได้เหมือนเดิม: `/add-news`, `/staff`, `/admin` หรือกด `Ctrl + Shift + A`

## Deploy ขึ้น Railway

1. Push โปรเจคนี้ขึ้น GitHub
2. ใน Railway: **New Project → Deploy from GitHub repo** เลือก repo นี้
3. เพิ่ม **Database → PostgreSQL** ในโปรเจคเดียวกัน
4. เพิ่ม **Bucket** (Storage) ในโปรเจคเดียวกัน
5. ที่ service ของเว็บ → **Variables** ใส่:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (อ้างอิงตัวแปรของ service Postgres)
   - `AUTH_SECRET` = ค่าจาก `npx auth secret`
   - `AUTH_TRUST_HOST` = `true`
   - ตัวแปรของ Bucket: `BUCKET`, `ENDPOINT`, `REGION`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`
     (อ้างอิงจาก service Bucket ด้วย `${{Bucket.XXX}}` — หรือใช้ชื่อ `BUCKET_NAME`, `BUCKET_ENDPOINT` ฯลฯ ตาม `.env.example` ก็ได้)
6. Deploy — `railway.json` ตั้งไว้ให้รัน `npm run db:migrate` ก่อน start ทุกครั้ง (preDeployCommand)
7. สร้างบัญชีทีมงานครั้งแรก (รันจากเครื่องตัวเองโดยชี้ไปที่ `DATABASE_PUBLIC_URL` หรือใช้ `railway run`):
   ```bash
   railway run npm run staff:create -- you@example.com "รหัสผ่านยาวๆ" admin
   ```
8. **Settings → Networking → Generate Domain** เพื่อเปิดเว็บ

## ดึงโพสต์จากเพจ Facebook มาเป็นบทความ

ในหน้าทีมงาน (`/add-news`) กดปุ่ม **"ดึงโพสต์จาก Facebook"** ระบบจะดึงโพสต์ล่าสุด 25 โพสต์ผ่าน Graph API แล้ว:

- สร้างเป็นบทความหมวด **ข่าว** — บรรทัดแรกของโพสต์เป็นหัวข้อ, ข้อความทั้งหมดเป็นเนื้อหา, แฮชแท็กเป็น tags
- ดาวน์โหลดรูปของโพสต์มาเก็บใน MinIO (`facebook/`) เพราะลิงก์รูปของ Facebook หมดอายุ
- **ข้ามโพสต์ที่เคยดึงแล้ว** (ไม่สร้างซ้ำ และไม่ทับบทความที่ทีมงานแก้ไขหมวด/หัวข้อไปแล้ว)
- โพสต์ที่ไม่มีทั้งข้อความและรูป (เช่น แชร์อย่างเดียว) จะถูกข้าม

### ขอ Page Access Token (ทำครั้งเดียว)

1. เข้า <https://developers.facebook.com/apps> → **Create app** → เลือกแบบ **Other** → **Business** (ไม่ต้องส่งรีวิว เพราะใช้กับเพจของตัวเอง)
2. เปิด <https://developers.facebook.com/tools/explorer>
   - **Meta App** เลือกแอปที่สร้าง
   - **User or Page** เลือก **Get Page Access Token** แล้วติ๊กเพจ GameOut
   - **Permissions** เพิ่ม `pages_show_list` และ `pages_read_engagement` → **Generate Access Token**
3. token จากข้อ 2 อยู่ได้ ~1 ชั่วโมง ทำให้เป็นแบบไม่หมดอายุ:
   - เปิด <https://developers.facebook.com/tools/debug/accesstoken> วาง token → **Extend Access Token** (ได้ user token อายุ ~60 วัน)
   - กลับไป Graph API Explorer ใส่ user token ตัวใหม่ แล้วเรียก `me/accounts` → ค่า `access_token` ของเพจ GameOut คือ **Page Access Token แบบไม่หมดอายุ**
4. ใส่ใน `.env` และใน Variables ของเว็บบน Railway:
   ```
   FACEBOOK_PAGE_ID=61596543661312
   FACEBOOK_PAGE_ACCESS_TOKEN=<token จากข้อ 3>
   ```

> token นี้มีสิทธิ์ต่อเพจ — อย่าใส่ในโค้ดหรือส่งให้คนอื่น ถ้าเปลี่ยนรหัสผ่าน Facebook หรือถอดสิทธิ์แอป token จะใช้ไม่ได้ ต้องทำข้อ 2–3 ใหม่

### ดึงอัตโนมัติ (ไม่บังคับ)

สร้าง service ใหม่บน Railway จาก repo เดียวกัน → Settings → **Cron Schedule** เช่น `0 * * * *` (ทุกชั่วโมง), Start Command `npm run fb:sync`
และตั้ง Variables ทั้งที่ service นี้และ service เว็บ: `CRON_SECRET` (ค่าเดียวกัน) และ `SITE_URL` (โดเมนของเว็บ)

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run db:generate` | สร้างไฟล์ migration หลังแก้ `src/db/schema.js` |
| `npm run db:migrate` | รัน migration ที่ยังไม่ได้รัน |
| `npm run db:studio` | เปิด Drizzle Studio ดู/แก้ข้อมูลในฐานข้อมูล |
| `npm run staff:create -- <email> <password> [admin\|editor\|staff]` | สร้างหรือเปลี่ยนรหัสบัญชีทีมงาน |

## หมายเหตุ

- รูปที่อัปโหลดเก็บใน Bucket แบบ private และเสิร์ฟผ่าน `/api/images/<folder>/<file>` (cache 1 ปี)
- `actor` ใน activity log ถูกกำหนดจาก session ฝั่งเซิร์ฟเวอร์ ไม่เชื่อค่าที่ client ส่งมา
- ถ้าตาราง `articles` ว่าง เว็บจะแสดงข้อมูลตัวอย่างจาก `mockData.js` และจะ seed ให้อัตโนมัติเมื่อทีมงานล็อกอินครั้งแรก (เหมือนพฤติกรรมเดิม)
