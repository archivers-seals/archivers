'use client';
import { useEffect, useRef } from 'react';

/** A piece drawn as what it is: 1,024 nodes, 32 by 32. Sealed nodes take colour; challenged nodes flash. */
export function PieceGrid({ done, lit = [], demo = false }: { done?: number; lit?: number[]; demo?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ done: done ?? 0, lit, litAt: 0 });
  useEffect(() => { live.current.done = done ?? 0; }, [done]);
  useEffect(() => { live.current.lit = lit; live.current.litAt = performance.now(); }, [lit]);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, t0 = performance.now(), last = -1, lastLit = 0;
    const draw = (now: number) => {
      const s = live.current;
      if (demo) {
        const t = still ? 20 : ((now - t0) / 1000) % 26; // 12 s of sealing, then rounds
        s.done = Math.min(1024, Math.floor((t / 12) * 1024));
        if (t > 13 && now - s.litAt > 2600) { s.lit = Array.from({ length: 16 }, () => Math.floor(Math.random() * 1024)); s.litAt = now; }
        if (t < 12) s.lit = [];
      }
      const flash = s.lit.length ? Math.max(0, 1 - (now - s.litAt) / 2200) : 0;
      if (s.done !== last || flash > 0 || lastLit > 0) {
        const dpr = Math.min(2, devicePixelRatio || 1);
        const w = c.clientWidth * dpr;
        if (c.width !== w) { c.width = w; c.height = w; }
        const cell = w / 32, gap = Math.max(1, cell * 0.14);
        ctx.clearRect(0, 0, w, w);
        const litSet = flash > 0 ? new Set(s.lit) : null;
        for (let i = 0; i < 1024; i++) {
          const x = (i % 32) * cell, y = Math.floor(i / 32) * cell, k = i / 1023;
          if (i < s.done) ctx.fillStyle = `rgba(${Math.round(153 - 133 * k)},${Math.round(69 + 172 * k)},${Math.round(255 - 106 * k)},${i === s.done - 1 && s.done < 1024 ? 1 : 0.78})`;
          else ctx.fillStyle = '#141824';
          if (litSet?.has(i)) ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * flash})`;
          ctx.fillRect(x + gap / 2, y + gap / 2, cell - gap, cell - gap);
        }
        last = s.done; lastLit = flash;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [demo]);
  return <canvas ref={ref} className="grid-canvas" role="img" aria-label="A piece of 1,024 nodes" />;
}
