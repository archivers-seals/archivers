// The keeper, as it runs in a phone's browser: device key, sealing, rounds, block requests.
// Everything the phone holds lives in IndexedDB; this object can be thrown away and rebuilt from it.
import * as P from '../proto/core.ts';
import { newSecret, publicOf, signText } from '../proto/sign.ts';
import { idb } from './idb.ts';

export type SegLite = { id: number; root: string; first: number; last: number; entries: P.Entry[]; txs: number };
export type Piece = { copy: string; seg: SegLite; q: string };
export type LogRow = { n: number; at: number; ms: number; ok: number; of: number; why?: string };
export type Phase = 'boot' | 'new' | 'assigning' | 'downloading' | 'sealing' | 'committing' | 'finality' | 'opening' | 'holding';
export type State = {
  phase: Phase; error?: string; wallet?: string; key?: string;
  seal?: { seg: number; done: number; rate: number; from: number; since: number };
  pieces: Piece[]; adding: boolean;
  round: number; nextIn: number; answered: number | null; working: boolean;
  lit: number[]; log: LogRow[];
  totals: { proofs: number; bytes: number; owed: number; paid: number; served: number };
  boost: { live: boolean; x100: number }; paying: boolean;
  persisted: boolean | null; serving?: { slot: number; done: number; of: number }; check?: string; online: boolean;
};
type Dev = { secret: string; key: string; wallet: string };
type Loaded = Piece & { id: Uint8Array; sealed: Uint8Array; levels: Uint8Array[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mkWorker = () => new Worker(new URL('./seal.worker.ts', import.meta.url), { type: 'module' });

export class Keeper {
  state: State = { phase: 'boot', pieces: [], adding: false, round: 0, nextIn: 0, answered: null, working: false, lit: [], log: [], totals: { proofs: 0, bytes: 0, owed: 0, paid: 0, served: 0 }, boost: { live: false, x100: 100 }, paying: false, persisted: null, online: true };
  private subs = new Set<() => void>();
  private dev: Dev | null = null;
  private held: Loaded[] = [];
  private skew = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private worker: Worker | null = null;
  private tries = new Map<number, number>();
  private retryAt = 0;
  private askAt = 0;
  private dead = false;

  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  get = () => this.state;
  private set(p: Partial<State>) { this.state = { ...this.state, ...p }; this.subs.forEach((f) => f()); }
  private now = () => Date.now() + this.skew;

  private async api<T = any>(op: string, extra: object = {}, retry = true): Promise<T> {
    const d = this.dev!;
    const text = JSON.stringify({ op, ts: this.now(), ...extra });
    const r = await fetch('/api/keeper', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: d.key, text, sig: signText(P.unhex(d.secret), text) }) });
    const date = r.headers.get('date');
    if (date) this.skew = Date.parse(date) - Date.now();
    const j = await r.json().catch(() => ({ error: 'The coordinator sent an unreadable answer.' }));
    if (r.status === 401 && retry && /too old/.test(j.error ?? '')) return this.api(op, extra, false);
    if (!r.ok) throw Object.assign(new Error(j.error ?? `HTTP ${r.status}`), { status: r.status });
    return j as T;
  }

  async start(): Promise<void> {
    try {
      if (navigator.storage?.persisted) this.set({ persisted: await navigator.storage.persisted() });
      this.dev = (await idb.get<Dev>('device')) ?? null;
      if (this.dead) return;
      if (!this.dev) return this.set({ phase: 'new' });
      this.set({ wallet: this.dev.wallet, key: this.dev.key });
      for (const p of (await idb.get<Piece[]>('held')) ?? []) {
        const sealed = await idb.get<Uint8Array>(`sealed:${p.copy}`);
        if (sealed?.length === P.PIECE) this.held.push({ ...p, id: P.unhex(p.copy), sealed, levels: P.treeOf(sealed) });
      }
      this.set({ pieces: this.held.map(({ copy, seg, q }) => ({ copy, seg, q })) });
      this.timer ??= setInterval(() => this.tick(), 1000);
      let st: any;
      try { st = await this.api('status'); } catch (e: any) {
        if (e.status !== 401) throw e;
        st = await this.api('register', { wallet: this.dev.wallet });
      }
      this.absorb(st);
      if (this.dead) return;
      const pending = (st.copies as { state: string }[]).some((c) => c.state !== 'active');
      if (pending || !this.held.length) await this.sealFlow();
      else this.set({ phase: 'holding' });
    } catch (e) { this.fail(e); }
  }
  private fail(e: unknown) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    this.set({ error: offline ? 'No connection. The keeper will carry on when the phone is back online.' : (e as Error).message, online: !offline, adding: false, working: false });
  }
  private absorb(st: any) { this.set({ totals: st.totals, boost: st.boost, paying: st.paying, log: st.log ?? this.state.log }); }

  async register(wallet: string): Promise<void> {
    try {
      this.set({ error: undefined });
      if (navigator.storage?.persist) this.set({ persisted: await navigator.storage.persist() });
      const secret = newSecret();
      this.dev = { secret: P.hex(secret), key: P.hex(publicOf(secret)), wallet: wallet.trim() };
      const st = await this.api('register', { wallet: this.dev.wallet });
      await idb.set('device', this.dev);
      this.set({ wallet: this.dev.wallet, key: this.dev.key });
      this.absorb(st);
      this.timer ??= setInterval(() => this.tick(), 1000);
      await this.sealFlow();
    } catch (e) { if (this.state.phase === 'new') this.dev = null; this.fail(e); }
  }
  retry(): void {
    this.set({ error: undefined });
    if (!this.dev) return;
    if (this.state.phase !== 'holding' || this.state.adding) void this.sealFlow();
  }
  async takeAnother(): Promise<void> { if (!this.state.adding && this.state.phase === 'holding') await this.sealFlow(); }

  /** Assign → download → check the root → seal → commit → wait for a later block → open 64 nodes. Resumable at every step. */
  private async sealFlow(): Promise<void> {
    const first = !this.held.length;
    const phase = (p: Phase) => { if (first) this.set({ phase: p }); };
    try {
      this.set({ error: undefined, adding: !first });
      phase('assigning');
      const a = await this.api<{ copy: { id: string; state: string }; seg: SegLite; work: number }>('assign');
      if (a.work !== P.WORK) throw new Error('This page is out of date. Reload it.');
      const seg: SegLite = { id: a.seg.id, root: a.seg.root, first: a.seg.first, last: a.seg.last, entries: a.seg.entries, txs: a.seg.txs };
      const id = P.unhex(a.copy.id);
      let sealed = await idb.get<Uint8Array>(`sealed:${a.copy.id}`);
      if (!sealed || sealed.length !== P.PIECE) {
        phase('downloading');
        let piece = await idb.get<Uint8Array>(`piece:${seg.id}`);
        if (!piece || piece.length !== P.PIECE) {
          const r = await fetch(`/api/piece/${seg.id}`);
          if (!r.ok) throw new Error('The piece could not be downloaded.');
          piece = new Uint8Array(await r.arrayBuffer());
        }
        if (P.hex(P.rootOf(P.treeOf(piece))) !== seg.root) { await idb.del(`piece:${seg.id}`); throw new Error('The downloaded piece does not match its root. Nothing was kept.'); }
        await idb.set(`piece:${seg.id}`, piece);
        const part = await idb.get<{ copy: string; next: number; sealed: Uint8Array }>('partial');
        const from = part && part.copy === a.copy.id ? part.next : 0;
        this.set({ seal: { seg: seg.id, done: from, rate: 0, from, since: Date.now() } });
        phase('sealing');
        sealed = await this.seal(id, piece, from ? part!.sealed : new Uint8Array(0), from, a.copy.id);
        await idb.set(`sealed:${a.copy.id}`, sealed);
        await idb.del('partial');
        await idb.del(`piece:${seg.id}`);
      }
      const levels = P.treeOf(sealed);
      const q = P.hex(P.rootOf(levels));
      phase('committing');
      await this.api('commit', { copy: a.copy.id, q });
      phase('finality');
      let seed = '';
      for (let i = 0; i < 60 && !seed && !this.dead; i++) {
        const c = await this.api<{ wait?: boolean; seed?: string }>('challenge', { copy: a.copy.id });
        if (c.seed) seed = c.seed; else await sleep(2500);
      }
      if (!seed) throw new Error('Solana did not finalize a new block in time. Try again.');
      phase('opening');
      await this.api('open', { copy: a.copy.id, proof: P.b64(P.open(P.commitList(P.unhex(seed), id), sealed, levels)) });
      const piece: Piece = { copy: a.copy.id, seg, q };
      this.held.push({ ...piece, id, sealed, levels });
      const pieces = this.held.map(({ copy, seg, q }) => ({ copy, seg, q }));
      await idb.set('held', pieces);
      this.set({ pieces, phase: 'holding', adding: false, seal: undefined });
    } catch (e) { this.fail(e); }
  }
  private seal(id: Uint8Array, piece: Uint8Array, sealed: Uint8Array, from: number, copy: string): Promise<Uint8Array> {
    return new Promise((res, rej) => {
      this.worker?.terminate();
      const w = (this.worker = mkWorker());
      w.onerror = (e) => rej(new Error(e.message || 'Sealing stopped.'));
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') this.set({ seal: { ...this.state.seal!, done: m.done, rate: m.rate } });
        else if (m.type === 'checkpoint') void idb.set('partial', { copy, next: m.next, sealed: m.sealed }).catch(() => {});
        else if (m.type === 'sealed') { w.terminate(); this.worker = null; res(m.sealed); }
      };
      w.postMessage({ type: 'seal', id, piece, sealed, from });
    });
  }

  private tick(): void {
    const now = this.now();
    const round = P.roundOf(now);
    const nextIn = Math.ceil(((round + 1) * P.ROUND_SECONDS * 1000 - now) / 1000);
    if (round !== this.state.round || nextIn !== this.state.nextIn) this.set({ round, nextIn });
    if (!this.held.length || this.state.working || !this.dev) return;
    const jitter = 3 + (parseInt(this.dev.key.slice(0, 2), 16) % 28); // spread keepers over the start of the round
    if (this.state.answered !== round && now - round * P.ROUND_SECONDS * 1000 >= jitter * 1000 && now >= this.retryAt && (this.tries.get(round) ?? 0) < 3 && nextIn > 8) void this.doRound(round);
    else if (now - this.askAt > 12000 && !this.state.serving && document.visibilityState === 'visible') { this.askAt = now; void this.serveAsks(); }
  }
  private async doRound(round: number): Promise<void> {
    this.set({ working: true });
    this.tries.set(round, (this.tries.get(round) ?? 0) + 1);
    try {
      const a = await this.api<{ round: number; seed: string; left: number }>('ask');
      const seed = P.unhex(a.seed);
      const proofs = this.held.map((h) => ({ copy: h.copy, proof: P.b64(P.open(P.roundList(seed, h.id), h.sealed, h.levels)) }));
      const r = await this.api<{ round: number; ms: number; results: { copy: string; ok: boolean; why?: string }[] }>('prove', { round: a.round, proofs });
      this.set({ answered: a.round, lit: P.positions(seed, this.held[0].id, P.ROUND_OPENINGS), error: undefined, online: true });
      const ok = r.results.filter((x) => x.ok).length;
      if (r.results.length) this.set({ log: [{ n: a.round, at: this.now(), ms: r.ms, ok, of: r.results.length, why: r.results.find((x) => !x.ok)?.why }, ...this.state.log.filter((l) => l.n !== a.round)].slice(0, 30) });
      this.api('status').then((st) => this.absorb(st)).catch(() => {});
    } catch (e: any) {
      this.retryAt = this.now() + 20000;
      if (e.status && e.status < 500) this.set({ answered: round });
      this.set({ online: navigator.onLine !== false });
    } finally { this.set({ working: false }); }
  }

  /** Someone asked for a block this phone holds: read its nodes back out of the sealed copy and hand them over. */
  private async serveAsks(): Promise<void> {
    try {
      const { asks } = (await (await fetch('/api/asks')).json()) as { asks: { id: string; seg: number; entry: P.Entry }[] };
      const a = asks.find((x) => this.held.some((h) => h.seg.id === x.seg));
      if (!a) return;
      const h = this.held.find((x) => x.seg.id === a.seg)!;
      const [first, last] = P.nodeSpan(a.entry.offset, a.entry.length);
      const nodes = Array.from({ length: last - first + 1 }, (_, i) => first + i);
      this.set({ serving: { slot: a.entry.slot, done: 0, of: nodes.length } });
      const out = await new Promise<Uint8Array>((res, rej) => {
        const w = mkWorker();
        w.onerror = () => { w.terminate(); rej(new Error('unseal failed')); };
        w.onmessage = (e) => {
          if (e.data.type === 'progress') this.set({ serving: { slot: a.entry.slot, done: e.data.done, of: nodes.length } });
          else if (e.data.type === 'unsealed') { w.terminate(); res(e.data.nodes); }
        };
        w.postMessage({ type: 'unseal', id: h.id, sealed: h.sealed, nodes });
      });
      await this.api('serve', { ask: a.id, copy: h.copy, nodes: P.b64(out) });
      this.set({ totals: { ...this.state.totals, served: this.state.totals.served + 1 } });
    } catch { /* another keeper may have answered first */ } finally { this.set({ serving: undefined }); }
  }

  /** Local check, no coordinator trusted: the stored copy still hashes to its root, and three nodes unseal to the piece's own leaves. */
  async selfCheck(): Promise<void> {
    const h = this.held[0];
    if (!h) return;
    this.set({ check: 'Checking…' });
    try {
      const stored = await idb.get<Uint8Array>(`sealed:${h.copy}`);
      if (!stored || P.hex(P.rootOf(P.treeOf(stored))) !== h.q) return this.set({ check: 'The stored copy no longer matches its root. This piece is damaged.' });
      const leaves = new Uint8Array(await (await fetch(`/api/piece/${h.seg.id}/leaves`)).arrayBuffer());
      if (P.hex(P.rootOf(P.treeOfLeaves(leaves))) !== h.seg.root) return this.set({ check: 'The coordinator sent leaves that do not match the piece root.' });
      const pick = [0, 1 + Math.floor(Math.random() * 500), 501 + Math.floor(Math.random() * 522)];
      const t = performance.now();
      const good = pick.every((i) => P.eq(P.leafHash(P.unsealNode(h.id, i, stored)), leaves.subarray(i * 32, i * 32 + 32)));
      this.set({ check: good ? `Intact. 1,024 nodes hash to your root, and nodes ${pick.join(', ')} unseal to the original (${Math.round(performance.now() - t)} ms).` : 'A node did not unseal to the original. This piece is damaged.' });
    } catch { this.set({ check: 'Could not finish the check (no connection?).' }); }
  }

  /** Forgets this device: key, pieces, everything. */
  async reset(): Promise<void> {
    this.dispose();
    for (const key of await idb.keys()) await idb.del(String(key));
  }
  dispose(): void { this.dead = true; if (this.timer) clearInterval(this.timer); this.worker?.terminate(); this.subs.clear(); }
}
