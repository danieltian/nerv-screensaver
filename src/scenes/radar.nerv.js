import { X } from '../core/canvas.js';
import { TAU, chance, fbm, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox, seven } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Search radar, NERV version: the concentric defense screen (v1-S31 / 16327): range rings and spokes filling the
   height, the bearing ring round them, and the boxes in the corners the circle leaves free.
   - the sweep is one flat wedge and its line, stepping 10° on twos (a turn every 3 s); every return is painted
     when the sweep crosses it: one white cel, then its colour at held levels as it ages;
   - friendly tracks (green domes with velocity leaders and numbers), a civil one sometimes (yellow);
   - one large return comes in from the edge: a yellow box with a ? on its first paint (NEW CONTACT), red with NO
     RESP on its second (UNIDENTIFIED), then designated: a red box round it and the 目標 TARGET callout; on its third
     paint the sweep stops on it (TRACK LOCK): a red beam, a lock gate snapping in over three drawings; the
     interceptors are vectored to the intercept point and the time to intercept counts down;
   - the corners: the title, the time to intercept (16327's TIME REMAINING), the state (searching → 新規探知 →
     未確認 → 目標 → 目標捕捉, solid as each comes in) and the target's data as it prints.
   Same tracks, timing and sounds as the original (radar.js); its contact table, elevation view and clutter go. */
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

  // a track's colour, by kind and the moment
  const colK = (c, q) => (c.kind === 'f' ? 'g' : c.kind === 'c' ? 'b' : q >= qUnid ? 'r' : 'b');
  // the held brightness of a return painted `age` steps ago
  const lvl = age => (age < 6 ? 1 : age < 18 ? 0.72 : age < NW ? 0.5 : 0.3);
  function stateAt(q) {
    if (q >= qLock) return ['TRACK LOCK', '目標捕捉', 'r', q - qLock, q - qLock > 14 || hold(q - qLock)];
    if (q >= qDes) return ['TARGET', '目標', 'r', q - qDes, q - qDes > 14 || hold(q - qDes)];
    if (q >= qUnid) return ['UNIDENTIFIED', '未確認', 'r', q - qUnid, q - qUnid < 14 && hold(q - qUnid)];
    if (q >= qNew) return ['NEW CONTACT', '新規探知', 'b', q - qNew, q - qNew < 6 && hold(q - qNew)];
    return ['SEARCH', '索敵中', 'a', -1, false];
  }

  /* ---------- layout: the scope filling the height, boxes in its corners (above and below it on a tall screen) */
  function geo(w, h, port) {
    if (!port) {
      const R = Math.min(408, w / 2 - 40);
      return { port, m: 40, cx: w / 2, cy: 462, R };
    }
    const R = 410;
    return { port, m: 50, cx: w / 2, cy: Math.max(600, h * 0.46), R };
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
        { m, cx, cy, R } = g,
        U = (x, y) => [cx + x * R, cy + y * R],
        SP = (b, r) => [cx + r * Math.sin(b), cy - r * Math.cos(b)],
        tq = q / SPS;

      /* --- the scope --- */
      // the sweep: one flat wedge three steps wide, and its line; after the lock, the beam on the target
      if (kS >= 0 && !locked) {
        const b1 = th0 + ((kS % NW) + 1) * DW;
        X.fillStyle = A('a', 0.2);
        X.beginPath();
        X.moveTo(cx, cy);
        X.arc(cx, cy, R, b1 - 3 * DW - Math.PI / 2, b1 - Math.PI / 2);
        X.closePath();
        X.fill();
        pen(A('a'), 4);
        L(cx, cy, ...SP(b1, R));
      }
      // the rings, the spokes, the bearing ring
      pen(A('a'), 2.5);
      X.beginPath();
      for (let i = 1; i <= 5; i++) {
        X.moveTo(cx + (R * i) / 5, cy);
        X.arc(cx, cy, (R * i) / 5, 0, TAU);
      }
      X.stroke();
      pen(A('a', 0.5), 1.5);
      X.beginPath();
      for (let i = 0; i < 12; i++) {
        const b = (i * TAU) / 12;
        X.moveTo(...SP(b, R / 5));
        X.lineTo(...SP(b, R));
      }
      X.stroke();
      pen(A('a'), 2);
      X.beginPath();
      for (let i = 0; i < 72; i++) {
        const b = (i * TAU) / 72,
          l = i % 6 ? 8 : 18;
        X.moveTo(...SP(b, R));
        X.lineTo(...SP(b, R + l));
      }
      X.stroke();
      for (let i = 0; i < 12; i++) {
        const [x, y] = SP((i * TAU) / 12, R + 36);
        T(pad(i * 30, 3), x, y, FC(16, 700), A('a'), 'center', 'middle');
      }
      for (let i = 1; i <= 5; i++)
        T(Math.round((rkm * i) / 5) + ' km', cx + 6, cy - (R * i) / 5 + 16, FC(15, 700), A('a', 0.8));

      // the tracks
      const sz = 11,
        lf = FC(16, 700);
      for (const c of tracks) {
        const ps = paints(c, kS, 3);
        if (!ps.length && !(locked && c.kind === 'f')) continue;
        const kc = colK(c, q),
          dl = locked && c.kind === 'f', // over the data link once the radar is locked: updated on twos
          tt = dl ? tq : stepT(ps[0]),
          age = dl ? 0 : k - ps[0],
          [ux, uy] = pos(c, tt);
        if (Math.hypot(ux, uy) > 0.97) continue;
        // history dots: the earlier paints
        X.fillStyle = A(kc, 0.45);
        for (let i = 1; i < ps.length; i++) {
          const [x, y] = U(...pos(c, stepT(ps[i])));
          X.fillRect(x - 2.5, y - 2.5, 5, 5);
        }
        const [x, y] = U(ux, uy),
          col = age === 0 && !dl ? A('w') : A(kc, lvl(age)),
          hd = heading(c, tt),
          ll = sz * (1.2 + c.kt / 160);
        pen(col, 2.5);
        X.fillStyle = col;
        X.beginPath();
        if (c.kind === 'f') {
          X.arc(x, y + sz * 0.3, sz * 0.8, Math.PI, 0);
          X.closePath();
        } else X.rect(x - sz * 0.6, y - sz * 0.6, sz * 1.2, sz * 1.2);
        X.stroke();
        L(x, y, x + Math.sin(hd) * ll, y - Math.cos(hd) * ll);
        T(c.tn, x + sz * 1.2, y - sz * 0.9, lf, col, 'left', 'middle');
        // the interceptors' lines to the intercept point
        if (c.vec && q >= qVec) {
          pen(A('g', 0.8), 2, [6, 6]);
          L(x, y, ...U(...IP));
          X.setLineDash([]);
        }
      }
      // the target
      const tps = paints(tgt, kS, 3);
      if (tps.length || locked) {
        const kc = colK(tgt, q),
          tP = locked ? pos(tgt, tq) : pos(tgt, stepT(tps[0])),
          age = locked ? 0 : k - tps[0],
          [x, y] = U(...tP),
          rD = 22;
        if (locked) {
          // the beam: the sweep stopped on it
          pen(A('r'), 3);
          L(cx, cy, ...SP(brg(...tP), R));
        }
        X.fillStyle = A(kc, 0.45);
        for (let i = 1; i < tps.length; i++) {
          const [hx, hy] = U(...pos(tgt, stepT(tps[i])));
          X.fillRect(hx - 4, hy - 4, 8, 8);
        }
        // the return: a solid square turned on its corner, white on its paint
        X.save();
        X.translate(x, y);
        X.rotate(Math.PI / 4);
        FR(-11, -11, 22, 22, !locked && age === 0 ? A('w') : A(kc, locked ? 1 : lvl(age)));
        X.restore();
        if (q >= qDes) {
          // designated: the box round it, in on twos, and the callout toward the scope's open side
          if (!(q - qDes < 3 && (q - qDes) % 2 === 1)) {
            SR(x - rD * 1.5, y - rD * 1.5, rD * 3, rD * 3, A('r'), 3);
            const side = tP[0] > 0 ? -1 : 1,
              up = tP[1] > 0 ? -1 : 1,
              bx = x + side * R * 0.3,
              by = y + up * R * 0.22;
            pen(A('r'), 2);
            L(x + side * rD * 1.5, y + up * rD * 1.5, bx, by);
            mbox(
              [
                ['目標', 1.5],
                ['TARGET  TN ' + tgt.tn, 0.7],
              ],
              bx,
              up < 0 ? by - 92 : by,
              26,
              'r',
              side < 0 ? 'right' : 'left',
              locked
            );
          }
        } else if (q >= qUnid && tps.length) T('NO RESP', x + rD, y + rD, FB(17, 900), A('r'), 'left', 'top', 0.85);
        else if (tps.length) T('?', x + rD * 0.9, y - rD * 0.5, FB(30, 900), A(kc, lvl(age)), 'left', 'middle');
        // the lock gate: square brackets snapping in over three drawings on twos
        if (locked) {
          const st = Math.min(2, q - qLock),
            gr = rD * [3.4, 2.6, 2.1][st],
            gl = gr * 0.45;
          pen(A('w'), 3);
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
          if (st === 2) lbox('LOCK', x - gr, y + gr + 6, 18, 'w', hold(q - qLock) || q - qLock > 14, 'left');
        }
        // the intercept point and the target's projected track to it
        if (q >= qInt) {
          const [ix, iy] = U(...IP);
          pen(A('r', 0.85), 2, [8, 7]);
          L(x, y, ix, iy);
          X.setLineDash([]);
          pen(A('w'), 2.5);
          L(ix - 9, iy - 9, ix + 9, iy + 9);
          L(ix - 9, iy + 9, ix + 9, iy - 9);
          SR(ix - 15, iy - 15, 30, 30, A('w'), 2);
          T('IP', ix + 20, iy, FB(17, 900), A('w'), 'left', 'middle');
        }
      }

      /* --- the corners --- */
      const [se, sj, sk, , solid] = stateAt(q),
        tP = pos(tgt, tq),
        rem = Math.max(0, tti0 - Math.floor((q - qInt) / SPS)),
        ttiOn = q >= qInt + 8,
        data = [
          ['TGT', 'TN ' + tgt.tn],
          ['BRG', ((brg(...tP) * 180) / Math.PI).toFixed(1) + '°'],
          ['RNG', (Math.hypot(...tP) * rkm).toFixed(1) + ' km'],
          ['ALT', tgt.alt.toLocaleString('en-US') + ' m'],
          ['SPD', tgt.kt + ' kt'],
          [
            'ASGN',
            tracks
              .filter(c => c.vec)
              .map(c => c.tn)
              .join(' '),
          ],
        ],
        nData = q >= qInt ? Math.min(data.length, q - qInt + 1) : 0,
        nC = order.filter(c => c.k1 <= kS && kS >= 0).length;
      // the time to intercept, in a box as the reference's TIME REMAINING
      const timeBox = (x, y, al) => {
        const bw = 330,
          bh = 120,
          bx = al === 'right' ? x - bw : x;
        SR(bx + 1.5, y + 1.5, bw - 3, bh - 3, A(ttiOn ? 'r' : 'a'), 3);
        T('TIME TO INTERCEPT', bx + 16, y + 28, FB(20, 900), A(ttiOn ? 'r' : 'a'), 'left', 'middle', 0.86);
        seven(
          ttiOn ? pad(Math.floor(rem / 60)) + ':' + pad(rem % 60) : '--:--',
          bx + bw - 18,
          y + 48,
          58,
          A(ttiOn ? 'r' : 'a', ttiOn ? 1 : 0.5),
          A('a', 0.08),
          'right'
        );
      };
      // the state: Japanese over English, solid as it comes in
      const stateBox = (x, y, al) => {
        const col = A(sk);
        mbox(
          [
            [sj, 1.35],
            [se, 0.62],
          ],
          x,
          y,
          34,
          sk,
          al,
          solid
        );
        if (se === 'SEARCH') {
          // searching: a scan mark stepping along under the word
          const p = (q % 24) / 24;
          FR(al === 'right' ? x - 190 + 190 * p : x + 190 * p, y + 128, 16, 4, col);
        }
      };
      const dataBlock = (x, y, al) => {
        for (let i = 0; i < nData; i++) {
          const yy = y + i * 30;
          T(data[i][0], al === 'right' ? x - 190 : x, yy, FC(20, 700), A('a'), 'left', 'middle');
          T(data[i][1], al === 'right' ? x : x + 190, yy, FC(22, 700), A('w'), 'right', 'middle');
        }
      };
      if (!port) {
        cap('SEARCH RADAR', `索敵レーダー   SITE ${site} / ${rkm} km`, m, 36, 28);
        lbox('CONTACTS ' + pad(nC), m, 160, 22, 'a', false, 'left', null);
        timeBox(w - m, 36, 'right');
        dataBlock(w - m, 190, 'right');
        stateBox(m, h - 170, 'left');
      } else {
        cap('SEARCH RADAR', `索敵レーダー   SITE ${site} / ${rkm} km`, m, 50, 30);
        timeBox(w - m, 50, 'right');
        const y0 = cy + R + 90;
        stateBox(m, y0, 'left');
        lbox('CONTACTS ' + pad(nC), m, y0 + 170, 22, 'a', false, 'left', null);
        dataBlock(w - m, y0 + 14, 'right');
      }
      X.restore();
    },
  });
});
