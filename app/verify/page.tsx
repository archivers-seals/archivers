import type { Metadata } from 'next';
import Link from 'next/link';
import { stats, rounds } from '@/lib/coord';
import { num, short } from '@/lib/fmt';
import { GITHUB_URL } from '@/lib/brand';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Verify', description: 'How to check the Archivers keeper proof loop from outside, with public data only.' };

export default async function Verify() {
  const [s, rs] = await Promise.all([stats(), rounds(1)]);
  const r = rs[0];
  return (
    <div className="page"><div className="wrap paper">
      <h1>Verify it yourself</h1>
      <p className="lead">Everything a keeper proves can be checked from outside, without an account and without trusting this site. This page lists the public data and the steps.</p>

      <h2>What is live right now</h2>
      <div className="card"><dl className="kv">
        <dt>Pieces cut from Solana</dt><dd>{num(s.pieces)} ({num(s.blocks)} blocks from slot {num(s.genesis ?? 0)})</dd>
        <dt>Sealed copies held by keepers</dt><dd>{num(s.copies)}</dd>
        <dt>Proofs accepted so far</dt><dd>{num(s.proofs)}</dd>
        {r ? <><dt>Last closed round</dt><dd><Link href={`/explorer/round/${r.n}`} style={{ textDecoration: 'underline' }}>{num(r.n)}</Link>: {r.okCount} of {r.count} proofs accepted</dd>
          <dt>Its Memo on Solana</dt><dd>{r.memo ? <a href={`https://solscan.io/tx/${r.memo}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{short(r.memo, 8)}</a> : 'not written'}</dd></> : null}
        {s.signer ? <><dt>Round signer</dt><dd><a href={`https://solscan.io/account/${s.signer}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{s.signer}</a></dd></> : null}
      </dl></div>

      <h2>The loop, step by step</h2>
      <p>1. A keeper downloads a piece (<span className="mono">/api/piece/N</span>, 1,048,576 bytes) and seals it under its device key: 131,072 chained SHA-256 per node.</p>
      <p>2. Every five minutes a round opens with a finalized Solana blockhash. The coordinator hands each keeper a nonce; the seed <span className="mono">H(7 ‖ blockhash ‖ round ‖ key ‖ nonce)</span> picks 16 nodes of its sealed copy.</p>
      <p>3. The keeper answers within 4 seconds with those nodes and their Merkle paths (25,612 bytes). The coordinator checks every path against the keeper’s commitment and unseals one node back to the original piece.</p>
      <p>4. When the round closes, all answers are hashed into a root, chained to the previous round and written on Solana in a Memo.</p>

      <h2>Public data</h2>
      <div className="card"><dl className="kv">
        <dt className="mono">/api/stats</dt><dd>totals, last closed round, signer</dd>
        <dt className="mono">/api/round/N</dt><dd>every answer of a closed round, its root, chain link and Memo signature</dd>
        <dt className="mono">/api/round/N/proof</dt><dd>one proof accepted in that round, exactly as the keeper sent it, with the nonce and commitment (kept one day)</dd>
        <dt className="mono">/api/piece/N</dt><dd>the piece itself</dd>
        <dt className="mono">/api/piece/N/leaves</dt><dd>its 1,024 leaf hashes</dd>
      </dl></div>

      <h2>Three ways to check</h2>
      <p><b>In the browser.</b> Open any closed round{r ? <> (for example <Link href={`/explorer/round/${r.n}`} style={{ textDecoration: 'underline' }}>round {num(r.n)}</Link>)</> : null} and press “Check this round”. Your browser verifies a keeper’s proof, rebuilds the results root and compares it with the Memo read from a public Solana endpoint.</p>
      <p><b>From a terminal.</b> Clone <a href={GITHUB_URL} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>the repository</a> and run <span className="mono">npm run verify</span>. The script uses the same public data and the protocol library, nothing else.</p>
      <p><b>By being a keeper.</b> <Link href="/keep" style={{ textDecoration: 'underline' }}>Open the keeper</Link> on a phone, seal a piece and watch your own proof appear in the next round.</p>

      <h2>What this does not prove</h2>
      <p>The coordinator is a single server: it issues the nonces and measures the 4 second window. The Memo fixes what it recorded, so records cannot be changed afterwards, but timing is taken on its word. The <Link href="/paper" style={{ textDecoration: 'underline' }}>paper</Link> lists the other limits.</p>
    </div></div>
  );
}
