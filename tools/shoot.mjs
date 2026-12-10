// Screenshots of scenes at a fixed time, for checking changes against the reference frames.
//
//   node tools/shoot.mjs psycho,magi                 → shots/tv-psycho-t4.png …
//   node tools/shoot.mjs all --era eoe --t 6         → every scene
//   node tools/shoot.mjs dash --wid osc,route,city   → a monitor wall made of these widgets
//
// Options: --era tv|eoe|rb (tv)  --t seconds (4)  --size 1280x720  --cam ev|mon|tilt|low|none (none)
//          --yaw radians (pins how oblique the --cam shot is)
//          --seed n (7)  --wid ids  --crt 0  --out dir (shots)  --nogpu  --import scenes/new.js
//          --t also takes a list: --t 0.5,1,2.25 shoots each time;  --v <variant> pins a scene variant
import path from 'node:path';
import { ROOT, args, launch, serve } from './browser.mjs';

const o = args();
const [w, h] = String(o.size || '1280x720')
  .split('x')
  .map(Number);
const era = o.era || 'tv',
  times = String(o.t ?? 4)
    .split(',')
    .map(Number),
  out = path.resolve(ROOT, o.out || 'shots');
const srv = await serve();
const page = await launch({ width: w, height: h, gpu: !o.nogpu });
let ids = String(o._[0] || 'dash').split(',');
if (ids[0] === 'all') {
  await page.goto(srv.url + '?hud=0');
  await page.waitFor('document.querySelector("#scList li")');
  ids = await page.eval(
    '[...document.querySelectorAll("#scList li")].map(li=>li.id.slice(4)).filter(id=>id!=="random")'
  );
}
let failed = 0;
for (const id of ids)
  for (const t of times) {
    const q = new URLSearchParams({
      scene: id,
      era,
      t: String(t),
      freeze: '1',
      hud: '0',
      cam: o.cam || 'none',
      seed: String(o.seed || 7),
    });
    if (o.wid) q.set('wid', o.wid);
    // --yaw <radians>: pins how oblique the --cam shot is (the side stays random)
    if (o.yaw) q.set('yaw', String(o.yaw));
    // --v <variant>: scenes with variants (danger, word, alert …) pin one for the capture
    if (o.v) q.set('v', String(o.v));
    // --import scenes/new.js[,…]: modules not yet listed in scenes/index.js (new scenes in progress)
    if (o.import)
      String(o.import)
        .split(',')
        .forEach(m => q.append('import', m));
    if (o.crt !== undefined) q.set('crt', String(o.crt));
    const before = page.errors.length;
    await page.goto(srv.url + '?' + q);
    await page.waitFor('window.__nerv');
    await page.eval('document.fonts.ready.then(()=>new Promise(r=>setTimeout(r,400)))');
    await page.frames(3);
    const file = path.join(out, `${era}-${id}${o.v ? '-' + o.v : ''}-t${t}.png`);
    await page.screenshot(file);
    const errs = page.errors.slice(before);
    if (errs.length) failed++;
    console.log(path.relative(ROOT, file), errs.length ? 'ERRORS: ' + errs.join(' | ').slice(0, 400) : 'ok');
  }
await page.close();
srv.close();
process.exit(failed ? 1 : 0);
