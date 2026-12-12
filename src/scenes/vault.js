import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, FT, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered } from '../core/draw.js';
import { sfx, chatS } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  D2R = Math.PI / 180;

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the wall fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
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
// seven-segment-style digits with '-' (flat bars, no glyphs); a space leaves a dark cell
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function num7(str, x, y, h, on, off, al = 'left') {
  const dw = h * 0.52,
    sp = h * 0.14;
  let tw = -sp;
  for (const _ of str) tw += dw + sp;
  let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
  const t = dw * 0.19,
    hh = h / 2;
  for (const ch of str) {
    const m = ch === '-' ? 64 : ch === ' ' ? 0 : SEG[+ch] || 0,
      sx = px + h * 0.06,
      bars = [
        [1, sx + t * 0.6 + h * 0.05, y, dw - t * 1.2, t],
        [2, sx + dw - t + h * 0.05, y + t * 0.5, t, hh - t * 0.8],
        [4, sx + dw - t, y + hh + t * 0.3, t, hh - t * 0.8],
        [8, sx + t * 0.6, y + h - t, dw - t * 1.2, t],
        [16, sx, y + hh + t * 0.3, t, hh - t * 0.8],
        [32, sx + h * 0.05, y + t * 0.5, t, hh - t * 0.8],
        [64, sx + t * 0.6 + h * 0.025, y + hh - t / 2, dw - t * 1.2, t],
      ];
    for (const [b, bx, by, bw, bh] of bars) if (m & b || off) FR(bx, by, bw, bh, m & b ? on : off);
    px += dw + sp;
  }
  return tw;
}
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
  NR = 3, // lock rings, one per key
  RR = [
    [0.47, 0.57],
    [0.34, 0.44],
    [0.21, 0.31],
  ]; // the rings' inner and outer radii, outer ring first, as fractions of the door's radius

/* Vault locks (保管庫大扉). Not in the reference videos: an original screen in the monitors' vocabulary, laid out as a
   wall of six equal monitors (three by two; two by three in portrait), each one facet of the door, each labelled on
   its own strip (MON 01 // DOOR FACE 扉面 …): the door face (the jamb ring with its ticks and bolt sockets, twelve
   radial bolts, three concentric lock rings with notches that must come round to the white index line, the pressure
   seal dashed round the rim, the handwheel); three key readers (a giant numeral, the key's name and holder, six code
   digits rolling on twos and locking left to right, the state; the whole monitor a solid block once it has its
   answer, ACCEPTED green or REJECTED red); the rings' offsets and states with the seal pressure and its ten-cell
   bar; and the twelve bolt cells with the WITHDRAWN count. The title and the status line run along the mullion
   between the rows, the status inverting at 2.5 Hz at each change, with the clock. The arc: each key is read and
   ACCEPTED; its ring turns in 7.5° detents into alignment (green); its four bolts, spread round the door, withdraw
   one by one while the handwheel turns; with all twelve out the seal vents in steps and the door swings open on its
   hinge in steps over the passage behind (開放); a giant UNLOCKED / 解錠 plate cuts across the wall, swapping solid
   and outline at 2.5 a second, then solid. In about 40 % of showings (?v=denied|open pins it) the third key is
   REJECTED: two of its digits come up red, its ring is BLOCKED red, a giant ACCESS DENIED / 認証拒否 plate cuts
   across the wall, the two aligned rings spin back off the index and the eight drawn bolts drive home in reverse
   order. 10–12 s.
   Cost: one board layer holds the whole wall: the frames and labels (drawn once a size), and the door, each monitor
   and the strip, each drawn into it again only when what it shows changes (on twos at most); a frame is a copy of
   the board, with the plate (cached word pictures) over it at the end. */
EV('vault', { tv: 1.2, eoe: 1.3, rb: 1.0 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    denied = pin === 'denied' || (pin !== 'open' && chance(0.4)),
    lvl = ri(9, 16),
    door = ri(1, 6),
    clk0 = ri(1, 20) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    codes = [0, 1, 2].map(() => Array.from({ length: 6 }, () => ri(0, 9))),
    ids = [0, 1, 2].map(() => `${ri(16, 255).toString(16).toUpperCase().padStart(2, '0')}-${pad(ri(1, 99))}`),
    a0 = [0, 1, 2].map(k => ri(6, 20) * 7.5 * (k % 2 ? -1 : 1)), // ring offsets, degrees
    aBack = [0, 1].map(k => ri(6, 18) * 7.5 * (k % 2 ? 1 : -1)), // denied: where the aligned rings spin back to
    P0 = ri(290, 340), // seal pressure, kPa
    bad = [ri(0, 2), ri(3, 5)]; // denied: the third key's mismatched digits
  // ---- the schedule ----
  const KD = snap(rr(2.0, 2.2)),
    tK = [0.6, 0.6 + KD, 0.6 + 2 * KD].map(snap), // a key goes into its reader
    tA = tK.map(t => t + 18 * AF), // ... and is accepted (or not)
    TT = snap(0.75),
    tR0 = tA.map(t => t + 3 * AF), // its ring turns
    tR1 = tR0.map(t => t + TT),
    BT = 4 * AF, // a bolt's stroke
    tBw = new Array(NB).fill(1e9), // a bolt starts to withdraw
    tBh = new Array(NB).fill(1e9); // denied: a bolt starts back home
  for (let k = 0; k < NR; k++) {
    if (denied && k === 2) continue;
    for (let j = 0; j < 4; j++) tBw[k + 3 * j] = tR1[k] + (2 + 5 * j) * AF;
  }
  const tD = denied ? tA[2] : 1e9,
    tRB0 = tD + 12 * AF, // denied: the aligned rings spin back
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
  function ringA(k, t) {
    let a = a0[k];
    if (t >= tR0[k] && !(denied && k === 2)) a = a0[k] * (1 - prof(u(t, tR0[k], TT)));
    if (denied && k < 2 && t >= tRB0) a = aBack[k] * prof(u(t, tRB0, TB));
    return Math.round(a / 7.5) * 7.5;
  }
  function ringSt(k, t) {
    if (denied && k === 2 && t >= tD) return 'BLOCKED';
    if (denied && k < 2 && t >= tRB0) return t < tRB0 + TB ? 'RESET' : 'OFFSET';
    if (t < tR0[k] || (denied && k === 2)) return 'OFFSET';
    return t < tR1[k] ? 'TURN' : 'ALIGNED';
  }
  function boltW(i, t) {
    let w = t >= tBw[i] ? u(t, tBw[i], BT) : 0;
    if (t >= tBh[i]) w = 1 - u(t, tBh[i], BT);
    return Math.round(w * 2) / 2;
  }
  const boltSt = (i, t) => {
    const w = boltW(i, t);
    return w === 0 ? (t >= tBh[i] ? 'HOME' : 'LOCK') : w === 1 ? 'OPEN' : 'MOVE';
  };
  function keySt(k, t) {
    if (t < tK[k]) return 'WAIT';
    if (t < tA[k]) return 'READ';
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
  const press = t => (denied || t < tV0 ? P0 : Math.round(P0 * (1 - prof(u(t, tV0, TV))))),
    swing = t => (denied ? 0 : 72 * prof(u(t, tS0, TS0))),
    hubA = t => {
      let s = 0;
      for (let i = 0; i < NB; i++) s += boltW(i, t);
      return (s / NB) * 120;
    };

  /* ---------- layout (design units): a wall of six equal monitors, the title and status on the mullion ---------- */
  const TL = {
    door: ['DOOR FACE', '扉面'],
    k0: ['KEY READER 1', '第一認証'],
    k1: ['KEY READER 2', '第二認証'],
    k2: ['KEY READER 3', '第三認証'],
    rs: ['LOCK RINGS // SEAL', '錠環・気密'],
    bolts: ['RADIAL BOLTS', '閂'],
  };
  function geo(dw, dh, port) {
    const M = 18,
      G = 14,
      LH = 28, // each monitor's label strip
      SH = port ? 116 : 78, // the mullion strip
      t = {};
    let strip;
    if (!port) {
      const tw = (dw - 2 * M - 2 * G) / 3,
        th = (dh - 2 * M - SH - 2 * G) / 2,
        y2 = M + th + G + SH + G;
      strip = [M, M + th + G, dw - 2 * M, SH];
      [
        ['k0', 0, M],
        ['door', 1, M],
        ['k1', 2, M],
        ['rs', 0, y2],
        ['k2', 1, y2],
        ['bolts', 2, y2],
      ].forEach(([id, c, y]) => (t[id] = [M + c * (tw + G), y, tw, th]));
    } else {
      const tw = (dw - 2 * M - G) / 2,
        th = (dh - 2 * M - SH - 3 * G) / 3,
        y1 = M + th + G + SH + G,
        y2 = y1 + th + G;
      strip = [M, M + th + G, dw - 2 * M, SH];
      [
        ['k0', 0, M],
        ['k1', 1, M],
        ['door', 0, y1],
        ['k2', 1, y1],
        ['rs', 0, y2],
        ['bolts', 1, y2],
      ].forEach(([id, c, y]) => (t[id] = [M + c * (tw + G), y, tw, th]));
    }
    const g = { port, u: 1, LH, t, strip, dw, dh, pf: new Map() },
      [x, y, w, h] = t.door;
    g.R = Math.min(w - 16, h - LH - 16) / 2.6;
    g.cx = x + w / 2;
    g.cy = y + LH + (h - LH) / 2;
    return g;
  }
  const memo = (g, key, f) => {
    if (!g.pf.has(key)) g.pf.set(key, f());
    return g.pf.get(key);
  };
  const fitB = (g, s, w, h, sx = 1) =>
    memo(g, `b|${s}|${w | 0}|${h | 0}|${sx}`, () =>
      FB(
        fit(s, z => FB(z, 900), w, h, sx),
        900
      )
    );
  const fitM = (g, s, w, h) => memo(g, `m|${s}|${w | 0}|${h | 0}`, () => FM(fit(s, z => FM(z), w, h)));
  // a monitor: black screen, bezel outline, its label strip (inverted when the monitor is a solid block)
  function monitor(g, id, k = 'a', solid = false, dim = false) {
    const [x, y, w, h] = g.t[id],
      [en, jp] = TL[id],
      LH = g.LH,
      n = pad(Object.keys(TL).indexOf(id) + 1);
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    if (solid) FR(x, y, w, h, A(k));
    SR(x + 1.5, y + 1.5, w - 3, h - 3, solid ? '#000' : A(k, dim ? 0.55 : 0.9), 3);
    const lc = solid ? A(k) : '#000';
    FR(x + 6, y + 6, w - 12, LH - 6, solid ? '#000' : A(k, dim ? 0.55 : 1));
    T(
      `MON ${n} // ${en}`,
      x + 14,
      y + 3 + LH / 2,
      fitB(g, `MON 00 // ${en}`, w * 0.66, LH * 0.56),
      lc,
      'left',
      'middle'
    );
    T(jp, x + w - 14, y + 3 + LH / 2, fitM(g, jp, w * 0.28, LH * 0.62), lc, 'right', 'middle');
    return [x + 8, y + LH + 6, w - 16, h - LH - 14];
  }
  // a small label tab on black, centred on x, y
  function tag(s, x, y, f, c) {
    X.font = f;
    const w = X.measureText(s).width + 10,
      h = parseFloat(f.match(/([\d.]+)px/)[1]) * 1.4;
    FR(x - w / 2, y - h / 2, w, h, '#000');
    SR(x - w / 2 + 0.5, y - h / 2 + 0.5, w - 1, h - 1, c, 1);
    T(s, x, y + 0.5, f, c, 'center', 'middle');
  }

  /* ---------- the static board: the wall, the door monitor's jamb, the rings / seal and bolts frames ---------- */
  function drawStatic(g) {
    const { dw, dh, R, cx, cy } = g;
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    // the wall's frame: a dim grid of the monitor housings
    FR(4, 4, dw - 8, dh - 8, A('a', 0.08));
    monitor(g, 'door');
    X.strokeStyle = A('a');
    X.lineWidth = 4;
    X.beginPath();
    X.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
    X.stroke();
    X.lineWidth = 1.5;
    X.beginPath();
    for (let q = 0; q < 72; q++) {
      const b = q * 5 * D2R,
        l = q % 6 ? 1.205 : 1.17;
      X.moveTo(cx + Math.cos(b) * R * l, cy + Math.sin(b) * R * l);
      X.lineTo(cx + Math.cos(b) * R * 1.24, cy + Math.sin(b) * R * 1.24);
    }
    X.stroke();
    ringsStatic(g);
    sealStatic(g);
    boltsStatic(g);
  }

  /* ---------- the door ---------- */
  const BA = i => -90 + 15 + i * 30; // bolt angles, degrees (none on the index line)
  function doorDraw(g, t) {
    const { R, cx, cy } = g,
      tq = quant(t, 12),
      sw = swing(tq),
      bw = R * 0.11;
    X.save();
    X.beginPath();
    X.arc(cx, cy, R * 1.165, 0, Math.PI * 2);
    X.clip();
    FR(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4, '#000');
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1.5;
    for (let i = 0; i < NB; i++) {
      X.save();
      X.translate(cx, cy);
      X.rotate(BA(i) * D2R);
      X.strokeRect(R * 1.0, -bw * 0.7, R * 0.15, bw * 1.4);
      X.restore();
    }
    // behind the door: the passage, once it swings
    if (sw > 0) {
      X.strokeStyle = A('g', 0.55);
      X.lineWidth = 2;
      for (let k = 1; k <= 4; k++) {
        X.beginPath();
        X.arc(cx + R * 0.08 * k, cy, R * (1 - k * 0.19), 0, Math.PI * 2);
        X.stroke();
      }
      for (let k = 0; k < 8; k++) {
        const a = (k * 45 + 22.5) * D2R;
        L(
          cx + Math.cos(a) * R,
          cy + Math.sin(a) * R,
          cx + R * 0.32 + Math.cos(a) * R * 0.24,
          cy + Math.sin(a) * R * 0.24
        );
      }
      if (sw > 30) TI('開放', cx + R * 0.32, cy, fitM(g, '開放', R * 0.5, R * 0.26), A('g'), 'center', 'middle', 1, 1);
    }
    X.save();
    const hx = cx - R;
    X.translate(hx, cy);
    X.scale(Math.cos(sw * D2R), 1);
    X.translate(-hx, -cy);
    X.fillStyle = '#000';
    X.beginPath();
    X.arc(cx, cy, R, 0, Math.PI * 2);
    X.fill();
    const sealed = press(tq) > P0 * 0.5;
    X.strokeStyle = sealed ? A('b') : A('b', 0.35);
    X.lineWidth = sealed ? 4 : 1.5;
    X.setLineDash([R * 0.06, R * 0.04]);
    X.beginPath();
    X.arc(cx, cy, R * 1.04, 0, Math.PI * 2);
    X.stroke();
    X.setLineDash([]);
    X.strokeStyle = A('a');
    X.lineWidth = 4;
    X.beginPath();
    X.arc(cx, cy, R, 0, Math.PI * 2);
    X.stroke();
    X.lineWidth = 1.5;
    X.beginPath();
    X.arc(cx, cy, R * 0.93, 0, Math.PI * 2);
    X.stroke();
    for (let i = 0; i < NB; i++) {
      const w = boltW(i, tq),
        st = boltSt(i, tq),
        k = st === 'OPEN' ? 'g' : st === 'MOVE' ? 'w' : denied && tq >= tD ? 'r' : 'a';
      X.save();
      X.translate(cx, cy);
      X.rotate(BA(i) * D2R);
      X.strokeStyle = A('a', 0.45);
      X.lineWidth = 1;
      X.strokeRect(R * 0.62, -bw * 0.62, R * 0.31, bw * 1.24);
      const r0 = R * (0.86 - 0.24 * w);
      FR(r0, -bw / 2, R * 0.3, bw, A(k));
      FR(r0 + R * 0.04, -bw * 0.12, R * 0.22, bw * 0.24, '#000');
      X.restore();
    }
    for (let k = 0; k < NR; k++) {
      const [ri0, ro0] = RR[k],
        r0 = R * ri0,
        r1 = R * ro0,
        a = ringA(k, tq),
        col = A(RKK[ringSt(k, tq)]);
      X.strokeStyle = col;
      X.lineWidth = 2.5;
      X.beginPath();
      X.arc(cx, cy, r0, 0, Math.PI * 2);
      X.moveTo(cx + r1, cy);
      X.arc(cx, cy, r1, 0, Math.PI * 2);
      X.stroke();
      X.strokeStyle = A(RKK[ringSt(k, tq)], 0.6);
      X.lineWidth = 1.5;
      X.beginPath();
      for (let q = 0; q < 24; q++) {
        const b = (q * 15 + a) * D2R,
          c = Math.cos(b),
          s = Math.sin(b),
          l = q % 2 ? 0.3 : 0.5;
        X.moveTo(cx + c * r0, cy + s * r0);
        X.lineTo(cx + c * (r0 + (r1 - r0) * l), cy + s * (r0 + (r1 - r0) * l));
      }
      X.stroke();
      const na = (-90 + a) * D2R,
        hw2 = 7 * D2R;
      X.fillStyle = col;
      X.beginPath();
      X.arc(cx, cy, r1 + 2, na - hw2, na + hw2);
      X.arc(cx, cy, r0 - 2, na + hw2, na - hw2, true);
      X.closePath();
      X.fill();
      X.strokeStyle = '#000';
      X.lineWidth = Math.max(2, R * 0.02);
      L(
        cx + Math.cos(na) * (r0 + 2),
        cy + Math.sin(na) * (r0 + 2),
        cx + Math.cos(na) * (r1 - 2),
        cy + Math.sin(na) * (r1 - 2)
      );
    }
    X.strokeStyle = A('w', 0.85);
    X.lineWidth = 2;
    X.setLineDash([5, 4]);
    L(cx, cy - R * 0.17, cx, cy - R * 0.6);
    X.setLineDash([]);
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(cx, cy - R * 0.59);
    X.lineTo(cx - R * 0.05, cy - R * 0.68);
    X.lineTo(cx + R * 0.05, cy - R * 0.68);
    X.closePath();
    X.fill();
    const ha = hubA(tq) * D2R,
      hr = R * 0.15;
    X.strokeStyle = A('a');
    X.lineWidth = 4;
    X.beginPath();
    X.arc(cx, cy, hr, 0, Math.PI * 2);
    X.stroke();
    X.lineWidth = 3;
    X.beginPath();
    for (let q = 0; q < 5; q++) {
      const b = ha + (q * 72 - 90) * D2R;
      X.moveTo(cx + Math.cos(b) * hr * 0.25, cy + Math.sin(b) * hr * 0.25);
      X.lineTo(cx + Math.cos(b) * hr, cy + Math.sin(b) * hr);
    }
    X.stroke();
    FR(cx - hr * 0.22, cy - hr * 0.22, hr * 0.44, hr * 0.44, A('a'));
    X.restore();
    X.restore();
    const jf = FB(clamp(R * 0.075, 9, 16), 900);
    tag('INDEX 基準', cx, cy - R * 1.12, jf, A('w'));
    tag('HINGE', cx - R * 1.1, cy, jf, A('a'));
  }
  const doorKey = t => {
    const tq = quant(t, 12),
      parts = [swing(tq).toFixed(1), press(tq) > P0 * 0.5, hubA(tq).toFixed(1)];
    for (let k = 0; k < NR; k++) parts.push(ringA(k, tq), ringSt(k, tq));
    for (let i = 0; i < NB; i++) parts.push(boltW(i, tq));
    return parts.join('|');
  };

  /* ---------- the key readers: each monitor one solid block once it has its answer ---------- */
  const KW = {
    WAIT: ['STANDBY', '待機', 'a'],
    READ: ['READING', '照合中', 'a'],
    ACCEPT: ['ACCEPTED', '承認', 'g'],
    REJECT: ['REJECTED', '拒否', 'r'],
  };
  function keyMon(g, k, t) {
    const st = keySt(k, t),
      [en, jp, kk] = KW[st],
      solid =
        st === 'ACCEPT' ||
        (st === 'READ' && flip(t - tK[k], 5)) ||
        (st === 'REJECT' && (t - tD > 1.6 || flip(t - tD, 5))),
      [x, y, w, h] = monitor(g, 'k' + k, kk, solid, st === 'WAIT'),
      c = solid ? '#000' : A(kk, st === 'WAIT' ? 0.6 : 1),
      dg = keyDigits(k, t),
      p = Math.min(w, h) * 0.06,
      nf = fitB(g, '0', w * 0.26, h * 0.4),
      nx = x + p + MW(String(k + 1), nf) + w * 0.04,
      lw = x + w - p - nx;
    TI(String(k + 1), x + p, y + p * 0.4, nf, c, 'left', 'top');
    TI(`KEY ${k + 1}`, nx, y + p + h * 0.07, fitB(g, 'KEY 0', lw, h * 0.13, 0.9), c, 'left', 'middle', 0.9);
    TI(
      ['第一鍵', '第二鍵', '第三鍵'][k],
      nx,
      y + p + h * 0.2,
      fitM(g, '第一鍵', lw * 0.7, h * 0.1),
      c,
      'left',
      'middle',
      1,
      0.6
    );
    T(`HOLDER ${ids[k]}`, nx, y + p + h * 0.31, fitB(g, 'HOLDER 00-00', lw, h * 0.065), c, 'left', 'middle');
    const cy0 = y + h * 0.5,
      cw = (w - 2 * p) / 6,
      dh = Math.min(h * 0.2, cw * 1.3);
    for (let i = 0; i < 6; i++) {
      const cx0 = x + p + cw * i,
        lock = st !== 'WAIT' && t >= tK[k] + (6 + 2 * i) * AF,
        red = dg.red.includes(i);
      if (red) FR(cx0 + 2, cy0 - 4, cw - 4, dh + 8, '#000');
      else SR(cx0 + 2.5, cy0 - 3.5, cw - 5, dh + 7, solid ? 'rgba(0,0,0,.5)' : A('a', 0.35), 1);
      const dc = red ? A('r') : solid ? '#000' : lock ? A('w') : A('a', st === 'WAIT' ? 0.45 : 0.9);
      num7(dg.s[i], cx0 + cw / 2, cy0, dh, dc, solid ? null : A('w', 0.06), 'center');
    }
    const sy = y + h * 0.86;
    TI(en, x + p, sy, fitB(g, 'ACCEPTED', w * 0.52, h * 0.15, 0.86), c, 'left', 'middle', 0.86);
    TI(jp, x + w - p, sy, fitM(g, '照合中', w * 0.3, h * 0.12), c, 'right', 'middle', 1, 0.6);
  }

  /* ---------- the rings and the seal, one monitor ---------- */
  const RKK = { OFFSET: 'a', TURN: 'w', ALIGNED: 'g', BLOCKED: 'r', RESET: 'w' };
  function rsGeo(g) {
    const [x, y, w, h] = g.t.rs,
      LH = g.LH,
      iy = y + LH + 8,
      ih = h - LH - 16,
      side = w / ih > 1.15;
    return side
      ? { rg: [x + 10, iy, (w - 20) * 0.58, ih], sl: [x + 10 + (w - 20) * 0.62, iy, (w - 20) * 0.38, ih] }
      : { rg: [x + 10, iy, w - 20, ih * 0.52], sl: [x + 10, iy + ih * 0.56, w - 20, ih * 0.44] };
  }
  function ringsStatic(g) {
    monitor(g, 'rs');
    const q = (g.rs = rsGeo(g)),
      [x, y, w, h] = q.rg;
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    if (q.sl[1] === y) L(q.sl[0] - w * 0.03, y + 4, q.sl[0] - w * 0.03, y + h - 4);
    else L(x, q.sl[1] - 6, x + w, q.sl[1] - 6);
    const rh = h / 3;
    g.rr = [0, 1, 2].map(k => {
      const ry = y + rh * k,
        lw = Math.min(w * 0.28, 120),
        sbw = Math.min(w * 0.3, 120),
        vh = Math.min(rh * 0.5, (w - lw - sbw - 40) / 2.9);
      T(`RING ${k + 1}`, x, ry + rh * 0.5, fitB(g, 'RING 0', lw, rh * 0.36, 0.9), A('a'), 'left', 'middle', 0.9);
      T('°', x + w - sbw - 8, ry + rh / 2 - vh * 0.25, FB(vh * 0.45, 900), A('a', 0.85), 'right', 'middle');
      return { ry, rh, vr: x + w - sbw - 22, vx: x + lw, vh, st: [x + w - sbw, ry + rh * 0.2, sbw, rh * 0.6] };
    });
    const b = g.rr[0].st;
    g.frs = FB(
      Math.min(
        b[3] * 0.56,
        fit('ALIGNED', z => FB(z, 900), b[2] * 0.8, 99, 0.86)
      ),
      900
    );
  }
  function ringRow(g, k, t, ph1) {
    const d = g.rr[k],
      tq = quant(t, 12),
      a = ringA(k, tq),
      st = ringSt(k, tq),
      kk = RKK[st];
    FR(d.vx, d.ry + 2, d.vr - d.vx + 2, d.rh - 4, '#000');
    const v = (a < 0 ? '-' : ' ') + String(Math.round(Math.abs(a))).padStart(3, '0');
    num7(v, d.vr, d.ry + (d.rh - d.vh) / 2, d.vh, A(kk === 'a' ? 'w' : kk), A('w', 0.06), 'right');
    const [bx, by, bw, bh] = d.st,
      solid = st === 'ALIGNED' || st === 'BLOCKED' || ((st === 'TURN' || st === 'RESET') && ph1),
      c = A(kk === 'w' ? 'a' : kk);
    FR(bx - 2, by - 2, bw + 4, bh + 4, '#000');
    if (solid) FR(bx, by, bw, bh, c);
    else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, c, 1.5);
    T(st === 'TURN' ? 'TURNING' : st, bx + bw / 2, by + bh * 0.54, g.frs, solid ? '#000' : c, 'center', 'middle', 0.86);
  }
  function sealStatic(g) {
    const [x, y, w, h] = g.rs.sl,
      vh = Math.min(h * 0.34, (w - 30) / 2.3);
    T('SEAL', x, y + h * 0.08, fitB(g, 'SEAL', w * 0.4, h * 0.13, 0.9), A('a'), 'left', 'middle', 0.9);
    T('気密圧', x + w, y + h * 0.08, fitM(g, '気密圧', w * 0.42, h * 0.11), A('a', 0.85), 'right', 'middle');
    const kf = FB(Math.min(vh * 0.32, 18), 900),
      kw = MW('kPa', kf);
    T('kPa', x + w, y + h * 0.2 + vh + 2, kf, A('a', 0.85), 'right', 'alphabetic');
    g.sl = {
      vy: y + h * 0.2,
      vh,
      vr: x + w - kw - 10,
      bar: [x, y + h * 0.24 + vh, w, h * 0.12],
      st: [x, y + h * 0.72, w, h * 0.26],
    };
    g.fss = FB(
      Math.min(
        g.sl.st[3] * 0.56,
        fit('RELEASED', z => FB(z, 900), w * 0.7, 99, 0.86)
      ),
      900
    );
  }
  function sealDraw(g, t, ph1) {
    const s = g.sl,
      [x] = g.rs.sl,
      tq = quant(t, 12),
      p = press(tq),
      st = denied || tq < tV0 ? 'SEALED' : tq < tV1 ? 'VENTING' : 'RELEASED',
      kk = st === 'RELEASED' ? 'g' : 'b';
    FR(x, s.vy - 2, s.vr - x + 2, s.vh + 4, '#000');
    num7(String(p).padStart(3, '0'), s.vr, s.vy, s.vh, A('w'), A('w', 0.06), 'right');
    const [bx, by, bw, bh] = s.bar,
      n = 10,
      lit = Math.round((p / 350) * n);
    FR(bx - 2, by - 2, bw + 4, bh + 4, '#000');
    for (let i = 0; i < n; i++) {
      if (i < lit) FR(bx + (bw / n) * i + 1, by, bw / n - 3, bh, A('b'));
      else SR(bx + (bw / n) * i + 1.5, by + 0.5, bw / n - 4, bh - 1, A('b', 0.3), 1);
    }
    const [sx, sy, sw, sh] = s.st,
      solid = st !== 'VENTING' || ph1,
      c = A(kk);
    FR(sx - 2, sy - 2, sw + 4, sh + 4, '#000');
    if (solid) FR(sx, sy, sw, sh, c);
    else SR(sx + 0.75, sy + 0.75, sw - 1.5, sh - 1.5, c, 1.5);
    T(st, sx + sw / 2, sy + sh * 0.54, g.fss, solid ? '#000' : c, 'center', 'middle', 0.86);
  }

  /* ---------- the bolts monitor: the count and twelve cells ---------- */
  function boltsStatic(g) {
    const [x, y, w, h] = monitor(g, 'bolts'),
      th = Math.min(h * 0.18, 44),
      cols = w / (h - th) > 1.15 ? 4 : 3,
      rows = NB / cols,
      cw = w / cols,
      ch = (h - th - 6) / rows;
    g.bl = {
      cnt: [x + 4, y, w - 8, th],
      cells: Array.from({ length: NB }, (_, i) => [
        x + cw * (i % cols),
        y + th + 6 + ch * Math.floor(i / cols),
        cw,
        ch,
      ]),
    };
    const c0 = g.bl.cells[0];
    g.fbn = FB(
      Math.min(
        c0[3] * 0.32,
        fit('00', z => FB(z, 900), c0[2] * 0.4, 99)
      ),
      900
    );
    g.fbs = FB(
      Math.min(
        c0[3] * 0.22,
        fit('DRAWN', z => FB(z, 900), c0[2] * 0.76, 99, 0.86)
      ),
      900
    );
  }
  const BK = { LOCK: 'a', HOME: 'r', MOVE: 'w', OPEN: 'g' };
  function boltCell(g, i, t, ph1) {
    const [x, y, w, h] = g.bl.cells[i],
      st = boltSt(i, quant(t, 12)),
      kk = BK[st],
      solid = st === 'LOCK' || st === 'HOME' || (st === 'MOVE' && ph1),
      c = A(kk === 'w' ? 'a' : kk);
    FR(x, y, w, h, '#000');
    if (solid) FR(x + 3, y + 3, w - 6, h - 6, c);
    else SR(x + 3.75, y + 3.75, w - 7.5, h - 7.5, c, 1.5);
    const tc = solid ? '#000' : c;
    T(pad(i + 1), x + w / 2, y + h * 0.4, g.fbn, tc, 'center', 'middle');
    T(st === 'OPEN' ? 'DRAWN' : st, x + w / 2, y + h * 0.74, g.fbs, tc, 'center', 'middle', 0.86);
  }
  function boltCount(g, n) {
    const [x, y, w, h] = g.bl.cnt,
      s = `WITHDRAWN ${pad(n)}/${NB}`;
    FR(x, y, w, h, '#000');
    T(
      s,
      x,
      y + h * 0.55,
      fitB(g, 'WITHDRAWN 00/00', w * 0.64, h * 0.8, 0.86),
      A(n === NB ? 'g' : 'a'),
      'left',
      'middle',
      0.86
    );
    T(
      '閂解放',
      x + w,
      y + h * 0.55,
      fitM(g, '閂解放', w * 0.3, h * 0.66),
      A(n === NB ? 'g' : 'a', 0.85),
      'right',
      'middle'
    );
  }

  /* ---------- the mullion strip: title, the status line (inverting at 2.5 Hz at each change), the clock ---------- */
  const SM = {
    stby: ['AWAITING KEYHOLDERS', '鍵待機', 'a'],
    run: ['UNLOCK SEQUENCE IN PROGRESS', '解錠手順実行中', 'a'],
    vent: ['SEAL RELEASE // VENTING', '気密解除', 'b'],
    fin: ['UNLOCKED', '解錠', 'g'],
    denied: ['ACCESS DENIED // RELOCK', '認証拒否', 'r'],
  };
  function stState(t, af) {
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
      inv = fixed ? t - t0 > 1.4 || flip(t - t0, 5) : t0 > 0 && t - t0 < 0.8 && flip(t - t0, 5);
    return { mode, inv, ch: fixed ? -1 : Math.floor(af / 2) };
  }
  function strip(g, b, sec) {
    const [x, y, w, h] = g.strip,
      port = g.port,
      [m, mj, k] = SM[b.mode],
      // the title block: fixed, at the left (top line in portrait)
      tw = port ? w : Math.min(w * 0.3, 440),
      th = port ? h * 0.44 : h,
      sx = port ? x : x + tw + 12,
      sy = port ? y + th + 6 : y,
      sw = port ? w : w - tw - 12,
      sh = port ? h - th - 6 : h;
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    const j = '保管庫大扉',
      jw = Math.min(tw * 0.42, th * 2.6);
    FR(x, y, jw, th, A('a'));
    T(j, x + jw / 2, y + th * 0.54, fitM(g, j, jw * 0.86, th * 0.66), '#000', 'center', 'middle');
    const e = 'VAULT DOOR LOCKS',
      sub = `DEEP STORAGE B-${lvl} // DOOR ${pad(door)}`;
    T(e, x + jw + 12, y + th * 0.38, fitB(g, e, tw - jw - 16, th * 0.44, 0.84), A('a'), 'left', 'middle', 0.84);
    T(sub, x + jw + 12, y + th * 0.8, fitB(g, sub, tw - jw - 16, th * 0.18), A('a', 0.8), 'left', 'middle');
    // the status line
    const c = b.inv ? '#000' : A(k);
    FR(sx, sy, sw, sh, b.inv ? A(k) : '#000');
    SR(sx + 1.5, sy + 1.5, sw - 3, sh - 3, b.inv ? '#000' : A(k), 2);
    const clk = `T+ ${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
      cf = FT(Math.min(sh * 0.32, 22)),
      cw = MW(clk, cf),
      px = sx + 14,
      pw = sw - cw - 46,
      ef = fitB(g, m, pw * 0.7, sh * 0.46, 0.86),
      ew = MW(m, ef) * 0.86;
    T(m, px, sy + sh * 0.4, ef, c, 'left', 'middle', 0.86);
    T(mj, px + ew + 16, sy + sh * 0.42, fitM(g, mj, Math.max(10, pw - ew - 20), sh * 0.4), c, 'left', 'middle');
    T(clk, sx + sw - 14, sy + sh * 0.5, cf, b.inv ? '#000' : A('w'), 'right', 'middle');
    if (b.ch >= 0) chevrons(px, sy + sh * 0.72, pw, sh * 0.18, A(k, 0.85), b.ch * 6, 1);
  }

  /* ---------- the giant plate cutting across the wall ---------- */
  function plate(g, en, jp, k, on) {
    const { dw, dh, strip: s } = g,
      pw = dw - (g.port ? 40 : 160),
      ph = g.port ? Math.min(dh * 0.2, 300) : dh * 0.34,
      x = (dw - pw) / 2,
      y = s[1] + s[3] / 2 - ph / 2,
      c = on ? '#000' : A(k);
    FR(x, y, pw, ph, on ? A(k) : '#000');
    SR(x + 3, y + 3, pw - 6, ph - 6, A(k), 6);
    SR(x + 16, y + 16, pw - 32, ph - 32, on ? '#000' : A(k), 2);
    TI(en, dw / 2, y + ph * 0.42, fitB(g, en, pw * 0.86, ph * 0.5, 0.84), c, 'center', 'middle', 0.84);
    TI(jp, dw / 2, y + ph * 0.77, fitM(g, jp, pw * 0.6, ph * 0.26), c, 'center', 'middle', 1, 2);
  }

  /* ---------- the board layer ---------- */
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

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            ph1 = flip(lt, 6),
            tq = quant(lt, 12);
          dirty('door', doorKey(lt), () => doorDraw(g, lt));
          for (let k = 0; k < NR; k++) {
            const st = keySt(k, lt),
              rs = ringSt(k, tq);
            dirty(
              'k' + k,
              `${st}|${keyDigits(k, lt).s}|${st === 'READ' ? flip(lt - tK[k], 5) : 0}|${st === 'REJECT' ? (lt - tD > 1.6 ? 'x' : flip(lt - tD, 5)) : 0}`,
              () => keyMon(g, k, lt)
            );
            dirty('r' + k, `${ringA(k, tq)}|${rs}|${rs === 'TURN' || rs === 'RESET' ? ph1 : 0}`, () =>
              ringRow(g, k, lt, ph1)
            );
          }
          const vent = !denied && tq >= tV0 && tq < tV1;
          dirty('seal', `${press(tq)}|${vent ? ph1 : 0}|${tq >= tV1}`, () => sealDraw(g, lt, ph1));
          let n = 0;
          for (let i = 0; i < NB; i++) {
            const st = boltSt(i, tq);
            if (st === 'OPEN') n++;
            dirty('b' + i, `${st}|${st === 'MOVE' ? ph1 : 0}`, () => boltCell(g, i, lt, ph1));
          }
          dirty('bc', n, () => boltCount(g, n));
          const b = stState(lt, af),
            sec = clk0 + Math.floor(af / 24);
          dirty('strip', `${b.mode}|${b.inv}|${b.ch}|${sec}`, () => strip(g, b, sec));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      if (!denied && lt >= tV1) {
        space();
        plate(board.g, 'UNLOCKED', '解錠', 'g', lt - tV1 > 1.2 || flip(lt - tV1, 5));
        X.restore();
      } else if (denied && lt >= tD) {
        space();
        plate(board.g, 'ACCESS DENIED', '認証拒否', 'r', lt - tD > 1.6 || flip(lt - tD, 5));
        X.restore();
      }
    },
  });
});
