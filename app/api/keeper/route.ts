import { after } from 'next/server';
import { handle, closeRounds, Refused } from '@/lib/coord';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// One route for every keeper request, so a challenge and its answer meet the same warm function.
export async function POST(req: Request) {
  const arrived = Date.now();
  try {
    const { key, text, sig } = await req.json();
    const out = await handle(key, text, sig, arrived);
    after(() => closeRounds().catch(() => {}));
    return Response.json(out);
  } catch (e) {
    const status = e instanceof Refused ? e.status : 500;
    return Response.json({ error: e instanceof Refused ? e.message : 'The coordinator could not answer. Try again.', detail: status === 500 ? String((e as Error).message).slice(0, 200) : undefined }, { status });
  }
}
