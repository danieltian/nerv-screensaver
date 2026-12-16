import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  D2R = Math.PI / 180;
// a run's trapezoid profile (accelerate, cruise, brake), 0–1 in and out
const prof = u => {
  const a = 0.3,
    v = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) return (0.5 * v * u * u) / a;
  if (u < 1 - a) return 0.5 * v * a + v * (u - a);
  return 1 - (0.5 * v * (1 - u) ** 2) / a;
};
const NB = 12, // bolts
  NR = 3; // keys, one lock dial each (the original's lock rings)
const SM = {
  stby: ['AWAITING KEYHOLDERS', '鍵待機', 'a'],
  run: ['UNLOCK SEQUENCE', '照合中', 'a'],
  vent: ['SEAL RELEASE // VENTING', '気密解除', 'a'],
  fin: ['UNLOCK COMPLETE', '解錠完了', 'g'],
  denied: ['RELOCK // BOLTS HOME', '再施錠', 'r'],
};
const KJ = ['第一鍵', '第二鍵', '第三鍵'];
// measured once per string, font and font state, not on every frame
const MEMO = new Map(),
  mwK = (s, f) => {
    const k = s + '|' + f + '|' + fontKey();
    let v = MEMO.get(k);
    if (v === undefined) MEMO.set(k, (v = MW(s, f)));
    return v;
  },
  // the cap height at which a giant word (big(), 0.62 wide) fits maxW
  fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (mwK(s, FB(100, 900)) * 0.62)) * 72),
  fitJ = (s, maxW, maxH) => Math.min(maxH, (maxW / mwK(s, FM(100, 900))) * 100);
/* Vault locks, NERV version: the door seen from the front, filling the frame, drawn as the ringed dials of the
   TYPE-B DEFENSE SCREEN (15515 / 15995: concentric ring bands with dense ticks, boxed readouts in the corners) with
   the bolts as the BORDER-LINE board's slanted-tipped bars (29739: fat red bars with a yellow cut tip, each labelled
   at the edge). Flat and straight on:
   - the door's face a field of thin concentric rings running off the frame, a seam down the middle, the door's
     edges two thin lines near the frame's edges;
   - the twelve bolts fat red bars coming in from the left and right edges across the door's edge into the door,
     each in its stroke's outline and labelled B01 … B12; a drawn bolt is pulled back out to the edge in held steps
     on twos, a short orange stub;
   - across the middle the three lock dials: a tick band and an index mark at the top, fixed; a fat ring band with
     a notch, turning in 7.5° detents; the offset in its centre; each keyholder's six-digit code boxed above its dial,
     the digits rolling on twos and locking left to right. A key accepted fills its box green, its dial turns its
     notch up to the index and goes green, and its four bolts (one pair of rows) draw; the count of drawn bolts giant
     at the bottom, the status beside it, the seal's pressure at the top right;
   - with all twelve drawn the seal vents, the kPa running down to 000 in held steps on twos (the gaskets along the
     top and bottom edges stay as they are: the door does not move); then a green 解錠 / UNLOCKED slab cuts in over
     the dials, swapping green and black 2.5 times a second and then held, the denied ending's mirror;
   - in about 40 % (?v=denied|open) the third key is rejected: its box goes red, two digits wrong; an ACCESS DENIED /
     認証拒否 slab cuts in over the dials, swapping red and black 2.5 times a second and then held; the two aligned
     dials spin back off the index and the drawn bolts drive home red in reverse order.
   On a tall screen the dials are stacked down the middle, on a squarer upright one two stand over the third.
   Same random draws, timeline and sounds as the original (vault.js). */
EVN('vault', { tv: 1.2, eoe: 1.3, rb: 1.0 }, 'tension', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    denied = pin === 'denied' || (pin !== 'open' && chance(0.4)),
    lvl = ri(9, 16),
    door = ri(1, 6),
    clk0 = ri(1, 20) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    codes = [0, 1, 2].map(() => Array.from({ length: 6 }, () => ri(0, 9))),
    ids = [0, 1, 2].map(() => `${ri(16, 255).toString(16).toUpperCase().padStart(2, '0')}-${pad(ri(1, 99))}`),
    a0 = [0, 1, 2].map(k => ri(6, 20) * 7.5 * (k % 2 ? -1 : 1)), // the dials' offsets, degrees
    aBack = [0, 1].map(k => ri(6, 18) * 7.5 * (k % 2 ? 1 : -1)), // denied: where the aligned dials spin back to
    P0 = ri(290, 340), // seal pressure, kPa
    bad = [ri(0, 2), ri(3, 5)]; // denied: the third key's mismatched digits
  void clk0;
  // ---- the schedule ----
  const KD = snap(rr(2.0, 2.2)),
    tK = [0.6, 0.6 + KD, 0.6 + 2 * KD].map(snap), // a key goes into its reader
    tA = tK.map(t => t + 18 * AF), // ... and is accepted (or not)
    TT = snap(0.75),
    tR0 = tA.map(t => t + 3 * AF), // its dial turns
    tR1 = tR0.map(t => t + TT),
    BT = 4 * AF, // a bolt's stroke
    tBw = new Array(NB).fill(1e9), // a bolt starts to withdraw
    tBh = new Array(NB).fill(1e9); // denied: a bolt starts back home
  for (let k = 0; k < NR; k++) {
    if (denied && k === 2) continue;
    for (let j = 0; j < 4; j++) tBw[k + 3 * j] = tR1[k] + (2 + 5 * j) * AF;
  }
  const tD = denied ? tA[2] : 1e9,
    tRB0 = tD + 12 * AF, // denied: the aligned dials spin back
    TB = snap(0.6);
  let tEnd;
  if (denied) {
    const drawn = tBw
      .map((t, i) => [t, i])
      .filter(q => q[0] < 1e9)
      .sort((p, q) => q[0] - p[0]);
    drawn.forEach(([, i], j) => (tBh[i] = tD + (14 + 4 * j) * AF));
    tEnd = Math.max(...drawn.map(([, i]) => tBh[i])) + BT;
  }
  const tBolts = denied ? 1e9 : Math.max(...tBw) + BT,
    tV0 = tBolts + 6 * AF,
    TV = snap(0.9),
    tV1 = tV0 + TV,
    tS0 = tV1 + 4 * AF,
    TS0 = snap(1.0),
    DUR = denied ? Math.max(9.5, tEnd + 2.4) : tS0 + TS0 + 1.6;

  // ---- states at time t (on twos) ----
  const u = (t, a, d) => clamp((t - a) / d, 0, 1);
  function dialA(k, t) {
    let a = a0[k];
    if (t >= tR0[k] && !(denied && k === 2)) a = a0[k] * (1 - prof(u(t, tR0[k], TT)));
    if (denied && k < 2 && t >= tRB0) a = aBack[k] * prof(u(t, tRB0, TB));
    return Math.round(a / 7.5) * 7.5;
  }
  function dialSt(k, t) {
    if (denied && k === 2 && t >= tD) return 'BLOCKED';
    if (denied && k < 2 && t >= tRB0) return t < tRB0 + TB ? 'RESET' : 'OFFSET';
    if (t < tR0[k] || (denied && k === 2)) return 'OFFSET';
    return t < tR1[k] ? 'TURNING' : 'ALIGNED';
  }
  function boltW(i, t) {
    let w = t >= tBw[i] ? u(t, tBw[i], BT) : 0;
    if (t >= tBh[i]) w = 1 - u(t, tBh[i], BT);
    return Math.round(w * 2) / 2;
  }
  function keySt(k, t) {
    if (t < tK[k]) return 'WAIT';
    if (t < tA[k]) return 'READ';
    if (denied && k < 2 && t >= tRB0) return 'RESET';
    return denied && k === 2 ? 'REJECT' : 'ACCEPT';
  }
  // the digits a reader shows: dashes, rolling, then the code locking left to right
  function keyDigits(k, t) {
    if (t < tK[k]) return { s: '------', red: [] };
    const af = Math.floor(t * 12);
    let s = '';
    const red = [];
    for (let d = 0; d < 6; d++) {
      const lock = t >= tK[k] + (6 + 2 * d) * AF;
      let v = lock ? codes[k][d] : Math.floor(hash(af * 0.71 + k * 13.3 + d * 3.1) * 10);
      if (lock && denied && k === 2 && bad.includes(d)) {
        v = (codes[k][d] + 3 + d) % 10;
        red.push(d);
      }
      s += v;
    }
    return { s, red };
  }
  const press = t => (denied || t < tV0 ? P0 : Math.round(P0 * (1 - prof(u(t, tV0, TV)))));
  function stMode(t) {
    const [mode, t0] =
      t >= tD
        ? ['denied', tD]
        : t >= tV1
          ? ['fin', tV1]
          : t >= tV0
            ? ['vent', tV0]
            : t >= tK[0]
              ? ['run', tK[0]]
              : ['stby', 0];
    const fixed = mode === 'fin' || mode === 'denied',
      inv = fixed ? t - t0 > 1.4 || flip(t - t0, 5) : t0 > 0 && (t - t0 < 0.8 ? flip(t - t0, 5) : mode === 'run');
    return { mode, inv };
  }
  // where bolt i sits: its side (-1 the left, 1 the right) and row (0–5, top down). Each key's four bolts are a
  // row's pair on both sides, top and bottom: key 1 the outer rows, key 3 the middle ones
  function boltAt(i) {
    const k = i % 3,
      j = Math.floor(i / 3);
    return { s: j % 2 ? -1 : 1, row: j < 2 ? k : 5 - k };
  }

  /* ---------- layout ----------
     Wide: the dials in a row across the middle, between the bolts. Tall: stacked down the middle. Both keep the
     title at the top left, the seal at the top right, the count and the status along the foot. */
  // each returns the bolts' reach (BL) and rows, the dials' radius and centres, the code boxes' size, the ring
  // field's centre (ctr), the denied slab's centre and height (dsl), and the foot's line and ends
  function row(w, h, port) {
    const HB = port ? 40 : 34,
      BL = clamp(w * 0.16, 130, 300),
      xL = BL + 34,
      xR = w - BL - 34,
      R = Math.min((xR - xL) / 6.6, (h - 130 - HB - 30 - 24 - 34 - 30 - 150) / 2.66, 190),
      cbh = Math.max(56, R * 0.42),
      stack = 24 + cbh + 34 + 2.24 * R + 30 + 150,
      top = 130 + Math.max(0, (h - HB - 16 - 130 - stack) / 2),
      cy = top + 24 + cbh + 34 + 1.12 * R,
      dx = (xR - xL) / 3;
    return {
      HB,
      BL,
      xL,
      xR,
      R,
      cbh,
      cbw: Math.min(R * 2.3, dx - 24),
      dials: [0, 1, 2].map(k => [w / 2 + (k - 1) * dx, cy]),
      ctr: [w / 2, cy],
      dsl: [cy, Math.min(R * 1.4, 340)],
      rows: [0, 1, 2, 3, 4, 5].map(r => 160 + (r * (h - 320)) / 5),
      bt: Math.min(60, ((h - 320) / 5) * 0.52),
      foot: cy + 1.12 * R + 30 + 150 - 14,
      fx: [xL, xR],
      cz: port ? 96 : 100,
    };
  }
  // a tall screen: the dials stacked down the middle
  function column(w, h) {
    const HB = 44,
      BL = 190,
      xL = BL + 30,
      xR = w - BL - 30,
      foot = h - 60,
      top = 150,
      unit = (foot - 150 - top) / 3,
      R = Math.min((xR - xL) / 2.3, (unit - 24 - 34 - 34) / 2.66),
      cbh = Math.max(56, R * 0.42),
      used = 24 + cbh + 34 + 2.24 * R,
      gap = (unit - used) / 2,
      dials = [0, 1, 2].map(k => [w / 2, top + unit * k + gap + 24 + cbh + 34 + 1.12 * R]);
    return {
      HB,
      BL,
      xL,
      xR,
      R,
      cbh,
      cbw: Math.min(R * 2.3, xR - xL),
      dials,
      ctr: dials[1],
      dsl: [dials[1][1], R * 2.2],
      rows: [0, 1, 2, 3, 4, 5].map(r => 260 + (r * (h - 580)) / 5),
      bt: 70,
      foot,
      fx: [40, w - 40],
      cz: 120,
    };
  }
  // a squarer upright screen: two dials over one
  function tri(w, h) {
    const HB = 40,
      BL = clamp(w * 0.16, 130, 300),
      xL = BL + 34,
      xR = w - BL - 34,
      avail = h - 130 - HB - 16,
      R = Math.min((xR - xL) / 4.7, (avail - 286) / 5.32, 190),
      cbh = Math.max(56, R * 0.42),
      stack = 2 * (24 + cbh + 34 + 2.24 * R) + 20 + 150,
      top = 130 + Math.max(0, (avail - stack) / 2),
      y1 = top + 24 + cbh + 34 + 1.12 * R,
      y2 = y1 + 1.12 * R + 20 + 24 + cbh + 34 + 1.12 * R,
      dx = (xR - xL) / 2;
    return {
      HB,
      BL,
      xL,
      xR,
      R,
      cbh,
      cbw: Math.min(R * 2.3, dx - 24),
      dials: [
        [w / 2 - dx / 2, y1],
        [w / 2 + dx / 2, y1],
        [w / 2, y2],
      ],
      ctr: [w / 2, (y1 + y2) / 2],
      dsl: [y1, R * 1.4],
      rows: [0, 1, 2, 3, 4, 5].map(r => 160 + (r * (h - 320)) / 5),
      bt: Math.min(64, ((h - 320) / 5) * 0.52),
      foot: y2 + 1.12 * R + 30 + 150 - 14,
      fx: [xL, xR],
      cz: 100,
    };
  }
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    let g = row(w, h, port);
    if (port) for (const c of [column(w, h), tri(w, h)]) if (c.R > g.R * 1.05) g = c;
    g.BS = Math.max(g.BL * 0.3, 88); // a drawn bolt's stub
    g.de = g.BS + 14; // the door's edge, in from the frame's edge
    Object.assign(g, { w, h, port, m: port ? 40 : 44 });
    return (G = g);
  }

  /* ------- the fixed board: the bolts' strokes, the door's edges, the title, the captions, the gaskets ------- */
  const board = {};
  function paintFixed(g) {
    const { w, h, HB, BL, bt, de } = g;
    // the door's edges
    pen(A('a', 0.8), 2);
    X.beginPath();
    for (const x of [de, w - de]) {
      X.moveTo(x, HB + 10);
      X.lineTo(x, h - HB - 10);
    }
    X.stroke();
    // each bolt's stroke, outlined, its number at the edge
    for (let i = 0; i < NB; i++) {
      const { s, row: r } = boltAt(i),
        y = g.rows[r],
        x0 = s < 0 ? 0 : w - BL - 10;
      SR(x0 - 2, y - bt / 2 - 5, BL + 12, bt + 10, A('a', 0.45), 1.5);
    }
    // the title, the captions
    const tt = `VAULT B${lvl}`,
      sub = `保管庫   DOOR ${pad(door)} // ${NB} BOLTS // 3 KEYS`,
      ts = g.port ? 30 : 26;
    FR(g.m - 10, 30, Math.max(mwK(tt, FC(ts, 700)) + ts * 0.9, mwK(sub, FC(ts * 0.72, 700))) + 20, ts * 2.8, '#000');
    cap(tt, sub, g.m, 40, ts, 'a');
    T('SEAL  気密', w - g.m, 52, FC(20, 700), A('a'), 'right', 'middle');
    T('BOLTS DRAWN  閂', g.fx[0], g.foot - g.cz - 22, FC(20, 700), A('a'), 'left', 'middle');
    // the gaskets along the top and bottom edges: two rules and a row of seal dashes
    X.fillStyle = A('a');
    for (const y of [0, h - HB]) {
      X.fillRect(0, y + 4, w, 3);
      X.fillRect(0, y + HB - 7, w, 3);
      for (let j = 0, cw = w / 32; j < 32; j++) X.fillRect(j * cw + cw * 0.2, y + HB / 2 - 5, cw * 0.6, 10);
    }
  }
  // the door's face: the ring field, each dial's fixed tick band and index, the code boxes' captions, the seam
  function paintFace(g) {
    const { w, h, R, HB } = g,
      [mx, my] = g.ctr;
    X.save();
    X.beginPath();
    X.rect(0, HB, w, h - 2 * HB);
    X.clip();
    // the ring field round the middle dial, running off the frame
    const far = Math.hypot(Math.max(mx, w - mx), Math.max(my, h - my));
    pen(A('a', 0.2), 1.5);
    X.beginPath();
    let n = 0;
    for (let r = R * 1.3; r < far; r += R * 0.16, n++)
      if (n % 4) {
        X.moveTo(mx + r, my);
        X.arc(mx, my, r, 0, TAU);
      }
    X.stroke();
    pen(A('a', 0.38), 2.5);
    X.beginPath();
    n = 0;
    for (let r = R * 1.3; r < far; r += R * 0.16, n++)
      if (!(n % 4)) {
        X.moveTo(mx + r, my);
        X.arc(mx, my, r, 0, TAU);
      }
    X.stroke();
    // the seam
    pen(A('a', 0.85), 2);
    X.beginPath();
    X.moveTo(w / 2 - 4, HB);
    X.lineTo(w / 2 - 4, h - HB);
    X.moveTo(w / 2 + 4, HB);
    X.lineTo(w / 2 + 4, h - HB);
    X.stroke();
    X.restore();
    g.dials.forEach(([cx, cy], k) => {
      // a black disc under the dial, then the fixed tick band (a tick every 7.5°, longer every 30°) and two rings
      X.fillStyle = '#000';
      X.beginPath();
      X.arc(cx, cy, R * 1.2, 0, TAU);
      X.fill();
      pen(A('a'), 2);
      X.beginPath();
      X.arc(cx, cy, R * 1.0, 0, TAU);
      X.moveTo(cx + R * 0.9, cy);
      X.arc(cx, cy, R * 0.9, 0, TAU);
      X.moveTo(cx + R * 0.5, cy);
      X.arc(cx, cy, R * 0.5, 0, TAU);
      X.moveTo(cx + R * 0.46, cy);
      X.arc(cx, cy, R * 0.46, 0, TAU);
      for (let j = 0; j < 48; j++) {
        const a = j * 7.5 * D2R,
          r1 = j % 4 ? R * 0.96 : R * 0.92,
          c = Math.sin(a),
          sn = -Math.cos(a);
        X.moveTo(cx + c * r1, cy + sn * r1);
        X.lineTo(cx + c * R, cy + sn * R);
      }
      X.stroke();
      // the index: a fat mark at the top
      X.fillStyle = A('a');
      X.beginPath();
      X.moveTo(cx, cy - R * 1.03);
      X.lineTo(cx - R * 0.09, cy - R * 1.17);
      X.lineTo(cx + R * 0.09, cy - R * 1.17);
      X.closePath();
      X.fill();
      // the code box's captions
      const bx = cx - g.cbw / 2,
        by = cy - 1.12 * R - 34 - g.cbh;
      FR(bx - 4, by - 30, g.cbw + 8, 28, '#000');
      // the key, its kanji and its holder, as many as the box's width has room for
      const kf = FB(19, 900),
        kw = mwK(`KEY ${k + 1}`, kf),
        jw = mwK(KJ[k], FM(18, 900)),
        hs = `HOLDER ${ids[k]}`,
        hw = mwK(hs, FC(17, 700)),
        fitAll = kw + jw + hw + 36 <= g.cbw;
      T(`KEY ${k + 1}`, bx, by - 14, kf, A('a'), 'left', 'middle');
      if (fitAll || kw + jw + 24 + mwK(ids[k], FC(17, 700)) <= g.cbw)
        T(KJ[k], bx + kw + 10, by - 14, FM(18, 900), A('a'), 'left', 'middle');
      T(fitAll ? hs : ids[k], bx + g.cbw, by - 14, FC(17, 700), A('a'), 'right', 'middle');
    });
  }

  // ---- the live parts of the door's face: each dial's ring band and centre, each code box ----
  function dial(g, k, t, lt) {
    const [cx, cy] = g.dials[k],
      R = g.R,
      a = dialA(k, t),
      st = dialSt(k, t),
      kk = st === 'ALIGNED' ? 'g' : st === 'BLOCKED' ? 'r' : 'a',
      c = A(kk),
      r0 = R * 0.73,
      bw = R * 0.24,
      gap = 9 * D2R,
      base = (a - 90) * D2R;
    // the ring band, its notch a gap at the offset
    pen(c, bw);
    X.lineCap = 'butt';
    X.beginPath();
    X.arc(cx, cy, r0, base + gap, base + TAU - gap);
    X.stroke();
    // its ticks, turning with it
    pen('#000', 3);
    X.beginPath();
    for (let j = 1; j < 24; j++) {
      const q = base + (j * TAU) / 24,
        ci = Math.cos(q),
        si = Math.sin(q),
        ri = j % 3 ? r0 + bw * 0.18 : r0 - bw * 0.3;
      X.moveTo(cx + ci * ri, cy + si * ri);
      X.lineTo(cx + ci * (r0 + bw * 0.5), cy + si * (r0 + bw * 0.5));
    }
    X.stroke();
    // the notch's key: a bar across the gap, white while the dial turns
    {
      const ci = Math.cos(base),
        si = Math.sin(base);
      pen(st === 'TURNING' || st === 'RESET' ? A('w') : c, 5);
      X.beginPath();
      X.moveTo(cx + ci * (r0 - bw * 0.75), cy + si * (r0 - bw * 0.75));
      X.lineTo(cx + ci * (r0 + bw * 0.75), cy + si * (r0 + bw * 0.75));
      X.stroke();
    }
    // the centre: the offset, the state
    const off = `${a < 0 ? '−' : a > 0 ? '+' : ''}${Math.abs(a).toFixed(1)}°`,
      fz = R * 0.2;
    TI(off, cx, cy + fz * 0.3, FB(fz / 0.72, 900), c, 'center', 'alphabetic', 0.72);
    const blinkOff = (st === 'BLOCKED' && !flip(lt - tD, 5) && lt - tD < 1.6) || (st === 'TURNING' && !flip(lt, 6));
    if (!blinkOff) TI(st, cx, cy + fz * 1.15, FB(Math.max(14, R * 0.085), 900), c, 'center', 'middle');
  }
  function codeBox(g, k, t, lt) {
    const [cx, cy] = g.dials[k],
      { cbw, cbh, R } = g,
      x = cx - cbw / 2,
      y = cy - 1.12 * R - 34 - cbh,
      st = keySt(k, t),
      { s, red } = keyDigits(k, t),
      sw = st === 'REJECT' && !(lt - tD > 1.6 || flip(lt - tD, 5)), // the rejection's black cel
      bg = st === 'ACCEPT' ? A('g') : st === 'REJECT' ? (sw ? '#000' : A('r')) : '#000',
      ink = st === 'ACCEPT' ? '#000' : st === 'REJECT' ? (sw ? A('r') : '#000') : A('a', st === 'WAIT' ? 0.5 : 1);
    FR(x, y, cbw, cbh, bg);
    SR(x + 2, y + 2, cbw - 4, cbh - 4, st === 'REJECT' ? A('r') : st === 'ACCEPT' ? A('g') : A('a'), 3.5);
    const dw = (cbw - 24) / 6,
      dz = cbh * 0.58,
      f = FB(dz / 0.72, 900);
    for (let d = 0; d < 6; d++) {
      const dx = x + 12 + dw * (d + 0.5),
        isBad = red.includes(d);
      if (isBad) FR(dx - dw * 0.42, y + cbh * 0.12, dw * 0.84, cbh * 0.76, sw ? A('r') : '#000');
      if (s[d] === '-') FR(dx - dw * 0.2, y + cbh / 2 - 3, dw * 0.4, 6, ink);
      else TI(s[d], dx, y + cbh / 2 + dz / 2, f, isBad ? (sw ? '#000' : A('r')) : ink, 'center', 'alphabetic', 0.8);
    }
    if (st === 'READ' && flip(lt, 3)) FR(x + cbw - 16, y + 10, 6, cbh - 20, A('a'));
  }
  function face(g, t, lt) {
    for (let k = 0; k < NR; k++) {
      dial(g, k, t, lt);
      codeBox(g, k, t, lt);
    }
  }

  // a bolt: a fat red bar in from its edge with a cut orange tip (29739), its number on it; drawn, an orange stub
  function bolt(g, i, t) {
    const { s, row: r } = boltAt(i),
      y = g.rows[r],
      bt = g.bt,
      wv = boltW(i, t),
      L = g.BS + (g.BL - g.BS) * (1 - wv),
      home = wv < 1,
      k = bt * 0.5,
      tip = Math.min(bt * 0.7, L * 0.3),
      num = (s < 0 ? 0 : 6) + r + 1,
      X0 = s < 0 ? 0 : g.w;
    X.save();
    X.translate(X0, y);
    X.scale(-s, 1); // the bar runs in from x = 0 toward +x (mirrored on the right)
    FR(-12, -bt / 2 - 3, L + 15, bt + 6, '#000');
    // home, the bar stops short of its tip; drawn, the stub is cut at the tip's slant
    const e = home ? L - tip - 6 : L;
    X.fillStyle = A(home ? 'r' : 'a');
    X.beginPath();
    X.moveTo(-10, -bt / 2);
    X.lineTo(e, -bt / 2);
    X.lineTo(e - k, bt / 2);
    X.lineTo(-10, bt / 2);
    X.closePath();
    X.fill();
    if (home) {
      X.fillStyle = A('a');
      X.beginPath();
      X.moveTo(L - tip, -bt / 2);
      X.lineTo(L, -bt / 2);
      X.lineTo(L - k, bt / 2);
      X.lineTo(L - tip - k, bt / 2);
      X.closePath();
      X.fill();
    }
    X.restore();
    TI(
      `B${pad(num)}`,
      s < 0 ? 14 : g.w - 14,
      y + 1,
      FB(Math.min(20, bt * 0.36), 900),
      '#000',
      s < 0 ? 'left' : 'right',
      'middle'
    );
  }

  // the ending's slab over the dials (the row, the middle one, the upper two), cutting in at t0: swapping its
  // colour and black 2.5 times a second, then held. Denied, red 認証拒否 / ACCESS DENIED; open, green 解錠 / UNLOCKED
  function slab(g, lt, t0, k, jp, en) {
    const { xL, xR } = g,
      [cy, bh] = g.dsl,
      bw = xR - xL,
      on = lt - t0 > 1.6 || flip(lt - t0, 5),
      F = on ? A(k) : '#000',
      ink = on ? '#000' : A(k);
    FR(xL - 10, cy - bh / 2 - 10, bw + 20, bh + 20, '#000');
    FR(xL, cy - bh / 2, bw, bh, F);
    if (!on) SR(xL + 3, cy - bh / 2 + 3, bw - 6, bh - 6, A(k), 6);
    const jz = fitJ(jp, bw - 80, bh * 0.38);
    TI(jp, (xL + xR) / 2, cy - bh * 0.14, FM(jz, 900), ink, 'center', 'middle');
    big(en, (xL + xR) / 2, cy + bh * 0.36, fitH(en, bw - 80, bh * 0.26), ink, 'center');
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (let k = 0; k < NR; k++) {
        once('k' + k, lt >= tK[k], () => sfx('tape'));
        for (let d = 0; d < 6; d++) once(`d${k}${d}`, lt >= tK[k] + (6 + 2 * d) * AF, () => chatS('tick'));
        if (denied && k === 2) once('rej', lt >= tA[k], () => (sfx('ng'), sfx('alarm')));
        else {
          once('a' + k, lt >= tA[k], () => sfx('relay'));
          once('r' + k, lt >= tR0[k], () => sfx('ratchet'));
          once('ra' + k, lt >= tR1[k], () => chatS('lock'));
        }
      }
      for (let i = 0; i < NB; i++) {
        once('bw' + i, lt >= tBw[i], () => chatS('servo'));
        once('bh' + i, lt >= tBh[i], () => chatS('lock'));
      }
      if (denied) {
        once('rb', lt >= tRB0, () => sfx('stepper'));
        once('end', lt >= tEnd, () => sfx('stamp'));
      } else {
        once('v', lt >= tV0, () => sfx('hydraulic'));
        once('fin', lt >= tV1, () => sfx('ok'));
        once('sw', lt >= tS0, () => sfx('launch'));
      }

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        tq = quant(lt, 12),
        { mode, inv } = stMode(lt),
        [sme, smj, smk] = SM[mode],
        drawn = Array.from({ length: NB }, (_, i) => boltW(i, tq) === 1).filter(Boolean).length,
        key = `${w}x${h}|${E.id}|${fontKey()}`;

      // ---- the door's face (its fixed parts and the fixed board one picture), the ending's slab ----
      putBoard(
        boardLayer(board, w, h, key, () => {
          paintFace(g);
          paintFixed(g);
        })
      );
      face(g, tq, lt);
      if (denied && lt >= tD) slab(g, lt, tD, 'r', '認証拒否', 'ACCESS DENIED');
      if (!denied && lt >= tV1) slab(g, lt, tV1, 'g', '解錠', 'UNLOCKED');

      // ---- the bolts ----
      for (let i = 0; i < NB; i++) bolt(g, i, tq);

      // ---- the seal's pressure, the bolts drawn (giant), the status ----
      const p = press(tq),
        sk = p === 0 ? 'g' : 'a',
        pz = g.port ? 50 : 44;
      FR(w - g.m - 230, 66, 240, pz + 16, '#000');
      TI('kPa', w - g.m, 72 + pz, FB(pz * 0.42, 900), A(sk), 'right', 'alphabetic', 0.8);
      TI(pad(p, 3), w - g.m - pz * 0.95, 72 + pz, FB(pz / 0.72, 900), A(sk), 'right', 'alphabetic', 0.72);
      const bk = drawn === NB ? 'g' : denied && lt >= tD ? 'r' : 'a',
        cz = g.cz,
        cs = `${pad(drawn)}/${NB}`,
        cf = FB(cz / 0.72, 900);
      FR(g.fx[0] - 10, g.foot - cz - 10, mwK(cs, cf) * 0.72 + 20, cz + 20, '#000');
      TI(cs, g.fx[0], g.foot, cf, A(bk), 'left', 'alphabetic', 0.72);
      const sz = g.port ? 38 : 34;
      lbox(smj, g.fx[1], g.foot - cz * 0.55 - sz * 1.45, sz, smk, inv, 'right', '#000');
      TI(sme, g.fx[1], g.foot - 4, FB(Math.max(16, sz * 0.55), 900), A(smk), 'right', 'alphabetic', 0.9);
      X.restore();
    },
  });
});
