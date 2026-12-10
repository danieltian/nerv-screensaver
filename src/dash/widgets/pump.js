import { X } from '../../core/canvas.js';
import { clamp, cycle, pad, pick, ri } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FB, MW, T } from '../../core/type.js';
import { L } from '../../core/draw.js';
import { def } from '../widget.js';

/* v4-S23a: CIRCULATION PUMP:REACTOR COOLANT. Every bar is a stack of mint slabs, one per 10 units, all low:
   one slab below zero and 0–3 above, on a +150…−30 scale, so the top three quarters stay empty. The bars cycle
   through four fixed states, one per anime frame (a 1/6 s loop), the same loop for as long as it is on screen. */
def('pump', { minW: 200, minH: 120, pref: 'wide', w: 1.3, era: { tv: 1.6, eoe: 1.2, rb: 0.8 } }, p => {
  const n = clamp(Math.floor(p.cw / 64), 4, 7),
    base = Array.from({ length: n }, () => ri(0, 2)),
    states = Array.from({ length: 4 }, () => base.map(b => clamp(b + ri(-1, 1), 0, 3))),
    title = pick(['冷却ポンプ', 'COOLANT FLOW', 'PUMP STATUS', 'REACTOR COOLANT']);
  return {
    title,
    draw(x, y, w, h, t) {
      const cel = CEL(),
        org = cel ? '#e8703e' : A('a'),
        mint = cel ? '#80ffce' : A('g'),
        lw = Math.max(1, Math.min(w, h) * 0.006),
        head = h > 150 ? h * 0.15 : 0, // the title row, when there is room for it
        rx = x + Math.max(w * 0.11, 34), // the ruler column's right rule
        top = y + head + h * 0.03,
        zy = y + h * 0.855,
        u = (zy - top) / 150, // px per unit
        fs = clamp(u * 7, 5, 13),
        st = states[cycle(t, 24, 4)];
      X.strokeStyle = org;
      X.lineWidth = lw;
      L(rx, y, rx, y + h);
      if (head) {
        L(x, y + head, x + w, y + head);
        const f = FB(Math.min(head * 0.5, w * 0.064), 900),
          s = 'CIRCULATION PUMP:REACTOR COOLANT';
        X.save();
        X.beginPath();
        X.rect(rx, y, x + w - rx, head);
        X.clip();
        T(s, rx + w * 0.035, y + head * 0.56, f, org, 'left', 'middle', 0.78);
        X.restore();
      }
      // ruler: +150 … −30, a label every 10 and a tick every 5
      X.beginPath();
      for (let v = 150; v >= -30; v -= 5) {
        const ty = zy - v * u;
        if (ty > y + h) break;
        const maj = v % 10 === 0;
        X.moveTo(rx - (maj ? 7 : 4) * lw, ty);
        X.lineTo(rx, ty);
        X.moveTo(x, ty);
        X.lineTo(x + 3 * lw, ty);
        if (maj) T((v > 0 ? '+' : '') + v, rx - 8 * lw, ty, FB(fs, 800), org, 'right', 'middle', 0.85);
      }
      X.stroke();
      L(rx, zy, x + w, zy);
      // the bars: the last one runs off the right edge, as in the reference
      const bp = (x + w - rx) / (n - 0.3),
        bw = bp * 0.92,
        sh = u * 10,
        r = Math.min(sh * 0.2, bw * 0.1),
        lf = FB(Math.min(fs * 1.05, bw * 0.15), 800);
      X.fillStyle = mint;
      X.beginPath();
      for (let i = 0; i < n; i++) {
        const bx = rx + bp * 0.08 + i * bp;
        for (let s = -1; s < st[i]; s++) {
          const sy = zy - (s + 1) * sh + sh * 0.09;
          if (X.roundRect) X.roundRect(bx, sy, bw, sh * 0.82, r);
          else X.rect(bx, sy, bw, sh * 0.82);
        }
      }
      X.fill();
      X.lineWidth = lw;
      for (let i = 0; i < n; i++) {
        const bx = rx + bp * 0.08 + i * bp,
          ly = zy + sh * 1.15,
          lh = Math.min(sh * 1.15, y + h - ly - 1),
          s = 'PUMP:' + pad(i + 1);
        if (lh < 4) break;
        X.beginPath();
        if (X.roundRect) X.roundRect(bx, ly, bw, lh, lh * 0.25);
        else X.rect(bx, ly, bw, lh);
        X.stroke();
        X.save();
        X.beginPath();
        X.rect(bx, ly, bw, lh);
        X.clip();
        T(s, bx + bw / 2, ly + lh / 2 + 1, lf, org, 'center', 'middle', Math.min(1, (bw * 0.9) / MW(s, lf)));
        X.restore();
      }
    },
  };
});
