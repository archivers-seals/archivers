import Link from 'next/link';
import { notFound } from 'next/navigation';
import { seg, segCopies } from '@/lib/coord';
import { num } from '@/lib/fmt';
import { NODE } from '@/lib/proto/core';

export const dynamic = 'force-dynamic';

export default async function Piece({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const p = await seg(id);
  if (!p) notFound();
  const copies = (await segCopies()).get(id) ?? 0;
  return (
    <div className="page"><div className="wrap">
      <p className="dim"><Link href="/explorer">Explorer</Link> / piece</p>
      <h1>Piece #{p.id}</h1>
      <p className="lead">{p.entries.length} finalized blocks, slots {num(p.first)} to {num(p.last)}, packed whole in slot order. Node 0 is the table of contents; unused bytes at the end are zeros.</p>
      <div className="card" style={{ marginTop: 22 }}>
        <dl className="kv">
          <dt>Merkle root</dt><dd>{p.root}</dd>
          <dt>Chain after this piece</dt><dd>{p.chain}</dd>
          <dt>Bytes of blocks</dt><dd>{num(p.used)} of {num(1023 * NODE)}</dd>
          <dt>Transaction signatures</dt><dd>{num(p.txs)}</dd>
          <dt>Sealed copies</dt><dd>{copies}</dd>
          <dt>Cut</dt><dd>{new Date(p.cutAt).toISOString().replace('T', ' ').slice(0, 19)} UTC</dd>
        </dl>
      </div>
      <h2>Blocks</h2>
      <div className="tblwrap"><table className="tbl">
        <thead><tr><th>Slot</th><th className="hide-s">Time (UTC)</th><th className="r">Transactions</th><th className="r hide-s">Nodes</th><th className="r" /></tr></thead>
        <tbody>{p.entries.map((e, i) => (
          <tr key={e.slot}><td className="mono">{num(e.slot)}</td><td className="mono hide-s">{p.times[i] ? new Date(p.times[i] * 1000).toISOString().slice(11, 19) : ''}</td><td className="r mono">{num(e.txs)}</td><td className="r mono hide-s">{Math.floor(e.offset / NODE)}–{Math.floor((e.offset + e.length - 1) / NODE)}</td><td className="r"><Link href={`/explorer?block=${e.slot}`}>Get this block</Link></td></tr>
        ))}</tbody>
      </table></div>
    </div></div>
  );
}
