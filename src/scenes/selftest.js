import { H, VM, W, X, retarget, zoomed } from '../core/canvas.js';
import { CHIP, devKey } from '../core/layer.js';
import { chance, clamp, flip, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* MAGI self-diagnostic (自己診断). Not in the reference videos: an original screen in the 1995 monitors' vocabulary,
   laid out as one flat board (layout I; until 2026-12-12 tilted after warnbig's slanted plate, rolled and sheared,
   the mirror of catapult's sheet, when the owner asked for it straight). On the board:
   - a status band along its top edge, running on past both ends of the board and off the screen;
   - the title as a spine down the left edge (landscape: 自己診断 stacked, the English rotated beside it; portrait: a
     block across the top);
   - the test step's words, giant, across the top of the memory grid (M2 ↑ READ 1 / WRITE 0);
   - the memory grid: 8 banks × 40 cells, addresses interleaved across the banks, so a march element sweeps the
     grid column by column (left to right ascending, right to left descending), stepping on twos;
   - under it the three MAGI units as columns (CPU, BUS, CACHE, I/O, CLOCK, POWER: PENDING → TEST → PASS or FAIL),
     the march ladder (the six elements of March C−) and the readouts (error counter, address, data, capacity).
   The arc: POST runs CPU, BUS, CLOCK and POWER on the three units; the memory march starts on power-on garbage
   (M0 writes 0 across it); in one bank a few cells are faulty (stuck at 0 or 1, or unable to fall 1 → 0, chosen per
   showing) and hold the wrong value from the first write, and the element that reads them flags them red, flashing
   two-cel, the error counter climbing; the march halts (EXPECT 1 / READ 0), the bank is mapped out (hatched in eight
   steps, 2048 → 1792 KB) and the march re-runs on the seven banks left, faster, the grid turning green as the last
   element verifies it; then the units run CACHE and I/O, and the band and a slanted plate end on 自己診断完了 /
   ALL SYSTEMS NOMINAL. In about a third of showings (?v=offline|nominal pins it) one unit fails CACHE or I/O, fails
   the retry and is taken off-line (its column hatched red under a 切断 / OFFLINE stamp), and the ending reads
   2 OF 3 OPERATIONAL.
   Cost: the plane is drawn flat into one layer at its on-screen scale, each part (band, step words, every grid
   column, bank label, unit column, ladder, readouts) again only when what it shows changes; a frame is a cached
   background (the plane's grid of marks) and that layer copied through the board's map, plus the band's runs, one flashing
   outline and the end plate (a cached picture). */

const AF = 1 / 24,
  NB = 8, // banks
  NC = 40, // cells a bank: addresses, interleaved across the banks (address = (cell × NB + bank) × 0x20)
  UNITS = [
    ['MELCHIOR', '1', 'メルキオール'],
    ['BALTHASAR', '2', 'バルタザール'],
    ['CASPER', '3', 'カスパー'],
  ],
  CHK = [
    ['CPU', '演算装置'],
    ['BUS', '母線'],
    ['CACHE', '緩衝記憶'],
    ['I/O', '入出力'],
    ['CLOCK', '同期信号'],
    ['POWER', '電源'],
  ],
  // March C−: {⇕(w0); ⇑(r0,w1); ⇑(r1,w0); ⇓(r0,w1); ⇓(r1,w0); ⇕(r0)}. d: 1 ascending, −1 descending, 0 either
  MARCH = [
    { d: 0, r: null, w: 0, ops: 'WRITE 0', n: 1 },
    { d: 1, r: 0, w: 1, ops: 'READ 0 / WRITE 1', n: 2 },
    { d: 1, r: 1, w: 0, ops: 'READ 1 / WRITE 0', n: 2 },
    { d: -1, r: 0, w: 1, ops: 'READ 0 / WRITE 1', n: 2 },
    { d: -1, r: 1, w: 0, ops: 'READ 1 / WRITE 0', n: 2 },
    { d: 0, r: 0, w: null, ops: 'READ 0', n: 1 },
  ];

// draw into the offscreen canvas c, w×h units at k device pixels a unit, with X, W and H pointing at it; the canvas
// is resized (and so cleared) only when its size changes. part [u0, v0, uw, vh] (units), when given: only that part
// of it, the part on the screen's canvas when that holds part of the screen, magnified (core/canvas.js)
function paintInto(c, w, h, k, part, fn) {
  const [u0, v0, uw, vh] = part || [0, 0, w, h],
    cw = Math.max(1, Math.ceil(uw * k)),
    ch = Math.max(1, Math.ceil(vh * k));
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  const g = c.getContext('2d'),
    back = retarget(g, w, h, [k, 0, 0, k, -u0 * k, -v0 * k]);
  try {
    g.setTransform(k, 0, 0, k, -u0 * k, -v0 * k);
    fn();
  } finally {
    back();
  }
}

const fitMemo = new Map();
function fitK(s, ff, w, h, sx = 1) {
  const key = `${s}|${ff(100)}|${Math.round(w)}|${Math.round(h)}|${sx}|${fontKey()}`;
  let v = fitMemo.get(key);
  if (v === undefined) {
    if (fitMemo.size > 3000) fitMemo.clear();
    v = fit(s, ff, w, h, sx);
    fitMemo.set(key, v);
  }
  return v;
}
const fb9 = z => FB(z, 900),
  fm9 = z => FM(z),
  fc7 = z => FC(z, 700),
  ftz = z => FT(z);
// a line fitted into w wide and at most h tall; returns its width
function Tf(s, x, y, ff, w, h, c, al = 'left', bl = 'middle', sx = 1) {
  const f = ff(fitK(s, ff, w, h, sx));
  T(s, x, y, f, c, al, bl, sx);
  return MW(s, f) * sx;
}

// seven-segment string with hex digits (draw.js's seven() has 0–9 only), leaning like it; returns its width
const SEGM = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111 };
Object.assign(SEGM, { A: 119, B: 124, C: 57, D: 94, E: 121, F: 113, '-': 64 });
function segP(p, cx, cy, l, t, hz) {
  if (hz) {
    p.moveTo(cx - l / 2, cy);
    p.lineTo(cx - l / 2 + t / 2, cy - t / 2);
    p.lineTo(cx + l / 2 - t / 2, cy - t / 2);
    p.lineTo(cx + l / 2, cy);
    p.lineTo(cx + l / 2 - t / 2, cy + t / 2);
    p.lineTo(cx - l / 2 + t / 2, cy + t / 2);
  } else {
    p.moveTo(cx, cy - l / 2);
    p.lineTo(cx + t / 2, cy - l / 2 + t / 2);
    p.lineTo(cx + t / 2, cy + l / 2 - t / 2);
    p.lineTo(cx, cy + l / 2);
    p.lineTo(cx - t / 2, cy + l / 2 - t / 2);
    p.lineTo(cx - t / 2, cy - l / 2 + t / 2);
  }
  p.closePath();
}
function seg7(s, x, y, h, on, off, al = 'left') {
  const w = h * 0.52,
    sp = h * 0.16,
    cw = h * 0.3, // a colon
    t = w * 0.19,
    g = t * 0.14,
    tw = [...s].reduce((a, ch) => a + (ch === ':' ? cw : w) + sp, -sp),
    lh = w - t - g * 2,
    lv = h / 2 - t / 2 - g * 2,
    pOn = new Path2D(),
    pOff = new Path2D(),
    S = [
      [w / 2, t / 2, 1, 1],
      [w - t / 2, h / 4 + t / 4, 0, 2],
      [w - t / 2, (h * 3) / 4 - t / 4, 0, 4],
      [w / 2, h - t / 2, 1, 8],
      [t / 2, (h * 3) / 4 - t / 4, 0, 16],
      [t / 2, h / 4 + t / 4, 0, 32],
      [w / 2, h / 2, 1, 64],
    ];
  let px = 0;
  for (const ch of s) {
    if (ch === ':') {
      const q = h * 0.1;
      pOn.rect(px + cw / 2 - q / 2, h * 0.28, q, q);
      pOn.rect(px + cw / 2 - q / 2, h * 0.66, q, q);
      px += cw + sp;
      continue;
    }
    const m = SEGM[ch] || 0;
    for (const [cx, cy, hz, bit] of S) segP(m & bit ? pOn : pOff, px + cx, cy, hz ? lh : lv, t, hz);
    px += w + sp;
  }
  X.save();
  X.translate((al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x) + h * 0.1, y);
  X.transform(1, 0, -0.1, 1, 0, 0);
  X.fillStyle = off;
  X.fill(pOff);
  X.fillStyle = on;
  X.fill(pOn);
  X.restore();
  return tw;
}
// the march notation's address-order arrow, s tall, centred on cx, cy: d 1 ↑ ascending, −1 ↓ descending, 0 ⇕ either
function arrow(cx, cy, s, d, c) {
  const hw = s * 0.34,
    hh = s * 0.36,
    sw = s * 0.13,
    top = cy - s / 2,
    bot = cy + s / 2;
  X.fillStyle = c;
  X.beginPath();
  if (d >= 0) {
    X.moveTo(cx, top);
    X.lineTo(cx + hw, top + hh);
    X.lineTo(cx - hw, top + hh);
    X.closePath();
  }
  if (d <= 0) {
    X.moveTo(cx, bot);
    X.lineTo(cx - hw, bot - hh);
    X.lineTo(cx + hw, bot - hh);
    X.closePath();
  }
  const y0 = d >= 0 ? top + hh - 1 : top,
    y1 = d <= 0 ? bot - hh + 1 : bot;
  X.rect(cx - sw / 2, y0, sw, y1 - y0);
  X.fill();
}

/* The board's plane (layout I): the whole board is one flat sheet in board units, BW wide and BH tall, laid flat on the
   screen and scaled to fill it. It was laid on rolled, sheared and foreshortened (the mirror of catapult's sheet); the
   owner asked for it straight (2026-12-12: "remove the camera tilt"). Landscape boards are 1600 wide, portrait ones
   900 wide (phones 800, for larger type), each as tall as the screen's shape wants. Returns the board and its map, an
   affine [a, b, c, d, e, f] in CSS px. */
function plane() {
  const port = W / H < 1.1,
    BW = port ? (H / W > 1.6 ? 800 : 920) : 1600, // phones narrower, for larger type
    BH = clamp(BW * (H / W), port ? 1300 : 760, port ? 2100 : 1000),
    s = Math.min((W * 0.98) / BW, (H * 0.98) / BH);
  return { port, BW, BH, s, M: [s, 0, 0, s, (W - s * BW) / 2, (H - s * BH) / 2] };
}

// a march element's run over the addresses: S steps on twos, n[i] addresses done after step i, st[q] the step that
// does order position q
function mkSweep(p, k, t0, S) {
  const n = Array.from({ length: S }, (_, i) => Math.round(((i + 1) * NC) / S)),
    st = [];
  for (let q = 0, i = 0; q < NC; q++) {
    while (n[i] <= q) i++;
    st.push(i);
  }
  return { p, k, t0, S, n, st, d: MARCH[k].d, t1: t0 + S / 12 };
}
// the address at order position q of a sweep (and the order position of address q: the map is its own inverse)
const at = (sw, q) => (sw.d < 0 ? NC - 1 - q : q);

EV('selftest', { tv: 1.2, eoe: 1.2, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    off = pin === 'offline' || (pin !== 'nominal' && chance(0.35)),
    fb = ri(1, NB - 2), // the faulty bank
    kind = pick(['SA0', 'SA0', 'SA1', 'TF']),
    ke = { SA1: 1, SA0: 2, TF: 3 }[kind], // the element whose reads catch it
    KN = { SA0: 'STUCK-AT-0', SA1: 'STUCK-AT-1', TF: 'TRANSITION FAULT' }[kind],
    xp = kind === 'SA0' ? 1 : 0, // what the failing reads expected
    prog = pad(ri(2, 19)),
    fc = new Map(), // faulty cell (in bank fb) → bits in error when it is read
    fu = off ? ri(0, 2) : -1, // the unit that goes off-line
    fk = off ? pick([2, 3]) : -1, // and the check it fails (CACHE or I/O)
    UN = u => `${UNITS[u][0]}-${UNITS[u][1]}`,
    cap0 = NB * 256,
    cap1 = (NB - 1) * 256;
  {
    const n = ri(4, 7),
      c0 = ri(3, NC - n - 3);
    for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || chance(0.8)) fc.set(c0 + i, ri(1, 4));
    for (let i = ri(1, 2); i > 0; i--) fc.set(ri(0, NC - 1), ri(1, 3));
  }
  // power-on garbage; the faulty cells already hold their stuck value
  const g0 = new Uint8Array(NB * NC).map(() => (chance(0.5) ? 1 : 0));
  for (const c of fc.keys()) g0[fb * NC + c] = kind === 'SA1' ? 1 : 0;
  const wr = (b, c, old, w) => {
    if (b !== fb || !fc.has(c)) return w;
    if (kind === 'SA0') return 0;
    if (kind === 'SA1') return 1;
    return old === 1 && w === 0 ? 1 : w; // transition fault: cannot fall 1 → 0
  };
  const vals = UNITS.map(() => [
      `${ri(1180, 1320)} MIPS`,
      'PARITY 00',
      `HIT ${rr(97.2, 99.7).toFixed(1)}%`,
      'CH 16/16',
      `SKEW ${rr(0.008, 0.04).toFixed(3)}`,
      `${rr(47.6, 48.4).toFixed(1)} V`,
    ]),
    fval = fk === 2 ? `HIT ${rr(31, 58).toFixed(1)}%` : `CH ${pad(ri(7, 12))}/16`;

  /* ---------- the schedule, on whole anime frames ---------- */
  // POST: CPU, BUS, CLOCK, POWER on each unit (CACHE and I/O wait for the memory)
  const ev = UNITS.map(() => CHK.map(() => [])),
    U = UNITS.map(() => ({}));
  let tM = 0;
  UNITS.forEach((_, u) => {
    let t = 14 * AF + u * ri(1, 2) * 2 * AF;
    U[u].t0 = t;
    for (const k of [0, 1, 4, 5]) {
      ev[u][k].push([t, 'T']);
      t += ri(2, 3) * 2 * AF;
      ev[u][k].push([t, 'K']);
      t += 2 * AF;
    }
    U[u].pe = t;
    tM = Math.max(tM, t);
  });
  tM += 2 * AF;
  // pass 1 up to the element that catches the fault, the halt, the map-out, pass 2 on the other banks
  const sweeps = [];
  let t = tM;
  for (let k = 0; k <= ke; k++) {
    sweeps.push(mkSweep(1, k, t, 7));
    t += 16 * AF;
  }
  const tH = t,
    tMap = tH + 20 * AF,
    tMapE = tMap + 16 * AF,
    tR = tMap + 22 * AF;
  t = tR;
  for (let k = 0; k < 6; k++) {
    sweeps.push(mkSweep(2, k, t, 4));
    t += 10 * AF;
  }
  const tS = t + 2 * AF,
    swE = sweeps[ke],
    swV = sweeps[sweeps.length - 1],
    eT = new Map([...fc.keys()].map(c => [c, swE.t0 + swE.st[at(swE, c)] / 12])),
    tE1 = Math.min(...eT.values()),
    bits = [...fc.values()].reduce((a, b) => a + b, 0),
    c1 = [...eT].sort((p, q) => p[1] - q[1])[0][0],
    tMapC = c => tMap + Math.floor((c * 8) / NC) * 2 * AF;
  // after the march: CACHE and I/O; the off-line variant fails one, retries, fails again
  let tF1 = 1e9,
    tOff = 1e9,
    tEnd = 0;
  UNITS.forEach((_, u) => {
    let t = tS + u * ri(0, 2) * 2 * AF,
      skip = false;
    U[u].ss = t;
    for (const k of [2, 3]) {
      if (skip) {
        ev[u][k].push([t, 'S']);
        continue;
      }
      ev[u][k].push([t, 'T']);
      t += ri(2, 3) * 2 * AF;
      if (u === fu && k === fk) {
        ev[u][k].push([t, 'F']);
        tF1 = t;
        t += 12 * AF;
        ev[u][k].push([t, 'R']);
        t += 6 * AF;
        ev[u][k].push([t, 'F']);
        t += 10 * AF;
        tOff = t;
        skip = true;
        continue;
      }
      ev[u][k].push([t, 'K']);
      t += 2 * AF;
    }
    U[u].se = t;
    tEnd = Math.max(tEnd, t);
  });
  tEnd += 6 * AF;
  const dur = tEnd + 2.4,
    PH = [
      [0, 'post'],
      [tM, 'march'],
      [tH, 'fault'],
      [tMap, 'map'],
      [tR, 'retest'],
      [tS, 'sub'],
      ...(off
        ? [
            [tF1, 'subfail'],
            [tOff, 'offline'],
          ]
        : []),
      [tEnd, 'done'],
    ];
  function phase(t) {
    let i = 0;
    while (i < PH.length - 1 && t >= PH[i + 1][0]) i++;
    return { i, t0: PH[i][0], id: PH[i][1] };
  }

  /* ---------- state at a time ---------- */
  // the memory's contents, the element under way and the one last started, and the operations done
  function mem(t) {
    const v = g0.slice();
    let cur = null,
      last = null,
      ops = 0;
    for (const sw of sweeps) {
      if (t < sw.t0) break;
      const i = Math.floor((t - sw.t0) * 12 + 1e-6),
        done = i >= sw.S ? NC : sw.n[i],
        el = MARCH[sw.k];
      ops += done * el.n * (sw.p === 2 ? NB - 1 : NB);
      if (el.w !== null)
        for (let q = 0; q < done; q++) {
          const c = at(sw, q);
          for (let b = 0; b < NB; b++) {
            if (sw.p === 2 && b === fb) continue;
            const j = b * NC + c;
            v[j] = wr(b, c, v[j], el.w);
          }
        }
      last = { sw, i: Math.min(i, sw.S - 1), lo: i >= sw.S ? NC : i ? sw.n[i - 1] : 0, hi: done };
      if (i < sw.S) cur = last;
    }
    return { v, cur, last, ops };
  }
  // the march's head: the last three addresses the step under way reached (the rest of the step shows its writes)
  const head = (cu, c) => {
    const q = at(cu.sw, c);
    return q >= Math.max(cu.lo, cu.hi - 3) && q < cu.hi;
  };
  // a cell's look: x mapped out, E/e flagged (two cels), w being accessed, g verified, 1/0 its value
  function cellCh(b, c, t, m) {
    if (b === fb) {
      if (t >= tMapC(c)) return 'x';
      if (fc.has(c) && t >= eT.get(c)) return flip(t - eT.get(c), 12) ? 'E' : 'e';
    }
    const cu = m.cur;
    if (cu && !(cu.sw.p === 2 && b === fb) && head(cu, c)) return 'w';
    if (b !== fb && t >= swV.t0 + swV.st[at(swV, c)] / 12) return 'g';
    return m.v[b * NC + c] ? '1' : '0';
  }
  function bankSt(b, t) {
    if (b === fb) {
      if (t >= tMap) return 'map';
      if (t >= tE1) return flip(t - tE1, 6) ? 'err' : 'erb';
    }
    if (t >= swV.t1) return 'ok';
    if ((t >= tM && t < tH) || (t >= tR && t < swV.t1)) return 'run';
    return 'idle';
  }
  function ladderSt(t) {
    const p = t >= tR ? 2 : 1;
    return {
      p,
      s: MARCH.map((_, k) => {
        const sw = sweeps.find(s => s.p === p && s.k === k);
        if (!sw) return t >= tH ? 'H' : 'P';
        if (t < sw.t0) return 'P';
        if (sw === swE && t >= tE1) return 'E';
        return t < sw.t1 ? 'R' : 'K';
      }).join(''),
    };
  }
  // a check's state: P pending, T/t test (two cels), W the white cel of a pass, K pass, F/f fail, R/r retry, S skip
  function chk(u, k, t) {
    let s = 'P',
      te = 0;
    for (const [tt, v] of ev[u][k])
      if (tt <= t) {
        s = v;
        te = tt;
      }
    if (s === 'K' && t - te < AF) return 'W';
    if (s === 'T' || s === 'R') return flip(t - te, 12) ? s : s.toLowerCase();
    if (s === 'F') return flip(t - te, 8) ? 'F' : 'f';
    return s;
  }
  function unitSt(u, t) {
    let f;
    if (u === fu && t >= tOff) f = 'off';
    else if (u === fu && t >= tF1) f = flip(t - tF1, 5) ? 'fault' : 'faulb';
    else if (t < U[u].t0) f = 'stby';
    else if (t < U[u].pe) f = 'post';
    else if (t < U[u].ss) f = 'ready';
    else if (t < U[u].se) f = 'test';
    else f = 'on';
    const offl = f === 'off',
      c = CHK.map((_, k) => {
        const s = chk(u, k, t);
        return offl && s === 'f' ? 'F' : s;
      }).join(''),
      st = offl ? (t - tOff > 1.2 || flip(t - tOff, 5) ? 'S' : 's') : '';
    return { f, c, s: st, key: f + c + st };
  }
  const hex = v => v.toString(16).toUpperCase().padStart(4, '0'),
    adr = (c, b) => ((c * NB + b) * 0x20) & 0xffff;
  function readAt(t, m, id) {
    let errs = 0;
    for (const [c, tt] of eT) if (t >= tt) errs += fc.get(c);
    const mapped = t >= tMap;
    let addr = '0000',
      ak = 'w',
      l1 = ['DATA  R-  W-', 'a'];
    if (id === 'fault' || id === 'map') {
      addr = hex(adr(c1, fb));
      ak = 'r';
      l1 = [`FAIL B${fb}  EXP ${xp}  READ ${1 - xp}`, 'r'];
    } else if (m.last) {
      const { sw, hi, i } = m.last,
        el = MARCH[sw.k];
      addr = hex(adr(at(sw, Math.max(0, hi - 1)), (i * 3 + sw.k) % NB));
      l1 = [`DATA  R${el.r ?? '-'}  W${el.w ?? '-'}  // M${sw.k}`, 'a'];
    }
    const l2 = [`BANKS ${mapped ? NB - 1 : NB}/${NB}   ${mapped ? cap1 : cap0} KB`, mapped ? 'b' : 'a'],
      l3 = [`PASS ${t >= tR ? 2 : 1}   OPS ${m.ops.toLocaleString('en-US')}`, 'a'];
    return { errs, addr, ak, lines: [l1, l2, l3], key: [errs, addr, ak, l1[0], l2[0], l3[0]].join('|') };
  }
  // the giant words across the top of the grid: the step under way, or what the march is doing instead
  function wordsAt(t, ph, m) {
    const u = t - ph.t0,
      inv = u < 1.2 && flip(u, 5);
    switch (ph.id) {
      case 'post':
        return { tag: 'POST', txt: 'CPU · BUS · CLOCK · POWER', k: 'a', sub: ['MEMORY ARRAY', `${NB} BANKS × ${NC}`] };
      case 'march':
      case 'retest': {
        const sw = m.last ? m.last.sw : sweeps[0],
          el = MARCH[sw.k],
          err = sw === swE && t >= tE1;
        return {
          tag: 'M' + sw.k,
          txt: el.ops,
          d: el.d,
          k: err ? 'r' : 'a',
          sub: [`PASS ${sw.p} // ${sw.k + 1} OF 6`, `MARCH C− // ${el.n}N`],
        };
      }
      case 'fault':
        return { tag: 'HALT', txt: `EXPECT ${xp} / READ ${1 - xp}`, k: 'r', inv, sub: [`BANK ${fb}`, KN] };
      case 'map':
        return { tag: 'MAP', txt: `MAP OUT // BANK ${fb}`, k: 'b', sub: ['CAPACITY', `${cap0} → ${cap1} KB`] };
      case 'sub':
        return { tag: 'SUB', txt: 'CACHE · I/O', k: 'a', sub: ['UNIT CHECK', 'MAGI-1 · 2 · 3'] };
      case 'subfail':
        return { tag: 'ERR', txt: `${UN(fu)} ${CHK[fk][0]} FAIL`, k: 'r', inv, sub: ['RETRY', '1 OF 1'] };
      case 'offline':
        return { tag: 'OFF', txt: `${UN(fu)} OFFLINE`, k: 'r', sub: ['2 OF 3', 'OPERATIONAL'] };
      default:
        return {
          tag: 'END',
          txt: off ? 'COMPLETE // DEGRADED' : 'COMPLETE // NOMINAL',
          k: off ? 'b' : 'g',
          sub: ['MARCH C− 10N', 'VERIFIED'],
        };
    }
  }
  // the band's words per phase; it swaps solid ↔ outline at 2.5 a second for 1.2 s at each change, and holds solid
  // at the end
  function bandAt(t) {
    const ph = phase(t),
      u = t - ph.t0,
      done = ph.id === 'done',
      inv = done ? u > 1.2 || flip(u, 5) : ph.i > 0 && u < 1.2 && flip(u, 5),
      [jp, en, k, sub] = {
        post: ['起動時自己診断', 'POWER-ON SELF TEST', 'a', `ROUTINE ${prog} // MAGI-1 · 2 · 3`],
        march: ['記憶検査', 'MEMORY MARCH C−', 'a', `${NB} BANKS × ${NC} // ${cap0} KB // INTERLEAVED`],
        fault: ['記憶障害', `MEMORY FAULT // BANK ${fb}`, 'r', `${KN} // ${pad(bits, 4)} BIT ERRORS`],
        map: ['切離', `BANK ${fb} MAPPED OUT`, 'b', `CAPACITY ${cap0} → ${cap1} KB`],
        retest: ['再検査', 'RETEST // PASS 2', 'a', `${NB - 1} OF ${NB} BANKS // ${cap1} KB`],
        sub: ['装置検査', 'CACHE · I/O CHECK', 'a', `ROUTINE ${prog} // 3 UNITS`],
        subfail: ['装置異常', off ? `${UN(fu)} ${CHK[fk][0]} FAIL` : '', 'r', 'RETRY // 1 OF 1'],
        offline: ['切断', off ? `${UN(fu)} OFFLINE` : '', 'r', '2 OF 3 OPERATIONAL'],
        done: [
          '自己診断完了',
          off ? '2 OF 3 OPERATIONAL' : 'ALL SYSTEMS NOMINAL',
          off ? 'b' : 'g',
          off ? `${UN(fu)} OFFLINE // BANK ${fb} MAPPED OUT` : `BANK ${fb} MAPPED OUT // ${cap1} KB`,
        ],
      }[ph.id];
    return { id: ph.id, jp, en, k, sub, inv };
  }

  /* ---------- the board, laid out flat in board units ---------- */
  /* Landscape: the band across the top; the title spine down the left edge; the step words over the grid, which
     fills the width; under it the three unit columns, the march ladder and the readouts. Portrait: band, a title
     block, the words, the grid, the units in a row, then the ladder and the readouts side by side. */
  function geo(port, BW, BH) {
    const g = { port, BW, BH };
    if (!port) {
      const x0 = 186,
        wr = BW - x0,
        LH = clamp(BH * 0.4, 300, 410),
        ly = BH - LH,
        uw = 224,
        gap = 12,
        lx = x0 + 3 * (uw + gap) + 6;
      g.band = [0, 0, BW, 84];
      g.spine = [0, 100, 170, BH - 100];
      g.words = [x0, 100, wr, 86];
      g.grid = [x0, 200, wr, ly - 16 - 200];
      g.units = [0, 1, 2].map(i => [x0 + i * (uw + gap), ly, uw, LH]);
      g.ladder = [lx, ly, 360, LH];
      g.read = [lx + 376, ly, BW - lx - 376, LH];
    } else {
      const top = 318,
        R = BH - top - 32,
        gh = clamp(R * 0.25, 300, 400),
        uh = (R - gh) * 0.55,
        bh = R - gh - uh,
        uy = top + gh + 16,
        uw = (BW - 24) / 3,
        by = uy + uh + 16;
      g.band = [0, 0, BW, 96];
      g.title = [0, 112, BW, 92];
      g.words = [0, 218, BW, 84];
      g.grid = [0, top, BW, gh];
      g.units = [0, 1, 2].map(i => [i * (uw + 12), uy, uw, uh]);
      g.ladder = [0, by, BW * 0.56 - 8, bh];
      g.read = [BW * 0.56 + 8, by, BW * 0.44 - 8, bh];
    }
    g.clk = port ? 0 : 320; // the band's clock
    const [x, y, w, h] = g.grid;
    g.th1 = port ? 30 : 26; // the address header
    g.th2 = 14; // the row of front markers
    g.lw = port ? 66 : 76; // bank labels
    g.sw = port ? 0 : 70; // bank states
    g.cx0 = x + g.lw;
    g.cw = w - g.lw - (g.sw || 8);
    g.px = g.cw / NC;
    g.cy0 = y + g.th1 + g.th2 + 2;
    g.ch = y + h - 8 - g.cy0;
    g.py = g.ch / NB;
    return g;
  }

  /* ---------- the static parts: title, the grid's frame and address header ---------- */
  function drawStatic(g) {
    FR(0, 0, g.BW, g.BH, '#000');
    if (g.port) titleBlock(g.title);
    else spine(g.spine);
    const [x, y, w, h] = g.grid;
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.75), 2);
    FR(x, y, w, g.th1, A('a'));
    Tf('BANK', x + g.lw / 2, y + g.th1 * 0.56, fb9, g.lw - 14, g.th1 * 0.56, '#000', 'center', 'middle', 0.9);
    if (g.sw)
      Tf('STATE', x + w - g.sw / 2, y + g.th1 * 0.56, fb9, g.sw - 14, g.th1 * 0.56, '#000', 'center', 'middle', 0.9);
    const hf = FB(Math.min(g.th1 * 0.56, g.px * 8 * 0.3), 900);
    for (let c = 0; c < NC; c += 8) {
      const xx = g.cx0 + c * g.px;
      FR(xx, y + 4, 2, g.th1 - 8, '#000');
      T(hex(adr(c, 0)), xx + 7, y + g.th1 * 0.56, hf, '#000', 'left', 'middle');
    }
    if (!g.sw) return;
    // landscape: the array's name along the header's last stretch
    const xx = g.cx0 + 32 * g.px + g.px * 2.2;
    T('記憶配列 MEMORY ARRAY', xx, y + g.th1 * 0.56, FB(g.th1 * 0.46, 900), '#000', 'left', 'middle');
  }
  // landscape title: a solid spine, 自己診断 stacked and knocked out, the English rotated up its right edge
  function spine([x, y, w, h]) {
    FR(x, y, w, h, A('a'));
    const kz = Math.min(w * 0.7, (h - 150) / 4.4),
      cx = x + w * 0.41;
    [...'自己診断'].forEach((ch, i) => T(ch, cx, y + 22 + kz * (0.5 + i * 1.08), FM(kz), '#000', 'center', 'middle'));
    X.save();
    X.translate(x + w - 18, y + h - 102);
    X.rotate(-Math.PI / 2);
    Tf(`MAGI SELF-DIAGNOSTIC // ROUTINE ${prog}`, 0, 0, fb9, h - 140, 25, '#000', 'left', 'middle', 0.88);
    X.restore();
    stripes(x + 10, y + h - 88, w - 20, 34, '#000', 12, 0);
    Tf(`DIAG-${prog}`, x + w / 2, y + h - 30, fb9, w - 24, 34, '#000', 'center', 'middle', 0.9);
  }
  function titleBlock([x, y, w, h]) {
    FR(x, y, w, h, A('a'));
    const jw = Tf('自己診断', x + 16, y + h * 0.54, fm9, w * 0.4, h * 0.74, '#000', 'left', 'middle'),
      ex = x + 16 + jw + 22,
      ew = x + w - 96 - ex;
    Tf('MAGI SELF-DIAGNOSTIC', ex, y + h * 0.38, fb9, ew, h * 0.42, '#000', 'left', 'middle', 0.86);
    Tf(`ROUTINE ${prog} // 3 UNITS // ${NB} BANKS`, ex, y + h * 0.77, fc7, ew, h * 0.24, '#000', 'left', 'middle');
    stripes(x + w - 84, y + 10, 72, h - 20, '#000', 12, 0);
  }

  /* ---------- the parts drawn again when what they show changes ---------- */
  function bandPaint(g, s) {
    const [x, y, w, h] = g.band,
      c = s.inv ? '#000' : A(s.k),
      lc = s.inv ? A(s.k) : '#000',
      lw = g.port ? 128 : 150,
      bx = x + 12,
      by = y + 12,
      bh = h - 24;
    FR(x, y, w, h, s.inv ? A(s.k) : '#000');
    FR(x, y, w, 3, A(s.k));
    FR(x, y + h - 3, w, 3, A(s.k));
    FR(bx, by, lw, bh, lc === '#000' ? A(s.k) : '#000');
    Tf('STATUS', bx + lw / 2, by + bh * 0.32, fb9, lw * 0.8, bh * 0.36, lc, 'center', 'middle', 0.9);
    Tf('状態', bx + lw / 2, by + bh * 0.73, fm9, lw * 0.8, bh * 0.4, lc, 'center', 'middle');
    const px = bx + lw + 22,
      subW = g.port ? 0 : 280,
      right = x + w - g.clk,
      jw = Tf(s.jp, px, y + h * 0.53, fm9, w * (g.port ? 0.3 : 0.24), h * 0.6, c, 'left', 'middle'),
      ex = px + jw + 22;
    Tf(s.en, ex, y + h * 0.54, fb9, right - subW - 24 - ex, h * 0.5, c, 'left', 'middle', 0.86);
    if (!subW) return;
    FR(right - subW - 6, y + 16, 2, h - 32, c);
    Tf(s.sub, right - 18, y + h * 0.54, fc7, subW - 36, h * 0.26, c, 'right', 'middle');
    FR(right, y + 16, 2, h - 32, c);
  }
  // the band's elapsed clock (landscape): minutes, seconds and anime frames, on twos
  function clockPaint(g, s, f) {
    const [x, y, w, h] = g.band,
      cx = x + w - g.clk + 4,
      c = s.inv ? '#000' : A(s.k),
      clk = `${pad(Math.floor(f / 1440) % 60)}:${pad(Math.floor(f / 24) % 60)}:${pad(f % 24)}`;
    FR(cx, y + 3, g.clk - 4, h - 6, s.inv ? A(s.k) : '#000');
    Tf('経過', cx + 14, y + h * 0.37, fm9, 64, h * 0.3, c, 'left', 'middle');
    Tf('ELAPSED', cx + 14, y + h * 0.7, fb9, 64, h * 0.2, c, 'left', 'middle', 0.86);
    seg7(clk, x + w - 18, y + h * 0.24, h * 0.52, c, s.inv ? 'rgba(0,0,0,.12)' : A(s.k, 0.1), 'right');
  }
  // the band's run past the board's ends, off the screen: its fill, its rules and a hazard block each side
  function bandRuns(g, s, rv) {
    const [x, y, w, h] = g.band,
      run = 5000,
      fill = s.inv ? A(s.k) : '#000',
      ink = s.inv ? '#000' : A(s.k),
      side = x0 => {
        FR(x0, y, run, h, fill);
        FR(x0, y, run, 3, A(s.k));
        FR(x0, y + h - 3, run, 3, A(s.k));
      };
    side(x - run);
    stripes(x - 300, y + 12, 260, h - 24, ink, 16, 0);
    if (rv < 1) return;
    side(x + w);
    stripes(x + w + 40, y + 12, 260, h - 24, ink, 16, 0);
  }
  function wordsPaint(g, s) {
    const [x, y, w, h] = g.words,
      c = s.inv ? '#000' : A(s.k),
      tw = h * 1.45,
      th = h - 14,
      sw = g.port ? w * 0.24 : w * 0.17;
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    if (s.inv) FR(x, y, w, h, A(s.k));
    FR(x, y + h - 6, w, 6, s.inv ? '#000' : A(s.k));
    FR(x, y + 2, tw, th, s.inv ? '#000' : A(s.k));
    Tf(
      s.tag,
      x + tw / 2,
      y + 2 + th / 2 + 1,
      fb9,
      tw * 0.84,
      th * 0.66,
      s.inv ? A(s.k) : '#000',
      'center',
      'middle',
      0.9
    );
    let ax = x + tw + 18;
    if (s.d !== undefined) {
      arrow(ax + th * 0.22, y + 2 + th / 2, th * 0.86, s.d, c);
      ax += th * 0.44 + 20;
    }
    const sx = x + w - sw;
    Tf(s.txt, ax, y + 2 + th * 0.55, fb9, sx - 20 - ax, th * 1.04, c, 'left', 'middle', 0.84);
    FR(sx - 6, y + 8, 2, th - 10, c);
    Tf(s.sub[0], sx + 8, y + 2 + th * 0.3, fb9, sw - 12, th * 0.34, c, 'left', 'middle', 0.9);
    Tf(s.sub[1], sx + 8, y + 2 + th * 0.74, fc7, sw - 12, th * 0.3, c, 'left', 'middle');
  }
  // one address of the grid: its marker (a white wedge while the march is on it) and its cell in every bank
  function colPaint(g, c, s) {
    const x = g.cx0 + c * g.px,
      y = g.grid[1] + g.th1,
      px = g.px,
      py = g.py,
      cxm = x + px / 2,
      ix = Math.max(1.5, px * 0.13),
      iy = Math.max(1.5, py * 0.13),
      cw = px - ix * 2,
      chh = py - iy * 2;
    FR(x, y, px, g.cy0 + NB * py - y, '#000');
    if (s[NB] === 'm') {
      X.fillStyle = A('w');
      X.beginPath();
      X.moveTo(cxm - px * 0.34, y + 2);
      X.lineTo(cxm + px * 0.34, y + 2);
      X.lineTo(cxm, y + g.th2 - 1);
      X.closePath();
      X.fill();
    } else FR(cxm - 0.75, y + 2, 1.5, c % 8 ? g.th2 * 0.3 : g.th2 * 0.7, A('a', c % 8 ? 0.4 : 0.8));
    X.beginPath();
    for (let b = 0; b < NB; b++)
      if (s[b] === '0') X.rect(x + ix + 0.75, g.cy0 + b * py + iy + 0.75, cw - 1.5, chh - 1.5);
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1.5;
    X.stroke();
    for (let b = 0; b < NB; b++) {
      const ch = s[b],
        cx = x + ix,
        cy = g.cy0 + b * py + iy;
      if (ch === '1') FR(cx, cy, cw, chh, A('a'));
      else if (ch === 'w') FR(cx, cy, cw, chh, A('w'));
      else if (ch === 'E') FR(cx, cy, cw, chh, A('r'));
      else if (ch === 'e') SR(cx + 1, cy + 1, cw - 2, chh - 2, A('r'), 2);
      else if (ch === 'g') {
        SR(cx + 0.75, cy + 0.75, cw - 1.5, chh - 1.5, A('g'), 1.5);
        FR(cx + cw * 0.3, cy + chh * 0.3, cw * 0.4, chh * 0.4, A('g'));
      } else if (ch === 'x') stripes(x, g.cy0 + b * py, px, py, A('r', 0.38), 5, -x);
    }
  }
  const BST = {
    idle: ['—', 'a', 0, 0.5],
    run: ['RUN', 'b', 0],
    err: ['ERR', 'r', 1],
    erb: ['ERR', 'r', 0],
    map: ['OFF', 'r', 0],
    ok: ['OK', 'g', 0],
  };
  function bankPaint(g, b, st) {
    const y = g.cy0 + b * g.py,
      h = g.py,
      lx = g.grid[0] + 8,
      lw = g.lw - 16,
      by = y + h * 0.12,
      bh = h * 0.76,
      k = st === 'idle' || st === 'run' ? 'a' : BST[st][1],
      solid = st === 'err';
    FR(lx - 2, y, lw + 4, h, '#000');
    if (st === 'map') stripes(lx, by, lw, bh, A('r', 0.4), 6, 0);
    if (solid) FR(lx, by, lw, bh, A('r'));
    else SR(lx + 0.75, by + 0.75, lw - 1.5, bh - 1.5, A(k, st === 'idle' ? 0.6 : 1), 1.5);
    Tf('B' + b, lx + lw / 2, by + bh / 2 + 1, fb9, lw * 0.7, bh * 0.72, solid ? '#000' : A(k), 'center', 'middle', 0.9);
    if (!g.sw) return;
    const [word, kk, sol, al = 1] = BST[st],
      sx = g.cx0 + g.cw + 8,
      sw = g.sw - 16;
    FR(sx - 2, y, sw + 4, h, '#000');
    if (sol) FR(sx, by, sw, bh, A(kk));
    else SR(sx + 0.75, by + 0.75, sw - 1.5, bh - 1.5, A(kk, al), 1.5);
    T(
      word,
      sx + sw / 2,
      by + bh / 2 + 1,
      fb9(fitK('ERR', fb9, sw * 0.7, bh * 0.62, 0.9)),
      sol ? '#000' : A(kk, al),
      'center',
      'middle',
      0.9
    );
  }
  const CST = {
      P: ['PENDING', 'a', 0, 0.5],
      T: ['TEST', 'b', 1],
      t: ['TEST', 'b', 0],
      W: ['PASS', 'w', 1],
      K: ['PASS', 'g', 0],
      F: ['FAIL', 'r', 1],
      f: ['FAIL', 'r', 0],
      R: ['RETRY', 'b', 1],
      r: ['RETRY', 'b', 0],
      S: ['SKIP', 'a', 0, 0.5],
    },
    FOOT = {
      stby: ['STANDBY', '待機', 'a', 0],
      post: ['SELF TEST', '検査中', 'b', 0],
      ready: ['READY', '準備完了', 'a', 0],
      test: ['TESTING', '検査中', 'b', 0],
      on: ['ONLINE', '稼働', 'g', 1],
      fault: ['FAULT', '異常', 'r', 1],
      faulb: ['FAULT', '異常', 'r', 0],
      off: ['OFFLINE', '切断', 'r', 1],
    };
  // a MAGI unit's column: its name block, six checks, its state at the foot; off-line, hatched under a stamp
  function unitPaint(g, u, s) {
    const [x, y, w, h] = g.units[u],
      offl = s.f === 'off',
      hk = offl ? 'r' : 'a',
      hh = clamp(h * 0.19, 54, 92),
      fh = clamp(h * 0.11, 32, 52),
      ry0 = y + hh + 6,
      rh = (h - hh - fh - 18) / 6,
      [nm, no, jp] = UNITS[u],
      sw = w * 0.34,
      sx = x + w - 8 - sw,
      sh = rh * 0.64,
      wf = fb9(fitK('PENDING', fb9, sw * 0.84, sh * 0.62, 0.86));
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A(hk, 0.8), 2);
    FR(x, y, w, hh, A(hk));
    Tf(no, x + w - 10, y + hh * 0.56, fb9, w * 0.24, hh * 1.0, '#000', 'right', 'middle');
    Tf(nm, x + 10, y + hh * 0.36, fb9, w * 0.66, hh * 0.4, '#000', 'left', 'middle', 0.9);
    Tf(jp, x + 10, y + hh * 0.76, fm9, w * 0.6, hh * 0.27, '#000', 'left', 'middle');
    CHK.forEach(([en, jj], k) => {
      const ry = ry0 + k * rh,
        st = s.c[k],
        [word, kk, solid, al = 1] = CST[st],
        sy = ry + rh * 0.18;
      if (k) FR(x + 8, ry, w - 16, 1, A('a', 0.3));
      Tf(en, x + 10, ry + rh * 0.36, fb9, w * 0.27, rh * 0.4, A('a'), 'left', 'middle', 0.92);
      Tf(jj, x + 10, ry + rh * 0.74, fm9, w * 0.3, rh * 0.25, A('a', 0.7), 'left', 'middle');
      const fail = st === 'F' || st === 'f',
        v = fail ? fval : st === 'K' || st === 'W' ? vals[u][k] : st === 'R' || st === 'r' ? '----' : '';
      if (v) Tf(v, sx - 7, ry + rh * 0.52, fc7, sx - 7 - (x + w * 0.3), rh * 0.4, A(fail ? 'r' : 'w', 0.9), 'right');
      if (solid) FR(sx, sy, sw, sh, A(kk));
      else SR(sx + 0.75, sy + 0.75, sw - 1.5, sh - 1.5, A(kk, al), 1.5);
      T(word, sx + sw / 2, sy + sh / 2 + 1, wf, solid ? '#000' : A(kk, al), 'center', 'middle', 0.86);
    });
    const [fw, fj, k2, fsol] = FOOT[s.f],
      fy = y + h - fh - 8,
      fx = x + 8,
      fW = w - 16,
      fcl = fsol ? '#000' : A(k2);
    if (fsol) FR(fx, fy, fW, fh, A(k2));
    else SR(fx + 0.75, fy + 0.75, fW - 1.5, fh - 1.5, A(k2), 2);
    const ww = Tf(fw, fx + 10, fy + fh / 2 + 1, fb9, fW * 0.62, fh * 0.6, fcl, 'left', 'middle', 0.88);
    Tf(fj, fx + fW - 10, fy + fh / 2 + 1, fm9, fW - ww - 30, fh * 0.56, fcl, 'right', 'middle');
    if (!offl) return;
    stripes(x + 4, ry0, w - 8, rh * 6, A('r', 0.24), 10, 0);
    const inv = s.s === 'S',
      pw = w * 0.86,
      ph = Math.min(rh * 2, pw * 0.5),
      px = x + (w - pw) / 2,
      py = ry0 + rh * 3 - ph / 2,
      c = inv ? '#000' : A('r');
    FR(px, py, pw, ph, inv ? A('r') : '#000');
    SR(px + 1.5, py + 1.5, pw - 3, ph - 3, A('r'), 3);
    SR(px + 8, py + 8, pw - 16, ph - 16, c, 1.5);
    Tf('切断', px + pw / 2, py + ph * 0.38, fm9, pw * 0.7, ph * 0.42, c, 'center', 'middle');
    Tf('OFFLINE', px + pw / 2, py + ph * 0.74, fb9, pw * 0.76, ph * 0.28, c, 'center', 'middle', 0.86);
  }
  const LST = {
    P: ['—', 'a', 0, 0.5],
    R: ['RUN', 'b', 1],
    K: ['OK', 'g', 0],
    E: ['ERR', 'r', 1],
    H: ['HALT', 'r', 0, 0.6],
  };
  // the six elements of March C−, the one under way solid
  function ladderPaint(g, Ls) {
    const [x, y, w, h] = g.ladder,
      hh = clamp(h * 0.13, 32, 50),
      rh = (h - hh - 14) / 6,
      sw = w * 0.2,
      sx = x + w - 8 - sw;
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
    FR(x, y, w, hh, A('a'));
    const a1 = Tf('MARCH C−', x + 10, y + hh * 0.54, fb9, w * 0.4, hh * 0.62, '#000', 'left', 'middle', 0.9);
    Tf('検査手順', x + 10 + a1 + 12, y + hh * 0.54, fm9, w * 0.25, hh * 0.5, '#000', 'left', 'middle');
    Tf(`PASS ${Ls.p}`, x + w - 10, y + hh * 0.54, fb9, w * 0.22, hh * 0.6, '#000', 'right', 'middle', 0.9);
    MARCH.forEach((el, k) => {
      const ry = y + hh + 8 + k * rh,
        st = Ls.s[k],
        [word, kk, solid, al = 1] = LST[st],
        run = st === 'R' || st === 'E',
        tx = x + 8,
        th = rh * 0.72,
        tw = Math.min(rh * 1.3, w * 0.15),
        ty = ry + rh * 0.14,
        ink = st === 'P' ? A('a', 0.7) : st === 'E' || st === 'H' ? A('r', st === 'H' ? 0.7 : 1) : A('a');
      if (k) FR(x + 8, ry, w - 16, 1, A('a', 0.25));
      if (run) FR(tx, ty, tw, th, A(st === 'E' ? 'r' : 'a'));
      else SR(tx + 0.75, ty + 0.75, tw - 1.5, th - 1.5, ink, 1.5);
      Tf('M' + k, tx + tw / 2, ty + th / 2 + 1, fb9, tw * 0.78, th * 0.66, run ? '#000' : ink, 'center', 'middle', 0.9);
      arrow(tx + tw + 10 + th * 0.2, ry + rh / 2, th * 0.84, el.d, ink);
      const ox = tx + tw + 20 + th * 0.4,
        nW = Tf(el.n + 'N', sx - 10, ry + rh / 2 + 1, fc7, w * 0.08, rh * 0.4, A('a', 0.7), 'right', 'middle');
      Tf(el.ops, ox, ry + rh / 2 + 1, fb9, sx - 20 - nW - ox, rh * 0.48, ink, 'left', 'middle', 0.86);
      if (solid) FR(sx, ty, sw, th, A(kk));
      else SR(sx + 0.75, ty + 0.75, sw - 1.5, th - 1.5, A(kk, al), 1.5);
      T(
        word,
        sx + sw / 2,
        ty + th / 2 + 1,
        fb9(fitK('HALT', fb9, sw * 0.76, th * 0.62, 0.88)),
        solid ? '#000' : A(kk, al),
        'center',
        'middle',
        0.88
      );
    });
  }
  // the error counter, the address and three lines of figures
  function readPaint(g, r) {
    const [x, y, w, h] = g.read,
      hh = clamp(h * 0.11, 28, 46),
      d1 = Math.min(h * 0.24, (w - 30) / 2.6),
      d2 = Math.min(h * 0.17, (w - 70) / 2.7),
      y2 = y + hh + 12 + d1 + 14,
      y3 = y2 + hh + 6 + d2 + 12,
      lh = (y + h - 8 - y3) / 3,
      ek = r.errs ? 'r' : 'a';
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
    FR(x, y, w, hh, A(ek));
    const a1 = Tf('ERRORS', x + 10, y + hh * 0.54, fb9, w * 0.38, hh * 0.62, '#000', 'left', 'middle', 0.9);
    Tf('誤り検出', x + 10 + a1 + 10, y + hh * 0.54, fm9, w * 0.3, hh * 0.5, '#000', 'left', 'middle');
    Tf('BITS', x + w - 10, y + hh * 0.54, fb9, w * 0.16, hh * 0.5, '#000', 'right', 'middle', 0.9);
    seg7(pad(Math.min(r.errs, 9999), 4), x + w - 14, y + hh + 12, d1, A(r.errs ? 'r' : 'w'), A('a', 0.1), 'right');
    FR(x + 8, y2, w - 16, 2, A('a', 0.6));
    const a2 = Tf('ADDRESS', x + 10, y2 + hh * 0.56, fb9, w * 0.38, hh * 0.56, A('a'), 'left', 'middle', 0.9);
    Tf('番地', x + 10 + a2 + 10, y2 + hh * 0.56, fm9, w * 0.2, hh * 0.5, A('a', 0.85), 'left', 'middle');
    const dw = seg7(r.addr, x + w - 14, y2 + hh + 6, d2, A(r.ak), A('a', 0.1), 'right');
    T('0x', x + w - 14 - dw - 10, y2 + hh + 6 + d2, FB(d2 * 0.42, 900), A('a'), 'right', 'alphabetic');
    r.lines.forEach(([s, k], i) => Tf(s, x + 12, y3 + lh * (i + 0.5), ftz, w - 24, lh * 0.78, A(k), 'left', 'middle'));
  }

  // 自己診断完了: a slanted plate over the grid, italic on top of the plane's own slant, swapping solid and outlined
  // at 2.5 Hz for its first 1.2 s and then holding solid
  const plates = new Map();
  function plate(g, kk, lt) {
    const u = lt - tEnd,
      inv = u > 1.2 || flip(u, 5),
      k = off ? 'b' : 'g',
      [gx, gy, gw, gh] = g.grid,
      w = gw * (g.port ? 0.94 : 0.72),
      h = Math.min(gh * 0.86, g.port ? 230 : 250),
      key = [inv, k, Math.round(w), Math.round(h), kk.toFixed(3), E.id, fontKey()].join('|'),
      paint = () => {
        const c = inv ? '#000' : A(k);
        FR(0, 0, w, h, inv ? A(k) : '#000');
        SR(3, 3, w - 6, h - 6, A(k), 6);
        SR(16, 16, w - 32, h - 32, c, 2.5);
        Tf('自己診断 完了', w / 2, h * 0.42, fm9, w * 0.84, h * 0.46, c, 'center', 'middle');
        const en = off ? `${UN(fu)} OFFLINE // 2 OF 3 OPERATIONAL` : 'ALL SYSTEMS NOMINAL';
        Tf(en, w / 2, h * 0.77, fb9, w * 0.84, h * 0.2, c, 'center', 'middle', 0.86);
      },
      // too large to be worth a picture in a close-up (the view magnifies the screen): drawn directly (at the whole
      // screen the plate is past CHIP on a large screen, and stays a picture)
      big = zoomed() && (w * kk > CHIP || h * kk > CHIP);
    let cv = big ? null : plates.get(key);
    if (!cv && !big) {
      cv = document.createElement('canvas');
      paintInto(cv, w, h, kk, null, paint);
      plates.set(key, cv);
      if (plates.size > 8) plates.delete(plates.keys().next().value);
    }
    X.save();
    X.translate(gx + gw / 2, gy + gh / 2);
    X.transform(1, 0, -0.2, 1, 0, 0);
    if (cv) X.drawImage(cv, -w / 2, -h / 2, w, h);
    else {
      X.translate(-w / 2, -h / 2);
      paint();
    }
    X.restore();
  }

  /* ---------- layers ---------- */
  // the plane beyond the board: a field of faint plus marks, out to the screen's edges, drawn once a size (and a
  // view: keyed on the transform's scale and offset, as the canvas may hold part of the screen)
  const bgL = { c: null, key: '' };
  function background(pl, size) {
    const cv = X.canvas,
      m = X.getTransform(),
      key = size + '|' + devKey(m);
    if (bgL.key !== key) {
      bgL.key = key;
      bgL.c = bgL.c || document.createElement('canvas');
      bgL.c.width = cv.width;
      bgL.c.height = cv.height;
      const o = bgL.c.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.fillStyle = '#000';
        o.fillRect(0, 0, cv.width, cv.height);
        o.setTransform(m);
        o.transform(...pl.M);
        const { BW, BH } = pl;
        X.lineWidth = 2;
        for (const [st, r, al] of [
          [100, 6, 0.14],
          [400, 16, 0.32],
        ]) {
          X.strokeStyle = A('a', al);
          X.beginPath();
          for (let x = -2400; x <= BW + 2400; x += st)
            for (let y = -1600; y <= BH + 1600; y += st) {
              X.moveTo(x - r, y);
              X.lineTo(x + r, y);
              X.moveTo(x, y - r);
              X.lineTo(x, y + r);
            }
          X.stroke();
        }
      } finally {
        back();
      }
    }
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.drawImage(bgL.c, 0, 0);
    X.restore();
  }

  /* The board is kept as a picture at kk device pixels a unit, repainted part by part as what they show changes. Only
     the part of it on the canvas is kept, [u0, v0, uw, vh] in board units on whole device pixels from its corner: all
     of it, unless the canvas holds part of the screen, magnified (core/canvas.js), when a new view repaints it. The
     board is drawn at the root transform VM, the screen's or a preview's. */
  const board = { c: document.createElement('canvas'), size: '', ck: {}, g: null };
  function onCanvas(pl, kk) {
    const span = (o, n, len) => {
        const a = Math.max(0, Math.floor(-o)) / kk,
          b = Math.min(len, Math.ceil(n - o) / kk);
        return b > a ? [a, b - a] : [0, 0];
      },
      [u0, uw] = span(VM[0] * pl.M[4] + VM[4], X.canvas.width, pl.BW),
      [v0, vh] = span(VM[3] * pl.M[5] + VM[5], X.canvas.height, pl.BH);
    return [u0, v0, uw, vh];
  }
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur,
    cam: null,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      UNITS.forEach((_, u) =>
        CHK.forEach((_, k) =>
          ev[u][k].forEach(([tt, s], j) =>
            once(`u${u}${k}${j}`, lt >= tt && s !== 'S', () =>
              s === 'K' ? chatS('tick') : s === 'F' ? sfx('ng') : chatS('relay')
            )
          )
        )
      );
      sweeps.forEach((sw, j) => once('s' + j, lt >= sw.t0, () => chatS('stepper')));
      for (const [c, tt] of eT) once('e' + c, lt >= tt, () => chatS('punch'));
      once('halt', lt >= tH, () => sfx('ng'));
      once('map', lt >= tMap, () => sfx('tape'));
      once('mapd', lt >= tMapE, () => sfx('lock'));
      if (off) once('off', lt >= tOff, () => sfx('lock'));
      once('end', lt >= tEnd, () => sfx('ok'));

      const cvs = X.canvas,
        pl = plane(),
        size = `${cvs.width}x${cvs.height}/${W}x${H}/${E.id}/${fontKey()}`,
        kk = pl.s * VM[0],
        part = onCanvas(pl, kk),
        bk = [size, kk, ...part].join('|');
      if (board.size !== bk) {
        board.g = geo(pl.port, pl.BW, pl.BH);
        board.ck = {};
      }
      const g = board.g,
        m = mem(lt),
        ph = phase(lt),
        bs = bandAt(lt),
        ws = wordsAt(lt, ph, m),
        Ls = ladderSt(lt),
        rd = readAt(lt, m, ph.id),
        cu = m.cur;
      background(pl, size);
      paintInto(board.c, g.BW, g.BH, kk, part, () => {
        if (board.size !== bk) {
          drawStatic(g);
          board.size = bk;
        }
        dirty('band', `${bs.id}|${bs.inv}`, () => bandPaint(g, bs));
        if (g.clk) {
          const f = Math.floor(lt * 12) * 2;
          dirty('clk', `${bs.id}|${bs.inv}|${f}`, () => clockPaint(g, bs, f));
        }
        dirty('words', `${ws.tag}|${ws.txt}|${ws.k}|${!!ws.inv}|${ws.sub.join('|')}`, () => wordsPaint(g, ws));
        for (let c = 0; c < NC; c++) {
          let s = '';
          for (let b = 0; b < NB; b++) s += cellCh(b, c, lt, m);
          s += cu && head(cu, c) ? 'm' : '-';
          dirty('c' + c, s, () => colPaint(g, c, s));
        }
        for (let b = 0; b < NB; b++) {
          const s = bankSt(b, lt);
          dirty('b' + b, s, () => bankPaint(g, b, s));
        }
        for (let u = 0; u < 3; u++) {
          const s = unitSt(u, lt);
          dirty('u' + u, s.key, () => unitPaint(g, u, s));
        }
        dirty('lad', Ls.p + Ls.s, () => ladderPaint(g, Ls));
        dirty('rd', rd.key, () => readPaint(g, rd));
      });
      X.save();
      X.transform(...pl.M);
      // the board prints in from the left, in six steps on twos
      const rv = Math.min(1, Math.floor(lt * 12) / 6);
      bandRuns(g, bs, rv);
      if (rv < 1) {
        X.save();
        X.beginPath();
        X.rect(-4, -4, (g.BW + 8) * rv, g.BH + 8);
        X.clip();
        if (part[2] && part[3]) X.drawImage(board.c, ...part);
        X.restore();
      } else {
        if (part[2] && part[3]) X.drawImage(board.c, ...part);
        // the faulty bank's row, outlined red at 2.5 a second until it is mapped out
        if (lt >= tE1 && lt < tMapE && flip(lt - tE1, 5)) {
          X.strokeStyle = A('r');
          X.lineWidth = 3;
          X.strokeRect(g.cx0 - 3, g.cy0 + fb * g.py - 1, g.cw + 6, g.py + 2);
        }
        if (lt >= tEnd) plate(g, kk, lt);
      }
      X.restore();
    },
  });
});
