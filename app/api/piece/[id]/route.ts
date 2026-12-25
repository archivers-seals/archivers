import { seg, segData } from '@/lib/coord';

export const dynamic = 'force-dynamic';

/** The piece itself: 1 MiB, exactly as cut. It never changes, so it can be cached for good. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const s = await seg(id);
  const data = s && (await segData(id));
  if (!s || !data) return Response.json({ error: 'Unknown piece.' }, { status: 404 });
  return new Response(data as BodyInit, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable', 'x-piece-root': s.root } });
}
