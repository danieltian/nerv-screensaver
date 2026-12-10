import { X } from '../../core/canvas.js';
import { pad, pick, ri, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FT, T } from '../../core/type.js';
import { def } from '../widget.js';

def('warp', { minW: 180, minH: 120, pref: 'wide', w: 1.5, era: { tv: 1.8, eoe: 1, rb: 0.8 } }, p => {
  const n = ri(14, 22),
    nums = [0, 1, 2, 3].map(() => ri(1e6, 9e6)),
    sd = rr(0, 9),
    title = pick(['GRAVITY FIELD', '重力場', 'SPACE DISTORTION', '空間歪曲', 'FIELD DEFORMATION']);
  return {
    title,
    draw(x, y, w, h, t) {
      const bx = x + w * (0.5 + 0.3 * Math.sin(t * 0.3 + sd)),
        sg = w * 0.12,
        am = h * 0.28 * (0.6 + 0.4 * Math.sin(t * 0.7));
      X.lineWidth = 1.8;
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n,
          y0 = y + f * h,
          dir = f < 0.5 ? 1 : -1,
          str = 1 - Math.abs(f - 0.5) * 2;
        X.strokeStyle = f < 0.5 ? A('w', 0.9) : A('a', 0.95);
        X.beginPath();
        for (let px = 0; px <= w; px += 4) {
          const xx = x + px,
            d = xx - bx,
            yy = y0 + dir * am * str * Math.exp(-(d * d) / (2 * sg * sg));
          px ? X.lineTo(xx, yy) : X.moveTo(xx, yy);
        }
        X.stroke();
      }
      const fs = Math.min(14, h * 0.09);
      [
        [0.3, fs, '+', 0, 'w'],
        [0.75, fs, '+', 1, 'w'],
        [0.3, h - fs, '-', 2, 'a'],
        [0.75, h - fs, '+', 3, 'a'],
      ].forEach(q => T(`${q[2]}${pad(nums[q[3]], 8)}`, x + w * q[0], y + q[1], FT(fs), A(q[4]), 'center', 'middle'));
    },
  };
});
