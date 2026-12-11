import { H, W, X } from '../core/canvas.js';
import { flip, mkOnce, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FF, T, fit } from '../core/type.js';
import { flickered, FR, L } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

function rrect(x, y, w, h, r) {
  X.beginPath();
  X.roundRect ? X.roundRect(x, y, w, h, r) : X.rect(x, y, w, h);
}

// v1-S33a: RESERVE ENERGY REMAINING. A six-step SEG staircase over the BORDER LINE; SEG.1 and the LIFE SUPPORT
// indicator flash together on every anime frame (two cels, 12 Hz). About every tenth "off" cel is a collapsed
// SEG.1: a bright green sliver at its left end, the label cut to "S". As the reserve runs down the LINK CONTROL and
// EXTERNAL COMMUNICATIONS indicators join the flash, the slivers come faster, and SEG.1 goes out.
EV('reserve', { tv: 1.6, eoe: 1.3, rb: 0.8 }, 'tension', () => {
  const once = mkOnce(),
    tLink = rr(3, 4),
    tExt = tLink + rr(2.2, 2.8),
    tOut = tExt + rr(1.6, 2),
    // the cel index (on twos of the 12 Hz cycle) of each collapsed-sliver frame: ≈ every 8–13 cycles, then faster
    sliv = new Set();
  for (let c = Math.round(rr(3, 6)), t = 0; t < tOut + 1;) {
    sliv.add(c);
    t = c / 12;
    c += t > tExt ? Math.round(rr(2, 4)) : Math.round(rr(8, 13));
  }
  const sys = ['LIFE SUPPORT SYSTEM', 'LINK CONTROL SYSTEM', 'EXTERNAL COMMUNICATIONS'];
  return flickered({
    dur: tOut + 1.3,
    cam: null,
    draw(lt) {
      const rb = E.id === 'rb',
        teal = rb ? '#40e8ff' : '#78d0c8',
        or = rb ? '#ff7a3a' : '#f08850',
        salm = '#e07a55',
        glow = '#d01010',
        mint = '#a8dcb0',
        fs = H * 0.045;
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('stat'));
      // cel A on even anime frames, cel B on odd ones; SEG.1 stays out after tOut
      const cyc = Math.floor(lt * 12),
        celA = flip(lt, 24) && lt < tOut,
        sliver = !celA && sliv.has(cyc) && lt < tOut + 0.6;
      once('blink', lt > 0.05, () => chatS('relay'));
      once('link', lt >= tLink, () => (sfx('relay'), chatS('tick', false)));
      once('ext', lt >= tExt, () => (sfx('relay'), sfx('alarm')));
      once('out', lt >= tOut, () => sfx('down'));
      // left Y axis: +06 (cut off) … +01, a long tick per label and a short one halfway
      X.strokeStyle = teal;
      X.lineWidth = Math.max(1.5, H * 0.004);
      for (let k = 0; k <= 6; k++) {
        const y = H * (0.63 - (k - 1) * 0.125);
        if (k) {
          L(W * 0.062, y, W * 0.086, y);
          T('+' + String(k).padStart(2, '0'), W * 0.058, y, FB(fs * 0.85, 800), teal, 'right', 'middle');
        }
        L(W * 0.068, y + H * 0.0625, W * 0.08, y + H * 0.0625);
      }
      // the six SEG bars climb from lower left to upper right; SEG.2–6 are spent (salmon in a red glow)
      const bw = W * 0.13,
        bh = H * 0.04;
      for (let k = 1; k <= 6; k++) {
        const x = W * (0.12 + (k - 1) * 0.16),
          y = H * (0.7 - (k - 1) * 0.128);
        if (k === 1) {
          if (celA) {
            rrect(x, y, bw, bh, bh * 0.25);
            X.fillStyle = mint;
            X.fill();
            T('SEG.1', x + bw * 0.03, y - bh * 0.15, FB(fs * 0.6, 800), '#9cf0a0', 'left', 'bottom');
          } else if (sliver) {
            rrect(x, y, W * 0.02, bh, bh * 0.25);
            X.fillStyle = '#40e060';
            X.fill();
            T('S', x + bw * 0.03, y - bh * 0.15, FB(fs * 0.6, 800), '#9cf0a0', 'left', 'bottom');
          }
          continue;
        }
        rrect(x, y, bw, bh, bh * 0.25);
        X.fillStyle = salm;
        X.fill();
        X.strokeStyle = glow;
        X.lineWidth = Math.max(1.5, bh * 0.14);
        X.stroke();
        T('SEG.' + k, x + bw * 0.03, y - bh * 0.15, FB(fs * 0.6, 800), '#ff3a28', 'left', 'bottom');
      }
      // system boxes with their indicator squares: LIFE flashes from the start, LINK and EXTERNAL join later
      sys.forEach((s, i) => {
        const y = H * (0.105 + i * 0.087),
          h = H * 0.073,
          x = W * 0.097,
          w = W * 0.37;
        rrect(x, y, w, h, h * 0.12);
        X.fillStyle = '#2a0a02';
        X.fill();
        X.strokeStyle = or;
        X.lineWidth = Math.max(1.5, h * 0.06);
        X.stroke();
        T(
          s,
          x + w * 0.025,
          y + h * 0.55,
          FB(Math.min(h * 0.78, fit(s, FF(s, 800), w * 0.95, 99, 0.86)), 800),
          or,
          'left',
          'middle',
          0.86
        );
        const blinks = i === 0 || (i === 1 && lt >= tLink) || (i === 2 && lt >= tExt),
          on = !blinks || (celA && lt < tOut) || (i > 0 && lt >= tOut && flip(lt, 24));
        rrect(W * 0.487, y + h * 0.06, W * 0.025, h * 0.88, h * 0.15);
        X.fillStyle = on ? salm : '#200604';
        X.fill();
        X.strokeStyle = or;
        X.lineWidth = Math.max(1, h * 0.04);
        X.stroke();
      });
      // BORDER LINE across the full width, its label in a rounded box sitting on it
      const by = H * 0.758;
      FR(0, by - H * 0.003, W, H * 0.006, teal);
      rrect(W * 0.388, by - H * 0.024, W * 0.265, H * 0.048, H * 0.014);
      X.fillStyle = '#000';
      X.fill();
      X.strokeStyle = teal;
      X.lineWidth = Math.max(1.5, H * 0.004);
      X.stroke();
      T('BORDER LINE', W * 0.52, by + H * 0.002, FB(H * 0.036, 800), teal, 'center', 'middle', 1.25);
      rrect(-W * 0.01, H * 0.778, W * 0.1, H * 0.044, H * 0.012);
      X.fillStyle = mint;
      X.fill();
      // RESERVE ENERGY REMAINING, double outline
      const rx = W * 0.503,
        ry = H * 0.8,
        rw = W * 0.49,
        rh = H * 0.144;
      X.strokeStyle = or;
      X.lineWidth = Math.max(1.5, H * 0.004);
      rrect(rx, ry, rw, rh, H * 0.01);
      X.stroke();
      rrect(rx + H * 0.008, ry + H * 0.008, rw - H * 0.016, rh - H * 0.016, H * 0.006);
      X.stroke();
      L(rx + H * 0.008, ry + rh * 0.5, rx + rw - H * 0.008, ry + rh * 0.5);
      const r1 = 'RESERVE ENERGY REMAINING',
        r2 = 'EVA-01 : ENTRY PLUG';
      T(
        r1,
        rx + rw / 2,
        ry + rh * 0.28,
        FB(Math.min(rh * 0.42, fit(r1, FF(r1, 900), rw * 0.94, 99, 0.84)), 900),
        or,
        'center',
        'middle',
        0.84
      );
      T(
        r2,
        rx + rw / 2,
        ry + rh * 0.74,
        FB(Math.min(rh * 0.4, fit(r2, FF(r2, 900), rw * 0.94, 99, 1.2)), 900),
        or,
        'center',
        'middle',
        1.2
      );
    },
  });
});
