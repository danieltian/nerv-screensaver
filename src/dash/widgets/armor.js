import { clamp, pad, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FM, T } from '../../core/type.js';
import { FR, SR, blink } from '../../core/draw.js';
import { def } from '../widget.js';

def('armor', { minW: 130, minH: 150, pref: 'tall', w: 1, era: { tv: 0.9, eoe: 1.5, rb: 0.6 } }, p => {
  const n = clamp(Math.floor(p.ch / 15), 8, 22);
  let k = rr(0, n * 0.6);
  const sp = rr(0.25, 0.9);
  const title = pick(['ARMOR LAYERS', '特殊装甲', 'GEOFRONT ARMOR', '装甲板 状況']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      k += dt * sp;
      if (k > n + 3) k = 0;
      const rh = h / n,
        fk = Math.floor(k);
      for (let i = 0; i < n; i++) {
        const ry = y + i * rh,
          br = i < fk,
          cur = i === fk,
          fs = Math.min(12.5, rh * 0.7),
          lab = `第${pad(i + 1)}装甲板`;
        if (br) FR(x + 2, ry + 1, w - 4, rh - 2, A('r', 0.65));
        else if (cur && blink(t, 4)) FR(x + 2, ry + 1, w - 4, rh - 2, A('r', 0.95));
        else SR(x + 2.5, ry + 1.5, w - 5, rh - 3, A('a', 0.4), 1.5);
        const dk = br || (cur && blink(t, 4));
        T(lab, x + 6, ry + rh / 2, FM(fs, 700), dk ? '#000' : A('a', 0.9), 'left', 'middle');
        T(
          br ? 'BREACHED' : cur ? '突破中' : 'INTACT',
          x + w - 6,
          ry + rh / 2,
          cur && !br ? FM(fs, 700) : FB(fs, 800),
          dk ? '#000' : A('a', 0.55),
          'right',
          'middle'
        );
      }
    },
  };
});
