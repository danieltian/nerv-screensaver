import { H, W, X } from '../core/canvas.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { mkOnce, pad } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* --- the cel: an ambiguous engineered assembly in 3/4 view ---
   In the place of the reference's subject (v1-S44: a static ochre cel, x 30–80 %W) we draw our own device whose
   purpose cannot be read: a ribbed main housing with a hinged hatch and a hinged flap, a raised block with vent
   slots and a three-tube sensor cluster on a mast, a tall bolted canister on a bracket joined by a flanged sleeve,
   a front port with a pipe into a tee block that turns down to a flange, a pod with six ports slung underneath, a
   telescopic strut, and loose cables. It is built from boxes and cylinders projected once (orthographic, 3/4 from
   above and to the front left) into flat cel tones, and the same geometry gives the overlays their plates. */
const YAW = 0.7,
  PITCH = 0.52,
  cyw = Math.cos(YAW),
  syw = Math.sin(YAW),
  cpt = Math.cos(PITCH),
  spt = Math.sin(PITCH);
// world → screen (x right, y down); depth > 0 means facing the viewer
const prj = ([x, y, z]) => [x * cyw + z * syw, -(y * cpt - (-x * syw + z * cyw) * spt)];
const depth = ([x, y, z]) => y * spt + (-x * syw + z * cyw) * cpt;
const LIGHT = [-0.553, 0.755, 0.352];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => a.map(v => v / Math.hypot(...a));
const tone = n => (dot(n, LIGHT) > 0.62 ? 'h' : dot(n, LIGHT) > 0.08 ? 'm' : 's');
// the slant of the overlay's plates and tags: the projected z axis, which falls to the right by ≈31°
const SHZ = prj([0, 0, 1])[1] / prj([0, 0, 1])[0];
function hull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    lo = [],
    up = [];
  for (const q of p) {
    while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/* Built once. `cel` is the drawing: [kind, points, tone or width]; kinds f filled + outlined, l filled only
   (highlight), s stroked line, c cable (a cubic). `red` and `cyan` are the overlay's two layers, in the same units:
   plates (closed), runs (open), glass (plates tinted on the red layer), dots (small triangles), and tags, each
   [number, anchor point]. */
function buildDevice() {
  const cel = [],
    red = { plates: [], runs: [], glass: [], tris: [], tags: [] },
    cyan = { plates: [], runs: [], glass: [], tris: [], tags: [] },
    N = 64,
    X1 = [1, 0, 0],
    Y1 = [0, 1, 0],
    Z1 = [0, 0, 1],
    face = (pts3, n, k) => cel.push(['f', pts3.map(prj), k || tone(n)]),
    circle = (c, e1, e2, r, n = 40) =>
      Array.from({ length: n }, (_, i) => {
        const t = (i / n) * Math.PI * 2;
        return prj(add(add(c, e1, r * Math.cos(t)), e2, r * Math.sin(t)));
      });
  // a box: its three visible faces (front −x, top +y, side +z); returns the faces as [origin, u, v] for overlays
  function box(x0, x1, y0, y1, z0, z1, k) {
    const F = {
      fx: [[x0, y0, z1], [0, 0, z0 - z1], [0, y1 - y0, 0]],
      fy: [[x0, y1, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1]],
      fz: [[x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0]],
    };
    for (const [key, n] of [
      ['fx', [-1, 0, 0]],
      ['fy', [0, 1, 0]],
      ['fz', [0, 0, 1]],
    ]) {
      const [o, u, v] = F[key];
      face([o, add(o, u), add(add(o, u), v), add(o, v)], n, k);
    }
    F.lo = [x0, y0, z0];
    F.hi = [x1, y1, z1];
    return F;
  }
  // a cylinder from c0 to c1; opt: k (side tone), capk, open (no cap), rings (fractions), bolts [n, r, size],
  // inner [r, tone]; returns its outline and end circles for the overlays
  function cyl(c0, c1, r, opt = {}) {
    const ax = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]],
      len = Math.hypot(...ax),
      a = ax.map(v => v / len),
      e1 = unit(cross(a, Math.abs(a[1]) < 0.9 ? Y1 : X1)),
      e2 = cross(a, e1),
      nrm = t => add(e1.map(v => v * Math.cos(t)), e2, Math.sin(t)),
      at = (c, rad, t) => add(c, nrm(t), rad),
      ring = (c, rad) => Array.from({ length: N }, (_, i) => at(c, rad, (i / N) * Math.PI * 2)),
      vis = [];
    for (let i = 0; i < N; i++) if (depth(nrm((i / N) * Math.PI * 2)) > 0) vis.push(i);
    const s0 = vis.findIndex((v, j) => j > 0 && vis[j - 1] !== v - 1),
      arc = s0 > 0 ? vis.slice(s0).concat(vis.slice(0, s0)) : vis,
      band = keep => {
        const t = arc.filter(i => keep(nrm((i / N) * Math.PI * 2))).map(i => (i / N) * Math.PI * 2);
        if (t.length < 2) return null;
        return t.map(q => prj(at(c0, r, q))).concat(t.reverse().map(q => prj(at(c1, r, q))));
      };
    const out = hull(ring(c0, r).concat(ring(c1, r)).map(prj));
    cel.push(['f', out, opt.k || 'm']);
    const sh = band(n => dot(n, LIGHT) < 0.05);
    if (sh) cel.push(['f', sh, 's']);
    const hi = band(n => dot(n, LIGHT) > 0.79);
    if (hi) cel.push(['l', hi, 'l']);
    for (const f of opt.rings || []) {
      const c = add(c0, a, len * f);
      cel.push(['s', arc.map(i => prj(at(c, r, (i / N) * Math.PI * 2))), 1.6]);
    }
    const cap = depth(a) < 0 ? c0 : c1,
      cn = depth(a) < 0 ? a.map(v => -v) : a;
    if (!opt.open) {
      face(ring(cap, r), cn, opt.capk);
      if (opt.inner) cel.push(['f', ring(cap, opt.inner[0]).map(prj), opt.inner[1]]);
      if (opt.bolts) {
        const [n, br, bs] = opt.bolts;
        for (let i = 0; i < n; i++) {
          const bc = at(cap, br, ((i + 0.5) / n) * Math.PI * 2);
          cel.push(['f', circle(bc, e1, e2, bs, 12), 'd']);
        }
      }
    }
    return { out, cap: circle(cap, e1, e2, r), c0, c1, r, e1, e2, a, len };
  }
  // a point on a box face, by its fractions along the face's edges
  const fp = ([o, u, v], s, t) => prj(add(add(o, u, s), v, t));
  // a plate on a face, between fractions s0…s1, t0…t1, with an optional notch in its top edge and a saw-tooth
  // stretch down its right edge
  function facePlate(F, s0, s1, t0, t1, o = {}) {
    const p = [[s0, t1]];
    if (o.notch) {
      const [a, b, d] = o.notch;
      p.push([a, t1], [a, t1 - d], [b, t1 - d], [b, t1]);
    }
    p.push([s1, t1]);
    if (o.saw) {
      const [n, d] = o.saw;
      for (let i = 0; i < n; i++) p.push([s1, t1 - ((t1 - t0) * i) / n], [s1 - d, t1 - ((t1 - t0) * (i + 0.5)) / n]);
    }
    p.push([s1, t0], [s0, t0]);
    return p.map(([s, t]) => fp(F, s, t));
  }
  // a wireframe box (all twelve edges): the cyan layer's sectional outlines
  function wire(lo, hi, L = cyan) {
    const c = (i, j, k) => prj([i ? hi[0] : lo[0], j ? hi[1] : lo[1], k ? hi[2] : lo[2]]);
    for (const [i, j, k] of [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]) {
      if (!i) L.runs.push([c(0, j, k), c(1, j, k)], [c(0, j ^ 1, k ^ 1), c(1, j ^ 1, k ^ 1)]);
      if (!j) L.runs.push([c(i, 0, k), c(i, 1, k)], [c(i ^ 1, 0, k ^ 1), c(i ^ 1, 1, k ^ 1)]);
      if (!k) L.runs.push([c(i, j, 0), c(i, j, 1)], [c(i ^ 1, j ^ 1, 0), c(i ^ 1, j ^ 1, 1)]);
    }
  }
  // a pipe run drawn as two parallel lines (a channel), offset in y
  const channel = (pts3, w, L = cyan) =>
    [-w, w].forEach(o => L.runs.push(pts3.map(p => prj(add(p, Y1, o)))));
  const inset = (lo, hi, d) => [add(lo, [d, d, d]), add(hi, [-d, -d, -d])];

  // ---- the drawing, back to front ----
  box(118, 282, -152, -132, -112, 52); // the canister's bracket
  const kan = cyl([200, -130, -30], [200, 160, -30], 74, {
    rings: [0.2, 0.55, 0.85],
    bolts: [10, 60, 5],
    inner: [36, 's'],
  });
  cyl([200, 160, -30], [200, 178, -30], 16, { capk: 'h' });
  const slv = cyl([140, -10, -30], [80, -10, -30], 40, { open: true });
  cyl([92, -10, -30], [80, -10, -30], 52, { bolts: [6, 44, 4] });
  const h1 = box(-220, 80, -100, 90, -110, 110);
  for (let i = 0; i < 5; i++) box(-200 + i * 34, -190 + i * 34, -88, 78, 110, 122);
  const hat = box(-190, -40, 90, 100, -84, 64);
  for (const [a, b] of [
    [-185, -160],
    [-130, -100],
    [-70, -45],
  ])
    cyl([b, 96, -90], [a, 96, -90], 7);
  for (const [x, z] of [
    [-180, 54],
    [-50, 54],
    [-180, -74],
    [-50, -74],
  ])
    cel.push(['f', circle([x, 100, z], X1, Z1, 5, 10), 'd']);
  const h2 = box(-10, 120, 90, 172, -110, 0);
  // vent slots in the raised block's side
  for (let i = 0; i < 5; i++) {
    const a = 0.12 + i * 0.15,
      b = a + 0.07;
    cel.push(['f', [fp(h2.fz, a, 0.3), fp(h2.fz, b, 0.3), fp(h2.fz, b, 0.75), fp(h2.fz, a, 0.75)], 'd']);
  }
  const sen = box(20, 100, 172, 200, -70, -20);
  for (const [x, y, r, l] of [
    [40, 186, 9, 22],
    [64, 186, 7, 16],
    [86, 188, 5, 12],
  ])
    cyl([x, y, -20], [x, y, -20 + l], r, { inner: [r * 0.5, 'd'] });
  cyl([112, 172, -90], [112, 246, -90], 5, { open: true });
  cyl([112, 246, -90], [112, 252, -90], 22, { capk: 'h', bolts: [3, 14, 3] });
  const pod = cyl([-70, -140, -70], [-70, -140, 140], 52, { rings: [0.75], bolts: [6, 36, 6], inner: [15, 'd'] });
  const flp = box(-236, -222, -92, -34, -96, -10);
  for (const [a, b] of [
    [-92, -72],
    [-62, -42],
    [-32, -12],
  ])
    cyl([-229, -30, a], [-229, -30, b], 6);
  const prt = cyl([-220, 10, 20], [-238, 10, 20], 60, { bolts: [8, 48, 5], inner: [26, 's'] });
  cyl([-302, -170, 20], [-302, -184, 20], 40, { bolts: [4, 32, 4] });
  cyl([-302, -170, 20], [-302, -20, 20], 26, { open: true });
  cyl([-238, 10, 20], [-280, 10, 20], 30, { open: true });
  const tee = box(-332, -272, -24, 44, -14, 54);
  cyl([-332, 10, 20], [-346, 10, 20], 18, { capk: 'h' });
  const s0 = [-210, -62, 126],
    s1 = [150, -104, 66],
    sm = add(s0, [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]], 0.55);
  cyl(s0, sm, 14);
  const rod = cyl(sm, s1, 8);
  for (const p of [s0, s1]) cyl(add(p, Y1, -9), add(p, Y1, 9), 15, { inner: [6, 'd'] });
  const cable = (p) => cel.push(['c', p.map(prj), 10]);
  cable([
    [110, 130, 0],
    [130, 150, 90],
    [160, 50, 110],
    [150, 10, 40],
  ]);
  cable([
    [-70, -165, 140],
    [-60, -230, 200],
    [-170, -280, 230],
    [-340, -310, 250],
  ]);

  // ---- the red layer: the exterior, as plates over the housings and panels ----
  const R = red;
  const L = (n, p3) => R.tags.push([n, prj(p3)]),
    C = (n, p3) => cyan.tags.push([n, prj(p3)]);
  // main housing: side face in two plates (saw-tooth along the ribs), front face notched round the flap, top
  R.glass.push(facePlate(h1.fz, 0.02, 0.58, 0.04, 0.96, { saw: [7, 0.04] }));
  R.plates.push(facePlate(h1.fz, 0.62, 0.98, 0.04, 0.96, { notch: [0.7, 0.86, 0.14] }));
  R.runs.push([fp(h1.fz, 0.66, 0.84), fp(h1.fz, 0.94, 0.84)]);
  R.glass.push([0, 1].flatMap(t => [0.04, 0.96].map(s => fp(h1.fx, t ? 1 - s : s, t ? 0.94 : 0.42))));
  R.plates.push(facePlate(h1.fx, 0.08, 0.92, 0.04, 0.3));
  R.plates.push(facePlate(h1.fy, 0.03, 0.97, 0.05, 0.95));
  R.plates.push(facePlate(hat.fy, 0, 1, 0, 1));
  R.plates.push(facePlate(h2.fz, 0.04, 0.96, 0.08, 0.92, { notch: [0.3, 0.55, 0.16] }));
  R.plates.push(facePlate(h2.fy, 0.04, 0.96, 0.06, 0.94));
  R.plates.push(facePlate(sen.fz, 0, 1, 0, 1), facePlate(flp.fx, 0, 1, 0, 1), facePlate(tee.fz, 0, 1, 0, 1));
  R.plates.push(facePlate(tee.fx, 0, 1, 0, 1));
  // the round parts: outlines, segmented at their rings and caps
  R.glass.push(kan.out, pod.out);
  R.plates.push(kan.cap, pod.cap, prt.cap, slv.out, rod.out);
  for (const f of [0.2, 0.55, 0.85])
    R.runs.push(circle(add(kan.c0, kan.a, kan.len * f), kan.e1, kan.e2, kan.r + 6).slice(5, 26));
  R.tris.push(fp(h1.fz, 0.6, 1.08), fp(h2.fy, 1.04, 0.5), fp(tee.fz, -0.1, 1.1));
  L(1, [-130, 0, 110]);
  L(2, [-220, 40, 0]);
  L(3, [-200, 90, 80]);
  L(4, [-115, 100, -10]);
  L(5, [55, 130, 0]);
  L(6, [55, 172, -60]);
  L(7, [200, 40, 44]);
  L(8, [200, 160, -30]);
  L(9, [110, -10, 10]);
  L(10, [-238, 10, 20]);
  L(11, [-302, 10, 54]);
  L(12, [-70, -140, 140]);
  L(13, [-30, -83, 96]);
  L(14, [60, 186, -20]);
  L(15, [-236, -63, -53]);

  // ---- the cyan layer: a sectional view, the mechanism inside the same outlines ----
  wire(...inset(h1.lo, h1.hi, 18));
  wire(...inset(h2.lo, h2.hi, 14));
  wire(...inset(sen.lo, sen.hi, 6));
  wire(...inset(tee.lo, tee.hi, 10));
  wire([-62, 66, 26], [-42, 88, 58]);
  // a shaft through the housing into the canister, with bearings at both ends
  channel(
    [
      [-290, 10, 20],
      [60, 10, 20],
      [60, -10, -30],
      [200, -10, -30],
    ],
    6
  );
  for (const x of [-200, 60]) cyan.plates.push(circle([x, 10, 20], Y1, Z1, 32), circle([x, 10, 20], Y1, Z1, 18));
  // a duct from the port up into the raised block, and one across to the canister
  channel(
    [
      [-160, 10, 70],
      [-160, 70, 70],
      [20, 70, 70],
      [20, 130, -50],
    ],
    5
  );
  channel(
    [
      [100, 130, -50],
      [200, 130, -30],
    ],
    5
  );
  // the canister's piston and the spring under it
  cyan.plates.push(circle([200, 60, -30], X1, Z1, 64), circle([200, 72, -30], X1, Z1, 64));
  cyan.runs.push(
    Array.from({ length: 19 }, (_, i) => {
      const o = i % 2 ? 1 : -1;
      return prj([200 + o * 26, -112 + i * 9.4, -30 + o * 34]);
    })
  );
  // the pod's rotor: two rings and six spokes
  cyan.plates.push(circle([-70, -140, 108], X1, Y1, 40), circle([-70, -140, 108], X1, Y1, 22));
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    const p = r => prj([-70 + r * Math.cos(t), -140 + r * Math.sin(t), 108]);
    cyan.runs.push([p(22), p(40)]);
  }
  // the strut's rod running inside its tube, with its piston
  cyan.runs.push([prj(s0), prj(s1)]);
  cyan.plates.push(circle(add(sm, rod.a, -24), rod.e1, rod.e2, 13));
  // the valve in the tee and a duct along the cable
  cyan.plates.push(circle([-302, 10, 20], X1, Y1, 15), circle([-302, 10, 20], Y1, Z1, 15));
  channel(
    [
      [110, 120, -10],
      [140, 120, 60],
      [150, 30, 60],
    ],
    4
  );
  cyan.tris.push(prj([-290, 10, 20]), prj([200, -112, -30]), prj([120, 172, -110]));
  C(1, [-100, 0, 0]);
  C(2, [-120, 10, 20]);
  C(3, [60, 10, 20]);
  C(4, [200, 66, -30]);
  C(5, [200, -40, -30]);
  C(6, [-160, 50, 70]);
  C(7, [150, 130, -40]);
  C(8, [-70, -140, 108]);
  C(9, [-60, -84, 96]);
  C(10, [60, 186, -45]);
  C(11, [55, 131, -55]);
  C(12, [-52, 77, 42]);
  C(13, [-302, 30, 20]);
  C(14, [-302, 10, 20]);
  C(15, [140, 100, 60]);

  // centre everything on the drawing's bounding box (the cables run on out of the picture and are left out)
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (const [k, pts] of cel)
    for (const [x, y] of k === 'c' ? [] : pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    mv = pts => pts.map(([x, y]) => [x - cx, y - cy]);
  const items = cel.map(([k, pts, v]) => {
    const q = mv(pts),
      p = new Path2D();
    if (k === 'c') {
      p.moveTo(...q[0]);
      p.bezierCurveTo(...q[1], ...q[2], ...q[3]);
    } else {
      q.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      if (k !== 's') p.closePath();
    }
    return [k, p, v];
  });
  for (const Ly of [red, cyan]) {
    for (const key of ['plates', 'runs', 'glass']) Ly[key] = Ly[key].map(mv);
    Ly.tris = mv(Ly.tris);
    Ly.tags = Ly.tags.map(([n, p]) => [n, mv([p])[0]]);
  }
  // the full bounds, cables included, for the sprite; and the bounds in the plates' slanted frame
  const b = [1e9, 1e9, -1e9, -1e9],
    sb = [1e9, 1e9, -1e9, -1e9];
  for (const [, pts] of cel)
    for (const [x, y] of mv(pts)) {
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
  for (const [k, pts] of cel)
    for (const [x, y] of k === 'c' ? [] : mv(pts)) {
      const v = y - SHZ * x;
      sb[0] = Math.min(sb[0], x);
      sb[1] = Math.min(sb[1], v);
      sb[2] = Math.max(sb[2], x);
      sb[3] = Math.max(sb[3], v);
    }
  return { items, red, cyan, box: b, sbox: sb, w: x1 - x0, h: y1 - y0 };
}
let DEV = null;
const COL = { m: '#4e2c14', s: '#33190c', d: '#1c0c05', h: '#663a1a', l: '#8a5426', ln: '#0d0603' };

function drawDevice(g) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [k, p, v] of DEV.items) {
    if (k === 'c') {
      // a cable: a dark-outlined tube
      g.strokeStyle = COL.ln;
      g.lineWidth = v + 4.4;
      g.stroke(p);
      g.strokeStyle = COL.m;
      g.lineWidth = v;
      g.stroke(p);
      continue;
    }
    if (k === 's') {
      g.strokeStyle = COL.ln;
      g.lineWidth = v;
      g.stroke(p);
      continue;
    }
    g.fillStyle = COL[v];
    g.fill(p);
    if (k === 'l') continue;
    g.strokeStyle = COL.ln;
    g.lineWidth = 2;
    g.stroke(p);
  }
}
/* The device never moves, so it is drawn once per screen size into a sprite at the canvas's scale, and put at
   (mx, my). In a close-up (core/canvas.js, the view) that magnifies it past the canvas's size, only the part of it on
   the canvas is kept, in the canvas's own pixels (core/layer.js). */
const SPR = new Map(),
  DL = {};
function device(ms, mx, my) {
  const [bx0, by0, bx1, by1] = DEV.box,
    p = 8,
    w = (bx1 - bx0) * ms + p * 2,
    h = (by1 - by0) * ms + p * 2,
    x = mx + (bx0 * ms - p),
    y = my + (by0 * ms - p),
    k = X.getTransform().a;
  if (w * k * h * k > X.canvas.width * X.canvas.height) {
    const paint = () => {
      X.translate(p - bx0 * ms, p - by0 * ms);
      X.scale(ms, ms);
      drawDevice(X);
    };
    X.save();
    X.translate(x, y);
    const L = boardLayer(DL, w, h, `${W}x${H}`, paint, null);
    X.restore();
    putBoard(L);
    return;
  }
  const key = W + 'x' + H + '@' + k.toFixed(4);
  let sp = SPR.get(key);
  if (!sp) {
    if (SPR.size > 2) SPR.clear();
    sp = document.createElement('canvas');
    sp.width = Math.max(2, Math.ceil(w * k));
    sp.height = Math.max(2, Math.ceil(h * k));
    const g = sp.getContext('2d');
    g.setTransform(k * ms, 0, 0, k * ms, (p - bx0 * ms) * k, (p - by0 * ms) * k);
    drawDevice(g);
    SPR.set(key, sp);
  }
  X.drawImage(sp, x, y, w, h);
}

/* --- the overlay: two analyses of the device, in the reference's language ---
   v1-S44's layers are slanted plate drawings (right-angle steps, notches, saw-tooth stretches, double lines, small
   solid triangles, filled tags with dark text), pale cyan and red, red reading as tinted glass where it covers the
   cel. Here both are about the device. Red is its exterior: plates over each housing face and round part, glass
   on the large ones, a stepped frame round the whole and tags L01…L15 down the left. Cyan is a section through it:
   the inner walls, shaft and bearings, ducts as double lines, the canister's piston and spring, the pod's rotor,
   the strut's rod, a valve, a larger stepped frame and tags R01…R15 down the right. Leaders run from each tag to
   the part it names, and the frames' edges run on to the edges of the screen as construction lines. */
const TAG = [108, 44]; // a tag, in pixels of a 1080-line frame
// a stepped plate frame round the device, in its slanted frame (x across, y falling by SHZ per unit of x)
function frameAround(sb, m, notch, saw) {
  const [u0, v0, u1, v1] = [sb[0] - m, sb[1] - m, sb[2] + m, sb[3] + m],
    w = u1 - u0,
    h = v1 - v0,
    c = m * 0.6,
    p = [[u0 + c, v0]];
  p.push([u0 + w * notch[0], v0], [u0 + w * notch[0], v0 + notch[2]], [u0 + w * notch[1], v0 + notch[2]]);
  p.push([u0 + w * notch[1], v0], [u1, v0], [u1, v0 + h * 0.62], [u1 - c, v0 + h * 0.62 + c], [u1 - c, v1 - c]);
  p.push([u1 - 2 * c, v1], [u0 + w * 0.3, v1], [u0 + w * 0.3, v1 - c * 0.7], [u0, v1 - c * 0.7]);
  const zs = v0 + h * saw[0],
    ze = v0 + h * saw[1],
    n = 8;
  p.push([u0, ze]);
  for (let i = 0; i < n; i++) p.push([u0, ze - ((ze - zs) * i) / n], [u0 + 16, ze - ((ze - zs) * (i + 0.5)) / n]);
  p.push([u0, zs], [u0, v0 + c]);
  return p.map(([u, v]) => [u, v + SHZ * u]);
}
/* The rhythm: red only → red + cyan → cyan only, each phase 1/32 s (10.7 Hz round), as in the footage. The motion
   is an analysis aligning: most cycles both layers sit in register on the device; now and then they jump a step or
   three apart, cyan right and down, red left and up as the footage steps, and come back one step a cycle. */
const JIT = [0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 3, 2, 1, 0, 0, 1],
  STEP = [10, 5.5];
EV('overlay', { tv: 1.4, eoe: 1, rb: 0.6 }, 'plan', () => {
  const once = mkOnce();
  if (!DEV) DEV = buildDevice();
  const poly = (pts, close) => {
    pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
    if (close) X.closePath();
  };
  // where a ray from p along d leaves the screen
  const toEdge = ([px, py], [dx, dy]) => {
    let t = 1e9;
    if (dx > 0) t = Math.min(t, (W - px) / dx);
    if (dx < 0) t = Math.min(t, -px / dx);
    if (dy > 0) t = Math.min(t, (H - py) / dy);
    if (dy < 0) t = Math.min(t, -py / dy);
    return [px + dx * Math.max(0, t), py + dy * Math.max(0, t)];
  };
  // one layer: plates, runs, glass, triangles, the frame, construction lines, leaders and tags
  function layer(Ly, isRed, line, glass, fill, ink, mx, my, ms, u) {
    const S = ([x, y]) => [mx + x * ms, my + y * ms],
      // red's frame hugs the device, cyan's is larger, each with its own notch and saw-tooth stretch
      fr = isRed
        ? frameAround(DEV.sbox, 26, [0.34, 0.5, 22], [0.3, 0.6])
        : frameAround(DEV.sbox, 52, [0.6, 0.78, 30], [0.45, 0.8]),
      fs = fr.map(S);
    X.save();
    X.globalCompositeOperation = 'lighter';
    // glass first, so the lines lie on it
    if (isRed) {
      X.fillStyle = glass;
      X.beginPath();
      for (const p of Ly.glass) poly(p.map(S), true);
      X.fill();
    }
    X.strokeStyle = line;
    X.lineJoin = 'miter';
    X.lineCap = 'butt';
    X.lineWidth = Math.max(1.2, (isRed ? 3.2 : 2.3) * u);
    X.beginPath();
    for (const p of Ly.glass) poly(p.map(S), true);
    for (const p of Ly.plates) poly(p.map(S), true);
    poly(fs, true);
    X.stroke();
    X.lineWidth = Math.max(1, (isRed ? 2.2 : 1.7) * u);
    X.beginPath();
    for (const p of Ly.runs) poly(p.map(S), false);
    // a double line inside the frame's top edge
    const [a, b] = [fs[0], fs[1]];
    X.moveTo(a[0] + 4 * u, a[1] + 12 * u);
    X.lineTo(b[0], b[1] + 12 * u);
    // construction lines: red carries the frame's slanted top and bottom out sideways, cyan its sides up and down
    const sl = [1, SHZ];
    if (isRed)
      for (const [p, d] of [
        [fs[0], [-1, -SHZ]],
        [fs[5], sl],
        [fs[11], sl],
        [fs[12], [-1, -SHZ]],
      ]) {
        X.moveTo(...p);
        X.lineTo(...toEdge(p, d));
      }
    else
      for (const [p, d] of [
        [fs[5], [0, -1]],
        [fs[6], [0, 1]],
        [fs[fs.length - 1], [0, -1]],
        [fs[13], [0, 1]],
      ]) {
        X.moveTo(...p);
        X.lineTo(...toEdge(p, d));
      }
    X.stroke();
    // small solid triangles
    X.fillStyle = line;
    X.beginPath();
    for (const t of Ly.tris.map(S).concat([fs[2], fs[8]])) {
      const s = 11 * u;
      poly(
        [
          [t[0] - s, t[1] - s * 1.6],
          [t[0] + s, t[1] - s * 1.6],
          [t[0], t[1] - s * 0.2],
        ],
        true
      );
    }
    X.fill();
    // tags in two staggered columns beside the device (inner and outer), leaders to the parts they name
    const n = Ly.tags.length,
      tw = TAG[0] * u,
      th = TAG[1] * u,
      top = H * 0.05,
      gap = (H * 0.9 - th - SHZ * tw) / (n - 1),
      left = Math.min(...fs.map(p => p[0])),
      right = Math.max(...fs.map(p => p[0])),
      step = tw + 26 * u,
      inner = isRed ? Math.max(10 * u + step, left - 50 * u - tw) : Math.min(W - 10 * u - tw - step, right + 50 * u),
      order = Ly.tags.slice().sort((p, q) => p[1][1] - q[1][1]),
      at = order.map((_, i) => [inner + (i % 2) * (isRed ? -step : step), top + i * gap]);
    X.lineWidth = Math.max(1, 1.4 * u);
    X.beginPath();
    order.forEach(([, p], i) => {
      const [ax, ay] = S(p),
        [tx, ty] = at[i],
        ex = isRed ? tx + tw : tx,
        ey = ty + th / 2 + (isRed ? SHZ * tw : 0),
        d = Math.min(Math.abs(ex - ax), Math.abs(ey - ay));
      X.moveTo(ex, ey);
      X.lineTo(ax + Math.sign(ex - ax) * d, ey);
      X.lineTo(ax, ay);
    });
    X.stroke();
    X.fillStyle = line;
    for (const [, p] of order) {
      const [ax, ay] = S(p);
      X.fillRect(ax - 3.5 * u, ay - 3.5 * u, 7 * u, 7 * u);
    }
    X.globalCompositeOperation = 'source-over';
    X.globalAlpha = isRed ? 0.92 : 1;
    const f = FB(34, 700);
    order.forEach(([num], i) => {
      X.save();
      X.translate(...at[i]);
      X.scale(u, u);
      X.transform(1, SHZ, 0, 1, 0, 0);
      X.fillStyle = fill;
      X.fillRect(0, 0, TAG[0], TAG[1]);
      T((isRed ? 'L' : 'R') + pad(num), TAG[0] / 2, TAG[1] / 2 + 2, f, ink, 'center', 'middle', 1.05);
      X.restore();
    });
    X.restore();
  }
  return {
    dur: 6,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const cel = CEL(),
        cy = cel ? '#70f0d0' : A('b'),
        rd = cel ? '#ff2010' : A('r'),
        k = Math.floor(lt * 32),
        ph = k % 3,
        d = JIT[Math.floor(k / 3) % JIT.length],
        u = Math.min(H / 1080, W / 1100),
        // the device fills the middle third to half of the frame
        ms = Math.min((0.5 * W) / DEV.w, (0.72 * H) / DEV.h),
        mx = W * 0.52,
        my = H * 0.53;
      device(ms, mx, my);
      if (ph)
        layer(DEV.cyan, false, cy, null, cy, '#04261e', mx + d * STEP[0] * u, my + d * STEP[1] * u, ms, u);
      if (ph !== 2)
        layer(
          DEV.red,
          true,
          rd,
          cel ? 'rgba(255,40,16,0.12)' : A('r', 0.12),
          cel ? '#e01808' : A('r'),
          '#3a0000',
          mx - d * STEP[0] * u,
          my - d * STEP[1] * u,
          ms,
          u
        );
      // the fixed grid of orange crosses, 4 × 3
      const c = cel ? '#ff8030' : A('a'),
        a = Math.min(W, H) * 0.022;
      X.strokeStyle = c;
      X.lineWidth = Math.max(1.2, a * 0.1);
      X.beginPath();
      for (const fx of [0.09, 0.36, 0.63, 0.91])
        for (const fy of [0.12, 0.48, 0.85]) {
          X.moveTo(W * fx - a, H * fy);
          X.lineTo(W * fx + a, H * fy);
          X.moveTo(W * fx, H * fy - a);
          X.lineTo(W * fx, H * fy + a);
        }
      X.stroke();
    },
  };
});
