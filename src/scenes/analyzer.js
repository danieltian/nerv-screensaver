import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Logic analyzer (論理解析): an original diagnostic screen in the 1995 monitors' vocabulary, not drawn after a
   reference shot. Laid out as a poster (layout L, 2026-12-11):
   - the title band across the top third: a black field in a spectrum-gradient frame (the self-destruct reference's
     gradient frames), 論理解析 in giant Mincho, LOGIC ANALYZER in giant condensed caps, the instrument's particulars
     and a row of channel lamps; the slim status line is set into the band's foot (the state tag, what is happening,
     the sample count). The frame turns white for three cels when the trigger fires, green at the end, red on a
     timing violation;
   - below it, in a row: the 16-channel timing diagram (CLK, ADDR0–7, DATA0–3, /RD, /WR, IRQ as square-wave traces,
     the decoded ADDR and DATA buses as hex lanes, the time ruler with the trigger mark T, cursors A and B with their
     readout), the protocol decode (time, address, data, R/W per bus cycle, and a ×16 zoom of the point in question
     under it) and the trigger panel (state, condition, sample rate, depth, pre-trigger, buffer fill).
   The arc: armed and waiting for the trigger (lamps flicker, the trace area waits); the trigger fires on a write to
   the trigger address and the capture fills the buffer left to right on twos; the decode resolves cycle by cycle;
   a glitch search sweeps the capture and finds a glitch of a few ns on one channel, boxed and zoomed. It ends on
   解析完了 CAPTURE DECODED (the glitch filtered), or (?v=violation|decoded pins it) on タイミング違反 TIMING
   VIOLATION: the glitch's trailing edge comes too close before /WR rises, and that edge is boxed with its setup
   time measured. Everything is scheduled in the factory, so a frozen frame repeats.
   Portrait: the band, the timing diagram full width, then the decode and the trigger panel side by side.
   Frame cost: one board layer the size of the canvas, each part redrawn only when what it shows changes (the trace
   area on twos while the capture fills); the giant title is drawn once into it. */

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  P = 20, // the bus clock's period, ns
  NCLK = 32,
  TW = NCLK * P, // the window shown, ns
  NB = 10, // bus cycles in it, three clocks each
  CH = [
    'CLK',
    'ADDR0',
    'ADDR1',
    'ADDR2',
    'ADDR3',
    'ADDR4',
    'ADDR5',
    'ADDR6',
    'ADDR7',
    'DATA0',
    'DATA1',
    'DATA2',
    'DATA3',
    '/RD',
    '/WR',
    'IRQ',
  ],
  GRP = c => (c === 0 ? 'w' : c <= 8 ? 'a' : c <= 12 ? 'b' : c <= 14 ? 'g' : 'c'),
  NR = 18, // rows in the diagram: 16 channels and two bus lanes
  hex = (n, l = 2) => n.toString(16).toUpperCase().padStart(l, '0'),
  TSU = 8; // the bus's minimum data setup time before /WR rises, ns

// diagonal stripes of width s over a rectangle, as one clip and one fill
function hatch(x, y, w, h, c, s) {
  if (w <= 0 || h <= 0) return;
  X.save();
  X.beginPath();
  X.rect(x, y, w, h);
  X.clip();
  X.fillStyle = c;
  X.beginPath();
  for (let i = -h; i < w; i += s * 2) {
    X.moveTo(x + i, y + h);
    X.lineTo(x + i + s, y + h);
    X.lineTo(x + i + s + h, y);
    X.lineTo(x + i + h, y);
    X.closePath();
  }
  X.fill();
  X.restore();
}
/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). */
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
// draw into an offscreen canvas the size of the drawing target, with X, W and H pointing at it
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
// fonts fitted to a width and a height, memoised (measuring text is the dear part of fitting)
const FZ = new Map(),
  fz = (k, f) => {
    const key = k + '|' + E.id + '|' + fontKey();
    let v = FZ.get(key);
    if (v === undefined) {
      if (FZ.size > 4000) FZ.clear();
      FZ.set(key, (v = f()));
    }
    return v;
  },
  q1 = v => v.toFixed(1),
  fB = (s, mw, ms, w = 900, sx = 1) =>
    FB(
      fz(`B${w}|${s}|${q1(mw)}|${q1(ms)}|${sx}`, () => fit(s, z => FB(z, w), mw, ms, sx)),
      w
    ),
  fM = (s, mw, ms) => FM(fz(`M|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, z => FM(z), mw, ms))),
  fC = (s, mw, ms) =>
    FC(
      fz(`C|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, z => FC(z, 700), mw, ms)),
      700
    ),
  fT = (s, mw, ms) => FT(fz(`T|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, FT, mw, ms)));

EV('analyzer', { tv: 1.2, eoe: 1.0, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    // ?v=violation|decoded pins the ending for test captures
    pin = new URLSearchParams(location.search).get('v'),
    viol = pin === 'violation' || (pin !== 'decoded' && chance(0.4)),
    target = pick(['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3']),
    pod = pick(['A', 'B', 'C']),
    TA = ri(0x20, 0xef); // the trigger address

  /* ---------- the captured signals: an 8-bit bus doing ten read and write cycles ---------- */
  const kv = ri(3, 8), // the write cycle the violation (or the harmless glitch) sits in
    cyc = [];
  let a = (TA - ri(2, 9)) & 0xff;
  const a0 = a,
    d0 = ri(0, 15);
  for (let k = 0; k < NB; k++) {
    const s = P * (1 + 3 * k);
    a = k === 1 ? TA : chance(0.7) ? (a + 1) & 0xff : ri(0, 255);
    cyc.push({ k, s, w: k === 1 || k === kv || chance(0.45), a, d: ri(0, 15), f: s + P / 2 + 2, e: s + 2.5 * P + 2 });
  }
  const lv0 = CH.map((_, c) =>
      c >= 1 && c <= 8 ? (a0 >> (c - 1)) & 1 : c >= 9 && c <= 12 ? (d0 >> (c - 9)) & 1 : c === 13 || c === 14 ? 1 : 0
    ),
    ev = CH.map(() => []);
  for (let n = 0; n < NCLK; n++) ev[0].push([n * P, 1], [n * P + P / 2, 0]);
  for (const c of cyc) {
    for (let b = 0; b < 8; b++) ev[1 + b].push([c.s + 4, (c.a >> b) & 1]);
    const td = c.w ? c.s + 6 : c.s + 1.5 * P + 5;
    for (let b = 0; b < 4; b++) ev[9 + b].push([td, (c.d >> b) & 1]);
    ev[c.w ? 14 : 13].push([c.f, 0], [c.e, 1]);
  }
  const ki = ri(4, 6);
  ev[15].push([cyc[ki].s + 9, 1], [cyc[ki + 2].s + 9, 0]);
  const tr = ev.map((e, c) => {
    e.sort((p, q) => p[0] - q[0]);
    const out = [];
    let l = lv0[c];
    for (const [t, nl] of e)
      if (nl !== l) {
        out.push([t, nl]);
        l = nl;
      }
    return out;
  });
  const lvAt = (c, t) => {
    let l = lv0[c];
    for (const [tt, nl] of tr[c]) {
      if (tt > t) break;
      l = nl;
    }
    return l;
  };
  // the glitch: a pulse of 2–3.4 ns. In the violation its trailing edge lands tSU before /WR rises; otherwise it sits
  // well clear of any strobe and is filtered
  const cg = cyc[kv],
    gw = Math.round(rr(2.2, 3.4) * 10) / 10,
    tsu = Math.round(rr(1.8, 3.2) * 10) / 10,
    gc = viol ? 9 + ri(0, 3) : pick([9, 10, 11, 12, 15]),
    g1 = viol ? cg.e - tsu : cg.s + Math.round(rr(18, 24)),
    g0 = g1 - gw;
  {
    const l = lvAt(gc, g0);
    tr[gc].push([g0, 1 - l], [g1, l]);
    tr[gc].sort((p, q) => p[0] - q[0]);
  }
  const Ttr = cyc[1].f, // the trigger: /WR falling on the write to TA
    rel = t => {
      const v = Math.round(t - Ttr);
      return (v < 0 ? '-' : '+') + pad(Math.abs(v), 4);
    };

  /* ---------- the schedule ---------- */
  const tTrig = snap(rr(1.7, 2.3)),
    tFull = tTrig + snap(rr(2.1, 2.6)),
    tD0 = tFull + snap(0.35),
    RS = 5 * AF, // a decoded row every five anime frames
    tD1 = tD0 + NB * RS,
    tSc = tD1 + snap(0.25),
    tGf = tSc + snap(0.75),
    tEnd = tGf + snap(rr(1.3, 1.6)),
    dur = tEnd + 2.4;
  const fillNs = t => (t < tTrig ? 0 : Ttr + (TW - Ttr) * clamp((quant(t, 12) - tTrig) / (tFull - tTrig), 0, 1)),
    nDec = t => (t < tD0 ? 0 : Math.min(NB, Math.floor((t - tD0) / RS) + 1)),
    kGl = cyc.findIndex(c => g0 >= c.s && g0 < c.s + 3 * P);
  function phase(t) {
    if (t < tTrig) return 'arm';
    if (t < tFull) return 'cap';
    if (t < tD0) return 'full';
    if (t < tD1) return 'dec';
    if (t < tGf) return 'scan';
    if (t < tEnd) return 'glitch';
    return viol ? 'viol' : 'done';
  }
  const PH = {
    arm: ['待機', 'ARMED', 'a', 0],
    cap: ['取込', 'CAPTURE', 'b', 0],
    full: ['満杯', 'BUFFER FULL', 'b', 0],
    dec: ['解析', 'DECODE', 'b', 0],
    scan: ['走査', 'GLITCH SCAN', 'b', 0],
    glitch: ['検出', 'GLITCH FOUND', 'b', 0],
    done: ['解析完了', 'CAPTURE DECODED', 'g', 0],
    viol: ['タイミング違反', 'TIMING VIOLATION', 'r', 0],
  };
  const t0Of = p => ({ arm: 0, cap: tTrig, full: tFull, dec: tD0, scan: tD1, glitch: tGf, done: tEnd, viol: tEnd })[p];
  function message(p, t) {
    if (p === 'arm') return `WAITING FOR TRIGGER // ADDR = ${hex(TA)} & /WR FALLING`;
    if (p === 'cap')
      return `TRIGGERED AT ADDR ${hex(TA)} // SAMPLING 200 MS/s // ${pad(Math.floor((fillNs(t) / TW) * 100), 3)}%`;
    if (p === 'full') return `BUFFER FULL // 4096 SAMPLES // ${TW} ns SHOWN`;
    if (p === 'dec') return `DECODING BUS CYCLE ${pad(nDec(t))}/${NB} // 8-BIT BUS`;
    if (p === 'scan') return 'GLITCH SEARCH // PULSES UNDER 5 ns // CH 00–15';
    if (p === 'glitch') return `GLITCH ON ${CH[gc]} // ${gw.toFixed(1)} ns AT ${rel(g0)} ns`;
    if (p === 'done') return `${NB} CYCLES DECODED // ${CH[gc]} GLITCH FILTERED // TIMING OK`;
    return `tSU ${tsu.toFixed(1)} ns < ${TSU.toFixed(1)} ns MIN // ${CH[gc]} → /WR AT ${rel(g1)} ns`;
  }
  // the cursors (ns, or null) at a time
  function cursors(t) {
    const p = phase(t);
    if (p === 'arm') return [null, null];
    if (p === 'cap' || p === 'full') return [Ttr, null];
    if (p === 'dec') {
      const c = cyc[nDec(t) - 1];
      return [c.s, c.s + 3 * P];
    }
    if (p === 'scan') return [t < tSc ? cyc[NB - 1].s : null, null];
    if (p === 'viol') return [g1, cg.e];
    return [g0, g1];
  }
  // the glitch search's sweep, ns
  const scanNs = t => (t < tSc || t >= tGf ? null : g0 * clamp((quant(t, 12) - tSc) / (tGf - tSc - 2 * AF), 0, 1));

  /* ---------- layout ---------- */
  function geo(dw, dh, port) {
    const m = port ? 20 : 22,
      gap = port ? 12 : 14,
      g = { dw, dh, port, m, gap, hh: port ? 60 : 56 };
    if (!port) {
      const bh = dh * 0.31,
        y0 = m + bh + gap * 1.2,
        h = dh - m - y0,
        w0 = dw - m * 2 - gap * 2;
      g.band = [m, m, dw - m * 2, bh];
      g.dia = [m, y0, w0 * 0.575, h];
      g.dec = [m + w0 * 0.575 + gap, y0, w0 * 0.24, h];
      g.trg = [m + w0 * 0.815 + gap * 2, y0, w0 * 0.185, h];
    } else {
      const bh = dh * 0.19,
        y0 = m + bh + gap * 1.2,
        dh2 = (dh - m - y0) * (dh < 1500 ? 0.48 : 0.5),
        y1 = y0 + dh2 + gap,
        h1 = dh - m - y1,
        w0 = dw - m * 2 - gap;
      g.band = [m, m, dw - m * 2, bh];
      g.dia = [m, y0, dw - m * 2, dh2];
      g.dec = [m, y1, w0 * 0.56, h1];
      g.trg = [m + w0 * 0.56 + gap, y1, w0 * 0.44, h1];
    }
    // the band: frame thickness, the inner field, the status line at its foot
    const [bx, by, bw, bh] = g.band;
    g.ft = port ? 10 : 12;
    const ix = bx + g.ft + (port ? 14 : 20),
      iw = bw - (g.ft + (port ? 14 : 20)) * 2,
      iy = by + g.ft + (port ? 10 : 14),
      ih = bh - (g.ft + (port ? 10 : 14)) * 2;
    g.inner = [ix, iy, iw, ih];
    const lh = Math.min(ih * (port ? 0.2 : 0.2), 46);
    g.line = [ix, iy + ih - lh, iw, lh];
    // the timing diagram: header, ruler, name column, trace area
    const [x, y, w, h] = g.dia,
      nw = Math.min(w * 0.13, 120),
      rul = port ? 26 : 24;
    g.names = [x, y + g.hh + rul + 6, nw, h - g.hh - rul - 10];
    g.rul = [x + nw, y + g.hh + 6, w - nw - 4, rul];
    g.tr = [x + nw, y + g.hh + rul + 6, w - nw - 4, h - g.hh - rul - 10];
    g.rh = g.tr[3] / NR;
    g.curR = [x + w * 0.42, y + 6, w * 0.58 - 8, g.hh - 12];
    // the decode list, its table and the zoom under it
    const [cx, cy, cw, ch] = g.dec,
      ty = cy + g.hh + 4,
      zh = ch * (port ? (dh < 1500 ? 0.3 : 0.38) : 0.36);
    g.thead = [cx, ty, cw, 24];
    g.rowH = (ch - g.hh - 4 - 24 - zh - gap) / NB;
    g.row = k => [cx, ty + 26 + k * g.rowH, cw, g.rowH - 2];
    g.zm = [cx, cy + ch - zh, cw, zh];
    // the trigger panel
    const [tx, tyy, tw, th] = g.trg,
      t0 = tyy + g.hh + 6,
      tH = th - g.hh - 6;
    g.tst = [tx, t0, tw, tH * 0.17];
    g.cond = [tx, t0 + tH * 0.2, tw, tH * 0.21];
    g.par = [tx, t0 + tH * 0.44, tw, tH * 0.26];
    g.buf = [tx, t0 + tH * 0.73, tw, tH * 0.27];
    return g;
  }
  const xOf = (g, t) => g.tr[0] + (t / TW) * g.tr[2];

  /* ---------- the static board ---------- */
  function head(r, jp, en, sub, k = 'a', lim = 1) {
    const [x, y, w] = r,
      h = 56,
      sw = Math.min(w * 0.3, h * 1.6),
      tw = w * lim - sw - 14;
    FR(x, y, sw, h - 8, A(k));
    T(jp, x + sw / 2, y + (h - 8) * 0.52, fM(jp, sw * 0.86, (h - 8) * 0.62), '#000', 'center', 'middle');
    T(en, x + sw + 10, y + h * 0.3, fB(en, tw, h * 0.32, 900, 0.88), A(k), 'left', 'middle', 0.88);
    T(sub, x + sw + 10, y + h * 0.65, fC(sub, tw, h * 0.2), A(k, 0.8), 'left', 'middle');
    FR(x, y + h - 5, w, 2, A(k, 0.7));
  }
  function bandStatic(g) {
    const [ix, iy, iw, ih] = g.inner,
      [, ly] = g.line,
      j = '論理解析',
      e = 'LOGIC ANALYZER',
      sub1 = `MAGI SYSTEM DIAGNOSTIC // LA-16 // 16 CH × 4096 SAMPLES // 200 MS/s`,
      sub2 = `PROBE POD ${pod} // TARGET ${target} MEMORY BUS`;
    if (!g.port) {
      const top = iy,
        avail = ly - top - ih * 0.04,
        ks = Math.min(
          avail * 1.02,
          fit(j, z => FM(z, 900), iw * 0.5, 999)
        ),
        kw = MW(j, FM(ks, 900));
      T(j, ix - ks * 0.02, top + avail * 0.52, FM(ks, 900), A('a'), 'left', 'middle');
      const ex = ix + kw + iw * 0.025,
        ew = ix + iw - ex,
        ef = fB(e, ew, avail * 0.46, 900, 0.86);
      T(e, ex, top + avail * 0.27, ef, A('w'), 'left', 'middle', 0.86);
      const sf = fC(sub1, ew, avail * 0.1);
      T(sub1, ex, top + avail * 0.58, sf, A('a'), 'left', 'middle');
      T(sub2, ex, top + avail * 0.7, sf, A('a', 0.8), 'left', 'middle');
      g.leds = [ex, top + avail * 0.79, ew, avail * 0.2];
    } else {
      const avail = ly - iy - ih * 0.03,
        ks = Math.min(
          avail * 0.54,
          fit(j, z => FM(z, 900), iw, 999)
        ),
        kw = MW(j, FM(ks, 900));
      T(j, ix + (iw - kw) / 2, iy + avail * 0.29, FM(ks, 900), A('a'), 'left', 'middle');
      const ef = fB(e, iw, avail * 0.2, 900, 0.86);
      T(e, ix + iw / 2, iy + avail * 0.66, ef, A('w'), 'center', 'middle', 0.86);
      T(sub1, ix + iw / 2, iy + avail * 0.82, fC(sub1, iw, avail * 0.075), A('a'), 'center', 'middle');
      g.leds = [ix + iw * 0.15, iy + avail * 0.89, iw * 0.7, avail * 0.1];
    }
  }
  function diaStatic(g) {
    const [x, y, w, h] = g.dia;
    head(g.dia, 'タイミング', 'TIMING DIAGRAM', `16 CH // ${TW} ns WINDOW // 40 ns / DIV // 5 ns / SAMPLE`, 'a', 0.41);
    SR(x + 0.5, y + 56.5, w - 1, h - 57, A('a', 0.55), 1);
    // the channel names, with their lamps
    const [nx, ny, nw] = g.names,
      rh = g.rh,
      nf = fB('ADDR[7:0]', nw * 0.78, rh * 0.56, 800);
    for (let r = 0; r < NR; r++) {
      const yy = ny + r * rh,
        bus = r >= 16,
        k = bus ? (r === 16 ? 'a' : 'b') : GRP(r),
        nm = bus ? (r === 16 ? 'ADDR[7:0]' : 'DATA[3:0]') : CH[r];
      if (r % 2 === 0) FR(nx, yy, g.tr[0] + g.tr[2] - nx, rh, A('a', 0.05));
      T(nm, nx + nw * 0.22, yy + rh / 2, nf, A(k), 'left', 'middle');
    }
    // the ruler: a tick every 10 ns, a figure every 80 ns from the trigger, the trigger's T flag
    const [rx, ry, rw, rhh] = g.rul,
      tf = fT('+0000', (rw / 8) * 0.8, rhh * 0.42);
    X.strokeStyle = A('w', 0.7);
    X.lineWidth = 1;
    X.beginPath();
    for (let t = 0; t <= TW; t += 10) {
      const xx = rx + (t / TW) * rw,
        mj = t % 40 === 0;
      X.moveTo(xx, ry + rhh);
      X.lineTo(xx, ry + rhh - (mj ? rhh * 0.4 : rhh * 0.18));
    }
    X.moveTo(rx, ry + rhh);
    X.lineTo(rx + rw, ry + rhh);
    X.stroke();
    for (let v = -80; Ttr + v <= TW; v += 80) {
      const xx = rx + ((Ttr + v) / TW) * rw;
      if (xx < rx + rw * 0.04 || xx > rx + rw * 0.96 || v === 0) continue;
      T((v < 0 ? '' : '+') + v, xx, ry + rhh * 0.32, tf, A('w', 0.75), 'center', 'middle');
    }
    const tx = rx + (Ttr / TW) * rw;
    X.fillStyle = A('g');
    X.beginPath();
    X.moveTo(tx - rhh * 0.45, ry);
    X.lineTo(tx + rhh * 0.45, ry);
    X.lineTo(tx + rhh * 0.45, ry + rhh * 0.6);
    X.lineTo(tx, ry + rhh);
    X.lineTo(tx - rhh * 0.45, ry + rhh * 0.6);
    X.fill();
    T('T', tx, ry + rhh * 0.36, fB('T', rhh * 0.6, rhh * 0.5), '#000', 'center', 'middle');
  }
  function decStatic(g) {
    const [x, y, w, h] = g.dec;
    head(g.dec, '解析', 'PROTOCOL DECODE', '8-BIT BUS // TIME FROM T, ns', 'b');
    SR(x + 0.5, y + 56.5, w - 1, h - 57, A('b', 0.55), 1);
    const [hx, hy, hw, hh] = g.thead,
      f = fB('R/W', hw * 0.12, hh * 0.5, 900);
    FR(hx, hy, hw, hh, A('b', 0.85));
    for (const [s, fx] of [
      ['#', 0.04],
      ['TIME', 0.14],
      ['ADDR', 0.46],
      ['DATA', 0.64],
      ['R/W', 0.82],
    ])
      T(s, hx + hw * fx, hy + hh * 0.55, f, '#000', 'left', 'middle');
  }
  function trgStatic(g) {
    const [x, y, w, h] = g.trg;
    head(g.trg, 'トリガ', 'TRIGGER', 'ACQUISITION // STATE MODE', 'g');
    SR(x + 0.5, y + 56.5, w - 1, h - 57, A('g', 0.55), 1);
    // the condition
    const [cx, cy, cw, ch] = g.cond,
      p = Math.max(6, cw * 0.05);
    SR(cx + p, cy, cw - p * 2, ch, A('g', 0.8), 1.5);
    FR(cx + p, cy, cw - p * 2, ch * 0.24, A('g', 0.8));
    T(
      'CONDITION 条件',
      cx + p * 2,
      cy + ch * 0.13,
      fB('CONDITION 条件', cw * 0.7, ch * 0.16, 900),
      '#000',
      'left',
      'middle'
    );
    T(
      'ADDR = ' + hex(TA),
      cx + p * 2,
      cy + ch * 0.46,
      fT('ADDR = 00', cw - p * 4, ch * 0.24),
      A('w'),
      'left',
      'middle'
    );
    T(
      '& /WR ↓ FALLING',
      cx + p * 2,
      cy + ch * 0.74,
      fT('& /WR ↓ FALLING', cw - p * 4, ch * 0.17),
      A('g'),
      'left',
      'middle'
    );
    // the acquisition parameters
    const [px, py, pw, ph] = g.par,
      rows = [
        ['RATE', '200 MS/s'],
        ['RES', '5.0 ns'],
        ['DEPTH', '4096 SMP'],
        ['PRE-TRIG', pad(Math.round((Ttr / TW) * 100)) + ' %'],
      ],
      rh = ph / rows.length,
      lf = fB('PRE-TRIG', pw * 0.34, rh * 0.42, 800),
      vf = fT('4096 SMP', pw * 0.5, rh * 0.5);
    rows.forEach(([k, v], i) => {
      const yy = py + i * rh;
      T(k, px + p, yy + rh / 2, lf, A('g', 0.8), 'left', 'middle');
      T(v, px + pw - p, yy + rh / 2, vf, A('w'), 'right', 'middle');
      FR(px + p, yy + rh - 1, pw - p * 2, 1, A('g', 0.25));
    });
  }
  function drawStatic(g) {
    FR(0, 0, g.dw, g.dh, '#000');
    bandStatic(g);
    diaStatic(g);
    decStatic(g);
    trgStatic(g);
  }

  /* ---------- the parts that change ---------- */
  // the band's frame: the spectrum gradient, or a flat field (white at the trigger, green at the end, red on a
  // violation), with scale ticks along its foot
  function frame(g, mode) {
    const [x, y, w, h] = g.band,
      ft = g.ft;
    let fill;
    if (mode === 'grad') {
      const gr = X.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, A('a'));
      gr.addColorStop(0.55, A('b'));
      gr.addColorStop(1, A('g'));
      fill = gr;
    } else fill = mode === 'off' ? '#000' : A(mode);
    X.fillStyle = fill;
    X.fillRect(x, y, w, ft);
    X.fillRect(x, y + h - ft, w, ft);
    X.fillRect(x, y, ft, h);
    X.fillRect(x + w - ft, y, ft, h);
    if (mode === 'off') {
      SR(x + 1, y + 1, w - 2, h - 2, A('r'), 2);
      return;
    }
    // ticks along the foot, notches at the corners
    X.fillStyle = '#000';
    for (let xx = x + ft * 3; xx < x + w - ft * 3; xx += ft * 1.6) X.fillRect(xx, y + h - ft * 0.7, 1.5, ft * 0.7);
    for (const [cx, cy] of [
      [x, y],
      [x + w - ft * 2.2, y],
      [x, y + h - ft],
      [x + w - ft * 2.2, y + h - ft],
    ])
      X.fillRect(cx + ft * 0.6, cy + ft * 0.25, ft * 1.6, ft * 0.5);
  }
  // the channel lamps in the band: flickering with the bus while armed and capturing, then steady
  function leds(g, t, p) {
    const [x, y, w, h] = g.leds;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    const n = 16,
      cw = w / n,
      s = Math.min(cw * 0.6, h * 0.5),
      f = fT('00', cw * 0.8, h * 0.36),
      fr = Math.floor(t * 12),
      live = p === 'arm' || p === 'cap';
    for (let i = 0; i < n; i++) {
      const cx = x + i * cw + cw / 2,
        on = live ? hash(i * 7.3 + fr * 1.7) < 0.55 : true,
        k = !live && i === gc && (p === 'glitch' || p === 'viol' || p === 'done') ? (p === 'viol' ? 'r' : 'b') : GRP(i);
      if (on) FR(cx - s / 2, y, s, s, A(k));
      else SR(cx - s / 2 + 0.5, y + 0.5, s - 1, s - 1, A(k, 0.5), 1);
      T(pad(i), cx, y + s + h * 0.28, f, A('a', 0.7), 'center', 'middle');
    }
  }
  // the status line: STATUS, the state tag, the message, the sample count
  function line(g, t, p, inv) {
    const [x, y, w, h] = g.line,
      [sj, se, sk] = PH[p],
      c = A(sk);
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A(sk, 0.85), 1.5);
    let px = x + h * 0.25;
    if (!g.port) {
      T('状態', px, y + h * 0.36, fM('状態', h * 1.2, h * 0.3), A('a', 0.85), 'left', 'middle');
      T('STATUS', px, y + h * 0.72, fB('STATUS', h * 1.3, h * 0.24, 800), A('a', 0.85), 'left', 'middle');
      px += h * 1.6;
    }
    const fj = fM(sj, w * 0.22, h * 0.56),
      fe = fB(se, w * 0.26, h * 0.5, 900, 0.86),
      tw = MW(sj, fj) + MW(se, fe) * 0.86 + h * 0.9,
      ty = y + h * 0.14,
      th = h * 0.72;
    if (inv) FR(px, ty, tw, th, c);
    else SR(px + 0.75, ty + 0.75, tw - 1.5, th - 1.5, c, 2);
    const tc = inv ? '#000' : c;
    T(sj, px + h * 0.3, y + h * 0.52, fj, tc, 'left', 'middle');
    T(se, px + tw - h * 0.3, y + h * 0.54, fe, tc, 'right', 'middle', 0.86);
    px += tw + h * 0.4;
    const smp = Math.round((fillNs(t) / TW) * 4096),
      sc = 'SMP ' + pad(smp, 4) + '/4096',
      sf = fT('SMP 0000/4096', w * 0.2, h * 0.44),
      sw = MW(sc, sf),
      mw = x + w - h * 0.3 - sw - h * 0.6 - px,
      msg = message(p, t);
    if (mw > 40) T(msg, px, y + h * 0.53, fT(msg, mw, h * 0.44), p === 'viol' ? A('r') : A('w', 0.9), 'left', 'middle');
    T(sc, x + w - h * 0.3, y + h * 0.53, sf, A(sk), 'right', 'middle');
  }
  // a channel's trace from t0 to t1 inside [x, w] mapped from [w0, w1] ns
  function trace(c, x, y, w, rh, t0, t1, w0, w1) {
    const yh = y + rh * 0.2,
      yl = y + rh * 0.8,
      px = t => x + ((t - w0) / (w1 - w0)) * w;
    let l = lvAt(c, t0);
    X.beginPath();
    X.moveTo(px(t0), l ? yh : yl);
    for (const [t, nl] of tr[c]) {
      if (t <= t0) continue;
      if (t > t1) break;
      const xx = px(t);
      X.lineTo(xx, l ? yh : yl);
      X.lineTo(xx, nl ? yh : yl);
      l = nl;
    }
    X.lineTo(px(t1), l ? yh : yl);
    X.stroke();
  }
  // a bus lane cell: a long hexagon with its value
  function busCell(x0, x1, y, rh, s, k, f) {
    const yc = y + rh / 2,
      hh = rh * 0.32,
      e = Math.min(hh, (x1 - x0) * 0.2);
    X.beginPath();
    X.moveTo(x0, yc);
    X.lineTo(x0 + e, yc - hh);
    X.lineTo(x1 - e, yc - hh);
    X.lineTo(x1, yc);
    X.lineTo(x1 - e, yc + hh);
    X.lineTo(x0 + e, yc + hh);
    X.closePath();
    X.fillStyle = A(k, 0.22);
    X.fill();
    X.strokeStyle = A(k);
    X.lineWidth = 1.5;
    X.stroke();
    T(s, (x0 + x1) / 2, yc + 0.5, f, A('w'), 'center', 'middle');
  }
  function traceArea(g, t, p, st) {
    const [x, y, w, h] = g.tr,
      rh = g.rh;
    FR(x - 1, y - 1, w + 3, h + 2, '#000');
    // the grid: a line every 40 ns, the rows' bands
    X.strokeStyle = A('a', 0.18);
    X.lineWidth = 1;
    X.beginPath();
    for (let tt = 0; tt <= TW; tt += 40) {
      const xx = Math.round(xOf(g, tt)) + 0.5;
      X.moveTo(xx, y);
      X.lineTo(xx, y + h);
    }
    X.stroke();
    for (let r = 0; r < NR; r += 2) FR(x, y + r * rh, w, rh, A('a', 0.05));
    FR(x, y + 16 * rh - 1, w, 1.5, A('a', 0.4));
    const xt = xOf(g, Ttr);
    if (p === 'arm') {
      // waiting: the pre-trigger region dashed at mid-level, a box in the middle swapping at 1.5 Hz
      X.strokeStyle = A('a', 0.3);
      X.setLineDash([3, 5]);
      X.beginPath();
      for (let c = 0; c < 16; c++) {
        X.moveTo(x, y + c * rh + rh / 2);
        X.lineTo(x + w, y + c * rh + rh / 2);
      }
      X.stroke();
      X.setLineDash([]);
      const bw = Math.min(w * 0.62, 420),
        bh = Math.min(h * 0.2, 90),
        bx = x + w / 2 - bw / 2,
        by = y + h * 0.42 - bh / 2,
        on = flip(t, 3);
      FR(bx, by, bw, bh, on ? A('a') : '#000');
      SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, A('a'), 3);
      const c = on ? '#000' : A('a');
      T('トリガ待ち', bx + bw / 2, by + bh * 0.33, fM('トリガ待ち', bw * 0.7, bh * 0.36), c, 'center', 'middle');
      T(
        'WAITING FOR TRIGGER',
        bx + bw / 2,
        by + bh * 0.72,
        fB('WAITING FOR TRIGGER', bw * 0.86, bh * 0.28, 900, 0.86),
        c,
        'center',
        'middle',
        0.86
      );
      X.strokeStyle = A('g', 0.6);
      X.setLineDash([4, 4]);
      L(xt, y, xt, y + h);
      X.setLineDash([]);
      return;
    }
    const tf = st.tf,
      xf = xOf(g, tf);
    // the part of the window not yet filled
    if (tf < TW) {
      hatch(xf, y, x + w - xf, h, A('a', 0.08), 6);
      FR(xf - 1, y, 2.5, h, A('w', 0.9));
    }
    // the traces
    X.lineJoin = 'miter';
    for (let c = 0; c < 16; c++) {
      X.strokeStyle = A(GRP(c));
      X.lineWidth = c === 0 ? 1.4 : 1.8;
      trace(c, x, y + c * rh, w, rh, 0, tf, 0, TW);
    }
    // the bus lanes, cycle by cycle as the decode resolves
    const n = st.nd,
      bf = fT('00', Math.max(10, ((3 * P) / TW) * w * 0.5), rh * 0.56);
    for (let k = 0; k < n; k++) {
      const c = cyc[k],
        cur = k === n - 1 && p === 'dec';
      busCell(xOf(g, c.s + 4), xOf(g, c.s + 3 * P + 4), y + 16 * rh, rh, hex(c.a), cur ? 'w' : 'a', bf);
      const d0 = c.w ? c.s + 6 : c.s + 1.5 * P + 5,
        d1 = c.e + (c.w ? 4 : 0);
      busCell(xOf(g, d0), xOf(g, d1), y + 17 * rh, rh, hex(c.d, 1), cur ? 'w' : 'b', bf);
    }
    // the trigger
    X.strokeStyle = A('g', 0.85);
    X.lineWidth = 1.5;
    L(xt, y, xt, y + h);
    // the cursors, with their flags
    const [ca, cb] = st.cur,
      flg = (tt, s, k) => {
        const xx = xOf(g, tt);
        X.strokeStyle = A(k);
        X.lineWidth = 1.2;
        X.setLineDash([5, 3]);
        L(xx, y, xx, y + h);
        X.setLineDash([]);
        FR(xx - 7, y, 14, 14, A(k));
        T(s, xx, y + 7.5, fB('A', 12, 11), '#000', 'center', 'middle');
      };
    if (ca != null) flg(ca, 'A', 'w');
    if (cb != null) flg(cb, 'B', 'b');
    // the glitch search's sweep
    if (st.sc != null) {
      const xx = xOf(g, st.sc);
      FR(xx - 1, y, 3, h * 0.888, A('b'));
      hatch(Math.max(x, xx - 40), y, Math.min(40, xx - x), h * 0.888, A('b', 0.14), 4);
    }
    // the glitch, boxed: it swaps on twos for a moment when found, then holds
    if (st.gl) {
      const x0 = xOf(g, g0),
        x1 = xOf(g, g1),
        yy = y + gc * rh,
        k = p === 'done' ? 'b' : 'r';
      if (st.gl === 1 || st.gl === 3) {
        SR(x0 - 7, yy - 3, x1 - x0 + 14, rh + 6, A(k), 2.5);
        const tg = 'GLITCH ' + gw.toFixed(1) + ' ns',
          tff = fB('GLITCH 0.0 ns', 140, rh * 0.62, 900),
          tw = MW(tg, tff) + 10,
          lx = x1 + 12 + tw > x + w ? x0 - 12 - tw : x1 + 12;
        FR(lx, yy - 1, tw, rh + 2, A(k));
        T(tg, lx + tw / 2, yy + rh / 2 + 0.5, tff, '#000', 'center', 'middle');
      }
    }
    // the violation: the offending edge and the /WR edge boxed together, with the setup time between them
    if (p === 'viol') {
      const xe = xOf(g, g1),
        xw = xOf(g, cg.e),
        y0 = y + gc * rh - 4,
        y1 = y + 15 * rh + 4,
        on = flip(t - tEnd, 5) || t - tEnd > 1.2;
      X.strokeStyle = A('r');
      X.lineWidth = on ? 3.5 : 1.5;
      X.strokeRect(xe - 10, y0, xw - xe + 20, y1 - y0);
      const tg = 'tSU ' + tsu.toFixed(1) + ' ns',
        tff = fB('tSU 0.0 ns', 150, rh * 0.7, 900),
        tw = MW(tg, tff) + 12,
        lx = xw + 16 + tw > x + w ? xe - 16 - tw : xw + 16;
      FR(lx, y1 - rh - 2, tw, rh + 4, on ? A('r') : '#000');
      SR(lx, y1 - rh - 2, tw, rh + 4, A('r'), 1.5);
      T(tg, lx + tw / 2, y1 - rh / 2, tff, on ? '#000' : A('r'), 'center', 'middle');
    }
  }
  // the channels' lamps beside their names: flickering while armed, steady after
  function nameLamps(g, t, p) {
    const [nx, ny, nw] = g.names,
      rh = g.rh,
      s = Math.min(rh * 0.45, nw * 0.12),
      fr = Math.floor(t * 12);
    for (let c = 0; c < 16; c++) {
      const cx = nx + nw * 0.1,
        cy = ny + c * rh + rh / 2,
        on = p === 'arm' ? hash(c * 3.7 + fr * 2.3) < 0.5 : true,
        k = c === gc && (p === 'glitch' || p === 'viol' || p === 'done') ? (p === 'done' ? 'b' : 'r') : GRP(c);
      FR(cx - s / 2 - 1, cy - s / 2 - 1, s + 2, s + 2, '#000');
      if (on) FR(cx - s / 2, cy - s / 2, s, s, A(k));
      else SR(cx - s / 2 + 0.5, cy - s / 2 + 0.5, s - 1, s - 1, A(k, 0.5), 1);
    }
  }
  function curRead(g, cur) {
    const [x, y, w, h] = g.curR;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    const [ca, cb] = cur,
      f = fT('A +0000.0   B +0000.0   Δ 000.0 ns', w * 0.98, h * 0.38),
      v = tt => (tt == null ? '-----.-' : (tt - Ttr < 0 ? '-' : '+') + pad(Math.abs(tt - Ttr).toFixed(1), 6));
    T(`A ${v(ca)}   B ${v(cb)}`, x + w, y + h * 0.3, f, A('w'), 'right', 'middle');
    const d = ca != null && cb != null ? Math.abs(cb - ca).toFixed(1) + ' ns' : '---.- ns';
    T('Δ ' + d, x + w, y + h * 0.76, fT('Δ 000.0 ns', w * 0.4, h * 0.42), A('b'), 'right', 'middle');
  }
  // a decoded row: pending dashes, the one resolving lit, decoded, flagged at the glitch, red on the violation
  function decRow(g, k, s) {
    const [x, y, w, h] = g.row(k),
      c = cyc[k];
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    const f = fT('+0000', w * 0.26, h * 0.68),
      bad = s === 'V',
      cur = s === 'C';
    if (cur || bad) FR(x + 2, y, w - 4, h, A(bad ? 'r' : 'b'));
    else if (k % 2) FR(x + 2, y, w - 4, h, A('b', 0.06));
    const ink = cur || bad ? '#000' : null,
      yy = y + h * 0.54;
    T(pad(k + 1), x + w * 0.04, yy, f, ink || A('b', 0.7), 'left', 'middle');
    if (s === 'P') {
      T('-----', x + w * 0.14, yy, f, A('b', 0.3), 'left', 'middle');
      T('--', x + w * 0.46, yy, f, A('b', 0.3), 'left', 'middle');
      T('-', x + w * 0.64, yy, f, A('b', 0.3), 'left', 'middle');
      return;
    }
    T(rel(c.s + 4), x + w * 0.14, yy, f, ink || A('w'), 'left', 'middle');
    T(hex(c.a), x + w * 0.46, yy, f, ink || A('a'), 'left', 'middle');
    T(hex(c.d, 1), x + w * 0.64, yy, f, ink || A('b'), 'left', 'middle');
    const rw = c.w ? 'W' : 'R',
      bw = h * 0.9;
    if (ink) T(rw, x + w * 0.82, yy, f, ink, 'left', 'middle');
    else {
      FR(x + w * 0.82, y + h * 0.1, bw, h * 0.8, A(c.w ? 'g' : 'c'));
      T(rw, x + w * 0.82 + bw / 2, yy, f, '#000', 'center', 'middle');
    }
    if (s === 'G' || bad) {
      const fx = x + w * 0.82 + bw + 4,
        gf = fB('SETUP', x + w - fx - 4, h * 0.6, 900);
      T(bad ? 'SETUP' : '! GLT', x + w - 4, yy, gf, bad ? '#000' : A('r'), 'right', 'middle');
    }
  }
  // the zoom under the decode: the trigger point, then the glitch, then the violating edge pair, ×16 or more
  function zoom(g, t, p, on) {
    const [x, y, w, h] = g.zm,
      k = p === 'viol' ? 'r' : 'b';
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A(k, 0.8), 1.5);
    const lh = Math.min(h * 0.16, 26);
    FR(x, y, w, lh, A(k, 0.85));
    let ttl, chs, w0, w1;
    if (p === 'arm') ttl = '拡大 ZOOM // NO DATA';
    else if (p === 'glitch' || p === 'done') {
      ttl = `拡大 ×24 // GLITCH // ${CH[gc]}`;
      chs = [0, gc];
      w0 = g0 - 12;
      w1 = g1 + 12;
    } else if (p === 'viol') {
      ttl = `拡大 ×20 // ${CH[gc]} → /WR`;
      chs = [gc, 14];
      w0 = g1 - 10;
      w1 = cg.e + 8;
    } else {
      ttl = '拡大 ×16 // TRIGGER POINT';
      chs = [0, 8, 14];
      w0 = Ttr - 18;
      w1 = Ttr + 18;
    }
    T(ttl, x + 8, y + lh * 0.54, fB(ttl, w - 16, lh * 0.66, 900), '#000', 'left', 'middle');
    if (!chs) return;
    const nf = fB('ADDR7', w * 0.2, 14, 800),
      px = x + w * 0.2,
      pw = w - w * 0.2 - 10,
      py = y + lh + 8,
      ph = y + h - 22 - py,
      rh = ph / chs.length,
      X0 = tt => px + ((tt - w0) / (w1 - w0)) * pw;
    X.strokeStyle = A('a', 0.2);
    X.lineWidth = 1;
    X.beginPath();
    for (let tt = Math.ceil(w0); tt <= w1; tt += 1) {
      const xx = Math.round(X0(tt)) + 0.5;
      X.moveTo(xx, py);
      X.lineTo(xx, py + (tt % 5 === 0 ? ph : ph * 0.06));
    }
    X.stroke();
    chs.forEach((c, i) => {
      T(CH[c], x + 8, py + i * rh + rh / 2, nf, A(GRP(c)), 'left', 'middle');
      X.strokeStyle = A(GRP(c));
      X.lineWidth = 2;
      trace(c, px, py + i * rh, pw, rh, w0, w1, w0, w1);
    });
    const dim = (ta, tb, s, kk, yy) => {
      const xa = X0(ta),
        xb = X0(tb);
      X.strokeStyle = A(kk);
      X.lineWidth = 1.2;
      L(xa, py, xa, yy + 8);
      L(xb, py, xb, yy + 8);
      L(xa, yy, xb, yy);
      X.fillStyle = A(kk);
      X.beginPath();
      X.moveTo(xa, yy);
      X.lineTo(xa + 6, yy - 4);
      X.lineTo(xa + 6, yy + 4);
      X.moveTo(xb, yy);
      X.lineTo(xb - 6, yy - 4);
      X.lineTo(xb - 6, yy + 4);
      X.fill();
      T(s, (xa + xb) / 2, yy + 11, fB(s, pw * 0.6, 14, 900), A(kk), 'center', 'middle');
    };
    if (p === 'glitch' || p === 'done')
      dim(g0, g1, gw.toFixed(1) + ' ns' + (p === 'done' ? ' // FILTERED' : ''), p === 'done' ? 'b' : 'r', y + h - 20);
    else if (p === 'viol') {
      dim(g1, cg.e, `tSU ${tsu.toFixed(1)} ns < ${TSU.toFixed(1)} MIN`, 'r', y + h - 20);
      if (on) SR(X0(g1) - 6, py - 3, 12, ph + 6, A('r'), 2.5);
    } else if (t >= tTrig) {
      X.strokeStyle = A('g');
      X.lineWidth = 1.5;
      X.setLineDash([4, 3]);
      L(X0(Ttr), py, X0(Ttr), py + ph);
      X.setLineDash([]);
      T('T', X0(Ttr), y + h - 10, fB('T', 20, 14, 900), A('g'), 'center', 'middle');
    }
  }
  // the trigger panel's state block
  function trgState(g, p, inv) {
    const [x, y, w, h] = g.tst,
      M = {
        arm: ['待機', 'ARMED', 'a'],
        cap: ['検出', "TRIG'D", 'b'],
        full: ['満杯', 'FULL', 'b'],
        dec: ['解析', 'DECODE', 'b'],
        scan: ['走査', 'SCAN', 'b'],
        glitch: ['検出', 'GLITCH', 'b'],
        done: ['完了', 'DONE', 'g'],
        viol: ['違反', 'VIOL.', 'r'],
      }[p],
      pp = Math.max(6, w * 0.05),
      c = A(M[2]);
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    if (inv) FR(x + pp, y, w - pp * 2, h, c);
    else {
      SR(x + pp + 1, y + 1, w - pp * 2 - 2, h - 2, c, 3);
      SR(x + pp + 5, y + 5, w - pp * 2 - 10, h - 10, c, 1);
    }
    const tc = inv ? '#000' : c;
    T(M[0], x + pp * 2.2, y + h * 0.53, fM('検出', (w - pp * 4) * 0.3, h * 0.56), tc, 'left', 'middle');
    T(
      M[1],
      x + w - pp * 2.2,
      y + h * 0.55,
      fB("TRIG'D", (w - pp * 4) * 0.5, h * 0.5, 900, 0.86),
      tc,
      'right',
      'middle',
      0.86
    );
  }
  // the buffer: its fill as 32 segments, the percent in seven segments
  function buffer(g, t, f) {
    const [x, y, w, h] = g.buf,
      p = Math.max(6, w * 0.05);
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    T(
      'BUFFER 緩衝記憶',
      x + p,
      y + h * 0.1,
      fB('BUFFER 緩衝記憶', w * 0.7, h * 0.11, 900),
      A('g', 0.9),
      'left',
      'middle'
    );
    const sh = Math.min(h * 0.34, (w - p * 2) * 0.24),
      pc = '%',
      pf = FB(sh * 0.45, 900);
    T(pc, x + w - p, y + h * 0.2 + sh, pf, A('g'), 'right', 'alphabetic');
    seven(
      pad(Math.round(f * 100), 3),
      x + w - p - MW(pc, pf) - p * 0.5,
      y + h * 0.2,
      sh,
      f >= 1 ? A('g') : A('w'),
      'rgba(0,0,0,0)',
      'right'
    );
    const n = 32,
      by = y + h * 0.66,
      bh = h * 0.24,
      sw = (w - p * 2) / n,
      lit = Math.round(f * n),
      pre = Math.round((Ttr / TW) * n);
    for (let i = 0; i < n; i++) {
      const sx = x + p + i * sw;
      if (i < lit) FR(sx, by, sw - 1.5, bh, A(i < pre ? 'b' : 'g'));
      else SR(sx + 0.5, by + 0.5, sw - 2.5, bh - 1, A('g', 0.35), 1);
    }
    FR(x + p + pre * sw - 1.5, by - 5, 1.5, bh + 10, A('w'));
  }

  const board = { c: null, k: '', ck: {}, g: null, af: -1 },
    dirty = (id, key, f) => {
      if (board.ck[id] === key) return;
      board.ck[id] = key;
      f();
    };
  return flickered({
    dur,
    draw(lt) {
      const p = phase(lt);
      // sounds: the arming relay, the trigger's latch, the capture working, a tick per decoded cycle, the glitch's
      // tick and buzzer, the ending
      once('in', true, () => (sfx('stat'), sfx('relay')));
      once('trig', lt >= tTrig, () => (sfx('lock'), sfx('relay')));
      if (p === 'cap') chatS('chatter');
      if (p === 'scan') chatS('blip', 2600);
      for (let k = 0; k < NB; k++) once('d' + k, lt >= tD0 + k * RS, () => chatS('type'));
      once('gl', lt >= tGf, () => sfx('tick', true));
      once('end', lt >= tEnd, () => (viol ? (sfx('ng'), sfx('stamp')) : (sfx('ok'), sfx('stamp'))));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          // a new size, era or font state: the whole board again, from black
          if (board.k !== size) FR(0, 0, W, H, '#000');
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            since = lt - t0Of(p);
          // the band's frame: three white cels as the trigger fires, five green cels into the end, red swapping
          // with black at 2.5 Hz on a violation, then held
          let fm = 'grad';
          if (lt >= tTrig && strobe(lt - tTrig, 24, [5, 5, 5, 5, 5], false)) fm = 'w';
          if (p === 'done') fm = strobe(since, 24, [5, 5, 5, 5, 5]) ? 'g' : 'grad';
          if (p === 'viol') fm = since > 1.2 || flip(since, 5) ? 'r' : 'off';
          dirty('fr', fm, () => frame(g, fm));
          const live = p === 'arm' || p === 'cap';
          dirty('led', live ? Math.floor(lt * 12) : p, () => leds(g, lt, p));
          dirty('nl', p === 'arm' ? Math.floor(lt * 12) : p, () => nameLamps(g, lt, p));
          // the status line: its tag swaps on ones for half a second at each change (2.5 Hz on a violation)
          const inv = p === 'viol' ? flip(since, 5) : p === 'arm' ? false : since > 0.5 || flip(since, 12),
            msg = message(p, lt),
            smp = Math.round((fillNs(lt) / TW) * 4096);
          dirty('ln', `${p}|${inv}|${msg}|${smp}`, () => line(g, lt, p, inv));
          // the trace area
          const nd = nDec(lt),
            cur = cursors(lt),
            sc = scanNs(lt),
            gl = lt < tGf ? 0 : lt - tGf < 0.6 ? (flip(lt - tGf, 12) ? 1 : 2) : 3,
            vf = p === 'viol' ? flip(lt - tEnd, 5) || lt - tEnd > 1.2 : 0,
            st = { tf: fillNs(lt), nd, cur, sc, gl };
          dirty('tr', `${p}|${p === 'arm' ? flip(lt, 3) : st.tf}|${nd}|${cur}|${sc}|${gl}|${vf}`, () =>
            traceArea(g, lt, p, st)
          );
          dirty('cr', `${cur}`, () => curRead(g, cur));
          // the decode rows
          for (let k = 0; k < NB; k++) {
            const s =
              k >= nd
                ? 'P'
                : k === nd - 1 && p === 'dec'
                  ? 'C'
                  : p === 'viol' && k === kv
                    ? 'V'
                    : k === kGl && lt >= tGf
                      ? 'G'
                      : 'D';
            dirty('r' + k, s, () => decRow(g, k, s));
          }
          const zon = p === 'viol' ? flip(lt - tEnd, 5) : 0;
          dirty(
            'zm',
            `${p === 'cap' || p === 'full' || p === 'dec' || p === 'scan' ? 'trig' : p}|${zon}|${lt >= tTrig}`,
            () => zoom(g, lt, p, zon)
          );
          // the trigger panel
          const tinv = p === 'arm' ? flip(lt, 5) : p === 'viol' ? flip(since, 5) : since > 0.5 || flip(since, 6);
          dirty('ts', `${p}|${tinv}`, () => trgState(g, p, tinv));
          const bf = fillNs(lt) / TW;
          dirty('bf', bf.toFixed(3), () => buffer(g, lt, bf));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
    },
  });
});
