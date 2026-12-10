import { X } from '../../core/canvas.js';
import { TAU, Walk, chance, pick, ri, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FC, FX, T } from '../../core/type.js';
import { FR, L } from '../../core/draw.js';
import { def } from '../widget.js';

def('rings', { minW: 110, minH: 110, pref: 'sq', w: 2, era: { tv: 0.3, eoe: 0.3, rb: 2 } }, p => {
  const rs = Array.from({ length: ri(3, 6) }, () => ({
    f: rr(0.35, 0.98),
    w: rr(2, 9),
    seg: chance(0.5) ? ri(12, 48) : 0,
    arc: rr(0.2, 0.85),
    sp: rr(-0.8, 0.8),
    c: pick(['a', 'a', 'b', 'g', 'c', 'w']),
    off: rr(0, TAU),
  }));
  const lab = pick([
      'AT FIELD',
      'ANTI-AT FIELD',
      'S² ENGINE',
      'CORE OUTPUT',
      'PHASE SPACE',
      '位相空間',
      'ATフィールド',
      'コア出力',
    ]),
    val = Walk(20, 99, 0.6);
  const title = pick(['FIELD ANALYSIS', 'CORE MONITOR', 'PHASE SCOPE', '位相解析', 'RESONANCE']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const cx = x + w / 2,
        cy = y + h / 2,
        R0 = Math.min(w, h) / 2 - 4,
        v = val.step(dt);
      X.strokeStyle = A('a', 0.35);
      X.lineWidth = 1;
      X.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU,
          l = i % 6 ? 4 : 9;
        X.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0);
        X.lineTo(cx + Math.cos(a) * (R0 - l), cy + Math.sin(a) * (R0 - l));
      }
      X.stroke();
      X.strokeStyle = A('a', 0.15);
      L(cx - R0, cy, cx + R0, cy);
      L(cx, cy - R0, cx, cy + R0);
      rs.forEach(r => {
        const rad = R0 * r.f * 0.84,
          rot = r.off + t * r.sp;
        X.lineWidth = (r.w * R0) / 120 + 1;
        if (r.seg) {
          const lit = Math.round((r.seg * v) / 100);
          for (let s = 0; s < r.seg; s++) {
            const a0 = rot + (s / r.seg) * TAU;
            X.strokeStyle = A(r.c, s < lit ? 0.85 : 0.12);
            X.beginPath();
            X.arc(cx, cy, rad, a0, a0 + (TAU / r.seg) * 0.7);
            X.stroke();
          }
        } else {
          X.strokeStyle = A(r.c, 0.8);
          X.beginPath();
          X.arc(cx, cy, rad, rot, rot + r.arc * TAU);
          X.stroke();
          X.strokeStyle = A(r.c, 0.14);
          X.beginPath();
          X.arc(cx, cy, rad, rot + r.arc * TAU, rot + TAU);
          X.stroke();
        }
      });
      const fs = R0 * 0.34;
      FR(cx - fs * 1.3, cy - fs * 0.55, fs * 2.6, fs * 1.5, 'rgba(0,0,0,.7)');
      T(v.toFixed(1), cx, cy + fs * 0.05, FC(fs, 700), A('w'), 'center', 'middle');
      T(lab, cx, cy + fs * 0.72, FX(lab, fs * 0.27, 600), A('a'), 'center', 'middle');
    },
  };
});
