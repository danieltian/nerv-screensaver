import { H, W, X } from '../core/canvas.js';
import { R, flip, mkOnce, rr } from '../core/util.js';
import { FB, FT, T, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v4-S52: BLOOD TYPE : BLUE, identified. Only the BLOOD TYPE line strobes, 1 anime frame on and 1 off (12 Hz);
// the binary rows, PATTERN ANALYSIS : BACKGROUND, the teal stripes and the IDENTIFIED box hold steady. Before the
// match the line reads ANALYZING and strobes the same way (as in v4-S51).
EV('bloodtype', { tv: 2, eoe: 1.2, rb: 1.6 }, 'battle', () => {
  const once = mkOnce(),
    bits = Array.from({ length: 14 }, () => Array.from({ length: 90 }, () => (R() < 0.5 ? '1' : '0')).join('')),
    offs = bits.map(() => rr(0, 0.3)),
    idT = rr(1.4, 2.2);
  return {
    dur: 8,
    cam: 'tilt',
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const o = '#f0a020',
        g = '#40e0c0',
        fs = Math.min(H * 0.07, W * 0.05),
        id = lt >= idT,
        on = flip(lt, 24);
      once('c', true, () => sfx('chatter'));
      if (id)
        once('b', true, () => {
          cue('db');
          sfx('alarm3');
        });
      bits.forEach((b, i) =>
        T(b, -offs[i] * W, H * 0.02 + i * H * 0.026, FT(H * 0.024), 'rgba(240,160,32,.8)', 'left', 'top')
      );
      if (W < H) return portrait(o, g, id, on);
      T('PATTERN ANALYSIS : BACKGROUND', W * 0.04, H * 0.46, FB(fs, 900), o, 'left', 'alphabetic', 0.82);
      FR(0, H * 0.49, W, H * 0.02, g);
      if (on) {
        if (id) {
          T('BLOOD TYPE :', W * 0.04, H * 0.8, FB(fs * 1.2, 900), o, 'left', 'alphabetic', 0.82);
          T('BLUE', W * 0.45, H * 0.82, FB(Math.min(H * 0.32, W * 0.2), 900), o, 'left', 'alphabetic', 0.82);
        } else T('BLOOD TYPE : ANALYZING', W * 0.04, H * 0.8, FB(fs * 1.2, 900), o, 'left', 'alphabetic', 0.82);
      }
      FR(0, H * 0.85, W, H * 0.02, g);
      X.strokeStyle = o;
      X.lineWidth = Math.max(4, H * 0.012);
      X.strokeRect(W * 0.44, H * 0.89, W * 0.6, H * 0.2);
      if (id) T('IDENTIFIED', W * 0.47, H * 1.01, FB(H * 0.12, 900), o, 'left', 'alphabetic', 0.82);
      T('CL:1·2·3', W * 0.04, H * 0.95, FB(fs * 0.7, 900), o, 'left', 'alphabetic');
    },
  };
});

/* Portrait: the same board re-flowed for a narrow screen. Every line is fitted to the width; BLUE goes under
   BLOOD TYPE : instead of beside it, filling the space between the stripes, and the IDENTIFIED box starts further
   left so the whole word fits inside it (the box itself is still cut by the right and bottom edges). */
function portrait(o, g, id, on) {
  const ff = z => FB(z, 900),
    fs = Math.min(H * 0.07, fit('PATTERN ANALYSIS : BACKGROUND', ff, W * 0.92, 99, 0.82)),
    // the BLOOD TYPE line keeps one size whether it reads ANALYZING or sits over BLUE
    fl = Math.min(fs * 1.6, fit('BLOOD TYPE : ANALYZING', ff, W * 0.92, 99, 0.82)),
    y0 = H * 0.51,
    y1 = H * 0.85,
    gap = fl * 0.45,
    fb = Math.min(fit('BLUE', ff, W * 0.9, 999, 0.82), (y1 - y0 - fl * 0.72 - gap - H * 0.05) / 0.72),
    // the label and BLUE as one block, centred between the stripes
    top = (y0 + y1 - (fl + fb) * 0.72 - gap) / 2,
    yl = top + fl * 0.72;
  T('PATTERN ANALYSIS : BACKGROUND', W * 0.04, H * 0.46, ff(fs), o, 'left', 'alphabetic', 0.82);
  FR(0, y0 - H * 0.02, W, H * 0.02, g);
  if (on) {
    if (id) {
      T('BLOOD TYPE :', W * 0.04, yl, ff(fl), o, 'left', 'alphabetic', 0.82);
      T('BLUE', W * 0.04, yl + gap + fb * 0.72, ff(fb), o, 'left', 'alphabetic', 0.82);
    } else T('BLOOD TYPE : ANALYZING', W * 0.04, yl, ff(fl), o, 'left', 'alphabetic', 0.82);
  }
  FR(0, y1, W, H * 0.02, g);
  const bx = W * 0.27,
    by = H * 0.89,
    lw = Math.max(4, H * 0.012),
    fi = Math.min(fit('IDENTIFIED', ff, W * 0.66, 999, 0.82), ((H - by - lw) * 0.62) / 0.72);
  X.strokeStyle = o;
  X.lineWidth = lw;
  X.strokeRect(bx, by, W, H * 0.2);
  if (id) T('IDENTIFIED', bx + W * 0.03, (by + lw / 2 + H + fi * 0.72) / 2, ff(fi), o, 'left', 'alphabetic', 0.82);
  T(
    'CL:1·2·3',
    W * 0.04,
    H * 0.95,
    ff(Math.min(fs * 0.7, fit('CL:1·2·3', ff, bx - W * 0.07, 99))),
    o,
    'left',
    'alphabetic'
  );
}
