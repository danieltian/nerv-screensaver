import { R } from '../core/util.js';

/* ---------- audio: the two soundtrack files locked together, plus modelled NERV sound effects ---------- */
// hush: set while a scene is drawn as a preview, so its sound events and music cues do nothing
export const AU = {
  on: false, // the audio is running: while the effects or the music (or both) are on
  fx: true, // SOUND: the effects
  mus: true, // MUSIC
  vol: 0.7,
  C: null,
  test: false,
  hush: false,
  tOv: null,
  user: {},
  smp: {},
  pw: {},
};
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export const ct = () => Math.max(0, (AU.tOv ?? AU.C.currentTime) + 0.008);
export const J = (v, p = 0.05) => v * (1 + (R() * 2 - 1) * p);
function makePan(C, p) {
  if (C.createStereoPanner) {
    const n = C.createStereoPanner();
    n.pan.value = p;
    return n;
  }
  const g = C.createGain();
  g.gain.value = 1;
  return g;
}
export function makeIR(C, dur, erTaps, decay, hfDamp, bright) {
  const sr = C.sampleRate,
    len = Math.max(1, Math.floor(sr * dur)),
    ir = C.createBuffer(2, len, sr);
  let sd0 = 0x9e3779b9;
  const rnd = () => {
    sd0 = (sd0 + 0x6d2b79f5) | 0;
    let t = Math.imul(sd0 ^ (sd0 >>> 15), 1 | sd0);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp1 = 0,
      lp2 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr,
        fade = Math.min(1, i / (sr * 0.012)),
        k = Math.min(0.95, hfDamp + t * bright),
        w = rnd();
      lp1 = lp1 * k + w * (1 - k);
      lp2 = lp2 * (k * 0.75) + lp1 * (1 - k * 0.75);
      d[i] = lp2 * Math.exp(-t * decay) * fade * 0.45;
    }
    erTaps.forEach(([ms, ampL, ampR, damp]) => {
      const idx = Math.floor(ms * 0.001 * sr),
        amp = c === 0 ? ampL : ampR;
      if (idx > 0 && idx < len - 4) {
        d[idx] += amp;
        d[idx + 1] += amp * damp;
        d[idx + 2] += amp * damp * 0.4;
      }
    });
  }
  return ir;
}
