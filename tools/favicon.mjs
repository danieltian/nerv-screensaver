// Renders the tab icons from the NERV logo (assets/nerv-logo-original.png, the full-size source of the logo the app
// draws), cropped to the logo and centred:
//   node tools/favicon.mjs   → assets/favicon-32.png and favicon-192.png (transparent, for the tab: browsers take
//                              the size that suits the screen's pixel density), apple-touch-icon.png (180 px, on
//                              black with a margin, for a phone's home screen, which won't show transparency)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './publish-set.mjs';
import { launch, serve } from './browser.mjs';

const srv = await serve();
const page = await launch({ width: 400, height: 400 });
await page.goto(srv.url + 'assets/nerv-logo-original.png'); // the same origin, so the pixels can be read
for (const [name, px, pad, bg] of [
  ['favicon-32.png', 32, 0, ''],
  ['favicon-192.png', 192, 0, ''],
  ['apple-touch-icon.png', 180, 0.12, '#000'],
]) {
  const data = await page.eval(`(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(srv.url + 'assets/nerv-logo-original.png')};
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const src = document.createElement('canvas');
    src.width = W; src.height = H;
    const g = src.getContext('2d');
    g.drawImage(img, 0, 0);
    // the file is the red logo on opaque black: lift it off the black (alpha from brightness, the colour divided
    // back out, exact for anything laid over black), and find its bounds
    const id = g.getImageData(0, 0, W, H), d = id.data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const a = Math.max(d[i], d[i + 1], d[i + 2]) * d[i + 3] / 255;
        if (a > 0) for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, Math.round(d[i + j] * 255 / Math.max(d[i], d[i + 1], d[i + 2])));
        d[i + 3] = Math.round(a);
        if (a > 64) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    g.putImageData(id, 0, 0);
    let cw = x1 - x0 + 1, ch = y1 - y0 + 1, cur = src, sx = x0, sy = y0;
    // fit the logo in the square, less the margin, keeping its shape
    const box = ${px} * (1 - 2 * ${pad});
    const k = box / Math.max(cw, ch);
    const tw = Math.round(cw * k), th = Math.round(ch * k);
    // shrink by halves first, so the small sizes stay smooth rather than aliased
    while (cw / 2 >= tw * 1.01) {
      const h = document.createElement('canvas');
      h.width = Math.ceil(cw / 2); h.height = Math.ceil(ch / 2);
      const hg = h.getContext('2d');
      hg.imageSmoothingQuality = 'high';
      hg.drawImage(cur, sx, sy, cw, ch, 0, 0, h.width, h.height);
      cur = h; sx = 0; sy = 0; cw = h.width; ch = h.height;
    }
    const c = document.createElement('canvas');
    c.width = c.height = ${px};
    const cg = c.getContext('2d');
    if (${JSON.stringify(bg)}) { cg.fillStyle = ${JSON.stringify(bg)}; cg.fillRect(0, 0, ${px}, ${px}); }
    cg.imageSmoothingQuality = 'high';
    cg.drawImage(cur, sx, sy, cw, ch, Math.round((${px} - tw) / 2), Math.round((${px} - th) / 2), tw, th);
    return c.toDataURL('image/png');
  })()`);
  fs.writeFileSync(path.join(ROOT, 'assets', name), Buffer.from(data.split(',')[1], 'base64'));
  console.log(`assets/${name} (${px} px)`);
}
await page.close();
srv.close();
process.exit(0);
