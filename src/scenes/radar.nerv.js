import { X } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Search radar, NERV version: the anime's own scope (50300 / 51226: a square frame holding a large circular bearing
   ring, a fat band with dense ticks; outside the square a colour field with + marks and a signed scale ruler, a
   boxed caption at the top right) with the concentric range arcs of 15515.
   - the scope: the bearing ring a fat orange band, ticked every 2°, longer every 10°, its bearings figured every
     30°; inside it the range rings as thin arcs, their ranges boxed down the south axis, the site a + at the
     centre; the square navy, + marks in its corners; outside it the field (a still gradient) with + marks, the
     ruler down the left (the north–south offset from the site, signed, in tens of km) and the 0 marks of the axes;
   - the search is a bold white segment of the ring stepping round 10° on twos, a turn every 3 s: no wedge, no
     afterglow. Each return is a + set where the search last crossed it (a white cel as it is painted) with its
     boxed code: friendly α-0n green, civil β-01 white; the hostile γ-01 comes in from the edge: ? on its first
     paint (NEW CONTACT), NO IFF in red on its second (UNIDENTIFIED), then designated: a red boxed 目標 / TARGET
     plate on it with a straight bearing line from the site; on its third paint the search stops on it (TRACK
     LOCK): the segment holds red at its bearing (figured on the ring), the plate turns solid, the interceptors
     are vectored along thin lines to the intercept point (a white boxed IP);
   - the box at the top right says what is happening (as 50300's "5th ANGEL: A.T. Field; extended"); the
     escalation is a slab beside the scope (under it on a tall screen), swapping two-cel at each step; TIME TO
     INTERCEPT counts down in giant figures once the intercept data is up; the returns on the scope are counted by
     class in three plates at the foot (α FRIEND, β CIVIL, γ UNKNOWN turning HOSTILE).
   Same random draws, timeline and sounds as the original (radar.js). */
const SPS = 12, // sweep steps a second: the sweep moves on twos
  NW = 36, // wedges a turn (10° each): one turn every 3 s
  DW = TAU / NW,
  Q_SW = 3; // the sweep starts (in twos: 0.25 s)
const stepT = k => (k + Q_SW) / SPS;
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const brg = (x, y) => ((Math.atan2(x, -y) % TAU) + TAU) % TAU;
const FRIENDS = ['VTOL', 'VTOL', 'INTCPT', 'AEW', 'TRANS', 'PATROL'];

EVN('radar', { tv: 1.3, eoe: 1.2, rb: 1.1 }, 'battle', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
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

  function stateAt(q) {
    if (q >= qLock) return ['TRACK LOCK', '目標捕捉', 'r', q - qLock, q - qLock > 14 || hold(q - qLock)];
    if (q >= qDes) return ['TARGET', '目標', 'r', q - qDes, q - qDes > 14 || hold(q - qDes)];
    if (q >= qUnid) return ['UNIDENTIFIED', '未確認', 'r', q - qUnid, q - qUnid < 14 && hold(q - qUnid)];
    if (q >= qNew) return ['NEW CONTACT', '新規探知', 'b', q - qNew, q - qNew < 6 && hold(q - qNew)];
    return ['SEARCH', '索敵中', 'a', -1, false];
  }

  // the returns' codes, as the board's α-01: friendly α, civil β, the hostile γ
  {
    let n = 0;
    for (const c of tracks) c.code = c.kind === 'f' ? 'α-' + pad(++n) : 'β-01';
    tgt.code = 'γ-01';
  }
  // the ring's step: 20 km on the longer ranges, 10 on the shorter
  const step = rkm >= 100 ? 20 : 10;

  /* ---------- layout: the square scope at the left with a column at the right (wide screens), or the scope on top
     with the slab and the countdown under it (square and tall screens) ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    const side = !port && w >= 1170;
    let S, sx, sy, col;
    if (side) {
      const CW = clamp(w * 0.27, 300, 460),
        right = w - CW - 40;
      S = Math.min(h - 80, right - 96);
      sx = right - S;
      sy = (h - S) / 2;
      col = [right + 40, 0, w - right - 40 - 34, h];
    } else {
      const tall = h > 1500,
        top = port ? (tall ? 250 : 160) : 100,
        foot = port ? (tall ? 560 : 260) : 236;
      S = Math.min(w - (port ? 96 : 120), h - top - foot);
      sx = (w - S) / 2 + (port ? 22 : 0);
      sy = top;
      col = [40, sy + S + 36, w - 80, 0];
      col[3] = h - 26 - col[1];
    }
    const cx = sx + S / 2,
      cy = sy + S / 2,
      R1 = S * 0.47,
      bw = S * 0.078,
      R0 = R1 - bw,
      Rr = R0 - S * 0.025; // the edge of cover
    return (G = { port, side, w, h, S, sx, sy, col, cx, cy, R1, R0, bw, Rr, fs: port ? 18 : 16 });
  }
  const SP = (g, ux, uy) => [g.cx + ux * g.Rr, g.cy + uy * g.Rr],
    // a point at bearing b, radius r from the site
    BP = (g, b, r) => [g.cx + Math.sin(b) * r, g.cy - Math.cos(b) * r];
  // a box bw × bh beside a mark at x, y, on the side away from the site (so the bearing line stays clear), kept
  // inside the square; returns its top-left corner
  function beside(g, x, y, bw, bh) {
    const bx = x >= g.cx ? x + 14 : x - 14 - bw,
      by = y >= g.cy ? y + 14 : y - 14 - bh;
    return [clamp(bx, g.sx + 8, g.sx + g.S - 8 - bw), clamp(by, g.sy + 8, g.sy + g.S - 8 - bh)];
  }
  // a box bw × bh beside a mark at x, y at bearing b from the site, square to the bearing line (so neither the line
  // nor the ring's segment at that bearing is covered), on whichever side has room in the square
  function across(g, x, y, b, bw, bh) {
    const nx = Math.cos(b),
      ny = Math.sin(b),
      k = (Math.abs(nx) * bw + Math.abs(ny) * bh) / 2 + 16;
    let best = null;
    for (const s of [1, -1]) {
      const bx = x + s * nx * k - bw / 2,
        by = y + s * ny * k - bh / 2,
        cx = clamp(bx, g.sx + 8, g.sx + g.S - 8 - bw),
        cy = clamp(by, g.sy + 8, g.sy + g.S - 8 - bh),
        cost = Math.abs(cx - bx) + Math.abs(cy - by);
      if (!best || cost < best[2]) best = [cx, cy, cost];
    }
    return best;
  }
  // a + cross
  function cross(x, y, l, c, lw) {
    pen(c, lw);
    X.beginPath();
    X.moveTo(x - l, y);
    X.lineTo(x + l, y);
    X.moveTo(x, y - l);
    X.lineTo(x, y + l);
    X.stroke();
  }

  /* ---------- the scope as it stands: the field, the square, the ring, the range arcs, the ruler; one picture ---------- */
  const board = {};
  function scope(g) {
    const { w, h, S, sx, sy, cx, cy, R0, R1, bw, Rr, port } = g;
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}`, () => {
      // the field: a still gradient, + marks on a grid
      const gr = X.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, A('g', 0.42));
      gr.addColorStop(0.55, A('g', 0.2));
      gr.addColorStop(1, A('c', 0.42));
      X.fillStyle = gr;
      X.fillRect(0, 0, w, h);
      const cs = port ? 300 : 280;
      for (let y = cy - Math.ceil(cy / cs) * cs; y < h + cs; y += cs)
        for (let x = cx - Math.ceil(cx / cs) * cs + cs / 2; x < w + cs; x += cs)
          if (x < sx - 30 || x > sx + S + 30 || y < sy - 30 || y > sy + S + 30) cross(x, y, 22, A('a'), 2.5);
      // the square: navy, a pale frame, + marks in its corners
      FR(sx, sy, S, S, '#000');
      FR(sx, sy, S, S, A('c', 0.2));
      SR(sx, sy, S, S, A('w', 0.85), port ? 6 : 5);
      for (const [fx, fy] of [
        [0.12, 0.12],
        [0.88, 0.12],
        [0.12, 0.88],
        [0.88, 0.88],
      ])
        cross(sx + S * fx, sy + S * fy, 22, A('a'), 2.5);
      // the bearing ring: a fat band, dense ticks, bearings every 30°
      X.fillStyle = A('a', 0.3);
      X.beginPath();
      X.arc(cx, cy, R1, 0, TAU);
      X.arc(cx, cy, R0, 0, TAU, true);
      X.fill();
      X.fillStyle = '#000';
      X.beginPath();
      X.arc(cx, cy, R0, 0, TAU);
      X.fill();
      pen(A('a'), 2.5);
      X.beginPath();
      X.arc(cx, cy, R1, 0, TAU);
      X.moveTo(cx + R0, cy);
      X.arc(cx, cy, R0, 0, TAU);
      X.stroke();
      pen(A('a'), 2);
      X.beginPath();
      for (let d = 0; d < 360; d += 2) {
        const b = (d * Math.PI) / 180,
          l = d % 30 === 0 ? bw * 0.5 : d % 10 === 0 ? bw * 0.36 : bw * 0.2,
          [x1, y1] = BP(g, b, R1),
          [x2, y2] = BP(g, b, R1 - l);
        X.moveTo(x1, y1);
        X.lineTo(x2, y2);
      }
      X.stroke();
      const bf = clamp(bw * 0.3, 14, 20);
      for (let d = 0; d < 360; d += 30) {
        const [x, y] = BP(g, (d * Math.PI) / 180, R0 + bw * 0.27);
        T(pad(d, 3), x, y, FB(bf, 900), A('a'), 'center', 'middle', 0.9);
      }
      // the range arcs: a thin ring a step, figured down the south axis
      pen(A('a', 0.6), 1.5);
      X.beginPath();
      for (let r = step; r < rkm; r += step) {
        X.moveTo(cx + (Rr * r) / rkm, cy);
        X.arc(cx, cy, (Rr * r) / rkm, 0, TAU);
      }
      X.stroke();
      pen(A('a', 0.85), 2);
      X.beginPath();
      X.arc(cx, cy, Rr, 0, TAU);
      X.stroke();
      const rf = g.fs - 2;
      for (let r = step; r <= rkm; r += step * (rkm / step > 6 ? 2 : 1))
        lbox(String(r), cx, cy + (Rr * r) / rkm - rf * 0.72, rf, A('a', 0.9), false, 'center', '#000');
      // the axes' ticks at the edge of cover, and the site
      pen(A('a'), 2.5);
      X.beginPath();
      for (const b of [0, 1, 2, 3]) {
        const a = (b * Math.PI) / 2,
          [x1, y1] = BP(g, a, Rr - 12),
          [x2, y2] = BP(g, a, Rr + 12);
        if (b !== 2) {
          X.moveTo(x1, y1);
          X.lineTo(x2, y2);
        }
      }
      X.stroke();
      cross(cx, cy, 16, A('w'), 2.5);
      // the ruler down the left: the north–south offset from the site in steps, signed; the 0 marks of the axes
      const rx = sx - (port ? 14 : 30),
        u = (Rr * step) / rkm,
        lf = port ? 17 : 16;
      pen(A('a'), 2);
      X.beginPath();
      for (let k = -40; k <= 40; k++) {
        const y = cy - (k * u) / 2;
        if (y < -4 || y > h + 4) continue;
        X.moveTo(rx, y);
        X.lineTo(rx - (k % 2 ? 9 : 20), y);
      }
      X.moveTo(sx + S + 8, cy);
      X.lineTo(sx + S + 34, cy);
      X.moveTo(cx, sy - 8);
      X.lineTo(cx, sy - 30);
      X.moveTo(cx, sy + S + 8);
      X.lineTo(cx, sy + S + 30);
      X.stroke();
      for (let k = -20; k <= 20; k++) {
        const y = cy - k * u;
        if (y < 10 || y > h - 10) continue;
        T(k ? (k > 0 ? '+' : '−') + Math.abs(k) : '0', rx - 24, y, FB(lf, 900), A('a'), 'right', 'middle', 0.9);
      }
      T(`×${step} km`, rx - 4, Math.max(16, sy - 40), FB(lf - 2, 900), A('a'), 'right', 'middle', 0.9);
    });
  }

  // the caption box at the top right, as 50300's: a word large, a line under it
  function capBox(l1, l2, x, y, wd, k, al = 'right') {
    const f1 = FB(32, 900),
      f2 = FB(24, 900),
      bw = Math.max(wd, Math.max(MW(l1, f1), MW(l2, f2)) * 0.9 + 44),
      bh = 104,
      bx = al === 'right' ? x - bw : x;
    FR(bx, y, bw, bh, '#000');
    SR(bx + 2, y + 2, bw - 4, bh - 4, A(k), 4);
    TI(l1, bx + 22, y + 38, f1, A(k), 'left', 'middle', 0.9);
    T(l2, bx + 22, y + 76, f2, A(k), 'left', 'middle', 0.9);
  }
  // the escalation slab: the Japanese large, the English beside it; solid (black type) or outlined
  function slab(x, y, wd, ht, jp, en, k, solid) {
    FR(x, y, wd, ht, solid ? A(k) : '#000');
    if (!solid) SR(x + 2, y + 2, wd - 4, ht - 4, A(k), 5);
    const c = solid ? '#000' : A(k),
      jh = Math.min(
        ht * 0.5,
        fit(jp, z => FM(z, 900), wd * 0.46, 999)
      ),
      jw = MW(jp, FM(jh, 900)),
      eh = Math.min(
        ht * 0.3,
        fit(en, z => FB(z, 900), wd - jw - 70, 999, 0.86)
      );
    TI(jp, x + 24, y + ht * 0.52, FM(jh, 900), c, 'left', 'middle');
    TI(en, x + 24 + jw + 22, y + ht * 0.55, FB(eh, 900), c, 'left', 'middle', 0.86);
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('rd', lt > 0.6, () => sfx('radio'));
      const q = Math.floor(lt * SPS + 1e-6),
        k = q - Q_SW,
        locked = q >= qLock,
        kS = locked ? kL : k; // the sweep's step: it stops on the lock
      for (const c of order) once('p' + c.tn, k >= c.k1 && !locked, () => chatS('blip', c === tgt ? 1500 : 2200));
      once('turn' + Math.floor(k / NW), k >= 0 && !locked, () => chatS('chatter'));
      once('unid', q >= qUnid, () => sfx('alarm'));
      once('des', q >= qDes, () => sfx('stamp'));
      once('lock', locked, () => sfx('lock'));
      once('int', q >= qInt, () => sfx('field'));
      for (let i = 0; i < 8; i++) once('ty' + i, q >= qInt + i, () => chatS('type'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        tq = q / SPS,
        fs = g.fs,
        [se, sj, sk, sd, solid] = stateAt(q);

      /* --- the scope, printing in from the top in six steps on twos --- */
      putBoard(scope(g), Math.min(1, (Math.floor(lt * 12) + 1) / 6));

      /* --- the search: a white segment of the ring stepping round on twos; red, held, at the lock --- */
      if (kS >= 0) {
        const j = locked ? wedge(brg(...pos(tgt, tq))) : kS % NW,
          a0 = th0 + j * DW - Math.PI / 2,
          lockC = locked && (q - qLock > 2 || (q - qLock) % 2 === 0);
        X.fillStyle = A(locked ? (lockC ? 'r' : 'w') : 'w');
        X.beginPath();
        X.arc(g.cx, g.cy, g.R1 + 3, a0, a0 + DW);
        X.arc(g.cx, g.cy, g.R0 - 3, a0 + DW, a0, true);
        X.closePath();
        X.fill();
      }

      // the target's place now (held at its last paint until the lock)
      const tps = paints(tgt, kS, 1),
        tShown = locked || tps.length > 0,
        tpos = tShown ? SP(g, ...(locked ? pos(tgt, tq) : pos(tgt, stepT(tps[0])))) : null,
        des = tShown && q >= qDes;
      // its bearing line from the site once designated, its bearing figured on the ring at the lock
      if (des) {
        pen(A('r'), locked ? 4 : 2.5);
        X.beginPath();
        X.moveTo(g.cx, g.cy);
        X.lineTo(...tpos);
        X.stroke();
      }
      if (locked) {
        const b = brg(...pos(tgt, tq)),
          [bx, by] = BP(g, b, g.R0 - 30),
          s = pad(Math.round((b * 180) / Math.PI) % 360, 3) + '°';
        lbox(s, bx, by - fs * 0.72, fs, 'r', true, 'center', '#000');
      }
      // the intercept point, and the interceptors' vectors to it
      const ip = q >= qInt ? SP(g, ...IP) : null;
      if (ip && tq > tVec) {
        pen(A('g', 0.8), 2, [10, 8]);
        X.beginPath();
        for (const c of tracks)
          if (c.vec) {
            X.moveTo(...SP(g, ...pos(c, tq)));
            X.lineTo(...ip);
          }
        X.stroke();
        X.setLineDash([]);
      }

      /* --- the returns: a + each where the search last crossed it, a white cel as it is painted; boxed codes --- */
      const placed = []; // the codes' boxes so far: a code that would land on one steps up or down clear of it
      for (const c of all) {
        const ps = c === tgt ? tps : paints(c, kS, 1),
          dl = locked && (c.kind === 'f' || c === tgt);
        if (!ps.length && !dl) continue;
        const tt = dl ? tq : stepT(ps[0]),
          [ux, uy] = pos(c, tt);
        if (Math.hypot(ux, uy) > 0.97) continue;
        const [x, y] = c === tgt ? tpos : SP(g, ux, uy),
          age = dl ? 1 : k - ps[0],
          kc = c.kind === 'f' ? 'g' : c.kind === 'c' ? 'w' : q >= qUnid ? 'r' : 'w';
        cross(x, y, port ? 16 : 14, A(age === 0 ? 'w' : kc), age === 0 ? 4 : 3);
        const code = c !== tgt ? c.code : q < qUnid ? '? ' + c.code : c.code + '  NO IFF',
          lk = c !== tgt ? kc : q < qUnid ? 'w' : 'r';
        if (c !== tgt || q < qDes) {
          const bw = MW(code, FC(fs, 700)) + fs * 0.9,
            bh = fs * 1.45,
            [lx, ly0] = beside(g, x, y, bw, bh),
            hit = yy => placed.some(([px, py, pw, ph]) => lx < px + pw && px < lx + bw && yy < py + ph && py < yy + bh);
          let ly = ly0;
          for (let n = 1; n < 6 && hit(ly); n++)
            ly = clamp(ly0 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (bh + 4), g.sy + 8, g.sy + g.S - 8 - bh);
          placed.push([lx, ly, bw, bh]);
          lbox(code, lx, ly, fs, lk, false, 'left', '#000');
        } else {
          // the target plate: 目標 large, TARGET (or LOCK) and the code under it
          const on = locked || q - qDes > 14 || hold(q - qDes),
            pf = port ? 30 : 26,
            l2 = (locked ? 'LOCK ' : 'TARGET ') + c.code,
            pw = Math.max(MW('目標', FM(pf, 900)), MW(l2, FB(pf * 0.62, 900))) + 26,
            ph = pf * 2.2,
            [px, py] = across(g, x, y, brg(ux, uy), pw, ph);
          FR(px - 3, py - 3, pw + 6, ph + 6, '#000');
          if (on) FR(px, py, pw, ph, A('r'));
          SR(px + 1.5, py + 1.5, pw - 3, ph - 3, A('r'), 3);
          TI('目標', px + 13, py + pf * 0.72, FM(pf, 900), on ? '#000' : A('r'), 'left', 'middle');
          TI(l2, px + 13, py + pf * 1.68, FB(pf * 0.62, 900), on ? '#000' : A('r'), 'left', 'middle', 0.9);
        }
      }
      if (ip) {
        cross(...ip, 14, A('w'), 3);
        lbox('IP', ip[0] + 14, ip[1] + 8, fs, 'w', true, 'left', '#000');
      }

      /* --- the title, the caption box, the slab, the time to intercept --- */
      const m = port ? 40 : 34,
        live = q >= qInt;
      FR(m - 10, (port ? 40 : 24) - 10, 320, 86, '#000');
      cap('SEARCH RADAR', `索敵レーダー   SITE ${site} // ${rkm} km`, m, port ? 40 : 24, port ? 28 : 26);
      {
        const bB = brg(...pos(tgt, tq)),
          rng = Math.round(Math.hypot(...pos(tgt, tq)) * rkm),
          dd = `BRG ${pad(Math.round((bB * 180) / Math.PI) % 360, 3)}  RNG ${rng} km`,
          [l1, l2] =
            q >= qLock
              ? [`TRACK LOCK ${tgt.code}:`, tq > tVec ? 'interceptors vectored' : 'search held; ' + dd]
              : q >= qDes
                ? [`目標 ${tgt.code}:`, 'designated; ' + dd]
                : q >= qUnid
                  ? [`${tgt.code} UNIDENTIFIED:`, 'no IFF response; ' + dd]
                  : q >= qNew
                    ? [`NEW CONTACT ${tgt.code}:`, dd]
                    : [`SITE ${site} SEARCH:`, `10° steps; 3 s a turn; ${rkm} km`],
          kk = q >= qUnid ? 'r' : 'a';
        if (g.side) capBox(l1, l2, w - 34, port ? 40 : 30, Math.min(g.col[2] + 80, 520), kk);
        else capBox(l1, l2, w - m, port ? 40 : 24, 0, kk);
      }
      // the slab and the countdown: in the column, or side by side (stacked on a tall screen) under the scope
      const [cx0, cy0, cw0, ch0] = g.col,
        stack = g.side || (port && h > 1500);
      let sl, cd; // [x, y, w, h]
      if (g.side) {
        sl = [cx0, 190, cw0, 150];
        cd = [cx0, 380, cw0, g.sy + g.S - 380 - 150];
      } else if (stack) {
        sl = [cx0, cy0, cw0, 170];
        cd = [cx0, cy0 + 200, cw0, ch0 - 200 - 130];
      } else {
        const sw = cw0 * 0.46;
        sl = [cx0, cy0, sw, ch0];
        cd = [cx0 + sw + 30, cy0, cw0 - sw - 30, ch0];
      }
      slab(...sl, sj, se, sk, solid && sd >= 0);
      {
        const [x, y, wd, ht] = cd,
          rem = live ? Math.max(0, tti0 - Math.floor((q - qInt) / SPS)) : 0,
          s = pad(Math.floor(rem / 60)) + ':' + pad(rem % 60),
          lf = port ? 24 : 22,
          dh = Math.min(ht - lf * 2.6, (wd / (MW('00:00', FB(100, 900)) * 0.62)) * 72, port ? 230 : 190),
          inv = live && q - qInt < 6 && hold(q - qInt),
          c = inv ? '#000' : A(live ? 'r' : 'a', live ? 1 : 0.45);
        if (inv) FR(x - 10, y - 6, wd + 20, lf * 2 + dh + 22, A('r'));
        T(
          '迎撃まで  TIME TO INTERCEPT',
          x,
          y + lf * 0.6,
          FB(lf, 900),
          inv ? '#000' : A(live ? 'r' : 'a'),
          'left',
          'middle',
          0.9
        );
        T(s, x - dh * 0.03, y + lf * 1.6 + dh, FB(dh / 0.72, 900), c, 'left', 'alphabetic', 0.62);
      }
      // the returns on the scope by class: a plate each, along the foot of the column (or of a tall screen)
      if (g.side || stack) {
        const n = { f: 0, c: 0, t: 0 };
        for (const c of all) {
          const ps = c === tgt ? tps : paints(c, kS, 1);
          if (ps.length || (locked && (c.kind === 'f' || c === tgt))) n[c.kind]++;
        }
        const pw = (cw0 - 24) / 3,
          ph = 96,
          py = g.side ? g.sy + g.S - ph : h - 40 - ph,
          hk = q >= qUnid ? 'r' : 'w';
        [
          ['α  FRIEND', n.f, 'g'],
          ['β  CIVIL', n.c, 'w'],
          [q >= qUnid ? 'γ  HOSTILE' : 'γ  UNKNOWN', n.t, n.t ? hk : 'a'],
        ].forEach(([lab, v, kk], i) => {
          const px = cx0 + i * (pw + 12),
            on = kk === 'r' && q >= qDes;
          FR(px, py, pw, ph, on ? A('r') : '#000');
          if (!on) SR(px + 1.5, py + 1.5, pw - 3, ph - 3, A(kk), 3);
          TI(lab, px + 12, py + 22, FB(port ? 19 : 17, 900), on ? '#000' : A(kk), 'left', 'middle', 0.9);
          T(pad(v), px + pw - 12, py + ph * 0.64, FB(ph * 0.5, 900), on ? '#000' : A(kk), 'right', 'middle', 0.9);
        });
      }
      X.restore();
    },
  });
});
