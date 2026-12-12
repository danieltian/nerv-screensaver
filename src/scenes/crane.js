import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, stripes } from '../core/draw.js';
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
  snap = t => Math.round(t * 24) * AF;

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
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
// seven-segment-style digits with '.' and '-' (filled bars, no glyphs)
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function num7(str, x, y, h, on, off, al = 'left') {
  const dw = h * 0.52,
    sp = h * 0.14,
    pw = h * 0.2,
    wOf = ch => (ch === '.' ? pw : dw) + sp;
  let tw = -sp;
  for (const ch of str) tw += wOf(ch);
  let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
  const t = dw * 0.19;
  for (const ch of str) {
    if (ch === '.') FR(px + pw * 0.15, y + h - pw * 0.75, pw * 0.6, pw * 0.6, on);
    else if (ch === '-') FR(px + dw * 0.12, y + h / 2 - t / 2, dw * 0.76, t, on);
    else {
      const m = SEG[+ch] || 0,
        sx = px + h * 0.06,
        hh = h / 2;
      // a, b, c, d, e, f, g as flat bars, slightly slanted by an offset of the upper half
      const bars = [
        [1, sx + t * 0.6 + h * 0.05, y, dw - t * 1.2, t],
        [2, sx + dw - t + h * 0.05, y + t * 0.5, t, hh - t * 0.8],
        [4, sx + dw - t, y + hh + t * 0.3, t, hh - t * 0.8],
        [8, sx + t * 0.6, y + h - t, dw - t * 1.2, t],
        [16, sx, y + hh + t * 0.3, t, hh - t * 0.8],
        [32, sx + h * 0.05, y + t * 0.5, t, hh - t * 0.8],
        [64, sx + t * 0.6 + h * 0.025, y + hh - t / 2, dw - t * 1.2, t],
      ];
      for (const [b, bx, by, bw, bh] of bars) if (m & b || off) FR(bx, by, bw, bh, m & b ? on : off);
    }
    px += wOf(ch);
  }
  return tw;
}
const num7W = (str, h) => {
  let tw = -h * 0.14;
  for (const ch of str) tw += (ch === '.' ? h * 0.2 : h * 0.52) + h * 0.14;
  return tw;
};
// a run's trapezoid speed profile (accelerate, cruise, brake), 0–1 in and out; its speed and acceleration
const PA = 0.28,
  PV = 1 / (1 - PA),
  prof = u => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    if (u < PA) return (0.5 * PV * u * u) / PA;
    if (u < 1 - PA) return 0.5 * PV * PA + PV * (u - PA);
    return 1 - (0.5 * PV * (1 - u) ** 2) / PA;
  },
  vprof = u => (u <= 0 || u >= 1 ? 0 : u < PA ? (PV * u) / PA : u < 1 - PA ? PV : (PV * (1 - u)) / PA),
  aprof = u => (u <= 0 || u >= 1 ? 0 : u < PA ? PV / PA : u < 1 - PA ? 0 : -PV / PA);

// the hall, in metres: X along the runway, Y across the bridge's span, Z up; bays of 6 m
const HX = 48,
  HY = 30,
  ZT = 18, // the elevation's height
  ZG = 16, // the trolley rails
  CW = 6, // the crate: along X, along Y, height
  CD = 4.5,
  CH = 2.4,
  SL = 1.6, // the slings, hook to crate top
  SWL = 60, // rated load, t
  LIM = 6, // sway limit, degrees
  EXA = 2.4; // the drawn sway, exaggerated so a few degrees read on a 48 m plan
const OBN = [
  ['STORES', '資材'],
  ['PUMP SKID', 'ポンプ'],
  ['CABLE DRUMS', '電線'],
  ['SPARE ROTOR', '予備品'],
  ['TRANSFORMER', '変圧器'],
  ['PIPE RACK', '配管'],
  ['VALVE CRATES', '弁類'],
  ['TEST RIG', '試験台'],
];
const ref = (x, y) =>
  `${String.fromCharCode(65 + clamp(Math.floor(y / 6), 0, 4))}${clamp(Math.floor(x / 6) + 1, 1, 8)}`;

/* Gantry crane (天井走行クレーン). Not in the reference videos: an original screen in the monitors' vocabulary, laid out
   as a colour-field frame (like the battery and schematic plates): the whole screen a spectrum gradient with the
   title printed on it in black, and black windows cut into it, each labelled in black on the field above it. The
   windows: a plan of the hall (bay grid 6 m, building columns, the runway rails, stored equipment hatched, the
   planned L-shaped route dashed) with the bridge, trolley and crate riding over it; a side elevation (height ruler,
   the clearance line over the tallest obstacle, the hoist rope, hook block, slings and crate, swaying); a row of
   readout cells (X / Y / Z, load against the 60 t rating, speed, sway angle, each with its gauge); the seven-step
   lift sequence (玉掛け … 着床) as a row of cells; and the status in a window of its own at the top right, with the
   clock. The arc, every part moving on twos with a trapezoid speed profile: slings on, the load cell takes up the
   weight, hoist to clearance, travel along X, traverse along Y, lower into the set-down box (brackets blinking at
   2.5 Hz), one white cel at touchdown, the load cell runs to zero. The status ends on LOAD SET DOWN / 吊荷着床,
   swapping solid and outline at 2.5 a second, then solid, and the field cuts to flat green. The sway is a damped
   pendulum driven by the trolley's acceleration, simulated in the factory. In about 45 % of showings (?v=sway|clean
   pins it) the bridge's stop swings the load past the 6° limit: the field cuts to flat red, the crate goes red, the
   status window swaps SWAY LIMIT // HOLD at 2.5 Hz while the anti-sway damping takes the swing under 1.2° (1.4–2 s),
   then the field comes back, SWAY DAMPED // RESUMING, and the traverse goes on. 10–14 s.
   Cost: one board layer holds the field, the title, the windows' frames and labels (drawn once per size and field
   colour) and every readout cell, step cell and the status, each drawn into it again only when what it shows
   changes; a frame is a copy of the board with the bridge, trolley, rope and crate drawn over it. */
EV('crane', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    swayV = pin === 'sway' || (pin !== 'clean' && chance(0.45)),
    hall = ri(2, 7),
    cno = ri(1, 3),
    lot = pad(ri(1, 60)),
    mass = Math.round(rr(18, 54) * 10) / 10,
    clk0 = ri(1, 20) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    q2 = v => Math.round(v * 2) / 2,
    OBS = shuffle(OBN);
  // the pick and set-down points: the long leg is along X
  let xs = q2(rr(6, 12)),
    xt = q2(rr(35, 42));
  if (chance(0.5)) {
    xs = HX - xs;
    xt = HX - xt;
  }
  const ys = q2(rr(6, 24));
  let yt;
  do yt = q2(rr(6, 24));
  while (Math.abs(yt - ys) < 7);
  // stored equipment: the first sits across the long leg, so the load has to be lifted clear of it
  const ob = [],
    clear = (x, y, w, h) =>
      [
        [xs, ys],
        [xt, yt],
      ].every(
        ([cx, cy]) => x > cx + CW / 2 + 2 || x + w < cx - CW / 2 - 2 || y > cy + CD / 2 + 2 || y + h < cy - CD / 2 - 2
      ) && ob.every(o => x > o.x + o.w + 1.5 || x + w < o.x - 1.5 || y > o.y + o.h + 1.5 || y + h < o.y - 1.5);
  {
    const w = q2(rr(4, 7)),
      h = q2(rr(4, 7));
    ob.push({
      x: q2((xs + xt) / 2 - w / 2 + rr(-3, 3)),
      y: q2(clamp(ys - h / 2 + rr(-1, 1), 1, HY - h - 1)),
      w,
      h,
      z: q2(rr(4, 5.5)),
      nm: OBS[0],
    });
  }
  for (let k = 0; k < 80 && ob.length < 4; k++) {
    const w = q2(rr(3, 8)),
      h = q2(rr(3, 6)),
      x = q2(rr(1.5, HX - w - 1.5)),
      y = q2(rr(1.5, HY - h - 1.5));
    if (clear(x, y, w, h)) ob.push({ x, y, w, h, z: q2(rr(1.5, 4.5)), nm: OBS[ob.length] });
  }
  const Zc = q2(Math.max(...ob.map(o => o.z)) + 1.5); // the crate's underside clears the tallest by 1.5 m

  // ---- the schedule ----
  const tSl = 6 * AF,
    tTk = snap(rr(0.85, 1.0)), // slings on: the load cell takes up the weight
    tH0 = tTk + 12 * AF, // lift-off
    TH = snap(0.5 + Zc * 0.11),
    tH1 = tH0 + TH,
    tX0 = tH1 + 6 * AF,
    TXb = 1.0 + Math.abs(xt - xs) * 0.055;
  // the sway: a damped pendulum driven by the trolley's acceleration (stylised period 1.5 s), at 240 Hz
  const W2 = ((Math.PI * 2) / 1.5) ** 2,
    C0 = 0.9, // light anti-sway damping
    CHD = 2.4; // the anti-sway control at full effort, during a hold
  function sim(acc, kf, cOf, t1) {
    const n = Math.ceil(t1 * 24) + 2,
      out = new Float32Array(n),
      dt = 1 / 240;
    let th = 0,
      om = 0;
    for (let i = 0; i < n * 10; i++) {
      const t = i * dt;
      if (i % 10 === 0) out[i / 10] = th;
      om += (-W2 * th - cOf(t) * om - kf * acc(t)) * dt;
      th += om * dt;
    }
    return out;
  }
  const peak = (r, a, b) => {
    let m = 0;
    for (let i = Math.max(0, Math.floor(a * 24)); i <= Math.min(r.length - 1, Math.ceil(b * 24)); i++)
      m = Math.max(m, Math.abs(r[i]));
    return m || 1;
  };
  const accOf = (d, t0, Tm) => t => (d / Tm / Tm) * aprof((t - t0) / Tm);
  // the X run's length: in the sway variant, the one whose stop swings hardest against its start
  let TX = snap(TXb),
    best = -1;
  if (swayV)
    for (let j = 0; j < 8; j++) {
      const Tm = snap(TXb + j * 2 * AF),
        r = sim(accOf(xt - xs, tX0, Tm), 1, () => C0, tX0 + Tm + 1.6),
        q = peak(r, tX0 + Tm * (1 - PA), tX0 + Tm + 1.3) / peak(r, tX0, tX0 + Tm * (1 - PA));
      if (q > best) {
        best = q;
        TX = Tm;
      }
    }
  const tX1 = tX0 + TX,
    tDec = tX0 + TX * (1 - PA),
    accX = accOf(xt - xs, tX0, TX),
    r1 = sim(accX, 1, () => C0, tX1 + 2),
    pPre = peak(r1, tX0, tDec),
    pPost = peak(r1, tDec, tX1 + 1.3);
  let kx,
    tHs = 1e9,
    tHe = -1,
    HB = 0;
  if (swayV) {
    kx = Math.min((1.5 * LIM) / pPost, (0.92 * LIM) / pPre);
    if (pPost * kx < LIM * 1.15) kx = (1.2 * LIM) / pPost;
    let i = Math.floor(tDec * 24);
    while (i < r1.length - 1 && Math.abs(r1[i] * kx) <= LIM) i++;
    tHs = i * AF; // the first swing past the limit once the bridge brakes
    // the hold lasts until the anti-sway control has the swing under 1.2°
    const t0 = Math.max(tHs, tX1),
      r2 = sim(accX, kx, t => (t >= tHs ? CHD : C0), t0 + 3);
    let j = r2.length - 1;
    while (j > 0 && Math.abs(r2[j]) < 1.2) j--;
    HB = clamp(snap(j * AF - t0 + 0.25), 1.4, 2.0);
    tHe = t0 + HB;
  } else kx = (0.55 * LIM) / Math.max(pPre, pPost);
  const tY0 = (swayV ? tHe : tX1) + 6 * AF,
    TY = snap(0.7 + Math.abs(yt - ys) * 0.065),
    tY1 = tY0 + TY,
    tL0 = tY1 + 6 * AF,
    TL = TH,
    tL1 = tL0 + TL,
    tSet = tL1,
    tAll = tSet + 20 * AF,
    DUR = Math.max(10, tAll + (swayV ? 1.7 : 2.2)),
    thx = sim(accX, kx, t => (t >= tHs && t < tHe ? CHD : C0), DUR + 0.5),
    accY = accOf(yt - ys, tY0, TY),
    ry = sim(accY, 1, () => C0, DUR + 0.5),
    ky = (0.45 * LIM) / peak(ry, tY0, tY1 + 1.5),
    thy = ry.map(v => v * ky);
  const held = lt => lt >= tHs && lt < tHe;

  // ---- the crane's state at time lt (on twos) ----
  const ph = (t, a, Tm) => clamp((t - a) / Tm, 0, 1);
  function at(lt) {
    const t = quant(lt, 12),
      fi = Math.min(thx.length - 1, Math.round(t * 24)),
      ux = ph(t, tX0, TX),
      uy = ph(t, tY0, TY),
      uh = ph(t, tH0, TH),
      ul = ph(t, tL0, TL),
      x = xs + (xt - xs) * prof(ux),
      y = ys + (yt - ys) * prof(uy),
      z = Zc * (t < tL0 ? prof(uh) : 1 - prof(ul)),
      vx = ((xt - xs) / TX) * vprof(ux),
      vy = ((yt - ys) / TY) * vprof(uy),
      vz = t < tL0 ? (Zc / TH) * vprof(uh) : (-Zc / TL) * vprof(ul),
      td = clamp(z / 0.6, 0, 1), // the sway dies as the load touches down
      sx = thx[fi] * td,
      sy = thy[fi] * td;
    let ld;
    if (t < tTk) ld = 0;
    else if (t < tH0) ld = mass * 0.97 * prof(ph(t, tTk, 10 * AF));
    else if (t < tSet) ld = mass * (1 + 0.06 * (1 - ph(t, tH0, 8 * AF)) + 0.004 * Math.abs(sx + sy));
    else ld = mass * (1 - prof(ph(t, tSet + AF, 10 * AF)));
    const mode =
      t < tSl
        ? 'idle'
        : t < tTk
          ? 'sling'
          : t < tH0
            ? 'take'
            : t < tH1
              ? 'hoist'
              : t >= tX0 && t < tX1
                ? 'travel'
                : t >= tY0 && t < tY1
                  ? 'traverse'
                  : t >= tL0 && t < tL1
                    ? 'lower'
                    : t >= tSet && t < tSet + 2 * AF
                      ? 'white'
                      : t >= tSet
                        ? 'set'
                        : 'gap';
    return {
      x,
      y,
      z,
      sx,
      sy,
      ld,
      mode,
      hold: held(lt),
      sp: Math.round(Math.hypot(vx, vy) * 3 + Math.abs(vz) * 1.6),
      sw: Math.hypot(sx, sy),
      sg: Math.abs(sx) >= Math.abs(sy) ? sx : sy,
    };
  }
  // the lift sequence
  const STEPS = [
    ['HOOK ON', '玉掛け', tSl, tTk],
    ['TAKE UP', '地切り', tTk, tH0],
    ['HOIST UP', '巻上げ', tH0, tH1],
    ['TRAVEL X', '走行', tX0, tX1],
    ['TRAVERSE Y', '横行', tY0, tY1],
    ['LOWER', '巻下げ', tL0, tL1],
    ['SET DOWN', '着床', tL1, tAll],
  ];
  const stepAt = (i, lt) => {
    const [, , a, b] = STEPS[i];
    if (i === 4 && held(lt)) return 'HOLD';
    return lt < a ? 'QUEUED' : lt < b ? 'ACTIVE' : 'DONE';
  };

  /* ---------- layout (design units): the title printed on the field, black windows cut into it ---------- */
  function geo(dw, dh, port) {
    const M = 26,
      G = 36; // the gutters hold the windows' labels, printed on the field
    let title, stat, plan, elev, read, seq;
    if (!port) {
      const th = 104,
        sw = Math.min(dw * 0.36, 620),
        r2h = 160,
        y2 = dh - M - r2h,
        r1y = 18 + th + G,
        bw = dw - 2 * M,
        pw = (bw - G) * 0.58,
        rw = (bw - G) * 0.5;
      title = [M, 18, bw - sw - G, th];
      stat = [dw - M - sw, 24, sw, th - 12];
      plan = [M, r1y, pw, y2 - G - r1y];
      elev = [M + pw + G, r1y, bw - pw - G, y2 - G - r1y];
      read = [M, y2, rw, r2h];
      seq = [M + rw + G, y2, bw - rw - G, r2h];
    } else {
      const th = 120,
        bw = dw - 2 * M;
      title = [M, 16, bw, th];
      stat = [M, 16 + th + 6, bw, 96];
      let y = stat[1] + stat[3] + G;
      const hs = [0.39, 0.22, 0.23, 0.16].map(f => f * (dh - M - y - 3 * G));
      plan = [M, y, bw, hs[0]];
      y += hs[0] + G;
      elev = [M, y, bw, hs[1]];
      y += hs[1] + G;
      read = [M, y, bw, hs[2]];
      y += hs[2] + G;
      seq = [M, y, bw, hs[3]];
    }
    const g = { M, G, title, stat, plan, elev, read, seq, port };
    {
      const [x, y, w, h] = plan,
        ml = 40,
        mr = 18,
        mt = 34,
        mb = 32,
        s = Math.min((w - ml - mr) / HX, (h - mt - mb) / HY);
      g.p = { s, x0: x + ml + (w - ml - mr - HX * s) / 2, y0: y + mt + (h - mt - mb - HY * s) / 2 };
    }
    {
      const [x, y, w, h] = elev;
      g.e = { x0: x + 48, fy: y + h - 26, sx: (w - 48 - 18) / HX, sz: (h - 52) / ZT };
    }
    return g;
  }

  /* ---------- the field: a spectrum gradient (red when the sway holds the lift, green when the load is down) ---------- */
  const FIELD = {
    tv: [
      [0, '#3fae58'],
      [0.3, '#9ccf3c'],
      [0.55, '#e8b020'],
      [0.78, '#ff6a1a'],
      [1, '#d0181a'],
    ],
    eoe: [
      [0, '#d8b828'],
      [0.35, '#ff9a1a'],
      [0.7, '#ff3a1a'],
      [1, '#b00c20'],
    ],
    rb: [
      [0, '#36f0ff'],
      [0.4, '#a070ff'],
      [0.75, '#ff2058'],
      [1, '#ff6a1a'],
    ],
  };
  const fieldMode = lt => (lt >= tAll ? 'fin' : held(lt) ? 'hold' : 'run');
  function drawField(dw, dh, mode) {
    let f;
    if (mode === 'hold') f = A('r');
    else if (mode === 'fin') f = A('g');
    else {
      f = X.createLinearGradient(dw, 0, 0, dh);
      for (const [o, c] of FIELD[E.id] || FIELD.tv) f.addColorStop(o, c);
    }
    FR(-dw, -dh, dw * 3, dh * 3, f);
  }
  // a black window cut into the field, its label printed in black on the field above it
  function win(r, en, jp) {
    const [x, y, w, h] = r;
    FR(x, y, w, h, '#000');
    SR(x + 4, y + 4, w - 8, h - 8, A('a', 0.55), 1.5);
    const jf = fM(jp, w * 0.3, 24),
      jw = MW(jp, jf);
    T(en, x + 2, y - 9, fB(en, w - jw - 30, 22, 900, 0.9), '#000', 'left', 'alphabetic', 0.9);
    TS(jp, x + w - 2, y - 8, jf, '#000', 0.6, 'right', 'alphabetic');
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh, mode) {
    drawField(dw, dh, mode);
    // the title, printed in black on the field
    const [tx, ty, tw, th] = g.title,
      j = '天井クレーン',
      jf = fM(j, tw * 0.4, th * 0.8),
      jw = MW(j, jf);
    TS(j, tx, ty + th * 0.5, jf, '#000', 2, 'left', 'middle');
    const ex = tx + jw + 26,
      ew = tx + tw - ex,
      e = 'GANTRY CRANE';
    T(e, ex, ty + th * 0.42, fB(e, ew, th * 0.56, 900, 0.8), '#000', 'left', 'middle', 0.8);
    const sub = `HEAVY LIFT CONTROL // ASSEMBLY HALL ${hall} // CRANE No.${cno} // RATED ${SWL}t`;
    T(sub, ex, ty + th * 0.88, fC(sub, ew, th * 0.17), '#000', 'left', 'alphabetic');
    planStatic(g);
    elevStatic(g);
    win(g.read, 'POSITION // LOAD', '位置表示');
    readStatic(g);
    win(g.seq, 'LIFT SEQUENCE', '作業手順');
    seqStatic(g);
  }
  function planStatic(g) {
    const { s, x0, y0 } = g.p,
      px = m => x0 + m * s,
      py = m => y0 + m * s,
      pw = HX * s,
      ph0 = HY * s;
    win(g.plan, `PLAN VIEW // HALL ${hall}`, '平面図');
    // the bay grid
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    X.setLineDash([5, 5]);
    for (let i = 1; i < HX / 6; i++) L(px(i * 6), y0, px(i * 6), y0 + ph0);
    for (let j = 1; j < HY / 6; j++) L(x0, py(j * 6), x0 + pw, py(j * 6));
    X.setLineDash([]);
    const lf = FB(clamp(s * 0.9, 9, 15), 900);
    for (let i = 0; i <= HX / 6; i++) {
      T(String(i + 1), px(i * 6), y0 - 18, lf, A('a', 0.85), 'center', 'middle');
      FR(px(i * 6) - 4, y0 - 4, 8, 8, A('a'));
      FR(px(i * 6) - 4, y0 + ph0 - 4, 8, 8, A('a'));
    }
    for (let j = 0; j <= HY / 6; j++)
      T(String.fromCharCode(65 + j), x0 - 20, py(j * 6), lf, A('a', 0.85), 'center', 'middle');
    // the walls and the runway rails just inside them
    SR(x0, y0, pw, ph0, A('a'), 2.5);
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = 3;
    L(x0, py(0.7), x0 + pw, py(0.7));
    L(x0, py(HY - 0.7), x0 + pw, py(HY - 0.7));
    // stored equipment, hatched, with its name and height
    ob.forEach(o => {
      const x = px(o.x),
        y = py(o.y),
        w = o.w * s,
        h = o.h * s;
      FR(x, y, w, h, '#000');
      stripes(x, y, w, h, A('a', 0.22), Math.max(3, s * 0.45));
      SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.8), 1.5);
      const t1 = o.nm[0],
        f1 = fB(t1, w * 0.86, Math.min(h * 0.24, 15));
      FR(x + w / 2 - MW(t1, f1) / 2 - 4, y + h * 0.36 - h * 0.13, MW(t1, f1) + 8, h * 0.26, '#000');
      T(t1, x + w / 2, y + h * 0.36, f1, A('a'), 'center', 'middle');
      const t2 = `${o.nm[1]} H${o.z.toFixed(1)}m`;
      T(t2, x + w / 2, y + h * 0.68, fC(t2, w * 0.86, Math.min(h * 0.2, 13)), A('a', 0.8), 'center', 'middle');
    });
    // the planned route, an L: along X first, then Y
    X.strokeStyle = A('b', 0.55);
    X.lineWidth = 2;
    X.setLineDash([8, 6]);
    X.beginPath();
    X.moveTo(px(xs), py(ys));
    X.lineTo(px(xt), py(ys));
    X.lineTo(px(xt), py(yt));
    X.stroke();
    X.setLineDash([]);
    // the pick point: a dashed footprint; the set-down box is drawn live (its brackets blink)
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1.5;
    X.setLineDash([4, 4]);
    X.strokeRect(px(xs - CW / 2), py(ys - CD / 2), CW * s, CD * s);
    X.setLineDash([]);
    const pf = FB(clamp(s * 0.62, 8, 12), 900);
    T('PICK 吊上点', px(xs), py(ys + CD / 2) + 4, pf, A('a', 0.8), 'center', 'top');
    T('SET 着床点', px(xt), py(yt + CD / 2) + 4, pf, A('b'), 'center', 'top');
    const ft = `ROUTE ${ref(xs, ys)} → ${ref(xt, ys)} → ${ref(xt, yt)}   //   BAY 6.0m   //   CLEARANCE ${Zc.toFixed(1)}m`,
      [bx, by, bw2, bh2] = g.plan;
    T(ft, bx + 14, by + bh2 - 10, fC(ft, bw2 - 28, 15), A('a', 0.75), 'left', 'alphabetic');
  }
  function elevStatic(g) {
    const e = g.e,
      ex = m => e.x0 + m * e.sx,
      ez = m => e.fy - m * e.sz;
    win(g.elev, 'SIDE ELEVATION // HOIST', '側面図');
    // the height ruler
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 1.5;
    L(e.x0 - 10, ez(0), e.x0 - 10, ez(ZT));
    const rf = FT(clamp(e.sz * 0.9, 9, 13));
    for (let m = 0; m <= ZT; m++) {
      const big = m % 5 === 0;
      L(e.x0 - 10, ez(m), e.x0 - (big ? 20 : 15), ez(m));
      if (big) T(`${m}`, e.x0 - 24, ez(m), rf, A('a', 0.85), 'right', 'middle');
    }
    T('Z m', e.x0 - 24, ez(ZT) + 2, rf, A('a', 0.7), 'right', 'top');
    FR(e.x0, ez(0), HX * e.sx, 3, A('a'));
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 2;
    L(e.x0, ez(ZG), e.x0 + HX * e.sx, ez(ZG));
    ob.forEach(o => {
      const x0 = ex(o.x),
        w0 = o.w * e.sx,
        h0 = o.z * e.sz;
      FR(x0, ez(o.z), w0, h0, '#000');
      stripes(x0, ez(o.z), w0, h0, A('a', 0.2), 4);
      SR(x0 + 0.75, ez(o.z) + 0.75, w0 - 1.5, h0 - 1.5, A('a', 0.75), 1.5);
    });
    X.strokeStyle = A('b', 0.7);
    X.lineWidth = 1.5;
    X.setLineDash([6, 5]);
    L(e.x0, ez(Zc), e.x0 + HX * e.sx, ez(Zc));
    X.setLineDash([]);
    const cl = `CLEAR ${Zc.toFixed(1)}m 安全高`;
    T(cl, e.x0 + 4, ez(Zc) - 4, fC(cl, Math.min(200, HX * e.sx * 0.4), 13), A('b'), 'left', 'alphabetic');
    const mf = FB(clamp(e.sx * 0.9, 8, 12), 900);
    [
      [xs, 'PICK', 'a'],
      [xt, 'SET', 'b'],
    ].forEach(([m, s, k]) => {
      X.strokeStyle = A(k);
      X.lineWidth = 2;
      L(ex(m - CW / 2), ez(0) + 5, ex(m - CW / 2), ez(0) + 11);
      L(ex(m + CW / 2), ez(0) + 5, ex(m + CW / 2), ez(0) + 11);
      L(ex(m - CW / 2), ez(0) + 11, ex(m + CW / 2), ez(0) + 11);
      T(s, ex(m), ez(0) + 13, mf, A(k), 'center', 'top');
    });
  }

  /* ---------- readouts: a row of six cells (two rows of three in portrait) ---------- */
  const RD = [
    ['X', '走行位置', 'm', s => s.x.toFixed(1).padStart(4, '0'), s => s.x / HX, 'track'],
    ['Y', '横行位置', 'm', s => s.y.toFixed(1).padStart(4, '0'), s => s.y / HY, 'track'],
    ['Z', '揚程', 'm', s => s.z.toFixed(1).padStart(4, '0'), s => s.z / (Zc + 1), 'track'],
    ['LOAD', '荷重', 't', s => s.ld.toFixed(1).padStart(4, '0'), s => s.ld / SWL, 'bar'],
    ['SPEED', '速度', 'm/min', s => pad(Math.min(99, s.sp)), s => s.sp / 60, 'bar'],
    ['SWAY', '振れ角', 'deg', s => s.sw.toFixed(1), s => s.sg / 10, 'sway'],
  ];
  function cellsIn(r, n, rows) {
    const [x, y, w, h] = r,
      per = Math.ceil(n / rows),
      cw = (w - 16) / per,
      ch = (h - 16) / rows;
    return Array.from({ length: n }, (_, i) => [x + 8 + cw * (i % per), y + 8 + ch * Math.floor(i / per), cw, ch]);
  }
  function readStatic(g) {
    const rows = g.port ? 2 : 1;
    g.rd = cellsIn(g.read, RD.length, rows).map((r, i) => {
      const [x, y, w, h] = r,
        [en, jp, un] = RD[i];
      if (i % (RD.length / rows)) {
        X.strokeStyle = A('a', 0.3);
        X.lineWidth = 1;
        L(x, y + 6, x, y + h - 6);
      }
      if (i >= RD.length / rows) {
        X.strokeStyle = A('a', 0.3);
        L(x + 6, y, x + w - 6, y);
      }
      const lh = Math.min(h * 0.2, 26);
      T(en, x + 8, y + 6 + lh * 0.55, fB(en, w * 0.5, lh, 900, 0.9), A('a'), 'left', 'middle', 0.9);
      TS(jp, x + w - 8, y + 6 + lh * 0.55, fM(jp, w * 0.44, lh * 0.8), A('a', 0.8), 0.3, 'right', 'middle');
      const uf = fB(un, w * 0.3, h * 0.13, 800),
        uw = MW(un, uf),
        tpl = i === 4 ? '00' : '00.0',
        vh = Math.min(h * 0.36, (w - uw - 22) / (num7W(tpl, 1) + 0.05)),
        vy = y + 10 + lh + (h * 0.5 - lh - vh) / 2 + h * 0.06;
      T(un, x + w - 8, vy + vh, uf, A('a', 0.85), 'right', 'alphabetic');
      return { r, vh, vy, vr: x + w - 12 - uw, gz: [x + 10, y + h * 0.74, w - 20, h * 0.18] };
    });
  }
  function readCell(g, i, s) {
    const d = g.rd[i],
      [x, y, w, h] = d.r,
      v = RD[i][3](s),
      f = RD[i][4](s),
      kind = RD[i][5],
      red = (i === 5 && s.sw > LIM) || (i === 3 && s.hold);
    FR(x + 6, d.vy - 2, d.vr - x - 4, d.vh + 4, '#000');
    num7(v, d.vr, d.vy, d.vh, red ? A('r') : A('w'), A('w', 0.07), 'right');
    const [gx, gy, gw, gh] = d.gz,
      cy = gy + gh / 2;
    FR(gx - 2, gy - 2, gw + 4, gh + 4, '#000');
    if (kind === 'track') {
      X.strokeStyle = A('a', 0.6);
      X.lineWidth = 1.5;
      L(gx, cy, gx + gw, cy);
      for (let k = 0; k <= 8; k++) L(gx + (gw * k) / 8, cy - (k % 4 ? 3 : 6), gx + (gw * k) / 8, cy + (k % 4 ? 3 : 6));
      const mx = gx + gw * clamp(f, 0, 1),
        a = Math.min(gh * 0.4, 9);
      X.fillStyle = A('b');
      X.beginPath();
      X.moveTo(mx, cy - 2);
      X.lineTo(mx - a, cy - 2 - a * 1.4);
      X.lineTo(mx + a, cy - 2 - a * 1.4);
      X.closePath();
      X.fill();
    } else if (kind === 'bar') {
      const n = 10,
        cw = gw / n,
        lit = Math.round(clamp(f, 0, 1) * n),
        bh = Math.min(gh, 16);
      for (let k = 0; k < n; k++) {
        const kk = k >= 9 ? 'r' : 'a';
        if (k < lit) FR(gx + k * cw + 1, cy - bh / 2, cw - 3, bh, A(kk));
        else SR(gx + k * cw + 1.5, cy - bh / 2 + 0.5, cw - 4, bh - 1, A(kk, 0.35), 1);
      }
    } else {
      // centre-zero scale, ±10°, red beyond the limit
      const bh = Math.min(gh * 0.6, 12),
        lx = gw * (LIM / 10) * 0.5;
      FR(gx, cy - bh / 2, gw / 2 - lx, bh, A('r', 0.5));
      FR(gx + gw / 2 + lx, cy - bh / 2, gw / 2 - lx, bh, A('r', 0.5));
      SR(gx + 0.5, cy - bh / 2, gw - 1, bh, A('a', 0.7), 1);
      X.strokeStyle = A('a', 0.7);
      X.lineWidth = 1.5;
      L(gx + gw / 2, cy - bh, gx + gw / 2, cy + bh);
      const mx = gx + gw / 2 + (gw / 2) * clamp(f, -1, 1);
      FR(mx - 2.5, cy - bh * 1.2, 5, bh * 2.4, s.sw > LIM ? A('r') : A('w'));
    }
  }

  /* ---------- the lift sequence: seven cells in a row ---------- */
  function seqStatic(g) {
    g.sq = cellsIn(g.seq, STEPS.length, 1).map((r, i) => {
      const [x, y, w, h] = r,
        [en, jp] = STEPS[i];
      if (i) {
        X.strokeStyle = A('a', 0.3);
        X.lineWidth = 1;
        L(x, y + 6, x, y + h - 6);
      }
      const lh = Math.min(h * 0.22, 26);
      T(pad(i + 1), x + 8, y + 6 + lh * 0.55, FT(lh * 0.8), A('a', 0.7), 'left', 'middle');
      TS(jp, x + w - 8, y + 6 + lh * 0.55, fM(jp, w * 0.62, lh), A('a'), 0.4, 'right', 'middle');
      T(en, x + w / 2, y + h * 0.48, fB(en, w - 16, h * 0.17, 900, 0.86), A('a'), 'center', 'middle', 0.86);
      return { b: [x + 6, y + h * 0.64, w - 12, Math.min(h * 0.3, 34)] };
    });
    const b0 = g.sq[0].b;
    g.fsq = FB(
      Math.min(
        b0[3] * 0.56,
        fit('QUEUED', z => FB(z, 900), b0[2] * 0.82, 99, 0.86)
      ),
      900
    );
  }
  const SK = { QUEUED: 'a', ACTIVE: 'a', DONE: 'g', HOLD: 'r' };
  function seqCell(g, i, st, ph1) {
    const [bx, by, bw, bh] = g.sq[i].b,
      k = SK[st],
      solid = st === 'DONE' || (st === 'ACTIVE' && ph1) || (st === 'HOLD' && ph1),
      c = A(k, st === 'QUEUED' ? 0.5 : 1);
    FR(bx - 2, by - 2, bw + 4, bh + 4, '#000');
    if (solid) FR(bx, by, bw, bh, c);
    else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, c, 1.5);
    T(st, bx + bw / 2, by + bh * 0.54, g.fsq, solid ? '#000' : c, 'center', 'middle', 0.86);
  }

  /* ---------- the status window: its own black window on the field, inverting at 2.5 Hz at a change ---------- */
  function bandState(lt, af) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (held(lt)) return { mode: 'hold', inv: flip(lt - tHs, 5), k: 'r' };
    if (swayV && lt >= tHe && lt < tHe + 0.9) return { mode: 'resume', inv: false, k: 'b', ch: Math.floor(af / 2) };
    return { mode: lt < tTk ? 'stby' : 'run', inv: false, k: 'a', ch: Math.floor(af / 2) };
  }
  const MSG = {
    stby: ['LIFT PREPARATION', '玉掛け準備'],
    run: ['LIFTING OPERATION', '揚重作業中'],
    hold: ['SWAY LIMIT // HOLD', '振れ止め'],
    resume: ['SWAY DAMPED // RESUMING', '運転再開'],
    fin: ['LOAD SET DOWN', '吊荷着床'],
  };
  function status(g, b, sec) {
    const [x, y, w, h] = g.stat,
      k = b.k,
      c = b.inv ? '#000' : A(k),
      [m, mj] = MSG[b.mode];
    FR(x, y, w, h, b.inv ? A(k) : '#000');
    SR(x + 3, y + 3, w - 6, h - 6, b.inv ? '#000' : A(k), 2);
    const lw = Math.min(w * 0.2, 118);
    FR(x + 9, y + 9, lw, h - 18, b.inv ? '#000' : A(k));
    T(
      'STATUS',
      x + 9 + lw / 2,
      y + h * 0.37,
      fB('STATUS', lw * 0.8, h * 0.22),
      b.inv ? A(k) : '#000',
      'center',
      'middle'
    );
    TS(
      '作業状況',
      x + 9 + lw / 2,
      y + h * 0.67,
      fM('作業状況', lw * 0.8, h * 0.2),
      b.inv ? A(k) : '#000',
      0.5,
      'center',
      'middle'
    );
    const px = x + lw + 24,
      pw = x + w - 14 - px;
    T(m, px, y + h * 0.36, fB(m, pw, h * 0.36, 900, 0.86), c, 'left', 'middle', 0.86);
    const jf = fM(mj, pw * 0.4, h * 0.26),
      jw = MW(mj, jf);
    TS(mj, px, y + h * 0.74, jf, c, 0.8, 'left', 'middle');
    const clk = `T+ ${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
      cf = FT(h * 0.2),
      cw = MW(clk, cf);
    T(clk, x + w - 14, y + h * 0.75, cf, b.inv ? '#000' : A('w'), 'right', 'middle');
    if (b.ch !== undefined && b.mode !== 'stby')
      chevrons(px + jw + 14, y + h * 0.66, pw - jw - cw - 40, h * 0.18, A(k, 0.85), b.ch * 6, xt > xs ? 1 : -1);
  }

  /* ---------- live: the bridge, trolley, rope and crate ---------- */
  const CK = {
    idle: 'a',
    sling: 'a',
    take: 'a',
    hoist: 'a',
    gap: 'a',
    travel: 'a',
    traverse: 'a',
    lower: 'a',
    white: 'w',
    set: 'g',
  };
  function planLive(g, s, lt) {
    const { s: k, x0, y0 } = g.p,
      px = m => x0 + m * k,
      py = m => y0 + m * k,
      lr = ZG - 1.2 - (s.z + CH + SL),
      ox = lr * Math.sin((s.sx * EXA * Math.PI) / 180),
      oy = lr * Math.sin((s.sy * EXA * Math.PI) / 180),
      on = s.mode !== 'idle' && s.mode !== 'sling' && s.mode !== 'take',
      col = A(s.hold ? 'r' : CK[s.mode]);
    // the set-down box: brackets blinking at 2.5 Hz until the load is down, then solid green
    {
      const bx = px(xt - CW / 2) - 5,
        by = py(yt - CD / 2) - 5,
        bw = CW * k + 10,
        bh = CD * k + 10,
        a = Math.min(bw, bh) * 0.32,
        down = s.mode === 'set' || s.mode === 'white';
      X.strokeStyle = down ? A('g') : A('b');
      X.lineWidth = down || flip(lt, 5) ? 3 : 1.5;
      X.beginPath();
      [
        [bx, by, 1, 1],
        [bx + bw, by, -1, 1],
        [bx, by + bh, 1, -1],
        [bx + bw, by + bh, -1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        X.moveTo(cx + dx * a, cy);
        X.lineTo(cx, cy);
        X.lineTo(cx, cy + dy * a);
      });
      X.stroke();
    }
    // the bridge: twin girders across the span, end trucks on the rails
    const bxm = px(s.x),
      gw = Math.max(3, k * 0.7);
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    L(bxm - gw, py(0.2), bxm - gw, py(HY - 0.2));
    L(bxm + gw, py(0.2), bxm + gw, py(HY - 0.2));
    X.lineWidth = 1;
    X.beginPath();
    for (let m = 1.5; m < HY - 1; m += 1.5) {
      X.moveTo(bxm - gw, py(m));
      X.lineTo(bxm + gw, py(m + 0.75));
    }
    X.stroke();
    FR(bxm - gw * 2.2, py(0.15), gw * 4.4, k * 1.1, A('a'));
    FR(bxm - gw * 2.2, py(HY - 1.25), gw * 4.4, k * 1.1, A('a'));
    // the crate (on the floor, outlined; hoisted, solid) with its mass
    const cx = px(s.x + ox),
      cy = py(s.y + oy),
      cw = CW * k,
      cd = CD * k;
    if (on) {
      FR(cx - cw / 2, cy - cd / 2, cw, cd, col);
      X.strokeStyle = '#000';
      X.lineWidth = 1.5;
      L(cx - cw / 2 + 3, cy - cd / 2 + 3, cx + cw / 2 - 3, cy + cd / 2 - 3);
      L(cx - cw / 2 + 3, cy + cd / 2 - 3, cx + cw / 2 - 3, cy - cd / 2 + 3);
    } else {
      FR(cx - cw / 2, cy - cd / 2, cw, cd, '#000');
      SR(cx - cw / 2 + 1, cy - cd / 2 + 1, cw - 2, cd - 2, col, 2);
    }
    FR(cx - cw * 0.36, cy - cd * 0.22, cw * 0.72, cd * 0.44, on ? col : '#000');
    TI(`${mass.toFixed(1)}t`, cx, cy + 0.5, g.fm, on ? '#000' : col, 'center', 'middle');
    if (s.mode === 'sling' && flip(lt, 6)) SR(cx - cw / 2 - 4, cy - cd / 2 - 4, cw + 8, cd + 8, A('b'), 1.5);
    // the trolley over it: corner marks and the hook
    const tx = px(s.x),
      ty = py(s.y),
      ts = k * 1.7,
      a = ts * 0.45;
    X.strokeStyle = A('w');
    X.lineWidth = 2;
    X.beginPath();
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach(([dx, dy]) => {
      const qx = tx + dx * ts,
        qy = ty + dy * ts;
      X.moveTo(qx - dx * a, qy);
      X.lineTo(qx, qy);
      X.lineTo(qx, qy - dy * a);
    });
    X.stroke();
    X.lineWidth = 1.5;
    L(tx, ty, cx, cy);
    X.beginPath();
    X.arc(tx, ty, Math.max(2.5, k * 0.35), 0, Math.PI * 2);
    X.stroke();
    // the crane's place on the rulers
    X.fillStyle = A('b');
    X.beginPath();
    X.moveTo(tx, y0 - 6);
    X.lineTo(tx - 6, y0 - 14);
    X.lineTo(tx + 6, y0 - 14);
    X.closePath();
    X.moveTo(x0 - 6, ty);
    X.lineTo(x0 - 14, ty - 6);
    X.lineTo(x0 - 14, ty + 6);
    X.closePath();
    X.fill();
  }
  function elevLive(g, s) {
    const e = g.e,
      ex = m => e.x0 + m * e.sx,
      ez = m => e.fy - m * e.sz,
      on = s.mode !== 'idle' && s.mode !== 'sling' && s.mode !== 'take',
      col = A(s.hold ? 'r' : CK[s.mode]),
      tx = ex(s.x),
      lr = ZG - 1.2 - (s.z + CH + SL),
      phi = (s.sx * EXA * Math.PI) / 180,
      hx = tx + lr * Math.sin(phi) * e.sx,
      hy = ez(ZG - 0.6) + lr * Math.cos(phi) * e.sz;
    FR(tx - 1.8 * e.sx, ez(ZG + 0.5), 3.6 * e.sx, 1.1 * e.sz, A('a'));
    FR(tx - 1.2 * e.sx, ez(ZG + 0.5) + 0.3 * e.sz, 2.4 * e.sx, 0.4 * e.sz, '#000');
    X.strokeStyle = A('w');
    X.lineWidth = 1.5;
    L(tx - 2, ez(ZG - 0.6), hx - 2, hy);
    L(tx + 2, ez(ZG - 0.6), hx + 2, hy);
    X.save();
    X.translate(hx, hy);
    X.rotate(-phi);
    FR(-0.5 * e.sx, 0, 1.0 * e.sx, 0.6 * e.sz, A('w'));
    const sy = 0.6 * e.sz,
      cy = sy + SL * e.sz,
      cw = CW * e.sx;
    X.strokeStyle = A('b');
    X.lineWidth = 1.5;
    L(0, sy, -cw / 2 + 2, cy);
    L(0, sy, cw / 2 - 2, cy);
    if (on) {
      FR(-cw / 2, cy, cw, CH * e.sz, col);
      FR(-cw / 2 + 2, cy + CH * e.sz * 0.45, cw - 4, Math.max(1.5, CH * e.sz * 0.1), '#000');
    } else {
      FR(-cw / 2, cy, cw, CH * e.sz, '#000');
      SR(-cw / 2 + 1, cy + 1, cw - 2, CH * e.sz - 2, col, 2);
    }
    X.restore();
    const zy = ez(s.z);
    X.fillStyle = A('b');
    X.beginPath();
    X.moveTo(e.x0 - 8, zy);
    X.lineTo(e.x0, zy - 5);
    X.lineTo(e.x0, zy + 5);
    X.closePath();
    X.fill();
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('sl', lt >= tSl, () => sfx('relay'));
      once('tk', lt >= tTk, () => (chatS('lock'), sfx('ratchet')));
      once('h0', lt >= tH0, () => sfx('servo'));
      once('h1', lt >= tH1, () => chatS('relay'));
      once('x0', lt >= tX0, () => sfx('launch'));
      once('x1', lt >= tX1, () => chatS('relay'));
      if (swayV) {
        once('hs', lt >= tHs, () => (sfx('alarm'), sfx('ng')));
        once('he', lt >= tHe, () => sfx('hydraulic'));
      }
      once('y0', lt >= tY0, () => sfx('stepper'));
      once('y1', lt >= tY1, () => chatS('relay'));
      once('l0', lt >= tL0, () => sfx('servo'));
      once('set', lt >= tSet, () => sfx('stamp'));
      once('all', lt >= tAll, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        S = at(lt),
        mode = fieldMode(lt),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}/${mode}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port));
            drawStatic(g, dw, dh, mode);
            g.fm = FB(
              Math.min(
                CD * g.p.s * 0.36,
                fit('00.0t', z => FB(z, 900), CW * g.p.s * 0.66, 99)
              ),
              900
            );
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            ph1 = flip(lt, 6);
          RD.forEach((d, i) => {
            const v = d[3](S),
              f = d[5] === 'bar' ? Math.round(clamp(d[4](S), 0, 1) * 10) : Math.round(d[4](S) * 200);
            dirty('r' + i, `${v}|${f}|${S.hold}|${S.sw > LIM}`, () => readCell(g, i, S));
          });
          STEPS.forEach((_, i) => {
            const st = stepAt(i, lt);
            dirty('s' + i, `${st}|${st === 'ACTIVE' || st === 'HOLD' ? ph1 : 0}`, () => seqCell(g, i, st, ph1));
          });
          const b = bandState(lt, af),
            sec = clk0 + Math.floor(af / 24);
          dirty('st', `${b.mode}|${b.inv}|${b.ch}|${sec}`, () => status(g, b, sec));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      planLive(board.g, S, lt);
      elevLive(board.g, S);
      X.restore();
    },
  });
});
