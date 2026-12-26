import { roundProof } from '@/lib/coord';

export const dynamic = 'force-dynamic';

/** The first proof accepted in a round, exactly as the keeper sent it. Kept for a day. */
export async function GET(_: Request, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  const p = Number.isInteger(n) ? await roundProof(n) : null;
  if (!p) return Response.json({ error: 'No proof is kept for this round. Proofs are kept for one day.' }, { status: 404 });
  return Response.json(p, { headers: { 'cache-control': 'public, s-maxage=300' } });
}
