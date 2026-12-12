import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, hash, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Life support (生命維持装置). Not in the reference videos: an original screen in the monitors' vocabulary.
   Laid out as a triptych (layout B): the air loop's schematic in the middle, standing taller than its wings, which
   are flat colour fields with their inner top corners cut toward it; every panel's title plate sits on its inner
   edge, so the three read as one symmetric block.
   Middle: the loop. Return air leaves the sector, takes in make-up air through the intake damper and runs down
   through two fans in parallel to the scrubber header; four CO2 scrubbers stand in parallel between their inlet and
   outlet dampers; the scrubbed air passes the two O2 generators' injection points and rises through the supply
   fan and the humidifier back into the sector. Flow chevrons step along every duct on twos, coloured by what they
   carry (return, scrubbed supply, oxygen, the regeneration vent); fans turn on twos, dampers swing over three
   drawings; each canister shows its bed's loading in slabs. Under it a strip of loop figures.
   Left wing: the gas readouts (O2 %, CO2 ppm, N2 %, humidity, pressure, temperature), each a seven-segment figure
   over a segment bar with its normal band. Right wing: the unit list (SCRUBBER 1–4, O2 GEN A/B, FAN 1–3) with
   RUN / STBY / REGN / FLT lamps and a load bar, over the regeneration cycle (ISOLATE → HEAT → VACUUM → COOL →
   READY) with each step's figure.
   The status is a ribbon across the top: the title on a solid plate at the left, the occupancy at the right, and
   between them the arc as a chain of arrow cells, the current one widened to carry the full state, solid, swapping
   solid ↔ outline at 2 Hz for a second when it changes.
   The arc: one scrubber's bed saturates (吸収材飽和) and the CO2 climbs past its alarm; the standby scrubber's dampers
   open and the saturated one's close (予備機切替); its bed regenerates (再生処理: isolate, heat, vacuum vented
   outboard, cool) while the CO2 falls back, ending on 環境正常 ATMOSPHERE NOMINAL. In about a third of showings
   (?v=fan|nominal pins it) a fan fails during the regeneration (送風機故障): the loop's flow drops, the CO2 turns
   and climbs again, and the sector goes to reduced occupancy (区画縮小), its limit halved.
   Portrait: the ribbon in two rows, the schematic full width, the two wings side by side under it.
   Cost: a static layer (fields, frames, ducts, components, labels) drawn once a size, a dynamic layer drawn 12 times
   a second; a frame is one copy of it. */
const SPS = 12,
  SW = 1000, // the schematic's units
  SH = 860,
  DW = 30, // a duct's width
  SP = 44, // chevron spacing along a duct
  NSEG = 24; // a gas bar's segments
const GAS = [
  // name, kanji, unit, scale lo–hi, normal lo–hi, decimals, digits
  ['O2', '酸素', '%', 15, 25, 19.5, 23.5, 1, 2],
  ['CO2', '二酸化炭素', 'ppm', 0, 5000, 0, 1000, 0, 4],
  ['N2', '窒素', '%', 70, 85, 76, 80, 1, 2],
  ['HUMIDITY', '湿度', '%RH', 0, 100, 30, 60, 0, 2],
  ['PRESSURE', '気圧', 'kPa', 95, 105, 99, 103, 1, 3],
  ['TEMP', '温度', '°C', 15, 30, 19, 26, 1, 2],
];
const LAMPS = ['RUN', 'STBY', 'REGN', 'FLT'],
  LK = ['g', 'a', 'b', 'r'];
const RGS = [
  ['隔離', 'ISOLATE'],
  ['加熱', 'HEAT'],
  ['真空排気', 'VACUUM'],
  ['冷却', 'COOL'],
  ['待機', 'READY'],
];
const SCX = [340, 445, 550, 655], // the scrubbers' centres along the header
  O2X = [770, 856];
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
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
    ),
  fT = (s, maxW, maxS) => FT(fit(s, z => FT(z), maxW, maxS));

/* An adaptive design space: 900 units on the short side, the long side following the window (clamped). X.restore()
   after. */
function space() {
  const a = W / H,
    land = a >= 1.05,
    dw = land ? clamp(900 * a, 1200, 2000) : 900,
    dh = land ? 900 : clamp(900 / a, 1100, 2000),
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return { dw, dh, land };
}
const M = 18;
/* the ribbon (rib), the middle (C) and the wings (L gases, R units); landscape: the wings a step lower than the
   middle; portrait: the ribbon in two rows, the middle full width, the wings side by side under it */
function geo({ dw, dh, land }) {
  if (land) {
    const rh = 86,
      top = M + rh + 20,
      bot = dh - M,
      gap = 22,
      cw = (dw - 2 * M) * 0.46,
      ww = (dw - 2 * M - cw - 2 * gap) / 2,
      step = 36;
    return {
      land,
      rib: { x: M, y: M, w: dw - 2 * M, h: rh },
      L: { x: M, y: top + step, w: ww, h: bot - top - step },
      C: { x: M + ww + gap, y: top, w: cw, h: bot - top },
      R: { x: dw - M - ww, y: top + step, w: ww, h: bot - top - step },
    };
  }
  const rh = 150,
    top = M + rh + 18,
    gap = 18,
    avail = dh - top - M - gap,
    ch = clamp(avail * 0.5, 380, 820),
    wy = top + ch + gap,
    ww = (dw - 2 * M - gap) / 2;
  return {
    land,
    rib: { x: M, y: M, w: dw - 2 * M, h: rh },
    C: { x: M, y: top, w: dw - 2 * M, h: ch },
    L: { x: M, y: wy, w: ww, h: dh - M - wy },
    R: { x: M + ww + gap, y: wy, w: ww, h: dh - M - wy },
  };
}
// the seven-segment figure with a decimal point: its width, and drawing it right-aligned at x
const sevW = (s, h) => {
  const [a, b = ''] = s.split('.'),
    w = n => (n ? n * h * 0.52 + (n - 1) * h * 0.14 : 0);
  return w(a.length) + (b ? h * 0.3 + w(b.length) : 0);
};
function sevenR(s, x, y, h, on, off) {
  const [a, b = ''] = s.split('.'),
    w = sevW(s, h);
  let px = x - w;
  seven(a, px, y, h, on, off);
  if (b) {
    px += sevW(a, h);
    X.fillStyle = on;
    X.fillRect(px + h * 0.08, y + h * 0.88, h * 0.12, h * 0.12);
    seven(b, px + h * 0.3, y, h, on, off);
  }
}

EV('lifesupport', { tv: 1.2, eoe: 1.1, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    fan = pin === 'fan' || (pin !== 'nominal' && chance(0.33)),
    sec = pick(['7-B', '3-A', '5-C', '2-D', '6-A', '4-B']),
    loop = ri(1, 4),
    sat = ri(0, 2), // the scrubber that saturates
    sby = 3, // the standby scrubber
    bad = ri(0, 1), // the fan that fails (one of the parallel pair)
    occ0 = ri(38, 46),
    lim0 = 60,
    loads = [0, 1, 2, 3].map(i => (i === sat ? 0.86 : i === sby ? 0 : rr(0.3, 0.62)));

  // ---- the timeline, in twos ----
  const qSat = Math.round(rr(1.5, 2.1) * SPS),
    qSw = qSat + ri(26, 30), // the switchover starts: the standby's dampers swing open
    qOpen = qSw + 4,
    qShut = qSw + 8, // the saturated one's dampers are shut
    qRg = qSw + 12,
    rgQ = [qRg, qRg + 6, qRg + 22, qRg + 38, qRg + 50], // ISOLATE, HEAT, VACUUM, COOL, READY
    qFan = fan ? qRg + ri(16, 24) : Infinity,
    qRed = fan ? qFan + 16 : Infinity,
    qLast = rgQ[4],
    QN = qLast + 44,
    DUR = (qLast + 28) / SPS;
  // the chain of states the ribbon shows
  const chain = [
    ['監視', 'MONITOR', '環境監視', 'ATMOSPHERE MONITOR', 'a', 0],
    ['飽和', 'SATURATED', '吸収材飽和', `SCRUBBER ${sat + 1} SATURATED`, 'r', qSat],
    ['切替', 'SWITCHOVER', '予備機切替', `STANDBY SCRUBBER ${sby + 1} IN`, 'b', qSw],
    ['再生', 'REGEN', '再生処理', 'BED REGENERATION', 'b', qRg],
    ...(fan
      ? [
          ['故障', 'FAN FAULT', '送風機故障', `FAN ${bad + 1} FAULT`, 'r', qFan],
          ['縮小', 'REDUCED', '区画縮小', 'REDUCED OCCUPANCY', 'r', qRed],
        ]
      : [['正常', 'NOMINAL', '環境正常', 'ATMOSPHERE NOMINAL', 'g', qLast]]),
  ];
  const stage = q => chain.reduce((k, c, i) => (q >= c[5] ? i : k), 0);

  // ---- the plant ----
  // a damper's swing: closed 0 → open 1 in three drawings on twos from q0 (or the reverse)
  const swing = (q, q0) => (q < q0 ? 0 : Math.min(1, (Math.floor((q - q0) / 2) + 1) / 3));
  const dampSat = q => 1 - swing(q, qOpen), // the saturated scrubber's dampers close after the standby's open
    dampSby = q => swing(q, qSw),
    damp = (i, q) => (i === sat ? dampSat(q) : i === sby ? dampSby(q) : 1);
  // fans: the failing one spins down over three drawings, the other picks up a little
  const fanSp = (k, q) => {
    if (q < qFan) return 1;
    const d = q - qFan;
    if (k === bad) return [0.6, 0.6, 0.25, 0.25][d] ?? 0;
    return k === 2 ? 0.6 : 1.12;
  };
  const flow = q => (fanSp(0, q) + fanSp(1, q)) / 2;
  // the regenerating bed: its load, temperature (°C) and pressure (kPa)
  const ease = (q, a, b) => {
    const f = clamp((q - a) / (b - a), 0, 1);
    return f * f * (3 - 2 * f);
  };
  const satLoad = q =>
      q < qSat
        ? 0.86 + (0.14 * q) / qSat
        : q < rgQ[1]
          ? 1
          : q < rgQ[2]
            ? 1 - 0.42 * ease(q, rgQ[1], rgQ[2])
            : q < rgQ[3]
              ? 0.58 - 0.54 * ease(q, rgQ[2], rgQ[3])
              : 0.04 * (1 - ease(q, rgQ[3], rgQ[4])),
    bedT = q =>
      q < rgQ[1]
        ? 24
        : q < rgQ[2]
          ? 24 + 156 * ease(q, rgQ[1], rgQ[2])
          : q < rgQ[3]
            ? 180 - 8 * ease(q, rgQ[2], rgQ[3])
            : 172 - 144 * ease(q, rgQ[3], rgQ[4]),
    bedP = q =>
      q < rgQ[2]
        ? 101.3
        : q < rgQ[3]
          ? 101.3 - 97.4 * ease(q, rgQ[2], rgQ[2] + 10)
          : 3.9 + 97.4 * ease(q, rgQ[3], rgQ[3] + 8);
  const load = (i, q) =>
    i === sat ? satLoad(q) : i === sby ? (q < qOpen ? 0 : (q - qOpen) * 0.0012) : loads[i] + q * 0.0006;
  // the units' lamps: [lit lamp, flashing]
  function lamp(u, q) {
    if (u < 4) {
      if (u === sat) return q < qSat ? [0, 0] : q < qShut ? [3, 1] : q < rgQ[4] ? [2, q < qShut + 12] : [1, 0];
      if (u === sby) return q < qOpen ? [1, 0] : [0, q < qOpen + 12];
      return [0, 0];
    }
    if (u === 4) return [0, 0];
    if (u === 5) return [1, 0];
    const k = u - 6;
    return k === bad && q >= qFan ? [3, q < qFan + 18] : [0, 0];
  }

  // ---- the gases ----
  const c0 = rr(560, 700),
    cPk = rr(2900, 3500),
    cFan = rr(1550, 1850),
    jit = (q, i, a) => 1 + a * (hash(q * 0.731 + i * 3.17) - 0.5);
  const co2raw = q => {
    if (q < qSat) return c0;
    if (q < qOpen) return c0 + (cPk - c0) * (1 - Math.exp(-(q - qSat) / 22));
    const v1 = c0 + (cPk - c0) * (1 - Math.exp(-(qOpen - qSat) / 22)),
      v = c0 * 1.08 + (v1 - c0 * 1.08) * Math.exp(-(q - qOpen) / 24);
    if (q < qFan) return v;
    const vf = c0 * 1.08 + (v1 - c0 * 1.08) * Math.exp(-(qFan - qOpen) / 24);
    return vf + (cFan - vf) * (1 - Math.exp(-(q - qFan) / 18));
  };
  const heat = q => (q < rgQ[1] ? 0 : q < rgQ[3] ? ease(q, rgQ[1], rgQ[2]) : 1 - ease(q, rgQ[3], rgQ[4]));
  function gas(i, q) {
    q -= q % 2; // the sensors report every other twos
    const c = co2raw(q),
      x = clamp((c - c0) / 2500, 0, 1),
      fd = q >= qFan ? 1 - Math.exp(-(q - qFan) / 20) : 0;
    switch (i) {
      case 0:
        return (20.9 - 0.25 * x - 0.3 * fd) * jit(q, 0, 0.002);
      case 1:
        return c * jit(q, 1, 0.012);
      case 2:
        return 78.08 * jit(q, 2, 0.0006);
      case 3:
        return (44 + 7 * x) * jit(q, 3, 0.01);
      case 4:
        return (101.3 - 0.35 * fd) * jit(q, 4, 0.0004);
      default:
        return (22.4 + 0.7 * heat(q)) * jit(q, 5, 0.003);
    }
  }
  const gasSt = (i, v) => {
    if (i === 1) return v >= 2500 ? ['ALARM', 'r'] : v >= 1000 ? ['HIGH', 'b'] : ['NORM', 'g'];
    const [, , , , , lo, hi] = GAS[i];
    return v < lo || v > hi ? ['OUT', 'b'] : ['NORM', 'g'];
  };
  // the occupancy: its limit halves at the reduction, and the count steps down to it
  const occ = q => (q < qRed ? occ0 : Math.max(lim0 / 2, occ0 - Math.floor((q - qRed) / 2))),
    lim = q => (q < qRed ? lim0 : lim0 / 2);

  // ---- the chevrons' travel: each channel's distance run, summed per twos so a held frame repeats ----
  const CH = {
    main: q => flow(q),
    f0: q => fanSp(0, q),
    f1: q => fanSp(1, q),
    mk: q => 0.4 * flow(q),
    o2: () => 0.5,
    vent: q => (q >= rgQ[2] && q < rgQ[3] ? 1.3 : 0),
  };
  [0, 1, 2, 3].forEach(i => (CH['s' + i] = q => flow(q) * (damp(i, q) >= 1 ? 1 : 0)));
  const travel = {};
  for (const k in CH) {
    const a = new Float32Array(QN + 1);
    let v = rr(0, SP);
    for (let q = 0; q <= QN; q++) a[q] = v += CH[k](q) * SP * 0.26;
    travel[k] = a;
  }
  const spun = [0, 1, 2].map(k => {
    const a = new Float32Array(QN + 1);
    let v = rr(0, TAU);
    for (let q = 0; q <= QN; q++) a[q] = v += fanSp(k, q) * 0.62;
    return a;
  });

  /* ---------- the layers ---------- */
  const mkLayer = () => ({ c: document.createElement('canvas'), k: '' });
  const stat = mkLayer(),
    dyn = mkLayer();
  function paintLayer(ly, key, fn) {
    const c = X.canvas;
    if (ly.c.width !== c.width || ly.c.height !== c.height) {
      ly.c.width = c.width;
      ly.c.height = c.height;
      ly.k = '';
    }
    if (ly.k !== key) {
      const g = ly.c.getContext('2d'),
        back = retarget(g, W, H);
      try {
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        fn();
      } finally {
        back();
      }
      ly.k = key;
    }
    return ly.c;
  }

  /* ---------- panels ---------- */
  const CUT = 34; // the wings' cut corner
  function panelPath(r, side) {
    X.beginPath();
    if (side === 'l') {
      X.moveTo(r.x, r.y);
      X.lineTo(r.x + r.w - CUT, r.y);
      X.lineTo(r.x + r.w, r.y + CUT);
      X.lineTo(r.x + r.w, r.y + r.h);
      X.lineTo(r.x, r.y + r.h);
    } else if (side === 'r') {
      X.moveTo(r.x + CUT, r.y);
      X.lineTo(r.x + r.w, r.y);
      X.lineTo(r.x + r.w, r.y + r.h);
      X.lineTo(r.x, r.y + r.h);
      X.lineTo(r.x, r.y + CUT);
    } else X.rect(r.x, r.y, r.w, r.h);
    X.closePath();
  }
  const PH = 30; // a title plate's height
  // a panel: the wings a flat colour field, the middle black glass; the title plate on its inner edge (centred on the
  // middle): the kanji knocked out of a solid block, the English beside it
  function panel(r, side, j, e, field) {
    panelPath(r, side);
    X.fillStyle = '#000';
    X.fill();
    if (field) {
      X.fillStyle = A('a', 0.11);
      X.fill();
    }
    X.strokeStyle = A('a');
    X.lineWidth = 2.5;
    X.stroke();
    const jf = FM(PH * 0.66),
      ef = FB(PH * 0.5, 900),
      jw = MW(j, jf) + PH * 0.6,
      ew = MW(e, ef) * 0.9 + PH * 0.6,
      w = jw + ew,
      y = r.y + (side === 'c' ? 10 : 10),
      x = side === 'c' ? r.x + (r.w - w) / 2 : side === 'l' ? r.x + r.w - CUT - 12 - w : r.x + CUT + 12;
    FR(x, y, jw, PH, A('a'));
    TS(j, x + jw / 2, y + PH * 0.56, jf, '#000', 0.5, 'center', 'middle');
    FR(x + jw, y, ew, PH, '#000');
    SR(x + jw + 0.75, y + 0.75, ew - 1.5, PH - 1.5, A('a'), 1.5);
    T(e, x + jw + ew / 2, y + PH * 0.56, ef, A('a'), 'center', 'middle', 0.9);
    return y + PH;
  }
  // a sub-title rule inside a panel
  function rule(x, y, w, s, j) {
    const f = FB(15, 900),
      jf = FM(14);
    T(s, x, y, f, A('a'), 'left', 'middle', 0.9);
    const sw = MW(s, f) * 0.9 + 8;
    T(j, x + sw, y, jf, A('a', 0.75), 'left', 'middle');
    const jw = MW(j, jf) + 10;
    FR(x + sw + jw, y - 0.75, w - sw - jw, 1.5, A('a', 0.5));
  }

  /* ---------- the middle: the loop ---------- */
  /* the schematic's placing and the figures strip's four cells: a row along the bottom, or, in a panel much wider
     than the schematic (a tablet held upright), a column down its right side */
  const SK = [0.32, 0.25, 0.22, 0.21];
  function cGeo(g) {
    const { C } = g,
      y0 = C.y + PH + 20,
      side = (C.w - 32) / Math.max(1, C.h - PH - 40) > (SW / SH) * 1.4,
      sh = side ? 0 : clamp(C.h * 0.085, 42, 70),
      cw = side ? clamp(C.w * 0.22, 130, 260) : 0,
      x0 = C.x + 16,
      x1 = C.x + C.w - 16 - (side ? cw + 16 : 0),
      y1 = C.y + C.h - (side ? 16 : sh + 22),
      sc = Math.max(0.05, Math.min((x1 - x0) / SW, (y1 - y0) / SH)),
      cells = [];
    if (side) {
      const ch = Math.min(80, (y1 - y0 - 24) / 4);
      for (let i = 0; i < 4; i++) cells.push({ x: x1 + 16, y: y0 + i * (ch + 8), w: cw, h: ch });
    } else {
      let sx = C.x + 16;
      for (let i = 0; i < 4; i++) {
        const w = (C.w - 32) * SK[i];
        cells.push({ x: sx, y: C.y + C.h - sh - 12, w: w - 8, h: sh });
        sx += w;
      }
    }
    return { sc, ox: x0 + (x1 - x0 - SW * sc) / 2, oy: y0 + (y1 - y0 - SH * sc) / 2, cells };
  }
  // the ducts: [channel, colour, points]; chevrons run from the first point to the last
  const DUCTS = [
    [
      'main',
      'a',
      [
        [220, 75],
        [150, 75],
        [150, 330],
      ],
    ],
    [
      'mk',
      'c',
      [
        [0, 250],
        [150, 250],
      ],
    ],
    [
      'f0',
      'a',
      [
        [150, 330],
        [110, 330],
        [110, 640],
        [150, 640],
      ],
    ],
    [
      'f1',
      'a',
      [
        [150, 330],
        [190, 330],
        [190, 640],
        [150, 640],
      ],
    ],
    [
      'main',
      'a',
      [
        [150, 640],
        [150, 700],
        [SCX[3], 700],
      ],
    ],
    ...SCX.map((x, i) => [
      's' + i,
      'a',
      [
        [x, 700],
        [x, 640],
      ],
    ]),
    ...SCX.map((x, i) => [
      's' + i,
      'g',
      [
        [x, 400],
        [x, 300],
      ],
    ]),
    [
      'main',
      'g',
      [
        [SCX[0], 300],
        [940, 300],
        [940, 75],
        [760, 75],
      ],
    ],
  ];
  const PIPES = O2X.map((x, i) => [
    'o2',
    'c',
    [
      [x, 384],
      [x, 300],
    ],
    i,
  ]);
  const VENT = [
    ...SCX.map(x => [
      [x + 28, 640],
      [x + 28, 790],
    ]),
    [
      [SCX[0] + 28, 790],
      [SW, 790],
    ],
  ];
  function cStatic(g) {
    const { C } = g,
      cg = cGeo(g),
      { sc, ox, oy } = cg,
      P = (x, y) => [ox + x * sc, oy + y * sc],
      U = v => v * sc;
    // the vent line first, so the header crosses over it
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = Math.max(1, U(6));
    X.setLineDash([U(10), U(6)]);
    X.beginPath();
    for (const pts of VENT) pts.forEach(([x, y], i) => (i ? X.lineTo(...P(x, y)) : X.moveTo(...P(x, y))));
    X.stroke();
    X.setLineDash([]);
    // the ducts: an outline, then black inside, all joined
    const run = (list, w) => {
      X.lineWidth = U(w);
      X.lineJoin = 'miter';
      X.lineCap = 'square';
      X.beginPath();
      for (const [, , pts] of list) pts.forEach(([x, y], i) => (i ? X.lineTo(...P(x, y)) : X.moveTo(...P(x, y))));
      X.stroke();
    };
    X.strokeStyle = A('a');
    run(DUCTS, DW);
    run(PIPES, 16);
    X.strokeStyle = '#000';
    run(DUCTS, DW - 7);
    run(PIPES, 10);
    X.lineCap = 'butt';
    const lf = z => FB(Math.max(5, U(z)), 900),
      cf = z => FC(Math.max(5, U(z)), 700),
      jf = z => FM(Math.max(5, U(z)));
    // the sector
    {
      const [x, y] = P(220, 20),
        w = U(540),
        h = U(110);
      FR(x, y, w, h, A('a', 0.12));
      SR(x + U(2), y + U(2), w - U(4), h - U(4), A('a'), Math.max(1.5, U(5)));
      TS('区画 ' + sec, x + U(18), y + U(42), jf(38), A('a'), 0.4, 'left', 'middle');
      T(`SECTOR ${sec}  //  HABITAT`, x + U(18), y + U(86), cf(22), A('a', 0.85), 'left', 'middle');
    }
    // the intake louvre and its damper's label
    {
      const [x, y] = P(0, 250);
      X.strokeStyle = A('a');
      X.lineWidth = Math.max(1, U(3));
      for (let k = -2; k <= 2; k++) L(x, y + U(k * 9 - 4), x + U(14), y + U(k * 9 + 4));
      T('INTAKE', x, y - U(30), lf(21), A('c'), 'left', 'bottom', 0.9);
      T('外気取入', x, y + U(30), jf(18), A('c', 0.8), 'left', 'top');
    }
    T('RETURN', ...P(128, 150), lf(20), A('a', 0.85), 'right', 'middle', 0.9);
    T('還気', ...P(128, 176), jf(18), A('a', 0.7), 'right', 'middle');
    T('SUPPLY  給気', ...P(880, 276), FX0('給気', U(19)), A('g', 0.85), 'right', 'bottom');
    // the fans' housings
    [
      [110, 485],
      [190, 485],
      [940, 165],
    ].forEach(([x, y], k) => {
      const [cx, cy] = P(x, y);
      X.fillStyle = '#000';
      X.beginPath();
      X.arc(cx, cy, U(36), 0, TAU);
      X.fill();
      X.strokeStyle = A('a');
      X.lineWidth = Math.max(1.5, U(4));
      X.stroke();
      const lx = k === 1 ? cx + U(44) : cx - U(44),
        al = k === 1 ? 'left' : 'right';
      T(`FAN ${k + 1}`, lx, cy - U(11), lf(20), A('a'), al, 'middle', 0.9);
      T('送風機', lx, cy + U(14), jf(16), A('a', 0.7), al, 'middle');
    });
    // the scrubbers: canisters with their slabs' outlines and names
    SCX.forEach((x, i) => {
      const [cx, cy] = P(x - 40, 400),
        w = U(80),
        h = U(240);
      FR(cx, cy, w, h, '#000');
      SR(cx, cy, w, h, A('a'), Math.max(1.5, U(5)));
      T('SCR', cx + w / 2, cy + U(16), lf(17), A('a', 0.8), 'center', 'middle', 0.9);
      T(String(i + 1), cx + w / 2, cy + U(40), lf(30), A('a'), 'center', 'middle');
      X.strokeStyle = A('a', 0.25);
      X.lineWidth = 1;
      for (let k = 0; k < 8; k++) {
        const [sx, sy] = P(x - 32, 626 - (k + 1) * 21);
        X.strokeRect(sx, sy, U(64), U(18));
      }
    });
    T('CO2 SCRUBBERS', ...P(497, 228), lf(24), A('a', 0.9), 'center', 'bottom', 0.9);
    T('二酸化炭素除去装置', ...P(497, 236), jf(18), A('a', 0.7), 'center', 'top');
    // the vent's end
    T('VENT', ...P(SW, 772), lf(20), A('b'), 'right', 'bottom', 0.9);
    T('船外排気', ...P(SW, 808), jf(17), A('b', 0.8), 'right', 'top');
    // the oxygen generators: cells of plates
    O2X.forEach((x, i) => {
      const [gx, gy] = P(x - 32, 384),
        w = U(64),
        h = U(124);
      FR(gx, gy, w, h, '#000');
      SR(gx, gy, w, h, A('c'), Math.max(1.5, U(4)));
      X.strokeStyle = A('c', 0.45);
      X.lineWidth = Math.max(1, U(2));
      for (let k = 1; k < 6; k++) L(gx + (w * k) / 6, gy + U(40), gx + (w * k) / 6, gy + h - U(10));
      T(`O2-${'AB'[i]}`, gx + w / 2, gy + U(20), lf(19), A('c'), 'center', 'middle', 0.9);
    });
    T('酸素発生装置', ...P(813, 524), jf(17), A('c', 0.75), 'center', 'top');
    // the humidifier on the supply riser
    {
      const [hx, hy] = P(908, 228),
        w = U(64),
        h = U(52);
      FR(hx, hy, w, h, '#000');
      SR(hx, hy, w, h, A('c'), Math.max(1.5, U(4)));
      T('HUM', hx - U(8), hy + h / 2, lf(19), A('c'), 'right', 'middle', 0.9);
    }
    // sensors: CO2 on the return, O2 on the supply (their figures are live)
    [
      [150, 190, 'CO2', 1],
      [940, 108, 'O2', -1],
    ].forEach(([x, y, n, d]) => {
      const [sx, sy] = P(x, y);
      X.strokeStyle = A('w', 0.8);
      X.lineWidth = Math.max(1, U(2.5));
      L(sx + d * U(13), sy, sx + d * U(60), sy);
      X.beginPath();
      X.arc(sx, sy, U(9), 0, TAU);
      X.stroke();
    });
    // the figures strip
    [
      ['LOOP FLOW', '循環風量'],
      ['FAN SPEED', '回転数'],
      ['SCRUBBERS', '稼働'],
      ['LOOP ΔP', '差圧'],
    ].forEach(([e, j], i) => {
      const { x, y, w, h } = cg.cells[i];
      SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.6), 1.5);
      T(e, x + 8, y + h * 0.24, fB(e, w * 0.6, h * 0.22), A('a'), 'left', 'middle', 0.9);
      T(j, x + w - 8, y + h * 0.24, FM(Math.min(h * 0.2, 14)), A('a', 0.7), 'right', 'middle');
    });
  }
  // chevrons along a polyline, travelled d units, every SP; colour by what the duct carries
  function chevs(pts, d, P, U, sz) {
    let base = 0;
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, ay] = pts[s],
        [bx, by] = pts[s + 1],
        len = Math.hypot(bx - ax, by - ay),
        ux = (bx - ax) / len,
        uy = (by - ay) / len;
      for (let t = (((d - base) % SP) + SP) % SP; t < len - 4; t += SP) {
        if (t < 6) continue;
        const cx = ax + ux * t,
          cy = ay + uy * t,
          [px, py] = P(cx, cy),
          a = U(sz * 0.5),
          b = U(sz * 0.45);
        // a ">" in the flow's direction: tip ahead, two tails behind
        X.moveTo(px + ux * a, py + uy * a);
        X.lineTo(px - ux * a - uy * b, py - uy * a + ux * b);
        X.lineTo(px - ux * a * 0.2, py - uy * a * 0.2);
        X.lineTo(px - ux * a + uy * b, py - uy * a - ux * b);
        X.closePath();
      }
      base += len;
    }
  }
  function cDyn(g, q) {
    const cg = cGeo(g),
      { sc, ox, oy } = cg,
      P = (x, y) => [ox + x * sc, oy + y * sc],
      U = v => v * sc,
      lf = z => FB(Math.max(5, U(z)), 900);
    // the chevrons, one path per colour
    const byK = {};
    for (const [ch, k, pts] of [...DUCTS, ...PIPES]) {
      if (ch === 'o2' && pts[0][0] === O2X[1]) continue; // O2-B stands by
      if (CH[ch](q) <= 0) continue;
      (byK[k] = byK[k] || []).push([pts, travel[ch][q], ch === 'o2' ? 12 : 20]);
    }
    if (CH.vent(q) > 0) byK.vent = VENT.map(p => [p, travel.vent[q], 13]);
    for (const k in byK) {
      X.beginPath();
      for (const [pts, d, sz] of byK[k]) chevs(pts, d, P, U, sz);
      X.fillStyle = k === 'vent' ? A('b') : A(k);
      X.fill();
    }
    // the dampers: a blade across the duct, swinging over three drawings
    const blade = (x, y, open, vert, k) => {
      const [px, py] = P(x, y),
        a = (vert ? Math.PI / 2 : 0) + (1 - open) * (Math.PI / 2),
        r = U(DW * 0.5 - 2);
      X.strokeStyle = A(k);
      X.lineWidth = Math.max(1.5, U(5));
      L(px - Math.cos(a) * r, py - Math.sin(a) * r, px + Math.cos(a) * r, py + Math.sin(a) * r);
      X.fillStyle = A('w');
      X.fillRect(px - U(3), py - U(3), U(6), U(6));
    };
    SCX.forEach((x, i) => {
      const o = damp(i, q),
        k = o >= 1 ? 'g' : o <= 0 ? 'r' : 'w';
      blade(x, 670, o, true, k);
      blade(x, 350, o, true, k);
    });
    blade(70, 250, 1, false, 'g');
    // the fans' blades on twos; a stopped fan red with FAULT on it
    [
      [110, 485],
      [190, 485],
      [940, 165],
    ].forEach(([x, y], k) => {
      const [cx, cy] = P(x, y),
        sp = fanSp(k, q),
        a0 = spun[k][q],
        dead = sp <= 0,
        c = dead ? A('r') : A('a');
      X.fillStyle = c;
      X.beginPath();
      for (let b = 0; b < 3; b++) {
        const a = a0 + (b * TAU) / 3;
        X.moveTo(cx, cy);
        X.arc(cx, cy, U(30), a, a + 0.75);
        X.closePath();
      }
      X.fill();
      X.fillStyle = '#000';
      X.beginPath();
      X.arc(cx, cy, U(6), 0, TAU);
      X.fill();
      if (k === bad && q >= qFan) {
        X.strokeStyle = A('r');
        X.lineWidth = Math.max(2, U(5));
        X.beginPath();
        X.arc(cx, cy, U(36), 0, TAU);
        X.stroke();
        if (q - qFan > 12 || hold(q - qFan)) {
          const s = 'FAULT',
            f = lf(19),
            w = MW(s, f) * 0.9 + U(12),
            tx = k === 1 ? cx + U(42) : cx - U(42) - w;
          FR(tx, cy + U(28), w, U(28), A('r'));
          T(s, tx + w / 2, cy + U(43), f, '#000', 'center', 'middle', 0.9);
        }
      }
    });
    // the beds: slabs lit from the inlet up by their load; saturated red; regenerating, the heater's coil
    SCX.forEach((x, i) => {
      const ld = load(i, q),
        n = Math.round(clamp(ld, 0, 1) * 8),
        rg = i === sat && q >= qShut && q < rgQ[4],
        k = rg ? 'b' : ld >= 0.98 ? 'r' : 'a';
      X.fillStyle = A(k, rg ? 0.85 : 0.7);
      for (let s = 0; s < n; s++) {
        const [sx, sy] = P(x - 31, 627 - (s + 1) * 21);
        X.fillRect(sx, sy, U(62), U(16));
      }
      if (i === sat && q >= qSat && q < qShut && hold(q - qSat)) {
        const [bx, by] = P(x - 40, 400);
        SR(bx - U(7), by - U(7), U(94), U(254), A('r'), Math.max(1.5, U(5)));
      }
      if (rg && q >= rgQ[1] && q < rgQ[3]) {
        // the coil, drawn on twos as it heats
        X.strokeStyle = A('r');
        X.lineWidth = Math.max(1.5, U(4));
        X.beginPath();
        for (let s = 0; s <= 10; s++) {
          const [px, py] = P(x + (s % 2 ? 24 : -24), 450 + s * 17);
          s ? X.lineTo(px, py) : X.moveTo(px, py);
        }
        X.stroke();
      }
      // the vent's valve: open (solid) only for the bed being pumped down
      const [vx, vy] = P(x + 28, 760),
        open = rg && q >= rgQ[2] && q < rgQ[3],
        r = U(9);
      X.fillStyle = open ? A('b') : '#000';
      X.strokeStyle = open ? A('b') : A('a', 0.55);
      X.lineWidth = Math.max(1, U(2.5));
      X.beginPath();
      X.moveTo(vx - r, vy - r * 0.8);
      X.lineTo(vx + r, vy + r * 0.8);
      X.lineTo(vx + r, vy - r * 0.8);
      X.lineTo(vx - r, vy + r * 0.8);
      X.closePath();
      X.fill();
      X.stroke();
    });
    // the humidifier's drops, stepping down on twos
    {
      X.fillStyle = A('c');
      for (let k = 0; k < 3; k++) {
        const [dx, dy] = P(922 + k * 18, 238 + ((q * 4 + k * 13) % 30));
        X.fillRect(dx, dy, U(5), U(8));
      }
    }
    // the sensors' figures
    const co2 = gas(1, q),
      o2 = gas(0, q),
      [, ck] = gasSt(1, co2);
    {
      const [sx, sy] = P(210, 190),
        s = `CO2 ${Math.round(co2)}`,
        f = FT(Math.max(5, U(24)));
      T(s, sx, sy, f, A(ck), 'left', 'middle');
      const [ox2, oy2] = P(872, 108);
      T(`O2 ${o2.toFixed(1)}%`, ox2, oy2, f, A('c'), 'right', 'middle');
    }
    // the sector: its occupancy; reduced, outlined red with the tag
    {
      const [x, y] = P(220, 20),
        w = U(540),
        h = U(110),
        o = occ(q),
        l = lim(q),
        red = q >= qRed,
        f = FB(Math.max(6, U(40)), 900),
        s = `${pad(o)}/${l}`;
      if (red && (q - qRed > 12 || hold(q - qRed)))
        SR(x - U(6), y - U(6), w + U(12), h + U(12), A('r'), Math.max(2, U(6)));
      T('OCC', x + w - U(18) - MW(s, f) * 0.9 - U(10), y + U(50), lf(19), A('a', 0.85), 'right', 'middle', 0.9);
      T(s, x + w - U(18), y + U(50), f, A(red ? 'r' : 'a'), 'right', 'middle', 0.9);
      if (red) {
        const tg = '区画縮小 REDUCED',
          tf = FX0(tg, U(20)),
          tw = MW(tg, tf) + U(16);
        FR(x + w - tw - U(12), y + h - U(36), tw, U(28), A('r'));
        T(tg, x + w - tw / 2 - U(12), y + h - U(22), tf, '#000', 'center', 'middle');
      }
    }
    // the figures strip
    const F = flow(q),
      on = [0, 1, 2, 3].filter(i => damp(i, q) >= 1 && !(i === sat && q >= qSat)).length,
      vals = [
        [`${Math.round(2480 * F * jit(q - (q % 2), 7, 0.01)).toLocaleString('en-US')} m³/h`, F < 0.8 ? 'r' : 'w'],
        [`${Math.round(1420 * fanSp(0, q))} / ${Math.round(1420 * fanSp(1, q))} rpm`, q >= qFan ? 'r' : 'w'],
        [`${on} / 4`, on < 3 ? 'b' : 'w'],
        [`${Math.round(412 * F * F * jit(q - (q % 2), 8, 0.02))} Pa`, 'w'],
      ];
    vals.forEach(([v, kk], i) => {
      const { x, y, w, h } = cg.cells[i];
      T(v, x + w - 8, y + h * 0.68, fT(v, w - 16, h * 0.42), A(kk), 'right', 'middle');
    });
  }
  const FX0 = (s, z) => (/[　-ヿ㐀-鿿]/.test(s) ? FM(z, 900) : FB(z, 900));

  /* ---------- the left wing: the gases ---------- */
  function lRows(g) {
    const { L: r } = g,
      y0 = r.y + PH + 22,
      h = (r.y + r.h - 10 - y0) / GAS.length;
    return GAS.map((_, i) => ({ x: r.x + 16, y: y0 + i * h, w: r.w - 32, h }));
  }
  const bar = r => ({ x: r.x + r.w * 0.34, y: r.y + r.h * 0.66, w: r.w * 0.66, h: r.h * 0.17 });
  function lStatic(g) {
    lRows(g).forEach((r, i) => {
      const [n, j, u, lo, hi, nlo, nhi] = GAS[i],
        lw = r.w * 0.32;
      T(n, r.x, r.y + r.h * 0.3, fB(n, lw, r.h * 0.3, 900, 0.88), A('a'), 'left', 'middle', 0.88);
      T(j, r.x, r.y + r.h * 0.58, fM(j, lw * 0.75, r.h * 0.18), A('a', 0.75), 'left', 'middle');
      T(u, r.x + r.w, r.y + r.h * 0.66 - 4, fC(u, r.w * 0.1, r.h * 0.15), A('a', 0.75), 'right', 'bottom');
      // the bar's empty segments and its normal band under it
      const b = bar(r),
        sw = b.w / NSEG;
      X.strokeStyle = A('a', 0.25);
      X.lineWidth = 1;
      for (let k = 0; k < NSEG; k++)
        X.strokeRect(
          Math.round(b.x + k * sw) + 0.5,
          Math.round(b.y) + 0.5,
          Math.max(1, Math.round(sw - 2)),
          Math.round(b.h)
        );
      const nx0 = b.x + ((nlo - lo) / (hi - lo)) * b.w,
        nx1 = b.x + ((nhi - lo) / (hi - lo)) * b.w,
        ny = b.y + b.h + 5;
      FR(nx0, ny, nx1 - nx0, 3, A('g', 0.8));
      FR(nx0, ny - 3, 2, 6, A('g', 0.8));
      FR(nx1 - 2, ny - 3, 2, 6, A('g', 0.8));
      const sf = FT(Math.min(12, r.h * 0.11));
      T(String(lo), b.x, ny + 4, sf, A('a', 0.65), 'left', 'top');
      T(String(hi), b.x + b.w, ny + 4, sf, A('a', 0.65), 'right', 'top');
      if (i === 1) {
        // the CO2 alarm level
        const ax = b.x + (2500 / 5000) * b.w;
        FR(ax - 1, b.y - 4, 2, b.h + 8, A('r'));
        T('ALM', ax + 3, ny + 4, sf, A('r'), 'left', 'top');
      }
      if (i < GAS.length - 1) FR(r.x, r.y + r.h - 1, r.w, 1, A('a', 0.25));
    });
  }
  function lDyn(g, q) {
    lRows(g).forEach((r, i) => {
      const [, , , lo, hi, , , dec, dig] = GAS[i],
        v = gas(i, q),
        [w, k] = gasSt(i, v),
        s = v
          .toFixed(dec)
          .padStart(dig + (dec ? dec + 1 : 0), i === 1 ? '0' : ' ')
          .trimStart(),
        sh = Math.min(r.h * 0.4, (r.w * 0.56) / Math.max(2, s.length * 0.66)),
        flashing = k === 'r';
      sevenR(s, r.x + r.w - r.w * 0.1, r.y + r.h * 0.1, sh, A(k === 'g' ? 'w' : k), A('a', 0.07));
      // the chip under the name
      const cw = r.w * 0.2,
        ch = r.h * 0.17,
        cy = r.y + r.h * 0.72,
        solid = k !== 'g' && (!flashing || hold(q));
      FR(r.x, cy, cw, ch, solid ? A(k) : '#000');
      SR(r.x + 0.75, cy + 0.75, cw - 1.5, ch - 1.5, A(k), 1.5);
      T(w, r.x + cw / 2, cy + ch * 0.55, fB(w, cw * 0.8, ch * 0.7), solid ? '#000' : A(k), 'center', 'middle');
      // the bar
      const b = bar(r),
        sw = b.w / NSEG,
        n = Math.round(clamp((v - lo) / (hi - lo), 0, 1) * NSEG);
      for (let j = 0; j < n; j++) {
        const sv = lo + ((j + 0.5) / NSEG) * (hi - lo),
          kk = i === 1 ? (sv >= 2500 ? 'r' : sv >= 1000 ? 'b' : 'g') : k;
        X.fillStyle = A(kk);
        X.fillRect(
          Math.round(b.x + j * sw) + 1,
          Math.round(b.y) + 1,
          Math.max(1, Math.round(sw - 2)) - 1,
          Math.round(b.h) - 1
        );
      }
    });
  }

  /* ---------- the right wing: the units and the regeneration ---------- */
  const UNITS = [
    ...[0, 1, 2, 3].map(i => [`SCRUBBER ${i + 1}`, '除去']),
    ['O2 GEN A', '酸素'],
    ['O2 GEN B', '酸素'],
    ...[0, 1, 2].map(i => [`FAN ${i + 1}`, '送風']),
  ];
  function rGeo(g) {
    const { R: r } = g,
      y0 = r.y + PH + 22,
      x = r.x + 16,
      w = r.w - 32,
      uh = (r.y + r.h - 14 - y0) * 0.56,
      hh = 22,
      rh = (uh - hh) / UNITS.length,
      ry = y0 + uh + 14,
      gh = r.y + r.h - 12 - ry - 26,
      gr = gh / RGS.length;
    return {
      x,
      w,
      y0,
      hh,
      rh,
      ry,
      gr,
      gy: ry + 26,
      nw: w * 0.35,
      lx: x + w * 0.37,
      lw: w * 0.105,
      bx: x + w * 0.8,
      bw: w * 0.2,
    };
  }
  function rStatic(g) {
    const r = rGeo(g),
      f = FC(14, 700);
    T('UNIT', r.x, r.y0 + r.hh / 2, f, A('a', 0.85), 'left', 'middle');
    LAMPS.forEach((s, i) =>
      T(s, r.lx + i * r.lw + r.lw / 2 - 2, r.y0 + r.hh / 2, f, A(LK[i], 0.85), 'center', 'middle')
    );
    T('LOAD', r.bx, r.y0 + r.hh / 2, f, A('a', 0.85), 'left', 'middle');
    FR(r.x, r.y0 + r.hh, r.w, 1.5, A('a', 0.55));
    UNITS.forEach(([n, j], u) => {
      const y = r.y0 + r.hh + 2 + u * r.rh,
        ym = y + r.rh / 2,
        nf = fB('SCRUBBER 4', r.nw * 0.74, r.rh * 0.5, 900, 0.88);
      T(n, r.x, ym, nf, A('a'), 'left', 'middle', 0.88);
      T(j, r.x + r.nw, ym, FM(Math.min(r.rh * 0.4, 14)), A('a', 0.6), 'right', 'middle');
      LAMPS.forEach((_, i) =>
        SR(r.lx + i * r.lw + 0.5, y + r.rh * 0.16 + 0.5, r.lw - 5, r.rh * 0.68 - 1, A(LK[i], 0.3), 1)
      );
      SR(r.bx + 0.5, y + r.rh * 0.3 + 0.5, r.bw - 1, r.rh * 0.4 - 1, A('a', 0.35), 1);
      if (u === 3 || u === 5) FR(r.x, y + r.rh - 0.5, r.w, 1, A('a', 0.3));
    });
    rule(r.x, r.ry + 8, r.w, `REGEN CYCLE // SCR-${sat + 1}`, '再生');
    RGS.forEach(([j, e], i) => {
      const y = r.gy + i * r.gr,
        nb = Math.min(r.gr * 0.7, 30);
      SR(r.x + 0.75, y + (r.gr - nb) / 2 + 0.75, nb - 1.5, nb - 1.5, A('a', 0.5), 1.5);
      T(String(i + 1), r.x + nb / 2, y + r.gr / 2, FB(nb * 0.6, 900), A('a', 0.5), 'center', 'middle');
      T(j, r.x + nb + 10, y + r.gr * 0.36, fM(j, r.w * 0.26, r.gr * 0.32), A('a', 0.7), 'left', 'middle');
      T(
        e,
        r.x + nb + 10,
        y + r.gr * 0.74,
        fB(e, r.w * 0.26, r.gr * 0.24, 900, 0.9),
        A('a', 0.7),
        'left',
        'middle',
        0.9
      );
      if (i < RGS.length - 1) {
        // the connector down to the next step
        FR(r.x + nb / 2 - 1, y + (r.gr + nb) / 2, 2, r.gr - nb, A('a', 0.35));
      }
    });
  }
  function rDyn(g, q) {
    const r = rGeo(g);
    UNITS.forEach((_, u) => {
      const y = r.y0 + r.hh + 2 + u * r.rh,
        [li, fl] = lamp(u, q),
        on = !fl || hold(q);
      if (on) {
        FR(r.lx + li * r.lw, y + r.rh * 0.16, r.lw - 4, r.rh * 0.68, A(LK[li]));
        T(
          LAMPS[li],
          r.lx + li * r.lw + (r.lw - 4) / 2,
          y + r.rh * 0.52,
          fB(LAMPS[li], r.lw * 0.74, r.rh * 0.42, 900, 0.88),
          '#000',
          'center',
          'middle',
          0.88
        );
      }
      // the load: a scrubber's bed, a generator's output, a fan's speed
      const v =
          u < 4
            ? load(u, q)
            : u === 4
              ? 0.62 + 0.04 * (hash(Math.floor(q / 4)) - 0.5)
              : u === 5
                ? 0
                : fanSp(u - 6, q) * 0.86,
        k = u < 4 ? (u === sat && q >= qShut ? 'b' : v >= 0.98 ? 'r' : v > 0.75 ? 'b' : 'a') : li === 3 ? 'r' : 'g',
        bw = (r.bw - 4) * clamp(v, 0, 1);
      if (bw > 0) FR(r.bx + 2, y + r.rh * 0.3 + 2, bw, r.rh * 0.4 - 4, A(k));
    });
    // the regeneration steps: done in green, the current lit, its figure at the right
    RGS.forEach((_, i) => {
      const y = r.gy + i * r.gr,
        a = rgQ[i],
        b = i < 4 ? rgQ[i + 1] : Infinity,
        nb = Math.min(r.gr * 0.7, 30),
        by = y + (r.gr - nb) / 2,
        cur = q >= a && q < b,
        done = q >= b,
        k = done ? 'g' : cur ? (i === 4 ? 'g' : 'b') : null;
      if (k) {
        const solid = cur ? q - a >= 6 || hold(q - a) : true;
        FR(r.x, by, nb, nb, solid ? A(k) : '#000');
        SR(r.x + 0.75, by + 0.75, nb - 1.5, nb - 1.5, A(k), 1.5);
        T(String(i + 1), r.x + nb / 2, y + r.gr / 2, FB(nb * 0.6, 900), solid ? '#000' : A(k), 'center', 'middle');
        const [j, e] = RGS[i];
        T(j, r.x + nb + 10, y + r.gr * 0.36, fM(j, r.w * 0.26, r.gr * 0.32), A(k), 'left', 'middle');
        T(e, r.x + nb + 10, y + r.gr * 0.74, fB(e, r.w * 0.26, r.gr * 0.24, 900, 0.9), A(k), 'left', 'middle', 0.9);
      }
      // the step's progress bar and figure
      const px = r.x + r.w * 0.42,
        pw = r.w * 0.24,
        p = cur && i < 4 ? clamp((q - a) / (b - a), 0, 1) : done ? 1 : 0,
        ns = 8,
        sw = pw / ns;
      for (let s = 0; s < ns; s++)
        FR(px + s * sw, y + r.gr * 0.38, sw - 2, r.gr * 0.24, s < Math.round(p * ns) ? A(k || 'a') : A('a', 0.14));
      const qv = cur ? q : done ? b : a,
        fig =
          i === 0
            ? `DAMPERS ${q >= qShut ? 2 : 0}/2`
            : i === 1 || i === 3
              ? `${Math.round(bedT(qv))} °C`
              : i === 2
                ? `${bedP(qv).toFixed(1)} kPa`
                : `BED ${pad(Math.round(satLoad(qv) * 100), 3)}%`,
        fk = k ? (k === 'b' ? 'w' : k) : 'a';
      T(fig, r.x + r.w, y + r.gr * 0.5, fT(fig, r.w * 0.3, r.gr * 0.4), A(fk, k ? 1 : 0.4), 'right', 'middle');
    });
  }

  /* ---------- the ribbon ---------- */
  function ribGeo(g) {
    const { rib: b, land } = g;
    if (land) {
      const tw = Math.min(b.w * 0.2, 330),
        ow = Math.min(b.w * 0.15, 230);
      return {
        T: { x: b.x, y: b.y, w: tw, h: b.h },
        O: { x: b.x + b.w - ow, y: b.y, w: ow, h: b.h },
        K: { x: b.x + tw + 16, y: b.y + 6, w: b.w - tw - ow - 32, h: b.h - 12 },
      };
    }
    const h1 = b.h * 0.5,
      ow = b.w * 0.36;
    return {
      T: { x: b.x, y: b.y, w: b.w - ow - 12, h: h1 },
      O: { x: b.x + b.w - ow, y: b.y, w: ow, h: h1 },
      K: { x: b.x, y: b.y + h1 + 10, w: b.w, h: b.h - h1 - 10 },
    };
  }
  function ribStatic(g) {
    const { T: t, O: o } = ribGeo(g),
      j = '生命維持装置',
      e = 'LIFE SUPPORT',
      sub = `ENVIRONMENTAL CONTROL // AIR LOOP ${loop}`;
    // the title plate: the kanji knocked out of the solid block, the English under it
    FR(t.x, t.y, t.w, t.h, A('a'));
    const jf = fM(j, t.w - 24, t.h * 0.5);
    TS(j, t.x + 12, t.y + t.h * 0.36, jf, '#000', 0.6, 'left', 'middle');
    const ef = fB(e, (t.w - 24) * 0.5, t.h * 0.24, 900, 0.88);
    T(e, t.x + 12, t.y + t.h * 0.8, ef, '#000', 'left', 'middle', 0.88);
    const ew = MW(e, ef) * 0.88 + 10;
    T(sub, t.x + 12 + ew, t.y + t.h * 0.8, fC(sub, t.w - 24 - ew, t.h * 0.15), '#000', 'left', 'middle');
    // the occupancy plate's frame and labels
    FR(o.x, o.y, o.w, o.h, '#000');
    SR(o.x + 1.25, o.y + 1.25, o.w - 2.5, o.h - 2.5, A('a'), 2.5);
    T('在室', o.x + 12, o.y + o.h * 0.3, FM(Math.min(o.h * 0.24, 20)), A('a'), 'left', 'middle');
    T('OCCUPANCY', o.x + 12, o.y + o.h * 0.62, fB('OCCUPANCY', o.w * 0.34, o.h * 0.17), A('a', 0.85), 'left', 'middle');
    T(
      `SECTOR ${sec}`,
      o.x + 12,
      o.y + o.h * 0.84,
      fC(`SECTOR ${sec}`, o.w * 0.34, o.h * 0.15),
      A('a', 0.7),
      'left',
      'middle'
    );
  }
  // an arrow cell: a notch at its back (unless first), a point at its front
  function arrow(x, y, w, h, first) {
    const ar = h * 0.3;
    X.beginPath();
    X.moveTo(x, y);
    X.lineTo(x + w - ar, y);
    X.lineTo(x + w, y + h / 2);
    X.lineTo(x + w - ar, y + h);
    X.lineTo(x, y + h);
    if (!first) X.lineTo(x + ar, y + h / 2);
    X.closePath();
  }
  function ribDyn(g, q) {
    const { O: o, K: kb } = ribGeo(g),
      cur = stage(q),
      n = chain.length,
      ar = kb.h * 0.3,
      over = ar - 8,
      tot = kb.w + over * (n - 1),
      aw = tot * (g.land ? 0.4 : 0.44),
      ow = (tot - aw) / (n - 1);
    let x = kb.x;
    chain.forEach(([j, e, J, Eg, k, q0], i) => {
      const w = i === cur ? aw : ow,
        past = i < cur,
        d = q - q0,
        solid = i === cur && (d >= 12 || hold(d) || i === 0),
        kk = i === cur ? k : past ? 'g' : 'a',
        al = i > cur ? 0.32 : 1,
        c = solid ? '#000' : A(kk, al);
      arrow(x, kb.y, w, kb.h, i === 0);
      X.fillStyle = solid ? A(kk) : '#000';
      X.fill();
      X.strokeStyle = A(kk, al);
      X.lineWidth = i === cur ? 3 : 1.5;
      X.stroke();
      const tx = x + (i ? ar : 0) + 10,
        tw = w - ar - (i ? ar : 0) - 16;
      if (i === cur) {
        // the full state: the kanji large, the English beside or under it
        const jf = Math.min(kb.h * 0.5, fit(J, FM, tw * 0.42, 999)),
          jw = MW(J, FM(jf)),
          ef = Math.min(
            kb.h * 0.34,
            fit(Eg, z => FB(z, 900), Math.max(10, tw - jw - 14), 999, 0.86)
          );
        TI(J, tx, kb.y + kb.h * 0.52, FM(jf), c, 'left', 'middle', 1, jf * 0.012);
        TI(Eg, tx + jw + 14, kb.y + kb.h * 0.54, FB(ef, 900), c, 'left', 'middle', 0.86);
      } else if (tw > 8) {
        T(String(i + 1), tx, kb.y + kb.h * 0.2, FT(Math.min(kb.h * 0.18, 12)), c, 'left', 'middle');
        TI(j, tx + tw / 2, kb.y + kb.h * 0.42, fM(j, tw * 0.8, kb.h * 0.34), c, 'center', 'middle');
        TI(e, tx + tw / 2, kb.y + kb.h * 0.78, fB(e, tw * 0.94, kb.h * 0.2, 900, 0.88), c, 'center', 'middle', 0.88);
      }
      x += w - over;
    });
    // the occupancy: the count over its limit; reduced, the limit halves and the plate goes red
    const red = q >= qRed,
      oc = occ(q),
      lm = lim(q),
      dh = Math.min(o.h * 0.62, o.w * 0.18),
      k = red ? 'r' : 'a',
      lf = FB(Math.min(o.h * 0.3, 26), 900),
      ls = `/${lm}`,
      lx = o.x + o.w - 12 - MW(ls, lf);
    if (red && (q - qRed > 12 || hold(q - qRed))) SR(o.x + 4, o.y + 4, o.w - 8, o.h - 8, A('r'), 2);
    sevenR(pad(oc), lx - 6, o.y + (o.h - dh) / 2, dh, A(red && oc > lm ? 'r' : 'w'), A('a', 0.08));
    T(ls, o.x + o.w - 12, o.y + o.h * 0.72, lf, A(k), 'right', 'alphabetic');
  }

  /* ---------- layers ---------- */
  function drawStatic() {
    FR(0, 0, W, H, '#000');
    const sp = space(),
      g = geo(sp);
    panel(g.C, 'c', '空調系統', `AIR LOOP ${loop}  //  SCHEMATIC`, false);
    panel(g.L, g.land ? 'l' : 'c', '大気組成', 'ATMOSPHERE', true);
    panel(g.R, g.land ? 'r' : 'c', '機器状態', 'UNITS', true);
    cStatic(g);
    lStatic(g);
    rStatic(g);
    ribStatic(g);
    X.restore();
  }
  function drawDyn(q) {
    X.drawImage(stat.c, 0, 0, W, H);
    const g = geo(space());
    cDyn(g, q);
    lDyn(g, q);
    rDyn(g, q);
    ribDyn(g, q);
    X.restore();
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = Math.min(QN, Math.floor(lt * SPS + 1e-6));
      once('in', true, () => sfx('stat'));
      once('fan' + Math.floor(lt / 3.2), lt > 0.3, () => sfx('fan'));
      once('ch' + Math.floor(lt / 2.4), lt > 1, () => chatS('chatter'));
      once('sat', q >= qSat, () => sfx('ng'));
      once('sw', q >= qSw, () => sfx('relay'));
      once('d1', q >= qSw + 1, () => sfx('servo'));
      once('d2', q >= qOpen + 1, () => sfx('servo'));
      once('sh', q >= qShut, () => sfx('ratchet'));
      ['lock', 'relay', 'hydraulic', 'fan'].forEach((n, i) => once('rg' + i, q >= rgQ[i], () => sfx(n)));
      once('rdy', q >= rgQ[4], () => sfx(fan ? 'stepper' : 'ok'));
      once('ff', q >= qFan, () => sfx('alarm'));
      once('rd', q >= qRed, () => sfx('stamp'));
      // the occupancy count stepping down to its new limit
      for (let i = 0; i < occ0 - lim0 / 2; i++) once('oc' + i, q >= qRed + i * 2, () => chatS('tick'));
      const c = X.canvas,
        base = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      paintLayer(stat, base, drawStatic);
      X.drawImage(
        paintLayer(dyn, base + '/' + q, () => drawDyn(q)),
        0,
        0,
        W,
        H
      );
    },
  });
});
