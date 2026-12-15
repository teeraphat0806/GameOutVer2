import { sanitizeArticleHtml } from '../lib/sanitizeHtml.js';
import { normalizeGameInfo } from '../lib/gameInfo.js';

// แปลงระหว่างแถวในฐานข้อมูล <-> object บทความที่ฝั่ง frontend ใช้ (รูปแบบเดียวกับของเดิม)

export function rowToArticle(row) {
  return {
    id: Number(row.id),
    title: row.title || '',
    category: row.category || 'news',
    excerpt: row.excerpt || '',
    content: row.content || '',
    contentFormat: row.contentFormat === 'html' ? 'html' : 'text',
    guideSections: Array.isArray(row.guideSections) ? row.guideSections : [],
    image: row.imageUrl || '',
    author: row.author || 'GamePulse Staff',
    date: row.publishedDate || (row.createdAt ? new Date(row.createdAt).toISOString().slice(0, 10) : ''),
    readTime: row.readTime || '5 นาที',
    tags: Array.isArray(row.tags) ? row.tags : [],
    views: Number(row.views || 0),
    comments: Number(row.comments || 0),
    ...(row.score !== null && row.score !== undefined ? { score: Number(row.score) } : {}),
    ...(row.verdict ? { verdict: row.verdict } : {}),
    ...(Array.isArray(row.pros) && row.pros.length ? { pros: row.pros } : {}),
    ...(Array.isArray(row.cons) && row.cons.length ? { cons: row.cons } : {}),
    createdBy: row.createdBy || 'admin',
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    lastEditedAt: row.lastEditedAt ? new Date(row.lastEditedAt).toISOString() : null,
    lastEditedDisplay: row.lastEditedDisplay || null,
    lastEditedBy: row.lastEditedBy || null,
    editHistory: Array.isArray(row.editHistory) ? row.editHistory : [],
    featured: Boolean(row.featured),
    gameInfo: normalizeGameInfo(row.gameInfo),
    ...(row.sourceUrl ? { sourceType: row.sourceType, sourceUrl: row.sourceUrl } : {}),
  };
}

const toDate = (v) => (v ? new Date(v) : null);
const toArr = (v) => (Array.isArray(v) ? v.map(String) : []);

export function articleToRow(article) {
  const id = Number(article.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('id บทความไม่ถูกต้อง');
  if (!String(article.title || '').trim()) throw new Error('กรุณาระบุชื่อบทความ');

  return {
    id,
    title: String(article.title),
    category: String(article.category || 'news'),
    excerpt: String(article.excerpt || ''),
    contentFormat: article.contentFormat === 'html' ? 'html' : 'text',
    content: article.contentFormat === 'html'
      ? sanitizeArticleHtml(String(article.content || ''))
      : String(article.content || ''),
    guideSections: Array.isArray(article.guideSections) ? article.guideSections : [],
    imageUrl: String(article.image || ''),
    author: String(article.author || 'GamePulse Staff'),
    publishedDate: String(article.date || new Date().toISOString().slice(0, 10)),
    readTime: String(article.readTime || '5 นาที'),
    tags: toArr(article.tags),
    views: Number(article.views || 0),
    comments: Number(article.comments || 0),
    score: article.score !== undefined && article.score !== null && article.score !== '' ? Number(article.score) : null,
    verdict: article.verdict || null,
    pros: toArr(article.pros),
    cons: toArr(article.cons),
    createdBy: String(article.createdBy || 'admin'),
    createdAt: toDate(article.createdAt) || new Date(),
    lastEditedAt: toDate(article.lastEditedAt),
    lastEditedDisplay: article.lastEditedDisplay || null,
    lastEditedBy: article.lastEditedBy || null,
    editHistory: Array.isArray(article.editHistory) ? article.editHistory : [],
    featured: Boolean(article.featured),
    gameInfo: article.category === 'upcoming' ? normalizeGameInfo(article.gameInfo) : {},
  };
}

// รูปแบบ log ที่ frontend เดิมใช้ (snake_case ตามตาราง Supabase)
export function rowToLog(row) {
  return {
    id: Number(row.id),
    article_id: row.articleId === null || row.articleId === undefined ? null : Number(row.articleId),
    action: row.action,
    actor: row.actor,
    article_title: row.articleTitle,
    summary: row.summary,
    previous_text: row.previousText,
    new_text: row.newText,
    metadata: row.metadata || {},
    created_at: new Date(row.createdAt).toISOString(),
  };
}
