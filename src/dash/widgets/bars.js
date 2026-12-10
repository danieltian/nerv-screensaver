import { X } from '../../core/canvas.js';
import { Walk, chance, clamp, pad, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FC, FT, FX, T } from '../../core/type.js';
import { FR, L } from '../../core/draw.js';
import { BAR_LABS } from '../../core/vocab.js';
import { def } from '../widget.js';

def('bars', { minW: 110, minH: 90, pref: 'any', w: 3, era: { tv: 1.4, eoe: 1.4, rb: 2.5 } }, p => {
  const hz = p.ch > p.cw ? chance(0.75) : chance(0.2);
  const n = hz ? clamp(Math.floor(p.ch / 24), 3, 12) : clamp(Math.floor(p.cw / 28), 4, 16);
  const bs = Array.from({ length: n }, (_, i) => ({
    v: Walk(0.1, 0.95, rr(0.4, 1.6)),
    pk: 0,
    l: hz ? pick(BAR_LABS) : pad(i + 1),
  }));
  const lim = rr(0.78, 0.9),
    seg = chance(0.5);
  const title = pick([
    'LOAD MONITOR',
    'PRESSURE',
    'OUTPUT LEVEL',
    'POWER DISTRIBUTION',
    '出力分布',
    '負荷状況',
    'NERVE LOAD',
  ]);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      X.lineWidth = 1.5;
      if (hz) {
        const lw = Math.min(84, w * 0.32),
          bh = h / n;
        bs.forEach((b, i) => {
          const v = b.v.step(dt);
          b.pk = Math.max(v, b.pk - dt * 0.15);
          const by = y + i * bh + bh * 0.16,
            hh = bh * 0.68,
            bx = x + lw,
            bw = w - lw - 44;
          T(b.l, x + 2, by + hh / 2, FX(b.l, Math.min(13, hh * 0.9), 700), A('a', 0.9), 'left', 'middle');
          FR(bx, by, bw, hh, A('a', 0.08));
          const k = v > lim ? 'r' : 'a';
          if (seg) {
            const ns = Math.max(4, Math.floor(bw / 9)),
              s2 = bw / ns;
            for (let s = 0; s < ns * v; s++) FR(bx + s * s2, by, s2 - 3, hh, A(s / ns > lim ? 'r' : k, 0.9));
          } else FR(bx, by, bw * v, hh, A(k, 0.85));
          FR(bx + bw * b.pk - 1.5, by - 1, 3, hh + 2, A('w', 0.9));
          X.strokeStyle = A('r', 0.7);
          L(bx + bw * lim, by - 2, bx + bw * lim, by + hh + 2);
          T((v * 100).toFixed(1), x + w - 2, by + hh / 2, FT(Math.min(13, hh)), A(k), 'right', 'middle');
        });
      } else {
        const bw = w / n,
          top = y + 4,
          bh = h - 22;
        X.strokeStyle = A('r', 0.7);
        X.setLineDash([4, 3]);
        L(x, top + bh * (1 - lim), x + w, top + bh * (1 - lim));
        X.setLineDash([]);
        bs.forEach((b, i) => {
          const v = b.v.step(dt);
          b.pk = Math.max(v, b.pk - dt * 0.15);
          const bx = x + i * bw + bw * 0.16,
            ww = bw * 0.68;
          FR(bx, top, ww, bh, A('a', 0.07));
          const k = v > lim ? 'r' : 'a';
          if (seg) {
            const ns = Math.max(5, Math.floor(bh / 8)),
              s2 = bh / ns;
            for (let s = 0; s < ns * v; s++)
              FR(bx, top + bh - (s + 1) * s2 + 1, ww, s2 - 3, A(s / ns > lim ? 'r' : k, 0.9));
          } else FR(bx, top + bh * (1 - v), ww, bh * v, A(k, 0.85));
          FR(bx - 1, top + bh * (1 - b.pk) - 1.5, ww + 2, 3, A('w', 0.9));
          T(b.l, bx + ww / 2, y + h - 2, FC(Math.min(13, bw * 0.6), 700), A('a', 0.85), 'center', 'bottom');
        });
      }
    },
  };
});
