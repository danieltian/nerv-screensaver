import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Search radar (索敵レーダー). Not in the reference videos: an original screen in the monitors' vocabulary.
   A PPI scope fills one side: range rings, a solid bearing band with its numbers knocked out in black, fine bearing
   ticks, ground clutter round the site and a few patches further out. The sweep steps 10° on twos (one turn every
   3 s) and leaves a stepped afterglow: six held wedges behind it, each a flat tone, so the fan steps down rather
   than fading. Every return is painted when the sweep crosses it: one white cel, then its colour at three held
   levels as it ages, with the last three paints left as history dots. Friendly tracks carry numbers and velocity
   leaders; a civil track sometimes crosses. One large return comes in from the edge: unknown on its first paint,
   UNIDENTIFIED (no IFF reply) on its second, then designated 目標 / TARGET with a callout; on its third paint the
   sweep stops on it, TRACK LOCK: the afterglow dies out in steps, the clutter drops to its memory level, a lock gate
   snaps in over three drawings, and the intercept data prints with the interceptors vectored to an intercept point
   and a seven-segment time to intercept. The contact table to the side adds a row at each first paint and updates
   at every paint. The static parts (scope rings, ticks, band, panel frames) are drawn once per size into a layer;
   everything else moves on twos and is drawn into a second layer 12 times a second. */
const SPS = 12, // sweep steps a second: the sweep moves on twos
  NW = 36, // wedges a turn (10° each): one turn every 3 s
  DW = TAU / NW,
  Q_SW = 3, // the sweep starts (in twos: 0.25 s)
  GLOW = [0.5, 0.32, 0.21, 0.14, 0.09, 0.05]; // the afterglow: one flat tone per wedge behind the sweep

/* Everything on this screen moves on twos, so the whole timeline counts twos (q, 1/12 s) from the start of the
   scene and the dynamic layer is drawn 12 times a second. The sweep's step k is q - Q_SW. */
const stepT = k => (k + Q_SW) / SPS;
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const brg = (x, y) => ((Math.atan2(x, -y) % TAU) + TAU) % TAU;
// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) => FB(fit(s, z => FB(z, w), maxW, maxS, sx), w),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) => FC(fit(s, z => FC(z, 700), maxW, maxS), 700);

/* An adaptive design space: 900 units on the short side, the long side following the window (clamped). Wide
   windows put the scope left and the panel right; narrow and portrait ones stack them. X.restore() after. */
function space() {
  const a = W / H,
    dw = a >= 1 ? clamp(900 * a, 900, 2000) : 900,
    dh = a >= 1 ? 900 : clamp(900 / a, 900, 1800),
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return { dw, dh, stack: a < 1.3 };
}
function layout({ dw, dh, stack }) {
  const M = 28,
    G = 16;
  let D, cx, cy, P;
  if (!stack) {
    D = Math.min(dh - 2 * M, dw * 0.56);
    cx = M + D / 2;
    cy = dh / 2;
    const px = M + D + M * 1.4;
    P = { x: px, y: M, w: dw - px - M, h: dh - 2 * M };
  } else {
    D = Math.min(dw - 2 * M, dh * 0.56);
    cx = dw / 2;
    cy = M + D / 2;
    const py = M + D + M;
    P = { x: M, y: py, w: dw - 2 * M, h: dh - py - M };
  }
  const R = D / 2,
    bw = R * 0.075,
    sc = { cx, cy, R, Ri: R - bw, bw, D };
  // the panel's blocks
  const two = P.w / P.h > 0.95,
    th = clamp(P.h * 0.15, 76, 130),
    lh = clamp(P.h * 0.065, 32, 54),
    bh = clamp(P.h * 0.13, 64, 116);
  let ti, la, tb, ic, bd;
  if (!two) {
    const ih = clamp(P.h * 0.27, 150, 250);
    ti = [P.x, P.y, P.w, th];
    la = [P.x, P.y + th + G, P.w, lh];
    const ty = la[1] + lh + G,
      by = P.y + P.h - bh,
      iy = by - G - ih;
    tb = [P.x, ty, P.w, iy - G - ty];
    ic = [P.x, iy, P.w, ih];
    bd = [P.x, by, P.w, bh];
  } else {
    const cw = (P.w - G) / 2,
      rx = P.x + cw + G;
    ti = [P.x, P.y, cw, th];
    tb = [P.x, P.y + th + G, cw, P.h - th - G];
    la = [rx, P.y, cw, lh];
    bd = [rx, P.y + P.h - bh, cw, bh];
    ic = [rx, P.y + lh + G, cw, P.h - lh - bh - 2 * G];
  }
  return { sc, ti, la, tb, ic, bd };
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
    FR(0, 0, W, H, '#000');
    const sp = space(),
      g = layout(sp);
    scopeStatic(g.sc);
    titleStatic(g.ti);
    lampsStatic(g.la);
    tableStatic(g.tb);
    icStatic(g.ic);
    X.restore();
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
    X.lineWidth = Math.max(1.5, bw * 0.1);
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
    const nf = FB(bw * 0.66, 900);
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
    X.lineWidth = 1.5;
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
    X.lineWidth = 1.5;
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
    const rf = FB(Ri * 0.036, 800);
    for (let i = 1; i <= 4; i++) {
      const [x, y] = SP(sc, Math.PI / 4, (Ri * i) / 4 - Ri * 0.03);
      T(String((rkm * i) / 4), x + Ri * 0.012, y, rf, A('a', 0.85), 'left', 'middle');
    }
    // the site
    const ss = Ri * 0.022;
    X.strokeStyle = A('w');
    X.lineWidth = 2;
    X.strokeRect(cx - ss, cy - ss, ss * 2, ss * 2);
    FR(cx - ss * 0.35, cy - ss * 0.35, ss * 0.7, ss * 0.7, A('w'));
    // the corners of the scope's square
    const f = R * 0.05,
      x0 = cx - R,
      x1 = cx + R,
      y0 = cy - R,
      y1 = cy + R;
    lbox('PPI', x0, y0, f * 0.9, 'a', true);
    TS('平面位置表示', x0, y0 + f * 2.35, FM(f * 0.62), A('a', 0.85), 0.3, 'left', 'middle');
    T('RANGE', x1, y0 + f * 0.5, FB(f * 0.6, 800), A('a', 0.85), 'right', 'middle');
    T(rkm + ' km', x1, y0 + f * 1.55, FB(f * 1.2, 900), A('a'), 'right', 'middle', 0.85);
    T(`SCAN 20 rpm // BEAM 1.4°`, x0, y1 - f * 0.9, FC(f * 0.62, 700), A('a', 0.8), 'left', 'middle');
    T(`MTI ON // STC 3 // PRF 1,200`, x0, y1 - f * 0.1, FC(f * 0.62, 700), A('a', 0.8), 'left', 'middle');
    T('SITE ' + site, x1, y1 - f * 0.9, FB(f * 0.8, 900), A('a'), 'right', 'middle', 0.85);
    TS('第' + site.replace(/^0/, '') + '観測所', x1, y1 - f * 0.05, FM(f * 0.6), A('a', 0.8), 0.3, 'right', 'middle');
  }
  function titleStatic([x, y, w, h]) {
    const bw = Math.min(w * 0.32, h * 1.55),
      j = '索敵';
    FR(x, y, bw, h, A('a'));
    TS(j, x + bw / 2, y + h * 0.54, fM(j, bw * 0.8, h * 0.68), '#000', 2, 'center', 'middle');
    const ex = x + bw + 16,
      ew = w - bw - 16,
      e = 'SEARCH RADAR';
    T(e, ex, y + h * 0.42, fB(e, ew, h * 0.62, 900, 0.8), A('a'), 'left', 'middle', 0.8);
    FR(ex, y + h * 0.75, ew, 2, A('a', 0.7));
    const sub = `AIR SEARCH // SITE ${site} // ${rkm} km // 索敵レーダー`;
    T(sub, ex, y + h * 0.92, fC(sub, ew, h * 0.15), A('a', 0.9), 'left', 'alphabetic');
  }
  const lampBox = ([x, y, w, h], i) => {
    const n = LAMPS.length,
      g = 8,
      lw = (w - g * (n - 1)) / n;
    return [x + i * (lw + g), y, lw, h];
  };
  function lampsStatic(r) {
    LAMPS.forEach((s, i) => {
      const [x, y, w, h] = lampBox(r, i);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.55), 2);
      T(s, x + w / 2, y + h * 0.54, fB(s, w * 0.8, h * 0.5, 900, 0.85), A('a', 0.55), 'center', 'middle', 0.85);
    });
  }
  const barH = h => clamp(h * 0.1, 26, 40);
  function bar([x, y, w], hh, en, jp) {
    FR(x, y, w, hh, A('a'));
    T(en, x + 10, y + hh * 0.55, fB(en, w * 0.6, hh * 0.6, 900, 0.85), '#000', 'left', 'middle', 0.85);
    TS(jp, x + w - 10, y + hh * 0.55, fM(jp, w * 0.3, hh * 0.68), '#000', 0.6, 'right', 'middle');
  }
  const tableGeo = ([x, y, w, h]) => {
    const hb = barH(h),
      ch = clamp(h * 0.08, 18, 30),
      rh = clamp((h - hb - ch - 10) / 7, 22, 50),
      n = Math.max(1, Math.floor((h - hb - ch - 10) / rh));
    return { x, y, w, h, hb, ch, rh, n, y0: y + hb + ch + 6 };
  };
  function tableStatic(r) {
    const tg = tableGeo(r),
      { x, y, w, h, hb, ch } = tg;
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
    bar(r, hb, 'CONTACTS // TRACK FILE', '探知目標');
    let cx = x + 10;
    const f = FC(ch * 0.62, 700);
    for (const [s, k] of COLS) {
      T(s, cx, y + hb + ch * 0.6, f, A('a', 0.85), 'left', 'middle');
      cx += (w - 20) * k;
    }
    FR(x + 8, y + hb + ch + 1, w - 16, 1.5, A('a', 0.5));
    // faint rules under the rows
    for (let i = 1; i <= tg.n; i++) FR(x + 8, tg.y0 + i * tg.rh - 2, w - 16, 1, A('a', 0.18));
  }
  function icStatic(r) {
    const [x, y, w, h] = r;
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
    const hb = barH(h);
    bar(r, hb, 'INTERCEPT DATA', '迎撃諸元');
    // the waiting state, covered once the data comes up
    stripes(x + 8, y + hb + 8, w - 16, h - hb - 16, A('a', 0.12), 12, 0);
    const s = 'NO TRACK // 追尾待機',
      ih = h - hb - 16;
    T(s, x + w / 2, y + hb + 8 + ih / 2, FB(Math.min(ih * 0.2, (w * 0.8) / (s.length * 0.5)), 900), A('a', 0.6), 'center', 'middle', 0.85);
  }

  /* ---------- per anime frame ---------- */
  function drawDyn(q) {
    X.drawImage(stat.c, 0, 0, W, H);
    const sp = space(),
      g = layout(sp),
      k = q - Q_SW,
      locked = q >= qLock,
      kS = locked ? kL : k; // the sweep's step: it stops on the lock
    scopeDyn(g.sc, q, k, kS, locked);
    lampsDyn(g.la, q);
    tableDyn(g.tb, q, k, kS);
    icDyn(g.ic, q);
    band(g.bd, q);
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
      X.lineWidth = Math.max(2, Ri * 0.008);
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
    // the tracks
    const sz = Ri * 0.032;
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
      const lf = FT(sz * 1.05);
      T(c.tn, x + sz * 1.1, y - sz * 0.9, lf, col, 'left', 'middle');
      if (age < 18) T(c.cls, x + sz * 1.1, y + sz * 0.4, FC(sz * 0.9, 600), col, 'left', 'middle');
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
      const rD = qc * 7.5;
      // designated: a diamond round it, the leader and the callout
      if (q >= qDes) {
        // it comes in swapping on and off on twos for a quarter second
        const din = q - qDes < 3 && (q - qDes) % 2 === 1;
        if (!din) {
          X.strokeStyle = A('r');
          X.lineWidth = Math.max(2, Ri * 0.006);
          X.beginPath();
          X.moveTo(x, y - rD);
          X.lineTo(x + rD, y);
          X.lineTo(x, y + rD);
          X.lineTo(x - rD, y);
          X.closePath();
          X.stroke();
          // the callout sits toward the middle of the scope, to the side away from the centre line
          const side = ux > 0 ? -1 : 1,
            bx = x + side * Ri * 0.2,
            by = y + (uy > 0 ? -1 : 1) * Ri * 0.17,
            fs = Ri * 0.05,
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
        T('NO RESP', x + rD, y + rD, FB(Ri * 0.03, 900), A('r'), 'left', 'top', 0.85);
      } else if (ps.length) {
        T('?', x + rD * 0.9, y - rD * 0.6, FB(Ri * 0.05, 900), A(kc, lvl(age)), 'left', 'middle');
      }
      // lock gate: square brackets snapping in over three drawings on twos
      if (locked) {
        const st = Math.min(2, q - qLock),
          gr = rD * [2.4, 1.8, 1.4][st],
          gl = gr * 0.45;
        X.strokeStyle = A('w');
        X.lineWidth = Math.max(2, Ri * 0.007);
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
        if (st === 2) lbox('LOCK', x - gr, y + gr + 4, Ri * 0.038, 'w', hold(q - qLock) || q - qLock > 14, 'left');
      }
      // the intercept point and the target's projected track to it
      if (q >= qInt) {
        const [ix, iy] = U(...IP),
          s2 = Ri * 0.022;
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
        T('IP', ix + s2 * 2, iy, FB(Ri * 0.035, 900), A('w'), 'left', 'middle');
      }
    }
    X.restore();
  }

  function lampsDyn(r, q) {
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
      const [x, y, w, h] = lampBox(r, i);
      FR(x, y, w, h, A(on[i]));
      T(s, x + w / 2, y + h * 0.54, FB(Math.min(h * 0.5, (w * 0.8) / (s.length * 0.62)), 900), '#000', 'center', 'middle', 0.85);
    });
  }

  function tableDyn(r, q, k, kS) {
    const tg = tableGeo(r),
      { x, w, rh, n, y0 } = tg,
      shown = order.filter(c => c.k1 <= kS && kS >= 0),
      rows = shown.slice(-n),
      f = FT(Math.min(rh * 0.62, (w - 20) * 0.044));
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
        FR(x + 6, y, w - 12, rh - 3, A('w'));
        tc = '#000';
      } else if (tgtRow && (q - qDes >= 3 || (q - qDes) % 2 === 0)) {
        FR(x + 6, y, w - 12, rh - 3, A('r'));
        tc = '#000';
      }
      // a mark on the row the sweep just updated
      const up = ps.length && k - ps[0] < 3 && !locked;
      if (up && !fresh && !tgtRow) FR(x + 6, y + rh * 0.2, 4, rh * 0.55, A(kc));
      const iff =
          c.kind === 'f' ? 'FRIEND' : c.kind === 'c' ? 'MODE 3' : q >= qDes ? 'HOSTILE' : q >= qUnid ? 'NO RESP' : '----',
        cls = c === tgt ? (q >= qDes ? 'TARGET' : q >= qUnid ? 'UNID' : 'UNK') : c.cls,
        vals = [
          c.tn,
          cls,
          pad(Math.round((brg(ux, uy) * 180) / Math.PI) % 360, 3),
          (Math.hypot(ux, uy) * rkm).toFixed(1),
          String(c.kt),
          iff,
        ];
      let cx = x + 10;
      vals.forEach((v, j) => {
        T(v, cx, y + rh * 0.5, f, tc, 'left', 'middle');
        cx += (w - 20) * COLS[j][1];
      });
    });
    if (!rows.length && Math.floor(q / 6) % 2 === 0) T('NO CONTACT', x + 10, y0 + rh * 0.5, f, A('a', 0.7), 'left', 'middle');
  }

  function icDyn([x, y, w, h], q) {
    const hb = barH(h),
      iy = y + hb + 8,
      ih = h - hb - 16;
    if (q < qInt) return;
    FR(x + 6, iy - 2, w - 12, ih + 4, '#000');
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
        ['ASGN', tracks.filter(c => c.vec).map(c => c.tn).join(', ')],
      ],
      nShow = Math.min(lines.length, q - qInt + 1),
      wide = w / ih > 1.9,
      lw = wide ? w * 0.52 : w - 16,
      segH = wide ? Math.min(ih * 0.42, (w - lw - 24) / 3.4) : Math.min(ih * 0.22, (w - 32) / 3.4),
      listH = wide ? ih : ih - segH - 34,
      rh = Math.min(listH / lines.length, 42),
      f = FT(rh * 0.7);
    for (let i = 0; i < nShow; i++) {
      const yy = iy + rh * (i + 0.5);
      T(lines[i][0], x + 14, yy, f, A('a'), 'left', 'middle');
      T(lines[i][1], x + 14 + lw * 0.3, yy, f, A('w'), 'left', 'middle');
    }
    if (nShow < lines.length) return;
    // time to intercept, counting down
    const rem = Math.max(0, tti0 - Math.floor((q - qInt) / SPS)),
      str = pad(Math.floor(rem / 60)) + ':' + pad(rem % 60),
      sx = wide ? x + lw + 12 : x + 16,
      sy = wide ? iy + ih * 0.5 - segH * 0.3 : iy + listH + 22;
    T('TIME TO INTERCEPT', sx, sy - 8, FB(Math.min(segH * 0.24, 20), 900), A('r'), 'left', 'bottom', 0.85);
    seven(str, sx, sy, segH, A('r'), A('r', 0.1));
  }

  function band([x, y, w, h], q) {
    let e, j, k, solid;
    if (q >= qLock) [e, j, k, solid] = ['TRACK LOCK', '目標捕捉', 'r', q - qLock > 14 || hold(q - qLock)];
    else if (q >= qDes) [e, j, k, solid] = ['TARGET', '目標', 'r', q - qDes > 14 || hold(q - qDes)];
    else if (q >= qUnid) [e, j, k, solid] = ['UNIDENTIFIED', '未確認', 'r', q - qUnid < 14 && hold(q - qUnid)];
    else if (q >= qNew) [e, j, k, solid] = ['NEW CONTACT', '新規探知', 'b', q - qNew < 6 && hold(q - qNew)];
    else [e, j, k, solid] = ['SEARCH', '索敵中', 'a', false];
    if (solid) FR(x, y, w, h, A(k));
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 8, y + 8, w - 16, h - 16, solid ? '#000' : A(k), 2);
    const c = solid ? '#000' : A(k),
      fs = Math.min(h * 0.62, (w * 0.6) / (e.length * 0.62)),
      ef = FB(fs, 900);
    T(e, x + 24, y + h * 0.54, ef, c, 'left', 'middle', 0.84);
    const tw = MW(e, ef) * 0.84,
      jw = w - tw - 72;
    if (jw > 30) TS(j, x + w - 22, y + h * 0.54, FM(Math.min(h * 0.46, jw / j.length)), c, 1, 'right', 'middle');
    // searching: a hazard-free scan bar under the word, stepping on twos
    if (!solid && q < qNew) {
      const p = (q % 24) / 24;
      FR(x + 24 + (w - 48) * p, y + h - 16, (w - 48) / 12, 4, A('a'));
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
        base = `${c.width}x${c.height}/${W}x${H}/${E.id}/${document.fonts ? document.fonts.status : ''}`;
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
