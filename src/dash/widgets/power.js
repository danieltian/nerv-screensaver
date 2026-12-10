import { chance, clamp, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FC, FM, FT, T } from '../../core/type.js';
import { FR } from '../../core/draw.js';
import { REGIONS } from '../../core/vocab.js';
import { def } from '../widget.js';

def('power', { minW: 190, minH: 120, pref: 'any', w: 1, era: { tv: 0.5, eoe: 0.2, rb: 1.6 } }, p => {
  const n = clamp(Math.floor((p.ch - 22) / 18), 4, 10),
    rg = REGIONS.slice(0, n).map(r => ({ r, v: rr(0, 0.4), s: rr(0.03, 0.12) }));
  const title = pick(['POWER TRANSFER', '送電状況', 'NATIONWIDE GRID', '電力供給', 'POWER ROUTING']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const rh = (h - 20) / n;
      let tot = 0;
      rg.forEach((o, i) => {
        o.v = Math.min(1, o.v + o.s * dt);
        if (o.v >= 1 && chance(dt * 0.08)) o.v = 0;
        tot += o.v;
        const ry = y + i * rh,
          fs = Math.min(12.5, rh * 0.62);
        T(o.r[0], x + 3, ry + rh / 2, FM(fs, 700), A('a'), 'left', 'middle');
        T(o.r[1], x + 3 + fs * 3.2, ry + rh / 2, FC(fs * 0.9, 600), A('a', 0.65), 'left', 'middle');
        const bx = x + w * 0.46,
          bw = w * 0.38,
          ns = 18;
        FR(bx, ry + rh * 0.25, bw, rh * 0.5, A('a', 0.08));
        for (let s = 0; s < ns * o.v; s++)
          FR(bx + (s * bw) / ns, ry + rh * 0.25, bw / ns - 1.5, rh * 0.5, A(o.v >= 1 ? 'g' : 'b', 0.88));
        T(
          o.v >= 1 ? 'OK' : `${Math.round(o.v * 100)}%`,
          x + w - 3,
          ry + rh / 2,
          FT(fs),
          A(o.v >= 1 ? 'g' : 'w'),
          'right',
          'middle'
        );
      });
      T(
        `TOTAL ${Math.round((tot / n) * 180e6).toLocaleString('en-US')} kW`,
        x + w - 3,
        y + h - 2,
        FT(13),
        A('w'),
        'right',
        'bottom'
      );
    },
  };
});
