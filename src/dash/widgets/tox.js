import { X } from '../../core/canvas.js';
import { Walk, clamp, pad, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FT, MW, T } from '../../core/type.js';
import { SR } from '../../core/draw.js';
import { def } from '../widget.js';

def('tox', { minW: 210, minH: 120, pref: 'wide', w: 1.5, era: { tv: 1.8, eoe: 1.5, rb: 0.6 } }, p => {
  const n = clamp(Math.floor(p.ch / 42), 2, 5),
    vs = Array.from({ length: n }, () => Walk(0.15, 0.95, rr(0.3, 1))),
    title = pick(['MENTAL CONTAMINATION LEVEL', '精神汚染レベル', 'PSYCHO-TOXICITY', 'PILOT CONDITION']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const rh = h / n,
        nf = FB(rh * 0.5, 900),
        nw = MW('00', nf) + 12;
      for (let i = 0; i < n; i++) {
        const v = vs[i].step(dt),
          ry = y + i * rh + rh * 0.15,
          bh = rh * 0.7;
        T(pad(i), x + 2, ry + bh / 2, nf, A('a'), 'left', 'middle');
        const bx = x + nw,
          bw = w - nw - 4,
          g = X.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, '#0a1f8a');
        g.addColorStop(0.6, '#2f7bff');
        g.addColorStop(1, '#bfe4ff');
        X.fillStyle = g;
        X.fillRect(bx, ry, bw * v, bh);
        X.fillStyle = 'rgba(0,0,0,.35)';
        for (let q = bx; q < bx + bw * v; q += 6) X.fillRect(q, ry, 2, bh);
        SR(bx + 1, ry + 1, bw - 2, bh - 2, '#5aa0ff', 1.5);
        T((v * 100).toFixed(1), bx + bw - 8, ry + bh / 2, FT(Math.min(16, bh * 0.5)), '#fff', 'right', 'middle');
      }
    },
  };
});
