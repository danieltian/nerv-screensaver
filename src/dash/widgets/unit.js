import { pick } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FC, FF, FM, FX, MW, T, TS, fit } from '../../core/type.js';
import { FR, blink } from '../../core/draw.js';
import { USTATES, unitsForEra } from '../../core/vocab.js';
import { def } from '../widget.js';

def('unit', { minW: 240, minH: 100, pref: 'any', w: 2, era: { tv: 0.8, eoe: 0.8, rb: 1.3 } }, p => {
  const u = pick(unitsForEra()),
    st = pick(USTATES),
    title = pick(['EVA STATUS', '機体状況', 'UNIT MONITOR', 'EVANGELION']);
  return {
    title,
    draw(x, y, w, h0, t) {
      const h = Math.min(h0, w * 0.62, 230);
      y += (h0 - h) / 2;
      const fs = fit(u.n, FM, w * 0.4, h * 0.9, 0.8);
      TS(u.n, x + 2, y + h * 0.52, FM(fs), A('a'), fs * 0.03, 'left', 'middle', 0.8);
      const nx = x + 8 + MW(u.n, FM(fs)) * 0.8 + 8,
        rw = x + w - nx,
        lf = Math.min(17, h * 0.15, rw / 6.5);
      T(u.jp, nx, y + h * 0.15, FM(lf * 1.3), A('a'), 'left', 'middle');
      T('EVANGELION ' + u.en, nx, y + h * 0.34, FB(lf * 0.8, 800), A('a', 0.8), 'left', 'middle');
      T('PILOT', nx, y + h * 0.5, FC(lf * 0.62, 600), A('a', 0.55), 'left', 'middle');
      T(u.pl, nx, y + h * 0.61, FB(lf * 0.85, 800), A('w', 0.95), 'left', 'middle');
      const on = st[2] !== 'r' || blink(t, 2);
      FR(nx, y + h * 0.73, rw - 2, h * 0.22, A(st[2], on ? 0.9 : 0.15));
      const ss = `${st[0]}  ${st[1]}`;
      T(
        ss,
        nx + (rw - 2) / 2,
        y + h * 0.84 + 1,
        FX(ss, Math.min(h * 0.13, lf, fit(ss, FF(ss), rw - 14, 99)), 700),
        '#000',
        'center',
        'middle'
      );
    },
  };
});
