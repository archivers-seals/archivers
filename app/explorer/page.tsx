import type { Metadata } from 'next';
import Link from 'next/link';
import { stats, segs, rounds, segCopies } from '@/lib/coord';
import { AskBlock } from '@/components/AskBlock';
import { num, mib, short, roundTime } from '@/lib/fmt';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Explorer' };

export default async function Explorer() {
  const [s, all, rs, copies] = await Promise.all([stats(), segs(), rounds(25), segCopies()]);
  return (
    <div className="page"><div className="wrap">
      <h1>Explorer</h1>
      <p className="lead">Every piece cut from the chain, and every round of proofs. Roots are chained: one hash fixes all pieces in order, another all closed rounds. Open a round to recompute it in your browser and compare it with its Memo, read straight from Solana. <Link href="/verify" style={{ textDecoration: 'underline' }}>How to verify everything from outside.</Link></p>
      <AskBlock sample={all.length ? all[all.length - 1].first : null} />

      <h2>Pieces</h2>
      {all.length ? (
        <>
          <p className="lead">{mib(s.bytes)} from slot {num(s.genesis ?? 0)} onward, contiguous. Chain of roots: <span className="mono">{short(s.chain, 8)}</span></p>
          <div className="tblwrap"><table className="tbl">
            <thead><tr><th>Piece</th><th>Slots</th><th className="r">Blocks</th><th className="r hide-s">Signatures</th><th className="hide-s">Root</th><th className="r">Sealed copies</th></tr></thead>
            <tbody>{[...all].reverse().map((p) => (
              <tr key={p.id}><td><Link href={`/explorer/piece/${p.id}`} className="mono">#{p.id}</Link></td><td className="mono">{num(p.first)}–{num(p.last)}</td><td className="r mono">{p.entries.length}</td><td className="r mono hide-s">{num(p.txs)}</td><td className="mono hide-s">{short(p.root, 6)}</td><td className="r mono">{copies.get(p.id) ?? 0}</td></tr>
            ))}</tbody>
          </table></div>
        </>
      ) : <div className="tblwrap"><div className="empty">The first piece is cut from the tip of the chain when the first keeper arrives. <Link href="/keep" style={{ textDecoration: 'underline' }}>Be that keeper.</Link></div></div>}

      <h2>Rounds</h2>
      <p className="lead">Round {num(s.round)} is open now. A round closes five minutes after it opens; its results root is then {s.signer ? <>written on Solana as a Memo by <a className="mono" href={`https://solscan.io/account/${s.signer}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{short(s.signer)}</a></> : 'chained here (the on-chain Memo is switched on when the signer key is set)'}.</p>
      {rs.length ? (
        <div className="tblwrap"><table className="tbl">
          <thead><tr><th>Round</th><th className="hide-s">Opened</th><th className="r">Proofs</th><th className="r hide-s">Proved</th><th>Results root</th><th className="r">Memo</th></tr></thead>
          <tbody>{rs.map((r) => (
            <tr key={r.n}><td><Link href={`/explorer/round/${r.n}`} className="mono">{num(r.n)}</Link></td><td className="mono hide-s">{roundTime(r.n)}</td><td className="r mono">{r.okCount} of {r.count}</td><td className="r mono hide-s">{mib(r.bytes ?? 0)}</td><td className="mono">{short(r.root ?? '', 6)}</td><td className="r">{r.memo ? <a href={`https://solscan.io/tx/${r.memo}`} target="_blank" rel="noreferrer">view</a> : <span className="dim">—</span>}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <div className="tblwrap"><div className="empty">No round has closed yet.</div></div>}
      {!s.durable ? <p className="lead" style={{ fontSize: 13.5 }}>Note: this deployment has no database attached yet, so the coordinator’s records live in memory and can be lost on restart.</p> : null}
    </div></div>
  );
}
