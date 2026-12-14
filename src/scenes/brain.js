import { H, W, X } from '../core/canvas.js';
import { clamp, hash, lerp, mkOnce, n1, pad, pick, quant, ri, rr, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FC, FB, T, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Brainwave columns (v1-S11, v2-S08, v3-S08, v4-S05, v4-S17b, v4-S40a, v4-S40c).
// Six gradient bars on a 19.3 %W pitch; one trace per lane, labelled at its right against the next bar.
const LOBES = ['TEMPORAL LOBE', 'AMYGDALA', 'HIPPOCAMPUS', 'PARIETAL LOBE', 'MOTOR CORTEX', 'SENSORY CORTEX'];
// per-channel trace styles, as in v2-S08 / v4-S17b: small noise, bursts, flat with spikes, one smooth sine, wild noise
const STY = ['noise', 'noise', 'burst', 'spike', 'sine', 'wild'];
// bar gradients: [top, middle, low] at the start (g0) and after the warming drift (g1)
const VAR = {
  // v1-S11, v3-S08, v4-S05: yellow → green → grey-teal, thin mint traces; flat-line, then the bars heat red from the top
  calm: {
    g0: ['#ae9911', '#568009', '#375742'],
    g1: ['#a0380b', '#9c920f', '#4a7a2c'],
    lab: 'r',
    tr: '#a0ff9a',
    lw: 1.6,
  },
  // v4-S17b: olive → grey → blue, thick white-cyan traces; tops warm to orange-brown while the blue drains to grey
  active: {
    g0: ['#4b351b', '#5d5f6a', '#1c1c5a'],
    g1: ['#7a4a1a', '#5a5a5c', '#22262c'],
    lab: 'a',
    tr: '#d8f0f0',
    lw: 2.6,
  },
  // v2-S08, v4-S40a: narrow flat dark-red bands, glowing mint traces redrawn on every anime frame
  red: {
    g0: ['#3c0103', '#340103', '#2c0002'],
    g1: ['#3c0103', '#340103', '#2c0002'],
    lab: 'a',
    tr: '#92e3a9',
    lw: 2,
  },
  // v4-S40c: indigo → grey-blue → olive, thin pale traces dying in held steps; the tops turn violet. The traces
  // scroll down like the others (owner, 2026-12-13: held stills read as "the lines not moving at all"); each step
  // draws a new, smaller signal
  dying: {
    g0: ['#3d398e', '#676e96', '#66705a'],
    g1: ['#3d1a6e', '#5c5e8c', '#5c6440'],
    lab: 'a',
    tr: '#c4c8d4',
    lw: 1.3,
  },
};
// ?v=calm|active|red|dying pins a look (test and capture URLs)
const pinQ = () => new URLSearchParams(location.search).get('v') || '';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// the CRT glow roughly doubles large flat fields, so the bars are drawn at ~55 % of the sampled colours
const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k) * 0.55)).join(',')})`;

EV('brain', { tv: 2, eoe: 1.6, rb: 1 }, 'plan', () => {
  const kind = VAR[pinQ()] ? pinQ() : pick(['calm', 'calm', 'active', 'red', 'dying']),
    V = VAR[kind],
    g0 = V.g0.map(rgb),
    g1 = V.g1.map(rgb),
    once = mkOnce(),
    ph = Array.from({ length: 6 }, () => rr(0, 50)),
    // calm: the input goes quiet at tA; the flat front scrolls down and the last wiggle dies at tF (v4-S05, v3-S08)
    tA = rr(2.5, 4),
    tF = tA + 1.45,
    // dying: held drawings of 14–19 anime frames, each smaller than the last (v4-S40c)
    holds = [];
  for (let t = rr(1.5, 3); holds.length < 12; t += ri(14, 19) / 24) holds.push(t);
  const nStep = 8;
  // one channel's signal at position s (in screen heights, increasing down the trace)
  const sig = (c, s, af) => {
    const p = ph[c];
    switch (STY[c]) {
      case 'noise':
        return n1(s * 34 + p) * 0.32 + n1(s * 95 + p) * 0.16;
      case 'burst': {
        const e = Math.max(0, n1(s * 2.2 + p * 3)) * 2.2 + 0.12;
        return (n1(s * 26 + p) * 0.6 + n1(s * 80 + p) * 0.25) * Math.min(1.3, e);
      }
      case 'spike': {
        const g = Math.floor(s * 5 + p),
          q = (s * 5 + p - g - 0.2 - hash(g) * 0.6) * 22;
        return n1(s * 60 + p) * 0.06 + Math.exp(-q * q) * (hash(g * 3.1) > 0.5 ? 1 : -1) * (0.5 + hash(g * 7.7) * 0.5);
      }
      case 'sine':
        return Math.sin(s * Math.PI * 2 * 1.15 + p) * 0.85 + n1(s * 9 + af * 0.37) * 0.04;
      default:
        return n1(s * 9 + p) * 0.6 + n1(s * 38 + p) * 0.3 + n1(s * 120 + p + af * 0.21) * 0.1;
    }
  };
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      const pw = W * 0.193,
        bw = W * 0.054,
        x0 = W * 0.03,
        ly = H * 0.295,
        fs = Math.min(
          fit('SENSORY CORTEX', s => FC(s, 700), H * 0.25, H * 0.04),
          W * 0.022
        ),
        lc = A(V.lab),
        af = Math.floor(lt * 24);
      // the colour drift: calm heats from tF (≈2.6 s), active drifts over the whole shot, dying steps with the decay
      let step = 0;
      while (step < holds.length && lt >= holds[step]) step++;
      const warm =
        kind === 'calm'
          ? clamp((lt - tF) / 2.6, 0, 1)
          : kind === 'active'
            ? clamp(lt / 9, 0, 1)
            : kind === 'dying'
              ? Math.min(1, step / nStep)
              : 0;
      for (let k = 0; k < 6; k++) {
        const bx = x0 + k * pw;
        if (bx > W) break;
        const g = X.createLinearGradient(0, 0, 0, H),
          // the warmth creeps down from the top: the top stop turns first, the low stop last
          st = (i, p) => mix(g0[i], g1[i], sm(clamp(warm * 1.5 - p * 0.6, 0, 1)));
        g.addColorStop(0, st(0, 0));
        g.addColorStop(0.42, st(1, 0.42));
        g.addColorStop(0.7, st(2, 0.7));
        g.addColorStop(kind === 'red' ? 0.9 : 0.86, '#000');
        X.fillStyle = g;
        X.fillRect(bx, 0, kind === 'red' ? bw * 1.12 : bw, H);
      }
      // ruler: a red line just right of the first bar, ticks to the left (orange on the blue and red variants)
      const rx = W * 0.118;
      X.strokeStyle = lc;
      X.lineWidth = Math.max(1.5, W * 0.0016);
      X.beginPath();
      X.moveTo(rx, 0);
      X.lineTo(rx, H);
      for (let i = 0; i <= 46; i++) {
        const y = (i / 46) * H;
        X.moveTo(rx, y);
        X.lineTo(rx - W * (i % 5 ? 0.012 : 0.022), y);
      }
      X.stroke();
      // the traces: the signal scrolls DOWN (v4-S17b: 0.53 H/s on every field; v2-S08: 0.75 H/s on ones)
      const sp = kind === 'red' ? 0.75 : 0.53,
        tt = kind === 'red' ? quant(lt, 24) : lt,
        amp = W * 0.045,
        dy = Math.max(2, H / 300);
      for (let c = 1; c < 6; c++) {
        const tx = W * 0.13 + (c - 1) * pw;
        if (tx > W + amp) break;
        X.beginPath();
        for (let y = 0; y <= H + dy; y += dy) {
          const u = y / H,
            s = u - sp * tt;
          let a = 1;
          if (kind === 'calm') {
            // a flat front follows the quiet input down the screen; the last of the wiggle dies within 3 anime frames
            if (lt > tA) a *= sm(clamp((u - sp * (lt - tA)) * 6, 0, 1));
            if (lt > tF) a *= Math.max(0, 1 - (lt - tF) * 8);
          } else if (kind === 'dying') {
            a = step >= nStep ? 0 : Math.pow(0.68, step) * (0.35 + 0.65 * sm(clamp((u - 0.25) * 2, 0, 1)));
          }
          // dying: each step a new, smaller signal, still scrolling; red: noisy channels boil on every anime frame
          const pos = kind === 'dying' ? s + step * 3.7 : s + (kind === 'red' ? hash(af + c) * 0.01 : 0),
            v = a ? sig(c, pos, af) : 0,
            x = tx + v * a * amp * (STY[c] === 'sine' ? 0.9 : 0.62);
          y ? X.lineTo(x, y) : X.moveTo(x, y);
        }
        if (kind === 'red') {
          // v4-S40a: a soft green glow around each trace
          X.strokeStyle = 'rgba(120,240,160,.22)';
          X.lineWidth = V.lw * 4;
          X.stroke();
        }
        X.strokeStyle = V.tr;
        X.lineWidth = Math.max(1, V.lw * Math.min(1.6, H / 720));
        X.stroke();
      }
      if (kind === 'calm') {
        once('q', lt > tA, () => sfx('relay'));
        once('f', lt > tF, () => sfx('down'));
      }
      if (kind === 'dying') {
        once('s' + step, step > 0 && step <= nStep, () => sfx('relay'));
        once('f', step >= nStep, () => sfx('down'));
      }
      // the red line across at 30 %H
      X.strokeStyle = kind === 'active' ? 'rgba(255,40,90,.95)' : A('r', 0.95);
      X.lineWidth = Math.max(2, H * 0.004);
      X.beginPath();
      X.moveTo(0, ly);
      X.lineTo(W, ly);
      X.stroke();
      // labels read bottom-to-top and end at the red line, just left of the next bar;
      // "0k" under the line, "-0k" at the foot
      const lf = FC(fs, 700);
      for (let k = 0; k < 6; k++) {
        const lx = Math.max(fs * 0.7, x0 + k * pw - fs * 0.85);
        if (lx > W) break;
        X.save();
        X.translate(lx, ly);
        X.rotate(-Math.PI / 2);
        T(LOBES[k], fs * 0.5, 0, lf, lc, 'left', 'middle');
        T(pad(k), -fs * 0.4, 0, FB(fs * 0.9, 800), lc, 'right', 'middle');
        X.restore();
        T(k ? '-' + pad(k) : '0', lx, H * 0.92, FB(fs * 0.9, 800), lc, 'center', 'middle');
      }
    },
  };
});
