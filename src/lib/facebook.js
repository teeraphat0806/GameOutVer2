import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { rowToArticle } from '@/db/mappers';
import { isBucketConfigured, putObject } from '@/lib/storage';

// ดึงโพสต์จากเพจ Facebook ผ่าน Graph API แล้วบันทึกเป็นบทความ (รูปเก็บลง MinIO)

const SOURCE_TYPE = 'facebook';
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&h=600&fit=crop';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const EXT_BY_TYPE = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export function isFacebookConfigured() {
  return Boolean(process.env.FACEBOOK_PAGE_ID && process.env.FACEBOOK_PAGE_ACCESS_TOKEN);
}

function graphUrl(path, params = {}) {
  const version = process.env.FACEBOOK_GRAPH_VERSION || 'v23.0';
  // FACEBOOK_GRAPH_BASE ใช้สำหรับทดสอบกับเซิร์ฟเวอร์จำลองเท่านั้น
  const base = process.env.FACEBOOK_GRAPH_BASE || 'https://graph.facebook.com';
  const url = new URL(`${base}/${version}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('access_token', process.env.FACEBOOK_PAGE_ACCESS_TOKEN);
  return url;
}

async function graphFetch(url) {
  const res = await fetch(url, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const err = data.error || {};
    if (err.code === 190) throw new Error('Page Access Token หมดอายุหรือไม่ถูกต้อง กรุณาสร้าง token ใหม่');
    if (err.code === 10 || err.code === 200) throw new Error('token ไม่มีสิทธิ์อ่านโพสต์ของเพจ (ต้องมี pages_read_engagement)');
    throw new Error(`Facebook API: ${err.message || `HTTP ${res.status}`}`);
  }
  return data;
}

/** ดึงโพสต์ล่าสุดของเพจ (สูงสุด max โพสต์) */
async function fetchPagePosts(max) {
  const posts = [];
  let url = graphUrl(`${process.env.FACEBOOK_PAGE_ID}/posts`, {
    fields: 'id,message,created_time,permalink_url,full_picture',
    limit: String(Math.min(max, 100)),
  });
  while (url && posts.length < max) {
    const data = await graphFetch(url);
    posts.push(...(data.data || []));
    url = data.paging?.next || null;
  }
  return posts.slice(0, max);
}

function cleanLine(line) {
  return line
    .replace(/https?:\/\/\S+/g, '')
    .replace(/#[\p{L}\p{M}\p{N}_]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text;
}

/** แปลงโพสต์ Facebook -> object บทความ (ยังไม่รวมรูป) */
export function postToArticle(post) {
  const message = String(post.message || '').trim();
  const lines = message.split('\n').map(cleanLine).filter(Boolean);
  const createdAt = new Date(post.created_time || Date.now());
  const dateText = createdAt.toISOString().slice(0, 10);

  const title = truncate(lines[0] || `โพสต์จากเพจ GameOut ${dateText}`, 120);
  const excerpt = truncate((lines.length > 1 ? lines.slice(1) : lines).join(' '), 180);
  const hashtags = [...new Set((message.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((t) => t.slice(1)))];

  return {
    title,
    category: 'news',
    excerpt,
    // หน้าบทความแบ่งย่อหน้าด้วยบรรทัดว่าง จึงให้ทุกบรรทัดของโพสต์เป็นย่อหน้า
    content: message.replace(/\n+/g, '\n\n'),
    author: 'GameOut (Facebook)',
    date: dateText,
    readTime: `${Math.max(1, Math.ceil(message.length / 800))} นาที`,
    tags: [...hashtags.slice(0, 8), 'Facebook'],
    createdAt: createdAt.toISOString(),
  };
}

/** ดาวน์โหลดรูปของโพสต์มาเก็บใน MinIO (ลิงก์รูปของ Facebook หมดอายุ จึงต้องเก็บเอง) */
async function storePostImage(post) {
  if (!post.full_picture || !isBucketConfigured()) return null;
  try {
    const res = await fetch(post.full_picture);
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').split(';')[0];
    const ext = EXT_BY_TYPE[type];
    if (!ext) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) return null;
    const key = `facebook/${String(post.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    await putObject(key, buf, type);
    return `/api/images/${key}`;
  } catch (err) {
    console.error('ดาวน์โหลดรูปโพสต์ Facebook ไม่สำเร็จ:', post.id, err?.message);
    return null;
  }
}

/**
 * ดึงโพสต์ใหม่จากเพจมาเป็นบทความ — โพสต์ที่เคยดึงแล้วจะถูกข้าม (ไม่สร้างซ้ำ ไม่ทับที่ทีมงานแก้ไว้)
 * @returns {{ imported: object[], skipped: number, fetched: number }}
 */
export async function syncFacebookPosts({ max = 25, actor = 'facebook-sync' } = {}) {
  if (!isFacebookConfigured()) {
    throw new Error('ยังไม่ได้ตั้งค่า FACEBOOK_PAGE_ID และ FACEBOOK_PAGE_ACCESS_TOKEN');
  }

  const posts = (await fetchPagePosts(max)).filter((p) => p.message || p.full_picture);
  if (posts.length === 0) return { imported: [], skipped: 0, fetched: 0 };

  const db = getDb();
  const existing = await db
    .select({ sourceId: schema.articles.sourceId })
    .from(schema.articles)
    .where(
      and(
        eq(schema.articles.sourceType, SOURCE_TYPE),
        inArray(schema.articles.sourceId, posts.map((p) => String(p.id)))
      )
    );
  const seen = new Set(existing.map((r) => r.sourceId));
  const fresh = posts.filter((p) => !seen.has(String(p.id)));

  const imported = [];
  // เรียงจากเก่าไปใหม่ เพื่อให้ id ของโพสต์ใหม่กว่ามีค่ามากกว่า
  for (const post of fresh.reverse()) {
    const base = postToArticle(post);
    const image = (await storePostImage(post)) || FALLBACK_IMAGE;
    const id = Date.parse(base.createdAt) + Math.floor(Math.random() * 1000);

    const [row] = await db
      .insert(schema.articles)
      .values({
        id,
        title: base.title,
        category: base.category,
        excerpt: base.excerpt,
        content: base.content,
        imageUrl: image,
        author: base.author,
        publishedDate: base.date,
        readTime: base.readTime,
        tags: base.tags,
        views: 0,
        comments: 0,
        createdBy: 'facebook',
        createdAt: new Date(base.createdAt),
        sourceType: SOURCE_TYPE,
        sourceId: String(post.id),
        sourceUrl: post.permalink_url || null,
      })
      .onConflictDoNothing()
      .returning();
    if (!row) continue;

    imported.push(rowToArticle(row));
    await db.insert(schema.activityLogs).values({
      articleId: row.id,
      action: 'create',
      actor,
      articleTitle: row.title,
      summary: 'ดึงโพสต์จากเพจ Facebook',
      newText: base.content.slice(0, 1000),
      metadata: { source: SOURCE_TYPE, postId: String(post.id), permalink: post.permalink_url || null },
    });
  }

  return { imported, skipped: posts.length - imported.length, fetched: posts.length };
}
