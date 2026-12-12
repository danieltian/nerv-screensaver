import { H, W, X } from '../core/canvas.js';
import { TAU, clamp, mkOnce, rr } from '../core/util.js';
import { L } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S47: a human figure lying diagonally (head top right, arms reaching left, legs to the lower left), meshed with
   curved red grid lines over rainbow bands that run in vertical stripes across the body, darker towards the
   silhouette, with small pale ring markers on mesh nodes and a fixed 6×4 grid of green crosses. Both framings are
   still pictures; the shot cuts from a close-up to the wide view with a hard wipe moving right to left (~2.6 W/s).
   Here the showing chains close-up → wide → another close-up → wide.

   The figure is a 3D model, 7.5 heads tall: a torso-and-neck, a head, two arms (shoulder dome to knuckles, with
   fingers and a thumb), two legs and two feet, each lofted from cross-section rings (superellipses with separate
   front and back depths) whose radii follow smooth profiles along a curved spine, closed with domes where they
   would show. It is posed (arms and legs a little apart), laid diagonally, tipped so the feet recede (the rings bow
   towards the feet as in the footage) and projected orthographically. Each quad keeps only what faces the viewer
   and lies outside the other parts (both tests interpolated along its edges), so silhouettes follow the smooth
   contour and joints meet along their true intersection. The mesh is built and depth-sorted once per page; each
   framing is painted once at setup, quad by quad from back to front, and the show only blits it. */

const deg = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = a => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

// smooth, overshoot-free interpolation through keys [[s, v1, v2, …], …] (s ascending): cubic Hermite with
// harmonic-mean slopes (Fritsch–Butland), so radii never bulge past their keys
const herm = (K, s) => {
  const n = K.length - 1;
  if (s <= K[0][0]) return K[0].slice(1);
  if (s >= K[n][0]) return K[n].slice(1);
  let i = 0;
  while (s > K[i + 1][0]) i++;
  const A = K[i],
    B = K[i + 1],
    h = B[0] - A[0],
    t = (s - A[0]) / h,
    sec = (k, j) => (K[k + 1][j] - K[k][j]) / (K[k + 1][0] - K[k][0]),
    slope = (k, j) => {
      if (k === 0) return sec(0, j);
      if (k === n) return sec(n - 1, j);
      const d0 = sec(k - 1, j),
        d1 = sec(k, j);
      return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    };
  return A.slice(1).map((_, m) => {
    const j = m + 1;
    return (
      (2 * t ** 3 - 3 * t * t + 1) * A[j] +
      (t ** 3 - 2 * t * t + t) * h * slope(i, j) +
      (-2 * t ** 3 + 3 * t * t) * B[j] +
      (t ** 3 - t * t) * h * slope(i + 1, j)
    );
  });
};

// ── the figure, standing: x to the figure's left, y up from the soles, z forward; 1 unit = 1 head (7.5 tall)
// profiles: [s along the part's spine (heads), half-width, front depth, back depth, squareness (2 = ellipse)]
const TORSO = [
  [0.18, 0.46, 0.27, 0.33, 2.2], // crotch (y 3.6), tucked between the thighs
  [0.43, 0.66, 0.33, 0.44, 2.4], // seat
  [0.68, 0.73, 0.35, 0.43, 2.5], // hips, widest
  [0.98, 0.66, 0.35, 0.36, 2.3],
  [1.33, 0.51, 0.32, 0.3, 2.2], // waist
  [1.68, 0.58, 0.36, 0.34, 2.2],
  [2.03, 0.6, 0.38, 0.37, 2.3], // bust
  [2.33, 0.62, 0.38, 0.38, 2.5],
  [2.6, 0.62, 0.33, 0.36, 2.7], // armpits
  [2.8, 0.55, 0.25, 0.3, 2.6], // top of the shoulders
  [2.94, 0.3, 0.19, 0.22, 2], // base of the neck
  [3.08, 0.21, 0.19, 0.2, 2],
  [3.38, 0.19, 0.18, 0.19, 2], // under the jaw, inside the head
]; // prettier-ignore
const HEAD = [
  [0.12, 0.14, 0.12, 0.14, 2], // chin
  [0.3, 0.24, 0.22, 0.26, 2.1], // jaw
  [0.55, 0.29, 0.3, 0.36, 2.2], // cheekbones, ears
  [0.8, 0.31, 0.31, 0.39, 2.2], // temples
  [0.95, 0.27, 0.26, 0.33, 2.1],
]; // prettier-ignore
const ARM = [
  [0.2, 0.19, 0.19, 0.19, 2], // shoulder joint, under the deltoid dome
  [0.45, 0.19, 0.18, 0.18, 2], // deltoid
  [0.75, 0.16, 0.16, 0.16, 2],
  [1.1, 0.15, 0.16, 0.15, 2], // biceps
  [1.5, 0.13, 0.12, 0.13, 2],
  [1.65, 0.125, 0.115, 0.12, 2], // elbow
  [1.95, 0.15, 0.13, 0.13, 2], // forearm
  [2.35, 0.12, 0.1, 0.1, 2],
  [2.75, 0.095, 0.065, 0.065, 2.2],
  [2.85, 0.1, 0.06, 0.06, 2.4], // wrist
  [3.0, 0.16, 0.07, 0.06, 2.8], // palm
  [3.2, 0.18, 0.065, 0.055, 3],
  [3.27, 0.175, 0.055, 0.05, 3], // knuckles
]; // prettier-ignore
const LEG = [
  [0.3, 0.37, 0.36, 0.38, 2.2], // hip joint, under the dome that fills the hip
  [0.65, 0.35, 0.34, 0.35, 2.1],
  [1.15, 0.3, 0.29, 0.29, 2], // thigh
  [1.7, 0.24, 0.23, 0.22, 2],
  [2.15, 0.19, 0.2, 0.18, 2],
  [2.32, 0.18, 0.2, 0.17, 2.2], // knee
  [2.6, 0.17, 0.15, 0.19, 2],
  [2.95, 0.19, 0.15, 0.24, 2], // calf
  [3.4, 0.15, 0.13, 0.17, 2],
  [3.85, 0.1, 0.1, 0.11, 2],
  [4.05, 0.1, 0.1, 0.1, 2], // ankle
]; // prettier-ignore
const FOOT = [
  [0.1, 0.1, 0.14, 0.06, 2.2], // heel
  [0.35, 0.13, 0.15, 0.06, 2.4],
  [0.65, 0.16, 0.09, 0.05, 2.6], // ball
  [0.9, 0.15, 0.06, 0.04, 2.6], // toes
]; // prettier-ignore

// a direction `ang` from straight down towards the figure's left (+x), tipped forward by `fw`
const down = (ang, fw = 0) => unit([Math.sin(ang), -Math.cos(ang), fw]);
// the axes of a ring with tangent T: [T, N1 sideways, N2 the front direction made square to T]
const frameAt = (T, fr = [0, 0, 1]) => {
  const N2 = unit(sub(fr, mul(T, dot(fr, T))));
  return [T, cross(N2, T), N2];
};

// the posed figure as a list of parts: { sp spine points, pr profile, nv segments around, cap [start, end] dome
// lengths, fr front reference, bump extra front depth, dots: may carry node markers, tip: a marker at its end }
const figure = () => {
  const P = [];
  P.push({
    sp: [[0, 3.42, 0], [0, 3.9, -0.02], [0, 4.6, 0], [0, 5.3, 0.02], [0, 6, -0.02], [0, 6.4, -0.04], [0, 6.8, 0]],
    pr: TORSO,
    nv: 36,
    cap: [0.18, 0],
    // a slight bust
    bump: (s, u) => 0.07 * Math.exp(-(((Math.abs(u) - 0.3) / 0.15) ** 2) - ((s - 2.02) / 0.2) ** 2),
    dots: 1,
  }); // prettier-ignore
  P.push({ sp: [[0, 6.45, 0.13], [0, 6.7, 0.07], [0, 7, 0], [0, 7.52, -0.03]], pr: HEAD, nv: 28, cap: [0.12, 0.24] }); // prettier-ignore
  // arms: side +1 is the figure's left (the near arm, lower on screen), −1 its right (the far arm)
  for (const side of [1, -1]) {
    const ab = (side > 0 ? 9 : 8) * deg,
      J = [side * 0.64, 6.0, -0.03],
      d1 = down(side * ab, 0.04),
      E = add(J, mul(d1, 1.45)),
      d2 = down(side * (ab + 4 * deg), 0.16),
      Wr = add(E, mul(d2, 1.2)),
      d3 = down(side * (ab + 7 * deg), 0.08),
      K = add(Wr, mul(d3, 0.42));
    P.push({
      sp: [add(J, mul(d1, -0.2)), J, add(J, mul(d1, 0.7)), E, add(E, mul(d2, 0.6)), Wr, add(Wr, mul(d3, 0.2)), K],
      pr: ARM,
      nv: 16,
      cap: [0.2, 0.06],
      dots: 1,
    });
    // fingers fan out from the knuckles; the thumb sits on the side towards the body
    const [T, N1, N2] = frameAt(d3);
    [
      [-0.12, 0.33, -10],
      [-0.04, 0.37, -3],
      [0.04, 0.35, 4],
      [0.12, 0.28, 11],
    ].forEach(([o, l, a]) => {
      const b = add(K, add(mul(N1, -side * o), mul(T, -0.07))),
        d = unit(add(mul(T, Math.cos(a * deg)), mul(N1, -side * Math.sin(a * deg)))),
        curl = mul(N2, -0.05);
      P.push({
        sp: [b, add(b, mul(d, (l + 0.07) / 2)), add(add(b, mul(d, l + 0.07)), curl)],
        pr: [[0, 0.045, 0.04, 0.04, 2], [l + 0.07, 0.032, 0.028, 0.028, 2]], // prettier-ignore
        nv: 8,
        cap: [0.04, 0.035],
        tip: 1,
      });
    });
    const tb = add(Wr, add(mul(T, 0.1), mul(N1, -side * 0.08))),
      td = unit(add(mul(T, 0.75), mul(N1, -side * 0.66))),
      tm = add(tb, mul(td, 0.2));
    P.push({
      sp: [tb, tm, add(tm, mul(unit(add(mul(td, 1), mul(T, 0.6))), 0.2))],
      pr: [[0, 0.065, 0.055, 0.05, 2], [0.4, 0.04, 0.035, 0.035, 2]], // prettier-ignore
      nv: 8,
      cap: [0.06, 0.04],
      tip: 1,
    });
  }
  // legs: both a little apart, the far one more
  for (const side of [1, -1]) {
    const ab = (side > 0 ? 2 : 11) * deg,
      Hj = [side * 0.36, 4.0, 0],
      d1 = down(side * ab, 0.02),
      Kn = add(Hj, mul(d1, 2.0)),
      d2 = down(side * (ab - 1 * deg), -0.05),
      A = add(Kn, mul(d2, 1.75));
    P.push({
      sp: [add(Hj, mul(d1, -0.3)), Hj, add(Hj, mul(d1, 0.9)), Kn, add(Kn, mul(d2, 0.8)), A, add(A, mul(d2, 0.1))],
      pr: LEG,
      nv: 22,
      cap: [0.3, 0.12],
      dots: 1,
    });
    // the foot, heel to toes, turned out a little; its cross-sections are measured from the sole up
    const fd = unit([side * 0.17, -0.05, 1]),
      heel = add(A, [0, -0.13, -0.12]);
    P.push({
      sp: [heel, add(A, add([0, -0.18, 0], mul(fd, 0.2))), add(A, add([0, -0.22, 0], mul(fd, 0.86)))],
      pr: FOOT,
      nv: 14,
      cap: [0.1, 0.1],
      fr: [0, 1, 0],
    });
  }
  return P;
};

const DQ = 0.1; // ring spacing in heads; mesh rings are every other ring, mesh lines every other segment around
// loft one part into rings of 3D points
const loft = ({ sp, pr, nv, cap = [0, 0], fr = [0, 0, 1], bump }) => {
  let len = 0;
  const SK = sp.map((p, i) => [i ? (len += Math.hypot(...sub(p, sp[i - 1]))) : 0, ...p]),
    n = Math.max(2, 2 * Math.round(len / DQ / 2)),
    st = Array.from({ length: n + 1 }, (_, k) => [(k * len) / n, k % 2 === 0]);
  // extra rings round off the end domes
  cap.forEach((c, e) => {
    if (c > 0)
      for (let k = 1; k < 4; k++) {
        const d = c * (1 - Math.cos((k * Math.PI) / 8));
        st.push([e ? len - d : d, false]);
      }
  });
  st.sort((a, b) => a[0] - b[0]);
  const dome = s => {
    let f = 1;
    if (cap[0] > 0 && s < cap[0]) f = Math.sqrt(Math.max(0, 1 - (1 - s / cap[0]) ** 2));
    if (cap[1] > 0 && s > len - cap[1]) f = Math.min(f, Math.sqrt(Math.max(0, 1 - (1 - (len - s) / cap[1]) ** 2)));
    return f;
  };
  return st.map(([s, mesh]) => {
    const C = herm(SK, s),
      [T, N1, N2] = frameAt(unit(sub(herm(SK, Math.min(len, s + 0.02)), herm(SK, Math.max(0, s - 0.02)))), fr),
      [a, bf, bb, e] = herm(pr, s),
      d = dome(s),
      q = 2 / e,
      pts = [];
    for (let j = 0; j < nv; j++) {
      const th = (j / nv) * TAU,
        c = Math.cos(th),
        sn = Math.sin(th),
        u = a * d * Math.sign(c) * Math.abs(c) ** q;
      let v = (sn > 0 ? bf : bb) * d * Math.sign(sn) * Math.abs(sn) ** q;
      if (bump && sn > 0) v += d * sn * bump(s, u);
      pts.push(add(C, add(mul(N1, u), mul(N2, v))));
    }
    return { mesh, r: Math.max(a, bf, bb) * d, C, T, N1, N2, sec: [a * d, bf * d, bb * d, e], pts };
  });
};

// how far a point lies outside a lofted part, in units of its local radius (< 0: inside). The ring planes on
// either side of the point bracket it; between them the cross-section is interpolated
const outside = (part, p) => {
  const { G, lo, hi } = part;
  if (p[0] < lo[0] || p[1] < lo[1] || p[2] < lo[2] || p[0] > hi[0] || p[1] > hi[1] || p[2] > hi[2]) return 1;
  let g = 1;
  for (let i = 0; i + 1 < G.length; i++) {
    const A = G[i],
      B = G[i + 1],
      t0 = dot(sub(p, A.C), A.T),
      t1 = dot(sub(p, B.C), B.T);
    if (t0 < 0 || t1 > 0 || t0 === t1) continue;
    const w = t0 / (t0 - t1),
      lerp = (a, b) => add(mul(a, 1 - w), mul(b, w)),
      [a, bf, bb, e] = A.sec.map((v, k) => v * (1 - w) + B.sec[k] * w),
      d = sub(p, lerp(A.C, B.C)),
      u = dot(d, unit(lerp(A.N1, B.N1))),
      v = dot(d, unit(lerp(A.N2, B.N2))),
      b = v > 0 ? bf : bb;
    if (a > 1e-4 && b > 1e-4) g = Math.min(g, (Math.abs(u / a) ** e + Math.abs(v / b) ** e) ** (1 / e) - 1);
  }
  return g;
};

// clipping on a field of the vertices { x, y, z depth, f facing, g outside }, linear along the edges: keep where
// it is ≥ 0. New polygon points are flagged cut 1 (leaving) or 2 (entering)
const mix = (A, B, t, cut = 0) => ({
  x: A.x + (B.x - A.x) * t,
  y: A.y + (B.y - A.y) * t,
  z: A.z + (B.z - A.z) * t,
  f: A.f + (B.f - A.f) * t,
  g: A.g + (B.g - A.g) * t,
  cut,
});
const clipPoly = (P, k) => {
  const out = [];
  P.forEach((A, i) => {
    const B = P[(i + 1) % P.length];
    if (A[k] >= 0) out.push(A);
    if (A[k] >= 0 !== B[k] >= 0) out.push(mix(A, B, A[k] / (A[k] - B[k]), A[k] >= 0 ? 1 : 2));
  });
  return out;
};
const clipSeg = (S, k) => {
  if (!S) return null;
  const [A, B] = S;
  if (A[k] < 0 && B[k] < 0) return null;
  if (A[k] >= 0 && B[k] >= 0) return S;
  const m = mix(A, B, A[k] / (A[k] - B[k]));
  return A[k] >= 0 ? [A, m] : [m, B];
};

// the camera: the figure's pelvis at (OX, OY) in the wide frame (units of its height, x 0–1.78), HU frame units
// per head; rolled a little about its long axis, its feet tipped away from the viewer, laid diagonally
const HU = 0.3,
  OX = 1.0,
  OY = 0.53,
  AT = [0, 4.0, 0],
  ROLL = -6 * deg,
  PITCH = 20 * deg,
  TURN = -64 * deg;
// body axes → camera axes (x right, y up, z towards the viewer)
const rot = ([x, y, z]) => {
  [x, z] = [x * Math.cos(ROLL) + z * Math.sin(ROLL), -x * Math.sin(ROLL) + z * Math.cos(ROLL)];
  [y, z] = [y * Math.cos(PITCH) - z * Math.sin(PITCH), y * Math.sin(PITCH) + z * Math.cos(PITCH)];
  return [x * Math.cos(TURN) - y * Math.sin(TURN), x * Math.sin(TURN) + y * Math.cos(TURN), z];
};

// the painting list, depth-sorted once: quads { z, poly, segs (mesh lines), g (shade), b (bounds) } and outline
// pieces { z, line, b }; plus node-marker candidates and fingertips { x, y, z }. All in wide-frame units
let MESH = null;
const mesh = () => {
  if (MESH) return MESH;
  const items = [],
    cand = [],
    tips = [],
    parts = figure().map(p => ({ ...p, G: loft(p) })),
    bounds = pts => [0, 1, 2].map(k => pts.reduce((m, p) => Math.min(m, p[k]), Infinity)),
    seg = (A, B) => [A.x, A.y, B.x, B.y];
  parts.forEach(P => {
    const pts = P.G.flatMap(r => r.pts);
    P.lo = bounds(pts);
    P.hi = bounds(pts.map(p => mul(p, -1))).map(v => -v);
  });
  for (const part of parts) {
    const { G, nv } = part,
      nr = G.length,
      others = parts.filter(o => o !== part);
    if (part.tip) {
      const [x, y, z] = rot(sub(G[nr - 3].C, AT));
      tips.push({ x: OX + HU * x, y: OY - HU * y, z: HU * z });
    }
    // per vertex: frame position, depth, facing (> 0 looks at the viewer) and how far outside every other part
    // it lies (< 0: buried inside one, so never seen)
    const V = G.map((ring, i) =>
      ring.pts.map((p, j) => {
        const du = sub(G[Math.min(nr - 1, i + 1)].pts[j], G[Math.max(0, i - 1)].pts[j]),
          dv = sub(ring.pts[(j + 1) % nv], ring.pts[(j + nv - 1) % nv]),
          out = sub(p, ring.C);
        let nm = cross(dv, du);
        if (Math.hypot(...nm) < 1e-9) nm = Math.hypot(...out) > 1e-6 ? out : mul(ring.T, i ? 1 : -1);
        else if (dot(nm, out) < 0) nm = mul(nm, -1);
        const [x, y, z] = rot(sub(p, AT));
        return {
          x: OX + HU * x,
          y: OY - HU * y,
          z: HU * z,
          f: rot(unit(nm))[2],
          // a part reaches a little into the one it joins, so the two leave no gap along the seam
          g: others.reduce((m, o) => Math.min(m, outside(o, p)), 1) + 0.025,
          cut: 0,
        };
      })
    );
    // quad depths, for placing the outline just after its neighbourhood
    const Z = V.slice(1).map((r, i) => r.map((_, j) => {
      const j1 = (j + 1) % nv;
      return (V[i][j].z + V[i][j1].z + V[i + 1][j1].z + V[i + 1][j].z) / 4;
    })); // prettier-ignore
    for (let i = 0; i + 1 < nr; i++)
      for (let j = 0; j < nv; j++) {
        const j1 = (j + 1) % nv,
          Q = [V[i][j], V[i][j1], V[i + 1][j1], V[i + 1][j]];
        if (Q.every(q => q.f < 0) || Q.every(q => q.g < 0)) continue;
        // keep the part of the quad that faces the viewer (facing interpolated along the edges), so the
        // silhouette follows the smooth contour instead of the quads' staircase; then cut away what is buried in
        // another part, so the joints meet along their true intersection
        const pf = clipPoly(Q, 'f'),
          poly = clipPoly(pf, 'g');
        if (poly.length < 3) continue;
        const segs = [],
          edge = (A, B) => {
            const s = clipSeg(clipSeg([A, B], 'f'), 'g');
            if (s) segs.push(seg(...s));
          };
        if (G[i].mesh) edge(Q[0], Q[1]);
        if (G[i + 1].mesh) edge(Q[3], Q[2]);
        if (j % 2 === 0) edge(Q[0], Q[3]);
        if (j1 % 2 === 0) edge(Q[1], Q[2]);
        const f = Math.max(0, (Q[0].f + Q[1].f + Q[2].f + Q[3].f) / 4),
          g = Math.round(255 * (1 - 0.72 * (1 - Math.pow(f, 0.6)))),
          xs = poly.map(p => p.x),
          ys = poly.map(p => p.y);
        items.push({
          z: (Q[0].z + Q[1].z + Q[2].z + Q[3].z) / 4,
          poly: poly.map(p => [p.x, p.y]),
          segs,
          g: `rgb(${g},${g},${g})`,
          b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        });
        // the outline: where the visible part ends inside the quad. It is painted just after the quads of its own
        // part around it, so they do not cover it, and before anything nearer
        pf.forEach((A, k) => {
          const B = pf[(k + 1) % pf.length],
            s = A.cut === 1 && B.cut === 2 && clipSeg([A, B], 'g');
          let zn = -Infinity;
          if (s)
            for (let a = Math.max(0, i - 1); a <= Math.min(nr - 2, i + 1); a++)
              for (let b = -2; b <= 2; b++) zn = Math.max(zn, Z[a][(j + b + nv) % nv]);
          if (s)
            items.push({
              z: zn + 1e-5,
              line: seg(...s),
              b: [Math.min(A.x, B.x), Math.min(A.y, B.y), Math.max(A.x, B.x), Math.max(A.y, B.y)],
            });
        });
        const v = V[i][j];
        if (part.dots && G[i].mesh && j % 2 === 0 && v.f > 0.35 && v.g > 0.1 && G[i].r > 0.12) cand.push(v);
      }
  }
  items.sort((a, b) => a.z - b.z);
  return (MESH = { items, cand, tips });
};

// is the vertex hidden by a quad clearly in front of it?
const hidden = (items, { x, y, z }) =>
  items.some(it => {
    if (!it.poly || it.z < z + 0.03 || x < it.b[0] || x > it.b[2] || y < it.b[1] || y > it.b[3]) return false;
    const p = it.poly;
    let s = 0;
    for (let k = 0; k < p.length; k++) {
      const A = p[k],
        B = p[(k + 1) % p.length],
        c = (B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0]);
      if (c && s && Math.sign(c) !== s) return false;
      if (c) s = Math.sign(c);
    }
    return true;
  });

// v1-S47 band order over one period: purple, blue, cyan, green, yellow, dark red, green, blue, purple
const BANDS = ['#6a20b8', '#2038e8', '#30a8e8', '#70c420', '#a8b828', '#a01010', '#70c420', '#2038e8', '#6a20b8'];

EV('bodymesh', { tv: 1.6, eoe: 1.4, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    ph = rr(0, 1), // band phase
    per = 0.8, // band period in frame units (≈ 0.45 W in the wide view)
    { items, cand, tips } = mesh(),
    // node markers on about 26 visible mesh nodes, and on the fingertips as in the footage
    dots = [];
  for (let k = 0; k < 400 && dots.length < 26 && cand.length; k++) {
    const p = cand[Math.floor(rr(0, cand.length))];
    if (!dots.includes(p) && !hidden(items, p)) dots.push(p);
  }
  dots.push(...tips.filter(p => !hidden(items, p)));
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  /* render one framing: frame unit → canvas px is (x - cx)·z + w/2, (y - cy)·z + h/2.
     Portrait (W < H): fitting the 1.78 × 1 frame's height to a tall screen zoomed right into the body (the wide
     view showed a hip and a forearm). There the whole picture, bands included, turns about the canvas centre by
     ang (chosen in build: from laying the wide frame's rising diagonal along the screen's, up to 12° steeper,
     whichever shows the whole figure largest), and z sizes the close-ups as landscape's for the screen's diagonal;
     the wide view (cx null) centres the whole figure and fits it to the screen. The cross grid stays upright. */
  let port = W < H,
    angP = 0;
  // the size of the canvases the framings are painted on
  const dims = () => {
    const k = Math.min(1, 1600 / Math.max(1, W));
    return [Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k))];
  };
  // the figure's box on a canvas turned by ang: its centre in frame units, its width and height in frame units
  const fitBox = ang => {
    const c = Math.cos(ang),
      s = Math.sin(ang);
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const it of items)
      if (it.poly)
        for (const [x, y] of it.poly) {
          const u = x * c - y * s,
            v = x * s + y * c;
          u0 = Math.min(u0, u);
          u1 = Math.max(u1, u);
          v0 = Math.min(v0, v);
          v1 = Math.max(v1, v);
        }
    const uc = (u0 + u1) / 2,
      vc = (v0 + v1) / 2;
    return { cx: uc * c + vc * s, cy: -uc * s + vc * c, du: u1 - u0, dv: v1 - v0 };
  };
  const frame = (cx, cy, zoom) => {
    const [w, h] = dims(),
      c = mk(w, h),
      S = mk(w, h), // shade: grey levels, painted back to front
      M = mk(w, h), // lines, painted back to front (each quad first erases what it covers)
      o = c.getContext('2d'),
      s = S.getContext('2d'),
      m = M.getContext('2d'),
      ang = port ? angP : 0,
      base = port ? Math.hypot(w, h) / Math.hypot(1.78, 1) : Math.max(w / 1.78, h),
      fb = cx === null ? fitBox(ang) : null;
    if (fb) {
      ({ cx, cy } = fb);
      zoom = Math.min((w * 0.94) / fb.du, (h * 0.94) / fb.dv) / base;
    }
    const z = base * zoom,
      // half the extent, in the unturned picture, of what the turned canvas shows
      ex = port ? (w / 2) * Math.abs(Math.cos(ang)) + (h / 2) * Math.abs(Math.sin(ang)) : w / 2,
      ey = port ? (w / 2) * Math.abs(Math.sin(ang)) + (h / 2) * Math.abs(Math.cos(ang)) : h / 2,
      turn = g => {
        g.translate(w / 2, h / 2);
        g.rotate(ang);
        g.translate(-w / 2, -h / 2);
      },
      px = x => (x - cx) * z + w / 2,
      py = y => (y - cy) * z + h / 2,
      // line weights grow more slowly than the picture in the close-ups
      lw = Math.max(0.9, (z / zoom) * 0.0028 * (0.5 + zoom / 2)),
      ow = Math.max(1.3, (z / zoom) * 0.0042 * (0.5 + zoom / 2)),
      bands = (() => {
        // frame x where the band phase is 0, left of the canvas, then whole periods across it
        const b0 = (Math.floor(((port ? -ex : -w / 2) / z + cx) / per + ph) - ph) * per,
          x0 = (b0 - cx) * z + w / 2,
          np = Math.ceil(((port ? w / 2 + ex : w) - x0) / (per * z)) + 1,
          g = o.createLinearGradient(x0, 0, x0 + np * per * z, 0);
        for (let k = 0; k < np; k++)
          BANDS.forEach((c, i) => g.addColorStop(Math.min(1, (k + i / (BANDS.length - 1)) / np), c));
        return g;
      })();
    m.strokeStyle = '#ff4630';
    m.fillStyle = '#000';
    m.lineCap = m.lineJoin = 'round';
    if (port) {
      turn(s);
      turn(m);
    }
    const pad = 8 / z;
    for (const it of items) {
      const [x0, y0, x1, y1] = it.b;
      if (port) {
        if (
          px(x1 + pad) < w / 2 - ex ||
          px(x0 - pad) > w / 2 + ex ||
          py(y1 + pad) < h / 2 - ey ||
          py(y0 - pad) > h / 2 + ey
        )
          continue;
      } else if (px(x1 + pad) < 0 || px(x0 - pad) > w || py(y1 + pad) < 0 || py(y0 - pad) > h) continue;
      if (it.line) {
        m.lineWidth = ow;
        m.beginPath();
        m.moveTo(px(it.line[0]), py(it.line[1]));
        m.lineTo(px(it.line[2]), py(it.line[3]));
        m.stroke();
        continue;
      }
      const P = it.poly.map(p => [px(p[0]), py(p[1])]),
        gx = P.reduce((a, p) => a + p[0], 0) / P.length,
        gy = P.reduce((a, p) => a + p[1], 0) / P.length;
      // the shade, grown by 1 px so neighbouring quads leave no hairline seams
      s.fillStyle = it.g;
      s.beginPath();
      P.forEach(([x, y], i) => {
        const d = Math.hypot(x - gx, y - gy) || 1,
          e = 1 / d;
        s[i ? 'lineTo' : 'moveTo'](x + (x - gx) * e, y + (y - gy) * e);
      });
      s.fill();
      m.globalCompositeOperation = 'destination-out';
      m.beginPath();
      P.forEach(([x, y], i) => m[i ? 'lineTo' : 'moveTo'](x, y));
      m.fill();
      m.globalCompositeOperation = 'source-over';
      if (it.segs.length) {
        m.lineWidth = lw;
        m.beginPath();
        for (const [a, b, c, d] of it.segs) {
          m.moveTo(px(a), py(b));
          m.lineTo(px(c), py(d));
        }
        m.stroke();
      }
    }
    // the bands follow frame x (so they scale with the framing), times the shade softened a little; the body's
    // edge stays sharp
    o.fillStyle = '#000';
    o.fillRect(0, 0, w, h);
    o.filter = `blur(${Math.max(0.5, z * 0.0035).toFixed(1)}px)`;
    o.drawImage(S, 0, 0);
    o.filter = 'none';
    o.globalCompositeOperation = 'multiply';
    o.fillStyle = bands;
    if (port) {
      o.save();
      turn(o);
      o.fillRect(w / 2 - ex, h / 2 - ey, ex * 2, ey * 2);
      o.restore();
    } else o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(S, 0, 0);
    o.globalCompositeOperation = 'destination-over';
    o.fillStyle = '#000';
    o.fillRect(0, 0, w, h);
    // the mesh lets the bands show through a little, so it runs orange over green and pink over blue
    o.globalCompositeOperation = 'source-over';
    o.globalAlpha = 0.85;
    o.drawImage(M, 0, 0);
    o.globalAlpha = 1;
    // node markers: small pale rings
    if (port) turn(o);
    o.strokeStyle = '#f4f0b4';
    o.fillStyle = '#f4f0b4';
    o.lineWidth = Math.max(1, (z / zoom) * 0.0022 * (0.5 + zoom / 2));
    dots.forEach(({ x, y }, i) => {
      const r = Math.max(1.5, z * 0.0056);
      o.beginPath();
      o.ellipse(px(x), py(y), r, r * 0.8, 0, 0, TAU);
      o.stroke();
      if (zoom > 1.5 && i % 2) {
        o.beginPath();
        o.arc(px(x), py(y), r * 0.35, 0, TAU);
        o.fill();
      }
    });
    return c;
  };
  // the close-ups' centres and zooms, chosen once; the framings are painted again if the screen turns
  const c1 = [rr(1.05, 1.25), rr(0.3, 0.4), rr(2, 2.3)],
    c2 = [rr(0.55, 0.8), rr(0.6, 0.72), 2.1],
    HOLD = 2.4,
    WIPE = 22 / 60;
  let shots;
  const build = () => {
    port = W < H;
    if (port) {
      const [w, h] = dims(),
        a0 = Math.atan2(1, 1.78) - Math.atan2(h, w);
      let best = -1;
      for (let d = 0; d <= 12; d += 2) {
        const b = fitBox(a0 - d * deg),
          q = Math.min(w / b.du, h / b.dv);
        if (q > best) {
          best = q;
          angP = a0 - d * deg;
        }
      }
    }
    const wide = frame(port ? null : 0.89, 0.5, 1);
    shots = [frame(...c1), wide, frame(...c2), wide];
  };
  build();
  return {
    dur: 11,
    draw(lt) {
      once('c', true, () => sfx('chatter'));
      if (W < H !== port) build();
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
      // the fixed cross grid: 6 columns × 4 rows (portrait: transposed, 4 × 6)
      X.strokeStyle = '#80ff80';
      X.lineWidth = Math.max(1.5, W * 0.002);
      const cs = Math.min(W, H) * 0.028;
      for (let c = 0; c < 6; c++)
        for (let r = 0; r < 4; r++) {
          const x = port ? W * (0.18 + r * 0.237) : W * (0.078 + c * 0.178),
            y = port ? H * (0.078 + c * 0.178) : H * (0.18 + r * 0.237);
          L(x - cs, y, x + cs, y);
          L(x, y - cs, x, y + cs);
        }
    },
  };
});
