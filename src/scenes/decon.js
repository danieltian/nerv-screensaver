import { H, W, X } from '../core/canvas.js';
import { clamp, mkOnce, pad } from '../core/util.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const N = 17, // PHASE 01 … PHASE 17
  T1 = 0.7, // PHASE 01 turns green
  STEP = 0.5; // then one phase every 12 anime frames, exactly

// Decontamination phases (v4-S31d). Identical ladders of red phase bars on orange spines; the header is an
// empty orange box for 2 anime frames, then START. PHASE 01 turns mint at 0.70 s and one more every 0.500 s, all
// columns together, as hard switches; ≈0.48 s after PHASE 17, DECONTAM / FINISHED dissolves in over about one
// frame. The reference tilts the view down slowly to keep the active row mid-screen; here the camera never moves
// during a shot (owner's rule), so the view hard-cuts to the next six rows instead (three framings).
EV('decon', { tv: 1.4, eoe: 1.4, rb: 0.8 }, 'plan', () => {
  const once = mkOnce(),
    dur = 10;
  return {
    dur,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const u = H,
        n = clamp(Math.round(W / (u * 0.43)), 3, 5),
        cp = (W * 0.96) / n,
        x0 = W * 0.02,
        rp = u * 0.096,
        bh = u * 0.056,
        ORG = '#e07020',
        REDB = '#98000e',
        MINT = '#58b47e',
        LAB = '#ff5a3a',
        lw = Math.max(1.5, u * 0.004),
        yS = u * 0.08,
        yP = i => u * 0.18 + i * rp,
        yD = yP(N - 1) + u * 0.085,
        dH = u * 0.1,
        done = clamp(Math.floor((lt - T1) / STEP) + 1, 0, N),
        fin = lt - (T1 + (N - 1) * STEP) - 0.48,
        start = lt >= 2 / 24,
        // framing: rows 1–6 with the header, then a hard cut to rows 7–12, then rows 13–17 and FINISHED
        page = Math.min(2, Math.floor(done / 6)),
        sy = page ? yP(6 * page) - u * 0.25 : -u * 0.06,
        Y = y => y - sy;
      once('s', start, () => sfx('stamp'));
      if (done > 0) once('p' + done, true, () => sfx('relay'));
      once('d', fin >= 0, () => sfx('ok'));
      // frame rules at the screen edges
      FR(W * 0.012, 0, lw, H, '#d03010');
      FR(W * 0.988 - lw, 0, lw, H, '#d03010');
      for (let c = 0; c < n; c++) {
        const cx = x0 + cp * c,
          sx = cx + cp * 0.57,
          bx = cx + cp * 0.27,
          bw = cp * 0.6;
        // spine: from above the header down to the bracket
        FR(sx - lw / 2, Y(-u), lw, Y(yD + dH + u * 0.06) - Y(-u), ORG);
        // header box with pale end caps; START after 2 frames
        const hh = u * 0.05;
        FR(bx, Y(yS), bw, hh, ORG);
        FR(bx - cp * 0.05, Y(yS) + hh * 0.05, cp * 0.025, hh * 0.9, '#f4e2a0');
        FR(bx + bw + cp * 0.025, Y(yS) + hh * 0.05, cp * 0.025, hh * 0.9, '#f4e2a0');
        if (start) txt('START', bx + bw / 2, Y(yS) + hh * 0.54, hh * 0.78, bw * 0.6, '#ffe8b0');
        for (let i = 0; i < N; i++) {
          const y = Y(yP(i));
          if (y < -rp || y > H + rp) continue;
          T(
            'PHASE ' + pad(i + 1),
            cx + cp * 0.02,
            y + bh / 2,
            FC(Math.min(u * 0.024, cp * 0.05), 700),
            LAB,
            'left',
            'middle',
            0.85
          );
          if (i < done) {
            FR(bx, y, bw, bh, MINT);
          } else {
            rbar(bx, y, bw, bh, REDB);
            // the spine shows through the red bars, not the green ones
            FR(sx - lw / 2, y, lw, bh, 'rgba(240,120,40,.75)');
          }
        }
        // DECONTAM / FINISHED: empty orange boxes until the end, then the words dissolve in over ~1 frame
        FR(bx, Y(yD), bw, dH, '#d86018');
        if (fin >= 0) {
          X.globalAlpha = fin < 1 / 24 ? 0.5 : 1;
          txt('DECONTAM', bx + bw / 2, Y(yD) + dH * 0.32, dH * 0.36, bw * 0.84, '#ffe8b0');
          txt('FINISHED', bx + bw / 2, Y(yD) + dH * 0.72, dH * 0.36, bw * 0.84, '#ffe8b0');
          X.globalAlpha = 1;
        }
      }
      // the bracket joining every column into one line
      const yb = Y(yD + dH + u * 0.06),
        s0 = x0 + cp * 0.57,
        s1 = x0 + cp * (n - 1 + 0.57),
        mid = (s0 + s1) / 2;
      FR(s0, yb - lw / 2, s1 - s0, lw, ORG);
      FR(mid - lw / 2, yb, lw, H + u, ORG);
    },
  };
});

function rbar(x, y, w, h, c) {
  const r = h * 0.18;
  X.beginPath();
  X.moveTo(x + r, y);
  X.arcTo(x + w, y, x + w, y + h, r);
  X.arcTo(x + w, y + h, x, y + h, r);
  X.arcTo(x, y + h, x, y, r);
  X.arcTo(x, y, x + w, y, r);
  X.closePath();
  X.fillStyle = c;
  X.fill();
  X.strokeStyle = 'rgba(255,60,40,.55)';
  X.lineWidth = Math.max(1, h * 0.05);
  X.stroke();
}
function txt(s, x, y, fs, mw, c) {
  const f = FB(fs, 800);
  T(s, x, y, f, c, 'center', 'middle', Math.min(1, mw / MW(s, f)));
}
