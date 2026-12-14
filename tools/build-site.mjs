// Builds the static site into a folder. The Pages workflow runs this same script with --media.
//
//   node tools/build-site.mjs              → _site/ with the app only (index.html, styles.css, the logo, src/): the
//                                            same files as the claude.ai copy
//   node tools/build-site.mjs --media      → also the soundtrack MP3s (music/) and the cut effects (sfx/): exactly
//                                            what GitHub Pages serves, and plays like npm start. The app's own
//                                            files go under v/<hash>/ (see "Cache busting" below)
//   node tools/build-site.mjs --out dir    → another folder inside the repo (default _site)
//   node tools/build-site.mjs --media --no-bundle → the Pages build with src/ copied as it is (no bundle)
//   node server.js 8081 _site              → serve the result at http://localhost:8081/
//
// Development has no compile step: the browser loads the ES modules in src/ as they are. The Pages build (--media)
// bundles and minifies them (see "Bundle" below); the app-only build (the claude.ai file set) copies them as they are.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, mediaSet, publishSet } from './publish-set.mjs';

const argv = process.argv.slice(2),
  media = argv.includes('--media'),
  bundle = media && !argv.includes('--no-bundle'),
  oi = argv.indexOf('--out'),
  out = path.resolve(ROOT, oi >= 0 ? argv[oi + 1] || '' : '_site');

// the output folder is emptied first, so it must be inside the repo and either new, empty, or made by this script
// (marked with MARK); anything else, such as src/ or docs/, is refused
const MARK = '.nerv-site',
  rel = path.relative(ROOT, out),
  exists = fs.existsSync(out),
  ours = exists && (fs.existsSync(path.join(out, MARK)) || fs.readdirSync(out).length === 0);
if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || (exists && !ours)) {
  console.error(`refusing to build into ${out}: use a new folder inside the repo (it gets emptied on every build)`);
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, MARK), 'built by tools/build-site.mjs; emptied on every build\n');

const files = [...publishSet(), ...(media ? mediaSet() : [])];

/* Cache busting (the Pages build). GitHub Pages lets browsers reuse every file for 10 minutes (max-age=600), and the
   ES modules import each other by relative path, so a query on main.js alone would not reach them. The app's own
   files (styles.css, the logo, src/) go under v/<hash>/, the hash taken from the app's contents: a deploy that
   changes the app gives every module a new URL, and one that doesn't keeps the cache. index.html is rewritten to
   load them from there and carries the hash in data-v; version.txt holds it too, and the inline script in
   index.html reloads a page the browser reused from before the deploy. The recordings keep their paths, as they
   rarely change and are large. */
let ver = '';
if (media) {
  const h = crypto.createHash('sha256');
  for (const f of [...publishSet()].sort()) h.update(f + '\0').update(fs.readFileSync(path.join(ROOT, f)));
  ver = h.digest('hex').slice(0, 12);
}
const app = new Set(publishSet()),
  dest = f => (ver && app.has(f) && f !== 'index.html' ? `v/${ver}/${f}` : f);
let bytes = 0;
/* Bundle (the Pages build, owner 2026-12-11). The app's ~140 modules become one minified script, v/<hash>/src/main.js,
   plus a chunk for the test-mode code that only capture URLs load (dev.js), each with a linked source map holding
   the original sources. styles.css is minified with its own map. Non-ASCII text stays literal (charset utf8): main.js
   reads the loaded scripts for the kanji they draw, to ask the web font for those glyphs early. The bundle keeps the
   files' places that are looked up by URL: src/paths.js sits in src/ as the bundle does, and the launch screens'
   sources (src/ui/launch/) are copied as they are, since ui/standby.js reads their kanji first. */
const skip = new Set();
let preload = [];
if (bundle) {
  let esbuild;
  try {
    esbuild = await import('esbuild');
  } catch (e) {
    console.error('the Pages build bundles with esbuild: run `npm ci` first (or build with --no-bundle)');
    process.exit(1);
  }
  const vdir = path.join(out, 'v', ver);
  const r = await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'esm',
    splitting: true,
    outdir: path.join(vdir, 'src'),
    chunkNames: '[name]-[hash]', // scene chunks keep their file's name; shared code is chunk-<hash>
    minify: true,
    sourcemap: 'linked',
    sourcesContent: true,
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    metafile: true,
    logLevel: 'warning',
  });
  const css = await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: ['styles.css'],
    bundle: false,
    minify: true,
    sourcemap: 'linked',
    outfile: path.join(vdir, 'styles.css'),
    charset: 'utf8',
    logLevel: 'warning',
    metafile: true,
  });
  // the chunks main.js imports at its top: preloaded from index.html, so they don't wait for main.js to arrive
  const mainOut = Object.keys(r.metafile.outputs).find(o => r.metafile.outputs[o].entryPoint === 'src/main.js');
  preload = r.metafile.outputs[mainOut].imports
    .filter(i => i.kind === 'import-statement')
    .map(i => path.relative(out, path.join(ROOT, i.path)).split(path.sep).join('/'));
  for (const o of [...Object.keys(r.metafile.outputs), ...Object.keys(css.metafile.outputs)])
    bytes += fs.statSync(path.join(ROOT, o)).size;
  for (const f of files)
    if ((f.startsWith('src/') && f.endsWith('.js') && !f.startsWith('src/ui/launch/')) || f === 'styles.css')
      skip.add(f);
}
for (const f of files) {
  if (skip.has(f)) continue;
  const to = path.join(out, dest(f));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
  bytes += fs.statSync(to).size;
}
if (ver) {
  const ix = path.join(out, 'index.html');
  let s = fs.readFileSync(ix, 'utf8');
  for (const [a, b] of [
    ['<html lang="en">', `<html lang="en" data-v="${ver}">`],
    ['href="styles.css"', `href="v/${ver}/styles.css"`],
    ['src="src/main.js"', `src="v/${ver}/src/main.js"`],
  ]) {
    if (s.split(a).length !== 2) {
      console.error(`index.html: expected exactly one ${a}`);
      process.exit(1);
    }
    s = s.replace(a, b);
  }
  // the tab icons live with the app's files too
  s = s.split('href="assets/').join(`href="v/${ver}/assets/`);
  if (preload.length) {
    const tag = `<script type="module" src="v/${ver}/src/main.js"`;
    if (s.split(tag).length !== 2) {
      console.error('index.html: expected exactly one module script tag for main.js');
      process.exit(1);
    }
    s = s.replace(tag, preload.map(p => `<link rel="modulepreload" href="${p}">`).join('') + tag);
  }
  fs.writeFileSync(ix, s);
  fs.writeFileSync(path.join(out, 'version.txt'), ver + '\n');
}
if (!media && files.some(f => /\.(mp3|wav)$/i.test(f))) {
  console.error('recordings ended up in the public build');
  process.exit(1);
}
const nMedia = media ? mediaSet().length : 0;
console.log(
  `${path.relative(ROOT, out) || '.'}: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB` +
    (media
      ? ` (with ${nMedia} recordings: the GitHub Pages build, version ${ver}${bundle ? ', bundled and minified' : ''})`
      : ' (app only: the claude.ai file set)')
);
