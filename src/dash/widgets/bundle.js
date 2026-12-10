import { X } from '../../core/canvas.js';
import { TAU, lerp, pad, pick, ri, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FT, T } from '../../core/type.js';
import { FR, L, grid, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('bundle', { minW: 180, minH: 110, pref: 'wide', w: 2, full: 1, era: { tv: 2, eoe: 1.2, rb: 1 } }, p => {
  const n = ri(10, 16),
    ph = rr(0, 9),
    k = rr(1.2, 2.4),
    title = pick(['HARMONICS', 'ハーモニクス', 'INTERFERENCE', 'SYNC WAVE']),
    nums = [ri(1e7, 9e7), ri(1e7, 9e7)];
  return {
    title: '',
    draw(x, y, w, h, t) {
      FR(x, y, w, h, '#14052a');
      grid(x, y, w, h, 10, 6, A('p', 0.35));
      X.strokeStyle = A('p', 0.75);
      X.lineWidth = 1.5;
      L(x, y + h / 2, x + w, y + h / 2);
      const amp = h * 0.36,
        cy = y + h / 2;
      X.lineWidth = CEL() ? 2 : 1.5;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1),
          m = 2 * f - 1;
        X.strokeStyle = `rgba(${Math.round(lerp(255, 70, f))},${Math.round(lerp(70, 140, f))},${Math.round(lerp(170, 255, f))},.92)`;
        X.beginPath();
        for (let px = 0; px <= w; px += 3) {
          const u = (px / w) * TAU * k + ph,
            v = Math.sin(u + t * 1.1) * m * amp * 0.9 + Math.sin(u * 0.5 - t * 0.6) * amp * 0.12;
          px ? X.lineTo(x + px, cy + v) : X.moveTo(x + px, cy + v);
        }
        X.stroke();
      }
      const fs = Math.min(14, h * 0.09);
      lbox(title, x + 6, y + 6, fs, 'm');
      T(`+${pad(nums[0], 8)}`, x + w - 8, y + 14, FT(fs), A('w', 0.95), 'right', 'middle');
      T(`-${pad(nums[1], 8)}`, x + w - 8, y + h - 14, FT(fs), A('w', 0.95), 'right', 'middle');
    },
  };
});
