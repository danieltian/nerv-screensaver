import { X } from '../../core/canvas.js';
import { Walk, clamp, rr, shuffle } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FT, FX, T } from '../../core/type.js';
import { L } from '../../core/draw.js';
import { READ_LABS } from '../../core/vocab.js';
import { def } from '../widget.js';

/* strip widgets: thin bands carved out of the layout */
def('valrow', { strip: true, w: 2, era: { tv: 0.8, eoe: 0.8, rb: 2 } }, p => {
  const n = clamp(Math.floor(p.cw / 150), 2, 10),
    cs = shuffle(READ_LABS)
      .slice(0, n)
      .map(r => ({ r, v: Walk(r[2], r[3], rr(0.3, 1.2)) }));
  return {
    title: '',
    draw(x, y, w, h, t, dt) {
      const cw = w / n;
      cs.forEach((c, i) => {
        const cx = x + i * cw,
          v = c.v.step(dt);
        X.strokeStyle = A('a', 0.4);
        X.lineWidth = 1.5;
        if (i) L(cx + 0.5, y + 3, cx + 0.5, y + h - 3);
        T(c.r[0], cx + 6, y + h * 0.3, FX(c.r[0], Math.min(11.5, h * 0.3), 700), A('a', 0.8), 'left', 'middle');
        T(
          v.toFixed(c.r[4]) + ' ' + c.r[1],
          cx + 6,
          y + h * 0.72,
          FT(Math.min(14, h * 0.36)),
          A('w', 0.95),
          'left',
          'middle'
        );
      });
    },
  };
});
