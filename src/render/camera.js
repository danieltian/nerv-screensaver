import { H, W } from '../core/canvas.js';

/* The free cam's geometry (ui/freecam.js): the homography from its frame to the screen, and the part of the screen it
   shows. The scenes' own off-angle shots (angled close-ups, the monitor with its bezel, dutch angles, the monitor
   wall's push-ins, the portrait close-ups that framed one element) were removed (owner, 2026-12-12: "Remove the
   off-axis camera for each scene"): the scenes are always shot straight on, and only the free cam moves. */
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
