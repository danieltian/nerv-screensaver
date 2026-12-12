import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, fw, mkOnce, n1, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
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
  CLOSE = 12 * AF; // a gate's CLOSING run before it seals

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
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* Evacuation shelters (避難状況). Not in the reference videos: an original screen in the monitors' vocabulary, the
   civil-defence board for one district of the city while the population goes underground. A grid of about 40
   numbered shelters (第１２避難所), each with its head count, a ten-step occupancy bar and its gate; a district map
   (invented street blocks, a river, sirens, evacuation routes marching into the shelters); the running totals.
   Layout (2026-12-11 redesign, "L-shape"): the shelter grid fills the top left corner, the edge of the screen its
   own; the district map runs down the right and the totals (with the time since the declaration and the alert
   lamp) along the bottom, an L round the grid; where the L's arms meet, the opposite corner is a flat colour
   field with 避難状況 in giant black kanji, the title and the status line under it. Portrait turns the L: the
   totals down the right, the map along the bottom, the giant kanji two by two in the corner.
   The arc: every gate OPEN, the bars filling in steps (each shelter on its own beat of 2–4 anime frames, quick at
   first, then trickling); from about 2 s the gates go CLOSING (two-cel, amber ↔ outline on twos) and SEALED (one
   white cel, then solid red) one after another, faster and faster. In about half the showings (?v=straggler|clean
   pins it) one or two gates stop half-closed and HOLD for stragglers: the corner's field turns amber and its status
   reads GATE HELD (flashing at 2.5 a second), a marker walks the route on the map, the head count ticks up, and
   only then do they seal, last. The board ends with the corner's giant 避難状況 replaced by 避難完了 on a mint field,
   ALL SHELTERS SEALED, swapping solid ↔ outline at 2.5 a second, then solid, with the sirens silent.
   Cost: one board layer holds the frames and the map (drawn once a size) and every readout, each drawn into it
   again only when what it shows changes; a frame is a copy of the board with the sirens, route chevrons and
   stragglers drawn over it. (A second full-size layer composed once an anime frame cost more in copying than it
   saved.) */
EV('shelters', { tv: 1.3, eoe: 1.4, rb: 0.9 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    n = pick([36, 40, 40, 40, 42]),
    nStrag = pin === 'clean' ? 0 : pin === 'straggler' || chance(0.55) ? (chance(0.6) ? 1 : 2) : 0,
    area = String.fromCharCode(65 + ri(0, 7)) + '-' + pad(ri(2, 19)),
    ward = ri(1, 9),
    clk0 = ri(4, 40) * 60 + ri(0, 59), // seconds since the declaration when the board comes up
    T1 = Math.round(rr(1.6, 2.1) * 24) * AF, // the first gate seals
    T2 = Math.round(rr(7.6, 8.3) * 24) * AF, // the last on-time gate seals
    sh = [];
  for (let i = 0; i < n; i++) {
    const cap = ri(6, 30) * 100;
    sh.push({
      no: i + 1,
      cap,
      p0: Math.round(cap * rr(0.02, 0.22)),
      pF: Math.round(cap * (chance(0.3) ? 1 : rr(0.84, 0.99))),
      per: ri(2, 4), // anime frames between head-count steps
      ph: ri(0, 3),
      hold: false,
      arr: [],
    });
  }
  // the sealing order: random, the gaps shrinking (√ spacing), the stragglers last
  const ord = shuffle(sh),
    nOn = n - nStrag;
  ord.slice(0, nOn).forEach((s, k) => {
    const u = clamp((k + rr(-0.35, 0.35)) / Math.max(1, nOn - 1), 0, 1);
    s.ts = Math.round((T1 + (T2 - T1) * Math.sqrt(u)) * 24) * AF;
    s.tc = s.ts - CLOSE;
  });
  ord.slice(nOn).forEach((s, k) => {
    s.hold = true;
    s.tc = Math.round(rr(5.6, 6.6) * 24) * AF + k * 0.3;
    s.h0 = s.tc + 6 * AF; // the gate stops half-closed
    s.h1 = Math.round((Math.max(T2 + 0.5, s.h0 + 1.6) + k * 0.45) * 24) * AF; // stragglers in, closing again
    s.ts = s.h1 + CLOSE;
    const m = ri(2, 4);
    let t = s.h0 + 0.35;
    for (let j = 0; j < m; j++) {
      t += rr(0.18, (s.h1 - s.h0 - 0.4) / m);
      s.arr.push([Math.round(t * 24) * AF, ri(1, 3)]);
    }
  });
  const strag = ord.slice(nOn),
    tAll = Math.max(...sh.map(s => s.ts)) + 0.35,
    P = sh.reduce((a, s) => a + s.pF + s.arr.reduce((b, q) => b + q[1], 0), 0);

  // ---- the district map, in normalised coordinates ----
  const mc = ri(8, 11),
    mr = ri(6, 8),
    xs = Array.from({ length: mc + 1 }, (_, i) => (i === 0 || i === mc ? i / mc : (i + rr(-0.22, 0.22)) / mc)),
    ys = Array.from({ length: mr + 1 }, (_, j) => (j === 0 || j === mr ? j / mr : (j + rr(-0.22, 0.22)) / mr)),
    mainX = ri(2, mc - 2),
    mainY = ri(2, mr - 2),
    rv = chance(0.75)
      ? { vert: chance(0.4), y0: rr(0.25, 0.75), a: rr(0.04, 0.1), f: rr(4, 8), p: rr(0, TAU), sl: rr(-0.2, 0.2) }
      : null,
    rvY = x => rv.y0 + rv.a * Math.sin(x * rv.f + rv.p) + rv.sl * (x - 0.5) + n1(x * 6 + rv.p) * 0.02,
    RW = 0.022, // river half-width
    blocks = [];
  for (let j = 0; j < mr; j++)
    for (let i = 0; i < mc; i++) {
      const sx0 = i === mainX ? 0.011 : 0.0055,
        sx1 = i + 1 === mainX ? 0.011 : 0.0055,
        sy0 = j === mainY ? 0.013 : 0.0065,
        sy1 = j + 1 === mainY ? 0.013 : 0.0065,
        b = [xs[i] + sx0, ys[j] + sy0, xs[i + 1] - sx1, ys[j + 1] - sy1];
      if (rv) {
        // skip blocks the river runs through
        let wet = false;
        for (let q = 0; q <= 6 && !wet; q++) {
          const u = rv.vert ? b[1] + ((b[3] - b[1]) * q) / 6 : b[0] + ((b[2] - b[0]) * q) / 6,
            c = rvY(u),
            lo = rv.vert ? b[0] : b[1],
            hi = rv.vert ? b[2] : b[3];
          if (c + RW + 0.008 > lo && c - RW - 0.008 < hi) wet = true;
        }
        if (wet) continue;
      }
      const park = chance(0.1),
        sub = [];
      if (!park) {
        const r = rr(0, 1),
          gx = 0.004;
        if (r < 0.3) sub.push(b);
        else if (r < 0.75) {
          const v = chance(0.5),
            m = rr(0.35, 0.65);
          if (v) {
            const xm = b[0] + (b[2] - b[0]) * m;
            sub.push([b[0], b[1], xm - gx / 2, b[3]], [xm + gx / 2, b[1], b[2], b[3]]);
          } else {
            const ym = b[1] + (b[3] - b[1]) * m;
            sub.push([b[0], b[1], b[2], ym - gx / 2], [b[0], ym + gx / 2, b[2], b[3]]);
          }
        } else {
          const xm = (b[0] + b[2]) / 2,
            ym = (b[1] + b[3]) / 2;
          sub.push(
            [b[0], b[1], xm - gx / 2, ym - gx / 2],
            [xm + gx / 2, b[1], b[2], ym - gx / 2],
            [b[0], ym + gx / 2, xm - gx / 2, b[3]],
            [xm + gx / 2, ym + gx / 2, b[2], b[3]]
          );
        }
      }
      blocks.push({ i, j, b, park, sub, lit: rr(0, 1) });
    }
  // shelters into blocks (a second spot in a block when there are not enough)
  const dry = shuffle(blocks.filter(b => !b.park));
  sh.forEach((s, k) => {
    const bl = dry[k % Math.max(1, dry.length)] || { b: [0.4, 0.4, 0.6, 0.6], i: 4, j: 3 },
      [x0, y0, x1, y1] = bl.b,
      second = k >= dry.length;
    s.mx = x0 + (x1 - x0) * (second ? 0.72 : rr(0.3, 0.5));
    s.my = y0 + (y1 - y0) * (second ? 0.7 : rr(0.3, 0.5));
    s.bi = bl.i;
    s.bj = bl.j;
  });
  // sirens at street corners
  const sirens = Array.from({ length: ri(5, 7) }, () => ({ x: xs[ri(1, mc - 1)], y: ys[ri(1, mr - 1)], ph: ri(0, 7) }));
  // evacuation routes along the streets into some of the shelters (always the stragglers')
  const routeTo = s => {
    const i0 = clamp(s.bi + pick([-4, -3, 3, 4]), 0, mc),
      j0 = clamp(s.bj + pick([-3, -2, 2, 3]), 0, mr),
      i1 = s.mx < (xs[s.bi] + xs[s.bi + 1]) / 2 ? s.bi : s.bi + 1,
      pts = [
        [xs[i0], ys[j0]],
        [xs[i1], ys[j0]],
        [xs[i1], s.my],
        [s.mx, s.my],
      ];
    if (i0 === 0 || i0 === mc) pts[0] = [i0 ? 1.02 : -0.02, ys[j0]];
    return { s, pts };
  };
  const routes = [...strag, ...shuffle(sh.filter(s => !s.hold)).slice(0, ri(7, 10) - strag.length)].map(routeTo);
  const zones = Array.from({ length: ri(3, 4) }, (_, k) => ({
    x: rr(0.08, 0.7),
    y: (k + rr(0.2, 0.8)) / 4,
    n: ward + k,
  }));

  // ---- the state of a shelter at time lt ----
  function persons(s, lt) {
    const q = Math.floor((lt * 24 + s.ph) / s.per) * s.per - s.ph,
      tq = q * AF;
    let p;
    if (tq >= s.tc) p = s.pF;
    else {
      const u = clamp(tq / s.tc, 0, 1);
      p = Math.round(s.p0 + (s.pF - s.p0) * (1 - (1 - u) ** 1.15));
    }
    for (const [t, k] of s.arr) if (lt >= t) p += k;
    return p;
  }
  function gate(s, lt) {
    if (lt >= s.ts) return lt < s.ts + AF ? 'white' : 'sealed';
    if (s.hold && lt >= s.h0 && lt < s.h1) return 'hold';
    if (lt >= s.tc) return 'closing';
    return 'open';
  }
  const GK = { open: 'g', closing: 'a', hold: 'b', sealed: 'r', white: 'w' };

  // ---- layout, in design units: the grid in the top left corner, an L of map and totals round it, the corner ----
  function geo(dw, dh, port) {
    const M = 28,
      G = 16;
    let grid, map, tot, cor;
    if (!port) {
      const gw = (dw - 2 * M - G) * 0.6,
        gh = (dh - 2 * M - G) * 0.64,
        rx = M + gw + G,
        by = M + gh + G;
      grid = [M, M, gw, gh];
      map = [rx, M, dw - M - rx, gh];
      tot = [M, by, gw, dh - M - by];
      cor = [rx, by, dw - M - rx, dh - M - by];
    } else {
      const aw = 250,
        gw = dw - 2 * M - G - aw,
        av = dh - 2 * M - G,
        gh = av * 0.6,
        rx = M + gw + G,
        by = M + gh + G;
      grid = [M, M, gw, gh];
      tot = [rx, M, aw, gh];
      map = [M, by, gw, dh - M - by];
      cor = [rx, by, aw, dh - M - by];
    }
    // the shelter cells: as many columns as keep them a little wider than tall
    const BH = 30,
      ga = [grid[0], grid[1] + BH + 8, grid[2], grid[3] - BH - 8];
    let best = null;
    for (let c = 3; c <= 12; c++) {
      const r = Math.ceil(n / c),
        asp = ga[2] / c / (ga[3] / r),
        sc = Math.abs(Math.log(asp / 1.05)) + (c * r - n) * 0.03;
      if (!best || sc < best.sc) best = { sc, c, r };
    }
    const cw = ga[2] / best.c,
      ch = ga[3] / best.r,
      cells = sh.map((s, k) => [ga[0] + (k % best.c) * cw, ga[1] + Math.floor(k / best.c) * ch, cw, ch]),
      spare = [];
    for (let k = n; k < best.c * best.r; k++)
      spare.push([ga[0] + (k % best.c) * cw, ga[1] + Math.floor(k / best.c) * ch, cw, ch]);
    // the map's drawing area inside its panel (below the bar, above the legend)
    const mA = [map[0] + 1, map[1] + BH, map[2] - 2, map[3] - BH - 26];
    return { M, G, BH, grid, map, tot, cor, cells, spare, mA, port };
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
  // map coordinates to design units
  const mp = (g, x, y) => [g.mA[0] + x * g.mA[2], g.mA[1] + y * g.mA[3]];

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    // the shelter grid
    bar(g.grid, 'SHELTER STATUS // GATE CONTROL', '避難所 扉制御', g.BH);
    for (const [x, y, w, h] of g.spare) {
      stripes(x + 4, y + 4, w - 8, h - 8, A('a', 0.12), 8, 0);
      SR(x + 4, y + 4, w - 8, h - 8, A('a', 0.35), 1.5);
    }
    // the map
    bar(g.map, g.map[2] > 420 ? 'DISTRICT MAP // EVACUATION ROUTES' : 'DISTRICT MAP', '避難経路図', g.BH);
    mapStatic(g);
    // the totals
    bar(g.tot, 'EVACUATION TOTALS', '避難集計', g.BH);
    totStatic(g);
  }
  function mapStatic(g) {
    const [ax, ay, aw, ah] = g.mA;
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    // blocks: flat fills in two tones, parks hatched
    const rect = (b, c) => {
      const [x0, y0] = mp(g, b[0], b[1]),
        [x1, y1] = mp(g, b[2], b[3]);
      FR(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), c);
    };
    for (const bl of blocks) {
      if (bl.park) {
        const [x0, y0] = mp(g, bl.b[0], bl.b[1]),
          [x1, y1] = mp(g, bl.b[2], bl.b[3]),
          x = Math.min(x0, x1),
          y = Math.min(y0, y1),
          w = Math.abs(x1 - x0),
          h = Math.abs(y1 - y0);
        stripes(x, y, w, h, A('g', 0.18), 4, 0);
        SR(x + 0.5, y + 0.5, w - 1, h - 1, A('g', 0.4), 1);
      } else
        for (const s of bl.sub) {
          rect(s, A('a', bl.lit < 0.3 ? 0.22 : 0.1));
          const [x0, y0] = mp(g, s[0], s[1]),
            [x1, y1] = mp(g, s[2], s[3]);
          SR(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1, A('a', 0.5), 1);
        }
    }
    // the main avenues
    X.strokeStyle = A('w', 0.5);
    X.lineWidth = 2;
    X.beginPath();
    let p = mp(g, xs[mainX], 0);
    X.moveTo(...p);
    p = mp(g, xs[mainX], 1);
    X.lineTo(...p);
    p = mp(g, 0, ys[mainY]);
    X.moveTo(...p);
    p = mp(g, 1, ys[mainY]);
    X.lineTo(...p);
    X.stroke();
    // the river
    if (rv) {
      X.fillStyle = A('c', 0.55);
      X.beginPath();
      // along x (or along y for a river running down the map), offset ± its half-width across
      const at = (u, o) => (rv.vert ? mp(g, rvY(u) + o, u) : mp(g, u, rvY(u) + o));
      for (let q = 0; q <= 60; q++) X.lineTo(...at(-0.02 + (q / 60) * 1.04, -RW));
      for (let q = 60; q >= 0; q--) X.lineTo(...at(-0.02 + (q / 60) * 1.04, RW));
      X.closePath();
      X.fill();
      X.strokeStyle = A('c');
      X.lineWidth = 1.5;
      X.stroke();
    }
    // district labels
    for (const z of zones) {
      const [x, y] = mp(g, z.x, z.y),
        s = Math.min(aw, ah) * 0.045;
      TS(`第${fw(z.n)}地区`, x, y, FM(s, 900), A('w', 0.55), 0.5, 'left', 'middle');
      T(`DISTRICT ${z.n}`, x, y + s * 0.95, FC(s * 0.62, 700), A('w', 0.45), 'left', 'middle');
    }
    // the routes' dashed base lines
    X.strokeStyle = A('b', 0.45);
    X.lineWidth = 2;
    X.setLineDash([5, 4]);
    for (const r of routes) {
      X.beginPath();
      r.pts.forEach(q => X.lineTo(...mp(g, q[0], q[1])));
      X.stroke();
    }
    X.setLineDash([]);
    // sirens: a small horn symbol
    const ss = Math.min(aw, ah) * 0.022;
    for (const s of sirens) {
      const [x, y] = mp(g, s.x, s.y);
      X.fillStyle = A('r');
      X.beginPath();
      X.moveTo(x, y - ss);
      X.lineTo(x + ss * 0.9, y + ss * 0.65);
      X.lineTo(x - ss * 0.9, y + ss * 0.65);
      X.closePath();
      X.fill();
    }
    X.restore();
    // the legend under the map
    const [mx, my, mw, mh] = g.map,
      ly = my + mh - 13,
      f = FC(12, 700),
      ms = 10;
    let x = mx + 12;
    FR(x, ly - ms / 2, ms, ms, A('g'));
    T('SHELTER 避難所', x + ms + 6, ly + 1, f, A('a', 0.85), 'left', 'middle');
    x += ms + 14 + MW('SHELTER 避難所', f);
    X.fillStyle = A('r');
    X.beginPath();
    X.moveTo(x + ms / 2, ly - ms / 2);
    X.lineTo(x + ms, ly + ms / 2);
    X.lineTo(x, ly + ms / 2);
    X.closePath();
    X.fill();
    T('SIREN 警報', x + ms + 6, ly + 1, f, A('a', 0.85), 'left', 'middle');
    x += ms + 14 + MW('SIREN 警報', f);
    if (x + ms * 2.4 + 18 + MW('ROUTE 経路', f) < mx + mw - 10) {
      chevrons(x, ly - ms / 2, ms * 2.4, ms, A('b'), 0, 1);
      T('ROUTE 経路', x + ms * 2.4 + 6, ly + 1, f, A('a', 0.85), 'left', 'middle');
    }
    const sc = 'GRID 250m',
      sw = mw * 0.16;
    if (x + ms * 2.4 + 18 + MW('ROUTE 経路', f) < mx + mw - sw - MW(sc, f) - 20) {
      FR(mx + mw - 12 - sw, ly - 2, sw, 4, A('w', 0.8));
      T(sc, mx + mw - 20 - sw, ly + 1, f, A('w', 0.7), 'right', 'middle');
    }
  }
  // the totals panel: four readouts (evacuated, persons, sealed, and the time since the declaration with the alert
  // lamp), side by side when the panel is wide, stacked when it is tall
  function totRows(g) {
    const [x, y, w, h] = g.tot,
      iy = y + g.BH + 6,
      ih = h - g.BH - 12,
      wide = w / ih > 2.2;
    if (wide)
      return [0, 1, 2, 3].map(i => [x + 12 + ((w - 24) / 4) * i, iy, (w - 24) / 4 - 10, ih]).map(r => ({ r, wide }));
    return [0, 1, 2, 3].map(i => [x + 12, iy + (ih / 4) * i, w - 24, ih / 4]).map(r => ({ r, wide }));
  }
  const TL = [
    ['EVACUATED', '避難率'],
    ['PERSONS', '収容人員'],
    ['SEALED', '閉鎖'],
    ['ELAPSED', '発令後経過'],
  ];
  // a readout's label: top left of its cell, English over Japanese
  const labF = (r, wide) => Math.min(r[3] * (wide ? 0.13 : 0.2), r[2] * 0.09, 22);
  function totStatic(g) {
    totRows(g).forEach(({ r, wide }, i) => {
      const [x, y, w, h] = r,
        f = labF(r, wide);
      T(TL[i][0], x, y + f * 1.1, FB(f, 900), A('a'), 'left', 'middle', 0.9);
      TS(TL[i][1], x, y + f * 2.3, FM(f * 0.8), A('a', 0.75), 0.3, 'left', 'middle');
      if (i < 3) {
        X.strokeStyle = A('a', 0.25);
        X.lineWidth = 1;
        X.beginPath();
        if (wide) {
          X.moveTo(x + w + 5, y + 4);
          X.lineTo(x + w + 5, y + h - 4);
        } else {
          X.moveTo(x, y + h - 0.5);
          X.lineTo(x + w, y + h - 0.5);
        }
        X.stroke();
      }
    });
  }

  /* ---------- one shelter's cell (into the board) ---------- */
  function cellState(s, lt) {
    const gt = gate(s, lt),
      p = persons(s, lt),
      seg = Math.min(10, Math.floor((p / s.cap) * 10 + 1e-6));
    return { gt, p, seg, ph: gt === 'closing' || gt === 'hold' ? (flip(lt, 12) ? 1 : 0) : 0 };
  }
  // a cell's parts (relative to its slot) and fonts: every cell is the same size, so worked out once a layout
  function cellGeo(g) {
    const [, , sw, shh] = g.cells[0],
      gp = Math.max(3, sw * 0.04),
      w = sw - gp * 2,
      h = shh - gp * 2,
      pd = w * 0.07,
      bw = w * 0.14,
      bx = w - pd - bw,
      lw = bx - pd * 2,
      gh = h * 0.24 - pd * 0.5;
    return {
      gp,
      w,
      h,
      pd,
      lw: Math.max(1.5, w * 0.022),
      bar: [bx, h * 0.25, bw, h * 0.45],
      pc: [pd * 0.5, h * 0.575, bx - pd, h * 0.13], // the head count's box, cleared when it changes
      gs: [pd * 0.6, h * 0.76, w - pd * 1.2, gh],
      nf: fM('第０００避難所', w - pd * 2, h * 0.15),
      ns: FB(
        Math.min(
          h * 0.32,
          fit('00', z => FB(z, 900), lw * 0.95, 999, 0.9)
        ),
        900
      ),
      pf: FT(
        Math.min(
          h * 0.11,
          fit('0,000人', z => FT(z), lw, 99)
        )
      ),
      wf: FB(
        Math.min(
          gh * 0.78,
          fit('CLOSING', z => FB(z, 900), (w - pd * 1.2) * 0.86, 99, 0.85)
        ),
        900
      ),
    };
  }
  function cellCount(s, st, ox, oy, q) {
    const sealed = st.gt === 'sealed',
      [bx, by, bw, bh] = q.bar,
      sg = bh / 10;
    T(num(st.p) + '人', ox + q.pd, oy + q.h * 0.64, q.pf, st.gt === 'open' ? A('g') : A(GK[st.gt]), 'left', 'middle');
    // the occupancy bar: ten steps, bottom up
    for (let i = 0; i < 10; i++) {
      const yy = oy + by + bh - (i + 1) * sg + 1;
      if (i < st.seg) FR(ox + bx, yy, bw, sg - 2, sealed ? A('r') : st.seg >= 10 ? A('w') : A('a'));
      else SR(ox + bx + 0.5, yy + 0.5, bw - 1, sg - 3, A('a', 0.3), 1);
    }
  }
  function cell(s, st, [sx, sy], q) {
    const x = sx + q.gp,
      y = sy + q.gp,
      { w, h, pd } = q,
      gt = st.gt,
      k = GK[gt];
    if (gt === 'white') {
      FR(x, y, w, h, A('w'));
      return;
    }
    const col = A(k),
      sealed = gt === 'sealed';
    SR(x + q.lw / 2, y + q.lw / 2, w - q.lw, h - q.lw, sealed ? col : A(k, gt === 'open' ? 0.6 : 1), q.lw);
    // the name, the big number, the head count and bar
    TS(`第${fw(pad(s.no))}避難所`, x + pd, y + h * 0.13, q.nf, sealed ? A('r') : A('a'), 0.4, 'left', 'middle');
    T(pad(s.no), x + pd, y + h * 0.4, q.ns, sealed ? A('w') : A('w', 0.92), 'left', 'middle', 0.9);
    cellCount(s, st, x, y, q);
    // the gate strip
    const [gx, gy, gw, gh] = q.gs,
      word = gt === 'open' ? 'OPEN' : gt === 'closing' ? 'CLOSING' : gt === 'hold' ? 'HOLD' : 'SEALED',
      solid = sealed || (st.ph && gt !== 'open');
    if (solid) FR(x + gx, y + gy, gw, gh, col);
    else SR(x + gx + 1, y + gy + 1, gw - 2, gh - 2, col, Math.max(1.5, gh * 0.08));
    T(word, x + gx + gw / 2, y + gy + gh * 0.54, q.wf, solid ? '#000' : col, 'center', 'middle', 0.85);
  }

  /* ---------- the map ---------- */
  const markerSolid = (gt, lt) =>
    gt === 'sealed' || gt === 'white' || ((gt === 'closing' || gt === 'hold') && flip(lt, 12));
  // a shelter's marker on the map, into the board (a square that covers the one before it)
  function marker(g, s, gt, solid) {
    const [ax, ay, aw, ah] = g.mA,
      ms = Math.max(6, Math.min(aw, ah) * 0.04),
      [x, y] = mp(g, s.mx, s.my),
      k = GK[gt],
      h = ms / 2;
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    if (solid) FR(x - h, y - h, ms, ms, A(k));
    else {
      FR(x - h, y - h, ms, ms, '#000');
      SR(x - h + 0.75, y - h + 0.75, ms - 1.5, ms - 1.5, A(k), 1.5);
    }
    T(String(s.no), x, y + ms * 0.04, g.mf, solid ? '#000' : A(k), 'center', 'middle');
    X.restore();
  }
  // what moves on the map every anime frame, drawn over the board: sirens, route chevrons, stragglers
  function mapLive(g, lt, af) {
    const [ax, ay, aw, ah] = g.mA,
      ms = Math.max(6, Math.min(aw, ah) * 0.04);
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    // siren rings: radiating outward on twos until the board is sealed
    if (lt < tAll) {
      X.strokeStyle = A('r', 0.85);
      X.lineWidth = 1.5;
      X.beginPath();
      for (const s of sirens) {
        const [x, y] = mp(g, s.x, s.y),
          st = Math.floor((af + s.ph) / 2) % 4;
        for (let q = 0; q < st; q++) {
          const r = ms * (0.9 + q * 0.55);
          X.moveTo(x + r, y);
          X.arc(x, y, r, 0, TAU);
        }
      }
      X.stroke();
    }
    // route chevrons marching into the shelters on twos while their gates are open
    X.fillStyle = A('b');
    X.beginPath();
    const cs = ms * 0.32,
      sp = ms * 1.5;
    for (const r of routes) {
      if (lt >= r.s.tc && !(r.s.hold && lt >= r.s.h0 && lt < r.s.h1)) continue;
      const P = r.pts.map(q => mp(g, q[0], q[1]));
      let off = ((Math.floor(af / 2) * sp) / 3) % sp;
      for (let i = 0; i < P.length - 1; i++) {
        const [x0, y0] = P[i],
          [x1, y1] = P[i + 1],
          L = Math.hypot(x1 - x0, y1 - y0);
        if (L < 1) continue;
        const ux = (x1 - x0) / L,
          uy = (y1 - y0) / L;
        for (let d = off; d < L - cs; d += sp) {
          const cx = x0 + ux * d,
            cy = y0 + uy * d;
          X.moveTo(cx + ux * cs, cy + uy * cs);
          X.lineTo(cx - ux * cs - uy * cs, cy - uy * cs + ux * cs);
          X.lineTo(cx - ux * cs * 0.4, cy - uy * cs * 0.4);
          X.lineTo(cx - ux * cs + uy * cs, cy - uy * cs - ux * cs);
          X.closePath();
        }
        off = (sp - ((L - off) % sp)) % sp; // the next mark carries on round the corner
      }
    }
    X.fill();
    // the stragglers walking in along their route, and a bracket round the gate held for them
    for (const s of strag) {
      if (lt < s.h0 || lt >= s.h1) continue;
      const r = routes.find(q => q.s === s),
        P = r.pts.map(q => mp(g, q[0], q[1])),
        Ls = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])),
        tot = Ls.reduce((a, b) => a + b, 0),
        u = clamp(Math.floor((lt - s.h0) * 12) / 12 / (s.h1 - s.h0 - 0.15), 0, 1);
      let d = u * tot,
        i = 0;
      while (i < Ls.length - 1 && d > Ls[i]) d -= Ls[i++];
      const f = Ls[i] ? Math.min(1, d / Ls[i]) : 0,
        x = P[i][0] + (P[i + 1][0] - P[i][0]) * f,
        y = P[i][1] + (P[i + 1][1] - P[i][1]) * f,
        q = ms * 0.45,
        [mx, my] = mp(g, s.mx, s.my);
      FR(x - q, y - q, q * 2, q * 2, flip(lt, 12) ? A('w') : A('b'));
      SR(x - q * 2, y - q * 2, q * 4, q * 4, A('b'), 1.5);
      SR(mx - ms, my - ms, ms * 2, ms * 2, A('b'), 2);
    }
    X.restore();
  }

  /* ---------- readouts (into the board, each only when it changes) ---------- */
  function totGeo(g) {
    return totRows(g).map(({ r, wide }, i) => {
      const [x, y, w, h] = r,
        f = labF(r, wide),
        // the value: under the label in a wide panel or a tall cell, right of it in a flat stacked one
        under = wide || h > w * 0.6,
        top = under ? y + f * 3.2 : y + 4,
        lx = under ? x : x + Math.max(MW(TL[i][0], FB(f, 900)) * 0.9, MW(TL[i][1], FM(f * 0.8))) + 14,
        vw = (x + w - lx - 4) * (wide ? 0.88 : 1), // a wide panel's values keep clear of their neighbours
        vh = under ? y + h - top - 6 : h - 10;
      return {
        clr: [lx, top, x + w - lx, y + h - top - 3],
        x: x + w - 4,
        cy: top + vh / 2,
        vw,
        vh,
        f:
          i === 1
            ? Math.min(vh * 0.8, vw / (6 * 0.66 + 0.2))
            : i === 3
              ? Math.min(vh * 0.5, (vw - 40) / (6 * 0.66 + 2 * 0.44))
              : FB(
                  fit(i ? '00/00' : '100.0%', z => FB(z, 900), vw, vh, 0.86),
                  900
                ),
      };
    });
  }
  function totals(g, now, done) {
    const pct = Math.min(100, (now.p / P) * 100),
      k = done ? 'g' : 'w';
    g.tg.forEach((t, i) => {
      if (i > 2) return;
      FR(...t.clr, '#000');
      if (t.vw < 20) return;
      if (i === 0) T(pct.toFixed(1) + '%', t.x, t.cy, t.f, A(k), 'right', 'middle', 0.86);
      else if (i === 1) seven(String(now.p).padStart(6, '0'), t.x, t.cy - t.f / 2, t.f, A(k), A('w', 0.06), 'right');
      else T(`${pad(now.sealed)}/${pad(n)}`, t.x, t.cy, t.f, A(now.sealed === n ? 'g' : 'r'), 'right', 'middle', 0.86);
    });
  }
  // the fourth readout: the alert tag with its lamp, and the time since the declaration
  function clockCell(g, sec, lamp, done) {
    const t = g.tg[3],
      [cx, cy, cw, ch] = t.clr,
      tg = done ? '避難完了' : '警報発令中',
      th = Math.min(t.vh * 0.34, 34),
      ty = cy + th * 0.6;
    FR(cx, cy, cw, ch, '#000');
    if (t.vw < 20) return;
    const tf = fM(tg, Math.max(20, cw - th - 16), th * 0.72),
      tw = MW(tg, tf);
    if (done) FR(t.x - tw - 12, ty - th / 2, tw + 12, th, A('g'));
    else if (lamp) FR(t.x - tw - 8 - th * 0.75, ty - th * 0.25, th * 0.5, th * 0.5, A('r'));
    TS(tg, t.x - 6, ty, tf, done ? '#000' : A('r'), 0.5, 'right', 'middle');
    const clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    T('T+', cx, cy + th * 1.3 + t.f * 0.5, FB(t.f * 0.6, 900), A('a'), 'left', 'middle');
    seven(clk, t.x, cy + th * 1.3, t.f, A('w'), 'rgba(0,0,0,0)', 'right');
  }
  // the corner: what it says at lt, as a key, and its drawing
  function cornerState(lt, af) {
    const fin = lt >= tAll,
      hs = strag.filter(s => lt >= s.h0 && lt < s.h1);
    if (fin) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (hs.length) return { mode: 'held', hs, inv: flip(lt - hs[0].h0, 5), k: 'b' };
    return { mode: lt >= T1 - CLOSE ? 'seal' : 'evac', inv: false, k: 'a', ch: Math.floor(af / 2) };
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  /* The corner: a flat colour field (amber, the held gates' colour while a gate is held, mint at the end), 避難状況
     in giant black kanji (避難完了 at the end), the English title and the district line, and the status strip at
     the foot, inverting on its state changes. The end swaps the field solid ↔ outline. The field is drawn into the
     board when its state changes, the strip on its own when only the chevrons have moved. */
  function corGeo(g, fin) {
    const [x, y, w, h] = g.cor,
      p = 12,
      narrow = w < 420,
      sh = narrow ? Math.min(h * 0.34, 230) : Math.min(h * 0.24, 70),
      sy = y + h - p - sh,
      big = fin ? '避難完了' : '避難状況',
      two = g.port, // the giant kanji: one row of four in landscape, two by two in the portrait corner
      top = y + p + 6,
      avail = sy - top - 8,
      ez = Math.min(avail * 0.16, 40),
      jz = two
        ? Math.min((w - p * 2 - 16) / 2.05, (avail - ez * 2.6) / 2.1)
        : fitK(big, z => FM(z, 900), w - p * 2 - 20, avail - ez * 2.8, 1, 'J'),
      sx = x + p,
      sw = w - p * 2;
    return { x, y, w, h, p, narrow, sh, sy, big, two, top, ez, jz, cx: x + w / 2, sx, sw };
  }
  function corner(g, b) {
    const k = b.k,
      fin = b.mode === 'fin',
      solid = !fin || b.inv,
      ink = solid ? '#000' : A(k),
      { x, y, w, h, top, ez, jz, cx, two, big, p } = corGeo(g, fin),
      en = fin ? 'ALL SHELTERS SEALED' : 'EVACUATION SHELTERS';
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    if (solid) FR(x, y, w, h, A(k, 0.72));
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 8, y + 8, w - 16, h - 16, solid ? '#000' : A(k), 1.5);
    if (two)
      [big.slice(0, 2), big.slice(2)].forEach((s2, i) =>
        TI(s2, cx, top + jz * (0.52 + i * 1.04), FM(jz, 900), ink, 'center', 'middle', 1, jz * 0.02)
      );
    else TI(big, cx, top + jz * 0.52, FM(jz, 900), ink, 'center', 'middle', 1, jz * 0.02);
    const ey = top + jz * (two ? 2.12 : 1.06) + ez * 0.7,
      ef = fitK(en, s => FB(s, 900), w - p * 2 - 20, ez, 0.86, 'E');
    TI(en, cx, ey, FB(ef, 900), ink, 'center', 'middle', 0.86);
    const sub = `CIVIL DEFENSE // DISTRICT ${pad(ward)} // AREA ${area} // SPECIAL EMERGENCY DECLARED`,
      sf = fitK(sub, s => FC(s, 700), w - p * 2 - 20, ez * 0.5, 1, 'S');
    T(sub, cx, ey + ez * 0.6 + sf * 0.8, FC(sf, 700), ink, 'center', 'middle');
    strip(g, b);
  }
  // the status strip: black with the field's colour, inverted (field colour, black type) on a held gate's flash.
  // A narrow corner (portrait) stacks it: the English in lines, the Japanese under them
  function strip(g, b) {
    const k = b.k,
      fin = b.mode === 'fin',
      solid = !fin || b.inv,
      { narrow, sh, sy, sx, sw } = corGeo(g, fin),
      inv = (b.mode === 'held' && b.inv) || !solid,
      tc = inv ? '#000' : A(k),
      chev = b.mode === 'seal' || b.mode === 'evac',
      lh = chev ? sh * (narrow ? 0.8 : 0.56) : sh;
    let lines, mj;
    if (fin) [lines, mj] = [['ALL GATES SEALED'], '全扉閉鎖'];
    else if (b.mode === 'held')
      [lines, mj] = [
        [`GATE${b.hs.length > 1 ? 'S' : ''} No.${b.hs.map(s => pad(s.no)).join(', ')} HELD`, 'STRAGGLERS INBOUND'],
        '扉保持',
      ];
    else if (b.mode === 'seal') [lines, mj] = [['SEALING SHELTER GATES'], '閉鎖作業中'];
    else [lines, mj] = [['EVACUATION IN PROGRESS'], '避難誘導中'];
    FR(sx, sy, sw, sh, inv ? A(k) : '#000');
    if (narrow) {
      const rows = [...lines, mj],
        rh = lh / (rows.length + 0.4);
      rows.forEach((r, i) => {
        const ry = sy + rh * (i + 0.7);
        if (i === rows.length - 1) TI(r, sx + sw / 2, ry, fM(r, sw * 0.8, rh * 0.8), tc, 'center', 'middle', 1, 0.8);
        else
          TI(
            r,
            sx + sw / 2,
            ry,
            FB(
              fitK(r, z => FB(z, 900), sw * 0.9, rh * 0.62, 0.86, 'N' + i),
              900
            ),
            tc,
            'center',
            'middle',
            0.86
          );
      });
    } else {
      const m = lines.join(' // '),
        jf = fM(mj, sw * 0.3, lh * 0.56),
        jw = MW(mj, jf),
        fs = fitK(m, z => FB(z, 900), sw - jw - 30, lh * 0.5, 0.86, 'B' + b.mode),
        tw = MW(m, FB(fs, 900)) * 0.86,
        x0 = sx + (sw - tw - jw - 14) / 2;
      TI(m, x0, sy + lh * 0.54, FB(fs, 900), tc, 'left', 'middle', 0.86);
      TI(mj, x0 + tw + 14, sy + lh * 0.54, jf, tc, 'left', 'middle', 1, 0.8);
    }
    // the people moving: chevrons marching right on twos
    if (chev) chevrons(sx + 8, sy + lh, sw - 16, sh - lh - 6, A(k, 0.85), b.ch * 6, 1);
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  // run f when what part `id` shows (key) has changed since it was last drawn into the board
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tAll + 2.6,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('siren', lt >= 0.25, () => sfx('klaxon'));
      for (const s of sh) once('s' + s.no, lt >= s.ts, () => chatS('lock'));
      for (const s of strag) {
        once('h' + s.no, lt >= s.h0, () => sfx('radio'));
        s.arr.forEach(([t], i) => once(`a${s.no}.${i}`, lt >= t, () => chatS('blip', 2600)));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      /* The board holds everything that changes on the anime-frame grid or slower: the frames and the map, drawn
         once a size; the cells, map markers, totals, clock and corner, each drawn into it again only when what it
         shows has changed (a cell's head count and bar on their own, the whole cell when its gate changes). */
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port));
            drawStatic(g, dw, dh);
            g.cq = cellGeo(g);
            g.tg = totGeo(g);
            g.mf = FB(Math.max(6, Math.min(g.mA[2], g.mA[3]) * 0.04) * 0.62, 900);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            q = g.cq,
            done = lt >= tAll;
          sh.forEach((s, i) => {
            const st = cellState(s, lt),
              r = g.cells[i];
            dirty('c' + i, `${st.gt}|${st.ph}`, () => {
              FR(r[0], r[1], r[2], r[3], '#000');
              cell(s, st, r, q);
              board.ck['n' + i] = `${st.p}|${st.seg}`;
            });
            dirty('n' + i, `${st.p}|${st.seg}`, () => {
              const ox = r[0] + q.gp,
                oy = r[1] + q.gp,
                [bx, by, bw, bh] = q.bar;
              FR(ox + q.pc[0], oy + q.pc[1], q.pc[2], q.pc[3], '#000');
              FR(ox + bx - 1, oy + by - 1, bw + 2, bh + 2, '#000');
              cellCount(s, st, ox, oy, q);
            });
            const gt = gate(s, lt),
              so = markerSolid(gt, lt);
            dirty('m' + i, `${gt}|${so}`, () => marker(g, s, gt, so));
          });
          const now = {
            p: sh.reduce((a, s) => a + persons(s, lt), 0),
            sealed: sh.reduce((a, s) => a + (lt >= s.ts ? 1 : 0), 0),
          };
          dirty('tot', `${now.p}|${now.sealed}|${done}`, () => totals(g, now, done));
          const sec = clk0 + Math.floor(af / 24),
            lamp = flip(lt, 3);
          dirty('hd', `${sec}|${lamp}|${done}`, () => clockCell(g, sec, lamp, done));
          const b = cornerState(lt, af),
            bk = `${b.mode}|${b.inv}|${b.hs ? b.hs.length : 0}`;
          dirty('cor', bk, () => {
            corner(g, b);
            board.ck.st = `${bk}|${b.ch}`;
          });
          dirty('st', `${bk}|${b.ch}`, () => strip(g, b));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      mapLive(board.g, lt, af);
      X.restore();
    },
  });
});
