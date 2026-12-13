import { X } from '../core/canvas.js';
import { A } from '../core/era.js';
import { R, chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, sm } from '../core/util.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, L, SR, brackets, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Thermal imaging, NERV version: the rainbow surface (34356: a body's heat in flat rainbow bands under a field of
   green + crosses). The fixed infrared camera's picture of invented country (sky, far ridge, near hills with
   buildings, a stack and its plume, a transformer yard, a road and a parked car) is drawn as flat posterised bands of
   the era's colours, scan line by scan line, with no gradient; a field of green + crosses stands over it. The
   unidentified heat source comes on in held steps of 6 anime frames, its core in the hottest bands, the tracking
   box following two anime frames late with the spot temperature in a box under it; SPOT, MAX and MIN in big figures
   beside the picture over the band scale.
   - SCANNING; HEAT SOURCE DETECTED (the box flashes on); the NUC shutter blanks the picture for 4 anime frames; the
     palette switches with a hard cut (IRON ↔ RAINBOW, or WHITE HOT);
   - over (?v=over, 55 %): AUTO RANGE (−10…60 → −10…120 °C, the landscape drops into the bottom bands), then the core
     runs off the scale: it swaps the saturation colour and black at 3 Hz, SPOT and MAX read ---.-, and OVER RANGE /
     測定限界突破 cuts in across the sky, swapping at 2.5 Hz;
   - lock (?v=lock): the source halts, the box closes on it in three drawings and turns red: SOURCE LOCKED / 熱源捕捉.
   Same country, source path, timing and sounds as the original (thermal.js). */
const AF = 1 / 24,
  DUR = 11,
  STEP = 6 * AF,
  NB = 12,
  HOR = 0.4,
  LO = -10,
  HI0 = 60,
  HI1 = 120;

// the palettes in the era's colours, coldest band first, [key, alpha]; `ov` the colour above the range
const PALS = [
  {
    en: 'IRON',
    jp: '鉄',
    b: [
      ['p', 0.18],
      ['p', 0.35],
      ['p', 0.6],
      ['m', 0.55],
      ['m', 0.85],
      ['r', 0.75],
      ['r', 1],
      ['a', 0.8],
      ['a', 1],
      ['b', 0.85],
      ['b', 1],
      ['w', 1],
    ],
    ov: 'g',
  },
  {
    en: 'RAINBOW',
    jp: '虹',
    b: [
      ['c', 0.28],
      ['c', 0.55],
      ['c', 1],
      ['p', 0.7],
      ['p', 1],
      ['g', 0.6],
      ['g', 1],
      ['b', 0.8],
      ['b', 1],
      ['a', 1],
      ['r', 1],
      ['w', 1],
    ],
    ov: 'm',
  },
  {
    en: 'WHITE HOT',
    jp: '白熱',
    b: Array.from({ length: NB }, (_, i) => ['w', 0.06 + (i / (NB - 1)) * 0.94]),
    ov: 'r',
  },
];
const tfmt = v => (v < 0 ? '-' + pad(Math.min(99.9, -v).toFixed(1), 4) : pad(Math.min(999.9, v).toFixed(1), 5));
// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

EVN('thermal', { tv: 1.2, eoe: 1, rb: 1.3 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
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
    tDet = rr(1.1, 1.5),
    tNuc = Math.ceil((tDet + rr(0.9, 1.2)) * 12) / 12,
    tPal = tNuc + rr(0.9, 1.3),
    tAR = over ? tPal + rr(1.4, 1.8) : 99,
    tOV = over ? tAR + rr(2.0, 2.4) : 99,
    tLk = over ? 99 : tPal + rr(3.1, 3.6),
    tpL = rr(54.5, 58.5),
    emis = rr(0.94, 0.98).toFixed(2);
  const tpAt = t => {
    if (t < tDet) return 35.2 + 2.2 * (t / tDet);
    if (over) {
      if (t < tAR) return 37.4 + (57.5 - 37.4) * ((t - tDet) / (tAR - tDet)) ** 1.4;
      return 57.5 * (HI1 / 57.5) ** ((t - tAR) / (tOV - tAR));
    }
    return t < tLk ? 37.4 + (tpL - 37.4) * sm(clamp((t - tDet) / (tLk - tDet), 0, 1)) : tpL;
  };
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
    xv = rr(-0.35, 0.35),
    g0 = rr(-0.5, 0.5) * (chance(0.5) ? 1 : 0.3),
    RDW = 0.22;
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

  /* ---------- the temperature field (the original's landscape and source, on a coarse grid) ---------- */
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
          const q = v / y1[i];
          t = -9 + 11 * q * q + 2.6 * gnz(x * 2.2 + 3, v * 7 + 1);
        } else if (v < y2[i]) t = 3 + 5 * ((v - y1[i]) / Math.max(0.01, y2[i] - y1[i])) + 1.6 * gnz(x * 16, v * 16);
        else {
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
    for (let k = 0; k < 3; k++) {
      const x0 = yard.x + k * 0.036;
      put(x0, x0 + 0.024, yard.v - 0.03, yard.v, (t, u, w) =>
        w < 0.18 && (u < 0.3 || u > 0.7) ? 49.5 + k * 0.4 : 44 + k
      );
    }
    {
      const zg = 1 / (car.v - HOR + 0.03),
        cx = xv + (g0 + car.side * RDW * 0.5) / zg,
        hw = (RDW * 0.36) / zg;
      put(cx - hw, cx + hw, car.v - hw * 0.9, car.v, (t, u, w) => (w > 0.55 ? 38 : w < 0.25 ? 21 : 24));
    }
    let mn = 1e9,
      mx = -1e9;
    for (let k = 0; k < n; k++) {
      mn = Math.min(mn, base[k]);
      mx = Math.max(mx, base[k]);
    }
    return { base, mn, mx };
  }
  let F = null;
  function field(rw, rh, asp) {
    const key = `${rw}x${rh}x${asp.toFixed(3)}`;
    if (F && F.key === key) return F;
    const { base, mn, mx } = buildBase(rw, rh, asp);
    F = { key, rw, rh, asp, base, mn, mx, comp: new Float32Array(rw * rh), ck: -1, rk: '', runs: null };
    return F;
  }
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
    for (let a = Math.min(k, 8); a >= 1; a--) {
      const o = path[k - a];
      if (o === s) continue;
      patch(worldX(o.xn, asp), o.y + o.r * 0.4, o.r * 1.1, 16 + Math.min(22, (o.tp - 15) * 0.3) * 0.82 ** a, 10);
    }
    const x = worldX(s.xn, asp),
      y = s.y,
      r = s.r;
    if (s.tp > 60) patch(x, y, r * 3, 15 + Math.min(40, (s.tp - 15) * 0.16), 8);
    lump(x, y, r, s.tp, 14, s, 0);
    lump(x + Math.cos(s.b1) * r * 0.95, y + Math.sin(s.b1) * r * 0.5, r * 0.6, 15 + (s.tp - 15) * 0.8, 14, s, 1.7);
    lump(x + Math.cos(s.b2) * r * 1.0, y + Math.sin(s.b2) * r * 0.55, r * 0.45, 15 + (s.tp - 15) * 0.68, 14, s, 3.1);
  }
  // the bands as runs along each scan line, their ends placed where the temperature crosses the band edge:
  // per band (and NB for over the range) a flat list of [x0, x1, row] in cells
  function runs(k, hi) {
    const key = `${k}|${hi}`;
    if (F.rk === key) return F.runs;
    composite(k);
    F.rk = key;
    const { rw, rh, comp } = F,
      kq = NB / (hi - LO),
      out = Array.from({ length: NB + 1 }, () => []),
      bandOf = v => Math.min(NB, Math.max(0, Math.floor((v - LO) * kq)));
    for (let j = 0; j < rh; j++) {
      const r0 = j * rw;
      let b = bandOf(comp[r0]),
        x0 = 0;
      for (let i = 1; i < rw; i++) {
        const v1 = comp[r0 + i],
          b1 = bandOf(v1);
        if (b1 === b) continue;
        // the edge between the two cells' centres, where the temperature meets the band's edge
        const v0 = comp[r0 + i - 1],
          edge = LO + (b1 > b ? b + 1 : b) / kq,
          f = v1 !== v0 ? clamp((edge - v0) / (v1 - v0), 0, 1) : 0.5,
          x = i - 0.5 + f;
        out[b].push(x0, x, j);
        b = b1;
        x0 = x;
      }
      out[b].push(x0, rw, j);
    }
    F.runs = out;
    return out;
  }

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
  const clock = t => `${pad(hh)}:${pad((mm + Math.floor((t + 7) / 60)) % 60)}:${pad(Math.floor(t + 7) % 60)}`;

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) {
      const cw = 300,
        fw = w - cw - 150;
      return { f: [50, 130, fw, 680], col: [w - cw - 50, 130, cw, 680], fs: 22 };
    }
    const fh = clamp(h - 800, 380, 1100);
    return { f: [24, 250, w - 48, fh], col: [40, 250 + fh + 40, w - 80, h - fh - 330], fs: 24 };
  }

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

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        [fx, fy, fw, fh] = g.f,
        fs = g.fs,
        q = quant(lt, 12),
        s = path[k],
        pal = q < tPal ? pA : pB,
        hi = q < tAR ? HI0 : HI1,
        shut = q >= tNuc && q < tNuc + 4 * AF,
        ovOn = flip(q, 6),
        offTop = s.tp >= hi,
        spot = q >= tDet ? s.tp + (hash(Math.round(q * 12) * 1.37) - 0.5) * 0.4 : null,
        rw = port ? 120 : 160,
        rh = Math.round((rw * fh) / fw / 1.1),
        Fd = field(rw, rh, fw / fh),
        cw = fw / rw,
        ch = fh / rh;
      // the picture: flat bands, scan line by scan line (or the shutter's flat field)
      if (shut) FR(fx, fy, fw, fh, A(...pal.b[3]));
      else {
        const rs = runs(k, hi);
        for (let b = 0; b <= NB; b++) {
          const a = rs[b];
          if (!a.length) continue;
          X.fillStyle = b < NB ? A(...pal.b[b]) : ovOn ? A(pal.ov) : '#000';
          X.beginPath();
          for (let i = 0; i < a.length; i += 3)
            X.rect(fx + a[i] * cw, fy + a[i + 2] * ch, (a[i + 1] - a[i]) * cw + 0.6, ch + 0.6);
          X.fill();
        }
      }
      // the green crosses over it, and the frame
      {
        const nx = port ? 5 : 7,
          ny = Math.max(3, Math.round((nx * fh) / fw)),
          z = 16;
        pen(A('g'), 2.5);
        X.beginPath();
        for (let i = 0; i < nx; i++)
          for (let j = 0; j < ny; j++) {
            const x = fx + ((i + 0.5) / nx) * fw,
              y = fy + ((j + 0.5) / ny) * fh;
            X.moveTo(x - z, y);
            X.lineTo(x + z, y);
            X.moveTo(x, y - z);
            X.lineTo(x, y + z);
          }
        X.stroke();
        SR(fx, fy, fw, fh, A('a', 0.7), 2);
        T(
          `${clock(lt)}:${pad(Math.floor(lt * 24) % 24)}`,
          fx + 14,
          fy + fh - 18,
          FB(fs, 900),
          A('w'),
          'left',
          'middle'
        );
        if (flip(q, 1)) {
          X.fillStyle = A('r');
          X.beginPath();
          X.arc(fx + fw - 74, fy + 24, 7, 0, Math.PI * 2);
          X.fill();
        }
        T('LIVE', fx + fw - 14, fy + 24, FB(fs, 900), A('w'), 'right', 'middle');
      }
      if (q >= tNuc && q < tNuc + 0.7) lbox('NUC', fx + fw / 2, fy + fh * 0.62, fs * 1.4, 'w', shut, 'center');
      if (q >= tPal && q < tPal + 1.6 && (q > tPal + 0.5 || flip(q - tPal, 12)))
        lbox('PALETTE ▶ ' + pal.en, fx + fw - 14, fy + 50, fs, 'b', false, 'right', '#000');
      if (q >= tAR && q < tAR + 1.8 && (q > tAR + 0.5 || flip(q - tAR, 12)))
        lbox(`AUTO RANGE ▶ ${LO}…${HI1}°C`, fx + fw - 14, fy + 50, fs, 'b', false, 'right', '#000');
      // the tracking box, two anime frames late, the spot temperature boxed under it
      let lk = 0;
      if (q >= tDet && !shut) {
        const b = path[Math.max(0, stepAt(q - 2 * AF))],
          bx = fx + (worldX(b.xn, Fd.asp) / Fd.asp + 0.5) * fw,
          by = fy + b.y * fh;
        lk = !over && q >= tLk ? Math.min(3, Math.floor((q - tLk) * 12 + 1e-6) + 1) : 0;
        const hs = b.r * fh * (1.9 - lk * 0.22),
          intro = q - tDet < 0.4 && !flip(q - tDet, 12),
          bc = lk || offTop ? A('r') : A('w');
        if (!intro) {
          brackets(bx - hs, by - hs, hs * 2, hs * 2, hs * 0.35, bc, lk === 3 ? 5 : 3);
          if (lk === 3) SR(bx - hs, by - hs, hs * 2, hs * 2, A('r'), 2);
          pen(bc, 2);
          L(bx - hs * 0.2, by, bx + hs * 0.2, by);
          L(bx, by - hs * 0.2, bx, by + hs * 0.2);
          lbox(
            lk === 3 ? 'LOCK' : 'TGT-01',
            bx - hs,
            by - hs - fs * 1.6,
            fs * 0.9,
            lk === 3 ? 'r' : 'w',
            lk === 3,
            'left',
            '#000'
          );
          if (spot != null && (!offTop || ovOn))
            lbox(
              offTop ? 'OVER' : spot.toFixed(1) + '°C',
              bx - hs,
              by + hs + 6,
              fs * 1.1,
              offTop ? 'r' : 'w',
              true,
              'left'
            );
        }
      }
      // the title
      cap('THERMAL IMAGING', `熱画像監視   ${cam}  ${post}   ε ${emis}`, port ? 40 : 50, port ? 70 : 34, 30);
      // the stage, in a box: over the picture's top edge (landscape), under the title (portrait)
      {
        let i = PH.length - 1;
        while (i > 0 && q < PH[i][0]) i--;
        const [t0, en, jp, kk] = PH[i],
          d = q - t0,
          on = en === 'OVER RANGE' ? flip(d, 5) : en === 'SOURCE LOCKED' ? true : i > 0 && d < 0.5 && flip(d, 6),
          fe = FB(fs * 1.1, 900),
          bw = MW(en, fe) * 0.86 + MW(jp, FM(fs, 900)) + fs * 2.4,
          bx = port ? 40 : fx + fw - bw,
          by = port ? 170 : 40,
          bh = fs * 1.8;
        FR(bx, by, bw, bh, on ? A(kk) : '#000');
        SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, A(kk), 3);
        T(en, bx + fs * 0.7, by + bh / 2, fe, on ? '#000' : A(kk), 'left', 'middle', 0.86);
        T(jp, bx + bw - fs * 0.7, by + bh / 2, FM(fs, 900), on ? '#000' : A(kk), 'right', 'middle');
        T(
          `STEP ${pad(i + 1)}/${pad(PH.length)}`,
          port ? w - 40 : bx - 16,
          by + bh / 2,
          FC(fs, 700),
          A('a'),
          'right',
          'middle'
        );
      }
      // the readouts: SPOT big, MAX and MIN under it; then the band scale with its OVER swatch and SPOT pointer
      {
        const [cx, cy, cwid, chh] = g.col,
          mx = Math.max(Fd.mx, s.tp),
          rows = [
            [
              'SPOT',
              '測定点',
              spot == null ? '---.-' : spot >= hi ? '---.-' : tfmt(spot),
              spot != null && spot >= hi,
              'b',
            ],
            ['MAX', '最高温度', mx >= hi ? '---.-' : tfmt(mx), mx >= hi, 'w'],
            ['MIN', '最低温度', tfmt(Fd.mn), false, 'w'],
          ],
          two = port,
          rH = two ? 130 : 118;
        rows.forEach(([en, jp, v, bad, kk], i) => {
          const x = two ? cx + (i ? (i - 1) * (cwid / 2) : 0) : cx,
            y = two ? cy + (i ? rH * 1.25 : 0) : cy + i * rH,
            z = i === 0 ? (two ? 100 : 84) : two ? 56 : 52;
          T(en + '  ' + jp, x, y + 12, FC(fs, 700), A('a'), 'left', 'middle');
          if (!bad || flip(q, 6)) T(v, x, y + 22 + z, FB(z, 900), A(bad ? 'r' : kk), 'left', 'alphabetic', 0.8);
          T('°C', x + MW('000.0', FB(z, 900)) * 0.8 + 10, y + 22 + z, FB(fs, 900), A('a'), 'left', 'alphabetic');
        });
        // the band scale: a column of swatches (a row in portrait), the hottest at the top (right)
        const sy = two ? cy + rH * 2.6 : cy + rH * 3 + 10,
          sh = two ? 70 : cy + chh - sy,
          n = NB + 1,
          sw = two ? cwid / n : 64,
          sp = two ? sw : sh / n,
          spotB = spot == null ? -1 : Math.min(NB, Math.max(0, Math.floor(((spot - LO) * NB) / (hi - LO))));
        for (let b = 0; b < n; b++) {
          const c = b < NB ? A(...pal.b[b]) : A(pal.ov),
            x = two ? cx + b * sw : cx,
            y = two ? sy : sy + (n - 1 - b) * sp;
          if (two) FR(x + 1, y, sw - 2, 40, c);
          else FR(x, y + 1, sw, sp - 2, c);
          if (b === NB)
            T(
              'OVER',
              two ? x + sw / 2 : x + sw + 12,
              two ? y + 58 : y + sp / 2,
              FB(fs * 0.8, 900),
              A(pal.ov),
              two ? 'center' : 'left',
              'middle'
            );
          else if (b % 3 === 0)
            T(
              String(Math.round(LO + (b * (hi - LO)) / NB)),
              two ? x : x + sw + 12,
              two ? y + 58 : y + sp,
              FB(fs * 0.8, 900),
              A('a'),
              two ? 'left' : 'left',
              'middle'
            );
          if (b === spotB) {
            X.fillStyle = A('w');
            X.beginPath();
            if (two) {
              X.moveTo(x + sw / 2, y - 4);
              X.lineTo(x + sw / 2 - 10, y - 20);
              X.lineTo(x + sw / 2 + 10, y - 20);
            } else {
              X.moveTo(x - 4, y + sp / 2);
              X.lineTo(x - 20, y + sp / 2 - 10);
              X.lineTo(x - 20, y + sp / 2 + 10);
            }
            X.fill();
          }
        }
        if (!two) {
          T(pal.en + '  ' + pal.jp, cx + sw + 80, sy + 12, FB(fs, 900), A('a'), 'left', 'middle');
          T(`${LO} … ${hi} °C`, cx + sw + 80, sy + 44, FC(fs, 700), A('a'), 'left', 'middle');
        } else T(`${pal.en} ${pal.jp}   ${LO} … ${hi} °C`, cx, sy - 30, FB(fs, 900), A('a'), 'left', 'middle');
      }
      // OVER RANGE across the sky, swapping at 2.5 Hz; SOURCE LOCKED a card at the picture's foot
      if ((over && q >= tOV) || lk === 3) {
        const ov = over,
          inv = ov ? flip(q - tOV, 5) : q - tLk > 1.2 || flip(q - tLk, 5),
          kk = ov ? 'r' : 'r',
          en = ov ? 'OVER RANGE' : 'SOURCE LOCKED',
          jp = ov ? '測定限界突破' : '熱源捕捉',
          pw = Math.min(fw - 60, 980),
          ph = Math.min(port ? 210 : 190, fh * 0.27),
          px = fx + (fw - pw) / 2,
          py = fy + fh * 0.07,
          c = inv ? '#000' : A(kk);
        FR(px - 8, py - 8, pw + 16, ph + 16, '#000');
        if (inv) FR(px, py, pw, ph, A(kk));
        SR(px + 3, py + 3, pw - 6, ph - 6, A(kk), 5);
        T(jp, px + pw / 2, py + ph * 0.25, FM(ph * 0.2, 900), c, 'center', 'middle');
        big(en, px + pw / 2, py + ph * 0.86, fitH(en, pw - 60, ph * 0.44), c, 'center');
      }
      X.restore();
    },
  });
});
