import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, brackets, flickered, lbox, seven } from '../core/draw.js';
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
  S0 = 32, // the widest view, km
  NLV = 4, // zoom levels: ×1, ×4, ×16, ×64
  ZT = 8 * AF, // a zoom: four drawings on twos
  LS = 360, // the image raster's long side, px
  OCT = [16, 8, 4, 2, 1, 0.5, 0.25]; // landform noise cell sizes, km

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped).
   X.restore() after. */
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
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

const TARGETS = [
  ['RELAY STATION', '中継基地'],
  ['SUPPLY DEPOT', '補給基地'],
  ['FORWARD BASE', '前線基地'],
  ['POWER SUBSTATION', '変電施設'],
  ['FUEL DEPOT', '燃料施設'],
  ['RADAR SITE', '電探施設'],
];

/* Satellite recon (衛星偵察). Not in the reference videos: an original screen in the monitors' vocabulary. A
   reconnaissance pass over invented ground, imaged as a posterised monochrome (or false-colour) raster: landform
   noise for hills, forest and a coast, a river, highways, a patchwork of fields, a city on a rotated street grid
   whose blocks resolve into lots, roofs and their shadows, and the target, a fenced compound of sheds, tanks and a
   pad. The arc: the ×1 view (GSD ≈ 90 m) comes down tile by tile in a mosaic, one tile an anime frame; a box is
   picked around the target (two-cel flash on twos), the view zooms into it in four drawings on twos (the old
   image blown up, pixels and all), and the ×4 view's tiles arrive over the blow-up two an anime frame. Again for
   ×16, then ×64, which arrives raw (5-px blocks, every other line dark); ENHANCE resolves it block by block, row
   after row with a scan line, and the lock brackets close on the compound in four drawings: TARGET ACQUIRED /
   目標捕捉 (the status block swaps solid ↔ outline at 2.5 a second, then holds). The locator keeps the ×1 image with
   the nested boxes of every zoom. Laid out on a side spine: a solid strip down the left edge carries the title (the
   English rotated, the kanji stacked), the satellite, the UTC clock, the pass data and the status block; the image
   fills the middle, the locator, zoom ladder and target card stand in a column alongside (geo). Each view's raster is made a tile at a time as the tiles arrive (≈0.5 ms each) and
   kept; the screen is one board layer whose parts are drawn into it again only when they change. */
EV('recon', { tv: 1.1, eoe: 1, rb: 1.4 }, 'plan', () => {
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
    E0 = ri(300, 700), // grid easting / northing of the ×1 view's centre, km
    N0 = ri(3500, 4100);

  /* ---------- the ground ---------- */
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
  // the target, the city near it, the river and the highways (km, ×1 view centred on 0,0)
  const Pt = [rr(-0.22, 0.22) * S0, rr(-0.12, 0.12) * S0],
    inCity = chance(0.45),
    Cc = inCity ? [Pt[0] + rr(-1.2, 1.2), Pt[1] + rr(-1, 1)] : [Pt[0] + pick([-1, 1]) * rr(2.6, 4), Pt[1] + rr(-2, 2)],
    Rc = rr(3.2, 5.5),
    ac = rr(-0.6, 0.6),
    [cc, sc] = [Math.cos(ac), Math.sin(ac)],
    BU = rr(0.12, 0.16),
    BV = rr(0.09, 0.12),
    SW = 0.014,
    AW = 0.028,
    af0 = rr(-0.8, 0.8),
    [cf, sf] = [Math.cos(af0), Math.sin(af0)],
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
  // the sea stays off the target and the city: the coast is turned round, or there is none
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
    // the river passes 2–6 km from the target; one highway close by it, one through the city
    const s = Pt[0] * Math.cos(rv.a) + Pt[1] * Math.sin(rv.a),
      q = -Pt[0] * Math.sin(rv.a) + Pt[1] * Math.cos(rv.a);
    rv.q0 = q - rvQ(s) + pick([-1, 1]) * rr(2, 6);
    const n = (h, P, d) => (h.c = -P[0] * Math.sin(h.a) + P[1] * Math.cos(h.a) + d);
    n(hw[0], Pt, pick([-1, 1]) * rr(0.25, 0.6));
    n(hw[1], Cc, rr(-0.6, 0.6));
    // and not through the compound
    const d = -Pt[0] * Math.sin(hw[1].a) + Pt[1] * Math.cos(hw[1].a) - hw[1].c;
    if (Math.abs(d) < 0.25) hw[1].c += d > 0 ? -0.35 : 0.35;
  }
  // the compound: sheds and halls, a row of tanks, a pad (local km, centred on the target)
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

  // cover: 0 water, 1 forest, 2 fields, 3 built (city, roads, the compound)
  let CL = 0;
  function compound(x, y, gsd) {
    const dx = x - Pt[0],
      dy = y - Pt[1],
      u = dx * ct + dy * st,
      v = -dx * st + dy * ct,
      au = Math.abs(u),
      avv = Math.abs(v);
    if (au > HU + 0.02 || avv > HV + 0.02) return -1;
    CL = 3;
    if (au > HU || avv > HV) return 0.5; // the cleared strip outside the fence
    const fw = Math.max(0.003, gsd);
    if (HU - au < fw || HV - avv < fw) return lerp(0.62, 0.96, Math.min(1, 0.003 / gsd));
    for (const b of sheds) {
      if (u > b[0] && u < b[2] && v > b[1] && v < b[3]) return b[4] - (u - b[0] < (b[2] - b[0]) * 0.5 ? 0.08 : 0); // a ridged roof
      if (u > b[0] + 0.005 && u < b[2] + 0.005 && v > b[1] + 0.005 && v < b[3] + 0.005) return 0.1;
    }
    for (const t of tanks) {
      const r = Math.hypot(u - t[0], v - t[1]);
      if (r < t[2]) return r < t[2] * 0.6 ? 0.95 : 0.8;
      if (Math.hypot(u - t[0] - 0.0035, v - t[1] - 0.0035) < t[2]) return 0.1;
    }
    const r = Math.hypot(u - padC[0], v - padC[1]);
    if (Math.abs(r - PR) < Math.max(0.0025, gsd * 0.6)) return 0.95;
    if (r < PR) return 0.42;
    return 0.64;
  }
  function city(x, y, gsd) {
    const dx = x - Cc[0],
      dy = y - Cc[1],
      u = dx * cc + dy * sc,
      v = -dx * sc + dy * cc,
      bi = Math.floor(u / BU),
      bj = Math.floor(v / BV),
      lu = u - bi * BU,
      lv = v - bj * BV,
      ave = (bi % 5 === 0 && lu < AW) || (bj % 4 === 0 && lv < AW);
    if (gsd > 0.03) {
      // blocks below a pixel: speckle, with the avenues as faint lines
      let b = 0.26 + 0.5 * hh(Math.floor(x / gsd), Math.floor(y / gsd), 31) + 0.4 * (vn(x / 0.6, y / 0.6, 35) - 0.5);
      if ((bi % 5 === 0 && lu < gsd) || (bj % 4 === 0 && lv < gsd)) b = lerp(b, 0.85, AW / gsd);
      return b;
    }
    const pu = (lu - SW) / (BU - SW),
      pv = (lv - SW) / (BV - SW),
      ln = bi % 3 ? 3 : 2,
      li = Math.floor(pu * ln),
      lj = Math.floor(pv * 2),
      h = hh(bi * 7 + li, bj * 5 + lj, 32),
      lw = (BU - SW) / ln,
      lh = (BV - SW) / 2;
    if (gsd > 0.008) {
      // lots a few pixels across: a mosaic of roof tones, the streets by how much of a pixel they cover
      if ((ave && lu < Math.max(AW, gsd)) || (ave && lv < Math.max(AW, gsd)))
        return lerp(0.45, 0.85, Math.min(1, AW / gsd));
      if (lu < Math.max(SW, gsd) || lv < Math.max(SW, gsd)) return lerp(0.45, 0.78, Math.min(1, SW / gsd));
      return h < 0.14 ? 0.4 : 0.22 + 0.6 * hh(bi * 7 + li, bj * 5 + lj, 33);
    }
    if (ave || lu < SW || lv < SW) return ave ? 0.62 : 0.55;
    const qu = (pu * ln - li) * lw,
      qv = (pv * 2 - lj) * lh,
      m = 0.003 + h * 0.005,
      sh = 0.004 + h * 0.012;
    if (h < 0.14) return 0.38 + 0.12 * hh(Math.floor(qu / 0.004), Math.floor(qv / 0.003), 34); // a car park
    if (qu > m && qu < lw - m && qv > m && qv < lh - m) return 0.52 + 0.44 * hh(bi * 7 + li, bj * 5 + lj, 33);
    if (qu > m + sh && qv > m + sh) return 0.08;
    return 0.32;
  }
  function fields(x, y, gsd) {
    const u = x * cf + y * sf,
      v = -x * sf + y * cf,
      i = Math.floor(u / FWd),
      j = Math.floor(v / FHd),
      lu = u - i * FWd,
      lv = v - j * FHd,
      k = hh(i, j, 22);
    let b = 0.22 + 0.5 * hh(i, j, 21);
    if (k < 0.45) {
      const n = 2 + Math.floor(k * 9),
        si = Math.floor((lu / FWd) * n);
      b = 0.2 + 0.52 * hh(i * 16 + si, j, 23);
    }
    if (gsd < 0.006) b += Math.floor((k < 0.7 ? lu : lv) / 0.007) & 1 ? 0.04 : -0.04; // crop rows
    const tw = 0.007,
      e = Math.min(lu, lv, FWd - lu, FHd - lv);
    if (e < Math.max(tw, gsd) * 0.5) b = lerp(b, 0.78, Math.min(1, tw / gsd));
    return b;
  }
  // a pixel's brightness 0..1 (and its cover in CL); lf = the landform noise there
  function ground(x, y, gsd, lf) {
    // the compound and the highways first, then water, then forest / city / fields
    const cp = compound(x, y, gsd);
    if (cp >= 0) return cp;
    lf = LC(lf);
    let land = lf;
    if (sea) land += 0.55 * ((x * Math.cos(sea.a) + y * Math.sin(sea.a)) / S0);
    if (sea && land < sea.lv) {
      CL = 0;
      return land > sea.lv - 0.004 ? 0.7 : 0.05 + 0.04 * hh(Math.floor(x / gsd), Math.floor(y / gsd), 41);
    }
    const s = x * Math.cos(rv.a) + y * Math.sin(rv.a),
      q = -x * Math.sin(rv.a) + y * Math.cos(rv.a),
      rd = Math.abs(q - rv.q0 - rvQ(s));
    for (const h of hw) {
      const al = x * Math.cos(h.a) + y * Math.sin(h.a),
        e = -x * Math.sin(h.a) + y * Math.cos(h.a) - h.c - 0.25 * Math.sin(al * 0.2 + h.p),
        d = Math.abs(e);
      if (d < Math.max(h.w, gsd) * 0.5) {
        CL = 3;
        if (gsd > 0.006) return lerp(0.45, 0.8, Math.min(1, h.w / gsd));
        // asphalt, with the edge lines and the dashed centre line once they are a pixel wide
        if (d > h.w * 0.5 - Math.max(0.0015, gsd)) return 0.78;
        if (d < Math.max(0.0008, gsd * 0.5) && Math.floor(al / 0.012) % 2) return 0.85;
        return 0.42 + 0.04 * hh(Math.floor(x / gsd), Math.floor(y / gsd), 42);
      }
    }
    if (rd < Math.max(rv.w, gsd) * 0.5) {
      CL = 0;
      return lerp(0.4, 0.06, Math.min(1, rv.w / gsd));
    }
    const U = 1 - Math.hypot(x - Cc[0], y - Cc[1]) / Rc + (lf - 0.5) * 1.4;
    if (U > 0 && lf < fThr + 0.04) {
      CL = 3;
      return city(x, y, gsd);
    }
    if (lf > fThr) {
      CL = 1;
      if (gsd < 0.004) {
        // tree crowns a few pixels across, each with its shadow to the south-east
        const cs = 0.008,
          ci = Math.floor(x / cs),
          cj = Math.floor(y / cs);
        let b = 0.1;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const i = ci + di,
              j = cj + dj,
              h = hh(i, j, 14),
              ox = (i + 0.5 + (h - 0.5) * 0.5) * cs,
              oy = (j + 0.5 + (hh(i, j, 15) - 0.5) * 0.5) * cs,
              r = 0.0028 + h * 0.0018;
            if (Math.hypot(x - ox, y - oy) < r) return 0.17 + 0.16 * h + (lf - fThr) * 0.5;
            if (Math.hypot(x - ox - 0.002, y - oy - 0.002) < r) b = 0.02;
          }
        return b + 0.06 * vn(x / 0.03, y / 0.03, 11);
      }
      const cn =
        gsd < 0.03
          ? vn(x / 0.03, y / 0.03, 11) * 0.65 + vn(x / 0.011, y / 0.011, 12) * 0.35
          : hh(Math.floor(x / gsd), Math.floor(y / gsd), 13);
      return 0.04 + 0.26 * cn + (lf - fThr) * 0.6;
    }
    CL = 2;
    return fields(x, y, gsd);
  }

  /* ---------- the views ---------- */
  // the view windows: centred near the target, each inside the one before; o = offset in window widths
  const off = Array.from({ length: NLV }, (_, k) =>
      k === NLV - 1 ? [rr(-0.1, 0.1), rr(-0.08, 0.08)] : [rr(-0.24, 0.24), rr(-0.18, 0.18)]
    ),
    Sk = k => S0 / 4 ** k,
    Ck = k => (k === 0 ? [0, 0] : [Pt[0] - off[k][0] * Sk(k), Pt[1] - off[k][1] * Sk(k)]);
  // the schedule: tiles in, box picked, zoom
  const lv = [];
  {
    let t = 0.3;
    for (let k = 0; k < NLV; k++) {
      const o = { t0: t, rate: k ? 2 : 1 };
      lv.push(o);
      if (k < NLV - 1) {
        // a placeholder tile count; the real count is known at draw time (it follows the window's shape)
        o.t1 = t + (k ? 0.8 : 1.7);
        o.tb = Math.round((o.t1 + rr(0.25, 0.4)) * 24) * AF;
        o.tz = Math.round((o.tb + rr(0.65, 0.8)) * 24) * AF;
        t = o.tz + ZT + AF;
      }
    }
  }
  const L3 = lv[NLV - 1];
  L3.t1 = L3.t0 + 0.8;
  const tE0 = Math.round((L3.t1 + rr(0.35, 0.5)) * 24) * AF, // ENHANCE
    tL = tE0 + 1.35, // the lock brackets close
    tAcq = tL + ZT,
    DUR = tAcq + 2.7;
  // which view is up: [level, zoom progress 0..1 or null]
  const phase = lt => {
    for (let k = NLV - 1; k > 0; k--) {
      const tz = lv[k - 1].tz;
      if (lt >= tz + ZT) return [k, null];
      if (lt >= tz) return [k - 1, Math.min(4, Math.floor((lt - tz) / (2 * AF)) + 1) / 4];
    }
    return [0, null];
  };

  /* the rasters: one per view, made a tile at a time as the tiles arrive. The ×64 view keeps its sharp tiles
     aside and shows them coarse until ENHANCE puts them in block by block. */
  let R = null; // { key, rw, rh, ts, nx, ny, lut, v: [{ c, done, img, coarse }] }
  function raster(va) {
    const rw = va >= 1 ? LS : Math.round(LS * va),
      rh = va >= 1 ? Math.round(LS / va) : LS,
      key = `${rw}x${rh}/${E.id}`;
    if (R && R.key === key) return R;
    const nx = va >= 1 ? 8 : Math.max(3, Math.round(8 * va)),
      ts = Math.ceil(rw / nx),
      ny = Math.ceil(rh / ts),
      // colour ramps per cover: NL flat steps from black through the colour to near white
      NL = E.id === 'rb' ? 8 : 6,
      // flat steps from black up through the colour, the top one part way to white; kept dim so the CRT glow
      // does not wash the picture out and the boxes over it read
      ramp = k => {
        const c = rgb(E[k] || E.a),
          w = rgb(E.w);
        return Array.from({ length: NL }, (_, i) => {
          const t = i / (NL - 1),
            b = 0.05 + 0.72 * t ** 1.35;
          return i === NL - 1 ? c.map((v, j) => lerp(v * b, w[j], 0.3)) : c.map(v => v * b);
        });
      },
      lut = pal === 'false' ? [ramp('c'), ramp('r'), ramp('m'), ramp('b')] : [0, 1, 2, 3].map(() => ramp(pal));
    R = {
      key,
      rw,
      rh,
      ts,
      nx,
      ny,
      NL,
      lut,
      v: Array.from({ length: NLV }, () => {
        const c = document.createElement('canvas');
        c.width = rw;
        c.height = rh;
        return { c, done: 0, img: [], coarse: [], enh: 0 };
      }),
    };
    // the enhancement blocks (3×3 a tile), each with its time
    const eb = Math.ceil(ts / 3),
      bx = Math.ceil(rw / eb),
      by = Math.ceil(rh / eb),
      dur = tL - 0.25 - tE0;
    R.eb = eb;
    R.blocks = [];
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++)
        R.blocks.push([i, j, Math.round((tE0 + 0.15 + ((j + hh(i, j, 51) * 1.6) / (by + 1.6)) * dur) * 24) * AF]);
    R.blocks.sort((a, b) => a[2] - b[2]);
    R.nT = nx * ny;
    return R;
  }
  // the tile order: row by row, a little shuffled inside each row
  const tileOrder = r => {
    if (r.order) return r.order;
    const o = [];
    for (let j = 0; j < r.ny; j++) for (let i = 0; i < r.nx; i++) o.push([i, j, j + hh(i, j, 61) * 0.9]);
    return (r.order = o.sort((a, b) => a[2] - b[2]).map(q => q[1] * r.nx + q[0]));
  };
  // tiles in by time lt: spread evenly over the view's downlink, whatever the count
  const tilesDue = (k, lt, r) =>
    lt < lv[k].t0 ? 0 : clamp(Math.floor(((lt - lv[k].t0) / (lv[k].t1 - lv[k].t0)) * r.nT) + 1, 0, r.nT);
  function makeTile(k, ti, r) {
    const i0 = (ti % r.nx) * r.ts,
      j0 = Math.floor(ti / r.nx) * r.ts,
      w = Math.min(r.ts, r.rw - i0),
      h = Math.min(r.ts, r.rh - j0),
      S = Sk(k),
      gsd = S / r.rw,
      [cx, cy] = Ck(k),
      x0 = cx - S / 2,
      y0 = cy - (r.rh * gsd) / 2,
      // landform octaves: explicit where they show, a plane for those much wider than the view, none below a pixel
      ex = [],
      pl = [];
    OCT.forEach((c, i) => (c >= 4 * S ? pl : c >= 2 * gsd ? ex : []).push(i));
    const pv = (x, y) => pl.reduce((a, i) => a + oct(x, y, i), 0),
      p0 = pv(cx, cy),
      px = (pv(cx + S / 2, cy) - pv(cx - S / 2, cy)) / S,
      py = (pv(cx, cy + S / 2) - pv(cx, cy - S / 2)) / S,
      img = new ImageData(Math.max(1, w), Math.max(1, h)),
      d = img.data,
      NL = r.NL;
    for (let j = 0; j < h; j++) {
      const y = y0 + (j0 + j + 0.5) * gsd;
      for (let i = 0; i < w; i++) {
        const x = x0 + (i0 + i + 0.5) * gsd;
        let lf = p0 + px * (x - cx) + py * (y - cy);
        for (let q = 0; q < ex.length; q++) lf += oct(x, y, ex[q]);
        let v = ground(x, y, gsd, lf) + (hh(i0 + i + k * 7919, j0 + j, 71) - 0.5) * 0.07;
        const c = r.lut[CL][clamp(Math.floor(v * NL), 0, NL - 1)],
          o = (j * w + i) * 4;
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        d[o + 3] = 255;
      }
    }
    return { img, x: i0, y: j0 };
  }
  // the raw ×64 tile: 5-px blocks, every other raster line dark
  function coarse(t) {
    const { img } = t,
      w = img.width,
      h = img.height,
      s = img.data,
      o = new ImageData(w, h),
      d = o.data,
      B = 5;
    for (let by = 0; by < h; by += B)
      for (let bx = 0; bx < w; bx += B) {
        const q = (Math.min(h - 1, by + 2) * w + Math.min(w - 1, bx + 2)) * 4;
        for (let y = by; y < Math.min(h, by + B); y++) {
          const k = (t.y + y) % 2 ? 0.45 : 1;
          for (let x = bx; x < Math.min(w, bx + B); x++) {
            const p = (y * w + x) * 4;
            d[p] = s[q] * k;
            d[p + 1] = s[q + 1] * k;
            d[p + 2] = s[q + 2] * k;
            d[p + 3] = 255;
          }
        }
      }
    return o;
  }
  // bring view k's canvas up to time lt (tiles in; for the last view, the enhanced blocks)
  function update(k, lt, r) {
    const V = r.v[k],
      n = tilesDue(k, lt, r),
      ord = tileOrder(r),
      last = k === NLV - 1,
      ne = last ? r.blocks.filter(b => lt >= b[2]).length : 0,
      g = V.c.getContext('2d');
    if (n < V.done || ne < V.enh) {
      // time went back (a capture or a preview): start the canvas again from the kept tiles
      g.clearRect(0, 0, r.rw, r.rh);
      V.done = 0;
      V.enh = 0;
    }
    for (let q = V.done; q < n; q++) {
      const ti = ord[q];
      if (!V.img[ti]) V.img[ti] = makeTile(k, ti, r);
      const t = V.img[ti];
      if (last) {
        if (!V.coarse[ti]) V.coarse[ti] = coarse(t);
        g.putImageData(V.coarse[ti], t.x, t.y);
      } else g.putImageData(t.img, t.x, t.y);
    }
    V.done = n;
    if (last)
      for (let q = V.enh; q < ne; q++) {
        const [i, j] = r.blocks[q],
          x = i * r.eb,
          y = j * r.eb,
          ti = Math.floor(y / r.ts) * r.nx + Math.floor(x / r.ts),
          t = V.img[ti] || (V.img[ti] = makeTile(k, ti, r));
        g.putImageData(t.img, t.x, t.y, x - t.x, y - t.y, r.eb, r.eb);
      }
    if (last) V.enh = ne;
    return V;
  }

  /* ---------- layout, in design units ---------- */
  /* A side spine: a solid strip down the left edge carries the title (the English rotated along the outer edge,
     the kanji stacked beside it), the satellite and pass, the UTC clock, the pass data and, at its foot, the status
     block. The recon image fills the middle, with the locator, the zoom ladder and the target card in a column
     alongside. Portrait: a narrower spine (title only); the image, then the status block, then the locator and the
     ladder side by side, then the pass data (with the clock) and the target card. */
  function geo(dw, dh, port) {
    const M = 28,
      G = 18,
      BH = 30;
    let sp, view, loc, lad, tgr, dat, clk, band;
    if (!port) {
      const SW = clamp(dw * 0.16, 230, 290),
        RW = clamp(dw * 0.19, 250, 340),
        vx = SW + G + 8,
        rx = dw - M - RW,
        vw = rx - G - vx,
        y0 = M,
        y1 = dh - M,
        va = vw / (y1 - y0 - BH),
        lh = Math.min((y1 - y0) * 0.36, (RW - 16) / va + BH + 16),
        ladH = Math.min(232, (y1 - y0 - lh - G * 2) * 0.5),
        cx = 70,
        cw = SW - cx - 16;
      sp = { w: SW, ex: 10, ew: 46, cx, cw, kan: [cx, 22, cw, 316], sat: [cx, 350, cw, 58] };
      clk = [cx, 420, cw, 56];
      dat = [cx, 488, cw, 156];
      band = [cx - 6, 656, cw + 12, dh - 22 - 656];
      view = [vx, y0, vw, y1 - y0];
      loc = [rx, y0, RW, lh];
      lad = [rx, y0 + lh + G, RW, ladH];
      tgr = [rx, lad[1] + ladH + G, RW, y1 - lad[1] - ladH - G];
    } else {
      const SW = 150,
        x0 = SW + G + 6,
        w = dw - M - x0,
        bot = dh - M,
        vh = Math.round((bot - M) * 0.44),
        by = M + vh + G,
        bh = 150,
        y2 = by + bh + G,
        h2 = Math.round((bot - y2 - G) * 0.5),
        y3 = y2 + h2 + G,
        lw = Math.round((w - G) * 0.55);
      sp = { w: SW, ex: 10, ew: 46, cx: 66, cw: SW - 66 - 12, kan: [66, 22, SW - 78, 300], sat: null };
      view = [x0, M, w, vh];
      band = [x0, by, w, bh];
      loc = [x0, y2, lw, h2];
      lad = [x0 + lw + G, y2, w - lw - G, h2];
      dat = [x0, y3, lw, bot - y3];
      clk = [x0 + 12, y3 + BH + 6, lw - 24, 44];
      tgr = [x0 + lw + G, y3, w - lw - G, bot - y3];
    }
    const img = [view[0] + 2, view[1] + BH, view[2] - 4, view[3] - BH - 2];
    return { M, G, BH, sp, band, view, loc, lad, tgr, dat, clk, img, port };
  }
  // the spine's colour: the era's main colour, flat, at about 80 % (the CRT glow brightens a big flat area)
  const spineC = () =>
    `rgb(${rgb(E.a)
      .map(v => Math.round(v * 0.82))
      .join(',')})`;
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }
  const DL = [
    ['ORBIT', '軌道'],
    ['SUN EL', '太陽高度'],
    ['CLOUD', '雲量'],
    ['GRID', '中心座標'],
    ['GSD', '分解能'],
  ];
  // the pass data's rows: in the spine (landscape, black on the strip) or in their own panel under the clock
  const datRows = g => {
    const [x, y, w, h] = g.dat,
      top = g.port ? y + g.BH + 56 : y + 26,
      rh = (y + h - 6 - top) / DL.length,
      px = g.port ? 12 : 0;
    return DL.map((d, i) => ({
      x: x + px,
      y: top + rh * (i + 0.5),
      w: w - px * 2,
      f: Math.min(rh * 0.52, 22, w / (g.port ? 14 : 9.5)),
    }));
  };
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    const { sp } = g,
      sc = spineC();
    // the spine, run on into the letterbox at the left, top and bottom
    FR(-dw, -dh, sp.w + dw, dh * 3, sc);
    FR(sp.w - 6, -dh, 6, dh * 3, '#000');
    // the English, rotated, reading up the outer edge, with a rule beside it
    {
      const e = 'SATELLITE RECONNAISSANCE',
        len = dh - 44;
      X.save();
      X.translate(sp.ex + sp.ew / 2, dh - 22);
      X.rotate(-Math.PI / 2);
      T(e, 0, 2, fB(e, len, sp.ew * 0.92, 900, 0.86), '#000', 'left', 'middle', 0.86);
      X.restore();
      FR(sp.ex + sp.ew + 4, 22, 3, dh - 44, '#000');
    }
    // the kanji, stacked
    {
      const [x, y, w, h] = sp.kan,
        j = '衛星偵察',
        fs = Math.min(w * 0.86, (h / 4) * 0.9),
        f = FM(fs);
      [...j].forEach((c, i) => TS(c, x + w / 2, y + (h / 4) * (i + 0.5), f, '#000', fs * 0.02, 'center', 'middle'));
    }
    const rule = y => FR(sp.cx, y, sp.cw, 3, '#000');
    if (!g.port) {
      // the satellite and the pass
      const [x, y, w] = sp.sat;
      rule(y - 10);
      const a = `RECON SAT ${sat}`,
        b = `PASS ${pass}  //  ${pal === 'false' ? 'FALSE COLOUR IR' : 'PAN MONO'}`;
      T(a, x, y + 14, fB(a, w, 24, 900, 0.9), '#000', 'left', 'middle', 0.9);
      T(b, x, y + 42, fC(b, w, 16), '#000', 'left', 'middle');
      // the clock's frame, the pass data's heading and labels
      const [, cy] = g.clk;
      rule(cy - 6);
      T('UTC', x, cy + 10, FB(15, 900), '#000', 'left', 'middle');
      T(date, x + w, cy + 10, FT(15), '#000', 'right', 'middle');
      const [, dy] = g.dat;
      rule(dy - 4);
      T('PASS DATA', x, dy + 12, FB(15, 900), '#000', 'left', 'middle');
      TS('軌道情報', x + w, dy + 13, FM(15), '#000', 0.3, 'right', 'middle');
    } else {
      // portrait: the satellite and pass read up the spine under the kanji
      const s = `RECON SAT ${sat}  //  PASS ${pass}  //  ${pal === 'false' ? 'FALSE COLOUR IR' : 'PAN MONO'}`,
        [x, y, w, h] = sp.kan,
        y0 = y + h + 24,
        len = dh - 22 - y0;
      rule(y + h + 8);
      X.save();
      X.translate(x + w / 2, dh - 22);
      X.rotate(-Math.PI / 2);
      T(s, 0, 0, fC(s, len, w * 0.5), '#000', 'left', 'middle');
      X.restore();
      bar(g.dat, 'PASS DATA', '軌道情報', g.BH);
      const [cx, cy, cw] = g.clk;
      T('UTC', cx, cy + 10, FB(15, 900), A('a'), 'left', 'middle');
      T(date, cx + cw, cy + 10, FT(15), A('a', 0.9), 'right', 'middle');
    }
    bar(g.view, 'RECON IMAGE', '偵察画像', g.BH);
    bar(g.loc, 'LOCATOR', '位置', g.BH);
    bar(g.lad, 'ZOOM LEVEL', '倍率', g.BH);
    bar(g.tgr, 'TARGET', '目標', g.BH);
    const ink = g.port ? A('a') : '#000',
      ink2 = g.port ? A('a', 0.7) : '#000';
    datRows(g).forEach((r, i) => {
      T(DL[i][0], r.x, r.y, FB(r.f * 0.8, 900), ink, 'left', 'middle', 0.9);
      const ew = MW(DL[i][0], FB(r.f * 0.8, 900)) * 0.9;
      TS(DL[i][1], r.x + ew + r.f * 0.4, r.y + r.f * 0.05, FM(r.f * 0.62), ink2, 0.3, 'left', 'middle');
      X.strokeStyle = g.port ? A('a', 0.2) : 'rgba(0,0,0,.45)';
      X.lineWidth = 1;
      L(r.x, r.y + r.f * 1.05, r.x + r.w, r.y + r.f * 1.05);
    });
  }
  // the target card: what the pass is looking for, the sensor, and (from the lock) its state
  function target(g, acq, hot) {
    const [x, y, w, h] = g.tgr,
      top = y + g.BH + 2;
    FR(x + 4, top, w - 8, h - g.BH - 6, '#000');
    const p = 14,
      iw = w - p * 2,
      jk = acq ? 'r' : 'a',
      jh = Math.min((h - g.BH) * 0.34, 64);
    // the target's kanji in a block, its name under it
    FR(x + p, top + 10, iw, jh, A(jk, acq ? 1 : 0.85));
    TS(tgt[1], x + w / 2, top + 10 + jh * 0.54, fM(tgt[1], iw * 0.86, jh * 0.72), '#000', 0.8, 'center', 'middle');
    const ny = top + 10 + jh + 8,
      rest = y + h - 8 - ny,
      lines = [
        [tgt[0], FB, 0.22, 'w'],
        [`SENSOR ${pal === 'false' ? 'FALSE COLOUR IR' : 'PAN MONO'}`, FT, 0.13, 'a'],
        [`RECON SAT ${sat} // PASS ${pass}`, FT, 0.13, 'a'],
      ];
    let yy = ny;
    lines.forEach(([s, ff, k, c]) => {
      const fs = Math.min(
        rest * k,
        fit(s, z => ff(z, 900), iw, 99)
      );
      T(s, x + p, yy + fs * 0.6, ff === FB ? FB(fs, 900) : ff(fs), A(c, 0.92), 'left', 'middle');
      yy += fs * 1.35;
    });
    // its state, the last line of the card
    const st = acq ? 'CONFIRMED' : 'UNCONFIRMED',
      sh = Math.min(rest * 0.24, 30),
      sy = y + h - 10 - sh;
    if (sy > yy) {
      if (acq && hot) FR(x + p, sy, iw, sh, A('r'));
      else SR(x + p + 0.5, sy + 0.5, iw - 1, sh - 1, A(acq ? 'r' : 'a', acq ? 1 : 0.5), 1.5);
      T(
        st,
        x + w / 2,
        sy + sh * 0.54,
        FB(
          Math.min(
            sh * 0.62,
            fit(st, z => FB(z, 900), iw * 0.86, 99)
          ),
          900
        ),
        acq && hot ? '#000' : A(acq ? 'r' : 'a', acq ? 1 : 0.6),
        'center',
        'middle'
      );
    }
  }

  /* ---------- per anime frame ---------- */
  const fmtGsd = k => {
    const m = (Sk(k) * 1000) / LS;
    return m >= 10 ? m.toFixed(1) : m.toFixed(2);
  };
  // view k's window in the raster of view j (px)
  const win = (k, j, r) => {
    const g = Sk(j) / r.rw,
      [cx, cy] = Ck(j),
      [kx, ky] = Ck(k),
      s = Sk(k) / g;
    return [(kx - cx) / g + r.rw / 2 - s / 2, (ky - cy) / g + r.rh / 2 - (s * r.rh) / r.rw / 2, s, (s * r.rh) / r.rw];
  };
  // ENHANCE blocks resolved by lt
  const enhDue = (lt, r) => {
    let ne = 0;
    while (ne < r.blocks.length && lt >= r.blocks[ne][2]) ne++;
    return ne;
  };
  // everything that decides what the view shows at lt: it is drawn again only when this changes
  function viewKey(lt, r) {
    const [k, zp] = phase(lt),
      q = [k, zp, tilesDue(k, lt, r), tilesDue(k, lt - AF, r), r.key];
    if (k < NLV - 1 && lt >= lv[k].tb) q.push(lt - lv[k].tb > 0.5 || flip(lt - lv[k].tb, 12), lt - lv[k].tb < 0.5);
    if (k >= 1 && k < NLV - 1 && lt >= lv[k].t0 + 0.4) q.push('t', flip(lt, 3));
    if (k === NLV - 1) {
      const ne = enhDue(lt, r);
      q.push(ne, lt >= tE0 && ne < r.blocks.length && flip(lt, 6));
      if (lt >= tL)
        q.push(Math.min(4, Math.floor((lt - tL) / (2 * AF)) + 1), lt >= tAcq, lt - tAcq > 0.5 || flip(lt - tAcq, 12));
    }
    return q.join('|');
  }
  function view(g, lt, af, r) {
    const [ix, iy, iw, ih] = g.img,
      [k, zp] = phase(lt),
      sx = iw / r.rw,
      sy = ih / r.rh;
    X.save();
    X.beginPath();
    X.rect(ix, iy, iw, ih);
    X.clip();
    FR(ix, iy, iw, ih, '#000');
    X.imageSmoothingEnabled = false;
    if (zp != null) {
      // zooming: view k's picture blown up towards the next window, four drawings
      const V = update(k, lt, r),
        w = win(k + 1, k, r),
        e = 1 - (1 - zp) ** 2,
        s = [lerp(0, w[0], e), lerp(0, w[1], e), lerp(r.rw, w[2], e), lerp(r.rh, w[3], e)];
      X.drawImage(V.c, s[0], s[1], s[2], s[3], ix, iy, iw, ih);
      X.imageSmoothingEnabled = true;
      X.restore();
      brackets(ix + 8, iy + 8, iw - 16, ih - 16, 30, A('a'), 3);
      return { k, zp };
    }
    if (k > 0 && tilesDue(k, lt, r) < r.nT) {
      // the last view blown up under the tiles still to come
      const P = update(k - 1, lt, r),
        w = win(k, k - 1, r);
      X.drawImage(P.c, w[0], w[1], w[2], w[3], ix, iy, iw, ih);
    }
    const V = update(k, lt, r);
    X.drawImage(V.c, 0, 0, r.rw, r.rh, ix, iy, iw, ih);
    X.imageSmoothingEnabled = true;
    const S = Sk(k),
      gsd = S / r.rw,
      [cx, cy] = Ck(k),
      w2s = (x, y) => [ix + ((x - cx) / gsd + r.rw / 2) * sx, iy + ((y - cy) / gsd + r.rh / 2) * sy];
    // the coordinate grid
    const step = [4, 1, 0.25, 0.05][k],
      dp = [0, 0, 2, 2][k],
      lf = FT(15);
    X.strokeStyle = A('w', 0.2);
    X.lineWidth = 1;
    X.beginPath();
    const xa = Math.ceil((cx - S / 2) / step),
      xb = Math.floor((cx + S / 2) / step),
      Sh = r.rh * gsd,
      ya = Math.ceil((cy - Sh / 2) / step),
      yb = Math.floor((cy + Sh / 2) / step);
    for (let i = xa; i <= xb; i++) {
      const [x] = w2s(i * step, 0);
      X.moveTo(Math.round(x) + 0.5, iy);
      X.lineTo(Math.round(x) + 0.5, iy + ih);
    }
    for (let j = ya; j <= yb; j++) {
      const [, y] = w2s(0, j * step);
      X.moveTo(ix, Math.round(y) + 0.5);
      X.lineTo(ix + iw, Math.round(y) + 0.5);
    }
    X.stroke();
    for (let i = xa; i <= xb; i++) {
      const [x] = w2s(i * step, 0);
      if (x < ix + 30 || x > ix + iw - 50) continue;
      FR(x + 2, iy + 3, 60, 18, 'rgba(0,0,0,.7)');
      T((E0 + i * step).toFixed(dp), x + 4, iy + 11, lf, A('g'), 'left', 'middle');
    }
    for (let j = ya; j <= yb; j++) {
      const [, y] = w2s(0, j * step);
      if (y < iy + 30 || y > iy + ih - 20) continue;
      FR(ix + 3, y - 20, 70, 18, 'rgba(0,0,0,.7)');
      T((N0 - j * step).toFixed(dp), ix + 5, y - 10, lf, A('g'), 'left', 'middle');
    }
    // the newest tiles: outlined for the anime frame they arrive on
    const n = tilesDue(k, lt, r);
    if (lt >= lv[k].t0 && n < r.nT) {
      const ord = tileOrder(r);
      X.strokeStyle = A('w');
      X.lineWidth = 2;
      for (let q = tilesDue(k, lt - AF, r); q < n; q++) {
        const ti = ord[q],
          tx = (ti % r.nx) * r.ts,
          ty = Math.floor(ti / r.nx) * r.ts;
        X.strokeRect(ix + tx * sx + 1, iy + ty * sy + 1, r.ts * sx - 2, r.ts * sy - 2);
      }
    }
    // the next window, picked: a two-cel flash on twos, then steady, with its tag
    if (k < NLV - 1 && lt >= lv[k].tb) {
      const w = win(k + 1, k, r),
        bx = ix + w[0] * sx,
        by = iy + w[1] * sy,
        bw = w[2] * sx,
        bh = w[3] * sy,
        on = lt - lv[k].tb > 0.5 || flip(lt - lv[k].tb, 12);
      if (on) {
        SR(bx, by, bw, bh, A('a'), 2.5);
        brackets(bx - 6, by - 6, bw + 12, bh + 12, Math.min(22, bw * 0.3), A('a'), 4);
        X.strokeStyle = A('a', 0.55);
        X.lineWidth = 1;
        L(ix, by + bh / 2, bx - 6, by + bh / 2);
        L(bx + bw + 6, by + bh / 2, ix + iw, by + bh / 2);
        L(bx + bw / 2, iy, bx + bw / 2, by - 6);
        L(bx + bw / 2, by + bh + 6, bx + bw / 2, iy + ih);
      }
      const tag = `ZOOM ×${4 ** (k + 1)}`,
        right = bx + bw + 160 < ix + iw;
      lbox(
        tag,
        right ? bx + bw + 12 : bx - 12,
        by - 2,
        18,
        'a',
        on && lt - lv[k].tb < 0.5,
        right ? 'left' : 'right',
        'rgba(0,0,0,.75)'
      );
    }
    // the target: a small cross from ×4 on (unconfirmed), the lock at the end
    const [tx, ty] = w2s(Pt[0], Pt[1]);
    if (k >= 1 && k < NLV - 1 && lt >= lv[k].t0 + 0.4) {
      X.strokeStyle = A('r');
      X.lineWidth = 2;
      L(tx - 9, ty, tx - 3, ty);
      L(tx + 3, ty, tx + 9, ty);
      L(tx, ty - 9, tx, ty - 3);
      L(tx, ty + 3, tx, ty + 9);
      if (flip(lt, 3)) T('TGT?', tx + 10, ty - 10, FB(13, 900), A('r'), 'left', 'middle');
    }
    if (k === NLV - 1) {
      // ENHANCE: the scan line on the newest resolved row
      const ne = r.v[k].enh;
      if (lt >= tE0 && ne < r.blocks.length) {
        const ry = r.blocks[Math.max(0, ne - 1)][1],
          y = iy + (ry + 1) * r.eb * sy;
        FR(ix, y - 1.5, iw, 3, A('w'));
        const on = flip(lt, 6);
        lbox('ENHANCE', ix + iw / 2 - 4, iy + 26, 20, 'w', on, 'right', 'rgba(0,0,0,.75)');
        lbox('画像強調', ix + iw / 2 + 4, iy + 26, 20, 'w', !on, 'left', 'rgba(0,0,0,.75)');
      }
      // the lock: brackets from the frame closing on the compound in four drawings on twos, then the box
      if (lt >= tL) {
        const hu = (HU + 0.005) / gsd,
          hv = (HV + 0.005) / gsd,
          ex = (Math.abs(ct) * hu + Math.abs(st) * hv) * sx,
          ey = (Math.abs(st) * hu + Math.abs(ct) * hv) * sy,
          p = Math.min(4, Math.floor((lt - tL) / (2 * AF)) + 1) / 4,
          e = 1 - (1 - p) ** 2,
          bx = lerp(ix + 10, tx - ex, e),
          by = lerp(iy + 10, ty - ey, e),
          bw = lerp(iw - 20, ex * 2, e),
          bh = lerp(ih - 20, ey * 2, e),
          acq = lt >= tAcq,
          on = !acq || lt - tAcq > 0.5 || flip(lt - tAcq, 12);
        if (acq) {
          X.strokeStyle = A('r', 0.6);
          X.lineWidth = 1.5;
          L(ix, ty, bx, ty);
          L(bx + bw, ty, ix + iw, ty);
          L(tx, iy, tx, by);
          L(tx, by + bh, tx, iy + ih);
        }
        if (on) {
          brackets(bx, by, bw, bh, Math.min(40, bw * 0.28), A('r'), 5);
          if (acq) {
            SR(bx + 6, by + 6, bw - 12, bh - 12, A('w'), 1.5);
            // the callouts beside the box, or (a narrow image with no room either side) under it or over it
            const right = bx + bw + 260 < ix + iw,
              side = right || bx - 274 > ix,
              lx = !side ? clamp(bx, ix + 10, ix + iw - 270) : right ? bx + bw + 14 : bx - 14,
              ly = side ? by : by + bh + 118 < iy + ih ? by + bh + 12 : by - 116,
              al = right || !side ? 'left' : 'right';
            lbox('TARGET ACQUIRED', lx, ly, 26, 'r', true, al);
            lbox(tgt[1], lx, ly + 44, 20, 'r', false, al, 'rgba(0,0,0,.75)');
            lbox(tgt[0], lx, ly + 78, 18, 'r', false, al, 'rgba(0,0,0,.75)');
          }
        }
      }
    }
    X.restore();
    // the corner ticks of the image frame
    brackets(ix + 6, iy + 6, iw - 12, ih - 12, 24, A('a', 0.8), 2.5);
    return { k, zp: null };
  }
  /* ---------- the panels round the view (drawn into the board, each when what it shows changes) ---------- */
  function viewBar(g, k) {
    const [x, y, w] = g.view,
      s = `×${4 ** k}  //  GSD ${fmtGsd(k)} m  //  ${Sk(k).toFixed(k > 1 ? 2 : 1)} km`,
      jf = MW('偵察画像', fM('偵察画像', w * 0.3, g.BH * 0.72)),
      ew = MW('RECON IMAGE', fB('RECON IMAGE', w - jf - 34, g.BH * 0.62, 900, 0.9)) * 0.9;
    FR(x + 16 + ew, y + 2, w - ew - jf - 40, g.BH - 4, A('a'));
    T(
      s,
      x + 24 + ew,
      y + g.BH * 0.55,
      FB(
        Math.min(
          g.BH * 0.5,
          fit(s, z => FB(z, 900), w - ew - jf - 60, 99)
        ),
        900
      ),
      '#000',
      'left',
      'middle'
    );
  }
  // the locator: the ×1 picture with the box of every zoom picked so far
  function locState(lt, k, zp, r) {
    const bx = [];
    for (let j = 1; j < NLV; j++) {
      if (lt < lv[j - 1].tb) break;
      bx.push(
        (lt - lv[j - 1].tb > 0.5 || flip(lt - lv[j - 1].tb, 12) ? 1 : 0) + (j === (zp != null ? k + 1 : k) ? 2 : 0)
      );
    }
    return { n: tilesDue(0, lt, r), bx, acq: lt >= tAcq };
  }
  function locator(g, st, lt, r) {
    const [x, y, w, h] = g.loc,
      aw = w - 16,
      ah = h - g.BH - 16,
      s = Math.min(aw / r.rw, ah / r.rh),
      dw = r.rw * s,
      dh = r.rh * s,
      dx = x + (w - dw) / 2,
      dy = y + g.BH + 8 + (ah - dh) / 2;
    FR(x + 4, y + g.BH + 2, w - 8, h - g.BH - 6, '#000');
    const V = update(0, lt, r);
    X.imageSmoothingEnabled = false;
    X.drawImage(V.c, dx, dy, dw, dh);
    X.imageSmoothingEnabled = true;
    SR(dx - 0.5, dy - 0.5, dw + 1, dh + 1, A('a', 0.6), 1);
    st.bx.forEach((b, i) => {
      if (!(b & 1)) return;
      const q = win(i + 1, 0, r),
        cur = b & 2;
      SR(
        dx + q[0] * s,
        dy + q[1] * s,
        Math.max(2, q[2] * s),
        Math.max(2, q[3] * s),
        cur ? A('w') : A('a', 0.8),
        cur ? 2 : 1.5
      );
    });
    if (st.acq) {
      const tx = dx + (Pt[0] / (S0 / r.rw) + r.rw / 2) * s,
        ty = dy + (Pt[1] / (S0 / r.rw) + r.rh / 2) * s;
      X.strokeStyle = A('r');
      X.lineWidth = 1.5;
      L(dx, ty, dx + dw, ty);
      L(tx, dy, tx, dy + dh);
    }
  }
  function ladder(g, lt, k, zp, hot) {
    const [x, y, w, h] = g.lad,
      top = y + g.BH + 6,
      rh = (h - g.BH - 12) / NLV,
      f = Math.min(rh * 0.66, 26);
    FR(x + 4, y + g.BH + 2, w - 8, h - g.BH - 6, '#000');
    for (let j = 0; j < NLV; j++) {
      const yy = top + rh * j,
        done = j < k || (j === k && lt >= tAcq),
        act = j === k && !done,
        nxt = zp != null && j === k + 1 && hot,
        c = nxt || act ? '#000' : done ? A('a', 0.75) : A('a', 0.4);
      if (act) FR(x + 8, yy + 2, w - 16, rh - 4, A('a'));
      else if (nxt) FR(x + 8, yy + 2, w - 16, rh - 4, A('w'));
      else SR(x + 9, yy + 3, w - 18, rh - 6, done ? A('a', 0.6) : A('a', 0.25), 1.5);
      T(`×${4 ** j}`, x + 18, yy + rh / 2, FB(f, 900), c, 'left', 'middle', 0.9);
      T(
        `GSD ${fmtGsd(j)} m`,
        x + 18 + f * 2.4,
        yy + rh / 2,
        FT(Math.min(f * 0.8, (w - f * 6) / 7)),
        c,
        'left',
        'middle'
      );
      const st = done ? 'DONE' : act ? (j === NLV - 1 && lt >= tE0 ? 'ENHANCE' : 'ACTIVE') : '---';
      T(st, x + w - 18, yy + rh / 2, FB(f * 0.72, 900), c, 'right', 'middle', 0.9);
    }
  }
  // the status: what it says at lt (also its key)
  function bandState(lt, k, zp, r) {
    if (lt >= tAcq) return { fin: true, inv: lt - tAcq > 1.2 || flip(lt - tAcq, 5) };
    const n = tilesDue(k, lt, r),
      ne = enhDue(lt, r);
    let m, mj, prog;
    if (zp != null) [m, mj] = [`ZOOM ×${4 ** (k + 1)} // AREA SELECTED`, '拡大'];
    else if (k === NLV - 1 && lt >= tL) [m, mj] = ['TARGET LOCK', '目標固定'];
    else if (k === NLV - 1 && lt >= tE0) [m, mj, prog] = ['IMAGE ENHANCEMENT', '画像強調', ne / r.blocks.length];
    else if (n < r.nT) [m, mj, prog] = [`DOWNLINK // TILE ${pad(n)}/${pad(r.nT)}`, '受信中', n / r.nT];
    else if (k === NLV - 1) [m, mj] = ['RAW IMAGE // RESOLUTION INSUFFICIENT', '解像度不足'];
    else if (lt >= lv[k].tb) [m, mj] = [`AREA SELECTED // ZOOM ×${4 ** (k + 1)}`, '目標区域'];
    else [m, mj] = ['SEARCHING', '探索中'];
    return { m, mj, on: prog == null ? 0 : Math.round(prog * 40) };
  }
  function data(g, k) {
    const [cx, cy] = Ck(k),
      vals = [
        `${alt.toFixed(0)} km / ${incl.toFixed(1)}°`,
        `${sun.toFixed(1)}°`,
        `${pad(cloud)} %`,
        `${(E0 + cx).toFixed(2)} ${(N0 - cy).toFixed(2)}`,
        `${fmtGsd(k)} m`,
      ];
    datRows(g).forEach((r, i) => {
      FR(r.x + r.w * 0.42, r.y - r.f * 0.62, r.w * 0.58, r.f * 1.24, g.port ? '#000' : spineC());
      T(
        vals[i],
        r.x + r.w,
        r.y,
        FT(Math.min(r.f * 1.05, fit(vals[i], FT, r.w * 0.56, 99))),
        g.port ? A('w', 0.92) : '#000',
        'right',
        'middle'
      );
    });
  }
  // the UTC clock: black segments on the spine (landscape), white in the pass-data panel (portrait)
  function clock(g, sec) {
    const [x, y, w, h] = g.clk,
      clk = `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
      dh = Math.min(h - 24, (w - 4) / 5.3);
    FR(x - 2, y + 20, w + 4, h - 20, g.port ? '#000' : spineC());
    seven(clk, x + w, y + 22, dh, g.port ? A('w') : '#000', g.port ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,.14)', 'right');
  }
  /* the status block: at the foot of the spine (landscape), under the image (portrait). A black block with
     STATUS 偵察状況 at its head, the state in its lines (split at the //), its kanji, and a row of progress cells;
     TARGET ACQUIRED / 目標捕捉 fills it red, swapping solid ↔ outline at 2.5 a second, then holds solid */
  function band(g, b) {
    const [x, y, w, h] = g.band,
      kk = b.fin ? 'r' : 'a',
      c = b.inv ? '#000' : A(kk),
      wide = w > h * 2.4;
    FR(x, y, w, h, b.inv ? A(kk) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(kk), 3);
    SR(x + 7, y + 7, w - 14, h - 14, b.inv ? '#000' : A(kk), 1.5);
    // the head: a tab with STATUS, the kanji beside it (a column at the left in the wide portrait block)
    const hw = wide ? Math.min(w * 0.2, 170) : w - 14,
      hh = wide ? h - 14 : Math.min(h * 0.17, 38);
    FR(x + 7, y + 7, hw, hh, A(kk));
    if (wide) {
      T('STATUS', x + 7 + hw / 2, y + h * 0.37, fB('STATUS', hw * 0.8, h * 0.2), '#000', 'center', 'middle');
      TS('偵察状況', x + 7 + hw / 2, y + h * 0.67, fM('偵察状況', hw * 0.8, h * 0.2), '#000', 0.6, 'center', 'middle');
    } else {
      T('STATUS', x + 16, y + 7 + hh / 2, fB('STATUS', hw * 0.45, hh * 0.6), '#000', 'left', 'middle');
      TS('偵察状況', x + w - 16, y + 7 + hh / 2, fM('偵察状況', hw * 0.4, hh * 0.62), '#000', 0.5, 'right', 'middle');
    }
    const px = wide ? x + hw + 26 : x + 18,
      pw = wide ? w - hw - 44 : w - 36,
      top = wide ? y + 14 : y + 7 + hh + 10,
      bot = y + h - 14;
    if (b.fin) {
      const j = '目標捕捉',
        lines = wide ? ['TARGET ACQUIRED'] : ['TARGET', 'ACQUIRED'],
        jh = (bot - top) * (wide ? 0.44 : 0.36),
        eh = ((bot - top) * (wide ? 0.44 : 0.56)) / lines.length;
      TS(j, px, top + jh * 0.55, fM(j, pw, jh * 0.86), c, 1.5, 'left', 'middle');
      lines.forEach((s, i) =>
        T(s, px, top + jh + eh * (i + 0.55), fB(s, pw, eh * 0.84, 900, 0.84), c, 'left', 'middle', 0.84)
      );
      return;
    }
    // the state, a line per part, its kanji under (beside, when wide), then the progress cells
    const parts = b.m.split(' // '),
      cellH = Math.min((bot - top) * 0.12, 16),
      ah = bot - top - cellH - 10,
      lh = Math.min((ah * (wide ? 0.62 : 0.5)) / parts.length, wide ? 40 : 34),
      fs = Math.min(...parts.map(s => fit(s, z => FB(z, 900), wide ? pw * 0.66 : pw, lh * 0.86, 0.86)));
    parts.forEach((s, i) => T(s, px, top + lh * (i + 0.5), FB(fs, 900), A(kk), 'left', 'middle', 0.86));
    const jy = wide ? top + (lh * parts.length) / 2 : top + lh * parts.length + (ah - lh * parts.length) / 2,
      jx = wide ? px + pw : px;
    TS(
      b.mj,
      jx,
      jy,
      fM(b.mj, wide ? pw * 0.3 : pw, wide ? lh * parts.length * 0.7 : Math.min(ah - lh * parts.length, 40) * 0.86),
      A(kk),
      1,
      wide ? 'right' : 'left',
      'middle'
    );
    const N = 40,
      cw = pw / N,
      cy = bot - cellH;
    for (let i = 0; i < N; i++) {
      const cx = px + i * cw;
      if (i < b.on) FR(cx + 1, cy, cw - 2, cellH, A(kk));
      else SR(cx + 1.5, cy + 0.5, cw - 3, cellH - 1, A(kk, 0.3), 1);
    }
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

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      /* Everything is on the anime-frame grid, so everything lives in the board: the frames and labels (drawn once
         a size), the view and the panels round it (locator, zoom ladder, pass data, clock, band), each drawn into
         it again only when what it shows has changed. A frame is one copy of the board. */
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g, dw, dh);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            r = raster(g.img[2] / g.img[3]),
            [k, zp] = phase(lt),
            kv = zp != null ? k + 1 : k,
            hot = zp != null && flip(lt, 12),
            ls = locState(lt, k, zp, r),
            b = bandState(lt, k, zp, r);
          dirty('vbar', kv, () => viewBar(g, kv));
          dirty('loc', `${ls.n}|${ls.bx.join('')}|${ls.acq}|${r.key}`, () => locator(g, ls, lt, r));
          dirty('lad', `${k}|${zp != null}|${hot}|${lt >= tE0}|${lt >= tAcq}`, () => ladder(g, lt, k, zp, hot));
          dirty('dat', kv, () => data(g, kv));
          const sec = utc0 + Math.floor(af / 24),
            acq = lt >= tAcq,
            tHot = acq && (lt - tAcq > 1.2 || flip(lt - tAcq, 5));
          dirty('clk', sec, () => clock(g, sec));
          dirty('tgt', `${acq}|${tHot}`, () => target(g, acq, tHot));
          dirty('band', b.fin ? `F${b.inv}` : `${b.m}|${b.on}`, () => band(g, b));
          dirty('view', viewKey(lt, r), () => view(g, lt, af, r));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
    },
  });
});
