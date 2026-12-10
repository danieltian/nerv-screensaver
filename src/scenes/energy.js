import { H, W, X } from '../core/canvas.js';
import { clamp, flip, hash, mkOnce, quant, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FR, L, lbox } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const LEAN = 0.577; // the ladders, skyline steps and dotted guides all lean at 60°

// v4-S49–S50: ENERGY OBSERVATIONAL DATA. Two stills alternate on every anime frame (12 Hz): A with all three
// status boxes, B with only RADIOACTIVITY (shifted) and the skyline a little taller under a red-brown haze. Beneath
// the flicker the leaning lime-to-teal skyline and the orange ladders rise from ≈20 % to ≈85 % of the frame at
// ≈29 %/s; later the blood type comes back BLUE.
EV('energy', { tv: 2, eoe: 1.4, rb: 1.3 }, 'tension', () => {
  const once = mkOnce(),
    sd = rr(0, 99),
    n = 9, // skyline steps per half of the screen; the profile repeats twice across the width
    hs = Array.from({ length: n }, (_, i) => 0.72 + 0.28 * hash(i * 3.7 + sd)),
    t0 = rr(0.6, 1),
    pb = rr(7.5, 9);
  return {
    dur: 12,
    draw(lt) {
      FR(0, 0, W, H, '#050305');
      const fs = Math.min(H * 0.026, W * 0.016),
        gy = H * 0.15,
        gb = H * 0.865,
        a = flip(lt, 24),
        // the rise is drawn on the cel grid: 0.2 → 0.85 of the frame at 0.29/s
        lv = clamp(0.2 + 0.29 * Math.max(0, quant(lt, 24) - t0), 0.2, 0.85) + (a ? 0 : 0.03),
        top = H * (1 - lv);
      once('c' + Math.floor(lt / 1.6), lt < pb, () => chatS('chatter'));
      once('r', lt >= t0, () => sfx('charge', 2.4));
      if (lt > pb)
        once('pb', true, () => {
          cue('db', 1);
          sfx('alarm3');
        });
      X.save();
      X.beginPath();
      X.rect(0, gy, W, gb - gy);
      X.clip();
      // dotted diagonal guides
      X.setLineDash([Math.max(1, H * 0.003), H * 0.016]);
      X.strokeStyle = 'rgba(255,150,40,.55)';
      X.lineWidth = Math.max(1, H * 0.003);
      for (let x = -W * 0.5; x < W; x += W * 0.062) L(x, gb, x + (gb - gy) * LEAN, gy);
      X.setLineDash([]);
      // the skyline, sheared so its steps lean like the ladders
      const sw = W / 2 / n,
        g = X.createLinearGradient(0, gy, 0, gb);
      g.addColorStop(0, '#62cc2a');
      g.addColorStop(0.45, '#48b434');
      g.addColorStop(1, '#1e8c84');
      X.save();
      X.transform(1, 0, -LEAN, 1, LEAN * gb, 0);
      X.fillStyle = g;
      X.beginPath();
      X.moveTo(-W, gb);
      for (let i = -2 * n; i < 3 * n; i++) {
        const k = ((i % n) + n) % n,
          y = gb - (gb - top) * hs[k] * (a ? 1 : 1 + 0.02 * hash(i + sd));
        X.lineTo(i * sw, y);
        X.lineTo((i + 1) * sw, y);
      }
      X.lineTo(W * 2, gb);
      X.closePath();
      X.fill();
      if (!a) {
        // still B: a red-brown haze rides on the top of the skyline
        const hz = X.createLinearGradient(0, top - H * 0.04, 0, top + H * 0.12);
        hz.addColorStop(0, 'rgba(140,34,18,1)');
        hz.addColorStop(0.5, 'rgba(140,50,18,.75)');
        hz.addColorStop(1, 'rgba(150,60,20,0)');
        X.fillStyle = hz;
        X.fill();
      }
      // two wide orange ladders, one per repeat, reaching just above the skyline
      for (const lx of [-W * 0.04, W * 0.44]) {
        const lw = W * 0.094,
          ly = top - H * 0.035;
        for (let y = gb; y > ly; y -= H * 0.042)
          FR(lx, Math.max(ly, y - H * 0.031), lw, Math.min(H * 0.031, y - ly), '#f0a020');
      }
      X.restore();
      X.restore();
      // slash ticks under the top
      X.strokeStyle = A('a', 0.9);
      X.lineWidth = Math.max(1, H * 0.003);
      for (let i = 0, x = W * 0.005; x < W; i++, x += W * 0.016) {
        const h = i % 6 ? H * 0.012 : H * 0.022;
        L(x, H * 0.142, x + h * LEAN, H * 0.142 - h);
      }
      lbox('ENERGY OBSERVATIONAL DATA', W * 0.01, H * 0.03, fs * 1.35, 'a');
      // status boxes: still A shows all three, still B only RADIOACTIVITY, shifted
      const bx = W * 0.99,
        by = H * 0.03;
      if (lt > pb) lbox('BLOOD TYPE : BLUE', bx, by, fs * 1.05, 'r', true, 'right');
      else if (a) lbox('BLOOD TYPE : ANALYZING', bx, by, fs * 1.05, 'a', false, 'right');
      if (a) {
        lbox('RADIOACTIVITY : NEGATIVE', bx, by + fs * 2.1, fs * 0.8, 'a', false, 'right');
        lbox('RADIANT HEAT : NEGATIVE', bx, by + fs * 3.6, fs * 0.8, 'a', false, 'right');
      } else lbox('RADIOACTIVITY : NEGATIVE', bx - fs * 0.25, by + fs * 1.85, fs * 0.8, 'a', false, 'right');
      // green tick ruler and the boxes along the bottom
      FR(0, gb, W, H - gb, '#000');
      X.strokeStyle = A('g', 0.85);
      X.lineWidth = Math.max(1, H * 0.0025);
      L(0, H * 0.885, W, H * 0.885);
      for (let i = 0, x = 0; x < W; i++, x += W / 120) L(x, H * 0.885, x, H * (i % 10 ? 0.877 : 0.869));
      const bf = Math.min(fs * 0.95, W / 90),
        b1 = lbox('HIGH LEVEL ENERGY FIELD APPROACHING', W * 0.01, H * 0.915, bf, 'a');
      lbox('GENERATING POINT : TERMINAL DOGMA : POINT 00', W * 0.01 + b1 + bf, H * 0.915, bf, 'a');
      lbox('OBSERVED BY MAGI', W * 0.99, H * 0.915, bf, 'a', false, 'right');
    },
  };
});
