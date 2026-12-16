// Frame cost of the launch screen and every scene on the real GPU path: for each frame, the time from the frame's
// start until the GPU has finished it (the scene's 2D drawing, its raster, the CRT shader), measured by waiting
// on the WebGL context (gl.finish) after the app's frame. Each scene plays its whole natural length once.
//   node tools/fps.mjs [--size 3840x2160] [--era tv] [--only id,id] [--v variant] [--ver nerv] [--min 120]
//   (--ver nerv: the NERV versions of the scenes that have two; otherwise the originals, scenes/registry.js)
// Waiting for the GPU every frame stops the CPU and GPU overlapping, so the cost is an upper bound: a frame rate of
// 1000 / cost or better is sustainable. The browser keeps its normal frame cadence: with the frame-rate cap and vsync
// off the GPU saturates and the page stalls for 15–150 ms at random, which a capped display never sees, and headless
// frame intervals are not representative either, so neither is used. Unlike tools/perf.mjs there is no pixel
// readback, so the canvas stays on the GPU as it does in use.
// Prints per scene: average cost, the 1% worst (as fps), the slowest frame and when it happened, and its JS share.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, args, launch, serve } from './browser.mjs';

const o = args();
const [width, height] = String(o.size || '3840x2160')
  .split('x')
  .map(Number);
const era = o.era || 'tv',
  vq = (o.v ? `&v=${o.v}` : '') + (o.ver ? `&ver=${o.ver}` : ''), // a scene variant and the version, as in tools/shoot.mjs
  min = +(o.min || 120),
  only = o.only ? String(o.only).split(',') : null;
const srv = await serve();
const page = await launch({ width, height });

// per-frame cost for `ms` milliseconds; `hook` wraps the scene's draw to time its JS and note its scene time
const SAMPLE = `async (ms, hook) => {
  const { GL } = await import('/src/render/crt.js'), gl = GL.gl;
  let js = 0, lt = 0;
  if (hook) { const sc = hook, d = sc.draw; sc.draw = (t, dt) => { const a = performance.now(); d(t, dt); js = performance.now() - a; lt = t; }; }
  const c = [], w = [];
  await new Promise(res => { const t0 = performance.now(); const f = ts => { if (gl) gl.finish(); const v = performance.now() - ts; c.push(v); w.push([v, lt, js]); if (ts - t0 < ms) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  c.sort((a, b) => a - b); w.sort((a, b) => b[0] - a[0]);
  return { avg: c.reduce((a, b) => a + b, 0) / c.length, p99: c[Math.floor(c.length * 0.99)], max: w[0], n: c.length, gl: !!gl };
}`;
const rows = [];
const row = (id, v) => {
  rows.push([id, v]);
  const f99 = 1000 / v.p99;
  console.log(
    id.padEnd(13),
    v.avg.toFixed(2).padStart(6),
    f99.toFixed(0).padStart(6),
    v.max[0].toFixed(1).padStart(7),
    ('@' + v.max[1].toFixed(2)).padStart(7),
    ('js ' + v.max[2].toFixed(1)).padStart(8),
    f99 < min ? `  < ${min}` : ''
  );
};
await page.goto(srv.url + `?era=${era}&seed=7`);
await page.waitFor('document.fonts.status==="loaded"');
const gpu = await page.eval(
  `(() => { const g = document.createElement('canvas').getContext('webgl'), d = g && g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`
);
console.log(
  `FRAME COST ${width}x${height} era=${era} gpu=${gpu}\n(avg ms / 1% low as fps / slowest frame ms @ scene time, its JS ms)`
);
await new Promise(r => setTimeout(r, 1000));
// the launch screen: each of its designs (src/ui/launch/index.js), 'standby' in --only for all of them
if (!only || only.includes('standby'))
  for (const [, id] of fs
    .readFileSync(path.join(ROOT, 'src/ui/launch/index.js'), 'utf8')
    .matchAll(/^\s*\['([\w-]+)'/gm)) {
    await page.goto(srv.url + `?era=${era}&seed=7&launch=${id}`);
    await page.waitFor(`document.body.dataset.launch === '${id}' && !document.getElementById('load')`);
    await new Promise(r => setTimeout(r, 500));
    row('launch:' + id, JSON.parse(await page.eval(`(${SAMPLE})(3000).then(JSON.stringify)`)));
  }
await page.goto(srv.url + `?scene=dash&hud=0&era=${era}&seed=7${vq}`);
await page.waitFor('document.fonts.status==="loaded"');
await new Promise(r => setTimeout(r, 1500));
const ids = (
  only || JSON.parse(await page.eval(`import('/src/scenes/registry.js').then(m => JSON.stringify(Object.keys(m.EVS)))`))
).filter(id => id !== 'standby');
for (const id of ids) {
  const v = await page.eval(`(async () => {
    const app = await import('/src/app.js'), st = (await import('/src/core/state.js')).state;
    app.startEvent(${JSON.stringify(id)});
    const d = st.scene.dur; st.scene.dur = 1e9; // hold the scene: no advance mid-sample
    return JSON.stringify(await (${SAMPLE})(Math.min(d, 20) * 1000, st.scene));
  })()`);
  row(id, JSON.parse(v));
}
const low = rows.filter(r => 1000 / r[1].p99 < min).sort((a, b) => b[1].p99 - a[1].p99);
console.log(low.length ? `\nBELOW ${min} (1% low): ${low.map(r => r[0]).join(' ')}` : `\nALL ≥ ${min} fps (1% low)`);
await page.close();
srv.close();
process.exit(0);
