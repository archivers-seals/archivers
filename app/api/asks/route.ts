import { openAsks } from '@/lib/coord';

export const dynamic = 'force-dynamic';

/** Block requests waiting for a keeper. Keepers poll this; the edge cache absorbs the polling. */
export async function GET() {
  return Response.json({ asks: await openAsks() }, { headers: { 'cache-control': 'public, s-maxage=8, stale-while-revalidate=4' } });
}
