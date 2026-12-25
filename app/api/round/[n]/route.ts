import { roundAudit } from '@/lib/coord';

export const dynamic = 'force-dynamic';

/** A closed round in full: every answer, the root they were hashed into and the chain value before it. Enough to recompute it elsewhere. */
export async function GET(_: Request, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  const a = Number.isInteger(n) ? await roundAudit(n) : null;
  if (!a) return Response.json({ error: 'Unknown round, or not closed yet.' }, { status: 404 });
  return Response.json(a, { headers: { 'cache-control': 'public, s-maxage=60' } });
}
