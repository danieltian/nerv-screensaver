import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  fr = t => Math.round(t * 24) * AF,
  SQ3 = Math.sqrt(3),
  NCOL = 9, // columns each side of the centre one
  N0 = 19, // cells in the centre column
  NH = 2 * N0 - 1, // half-rows, top to bottom
  NB = 8; // bands: the cage's sections
/* The bundle's cells, flat-topped hexagons in columns (the still's packing), in units of a cell's radius from the
   bundle's centre: the centre column 19 tall, each column out one shorter, so the outline is a hexagon standing on
   a point. Each cell's half-row (0 at the top) puts it in one of eight horizontal bands. */
const CELLS = [];
for (let c = -NCOL; c <= NCOL; c++) {
  const n = N0 - Math.abs(c);
  for (let j = 0; j < n; j++) {
    const y = (j - (n - 1) / 2) * SQ3,
      hr = Math.round(y / (SQ3 / 2)) + N0 - 1;
    CELLS.push({ c, x: 1.5 * c, y, hr, b: Math.floor((hr * NB) / NH) });
  }
}
// each band's cells in the order the resin reaches them: the bottom half-row first, the front a little ragged
const BAND = Array.from({ length: NB }, (_, b) => {
  const cs = CELLS.filter(q => q.b === b),
    k = q => -q.hr + hash(q.c * 13.1 + q.hr * 7.7 + 0.5) * 1.8;
  cs.sort((p, q) => k(p) - k(q));
  return {
    cs,
    y: cs.reduce((a, q) => a + q.y, 0) / cs.length, // its middle
    xr: Math.max(...cs.map(q => q.x)) + 1, // its right edge
  };
});
const hexTo = (p, cx, cy, r) => {
  p.moveTo(cx + r, cy);
  for (let i = 1; i < 6; i++) p.lineTo(cx + r * Math.cos((i * Math.PI) / 3), cy + r * Math.sin((i * Math.PI) / 3));
  p.closePath();
};

/* Containment injection, NERV version: the J.A. FUEL BUNDLE (68039 / 69981: a hexagonal bundle of cells in a red
   grid, concentric rings with radial spokes round it, scale figures up the left and along the top, a column of
   boxed labels on the right; in 69981 the cells turn from the bottom up). The cage's cross-section is the bundle,
   edge to edge with its rings and grid:
   - its eight sections are horizontal bands, each named in the label column on the right (SECT 01 … 08), joined to
     its band by its feed line: fat green while its nozzle is open, a red valve block while it is shut;
   - the resin rises through each band from the band's bottom row in held steps, turning dark cells green, each
     band at its own section's pace; the cure then turns them orange from the bottom up, band by band, one white
     cel as a band sets;
   - a leak (?v=leak|clean as the original) blinks its band's cells red two-cel while its level falls, the band's
     label a red LEAK slab; the valve shuts and it refills;
   - the fill % giant (the cure % while it hardens), the phase on a slab under it (LEAK DETECTED swapping, the end
     SOLIDIFIED / 硬化完了 held green), the four pumps as boxed plates along the foot (RUN with their pressure).
   Same random draws, timeline and sounds as the original (bakelite.js). */
EVN('bakelite', { tv: 1.2, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    leak = pin === 'leak' || (pin !== 'clean' && chance(0.4)),
    NS = 8, // sections
    NL = 24, // fill steps a section
    cage = pad(ri(1, 14)),
    cap3 = ri(9, 14) * 100, // m³ a section
    sd = rr(0, 99),
    clk0 = ri(2, 40) * 60 + ri(0, 59),
    t0 = fr(rr(0.35, 0.5)),
    ord = shuffle([...Array(NS).keys()]),
    S = [];
  for (let i = 0; i < NS; i++) {
    const tO = fr(t0 + 0.25 + ord.indexOf(i) * 3 * AF); // the nozzle opens
    S.push({ i, tO, tS: tO + 10 * AF, D: rr(3.6, 4.2), per: ri(2, 4), ph: ri(0, 3), p: i >> 1, q: rr(0.85, 1.1) });
  }
  const beat = (s, lt) => (Math.floor((lt * 24 + s.ph) / s.per) * s.per - s.ph) * AF,
    base = (s, q) => {
      const u = clamp((q - s.tS) / s.D, 0, 1);
      return Math.floor((1 - (1 - u) ** 1.25) * NL + 1e-6);
    };
  let Lk = null;
  if (leak) {
    Lk = S[ri(1, NS - 2)];
    Lk.tL0 = fr(Lk.tS + Lk.D * rr(0.42, 0.52));
    Lk.tV = fr(Lk.tL0 + rr(1.0, 1.2));
    Lk.tR = fr(Lk.tV + rr(0.55, 0.7));
    Lk.l0 = base(Lk, Lk.tL0);
    Lk.lV = Math.max(2, Lk.l0 - Math.floor((Lk.tV - Lk.tL0) * 7));
  }
  function level(s, lt) {
    const q = beat(s, lt);
    if (!s.tL0 || q < s.tL0) return base(s, q);
    if (q < s.tV) return Math.max(s.lV, s.l0 - Math.floor((q - s.tL0) * 7));
    if (q < s.tR) return s.lV;
    return Math.min(NL, s.lV + Math.floor((q - s.tR) * 9));
  }
  for (const s of S) {
    let f = Math.round(s.tS * 24);
    while (f < 30 * 24 && level(s, f * AF) < NL) f++;
    s.tF = f * AF;
    s.tC = s.tF + 2 * AF;
  }
  const tAllIn = Math.max(...S.map(s => s.tS)),
    tFull = Math.max(...S.map(s => s.tF)),
    tH0 = fr(tFull + 0.5),
    DH = rr(2.3, 2.6),
    byFull = [...S].sort((a, b) => a.tF - b.tF);
  byFull.forEach((s, k) => (s.hs = tH0 + k * 2 * AF));
  const tH1 = fr(Math.max(...S.map(s => s.hs)) + DH + 2 * AF),
    dur = tH1 + 2.2;
  const open = (s, lt) => lt >= s.tO && lt < s.tC && !(s.tV && lt >= s.tV && lt < s.tR),
    hard = (s, lt) => clamp((quant(lt, 12) - s.hs) / DH, 0, 1),
    stg = h => (h <= 0 ? 0 : h >= 1 ? 4 : 1 + Math.floor(h * 3)),
    hAvg = lt => S.reduce((a, s) => a + hard(s, lt), 0) / NS,
    vol = lt => Math.round(S.reduce((a, s) => a + (level(s, lt) / NL) * cap3 * s.q, 0)),
    VMAX = S.reduce((a, s) => a + cap3 * s.q, 0);
  const P = [0, 1, 2, 3].map(p => {
    const ss = S.filter(s => s.p === p);
    return {
      ss,
      t0: fr(t0 + p * 4 * AF),
      t1: Math.max(...ss.map(s => s.tC)),
      a0: rr(0, TAU),
      pr: rr(2.2, 2.8),
      lk: ss.includes(Lk),
    };
  });
  const run = (p, lt) => lt >= p.t0 && lt < p.t1;
  function pres(p, lt) {
    if (!run(p, lt)) return 0;
    const q = quant(lt, 12),
      up = clamp((q - p.t0) / 0.33, 0, 1),
      j = (hash(Math.floor(q * 12) * 1.7 + p.a0 * 9 + sd) - 0.5) * 0.08;
    return p.pr * up * (p.lk && lt >= Lk.tL0 && lt < Lk.tV ? 0.48 : 1) + j * up;
  }
  // the original's resin readouts' draws (temperature, peak, viscosity), kept for the random state
  void [rr(21, 24), rr(50, 60), rr(0.8, 1.1)];
  void clk0;

  const PH = [
    [0, 'STANDBY', '待機', 'a'],
    [t0, 'INJECTING', '注入開始', 'a'],
    [tAllIn, 'FILLING', '充填中', 'a'],
  ];
  if (Lk)
    PH.push(
      [Lk.tL0, 'LEAK DETECTED', '漏出検知', 'r'],
      [Lk.tV, 'VALVE SHUT', '弁閉鎖', 'b'],
      [Lk.tR, 'REFILL', '再注入', 'a']
    );
  PH.push(
    [tFull, 'FILL COMPLETE', '充填完了', 'g'],
    [tH0, 'HARDENING', '硬化中', 'a'],
    [tH1, 'SOLIDIFIED', '硬化完了', 'g']
  );
  PH.sort((a, b) => a[0] - b[0]);
  const phase = lt => {
    let i = 0;
    while (i + 1 < PH.length && lt >= PH[i + 1][0]) i++;
    return i;
  };

  // ---- layout: the bundle with its scales, the label column right of it, the readouts right of that (above and
  // below the bundle on a tall screen) ----
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}x${h}`;
    if (key === gk) return G;
    gk = key;
    let g;
    if (!port) {
      const M = 48,
        RW = clamp(w - 1060, 260, 620),
        rx0 = w - M - RW,
        lx = rx0 - 190,
        r = Math.min(24.2, (lx - 150) / 29);
      g = { M, r, X0: lx - 40 - 14.5 * r, Y0: 468, lx, lfs: 20, pct: true, rd: [rx0, w - M] };
    } else {
      const M = 40,
        short = h < 1500,
        e1 = short ? 330 : 600, // the readouts end
        ph = short ? 62 : 74, // the pumps' plates, two by two
        y1 = h - 50 - 2 * ph - 10 - 30, // the bundle's room ends
        r = Math.min((w - 2 * M - 66 - 100 - 24) / 29, (y1 - e1 - 120) / (N0 * SQ3)),
        lx = w - M - 100;
      g = {
        M,
        r,
        X0: lx - 24 - 14.5 * r,
        Y0: (e1 + 120 + y1) / 2,
        lx,
        lfs: 18,
        pct: false,
        short,
        ph,
        py: h - 50 - 2 * ph - 10,
      };
    }
    Object.assign(g, { port, w, h, Hb: N0 * SQ3 * g.r, Rb: (N0 * SQ3 * g.r) / 2 });
    return (G = g);
  }

  // ---- the still parts, one picture: the rings and spokes, the grid and its scales, the empty cells ----
  const board = {};
  function plate(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { r, X0, Y0, Hb, Rb, w, h } = g,
        O = A('a'),
        top = Y0 - Hb / 2,
        bot = Y0 + Hb / 2,
        left = X0 - 14.5 * r,
        right = X0 + 14.5 * r;
      // the rings round the bundle, spokes between them
      const RR = [1.04, 1.16, 1.3, 1.6, 1.95].map(k => k * Rb);
      pen(A('w', 0.5), 2.5);
      X.beginPath();
      for (const R of RR) {
        X.moveTo(X0 + R, Y0);
        X.arc(X0, Y0, R, 0, TAU);
      }
      const spoke = (r0, r1, n, off) => {
        for (let i = 0; i < n; i++) {
          const a = ((i + off) / n) * TAU;
          X.moveTo(X0 + Math.cos(a) * r0, Y0 + Math.sin(a) * r0);
          X.lineTo(X0 + Math.cos(a) * r1, Y0 + Math.sin(a) * r1);
        }
      };
      spoke(RR[0], RR[1], 36, 0);
      spoke(RR[1], RR[2], 36, 0.5);
      spoke(RR[2], RR[3], 18, 0.25);
      spoke(RR[3], RR[4], 18, 0.75);
      X.stroke();
      // the grid: a line every 2 m up the left scale, one at every other column along the top
      const fs = 20,
        f = FB(fs / 0.72, 900),
        sx = left - 26;
      pen(A('a', 0.85), 2.5);
      X.beginPath();
      for (let m = 2; m <= 38; m += 2) {
        const y = bot - (m / 40) * Hb;
        X.moveTo(sx + 4, y);
        X.lineTo(right + 10, y);
      }
      for (let c = -NCOL; c <= NCOL; c += 2) {
        const x = X0 + 1.5 * c * r;
        X.moveTo(x, top - 30);
        X.lineTo(x, h);
      }
      X.stroke();
      for (let m = 2; m <= 38; m += 2) T(pad(m), sx, bot - (m / 40) * Hb, f, O, 'right', 'middle', 0.86);
      T('EL.m', sx, top - 28, FB(15 / 0.72, 900), O, 'right', 'alphabetic', 0.86);
      for (let c = -NCOL; c <= NCOL; c += 2) {
        const x = X0 + 1.5 * c * r;
        FR(x - 19, top - 58, 38, 28, '#000');
        T(pad(c + NCOL + 1), x, top - 36, f, O, 'center', 'alphabetic', 0.86);
      }
      // the bundle: black behind it, every cell dark with a thin outline
      const back = new Path2D(),
        cell = new Path2D();
      for (const q of CELLS) {
        hexTo(back, X0 + q.x * r, Y0 + q.y * r, r * 1.04);
        hexTo(cell, X0 + q.x * r, Y0 + q.y * r, r * 0.86);
      }
      X.fillStyle = '#000';
      X.fill(back);
      X.fillStyle = A('a', 0.12);
      X.fill(cell);
      pen(A('a', 0.5), 1.5);
      X.stroke(cell);
      // the sections' boundaries: the cell edges between two bands, a fat zigzag across the bundle (each pair of
      // neighbours once: the one below, and those below right and below left)
      const at = new Map(CELLS.map(q => [`${q.c},${q.hr}`, q]));
      pen(A('w', 0.85), 3);
      X.beginPath();
      for (const q of CELLS)
        for (const [dc, dh, ang] of [
          [0, 2, 90],
          [1, 1, 30],
          [-1, 1, 150],
        ]) {
          const o = at.get(`${q.c + dc},${q.hr + dh}`);
          if (!o || o.b === q.b) continue;
          const a0 = ((ang - 30) * Math.PI) / 180,
            a1 = ((ang + 30) * Math.PI) / 180,
            cx = X0 + q.x * r,
            cy = Y0 + q.y * r;
          X.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
          X.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
        }
      X.stroke();
      void w;
    });
  }

  // a pump's plate: its number and sections, RUN (green) / STOP / LOW (red, during the leak) and its pressure
  function pump(p, lt, x, y, w, h) {
    const q = P[p],
      on = run(q, lt),
      low = q.lk && Lk && lt >= Lk.tL0 && lt < Lk.tV,
      k = low ? 'r' : on ? 'g' : 'a',
      c = A(k),
      fs = Math.min(18, h * 0.26, w / 9);
    FR(x, y, w, h, '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, c, 3);
    T('PUMP:' + pad(p + 1), x + 10, y + 8 + fs, FB(fs / 0.72, 900), c, 'left', 'alphabetic', 0.84);
    T(
      `S${pad(2 * p + 1)}·${pad(2 * p + 2)}`,
      x + w - 10,
      y + 8 + fs,
      FB(fs / 0.72, 900),
      c,
      'right',
      'alphabetic',
      0.84
    );
    const ws = Math.min(h * 0.34, w / 6.4),
      wf = FB(ws / 0.72, 900);
    T(low ? 'LOW' : on ? 'RUN' : 'STOP', x + 10, y + h - 9, wf, c, 'left', 'alphabetic', 0.84);
    T(pres(q, lt).toFixed(2) + ' MPa', x + w - 10, y + h - 9, FB(fs / 0.72, 900), c, 'right', 'alphabetic', 0.84);
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const p of P) once('p' + p.t0, lt >= p.t0, () => chatS('relay'));
      for (const s of S) {
        once('o' + s.i, lt >= s.tO, () => chatS('tick'));
        once('c' + s.i, lt >= s.tC, () => chatS('lock'));
      }
      once('fill', lt >= tAllIn, () => sfx('chatter'));
      if (Lk) {
        once('leak', lt >= Lk.tL0, () => (sfx('alarm'), sfx('ng')));
        once('shut', lt >= Lk.tV, () => sfx('lock'));
        once('refill', lt >= Lk.tR, () => sfx('relay'));
      }
      once('full', lt >= tFull, () => sfx('ok'));
      once('hard', lt >= tH0, () => sfx('field'));
      for (const s of S) once('h' + s.i, lt >= s.hs + DH, () => chatS('blip', 1700 + s.i * 90));
      once('fin', lt >= tH1, () => (sfx('stamp'), sfx('ok')));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { M, r, X0, Y0, lx } = g,
        pi = phase(lt),
        [tBeg, en, jp, k] = PH[pi],
        fin = en === 'SOLIDIFIED';

      putBoard(plate(g));

      // ---- the cells: green as the resin reaches them, orange as they cure, red two-cel in a leaking band ----
      const P2 = { g: new Path2D(), a: new Path2D(), r: new Path2D(), w: new Path2D() };
      for (let b = 0; b < NB; b++) {
        const s = S[b],
          { cs } = BAND[b],
          n = cs.length,
          nf = Math.round((level(s, lt) / NL) * n),
          hd = hard(s, lt),
          set = stg(hd) >= 4,
          nc = set ? n : Math.floor(hd * n),
          lk = s.tL0 && lt >= s.tL0 && lt < s.tV,
          kk = set && lt < s.hs + DH + AF ? 'w' : lk ? (flip(lt - s.tL0, 5) ? 'r' : null) : null;
        for (let j = 0; j < nf; j++) {
          const key = kk || (j < nc ? 'a' : 'g');
          if (key !== null) hexTo(P2[key], X0 + cs[j].x * r, Y0 + cs[j].y * r, r * 0.86);
        }
      }
      for (const key of 'garw') {
        X.fillStyle = A(key);
        X.fill(P2[key]);
      }

      // ---- the label column: each section's name boxed, its feed line to its band ----
      {
        const fs = g.lfs;
        for (let b = 0; b < NB; b++) {
          const s = S[b],
            y = Y0 + BAND[b].y * r,
            xe = X0 + BAND[b].xr * r + 6,
            lv = level(s, lt),
            hd = hard(s, lt),
            st = stg(hd),
            lk = s.tL0 && lt >= s.tL0 && lt < s.tV,
            shut = s.tV && lt >= s.tV && lt < s.tR;
          // the feed line: fat green while the nozzle is open, a red valve block while it is shut
          if (open(s, lt)) FR(xe, y - 5, lx - 10 - xe, 10, A('g'));
          else FR(xe, y - 1.5, lx - 10 - xe, 3, A(shut ? 'r' : 'a', 0.85));
          if (shut) FR((xe + lx) / 2 - 14, y - 14, 28, 28, A('r'));
          let kk = 'a',
            fill = false,
            word = pad(Math.round((lv / NL) * 100), 3) + '%';
          if (lk) ((kk = 'r'), (fill = flip(lt - s.tL0, 5)), (word = 'LEAK'));
          else if (shut) ((kk = 'r'), (word = 'SHUT'));
          else if (st >= 4) ((fill = true), (word = 'SET'));
          else if (st) word = 'CURE';
          else if (lv >= NL) ((kk = 'g'), (word = 'FULL'));
          const bw = lbox('SECT ' + pad(b + 1), lx, y - fs * 0.725, fs, kk, fill, 'left', '#000');
          if (g.pct) {
            FR(lx + bw + 2, y - fs * 0.75, 106, fs * 1.5, '#000');
            T(word, lx + bw + 10, y, FB((fs * 0.9) / 0.72, 900), A(kk), 'left', 'middle', 0.84);
          }
        }
      }

      // ---- the readouts: the title, the fill % giant, the phase on a slab, the pumps ----
      const curing = lt >= tH0,
        pct = curing ? hAvg(lt) * 100 : lt >= tFull ? 100 : (vol(lt) / VMAX) * 100,
        pk = fin ? 'g' : curing ? 'a' : 'g',
        ps = pad(Math.floor(pct), 3) + '%',
        blank = pi > 0 && lt - tBeg < AF,
        solid =
          en === 'LEAK DETECTED'
            ? flip(lt - tBeg, 5)
            : fin
              ? lt - tBeg > 1.2 || flip(lt - tBeg, 5)
              : en === 'VALVE SHUT' || en === 'FILL COMPLETE';
      const pw100 = MW('100%', FB(100, 900)) * 0.62;
      // the phase's slab: k its colour, solid or outlined; one white cel at each change
      function slab(x, y, sw, sh) {
        const c = blank ? A('w') : A(k),
          on = blank || solid;
        FR(x, y, sw, sh, on ? c : '#000');
        if (!on) SR(x + 2, y + 2, sw - 4, sh - 4, c, 4);
        const ink = on ? '#000' : c,
          jf = FM(Math.min(sh * 0.34, 40), 900),
          eh = Math.min(sh * 0.42, ((sw - 44) / (MW(en, FB(100, 900)) * 0.62)) * 72);
        big(en, x + 22, y + sh * 0.12 + eh, eh, ink);
        TI(jp, x + 22, y + sh - sh * 0.12, jf, ink, 'left', 'alphabetic');
      }
      function title(x, y, fs, maxW) {
        const f = Math.min(
            fs,
            fit(`BAKELITE CAGE ${cage}`, z => FC(z, 700), maxW - fs, 99)
          ),
          sub = maxW < 380 ? 'ベークライト注入' : 'ベークライト注入 // CONTAINMENT INJECTION',
          sf = FC(Math.max(15, Math.min(18, maxW / 24)), 700);
        FR(
          x - 14,
          y - 14,
          Math.max(MW(`BAKELITE CAGE ${cage}`, FC(f, 700)) + f + 28, MW(sub, sf) + 28),
          f * 1.45 + 58,
          '#000'
        );
        const bw = lbox(`BAKELITE CAGE ${cage}`, x, y, f, 'a', false, 'left', '#000');
        SR(x - 5, y - 5, bw + 10, f * 1.45 + 10, A('a'), 2);
        T(sub, x, y + f * 1.45 + 30, sf, A('a'));
      }
      function giant(x, y, ch) {
        FR(x - 12, y - ch - 46, pw100 * (ch / 72) + 24, ch + 58, '#000');
        T(curing ? 'CURE  硬化' : 'FILL  充填', x, y - ch - 18, FB(18 / 0.72, 900), A('a'), 'left', 'alphabetic', 0.86);
        big(ps, x, y, ch, A(pk));
      }
      if (!port) {
        const [x0, x1] = g.rd,
          rw = x1 - x0,
          ch = Math.min(170, ((rw - 10) / pw100) * 72),
          sh = clamp(rw * 0.2, 84, 110),
          // the pumps two by two, or (a narrow column) one under another
          n = rw < 400 ? 1 : 2,
          pw = (rw - 12 * (n - 1)) / n,
          ph = n === 1 ? 52 : 74,
          py = 866 - (4 / n) * (ph + 10) + 10;
        title(x0, 40, 32, rw);
        giant(x0, 160 + 30 + ch, ch);
        slab(x0, 160 + 30 + ch + 36, rw, sh);
        for (let p = 0; p < 4; p++) pump(p, lt, x0 + (p % n) * (pw + 12), py + Math.floor(p / n) * (ph + 10), pw, ph);
      } else {
        const x0 = M,
          x1 = w - M,
          rw = x1 - x0;
        title(x0, g.short ? 36 : 44, g.short ? 28 : 32, rw);
        if (g.short) {
          const ch = 118;
          giant(x0, 160 + 26 + ch, ch);
          slab(x0 + 330, 168, rw - 330, 124);
        } else {
          const ch = 200;
          giant(x0, 190 + 30 + ch, ch);
          slab(x0, 190 + 30 + ch + 40, rw, 110);
        }
        const pw = (rw - 12) / 2;
        for (let p = 0; p < 4; p++) pump(p, lt, x0 + (p % 2) * (pw + 12), g.py + (p >> 1) * (g.ph + 10), pw, g.ph);
      }
      X.restore();
    },
  });
});
