import { clamp, n1, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FT, T } from '../../core/type.js';
import { FR } from '../../core/draw.js';
import { def } from '../widget.js';

def('spec', { minW: 150, minH: 80, pref: 'wide', w: 2, era: { tv: 0.8, eoe: 0.8, rb: 1.3 } }, p => {
  const n = clamp(Math.floor(p.cw / 10), 12, 60),
    pk = new Array(n).fill(0),
    seed = rr(0, 99),
    rate = rr(1, 3);
  const title = pick(['SPECTRUM', 'FREQUENCY ANALYSIS', '周波数解析', 'S/N MONITOR', 'RESONANCE BAND']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const bw = w / n,
        top = y + 2,
        bh = h - 16;
      for (let i = 0; i < n; i++) {
        let v = 0.5 + 0.5 * n1(i * 0.25 + t * rate + seed);
        v *= 0.45 + 0.55 * (0.5 + 0.5 * n1(i * 0.05 - t * 0.3 + seed * 2));
        v = clamp(v, 0, 1);
        pk[i] = Math.max(v, pk[i] - dt * 0.35);
        const bx = x + i * bw + 1,
          b2 = bh * v;
        FR(bx, top + bh - b2, bw - 3, b2, A(v > 0.8 ? 'r' : v > 0.6 ? 'b' : 'a', 0.88));
        FR(bx, top + bh - bh * pk[i] - 1.5, bw - 3, 3, A('w', 0.85));
      }
      const f = FT(10.5);
      T('0', x, y + h, f, A('a', 0.7), 'left', 'bottom');
      T('2.0k', x + w / 2, y + h, f, A('a', 0.7), 'center', 'bottom');
      T('4.0kHz', x + w, y + h, f, A('a', 0.7), 'right', 'bottom');
    },
  };
});
