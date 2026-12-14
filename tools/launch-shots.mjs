// Shoot the launch screens (src/ui/launch/) at a range of screen shapes, held at a moment (?lt=), and make a sheet
// per design: node tools/launch-shots.mjs [ids comma | all] [--t 2] [--era tv] [--out shots/launch] [--sizes desk,phone]
// Phone and tablet sizes are shot as a touchscreen (no key caps, "tap"). Prints any page errors.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, launch, serve } from './browser.mjs';

const { pos, opt } = (() => {
  const a = process.argv.slice(2),
    o = {},
    p = [];
  for (let i = 0; i < a.length; i++) a[i].startsWith('--') ? (o[a[i].slice(2)] = a[++i]) : p.push(a[i]);
  return { pos: p, opt: o };
})();
const SIZES = {
  desk: [1280, 720, false], // 16:9
  wide: [1720, 720, false], // 21:9
  four3: [1024, 768, false], // 4:3
  square: [900, 900, false],
  phoneL: [844, 390, true], // a phone held sideways
  phone: [390, 844, true],
  tablet: [768, 1024, true], // 3:4
  phone169: [360, 640, true],
};
const list = fs
  .readFileSync(path.join(ROOT, 'src/ui/launch/index.js'), 'utf8')
  .split('\n')
  .map(l => l.match(/^\s*\['([\w-]+)', '([^']*)'/))
  .filter(Boolean)
  .map(m => [m[1], m[2]]);
const want = !pos[0] || pos[0] === 'all' ? list.map(l => l[0]) : pos[0].split(',');
const sizes = (opt.sizes ? opt.sizes.split(',') : Object.keys(SIZES)).map(k => [k, ...SIZES[k]]);
const out = path.resolve(ROOT, opt.out || 'shots/launch'),
  t = opt.t || '2',
  era = opt.era || 'tv';
fs.mkdirSync(out, { recursive: true });
const srv = await serve();
const page = await launch({ width: 1280, height: 720 });
let bad = 0;
for (const [k, w, h, touch] of sizes) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await page.cdp(
    'Emulation.setTouchEmulationEnabled',
    touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false }
  );
  for (const id of want) {
    const before = page.errors.length;
    await page.goto(`${srv.url}?era=${era}&seed=7&launch=${id}&lt=${t}`);
    try {
      await page.waitFor(
        `document.body.dataset.launch === ${JSON.stringify(id)} && !document.getElementById('load')`,
        15000
      );
      await page.eval('document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,250)))');
      await page.frames(4);
    } catch (e) {
      console.log('TIMEOUT', id, k, e.message);
      bad++;
    }
    await page.screenshot(path.join(out, `${id}-${k}.png`));
    if (page.errors.length > before) {
      bad++;
      console.log('ERR', id, k, page.errors.slice(before, before + 3));
    }
  }
}
// a sheet per design: the landscape shapes in one row, the portrait ones in the next, 300 px high
for (const id of want) {
  const ims = sizes.map(([k, w, h]) => [
    k,
    w,
    h,
    'data:image/png;base64,' + fs.readFileSync(path.join(out, `${id}-${k}.png`)).toString('base64'),
  ]);
  const name = (list.find(l => l[0] === id) || [id, id])[1];
  const data = await page.eval(`(async () => {
    const I = ${JSON.stringify(ims)}, th = 300, g = 16, head = 54;
    const rows = [I.filter(i => i[1] >= i[2]), I.filter(i => i[1] < i[2])].filter(r => r.length);
    const rw = r => r.reduce((s, i) => s + (i[1] * th) / i[2] + g, g);
    const c = document.createElement('canvas');
    c.width = Math.max(...rows.map(rw));
    c.height = head + rows.length * (th + 30) + g;
    const x = c.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#ff7b00'; x.font = '900 28px Archivo, sans-serif'; x.fillText(${JSON.stringify(name)} + '  ·  ' + ${JSON.stringify(id)}, g, 36);
    let y = head;
    for (const r of rows) {
      let xx = g;
      for (const [k, w, h, s] of r) {
        const im = new Image(); im.src = s; await im.decode();
        const ww = (w * th) / h;
        x.drawImage(im, xx, y, ww, th);
        x.fillStyle = '#999'; x.font = '600 14px Archivo Narrow, sans-serif'; x.fillText(k + '  ' + w + '×' + h, xx, y + th + 18);
        xx += ww + g;
      }
      y += th + 30;
    }
    return c.toDataURL('image/png'); })()`);
  fs.writeFileSync(path.join(out, `${id}-sheet.png`), Buffer.from(data.split(',')[1], 'base64'));
}
await page.close();
srv.close();
console.log(
  bad ? `${bad} problem(s)` : `ok: ${want.length} design(s) × ${sizes.length} size(s) in ${path.relative(ROOT, out)}`
);
process.exit(bad ? 1 : 0);
