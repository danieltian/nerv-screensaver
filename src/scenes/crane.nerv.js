import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FX, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox, stripes } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
// a run's trapezoid speed profile (accelerate, cruise, brake), 0–1 in and out; its acceleration
const PA = 0.28,
  PV = 1 / (1 - PA),
  prof = u => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    if (u < PA) return (0.5 * PV * u * u) / PA;
    if (u < 1 - PA) return 0.5 * PV * PA + PV * (u - PA);
    return 1 - (0.5 * PV * (1 - u) ** 2) / PA;
  },
  aprof = u => (u <= 0 || u >= 1 ? 0 : u < PA ? PV / PA : u < 1 - PA ? 0 : -PV / PA);
// the hall, in metres: X along the runway, Y across the bridge's span, Z up; bays of 6 m
const HX = 48,
  HY = 30,
  CW = 6,
  CD = 4.5,
  SWL = 60,
  LIM = 6,
  ZS = 8, // the hoist scale's top, m
  RL = 2.4, // the sway limit ring's radius on the plan, m: a swing of LIM degrees moves the load this far
  TFO = [6.4, 4.6], // the set-down mark: its frame's outer and inner half sizes, its ellipse's radii (m)
  TFI = [5.5, 3.7],
  TEL = [5.4, 3.4];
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
// measured once per string, font and font state, not on every frame
const MEMO = new Map(),
  mwK = (s, f) => {
    const k = s + '|' + f + '|' + fontKey();
    let v = MEMO.get(k);
    if (v === undefined) MEMO.set(k, (v = MW(s, f)));
    return v;
  },
  // the cap height at which a giant word (big(), 0.62 wide) fits maxW
  fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (mwK(s, FB(100, 900)) * 0.62)) * 72);
// an outlined + (the A.T. field board's crosses, 877), added to a path (a Path2D or the context)
function plusPath(p, cx, cy, a, t) {
  p.moveTo(cx - t, cy - a);
  p.lineTo(cx + t, cy - a);
  p.lineTo(cx + t, cy - t);
  p.lineTo(cx + a, cy - t);
  p.lineTo(cx + a, cy + t);
  p.lineTo(cx + t, cy + t);
  p.lineTo(cx + t, cy + a);
  p.lineTo(cx - t, cy + a);
  p.lineTo(cx - t, cy + t);
  p.lineTo(cx - a, cy + t);
  p.lineTo(cx - a, cy - t);
  p.lineTo(cx - t, cy - t);
  p.closePath();
}
// the plan's ruler margins: left, top
const ML = 78,
  MT = 74,
  MB = 30;

/* Gantry crane, NERV version: the hall's floor plan as the A.T. field board of 877 (a field of outlined + crosses
   between tick rulers), with the set-down mark drawn as the capture target of 81057 / 81120 (a framed ellipse in
   corner brackets and a crosshair, red, turning green under CAPTURE), flat. It fills the frame:
   - the floor a + at every 6 m bay node, running off the frame's edges, the bay numbers and letters on rulers along
     the top and the left; the walls, the runway rails along the hall, the stored equipment as hatched boxes with
     boxed names and heights, the planned L-shaped route dashed, the pick footprint dashed;
   - the bridge two long girders spanning the frame, latticed, with labelled end trucks on the runway rails, moving
     along the hall in held steps on twos; the trolley a box across them; pointers on the rulers;
   - the load a boxed plate: an outlined box with its weight in it on the floor, a lit plate with a LOAD tag while it
     hangs; the sway a thin white trace of the hook's last swings round the load point, inside a red limit ring on
     the trolley, the plate riding the swing;
   - the set-down mark: a frame, a red ellipse, a crosshair through it, a boxed caption hung from a corner where the
     load never goes; one white cel at touchdown, then the ellipse green and the plate a CAPTURE box (black, end caps)
     with the weight in it;
   - the hoist height a vertical scale strip (a fat bar rising to the load's height, the clearance line dashed);
     the height giant, the sway and the load cell beside it; the lift's step on a slab;
   - in the sway variant (?v=sway|clean) the swing passes the limit as the travel brakes: the plate goes dark in a
     red outline, its tag red, SWAY LIMIT blinks at the ring, the slab turns to a red HOLD / 振れ止め swapping solid
     and outlined 2.5 times a second until the anti-sway has damped it (RESUMING); the end is LOAD SET DOWN / 吊荷着床
     on a green slab.
   On a tall screen the plan is turned (the hall's length down the screen), the title and slab above it, the scale
   beside it and the readouts below; elsewhere they are a strip at the right.
   Same random draws, timeline and sounds as the original (crane.js). */
EVN('crane', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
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
  void clk0;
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
  const Zc = q2(Math.max(...ob.map(o => o.z)) + 1.5);

  // ---- the schedule (as the original) ----
  const tSl = 6 * AF,
    tTk = snap(rr(0.85, 1.0)),
    tH0 = tTk + 12 * AF,
    TH = snap(0.5 + Zc * 0.11),
    tH1 = tH0 + TH,
    tX0 = tH1 + 6 * AF,
    TXb = 1.0 + Math.abs(xt - xs) * 0.055;
  const W2 = ((Math.PI * 2) / 1.5) ** 2,
    C0 = 0.9,
    CHD = 2.4;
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
    tHs = i * AF;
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
      td = clamp(z / 0.6, 0, 1),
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
    return { x, y, z, sx, sy, ld, mode, hold: held(lt), sw: Math.hypot(sx, sy) };
  }
  const STEPS = [
    ['HOOK ON', '玉掛け', tSl, tTk],
    ['TAKE UP', '地切り', tTk, tH0],
    ['HOIST UP', '巻上げ', tH0, tH1],
    ['TRAVEL X', '走行', tX0, tX1],
    ['TRAVERSE Y', '横行', tY0, tY1],
    ['LOWER', '巻下げ', tL0, tL1],
    ['SET DOWN', '着床', tL1, tAll],
  ];
  function statusAt(lt) {
    if (lt >= tAll) return { m: 'fin', k: 'g', fill: lt - tAll > 1.2 || flip(lt - tAll, 5) };
    if (held(lt)) return { m: 'hold', k: 'r', fill: flip(lt - tHs, 5) };
    if (swayV && lt >= tHe && lt < tHe + 0.9) return { m: 'resume', k: 'a', fill: false };
    return { m: lt < tSl ? 'stby' : 'run', k: 'a', fill: lt >= tSl };
  }

  // the plan's scale and orientation in a region (x, y, w, h), the ruler margins included
  function fitIn(rg) {
    const aw = rg[2] - ML - 26,
      ah = rg[3] - MT - MB,
      s0 = Math.min(aw / HX, ah / HY),
      s1 = Math.min(aw / HY, ah / HX),
      rot = s1 > s0 * 1.04;
    return { rot, s: rot ? s1 : s0, aw, ah };
  }
  function side(w, h, port) {
    const SW = port ? 310 : clamp(w * 0.21, 280, 350),
      rg = [0, 0, w - SW, h],
      { rot, s, aw, ah } = fitIn(rg),
      hw = (rot ? HY : HX) * s,
      hh = (rot ? HX : HY) * s,
      g = { rg, rot, s, hw, hh, ox: ML + (aw - hw) / 2, oy: MT + (ah - hh) / 2, tall: false };
    g.x0 = w - SW + 8;
    g.x1 = w - 34;
    g.title = [g.x0, 34, 24];
    g.slab = [g.x0, h - 34 - 128, g.x1 - g.x0, 128];
    g.hz = { x: g.x0 + 4, y0: 182, y1: h - 34 - 128 - 50, lab: 140 };
    const cx = g.x0 + 132,
      zc = Math.min(92, (g.x1 - cx) / 1.75);
    g.rd = [
      [cx, 192, zc],
      [cx, 192 + zc + 96, Math.min(54, zc * 0.6)],
      [cx, 192 + zc + 96 + 112, Math.min(44, zc * 0.5)],
    ];
    return g;
  }
  // a tall screen: the hall turned, as wide as the screen allows less the scale beside it; the slab above it and the
  // readouts below, the three centred under the title, the + field behind them all
  function tall(w, h) {
    const rg = [0, 0, w - 170, h],
      TB = 130,
      SH = 124,
      RB = 230,
      s = Math.min((rg[2] - ML - 26) / HY, (h - TB - 20 - SH - 30 - MT - MB - 30 - RB) / HX),
      hw = HY * s,
      hh = HX * s,
      top = TB + Math.max(0, (h - TB - 20 - (SH + 30 + MT + hh + MB + 30 + RB)) / 2),
      oy = top + SH + 30 + MT,
      ry = oy + hh + MB + 40,
      g = { rg, rot: true, s, hw, hh, ox: ML + (rg[2] - ML - 26 - hw) / 2, oy, tall: true };
    g.title = [40, 44, 28];
    g.slab = [40, top, w - 80, SH];
    g.hz = { x: w - 150, y0: oy, y1: oy + hh, lab: oy - 50 };
    g.rd = [
      [40, ry, 104],
      [w * 0.47, ry, 62],
      [w * 0.47, ry + 116, 50],
    ];
    return g;
  }
  /* ---------- layout ----------
     The plan takes the screen less a strip at the right (the title, the hoist scale, the readouts, the slab), or on
     a tall screen the slab above it and the readouts below, the scale beside it. The hall is turned (its length down
     the screen) where that makes it larger. */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    let g = side(w, h, port);
    if (port) {
      const t = tall(w, h);
      if (t.s > g.s) g = t;
    }
    Object.assign(g, { w, h, port });
    const { rot, s, ox, oy, rg } = g;
    // metres to the stage: a point; a rectangle by its centre and half sizes
    g.P = rot ? (mx, my) => [ox + my * s, oy + mx * s] : (mx, my) => [ox + mx * s, oy + my * s];
    g.R = (cx, cy, ax, ay) => {
      const [u, v] = g.P(cx, cy),
        a = (rot ? ay : ax) * s,
        b = (rot ? ax : ay) * s;
      return [u - a, v - b, a * 2, b * 2];
    };
    // the metres the region covers along X and Y (for the crosses and the girders)
    g.ux = rot ? [(rg[1] - oy) / s, (rg[1] + rg[3] - oy) / s] : [(rg[0] - ox) / s, (rg[0] + rg[2] - ox) / s];
    g.uy = rot ? [(rg[0] - ox) / s, (rg[0] + rg[2] - ox) / s] : [(rg[1] - oy) / s, (rg[1] + rg[3] - oy) / s];
    return (G = g);
  }

  /* ---------- the board: the floor, the equipment, the mark's frame, the rulers, the strip's scale; one picture ---------- */
  const board = {};
  function paint(g) {
    const { s, P, R, rot, ox, oy, hw, hh, rg } = g,
      a = Math.min(1.2 * s, 34),
      tk = Math.max(3, a * 0.2);
    // the + field: every 6 m node, bright in the hall, dim outside it; building columns along the walls
    X.save();
    X.beginPath();
    X.rect(rg[0], rg[1], rg[2], rg[3]);
    X.clip();
    const inP = new Path2D(),
      outP = new Path2D(),
      col = [];
    for (let mx = Math.floor(g.ux[0] / 6) * 6; mx <= g.ux[1] + 6; mx += 6)
      for (let my = Math.floor(g.uy[0] / 6) * 6; my <= g.uy[1] + 6; my += 6) {
        const [u, v] = P(mx, my),
          wall = (mx === 0 || mx === HX) && my >= 0 && my <= HY,
          wall2 = (my === 0 || my === HY) && mx >= 0 && mx <= HX;
        if (wall || wall2) col.push([u, v]);
        else plusPath(mx > 0 && mx < HX && my > 0 && my < HY ? inP : outP, u, v, a, tk);
      }
    pen(A('a', 0.3), 2);
    X.stroke(outP);
    pen(A('a', 0.62), 2.5);
    X.stroke(inP);
    X.restore();
    // the walls and the runway rails (running off the frame)
    SR(ox, oy, hw, hh, A('a', 0.9), 3);
    pen(A('a', 0.9), 5);
    X.beginPath();
    for (const my of [0.8, HY - 0.8]) {
      const p0 = P(g.ux[0], my),
        p1 = P(g.ux[1], my);
      X.moveTo(p0[0], p0[1]);
      X.lineTo(p1[0], p1[1]);
    }
    X.stroke();
    const cs = Math.max(8, s * 0.7);
    for (const [u, v] of col) FR(u - cs / 2, v - cs / 2, cs, cs, A('a'));
    // the planned route: an L, along X first, then Y
    pen(A('a', 0.7), 2.5, [12, 9]);
    X.beginPath();
    X.moveTo(...P(xs, ys));
    X.lineTo(...P(xt, ys));
    X.lineTo(...P(xt, yt));
    X.stroke();
    X.setLineDash([]);
    // the stored equipment: hatched boxes, a boxed name and the height
    ob.forEach(o => {
      const [x, y, bw, bh] = R(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2),
        nm = o.nm[0],
        fs = clamp((16 * bw * 0.9) / (mwK(nm, FC(16, 700)) + 14.4), 14, 17);
      FR(x, y, bw, bh, '#000');
      stripes(x, y, bw, bh, A('a', 0.22), Math.max(4, s * 0.4));
      SR(x + 1, y + 1, bw - 2, bh - 2, A('a', 0.9), 2);
      lbox(nm, x + bw / 2, y + bh / 2 - fs * 1.05, fs, 'a', false, 'center', '#000');
      const sub = `${o.nm[1]}  H ${o.z.toFixed(1)} m`,
        sf = FC(fs * 0.95, 700),
        sw = mwK(sub, sf) + 10;
      FR(x + bw / 2 - sw / 2, y + bh / 2 + fs * 0.62, sw, fs * 1.25, '#000');
      T(sub, x + bw / 2, y + bh / 2 + fs * 1.28, sf, A('a'), 'center', 'middle');
    });
    // the pick footprint, dashed
    {
      const [x, y, bw, bh] = R(xs, ys, CW / 2, CD / 2);
      pen(A('a', 0.8), 2, [8, 6]);
      X.strokeRect(x, y, bw, bh);
      X.setLineDash([]);
    }
    // the set-down mark (81057): a frame, corner brackets, a crosshair; the ellipse is drawn live
    {
      const [x, y, fw, fh] = R(xt, yt, TFO[0], TFO[1]),
        [ix, iy, iw, ih] = R(xt, yt, TFI[0], TFI[1]),
        [cx, cy] = P(xt, yt),
        q = 0.8 * s,
        arm = 1.5 * s;
      X.fillStyle = A('a', 0.28);
      X.beginPath();
      X.rect(x, y, fw, fh);
      X.rect(ix + iw, iy, -iw, ih);
      X.fill();
      pen(A('a'), 3);
      X.strokeRect(x, y, fw, fh);
      pen(A('a'), 2);
      X.strokeRect(ix, iy, iw, ih);
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(ix, iy);
      X.moveTo(x + fw, y);
      X.lineTo(ix + iw, iy);
      X.moveTo(x, y + fh);
      X.lineTo(ix, iy + ih);
      X.moveTo(x + fw, y + fh);
      X.lineTo(ix + iw, iy + ih);
      X.stroke();
      // the brackets
      pen(A('r'), 3.5);
      X.beginPath();
      for (const [px, py, dx, dy] of [
        [x - q, y - q, 1, 1],
        [x + fw + q, y - q, -1, 1],
        [x - q, y + fh + q, 1, -1],
        [x + fw + q, y + fh + q, -1, -1],
      ]) {
        X.moveTo(px + dx * arm, py);
        X.lineTo(px, py);
        X.lineTo(px, py + dy * arm);
      }
      // the crosshair, running past the frame, with end bars
      const ex = fw / 2 + q * 2.6,
        ey = fh / 2 + q * 2.6,
        b = q * 0.9;
      X.moveTo(cx - ex, cy);
      X.lineTo(cx + ex, cy);
      X.moveTo(cx, cy - ey);
      X.lineTo(cx, cy + ey);
      for (const d of [-1, 1]) {
        X.moveTo(cx + d * ex, cy - b);
        X.lineTo(cx + d * ex, cy + b);
        X.moveTo(cx + d * (fw / 2 + q * 1.4), cy - b * 0.6);
        X.lineTo(cx + d * (fw / 2 + q * 1.4), cy + b * 0.6);
        X.moveTo(cx - b, cy + d * ey);
        X.lineTo(cx + b, cy + d * ey);
        X.moveTo(cx - b * 0.6, cy + d * (fh / 2 + q * 1.4));
        X.lineTo(cx + b * 0.6, cy + d * (fh / 2 + q * 1.4));
      }
      X.stroke();
    }
    // the rulers: the bay numbers along X, the letters along Y
    {
      const nTop = rot ? HY : HX,
        nLeft = rot ? HX : HY,
        lab = (axisX, m) => (axisX ? String(m / 6 + 1) : String.fromCharCode(65 + m / 6));
      FR(rg[0], oy - MT, rg[2], MT - 6, '#000');
      FR(ox - ML, oy - MT, ML - 6, hh + MT + MB, '#000');
      pen(A('a'), 2);
      X.beginPath();
      X.moveTo(ox, oy - 14);
      X.lineTo(ox + hw, oy - 14);
      for (let m = 0; m <= nTop; m++) {
        const u = ox + m * s;
        X.moveTo(u, oy - 14);
        X.lineTo(u, oy - 14 - (m % 6 ? 7 : 16));
      }
      X.moveTo(ox - 14, oy);
      X.lineTo(ox - 14, oy + hh);
      for (let m = 0; m <= nLeft; m++) {
        const v = oy + m * s;
        X.moveTo(ox - 14, v);
        X.lineTo(ox - 14 - (m % 6 ? 7 : 16), v);
      }
      X.stroke();
      for (let m = 0; m <= nTop; m += 6) T(lab(!rot, m), ox + m * s, oy - 44, FB(22, 900), A('a'), 'center', 'middle');
      for (let m = 0; m <= nLeft; m += 6) T(lab(rot, m), ox - 48, oy + m * s, FB(22, 900), A('a'), 'center', 'middle');
      T(rot ? 'Y' : 'X', ox - 48, oy - 44, FC(18, 700), A('a', 0.7), 'center', 'middle');
    }
    // the title
    {
      const [tx, ty, tf] = g.title,
        sub = `天井クレーン   HALL ${hall} // No.${cno} // ${SWL}t`;
      if (g.tall) FR(tx - 12, ty - 12, Math.max(mwK(sub, FC(tf * 0.72, 700)), 300) + 24, tf * 2.9 + 16, '#000');
      cap('GANTRY CRANE', sub, tx, ty, tf, 'a');
    }
    // the hoist scale: a channel, a tick a half metre, a figure a metre, the clearance dashed
    {
      const { x, y0, y1, lab } = g.hz,
        zy = m => y1 - (m / ZS) * (y1 - y0);
      T('HOIST 揚程', x, lab, FC(20, 700), A('a'), 'left', 'middle');
      SR(x + 1, y0, 40, y1 - y0, A('a', 0.6), 2);
      pen(A('a'), 2);
      X.beginPath();
      for (let m = 0; m <= ZS * 2; m++) {
        const v = zy(m / 2);
        X.moveTo(x + 46, v);
        X.lineTo(x + (m % 2 ? 56 : 66), v);
      }
      X.stroke();
      for (let m = 0; m <= ZS; m++) T(String(m), x + 72, zy(m), FB(18, 900), A('a'), 'left', 'middle');
      pen(A('a'), 2.5, [7, 5]);
      X.beginPath();
      X.moveTo(x - 4, zy(Zc));
      X.lineTo(x + 66, zy(Zc));
      X.stroke();
      X.setLineDash([]);
      T('CLR', x + 21, zy(Zc) - 13, FB(14, 900), A('a'), 'center', 'middle');
    }
    // the readouts' captions (on a tall screen, on a black band below the plan)
    if (g.tall) FR(0, g.rd[0][1] - 28, rg[2], g.h - g.rd[0][1] + 28, '#000');
    const RDL = ['HEIGHT', 'SWAY  振れ角', 'LOAD  荷重'];
    g.rd.forEach(([x, y], i) => T(RDL[i], x, y, FC(19, 700), A('a'), 'left', 'middle'));
  }
  /* ---------- the set-down mark's caption ----------
     A box hung from a corner of the mark's frame (81057's SUPERELECTROMAGNETIC … and 8th ANGEL captions), drawn last
     over the plan, placed once a size where nothing moving ever comes: of the places round the frame, the one clear
     of the load's path (the travel along X, the traverse and the lowering, with its tag and the limit ring's label),
     of where the bridge stands at the end and as far as may be of where it passes, of the equipment and the pick
     footprint, and inside the plan; first on the side away from where the load comes in. */
  const CL1 = 'SET-DOWN MARK',
    CL2 = `着床点 ${ref(xt, yt)}`,
    CL3 = `LOT-${lot}`,
    CF1 = FB(17, 900),
    CF2 = FM(17, 900);
  function capBox(g) {
    const fk = fontKey();
    if (g.capK === fk) return g.cap;
    g.capK = fk;
    const { s, R, rot, ox, oy, hw, hh, rg } = g,
      cw = Math.max(mwK(CL1, CF1), mwK(CL2, CF2) + 16 + mwK(CL3, CF1)) + 24,
      ch = 60,
      [fx, fy, fw, fh] = R(xt, yt, TFO[0], TFO[1]),
      q = 0.8 * s,
      gp = q + 8,
      grow = ([x, y, w, h], l, t, r, b) => [x - l, y - t, w + l + r, h + t + b],
      // what moves: the load along X (swinging), then across and down onto the mark, with its tags; the bridge where
      // it ends, and where it passes
      hard = [
        grow(R((xs + xt) / 2, ys, Math.abs(xt - xs) / 2 + 6.6, 3.8), 24, 84, 110, 24),
        grow(R(xt, (ys + yt) / 2, 4.6, Math.abs(yt - ys) / 2 + 3.8), 24, 84, 110, 24),
        [fx - q, fy - q, fw + 2 * q, fh + 2 * q],
      ],
      bridgeEnd = R(xt, HY / 2, 2.5, 200),
      bridgeWay = R((xs + xt) / 2, HY / 2, Math.abs(xt - xs) / 2 + 2.5, 200),
      soft = ob.map(o => {
        const [x, y, w, h] = R(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2),
          lw = mwK(o.nm[0], FC(17, 700)) + 20;
        return lw > w ? [x + w / 2 - lw / 2, y, lw, h] : [x, y, w, h];
      });
    {
      const [x, y, w, h] = R(xs, ys, CW / 2, CD / 2),
        lw = mwK(`PICK 吊上点 ${ref(xs, ys)}`, FX('PICK', 15, 700)) + 20;
      soft.push([Math.min(x, x + w / 2 - lw / 2), y, Math.max(w, lw), h + 34]);
    }
    const ov = (a, b) =>
        Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
        Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])),
      sx1 = Math.min(rg[0] + rg[2] - 6, ox + hw + 24),
      sy1 = g.tall ? oy + hh + MB + 8 : rg[1] + rg[3] - 6,
      safe = [ox + 2, oy + 2, sx1 - ox - 2, sy1 - oy - 2],
      cands = [];
    // the side away from where the load comes in (across the hall, Y), then the far end (along it, X), then the
    // others; a side in the hall's terms is above or below the frame on the screen, or beside it when turned
    for (const [side, d] of [
      ['y', yt > ys ? 1 : -1],
      ['x', xt > xs ? 1 : -1],
      ['x', xt > xs ? -1 : 1],
      ['y', yt > ys ? -1 : 1],
    ]) {
      // along the side, from hanging past one corner to hanging past the other
      if ((side === 'y') !== rot) {
        const y = d > 0 ? fy + fh + gp : fy - gp - ch,
          x0 = fx - q - cw + 24,
          x1 = fx + fw + q - 24;
        for (let k = 0; k <= 12; k++) cands.push([x0 + ((x1 - x0) * k) / 12, y, cw, ch]);
      } else {
        const x = d > 0 ? fx + fw + gp : fx - gp - cw,
          y0 = fy - q - ch + 20,
          y1 = fy + fh + q - 20;
        for (let k = 0; k <= 8; k++) cands.push([x, y0 + ((y1 - y0) * k) / 8, cw, ch]);
      }
    }
    let best = null,
      bs = Infinity;
    cands.forEach((c, i) => {
      let p = i + (c[2] * c[3] - ov(c, safe)) * 50 + ov(c, bridgeEnd) * 20 + ov(c, bridgeWay) * 1.5;
      for (const r of hard) p += ov(c, r) * 50;
      for (const r of soft) p += ov(c, r) * 6;
      if (p < bs) {
        bs = p;
        best = c;
      }
    });
    return (g.cap = best);
  }
  function drawCap(g) {
    const [x, y, w, h] = capBox(g);
    FR(x, y, w, h, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a'), 2);
    TI(CL1, x + 12, y + 24, CF1, A('a'), 'left', 'alphabetic');
    TI(CL2, x + 12, y + 49, CF2, A('a'), 'left', 'alphabetic');
    TI(CL3, x + w - 12, y + 49, CF1, A('a'), 'right', 'alphabetic');
  }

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

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { s, P, R } = g,
        S = at(lt),
        up = S.mode !== 'idle' && S.mode !== 'sling' && S.mode !== 'take' && S.mode !== 'white' && S.mode !== 'set',
        down = S.mode === 'set';

      putBoard(boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}`, () => paint(g)));

      // ---- the set-down mark's ellipse: red, one white cel at touchdown, then green; the crosshair through it ----
      {
        const [cx, cy] = P(xt, yt),
          rx = (g.rot ? TEL[1] : TEL[0]) * s,
          rz = (g.rot ? TEL[0] : TEL[1]) * s;
        X.beginPath();
        X.ellipse(cx, cy, rx, rz, 0, 0, TAU);
        X.fillStyle = '#000';
        X.fill();
        X.fillStyle = S.mode === 'white' ? A('w') : down ? A('g', 0.72) : A('r', 0.5);
        X.fill();
        pen('#000', 2.5);
        X.beginPath();
        X.moveTo(cx - rx, cy);
        X.lineTo(cx + rx, cy);
        X.moveTo(cx, cy - rz);
        X.lineTo(cx, cy + rz);
        X.stroke();
      }

      // ---- the bridge: two girders spanning the frame, latticed, end trucks on the runway rails ----
      const gm = 0.95,
        [y0m, y1m] = g.uy;
      pen(A('a'), 5);
      X.beginPath();
      for (const d of [-gm, gm]) {
        X.moveTo(...P(S.x + d, y0m));
        X.lineTo(...P(S.x + d, y1m));
      }
      X.stroke();
      pen(A('a', 0.8), 1.5);
      X.beginPath();
      for (let m = Math.floor(y0m / 1.5) * 1.5; m < y1m; m += 1.5) {
        X.moveTo(...P(S.x - gm, m));
        X.lineTo(...P(S.x + gm, m + 0.75));
      }
      X.stroke();
      for (const my of [0.8, HY - 0.8]) {
        const [x, y, bw, bh] = R(S.x, my, 2.2, 0.75);
        FR(x - 3, y - 3, bw + 6, bh + 6, '#000');
        FR(x, y, bw, bh, A('a'));
      }
      {
        const [x, y, bw, bh] = R(S.x, HY - 0.8, 2.2, 0.75);
        TI(
          `No.${cno}`,
          x + bw / 2,
          y + bh / 2 + 1,
          FB(Math.min(16, bh * 0.6, bw * 0.3), 900),
          '#000',
          'center',
          'middle'
        );
      }
      // ---- the trolley: a box across the girders ----
      {
        const [x, y, bw, bh] = R(S.x, S.y, 1.7, 4.1);
        FR(x, y, bw, bh, '#000');
        SR(x + 2, y + 2, bw - 4, bh - 4, A('a'), 4);
      }
      // ruler pointers: the bridge along X, the trolley along Y
      {
        const [u, v] = P(S.x, S.y),
          q = 11;
        X.fillStyle = A('a');
        X.beginPath();
        X.moveTo(u, g.oy - 4);
        X.lineTo(u - q, g.oy - 4 - q * 1.3);
        X.lineTo(u + q, g.oy - 4 - q * 1.3);
        X.closePath();
        X.moveTo(g.ox - 4, v);
        X.lineTo(g.ox - 4 - q * 1.3, v - q);
        X.lineTo(g.ox - 4 - q * 1.3, v + q);
        X.closePath();
        X.fill();
      }

      // the pick footprint's label, once the load is off it
      if (lt >= tX0) {
        const [x, y, bw, bh] = R(xs, ys, CW / 2, CD / 2);
        lbox(`PICK 吊上点 ${ref(xs, ys)}`, x + bw / 2, y + bh + 8, 15, 'a', false, 'center', '#000');
      }
      // ---- the load: the plate riding the swing ----
      const dx = (S.sx / LIM) * RL,
        dy = (S.sy / LIM) * RL,
        [px, py, pw, phh] = R(S.x + dx, S.y + dy, CW / 2, CD / 2),
        wt = `${mass.toFixed(1)}t`;
      if (up) {
        // lit while it moves; held, the plate goes dark in a red outline, the swing traced across it
        const k = S.hold ? 'r' : 'a';
        FR(px - 3, py - 3, pw + 6, phh + 6, '#000');
        if (S.hold) {
          SR(px + 3, py + 3, pw - 6, phh - 6, A(k), 6);
          SR(px + 12, py + 12, pw - 24, phh - 24, A(k), 2);
        } else {
          FR(px, py, pw, phh, A(k));
          SR(px + 8, py + 8, pw - 16, phh - 16, '#000', 2.5);
        }
      } else if (S.mode === 'white') FR(px, py, pw, phh, A('w'));
      else {
        // on the floor: an outlined box with the weight in it; set down, the CAPTURE box with its end caps
        const blink = S.mode === 'sling' && !flip(lt, 6);
        FR(px, py, pw, phh, '#000');
        SR(px + 2, py + 2, pw - 4, phh - 4, A('a'), blink ? 1.5 : 4);
        SR(px + 9, py + 9, pw - 18, phh - 18, A('a', 0.6), 1.5);
        if (down) {
          const ew = Math.max(8, pw * 0.06);
          FR(px - ew - 6, py + 6, ew, phh - 12, A('a'));
          FR(px + pw + 6, py + 6, ew, phh - 12, A('a'));
        }
        big(
          wt,
          px + pw / 2,
          py + phh / 2 + fitH(wt, pw * 0.7, phh * 0.42) / 2,
          fitH(wt, pw * 0.7, phh * 0.42),
          A('a'),
          'center'
        );
      }

      // ---- the sway: the red limit ring on the trolley, the hook's last swings traced in it ----
      if (lt >= tH0 && lt < tSet) {
        const [cx, cy] = P(S.x, S.y),
          rr_ = RL * s,
          f = Math.floor(lt * 12);
        pen('#000', 9);
        X.beginPath();
        X.arc(cx, cy, rr_, 0, TAU);
        X.stroke();
        pen(A('r'), 3.5);
        X.beginPath();
        X.arc(cx, cy, rr_, 0, TAU);
        for (let i = 0; i < 4; i++) {
          const c = Math.cos((i * Math.PI) / 2),
            n = Math.sin((i * Math.PI) / 2);
          X.moveTo(cx + c * rr_, cy + n * rr_);
          X.lineTo(cx + c * (rr_ + 14), cy + n * (rr_ + 14));
        }
        X.stroke();
        const pts = [];
        for (let k = 18; k >= 0; k--) {
          if (f - k < tH0 * 12) continue;
          const q = at((f - k) / 12 + 1e-6);
          pts.push(P(S.x + (q.sx / LIM) * RL, S.y + (q.sy / LIM) * RL));
        }
        if (pts.length > 1) {
          for (const [c, lw] of [
            ['#000', 7],
            [A('w'), 3],
          ]) {
            pen(c, lw);
            X.lineJoin = 'round';
            X.beginPath();
            pts.forEach(([u, v], i) => (i ? X.lineTo(u, v) : X.moveTo(u, v)));
            X.stroke();
          }
        }
        // the load point, a +
        const [hx, hy] = P(S.x + dx, S.y + dy);
        FR(hx - 15, hy - 4, 30, 8, '#000');
        FR(hx - 4, hy - 15, 8, 30, '#000');
        FR(hx - 13, hy - 2, 26, 4, A('w'));
        FR(hx - 2, hy - 13, 4, 26, A('w'));
        const lx = cx + rr_ * 0.74 + 8,
          ly = cy - rr_ * 0.74 - 30;
        if (S.hold) {
          if (flip(lt - tHs, 5)) lbox('SWAY LIMIT', lx, ly, 16, 'r', true, 'left');
        } else lbox(`LIMIT ${LIM}°`, lx, ly, 15, 'r', false, 'left', '#000');
      }

      // the load's tag, over the ring
      if (up) lbox(`LOAD ${wt}`, px, py - 36, 18, S.hold ? 'r' : 'a', true, 'left');
      // the mark's caption, last over the plan
      drawCap(g);

      // ---- the hoist scale's bar: the load's height ----
      {
        const { x, y0, y1 } = g.hz,
          zy = y1 - (S.z / ZS) * (y1 - y0),
          k = S.hold ? 'r' : down ? 'g' : 'a';
        if (S.z > 0.01) FR(x + 7, zy, 28, y1 - zy - 2, A(k));
        X.fillStyle = A(k);
        X.beginPath();
        X.moveTo(x + 44, zy);
        X.lineTo(x + 58, zy - 9);
        X.lineTo(x + 58, zy + 9);
        X.closePath();
        X.fill();
      }
      // ---- the readouts: the height giant, the sway, the load cell ----
      {
        const [[zx, zy0, zc], [sx0, sy0, sc], [lx, ly0, lc]] = g.rd,
          zk = S.hold ? 'r' : 'a',
          zs = S.z.toFixed(1),
          zf = FB(zc / 0.72, 900);
        T(zs, zx, zy0 + 22 + zc, zf, A(zk), 'left', 'alphabetic', 0.62);
        TI('m', zx + mwK(zs, zf) * 0.62 + 6, zy0 + 22 + zc, FB(zc * 0.42, 900), A(zk), 'left', 'alphabetic', 0.8);
        const over = S.sw > LIM,
          sk = over ? 'r' : 'a',
          sv = `${S.sw.toFixed(1)}°`,
          sf = FB(sc / 0.72, 900);
        T(sv, sx0, sy0 + 20 + sc, sf, A(sk), 'left', 'alphabetic', 0.62);
        TI(
          `/ ${LIM}°`,
          sx0 + mwK(sv, sf) * 0.62 + 8,
          sy0 + 20 + sc,
          FB(sc * 0.42, 900),
          A(sk),
          'left',
          'alphabetic',
          0.8
        );
        const lv = S.ld.toFixed(1),
          lf = FB(lc / 0.72, 900);
        T(lv, lx, ly0 + 20 + lc, lf, A('a'), 'left', 'alphabetic', 0.62);
        TI('t', lx + mwK(lv, lf) * 0.62 + 6, ly0 + 20 + lc, FB(lc * 0.42, 900), A('a'), 'left', 'alphabetic', 0.8);
      }

      // ---- the slab: the lift's step (HOLD, RESUMING, LOAD SET DOWN) ----
      {
        const [bx, by, bw, bh] = g.slab,
          st = statusAt(lt);
        let si = -1;
        STEPS.forEach((q, i) => {
          if (lt >= q[2]) si = i;
        });
        const [word, jp, line] =
            st.m === 'fin'
              ? ['LOAD SET DOWN', '吊荷着床', 'STEP 07 / 07']
              : st.m === 'hold'
                ? ['HOLD', '振れ止め', 'SWAY LIMIT']
                : st.m === 'resume'
                  ? ['RESUMING', '運転再開', 'SWAY DAMPED']
                  : si < 0
                    ? ['STANDBY', '待機', 'LIFT PREPARATION']
                    : [STEPS[si][0], STEPS[si][1], `STEP ${pad(si + 1)} / 07`],
          k = st.k,
          ink = st.fill ? '#000' : A(k),
          wh = fitH(word, bw - 40, bh * 0.44);
        FR(bx - 6, by - 6, bw + 12, bh + 12, '#000');
        if (st.fill) FR(bx, by, bw, bh, A(k));
        else SR(bx + 2, by + 2, bw - 4, bh - 4, A(k), 4);
        TI(line, bx + 18, by + 30, FC(20, 700), ink, 'left', 'middle');
        TI(jp, bx + bw - 18, by + 30, FM(22, 900), ink, 'right', 'middle');
        big(word, bx + 18, by + bh - 20, wh, ink, 'left');
      }
      X.restore();
    },
  });
});
