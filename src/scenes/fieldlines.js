import { H, W, X } from '../core/canvas.js';
import { chance, clamp, cycle, flip, hash, lerp, mkOnce, n1, pad, quant, ri, rr, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Field lines (v1-S12, v2-S09, v3-S09, v4-S06a): a static green-above / red-below reference grid cut by two black
// gutters, and over it a family of field lines that relax one way, tangled horizontals → a vertical comb pinched at
// the left gutter → collapse onto that gutter, sweeping violet → blue → cyan → cream → orange → dim red.
// The true-speed arc is ≈2.8 s (v4-S06a); v2-S09 shows the screen resetting and replaying it, so we loop it.
const ARC = 3.15,
  NL = 16,
  // colour sweep over the arc (v3-S09 / v4-S06a)
  RAMP = [
    [0, [160, 80, 224]],
    [0.2, [96, 96, 232]],
    [0.3, [96, 184, 220]],
    [0.4, [140, 224, 176]],
    [0.55, [232, 228, 184]],
    [0.66, [236, 168, 80]],
    [0.78, [212, 64, 44]],
    [0.9, [170, 34, 30]],
    [1, [150, 24, 24]],
  ];
const ramp = u => {
  let i = 0;
  while (i < RAMP.length - 2 && u > RAMP[i + 1][0]) i++;
  const [a, ca] = RAMP[i],
    [b, cb] = RAMP[i + 1],
    k = clamp((u - a) / (b - a), 0, 1);
  return ca.map((v, j) => Math.round(lerp(v, cb[j], k)));
};

EV('fieldlines', { tv: 1.8, eoe: 1.2, rb: 1.6 }, 'plan', () => {
  const once = mkOnce(),
    t0 = rr(0.15, 0.35),
    // per arc: fresh tangles and fresh readouts (four readouts × 8 decades × a 5-value loop)
    arcs = Array.from({ length: 6 }, () => ({
      half: [1, -1].map(h => ({
        b: Array.from({ length: NL }, () => rr(h > 0 ? 14 : 30, 92)).sort((a, b) => a - b),
        // the loops near the right gutter (x 72–88 %W)
        lx: rr(0.7, 0.76),
        lw: rr(0.1, 0.15),
        nl: rr(0.9, 1.5),
        rx: rr(0.04, 0.07),
        ry: rr(10, 22) * (chance(0.5) ? -1 : 1),
        sag: rr(0.3, 0.55),
        ph: rr(0, 99),
      })),
      rd: Array.from({ length: 4 }, () =>
        Array.from({ length: 8 }, (_, d) => Array.from({ length: 5 }, () => ri(10 ** (7 - d), 10 ** (8 - d) - 1)))
      ),
    }));
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const ax = W * 0.07,
        y0 = H * 0.485,
        su = H * 0.00465,
        Y = v => y0 - v * su,
        g1 = [0.47, 0.5],
        g2 = [0.81, 0.84],
        gx = W * 0.485,
        fs = Math.min(H * 0.021, W * 0.014),
        lwd = Math.max(1, H / 600);
      // the reference grid: one line per 10 units, green above zero, red below, broken by the two gutters
      X.lineWidth = Math.max(1, H / 500);
      for (let v = 10; v <= 90; v += 10)
        for (const h of [1, -1]) {
          X.strokeStyle = h > 0 ? 'rgba(112,208,150,.8)' : 'rgba(190,64,52,.85)';
          const y = Math.round(Y(v * h)) + 0.5;
          X.beginPath();
          X.moveTo(ax + W * 0.01, y);
          X.lineTo(W * g1[0], y);
          X.moveTo(W * g1[1], y);
          X.lineTo(W * g2[0], y);
          X.moveTo(W * g2[1], y);
          X.lineTo(W, y);
          X.stroke();
        }
      // white zero line and the left axis, 100 … -100 every 10
      const wc = A('w');
      FR(0, y0 - lwd, W, lwd * 2, wc);
      FR(ax - lwd / 2, 0, lwd, H, wc);
      X.strokeStyle = wc;
      X.lineWidth = lwd;
      X.beginPath();
      for (let v = -100; v <= 100; v += 5) {
        const y = Math.round(Y(v)) + 0.5;
        X.moveTo(ax, y);
        X.lineTo(ax - W * (v % 10 ? 0.004 : 0.008), y);
      }
      X.stroke();
      for (let v = -100; v <= 100; v += 10) T(String(v), ax - W * 0.012, Y(v), FB(fs, 700), wc, 'right', 'middle');

      // which arc, and where in it (the readouts and lines redraw on every anime frame)
      const lq = quant(Math.max(0, lt - t0), 24),
        n = Math.floor(lq / ARC),
        tau = lt < t0 ? 0 : lq - n * ARC,
        arc = arcs[n % arcs.length],
        af = Math.floor(lt * 24),
        m = sm(clamp((tau - 0.15) / 1.75, 0, 1)),
        col = sm(clamp((tau - 1.85) / 0.75, 0, 1)),
        fade = 1 - 0.4 * clamp((tau - 2.15) / 0.65, 0, 1),
        // v3-S09: in the last frames two stills alternate on every frame, one brighter
        endFl = tau > ARC - 0.32,
        rgb = ramp(clamp(tau / 2.85, 0, 1)),
        al = fade * (endFl ? (flip(lt, 24) ? 1 : 0.55) : 1),
        e = sm(m);
      once('a' + n, true, () => sfx(n ? 'relay' : 'chatter'));
      once('z' + n, tau > 1.9, () => sfx('tick'));
      X.lineWidth = Math.max(1.2, H / 520);
      X.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${al})`;
      X.beginPath();
      for (const hp of arc.half) {
        const h = arc.half.indexOf(hp) ? -1 : 1;
        for (let j = 0; j < NL; j++) {
          const b = hp.b[j],
            // the comb: low lines become the left verticals, high ones the right (nested, never crossing)
            comb = W * (0.095 + (0.8 * (j + 0.5)) / NL),
            cx0 = lerp(W * (1.04 + (0.3 * j) / NL), comb, e),
            // pinch at the left gutter (the X at zero), a weaker one at the right gutter, then the collapse
            pk =
              Math.exp(-(((comb - gx) / (W * 0.11)) ** 2)) * 0.92 +
              Math.exp(-(((comb - W * 0.825) / (W * 0.05)) ** 2)) * 0.35,
            cx = lerp(cx0, gx + (comb - gx) * 0.14, col),
            dx0 = gx - cx,
            pin = pk * e * (1 - col),
            yj = lerp(b, 2.5, Math.pow(e, 0.8)),
            // nested corners: inner lines turn tighter
            r = W * lerp(0.16, 0.008 + (0.024 * j) / NL, e),
            xe = cx + dx0 * pin - r,
            xs = lerp(-W * 0.02, xe - W * 0.02, Math.pow(e, 3)),
            amp = (1 - m) * (1 - m),
            wob = (1 - m) * 2.2,
            // each line curls a little differently
            q = hash(j * 3.1 + hp.ph),
            lx = hp.lx + (q - 0.5) * 0.07,
            nl = hp.nl * (0.75 + 0.5 * hash(j * 5.3 + hp.ph)),
            ry = hp.ry * (0.5 + hash(j * 7.1 + hp.ph)),
            rx = hp.rx * (0.6 + 0.8 * q);
          // horizontal run (with the sag toward zero and the loops near the right gutter)
          const NH = 120;
          for (let i = 0; i <= NH; i++) {
            const s = i / NH,
              x = lerp(xs, xe, s),
              xf = x / W,
              th = Math.PI * 2 * nl * clamp((xf - lx) / hp.lw, 0, 1),
              v =
                yj * (1 - hp.sag * amp * Math.sin(Math.PI * clamp(xf / 0.74, 0, 1))) +
                amp * ry * (1 - Math.cos(th)) * 0.5 +
                n1(xf * 7 + hp.ph + j * 0.7 + af * 0.15) * wob,
              px = x + amp * W * rx * Math.sin(th),
              py = Y(h * Math.max(0.5, v));
            i ? X.lineTo(px, py) : X.moveTo(px, py);
          }
          // rounded corner, then the vertical up (or down) to ±97, bending into the pinch near zero
          const cy = Y(h * yj);
          for (let i = 1; i <= 12; i++) {
            const a = (Math.PI / 2) * (i / 12);
            X.lineTo(xe + r * Math.sin(a), cy - h * r * (1 - Math.cos(a)));
          }
          const yTop = Y(h * 97),
            yc = cy - h * r;
          for (let i = 1; i <= 24; i++) {
            const f = i / 24,
              y = lerp(yc, yTop, f),
              x = cx + dx0 * pin * Math.pow(1 - f, 3) + n1(f * 5 + j + hp.ph + af * 0.2) * wob * W * 0.003;
            X.lineTo(x, y);
          }
        }
      }
      X.stroke();

      // readouts: each loops 5 values per anime frame; every ≈0.4 s the loop is one decade smaller, down to ~0
      const d = Math.min(7, Math.floor(tau / 0.4)),
        ci = cycle(lt, 24, 5),
        rf = Math.min(H * 0.052, W * 0.036),
        sg = ['+', '-', '-', '+'],
        pos = [
          [0.38, 0.09],
          [0.7, 0.09],
          [0.38, 0.915],
          [0.7, 0.915],
        ];
      pos.forEach(([fx, fy], i) => {
        const val = tau > ARC - 0.12 && hash(af + i) > 0.6 ? 0 : arc.rd[i][d][ci];
        FR(W * fx - rf * 0.3, H * fy - rf * 0.62, rf * 6.1, rf * 1.24, 'rgba(0,0,0,.35)');
        T(sg[i] === '-' ? '−' : '+', W * fx, H * fy, FB(rf, 700), '#fff8f0', 'left', 'middle');
        T(pad(val, 8), W * fx + rf * 0.95, H * fy, FB(rf, 700), '#fff8f0', 'left', 'middle', 0.92);
      });
    },
  };
});
