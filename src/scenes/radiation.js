import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chamf, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Radiation monitoring (放射線監視). Not in the reference videos: an original screen in the monitors' vocabulary.
   Laid out as a tile wall (layout D): six equal monitors, three by two (two by three in portrait), on a field of faint
   hazard stripes. Each has a chamfered frame and a header: its number on a solid block, its kanji and English, a tag
   at the far end.
   01 the base plan: a level of eight sectors either side of the main corridor, its monitoring posts coloured by dose
      rate and the dose contours round the source in flat stepped bands; the sealed sector hatched, its door crossed.
   02 the GM probe's count rate: a seven-segment CPM, a six-second log trace against the alert line and the pulse
      train under it (single clicks at background, a solid comb near the peak).
   03 the monitoring posts' table: μSv/h, cumulative μSv, trend, state.
   04 the gamma spectrum (NaI, 0–3 MeV, log counts) with the natural lines marked, and the nuclide chips under it; the
      new line is identified in a callout.
   05 the decontamination procedure (SEAL → WASH → VENT → FILTER → SURVEY) over the zone list.
   06 the personnel badges' doses, anonymous badge IDs only, as segment bars against the investigation level.
   The state is a plate cutting across the wall between the first and second rows: a slim black band with the
   trefoil, 状態 STATUS, the state and the peak reading. At each step of the arc it cuts in as a giant plate across
   the middle of the wall for 1.5 s, opening over two drawings (RADIATION ALERT swaps solid ↔ outline at 2 Hz).
   The arc: background levels; the count rises in one sector (計数率上昇 COUNT RISING) and crosses the alert level
   (放射線警報 RADIATION ALERT); the spectrum's new line is identified; the sector is sealed (区画封鎖, its door
   crossed, the badges inside marked OUT); decontamination steps through WASH, VENT and FILTER, each bringing the
   levels down, and the SURVEY passes: 線量正常 LEVELS NORMAL. In about a third of showings (?v=sealed|normal pins
   it) the levels stay over the alert level, the survey fails and it ends on 汚染区域封鎖 CONTAMINATION ZONE SEALED.
   A scene second counts as four event minutes for the cumulative doses.
   Cost: a static layer (field, frames, axes, labels, empty cells) drawn once a size, and a dynamic layer drawn
   12 times a second (everything moves on twos); a frame is one copy of it. */
const SPS = 12, // the timeline counts twos
  PLATE = 18, // twos the giant plate holds
  M = 18,
  G = 12,
  HI = 1, // μSv/h: above background
  AL = 20, // μSv/h: the alert level
  INV = 50, // μSv: a badge's investigation level
  R0 = 0.24, // the source's fall-off, in sectors
  WALL = 0.12, // what a sector's walls let through
  CW = 0.3, // the corridor's width, in sectors
  NB = 120, // spectrum bins
  EMAX = 3000, // keV
  KCPM = 150, // the GM probe's counts a minute per μSv/h
  NS = 72, // trace samples: six seconds on twos
  NBG = 8; // badges
const NUC = [
  { n: 'Cs-137', e: [662], a: [1], hl: '30.1 y' },
  { n: 'Co-60', e: [1173, 1332], a: [1, 0.9], hl: '5.27 y' },
  { n: 'I-131', e: [364, 637], a: [1, 0.14], hl: '8.02 d' },
  { n: 'Ir-192', e: [317, 468], a: [1, 0.55], hl: '73.8 d' },
];
const NAT = [
  ['Pb-214', 352, 260],
  ['Bi-214', 609, 300],
  ['K-40', 1461, 220],
  ['Tl-208', 2614, 40],
];
const AREAS = [
  ['倉庫', 'STORES'],
  ['実験室', 'LAB'],
  ['配電室', 'SWITCHGEAR'],
  ['ポンプ室', 'PUMP ROOM'],
  ['工作室', 'WORKSHOP'],
  ['資材庫', 'MATERIALS'],
  ['計測室', 'INSTRUMENTS'],
  ['換気機械室', 'AIR HANDLING'],
  ['廃棄物庫', 'WASTE STORE'],
  ['分析室', 'ANALYSIS'],
];
const STEPS = [
  ['封鎖', 'SEAL'],
  ['洗浄', 'WASH'],
  ['換気', 'VENT'],
  ['濾過', 'FILTER'],
  ['測定', 'SURVEY'],
];
const TCOL = [
  ['STN', 0.16],
  ['SEC', 0.11],
  ['μSv/h', 0.19],
  ['CUM μSv', 0.2],
  ['TRD', 0.1],
  ['STATE', 0.24],
];
const TILES = [
  ['01', '線量分布', 'SITE DOSE MAP'],
  ['02', '計数率', 'COUNT RATE'],
  ['03', '測定局', 'MONITORING POSTS'],
  ['04', '核種分析', 'GAMMA SPECTRUM'],
  ['05', '除染', 'DECONTAMINATION'],
  ['06', '個人線量', 'PERSONNEL DOSE'],
];
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const lvK = r => (r >= AL ? 'r' : r >= HI ? 'b' : 'g');
const fmt = r => (r >= 100 ? r.toFixed(0) : r >= 10 ? r.toFixed(1) : r.toFixed(2));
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
    land = a >= 0.95,
    dw = land ? clamp(900 * a, 1100, 2000) : 900,
    dh = land ? 900 : clamp(900 / a, 1000, 2000),
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return { dw, dh, land };
}
/* the wall: six tiles, three by two (two by three in portrait), with the band between the first and second rows;
   each tile's frame (fx, fy, fw, fh), its header height and its content rect (x, y, w, h) */
function layout({ dw, dh, land }) {
  const cols = land ? 3 : 2,
    rows = land ? 2 : 3,
    bh = land ? 64 : 76,
    hh = land ? 30 : 34,
    tw = (dw - 2 * M - (cols - 1) * G) / cols,
    th = (dh - 2 * M - bh - 2 * G - (rows - 2) * G) / rows;
  const tiles = TILES.map((n, i) => {
    const c = i % cols,
      r = Math.floor(i / cols),
      fx = M + c * (tw + G),
      fy = M + r * (th + G) + (r > 0 ? bh + G : 0);
    return { n, fx, fy, fw: tw, fh: th, hh, x: fx + 14, y: fy + hh + 22, w: tw - 28, h: th - hh - 34 };
  });
  return { land, dw, dh, tiles, band: { x: M, y: M + th + G, w: dw - 2 * M, h: bh } };
}
// the radiation trefoil: a disc and three blades, one pointing down; r is the blades' outer radius
function trefoil(cx, cy, r, c) {
  X.fillStyle = c;
  X.beginPath();
  X.arc(cx, cy, r * 0.2, 0, TAU);
  X.fill();
  for (let k = 0; k < 3; k++) {
    const m = Math.PI / 2 + (k * TAU) / 3;
    X.beginPath();
    X.arc(cx, cy, r, m - Math.PI / 6, m + Math.PI / 6);
    X.arc(cx, cy, r * 0.3, m + Math.PI / 6, m - Math.PI / 6, true);
    X.closePath();
    X.fill();
  }
}
// a small solid triangle, pointing up (d -1) or down (d 1)
function tri(x, y, s, d, c) {
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(x, y + d * s * 0.5);
  X.lineTo(x - s * 0.6, y - d * s * 0.5);
  X.lineTo(x + s * 0.6, y - d * s * 0.5);
  X.closePath();
  X.fill();
}
// a chip: solid (black text) or outlined, the word fitted inside
function chip(x, y, w, h, s, k, solid, a = 1) {
  if (solid) FR(x, y, w, h, A(k, a));
  else {
    FR(x, y, w, h, '#000');
    SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A(k, a), 1.5);
  }
  T(s, x + w / 2, y + h * 0.54, fB(s, w * 0.82, h * 0.62, 900, 0.9), solid ? '#000' : A(k, a), 'center', 'middle', 0.9);
}

EV('radiation', { tv: 1.3, eoe: 1.3, rb: 1.0 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    sealedEnd = pin === 'sealed' || (pin !== 'normal' && chance(0.35)),
    nuc = pick(NUC),
    lvl = ri(2, 6),
    gmN = ri(1, 9),
    proc = pad(ri(3, 48)),
    hs = ri(0, 7), // the sector the count rises in
    areas = shuffle(AREAS).slice(0, 8),
    doors = Array.from({ length: 8 }, () => rr(0.18, 0.62)), // each sector's door along its corridor wall
    P = rr(200, 460); // μSv/h at the source
  // the plan's sectors: four along, two rows across with the corridor between (abstract units: a along, c across)
  const secR = s => {
      const col = s % 4,
        row = s >> 2;
      return { a0: col, a1: col + 1, c0: row ? 1 + CW : 0, c1: row ? 2 + CW : 1 };
    },
    sname = s => 'ABCD'[s % 4] + '-' + ((s >> 2) + 1),
    inSec = (s, lo, hi) => {
      const r = secR(s);
      return [r.a0 + rr(lo, hi), r.c0 + rr(lo, hi)];
    },
    src = inSec(hs, 0.3, 0.7),
    // a point in the hot sector d0–d1 from the source
    near = (d0, d1) => {
      const r = secR(hs);
      for (let n = 0; n < 40; n++) {
        const a = rr(0, TAU),
          d = rr(d0, d1),
          p = [src[0] + Math.cos(a) * d, src[1] + Math.sin(a) * d];
        if (p[0] > r.a0 + 0.14 && p[0] < r.a1 - 0.14 && p[1] > r.c0 + 0.14 && p[1] < r.c1 - 0.14) return p;
      }
      return inSec(hs, 0.2, 0.8);
    },
    gain = (p, s) => (1 / (1 + (Math.hypot(p[0] - src[0], p[1] - src[1]) / R0) ** 2)) * (s === hs ? 1 : WALL);

  // the monitoring posts: one a sector, a second near the source and a spare elsewhere
  const spare = (hs + ri(1, 7)) % 8,
    st = [];
  for (let s = 0; s < 8; s++) st.push({ s, p: s === hs ? near(0.12, 0.2) : inSec(s, 0.24, 0.76) });
  st.push({ s: hs, p: near(0.42, 0.62) });
  {
    // the spare: away from the sector's own post
    const o = st[spare];
    let p = inSec(spare, 0.22, 0.78);
    for (let n = 0; n < 20 && Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < 0.35; n++) p = inSec(spare, 0.22, 0.78);
    st.push({ s: spare, p });
  }
  st.sort((a, b) => a.s - b.s || a.p[0] - b.p[0]);
  st.forEach((o, i) => {
    o.id = 'MP-' + pad(i + 1);
    o.bg = rr(0.05, 0.13);
    o.g = gain(o.p, o.s);
    o.c0 = rr(0.6, 3.2);
  });
  const hotI = st.reduce((b, o, i) => (o.g > st[b].g ? i : b), 0),
    hot = st[hotI],
    refI = st.findIndex(o => o.s !== hs && (o.s % 4 === hs % 4 || Math.abs(o.s - hs) === 1)),
    ref = refI >= 0 ? refI : st.findIndex(o => o.s !== hs);

  // ---- the timeline, in twos ----
  const qRise = Math.round(rr(1.3, 1.9) * SPS),
    qPeak = qRise + Math.round(rr(2.5, 3.0) * SPS),
    Srise = q => (q < qRise ? 0 : P * 10 ** (-3 * (1 - Math.min(1, (q - qRise) / (qPeak - qRise)))));
  let qHigh = qRise,
    qAlert = qPeak;
  for (let q = qPeak; q >= qRise; q--) {
    const r = hot.bg + Srise(q) * hot.g;
    if (r >= HI) qHigh = q;
    if (r >= AL) qAlert = q;
  }
  const qId = qAlert + 7, // the new line identified
    qSeal = qAlert + ri(22, 27),
    qDecon = qSeal + 12,
    DST = 10, // twos a decon step
    qSteps = [0, 1, 2, 3].map(k => qDecon + k * DST),
    qEnd = qDecon + 4 * DST + 2,
    QN = qEnd + 40,
    DUR = (qEnd + 28) / SPS,
    // when each ladder step starts and ends: SEAL, WASH, VENT, FILTER, SURVEY
    lad = [
      [qSeal, qDecon],
      [qSteps[0], qSteps[1]],
      [qSteps[1], qSteps[2]],
      [qSteps[2], qSteps[3]],
      [qSteps[3], qEnd],
    ],
    MULT = sealedEnd ? [1, 0.62, 0.46, 0.37, 0.37] : [1, 0.22, 0.04, 0.0012, 0.0012];
  // the source's strength at q: rising (log-linear), holding, then stepping down through decontamination
  const S = q => {
    if (q < qDecon) return Srise(q) * (q > qPeak ? 1 + 0.05 * (hash(q * 0.913) - 0.5) : 1);
    const k = Math.min(3, Math.floor((q - qDecon) / DST)),
      f = Math.min(1, (q - qSteps[k]) / (DST * 0.8)),
      e = 1 - (1 - f) ** 2;
    return P * MULT[k] * (MULT[k + 1] / MULT[k]) ** e;
  };
  // what reaches a point outside the hot sector: through its walls, until the sector is sealed
  const leakF = q => (q < qSeal ? 1 : Math.max(0.06, 1 - (q - qSeal) / 8)),
    jit = (q, i, a) => 1 + a * (hash(q * 0.731 + i * 3.17) - 0.5);
  const rd = st.map((o, i) => {
      const a = new Float32Array(QN + 1);
      for (let q = 0; q <= QN; q++)
        a[q] = o.bg * jit(q, i, 0.3) + S(q) * o.g * (o.s === hs ? 1 : leakF(q)) * jit(q, i + 50, 0.08);
      return a;
    }),
    // cumulative μSv: a twos is 1/180 h of event time
    cum = rd.map((a, i) => {
      const c = new Float32Array(QN + 1);
      let v = st[i].c0;
      for (let q = 0; q <= QN; q++) c[q] = v += a[q] / 180;
      return c;
    }),
    rAt = (i, q) => (q < 0 ? st[i].bg * jit(q, i, 0.3) : rd[i][Math.min(q, QN)]),
    cpmAt = (i, q) => (30 + rAt(i, q) * KCPM) * jit(q, i + 90, 0.22);

  // ---- the badges: two in the hot sector (they leave when it is sealed), the rest elsewhere ----
  const ids = new Set(),
    bd = [];
  const bid = () => {
    let s;
    do s = pick(['TLD', 'TLD', 'EPD']) + '-' + pad(ri(100, 999), 4);
    while (ids.has(s));
    ids.add(s);
    return s;
  };
  bd.push({ s: hs, p: near(0.1, 0.22), out: qAlert + ri(5, 10) });
  bd.push({ s: hs, p: near(0.36, 0.56), out: qAlert + ri(4, 9) });
  while (bd.length < NBG) {
    const s = (hs + ri(1, 7)) % 8;
    bd.push({ s, p: inSec(s, 0.15, 0.85), out: null });
  }
  bd.forEach(b => {
    b.id = bid();
    b.g = gain(b.p, b.s);
  });
  {
    const rate = (b, q) =>
        0.1 + (b.out != null && q >= b.out ? 0 : S(q) * b.g * (b.s === hs ? 1 : leakF(q)) * jit(q, b.g * 99, 0.1)),
      raw = bd.map(b => {
        const c = new Float32Array(QN + 1);
        let v = 0;
        for (let q = 0; q <= QN; q++) c[q] = v += rate(b, q) / 180;
        return c;
      }),
      b0 = rr(12, 20),
      kb = (rr(56, 68) - b0) / Math.max(1, raw[0][QN]);
    bd.forEach((b, i) => {
      const base = i === 0 ? b0 : i === 1 ? rr(6, 16) : rr(3, 34);
      b.cum = raw[i].map(v => base + v * kb);
    });
  }
  const bOrder = shuffle(bd);

  // ---- the decontamination zones: the hot sector, two neighbours, two others ----
  const nb = [hs ^ 4, hs % 4 > 0 ? hs - 1 : hs + 1, hs % 4 < 3 ? hs + 1 : hs - 1].filter(
      (s, i, a) => a.indexOf(s) === i
    ),
    others = shuffle([0, 1, 2, 3, 4, 5, 6, 7].filter(s => s !== hs && !nb.includes(s))),
    zs = [hs, nb[0], nb[1], ...others].slice(0, 5).sort((a, b) => a - b),
    stby = others[0];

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
        // no clear: both layers start with an opaque full-frame fill or copy
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        fn();
      } finally {
        back();
      }
      ly.k = key;
    }
    return ly.c;
  }

  /* ---------- the static layer ---------- */
  const tags = () => [
    `LEVEL B${lvl} // 8 SECTORS // μSv/h`,
    `GM-${gmN} // ${hot.id} ${sname(hot.s)}`,
    `${st.length} POSTS // μSv/h // CUM μSv`,
    'NaI(Tl) // 0–3 MeV // LOG',
    `PROC. RD-${proc}`,
    `${NBG} BADGES // μSv`,
  ];
  function drawStatic() {
    FR(0, 0, W, H, '#000');
    const sp = space(),
      g = layout(sp),
      [t1, t2, t3, t4, t5, t6] = g.tiles;
    // the field: faint hazard stripes edge to edge
    stripes(-600, -600, sp.dw + 1200, sp.dh + 1200, A('b', 0.07), 24, 0);
    g.tiles.forEach((t, i) => frame(t, tags()[i]));
    mapS(t1);
    gmS(t2);
    tabS(t3);
    specS(t4);
    dzS(t5);
    pdS(t6);
    X.restore();
  }
  // a monitor: black glass in a chamfered frame; the header: the number on a solid block, kanji, English, the tag
  function frame(t, tag) {
    const { fx, fy, fw, fh, hh } = t,
      [no, j, e] = t.n;
    X.fillStyle = '#000';
    chamf(fx, fy, fw, fh, 16);
    X.fill();
    X.strokeStyle = A('a');
    X.lineWidth = 3;
    chamf(fx + 1.5, fy + 1.5, fw - 3, fh - 3, 15);
    X.stroke();
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    chamf(fx + 6.5, fy + 6.5, fw - 13, fh - 13, 12);
    X.stroke();
    const hy = fy + 10,
      bw = hh * 1.35;
    FR(fx + 14, hy, bw, hh, A('a'));
    T(no, fx + 14 + bw / 2, hy + hh * 0.55, FB(hh * 0.74, 900), '#000', 'center', 'middle', 0.9);
    let x = fx + 14 + bw + 10;
    const jf = FM(hh * 0.66);
    TS(j, x, hy + hh * 0.56, jf, A('a'), 0.6, 'left', 'middle');
    x += MW(j, jf) + 10;
    const ef = FB(hh * 0.46, 900);
    T(e, x, hy + hh * 0.57, ef, A('a'), 'left', 'middle', 0.9);
    x += MW(e, ef) * 0.9 + 14;
    const tw = fx + fw - 18 - x;
    if (tw > 60) T(tag, fx + fw - 18, hy + hh * 0.57, fC(tag, tw, hh * 0.4), A('a', 0.75), 'right', 'middle');
    FR(fx + 14, hy + hh + 5, fw - 28, 1.5, A('a', 0.55));
    // a hazard tab in the frame's lower edge
    stripes(fx + fw - 92, fy + fh - 9, 62, 5, A('b', 0.75), 4, 0);
  }

  /* ---------- 01: the plan ---------- */
  function planGeo(t) {
    const lh = clamp(t.h * 0.08, 14, 26),
      bw = t.w,
      bh = t.h - lh - 10,
      wide = bw >= bh * 1.1,
      la = wide ? bw : bh,
      lc = wide ? bh : bw,
      k = Math.max(4, Math.min(la / 4, lc / (2 + CW))),
      pw = (wide ? 4 : 2 + CW) * k,
      ph = (wide ? 2 + CW : 4) * k;
    return { k, wide, ox: t.x + (bw - pw) / 2, oy: t.y + (bh - ph) / 2, pw, ph, lh, ly: t.y + t.h - lh };
  }
  // abstract plan units to the tile: along the long side
  const PP = (g, a, c) => (g.wide ? [g.ox + a * g.k, g.oy + c * g.k] : [g.ox + c * g.k, g.oy + a * g.k]);
  const PR = (g, a0, c0, a1, c1) => {
    const [x0, y0] = PP(g, a0, c0),
      [x1, y1] = PP(g, a1, c1);
    return [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)];
  };
  const doorAt = s => {
    const r = secR(s);
    return [r.a0 + doors[s], r.a0 + doors[s] + 0.2, s < 4 ? r.c1 : r.c0];
  };
  function mapS(t) {
    const g = planGeo(t),
      k = g.k,
      [x, y, w, h] = PR(g, 0, 0, 4, 2 + CW),
      [cx, cy, cw, ch] = PR(g, 0, 1, 4, 1 + CW);
    FR(x, y, w, h, A('a', 0.07));
    FR(cx, cy, cw, ch, A('a', 0.16));
    if (g.wide)
      T(
        '主通路  MAIN CORRIDOR',
        cx + cw / 2,
        cy + ch / 2,
        fC('主通路  MAIN CORRIDOR', cw * 0.5, ch * 0.62),
        A('a', 0.7),
        'center',
        'middle'
      );
    // the walls: the outline, between sectors, and the corridor walls with a door gap a sector
    const seg = (a0, c0, a1, c1) => {
      const [x0, y0] = PP(g, a0, c0),
        [x1, y1] = PP(g, a1, c1);
      X.moveTo(x0, y0);
      X.lineTo(x1, y1);
    };
    X.strokeStyle = A('a');
    X.lineWidth = Math.max(1.5, k * 0.028);
    X.strokeRect(x, y, w, h);
    X.beginPath();
    for (let s = 0; s < 8; s++) {
      const r = secR(s),
        [d0, d1, cc] = doorAt(s);
      if (s % 4 < 3) seg(r.a1, r.c0, r.a1, r.c1);
      seg(r.a0, cc, d0, cc);
      seg(d1, cc, r.a1, cc);
    }
    X.stroke();
    // the sector names, each with its use
    const nf = FB(Math.max(6, k * 0.15), 900),
      uf = FC(Math.max(5, k * 0.085), 700);
    for (let s = 0; s < 8; s++) {
      const r = secR(s),
        [sx, sy] = PR(g, r.a0, r.c0, r.a1, r.c1);
      T(sname(s), sx + k * 0.06, sy + k * 0.05, nf, A('a'), 'left', 'top', 0.9);
      T(areas[s][1], sx + k * 0.06, sy + k * 0.23, uf, A('a', 0.6), 'left', 'top');
    }
    // the posts, empty
    const q = Math.max(3, k * 0.075),
      lf = FT(Math.max(5, k * 0.085));
    st.forEach(o => {
      const [px, py] = PP(g, o.p[0], o.p[1]);
      SR(px - q / 2, py - q / 2, q, q, A('a', 0.8), 1);
      T(o.id.slice(3), px + q * 0.8, py + q * 0.9, lf, A('a', 0.7), 'left', 'middle');
    });
    // the legend: four bands and a scale bar
    const lgs = [
        ['g', 1, '<1'],
        ['b', 1, '1–20'],
        ['r', 0.5, '20–200'],
        ['r', 1, '≥200 μSv/h'],
      ],
      lw = Math.min(t.w * 0.72, 380) / 4,
      ly = g.ly,
      lh = g.lh,
      lf2 = FT(Math.max(5, lh * 0.6));
    lgs.forEach(([kk, a, s], i) => {
      const xx = t.x + i * lw;
      FR(xx, ly + lh * 0.2, lh * 0.9, lh * 0.6, A(kk, a));
      T(s, xx + lh * 1.2, ly + lh * 0.52, lf2, A('a', 0.85), 'left', 'middle');
    });
    const sbw = k * 0.5,
      sx = t.x + t.w - sbw;
    if (sx > t.x + lw * 4 + 10) {
      X.strokeStyle = A('a', 0.8);
      X.lineWidth = 1.5;
      L(sx, ly + lh * 0.75, sx + sbw, ly + lh * 0.75);
      L(sx, ly + lh * 0.45, sx, ly + lh * 0.9);
      L(sx + sbw, ly + lh * 0.45, sx + sbw, ly + lh * 0.9);
      T('10 m', sx + sbw / 2, ly + lh * 0.4, lf2, A('a', 0.85), 'center', 'bottom');
    }
  }
  // the dose contours round the source: flat bands at 1, 20 and 200 μSv/h
  function bands(cx, cy, s, k) {
    for (const [lv, kk, a] of [
      [HI, 'b', 0.3],
      [AL, 'r', 0.42],
      [200, 'r', 0.78],
    ]) {
      if (s <= lv) break;
      const d = R0 * Math.sqrt(s / lv - 1) * k;
      X.fillStyle = A(kk, a);
      X.beginPath();
      X.arc(cx, cy, Math.max(0, d), 0, TAU);
      X.fill();
    }
  }
  function mapD(t, q) {
    const g = planGeo(t),
      k = g.k,
      s0 = S(q),
      [sx, sy] = PP(g, src[0], src[1]),
      [px, py, pw, ph] = PR(g, 0, 0, 4, 2 + CW),
      hr = secR(hs),
      [hx, hy, hw, hh] = PR(g, hr.a0, hr.c0, hr.a1, hr.c1),
      sealed = q >= qSeal,
      done = q >= qEnd;
    // outside the sector what leaks through its walls (fading once it is sealed), then inside
    X.save();
    X.beginPath();
    X.rect(px, py, pw, ph);
    X.rect(hx, hy, hw, hh);
    X.clip('evenodd');
    bands(sx, sy, s0 * WALL * leakF(q), k);
    X.restore();
    X.save();
    X.beginPath();
    X.rect(hx, hy, hw, hh);
    X.clip();
    bands(sx, sy, s0, k);
    X.restore();
    // sealed: hatched (sliding on twos while it is washed), outlined, its door crossed
    if (sealed) {
      const kk = done ? (sealedEnd ? 'r' : 'g') : q >= qDecon ? 'b' : 'r',
        wash = q >= qDecon && !done;
      stripes(hx, hy, hw, hh, A(kk, 0.3), Math.max(3, k * 0.07), wash ? (q - qDecon) * k * 0.035 : 0);
      SR(hx + 1, hy + 1, hw - 2, hh - 2, A(kk), Math.max(2, k * 0.045));
      // the door: shut, a solid block across the gap with a cross knocked out of it
      const [d0, d1, cc] = doorAt(hs),
        [ax, ay] = PP(g, d0, cc),
        [bx, by] = PP(g, d1, cc),
        dd = Math.max(3, k * 0.09),
        dx = Math.min(ax, bx) - dd * 0.5,
        dy = Math.min(ay, by) - dd * 0.5,
        dw = Math.abs(bx - ax) + dd,
        dh = Math.abs(by - ay) + dd;
      FR(dx, dy, dw, dh, A(kk));
      X.strokeStyle = '#000';
      X.lineWidth = Math.max(1.5, k * 0.025);
      L(dx + 2, dy + 2, dx + dw - 2, dy + dh - 2);
      L(dx + 2, dy + dh - 2, dx + dw - 2, dy + 2);
      // its tag, against the outer wall, away from the name and the door: wide, the top right of the upper row or the
      // bottom right of the lower; tall, the bottom corner on the outer side
      const word = done ? (sealedEnd ? '封鎖 LOCKED' : '解除 CLEAR') : q >= qDecon ? '除染中 DECON' : '封鎖 SEALED',
        th = Math.max(7, k * 0.2),
        f = fB(word, hw * 0.8, th * 0.7, 900, 0.9),
        tw = MW(word, f) * 0.9 + th * 0.6,
        row = hs >> 2,
        tx = g.wide || row ? hx + hw - tw - 3 : hx + 3,
        ty = g.wide && !row ? hy + 3 : hy + hh - th - 3;
      FR(tx, ty, tw, th, A(kk));
      T(word, tx + tw / 2, ty + th * 0.54, f, '#000', 'center', 'middle', 0.9);
    }
    // the sector's name again, over its contours
    {
      const [nx, ny] = PR(g, hr.a0, hr.c0, hr.a1, hr.c1);
      T(sname(hs), nx + k * 0.06, ny + k * 0.05, FB(Math.max(6, k * 0.15), 900), A('w'), 'left', 'top', 0.9);
    }
    // the posts, filled by level; a post over the alert level rings on twos until the sector is sealed
    const qq = Math.max(3, k * 0.075);
    st.forEach((o, i) => {
      const r = rd[i][q],
        [x, y] = PP(g, o.p[0], o.p[1]),
        kk = lvK(r);
      FR(x - qq / 2, y - qq / 2, qq, qq, A(kk));
      if (r >= AL && !sealed && Math.floor(q / 2) % 2 === 0)
        SR(x - qq * 1.2, y - qq * 1.2, qq * 2.4, qq * 2.4, A('r'), 1.5);
      if (r >= HI && i === hotI)
        T(fmt(r), x + qq * 0.9, y - qq * 0.5, FT(Math.max(6, k * 0.11)), A(kk), 'left', 'bottom');
    });
    // the source, once identified
    if (q >= qId) {
      trefoil(sx, sy, Math.max(4, k * 0.09), A('w'));
      T(nuc.n, sx, sy + k * 0.12, FB(Math.max(6, k * 0.11), 900), A('w'), 'center', 'top', 0.9);
    }
  }

  /* ---------- 02: the count rate ---------- */
  function gmGeo(t) {
    const rh = clamp(t.h * 0.27, 40, 150),
      ps = clamp(t.h * 0.1, 12, 40),
      ax = 42;
    return { rh, ps, x0: t.x + ax, x1: t.x + t.w - 4, y0: t.y + rh + 16, y1: t.y + t.h - ps - 26, py: t.y + t.h - ps };
  }
  const LG = (g, c) => g.y1 - ((Math.log10(Math.max(10, c)) - 1) / 5) * (g.y1 - g.y0);
  const segW = dh => 6 * dh * 0.52 + 5 * dh * 0.14;
  function gmS(t) {
    const g = gmGeo(t),
      dh = Math.min(g.rh * 0.74, (t.w * 0.5) / segW(1)),
      rx = t.x + segW(dh) + 18,
      lf = FT(Math.max(9, Math.min(15, (g.y1 - g.y0) * 0.07)));
    T('CPM', rx, t.y + g.rh * 0.12, fB('CPM', t.w * 0.2, g.rh * 0.22), A('a'), 'left', 'top');
    T(
      '計数率',
      rx + MW('CPM', fB('CPM', t.w * 0.2, g.rh * 0.22)) + 8,
      t.y + g.rh * 0.12,
      FM(Math.min(g.rh * 0.2, 20)),
      A('a', 0.8),
      'left',
      'top'
    );
    // the log axis: a line a decade
    X.lineWidth = 1;
    for (let d = 1; d <= 6; d++) {
      const y = Math.round(LG(g, 10 ** d)) + 0.5;
      X.strokeStyle = A('a', d === 1 ? 0.85 : 0.22);
      L(g.x0, y, g.x1, y);
      T(['10', '100', '1k', '10k', '100k', '1M'][d - 1], g.x0 - 6, y, lf, A('a', 0.85), 'right', 'middle');
    }
    X.strokeStyle = A('a', 0.85);
    L(g.x0 + 0.5, g.y0, g.x0 + 0.5, g.y1);
    // seconds along the bottom
    for (let s = 0; s <= 6; s++) {
      const x = g.x0 + ((g.x1 - g.x0) * s) / 6;
      L(x, g.y1, x, g.y1 + 5);
      T(s === 6 ? '0' : `-${6 - s}s`, x, g.y1 + 7, lf, A('a', 0.75), s === 6 ? 'right' : 'center', 'top');
    }
    // the alert level
    const ay = LG(g, 30 + AL * KCPM);
    X.strokeStyle = A('r', 0.9);
    X.lineWidth = 1.5;
    X.setLineDash([6, 4]);
    L(g.x0, ay, g.x1, ay);
    X.setLineDash([]);
    T(`ALERT ${AL} μSv/h`, g.x1 - 4, ay - 3, lf, A('r'), 'right', 'bottom');
    // the pulse strip's frame
    SR(g.x0 + 0.5, g.py + 0.5, g.x1 - g.x0 - 1, g.ps - 1, A('a', 0.5), 1);
    T('PULSE', g.x0 - 6, g.py + g.ps / 2, lf, A('a', 0.75), 'right', 'middle');
  }
  function gmD(t, q) {
    const g = gmGeo(t),
      cp = cpmAt(hotI, q),
      r = rAt(hotI, q),
      kk = lvK(r),
      dh = Math.min(g.rh * 0.74, (t.w * 0.5) / segW(1)),
      dy = t.y + (g.rh - dh) / 2;
    seven(String(Math.min(999999, Math.round(cp))).padStart(6, '0'), t.x, dy, dh, A(kk), A('a', 0.09));
    // μSv/h beside it
    const rx = t.x + segW(dh) + 18,
      rw = t.x + t.w - rx,
      v = fmt(r);
    if (rw > 30) {
      const f = fB('000.00', rw * 0.7, g.rh * 0.44, 900, 0.86);
      T(v, rx, t.y + g.rh * 0.78, f, A(kk), 'left', 'alphabetic', 0.86);
      T(
        'μSv/h',
        rx + MW(v, f) * 0.86 + 6,
        t.y + g.rh * 0.78,
        fC('μSv/h', rw * 0.3, g.rh * 0.18),
        A('a'),
        'left',
        'alphabetic'
      );
    }
    // the traces: the reference post dim, the probe in its level's colour, stepped
    const n = NS,
      dx = (g.x1 - g.x0) / n,
      trace = (i, c, lw, fill) => {
        X.beginPath();
        let py = 0;
        for (let k = 0; k <= n; k++) {
          const y = LG(g, cpmAt(i, q - n + k)),
            x = g.x0 + k * dx;
          if (k) X.lineTo(x, py);
          k ? X.lineTo(x, y) : X.moveTo(x, y);
          py = y;
        }
        if (fill) {
          X.lineTo(g.x1, g.y1);
          X.lineTo(g.x0, g.y1);
          X.closePath();
          X.fillStyle = fill;
          X.fill();
        } else {
          X.strokeStyle = c;
          X.lineWidth = lw;
          X.stroke();
        }
      };
    trace(ref, A('a', 0.5), 1.5);
    trace(hotI, null, 0, A(kk, 0.16));
    trace(hotI, A(kk), 2.2);
    // the pulse train: the last second, one slot a twos, its clicks at random places in it
    const sw = (g.x1 - g.x0) / 12;
    X.beginPath();
    for (let j = 0; j < 12; j++) {
      const qq = q - 11 + j,
        c = cpmAt(hotI, qq),
        np = Math.min(28, Math.floor(c / 720 + hash(qq * 1.71 + 3))),
        x0 = g.x0 + j * sw;
      for (let m = 0; m < np; m++) {
        const x = Math.round(x0 + hash(qq * 7.3 + m * 1.37) * sw) + 0.5;
        X.moveTo(x, g.py + 2);
        X.lineTo(x, g.py + g.ps - 2);
      }
    }
    X.strokeStyle = A(kk);
    X.lineWidth = 1.2;
    X.stroke();
    if (cp > 720 * 26)
      T('DEAD TIME', g.x1 - 4, g.py - 3, FB(Math.max(8, g.ps * 0.45), 900), A('r'), 'right', 'bottom', 0.9);
  }

  /* ---------- 03: the posts' table ---------- */
  function tabGeo(t) {
    const hh = clamp(t.h * 0.09, 16, 30),
      rh = clamp((t.h - hh - 8) / st.length, 10, 46),
      n = Math.min(st.length, Math.max(1, Math.floor((t.h - hh - 8) / rh)));
    // the rows shown: all, or the hot sector's posts first and the rest by number
    const rows = st
      .map((o, i) => i)
      .sort((a, b) => (st[b].s === hs) - (st[a].s === hs) || a - b)
      .slice(0, n)
      .sort((a, b) => a - b);
    return { hh, rh, rows, y0: t.y + hh + 8 };
  }
  const colX = (t, j) => t.x + 4 + TCOL.slice(0, j).reduce((s, c) => s + c[1], 0) * (t.w - 8);
  function tabS(t) {
    const g = tabGeo(t),
      f = FC(Math.min(g.hh * 0.68, 18), 700);
    TCOL.forEach(([s], j) => T(s, colX(t, j), t.y + g.hh * 0.5, f, A('a', 0.85), 'left', 'middle'));
    FR(t.x, t.y + g.hh + 2, t.w, 1.5, A('a', 0.55));
    const idf = FT(Math.min(g.rh * 0.6, 20));
    g.rows.forEach((i, k) => {
      const y = g.y0 + k * g.rh;
      FR(t.x, y + g.rh - 1, t.w, 1, A('a', 0.16));
      T(st[i].id, colX(t, 0), y + g.rh * 0.5, idf, A('a'), 'left', 'middle');
      T(sname(st[i].s), colX(t, 1), y + g.rh * 0.5, idf, A('a', 0.75), 'left', 'middle');
    });
  }
  function stState(i, q) {
    const o = st[i],
      r = rd[i][q];
    if (o.s === hs && q >= qSeal)
      return q >= qEnd
        ? sealedEnd
          ? ['SEALED', 'r', true]
          : ['CLEAR', 'g', true]
        : q >= qDecon
          ? ['DECON', 'b', true]
          : ['SEALED', 'r', true];
    return r >= AL ? ['ALERT', 'r', hold(q)] : r >= HI ? ['HIGH', 'b', true] : ['NORM', 'g', false];
  }
  function tabD(t, q) {
    const g = tabGeo(t),
      qt = q - (q % 2), // the readings refresh every other twos
      f = FT(Math.min(g.rh * 0.62, 21));
    g.rows.forEach((i, k) => {
      const y = g.y0 + k * g.rh,
        r = rd[i][qt],
        kk = lvK(r),
        ym = y + g.rh * 0.5;
      if (r >= AL && q < qSeal) FR(t.x, y + 1, 3, g.rh - 3, A('r'));
      T(fmt(r), colX(t, 3) - 12, ym, f, A(kk), 'right', 'middle');
      T(cum[i][qt].toFixed(1), colX(t, 4) - 12, ym, f, A('w', 0.85), 'right', 'middle');
      // the trend over the last second
      const d = r - rd[i][Math.max(0, qt - 12)],
        tx = colX(t, 4) + g.rh * 0.4,
        ts = Math.min(g.rh * 0.5, 14);
      if (Math.abs(d) < Math.max(0.03, r * 0.15)) FR(tx - ts * 0.55, ym - 1, ts * 1.1, 2, A('a', 0.7));
      else tri(tx, ym, ts, d > 0 ? -1 : 1, A(d > 0 ? 'r' : 'g'));
      const [w, ck, solid] = stState(i, q),
        cx = colX(t, 5);
      chip(cx, y + g.rh * 0.14, t.x + t.w - cx, g.rh * 0.72, w, ck, solid);
    });
  }

  /* ---------- 04: the gamma spectrum ---------- */
  function specGeo(t) {
    const ch = clamp(t.h * 0.15, 18, 52),
      ax = 34;
    return { ch, x0: t.x + ax, x1: t.x + t.w - 4, y0: t.y + 4, y1: t.y + t.h - ch - 30, cy: t.y + t.h - ch };
  }
  const EX = (g, e) => g.x0 + (e / EMAX) * (g.x1 - g.x0),
    LS = (g, c) => g.y1 - (Math.log10(Math.max(1, c)) / 5) * (g.y1 - g.y0),
    sig = e => Math.max(28, 0.032 * Math.sqrt(662 * e)),
    gau = (e, p) => Math.exp(-0.5 * ((e - p) / sig(p)) ** 2);
  const chipsOf = () => [...NAT.map(n => n[0]), nuc.n];
  function specS(t) {
    const g = specGeo(t),
      lf = FT(Math.max(8, Math.min(14, (g.y1 - g.y0) * 0.07)));
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = 1.5;
    L(g.x0, g.y0, g.x0, g.y1);
    L(g.x0, g.y1, g.x1, g.y1);
    X.lineWidth = 1;
    for (let d = 0; d <= 5; d++) {
      const y = Math.round(LS(g, 10 ** d)) + 0.5;
      X.strokeStyle = A('a', 0.18);
      if (d) L(g.x0, y, g.x1, y);
      T(['1', '10', '100', '1k', '10k', '100k'][d], g.x0 - 5, y, lf, A('a', 0.8), 'right', 'middle');
    }
    X.strokeStyle = A('a', 0.8);
    // the energies: a figure every 500 keV, or every 1000 in a narrow tile
    const ev = MW('0000  ', lf) * 6 < g.x1 - g.x0 ? 500 : 1000;
    for (let e = 0; e <= EMAX; e += 250) {
      const x = Math.round(EX(g, e)) + 0.5;
      L(x, g.y1, x, g.y1 + (e % 500 ? 4 : 8));
      if (e % ev === 0)
        T(e === EMAX ? '3000 keV' : String(e), x, g.y1 + 10, lf, A('a', 0.8), e === EMAX ? 'right' : 'center', 'top');
    }
    // the natural lines: a dotted line up from the axis and the name at the top
    NAT.forEach(([n, e]) => {
      const x = Math.round(EX(g, e)) + 0.5;
      X.strokeStyle = A('g', 0.45);
      X.setLineDash([2, 3]);
      L(x, g.y0 + 14, x, g.y1);
      X.setLineDash([]);
      T(n, x, g.y0 + 12, lf, A('g', 0.85), 'center', 'bottom');
    });
    // the chips: the natural nuclides lit dim, the last one waiting
    const cs = chipsOf(),
      cw = (t.w - (cs.length - 1) * 8) / cs.length;
    cs.forEach((n, i) => {
      const x = t.x + i * (cw + 8);
      if (i < NAT.length) {
        chip(x, g.cy, cw, g.ch * 0.62, n, 'g', false, 0.8);
        T(
          'NATURAL',
          x + cw / 2,
          g.cy + g.ch * 0.84,
          fC('NATURAL', cw * 0.8, g.ch * 0.26),
          A('g', 0.7),
          'center',
          'middle'
        );
      }
    });
  }
  const spc = new Float32Array(NB);
  function counts(q) {
    const a = (S(q) * hot.g) / 100;
    for (let b = 0; b < NB; b++) {
      const e = ((b + 0.5) * EMAX) / NB;
      let c = 900 * Math.exp(-e / 300) + 70 * Math.exp(-e / 1400) + 3;
      for (const [, p, amp] of NAT) c += amp * gau(e, p);
      if (a > 0)
        nuc.e.forEach((p, i) => {
          const ec = p * (1 - 1 / (1 + (2 * p) / 511));
          c += a * nuc.a[i] * (6000 * gau(e, p) + (e < ec ? 180 * (0.5 + (0.5 * e) / ec) : 0));
        });
      spc[b] = c * (1 + 0.4 * (hash(q * 1.913 + b * 0.377) - 0.5));
    }
    return spc;
  }
  function specD(t, q) {
    const g = specGeo(t),
      c = counts(q),
      bw = (g.x1 - g.x0) / NB,
      idd = q >= qId;
    // the histogram, stepped: a flat fill and its outline
    X.beginPath();
    X.moveTo(g.x0, g.y1);
    for (let b = 0; b < NB; b++) {
      const y = LS(g, c[b]);
      X.lineTo(g.x0 + b * bw, y);
      X.lineTo(g.x0 + (b + 1) * bw, y);
    }
    X.lineTo(g.x1, g.y1);
    X.closePath();
    X.fillStyle = A('a', 0.22);
    X.fill();
    X.strokeStyle = A('a');
    X.lineWidth = 1.5;
    X.stroke();
    // the new line: its bins solid once identified, a marker over each
    const rising = S(q) * hot.g >= HI;
    if (rising)
      nuc.e.forEach((p, i) => {
        const x = EX(g, p),
          y = LS(g, c[Math.min(NB - 1, Math.floor((p / EMAX) * NB))]);
        if (idd) {
          X.fillStyle = A('r');
          for (let b = Math.floor(((p - 2 * sig(p)) / EMAX) * NB); b <= Math.floor(((p + 2 * sig(p)) / EMAX) * NB); b++)
            if (b >= 0 && b < NB) X.fillRect(g.x0 + b * bw, LS(g, c[b]), bw - 0.5, g.y1 - LS(g, c[b]));
        }
        tri(x, y - 12, 10, 1, A(idd ? 'r' : 'b'));
        if (i === 0 || idd)
          T(
            idd ? `${p}` : '???',
            x,
            y - 19,
            FB(Math.max(8, (g.y1 - g.y0) * 0.065), 900),
            A(idd ? 'r' : 'b'),
            'center',
            'bottom',
            0.9
          );
      });
    // the callout once identified, two-cel for half a second
    if (idd) {
      const bwid = Math.min((g.x1 - g.x0) * 0.42, 210),
        bh = Math.min((g.y1 - g.y0) * 0.6, 120),
        bx = g.x1 - bwid - 4,
        by = g.y0 + 18,
        solid = q - qId < 6 && hold(q - qId);
      FR(bx, by, bwid, bh, solid ? A('r') : '#000');
      SR(bx + 1, by + 1, bwid - 2, bh - 2, A('r'), 2);
      const c2 = solid ? '#000' : A('r');
      T(
        '核種同定  NUCLIDE ID',
        bx + 8,
        by + bh * 0.16,
        fC('核種同定  NUCLIDE ID', bwid - 16, bh * 0.15),
        c2,
        'left',
        'middle'
      );
      T(nuc.n, bx + bwid / 2, by + bh * 0.56, fB(nuc.n, bwid - 20, bh * 0.42, 900, 0.88), c2, 'center', 'middle', 0.88);
      const ln = `${nuc.e.join(' / ')} keV  T½ ${nuc.hl}`;
      T(ln, bx + bwid / 2, by + bh * 0.86, fT(ln, bwid - 16, bh * 0.14), c2, 'center', 'middle');
    }
    // the last chip: waiting, an unknown line, then the nuclide
    const cs = chipsOf(),
      cw = (t.w - (cs.length - 1) * 8) / cs.length,
      x = t.x + NAT.length * (cw + 8);
    if (idd) {
      chip(x, g.cy, cw, g.ch * 0.62, nuc.n, 'r', true);
      T(
        'IDENTIFIED',
        x + cw / 2,
        g.cy + g.ch * 0.84,
        fC('IDENTIFIED', cw * 0.8, g.ch * 0.26),
        A('r'),
        'center',
        'middle'
      );
    } else if (rising) {
      chip(x, g.cy, cw, g.ch * 0.62, 'UNKNOWN', 'b', hold(q));
      T(
        'ANALYSING',
        x + cw / 2,
        g.cy + g.ch * 0.84,
        fC('ANALYSING', cw * 0.8, g.ch * 0.26),
        A('b'),
        'center',
        'middle'
      );
    } else chip(x, g.cy, cw, g.ch * 0.62, '- - -', 'a', false, 0.4);
  }

  /* ---------- 05: decontamination ---------- */
  function dzGeo(t) {
    const lh = clamp(t.h * 0.3, 40, 130),
      ph = clamp(t.h * 0.1, 14, 34),
      zy = t.y + lh + ph + 22,
      hh = clamp(t.h * 0.08, 14, 26),
      rh = (t.y + t.h - zy - hh - 4) / zs.length;
    return { lh, ph, py: t.y + lh + 10, zy, hh, rh };
  }
  const ZCOL = [0, 0.18, 0.32, 0.7];
  function dzS(t) {
    const g = dzGeo(t),
      f = FC(Math.min(g.hh * 0.68, 17), 700);
    ['ZONE', 'SEC', 'AREA', 'STATE'].forEach((s, j) =>
      T(s, t.x + ZCOL[j] * t.w, g.zy + g.hh * 0.5, f, A('a', 0.85), 'left', 'middle')
    );
    FR(t.x, g.zy + g.hh + 1, t.w, 1.5, A('a', 0.55));
    const rf = FT(Math.min(g.rh * 0.56, 20));
    zs.forEach((s, k) => {
      const y = g.zy + g.hh + 4 + k * g.rh,
        ym = y + g.rh * 0.5,
        aw = (ZCOL[3] - ZCOL[2]) * t.w - 8;
      FR(t.x, y + g.rh - 1, t.w, 1, A('a', 0.16));
      T('DZ-' + pad(k + 1), t.x, ym, rf, A('a'), 'left', 'middle');
      T(sname(s), t.x + ZCOL[1] * t.w, ym, rf, A('a', 0.75), 'left', 'middle');
      const an = areas[s][1],
        jn = areas[s][0];
      T(an, t.x + ZCOL[2] * t.w, ym, fC(an, aw * 0.62, g.rh * 0.5), A('a', 0.85), 'left', 'middle');
      T(
        jn,
        t.x + ZCOL[3] * t.w - 8,
        ym,
        FM(Math.min(g.rh * 0.42, (aw * 0.36) / Math.max(1, jn.length))),
        A('a', 0.6),
        'right',
        'middle'
      );
    });
  }
  function zoneSt(s, q) {
    if (s === hs) {
      if (q < qHigh) return ['CLEAR', 'g', false];
      if (q < qAlert) return ['WATCH', 'b', false];
      if (q < qSeal) return ['ALERT', 'r', hold(q - qAlert)];
      if (q < qDecon) return ['SEALED', 'r', true];
      if (q < qEnd) return [`DECON ${Math.min(4, Math.floor((q - qDecon) / DST) + 1)}/4`, 'b', true];
      return sealedEnd ? ['SEALED', 'r', true] : ['RELEASED', 'g', true];
    }
    if (nb.includes(s) && q >= qAlert && q < qEnd) return q < qSeal ? ['WATCH', 'b', false] : ['CHECKPT', 'b', false];
    if (s === stby) return ['STBY', 'a', false];
    return ['CLEAR', 'g', false];
  }
  function dzD(t, q) {
    const g = dzGeo(t),
      n = STEPS.length,
      gap = 10,
      cw = (t.w - gap * (n - 1)) / n;
    let cur = -1;
    STEPS.forEach(([j, e], i) => {
      const [a, b] = lad[i],
        x = t.x + i * (cw + gap),
        y = t.y;
      let k = 'a',
        solid = false,
        al = 0.4,
        word = e;
      if (q >= b) {
        k = i === 4 ? (sealedEnd ? 'r' : 'g') : 'g';
        al = 1;
        solid = i === 4;
        if (i === 4) word = sealedEnd ? 'FAIL' : 'PASS';
      } else if (q >= a) {
        cur = i;
        k = i ? 'b' : 'r';
        al = 1;
        solid = q - a >= 6 || hold(q - a);
      }
      FR(x, y, cw, g.lh, solid ? A(k, al) : '#000');
      SR(x + 1, y + 1, cw - 2, g.lh - 2, A(k, al), solid ? 2 : 1.5);
      const c = solid ? '#000' : A(k, al);
      T(String(i + 1), x + 5, y + 4, FT(Math.min(g.lh * 0.18, 14)), c, 'left', 'top');
      T(j, x + cw / 2, y + g.lh * 0.46, fM(j, cw * 0.78, g.lh * 0.36), c, 'center', 'middle');
      T(word, x + cw / 2, y + g.lh * 0.8, fB(word, cw * 0.84, g.lh * 0.2, 900, 0.9), c, 'center', 'middle', 0.9);
      // the arrow to the next step
      if (i < n - 1) {
        X.fillStyle = A('a', q >= b ? 0.9 : 0.35);
        X.beginPath();
        X.moveTo(x + cw + 2, y + g.lh / 2 - 5);
        X.lineTo(x + cw + gap - 2, y + g.lh / 2);
        X.lineTo(x + cw + 2, y + g.lh / 2 + 5);
        X.fill();
      }
    });
    // the active step's progress and the residual reading
    const pf = FT(Math.min(g.ph * 0.7, 18)),
      ym = g.py + g.ph / 2;
    if (cur >= 0) {
      const [a, b] = lad[cur],
        p = clamp((q - a) / (b - a), 0, 1),
        lab = `STEP ${pad(cur + 1)}/05`,
        lw = MW(lab, pf) + 12,
        bx = t.x + lw,
        bw = t.w * 0.55 - lw,
        nseg = 12,
        sw = bw / nseg;
      T(lab, t.x, ym, pf, A('b'), 'left', 'middle');
      for (let i = 0; i < nseg; i++)
        FR(bx + i * sw, g.py + 2, sw - 2, g.ph - 4, i < Math.round(p * nseg) ? A('b') : A('a', 0.15));
    } else
      T(
        q >= qEnd ? 'PROCEDURE COMPLETE' : 'PROCEDURE STANDBY',
        t.x,
        ym,
        pf,
        A(q >= qEnd ? (sealedEnd ? 'r' : 'g') : 'a', 0.8),
        'left',
        'middle'
      );
    const res = `RESIDUAL ${fmt(rd[hotI][q])} μSv/h`;
    T(res, t.x + t.w, ym, fT(res, t.w * 0.42, g.ph * 0.7), A(lvK(rd[hotI][q])), 'right', 'middle');
    // the zones' states
    zs.forEach((s, k) => {
      const y = g.zy + g.hh + 4 + k * g.rh,
        [w, kk, solid] = zoneSt(s, q),
        x = t.x + ZCOL[3] * t.w;
      chip(x, y + g.rh * 0.14, t.x + t.w - x, g.rh * 0.72, w, kk, solid);
    });
  }

  /* ---------- 06: the badges ---------- */
  const NSEG = 20; // 5 μSv a segment, to 100 μSv
  function pdGeo(t) {
    const hh = clamp(t.h * 0.1, 16, 30),
      rh = (t.h - hh - 6) / NBG,
      ix = t.w * 0.2,
      sx = t.w * 0.33,
      fx = t.w * 0.84,
      vx = t.w * 0.82;
    return {
      hh,
      rh,
      y0: t.y + hh + 6,
      ix,
      sx,
      bx: t.x + sx,
      bw: vx - sx - 66,
      vx: t.x + vx,
      fx: t.x + fx,
      fw: t.w - fx,
    };
  }
  function pdS(t) {
    const g = pdGeo(t),
      f = FC(Math.min(g.hh * 0.66, 17), 700),
      sw = g.bw / NSEG;
    T('BADGE', t.x, t.y + g.hh * 0.5, f, A('a', 0.85), 'left', 'middle');
    T('SEC', t.x + g.ix, t.y + g.hh * 0.5, f, A('a', 0.85), 'left', 'middle');
    for (let v = 0; v <= 100; v += 25)
      T(
        v === INV ? `${v} INV` : String(v),
        g.bx + (v / 5) * sw,
        t.y + g.hh * 0.5,
        f,
        v === INV ? A('r') : A('a', 0.7),
        'center',
        'middle'
      );
    T('μSv', g.vx, t.y + g.hh * 0.5, f, A('a', 0.85), 'right', 'middle');
    FR(t.x, t.y + g.hh + 2, t.w, 1.5, A('a', 0.55));
    const rf = FT(Math.min(g.rh * 0.56, 20));
    bOrder.forEach((b, k) => {
      const y = g.y0 + k * g.rh,
        ym = y + g.rh / 2;
      T(b.id, t.x, ym, rf, A('a'), 'left', 'middle');
      T(sname(b.s), t.x + g.ix, ym, rf, A('a', 0.75), 'left', 'middle');
      X.strokeStyle = A('a', 0.22);
      X.lineWidth = 1;
      for (let i = 0; i < NSEG; i++)
        X.strokeRect(
          Math.round(g.bx + i * sw) + 0.5,
          Math.round(y + g.rh * 0.22) + 0.5,
          Math.max(1, Math.round(sw - 2)),
          Math.round(g.rh * 0.56)
        );
    });
    // the investigation level, dashed through every bar
    const ix = Math.round(g.bx + (INV / 5) * sw) - 0.5;
    X.strokeStyle = A('r', 0.9);
    X.lineWidth = 1.5;
    X.setLineDash([4, 3]);
    L(ix, g.y0 - 2, ix, g.y0 + NBG * g.rh);
    X.setLineDash([]);
  }
  function pdD(t, q) {
    const g = pdGeo(t),
      sw = g.bw / NSEG,
      f = FT(Math.min(g.rh * 0.6, 21));
    bOrder.forEach((b, k) => {
      const y = g.y0 + k * g.rh,
        ym = y + g.rh / 2,
        v = b.cum[q],
        n = Math.min(NSEG, Math.floor(v / 5)),
        kk = v >= INV ? 'r' : v >= INV * 0.6 ? 'b' : 'g';
      X.fillStyle = A(kk);
      for (let i = 0; i < n; i++)
        X.fillRect(
          Math.round(g.bx + i * sw) + 1,
          Math.round(y + g.rh * 0.22) + 1,
          Math.max(1, Math.round(sw - 2)) - 1,
          Math.round(g.rh * 0.56) - 1
        );
      // rising fast: a mark at the bar's head
      if (q > 2 && v - b.cum[q - 2] > 0.4 && n < NSEG)
        FR(
          Math.round(g.bx + n * sw) + 1,
          Math.round(y + g.rh * 0.22) + 1,
          Math.max(1, Math.round(sw - 2)) - 1,
          Math.round(g.rh * 0.56) - 1,
          flipQ(q) ? A('w') : A(kk, 0.4)
        );
      T(v.toFixed(1), g.vx, ym, f, A(kk === 'g' ? 'w' : kk), 'right', 'middle');
      const [w, ck, solid] =
        v >= INV
          ? ['INV', 'r', q - b.qi >= 6 || hold(q - b.qi)]
          : b.out != null && q >= b.out
            ? ['OUT', 'b', true]
            : ['IN', 'a', false];
      chip(g.fx, y + g.rh * 0.14, g.fw, g.rh * 0.72, w, ck, solid, solid ? 1 : 0.6);
    });
  }
  const flipQ = q => Math.floor(q / 2) % 2 === 0;

  /* ---------- the state: a band across the wall, a giant plate at each change ---------- */
  function stateAt(q) {
    if (q >= qEnd)
      return sealedEnd
        ? ['CONTAMINATION ZONE SEALED', '汚染区域封鎖', 'r', qEnd, 1]
        : ['LEVELS NORMAL', '線量正常', 'g', qEnd, 1];
    if (q >= qDecon) return ['DECONTAMINATION', '除染作業中', 'b', qDecon, 1];
    if (q >= qSeal) return [`SECTOR ${sname(hs)} SEALED`, '区画封鎖', 'r', qSeal, 1];
    if (q >= qAlert) return ['RADIATION ALERT', '放射線警報', 'r', qAlert, 2];
    if (q >= qHigh) return ['COUNT RISING', '計数率上昇', 'b', qHigh, 0];
    return ['BACKGROUND', '平常値', 'a', -99, 0];
  }
  function band(g, q) {
    const [e, j, k, q0, big] = stateAt(q),
      d = q - q0,
      { x, y, w, h } = g.band,
      cy = y + h / 2;
    if (big && d < PLATE) {
      // the giant plate: open over two drawings; the alert swaps solid ↔ outline at 2 Hz for a second
      const gh = (g.land ? g.dh * 0.36 : g.dh * 0.24) * (d === 0 ? 0.55 : 1),
        gy = cy - gh / 2,
        solid = big === 2 ? d >= 12 || hold(d) : true,
        c = solid ? '#000' : A(k),
        ew = Math.min(gh * (g.land ? 0.5 : 0.24), w * 0.08),
        ch = gh * (g.land ? 0.4 : 0.3);
      FR(x - 6, gy, w + 12, gh, solid ? A(k) : '#000');
      SR(x - 3, gy + 3, w + 6, gh - 6, A(k), 6);
      SR(x + 8, gy + 12, w - 16, gh - 24, c, 2);
      // hazard chevrons at both ends, pointing in
      chevrons(x + 14, cy - ch / 2, ew, ch, c, 0, 1);
      chevrons(x + w - 14 - ew, cy - ch / 2, ew, ch, c, 0, -1);
      if (g.land) {
        // the trefoil beside the words
        const tr = gh * 0.24,
          tx = x + 24 + ew + tr * 1.2;
        trefoil(tx, cy, tr, c);
        const avail = w - (tx + tr * 1.4 - x) * 2,
          jf = Math.min(gh * 0.42, fit(j, FM, avail, 999)),
          ef = Math.min(
            gh * 0.2,
            fit(e, z => FB(z, 900), avail, 999, 0.86)
          );
        TI(j, x + w / 2, cy - gh * 0.08, FM(jf), c, 'center', 'middle', 1, jf * 0.012);
        TI(e, x + w / 2, cy + gh * 0.3, FB(ef, 900), c, 'center', 'middle', 0.86);
      } else {
        // portrait: the trefoil over the words
        const avail = w - (ew + 40) * 2,
          jf = Math.min(gh * 0.27, fit(j, FM, avail, 999)),
          ef = Math.min(
            gh * 0.11,
            fit(e, z => FB(z, 900), avail, 999, 0.86)
          );
        trefoil(x + w / 2, cy - gh * 0.25, gh * 0.12, c);
        TI(j, x + w / 2, cy + gh * 0.06, FM(jf), c, 'center', 'middle', 1, jf * 0.012);
        TI(e, x + w / 2, cy + gh * 0.31, FB(ef, 900), c, 'center', 'middle', 0.86);
      }
      return;
    }
    // the band: the trefoil on a solid block, 状態 / STATUS, the state, the peak reading; a rising count lights it
    // solid for a second, swapping at 2 Hz
    const lit = big === 0 && q0 > 0 && d < 12 && hold(d),
      c = lit ? '#000' : A(k);
    FR(x, y, w, h, lit ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    FR(x + 6, y + 6, h - 12, h - 12, A('b'));
    trefoil(x + h / 2, cy, (h - 12) * 0.42, '#000');
    TI('状態', x + h + 8, cy - h * 0.13, FM(h * 0.26), c, 'left', 'middle');
    TI('STATUS', x + h + 8, cy + h * 0.2, FB(h * 0.18, 900), c, 'left', 'middle');
    const lx = x + h + 8 + h * 0.85,
      peak = rd[hotI][q],
      rt = `${sname(hs)} // ${hot.id} ${fmt(peak)} μSv/h // T+${pad(Math.floor((q * 20) / 60))}:${pad((q * 20) % 60)}`,
      rf = fT(rt, w * 0.3, h * 0.3),
      rw = MW(rt, rf),
      avail = w - (lx - x) - rw - 40,
      jf = Math.min(h * 0.56, fit(j, FM, avail * 0.36, 999)),
      jw = MW(j, FM(jf)),
      ef = Math.min(
        h * 0.52,
        fit(e, z => FB(z, 900), Math.max(10, avail - jw - 20), 999, 0.86)
      );
    TI(e, lx + 10, cy + 1, FB(ef, 900), c, 'left', 'middle', 0.86);
    TI(j, lx + 10 + MW(e, FB(ef, 900)) * 0.86 + 18, cy + 1, FM(jf), c, 'left', 'middle', 1, jf * 0.01);
    T(rt, x + w - 16, cy, rf, lit ? '#000' : A(lvK(peak)), 'right', 'middle');
  }

  /* ---------- per twos ---------- */
  function drawDyn(q) {
    X.drawImage(stat.c, 0, 0, W, H);
    const g = layout(space()),
      [t1, t2, t3, t4, t5, t6] = g.tiles;
    mapD(t1, q);
    gmD(t2, q);
    tabD(t3, q);
    specD(t4, q);
    dzD(t5, q);
    pdD(t6, q);
    band(g, q);
    X.restore();
  }

  // the badge that crosses the investigation level: when, for its chip's flash
  bd.forEach(b => {
    const i = b.cum.findIndex(v => v >= INV);
    b.qi = i >= 0 ? i : null;
  });

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = Math.min(QN, Math.floor(lt * SPS + 1e-6));
      once('in', true, () => sfx('stat'));
      once('ch' + Math.floor(lt / 2.2), lt > 0.4, () => chatS('chatter'));
      // the counter: a click every few twos at background, every other twos as the count climbs
      const r = rd[hotI][q],
        every = r >= AL ? 2 : r >= HI ? 3 : 8;
      if (q % every === 0 && q < qEnd)
        once('gm' + q, true, () => chatS('blip', clamp(1500 + Math.log10(r + 1) * 500, 1500, 3000)));
      once('hi', q >= qHigh, () => sfx('relay'));
      once('al', q >= qAlert, () => sfx('alarm'));
      once('id', q >= qId, () => sfx('punch'));
      once('sl', q >= qSeal, () => sfx('hydraulic'));
      once('lk', q >= qSeal + 4, () => sfx('lock'));
      ['hydraulic', 'fan', 'servo', 'stepper'].forEach((n, i) => once('d' + i, q >= qSteps[i], () => sfx(n)));
      once('end', q >= qEnd, () => sfx(sealedEnd ? 'stamp' : 'ok'));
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
