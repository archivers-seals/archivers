'use client';
import { useState } from 'react';
import * as P from '@/lib/proto/core';
import { short } from '@/lib/fmt';

type Step = { ok: boolean; text: string; detail?: string };
type Audit = { n: number; root: string; chain: string; prev: string | null; memo: string | null; good: number; all: number; signer: string | null; results: { d: string; c: string; s: number; ok: boolean }[] };

// Public endpoints that answer a browser directly. The Memo is read from one of them, not from this site.
const RPCS = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

async function readTx(sig: string): Promise<{ host: string; tx: any } | null> {
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [sig, { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0 }] }), signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      const j = await r.json();
      if (j.result) return { host: new URL(url).host, tx: j.result };
    } catch { /* next endpoint */ }
  }
  return null;
}

/** Recomputes a closed round in this browser and compares it with the Memo on Solana. Nothing here is taken from the coordinator on trust except the list of answers, which the root then fixes. */
export function CheckRound({ n }: { n: number }) {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  async function run() {
    setBusy(true); setNote(''); setSteps([]);
    const out: Step[] = [];
    const push = (s: Step) => { out.push(s); setSteps([...out]); };
    try {
      const r = await fetch(`/api/round/${n}`, { cache: 'no-store' });
      if (!r.ok) { setNote('This round could not be loaded.'); return; }
      const a: Audit = await r.json();
      const sorted = [...a.results].sort((x, y) => (x.c < y.c ? -1 : 1));
      const root = P.hex(P.listRoot(sorted.map((x) => P.resultLeaf(a.n, x))));
      push({ ok: root === a.root, text: `${sorted.length} answer${sorted.length === 1 ? '' : 's'} hashed here into a results root`, detail: root });
      const good = sorted.filter((x) => x.ok).length;
      if (a.prev) {
        const chain = P.hex(P.chainNext(P.unhex(a.prev), P.unhex(root)));
        push({ ok: chain === a.chain, text: 'Linked to the round before it', detail: `${short(a.prev, 8)} → ${short(chain, 8)}` });
      }
      if (!a.memo) { push({ ok: false, text: 'No Memo was written for this round, so there is nothing on Solana to compare with.' }); return; }
      const got = await readTx(a.memo);
      if (!got) { setNote(`No public Solana endpoint answered. Open the Memo on Solscan and compare its text with the root above.`); return; }
      const ins: any[] = got.tx.transaction?.message?.instructions ?? [];
      const memo = ins.find((i) => i.programId === MEMO_PROGRAM || i.program === 'spl-memo');
      const text = typeof memo?.parsed === 'string' ? memo.parsed : '';
      const want = P.roundMemo(a.n, root, a.prev ? P.hex(P.chainNext(P.unhex(a.prev), P.unhex(root))) : a.chain, good, sorted.length);
      push({ ok: !got.tx.meta?.err && text === want, text: `Memo read from ${got.host}, equal to what was recomputed`, detail: text || 'no memo text in this transaction' });
      const payer = got.tx.transaction?.message?.accountKeys?.[0];
      const by = typeof payer === 'string' ? payer : payer?.pubkey;
      if (a.signer) push({ ok: by === a.signer, text: `Signed by the round signer ${short(a.signer)}`, detail: `slot ${Number(got.tx.slot).toLocaleString('en-US')}` });
    } catch { setNote('The check stopped on an error. Try again.'); } finally { setBusy(false); }
  }

  const done = !busy && steps && steps.length > 0 && !note;
  const allOk = !!steps && steps.every((s) => s.ok);
  return (
    <div className="chk">
      <div className="chk-head">
        <p>Recompute this round in your browser, then compare it with its Memo read straight from a public Solana endpoint.</p>
        <button className="btn sm" onClick={() => void run()} disabled={busy}>{busy ? 'Checking…' : steps ? 'Check again' : 'Check this round'}</button>
      </div>
      {steps?.length ? <ol>{steps.map((s, i) => <li key={i} className={s.ok ? 'ok' : 'bad'}><i>{s.ok ? '✓' : '✗'}</i><div>{s.text}{s.detail ? <span>{s.detail}</span> : null}</div></li>)}</ol> : null}
      {note ? <p className="err">{note}</p> : null}
      {done ? <p className={`verdict ${allOk ? 'ok' : 'bad'}`}>{allOk ? 'This round matches what is written on Solana.' : 'This round does not match. Do not rely on it.'}</p> : null}
    </div>
  );
}
