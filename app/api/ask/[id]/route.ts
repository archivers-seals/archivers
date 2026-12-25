import { getAsk, seg } from '@/lib/coord';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await getAsk((await params).id);
  if (!a) return Response.json({ error: 'This request has expired.' }, { status: 404 });
  return Response.json({ ...a, root: (await seg(a.seg))!.root }, { headers: { 'cache-control': 'no-store' } });
}
