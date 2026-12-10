// Checks the hosted copy before republishing: serves only the files that get published (no music/) and checks that
//   1. the show starts and draws, music reports missing, and the effects fall back to synthesis (no sfx/),
//   2. MP3s loaded by hand (as through Settings) decode, and come back from IndexedDB after a reload,
//   3. a dozen scene changes run without console errors.
// Each run checks both ways a host can answer a missing file: a 404, or the index page with status 200.
//   node tools/host-test.mjs            prints the file list with --list
// Step 2 needs the two MP3s in music/; without them it is skipped.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, launch } from './browser.mjs';

// the files the artifact is published from (see CLAUDE.md, Hosted copy)
export function publishSet() {
  const walk = d =>
    fs
      .readdirSync(path.join(ROOT, d), { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
  return ['index.html', 'styles.css', 'assets/nerv-logo.png', ...walk('src')];
}

const files = publishSet();
if (process.argv.includes('--list')) {
  console.log(files.join('\n') + `\n${files.length} files`);
  process.exit(0);
}
const TRACKS = ['Decisive Battle.mp3', 'Spending Time In Preparation.mp3'];
const haveMp3 = TRACKS.every(f => fs.existsSync(path.join(ROOT, 'music', f)));
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(mode) {
  const allowed = new Set(files);
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';
    let f = u.startsWith('__test/') ? 'music/' + u.slice(7) : allowed.has(u) ? u : null;
    if (!f && mode === 'page') f = 'index.html';
    if (!f) {
      r.writeHead(404);
      return r.end('not found');
    }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(path.join(ROOT, f)).pipe(r);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const page = await launch({ width: 1280, height: 720 });
  const music = () => page.eval(`import('./src/audio/music.js').then(m => m.MZ.state)`);
  const until = async (states, ms) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(200)) if (states.includes(await music())) return;
  };
  const lit = () =>
    page.eval(`(() => { const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n; })()`);
  const engage = async () => {
    await page.waitFor('document.getElementById("bGo")');
    await sleep(500);
    await page.eval('document.getElementById("bGo").click()');
  };
  const fails = [];
  const check = (ok, what) => (console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fails.push(what));

  console.log(`missing files answered with ${mode === 'page' ? 'the index page (200)' : '404'}`);
  await page.goto(url);
  await engage();
  await until(['missing', 'ready'], 15000);
  await sleep(1500);
  const m1 = await music(),
    l1 = await lit();
  check(l1 > 1000, `show draws (${l1} lit samples)`);
  check(m1 === 'missing', `music reports missing without music/ (${m1})`);
  const cs = await page.eval(`import('./src/audio/cues.js').then(m => m.CUE.state)`);
  check(cs === 'none', `sound effects fall back to synthesis without sfx/ (${cs})`);
  if (haveMp3) {
    await page.eval(`(async () => {
      const f = async n => new File([await (await fetch('/__test/' + encodeURIComponent(n))).arrayBuffer()], n, { type: 'audio/mpeg' });
      const m = await import('./src/audio/music.js');
      await m.musFromFiles([await f(${JSON.stringify(TRACKS[0])}), await f(${JSON.stringify(TRACKS[1])})]);
    })()`);
    await until(['ready', 'missing'], 60000);
    check((await music()) === 'ready', `hand-loaded MP3s play (${await music()})`);
    await sleep(1000); // let IndexedDB finish writing
    await page.goto(url);
    await engage();
    await until(['ready', 'missing'], 60000);
    check((await music()) === 'ready', `hand-loaded MP3s come back after a reload (${await music()})`);
  } else console.log('  skip hand-loaded MP3s: music/ has no copies to load');
  for (let i = 0; i < 12; i++) {
    await page.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))`);
    await sleep(700);
  }
  const l2 = await lit();
  check(l2 > 1000, `still drawing after 12 scene changes (${l2} lit samples)`);
  check(page.errors.length === 0, `no console errors (${page.errors.length})`);
  page.errors.slice(0, 10).forEach(e => console.log('    ' + String(e).slice(0, 300)));
  await page.close();
  srv.closeAllConnections();
  srv.close();
  return fails;
}

console.log(`${files.length} files in the publish set, none from music/`);
const fails = [...(await run('404')), ...(await run('page'))];
console.log(fails.length ? `HOSTTEST failed: ${fails.length}` : 'HOSTTEST ok');
process.exit(fails.length ? 1 : 0);
