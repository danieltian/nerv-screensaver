// Measures the cut effects (sfx/*.wav) and writes src/audio/profile.js: per category, how its sound sits against
// the whole library, for the synthesized machinery to follow (src/audio/machinery.js).
//   node tools/sfx/profile.mjs        (tools/sfx/extract.mjs runs it after extracting)
// Per cue: the energy in eight octave bands (63 Hz – 8 kHz, as dB of the cue's total), its transients per second
// (spectral flux over those bands, peak-picked) and its crest factor (peak / RMS). Per category: the median of
// each, the bands given relative to the library's median, so a category's figures say how it differs from the rest.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  SFX = path.join(ROOT, 'sfx'),
  BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];

function wav(file) {
  const b = fs.readFileSync(file);
  let o = 12,
    sr = 44100,
    ch = 2,
    data = null;
  while (o + 8 <= b.length) {
    const id = b.toString('latin1', o, o + 4),
      n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      ch = b.readUInt16LE(o + 10);
      sr = b.readUInt32LE(o + 12);
    } else if (id === 'data') data = b.subarray(o + 8, o + 8 + n);
    o += 8 + n + (n & 1);
  }
  const m = new Float32Array(data.length / 2 / ch);
  for (let i = 0; i < m.length; i++) {
    let s = 0;
    for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2);
    m[i] = s / ch / 32768;
  }
  return { x: m, sr };
}
// an RBJ band-pass, one octave wide
function bp(f, sr) {
  const w = (2 * Math.PI * f) / sr,
    q = Math.SQRT2,
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al,
    b0 = al / a0,
    b2 = -al / a0,
    a1 = (-2 * Math.cos(w)) / a0,
    a2 = (1 - al) / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return x => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}
function measure({ x, sr }) {
  const H = Math.round(sr * 0.01), // 10 ms frames
    nf = Math.floor(x.length / H),
    E = BANDS.map(() => new Float64Array(nf));
  BANDS.forEach((f, k) => {
    const flt = bp(f, sr);
    for (let i = 0; i < nf * H; i++) {
      const y = flt(x[i]);
      E[k][Math.floor(i / H)] += y * y;
    }
  });
  const tot = BANDS.map((_, k) => E[k].reduce((a, b) => a + b, 0)),
    all = tot.reduce((a, b) => a + b, 0) || 1e-12,
    bands = tot.map(v => 10 * Math.log10(v / all + 1e-12));
  // spectral flux: rises in log band energy, summed
  const L = E.map(e => Array.from(e, v => Math.log(v + 1e-10))),
    flux = [];
  for (let i = 1; i < nf; i++) {
    let s = 0;
    for (let k = 0; k < BANDS.length; k++) s += Math.max(0, L[k][i] - L[k][i - 1]);
    flux.push(s);
  }
  const mu = flux.reduce((a, b) => a + b, 0) / (flux.length || 1),
    sd = Math.sqrt(flux.reduce((a, b) => a + (b - mu) ** 2, 0) / (flux.length || 1));
  let on = 0,
    last = -99;
  for (let i = 1; i < flux.length - 1; i++)
    if (flux[i] > mu + sd && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && i - last > 3) {
      on++;
      last = i;
    }
  let pk = 0,
    ss = 0;
  for (const v of x) {
    pk = Math.max(pk, Math.abs(v));
    ss += v * v;
  }
  return { bands, rate: on / (x.length / sr), crest: 20 * Math.log10(pk / Math.sqrt(ss / x.length + 1e-12)) };
}
const med = a => {
  const s = [...a].sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const r1 = v => Math.round(v * 10) / 10;

export function profile() {
  const ix = JSON.parse(fs.readFileSync(path.join(SFX, 'index.json'), 'utf8')),
    rows = ix.cues.map(c => ({ cat: c.cat, ...measure(wav(path.join(SFX, c.file))) })),
    lib = BANDS.map((_, k) => med(rows.map(r => r.bands[k]))),
    cats = {};
  for (const cat of [...new Set(rows.map(r => r.cat))].sort()) {
    const rs = rows.filter(r => r.cat === cat);
    cats[cat] = {
      n: rs.length,
      eq: BANDS.map((_, k) => r1(med(rs.map(r => r.bands[k])) - lib[k])),
      rate: r1(med(rs.map(r => r.rate))),
      crest: r1(med(rs.map(r => r.crest))),
    };
  }
  const out = `// Written by tools/sfx/profile.mjs from the effects cut from the sound-design videos (${rows.length} cues); don't edit.
// Per category: eq, the energy in each octave band (Hz in BANDS) in dB against the library's median; rate, the
// transients a second; crest, the peak-to-RMS ratio in dB; n, the cues measured. src/audio/machinery.js follows it.
export const BANDS = ${JSON.stringify(BANDS)};
export const PROFILE = ${JSON.stringify(cats, null, 1).replace(/\n\s+(-?[\d.]+),?(?=\n)/g, (m, v) => ' ' + v + (m.trim().endsWith(',') ? ',' : ''))};
`;
  fs.writeFileSync(path.join(ROOT, 'src/audio/profile.js'), out);
  for (const [cat, p] of Object.entries(cats))
    console.log(
      `${cat.padEnd(9)} n=${String(p.n).padStart(2)} rate ${String(p.rate).padStart(4)}/s crest ${p.crest} dB  eq ${p.eq.join(' ')}`
    );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) profile();
