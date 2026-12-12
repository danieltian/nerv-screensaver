import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, n1, pad, quant, ri, rr } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) =>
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

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). The
   offset is whole device pixels, so the layer and the cached digits land on the pixel grid. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}

/* The static board (an opaque layer at device resolution, copied 1:1, which also clears the frame) and a cache of
   seven-segment digits drawn as small pictures. Both are keyed to the canvas size, the scale, the era and the font
   state. */
function kit() {
  let lay = null,
    lkey = '',
    ckey = '',
    ck = 1;
  const chips = new Map(),
    sizeKey = () => [W, H, (X.getTransform().a || 1).toFixed(4), E.id, fontKey()].join('|');
  function layer(dw, dh, paint) {
    const k = X.getTransform().a || 1,
      key = sizeKey();
    if (key !== lkey || !lay) {
      lkey = key;
      lay = lay || document.createElement('canvas');
      lay.width = Math.max(1, Math.ceil(dw * k));
      lay.height = Math.max(1, Math.ceil(dh * k));
      const o = lay.getContext('2d', { alpha: false }),
        back = retarget(o, W, H);
      try {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.fillStyle = '#000';
        o.fillRect(0, 0, lay.width, lay.height);
        o.setTransform(k, 0, 0, k, 0, 0);
        paint();
      } finally {
        back();
      }
    }
    // copy it 1:1 onto the device pixels and black out the margins
    const m = X.getTransform(),
      ox = Math.round(m.e),
      oy = Math.round(m.f),
      cw = X.canvas.width,
      ch = X.canvas.height;
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.fillStyle = '#000';
    if (ox > 0) X.fillRect(0, 0, ox, ch);
    if (ox + lay.width < cw) X.fillRect(ox + lay.width, 0, cw - ox - lay.width, ch);
    if (oy > 0) X.fillRect(0, 0, cw, oy);
    if (oy + lay.height < ch) X.fillRect(0, oy + lay.height, cw, ch - oy - lay.height);
    X.drawImage(lay, ox, oy);
    X.restore();
  }
  function chip(id, w, h, draw) {
    const k = X.getTransform().a || 1,
      sk = sizeKey();
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(id);
    if (!c) {
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (chips.size > 400) chips.clear();
      c = { cv };
      chips.set(id, c);
    }
    return c;
  }
  const put = (c, x, y) =>
    X.drawImage(c.cv, (Math.round(x * ck) - 1) / ck, (Math.round(y * ck) - 1) / ck, c.cv.width / ck, c.cv.height / ck);
  // seven-segment text with '.', ':', '-' and '/'; returns the width
  function num7(str, x, y, h, on, al = 'left') {
    const off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      dw = h * 0.52,
      tw = w7(str, h);
    let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    for (const ch of str) {
      if (ch === '.') FR(px + h * 0.05, y + h - h * 0.12, h * 0.12, h * 0.12, on);
      else if (ch === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.07, dw * 0.76, h * 0.14, on);
      else if (ch === ':') {
        const q = h * 0.1;
        FR(px + h * 0.1 + h * 0.02, y + h * 0.28, q, q, on);
        FR(px + h * 0.1 - h * 0.02, y + h * 0.66, q, q, on);
      } else if (ch === '/') {
        X.fillStyle = on;
        X.beginPath();
        X.moveTo(px + h * 0.24, y);
        X.lineTo(px + h * 0.36, y);
        X.lineTo(px + h * 0.12, y + h);
        X.lineTo(px, y + h);
        X.closePath();
        X.fill();
      } else if (ch !== ' ')
        put(
          chip(`d|${ch}|${h.toFixed(2)}|${on}|${off}`, h * 0.75, h, () => seven(ch, 0, 0, h, on, off)),
          px,
          y
        );
      px += cw7(ch, h) + h * 0.14;
    }
    return tw;
  }
  return { layer, num7 };
}
const cw7 = (ch, h) => (ch === '.' ? 0.22 : ch === ':' ? 0.3 : ch === '/' ? 0.36 : 0.52) * h,
  w7 = (s, h) => [...s].reduce((a, ch) => a + cw7(ch, h) + h * 0.14, -h * 0.14);

// a heart-shaped lamp
function heart(cx, cy, s) {
  X.beginPath();
  X.moveTo(cx, cy + s * 0.5);
  X.bezierCurveTo(cx - s * 0.2, cy + s * 0.3, cx - s * 0.5, cy + s * 0.05, cx - s * 0.5, cy - s * 0.18);
  X.bezierCurveTo(cx - s * 0.5, cy - s * 0.42, cx - s * 0.12, cy - s * 0.5, cx, cy - s * 0.24);
  X.bezierCurveTo(cx + s * 0.12, cy - s * 0.5, cx + s * 0.5, cy - s * 0.42, cx + s * 0.5, cy - s * 0.18);
  X.bezierCurveTo(cx + s * 0.5, cy + s * 0.05, cx + s * 0.2, cy + s * 0.3, cx, cy + s * 0.5);
  X.closePath();
}

/* Pilot vital signs (生体監視): an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot.
   The physiological monitor of an unnamed pilot (PILOT 01), who is only data: an ECG drawn by a sweeping write bar
   with an erase gap ahead of it, a respiration curve on a slower sweep, the heart rate with a lamp on every beat,
   SpO2, respiration rate, body temperature, blood pressure (taken every 1.5 s), the nerve-link sync ratio as a lit
   bar, a sedative dose panel and a 12-second heart-rate trend strip.
   The arc: steady monitoring; the heart rate climbs (stress); past 140 it is TACHYCARDIA, its rung on the alarm
   ladder swapping red and black at 2.5 a second, premature beats (PVC) in the trace and the sync ratio falling under
   its border; a sedative is injected (ten dose cells on twos); the rate falls back and the ladder ends on STABLE /
   安定. In about a third of showings (?v=hold|stable pins it) the rate only comes part way down and the ladder ends
   held on WARNING HELD / 警戒継続. (The arrangement, a ribbon of readouts over full-width traces with the ladder down
   the left, is described at layout() below.)
   Every readout steps on the anime-frame grid: the sweeps move on twos, the numbers update per beat or on a
   monitor's slower cycle. The frames, grids, labels and scales are one layer drawn once a size and era; a frame is a
   copy of it with two polylines, the readouts (cached seven-segment digits) and the ladder's cached words over it. */
EV('cardio', { tv: 1.2, eoe: 1.1, rb: 1.1 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    hold = pin === 'hold' || (pin !== 'stable' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    hb = rr(66, 76), // resting heart rate
    hp = rr(162, 174), // the peak
    ht = hold ? rr(124, 134) : rr(74, 84), // where it settles
    tS1 = Math.round(rr(2.0, 2.6) * 24) * AF, // stress begins
    tA = tS1 + Math.round(rr(2.2, 2.7) * 24) * AF, // the rate passes 140: TACHYCARDIA
    tSed = tA + Math.round(rr(1.5, 1.9) * 24) * AF, // the sedative goes in
    NC = 10,
    tSedE = tSed + NC * 2 * AF,
    tD = tSedE + 0.25, // the rate starts to fall
    tSt = tD + 2.1, // settled
    dur = tSt + (hold ? 2.4 : 2.2),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    so0 = ri(97, 99),
    sdip = ri(4, 6),
    rb0 = rr(12, 16),
    rpk = rr(28, 34),
    tb0 = rr(36.4, 36.8),
    bs0 = ri(112, 122),
    bd0 = ri(70, 78),
    sy0 = rr(66, 74),
    off = rr(0, 5), // where the ECG sweep is when the screen comes up
    offR = rr(0, 10),
    WS = 5, // seconds across the ECG
    WR = 10; // seconds across the respiration trace
  const HR = t => {
      if (t < tS1) return hb + 2 * n1(t * 0.7 + sd);
      if (t < tA) return lerp(hb + 2 * n1(tS1 * 0.7 + sd), 140, Math.pow((t - tS1) / (tA - tS1), 1.5));
      if (t < tA + 0.7) return lerp(140, hp, sm((t - tA) / 0.7));
      if (t < tD) return hp + 4 * n1((t - tA - 0.7) * 2 + sd);
      const s = hp + 4 * n1((tD - tA - 0.7) * 2 + sd);
      if (t < tD + 2.1) return lerp(s, ht, 1 - Math.pow(1 - (t - tD) / 2.1, 2));
      return ht + (hold ? 5 : 2) * n1((t - tD - 2.1) * 0.9 + sd + 3);
    },
    stress = t => clamp((HR(t) - hb) / (hp - hb), 0, 1),
    RRate = t => rb0 + (rpk - rb0) * stress(t);

  // ---- the beats: an R time each and the trace's vertices around it (absolute time, mV-ish) ----
  const B = [];
  function mkBeat(t, RR, pvc) {
    const a = rr(0.9, 1.05);
    let v;
    if (pvc)
      v = [
        [-0.03, 0],
        [0.01, 0.3],
        [0.045, 1.15],
        [0.09, 0.05],
        [0.125, -0.55],
        [0.17, -0.15],
        [0.21, 0],
        [0.25, -0.2],
        [0.29, -0.12],
        [0.33, 0],
      ];
    else {
      const f = clamp(RR / 0.85, 0.4, 1.25),
        q = Math.min(1, 0.5 + f * 0.6),
        pc = -0.17 * f;
      v = [
        [pc - 0.04 * f, 0],
        [pc - 0.02 * f, 0.07],
        [pc, 0.12],
        [pc + 0.02 * f, 0.07],
        [pc + 0.04 * f, 0],
        [-0.045 * q, 0],
        [-0.025 * q, -0.13],
        [0, a],
        [0.028 * q, -0.3],
        [0.055 * q, 0],
        [Math.max(0.1 * f, 0.065 * q), 0.02],
        [0.2 * f, 0.06],
        [0.26 * f, 0.24],
        [0.31 * f, 0.18],
        [0.36 * f, 0],
      ];
    }
    v = v.map(([d, y]) => [t + d, y]);
    return { t, pvc, v, t0: v[0][0], t1: v[v.length - 1][0] };
  }
  {
    let t = -7 + rr(0, 0.6),
      comp = false;
    while (t < dur + 1) {
      const r0 = (60 / HR(t)) * (1 + rr(-0.025, 0.025));
      let dt = r0,
        pvc = false;
      if (comp) {
        dt = r0 * 1.4;
        comp = false;
      } else if (t > tA - 0.1 && t < tD - 0.4 && B.length && !B[B.length - 1].pvc && chance(0.22)) {
        dt = r0 * 0.62;
        pvc = comp = true;
      }
      t += dt;
      B.push(mkBeat(t, r0, pvc));
    }
  }
  // the last beat at or before t (index), and the first whose trace ends at or after t
  const lastBeat = t => {
      let lo = 0,
        hi = B.length - 1;
      if (B[0].t > t) return -1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (B[m].t <= t) lo = m;
        else hi = m - 1;
      }
      return lo;
    },
    firstEnd = t => {
      let lo = 0,
        hi = B.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (B[m].t1 < t) lo = m + 1;
        else hi = m;
      }
      return lo;
    },
    ecgV = t => {
      const b = B[firstEnd(t)];
      if (!b || t < b.t0) return 0;
      const v = b.v;
      for (let i = 1; i < v.length; i++)
        if (t <= v[i][0]) return lerp(v[i - 1][1], v[i][1], (t - v[i - 1][0]) / (v[i][0] - v[i - 1][0] || 1));
      return 0;
    },
    // the displayed rate: the mean of the last two beat intervals
    hrShown = t => {
      const i = lastBeat(t);
      return i >= 2 ? (60 * 2) / (B[i].t - B[i - 2].t) : HR(t);
    };
  // the breathing phase, integrated once on a 1/48 s grid
  const RG0 = -12,
    RDT = 1 / 48,
    ph = [];
  {
    let p = rr(0, 1);
    for (let t = RG0; t < dur + 1.5; t += RDT) {
      ph.push(p);
      p += (RRate(t) / 60) * RDT;
    }
  }
  const respV = t => {
    const i = clamp((t - RG0) / RDT, 0, ph.length - 1.001),
      j = Math.floor(i),
      u = (ph[j] + (ph[j + 1] - ph[j]) * (i - j)) % 1,
      s = u < 0.4 ? -Math.cos((Math.PI * u) / 0.4) : Math.cos((Math.PI * (u - 0.4)) / 0.6);
    return s * (0.85 - 0.35 * stress(t));
  };
  const jit = (q, k, a) => (hash(Math.floor(q * 12) * 1.37 + k * 7.1 + sd) - 0.5) * a;

  // ---- phases of the status band ----
  const PH = [
    [tS1, 'MONITORING', '監視中', 'a'],
    [tA, 'STRESS RISING', '心拍上昇', 'a'],
    [tSed, 'TACHYCARDIA', '頻脈警報', 'r'],
    [tD, 'SEDATION', '鎮静剤投与', 'b'],
    [tSt, 'RECOVERING', '回復中', 'a'],
    [1e9, hold ? 'WARNING HELD' : 'STABLE', hold ? '警戒継続' : '安定', hold ? 'r' : 'g'],
  ];

  // ---- layout, in design units ----
  /* Layout (2026-12-11 redesign, "top ribbon"): the readouts run as one ribbon of cells across the top (heart rate,
     SpO2, respiration rate, body temperature, blood pressure, nerve-link sync, the sedative injector), under one
     continuous label strip; the ECG, respiration and heart-rate trend traces fill the width below; the alarm sequence
     is a ladder of rungs down the left side, one rung a phase, and the 生体監視 nameplate with the elapsed clock
     stands at its foot. Upright, the ribbon breaks into two rows. */
  const RIB = [
    ['hr', 1.45],
    ['spo2', 0.78],
    ['resp', 0.78],
    ['temp', 0.9],
    ['bp', 1.15],
    ['sync', 1.5],
    ['sed', 1.5],
  ];
  function rowCells([x, y, w, h], ids) {
    const tot = ids.reduce((a, [, k]) => a + k, 0);
    let px = x;
    return ids.map(([id, k], i) => {
      const cw = i === ids.length - 1 ? x + w - px : Math.round((w * k) / tot),
        c = { id, r: [px, y, cw, h], first: i === 0 };
      px += cw;
      return c;
    });
  }
  function layout(dw, dh, port) {
    const M = 30,
      G = 14;
    let rows, cells, y0, LW, NH, sp;
    if (!port) {
      const RH = 200;
      rows = [[M, 20, dw - 2 * M, RH]];
      cells = rowCells(rows[0], RIB);
      y0 = 20 + RH + 20;
      LW = Math.round(clamp(dw * 0.17, 236, 300));
      NH = 204;
      sp = [0.5, 0.2];
    } else {
      const RH = 196;
      rows = [
        [M, 20, dw - 2 * M, RH],
        [M, 20 + RH + 12, dw - 2 * M, RH],
      ];
      cells = [...rowCells(rows[0], RIB.slice(0, 4)), ...rowCells(rows[1], RIB.slice(4))];
      y0 = 20 + 2 * RH + 12 + 20;
      LW = 250;
      NH = Math.round(clamp(dh * 0.15, 230, 280));
      sp = [0.4, 0.24];
    }
    const y1 = dh - 20,
      tx = M + LW + 18,
      tw = dw - M - tx,
      av = y1 - y0 - 2 * G,
      eh = Math.round(av * sp[0]),
      rh = Math.round(av * sp[1]),
      cell = {};
    for (const c of cells) cell[c.id] = c.r;
    return {
      port,
      rows,
      cells,
      cell,
      lad: [M, y0, LW, y1 - NH - G - y0],
      name: [M, y1 - NH, LW, NH],
      ecg: [tx, y0, tw, eh],
      resp: [tx, y0 + eh + G, tw, rh],
      trend: [tx, y0 + eh + rh + 2 * G, tw, y1 - (y0 + eh + rh + 2 * G)],
    };
  }
  // portrait: the title bars and labels a size up, so they read on a phone
  let ps = 1,
    BH = 28,
    TH = 30; // the ribbon's label strip
  const inner = ([x, y, w, h]) => [x + 3, y + BH + 3, w - 6, h - BH - 6];
  // a ribbon cell's body under the label strip
  const body = ([x, y, w, h]) => {
    const vy = y + TH + 6,
      vh = h - TH - 12;
    return { x, y, w, h, vy, vh, lx: x + 12 };
  };
  // a plain readout cell: ALERT top left, the number right, the unit bottom left
  function tg(r, tpl) {
    const b = body(r),
      nh = Math.min(b.vh * 0.56, (b.w - 24) / w7(tpl, 1));
    return {
      ...b,
      nx: b.x + b.w - 16,
      ny: b.vy + (b.vh - nh) / 2 + b.vh * 0.04,
      nh,
      fs: Math.min(17 * ps, b.vh * 0.14),
    };
  }
  const TILES = {
    spo2: { en: 'SpO2', jp: '酸素飽和度', u: '%', tpl: '88' },
    resp: { en: 'RESP RATE', jp: '呼吸数', u: '/MIN', tpl: '88' },
    temp: { en: 'BODY TEMP', jp: '体温', u: 'DEG.C', tpl: '88.8' },
    bp: { en: 'BLOOD PRESS', jp: '血圧', u: 'mmHg', tpl: '888/88' },
    hr: { en: 'HEART RATE', jp: '心拍数' },
    sync: { en: 'NERVE LINK SYNC', jp: 'シンクロ率' },
    sed: { en: 'SEDATIVE // AUTO INJECTOR', jp: '鎮静剤' },
  };

  // ---- the static board ----
  function bar([x, y, w], en, jp) {
    FR(x, y, w, BH, A('a'));
    const jf = fM(jp, w * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, x + 10, y + BH * 0.56, fB(en, w - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    T(jp, x + w - 10, y + BH * 0.56, jf, '#000', 'right', 'middle');
  }
  function frame([x, y, w, h]) {
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.7), 2);
  }
  function gridLines([x, y, w, h], step, base, c1, c2) {
    X.lineWidth = 1;
    for (const major of [false, true]) {
      X.strokeStyle = major ? c2 : c1;
      X.beginPath();
      for (let i = 0; x + i * step <= x + w + 0.5; i++)
        if ((i % 5 === 0) === major) {
          X.moveTo(x + i * step, y);
          X.lineTo(x + i * step, y + h);
        }
      for (let i = -Math.ceil((base - y) / step); base + i * step <= y + h + 0.5; i++)
        if ((Math.abs(i) % 5 === 0) === major && base + i * step >= y - 0.5) {
          X.moveTo(x, base + i * step);
          X.lineTo(x + w, base + i * step);
        }
      X.stroke();
    }
  }
  // the nameplate at the foot of the ladder: 生体監視 on a solid plate, the English, the subject line, the clock
  const nameGeo = ([x, y, w, h]) => {
    const ph = Math.round(h * 0.4),
      kh = Math.min(h * 0.17, (w - 24 - 64 * ps) / w7('00:00:00', 1));
    return { ph, ey: y + h * 0.49, sy: y + h * 0.6, ky: y + h * 0.95 - kh, kh, ry: y + h * 0.73 };
  };
  function nameStatic(r) {
    const [x, y, w, h] = r,
      g = nameGeo(r),
      j = '生体監視',
      e = 'PILOT VITAL SIGNS';
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a'), 3);
    FR(x, y, w, g.ph, A('a'));
    TS(j, x + w / 2, y + g.ph * 0.54, fM(j, w * 0.86, g.ph * 0.7), '#000', 1.5, 'center', 'middle');
    T(e, x + w / 2, g.ey, fB(e, w - 24, h * 0.12, 900, 0.84), A('a'), 'center', 'middle', 0.84);
    const s1 = 'PILOT 01 // SUBJECT 被験者',
      s2 = 'BIOMETRIC TELEMETRY',
      sf = Math.min(
        fit(s1, z => FC(z, 700), w - 24, h * 0.065),
        fit(s2, z => FC(z, 700), w - 24, h * 0.065)
      );
    T(s1, x + w / 2, g.sy, FC(sf, 700), A('a', 0.85), 'center', 'middle');
    T(s2, x + w / 2, g.sy + sf * 1.3, FC(sf, 700), A('a', 0.85), 'center', 'middle');
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1;
    L(x + 10, g.ry, x + w - 10, g.ry);
    const lf = Math.min(14 * ps, g.kh * 0.42);
    T('T+', x + 12, g.ky + g.kh * 0.26, FB(lf * 1.2, 900), A('a'), 'left', 'middle');
    T('監視時間', x + 12, g.ky + g.kh * 0.8, FM(lf * 0.9), A('a'), 'left', 'middle');
  }
  function ecgStatic(r) {
    frame(r);
    bar(r, 'ECG // LEAD II // 25 mm/s', '心電図');
    const a = inner(r),
      st = a[2] / 25,
      base = a[1] + a[3] * 0.6;
    gridLines(a, st, base, A('a', 0.1), A('a', 0.26));
    T('II', a[0] + 8, a[1] + 6, FB(18 * ps, 900), A('g'), 'left', 'top');
    T('x1.0  10mm/mV', a[0] + 8, a[1] + a[3] - 6, FC(13 * ps, 700), A('a', 0.8), 'left', 'alphabetic');
  }
  function respStatic(r) {
    frame(r);
    bar(r, 'RESPIRATION // IMPEDANCE', '呼吸');
    const a = inner(r);
    gridLines(a, a[2] / 50, a[1] + a[3] / 2, A('a', 0.06), A('a', 0.2));
    T('RESP', a[0] + 8, a[1] + 6, FB(15 * ps, 900), A('b'), 'left', 'top');
  }
  const trendGeo = r => {
      const a = inner(r);
      return { x: a[0] + 46 * ps, y: a[1] + 8, w: a[2] - 8 - 46 * ps, h: a[3] - 10 - 12 * ps };
    },
    NT = 48, // trend bars, 0.25 s each
    hy = (g, v) => g.y + g.h * (1 - (clamp(v, 40, 200) - 40) / 160);
  function trendStatic(r) {
    frame(r);
    bar(r, 'HEART RATE TREND // 12 SEC', '心拍推移');
    const g = trendGeo(r);
    X.lineWidth = 1;
    X.strokeStyle = A('a', 0.25);
    X.beginPath();
    for (const v of [60, 100, 180]) {
      X.moveTo(g.x, hy(g, v));
      X.lineTo(g.x + g.w, hy(g, v));
    }
    X.stroke();
    const fs = Math.min(15 * ps, g.h * 0.2);
    for (const v of [60, 100, 140, 180])
      T(pad(v, 3), g.x - 8, hy(g, v), FB(fs, 800), v === 140 ? A('r') : A('a', 0.85), 'right', 'middle');
    X.strokeStyle = A('r');
    X.lineWidth = 2;
    X.setLineDash([8, 5]);
    X.beginPath();
    X.moveTo(g.x, hy(g, 140));
    X.lineTo(g.x + g.w, hy(g, 140));
    X.stroke();
    X.setLineDash([]);
    T('LIMIT', g.x + g.w - 4, hy(g, 140) - 4, FB(Math.min(13, fs), 800), A('r'), 'right', 'bottom');
    SR(g.x, g.y, g.w, g.h, A('a', 0.5), 1.5);
    T('-12s', g.x, g.y + g.h + 3, FC(12 * ps, 700), A('a', 0.7), 'left', 'top');
    T('NOW', g.x + g.w, g.y + g.h + 3, FC(12 * ps, 700), A('a', 0.7), 'right', 'top');
  }
  // the ribbon: one frame and one label strip per row, the cells split by notches and rules
  function ribbonStatic(Lo) {
    for (const [x, y, w, h] of Lo.rows) {
      FR(x, y, w, TH, A('a'));
      SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a', 0.85), 3);
    }
    for (const { id, r, first } of Lo.cells) {
      const [x, y, w, h] = r,
        t = TILES[id];
      if (!first) {
        FR(x - 3, y, 6, TH, '#000');
        X.strokeStyle = A('a', 0.55);
        X.lineWidth = 1.5;
        L(x, y + TH + 6, x, y + h - 6);
      }
      const jf = fM(t.jp, w * 0.4, TH * 0.66),
        jw = MW(t.jp, jf);
      T(t.en, x + 9, y + TH * 0.56, fB(t.en, w - jw - 28, TH * 0.6, 900, 0.9), '#000', 'left', 'middle', 0.9);
      T(t.jp, x + w - 9, y + TH * 0.56, jf, '#000', 'right', 'middle');
      if (t.u) {
        const g = tg(r, t.tpl);
        T(t.u, g.lx, y + h - 10, FB(g.fs * 0.9, 800), A('a'), 'left', 'alphabetic');
      }
    }
    hrStatic(Lo.cell.hr);
    syncStatic(Lo.cell.sync);
    sedStatic(Lo.cell.sed);
  }
  const hrGeo = r => {
    const b = body(r),
      nw = b.w * 0.64 - 12,
      nh = Math.min(b.vh * 0.74, nw / w7('888', 1)),
      ls = Math.min(b.vh * 0.3, 40 * ps),
      fs = Math.min(19 * ps, b.vh * 0.15);
    return {
      ...b,
      nx: b.x + b.w - 16,
      ny: b.vy + (b.vh - nh) / 2,
      nh,
      ls,
      fs,
      lcx: b.lx + ls / 2,
      lcy: b.vy + ls / 2 + 2,
    };
  };
  function hrStatic(r) {
    const g = hrGeo(r);
    X.strokeStyle = A('r');
    X.lineWidth = 2;
    heart(g.lcx, g.lcy, g.ls);
    X.stroke();
    T('BPM', g.lx + g.ls + 10, g.lcy, FB(g.fs * 1.1, 900), A('a'), 'left', 'middle');
    T('LIMIT 050-140', g.lx, g.y + g.h - 10, FC(g.fs * 0.85, 700), A('a', 0.8), 'left', 'alphabetic');
  }
  // the sync cell: the state and the ratio on top, the lit bar with its border under them, its scale under that
  const syncGeo = r => {
    const b = body(r),
      nh = Math.min(b.vh * 0.4, (b.w * 0.44) / w7('88.8', 1)),
      ny = b.vy + 2,
      by = ny + nh + b.vh * 0.08;
    return { ...b, nh, ny, nx: b.x + b.w - 30 * ps, bx: b.x + 12, bw: b.w - 24, by, bh: b.vh * 0.2 };
  };
  const NS = 30;
  function syncStatic(r) {
    const g = syncGeo(r),
      p = g.bw / NS;
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < NS; i++) X.rect(g.bx + i * p + 2, g.by + 1, p - 4, g.bh - 2);
    X.stroke();
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 2;
    X.beginPath();
    const sy = g.by + g.bh + 3,
      fs = Math.min(13 * ps, g.vh * 0.1);
    for (let k = 0; k <= 4; k++) {
      X.moveTo(g.bx + (g.bw * k) / 4, sy);
      X.lineTo(g.bx + (g.bw * k) / 4, sy + 5);
    }
    X.stroke();
    for (let k = 0; k <= 4; k++)
      if (k !== 2)
        T(
          String(k * 25),
          g.bx + (g.bw * k) / 4,
          sy + 7,
          FB(fs, 800),
          A('a', 0.8),
          k ? (k === 4 ? 'right' : 'center') : 'left',
          'top'
        );
    FR(g.bx + g.bw / 2 - 1.5, g.by - 5, 3, g.bh + 14, A('r'));
    T('BORDER 50', g.bx + g.bw / 2, sy + 7, FB(fs, 800), A('r'), 'center', 'top');
    T('%', g.x + g.w - 12, g.ny + g.nh, FB(Math.min(20 * ps, g.nh * 0.4), 900), A('a'), 'right', 'alphabetic');
  }
  // the sedative cell: DOSE and the milligrams on top, ten dose cells, the injector's state under them
  const sedGeo = r => {
    const b = body(r),
      nh = Math.min(b.vh * 0.4, (b.w * 0.36) / w7('8.8', 1)),
      ny = b.vy + 2,
      cy = ny + nh + b.vh * 0.08,
      ch = b.vh * 0.22;
    return {
      ...b,
      nh,
      ny,
      nx: b.x + b.w - 40 * ps,
      cx: b.x + 12,
      cw: b.w - 24,
      cy,
      ch,
      fs: Math.min(16 * ps, b.vh * 0.13),
    };
  };
  function sedStatic(r) {
    const g = sedGeo(r),
      p = g.cw / NC;
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1.5;
    X.beginPath();
    for (let i = 0; i < NC; i++) X.rect(g.cx + i * p + 2, g.cy + 1, p - 4, g.ch - 2);
    X.stroke();
    T('DOSE', g.cx, g.ny + g.nh / 2, FB(g.fs * 1.1, 900), A('a'), 'left', 'middle');
    T('MG', g.x + g.w - 12, g.ny + g.nh, FB(g.fs, 900), A('a'), 'right', 'alphabetic');
  }
  // the ladder: a header, then one rung a phase down a spine
  const ladGeo = ([x, y, w, h]) => {
    const hh = 30 * ps,
      n = PH.length,
      gap = 10,
      top = y + hh + 12,
      rh = Math.min(96 * ps, (y + h - top - gap * (n - 1)) / n),
      sx = x + 12;
    return { hh, top, rh, gap, sx, rungs: PH.map((_, i) => [x + 26, top + i * (rh + gap), w - 26, rh]) };
  };
  function ladStatic(r) {
    const [x, y, w] = r,
      g = ladGeo(r),
      en = 'ALARM SEQUENCE',
      jp = '警報手順';
    FR(x, y, w, g.hh, A('a'));
    // the English, the Japanese after it while there is room for both, the step counter's box at the right
    const cw = 52 * ps,
      jf = fM(jp, w * 0.3, g.hh * 0.62),
      both = w - MW(jp, jf) - cw - 30 >= 100,
      ef = fB(en, both ? w - MW(jp, jf) - cw - 30 : w - cw - 22, g.hh * 0.6, 900, 0.88);
    T(en, x + 9, y + g.hh * 0.56, ef, '#000', 'left', 'middle', 0.88);
    if (both) T(jp, x + 17 + MW(en, ef) * 0.88, y + g.hh * 0.56, jf, '#000', 'left', 'middle');
    FR(x + w - cw - 4, y + 4, cw, g.hh - 8, '#000');
    // the spine, with an arrowhead between each pair of rungs
    const r0 = g.rungs[0],
      r1 = g.rungs[g.rungs.length - 1];
    FR(g.sx - 1.5, r0[1] + g.rh / 2, 3, r1[1] - r0[1], A('a', 0.6));
    X.fillStyle = A('a', 0.8);
    for (let i = 1; i < g.rungs.length; i++) {
      const yy = g.rungs[i][1] - g.gap / 2,
        z = 6 * ps;
      X.beginPath();
      X.moveTo(g.sx - z, yy - z * 0.6);
      X.lineTo(g.sx + z, yy - z * 0.6);
      X.lineTo(g.sx, yy + z * 0.7);
      X.closePath();
      X.fill();
    }
  }
  function paint(Lo) {
    ribbonStatic(Lo);
    ladStatic(Lo.lad);
    nameStatic(Lo.name);
    ecgStatic(Lo.ecg);
    respStatic(Lo.resp);
    trendStatic(Lo.trend);
  }

  // ---- the live parts ----
  // a sweep: the trace written left to right by a bar, the old sweep still showing beyond an erase gap
  function sweep(a, ws, of, now, path, col, lw, val) {
    const [x, y, w, h] = a,
      xh = (((now + of) % ws) / ws) * w,
      gap = w * 0.045,
      ts = now - (xh / w) * ws, // the time the bar was at the left edge
      mx0 = t => x + ((t - ts) / ws) * w,
      mx1 = t => x + ((t - ts + ws) / ws) * w;
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.strokeStyle = col;
    X.lineWidth = lw;
    X.lineJoin = 'round';
    X.beginPath();
    if (xh + gap < w) path(ts - ws + ((xh + gap) / w) * ws, ts, mx1);
    if (xh > 1) path(ts, now, mx0);
    X.stroke();
    // the write bar and its dot
    FR(x + xh + 2, y, 3, h, A('w', 0.22));
    const vy = val(now);
    FR(x + xh - 5, vy - 5, 10, 10, A('w'));
    X.restore();
  }
  function ecgLive(r, now) {
    const a = inner(r),
      base = a[1] + a[3] * 0.6,
      amp = a[3] * 0.46,
      my = v => base - v * amp;
    sweep(
      a,
      WS,
      off,
      now,
      (ta, tb, mx) => {
        X.moveTo(mx(ta), my(ecgV(ta)));
        let last = ta;
        for (let i = firstEnd(ta); i < B.length && B[i].t0 <= tb; i++)
          for (const [vt, vv] of B[i].v)
            if (vt > last && vt < tb) {
              X.lineTo(mx(vt), my(vv));
              last = vt;
            }
        X.lineTo(mx(tb), my(ecgV(tb)));
      },
      A('g'),
      3,
      t => my(ecgV(t))
    );
    // PVC marks over the premature beats still on the screen
    const xh = (((now + off) % WS) / WS) * a[2],
      ts = now - (xh / a[2]) * WS;
    for (let i = firstEnd(ts - WS); i < B.length && B[i].t <= now; i++) {
      const b = B[i];
      if (!b.pvc) continue;
      const x = b.t >= ts ? a[0] + ((b.t - ts) / WS) * a[2] : a[0] + ((b.t - ts + WS) / WS) * a[2];
      if (b.t < ts && x - a[0] < xh + a[2] * 0.045) continue;
      T('PVC', x + 16, a[1] + 8, FB(15 * ps, 900), A('r'), 'center', 'top');
    }
  }
  function respLive(r, now) {
    const a = inner(r),
      base = a[1] + a[3] / 2,
      amp = a[3] * 0.38,
      my = v => base - v * amp,
      st = 6;
    sweep(
      a,
      WR,
      offR,
      now,
      (ta, tb, mx) => {
        const dx = (st / a[2]) * WR;
        X.moveTo(mx(ta), my(respV(ta)));
        for (let t = ta + dx; t < tb; t += dx) X.lineTo(mx(t), my(respV(t)));
        X.lineTo(mx(tb), my(respV(tb)));
      },
      A('b'),
      2.5,
      t => my(respV(t))
    );
  }
  function trendLive(r, lt) {
    const g = trendGeo(r),
      k = Math.floor(lt * 4),
      p = g.w / NT;
    for (const red of [false, true]) {
      X.fillStyle = red ? A('r') : A('a');
      X.beginPath();
      for (let i = 0; i < NT; i++) {
        const tb = (k - (NT - 1 - i)) / 4,
          v = HR(tb) + jit(tb, 9, 3);
        if (v > 140 !== red) continue;
        const yy = hy(g, v);
        X.rect(g.x + i * p + 1.5, yy, p - 3, g.y + g.h - yy);
      }
      X.fill();
    }
    // the sedative marker
    const i = tSed * 4 - (k - (NT - 1));
    if (lt >= tSed && i >= 0) {
      const x = g.x + Math.floor(i) * p + p / 2;
      FR(x - 1.5, g.y, 3, g.h, A('w'));
      if (x + 40 < g.x + g.w) T('SED', x + 5, g.y + 4, FB(13 * ps, 900), A('w'), 'left', 'top');
      else T('SED', x - 5, g.y + 4, FB(13 * ps, 900), A('w'), 'right', 'top');
    }
  }
  const hrState = lt =>
    lt < tS1
      ? ['NORMAL', 'g']
      : lt < tA
        ? ['RISING', 'a']
        : lt < tD
          ? ['HIGH', 'r']
          : lt < tSt
            ? ['FALLING', 'a']
            : hold
              ? ['HIGH', 'r']
              : ['NORMAL', 'g'];
  function ribbonLive(Lo, lt, K) {
    // heart rate: per beat
    {
      const g = hrGeo(Lo.cell.hr),
        hr = Math.round(clamp(hrShown(lt), 30, 199)),
        i = lastBeat(lt),
        lit = i >= 0 && lt - B[i].t < 3 * AF,
        [st, sc] = hrState(lt),
        hi = hr > 140 || sc === 'r';
      if (lit) {
        X.fillStyle = A('r');
        heart(g.lcx, g.lcy, g.ls);
        X.fill();
      }
      K.num7(pad(hr, 3), g.nx, g.ny, g.nh, hi ? A('r') : lt >= tSt && !hold ? A('g') : A('w'), 'right');
      if (sc !== 'r' || flip(lt, 6)) TI(st, g.lx, g.lcy + g.ls * 0.5 + 10, FB(g.fs, 900), A(sc), 'left', 'top');
    }
    // the four plain cells, each on its own update cycle
    const q2 = Math.floor(lt * 2) / 2,
      s1 = stress(q2 - 0.9),
      sp = Math.round(so0 - sdip * s1 + jit(q2, 1, 0.8)),
      rs = Math.round(RRate(q2) + jit(q2, 2, 1.2)),
      q1 = Math.floor(lt),
      tp = tb0 + 0.75 * stress(q1 - 1.5) + jit(q1, 3, 0.1),
      qb = Math.floor(lt / 1.5) * 1.5,
      sb = stress(qb),
      sys = Math.round(bs0 + 50 * sb + jit(qb, 4, 4)),
      dia = Math.round(bd0 + 26 * sb + jit(qb, 5, 3)),
      vals = {
        spo2: [pad(clamp(sp, 0, 99)), sp < 95],
        resp: [pad(clamp(rs, 0, 99)), rs > 24],
        temp: [tp.toFixed(1), tp >= 37.2],
        bp: [`${sys}/${pad(dia)}`, sys >= 150],
      };
    for (const id of ['spo2', 'resp', 'temp', 'bp']) {
      const g = tg(Lo.cell[id], TILES[id].tpl),
        [s, bad] = vals[id];
      K.num7(s, g.nx, g.ny, g.nh, bad ? A('r') : A('w'), 'right');
      if (bad && flip(lt, 3)) TI('ALERT', g.lx, g.vy + 2, FB(g.fs * 0.9, 900), A('r'), 'left', 'top');
    }
    // nerve-link sync: a lit bar, under its border in the alert
    {
      const g = syncGeo(Lo.cell.sync),
        v = clamp(sy0 - (sy0 - 45) * stress(quant(lt, 12) - 0.3) + jit(lt, 6, 2.4), 0, 99.9),
        low = v < 50,
        n = Math.floor((v / 100) * NS + 1e-6),
        p = g.bw / NS;
      X.fillStyle = low ? A('r') : A('g');
      X.beginPath();
      for (let i = 0; i < n; i++) X.rect(g.bx + i * p + 2, g.by + 1, p - 4, g.bh - 2);
      X.fill();
      K.num7(v.toFixed(1), g.nx, g.ny, g.nh, low ? A('r') : A('w'), 'right');
      // the state left of the number, two lines
      const [en, jp] = low ? ['UNSTABLE', '不安定'] : ['LINKED', '接続'],
        fs = fitK(
          'UNSTABLE',
          z => FB(z, 900),
          g.nx - w7('88.8', g.nh) - g.lx - 12,
          Math.min(17 * ps, g.nh * 0.42),
          1,
          'sy'
        );
      if (fs > 6 && (!low || flip(lt, 3))) {
        TI(en, g.lx, g.ny + g.nh * 0.3, FB(fs, 900), low ? A('r') : A('g'), 'left', 'middle');
        TI(jp, g.lx, g.ny + g.nh * 0.78, FM(fs), low ? A('r') : A('g'), 'left', 'middle');
      }
    }
    // the sedative: ten dose cells on twos
    {
      const g = sedGeo(Lo.cell.sed),
        n = lt < tSed ? 0 : Math.min(NC, Math.floor((lt - tSed) / (2 * AF)) + 1),
        p = g.cw / NC,
        st = lt < tSed ? ['STANDBY 待機', 'a'] : lt < tSedE ? ['INJECTING 注入中', 'b'] : ['COMPLETE 投与完了', 'g'];
      X.fillStyle = A(lt < tSedE ? 'b' : 'g');
      X.beginPath();
      for (let i = 0; i < n; i++) X.rect(g.cx + i * p + 2, g.cy + 1, p - 4, g.ch - 2);
      X.fill();
      K.num7((n * 0.5).toFixed(1), g.nx, g.ny, g.nh, n ? A('w') : A('a', 0.6), 'right');
      if (st[1] !== 'b' || flip(lt, 6)) TI(st[0], g.cx, g.cy + g.ch + 6, FB(g.fs, 900), A(st[1]), 'left', 'top');
    }
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${Math.round(w)}|${Math.round(h)}|${E.id}|${fontKey()}`;
      let v = fitMemo.get(key);
      if (v == null) {
        v = fit(s, ff, w, h, sx);
        if (fitMemo.size > 300) fitMemo.clear();
        fitMemo.set(key, v);
      }
      return v;
    };
  /* the ladder's rungs: passed ones outlined, with the time they began; the one under way solid and lit (one blank
     drawing as it comes in; TACHYCARDIA swaps red and black at 2.5 a second, with a hazard strip running; the ending
     swaps for 1.2 s, then holds solid); the ones to come dim, the last of them unnamed until it is reached. */
  function ladder(Lo, lt) {
    const g = ladGeo(Lo.lad),
      n = PH.length,
      i = PH.findIndex(p => lt < p[0]),
      tBeg = i ? PH[i - 1][0] : 0,
      fin = i === n - 1,
      alert = PH[i][3] === 'r' && !fin,
      inv = alert ? flip(lt - tBeg, 5) : fin ? lt - tBeg <= 1.2 && !flip(lt - tBeg, 5) : false,
      blank = i > 0 && lt - tBeg < 2 * AF,
      [lx, ly, lw] = Lo.lad;
    TI(
      pad(i + 1) + '/' + pad(n),
      lx + lw - 4 - 26 * ps,
      ly + g.hh / 2 + 1,
      FB(Math.min(15 * ps, g.hh * 0.5), 900),
      A(PH[i][3]),
      'center',
      'middle'
    );
    g.rungs.forEach(([x, y, w, h], j) => {
      const [, en0, jp0, k] = PH[j],
        done = j < i,
        cur = j === i,
        hide = j === n - 1 && !cur,
        en = hide ? 'OUTCOME' : en0,
        jp = hide ? '判定' : jp0,
        r = rungGeo(x, y, w, h, en, jp, cur);
      if (cur) {
        const on = !blank,
          col = A(k),
          ink = inv ? col : '#000';
        if (on) FR(x, y, w, h, inv ? '#000' : col);
        SR(x + 1.5, y + 1.5, w - 3, h - 3, col, 3);
        // the marker on the spine
        X.fillStyle = col;
        X.beginPath();
        X.moveTo(g.sx - 8, y + h / 2 - 9);
        X.lineTo(g.sx + 9, y + h / 2);
        X.lineTo(g.sx - 8, y + h / 2 + 9);
        X.closePath();
        X.fill();
        if (!on) return;
        FR(r.bx, r.by, r.nb, r.nb, ink);
        TI(
          pad(j + 1),
          r.bx + r.nb / 2,
          r.by + r.nb / 2 + 1,
          FB(r.nb * 0.5, 900),
          inv ? '#000' : col,
          'center',
          'middle'
        );
        TI(en, r.ex, r.ey, FB(r.es, 900), ink, 'left', 'middle', 0.88);
        TI(jp, r.jx, r.jy, FM(r.js), ink, 'left', 'middle', 1, 0.6);
        if (alert) stripes(r.st[0], r.st[1], r.st[2], r.st[3], ink, 7, Math.floor(lt * 12) * 5);
        return;
      }
      const c = done ? A('a', 0.75) : A('a', 0.32);
      SR(x + 1, y + 1, w - 2, h - 2, c, done ? 2 : 1.5);
      SR(r.bx + 1, r.by + 1, r.nb - 2, r.nb - 2, c, 1.5);
      TI(pad(j + 1), r.bx + r.nb / 2, r.by + r.nb / 2 + 1, FB(r.nb * 0.46, 900), c, 'center', 'middle');
      TI(en, r.ex, r.ey, FB(r.es, 900), done ? A(k === 'r' ? 'r' : 'a', 0.85) : c, 'left', 'middle', 0.88);
      TI(hide ? '- - - -' : jp, r.jx, r.jy, FM(r.js), c, 'left', 'middle');
      // a passed rung keeps the time its phase began
      if (done) {
        const t0 = j ? PH[j - 1][0] : 0,
          f = Math.floor(t0 * 24) + clk0 * 24,
          ts = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60);
        TI(ts, x + w - 8, r.ty, FB(r.tf, 800), A('a', 0.7), 'right', r.tb);
      }
    });
  }
  /* a rung's parts. Wide rungs: the number box at the left, the English over the Japanese beside it. Narrow ones (the
     upright ladder): the number box and the Japanese on the first line, the English across the rung under them. */
  function rungGeo(x, y, w, h, en, jp, cur) {
    if (w / h >= 2.5) {
      const nb = Math.min(h - 14, 40 * ps),
        ex = x + nb + 18,
        tw = x + w - 10 - ex,
        js = Math.min(h * 0.24, 20 * ps),
        jy = y + h * 0.74,
        jw = MW(jp, FM(js));
      return {
        nb,
        bx: x + 8,
        by: y + (h - nb) / 2,
        ex,
        ey: y + h * 0.38,
        es: fitK(en, z => FB(z, 900), tw, h * (cur ? 0.34 : 0.3), 0.88, 'le' + (cur ? 1 : 0)),
        jx: ex,
        jy,
        js,
        ty: jy,
        tb: 'middle',
        tf: Math.min(14 * ps, h * 0.2),
        st: [ex + jw + 12, jy - js * 0.4, x + w - 10 - (ex + jw + 12), js * 0.8],
      };
    }
    const nb = Math.min(h * 0.3, 36 * ps),
      jx = x + 8 + nb + 10,
      js = fitK(jp, z => FM(z), x + w - 10 - jx, nb * 0.82, 1, 'lj'),
      ey = y + h * 0.6;
    return {
      nb,
      bx: x + 8,
      by: y + 8,
      ex: x + 10,
      ey,
      es: fitK(en, z => FB(z, 900), w - 20, h * 0.2, 0.88, 'ln'),
      jx,
      jy: y + 8 + nb / 2 + 1,
      js,
      ty: y + h - 7,
      tb: 'bottom',
      tf: Math.min(14 * ps, h * 0.13),
      st: [x + 10, y + h * 0.78, w - 20 - 64 * ps, h * 0.12],
    };
  }

  const K = kit();
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const ib = lastBeat(lt);
      if (ib >= 0 && lt - B[ib].t < 0.2) once('b' + ib, true, () => chatS('tick', false));
      once('rise', lt >= tS1, () => chatS('relay'));
      once('alert', lt >= tA, () => (sfx('alarm'), sfx('ng')));
      once('sed', lt >= tSed, () => sfx('relay'));
      const nc = lt < tSed ? 0 : Math.min(NC, Math.floor((lt - tSed) / (2 * AF)) + 1);
      once('c' + nc, nc > 0, () => chatS('blip', 1500 + nc * 90));
      once('sedE', lt >= tSedE, () => sfx('lock'));
      once('fin', lt >= tSt, () => (hold ? sfx('ng') : sfx('ok')));

      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port),
        q = quant(lt, 12);
      ps = port ? 1.35 : 1;
      BH = 28 * ps;
      TH = (port ? 34 : 30) * ps ** 0.5;
      K.layer(dw, dh, () => paint(Lo));
      // the elapsed clock on the nameplate
      {
        const f = Math.floor(lt * 24) + clk0 * 24,
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
          [x, , w] = Lo.name,
          g = nameGeo(Lo.name);
        K.num7(clk, x + w - 12, g.ky, g.kh, A('w'), 'right');
      }
      ecgLive(Lo.ecg, q);
      respLive(Lo.resp, q);
      trendLive(Lo.trend, lt);
      ribbonLive(Lo, lt, K);
      ladder(Lo, lt);
      X.restore();
    },
  });
});
