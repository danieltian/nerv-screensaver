import { X } from '../../core/canvas.js';
import { TAU, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, MW, T } from '../../core/type.js';
import { FR, L, SR, blink } from '../../core/draw.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('capture', { minW: 150, minH: 110, pref: 'any', w: 1.2, era: { tv: 1.6, eoe: 1, rb: 0.6 } }, p => {
  const title = pick(['TARGET CAPTURE', '目標捕捉', 'LOCK SYSTEM', 'CAPTURE MODE']);
  let st = 0,
    ts = 0,
    nx = rr(3, 5);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      ts += dt;
      if (ts > nx) {
        ts = 0;
        nx = rr(3, 5);
        st = 1 - st;
        if (st) chatS('lock');
      }
      const yc = '#ffd21a',
        bw = w * 0.8,
        bh = h * 0.6,
        bx = x + (w - bw) / 2,
        by = y + (h - bh) / 2;
      X.strokeStyle = yc;
      X.lineWidth = 3;
      X.strokeRect(bx, by, bw, bh);
      X.lineWidth = 1.5;
      L(x, y + h / 2, bx, y + h / 2);
      L(bx + bw, y + h / 2, x + w, y + h / 2);
      L(x + w / 2, y, x + w / 2, by);
      L(x + w / 2, by + bh, x + w / 2, y + h);
      const k = st ? 1 : 0.45 + 0.15 * Math.sin(t * 6);
      X.fillStyle = A('g', st ? 0.95 : 0.5);
      X.beginPath();
      X.ellipse(x + w / 2, y + h / 2, bw * 0.4 * k, bh * 0.36 * k, 0, 0, TAU);
      X.fill();
      X.strokeStyle = A('g');
      X.lineWidth = 2.5;
      X.stroke();
      if (st && blink(t, 2.5, 0.7)) {
        const f = FB(Math.min(bh * 0.16, bw * 0.1), 800),
          s = 'CAPTURE',
          tw = MW(s, f) + 14;
        FR(x + w / 2 - tw / 2, y + h / 2 - bh * 0.1, tw, bh * 0.2, '#000');
        SR(x + w / 2 - tw / 2, y + h / 2 - bh * 0.1, tw, bh * 0.2, yc, 2.5);
        T(s, x + w / 2, y + h / 2 + 1, f, yc, 'center', 'middle');
      }
    },
  };
});
