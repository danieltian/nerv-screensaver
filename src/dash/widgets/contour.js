import { X } from '../../core/canvas.js';
import { TAU, chance, fbm, pad, pick, ri, rr } from '../../core/util.js';
import { A, CEL, E } from '../../core/era.js';
import { FB, FT, MW, T } from '../../core/type.js';
import { FR, grid, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('contour', { minW: 150, minH: 110, pref: 'any', w: 2, era: { tv: 1.4, eoe: 1.2, rb: 1.5 } }, p => {
  const cs = 8,
    gx = Math.ceil(p.cw / cs) + 1,
    gy = Math.ceil(p.ch / cs) + 1,
    seed = rr(0, 99),
    k = rr(0.005, 0.011),
    f = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) f.push(fbm(i * cs * k + seed, j * cs * k));
  const MS = {
    1: [[3, 2]],
    2: [[2, 1]],
    3: [[3, 1]],
    4: [[0, 1]],
    5: [
      [0, 1],
      [3, 2],
    ],
    6: [[0, 2]],
    7: [[3, 0]],
    8: [[3, 0]],
    9: [[0, 2]],
    10: [
      [3, 0],
      [2, 1],
    ],
    11: [[0, 1]],
    12: [[3, 1]],
    13: [[2, 1]],
    14: [[3, 2]],
  };
  const lv = ri(6, 10),
    paths = [],
    red = CEL() && chance(0.4);
  for (let l = 0; l < lv; l++) {
    const th = -0.5 + l / (lv - 1),
      P2 = new Path2D();
    for (let j = 0; j < gy - 1; j++)
      for (let i = 0; i < gx - 1; i++) {
        const v0 = f[j * gx + i],
          v1 = f[j * gx + i + 1],
          v2 = f[(j + 1) * gx + i + 1],
          v3 = f[(j + 1) * gx + i];
        const idx = (v0 > th ? 8 : 0) | (v1 > th ? 4 : 0) | (v2 > th ? 2 : 0) | (v3 > th ? 1 : 0);
        if (!idx || idx === 15) continue;
        const ep = e => {
          let a, b, va, vb;
          if (e === 0) {
            a = [i, j];
            b = [i + 1, j];
            va = v0;
            vb = v1;
          } else if (e === 1) {
            a = [i + 1, j];
            b = [i + 1, j + 1];
            va = v1;
            vb = v2;
          } else if (e === 2) {
            a = [i, j + 1];
            b = [i + 1, j + 1];
            va = v3;
            vb = v2;
          } else {
            a = [i, j];
            b = [i, j + 1];
            va = v0;
            vb = v3;
          }
          const q = (th - va) / (vb - va || 1e-6);
          return [(a[0] + (b[0] - a[0]) * q) * cs, (a[1] + (b[1] - a[1]) * q) * cs];
        };
        for (const sg of MS[idx]) {
          const a = ep(sg[0]),
            b = ep(sg[1]);
          P2.moveTo(a[0], a[1]);
          P2.lineTo(b[0], b[1]);
        }
      }
    paths.push(P2);
  }
  const lat = `N35°${pad(ri(10, 20))}′  E139°${pad(ri(0, 59))}′`,
    mk = { x: rr(0.2, 0.8), y: rr(0.2, 0.8) },
    lab = pick(['GEOFRONT', 'SECTOR 7-G', 'HAKONE', 'GORA', 'LAKE ASHI', 'EVA-01', 'TARGET', 'N² MINE']);
  const title = pick(['TOPOGRAPHIC MAP', '地形図', 'SECTOR MAP', 'AREA SURVEY', '箱根地区']);
  return {
    title,
    draw(x, y, w, h, t) {
      X.save();
      X.translate(x, y);
      X.lineWidth = CEL() ? 1.6 : 1;
      paths.forEach((P2, i) => {
        X.strokeStyle = red
          ? A('r', 0.35 + (0.6 * i) / paths.length)
          : A(i === paths.length - 1 ? 'b' : 'g', 0.25 + (0.65 * i) / paths.length);
        X.stroke(P2);
      });
      X.restore();
      grid(x, y, w, h, Math.round(w / 50), Math.round(h / 50), A(red ? 'r' : 'g', 0.1));
      const sy = y + ((t * 0.15) % 1) * h;
      FR(x, sy, w, 1.5, A(red ? 'w' : 'g', 0.7));
      const mx = x + mk.x * w,
        my = y + mk.y * h;
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.7 + i / 3) % 1;
        X.strokeStyle = A(red ? 'w' : 'r', 1 - q);
        X.lineWidth = 2;
        X.beginPath();
        X.arc(mx, my, 4 + q * 24, 0, TAU);
        X.stroke();
      }
      FR(mx - 3, my - 3, 6, 6, A(red ? 'w' : 'r'));
      if (red) lbox(lab, mx + 10, my - 24, 12, 'g', false);
      else T(lab, mx + 9, my - 9, FB(12, 800), A('r'), 'left', 'bottom');
      FR(x, y, MW(lat, FT(11)) + 10, 17, E.pan);
      T(lat, x + 4, y + 3, FT(11), A(red ? 'r' : 'g', 0.8), 'left', 'top');
    },
  };
});
