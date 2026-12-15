// แปลงเนื้อหาระหว่างข้อความธรรมดา (ย่อหน้าคั่นด้วยบรรทัดว่าง) กับ HTML ของตัวเขียน

const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function textToHtml(text) {
  const paragraphs = String(text || '')
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
}

export function htmlToText(html) {
  if (!html) return '';
  const withBreaks = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|blockquote|li|pre)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');
  const decoded = withBreaks
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
  return decoded.replace(/\n{3,}/g, '\n\n').trim();
}

// ว่างจริงไหม (ไม่มีตัวอักษรและไม่มีรูป)
export function isHtmlEmpty(html) {
  if (!html) return true;
  if (/<img\s/i.test(html)) return false;
  return !htmlToText(html).trim();
}
