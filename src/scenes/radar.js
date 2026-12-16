import { H, W, X } from '../core/canvas.js';
import { onLayer, putLayer, viewKey } from '../core/layer.js';
import { TAU, chance, clamp, fbm, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, FX, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Search radar (索敵レーダー). Not in the reference videos: an original screen in the monitors' vocabulary.
   Its main display is a search board after the A.T. field status board (837 / 877): bearing across (centred on
   north), range down in four bands α … δ, a field of orange + crosses in rows and columns with their codes between
   them (β+03), green tick rulers over and under it, a ribbon of boxes along the top (索敵 SEARCH RADAR, range, site)
   and the foot (the bands' ranges). The search is a column band 10° wide stepping across it on twos (one turn every
   3 s); every return is a small boxed code, set where the band last crossed it (one white cel as it is painted):
   friendly tracks green, a civil track sometimes (yellow). One large return comes in from the edge: ? on its first
   paint, UNID (no IFF reply, red) on its second, then designated: a red box with 目標; on its third paint the band
   stops on it, TRACK LOCK: the band holds red on its bearing with a red band across at its range, the intercept data
   prints, the interceptors come over the data link to the intercept point (a white IP box) and a seven-segment time
   to intercept counts down. The contact table adds a row at each first paint and updates at every paint.
   Laid out as a tile wall (2026-12-11 redesign, layout D): four equal monitors on a dim field, each labelled by a tab
   at its outer corner: 01 the search board, 02 the contact table, 03 the intercept data and countdown, 04 the mode
   lamps over an elevation board (range across in the same four bands, height up in bands of 3 km, crosses and codes
   as on the search board, a height-finder band stepping up and down on twos and holding red on the target once
   locked; each return set again when the search paints it). The state lives in a stamp where the four tiles meet;
   at each step of the escalation (NEW CONTACT → UNIDENTIFIED → 目標 TARGET → TRACK LOCK) it cuts in as a giant
   plate across the wall for 1.5 s, the new word replacing the last. Portrait and tablet stack the four tiles with
   the stamp between the second and third. (2026-12-15: the board and the elevation board replace a PPI scope and
   an elevation plot, at the owner's word: "It looks too much like a modern day radar scope with the same
   symbology".)
   The static parts (field, tile frames, crosses, codes, rulers, ribbons) are drawn once per size into a layer;
   everything else moves on twos and is drawn into a second layer 12 times a second. */
const SPS = 12, // sweep steps a second: the sweep moves on twos
  NW = 36, // wedges a turn (10° each): one turn every 3 s
  DW = TAU / NW,
  Q_SW = 3, // the sweep starts (in twos: 0.25 s)
  PLATE = 18, // twos the giant plate holds at each state change
  ALT = 12000; // the elevation view's height scale, m

/* Everything on this screen moves on twos, so the whole timeline counts twos (q, 1/12 s) from the start of the
   scene and the dynamic layer is drawn 12 times a second. The sweep's step k is q - Q_SW. */
const stepT = k => (k + Q_SW) / SPS;
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const brg = (x, y) => ((Math.atan2(x, -y) % TAU) + TAU) % TAU;
// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

/* An adaptive design space: 900 units on the short side, the long side following the window (clamped). The wall is
   2×2 unless the window is clearly taller than wide; then the tiles stack. X.restore() after. */
function space() {
  const a = W / H,
    dw = a >= 1 ? clamp(900 * a, 900, 2000) : 900,
    dh = a >= 1 ? 900 : clamp(900 / a, 900, 1800),
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return { dw, dh, quad: a >= 0.9 };
}
const TILES = [
  ['01', '索敵盤', 'SEARCH BOARD // BRG × RNG'],
  ['02', '探知目標', 'CONTACTS // TRACK FILE'],
  ['03', '迎撃諸元', 'INTERCEPT DATA'],
  ['04', '仰角表示', 'ELEVATION // RNG × ALT'],
];
/* the wall: four tiles, each with its tab corner (c: t/b, l/r), its content rect (x, y, w, h) inside the frame and
   the tab strip, and hz, the corner of the content the state stamp covers ([w, h] from the corner it names) */
function layout({ dw, dh, quad }) {
  const M = 20,
    G = 14,
    b = 5,
    th = 30;
  let rects, hub;
  if (quad) {
    const tw = (dw - 2 * M - G) / 2,
      tht = (dh - 2 * M - G) / 2;
    hub = { cx: dw / 2, cy: M + tht + G / 2, w: clamp(dw * 0.3, 280, 420), h: 100 };
    rects = [
      [M, M, 'tl'],
      [M + tw + G, M, 'tr'],
      [M, M + tht + G, 'bl'],
      [M + tw + G, M + tht + G, 'br'],
    ].map(([x, y, c]) => ({ x, y, w: tw, h: tht, c }));
  } else {
    const hh = 84,
      tht = (dh - 2 * M - 2 * G - hh - 2 * G) / 4,
      ys = [M, M + tht + G, M + 2 * tht + 3 * G + hh, M + 3 * tht + 4 * G + hh];
    hub = { cx: dw / 2, cy: M + 2 * tht + 2 * G + hh / 2, w: dw - 2 * M - 80, h: hh };
    rects = ys.map(y => ({ x: M, y, w: dw - 2 * M, h: tht, c: 'tl' }));
  }
  const tiles = rects.map((r, i) => {
    const top = r.c[0] === 't',
      x = r.x + b + 10,
      w = r.w - 2 * b - 20,
      y = top ? r.y + b + th + 6 : r.y + b + 10,
      h = r.h - 2 * b - th - 16;
    // the stamp's reach into this tile's content, at the corner nearest the wall's centre
    let hz = null;
    if (quad) {
      const inner = (top ? 'b' : 't') + (r.c[1] === 'l' ? 'r' : 'l');
      hz = { c: inner, w: hub.w / 2 - G / 2 - b - 10 + 10, h: hub.h / 2 - G / 2 - b - (top ? 10 : 16) + 8 };
    }
    return { ...r, top, b, th, n: TILES[i], x, y, w, h, fx: r.x, fy: r.y, fw: r.w, fh: r.h, hz };
  });
  return { quad, tiles, hub, dw, dh };
}

const FRIENDS = ['VTOL', 'VTOL', 'INTCPT', 'AEW', 'TRANS', 'PATROL'];
const COLS = [
  ['TN', 0.15],
  ['TYPE', 0.2],
  ['BRG', 0.14],
  ['RNG', 0.17],
  ['SPD', 0.14],
  ['IFF', 0.2],
];
const LAMPS = ['SRCH', 'MTI', 'IFF', 'ECCM', 'TRK', 'LOCK'];

EV('radar', { tv: 1.3, eoe: 1.2, rb: 1.1 }, 'battle', () => {
  const once = mkOnce(),
    rkm = pick([60, 80, 80, 100, 120]),
    site = pad(ri(1, 12)),
    jT = ri(5, 26), // the target's wedge: when in each turn the sweep reaches it
    bT = rr(0, TAU),
    th0 = bT - (jT + 0.5) * DW, // the sweep's starting bearing
    sd = rr(0, 60),
    usedTN = new Set(),
    tnum = (a, b) => {
      let n;
      do n = ri(a, b);
      while (usedTN.has(n));
      usedTN.add(n);
      return pad(n, 4);
    };
  const wedge = b => Math.floor(((((b - th0) % TAU) + TAU) % TAU) / DW) % NW;

  // the target: a large slow return coming in from near the edge, roughly toward the site
  const r0 = rr(0.8, 0.88),
    hT = bT + Math.PI + rr(-0.3, 0.3),
    vT = rr(0.011, 0.016),
    tgt = {
      kind: 't',
      tn: tnum(1, 99),
      cls: 'UNK',
      x: r0 * Math.sin(bT),
      y: -r0 * Math.cos(bT),
      vx: vT * Math.sin(hT),
      vy: -vT * Math.cos(hT),
      hd: hT,
      v: vT,
      kt: ri(90, 240),
      alt: ri(2, 30) * 50,
    };
  // friendly and civil tracks, kept apart from each other and the target
  const tracks = [],
    nf = ri(3, 5),
    taken = [[tgt.x, tgt.y]];
  const place = (rlo, rhi) => {
    for (let n = 0; n < 40; n++) {
      const r = rr(rlo, rhi),
        b = rr(0, TAU),
        x = r * Math.sin(b),
        y = -r * Math.cos(b);
      if (taken.every(([px, py]) => Math.hypot(px - x, py - y) > 0.26) || n === 39) {
        taken.push([x, y]);
        return [x, y];
      }
    }
  };
  for (let i = 0; i < nf; i++) {
    const [x, y] = place(0.3, 0.78),
      h = rr(0, TAU),
      v = rr(0.008, 0.02);
    tracks.push({
      kind: 'f',
      tn: tnum(2001, 3999),
      cls: i < 2 ? 'VTOL' : FRIENDS[ri(2, FRIENDS.length - 1)],
      x,
      y,
      vx: v * Math.sin(h),
      vy: -v * Math.cos(h),
      hd: h,
      v,
      kt: ri(240, 480),
      alt: ri(10, 90) * 100,
      vec: i < 2, // the two interceptors
    });
  }
  if (chance(0.55)) {
    const [x, y] = place(0.5, 0.86),
      h = rr(0, TAU),
      v = rr(0.006, 0.011);
    tracks.push({
      kind: 'c',
      tn: tnum(5001, 7999),
      cls: 'CIVIL',
      x,
      y,
      vx: v * Math.sin(h),
      vy: -v * Math.cos(h),
      hd: h,
      v,
      kt: ri(260, 420),
      alt: ri(60, 110) * 100,
    });
  }
  const all = [...tracks, tgt];

  // the target's paints decide the arc: first (unknown), second (unidentified), third (lock: the sweep stops)
  const tp = [];
  for (let k = 0; k < 5 * NW && tp.length < 3; k++) {
    const [x, y] = [tgt.x + tgt.vx * stepT(k), tgt.y + tgt.vy * stepT(k)];
    if (wedge(brg(x, y)) === k % NW) tp.push(k);
  }
  while (tp.length < 3) tp.push((tp.length ? tp[tp.length - 1] : jT - NW) + NW);
  const [k1, k2, kL] = tp,
    qNew = k1 + Q_SW, // its first paint
    qUnid = k2 + Q_SW, // second paint: no IFF reply
    qDes = qUnid + 7, // designated
    qLock = kL + Q_SW, // third paint: the sweep stops on it
    qInt = qLock + 6, // the intercept data
    qVec = qLock + 9, // the interceptors turn
    tVec = qVec / SPS,
    DUR = qLock / SPS + 4.6,
    IP = (() => {
      const t = qLock / SPS + rr(20, 28);
      return [tgt.x + tgt.vx * t, tgt.y + tgt.vy * t];
    })(),
    tti0 = ri(140, 420); // time to intercept, s, when the data comes up
  for (const c of tracks) if (c.vec) c.v2 = rr(0.024, 0.032);

  // where a track is at time t (unit radius, x east, y down)
  function pos(c, t) {
    t = Math.max(0, t);
    if (c.vec && t > tVec) {
      const x1 = c.x + c.vx * tVec,
        y1 = c.y + c.vy * tVec,
        dx = IP[0] - x1,
        dy = IP[1] - y1,
        d = Math.hypot(dx, dy) || 1,
        m = Math.min(d, c.v2 * (t - tVec));
      return [x1 + (dx / d) * m, y1 + (dy / d) * m];
    }
    return [c.x + c.vx * t, c.y + c.vy * t];
  }
  // the steps at which the sweep painted a track, most recent first (up to n, not after step k)
  function paints(c, k, n) {
    const out = [];
    for (let kk = k; kk >= 0 && kk > k - (n + 1) * NW && out.length < n; kk--) {
      const [x, y] = pos(c, stepT(kk));
      if (wedge(brg(x, y)) === kk % NW) out.push(kk);
    }
    return out;
  }
  // first paint of every track: the order the table fills in
  for (const c of all) {
    c.k1 = -1;
    for (let k = 0; k < 3 * NW; k++) {
      const [x, y] = pos(c, stepT(k));
      if (wedge(brg(x, y)) === k % NW) {
        c.k1 = k;
        break;
      }
    }
  }
  const order = all.filter(c => c.k1 >= 0).sort((a, b) => a.k1 - b.k1);

  // ground clutter round the site and a few patches further out (hills, weather): cells on a square raster. Not
  // drawn here; kept for its draws, which the NERV version (radar.nerv.js) shares, knocking the patches out of its
  // lattice
  const cs = 0.018,
    clutter = [];
  for (let gy = -0.34; gy <= 0.34; gy += cs)
    for (let gx = -0.34; gx <= 0.34; gx += cs) {
      const r = Math.hypot(gx, gy);
      if (r > 0.34 || r < 0.035) continue;
      const v = fbm(gx * 6 + sd, gy * 6 - sd) * 1.2 + (0.34 - r) * 2.4 - 0.5;
      if (v > 0) clutter.push({ x: gx, y: gy, j: wedge(brg(gx, gy)), hi: v > 0.32 });
    }
  for (let p = 0, np = ri(2, 4); p < np; p++) {
    const pr = rr(0.45, 0.85),
      pb = rr(0, TAU),
      px = pr * Math.sin(pb),
      py = -pr * Math.cos(pb),
      rad = rr(0.04, 0.09);
    for (let gy = -rad; gy <= rad; gy += cs)
      for (let gx = -rad; gx <= rad; gx += cs) {
        const d = Math.hypot(gx, gy) / rad,
          x = px + gx,
          y = py + gy;
        if (Math.hypot(x, y) > 0.97) continue;
        if (d + fbm(x * 9 + sd * 2, y * 9) * 0.6 < 0.75) clutter.push({ x, y, j: wedge(brg(x, y)), hi: d < 0.35 });
      }
  }

  /* ---------- layers ---------- */
  const mkLayer = () => ({ c: document.createElement('canvas'), k: '' });
  const stat = mkLayer(),
    dyn = mkLayer();
  // a layer the size of the canvas, in its pixels (core/layer.js), drawn again when its key changes
  function paintLayer(ly, key, fn) {
    if (ly.k !== key) {
      // no clear: both layers start with an opaque full-frame fill or copy
      onLayer(ly, fn);
      ly.k = key;
    }
    return ly.c;
  }

  /* ---------- the static layer ---------- */
  function drawStatic() {
    // the wall's field, edge to edge, then the four monitors
    FR(0, 0, W, H, '#000');
    FR(0, 0, W, H, A('a', 0.12));
    const g = layout(space()),
      [t1, t2, t3, t4] = g.tiles;
    for (const t of g.tiles) frame(t);
    boardStatic(t1);
    tableStatic(t2);
    icStatic(t3);
    rhiStatic(t4);
    X.restore();
  }
  // what each tab strip carries at its far end
  const extra = () => [
    'SCAN 20 rpm // BEAM 1.4°',
    'MTI ON // STC 3 // PRF 1,200',
    'FIRE CONTROL // DATA LINK',
    `0–${ALT / 1000} km // 0–${rkm} km`,
  ];
  // a monitor: black glass in a frame, the tab at its outer corner, a rule along the rest of the tab's edge
  function frame(t) {
    const { fx, fy, fw, fh, b, th, top, c, n } = t,
      right = c[1] === 'r',
      [no, j, e] = n;
    FR(fx, fy, fw, fh, '#000');
    SR(fx + 1.5, fy + 1.5, fw - 3, fh - 3, A('a'), 3);
    SR(fx + b + 1, fy + b + 1, fw - 2 * b - 2, fh - 2 * b - 2, A('a', 0.35), 1);
    const nf = FB(th * 0.7, 900),
      jf = FM(th * 0.56),
      ef = FB(th * 0.42, 800),
      tw = th * 0.45 + MW(no, nf) + th * 0.55 + MW(j, jf) + th * 0.35 + MW(e, ef) + th * 0.5,
      ty = top ? fy : fy + fh - th - b,
      tx = right ? fx + fw - tw : fx,
      ym = ty + (th + b) / 2 + (top ? 1 : 0);
    FR(tx, ty, tw, th + b, A('a'));
    let x = tx + th * 0.45;
    T(no, x, ym, nf, '#000', 'left', 'middle');
    x += MW(no, nf) + th * 0.28;
    FR(x, ty + 6, 2, th + b - 12, '#000');
    x += th * 0.27;
    TS(j, x, ym, jf, '#000', 0.5, 'left', 'middle');
    x += MW(j, jf) + th * 0.35;
    T(e, x, ym, ef, '#000', 'left', 'middle');
    const ry = top ? fy + b + th : fy + fh - b - th,
      rx0 = right ? fx + b + 4 : tx + tw,
      rx1 = right ? tx : fx + fw - b - 4;
    FR(rx0, ry - 0.75, rx1 - rx0, 1.5, A('a', 0.6));
    const s = extra()[+no - 1],
      sw = rx1 - rx0 - 20;
    if (sw > 80)
      T(
        s,
        right ? rx0 + 8 : rx1 - 8,
        ty + (th + b) / 2,
        fC(s, sw, th * 0.42),
        A('a', 0.8),
        right ? 'left' : 'right',
        'middle'
      );
  }

  /* ---------- 01: the search board (the A.T. field status board, 837 / 877) ----------
     Bearing across, centred on north (±180° at the edges); range down in four bands, α by the site to δ at the edge
     of cover. A cross every 30° in each band with its code (β+03: band β, three sectors east of north), a green tick
     ruler over and under the field, a ribbon of boxes along the top (the title, range, site) and the foot (the
     bands' ranges). */
  function bGeo(t) {
    const rib = clamp(t.h * 0.085, 20, 32),
      hzW = t.hz && t.hz.c[0] === 'b' ? t.hz.w + 12 : 0,
      ry0 = t.y + rib + 8,
      fy0 = ry0 + 24,
      // a short tile (the tablet's stack) drops the foot ribbon
      foot = t.h >= 300,
      by = t.y + t.h - rib,
      fy1 = foot ? by - 30 : t.y + t.h - 22;
    return {
      x: t.x,
      y: t.y,
      w: t.w,
      rib,
      ry0,
      fy0,
      fy1,
      by,
      foot,
      hzW,
      cx: t.x + t.w / 2,
      rh: (fy1 - fy0) / 4,
      fs: clamp(t.h * 0.042, 11, 17),
    };
  }
  // a bearing (radians) and a range (0–1) on the board
  const BX = (bg, b) => bg.cx + (((((((b * 180) / Math.PI + 180) % 360) + 360) % 360) - 180) / 360) * bg.w,
    BY = (bg, r) => bg.fy0 + clamp(r, 0, 1) * (bg.fy1 - bg.fy0),
    BP = (bg, x, y) => [BX(bg, brg(x, y)), BY(bg, Math.hypot(x, y))];
  // a green tick ruler: a line with a tick every n units of the scale (long every `big`), the ticks up or down
  function tickRuler(x0, x1, y, n, big, up, val) {
    X.strokeStyle = A('g');
    X.lineWidth = 2;
    X.beginPath();
    X.moveTo(x0, y);
    X.lineTo(x1, y);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        l = i % big ? 5 : 11;
      X.moveTo(x, y);
      X.lineTo(x, y + (up ? -l : l));
    }
    X.stroke();
    if (val)
      for (let i = 0; i <= n; i += big) {
        const s = val(i);
        if (s != null)
          T(s, x0 + ((x1 - x0) * i) / n + 3, y + (up ? -7 : 7), FB(11, 800), A('g'), 'left', up ? 'bottom' : 'top');
      }
  }
  // crosses at the given centres, their arms a long, in orange; their codes at the upper right
  function crosses(list, a, fs) {
    X.strokeStyle = A('a');
    X.lineWidth = Math.max(3, a * 0.2);
    X.beginPath();
    for (const [x, y] of list) {
      X.moveTo(x - a, y);
      X.lineTo(x + a, y);
      X.moveTo(x, y - a);
      X.lineTo(x, y + a);
    }
    X.stroke();
    const f = FB(fs, 800);
    for (const [x, y, s] of list) T(s, x + a * 0.22, y - a * 0.3, f, A('a'), 'left', 'bottom');
  }
  const GK = ['α', 'β', 'γ', 'δ'],
    code = (g, i) => GK[g] + (i < 0 ? '−' : i > 0 ? '+' : '±') + pad(Math.abs(i));
  function boardStatic(t) {
    const bg = bGeo(t),
      { x, w, rib, ry0, fy0, fy1, by, rh, fs } = bg,
      bf = rib / 1.45;
    // the top ribbon: 索敵 SEARCH RADAR solid, then the range, the site, the mode
    let rx = x;
    for (const [s, fill] of [
      ['索敵', true],
      ['SEARCH RADAR', true],
      [`RANGE ${rkm} km`, false],
      [`SITE ${site}`, false],
      [`第${site.replace(/^0/, '')}観測所`, false],
      ['AIR SEARCH', false],
    ]) {
      if (rx + MW(s, FX(s, bf, 700)) + bf > x + w) break;
      rx += lbox(s, rx, t.y, bf, 'a', fill, 'left', '#000') + (fill ? 2 : 8);
    }
    // the rulers: bearing, a tick every 10°, long every 30°, figures every 30°
    tickRuler(x, x + w, ry0 + 20, 36, 3, true, i => pad((i * 10 + 180) % 360, 3));
    tickRuler(x, x + w, fy1 + 8, 36, 3, false, null);
    // the crosses: every 30° from 150° west to 150° east, at the middle of each range band
    const list = [],
      cw = w / 12;
    for (let g = 0; g < 4; g++)
      for (let i = -5; i <= 5; i++) list.push([bg.cx + i * cw, fy0 + (g + 0.5) * rh, code(g, i)]);
    crosses(list, Math.min(cw, rh) * 0.36, fs * 0.82);
    // the foot ribbon: the bands' ranges (short of the state stamp's corner)
    rx = x;
    if (bg.foot)
      for (let g = 0; g < 4; g++) {
        const s = `${GK[g]} ${(rkm * g) / 4}–${(rkm * (g + 1)) / 4} km`;
        if (rx + MW(s, FB(bf * 0.8, 800)) + bf * 2 > x + w - bg.hzW) break;
        rx += lbox(s, rx, by, bf * 0.8, A('a', 0.75), false, 'left', '#000') + 8;
      }
  }

  /* ---------- 02: the contact table ---------- */
  const tableGeo = t => {
    const ch = clamp(t.h * 0.09, 16, 28),
      hzB = t.hz && t.hz.c[0] === 'b' ? t.hz.h : 0,
      avail = t.h - ch - 8 - hzB,
      rh = clamp(avail / 7, 18, 44),
      n = Math.max(1, Math.floor(avail / rh));
    return { x: t.x, y: t.y, w: t.w, ch, rh, n, y0: t.y + ch + 8 };
  };
  function tableStatic(t) {
    const tg = tableGeo(t),
      f = FC(tg.ch * 0.72, 700);
    let cx = tg.x + 4;
    for (const [s, k] of COLS) {
      T(s, cx, tg.y + tg.ch * 0.5, f, A('a', 0.85), 'left', 'middle');
      cx += (tg.w - 8) * k;
    }
    FR(tg.x, tg.y + tg.ch + 2, tg.w, 1.5, A('a', 0.5));
    for (let i = 1; i <= tg.n; i++) FR(tg.x, tg.y0 + i * tg.rh - 2, tg.w, 1, A('a', 0.18));
  }

  /* ---------- 03: the intercept data ---------- */
  function icStatic(t) {
    // the waiting state, covered once the data comes up
    stripes(t.x, t.y, t.w, t.h, A('a', 0.12), 12, 0);
    const s = 'NO TRACK // 追尾待機';
    T(
      s,
      t.x + t.w / 2,
      t.y + t.h / 2,
      FB(Math.min(t.h * 0.16, (t.w * 0.8) / (s.length * 0.5)), 900),
      A('a', 0.6),
      'center',
      'middle',
      0.85
    );
  }

  /* ---------- 04: the mode lamps and the elevation board ----------
     Range across in the search board's four bands (α … δ), height up in four bands of 3 km: a cross in each with
     its code (γ+02: range band γ, 3–6 km), green tick rulers along the foot and the left. */
  function rhiGeo(t) {
    const lh = clamp(t.h * 0.13, 22, 40),
      hzT = t.hz && t.hz.c[0] === 't' && t.hz.c[1] === 'l' ? t.hz.w : 0,
      la = [t.x + hzT, t.y, t.w - hzT, lh],
      ax = 44,
      py = t.y + lh + 18,
      pl = { x: t.x + ax, y: py, w: t.w - ax - 8, h: t.y + t.h - py - 26 };
    return { la, pl, fs: clamp(t.h * 0.042, 11, 17) };
  }
  const lampBox = ([x, y, w, h], i) => {
    const n = LAMPS.length,
      g = 8,
      lw = (w - g * (n - 1)) / n;
    return [x + i * (lw + g), y, lw, h];
  };
  // range (km) and height (m) to the elevation board
  const RP = (pl, rk, alt) => [pl.x + (rk / rkm) * pl.w, pl.y + pl.h - (clamp(alt, 0, ALT) / ALT) * pl.h];
  function rhiStatic(t) {
    const { la, pl, fs } = rhiGeo(t);
    LAMPS.forEach((s, i) => {
      const [x, y, w, h] = lampBox(la, i);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.55), 2);
      T(s, x + w / 2, y + h * 0.54, fB(s, w * 0.8, h * 0.5, 900, 0.85), A('a', 0.55), 'center', 'middle', 0.85);
    });
    // the crosses: the middle of each range band and each 3 km of height
    const list = [];
    for (let g = 0; g < 4; g++)
      for (let a = 0; a < 4; a++) {
        const [x, y] = RP(pl, (rkm * (g + 0.5)) / 4, (a + 0.5) * 3000);
        list.push([x, y, GK[g] + '+' + pad(a + 1)]);
      }
    crosses(list, Math.min(pl.w / 4, pl.h / 4) * 0.28, fs * 0.82);
    // the rulers: range along the foot (a tick every 1/16 of it, figures every quarter), height up the left
    tickRuler(pl.x, pl.x + pl.w, pl.y + pl.h + 4, 16, 4, false, i => String((rkm * i) / 16));
    X.strokeStyle = A('g');
    X.lineWidth = 2;
    X.beginPath();
    X.moveTo(pl.x - 4, pl.y);
    X.lineTo(pl.x - 4, pl.y + pl.h);
    for (let a = 0; a <= ALT; a += 1500) {
      const [, y] = RP(pl, 0, a);
      X.moveTo(pl.x - 4, y);
      X.lineTo(pl.x - (a % 3000 ? 9 : 15), y);
    }
    X.stroke();
    const af = FB(11, 800);
    for (let a = 0; a <= ALT; a += 3000) {
      const [, y] = RP(pl, 0, a);
      T(String(a / 1000), pl.x - 18, y, af, A('g'), 'right', 'middle');
    }
    T('ALT km', pl.x + 4, pl.y - 4, af, A('g'), 'left', 'bottom');
  }

  /* ---------- per anime frame ---------- */
  function drawDyn(q) {
    putLayer(stat.c);
    const g = layout(space()),
      [t1, t2, t3, t4] = g.tiles,
      k = q - Q_SW,
      locked = q >= qLock,
      kS = locked ? kL : k; // the sweep's step: it stops on the lock
    boardDyn(t1, q, k, kS, locked);
    tableDyn(t2, q, k, kS);
    icDyn(t3, q);
    rhiDyn(t4, q, k, kS, locked);
    stateDyn(g, q);
    X.restore();
  }
  // a track's colour, by kind and the moment
  const colK = (c, q) => (c.kind === 'f' ? 'g' : c.kind === 'c' ? 'b' : q >= qUnid ? 'r' : 'b');

  // a small boxed code centred on a point, a white cel when just painted; ring: a black margin round it, to stand
  // clear of the lock's red bands
  function codeBox(s, x, y, fs, k, fill, ring = false) {
    if (ring) {
      const w = MW(s, FX(s, fs, 700)) + fs * 0.9;
      FR(x - w / 2 - 4, y - fs * 0.72 - 4, w + 8, fs * 1.45 + 8, '#000');
    }
    lbox(s, x, y - fs * 0.72, fs, k, fill, 'center', '#000');
  }
  function boardDyn(t, q, k, kS, locked) {
    const bg = bGeo(t),
      { fy0, fy1, fs } = bg,
      tq = q / SPS,
      cf = fs * 0.95;
    X.save();
    X.beginPath();
    X.rect(bg.x, fy0 - 4, bg.w, fy1 - fy0 + 8);
    X.clip();
    // the scan: the 10° sector being searched, a column band stepping across on twos; locked, it holds on the
    // target in red, with a band across at its range
    if (kS >= 0) {
      const x0 = BX(bg, th0 + (kS % NW) * DW),
        bw = bg.w / NW,
        kc = locked ? 'r' : 'g';
      for (const x of x0 + bw > bg.x + bg.w ? [x0, x0 - bg.w] : [x0]) {
        FR(x, fy0, bw, fy1 - fy0, A(kc, 0.28));
        FR(x, fy0, 2, fy1 - fy0, A(kc));
        FR(x + bw - 2, fy0, 2, fy1 - fy0, A(kc));
      }
      if (locked) {
        const [, y] = BP(bg, ...pos(tgt, tq)),
          hh = bg.rh * 0.32;
        FR(bg.x, y - hh / 2, bg.w, hh, A('r', 0.28));
        FR(bg.x, y - hh / 2, bg.w, 2, A('r'));
        FR(bg.x, y + hh / 2 - 2, bg.w, 2, A('r'));
      }
    }
    // the intercept point
    if (q >= qInt) codeBox('IP', ...BP(bg, ...IP), cf, 'w', true);
    // the contacts: a boxed code at each one's last paint (a white cel as it is painted); friendly tracks come over
    // the data link once the radar is locked
    for (const c of all) {
      const ps = paints(c, kS, 1),
        dl = locked && (c.kind === 'f' || c === tgt);
      if (!ps.length && !dl) continue;
      const tt = dl ? tq : stepT(ps[0]),
        [ux, uy] = pos(c, tt);
      if (Math.hypot(ux, uy) > 0.97) continue;
      const [x0, y] = BP(bg, ux, uy),
        x = clamp(x0, bg.x + cf * 2.6, bg.x + bg.w - cf * 2.6),
        white = !dl && k === ps[0],
        kc = colK(c, q);
      if (c !== tgt) codeBox(c.tn, x, y, cf, white ? 'w' : kc, white);
      else if (white) codeBox(q >= qDes ? '目標 ' + c.tn : c.tn, x, y, cf * 1.15, 'w', true);
      else if (q >= qDes) {
        // designated: a red box with 目標, coming in swapping on twos for a quarter second
        if (!(q - qDes < 3 && (q - qDes) % 2 === 1))
          codeBox(locked ? '目標 LOCK ' + c.tn : '目標 ' + c.tn, x, y, cf * 1.15, 'r', true, locked);
      } else codeBox((q >= qUnid ? 'UNID ' : '? ') + c.tn, x, y, cf * 1.15, kc, false);
    }
    X.restore();
  }

  function tableDyn(t, q, k, kS) {
    const tg = tableGeo(t),
      { x, w, rh, n, y0 } = tg,
      shown = order.filter(c => c.k1 <= kS && kS >= 0),
      rows = shown.slice(-n),
      f = FT(Math.min(rh * 0.64, (w - 8) * 0.044));
    rows.forEach((c, i) => {
      const y = y0 + i * rh,
        fresh = k === c.k1,
        locked = q >= qLock,
        ps = c === tgt && locked ? [kS] : paints(c, kS, 1),
        tt = locked && (c.kind === 'f' || c === tgt) ? q / SPS : stepT(ps[0] ?? c.k1),
        [ux, uy] = pos(c, tt),
        tgtRow = c === tgt && q >= qDes;
      let kc = colK(c, q),
        tc = A(kc);
      if (fresh) {
        FR(x - 4, y, w + 8, rh - 3, A('w'));
        tc = '#000';
      } else if (tgtRow && (q - qDes >= 3 || (q - qDes) % 2 === 0)) {
        FR(x - 4, y, w + 8, rh - 3, A('r'));
        tc = '#000';
      }
      // a mark on the row the sweep just updated
      const up = ps.length && k - ps[0] < 3 && !locked;
      if (up && !fresh && !tgtRow) FR(x - 4, y + rh * 0.2, 4, rh * 0.55, A(kc));
      const iff =
          c.kind === 'f'
            ? 'FRIEND'
            : c.kind === 'c'
              ? 'MODE 3'
              : q >= qDes
                ? 'HOSTILE'
                : q >= qUnid
                  ? 'NO RESP'
                  : '----',
        cls = c === tgt ? (q >= qDes ? 'TARGET' : q >= qUnid ? 'UNID' : 'UNK') : c.cls,
        vals = [
          c.tn,
          cls,
          pad(Math.round((brg(ux, uy) * 180) / Math.PI) % 360, 3),
          (Math.hypot(ux, uy) * rkm).toFixed(1),
          String(c.kt),
          iff,
        ];
      let cx = x + 4;
      vals.forEach((v, j) => {
        T(v, cx, y + rh * 0.5, f, tc, 'left', 'middle');
        cx += (w - 8) * COLS[j][1];
      });
    });
    if (!rows.length && Math.floor(q / 6) % 2 === 0)
      T('NO CONTACT', x + 4, y0 + rh * 0.5, f, A('a', 0.7), 'left', 'middle');
  }

  function icDyn(t, q) {
    if (q < qInt) return;
    const { x, y, w, h } = t;
    FR(x - 4, y - 2, w + 8, h + 4, '#000');
    const tP = pos(tgt, q / SPS),
      ipR = Math.hypot(...IP) * rkm,
      lines = [
        ['TGT', 'TN ' + tgt.tn],
        ['BRG', ((brg(...tP) * 180) / Math.PI).toFixed(1) + '°'],
        ['RNG', (Math.hypot(...tP) * rkm).toFixed(1) + ' km'],
        ['ALT', tgt.alt.toLocaleString('en-US') + ' m'],
        ['SPD', tgt.kt + ' kt'],
        ['HDG', pad(Math.round((tgt.hd * 180) / Math.PI) % 360, 3) + '°'],
        ['IP', pad(Math.round((brg(...IP) * 180) / Math.PI) % 360, 3) + '° / ' + ipR.toFixed(1) + ' km'],
        [
          'ASGN',
          tracks
            .filter(c => c.vec)
            .map(c => c.tn)
            .join(', '),
        ],
      ],
      nShow = Math.min(lines.length, q - qInt + 1),
      wide = w / h > 1.5,
      lw = wide ? w * 0.5 : w,
      hzT = t.hz && t.hz.c[0] === 't' ? t.hz.h : 0,
      segH = wide ? Math.min((h - hzT) * 0.42, (w - lw - 16) / 3.4) : Math.min(h * 0.24, (w - 16) / 3.4),
      listH = wide ? h : h - segH - 34,
      rh = Math.min(listH / lines.length, 40),
      f = FT(rh * 0.72);
    for (let i = 0; i < nShow; i++) {
      const yy = y + rh * (i + 0.5);
      T(lines[i][0], x, yy, f, A('a'), 'left', 'middle');
      T(lines[i][1], x + lw * 0.3, yy, f, A('w'), 'left', 'middle');
    }
    if (nShow < lines.length) return;
    // time to intercept, counting down
    const rem = Math.max(0, tti0 - Math.floor((q - qInt) / SPS)),
      str = pad(Math.floor(rem / 60)) + ':' + pad(rem % 60),
      sx = wide ? x + lw + 12 : x,
      sy = wide ? y + hzT + (h - hzT) * 0.5 - segH * 0.2 : y + listH + 28;
    T('TIME TO INTERCEPT', sx, sy - 8, FB(Math.min(segH * 0.22, 22), 900), A('r'), 'left', 'bottom', 0.85);
    seven(str, sx, sy, segH, A('r'), A('r', 0.1));
  }

  function rhiDyn(t, q, k, kS, locked) {
    const { la, pl, fs } = rhiGeo(t);
    // the mode lamps
    const on = [
      q < qLock ? 'a' : null,
      'a',
      q >= qUnid - 6 && q < qDes ? (hold(q) ? 'b' : null) : q >= qDes ? 'r' : null,
      q >= qUnid ? 'a' : null,
      q >= qDes ? 'g' : null,
      q >= qLock ? (q - qLock > 14 || hold(q - qLock) ? 'r' : null) : null,
    ];
    LAMPS.forEach((s, i) => {
      if (!on[i]) return;
      const [x, y, w, h] = lampBox(la, i);
      FR(x, y, w, h, A(on[i]));
      T(
        s,
        x + w / 2,
        y + h * 0.54,
        FB(Math.min(h * 0.5, (w * 0.8) / (s.length * 0.62)), 900),
        '#000',
        'center',
        'middle',
        0.85
      );
    });
    X.save();
    X.beginPath();
    X.rect(pl.x, pl.y - 4, pl.w + 4, pl.h + 6);
    X.clip();
    const tq = q / SPS,
      cf = fs * 0.95;
    // the height finder: a band 1.5 km deep stepping up and down the board on twos; locked, it holds on the
    // target's height in red
    if (locked || k >= 0) {
      const p = ((k % 16) + 16) % 16,
        lv = locked ? clamp(Math.floor(tgt.alt / 1500), 0, 7) : p < 8 ? p : 15 - p,
        [, y1] = RP(pl, 0, lv * 1500),
        [, y0] = RP(pl, 0, (lv + 1) * 1500),
        kc = locked ? 'r' : 'g';
      FR(pl.x, y0, pl.w, y1 - y0, A(kc, 0.28));
      FR(pl.x, y0, pl.w, 2, A(kc));
      FR(pl.x, y1 - 2, pl.w, 2, A(kc));
    }
    // the intercept range, on the foot
    if (q >= qInt) {
      const [ix] = RP(pl, Math.hypot(...IP) * rkm, 0);
      codeBox('IP', ix, pl.y + pl.h - cf * 0.9, cf, 'w', true);
    }
    // the returns at their range and height, a boxed code each, set again when the search paints them
    for (const c of all) {
      const ps = paints(c, kS, 1),
        dl = locked && (c.kind === 'f' || c === tgt);
      if (!ps.length && !dl) continue;
      const [x, y] = RP(pl, Math.hypot(...pos(c, dl ? tq : stepT(ps[0]))) * rkm, c.alt),
        white = !dl && k === ps[0],
        kc = colK(c, q);
      if (c === tgt && !white && q >= qDes) codeBox('目標 ' + c.tn, x, y, cf, 'r', true, locked);
      else codeBox(c.tn, x, y, cf, white ? 'w' : kc, white);
    }
    X.restore();
  }

  /* ---------- the state: a stamp where the tiles meet, a giant plate across the wall at each change ---------- */
  function stateAt(q) {
    if (q >= qLock) return ['TRACK LOCK', '目標捕捉', 'r', q - qLock, q - qLock > 14 || hold(q - qLock)];
    if (q >= qDes) return ['TARGET', '目標', 'r', q - qDes, q - qDes > 14 || hold(q - qDes)];
    if (q >= qUnid) return ['UNIDENTIFIED', '未確認', 'r', q - qUnid, q - qUnid < 14 && hold(q - qUnid)];
    if (q >= qNew) return ['NEW CONTACT', '新規探知', 'b', q - qNew, q - qNew < 6 && hold(q - qNew)];
    return ['SEARCH', '索敵中', 'a', -1, false];
  }
  function stateDyn(g, q) {
    const [e, j, k, d, solid] = stateAt(q),
      c = solid ? '#000' : A(k),
      giant = d >= 0 && d < PLATE;
    let { cx, cy, w, h } = g.hub;
    if (giant) {
      w = g.quad ? Math.min(g.dw * 0.74, 1300) : g.dw - 24;
      h = g.quad ? g.dh * 0.32 : Math.min(g.dh * 0.17, 300);
    }
    const x = cx - w / 2,
      y = cy - h / 2;
    FR(x, y, w, h, solid ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), giant ? 5 : 3);
    SR(x + 8, y + 8, w - 16, h - 16, c, 2);
    if (giant) {
      // the new word, giant: Japanese over English
      const kf = Math.min(h * 0.4, fit(j, FM, w * 0.84, 999)),
        ef = Math.min(
          h * 0.27,
          fit(e, z => FB(z, 900), w * 0.88, 999, 0.86)
        );
      TI(j, cx, y + h * 0.36, FM(kf), c, 'center', 'middle', 1, kf * 0.015);
      TI(e, cx, y + h * 0.76, FB(ef, 900), c, 'center', 'middle', 0.86);
      return;
    }
    // the stamp: 状態 / STATUS, the English word and the Japanese one; in one line when it is a long strip, else the
    // English on a line of its own under the other two
    const p = 18;
    if (w / h > 5) {
      const lw0 = h * 0.62;
      TI('状態', x + p, y + h * 0.38, FM(h * 0.2), c, 'left', 'middle');
      TI('STATUS', x + p, y + h * 0.66, FB(h * 0.15, 800), c, 'left', 'middle');
      const jf = Math.min(h * 0.42, fit(j, FM, w * 0.3, 999)),
        jw = MW(j, FM(jf)),
        ef = Math.min(
          h * 0.44,
          fit(e, z => FB(z, 900), w - p * 2 - lw0 - jw - 24, 999, 0.84)
        );
      TI(e, x + p + lw0, y + h * 0.53, FB(ef, 900), c, 'left', 'middle', 0.84);
      TI(j, x + w - p, y + h * 0.53, FM(jf), c, 'right', 'middle', 1, jf * 0.012);
    } else {
      TI('状態 STATUS', x + p, y + h * 0.3, FB(h * 0.13, 800), c, 'left', 'middle');
      const jf = Math.min(h * 0.24, fit(j, FM, w * 0.5, 999)),
        ef = Math.min(
          h * 0.36,
          fit(e, z => FB(z, 900), w - p * 2, 999, 0.84)
        );
      TI(j, x + w - p, y + h * 0.3, FM(jf), c, 'right', 'middle', 1, jf * 0.012);
      TI(e, x + w / 2, y + h * 0.66, FB(ef, 900), c, 'center', 'middle', 0.84);
    }
    // searching: a scan bar under the word, stepping on twos
    if (d < 0) {
      const pp = (q % 24) / 24;
      FR(x + p + (w - 2 * p) * pp, y + h - 13, (w - 2 * p) / 12, 3, A('a'));
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('rd', lt > 0.6, () => sfx('radio'));
      const q = Math.floor(lt * SPS + 1e-6),
        k = q - Q_SW,
        locked = q >= qLock;
      for (const c of order) once('p' + c.tn, k >= c.k1 && !locked, () => chatS('blip', c === tgt ? 1500 : 2200));
      once('turn' + Math.floor(k / NW), k >= 0 && !locked, () => chatS('chatter'));
      once('unid', q >= qUnid, () => sfx('alarm'));
      once('des', q >= qDes, () => sfx('stamp'));
      once('lock', locked, () => sfx('lock'));
      once('int', q >= qInt, () => sfx('field'));
      for (let i = 0; i < 8; i++) once('ty' + i, q >= qInt + i, () => chatS('type'));
      const c = X.canvas,
        base = `${c.width}x${c.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
      paintLayer(stat, base, drawStatic);
      putLayer(paintLayer(dyn, base + '/' + q, () => drawDyn(q)));
    },
  });
});
