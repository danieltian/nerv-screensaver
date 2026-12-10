import { X } from '../../core/canvas.js';
import { clamp, pick, ri } from '../../core/util.js';
import { A, E } from '../../core/era.js';
import { FC, FT, T } from '../../core/type.js';
import { FR, L } from '../../core/draw.js';
import { def } from '../widget.js';

def('gene', { minW: 110, minH: 120, pref: 'tall', w: 1, era: { tv: 0.8, eoe: 0.6, rb: 1 } }, p => {
  const nc = clamp(Math.floor((p.cw - 56) / 34), 2, 5),
    seqs = Array.from({ length: nc }, () => Array.from({ length: 240 }, () => ri(0, 3)));
  const cols = ['a', 'g', 'c', 'r'];
  let off = 0;
  const match = pick(['99.89%', '99.89%', '98.73%', '100.00%']);
  const title = pick(['GENE PATTERN', '遺伝子パターン', 'DNA COMPARISON', '固有波形パターン']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      off += dt * 7;
      const rh = 7,
        cw = (w - 58) / nc,
        rows = Math.ceil(h / rh) + 1,
        fo = off % 1;
      for (let c = 0; c < nc; c++) {
        const s = seqs[c];
        for (let r = 0; r < rows; r++) {
          const v = s[(Math.floor(off) + r) % 240];
          FR(x + c * cw + 2, y + r * rh - fo * rh, cw * (0.32 + v * 0.18), rh - 2, A(cols[v], 0.85));
        }
      }
      const mx = x + w - 4;
      FR(mx - 52, y, 54, h, E.pan);
      X.strokeStyle = A('a', 0.4);
      X.lineWidth = 1;
      L(mx - 52, y, mx - 52, y + h);
      T('MATCH', mx, y + 4, FC(12, 700), A('a', 0.8), 'right', 'top');
      T(match, mx, y + 20, FT(14), A('w'), 'right', 'top');
      ['A', 'C', 'G', 'T'].forEach((q, i) => {
        FR(mx - 46, y + 46 + i * 16, 9, 9, A(cols[i], 0.9));
        T(q, mx, y + 51 + i * 16, FT(11), A(cols[i]), 'right', 'middle');
      });
    },
  };
});
