import { X } from '../../core/canvas.js';
import { pick, ri, rr } from '../../core/util.js';
import { A, E } from '../../core/era.js';
import { FB, FM, MW, T } from '../../core/type.js';
import { FR, L, SR } from '../../core/draw.js';
import { ROUTES } from '../../core/vocab.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('route', { strip: true, w: 2 }, p => {
  const tx = pick(ROUTES),
    n = Math.max(6, Math.floor(p.cw / 46)),
    sw = Array.from({ length: n }, () => ({ s: 0, a: 1, tg: 1, f: 0 })),
    Q = { t: 0, nx: 0.4, set: 0 };
  return {
    title: '',
    draw(x, y, w, h, t, dt) {
      const f1 = FB(h * 0.42, 800),
        f2 = FM(h * 0.36, 700),
        lw = Math.min(w * 0.4, MW(tx[0], f1) + MW(tx[1], f2) + 40),
        cy = y + h * 0.46,
        x0 = x + lw + 12,
        segW = (w - lw - 20) / n;
      // route setting: contacts close one after another; later random ones drop out and pull back in
      Q.t += dt;
      if (Q.t > Q.nx) {
        Q.t = 0;
        let i;
        if (Q.set < n) {
          i = Q.set++;
          sw[i].tg = 0;
          Q.nx = rr(0.12, 0.3);
        } else {
          i = ri(0, n - 1);
          sw[i].tg = sw[i].tg ? 0 : 1;
          Q.nx = rr(0.35, 1.1);
        }
        sw[i].f = 0.18;
        chatS('relay');
      }
      FR(x, y + 2, lw, h - 4, E.pan);
      SR(x + 1, y + 3, lw - 2, h - 6, A('a'), 2);
      T(tx[0], x + 10, cy + 1, f1, A('w'), 'left', 'middle');
      T(tx[1], x + lw - 10, cy + 1, f2, A('a'), 'right', 'middle');
      let live = true;
      for (let i = 0; i < n; i++) {
        const s = sw[i];
        s.a += (s.tg - s.a) * Math.min(1, dt * 14);
        s.f = Math.max(0, s.f - dt);
        const nx0 = x0 + i * segW,
          nx1 = nx0 + segW,
          closed = s.a < 0.08;
        live = live && closed;
        const col = closed ? (live ? A('g') : A('a')) : A('r', 0.75);
        FR(nx0 - 3, cy - 3, 6, 6, A('a'));
        X.strokeStyle = col;
        X.lineWidth = Math.max(2, h * 0.08);
        const ang = -s.a * 0.62,
          len = segW * 0.82;
        L(nx0, cy, nx0 + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        L(nx1 - segW * 0.1, cy, nx1, cy);
        // solenoid under the contact: coil box and plunger that drops when energised
        const cw = segW * 0.34,
          cx = nx0 + segW * 0.42,
          ch = h * 0.26,
          py = y + h - ch - 3 + (1 - s.a) * ch * 0.35;
        SR(cx - cw / 2, y + h - ch - 3, cw, ch, A('a', 0.6), 1);
        FR(cx - cw * 0.18, py - ch * 0.4, cw * 0.36, ch * 0.5, s.f > 0 ? A('w') : A('a', 0.85));
        if (s.f > 0) FR(nx0 - 5, cy - 5, 10, 10, A('w', s.f * 4));
      }
      FR(x + w - 6, cy - 3, 6, 6, A(live ? 'g' : 'r'));
    },
  };
});
