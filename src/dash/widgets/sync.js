import { X } from '../../core/canvas.js';
import { chance, clamp, pick, ri, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FB, FC, FT, T } from '../../core/type.js';
import { L, lbox } from '../../core/draw.js';
import { CHILDREN } from '../../core/vocab.js';
import { def } from '../widget.js';

def('sync', { minW: 190, minH: 110, pref: 'wide', w: 3, era: { tv: 2.2, eoe: 1.8, rb: 2.5 } }, p => {
  const n = ri(1, 3),
    N = 90,
    ls = [],
    cols = ['a', 'g', 'c'];
  for (let i = 0; i < n; i++) {
    const base = rr(25, 75),
      b = [];
    let v = base;
    for (let k = 0; k < N; k++) {
      v = clamp(v + rr(-2.5, 2.5) + (base - v) * 0.05, 2, 98);
      b.push(v);
    }
    ls.push({ b, base, c: cols[i], nm: pick(CHILDREN) });
  }
  const bl = rr(12, 25);
  let acc = 0;
  const st = 0.12;
  const title = pick(['SYNCHRONIZATION RATE', 'SYNC RATIO', 'シンクロ率', '同調率', 'SYNCHROGRAPH']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      acc += dt;
      while (acc > st) {
        acc -= st;
        ls.forEach(l => {
          const v = l.b[N - 1];
          if (chance(0.01)) l.base = rr(20, 80);
          l.b.shift();
          l.b.push(clamp(v + rr(-2.5, 2.5) + (l.base - v) * 0.06, 1, 99));
        });
      }
      const top = Math.max(n * 13 + 8, Math.min(h * 0.3, 46)),
        ml = 26,
        cx = x + ml,
        cw = w - ml - 4,
        cy = y + top,
        ch = h - top - 4;
      for (let v = 0; v <= 100; v += 25) {
        const py = Math.round(cy + ch - (ch * v) / 100) + 0.5;
        X.strokeStyle = A('a', v % 50 ? 0.14 : 0.3);
        X.lineWidth = 1;
        L(cx, py, cx + cw, py);
        T(String(v), cx - 4, py, FT(10.5), A('a', 0.7), 'right', 'middle');
      }
      const by = cy + ch - (ch * bl) / 100;
      X.setLineDash([6, 4]);
      X.strokeStyle = A('r', 0.9);
      X.lineWidth = 2;
      L(cx, by, cx + cw, by);
      X.setLineDash([]);
      if (CEL()) lbox('BORDER LINE', cx + cw - 2, by - 17, 11, 'r', true, 'right');
      else T('BORDERLINE', cx + cw - 2, by - 2, FC(10, 600), A('r', 0.95), 'right', 'bottom');
      const fr = acc / st;
      X.save();
      X.beginPath();
      X.rect(cx, cy - 2, cw, ch + 4);
      X.clip();
      ls.forEach((l, i) => {
        X.beginPath();
        for (let k = 0; k < N; k++) {
          const px = cx + (cw * (k - fr)) / (N - 1),
            py = cy + ch - (ch * l.b[k]) / 100;
          k ? X.lineTo(px, py) : X.moveTo(px, py);
        }
        X.strokeStyle = A(l.c);
        X.lineWidth = CEL() ? 2.6 : 1.6;
        X.stroke();
        if (i === 0) {
          X.lineTo(cx + cw, cy + ch);
          X.lineTo(cx - (cw * fr) / (N - 1), cy + ch);
          X.closePath();
          X.fillStyle = A(l.c, 0.12);
          X.fill();
        }
      });
      X.restore();
      const v0 = ls[0].b[N - 1],
        fs = Math.min(top * 0.95, w * 0.13);
      T(v0.toFixed(2) + '%', x + w - 4, y + top - 2, FB(fs, 800), A(ls[0].c), 'right', 'bottom');
      ls.forEach((l, i) =>
        T(`■ ${l.nm}  ${l.b[N - 1].toFixed(1)}`, x + 4, y + 2 + i * 13, FC(12, 700), A(l.c, 0.95), 'left', 'top')
      );
    },
  };
});
