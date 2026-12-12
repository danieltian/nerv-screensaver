import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Search radar (索敵レーダー). Not in the reference videos: an original screen in the monitors' vocabulary.
   A PPI scope: range rings, a solid bearing band with its numbers knocked out in black, fine bearing ticks, ground
   clutter round the site and a few patches further out. The sweep steps 10° on twos (one turn every 3 s) and leaves a
   stepped afterglow: six held wedges behind it, each a flat tone, so the fan steps down rather than fading. Every
   return is painted when the sweep crosses it: one white cel, then its colour at three held levels as it ages, with
   the last three paints left as history dots. Friendly tracks carry numbers and velocity leaders; a civil track
   sometimes crosses. One large return comes in from the edge: unknown on its first paint, UNIDENTIFIED (no IFF reply)
   on its second, then designated 目標 / TARGET with a callout; on its third paint the sweep stops on it, TRACK LOCK:
   the afterglow dies out in steps, the clutter drops to its memory level, a lock gate snaps in over three drawings,
   and the intercept data prints with the interceptors vectored to an intercept point and a seven-segment time to
   intercept. The contact table adds a row at each first paint and updates at every paint.
   Laid out as a tile wall (2026-12-11 redesign, layout D): four equal monitors on a dim field, each labelled by a tab
   at its outer corner: 01 the PPI with the title and site data beside it, 02 the contact table, 03 the intercept data
   and countdown, 04 the mode lamps over an elevation view (range against height, each return replotted when the
   sweep paints it). The state lives in a stamp where the four tiles meet; at each step of the escalation (NEW
   CONTACT → UNIDENTIFIED → 目標 TARGET → TRACK LOCK) it cuts in as a giant plate across the wall for 1.5 s, the new
   word replacing the last. Portrait and tablet stack the four tiles with the stamp between the second and third.
   The static parts (field, tile frames, scope rings, ticks, axes, labels) are drawn once per size into a layer;
   everything else moves on twos and is drawn into a second layer 12 times a second. */
const SPS = 12, // sweep steps a second: the sweep moves on twos
  NW = 36, // wedges a turn (10° each): one turn every 3 s
  DW = TAU / NW,
  Q_SW = 3, // the sweep starts (in twos: 0.25 s)
  GLOW = [0.5, 0.32, 0.21, 0.14, 0.09, 0.05], // the afterglow: one flat tone per wedge behind the sweep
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
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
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
  ['01', '平面位置表示', 'PPI // PLAN POSITION'],
  ['02', '探知目標', 'CONTACTS // TRACK FILE'],
  ['03', '迎撃諸元', 'INTERCEPT DATA'],
  ['04', '仰角表示', 'RHI // ELEVATION'],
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
  // its blob: cells within a lumpy outline
  const blob = [];
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const d = Math.hypot(i, j) / 5.4 + fbm(i * 0.5 + sd, j * 0.5) * 0.45;
      if (d < 0.95) blob.push([i, j]);
    }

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
  const heading = (c, t) => {
    if (c.vec && t > tVec) {
      const x1 = c.x + c.vx * tVec,
        y1 = c.y + c.vy * tVec;
      return brg(IP[0] - x1, IP[1] - y1);
    }
    return c.hd;
  };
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

  // ground clutter round the site and a few patches further out (hills, weather): cells on a square raster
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
  function paintLayer(ly, key, fn) {
    const c = X.canvas;
    if (ly.c.width !== c.width || ly.c.height !== c.height) {
      ly.c.width = c.width;
      ly.c.height = c.height;
      ly.k = '';
    }
    if (ly.k !== key) {
      const g = ly.c.getContext('2d'),
        back = retarget(g, W, H);
      try {
        // no clear: both layers start with an opaque full-frame fill or copy
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        fn();
      } finally {
        back();
      }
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
    const sc = ppiGeo(t1);
    scopeStatic(sc);
    ppiInfo(t1, sc);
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

  /* ---------- 01: the scope ---------- */
  // the scope sits at the tile's left with the title and site data beside it when the tile is wide enough; in a
  // squarer tile it is centred and the data goes in its corners
  function ppiGeo(t) {
    const D0 = Math.min(t.h, t.w * 0.6),
      wide = t.w - D0 - 24 >= Math.max(200, 0.5 * D0),
      D = wide ? D0 : Math.min(t.h, t.w),
      R = D / 2,
      bw = R * 0.075;
    return {
      cx: wide ? t.x + R : t.x + t.w / 2,
      cy: t.y + t.h / 2,
      R,
      Ri: R - bw,
      bw,
      D,
      wide,
      ix: t.x + D + 24,
      iw: t.w - D - 24,
    };
  }
  const SP = (sc, b, r) => [sc.cx + r * Math.sin(b), sc.cy - r * Math.cos(b)];
  function scopeStatic(sc) {
    const { cx, cy, R, Ri, bw } = sc;
    X.fillStyle = A('a', 0.07);
    X.beginPath();
    X.arc(cx, cy, Ri, 0, TAU);
    X.fill();
    // the bearing band: solid, its notches and numbers knocked out in black
    X.fillStyle = A('a');
    X.beginPath();
    X.arc(cx, cy, R, 0, TAU);
    X.arc(cx, cy, Ri, 0, TAU, true);
    X.fill();
    X.strokeStyle = '#000';
    X.lineWidth = Math.max(1.2, bw * 0.1);
    X.beginPath();
    for (let i = 0; i < 72; i++) {
      if (i % 6 === 0) continue;
      const b = (i / 72) * TAU,
        l = i % 2 ? bw * 0.22 : bw * 0.4,
        [x1, y1] = SP(sc, b, Ri),
        [x2, y2] = SP(sc, b, Ri + l);
      X.moveTo(x1, y1);
      X.lineTo(x2, y2);
    }
    X.stroke();
    const nf = FB(bw * 0.7, 900);
    for (let i = 0; i < 12; i++) {
      const b = (i / 12) * TAU,
        [x, y] = SP(sc, b, (R + Ri) / 2);
      X.save();
      X.translate(x, y);
      X.rotate(b);
      T(pad(i * 30, 3), 0, bw * 0.04, nf, '#000', 'center', 'middle', 0.85);
      X.restore();
    }
    // fine bearing ticks inside the band
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = 1.2;
    X.beginPath();
    for (let i = 0; i < 180; i++) {
      const b = (i / 180) * TAU,
        l = i % 15 === 0 ? Ri * 0.06 : i % 5 === 0 ? Ri * 0.035 : Ri * 0.016,
        [x1, y1] = SP(sc, b, Ri),
        [x2, y2] = SP(sc, b, Ri - l);
      X.moveTo(x1, y1);
      X.lineTo(x2, y2);
    }
    X.stroke();
    // range rings and spokes
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1.2;
    for (let i = 1; i < 4; i++) {
      X.beginPath();
      X.arc(cx, cy, (Ri * i) / 4, 0, TAU);
      X.stroke();
    }
    X.strokeStyle = A('a', 0.22);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < 6; i++) {
      const b = (i / 12) * TAU,
        [x1, y1] = SP(sc, b, Ri * 0.97),
        [x2, y2] = SP(sc, b + Math.PI, Ri * 0.97);
      X.moveTo(x1, y1);
      X.lineTo(x2, y2);
    }
    X.stroke();
    // ring ranges, along the 045° spoke
    const rf = FB(Math.max(10, Ri * 0.045), 800);
    for (let i = 1; i <= 4; i++) {
      const [x, y] = SP(sc, Math.PI / 4, (Ri * i) / 4 - Ri * 0.03);
      T(String((rkm * i) / 4), x + Ri * 0.012, y, rf, A('a', 0.85), 'left', 'middle');
    }
    // the site
    const ss = Ri * 0.03;
    X.strokeStyle = A('w');
    X.lineWidth = 2;
    X.strokeRect(cx - ss, cy - ss, ss * 2, ss * 2);
    FR(cx - ss * 0.35, cy - ss * 0.35, ss * 0.7, ss * 0.7, A('w'));
  }
  // the title and the site data, beside the scope or in its corners
  function ppiInfo(t, sc) {
    const sub = `AIR SEARCH // SITE ${site} // ${rkm} km // 索敵レーダー`,
      stn = '第' + site.replace(/^0/, '') + '観測所';
    if (!sc.wide) {
      const f = Math.max(11, sc.R * 0.06),
        x0 = t.x,
        x1 = t.x + t.w,
        y0 = t.y,
        y1 = t.y + t.h;
      lbox('索敵 SEARCH RADAR', x0, y0, f, 'a', true);
      T('RANGE', x1, y0 + f * 0.5, FB(f * 0.6, 800), A('a', 0.85), 'right', 'middle');
      T(rkm + ' km', x1, y0 + f * 1.6, FB(f * 1.2, 900), A('a'), 'right', 'middle', 0.85);
      T('SITE ' + site, x0, y1 - f * 1.2, FB(f * 0.8, 900), A('a'), 'left', 'middle', 0.85);
      TS(stn, x0, y1 - f * 0.25, FM(f * 0.6), A('a', 0.8), 0.3, 'left', 'middle');
      return;
    }
    const { ix } = sc,
      hzB = t.hz && t.hz.c[0] === 'b' ? t.hz.h : 0,
      ah = t.h - hzB,
      // a long, low strip (stacked tiles) takes the range and site in a second column
      two = sc.iw > ah * 2.2,
      iw = two ? sc.iw * 0.56 : sc.iw,
      bh = Math.min(iw * 0.24, ah * (two ? 0.42 : 0.26)),
      bw = bh * 1.15,
      j = '索敵';
    // the title block: 索敵 knocked out of a solid square, SEARCH RADAR beside it, the sub-line under a rule
    FR(ix, t.y, bw, bh, A('a'));
    TS(j, ix + bw / 2, t.y + bh * 0.54, fM(j, bw * 0.84, bh * 0.66), '#000', 1.5, 'center', 'middle');
    const ex = ix + bw + 12,
      ew = iw - bw - 12;
    T('SEARCH', ex, t.y + bh * 0.3, fB('SEARCH', ew, bh * 0.4, 900, 0.82), A('a'), 'left', 'middle', 0.82);
    T('RADAR', ex, t.y + bh * 0.76, fB('SEARCH', ew, bh * 0.4, 900, 0.82), A('a'), 'left', 'middle', 0.82);
    FR(ix, t.y + bh + 8, iw, 2, A('a', 0.7));
    T(
      sub,
      ix,
      t.y + bh + 8 + Math.max(16, bh * 0.3),
      fC(sub, iw, Math.max(12, bh * 0.22)),
      A('a', 0.9),
      'left',
      'middle'
    );
    // range and site
    const rx = two ? ix + sc.iw * 0.62 : ix,
      ry = two ? t.y : t.y + bh + 14 + Math.max(16, bh * 0.3) + Math.max(12, bh * 0.22),
      rs = two ? Math.min(ah / 2.7, sc.iw * 0.12) : Math.min((t.y + ah - ry) * 0.36, iw * 0.2);
    T('RANGE', rx, ry + rs * 0.3, FB(rs * 0.3, 800), A('a', 0.85), 'left', 'middle');
    T(rkm + ' km', rx, ry + rs * 0.95, FB(rs * 0.72, 900), A('a'), 'left', 'middle', 0.85);
    T('SITE ' + site, rx, ry + rs * 1.85, FB(rs * 0.5, 900), A('a'), 'left', 'middle', 0.85);
    TS(stn, rx, ry + rs * 2.45, FM(rs * 0.36), A('a', 0.8), 0.3, 'left', 'middle');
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

  /* ---------- 04: the mode lamps and the elevation view ---------- */
  function rhiGeo(t) {
    const lh = clamp(t.h * 0.13, 22, 40),
      hzT = t.hz && t.hz.c[0] === 't' && t.hz.c[1] === 'l' ? t.hz.w : 0,
      la = [t.x + hzT, t.y, t.w - hzT, lh],
      ax = 40,
      py = t.y + lh + 16,
      pl = { x: t.x + ax, y: py, w: t.w - ax - 8, h: t.y + t.h - py - 20 };
    return { la, pl };
  }
  const lampBox = ([x, y, w, h], i) => {
    const n = LAMPS.length,
      g = 8,
      lw = (w - g * (n - 1)) / n;
    return [x + i * (lw + g), y, lw, h];
  };
  // range (km) and height (m) to the elevation view
  const RP = (pl, rk, alt) => [pl.x + (rk / rkm) * pl.w, pl.y + pl.h - (alt / ALT) * pl.h];
  function rhiStatic(t) {
    const { la, pl } = rhiGeo(t);
    LAMPS.forEach((s, i) => {
      const [x, y, w, h] = lampBox(la, i);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.55), 2);
      T(s, x + w / 2, y + h * 0.54, fB(s, w * 0.8, h * 0.5, 900, 0.85), A('a', 0.55), 'center', 'middle', 0.85);
    });
    // grid: a line every quarter of the range, every 3 km of height
    X.strokeStyle = A('a', 0.2);
    X.lineWidth = 1;
    X.setLineDash([4, 5]);
    X.beginPath();
    for (let i = 1; i <= 4; i++) {
      const [x] = RP(pl, (rkm * i) / 4, 0);
      X.moveTo(x, pl.y);
      X.lineTo(x, pl.y + pl.h);
    }
    for (let a = 3000; a <= ALT; a += 3000) {
      const [, y] = RP(pl, 0, a);
      X.moveTo(pl.x, y);
      X.lineTo(pl.x + pl.w, y);
    }
    X.stroke();
    X.setLineDash([]);
    // elevation lines from the site: 2°, 5°, 10°, 20°, each labelled where it leaves the view
    X.strokeStyle = A('a', 0.35);
    const ef = FB(Math.max(10, pl.h * 0.06), 800);
    for (const e of [2, 5, 10, 20]) {
      const tn = Math.tan((e * Math.PI) / 180),
        rk = Math.min(rkm, ALT / 1000 / tn),
        [x, y] = RP(pl, rk, rk * tn * 1000),
        [x0, y0] = RP(pl, 0, 0);
      L(x0, y0, x, y);
      T(e + '°', x + (rk < rkm ? 0 : -3), y - 3, ef, A('a', 0.7), rk < rkm ? 'center' : 'right', 'bottom');
    }
    // axes and their figures
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = 1.5;
    L(pl.x, pl.y, pl.x, pl.y + pl.h);
    L(pl.x, pl.y + pl.h, pl.x + pl.w, pl.y + pl.h);
    const af = FB(Math.max(10, pl.h * 0.065), 800);
    for (let a = 0; a <= ALT; a += 3000) {
      const [, y] = RP(pl, 0, a);
      L(pl.x - 6, y, pl.x, y);
      T(String(a / 1000), pl.x - 9, y, af, A('a', 0.85), 'right', 'middle');
    }
    for (let i = 0; i <= 4; i++) {
      const [x] = RP(pl, (rkm * i) / 4, 0);
      L(x, pl.y + pl.h, x, pl.y + pl.h + 6);
      T(String((rkm * i) / 4), x, pl.y + pl.h + 8, af, A('a', 0.85), i === 4 ? 'right' : 'center', 'top');
    }
    T('ALT km', pl.x + 6, pl.y + 2, af, A('a', 0.7), 'left', 'top');
  }

  /* ---------- per anime frame ---------- */
  function drawDyn(q) {
    X.drawImage(stat.c, 0, 0, W, H);
    const g = layout(space()),
      [t1, t2, t3, t4] = g.tiles,
      k = q - Q_SW,
      locked = q >= qLock,
      kS = locked ? kL : k; // the sweep's step: it stops on the lock
    scopeDyn(ppiGeo(t1), q, k, kS, locked);
    tableDyn(t2, q, k, kS);
    icDyn(t3, q);
    rhiDyn(t4, q, k, kS, locked);
    stateDyn(g, q);
    X.restore();
  }
  // a track's colour, by kind and the moment
  const colK = (c, q) => (c.kind === 'f' ? 'g' : c.kind === 'c' ? 'b' : q >= qUnid ? 'r' : 'b');
  // the held brightness of a return painted `age` steps ago
  const lvl = age => (age < 6 ? 1 : age < 18 ? 0.72 : age < NW ? 0.5 : 0.3);

  function scopeDyn(sc, q, k, kS, locked) {
    const { cx, cy, Ri } = sc,
      U = (x, y) => [cx + x * Ri, cy + y * Ri];
    X.save();
    X.beginPath();
    X.arc(cx, cy, Ri - 1, 0, TAU);
    X.clip();
    // the afterglow: six held wedges behind the sweep, each one flat tone; after the lock they die out in steps
    if (kS >= 0)
      for (let i = 0; i < GLOW.length; i++) {
        const kk = kS - i,
          age = k - kk;
        if (kk < 0 || age >= GLOW.length) continue;
        const a0 = th0 + (kk % NW) * DW - Math.PI / 2;
        X.fillStyle = A('g', GLOW[age]);
        X.beginPath();
        X.moveTo(cx, cy);
        X.arc(cx, cy, Ri, a0, a0 + DW);
        X.closePath();
        X.fill();
      }
    // the clutter, at its held level by how long ago the sweep crossed it
    if (kS >= 0) {
      const groups = new Map();
      for (const c of clutter) {
        const kp = kS - ((((kS - c.j) % NW) + NW) % NW);
        if (kp < 0) continue;
        const age = k - kp,
          key = age === 0 ? 'w' : lvl(age) * (c.hi ? 1 : 0.55);
        let p = groups.get(key);
        if (!p) groups.set(key, (p = []));
        p.push(c);
      }
      const qc = cs * Ri;
      for (const [key, cells] of groups) {
        X.fillStyle = key === 'w' ? A('w', 0.9) : A('b', key * 0.7);
        X.beginPath();
        for (const c of cells) {
          const [x, y] = U(c.x, c.y);
          X.rect(x - qc / 2, y - qc / 2, qc * 0.86, qc * 0.86);
        }
        X.fill();
      }
    }
    // the sweep line, or the lock beam
    if (kS >= 0 && !locked) {
      const b = th0 + ((kS % NW) + 1) * DW,
        [x, y] = SP(sc, b, Ri);
      X.strokeStyle = A('g');
      X.lineWidth = Math.max(2, Ri * 0.01);
      L(cx, cy, x, y);
    }
    const tq = q / SPS;
    let tP = null;
    if (locked) {
      tP = pos(tgt, tq);
      const b = brg(tP[0], tP[1]),
        a0 = b - Math.PI / 2;
      X.fillStyle = A('r', 0.22);
      X.beginPath();
      X.moveTo(cx, cy);
      X.arc(cx, cy, Ri, a0 - 0.025, a0 + 0.025);
      X.closePath();
      X.fill();
      X.strokeStyle = A('r');
      X.lineWidth = 2;
      const [x, y] = SP(sc, b, Ri);
      L(cx, cy, x, y);
    }
    // the tracks; their symbols scale with the scope, their figures stay readable
    const sz = Math.max(6, Ri * 0.04),
      lf = FT(Math.max(10, sz * 1.05)),
      cf = FC(Math.max(9, sz * 0.9), 600);
    for (const c of tracks) {
      const ps = paints(c, kS, 4);
      if (!ps.length && !(locked && c.kind === 'f')) continue;
      const kc = colK(c, q);
      // history dots: the earlier paints
      X.fillStyle = A(kc, 0.45);
      for (let i = 1; i < ps.length; i++) {
        const [x, y] = U(...pos(c, stepT(ps[i])));
        X.fillRect(x - sz * 0.18, y - sz * 0.18, sz * 0.36, sz * 0.36);
      }
      // friendly tracks come over the data link once the radar is locked: updated on twos
      const dl = locked && c.kind === 'f',
        tt = dl ? tq : stepT(ps[0]),
        age = dl ? 0 : k - ps[0],
        [ux, uy] = pos(c, tt);
      if (Math.hypot(ux, uy) > 0.97) continue;
      const [x, y] = U(ux, uy),
        col = age === 0 && !dl ? A('w') : A(kc, lvl(age)),
        hd = heading(c, tt),
        ll = sz * (1.2 + c.kt / 160);
      X.strokeStyle = col;
      X.fillStyle = col;
      X.lineWidth = Math.max(1.5, sz * 0.14);
      X.beginPath();
      if (c.kind === 'f') {
        // friendly: a dome
        X.arc(x, y + sz * 0.3, sz * 0.8, Math.PI, 0);
        X.closePath();
      } else X.rect(x - sz * 0.6, y - sz * 0.6, sz * 1.2, sz * 1.2);
      X.stroke();
      X.fillRect(x - sz * 0.2, y - sz * 0.2, sz * 0.4, sz * 0.4);
      // velocity leader
      L(x, y, x + Math.sin(hd) * ll, y - Math.cos(hd) * ll);
      // the track number
      T(c.tn, x + sz * 1.1, y - sz * 0.9, lf, col, 'left', 'middle');
      if (age < 18) T(c.cls, x + sz * 1.1, y + sz * 0.6, cf, col, 'left', 'middle');
      // the interceptors' lines to the intercept point
      if (c.vec && q >= qVec) {
        const [ix, iy] = U(...IP);
        X.setLineDash([sz * 0.5, sz * 0.5]);
        X.lineWidth = 1.5;
        X.strokeStyle = A('g', 0.8);
        L(x, y, ix, iy);
        X.setLineDash([]);
      }
    }
    // the target
    const ps = paints(tgt, kS, 4);
    if (ps.length || locked) {
      const kc = colK(tgt, q);
      X.fillStyle = A(kc, 0.45);
      for (let i = 1; i < ps.length; i++) {
        const [x, y] = U(...pos(tgt, stepT(ps[i])));
        X.fillRect(x - sz * 0.25, y - sz * 0.25, sz * 0.5, sz * 0.5);
      }
      const tt = locked ? tq : stepT(ps[0]),
        age = locked ? 0 : k - ps[0],
        [ux, uy] = locked ? tP : pos(tgt, tt),
        [x, y] = U(ux, uy),
        qc = Ri * 0.0125,
        white = !locked && age === 0;
      X.fillStyle = white ? A('w') : A(kc, locked ? 1 : lvl(age));
      X.beginPath();
      for (const [i, j] of blob) X.rect(x + i * qc - qc / 2, y + j * qc - qc / 2, qc * 0.9, qc * 0.9);
      X.fill();
      const rD = Math.max(qc * 7.5, 9);
      // designated: a diamond round it, the leader and the callout
      if (q >= qDes) {
        // it comes in swapping on and off on twos for a quarter second
        const din = q - qDes < 3 && (q - qDes) % 2 === 1;
        if (!din) {
          X.strokeStyle = A('r');
          X.lineWidth = Math.max(2, Ri * 0.007);
          X.beginPath();
          X.moveTo(x, y - rD);
          X.lineTo(x + rD, y);
          X.lineTo(x, y + rD);
          X.lineTo(x - rD, y);
          X.closePath();
          X.stroke();
          // the callout sits toward the middle of the scope, to the side away from the centre line
          const side = ux > 0 ? -1 : 1,
            bx = x + side * Ri * 0.22,
            by = y + (uy > 0 ? -1 : 1) * Ri * 0.18,
            fs = Math.max(10, Ri * 0.055),
            al = side < 0 ? 'right' : 'left';
          X.lineWidth = 2;
          L(x + side * rD * 0.7, y + (uy > 0 ? -1 : 1) * rD * 0.7, bx, by);
          mbox(
            [
              ['目標', 1.35],
              ['TARGET', 0.8],
              ['TN ' + tgt.tn, 0.55],
            ],
            bx,
            uy > 0 ? by - fs * 3.75 : by,
            fs,
            'r',
            al,
            locked
          );
        }
      } else if (q >= qUnid && ps.length) {
        T('NO RESP', x + rD, y + rD, FB(Math.max(10, Ri * 0.035), 900), A('r'), 'left', 'top', 0.85);
      } else if (ps.length) {
        T('?', x + rD * 0.9, y - rD * 0.6, FB(Math.max(12, Ri * 0.06), 900), A(kc, lvl(age)), 'left', 'middle');
      }
      // lock gate: square brackets snapping in over three drawings on twos
      if (locked) {
        const st = Math.min(2, q - qLock),
          gr = rD * [2.4, 1.8, 1.4][st],
          gl = gr * 0.45;
        X.strokeStyle = A('w');
        X.lineWidth = Math.max(2, Ri * 0.008);
        X.beginPath();
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          X.moveTo(x + sx * gr, y + sy * (gr - gl));
          X.lineTo(x + sx * gr, y + sy * gr);
          X.lineTo(x + sx * (gr - gl), y + sy * gr);
        }
        X.stroke();
        if (st === 2)
          lbox('LOCK', x - gr, y + gr + 4, Math.max(10, Ri * 0.045), 'w', hold(q - qLock) || q - qLock > 14, 'left');
      }
      // the intercept point and the target's projected track to it
      if (q >= qInt) {
        const [ix, iy] = U(...IP),
          s2 = Math.max(5, Ri * 0.026);
        X.setLineDash([s2 * 0.6, s2 * 0.5]);
        X.strokeStyle = A('r', 0.85);
        X.lineWidth = 1.5;
        L(x, y, ix, iy);
        X.setLineDash([]);
        X.strokeStyle = A('w');
        X.lineWidth = 2.5;
        L(ix - s2, iy - s2, ix + s2, iy + s2);
        L(ix - s2, iy + s2, ix + s2, iy - s2);
        SR(ix - s2 * 1.6, iy - s2 * 1.6, s2 * 3.2, s2 * 3.2, A('w'), 1.5);
        T('IP', ix + s2 * 2, iy, FB(Math.max(10, Ri * 0.04), 900), A('w'), 'left', 'middle');
      }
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
    const { la, pl } = rhiGeo(t);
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
    X.rect(pl.x, pl.y - 2, pl.w + 4, pl.h + 2);
    X.clip();
    const [ox, oy] = RP(pl, 0, 0),
      tq = q / SPS,
      beam = (b, c, lw) => {
        const tn = Math.tan((b * Math.PI) / 180),
          rk = Math.min(rkm, ALT / 1000 / tn),
          [x, y] = RP(pl, rk, rk * tn * 1000);
        X.strokeStyle = c;
        X.lineWidth = lw;
        L(ox, oy, x, y);
      };
    // the height-finding beam: it nods 0.5–20° in 16 steps on twos, two held traces behind it; locked, it holds on
    // the target's elevation
    if (locked) {
      const [ux, uy] = pos(tgt, tq);
      beam(Math.max(0.3, (Math.atan(tgt.alt / 1000 / (Math.hypot(ux, uy) * rkm)) * 180) / Math.PI), A('r'), 2);
    } else if (k >= 0) {
      const el = j => {
        const p = (((k - j) % 32) + 32) % 32;
        return 0.5 + (19.5 * (p < 16 ? p : 32 - p)) / 16;
      };
      beam(el(2), A('g', 0.25), 1.5);
      beam(el(1), A('g', 0.5), 1.5);
      beam(el(0), A('g'), 2);
    }
    // the returns at their range and height, replotted when the sweep paints them
    const sz = Math.max(5, pl.h * 0.035),
      lf = FT(Math.max(10, sz * 1.6));
    for (const c of all) {
      const ps = paints(c, kS, 3),
        dl = locked && (c.kind === 'f' || c === tgt);
      if (!ps.length && !dl) continue;
      const kc = colK(c, q),
        age = dl ? 0 : k - ps[0],
        col = age === 0 && !dl ? A('w') : A(kc, lvl(age)),
        rOf = tt => Math.hypot(...pos(c, tt)) * rkm;
      X.fillStyle = A(kc, 0.45);
      for (let i = 1; i < ps.length; i++) {
        const [x, y] = RP(pl, rOf(stepT(ps[i])), c.alt);
        X.fillRect(x - sz * 0.25, y - sz * 0.25, sz * 0.5, sz * 0.5);
      }
      const [x, y] = RP(pl, rOf(dl ? tq : stepT(ps[0])), c.alt);
      X.fillStyle = col;
      X.strokeStyle = col;
      X.lineWidth = 1.5;
      if (c === tgt) {
        X.fillRect(x - sz * 1.2, y - sz * 0.7, sz * 2.4, sz * 1.4);
        if (q >= qDes) SR(x - sz * 2, y - sz * 1.4, sz * 4, sz * 2.8, A('r'), 2);
      } else if (c.kind === 'f') {
        X.beginPath();
        X.arc(x, y + sz * 0.3, sz * 0.8, Math.PI, 0);
        X.closePath();
        X.stroke();
      } else X.strokeRect(x - sz * 0.6, y - sz * 0.6, sz * 1.2, sz * 1.2);
      T(c.tn, x + sz * 1.4, y - sz * 0.9, lf, col, 'left', 'middle');
    }
    // after the intercept data: the intercept range, and the target's run in to it
    if (q >= qInt) {
      const [ix] = RP(pl, Math.hypot(...IP) * rkm, 0),
        [x, y] = RP(pl, Math.hypot(...pos(tgt, tq)) * rkm, tgt.alt);
      X.setLineDash([5, 4]);
      X.strokeStyle = A('r', 0.85);
      X.lineWidth = 1.5;
      L(x, y, ix, y);
      X.setLineDash([]);
      X.fillStyle = A('w');
      X.beginPath();
      X.moveTo(ix, pl.y + pl.h);
      X.lineTo(ix - 7, pl.y + pl.h - 12);
      X.lineTo(ix + 7, pl.y + pl.h - 12);
      X.fill();
      T('IP', ix, pl.y + pl.h - 15, FB(Math.max(10, pl.h * 0.07), 900), A('w'), 'center', 'bottom');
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
        base = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      paintLayer(stat, base, drawStatic);
      X.drawImage(
        paintLayer(dyn, base + '/' + q, () => drawDyn(q)),
        0,
        0,
        W,
        H
      );
    },
  });
});
