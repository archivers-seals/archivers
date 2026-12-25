// Third logo round: more constructed marks (facets, weaves, layers), still vector and in the same gradient. Numbered 19–24.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
const out = process.argv[2];
const G = 'url(#g)';
const pt = (deg, r, cx = 50, cy = 50) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
const shrink = (pts, k) => { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); return pts.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); };
const poly = (pts, o = 1) => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ')}" fill="${G}" opacity="${o}"/>`;
const A = 'M14 88 V50 a25 25 0 0 1 50 0 V88', B = 'M36 88 V50 a25 25 0 0 1 50 0 V88';
const st = (d, w, extra = '') => `<path d="${d}" fill="none" stroke="${G}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const ring = (r, dash, rot, w = 8) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${G}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(${rot} 50 50)"/>`;
const marks = [
  // 19 faceted A with a doorway, cut by one seam
  `<mask id="m19"><rect width="100" height="100" fill="#fff"/><rect x="0" y="62" width="100" height="3.6" fill="#000"/></mask><g mask="url(#m19)">${poly([[50, 8], [10, 90], [36, 90], [50, 46]])}${poly([[50, 8], [90, 90], [64, 90], [50, 46]], 0.58)}</g>`,
  // 20 two arches woven into a link, keeping a node
  `<mask id="m20"><rect width="100" height="100" fill="#fff"/><path d="${A}" fill="none" stroke="#000" stroke-width="18"/></mask><g mask="url(#m20)">${st(B, 10, 'opacity="0.62"')}</g>${st(A, 10)}<circle cx="50" cy="72" r="6.5" fill="${G}"/>`,
  // 21 vault dial: three open rings turned against each other
  ring(40, '196 55.3', -25) + ring(27, '112 57.6', 130) + ring(14, '58 30', 250, 7.5) + `<rect x="46" y="46" width="8" height="8" rx="2" transform="rotate(45 50 50)" fill="${G}"/>`,
  // 22 six blades closing on a hexagon
  [0, 1, 2, 3, 4, 5].map((k) => { const a = -90 + 60 * k; return poly(shrink([pt(a, 43), pt(a + 60, 43), pt(a + 75, 15), pt(a + 15, 15)], 0.9), k % 2 ? 0.62 : 1); }).join(''),
  // 23 doorway inside a doorway, a diamond left open
  `<mask id="m23"><rect width="100" height="100" fill="#000"/><path d="M18 90 V46 a32 32 0 0 1 64 0 V90 Z" fill="#fff"/><path d="M31 92 V46 a19 19 0 0 1 38 0 V92" fill="none" stroke="#000" stroke-width="5"/><rect x="43.5" y="53.5" width="13" height="13" rx="2" transform="rotate(45 50 60)" fill="#000"/></mask><rect width="100" height="100" fill="${G}" mask="url(#m23)"/>`,
  // 24 a hollow block from three chevrons
  [0, 1, 2].map((k) => { const a = -90 + 120 * k; return poly(shrink([pt(a, 43), pt(a + 60, 43), pt(a + 120, 43), pt(a + 120, 21), pt(a + 60, 21), pt(a, 21)], 0.92), [1, 0.72, 0.46][k]); }).join(''),
];
const defs = '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="10" y1="90" x2="90" y2="10"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>';
const W = 1800, cell = 520, gap = 40, x0 = (W - 3 * cell - 2 * gap) / 2, y0 = 150, Hh = y0 + 2 * cell + gap + 80;
let body = '';
marks.forEach((m, i) => {
  const x = x0 + (i % 3) * (cell + gap), y = y0 + Math.floor(i / 3) * (cell + gap);
  body += `<g transform="translate(${x} ${y})"><rect width="${cell}" height="${cell}" rx="36" fill="#0e1018" stroke="#1c2030" stroke-width="2"/>
  <text x="34" y="62" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="#6b728a">${i + 19}</text>
  <g transform="translate(${(cell - 320) / 2} ${(cell - 320) / 2}) scale(3.2)">${m}</g></g>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}">${defs}
<rect width="100%" height="100%" fill="#06070b"/>
<text x="${x0}" y="96" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="#eceef5">Archivers · logo options, round 3</text>
<text x="${W - x0}" y="96" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#6b728a">#9945FF → #14F195</text>
${body}</svg>`;
writeFileSync(`${out}/logo-sheet-3.svg`, svg);
await sharp(Buffer.from(svg)).png().toFile(`${out}/logo-sheet-3.png`);
marks.forEach((m, i) => writeFileSync(`${out}/mark-${i + 19}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${m}</svg>`));
console.log('done');
