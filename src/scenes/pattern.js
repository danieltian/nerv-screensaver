import { H, W, X } from '../core/canvas.js';
import { hash, mkOnce, quant, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, MW, T } from '../core/type.js';
import { FR, SR } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// the still: a coarse-pixel ellipse (≈1 % of the width per pixel), dark maroon at the rim, with a curled black
// embryo inside, a dull red blob right of centre and a small ring eye. Drawn small, then scaled up unsmoothed.
function still(cols, rows, sd) {
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const g = c.getContext('2d'),
    sx = cols,
    sy = rows,
    ell = (x, y, rx, ry, a = 0) => {
      g.beginPath();
      g.ellipse(x * sx, y * sy, rx * sx, ry * sy, a, 0, Math.PI * 2);
    };
  const rg = g.createRadialGradient(sx * 0.5, sy * 0.51, 0, sx * 0.5, sy * 0.51, sx * 0.46);
  rg.addColorStop(0, '#1c0000');
  rg.addColorStop(0.55, '#300002');
  rg.addColorStop(0.85, '#3e0304');
  rg.addColorStop(1, '#260000');
  ell(0.5, 0.51, 0.46, 0.39);
  g.fillStyle = rg;
  g.fill();
  // the dull red blob, then the embryo over it
  g.fillStyle = '#5c0c08';
  ell(0.57, 0.44, 0.075, 0.13, 0.3);
  g.fill();
  g.fillStyle = '#000';
  ell(0.33, 0.52, 0.12, 0.22);
  g.fill();
  g.strokeStyle = '#000';
  g.lineCap = 'round';
  const curve = (pts, w) => {
    g.lineWidth = w * sy;
    g.beginPath();
    g.moveTo(pts[0] * sx, pts[1] * sy);
    g.bezierCurveTo(pts[2] * sx, pts[3] * sy, pts[4] * sx, pts[5] * sy, pts[6] * sx, pts[7] * sy);
    g.stroke();
  };
  curve([0.3, 0.32, 0.4, 0.16, 0.66, 0.16, 0.79, 0.4], 0.12); // back
  curve([0.79, 0.4, 0.86, 0.55, 0.8, 0.66, 0.7, 0.66], 0.08); // rump and curled legs
  ell(0.74, 0.57, 0.06, 0.1, -0.5);
  g.fill();
  curve([0.44, 0.62, 0.5, 0.66, 0.56, 0.7, 0.62, 0.68], 0.05); // arm
  for (let k = 0; k < 4; k++)
    curve([0.61, 0.68, 0.63, 0.64 + k * 0.03, 0.65, 0.63 + k * 0.035, 0.67, 0.62 + k * 0.04], 0.015);
  curve([0.48, 0.72, 0.5, 0.8, 0.44, 0.84, 0.4, 0.86], 0.035); // cord
  g.strokeStyle = '#5c0c08';
  g.lineWidth = Math.max(1, sy * 0.012);
  ell(0.355, 0.56, 0.022, 0.04);
  g.stroke();
  // speckle: the still is a digitised frame, so its pixels vary a little
  const im = g.getImageData(0, 0, cols, rows),
    d = im.data;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]) {
      const k = 0.85 + hash(i * 0.37 + sd) * 0.3;
      d[i] = Math.min(255, d[i] * k);
    }
  g.putImageData(im, 0, 0);
  return c;
}

// v3-S03: ANALYSIS PATTERN ▪ BLOOD TYPE - BLUE. An orange-red field, the pixel still, a 3×3 grid of pale yellow
// double-stroke crosshairs, yellow labels in thin yellow boxes. The still itself never moves; the blood type in the
// label flickers through candidates on the cel grid until it locks on BLUE with a short two-cel flash.
EV('pattern', { tv: 2.5, eoe: 1, rb: 1.5 }, 'plan', () => {
  const sd = rr(0, 99),
    idT = rr(4.2, 5.2),
    once = mkOnce(),
    cols = 96,
    rows = Math.max(8, Math.round((96 * H) / Math.max(1, W))),
    img = still(cols, rows, sd),
    TYPES = ['A', 'B', 'O', 'AB', 'A', 'O'];
  return {
    dur: 10,
    draw(lt) {
      const y = '#f0d860',
        bg = E.id === 'rb' ? '#ac2c28' : '#b03210';
      FR(0, 0, W, H, bg);
      // the still decodes in from the top in a few cel steps, then holds
      const rv = Math.min(1, quant(lt, 12) / 0.5);
      if (rv > 0) {
        const r = Math.ceil(rows * rv);
        X.imageSmoothingEnabled = false;
        X.drawImage(img, 0, 0, cols, r, 0, 0, W, (H * r) / rows);
        X.imageSmoothingEnabled = true;
      }
      once('c' + Math.floor(lt / 0.6), lt < idT, () => chatS('chatter'));
      if (lt >= idT)
        once('id', true, () => {
          cue('db');
          sfx('alarm3');
        });
      // crosshairs, double strokes
      const cw = W * 0.06,
        lw = Math.max(1, H * 0.003),
        gp = Math.max(2, H * 0.006);
      for (const cx of [0.12, 0.5, 0.86])
        for (const cy of [0.2, 0.5, 0.82]) {
          const x = W * cx,
            yy = H * cy;
          FR(x - cw, yy - gp / 2 - lw, cw * 2, lw, y);
          FR(x - cw, yy + gp / 2, cw * 2, lw, y);
          FR(x - gp / 2 - lw, yy - cw, lw, cw * 2, y);
          FR(x + gp / 2, yy - cw, lw, cw * 2, y);
        }
      // labels
      const fs = Math.min(H * 0.045, W * 0.03),
        f = FB(fs, 900),
        bt = lt >= idT ? 'BLUE' : TYPES[Math.floor(lt * 12) % TYPES.length],
        s1 = 'ANALYSIS PATTERN ▪ BLOOD TYPE - ' + bt,
        w1 = MW(s1, f) * 0.92 + fs,
        flash = lt >= idT && lt < idT + 0.5 && Math.floor((lt - idT) * 24) % 2 === 0;
      if (flash) FR(W * 0.005, H * 0.05, w1, fs * 1.4, y);
      SR(W * 0.005, H * 0.05, w1, fs * 1.4, y, Math.max(1.5, fs * 0.08));
      T(s1, W * 0.005 + fs * 0.5, H * 0.05 + fs * 0.75, f, flash ? bg : y, 'left', 'middle', 0.92);
      const f2 = FB(fs * 0.62, 900),
        a = 'STILL 1/10',
        wa = MW(a, f) * 0.92,
        wb = MW('12', f2),
        wc = MW(' sec', f) * 0.92,
        by = H * 0.95 - fs * 1.4;
      SR(W * 0.005, by, wa + wb + wc + fs, fs * 1.4, y, Math.max(1.5, fs * 0.08));
      T(a, W * 0.005 + fs * 0.5, by + fs * 0.75, f, y, 'left', 'middle', 0.92);
      T('12', W * 0.005 + fs * 0.5 + wa, by + fs * 0.42, f2, y, 'left', 'middle');
      T(' sec', W * 0.005 + fs * 0.5 + wa + wb, by + fs * 0.75, f, y, 'left', 'middle', 0.92);
    },
  };
});
