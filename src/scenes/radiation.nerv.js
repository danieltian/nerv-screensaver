import { X } from '../core/canvas.js';
import { TAU, chance, clamp, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Radiation monitoring, NERV version: the energy observation shot (v4-S49 / 165892, 166825): the dose across the
   level as one stepped green field over a log scale, three plateaus a sector, the eight sectors along the floor.
   - the alert level is a dashed line; whatever stands above it is cut away and stacked with orange bars;
   - a corner box reads RADIOACTIVITY : NEGATIVE, then POSITIVE (red) as the count rises; the peak dose rate under
     the title; the decontamination steps SEAL WASH VENT FILTER SURVEY as a row of boxes;
   - a strip of boxed captions along the foot, as the reference's: the state (HIGH LEVEL RADIATION APPROACHING …),
     the source and, once identified, the nuclide, OBSERVED BY MAGI;
   - at each step of the arc (alert, sealed, decontamination, the end) its giant Mincho word stands over the field
     for a second and a half (the alert's swapping on and off at 2 a second); the end's stays.
   The arc as the original's (radiation.js): background; the count rises in one sector and crosses the alert level;
   the nuclide is identified; the sector is sealed (its label red); decontamination steps the field down; LEVELS
   NORMAL / 線量正常, or in about a third (?v=sealed|normal) the levels stay up and it ends CONTAMINATION ZONE
   SEALED / 汚染区域封鎖. Same data, timing and sounds. */
const SPS = 12, // the timeline counts twos
  PLATE = 18, // twos the giant word holds
  HI = 1, // μSv/h: above background
  AL = 20, // μSv/h: the alert level
  R0 = 0.24, // the source's fall-off, in sectors
  WALL = 0.12, // what a sector's walls let through
  CW = 0.3, // the corridor's width, in sectors
  KCPM = 150, // the GM probe's counts a minute per μSv/h
  NBG = 8; // badges
const NUC = [
  { n: 'Cs-137', e: [662], a: [1], hl: '30.1 y' },
  { n: 'Co-60', e: [1173, 1332], a: [1, 0.9], hl: '5.27 y' },
  { n: 'I-131', e: [364, 637], a: [1, 0.14], hl: '8.02 d' },
  { n: 'Ir-192', e: [317, 468], a: [1, 0.55], hl: '73.8 d' },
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
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const fmt = r => (r >= 100 ? r.toFixed(0) : r >= 10 ? r.toFixed(1) : r.toFixed(2));
// the field's log scale: 0.01 μSv/h at the floor, 1000 at the top
const lv = r => clamp((Math.log10(Math.max(r, 0.01)) + 2) / 5, 0, 1);

EVN('radiation', { tv: 1.3, eoe: 1.3, rb: 1.0 }, 'tension', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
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

  // the field: three sample points a sector, across its middle
  const pts = [];
  for (let s = 0; s < 8; s++) {
    const r = secR(s);
    for (const f of [0.2, 0.5, 0.8]) {
      const p = [r.a0 + f, (r.c0 + r.c1) / 2];
      pts.push({ s, g: gain(p, s), bg: 0.04 + hash(s * 3 + f * 7 + P) ** 2 * 0.22 });
    }
  }
  const rate = (j, q) => {
    const o = pts[j];
    return o.bg * jit(q, j + 20, 0.3) + S(q) * o.g * (o.s === hs ? 1 : leakF(q)) * jit(q, j + 70, 0.08);
  };

  // the state: English, Japanese, colour, from, giant word (0 none, 1 held, 2 swapping)
  function stateAt(q) {
    if (q >= qEnd)
      return sealedEnd
        ? ['CONTAMINATION ZONE SEALED', '汚染区域封鎖', 'r', qEnd, 1]
        : ['LEVELS NORMAL', '線量正常', 'g', qEnd, 1];
    if (q >= qDecon) return ['DECONTAMINATION', '除染作業中', 'b', qDecon, 1];
    if (q >= qSeal) return [`SECTOR ${sname(hs)} SEALED`, '区画封鎖', 'r', qSeal, 1];
    if (q >= qAlert) return ['RADIATION ALERT', '放射線警報', 'r', qAlert, 2];
    if (q >= qHigh) return ['HIGH LEVEL RADIATION APPROACHING', '計数率上昇', 'b', qHigh, 0];
    return ['BACKGROUND LEVELS', '平常値', 'a', -99, 0];
  }

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) return { port, m: 40, x0: 92, x1: w - 40, base: 772, hmax: 430, wy: 236, fy: 828 };
    // a tall screen: the title and the corner box in a row, the readouts, the word, the field, the captions
    const base = h - 300,
      short = h < 1500;
    return {
      port,
      m: 50,
      x0: 96,
      x1: w - 40,
      base,
      hmax: Math.min(900, base - (short ? 540 : 660)),
      wy: short ? 420 : 480,
      jf: short ? 100 : 150,
      fy: h - 250,
    };
  }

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

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { m, x0, x1, base, hmax } = g,
        fw = x1 - x0,
        n = pts.length,
        sw = fw / n,
        yv = v => base - v * hmax,
        lim = yv(lv(AL)),
        [se, sj, sk, sq0, sbig] = stateAt(q),
        rising = q >= qHigh && !(q >= qEnd && !sealedEnd);

      /* --- the field --- */
      // the log scale
      pen(A('a', 0.3), 1, [3, 7]);
      X.beginPath();
      for (let d = -1; d <= 3; d++) {
        const y = yv(lv(10 ** d));
        X.moveTo(x0, y);
        X.lineTo(x1, y);
      }
      X.stroke();
      pen(A('a'), 1);
      for (let d = -1; d <= 3; d++)
        T(d < 0 ? '0.1' : String(10 ** d), x0 - 10, yv(lv(10 ** d)), FC(16, 700), A('a', 0.8), 'right', 'middle');
      T('μSv/h', x0 - 10, yv(1) - 30, FC(15, 700), A('a', 0.8), 'right', 'middle');
      // the plateaus, joined by short slopes
      X.beginPath();
      X.moveTo(x0, base);
      for (let j = 0; j < n; j++) {
        const y = yv(lv(rate(j, q))),
          xa = x0 + j * sw;
        X.lineTo(xa + sw * 0.14, y);
        X.lineTo(xa + sw * 0.86, y);
      }
      X.lineTo(x1, base);
      X.closePath();
      X.save();
      X.clip();
      FR(x0, lim, fw, base - lim, A('g'));
      // the excess over the alert level: stacked orange bars
      X.fillStyle = A('a');
      for (let y = lim - 6; y > base - hmax - 10; y -= 15) X.fillRect(x0, y - 9, fw, 9);
      X.restore();
      // the alert level
      pen(A(q >= qAlert && !(q >= qEnd && !sealedEnd) ? 'r' : 'a'), 2, [12, 8]);
      X.beginPath();
      X.moveTo(x0, lim);
      X.lineTo(x1, lim);
      X.stroke();
      X.setLineDash([]);
      T(`ALERT LEVEL  ${AL} μSv/h`, x1, lim - 10, FC(18, 700), A(q >= qAlert ? 'r' : 'a'), 'right');
      // the floor and the sectors
      FR(x0, base, fw, 4, A('a'));
      for (let s = 0; s < 8; s++) {
        const x = x0 + (s * 3 + 1.5) * sw,
          sealed = s === hs && q >= qSeal;
        if (sealed) lbox(sname(s) + ' SEALED', x, base + 14, 17, 'r', true, 'center', null);
        else T(sname(s), x, base + 26, FC(18, 700), A(s === hs && rising ? 'b' : 'a'), 'center', 'middle');
        if (s) FR(x0 + s * 3 * sw - 1, base, 2, 12, A('a'));
      }

      /* --- the corner pieces --- */
      const peak = rd[hotI][q],
        pk = peak >= AL ? 'r' : peak >= HI ? 'b' : 'a',
        rk = q < qHigh || (q >= qEnd && !sealedEnd) ? 'a' : 'r',
        rw = q < qHigh || (q >= qEnd && !sealedEnd) ? 'NEGATIVE' : 'POSITIVE',
        rFill = rk === 'r' && q - qHigh < 12 && hold(q - qHigh);
      const title = (x, y) =>
        cap('RADIATION OBSERVATIONAL DATA', `放射線監視   LEVEL B${lvl}   ${st.length} POSTS`, x, y, port ? 28 : 30);
      const peakBox = (x, y) =>
        mbox(
          [
            ['PEAK DOSE RATE  ' + sname(hot.s) + ' // ' + hot.id, 0.62],
            [fmt(peak) + ' μSv/h', 1.5],
          ],
          x,
          y,
          30,
          pk
        );
      const ladder = (x, y, al) => {
        const bw = 96,
          gp = 10,
          tw = STEPS.length * (bw + gp) - gp,
          lx = al === 'right' ? x - tw : x;
        T('DECONTAMINATION', lx, y - 10, FC(17, 700), A('a'));
        STEPS.forEach(([j, e], i) => {
          const [a, b] = lad[i],
            done = q >= b,
            now = q >= a && !done;
          // the step's colour (dim until it starts), whether its box is solid, its word
          let col = A('a', 0.35),
            word = e,
            fill = false;
          if (done) {
            col = A(i === 4 && sealedEnd ? 'r' : 'g');
            fill = i === 4;
            if (i === 4) word = sealedEnd ? 'FAIL' : 'PASS';
          } else if (now) {
            col = A(i ? 'b' : 'r');
            fill = q - a >= 6 || hold(q - a);
          }
          const bx = lx + i * (bw + gp);
          if (fill) FR(bx, y, bw, 52, col);
          else SR(bx + 1, y + 1, bw - 2, 50, col, done || now ? 2.5 : 1.5);
          const c = fill ? '#000' : col;
          T(j, bx + bw / 2, y + 18, FM(18, 900), c, 'center', 'middle');
          T(word, bx + bw / 2, y + 40, FB(14, 900), c, 'center', 'middle', 0.9);
        });
      };
      if (!port) {
        title(m, 36);
        lbox('RADIOACTIVITY : ' + rw, w - m, 36, 26, rk, rFill, 'right', null);
        peakBox(m, 118);
        ladder(w - m, 120, 'right');
      } else {
        title(m, 50);
        lbox('RADIOACTIVITY : ' + rw, w - m, 50, 24, rk, rFill, 'right', null);
        peakBox(m, 150);
        ladder(m, 300, 'left');
      }

      /* --- the giant word of the state, over the field for 1.5 s; the end's stays --- */
      if (sbig) {
        const d = q - sq0,
          on = q >= qEnd || d < PLATE ? (sbig === 2 && d < 12 ? hold(d) : true) : false;
        if (on) {
          const jf = Math.min(
              port ? g.jf : 120,
              fit(sj, z => FM(z, 900), w - 100, 999)
            ),
            cx = port ? w / 2 : w / 2 + 120;
          TI(sj, cx, g.wy, FM(jf, 900), A(sk), 'center', 'middle');
          TI(se, cx, g.wy + jf * 0.78, FB(30, 900), A(sk), 'center', 'middle', 0.9);
        }
      }

      /* --- the strip of captions along the foot --- */
      const capS = [
        [se, sk, sbig > 0 && (q >= qEnd || (q - sq0 >= 6 ? true : hold(q - sq0)))],
        [
          q >= qId ? `NUCLIDE : ${nuc.n}  ${nuc.e[0]} keV  T½ ${nuc.hl}` : `SOURCE : SECTOR ${sname(hs)}`,
          q >= qId ? 'b' : 'a',
          false,
        ],
        ['OBSERVED BY MAGI', 'a', false],
      ];
      if (!port) {
        const cw = (fw + (x0 - m)) / 3;
        capS.forEach(([s, k, f], i) => lbox(s, m + i * cw, g.fy, 19, k, f, 'left', null));
      } else capS.forEach(([s, k, f], i) => lbox(s, m, g.fy + i * 58, 20, k, f, 'left', null));
      X.restore();
    },
  });
});
