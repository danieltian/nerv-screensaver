import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) =>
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

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). The
   offset is whole device pixels, so the layer and the cached digits land on the pixel grid. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}

/* The static board (an opaque layer at device resolution, copied 1:1, which also clears the frame) and a cache of
   seven-segment digits drawn as small pictures, both keyed to the canvas size, the scale, the era and the font state
   (as in cardio.js). */
function kit() {
  let lay = null,
    lkey = '',
    ckey = '',
    ck = 1;
  const chips = new Map(),
    sizeKey = () => [W, H, (X.getTransform().a || 1).toFixed(4), E.id, fontKey()].join('|');
  function layer(dw, dh, paint) {
    const k = X.getTransform().a || 1,
      key = sizeKey();
    if (key !== lkey || !lay) {
      lkey = key;
      lay = lay || document.createElement('canvas');
      lay.width = Math.max(1, Math.ceil(dw * k));
      lay.height = Math.max(1, Math.ceil(dh * k));
      const o = lay.getContext('2d', { alpha: false }),
        back = retarget(o, W, H);
      try {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.fillStyle = '#000';
        o.fillRect(0, 0, lay.width, lay.height);
        o.setTransform(k, 0, 0, k, 0, 0);
        paint();
      } finally {
        back();
      }
    }
    const m = X.getTransform(),
      ox = Math.round(m.e),
      oy = Math.round(m.f),
      cw = X.canvas.width,
      ch = X.canvas.height;
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.fillStyle = '#000';
    if (ox > 0) X.fillRect(0, 0, ox, ch);
    if (ox + lay.width < cw) X.fillRect(ox + lay.width, 0, cw - ox - lay.width, ch);
    if (oy > 0) X.fillRect(0, 0, cw, oy);
    if (oy + lay.height < ch) X.fillRect(0, oy + lay.height, cw, ch - oy - lay.height);
    X.drawImage(lay, ox, oy);
    X.restore();
  }
  function chip(id, w, h, draw) {
    const k = X.getTransform().a || 1,
      sk = sizeKey();
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(id);
    if (!c) {
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (chips.size > 400) chips.clear();
      c = { cv };
      chips.set(id, c);
    }
    return c;
  }
  const put = (c, x, y) =>
    X.drawImage(c.cv, (Math.round(x * ck) - 1) / ck, (Math.round(y * ck) - 1) / ck, c.cv.width / ck, c.cv.height / ck);
  // seven-segment text with '.', ':' and '-'; returns the width
  function num7(str, x, y, h, on, al = 'left') {
    const off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      dw = h * 0.52,
      tw = w7(str, h);
    let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    for (const ch of str) {
      if (ch === '.') FR(px + h * 0.05, y + h - h * 0.12, h * 0.12, h * 0.12, on);
      else if (ch === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.07, dw * 0.76, h * 0.14, on);
      else if (ch === ':') {
        const q = h * 0.1;
        FR(px + h * 0.1 + h * 0.02, y + h * 0.28, q, q, on);
        FR(px + h * 0.1 - h * 0.02, y + h * 0.66, q, q, on);
      } else if (ch !== ' ')
        put(
          chip(`d|${ch}|${h.toFixed(2)}|${on}|${off}`, h * 0.75, h, () => seven(ch, 0, 0, h, on, off)),
          px,
          y
        );
      px += cw7(ch, h) + h * 0.14;
    }
    return tw;
  }
  return { layer, num7 };
}
const cw7 = (ch, h) => (ch === '.' ? 0.22 : ch === ':' ? 0.3 : 0.52) * h,
  w7 = (s, h) => [...s].reduce((a, ch) => a + cw7(ch, h) + h * 0.14, -h * 0.14);

const NB = 120, // spectrum bins across 7.90–8.40 GHz
  NR = 36, // waterfall rows, one per anime drawing on twos (3 s)
  F0 = 7.9,
  F1 = 8.4,
  REQ = 6; // the S/J the link needs, dB

/* Electronic warfare (電子戦): an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot.
   Layout F (top ribbon): two rows of cells across the top (the 電子戦 title block and the four ECCM mode cells; the
   S/J, burn-through and hop-rate readouts with their meter strips, then the four link-state cells); the field below
   at full width, a three-second waterfall over the X-band spectrum (our carriers green, the jammer red, flat bars and
   a trace on twos, the frequency axis along its bottom edge, carrier tags and the barrage bracket on the things they
   name); and down the right side the status block, the step ladder (SWEEP > BARRAGE > ECCM > HOP > NULL or
   POWER UP > HELD or LOST), the frequency-hop table and the elapsed clock. Portrait: the ribbon in four rows, the
   status across, the ladder and the hop table side by side, the field under them.
   The arc: a quiet band; a sweep jammer starts crossing it; a barrage opens over the middle of the band and buries
   two carriers, and a giant 妨害 / JAMMED plate cuts in over the field (two hard flips at 2.5 a second, then held a
   second); ECCM engages (cells on twos), the carriers hop through the table (a staircase in the waterfall) with a
   follower jammer two hops behind; then the null steering and power boost go in. Each step lights on the ladder (its
   first 0.8 s swapping at 2.5 a second) and the status block swaps red and black through the alerts. In about two
   thirds of showings (?v=held) the barrage is nulled, the S/J and burn-through pass their marks and a
   通信確保 / LINK HELD plate cuts in and holds, inverted. Otherwise (?v=lost) the jammer answers across the whole
   band, the links drop one by one and a giant 回線喪失 / LINK LOST fills the screen, swapping red and black at
   2.5 a second for 1.2 s, then holding red.
   Cost: the cells' frames and labels, the ladder, the hop table and the scales are one layer drawn once a size, era
   and font state; a frame is a copy of it with the spectrum (three filled paths and a trace), the waterfall (a
   120×36 picture recomputed once an anime drawing), the lit cells, cached seven-segment digits and cached words. */
EV('jamming', { tv: 1.2, eoe: 1.1, rb: 1.2 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    lost = pin === 'lost' || (pin !== 'held' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    net = ri(2, 9),
    set = ri(1, 24),
    tJ1 = snap(rr(1.4, 1.9)), // the sweep jammer appears
    tJ2 = tJ1 + snap(rr(1.2, 1.5)), // the barrage opens
    tE = tJ2 + snap(rr(1.1, 1.35)), // ECCM engages
    tH = tE + snap(0.5), // hopping starts
    tP = tH + snap(rr(1.7, 2.0)), // null steering and power boost
    tEnd = tP + snap(lost ? 2.0 : 1.9),
    dur = tEnd + 2.3,
    Dk = rr(24, 38), // the far station, km
    JR = rr(52, 74), // the jammer, km
    bc = rr(0.42, 0.58) * NB, // the barrage's centre and width, bins
    bwd = rr(0.4, 0.5) * NB,
    sweepP = rr(1.4, 1.8),
    LAG = 2, // the follower's lag, hops
    c0 = [0.14, 0.36, 0.6, 0.84].map(f => Math.round(f * NB + rr(-3, 3))),
    cand = [];
  for (let b = 4; b < NB - 4; b += 3) cand.push(b);
  const hs = shuffle(cand),
    sets = [0, 1, 2, 3].map(i => hs.slice(i * 8, i * 8 + 8)),
    lostOrd = shuffle([0, 1, 2, 3]),
    tLost = [0, 0, 0, 0];
  lostOrd.forEach((l, k) => (tLost[l] = snap(tP + 0.55 + k * 0.32)));
  const sw = [
    ['FREQ HOP', '周波数跳躍', tE],
    ['ERROR CORR', '誤り訂正', tE + 6 * AF],
    ['NULL STEER', '零点指向', tP],
    ['POWER BOOST', '出力増強', tP + 6 * AF],
  ];

  // ---- the model, on the anime grid (q is a multiple of 1/12 s) ----
  const hop = q =>
      q < tH
        ? -1
        : q < tP
          ? Math.floor((q - tH) * 6 + 1e-6)
          : Math.floor((tP - tH) * 6 + 1e-6) + Math.floor((q - tP) * 12 + 1e-6),
    chan = (i, q) => {
      const h = hop(q);
      return h < 0 ? c0[i] : sets[i][h % 8];
    },
    cLev = (i, q) => (!lost && q >= tP + 6 * AF ? 0.7 : 0.6) + 0.04 * hash(i * 3.1 + Math.round(q * 12) * 0.71 + sd),
    barr = q => {
      if (q < tJ2) return null;
      const g = Math.floor(clamp((q - tJ2) / 0.5, 0, 1) * 6) / 6;
      let lo = bc - (bwd / 2) * g,
        hi = bc + (bwd / 2) * g,
        lv = 0.82;
      if (lost && q >= tP) {
        const e = Math.floor(clamp((q - tP) / 0.7, 0, 1) * 6) / 6;
        lo = lerp(lo, 0, e);
        hi = lerp(hi, NB, e);
        lv = 0.82 + 0.12 * e;
      } else if (!lost && q >= tP + 0.25) lv = 0.82 - 0.13 * clamp(Math.floor((q - tP - 0.25) * 6), 0, 4);
      return { lo, hi, lv };
    },
    jSpot = q => (lost || q < tP + 0.25 ? 0.95 : 0.38), // spot jammers, nulled in the held ending
    sweepAt = q => (((q - tJ1) / sweepP) % 1) * NB;
  // the level (0–1) and kind (0 noise, 1 carrier, 2 jammer) of bin b; carriers left out with car = false
  let lvV = 0,
    lvK = 0;
  function lev(b, q, car = true) {
    const k = Math.round(q * 12);
    let v = 0.06 + 0.08 * hash(b * 1.731 + k * 7.13 + sd),
      kd = 0;
    if (car)
      for (let i = 0; i < 4; i++) {
        if (lost && q >= tLost[i] + 0.5) continue;
        const d = Math.abs(b - chan(i, q));
        if (d <= 1) {
          const cv = cLev(i, q) * (d ? 0.7 : 1);
          if (cv > v) ((v = cv), (kd = 1));
        }
      }
    if (q >= tJ1) {
      const d = Math.abs(b - sweepAt(q));
      if (d <= 2.5) {
        const jv = jSpot(q) * (1 - d * 0.1) + 0.03 * hash(b + k * 3.3);
        if (jv > v) ((v = jv), (kd = 2));
      }
    }
    const B = barr(q);
    if (B && b >= B.lo && b < B.hi) {
      const e = Math.min(b - B.lo, B.hi - 1 - b),
        jv = (B.lv + 0.1 * (hash(b * 2.9 + k * 1.37 + sd) - 0.5)) * (e < 1 ? 0.7 : 1);
      if (jv > v) ((v = jv), (kd = 2));
    }
    const h = hop(q);
    if (h >= LAG)
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(b - sets[i][(h - LAG) % 8]);
        if (d <= 1) {
          const jv = jSpot(q) * (d ? 0.75 : 0.92);
          if (jv > v) ((v = jv), (kd = 2));
        }
      }
    lvV = Math.min(1, v);
    lvK = kd;
  }
  // a link's state: OK, JAM (the jammer is above the carrier on its channel) or LOST
  const linkSt = (i, q) => {
    if (lost && q >= tLost[i]) return 2;
    if (q < tJ1) return 0;
    lev(chan(i, q), q, false);
    return lvK === 2 && lvV > cLev(i, q) ? 1 : 0;
  };
  // the S/J ratio, on a quarter-second cycle (null before the jammer)
  const sjr = t => {
    const q = Math.floor(t * 4) / 4,
      j = hash(q * 9.7 + sd) - 0.5,
      s = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
    if (q < tJ1) return null;
    if (q < tJ2) return 11 + j * 3;
    if (q < tH) return -7.5 + j * 2;
    if (q < tP) return lerp(-7.5, 1.5, (q - tH) / (tP - tH)) + j * 1.5;
    const p = s((q - tP) / (tEnd - tP));
    return lost ? lerp(1.5, -19, p) + j * 1.2 : lerp(1.5, 13.5, p) + j * 0.8;
  };
  const btr = v => clamp(Dk * Math.pow(10, (v - REQ) / 20), 0, 99.9);

  const PH = [
    [tJ1, 'MONITORING', '監視中', 'a'],
    [tE, 'JAMMING DETECTED', '妨害探知', 'r'],
    [tP, 'ECCM ENGAGED', '対抗手段発動', 'b'],
    [tEnd, lost ? 'JAMMER POWER UP' : 'JAMMER NULLED', lost ? '妨害出力増大' : '妨害抑圧', lost ? 'r' : 'a'],
    [1e9, lost ? 'LINK LOST' : 'LINK HELD', lost ? '回線喪失' : '通信確保', lost ? 'r' : 'g'],
  ];
  // the step ladder: when each step starts, its words and colour
  const STEPS = [
    [tJ1, 'SWEEP', '掃引妨害', 'r'],
    [tJ2, 'BARRAGE', '弾幕妨害', 'r'],
    [tE, 'ECCM', '対抗手段', 'b'],
    [tH, 'HOP', '周波数跳躍', 'b'],
    [tP, lost ? 'POWER UP' : 'NULL', lost ? '妨害増強' : '妨害抑圧', lost ? 'r' : 'a'],
    [tEnd, lost ? 'LOST' : 'HELD', lost ? '回線喪失' : '通信確保', lost ? 'r' : 'g'],
  ];

  // ---- layout, in design units (F, top ribbon): two rows of cells across the top, the field full width below,
  // the status and the step ladder down the right side (portrait: the ribbon in four rows, the status across, the
  // ladder and the hop table side by side, the field under them) ----
  let ps = 1;
  const rowCells = (x, y, w, h, n, G = 10) =>
    Array.from({ length: n }, (_, i) => [x + (i * (w + G)) / n, y, (w + G) / n - G, h]);
  function layout(dw, dh, port) {
    const M = 24,
      G = 10,
      Wd = dw - 2 * M;
    if (!port) {
      const tw = 300,
        rw = Math.round((Wd - 6 * G) * 0.18),
        lw = (Wd - 3 * rw - 6 * G) / 4,
        SW = Math.round(clamp(dw * 0.17, 230, 300)),
        sx = dw - M - SW,
        y0 = 202,
        fx = M + 58,
        fw = sx - G - 14 - fx,
        fh = dh - 16 - y0,
        wh = Math.round(fh * 0.52);
      return {
        port,
        title: [M, 16, tw, 84],
        eccm: rowCells(M + tw + G, 16, Wd - tw - G, 84, 4),
        ro: [0, 1, 2].map(i => [M + i * (rw + G), 108, rw, 84]),
        links: rowCells(M + 3 * (rw + G), 108, Wd - 3 * (rw + G), 84, 4),
        status: [sx, y0, SW, 112],
        steps: [sx, y0 + 124, SW, 282],
        hop: [sx, y0 + 418, SW, 168],
        clock: [sx, y0 + 598, SW, dh - 16 - (y0 + 598)],
        wf: [fx, y0, fw, wh],
        spec: [fx, y0 + wh + 48, fw, fh - wh - 48 - 40],
      };
    }
    const tw = Math.round(Wd * 0.6),
      LH = Math.round(clamp((dh - 498) * 0.34, 170, 340)),
      sw2 = Math.round(Wd * 0.42),
      fy = 498 + LH + 14,
      fx = M + 60,
      fw = dw - M - fx,
      fh = dh - 16 - fy,
      wh = Math.round(fh * 0.5);
    return {
      port,
      title: [M, 16, tw, 96],
      clock: [M + tw + G, 16, Wd - tw - G, 96],
      eccm: rowCells(M, 122, Wd, 76, 4),
      ro: rowCells(M, 208, Wd, 100, 3),
      links: rowCells(M, 318, Wd, 50, 4),
      status: [M, 378, Wd, 110],
      steps: [M, 498, sw2, LH],
      hop: [M + sw2 + G, 498, Wd - sw2 - G, LH],
      wf: [fx, fy, fw, wh],
      spec: [fx, fy + wh + 48, fw, fh - wh - 48 - 40],
    };
  }
  const outline = ([x, y, w, h], c = A('a', 0.7), lw = 2) => SR(x + 1, y + 1, w - 2, h - 2, c, lw);

  // ---- the static board ----
  function titleStatic([x, y, w, h]) {
    FR(x, y, w, h, A('a'));
    const j = '電子戦',
      jf = fM(j, w * 0.56, h * 0.7),
      jw = MW(j, jf);
    TS(j, x + 12, y + h * 0.54, jf, '#000', 1.5, 'left', 'middle');
    const ex = x + 12 + jw + 14,
      ew = x + w - 10 - ex;
    T('ELECTRONIC', ex, y + h * 0.3, fB('ELECTRONIC', ew, h * 0.26, 900), '#000', 'left', 'middle');
    T('WARFARE', ex, y + h * 0.58, fB('WARFARE', ew, h * 0.26, 900), '#000', 'left', 'middle');
    const sub = `NET 0${net} // X BAND`;
    T(sub, ex, y + h * 0.84, fC(sub, ew, h * 0.18), '#000', 'left', 'middle');
  }
  const cellF = (w, h, en, jp) => [fB(en, w - 16, h * 0.32, 900, 0.9), fM(jp, w - 16, h * 0.28)];
  // a readout cell: its label line, the number's place, the state words' place and the meter strip
  const roGeo = ([x, y, w, h]) => {
    const ls = Math.min(14 * ps, h * 0.18),
      mh = 10 * ps,
      uw = 26 * ps,
      top = y + ls + 10,
      nh = Math.min(h - ls - mh - 26, (w * 0.5) / w7('-88.8', 1));
    return {
      ls,
      mh,
      uw,
      nh,
      nx: x + w - 8 - uw,
      ny: top,
      my: y + h - mh - 8,
      mx: x + 8,
      mw: w - 16,
      wx: x + 8,
      wy: top,
      fs: ls,
    };
  };
  const RO = [
    ['S/J RATIO', '信号対妨害比', 'dB'],
    ['BURN-THRU', '突破距離', 'KM'],
    ['HOP RATE', '跳躍速度', '/S'],
  ];
  const NM = 40,
    SCALE = 80,
    mX = (g, v) => g.mx + ((clamp(v, -20, 20) + 20) / 40) * g.mw,
    kX = (g, v) => g.mx + (clamp(v, 0, SCALE) / SCALE) * g.mw;
  function roStatic(r, i) {
    const [x, y, w] = r,
      g = roGeo(r),
      [en, jp, u] = RO[i];
    outline(r);
    T(en, x + 8, y + 6, FB(g.ls, 900), A('a'), 'left', 'top');
    T(jp, x + w - 8, y + 6, fM(jp, w * 0.4, g.ls), A('a', 0.85), 'right', 'top');
    T(u, x + w - 8, g.ny + g.nh, FB(Math.min(15 * ps, g.nh * 0.42), 900), A('a'), 'right', 'alphabetic');
    if (i === 0) {
      const p = g.mw / NM;
      X.strokeStyle = A('a', 0.3);
      X.lineWidth = 1;
      X.beginPath();
      for (let c = 0; c < NM; c++) X.rect(g.mx + c * p + 1, g.my, p - 2, g.mh);
      X.stroke();
      FR(mX(g, REQ) - 1.5, g.my - 5, 3, g.mh + 10, A('g'));
    } else if (i === 1) {
      SR(g.mx, g.my, g.mw, g.mh, A('a', 0.45), 1.5);
      FR(kX(g, Dk) - 1.5, g.my - 5, 3, g.mh + 10, A('w'));
      FR(kX(g, JR) - 1.5, g.my - 5, 3, g.mh + 10, A('r'));
    } else {
      const p = g.mw / 16;
      X.strokeStyle = A('a', 0.3);
      X.lineWidth = 1;
      X.beginPath();
      for (let c = 0; c < 16; c++) X.rect(g.mx + c * p + 1, g.my, p - 2, g.mh);
      X.stroke();
    }
  }
  function linkStatic([x, y, w, h], i) {
    const s = `L${i + 1}`;
    FR(x, y, w * 0.36, h, A('a'));
    T(s, x + w * 0.18, y + h / 2, fB(s, w * 0.3, h * 0.56, 900), '#000', 'center', 'middle');
    SR(x + w * 0.36 + 1, y + 1, w * 0.64 - 2, h - 2, A('a', 0.6), 2);
  }
  // the status block: a header strip, then the phase in two lines
  const stGeo = ([x, y, w, h]) => ({ hh: Math.min(24 * ps, h * 0.26), x, y, w, h });
  function statusStatic(r) {
    const g = stGeo(r);
    FR(g.x, g.y, g.w, g.hh, A('a'));
    T('STATUS', g.x + 8, g.y + g.hh * 0.55, FB(g.hh * 0.62, 900), '#000', 'left', 'middle');
    T('状況', g.x + g.w - 8, g.y + g.hh * 0.55, FM(g.hh * 0.62), '#000', 'right', 'middle');
  }
  // the step ladder: six rows with arrows between them
  const stepR = ([x, y, w, h], i) => {
    const rh = h / 6;
    return [x, y + i * rh, w, rh - 8];
  };
  const stepF = (r, en, jp) => {
    const [, , w, h] = r,
      nw = h * 1.1;
    return { nw, ef: fB(en, (w - nw) * 0.46, h * 0.56, 900, 0.9), jf: fM(jp, (w - nw) * 0.44, h * 0.5) };
  };
  function stepsStatic(R) {
    STEPS.forEach(([, en, jp], i) => {
      const r = stepR(R, i),
        [x, y, w, h] = r,
        f = stepF(r, en, jp);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.4), 1.5);
      SR(x + 1, y + 1, f.nw - 2, h - 2, A('a', 0.4), 1.5);
      T(pad(i + 1), x + f.nw / 2, y + h / 2, FB(h * 0.46, 900), A('a', 0.5), 'center', 'middle');
      T(en, x + f.nw + 10, y + h / 2, f.ef, A('a', 0.5), 'left', 'middle', 0.9);
      T(jp, x + w - 8, y + h / 2, f.jf, A('a', 0.5), 'right', 'middle');
      if (i < 5) {
        X.fillStyle = A('a', 0.6);
        X.beginPath();
        X.moveTo(x + f.nw / 2 - 5, y + h + 1);
        X.lineTo(x + f.nw / 2 + 5, y + h + 1);
        X.lineTo(x + f.nw / 2, y + h + 7);
        X.closePath();
        X.fill();
      }
    });
  }
  const hopGeo = ([x, y, w, h]) => {
    const hh = Math.min(20 * ps, h * 0.14),
      rl = 26 * ps,
      tx = x + rl,
      ty = y + hh + 6,
      tw = w - rl,
      th = h - hh - 6;
    return { hh, rl, tx, ty, tw, th, cw: tw / 8, ch: th / 4 };
  };
  const hcF = g => fB('088', g.cw * 0.76, g.ch * 0.56, 800);
  function hopStatic(r) {
    const [x, y, w] = r,
      g = hopGeo(r),
      f = hcF(g);
    T(
      `HOP TABLE // SET ${pad(set)}`,
      x,
      y + g.hh / 2,
      fB(`HOP TABLE // SET ${pad(set)}`, w * 0.66, g.hh * 0.8, 900),
      A('a'),
      'left',
      'middle'
    );
    T('跳躍表', x + w, y + g.hh / 2, FM(g.hh * 0.8), A('a'), 'right', 'middle');
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 8; j++) X.rect(g.tx + j * g.cw + 1.5, g.ty + i * g.ch + 1.5, g.cw - 3, g.ch - 3);
    X.stroke();
    for (let i = 0; i < 4; i++) {
      T(
        `L${i + 1}`,
        g.tx - 5,
        g.ty + (i + 0.5) * g.ch,
        fB('L4', g.rl - 6, g.ch * 0.56, 900),
        A('a'),
        'right',
        'middle'
      );
      for (let j = 0; j < 8; j++)
        T(pad(sets[i][j], 3), g.tx + (j + 0.5) * g.cw, g.ty + (i + 0.54) * g.ch, f, A('a', 0.8), 'center', 'middle');
    }
  }
  const clkGeo = ([x, y, w, h]) => {
    const lh = Math.min(20 * ps, h * 0.3);
    return { lh, nh: Math.min(h - lh - 14, (w - 16) / w7('00:00:00', 1)), x: x + w - 8, y: y + lh + 8 };
  };
  function clockStatic(r) {
    const [x, y, w] = r,
      g = clkGeo(r);
    outline(r);
    T('T+ ELAPSED', x + 8, y + 5 + g.lh / 2, FB(g.lh * 0.8, 900), A('a'), 'left', 'middle');
    T('経過時間', x + w - 8, y + 5 + g.lh / 2, FM(g.lh * 0.8), A('a', 0.85), 'right', 'middle');
  }
  function paint(Lo) {
    titleStatic(Lo.title);
    sw.forEach(([en, jp], i) => {
      const r = Lo.eccm[i],
        [x, y, w, h] = r,
        [ef, jf] = cellF(w, h, en, jp);
      outline(r);
      T(`ECCM ${i + 1}`, x + 6, y + 5, FB(11 * ps, 800), A('a', 0.6), 'left', 'top');
      T(en, x + w / 2, y + h * 0.44, ef, A('a', 0.8), 'center', 'middle', 0.9);
      T(jp, x + w / 2, y + h * 0.76, jf, A('a', 0.8), 'center', 'middle');
    });
    Lo.ro.forEach((r, i) => roStatic(r, i));
    Lo.links.forEach((r, i) => linkStatic(r, i));
    statusStatic(Lo.status);
    stepsStatic(Lo.steps);
    hopStatic(Lo.hop);
    clockStatic(Lo.clock);
    // the waterfall's time ticks
    const [wx, wy, , wh] = Lo.wf,
      fs = 14 * ps;
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    for (let s = 0; s <= 3; s++) {
      X.moveTo(wx - 12, wy + (wh * s) / 3);
      X.lineTo(wx - 3, wy + (wh * s) / 3);
    }
    X.moveTo(wx - 3, wy);
    X.lineTo(wx - 3, wy + wh);
    X.stroke();
    for (let s = 0; s <= 3; s++)
      T(
        s ? `-${s}s` : 'NOW',
        wx - 16,
        wy + (wh * s) / 3,
        FB(fs, 800),
        A('a'),
        'right',
        s === 0 ? 'top' : s === 3 ? 'bottom' : 'middle'
      );
    // the spectrum's level scale and the frequency axis along its bottom edge
    const [sx, sy, sW, sh] = Lo.spec;
    for (const [v, f] of [
      ['-40', 1],
      ['-70', 0.5],
      ['-100', 0],
    ])
      T(v, sx - 16, sy + sh * (1 - f), FB(fs, 800), A('a', 0.9), 'right', f === 1 ? 'top' : f ? 'middle' : 'bottom');
    T('dBm', sx - 16, sy - 6, FC(fs * 0.9, 700), A('a', 0.75), 'right', 'bottom');
    X.beginPath();
    X.moveTo(sx, sy + sh + 1);
    X.lineTo(sx + sW, sy + sh + 1);
    for (let i = 0; i <= 50; i++) {
      const x = sx + (sW * i) / 50;
      X.moveTo(x, sy + sh + 1);
      X.lineTo(x, sy + sh + (i % 10 ? 6 : 12));
    }
    X.stroke();
    for (let f = 0; f <= 5; f++)
      T(
        (F0 + f / 10).toFixed(2),
        sx + (sW * f) / 5,
        sy + sh + 16,
        FB(fs * 1.05, 800),
        A('a'),
        f ? (f === 5 ? 'right' : 'center') : 'left',
        'top'
      );
    T('GHz', sx - 16, sy + sh + 16, FB(fs, 800), A('a', 0.8), 'right', 'top');
  }

  // ---- the live parts ----
  const SV = new Float32Array(NB),
    SK = new Uint8Array(NB);
  let sk = -1e9;
  function spectrum(q) {
    const k = Math.round(q * 12);
    if (k === sk) return;
    sk = k;
    for (let b = 0; b < NB; b++) {
      lev(b, q);
      SV[b] = lvV;
      SK[b] = lvK;
    }
  }
  const bx = ([x, , w], b) => x + (b / NB) * w;
  function specLive(r, q, lt) {
    const [x, y, w, h] = r,
      p = w / NB,
      fs = 14 * ps;
    spectrum(q);
    for (const kd of [0, 1, 2]) {
      X.fillStyle = kd === 0 ? A('a', 0.45) : kd === 1 ? A('g') : A('r');
      X.beginPath();
      for (let b = 0; b < NB; b++)
        if (SK[b] === kd) {
          const hh = SV[b] * h;
          X.rect(x + b * p + 0.5, y + h - hh, Math.max(1, p - 1), hh);
        }
      X.fill();
    }
    // the trace over the bars
    X.strokeStyle = A('w', 0.85);
    X.lineWidth = 1.5;
    X.beginPath();
    for (let b = 0; b < NB; b++) {
      const yy = y + h - SV[b] * h;
      if (b) X.lineTo(x + b * p, yy);
      else X.moveTo(x, yy);
      X.lineTo(x + (b + 1) * p, yy);
    }
    X.stroke();
    // the detection threshold
    const thy = y + h * (1 - 0.35);
    X.strokeStyle = A('b');
    X.lineWidth = 1.5;
    X.setLineDash([7, 5]);
    X.beginPath();
    X.moveTo(x, thy);
    X.lineTo(x + w, thy);
    X.stroke();
    X.setLineDash([]);
    TI('THRESH', x + w - 4, thy - 4, FB(fs * 0.9, 800), A('b'), 'right', 'bottom');
    // tags: the carriers and the barrage
    const tf = FB(fs * 1.1, 900),
      ty = y - 8;
    for (let i = 0; i < 4; i++) {
      const st = linkSt(i, q);
      if (st === 2 && q >= tLost[i] + 0.5) continue;
      const cx = bx(r, chan(i, q) + 0.5),
        c = st ? A('r') : A('g');
      X.fillStyle = c;
      X.beginPath();
      X.moveTo(cx - 6, ty - 9);
      X.lineTo(cx + 6, ty - 9);
      X.lineTo(cx, ty);
      X.closePath();
      X.fill();
      TI(`L${i + 1}`, cx, ty - 11, tf, c, 'center', 'bottom');
    }
    const B = barr(q);
    if (B && B.hi - B.lo > 2) {
      const x0 = bx(r, B.lo),
        x1 = bx(r, B.hi),
        yb = y + h * (1 - Math.min(0.92, B.lv)) - 12;
      X.strokeStyle = A('r');
      X.lineWidth = 2;
      X.beginPath();
      X.moveTo(x0, yb + 7);
      X.lineTo(x0, yb);
      X.lineTo(x1, yb);
      X.lineTo(x1, yb + 7);
      X.stroke();
      if (x1 - x0 > 110) {
        const f = FB(fs, 900),
          s = 'BARRAGE 弾幕',
          tw = MW(s, f) + 12;
        FR((x0 + x1) / 2 - tw / 2, yb - fs * 0.6, tw, fs * 1.2, '#000');
        TI(s, (x0 + x1) / 2, yb, f, A('r'), 'center', 'middle');
      }
    }
  }
  // the waterfall: a NB × NR picture, recomputed once an anime drawing
  const wfc = document.createElement('canvas');
  wfc.width = NB;
  wfc.height = NR;
  const wctx = wfc.getContext('2d'),
    img = wctx.createImageData(NB, NR);
  let wk = '';
  const rgb = (k, f) => {
    const h = E[k];
    return [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * f));
  };
  function wfLive(r, q, lt) {
    const key = Math.round(q * 12) + '|' + E.id;
    if (key !== wk) {
      wk = key;
      const P = [rgb('a', 0.07), rgb('a', 0.2), rgb('g', 0.55), rgb('g', 1), rgb('r', 0.5), rgb('r', 1)],
        d = img.data;
      for (let y = 0; y < NR; y++) {
        const qy = q - y / 12;
        for (let b = 0; b < NB; b++) {
          lev(b, qy);
          const c = lvK === 2 ? P[lvV > 0.6 ? 5 : 4] : lvK === 1 ? P[lvV > 0.5 ? 3 : 2] : P[lvV > 0.11 ? 1 : 0],
            o = (y * NB + b) * 4;
          d[o] = c[0];
          d[o + 1] = c[1];
          d[o + 2] = c[2];
          d[o + 3] = 255;
        }
      }
      wctx.putImageData(img, 0, 0);
    }
    const [x, y, w, h] = r;
    X.save();
    X.imageSmoothingEnabled = false;
    X.drawImage(wfc, x, y, w, h);
    X.restore();
    // the threat, on a black tab at the top right of the field
    const th =
      lt < tJ1
        ? ['NO EMITTER 妨害なし', 'g']
        : lt < tJ2
          ? ['SWEEP JAMMER 掃引妨害', 'r']
          : lt < tH + LAG / 6
            ? ['SWEEP + BARRAGE', 'r']
            : lost && lt >= tP
              ? ['FULL BAND 全域妨害', 'r']
              : ['FOLLOWER 追随妨害', 'r'];
    if (th[1] === 'g' || lt - tJ1 > 0.6 || flip(lt, 6)) {
      const f = FB(15 * ps, 900),
        tw = MW(th[0], f) + 20;
      FR(x + w - tw, y, tw, 15 * ps + 14, '#000');
      TI(th[0], x + w - 10, y + 7, f, A(th[1]), 'right', 'top');
    }
  }
  function ribbonLive(Lo, lt, q, K) {
    // the ECCM cells fill as each mode engages (on twos while it switches)
    sw.forEach(([en, jp, t0], i) => {
      if (lt < t0) return;
      const [x, y, w, h] = Lo.eccm[i],
        [ef, jf] = cellF(w, h, en, jp),
        eng = lt < t0 + 6 * AF;
      if (eng && !flip(lt - t0, 12)) return;
      FR(x + 3, y + 3, w - 6, h - 6, A(eng ? 'b' : lost && lt >= tEnd ? 'r' : 'g'));
      TI(`ECCM ${i + 1}`, x + 6, y + 5, FB(11 * ps, 800), '#000', 'left', 'top');
      TI(en, x + w / 2, y + h * 0.44, ef, '#000', 'center', 'middle', 0.9);
      TI(jp, x + w / 2, y + h * 0.76, jf, '#000', 'center', 'middle');
    });
    // the readouts: S/J against its requirement, burn-through against the far station, the hop rate
    const v = sjr(lt),
      h = hop(q),
      words = (g, en, jp, c) => {
        TI(en, g.wx, g.wy, FB(g.fs * 1.05, 900), c, 'left', 'top');
        TI(jp, g.wx, g.wy + g.fs * 1.3 + 2, FM(g.fs), c, 'left', 'top');
      };
    {
      const g = roGeo(Lo.ro[0]);
      if (v === null) {
        K.num7(' --.-', g.nx, g.ny, g.nh, A('a', 0.5), 'right');
        words(g, 'NO THREAT', '脅威なし', A('g'));
      } else {
        const ok = v >= REQ,
          n = Math.round(((clamp(v, -20, 20) + 20) / 40) * NM),
          p = g.mw / NM;
        X.fillStyle = ok ? A('g') : A('r');
        X.beginPath();
        for (let c = 0; c < n; c++) X.rect(g.mx + c * p + 2, g.my + 2, p - 4, g.mh - 4);
        X.fill();
        K.num7((v < 0 ? '-' : ' ') + pad(Math.abs(v).toFixed(1), 4), g.nx, g.ny, g.nh, ok ? A('g') : A('r'), 'right');
        if (ok || flip(lt, 3))
          words(g, ok ? 'ABOVE REQ' : 'BELOW REQ', ok ? '所要値以上' : '所要値未満', ok ? A('g') : A('r'));
      }
    }
    {
      const g = roGeo(Lo.ro[1]);
      if (v === null) K.num7('--.-', g.nx, g.ny, g.nh, A('a', 0.5), 'right');
      else {
        const b = btr(v),
          ok = b >= Dk;
        FR(g.mx + 3, g.my + 3, Math.max(0, kX(g, b) - g.mx - 6), g.mh - 6, ok ? A('g') : A('r'));
        K.num7(pad(b.toFixed(1), 4), g.nx, g.ny, g.nh, ok ? A('g') : A('r'), 'right');
        if (ok || flip(lt, 3))
          words(g, ok ? 'IN RANGE' : 'OUT OF RANGE', ok ? '通信可能' : '通信不能', ok ? A('g') : A('r'));
      }
    }
    {
      const g = roGeo(Lo.ro[2]),
        p = g.mw / 16;
      K.num7(
        h < 0 ? '0000' : lt < tP ? '0100' : lt < tP + 0.6 ? '0400' : '1600',
        g.nx,
        g.ny,
        g.nh,
        h < 0 ? A('a', 0.5) : A('w'),
        'right'
      );
      if (h >= 0) FR(g.mx + (h % 16) * p + 2, g.my + 2, p - 4, g.mh - 4, A('g'));
      words(g, h < 0 ? 'FIXED' : 'HOPPING', h < 0 ? '固定周波数' : '跳躍中', h < 0 ? A('a') : A('g'));
    }
    // the four links
    Lo.links.forEach(([x0, y, w0, hh], i) => {
      const x = x0 + w0 * 0.36,
        w = w0 * 0.64,
        st = linkSt(i, q),
        [s, k] = st === 0 ? ['OK', 'g'] : st === 1 ? ['JAM', 'r'] : ['LOST', 'r'],
        f = fB('LOST', w - 14, hh * 0.56, 900);
      if (st < 2) {
        FR(x + 3, y + 3, w - 6, hh - 6, A(k));
        TI(s, x + w / 2, y + hh / 2, f, '#000', 'center', 'middle');
      } else if (lt - tLost[i] > 0.75 || flip(lt - tLost[i], 6))
        TI(s, x + w / 2, y + hh / 2, f, A('r'), 'center', 'middle');
    });
  }
  // the status: the phase in two lines; an alert swaps colour and black at 2.5 a second (a large area); the ending
  // swaps for 1.2 s, then holds solid
  function statusLive(r, lt) {
    const g = stGeo(r),
      i = PH.findIndex(p => lt < p[0]),
      [, en, jp, k] = PH[i],
      tBeg = i ? PH[i - 1][0] : 0,
      alert = k === 'r' && i < PH.length - 1,
      fin = i === PH.length - 1,
      inv = alert ? flip(lt - tBeg, 5) : fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : false,
      c = inv ? '#000' : A(k),
      y = g.y + g.hh + 4,
      h = g.h - g.hh - 4;
    if (inv) FR(g.x, y, g.w, h, A(k));
    SR(g.x + 1, y + 1, g.w - 2, h - 2, A(k), 2.5);
    if (i > 0 && lt - tBeg < 2 * AF) return;
    const es = fitK(en, z => FB(z, 900), g.w - 20, h * 0.42, 0.86, 'se'),
      js = fitK(jp, z => FM(z), g.w - 20, h * 0.34, 1, 'sj');
    TI(en, g.x + 10, y + h * 0.32, FB(es, 900), c, 'left', 'middle', 0.86);
    TI(jp, g.x + 10, y + h * 0.74, FM(js), c, 'left', 'middle');
    TI(
      `${pad(i + 1)}/${pad(PH.length)}`,
      g.x + g.w - 8,
      y + h - 6,
      FB(Math.min(13 * ps, h * 0.16), 800),
      c,
      'right',
      'alphabetic'
    );
  }
  // the ladder: steps done are outlined in their colour, the current one filled (its first 0.8 s swapping at 2.5 Hz)
  function stepsLive(R, lt) {
    STEPS.forEach(([t0, en, jp, k], i) => {
      if (lt < t0) return;
      const r = stepR(R, i),
        [x, y, w, h] = r,
        f = stepF(r, en, jp),
        cur = i === 5 || lt < STEPS[i + 1][0],
        on = cur && (lt - t0 > 0.8 || flip(lt - t0, 5)),
        c = on ? '#000' : A(k);
      if (on) FR(x, y, w, h, A(k));
      else {
        SR(x + 1, y + 1, w - 2, h - 2, A(k), 2);
        SR(x + 1, y + 1, f.nw - 2, h - 2, A(k), 2);
      }
      TI(pad(i + 1), x + f.nw / 2, y + h / 2, FB(h * 0.46, 900), c, 'center', 'middle');
      TI(en, x + f.nw + 10, y + h / 2, f.ef, c, 'left', 'middle', 0.9);
      TI(jp, x + w - 8, y + h / 2, f.jf, c, 'right', 'middle');
    });
  }
  function hopLive(r, lt, q) {
    const g = hopGeo(r),
      h = hop(q),
      f = hcF(g);
    if (h >= 0) {
      const j = h % 8;
      for (let i = 0; i < 4; i++) {
        if (lost && q >= tLost[i]) continue;
        const x = g.tx + j * g.cw,
          y = g.ty + i * g.ch;
        FR(x + 2, y + 2, g.cw - 4, g.ch - 4, A('g'));
        TI(pad(sets[i][j], 3), x + g.cw / 2, y + g.ch * 0.54, f, '#000', 'center', 'middle');
      }
      // the follower, LAG hops behind
      if (h >= LAG) {
        const jj = (h - LAG) % 8;
        X.strokeStyle = A('r');
        X.lineWidth = 3;
        X.beginPath();
        for (let i = 0; i < 4; i++) X.rect(g.tx + jj * g.cw + 3, g.ty + i * g.ch + 3, g.cw - 6, g.ch - 6);
        X.stroke();
      }
    } else if (lt >= tE && flip(lt, 6))
      TI(
        'LOADING 装填中',
        g.tx + g.tw / 2,
        g.ty + g.th / 2,
        fB('LOADING 装填中', g.tw * 0.7, g.ch * 0.8, 900),
        A('b'),
        'center',
        'middle'
      );
  }

  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  // a giant bilingual plate cut in over the field: the Japanese word over the English, in a ruled box
  function plate(cx, cy, pw, ph, jp, en, k, inv) {
    const bg = inv ? A(k) : '#000',
      c = inv ? '#000' : A(k);
    FR(cx - pw / 2, cy - ph / 2, pw, ph, bg);
    SR(cx - pw / 2 + 2, cy - ph / 2 + 2, pw - 4, ph - 4, A(k), 4);
    SR(cx - pw / 2 + 12, cy - ph / 2 + 12, pw - 24, ph - 24, c, 2);
    const js = fitK(jp, z => FM(z), pw * 0.82, ph * 0.5, 1, 'pj'),
      es = fitK(en, z => FB(z, 900), pw * 0.76, ph * 0.2, 1, 'pe');
    TI(jp, cx, cy - ph * 0.1, FM(js), c, 'center', 'middle', 1, 1.5);
    TI(en, cx, cy + ph * 0.3, FB(es, 900), c, 'center', 'middle');
  }
  function plates(Lo, lt, dw, dh) {
    const [wx, wy, ww, wh] = Lo.wf,
      cx = wx + ww / 2,
      cy = wy + wh / 2,
      pw = Lo.port ? ww * 0.9 : Math.min(ww * 0.62, 860),
      ph = Math.min(wh * 0.8, pw * (Lo.port ? 0.5 : 0.4));
    if (strobe(lt - tJ2, 5, [1, 1, 1, 1, 5], false)) plate(cx, cy, pw, ph, '妨害', 'JAMMED', 'r', false);
    if (lt < tEnd) return;
    const u = lt - tEnd;
    if (!lost) {
      if (strobe(u, 5, [1, 1, 1, 1], true)) plate(cx, cy, pw, ph, '通信確保', 'LINK HELD', 'g', u > 0.8);
      return;
    }
    // the loss fills the screen: red and black swap at 2.5 a second for 1.2 s, then it holds red
    const inv = u > 1.2 || flip(u, 5),
      c = inv ? '#000' : A('r');
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.fillStyle = inv ? A('r') : '#000';
    X.fillRect(0, 0, X.canvas.width, X.canvas.height);
    X.restore();
    SR(24, 24, dw - 48, dh - 48, c, 4);
    const js = fitK('回線喪失', z => FM(z), dw * 0.86, dh * (Lo.port ? 0.22 : 0.42), 1, 'lj'),
      es = fitK('LINK LOST', z => FB(z, 900), dw * 0.7, dh * (Lo.port ? 0.09 : 0.15), 1, 'le'),
      sub = 'ALL CARRIERS BURIED // 全回線途絶',
      ss = fitK(sub, z => FB(z, 900), dw * 0.7, 30 * ps, 1, 'ls');
    if (Lo.port) {
      // portrait: the word in two lines of two, filling the height
      const ps2 = fitK('回線', z => FM(z), dw * 0.8, dh * 0.24, 1, 'lp');
      TI('回線', dw / 2, dh * 0.24, FM(ps2), c, 'center', 'middle', 1, 2);
      TI('喪失', dw / 2, dh * 0.47, FM(ps2), c, 'center', 'middle', 1, 2);
    } else TI('回線喪失', dw / 2, dh * 0.42, FM(js), c, 'center', 'middle', 1, 2);
    TI('LINK LOST', dw / 2, dh * (Lo.port ? 0.66 : 0.73), FB(es, 900), c, 'center', 'middle');
    TI(sub, dw / 2, dh * (Lo.port ? 0.75 : 0.86), FB(ss, 900), c, 'center', 'middle');
  }

  const K = kit();
  return flickered({
    dur,
    draw(lt) {
      const q = quant(lt, 12),
        h = hop(q);
      once('in', true, () => (sfx('stat'), sfx('fan')));
      once('j1', lt >= tJ1, () => (sfx('alarm'), chatS('relay')));
      once('j2', lt >= tJ2, () => (sfx('radio'), sfx('ng')));
      once('tbl', lt >= tE, () => sfx('punch'));
      sw.forEach((s, i) => once('sw' + i, lt >= s[2], () => sfx(i % 2 ? 'relay' : 'stepper')));
      once('h' + h, h >= 0, () => chatS('tick', h % 2 === 0));
      once('p', lt >= tP, () => (lost ? sfx('alarm3') : sfx('lock')));
      if (lost) tLost.forEach((t, i) => once('l' + i, lt >= t, () => chatS('stamp')));
      once('fin', lt >= tEnd, () => (lost ? sfx('down') : sfx('ok')));

      const [dw, dh, port] = space();
      ps = port ? 1.3 : 1;
      const Lo = layout(dw, dh, port);
      K.layer(dw, dh, () => paint(Lo));
      {
        const f = Math.floor(lt * 24) + clk0 * 24,
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
          g = clkGeo(Lo.clock);
        K.num7(clk, g.x, g.y, g.nh, A('w'), 'right');
      }
      ribbonLive(Lo, lt, q, K);
      statusLive(Lo.status, lt);
      stepsLive(Lo.steps, lt);
      hopLive(Lo.hop, lt, q);
      wfLive(Lo.wf, q, lt);
      specLive(Lo.spec, q, lt);
      plates(Lo, lt, dw, dh);
      X.restore();
    },
  });
});
