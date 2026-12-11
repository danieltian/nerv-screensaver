import { H, W, X, retarget } from '../core/canvas.js';
import { A, CEL, E } from '../core/era.js';
import { R, chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, sm } from '../core/util.js';
import { FB, FC, FM, MW, T, TS, fit } from '../core/type.js';
import { FR, L, SR, brackets, flickered, lbox, mbox, ruler, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Thermal imaging (熱画像監視). Not in the reference videos: an original screen in the monitors' vocabulary.
   A fixed infrared camera looks across invented country from a height: a cold sky, a far ridge, the near hills with
   a few buildings (warm windows, a roof unit, a stack and its plume), a transformer yard, a road running off to the
   horizon and a parked car, all in a stepped false-colour palette of 12 flat bands. An unidentified heat source, an
   irregular blob of hot bands made of three merging lumps (no creature shape), comes on toward the camera in held
   steps of 6 anime frames, leaving warmed ground behind it; a tracking box follows it two anime frames late.
   Right of the picture, the band scale with its OVER swatch and the SPOT pointer; then MAX / MIN / SPOT readouts,
   the camera's settings and a histogram of the bands; a status band names the phase.
   The arc: SCANNING, the source is found (the box flashes on), a NUC shutter blanks the picture for 3 anime frames,
   the palette switches with a hard cut (IRON ↔ RAINBOW, or WHITE HOT), then one of two endings (?v=over|lock):
   - over (55 %): the source heats, the camera re-ranges (-10…60 → -10…120 °C, a hard cut that drops the landscape
     into the bottom bands), and the source runs off the top of the scale: its core swaps saturation colour ↔ black
     at 3 Hz, MAX and SPOT read ---.-, and OVER RANGE / 測定限界突破 swaps at 2.5 Hz;
   - lock: the source halts, the box closes on it in three steps and turns red: SOURCE LOCKED / 熱源捕捉.
   The picture is a scalar field rendered into a small image (≈2 CSS px a cell): the landscape once per size, the
   source composited once per step, the palette mapping redone on twos (the band edges boil a little, like a cel's
   line boil). Everything static, the frames, labels, rulers and reticle, is drawn once per size into a layer with a
   hole where the picture goes. */
const AF = 1 / 24,
  DUR = 11,
  STEP = 6 * AF, // the source moves in held steps of 6 anime frames
  NB = 12, // palette bands
  HOR = 0.4, // horizon, as a fraction of the picture's height
  LO = -10,
  HI0 = 60,
  HI1 = 120;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) => FB(fit(s, z => FB(z, w), maxW, maxS, sx), w),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) => FC(fit(s, z => FC(z, 700), maxW, maxS), 700);

const GREY = Array.from({ length: NB }, (_, i) => {
  const v = Math.round(10 + (i / (NB - 1)) * 240).toString(16).padStart(2, '0');
  return '#' + v + v + v;
});
// stepped false-colour palettes, coldest first; `ov` is the saturation colour above the range and its off cel
const PALS = [
  {
    en: 'IRON',
    jp: '鉄',
    cols: ['#07030f', '#1d0a3c', '#3b0c66', '#62118a', '#8c1b86', '#b62c62', '#d6453a', '#ea6b1e', '#f5981b', '#fbc43c', '#fde480', '#fffbea'],
    ov: ['#3cffd8', '#000000'],
  },
  {
    en: 'RAINBOW',
    jp: '虹',
    cols: ['#04041a', '#0d1680', '#1438d0', '#1a7aee', '#18c0e0', '#1fd48c', '#5ae030', '#c8ec20', '#fcd418', '#f89018', '#ee3e18', '#fff4f0'],
    ov: ['#ff3cf0', '#000000'],
  },
  { en: 'WHITE HOT', jp: '白熱', cols: GREY, ov: ['#ff2a14', '#000000'] },
];
const u32 = h => ((255 << 24) | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16)) >>> 0;
for (const p of PALS) {
  p.lut = new Uint32Array(p.cols.map(u32));
  p.ovl = p.ov.map(u32);
}

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
function layout(dw, dh, port) {
  const M = 32,
    G = 18,
    ss = 98; // the band scale strip
  if (!port) {
    const head = [M, 22, dw - 2 * M, 100],
      foot = [M, dh - 22 - 88, dw - 2 * M, 88],
      y0 = head[1] + head[3] + 22,
      bh = foot[1] - 22 - y0,
      sw = clamp(dw * 0.2, 270, 360),
      fw = dw - 2 * M - sw - ss - 2 * G;
    return { head, foot, feed: [M, y0, fw, bh], scale: [M + fw + G, y0, ss, bh], side: [dw - M - sw, y0, sw, bh], port };
  }
  const head = [M, 24, dw - 2 * M, 116],
    foot = [M, dh - 24 - 100, dw - 2 * M, 100],
    sideH = clamp(dh * 0.24, 290, 380),
    y0 = head[1] + head[3] + 24,
    side = [M, foot[1] - 24 - sideH, dw - 2 * M, sideH],
    bh = side[1] - 24 - y0,
    fw = dw - 2 * M - ss - G;
  return { head, foot, feed: [M, y0, fw, bh], scale: [M + fw + G, y0, ss, bh], side, port };
}
// the side panel's parts: three readouts, the settings rows, the histogram (one column, or two when it is wide)
function sideParts([x, y, w, h]) {
  const g = 14;
  if (h > w) {
    const rh = 100;
    return {
      rd: [0, 1, 2].map(i => [x, y + i * (rh + g), w, rh]),
      info: [x, y + 3 * (rh + g), w, 160],
      hist: [x, y + 3 * (rh + g) + 160 + g, w, h - 3 * (rh + g) - 160 - g],
    };
  }
  const cw = (w - g) / 2,
    rh = (h - 2 * g) / 3,
    ih = Math.round(h * 0.52);
  return {
    rd: [0, 1, 2].map(i => [x, y + i * (rh + g), cw, rh]),
    info: [x + cw + g, y, cw, ih],
    hist: [x + cw + g, y + ih + g, cw, h - ih - g],
  };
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
// the azimuth ruler's span across the picture: clear of the time code (left) and the LIVE tag (right)
function azSpan(x, w, S) {
  const lf = Math.max(12, S * 0.03),
    a = x + Math.max(w * 0.22, S * 0.05 + lf * 7.4 + 16),
    b = x + w - Math.max(w * 0.22, S * 0.05 + lf * 5.6);
  return [a, Math.max(a + w * 0.2, b)];
}
const tfmt = v => (v < 0 ? '-' + pad(Math.min(99.9, -v).toFixed(1), 4) : pad(Math.min(999.9, v).toFixed(1), 5));

EV('thermal', { tv: 1.2, eoe: 1, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    over = pin === 'over' || (pin !== 'lock' && chance(0.55)),
    [pA, pB] = pick([[0, 1], [0, 1], [1, 0], [1, 0], [0, 2], [2, 1], [1, 2]]).map(i => PALS[i]),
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
          else t = 9 + 14 * g + 2.6 * cellv(Math.floor(gx * 1.1 + 100), Math.floor(zg * 0.7)) + 1.2 * gnz(gx * 3, zg * 3);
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
      put(x0, x0 + 0.024, yard.v - 0.03, yard.v, (t, u, w) => (w < 0.18 && (u < 0.3 || u > 0.7) ? 49.5 + k * 0.4 : 44 + k));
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
    const k = X.getTransform().a;
    let rw = Math.max(32, Math.round((fw * k) / 2.2)),
      rh = Math.max(18, Math.round((fh * k) / 2.2));
    if (rw * rh > 210000) {
      const s = Math.sqrt(210000 / (rw * rh));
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
    for (let j = 0; j < rh + 32; j++) for (let i = 0; i < nw; i++) noise[j * nw + i] = 0.45 * gnz(i * 0.16 + 7, j * 0.16 + 3);
    F = { key, rw, rh, asp, n, base, mn, mx, comp: new Float32Array(n), cv, g, img, px: new Uint32Array(img.data.buffer), noise, nw, hist: new Uint32Array(NB + 1), ck: -1, pk: '' };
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

  /* ---------- static layer: everything that does not move, with a hole for the picture ---------- */
  let lay = null,
    layKey = '';
  function staticLayer(Lo) {
    const c = X.canvas,
      m = X.getTransform(),
      key = [c.width, c.height, W, H, E.id, m.a, m.e, m.f].join('|');
    if (lay && key === layKey) return lay;
    lay ||= document.createElement('canvas');
    if (lay.width !== c.width || lay.height !== c.height) {
      lay.width = c.width;
      lay.height = c.height;
    }
    const g = lay.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, lay.width, lay.height);
    g.setTransform(m);
    const [fx, fy, fw, fh] = Lo.feed;
    g.clearRect(fx, fy, fw, fh);
    const back = retarget(g, W, H);
    try {
      drawStatic(Lo);
    } finally {
      back();
    }
    layKey = key;
    return lay;
  }
  function drawStatic(Lo) {
    const ac = A('a');
    // header: the THERMAL plate, the Japanese title, the camera box
    {
      const [x, y, w, h] = Lo.head,
        bw = w * (Lo.port ? 0.42 : 0.34),
        t1 = 'THERMAL';
      FR(x, y, bw, h, ac);
      T(t1, x + bw / 2, y + h * 0.54, fB(t1, bw * 0.9, h * 0.86, 900, 0.8), '#000', 'center', 'middle', 0.8);
      const jx = x + bw + 20,
        jw = w * 0.76 - bw - 36,
        j1 = '熱画像監視',
        j2 = 'INFRARED IMAGING // LWIR 8-14µm';
      TS(j1, jx, y + h * 0.36, fM(j1, jw, h * 0.44), ac, 1, 'left', 'middle');
      T(j2, jx, y + h * 0.8, fC(j2, jw, h * 0.24), ac, 'left', 'middle');
      const bx = x + w * 0.79,
        bw2 = w * 0.21;
      SR(bx, y + 2, bw2 - 2, h - 4, ac, 3);
      T(cam, bx + 14, y + h * 0.27, fB(cam, bw2 * 0.4, h * 0.3, 900), ac, 'left', 'middle');
      if (bw2 > 250) TS(post, bx + bw2 - 14, y + h * 0.27, fM(post, bw2 * 0.44, h * 0.24), ac, 0.5, 'right', 'middle');
    }
    // the picture's frame and the camera's own overlay
    {
      const [x, y, w, h] = Lo.feed,
        wc = '#fff8ee',
        s = Math.min(w, h);
      SR(x - 2, y - 2, w + 4, h + 4, ac, 3);
      brackets(x + 10, y + 10, w - 20, h - 20, s * 0.06, wc, 2.5);
      // azimuth along the top, elevation down the left
      const fs = Math.max(11, s * 0.026);
      const [a0, a1] = azSpan(x, w, s);
      ruler(a0, y + s * 0.075, a1 - a0, false, 20, wc, i => {
        const a = Math.round(az0 + (i - 2) * 6 + 360) % 360;
        return pad(a, 3);
      }, fs);
      ruler(x + s * 0.11, y + h * 0.24, h * 0.52, true, 16, wc, i => String((2 - i) * 3), fs, 4);
      // the reticle: a broken cross with a centre ring
      X.strokeStyle = wc;
      X.lineWidth = 2;
      const cx = x + w / 2,
        cy = y + h / 2,
        a = s * 0.025,
        b = s * 0.09;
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
      const lf = Math.max(12, s * 0.03);
      lbox(cam + '  ' + 'CH-A', x + s * 0.05, y + h - s * 0.05 - lf * 1.45, lf, wc);
      lbox('FOV 24.0°  GAIN AUTO', x + w - s * 0.05, y + h - s * 0.05 - lf * 1.45, lf, wc, false, 'right');
      lbox('LIVE', x + w - s * 0.05, y + s * 0.05, lf, wc, false, 'right');
    }
    // the band scale's frame and titles
    {
      const [x, y, w, h] = Lo.scale;
      SR(x, y, w, h, ac, 2);
      T('TEMP', x + w / 2, y + 22, FB(20, 900), ac, 'center', 'middle');
      TS('温度', x + w / 2, y + 48, FM(20), ac, 0.5, 'center', 'middle');
      T('°C', x + w / 2, y + h - 18, FB(18, 800), ac, 'center', 'middle');
    }
    // side panel frames and labels
    {
      const P = sideParts(Lo.side),
        RD = [
          ['MAX', '最高温度'],
          ['MIN', '最低温度'],
          ['SPOT', '測定点'],
        ];
      P.rd.forEach(([x, y, w, h], i) => {
        SR(x, y, w, h, ac, 2.5);
        const lh = Math.min(h * 0.36, 34),
          lw = Math.min(w * 0.34, 110);
        if (i === 2) {
          FR(x, y, lw, lh, ac);
          T(RD[i][0], x + 10, y + lh / 2 + 1, fB(RD[i][0], lw - 20, lh * 0.72, 900), '#000', 'left', 'middle');
        } else T(RD[i][0], x + 10, y + lh / 2 + 2, fB(RD[i][0], lw - 20, lh * 0.72, 900), ac, 'left', 'middle');
        TS(RD[i][1], x + 10, y + h - lh * 0.55, fM(RD[i][1], lw * 1.1, lh * 0.6), ac, 0.5, 'left', 'middle');
        T('°C', x + w - 10, y + lh / 2 + 2, FB(Math.min(18, lh * 0.6), 800), ac, 'right', 'middle');
      });
      const [ix, iy, iw, ih] = P.info,
        rows = [
          ['PALETTE', '配色'],
          ['RANGE', '範囲'],
          ['EMISS.', '放射率'],
          ['DIST', '距離'],
          ['AZ/EL', '方位'],
        ],
        rh = ih / rows.length;
      SR(ix, iy, iw, ih, ac, 2);
      X.strokeStyle = A('a', 0.5);
      X.lineWidth = 1;
      rows.forEach(([en, jp], i) => {
        const yy = iy + rh * (i + 0.5),
          ef = fC(en, iw * 0.24, rh * 0.48);
        if (i) L(ix + 8, iy + rh * i, ix + iw - 8, iy + rh * i);
        T(en, ix + 10, yy, ef, ac, 'left', 'middle');
        TS(jp, ix + 16 + MW(en, ef), yy, fM(jp, iw * 0.16, rh * 0.4), ac, 0.3, 'left', 'middle');
      });
      const [hx, hy, hw, hh2] = P.hist;
      SR(hx, hy, hw, hh2, ac, 2);
      T('HISTOGRAM', hx + 10, hy + 16, FB(Math.min(16, hh2 * 0.14), 800), ac, 'left', 'middle');
      TS('分布', hx + hw - 10, hy + 16, FM(Math.min(16, hh2 * 0.14)), ac, 0.4, 'right', 'middle');
    }
    // the status band's frame and plate
    {
      const [x, y, w, h] = Lo.foot,
        lw = w * (Lo.port ? 0.2 : 0.14);
      SR(x, y, w, h, ac, 3);
      FR(x + 7, y + 7, lw, h - 14, ac);
      T('STATUS', x + 7 + lw / 2, y + h * 0.36, fB('STATUS', lw * 0.8, h * 0.24, 900), '#000', 'center', 'middle');
      TS('状況', x + 7 + lw / 2, y + h * 0.7, FM(Math.min(h * 0.26, lw * 0.35)), '#000', 0.6, 'center', 'middle');
    }
  }

  /* ---------- per frame ---------- */
  const PH = [
    [0, 'SCANNING', '走査中', 'a'],
    [tDet, 'HEAT SOURCE DETECTED', '熱源探知', 'r'],
    [tDet + 1.2, 'TRACKING', '追尾中', 'a'],
  ];
  if (over) PH.push([tAR, 'AUTO RANGE', 'レンジ切替', 'b'], [tAR + 0.9, 'TEMPERATURE RISING', '温度上昇', 'r'], [tOV, 'OVER RANGE', '測定限界突破', 'r']);
  else PH.push([tLk, 'SOURCE LOCKED', '熱源捕捉', 'g']);

  function status([x, y, w, h], lt, port) {
    let i = PH.length - 1;
    while (i > 0 && lt < PH[i][0]) i--;
    const [t0, en, jp, k] = PH[i],
      ovr = en === 'OVER RANGE',
      // a phase comes in with one blank drawing; DETECTED flashes twice (4 anime frames a state, 3 Hz); OVER RANGE
      // swaps red and black at 2.5 Hz (a large area)
      blank = i > 0 && lt - t0 < 2 * AF,
      hid = en === 'HEAT SOURCE DETECTED' && lt - t0 < 2 / 3 && !flip(lt - t0, 6),
      inv = ovr && flip(lt - t0, 5),
      lw = w * (port ? 0.2 : 0.14),
      ex = x + lw + 30,
      ew = w * 0.5;
    if (inv) FR(x + lw + 12, y + 10, w - lw - 22, h - 20, A('r'));
    if (!blank && !hid) {
      const fs = fit(en, s => FB(s, 900), ew, h * 0.7, 0.84),
        tw = MW(en, FB(fs, 900)) * 0.84,
        jw = Math.min(x + w - 20 - ex - tw - 30, w * 0.24),
        c = inv ? '#000' : A(k);
      T(en, ex, y + h * 0.54, FB(fs, 900), c, 'left', 'middle', 0.84);
      if (jw > 40) TS(jp, ex + tw + 30, y + h * 0.54, fM(jp, jw, h * 0.46), c, 1, 'left', 'middle');
    }
    T(pad(i + 1) + '/' + pad(PH.length), x + w - 16, y + h - 12, FB(Math.min(16, h * 0.17), 800), inv ? '#000' : A(k), 'right', 'alphabetic');
  }

  function scale([x, y, w, h], pal, hi, spot, ovOn) {
    const sy0 = y + 66,
      sy1 = y + h - 38,
      ovh = 26,
      bx = x + 10,
      bw = 30,
      by0 = sy0 + ovh + 8,
      bh = (sy1 - by0) / NB;
    // OVER swatch on top, then the bands, hottest at the top
    FR(bx, sy0, bw, ovh, pal.ov[0]);
    SR(bx, sy0, bw, ovh, A('a'), 1.5);
    T('OVR', bx + bw + 6, sy0 + ovh / 2, FB(15, 800), A('r'), 'left', 'middle');
    for (let b = 0; b < NB; b++) FR(bx, by0 + (NB - 1 - b) * bh, bw, bh + 0.5, pal.cols[b]);
    SR(bx, by0, bw, NB * bh, A('a'), 1.5);
    const f = FB(Math.min(16, bh * 1.2), 800);
    for (let b = 0; b <= NB; b += 2) {
      const yy = by0 + (NB - b) * bh,
        v = Math.round(LO + ((hi - LO) * b) / NB);
      FR(bx + bw, yy - 1, 6, 2, A('a'));
      T(String(v), bx + bw + 9, yy, f, A('w'), 'left', 'middle');
    }
    // SPOT pointer: a triangle on the band edge; on the OVER swatch (flashing) once the reading is off the top
    if (spot != null) {
      const yy = spot >= hi ? sy0 + ovh / 2 : by0 + NB * bh * (1 - clamp((spot - LO) / (hi - LO), 0, 1)),
        s = 9;
      if (spot < hi || ovOn) {
        X.fillStyle = A(spot >= hi ? 'r' : 'w');
        X.beginPath();
        X.moveTo(bx - 2, yy);
        X.lineTo(bx - 2 - s * 1.4, yy - s);
        X.lineTo(bx - 2 - s * 1.4, yy + s);
        X.closePath();
        X.fill();
      }
    }
  }

  function side(P, F, pal, hi, lt, s, spot, offTop) {
    const mx = Math.max(F.mx, s.tp),
      vals = [
        [mx >= hi ? '---.-' : tfmt(mx), mx >= hi],
        [tfmt(F.mn), false],
        [spot == null ? '---.-' : spot >= hi ? '---.-' : tfmt(spot), spot != null && spot >= hi],
      ];
    P.rd.forEach(([x, y, w, h], i) => {
      const [v, bad] = vals[i],
        dh = Math.min(h * 0.46, w * 0.13),
        col = bad ? A('r') : i === 2 ? A('b') : A('w');
      if (bad && !flip(lt, 6)) return;
      segNum(v, x + w - 12, y + h - dh - h * 0.14, dh, col);
    });
    // settings rows
    const [ix, iy, iw, ih] = P.info,
      rh = ih / 5,
      vf = Math.min(rh * 0.5, 20),
      x = worldX(s.xn, F.asp),
      rows = [
        pal.en,
        `${LO} … ${hi}`,
        'ε ' + emis,
        lt < tDet ? '---' : (3.4 - (s.y - HOR) * 6).toFixed(2) + ' km',
        lt < tDet ? '---' : `${pad(((az0 + x * 30 + 360) % 360).toFixed(1), 5)} / ${(-(s.y - HOR) * 20).toFixed(1)}`,
      ];
    rows.forEach((r, i) => {
      const hot = (i === 0 && lt >= tPal && lt < tPal + 1) || (i === 1 && lt >= tAR && lt < tAR + 1);
      T(r, ix + iw - 10, iy + rh * (i + 0.5), fB(r, iw * 0.46, vf, 800), hot && flip(lt, 12) ? A('r') : A('w'), 'right', 'middle');
    });
    // histogram: each band's share of the picture, coloured as the band
    const [hx, hy, hw, hh2] = P.hist,
      gx = hx + 10,
      gy = hy + 32,
      gw = hw - 20,
      gh = hh2 - 42,
      bw = gw / (NB + 1),
      tot = F.n || 1;
    for (let b = 0; b <= NB; b++) {
      const v = Math.sqrt(F.hist[b] / tot),
        bh2 = Math.max(1, Math.min(1, v * 1.6) * gh);
      FR(gx + b * bw + 1, gy + gh - bh2, bw - 2, bh2, b === NB ? (offTop ? pal.ov[0] : '#222') : pal.cols[b]);
    }
    FR(gx, gy + gh, gw, 1.5, A('a'));
  }

  /* ---------- the moving picture, drawn on twos into a layer of its own ---------- */
  /* Everything below changes only on the anime's twos (the source steps, the readouts, the boil, every flash), so
     a frame is drawn once per drawing into a full-size layer (the picture, the static layer over it, then the
     overlays and readouts), and the display frames between are one copy of it. Drawn straight to the screen it
     cost about half again as much a frame, most of it text. */
  let fr = null,
    frKey = '';
  function frameLayer(Lo, sl, q) {
    const c = X.canvas,
      m = X.getTransform(),
      key = [c.width, c.height, W, H, E.id, m.a, m.e, m.f, q].join('|');
    if (fr && key === frKey) return fr;
    fr ||= document.createElement('canvas');
    if (fr.width !== c.width || fr.height !== c.height) {
      fr.width = c.width;
      fr.height = c.height;
    }
    const g = fr.getContext('2d');
    g.setTransform(m);
    g.globalAlpha = 1;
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
      [fx, fy, fw, fh] = Lo.feed;
    // the picture, under the static layer (which has a hole for it)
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

    const S = Math.min(fw, fh),
      wc = '#fff8ee',
      lf = Math.max(12, S * 0.03);
    // the camera overlay that moves: LIVE lamp, NUC, notices
    if (flip(q, 1)) {
      X.fillStyle = A('r');
      X.beginPath();
      X.arc(fx + fw - S * 0.05 - lf * 4.3, fy + S * 0.05 + lf * 0.72, lf * 0.36, 0, Math.PI * 2);
      X.fill();
    }
    if (q >= tNuc && q < tNuc + 0.7) lbox('NUC', fx + fw / 2, fy + fh * 0.62, lf * 1.4, wc, shut, 'center');
    if (q >= tPal && q < tPal + 1.6 && (q > tPal + 0.5 || flip(q - tPal, 12)))
      lbox('PALETTE ▶ ' + pal.en, fx + fw - S * 0.05, fy + S * 0.05 + lf * 2, lf, 'b', false, 'right');
    if (q >= tAR && q < tAR + 1.8 && (q > tAR + 0.5 || flip(q - tAR, 12)))
      lbox(`AUTO RANGE ▶ ${LO}…${HI1}°C`, fx + fw - S * 0.05, fy + S * 0.05 + lf * 2, lf, 'b', false, 'right');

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
        bc = lk ? A('r') : offTop ? A('r') : wc;
      X.save();
      X.beginPath();
      X.rect(fx, fy, fw, fh);
      X.clip();
      if (!intro) {
        brackets(bx - hs, by - hs, hs * 2, hs * 2, hs * 0.35, bc, lk === 3 ? 4 : 2.5);
        if (lk === 3) SR(bx - hs, by - hs, hs * 2, hs * 2, A('r'), 1.5);
        X.strokeStyle = bc;
        X.lineWidth = 1.5;
        L(bx - hs * 0.2, by, bx + hs * 0.2, by);
        L(bx, by - hs * 0.2, bx, by + hs * 0.2);
        const tf = Math.max(11, S * 0.026),
          tag = lk === 3 ? 'LOCK' : 'TGT-01';
        lbox(tag, bx - hs, by - hs - tf * 1.6, tf, lk === 3 ? 'r' : wc, lk === 3, 'left');
        if (spot != null) {
          const tv = offTop ? 'OVER' : spot.toFixed(1) + '°C';
          if (!offTop || ovOn) lbox(tv, bx - hs, by + hs + 4, tf, offTop ? 'r' : wc, offTop, 'left');
        }
      }
      // markers on the azimuth and elevation rulers
      X.fillStyle = A('b');
      const ay = fy + S * 0.075 + 4,
        ex2 = fx + S * 0.11 - 4,
        m = S * 0.016,
        [a0, a1] = azSpan(fx, fw, S);
      if (bx > a0 && bx < a1) {
        X.beginPath();
        X.moveTo(bx, ay);
        X.lineTo(bx - m, ay + m * 1.5);
        X.lineTo(bx + m, ay + m * 1.5);
        X.closePath();
        X.fill();
      }
      if (by > fy + fh * 0.24 && by < fy + fh * 0.76) {
        X.beginPath();
        X.moveTo(ex2 + 6 + m * 1.5, by);
        X.lineTo(ex2 + 6 + m * 3, by - m);
        X.lineTo(ex2 + 6 + m * 3, by + m);
        X.closePath();
        X.fill();
      }
      X.restore();
      // the callout, at the corner away from the source, with a leader line to the box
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
          cf = Math.max(12, S * 0.036),
          left = bx > fx + fw / 2,
          cx = left ? fx + S * 0.2 : fx + fw - S * 0.06,
          cy = fy + fh * (Lo.port ? 0.16 : 0.2),
          [cw, ch] = mbox(lines, cx, cy, cf, lk === 3 ? 'r' : 'a', left ? 'left' : 'right');
        X.strokeStyle = lk === 3 ? A('r') : A('a');
        X.lineWidth = 2;
        L(left ? cx + cw : cx - cw, cy + ch, bx + (left ? -hs : hs), by - hs);
      }
    }
    // OVER RANGE: a plate across the sky, swapping red and black at 2.5 Hz (a large area)
    if (over && q >= tOV) {
      const pw = Math.min(fw * 0.7, S * 1.2),
        ph = Math.min(fh * 0.16, pw * 0.2),
        px = fx + fw / 2 - pw / 2,
        py = fy + fh * 0.3 - ph / 2,
        inv = flip(q - tOV, 5),
        c = inv ? '#000' : A('r');
      FR(px, py, pw, ph, inv ? A('r') : 'rgba(0,0,0,.75)');
      SR(px + 3, py + 3, pw - 6, ph - 6, inv ? '#000' : A('r'), 4);
      const en = 'OVER RANGE',
        jp = '測定限界突破',
        ef = fit(en, z => FB(z, 900), pw * 0.56, ph * 0.72, 0.84);
      T(en, px + pw * 0.05, py + ph / 2, FB(ef, 900), c, 'left', 'middle', 0.84);
      TS(jp, px + pw * 0.95, py + ph / 2, fM(jp, pw * 0.34, ph * 0.42), c, 1, 'right', 'middle');
      stripes(px + 8, py + ph - 14, pw - 16, 7, c, 7, tw * 4);
    }

    scale(Lo.scale, pal, hi, spot, ovOn);
    side(sideParts(Lo.side), F, pal, hi, q, s, spot, offTop);
    // the header clock
    {
      const [x, y, w, h] = Lo.head,
        bx = x + w * 0.79,
        bw = w * 0.21,
        ch = Math.min(h * 0.38, (bw - 28) / 5.2);
      seven(clock(q), bx + bw / 2, y + h * 0.5, ch, A('w'), 'rgba(0,0,0,0)', 'center');
    }
    status(Lo.foot, q, Lo.port);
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

      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port),
        [fx, fy, fw, fh] = Lo.feed;
      field(fw, fh); // (sized from the design transform, so before any layer is drawn)
      const sl = staticLayer(Lo),
        fl = frameLayer(Lo, sl, quant(lt, 12));
      X.save();
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.drawImage(fl, 0, 0);
      X.restore();
      // the time code counts every anime frame
      const S = Math.min(fw, fh),
        lf = Math.max(12, S * 0.03);
      T(`${clock(lt)}:${pad(Math.floor(lt * 24) % 24)}`, fx + S * 0.05, fy + S * 0.05 + lf * 0.72, FB(lf * 1.15, 800), '#fff8ee', 'left', 'middle');
      X.restore();
    },
  });
});
