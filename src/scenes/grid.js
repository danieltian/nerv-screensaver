import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, fw, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS));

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
// sector kinds; the last three are never shed
const KIND = [
  ['RESIDENTIAL', '住宅'],
  ['COMMERCIAL', '商業'],
  ['INDUSTRIAL', '工業'],
  ['TRANSIT', '交通'],
  ['PUMPING', '排水'],
  ['WATER', '上水'],
  ['LIGHTING', '街灯'],
  ['HOSPITAL', '病院'],
  ['SHELTERS', '避難所'],
  ['DEFENSE', '防衛'],
];
const CRIT = new Set(['HOSPITAL', 'SHELTERS', 'DEFENSE']);

/* Power grid (電力系統). Not in the reference videos: an original screen in the monitors' vocabulary, the dispatch
   board of the city's distribution substation, laid out split: two displays of equal weight side by side, the
   single-line diagram and the sector loads, with the frequency meter as a narrow column between them, and the name
   and status in a corner plate (a flat colour field with the giant 電力系統, the clock and a status stamp). In
   portrait the plate, diagram, meter strip and loads stack. The diagram: three incoming supplies (two external lines
   and the underground plant) and a standby emergency generator, each through its breaker (a numbered square) and
   transformer (two rings) onto the 66 kV bus, split by a bus-tie breaker; 6–8 feeders down to the districts
   (SECTOR nn), each through its breaker and transformer; energised lines carry chevrons stepping down them on twos.
   The meter: seven-segment Hz over a tall scale (its under-frequency zone red) and the shedding-stage and sync
   lamps. The loads: each sector's bar against its rating mark, the TOTAL against the available capacity.
   The arc: steady load; a surge (loads climb in steps, the frequency sags); an external line trips (its breaker one
   white cel, then open red) and the bus tie opens; under-frequency load shedding drops three sectors one after
   another (breaker open, sector dark, 停電), the frequency recovering a step each time; the emergency generator
   starts, synchronises (two-cel) and closes in, the tie closes, and the shed sectors are restored one by one. The
   stamp flashes inverted at each change and ends on GRID STABLE / 系統安定 or, in about 40 % of showings
   (?v=blackout|stable pins it), when the last feeder will not reclose (FAIL, then LOCKOUT), on a full-screen 停電
   for a moment and then BLACKOUT SECTOR nn in the stamp.
   Cost: one board layer holds the frames, the plate, the bus and the labels (drawn once a size) and every column,
   readout and bar, each drawn into it again only when what it shows changes; a frame is a copy of the board with
   the flow chevrons drawn over it. */
EV('grid', { tv: 1.3, eoe: 1.1, rb: 1.1 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    blackout = pin === 'blackout' || (pin !== 'stable' && chance(0.4)),
    nF = pick([6, 7, 7, 8, 8]),
    sub = ri(2, 9),
    clk0 = ri(3, 40) * 60 + ri(0, 59);
  // the sectors: at least four sheddable, two or three critical
  const kinds = shuffle([
    ...shuffle(KIND.slice(0, 7)).slice(0, nF - ri(2, 3)),
    ...shuffle(KIND.slice(7)).slice(0, 3),
  ]).slice(0, nF);
  const secs = kinds.map((k, i) => ({
    i,
    no: i + 1,
    kind: k,
    crit: CRIT.has(k[0]),
    L0: ri(60, 170),
    sg: rr(0.16, 0.36),
  }));
  const LB = secs.reduce((a, s) => a + s.L0, 0);
  // the supplies: two external lines, the underground plant, the standby generator
  const src = [
    { nm: 'EXT LINE 1', jp: '外部系統１', gen: false, cap: Math.round(LB * 0.44) },
    { nm: 'EXT LINE 2', jp: '外部系統２', gen: false, cap: Math.round(LB * 0.4) },
    { nm: 'GEOFRONT PLANT', jp: '地下発電所', gen: true, cap: Math.round(LB * 0.34) },
    { nm: 'EMERG. GEN', jp: '非常用発電機', gen: true, cap: Math.round(LB * 0.42), stby: true },
  ];
  src.forEach((s, i) => (s.no = i + 1));
  const ts = pick([0, 1]); // the line that trips

  // ---- timing ----
  const tS = snap(rr(1.6, 2.0)), // the surge
    tT = snap(tS + rr(1.2, 1.5)), // the line trips
    tTie = tT + 6 * AF,
    shedable = shuffle(secs.filter(s => !s.crit)),
    nShed = Math.min(3, shedable.length),
    shed = shedable.slice(0, nShed).sort((p, q) => p.i - q.i);
  let t = tT + snap(rr(0.45, 0.6));
  shuffle(shed).forEach((s, k) => {
    s.tShed = t;
    s.stage = k + 1;
    t += snap(rr(0.5, 0.62));
  });
  const tE = snap(t + 0.2), // the generator starts
    tSy = tE + snap(rr(0.7, 0.85)), // synchronising
    tGc = tSy + 14 * AF, // its breaker closes
    tTc = tGc + 8 * AF; // and the tie
  let tr = tTc + snap(rr(0.35, 0.5));
  const rest = shed.slice().sort((p, q) => p.tShed - q.tShed);
  rest.forEach(s => {
    s.tRest = tr;
    tr += snap(rr(0.5, 0.62));
  });
  const lock = blackout ? rest[rest.length - 1] : null;
  if (lock) lock.lock = true;
  const tAll = tr + snap(lock ? 0.6 : 0.3),
    byShed = shed.slice().sort((p, q) => p.tShed - q.tShed);

  // ---- states at time lt ----
  function feederAt(s, lt) {
    if (!s.tShed || lt < s.tShed) return 'closed';
    if (lt < s.tShed + AF) return 'white';
    if (lt < s.tRest) return 'open';
    if (s.lock) return lt < s.tRest + 0.75 ? 'fail' : 'lock';
    return lt < s.tRest + AF ? 'white' : 'closed';
  }
  function srcAt(i, lt) {
    if (i === ts) return lt < tT ? 'closed' : lt < tT + AF ? 'white' : 'trip';
    if (src[i].stby)
      return lt < tE ? 'open' : lt < tSy ? 'start' : lt < tGc ? 'sync' : lt < tGc + AF ? 'white' : 'closed';
    return 'closed';
  }
  const tieAt = lt =>
    lt < tTie ? 'closed' : lt < tTie + AF ? 'white' : lt < tTc ? 'open' : lt < tTc + AF ? 'white' : 'closed';
  const live = st => st === 'closed' || st === 'white';
  function loadAt(s, lt) {
    const q = quant(lt, 12),
      f = feederAt(s, lt);
    if (!live(f)) return 0;
    const up = clamp((q - tS) / (tT - tS + 0.5), 0, 1),
      down = clamp((q - tE) / 2.4, 0, 1),
      k = 1 + s.sg * up * (1 - down * 0.8) + 0.03 * (hash(Math.floor(q * 4) * 3.1 + s.i * 7.7) - 0.5);
    return Math.round(s.L0 * k);
  }
  const capAt = lt => src.reduce((a, s, i) => a + (live(srcAt(i, lt)) ? s.cap : 0), 0);
  // the frequency: keyframes, quantised to twos, with a hundredth of jitter
  const FK = [
    [0, 50.0],
    [tS, 49.99],
    [tT, 49.52],
    [tT + 0.4, 49.04],
  ];
  let fc = 49.02;
  byShed.forEach((s, k) => {
    FK.push([s.tShed, fc], [s.tShed + 0.3, fc + 0.26]);
    fc += 0.2;
    const nx = byShed[k + 1] ? byShed[k + 1].tShed : tE;
    FK.push([nx - AF, fc]);
  });
  FK.push([tE + 0.4, Math.max(fc, 49.7)], [tGc, 49.82], [tGc + 0.4, 49.95]);
  rest.forEach(s => {
    if (s.lock) FK.push([s.tRest, 49.96], [s.tRest + 0.3, 49.97]);
    else FK.push([s.tRest, 49.96], [s.tRest + 0.15, 49.86], [s.tRest + 0.5, 49.96]);
  });
  FK.push([tAll, 50.0], [tAll + 60, 50.0]);
  FK.sort((p, q) => p[0] - q[0]);
  function freqAt(lt) {
    const q = quant(lt, 12);
    let i = 0;
    while (i < FK.length - 2 && q >= FK[i + 1][0]) i++;
    const [t0, f0] = FK[i],
      [t1, f1] = FK[i + 1],
      f = f0 + (f1 - f0) * clamp((q - t0) / Math.max(1e-6, t1 - t0), 0, 1),
      j = Math.round((hash(Math.floor(q * 6) * 3.7) - 0.5) * 2) * 0.01;
    return Math.round((f + j) * 100) / 100;
  }

  // ---- layout, in design units: two displays of equal weight, the meter between, the corner plate ----
  const nA = Math.ceil(nF / 2),
    nB = nF - nA;
  function geo(dw, dh, port) {
    const M = 22,
      G = 16,
      BH = 30,
      bw = dw - 2 * M;
    let dia, met, lod, plate;
    if (!port) {
      const w = bw - 2 * G,
        wl = w * 0.43,
        wm = w * 0.14,
        rx = M + wl + wm + 2 * G,
        ph = Math.round(dh * 0.25);
      dia = [M, M, wl, dh - 2 * M];
      met = [M + wl + G, M, wm, dh - 2 * M];
      plate = [rx, M, dw - M - rx, ph];
      lod = [rx, M + ph + G, dw - M - rx, dh - 2 * M - ph - G];
    } else {
      const ph = clamp(dh * 0.14, 170, 250),
        h = dh - 2 * M - ph - 3 * G,
        mh = clamp(h * 0.17, 170, 240),
        dg = (h - mh) * 0.58;
      plate = [M, M, bw, ph];
      dia = [M, M + ph + G, bw, dg];
      met = [M, M + ph + dg + 2 * G, bw, mh];
      lod = [M, M + ph + dg + mh + 3 * G, bw, h - mh - dg];
    }
    const g = { M, G, BH, dia, met, lod, plate, port, vert: !port };
    // the diagram's rows, top to bottom
    const [x, y, w, h] = dia,
      ax = x + 12,
      aw = w - 24,
      ay = y + BH + 10,
      ah = h - BH - 18,
      cs = aw / 4,
      bs0 = clamp(Math.min((aw / nF) * 0.34, ah * 0.05), 12, 30),
      hw = aw / 2 - bs0 * 1.1, // each bus section's half, the tie between
      cf = hw / nA,
      bs = clamp(Math.min(cf * 0.34, ah * 0.05), 11, 30);
    g.d = {
      ax,
      aw,
      ay,
      ah,
      bs,
      cs,
      cf,
      sx: i => ax + cs * (i + 0.5),
      // feeders on bus A to the left of the tie, on bus B to the right
      fx: i => (i < nA ? ax + (hw * (i + 0.5)) / nA : ax + aw - hw + (hw * (i - nA + 0.5)) / nB),
      yLab: ay + ah * 0.03,
      ySym: ay + ah * 0.11,
      yBrk: ay + ah * 0.2,
      yTrf: ay + ah * 0.285,
      yBus: ay + ah * 0.37,
      yFb: ay + ah * 0.46,
      yFt: ay + ah * 0.575,
      yBox: ay + ah * 0.68,
      yEnd: ay + ah,
    };
    return g;
  }
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.36, BH * 0.72),
      jw = MW(jp, jf);
    TI(en, r[0] + 8, r[1] + BH * 0.55, fB(en, r[2] - jw - 26, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TI(jp, r[0] + r[2] - 8, r[1] + BH * 0.56, jf, '#000', 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    plateStatic(g);
    bar(g.dia, 'SINGLE-LINE DIAGRAM // 66kV BUS', '単線結線図', g.BH);
    diaStatic(g);
    bar(g.met, g.vert ? 'FREQ.' : 'SYSTEM FREQUENCY', '周波数', g.BH);
    metStatic(g);
    bar(g.lod, 'SECTOR LOAD // RATING', '区域負荷', g.BH);
    lodStatic(g);
  }
  // the corner plate: a flat colour field with the name in giant type and the clock; the status stamp in it
  function plateStatic(g) {
    const [x, y, w, h] = g.plate,
      j = '電力系統',
      e = 'POWER GRID',
      sl = `MUNICIPAL DISTRIBUTION // SUBSTATION ${pad(sub)} // 66kV`,
      th = h * 0.5; // the name's row; the stamp below
    FR(x, y, w, h, A('a'));
    SR(x + 4, y + 4, w - 8, h - 8, '#000', 2);
    const jf = fM(j, w * 0.44, th * 0.8),
      jw = MW(j, jf);
    TI(j, x + 16, y + 10 + th * 0.48, jf, '#000', 'left', 'middle');
    const ex = x + 16 + jw + 18,
      ew = x + w - 14 - ex,
      ef = fB(e, ew, th * 0.42, 900, 0.82);
    TI(e, ex, y + 10 + th * 0.6, ef, '#000', 'left', 'middle', 0.82);
    TI(sl, ex, y + 10 + th * 0.97, fB(sl, ew, th * 0.13, 900, 0.9), '#000', 'left', 'bottom', 0.9);
    g.clk = [x + w - 14, y + 12, Math.min(th * 0.2, ew / 7)];
    g.stamp = [x + 12, y + 10 + th + 8, w - 24, h - th - 30];
  }
  function clock(g, sec) {
    const [rx, y, dh] = g.clk,
      clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    FR(rx - dh * 6.4, y - 3, dh * 6.4 + 4, dh + 6, A('a'));
    const tw = seven(clk, rx, y, dh, '#000', 'rgba(0,0,0,.12)', 'right');
    T('T+', rx - tw - dh * 0.25, y + dh * 0.55, FB(dh * 0.55, 900), '#000', 'right', 'middle');
  }

  /* ---------- the single-line diagram ---------- */
  function diaStatic(g) {
    const d = g.d,
      bx0 = d.ax + 2,
      bx1 = d.ax + d.aw - 2,
      mid = d.ax + d.aw / 2,
      bt = Math.max(5, d.bs * 0.32);
    FR(bx0, d.yBus - bt / 2, mid - d.bs * 0.9 - bx0, bt, A('a'));
    FR(mid + d.bs * 0.9, d.yBus - bt / 2, bx1 - mid - d.bs * 0.9, bt, A('a'));
    busLabels(g);
  }
  function busLabels(g) {
    const d = g.d,
      bt = Math.max(5, d.bs * 0.32),
      lf = FB(clamp(d.bs * 0.5, 8, 13), 900);
    TI('66kV BUS A', d.ax + 4, d.yBus + bt / 2 + 3, lf, A('a'), 'left', 'top', 0.9);
    TI('BUS B', d.ax + d.aw - 4, d.yBus + bt / 2 + 3, lf, A('a'), 'right', 'top', 0.9);
  }
  // a breaker: solid when closed, outlined when open, the open ones crossed; white for one cel when it operates
  function breaker(x, y, bs, st, ph, lab) {
    FR(x - bs / 2 - 3, y - bs / 2 - 3, bs + 6, bs + 6, '#000');
    const k = { closed: 'a', open: 'a', trip: 'r', lock: 'r', fail: 'r', sync: 'b', start: 'a', white: 'w' }[st],
      solid = st === 'closed' || st === 'white' || st === 'lock' || ((st === 'sync' || st === 'fail') && ph),
      c = A(k, st === 'open' || st === 'start' ? 0.8 : 1);
    if (solid) FR(x - bs / 2, y - bs / 2, bs, bs, c);
    else SR(x - bs / 2 + 1, y - bs / 2 + 1, bs - 2, bs - 2, c, 2.5);
    if (st === 'open' || st === 'trip' || st === 'lock' || st === 'start') {
      X.strokeStyle = st === 'lock' ? '#000' : c;
      X.lineWidth = 2.5;
      L(x - bs * 0.3, y + bs * 0.3, x + bs * 0.3, y - bs * 0.3);
      if (st === 'lock') L(x - bs * 0.3, y - bs * 0.3, x + bs * 0.3, y + bs * 0.3);
    }
    if (lab) T(lab, x - bs / 2 - 5, y, FB(clamp(bs * 0.42, 7, 12), 900), A('a', 0.8), 'right', 'middle', 0.9);
  }
  // a transformer: two rings
  function xfmr(x, y, r, c) {
    X.strokeStyle = c;
    X.lineWidth = 2;
    X.beginPath();
    X.arc(x, y - r * 0.55, r, 0, TAU);
    X.moveTo(x + r, y + r * 0.55);
    X.arc(x, y + r * 0.55, r, 0, TAU);
    X.stroke();
  }
  // a run of line: solid when energised, dashed and dim when dead
  function run(x, y0, y1, on) {
    X.strokeStyle = on ? A('a') : A('a', 0.3);
    X.lineWidth = on ? 3 : 2;
    if (!on) X.setLineDash([5, 5]);
    L(x, y0, x, y1);
    X.setLineDash([]);
  }
  // one supply's column, from its name down to the bus
  function srcCol(g, i, st, ph) {
    const d = g.d,
      x = d.sx(i),
      s = src[i],
      on = live(st),
      r = d.bs * 0.62,
      top = d.yLab - d.bs * 0.6,
      bot = d.yBus - Math.max(5, d.bs * 0.32) / 2 - 1;
    FR(x - d.cs * 0.47, top, d.cs * 0.94, bot - top, '#000');
    const nf = fB(s.nm, d.cs * 0.9, clamp(d.bs * 0.55, 8, 15)),
      jf = fM(s.jp, d.cs * 0.9, clamp(d.bs * 0.45, 7, 13));
    TI(s.nm, x, d.yLab, nf, A(s.stby ? 'b' : 'a'), 'center', 'middle', 0.9);
    TI(s.jp, x, d.yLab + clamp(d.bs * 0.55, 8, 15) * 1.1, jf, A('a', 0.75), 'center', 'middle');
    run(x, d.ySym + r, d.yBus, on);
    if (!on && (st === 'sync' || st === 'start')) run(x, d.ySym + r, d.yBrk - d.bs / 2, true);
    // the symbol: a generator's ring with a wave, a line's incoming arrow
    const c = A(st === 'trip' ? 'r' : s.stby && st === 'open' ? 'b' : 'a', st === 'open' ? 0.8 : 1);
    X.strokeStyle = c;
    X.fillStyle = c;
    X.lineWidth = 2.5;
    if (s.gen) {
      X.beginPath();
      X.arc(x, d.ySym, r, 0, TAU);
      X.stroke();
      X.beginPath();
      for (let k = 0; k <= 16; k++) {
        const u = k / 16,
          px = x - r * 0.6 + u * r * 1.2,
          py = d.ySym - Math.sin(u * TAU + (st === 'start' && ph ? Math.PI : 0)) * r * 0.32;
        k ? X.lineTo(px, py) : X.moveTo(px, py);
      }
      X.stroke();
    } else {
      X.beginPath();
      X.moveTo(x - r * 0.8, d.ySym - r * 0.6);
      X.lineTo(x + r * 0.8, d.ySym - r * 0.6);
      X.lineTo(x, d.ySym + r * 0.6);
      X.closePath();
      if (st === 'trip') X.stroke();
      else X.fill();
    }
    breaker(x, d.yBrk, d.bs, st, ph, `52-${s.no}`);
    xfmr(x, d.yTrf, d.bs * 0.42, A('a', on ? 1 : 0.4));
    // the state word beside the symbol
    const wd = { trip: 'TRIP', open: 'STBY', start: 'START', sync: 'SYNC' }[st];
    if (wd) {
      const f = FB(clamp(d.bs * 0.48, 7, 13), 900),
        k = st === 'trip' ? 'r' : 'b',
        tx = x + r + 4,
        tw = Math.min(MW(wd, f) + 8, x + d.cs * 0.47 - tx),
        th = clamp(d.bs * 0.6, 10, 17),
        solid = st === 'trip' || ph;
      if (solid) FR(tx, d.ySym - th / 2, tw, th, A(k));
      else SR(tx + 0.75, d.ySym - th / 2 + 0.75, tw - 1.5, th - 1.5, A(k), 1.5);
      T(wd, tx + 4, d.ySym + 1, f, solid ? '#000' : A(k), 'left', 'middle', 0.86);
    }
  }
  function tieCol(g, st) {
    const d = g.d,
      mid = d.ax + d.aw / 2,
      bt = Math.max(5, d.bs * 0.32),
      lf = FB(clamp(d.bs * 0.45, 7, 12), 900);
    FR(mid - d.bs * 0.9, d.yBus - d.bs / 2 - 3, d.bs * 1.8, d.bs + 22, '#000');
    if (live(st)) FR(mid - d.bs * 0.9, d.yBus - bt / 2, d.bs * 1.8, bt, A('a'));
    else {
      X.strokeStyle = A('a', 0.4);
      X.lineWidth = 2;
      X.setLineDash([4, 4]);
      L(mid - d.bs * 0.9, d.yBus, mid + d.bs * 0.9, d.yBus);
      X.setLineDash([]);
    }
    breaker(mid, d.yBus, d.bs * 0.85, st === 'open' ? 'trip' : st, 1, '');
    TI('52T', mid, d.yBus + d.bs * 0.5 + 3, lf, A('a', 0.85), 'center', 'top', 0.9);
  }
  // a feeder's column: from below the bus to the bottom of its sector box
  function fdrCol(g, s, st, ph) {
    const d = g.d,
      x = d.fx(s.i),
      w = d.cf - 2,
      on = live(st),
      bt = Math.max(5, d.bs * 0.32);
    FR(x - w / 2, d.yBus + bt / 2 + 1, w, d.yEnd - d.yBus - bt / 2, '#000');
    if (s.i === 0 || s.i === nF - 1) busLabels(g);
    run(x, d.yBus, d.yBox, on);
    breaker(x, d.yFb, d.bs, st, ph, `F${s.no}`);
    xfmr(x, d.yFt, d.bs * 0.42, A('a', on ? 1 : 0.4));
    // the sector: lit, or dark with 停電
    const bw = Math.min(d.cf - 8, 170),
      bh = d.yEnd - d.yBox,
      bx = x - bw / 2,
      k = s.crit ? 'g' : 'a',
      nf = fB('00', bw * 0.8, bh * 0.28, 900, 0.86),
      sf = fB('SECTOR', bw * 0.8, bh * 0.08),
      kf = fB(s.kind[0], bw * 0.88, bh * 0.08, 900, 0.86);
    if (!on) {
      FR(bx, d.yBox, bw, bh, '#000');
      stripes(bx + 3, d.yBox + 3, bw - 6, bh - 6, A('r', st === 'lock' ? 0.22 : 0.12), 8, 0);
      SR(bx + 1, d.yBox + 1, bw - 2, bh - 2, A('r', 0.8), 2);
      TI(pad(s.no), x, d.yBox + bh * 0.2, nf, A('r', 0.8), 'center', 'middle', 0.86);
      if (st !== 'fail' || ph)
        TI('停電', x, d.yBox + bh * 0.55, fM('停電', bw * 0.8, bh * 0.26), A('r'), 'center', 'middle');
      TI(
        st === 'lock' ? 'LOCKOUT' : st === 'fail' ? 'FAIL' : 'SHED',
        x,
        d.yBox + bh * 0.86,
        kf,
        A('r'),
        'center',
        'middle'
      );
    } else {
      FR(bx, d.yBox, bw, bh, A(st === 'white' ? 'w' : k));
      TI('SECTOR', x, d.yBox + bh * 0.08, sf, '#000', 'center', 'middle');
      TI(pad(s.no), x, d.yBox + bh * 0.3, nf, '#000', 'center', 'middle', 0.86);
      TI(`第${fw(s.no)}区`, x, d.yBox + bh * 0.6, fM('第０区', bw * 0.84, bh * 0.15), '#000', 'center', 'middle');
      TI(s.kind[0], x, d.yBox + bh * 0.86, kf, '#000', 'center', 'middle', 0.86);
    }
  }

  /* ---------- the frequency meter: a column between the displays (a strip in portrait) ---------- */
  const FMIN = 48.5,
    FMAX = 51.5;
  function metGeo(g) {
    const [x, y, w, h] = g.met,
      iy = y + g.BH + 10,
      ih = h - g.BH - 18;
    if (g.vert) {
      // the number at the top, a tall scale, the lamps stacked at the foot
      const dh = Math.min((w - 20) / 3.05, ih * 0.11),
        lh = Math.min(38, ih * 0.06),
        ly = y + h - 10 - 4 * lh - 3 * 6,
        s0 = iy + dh + dh * 0.62 + 24,
        s1 = ly - 22;
      return {
        x,
        y,
        w,
        h,
        dh,
        nx: x + 10,
        ny: iy,
        hzx: x + w - 10,
        hzy: iy + dh + 4,
        s0,
        s1,
        ly,
        lh,
        sx: x + w * 0.5,
        fy: f => s1 - ((f - FMIN) / (FMAX - FMIN)) * (s1 - s0),
      };
    }
    const dh = Math.min(ih * 0.44, (w - 140) / 3.4),
      sy = iy + dh + ih * 0.1,
      sh = ih * 0.2,
      ly = sy + sh + ih * 0.08;
    return {
      x,
      y,
      w,
      h,
      dh,
      nx: x + w * 0.5 - dh * 1.5,
      ny: iy,
      hzx: x + w * 0.5 + dh * 1.5 + 10,
      hzy: iy + dh,
      sy,
      sh,
      ly,
      lh: Math.min(y + h - 8 - ly, 32),
      fx: f => x + 16 + ((f - FMIN) / (FMAX - FMIN)) * (w - 32),
    };
  }
  function metStatic(g) {
    const q = (g.q = metGeo(g)),
      lf = FB(clamp((g.vert ? q.w : q.sh * 8) * 0.07, 8, 13), 900);
    if (g.vert) {
      TI('Hz', q.hzx, q.hzy, FB(q.dh * 0.5, 900), A('a'), 'right', 'top');
      // a tall scale: ticks every 0.1, figures every 0.5, red under 49.0 and over 51.0
      const x = q.sx,
        len = q.w * 0.18;
      stripes(x + 2, q.fy(49), len, q.fy(FMIN) - q.fy(49), A('r', 0.45), 6, 0);
      stripes(x + 2, q.fy(FMAX), len, q.fy(51) - q.fy(FMAX), A('r', 0.45), 6, 0);
      X.strokeStyle = A('a');
      X.lineWidth = 1.5;
      L(x, q.fy(FMIN), x, q.fy(FMAX));
      for (let k = 0; k <= 30; k++) {
        const f = FMIN + k * 0.1,
          y = q.fy(f),
          maj = k % 5 === 0;
        L(x, y, x + (maj ? len : len * 0.5), y);
        if (maj) TI(f.toFixed(1), x + len + 4, y, lf, A(f < 49 || f > 51 ? 'r' : 'a', 0.85), 'left', 'middle');
      }
      TI('UFLS', q.x + 10, q.ly - 8, lf, A('a', 0.8), 'left', 'bottom');
      return;
    }
    const fy0 = q.sy + q.sh * 0.45;
    stripes(q.fx(FMIN), fy0 - q.sh * 0.18, q.fx(49) - q.fx(FMIN), q.sh * 0.36, A('r', 0.35), 6, 0);
    stripes(q.fx(51), fy0 - q.sh * 0.18, q.fx(FMAX) - q.fx(51), q.sh * 0.36, A('r', 0.35), 6, 0);
    X.strokeStyle = A('a');
    X.lineWidth = 1.5;
    L(q.fx(FMIN), fy0, q.fx(FMAX), fy0);
    for (let k = 0; k <= 30; k++) {
      const f = FMIN + k * 0.1,
        x = q.fx(f),
        maj = k % 5 === 0;
      L(x, fy0, x, fy0 + (maj ? q.sh * 0.3 : q.sh * 0.15));
      if (maj) TI(f.toFixed(1), x, fy0 + q.sh * 0.34, lf, A(f < 49 || f > 51 ? 'r' : 'a', 0.85), 'center', 'top');
    }
    q.by = fy0;
    TI('Hz', q.hzx, q.hzy, FB(q.dh * 0.45, 900), A('a'), 'left', 'bottom');
  }
  function metRead(g, f, k) {
    const q = g.q,
      [a, b] = f.toFixed(2).split('.'),
      h = q.dh,
      dw = h * 0.52,
      sp = h * 0.14,
      x0 = q.nx;
    FR(x0 - 3, q.ny - 3, 4 * dw + 3 * sp + h * 0.22 + 6, h + 6, '#000');
    seven(a, x0, q.ny, h, A(k), A('w', 0.06), 'left');
    FR(x0 + 2 * dw + sp + h * 0.04, q.ny + h * 0.86, h * 0.12, h * 0.12, A(k));
    seven(b, x0 + 2 * dw + sp + h * 0.22, q.ny, h, A(k), A('w', 0.06), 'left');
  }
  function needle(g, f, k) {
    const q = g.q,
      ff = clamp(f, FMIN, FMAX);
    if (g.vert) {
      const s = Math.min(q.w * 0.12, 16),
        x = q.sx - 4,
        y = q.fy(ff);
      FR(q.x + 6, q.s0 - s, q.sx - 3 - q.x - 6, q.s1 - q.s0 + 2 * s, '#000');
      X.fillStyle = A(k);
      X.beginPath();
      X.moveTo(x - s * 1.3, y - s * 0.7);
      X.lineTo(x - s * 1.3, y + s * 0.7);
      X.lineTo(x, y);
      X.closePath();
      X.fill();
      // the reading's bar from the foot of the scale
      FR(q.x + 14, y, s * 0.5, q.s1 - y, A(k, 0.5));
      return;
    }
    const x = q.fx(ff),
      s = q.sh * 0.32,
      top = q.by - q.sh * 0.18;
    FR(q.x + 6, top - s - 2, q.w - 12, s + 2, '#000');
    X.fillStyle = A(k);
    X.beginPath();
    X.moveTo(x - s * 0.7, top - s);
    X.lineTo(x + s * 0.7, top - s);
    X.lineTo(x, top);
    X.closePath();
    X.fill();
  }
  // the shedding stages and the generator's sync: four lamps
  function lamps(g, lt, ph) {
    const q = g.q,
      n = 4;
    for (let k = 0; k < n; k++) {
      let x, y, lw, lh;
      if (g.vert) {
        lw = q.w - 20;
        lh = q.lh;
        x = q.x + 10;
        y = q.ly + k * (lh + 6);
      } else {
        lw = (q.w - 24 - 8 * (n - 1)) / n;
        lh = q.lh;
        x = q.x + 12 + k * (lw + 8);
        y = q.ly;
      }
      const gen = k === 3,
        s = byShed[k],
        on = gen ? lt >= tSy : s && lt >= s.tShed,
        solid = gen ? lt >= tGc || (on && ph) : on,
        c = A(gen ? (lt >= tGc ? 'g' : 'b') : 'r', on ? 1 : 0.4),
        w = gen ? 'GEN SYNC' : `UFLS ${k + 1}`,
        f = fB('GEN SYNC', lw * 0.8, lh * 0.52);
      FR(x - 1, y - 1, lw + 2, lh + 2, '#000');
      if (solid) FR(x, y, lw, lh, c);
      else SR(x + 0.75, y + 0.75, lw - 1.5, lh - 1.5, c, 1.5);
      TI(w, x + lw / 2, y + lh * 0.55, f, solid ? '#000' : c, 'center', 'middle', 0.9);
    }
  }

  /* ---------- the sector loads: a bar each against its rating, the total against the capacity ---------- */
  function lodStatic(g) {
    const [x, y, w, h] = g.lod,
      iy = y + g.BH + 8,
      n = nF + 1,
      rh = Math.min(84, (y + h - 8 - iy) / n),
      fs = Math.min(rh * 0.3, 20),
      nw = Math.min(w * 0.26, 170),
      vw = Math.min(w * 0.18, 120),
      bx = x + 12 + nw,
      bw = w - 24 - nw - vw;
    g.l = { iy, rh, fs, nw, vw, bx, bw, f: FB(fs * 1.2, 900) };
    secs.forEach((s, i) => {
      const yy = iy + i * rh + rh / 2;
      TI(`SEC ${pad(s.no)}`, x + 12, yy - fs * 0.55, FB(fs, 900), A(s.crit ? 'g' : 'a'), 'left', 'middle', 0.9);
      TI(
        `${s.kind[1]}  ${s.kind[0]}`,
        x + 12,
        yy + fs * 0.65,
        fB(`${s.kind[1]}  ${s.kind[0]}`, nw - 8, fs * 0.75),
        A('a', 0.7),
        'left',
        'middle'
      );
    });
    const yy = iy + nF * rh + rh / 2;
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1;
    L(x + 8, iy + nF * rh + 1, x + w - 8, iy + nF * rh + 1);
    TI('TOTAL', x + 12, yy - fs * 0.55, FB(fs, 900), A('w'), 'left', 'middle', 0.9);
    TI(
      '総負荷 / 供給力',
      x + 12,
      yy + fs * 0.65,
      fM('総負荷 / 供給力', nw - 8, fs * 0.75),
      A('a', 0.75),
      'left',
      'middle'
    );
  }
  // a sector's bar: 20 cells to 1.4 × its rating, red past the rating; the reading in MW
  function lodRow(g, i, v, st) {
    const l = g.l,
      [x, , w] = g.lod,
      y = l.iy + i * l.rh,
      n = 20,
      cw = l.bw / n,
      s = secs[i],
      R = s.L0 * 1.1,
      lit = Math.round(clamp(v / (R * 1.4), 0, 1) * n),
      rc = Math.round(n / 1.4);
    FR(l.bx - 2, y + 1, x + w - l.bx - 4, l.rh - 2, '#000');
    for (let k = 0; k < n; k++) {
      const cx = l.bx + k * cw,
        cy = y + l.rh * 0.2,
        ch = l.rh * 0.6;
      if (k < lit) FR(cx, cy, cw - 2, ch, A(k >= rc ? 'r' : s.crit ? 'g' : 'a'));
      else SR(cx + 0.5, cy + 0.5, cw - 3, ch - 1, A('a', 0.22), 1);
    }
    X.fillStyle = A('w');
    X.fillRect(l.bx + rc * cw - 1.5, y + l.rh * 0.1, 2, l.rh * 0.8);
    const dark = !live(st),
      txt = dark ? (st === 'lock' ? 'LOCK' : 'SHED') : `${v}MW`;
    T(txt, x + w - 12, y + l.rh / 2, l.f, A(dark ? 'r' : v > R ? 'r' : 'w'), 'right', 'middle', 0.86);
  }
  function lodTot(g, v, cap) {
    const l = g.l,
      [x, , w] = g.lod,
      y = l.iy + nF * l.rh + 2,
      n = 20,
      cw = l.bw / n,
      M0 = LB * 1.6,
      lit = Math.round(clamp(v / M0, 0, 1) * n),
      cc = clamp(cap / M0, 0, 1) * l.bw;
    FR(l.bx - 2, y + 1, x + w - l.bx - 4, l.rh - 3, '#000');
    for (let k = 0; k < n; k++) {
      const cx = l.bx + k * cw,
        cy = y + l.rh * 0.2,
        ch = l.rh * 0.6,
        over = (k + 1) * cw > cc + 0.5;
      if (k < lit) FR(cx, cy, cw - 2, ch, A(over ? 'r' : 'w'));
      else SR(cx + 0.5, cy + 0.5, cw - 3, ch - 1, A('a', 0.22), 1);
    }
    // the available capacity: a marker
    X.fillStyle = A('g');
    X.fillRect(l.bx + cc - 2, y + l.rh * 0.06, 3, l.rh * 0.86);
    T(
      `${v}/${cap}`,
      x + w - 12,
      y + l.rh / 2,
      fB('0000/0000', l.vw - 6, l.fs * 1.2, 900, 0.86),
      A(v > cap ? 'r' : 'w'),
      'right',
      'middle',
      0.86
    );
  }

  /* ---------- the status stamp, in the corner plate ---------- */
  function stampState(lt, af) {
    const ch = Math.floor(af / 2);
    if (lt >= tAll)
      return { mode: 'fin', inv: lt - tAll > (lock ? 1.6 + 1.2 : 1.2) || flip(lt - tAll, 5), k: lock ? 'r' : 'g' };
    if (lt >= tT && lt < tT + 1.2) return { mode: 'trip', inv: flip(lt - tT, 5), k: 'r' };
    if (lt >= tT && lt < tE)
      return { mode: 'shed', inv: false, k: 'r', ch, st: byShed.filter(s => lt >= s.tShed).length };
    if (lt >= tE && lt < tTc) return { mode: 'gen', inv: lt < tE + 0.8 && flip(lt - tE, 5), k: 'b', ch };
    if (lt >= tTc) return { mode: 'rest', inv: false, k: 'a', ch };
    if (lt >= tS) return { mode: 'surge', inv: lt < tS + 0.8 && flip(lt - tS, 5), k: 'b', ch };
    return { mode: 'norm', inv: false, k: 'w', ch };
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  function stamp(g, b) {
    const [x, y, w, h] = g.stamp,
      k = b.k,
      c = b.inv ? '#000' : A(k);
    FR(x - 2, y - 2, w + 4, h + 4, b.inv ? A(k) : '#000');
    if (!b.inv) SR(x + 2, y + 2, w - 4, h - 4, A(k), 2);
    const lw = Math.min(w * 0.2, 150),
      lc = b.inv ? A(k) : '#000';
    FR(x + 6, y + 6, lw, h - 12, b.inv ? '#000' : A(k));
    TI('STATUS', x + 6 + lw / 2, y + h * 0.36, fB('STATUS', lw * 0.8, h * 0.24), lc, 'center', 'middle');
    TI('系統状態', x + 6 + lw / 2, y + h * 0.68, fM('系統状態', lw * 0.8, h * 0.22), lc, 'center', 'middle');
    const px = x + lw + 18,
      pw = w - lw - 28,
      [m, mj] =
        b.mode === 'fin'
          ? lock
            ? [`BLACKOUT // SECTOR ${pad(lock.no)}`, '停電']
            : ['GRID STABLE', '系統安定']
          : b.mode === 'trip'
            ? [`${src[ts].nm} TRIPPED // BUS TIE OPEN`, '遮断器動作']
            : b.mode === 'shed'
              ? [`LOAD SHEDDING // STAGE ${Math.max(1, b.st)}`, '負荷遮断']
              : b.mode === 'gen'
                ? ['EMERGENCY GENERATOR // SYNC', '系統切替']
                : b.mode === 'rest'
                  ? ['RESTORING FEEDERS', '送電再開']
                  : b.mode === 'surge'
                    ? ['LOAD SURGE // DEMAND > SUPPLY', '過負荷']
                    : ['NORMAL SUPPLY // ALL FEEDERS', '送電中'],
      big = b.mode === 'fin' || b.mode === 'trip',
      fs = fitK(m, s => FB(s, 900), pw, h * (big ? 0.42 : 0.36), 0.86, 'S');
    T(m, px, y + h * (big ? 0.36 : 0.3), FB(fs, 900), c, 'left', 'middle', 0.86);
    const jf = fM(mj, pw * 0.4, h * 0.3),
      jw = MW(mj, jf);
    TI(mj, px, y + h * 0.74, jf, c, 'left', 'middle');
    if (b.ch !== undefined && b.mode !== 'norm') {
      const cx = px + jw + 16;
      if (x + w - 10 - cx > 20) chevrons(cx, y + h * 0.62, x + w - 10 - cx, h * 0.24, A(k, 0.85), b.ch * 6, 1);
    }
  }

  /* ---------- live: the flow chevrons down the energised lines ---------- */
  function flowLive(g, lt, S) {
    const d = g.d,
      step = Math.floor(lt * 12),
      s = d.bs * 0.55,
      sp = s * 1.25,
      o = (step % 4) * (sp / 4),
      r = d.bs * 0.42 * 1.55,
      gapS = [
        [d.ySym + d.bs * 0.62 + 3, d.yBrk - d.bs / 2 - 4],
        [d.yBrk + d.bs / 2 + 4, d.yTrf - r - 3],
        [d.yTrf + r + 3, d.yBus - d.bs * 0.3],
      ],
      gapF = [
        [d.yBus + d.bs * 0.3, d.yFb - d.bs / 2 - 4],
        [d.yFb + d.bs / 2 + 4, d.yFt - r - 3],
        [d.yFt + r + 3, d.yBox - 3],
      ],
      runs = [];
    src.forEach((_, i) => {
      if (live(S.src[i])) for (const [a, b] of gapS) runs.push([d.sx(i), a, b]);
    });
    secs.forEach((sc, i) => {
      if (live(S.fdr[i])) for (const [a, b] of gapF) runs.push([d.fx(i), a, b]);
    });
    X.fillStyle = A('a');
    X.beginPath();
    for (const [x, a, b] of runs)
      for (let p = a + o; p + s * 0.7 <= b; p += sp) {
        const ln = s * 0.6;
        X.moveTo(x - s * 0.5, p);
        X.lineTo(x, p + ln * 0.5);
        X.lineTo(x + s * 0.5, p);
        X.lineTo(x + s * 0.5, p + ln * 0.5);
        X.lineTo(x, p + ln);
        X.lineTo(x - s * 0.5, p + ln * 0.5);
        X.closePath();
      }
    X.fill();
  }
  // the blackout: for a moment the screen is dark but for the word, swapping full ↔ dim
  function blackoutWord(lt) {
    FR(0, 0, W, H, '#000');
    const on = lt - tAll > 1.2 || flip(lt - tAll, 5),
      j = '停電',
      e = `BLACKOUT // SECTOR ${pad(lock.no)}`;
    TI(j, W / 2, H * 0.44, fM(j, W * 0.84, H * 0.56), A('r', on ? 1 : 0.32), 'center', 'middle');
    TI(e, W / 2, H * 0.84, fB(e, W * 0.86, H * 0.1, 900, 0.86), A('r'), 'center', 'middle', 0.86);
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: clamp(tAll + (lock ? 3.4 : 2.4), 10, 14),
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('surge', lt >= tS, () => (sfx('alarm'), sfx('fan')));
      once('trip', lt >= tT, () => sfx('down'));
      once('tie', lt >= tTie, () => chatS('relay'));
      byShed.forEach((s, k) => once('sh' + k, lt >= s.tShed, () => (sfx('relay'), chatS('ratchet'))));
      once('gen', lt >= tE, () => (sfx('servo'), sfx('fan')));
      once('sync', lt >= tSy, () => chatS('stepper'));
      once('gc', lt >= tGc, () => sfx('stamp'));
      once('tc', lt >= tTc, () => chatS('relay'));
      rest.forEach((s, k) => once('rs' + k, lt >= s.tRest, () => (s.lock ? sfx('ng') : chatS('lock'))));
      once('all', lt >= tAll, () => (lock ? sfx('alarm') : sfx('ok')));

      if (lock && lt >= tAll && lt < tAll + 1.6) return blackoutWord(lt);
      const c = X.canvas,
        af = Math.floor(lt * 24),
        ph = flip(lt, 6),
        S = { src: src.map((_, i) => srcAt(i, lt)), fdr: secs.map(s => feederAt(s, lt)) },
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g, dw, dh);
            board.k = size;
            board.ck = {};
          }
          const g = board.g;
          src.forEach((_, i) => {
            const st = S.src[i],
              bl = st === 'sync' || st === 'start';
            dirty('s' + i, `${st}|${bl ? ph : 0}`, () => srcCol(g, i, st, ph));
          });
          const tie = tieAt(lt);
          dirty('tie', tie, () => tieCol(g, tie));
          secs.forEach((s, i) => {
            const st = S.fdr[i];
            dirty('f' + i, `${st}|${st === 'fail' ? ph : 0}`, () => fdrCol(g, s, st, ph));
            const v = loadAt(s, lt);
            dirty('l' + i, `${v}|${st}`, () => lodRow(g, i, v, st));
          });
          const tot = secs.reduce((a, s) => a + loadAt(s, lt), 0),
            cap = capAt(lt);
          dirty('lt', `${tot}|${cap}`, () => lodTot(g, tot, cap));
          const f = freqAt(lt),
            fk = f < 49.0 ? 'r' : f < 49.8 ? 'b' : lt >= tAll && !lock ? 'g' : 'w';
          dirty('fq', `${f}|${fk}`, () => metRead(g, f, fk));
          dirty('nd', `${f}|${fk}`, () => needle(g, f, fk === 'w' ? 'a' : fk));
          const nl = byShed.filter(s => lt >= s.tShed).length;
          dirty('lm', `${nl}|${lt >= tSy}|${lt >= tGc}|${lt >= tSy && lt < tGc ? ph : 0}`, () => lamps(g, lt, ph));
          const sec = clk0 + Math.floor(af / 24);
          dirty('clk', sec, () => clock(g, sec));
          const b = stampState(lt, af);
          dirty('st', `${b.mode}|${b.inv}|${b.ch}|${b.st || 0}`, () => stamp(g, b));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      flowLive(board.g, lt, S);
      X.restore();
    },
  });
});
