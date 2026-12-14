import { errorJson, json, withStaff } from '@/lib/api';
import { isBucketConfigured, putObject } from '@/lib/storage';

const MAX_BYTES = 10 * 1024 * 1024;
const EXT_BY_TYPE = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

// อัปโหลดรูปขึ้น Railway Storage Bucket แล้วคืน URL ที่เสิร์ฟผ่าน /api/images/...
export async function POST(request) {
  return withStaff(async () => {
    if (!isBucketConfigured()) return errorJson('ยังไม่ได้ตั้งค่า Railway Storage Bucket', 503);

    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return errorJson('ไม่พบไฟล์รูปภาพ');

    const ext = EXT_BY_TYPE[file.type];
    if (!ext) return errorJson('รองรับเฉพาะไฟล์ JPG, PNG, WEBP, GIF, AVIF');
    if (file.size > MAX_BYTES) return errorJson('ไฟล์ใหญ่เกิน 10MB');

    const folder = String(form.get('folder') || 'covers').replace(/[^a-zA-Z0-9_-]/g, '') || 'covers';
    const key = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    await putObject(key, Buffer.from(await file.arrayBuffer()), file.type);
    return json({ url: `/api/images/${key}` });
  });
}
