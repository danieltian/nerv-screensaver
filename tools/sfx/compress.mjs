// Encodes every cue in sfx/ as Ogg Opus next to its WAV, and records it in sfx/index.json (`ogg`).
//   node tools/sfx/compress.mjs            (tools/sfx/extract.mjs runs it after writing its WAVs)
// GitHub Pages doesn't gzip audio, so the 16-bit WAVs went out as they are: 12 MB for 72 s of sound. At 128 kb/s
// Opus they are about a tenth of that. The app fetches the Opus file where the browser can play Opus, and the
// WAV otherwise or when a decode fails (src/audio/cues.js), so both are deployed. Opus encodes at 48 kHz and its
// files say how many samples to skip at the start, so the decoded cue lines up with the WAV to the sample.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  OUT = path.join(ROOT, 'sfx'),
  RATE = '128k';

export function compress() {
  const ixFile = path.join(OUT, 'index.json'),
    ix = JSON.parse(fs.readFileSync(ixFile, 'utf8'));
  let wav = 0,
    ogg = 0;
  for (const c of ix.cues) {
    const src = path.join(OUT, c.file),
      name = c.file.replace(/\.wav$/i, '.ogg'),
      dst = path.join(OUT, name);
    const r = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-y', '-i', src, '-c:a', 'libopus', '-b:a', RATE, '-vbr', 'on', '-application', 'audio', dst],
      { encoding: 'utf8' }
    );
    if (r.status !== 0) throw new Error('ffmpeg failed on ' + c.file + ': ' + r.stderr);
    c.ogg = name;
    wav += fs.statSync(src).size;
    ogg += fs.statSync(dst).size;
  }
  fs.writeFileSync(ixFile, JSON.stringify(ix, null, 1));
  console.log(
    `${ix.cues.length} cues as Opus ${RATE}: ${(ogg / 1048576).toFixed(2)} MB (WAV ${(wav / 1048576).toFixed(1)} MB)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) compress();
