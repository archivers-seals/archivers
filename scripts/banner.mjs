// X header, 3:1. Logo, name, one line on what it does, and the phone with a sealed piece on its screen.
import sharp from 'sharp';
const B = './brand/';
const W = 3000, H = 1000;

// phone: render + screen content, clipped to the body
const pw = 737, ph = 1500;
const sx = Math.round(pw * 0.064), sy = Math.round(ph * 0.03), sw = Math.round(pw * 0.872), sh = Math.round(ph * 0.939);
const gw = Math.round(sw * 0.84), cell = gw / 32, gx = sx + (sw - gw) / 2, gy = sy + sh * 0.2;
let cells = '';
for (let i = 0; i < 1024; i++) {
  const k = i / 1023;
  cells += `<rect x="${(gx + (i % 32) * cell + cell * 0.08).toFixed(1)}" y="${(gy + Math.floor(i / 32) * cell + cell * 0.08).toFixed(1)}" width="${(cell * 0.84).toFixed(1)}" height="${(cell * 0.84).toFixed(1)}" fill="rgb(${Math.round(153 - 133 * k)},${Math.round(69 + 172 * k)},${Math.round(255 - 106 * k)})" opacity="0.9"/>`;
}
const lit = [37, 150, 233, 318, 402, 471, 560, 641, 699, 760, 815, 868, 905, 951, 990, 1010].map((i) => `<rect x="${(gx + (i % 32) * cell).toFixed(1)}" y="${(gy + Math.floor(i / 32) * cell).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="#fff"/>`).join('');
const screen = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="100%" height="100%" fill="#000"/><rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="70" fill="#04050a"/>
<text x="${pw / 2}" y="${gy - 46}" text-anchor="middle" font-family="Consolas, monospace" font-size="27" fill="#8b91a7">piece sealed · 1,024 nodes</text>${cells}${lit}
<text x="${pw / 2}" y="${gy + gw + 86}" text-anchor="middle" font-family="Consolas, monospace" font-size="27" fill="#14F195">round proved in 127 ms</text>
<text x="${pw / 2}" y="${gy + gw + 132}" text-anchor="middle" font-family="Consolas, monospace" font-size="23" fill="#5a6078">16 nodes opened · 4 s window</text></svg>`;
const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect x="${pw * 0.031}" y="${ph * 0.015}" width="${pw * 0.938}" height="${ph * 0.969}" rx="${pw * 0.115}" ry="${ph * 0.056}" fill="#fff"/></svg>`;
const body = await sharp(Buffer.from(screen)).composite([{ input: await sharp('public/phone.webp').png().toBuffer(), blend: 'screen' }]).png().toBuffer();
const phone = await sharp(body).ensureAlpha().composite([{ input: Buffer.from(mask), blend: 'dest-in' }]).png().toBuffer();
const phH = 1240, phW = Math.round((phH * pw) / ph);
const phoneBig = await sharp(phone).resize({ height: phH }).rotate(-9, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
const pm = await sharp(phoneBig).metadata();

// background and text
let lines = '';
for (let x = 0; x <= W; x += 100) lines += `<path d="M${x} 0V${H}" stroke="#141826" stroke-width="2"/>`;
for (let y = 0; y <= H; y += 100) lines += `<path d="M0 ${y}H${W}" stroke="#141826" stroke-width="2"/>`;
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
<radialGradient id="a" cx="78%" cy="40%" r="45%"><stop offset="0" stop-color="#9945FF" stop-opacity=".30"/><stop offset="1" stop-color="#9945FF" stop-opacity="0"/></radialGradient>
<radialGradient id="b" cx="92%" cy="85%" r="38%"><stop offset="0" stop-color="#14F195" stop-opacity=".16"/><stop offset="1" stop-color="#14F195" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="#06070b"/><stop offset=".55" stop-color="#06070b" stop-opacity=".6"/><stop offset="1" stop-color="#06070b" stop-opacity="0"/></linearGradient>
<linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>
<rect width="100%" height="100%" fill="#06070b"/>${lines}<rect width="100%" height="100%" fill="url(#fade)"/><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)"/></svg>`;
const pTop = Math.round((H - pm.height) / 2) + 150, y0 = Math.max(0, -pTop);
const phoneCut = await sharp(phoneBig).extract({ left: 0, top: y0, width: Math.min(pm.width, W - 2150), height: Math.min(pm.height - y0, H - Math.max(0, pTop)) }).png().toBuffer();
const F = 'Segoe UI, Arial, sans-serif';
const logoSrc = await sharp(B + 'logo-archivers.png').trim({ threshold: 1 }).png().toBuffer();
async function make(name, logoH, place) {
  const logo = await sharp(logoSrc).resize({ height: logoH }).png().toBuffer();
  const lw = (await sharp(logo).metadata()).width;
  const { lx, ly, svg } = place(lw);
  const text = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient></defs>${svg}</svg>`;
  await sharp(Buffer.from(bg)).composite([{ input: phoneCut, left: 2150, top: Math.max(0, pTop) }, { input: logo, left: Math.round(lx), top: Math.round(ly) }, { input: Buffer.from(text), left: 0, top: 0 }]).png().toFile(B + name + '.png');
  await sharp(B + name + '.png').resize(1500, 500).png().toFile(B + name + '-1500x500.png');
}
const L1 = 'Solana’s history, sealed on phones', L2 = 'and proved every five minutes.';
// A: same layout, everything smaller
await make('banner-a', 300, (lw) => ({ lx: 760, ly: 350, svg: `<text x="${820 + lw}" y="470" font-family="${F}" font-size="118" font-weight="700" letter-spacing="-3" fill="#eceef5">Archivers</text><text x="${824 + lw}" y="548" font-family="${F}" font-size="42" fill="#b9bed0">${L1}</text><text x="${824 + lw}" y="606" font-family="${F}" font-size="42" fill="#b9bed0">${L2}</text>` }));
// B: small mark and name on one line, the sentence under it
await make('banner-b', 150, (lw) => ({ lx: 820, ly: 360, svg: `<text x="${856 + lw}" y="468" font-family="${F}" font-size="96" font-weight="700" letter-spacing="-2" fill="#eceef5">Archivers</text><text x="822" y="600" font-family="${F}" font-size="40" fill="#b9bed0">${L1} ${L2}</text><rect x="822" y="644" width="110" height="6" rx="3" fill="url(#g)"/>` }));
// C: centred, mark above a small name
await make('banner-c', 200, (lw) => ({ lx: 1380 - lw / 2, ly: 250, svg: `<text x="1380" y="560" text-anchor="middle" font-family="${F}" font-size="84" font-weight="700" letter-spacing="-2" fill="#eceef5">Archivers</text><text x="1380" y="636" text-anchor="middle" font-family="${F}" font-size="36" fill="#b9bed0">${L1} ${L2}</text>` }));
console.log('ok');
