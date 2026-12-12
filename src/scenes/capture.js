import { H, W, X } from '../core/canvas.js';
import { mkOnce, strobe } from '../core/util.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// 8th Angel CAPTURE target (v4-S29). An ellipse inside a perspective open box: dark maroon for 6 anime frames,
// then a hard cut to green with the crosshair and the CAPTURE label, which blink off together briefly: on about
// 17–18 frames, off 1–2 (not a symmetric blink). The box and ellipse never move. The arc repeats (target
// re-acquired) to fill the scene.
EV('capture', { tv: 1.4, eoe: 0.8, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    dur = 7.5,
    arcs = [0, 3.7];
  return {
    dur,
    draw(lt) {
      const ai = lt >= arcs[1] ? 1 : 0,
        k = Math.floor((lt - arcs[ai]) * 24),
        green = k >= 6,
        // measured runs (in anime frames): on 17.5, off 1.5, on 17.5, off 1.5, on 16.5, off 2.5 …
        lab = green && strobe((k - 6 + 0.5) / 24, 24, [18, 1, 17, 2, 16, 2], true, true);
      if (ai) once('r', true, () => chatS('relay'));
      once('g' + ai, green, () => sfx('lock'));
      FR(0, 0, W, H, '#000');
      // landscape: a 4:3 frame. Portrait (a phone held upright): the frame as wide as the screen and up to 1.75 times
      // as tall, so the box and the target stand upright and fill it; u, the unit for type, lines and ticks, grows
      // with the width (pw × 1.4) so the labels stay readable
      const por = W < H,
        u0 = Math.min(H, W * 0.75),
        pw = por ? W * 0.96 : u0 * (4 / 3),
        uh = por ? Math.min(H * 0.94, pw * 1.75) : u0,
        u = por ? Math.min(pw * 1.4, uh) : u0,
        x0 = (W - pw) / 2,
        y0 = (H - uh) / 2,
        P = (fx, fy) => [x0 + fx * pw, y0 + fy * uh],
        RED = '#8a1010',
        TXT = '#e04020',
        lw = Math.max(1, u * 0.003);
      // red corner brackets and tick marks around the box
      X.strokeStyle = RED;
      X.lineWidth = Math.max(1.5, u * 0.005);
      X.beginPath();
      for (const [fx, fy, sx, sy] of [
        [0.1, 0.13, 1, 1],
        [0.92, 0.13, -1, 1],
        [0.1, 0.87, 1, -1],
        [0.92, 0.87, -1, -1],
      ]) {
        const [x, y] = P(fx, fy);
        X.moveTo(x + sx * u * 0.06, y);
        X.lineTo(x, y);
        X.lineTo(x, y + sy * u * 0.07);
      }
      for (const [fx, fy] of [
        [0.21, 0.08],
        [0.81, 0.08],
        [0.21, 0.92],
        [0.81, 0.92],
      ]) {
        const [x, y] = P(fx, fy);
        X.moveTo(x - u * 0.04, y);
        X.lineTo(x + u * 0.04, y);
        X.moveTo(x, y - u * 0.03);
        X.lineTo(x, y + u * 0.03);
      }
      X.stroke();
      // the open box: front frame, back frame and corner edges in thin olive; top and right faces bevelled
      const F = [P(0.12, 0.17), P(0.89, 0.17), P(0.89, 0.82), P(0.12, 0.82)],
        B = [P(0.2, 0.23), P(0.81, 0.23), P(0.81, 0.76), P(0.2, 0.76)];
      const quad = (a, b, c, d) => {
        X.beginPath();
        X.moveTo(...a);
        X.lineTo(...b);
        X.lineTo(...c);
        X.lineTo(...d);
        X.closePath();
      };
      let g = X.createLinearGradient(F[0][0], 0, F[1][0], 0);
      g.addColorStop(0, '#383810');
      g.addColorStop(0.12, '#8c8c40');
      g.addColorStop(1, '#727c32');
      quad(F[0], F[1], B[1], B[0]);
      X.fillStyle = g;
      X.fill();
      g = X.createLinearGradient(0, F[1][1], 0, F[2][1]);
      g.addColorStop(0, '#808636');
      g.addColorStop(0.55, '#5e6020');
      g.addColorStop(1, '#0e0e00');
      quad(F[1], F[2], B[2], B[1]);
      X.fillStyle = g;
      X.fill();
      X.strokeStyle = '#a8a848';
      X.lineWidth = lw;
      quad(...F);
      X.stroke();
      quad(...B);
      X.stroke();
      X.beginPath();
      for (let i = 0; i < 4; i++) {
        X.moveTo(...F[i]);
        X.lineTo(...B[i]);
      }
      X.stroke();
      // the target
      const [cx, cy] = P(0.51, 0.495);
      X.fillStyle = green ? '#1f8432' : '#5a0000';
      X.beginPath();
      X.ellipse(cx, cy, pw * 0.34, uh * 0.225, 0, 0, Math.PI * 2);
      X.fill();
      // labels: tiny red two-liner top left, 8th ANGEL bottom left
      // (in portrait they keep their distance from the box in type sizes, not in frame heights)
      const tf = u * 0.022,
        lx = P(0.16, 0)[0],
        [ly1, ly2, ly3, ly4] = por
          ? [F[0][1] - tf * 2, F[0][1] - tf * 0.7, F[2][1] + u * 0.03, F[2][1] + u * 0.065]
          : [P(0, 0.135)[1], P(0, 0.163)[1], P(0, 0.85)[1], P(0, 0.885)[1]];
      T('SUPERELECTROMAGNETIC', lx, ly1, FC(tf, 700), TXT, 'left', 'middle');
      T('SHIELD SCREEN : A.T. FIELD', lx, ly2, FC(tf, 700), TXT, 'left', 'middle');
      T('8th ANGEL', lx, ly3, FB(u * 0.03, 800), TXT, 'left', 'middle');
      T('SPECIMEN RECOVERY', lx, ly4, FC(tf, 600), 'rgba(200,40,20,.6)', 'left', 'middle');
      if (!lab) return;
      // crosshair: thin red, translucent over the ellipse, end ticks and inward arrows
      X.strokeStyle = 'rgba(138,16,16,.7)';
      X.lineWidth = Math.max(1.5, u * 0.005);
      X.beginPath();
      X.moveTo(cx, y0 + uh * 0.02);
      X.lineTo(cx, y0 + uh * 0.97);
      X.moveTo(x0 + pw * 0.05, cy);
      X.lineTo(x0 + pw * 0.97, cy);
      for (const fy of [0.3, 0.69]) {
        X.moveTo(cx - u * 0.025, y0 + fy * uh);
        X.lineTo(cx + u * 0.025, y0 + fy * uh);
      }
      for (const fx of [0.2, 0.82]) {
        X.moveTo(x0 + fx * pw, cy - u * 0.025);
        X.lineTo(x0 + fx * pw, cy + u * 0.025);
      }
      for (const [fx, d] of [
        [0.26, 1],
        [0.76, -1],
      ]) {
        const x = x0 + fx * pw;
        X.moveTo(x - d * u * 0.02, cy - u * 0.014);
        X.lineTo(x, cy);
        X.lineTo(x - d * u * 0.02, cy + u * 0.014);
      }
      X.stroke();
      // CAPTURE: orange-red caps on black, small end caps either side
      const bw = por ? u * 0.32 : pw * 0.24,
        bh = u * 0.085,
        bx = cx - bw / 2,
        by = cy - bh / 2;
      FR(bx, by, bw, bh, '#000');
      X.strokeStyle = '#b08030';
      X.lineWidth = lw;
      X.strokeRect(bx, by, bw, bh);
      for (const ex of [bx - u * 0.022, bx + bw + u * 0.004]) {
        FR(ex, by + bh * 0.08, u * 0.018, bh * 0.84, '#c89038');
        FR(ex + u * 0.005, by + bh * 0.2, u * 0.008, bh * 0.6, '#7a4a10');
      }
      const f = FB(bh * 0.72, 800);
      T('CAPTURE', cx, cy + bh * 0.04, f, TXT, 'center', 'middle', Math.min(1, (bw * 0.86) / MW('CAPTURE', f)));
    },
  };
});
