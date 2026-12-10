import { H, W, X } from '../core/canvas.js';
import { mkOnce, quant } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v4-S38a then v4-S31c: a black lead-in, the VANISHED list growing up from the bottom edge, then the LOST card.
   The list strobes with pure black every anime frame and rises rigidly at 21 % H per second (a new row every 0.8 s);
   the card pulses on an 18-af cycle: snap on, hold, a stepped fade over 4 af, 2 af blank. */
const T0 = 0.75,
  T1 = 6.5,
  PITCH = 0.17,
  RISE = 0.21;
const CARD = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.6, 0.4, 0.2, 0, 0];

EV('lost', { tv: 2, eoe: 2, rb: 1 }, 'battle', () => {
  const once = mkOnce();
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (lt < T0) return;
      if (lt < T1) {
        const s = lt - T0,
          rows = Math.floor((s * RISE) / PITCH) + 1;
        once('r' + rows, true, () => chatS('blip', 380 + rows * 20));
        // text frames and black frames alternate on ones for the whole list
        if (Math.floor(s * 24) % 2) return;
        // the block steps once per anime frame (1.5 % H), like the reference's per-flash rise
        const top = H - quant(s, 24) * RISE * H,
          ch = H * 0.1,
          f = FC(ch / 0.72, 700),
          // narrower words than the v1 close-up (word's VANISHED variant): about 4.6 cap heights long
          sx = Math.min(1, Math.min(W * 0.4, ch * 4.6) / (MW('VANISHED', f) || 1)),
          g = W * 0.018,
          col = CEL() ? '#c40a16' : A('r');
        for (let i = 0; i < rows; i++) {
          const y = top + i * PITCH * H;
          if (y > H) break;
          if (y + ch < 0) continue;
          T('VANISHED', W / 2 - g, y, f, col, 'right', 'top', sx);
          T('VANISHED', W / 2 + g, y, f, col, 'left', 'top', sx);
        }
        return;
      }
      const s = lt - T1,
        p = Math.floor(s * 24),
        n = Math.floor(p / 18),
        lvl = CARD[p % 18];
      once('L', true, () => {
        sfx('stamp');
        sfx('alarm3');
      });
      if (n > 0 && p % 18 === 0) once('p' + n, true, () => sfx('relay'));
      // crimson card with a dark border vignette (the panel never changes, only the word pulses)
      const red = CEL() ? '#cc0022' : A('r'),
        m = Math.min(W, H) * 0.03;
      FR(m, m, W - m * 2, H - m * 2, red);
      const vg = X.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) / 2);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.6)');
      FR(0, 0, W, H, vg);
      if (lvl > 0) {
        // black condensed bold, about 75 % of the width
        let fs = (H * 0.62) / 0.72;
        const ff = z => FB(z, 900),
          w = MW('LOST', ff(fs)) || 1;
        let sx = (W * 0.75) / w;
        if (sx > 0.95) {
          fs *= sx / 0.95;
          sx = 0.95;
        } else if (sx < 0.45) {
          fs *= sx / 0.45;
          sx = 0.45;
        }
        if (fs > (H * 0.72) / 0.72) {
          sx *= (H * 0.72) / 0.72 / fs;
          fs = (H * 0.72) / 0.72;
        }
        T('LOST', W / 2, H * 0.51, ff(fs), `rgba(0,0,0,${lvl})`, 'center', 'middle', sx);
      }
    },
  };
});
