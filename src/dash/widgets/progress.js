import { R, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { CJK, FB, FM, MW, T } from '../../core/type.js';
import { FR, blink } from '../../core/draw.js';
import { PROG_LABS } from '../../core/vocab.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('progress', { strip: true, w: 1.5 }, p => {
  const lab = pick(PROG_LABS);
  let k = rr(0, 0.6),
    hold = 0;
  const sp = rr(0.04, 0.15);
  return {
    title: '',
    draw(x, y, w, h, t, dt) {
      if (hold > 0) {
        hold -= dt;
        if (hold <= 0) k = 0;
      } else {
        k += sp * dt * (0.5 + R());
        if (k >= 1) {
          k = 1;
          hold = 2;
          chatS('ok');
        }
      }
      const f = CJK.test(lab) ? FM(h * 0.42, 700) : FB(h * 0.4, 800),
        lw = Math.min(w * 0.35, MW(lab, f) + 18);
      T(lab, x + 6, y + h / 2 + 1, f, A('a'), 'left', 'middle');
      const bx = x + lw,
        bw = w - lw - 90,
        n = Math.max(10, Math.floor(bw / 11));
      for (let i = 0; i < n; i++)
        FR(
          bx + (i * bw) / n,
          y + h * 0.26,
          bw / n - 3,
          h * 0.48,
          i / n < k ? A(k >= 1 ? 'g' : 'a', 0.9) : A('a', 0.12)
        );
      const s = k >= 1 ? (blink(t, 3) ? 'COMPLETE' : '完了') : `${(k * 100).toFixed(1)}%`;
      T(
        s,
        x + w - 6,
        y + h / 2 + 1,
        CJK.test(s) ? FM(h * 0.45) : FB(h * 0.42, 800),
        A(k >= 1 ? 'g' : 'w'),
        'right',
        'middle'
      );
    },
  };
});
