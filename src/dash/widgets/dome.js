import { X } from '../../core/canvas.js';
import { TAU, clamp, n1, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FR, hexP, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('dome', { minW: 170, minH: 150, pref: 'sq', w: 2, era: { tv: 2.2, eoe: 1.8, rb: 0.6 } }, p => {
  const title = pick(['S² ENGINE CORE', 'CORE CONDITION', 'コア状態', 'REACTOR CORE', 'CORE SAMPLE']);
  let fl = rr(0, 0.6);
  const sp = rr(0.03, 0.07);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      fl += dt * sp;
      if (fl > 1.2) fl = 0;
      const f = clamp(fl, 0, 1);
      const cx = x + w / 2,
        cy = y + h / 2,
        R0 = Math.min(w, h) * 0.47,
        r2 = R0 * 0.74,
        hr = Math.max(5, r2 / 6.5),
        dx = hr * 1.5,
        dy = hr * Math.sqrt(3);
      X.save();
      X.beginPath();
      X.arc(cx, cy, r2, 0, TAU);
      X.clip();
      FR(cx - r2, cy - r2, r2 * 2, r2 * 2, '#000');
      const bnd = cy - r2 + f * 2 * r2;
      X.lineWidth = 2;
      for (let i = -1; i <= Math.ceil((2 * r2) / dx) + 1; i++)
        for (let j = -1; j <= Math.ceil((2 * r2) / dy) + 1; j++) {
          const hx = cx - r2 + i * dx,
            hy = cy - r2 + j * dy + (i % 2 ? dy / 2 : 0),
            mint = hy < bnd + n1(i * 1.7 + j * 0.3) * hr * 1.2;
          hexP(hx, hy, hr * 0.92);
          X.fillStyle = mint ? A('g', 0.95) : A('r', 0.92);
          X.fill();
          X.strokeStyle = '#000';
          X.stroke();
        }
      X.restore();
      X.strokeStyle = A('a', 0.9);
      X.lineWidth = 1.6;
      for (let i = 1; i < 8; i++) {
        const yy = cy - R0 + (2 * R0 * i) / 8,
          rx = Math.sqrt(Math.max(0, R0 * R0 - (yy - cy) ** 2));
        X.beginPath();
        X.ellipse(cx, yy, rx, rx * 0.16, 0, 0, TAU);
        X.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI + t * 0.2;
        X.beginPath();
        X.ellipse(cx, cy, Math.abs(Math.cos(a)) * R0 + 0.1, R0, 0, 0, TAU);
        X.stroke();
      }
      X.lineWidth = 2.5;
      X.beginPath();
      X.arc(cx, cy, R0, 0, TAU);
      X.stroke();
      lbox(`${(f * 100).toFixed(1)}%`, x + w - 4, y + h - 4 - 14 * 1.45, 14, 'g', true, 'right');
    },
  };
});
