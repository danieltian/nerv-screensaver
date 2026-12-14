import { H, W, X } from '../core/canvas.js';
import { clamp, hash, lerp, mkOnce, ri, rr } from '../core/util.js';
import { FB, FX, MW, T } from '../core/type.js';
import { flickered, FR, mbox } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v4-S34a: SUBCOMPUTER #1 INTRUDER ALERT. Touching soft-edged colour bands (the partitions) behind a red column;
// one magenta spearhead pushes out of the column, narrowing in steps from partition to partition. Its tip probes —
// jumping back and forth by 10–15 % of the width every 2–5 anime frames — while it advances: #2 at 0.1 s, back,
// #3 at 1.2 s, a needle into #4 at 1.6 s, then the tip shimmers. The reference shot ends there (3.4 s); here a
// second push takes #5 and a last one runs the needle off the screen. The whole spear also pulses (owner,
// 2026-12-13, from the footage): every 2–3 anime frames it is redrawn at a new size, its steps between ~0.6× and
// 1.15× their height (the first block between ~20 % and 40 % of the screen), and it swells over the shot.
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
    [0, 0.45],
    [1.6, 1.05],
    [3.4, 1.35],
    [4.6, 1.45],
    [7.8, 1.6],
  ],
  // the pulse: the largest size a drawing can take, as a factor of the spear's height
  PMAX = 1.15;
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
  // pulsing: a new size every 2–3 anime frames, for the whole spear and a little for each step on its own
  const pulse = [];
  for (let f = 0; f < 24 * 12; f += ri(2, 3)) pulse.push([f, rr(0.6, PMAX), STEPS.map(() => rr(0.86, 1.12))]);
  const pulseAt = f => {
    let p = pulse[0];
    for (const q of pulse) {
      if (q[0] > f) break;
      p = q;
    }
    return p;
  };
  return flickered(
    {
      dur: 11,
      draw(lt) {
        FR(0, 0, W, H, '#000');
        once('a', lt > 0.12, () => sfx('alarm'));
        once('c' + Math.floor(lt / 1.6), true, () => chatS('chatter'));
        // on a portrait screen the spear is sized from the width (SH: H in landscape), and the labels are re-flowed
        const por = W < H,
          SH = Math.min(H, W * 1.2),
          fs = Math.min(H * 0.03, W * 0.02),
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
        const [, pk, pj] = pulseAt(f),
          g = track(GROW, lt) * pk,
          tip = Math.max(0.23, track(TIP, lt) + (lt > 0.12 ? probeAt(f) : 0)),
          sh = (hash(f * 1.93) - 0.5) * 0.012,
          cy = H * yc;
        X.save();
        X.shadowColor = '#a01870';
        X.shadowBlur = SH * 0.018;
        X.fillStyle = '#7a1354';
        let x0 = 0.225;
        for (const [i, [x1, hh]] of STEPS.entries()) {
          if (tip <= x0) break;
          const e = Math.min(x1, tip),
            h = Math.min(hh * g * pj[i], i ? 1 : 0.4) * SH;
          X.fillRect(x0 * W, cy - h, (e - x0) * W + 1, h * 2);
          x0 = x1;
        }
        if (tip > x0) {
          const h = SH * 0.006 * g * (0.6 + hash(f * 4.1) * 0.8);
          X.fillRect(x0 * W, cy - h, (tip + sh - x0) * W, h * 2);
        }
        X.restore();
        // brighter core of the widest step
        X.fillStyle = 'rgba(160,40,110,.3)';
        X.fillRect(
          0.23 * W,
          cy - STEPS[0][1] * g * SH * 0.6,
          (Math.min(tip, 0.35) - 0.23) * W,
          STEPS[0][1] * g * SH * 1.2
        );
        BANDS.slice(2).forEach(([a], i) => once('p' + i, tip > a + 0.01, () => chatS('ng')));
        once('out', tip > 1, () => sfx('alarm'));
        // labels: a tag at the top of each partition. Portrait: larger, in two staggered rows, kept on screen
        const tf = por ? Math.min(W * 0.045, H * 0.03) : fs,
          tw = por ? MW('PARTITION', FX('PARTITION', tf * 0.62, 700)) + tf * 1.1 : 0;
        TAGS.forEach((x, i) =>
          mbox(
            [
              ['PARTITION', 0.62],
              ['#' + (i + 1), 0.8],
            ],
            por ? clamp(x * W, tw / 2 + 3, W - tw / 2 - 3) : x * W,
            por ? H * 0.05 + (i % 2) * tf * 2.6 : H * 0.1,
            tf,
            '#ff7a20',
            'center'
          )
        );
        // the vertical label in the red column (portrait: as wide as the column allows, up to 0.62 H long)
        const uf = por
          ? Math.min(W * 0.085, (H * 0.62) / ((MW('UNIDENTIFIED INTRUDER', FB(100, 800)) * 0.8) / 100 + 1))
          : Math.min(H * 0.045, W * 0.03);
        X.save();
        X.translate(W * (por ? 0.1125 : 0.165), H * 0.54);
        X.rotate(Math.PI / 2);
        const uw = MW('UNIDENTIFIED INTRUDER', FB(uf, 800)) * 0.8 + uf;
        X.strokeStyle = '#ff7a20';
        X.lineWidth = Math.max(1.5, uf * 0.08);
        X.strokeRect(-uw / 2, -uf * 0.75, uw, uf * 1.5);
        T('UNIDENTIFIED INTRUDER', 0, uf * 0.05, FB(uf, 800), '#ff8a30', 'center', 'middle', 0.8);
        X.restore();
        // outlined letters over a dim orange body
        const word = (s, x, y, af, ak) => {
          X.save();
          X.translate(x, y);
          X.scale(ak, 1);
          X.font = FB(af, 900);
          X.textAlign = 'left';
          X.textBaseline = 'middle';
          X.fillStyle = 'rgba(150,50,10,.6)';
          X.fillText(s, 0, 0);
          X.lineWidth = af * 0.045;
          X.strokeStyle = '#ff7a20';
          X.strokeText(s, 0, 0);
          X.restore();
        };
        if (por) {
          // portrait: INTRUDER over ALERT, as large as the partitions' width allows, both words whole; the double box
          // starts past the red column (past the spear's tall base too, where the box would reach up to it) and still
          // runs off the right edge
          const m = MW('INTRUDER', FB(100, 900)) / 100,
            fit = ax => Math.min(H * 0.1, (W * 0.97 - ax) / (m * 0.8 + 0.14)),
            base = cy + Math.min(0.4, STEPS[0][1] * GROW[GROW.length - 1][1] * PMAX * 1.12) * SH,
            ax = H * 0.93 - fit(W * 0.24) * 2.62 > base ? W * 0.24 : W * 0.36,
            room = W * 0.97 - ax,
            af = fit(ax),
            ak = clamp((room - af * 0.14) / (m * af), 0.4, 0.9),
            bh = af * 2.12,
            ay = H * 0.94 - bh;
          T('SUBCOMPUTER #1', ax + af * 0.12, ay - af * 0.3, FB(af * 0.34, 800), '#ff8a30', 'left', 'middle', 0.85);
          X.strokeStyle = '#ff7a20';
          X.lineWidth = Math.max(2, af * 0.035);
          X.strokeRect(ax, ay, W, bh);
          X.strokeRect(ax + af * 0.06, ay + af * 0.06, W, bh - af * 0.12);
          word('INTRUDER', ax + af * 0.14, ay + af * 0.6, af, ak);
          word('ALERT', ax + af * 0.14, ay + af * 1.55, af, ak);
          return;
        }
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
        word('INTRUDER ALERT', ax + af * 0.14, ay + af * 0.6, af, ak);
      },
    },
    { glitch: true }
  );
});
