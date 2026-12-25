// Second logo round: less common shapes, still flat, same gradient. Numbered 10–18 so both sheets can be compared.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
const out = process.argv[2];
const G = 'url(#g)';
const s = (d, w = 11, extra = '') => `<path d="${d}" fill="none" stroke="${G}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const f = (d, extra = '') => `<path d="${d}" fill="${G}" ${extra}/>`;
const arm = 'M50 52 V24 L71 12';
const marks = [
  // 10 one line: an arch that turns into a cup
  s('M16 84 V42 a17 17 0 0 1 34 0 V58 a17 17 0 0 0 34 0 V16', 12),
  // 11 square spiral: every node leans on the one before
  s('M50 52 H62 V38 H38 V64 H76 V24 H24 V78 H88', 9),
  // 12 three elbows turning around a centre
  s(arm, 11) + s(arm, 11, 'transform="rotate(120 50 52)"') + s(arm, 11, 'transform="rotate(240 50 52)"'),
  // 13 shard with a doorway
  f('M22 88 L12 34 L60 8 L90 88 Z M40 88 V62 a11 11 0 0 1 22 0 V88 Z', 'fill-rule="evenodd"'),
  // 14 coin notched into an A
  `<mask id="m14"><rect width="100" height="100" fill="#000"/><circle cx="50" cy="50" r="40" fill="#fff"/><path d="M50 30 L71 100 H29 Z" fill="#000"/></mask><rect width="100" height="100" fill="${G}" mask="url(#m14)"/>`,
  // 15 square and diamond, the overlap left empty
  f('M20 20 H80 V80 H20 Z M50 8 L92 50 L50 92 L8 50 Z', 'fill-rule="evenodd"'),
  // 16 squircle with a bite, keeping one node
  `<mask id="m16"><rect width="100" height="100" fill="#000"/><rect x="12" y="12" width="76" height="76" rx="26" fill="#fff"/><circle cx="59" cy="42" r="21" fill="#000"/></mask><rect width="100" height="100" fill="${G}" mask="url(#m16)"/><circle cx="59" cy="42" r="9" fill="${G}"/>`,
  // 17 folded ribbon A
  f('M12 88 H28 L58 12 H42 Z') + f('M58 12 L88 88 H72 L50.1 32 Z', 'opacity="0.55"'),
  // 18 two crossing curves
  s('M22 14 C22 58 78 42 78 86', 11) + s('M78 14 C78 58 22 42 22 86', 11, 'opacity="0.6"'),
];
const defs = '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="10" y1="90" x2="90" y2="10"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>';
const W = 1800, cell = 520, gap = 40, x0 = (W - 3 * cell - 2 * gap) / 2, y0 = 150;
let body = '';
marks.forEach((m, i) => {
  const x = x0 + (i % 3) * (cell + gap), y = y0 + Math.floor(i / 3) * (cell + gap);
  body += `<g transform="translate(${x} ${y})"><rect width="${cell}" height="${cell}" rx="36" fill="#0e1018" stroke="#1c2030" stroke-width="2"/>
  <text x="34" y="62" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="#6b728a">${i + 10}</text>
  <g transform="translate(${(cell - 300) / 2} ${(cell - 300) / 2}) scale(3)">${m}</g></g>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W + 20}" viewBox="0 0 ${W} ${W + 20}">${defs}
<rect width="100%" height="100%" fill="#06070b"/>
<text x="${x0}" y="96" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="#eceef5">Archivers · logo options, round 2</text>
<text x="${W - x0}" y="96" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#6b728a">#9945FF → #14F195</text>
${body}</svg>`;
writeFileSync(`${out}/logo-sheet-2.svg`, svg);
await sharp(Buffer.from(svg)).png().toFile(`${out}/logo-sheet-2.png`);
marks.forEach((m, i) => writeFileSync(`${out}/mark-${i + 10}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${defs}${m}</svg>`));
console.log('done');
