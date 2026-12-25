import { seg, segLeaves } from '@/lib/coord';

export const dynamic = 'force-dynamic';

/** The 1,024 leaf hashes of a piece (32 KiB): enough to rebuild its root and check any node against it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const s = await seg(id);
  if (!s) return Response.json({ error: 'Unknown piece.' }, { status: 404 });
  return new Response((await segLeaves(id)) as BodyInit, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable', 'x-piece-root': s.root } });
}
