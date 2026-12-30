'use client';

import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from '@/lib/router';
import RichEditor from '../RichEditor/RichEditor';
import SiteStats from '../SiteStats/SiteStats';
import TrendingEditor from '../TrendingEditor/TrendingEditor';
import { textToHtml, htmlToText, isHtmlEmpty } from '@/lib/contentFormat';
import { hypeColor, normalizeGameInfo, normalizeVideoUrl } from '@/lib/gameInfo';
import {
  Lock,
  User,
  KeyRound,
  FileText,
  Star,
  Image,
  Tag,
  Clock,
  Check,
  Plus,
  Trash2,
  Eye,
  CheckCircle,
  Sparkles,
  PenLine,
  ArrowRight,
  ShieldCheck,
  LogOut,
  Layers,
  Award,
  History,
  Calendar,
  Search,
  Edit3,
  ExternalLink,
  RotateCcw,
  X,
  AlertCircle,
  FileCheck2,
  Filter,
  Database,
  RefreshCw,
  BarChart3,
  Flame,
  Gamepad2,
  Video,
} from 'lucide-react';
import { useNews } from '../../context/NewsContext';
import {
  signInStaff,
  signOutStaff,
  getCurrentStaffSession,
  subscribeAuthChanges,
} from '../../services/apiDb';
import ReviewScore from '../ReviewScore/ReviewScore';
import { parseSocialPost } from '../../lib/parseSocialPost';
import './Addnews.css';

// รูปภาพเกมตัวอย่างที่เตรียมไว้ให้ทีมงานเลือกใช้แบบรวดเร็ว
const PRESET_IMAGES = [
  { name: 'GTA VI', url: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&h=600&fit=crop' },
  { name: 'Fantasy RPG', url: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=1200&h=600&fit=crop' },
  { name: 'PlayStation', url: 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=1200&h=600&fit=crop' },
  { name: 'Dark Souls', url: 'https://images.unsplash.com/photo-1552820728-8b83bb6b2b28?w=1200&h=600&fit=crop' },
  { name: 'Cyberpunk', url: 'https://images.unsplash.com/photo-1563207153-f403bf289096?w=1200&h=600&fit=crop' },
  { name: 'Nintendo', url: 'https://images.unsplash.com/photo-1578303512597-81e6cc155b3e?w=1200&h=600&fit=crop' },
];

const compressImageFile = (file) => new Promise((resolve, reject) => {
  if (!file.type.startsWith('image/')) {
    reject(new Error('กรุณาเลือกไฟล์รูปภาพ'));
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    reject(new Error('ไฟล์รูปภาพต้องมีขนาดไม่เกิน 10 MB'));
    return;
  }

  const objectUrl = URL.createObjectURL(file);
  const uploadedImage = new window.Image();
  const releaseObjectUrl = () => URL.revokeObjectURL(objectUrl);

  uploadedImage.onload = () => {
    try {
      const maxDimension = 1200;
      const scale = Math.min(1, maxDimension / Math.max(uploadedImage.width, uploadedImage.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(uploadedImage.width * scale);
      canvas.height = Math.round(uploadedImage.height * scale);
      const context = canvas.getContext('2d');

      if (!context) {
        throw new Error('ไม่สามารถประมวลผลรูปภาพได้ กรุณาลองเลือกไฟล์อื่น');
      }

      context.drawImage(uploadedImage, 0, 0, canvas.width, canvas.height);
      const imageData = canvas.toDataURL('image/webp', 0.82);
      if (imageData.length > 3 * 1024 * 1024) {
        throw new Error('รูปภาพมีขนาดใหญ่เกินไปหลังประมวลผล กรุณาเลือกไฟล์อื่น');
      }

      resolve(imageData);
    } catch (error) {
      reject(error);
    } finally {
      releaseObjectUrl();
    }
  };

  uploadedImage.onerror = () => {
    releaseObjectUrl();
    reject(new Error('เปิดไฟล์รูปภาพนี้ไม่ได้ กรุณาเลือกไฟล์อื่น'));
  };

  uploadedImage.src = objectUrl;
});

const parseTagsInput = (value) => value
  .split(',')
  .map((tag) => tag.trim().replace(/^#+/, ''))
  .filter(Boolean)
  .slice(0, 3);

const formatTagsInput = (tags) => {
  const tagList = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : [];
  return tagList
    .map((tag) => String(tag).trim().replace(/^#+/, ''))
    .filter(Boolean)
    .slice(0, 3)
    .map((tag) => `#${tag}`)
    .join(', ');
};

const EMPTY_GAME_INFO = {
  watch: false,
  videoEnabled: false,
  videoUrl: '',
  name: '',
  developer: '',
  releaseDate: '',
  platforms: '',
  hype: 80,
};

const AUTHOR_OPTIONS_STORAGE_KEY = 'gameout-author-options';

const sortAuthorOptions = (names) =>
  [...new Set(names.map((name) => typeof name === 'string' ? name.trim() : '').filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'th'));

export default function Addnews() {
  const navigate = useNavigate();
  const {
    articles,
    activityLogs,
    dbStatus,
    uploadArticleImage,
    importFacebookPosts,
    addArticle,
    updateArticle,
    deleteArticle,
    setArticleFeatured,
    clearAllFeatured,
    setArticleWatch,
    clearAllWatch,
    featured,
    watchGames,
  } = useNews();
  const featuredCount = featured.length;
  const watchCount = watchGames.length;
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // สถานะการเข้าสู่ระบบของทีมงาน (ตรวจสอบผ่าน Auth.js Session — ไม่เก็บรหัสผ่านในเบราว์เซอร์)
  const [currentStaff, setCurrentStaff] = useState(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // State สำหรับฟอร์มล็อกอิน
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // แท็บหลัก: 'news' (เพิ่มข่าวสาร), 'reviews' (รีวิวเกม), 'history' (ประวัติและแก้ไข)
  const [activeTab, setActiveTab] = useState('news');

  // สถานะกำลังอยู่ในโหมดแก้ไขบทความเดิมหรือไม่
  const [editingArticleId, setEditingArticleId] = useState(null);
  const [editReason, setEditReason] = useState('');

  // ฟิลด์ข้อมูลของบทความ
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('news');
  const [excerpt, setExcerpt] = useState('');
  const [image, setImage] = useState(PRESET_IMAGES[0].url);
  const [author, setAuthor] = useState('GamePulse Staff');
  const [authorOptions, setAuthorOptions] = useState([]);
  const [isLoadingAuthorOptions, setIsLoadingAuthorOptions] = useState(true);
  const [isAuthorOptionsReady, setIsAuthorOptionsReady] = useState(false);
  const [authorOptionsError, setAuthorOptionsError] = useState('');
  const [newAuthorName, setNewAuthorName] = useState('');
  const [editingAuthor, setEditingAuthor] = useState('');
  const [editingAuthorName, setEditingAuthorName] = useState('');
  const authorSelectOptions = author && !authorOptions.includes(author)
    ? [author, ...authorOptions]
    : authorOptions;
  // ข่าวเด่น: แสดงในสไลด์ใหญ่หน้าแรก
  const [isFeatured, setIsFeatured] = useState(false);
  // ข้อมูลเกม (เฉพาะหมวดเกมเร็วๆ นี้) → การ์ด "เกมที่น่าจับตามอง" หน้าแรก
  const [gameInfo, setGameInfo] = useState(EMPTY_GAME_INFO);
  const setGameField = (field) => (e) => setGameInfo((g) => ({ ...g, [field]: e.target.value }));

  useEffect(() => {
    let cancelled = false;
    getCurrentStaffSession()
      .then((staff) => {
        if (!cancelled) {
          setCurrentStaff(staff);
          if (staff) setAuthor(`ทีมงาน: ${staff.username}`);
          setIsAuthChecking(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsAuthChecking(false);
      });

    const unsubscribe = subscribeAuthChanges((staff) => {
      if (cancelled) return;
      setCurrentStaff(staff);
      if (staff) setAuthor(`ทีมงาน: ${staff.username}`);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (dbStatus.syncing || isAuthorOptionsReady) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      let names = [];
      try {
        const savedNames = window.localStorage.getItem(AUTHOR_OPTIONS_STORAGE_KEY);
        if (savedNames !== null) {
          const parsedNames = JSON.parse(savedNames);
          if (!Array.isArray(parsedNames)) throw new Error('ข้อมูลรายชื่อไม่ถูกต้อง');
          names = sortAuthorOptions(parsedNames);
        } else {
          const existingNames = articles.map((article) => article.author);
          names = sortAuthorOptions(['GamePulse Staff', ...existingNames]);
          window.localStorage.setItem(AUTHOR_OPTIONS_STORAGE_KEY, JSON.stringify(names));
        }
        setAuthorOptions(names);
      } catch {
        names = sortAuthorOptions(['GamePulse Staff', ...articles.map((article) => article.author)]);
        setAuthorOptions(names);
        setAuthorOptionsError('ไม่สามารถอ่านหรือบันทึกรายชื่อในเบราว์เซอร์นี้ได้');
      }
      setIsLoadingAuthorOptions(false);
      setIsAuthorOptionsReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [articles, dbStatus.syncing, isAuthorOptionsReady]);

  const [readTime, setReadTime] = useState('5');
  const [tagsInput, setTagsInput] = useState('');
  const [content, setContent] = useState('');
  // โหมดเขียนข่าว: 'facebook' = วางโพสต์/ข้อความธรรมดา, 'editor' = ตัวเขียนแบบ Medium
  const [writeMode, setWriteMode] = useState('facebook');
  const [editorKey, setEditorKey] = useState(0);
  const isEditorMode = writeMode === 'editor';

  const switchWriteMode = (nextMode) => {
    if (nextMode === writeMode) return;
    if (nextMode === 'editor') {
      // ยกข้อความเดิม (รวมส่วนของไกด์) ไปเป็นย่อหน้าในตัวเขียน
      const plain = category === 'guides'
        ? guideSections.map((section) => section.content).filter(Boolean).join('\n\n')
        : content;
      setContent(textToHtml(plain));
    } else {
      if (!isHtmlEmpty(content) && !window.confirm('เปลี่ยนเป็นโหมดข้อความธรรมดา รูปในเนื้อหาและการจัดรูปแบบจะหายไป ต้องการเปลี่ยนไหม?')) {
        return;
      }
      const plain = htmlToText(content);
      setContent(plain);
      if (category === 'guides') setGuideSections([{ content: plain, image: '' }]);
    }
    setEditorKey((k) => k + 1);
    setWriteMode(nextMode);
  };
  const [guideSections, setGuideSections] = useState([{ content: '', image: '' }]);

  // ฟิลด์เฉพาะหมวดรีวิวเกม
  const [score, setScore] = useState(8.5);
  const [verdict, setVerdict] = useState('');
  const [pros, setPros] = useState(['กราฟิกอลังการระดับ Next-Gen', 'เกมเพลย์ลื่นไหล น่าติดตาม']);
  const [cons, setCons] = useState(['เนื้อเรื่องช่วงต้นดำเนินเรื่องช้า']);
  const [newPro, setNewPro] = useState('');
  const [newCon, setNewCon] = useState('');

  // สถานะแสดงพรีวิว หรือแสดงความสำเร็จ
  const [showPreview, setShowPreview] = useState(false);
  const [successInfo, setSuccessInfo] = useState(null);

  // สถานะเปิดดูประวัติการแก้ไขของบทความ (Modal)
  const [viewingHistoryArticle, setViewingHistoryArticle] = useState(null);

  // -------------------------------------------------------------
  // Filter States สำหรับหน้าประวัติ (History Tab)
  // -------------------------------------------------------------
  const [historySearch, setHistorySearch] = useState('');
  const [historyCategory, setHistoryCategory] = useState('all');
  const [historyDate, setHistoryDate] = useState(''); // เลือกวันจากปฏิทิน เช่น 2026-11-14
  const [historyMonth, setHistoryMonth] = useState('all'); // เลือกเดือน เช่น 2026-11

  // คัดกรองบทความของนักเขียนคนนั้น
  const authorArticles = useMemo(() => {
    if (!currentStaff) return [];

    return articles.filter((art) => {
      // ผู้ดูแลระบบและบรรณาธิการเห็น/แก้ได้ทุกบทความ ทีมงานทั่วไปเห็นเฉพาะของตัวเอง
      const canSeeAll = currentStaff.roleKey === 'admin' || currentStaff.roleKey === 'editor';
      const isOwner =
        canSeeAll ||
        art.createdBy === currentStaff.username ||
        (art.author && art.author.toLowerCase().includes(currentStaff.username.toLowerCase()));

      if (!isOwner) return false;

      // กรองตามคำค้นหา
      if (historySearch.trim()) {
        const query = historySearch.toLowerCase();
        const matchTitle = art.title.toLowerCase().includes(query);
        const matchExcerpt = (art.excerpt || '').toLowerCase().includes(query);
        if (!matchTitle && !matchExcerpt) return false;
      }

      // กรองตามหมวดหมู่ (ข่าว หรือ รีวิว)
      if (historyCategory === 'news' && art.category === 'reviews') return false;
      if (historyCategory === 'reviews' && art.category !== 'reviews') return false;

      // กรองตามวันที่ระบุจากปฏิทิน
      if (historyDate && art.date !== historyDate) {
        return false;
      }

      // กรองตามเดือน เช่น 2026-11
      if (historyMonth !== 'all') {
        const artMonth = (art.date || '').substring(0, 7);
        if (artMonth !== historyMonth) return false;
      }

      return true;
    });
  }, [articles, currentStaff, historySearch, historyCategory, historyDate, historyMonth]);

  // รวบรวมเดือนทั้งหมดที่มีบทความ สำหรับ Dropdown กรองเดือน
  const availableMonths = useMemo(() => {
    const monthsSet = new Set();
    articles.forEach((art) => {
      if (art.date) {
        const m = art.date.substring(0, 7);
        if (m) monthsSet.add(m);
      }
    });
    return Array.from(monthsSet).sort().reverse();
  }, [articles]);

  // การล็อกอินผ่าน Auth.js (บัญชีทีมงานในตาราง users ของ Postgres)
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const staffData = await signInStaff(loginEmail, loginPassword);
      setCurrentStaff(staffData);
      setAuthor(`ทีมงาน: ${staffData.username}`);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err?.message || 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // วางข้อความโพสต์ Facebook แล้วกรอกฟอร์มให้อัตโนมัติ
  const [socialPostText, setSocialPostText] = useState('');
  const [socialSourceUrl, setSocialSourceUrl] = useState('');
  const handleFillFromSocialPost = () => {
    const parsed = parseSocialPost(socialPostText, { maxTags: 3, sourceUrl: socialSourceUrl });
    if (!parsed.title) {
      alert('ไม่พบข้อความในโพสต์');
      return;
    }
    setTitle(parsed.title);
    setExcerpt(parsed.excerpt);
    if (category === 'guides') {
      setGuideSections([{ content: parsed.content, image: '' }]);
    } else {
      setContent(parsed.content);
    }
    setTagsInput(parsed.tags.map((t) => `#${t}`).join(', '));
    setReadTime(String(parsed.readTime));
    setSocialPostText('');
    setSocialSourceUrl('');
    document.getElementById('addnews-cover-upload')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // ดึงโพสต์ใหม่จากเพจ Facebook มาเป็นบทความ
  const [isSyncingFacebook, setIsSyncingFacebook] = useState(false);
  const handleFacebookSync = async () => {
    setIsSyncingFacebook(true);
    try {
      const result = await importFacebookPosts();
      const count = result.imported?.length || 0;
      alert(
        count > 0
          ? `ดึงโพสต์ใหม่จาก Facebook ${count} รายการแล้ว (ข้ามโพสต์ที่เคยดึง ${result.skipped} รายการ)`
          : 'ไม่มีโพสต์ใหม่บนเพจ Facebook'
      );
    } catch (err) {
      alert(err?.message || 'ดึงโพสต์จาก Facebook ไม่สำเร็จ');
    } finally {
      setIsSyncingFacebook(false);
    }
  };

  // การออกจากระบบ
  const handleLogout = async () => {
    await signOutStaff();
    setCurrentStaff(null);
  };

  // จัดการเพิ่มข้อดี/ข้อเสีย
  const handleAddPro = () => {
    if (newPro.trim()) {
      setPros([...pros, newPro.trim()]);
      setNewPro('');
    }
  };

  const handleRemovePro = (index) => {
    setPros(pros.filter((_, i) => i !== index));
  };

  const handleAddCon = () => {
    if (newCon.trim()) {
      setCons([...cons, newCon.trim()]);
      setNewCon('');
    }
  };

  const handleRemoveCon = (index) => {
    setCons(cons.filter((_, i) => i !== index));
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';

    try {
      setIsUploadingImage(true);
      const compressed = await compressImageFile(file);
      const finalUrl = await uploadArticleImage(
        compressed,
        'covers',
        currentStaff?.username || 'admin',
        title
      );
      setImage(finalUrl);
    } catch (error) {
      alert(error.message || 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const updateGuideSection = (index, field, value) => {
    setGuideSections((sections) =>
      sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, [field]: value } : section
      )
    );
  };

  const handleGuideImageUpload = async (event, index) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';

    try {
      setIsUploadingImage(true);
      const compressed = await compressImageFile(file);
      const finalUrl = await uploadArticleImage(
        compressed,
        'guides',
        currentStaff?.username || 'admin',
        title
      );
      updateGuideSection(index, 'image', finalUrl);
    } catch (error) {
      alert(error.message || 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setIsUploadingImage(false);
    }
  };

  // เริ่มต้นแก้ไขบทความ (ดึงข้อมูลเข้าสู่ฟอร์ม)
  const handleStartEdit = (art) => {
    setEditingArticleId(art.id);
    setTitle(art.title || '');
    setCategory(art.category || 'news');
    setExcerpt(art.excerpt || '');
    setImage(art.image || PRESET_IMAGES[0].url);
    setAuthor(art.author || `ทีมงาน: ${currentStaff.username}`);
    setReadTime(art.readTime ? String(art.readTime).replace(/[^0-9]/g, '') : '5');
    setTagsInput(formatTagsInput(art.tags));
    setIsFeatured(Boolean(art.featured));
    setGameInfo({
      ...EMPTY_GAME_INFO,
      ...(art.gameInfo || {}),
      videoEnabled: art.gameInfo?.videoEnabled === true || Boolean(art.gameInfo?.videoUrl),
      platforms: (art.gameInfo?.platforms || []).join(', '),
      hype: art.gameInfo?.hype ?? EMPTY_GAME_INFO.hype,
    });
    setContent(art.content || '');
    setWriteMode(art.contentFormat === 'html' ? 'editor' : 'facebook');
    setEditorKey((k) => k + 1);
    setGuideSections(
      art.guideSections?.length
        ? art.guideSections
        : [{ content: art.content || '', image: '' }]
    );
    setEditReason('');

    // ฟิลด์รีวิว
    if (art.category === 'reviews') {
      setActiveTab('reviews');
      setScore(art.score || 8.5);
      setVerdict(art.verdict || '');
      setPros(art.pros || ['เกมเพลย์ลื่นไหล ยอดเยี่ยม']);
      setCons(art.cons || ['มีปัญหาเฟรมเรตตกเล็กน้อย']);
    } else {
      setActiveTab('news');
    }

    // เลื่อนหน้าจอขึ้นด้านบน
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ยกเลิกโหมดแก้ไข
  const handleCancelEdit = () => {
    setEditingArticleId(null);
    setEditReason('');
    handleResetForm();
  };

  const saveAuthorOptions = (names) => {
    try {
      window.localStorage.setItem(AUTHOR_OPTIONS_STORAGE_KEY, JSON.stringify(names));
      setAuthorOptions(names);
      setAuthorOptionsError('');
      return true;
    } catch {
      setAuthorOptionsError('บันทึกรายชื่อในเบราว์เซอร์นี้ไม่สำเร็จ');
      return false;
    }
  };

  const handleAddAuthor = () => {
    const name = newAuthorName.trim();
    if (!name) {
      setAuthorOptionsError('กรุณากรอกชื่อผู้เขียน');
      return;
    }
    if (name.length > 80) {
      setAuthorOptionsError('ชื่อผู้เขียนต้องไม่เกิน 80 ตัวอักษร');
      return;
    }
    if (authorOptions.some((existingName) => existingName.toLowerCase() === name.toLowerCase())) {
      setAuthorOptionsError('มีชื่อผู้เขียนนี้อยู่แล้ว');
      return;
    }

    const names = sortAuthorOptions([...authorOptions, name]);
    if (!saveAuthorOptions(names)) return;
    setAuthor(name);
    setNewAuthorName('');
  };

  const handleRenameAuthor = (currentName) => {
    const name = editingAuthorName.trim();
    if (!name) {
      setAuthorOptionsError('กรุณากรอกชื่อผู้เขียน');
      return;
    }
    if (name.length > 80) {
      setAuthorOptionsError('ชื่อผู้เขียนต้องไม่เกิน 80 ตัวอักษร');
      return;
    }
    if (authorOptions.some((existingName) =>
      existingName !== currentName && existingName.toLowerCase() === name.toLowerCase()
    )) {
      setAuthorOptionsError('มีชื่อผู้เขียนนี้อยู่แล้ว');
      return;
    }

    const names = sortAuthorOptions(authorOptions.map((existingName) =>
      existingName === currentName ? name : existingName
    ));
    if (!saveAuthorOptions(names)) return;
    setAuthor((selectedName) => selectedName === currentName ? name : selectedName);
    setEditingAuthor('');
    setEditingAuthorName('');
  };

  const handleDeleteAuthor = (name) => {
    if (!window.confirm(`ยืนยันลบชื่อผู้เขียน "${name}" จากรายการตัวเลือกหรือไม่? ชื่อในบทความเก่าจะไม่เปลี่ยนแปลง`)) {
      return;
    }

    const names = authorOptions.filter((existingName) => existingName !== name);
    if (!saveAuthorOptions(names)) return;
    setAuthor((selectedName) => selectedName === name ? (names[0] || 'GamePulse Staff') : selectedName);
    if (editingAuthor === name) {
      setEditingAuthor('');
      setEditingAuthorName('');
    }
  };

  // ยืนยันการลบบทความ
  const handleDeleteArticle = (id, artTitle) => {
    if (window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบบทความ "${artTitle}" นี้ออกจากระบบ?`)) {
      deleteArticle(id, currentStaff?.username || 'admin');
      alert('ลบบทความเรียบร้อยแล้ว');
    }
  };

  // บันทึกและเผยแพร่ข่าว/รีวิว (ทั้งแบบสร้างใหม่ และแบบแก้ไข)
  const handleSubmit = (e) => {
    e.preventDefault();

    const isGuide = !isEditorMode && activeTab === 'news' && category === 'guides';
    const completedGuideSections = guideSections
      .map((section) => ({ content: section.content.trim(), image: section.image }))
      .filter((section) => section.content || section.image);
    const hasContent = isGuide
      ? completedGuideSections.length > 0
      : isEditorMode
        ? !isHtmlEmpty(content)
        : Boolean(content.trim());

    if (!title.trim() || !excerpt.trim() || !hasContent) {
      alert(
        isGuide
          ? 'กรุณากรอกหัวข้อ คำโปรย และเพิ่มเนื้อหาหรือภาพประกอบในไกด์อย่างน้อย 1 ส่วน'
          : 'กรุณากรอกหัวข้อ คำโปรย และเนื้อหาฉบับเต็มให้ครบถ้วน'
      );
      return;
    }

    const videoUrl = normalizeVideoUrl(gameInfo.videoUrl);
    if (gameInfo.videoEnabled && !videoUrl) {
      alert('กรุณากรอกลิงก์วิดีโอที่ถูกต้อง โดยใช้ URL ที่ขึ้นต้นด้วย http:// หรือ https://');
      return;
    }

    const tags = parseTagsInput(tagsInput);

    const articleData = {
      title: title.trim(),
      category: activeTab === 'reviews' ? 'reviews' : category,
      excerpt: excerpt.trim(),
      image: image.trim() || PRESET_IMAGES[0].url,
      author: author.trim() || 'GamePulse Staff',
      readTime,
      tags,
      content: isGuide ? '' : content.trim(),
      contentFormat: isEditorMode ? 'html' : 'text',
      guideSections: isGuide ? completedGuideSections : [],
      createdBy: currentStaff?.username || 'admin',
      featured: isFeatured,
      gameInfo: normalizeGameInfo({ ...gameInfo, videoUrl }),
    };

    if (activeTab === 'reviews') {
      articleData.score = parseFloat(score);
      articleData.verdict = verdict.trim();
      articleData.pros = pros;
      articleData.cons = cons;
    }

    if (editingArticleId) {
      // โหมดแก้ไขบทความเดิม
      const updated = updateArticle(
        editingArticleId,
        articleData,
        currentStaff.username,
        editReason.trim() || 'อัปเดตข้อมูลบทความ'
      );
      setSuccessInfo({
        id: editingArticleId,
        isEdit: true,
        title: updated ? updated.title : title,
      });
      setEditingArticleId(null);
      setEditReason('');
    } else {
      // โหมดสร้างบทความใหม่
      const created = addArticle(articleData);
      setSuccessInfo({
        id: created.id,
        isEdit: false,
        title: created.title,
      });
    }
  };

  // ล้างฟอร์มเพื่อเริ่มใหม่
  const handleResetForm = () => {
    setTitle('');
    setExcerpt('');
    setContent('');
    setEditorKey((k) => k + 1);
    setGuideSections([{ content: '', image: '' }]);
    setTagsInput('');
    setIsFeatured(false);
    setGameInfo(EMPTY_GAME_INFO);
    setVerdict('');
    setEditReason('');
    setSuccessInfo(null);
    setShowPreview(false);
  };

  // -------------------------------------------------------------
  // ส่วนที่ 1: หน้าต่าง Login ของทีมงาน (Staff Login Guard)
  // -------------------------------------------------------------
  if (isAuthChecking) {
    return (
      <div className="addnews-login">
        <div className="addnews-login__card">
          <div className="addnews-login__badge">
            <ShieldCheck size={16} />
            <span>กำลังตรวจสอบสิทธิ์ทีมงาน...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!currentStaff) {
    return (
      <div className="addnews-login">
        <div className="addnews-login__card">
          <div className="addnews-login__badge">
            <Lock size={16} />
            <span>GamePulse Staff Only</span>
          </div>

          <h1 className="addnews-login__title">เข้าสู่ระบบทีมงาน</h1>
          <p className="addnews-login__subtitle">
            ยืนยันตัวตนผ่านระบบทีมงานสำหรับกองบรรณาธิการและนักเขียนเท่านั้น
          </p>

          {loginError && (
            <div className="addnews-login__alert">
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="addnews-login__form">
            <div className="addnews-login__field">
              <label>
                <User size={16} />
                <span>อีเมลทีมงาน (Email)</span>
              </label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="staff@yourdomain.com"
                required
                autoFocus
              />
            </div>

            <div className="addnews-login__field">
              <label>
                <KeyRound size={16} />
                <span>รหัสผ่าน</span>
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <button
              type="submit"
              className="addnews-login__submit-btn"
              disabled={isLoggingIn}
            >
              <span>{isLoggingIn ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบจัดการข่าว'}</span>
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ส่วนที่ 2: หน้าต่างเมื่อเผยแพร่/แก้ไขสำเร็จ (Success Modal)
  // -------------------------------------------------------------
  if (successInfo) {
    return (
      <div className="addnews-success">
        <div className="addnews-success__card">
          <div className="addnews-success__icon">
            <CheckCircle size={48} />
          </div>
          <h2>{successInfo.isEdit ? 'อัปเดตบทความสำเร็จแล้ว' : 'เผยแพร่บทความสำเร็จแล้ว'}</h2>
          <p>
            {successInfo.isEdit
              ? `บทความ "${successInfo.title}" ได้รับการแก้ไขและบันทึกประวัติการปรับปรุงเรียบร้อยแล้ว`
              : 'บทความของคุณถูกเพิ่มลงหน้าแรกและหมวดหมู่ของเว็บไซต์แบบสดๆ เรียบร้อยแล้ว'}
          </p>

          <div className="addnews-success__actions">
            <button
              className="addnews-btn addnews-btn--primary"
              onClick={() => navigate(`/article/${successInfo.id}`)}
            >
              <span>ไปดูบทความที่หน้าเว็บทันที</span>
              <ArrowRight size={18} />
            </button>

            <button
              className="addnews-btn addnews-btn--secondary"
              onClick={() => {
                handleResetForm();
                setActiveTab('history');
              }}
            >
              <span>ดูในประวัติบทความ</span>
            </button>

            <button
              className="addnews-btn addnews-btn--text"
              onClick={handleResetForm}
            >
              เขียนบทความอื่นต่อ
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ส่วนที่ 3: หน้าหลักของฟอร์ม Addnews
  // -------------------------------------------------------------
  return (
    <div className="addnews-page">
      <div className="container">
        {/* Header แถบข้อมูลทีมงานและปุ่มควบคุม */}
        <div className="addnews-header">
          <div className="addnews-header__info">
            <div className="addnews-header__staff-pill">
              <ShieldCheck size={16} />
              <span>{currentStaff.role}</span>
            </div>
            <h1 className="addnews-header__title">ระบบจัดการข่าวสารและรีวิว</h1>
            <p className="addnews-header__desc">
              กำลังล็อกอินในนาม: <strong>{currentStaff.username}</strong>
              <span
                className={`addnews-db-pill ${
                  dbStatus.connected
                    ? 'addnews-db-pill--connected'
                    : 'addnews-db-pill--local'
                }`}
                title={dbStatus.error || ''}
              >
                <Database size={13} />
                {dbStatus.syncing
                  ? 'กำลังเชื่อมต่อฐานข้อมูล...'
                  : dbStatus.connected
                    ? 'Postgres (Railway) เชื่อมต่อแล้ว'
                    : isUploadingImage
                      ? 'กำลังอัปโหลดรูปภาพ...'
                      : 'โหมดเครื่อง (Local) — ตั้งค่า DATABASE_URL เพื่อต่อ Postgres'}
              </span>
            </p>
          </div>

          <div className="addnews-header__actions">
            {!['history', 'stats', 'trending'].includes(activeTab) && (
              <button
                type="button"
                className={`addnews-preview-toggle ${showPreview ? 'active' : ''}`}
                onClick={() => setShowPreview(!showPreview)}
              >
                <Eye size={18} />
                <span>{showPreview ? 'ปิดพรีวิว' : 'ดูตัวอย่างสด'}</span>
              </button>
            )}

            <button
              type="button"
              className="addnews-preview-toggle"
              onClick={handleFacebookSync}
              disabled={isSyncingFacebook}
              title="ดึงโพสต์ใหม่จากเพจ Facebook มาเป็นบทความ"
            >
              <RefreshCw size={18} />
              <span>{isSyncingFacebook ? 'กำลังดึงโพสต์...' : 'ดึงโพสต์จาก Facebook'}</span>
            </button>

            <button
              type="button"
              className="addnews-logout-btn"
              onClick={handleLogout}
              title="ออกจากระบบ"
            >
              <LogOut size={18} />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* แบนเนอร์เตือนเมื่ออยู่ในโหมดแก้ไข (Editing Banner) */}
        {editingArticleId && (
          <div className="addnews-editing-banner">
            <div className="addnews-editing-banner__content">
              <Edit3 size={20} className="addnews-editing-banner__icon" />
              <div>
                <strong>กำลังอยู่ในโหมดแก้ไขบทความ (ID: {editingArticleId})</strong>
                <p>ทำการแก้ไขข้อมูลด้านล่าง แล้วกด "บันทึกการแก้ไข" เพื่ออัปเดตบทความทันที</p>
              </div>
            </div>
            <button
              type="button"
              className="addnews-editing-banner__cancel"
              onClick={handleCancelEdit}
            >
              <X size={16} />
              <span>ยกเลิกการแก้ไข</span>
            </button>
          </div>
        )}

        {/* แท็บหลัก: เพิ่มข่าวสาร | รีวิวเกม | ประวัติและการแก้ไข | สถิติผู้เข้าชม */}
        <div className="addnews-tabs">
          <button
            type="button"
            className={`addnews-tab ${activeTab === 'news' ? 'addnews-tab--active' : ''}`}
            onClick={() => {
              setActiveTab('news');
              if (category === 'reviews') setCategory('news');
            }}
          >
            <FileText size={20} />
            <div className="addnews-tab__text">
              <span className="addnews-tab__name">1. เพิ่มข่าวสาร (Gaming News)</span>
              <span className="addnews-tab__sub">อัปเดตข่าวใหม่ ไกด์เกม อีสปอร์ต</span>
            </div>
          </button>

          <button
            type="button"
            className={`addnews-tab ${activeTab === 'reviews' ? 'addnews-tab--active' : ''}`}
            onClick={() => {
              setActiveTab('reviews');
              setCategory('reviews');
            }}
          >
            <Star size={20} />
            <div className="addnews-tab__text">
              <span className="addnews-tab__name">2. รีวิวเกม (Game Review)</span>
              <span className="addnews-tab__sub">ให้คะแนน วิจารณ์เจาะลึก จุดเด่นจุดด้อย</span>
            </div>
          </button>

          <button
            type="button"
            className={`addnews-tab addnews-tab--history ${activeTab === 'history' ? 'addnews-tab--active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={20} />
            <div className="addnews-tab__text">
              <span className="addnews-tab__name">
                3. ประวัติบทความ & แก้ไข
                <span className="addnews-tab__count">{authorArticles.length}</span>
              </span>
              <span className="addnews-tab__sub">เลือกวัน/เดือน ปฏิทิน และดูประวัติแก้ไข</span>
            </div>
          </button>

          <button
            type="button"
            className={`addnews-tab ${activeTab === 'stats' ? 'addnews-tab--active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            <BarChart3 size={20} />
            <div className="addnews-tab__text">
              <span className="addnews-tab__name">4. สถิติผู้เข้าชม</span>
              <span className="addnews-tab__sub">ยอดคนเข้าเว็บรายวัน และหน้ายอดนิยม</span>
            </div>
          </button>

          <button
            type="button"
            className={`addnews-tab ${activeTab === 'trending' ? 'addnews-tab--active' : ''}`}
            onClick={() => setActiveTab('trending')}
          >
            <Flame size={20} />
            <div className="addnews-tab__text">
              <span className="addnews-tab__name">5. แถบ Trending</span>
              <span className="addnews-tab__sub">จัดอันดับเกม ยอดค้นหา และลิงก์</span>
            </div>
          </button>
        </div>

        {/* -----------------------------------------------------------
            กรณีแท็บ 3: หน้าประวัติบทความของนักเขียน (History & Revision)
           ----------------------------------------------------------- */}
        {activeTab === 'trending' ? (
          <TrendingEditor />
        ) : activeTab === 'stats' ? (
          <SiteStats canImport={currentStaff?.roleKey === 'admin' || currentStaff?.roleKey === 'editor'} />
        ) : activeTab === 'history' ? (
          <div className="addnews-history-section">
            {/* กล่องตัวกรองและปฏิทิน (Filter & Calendar Toolbar) */}
            <div className="addnews-history-toolbar">
              <div className="addnews-history-toolbar__search">
                <Search size={18} className="search-icon" />
                <input
                  type="text"
                  placeholder="ค้นหาชื่อข่าวสารหรือเกมที่เคยเขียน..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                />
                {historySearch && (
                  <button onClick={() => setHistorySearch('')} className="clear-btn">
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="addnews-history-toolbar__filters">
                {/* ตัวกรองหมวดหมู่ */}
                <div className="filter-group">
                  <Filter size={15} />
                  <select
                    value={historyCategory}
                    onChange={(e) => setHistoryCategory(e.target.value)}
                  >
                    <option value="all">ทุกหมวดหมู่</option>
                    <option value="news">เฉพาะข่าวสาร</option>
                    <option value="reviews">เฉพาะรีวิวเกม</option>
                  </select>
                </div>

                {/* ตัวกรองเดือน */}
                <div className="filter-group">
                  <Calendar size={15} />
                  <select
                    value={historyMonth}
                    onChange={(e) => {
                      setHistoryMonth(e.target.value);
                      if (e.target.value !== 'all') setHistoryDate('');
                    }}
                  >
                    <option value="all">ทุกเดือน</option>
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        เดือน {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ตัวเลือกปฏิทินระบุวันเจาะจง (Calendar Date Picker) */}
                <div className="filter-group filter-group--date">
                  <label htmlFor="calendar-date-filter" title="เลือกวันที่จากปฏิทิน">
                    <span>ปฏิทินวัน:</span>
                  </label>
                  <input
                    id="calendar-date-filter"
                    type="date"
                    value={historyDate}
                    onChange={(e) => {
                      setHistoryDate(e.target.value);
                      if (e.target.value) setHistoryMonth('all');
                    }}
                    className="history-date-picker"
                  />
                  {historyDate && (
                    <button
                      type="button"
                      onClick={() => setHistoryDate('')}
                      className="clear-date-btn"
                      title="ล้างวันที่"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* ปุ่มล้างตัวกรองทั้งหมด */}
                {(historyDate || historyMonth !== 'all' || historyCategory !== 'all' || historySearch) && (
                  <button
                    type="button"
                    className="history-reset-btn"
                    onClick={() => {
                      setHistoryDate('');
                      setHistoryMonth('all');
                      setHistoryCategory('all');
                      setHistorySearch('');
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>ล้างตัวกรอง</span>
                  </button>
                )}
              </div>
            </div>

            {/* แสดงสรุปผลการค้นหา */}
            <div className="addnews-history-summary">
              <span>
                พบบทความทั้งหมด <strong>{authorArticles.length}</strong> รายการ
                {historyDate && ` (ตรงกับวันที่ ${historyDate})`}
                {historyMonth !== 'all' && ` (ในเดือน ${historyMonth})`}
              </span>
            </div>

            {/* รายการบทความในประวัติ */}
            {authorArticles.length > 0 ? (
              <div className="addnews-history-list">
                {authorArticles.map((art) => (
                  <div key={art.id} className="addnews-history-item">
                    <div className="addnews-history-item__image">
                      <img src={art.image} alt={art.title} />
                      <span className="addnews-history-item__badge">
                        {art.category === 'reviews' ? '⭐ รีวิว' : '📰 ข่าว'}
                      </span>
                      {art.featured && <span className="addnews-history-item__featured">🔥 ข่าวเด่น</span>}
                      {art.score && (
                        <span className="addnews-history-item__score">{art.score}</span>
                      )}
                    </div>

                    <div className="addnews-history-item__content">
                      <div className="addnews-history-item__header">
                        <span className="addnews-history-item__date">
                          <Calendar size={13} />
                          {art.date}
                        </span>

                        {/* แสดงสถานะว่าเคยแก้ไขแล้วกี่ครั้ง */}
                        {art.editHistory && art.editHistory.length > 0 ? (
                          <span
                            className="addnews-history-item__edited-tag"
                            onClick={() => setViewingHistoryArticle(art)}
                            title="คลิกเพื่อดูประวัติการแก้ไขทั้งหมด"
                          >
                            <History size={12} />
                            <span>แก้ไขแล้ว {art.editHistory.length} ครั้ง</span>
                          </span>
                        ) : (
                          <span className="addnews-history-item__original-tag">
                            <FileCheck2 size={12} />
                            <span>ต้นฉบับดั้งเดิม</span>
                          </span>
                        )}
                      </div>

                      <h3 className="addnews-history-item__title">{art.title}</h3>
                      <p className="addnews-history-item__excerpt">{art.excerpt}</p>

                      <div className="addnews-history-item__footer">
                        <div className="addnews-history-item__meta">
                          <span>👤 {art.author}</span>
                          <span>⏱️ {art.readTime || '5 นาที'}</span>
                          {art.lastEditedDisplay && (
                            <span className="last-edit-info">
                              (แก้ไขล่าสุด: {art.lastEditedDisplay})
                            </span>
                          )}
                        </div>

                        {/* ปุ่มคำสั่งจัดการบทความ */}
                        <div className="addnews-history-item__actions">
                          {/* ปุ่มดูประวัติการแก้ไข */}
                          {art.editHistory && art.editHistory.length > 0 && (
                            <button
                              type="button"
                              className="act-btn act-btn--history"
                              onClick={() => setViewingHistoryArticle(art)}
                              title="ดูประวัติการแก้ไข"
                            >
                              <History size={15} />
                              <span>ประวัติแก้ไข ({art.editHistory.length})</span>
                            </button>
                          )}

                          {/* ปุ่มตั้ง/ปลดข่าวเด่น */}
                          <button
                            type="button"
                            className={`act-btn act-btn--featured ${art.featured ? 'act-btn--featured-on' : ''}`}
                            onClick={() => setArticleFeatured(art.id, !art.featured)}
                            title={art.featured ? 'นำออกจากข่าวเด่น' : 'ตั้งเป็นข่าวเด่น'}
                          >
                            <Award size={15} />
                            <span>{art.featured ? 'ข่าวเด่น' : 'ตั้งเด่น'}</span>
                          </button>

                          {/* ปุ่มตั้ง/ปลดเกมที่น่าจับตามอง */}
                          <button
                            type="button"
                            className={`act-btn act-btn--featured ${art.gameInfo?.watch ? 'act-btn--featured-on' : ''}`}
                            onClick={() => setArticleWatch(art.id, !art.gameInfo?.watch)}
                            title={art.gameInfo?.watch ? 'นำออกจากเกมที่น่าจับตามอง' : 'แสดงในเกมที่น่าจับตามอง'}
                          >
                            <Gamepad2 size={15} />
                            <span>{art.gameInfo?.watch ? 'น่าจับตา' : 'จับตามอง'}</span>
                          </button>

                          {/* ปุ่มแก้ไขบทความ */}
                          <button
                            type="button"
                            className="act-btn act-btn--edit"
                            onClick={() => handleStartEdit(art)}
                            title="แก้ไขเนื้อหาบทความนี้"
                          >
                            <Edit3 size={15} />
                            <span>แก้ไข</span>
                          </button>

                          {/* ปุ่มเปิดดูบนหน้าเว็บ */}
                          <button
                            type="button"
                            className="act-btn act-btn--view"
                            onClick={() => window.open(`/article/${art.id}`, '_blank')}
                            title="เปิดดูหน้าเว็บจริง"
                          >
                            <ExternalLink size={15} />
                          </button>

                          {/* ปุ่มลบ */}
                          <button
                            type="button"
                            className="act-btn act-btn--delete"
                            onClick={() => handleDeleteArticle(art.id, art.title)}
                            title="ลบบทความ"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="addnews-history-empty">
                <AlertCircle size={48} />
                <h3>ไม่พบบทความตามเงื่อนไขที่เลือก</h3>
                <p>ลองเปลี่ยนคำค้นหา หรือเลือกวัน/เดือนอื่นจากปฏิทิน</p>
                <button
                  type="button"
                  className="addnews-btn addnews-btn--secondary"
                  onClick={() => {
                    setHistoryDate('');
                    setHistoryMonth('all');
                    setHistoryCategory('all');
                    setHistorySearch('');
                  }}
                >
                  ดูบทความทั้งหมดของฉัน
                </button>
              </div>
            )}

            {/* บันทึกการทำงาน & ประวัติการแก้ไขข้อความ (Activity & Audit Logs) */}
            <div className="addnews-audit-logs">
              <div className="addnews-audit-logs__header">
                <h3>
                  <History size={18} />
                  <span>บันทึกการทำงาน &amp; ประวัติแก้ไขข้อความ ({activityLogs.length})</span>
                </h3>
                <span className="addnews-audit-logs__hint">
                  {dbStatus.connected
                    ? 'บันทึกลงตาราง activity_logs บน Postgres'
                    : 'บันทึกชั่วคราวในเบราว์เซอร์ (พร้อมซิงค์เมื่อต่อฐานข้อมูลได้)'}
                </span>
              </div>

              {activityLogs.length > 0 ? (
                <div className="addnews-audit-logs__list">
                  {activityLogs.slice(0, 20).map((log) => (
                    <div key={log.id} className="addnews-audit-log-item">
                      <div className="addnews-audit-log-item__top">
                        <span className={`addnews-audit-badge addnews-audit-badge--${log.action}`}>
                          {log.action === 'create'
                            ? 'สร้างใหม่'
                            : log.action === 'update'
                              ? 'แก้ไขข้อความ'
                              : log.action === 'delete'
                                ? 'ลบรายการ'
                                : 'อัปโหลดภาพ'}
                        </span>
                        <strong className="addnews-audit-log-item__title">
                          {log.article_title || 'ไม่มีหัวข้อ'}
                        </strong>
                        <span className="addnews-audit-log-item__meta">
                          โดย {log.actor} •{' '}
                          {new Date(log.created_at).toLocaleString('th-TH', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      {log.summary && (
                        <p className="addnews-audit-log-item__summary">{log.summary}</p>
                      )}
                      {log.action === 'update' && (log.previous_text || log.new_text) && (
                        <details className="addnews-audit-log-item__diff">
                          <summary>ดูข้อความก่อนแก้ไข / หลังแก้ไข</summary>
                          <div className="addnews-audit-diff-grid">
                            <div>
                              <span>ก่อนแก้ไข:</span>
                              <p>{log.previous_text || '-'}</p>
                            </div>
                            <div>
                              <span>หลังแก้ไข:</span>
                              <p>{log.new_text || '-'}</p>
                            </div>
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="addnews-audit-logs__empty">
                  ยังไม่มีบันทึกการทำงาน — เมื่อเพิ่ม แก้ไข ลบ หรืออัปโหลดภาพ ระบบจะบันทึก Log ที่นี่โดยอัตโนมัติ
                </p>
              )}
            </div>
          </div>
        ) : (
          /* -----------------------------------------------------------
             กรณีแท็บ 1 หรือ 2: ฟอร์มเพิ่ม/แก้ไขข่าวสาร หรือ รีวิวเกม
             ----------------------------------------------------------- */
          <div className={`addnews-grid ${showPreview ? 'addnews-grid--with-preview' : ''}`}>
            {/* คอลัมน์ฟอร์ม */}
            <form onSubmit={handleSubmit} className="addnews-form">
              {/* เลือกโหมดการเขียน */}
              <div className="addnews-mode" role="radiogroup" aria-label="เลือกวิธีเขียนข่าว">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isEditorMode}
                  className={`addnews-mode__option ${!isEditorMode ? 'addnews-mode__option--active' : ''}`}
                  onClick={() => switchWriteMode('facebook')}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z" />
                  </svg>
                  <span className="addnews-mode__text">
                    <strong>วางโพสต์ Facebook</strong>
                    <small>คัดลอกโพสต์มาวาง ระบบกรอกให้อัตโนมัติ · รูปปก 1 รูป</small>
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isEditorMode}
                  className={`addnews-mode__option ${isEditorMode ? 'addnews-mode__option--active' : ''}`}
                  onClick={() => switchWriteMode('editor')}
                >
                  <PenLine size={20} />
                  <span className="addnews-mode__text">
                    <strong>เขียนเอง (Text editor)</strong>
                    <small>จัดรูปแบบได้ แทรกรูปตรงไหนก็ได้ แบบ Medium</small>
                  </span>
                </button>
              </div>

              {/* กล่องวางโพสต์ Facebook — กรอกฟอร์มให้อัตโนมัติ */}
              {activeTab === 'news' && !isEditorMode && (
                <div className="addnews-card">
                  <div className="addnews-card__title">
                    <Sparkles size={18} />
                    <span>วางโพสต์ Facebook (กรอกฟอร์มให้อัตโนมัติ)</span>
                  </div>

                  <div className="addnews-field">
                    <label>ข้อความโพสต์</label>
                    <textarea
                      rows="5"
                      value={socialPostText}
                      onChange={(e) => setSocialPostText(e.target.value)}
                      placeholder="คัดลอกข้อความโพสต์ทั้งหมดจาก Facebook แล้ววางที่นี่ (รวมแฮชแท็กท้ายโพสต์ได้เลย)"
                    />
                  </div>

                  <div className="addnews-field">
                    <label>ลิงก์แหล่งข้อมูล (ไม่บังคับ)</label>
                    <input
                      type="text"
                      value={socialSourceUrl}
                      onChange={(e) => setSocialSourceUrl(e.target.value)}
                      placeholder="https://x.com/..."
                    />
                  </div>

                  <button
                    type="button"
                    className="addnews-btn addnews-btn--secondary"
                    onClick={handleFillFromSocialPost}
                    disabled={!socialPostText.trim()}
                  >
                    <Sparkles size={16} />
                    <span>กรอกหัวข้อ เนื้อหา และแท็กจากโพสต์</span>
                  </button>
                  <small className="addnews-tags-hint">
                    เสร็จแล้วอัปโหลดรูป 1 รูปที่ช่อง &quot;เลือกรูปภาพจากเครื่อง&quot; ด้านล่าง ตรวจหัวข้อ แล้วกดเผยแพร่
                  </small>
                </div>
              )}

              {/* กล่องเลือกรูปเกมด่วน (Quick Preset Images) */}
              <div className="addnews-card">
                <div className="addnews-card__title">
                  <Image size={18} />
                  <span>รูปภาพหน้าปกบทความ</span>
                </div>

                <div className="addnews-preset-images">
                  <span className="addnews-preset-label">รูปภาพยอดนิยมที่เตรียมไว้ให้ (คลิกเลือกได้ทันที):</span>
                  <div className="addnews-preset-grid">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        className={`addnews-preset-item ${image === preset.url ? 'active' : ''}`}
                        onClick={() => setImage(preset.url)}
                      >
                        <img src={preset.url} alt={preset.name} />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="addnews-field">
                  <label>หรือระบุ URL รูปภาพเอง</label>
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    required
                  />
                </div>

                <div className="addnews-field addnews-image-upload">
                  <label htmlFor="addnews-cover-upload">หรือเลือกรูปภาพจากเครื่อง</label>
                  <input
                    id="addnews-cover-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                  />
                  <small>รองรับไฟล์รูปภาพ ขนาดไม่เกิน 10 MB ระบบจะย่อขนาดก่อนบันทึก</small>
                </div>
              </div>

              {/* กล่องข้อมูลเนื้อหา */}
              <div className="addnews-card">
                <div className="addnews-card__title">
                  <Layers size={18} />
                  <span>
                    ข้อมูลเนื้อหา ({activeTab === 'news' ? 'ข่าวสารทั่วไป' : 'รีวิวเกม'})
                    {editingArticleId && ' [โหมดแก้ไข]'}
                  </span>
                </div>

                <div className="addnews-field">
                  <label>
                    หัวข้อบทความ / ชื่อเกม <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      activeTab === 'news'
                        ? 'เช่น GTA VI ปล่อยตัวอย่างใหม่ พร้อมวันเปิดตัวอย่างเป็นทางการ...'
                        : 'เช่น รีวิว: Monster Hunter Wilds - การผจญภัยในโลกเปิดที่ยิ่งใหญ่ที่สุด'
                    }
                    required
                  />
                </div>

                {activeTab === 'news' && (
                  <div className="addnews-row">
                    <div className="addnews-field">
                      <label>หมวดหมู่ข่าว</label>
                      <select
                        value={category}
                        onChange={(e) => {
                          const nextCategory = e.target.value;
                          if (
                            nextCategory === 'guides' &&
                            !isEditorMode &&
                            content.trim() &&
                            guideSections.every((section) => !section.content.trim() && !section.image)
                          ) {
                            setGuideSections([{ content, image: '' }]);
                          }
                          setCategory(nextCategory);
                        }}
                      >
                        <option value="news">📰 ข่าวทั่วไป (News)</option>
                        <option value="articles">📝 บทความ (Articles)</option>
                        <option value="guides">📖 ไกด์ & ทริค (Guides)</option>
                        <option value="esports">🏆 อีสปอร์ต (Esports)</option>
                        <option value="upcoming">🚀 เกมเร็วๆ นี้ (Upcoming)</option>
                      </select>
                    </div>

                    <div className="addnews-field">
                      <label>
                        <Clock size={14} /> เวลาที่ใช้ในการอ่าน (นาที)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={readTime}
                        onChange={(e) => setReadTime(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="addnews-field">
                  <label>
                    คำโปรยสรุปสั้น (Excerpt) <span className="required">*</span>
                  </label>
                  <textarea
                    rows="3"
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="สรุปเนื้อหาสำคัญ 1-2 ประโยคที่จะแสดงบนการ์ดข่าวหน้าแรก..."
                    required
                  />
                </div>

                {isEditorMode ? (
                  <div className="addnews-field">
                    <label>
                      เนื้อหาฉบับเต็ม <span className="required">*</span>
                    </label>
                    <RichEditor
                      key={editorKey}
                      value={content}
                      onChange={setContent}
                      placeholder="เริ่มเขียนเนื้อหาที่นี่… กด + ที่บรรทัดว่างเพื่อแทรกรูป"
                    />
                  </div>
                ) : activeTab === 'news' && category === 'guides' ? (
                  <div className="addnews-field">
                    <label>
                      เนื้อหาและภาพประกอบไกด์ <span className="required">*</span>
                    </label>
                    <small className="addnews-guide-hint">
                      เพิ่มเนื้อหาหรือภาพประกอบอย่างน้อย 1 ส่วน เพื่อให้ผู้อ่านทำตามได้ง่าย
                    </small>

                    <div className="addnews-guide-sections">
                      {guideSections.map((section, index) => (
                        <div className="addnews-guide-section" key={index}>
                          <div className="addnews-guide-section__header">
                            <h3>ส่วนที่ {index + 1}</h3>
                            {guideSections.length > 1 && (
                              <button
                                type="button"
                                className="addnews-guide-remove-btn"
                                aria-label={`ลบส่วนที่ ${index + 1}`}
                                title={`ลบส่วนที่ ${index + 1}`}
                                onClick={() => setGuideSections((sections) => sections.filter((_, sectionIndex) => sectionIndex !== index))}
                              >
                                <Trash2 size={16} />
                                ลบส่วนนี้
                              </button>
                            )}
                          </div>
                          <div className="addnews-field">
                            <label htmlFor={`guide-content-${index}`}>เนื้อหา</label>
                            <textarea
                              id={`guide-content-${index}`}
                              rows="4"
                              value={section.content}
                              onChange={(e) => updateGuideSection(index, 'content', e.target.value)}
                              placeholder="อธิบายขั้นตอนหรือรายละเอียดของส่วนนี้..."
                            />
                          </div>

                          <div className="addnews-field addnews-image-upload">
                            <label htmlFor={`guide-image-${index}`}>ภาพประกอบ (ถ้ามี)</label>
                            <input
                              id={`guide-image-${index}`}
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleGuideImageUpload(e, index)}
                            />
                            {section.image && (
                              <img
                                className="addnews-guide-image-preview"
                                src={section.image}
                                alt={`ภาพประกอบส่วนที่ ${index + 1}`}
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="addnews-guide-add-btn"
                      onClick={() => setGuideSections((sections) => [...sections, { content: '', image: '' }])}
                    >
                      <Plus size={16} />
                      เพิ่มเนื้อหาและภาพประกอบ
                    </button>
                  </div>
                ) : (
                  <div className="addnews-field">
                    <label>
                      เนื้อหาฉบับเต็ม (Full Article Content) <span className="required">*</span>
                    </label>
                    <textarea
                      rows="7"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="พิมพ์เนื้อหาข่าวสาร รายละเอียด หรือบทวิเคราะห์ที่นี่ (เว้นวรรค 2 บรรทัดเพื่อขึ้นย่อหน้าใหม่)..."
                      required
                    />
                  </div>
                )}

                <div className="addnews-row">
                  <div className="addnews-field">
                    <label>
                      <User size={14} /> ผู้เขียน / นามปากกา
                    </label>
                    <select
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      disabled={isLoadingAuthorOptions}
                    >
                      {!author && <option value="">เลือกผู้เขียน</option>}
                      {authorSelectOptions.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>

                    <div className="addnews-author-manager">
                      <div className="addnews-author-manager__title">
                        <Edit3 size={14} /> เพิ่ม / แก้ไข / ลบรายชื่อผู้เขียน
                      </div>
                      <div className="addnews-author-manager__content">
                        <div className="addnews-author-manager__add">
                          <input
                            type="text"
                            value={newAuthorName}
                            onChange={(e) => setNewAuthorName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddAuthor();
                              }
                            }}
                            maxLength={80}
                            placeholder="กรอกชื่อผู้เขียนใหม่"
                            aria-label="ชื่อผู้เขียนใหม่"
                            disabled={isLoadingAuthorOptions}
                          />
                          <button
                            type="button"
                            onClick={handleAddAuthor}
                            disabled={isLoadingAuthorOptions || !newAuthorName.trim()}
                          >
                            <Plus size={14} /> เพิ่ม
                          </button>
                        </div>

                        {isLoadingAuthorOptions ? (
                          <small className="addnews-author-manager__status">กำลังโหลดรายชื่อ...</small>
                        ) : authorOptions.length ? (
                          <ul className="addnews-author-manager__list">
                            {authorOptions.map((name) => (
                              <li key={name}>
                                {editingAuthor === name ? (
                                  <div className="addnews-author-manager__edit">
                                    <input
                                      type="text"
                                      value={editingAuthorName}
                                      onChange={(e) => setEditingAuthorName(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleRenameAuthor(name);
                                        }
                                      }}
                                      maxLength={80}
                                      aria-label={`แก้ไขชื่อ ${name}`}
                                      disabled={isLoadingAuthorOptions}
                                      autoFocus
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleRenameAuthor(name)}
                                      disabled={isLoadingAuthorOptions || !editingAuthorName.trim()}
                                      aria-label="บันทึกชื่อ"
                                    >
                                      <Check size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingAuthor('');
                                        setEditingAuthorName('');
                                      }}
                                      disabled={isLoadingAuthorOptions}
                                      aria-label="ยกเลิกแก้ไขชื่อ"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <span>{name}</span>
                                    <div className="addnews-author-manager__actions">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingAuthor(name);
                                          setEditingAuthorName(name);
                                          setAuthorOptionsError('');
                                        }}
                                        disabled={isLoadingAuthorOptions}
                                        aria-label={`แก้ไขชื่อ ${name}`}
                                      >
                                        <Edit3 size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAuthor(name)}
                                        disabled={isLoadingAuthorOptions}
                                        aria-label={`ลบชื่อ ${name}`}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <small className="addnews-author-manager__status">ยังไม่มีรายชื่อผู้เขียน</small>
                        )}
                        {authorOptionsError && (
                          <small className="addnews-author-manager__error" role="alert">
                            {authorOptionsError}
                          </small>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="addnews-field">
                    <label>
                      <Tag size={14} /> {editingArticleId ? 'แก้ไขแท็ก (สูงสุด 3 แท็ก)' : 'แท็ก (สูงสุด 3 แท็ก)'}
                    </label>
                    <input
                      type="text"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value.split(',').slice(0, 3).join(','))}
                      placeholder="#Nintendo, #Switch, #Zelda"
                    />
                    <small className="addnews-tags-hint">พิมพ์ # นำหน้าแต่ละแท็ก และคั่นด้วยจุลภาค ,</small>
                  </div>
                </div>

                {/* ข่าวเด่น: สไลด์ใหญ่หน้าแรก */}
                <label className={`addnews-featured ${isFeatured ? 'addnews-featured--on' : ''}`}>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                  />
                  <span className="addnews-featured__switch" aria-hidden="true" />
                  <span className="addnews-featured__text">
                    <strong>
                      <Award size={15} /> ตั้งเป็นข่าวเด่น
                    </strong>
                    <small>
                      แสดงในสไลด์ใหญ่ด้านบนหน้าแรก (สูงสุด 5 ข่าว เรียงจากใหม่สุด)
                      {featuredCount > 0 && ` · ตอนนี้มีข่าวเด่น ${featuredCount}/5 ข่าว`}
                      {featuredCount >= 5 && !isFeatured && ' (หากเปิดข่าวนี้ ระบบจะปลดข่าวเก่าสุดออกอัตโนมัติ)'}
                    </small>
                  </span>
                </label>

                {featuredCount > 0 && (
                  <div className="addnews-featured-manager">
                    <div className="addnews-featured-manager__head">
                      <span>ข่าวเด่นที่กำลังแสดง ({featuredCount}/5)</span>
                      <button
                        type="button"
                        className="addnews-featured-manager__clear"
                        onClick={clearAllFeatured}
                      >
                        ล้างข่าวเด่นทั้งหมด
                      </button>
                    </div>
                    <ul className="addnews-featured-manager__list">
                      {featured.slice(0, 5).map((item) => (
                        <li key={item.id} className="addnews-featured-manager__item">
                          <span className="addnews-featured-manager__title">{item.title}</span>
                          <button
                            type="button"
                            className="addnews-featured-manager__remove"
                            onClick={() => setArticleFeatured(item.id, false)}
                            title="นำออกจากข่าวเด่น"
                          >
                            <X size={14} /> นำออก
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* เพิ่มลิงก์วิดีโอสำหรับปุ่มบนสไลด์หน้าแรก */}
                <label className={`addnews-featured ${gameInfo.videoEnabled ? 'addnews-featured--on' : ''}`}>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={gameInfo.videoEnabled}
                    onChange={(e) => setGameInfo((g) => ({
                      ...g,
                      videoEnabled: e.target.checked,
                      videoUrl: e.target.checked ? g.videoUrl : '',
                    }))}
                  />
                  <span className="addnews-featured__switch" aria-hidden="true" />
                  <span className="addnews-featured__text">
                    <strong>
                      <Video size={15} /> เพิ่มลิงค์วิดีโอ
                    </strong>
                    <small>
                      เพิ่มลิงก์ให้ปุ่มดูวิดีโอบนสไลด์หน้าแรก โดยต้องเปิด &quot;ตั้งเป็นข่าวเด่น&quot; ด้วย
                    </small>
                  </span>
                </label>

                {gameInfo.videoEnabled && (
                  <div className="addnews-field">
                    <label htmlFor="featured-video-url">
                      <Video size={14} /> ลิงก์วิดีโอ
                    </label>
                    <input
                      id="featured-video-url"
                      type="url"
                      value={gameInfo.videoUrl}
                      onChange={setGameField('videoUrl')}
                      placeholder="https://www.youtube.com/watch?v=..."
                      required
                    />
                    <small>ใส่ URL ของ YouTube, Vimeo หรือวิดีโอที่เปิดผ่านลิงก์ได้</small>
                  </div>
                )}

                 {/* เกมที่น่าจับตามอง: การ์ดเกมหน้าแรก */}
                <label className={`addnews-featured ${gameInfo.watch ? 'addnews-featured--on' : ''}`}>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={gameInfo.watch}
                    onChange={(e) => setGameInfo((g) => ({ ...g, watch: e.target.checked }))}
                  />
                  <span className="addnews-featured__switch" aria-hidden="true" />
                  <span className="addnews-featured__text">
                    <strong>
                      <Gamepad2 size={15} /> แสดงใน &quot;เกมที่น่าจับตามอง&quot;
                    </strong>
                    <small>
                      การ์ดเกมหน้าแรก (สูงสุด 8 ข่าว เรียงจากใหม่สุด)
                      {watchCount > 0 && ` · ตอนนี้มี ${watchCount}/8 ข่าว`}
                      {watchCount >= 8 && !gameInfo.watch && ' (หากเปิดข่าวนี้ ระบบจะปลดข่าวเก่าสุดออกอัตโนมัติ)'}
                    </small>
                  </span>
                </label>

                {watchCount > 0 && (
                  <div className="addnews-featured-manager">
                    <div className="addnews-featured-manager__head">
                      <span>เกมที่น่าจับตามองที่กำลังแสดง ({watchCount}/8)</span>
                      <button
                        type="button"
                        className="addnews-featured-manager__clear"
                        onClick={clearAllWatch}
                      >
                        ล้างทั้งหมด
                      </button>
                    </div>
                    <ul className="addnews-featured-manager__list">
                      {watchGames.slice(0, 8).map((item) => (
                        <li key={item.id} className="addnews-featured-manager__item">
                          <span className="addnews-featured-manager__title">
                            {item.gameInfo?.name || item.title}
                          </span>
                          <button
                            type="button"
                            className="addnews-featured-manager__remove"
                            onClick={() => setArticleWatch(item.id, false)}
                            title="นำออกจากเกมที่น่าจับตามอง"
                          >
                            <X size={14} /> นำออก
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {gameInfo.watch && (
                  <div className="addnews-gameinfo">
                    <div className="addnews-gameinfo__head">
                      <Gamepad2 size={16} />
                      <span>ข้อมูลเกมบนการ์ด (กดการ์ดแล้วเปิดข่าวนี้)</span>
                    </div>
                    <div className="addnews-row">
                      <div className="addnews-field">
                        <label>ชื่อเกม (บนการ์ด)</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={gameInfo.name}
                          onChange={setGameField('name')}
                          placeholder="เช่น GTA VI (เว้นว่าง = ใช้หัวข้อข่าว)"
                        />
                      </div>
                      <div className="addnews-field">
                        <label>ผู้พัฒนา</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={gameInfo.developer}
                          onChange={setGameField('developer')}
                          placeholder="เช่น Rockstar Games"
                        />
                      </div>
                    </div>
                    <div className="addnews-row">
                      <div className="addnews-field">
                        <label>กำหนดวางจำหน่าย</label>
                        <input
                          type="text"
                          maxLength={40}
                          value={gameInfo.releaseDate}
                          onChange={setGameField('releaseDate')}
                          placeholder="เช่น Q4 2026, 19 พ.ย. 2026 หรือ TBA"
                        />
                      </div>
                      <div className="addnews-field">
                        <label>แพลตฟอร์ม (คั่นด้วย ,)</label>
                        <input
                          type="text"
                          value={gameInfo.platforms}
                          onChange={setGameField('platforms')}
                          placeholder="เช่น PS5, Xbox Series X/S, PC"
                        />
                      </div>
                    </div>
                    <div className="addnews-field">
                      <label>
                        ความน่าจับตา (Hype Level)
                        <strong style={{ color: hypeColor(Number(gameInfo.hype)), marginLeft: 8 }}>{gameInfo.hype}%</strong>
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={gameInfo.hype}
                        onChange={setGameField('hype')}
                        style={{ accentColor: hypeColor(Number(gameInfo.hype)) }}
                      />
                    </div>
                  </div>
                )}


                {/* ฟิลด์ระบุเหตุผลการแก้ไข (แสดงเฉพาะตอนอยู่ในโหมดแก้ไข) */}
                {editingArticleId && (
                  <div className="addnews-field addnews-field--edit-reason">
                    <label>
                      <History size={14} /> หมายเหตุประวัติการแก้ไข (Revision Note)
                    </label>
                    <input
                      type="text"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder="เช่น แก้ไขข้อมูลวันวางจำหน่าย และปรับปรุงเนื้อหาย่อหน้าสุดท้าย..."
                    />
                    <small>หมายเหตุนี้จะถูกบันทึกในไทม์ไลน์ประวัติการแก้ไขของบทความ</small>
                  </div>
                )}
              </div>

              {/* กล่องพิเศษเฉพาะ: หมวดรีวิวเกม (Review Only Fields) */}
              {activeTab === 'reviews' && (
                <div className="addnews-card addnews-card--review">
                  <div className="addnews-card__title text-review">
                    <Star size={18} />
                    <span>การประเมินคะแนนและจุดเด่น-จุดด้อย (Review Score & Verdict)</span>
                  </div>

                  {/* ตัวปรับคะแนนรีวิว */}
                  <div className="addnews-score-slider">
                    <div className="addnews-score-slider__header">
                      <span>คะแนนรีวิวจากทีมงาน:</span>
                      <strong className="addnews-score-slider__value">{score} / 10</strong>
                    </div>
                    <input
                      type="range"
                      min="1.0"
                      max="10.0"
                      step="0.1"
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                      className="addnews-range"
                    />
                    <div className="addnews-score-preview">
                      <ReviewScore score={parseFloat(score)} size="medium" />
                    </div>
                  </div>

                  {/* คำตัดสินสรุป */}
                  <div className="addnews-field">
                    <label>
                      <Award size={14} /> คำตัดสินจากทีมงาน (Verdict Summary)
                    </label>
                    <input
                      type="text"
                      value={verdict}
                      onChange={(e) => setVerdict(e.target.value)}
                      placeholder="เช่น ผลงานระดับมาสเตอร์พีซที่แฟนเกมแอ็กชันไม่ควรพลาดเด็ดขาด"
                    />
                  </div>

                  {/* Pros & Cons */}
                  <div className="addnews-row">
                    {/* ข้อดี */}
                    <div className="addnews-field">
                      <label className="text-success">✓ จุดเด่น (ข้อดี)</label>
                      <div className="addnews-input-group">
                        <input
                          type="text"
                          value={newPro}
                          onChange={(e) => setNewPro(e.target.value)}
                          placeholder="พิมพ์ข้อดีแล้วกดเพิ่ม..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddPro();
                            }
                          }}
                        />
                        <button type="button" onClick={handleAddPro} className="btn-add">
                          <Plus size={16} />
                        </button>
                      </div>
                      <ul className="addnews-list addnews-list--pros">
                        {pros.map((p, i) => (
                          <li key={i}>
                            <span>{p}</span>
                            <button type="button" onClick={() => handleRemovePro(i)}>
                              <Trash2 size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* ข้อเสีย */}
                    <div className="addnews-field">
                      <label className="text-danger">✕ จุดด้อย (ข้อควรระวัง)</label>
                      <div className="addnews-input-group">
                        <input
                          type="text"
                          value={newCon}
                          onChange={(e) => setNewCon(e.target.value)}
                          placeholder="พิมพ์ข้อเสียแล้วกดเพิ่ม..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCon();
                            }
                          }}
                        />
                        <button type="button" onClick={handleAddCon} className="btn-add">
                          <Plus size={16} />
                        </button>
                      </div>
                      <ul className="addnews-list addnews-list--cons">
                        {cons.map((c, i) => (
                          <li key={i}>
                            <span>{c}</span>
                            <button type="button" onClick={() => handleRemoveCon(i)}>
                              <Trash2 size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* ปุ่มบันทึกและส่งข้อมูล */}
              <div className="addnews-form__footer">
                {editingArticleId ? (
                  <div className="addnews-edit-actions">
                    <button type="submit" className="addnews-submit-btn addnews-submit-btn--update">
                      <Sparkles size={18} />
                      <span>บันทึกการแก้ไขบทความ (Update Article)</span>
                    </button>
                    <button
                      type="button"
                      className="addnews-btn addnews-btn--secondary"
                      onClick={handleCancelEdit}
                    >
                      ยกเลิกการแก้ไข
                    </button>
                  </div>
                ) : (
                  <button type="submit" className="addnews-submit-btn">
                    
                    <span>
                      {activeTab === 'news' ? 'เผยแพร่ข่าวสารสู่หน้าเว็บ' : 'เผยแพร่บทความรีวิวสู่หน้าเว็บ'}
                    </span>
                    <ArrowRight size={18} />
                  </button>
                )}
              </div>
            </form>

            {/* คอลัมน์ Live Preview ด้านข้าง */}
            {showPreview && (
              <div className="addnews-preview-panel">
                <div className="addnews-preview-sticky">
                  <div className="addnews-preview-header">
                    <Eye size={16} />
                    <span>ตัวอย่างการแสดงผลบนหน้าเว็บ (Live Preview)</span>
                  </div>

                  <div className="addnews-preview-card">
                    <div className="addnews-preview-img-wrapper">
                      <img src={image} alt={title || 'Preview'} />
                      <span className="addnews-preview-cat-badge">
                        {activeTab === 'reviews' ? '⭐ รีวิว' : '📰 ข่าว'}
                      </span>
                      {activeTab === 'reviews' && (
                        <div className="addnews-preview-score-badge">
                          {score}
                        </div>
                      )}
                    </div>

                    <div className="addnews-preview-body">
                      <h3>{title || 'หัวข้อข่าว/รีวิวจะปรากฏที่นี่...'}</h3>
                      <p>{excerpt || 'คำโปรยย่อสรุปของบทความจะแสดงตรงจุดนี้...'}</p>

                      <div className="addnews-preview-meta">
                        <span>👤 {author}</span>
                        <span>⏱️ {readTime} นาที</span>
                      </div>

                      {activeTab === 'reviews' && verdict && (
                        <div className="addnews-preview-verdict">
                          <strong>คำตัดสิน:</strong> {verdict}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* -----------------------------------------------------------
            Modal หน้าต่างแสดงประวัติการแก้ไข (Revision History Timeline)
           ----------------------------------------------------------- */}
        {viewingHistoryArticle && (
          <div className="addnews-modal-overlay" onClick={() => setViewingHistoryArticle(null)}>
            <div className="addnews-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="addnews-modal-header">
                <div className="addnews-modal-title">
                  <History size={20} />
                  <span>บันทึกประวัติการแก้ไขบทความ (Revision History)</span>
                </div>
                <button
                  type="button"
                  className="addnews-modal-close"
                  onClick={() => setViewingHistoryArticle(null)}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="addnews-modal-body">
                <div className="addnews-modal-article-info">
                  <h4>{viewingHistoryArticle.title}</h4>
                  <p>เขียนครั้งแรกเมื่อ: {viewingHistoryArticle.date} โดย {viewingHistoryArticle.author}</p>
                </div>

                <div className="addnews-timeline">
                  {viewingHistoryArticle.editHistory && viewingHistoryArticle.editHistory.length > 0 ? (
                    viewingHistoryArticle.editHistory.map((rev, index) => (
                      <div key={index} className="addnews-timeline-item">
                        <div className="addnews-timeline-dot" />
                        <div className="addnews-timeline-content">
                          <div className="addnews-timeline-meta">
                            <span className="revision-badge">การแก้ไขครั้งที่ #{rev.revisionNumber || (viewingHistoryArticle.editHistory.length - index)}</span>
                            <span className="timestamp">{rev.displayDate || rev.timestamp}</span>
                          </div>
                          <div className="addnews-timeline-editor">
                            <strong>ผู้แก้ไข:</strong> {rev.editedBy}
                          </div>
                          <p className="addnews-timeline-reason">
                            <strong>หมายเหตุ:</strong> {rev.reason || 'อัปเดตเนื้อหาบทความ'}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="empty-history">ยังไม่มีประวัติการแก้ไขสำหรับบทความนี้</p>
                  )}
                </div>
              </div>

              <div className="addnews-modal-footer">
                <button
                  type="button"
                  className="addnews-btn addnews-btn--secondary"
                  onClick={() => setViewingHistoryArticle(null)}
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
