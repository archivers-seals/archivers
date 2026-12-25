'use client';
import { useEffect, useRef } from 'react';

type Chip = { t: number; to: number };
const N = 5;

/** The whole idea in one scene: finalized blocks flow in, are cut into pieces, each piece goes to the phone holding the fewest, and phones prove on every round. */
export function HeroFlow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const logo = new Image();
    logo.src = '/logo-mark.png';
    const mono = getComputedStyle(c).fontFamily;
    const held: number[] = new Array(N).fill(still ? 2 : 0);
    const glow: number[] = new Array(N).fill(0);
    const ping: number[] = new Array(N).fill(-1e9);
    let chips: Chip[] = [];
    let offset = 0, sinceCut = 0, cutFlash = 0, turn = 0, lastRound = performance.now(), prev = performance.now(), raf = 0;

    const col = (k: number, a = 1) => `rgba(${Math.round(153 - 133 * k)},${Math.round(69 + 172 * k)},${Math.round(255 - 106 * k)},${a})`;
    const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    const frame = (now: number) => {
      const dt = still ? 0 : Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
      if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // geometry
      const ry = H * 0.15, bw = W * 0.105, bh = bw * 0.62, step = bw + W * 0.024;
      const cw = bw * 1.3, ch = bh * 1.5, cutX = W - cw / 2 - 2;
      const ph = H * 0.3, pw = ph * 0.575;
      const px = (i: number) => W * (0.115 + 0.1925 * i), py = (i: number) => H * (0.66 - 0.02 * Math.abs(i - 2));
      const p0 = { x: cutX, y: ry + ch / 2 };
      const path = (i: number, t: number) => {
        const p2 = { x: px(i), y: py(i) - ph / 2 - 10 }, p1 = { x: px(i), y: p0.y + H * 0.07 }, u = 1 - t;
        return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y };
      };

      // routes from the cutter to each phone
      ctx.lineWidth = 1;
      for (let i = 0; i < N; i++) {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(px(i), p0.y + H * 0.07, px(i), py(i) - ph / 2 - 10);
        ctx.strokeStyle = 'rgba(255,255,255,.07)';
        ctx.stroke();
      }

      // the ribbon of finalized blocks
      ctx.font = `${Math.max(9.5, W * 0.024)}px ${mono}`;
      ctx.fillStyle = '#5a6078';
      ctx.textAlign = 'left';
      ctx.fillText('finalized blocks', 2, ry - bh / 2 - 12);
      ctx.textAlign = 'right';
      ctx.fillText('cut', W - 2, ry - ch / 2 - 8);
      offset += (step / 0.75) * dt;
      sinceCut += (step / 0.75) * dt;
      const edge = cutX - cw / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, edge, H);
      ctx.clip();
      const count = Math.ceil(edge / step) + 2, span = count * step;
      for (let i = 0; i < count; i++) {
        const x = ((i * step + offset) % span) - step, k = Math.max(0, Math.min(1, x / edge));
        ctx.globalAlpha = Math.max(0, Math.min(1, (x + bw) / bw));
        rr(x, ry - bh / 2, bw, bh, 5);
        ctx.fillStyle = '#0d1019';
        ctx.fill();
        ctx.strokeStyle = col(k, 0.55);
        ctx.stroke();
        ctx.fillStyle = col(k, 0.5);
        for (let l = 0; l < 3; l++) ctx.fillRect(x + bw * 0.16, ry - bh * 0.26 + l * bh * 0.2, bw * (l === 1 ? 0.5 : 0.68), Math.max(1.5, bh * 0.07));
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // the cutter
      cutFlash = Math.max(0, cutFlash - dt / 0.6);
      rr(cutX - cw / 2, ry - ch / 2, cw, ch, 8);
      ctx.fillStyle = '#0b0d15';
      ctx.fill();
      const g = ctx.createLinearGradient(cutX - cw / 2, 0, cutX + cw / 2, 0);
      g.addColorStop(0, col(0, 0.6 + 0.4 * cutFlash));
      g.addColorStop(1, col(1, 0.6 + 0.4 * cutFlash));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = cutFlash > 0.05 ? '#eceef5' : '#8b91a7';
      ctx.textAlign = 'center';
      ctx.fillText('1 MiB', cutX, ry + 4);

      // a piece leaves every three blocks, for the phone holding the fewest
      if (sinceCut >= step * 3) {
        sinceCut = 0;
        cutFlash = 1;
        const min = Math.min(...held.map((h, i) => h + chips.filter((x) => x.to === i).length));
        const pool = held.map((h, i) => [h + chips.filter((x) => x.to === i).length, i]).filter(([h]) => h === min).map(([, i]) => i);
        chips.push({ t: 0, to: min >= 3 ? turn++ % N : pool[Math.floor(Math.random() * pool.length)] });
      }

      // rounds: every phone holding a piece answers
      if (!still && now - lastRound > 6500) { lastRound = now; for (let i = 0; i < N; i++) if (held[i]) ping[i] = now + i * 130; }

      // phones
      for (let i = 0; i < N; i++) {
        const x = px(i), y = py(i);
        glow[i] = Math.max(0, glow[i] - dt / 1.4);
        const p = (now - ping[i]) / 1500, pinging = p >= 0 && p < 1;
        if (glow[i] > 0 || held[i]) {
          const rg = ctx.createRadialGradient(x, y, 0, x, y, ph * 0.8);
          rg.addColorStop(0, col(i / (N - 1), 0.1 + 0.3 * glow[i]));
          rg.addColorStop(1, col(i / (N - 1), 0));
          ctx.fillStyle = rg;
          ctx.fillRect(x - ph, y - ph, ph * 2, ph * 2);
        }
        if (pinging) {
          ctx.beginPath();
          ctx.arc(x, y, ph * (0.44 + 0.2 * p), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(20,241,149,${0.7 * (1 - p)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.lineWidth = 1;
        }
        if (logo.complete && logo.naturalWidth) {
          ctx.globalAlpha = held[i] ? 0.82 + 0.18 * glow[i] : 0.2;
          ctx.drawImage(logo, x - pw / 2, y - ph / 2, pw, ph);
          ctx.globalAlpha = 1;
        }
        const d = Math.max(4, W * 0.011);
        for (let h = 0; h < 3; h++) {
          ctx.fillStyle = h < held[i] ? col(i / (N - 1), 0.95) : '#1a1f2e';
          ctx.fillRect(x - d * 2.1 + h * d * 1.6, y + ph / 2 + 10, d, d);
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = pinging ? `rgba(20,241,149,${1 - p * 0.6})` : held[i] ? '#5a6078' : '#2b3145';
        ctx.fillText(pinging ? 'proved' : held[i] ? 'sealed' : 'waiting', x, y + ph / 2 + 10 + d + 15);
      }

      // pieces in flight
      chips = chips.filter((ch2) => {
        ch2.t += dt / 1.5;
        if (ch2.t >= 1) { held[ch2.to] = Math.min(3, held[ch2.to] + 1); glow[ch2.to] = 1; return false; }
        const s = Math.max(7, W * 0.022);
        for (let k = 6; k >= 0; k--) {
          const t = ease(Math.max(0, ch2.t - k * 0.022)), q = path(ch2.to, t);
          ctx.fillStyle = col(t, k === 0 ? 1 : 0.22 * (1 - k / 7));
          const z = k === 0 ? s : s * (1 - k * 0.09);
          rr(q.x - z / 2, q.y - z / 2, z, z, 2.5);
          ctx.fill();
        }
        return true;
      });

      if (!still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    if (still) logo.onload = () => requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="flow-canvas" role="img" aria-label="Finalized blocks are cut into pieces that go to phones, which prove them on every round" />;
}
