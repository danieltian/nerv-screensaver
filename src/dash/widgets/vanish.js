import { R, chance, clamp, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, T, fit } from '../../core/type.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('vanish', { minW: 190, minH: 120, pref: 'any', w: 1.4, era: { tv: 1.6, eoe: 2, rb: 0.6 } }, p => {
  const cols = p.cw > 380 ? 3 : 2,
    rows = clamp(Math.floor(p.ch / 32), 3, 10),
    n = cols * rows;
  let st = Array.from({ length: n }, () => chance(0.3)),
    nx = rr(0.3, 0.8);
  const title = pick(['SIGNAL MONITOR', '反応監視', 'TARGET LIST', 'CONTACT STATUS']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      nx -= dt;
      if (nx <= 0) {
        nx = rr(0.2, 0.7);
        const a = [...st.keys()].filter(i => !st[i]);
        if (a.length) {
          st[pick(a)] = true;
          chatS('blip', 500 + R() * 300);
        } else st = st.map(() => chance(0.15));
      }
      const cw = w / cols,
        rh = h / rows;
      for (let i = 0; i < n; i++) {
        const cx = x + (i % cols) * cw + cw / 2,
          cy = y + Math.floor(i / cols) * rh + rh / 2,
          g = st[i],
          s = g ? 'VANISHED' : 'CONTACT';
        T(
          s,
          cx,
          cy,
          FB(
            Math.min(
              rh * 0.55,
              fit('VANISHED', z => FB(z, 800), cw * 0.86, 99)
            ),
            800
          ),
          g ? A('r') : A('g', 0.55),
          'center',
          'middle'
        );
      }
    },
  };
});
