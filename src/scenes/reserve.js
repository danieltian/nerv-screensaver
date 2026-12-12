import { H, W, X } from '../core/canvas.js';
import { clamp, flip, mkOnce, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FF, T, fit } from '../core/type.js';
import { flickered, FR, L } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

function rrect(x, y, w, h, r) {
  X.beginPath();
  X.roundRect ? X.roundRect(x, y, w, h, r) : X.rect(x, y, w, h);
}
/* portrait (a phone held upright): a design space 900 units wide whose height follows the window (clamped), so the
   screen re-flows into the tall frame instead of shrinking to a 16:9 strip. Returns the height; X.restore() after. */
function pspace() {
  const dh = clamp((900 * H) / W, 1300, 1900),
    s = Math.min(W / 900, H / dh);
  X.save();
  X.translate((W - 900 * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return dh;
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
  // the system boxes and their indicators (shared by both layouts)
  function sysBoxes(lt, celA, x, w, h, yOf, ix, iw, or, salm) {
    sys.forEach((s, i) => {
      const y = yOf(i);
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
      rrect(ix, y + h * 0.06, iw, h * 0.88, h * 0.15);
      X.fillStyle = on ? salm : '#200604';
      X.fill();
      X.strokeStyle = or;
      X.lineWidth = Math.max(1, h * 0.04);
      X.stroke();
    });
  }
  // the RESERVE ENERGY REMAINING plate, double outline (shared by both layouts)
  function reservePlate(rx, ry, rw, rh, ro, e, e2, ri, lw, or) {
    X.strokeStyle = or;
    X.lineWidth = lw;
    rrect(rx, ry, rw, rh, ro);
    X.stroke();
    rrect(rx + e, ry + e, rw - e2, rh - e2, ri);
    X.stroke();
    L(rx + e, ry + rh * 0.5, rx + rw - e, ry + rh * 0.5);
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
  }
  /* Portrait: the system boxes across the top, the staircase and its axis below them (the landscape heights mapped
     onto the space between the boxes and the BORDER LINE, so the steps climb more steeply), then the BORDER LINE,
     and the RESERVE plate across the bottom. Everything, SEG.6's label and every axis number included, inside. */
  function portrait(lt, celA, sliver, teal, or, salm, glow, mint) {
    const dh = pspace(),
      bl = dh - 340, // the BORDER LINE
      y0 = 410, // where the landscape screen's top edge maps to
      sy = (bl - y0) / 0.758,
      py = f => y0 + f * sy,
      lw = 5;
    sysBoxes(lt, celA, 40, 720, 84, i => 40 + i * 100, 790, 50, or, salm);
    // left Y axis +06 … +01, a long tick per label and a short one halfway
    X.strokeStyle = teal;
    X.lineWidth = lw;
    for (let k = 0; k <= 6; k++) {
      const y = py(0.63 - (k - 1) * 0.125);
      if (k) {
        L(108, y, 142, y);
        T('+' + String(k).padStart(2, '0'), 100, y, FB(44, 800), teal, 'right', 'middle');
      }
      L(118, y + 0.0625 * sy, 134, y + 0.0625 * sy);
    }
    // the SEG staircase, SEG.6 running to the right edge with its label inside
    const bw = 150,
      bh = Math.min(46, sy * 0.04); // as tall as in landscape, relative to the step
    for (let k = 1; k <= 6; k++) {
      const x = 140 + (k - 1) * 122,
        y = py(0.7 - (k - 1) * 0.128);
      if (k === 1) {
        if (celA) {
          rrect(x, y, bw, bh, bh * 0.25);
          X.fillStyle = mint;
          X.fill();
          T('SEG.1', x + bw * 0.03, y - bh * 0.15, FB(36, 800), '#9cf0a0', 'left', 'bottom');
        } else if (sliver) {
          rrect(x, y, 22, bh, bh * 0.25);
          X.fillStyle = '#40e060';
          X.fill();
          T('S', x + bw * 0.03, y - bh * 0.15, FB(36, 800), '#9cf0a0', 'left', 'bottom');
        }
        continue;
      }
      rrect(x, y, bw, bh, bh * 0.25);
      X.fillStyle = salm;
      X.fill();
      X.strokeStyle = glow;
      X.lineWidth = bh * 0.14;
      X.stroke();
      T('SEG.' + k, x + bw * 0.03, y - bh * 0.15, FB(36, 800), '#ff3a28', 'left', 'bottom');
    }
    // BORDER LINE across the whole screen, its label boxed on it; the mint bar off the left edge below it
    FR(-2000, bl - 3, 4900, 6, teal);
    rrect(300, bl - 32, 400, 64, 18);
    X.fillStyle = '#000';
    X.fill();
    X.strokeStyle = teal;
    X.lineWidth = lw;
    X.stroke();
    const b = 'BORDER LINE';
    T(b, 500, bl + 2, FB(Math.min(46, fit(b, FF(b, 800), 360, 99, 1.25)), 800), teal, 'center', 'middle', 1.25);
    rrect(-40, bl + 26, 180, 40, 12);
    X.fillStyle = mint;
    X.fill();
    reservePlate(40, bl + 96, 820, 210, 12, 10, 20, 7, lw, or);
    X.restore();
  }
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
      if (W < H) return portrait(lt, celA, sliver, teal, or, salm, glow, mint);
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
      sysBoxes(lt, celA, W * 0.097, W * 0.37, H * 0.073, i => H * (0.105 + i * 0.087), W * 0.487, W * 0.025, or, salm);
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
      reservePlate(rx, ry, rw, rh, H * 0.01, H * 0.008, H * 0.016, H * 0.006, Math.max(1.5, H * 0.004), or);
    },
  });
});
