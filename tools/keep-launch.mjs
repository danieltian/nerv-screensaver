// Settles the launch screens (owner, 2026-12-13): each design is one file in src/ui/launch/, listed in
// src/ui/launch/index.js, and the page picks one at random on each load. Once the owner has chosen:
//   node tools/keep-launch.mjs signon,plate    → keeps those two, deletes the other designs' files, rewrites the
//                                                list and turns the evaluation bar off (PICKER = false)
//   node tools/keep-launch.mjs signon,plate --keep-picker   → the same, but the bar stays
//   node tools/keep-launch.mjs --list          → the designs still there
//   node tools/keep-launch.mjs --check         → the list and the files agree (npm test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  DIR = path.join(ROOT, 'src', 'ui', 'launch'),
  IDX = path.join(DIR, 'index.js'),
  SHARED = new Set(['index.js', 'kit.js']);
const src = fs.readFileSync(IDX, 'utf8'),
  lines = src.split('\n'),
  entry = l => l.match(/^\s*\['([\w-]+)', '([^']*)', \(\) => import\('\.\/([\w-]+)\.js'\)\],$/),
  list = lines.map(entry).filter(Boolean);
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !SHARED.has(f));
const [arg, flag] = process.argv.slice(2);

if (arg === '--list') {
  list.forEach((m, i) => console.log(`${String(i + 1).padStart(2, '0')}  ${m[1].padEnd(12)} ${m[2]}`));
  console.log(/export const PICKER = true;/.test(src) ? '(evaluation bar on)' : '(evaluation bar off)');
  process.exit(0);
}
if (arg === '--check') {
  const errs = [];
  for (const m of list) {
    if (m[1] !== m[3]) errs.push(`${m[1]}: imports ./${m[3]}.js`);
    if (!files.includes(m[1] + '.js')) errs.push(`${m[1]}: no src/ui/launch/${m[1]}.js`);
  }
  for (const f of files) if (!list.some(m => m[1] + '.js' === f)) errs.push(`src/ui/launch/${f} is not in the list`);
  if (!list.length) errs.push('the list is empty');
  if (errs.length) {
    console.error('launch screens:\n  ' + errs.join('\n  '));
    process.exit(1);
  }
  console.log(`launch screens: ${list.length}, list and files agree`);
  process.exit(0);
}
if (!arg || arg.startsWith('--')) {
  console.error('usage: node tools/keep-launch.mjs <id,id,…> [--keep-picker]   or   --list   or   --check');
  process.exit(1);
}
const keep = arg.split(',');
for (const id of keep)
  if (!list.some(m => m[1] === id)) {
    console.error(`${id}: not in src/ui/launch/index.js (see --list)`);
    process.exit(1);
  }
const out = lines
  .filter(l => {
    const m = entry(l);
    return !m || keep.includes(m[1]);
  })
  .join('\n')
  .replace(/export const PICKER = (true|false);/, `export const PICKER = ${flag === '--keep-picker'};`);
fs.writeFileSync(IDX, out);
const gone = files.filter(f => !keep.includes(f.slice(0, -3)));
for (const f of gone) fs.unlinkSync(path.join(DIR, f));
console.log(`kept ${keep.join(', ')}; deleted ${gone.length ? gone.join(', ') : 'nothing'}`);
console.log(flag === '--keep-picker' ? 'the evaluation bar stays' : 'the evaluation bar is off');
