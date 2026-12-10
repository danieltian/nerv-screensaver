import { Walk, clamp, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { CJK, FB, FM, T } from '../../core/type.js';
import { FR, SR } from '../../core/draw.js';
import { BAR_LABS, LAMP_LABS } from '../../core/vocab.js';
import { def } from '../widget.js';

def('table', { minW: 210, minH: 130, pref: 'any', w: 1.5, era: { tv: 2, eoe: 1.5, rb: 0.6 } }, p => {
  const n = clamp(Math.floor(p.ch / 30), 3, 10),
    rows = Array.from({ length: n }, () => ({ l: pick(LAMP_LABS.concat(BAR_LABS)), v: Walk(0.1, 1, rr(0.3, 1.2)) })),
    title = pick(['SYSTEM TABLE', '系統一覧', 'DISTRIBUTION', '回路状況']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const rh = h / n,
        lw = Math.min(w * 0.34, 124),
        fs = Math.min(13, rh * 0.42);
      rows.forEach((r, i) => {
        const v = r.v.step(dt),
          ry = y + i * rh + rh * 0.12,
          bh = rh * 0.76;
        FR(x, ry, lw, bh, '#000');
        SR(x + 1, ry + 1, lw - 2, bh - 2, A('a'), 2);
        T(r.l, x + lw / 2, ry + bh / 2 + 1, CJK.test(r.l) ? FM(fs) : FB(fs, 800), A('a'), 'center', 'middle');
        const bx = x + lw + 8,
          bw = w - lw - 54,
          ns = Math.max(4, Math.floor(bw / 16));
        for (let s = 0; s < ns; s++)
          FR(bx + (s * bw) / ns, ry + bh * 0.2, bw / ns - 4, bh * 0.6, s / ns < v ? A('g', 0.95) : A('g', 0.1));
        T((v * 100).toFixed(0), x + w - 2, ry + bh / 2 + 1, FB(Math.min(18, bh * 0.6), 900), A('r'), 'right', 'middle');
      });
    },
  };
});
