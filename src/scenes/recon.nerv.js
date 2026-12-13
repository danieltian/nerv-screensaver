import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, SR, brackets, flickered, lbox } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  S0 = 32, // the widest view, km
  NLV = 4, // zoom levels: ×1, ×4, ×16, ×64
  ZT = 8 * AF, // a zoom: four drawings on twos
  OCT = [16, 8, 4, 2, 1, 0.5, 0.25], // landform noise cell sizes, km
  FINE = [0.12, 0.06, 0.03], // finer relief for the close views
  TX = 8; // downlink tiles across

const TARGETS = [
  ['RELAY STATION', '中継基地'],
  ['SUPPLY DEPOT', '補給基地'],
  ['FORWARD BASE', '前線基地'],
  ['POWER SUBSTATION', '変電施設'],
  ['FUEL DEPOT', '燃料施設'],
  ['RADAR SITE', '電探施設'],
];

/* Satellite recon, NERV version: the topographic map (27397: TOKYO-3 in red line work over contour lines, one green
   two-line box). The reconnaissance image is drawn as thin topographic line work in one colour: contour lines of the
   invented ground (every fifth heavier), the coast, the river and highways as double lines, the city a street grid
   with a diamond at each avenue crossing, the target compound's fence, sheds, tanks and pad. One green box names it,
   SATELLITE RECON / TOPOGRAPHICAL MAP ×n.
   - each view comes down tile by tile (its lines appear a tile at a time); a target box is picked over the next view
     (flashing on twos) and the view zooms into it in four hard cuts, ×1 → ×4 → ×16 → ×64;
   - the ×64 view arrives raw (contours on a coarse grid, angular) and ENHANCE redraws it fine, row by row under a
     scan line; the lock brackets close on the compound in four drawings, and TARGET ACQUIRED / 目標捕捉 cuts in with
     the target's name, swapping solid and outlined, then held;
   - the zoom ladder, the pass data, the clock and the state stand beside the map.
   Same ground, views, timeline and sounds as the original (recon.js). */

// contour segments [x0, y0, x1, y1] (grid units) of a field on an (nx+1) × (ny+1) grid, by marching squares
const TB = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [
    [3, 0],
    [2, 1],
  ],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [
    [3, 2],
    [0, 1],
  ],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];
function contour(F, nx, ny, lev, out, tag) {
  const N1 = nx + 1;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = F[j * N1 + i],
        b = F[j * N1 + i + 1],
        c = F[(j + 1) * N1 + i + 1],
        d = F[(j + 1) * N1 + i],
        k = (a > lev ? 8 : 0) | (b > lev ? 4 : 0) | (c > lev ? 2 : 0) | (d > lev ? 1 : 0);
      if (!k || k === 15) continue;
      const e = q =>
        q === 0
          ? [i + (lev - a) / (b - a), j]
          : q === 1
            ? [i + 1, j + (lev - b) / (c - b)]
            : q === 2
              ? [i + (lev - d) / (c - d), j + 1]
              : [i, j + (lev - a) / (d - a)];
      for (const [p, q] of TB[k]) {
        const [x0, y0] = e(p),
          [x1, y1] = e(q);
        out.push([x0 / nx, y0 / ny, x1 / nx, y1 / ny, tag]);
      }
    }
}

// a box of two lines split by a rule (27397's TOKYO-3 / TOPOGRAPHICAL MAP); x as al says
function box2(l1, l2, x, y, fs, k, al = 'left') {
  const f1 = FB(fs * 1.25, 900),
    f2 = FB(fs * 0.8, 800),
    w = Math.max(MW(l1, f1) * 0.86, MW(l2, f2) * 0.9) + fs * 1.3,
    h = fs * 3.1,
    bx = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x,
    c = A(k);
  FR(bx, y, w, h, '#000');
  SR(bx + 1.5, y + 1.5, w - 3, h - 3, c, Math.max(2, fs * 0.1));
  T(l1, bx + fs * 0.65, y + fs * 1.15, f1, c, 'left', 'middle', 0.86);
  FR(bx + fs * 0.55, y + fs * 1.95, w - fs * 1.1, Math.max(1.5, fs * 0.07), c);
  T(l2, bx + fs * 0.65, y + fs * 2.5, f2, c, 'left', 'middle', 0.9);
  return [w, h];
}
// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

EVN('recon', { tv: 1.1, eoe: 1, rb: 1.4 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    seed = ri(1, 1e9),
    pal = E.id === 'rb' ? pick(['b', 'w', 'false']) : E.id === 'eoe' ? pick(['g', 'w', 'g']) : pick(['g', 'w', 'c']),
    tgt = pick(TARGETS),
    sat = pick(['KH', 'RS', 'NV', 'JS']) + '-' + ri(2, 9),
    pass = ri(120, 4800),
    alt = rr(420, 780),
    incl = rr(96.2, 98.4),
    sun = rr(22, 61),
    cloud = ri(0, 14),
    utc0 = ri(0, 86399),
    date = `${E.yr || new Date().getFullYear()}.${pad(ri(1, 12))}.${pad(ri(1, 28))}`,
    E0 = ri(300, 700),
    N0 = ri(3500, 4100);
  const hh = (i, j, s) => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = Math.imul(h ^ (h >>> 16), 2246822519);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  const vn = (x, y, s) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = x - ix,
      fy = y - iy,
      sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy),
      a = hh(ix, iy, s),
      b = hh(ix + 1, iy, s),
      c = hh(ix, iy + 1, s),
      d = hh(ix + 1, iy + 1, s);
    return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
  };
  const AMP = OCT.map((_, i) => 0.5 ** i),
    ASUM = AMP.reduce((a, b) => a + b, 0),
    oct = (x, y, i) => (AMP[i] * vn(x / OCT[i] + i * 17.3, y / OCT[i] - i * 9.1, i + 1)) / ASUM;
  const Pt = [rr(-0.22, 0.22) * S0, rr(-0.12, 0.12) * S0],
    inCity = chance(0.45),
    Cc = inCity ? [Pt[0] + rr(-1.2, 1.2), Pt[1] + rr(-1, 1)] : [Pt[0] + pick([-1, 1]) * rr(2.6, 4), Pt[1] + rr(-2, 2)],
    Rc = rr(3.2, 5.5),
    ac = rr(-0.6, 0.6),
    [cc, sc] = [Math.cos(ac), Math.sin(ac)],
    BU = rr(0.12, 0.16),
    BV = rr(0.09, 0.12),
    af0 = rr(-0.8, 0.8),
    FWd = rr(0.3, 0.5),
    FHd = rr(0.22, 0.38),
    sea0 = chance(0.55) ? { a: rr(0, Math.PI * 2), lv: rr(0.36, 0.42) } : null,
    fThr = rr(0.6, 0.66),
    rv = { a: rr(0, Math.PI), q0: 0, p: [rr(0, 6), rr(0, 6), rr(0, 6)], w: rr(0.09, 0.15) },
    hw = Array.from({ length: 2 }, () => ({ a: rr(0, Math.PI), c: 0, p: rr(0, 6), w: 0.03 })),
    at = rr(-0.5, 0.5),
    [ct, st] = [Math.cos(at), Math.sin(at)],
    HU = rr(0.07, 0.09),
    HV = rr(0.05, 0.065);
  const LC = lf => 0.5 + (lf - 0.5) * 2.1,
    land = (x, y, a) =>
      LC(OCT.reduce((v, _, i) => v + oct(x, y, i), 0)) + 0.55 * ((x * Math.cos(a) + y * Math.sin(a)) / S0);
  let sea = sea0;
  if (sea && Math.min(land(...Pt, sea.a), land(...Cc, sea.a)) < sea.lv + 0.08) {
    sea.a += Math.PI;
    if (Math.min(land(...Pt, sea.a), land(...Cc, sea.a)) < sea.lv + 0.08) sea = null;
  }
  const rvQ = s =>
    0.9 * Math.sin(s * 0.3 + rv.p[0]) + 0.3 * Math.sin(s * 1.1 + rv.p[1]) + 0.07 * Math.sin(s * 3.7 + rv.p[2]);
  {
    const s = Pt[0] * Math.cos(rv.a) + Pt[1] * Math.sin(rv.a),
      q = -Pt[0] * Math.sin(rv.a) + Pt[1] * Math.cos(rv.a);
    rv.q0 = q - rvQ(s) + pick([-1, 1]) * rr(2, 6);
    const n = (h, P, d) => (h.c = -P[0] * Math.sin(h.a) + P[1] * Math.cos(h.a) + d);
    n(hw[0], Pt, pick([-1, 1]) * rr(0.25, 0.6));
    n(hw[1], Cc, rr(-0.6, 0.6));
    const d = -Pt[0] * Math.sin(hw[1].a) + Pt[1] * Math.cos(hw[1].a) - hw[1].c;
    if (Math.abs(d) < 0.25) hw[1].c += d > 0 ? -0.35 : 0.35;
  }
  const sheds = [],
    tanks = [],
    padC = [rr(-0.3, 0.3) * HU, rr(-0.3, 0.3) * HV];
  for (let k = 0, ns = ri(2, 4); k < ns; k++) {
    const w = rr(0.02, 0.04),
      h = rr(0.012, 0.024),
      u = (k % 2 ? 1 : -1) * rr(0.25, 0.7) * (HU - w / 2 - 0.008),
      v = (k < 2 ? -1 : 1) * rr(0.2, 0.7) * (HV - h / 2 - 0.008);
    sheds.push([u - w / 2, v - h / 2, u + w / 2, v + h / 2, rr(0.78, 0.95)]);
  }
  {
    const n = ri(2, 5),
      tu = (padC[0] > 0 ? -1 : 1) * HU * 0.55,
      tv = (padC[1] > 0 ? -1 : 1) * HV * 0.5;
    for (let k = 0; k < n; k++) tanks.push([tu + (k - (n - 1) / 2) * 0.016, tv, rr(0.005, 0.007)]);
  }
  const PR = Math.min(HU, HV) * 0.32;
  const off = Array.from({ length: NLV }, (_, k) =>
      k === NLV - 1 ? [rr(-0.1, 0.1), rr(-0.08, 0.08)] : [rr(-0.24, 0.24), rr(-0.18, 0.18)]
    ),
    Sk = k => S0 / 4 ** k,
    Ck = k => (k === 0 ? [0, 0] : [Pt[0] - off[k][0] * Sk(k), Pt[1] - off[k][1] * Sk(k)]);
  const lv = [];
  {
    let t = 0.3;
    for (let k = 0; k < NLV; k++) {
      const o = { t0: t, rate: k ? 2 : 1 };
      lv.push(o);
      if (k < NLV - 1) {
        o.t1 = t + (k ? 0.8 : 1.7);
        o.tb = Math.round((o.t1 + rr(0.25, 0.4)) * 24) * AF;
        o.tz = Math.round((o.tb + rr(0.65, 0.8)) * 24) * AF;
        t = o.tz + ZT + AF;
      }
    }
  }
  const L3 = lv[NLV - 1];
  L3.t1 = L3.t0 + 0.8;
  const tE0 = Math.round((L3.t1 + rr(0.35, 0.5)) * 24) * AF,
    tL = tE0 + 1.35,
    tAcq = tL + ZT,
    DUR = tAcq + 2.7;
  const phase = lt => {
    for (let k = NLV - 1; k > 0; k--) {
      const tz = lv[k - 1].tz;
      if (lt >= tz + ZT) return [k, null];
      if (lt >= tz) return [k - 1, Math.min(4, Math.floor((lt - tz) / (2 * AF)) + 1) / 4];
    }
    return [0, null];
  };

  /* ---------- the map's line work, per view ---------- */
  // the relief: the original's landform, with three finer octaves for the close views, and its sea
  const elev = (x, y) => {
    let v = 0;
    for (let i = 0; i < OCT.length; i++) v += oct(x, y, i);
    for (let i = 0; i < FINE.length; i++)
      v += (0.5 ** (OCT.length + i) * vn(x / FINE[i] + i * 5.7, y / FINE[i] - i * 3.3, 20 + i)) / ASUM;
    return LC(v) + (sea ? 0.55 * ((x * Math.cos(sea.a) + y * Math.sin(sea.a)) / S0) : 0);
  };
  const inCityAt = (x, y) => Math.hypot(x - Cc[0], y - Cc[1]) < Rc * 0.92;
  // the tiles' arrival order: row by row, a little shuffled inside each row (as the original)
  const order = ny => {
    const o = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < TX; i++) o.push([i, j, j + hh(i, j, 61) * 0.9]);
    const rank = new Int32Array(TX * ny);
    o.sort((a, b) => a[2] - b[2]).forEach((q, r) => (rank[q[1] * TX + q[0]] = r));
    return rank;
  };
  const maps = new Map();
  // a view's contour lines on an n-across grid, sorted by the tile they lie in; cnt[r] = segments in the first r tiles
  function mapOf(k, asp, n) {
    const key = `${k}|${asp.toFixed(3)}|${n}`;
    let m = maps.get(key);
    if (m) return m;
    const nx = n,
      ny = Math.max(4, Math.round(n * asp)),
      S = Sk(k),
      [cx, cy] = Ck(k),
      x0 = cx - S / 2,
      y0 = cy - (S * asp) / 2,
      F = new Float32Array((nx + 1) * (ny + 1));
    let lo = 1e9,
      hi = -1e9;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const v = elev(x0 + (i / nx) * S, y0 + (j / ny) * S * asp);
        F[j * (nx + 1) + i] = v;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    const base = sea ? Math.max(lo, sea.lv) : lo,
      raw = (hi - base) / 13,
      p = 10 ** Math.floor(Math.log10(raw || 1e-3)),
      step = [1, 2, 2.5, 5, 10].map(q => q * p).find(q => q >= raw) || raw,
      segs = [];
    for (let i = Math.ceil(base / step); i * step < hi; i++)
      if (!sea || i * step > sea.lv + step * 0.3) contour(F, nx, ny, i * step, segs, i % 5 === 0 ? 1 : 0);
    if (sea) contour(F, nx, ny, sea.lv, segs, 2);
    const TY = Math.max(2, Math.round(TX * asp)),
      rank = order(TY),
      kept = [];
    for (const s of segs) {
      const mx = (s[0] + s[2]) / 2,
        my = (s[1] + s[3]) / 2;
      if (s[4] !== 2 && inCityAt(x0 + mx * S, y0 + my * S * asp)) continue;
      s.push(rank[clamp(Math.floor(my * TY), 0, TY - 1) * TX + clamp(Math.floor(mx * TX), 0, TX - 1)]);
      kept.push(s);
    }
    kept.sort((a, b) => a[5] - b[5]);
    const cnt = new Int32Array(TX * TY + 1);
    let r = 0;
    kept.forEach((s, i) => {
      while (r < s[5]) cnt[++r] = i;
    });
    while (r < TX * TY) cnt[++r] = kept.length;
    m = { segs: kept, cnt, nT: TX * TY, TY };
    maps.set(key, m);
    if (maps.size > 24) maps.delete(maps.keys().next().value);
    return m;
  }
  const tilesDue = (k, lt, nT) =>
    lt < lv[k].t0 ? 0 : clamp(Math.floor(((lt - lv[k].t0) / (lv[k].t1 - lv[k].t0)) * nT) + 1, 0, nT);

  // the view's map transform: world km → screen units
  const vmap = (k, v) => {
    const S = Sk(k),
      [cx, cy] = Ck(k),
      p = v.w / S;
    return { p, f: (x, y) => [v.x + v.w / 2 + (x - cx) * p, v.y + v.h / 2 + (y - cy) * p] };
  };
  // contour segments [0, upto) of map m in rect v, optionally only rows [ya, yb) of the view
  function contours(m, v, upto, ya = 0, yb = 1) {
    for (const tag of [0, 1, 2]) {
      pen(A('r', tag ? 1 : 0.8), tag === 2 ? 2.6 : tag ? 1.8 : 1.1);
      X.beginPath();
      for (let i = 0; i < upto; i++) {
        const s = m.segs[i];
        if (s[4] !== tag) continue;
        const my = (s[1] + s[3]) / 2;
        if (my < ya || my >= yb) continue;
        X.moveTo(v.x + s[0] * v.w, v.y + s[1] * v.h);
        X.lineTo(v.x + s[2] * v.w, v.y + s[3] * v.h);
      }
      X.stroke();
    }
  }
  // the built line work: city streets, river, highways, the compound
  function works(k, v, wm = 1) {
    const { p, f } = vmap(k, v),
      C = A('r', wm > 1 ? 0.6 : 1),
      W2 = (u, w) => f(Pt[0] + u * ct - w * st, Pt[1] + u * st + w * ct),
      fence = (m, d) =>
        [
          [-HU - d, -HV - d],
          [HU + d, -HV - d],
          [HU + d, HV + d],
          [-HU - d, HV + d],
        ].forEach(([u, w], i) => (i ? X.lineTo(...W2(u, w)) : X.moveTo(...W2(u, w))));
    // the city: a street grid as fine as the view allows, clipped to its circle and kept off the compound, a diamond
    // on each crossing once the blocks are large
    const mul = [1, 5, 10, 20].find(q => BU * q * p >= 28) || 40,
      su = BU * mul,
      sv = BV * (mul === 1 ? 1 : mul * 0.8);
    X.save();
    X.beginPath();
    X.rect(v.x - 50, v.y - 50, v.w + 100, v.h + 100);
    fence(0, 0.02);
    X.closePath();
    X.clip('evenodd');
    pen(C, 1.4 * wm);
    X.beginPath();
    for (let m = Math.ceil(-Rc / su); m * su < Rc; m++) {
      const u = m * su,
        l = Math.sqrt(Rc * Rc - u * u);
      X.moveTo(...f(Cc[0] + u * cc + l * sc, Cc[1] + u * sc - l * cc));
      X.lineTo(...f(Cc[0] + u * cc - l * sc, Cc[1] + u * sc + l * cc));
    }
    for (let m = Math.ceil(-Rc / sv); m * sv < Rc; m++) {
      const q = m * sv,
        l = Math.sqrt(Rc * Rc - q * q);
      X.moveTo(...f(Cc[0] - q * sc + l * cc, Cc[1] + q * cc + l * sc));
      X.lineTo(...f(Cc[0] - q * sc - l * cc, Cc[1] + q * cc - l * sc));
    }
    X.stroke();
    const ds = Math.min(su, sv) * p * 0.2;
    if (ds > 7) {
      X.beginPath();
      for (let a = Math.ceil(-Rc / su); a * su < Rc; a++)
        for (let b = Math.ceil(-Rc / sv); b * sv < Rc; b++) {
          const u = (a + 0.5) * su,
            q = (b + 0.5) * sv;
          if (u * u + q * q > Rc * Rc * 0.85) continue;
          const [x, y] = f(Cc[0] + u * cc - q * sc, Cc[1] + u * sc + q * cc);
          if (x < v.x - ds || x > v.x + v.w + ds || y < v.y - ds || y > v.y + v.h + ds) continue;
          X.moveTo(x, y - ds);
          X.lineTo(x + ds, y);
          X.lineTo(x, y + ds);
          X.lineTo(x - ds, y);
          X.closePath();
        }
      X.stroke();
    }
    X.restore();
    // the river and the highways: double lines once they are wide enough, single before
    const S = Sk(k),
      [cx, cy] = Ck(k),
      R = S * 0.9,
      along = (a, fn, w) => {
        const ca = Math.cos(a),
          sa = Math.sin(a),
          s0 = cx * ca + cy * sa,
          sides = w * p > 4 ? [-w / 2, w / 2] : [0];
        for (const o of sides) {
          X.beginPath();
          for (let i = 0; i <= 64; i++) {
            const s = s0 - R + (i / 64) * R * 2,
              q = fn(s) + o,
              [x, y] = f(s * ca - q * sa, s * sa + q * ca);
            i ? X.lineTo(x, y) : X.moveTo(x, y);
          }
          X.stroke();
        }
      };
    pen(C, 2 * wm);
    along(rv.a, s => rv.q0 + rvQ(s), rv.w);
    pen(C, 1.4 * wm);
    for (const h of hw) along(h.a, s => h.c + 0.25 * Math.sin(s * 0.2 + h.p), h.w * 3);
    // the compound: the fence, and from ×16 the sheds, tanks and pad
    if (k === 0) return;
    pen(C, 2 * wm);
    X.beginPath();
    fence(0, 0);
    X.closePath();
    X.stroke();
    if (k < 2) return;
    pen(C, 1.5 * wm);
    X.beginPath();
    for (const b of sheds) {
      X.moveTo(...W2(b[0], b[1]));
      X.lineTo(...W2(b[2], b[1]));
      X.lineTo(...W2(b[2], b[3]));
      X.lineTo(...W2(b[0], b[3]));
      X.closePath();
      // the roof's ridge
      X.moveTo(...W2((b[0] + b[2]) / 2, b[1]));
      X.lineTo(...W2((b[0] + b[2]) / 2, b[3]));
    }
    for (const t of [...tanks, [padC[0], padC[1], PR]]) {
      const [x, y] = W2(t[0], t[1]);
      X.moveTo(x + t[2] * p, y);
      X.arc(x, y, t[2] * p, 0, Math.PI * 2);
    }
    X.stroke();
    if (PR * p > 14) {
      const [x, y] = W2(padC[0], padC[1]);
      T('H', x, y, FB(PR * p, 900), C, 'center', 'middle');
    }
  }
  // one view at lt: its tiles that are in, its built line work once its tiles are all in
  function view(k, v, lt, asp) {
    const m = mapOf(k, asp, 72),
      n = tilesDue(k, lt, m.nT),
      raw = k === NLV - 1 && lt < tL - 0.25;
    // the built lines, only over the tiles that are in
    const inTiles = (mm, nn, fn) => {
      if (nn <= 0) return;
      if (nn >= mm.nT) return fn();
      const rank = order(mm.TY);
      X.save();
      X.beginPath();
      for (let j = 0; j < mm.TY; j++)
        for (let i = 0; i < TX; i++)
          if (rank[j * TX + i] < nn) X.rect(v.x + (i / TX) * v.w, v.y + (j / mm.TY) * v.h, v.w / TX, v.h / mm.TY);
      X.clip();
      fn();
      X.restore();
    };
    const clipRows = (a, b, fn) => {
      X.save();
      X.beginPath();
      X.rect(v.x - 2, v.y + a * v.h, v.w + 4, (b - a) * v.h);
      X.clip();
      fn();
      X.restore();
    };
    if (k < NLV - 1) {
      contours(m, v, m.cnt[n]);
      inTiles(m, n, () => works(k, v));
    } else if (lt < tE0) {
      // ×64 arrives raw: contours on a coarse grid, the built lines heavy and dim
      const mc = mapOf(k, asp, 14);
      contours(mc, v, mc.cnt[n]);
      inTiles(m, n, () => works(k, v, 3));
    } else {
      // ENHANCE: fine above the scan line (rows on twos), raw under it
      const d = tL - 0.25 - tE0,
        u = raw ? clamp(Math.floor((lt - tE0) * 12) / (d * 12), 0, 1) : 1,
        mc = mapOf(k, asp, 14);
      contours(m, v, m.cnt[m.nT], 0, u);
      clipRows(0, u, () => works(k, v));
      if (u < 1) {
        contours(mc, v, mc.cnt[mc.nT], u, 1);
        clipRows(u, 1, () => works(k, v, 3));
        pen(A('w'), 2.5);
        X.beginPath();
        X.moveTo(v.x, v.y + u * v.h);
        X.lineTo(v.x + v.w, v.y + u * v.h);
        X.stroke();
      }
    }
    // the tiles still to come: a dim grid over them
    if (n < m.nT) {
      const TY = m.TY,
        rank = order(TY);
      pen(A('r', 0.35), 1, [4, 6]);
      X.beginPath();
      for (let j = 0; j < TY; j++)
        for (let i = 0; i < TX; i++)
          if (rank[j * TX + i] >= n) X.rect(v.x + (i / TX) * v.w, v.y + (j / TY) * v.h, v.w / TX, v.h / TY);
      X.stroke();
      X.setLineDash([]);
    }
  }

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) {
      const cw = 270,
        vx = 50,
        vw = w - cw - 100;
      return { v: { x: vx, y: 50, w: vw, h: 800 }, col: [w - cw - 30, 50, cw, 800], fs: 22 };
    }
    const vw = w - 60,
      vh = clamp(h - 700, 520, 1240);
    return { v: { x: 30, y: 230, w: vw, h: vh }, col: [30, 230 + vh + 40, w - 60, h - vh - 310], fs: 24 };
  }
  function status(lt, k, zp, n, nT) {
    if (lt >= tAcq) return ['TARGET ACQUIRED', '目標捕捉', 'r'];
    if (zp != null) return [`ZOOM ×${4 ** (k + 1)}`, '拡大', 'g'];
    if (k === NLV - 1 && lt >= tL) return ['TARGET LOCK', '目標固定', 'r'];
    if (k === NLV - 1 && lt >= tE0) return ['IMAGE ENHANCEMENT', '画像強調', 'b'];
    if (n < nT) return [`DOWNLINK ${pad(n)}/${pad(nT)}`, '受信中', 'a'];
    if (k === NLV - 1) return ['RAW IMAGE', '解像度不足', 'a'];
    if (lt >= lv[k].tb) return [`AREA SELECTED ×${4 ** (k + 1)}`, '目標区域', 'g'];
    return ['SEARCHING', '探索中', 'a'];
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (let k = 0; k < NLV; k++) {
        if (lt >= lv[k].t0 && lt < lv[k].t1) chatS('chatter');
        if (k < NLV - 1) {
          once('b' + k, lt >= lv[k].tb, () => sfx('blip', 1700 + k * 250));
          once('z' + k, lt >= lv[k].tz, () => sfx('relay'));
        }
      }
      if (lt >= tE0 && lt < tL) chatS('type');
      once('e', lt >= tE0, () => sfx('field'));
      once('l', lt >= tL, () => sfx('lock'));
      once('a', lt >= tAcq, () => sfx('stamp'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        v = g.v,
        asp = v.h / v.w,
        fs = g.fs,
        [k, zp] = phase(lt),
        kv = zp != null ? k + 1 : k,
        m = mapOf(k, asp, 72),
        n = tilesDue(k, lt, m.nT);
      // the map, clipped to its rect; through a zoom, the old view blown up about the box in four hard steps
      X.save();
      X.beginPath();
      X.rect(v.x, v.y, v.w, v.h);
      X.clip();
      if (zp != null) {
        const s = 4 ** zp,
          [bx, by] = vmap(k, v).f(...Ck(k + 1)),
          cx = v.x + v.w / 2,
          cy = v.y + v.h / 2,
          ox = bx + (cx - bx) * zp,
          oy = by + (cy - by) * zp;
        X.translate(ox, oy);
        X.scale(s, s);
        X.translate(-bx, -by);

        view(k, v, lt, asp);
      } else view(k, v, lt, asp);
      X.restore();
      // the frame and its corner ticks
      SR(v.x, v.y, v.w, v.h, A('r', 0.6), 2);
      brackets(v.x - 8, v.y - 8, v.w + 16, v.h + 16, 28, A('r'), 3);
      // the target box over the next view: flashing on twos from its pick to the zoom
      if (zp == null && k < NLV - 1 && lt >= lv[k].tb && n >= m.nT) {
        const [bx, by] = vmap(k, v).f(...Ck(k + 1)),
          bw = v.w / 4,
          bh = v.h / 4,
          on = flip(lt, 12);
        pen(on ? A('w') : A('g'), 3);
        X.strokeRect(bx - bw / 2, by - bh / 2, bw, bh);
        lbox(
          `×${4 ** (k + 1)}  AREA ${pad(k + 1)}`,
          bx - bw / 2,
          by - bh / 2 - fs * 1.6,
          fs * 0.9,
          'g',
          on,
          'left',
          '#000'
        );
      }
      // the lock: brackets close on the compound in four drawings, then a red box
      if (k === NLV - 1 && zp == null && lt >= tL) {
        const { p, f } = vmap(k, v),
          [cx, cy] = f(...Pt),
          lk = Math.min(4, Math.floor((lt - tL) * 12) + 1),
          r = Math.max(HU, HV) * p * (1.25 + (4 - lk) * 0.45),
          c = lt >= tAcq ? A('r') : flip(lt, 12) ? A('w') : A('g');
        brackets(cx - r, cy - r, r * 2, r * 2, r * 0.35, c, 5);
        if (lt >= tAcq) SR(cx - r, cy - r, r * 2, r * 2, A('r'), 2);
      }
      // the green label in the map's corner
      box2(
        'SATELLITE RECON  衛星偵察',
        `TOPOGRAPHICAL MAP  ×${4 ** kv}`,
        v.x + v.w - 30,
        lt >= tAcq ? v.y + 30 : v.y + v.h - fs * 3.1 - 30,
        fs,
        'g',
        'right'
      );
      // the column: zoom ladder, pass data, clock, state
      const [cx, cy, cw] = g.col,
        [se, sj, sk] = status(lt, k, zp, n, m.nT);
      if (!port) {
        T('ZOOM', cx, cy + 10, FB(fs, 900), A('r'), 'left', 'middle');
        for (let i = 0; i < NLV; i++) {
          const y = cy + 36 + i * 76,
            act = i === kv,
            done = i < kv,
            c = A(act ? 'g' : 'r', done || act ? 1 : 0.45);
          if (act) FR(cx, y, cw, 64, c);
          else SR(cx + 1.5, y + 1.5, cw - 3, 61, c, 2);
          big('×' + 4 ** i, cx + 16, y + 50, 38, act ? '#000' : c, 'left');
          const km = Sk(i);
          T(
            km >= 1 ? km + ' km' : km * 1000 + ' m',
            cx + cw - 14,
            y + 34,
            FB(fs, 900),
            act ? '#000' : c,
            'right',
            'middle'
          );
        }
        const y0 = cy + 36 + NLV * 76 + 16,
          sec = utc0 + Math.floor(lt),
          [ex, ny] = Ck(kv),
          rows = [
            ['SAT', `${sat}  PASS ${pad(pass, 4)}`],
            ['ORBIT', `${alt.toFixed(0)} km / ${incl.toFixed(1)}°`],
            ['GRID', `${(E0 + ex).toFixed(2)} ${(N0 - ny).toFixed(2)}`],
            ['GSD', `${((Sk(kv) * 1000) / 360).toFixed(Sk(kv) >= 4 ? 1 : 2)} m`],
            ['SUN / CLOUD', `${sun.toFixed(1)}° / ${pad(cloud)} %`],
          ];
        rows.forEach(([a, b], i) => {
          T(a, cx, y0 + i * 30, FC(fs * 0.85, 700), A('r'), 'left', 'middle');
          T(b, cx + cw, y0 + i * 30, FC(fs * 0.85, 700), A('w', 0.9), 'right', 'middle');
        });
        T(
          `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
          cx,
          y0 + rows.length * 30 + 52,
          FB(56, 900),
          A('w'),
          'left',
          'alphabetic',
          0.8
        );
        T('UTC  ' + date, cx, y0 + rows.length * 30 + 80, FC(fs * 0.8, 700), A('r'), 'left');
        const sy = cy + 800 - 100,
          on = sk === 'r' || sk === 'g' ? flip(lt, 5) || lt - tAcq > 1.2 : false;
        if (on) FR(cx, sy, cw, 100, A(sk));
        SR(cx + 1.5, sy + 1.5, cw - 3, 97, A(sk), 3);
        T(sj, cx + 14, sy + 30, FM(26, 900), on ? '#000' : A(sk), 'left', 'middle');
        T(
          se,
          cx + 14,
          sy + 74,
          FB(Math.min(30, fitH(se, cw - 28, 99) / 0.72), 900),
          on ? '#000' : A(sk),
          'left',
          'middle',
          0.62
        );
      } else {
        const bw = (cw - 30) / 4;
        for (let i = 0; i < NLV; i++) {
          const x = cx + i * (bw + 10),
            act = i === kv,
            done = i < kv,
            c = A(act ? 'g' : 'r', done || act ? 1 : 0.45);
          if (act) FR(x, cy, bw, 80, c);
          else SR(x + 1.5, cy + 1.5, bw - 3, 77, c, 2);
          big('×' + 4 ** i, x + bw / 2, cy + 60, 42, act ? '#000' : c, 'center');
        }
        const on = sk === 'r' || sk === 'g' ? flip(lt, 5) || lt - tAcq > 1.2 : false,
          sy = cy + 110;
        if (on) FR(cx, sy, cw, 90, A(sk));
        SR(cx + 1.5, sy + 1.5, cw - 3, 87, A(sk), 3);
        T(
          se,
          cx + 18,
          sy + 46,
          FB(Math.min(34, (fitH(se, cw * 0.62, 99) / 0.72) * 0.62), 900),
          on ? '#000' : A(sk),
          'left',
          'middle',
          0.86
        );
        T(sj, cx + cw - 18, sy + 46, FM(30, 900), on ? '#000' : A(sk), 'right', 'middle');
        const sec = utc0 + Math.floor(lt),
          [ex, ny] = Ck(kv);
        T(
          `${sat}  PASS ${pad(pass, 4)}   GRID ${(E0 + ex).toFixed(2)} ${(N0 - ny).toFixed(2)}`,
          cx,
          sy + 130,
          FC(fs, 700),
          A('r'),
          'left',
          'middle'
        );
        T(
          `GSD ${((Sk(kv) * 1000) / 360).toFixed(Sk(kv) >= 4 ? 1 : 2)} m   UTC ${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
          cx,
          sy + 164,
          FC(fs, 700),
          A('r'),
          'left',
          'middle'
        );
      }
      // the title over the map (portrait) or in the frame's corner (landscape)
      if (port) {
        big('SATELLITE RECON', 30, 120, 70, A('r'), 'left');
        T('衛星偵察   ' + date, 30, 170, FM(30, 900), A('r'), 'left', 'middle');
      }
      // TARGET ACQUIRED: a plate across the map's lower part, swapping solid and outlined, then held
      if (lt >= tAcq) {
        const inv = lt - tAcq > 1.2 || flip(lt - tAcq, 5),
          pw = Math.min(v.w - 80, 900),
          ph = port ? 220 : 200,
          px = v.x + (v.w - pw) / 2,
          py = v.y + v.h - ph - 40,
          c = inv ? '#000' : A('r');
        FR(px - 8, py - 8, pw + 16, ph + 16, '#000');
        if (inv) FR(px, py, pw, ph, A('r'));
        SR(px + 3, py + 3, pw - 6, ph - 6, A('r'), 5);
        T('目標捕捉', px + 30, py + ph * 0.3, FM(ph * 0.24, 900), c, 'left', 'middle');
        T(`${tgt[0]}  ${tgt[1]}`, px + pw - 30, py + ph * 0.3, FB(ph * 0.12, 900), c, 'right', 'middle');
        big('TARGET ACQUIRED', px + pw / 2, py + ph * 0.88, fitH('TARGET ACQUIRED', pw - 60, ph * 0.4), c, 'center');
      }
      X.restore();
    },
  });
});
