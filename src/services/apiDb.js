'use client';

/**
 * ฝั่ง client สำหรับคุยกับ API ของ Next.js (Postgres บน Railway ผ่าน Drizzle)
 * ใช้แทน services/supabaseDb.js เดิม — ชื่อและรูปแบบค่าที่คืนเหมือนเดิม
 */
import { signIn, signOut } from 'next-auth/react';

export const isDbConfigured = true;

const ROLE_LABELS = {
  admin: 'บรรณาธิการบริหาร (Admin)',
  editor: 'ผู้เขียนข่าวและรีวิว (Editor)',
  staff: 'ทีมงาน (Staff)',
};

function toStaff(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || '',
    username: user.email ? user.email.split('@')[0] : 'staff',
    roleKey: user.role,
    role: ROLE_LABELS[user.role] || 'ทีมงาน (Staff)',
  };
}

async function request(url, options = {}) {
  const res = await fetch(url, { cache: 'no-store', ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `คำขอล้มเหลว (${res.status})`);
  return data;
}

const postJson = (url, body) =>
  request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// ---------- Auth ----------
const authListeners = new Set();
const emitAuth = (staff) => authListeners.forEach((fn) => fn(staff));

export async function getCurrentStaffSession() {
  try {
    const { staff } = await request('/api/staff/me');
    return toStaff(staff);
  } catch {
    return null;
  }
}

export async function signInStaff(email, password) {
  const result = await signIn('credentials', {
    email: email.trim(),
    password,
    redirect: false,
  });
  if (!result || result.error) {
    throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือบัญชีนี้ไม่มีสิทธิ์ทีมงาน');
  }
  const staff = await getCurrentStaffSession();
  if (!staff) throw new Error('บัญชีนี้ไม่มีสิทธิ์ทีมงาน');
  emitAuth(staff);
  return staff;
}

export async function signOutStaff() {
  await signOut({ redirect: false });
  emitAuth(null);
}

export function subscribeAuthChanges(onStaffChange) {
  authListeners.add(onStaffChange);
  return () => authListeners.delete(onStaffChange);
}

// ---------- Articles ----------
export async function fetchArticles() {
  const { articles } = await request('/api/articles');
  return articles;
}

export async function seedInitialArticlesForStaff(seedArticles = []) {
  if (seedArticles.length === 0) return [];
  const { articles } = await postJson('/api/articles/seed', { articles: seedArticles });
  return articles;
}

export async function upsertArticle(article) {
  const { article: saved } = await postJson('/api/articles', { article });
  return saved || article;
}

export async function deleteArticleById(id) {
  await request(`/api/articles/${Number(id)}`, { method: 'DELETE' });
}

// ---------- Activity logs ----------
export async function fetchActivityLogs(limit = 100) {
  const { logs } = await request(`/api/activity-logs?limit=${limit}`);
  return logs;
}

export async function insertActivityLog(payload) {
  const { log } = await postJson('/api/activity-logs', payload);
  return log;
}

// ---------- Images (Railway Storage Bucket) ----------
export async function uploadImage(fileOrDataUrl, folder = 'covers') {
  let blob;
  if (typeof fileOrDataUrl === 'string' && fileOrDataUrl.startsWith('data:')) {
    blob = await (await fetch(fileOrDataUrl)).blob();
  } else if (fileOrDataUrl instanceof Blob) {
    blob = fileOrDataUrl;
  } else {
    throw new Error('รูปแบบไฟล์รูปภาพไม่ถูกต้อง');
  }

  const form = new FormData();
  form.append('file', blob, `upload.${(blob.type.split('/')[1] || 'webp').replace('jpeg', 'jpg')}`);
  form.append('folder', folder);
  const { url } = await request('/api/upload', { method: 'POST', body: form });
  return url;
}

// ---------- Facebook ----------
export async function syncFacebookPosts() {
  return postJson('/api/facebook/sync', {});
}
