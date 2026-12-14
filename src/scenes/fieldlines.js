import { H, W, X } from '../core/canvas.js';
import { chance, clamp, cycle, flip, hash, lerp, mkOnce, pad, quant, ri, rr, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Field lines (v1-S12, v2-S09, v3-S09, v4-S06a): a static green-above / red-below reference grid cut by two black
// gutters, and over it a family of field lines that relax one way: smooth horizontal streams with S-bends and hooks
// near the right gutter (and a hill in the lower half) → tilting up to the right → a vertical comb pinched into an X
// at zero at the centre gutter → collapse onto that gutter, sweeping violet → blue → cyan → cream → orange → dim red.
// The lines are evenly spaced contours that never cross or close into loops (owner, 2026-12-13: ours started "with
// a bunch of curled circles", which the footage doesn't have). Each is a straight line, turned from horizontal to
// vertical, then bent by smooth maps of the plane that can't make two lines meet: twists round a few centres (the
// tangle, fading out), a pinch toward zero at the gutters, and the collapse.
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
    sg = () => (chance(0.5) ? 1 : -1),
    // per arc: a fresh tangle and fresh readouts (four readouts × 8 decades × a 5-value loop). The tangle is a few
    // twists, each turning the plane round its centre (x in W, y in H from the zero line, up) by up to `a` radians,
    // falling off over `s` (H): small ones by the right gutter make the hooks and S-bends, wide gentle ones the waves
    // and the lower half's hill. Under ~2.2 rad a line folds back once at most, never round into a curl.
    arcs = Array.from({ length: 6 }, () => ({
      tw: [
        { x: rr(0.74, 0.82), y: rr(0.14, 0.3), s: rr(0.06, 0.1), a: rr(1.7, 2.2) * sg() },
        { x: rr(0.72, 0.82), y: -rr(0.14, 0.3), s: rr(0.06, 0.1), a: rr(1.7, 2.2) * sg() },
        { x: rr(0.6, 0.72), y: rr(-0.08, 0.08), s: rr(0.09, 0.14), a: rr(0.6, 1.1) * sg() },
        { x: rr(0.35, 0.6), y: -rr(0.32, 0.45), s: rr(0.22, 0.3), a: rr(0.9, 1.3) * sg() },
        { x: rr(0.2, 0.5), y: rr(0.3, 0.45), s: rr(0.2, 0.28), a: rr(0.6, 1) * sg() },
      ],
      rd: Array.from({ length: 4 }, () =>
        Array.from({ length: 8 }, (_, d) => Array.from({ length: 5 }, () => ri(10 ** (7 - d), 10 ** (8 - d) - 1)))
      ),
    }));
  // the field lines at arc time tau, in screen px. Coordinates are worked in H units (x from the left edge, y up from
  // the zero line), so the twists turn true circles.
  //   0.15–1.85 s the tangle relaxes (the twists fade out);
  //   0.35–1.6 s the lines turn from horizontal (their values ±12 … ±82) to vertical (the comb, 12–80 %W), rising to
  //             the right as they go; line k from the bottom becomes line k from the right, so at every angle their
  //             spacing keeps its order and no two meet;
  //   0.6–1.6 s the comb is pinched toward zero at the centre gutter (an X), more weakly at the right one;
  //   1.95–2.65 s the comb collapses onto the centre gutter.
  const lines = (arc, tau) => {
    const R = W / H,
      y0 = H * 0.485,
      gx = 0.485 * R,
      g2 = 0.825 * R,
      fl = 1 - sm(clamp((tau - 0.15) / 1.7, 0, 1)),
      rp = sm(clamp((tau - 0.35) / 1.25, 0, 1)),
      ct = Math.cos((rp * Math.PI) / 2),
      st = Math.sin((rp * Math.PI) / 2),
      pk = 0.9 * sm(clamp((tau - 0.6) / 1, 0, 1)),
      pk2 = 0.5 * sm(clamp((tau - 0.7) / 0.9, 0, 1)),
      cl = 0.9 * sm(clamp((tau - 1.95) / 0.7, 0, 1)),
      L = 0.6 + R,
      NS = 420,
      p = new Path2D();
    for (let k = 0; k < NL; k++) {
      const v = (k < NL / 2 ? -82 + 10 * k : 12 + 10 * (k - NL / 2)) * 0.00465,
        ax = lerp(0.5 * R, (0.8 - (0.68 * k) / (NL - 1)) * R, rp),
        ay = lerp(v, 0, rp);
      for (let i = 0; i <= NS; i++) {
        const s = -L + (2 * L * i) / NS;
        let x = ax + s * ct,
          y = ay + s * st;
        // the tangle: each twist turns the point round its centre, by less the further away it is
        if (fl > 0)
          for (const q of arc.tw) {
            const cx = q.x * R + tau * 0.03,
              dx = x - cx,
              dy = y - q.y,
              a = q.a * fl * Math.exp(-(dx * dx + dy * dy) / (2 * q.s * q.s));
            if (a > 1e-3 || a < -1e-3) {
              const c = Math.cos(a),
                sn = Math.sin(a);
              x = cx + dx * c - dy * sn;
              y = q.y + dx * sn + dy * c;
            }
          }
        // the pinch toward zero at the gutters (x shrinks toward the gutter less than it grows: order is kept)
        let d = x - gx;
        x = gx + d * (1 - pk * Math.exp(-(d * d) / 0.02 - (y * y) / 0.035));
        d = x - g2;
        x = g2 + d * (1 - pk2 * Math.exp(-(d * d) / 0.006 - (y * y) / 0.02));
        // the collapse onto the centre gutter
        x = gx + (x - gx) * (1 - cl);
        const px = x * H,
          py = y0 - y * H;
        i ? p.lineTo(px, py) : p.moveTo(px, py);
      }
    }
    return p;
  };
  // the lines as one path, made again on each anime frame (the footage redraws them on every drawing)
  let path = null,
    pathKey = '';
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
        fade = 1 - 0.4 * clamp((tau - 2.15) / 0.65, 0, 1),
        // v3-S09: in the last frames two stills alternate on every frame, one brighter
        endFl = tau > ARC - 0.32,
        rgb = ramp(clamp(tau / 2.85, 0, 1)),
        al = fade * (endFl ? (flip(lt, 24) ? 1 : 0.55) : 1);
      once('a' + n, true, () => sfx(n ? 'relay' : 'chatter'));
      once('z' + n, tau > 1.9, () => sfx('tick'));
      const key = [n, Math.floor(lq * 24), W, H].join('|');
      if (key !== pathKey) {
        pathKey = key;
        path = lines(arc, tau);
      }
      X.save();
      X.beginPath();
      X.rect(ax + lwd, Y(97), W - ax - lwd, Y(-97) - Y(97));
      X.clip();
      X.lineWidth = Math.max(1.2, H / 520);
      X.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${al})`;
      X.stroke(path);
      X.restore();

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
