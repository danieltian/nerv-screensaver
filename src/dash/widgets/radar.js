import { X } from '../../core/canvas.js';
import { TAU, chance, clamp, pad, pick, ri, rr } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FB, FT, T } from '../../core/type.js';
import { FR, L } from '../../core/draw.js';
import { def } from '../widget.js';

def('radar', { minW: 120, minH: 110, pref: 'sq', w: 2, era: { tv: 0.7, eoe: 0.6, rb: 1.5 } }, p => {
  const sp = rr(0.8, 1.6),
    bl = Array.from({ length: ri(3, 9) }, () => ({
      a: rr(0, TAU),
      d: rr(0.15, 0.92),
      k: chance(0.2) ? 1 : 0,
      dr: rr(-0.02, 0.02),
    }));
  const title = pick(['RADAR', 'PATTERN ANALYSIS', '索敵', 'SONAR', 'DETECTION GRID', '目標探知']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const cx = x + w / 2,
        cy = y + h / 2,
        R0 = Math.min(w, h) / 2 - 6,
        sw = (t * sp) % TAU;
      X.lineWidth = CEL() ? 2 : 1;
      for (let i = 1; i <= 4; i++) {
        X.strokeStyle = A('g', i === 4 ? 0.7 : 0.25);
        X.beginPath();
        X.arc(cx, cy, (R0 * i) / 4, 0, TAU);
        X.stroke();
      }
      X.strokeStyle = A('g', 0.25);
      L(cx - R0, cy, cx + R0, cy);
      L(cx, cy - R0, cx, cy + R0);
      if (R0 > 70)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU - Math.PI / 2;
          T(
            pad(i * 30, 3),
            cx + Math.cos(a) * (R0 - 11),
            cy + Math.sin(a) * (R0 - 11),
            FT(10),
            A('g', 0.6),
            'center',
            'middle'
          );
        }
      if (X.createConicGradient) {
        const g = X.createConicGradient(sw - 1.2, cx, cy);
        g.addColorStop(0, A('g', 0));
        g.addColorStop(1.2 / TAU, A('g', 0.38));
        g.addColorStop(1.2 / TAU + 0.002, A('g', 0));
        g.addColorStop(1, A('g', 0));
        X.fillStyle = g;
        X.beginPath();
        X.arc(cx, cy, R0, 0, TAU);
        X.fill();
      }
      X.strokeStyle = A('g', 0.95);
      X.lineWidth = 2;
      L(cx, cy, cx + Math.cos(sw) * R0, cy + Math.sin(sw) * R0);
      bl.forEach(b => {
        b.d = clamp(b.d + b.dr * dt, 0.05, 0.95);
        const age = (((sw - b.a) % TAU) + TAU) % TAU,
          br = Math.max(0, 1 - (age / TAU) * 1.5);
        if (br <= 0) return;
        const px = cx + Math.cos(b.a) * b.d * R0,
          py = cy + Math.sin(b.a) * b.d * R0;
        if (b.k) {
          X.fillStyle = A('r', br);
          X.beginPath();
          X.moveTo(px, py - 7);
          X.lineTo(px + 6, py + 5);
          X.lineTo(px - 6, py + 5);
          X.closePath();
          X.fill();
          T('BLUE', px + 8, py, FB(11, 800), A('r', br), 'left', 'middle');
        } else FR(px - 3, py - 3, 6, 6, A('g', br));
      });
    },
  };
});
