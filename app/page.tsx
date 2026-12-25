import Link from 'next/link';
import { stats } from '@/lib/coord';
import { BOOSTS } from '@/lib/proto/pay';
import { NAME, TICKER, MINT } from '@/lib/brand';
import { CopyCA } from '@/components/CopyCA';
import { HeroFlow } from '@/components/HeroFlow';
import { StartField, PhoneQR } from '@/components/Start';
import { AskBlock } from '@/components/AskBlock';
import { ScrollStory } from '@/components/ScrollStory';
import { num, mib } from '@/lib/fmt';

export const dynamic = 'force-dynamic';

const EIGHT = ['Proof of History', 'Tower BFT', 'Turbine', 'Gulf Stream', 'Sealevel', 'Pipelining', 'Cloudbreak'];

export default async function Home() {
  const s = await stats().catch(() => null);
  return (
    <>
      <div className="hero">
        <div className="wrap">
          <div>
            <h1>Solana’s history, <span className="grad">kept on phones.</span></h1>
            <p className="sub">{NAME} cuts finalized Solana blocks into 1 MiB pieces. Your phone seals one into a copy that only its own key could have produced, then proves every five minutes that it still holds it. It runs in the browser: nothing to sideload, on iPhone or Android.</p>
            <StartField />
            <p className="note">Only a public address, to know where to pay. About a minute of sealing, then one small proof per round.</p>
            {MINT ? <CopyCA mint={MINT} ticker={TICKER} /> : null}
          </div>
          <div className="heroviz">
            <div className="cap"><span>blocks → pieces → phones</span><b>proved every 5 min</b></div>
            <HeroFlow />
            <PhoneQR />
          </div>
        </div>
      </div>

      {s && s.pieces > 0 ? (
        <div className="wrap">
          <div className="strip">
            <div><div className="v">{mib(s.bytes)}</div><div className="l">of ledger cut into pieces</div></div>
            <div><div className="v">{num(s.blocks)}</div><div className="l">finalized blocks inside</div></div>
            <div><div className="v">{num(s.txs)}</div><div className="l">transaction signatures</div></div>
            <div><div className="v">#{num(s.round)}</div><div className="l">current round</div></div>
          </div>
        </div>
      ) : null}

      <section>
        <div className="wrap">
          <div className="kicker">2019 → today</div>
          <h2>Eight ideas were announced. Seven shipped.</h2>
          <p className="lead">In 2019 Solana listed the eight inventions that would make one chain fast enough for everyone. The eighth answered a plain question: a chain this fast writes more history than any validator wants to keep, so who keeps it?</p>
          <div className="story">
            <ol className="eight">
              {EIGHT.map((n, i) => <li key={n}><span className="i">{i + 1}</span>{n}<span className="s">live</span></li>)}
              <li className="gone"><span className="i">8</span><div>Archivers<small>ledger storage spread over many light devices</small></div><span className="s">removed 2020</span></li>
            </ol>
            <div className="timeline">
              <div><div className="y">2019</div><h3>History on light nodes</h3><p>The plan: validators hand the ledger to a crowd of small machines, each holding a slice and proving it on demand. First called Replicators, then Archivers.</p></div>
              <div><div className="y">2020</div><h3>The code is taken out</h3><p>The archiver was deleted from the validator repository in pull request 9992. Old history moved to large databases run by a few operators.</p></div>
              <div><div className="y">Now</div><h3>The light node is in your pocket</h3><p>A phone hashes fast enough to seal a megabyte in about a minute and to answer a challenge in well under a second. So the eighth idea runs where the devices are.</p></div>
            </div>
          </div>
        </div>
      </section>

      <ScrollStory />

      <section>
        <div className="wrap">
          <div className="kicker">Ask for a block</div>
          <h2>Read history back out of a phone.</h2>
          <p className="lead">Type a slot that is inside a piece. A keeper holding it unseals the block; this page hashes what comes back and compares it with the root before showing anything. Version 1 pieces hold each block’s header and every transaction signature.</p>
          <AskBlock sample={s?.genesis ?? null} />
          <p className="note" style={{ color: 'var(--faint)', fontSize: 13.5, marginTop: 12 }}>The list of pieces and their slots is in the <Link href="/explorer" style={{ textDecoration: 'underline' }}>explorer</Link>.</p>
        </div>
      </section>

      <section style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="kicker">Earning</div>
          <h2>{s?.paying ? 'Paid in SOL, by bytes proved.' : 'Keeper payments are built, and switched off.'}</h2>
          <p className="lead">When the team funds the treasury, each round has a budget drawn from it, capped per day and per wallet. It is split between keepers in proportion to the bytes they proved in that round. Holding ${TICKER} in the paid wallet multiplies its share.</p>
          <div className="tiers">
            {BOOSTS.map((b) => <div className="tier" key={b.hold}><b>{(b.x100 / 100).toFixed(2)}×</b><span>from {num(b.hold)} ${TICKER}</span></div>)}
          </div>
          <p className="lead" style={{ fontSize: 15 }}>{s?.paying ? <>Payments are on. Amounts under 0.001 SOL wait in your balance until they are worth a transfer.</> : <>Payments are not switched on yet: no amount is shown or promised until the treasury is funded. Proofs made before that are recorded and visible on your wallet page.</>}{s?.mint ? '' : ` Boost tiers open when $${TICKER} has a contract address.`}</p>
          <div style={{ display: 'flex', gap: 10, marginTop: 26, flexWrap: 'wrap' }}>
            <Link href="/keep" className="btn primary">Open the keeper</Link>
            <Link href="/paper" className="btn">Read the paper</Link>
          </div>
        </div>
      </section>
    </>
  );
}
