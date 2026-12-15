import {
  bigint,
  boolean,
  date,
  primaryKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ตารางบทความ — โครงสร้างเดียวกับ supabase/schema.sql ของโปรเจคต้นแบบ
export const articles = pgTable(
  'articles',
  {
    id: bigint('id', { mode: 'number' }).primaryKey(),
    title: text('title').notNull(),
    category: text('category').notNull().default('news'),
    excerpt: text('excerpt').notNull().default(''),
    content: text('content').notNull().default(''),
    // 'text' = ข้อความธรรมดาแบ่งย่อหน้าด้วยบรรทัดว่าง, 'html' = จากตัวเขียน rich text
    contentFormat: text('content_format').notNull().default('text'),
    guideSections: jsonb('guide_sections').notNull().default([]),
    imageUrl: text('image_url').notNull().default(''),
    author: text('author').notNull().default('GamePulse Staff'),
    publishedDate: text('published_date').notNull().default(''),
    readTime: text('read_time').notNull().default('5 นาที'),
    tags: text('tags').array().notNull().default([]),
    views: integer('views').notNull().default(0),
    comments: integer('comments').notNull().default(0),
    score: numeric('score', { precision: 3, scale: 1, mode: 'number' }),
    verdict: text('verdict'),
    pros: text('pros').array().notNull().default([]),
    cons: text('cons').array().notNull().default([]),
    createdBy: text('created_by').notNull().default('admin'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastEditedAt: timestamp('last_edited_at', { withTimezone: true }),
    lastEditedDisplay: text('last_edited_display'),
    lastEditedBy: text('last_edited_by'),
    editHistory: jsonb('edit_history').notNull().default([]),
    // ข่าวเด่น: แสดงในสไลด์ใหญ่หน้าแรก
    featured: boolean('featured').notNull().default(false),
    // ข้อมูลเกม (หมวดเกมเร็วๆ นี้): { name, developer, releaseDate, platforms[], hype }
    gameInfo: jsonb('game_info').notNull().default({}),
    // แหล่งที่มาของบทความที่ดึงจากภายนอก (เช่น โพสต์เพจ Facebook) — null = ทีมงานเขียนเอง
    sourceType: text('source_type'),
    sourceId: text('source_id'),
    sourceUrl: text('source_url'),
  },
  (t) => [
    index('idx_articles_created_at').on(t.createdAt.desc()),
    index('idx_articles_category').on(t.category),
    uniqueIndex('articles_source_unique').on(t.sourceType, t.sourceId),
  ]
);

// ตาราง Log ประวัติการทำงาน (Audit / Activity Logs)
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    articleId: bigint('article_id', { mode: 'number' }),
    action: text('action', { enum: ['create', 'update', 'delete', 'upload_image'] }).notNull(),
    actor: text('actor').notNull().default('admin'),
    articleTitle: text('article_title').notNull().default(''),
    summary: text('summary').notNull().default(''),
    previousText: text('previous_text'),
    newText: text('new_text'),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_activity_logs_created_at').on(t.createdAt.desc()),
    index('idx_activity_logs_article_id').on(t.articleId),
  ]
);

// บัญชีทีมงาน (แทน Supabase Auth + app_metadata.role)
export const users = pgTable(
  'users',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role', { enum: ['admin', 'editor', 'staff'] }).notNull().default('staff'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email)]
);

// ยอดเข้าชมรายวันแยกตามหน้า (วันตามเวลาไทย)
export const pageViews = pgTable(
  'page_views',
  {
    day: date('day').notNull(),
    path: text('path').notNull(),
    views: integer('views').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.path] }), index('idx_page_views_day').on(t.day)]
);

// ผู้เข้าชมไม่ซ้ำรายวัน: visitor_id เป็นรหัสสุ่มในคุกกี้ ไม่เก็บ IP หรือข้อมูลส่วนตัว
export const dailyVisitors = pgTable(
  'daily_visitors',
  {
    day: date('day').notNull(),
    visitorId: text('visitor_id').notNull(),
    firstPath: text('first_path').notNull().default('/'),
    pages: integer('pages').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.day, t.visitorId] })]
);

// ยอดเข้าชมที่นำเข้าจากไฟล์ CSV (เช่น ข้อมูลย้อนหลังจากระบบเดิม) แยกจากยอดที่เว็บนับเอง
// นำเข้าไฟล์เดิมซ้ำจะเขียนทับวัน/หน้าเดิม ไม่บวกซ้ำ
export const statsImports = pgTable(
  'stats_imports',
  {
    day: date('day').notNull(),
    path: text('path').notNull().default('/'),
    views: integer('views').notNull().default(0),
    visitors: integer('visitors').notNull().default(0),
    importedAt: timestamp('imported_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.day, t.path] })]
);

// แถบ Trending หน้าแรก: ลำดับ position = อันดับที่แสดง (ทีมงานลากจัดเรียงได้)
export const trendingTopics = pgTable(
  'trending_topics',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    name: text('name').notNull(),
    searches: integer('searches').notNull().default(0),
    url: text('url').notNull().default(''),
    position: integer('position').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_trending_topics_position').on(t.position)]
);
