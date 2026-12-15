'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { latestNews as initialLatestNews, featuredNews as initialFeaturedNews } from '../data/mockData';
import {
  isDbConfigured,
  fetchArticles,
  syncFacebookPosts,
  seedInitialArticlesForStaff,
  upsertArticle,
  deleteArticleById,
  fetchActivityLogs,
  insertActivityLog,
  uploadImage,
  getCurrentStaffSession,
  subscribeAuthChanges,
} from '../services/apiDb';
import { htmlToText } from '@/lib/contentFormat';
import { formatReadTime } from '@/lib/readTime';

// ข้อความล้วนของเนื้อหา (ใช้เก็บใน log)
const plainContent = (article) =>
  article.contentFormat === 'html' ? htmlToText(article.content) : (article.content || '');

const NewsContext = createContext();

const getDefaultArticles = () =>
  initialLatestNews.map((item) => ({
    ...item,
    editHistory: item.editHistory || [],
    createdBy: item.createdBy || 'admin',
  }));

// initialArticles มาจาก Postgres ฝั่งเซิร์ฟเวอร์ (app/layout.jsx) เพื่อให้หน้าแรก render พร้อมข้อมูลจริง
// ถ้าฐานข้อมูลยังว่างหรือเชื่อมต่อไม่ได้ จะใช้ข้อมูลตัวอย่างจาก mockData เหมือนเดิม
export function NewsProvider({ children, initialArticles = null, initialDbError = null }) {
  const [articles, setArticles] = useState(() =>
    Array.isArray(initialArticles) && initialArticles.length > 0 ? initialArticles : getDefaultArticles()
  );
  const [activityLogs, setActivityLogs] = useState([]);
  const [featured] = useState(initialFeaturedNews);
  const [dbStatus, setDbStatus] = useState({
    configured: isDbConfigured,
    connected: Array.isArray(initialArticles),
    syncing: !Array.isArray(initialArticles),
    error: initialDbError,
  });

  // ซิงค์ข้อมูลเริ่มต้นจาก Postgres (Public อ่านได้อย่างเดียว; Staff ที่ล็อกอินแล้วจึงอ่าน Log ได้)
  useEffect(() => {
    if (!isDbConfigured) return;

    let cancelled = false;

    const loadStaffData = async () => {
      try {
        const seedSource = initialLatestNews.map((item) => ({
          ...item,
          editHistory: item.editHistory || [],
          createdBy: item.createdBy || 'admin',
        }));

        const [seeded, remoteLogs] = await Promise.all([
          seedInitialArticlesForStaff(seedSource),
          fetchActivityLogs(100),
        ]);

        if (cancelled) return;
        if (Array.isArray(seeded) && seeded.length > 0) {
          setArticles(seeded);
        }
        if (Array.isArray(remoteLogs)) {
          setActivityLogs(remoteLogs);
        }
      } catch (err) {
        console.error('Staff data sync error:', err);
      }
    };

    (async () => {
      try {
        const [remoteArticles, staffSession] = await Promise.all([
          fetchArticles(),
          getCurrentStaffSession(),
        ]);

        if (cancelled) return;
        if (Array.isArray(remoteArticles) && remoteArticles.length > 0) {
          setArticles(remoteArticles);
        }
        if (staffSession) {
          await loadStaffData();
        }
        setDbStatus({
          configured: true,
          connected: true,
          syncing: false,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        console.error('Database sync error:', err);
        setDbStatus({
          configured: true,
          connected: false,
          syncing: false,
          error: err?.message || 'เชื่อมต่อฐานข้อมูลไม่สำเร็จ (กำลังใช้ข้อมูลตัวอย่างชั่วคราว)',
        });
      }
    })();

    const unsubscribe = subscribeAuthChanges((staff) => {
      if (staff) {
        loadStaffData();
      } else {
        setActivityLogs([]);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const recordActivityLog = useCallback(async (logPayload) => {
    const localEntry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      article_id: logPayload.articleId || null,
      action: logPayload.action,
      actor: logPayload.actor || 'admin',
      article_title: logPayload.articleTitle || '',
      summary: logPayload.summary || '',
      previous_text: logPayload.previousText || null,
      new_text: logPayload.newText || null,
      metadata: logPayload.metadata || {},
      created_at: new Date().toISOString(),
    };

    setActivityLogs((prev) => [localEntry, ...prev].slice(0, 150));

    if (isDbConfigured) {
      try {
        const saved = await insertActivityLog(logPayload);
        if (saved?.id) {
          setActivityLogs((prev) =>
            prev.map((item) => (item.id === localEntry.id ? saved : item))
          );
        }
      } catch (err) {
        console.error('Failed to save activity log:', err);
      }
    }
  }, []);

  // อัปโหลดรูปภาพไปยัง Railway Storage Bucket 
  const uploadArticleImage = useCallback(
    async (compressedDataUrl, folder = 'covers', actor = 'admin', articleTitle = '') => {
      if (!isDbConfigured) {
        return compressedDataUrl;
      }

      const publicUrl = await uploadImage(compressedDataUrl, folder);
      if (publicUrl) {
        recordActivityLog({
          action: 'upload_image',
          actor,
          articleTitle: articleTitle || 'อัปโหลดรูปภาพใหม่',
          summary: `อัปโหลดภาพขึ้น Railway Storage Bucket (${folder})`,
          newText: publicUrl,
          metadata: { folder },
        });
        return publicUrl;
      }
      return compressedDataUrl;
    },
    [recordActivityLog]
  );

  // ฟังก์ชันสำหรับเพิ่มข่าวหรือรีวิวใหม่จากทีมงาน
  const addArticle = (newArticle) => {
    const now = new Date();
    const articleWithMeta = {
      ...newArticle,
      id: Date.now(),
      date: newArticle.date || now.toISOString().split('T')[0],
      createdAt: now.toISOString(),
      views: 1,
      comments: 0,
      author: newArticle.author || 'GamePulse Staff',
      readTime: formatReadTime(newArticle.readTime),
      createdBy: newArticle.createdBy || 'admin',
      editHistory: [],
    };

    setArticles((prev) => [articleWithMeta, ...prev]);

    const snapshotText = plainContent(articleWithMeta) || articleWithMeta.excerpt || '';
    if (isDbConfigured) {
      upsertArticle(articleWithMeta).catch((err) => {
        console.error('Failed to save article:', err);
      });
    }

    recordActivityLog({
      articleId: articleWithMeta.id,
      action: 'create',
      actor: articleWithMeta.createdBy,
      articleTitle: articleWithMeta.title,
      summary: `สร้างบทความใหม่หมวด ${articleWithMeta.category}`,
      newText: snapshotText.slice(0, 1000),
      metadata: { category: articleWithMeta.category },
    });

    return articleWithMeta;
  };

  // ฟังก์ชันแก้ไขบทความ พร้อมบันทึกประวัติการแก้ไข (Revision History) และ Audit Log
  const updateArticle = (id, updatedData, staffUsername = 'admin', editReason = '') => {
    const numId = parseInt(id, 10);
    const now = new Date();
    const thaiDateTime = now.toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const existingArticle = articles.find((art) => art.id === numId);
    if (!existingArticle) return null;

    const currentHistory = existingArticle.editHistory || [];
    const reasonText = editReason.trim() || 'อัปเดตเนื้อหาบทความ';
    const newRevision = {
      revisionNumber: currentHistory.length + 1,
      timestamp: now.toISOString(),
      displayDate: thaiDateTime,
      editedBy: staffUsername,
      reason: reasonText,
      previousTitle: existingArticle.title,
    };

    const updatedArticleResult = {
      ...existingArticle,
      ...updatedData,
      readTime: formatReadTime(updatedData.readTime ?? existingArticle.readTime),
      id: numId,
      lastEditedAt: now.toISOString(),
      lastEditedDisplay: thaiDateTime,
      lastEditedBy: staffUsername,
      editHistory: [newRevision, ...currentHistory],
    };

    setArticles((prevArticles) =>
      prevArticles.map((art) => (art.id === numId ? updatedArticleResult : art))
    );

    if (isDbConfigured) {
      upsertArticle(updatedArticleResult).catch((err) => {
        console.error('Failed to update article:', err);
      });
    }

    const oldText = plainContent(existingArticle) || existingArticle.excerpt || '';
    const newText = plainContent(updatedArticleResult) || updatedArticleResult.excerpt || '';

    recordActivityLog({
      articleId: numId,
      action: 'update',
      actor: staffUsername,
      articleTitle: updatedArticleResult.title,
      summary: reasonText,
      previousText: oldText.slice(0, 1000),
      newText: newText.slice(0, 1000),
      metadata: {
        revisionNumber: newRevision.revisionNumber,
        previousTitle: existingArticle.title,
      },
    });

    return updatedArticleResult;
  };

  // ฟังก์ชันลบบทความ
  const deleteArticle = (id, actor = 'admin') => {
    const numId = parseInt(id, 10);
    const target = articles.find((art) => art.id === numId);

    setArticles((prev) => prev.filter((art) => art.id !== numId));

    if (isDbConfigured) {
      deleteArticleById(numId).catch((err) => {
        console.error('Failed to delete article:', err);
      });
    }

    if (target) {
      recordActivityLog({
        articleId: numId,
        action: 'delete',
        actor,
        articleTitle: target.title,
        summary: 'ลบบทความออกจากระบบ',
        previousText: (target.content || target.excerpt || '').slice(0, 1000),
        metadata: { category: target.category },
      });
    }
  };

  // ค้นหาบทความตาม ID
  const getArticleById = (id) => {
    const numId = parseInt(id, 10);
    const foundFeatured = featured.find((item) => item.id === numId);
    if (foundFeatured) return foundFeatured;
    return articles.find((item) => item.id === numId);
  };

  // รีเซ็ตข้อมูลกลับเป็นค่าเริ่มต้น
  // ดึงโพสต์ใหม่จากเพจ Facebook แล้วโหลดรายการบทความ/ประวัติใหม่
  const importFacebookPosts = useCallback(async () => {
    const result = await syncFacebookPosts();
    if (result.imported?.length) {
      const [fresh, logs] = await Promise.all([fetchArticles(), fetchActivityLogs(100)]);
      if (Array.isArray(fresh)) setArticles(fresh);
      if (Array.isArray(logs)) setActivityLogs(logs);
    }
    return result;
  }, []);

  const resetToDefault = () => {
    setArticles(initialLatestNews);
      };

  return (
    <NewsContext.Provider
      value={{
        articles,
        featured,
        activityLogs,
        dbStatus,
        uploadArticleImage,
        addArticle,
        updateArticle,
        deleteArticle,
        getArticleById,
        resetToDefault,
        importFacebookPosts,
      }}
    >
      {children}
    </NewsContext.Provider>
  );
}

export function useNews() {
  const context = useContext(NewsContext);
  if (!context) {
    throw new Error('useNews must be used within a NewsProvider');
  }
  return context;
}
