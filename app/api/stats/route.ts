import { stats } from '@/lib/coord';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await stats(), { headers: { 'cache-control': 'public, s-maxage=20, stale-while-revalidate=60' } });
}
