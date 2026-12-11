import { H, W, X } from '../core/canvas.js';
import { chance, clamp, hash, mkOnce, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { flickered, FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// geometry, in fractions of the screen: a top line (the dashed LEVEL axis) and a right line (the receding scale)
// meet at a vanishing point beyond the upper right corner. f is the distance from it, 1 = the nearest slab edge.
const VP = [1.052, -0.22],
  T1 = [0.05, 0.39],
  B1 = [0.733, 1.598],
  at = (P, f) => [(VP[0] + (P[0] - VP[0]) * f) * W, (VP[1] + (P[1] - VP[1]) * f) * H],
  edge = k => 1 / (1 + 0.22 * k); // slab boundaries, evenly spaced in depth

// v1-S45, v4-S06b–S07: a perspective wall of mint slabs receding to the upper right under a dashed orange LEVEL
// axis. The lit run's front edge jumps like a VU meter: every field (v1) or every 1–2 anime frames (v4), in bursts
// that swell and shrink every ≈0.3 s. Everything else is static.
EV('levelwall', { tv: 1.5, eoe: 1.1, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    sd = rr(0, 99),
    field = chance(0.5), // v1 jumps every 1/60 s; v4 every 1–2 anime frames
    dur = rr(8.5, 10),
    // burst targets: a new one every 0.25–0.35 s; the range opens up as the scene goes on
    bursts = [];
  for (let t = 0.32, i = 0; t < dur; t += rr(0.25, 0.35), i++) {
    // swell and shrink in turn; the swells reach further as the scene goes on
    const k = clamp(t / (dur * 0.55), 0, 1),
      q = hash(t * 13.7 + sd);
    bursts.push({ t, c: i % 2 ? Math.round(6 - k * 6 + q * 1.5) : Math.round(7 - q * 2) });
  }
  // front-edge index for one time step: 0 = widest run (≈12 slabs lit), 7 = a narrow wedge
  function level(lt) {
    const n = field ? Math.floor(lt * 60) : Math.floor(lt * 24);
    if (n < (field ? 4 : 2)) return 7; // the first frames sit at the lowest level
    // v4 holds a level for 1 or 2 anime frames
    const m = !field && hash(n * 0.91 + sd) < 0.4 ? n - 1 : n,
      tm = field ? m / 60 : m / 24;
    if (tm < 0.32) return 7 - Math.floor(hash(m * 1.3 + sd) * 2); // random walk ±1 at first
    let c = 7;
    for (const b of bursts) if (tm >= b.t) c = b.c;
    return clamp(c + Math.round((hash(m * 2.71 + sd) - 0.5) * 4.4), 0, 8);
  }
  return flickered({
    dur,
    cam: null,
    draw(lt) {
      const rb = E.id === 'rb',
        mint = rb ? '#5cf0ff' : field ? '#58faa4' : '#4ef8a0',
        or = '#e08030',
        red = '#d04020',
        j = level(lt);
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('stat'));
      const bi = bursts.findIndex(b => b.t > lt);
      once('b' + bi, bi > 0, () => chatS('blip', 1500 + (7 - j) * 180));
      // the lit run: everything from the front edge back to the vanishing point
      const f0 = edge(j),
        a = at(T1, f0),
        b = at(B1, f0);
      X.beginPath();
      X.moveTo(a[0], a[1]);
      X.lineTo(VP[0] * W, VP[1] * H);
      X.lineTo(b[0], b[1]);
      X.closePath();
      X.fillStyle = mint;
      X.fill();
      // thin black gaps between the slabs, thinning with distance
      X.strokeStyle = '#000';
      for (let k = j + 1; k < 70; k++) {
        const f = edge(k),
          p = at(T1, f),
          q = at(B1, f);
        X.lineWidth = Math.max(1, W * 0.0065 * f);
        X.beginPath();
        X.moveTo(p[0], p[1]);
        X.lineTo(q[0], q[1]);
        X.stroke();
      }
      // dashed orange LEVEL axis along the top line, the dashes foreshortened toward the vanishing point
      X.strokeStyle = or;
      for (let m = -2; m < 120; m += 2) {
        const p = at(T1, 1 / (1 + 0.11 * m)),
          q = at(T1, 1 / (1 + 0.11 * (m + 1.15)));
        X.lineWidth = Math.max(1, (H * 0.005) / (1 + 0.11 * m));
        X.beginPath();
        X.moveTo(p[0], p[1]);
        X.lineTo(q[0], q[1]);
        X.stroke();
      }
      // LEVEL posts and tags, ≈2.5 slabs apart; the nearest one is the largest
      for (let m = 0; m < 6; m++) {
        const f = 1 / (1.18 + 0.545 * m),
          p = at(T1, f),
          s = f * H;
        X.lineWidth = Math.max(1, s * 0.006);
        X.beginPath();
        X.moveTo(p[0] - s * 0.012, p[1] - s * 0.13);
        X.lineTo(p[0] + s * 0.03, p[1] + s * 0.06);
        X.stroke();
        X.save();
        X.translate(p[0] - s * 0.02, p[1] - s * 0.08);
        X.rotate(-0.33);
        T('LEVEL', 0, 0, FB(s * 0.042, 700), red, 'right', 'middle');
        T(String(3 - m).padStart(2, '0') + '+', s * 0.035, -s * 0.004, FB(s * 0.06, 800), red, 'left', 'middle', 0.8);
        X.restore();
      }
      // receding scale beside the right edge of the run: +1, ±0, -1, -2 …
      for (let k = 1; k < 26; k++) {
        const f = edge(k),
          q = at(B1, f),
          s = f * H,
          y = q[1];
        if (q[1] > H * 1.05) continue;
        const x = q[0];
        X.lineWidth = Math.max(1, s * 0.005);
        X.strokeStyle = red;
        X.beginPath();
        X.moveTo(x + s * 0.015, y + s * 0.008);
        X.lineTo(x + s * 0.04, y - s * 0.008);
        X.stroke();
        const v = 3 - k;
        T(v > 0 ? '+' + v : v === 0 ? '±0' : String(v), x + s * 0.05, y, FB(s * 0.048, 800), red, 'left', 'middle');
      }
    },
  });
});
