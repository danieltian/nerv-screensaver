import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, fw, mkOnce, n1, ordinal, pick, quant, ri, rr, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, FT, MW, T, TS } from '../core/type.js';
import { FR, L, SR, brackets, hexP } from '../core/draw.js';
import { ANGELS } from '../core/vocab.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const OV = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1.25, 0],
    [0, -1.25, 0],
    [0, 0, 1],
    [0, 0, -1],
  ],
  OE = [
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 5],
    [2, 4],
    [2, 5],
    [3, 4],
    [3, 5],
  ];
const SV = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [-1, -1, -1],
    [-1, 1, 1],
    [1, -1, 1],
    [1, 1, -1],
  ],
  SE = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3],
    [4, 5],
    [4, 6],
    [4, 7],
    [5, 6],
    [5, 7],
    [6, 7],
  ];
function wire(V, Ed, cx, cy, s, ay, ax, col, lw) {
  const c1 = Math.cos(ay),
    s1 = Math.sin(ay),
    c2 = Math.cos(ax),
    s2 = Math.sin(ax);
  const P = V.map(([x, y, z]) => {
    const x1 = x * c1 - z * s1,
      z1 = x * s1 + z * c1,
      y1 = y * c2 - z1 * s2,
      z2 = y * s2 + z1 * c2,
      f = 4 / (4 + z2);
    return [cx + x1 * s * f, cy + y1 * s * f, z2];
  });
  X.lineWidth = lw;
  Ed.forEach(([a, b]) => {
    const z = (P[a][2] + P[b][2]) / 2;
    X.strokeStyle = A(col, 0.3 + 0.7 * clamp((1.5 - z) / 3, 0, 1));
    L(P[a][0], P[a][1], P[b][0], P[b][1]);
  });
}

// Angel detected: target box, field bursts and the CODE:601 tag. Cel parts step on anime frames: the wireframe
// turns on twos, the A.T. Field rings step outwards on twos and the brackets flash every frame when a burst
// starts; the floor grid scrolls smoothly, as composited video. The "Nth ANGEL: A.T.Field; extended" callout
// follows v4-S15; the 601 tag strobes as in v1-S64a.
EV('angel', { tv: 1.5, eoe: 0.6, rb: 3 }, 'battle', () => {
  const num = ri(3, 16),
    nm = pick(ANGELS),
    star = chance(0.35),
    d0 = rr(20, 60),
    once = mkOnce();
  return {
    dur: 12,
    draw(lt) {
      once('a', true, () => sfx('alarm3'));
      const S = Math.min(W, H),
        hy = H * 0.64,
        q2 = quant(lt, 12), // drawings on twos
        k = Math.floor(lt * 24);
      X.lineWidth = 1;
      X.strokeStyle = A('g', 0.25);
      X.beginPath();
      for (let i = -24; i <= 24; i++) {
        X.moveTo(W / 2 + i * W * 0.015, hy);
        X.lineTo(W / 2 + i * W * 0.2, H);
      }
      for (let j = 0; j < 12; j++) {
        const z = ((j + lt * 0.9) % 12) / 12,
          yy = hy + (H - hy) * z * z;
        X.moveTo(0, yy);
        X.lineTo(W, yy);
      }
      X.stroke();
      FR(0, hy, W, 1.5, A('g', 0.55));
      const cx = W * 0.5 + Math.sin(q2 * 0.35) * W * 0.04,
        cy = H * 0.42 + Math.sin(q2 * 0.7) * H * 0.01,
        s = S * 0.16,
        ph = lt % 3.2,
        burst = Math.floor(lt / 3.2);
      once('f' + burst, true, () => sfx('field'));
      // field rings: hard-edged, stepping out on twos, gone once past the edge of the burst (no fades)
      for (let r = 0; r < 4; r++) {
        const q = quant(ph, 12) / 1.1 - r * 0.09;
        if (q < 0 || q > 1) continue;
        hexP(cx, cy, s * (1.2 + q * 2.6), false);
        X.strokeStyle = A(r % 2 ? 'b' : 'a', 0.9);
        X.lineWidth = 2.5;
        X.stroke();
      }
      wire(
        star ? SV : OV,
        star ? SE : OE,
        cx,
        cy,
        s * (star ? 0.75 : 1.1),
        q2 * 0.8,
        0.4 + Math.sin(q2 * 0.5) * 0.25,
        'c',
        2.5
      );
      wire(OV, OE, cx, cy, s * 0.42, -q2 * 1.3, 0.2, 'b', 1.5);
      X.strokeStyle = A('r', 0.6);
      X.lineWidth = 1.5;
      L(0, cy, W, cy);
      L(cx, 0, cx, H);
      X.beginPath();
      for (let i = -20; i <= 20; i++) {
        const tl = i % 5 ? 3 : 8;
        X.moveTo(cx + i * S * 0.03, cy - tl);
        X.lineTo(cx + i * S * 0.03, cy + tl);
        X.moveTo(cx - tl, cy + i * S * 0.03);
        X.lineTo(cx + tl, cy + i * S * 0.03);
      }
      X.stroke();
      // the brackets flash every anime frame for half a second as each burst starts, then hold
      if (ph > 0.5 || flip(ph, 24)) brackets(cx - s * 1.5, cy - s * 1.5, s * 3, s * 3, s * 0.3, A('r'), 3);
      // v4-S15 callout: "5th ANGEL:" / "A.T.Field; extended", orange on black in an orange outline
      if (ph < 1.6) {
        const cf = S * 0.03,
          l1 = ordinal(num).replace(/\D+$/, m => m.toLowerCase()) + ' ANGEL:',
          l2 = 'A.T.Field; extended',
          f1 = FB(cf * 1.25, 800),
          f2 = FB(cf * 0.95, 800),
          bw = Math.max(MW(l1, f1), MW(l2, f2)) + cf * 1.2,
          // over the bracket's top-right corner, clear of the BLOOD TYPE box
          bx = Math.min(cx + s * 1.35, W * 0.94 - Math.min(W * 0.3, 320) - bw),
          by = cy - s * 1.75;
        FR(bx, by, bw, cf * 3.1, '#000');
        SR(bx + 1, by + 1, bw - 2, cf * 3.1 - 2, A('a'), Math.max(1.5, cf * 0.1));
        T(l1, bx + cf * 0.6, by + cf * 1.05, f1, A('a'), 'left', 'middle');
        T(l2, bx + cf * 0.6, by + cf * 2.25, f2, A('a'), 'left', 'middle');
      }
      const fs = Math.min(H * 0.11, W * 0.085),
        nt = E.id === 'rb' ? `第${num}の使徒` : `第${fw(num)}使徒`;
      TS(nt, W * 0.04, H * 0.05 + fs, FM(fs), A('a'), fs * 0.02, 'left', 'alphabetic', 0.85);
      T(
        `${ordinal(num)} ANGEL // ${nm}`,
        W * 0.04,
        H * 0.05 + fs * 1.45,
        FB(fs * 0.28, 800),
        A('a', 0.9),
        'left',
        'middle'
      );
      const bw = Math.min(W * 0.3, 320),
        bh = bw * 0.42,
        bx = W * 0.96 - bw,
        by = H * 0.06;
      FR(bx, by, bw, bh, '#000');
      SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, A('a'), 3);
      T('BLOOD TYPE', bx + bw * 0.06, by + bh * 0.24, FB(bh * 0.17, 800), A('a'), 'left', 'middle');
      // held, with a 2-frame dropout every 19 frames (the asymmetric blink of the target labels, v4-S29)
      if (k % 19 < 17) T('BLUE', bx + bw / 2, by + bh * 0.64, FB(bh * 0.48, 900), '#46b4ff', 'center', 'middle');
      // CODE:601: six single-field flashes at ≈21 Hz, then held (v1-S64a); the code itself in mint #a4ff8f
      const cd = Math.floor(lt / 4),
        ct = lt % 4;
      if (ct < 1.4 && strobe(ct, 60, [1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1, 1])) {
        once('c' + cd, true, () => sfx('ng'));
        const th = bh * 0.62,
          ty = by + bh + 8;
        FR(bx, ty, bw, th, '#000');
        SR(bx + 1, ty + 1, bw - 2, th - 2, A('r', 0.9), 2);
        T('CODE', bx + bw * 0.05, ty + th * 0.3, FB(th * 0.2, 800), A('r'), 'left', 'middle');
        T('解析不能', bx + bw * 0.95, ty + th * 0.7, FM(th * 0.22, 900), A('r'), 'right', 'middle');
        rdig('601', bx + bw * 0.22, ty + th * 0.16, th * 0.68, '#a4ff8f');
      }
      const qt = quant(lt, 12),
        rows = [
          ['DISTANCE', Math.max(0.4, d0 - qt * 1.7).toFixed(2), 'km'],
          ['ALTITUDE', (320 + n1(qt) * 40).toFixed(1), 'm'],
          ['VELOCITY', (12 + n1(qt * 0.5 + 3) * 4).toFixed(2), 'm/s'],
          ['AT FIELD', (88 + n1(qt * 2) * 9).toFixed(1), '%'],
        ];
      const tf = Math.min(17, W * 0.032),
        tx = W * 0.04,
        ty = H * 0.96 - rows.length * tf * 1.5;
      rows.forEach((r, i) => {
        T(r[0], tx, ty + i * tf * 1.5, FB(tf * 0.9, 800), A('a', 0.85), 'left', 'top');
        T(`${r[1]} ${r[2]}`, tx + tf * 11, ty + i * tf * 1.5, FT(tf), A('w'), 'right', 'top');
      });
    },
  };
});

// the rounded-square digital face of the 601 screen: strokes on a 0..1 cell, round joins
const RD = {
  0: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0]],
  1: [[0.5, 0, 0.5, 1]],
  6: [[1, 0, 0, 0, 0, 1, 1, 1, 1, 0.46, 0, 0.46]],
};
function rdig(s, x, y, h, col) {
  const w = h * 0.52,
    lw = h * 0.1;
  X.save();
  X.strokeStyle = col;
  X.lineWidth = lw;
  X.lineJoin = 'round';
  X.lineCap = 'round';
  let px = x;
  for (const ch of s) {
    for (const p of RD[ch] || []) {
      X.beginPath();
      for (let i = 0; i < p.length; i += 2) {
        const qx = px + lw / 2 + p[i] * (w - lw),
          qy = y + lw / 2 + p[i + 1] * (h - lw);
        i ? X.lineTo(qx, qy) : X.moveTo(qx, qy);
      }
      X.stroke();
    }
    px += ch === '1' ? w * 0.6 : w + h * 0.16;
  }
  X.restore();
}
