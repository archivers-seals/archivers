// Builds the numbered logo sheet (flat marks in the Solana gradient) as SVG and PNG.
import { writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const G = 'url(#g)';
const s = (d, w = 11) => `<path d="${d}" fill="none" stroke="${G}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const f = (d, extra = '') => `<path d="${d}" fill="${G}" ${extra}/>`;
const marks = [
  // 1 arch
  f('M18 86 V50 a32 32 0 0 1 64 0 V86 H62 V50 a12 12 0 0 0 -24 0 V86 Z'),
  // 2 nested arches
  s('M21 84 V50 a29 29 0 0 1 58 0 V84', 10) + f('M41 89 V56 a9 9 0 0 1 18 0 V89 Z'),
  // 3 A with keyhole
  f('M50 10 Q54 10 56 14 L90 80 Q93 88 85 88 H15 Q7 88 10 80 L44 14 Q46 10 50 10 Z M50 44 a9 9 0 0 0 -4.5 16.8 L42 76 H58 L54.5 60.8 A9 9 0 0 0 50 44 Z', 'fill-rule="evenodd"'),
  // 4 phone holding a node
  `<rect x="27" y="10" width="46" height="80" rx="12" fill="none" stroke="${G}" stroke-width="9"/><rect x="41" y="41" width="18" height="18" rx="4" fill="${G}"/>`,
  // 5 block in three faces
  f('M50 12 L83 31 L50 50 L17 31 Z') + f('M15 38 L47 56.5 V92 L15 73.5 Z') + f('M85 38 L53 56.5 V92 L85 73.5 Z'),
  // 6 four pieces around a centre
  f('M46 46 H14 A32 32 0 0 1 46 14 Z') + f('M54 46 V14 A32 32 0 0 1 86 46 Z') + f('M54 54 H86 A32 32 0 0 1 54 86 Z') + f('M46 54 V86 A32 32 0 0 1 14 54 Z'),
  // 7 brackets keeping a block
  s('M34 16 H18 V84 H34', 10) + s('M66 16 H82 V84 H66', 10) + `<rect x="38" y="38" width="24" height="24" rx="4" transform="rotate(45 50 50)" fill="${G}"/>`,
  // 8 open ring and the node it keeps
  s('M79.4 33 A34 34 0 1 0 84 50', 11) + `<circle cx="50" cy="50" r="11" fill="${G}"/>`,
  // 9 two chevrons, an A without a bar
  s('M14 60 L50 20 L86 60', 12) + s('M31 84 L50 62 L69 84', 12),
];
const W = 1800, cell = 520, gap = 40, x0 = (W - 3 * cell - 2 * gap) / 2, y0 = 150;
let body = '';
marks.forEach((m, i) => {
  const x = x0 + (i % 3) * (cell + gap), y = y0 + Math.floor(i / 3) * (cell + gap);
  body += `<g transform="translate(${x} ${y})"><rect width="${cell}" height="${cell}" rx="36" fill="#0e1018" stroke="#1c2030" stroke-width="2"/>
  <text x="34" y="62" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="#6b728a">${i + 1}</text>
  <g transform="translate(${(cell - 300) / 2} ${(cell - 300) / 2}) scale(3)">${m}</g></g>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W + 20}" viewBox="0 0 ${W} ${W + 20}">
<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="10" y1="90" x2="90" y2="10"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>
<rect width="100%" height="100%" fill="#06070b"/>
<text x="${x0}" y="96" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="700" fill="#eceef5">Archivers · logo options</text>
<text x="${W - x0}" y="96" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="#6b728a">#9945FF → #14F195</text>
${body}</svg>`;
writeFileSync(`${out}/logo-sheet.svg`, svg);
await sharp(Buffer.from(svg)).png().toFile(`${out}/logo-sheet.png`);
marks.forEach((m, i) => writeFileSync(`${out}/mark-${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="10" y1="90" x2="90" y2="10"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>${m}</svg>`));
console.log('done');
