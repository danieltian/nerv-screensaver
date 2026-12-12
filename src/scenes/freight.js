import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, fw, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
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
// a car's run: a trapezoid speed profile (accelerate, cruise, brake), 0–1 in and out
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

/* Freight elevators (貨物昇降機). Not in the reference videos: an original screen in the monitors' vocabulary, the
   board for one group of the base's freight lifts, laid out as a triptych (the owner's 2026-12-11 request to vary
   the boards' layouts; magi's three blocks):
   - across the top, the status ribbon: the state, its Japanese and marching chevrons, the state tag with its lamp
     and the group clock at its right end;
   - in the middle, under the title, the elevation of 6–8 shafts against the levels from SURFACE down to the CAGE
     DECK (spacing part even, part true to depth; the level names at the left, their depths at the right), each car
     a flat block riding its cable, each shaft's number over it and its car's depth under it;
   - the left wing, the call queue of the jobs (route, cargo, load, state); the right wing, the group's totals over
     each car's door and brake words.
   A phone held upright stacks them: ribbon, title, elevation, then the two wings side by side.
   The arc: the cars sit outlined at their landings, then are dispatched one after another (doors CLOSE two-cel,
   brake FREE, the car solid amber), run on twos with a trapezoid speed profile to a destination bracket that blinks
   at 3 Hz, land (one white cel, doors open, solid green), some take a second job; the board ends on ALL CARS AT
   DESTINATION / 搬送完了, the ribbon swapping solid ↔ outline at 2.5 a second, then solid. In about 45 % of
   showings (?v=brake|clean pins it) one car trips its emergency brake mid-run: it goes red (E-BRK), every other
   moving car HOLDs where it is, the ribbon swaps red ↔ black at 2.5 Hz for 1.5–1.9 s, then BRAKE RELEASED and the
   group runs on. Motion is scheduled in "group time", which stands still during the hold.
   Cost: one board layer holds the frames, the level lines and labels (drawn once a size) and every readout (shaft
   numbers and depths, door and brake rows, queue rows, totals, clock, ribbon), each drawn into it again only when
   what it shows changes; a frame is a copy of the board with the cars, cables and destination brackets over it. */
EV('freight', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    brake = pin === 'brake' || (pin !== 'clean' && chance(0.45)),
    grp = pick(['A', 'B', 'C', 'D', 'F']),
    route = ri(1, 6),
    clk0 = ri(3, 50) * 60 + ri(0, 59),
    NL = LV.length,
    dep = [0];
  for (let i = 1; i < NL; i++) dep.push(dep[i - 1] + ri(6, 15) * 10);
  // a level's place down the shaft, 0–1: part even spacing (readable labels), part true depth
  const fy = dep.map((d, i) => 0.62 * (i / (NL - 1)) + 0.38 * (d / dep[NL - 1])),
    depthAt = f => {
      let i = 0;
      while (i < NL - 2 && f > fy[i + 1]) i++;
      return lerp(dep[i], dep[i + 1], clamp((f - fy[i]) / (fy[i + 1] - fy[i]), 0, 1));
    };
  const n = pick([6, 7, 7, 8, 8]),
    CAP = 8.4, // every car is home by this group time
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
    g.tGo = g.tC + 10 * AF; // doors closing, then the brake comes off
    const lv = Math.abs(g.b - g.a);
    g.Tm = snap(Math.max(0.4 + lv * 0.3, Math.min(0.45 + lv * rr(0.5, 0.66), CAP - g.tGo)));
    g.tArr = g.tGo + g.Tm;
    g.tDone = g.tArr + 8 * AF; // one white cel, then the doors open
  };
  // dispatch: the longer runs tend to go first
  let td = rr(0.4, 0.65);
  cars
    .slice()
    .sort((p, q) => q.key - p.key)
    .forEach(c => {
      legT(c.legs[0], td);
      td += rr(0.28, 0.55);
    });
  // a second job for some of the cars that land early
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
  // the jobs, in dispatch order
  const jobs = cars.flatMap(c => c.legs.map((g, i) => ({ c, g, i }))).sort((p, q) => p.g.tC - q.g.tC);
  jobs.forEach((j, i) => (j.no = i + 1));
  // the emergency brake: on the longest first run, part way down it; the group holds for HB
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
    // group time: stands still while the brake holds
    mt = lt => (lt < tB ? lt : lt < tR ? tB : lt - HB),
    tAllM = Math.max(...jobs.map(j => j.g.tDone)),
    tAll = tAllM + HB,
    held = lt => lt >= tB && lt < tR;

  // ---- a car's state at time lt ----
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
  const doorOf = s =>
    s.st === 'close'
      ? 'CLOSE'
      : s.st === 'open'
        ? 'OPEN*'
        : s.st === 'run' || s.st === 'hold' || s.st === 'ebrk'
          ? 'SHUT'
          : 'OPEN';
  const brkOf = s => (s.st === 'run' ? 'FREE' : s.st === 'hold' ? 'HOLD' : s.st === 'ebrk' ? 'E-BRK' : 'SET');
  // a job's state word and colour key
  function jobAt(j, s) {
    if (s.li < j.i) return ['QUEUED', 'q'];
    if (s.li > j.i) return ['ARRIVED', 'g'];
    switch (s.st) {
      case 'close':
        return ['DOOR', 'f'];
      case 'run':
        return [s.dir > 0 ? 'RUN ▼' : 'RUN ▲', 'a'];
      case 'hold':
        return ['HOLD', 'b'];
      case 'ebrk':
        return ['E-BRAKE', 'r'];
      default:
        return ['ARRIVED', 'g'];
    }
  }

  // ---- layout, in design units: the ribbon over a triptych ----
  function geo(dw, dh, port) {
    const M = 24,
      G = 16,
      BH = 30,
      rh = port ? 104 : 74, // the status ribbon
      th = port ? 84 : 66, // the title over the centre
      bw = dw - 2 * M,
      rib = [M, 14, bw, rh],
      y0 = 14 + rh + G,
      y1 = dh - 18;
    let ttl, elev, queue, tot, dbk;
    if (!port) {
      const ww = Math.round((bw - 2 * G) * 0.27),
        cw = bw - 2 * G - 2 * ww,
        cx = M + ww + G,
        rx = cx + cw + G,
        h = y1 - y0,
        tth = Math.round((h - G) * 0.36);
      ttl = [cx, y0, cw, th];
      elev = [cx, y0 + th + 6, cw, h - th - 6];
      queue = [M, y0, ww, h];
      tot = [rx, y0, ww, tth];
      dbk = [rx, y0 + tth + G, ww, h - tth - G];
    } else {
      // a phone held upright: the centre panel full width, the two wings side by side under it
      const h = y1 - y0 - th - 6 - G,
        eh = Math.round(h * 0.52),
        wy = y0 + th + 6 + eh + G,
        wh = y1 - wy,
        ww = (bw - G) / 2,
        tth = Math.round((wh - G) * 0.36);
      ttl = [M, y0, bw, th];
      elev = [M, y0 + th + 6, bw, eh];
      queue = [M, wy, ww, wh];
      tot = [M + ww + G, wy, ww, tth];
      dbk = [M + ww + G, wy + tth + G, ww, wh - tth - G];
    }
    // under the queue, when the wing has room for it, the dispatch timeline
    let tl = null;
    const need = r => BH + 36 + jobs.length * r + 10,
      [qx, qy, qw, qh] = queue;
    if (qh - need(30) >= 170 + G) {
      const h1 = Math.min(need(40), qh - 170 - G);
      queue = [qx, qy, qw, h1];
      tl = [qx, qy + h1 + G, qw, qh - h1 - G];
    }
    const g = { M, G, BH, rib, ttl, elev, queue, tl, tot, dbk, port };
    g.e = elevGeo(g);
    g.rq = ribGeo(g);
    return g;
  }
  function elevGeo(g) {
    const [x, y, w, h] = g.elev,
      lw = clamp(w * 0.17, 104, 170),
      rw = clamp(w * 0.1, 62, 96),
      sx0 = x + lw,
      sw = (x + w - rw - sx0) / n,
      iw = Math.min(sw * 0.8, sw - 8),
      hd = clamp(h * 0.065, 24, 40),
      ft = clamp(h * 0.06, 24, 36),
      top = y + g.BH + 8 + hd,
      bot = y + h - ft - 8;
    let minF = 1;
    for (let i = 0; i < NL - 1; i++) minF = Math.min(minF, fy[i + 1] - fy[i]);
    let ch = Math.min(iw * 0.9, ((bot - top) * minF * 0.7) / (1 + minF * 0.7));
    const y0L = top + ch / 2 + 4,
      y1L = bot - ch / 2 - 4;
    ch = Math.min(ch, (y1L - y0L) * minF * 0.74);
    return {
      x,
      y,
      w,
      h,
      lw,
      rw,
      sx0,
      sx1: sx0 + sw * n,
      sw,
      iw,
      cw: iw - Math.max(4, iw * 0.14),
      hd,
      ft,
      top,
      bot,
      ch,
      gap: (y1L - y0L) * minF,
      yOf: f => y0L + f * (y1L - y0L),
      cx: k => sx0 + sw * (k + 0.5),
    };
  }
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
    title(g);
    elevStatic(g);
    bar(g.queue, 'CALL QUEUE // DISPATCH ORDER', '呼出待ち', g.BH);
    queueStatic(g);
    if (g.tl) tlStatic(g);
    bar(g.tot, 'GROUP TOTALS', '搬送集計', g.BH);
    totStatic(g);
    bar(g.dbk, 'DOORS // BRAKES', '扉・制動', g.BH);
    dbStatic(g);
  }
  // the title, centred over the middle panel, with rules out to its edges
  function title(g) {
    const [x, y, w, h] = g.ttl,
      j = '貨物昇降機',
      e = 'FREIGHT ELEVATORS',
      sub = `CARGO TRANSPORT CONTROL // SHAFT GROUP ${grp} // GEOFRONT ACCESS ROUTE ${route}`,
      l1 = h * 0.66,
      jf = fM(j, w * 0.34, l1 * 0.78),
      jw = MW(j, jf),
      ef = fB(e, w * 0.62 - 20, l1 * 0.8, 900, 0.8),
      ew = MW(e, ef) * 0.8,
      tw = jw + 20 + ew,
      x0 = x + (w - tw) / 2,
      my = y + l1 * 0.52;
    TS(j, x0, my, jf, A('a'), 1, 'left', 'middle');
    T(e, x0 + jw + 20, my + l1 * 0.03, ef, A('a'), 'left', 'middle', 0.8);
    if (x0 - x > 40) {
      FR(x + 4, my - 1.5, x0 - x - 20, 3, A('a', 0.7));
      FR(x0 + tw + 16, my - 1.5, x + w - 4 - (x0 + tw + 16), 3, A('a', 0.7));
      FR(x + 4, my - 10, 3, 20, A('a', 0.7));
      FR(x + w - 7, my - 10, 3, 20, A('a', 0.7));
    }
    T(sub, x + w / 2, y + l1 + (h - l1) * 0.5, fC(sub, w - 20, (h - l1) * 0.62), A('a', 0.85), 'center', 'middle');
  }
  function elevStatic(g) {
    const e = g.e,
      { x, w, lw, rw } = e;
    bar(g.elev, 'SHAFT ELEVATION // CAR POSITION', '昇降路断面', g.BH);
    // the label columns' edges
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1.5;
    L(x + lw - 6, e.y + g.BH + 6, x + lw - 6, e.y + e.h - 6);
    L(x + w - rw + 6, e.y + g.BH + 6, x + w - rw + 6, e.y + e.h - 6);
    // levels: a dashed line across; at the left the name over the line and the Japanese under it, the depth at the
    // right
    const fs = Math.min(16, e.gap * 0.34),
      js = Math.min(15, e.gap * 0.3),
      df = FT(Math.min(14, e.gap * 0.34, rw * 0.2)),
      tw = lw - 22;
    for (let i = 0; i < NL; i++) {
      const y = e.yOf(fy[i]);
      X.strokeStyle = A('a', 0.32);
      X.lineWidth = 1;
      X.setLineDash([6, 5]);
      L(x + 6, y, x + w - 6, y);
      X.setLineDash([]);
      const nm = LV[i][0],
        edge = i === 0 || i === NL - 1;
      T(nm, x + 10, y - 3, fB(nm, tw, fs, 900, 0.9), A(edge ? 'w' : 'a'), 'left', 'alphabetic', 0.9);
      TS(LV[i][1], x + 10, y + 3, fM(LV[i][1], tw, js), A('a', 0.85), 0.4, 'left', 'top');
      const d = i ? `-${String(dep[i]).padStart(4, '0')}m` : '±0000m';
      T(d, x + w - 10, y - 3, df, A(edge ? 'w' : 'a', 0.8), 'right', 'alphabetic');
    }
    // the header and footer rows' names, English over Japanese
    const ry = (e.top - e.hd + e.top) / 2,
      fr = e.bot + 8 + e.ft / 2,
      hs = Math.min(14, e.hd * 0.36),
      fs2 = Math.min(14, e.ft * 0.38);
    T('SHAFT', x + 10, ry - hs * 0.55, fB('SHAFT', tw, hs), A('a'), 'left', 'middle');
    TS('昇降路', x + 10, ry + hs * 0.6, fM('昇降路', tw, hs), A('a', 0.85), 0.4, 'left', 'middle');
    T('DEPTH', x + w - 10, ry - hs * 0.55, fB('DEPTH', rw - 20, hs), A('a'), 'right', 'middle');
    TS('深度', x + w - 10, ry + hs * 0.6, fM('深度', rw - 20, hs), A('a', 0.85), 0.4, 'right', 'middle');
    T('CAR DEPTH', x + 10, fr - fs2 * 0.55, fB('CAR DEPTH', tw, fs2), A('a'), 'left', 'middle');
    TS('現在深度', x + 10, fr + fs2 * 0.6, fM('現在深度', tw, fs2), A('a', 0.85), 0.4, 'left', 'middle');
    // shafts: walls, a landing sill at every level, the sheave at the top
    for (let k = 0; k < n; k++) {
      const cx = e.cx(k),
        x0 = cx - e.iw / 2,
        x1 = cx + e.iw / 2;
      X.strokeStyle = A('a', 0.75);
      X.lineWidth = 2;
      L(x0, e.top - 2, x0, e.bot + 2);
      L(x1, e.top - 2, x1, e.bot + 2);
      X.strokeStyle = A('a');
      X.lineWidth = 3;
      const st = Math.max(4, e.iw * 0.14);
      for (let i = 0; i < NL; i++) {
        const y = e.yOf(fy[i]);
        L(x0, y + e.ch / 2, x0 + st, y + e.ch / 2);
        L(x1 - st, y + e.ch / 2, x1, y + e.ch / 2);
      }
      FR(x0 - 3, e.top - 4, e.iw + 6, 4, A('a', 0.75));
    }
  }
  // a shaft's header cell: its number; solid while its car runs, with the direction
  function shaftHead(g, k, s) {
    const e = g.e,
      cx = e.cx(k),
      y = e.top - e.hd - 2,
      w = Math.min(e.sw - 4, e.iw + 10),
      h = e.hd - 4,
      mv = s.st === 'run' || s.st === 'close',
      k2 = s.st === 'ebrk' ? 'r' : s.st === 'hold' ? 'b' : s.st === 'done' || s.st === 'open' ? 'g' : 'a';
    FR(cx - e.sw / 2 + 1, y - 1, e.sw - 2, h + 2, '#000');
    const solid = mv || s.st === 'ebrk' || s.st === 'hold';
    if (solid) FR(cx - w / 2, y, w, h, A(k2));
    else SR(cx - w / 2 + 1, y + 1, w - 2, h - 2, A(k2, s.st === 'park' ? 0.6 : 1), 2);
    const lab = pad(k + 1),
      f = fB('00', w * 0.42, h * 0.72);
    T(lab, cx - (s.dir ? w * 0.12 : 0), y + h * 0.55, f, solid ? '#000' : A(k2), 'center', 'middle');
    if (s.dir && s.st !== 'white') {
      const ax = cx + w * 0.26,
        ay = y + h / 2,
        as = Math.min(h * 0.28, w * 0.12);
      X.fillStyle = solid ? '#000' : A(k2);
      X.beginPath();
      X.moveTo(ax - as, ay - as * s.dir * 0.8);
      X.lineTo(ax + as, ay - as * s.dir * 0.8);
      X.lineTo(ax, ay + as * s.dir * 0.8);
      X.closePath();
      X.fill();
    }
  }
  // a shaft's footer: its car's depth
  function shaftDepth(g, k, s, dStr) {
    const e = g.e,
      cx = e.cx(k),
      y0 = e.bot + 8,
      mv = s.st === 'run' || s.st === 'hold' || s.st === 'ebrk';
    FR(cx - e.sw / 2 + 1, y0, e.sw - 2, e.ft, '#000');
    T(dStr, cx, y0 + e.ft / 2, g.fd, mv ? A('w') : A('a', 0.85), 'center', 'middle');
  }

  /* ---------- the right wing: totals, then each car's door and brake ---------- */
  function totRows(g) {
    const [x, y, w, h] = g.tot,
      iy = y + g.BH + 6,
      ih = h - g.BH - 12,
      wide = w / ih > 3.2;
    if (wide) return [0, 1, 2].map(i => ({ r: [x + 12 + ((w - 24) / 3) * i, iy, (w - 24) / 3 - 10, ih], wide }));
    return [0, 1, 2].map(i => ({ r: [x + 12, iy + (ih / 3) * i, w - 24, ih / 3], wide }));
  }
  const TL = [
    ['DELIVERED', '搬送済'],
    ['IN MOTION', '運転中'],
    ['AT DEST.', '到着'],
  ];
  function totStatic(g) {
    g.tg = totRows(g).map(({ r, wide }, i) => {
      const [x, y, w, h] = r,
        f = Math.min(h * 0.3, w * 0.09, 22),
        lx = x + Math.max(MW(TL[i][0], FB(f, 900)) * 0.9, MW(TL[i][1], FM(f * 0.8))) + 14,
        vw = x + w - lx - 4,
        vh = wide ? h * 0.62 : h * 0.72;
      T(TL[i][0], x, y + h * 0.3, FB(f, 900), A('a'), 'left', 'middle', 0.9);
      TS(TL[i][1], x, y + h * 0.3 + f * 1.15, FM(f * 0.8), A('a', 0.75), 0.3, 'left', 'middle');
      if (i && !wide) FR(x, y, w, 1, A('a', 0.2));
      return {
        clr: [lx, y + 2, x + w - lx, h - 5],
        x: x + w - 4,
        cy: wide ? y + h * 0.62 : y + h * 0.5,
        vw,
        f:
          i === 1
            ? Math.min(vh * 0.8, vw / (2 * 0.66 + 0.2))
            : FB(
                fit(i ? '00/00' : '000.0t', z => FB(z, 900), vw, vh, 0.86),
                900
              ),
      };
    });
  }
  function totals(g, v, done) {
    g.tg.forEach((t, i) => {
      FR(...t.clr, '#000');
      if (t.vw < 20) return;
      if (i === 0) T(v.del.toFixed(1) + 't', t.x, t.cy, t.f, A(done ? 'g' : 'w'), 'right', 'middle', 0.86);
      else if (i === 1)
        seven(pad(v.mov), t.x, t.cy - t.f / 2, t.f, A(v.mov ? 'a' : 'w', v.mov ? 1 : 0.5), A('w', 0.06), 'right');
      else T(`${pad(v.at)}/${pad(n)}`, t.x, t.cy, t.f, A(v.at === n ? 'g' : 'w'), 'right', 'middle', 0.86);
    });
  }
  // the door / brake table: a row a car
  function dbGeo(g) {
    const [x, y, w, h] = g.dbk,
      hy = y + g.BH + 6,
      hh = clamp(h * 0.07, 22, 30),
      ry = hy + hh + 6,
      rh = Math.min(50, (y + h - 8 - ry) / n),
      iw = w - 24,
      c0 = x + 12;
    return {
      hy,
      hh,
      ry,
      rh,
      cols: [
        [c0, iw * 0.22],
        [c0 + iw * 0.22, iw * 0.39],
        [c0 + iw * 0.61, iw * 0.39],
      ],
    };
  }
  function dbStatic(g) {
    const q = (g.dq = dbGeo(g)),
      [x, , w] = g.dbk,
      f = FB(Math.min(q.hh * 0.56, 14), 900),
      jf = FM(Math.min(q.hh * 0.5, 13)),
      my = q.hy + q.hh / 2;
    T('CAR', q.cols[0][0] + 4, my, f, A('a', 0.8), 'left', 'middle');
    [
      ['DOOR', '扉'],
      ['BRAKE', '制動'],
    ].forEach(([en, jp], i) => {
      const [cx] = q.cols[i + 1];
      T(en, cx + 4, my, f, A('a', 0.8), 'left', 'middle');
      TS(jp, cx + 10 + MW(en, f), my, jf, A('a', 0.65), 0.3, 'left', 'middle');
    });
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1;
    L(x + 8, q.hy + q.hh + 2, x + w - 8, q.hy + q.hh + 2);
    const cf = fB('00', q.cols[0][1] * 0.6, q.rh * 0.56);
    for (let k = 0; k < n; k++) {
      const y = q.ry + k * q.rh;
      if (k % 2) FR(x + 6, y + 1, w - 12, q.rh - 2, A('a', 0.06));
      T(pad(k + 1), q.cols[0][0] + 6, y + q.rh / 2 + 1, cf, A('w'), 'left', 'middle');
    }
  }
  const WK = { OPEN: 'g', 'OPEN*': 'g', SHUT: 'a', CLOSE: 'a', SET: 'a', FREE: 'a', HOLD: 'b', 'E-BRK': 'r' };
  function dbRow(g, k, s) {
    const q = g.dq,
      y = q.ry + k * q.rh;
    [doorOf(s), brkOf(s)].forEach((wd, i) => {
      const [cx, cw] = q.cols[i + 1],
        bx = cx + 2,
        bw = cw - 8,
        by = y + 4,
        bh = q.rh - 8,
        k2 = WK[wd],
        blink = wd === 'CLOSE' || wd === 'OPEN*',
        solid = blink ? s.ph : wd === 'SHUT' || wd === 'FREE' || wd === 'HOLD' || wd === 'E-BRK',
        word = wd === 'OPEN*' ? 'OPEN' : wd,
        c = A(k2, wd === 'SET' ? 0.65 : 1);
      FR(bx - 1, by - 1, bw + 2, bh + 2, '#000');
      if (solid) FR(bx, by, bw, bh, c);
      else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, c, 1.5);
      T(word, bx + bw / 2, by + bh * 0.55, g.fw, solid ? '#000' : c, 'center', 'middle', 0.86);
    });
  }

  /* ---------- the left wing: the call queue ---------- */
  const QC = [
    ['No', 0.07],
    ['CAR', 0.09],
    ['ROUTE', 0.23],
    ['CARGO', 0.28],
    ['LOAD', 0.13],
    ['STATE', 0.2],
  ];
  function qGeo(g) {
    const [x, y, w, h] = g.queue,
      hy = y + g.BH + 4,
      hh = Math.min(24, h * 0.08),
      ry = hy + hh + 4,
      rh = Math.min(42, (y + h - 6 - ry) / Math.max(jobs.length, 7)),
      iw = w - 20;
    let cx = x + 10;
    const cols = QC.map(([nm, f]) => {
      const c = { nm, x: cx, w: iw * f };
      cx += iw * f;
      return c;
    });
    const fs = Math.min(rh * 0.52, 18, iw * 0.034);
    return {
      hy,
      hh,
      ry,
      rh,
      cols,
      fs,
      f: FB(fs, 800),
      fc: FC(fs * 1.08, 700),
      fsw: fB('ARRIVED', cols[5].w - 14, rh * 0.5, 900, 0.86),
    };
  }
  function queueStatic(g) {
    const q = (g.q = qGeo(g)),
      [x, , w] = g.queue,
      f = FB(Math.min(q.hh * 0.62, 14), 800);
    q.cols.forEach(c => T(c.nm, c.x + 4, q.hy + q.hh / 2, f, A('a', 0.8), 'left', 'middle'));
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1;
    L(x + 8, q.hy + q.hh + 1, x + w - 8, q.hy + q.hh + 1);
  }
  function qRow(g, j, i, s) {
    const q = g.q,
      [x, , w] = g.queue,
      y = q.ry + i * q.rh,
      [word, k] = jobAt(j, s),
      c = k === 'q' ? A('a', 0.55) : k === 'g' ? A('g') : k === 'r' ? A('r') : A('a'),
      cl = q.cols,
      cy = y + q.rh / 2;
    FR(x + 4, y, w - 8, q.rh, '#000');
    if (i % 2) FR(x + 6, y + 1, w - 12, q.rh - 2, A('a', 0.06));
    T(pad(j.no), cl[0].x + 4, cy, q.f, c, 'left', 'middle');
    T(pad(j.c.no), cl[1].x + 4, cy, q.f, k === 'q' ? c : A('w'), 'left', 'middle');
    T(`${LV[j.g.a][2]} → ${LV[j.g.b][2]}`, cl[2].x + 4, cy, q.fc, c, 'left', 'middle');
    T(j.g.cg, cl[3].x + 4, cy, q.fc, c, 'left', 'middle');
    T(j.g.ld.toFixed(1) + 't', cl[4].x + cl[4].w - 8, cy, q.f, c, 'right', 'middle');
    // the state word in its box: QUEUED outlined, DOOR and HOLD two-cel, the rest solid
    const bx = cl[5].x + 2,
      bw = cl[5].w - 6,
      by = y + 3,
      bh = q.rh - 6,
      kk = k === 'q' || k === 'f' ? 'a' : k,
      solid = k === 'q' ? false : k === 'f' || k === 'b' ? s.ph === 1 : true,
      bc = A(kk, k === 'q' ? 0.55 : 1);
    if (solid) FR(bx, by, bw, bh, bc);
    else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, bc, 1.5);
    T(word, bx + bw / 2, cy + 1, q.fsw, solid ? '#000' : bc, 'center', 'middle', 0.86);
  }

  /* ---------- the left wing's foot: the dispatch timeline ----------
     A lane a car on a time axis in group time: each job a bar from its call to its landing (outlined while queued,
     filling amber as it runs, green once there), the brake a red mark, "now" a white line that stands still (red)
     while the brake holds. */
  function tlGeo(g) {
    const [x, y, w, h] = g.tl,
      lx = x + 12,
      px0 = lx + 30,
      px1 = x + w - 16,
      py0 = y + g.BH + 12,
      py1 = y + h - 26,
      T1 = Math.ceil(tAllM + 0.3);
    return {
      lx,
      px0,
      px1,
      py0,
      py1,
      lh: (py1 - py0) / n,
      T1,
      xt: t => px0 + (px1 - px0) * clamp(t / T1, 0, 1),
    };
  }
  function tlStatic(g) {
    bar(g.tl, 'DISPATCH TIMELINE', '運行計画', g.BH);
    const q = (g.tq = tlGeo(g)),
      f = FB(Math.min(13, q.lh * 0.72), 900),
      tf = FT(10);
    for (let k = 0; k < n; k++) T(pad(k + 1), q.lx, q.py0 + (k + 0.5) * q.lh, f, A('a', 0.8), 'left', 'middle');
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1;
    X.beginPath();
    X.moveTo(q.px0, q.py1 + 3);
    X.lineTo(q.px1, q.py1 + 3);
    for (let s = 0; s <= q.T1; s++) {
      const x = q.xt(s);
      X.moveTo(x, q.py1 + 3);
      X.lineTo(x, q.py1 + (s % 2 ? 7 : 10));
    }
    X.stroke();
    for (let s = 0; s <= q.T1; s += 2) T(String(s), q.xt(s), q.py1 + 17, tf, A('a', 0.7), 'center', 'middle');
    T('T+s', q.px0 - 6, q.py1 + 17, tf, A('a', 0.6), 'right', 'middle');
  }
  function timeline(g, mq, hold) {
    const q = g.tq,
      bh = Math.max(3, q.lh * 0.56);
    FR(q.px0 - 4, q.py0 - 4, q.px1 - q.px0 + 9, q.py1 - q.py0 + 6, '#000');
    X.fillStyle = A('a', 0.14);
    X.beginPath();
    for (let k = 0; k < n; k++) X.rect(q.px0, q.py0 + (k + 0.5) * q.lh - 0.5, q.px1 - q.px0, 1);
    X.fill();
    for (const c of cars)
      for (const j of c.legs) {
        const x0 = q.xt(j.tC),
          x1 = Math.max(x0 + 3, q.xt(j.tDone)),
          y = q.py0 + c.k * q.lh + (q.lh - bh) / 2;
        if (mq >= j.tDone) FR(x0, y, x1 - x0, bh, A('g'));
        else if (mq >= j.tC) {
          FR(x0, y, Math.max(1, q.xt(mq) - x0), bh, A(hold ? (c === bc ? 'r' : 'b') : 'a'));
          SR(x0 + 0.5, y + 0.5, x1 - x0 - 1, bh - 1, A('a'), 1);
        } else SR(x0 + 0.5, y + 0.5, x1 - x0 - 1, bh - 1, A('a', 0.5), 1);
      }
    if (bc && mq >= tB) FR(q.xt(tB) - 1.5, q.py0 + bc.k * q.lh, 3, q.lh, A('r'));
    const nx = q.xt(mq);
    FR(nx - 1, q.py0 - 4, 2, q.py1 - q.py0 + 7, hold ? A('r') : A('w'));
  }

  /* ---------- the status ribbon across the top ----------
     Landscape: the STATUS block, the words over their chevrons, the clock block at the right end. A phone held
     upright: the words across the top row, the chevrons and the clock block under them. */
  function ribGeo(g) {
    const [x, y, w, h] = g.rib,
      lw = Math.min(w * 0.13, 170),
      px = x + 8 + lw + 26;
    if (!g.port) {
      const cbw = Math.min(w * 0.2, 330),
        pw = x + w - 8 - cbw - 22 - px;
      return {
        lw,
        msg: [px, y + h * 0.4, pw, h * 0.42],
        big: [px, y + h * 0.54, pw, h * 0.56],
        chev: [px, y + h * 0.64, pw, h * 0.2],
        cb: [x + w - 8 - cbw, y + 8, cbw, h - 16],
      };
    }
    const cbw = Math.min(w * 0.42, 360),
      pw = x + w - 14 - px;
    return {
      lw,
      msg: [px, y + h * 0.28, pw, h * 0.34],
      big: [px, y + h * 0.28, pw, h * 0.38],
      chev: [px, y + h * 0.62, x + w - 8 - cbw - 16 - px, h * 0.24],
      cb: [x + w - 8 - cbw, y + h * 0.53, cbw, h * 0.47 - 8],
    };
  }
  function bandState(lt, af, anyGo) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (held(lt)) return { mode: 'brake', inv: flip(lt - tB, 5), k: 'r' };
    if (brake && lt >= tR && lt < tR + 0.9) return { mode: 'resume', inv: false, k: 'b', ch: Math.floor(af / 2) };
    return { mode: anyGo ? 'run' : 'stby', inv: false, k: 'a', ch: Math.floor(af / 2) };
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  // the ribbon: frame, the STATUS block, the words (the clock block and chevrons are drawn after it, on their own)
  function ribbon(g, b) {
    const [x, y, w, h] = g.rib,
      q = g.rq,
      k = b.k,
      c = b.inv ? '#000' : A(k);
    FR(x - 2, y - 2, w + 4, h + 4, b.inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    // the ribbon's tail: hazard stripes at its left end, then the STATUS block
    stripes(x + 8, y + 8, 14, h - 16, c, 5, 0);
    FR(x + 26, y + 8, q.lw - 18, h - 16, b.inv ? '#000' : A(k));
    const lc = b.inv ? A(k) : '#000',
      lx = x + 26 + (q.lw - 18) / 2;
    T('STATUS', lx, y + h * 0.36, fB('STATUS', (q.lw - 18) * 0.8, h * 0.24), lc, 'center', 'middle');
    TS('運転状況', lx, y + h * 0.68, fM('運転状況', (q.lw - 18) * 0.8, h * 0.24), lc, 0.6, 'center', 'middle');
    if (b.mode === 'fin' || b.mode === 'brake') {
      const [px, my, pw, mh] = q.big,
        [m, mj] =
          b.mode === 'fin'
            ? ['ALL CARS AT DESTINATION', '搬送完了']
            : [`EMERGENCY BRAKE // CAR ${pad(bc.no)} // ALL CARS HOLD`, '非常制動'],
        jf = fM(mj, pw * 0.22, mh * 0.9),
        jw = MW(mj, jf),
        fs = fitK(m, s => FB(s, 900), pw - jw - 30, mh, 0.84, 'B');
      T(m, px, my, FB(fs, 900), c, 'left', 'middle', 0.84);
      TS(mj, px + pw, my, jf, c, 1.2, 'right', 'middle');
      // a phone's ribbon: hazard stripes under the words while the brake holds
      if (g.port && b.mode === 'brake') stripes(...q.chev, c, 8, 0);
      return;
    }
    const [px, my, pw, mh] = q.msg,
      [m, mj] =
        b.mode === 'resume'
          ? ['BRAKE RELEASED // RESUMING', '運転再開']
          : b.mode === 'run'
            ? ['TRANSPORT IN PROGRESS', '搬送中']
            : ['DISPATCH STANDBY', '発車待機'],
      jf = fM(mj, pw * 0.22, mh * 0.9),
      fs = fitK(m, s => FB(s, 900), pw - MW(mj, jf) - 30, mh, 0.86, 'B');
    T(m, px, my, FB(fs, 900), A(k), 'left', 'middle', 0.86);
    TS(mj, px + pw, my, jf, A(k), 1, 'right', 'middle');
  }
  function ribChev(g, b) {
    const [x, y, w, h] = g.rq.chev;
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    chevrons(x, y, w, h, A(b.k, 0.85), b.ch * 6, 1);
  }
  // the ribbon's right end: the state tag with its lamp at the left, the group clock at the right
  function clockBox(g, sec, lamp, mode) {
    const [x, y, w, h] = g.rq.cb,
      tg = mode === 'fin' ? '搬送完了' : mode === 'brake' ? '非常停止' : '運転中',
      k = mode === 'fin' ? 'g' : mode === 'brake' ? 'r' : 'a',
      clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
      tw = w * 0.34,
      ls = h * 0.22;
    FR(x, y, w, h, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A(k), 2);
    if (mode === 'fin') FR(x + 5, y + 5, tw, h - 10, A('g'));
    else if (lamp) FR(x + 10, y + h * 0.2, ls, ls, A(k));
    TS(
      tg,
      x + 5 + tw / 2 + (mode === 'fin' ? 0 : ls * 0.4),
      y + h * 0.58,
      fM(tg, tw * 0.78 - (mode === 'fin' ? 0 : ls * 0.8), h * 0.42),
      mode === 'fin' ? '#000' : A(k),
      0.5,
      'center',
      'middle'
    );
    const cx = x + tw + 14,
      cw = x + w - 10 - cx,
      dh = Math.min(h * 0.62, (cw - 30) / 4.72);
    T('T+', cx, y + h / 2 + dh * 0.18, FB(dh * 0.5, 900), A('a'), 'left', 'middle');
    seven(clk, x + w - 10, y + (h - dh) / 2, dh, A('w'), 'rgba(0,0,0,0)', 'right');
  }

  /* ---------- live: the cars, their cables and destination brackets ---------- */
  const CK = { park: 'a', close: 'a', run: 'a', hold: 'b', ebrk: 'r', white: 'w', open: 'g', dwell: 'g', done: 'g' };
  function carsLive(g, S, lt) {
    const e = g.e,
      ch = e.ch,
      cw = e.cw,
      blink = flip(lt, 6);
    X.save();
    X.beginPath();
    X.rect(e.sx0, e.top - 6, e.sx1 - e.sx0, e.bot - e.top + 12);
    X.clip();
    cars.forEach((c, k) => {
      const s = S[k],
        cx = e.cx(k),
        y = e.yOf(s.f),
        ck = CK[s.st],
        col = A(ck);
      // the destination: a bracket at the landing and a dashed run line, while the car is on its way
      if (s.st === 'close' || s.st === 'run' || s.st === 'hold' || s.st === 'ebrk') {
        const ty = e.yOf(fy[s.g.b]),
          x0 = cx - e.iw / 2,
          x1 = cx + e.iw / 2,
          a = Math.min(ch * 0.4, e.iw * 0.22);
        X.strokeStyle = A('b', 0.6);
        X.lineWidth = 1.5;
        X.setLineDash([4, 4]);
        L(cx, y + (ty > y ? ch / 2 : -ch / 2), cx, ty);
        X.setLineDash([]);
        X.fillStyle = A('b');
        X.strokeStyle = A('b');
        X.lineWidth = 1.5;
        X.beginPath();
        X.moveTo(x0 + 1, ty - a);
        X.lineTo(x0 + 1 + a, ty);
        X.lineTo(x0 + 1, ty + a);
        X.closePath();
        X.moveTo(x1 - 1, ty - a);
        X.lineTo(x1 - 1 - a, ty);
        X.lineTo(x1 - 1, ty + a);
        X.closePath();
        if (blink) X.fill();
        else X.stroke();
      }
      // the hoist cable from the sheave
      X.strokeStyle = A('w', 0.55);
      X.lineWidth = 1.5;
      L(cx, e.top - 2, cx, y - ch / 2);
      // the car
      const x = cx - cw / 2,
        solid = s.st !== 'park' && !(s.st === 'close' && !s.ph);
      FR(x, y - ch / 2, cw, ch, solid ? col : '#000');
      if (!solid) SR(x + 1, y - ch / 2 + 1, cw - 2, ch - 2, col, 2);
      else FR(x + 2, y - ch / 2 + 2, cw - 4, Math.max(1.5, ch * 0.08), '#000'); // the car-top rail
      if (s.st !== 'white') T(pad(c.no), cx, y + ch * 0.06, g.fc, solid ? '#000' : col, 'center', 'middle', 0.86);
    });
    X.restore();
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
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

      const c = X.canvas,
        af = Math.floor(lt * 24),
        S = cars.map(q => carAt(q, lt)),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port)),
              e = g.e;
            drawStatic(g, dw, dh);
            const bw = Math.min(...g.dq.cols.slice(1).map(cc => cc[1])) - 8;
            g.fw = FB(
              Math.min(
                g.dq.rh * 0.42,
                fit('E-BRK', z => FB(z, 900), bw * 0.8, 99, 0.86),
                fit('CLOSE', z => FB(z, 900), bw * 0.8, 99, 0.86)
              ),
              900
            );
            g.fd = FT(
              Math.min(
                e.ft * 0.56,
                fit('-0000m', z => FT(z), e.sw - 4, 99)
              )
            );
            g.fc = FB(
              Math.min(
                e.ch * 0.6,
                fit('00', z => FB(z, 900), e.cw * 0.8, 99, 0.86)
              ),
              900
            );
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            done = lt >= tAll;
          S.forEach((s, k) => {
            dirty('h' + k, `${s.st}|${s.dir}`, () => shaftHead(g, k, s));
            const d = Math.round(depthAt(s.f)),
              dStr = d ? `-${String(d).padStart(4, '0')}m` : '±0000m',
              mv = s.st === 'run' || s.st === 'hold' || s.st === 'ebrk',
              blink = s.st === 'close' || s.st === 'open';
            dirty('d' + k, `${mv}|${dStr}`, () => shaftDepth(g, k, s, dStr));
            dirty('b' + k, `${s.st}|${blink ? s.ph : 0}`, () => dbRow(g, k, s));
          });
          jobs.forEach((j, i) => {
            const s = S[j.c.k],
              [w, kk] = jobAt(j, s);
            dirty('q' + i, `${w}|${kk === 'f' || kk === 'b' ? s.ph : 0}`, () => qRow(g, j, i, s));
          });
          const v = {
            del: jobs.reduce((a, j) => a + (jobAt(j, S[j.c.k])[1] === 'g' ? j.g.ld : 0), 0),
            mov: S.filter(s => s.st === 'run').length,
            at: S.filter((s, k) => s.li === cars[k].legs.length - 1 && (s.st === 'open' || s.st === 'done')).length,
          };
          dirty('tot', `${v.del.toFixed(1)}|${v.mov}|${v.at}|${done}`, () => totals(g, v, done));
          if (g.tl) {
            const mq = mt(quant(lt, 12)),
              hold = held(lt);
            dirty('tl', `${mq.toFixed(3)}|${hold}`, () => timeline(g, mq, hold));
          }
          const b = bandState(
            lt,
            af,
            S.some(s => s.st !== 'park')
          );
          dirty('rib', `${b.mode}|${b.inv}`, () => {
            ribbon(g, b);
            board.ck.clk = board.ck.chev = '';
          });
          if (b.mode === 'run' || b.mode === 'resume') dirty('chev', `${b.mode}|${b.ch}`, () => ribChev(g, b));
          const sec = clk0 + Math.floor(af / 24),
            lamp = flip(lt, 3);
          dirty('clk', `${sec}|${lamp}|${b.mode}`, () => clockBox(g, sec, lamp, b.mode));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      carsLive(board.g, S, lt);
      X.restore();
    },
  });
});
