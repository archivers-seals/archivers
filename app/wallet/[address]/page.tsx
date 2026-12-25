import Link from 'next/link';
import { notFound } from 'next/navigation';
import { walletView } from '@/lib/coord';
import { num, short, sol, mib, roundTime } from '@/lib/fmt';
import { TICKER } from '@/lib/brand';

export const dynamic = 'force-dynamic';

export default async function Wallet({ params }: { params: Promise<{ address: string }> }) {
  const w = await walletView((await params).address);
  if (!w) notFound();
  const active = w.copies.filter((c) => c.state === 'active');
  return (
    <div className="page"><div className="wrap">
      <p className="dim">Keeper wallet</p>
      <h1 className="mono" style={{ fontSize: 'clamp(15px, 3.4vw, 24px)', wordBreak: 'break-all' }}>{w.wallet}</h1>
      <div className="strip" style={{ marginTop: 24 }}>
        <div><div className="v">{num(w.totals.proofs)}</div><div className="l">proofs accepted</div></div>
        <div><div className="v">{mib(w.totals.bytes)}</div><div className="l">proved in total</div></div>
        <div><div className="v">{w.paying ? `${sol(w.totals.paid)} SOL` : '—'}</div><div className="l">{w.paying ? `paid · ${sol(w.totals.owed)} waiting` : 'payments not switched on yet'}</div></div>
        <div><div className="v">{(w.boost.x100 / 100).toFixed(2)}×</div><div className="l">{w.boost.live ? `$${TICKER} boost` : `boost opens with $${TICKER}`}</div></div>
      </div>
      <h2>Pieces sealed</h2>
      <div className="tblwrap">{active.length ? (
        <table className="tbl"><thead><tr><th>Piece</th><th className="hide-s">Copy</th><th className="r">Proofs</th><th className="r">Last round</th></tr></thead>
          <tbody>{active.map((c) => <tr key={c.id}><td><Link href={`/explorer/piece/${c.seg}`} className="mono">#{c.seg}</Link></td><td className="mono hide-s">{short(c.id, 8)}</td><td className="r mono">{num(c.proofs)}</td><td className="r mono">{c.last ? <Link href={`/explorer/round/${c.last}`}>{num(c.last)}</Link> : '—'}</td></tr>)}</tbody></table>
      ) : <div className="empty">No sealed piece under this address. <Link href={`/keep?wallet=${w.wallet}`} style={{ textDecoration: 'underline' }}>Start keeping.</Link></div>}</div>
      <h2>Recent proofs</h2>
      <div className="tblwrap">{w.log.length ? (
        <table className="tbl"><thead><tr><th>Round</th><th className="hide-s">Opened</th><th className="r">Answered in</th><th className="r">Result</th></tr></thead>
          <tbody>{w.log.map((l: any) => <tr key={`${l.n}-${l.at}`}><td><Link href={`/explorer/round/${l.n}`} className="mono">{num(l.n)}</Link></td><td className="mono hide-s">{roundTime(l.n)}</td><td className="r mono">{num(l.ms)} ms</td><td className={`r ${l.ok === l.of ? 'ok' : 'bad'}`}>{l.ok === l.of ? `${l.ok} proved` : l.why ?? 'refused'}</td></tr>)}</tbody></table>
      ) : <div className="empty">Nothing yet.</div>}</div>
      {w.payments.length ? (
        <><h2>Paid to this wallet</h2><div className="tblwrap"><table className="tbl"><thead><tr><th>Round</th><th className="r">Amount</th><th className="r">Transaction</th></tr></thead>
          <tbody>{w.payments.map((p: any) => <tr key={p.tx + p.round}><td className="mono">{num(p.round)}</td><td className="r mono">{sol(p.lamports)} SOL</td><td className="r"><a href={`https://solscan.io/tx/${p.tx}`} target="_blank" rel="noreferrer">{short(p.tx, 6)}</a></td></tr>)}</tbody></table></div></>
      ) : null}
    </div></div>
  );
}
