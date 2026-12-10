// Times every scene's setup and per-frame draw (2D canvas, before the CRT pass) at a given window size.
//   node tools/perf.mjs [--size 1920x1080]
// Each draw is followed by a 1-pixel readback, which forces the canvas to finish (and can push it to software
// rendering), so the numbers are a worst case, useful for comparing scenes. Live frame pacing is usually far better.
import { args, launch, serve } from './browser.mjs';

const o = args();
const [width, height] = String(o.size || '1920x1080')
  .split('x')
  .map(Number);
const srv = await serve();
const page = await launch({ width, height });
await page.goto(srv.url + '?perf=1&hud=0');
await page.waitFor('document.title.startsWith("PERF")', 10 * 60 * 1000);
console.log(await page.eval('document.getElementById("result").textContent'));
await page.close();
srv.close();
process.exit(0);
