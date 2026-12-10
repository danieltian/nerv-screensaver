import { pad, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FC, FM, MW, T } from '../../core/type.js';
import { FR, SR, seven } from '../../core/draw.js';
import { def } from '../widget.js';

def('timer', { minW: 200, minH: 90, pref: 'wide', w: 2, era: { tv: 1.6, eoe: 1, rb: 0.8 } }, p => {
  let rem = rr(20, 299);
  const mode = pick(['NORMAL', 'NORMAL', 'RACING', 'SLOW']);
  const title = pick(['INTERNAL BATTERY', '活動限界', 'ACTIVE TIME', 'POWER SUPPLY', '内部電源']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      rem -= dt * (mode === 'SLOW' ? 0.5 : 1);
      if (rem < 0) rem = rr(60, 299);
      const lw = Math.min(w * 0.24, 100),
        dw = w - lw - 12,
        dh = Math.min(h * 0.56, dw / 4.3),
        lf = Math.min(13, h * 0.13);
      T('ACTIVE TIME REMAINING', x + 4, y + 3, FC(lf, 700), A('a', 0.95), 'left', 'top');
      if (dw > MW('ACTIVE TIME REMAINING', FC(lf, 700)) + lf * 7)
        T('活動限界まで', x + dw, y + 3, FM(lf * 0.95, 700), A('a', 0.75), 'right', 'top');
      seven(
        `${Math.floor(rem / 60)}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem * 100) % 100))}`,
        x + 4,
        y + lf + 8 + (h - lf - 8 - dh) / 2,
        dh,
        rem < 10 ? A('r') : A('b'),
        A('a', 0.07)
      );
      const lx = x + w - lw,
        lh = Math.min(24, (h - 10) / 4);
      [
        ['INTERNAL', 1],
        ['EXTERNAL', 0],
        [mode, 1],
        ['UMBILICAL', 0],
      ].forEach((q, i) => {
        const ly = y + 2 + i * (lh + 3);
        if (q[1]) {
          FR(lx, ly, lw, lh, A(i === 2 && mode === 'RACING' ? 'r' : 'a', 0.95));
          T(q[0], lx + lw / 2, ly + lh / 2 + 1, FB(lh * 0.55, 800), '#000', 'center', 'middle');
        } else {
          SR(lx + 1, ly + 1, lw - 2, lh - 2, A('a', 0.4), 1.5);
          T(q[0], lx + lw / 2, ly + lh / 2 + 1, FB(lh * 0.55, 700), A('a', 0.4), 'center', 'middle');
        }
      });
    },
  };
});
