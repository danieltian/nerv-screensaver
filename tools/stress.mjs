// Draws every scene, widget and era at six screen sizes (300×200 to 4K) and reports any exception.
//   node tools/stress.mjs
// Then runs the normal app for a while (start dialog, transitions, keyboard) and reports console errors.
//   node tools/stress.mjs --only psycho,brain [--import scenes/new.js] [--nosmoke]   (just these scenes/widgets)
import { args, launch, serve } from './browser.mjs';

const o = args();
const srv = await serve();
const page = await launch({ width: 1280, height: 720, gpu: false });

const q = new URLSearchParams({ stress: '1', hud: '0', crt: '0' });
if (o.only) q.set('only', String(o.only));
if (o.import)
  String(o.import)
    .split(',')
    .forEach(m => q.append('import', m));
await page.goto(srv.url + '?' + q);
await page.waitFor('document.title.startsWith("STRESS")', 15 * 60 * 1000);
const result = await page.eval('document.getElementById("result").textContent');
console.log(result);

if (o.nosmoke) {
  await page.close();
  srv.close();
  const b = /errors=(\d+)/.exec(result);
  process.exit(b && +b[1] ? 1 : 0);
}
// smoke test of the real show: clear the launch screen's SOUND and MUSIC checkboxes and launch, then step through
// scenes with SPACE and number keys
await page.goto(srv.url);
await page.waitFor('document.body.dataset.launch && !document.getElementById("load")');
await page.eval(
  `for (const id of ['bFx', 'bMu']) { const b = document.getElementById(id); if (b.getAttribute('aria-checked') === 'true') b.click(); }`
);
await page.eval('document.getElementById("bGo").click()');
const steps = +(o.steps || 30);
for (let i = 0; i < steps; i++) {
  const key = i % 3 === 2 ? String(1 + (i % 9)) : ' ';
  await page.eval(`dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true}))`);
  await new Promise(r => setTimeout(r, 900));
}
console.log(`SMOKE steps=${steps} console errors=${page.errors.length}`);
page.errors.slice(0, 20).forEach(e => console.log('  ' + String(e).slice(0, 300)));
await page.close();
srv.close();
const bad = /errors=(\d+)/.exec(result);
process.exit((bad && +bad[1]) || page.errors.length ? 1 : 0);
