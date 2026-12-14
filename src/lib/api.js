import 'server-only';
import { NextResponse } from 'next/server';
import { getStaff } from '@/auth';

export function json(data, init) {
  return NextResponse.json(data, init);
}

export function errorJson(message, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** เรียก handler เฉพาะเมื่อเป็นทีมงานที่ล็อกอินแล้ว */
export async function withStaff(handler) {
  const staff = await getStaff();
  if (!staff) return errorJson('ต้องเข้าสู่ระบบทีมงานก่อน', 401);
  try {
    return await handler(staff);
  } catch (err) {
    console.error(err);
    return errorJson(err?.message || 'เกิดข้อผิดพลาดในเซิร์ฟเวอร์', 500);
  }
}

export function staffName(staff) {
  return staff.email ? staff.email.split('@')[0] : 'staff';
}
