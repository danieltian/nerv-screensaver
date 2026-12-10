import { X } from '../../core/canvas.js';
import { TAU, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FT, T } from '../../core/type.js';
import { L, blink, brackets, grid, lbox } from '../../core/draw.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('target', { minW: 140, minH: 100, pref: 'any', w: 2, era: { tv: 1, eoe: 0.8, rb: 1.5 } }, p => {
  const fx = rr(0.2, 0.5),
    fy = rr(0.2, 0.5),
    ph = rr(0, 9);
  let rx = 0.5,
    ry = 0.5,
    was = false;
  const title = pick(['TARGET TRACKING', '照準', 'FIRE CONTROL', 'TARGET LOCK', '射撃管制']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      const tx = 0.5 + 0.32 * Math.sin(t * fx + ph),
        ty = 0.5 + 0.3 * Math.sin(t * fy * 1.3 + ph * 2);
      rx += (tx - rx) * Math.min(1, dt * 1.4);
      ry += (ty - ry) * Math.min(1, dt * 1.4);
      const lock = Math.hypot((tx - rx) * w, (ty - ry) * h) < 7,
        px = x + tx * w,
        py = y + ty * h,
        qx = x + rx * w,
        qy = y + ry * h,
        rs = Math.min(w, h) * 0.16;
      if (lock && !was) chatS('lock');
      was = lock;
      grid(x, y, w, h, 8, 6, A('a', 0.1));
      X.strokeStyle = A('g', 0.55);
      X.lineWidth = 1.5;
      X.beginPath();
      X.moveTo(x, y + h);
      X.quadraticCurveTo(x + w * 0.3, qy - h * 0.25, qx, qy);
      X.moveTo(x + w, y + h);
      X.quadraticCurveTo(x + w * 0.7, qy - h * 0.25, qx, qy);
      X.stroke();
      X.save();
      X.translate(px, py);
      X.rotate(t * 1.5);
      X.strokeStyle = A(lock ? 'r' : 'b');
      X.lineWidth = 2;
      X.strokeRect(-7, -7, 14, 14);
      X.restore();
      X.strokeStyle = A('a', 0.6);
      X.lineWidth = 1;
      L(x, qy, x + w, qy);
      L(qx, y, qx, y + h);
      X.lineWidth = 1.5;
      X.beginPath();
      X.arc(qx, qy, rs * 0.6, 0, TAU);
      X.stroke();
      X.setLineDash([2, 4]);
      X.beginPath();
      X.arc(qx, qy, rs * 1.15, 0, TAU);
      X.stroke();
      X.setLineDash([]);
      brackets(qx - rs * 0.85, qy - rs * 0.85, rs * 1.7, rs * 1.7, rs * 0.3, A(lock ? 'r' : 'a'), 2.5);
      T(`X ${(tx * 1000).toFixed(1)}  Y ${(ty * 1000).toFixed(1)}`, x + 4, y + 4, FT(11.5), A('a', 0.9), 'left', 'top');
      T(`ERR ${((tx - rx) * 100).toFixed(3)}`, x + 4, y + 19, FT(11.5), A('a', 0.9), 'left', 'top');
      if (lock) {
        if (blink(t, 4)) lbox('LOCK ON', x + w - 4, y + 4, 13, 'r', true, 'right');
      } else T('TRACKING', x + w - 4, y + 4, FB(12, 700), A('a', 0.8), 'right', 'top');
    },
  };
});
