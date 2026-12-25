// Launch post image, 16:9: the mark and one short line.
import sharp from 'sharp';
const W = 1600, H = 900;
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
<radialGradient id="a" cx="50%" cy="44%" r="42%"><stop offset="0" stop-color="#9945FF" stop-opacity=".20"/><stop offset="1" stop-color="#9945FF" stop-opacity="0"/></radialGradient>
<radialGradient id="b" cx="56%" cy="62%" r="34%"><stop offset="0" stop-color="#14F195" stop-opacity=".10"/><stop offset="1" stop-color="#14F195" stop-opacity="0"/></radialGradient></defs>
<rect width="100%" height="100%" fill="#06070b"/><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)"/>
<text x="${W / 2}" y="606" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="54" font-weight="600" letter-spacing="-1" fill="#eceef5">Archivers is live.</text></svg>`;
const logo = await sharp('./brand/logo-archivers.png').trim({ threshold: 1 }).resize({ height: 230 }).png().toBuffer();
const lw = (await sharp(logo).metadata()).width;
await sharp(Buffer.from(bg)).composite([{ input: logo, left: Math.round((W - lw) / 2), top: 270 }]).png().toFile('./brand/launch.png');
console.log('ok');
