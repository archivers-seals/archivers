import { requestBlock, seg, Refused } from '@/lib/coord';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { slot } = await req.json();
    const a = await requestBlock(Number(slot));
    return Response.json({ id: a.id, slot: a.slot, seg: a.seg, entry: a.entry, root: (await seg(a.seg))!.root });
  } catch (e) {
    return Response.json({ error: e instanceof Refused ? e.message : 'Could not open the request.' }, { status: e instanceof Refused ? e.status : 500 });
  }
}
