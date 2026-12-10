import { X } from '../../core/canvas.js';
import { Walk, chance, clamp, pick, rr, shuffle } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FC, FT, FX, MW, T } from '../../core/type.js';
import { FR, L, blink } from '../../core/draw.js';
import { READ_LABS } from '../../core/vocab.js';
import { def } from '../widget.js';

def('readout', { minW: 150, minH: 80, pref: 'any', w: 3, era: { tv: 0.5, eoe: 0.5, rb: 2.5 } }, p => {
  const fs = clamp(p.ch / 9, 11, 15),
    rh = fs * 1.7,
    two = p.cw > 400,
    n = Math.max(2, Math.floor(p.ch / rh)) * (two ? 2 : 1);
  const rows = shuffle(READ_LABS)
    .slice(0, n)
    .map(r => ({ r, v: Walk(r[2], r[3], rr(0.3, 1.5)), warn: chance(0.1) }));
  const title = pick([
    'TELEMETRY',
    'STATUS DATA',
    '計測値',
    'EVA STATUS',
    'PLUG MONITOR',
    'VITAL SIGNS',
    'MAGI READOUT',
  ]);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const cols = two ? 2 : 1,
        cw = w / cols,
        per = Math.ceil(rows.length / cols);
      rows.forEach((o, i) => {
        const c = Math.floor(i / per),
          j = i % per,
          rx = x + c * cw + 3,
          ry = y + j * rh + 1,
          v = o.v.step(dt);
        if (o.warn && blink(t, 1.5)) FR(rx - 2, ry, cw - 6, rh - 2, A('r', 0.3));
        T(o.r[0], rx, ry + rh / 2, FX(o.r[0], fs, 700), A(o.warn ? 'r' : 'a', 0.95), 'left', 'middle');
        const uf = FC(fs * 0.8, 500),
          uw = MW(o.r[1], uf);
        T(o.r[1], rx + cw - 10, ry + rh / 2, uf, A('a', 0.6), 'right', 'middle');
        T(v.toFixed(o.r[4]), rx + cw - 14 - uw, ry + rh / 2, FT(fs), A(o.warn ? 'r' : 'w', 0.95), 'right', 'middle');
        X.strokeStyle = A('a', 0.14);
        X.lineWidth = 1;
        L(rx, ry + rh - 0.5, rx + cw - 10, ry + rh - 0.5);
      });
    },
  };
});
