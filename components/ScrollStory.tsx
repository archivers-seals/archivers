'use client';
import { useEffect, useRef, useState } from 'react';
import { Mark } from './Mark';

const STEPS = [
  { t: 'Keep', d: 'Your phone receives the piece with the fewest copies and rebuilds its Merkle root before accepting a single byte.', f: '1 MiB · 1,024 nodes' },
  { t: 'Seal', d: 'Each node is masked by a hash chain that depends on your key and on earlier sealed nodes. It cannot be computed in parallel, borrowed or shared.', f: '131,072 hashes per node' },
  { t: 'Prove', d: 'Every five minutes a finalized blockhash and a fresh nonce pick 16 nodes. The answer must arrive within four seconds, far less than a rebuild takes.', f: '16 openings · 4 s window' },
  { t: 'Serve', d: 'Anyone can ask for a block. Your phone unseals it, and the asker’s own browser checks every node against the piece root.', f: 'verified, not trusted' },
];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (x: number) => x * x * (3 - 2 * x);
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const tint = (k: number, a: number) => `rgba(${Math.round(153 - 133 * k)},${Math.round(69 + 172 * k)},${Math.round(255 - 106 * k)},${a})`;

/** How it works, told by one phone that follows the scroll: blocks fly in, the piece seals, a round is answered, a block goes back out. */
export function ScrollStory() {
  const sec = useRef<HTMLElement>(null), phone = useRef<HTMLDivElement>(null), grid = useRef<HTMLCanvasElement>(null), air = useRef<HTMLCanvasElement>(null);
  const status = useRef<HTMLDivElement>(null), mark = useRef<HTMLDivElement>(null), rail = useRef<HTMLElement>(null);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    let raf = 0, cur = -1;
    const draw = () => {
      raf = 0;
      const s = sec.current!, r = s.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
      const st = p < 0.26 ? 0 : p < 0.57 ? 1 : p < 0.8 ? 2 : 3;
      if (st !== cur) { cur = st; setStage(st); }
      rail.current!.style.transform = `scaleY(${p})`;

      const enter = ease(seg(p, 0, 0.14)), arrive = seg(p, 0.04, 0.25), seal = seg(p, 0.27, 0.55), out = ease(seg(p, 0.82, 0.96));
      phone.current!.style.transform = `translateY(${(1 - enter) * 46}px) rotateY(${(1 - enter) * -24 + out * 7}deg) rotateX(${(1 - enter) * 9}deg) scale(${0.9 + 0.1 * enter})`;
      mark.current!.style.opacity = String(out);
      mark.current!.style.transform = `scale(${0.7 + 0.3 * out})`;

      // the screen: 32 × 32 nodes
      const c = grid.current!, ctx = c.getContext('2d')!, dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr);
      if (c.width !== w) { c.width = w; c.height = w; }
      ctx.clearRect(0, 0, w, w);
      const cell = w / 32, gap = Math.max(1, cell * 0.16), have = Math.floor(arrive * 1024), done = Math.floor(seal * 1024);
      const burst = p >= 0.58 && p < 0.8 ? Math.floor((p - 0.58) / 0.0734) : -1, flash = burst >= 0 ? 1 - ((p - 0.58) / 0.0734 - burst) : 0;
      const lit = new Set<number>();
      if (burst >= 0) for (let k = 0; k < 16; k++) lit.add(Math.floor(rnd(k, burst + 3) * 1024));
      ctx.globalAlpha = 1 - out;
      for (let i = 0; i < 1024; i++) {
        if (i >= have) break;
        ctx.fillStyle = lit.has(i) ? `rgba(255,255,255,${0.3 + 0.7 * flash})` : i < done ? tint(i / 1023, i === done - 1 && done < 1024 ? 1 : 0.8) : '#1a1f2e';
        ctx.fillRect((i % 32) * cell + gap / 2, Math.floor(i / 32) * cell + gap / 2, cell - gap, cell - gap);
      }
      ctx.globalAlpha = 1;
      status.current!.textContent = st === 0 ? `receiving · ${have.toLocaleString('en-US')} / 1,024 nodes` : st === 1 ? `sealing · node ${done.toLocaleString('en-US')} / 1,024` : st === 2 ? `round ${burst + 1} of 3 · 16 nodes opened` : 'block unsealed · sent';

      // the air around the phone: blocks coming in, then one block going back out
      const a = air.current!, actx = a.getContext('2d')!, aw = Math.round(a.clientWidth * dpr), ah = Math.round(a.clientHeight * dpr);
      if (a.width !== aw || a.height !== ah) { a.width = aw; a.height = ah; }
      actx.clearRect(0, 0, aw, ah);
      const ar = a.getBoundingClientRect(), pr = phone.current!.getBoundingClientRect();
      const tx = (pr.left + pr.width / 2 - ar.left) * dpr, ty = (pr.top + pr.height * 0.3 - ar.top) * dpr;
      if (arrive > 0 && arrive < 1) {
        for (let i = 0; i < 44; i++) {
          const t = clamp((arrive - rnd(i, 1) * 0.72) / 0.28);
          if (t <= 0 || t >= 1) continue;
          const e = ease(t), sx = tx + (rnd(i, 2) - 0.5) * aw * 1.25, sy = -30 * dpr - rnd(i, 3) * ah * 0.35, size = (7 + rnd(i, 4) * 9) * dpr * (1 - e * 0.55);
          actx.fillStyle = tint(rnd(i, 5), 0.25 + 0.6 * Math.sin(Math.PI * t));
          actx.fillRect(sx + (tx - sx) * e - size / 2, sy + (ty - sy) * e * e - size / 2, size, size);
        }
      }
      if (out > 0 && out < 1) {
        for (let i = 0; i < 22; i++) {
          const t = clamp((out - rnd(i, 6) * 0.45) / 0.55);
          if (t <= 0 || t >= 1) continue;
          const dir = aw > 760 * dpr ? -1 : 0, size = (6 + rnd(i, 7) * 6) * dpr;
          actx.fillStyle = tint(0.55 + rnd(i, 8) * 0.45, 0.85 * (1 - t));
          actx.fillRect(tx + dir * t * aw * 0.42 + (rnd(i, 9) - 0.5) * 90 * dpr * t - size / 2, ty + pr.height * 0.12 * dpr - t * ah * (0.3 + rnd(i, 10) * 0.25) - size / 2, size, size);
        }
      }
    };
    const on = () => { raf ||= requestAnimationFrame(draw); };
    addEventListener('scroll', on, { passive: true });
    addEventListener('resize', on);
    on();
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="story-scroll" ref={sec} aria-label="How it works">
      <div className="ss-stick">
        <canvas className="ss-air" ref={air} aria-hidden />
        <div className="wrap ss-grid">
          <div className="ss-text">
            <div className="kicker">How it works</div>
            <h2>Keep, seal, prove, serve.</h2>
            <ol className="ss-steps">
              <i className="ss-rail"><b ref={rail as React.RefObject<HTMLElement>} /></i>
              {STEPS.map((s, i) => (
                <li key={s.t} className={i === stage ? 'on' : i < stage ? 'past' : ''}>
                  <span className="n">0{i + 1}</span>
                  <div><h3>{s.t}</h3><p>{s.d}</p><span className="fig">{s.f}</span></div>
                </li>
              ))}
            </ol>
          </div>
          <div className="ss-stage">
            <div className="ss-phone" ref={phone}>
              <div className="ss-screen">
                <div className="ss-status mono" ref={status} />
                <canvas ref={grid} className="ss-cells" aria-hidden />
                <div className="ss-mark" ref={mark}><Mark size={150} /><span>kept on this phone</span></div>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/phone.webp" alt="" width={737} height={1500} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
