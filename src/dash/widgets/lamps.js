import { chance, clamp, pick, rr, wpick } from '../../core/util.js';
import { A } from '../../core/era.js';
import { CJK, FB, FM, T } from '../../core/type.js';
import { FR, SR, blink } from '../../core/draw.js';
import { LAMP_LABS } from '../../core/vocab.js';
import { def } from '../widget.js';

def('lamps', { minW: 120, minH: 70, pref: 'any', w: 2, era: { tv: 1.4, eoe: 1.4, rb: 1.5 } }, p => {
  const cols = clamp(Math.floor(p.cw / 76), 2, 8),
    rows = clamp(Math.floor(p.ch / 30), 2, 16),
    sw = q => [3, 5, 1, 0.6][q];
  const ls = Array.from({ length: cols * rows }, () => ({
    l: pick(LAMP_LABS),
    s: wpick([0, 1, 2, 3], sw),
    ph: rr(0, 1),
  }));
  const title = pick(['CONTROL PANEL', 'LOCK STATUS', '制御盤', 'SAFETY SYSTEMS', 'CAGE CONTROL', '安全装置']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      if (chance(dt * 1.5)) pick(ls).s = wpick([0, 1, 2, 3], sw);
      const cw = w / cols,
        ch = h / rows,
        fs = Math.min(13, ch * 0.45);
      ls.forEach((l, i) => {
        const cx = x + (i % cols) * cw + 2,
          cy = y + Math.floor(i / cols) * ch + 2,
          ww = cw - 4,
          hh = ch - 4;
        const lit = l.s === 1 || (l.s === 2 && blink(t + l.ph, 1.8)) || (l.s === 3 && blink(t + l.ph, 3)),
          k = l.s === 3 ? 'r' : l.s === 2 ? 'g' : 'a';
        if (lit) {
          FR(cx, cy, ww, hh, A(k, 0.92));
          T(l.l, cx + ww / 2, cy + hh / 2 + 1, CJK.test(l.l) ? FM(fs) : FB(fs, 800), '#000', 'center', 'middle');
        } else {
          SR(cx + 1, cy + 1, ww - 2, hh - 2, A(k, 0.4), 1.5);
          T(
            l.l,
            cx + ww / 2,
            cy + hh / 2 + 1,
            CJK.test(l.l) ? FM(fs, 700) : FB(fs, 700),
            A(k, 0.42),
            'center',
            'middle'
          );
        }
      });
    },
  };
});
