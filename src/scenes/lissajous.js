import { H, W, X, retarget } from '../core/canvas.js';
import { A, CEL, E } from '../core/era.js';
import { TAU, chance, clamp, hash, lerp, mkOnce, n1, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { FB, FC, FM, MW, T, TS, fit } from '../core/type.js';
import { FR, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Sync oscilloscope (同期波形監視). Not in the reference videos: an original screen in the monitors' vocabulary.
   A dual-channel scope in X-Y mode on an 8 × 8 graticule: CH1 drives the beam across, CH2 up and down, so the trace
   is the Lissajous figure of the two signals. Beside it a column of reference figures (1:1, 3:2, 2:1 …), the two
   channels as time traces, and the readouts: frequency ratio, phase difference (位相差) and the sync rate with a
   20-cell bar. A status band names the phase.
   The arc, in four stages:
   - SEARCHING (red): the ratio wanders far from 1 and the phase rolls; the figure is a noisy, distorted tangle;
   - CONVERGING (amber): the ratio eases toward 1, catching for a moment on each simple ratio it passes (the
     reference cell lights), the tangle opens out and the noise and distortion die away;
   - PHASE ALIGN: at 1:1 the phase rings in toward its target like a loop settling;
   - SYNC LOCKED (mint): a clean circle (phase 90°, 60 % of showings) or a diagonal line (0°); 100.0 %, and the
     SYNC LOCKED / 同期完了 plate flashes three times (2.4 Hz) and holds.
   Everything that moves is drawn on twos (12 drawings a second) into one layer over a copy of the static one (the
   graticules, frames and labels, drawn once per size); each display frame is one copy of that layer. The scope keeps
   the previous drawing as a dim afterimage, a fixed two-exposure in place of a phosphor fade. */
const AF = 1 / 24;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) => FB(fit(s, z => FB(z, w), maxW, maxS, sx), w),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) => FC(fit(s, z => FC(z, 700), maxW, maxS), 700);

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
function layout(dw, dh, port) {
  const M = 32,
    G = 18,
    RW = 112;
  if (!port) {
    const head = [M, 22, dw - 2 * M, 100],
      foot = [M, dh - 22 - 88, dw - 2 * M, 88],
      y0 = head[1] + head[3] + 22,
      bh = foot[1] - 22 - y0,
      ref = dw >= 1450 ? [M + bh + G, y0, RW, bh] : null,
      rx = (ref ? ref[0] + RW : M + bh) + G,
      rw = dw - M - rx,
      ch = Math.round(bh * 0.25);
    return {
      head,
      foot,
      sc: [M, y0, bh, bh],
      ref,
      ch1: [rx, y0, rw, ch],
      ch2: [rx, y0 + ch + 14, rw, ch],
      rd: [rx, y0 + 2 * (ch + 14), rw, bh - 2 * (ch + 14)],
      port,
    };
  }
  const head = [M, 24, dw - 2 * M, 116],
    foot = [M, dh - 24 - 100, dw - 2 * M, 100],
    y0 = head[1] + head[3] + 24,
    rdH = 250,
    chH = 150,
    by = foot[1] - 24 - rdH - 14 - chH,
    side = Math.min(dw - 2 * M, by - 24 - y0),
    hasRef = dw - 2 * M - side >= RW + G,
    tot = side + (hasRef ? RW + G : 0),
    sx = M + (dw - 2 * M - tot) / 2,
    sy = y0 + (by - 24 - y0 - side) / 2,
    cw = (dw - 2 * M - 14) / 2;
  return {
    head,
    foot,
    sc: [sx, sy, side, side],
    ref: hasRef ? [sx + side + G, sy, RW, side] : null,
    ch1: [M, by, cw, chH],
    ch2: [M + cw + 14, by, cw, chH],
    rd: [M, by + chH + 14, dw - 2 * M, rdH],
    port,
  };
}

// seven-segment number with '.' (seven() has none); returns the width
function segNum(s, x, y, h, on, al = 'right') {
  const dw = h * 0.52,
    sp = h * 0.14,
    gp = h * 0.26,
    off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07);
  let w = -sp;
  for (const c of s) w += c === '.' ? gp - sp : dw + sp;
  let px = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  for (const c of s) {
    if (c === '.') {
      FR(px - sp + gp * 0.2, y + h * 0.88, h * 0.12, h * 0.12, on);
      px += gp - sp;
      continue;
    }
    seven(c, px, y, h, on, off);
    px += dw + sp;
  }
  return w;
}
const wrap = a => a - TAU * Math.round(a / TAU); // to (-π, π]

EV('lissajous', { tv: 1.3, eoe: 1.1, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    circ = pin === 'circle' || (pin !== 'line' && chance(0.6)),
    phT = circ ? Math.PI / 2 : 0, // the target phase: a circle, or the diagonal line
    up = chance(0.7), // CH1 starts above CH2 in frequency (ratio > 1), or below
    r0 = up ? rr(1.7, 2.8) : rr(0.4, 0.62),
    REFS = up
      ? [
          [1, 1],
          [3, 2],
          [2, 1],
          [5, 2],
          [3, 1],
        ]
      : [
          [1, 1],
          [2, 3],
          [1, 2],
          [2, 5],
          [1, 3],
        ],
    f2 = pick([50, 60, 120, 400]),
    sd = rr(0, 50),
    ph0 = rr(0, TAU),
    roll = rr(2.2, 3) * (chance(0.5) ? 1 : -1), // phase roll in rad/s while searching
    tA = rr(2.1, 2.6), // end of SEARCHING
    tB = tA + rr(2.7, 3.2), // ratio at 1
    tC = tB + rr(1.3, 1.6), // phase settled: LOCK
    DUR = tC + rr(2.3, 2.7),
    hh = ri(0, 23),
    mm = ri(0, 59),
    unit = pick(['EVA-01', 'EVA-00', 'EVA-02', 'MAGI-2']);
  const rSearch = t => r0 * (1 + 0.09 * n1(t * 0.8 + sd) + 0.03 * n1(t * 2.9 + sd * 2)),
    rA = rSearch(tA),
    // the ratio while converging, pulled for a moment onto each simple ratio it passes
    rConv = u => {
      const e = 1 - (1 - u) ** 2.1;
      let r = 1 + (rA - 1) * (1 - e) * (1 + 0.04 * n1(u * 9 + sd));
      for (const [p, q] of REFS) {
        const c = p / q;
        if (c !== 1 && Math.abs(r - c) < 0.05 * c) r = c + (r - c) * 0.12;
      }
      return r;
    },
    phAt = t => (t < tA ? ph0 + roll * t : ph0 + roll * tA + roll * (t - tA) * (1 - 0.45 * clamp((t - tA) / (tB - tA), 0, 1))),
    phB = phAt(tB),
    dPh = wrap(phB - phT) || 0.8;
  // the two signals at time t (the caller steps t on twos)
  function sig(t) {
    if (t < tA) {
      const n = 0.5 + 0.5 * n1(t * 1.7 + sd);
      return { st: 0, r: rSearch(t), ph: phAt(t), ax: 0.72 + 0.1 * n1(t * 1.1 + 3), ay: 0.8 + 0.06 * n1(t * 0.9 + 9), h3: 0.2, jit: 0.035, K: 5, sync: 6 + 14 * n };
    }
    if (t < tB) {
      const u = (t - tA) / (tB - tA),
        r = rConv(u),
        near = REFS.some(([p, q]) => p !== q && Math.abs(r - p / q) < 1e-3 * (p / q) * 7),
        k = 1 - u;
      return {
        st: 1,
        r,
        ph: phAt(t),
        ax: 0.75 + 0.07 * k * n1(t * 1.1 + 3),
        ay: 0.75 + 0.05 * k * n1(t * 0.9 + 9),
        h3: 0.2 * k * k,
        jit: 0.035 * k * k,
        K: 4,
        sync: lerp(22, 86, 1 - k * k) + (near ? 5 : 0) + 1.5 * n1(t * 5 + sd),
        near,
      };
    }
    if (t < tC) {
      // at 1:1 the phase rings in: a damped swing about the target
      const u = (t - tB) / (tC - tB),
        e = Math.exp(-3.2 * u) * Math.cos(7.5 * u) * (1 - u * u),
        ph = phT + dPh * e;
      return { st: 2, r: 1 + 0.004 * (1 - u), ph, ax: 0.75, ay: 0.75, h3: 0, jit: 0, K: 3, sync: 99.9 - 13 * Math.abs(e) };
    }
    return { st: 3, r: 1, ph: phT, ax: 0.75, ay: 0.75, h3: 0, jit: 0, K: 1, sync: 100 };
  }
  const STG = [
    ['SEARCHING', '探索中', 'r'],
    ['CONVERGING', '収束中', 'b'],
    ['PHASE ALIGN', '位相調整', 'b'],
    ['SYNC LOCKED', '同期完了', 'g'],
  ];

  /* ---------- drawing parts (design units) ---------- */
  // the X-Y figure, unit radius R about cx, cy; af seeds the noise
  function figure(s, cx, cy, R, af) {
    const N = s.K * 180,
      g = 1 / (1 + s.h3);
    X.beginPath();
    for (let i = 0; i <= N; i++) {
      const th = (i / 180) * TAU,
        a = s.r * th + s.ph,
        x = s.ax * (Math.sin(a) + s.h3 * Math.sin(3 * a + 0.7)) * g + (s.jit ? s.jit * (hash(i * 0.73 + af * 3.1) - 0.5) : 0),
        y = s.ay * Math.sin(th) + (s.jit ? s.jit * (hash(i * 1.37 + af * 7.7) - 0.5) : 0);
      if (i) X.lineTo(cx + x * R, cy - y * R);
      else X.moveTo(cx + x * R, cy - y * R);
    }
    X.stroke();
  }
  // one channel against time: 3 cycles of CH2 across the window; CH1 at the ratio, shifted by the phase
  function trace(s, ch, x, y, w, h, af) {
    const N = 240,
      g = 1 / (1 + s.h3);
    X.beginPath();
    for (let i = 0; i <= N; i++) {
      const tau = i / N,
        th = tau * 3 * TAU;
      let v;
      if (ch === 1) {
        const a = s.r * th + s.ph;
        v = s.ax * (Math.sin(a) + s.h3 * Math.sin(3 * a + 0.7)) * g;
      } else v = s.ay * Math.sin(th);
      if (s.jit) v += s.jit * (hash(i * 0.91 + af * (ch === 1 ? 2.3 : 5.9)) - 0.5) * 1.6;
      const px = x + tau * w,
        py = y + h / 2 - v * h * 0.5;
      if (i) X.lineTo(px, py);
      else X.moveTo(px, py);
    }
    X.stroke();
  }
  function graticule(x, y, w, h, nx, ny, minor, c, cm) {
    X.strokeStyle = cm;
    X.lineWidth = 1.2;
    X.beginPath();
    for (let i = 1; i < nx; i++) {
      const px = x + (w * i) / nx;
      X.moveTo(px, y);
      X.lineTo(px, y + h);
    }
    for (let j = 1; j < ny; j++) {
      const py = y + (h * j) / ny;
      X.moveTo(x, py);
      X.lineTo(x + w, py);
    }
    X.stroke();
    // the centre axes with minor ticks, five to a division
    X.strokeStyle = c;
    X.lineWidth = 2;
    const cx = x + w / 2,
      cy = y + h / 2,
      tl = Math.min(w / nx, h / ny) * 0.09;
    X.beginPath();
    X.moveTo(x, cy);
    X.lineTo(x + w, cy);
    X.moveTo(cx, y);
    X.lineTo(cx, y + h);
    if (minor) {
      for (let i = 1; i < nx * 5; i++) {
        const px = x + (w * i) / (nx * 5);
        X.moveTo(px, cy - tl);
        X.lineTo(px, cy + tl);
      }
      for (let j = 1; j < ny * 5; j++) {
        const py = y + (h * j) / (ny * 5);
        X.moveTo(cx - tl, py);
        X.lineTo(cx + tl, py);
      }
    }
    X.stroke();
  }
  // a small reference figure p:q at phase 90°
  function refFig(p, q, cx, cy, R) {
    X.beginPath();
    for (let i = 0; i <= 240; i++) {
      const th = (i / 240) * TAU,
        x = Math.sin(p * th + Math.PI / 2 / q),
        y = Math.sin(q * th);
      if (i) X.lineTo(cx + x * R, cy - y * R);
      else X.moveTo(cx + x * R, cy - y * R);
    }
    X.stroke();
  }
  // where the parts of the readout panel go
  const rdRows = ([x, y, w, h]) => {
    const g = 10,
      r1 = (h - 2 * g) * 0.3,
      r3 = h - 2 * g - 2 * r1;
    return [
      [x, y, w, r1],
      [x, y + r1 + g, w, r1],
      [x, y + 2 * (r1 + g), w, r3],
    ];
  };

  /* ---------- static layer ---------- */
  let lay = null,
    layKey = '';
  const keyOf = () => {
    const c = X.canvas,
      m = X.getTransform();
    return [c.width, c.height, W, H, E.id, m.a, m.e, m.f].join('|');
  };
  function layerFor(cv, draw) {
    const c = X.canvas,
      m = X.getTransform();
    if (cv.width !== c.width || cv.height !== c.height) {
      cv.width = c.width;
      cv.height = c.height;
    }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    const back = retarget(g, W, H);
    try {
      draw(g, m);
    } finally {
      back();
    }
    return cv;
  }
  function staticLayer(Lo) {
    const key = keyOf();
    if (lay && key === layKey) return lay;
    lay = layerFor(lay || document.createElement('canvas'), (g, m) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.setTransform(m);
      drawStatic(Lo);
    });
    layKey = key;
    return lay;
  }
  function drawStatic(Lo) {
    const ac = A('a'),
      dim = A('a', 0.32);
    // header
    {
      const [x, y, w, h] = Lo.head,
        bw = w * (Lo.port ? 0.42 : 0.3),
        t1 = 'SYNC SCOPE';
      FR(x, y, bw, h, ac);
      T(t1, x + bw / 2, y + h * 0.54, fB(t1, bw * 0.9, h * 0.8, 900, 0.78), '#000', 'center', 'middle', 0.78);
      const jx = x + bw + 20,
        jw = w * 0.76 - bw - 36,
        j1 = '同期波形監視',
        j2 = 'DUAL-CHANNEL OSCILLOSCOPE // X-Y MODE';
      TS(j1, jx, y + h * 0.36, fM(j1, jw, h * 0.44), ac, 1, 'left', 'middle');
      T(j2, jx, y + h * 0.8, fC(j2, jw, h * 0.24), ac, 'left', 'middle');
      const bx = x + w * 0.79,
        bw2 = w * 0.21;
      SR(bx, y + 2, bw2 - 2, h - 4, ac, 3);
      T(unit, bx + 14, y + h * 0.27, fB(unit, bw2 * 0.45, h * 0.28, 900), ac, 'left', 'middle');
      if (bw2 > 250) T('CH1 × CH2', bx + bw2 - 14, y + h * 0.27, fB('CH1 × CH2', bw2 * 0.4, h * 0.22, 800), ac, 'right', 'middle');
    }
    // the scope: frame, graticule, corner labels
    {
      const [x, y, s] = Lo.sc,
        p = s * 0.04,
        gx = x + p,
        gy = y + p,
        gs = s - 2 * p;
      SR(x, y, s, s, ac, 3);
      graticule(gx, gy, gs, gs, 8, 8, true, A('a', 0.75), dim);
      SR(gx, gy, gs, gs, A('a', 0.75), 1.5);
      const f = Math.max(11, s * 0.026);
      T('X-Y', gx + 8, gy + f * 0.9, FB(f * 1.2, 900), ac, 'left', 'middle');
      T('Y ▶ CH2  0.5V/DIV', gx + gs - 8, gy + f * 0.9, FB(f, 800), ac, 'right', 'middle');
      T('X ▶ CH1  0.5V/DIV', gx + 8, gy + gs - f * 0.8, FB(f, 800), ac, 'left', 'middle');
      TS('リサージュ', gx + gs - 8, gy + gs - f * 0.9, FM(f * 1.1), ac, 0.4, 'right', 'middle');
    }
    // reference figures
    if (Lo.ref) {
      const [x, y, w, h] = Lo.ref,
        ch = h / REFS.length;
      REFS.forEach(([p, q], i) => {
        const cy = y + ch * i;
        SR(x, cy + 3, w, ch - 6, ac, 2);
        X.strokeStyle = A('a', 0.85);
        X.lineWidth = 1.6;
        refFig(p, q, x + w / 2, cy + 3 + (ch - 6) * 0.42, Math.min(w, ch) * 0.3);
        T(`${p}:${q}`, x + w / 2, cy + ch - 18, FB(Math.min(20, ch * 0.16), 900), ac, 'center', 'middle');
      });
    }
    // channel panels
    const chan = ([x, y, w, h], n, ax, jp) => {
      SR(x, y, w, h, ac, 2.5);
      const sh = Math.min(34, h * 0.24);
      FR(x, y, 74, sh, ac);
      T('CH' + n, x + 37, y + sh / 2 + 1, fB('CH' + n, 60, sh * 0.72, 900), '#000', 'center', 'middle');
      T(ax, x + 86, y + sh / 2 + 1, FB(sh * 0.62, 900), ac, 'left', 'middle');
      TS(jp, x + 86 + sh * 0.7, y + sh / 2 + 1, fM(jp, w * 0.22, sh * 0.56), ac, 0.4, 'left', 'middle');
      const wx = x + 10,
        wy = y + sh + 8,
        ww = w - 20,
        wh = h - sh - 16;
      graticule(wx, wy, ww, wh, 10, 4, false, A('a', 0.6), dim);
      SR(wx, wy, ww, wh, A('a', 0.6), 1.2);
    };
    chan(Lo.ch1, 1, 'X', '水平入力');
    chan(Lo.ch2, 2, 'Y', '垂直入力');
    // readout labels
    {
      const RL = [
        ['RATIO', '周波数比'],
        ['PHASE', '位相差'],
        ['SYNC', '同期率'],
      ];
      rdRows(Lo.rd).forEach(([x, y, w, h], i) => {
        SR(x, y, w, h, ac, 2.5);
        const lh = Math.min(h * 0.44, 40),
          lw = Math.min(w * 0.3, 150);
        if (i === 2) {
          FR(x, y, lw, lh, ac);
          T(RL[i][0], x + 10, y + lh / 2 + 1, fB(RL[i][0], lw - 20, lh * 0.72, 900), '#000', 'left', 'middle');
        } else T(RL[i][0], x + 10, y + lh / 2 + 2, fB(RL[i][0], lw - 20, lh * 0.72, 900), ac, 'left', 'middle');
        // (the sync row's bar takes the bottom, so its Japanese label sits beside the plate)
        if (i === 2) TS(RL[i][1], x + lw + 12, y + lh / 2 + 1, fM(RL[i][1], lw, lh * 0.62), ac, 0.5, 'left', 'middle');
        else TS(RL[i][1], x + 10, y + lh + (h - lh) * 0.5, fM(RL[i][1], lw, lh * 0.62), ac, 0.5, 'left', 'middle');
      });
    }
    // status band
    {
      const [x, y, w, h] = Lo.foot,
        lw = w * (Lo.port ? 0.2 : 0.14);
      SR(x, y, w, h, ac, 3);
      FR(x + 7, y + 7, lw, h - 14, ac);
      T('STATUS', x + 7 + lw / 2, y + h * 0.36, fB('STATUS', lw * 0.8, h * 0.24, 900), '#000', 'center', 'middle');
      TS('状況', x + 7 + lw / 2, y + h * 0.7, FM(Math.min(h * 0.26, lw * 0.35)), '#000', 0.6, 'center', 'middle');
    }
  }

  /* ---------- the layer of everything that moves, redrawn on twos ---------- */
  let dyn = null,
    dynKey = '';
  function frameLayer(Lo, sl, q, af) {
    const key = keyOf() + '|' + q;
    if (dyn && key === dynKey) return dyn;
    dyn = layerFor(dyn || document.createElement('canvas'), (g, m) => {
      g.drawImage(sl, 0, 0);
      g.setTransform(m);
      drawMoving(Lo, q, af);
    });
    dynKey = key;
    return dyn;
  }
  function drawMoving(Lo, q, af) {
    const s = sig(q),
      sp = sig(Math.max(0, q - 1 / 12)),
      [nm, jp, k] = STG[s.st],
      col = A(k);
    // the scope: the last drawing as a dim afterimage, then this one
    {
      const [x, y, S] = Lo.sc,
        p = S * 0.04,
        gs = S - 2 * p,
        cx = x + S / 2,
        cy = y + S / 2,
        R = gs / 2;
      X.save();
      X.beginPath();
      X.rect(x + p, y + p, gs, gs);
      X.clip();
      X.lineJoin = 'round';
      if (s.st < 3) {
        X.strokeStyle = A(STG[sp.st][2], 0.32);
        X.lineWidth = Math.max(1.5, S * 0.004);
        figure(sp, cx, cy, R, af - 2);
      }
      X.strokeStyle = col;
      X.lineWidth = Math.max(2, S * (s.st === 3 ? 0.008 : 0.0055));
      figure(s, cx, cy, R, af);
      X.restore();
    }
    // the reference cell the ratio is on lights up
    if (Lo.ref) {
      const [x, y, w, h] = Lo.ref,
        ch = h / REFS.length;
      REFS.forEach(([p2, q2], i) => {
        const on = Math.abs(s.r - p2 / q2) < 0.006 * (p2 / q2);
        if (!on) return;
        const cy = y + ch * i,
          c = A(s.st === 3 ? 'g' : 'b'),
          fs = Math.min(20, ch * 0.16);
        SR(x - 3, cy, w + 6, ch, c, 4);
        FR(x + w * 0.2, cy + ch - 18 - fs * 0.7, w * 0.6, fs * 1.4, c);
        T(`${p2}:${q2}`, x + w / 2, cy + ch - 18, FB(fs, 900), '#000', 'center', 'middle');
      });
    }
    // the channels against time, with their frequencies
    for (const [n, P] of [
      [1, Lo.ch1],
      [2, Lo.ch2],
    ]) {
      const [x, y, w, h] = P,
        sh = Math.min(34, h * 0.24),
        wx = x + 10,
        wy = y + sh + 8,
        ww = w - 20,
        wh = h - sh - 16;
      X.save();
      X.beginPath();
      X.rect(wx, wy, ww, wh);
      X.clip();
      X.strokeStyle = n === 1 ? col : A('w');
      X.lineWidth = 2.2;
      X.lineJoin = 'round';
      trace(s, n, wx, wy, ww, wh, af);
      X.restore();
      const f = n === 1 ? f2 * s.r : f2,
        fs = (f >= 1000 ? f.toFixed(1) : f >= 100 ? f.toFixed(2) : pad(f.toFixed(2), 5)) + ' Hz',
        tf = FB(Math.min(22, sh * 0.66), 800);
      T(fs, x + w - 12, y + sh / 2 + 2, tf, n === 1 ? col : A('w'), 'right', 'middle');
      if (n === 2 && w > 300) T('REF', x + w - 24 - MW(fs, tf), y + sh / 2 + 2, FB(Math.min(16, sh * 0.5), 800), A('a'), 'right', 'middle');
    }
    // readouts
    {
      const [r1, r2, r3] = rdRows(Lo.rd),
        val = ([x, y, w, h], str, unitS, c, hf = 0.56) => {
          const dh = Math.min(h * hf, w * 0.1),
            uw = MW(unitS, FB(dh * 0.6, 900));
          T(unitS, x + w - 12, y + h / 2 + dh * 0.12, FB(dh * 0.6, 900), c, 'right', 'middle');
          segNum(str, x + w - 22 - uw, y + h / 2 - dh / 2, dh, c);
        };
      val(r1, s.st === 3 ? '1.000' : s.r.toFixed(3), ': 1', s.st === 3 ? A('g') : A('w'));
      const deg = ((((s.ph * 180) / Math.PI) % 360) + 360) % 360;
      val(r2, pad(deg.toFixed(1), 5), '°', s.st === 3 ? A('g') : A('w'));
      const [x, y, w, h] = r3,
        sy = Math.min(100, s.sync),
        bh = h * 0.26,
        bx = x + 12,
        bw = w - 24,
        by = y + h - bh - 12,
        n = Math.floor(sy / 5);
      val([x, y, w, h - bh - 12], sy.toFixed(1), '%', col, 0.72);
      for (let i = 0; i < 20; i++) {
        const cx = bx + (bw * i) / 20;
        if (i < n) FR(cx + 2, by, bw / 20 - 4, bh, col);
        else if (i === n && (af >> 1) % 2) FR(cx + 2, by, bw / 20 - 4, bh, A('a', 0.6));
        else SR(cx + 3, by + 1, bw / 20 - 6, bh - 2, A('a', 0.4), 1.5);
      }
    }
    // status band: the stage word (a stage comes in with one blank drawing)
    {
      const [x, y, w, h] = Lo.foot,
        lw = w * (Lo.port ? 0.2 : 0.14),
        ex = x + lw + 30,
        t0 = [0, tA, tB, tC][s.st];
      if (!(s.st && q - t0 < 1 / 12)) {
        const fs = fit(nm, z => FB(z, 900), w * 0.48, h * 0.7, 0.84),
          tw = MW(nm, FB(fs, 900)) * 0.84,
          jw = Math.min(x + w - 20 - ex - tw - 30, w * 0.22);
        T(nm, ex, y + h * 0.54, FB(fs, 900), col, 'left', 'middle', 0.84);
        if (jw > 40) TS(jp, ex + tw + 30, y + h * 0.54, fM(jp, jw, h * 0.46), col, 1, 'left', 'middle');
      }
      T(pad(s.st + 1) + '/04', x + w - 16, y + h - 12, FB(Math.min(16, h * 0.17), 800), col, 'right', 'alphabetic');
    }
    // header clock
    {
      const [x, y, w, h] = Lo.head,
        bx = x + w * 0.79,
        bw = w * 0.21,
        ch = Math.min(h * 0.38, (bw - 28) / 5.2),
        sec = Math.floor(q + 13);
      seven(`${pad(hh)}:${pad((mm + Math.floor(sec / 60)) % 60)}:${pad(sec % 60)}`, bx + bw / 2, y + h * 0.5, ch, A('w'), 'rgba(0,0,0,0)', 'center');
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12),
        af = Math.floor(lt * 24),
        s = sig(q);
      once('in', true, () => sfx('stat'));
      once('c' + Math.floor(lt / 1.5), lt > 0.3 && lt < tC, () => chatS('chatter'));
      once('a', lt >= tA, () => sfx('relay'));
      if (s.near) once('n' + s.r.toFixed(2), true, () => chatS('blip', 1500 + s.r * 300));
      if (s.st === 1 || s.st === 2) once('p' + Math.floor(s.sync / 10), true, () => chatS('tick', false));
      once('b', lt >= tB, () => sfx('relay'));
      once('lk', lt >= tC, () => sfx('lock'));
      once('ok', lt >= tC + 0.45, () => sfx('ok'));

      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port),
        sl = staticLayer(Lo),
        fl = frameLayer(Lo, sl, q, af);
      X.save();
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.drawImage(fl, 0, 0);
      X.restore();
      // SYNC LOCKED: flashes three times on ones (5 anime frames a state, 2.4 Hz) and holds
      if (lt >= tC && strobe(lt - tC, 24, [5, 5, 5, 5, 5, 5])) {
        const [x, y, S] = Lo.sc,
          pw = S * 0.78,
          ph = S * 0.085,
          px = x + (S - pw) / 2,
          py = y + S * 0.885,
          en = 'SYNC LOCKED',
          jp = '同期完了';
        FR(px, py, pw, ph, A('g'));
        T(en, px + pw * 0.05, py + ph / 2 + 1, fB(en, pw * 0.56, ph * 0.78, 900, 0.84), '#000', 'left', 'middle', 0.84);
        TS(jp, px + pw * 0.95, py + ph / 2 + 1, fM(jp, pw * 0.3, ph * 0.6), '#000', 1, 'right', 'middle');
      }
      X.restore();
    },
  });
});
