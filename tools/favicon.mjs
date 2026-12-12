// Renders the PNG copies of the tab icon from assets/favicon.svg, for browsers that don't take an SVG icon and for
// a phone's home screen:
//   node tools/favicon.mjs   → assets/favicon-32.png, assets/apple-touch-icon.png (180 px)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './publish-set.mjs';
import { launch, serve } from './browser.mjs';

const srv = await serve();
const page = await launch({ width: 400, height: 400 });
await page.goto(srv.url + 'assets/favicon.svg');
for (const [name, px] of [
  ['favicon-32.png', 32],
  ['apple-touch-icon.png', 180],
]) {
  const data = await page.eval(`(async () => {
    const img = new Image();
    img.src = location.href;
    await img.decode();
    const c = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas'); // the page is the SVG
    c.width = c.height = ${px};
    c.getContext('2d').drawImage(img, 0, 0, ${px}, ${px});
    return c.toDataURL('image/png');
  })()`);
  fs.writeFileSync(path.join(ROOT, 'assets', name), Buffer.from(data.split(',')[1], 'base64'));
  console.log(`assets/${name} (${px} px)`);
}
await page.close();
srv.close();
process.exit(0);
