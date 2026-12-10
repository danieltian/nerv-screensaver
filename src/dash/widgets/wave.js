import { X } from '../../core/canvas.js';
import { R, TAU, Walk, chance, clamp, n1, pick, ri, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FC, FT, T } from '../../core/type.js';
import { L, grid } from '../../core/draw.js';
import { def } from '../widget.js';

def('wave', { minW: 150, minH: 80, pref: 'wide', w: 3, era: { tv: 2.2, eoe: 2, rb: 2.5 } }, p => {
  const n = p.ch > 140 ? ri(1, 4) : ri(1, 2),
    tr = [];
  for (let i = 0; i < n; i++)
    tr.push({
      k: [rr(1, 3), rr(4, 9), rr(14, 28)],
      a: [rr(0.5, 1), rr(0.15, 0.45), rr(0, 0.18)],
      ph: rr(0, 9),
      sp: rr(0.6, 2.5) * pick([1, -1]),
      c: pick(['a', 'g', 'g', 'b', 'm', 'w']),
      nz: rr(0, 0.35),
      lab: pick(['SYNC', 'PULSE', 'α', 'β', 'θ', 'δ', 'A10', 'NERVE', 'PHASE', 'HARM', 'L-CH', 'R-CH']),
      val: Walk(0, 99, 0.8),
    });
  const title = pick([
    'HARMONICS',
    'PSYCHOGRAPH',
    'NERVE PULSE',
    'BRAINWAVE PATTERN',
    'A10 SIGNAL',
    'S² WAVEFORM',
    'PATTERN ANALYSIS',
    '心理グラフ',
    '神経パルス',
    '同調波形',
  ]);
  const gx = ri(8, 14),
    spk = { t: -9, x: 0 };
  return {
    title,
    draw(x, y, w, h, t, dt) {
      grid(x, y, w, h, gx, Math.round((gx * h) / w), A('a', 0.14));
      if (chance(dt * 0.25)) {
        spk.t = t;
        spk.x = R();
      }
      const lh = h / n,
        fs = Math.min(14, lh * 0.2 + 4);
      tr.forEach((r, i) => {
        const cy = y + lh * (i + 0.5),
          amp = lh * 0.36;
        r.val.step(dt);
        X.strokeStyle = A('a', 0.3);
        X.lineWidth = 1;
        L(x, cy + 0.5, x + w, cy + 0.5);
        X.strokeStyle = A(r.c, 0.95);
        X.lineWidth = CEL() ? 2.4 : 1.4;
        X.beginPath();
        for (let px = 0; px <= w; px += 2) {
          const u = (px / w) * TAU;
          let v = 0;
          for (let j = 0; j < 3; j++) v += Math.sin(u * r.k[j] + r.ph + t * r.sp * (1 + j * 0.7)) * r.a[j];
          v += n1(px * 0.09 + t * 9 + i * 40) * r.nz;
          const d = Math.abs(px / w - spk.x),
            age = t - spk.t;
          if (age < 1.2 && d < 0.05) v += Math.sin(px * 0.9) * (1 - age / 1.2) * 1.6 * (1 - d / 0.05);
          const yy = cy - clamp(v / 1.5, -1.2, 1.2) * amp;
          px ? X.lineTo(x + px, yy) : X.moveTo(x + px, yy);
        }
        X.stroke();
        T(`CH${i + 1} ${r.lab}`, x + 4, cy - lh / 2 + 3, FC(fs, 700), A(r.c, 0.95), 'left', 'top');
        T(r.val.v.toFixed(2), x + w - 4, cy - lh / 2 + 3, FT(fs), A(r.c, 0.95), 'right', 'top');
      });
      const sx = x + ((t * 0.25) % 1) * w;
      X.strokeStyle = A('w', 0.35);
      X.lineWidth = 1.5;
      L(sx, y, sx, y + h);
    },
  };
});
