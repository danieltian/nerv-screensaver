import { state } from '../core/state.js';
import { H, W } from '../core/canvas.js';
import { chance, pick, rr } from '../core/util.js';
import { GL } from './crt.js';
import { focusPeaks } from './focus.js';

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
// 'tilt' a steep dutch angle (the BLOOD TYPE: BLUE shots), 'dash' a slow push-in on part of the monitor wall.
// Angles are in radians; the steepest shots (ev 0.9, low 0.95, mon 1.0: 52–57°) follow the owner's
// 2026-12-10 request for more oblique views. opt.yaw (test mode) pins the yaw's size; its side stays random.
export function camSet(kind, dur, opt = {}) {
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
      yaw: rr(0.22, 0.9) * sg,
      pitch: rr(-0.2, 0.2),
      roll: rr(-0.08, 0.08),
      zoom: rr(1, 1.12),
      fx: rr(0.44, 0.56),
      fy: rr(0.44, 0.56),
    });
  else if (kind === 'mon')
    Object.assign(p, {
      yaw: rr(0.32, 1) * sg,
      pitch: rr(-0.16, 0.16),
      roll: rr(-0.14, 0.14),
      zoom: rr(0.92, 1.02),
      fx: 0.5 + sg * rr(0.03, 0.07),
      fy: rr(0.46, 0.54),
    });
  else if (kind === 'tilt')
    Object.assign(p, {
      yaw: rr(0.1, 0.45) * sg,
      pitch: rr(-0.1, 0.1),
      roll: rr(0.16, 0.34) * pick([-1, 1]),
      zoom: rr(0.95, 1.06),
      fx: rr(0.45, 0.55),
      fy: rr(0.45, 0.55),
    });
  else if (kind === 'low') {
    const fy = rr(0.72, 0.82),
      z = rr(1, 1.1);
    Object.assign(p, {
      yaw: rr(0.45, 0.95) * sg,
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
      yaw: rr(0.15, 0.5) * sg,
      pitch: rr(-0.15, 0.15),
      roll: rr(-0.07, 0.07),
      zoom: rr(1.2, 1.45),
      fx: rr(0.32, 0.68),
      fy: rr(0.35, 0.65),
    });
  if (opt.yaw > 0) p.yaw = opt.yaw * sg;
  // on a portrait screen (a phone held upright) an off-axis shot is a close-up on one element of the screen (owner,
  // 2026-12-11): the series angles a camera onto a gauge, a reading or a progress bar to make it dramatic, and a
  // mild zoom on the whole tall screen only looked tilted for no reason. So the camera finds the scene's busiest
  // elements (render/focus.js), takes one, and frames it close (1.75–2.3×: about a quarter of the screen in view) with
  // a dutch angle (a roll of 11–24°) or a wide lens (the camera nearer, D 1.35–1.7, so the screen rakes away in
  // perspective), or both. Tighter framing (2.6–3.4×, D about 1) showed a tenth of the screen and pulled "way too
  // close to the UI" (owner, 2026-12-11). The frame is
  // then checked against the screen until no edge of the frame falls off it (see the loop below). The monitor wall
  // keeps its own push-in.
  if (W < H && kind !== 'dash') {
    const ar = W / H,
      z = rr(1.75, 2.3),
      dutch = chance(0.65),
      wide = !dutch || chance(0.5),
      // peaks for a 2× footprint, kept far enough from the edges for one, found in a copy of the scene made from the
      // same random state as the one on screen (so with its layout); the best one more often than not, otherwise a
      // strong runner-up
      pk = opt.id ? focusPeaks(opt.id, ar, 2, 0.24, opt.seed) : [],
      alt = pk.slice(1).filter(q => q.s >= 0.75),
      f = pk.length ? (alt.length && chance(0.4) ? pick(alt) : pk[0]) : null;
    Object.assign(p, {
      zoom: z,
      roll: dutch ? rr(0.2, 0.42) * pick([-1, 1]) : rr(-0.05, 0.05),
      yaw: (wide ? rr(0.35, 0.65) : rr(0.12, 0.35)) * sg,
      pitch: (wide ? rr(0.18, 0.45) : rr(0.04, 0.2)) * pick([-1, 1]),
      D: wide ? rr(1.35, 1.7) : 2.2,
      fx: f ? f.u : rr(0.3, 0.7),
      fy: f ? f.v : rr(0.3, 0.7),
      ox: 0,
      oy: 0,
    });
    // if the frame falls off the screen: zoom in a little (at most 10 %, so it never ends up much closer than it
    // set out), then ease the angles and the lens off, and only then move toward the middle, so the element stays
    // the subject (moving first slid the frame off it, onto empty space)
    for (let i = 0; i < 24 && !fits(p); i++) {
      if (i < 2) p.zoom *= 1.05;
      else if (i < 14) {
        p.roll *= 0.85;
        p.yaw *= 0.85;
        p.pitch *= 0.85;
        p.D += (2.2 - p.D) * 0.2;
      } else {
        p.fx += (0.5 - p.fx) * 0.1;
        p.fy += (0.5 - p.fy) * 0.1;
      }
    }
  }
  // the camera holds still for the whole shot: angle and framing are set once, never panned or pushed
  Object.assign(K, { on: 1, a: p, b: p, t0: state.now, dur: Math.max(2, dur || 12), kind });
}
// does the frame stay on the screen: every corner and edge middle of the frame lands inside the screen, and no part
// of the screen is behind or too near the camera
function fits(p) {
  const h = camH(p);
  if (!h) return false;
  return [
    [0, 0],
    [0.5, 0],
    [1, 0],
    [1, 0.5],
    [1, 1],
    [0.5, 1],
    [0, 1],
    [0, 0.5],
  ].every(([x, y]) => {
    const w = h[6] * x + h[7] * y + h[8];
    if (w <= 0) return false;
    const u = (h[0] * x + h[1] * y + h[2]) / w,
      v = (h[3] * x + h[4] * y + h[5]) / w;
    return u > 0.004 && u < 0.996 && v > 0.004 && v < 0.996;
  });
}
// The free cam's frame-to-screen homography (ui/freecam.js): a camera anywhere in front of the screen. Units are screen
// heights; the screen lies in the plane z = 0, centred on the origin, x to the right and y up, and the camera stands at
// (x, y, z) with z > 0. yaw turns it right, pitch up and roll clockwise (the picture turns the other way), in radians;
// fov is its lens across the frame's height, in degrees. Each pixel of the frame casts a ray, and the homography gives
// where the ray meets the screen's plane, in the screen's own 0–1 coordinates; its w (the third value) is the ray's
// speed toward the plane, so a pixel whose ray runs parallel to the plane or away from it gets w ≤ 0 and the CRT pass
// draws it black. Unlike camH it holds however near the camera comes and wherever it looks.
export function freeH(p) {
  const ar = W / H,
    F = 0.5 / Math.tan((p.fov * Math.PI) / 360),
    cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch),
    cr = Math.cos(p.roll),
    sr = Math.sin(p.roll),
    f = [sy * cp, sp, -cy * cp], // forward
    r0 = [cy, 0, sy], // right and up before the roll
    u0 = [-sy * sp, cp, cy * sp],
    r = r0.map((q, i) => q * cr - u0[i] * sr),
    u = u0.map((q, i) => q * cr + r0[i] * sr),
    // the ray through frame point (sx, sy) is N·(sx, sy, 1): columns ar·r, −u and F·f − ar/2·r + u/2
    N = [0, 1, 2].map(i => [ar * r[i], -u[i], F * f[i] - (ar / 2) * r[i] + u[i] / 2]),
    // a ray d meets the plane at (x − z·dx/dz, y − z·dy/dz); as screen coordinates times w = −dz:
    A = [
      [p.z / ar, 0, -p.x / ar - 0.5],
      [0, -p.z, p.y - 0.5],
      [0, 0, -1],
    ],
    h = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) h.push(A[i][0] * N[0][j] + A[i][1] * N[1][j] + A[i][2] * N[2][j]);
  // scaled by a positive number only, so w keeps its sign
  const m = Math.max(...h.map(Math.abs)) || 1;
  return h.map(q => q / m);
}
// the frame-to-screen homography for camera values p (the current shot's by default); null if part of the screen
// would be behind or too near the camera
export function camH(p = GL.cam.a) {
  // the camera stands further back from panels wider than 16:9, so at the steepest angles the near edge of an
  // ultrawide window stays well in front of the camera instead of blowing up or flipping behind it
  const ar = W / H,
    D = (p.D || 2.2) * Math.max(1, ar / (16 / 9)),
    cr = Math.cos(p.roll),
    sr = Math.sin(p.roll),
    cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch);
  let near = false;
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
      if (D + z3 < D * 0.25) near = true;
      return [0.5 + (p.ox || 0) + (x2 * s) / ar, 0.5 + (p.oy || 0) + y3 * s];
    });
  return near && p !== GL.cam.a ? null : homog(O, S);
}
// The part of the screen a frame-to-screen homography h shows: the bounding box, in the screen's 0–1 coordinates,
// of the screen points that land in the frame (widened by m frames on every side, for the CRT pass's curvature and
// its blur and glow taps), in front of the camera. The inverse of h takes a screen point to the frame as (a, b, c),
// in front where c > 0 and in the frame where 0 ≤ a/c ≤ 1 and 0 ≤ b/c ≤ 1: four half-planes, each linear in the
// screen point, that cut the screen's square down to the part in view. null when none of the screen is.
export function viewBox(h, m = 0.03) {
  const [a, b, c, d, e, f, g, k, l] = h,
    A = e * l - f * k,
    B = c * k - b * l,
    C = b * f - c * e,
    D = f * g - d * l,
    E = a * l - c * g,
    F = c * d - a * f,
    G = d * k - e * g,
    I = b * g - a * k,
    J = a * e - b * d,
    det = a * A + b * D + c * G;
  if (!det || !isFinite(det)) return null;
  // rows of the inverse: frame a, frame b, and c
  const ra = [A / det, B / det, C / det],
    rb = [D / det, E / det, F / det],
    rc = [G / det, I / det, J / det];
  let poly = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  // a + m·c ≥ 0, (1 + m)·c − a ≥ 0, and the same for b
  const cuts = [
    ra.map((q, i) => q + m * rc[i]),
    rc.map((q, i) => (1 + m) * q - ra[i]),
    rb.map((q, i) => q + m * rc[i]),
    rc.map((q, i) => (1 + m) * q - rb[i]),
  ];
  for (const L of cuts) {
    const ev = ([u, v]) => L[0] * u + L[1] * v + L[2],
      out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length],
        sp = ev(p),
        sq = ev(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    poly = out;
    if (poly.length < 3) return null;
  }
  let u0 = 1,
    v0 = 1,
    u1 = 0,
    v1 = 0;
  for (const [u, v] of poly) {
    u0 = Math.min(u0, u);
    v0 = Math.min(v0, v);
    u1 = Math.max(u1, u);
    v1 = Math.max(v1, v);
  }
  return u1 > u0 && v1 > v0 ? [u0, v0, u1, v1] : null;
}
