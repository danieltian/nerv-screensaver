import { X } from '../../core/canvas.js';
import { Walk, clamp, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FR, L, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('pillars', { minW: 160, minH: 120, pref: 'any', w: 2, era: { tv: 2, eoe: 1.2, rb: 0.8 } }, p => {
  const n = clamp(Math.floor(p.cw / 42), 4, 12),
    vs = Array.from({ length: n }, () => Walk(0.2, 0.95, rr(0.4, 1.4))),
    lim = rr(0.7, 0.85),
    title = pick(['OUTPUT', 'NERVE RESPONSE', '神経反応', 'PULSE LEVEL', '反応値']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const g = X.createLinearGradient(0, y + h, 0, y);
      g.addColorStop(0, A('r'));
      g.addColorStop(0.55, A('b'));
      g.addColorStop(1, A('g'));
      const cw = w / n;
      for (let i = 0; i < n; i++) {
        const v = vs[i].step(dt),
          bx = x + i * cw + cw * 0.2,
          bw = cw * 0.6;
        FR(bx, y, bw, h, 'rgba(255,255,255,.04)');
        X.fillStyle = g;
        X.fillRect(bx, y + h * (1 - v), bw, h * v);
        X.strokeStyle = A('g', 0.9);
        X.lineWidth = 2;
        L(x + i * cw + 1, y, x + i * cw + 1, y + h);
      }
      X.strokeStyle = A('r');
      X.lineWidth = 3;
      L(x, y + h * (1 - lim), x + w, y + h * (1 - lim));
      lbox('LIMIT', x + w - 4, y + h * (1 - lim) - 20, 11, 'r', true, 'right');
    },
  };
});
