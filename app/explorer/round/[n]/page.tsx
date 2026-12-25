import Link from 'next/link';
import { notFound } from 'next/navigation';
import { round } from '@/lib/coord';
import { CheckRound } from '@/components/CheckRound';
import { num, short, roundTime, mib } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

export default async function RoundPage({ params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  const data = Number.isInteger(n) ? await round(n) : null;
  if (!data) notFound();
  const { round: r, results } = data;
  return (
    <div className="page"><div className="wrap">
      <p className="dim"><Link href="/explorer">Explorer</Link> / round</p>
      <h1>Round {num(r.n)}</h1>
      <p className="lead">Opened {roundTime(r.n)}. {r.closed ? 'Closed.' : 'Still open: answers are being collected.'}</p>
      <div className="card" style={{ marginTop: 22 }}>
        <dl className="kv">
          <dt>Finalized blockhash used as seed</dt><dd>{r.blockhash}</dd>
          <dt>Read at slot</dt><dd>{num(r.slot)}</dd>
          {r.closed ? <><dt>Proofs accepted</dt><dd>{r.okCount} of {r.count}</dd><dt>Bytes proved</dt><dd>{mib(r.bytes ?? 0)}</dd><dt>Results root</dt><dd>{r.root}</dd><dt>Chain of rounds</dt><dd>{r.chain}</dd>
            <dt>Memo on Solana</dt><dd>{r.memo ? <a href={`https://solscan.io/tx/${r.memo}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{short(r.memo, 8)}</a> : 'not written (no signer key set)'}</dd>
            {r.payTx?.length ? <><dt>Payments</dt><dd>{r.payTx.map((t) => <a key={t} href={`https://solscan.io/tx/${t}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', marginLeft: 8 }}>{short(t, 6)}</a>)}</dd></> : null}</> : null}
        </dl>
      </div>
      {r.closed ? <CheckRound n={r.n} /> : null}
      <h2>Answers</h2>
      <div className="tblwrap">{results.length ? (
        <table className="tbl">
          <thead><tr><th>Keeper</th><th>Piece</th><th className="hide-s">Copy</th><th className="r">Answered in</th><th className="r">Result</th></tr></thead>
          <tbody>{results.map((x) => (
            <tr key={x.c}><td><Link href={`/wallet/${x.w}`} className="mono">{short(x.w)}</Link></td><td><Link href={`/explorer/piece/${x.s}`} className="mono">#{x.s}</Link></td><td className="mono hide-s">{short(x.c, 6)}</td><td className="r mono">{num(x.ms)} ms</td><td className={`r ${x.ok ? 'ok' : 'bad'}`}>{x.ok ? 'proved' : x.why ?? 'refused'}</td></tr>
          ))}</tbody>
        </table>
      ) : <div className="empty">No answer yet.</div>}</div>
    </div></div>
  );
}
