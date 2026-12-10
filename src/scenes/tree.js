import { H, W, X } from '../core/canvas.js';
import { TAU, mkOnce } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FM, FT, T, TS } from '../core/type.js';
import { L, blink } from '../core/draw.js';
import { mtof } from '../audio/engine.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

EV('tree', { tv: 0.3, eoe: 3, rb: 1 }, 'choir', () => {
  const SN = [
    ['KETHER', 0, 0],
    ['CHOKMAH', 1, 0.14],
    ['BINAH', -1, 0.14],
    ['CHESED', 1, 0.42],
    ['GEBURAH', -1, 0.42],
    ['TIPHARETH', 0, 0.56],
    ['NETZACH', 1, 0.72],
    ['HOD', -1, 0.72],
    ['YESOD', 0, 0.86],
    ['MALKUTH', 0, 1.04],
  ];
  const PA = [
      [0, 1],
      [0, 2],
      [0, 5],
      [1, 2],
      [1, 3],
      [1, 5],
      [2, 4],
      [2, 5],
      [3, 4],
      [3, 5],
      [3, 6],
      [4, 5],
      [4, 7],
      [5, 6],
      [5, 7],
      [5, 8],
      [6, 7],
      [6, 8],
      [6, 9],
      [7, 8],
      [7, 9],
      [8, 9],
    ],
    ord = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    PEN = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22],
    once = mkOnce();
  return {
    dur: 13,
    draw(lt) {
      const g = X.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, A('r', 0.24));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      X.fillStyle = g;
      X.fillRect(0, 0, W, H);
      for (let i = 0; i < 7; i++) {
        const q = (lt * 0.18 + i / 7) % 1;
        X.strokeStyle = A('r', (1 - q) * 0.45);
        X.lineWidth = 2;
        X.beginPath();
        X.arc(W / 2, H / 2, q * Math.max(W, H) * 0.75, 0, TAU);
        X.stroke();
      }
      const th = H * 0.76,
        tw = Math.min(W * 0.17, th * 0.36),
        cx = W / 2,
        top = H * 0.11,
        nr = Math.min(W, H) * 0.032,
        lit = Math.floor(lt / 0.75),
        on = i => ord.indexOf(i) < lit,
        pos = SN.map(s => [cx + s[1] * tw, top + (s[2] / 1.04) * th]);
      if (lit > 0 && lit <= 10) once('n' + lit, true, () => sfx('bell', mtof(57 + PEN[lit - 1])));
      PA.forEach(([a, b]) => {
        const o = on(a) && on(b);
        X.strokeStyle = o ? A('w', 0.92) : A('r', 0.38);
        X.lineWidth = o ? 3.5 : 2;
        L(pos[a][0], pos[a][1], pos[b][0], pos[b][1]);
      });
      SN.forEach((s, i) => {
        const [x, y] = pos[i],
          o = on(i);
        X.beginPath();
        X.arc(x, y, nr, 0, TAU);
        X.fillStyle = o ? A('r', 0.9) : '#000';
        X.fill();
        X.strokeStyle = A(o ? 'w' : 'r', 0.95);
        X.lineWidth = 2.5;
        X.stroke();
        T(
          s[0],
          s[1] < 0 ? x - nr * 1.4 : x + nr * 1.4,
          y,
          FB(Math.max(11, nr * 0.5), 800),
          A(o ? 'w' : 'r', 0.9),
          s[1] < 0 ? 'right' : 'left',
          'middle'
        );
      });
      const vz = Math.min(H * 0.085, W * 0.06);
      if (W > 560)
        [...'人類補完計画'].forEach((c, i) =>
          TS(c, W * 0.08, H * 0.15 + i * vz * 1.05, FM(vz), A('r', 0.92), vz * 0.02, 'center', 'top')
        );
      const af = Math.min(100, lt * 9.5),
        rx = W * 0.96,
        fs = Math.min(H * 0.035, W * 0.03),
        ty = W < 700 ? H * 0.84 : H * 0.14;
      T('HUMAN INSTRUMENTALITY PROJECT', rx, ty, FB(fs, 900), A('w'), 'right', 'middle');
      T('ANTI-AT FIELD', rx, ty + fs * 1.5, FB(fs * 0.8, 800), A('r'), 'right', 'middle');
      T(af.toFixed(1) + '%', rx, ty + fs * 3.1, FT(fs * 1.6), A(af >= 100 ? 'r' : 'w'), 'right', 'middle');
      if (af >= 100 && blink(lt, 2)) T('臨界突破', rx, ty + fs * 4.9, FM(fs * 1.2), A('r'), 'right', 'middle');
    },
  };
});
