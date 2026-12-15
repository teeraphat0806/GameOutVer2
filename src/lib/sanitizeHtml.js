import sanitizeHtml from 'sanitize-html';

// อนุญาตเฉพาะแท็กที่ตัวเขียนบทความสร้างได้ ตัดสคริปต์/สไตล์/event handler ทิ้งทั้งหมด
const OPTIONS = {
  allowedTags: [
    'p', 'br', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'a',
    'blockquote', 'ul', 'ol', 'li', 'hr', 'img', 'code', 'pre',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'loading', 'class'],
  },
  allowedClasses: { img: ['rte-image'] },
  allowedSchemes: ['https', 'http', 'mailto'],
  allowedSchemesByTag: { img: ['https', 'http'] },
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer nofollow' },
    }),
  },
  // รูปที่อัปโหลดเข้าระบบเราเป็น path /api/images/... (ไม่มี scheme) ต้องยอมให้ผ่าน
  exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
};

export function sanitizeArticleHtml(html) {
  return sanitizeHtml(String(html || ''), OPTIONS).trim();
}
