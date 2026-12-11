import { H, W, X } from '../core/canvas.js';
import { clamp, hash, lerp, mkOnce, ri, rr } from '../core/util.js';
import { FB, MW, T } from '../core/type.js';
import { flickered, FR, mbox } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v4-S34a: SUBCOMPUTER #1 INTRUDER ALERT. Touching soft-edged colour bands (the partitions) behind a red column;
// one magenta spearhead pushes out of the column, narrowing in steps from partition to partition. Its tip probes —
// jumping back and forth by 10–15 % of the width every 2–5 anime frames — while it advances: #2 at 0.1 s, back,
// #3 at 1.2 s, a needle into #4 at 1.6 s, then the tip shimmers. The reference shot ends there (3.4 s); here a
// second push takes #5 and a last one runs the needle off the screen.
// colours sampled from the reference, set at about 4/7 of their value: the CRT glow lifts big saturated areas ~1.75×
const BANDS = [
    [0, 0.225, ['#4a0006', '#610008', '#660009']],
    [0.225, 0.39, ['#48245a', '#3a2052', '#2a1450']],
    [0.39, 0.55, ['#24002a', '#2e002f', '#220026']],
    [0.55, 0.64, ['#1c0e4a', '#26205a', '#302a5a']],
    [0.66, 0.69, ['#2e2c3a', '#34303f', '#2a2836']],
    [0.71, 0.84, ['#262c12', '#2e3614', '#343c0e']],
    [0.86, 1.0, ['#4c4212', '#5e4214', '#4a1410']],
  ],
  TAGS = [0.31, 0.47, 0.595, 0.775, 0.93],
  // the spear narrows in steps: [right end (fraction of W), half-height (fraction of H)]
  STEPS = [
    [0.35, 0.19],
    [0.42, 0.13],
    [0.53, 0.055],
    [0.6, 0.03],
    [0.74, 0.017],
    [0.88, 0.011],
  ],
  // tip position over time (fraction of W) and the spear's growth
  TIP = [
    [0, 0.23],
    [0.1, 0.4],
    [0.3, 0.32],
    [0.6, 0.38],
    [0.9, 0.45],
    [1.2, 0.56],
    [1.6, 0.7],
    [3.4, 0.715],
    [4.4, 0.74],
    [5.2, 0.885],
    [7.0, 0.9],
    [7.8, 1.04],
  ],
  GROW = [
    [0, 0.4],
    [1.6, 1],
    [3.4, 1],
    [4.6, 1.2],
    [7.8, 1.4],
  ];
const track = (K, t) => {
  for (let i = 1; i < K.length; i++)
    if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
  return K[K.length - 1][1];
};

EV('intruder', { tv: 2, eoe: 2.6, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    yc = rr(0.45, 0.53),
    probe = [];
  // probing: the tip is pulled back by a random amount for 2–5 anime frames at a time, sometimes not at all
  for (let f = 0; f < 24 * 12;) {
    const n = ri(2, 5);
    probe.push([f, hash(f * 3.7) < 0.3 ? 0 : -rr(0.02, 0.13)]);
    f += n;
  }
  const probeAt = f => {
    let d = 0;
    for (const [s, v] of probe) {
      if (s > f) break;
      d = v;
    }
    return d;
  };
  return flickered({
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('a', lt > 0.12, () => sfx('alarm'));
      once('c' + Math.floor(lt / 1.6), true, () => chatS('chatter'));
      const fs = Math.min(H * 0.03, W * 0.02),
        f = Math.floor(lt * 24);
      // partitions: soft-edged gradient bands, touching or split by thin black gaps
      BANDS.forEach(([a, b, c]) => {
        const x0 = a * W,
          x1 = b * W,
          g = X.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, c[0]);
        g.addColorStop(0.5, c[1]);
        g.addColorStop(1, c[2]);
        X.fillStyle = g;
        X.fillRect(x0, 0, x1 - x0 + 0.5, H);
      });
      // a soft dark seam where neighbouring partitions meet
      BANDS.slice(1).forEach(([a]) => {
        const g = X.createLinearGradient(a * W - W * 0.012, 0, a * W + W * 0.012, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, 'rgba(0,0,0,.35)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        X.fillStyle = g;
        X.fillRect(a * W - W * 0.012, 0, W * 0.024, H);
      });
      // the spear: steps up to the tip, then a needle; the needle tip shimmers on every anime frame
      const g = track(GROW, lt),
        tip = Math.max(0.23, track(TIP, lt) + (lt > 0.12 ? probeAt(f) : 0)),
        sh = (hash(f * 1.93) - 0.5) * 0.012,
        cy = H * yc;
      X.save();
      X.shadowColor = '#a01870';
      X.shadowBlur = H * 0.018;
      X.fillStyle = '#7a1354';
      let x0 = 0.225;
      for (const [x1, hh] of STEPS) {
        if (tip <= x0) break;
        const e = Math.min(x1, tip),
          h = hh * g * H;
        X.fillRect(x0 * W, cy - h, (e - x0) * W + 1, h * 2);
        x0 = x1;
      }
      if (tip > x0) {
        const h = H * 0.006 * g * (0.6 + hash(f * 4.1) * 0.8);
        X.fillRect(x0 * W, cy - h, (tip + sh - x0) * W, h * 2);
      }
      X.restore();
      // brighter core of the widest step
      X.fillStyle = 'rgba(160,40,110,.3)';
      X.fillRect(0.23 * W, cy - STEPS[0][1] * g * H * 0.6, (Math.min(tip, 0.35) - 0.23) * W, STEPS[0][1] * g * H * 1.2);
      BANDS.slice(2).forEach(([a], i) => once('p' + i, tip > a + 0.01, () => chatS('ng')));
      once('out', tip > 1, () => sfx('alarm'));
      // labels
      TAGS.forEach((x, i) =>
        mbox(
          [
            ['PARTITION', 0.62],
            ['#' + (i + 1), 0.8],
          ],
          x * W,
          H * 0.1,
          fs,
          '#ff7a20',
          'center'
        )
      );
      const uf = Math.min(H * 0.045, W * 0.03);
      X.save();
      X.translate(W * 0.165, H * 0.54);
      X.rotate(Math.PI / 2);
      const uw = MW('UNIDENTIFIED INTRUDER', FB(uf, 800)) * 0.8 + uf;
      X.strokeStyle = '#ff7a20';
      X.lineWidth = Math.max(1.5, uf * 0.08);
      X.strokeRect(-uw / 2, -uf * 0.75, uw, uf * 1.5);
      T('UNIDENTIFIED INTRUDER', 0, uf * 0.05, FB(uf, 800), '#ff8a30', 'center', 'middle', 0.8);
      X.restore();
      // the alert box runs off the right edge (the T is cut, as in the reference)
      const af = H * 0.13,
        ax = W * 0.475,
        ay = H * 0.785,
        ak = clamp((W * 0.6) / MW('INTRUDER ALERT', FB(af, 900)), 0.4, 0.9);
      T('SUBCOMPUTER #1', ax + af * 0.12, ay - af * 0.28, FB(af * 0.3, 800), '#ff8a30', 'left', 'middle', 0.85);
      X.strokeStyle = '#ff7a20';
      X.lineWidth = Math.max(2, af * 0.035);
      X.strokeRect(ax, ay, W * 0.62, af * 1.12);
      X.strokeRect(ax + af * 0.06, ay + af * 0.06, W * 0.62, af * 1.0);
      X.save();
      X.translate(ax + af * 0.14, ay + af * 0.6);
      X.scale(ak, 1);
      X.font = FB(af, 900);
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      // outlined letters over a dim orange body
      X.fillStyle = 'rgba(150,50,10,.6)';
      X.fillText('INTRUDER ALERT', 0, 0);
      X.lineWidth = af * 0.045;
      X.strokeStyle = '#ff7a20';
      X.strokeText('INTRUDER ALERT', 0, 0);
      X.restore();
    },
  }, { glitch: true });
});
