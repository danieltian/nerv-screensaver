import { H, W, X, retarget, zoomed } from '../core/canvas.js';
import { CHIP } from '../core/layer.js';
import { A, CEL, E } from '../core/era.js';
import { TAU, chance, clamp, hash, lerp, mkOnce, n1, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { FB, FC, FM, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Sync oscilloscope (同期波形監視). Not in the reference videos: an original screen in the monitors' vocabulary.
   A dual-channel scope in X-Y mode on an 8 × 8 graticule: CH1 drives the beam across, CH2 up and down, so the trace
   is the Lissajous figure of the two signals. Layout (2026-12-11 redesign, "split"): two displays of equal weight,
   the X-Y figure and the two channels against time, with a narrow column of readouts between them (frequency
   ratio, phase difference 位相差, the sync rate over a tall 20-cell meter); the title, the clock and the status sit
   in a corner plate under the scope, the reference figures (1:1, 3:2, 2:1 …) in a strip under the channels.
   Portrait stacks them: plate, scope, the readouts as a row, channels, references.
   The arc, in four stages:
   - SEARCHING (red): the ratio wanders far from 1 and the phase rolls; the figure is a noisy, distorted tangle;
   - CONVERGING (amber): the ratio eases toward 1, catching for a moment on each simple ratio it passes (the
     reference cell lights), the tangle opens out and the noise and distortion die away;
   - PHASE ALIGN: at 1:1 the phase rings in toward its target like a loop settling;
   - SYNC LOCKED (mint): a clean circle (phase 90°, 60 % of showings) or a diagonal line (0°); 100.0 %, and
     SYNC LOCKED / 同期完了 cuts in across the scope as a thin outlined giant word in a box, flashing three times
     (2.4 Hz) and holding. Each new stage stamps into the plate's status row with one blank drawing and the stage
     chip inverting for two drawings.
   Everything that moves is drawn on twos (12 drawings a second) into one layer over a copy of the static one (the
   graticules, frames and labels, drawn once per size); each display frame is one copy of that layer. The scope keeps
   the previous drawing as a dim afterimage, a fixed two-exposure in place of a phosphor fade. */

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
/* landscape: scope | readout column | channels, side by side; the plate under the scope, the references under the
   channels. Portrait: plate, scope, readout row, channels, references, stacked. */
function layout(dw, dh, port) {
  const M = 32,
    G = 18;
  if (!port) {
    const CW = 176,
      dW = (dw - 2 * M - CW - 2 * G) / 2,
      side = Math.min(dW, dh - 2 * M - 150 - G),
      cx = M + dW + G,
      tx = cx + CW + G,
      by = M + side + G;
    return {
      sc: [M + (dW - side) / 2, M, side, side],
      col: [cx, M, CW, dh - 2 * M],
      tr: [tx, M, dW, side],
      plate: [M, by, dW, dh - M - by],
      ref: [tx, by, dW, dh - M - by],
      port,
    };
  }
  const PH = 150,
    av = dh - 2 * M - PH - 4 * G,
    side = Math.min(dw - 2 * M, av * 0.5),
    rdH = av * 0.14,
    trH = av * 0.24,
    y1 = M + PH + G,
    y2 = y1 + side + G,
    y3 = y2 + rdH + G,
    y4 = y3 + trH + G;
  return {
    plate: [M, M, dw - 2 * M, PH],
    sc: [(dw - side) / 2, y1, side, side],
    col: [M, y2, dw - 2 * M, rdH],
    tr: [M, y3, dw - 2 * M, trH],
    ref: [M, y4, dw - 2 * M, dh - M - y4],
    port,
  };
}
// the channels' display: two windows stacked in one frame
function chans([x, y, w, h]) {
  const g = 12,
    ch = (h - g) / 2;
  return [
    [x, y, w, ch],
    [x, y + ch + g, w, ch],
  ];
}
// the readout column's parts: ratio, phase, sync value, and the sync meter (tall in the column, a row in portrait)
function rdParts([x, y, w, h], port) {
  const g = 10;
  if (!port) {
    const r = Math.min(150, (h - 3 * g) * 0.19);
    return {
      cells: [
        [x, y, w, r],
        [x, y + r + g, w, r],
        [x, y + 2 * (r + g), w, r],
      ],
      meter: [x, y + 3 * (r + g), w, h - 3 * (r + g)],
      vert: true,
    };
  }
  const cw = (w - 2 * g) / 3,
    mh = Math.max(24, h * 0.22),
    ch = h - mh - g;
  return {
    cells: [0, 1, 2].map(i => [x + (cw + g) * i, y, cw, ch]),
    meter: [x, y + ch + g, w, mh],
    vert: false,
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
const segW = (s, h) => {
  let w = -h * 0.14;
  for (const c of s) w += c === '.' ? h * 0.12 : h * 0.66;
  return w;
};
const wrap = a => a - TAU * Math.round(a / TAU); // to (-π, π]

/* TO: a line of text as a thin outline only (no fill), drawn once into a cached picture and placed on whole device
   pixels, like TI (outlined text is never cached by the browser). */
const TOC = new Map();
function TO(s, x, y, f, c, lw, al = 'left', bl = 'alphabetic', sx = 1) {
  const m = X.getTransform(),
    paint = g => {
      g.font = f;
      g.textAlign = al;
      g.textBaseline = bl;
      g.lineJoin = 'round';
      g.lineWidth = lw;
      g.strokeStyle = c;
      g.strokeText(s, 0, 0);
    },
    direct = () => {
      X.save();
      X.translate(x, y);
      X.scale(sx, 1);
      paint(X);
      X.restore();
    };
  if (m.b || m.c || m.a <= 0 || m.d <= 0 || !s) return direct();
  const key = [s, f, c, lw, sx, m.a.toFixed(4), m.d.toFixed(4), al, bl, fontKey()].join('|');
  let e = TOC.get(key);
  if (!e) {
    X.font = f;
    X.textAlign = al;
    X.textBaseline = bl;
    const mt = X.measureText(s),
      p = lw + 2,
      l = mt.actualBoundingBoxLeft * sx + p,
      w = l + mt.actualBoundingBoxRight * sx + p,
      t = mt.actualBoundingBoxAscent + p,
      h = t + mt.actualBoundingBoxDescent + p,
      cw = Math.ceil(w * m.a),
      ch = Math.ceil(h * m.d);
    // in a close-up (the view magnifies the screen: core/canvas.js) a word past CHIP is not worth a picture
    if (cw < 1 || ch < 1 || cw > 4096 || ch > 4096 || (zoomed() && (cw > CHIP || ch > CHIP))) return direct();
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const g = cv.getContext('2d');
    g.setTransform(m.a, 0, 0, m.d, 0, 0);
    g.translate(l, t);
    g.scale(sx, 1);
    paint(g);
    e = { cv, ox: l * m.a, oy: t * m.d };
    TOC.set(key, e);
    if (TOC.size > 12) TOC.delete(TOC.keys().next().value);
  }
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(e.cv, Math.round(m.a * x + m.e - e.ox), Math.round(m.d * y + m.f - e.oy));
  X.restore();
}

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
    phAt = t =>
      t < tA ? ph0 + roll * t : ph0 + roll * tA + roll * (t - tA) * (1 - 0.45 * clamp((t - tA) / (tB - tA), 0, 1)),
    phB = phAt(tB),
    dPh = wrap(phB - phT) || 0.8;
  // the two signals at time t (the caller steps t on twos)
  function sig(t) {
    if (t < tA) {
      const n = 0.5 + 0.5 * n1(t * 1.7 + sd);
      return {
        st: 0,
        r: rSearch(t),
        ph: phAt(t),
        ax: 0.72 + 0.1 * n1(t * 1.1 + 3),
        ay: 0.8 + 0.06 * n1(t * 0.9 + 9),
        h3: 0.2,
        jit: 0.035,
        K: 5,
        sync: 6 + 14 * n,
      };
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
      return {
        st: 2,
        r: 1 + 0.004 * (1 - u),
        ph,
        ax: 0.75,
        ay: 0.75,
        h3: 0,
        jit: 0,
        K: 3,
        sync: 99.9 - 13 * Math.abs(e),
      };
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
        x =
          s.ax * (Math.sin(a) + s.h3 * Math.sin(3 * a + 0.7)) * g +
          (s.jit ? s.jit * (hash(i * 0.73 + af * 3.1) - 0.5) : 0),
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
  // the reference cells: a row across the strip (or two rows when the strip is tall)
  function refCells([x, y, w, h]) {
    const n = REFS.length,
      two = h > w * 0.45,
      g = 10;
    if (!two) {
      const cw = (w - g * (n - 1)) / n;
      return REFS.map((_, i) => [x + (cw + g) * i, y, cw, h]);
    }
    const c1 = 3,
      cw = (w - g * (c1 - 1)) / c1,
      ch = (h - g) / 2;
    return REFS.map((_, i) => [x + (cw + g) * (i % c1), y + (ch + g) * Math.floor(i / c1), cw, ch]);
  }
  // the corner plate's parts: the title row, and the status row under it
  function plateParts([x, y, w, h]) {
    const p = 10,
      th = (h - p * 3) * 0.52,
      sh = h - p * 3 - th;
    return { title: [x + p, y + p, w - p * 2, th], status: [x + p, y + p * 2 + th, w - p * 2, sh] };
  }

  /* ---------- static layer ---------- */
  let lay = null,
    layKey = '';
  const keyOf = () => {
    const c = X.canvas,
      m = X.getTransform();
    return [c.width, c.height, W, H, E.id, m.a, m.e, m.f, fontKey()].join('|');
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
    // the channels' display: one frame, two windows
    {
      const [x, y, w, h] = Lo.tr;
      SR(x - 6, y - 6, w + 12, h + 12, ac, 3);
      const chan = ([x, y, w, h], n, ax, jp) => {
        SR(x, y, w, h, A('a', 0.7), 2);
        const sh = Math.min(34, h * 0.2);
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
      const [c1, c2] = chans(Lo.tr);
      chan(c1, 1, 'X', '水平入力');
      chan(c2, 2, 'Y', '垂直入力');
    }
    // the readout column: three labelled cells and the sync meter's frame
    {
      const RL = [
          ['RATIO', '周波数比'],
          ['PHASE', '位相差'],
          ['SYNC', '同期率'],
        ],
        rp = rdParts(Lo.col, Lo.port);
      // the column is a strip of its own: a hairline down each side in landscape, over and under in portrait
      if (rp.vert) {
        FR(Lo.col[0] - 10, Lo.col[1], 2, Lo.col[3], A('a', 0.5));
        FR(Lo.col[0] + Lo.col[2] + 8, Lo.col[1], 2, Lo.col[3], A('a', 0.5));
      }
      rp.cells.forEach(([x, y, w, h], i) => {
        SR(x, y, w, h, ac, 2.5);
        const lh = Math.min(h * 0.26, 34);
        FR(x, y, w, lh, ac);
        T(RL[i][0], x + 8, y + lh / 2 + 1, fB(RL[i][0], w * 0.5, lh * 0.72, 900), '#000', 'left', 'middle');
        TS(RL[i][1], x + w - 8, y + lh / 2 + 1, fM(RL[i][1], w * 0.42, lh * 0.64), '#000', 0.5, 'right', 'middle');
      });
      const [mx, my, mw, mh] = rp.meter;
      SR(mx, my, mw, mh, ac, 2.5);
      const lf = FB(Math.min(14, (rp.vert ? mw : mh) * 0.3), 800);
      if (rp.vert) {
        // the meter's scale: 0 … 100 % down the left of the cells
        for (let i = 0; i <= 4; i++)
          T(`${i * 25}`, mx + 8, my + mh - 10 - ((mh - 20) * i) / 4, lf, A('a', 0.75), 'left', 'middle');
      }
    }
    // the reference figures
    refCells(Lo.ref).forEach(([x, y, w, h], i) => {
      const [p, q] = REFS[i];
      SR(x, y, w, h, ac, 2);
      X.strokeStyle = A('a', 0.85);
      X.lineWidth = 1.6;
      refFig(p, q, x + w / 2, y + h * 0.42, Math.min(w, h) * 0.3);
      T(
        `${p}:${q}`,
        x + w / 2,
        y + h - Math.min(18, h * 0.12),
        FB(Math.min(20, h * 0.15), 900),
        ac,
        'center',
        'middle'
      );
    });
    // the corner plate: a cut-corner frame; the title row (SYNC SCOPE block, 同期波形監視, unit) and the status row
    {
      const [x, y, w, h] = Lo.plate,
        c = Math.min(28, h * 0.2),
        pp = plateParts(Lo.plate);
      X.strokeStyle = ac;
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(x + w - c, y);
      X.lineTo(x + w, y + c);
      X.lineTo(x + w, y + h);
      X.lineTo(x + c, y + h);
      X.lineTo(x, y + h - c);
      X.closePath();
      X.stroke();
      const [tx, ty, tw, th] = pp.title,
        bw = tw * 0.3,
        t1 = 'SYNC SCOPE';
      FR(tx, ty, bw, th, ac);
      T(t1, tx + bw / 2, ty + th * 0.54, fB(t1, bw * 0.9, th * 0.8, 900, 0.78), '#000', 'center', 'middle', 0.78);
      const jx = tx + bw + 14,
        jw = tw * 0.66 - bw - 20,
        j1 = '同期波形監視',
        j2 = 'DUAL-CHANNEL OSCILLOSCOPE // X-Y MODE';
      TS(j1, jx, ty + th * 0.36, fM(j1, jw, th * 0.48), ac, 1, 'left', 'middle');
      T(j2, jx, ty + th * 0.82, fC(j2, jw, th * 0.24), ac, 'left', 'middle');
      const ux = tx + tw * 0.68,
        uw = tw * 0.32;
      SR(ux, ty, uw, th, ac, 2);
      T(unit, ux + 10, ty + th * 0.26, fB(unit, uw * 0.45, th * 0.26, 900), ac, 'left', 'middle');
      if (uw > 150)
        T('CH1 × CH2', ux + uw - 10, ty + th * 0.26, fB('CH1 × CH2', uw * 0.42, th * 0.22, 800), ac, 'right', 'middle');
      const [sx, sy, , sh] = pp.status,
        lw = Math.min(tw * 0.2, 150);
      FR(sx, sy, lw, sh, ac);
      T('STATUS', sx + lw / 2, sy + sh * 0.36, fB('STATUS', lw * 0.8, sh * 0.28, 900), '#000', 'center', 'middle');
      TS('状況', sx + lw / 2, sy + sh * 0.72, FM(Math.min(sh * 0.28, lw * 0.35)), '#000', 0.6, 'center', 'middle');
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
    refCells(Lo.ref).forEach(([x, y, w, h], i) => {
      const [p2, q2] = REFS[i],
        on = Math.abs(s.r - p2 / q2) < 0.006 * (p2 / q2);
      if (!on) return;
      const c = A(s.st === 3 ? 'g' : 'b'),
        fs = Math.min(20, h * 0.15),
        ly = y + h - Math.min(18, h * 0.12);
      SR(x - 3, y - 3, w + 6, h + 6, c, 4);
      FR(x + w * 0.2, ly - fs * 0.7, w * 0.6, fs * 1.4, c);
      T(`${p2}:${q2}`, x + w / 2, ly, FB(fs, 900), '#000', 'center', 'middle');
    });
    // the channels against time, with their frequencies
    chans(Lo.tr).forEach((P, ci) => {
      const n = ci + 1,
        [x, y, w, h] = P,
        sh = Math.min(34, h * 0.2),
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
      if (n === 2 && w > 300)
        T('REF', x + w - 24 - MW(fs, tf), y + sh / 2 + 2, FB(Math.min(16, sh * 0.5), 800), A('a'), 'right', 'middle');
    });
    // readouts: ratio, phase and sync as seven-segment numbers; the sync meter
    {
      const rp = rdParts(Lo.col, Lo.port),
        val = ([x, y, w, h], str, unitS, c) => {
          const lh = Math.min(h * 0.26, 34),
            uh = Math.min((h - lh) * 0.3, 26),
            uf = FB(uh, 900),
            uw = MW(unitS, uf),
            dh = Math.min((h - lh) * 0.56, ((w - 16 - uw - 6) / segW('8.888', 1)) * 0.98);
          T(unitS, x + w - 8, y + lh + (h - lh) / 2 + dh * 0.3, uf, c, 'right', 'alphabetic');
          segNum(str, x + w - 14 - uw, y + lh + (h - lh) / 2 - dh / 2, dh, c);
        };
      val(rp.cells[0], s.st === 3 ? '1.000' : s.r.toFixed(3), ':1', s.st === 3 ? A('g') : A('w'));
      const deg = ((((s.ph * 180) / Math.PI) % 360) + 360) % 360;
      val(rp.cells[1], pad(deg.toFixed(1), 5), '°', s.st === 3 ? A('g') : A('w'));
      const sy = Math.min(100, s.sync);
      val(rp.cells[2], sy.toFixed(1), '%', col);
      const [x, y, w, h] = rp.meter,
        n = Math.floor(sy / 5);
      for (let i = 0; i < 20; i++) {
        // tall meter: cells rising from the bottom, right of the scale; flat meter: cells left to right
        const r = rp.vert
          ? [x + 34, y + h - 10 - ((h - 20) * (i + 1)) / 20 + 2, w - 44, (h - 20) / 20 - 4]
          : [x + 8 + ((w - 16) * i) / 20 + 2, y + 6, (w - 16) / 20 - 4, h - 12];
        if (i < n) FR(...r, col);
        else if (i === n && (af >> 1) % 2) FR(...r, A('a', 0.6));
        else SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A('a', 0.4), 1.5);
      }
    }
    // the plate: the clock in the unit box, and the status row (a stage comes in with one blank drawing, its chip
    // inverting for the next two)
    {
      const pp = plateParts(Lo.plate),
        [tx, ty, tw, th] = pp.title,
        ux = tx + tw * 0.68,
        uw = tw * 0.32,
        ch = Math.min(th * 0.4, (uw - 24) / 5.2),
        sec = Math.floor(q + 13);
      seven(
        `${pad(hh)}:${pad((mm + Math.floor(sec / 60)) % 60)}:${pad(sec % 60)}`,
        ux + uw / 2,
        ty + th * 0.48,
        ch,
        A('w'),
        'rgba(0,0,0,0)',
        'center'
      );
      const [sx, sy, sw, sh] = pp.status,
        lw = Math.min(tw * 0.2, 150),
        t0 = [0, tA, tB, tC][s.st],
        fresh = s.st && q - t0 < 1 / 12,
        inv = s.st && q - t0 >= 1 / 12 && q - t0 < 3 / 12,
        ex = sx + lw + 20,
        ew = sw - lw - 20;
      if (inv) FR(ex - 8, sy, ew + 8, sh, col);
      if (!fresh) {
        const c = inv ? '#000' : col,
          tag = pad(s.st + 1) + '/04',
          tgw = MW(tag, FB(Math.min(16, sh * 0.3), 800)) + 12,
          fs = fit(nm, z => FB(z, 900), (ew - tgw) * 0.62, sh * 0.72, 0.84),
          tw2 = MW(nm, FB(fs, 900)) * 0.84,
          jw = Math.min(ew - tgw - tw2 - 24, ew * 0.3);
        T(nm, ex, sy + sh * 0.54, FB(fs, 900), c, 'left', 'middle', 0.84);
        if (jw > 30) TS(jp, ex + tw2 + 16, sy + sh * 0.54, fM(jp, jw, sh * 0.5), c, 1, 'left', 'middle');
        T(tag, sx + sw - 6, sy + sh - 8, FB(Math.min(16, sh * 0.3), 800), c, 'right', 'alphabetic');
      }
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
      // SYNC LOCKED cuts in across the scope: a thin outlined giant word in a box, flashing three times on ones
      // (5 anime frames a state, 2.4 Hz) and holding
      if (lt >= tC && strobe(lt - tC, 24, [5, 5, 5, 5, 5, 5])) {
        const [x, y, S] = Lo.sc,
          pw = S * 0.84,
          ph = S * 0.3,
          px = x + (S - pw) / 2,
          py = y + (S - ph) / 2,
          en = 'SYNC LOCKED',
          jp = '同期完了',
          c = A('g'),
          ez = fit(en, z => FB(z, 900), pw * 0.88, ph * 0.66, 0.84),
          jz = fit(jp, z => FM(z, 900), pw * 0.5, ph * 0.26);
        FR(px, py, pw, ph, '#000');
        SR(px, py, pw, ph, c, 2);
        SR(px + 7, py + 7, pw - 14, ph - 14, c, 1);
        TO(en, x + S / 2, py + ph * 0.4, FB(ez, 900), c, Math.max(1.4, ez * 0.02), 'center', 'middle', 0.84);
        TO(jp, x + S / 2, py + ph * 0.79, FM(jz, 900), c, Math.max(1, jz * 0.025), 'center', 'middle');
      }
      X.restore();
    },
  });
});
