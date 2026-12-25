'use client';
import { useEffect, useRef, useState } from 'react';
import * as P from '@/lib/proto/core';
import { num, short } from '@/lib/fmt';

type Out = { state: 'idle' } | { state: 'error'; msg: string } | { state: 'waiting'; slot: number; seg: number; since: number } | { state: 'done'; block: P.Block; seg: number; root: string; by: string; ms: number; nodes: number };

/** Ask for a block: a keeper unseals it from its copy, and this page checks every node against the piece root before showing it. */
export function AskBlock({ sample }: { sample?: number | null }) {
  const [slot, setSlot] = useState('');
  const [out, setOut] = useState<Out>({ state: 'idle' });
  const [, tick] = useState(0);
  const alive = useRef(true);
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('block');
    if (q) { setSlot(q); void go(q); }
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => { alive.current = false; clearInterval(t); };
  }, []);

  async function go(v: string) {
    const n = Number(v.replace(/[,\s]/g, ''));
    if (!v.trim() || !Number.isInteger(n)) return setOut({ state: 'error', msg: 'Enter a slot number.' });
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slot: n }) });
      const a = await r.json();
      if (!r.ok) return setOut({ state: 'error', msg: a.error });
      setOut({ state: 'waiting', slot: n, seg: a.seg, since: Date.now() });
      for (let i = 0; i < 200 && alive.current; i++) {
        await new Promise((res) => setTimeout(res, 3000));
        const g = await fetch(`/api/ask/${a.id}`, { cache: 'no-store' });
        if (!g.ok) return setOut({ state: 'error', msg: 'The request expired before a keeper holding this piece came online. Ask again later.' });
        const j = await g.json();
        if (j.status !== 'served') continue;
        // the check, done here and not taken on trust: leaves → root, then every received node → its leaf
        const leaves = new Uint8Array(await (await fetch(`/api/piece/${j.seg}/leaves`)).arrayBuffer());
        if (P.hex(P.rootOf(P.treeOfLeaves(leaves))) !== j.root) return setOut({ state: 'error', msg: 'The leaves do not rebuild the piece root. Nothing is shown.' });
        const nodes = P.unb64(j.nodes);
        for (let k = 0; k < nodes.length / P.NODE; k++) {
          if (!P.eq(P.leafHash(nodes.subarray(k * P.NODE, (k + 1) * P.NODE)), leaves.subarray((j.first + k) * 32, (j.first + k) * 32 + 32))) return setOut({ state: 'error', msg: 'A node sent by the keeper does not match the piece. Nothing is shown.' });
        }
        const at = j.entry.offset - j.first * P.NODE;
        const block = P.decodeBlock(nodes.subarray(at, at + j.entry.length));
        return setOut({ state: 'done', block, seg: j.seg, root: j.root, by: j.by, ms: j.ms, nodes: nodes.length / P.NODE });
      }
    } catch { setOut({ state: 'error', msg: 'Could not reach the coordinator.' }); }
  }

  return (
    <div className="ask">
      <form className="field" onSubmit={(e) => { e.preventDefault(); void go(slot); }}>
        <input value={slot} onChange={(e) => setSlot(e.target.value)} inputMode="numeric" placeholder={sample ? `Slot number, for example ${sample}` : 'Slot number'} aria-label="Slot number" />
        <button className="btn" disabled={out.state === 'waiting'}>Get the block</button>
      </form>
      {out.state === 'error' ? <p className="err">{out.msg}</p> : null}
      {out.state === 'waiting' ? (
        <div className="out"><i className="pulse" />Slot {num(out.slot)} is in piece {out.seg}. Waiting for a keeper with that piece open on its screen to unseal it… {Math.floor((Date.now() - out.since) / 1000)} s
          <p className="hint" style={{ marginTop: 8 }}>Unsealing costs the keeper 131,072 hashes per node, so a block takes a phone some seconds. If no keeper of this piece is online, the request expires after ten minutes.</p></div>
      ) : null}
      {out.state === 'done' ? (
        <div className="out">
          <dl className="kv">
            <dt>Slot</dt><dd>{num(out.block.slot)}</dd>
            <dt>Blockhash</dt><dd>{out.block.blockhash}</dd>
            <dt>Parent</dt><dd>{num(out.block.parentSlot)} · {short(out.block.previousBlockhash, 6)}</dd>
            <dt>Time</dt><dd>{new Date(out.block.time * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC</dd>
            <dt>Transactions</dt><dd>{num(out.block.signatures.length)}</dd>
          </dl>
          <ul className="checks">
            <li>Unsealed by keeper {short(out.by, 4)} in {(out.ms / 1000).toFixed(1)} s</li>
            <li>{out.nodes} nodes hashed in this browser, each equal to its leaf</li>
            <li>1,024 leaves rebuilt to piece root {short(out.root, 6)}</li>
          </ul>
          <div className="sigs">{out.block.signatures.slice(0, 40).map((s) => <div key={s}><a href={`https://solscan.io/tx/${s}`} target="_blank" rel="noreferrer">{s}</a></div>)}{out.block.signatures.length > 40 ? <div>… and {num(out.block.signatures.length - 40)} more signatures</div> : null}</div>
        </div>
      ) : null}
    </div>
  );
}
