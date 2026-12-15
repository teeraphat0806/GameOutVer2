import HomePage from '@/views/HomePage';
import { loadTrending } from '@/lib/trendingData';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const trending = await loadTrending();
  return <HomePage trending={trending} />;
}
