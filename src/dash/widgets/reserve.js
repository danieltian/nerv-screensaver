import { X } from '../../core/canvas.js';
import { flip, lerp, pick, shuffle } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, T } from '../../core/type.js';
import { FR, L, lbox } from '../../core/draw.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('reserve', { minW: 230, minH: 130, pref: 'wide', w: 1.2, era: { tv: 1.6, eoe: 1.4, rb: 0.8 } }, p => {
  const n = 6,
    title = pick(['RESERVE ENERGY REMAINING', '予備電源 残量', 'INTERNAL POWER', 'EVA-01 : ENTRY PLUG']),
    sys = shuffle(['LIFE SUPPORT SYSTEM', 'LINK CONTROL SYSTEM', 'EXTERNAL COMMUNICATIONS', 'LCL CIRCULATION']).slice(
      0,
      2
    );
  let lv = n,
    tv = 0;
  return {
    title,
    draw(x, y, w, h, t, dt) {
      tv += dt;
      if (tv > 2.2) {
        tv = 0;
        lv = lv <= 1 ? n : lv - 1;
        chatS('tick', lv < 3);
      }
      const fs = Math.min(12, h * 0.085),
        ax = x + fs * 3,
        by = y + h * 0.74,
        tp = y + fs * 1.2,
        sw = (w - fs * 3.5) / n;
      for (let i = 0; i < n; i++)
        T(
          '+0' + (i + 1),
          ax - 4,
          lerp(by - fs * 0.6, tp + fs * 0.6, i / (n - 1)),
          FB(fs * 0.82, 800),
          A('a'),
          'right',
          'middle'
        );
      for (let i = 0; i < n; i++) {
        const sx = ax + i * sw,
          sy = lerp(by - fs * 1.2, tp, i / (n - 1)),
          on = i < lv;
        FR(sx + 3, sy, sw * 0.8, fs * 1.05, on ? (i === lv - 1 && flip(t, 2) ? A('w') : A('r', 0.92)) : A('a', 0.12));
        T('SEG.' + (i + 1), sx + 3, sy - fs * 0.55, FB(fs * 0.7, 800), A('r', 0.9), 'left', 'middle');
      }
      X.strokeStyle = '#40d8ff';
      X.lineWidth = 2;
      L(x, by + fs * 0.5, x + w, by + fs * 0.5);
      lbox('BORDER LINE', x + w / 2, by - fs * 0.25, fs * 0.72, '#40d8ff', false, 'center', '#000');
      sys.forEach((s, i) =>
        T(s, x + 4, y + h - fs * (2.4 - i * 1.25), FB(fs * 0.8, 800), A('a', 0.9), 'left', 'middle')
      );
    },
  };
});
