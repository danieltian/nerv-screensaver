import { H, VM, W, X, retarget } from '../core/canvas.js';
import { A, CEL, E } from '../core/era.js';
import { R, chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, sm } from '../core/util.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, brackets, flickered, lbox, mbox, ruler, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Thermal imaging (熱画像監視). Not in the reference videos: an original screen in the monitors' vocabulary.
   A fixed infrared camera looks across invented country from a height: a cold sky, a far ridge, the near hills with
   a few buildings (warm windows, a roof unit, a stack and its plume), a transformer yard, a road running off to the
   horizon and a parked car, all in a stepped false-colour palette of 12 flat bands. An unidentified heat source, an
   irregular blob of hot bands made of three merging lumps (no creature shape), comes on toward the camera in held
   steps of 6 anime frames, leaving warmed ground behind it; a tracking box follows it two anime frames late.
   Layout (2026-12-11 redesign, "overlay cards"): the picture fills the whole screen, edge to edge, and the rest
   floats over it as framed cards in its four corners: MAX / MIN / SPOT readouts (top left), the camera's card with
   its clock and settings (palette, range, emissivity, distance, bearing; top right), the histogram of the bands
   (bottom left) and the band scale laid flat with its OVER swatch and SPOT pointer (bottom right). The camera's own
   marks (time code, azimuth and elevation rulers, reticle, measuring window) sit in the clear picture between them.
   The status is a ticker along the top edge after the 熱画像監視 THERMAL ident: one cell a step, the steps passed
   left behind it, the step under way opened wide and lit, the ones to come blank.
   The arc: SCANNING, the source is found (the box flashes on), a NUC shutter blanks the picture for 3 anime frames,
   the palette switches with a hard cut (IRON ↔ RAINBOW, or WHITE HOT), then one of two endings (?v=over|lock):
   - over (55 %): the source heats, the camera re-ranges (-10…60 → -10…120 °C, a hard cut that drops the landscape
     into the bottom bands), and the source runs off the top of the scale: its core swaps saturation colour ↔ black
     at 3 Hz, MAX and SPOT read ---.-, and OVER RANGE / 測定限界突破 swaps at 2.5 Hz in the ticker and cuts in as a
     plate across the sky;
   - lock: the source halts, the box closes on it in three steps and turns red: SOURCE LOCKED / 熱源捕捉.
   The picture is a scalar field rendered into a small image (≈2 CSS px a cell): the landscape once per size, the
   source composited once per step, the palette mapping redone on twos (the band edges boil a little, like a cel's
   line boil). Everything static, the card frames, labels, rulers and reticle, is drawn once per size into a
   transparent layer laid over the picture. */
const AF = 1 / 24,
  DUR = 11,
  STEP = 6 * AF, // the source moves in held steps of 6 anime frames
  NB = 12, // palette bands
  HOR = 0.4, // horizon, as a fraction of the picture's height
  LO = -10,
  HI0 = 60,
  HI1 = 120;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) =>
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

const GREY = Array.from({ length: NB }, (_, i) => {
  const v = Math.round(10 + (i / (NB - 1)) * 240)
    .toString(16)
    .padStart(2, '0');
  return '#' + v + v + v;
});
// stepped false-colour palettes, coldest first; `ov` is the saturation colour above the range and its off cel
const PALS = [
  {
    en: 'IRON',
    jp: '鉄',
    cols: [
      '#07030f',
      '#1d0a3c',
      '#3b0c66',
      '#62118a',
      '#8c1b86',
      '#b62c62',
      '#d6453a',
      '#ea6b1e',
      '#f5981b',
      '#fbc43c',
      '#fde480',
      '#fffbea',
    ],
    ov: ['#3cffd8', '#000000'],
  },
  {
    en: 'RAINBOW',
    jp: '虹',
    cols: [
      '#04041a',
      '#0d1680',
      '#1438d0',
      '#1a7aee',
      '#18c0e0',
      '#1fd48c',
      '#5ae030',
      '#c8ec20',
      '#fcd418',
      '#f89018',
      '#ee3e18',
      '#fff4f0',
    ],
    ov: ['#ff3cf0', '#000000'],
  },
  { en: 'WHITE HOT', jp: '白熱', cols: GREY, ov: ['#ff2a14', '#000000'] },
];
const u32 = h =>
  ((255 << 24) |
    (parseInt(h.slice(5, 7), 16) << 16) |
    (parseInt(h.slice(3, 5), 16) << 8) |
    parseInt(h.slice(1, 3), 16)) >>>
  0;
for (const p of PALS) {
  p.lut = new Uint32Array(p.cols.map(u32));
  p.ovl = p.ov.map(u32);
}

/* The design space: the scale is set as on the other boards (900 units on the short side, the long side following
   the window's shape, clamped), but the picture is full-bleed: the space starts at the canvas's top-left corner and
   runs FW × FH units to its far corner, so the cards keep one size and sit in the corners at any shape. X.restore()
   after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.scale(s, s);
  return [W / s, H / s, port];
}
/* The ticker across the top, the four corner cards, and where the camera's own marks go in the clear picture
   between them (tc time code, live tag, az ruler [x0, x1, y], el ruler [x, y, len], foot labels [x0, x1, y],
   call the callout's corners [x0, x1, y], note the notices, plate the OVER RANGE plate's centre line). */
function layout(FW, FH, port) {
  const M = 22,
    G = 16;
  if (!port) {
    const TK = 64,
      top = TK + 18,
      rd = [M, top, 300, 282],
      cam = [FW - M - 340, top, 340, 282],
      hist = [M, FH - M - 204, 340, 204],
      scale = [FW - M - 440, FH - M - 204, 440, 204],
      x0 = rd[0] + rd[2] + 30,
      x1 = cam[0] - 30,
      ey = rd[1] + rd[3] + 46;
    return {
      port,
      full: [0, 0, FW, FH],
      tick: [0, 0, FW, TK],
      rd,
      cam,
      hist,
      scale,
      tc: [x0, top + 16],
      live: [x1, top + 2],
      note: [x1, top + 38],
      az: [x0 + 10, x1 - 10, top + 84],
      el: [M + 66, ey, hist[1] - 46 - ey],
      foot: [hist[0] + hist[2] + 26, scale[0] - 26, FH - M - 30],
      call: [x0, x1, top + 134],
      plate: FH * 0.36,
      lf: 19,
      fs: 15,
      TB: 28,
      ps: 1,
    };
  }
  const TK = 132,
    top = TK + 16,
    cw = (FW - 2 * M - G) / 2,
    ch = clamp(FH * 0.2, 290, 340),
    bh = clamp(FH * 0.13, 214, 252),
    rd = [M, top, cw, ch],
    cam = [M + cw + G, top, cw, ch],
    hist = [M, FH - M - bh, cw, bh],
    scale = [M + cw + G, FH - M - bh, cw, bh],
    y0 = top + ch + 22,
    lf = 24,
    fy = hist[1] - 16 - lf * 1.45,
    ey = y0 + 190,
    el = Math.min(fy - 50 - ey, FH * 0.3);
  return {
    port,
    full: [0, 0, FW, FH],
    tick: [0, 0, FW, TK],
    rd,
    cam,
    hist,
    scale,
    tc: [M + 6, y0 + 20],
    live: [FW - M - 6, y0 + 2],
    note: [FW - M - 6, y0 + 46],
    az: [M + 50, FW - M - 50, y0 + 112],
    el: [M + 80, ey + (fy - 50 - ey - el) / 2, el],
    foot: [M + 6, FW - M - 6, fy],
    call: [M + 110, FW - M - 10, y0 + 156],
    plate: y0 + 150,
    lf,
    fs: 20,
    TB: 36,
    ps: 1.3,
  };
}
// the ticker's parts: the ident (熱画像監視 plate and THERMAL), the step cells, the step counter; two rows upright
function tickGeo(Lo) {
  const [, , w, h] = Lo.tick,
    M = 22;
  if (!Lo.port) {
    const iw = 418;
    return { id: [M, 8, iw, h - 18], cells: [M + iw + 18, 8, w - 2 * M - iw - 18 - 104, h - 18], cnt: [w - M, h / 2] };
  }
  return { id: [M, 10, 560, 58], cells: [M, 80, w - 2 * M, h - 92], cnt: [w - M, 39] };
}

// seven-segment number with '-' and '.' (seven() has neither); returns the width
function segNum(s, x, y, h, on, al = 'right') {
  const dw = h * 0.52,
    sp = h * 0.14,
    gp = h * 0.26,
    off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07);
  let w = 0;
  for (const c of s) w += c === '.' ? gp : dw + sp;
  w -= sp;
  let px = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  for (const c of s) {
    if (c === '.') {
      FR(px + gp * 0.2, y + h * 0.88, h * 0.12, h * 0.12, on);
      px += gp;
      continue;
    }
    if (c === '-') {
      X.fillStyle = on;
      X.beginPath();
      X.moveTo(px + dw * 0.16 + h * 0.05, y + h * 0.45);
      X.lineTo(px + dw * 0.86 + h * 0.05, y + h * 0.45);
      X.lineTo(px + dw * 0.84 + h * 0.04, y + h * 0.55);
      X.lineTo(px + dw * 0.14 + h * 0.04, y + h * 0.55);
      X.closePath();
      X.fill();
    } else if (c !== ' ') seven(c, px, y, h, on, off);
    px += dw + sp;
  }
  return w;
}
// a temperature as the readouts show it: sign or a leading zero, three places and one decimal ("057.4", "-08.2")
const tfmt = v => (v < 0 ? '-' + pad(Math.min(99.9, -v).toFixed(1), 4) : pad(Math.min(999.9, v).toFixed(1), 5));

EV('thermal', { tv: 1.2, eoe: 1, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    over = pin === 'over' || (pin !== 'lock' && chance(0.55)),
    [pA, pB] = pick([
      [0, 1],
      [0, 1],
      [1, 0],
      [1, 0],
      [0, 2],
      [2, 1],
      [1, 2],
    ]).map(i => PALS[i]),
    cam = 'IR-' + pad(ri(2, 19)),
    post = pick(['第3監視所', '外周 北', '第7区画', '第2観測点', '外輪 西']),
    az0 = rr(20, 330),
    hh = ri(0, 23),
    mm = ri(0, 59),
    tDet = rr(1.1, 1.5), // the source is found
    tNuc = Math.ceil((tDet + rr(0.9, 1.2)) * 12) / 12, // the shutter closes for 4 anime frames (on twos)
    tPal = tNuc + rr(0.9, 1.3), // palette switch
    tAR = over ? tPal + rr(1.4, 1.8) : 99, // auto range
    tOV = over ? tAR + rr(2.0, 2.4) : 99, // off the scale
    tLk = over ? 99 : tPal + rr(3.1, 3.6), // locked
    tpL = rr(54.5, 58.5),
    emis = rr(0.94, 0.98).toFixed(2);
  const tpAt = t => {
    if (t < tDet) return 35.2 + 2.2 * (t / tDet);
    if (over) {
      if (t < tAR) return 37.4 + (57.5 - 37.4) * ((t - tDet) / (tAR - tDet)) ** 1.4;
      // after the re-range it runs away: 57.5 → 120 by tOV and on off the top
      return 57.5 * (HI1 / 57.5) ** ((t - tAR) / (tOV - tAR));
    }
    return t < tLk ? 37.4 + (tpL - 37.4) * sm(clamp((t - tDet) / (tLk - tDet), 0, 1)) : tpL;
  };

  /* ---------- the landscape: value noise from one random grid (fast enough to fill a picture per size) ---------- */
  const grid = Float32Array.from({ length: 64 * 64 }, () => R() * 2 - 1),
    gnz = (x, y) => {
      const xi = Math.floor(x),
        yi = Math.floor(y),
        fx = x - xi,
        fy = y - yi,
        sx = fx * fx * (3 - 2 * fx),
        sy = fy * fy * (3 - 2 * fy),
        i0 = xi & 63,
        i1 = (xi + 1) & 63,
        j0 = (yi & 63) << 6,
        j1 = ((yi + 1) & 63) << 6,
        a = grid[i0 + j0],
        b = grid[i1 + j0],
        c = grid[i0 + j1],
        d = grid[i1 + j1];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    },
    cellv = (i, j) => grid[(i & 63) + ((j & 63) << 6)],
    ridge1 = x => HOR - 0.05 - 0.07 * (0.5 + 0.5 * gnz(x * 2.4 + 11, 3.5)) - 0.02 * gnz(x * 9 + 40, 7.5),
    ridge2 = x => HOR + 0.035 - 0.04 * (0.5 + 0.5 * gnz(x * 3.3 + 27, 13.5)) - 0.008 * gnz(x * 16 + 5, 21.5),
    xv = rr(-0.35, 0.35), // the road's vanishing point
    g0 = rr(-0.5, 0.5) * (chance(0.5) ? 1 : 0.3),
    RDW = 0.22;
  // buildings on the near hills, in world units (the picture's height is 1, x is 0 at its centre)
  const blds = [];
  for (let n = ri(5, 8), tries = 0; blds.length < n && tries < 60; tries++) {
    const w = rr(0.05, 0.14),
      x = rr(-1.15, 1.15 - w);
    if (blds.some(b => x < b.x + b.w + 0.02 && x + w > b.x - 0.02)) continue;
    const h = rr(0.04, 0.15),
      nc = Math.max(2, Math.round(w / 0.019)),
      nr = Math.max(2, Math.round(h / 0.026));
    blds.push({
      x,
      w,
      h,
      nc,
      nr,
      wall: rr(12, 16),
      roof: rr(17, 21),
      win: rr(27, 34),
      lit: Array.from({ length: nc * nr }, () => R() < 0.55),
      unit: chance(0.45) ? rr(0.15, 0.7) : -1,
    });
  }
  const stack = chance(0.65) ? { x: rr(-0.9, 0.9), h: rr(0.12, 0.17), wind: chance(0.5) ? 1 : -1 } : null,
    yard = { x: rr(-0.8, 0.5), v: HOR + rr(0.15, 0.22) },
    car = { v: rr(0.64, 0.8), side: chance(0.5) ? 1 : -1 };

  function buildBase(rw, rh, asp) {
    const n = rw * rh,
      base = new Float32Array(n),
      y1 = new Float32Array(rw),
      y2 = new Float32Array(rw),
      wx = i => ((i + 0.5) / rw - 0.5) * asp;
    for (let i = 0; i < rw; i++) {
      y1[i] = ridge1(wx(i));
      y2[i] = ridge2(wx(i));
    }
    for (let j = 0; j < rh; j++) {
      const v = (j + 0.5) / rh,
        zg = 1 / Math.max(0.012, v - HOR + 0.03);
      for (let i = 0; i < rw; i++) {
        const x = wx(i);
        let t;
        if (v < y1[i]) {
          // sky: coldest overhead, a little warmer at the horizon, with cool banks of cloud
          const q = v / y1[i];
          t = -9 + 11 * q * q + 2.6 * gnz(x * 2.2 + 3, v * 7 + 1);
        } else if (v < y2[i]) t = 3 + 5 * ((v - y1[i]) / Math.max(0.01, y2[i] - y1[i])) + 1.6 * gnz(x * 16, v * 16);
        else {
          // ground: fields in perspective, warming toward the camera; the road holds the day's heat
          const gx = (x - xv) * zg,
            g = (v - y2[i]) / (1 - y2[i]),
            rd = Math.abs(gx - g0);
          if (rd < RDW) t = rd < 0.018 && Math.floor(zg * 0.9) % 2 ? 19 : 27 + 0.8 * gnz(gx * 8, zg * 8);
          else
            t = 9 + 14 * g + 2.6 * cellv(Math.floor(gx * 1.1 + 100), Math.floor(zg * 0.7)) + 1.2 * gnz(gx * 3, zg * 3);
        }
        base[j * rw + i] = t;
      }
    }
    // a world rectangle, f(t, u, w) with u, w across it 0–1
    const put = (x0, x1, v0, v1, f) => {
      const i0 = Math.max(0, Math.floor((x0 / asp + 0.5) * rw)),
        i1 = Math.min(rw, Math.ceil((x1 / asp + 0.5) * rw)),
        j0 = Math.max(0, Math.floor(v0 * rh)),
        j1 = Math.min(rh, Math.ceil(v1 * rh));
      for (let j = j0; j < j1; j++)
        for (let i = i0; i < i1; i++) {
          const k = j * rw + i;
          base[k] = f(base[k], (wx(i) - x0) / (x1 - x0), ((j + 0.5) / rh - v0) / (v1 - v0));
        }
    };
    const fr = q => q - Math.floor(q);
    for (const b of blds) {
      let vb = 0;
      for (let q = 0; q <= 6; q++) vb = Math.max(vb, ridge2(b.x + (b.w * q) / 6));
      vb += 0.012;
      put(b.x, b.x + b.w, vb - b.h, vb, (t, u, w) => {
        if (w < 0.06) return b.roof;
        const cu = u * b.nc,
          cw = ((w - 0.12) / 0.84) * b.nr;
        if (cw >= 0 && cw < b.nr && fr(cu) > 0.28 && fr(cu) < 0.72 && fr(cw) > 0.3 && fr(cw) < 0.72)
          return b.lit[(cu | 0) + (cw | 0) * b.nc] ? b.win : b.wall + 1.5;
        return b.wall;
      });
      if (b.unit >= 0) put(b.x + b.w * b.unit, b.x + b.w * (b.unit + 0.22), vb - b.h - 0.014, vb - b.h, () => 41);
    }
    if (stack) {
      const vb = ridge2(stack.x) + 0.01,
        top = vb - stack.h;
      // the plume: puffs drifting off downwind, each cooler; only over the sky
      for (let k = 4; k >= 0; k--) {
        const cx = stack.x + stack.wind * k * 0.04,
          cy = top - 0.02 - k * 0.022,
          r = 0.018 + k * 0.009,
          warm = 13 - k * 2.6;
        put(cx - r, cx + r, cy - r * 0.7, cy + r * 0.7, (t, u, w) => {
          const d = (u - 0.5) ** 2 * 4 + (w - 0.5) ** 2 * 4;
          return d < 1 ? Math.max(t, -1 + warm * (1 - d)) : t;
        });
      }
      put(stack.x - 0.007, stack.x + 0.007, top, vb, (t, u, w) => (w < 0.07 ? 44 : 24));
    }
    // the transformer yard: three boxes, the bushings hottest
    for (let k = 0; k < 3; k++) {
      const x0 = yard.x + k * 0.036;
      put(x0, x0 + 0.024, yard.v - 0.03, yard.v, (t, u, w) =>
        w < 0.18 && (u < 0.3 || u > 0.7) ? 49.5 + k * 0.4 : 44 + k
      );
    }
    // a car parked on the road, its engine still warm
    {
      const zg = 1 / (car.v - HOR + 0.03),
        cx = xv + (g0 + car.side * RDW * 0.5) / zg,
        hw = (RDW * 0.36) / zg;
      put(cx - hw, cx + hw, car.v - hw * 0.9, car.v, (t, u, w) => (w > 0.55 ? 38 : w < 0.25 ? 21 : 24));
    }
    let mn = 1e9,
      mx = -1e9;
    for (let k = 0; k < n; k++) {
      const t = base[k];
      if (t < mn) mn = t;
      if (t > mx) mx = t;
    }
    return { base, mn, mx };
  }

  /* ---------- the source, step by step ---------- */
  const NS = Math.ceil(DUR / STEP) + 2,
    dir = chance(0.5) ? 1 : -1,
    xs = dir * rr(0.72, 0.88),
    xe = dir * rr(-0.25, 0.15),
    ys = HOR + rr(0.1, 0.14),
    ye = HOR + rr(0.3, 0.38),
    path = [];
  {
    let jx = 0,
      jy = 0,
      p1 = rr(0, 6),
      p2 = rr(0, 6),
      p3 = rr(0, 6),
      b1 = rr(0, 6),
      b2 = rr(0, 6);
    for (let k = 0; k < NS; k++) {
      const t = k * STEP;
      if (!over && t >= tLk && path.length) {
        path.push(path[path.length - 1]);
        continue;
      }
      const u = clamp(t / (over ? DUR + 1 : tLk), 0, 1);
      jx = clamp(jx + (R() - 0.5) * 0.06, -0.07, 0.07);
      jy = clamp(jy + (R() - 0.5) * 0.016, -0.015, 0.015);
      p1 += rr(-0.6, 0.6);
      p2 += rr(-0.7, 0.7);
      p3 += rr(-0.5, 0.5);
      b1 += rr(-0.5, 0.5);
      b2 += rr(-0.6, 0.6);
      const tp = tpAt(t);
      path.push({
        xn: xs + (xe - xs) * u + jx,
        y: ys + (ye - ys) * u ** 1.2 + jy,
        r: (0.04 + 0.034 * u) * (1 + clamp((tp - HI1) / 500, 0, 0.3)),
        tp,
        a1: rr(0.18, 0.3),
        a2: rr(0.08, 0.16),
        a3: rr(0.06, 0.12),
        p1,
        p2,
        p3,
        b1,
        b2,
      });
    }
  }
  const stepAt = lt => Math.min(NS - 1, Math.max(0, Math.floor(lt / STEP))),
    worldX = (xn, asp) => xn * Math.min(asp, 1.9) * 0.5 * 0.82;

  /* ---------- the picture ---------- */
  let F = null;
  function field(fw, fh) {
    // the sensor's resolution follows the whole screen's scale, not the view's: a close-up (the canvas holding part
    // of the screen, magnified VM[0] / (width / W) times: core/canvas.js) shows the same picture, magnified
    const k = X.getTransform().a * (X.canvas.width / W / VM[0]);
    let rw = Math.max(32, Math.round((fw * k) / 2.2)),
      rh = Math.max(18, Math.round((fh * k) / 2.2));
    // (the picture is full-bleed, so the cap is higher than when it was a window on the board)
    if (rw * rh > 280000) {
      const s = Math.sqrt(280000 / (rw * rh));
      rw = Math.round(rw * s);
      rh = Math.round(rh * s);
    }
    const key = rw + 'x' + rh;
    if (F && F.key === key) return F;
    const asp = fw / fh,
      n = rw * rh,
      { base, mn, mx } = buildBase(rw, rh, asp),
      cv = document.createElement('canvas');
    cv.width = rw;
    cv.height = rh;
    const g = cv.getContext('2d'),
      img = g.createImageData(rw, rh),
      // the sensor's boil: a smooth noise field, read at four offsets (one per drawing on twos)
      nw = rw + 64,
      noise = new Float32Array(nw * (rh + 32));
    for (let j = 0; j < rh + 32; j++)
      for (let i = 0; i < nw; i++) noise[j * nw + i] = 0.45 * gnz(i * 0.16 + 7, j * 0.16 + 3);
    F = {
      key,
      rw,
      rh,
      asp,
      n,
      base,
      mn,
      mx,
      comp: new Float32Array(n),
      cv,
      g,
      img,
      px: new Uint32Array(img.data.buffer),
      noise,
      nw,
      hist: new Uint32Array(NB + 1),
      ck: -1,
      pk: '',
    };
    return F;
  }
  // one lump of the source: an irregular radial bump (angular harmonics), its hot core drawn over what is there
  function lump(cx, cy, r, tp, tA, s, ph) {
    const { rw, rh, asp, comp } = F,
      px = (cx / asp + 0.5) * rw,
      py = cy * rh,
      pr = Math.max(1.5, r * rh),
      ext = 1.25 * (1 + s.a1 + s.a2 + s.a3) * pr,
      i0 = Math.max(0, Math.floor(px - ext)),
      i1 = Math.min(rw, Math.ceil(px + ext)),
      j0 = Math.max(0, Math.floor(py - ext)),
      j1 = Math.min(rh, Math.ceil(py + ext));
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const dx = (i + 0.5 - px) / pr,
          dy = (j + 0.5 - py) / pr,
          d2 = dx * dx + dy * dy;
        if (d2 * pr * pr > ext * ext) continue;
        const a = Math.atan2(dy, dx),
          m = 1 + s.a1 * Math.sin(3 * a + s.p1 + ph) + s.a2 * Math.sin(5 * a + s.p2) + s.a3 * Math.sin(2 * a + s.p3),
          d = Math.sqrt(d2) / m;
        if (d >= 1.25) continue;
        const q = 1 - d * d * 0.64,
          f = q * q * (1 + 0.1 * gnz(dx * 2.2 + s.p1 * 3, dy * 2.2 + s.p2 * 3)),
          t = tA + (tp - tA) * f,
          k = j * rw + i;
        if (t > comp[k]) comp[k] = t;
      }
  }
  // a plain round warm patch (warmed ground, the heat around a very hot core)
  function patch(cx, cy, r, tp, tA) {
    const { rw, rh, asp, comp } = F,
      px = (cx / asp + 0.5) * rw,
      py = cy * rh,
      pr = Math.max(1.5, r * rh),
      i0 = Math.max(0, Math.floor(px - pr)),
      i1 = Math.min(rw, Math.ceil(px + pr)),
      j0 = Math.max(0, Math.floor(py - pr * 0.6)),
      j1 = Math.min(rh, Math.ceil(py + pr * 0.6));
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const dx = (i + 0.5 - px) / pr,
          dy = (j + 0.5 - py) / (pr * 0.6),
          d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const t = tA + (tp - tA) * (1 - d2),
          k = j * rw + i;
        if (t > comp[k]) comp[k] = t;
      }
  }
  function composite(k) {
    if (F.ck === k) return;
    F.ck = k;
    F.comp.set(F.base);
    const asp = F.asp,
      s = path[k];
    // the ground it has crossed stays warm for a while
    for (let a = Math.min(k, 8); a >= 1; a--) {
      const o = path[k - a];
      if (o === s) continue;
      patch(worldX(o.xn, asp), o.y + o.r * 0.4, o.r * 1.1, 16 + Math.min(22, (o.tp - 15) * 0.3) * 0.82 ** a, 10);
    }
    const x = worldX(s.xn, asp),
      y = s.y,
      r = s.r;
    if (s.tp > 60) patch(x, y, r * 3, 15 + Math.min(40, (s.tp - 15) * 0.16), 8); // heat bloom round a very hot core
    lump(x, y, r, s.tp, 14, s, 0);
    lump(x + Math.cos(s.b1) * r * 0.95, y + Math.sin(s.b1) * r * 0.5, r * 0.6, 15 + (s.tp - 15) * 0.8, 14, s, 1.7);
    lump(x + Math.cos(s.b2) * r * 1.0, y + Math.sin(s.b2) * r * 0.55, r * 0.45, 15 + (s.tp - 15) * 0.68, 14, s, 3.1);
  }
  // temperatures to palette bands, with the boil; the histogram on the way
  function paint(pal, hi, ovOn, ph) {
    const { comp, noise, nw, rw, rh, px, hist } = F,
      lut = pal.lut,
      kq = NB / (hi - LO),
      ovC = pal.ovl[ovOn ? 0 : 1],
      ox = [0, 37, 13, 51][ph & 3],
      oy = [0, 11, 29, 5][ph & 3];
    hist.fill(0);
    for (let j = 0; j < rh; j++) {
      const r0 = j * rw,
        n0 = (j + oy) * nw + ox;
      for (let i = 0; i < rw; i++) {
        const b = Math.floor((comp[r0 + i] + noise[n0 + i] - LO) * kq);
        if (b >= NB) {
          px[r0 + i] = ovC;
          hist[NB]++;
        } else {
          const c = b < 0 ? 0 : b;
          px[r0 + i] = lut[c];
          hist[c]++;
        }
      }
    }
    F.g.putImageData(F.img, 0, 0);
  }

  /* ---------- static layer: everything that does not move, laid over the picture ---------- */
  let lay = null,
    layKey = '';
  function staticLayer(Lo) {
    const c = X.canvas,
      m = X.getTransform(),
      key = [c.width, c.height, W, H, E.id, m.a, m.e, m.f, fontKey()].join('|');
    if (lay && key === layKey) return lay;
    lay ||= document.createElement('canvas');
    if (lay.width !== c.width || lay.height !== c.height) {
      lay.width = c.width;
      lay.height = c.height;
    }
    const g = lay.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, lay.width, lay.height);
    g.setTransform(m);
    const back = retarget(g, W, H);
    try {
      drawStatic(Lo);
    } finally {
      back();
    }
    layKey = key;
    return lay;
  }
  const WC = '#fff8ee'; // the camera's own marks
  // a floating card: a hard shadow, the dark body, the frame, a solid tab with the English name, the Japanese after it
  function card([x, y, w, h], en, jp, TB) {
    const ac = A('a');
    FR(x + 7, y + 7, w, h, 'rgba(0,0,0,.55)');
    FR(x, y, w, h, 'rgba(4,2,0,.86)');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, ac, 3);
    const ef = fB(en, w * 0.6, TB * 0.64, 900, 0.9),
      tw = MW(en, ef) * 0.9 + 26;
    FR(x, y, tw, TB, ac);
    T(en, x + 13, y + TB * 0.55, ef, '#000', 'left', 'middle', 0.9);
    if (jp) TS(jp, x + tw + 12, y + TB * 0.55, fM(jp, w - tw - 24, TB * 0.6), ac, 0.4, 'left', 'middle');
    FR(x, y + TB, w, 2, ac);
  }
  // the cards' insides
  const rdRows = Lo => {
      const [x, y, w, h] = Lo.rd,
        y0 = y + Lo.TB + 4,
        rh = (h - Lo.TB - 8) / 3;
      return [0, 1, 2].map(i => [x + 12, y0 + i * rh, w - 24, rh]);
    },
    rdCell = ([x, y, w, h], ps) => {
      const lw = Math.min(w * 0.36, 128),
        lh = Math.min(h * 0.32, 30 * ps),
        dh = Math.min(h * 0.6, (w - lw - 30 * ps) / 2.9);
      return { lw, lh, dh, vx: x + w - 26 * ps, vy: y + (h - dh) / 2 + h * 0.04 };
    },
    camGeo = Lo => {
      const [x, y, w, h] = Lo.cam,
        ps = Lo.ps,
        kh = 42 * ps,
        fh = 24 * ps,
        y0 = y + Lo.TB + 6,
        ry = y0 + kh + 4;
      return { x, y, w, h, kh, y0, ry, rh: (y + h - fh - 6 - ry) / 5, fy: y + h - fh / 2 - 6, fh };
    },
    histGeo = Lo => {
      const [x, y, w, h] = Lo.hist,
        ps = Lo.ps;
      return { gx: x + 16, gy: y + Lo.TB + 14, gw: w - 32, gh: h - Lo.TB - 14 - 34 * ps };
    },
    scaleGeo = Lo => {
      const [x, y, w, h] = Lo.scale,
        ps = Lo.ps,
        px = x + 18,
        pw = w - 36,
        ow = pw / (NB + 1.6),
        bw = (pw - ow - 10) / NB,
        by = y + Lo.TB + 40 * ps,
        bh = Math.min(48 * ps, h - Lo.TB - 40 * ps - 66 * ps);
      return { px, pw, ow, bw, by, bh, ox: px + NB * bw + 10, ly: y + h - 20 * ps };
    };
  const RD = [
    ['MAX', '最高温度'],
    ['MIN', '最低温度'],
    ['SPOT', '測定点'],
  ];
  function drawStatic(Lo) {
    const ac = A('a'),
      { TB, ps, lf, fs } = Lo,
      FW = Lo.full[2],
      FH = Lo.full[3];
    /* the camera's own marks, in the clear picture between the cards */
    {
      const cx = FW / 2,
        cy = FH / 2;
      // azimuth along the top, elevation down the left
      const [a0, a1, ay] = Lo.az;
      ruler(a0, ay, a1 - a0, false, 20, WC, i => pad(Math.round(az0 + (i - 2) * 6 + 360) % 360, 3), fs);
      const [ex, ey, el] = Lo.el;
      ruler(ex, ey, el, true, 16, WC, i => String((2 - i) * 3), fs, 4);
      // the reticle: a broken cross with a centre ring
      X.strokeStyle = WC;
      X.lineWidth = 2;
      const a = 16 * ps,
        b = 58 * ps;
      L(cx - b, cy, cx - a, cy);
      L(cx + a, cy, cx + b, cy);
      L(cx, cy - b, cx, cy - a);
      L(cx, cy + a, cx, cy + b);
      X.beginPath();
      X.arc(cx, cy, a * 0.4, 0, Math.PI * 2);
      X.stroke();
      for (const k of [-1, 1]) {
        L(cx + k * b * 1.6, cy - a * 0.5, cx + k * b * 1.6, cy + a * 0.5);
        L(cx - a * 0.5, cy + k * b * 1.6, cx + a * 0.5, cy + k * b * 1.6);
      }
      const [f0, f1, fy] = Lo.foot;
      lbox(cam + '  ' + 'CH-A', f0, fy, lf, WC);
      lbox('FOV 24.0°  GAIN AUTO', f1, fy, lf, WC, false, 'right');
      lbox('LIVE', Lo.live[0], Lo.live[1], lf, WC, false, 'right');
    }
    /* the ticker's strip and ident */
    {
      const th = Lo.tick[3],
        tg = tickGeo(Lo),
        [ix, iy, iw, ih] = tg.id,
        kw = Lo.port ? 250 : 196,
        j = '熱画像監視',
        e = 'THERMAL';
      FR(0, 0, FW, th, '#000');
      FR(0, th - 3, FW, 3, ac);
      if (Lo.port) FR(22, 73, FW - 44, 1.5, A('a', 0.5));
      FR(ix, iy, kw, ih, ac);
      TS(j, ix + kw / 2, iy + ih * 0.54, fM(j, kw * 0.88, ih * 0.74), '#000', 1, 'center', 'middle');
      T(e, ix + kw + 16, iy + ih * 0.54, fB(e, iw - kw - 16, ih * 0.92, 900, 0.84), ac, 'left', 'middle', 0.84);
      T('STEP 段階', tg.cnt[0], tg.cnt[1] - 13 * ps, FB(12 * ps, 900), A('a', 0.8), 'right', 'middle');
    }
    /* the cards */
    // top left: the readouts
    card(Lo.rd, 'TEMPERATURE', '温度測定', TB);
    rdRows(Lo).forEach((r, i) => {
      const [x, y, w, h] = r,
        g = rdCell(r, ps),
        lf2 = fB(RD[i][0], g.lw - 16, g.lh * 0.74, 900);
      if (i) {
        X.strokeStyle = A('a', 0.45);
        X.lineWidth = 1;
        L(x, y, x + w, y);
      }
      if (i === 2) {
        FR(x, y + 7, MW(RD[i][0], lf2) + 16, g.lh, ac);
        T(RD[i][0], x + 8, y + 7 + g.lh / 2 + 1, lf2, '#000', 'left', 'middle');
      } else T(RD[i][0], x, y + 7 + g.lh / 2 + 1, lf2, ac, 'left', 'middle');
      TS(RD[i][1], x, y + h - g.lh * 0.62, fM(RD[i][1], g.lw * 1.05, g.lh * 0.62), ac, 0.5, 'left', 'middle');
      T('°C', x + w, g.vy, FB(Math.min(18 * ps, g.lh * 0.66), 800), ac, 'right', 'top');
    });
    // top right: the camera, its clock and settings
    {
      const g = camGeo(Lo),
        rows = [
          ['PALETTE', '配色'],
          ['RANGE', '範囲'],
          ['EMISS.', '放射率'],
          ['DIST', '距離'],
          ['AZ/EL', '方位'],
        ],
        sub = 'INFRARED IMAGING // LWIR 8-14µm';
      card(Lo.cam, cam, post, TB);
      T('TIME', g.x + 14, g.y0 + g.kh * 0.34, FB(14 * ps, 900), ac, 'left', 'middle');
      TS('時刻', g.x + 14, g.y0 + g.kh * 0.74, FM(13 * ps), ac, 0.3, 'left', 'middle');
      X.strokeStyle = A('a', 0.5);
      X.lineWidth = 1;
      rows.forEach(([en, jp], i) => {
        const yy = g.ry + g.rh * (i + 0.5),
          ef = fC(en, g.w * 0.24, g.rh * 0.5);
        L(g.x + 10, g.ry + g.rh * i, g.x + g.w - 10, g.ry + g.rh * i);
        T(en, g.x + 14, yy, ef, ac, 'left', 'middle');
        TS(jp, g.x + 20 + MW(en, ef), yy, fM(jp, g.w * 0.16, g.rh * 0.42), ac, 0.3, 'left', 'middle');
      });
      FR(g.x + 10, g.y + g.h - g.fh - 6, g.w - 20, 1.5, A('a', 0.6));
      T(sub, g.x + 14, g.fy, fC(sub, g.w - 28, g.fh * 0.62), A('a', 0.85), 'left', 'middle');
    }
    // bottom left: the histogram
    {
      const g = histGeo(Lo),
        bw = g.gw / (NB + 1),
        f = FB(13 * ps, 800),
        ly = g.gy + g.gh + 8;
      card(Lo.hist, 'HISTOGRAM', '分布', TB);
      FR(g.gx, g.gy + g.gh, g.gw, 1.5, ac);
      T('COLD 低', g.gx, ly, f, A('a', 0.85), 'left', 'top');
      T('HOT 高', g.gx + NB * bw - 16 * ps, ly, f, A('a', 0.85), 'right', 'top');
      T('OVR', g.gx + (NB + 0.5) * bw, ly, f, A('r'), 'center', 'top');
    }
    // bottom right: the band scale, laid flat
    {
      const [x, , w] = Lo.scale,
        g = scaleGeo(Lo);
      card(Lo.scale, 'TEMP SCALE', '温度目盛', TB);
      T('OVR', g.ox + g.ow / 2, g.by - 17 * ps, FB(14 * ps, 900), A('r'), 'center', 'bottom');
      T('°C', x + w - 18, g.ly, FB(18 * ps, 900), ac, 'right', 'middle');
    }
  }

  /* ---------- per frame ---------- */
  const PH = [
    [0, 'SCANNING', '走査中', 'a'],
    [tDet, 'HEAT SOURCE DETECTED', '熱源探知', 'r'],
    [tDet + 1.2, 'TRACKING', '追尾中', 'a'],
  ];
  if (over)
    PH.push(
      [tAR, 'AUTO RANGE', 'レンジ切替', 'b'],
      [tAR + 0.9, 'TEMPERATURE RISING', '温度上昇', 'r'],
      [tOV, 'OVER RANGE', '測定限界突破', 'r']
    );
  else PH.push([tLk, 'SOURCE LOCKED', '熱源捕捉', 'g']);

  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${Math.round(w)}|${Math.round(h)}|${E.id}|${fontKey()}`;
      let v = fitMemo.get(key);
      if (v == null) {
        v = fit(s, ff, w, h, sx);
        if (fitMemo.size > 200) fitMemo.clear();
        fitMemo.set(key, v);
      }
      return v;
    };
  /* the ticker: one cell a step. Passed steps keep their number and Japanese name in an outline; the step under way
     is opened wide and lit (it comes in with one blank drawing; DETECTED flashes twice, 4 anime frames a state, 3 Hz;
     OVER RANGE swaps red and black at 2.5 Hz); the steps to come are blank. */
  function ticker(Lo, q) {
    const g = tickGeo(Lo),
      [cx, cy, cw, ch] = g.cells,
      n = PH.length,
      ps = Lo.ps;
    let i = n - 1;
    while (i > 0 && q < PH[i][0]) i--;
    const [t0, en0] = PH[i],
      gap = 8,
      wc = (cw - gap * (n - 1)) * (Lo.port ? 0.44 : 0.46),
      wo = (cw - gap * (n - 1) - wc) / (n - 1),
      blank = i > 0 && q - t0 < 2 * AF,
      hid = en0 === 'HEAT SOURCE DETECTED' && q - t0 < 2 / 3 && !flip(q - t0, 6),
      inv = en0 === 'OVER RANGE' && flip(q - t0, 5),
      nf = FB(Math.min(ch * 0.38, 20 * ps), 900),
      my = cy + ch / 2;
    let x = cx;
    for (let j = 0; j < n; j++) {
      const [, en, jp, k] = PH[j],
        w = j === i ? wc : wo,
        num = pad(j + 1);
      if (j < i) {
        SR(x + 1, cy + 1, w - 2, ch - 2, A('a', 0.65), 2);
        TI(num, x + 8, my, nf, A('a', 0.65), 'left', 'middle');
        const nw = MW(num, nf) + 16,
          js = fitK(jp, z => FM(z), w - nw - 10, ch * 0.5, 1, 'tj');
        if (js >= 10) TI(jp, x + nw, my, FM(js), A('a'), 'left', 'middle');
      } else if (j === i) {
        const on = !blank && !hid,
          ink = inv ? A(k) : '#000';
        if (on) FR(x, cy, w, ch, inv ? '#000' : A(k));
        SR(x + 1.5, cy + 1.5, w - 3, ch - 3, A(k), 3);
        if (on) {
          // ▶, the number, the English and the Japanese
          const z = ch * 0.22;
          X.fillStyle = ink;
          X.beginPath();
          X.moveTo(x + 10, my - z);
          X.lineTo(x + 10 + z * 1.3, my);
          X.lineTo(x + 10, my + z);
          X.closePath();
          X.fill();
          const nx = x + 18 + z * 1.3;
          TI(num, nx, my, nf, ink, 'left', 'middle');
          // both words as large as the cell allows, shrunk together to fit its width
          const ex = nx + MW(num, nf) + 12,
            room = x + w - 12 - ex,
            key = `cur|${j}|${Math.round(room)}|${Math.round(ch)}|${E.id}|${fontKey()}`;
          let fz = fitMemo.get(key);
          if (!fz) {
            const e0 = ch * 0.64,
              j0 = ch * 0.56,
              ew0 = MW(en, FB(e0, 900)) * 0.84,
              jw0 = MW(jp, FM(j0)),
              k2 = Math.min(1, room / (ew0 + 14 + jw0));
            fz = [e0 * k2, j0 * k2, ew0 * k2];
            fitMemo.set(key, fz);
          }
          TI(en, ex, my + 1, FB(fz[0], 900), ink, 'left', 'middle', 0.84);
          TI(jp, ex + fz[2] + 14, my + 1, FM(fz[1]), ink, 'left', 'middle', 1, 0.8);
        }
      } else {
        SR(x + 1, cy + 1, w - 2, ch - 2, A('a', 0.3), 1.5);
        TI(num, x + 8, my, nf, A('a', 0.35), 'left', 'middle');
      }
      x += w + gap;
    }
    TI(pad(i + 1) + '/' + pad(n), g.cnt[0], g.cnt[1] + 9 * ps, FB(26 * ps, 900), A(PH[i][3]), 'right', 'middle');
  }

  // the cards' changing parts
  function readouts(Lo, F, hi, q, s, spot) {
    const mx = Math.max(F.mx, s.tp),
      vals = [
        [mx >= hi ? '---.-' : tfmt(mx), mx >= hi],
        [tfmt(F.mn), false],
        [spot == null ? '---.-' : spot >= hi ? '---.-' : tfmt(spot), spot != null && spot >= hi],
      ];
    rdRows(Lo).forEach((r, i) => {
      const [v, bad] = vals[i],
        g = rdCell(r, Lo.ps),
        col = bad ? A('r') : i === 2 ? A('b') : A('w');
      if (bad && !flip(q, 6)) return;
      segNum(v, g.vx, g.vy, g.dh, col);
    });
  }
  function camLive(Lo, F, pal, hi, q, s) {
    const g = camGeo(Lo),
      ps = Lo.ps,
      chh = Math.min(g.kh * 0.72, (g.w - 120 * ps) / 4.7);
    seven(clock(q), g.x + g.w - 14, g.y0 + (g.kh - chh) / 2, chh, A('w'), 'rgba(0,0,0,0)', 'right');
    const vf = Math.min(g.rh * 0.56, 20 * ps),
      x = worldX(s.xn, F.asp),
      rows = [
        pal.en,
        `${LO} … ${hi}`,
        'ε ' + emis,
        q < tDet ? '---' : (3.4 - (s.y - HOR) * 6).toFixed(2) + ' km',
        q < tDet ? '---' : `${pad(((az0 + x * 30 + 360) % 360).toFixed(1), 5)} / ${(-(s.y - HOR) * 20).toFixed(1)}`,
      ];
    rows.forEach((r, i) => {
      const hot = (i === 0 && q >= tPal && q < tPal + 1) || (i === 1 && q >= tAR && q < tAR + 1);
      T(
        r,
        g.x + g.w - 14,
        g.ry + g.rh * (i + 0.5),
        fB(r, g.w * 0.46, vf, 800),
        hot && flip(q, 12) ? A('r') : A('w'),
        'right',
        'middle'
      );
    });
  }
  // histogram: each band's share of the picture, coloured as the band
  function histLive(Lo, F, pal, offTop) {
    const g = histGeo(Lo),
      bw = g.gw / (NB + 1),
      tot = F.n || 1;
    for (let b = 0; b <= NB; b++) {
      const v = Math.sqrt(F.hist[b] / tot),
        bh = Math.max(1, Math.min(1, v * 1.6) * g.gh);
      FR(g.gx + b * bw + 1, g.gy + g.gh - bh, bw - 2, bh, b === NB ? (offTop ? pal.ov[0] : '#222') : pal.cols[b]);
    }
  }
  // the band scale: the bands coldest at the left, the OVER swatch after them, values under, the SPOT pointer above
  function scaleLive(Lo, pal, hi, spot, ovOn) {
    const g = scaleGeo(Lo),
      ps = Lo.ps,
      ac = A('a');
    for (let b = 0; b < NB; b++) FR(g.px + b * g.bw, g.by, g.bw + 0.5, g.bh, pal.cols[b]);
    SR(g.px, g.by, NB * g.bw, g.bh, ac, 1.5);
    FR(g.ox, g.by, g.ow, g.bh, pal.ov[0]);
    SR(g.ox, g.by, g.ow, g.bh, ac, 1.5);
    const f = FB(Math.min(15 * ps, g.bw * 0.9), 800);
    for (let b = 0; b <= NB; b += 2) {
      const xx = g.px + b * g.bw,
        v = Math.round(LO + ((hi - LO) * b) / NB);
      FR(xx - 1, g.by + g.bh, 2, 7 * ps, ac);
      T(String(v), xx, g.by + g.bh + 9 * ps, f, A('w'), 'center', 'top');
    }
    const pf = FB(17 * ps, 900);
    T(pal.en, g.px, g.ly, pf, ac, 'left', 'middle');
    TS(pal.jp, g.px + MW(pal.en, pf) + 10, g.ly, FM(16 * ps), ac, 0.4, 'left', 'middle');
    // SPOT pointer: a triangle over the band edge; on the OVER swatch (flashing) once the reading is off the top
    if (spot != null && (spot < hi || ovOn)) {
      const xx = spot >= hi ? g.ox + g.ow / 2 : g.px + NB * g.bw * clamp((spot - LO) / (hi - LO), 0, 1),
        z = 9 * ps;
      X.fillStyle = A(spot >= hi ? 'r' : 'w');
      X.beginPath();
      X.moveTo(xx, g.by - 2);
      X.lineTo(xx - z, g.by - 2 - z * 1.4);
      X.lineTo(xx + z, g.by - 2 - z * 1.4);
      X.closePath();
      X.fill();
    }
  }

  /* ---------- the moving picture, drawn on twos into a layer of its own ---------- */
  /* Everything below changes only on the anime's twos (the source steps, the readouts, the boil, every flash), so
     a frame is drawn once per drawing into a full-size layer (the picture, the static layer over it, then the
     overlays, the cards' readouts and the ticker), and the display frames between are one copy of it. Drawn straight
     to the screen it cost about half again as much a frame, most of it text. */
  let fr = null,
    frKey = '';
  function frameLayer(Lo, sl, q) {
    const c = X.canvas,
      m = X.getTransform(),
      key = [c.width, c.height, W, H, E.id, m.a, m.e, m.f, q, fontKey()].join('|');
    if (fr && key === frKey) return fr;
    fr ||= document.createElement('canvas');
    if (fr.width !== c.width || fr.height !== c.height) {
      fr.width = c.width;
      fr.height = c.height;
    }
    const g = fr.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.fillRect(0, 0, fr.width, fr.height);
    g.setTransform(m);
    const back = retarget(g, W, H);
    try {
      drawFrame(Lo, sl, q);
    } finally {
      back();
    }
    frKey = key;
    return fr;
  }
  // one drawing at time q (on the twos grid), into X
  function drawFrame(Lo, sl, q) {
    const k = stepAt(q),
      s = path[k],
      pal = q < tPal ? pA : pB,
      hi = q < tAR ? HI0 : HI1,
      found = q >= tDet,
      shut = q >= tNuc && q < tNuc + 4 * AF,
      ovOn = flip(q, 6), // the saturated core: 3 Hz
      tw = Math.round(q * 12),
      spot = found ? s.tp + (hash(tw * 1.37) - 0.5) * 0.4 : null,
      offTop = s.tp >= hi,
      [fx, fy, fw, fh] = Lo.full,
      lf = Lo.lf;
    // the picture, full-bleed under everything
    composite(k);
    const pk = [k, tw & 3, pal.en, hi, offTop && ovOn].join('|');
    if (pk !== F.pk) {
      paint(pal, hi, ovOn, tw);
      F.pk = pk;
    }
    if (shut) FR(fx, fy, fw, fh, pal.cols[3]);
    else {
      X.imageSmoothingEnabled = true;
      X.drawImage(F.cv, fx, fy, fw, fh);
    }
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.drawImage(sl, 0, 0);
    X.restore();

    // the camera's marks that move, kept off the cards and the ticker
    X.save();
    X.beginPath();
    X.rect(fx, fy, fw, fh);
    for (const r of [Lo.tick, Lo.rd, Lo.cam, Lo.hist, Lo.scale]) X.rect(r[0], r[1], r[2], r[3]);
    X.clip('evenodd');
    // the LIVE lamp, NUC, notices
    if (flip(q, 1)) {
      const lw = MW('LIVE', FB(lf, 700)) + lf * 0.9;
      X.fillStyle = A('r');
      X.beginPath();
      X.arc(Lo.live[0] - lw - lf * 0.8, Lo.live[1] + lf * 0.72, lf * 0.36, 0, Math.PI * 2);
      X.fill();
    }
    if (q >= tNuc && q < tNuc + 0.7) lbox('NUC', fw / 2, fh * 0.62, lf * 1.4, WC, shut, 'center');
    if (q >= tPal && q < tPal + 1.6 && (q > tPal + 0.5 || flip(q - tPal, 12)))
      lbox('PALETTE ▶ ' + pal.en, Lo.note[0], Lo.note[1], lf, 'b', false, 'right');
    if (q >= tAR && q < tAR + 1.8 && (q > tAR + 0.5 || flip(q - tAR, 12)))
      lbox(`AUTO RANGE ▶ ${LO}…${HI1}°C`, Lo.note[0], Lo.note[1], lf, 'b', false, 'right');

    // the tracking box: follows the source one drawing (two anime frames) late
    if (found && !shut) {
      const kb = stepAt(q - 2 * AF),
        b = path[Math.max(0, kb)],
        bx = fx + (worldX(b.xn, F.asp) / F.asp + 0.5) * fw,
        by = fy + b.y * fh,
        // lock: the box closes on the source in three drawings
        lk = !over && q >= tLk ? Math.min(3, Math.floor((q - tLk) * 12 + 1e-6) + 1) : 0,
        hs = b.r * fh * (1.9 - lk * 0.22),
        intro = q - tDet < 0.4 && !flip(q - tDet, 12),
        bc = lk ? A('r') : offTop ? A('r') : WC;
      if (!intro) {
        brackets(bx - hs, by - hs, hs * 2, hs * 2, hs * 0.35, bc, lk === 3 ? 4 : 2.5);
        if (lk === 3) SR(bx - hs, by - hs, hs * 2, hs * 2, A('r'), 1.5);
        X.strokeStyle = bc;
        X.lineWidth = 1.5;
        L(bx - hs * 0.2, by, bx + hs * 0.2, by);
        L(bx, by - hs * 0.2, bx, by + hs * 0.2);
        const tf = lf * 0.86,
          tag = lk === 3 ? 'LOCK' : 'TGT-01';
        lbox(tag, bx - hs, by - hs - tf * 1.6, tf, lk === 3 ? 'r' : WC, lk === 3, 'left');
        if (spot != null) {
          const tv = offTop ? 'OVER' : spot.toFixed(1) + '°C';
          if (!offTop || ovOn) lbox(tv, bx - hs, by + hs + 4, tf, offTop ? 'r' : WC, offTop, 'left');
        }
      }
      // markers on the azimuth and elevation rulers
      X.fillStyle = A('b');
      const [a0, a1, ay0] = Lo.az,
        [ex0, ey0, el] = Lo.el,
        ay = ay0 + 4,
        m = 10 * Lo.ps;
      if (bx > a0 && bx < a1) {
        X.beginPath();
        X.moveTo(bx, ay);
        X.lineTo(bx - m, ay + m * 1.5);
        X.lineTo(bx + m, ay + m * 1.5);
        X.closePath();
        X.fill();
      }
      if (by > ey0 && by < ey0 + el) {
        X.beginPath();
        X.moveTo(ex0 + 14, by);
        X.lineTo(ex0 + 14 + m * 1.5, by - m);
        X.lineTo(ex0 + 14 + m * 1.5, by + m);
        X.closePath();
        X.fill();
      }
      // the callout, on the side away from the source, with a leader line to the box
      if (q >= tDet + 0.5 && !(q >= tOV)) {
        const lines =
            lk === 3
              ? [
                  ['熱源捕捉', 1],
                  ['SOURCE LOCKED', 0.62],
                ]
              : [
                  ['未確認熱源', 1],
                  ['UNIDENTIFIED HEAT SOURCE', 0.62],
                ],
          cf = lf * 1.2,
          left = bx > fx + fw / 2,
          cx = left ? Lo.call[0] : Lo.call[1],
          cy = Lo.call[2],
          [cw, ch] = mbox(lines, cx, cy, cf, lk === 3 ? 'r' : 'a', left ? 'left' : 'right');
        X.strokeStyle = lk === 3 ? A('r') : A('a');
        X.lineWidth = 2;
        L(left ? cx + cw : cx - cw, cy + ch, bx + (left ? -hs : hs), by - hs);
      }
    }
    X.restore();

    // the cards' readouts and the ticker
    readouts(Lo, F, hi, q, s, spot);
    camLive(Lo, F, pal, hi, q, s);
    histLive(Lo, F, pal, offTop);
    scaleLive(Lo, pal, hi, spot, ovOn);
    ticker(Lo, q);

    // OVER RANGE: a plate cutting in across the sky, swapping red and black at 2.5 Hz (a large area)
    if (over && q >= tOV) {
      const port = Lo.port,
        pw = port ? fw - 60 : Math.min(fw * 0.64, 1180),
        ph = port ? 196 : 158,
        px = fw / 2 - pw / 2,
        py = Lo.plate - ph / 2,
        inv = flip(q - tOV, 5),
        c = inv ? '#000' : A('r'),
        en = 'OVER RANGE',
        jp = '測定限界突破';
      FR(px + 9, py + 9, pw, ph, 'rgba(0,0,0,.6)');
      FR(px, py, pw, ph, inv ? A('r') : 'rgba(0,0,0,.86)');
      SR(px + 4, py + 4, pw - 8, ph - 8, c, 5);
      if (!port) {
        const es = fitK(en, z => FB(z, 900), pw * 0.56, ph * 0.66, 0.84, 'ov'),
          js = fitK(jp, z => FM(z), pw * 0.33, ph * 0.4, 1, 'ovj');
        TI(en, px + pw * 0.05, py + ph * 0.47, FB(es, 900), c, 'left', 'middle', 0.84);
        TI(jp, px + pw * 0.95, py + ph * 0.47, FM(js), c, 'right', 'middle', 1, 1);
      } else {
        const es = fitK(en, z => FB(z, 900), pw * 0.86, ph * 0.44, 0.84, 'ov2'),
          js = fitK(jp, z => FM(z), pw * 0.66, ph * 0.26, 1, 'ovj2');
        TI(en, fw / 2, py + ph * 0.36, FB(es, 900), c, 'center', 'middle', 0.84);
        TI(jp, fw / 2, py + ph * 0.72, FM(js), c, 'center', 'middle', 1, 1);
      }
      stripes(px + 10, py + ph - 20, pw - 20, 8, c, 8, tw * 4);
    }
  }
  const clock = t => `${pad(hh)}:${pad((mm + Math.floor((t + 7) / 60)) % 60)}:${pad(Math.floor(t + 7) % 60)}`;

  return flickered({
    dur: DUR,
    draw(lt) {
      const k = stepAt(lt),
        found = lt >= tDet;
      once('in', true, () => sfx('stat'));
      once('c' + Math.floor(lt / 1.7), lt > 0.4, () => chatS('chatter'));
      once('det', found, () => sfx('blip', 2400));
      once('nuc', lt >= tNuc, () => sfx('relay'));
      once('pal', lt >= tPal, () => sfx('stat'));
      if (over) {
        once('ar', lt >= tAR, () => sfx('relay'));
        once('ov', lt >= tOV, () => sfx('ng'));
        once('ov2', lt >= tOV + 1.2, () => sfx('alarm'));
      } else once('lk', lt >= tLk, () => sfx('lock'));
      if (found && !(lt >= tLk)) once('s' + k, k % 2 === 0, () => chatS('tick', false));

      const [FW, FH, port] = space(),
        Lo = layout(FW, FH, port);
      field(FW, FH); // (sized from the design transform, so before any layer is drawn)
      const sl = staticLayer(Lo),
        fl = frameLayer(Lo, sl, quant(lt, 12));
      X.save();
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.drawImage(fl, 0, 0);
      X.restore();
      // the time code counts every anime frame
      T(
        `${clock(lt)}:${pad(Math.floor(lt * 24) % 24)}`,
        Lo.tc[0],
        Lo.tc[1],
        FB(Lo.lf * 1.15, 800),
        WC,
        'left',
        'middle'
      );
      X.restore();
    },
  });
});
