import { isBucketConfigured, getObject } from '@/lib/storage';

// เสิร์ฟรูปจาก Railway Storage Bucket (bucket เป็น private)
export async function GET(_request, { params }) {
  const { key } = await params;
  const path = (Array.isArray(key) ? key : [key]).join('/');
  if (!isBucketConfigured() || !/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(path)) {
    return new Response('Not found', { status: 404 });
  }

  try {
    const obj = await getObject(path);
    return new Response(obj.Body.transformToWebStream(), {
      headers: {
        'Content-Type': obj.ContentType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
      return new Response('Not found', { status: 404 });
    }
    console.error(err);
    return new Response('Error', { status: 500 });
  }
}
