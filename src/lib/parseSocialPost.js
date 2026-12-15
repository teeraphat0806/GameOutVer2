// แปลงข้อความโพสต์ที่คัดลอกจาก Facebook / X -> ข้อมูลบทความ (หัวข้อ, คำโปรย, เนื้อหา, แท็ก)
// ใช้กับกล่อง "วางโพสต์ Facebook" ในหน้าทีมงาน — ไม่ต้องใช้ API หรือ token

const HASHTAG = /#[\p{L}\p{M}\p{N}_]+/gu;
// บรรทัดคั่นย่อหน้าแบบที่เพจนิยมใช้ เช่น "." หรือ "-"
const SEPARATOR_LINE = /^[.\-–—_•·]+$/;
// แฮชแท็กทั่วไปที่ไม่ต้องใช้เป็นแท็กบทความ
const GENERIC_TAGS = new Set(['gameout', 'ข่าวเกม', 'เกม', 'game', 'games', 'gaming']);

function shorten(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function parseSocialPost(raw, { maxTags = 3, sourceUrl = '' } = {}) {
  const text = String(raw || '')
    .replace(/\r\n?/g, '\n')
    // ลิงก์แบบ markdown ที่ติดมาตอนคัดลอก: [#Tag](https://facebook.com/hashtag/...) -> #Tag
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)\s]*\)/g, '$1')
    // ปุ่ม "ดูเพิ่มเติม" ที่ติดมาตอนคัดลอกจากฟีด
    .replace(/(…|\.\.\.)?\s*(ดูเพิ่มเติม|See more)\s*$/gim, '');

  // แบ่งย่อหน้าด้วยบรรทัดว่าง หรือบรรทัดที่มีแค่ "."
  const paragraphs = [];
  let current = [];
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (!line || SEPARATOR_LINE.test(line)) {
      if (current.length) paragraphs.push(current.join('\n'));
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) paragraphs.push(current.join('\n'));

  const isTagOnly = (p) => p.replace(HASHTAG, '').trim() === '';
  const body = paragraphs.filter((p) => !isTagOnly(p));
  const tagBlock = paragraphs.filter(isTagOnly);

  // แท็ก: เอาจากบล็อกแฮชแท็กท้ายโพสต์ก่อน แล้วค่อยแฮชแท็กในเนื้อหา, ตัดตัวซ้ำและแท็กทั่วไป
  const ordered = [...tagBlock, ...body].flatMap((p) => p.match(HASHTAG) || []).map((t) => t.slice(1));
  const tags = [...new Map(ordered.map((t) => [t.toLowerCase(), t])).values()]
    .filter((t) => !GENERIC_TAGS.has(t.toLowerCase()))
    .slice(0, maxTags);

  const first = body[0] || '';
  const title = shorten(first.split('\n')[0], 100);
  const excerpt = shorten(first.replace(/\n/g, ' '), 200);

  // หน้าบทความแบ่งย่อหน้าด้วยบรรทัดว่าง จึงให้ทุกบรรทัดของโพสต์เป็นย่อหน้าของตัวเอง
  const contentParts = body.flatMap((p) => p.split('\n'));
  const url = String(sourceUrl || '').trim();
  if (url) contentParts.push(`ลิงก์แหล่งข้อมูล: ${url}`);
  const content = contentParts.join('\n\n');

  return {
    title,
    excerpt,
    content,
    tags,
    readTime: Math.max(1, Math.ceil(content.length / 800)),
  };
}
