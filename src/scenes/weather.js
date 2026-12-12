import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

const AF = 1 / 24,
  rnd = t => Math.round(t * 24) * AF, // onto the anime-frame grid
  NL = 64, // land raster
  NP = 40, // pressure grid
  NR = 52, // rain raster
  RAD = Math.PI / 180;

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. The offset is whole device
   pixels. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}
// an offscreen canvas the size of the drawing target, drawn into with X, W and H pointing at it
function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H);
  try {
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    fn();
  } finally {
    back();
  }
}
// a device-pixel copy of one part of the layer being drawn (r, in design units): the layer's pixels there, with fn
// drawn over them. put() lays it back exactly where it came from.
function region(r, fn) {
  const m = X.getTransform(),
    x0 = Math.floor(m.a * r[0] + m.e),
    y0 = Math.floor(m.d * r[1] + m.f),
    c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(m.a * (r[0] + r[2]) + m.e) - x0);
  c.height = Math.max(1, Math.ceil(m.d * (r[1] + r[3]) + m.f) - y0);
  const g = c.getContext('2d');
  g.drawImage(X.canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  const back = retarget(g, W, H);
  try {
    g.setTransform(m.a, 0, 0, m.d, m.e - x0, m.f - y0);
    fn();
  } finally {
    back();
  }
  return { c, x0, y0 };
}
function put(q) {
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(q.c, q.x0, q.y0);
  X.restore();
}
// contour segments [x0, y0, x1, y1] (in 0–1) of a field sampled on an (n+1)² grid, by marching squares
function contour(F, n, lev) {
  const S = [],
    N1 = n + 1,
    TB = [
      0,
      [[3, 2]],
      [[2, 1]],
      [[3, 1]],
      [[0, 1]],
      [
        [3, 0],
        [2, 1],
      ],
      [[0, 2]],
      [[3, 0]],
      [[3, 0]],
      [[0, 2]],
    ];
  TB.push(
    [
      [3, 2],
      [0, 1],
    ],
    [[0, 1]],
    [[3, 1]],
    [[2, 1]],
    [[3, 2]]
  );
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = F[j * N1 + i],
        b = F[j * N1 + i + 1],
        c = F[(j + 1) * N1 + i + 1],
        d = F[(j + 1) * N1 + i],
        k = (a > lev ? 8 : 0) | (b > lev ? 4 : 0) | (c > lev ? 2 : 0) | (d > lev ? 1 : 0);
      if (!k || k === 15) continue;
      const e = q =>
        q === 0
          ? [(i + (lev - a) / (b - a)) / n, j / n]
          : q === 1
            ? [(i + 1) / n, (j + (lev - b) / (c - b)) / n]
            : q === 2
              ? [(i + (lev - d) / (c - d)) / n, (j + 1) / n]
              : [i / n, (j + (lev - a) / (d - a)) / n];
      for (const [p, q] of TB[k]) S.push([...e(p), ...e(q)]);
    }
  return S;
}
// seven-segment digits with an optional decimal point (seven() itself has none); returns the width
const DW = (n, h) => n * h * 0.52 + Math.max(0, n - 1) * h * 0.14;
function segNum(s, x, y, h, on, off, al = 'right') {
  const [a, b] = s.split('.'),
    g = b ? h * 0.26 : 0,
    wa = DW(a.length, h),
    w = wa + (b ? g + DW(b.length, h) : 0),
    x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  seven(a, x0, y, h, on, off);
  if (b) {
    FR(x0 + wa + g * 0.28, y + h * 0.88, h * 0.12, h * 0.12, on);
    seven(b, x0 + wa + g, y, h, on, off);
  }
  return w;
}
const sgn = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? '' : v < 0 ? '-' : '+') + Math.abs(v).toFixed(d);
// a sign in the seven-segment style: the middle bar (and for + the upright), slanted like seven()'s digits
function segSign(ch, x, y, h, on) {
  const w = h * 0.52,
    t = w * 0.19,
    l = w - t * 1.28,
    bar = (cx, cy, v) => {
      const a = l / 2,
        b = t / 2;
      X.beginPath();
      if (v) {
        X.moveTo(cx, cy - a);
        X.lineTo(cx + b, cy - a + b);
        X.lineTo(cx + b, cy + a - b);
        X.lineTo(cx, cy + a);
        X.lineTo(cx - b, cy + a - b);
        X.lineTo(cx - b, cy - a + b);
      } else {
        X.moveTo(cx - a, cy);
        X.lineTo(cx - a + b, cy - b);
        X.lineTo(cx + a - b, cy - b);
        X.lineTo(cx + a, cy);
        X.lineTo(cx + a - b, cy + b);
        X.lineTo(cx - a + b, cy + b);
      }
      X.closePath();
      X.fill();
    };
  X.save();
  X.translate(x + h * 0.1, y);
  X.transform(1, 0, -0.1, 1, 0, 0);
  X.fillStyle = on;
  bar(w / 2, h / 2, false);
  if (ch === '+') bar(w / 2, h / 2, true);
  X.restore();
}
// the width of a signed reading in segNum's layout (the sign one digit wide)
const segW = (s, h) => {
  const sg = /^[+-]/.test(s) ? 1 : 0,
    [a, b] = s.slice(sg).split('.');
  return (sg ? h * 0.66 : 0) + DW(a.length, h) + (b ? h * 0.26 + DW(b.length, h) : 0);
};
// segNum with a leading sign, right-aligned at x
function segSigned(s, x, y, h, on, off) {
  const sg = /^[+-]/.test(s) ? s[0] : '',
    w = segNum(sg ? s.slice(1) : s, x, y, h, on, off);
  if (sg) segSign(sg, x - w - h * 0.66, y, h, on);
}

/* Atmospheric data (気象観測). Not in the reference videos: an original board in the 1995 monitors' vocabulary for
   the weather that a long-range shot has to allow for. A precipitation radar: an invented coast in a blocky land
   raster, rain echoes in four intensities drifting downwind one scan (half a second) at a time, isobars every 2 hPa
   with the low and high marked 低 / 高, range rings round the firing point, the dashed line of fire to the target
   and eight numbered weather stations, each reporting with a wind barb. The line-of-fire means (temperature,
   humidity, pressure, wind direction and speed, air density) as seven-segment readouts, and the ballistic
   correction: five terms (wind, air density, temperature, humidity, earth rotation) turned into azimuth and
   elevation offsets in mrad, drawn head to tail on an aim reticle.
   Layout J (hero readout, 2026-12-11 redesign): the aim correction is the picture, its total AZ and EL in giant
   segments inside a frame graded through the radar's rain colours (the wind's direction and speed while they are
   measured, and again through a gust); the radar sits smaller beside it, the readouts, table and reticle round
   both; the title is a plate in the hero's corner and the status a stamp box under it (see geo()).
   The arc: stations report, the readouts measure (digits rolling on twos, the hero's on fours) and lock one by one,
   the terms compute and lock (the hero's total stepping on, a white cel at each), the total, the corrected aim
   steps across the reticle in six drawings on twos, and the stamp ends on CORRECTION APPLIED / 補正値確定. In about
   45 % of showings (?v=gust|calm pins it) a station on the line of fire reports a gust after the wind term has
   locked: WIND SHIFT, the wind readouts jump, the hero cuts back to the wind, the wind term recalculates and the
   whole chain on the reticle moves.
   Cost: one board layer holds the frames and labels (drawn once a size); the radar, readouts, table rows, reticle,
   hero, clock and stamp are drawn into it again only when what they show changes, their words as cached pictures;
   the radar's land, grid, rings, coast and isobars are a device-pixel copy laid back under the rain at each scan. A
   frame is one copy of the board. */
EV('weather', { tv: 1.1, eoe: 0.9, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    gust = pin === 'gust' || (pin !== 'calm' && chance(0.45)),
    clk0 = ri(1, 50) * 60 + ri(0, 59),
    // the line of fire: firing point to target, kept in the middle band every layout shows
    fp = [rr(0.12, 0.24), rr(0.52, 0.64)],
    tg = [rr(0.76, 0.88), rr(0.36, 0.48)],
    lofD = Math.hypot(tg[0] - fp[0], tg[1] - fp[1]),
    brg = (Math.atan2(tg[0] - fp[0], -(tg[1] - fp[1])) / RAD + 360) % 360,
    rngKm = rr(9, 22),
    kmW = rngKm / lofD, // km per map unit
    // the weather on the line of fire
    tC = rr(12, 31),
    rh = ri(45, 94),
    pr = rr(996, 1018),
    wd0 = rr(0, 360), // wind from, degrees
    ws0 = rr(2.5, 8.5), // m/s
    wdG = (wd0 + rr(18, 35) * pick([-1, 1]) + 360) % 360,
    wsG = ws0 * rr(1.7, 2.1) + 2,
    es = 6.1078 * Math.pow(10, (7.5 * tC) / (tC + 237.3)),
    rho = (pr * 100 - 0.378 * (rh / 100) * es * 100) / (287.05 * (tC + 273.15));

  // ---- the map: land, pressure, rain ----
  const lo = [rr(0.5, 2), rr(0.5, 2)],
    cdir = rr(0, TAU),
    landF = (x, y) =>
      fbm(x * 2.3 + lo[0], y * 2.3 + lo[1]) * 0.9 + 1.2 * ((x - 0.5) * Math.cos(cdir) + (y - 0.5) * Math.sin(cdir));
  const lift = Math.max(0, 0.16 - landF(...fp)); // the firing point stands on land
  const LF = new Float32Array((NL + 1) ** 2);
  for (let j = 0; j <= NL; j++) for (let i = 0; i <= NL; i++) LF[j * (NL + 1) + i] = landF(i / NL, j / NL) + lift;
  const land = [];
  for (let j = 0; j < NL; j++)
    for (let i = 0; i < NL; i++) if (landF((i + 0.5) / NL, (j + 0.5) / NL) + lift > 0) land.push([i, j]);
  const coast = contour(LF, NL, 0);
  const low = [rr(0.05, 0.95), rr(0.05, 0.95)],
    high = [1 - low[0] + rr(-0.15, 0.15), 1 - low[1] + rr(-0.15, 0.15)],
    dL = rr(9, 16),
    dH = rr(5, 9),
    pg = [rr(-3, 3), rr(-3, 3)],
    pf0 = (x, y) =>
      -dL * Math.exp(-((x - low[0]) ** 2 + (y - low[1]) ** 2) / 0.09) +
      dH * Math.exp(-((x - high[0]) ** 2 + (y - high[1]) ** 2) / 0.12) +
      pg[0] * x +
      pg[1] * y;
  let lofMean = 0;
  for (let k = 0; k <= 10; k++)
    lofMean += pf0(fp[0] + ((tg[0] - fp[0]) * k) / 10, fp[1] + ((tg[1] - fp[1]) * k) / 10) / 11;
  const pf = (x, y) => pr + pf0(x, y) - lofMean,
    PF = new Float32Array((NP + 1) ** 2);
  let pMin = 1e9,
    pMax = -1e9;
  for (let j = 0; j <= NP; j++)
    for (let i = 0; i <= NP; i++) {
      const v = pf(i / NP, j / NP);
      PF[j * (NP + 1) + i] = v;
      pMin = Math.min(pMin, v);
      pMax = Math.max(pMax, v);
    }
  const isob = [];
  for (let lev = Math.ceil(pMin / 2) * 2; lev <= pMax; lev += 2) isob.push({ lev, seg: contour(PF, NP, lev) });
  // rain: noise echoes, heavier near the low, carried downwind a step each scan
  const ro = [rr(0, 50), rr(0, 50)],
    wv = [Math.sin((wd0 + 180) * RAD), -Math.cos((wd0 + 180) * RAD)],
    rainLv = (x, y, k) => {
      const v =
        fbm((x - wv[0] * k * 0.011) * 3.6 + ro[0], (y - wv[1] * k * 0.011) * 3.6 + ro[1]) +
        0.2 * Math.exp(-((x - low[0]) ** 2 + (y - low[1]) ** 2) / 0.06) -
        0.1;
      return v > 0.62 ? 4 : v > 0.53 ? 3 : v > 0.43 ? 2 : v > 0.31 ? 1 : 0;
    };
  let rainK = -1,
    rainC = [];
  function rain(k) {
    if (k !== rainK) {
      rainK = k;
      rainC = [];
      for (let j = 0; j < NR; j++)
        for (let i = 0; i < NR; i++) {
          const lv = rainLv((i + 0.5) / NR, (j + 0.5) / NR, k);
          if (lv) rainC.push([i, j, lv]);
        }
    }
    return rainC;
  }

  // ---- stations: three on the line of fire, five round about; they report one after another ----
  const ST = [],
    near = (x, y, d) =>
      ST.some(s => Math.hypot(s.x - x, s.y - y) < d) ||
      Math.hypot(fp[0] - x, fp[1] - y) < d ||
      Math.hypot(tg[0] - x, tg[1] - y) < d;
  for (const u of [0.27, 0.5, 0.73]) {
    const o = rr(-0.025, 0.025);
    ST.push({
      x: fp[0] + (tg[0] - fp[0]) * u + o * (tg[1] - fp[1]),
      y: fp[1] + (tg[1] - fp[1]) * u - o * (tg[0] - fp[0]),
      lof: true,
    });
  }
  for (let tries = 0; ST.length < 8 && tries < 400; tries++) {
    const x = rr(0.1, 0.9),
      y = rr(0.33, 0.67);
    if (!near(x, y, 0.1)) ST.push({ x, y, lof: false });
  }
  const nos = shuffle(ST.map((_, i) => i + 1));
  ST.forEach((s, i) => {
    s.no = nos[i];
    s.dir = (wd0 + rr(-18, 18) + 360) % 360;
    s.spd = ws0 * rr(0.75, 1.25);
  });
  const repOrd = shuffle(ST);
  repOrd.forEach((s, k) => (s.tr = rnd(0.35 + k * 0.2)));
  const gs = ST[1]; // the middle station on the line of fire reports the gust

  // ---- the timeline ----
  const CND = [
      ['気温', 'TEMPERATURE', 'DEG.C', v => v.toFixed(1), tC, 0.1],
      ['湿度', 'HUMIDITY', '%', v => String(Math.round(v)), rh, 1],
      ['気圧', 'PRESSURE', 'hPa', v => v.toFixed(1), pr, 0.1],
      ['風向', 'WIND DIR', 'DEG', v => pad(Math.round(v) % 360, 3), wd0, 1],
      ['風速', 'WIND SPEED', 'm/s', v => v.toFixed(1), ws0, 0.1],
      ['空気密度', 'AIR DENSITY', 'kg/m3', v => v.toFixed(3), rho, 0.001],
    ],
    tM0 = CND.map((_, k) => rnd(0.6 + k * 0.32)),
    tM1 = tM0.map(t => t + rnd(rr(0.7, 0.9)));
  // the terms: wind (cross and head), density, temperature, humidity, earth rotation; mrad
  const rk = rngKm / 10,
    lv = [Math.sin(brg * RAD), Math.cos(brg * RAD)], // the line of fire (east, north)
    windT = (wd, ws) => {
      const w = [Math.sin((wd + 180) * RAD) * ws, Math.cos((wd + 180) * RAD) * ws],
        cross = w[0] * lv[1] - w[1] * lv[0],
        head = -(w[0] * lv[0] + w[1] * lv[1]);
      return [-0.16 * rk * cross, 0.05 * rk * head];
    },
    TERMS = [
      ['風', 'WIND', windT(wd0, ws0)],
      ['空気密度', 'AIR DENSITY', [0, ((rho - 1.225) / 1.225) * 4 * rk]],
      ['気温', 'TEMPERATURE', [0, (15 - tC) * 0.02 * rk]],
      ['湿度', 'HUMIDITY', [0, (rh - 60) * 0.004 * rk]],
      ['地球自転', 'EARTH ROTATION', [-0.08 * rk, 0.05 * rk * Math.sin(brg * RAD)]],
    ],
    windG = windT(wdG, wsG);
  const tc0 = [],
    tc1 = [];
  let t = Math.max(...tM1) + 0.3,
    tG = 1e9,
    tGl = 1e9;
  const tC0 = t;
  TERMS.forEach((_, k) => {
    tc0[k] = rnd(t);
    tc1[k] = rnd(t + rr(0.6, 0.75));
    t = tc1[k] + 0.12;
    if (gust && k === 1) {
      tG = rnd(t + 0.2);
      tGl = rnd(tG + 1.3);
      t = tGl + 0.2;
    }
  });
  const tS0 = rnd(t),
    tS1 = rnd(tS0 + 0.5),
    tA0 = tS1 + 5 * AF,
    tA1 = tA0 + 12 * AF, // the aim steps across in six drawings on twos
    tFin = tA1 + 4 * AF;
  // a term's offsets at lt (the wind's change with the gust)
  const termV = (k, lt) => (k === 0 && lt >= tGl ? windG : TERMS[k][2]),
    chain = lt => {
      const P = [[0, 0]];
      TERMS.forEach((_, k) => {
        const v = termV(k, lt),
          p = P[P.length - 1];
        P.push([p[0] + v[0], p[1] + v[1]]);
      });
      return P;
    };
  // the reticle's scale: both chains (before and after a gust) fit
  const ext = Math.max(
    0.12,
    ...(gust ? [0, 1e9] : [0]).flatMap(q => chain(q).map(p => Math.max(Math.abs(p[0]), Math.abs(p[1]))))
  );

  // readouts at lt: state and the string shown
  // rolling digits: a new set on twos (the giant readout rolls on fours, hz 6)
  const roll = (s, lt, k, hz = 12) => {
    const q = Math.floor(lt * hz);
    return s.replace(/\d/g, (_, i) => String(Math.floor(hash(q * 13.1 + k * 3.7 + i * 1.9) * 10)));
  };
  function cond(k, lt, hz = 12) {
    const [, , , fmt, v0, u] = CND[k],
      wind = k === 3 || k === 4,
      v = wind && lt >= tG ? (k === 3 ? wdG : wsG) : v0;
    if (lt < tM0[k]) return { st: 'wait', s: fmt(v0).replace(/\d/g, '8') };
    if (lt < tM1[k]) return { st: 'meas', s: roll(fmt(v0), lt, k, hz) };
    if (wind && lt >= tG && lt < tG + 0.6) return { st: 'gust', s: roll(fmt(v), lt, k, hz) };
    // live readings: the last digit wanders a step now and then
    const sec = Math.floor(lt),
      h = hash(sec * 2.3 + k * 7.1),
      w = h < 0.25 ? -u : h > 0.75 ? u : 0;
    return { st: wind && lt >= tG && lt < tGl ? 'gust' : 'ok', s: fmt(v + w) };
  }
  function term(k, lt) {
    const v = termV(k, lt);
    if (lt < tc0[k]) return { st: 'wait', v };
    if (lt < tc1[k]) return { st: 'calc', v };
    if (k === 0 && lt >= tG && lt < tGl) return { st: 'recalc', v };
    return { st: 'ok', v };
  }
  function phase(lt) {
    if (lt >= tFin) return 'fin';
    if (lt >= tG && lt < tGl) return 'gust';
    if (lt >= tS1) return 'apply';
    if (lt >= tC0) return 'calc';
    return 'acq';
  }

  /* ---- layout (J, hero readout), in design units ----
     Landscape: the hero, the aim correction in giant segments inside a frame graded through the radar's rain
     colours, fills the top right (a third of the screen and more); the radar sits smaller at its left with the
     six line-of-fire readouts under it; the correction table and the reticle run under the hero. The title is a
     plate in the hero's top right corner and the status a stamp box under it, with the clock between them.
     Portrait: the hero across the top, the radar with the readouts in a column at its right, the correction under
     them. */
  function geo(dw, dh, port) {
    const M = 24,
      G = 16,
      BH = 30;
    let hero, map, cnd, cor;
    if (!port) {
      // the hero's digits are bound by its height: past 16:9 the extra width goes to the radar
      const lw = Math.round(clamp(dw * 0.34 + Math.max(0, dw - 1600) * 0.3, 400, 700)),
        rx = M + lw + G,
        rw = dw - M - rx,
        mh = Math.round(Math.min(dh * 0.6, lw + BH + 26)),
        hh = Math.round((dh - 2 * M - G) * 0.63);
      map = [M, M, lw, mh];
      cnd = [M, M + mh + G, lw, dh - 2 * M - mh - G];
      hero = [rx, M, rw, hh];
      cor = [rx, M + hh + G, rw, dh - 2 * M - hh - G];
    } else {
      const bw = dw - 2 * M,
        av = dh - 2 * M - 2 * G,
        hh = Math.round(clamp(av * 0.34, 380, 600)),
        ch = Math.round(clamp(av * 0.27, 290, 520)),
        mh = av - hh - ch,
        cw = Math.round(bw * 0.36),
        y1 = M + hh + G;
      hero = [M, M, bw, hh];
      map = [M, y1, bw - cw - G, mh];
      cnd = [M + bw - cw, y1, cw, mh];
      cor = [M, y1 + mh + G, bw, ch];
    }
    const LG = 26,
      mA = [map[0] + 2, map[1] + BH, map[2] - 4, map[3] - BH - LG],
      sc = Math.max(mA[2], mA[3]),
      g = { M, G, BH, hero, map, cnd, cor, mA, sc, LG, port, mcx: mA[0] + mA[2] / 2, mcy: mA[1] + mA[3] / 2 };
    // the hero's parts: the frame (F thick), the title plate, clock and stamp down its right, the caption and the
    // two giant rows at its left
    {
      const [hx, hy, hw, hh] = hero,
        F = 14,
        P = 16,
        ix = hx + F,
        iy = hy + F,
        iw = hw - 2 * F,
        ih = hh - 2 * F,
        rc = Math.round(clamp(iw * 0.36 + Math.max(0, iw - 964) * 0.3, 240, 440)),
        rx = ix + iw - P - rc,
        ph = Math.round(clamp(ih * 0.3, 96, 160)),
        ck = Math.round(clamp(ih * 0.11, 36, 56)),
        sy = iy + P + ph + 10 + ck + 10,
        lx = ix + P,
        lw = rx - 22 - lx,
        cap = Math.round(clamp(ih * 0.14, 46, 72)),
        ry = iy + P + cap + 10,
        rh = (iy + ih - P - ry) / 2,
        lc = Math.round(clamp(lw * 0.2, 78, 130)),
        dA = lw - lc - 14,
        // one digit height for both modes, from the widest reading either shows; any width to spare is split either
        // side of the digits (both rows keep one right edge, so the points line up)
        tw = ext >= 9.995 ? segW('+88.88', 1) : segW('+8.88', 1),
        dH = Math.min(rh * 0.78, dA / tw),
        dR = lx + lw - 4 - (dA - tw * dH) / 2;
      g.F = F;
      g.hq = {
        ix,
        iy,
        iw,
        ih,
        plate: [rx, iy + P, rc, ph],
        clock: [rx, iy + P + ph + 10, rc, ck],
        stamp: [rx, sy, rc, iy + ih - P - sy],
        left: [lx, iy + P, lw, ih - 2 * P],
        cap: [lx, iy + P, lw, cap],
        rows: [
          [lx, ry, lw, rh],
          [lx, ry + rh, lw, rh],
        ],
        lc,
        dH,
        dR,
      };
    }
    // what of the map shows, in map units
    g.vx = [0.5 - mA[2] / sc / 2, 0.5 + mA[2] / sc / 2];
    g.vy = [0.5 - mA[3] / sc / 2, 0.5 + mA[3] / sc / 2];
    // the readout cells: as many columns as keep them about three times as wide as tall
    const ci = [cnd[0] + 10, cnd[1] + BH + 8, cnd[2] - 20, cnd[3] - BH - 14];
    let cols = 3;
    for (const c of [1, 2, 3, 6]) {
      const asp = ci[2] / c / (ci[3] / (6 / c)),
        best = ci[2] / cols / (ci[3] / (6 / cols));
      if (Math.abs(Math.log(asp / 3)) < Math.abs(Math.log(best / 3))) cols = c;
    }
    const cw = ci[2] / cols,
      chh = ci[3] / (6 / cols);
    g.cells = CND.map((_, k) => [ci[0] + (k % cols) * cw + 3, ci[1] + Math.floor(k / cols) * chh + 3, cw - 6, chh - 6]);
    // the correction: the table, and the reticle square at its right
    const oi = [cor[0] + 12, cor[1] + BH + 8, cor[2] - 24, cor[3] - BH - 14],
      rs = Math.min(oi[3], oi[2] * 0.42);
    g.tbl = [oi[0], oi[1], oi[2] - rs - 16, oi[3]];
    g.ret = [oi[0] + oi[2] - rs, oi[1] + (oi[3] - rs) / 2, rs, rs];
    // isobar labels: on each line, the point furthest right inside the view
    g.isoLab = isob.map(({ lev, seg }) => {
      let best = null;
      for (const s of seg) {
        const x = (s[0] + s[2]) / 2,
          y = (s[1] + s[3]) / 2;
        if (x < g.vx[0] + 0.06 || x > g.vx[1] - 0.08 || y < g.vy[0] + 0.06 || y > g.vy[1] - 0.05) continue;
        const sc2 = x - Math.abs(y - 0.5) * 0.6;
        if (!best || sc2 > best[2]) best = [x, y, sc2];
      }
      return best && [best[0], best[1], String(lev)];
    });
    return g;
  }
  const mp = (g, x, y) => [g.mcx + (x - 0.5) * g.sc, g.mcy + (y - 0.5) * g.sc];
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    heroFrame(g);
    plate(g);
    bar(g.map, 'PRECIPITATION RADAR // ISOBARS // SURFACE WIND', '気象レーダー', g.BH);
    legend(g);
    bar(g.cnd, 'LINE OF FIRE MEAN // ATMOSPHERIC CONDITIONS', '大気状況', g.BH);
    g.cells.forEach((r, k) => condStatic(g, r, k));
    bar(g.cor, 'BALLISTIC CORRECTION // AIM OFFSET', '弾道補正', g.BH);
    tableStatic(g);
  }
  const RK = [null, ['c', 0.55], ['g', 0.6], ['b', 0.8], ['r', 0.9]];
  function legend(g) {
    const [mx, my, mw, mh] = g.map,
      ly = my + mh - 13,
      f = FC(12, 700),
      ms = 10;
    let x = mx + 12;
    for (let lv = 1; lv <= 4; lv++) {
      FR(x, ly - ms / 2, ms, ms, A(...RK[lv]));
      x += ms + 2;
    }
    T('RAIN 1-64mm/h', x + 4, ly + 1, f, A('a', 0.85), 'left', 'middle');
    x += 18 + MW('RAIN 1-64mm/h', f);
    const items = [
      ['ISOBAR 2hPa 等圧線', () => FR(x, ly - 1, 16, 2, A('w', 0.7)), 20],
      ['STATION 観測点', () => FR(x + 2, ly - 4, 8, 8, A('g')), 14],
      ['LINE OF FIRE 射線', () => FR(x, ly - 1, 16, 2, A('w')), 20],
    ];
    for (const [s, draw, w] of items) {
      const tw = MW(s, f);
      if (x + w + tw > mx + mw - 10) break;
      draw();
      T(s, x + w, ly + 1, f, A('a', 0.85), 'left', 'middle');
      x += w + tw + 16;
    }
  }

  /* ---------- the radar map (redrawn whole: each scan, each station report) ---------- */
  const inV = (g, x, y, m = 0.02) => x > g.vx[0] - m && x < g.vx[1] + m && y > g.vy[0] - m && y < g.vy[1] + m;
  // what of the map never changes: land, grid, range rings, coast, isobars (copied in whole at each redraw)
  function mapStatic(g) {
    const [ax, ay, aw, ah] = g.mA;
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    FR(ax, ay, aw, ah, '#000');
    // land: a flat dim raster
    const ls = g.sc / NL;
    X.fillStyle = A('a', CEL() ? 0.16 : 0.15);
    X.beginPath();
    for (const [i, j] of land) {
      if (!inV(g, i / NL, j / NL, 0.03)) continue;
      const [x, y] = mp(g, i / NL, j / NL);
      X.rect(x, y, ls + 0.3, ls + 0.3);
    }
    X.fill();
    // the grid, with letters and numbers for its squares
    X.strokeStyle = A('a', 0.2);
    X.lineWidth = 1;
    X.beginPath();
    for (let k = 1; k < 10; k++) {
      const [x] = mp(g, k / 10, 0),
        [, y] = mp(g, 0, k / 10);
      X.moveTo(x, ay);
      X.lineTo(x, ay + ah);
      X.moveTo(ax, y);
      X.lineTo(ax + aw, y);
    }
    X.stroke();
    const gf = FB(11, 800);
    for (let k = 0; k < 10; k++) {
      const [x] = mp(g, (k + 0.5) / 10, 0),
        [, y] = mp(g, 0, (k + 0.5) / 10);
      if (x > ax + 8 && x < ax + aw - 8) T('ABCDEFGHJK'[k], x, ay + 9, gf, A('a', 0.55), 'center', 'middle');
      if (y > ay + 16 && y < ay + ah - 8) T(String(k + 1), ax + 5, y, gf, A('a', 0.55), 'left', 'middle');
    }
    // range rings round the firing point, every 5 km
    const [fx, fy] = mp(g, ...fp);
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1.2;
    X.setLineDash([4, 5]);
    X.beginPath();
    const rf = FB(11, 800);
    for (let km = 5; km <= rngKm + 6; km += 5) {
      const r = (km / kmW) * g.sc;
      X.moveTo(fx + r, fy);
      X.arc(fx, fy, r, 0, TAU);
    }
    X.stroke();
    X.setLineDash([]);
    for (let km = 5; km <= rngKm + 6; km += 5) {
      const r = (km / kmW) * g.sc;
      if (fy - r > ay + 18) T(km + 'km', fx + 3, fy - r - 2, rf, A('a', 0.7), 'left', 'bottom');
    }
    // the coast
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 1.5;
    X.beginPath();
    for (const s of coast) {
      X.moveTo(...mp(g, s[0], s[1]));
      X.lineTo(...mp(g, s[2], s[3]));
    }
    X.stroke();
    // isobars and their values
    X.strokeStyle = A('w', 0.55);
    X.lineWidth = 1.3;
    X.beginPath();
    for (const { seg } of isob)
      for (const s of seg) {
        X.moveTo(...mp(g, s[0], s[1]));
        X.lineTo(...mp(g, s[2], s[3]));
      }
    X.stroke();
    const lf = FT(11);
    for (const q of g.isoLab) {
      if (!q) continue;
      const [x, y] = mp(g, q[0], q[1]),
        w = MW(q[2], lf) + 6;
      FR(x - w / 2, y - 7, w, 14, '#000');
      T(q[2], x, y + 0.5, lf, A('w', 0.85), 'center', 'middle');
    }
    X.restore();
  }
  function mapDraw(g, lt, scan) {
    const [ax, ay, aw, ah] = g.mA,
      [fx, fy] = mp(g, ...fp);
    put(g.mapBase);
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    // rain echoes over it, a cell gap between them
    const rs = g.sc / NR,
      rc = rain(scan);
    for (let lv = 1; lv <= 4; lv++) {
      X.fillStyle = A(...RK[lv]);
      X.beginPath();
      for (const [i, j, l] of rc) {
        if (l !== lv || !inV(g, i / NR, j / NR, 0.03)) continue;
        const [x, y] = mp(g, i / NR, j / NR);
        X.rect(x + 0.6, y + 0.6, rs - 1.2, rs - 1.2);
      }
      X.fill();
    }
    // the low and the high
    for (const [p, c, k] of [
      [low, '低', 'r'],
      [high, '高', 'c'],
    ]) {
      if (!inV(g, p[0], p[1], -0.03)) continue;
      const [x, y] = mp(g, ...p),
        s = g.sc * 0.045,
        v = String(Math.round(pf(...p)));
      FR(x - s * 0.65, y - s * 0.7, s * 1.3, s * 1.4, '#000');
      TS(c, x, y, FM(s), A(k), 0.8, 'center', 'middle');
      T(v, x, y + s * 0.95, FT(s * 0.42), A(k), 'center', 'middle');
    }
    // the line of fire, the firing point and the target
    const [tx, ty] = mp(g, ...tg);
    X.strokeStyle = A('w', 0.9);
    X.lineWidth = 2;
    X.setLineDash([9, 6]);
    X.beginPath();
    X.moveTo(fx, fy);
    X.lineTo(tx, ty);
    X.stroke();
    X.setLineDash([]);
    const mk = Math.max(6, g.sc * 0.014),
      mf = FB(Math.max(9, g.sc * 0.016), 900);
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(fx, fy - mk * 1.3);
    X.lineTo(fx + mk, fy);
    X.lineTo(fx, fy + mk * 1.3);
    X.lineTo(fx - mk, fy);
    X.closePath();
    X.fill();
    T('FIRING POINT 射撃地点', fx, fy + mk * 1.5 + 2, mf, A('w'), 'center', 'top');
    X.strokeStyle = A('r');
    X.lineWidth = 2.5;
    X.beginPath();
    X.moveTo(tx - mk, ty - mk);
    X.lineTo(tx + mk, ty + mk);
    X.moveTo(tx + mk, ty - mk);
    X.lineTo(tx - mk, ty + mk);
    X.moveTo(tx + mk * 1.7, ty);
    X.arc(tx, ty, mk * 1.7, 0, TAU);
    X.stroke();
    T('TARGET 目標', tx, ty - mk * 1.9 - 2, mf, A('r'), 'center', 'bottom');
    // the stations: dim until they report (one white cel), then green with their wind barb
    const sr = Math.max(4, g.sc * 0.01),
      sf = FB(Math.max(9, g.sc * 0.015), 900);
    for (const s of ST) {
      const [x, y] = mp(g, s.x, s.y),
        on = lt >= s.tr,
        white = (on && lt < s.tr + AF) || (s === gs && lt >= tG && lt < tG + AF),
        gst = s === gs && lt >= tG,
        dir = gst ? wdG : s.dir,
        spd = gst ? wsG * 1.08 : s.spd,
        k = gst && lt < tGl ? 'b' : 'g';
      if (on) barb(x, y, dir, spd, g.sc * 0.05, white ? A('w') : A(k === 'b' ? 'b' : 'w'), sr);
      X.beginPath();
      X.arc(x, y, sr, 0, TAU);
      if (white) {
        X.fillStyle = A('w');
        X.fill();
      } else if (on) {
        X.fillStyle = A(k);
        X.fill();
      } else {
        X.fillStyle = '#000';
        X.fill();
        X.strokeStyle = A('a', 0.6);
        X.lineWidth = 1.5;
        X.stroke();
      }
      T(pad(s.no), x - sr - 3, y + sr + 2, sf, on ? A(k) : A('a', 0.6), 'right', 'top');
      if (gst && lt < tGl) SR(x - sr * 2.4, y - sr * 2.4, sr * 4.8, sr * 4.8, A('b'), 2);
    }
    // the scan tag
    const st = `SCAN ${pad(scan + 1, 3)}`,
      tf = FB(12, 900),
      tw = MW(st, tf) + 14;
    FR(ax + aw - tw - 6, ay + 20, tw, 18, A('a'));
    T(st, ax + aw - 6 - tw / 2, ay + 29.5, tf, '#000', 'center', 'middle');
    X.restore();
  }
  // a wind barb: the shaft toward where the wind comes from, feathers at its end (pennant 50 kt, barb 10, half 5)
  function barb(x, y, dir, ms, L, col, r) {
    const ux = Math.sin(dir * RAD),
      uy = -Math.cos(dir * RAD),
      px = -uy,
      py = ux,
      ex = x + ux * (L + r),
      ey = y + uy * (L + r),
      st = L * 0.17,
      fl = L * 0.45;
    let kt = Math.round((ms * 1.944) / 5) * 5,
      d = 0;
    X.strokeStyle = col;
    X.fillStyle = col;
    X.lineWidth = 1.6;
    X.beginPath();
    X.moveTo(x + ux * r, y + uy * r);
    X.lineTo(ex, ey);
    X.stroke();
    while (kt >= 50) {
      const bx = ex - ux * d,
        by = ey - uy * d;
      X.beginPath();
      X.moveTo(bx, by);
      X.lineTo(bx + px * fl, by + py * fl);
      X.lineTo(bx - ux * st * 1.2, by - uy * st * 1.2);
      X.closePath();
      X.fill();
      kt -= 50;
      d += st * 1.5;
    }
    X.beginPath();
    while (kt >= 10) {
      const bx = ex - ux * d,
        by = ey - uy * d;
      X.moveTo(bx, by);
      X.lineTo(bx + px * fl + ux * fl * 0.35, by + py * fl + uy * fl * 0.35);
      kt -= 10;
      d += st;
    }
    if (kt >= 5) {
      if (!d) d = st;
      const bx = ex - ux * d,
        by = ey - uy * d;
      X.moveTo(bx, by);
      X.lineTo(bx + (px * fl + ux * fl * 0.35) * 0.5, by + (py * fl + uy * fl * 0.35) * 0.5);
    }
    X.stroke();
  }

  /* ---------- the readouts ---------- */
  function cellGeo(r) {
    const [x, y, w, h] = r,
      lw = w * 0.38,
      vw = w - lw - 14,
      nh = Math.min(h * 0.5, vw / (DW(5, 1) + 0.4));
    return { x, y, w, h, lw, vw, nh, vx: x + w - 10, vy: y + h * 0.15 };
  }
  function condStatic(g, r, k) {
    const [x, y, w, h] = r,
      [jp, en, unit] = CND[k],
      q = cellGeo(r);
    SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.45), 1.5);
    FR(x, y, 5, h, A('a'));
    TS(jp, x + 14, y + h * 0.34, fM(jp, q.lw - 18, h * 0.3), A('a'), 0.4, 'left', 'middle');
    T(en, x + 14, y + h * 0.66, fB(en, q.lw - 18, h * 0.17, 900, 0.9), A('a', 0.9), 'left', 'middle', 0.9);
    T(unit, q.vx, y + h * 0.9, FB(Math.min(14, h * 0.15), 800), A('a', 0.85), 'right', 'alphabetic');
  }
  const CK = { wait: 'a', meas: 'a', ok: 'w', gust: 'b' },
    CW = { wait: 'WAIT', meas: 'MEAS', ok: 'OK', gust: 'GUST' };
  function condDraw(g, k, c, lt) {
    const q = g.cq[k],
      off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07);
    FR(q.x + q.lw, q.y + 3, q.w - q.lw - 4, q.h * 0.72, '#000');
    FR(q.x + q.lw, q.y + q.h * 0.74, q.w * 0.3, q.h * 0.24, '#000');
    const on = c.st === 'wait' ? A('a', 0.14) : c.st === 'gust' ? A('b') : c.st === 'meas' ? A('a') : A('w');
    segNum(c.s, q.vx, q.vy, q.nh, on, off);
    if (c.st === 'wait') return;
    // the status word, at the readout's lower left (a small part: it may blink on twos)
    const sf = FB(Math.min(14, q.h * 0.15), 900),
      sx = q.x + q.lw,
      sy = q.y + q.h * 0.9,
      word = CW[c.st],
      col = A(c.st === 'ok' ? 'g' : CK[c.st]);
    if (c.st === 'gust' && flip(lt, 6)) {
      const tw = MW(word, sf) + 8;
      FR(sx, sy - q.h * 0.15, tw, q.h * 0.19, col);
      T(word, sx + 4, sy - q.h * 0.055, sf, '#000', 'left', 'middle');
    } else T(word, sx + 4, sy, sf, col, 'left', 'alphabetic');
  }

  /* ---------- the correction table ---------- */
  function tblGeo(g) {
    const [x, y, w, h] = g.tbl,
      rh = h / 7,
      c1 = x + w * 0.62,
      c2 = x + w * 0.83,
      c3 = x + w;
    return {
      x,
      y,
      w,
      h,
      rh,
      c1,
      c2,
      c3,
      vf: fB('+0.00', w * 0.17, rh * 0.62, 900, 0.9),
      sf: fB('RECALC', w * 0.15, rh * 0.42, 900, 0.85),
    };
  }
  function tableStatic(g) {
    const q = tblGeo(g),
      { x, y, w, rh } = q,
      hf = FB(Math.min(rh * 0.4, 15), 900);
    T('TERM 補正項', x, y + rh * 0.55, hf, A('a'), 'left', 'middle');
    T('AZ mrad', q.c1, y + rh * 0.55, hf, A('a'), 'right', 'middle');
    T('EL mrad', q.c2, y + rh * 0.55, hf, A('a'), 'right', 'middle');
    FR(x, y + rh - 2, w, 2, A('a', 0.7));
    TERMS.forEach(([jp, en], k) => {
      const ry = y + rh * (k + 1),
        ts = rh * 0.68;
      FR(x, ry + (rh - ts) / 2, ts, ts, A('a'));
      T(String(k + 1), x + ts / 2, ry + rh / 2 + 1, FB(ts * 0.7, 900), '#000', 'center', 'middle');
      const lx = x + ts + 8,
        lw = q.c1 - w * 0.17 - lx - 6,
        jf = fM(jp, lw * 0.42, rh * 0.5),
        jw = MW(jp, jf);
      TS(jp, lx, ry + rh * 0.55, jf, A('a'), 0.3, 'left', 'middle');
      T(
        en,
        lx + jw + 8,
        ry + rh * 0.56,
        fB(en, lw - jw - 8, rh * 0.36, 900, 0.88),
        A('a', 0.9),
        'left',
        'middle',
        0.88
      );
      X.fillStyle = A('a', 0.25);
      X.fillRect(x, ry + rh - 1, w, 1);
    });
    const ry = y + rh * 6;
    FR(x, ry, w, 2, A('a', 0.7));
    T('TOTAL', x, ry + rh * 0.55, FB(Math.min(rh * 0.5, 20), 900), A('a'), 'left', 'middle');
    TS(
      '合計',
      x + MW('TOTAL', FB(Math.min(rh * 0.5, 20), 900)) + 8,
      ry + rh * 0.56,
      FM(Math.min(rh * 0.42, 17)),
      A('a'),
      0.3,
      'left',
      'middle'
    );
  }
  const TK = { wait: 'a', calc: 'a', recalc: 'b', ok: 'g' },
    TW = { wait: 'WAIT', calc: 'CALC', recalc: 'RECALC', ok: 'OK' };
  function rowDraw(g, k, st, v, lt, total) {
    const q = g.tq,
      ry = q.y + q.rh * (k + 1),
      x0 = q.c1 - q.w * 0.17;
    FR(x0, ry + 3, q.c3 - x0, q.rh - 5, '#000');
    const rolling = st === 'calc' || st === 'recalc',
      col = st === 'wait' ? A('a', 0.3) : rolling ? A(st === 'recalc' ? 'b' : 'a') : total ? A('g') : A('w'),
      s = st === 'wait' ? ['-.--', '-.--'] : v.map((n, i) => (rolling ? roll(sgn(n), lt, k * 2 + i + 20) : sgn(n)));
    T(s[0], q.c1, ry + q.rh * 0.56, q.vf, col, 'right', 'middle', 0.9);
    T(s[1], q.c2, ry + q.rh * 0.56, q.vf, col, 'right', 'middle', 0.9);
    if (st === 'wait') return;
    const word = TW[st],
      kk = TK[st],
      solid = st === 'ok' ? total : flip(lt, 12);
    if (solid) {
      const tw = MW(word, q.sf) * 0.85 + 10;
      FR(q.c3 - tw, ry + q.rh * 0.22, tw, q.rh * 0.6, A(kk));
      T(word, q.c3 - 5, ry + q.rh * 0.53, q.sf, '#000', 'right', 'middle', 0.85);
    } else T(word, q.c3 - 5, ry + q.rh * 0.53, q.sf, A(kk), 'right', 'middle', 0.85);
  }

  /* ---------- the reticle: the corrections head to tail, the aim stepping across ---------- */
  function retDraw(g, lt, n, ap, fin) {
    const [x, y, s] = g.ret,
      cx = x + s / 2,
      cy = y + s / 2,
      R = s * 0.44,
      msc = (R * 0.82) / ext,
      P = chain(lt).map(p => [cx + p[0] * msc, cy - p[1] * msc]),
      step = [0.25, 0.5, 1, 2, 4].find(v => R / (v * msc) <= 5) || 4;
    FR(x, y, s, s, '#000');
    SR(x + 1, y + 1, s - 2, s - 2, A('a', 0.7), 2);
    // rings every `step` mrad, the cross with its ticks
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    X.setLineDash([3, 4]);
    X.beginPath();
    for (let m = step; m * msc <= R * 1.05; m += step) {
      X.moveTo(cx + m * msc, cy);
      X.arc(cx, cy, m * msc, 0, TAU);
    }
    X.stroke();
    X.setLineDash([]);
    X.strokeStyle = A('a', 0.75);
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(x + 8, cy);
    X.lineTo(x + s - 8, cy);
    X.moveTo(cx, y + 8);
    X.lineTo(cx, y + s - 8);
    for (let m = -Math.floor(R / (step * msc)); m * step * msc <= R; m++) {
      if (!m) continue;
      const d = m * step * msc;
      X.moveTo(cx + d, cy - 5);
      X.lineTo(cx + d, cy + 5);
      X.moveTo(cx - 5, cy + d);
      X.lineTo(cx + 5, cy + d);
    }
    X.stroke();
    const lf = FB(Math.max(10, s * 0.045), 900);
    T('AZ', x + s - 10, cy - 8, lf, A('a'), 'right', 'bottom');
    T('EL', cx + 8, y + 10, lf, A('a'), 'left', 'top');
    T(`${step} mrad`, x + 10, y + s - 10, FB(Math.max(9, s * 0.038), 800), A('a', 0.75), 'left', 'bottom');
    T('照準 AIM', x + 10, y + 10, lf, A('a'), 'left', 'top');
    // the chain: each locked term an arrow from the last, numbered (dim while the wind is being recalculated)
    const recalc = lt >= tG && lt < tGl,
      af = FB(Math.max(9, s * 0.04), 900);
    for (let k = 0; k < n; k++) {
      const [x0, y0] = P[k],
        [x1, y1] = P[k + 1],
        fresh = lt >= tc1[k] && lt < tc1[k] + AF,
        col = fresh ? A('w') : recalc ? A('a', 0.35) : A('b');
      X.strokeStyle = col;
      X.fillStyle = col;
      X.lineWidth = 2.5;
      X.beginPath();
      X.moveTo(x0, y0);
      X.lineTo(x1, y1);
      X.stroke();
      const L = Math.hypot(x1 - x0, y1 - y0);
      if (L > 6) {
        const ux = (x1 - x0) / L,
          uy = (y1 - y0) / L,
          hs = Math.min(9, L * 0.45);
        X.beginPath();
        X.moveTo(x1, y1);
        X.lineTo(x1 - ux * hs - uy * hs * 0.55, y1 - uy * hs + ux * hs * 0.55);
        X.lineTo(x1 - ux * hs + uy * hs * 0.55, y1 - uy * hs - ux * hs * 0.55);
        X.closePath();
        X.fill();
      }
      if (L > 16) T(String(k + 1), (x0 + x1) / 2 + 6, (y0 + y1) / 2 - 6, af, col, 'left', 'bottom');
    }
    // the corrected point, once the total is in; the aim cross stepping to it
    if (lt >= tS1) {
      const [px, py] = P[P.length - 1],
        d = 7;
      X.strokeStyle = A('w');
      X.lineWidth = 2;
      X.beginPath();
      X.moveTo(px, py - d);
      X.lineTo(px + d, py);
      X.lineTo(px, py + d);
      X.lineTo(px - d, py);
      X.closePath();
      X.stroke();
      const u = ap / 6,
        ax = cx + (px - cx) * u,
        ay = cy + (py - cy) * u,
        c = A(fin ? 'g' : 'w'),
        r = s * 0.05;
      X.strokeStyle = c;
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(ax - r * 1.6, ay);
      X.lineTo(ax - r * 0.5, ay);
      X.moveTo(ax + r * 0.5, ay);
      X.lineTo(ax + r * 1.6, ay);
      X.moveTo(ax, ay - r * 1.6);
      X.lineTo(ax, ay - r * 0.5);
      X.moveTo(ax, ay + r * 0.5);
      X.lineTo(ax, ay + r * 1.6);
      X.moveTo(ax + r, ay);
      X.arc(ax, ay, r, 0, TAU);
      X.stroke();
      if (fin) {
        const ff = FB(Math.max(10, s * 0.05), 900),
          w = MW('APPLIED', ff) + 12,
          lx = clamp(ax - w / 2, x + 6, x + s - w - 6),
          ly = ay + r * 1.9 + 4 + s * 0.07 > y + s - 6 ? ay - r * 1.9 - 4 - s * 0.07 : ay + r * 1.9 + 4;
        FR(lx, ly, w, s * 0.07, A('g'));
        T('APPLIED', lx + w / 2, ly + s * 0.037, ff, '#000', 'center', 'middle');
      }
    }
  }

  /* ---------- the hero: its frame, the title plate, the giant readout, the clock ---------- */
  // the frame: one gradient through the radar's rain colours, light rain at the lower left to heavy at the upper right
  function heroFrame(g) {
    const [x, y, w, h] = g.hero,
      F = g.F,
      gr = X.createLinearGradient(x, y + h, x + w, y);
    gr.addColorStop(0, A('c', 0.8));
    gr.addColorStop(0.36, A('g', 0.72));
    gr.addColorStop(0.68, A('b', 0.8));
    gr.addColorStop(1, A('r', 0.8));
    X.fillStyle = gr;
    X.beginPath();
    X.rect(x, y, w, h);
    X.rect(x + F, y + F, w - 2 * F, h - 2 * F);
    X.fill('evenodd');
    SR(x + F + 3, y + F + 3, w - 2 * F - 6, h - 2 * F - 6, A('a', 0.5), 1.5);
  }
  // the title plate in the hero's top right: 気象観測 over ATMOSPHERIC DATA, a hatched square at its end
  function plate(g) {
    const [x, y, w, h] = g.hq.plate,
      hs = Math.round(Math.min(h * 0.5, w * 0.2)),
      j = '気象観測',
      e = 'ATMOSPHERIC DATA';
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a'), 3);
    stripes(x + w - hs - 12, y + 12, hs, hs, A('r', 0.85), hs * 0.12);
    SR(x + w - hs - 12, y + 12, hs, hs, A('r', 0.85), 1.5);
    TI(j, x + 16, y + h * 0.36, fM(j, w - hs - 48, h * 0.46), A('a'), 'left', 'middle', 1, 1.5);
    TI(e, x + 16, y + h * 0.8, fB(e, w - 32, h * 0.2, 900, 0.86), A('a'), 'left', 'middle', 0.86);
  }
  // the clock between the plate and the stamp
  function clockDraw(g, sec) {
    const [x, y, w, h] = g.hq.clock,
      clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
      dh = Math.min(h * 0.7, (w - 64) / 4.75);
    FR(x, y, w, h, '#000');
    FR(x, y + h - 2, w, 2, A('a', 0.5));
    TI('T+', x + 4, y + h / 2, FB(dh * 0.62, 900), A('a'), 'left', 'middle');
    seven(clk, x + w - 4, y + (h - dh) / 2 - 1, dh, A('w'), 'rgba(0,0,0,0)', 'right');
  }
  const HL = {
      wind: [
        ['DIR', '風向', 'DEG'],
        ['SPD', '風速', 'm/s'],
      ],
      cor: [
        ['AZ', '方位', 'mrad'],
        ['EL', '仰角', 'mrad'],
      ],
    },
    HCAP = {
      wind: ['風向風速', 'SURFACE WIND // LINE OF FIRE MEAN'],
      cor: ['総合補正量', 'TOTAL AIM CORRECTION'],
    },
    HC = { d: ['a', 0.14], a: ['a', 1], w: ['w', 1], b: ['b', 1], g: ['g', 1] },
    SUB = `METEOROLOGICAL SURVEY // LONG-RANGE FIRE CONTROL // LINE OF FIRE ${pad(Math.round(brg), 3)} DEG ${rngKm.toFixed(2)} km`;
  // what the hero shows at lt: the wind while it is measured (and again through a gust), then the correction as its
  // terms lock (a white cel at each), white once the total is in, green when applied. Its digits roll on fours.
  function heroState(lt, n) {
    const ph = phase(lt);
    if (ph === 'acq' || ph === 'gust') {
      const r = [cond(3, lt, 6), cond(4, lt, 6)];
      return {
        mode: 'wind',
        k: ph === 'gust' ? 'b' : 'a',
        s: r.map(c => c.s),
        c: r.map(c => (c.st === 'wait' ? 'd' : c.st === 'gust' ? 'b' : c.st === 'meas' ? 'a' : 'w')),
      };
    }
    const fresh = TERMS.some((_, k) => lt >= tc1[k] && lt < tc1[k] + AF),
      c = !n ? 'd' : ph === 'fin' ? 'g' : lt >= tS1 || fresh ? 'w' : 'a';
    return {
      mode: 'cor',
      k: ph === 'fin' ? 'g' : 'a',
      s: n ? chain(lt)[n].map(v => sgn(v)) : ['8.88', '8.88'],
      c: [c, c],
    };
  }
  function heroDraw(g, hv) {
    const q = g.hq,
      [lx, ly, lw, lh] = q.left,
      k = hv.k,
      [cj, ce] = HCAP[hv.mode],
      [, cy, , ch] = q.cap,
      off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.06);
    FR(lx - 4, ly - 4, lw + 8, lh + 8, '#000');
    // the caption: a solid tab with the Japanese, the English after it, the survey line under them
    const th = Math.round(ch * 0.56),
      jf = fM(cj, lw * 0.4, th * 0.74),
      tw = MW(cj, jf) + 20;
    FR(lx, cy, tw, th, A(k));
    TI(cj, lx + 10, cy + th * 0.54, jf, '#000', 'left', 'middle', 1, 0.6);
    TI(ce, lx + tw + 12, cy + th * 0.55, fB(ce, lw - tw - 12, th * 0.62, 900, 0.88), A(k), 'left', 'middle', 0.88);
    TI(SUB, lx, cy + ch - 2, fC(SUB, lw, ch * 0.24), A('a', 0.8), 'left', 'alphabetic');
    FR(lx, cy + ch + 4, lw, 2, A(k, 0.6));
    // the two rows: the label stacked at the left (letters, kanji, unit), the reading right-aligned
    q.rows.forEach((r, i) => {
      const [x, y, w, h] = r,
        [en, jp, un] = HL[hv.mode][i],
        dh = q.dH,
        dy = y + (h - dh) / 2,
        [ck, ca] = HC[hv.c[i]],
        lc = q.lc;
      TI(en, x, dy, fB(en, lc - 6, dh * 0.42, 900, 0.9), A(k), 'left', 'top', 0.9);
      TI(jp, x, dy + dh * 0.5, fM(jp, lc - 6, dh * 0.24), A(k), 'left', 'top', 1, 0.5);
      TI(un, x, dy + dh, FB(Math.min(18, dh * 0.15), 800), A(k, 0.85), 'left', 'bottom');
      segSigned(hv.s[i], q.dR, dy, dh, A(ck, ca), off);
      if (!i) FR(x + lc, y + h - 1, w - lc, 1.5, A('a', 0.3));
    });
  }

  /* ---------- the status stamp ---------- */
  // a heavy double-ruled box under the clock: the state's tag by its lamp, the state in Japanese and English, the
  // chevrons marching under them; an alert swaps colour ↔ black at 2.5 a second (the gust for its first second, the
  // ending for 1.2 s before it holds solid)
  const STP = {
    acq: ['観測中', '気象観測中', ['ACQUIRING', 'ATMOSPHERIC DATA']],
    calc: ['計算中', '補正値計算中', ['COMPUTING BALLISTIC', 'CORRECTION']],
    gust: ['突風警報', '突風', [`WIND SHIFT // STATION ${pad(gs.no)}`, 'RECALCULATING']],
    apply: ['補正入力', '補正値入力', ['APPLYING CORRECTION', 'TO AIM']],
    fin: ['確定', '補正値確定', ['CORRECTION', 'APPLIED']],
  };
  function bandState(lt) {
    const ph = phase(lt);
    if (ph === 'fin') return { ph, k: 'g', inv: lt - tFin > 1.2 || flip(lt - tFin, 5) };
    if (ph === 'gust') return { ph, k: 'b', inv: lt - tG < 1 && flip(lt - tG, 5) };
    return { ph, k: 'a', inv: false };
  }
  function stampGeo(g) {
    const [x, y, w, h] = g.hq.stamp,
      p = 18,
      th = Math.round(clamp(h * 0.16, 20, 34)),
      ty = y + 16,
      by = ty + th + 10,
      bh = y + h - 16 - by;
    return { x, y, w, h, p, th, ty, by, bh, chH: Math.round(bh * 0.15), iw: w - 2 * p };
  }
  function stampDraw(g, b, lamp) {
    const { x, y, w, h, p, th, ty, by, bh, iw } = g.sq,
      k = b.k,
      c = b.inv ? '#000' : A(k),
      tc = b.inv ? A(k) : '#000',
      [tag, jp, en] = STP[b.ph],
      fin = b.ph === 'fin',
      chev = !fin && b.ph !== 'gust';
    FR(x - 3, y - 3, w + 6, h + 6, b.inv ? A(k) : '#000');
    SR(x + 2, y + 2, w - 4, h - 4, A(k), 4);
    SR(x + 10, y + 10, w - 20, h - 20, c, 1.5);
    // the tab row: STATUS 観測状況 solid, then the lamp and the state's tag
    const sf = fB('STATUS', iw * 0.26, th * 0.62),
      sw = MW('STATUS', sf),
      jf = fM('観測状況', iw * 0.24, th * 0.62),
      tabW = sw + MW('観測状況', jf) + 30,
      ls = Math.round(th * 0.56),
      lx = x + p + tabW + 12;
    FR(x + p, ty, tabW, th, c);
    TI('STATUS', x + p + 8, ty + th * 0.55, sf, tc, 'left', 'middle');
    TI('観測状況', x + p + 16 + sw, ty + th * 0.54, jf, tc, 'left', 'middle', 1, 0.4);
    if (lamp) FR(lx, ty + (th - ls) / 2, ls, ls, c);
    else SR(lx + 1, ty + (th - ls) / 2 + 1, ls - 2, ls - 2, c, 1.5);
    TI(tag, lx + ls + 10, ty + th * 0.54, fM(tag, x + w - p - lx - ls - 10, th * 0.72), c, 'left', 'middle', 1, 0.5);
    // the Japanese, then the English in two lines
    const jh = bh * (fin ? 0.5 : chev ? 0.4 : 0.46),
      eh = bh * (fin ? 0.22 : chev ? 0.19 : 0.23),
      ef = Math.min(...en.map(e => fit(e, z => FB(z, 900), iw, eh * 0.82, 0.86)));
    TI(jp, x + p, by + jh / 2, fM(jp, iw, jh * 0.86), c, 'left', 'middle', 1, 1);
    en.forEach((e, i) => TI(e, x + p, by + jh + eh * (i + 0.5), FB(ef, 900), c, 'left', 'middle', 0.86));
  }
  // the chevrons along the stamp's foot, marching on twos (redrawn on their own)
  function stampChev(g, b, ph) {
    const { x, p, iw, by, bh, chH } = g.sq,
      cy = by + bh - chH;
    FR(x + p - 2, cy - 2, iw + 4, chH + 4, '#000');
    chevrons(x + p, cy, iw, chH, A(b.k, 0.85), ph * 6, 1);
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tFin + 2.5,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const s of ST) once('r' + s.no, lt >= s.tr, () => chatS('blip', 1500 + s.no * 140));
      CND.forEach((_, k) => once('m' + k, lt >= tM1[k], () => chatS('tick')));
      once('calc', lt >= tC0, () => sfx('chatter'));
      TERMS.forEach((_, k) => once('t' + k, lt >= tc1[k], () => chatS('relay')));
      if (gust) {
        once('gust', lt >= tG, () => (sfx('radio'), sfx('ng')));
        once('regl', lt >= tGl, () => chatS('relay'));
      }
      once('sum', lt >= tS1, () => sfx('stamp'));
      once('aim', lt >= tA0, () => sfx('lock'));
      once('fin', lt >= tFin, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port));
            drawStatic(g, dw, dh);
            g.mapBase = region(g.mA, () => mapStatic(g));
            g.cq = g.cells.map(cellGeo);
            g.tq = tblGeo(g);
            g.sq = stampGeo(g);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            scan = Math.floor(lt * 2),
            rep = ST.map(s => (lt < s.tr ? 0 : lt < s.tr + AF ? 1 : 2)).join(''),
            gk = lt < tG ? 0 : lt < tG + AF ? 1 : lt < tGl ? 2 : 3;
          dirty('map', `${scan}|${rep}|${gk}`, () => mapDraw(g, lt, scan));
          CND.forEach((_, k) => {
            const cs = cond(k, lt);
            dirty('c' + k, `${cs.st}|${cs.s}|${cs.st === 'gust' ? flip(lt, 6) : ''}`, () => condDraw(g, k, cs, lt));
          });
          let n = 0;
          TERMS.forEach((_, k) => {
            const ts = term(k, lt),
              rolling = ts.st === 'calc' || ts.st === 'recalc';
            if (ts.st !== 'wait' && ts.st !== 'calc') n = k + 1;
            dirty('t' + k, `${ts.st}|${rolling ? Math.floor(lt * 12) : ts.v.join()}`, () =>
              rowDraw(g, k, ts.st, ts.v, lt, false)
            );
          });
          const tot = chain(lt).at(-1),
            ts = lt < tS0 ? 'wait' : lt < tS1 ? 'calc' : 'ok';
          dirty('tot', `${ts}|${ts === 'calc' ? Math.floor(lt * 12) : ''}|${tot.join()}`, () =>
            rowDraw(g, 5, ts, tot, lt, true)
          );
          const ap = lt < tA0 ? 0 : Math.min(6, Math.floor((lt - tA0) * 12) + 1),
            fin = lt >= tFin,
            fresh = TERMS.some((_, k) => lt >= tc1[k] && lt < tc1[k] + AF);
          dirty('ret', `${n}|${gk}|${lt >= tS1}|${ap}|${fin}|${fresh}`, () => retDraw(g, lt, n, ap, fin));
          const b = bandState(lt),
            lamp = b.ph === 'fin' || flip(lt, 3),
            sec = clk0 + Math.floor(lt);
          dirty('clk', sec, () => clockDraw(g, sec));
          const hv = heroState(lt, n);
          dirty('hero', `${hv.mode}|${hv.k}|${hv.s.join()}|${hv.c.join()}`, () => heroDraw(g, hv));
          dirty('stamp', `${b.ph}|${b.inv}|${lamp}`, () => {
            stampDraw(g, b, lamp);
            board.ck.chev = '';
          });
          if (b.ph !== 'fin' && b.ph !== 'gust') {
            const ph = Math.floor(lt * 12);
            dirty('chev', `${b.ph}|${ph}`, () => stampChev(g, b, ph));
          }
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
    },
  });
});
