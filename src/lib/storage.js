import 'server-only';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

// Railway Storage Bucket เป็น S3-compatible และเป็น private
// จึงอัปโหลดผ่าน API ของเรา และเสิร์ฟรูปกลับผ่าน /api/images/<key>

// รองรับทั้งชื่อตัวแปร BUCKET_* และชื่อที่ Railway Bucket สร้างให้ (BUCKET, ENDPOINT, ACCESS_KEY_ID, ...)
const env = () => ({
  bucket: process.env.BUCKET_NAME || process.env.BUCKET,
  endpoint: process.env.BUCKET_ENDPOINT || process.env.ENDPOINT,
  region: process.env.BUCKET_REGION || process.env.REGION || 'auto',
  accessKeyId: process.env.BUCKET_ACCESS_KEY_ID || process.env.ACCESS_KEY_ID,
  secretAccessKey: process.env.BUCKET_SECRET_ACCESS_KEY || process.env.SECRET_ACCESS_KEY,
});

let client;

export function isBucketConfigured() {
  const e = env();
  return Boolean(e.bucket && e.endpoint && e.accessKeyId && e.secretAccessKey);
}

function getClient() {
  if (!client) {
    const e = env();
    client = new S3Client({
      region: e.region,
      endpoint: e.endpoint,
      // MinIO และ S3 ที่ตั้ง endpoint เอง ต้องใช้แบบ path (โดเมน/ชื่อ-bucket/ไฟล์)
      // ถ้าใช้แบบ subdomain (ชื่อ-bucket.โดเมน) ใบรับรอง SSL ของ Railway จะไม่ครอบคลุม
      // ปิดได้ด้วย BUCKET_FORCE_PATH_STYLE=false
      forcePathStyle: process.env.BUCKET_FORCE_PATH_STYLE !== 'false',
      credentials: { accessKeyId: e.accessKeyId, secretAccessKey: e.secretAccessKey },
    });
  }
  return client;
}

export async function putObject(key, body, contentType) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: env().bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );
}

export async function getObject(key) {
  return getClient().send(new GetObjectCommand({ Bucket: env().bucket, Key: key }));
}
