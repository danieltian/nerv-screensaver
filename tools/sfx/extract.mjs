// Cuts the sound effects out of the three sound-design videos into sfx/ (tracked in git and deployed to GitHub Pages).
//   node tools/sfx/extract.mjs --ref <folder with videos/> [--only v1-S13,v3-S05]   (or NERV_REF=<folder>)
// The cut list is tools/sfx/cues.json: one cue per catalogued shot, with the shot's start and end from docs/video/*.md.
// The designers cut their sound on the picture cut, but each video's audio trails its picture by a steady 35–65 ms.
// So the tool first measures that lag (the median distance from each catalogue cut to the biggest change in the
// sound near it), then places every cut at catalogue time + lag and snaps it to the sharpest edge within ±45 ms.
// Cuts are then faded and levelled (RMS −18 dBFS, peak ≤ −1 dBFS, at most +12 dB of gain) and written as WAV, and
// each is encoded as Ogg Opus beside it (tools/sfx/compress.mjs), which is what the app fetches. Last, the
// library is profiled for the synthesized machinery (tools/sfx/profile.mjs → src/audio/profile.js).
// sfx/index.json lists what was written; the app reads it (src/audio/cues.js) and falls back to synthesis without it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compress } from './compress.mjs';
import { profile } from './profile.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2),
  opt = k => {
    const i = argv.indexOf('--' + k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
if (!opt('ref') && !process.env.NERV_REF) {
  console.error('Name the reference folder that holds videos/: --ref <folder>, or set NERV_REF.');
  process.exit(1);
}
const REF = path.resolve(opt('ref') || process.env.NERV_REF);
const ONLY = opt('only') ? new Set(opt('only').split(',')) : null;
const OUT = path.join(ROOT, 'sfx');
const SR = 44100;
const { videos, cues } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sfx/cues.json'), 'utf8'));

// ---- audio in: the whole soundtrack as interleaved stereo float
function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], {
    maxBuffer: 1 << 30,
  });
  if (r.status !== 0) throw new Error('ffmpeg failed on ' + file + ': ' + r.stderr);
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
}

// ---- where the sound changes: log-band spectra before and after each frame, compared over 80 ms
const N = 1024,
  HOP = 256,
  NB = 48;
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k],
          ui = im[i + k],
          xr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci,
          xi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + xr;
        im[i + k] = ui + xi;
        re[i + k + len / 2] = ur - xr;
        im[i + k + len / 2] = ui - xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}
function bands(st) {
  const n = Math.floor(st.length / 2),
    F = Math.floor((n - N) / HOP),
    L = new Array(F),
    win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)),
    edge = Array.from({ length: NB + 1 }, (_, b) => Math.round((60 * Math.pow(16000 / 60, b / NB) * N) / SR));
  for (let f = 0; f < F; f++) {
    const re = new Float64Array(N),
      im = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const j = (f * HOP + i) * 2;
      re[i] = ((st[j] + st[j + 1]) / 2) * win[i];
    }
    fft(re, im);
    const row = new Float32Array(NB);
    for (let b = 0; b < NB; b++) {
      let s = 1e-10;
      for (let k = edge[b]; k < Math.max(edge[b] + 1, edge[b + 1]); k++) s += re[k] * re[k] + im[k] * im[k];
      row[b] = Math.log10(s);
    }
    L[f] = row;
  }
  return L;
}
function changeAt(L, f, W) {
  if (f - W < 0 || f + W >= L.length) return 0;
  let d = 0;
  for (let b = 0; b < NB; b++) {
    let a = 0,
      c = 0;
    for (let k = 1; k <= W; k++) {
      a += L[f - k][b];
      c += L[f + k - 1][b];
    }
    d += Math.abs(c - a) / W;
  }
  return d / NB;
}
const toF = t => Math.round((t * SR) / HOP - N / HOP / 2),
  toT = f => ((f + N / HOP / 2) * HOP) / SR;
// the biggest change of texture (80 ms either side) within ±radius: used only to measure the video's audio lag
function change(L, t, radius) {
  const W = Math.round((0.08 * SR) / HOP),
    f0 = toF(t),
    r = Math.round((radius * SR) / HOP);
  let best = f0,
    bs = -1;
  for (let f = f0 - r; f <= f0 + r; f++) {
    const s = changeAt(L, f, W);
    if (s > bs) {
      bs = s;
      best = f;
    }
  }
  return toT(best);
}
// the hard edge: the biggest frame-to-frame jump within ±radius
function snap(L, t, radius) {
  const f0 = toF(t),
    r = Math.round((radius * SR) / HOP);
  let edge = f0,
    ej = -1;
  for (let f = f0 - r; f <= f0 + r; f++) {
    if (f < 1 || f >= L.length) continue;
    let j = 0;
    for (let b = 0; b < NB; b++) j += Math.abs(L[f][b] - L[f - 1][b]);
    if (j > ej) {
      ej = j;
      edge = f;
    }
  }
  return Math.max(0, toT(edge) - 0.003);
}

// ---- audio out
function wav(file, st) {
  const n = st.length,
    b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(st[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}

const TARGET_RMS = Math.pow(10, -18 / 20),
  MAX_GAIN = Math.pow(10, 12 / 20),
  QUIET = Math.pow(10, -45 / 20),
  PEAK = Math.pow(10, -1 / 20),
  FADE_IN = 0.003,
  FADE_OUT = 0.012;
const files = fs.existsSync(path.join(REF, 'videos')) ? fs.readdirSync(path.join(REF, 'videos')) : [];
fs.mkdirSync(OUT, { recursive: true });
const index = fs.existsSync(path.join(OUT, 'index.json'))
  ? JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'))
  : { cues: [] };
const keep = new Map(index.cues.map(c => [c.id, c]));
let wrote = 0;
console.log('cue        catalogue        cut at            len    gain');
for (const [v, yt] of Object.entries(videos)) {
  // a video named by a path inside videos/ (the new set: 'new set/1.mp4'), or by the YouTube id in its file name
  const file = /\.mp4$/i.test(yt)
    ? fs.existsSync(path.join(REF, 'videos', yt))
      ? yt
      : null
    : files.find(f => f.includes(yt) && f.endsWith('.mp4'));
  const todo = cues.filter(c => c.v === v && (!ONLY || ONLY.has(c.id)));
  if (!todo.length) continue;
  if (!file) {
    console.log(`${v}: no video with ${yt} in ${path.join(REF, 'videos')}; skipped`);
    continue;
  }
  const st = decode(path.join(REF, 'videos', file)),
    dur = st.length / 2 / SR,
    L = bands(st),
    inner = cues
      .filter(c => c.v === v)
      .flatMap(c => c.t)
      .filter(t => t > 0.001 && t < dur - 0.05),
    offs = inner.map(t => change(L, t, 0.15) - t).sort((x, y) => x - y),
    lag = offs[Math.floor(offs.length / 2)];
  console.log(`${v}: audio trails the picture by ${(lag * 1000).toFixed(0)} ms (median of ${offs.length} cuts)`);
  const cut = t => (t <= 0.001 || t >= dur - 0.05 ? Math.min(t, dur) : snap(L, t + lag, 0.045));
  for (const c of todo) {
    const a = cut(c.t[0]),
      b = cut(c.t[1]),
      i0 = Math.round(a * SR),
      i1 = Math.round(b * SR),
      n = i1 - i0,
      out = new Float32Array(n * 2);
    let ss = 0,
      pk = 1e-9;
    for (let i = 0; i < n * 2; i++) {
      const x = st[i0 * 2 + i] || 0;
      ss += x * x;
      pk = Math.max(pk, Math.abs(x));
    }
    const rms = Math.sqrt(ss / (n * 2)),
      g = Math.min(TARGET_RMS / (rms || 1e-12), PEAK / pk, MAX_GAIN);
    if (rms < QUIET) {
      console.log(`${c.id.padEnd(9)}  too quiet to use (${(20 * Math.log10(rms)).toFixed(0)} dBFS); skipped`);
      keep.delete(c.id);
      continue;
    }
    for (let i = 0; i < n; i++) {
      const e = Math.min(1, i / (FADE_IN * SR), (n - 1 - i) / (FADE_OUT * SR));
      out[i * 2] = st[(i0 + i) * 2] * g * e;
      out[i * 2 + 1] = st[(i0 + i) * 2 + 1] * g * e;
    }
    wav(path.join(OUT, c.id + '.wav'), out);
    wrote++;
    keep.set(c.id, {
      id: c.id,
      file: c.id + '.wav',
      dur: +(n / SR).toFixed(3),
      scenes: c.scenes,
      cat: c.cat,
    });
    console.log(
      `${c.id.padEnd(9)}  ${c.t[0].toFixed(2).padStart(6)}–${c.t[1].toFixed(2).padEnd(6)}  ${a
        .toFixed(3)
        .padStart(
          7
        )}–${b.toFixed(3).padEnd(7)}  ${(n / SR).toFixed(2)} s  ${(20 * Math.log10(g)).toFixed(1).padStart(5)} dB`
    );
  }
}
const order = new Map(cues.map((c, i) => [c.id, i]));
index.cues = [...keep.values()].filter(c => order.has(c.id)).sort((x, y) => order.get(x.id) - order.get(y.id));
index.made = new Date().toISOString();
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
console.log(`${wrote} cues written to ${OUT}; index lists ${index.cues.length}`);
compress();
profile();
