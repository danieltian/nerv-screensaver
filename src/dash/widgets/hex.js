import { X } from '../../core/canvas.js';
import { chance, clamp, pick, rr, wpick } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { CJK, FB, FF, FM, MW, T, fit } from '../../core/type.js';
import { FR, SR, blink, hexP } from '../../core/draw.js';
import { def } from '../widget.js';

def('hex', { minW: 110, minH: 90, pref: 'any', w: 3, era: { tv: 2.6, eoe: 2.4, rb: 2 } }, p => {
  const r = clamp(Math.min(p.cw, p.ch) / rr(3.5, 6.5), 11, 44),
    dx = r * 1.5,
    dy = r * Math.sqrt(3),
    cells = [];
  const cols = Math.ceil(p.cw / dx) + 1,
    rows = Math.ceil(p.ch / dy) + 1;
  const labs = [
    '01',
    '02',
    '03',
    'EVA',
    'MAGI',
    'LCL',
    'B-3',
    '承認',
    'A-7',
    'S²',
    'N²',
    '07',
    'CAGE',
    'R32',
    '00',
    'AT',
  ];
  const sw = s => [5, 3, 1.2, 0.5][s];
  const mint = CEL() && chance(0.45);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      cells.push({ i, j, s: wpick([0, 1, 2, 3], sw), l: chance(0.35) ? pick(labs) : '', ph: rr(0, 1) });
  const big = chance(0.25)
    ? pick([
        ['EMERGENCY', 'r'],
        ['WARNING', 'a'],
        ['REFUSED', 'r'],
        ['BLOOD TYPE: BLUE', 'a'],
        ['承認', 'g'],
        ['SEALED', 'r'],
      ])
    : null;
  let rip = { x: rr(0, 1), y: rr(0, 1), t: -9 };
  const title = pick(['SECTOR STATUS', 'HEX GRID', 'BLOCK MAP', '区画状況', 'MAGI CELL ARRAY', 'AT FIELD LATTICE']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      if (chance(dt * 0.3)) rip = { x: rr(0, 1), y: rr(0, 1), t };
      if (chance(dt * 3)) {
        const c = pick(cells);
        c.s = wpick([0, 1, 2, 3], sw);
      }
      const rx = x + rip.x * w,
        ry = y + rip.y * h,
        rad = (t - rip.t) * Math.max(w, h) * 0.6;
      X.lineWidth = CEL() ? 2.5 : 1;
      for (const c of cells) {
        const cx = x + c.i * dx,
          cy = y + c.j * dy + (c.i % 2 ? dy / 2 : 0);
        const d = Math.abs(Math.hypot(cx - rx, cy - ry) - rad),
          hit = d < r * 1.2 && t - rip.t < 3;
        hexP(cx, cy, r * 0.9);
        const k = c.s === 3 ? 'r' : mint && c.s === 1 ? 'g' : 'a';
        let f = 0;
        if (c.s === 1) f = CEL() ? 0.85 : 0.25;
        else if (c.s === 2) f = blink(t + c.ph, 1.5) ? 0.9 : 0.12;
        else if (c.s === 3) f = blink(t + c.ph, 2.4) ? 0.95 : 0.2;
        if (hit) f = Math.max(f, 0.8 * (1 - d / (r * 1.2)));
        if (f > 0) {
          X.fillStyle = A(k, f);
          X.fill();
        }
        X.strokeStyle = CEL() && f > 0.5 ? '#000' : A(k, c.s ? 0.85 : 0.35);
        X.stroke();
        if (c.l && r > 13 && c.s)
          T(
            c.l,
            cx,
            cy + 1,
            CJK.test(c.l) ? FM(r * 0.5) : FB(r * 0.46, 800),
            f > 0.45 ? '#000' : A(k, 0.95),
            'center',
            'middle'
          );
      }
      if (big && blink(t, 0.8, 0.75)) {
        const ff = FF(big[0]),
          fs = fit(big[0], ff, w * 0.8, h * 0.3),
          bw = MW(big[0], ff(fs)) + 24;
        FR(x + w / 2 - bw / 2, y + h / 2 - fs * 0.68, bw, fs * 1.36, '#000');
        SR(x + w / 2 - bw / 2, y + h / 2 - fs * 0.68, bw, fs * 1.36, A(big[1]), 3);
        T(big[0], x + w / 2, y + h / 2 + 1, ff(fs), A(big[1]), 'center', 'middle');
      }
    },
  };
});
