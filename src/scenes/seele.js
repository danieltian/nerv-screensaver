import { H, W, X } from '../core/canvas.js';
import { TAU, clamp, n1, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, TS, fit } from '../core/type.js';
import { FR, blink } from '../core/draw.js';
import { SEELE_LINES } from '../core/vocab.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

EV('seele', { tv: 1, eoe: 3, rb: 2 }, 'organ', () => {
  const n = ri(8, 12),
    yaw0 = rr(0, TAU),
    spd = rr(0.025, 0.05) * pick([1, -1]),
    lines = shuffle(SEELE_LINES).slice(0, 4);
  let sp = ri(0, n - 1),
    li = 0,
    nx = 3.2;
  return {
    dur: 13,
    draw(lt, dt) {
      FR(0, 0, W, H, '#000');
      const g = X.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, H);
      g.addColorStop(0, A('r', 0.22));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      X.fillStyle = g;
      X.fillRect(0, 0, W, H);
      nx -= dt;
      if (nx <= 0) {
        nx = 3.2;
        let q = ri(0, n - 1);
        if (q === sp) q = (q + 1) % n;
        sp = q;
        li = (li + 1) % lines.length;
        sfx('radio');
      }
      const f = Math.min(H * 0.66, W * 0.56),
        hz = H * 0.36,
        eye = 0.55,
        ms = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + yaw0 + lt * spd,
          zc = 2.5 + Math.cos(a),
          s = f / zc;
        ms.push({ k, a, zc, s, cx: W / 2 + Math.sin(a) * s });
      }
      ms.sort((p, q) => q.zc - p.zc);
      for (const m of ms) {
        const { k, s, cx } = m,
          c = 0.45 + 0.55 * Math.abs(Math.cos(m.a)),
          base = hz + eye * s,
          hg = s,
          top = base - hg,
          sw = hg * 0.3 * c,
          on = k === sp,
          fog = clamp(1.5 - (m.zc - 1.2) * 0.55, 0.35, 1),
          al = (on ? 1 : 0.5) * fog;
        const gr = X.createLinearGradient(cx - sw / 2, 0, cx + sw / 2, 0);
        gr.addColorStop(0, '#121212');
        gr.addColorStop(0.5, '#070707');
        gr.addColorStop(1, '#010101');
        X.fillStyle = gr;
        X.fillRect(cx - sw / 2, top, sw, hg);
        X.strokeStyle = A('r', on ? 0.6 : 0.18 * fog);
        X.lineWidth = 1;
        X.strokeRect(cx - sw / 2, top, sw, hg);
        T('SEELE', cx, top + hg * 0.1, FB(hg * 0.06, 900), A('r', al), 'center', 'middle', c);
        TS(pad(k + 1), cx, top + hg * 0.33, FM(hg * 0.24), A('r', al), hg * 0.004, 'center', 'middle', c);
        T(
          'SOUND ONLY',
          cx,
          top + hg * 0.9,
          FB(hg * 0.05, 800),
          A('r', on && blink(lt, 2.5) ? 1 : al * 0.8),
          'center',
          'middle',
          c
        );
        if (on) {
          const nb = 9,
            bw = (sw * 0.6) / nb;
          for (let b = 0; b < nb; b++) {
            const v = 0.15 + 0.85 * Math.abs(n1(b * 0.7 + lt * 9));
            FR(cx - sw * 0.3 + b * bw, top + hg * 0.78 - v * hg * 0.2, bw - 2, v * hg * 0.2, A('r', 0.85));
          }
        }
      }
      const ln = lines[li],
        fs = Math.min(
          fit(ln[0], z => FM(z, 700), W * 0.9, 40),
          H * 0.05
        );
      T(ln[0], W / 2, H * 0.86, FM(fs, 700), A('w', 0.95), 'center', 'middle');
      T(ln[1], W / 2, H * 0.86 + fs * 1.25, FC(fs * 0.62, 600), A('w', 0.7), 'center', 'middle');
      T(
        'SEELE // 人類補完委員会 // SOUND ONLY',
        W * 0.03,
        H * 0.05,
        FM(Math.min(16, W * 0.03), 700),
        A('r', 0.75),
        'left',
        'middle'
      );
    },
  };
});
