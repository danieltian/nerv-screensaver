import { H, W, X } from '../core/canvas.js';
import { chance, mkOnce, pad, ri, rr, shuffle } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* --- the EVA cel: head and shoulder pylons in 3/4 view, standing in its restraint cage (v1-S44) ---
   Flat ochre with darker shading, as the cel is painted. Coordinates are in a 550×540 box around the figure,
   read off the 1080p frame; parts are listed back to front. */
const EVA = [
  // the cage: perforated plates behind the figure
  { k: 'dk', p: [150, 392, 300, 362, 300, 540, 150, 540], holes: [190, 430, 210, 485, 182, 522, 255, 418, 262, 500] },
  { k: 'dk', p: [425, 332, 560, 300, 560, 540, 418, 540], holes: [470, 402, 500, 452, 470, 502, 522, 520, 532, 362] },
  // far (viewer's right) shoulder pylon
  { k: 'face', p: [372, 12, 480, 20, 518, 52, 520, 262, 484, 334, 418, 372, 344, 366, 326, 300, 326, 96], inset: 0.8 },
  { k: 'shade', p: [326, 96, 372, 12, 392, 40, 380, 200, 388, 368, 344, 366, 326, 300] },
  { k: 'slot', at: [470, 105, 475, 123, 478, 141], len: 30, th: 7, a: -0.35 },
  { k: 'slot', at: [428, 92], len: 52, th: 10, a: 1.4 },
  { k: 'zig', p: [452, 222, 482, 238, 456, 254, 486, 270, 460, 286, 490, 302] },
  { k: 'ring', at: [468, 190], r: 10 },
  // head, visor and eye, the jaw and neck plates under it
  { k: 'face', p: [250, 238, 320, 235, 345, 290, 332, 342, 280, 348, 256, 300] },
  { k: 'line', p: [262, 262, 334, 258, 262, 285, 340, 282, 268, 312, 336, 308] },
  { k: 'face', p: [226, 132, 258, 112, 306, 116, 334, 146, 338, 204, 318, 236, 282, 250, 248, 240, 228, 206] },
  { k: 'shade', p: [306, 116, 334, 146, 338, 204, 318, 236, 300, 242, 318, 196, 318, 150] },
  { k: 'dk', p: [238, 140, 290, 128, 318, 150, 300, 172, 250, 174] },
  { k: 'ring', at: [262, 151], r: 13 },
  { k: 'line', p: [226, 142, 184, 84] },
  // restraint rods across the front
  { k: 'rod', p: [290, 432, 480, 378], th: 18 },
  { k: 'rod', p: [300, 462, 492, 408], th: 18 },
  // near (viewer's left) shoulder pylon, with its joint and the arm hanging from it
  { k: 'shade', p: [118, 340, 160, 420, 122, 462, 86, 452, 78, 426, 100, 380] },
  {
    k: 'face',
    p: [
      146, 118, 236, 96, 268, 124, 268, 310, 246, 388, 200, 432, 150, 420, 122, 356, 122, 300, 100, 288, 100, 244, 122,
      232, 122, 150,
    ],
    inset: 0.78,
  },
  { k: 'shade', p: [236, 96, 268, 124, 268, 310, 246, 388, 232, 384, 250, 300, 250, 130] },
  { k: 'slot', at: [205, 166, 209, 191, 212, 216, 214, 241], len: 34, th: 8, a: -0.45 },
  { k: 'slot', at: [180, 330, 190, 352], len: 40, th: 8, a: 1.1 },
  { k: 'ring', at: [116, 266], r: 26, r2: 14 },
  { k: 'face', p: [70, 428, 88, 420, 98, 440, 86, 462, 68, 456] },
];
const COL = { face: '#603016', shade: '#3e1c0c', dk: '#261006', hi: '#844624', ln: '#160a04' };

function drawEva() {
  X.lineJoin = 'round';
  X.lineCap = 'round';
  const poly = p => {
    X.beginPath();
    for (let i = 0; i < p.length; i += 2) (i ? X.lineTo : X.moveTo).call(X, p[i], p[i + 1]);
    X.closePath();
  };
  for (const q of EVA) {
    X.strokeStyle = COL.ln;
    X.lineWidth = 2.4;
    if (q.k === 'face' || q.k === 'shade' || q.k === 'dk') {
      poly(q.p);
      X.fillStyle = COL[q.k];
      X.fill();
      X.stroke();
      if (q.inset) {
        // the panel line inset inside the pylon's outline
        let cx = 0,
          cy = 0;
        for (let i = 0; i < q.p.length; i += 2) {
          cx += q.p[i];
          cy += q.p[i + 1];
        }
        cx /= q.p.length / 2;
        cy /= q.p.length / 2;
        poly(q.p.map((v, i) => (i % 2 ? cy + (v - cy) * q.inset : cx + (v - cx) * q.inset)));
        X.lineWidth = 1.6;
        X.stroke();
      }
      if (q.holes)
        for (let i = 0; i < q.holes.length; i += 2) {
          X.beginPath();
          X.ellipse(q.holes[i], q.holes[i + 1], 13, 10, -0.3, 0, 7);
          X.fillStyle = '#120804';
          X.fill();
          X.stroke();
        }
    } else if (q.k === 'slot')
      for (let i = 0; i < q.at.length; i += 2) {
        X.save();
        X.translate(q.at[i], q.at[i + 1]);
        X.rotate(q.a);
        X.beginPath();
        if (X.roundRect) X.roundRect(-q.len / 2, -q.th / 2, q.len, q.th, q.th / 2);
        else X.rect(-q.len / 2, -q.th / 2, q.len, q.th);
        X.fillStyle = COL.dk;
        X.fill();
        X.stroke();
        X.restore();
      }
    else if (q.k === 'ring') {
      X.beginPath();
      X.arc(q.at[0], q.at[1], q.r, 0, 7);
      X.fillStyle = COL.shade;
      X.fill();
      X.stroke();
      X.beginPath();
      X.arc(q.at[0], q.at[1], q.r2 || q.r * 0.55, 0, 7);
      X.stroke();
    } else if (q.k === 'zig' || q.k === 'line') {
      X.lineWidth = q.k === 'zig' ? 5 : 2;
      X.strokeStyle = q.k === 'zig' ? COL.dk : COL.ln;
      X.beginPath();
      for (let i = 0; i < q.p.length; i += 2)
        if (q.k === 'line' && i % 4 === 0) X.moveTo(q.p[i], q.p[i + 1]);
        else (i ? X.lineTo : X.moveTo).call(X, q.p[i], q.p[i + 1]);
      X.stroke();
    } else if (q.k === 'rod') {
      const [x0, y0, x1, y1] = q.p;
      X.lineWidth = q.th + 4;
      X.strokeStyle = COL.ln;
      X.beginPath();
      X.moveTo(x0, y0);
      X.lineTo(x1, y1);
      X.stroke();
      X.lineWidth = q.th;
      X.strokeStyle = COL.face;
      X.stroke();
      X.lineWidth = q.th * 0.22;
      X.strokeStyle = COL.hi;
      X.beginPath();
      X.moveTo(x0 + 2, y0 - q.th * 0.22);
      X.lineTo(x1 - 2, y1 - q.th * 0.22);
      X.stroke();
    }
  }
}

/* --- the overlay layers: armour-plate outlines with stepped, chamfered and saw-toothed edges, plus filled tags ---
   Generated over a 2600×1800 patch (bigger than the tilted screen) that wraps as it steps. */
const LW = 2600,
  LH = 1800,
  TILT = 0.38;
function platePts(x0, y0, w, h) {
  const x1 = x0 + w,
    y1 = y0 + h,
    c = () => (chance(0.5) ? rr(14, 38) : 0),
    a = c(),
    b = c(),
    d = c(),
    e = c(),
    p = [[x0 + a, y0]];
  if (chance(0.4)) {
    const s0 = x0 + a + w * rr(0.2, 0.4),
      s1 = s0 + w * rr(0.15, 0.3),
      st = rr(14, 30);
    p.push([s0, y0], [s0 + st * 0.6, y0 + st], [s1, y0 + st], [s1 + st * 0.6, y0]);
  }
  p.push([x1 - b, y0], [x1, y0 + b]);
  if (chance(0.35)) {
    const n = ri(3, 6),
      t = rr(14, 26),
      ya = y0 + b + 12,
      len = h - b - d - 24;
    for (let i = 0; i < n; i++) p.push([x1, ya + (i / n) * len], [x1 - t, ya + ((i + 0.5) / n) * len]);
  }
  p.push([x1, y1 - d], [x1 - d, y1]);
  if (chance(0.3)) {
    const s0 = x1 - d - w * rr(0.2, 0.4),
      s1 = s0 - w * rr(0.12, 0.22),
      st = rr(12, 26);
    p.push([s0, y1], [s0, y1 - st], [s1, y1 - st], [s1, y1]);
  }
  p.push([x0 + e, y1], [x0, y1 - e], [x0, y0 + a]);
  return p;
}
function mkLayer(pre) {
  const labs = shuffle(Array.from({ length: 15 }, (_, i) => pre + pad(i + 1))),
    out = [];
  let li = 0;
  for (let r = 0, y = -LH / 2; y < LH / 2; y += 300, r++)
    for (let x = -LW / 2 + (r % 2) * 190; x < LW / 2; x += 390) {
      if (chance(0.2)) continue;
      const w = rr(230, 370),
        h = rr(170, 280),
        x0 = x + rr(0, 380 - w),
        y0 = y + rr(0, 290 - h),
        pts = platePts(x0, y0, w, h),
        cx = x0 + w / 2,
        cy = y0 + h / 2,
        f = 1 - 26 / Math.min(w, h);
      out.push({
        pts,
        // a second outline inside some plates
        inner: chance(0.4) ? pts.map(([px, py]) => [cx + (px - cx) * f, cy + (py - cy) * f]) : null,
        // and a lead running off one corner to the next plate
        lead: chance(0.5) ? [x0 + w, y0 + rr(10, h - 10), x0 + w + rr(40, 140), rr(-60, 60)] : null,
        bb: [x0, y0, x0 + w + 200, y0 + h + 60],
        tag: chance(0.55) ? [x0 + rr(16, w - 120), y0 + rr(16, 50), labs[li++ % labs.length], chance(0.35)] : null,
      });
    }
  return out;
}

/* v1-S44: a static EVA cel under two tilted overlay layers, cyan (tags R01…) and red (tags L01…), flashing in a
   three-phase cycle, red only → red + cyan → cyan only, each phase about 1/32 s (10.7 Hz round). With every new
   cycle the layers step in opposite directions, cyan right and down, red left and up (~1.5 % W per step).
   The cyan layer sits behind the EVA, the red one is laid over it; the orange crosses stay put. */
EV('overlay', { tv: 1.4, eoe: 1, rb: 0.6 }, 'plan', () => {
  const cyan = mkLayer('R'),
    red = mkLayer('L'),
    once = mkOnce();
  function drawLayer(L, ox, oy, line, fill, ink, add) {
    const s = Math.max(W / 1600, H / 900),
      cs = Math.cos(TILT),
      sn = Math.sin(TILT),
      hw = (W / 2 / s) * cs + (H / 2 / s) * sn + 40,
      hh = (W / 2 / s) * sn + (H / 2 / s) * cs + 40,
      mx = ((ox % LW) + LW) % LW,
      my = ((oy % LH) + LH) % LH,
      vis = [];
    for (const dx of [mx - LW, mx])
      for (const dy of [my - LH, my])
        for (const q of L)
          if (q.bb[2] + dx > -hw && q.bb[0] + dx < hw && q.bb[3] + dy > -hh && q.bb[1] + dy < hh) vis.push([q, dx, dy]);
    X.save();
    X.translate(W / 2, H / 2);
    X.scale(s, s);
    X.rotate(TILT);
    if (add) X.globalCompositeOperation = 'lighter';
    X.strokeStyle = line;
    X.lineWidth = 2.6;
    X.lineJoin = 'miter';
    X.beginPath();
    for (const [q, dx, dy] of vis) {
      for (const pts of q.inner ? [q.pts, q.inner] : [q.pts])
        pts.forEach(([x, y], i) => (i ? X.lineTo(x + dx, y + dy) : X.moveTo(x + dx, y + dy)));
      if (q.lead) {
        const [x, y, x2, d] = q.lead;
        X.moveTo(x + dx, y + dy);
        X.lineTo(x2 + dx, y + dy);
        X.lineTo(x2 + Math.abs(d) + 60 + dx, y + d + dy);
      }
    }
    X.stroke();
    X.globalCompositeOperation = 'source-over';
    const f = FB(31, 700);
    for (const [q, dx, dy] of vis) {
      if (!q.tag) continue;
      const [tx, ty, s, tri] = q.tag;
      X.fillStyle = fill;
      X.fillRect(tx + dx, ty + dy, 98, 46);
      T(s, tx + dx + 49, ty + dy + 24, f, ink, 'center', 'middle', 1.15);
      if (tri) {
        X.fillStyle = line;
        X.beginPath();
        X.moveTo(tx + dx + 118, ty + dy + 12);
        X.lineTo(tx + dx + 142, ty + dy + 12);
        X.lineTo(tx + dx + 130, ty + dy + 31);
        X.fill();
      }
    }
    X.restore();
  }
  return {
    dur: 6,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const cel = CEL(),
        cy = cel ? '#70f0d0' : A('b'),
        rd = cel ? '#ff2010' : A('r'),
        // the overlays start a moment after the cut, on a still EVA
        k = lt < 0.25 ? -1 : Math.floor((lt - 0.25) * 32),
        ph = k % 3,
        n = Math.floor(k / 3);
      if (k >= 0 && ph) drawLayer(cyan, n * 26, n * 3, cy, cy, '#04261e', false);
      const s = Math.min(W / 1600, H / 900) * 1.667;
      X.save();
      X.translate(W / 2, H / 2);
      X.scale(s * 0.92, s);
      X.translate(-300, -270);
      drawEva();
      X.restore();
      if (k >= 0 && ph !== 2) drawLayer(red, -n * 26, -n * 3, rd, cel ? '#e01808' : A('r'), '#5a0000', true);
      // the fixed grid of orange crosses, 4 × 3
      const c = cel ? '#ff8030' : A('a'),
        a = Math.min(W, H) * 0.022;
      X.strokeStyle = c;
      X.lineWidth = Math.max(1.2, a * 0.1);
      X.beginPath();
      for (const fx of [0.09, 0.36, 0.63, 0.91])
        for (const fy of [0.12, 0.48, 0.85]) {
          X.moveTo(W * fx - a, H * fy);
          X.lineTo(W * fx + a, H * fy);
          X.moveTo(W * fx, H * fy - a);
          X.lineTo(W * fx, H * fy + a);
        }
      X.stroke();
    },
  };
});
