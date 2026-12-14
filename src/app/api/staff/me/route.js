import { getStaff } from '@/auth';
import { json } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  const staff = await getStaff();
  return json({ staff });
}
