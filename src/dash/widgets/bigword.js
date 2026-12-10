import { chance, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, T, fit } from '../../core/type.js';
import { FR, blink, chevrons } from '../../core/draw.js';
import { def } from '../widget.js';

def('bigword', { minW: 150, minH: 100, pref: 'any', w: 1.6, full: 1, era: { tv: 2, eoe: 2, rb: 0.8 } }, p => {
  const wd = pick([
      'ALERT',
      'LOST',
      'REFUSED',
      'CAPTURE',
      'DENIED',
      'SEALED',
      'WARNING',
      'EMERGENCY',
      'STANDBY',
      'LOCKED',
    ]),
    inv = chance(0.4),
    hz = rr(0.6, 1.4),
    dir = pick([1, -1]);
  return {
    title: '',
    draw(x, y, w, h, t) {
      const on = blink(t, hz, 0.8);
      FR(x, y, w, h, inv ? '#000' : A('r'));
      const bh = h * 0.2,
        cc = inv ? A('r', 0.85) : '#7a0000';
      chevrons(x, y + h * 0.03, w, bh, cc, t * 40, dir);
      chevrons(x, y + h * 0.97 - bh, w, bh, cc, t * 40, -dir);
      if (on) {
        const fs = fit(wd, z => FB(z, 900), w * 0.88, h * 0.44, 0.92);
        T(wd, x + w / 2, y + h / 2 + fs * 0.04, FB(fs, 900), inv ? A('r') : '#000', 'center', 'middle', 0.92);
      }
    },
  };
});
