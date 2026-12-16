import { X } from '../core/canvas.js';
import { chance, clamp, flip, fw, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, brackets, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
const prof = u => {
  const a = 0.28,
    v = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) return (0.5 * v * u * u) / a;
  if (u < 1 - a) return 0.5 * v * a + v * (u - a);
  return 1 - (0.5 * v * (1 - u) ** 2) / a;
};
const LV = [
  ['SURFACE', '地上', 'SURF'],
  ...Array.from({ length: 7 }, (_, i) => [`LEVEL ${i + 1}`, `第${fw(i + 1)}層`, `L${i + 1}`]),
  ['CAGE DECK', 'ケージ', 'CAGE'],
];
const CARGO = [
  'LCL TANK',
  'N2 CYLINDER',
  'CABLE DRUM',
  'COOLANT PACK',
  'FUEL CELL',
  'BATTERY UNIT',
  'RELAY RACK',
  'SENSOR POD',
  'MAGI BOARD',
  'MED SUPPLY',
  'FOOD STORES',
  'TOOL CART',
  'SPARE PUMP',
  'AMMO CRATE',
  'STEEL BEAM',
  'GENERATOR',
  'FILTER BANK',
  'SEAL PLATE',
];
// the level names down the board
const LN = i => (i === 0 ? 'SURFACE' : i === LV.length - 1 ? 'CAGES' : `LV-${i}`);

/* Freight elevators, NERV version: the COOLANT CIRCULATION CYCLE board (83956 / 84206: a row of tall columns ruled
   in thin double orange lines, each headed No.1 … No.5 with its state word, FULL in green or STOP in red, a giant
   numeral in each, yellow rails down the board's sides; drawn flat). The shafts in elevation fill the board:
   - one tall column a shaft, headed by its giant number and a state cell (STBY, DOORS, RUN ▼, ARRIVED in green,
     HOLD, STOP); the level lines run across the whole width, SURFACE, LV-1 … CAGES boxed down the left with their
     depths, a landing tick in each shaft at each level;
   - each car a labelled plate hanging on its rope in its shaft (car number, ▲ / ▼, load in t): outlined while it
     waits, lit white while its doors close (two-cel) and while it runs, stepping on twos, green once it lands; the
     level it is bound for bracketed, the bracket blinking at 3 Hz;
   - the emergency brake (?v=brake|clean as the original): the braking car's column turns red with STOP in its
     header and its numeral red, its plate swapping red and outlined; every other moving car HOLDs; then BRAKE
     RELEASED;
   - at the right (above the board on a tall screen) the title, the status slab (black words on the state's colour,
     red and swapping during the brake, green at the end), the count of cars at their destination giant (04 / 07),
     the cars in motion and the jobs, and a key to the plates.
   Same random draws, timeline and sounds as the original (freight.js). */
EVN('freight', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    brake = pin === 'brake' || (pin !== 'clean' && chance(0.45)),
    grp = pick(['A', 'B', 'C', 'D', 'F']),
    route = ri(1, 6),
    clk0 = ri(3, 50) * 60 + ri(0, 59),
    NL = LV.length,
    dep = [0];
  for (let i = 1; i < NL; i++) dep.push(dep[i - 1] + ri(6, 15) * 10);
  const fy = dep.map((d, i) => 0.62 * (i / (NL - 1)) + 0.38 * (d / dep[NL - 1]));
  const n = pick([6, 7, 7, 8, 8]),
    CAP = 8.4,
    cargo = () => ({ cg: `${pick(CARGO)} ${pad(ri(1, 48))}`, ld: rr(4, 96) }),
    cars = Array.from({ length: n }, (_, k) => {
      const s0 = ri(0, NL - 1);
      let d;
      do d = ri(0, NL - 1);
      while (Math.abs(d - s0) < 2);
      return { k, no: k + 1, s0, legs: [{ a: s0, b: d, ...cargo() }], key: Math.abs(d - s0) + rr(-3, 3) };
    });
  const legT = (g, tC) => {
    g.tC = snap(tC);
    g.tGo = g.tC + 10 * AF;
    const lv = Math.abs(g.b - g.a);
    g.Tm = snap(Math.max(0.4 + lv * 0.3, Math.min(0.45 + lv * rr(0.5, 0.66), CAP - g.tGo)));
    g.tArr = g.tGo + g.Tm;
    g.tDone = g.tArr + 8 * AF;
  };
  let td = rr(0.4, 0.65);
  cars
    .slice()
    .sort((p, q) => q.key - p.key)
    .forEach(c => {
      legT(c.legs[0], td);
      td += rr(0.28, 0.55);
    });
  for (const c of cars) {
    const g0 = c.legs[0];
    if (g0.tDone > 5.2 || !chance(0.5)) continue;
    let d;
    do d = ri(0, NL - 1);
    while (Math.abs(d - g0.b) < 1);
    const g1 = { a: g0.b, b: d, ...cargo() };
    legT(g1, g0.tDone + rr(0.6, 1.0));
    if (g1.tArr <= CAP + 0.05) c.legs.push(g1);
  }
  const jobs = cars.flatMap(c => c.legs.map((g, i) => ({ c, g, i }))).sort((p, q) => p.g.tC - q.g.tC);
  jobs.forEach((j, i) => (j.no = i + 1));
  let bc = null,
    tB = 1e9,
    HB = 0;
  if (brake) {
    bc = cars.reduce((p, q) => (q.legs[0].Tm > p.legs[0].Tm ? q : p));
    const g = bc.legs[0];
    tB = snap(g.tGo + g.Tm * rr(0.42, 0.56));
    HB = snap(rr(1.5, 1.9));
  }
  const tR = tB + HB,
    mt = lt => (lt < tB ? lt : lt < tR ? tB : lt - HB),
    tAllM = Math.max(...jobs.map(j => j.g.tDone)),
    tAll = tAllM + HB,
    held = lt => lt >= tB && lt < tR;
  void clk0;
  function carAt(c, lt) {
    const m = mt(quant(lt, 12));
    let f = fy[c.s0],
      st = 'park',
      li = -1,
      dir = 0;
    for (let i = 0; i < c.legs.length; i++) {
      const g = c.legs[i];
      if (m < g.tC) break;
      li = i;
      dir = g.b > g.a ? 1 : -1;
      if (m < g.tGo) {
        st = 'close';
        f = fy[g.a];
        break;
      }
      if (m < g.tArr) {
        st = 'run';
        f = lerp(fy[g.a], fy[g.b], prof((m - g.tGo) / g.Tm));
        break;
      }
      f = fy[g.b];
      dir = 0;
      if (m < g.tArr + AF) st = 'white';
      else if (m < g.tDone) st = 'open';
      else st = i < c.legs.length - 1 ? 'dwell' : 'done';
      if (st !== 'dwell') break;
    }
    if (held(lt) && (st === 'run' || st === 'close')) st = c === bc ? 'ebrk' : 'hold';
    const g = c.legs[Math.max(0, li)];
    return { f, st, li, dir, g, ph: flip(lt, 12) ? 1 : 0 };
  }
  function bandState(lt, anyGo) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (held(lt)) return { mode: 'brake', inv: flip(lt - tB, 5), k: 'r' };
    if (brake && lt >= tR && lt < tR + 0.9) return { mode: 'resume', inv: false, k: 'b' };
    return { mode: anyGo ? 'run' : 'stby', inv: false, k: 'a' };
  }
  // the status slab's words: the Japanese, the English and a second line
  const SLAB = {
    fin: ['搬送完了', 'ALL CARS AT DESTINATION'],
    brake: ['非常制動', 'EMERGENCY BRAKE', `CAR ${bc ? pad(bc.no) : '00'} // ALL CARS HOLD`],
    resume: ['運転再開', 'BRAKE RELEASED', 'RESUMING'],
    run: ['搬送中', 'TRANSPORT IN PROGRESS'],
    stby: ['発車待機', 'DISPATCH STANDBY'],
  };
  // a car's state as its header cell says it: the word and its colour
  const WORD = (s, lt) =>
    s.st === 'park'
      ? ['STBY', 'a']
      : s.st === 'close'
        ? ['DOORS', s.ph ? 'w' : 'a']
        : s.st === 'run'
          ? ['RUN', 'w']
          : s.st === 'white'
            ? ['ARRIVED', 'w']
            : s.st === 'open' || s.st === 'done'
              ? ['ARRIVED', 'g']
              : s.st === 'dwell'
                ? ['LOADING', 'a']
                : s.st === 'hold'
                  ? ['HOLD', 'r']
                  : ['STOP', flip(lt - tB, 5) ? 'r' : 'w'];
  const minDf = Math.min(...fy.slice(1).map((v, i) => v - fy[i]));

  /* ---------- layout: the level labels, the shafts, and the readouts at the right (above, on a tall screen) ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    let M, lw, sx0, sx1, hy0, NH, SH, by1, R;
    // R: the readouts: x0, x1, w; the title's top (ty), the slab (sy, sh), the count's label (ly) and cap height
    // (ch), the motion lines (lx, l0) and the key's left and right edges (k0, k1) and top (ky, a tall screen)
    if (!port && w < 1150) {
      // a squarish screen: the readouts in a band over the board, the title and the slab beside the count
      const half = (w - 60) * 0.52;
      M = 30;
      lw = 130;
      sx0 = M + lw + 22;
      sx1 = w - M - 10;
      hy0 = 222;
      NH = 96;
      SH = 38;
      by1 = h - 28;
      R = { x0: M, x1: M + half, w: half, ty: 22, sy: 92, sh: 104, ly: 46, ch: 116, cx: M + half + 34 };
    } else if (!port) {
      const RW = clamp(w * 0.25, 290, 470);
      M = 34;
      lw = w < 1400 ? 146 : 156;
      sx0 = M + lw + 26;
      sx1 = w - M - RW - 44;
      hy0 = 30;
      NH = 112;
      SH = 40;
      by1 = h - 30;
      const x0 = w - M - RW,
        ch = clamp(RW * 0.5, 130, 210),
        ly = 124 + 118 + 46;
      R = { x0, x1: w - M, w: RW, ty: 30, sy: 124, sh: 118, ly, ch, lx: x0, l0: ly + 22 + ch + 46, k0: x0, k1: w - M };
    } else {
      const short = h < 1500,
        x0 = 26,
        x1 = w - 26,
        sy = short ? 116 : 140,
        sh = short ? 92 : 116,
        ly = sy + sh + 36,
        l0 = ly + 24,
        lx = x0 + (x1 - x0) * 0.52;
      M = 26;
      lw = 104;
      sx0 = M + lw + 18;
      sx1 = w - M - 10;
      hy0 = short ? 424 : 560;
      NH = short ? 92 : 112;
      SH = 40;
      by1 = h - (short ? 28 : 44);
      R = { x0, x1, w: x1 - x0, short, ty: short ? 34 : 46, sy, sh, ly, ch: short ? 118 : 170, lx, l0 };
      R.k0 = lx;
      R.k1 = x1;
      R.ky = R.ty + 2; // the key at the top right, beside the title
    }
    const hy1 = hy0 + NH + SH,
      by0 = hy1 + 10,
      pitch = (sx1 - sx0) / n,
      gap = clamp(pitch * 0.12, 8, 18),
      cw = pitch - gap,
      span0 = by1 - by0 - 60,
      PH = clamp(minDf * span0 * 0.8, 30, 58),
      ly0 = by0 + PH + 8,
      span = by1 - 4 - ly0,
      yOf = f => ly0 + f * span,
      cx = k => sx0 + k * pitch + gap / 2;
    return (G = { port, w, h, M, lw, sx0, sx1, hy0, NH, SH, hy1, by0, by1, pitch, gap, cw, PH, yOf, cx, R });
  }

  // the key's items laid out in rows from the readouts' left edge: [colour, solid, word, x, y]
  function keyRows(g) {
    const R = g.R,
      f = FB(15 / 0.72, 900),
      items = [
        ['w', true, 'RUN'],
        ['g', true, 'ARRIVED'],
        ['a', false, 'STBY'],
        ['dest', false, 'DEST'],
      ],
      out = [];
    let x = R.k0,
      row = 0;
    for (const it of items) {
      const iw = 38 + MW(it[2], f) * 0.8;
      if (x > R.k0 && x + iw > R.k1) {
        x = R.k0;
        row++;
      }
      out.push([...it, x, row]);
      x += iw + 24;
    }
    // landscape: the last row at the board's foot; a tall screen: beside the title
    const y0 = g.port ? R.ky : g.by1 - 26 - row * 34;
    return out.map(([k, so, s, x, r]) => [k, so, s, x, y0 + r * 34]);
  }

  /* ---------- the board: the level lines and labels, the rails, the shafts' rules and headers' frames ---------- */
  const board = {};
  function drawBoard(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { w, M, sx0, sx1, hy0, NH, hy1, by0, by1, cw, yOf, cx, port } = g;
      // the level lines, the whole width
      pen(A('a', 0.5), 1.5);
      X.beginPath();
      for (let i = 0; i < NL; i++) {
        const y = yOf(fy[i]);
        X.moveTo(0, y);
        X.lineTo(w, y);
      }
      X.stroke();
      // the level names boxed down the left, their depths beside (under, on a tall screen)
      for (let i = 0; i < NL; i++) {
        const y = yOf(fy[i]),
          fs = port ? 18 : g.R.cx ? 16 : 20,
          d = i ? `−${pad(dep[i], 3)} m` : '±000 m';
        FR(M - 4, y - fs * 1.45 - 6, MW(LN(i), FC(fs, 700)) + fs + 8, fs * 1.45 + 2, '#000');
        lbox(LN(i), M, y - fs * 1.45 - 5, fs, i === 0 || i === NL - 1 ? 'b' : 'a', false, 'left', '#000');
        if (port) T(d, M + 2, y + 20, FB(15 / 0.72, 800), A('a'), 'left', 'alphabetic', 0.8);
        else T(d, sx0 - 22, y - 6, FB(15 / 0.72, 800), A('a'), 'right', 'alphabetic', 0.8);
      }
      // the yellow rails down the board's sides, ticked at the levels
      pen(A('b'), 4);
      X.beginPath();
      for (const x of [sx0 - 12, sx1 + 12]) {
        X.moveTo(x, hy0 - 10);
        X.lineTo(x, by1 + 30);
        for (let i = 0; i < NL; i++) {
          const y = yOf(fy[i]);
          X.moveTo(x - 9, y);
          X.lineTo(x + 9, y);
        }
      }
      X.stroke();
      // the shafts: thin double rules, the header's cells, a landing tick on each wall at each level, the head beam
      for (let k = 0; k < n; k++) {
        const x = cx(k);
        pen(A('a'), 2);
        X.strokeRect(x, hy0, cw, by1 - hy0);
        X.strokeRect(x + 5, hy0 + 5, cw - 10, by1 - hy0 - 10);
        X.beginPath();
        X.moveTo(x, hy0 + NH);
        X.lineTo(x + cw, hy0 + NH);
        X.moveTo(x, hy1);
        X.lineTo(x + cw, hy1);
        X.stroke();
        T('SHAFT', x + 11, hy0 + 22, FB(14 / 0.72, 900), A('a'), 'left', 'alphabetic', 0.8);
        FR(x + 5, by0 - 2, cw - 10, 6, A('a'));
        pen(A('a'), 4);
        X.beginPath();
        for (let i = 0; i < NL; i++) {
          const y = yOf(fy[i]);
          X.moveTo(x + 5, y);
          X.lineTo(x + 15, y);
          X.moveTo(x + cw - 15, y);
          X.lineTo(x + cw - 5, y);
        }
        X.stroke();
      }
      // the title
      const R = g.R;
      cap(
        'FREIGHT ELEVATORS',
        `貨物昇降機   GROUP ${grp} // ROUTE ${route} // ${n} SHAFTS`,
        R.x0,
        R.ty,
        port ? 26 : 24
      );
      // the key to the plates (wrapping at the readouts' right edge)
      if (R.k0 !== undefined)
        keyRows(g).forEach(([k, solid, s, x, y]) => {
          const f = FB(15 / 0.72, 900);
          if (k === 'dest') brackets(x, y - 2, 30, 24, 8, A('w'), 3);
          else if (solid) FR(x, y, 30, 20, A(k));
          else SR(x + 1.5, y + 1.5, 27, 17, A(k), 3);
          T(s, x + 38, y + 16, f, A(k === 'dest' ? 'w' : k), 'left', 'alphabetic', 0.8);
        });
    });
  }

  // a small ▲ / ▼ (dir 1 points down)
  function tri(x, y, s, dir, c) {
    X.fillStyle = c;
    X.beginPath();
    X.moveTo(x - s / 2, y - (dir * s) / 2);
    X.lineTo(x + s / 2, y - (dir * s) / 2);
    X.lineTo(x, y + (dir * s) / 2);
    X.closePath();
    X.fill();
  }

  return flickered({
    dur: Math.max(9.5, tAll + 2.4),
    draw(lt) {
      const m = mt(lt);
      once('in', true, () => sfx('stat'));
      once('lift', m >= Math.min(...jobs.map(j => j.g.tGo)), () => sfx('launch'));
      jobs.forEach((j, i) => {
        once('c' + i, m >= j.g.tC, () => chatS('relay'));
        once('a' + i, m >= j.g.tArr, () => chatS('lock'));
      });
      if (brake) {
        once('brk', lt >= tB, () => (sfx('alarm'), sfx('ng')));
        once('res', lt >= tR, () => sfx('relay'));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        S = cars.map(c => carAt(c, lt)),
        { hy0, NH, SH, hy1, by0, by1, cw, PH, yOf, cx } = g;
      putBoard(drawBoard(g));

      /* --- the shafts: the braking one red, each header's numeral and word, the rope, the bracket, the car --- */
      cars.forEach((c, k) => {
        const s = S[k],
          x = cx(k),
          ebrk = s.st === 'ebrk',
          last = s.li === c.legs.length - 1,
          home = last && (s.st === 'open' || s.st === 'done'),
          mv = s.st === 'close' || s.st === 'run' || s.st === 'hold' || ebrk;
        if (c === bc && held(lt)) {
          pen(A('r'), 3);
          X.strokeRect(x, hy0, cw, by1 - hy0);
          X.strokeRect(x + 5, hy0 + 5, cw - 10, by1 - hy0 - 10);
          X.beginPath();
          X.moveTo(x, hy0 + NH);
          X.lineTo(x + cw, hy0 + NH);
          X.moveTo(x, hy1);
          X.lineTo(x + cw, hy1);
          X.stroke();
        }
        // the numeral: green once the car is home, red while it brakes
        const nk = ebrk || (c === bc && held(lt)) ? 'r' : home ? 'g' : 'a',
          nh = Math.min(NH - 40, cw * 0.9);
        big(String(c.no), x + cw / 2, hy0 + NH - 12, nh, A(nk), 'center', 0.72);
        // the header's word (with the way it runs)
        const [wd, wk] = WORD(s, lt),
          wf = Math.min(
            SH * 0.56,
            fit(wd, z => FB(z / 0.72, 900), cw - (s.st === 'run' ? 44 : 20), 99, 0.8)
          ),
          tw = MW(wd, FB(wf / 0.72, 900)) * 0.8,
          wx = x + cw / 2 - (s.st === 'run' ? 11 : 0);
        T(wd, wx, hy0 + NH + SH / 2 + wf / 2, FB(wf / 0.72, 900), A(wk), 'center', 'alphabetic', 0.8);
        if (s.st === 'run') tri(wx + tw / 2 + 13, hy0 + NH + SH / 2, wf * 0.9, s.dir, A(wk));
        // the rope from the head beam to the car
        const yb = Math.round(yOf(s.f)),
          yt = yb - PH,
          px = x + 10,
          pw = cw - 20;
        pen(A(mv ? 'w' : 'a', mv ? 1 : 0.7), 2);
        X.beginPath();
        X.moveTo(x + cw / 2, by0 + 4);
        X.lineTo(x + cw / 2, yt);
        X.stroke();
        // the level it is bound for, bracketed (white and orange swapping at 3 Hz while it runs; red while it holds)
        if (mv) {
          const dy = yOf(fy[s.g.b]);
          brackets(
            px - 6,
            dy - PH - 6,
            pw + 12,
            PH + 12,
            Math.min(16, PH * 0.4),
            A(ebrk || s.st === 'hold' ? 'r' : flip(lt, 6) ? 'w' : 'a'),
            4
          );
        }
        // the car: a plate with its number, its way and its load
        let fill = null,
          line = A('a');
        if (s.st === 'close') s.ph ? (fill = A('w')) : (line = A('w'));
        else if (s.st === 'run' || s.st === 'white') fill = A('w');
        else if (s.st === 'open' || s.st === 'done') fill = A('g');
        else if (s.st === 'dwell') line = A('g');
        else if (s.st === 'hold') line = A('r');
        else if (ebrk) flip(lt - tB, 5) ? (fill = A('r')) : (line = A('r'));
        FR(px - 3, yt - 3, pw + 6, PH + 6, '#000');
        if (fill) FR(px, yt, pw, PH, fill);
        else SR(px + 2, yt + 2, pw - 4, PH - 4, line, 4);
        const ink = fill ? '#000' : line,
          num = pad(c.no),
          ld = `${s.g.ld.toFixed(s.g.ld < 10 ? 1 : 0)} t`;
        if (PH < 40) {
          const s1 = `${num} ${ld}`,
            fz = Math.min(
              PH * 0.5,
              fit(s1, z => FB(z / 0.72, 900), pw - 12, 99, 0.8)
            );
          T(s1, px + pw / 2, yt + PH / 2 + fz / 2, FB(fz / 0.72, 900), ink, 'center', 'alphabetic', 0.8);
        } else {
          // the number and its way on the first line, the load under it
          const f1 = Math.min(
              PH * 0.36,
              22,
              fit(num, z => FB(z / 0.72, 900), pw - 30, 99, 0.8)
            ),
            f2 = Math.min(
              PH * 0.26,
              17,
              fit(ld, z => FB(z / 0.72, 900), pw - 10, 99, 0.8)
            ),
            nw = MW(num, FB(f1 / 0.72, 900)) * 0.8,
            ax = s.dir ? f1 * 0.8 + 5 : 0,
            x1 = px + pw / 2 - (nw + ax) / 2,
            y1 = yt + PH * 0.1 + f1;
          T(num, x1, y1, FB(f1 / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
          if (s.dir) tri(x1 + nw + 5 + f1 * 0.4, y1 - f1 / 2, f1 * 0.8, s.dir, ink);
          T(ld, px + pw / 2, yt + PH - PH * 0.12, FB(f2 / 0.72, 900), ink, 'center', 'alphabetic', 0.8);
        }
      });

      /* --- the readouts: the status slab, the count at destination, the cars in motion and the jobs --- */
      const R = g.R,
        b = bandState(
          lt,
          S.some(s => s.st !== 'park')
        ),
        [jp, en, sub] = SLAB[b.mode],
        solid = b.mode === 'brake' || b.mode === 'fin' ? b.inv : true,
        { sy, sh } = R;
      {
        // the Japanese over the English (side by side in a wide slab, on a tall screen)
        const c = A(b.k),
          ink = solid ? '#000' : c,
          wide = R.w > 600,
          jf = wide ? Math.min(sh * 0.56, 64) : sh * (sub ? 0.3 : 0.36),
          jw = wide ? MW(jp, FM(jf, 900)) + 40 : 0,
          ex = R.x0 + 16 + jw,
          ef = Math.min(
            sh * (sub ? 0.22 : 0.26),
            fit(en, z => FB(z / 0.72, 900), R.x1 - ex - 16, 99, 0.8)
          ),
          ey = wide ? sy + sh / 2 + (sub ? ef * 0.2 : ef / 2) : sy + sh * 0.12 + jf * 0.9 + 14 + ef;
        FR(R.x0 - 6, sy - 6, R.w + 12, sh + 12, '#000');
        if (solid) FR(R.x0, sy, R.w, sh, c);
        else SR(R.x0 + 2, sy + 2, R.w - 4, sh - 4, c, 4);
        if (wide) TI(jp, R.x0 + 20, sy + sh / 2, FM(jf, 900), ink, 'left', 'middle');
        else TI(jp, R.x0 + 16, sy + sh * 0.12 + jf * 0.9, FM(jf, 900), ink, 'left', 'alphabetic');
        T(en, ex, ey, FB(ef / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
        if (sub) T(sub, ex, ey + 26, FB(16 / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
      }
      {
        const atD = S.filter(
            (s, k) => s.li === cars[k].legs.length - 1 && (s.st === 'open' || s.st === 'done' || s.st === 'white')
          ).length,
          kk = lt >= tAll ? 'g' : 'a',
          mov = S.filter(s => s.st === 'run').length,
          nJ = jobs.filter(j => m >= j.g.tC).length,
          { ly, ch } = R,
          cx = R.cx ?? R.x0,
          y = ly + 22 + ch,
          num = pad(atD),
          nf = FB(ch / 0.72, 900),
          nw = MW(num, nf) * 0.66,
          lf = port ? 26 : 24;
        FR(cx - 6, ly - 22, nw + ch * 0.9 + 36, ch + 54, '#000');
        T('AT DESTINATION  到着', cx, ly, FC(port ? 22 : 20, 700), A('a'), 'left', 'alphabetic');
        TI(num, cx, y, nf, A(kk), 'left', 'alphabetic', 0.66);
        big('/ ' + pad(n), cx + nw + 18, y, ch * 0.36, A(kk), 'left', 0.8);
        // the cars in motion and the jobs dispatched (not on a squarish screen)
        if (R.lx !== undefined)
          [
            ['IN MOTION', pad(mov)],
            ['JOBS', `${pad(nJ)} / ${pad(jobs.length)}`],
          ].forEach(([a, v], i) => {
            const yy = R.l0 + i * (lf * 2.1),
              vx = R.lx + MW(a, FC(lf * 0.8, 700)) + lf * 1.4,
              vf = FB(lf / 0.72, 900);
            FR(vx - 6, yy - 2, MW(v, vf) * 0.8 + 12, lf * 1.5, '#000');
            lbox(a, R.lx, yy, lf * 0.8, 'a', false, 'left', '#000');
            T(v, vx, yy + lf * 1.1, vf, A('w'), 'left', 'alphabetic', 0.8);
          });
      }
      X.restore();
    },
  });
});
