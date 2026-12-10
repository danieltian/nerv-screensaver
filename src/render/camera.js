import { state } from '../core/state.js';
import { H, W } from '../core/canvas.js';
import { pick, rr } from '../core/util.js';
import { GL } from './crt.js';

// 4-point homography: maps points P[i] onto Q[i]
function homog(P, Q) {
  const A = [],
    b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = P[i],
      [u, w] = Q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -w * x, -w * y]);
    b.push(w);
  }
  for (let c = 0; c < 8; c++) {
    let pv = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[pv][c])) pv = r;
    [A[c], A[pv]] = [A[pv], A[c]];
    [b[c], b[pv]] = [b[pv], b[c]];
    const dg = A[c][c] || 1e-9;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / dg;
      if (!f) continue;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = b.map((q, i) => q / A[i][i]);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}
// camera kinds: 'ev' an angled close-up of a full screen, 'mon' the whole monitor at an angle with its bezel,
// 'tilt' a steep dutch angle (the BLOOD TYPE: BLUE shots), 'dash' a slow push-in on part of the monitor wall
export function camSet(kind, dur) {
  const K = GL.cam;
  if (!kind || !GL.on) {
    K.on = 0;
    return;
  }
  const sg = pick([-1, 1]),
    p = { yaw: 0, pitch: 0, roll: 0, zoom: 1, fx: 0.5, fy: 0.5, D: 2.2, ox: 0, oy: 0 };
  // framing stays wide: most of the panel remains in shot, as in the 1995 footage
  if (kind === 'ev')
    Object.assign(p, {
      yaw: rr(0.22, 0.42) * sg,
      pitch: rr(-0.15, 0.15),
      roll: rr(-0.08, 0.08),
      zoom: rr(1, 1.12),
      fx: rr(0.44, 0.56),
      fy: rr(0.44, 0.56),
    });
  else if (kind === 'mon')
    Object.assign(p, {
      yaw: rr(0.32, 0.5) * sg,
      pitch: rr(-0.12, 0.12),
      roll: rr(-0.14, 0.14),
      zoom: rr(0.92, 1.02),
      fx: 0.5 + sg * rr(0.03, 0.07),
      fy: rr(0.46, 0.54),
    });
  else if (kind === 'tilt')
    Object.assign(p, {
      yaw: rr(0.1, 0.25) * sg,
      pitch: rr(-0.1, 0.1),
      roll: rr(0.16, 0.3) * pick([-1, 1]),
      zoom: rr(0.95, 1.06),
      fx: rr(0.45, 0.55),
      fy: rr(0.45, 0.55),
    });
  else if (kind === 'low') {
    const fy = rr(0.72, 0.82),
      z = rr(1, 1.1);
    Object.assign(p, {
      yaw: rr(0.45, 0.62) * sg,
      pitch: 0,
      roll: rr(-0.03, 0.03),
      zoom: z,
      fx: 0.5,
      fy,
      oy: (fy - 0.5) * z * 0.9,
      D: rr(1.3, 1.6),
    });
  } else
    Object.assign(p, {
      yaw: rr(0.15, 0.3) * sg,
      pitch: rr(-0.15, 0.15),
      roll: rr(-0.07, 0.07),
      zoom: rr(1.2, 1.45),
      fx: rr(0.32, 0.68),
      fy: rr(0.35, 0.65),
    });
  // the camera holds still for the whole shot: angle and framing are set once, never panned or pushed
  Object.assign(K, { on: 1, a: p, b: p, t0: state.now, dur: Math.max(2, dur || 12), kind });
}
export function camH() {
  const K = GL.cam,
    p = K.a;
  const ar = W / H,
    D = p.D || 2.2,
    cr = Math.cos(p.roll),
    sr = Math.sin(p.roll),
    cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch);
  const S = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    O = S.map(([u, w]) => {
      const x = (u - p.fx) * ar,
        y = w - p.fy,
        x1 = x * cr - y * sr,
        y1 = x * sr + y * cr,
        x2 = x1 * cy,
        z2 = x1 * sy,
        y3 = y1 * cp - z2 * sp,
        z3 = y1 * sp + z2 * cp,
        s = (p.zoom * D) / (D + z3);
      return [0.5 + (p.ox || 0) + (x2 * s) / ar, 0.5 + (p.oy || 0) + y3 * s];
    });
  return homog(O, S);
}
