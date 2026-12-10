import { clamp, pick, rr } from '../../core/util.js';
import { A, CEL, E } from '../../core/era.js';
import { FV, MW, T } from '../../core/type.js';
import { FR, blink } from '../../core/draw.js';
import { genLog } from '../../core/vocab.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('log', { minW: 170, minH: 80, pref: 'any', w: 3, era: { tv: 1.4, eoe: 1.4, rb: 2.5 } }, p => {
  const fs = CEL() ? clamp(p.ch / 11, 11, 15) : clamp(p.ch / 13, 9, 12.5),
    lh = fs * (CEL() ? 1.5 : 1.38),
    max = Math.ceil(p.ch / lh) + 1,
    ls = [];
  for (let i = 0; i < max; i++) ls.push(genLog());
  let cur = genLog(),
    shown = 0,
    wait = 0;
  const sp = rr(50, 140);
  const title = pick(['SYSTEM LOG', 'MAGI LOG', '通信記録', 'OPERATION LOG', 'EVENT MONITOR', 'CENTRAL DOGMA LOG']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      if (wait > 0) {
        wait -= dt;
        if (wait <= 0) {
          ls.push(cur);
          if (ls.length > max) ls.shift();
          cur = genLog();
          shown = 0;
          chatS('type');
        }
      } else {
        shown += sp * dt;
        if (shown >= cur.s.length) {
          shown = cur.s.length;
          wait = rr(0.05, 0.7);
        }
      }
      const f = FV(fs);
      let py = y + h - lh * 0.3;
      const st = (l, yy) => {
        if (!l.st) return;
        const sw = MW(l.st, f);
        FR(x + w - sw - 10, yy - fs, sw + 10, lh, E.pan);
        T(l.st, x + w - 3, yy, f, A(l.c), 'right');
      };
      const part = cur.s.slice(0, Math.floor(shown));
      T(part, x + 3, py, f, A('a', 0.95));
      if (wait <= 0 || blink(t, 3)) FR(x + 4 + MW(part, f), py - fs * 0.8, fs * 0.55, fs * 0.9, A('a', 0.9));
      if (wait > 0) st(cur, py);
      for (let i = ls.length - 1; i >= 0; i--) {
        py -= lh;
        if (py < y) break;
        const l = ls[i];
        T(l.s, x + 3, py, f, A('a', l.dim ? 0.5 : 0.85));
        st(l, py);
      }
    },
  };
});
