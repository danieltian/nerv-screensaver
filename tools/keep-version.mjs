// Settles the two versions of the original scenes (owner, 2026-12-12): each such scene has its original,
// src/scenes/<id>.js, and a NERV version, src/scenes/<id>.nerv.js; since 2026-12-15 either plays, at random, each
// time the scene starts (src/scenes/registry.js makeOf). Once the owner has chosen, this keeps one and deletes the
// other:
//   node tools/keep-version.mjs nerv plugdepth,radar   → the NERV version becomes src/scenes/<id>.js (EVN → EV)
//   node tools/keep-version.mjs orig cardio            → src/scenes/<id>.nerv.js is deleted
//   node tools/keep-version.mjs --list                 → the scenes that still have two versions
// then rewrites src/scenes/index.js (tools/scene-list.mjs). A scene with one version left always plays it; with none
// left anywhere, EVN(), VER, makeIcon and the version pick in makeOf can go.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  DIR = path.join(ROOT, 'src', 'scenes'),
  two = fs
    .readdirSync(DIR)
    .filter(f => f.endsWith('.nerv.js'))
    .map(f => f.slice(0, -8));
const [keep, list] = process.argv.slice(2);
if (keep === '--list') {
  console.log(two.join('\n') || '(none)');
  process.exit(0);
}
if (!['nerv', 'orig'].includes(keep) || !list) {
  console.error('usage: node tools/keep-version.mjs nerv|orig <id,id,…|all>   or   --list');
  process.exit(1);
}
const ids = list === 'all' ? two : list.split(',');
for (const id of ids) {
  const orig = path.join(DIR, id + '.js'),
    nerv = path.join(DIR, id + '.nerv.js');
  if (!fs.existsSync(nerv)) {
    console.error(`${id}: no src/scenes/${id}.nerv.js (only one version)`);
    process.exit(1);
  }
  if (keep === 'orig') fs.unlinkSync(nerv);
  else {
    const src = fs
      .readFileSync(nerv, 'utf8')
      .replace(/\bimport \{ EVN \} from '\.\/registry\.js';/, "import { EV } from './registry.js';")
      .replace(/\bEVN\(/g, 'EV(');
    fs.writeFileSync(orig, src);
    fs.unlinkSync(nerv);
  }
  console.log(`${id}: kept the ${keep === 'nerv' ? 'NERV version' : 'original'}`);
}
execFileSync(process.execPath, [path.join(ROOT, 'tools', 'scene-list.mjs')], { stdio: 'inherit' });
