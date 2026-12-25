'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Keeper, type State } from '@/lib/client/engine';
import { NODES, WORK, ROUND_SECONDS } from '@/lib/proto/core';
import { PieceGrid } from './PieceGrid';
import { clock, num, short, sol, roundTime } from '@/lib/fmt';
import { NAME, TICKER } from '@/lib/brand';

const STEPS: [State['phase'][], string][] = [
  [['assigning', 'downloading'], 'Receive the piece with the fewest copies and check its root'],
  [['sealing'], 'Seal it, node by node, under this phone’s key'],
  [['committing', 'finality'], 'Commit the root, then wait for a Solana block that did not exist yet'],
  [['opening'], 'Open the 64 nodes that block picked'],
];
const ORDER: State['phase'][] = ['assigning', 'downloading', 'sealing', 'committing', 'finality', 'opening', 'holding'];
const EMPTY: State = new Keeper().state;

function useInstall() {
  const [prompt, setPrompt] = useState<any>(null);
  const [mode, setMode] = useState<'standalone' | 'ios' | 'android' | 'desktop' | null>(null);
  useEffect(() => {
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setMode(standalone ? 'standalone' : ios ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop');
    const on = (e: Event) => { e.preventDefault(); setPrompt(e); };
    addEventListener('beforeinstallprompt', on);
    return () => removeEventListener('beforeinstallprompt', on);
  }, []);
  return { mode, prompt, install: async () => { await prompt?.prompt(); setPrompt(null); } };
}

function Install() {
  const { mode, prompt, install } = useInstall();
  if (!mode || mode === 'standalone') return null;
  return (
    <div className="kcard">
      <div className="khead"><span>INSTALL</span><span>no store, no file to download</span></div>
      {prompt ? (
        <><p className="hint">Put the keeper on your home screen. It opens full screen and its storage is kept.</p><div className="krow"><button className="btn primary" onClick={install}>Install {NAME}</button></div></>
      ) : mode === 'ios' ? (
        <ol className="howto"><li>Open this page in Safari and tap the Share button.</li><li>Choose “Add to Home Screen”, then “Add”.</li><li>Open {NAME} from the home screen. Installed, iOS no longer clears its storage after a week unused.</li></ol>
      ) : mode === 'android' ? (
        <ol className="howto"><li>Open the browser menu (⋮).</li><li>Tap “Add to Home screen” or “Install app”.</li><li>Open {NAME} from the home screen.</li></ol>
      ) : (
        <p className="hint">This works here too, but it is made for a phone: open <b>{typeof location !== 'undefined' ? location.host : ''}/keep</b> on yours, or scan the code on the home page.</p>
      )}
    </div>
  );
}

export default function KeeperApp() {
  const ref = useRef<Keeper | null>(null);
  const [, force] = useState(0);
  const [wallet, setWallet] = useState('');
  const [pocket, setPocket] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef<any>(null);
  useEffect(() => {
    const k = (ref.current = new Keeper());
    setWallet(new URLSearchParams(location.search).get('wallet') ?? '');
    force((n) => n + 1);
    void k.start();
    return () => k.dispose();
  }, []);
  const k = ref.current;
  const s = useSyncExternalStore(k ? k.subscribe : () => () => {}, k ? k.get : () => EMPTY, () => EMPTY);

  // Screen wake lock while holding: the browser only answers rounds while this page is in front.
  useEffect(() => {
    if (s.phase === 'boot' || s.phase === 'new') return;
    const take = async () => { try { if (document.visibilityState === 'visible') lock.current = await (navigator as any).wakeLock?.request('screen'); } catch { /* refused: low battery, or not supported */ } };
    void take();
    document.addEventListener('visibilitychange', take);
    return () => { document.removeEventListener('visibilitychange', take); lock.current?.release?.().catch(() => {}); };
  }, [s.phase === 'boot' || s.phase === 'new']);

  if (!k || s.phase === 'boot') return <div className="keeper"><div className="kcard"><p className="hint">Opening the keeper…</p></div></div>;

  if (s.phase === 'new') {
    return (
      <div className="keeper">
        <h1>Keep a piece of Solana on this phone.</h1>
        <p className="sub">Paste the address that should be paid. A key is made on this phone, a 1 MiB piece of finalized blocks is sealed under it in about a minute, and the phone then proves it every five minutes.</p>
        <form className="field" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await k.register(wallet); setBusy(false); }}>
          <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Your Solana address" aria-label="Your Solana address" autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <button className="btn primary" disabled={busy || wallet.trim().length < 32}>{busy ? 'Creating…' : 'Create my keeper'}</button>
        </form>
        {s.error ? <p className="err">{s.error}</p> : null}
        <p className="hint" style={{ margin: '14px 2px 22px' }}>Only a public address is asked. Nothing is signed with your wallet and no app is installed from a file.</p>
        <Install />
        <div className="kcard">
          <div className="khead"><span>WHAT A BROWSER CAN DO</span></div>
          <p className="hint">A web page cannot work while the phone is locked or another app is in front. Rounds are answered while {NAME} is open on screen; <b>pocket mode</b> keeps the screen awake and nearly black for that. A missed round earns nothing and costs nothing: the piece stays sealed in the phone’s storage and the next round counts again.</p>
        </div>
      </div>
    );
  }

  const sealing = s.phase !== 'holding';
  const idx = ORDER.indexOf(s.phase);
  const seal = s.seal;
  const eta = seal && seal.rate ? Math.ceil(((NODES - seal.done) * WORK) / seal.rate) : null;
  const lastLog = s.log[0];
  const answered = s.answered === s.round || lastLog?.n === s.round;

  return (
    <div className="keeper">
      {pocket ? (
        <div className="pocket" onClick={() => setPocket(false)}>
          <div><div className="dot" /><div className="t">{clock(s.nextIn)}</div><div className="l">{answered ? 'round answered' : 'answering this round'} · {s.pieces.length} piece{s.pieces.length === 1 ? '' : 's'}</div></div>
          <div className="x">tap to leave pocket mode</div>
        </div>
      ) : null}

      {sealing ? (
        <div className="kcard">
          <div className="khead"><span>{s.phase === 'sealing' ? 'SEALING' : 'PREPARING'}{seal ? ` · PIECE ${seal.seg}` : ''}</span><span>{seal ? `${num(seal.done)} / ${num(NODES)} nodes` : ''}</span></div>
          <PieceGrid done={s.phase === 'sealing' || !seal ? seal?.done ?? 0 : NODES} />
          <div className="bar"><i style={{ width: `${((seal?.done ?? 0) / NODES) * 100}%` }} /></div>
          <p className="hint">{s.phase === 'sealing' && seal ? <>{seal.rate ? `${(seal.rate / 1e6).toFixed(2)} M hashes/s` : 'starting'}{eta !== null ? ` · about ${eta < 60 ? `${eta} s` : `${Math.ceil(eta / 60)} min`} left` : ''}{seal.from ? ` · resumed at node ${seal.from}` : ''}</> : s.phase === 'finality' ? 'Waiting for Solana to finalize a block newer than your commitment (about 15 seconds).' : s.phase === 'opening' ? 'The coordinator is re-deriving 64 of your nodes. A few seconds.' : 'One moment.'}</p>
          <ol className="steps">{STEPS.map(([ph, label], i) => <li key={i} className={ph.includes(s.phase) ? 'on' : idx > ORDER.indexOf(ph[ph.length - 1]) ? 'done' : ''}>{label}</li>)}</ol>
          {s.error ? <><p className="err">{s.error}</p><div className="krow"><button className="btn sm" onClick={() => k.retry()}>Try again</button></div></> : <p className="hint" style={{ marginTop: 14 }}>You can close this page: sealing is saved every 32 nodes and picks up where it stopped.</p>}
        </div>
      ) : (
        <>
          <div className="kcard">
            <div className="khead"><span className="live"><i className="pulse" />HOLDING {s.pieces.length} PIECE{s.pieces.length === 1 ? '' : 'S'}</span><span>round {num(s.round)}</span></div>
            <div className="count"><div className="t">{clock(s.nextIn)}</div><div className="l">{s.working ? 'answering the challenge…' : answered ? (lastLog && lastLog.n === s.round ? (lastLog.ok === lastLog.of ? `this round is proved, in ${lastLog.ms} ms` : `this round was refused: ${lastLog.why ?? 'late'}`) : 'this round is answered') : !s.online ? 'offline: waiting for a connection' : 'answering shortly'} · next round in</div></div>
            <PieceGrid done={NODES} lit={s.lit} />
            <div className="krow">
              <button className="btn primary" onClick={() => setPocket(true)}>Pocket mode</button>
              <button className="btn" onClick={() => k.selfCheck()}>Check my piece</button>
            </div>
            {s.check ? <p className="hint" style={{ marginTop: 12 }}>{s.check}</p> : null}
            {s.serving ? <p className="hint" style={{ marginTop: 12 }}><i className="pulse" />Someone asked for block {num(s.serving.slot)}: unsealing node {s.serving.done} of {s.serving.of}.</p> : null}
          </div>

          <div className="kcard">
            <div className="quad">
              <div><div className="v">{num(s.totals.proofs)}</div><div className="l">proofs accepted</div></div>
              <div><div className="v">{num(Math.round(s.totals.bytes / 1048576))} MiB</div><div className="l">proved in total</div></div>
              <div><div className="v">{s.paying ? `${sol(s.totals.paid + s.totals.owed)} SOL` : '—'}</div><div className="l">{s.paying ? `earned · ${sol(s.totals.owed)} waiting` : 'payments not switched on yet'}</div></div>
              <div><div className="v">{(s.boost.x100 / 100).toFixed(2)}×</div><div className="l">{s.boost.live ? `boost from $${TICKER} held` : `boost opens with $${TICKER}`}</div></div>
            </div>
            <p className="hint" style={{ marginTop: 12 }}>Paid to <Link href={`/wallet/${s.wallet}`} className="mono" style={{ textDecoration: 'underline' }}>{short(s.wallet ?? '', 5)}</Link>{s.totals.served ? ` · ${s.totals.served} block${s.totals.served === 1 ? '' : 's'} served on request` : ''}</p>
          </div>

          <div className="kcard">
            <div className="khead"><span>PIECES ON THIS PHONE</span><span>{s.persisted ? 'storage: persistent' : 'storage: best effort'}</span></div>
            <ul className="log">
              {s.pieces.map((p) => <li key={p.copy}><span>piece {p.seg.id} · slots {num(p.seg.first)}–{num(p.seg.last)}</span><Link href={`/explorer/piece/${p.seg.id}`}>{p.seg.entries.length} blocks →</Link></li>)}
            </ul>
            {s.adding ? (
              <><div className="bar"><i style={{ width: `${((seal?.done ?? 0) / NODES) * 100}%` }} /></div><p className="hint">Sealing another piece{seal ? `: node ${num(seal.done)} of ${num(NODES)}` : '…'} Rounds keep being answered meanwhile.</p></>
            ) : (
              <div className="krow"><button className="btn sm" onClick={() => k.takeAnother()}>Take another piece</button></div>
            )}
            {s.error ? <><p className="err">{s.error}</p>{s.adding ? null : <div className="krow"><button className="btn sm" onClick={() => k.retry()}>Dismiss</button></div>}</> : null}
          </div>

          <div className="kcard">
            <div className="khead"><span>PROOF LOG</span><span>every {ROUND_SECONDS / 60} min</span></div>
            {s.log.length ? (
              <ul className="log">{s.log.slice(0, 12).map((l) => <li key={l.n}><Link href={`/explorer/round/${l.n}`}>{roundTime(l.n).slice(5, 16)}</Link><span className={l.ok === l.of ? 'ok' : 'bad'}>{l.ok === l.of ? `${l.ok} proved` : `refused`}</span><span>{l.ms} ms</span></li>)}</ul>
            ) : <p className="hint">The first proof is sent within a minute of the next round.</p>}
          </div>
          <Install />
          <div className="kcard">
            <p className="hint">Rounds are answered while this page is open on screen. Locked phone or another app in front: rounds are skipped, nothing is lost, and proving resumes when you come back. <button className="linkbtn" onClick={async () => { if (confirm('Forget this device? Its key and its sealed pieces are erased from this phone.')) { await k.reset(); location.reload(); } }}>Forget this device</button></p>
          </div>
        </>
      )}
    </div>
  );
}
