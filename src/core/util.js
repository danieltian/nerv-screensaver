/* ---------- random + math ---------- */
let sd = (Date.now() * 2654435761) >>> 0;
export const R = () => {
  sd = (sd + 0x6d2b79f5) | 0;
  let t = Math.imul(sd ^ (sd >>> 15), 1 | sd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const rr = (a, b) => a + R() * (b - a),
  ri = (a, b) => Math.floor(rr(a, b + 1)),
  pick = a => a[Math.floor(R() * a.length)],
  chance = p => R() < p;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t,
  TAU = Math.PI * 2;
export const pad = (n, l = 2) => String(n).padStart(l, '0');
export const hash = n => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const sm = f => f * f * (3 - 2 * f);
export const n1 = x => {
  const i = Math.floor(x);
  return lerp(hash(i), hash(i + 1), sm(x - i)) * 2 - 1;
};
export const n2 = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = sm(x - i),
    fy = sm(y - j),
    h = (a, b) => hash(a * 57 + b * 131);
  return lerp(lerp(h(i, j), h(i + 1, j), fx), lerp(h(i, j + 1), h(i + 1, j + 1), fx), fy) * 2 - 1;
};
export const fbm = (x, y) => n2(x, y) * 0.6 + n2(x * 2.1 + 5, y * 2.1 + 3) * 0.3 + n2(x * 4.3 + 9, y * 4.3 + 1) * 0.1;
export const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export function wpick(items, wf) {
  let s = 0;
  const ws = items.map(i => {
    const w = Math.max(0, wf(i) || 0);
    s += w;
    return w;
  });
  if (s <= 0) return null;
  let r = R() * s;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0 && ws[i] > 0) return items[i];
  }
  return items[items.length - 1];
}
export function Walk(lo, hi, rate = 1) {
  let v = rr(lo, hi),
    g = rr(lo, hi);
  return {
    get v() {
      return v;
    },
    step(dt) {
      if (R() < dt * rate) g = rr(lo, hi);
      v += (g - v) * Math.min(1, dt * rate * 1.5) + (R() - 0.5) * (hi - lo) * 0.004 * (dt > 0);
      return v;
    },
  };
}
export const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
export const fw = n => String(n).replace(/\d/g, d => String.fromCharCode(0xff10 + +d));
const DJ = ['', '壱', '弐', '参', '四', '伍', '六', '七', '八', '九'];
export const toDaiji = n => '第' + (n >= 10 ? (n >= 20 ? DJ[Math.floor(n / 10)] : '') + '拾' : '') + DJ[n % 10] + '話';
export const mkOnce = () => {
  const S = new Set();
  return (k, c, f) => {
    if (c && !S.has(k)) {
      S.add(k);
      f();
    }
  };
};

/* --- timing on the anime's grid (measured in docs/VIDEO-ANALYSIS.md) ---
   The 1995 monitor inserts change on whole anime frames: 1/24 s ("ones") or 1/12 s ("twos").
   Two-cel flashing swaps the whole picture every anime frame, a 12 Hz cycle, not a slow blink.
   Parts composited on video (scrolls, pans, static, level jitter) move every field, 1/60 s. */
export const CEL_FPS = 24,
  FIELD_FPS = 60;
// hard two-state toggle: each state lasts 1/hz s. flip(t, 24) is the anime's two-cel flash (12 Hz cycle).
export const flip = (t, hz) => Math.floor(t * hz) % 2 === 0;
// quantise time to drawings held for 1/fps s, so motion steps like a cel instead of gliding
export const quant = (t, fps = 12) => Math.floor(t * fps) / fps;
// which of n stills is showing when they cycle every 1/fps s (e.g. four noise cels on ones: cycle(t, 24, 4))
export const cycle = (t, fps, n) => Math.floor(t * fps) % n;
// a one-shot on/off pattern in steps of 1/rate s, starting on: strobe(t, 60, [1, 2, 1, 2]) is two single-field
// flashes. Returns `after` once the pattern has played (or repeats it when loop is true).
export function strobe(t, rate, pattern, after = true, loop = false) {
  const total = pattern.reduce((a, b) => a + b, 0);
  let i = Math.floor(t * rate);
  if (i < 0) return false;
  if (i >= total) {
    if (!loop) return after;
    i %= total;
  }
  for (let k = 0; k < pattern.length; k++) {
    if (i < pattern[k]) return k % 2 === 0;
    i -= pattern[k];
  }
  return after;
}

// fixed seed for repeatable test captures (?seed=)
export function setSeed(n) {
  sd = n >>> 0;
}
// the generator's state, to replay the same draws (ui/version.js: a scene's other version rolls what this one did)
export const rngState = () => sd;
