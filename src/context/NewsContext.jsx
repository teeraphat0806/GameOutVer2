'use client';

import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  isDbConfigured,
  fetchArticles,
  syncFacebookPosts,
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
const MAX_FEATURED = 5;
const MAX_WATCH = 8;

/**
 * จำกัดจำนวนบทความที่เปิดธง (featured หรือ watch) ไม่ให้เกิน max
 * หากเกินจะปลดรายการที่เก่าที่สุดออกอัตโนมัติ (ยกเว้น priorityId ที่เพิ่งเปิดใหม่)
 */
function enforceFlagLimit(list, isFlagged, unsetFlag, priorityId = null, max = MAX_FEATURED) {
  let kept = 0;
  const hasPriority = priorityId != null && list.some((a) => a.id === priorityId && isFlagged(a));
  const demoted = [];

  const nextArticles = list.map((art) => {
    if (!isFlagged(art)) return art;
    if (art.id === priorityId) return art;
    const limitForOthers = hasPriority ? max - 1 : max;
    if (kept < limitForOthers) {
      kept += 1;
      return art;
    }
    const updated = unsetFlag(art);
    demoted.push(updated);
    return updated;
  });

  return { nextArticles, demoted };
}

const isFeaturedArticle = (a) => Boolean(a.featured);
const unsetFeaturedArticle = (a) => ({ ...a, featured: false });
const isWatchArticle = (a) => Boolean(a.gameInfo?.watch);
const unsetWatchArticle = (a) => ({ ...a, gameInfo: { ...(a.gameInfo || {}), watch: false } });

function enforceFeaturedLimit(list, priorityId = null, max = MAX_FEATURED) {
  return enforceFlagLimit(list, isFeaturedArticle, unsetFeaturedArticle, priorityId, max);
}

function enforceWatchLimit(list, priorityId = null, max = MAX_WATCH) {
  return enforceFlagLimit(list, isWatchArticle, unsetWatchArticle, priorityId, max);
}

function applyArticleLimits(list, targetArticle) {
  let next = list;
  const demotedMap = new Map();

  if (targetArticle.featured) {
    const res = enforceFeaturedLimit(next, targetArticle.id);
    next = res.nextArticles;
    res.demoted.forEach((d) => demotedMap.set(d.id, d));
  }
  if (targetArticle.gameInfo?.watch) {
    const res = enforceWatchLimit(next, targetArticle.id);
    next = res.nextArticles;
    res.demoted.forEach((d) => demotedMap.set(d.id, d));
  }

  return { nextArticles: next, demoted: Array.from(demotedMap.values()) };
}

// initialArticles มาจาก Postgres ฝั่งเซิร์ฟเวอร์ (app/layout.jsx) เพื่อให้หน้าแรก render พร้อมข้อมูลจริง
// ถ้าเชื่อมต่อฐานข้อมูลไม่ได้ จะแสดงเป็นรายการว่าง (ไม่มีข่าวตัวอย่างแล้ว)
export function NewsProvider({ children, initialArticles = null, initialDbError = null }) {
  const [articles, setArticles] = useState(() => (Array.isArray(initialArticles) ? initialArticles : []));
  const [activityLogs, setActivityLogs] = useState([]);
  // ข่าวเด่น (สไลด์หน้าแรก) = บทความที่ทีมงานติ๊ก "ข่าวเด่น" เรียงใหม่สุดก่อน
  const featured = useMemo(() => articles.filter((a) => a.featured), [articles]);
  // เกมที่น่าจับตามอง (การ์ดหน้าแรก) = บทความที่ทีมงานติ๊ก "เกมที่น่าจับตามอง" เรียงใหม่สุดก่อน
  const watchGames = useMemo(() => articles.filter((a) => a.gameInfo?.watch), [articles]);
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
        const remoteLogs = await fetchActivityLogs(100);

        if (cancelled) return;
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
        if (Array.isArray(remoteArticles)) {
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
          error: err?.message || 'เชื่อมต่อฐานข้อมูลไม่สำเร็จ',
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

    setArticles((prev) => {
      const combined = [articleWithMeta, ...prev];
      const { nextArticles, demoted } = applyArticleLimits(combined, articleWithMeta);
      if (isDbConfigured && demoted.length) {
        demoted.forEach((d) => {
          upsertArticle(d).catch((err) => console.error('Failed to demote old article flag:', err));
        });
      }
      return nextArticles;
    });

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

    setArticles((prevArticles) => {
      const mapped = prevArticles.map((art) => (art.id === numId ? updatedArticleResult : art));
      const { nextArticles, demoted } = applyArticleLimits(mapped, updatedArticleResult);
      if (isDbConfigured && demoted.length) {
        demoted.forEach((d) => {
          upsertArticle(d).catch((err) => console.error('Failed to demote old article flag:', err));
        });
      }
      return nextArticles;
    });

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

  // เปิด/ปิดสถานะข่าวเด่นของบทความรายชิ้น (ไม่บันทึก revision history เพื่อความรวดเร็ว)
  const setArticleFeatured = (id, nextFeatured) => {
    const numId = parseInt(id, 10);
    const target = articles.find((art) => art.id === numId);
    if (!target || Boolean(target.featured) === Boolean(nextFeatured)) return;

    const updatedTarget = { ...target, featured: Boolean(nextFeatured) };
    setArticles((prev) => {
      const mapped = prev.map((art) => (art.id === numId ? updatedTarget : art));
      if (!updatedTarget.featured) return mapped;
      const { nextArticles, demoted } = enforceFeaturedLimit(mapped, numId);
      if (isDbConfigured && demoted.length) {
        demoted.forEach((d) => {
          upsertArticle(d).catch((err) => console.error('Failed to demote old featured:', err));
        });
      }
      return nextArticles;
    });

    if (isDbConfigured) {
      upsertArticle(updatedTarget).catch((err) => {
        console.error('Failed to toggle featured:', err);
      });
    }
  };

  // ล้างสถานะข่าวเด่นทั้งหมด (ใช้เมื่อต้องการจัดชุดข่าวเด่นใหม่ทั้งหมด)
  const clearAllFeatured = () => {
    const targets = articles.filter((art) => art.featured);
    if (!targets.length) return;

    setArticles((prev) => prev.map((art) => (art.featured ? { ...art, featured: false } : art)));
    if (isDbConfigured) {
      targets.forEach((art) => {
        upsertArticle({ ...art, featured: false }).catch((err) => {
          console.error('Failed to clear featured:', err);
        });
      });
    }
  };

  // เปิด/ปิดสถานะ "เกมที่น่าจับตามอง" ของบทความรายชิ้น
  const setArticleWatch = (id, nextWatch) => {
    const numId = parseInt(id, 10);
    const target = articles.find((art) => art.id === numId);
    if (!target || Boolean(target.gameInfo?.watch) === Boolean(nextWatch)) return;

    const updatedTarget = {
      ...target,
      gameInfo: { ...(target.gameInfo || {}), watch: Boolean(nextWatch) },
    };
    setArticles((prev) => {
      const mapped = prev.map((art) => (art.id === numId ? updatedTarget : art));
      if (!updatedTarget.gameInfo.watch) return mapped;
      const { nextArticles, demoted } = enforceWatchLimit(mapped, numId);
      if (isDbConfigured && demoted.length) {
        demoted.forEach((d) => {
          upsertArticle(d).catch((err) => console.error('Failed to demote old watch game:', err));
        });
      }
      return nextArticles;
    });

    if (isDbConfigured) {
      upsertArticle(updatedTarget).catch((err) => {
        console.error('Failed to toggle watch game:', err);
      });
    }
  };

  // ล้างสถานะ "เกมที่น่าจับตามอง" ทั้งหมด
  const clearAllWatch = () => {
    const targets = articles.filter((art) => art.gameInfo?.watch);
    if (!targets.length) return;

    setArticles((prev) =>
      prev.map((art) => (art.gameInfo?.watch ? unsetWatchArticle(art) : art))
    );
    if (isDbConfigured) {
      targets.forEach((art) => {
        upsertArticle(unsetWatchArticle(art)).catch((err) => {
          console.error('Failed to clear watch games:', err);
        });
      });
    }
  };

  // ค้นหาบทความตาม ID
  const getArticleById = (id) => {
    const numId = parseInt(id, 10);
    return articles.find((item) => item.id === numId);
  };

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

  return (
    <NewsContext.Provider
      value={{
        articles,
        featured,
        watchGames,
        activityLogs,
        dbStatus,
        uploadArticleImage,
        addArticle,
        updateArticle,
        deleteArticle,
        setArticleFeatured,
        clearAllFeatured,
        setArticleWatch,
        clearAllWatch,
        getArticleById,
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
