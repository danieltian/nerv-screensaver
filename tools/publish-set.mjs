// The files that make up the app: the claude.ai copy is published from publishSet() alone, the GitHub Pages site from
// publishSet() plus mediaSet() (see CLAUDE.md, Hard rules). Paths are relative to the repo root, with forward slashes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const walk = d =>
  fs
    .readdirSync(path.join(ROOT, d), { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));

export function publishSet() {
  return [
    'index.html',
    'styles.css',
    'assets/nerv-logo.png',
    'assets/favicon-32.png',
    'assets/favicon-192.png',
    'assets/apple-touch-icon.png',
    ...walk('src'),
  ];
}

// the recordings: the soundtrack MP3s and the effects cut from the sound-design videos. Deployed to GitHub Pages
// (build-site.mjs --media).
export function mediaSet() {
  const has = d => fs.existsSync(path.join(ROOT, d));
  return [...(has('music') ? walk('music').filter(f => /\.mp3$/i.test(f)) : []), ...(has('sfx') ? walk('sfx') : [])];
}
