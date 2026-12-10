import { H, W, X } from '../core/canvas.js';
import { TAU, clamp, mkOnce, rr } from '../core/util.js';
import { L } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S47: a human figure lying diagonally (head top right, arms reaching left, legs to the lower left), meshed with
   curved red grid lines over rainbow bands that run in vertical stripes across the body, darker towards the
   silhouette, with solid white node dots and a fixed 6×4 grid of green crosses. Both framings are still pictures;
   the shot cuts from a close-up to the wide view with a hard wipe moving right to left (~2.6 W/s). Here the
   showing chains close-up → wide → another close-up → wide. */
// the body in units of the wide frame's height (16:9 frame: x 0–1.78): [spine points [x, y, r]], drawn in this order
const LIMBS = [
  // far leg, near leg
  [[0.96, 0.6, 0.1], [0.78, 0.7, 0.085], [0.6, 0.8, 0.065], [0.42, 0.9, 0.05], [0.25, 1.02, 0.045], [0.12, 1.1, 0.04]],
  [[1.0, 0.5, 0.115], [0.75, 0.55, 0.09], [0.5, 0.6, 0.07], [0.27, 0.66, 0.055], [0.05, 0.72, 0.05], [-0.1, 0.76, 0.045]],
  // torso, shoulders to hips
  [[1.56, 0.25, 0.14], [1.42, 0.3, 0.16], [1.26, 0.36, 0.14], [1.12, 0.43, 0.12], [0.98, 0.52, 0.13], [0.88, 0.58, 0.12]],
  // neck, head
  [[1.56, 0.25, 0.05], [1.62, 0.2, 0.045], [1.66, 0.16, 0.045]],
  [[1.63, 0.19, 0.06], [1.69, 0.12, 0.08], [1.75, 0.05, 0.07], [1.8, -0.02, 0.05]],
  // far arm, reaching left above the body
  [[1.3, 0.23, 0.06], [1.08, 0.26, 0.052], [0.86, 0.3, 0.045], [0.66, 0.35, 0.04], [0.48, 0.4, 0.035], [0.4, 0.42, 0.04]],
  // near arm, down to the lower left
  [[1.42, 0.42, 0.06], [1.26, 0.56, 0.052], [1.1, 0.68, 0.045], [0.96, 0.78, 0.04], [0.84, 0.85, 0.035], [0.79, 0.88, 0.04]],
]; // prettier-ignore
// fingers at the two hands: [base x, y, angle]
const HANDS = [
  [0.4, 0.42, Math.PI + 0.12],
  [0.79, 0.88, Math.PI - 0.35],
];
// v1-S47 band order over one period: purple, blue, cyan, green, yellow, dark red, green, blue, purple
const BANDS = ['#6a20b8', '#2038e8', '#30a8e8', '#70c420', '#a8b828', '#a01010', '#70c420', '#2038e8', '#6a20b8'];

EV('bodymesh', { tv: 1.6, eoe: 1.4, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    ph = rr(0, 1), // band phase
    per = 0.8, // band period in body units (≈ 0.45 W in the wide view)
    // node dots: [limb, u, v]
    dots = Array.from({ length: 26 }, () => [Math.floor(rr(0, LIMBS.length)), rr(0.05, 0.95), rr(-0.7, 0.7)]);
  // Catmull-Rom through the spine points
  const spine = (P, u) => {
    const n = P.length - 1,
      f = clamp(u, 0, 1) * n,
      i = Math.min(n - 1, Math.floor(f)),
      t = f - i,
      p0 = P[Math.max(0, i - 1)],
      p1 = P[i],
      p2 = P[i + 1],
      p3 = P[Math.min(n, i + 2)],
      cr = k =>
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
    return [cr(0), cr(1), cr(2)];
  };
  // render one framing: body unit → canvas px is (x - cx)·z + w/2, (y - cy)·z + h/2
  const frame = (cx, cy, zoom) => {
    const k = Math.min(1, 1600 / Math.max(1, W)),
      w = Math.max(2, Math.round(W * k)),
      h = Math.max(2, Math.round(H * k)),
      c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const o = c.getContext('2d'),
      z = Math.max(w / 1.78, h) * zoom,
      P = (x, y) => [(x - cx) * z + w / 2, (y - cy) * z + h / 2],
      bands = (() => {
        // body x where the band phase is 0, left of the canvas, then whole periods across it
        const b0 = (Math.floor((-w / 2 / z + cx) / per + ph) - ph) * per,
          x0 = (b0 - cx) * z + w / 2,
          np = Math.ceil((w - x0) / (per * z)) + 1,
          g = o.createLinearGradient(x0, 0, x0 + np * per * z, 0);
        for (let k = 0; k < np; k++)
          BANDS.forEach((c, i) => g.addColorStop(Math.min(1, (k + i / (BANDS.length - 1)) / np), c));
        return g;
      })(),
      tube = (S, u0 = 0, u1 = 1) => {
        const len = S.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]) : 0), 0),
          nu = Math.max(6, Math.round(len / 0.012)),
          nv = 14,
          G = [];
        for (let i = 0; i <= nu; i++) {
          const u = u0 + ((u1 - u0) * i) / nu,
            [x, y, r] = spine(S, u),
            a = spine(S, u + 0.01),
            b = spine(S, u - 0.01),
            l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
            nx = -(a[1] - b[1]) / l,
            ny = (a[0] - b[0]) / l,
            row = [];
          for (let j = 0; j <= nv; j++) {
            const f = -Math.PI / 2 + (j / nv) * Math.PI;
            row.push([x + nx * r * Math.sin(f), y + ny * r * Math.sin(f), Math.cos(f)]);
          }
          G.push(row);
        }
        // the rainbow bands follow body x (they scale with the framing), then a cel shade towards the edges in
        // strips along the tube
        const path = (j0, j1) => {
          o.beginPath();
          G.forEach((r, i) => (i ? o.lineTo(...P(r[j0][0], r[j0][1])) : o.moveTo(...P(r[j0][0], r[j0][1]))));
          for (let i = nu; i >= 0; i--) o.lineTo(...P(G[i][j1][0], G[i][j1][1]));
          o.closePath();
        };
        path(0, nv);
        o.fillStyle = bands;
        o.fill();
        for (let j = 0; j < nv; j++) {
          const c = (G[0][j][2] + G[0][j + 1][2]) / 2;
          path(j, j + 1);
          o.fillStyle = `rgba(0,0,0,${(0.7 * (1 - Math.pow(c, 0.6))).toFixed(3)})`;
          o.fill();
        }
        // the mesh: rings every ~3 % of the wide frame, and lengthwise lines
        o.strokeStyle = '#ff4a40';
        o.lineWidth = Math.max(0.8, z * 0.0022);
        const ring = Math.max(1, Math.round(0.045 / (len / nu)));
        for (let i = 0; i <= nu; i += ring) {
          o.beginPath();
          G[i].forEach((p, j) => (j ? o.lineTo(...P(p[0], p[1])) : o.moveTo(...P(p[0], p[1]))));
          o.stroke();
        }
        for (let j = 1; j < nv; j += 2) {
          o.beginPath();
          G.forEach((r, i) => (i ? o.lineTo(...P(r[j][0], r[j][1])) : o.moveTo(...P(r[j][0], r[j][1]))));
          o.stroke();
        }
        // the silhouette edge in red
        o.lineWidth = Math.max(1, z * 0.003);
        for (const j of [0, nv]) {
          o.beginPath();
          G.forEach((r, i) => (i ? o.lineTo(...P(r[j][0], r[j][1])) : o.moveTo(...P(r[j][0], r[j][1]))));
          o.stroke();
        }
        return G;
      };
    o.fillStyle = '#000';
    o.fillRect(0, 0, w, h);
    const grids = LIMBS.map(S => tube(S));
    HANDS.forEach(([x, y, a]) =>
      [-0.5, -0.25, 0, 0.22, 0.6].forEach((da, i) => {
        const l = i === 4 ? 0.07 : 0.1 - Math.abs(i - 2) * 0.012,
          b = a + da * 0.55;
        tube([
          [x, y, 0.012],
          [x + Math.cos(b) * l * 0.5, y + Math.sin(b) * l * 0.5, 0.01],
          [x + Math.cos(b) * l, y + Math.sin(b) * l, 0.007],
        ]);
      })
    );
    o.fillStyle = '#fff';
    dots.forEach(([li, u, v]) => {
      const G = grids[li],
        r = G[Math.round(u * (G.length - 1))],
        p = r[Math.round(((v + 1) / 2) * (r.length - 1))];
      o.beginPath();
      o.arc(...P(p[0], p[1]), Math.max(1.2, z * 0.006), 0, TAU);
      o.fill();
    });
    return c;
  };
  const wide = frame(0.89, 0.5, 1),
    shots = [frame(rr(1.05, 1.25), rr(0.3, 0.4), rr(2, 2.3)), wide, frame(rr(0.55, 0.8), rr(0.6, 0.72), 2.1), wide],
    HOLD = 2.4,
    WIPE = 22 / 60;
  return {
    dur: 11,
    draw(lt) {
      once('c', true, () => sfx('chatter'));
      const i = Math.floor(lt / (HOLD + WIPE)),
        t = lt - i * (HOLD + WIPE),
        cur = shots[i % shots.length],
        nxt = shots[(i + 1) % shots.length];
      X.imageSmoothingEnabled = true;
      X.drawImage(cur, 0, 0, W, H);
      // the hard wipe edge moves right to left on video, revealing the next framing
      if (t > HOLD) {
        once('w' + i, true, () => sfx('relay'));
        const e = Math.round(W * (1 - clamp((t - HOLD) / WIPE, 0, 1))),
          sx = (e / W) * cur.width;
        if (e < W) X.drawImage(nxt, sx, 0, nxt.width - sx, nxt.height, e, 0, W - e, H);
      }
      // the fixed cross grid: 6 columns × 4 rows
      X.strokeStyle = '#80ff80';
      X.lineWidth = Math.max(1.5, W * 0.002);
      const cs = Math.min(W, H) * 0.028;
      for (let c = 0; c < 6; c++)
        for (let r = 0; r < 4; r++) {
          const x = W * (0.078 + c * 0.178),
            y = H * (0.18 + r * 0.237);
          L(x - cs, y, x + cs, y);
          L(x, y - cs, x, y + cs);
        }
    },
  };
});
