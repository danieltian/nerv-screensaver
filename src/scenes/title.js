import { H, W } from '../core/canvas.js';
import { mkOnce, pick, ri, toDaiji } from '../core/util.js';
import { FM, T, TS, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { genTitle } from '../core/vocab.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

EV('title', { tv: 2.5, eoe: 1.5, rb: 1 }, 'silent', () => {
  const ep = ri(27, 52),
    [jp, en] = genTitle(),
    dj = toDaiji(ep),
    lay = pick(['stack', 'stack', 'vert']),
    wc = '#f4f0e8',
    head = `EPISODE:${ep}`,
    once = mkOnce();
  return {
    dur: 7,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (lt < 0.3) return;
      once('cut', true, () => sfx('stamp'));
      const mx = W * 0.08,
        mw = W * 0.84;
      if (lay === 'stack' || W < H) {
        const ci = jp.indexOf('、'),
          parts = ci > 0 && ci < jp.length - 1 ? [jp.slice(0, ci + 1), jp.slice(ci + 1)] : [jp];
        const s1 = fit(head, FM, mw * 0.55, H * 0.1, 0.85),
          sj = parts.map(s => fit(s, FM, mw, H * (parts.length > 1 ? 0.2 : 0.26), 0.8)),
          se = fit(en, z => FM(z, 700), mw * 0.8, H * 0.075, 0.88);
        const gap = H * 0.025,
          tot = s1 + sj.reduce((a, b) => a + b, 0) + se + gap * (parts.length + 1.5);
        let yy = H / 2 - tot / 2;
        TS(head, mx, yy + s1 * 0.85, FM(s1), wc, s1 * 0.02, 'left', 'alphabetic', 0.85);
        T(dj, mx + mw, yy + s1 * 0.85, FM(s1 * 0.42), wc, 'right', 'alphabetic');
        yy += s1 + gap;
        parts.forEach((s, i) => {
          TS(s, mx, yy + sj[i] * 0.88, FM(sj[i]), wc, sj[i] * 0.025, 'left', 'alphabetic', 0.8);
          yy += sj[i] + gap * 0.4;
        });
        yy += gap;
        TS(en, mx, yy + se * 0.85, FM(se, 700), wc, se * 0.015, 'left', 'alphabetic', 0.88);
      } else {
        const ch = [...jp],
          z = Math.min((H * 0.8) / ch.length, W * 0.16);
        let yy = H / 2 - (ch.length * z) / 2;
        const vx = W - mx - z / 2;
        ch.forEach(c => {
          if (c === '、') T(c, vx + z * 0.5, yy - z * 0.45, FM(z), wc, 'center', 'top');
          else TS(c, vx, yy, FM(z), wc, z * 0.025, 'center', 'top');
          yy += z;
        });
        const lw = W - mx * 2 - z * 1.5,
          s1 = fit(head, FM, lw * 0.7, H * 0.11, 0.85),
          se = fit(en, z2 => FM(z2, 700), lw, H * 0.08, 0.88);
        TS(head, mx, H * 0.3, FM(s1), wc, s1 * 0.02, 'left', 'alphabetic', 0.85);
        T(dj, mx, H * 0.3 + s1 * 0.75, FM(s1 * 0.45), wc, 'left', 'alphabetic');
        TS(en, mx, H * 0.74, FM(se, 700), wc, se * 0.015, 'left', 'alphabetic', 0.88);
      }
    },
  };
});
