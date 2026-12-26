// The coordinator: cuts pieces from finalized blocks, hands them out, issues challenges, checks answers,
// closes rounds. It never holds a keeper's copy; it keeps the piece's leaf hashes and checks against them.
import { kv, getJSON, setJSON, mgetJSON, locked, hasRedis, P as PRE } from './kv.ts';
import * as P from './proto/core.ts';
import { verifyText } from './proto/sign.ts';
import { share, roundBudget, boostFor, LAMPORTS } from './proto/pay.ts';
import { finalized, tipSlot, producedSlots, getBlock, rpc } from './rpc.ts';
import { writeMemo, pay, treasuryBalance, signerAddress, treasuryAddress } from './chain.ts';

export const TARGET_COPIES = 20; // a piece stops being handed out first once this many copies were assigned
export const MAX_PIECES = 6; // per device, so every copy can be answered inside one window
export const PAY_MIN = 1_000_000; // lamports owed before a transfer is worth its fee (and clears rent on a new wallet)
export const KEY_DAILY_CAP = LAMPORTS / 10; // per wallet per day, times its boost
export const DAILY_CAP = Math.floor(Number(process.env.ARCH_DAILY_CAP_SOL ?? '10') * LAMPORTS);
export const MINT = process.env.ARCH_MINT || process.env.NEXT_PUBLIC_ARCH_MINT || '';
const TREASURY_RESERVE = 2_000_000;
const ASK_TTL_MS = 10 * 60_000;

export type Seg = { id: number; root: string; chain: string; prev: string; first: number; last: number; entries: P.Entry[]; times: number[]; used: number; txs: number; cutAt: number };
export type Device = { key: string; wallet: string; at: number; copies: string[] };
export type Copy = { id: string; device: string; seg: number; q?: string; tip?: number; seed?: string; state: 'sealing' | 'committed' | 'active'; at: number; proofs: number; misses: number; last?: number };
export type Round = { n: number; blockhash: string; slot: number; openedAt: number; closed?: boolean; count?: number; okCount?: number; bytes?: number; root?: string; chain?: string; prev?: string; memo?: string | null; budget?: number; payTx?: string[] };
export type Result = { d: string; w: string; c: string; s: number; ok: boolean; ms: number; why?: string };
export type Ask = { id: string; slot: number; seg: number; entry: P.Entry; status: 'waiting' | 'served'; at: number; by?: string; ms?: number; first?: number; nodes?: string };
type Meta = { count: number; chain: string; next: number | null; genesis: number | null; blocks: number; txs: number };

const k = (s: string) => PRE + s;
const mem: { seg: Map<number, Seg>; leaves: Map<number, Uint8Array>; data: Map<number, Uint8Array> } = ((globalThis as any).__arch ??= { seg: new Map(), leaves: new Map(), data: new Map() });
export class Refused extends Error { constructor(m: string, public status = 400) { super(m); } }
const no = (m: string, status = 400): never => { throw new Refused(m, status); };

// ───────── pieces
const meta = async (): Promise<Meta> => (await getJSON<Meta>(k('meta'))) ?? { count: 0, chain: P.hex(new Uint8Array(32)), next: null, genesis: null, blocks: 0, txs: 0 };

export async function seg(id: number): Promise<Seg | null> {
  if (!Number.isInteger(id) || id < 0) return null;
  const c = mem.seg.get(id);
  if (c) return c;
  const s = await getJSON<Seg>(k(`seg:${id}`));
  if (s) mem.seg.set(id, s);
  return s;
}
export async function segs(): Promise<Seg[]> {
  const m = await meta();
  const miss = Array.from({ length: m.count }, (_, i) => i).filter((i) => !mem.seg.has(i));
  for (const s of await mgetJSON<Seg>(miss.map((i) => k(`seg:${i}`)))) mem.seg.set(s.id, s);
  return Array.from({ length: m.count }, (_, i) => mem.seg.get(i)!).filter(Boolean);
}
export async function segLeaves(id: number): Promise<Uint8Array> {
  const c = mem.leaves.get(id);
  if (c) return c;
  const v = await kv('GET', k(`seg:${id}:leaves`));
  if (!v) no('unknown piece', 404);
  const b = P.unb64(v);
  mem.leaves.set(id, b);
  return b;
}
const CHUNKS = 8;
export async function segData(id: number): Promise<Uint8Array | null> {
  const c = mem.data.get(id);
  if (c) return c;
  const parts: (string | null)[] = await kv('MGET', ...Array.from({ length: CHUNKS }, (_, i) => k(`seg:${id}:d${i}`)));
  if (parts.some((x) => !x)) return null;
  const b = P.cat(...parts.map((x) => P.unb64(x!)));
  if (mem.data.size > 3) mem.data.clear();
  mem.data.set(id, b);
  return b;
}

/** Cuts the next piece: finalized blocks in slot order from where the last piece stopped, until the next one would not fit or the table is full. */
async function cut(): Promise<Seg> {
  const r = await locked('cut', 90, async () => {
    const m = await meta();
    const tip = await finalized();
    const start = m.next ?? tip.slot - 100;
    const slots = await producedSlots(start, Math.min(start + 120, tip.slot));
    const blocks: P.Block[] = [];
    let used = 0, full = false;
    // eight blocks at a time; a piece of today's blocks takes five or six batches
    for (let at = 0; at < slots.length && !full; at += 8) {
      const batch = slots.slice(at, at + 8);
      const got = await Promise.all(batch.map((slot) => getBlock(slot)));
      for (let j = 0; j < batch.length; j++) {
        const b = got[j];
        if (!b) continue;
        const size = P.BLOCK_HEAD + 64 * b.signatures.length;
        if (used + size > P.BODY || blocks.length === P.MAX_BLOCKS) { full = true; break; }
        blocks.push({ slot: batch[j], parentSlot: b.parentSlot, height: b.blockHeight ?? 0, time: b.blockTime ?? 0, blockhash: b.blockhash, previousBlockhash: b.previousBlockhash, signatures: b.signatures });
        used += size;
      }
    }
    if (!full || !blocks.length) no('Solana has not finalized enough new blocks for the next piece yet. Try again in a few seconds.', 503);
    const prev = P.unhex(m.chain);
    const { piece, entries } = P.pack(m.count, prev, blocks);
    const levels = P.treeOf(piece);
    const root = P.rootOf(levels);
    const s: Seg = {
      id: m.count, root: P.hex(root), chain: P.hex(P.chainNext(prev, root)), prev: m.chain, first: blocks[0].slot, last: blocks[blocks.length - 1].slot,
      entries, times: blocks.map((b) => b.time), used, txs: blocks.reduce((n, b) => n + b.signatures.length, 0), cutAt: Date.now(),
    };
    const step = P.PIECE / CHUNKS;
    for (let i = 0; i < CHUNKS; i++) await kv('SET', k(`seg:${s.id}:d${i}`), P.b64(piece.subarray(i * step, (i + 1) * step)));
    await kv('SET', k(`seg:${s.id}:leaves`), P.b64(levels[0]));
    await setJSON(k(`seg:${s.id}`), s);
    await setJSON(k('meta'), { count: m.count + 1, chain: s.chain, next: s.last + 1, genesis: m.genesis ?? s.first, blocks: m.blocks + blocks.length, txs: m.txs + s.txs } satisfies Meta);
    mem.seg.set(s.id, s); mem.leaves.set(s.id, levels[0]); mem.data.set(s.id, piece);
    return s;
  });
  if (r === 'busy') return no('Another piece is being cut right now. Try again in a few seconds.', 503);
  return r;
}

// ───────── devices and copies
const device = (key: string) => getJSON<Device>(k(`dev:${key}`));
const copy = (id: string) => getJSON<Copy>(k(`copy:${id}`));
const isWallet = (w: unknown): w is string => { try { return typeof w === 'string' && P.unb58(w).length === 32; } catch { return false; } };

async function register(key: string, b: any) {
  if (!isWallet(b.wallet)) no('That is not a Solana address.');
  const d = (await device(key)) ?? { key, wallet: b.wallet, at: Date.now(), copies: [] };
  if (d.wallet !== b.wallet) { await kv('SREM', k(`wd:${d.wallet}`), key); d.wallet = b.wallet; }
  await setJSON(k(`dev:${key}`), d);
  await kv('SADD', k(`wd:${d.wallet}`), key);
  return view(d);
}
async function need(key: string): Promise<Device> {
  return (await device(key)) ?? no('This device is not registered.', 401);
}
/** Gives the device the piece with the fewest copies that it does not hold yet; cuts a new one when there is none. */
async function assign(d: Device) {
  const mine = await mgetJSON<Copy>(d.copies.map((c) => k(`copy:${c}`)));
  const pending = mine.find((c) => c.state !== 'active');
  if (pending) return { copy: pending, seg: await seg(pending.seg), work: P.WORK };
  if (mine.length >= MAX_PIECES) no(`A device keeps at most ${MAX_PIECES} pieces in this version.`);
  const all = await segs();
  const flat: string[] = all.length ? await kv('ZREVRANGE', k('sa'), 0, -1, 'WITHSCORES') : [];
  const assigned = new Map<number, number>();
  for (let i = 0; i < flat.length; i += 2) assigned.set(Number(flat[i]), Number(flat[i + 1]));
  const held = new Set(mine.map((c) => c.seg));
  const open = all.filter((s) => !held.has(s.id)).sort((a, b) => (assigned.get(a.id) ?? 0) - (assigned.get(b.id) ?? 0) || a.id - b.id);
  const s = open.length && (assigned.get(open[0].id) ?? 0) < TARGET_COPIES ? open[0] : await cut().catch((e) => (open.length ? open[0] : Promise.reject(e)));
  const id = P.hex(P.copyId(P.unhex(d.key), P.unhex(s.root)));
  const c: Copy = { id, device: d.key, seg: s.id, state: 'sealing', at: Date.now(), proofs: 0, misses: 0 };
  d.copies.push(id);
  await setJSON(k(`copy:${id}`), c);
  await setJSON(k(`dev:${d.key}`), d);
  await kv('ZINCRBY', k('sa'), 1, String(s.id));
  return { copy: c, seg: s, work: P.WORK };
}
async function own(d: Device, id: unknown): Promise<Copy> {
  if (typeof id !== 'string' || !d.copies.includes(id)) no('This copy does not belong to this device.');
  return (await copy(id as string)) ?? no('Unknown copy.', 404);
}
/** Step 1 of a commitment: the phone sends Q. The newest slot is noted; the challenge will come from a block finalized after it. */
async function commit(d: Device, b: any) {
  const c = await own(d, b.copy);
  if (c.state === 'active') return { state: c.state };
  if (typeof b.q !== 'string' || b.q.length !== 64) no('Bad root.');
  if (c.q !== b.q) { c.q = b.q; c.tip = await tipSlot(); c.seed = undefined; c.state = 'committed'; await setJSON(k(`copy:${c.id}`), c); }
  return { state: c.state, tip: c.tip };
}
/** Step 2: once a block newer than the commitment is finalized, its hash picks the 64 nodes to open. */
async function challenge(d: Device, b: any) {
  const c = await own(d, b.copy);
  if (c.state !== 'committed' || !c.q) return no('Commit a root first.');
  if (!c.seed) {
    const f = await finalized();
    if (f.slot <= c.tip!) return { wait: true, finalized: f.slot, need: c.tip! + 1 };
    c.seed = P.hex(P.commitSeed(P.b58n(f.blockhash, 32), P.unhex(c.id), P.unhex(c.q)));
    await setJSON(k(`copy:${c.id}`), c);
  }
  return { seed: c.seed };
}
/** Step 3: 64 openings, each one re-derived in full against the piece. */
async function openCommit(d: Device, b: any) {
  const c = await own(d, b.copy);
  if (c.state === 'active') return { ok: true };
  if (c.state !== 'committed' || !c.seed || !c.q) return no('Ask for the challenge first.');
  const v = P.verifyCommit(P.unhex(c.id), P.unhex(c.q), P.unhex(c.seed), P.unb64(String(b.proof)), await segLeaves(c.seg));
  if (!v.ok) { c.q = undefined; c.seed = undefined; c.state = 'sealing'; await setJSON(k(`copy:${c.id}`), c); return no(`Commitment refused: ${v.why}.`); }
  c.state = 'active';
  await setJSON(k(`copy:${c.id}`), c);
  await kv('ZINCRBY', k('sc'), 1, String(c.seg));
  await kv('INCR', k('st:copies'));
  return { ok: true };
}

// ───────── rounds
async function openRound(n: number): Promise<Round> {
  const have = await getJSON<Round>(k(`rd:${n}`));
  if (have) return have;
  const f = await finalized();
  const r: Round = { n, blockhash: f.blockhash, slot: f.slot, openedAt: Date.now() };
  if ((await kv('SET', k(`rd:${n}`), JSON.stringify(r), 'NX')) !== 'OK') return (await getJSON<Round>(k(`rd:${n}`)))!;
  await kv('SADD', k('ro'), String(n));
  return r;
}
/** Issues this device's challenge for the current round. The four seconds start here, on the server's clock. */
async function ask(d: Device) {
  const n = P.roundOf(Date.now());
  const r = await openRound(n);
  const fresh = { nonce: P.hex(crypto.getRandomValues(new Uint8Array(16))), t0: Date.now() };
  const set = await kv('SET', k(`nc:${d.key}:${n}`), JSON.stringify(fresh), 'NX', 'EX', 900);
  const rec = set === 'OK' ? fresh : (await getJSON<typeof fresh>(k(`nc:${d.key}:${n}`)))!;
  return { round: n, seed: P.hex(P.roundSeed(P.b58n(r.blockhash, 32), n, P.unhex(d.key), P.unhex(rec.nonce))), left: P.WINDOW_MS - (Date.now() - rec.t0), blockhash: r.blockhash };
}
async function prove(d: Device, b: any, arrived: number) {
  const n = Number(b.round);
  const [rec, r] = await Promise.all([getJSON<{ nonce: string; t0: number }>(k(`nc:${d.key}:${n}`)), getJSON<Round>(k(`rd:${n}`))]);
  if (!rec || !r || r.closed) return no('No open challenge for this round.');
  const ms = arrived - rec.t0;
  const seed = P.roundSeed(P.b58n(r.blockhash, 32), n, P.unhex(d.key), P.unhex(rec.nonce));
  const out: Result[] = [];
  for (const p of Array.isArray(b.proofs) ? b.proofs.slice(0, MAX_PIECES) : []) {
    const c = await own(d, p.copy);
    if (c.state !== 'active' || !c.q) continue;
    if ((await kv('SET', k(`pv:${c.id}:${n}`), '1', 'NX', 'EX', 1800)) !== 'OK') continue;
    const v: P.Verdict = ms > P.WINDOW_MS ? { ok: false, why: `answer arrived after ${ms} ms` } : P.verifyRound(P.unhex(c.id), P.unhex(c.q), seed, P.unb64(String(p.proof)), await segLeaves(c.seg));
    const res: Result = { d: d.key, w: d.wallet, c: c.id, s: c.seg, ok: v.ok, ms, ...(v.ok ? {} : { why: v.why }) };
    // the first accepted proof of each round is kept for a day, whole, so that anyone can verify it again
    if (v.ok) await kv('SET', k(`sp:${n}`), JSON.stringify({ key: d.key, nonce: rec.nonce, copy: c.id, q: c.q, seg: c.seg, ms, proof: String(p.proof) }), 'NX', 'EX', 86400);
    out.push(res);
    c.last = n;
    if (v.ok) c.proofs++; else c.misses++;
    await setJSON(k(`copy:${c.id}`), c);
    await kv('LPUSH', k(`rr:${n}`), JSON.stringify(res));
  }
  const good = out.filter((x) => x.ok).length;
  if (good) {
    await kv('INCRBY', k('st:proofs'), good);
    await kv('INCRBY', k(`w:${d.wallet}:proofs`), good);
    await kv('INCRBY', k(`w:${d.wallet}:bytes`), good * P.PIECE);
  }
  if (out.length) {
    await kv('LPUSH', k(`dl:${d.key}`), JSON.stringify({ n, at: arrived, ms, ok: good, of: out.length, why: out.find((x) => !x.ok)?.why }));
    await kv('LTRIM', k(`dl:${d.key}`), 0, 59);
  }
  return { round: n, ms, results: out.map((x) => ({ copy: x.c, ok: x.ok, why: x.why })) };
}

const resultLeaf = P.resultLeaf;

async function boost(wallet: string): Promise<number> {
  if (!MINT) return 100;
  type B = { a: number; b: number; at: number };
  let rec = await getJSON<B>(k(`bal:${wallet}`));
  if (!rec || Date.now() - rec.at > 4 * 60_000) {
    try {
      const r = await rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { uiAmount: number } } } } } }[] }>('getTokenAccountsByOwner', [wallet, { mint: MINT }, { encoding: 'jsonParsed' }]);
      const now = r.value.reduce((s, a) => s + (a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
      rec = { a: Math.floor(now), b: rec ? rec.a : 0, at: Date.now() };
      await setJSON(k(`bal:${wallet}`), rec);
    } catch { /* keep the last reading */ }
  }
  return rec ? boostFor(Math.min(rec.a, rec.b)) : 100; // the smaller of the last two readings counts
}
export async function boostView(wallet: string) {
  if (!MINT) return { live: false, x100: 100 };
  return { live: true, x100: await boost(wallet) };
}

/** Closes every round whose five minutes are over: results root, chained, written as a Memo when a signer is set, paid when a treasury is set. */
export async function closeRounds(): Promise<void> {
  const open: string[] = await kv('SMEMBERS', k('ro'));
  const now = Date.now();
  for (const n of open.map(Number).sort((a, b) => a - b)) {
    if (now < (n + 1) * P.ROUND_SECONDS * 1000 + P.WINDOW_MS + 2000) continue;
    await locked(`close:${n}`, 60, async () => {
      const r = await getJSON<Round>(k(`rd:${n}`));
      if (!r || r.closed) { await kv('SREM', k('ro'), String(n)); return; }
      const res = ((await kv('LRANGE', k(`rr:${n}`), 0, -1)) as string[]).map((x) => JSON.parse(x) as Result).sort((a, b) => (a.c < b.c ? -1 : 1));
      if (!res.length) { await kv('DEL', k(`rd:${n}`)); await kv('SREM', k('ro'), String(n)); return; }
      const good = res.filter((x) => x.ok);
      const root = P.listRoot(res.map((x) => resultLeaf(n, x)));
      const prev = (await kv('GET', k('rchain'))) ?? P.hex(new Uint8Array(32));
      const chained = P.hex(P.chainNext(P.unhex(prev), root));
      Object.assign(r, { closed: true, count: res.length, okCount: good.length, bytes: good.length * P.PIECE, root: P.hex(root), chain: chained, prev });
      try { r.memo = await writeMemo(P.roundMemo(n, r.root!, chained, good.length, res.length)); } catch { r.memo = null; }
      try { await settle(r, good); } catch { /* a failed payment leaves the amounts owed */ }
      await setJSON(k(`rd:${n}`), r);
      await kv('SET', k('rchain'), chained);
      await kv('ZADD', k('rz'), n, String(n));
      await kv('SREM', k('ro'), String(n));
    });
  }
}
/** Payments are on only when the treasury holds more than its reserve. Read at most once a minute. */
let fundedAt = 0, fundedIs = false;
async function funded(): Promise<boolean> {
  if (!treasuryAddress()) return false;
  if (Date.now() - fundedAt < 60_000) return fundedIs;
  try { fundedIs = ((await treasuryBalance()) ?? 0) > TREASURY_RESERVE; fundedAt = Date.now(); } catch { /* keep the last reading */ }
  return fundedIs;
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
async function settle(r: Round, good: Result[]): Promise<void> {
  const bal = await treasuryBalance();
  if (bal === null || !good.length) return;
  const owedTotal = Number((await kv('GET', k('owed'))) ?? 0);
  const budget = roundBudget(bal - TREASURY_RESERVE - owedTotal, DAILY_CAP);
  r.budget = budget;
  if (budget <= 0) return;
  const wallets = [...new Set(good.map((x) => x.w))];
  const boosts = Object.fromEntries(await Promise.all(wallets.map(async (w) => [w, await boost(w)] as const)));
  const parts = share(budget, good.map((x) => ({ wallet: x.w, bytes: P.PIECE, boost: boosts[x.w] })));
  const due: { wallet: string; lamports: number }[] = [];
  for (const w of wallets) {
    const dk = k(`day:${day(r.n * P.ROUND_SECONDS * 1000)}:${w}`);
    const room = Math.max(0, Math.floor((KEY_DAILY_CAP * boosts[w]) / 100) - Number((await kv('GET', dk)) ?? 0));
    const amount = Math.min(parts[w] ?? 0, room);
    if (amount <= 0) continue;
    await kv('INCRBY', dk, amount); await kv('EXPIRE', dk, 172800);
    await kv('INCRBY', k('owed'), amount);
    const owed = Number(await kv('INCRBY', k(`w:${w}:owed`), amount));
    if (owed >= PAY_MIN) due.push({ wallet: w, lamports: owed });
  }
  r.payTx = [];
  for (let i = 0; i < due.length; i += 8) {
    const batch = due.slice(i, i + 8);
    const sig = await pay(batch, `archivers:v${P.VERSION}:pay:${r.n}`);
    if (!sig) break;
    r.payTx.push(sig);
    for (const p of batch) {
      await kv('INCRBY', k(`w:${p.wallet}:owed`), -p.lamports);
      await kv('INCRBY', k(`w:${p.wallet}:paid`), p.lamports);
      await kv('INCRBY', k('owed'), -p.lamports);
      await kv('INCRBY', k('st:paid'), p.lamports);
      const row = JSON.stringify({ wallet: p.wallet, lamports: p.lamports, round: r.n, tx: sig, at: Date.now() });
      await kv('LPUSH', k('pay'), row); await kv('LTRIM', k('pay'), 0, 199);
      await kv('LPUSH', k(`wp:${p.wallet}`), row); await kv('LTRIM', k(`wp:${p.wallet}`), 0, 49);
    }
  }
}

// ───────── ask for a block
export async function requestBlock(slot: number): Promise<Ask> {
  if (!Number.isInteger(slot) || slot < 0) no('Enter a slot number.');
  const s = (await segs()).find((x) => slot >= x.first && slot <= x.last);
  const entry = s?.entries.find((e) => e.slot === slot);
  if (!s || !entry) return no(s ? 'That slot was skipped by Solana: no block was produced in it.' : 'That slot is not in a piece yet.', 404);
  const a: Ask = { id: P.hex(crypto.getRandomValues(new Uint8Array(8))), slot, seg: s.id, entry, status: 'waiting', at: Date.now() };
  await setJSON(k(`ask:${a.id}`), a, 'EX', 3600);
  await kv('SADD', k('asks'), a.id);
  return a;
}
export const getAsk = (id: string) => getJSON<Ask>(k(`ask:${id}`));
export async function openAsks(): Promise<{ id: string; seg: number; entry: P.Entry }[]> {
  const ids: string[] = await kv('SMEMBERS', k('asks'));
  if (!ids.length) return [];
  const all = await mgetJSON<Ask>(ids.map((i) => k(`ask:${i}`)));
  const live = all.filter((a) => a.status === 'waiting' && Date.now() - a.at < ASK_TTL_MS);
  for (const id of ids) if (!live.some((a) => a.id === id)) await kv('SREM', k('asks'), id);
  return live.map((a) => ({ id: a.id, seg: a.seg, entry: a.entry }));
}
/** A keeper answers a request with the original nodes it unsealed; each must hash to the piece's own leaf. */
async function serve(d: Device, b: any) {
  const a = (await getAsk(String(b.ask))) ?? no('Unknown request.', 404);
  if (a.status === 'served') return { ok: true, already: true };
  const c = await own(d, b.copy);
  if (c.state !== 'active' || c.seg !== a.seg) no('This copy does not cover that block.');
  const [first, last] = P.nodeSpan(a.entry.offset, a.entry.length);
  const nodes = P.unb64(String(b.nodes));
  if (nodes.length !== (last - first + 1) * P.NODE) no('Wrong number of nodes.');
  const leaves = await segLeaves(a.seg);
  for (let i = first; i <= last; i++) {
    if (!P.eq(P.leafHash(nodes.subarray((i - first) * P.NODE, (i - first + 1) * P.NODE)), leaves.subarray(i * 32, i * 32 + 32))) no(`Node ${i} does not match the piece.`);
  }
  Object.assign(a, { status: 'served', by: d.wallet, ms: Date.now() - a.at, first, nodes: b.nodes });
  await setJSON(k(`ask:${a.id}`), a, 'EX', 3600);
  await kv('SREM', k('asks'), a.id);
  await kv('INCR', k('st:served'));
  await kv('INCR', k(`w:${d.wallet}:served`));
  return { ok: true };
}

// ───────── views
async function totals(wallet: string) {
  const [proofs, bytes, owed, paid, served]: (string | null)[] = await kv('MGET', ...['proofs', 'bytes', 'owed', 'paid', 'served'].map((f) => k(`w:${wallet}:${f}`)));
  return { proofs: Number(proofs ?? 0), bytes: Number(bytes ?? 0), owed: Number(owed ?? 0), paid: Number(paid ?? 0), served: Number(served ?? 0) };
}
async function view(d: Device) {
  const copies = await mgetJSON<Copy>(d.copies.map((c) => k(`copy:${c}`)));
  const log = ((await kv('LRANGE', k(`dl:${d.key}`), 0, 29)) as string[]).map((x) => JSON.parse(x));
  return { key: d.key, wallet: d.wallet, copies, log, totals: await totals(d.wallet), boost: await boostView(d.wallet), paying: await funded(), round: P.roundOf(Date.now()) };
}
export async function walletView(wallet: string) {
  if (!isWallet(wallet)) return null;
  const keys: string[] = await kv('SMEMBERS', k(`wd:${wallet}`));
  const devs = await mgetJSON<Device>(keys.map((x) => k(`dev:${x}`)));
  const copies = await mgetJSON<Copy>(devs.flatMap((d) => d.copies).map((c) => k(`copy:${c}`)));
  const payments = ((await kv('LRANGE', k(`wp:${wallet}`), 0, 29)) as string[]).map((x) => JSON.parse(x));
  const log = (await Promise.all(devs.map(async (d) => ((await kv('LRANGE', k(`dl:${d.key}`), 0, 19)) as string[]).map((x) => JSON.parse(x))))).flat().sort((a, b) => b.at - a.at).slice(0, 20);
  return { wallet, devices: devs.length, copies, payments, log, totals: await totals(wallet), boost: await boostView(wallet), paying: await funded() };
}
export async function stats() {
  const m = await meta();
  const [proofs, served, paid, copies]: (string | null)[] = await kv('MGET', k('st:proofs'), k('st:served'), k('st:paid'), k('st:copies'));
  const last: string[] = await kv('ZREVRANGE', k('rz'), 0, 0);
  return {
    pieces: m.count, blocks: m.blocks, txs: m.txs, genesis: m.genesis, next: m.next, chain: m.chain, bytes: m.count * P.PIECE,
    proofs: Number(proofs ?? 0), served: Number(served ?? 0), paid: Number(paid ?? 0), copies: Number(copies ?? 0), lastClosed: last.length ? Number(last[0]) : null,
    round: P.roundOf(Date.now()), verify: '/verify', durable: hasRedis(), signer: signerAddress(), treasury: treasuryAddress(), paying: await funded(), mint: MINT || null,
  };
}
export async function segCopies(): Promise<Map<number, number>> {
  const flat: string[] = await kv('ZREVRANGE', k('sc'), 0, -1, 'WITHSCORES');
  const m = new Map<number, number>();
  for (let i = 0; i < flat.length; i += 2) m.set(Number(flat[i]), Number(flat[i + 1]));
  return m;
}
export async function rounds(limit = 30): Promise<Round[]> {
  const ids: string[] = await kv('ZREVRANGE', k('rz'), 0, limit - 1);
  return (await mgetJSON<Round>(ids.map((n) => k(`rd:${n}`)))).sort((a, b) => b.n - a.n);
}
export async function round(n: number): Promise<{ round: Round; results: Result[] } | null> {
  const r = await getJSON<Round>(k(`rd:${n}`));
  if (!r) return null;
  const results = ((await kv('LRANGE', k(`rr:${n}`), 0, -1)) as string[]).map((x) => JSON.parse(x) as Result);
  return { round: r, results };
}
/** Everything a stranger needs to recompute a closed round: the answers, and the chain value it was linked to. */
export async function roundAudit(n: number) {
  const data = await round(n);
  if (!data || !data.round.closed) return null;
  const r = data.round;
  let prev = r.prev;
  if (!prev) { // rounds closed before the link was stored: it is the chain value of the closed round before
    const before: string[] = await kv('ZREVRANGEBYSCORE', k('rz'), `(${n}`, '-inf', 'LIMIT', 0, 1);
    prev = before.length ? (await getJSON<Round>(k(`rd:${before[0]}`)))?.chain : P.hex(new Uint8Array(32));
  }
  return { n: r.n, root: r.root, chain: r.chain, prev: prev ?? null, memo: r.memo ?? null, good: r.okCount, all: r.count, signer: signerAddress(), results: data.results.map((x) => ({ d: x.d, c: x.c, s: x.s, ok: x.ok })) };
}
/** One accepted proof of a round, as the keeper sent it, with everything needed to verify it elsewhere. */
export async function roundProof(n: number) {
  const [sp, r] = await Promise.all([getJSON<{ key: string; nonce: string; copy: string; q: string; seg: number; ms: number; proof: string }>(k(`sp:${n}`)), getJSON<Round>(k(`rd:${n}`))]);
  if (!sp || !r) return null;
  const s = await seg(sp.seg);
  return { round: n, blockhash: r.blockhash, slot: r.slot, work: P.WORK, pieceRoot: s?.root ?? null, ...sp };
}
export const payments = async (limit = 20) => ((await kv('LRANGE', k('pay'), 0, limit - 1)) as string[]).map((x) => JSON.parse(x));

// ───────── the signed endpoint
/** Every keeper request is a JSON text signed by the device key. `arrived` is taken before anything else runs. */
export async function handle(key: string, text: string, sig: string, arrived: number): Promise<unknown> {
  if (typeof key !== 'string' || key.length !== 64 || !verifyText(key, text, sig)) no('Bad signature.', 401);
  if (process.env.VERCEL && !hasRedis()) no('The coordinator has no database connected yet, so it cannot hand out pieces. The keeper opens as soon as it is.', 503);
  const b = JSON.parse(text);
  if (Math.abs(arrived - Number(b.ts)) > 120_000) no('This request is too old. Check the clock of the device.', 401);
  if (b.op === 'register') return register(key, b);
  const d = await need(key);
  switch (b.op) {
    case 'status': return view(d);
    case 'assign': return assign(d);
    case 'commit': return commit(d, b);
    case 'challenge': return challenge(d, b);
    case 'open': return openCommit(d, b);
    case 'ask': return ask(d);
    case 'prove': return prove(d, b, arrived);
    case 'serve': return serve(d, b);
  }
  return no('Unknown operation.');
}
