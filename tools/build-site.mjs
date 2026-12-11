// Builds the static site into a folder. The Pages workflow runs this same script with --media.
//
//   node tools/build-site.mjs              → _site/ with the app only (index.html, styles.css, the logo, src/): the
//                                            same files as the claude.ai copy
//   node tools/build-site.mjs --media      → also the soundtrack MP3s (music/) and the cut effects (sfx/): exactly
//                                            what GitHub Pages serves, and plays like npm start
//   node tools/build-site.mjs --out dir    → another folder inside the repo (default _site)
//   node server.js 8081 _site              → serve the result at http://localhost:8081/
//
// There is no compile step: the site is the same ES modules the browser loads in development.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, mediaSet, publishSet } from './publish-set.mjs';

const argv = process.argv.slice(2),
  media = argv.includes('--media'),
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
let bytes = 0;
for (const f of files) {
  const to = path.join(out, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
  bytes += fs.statSync(to).size;
}
if (!media && files.some(f => /\.(mp3|wav)$/i.test(f))) {
  console.error('recordings ended up in the public build');
  process.exit(1);
}
const nMedia = media ? mediaSet().length : 0;
console.log(
  `${path.relative(ROOT, out) || '.'}: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB` +
    (media ? ` (with ${nMedia} recordings: the GitHub Pages build)` : ' (app only: the claude.ai file set)')
);
