import { H, W, X, retarget, zoomed } from '../core/canvas.js';
import { CHIP } from '../core/layer.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, sm, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, brackets, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Base cross-section: a vertical section of the ground under the city, as a plan screen. City blocks on the surface,
   strata, a stack of 22 armour plates, then the vast hollow cavern with a generic pyramid headquarters on its floor
   and the levels below it. A lift car steps down its route (vertical shaft → inclined rail across the cavern →
   vertical shaft) in held steps, stopping at levels whose tags flash two-cel as it reaches them; the depth readout
   counts on the anime-frame grid, and the car ends in a LOCK. Not from a reference shot: original layout in the
   monitors' plan-screen vocabulary. The static picture is drawn once into a layer keyed to size and era.
   Laid out as a poster (2026-12-11 redesign, layout L): the title is a flat colour band across the top third in
   giant black type, its slim status line set into the band's foot; the band turns red on the emergency stop and
   green on the lock, in hard two-cel swaps. Below it, in a row: the section, the depth column (seven-segment depth,
   the car's particulars, a stepped depth gauge) and the stops list. Portrait stacks the row: the section, then
   depth and stops side by side. */

// the depth scale: section height fraction v ↔ metres. Not to scale: the armour and the cavern get the room.
const VT = [0.1, 0.19, 0.41, 0.5, 0.83, 0.97],
  DT = [0, 120, 560, 700, 1150, 1350];
function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
const dOf = v => interp(v, VT, DT),
  vOf = d => interp(d, DT, VT);
// the lift's route (u across, v down): vertical through strata and armour, an inclined rail across the cavern to the
// headquarters' flank, vertical again to the lowest level. v only grows along it, so v alone places the car.
const SH = [
  [0.25, 0.1],
  [0.25, 0.5],
  [0.55, 0.8],
  [0.55, 0.965],
];
function onShaft(v) {
  for (let i = 1; i < SH.length; i++)
    if (v <= SH[i][1] || i === SH.length - 1) {
      const [u0, v0] = SH[i - 1],
        [u1, v1] = SH[i],
        f = clamp((v - v0) / (v1 - v0), 0, 1);
      return [u0 + (u1 - u0) * f, v0 + (v1 - v0) * f];
    }
}
// the shaft between two depths, as section points
function route(va, vb) {
  const p = [onShaft(va)];
  for (const s of SH) if (s[1] > va && s[1] < vb) p.push(s);
  p.push(onShaft(vb));
  return p;
}
const DOME = [0.5, 0.83, 0.47, 0.39], // cavern ceiling: centre u, v, radii
  PYR = [0.665, 0.6, 0.83, 0.135], // headquarters: centre u, apex v, base v, half base
  NPL = 22,
  // the stops, and where each one's tag sits (u, v, alignment)
  ST = [
    { v: 0.1, j: '地上', e: 'SURFACE GATE', at: [0.29, 0.062, 'left'] },
    { v: 0.19, j: '第1装甲板', e: 'ARMOUR 01', at: [0.29, 0.19, 'left'] },
    { v: 0.41, j: '第22装甲板', e: 'ARMOUR 22', at: [0.29, 0.41, 'left'] },
    { v: 0.5, j: '地下空洞', e: 'GEOFRONT', at: [0.215, 0.5, 'right'] },
    { v: 0.8, j: '本部', e: 'HQ LEVEL', at: [0.515, 0.785, 'right'] },
    { v: 0.965, j: '最深部', e: 'LOWEST LEVEL', at: [0.635, 0.962, 'left'] },
  ].map(s => ({ ...s, d: Math.round(dOf(s.v)) }));

EV('geofront', { tv: 1.3, eoe: 1.2, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    q = x => Math.round(x * 24) / 24,
    [a, b] = pick([
      [0, 4],
      [0, 4],
      [0, 5],
      [0, 5],
      [3, 5],
      [1, 4],
    ]),
    car = ri(1, 12),
    kind = pick(['PERSONNEL', 'CARGO', 'EXPRESS', 'SERVICE']),
    load = ri(3, 48) * 50,
    gate = ri(2, 18),
    ph = rr(0, 9),
    // the skyline: blocks of the city on the surface; a few lowered into the ground (dashed outline)
    city = [];
  for (let u = 0.035; u < 0.96;) {
    const w = rr(0.012, 0.034);
    if (Math.abs(u + w / 2 - 0.25) > 0.032)
      city.push([u, w, rr(0.014, 0.062) * (chance(0.15) ? 1.35 : 1), chance(0.22), chance(0.4)]);
    u += w + rr(0.003, 0.012);
  }
  // the schedule: legs of steady motion (eased at both ends) and holds at the stops between
  const span = ST[b].d - ST[a].d,
    TB = rr(4.8, 5.6),
    legs = [],
    arr = [],
    hold = [];
  let estop = null;
  if (chance(0.3)) {
    let k = a;
    for (let i = a; i < b; i++) if (ST[i + 1].d - ST[i].d > ST[k + 1].d - ST[k].d) k = i;
    estop = { i: k, f: rr(0.35, 0.65), len: q(rr(0.9, 1.3)) };
  }
  let t = 0.8;
  arr[a] = t;
  for (let i = a; i < b; i++) {
    const d0 = ST[i].d,
      d1 = ST[i + 1].d,
      lg = q(Math.max(0.55, (TB * (d1 - d0)) / span));
    if (estop && estop.i === i) {
      const t1 = q(t + lg * estop.f),
        dm = Math.round(d0 + (d1 - d0) * estop.f);
      legs.push({ t0: t, t1, d0, d1: dm });
      Object.assign(estop, { t0: t1, t1: t1 + estop.len, d: dm });
      t = estop.t1;
      legs.push({ t0: t, t1: q(t + lg * (1 - estop.f)), d0: dm, d1 });
      t = legs[legs.length - 1].t1;
    } else {
      legs.push({ t0: t, t1: t + lg, d0, d1 });
      t += lg;
    }
    arr[i + 1] = t;
    if (i + 1 < b) {
      hold[i + 1] = [t, t + q(rr(0.35, 0.6))];
      t = hold[i + 1][1];
    }
  }
  const tA = t,
    tL = tA + 4 / 24,
    dur = tA + 2.8;
  // depth at time tt: the car steps on threes (8 drawings a second), the readout on ones
  function depthAt(tt) {
    if (tt <= legs[0].t0) return legs[0].d0;
    for (const g of legs)
      if (tt < g.t1) return tt < g.t0 ? g.d0 : g.d0 + (g.d1 - g.d0) * sm((tt - g.t0) / (g.t1 - g.t0));
    return legs[legs.length - 1].d1;
  }
  const moving = tt => legs.some(g => tt >= g.t0 && tt < g.t1);

  /* the poster: the title band (bh tall), then the row below it from y0 to y1: the section (sx, sy, sw, sh), the depth
     column (dx, dw) and the stops column (tx, tw). Portrait: the section under the band, then depth and stops side by
     side from y0 to y1 */
  function geo() {
    const land = W / H >= 1.15;
    if (land) {
      const y0 = H * 0.335,
        y1 = H * 0.975;
      return {
        land,
        s: Math.min(W / 1600, H / 900),
        bh: H * 0.3,
        sx: W * 0.025,
        sy: y0,
        sw: W * 0.47,
        sh: y1 - y0,
        dx: W * 0.525,
        dw: W * 0.21,
        tx: W * 0.765,
        tw: W * 0.21,
        y0,
        y1,
      };
    }
    return {
      land,
      s: Math.min(W / 900, H / 1400),
      bh: H * 0.2,
      sx: W * 0.04,
      sy: H * 0.218,
      sw: W * 0.92,
      sh: H * 0.425,
      dx: W * 0.04,
      dw: W * 0.43,
      tx: W * 0.52,
      tw: W * 0.44,
      y0: H * 0.665,
      y1: H * 0.985,
    };
  }

  /* ---------- the static section, drawn once per size and era into a layer just the section's size ---------- */
  /* In a close-up (the canvas holds part of the screen, magnified: core/canvas.js) the layer holds only the part of
     the section on the canvas, on whole device pixels from the section's corner, and is drawn again as the view
     moves. Returns the layer, the box it covers and the whole section's box (the same box but in a close-up). */
  let layer = null,
    lkey = '';
  function getLayer(g) {
    const m = X.getTransform(),
      k = Math.hypot(m.a, m.b) || 1,
      mg = Math.max(8, g.s * 8),
      full = [Math.floor(g.sx - mg), Math.floor(g.sy - mg), Math.ceil(g.sw + mg * 2), Math.ceil(g.sh + mg * 2)],
      box = zoomed() ? onCanvas(full, m, k) : full,
      key = [W, H, k.toFixed(3), E.id, fontKey(), ...box].join('|');
    if (key !== lkey) {
      lkey = key;
      layer = layer || document.createElement('canvas');
      layer.width = Math.max(1, Math.round(box[2] * k));
      layer.height = Math.max(1, Math.round(box[3] * k));
      const o = layer.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k);
        section(g);
      } finally {
        back();
      }
    }
    return [layer, box, full];
  }
  // the part of box [x, y, w, h] (CSS px) on the canvas, under m (k device px a CSS px)
  function onCanvas([x, y, w, h], m, k) {
    const span = (p, len, o, n) => {
        const a = Math.max(0, Math.floor(-(p * k + o))) / k,
          b = Math.min(len, Math.ceil(n - (p * k + o)) / k);
        return b > a ? [p + a, b - a] : [p, 0];
      },
      [x0, w0] = span(x, w, m.e, X.canvas.width),
      [y0, h0] = span(y, h, m.f, X.canvas.height);
    return [x0, y0, w0, h0];
  }
  function hatch(x, y, w, h, gap, c, lw = 1) {
    X.strokeStyle = c;
    X.lineWidth = lw;
    X.beginPath();
    for (let i = -h; i < w; i += gap) {
      X.moveTo(x + i, y + h);
      X.lineTo(x + i + h, y);
    }
    X.stroke();
  }
  function section(g) {
    const { sx, sy, sw, sh, s } = g,
      P = (u, v) => [sx + u * sw, sy + v * sh],
      lw = Math.max(1, s * 2.2),
      fs = clamp(sh * 0.02, 6, 17);
    X.save();
    X.beginPath();
    X.rect(sx, sy, sw, sh);
    X.clip();
    // rock under the armour: everything below it, cut by the cavern
    const [, ya] = P(0, 0.41);
    FR(sx, ya, sw, sy + sh - ya, A('a', 0.075));
    hatch(sx, ya, sw, sy + sh - ya, Math.max(5, sw * 0.011), A('a', 0.16));
    // strata: three wavy bands under the surface
    const wave = (v0, amp, f, p) => u => v0 + amp * Math.sin(u * f + p) + amp * 0.4 * Math.sin(u * f * 2.7 + p * 1.7);
    const bnd = [() => 0.1, wave(0.127, 0.006, 11, ph), wave(0.158, 0.007, 7, ph + 2), () => 0.19],
      band = (i, c) => {
        X.beginPath();
        for (let k = 0; k <= 60; k++) {
          const [x, y] = P(k / 60, bnd[i](k / 60));
          k ? X.lineTo(x, y) : X.moveTo(x, y);
        }
        for (let k = 60; k >= 0; k--) X.lineTo(...P(k / 60, bnd[i + 1](k / 60)));
        X.closePath();
        if (c) {
          X.fillStyle = c;
          X.fill();
        }
      };
    band(0, A('a', 0.26));
    band(1, A('a', 0.12));
    X.save();
    band(1, null);
    X.clip();
    hatch(sx, sy + sh * 0.1, sw, sh * 0.07, Math.max(4, sw * 0.008), A('a', 0.35));
    X.restore();
    band(2, A('b', 0.13));
    X.fillStyle = A('b', 0.45);
    for (let i = 0; i < 260; i++) {
      const u = hash(i * 1.7 + ph),
        v = bnd[2](u) + (0.19 - bnd[2](u)) * hash(i * 3.1 + 2);
      const [x, y] = P(u, v);
      X.fillRect(x, y, Math.max(1, s * 2), Math.max(1, s * 2));
    }
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = Math.max(1, s * 1.2);
    for (const i of [1, 2]) {
      X.beginPath();
      for (let k = 0; k <= 60; k++) {
        const [x, y] = P(k / 60, bnd[i](k / 60));
        k ? X.lineTo(x, y) : X.moveTo(x, y);
      }
      X.stroke();
    }
    // the armour: 22 plates
    const pt = 0.22 / NPL;
    for (let i = 0; i < NPL; i++) {
      const [, y] = P(0, 0.19 + i * pt);
      FR(sx, y, sw, sh * pt * 0.6, A('b', 0.3));
      FR(sx, y + sh * pt * 0.6, sw, sh * pt * 0.4, '#000');
    }
    // the cavern: an elliptical vault over a flat floor
    const [dx, dy] = P(DOME[0], DOME[1]),
      rx = DOME[2] * sw,
      ry = DOME[3] * sh,
      vault = () => {
        X.beginPath();
        X.ellipse(dx, dy, rx, ry, 0, Math.PI, Math.PI * 2);
        X.closePath();
      };
    vault();
    X.fillStyle = '#000';
    X.fill();
    // survey arcs inside the vault
    X.setLineDash([Math.max(2, s * 6), Math.max(2, s * 6)]);
    X.strokeStyle = A('a', 0.24);
    X.lineWidth = 1;
    for (const f of [0.84, 0.66]) {
      X.beginPath();
      X.ellipse(dx, dy, rx * f, ry * f, 0, Math.PI, Math.PI * 2);
      X.stroke();
    }
    X.setLineDash([]);
    vault();
    X.strokeStyle = A('a');
    X.lineWidth = lw * 1.3;
    X.stroke();
    // floor: the lake, a strip of forest, the headquarters
    X.beginPath();
    X.moveTo(...P(0.08, 0.83));
    X.quadraticCurveTo(...P(0.22, 0.88), ...P(0.36, 0.83));
    X.closePath();
    const lk = E.id === 'rb' ? 'b' : 'c';
    X.fillStyle = A(lk, 0.5);
    X.fill();
    X.strokeStyle = A(lk);
    X.lineWidth = Math.max(1, s * 1.5);
    X.stroke();
    X.fillStyle = A('g', 0.42);
    for (let i = 0; i < 11; i++) {
      const u = 0.815 + i * 0.012 + hash(i + ph) * 0.004,
        hh = 0.014 + hash(i * 2.3 + ph) * 0.012;
      X.beginPath();
      X.moveTo(...P(u - 0.007, 0.83));
      X.lineTo(...P(u, 0.83 - hh));
      X.lineTo(...P(u + 0.007, 0.83));
      X.fill();
    }
    const [pu, pv0, pv1, ph0] = PYR,
      pyr = () => {
        X.beginPath();
        X.moveTo(...P(pu, pv0));
        X.lineTo(...P(pu + ph0, pv1));
        X.lineTo(...P(pu - ph0, pv1));
        X.closePath();
      };
    pyr();
    X.fillStyle = A('a', 0.24);
    X.fill();
    X.save();
    pyr();
    X.clip();
    X.strokeStyle = A('a', 0.65);
    X.lineWidth = 1;
    for (let v = pv0 + 0.045; v < pv1; v += 0.034) {
      const [x0, y] = P(pu - ph0, v);
      L(x0, y, x0 + ph0 * 2 * sw, y);
    }
    L(...P(pu, pv0), ...P(pu, pv1));
    X.beginPath();
    X.moveTo(...P(pu, pv0));
    X.lineTo(...P(pu + ph0 * 0.17, pv0 + 0.03));
    X.lineTo(...P(pu - ph0 * 0.17, pv0 + 0.03));
    X.fillStyle = A('b');
    X.fill();
    X.restore();
    pyr();
    X.strokeStyle = A('b');
    X.lineWidth = lw;
    X.stroke();
    T('NERV', ...P(pu + ph0 * 0.42, 0.815), FB(fs * 0.85, 800), A('w', 0.8), 'center', 'middle');
    X.strokeStyle = A('a');
    X.lineWidth = lw;
    L(...P(0.03, 0.83), ...P(0.97, 0.83));
    // the inclined rail across the cavern: two rails, zig-zag bracing, pylons to the floor
    const [r0x, r0y] = P(0.25, 0.5),
      [r1x, r1y] = P(0.55, 0.8),
      rl = Math.hypot(r1x - r0x, r1y - r0y),
      nx = (-(r1y - r0y) / rl) * sh * 0.007,
      ny = ((r1x - r0x) / rl) * sh * 0.007;
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = Math.max(1, s * 1.4);
    L(r0x + nx, r0y + ny, r1x + nx, r1y + ny);
    L(r0x - nx, r0y - ny, r1x - nx, r1y - ny);
    X.lineWidth = 1;
    X.beginPath();
    const nz = Math.max(6, Math.round(rl / (sh * 0.016)));
    for (let i = 0; i <= nz; i++) {
      const f = i / nz,
        sg = i % 2 ? 1 : -1;
      X.lineTo(r0x + (r1x - r0x) * f + nx * sg, r0y + (r1y - r0y) * f + ny * sg);
    }
    X.stroke();
    X.lineWidth = Math.max(1, s * 1.6);
    for (const u of [0.33, 0.41, 0.49]) {
      const [x, y] = P(u, 0.5 + (u - 0.25));
      const [, fy] = P(u, 0.83);
      L(x, y + ny, x, fy);
      L(x - sw * 0.008, fy, x + sw * 0.008, fy);
    }
    // the levels under the floor, and the lowest chamber
    X.strokeStyle = A('a', 0.4);
    X.lineWidth = 1;
    for (let k = 0; k < 5; k++) {
      const v = 0.85 + k * 0.02;
      L(...P(0.42, v), ...P(0.76, v));
      T('B' + pad(k + 1), ...P(0.775, v), FT(fs * 0.7), A('a', 0.7), 'left', 'middle');
    }
    const [cx0, cy0] = P(0.5, 0.945);
    FR(cx0, cy0, sw * 0.12, sh * 0.03, A('r', 0.16));
    SR(cx0, cy0, sw * 0.12, sh * 0.03, A('r'), Math.max(1, s * 1.6));
    // the shafts cut through everything
    for (const [u, v0, v1] of [
      [0.25, 0.1, 0.5],
      [0.55, 0.8, 0.965],
    ]) {
      const [x, y0] = P(u - 0.011, v0),
        [, y1] = P(u, v1);
      FR(x, y0, sw * 0.022, y1 - y0, '#000');
      X.strokeStyle = A('w', 0.5);
      X.lineWidth = 1;
      L(x + sw * 0.004, y0, x + sw * 0.004, y1);
      L(x + sw * 0.018, y0, x + sw * 0.018, y1);
    }
    // the city on the surface; a lowered block keeps only its dashed outline
    for (const [u, w, h, down, ant] of city) {
      const [x, y] = P(u, 0.1 - h),
        bw = w * sw,
        bh = h * sh;
      if (down) {
        X.setLineDash([Math.max(2, s * 4), Math.max(2, s * 3)]);
        SR(x, y, bw, bh, A('a', 0.45), 1);
        X.setLineDash([]);
        FR(x, P(0, 0.1)[1] - Math.max(1, s * 3), bw, Math.max(1, s * 3), A('g', 0.8));
        continue;
      }
      FR(x, y, bw, bh, A('a', 0.2));
      SR(x, y, bw, bh, A('a'), Math.max(1, s * 1.3));
      X.fillStyle = A('a', 0.55);
      for (let wy = y + bh * 0.12; wy < y + bh - s * 4; wy += Math.max(3, s * 7))
        X.fillRect(x + bw * 0.25, wy, bw * 0.5, Math.max(1, s * 1.5));
      if (ant) {
        X.strokeStyle = A('a');
        X.lineWidth = 1;
        L(x + bw / 2, y, x + bw / 2, y - sh * 0.012);
      }
    }
    // hills at both ends, the surface line and the gate house over the shaft
    X.fillStyle = A('a', 0.12);
    X.beginPath();
    X.moveTo(...P(0, 0.1));
    X.lineTo(...P(0, 0.035));
    X.quadraticCurveTo(...P(0.03, 0.03), ...P(0.07, 0.1));
    X.moveTo(...P(1, 0.1));
    X.lineTo(...P(1, 0.045));
    X.quadraticCurveTo(...P(0.965, 0.04), ...P(0.92, 0.1));
    X.fill();
    X.strokeStyle = A('a');
    X.lineWidth = lw * 1.2;
    L(...P(0, 0.1), ...P(1, 0.1));
    const [gx, gy] = P(0.233, 0.083);
    FR(gx, gy, sw * 0.034, sh * 0.017, '#000');
    SR(gx, gy, sw * 0.034, sh * 0.017, A('b'), Math.max(1, s * 1.6));
    // section marks A and A′ at the ends of the surface line
    [
      [0.012, 'A'],
      [0.988, 'A′'],
    ].forEach(([u, m]) => {
      const [x, y] = P(u, 0.1);
      X.fillStyle = A('w');
      X.beginPath();
      X.moveTo(x - fs * 0.45, y - fs * 1.4);
      X.lineTo(x + fs * 0.45, y - fs * 1.4);
      X.lineTo(x, y - fs * 0.55);
      X.fill();
      T(m, x, y - fs * 1.9, FB(fs, 800), A('w'), 'center', 'middle');
    });
    // armour plate numbers down the right edge, and the callout
    for (const i of [1, 6, 11, 16, 22]) {
      const [x, y] = P(0.975, 0.19 + (i - 1) * pt + pt * 0.32);
      FR(x - fs * 1.7, y - fs * 0.55, fs * 1.75, fs * 1.1, '#000');
      T(pad(i), x, y, FT(fs * 0.85), A('b'), 'right', 'middle');
    }
    callout(...P(0.69, 0.255), fs * 1.05, ['特殊装甲板 22層', 'ARMOUR PLATES × 22'], 'b');
    callout(...P(0.07, 0.6), fs * 0.95, ['地下空洞', 'GEOFRONT CAVERN'], 'a');
    // the depth scale up the left edge: a tick every 50 m, a figure every 200 m
    const rx0 = sx + sw * 0.006;
    X.strokeStyle = A('w', 0.75);
    X.lineWidth = 1;
    L(rx0, P(0, 0.1)[1], rx0, P(0, 0.97)[1]);
    for (let d = 0; d <= 1350; d += 50) {
      const y = P(0, vOf(d))[1],
        mj = d % 200 === 0;
      L(rx0, y, rx0 + (mj ? fs * 0.8 : fs * 0.4), y);
      if (mj) {
        const s2 = d ? '−' + d : '±0';
        FR(rx0 + fs * 0.9, y - fs * 0.5, MW(s2, FT(fs * 0.8)) + fs * 0.3, fs, '#000');
        T(s2, rx0 + fs * 1, y, FT(fs * 0.8), A('w', 0.85), 'left', 'middle');
      }
    }
    X.restore();
    T('縮尺不同', sx + sw - fs * 0.4, sy + sh - fs * 1.7, FM(fs * 0.8, 700), A('a', 0.7), 'right', 'middle');
    T('NOT TO SCALE', sx + sw - fs * 0.4, sy + sh - fs * 0.7, FB(fs * 0.62, 800), A('a', 0.7), 'right', 'middle');
    SR(sx, sy, sw, sh, A('a', 0.75), Math.max(1, s * 1.5));
    brackets(sx - s * 5, sy - s * 5, sw + s * 10, sh + s * 10, Math.max(6, s * 22), A('a'), Math.max(1.5, s * 3));
  }
  function callout(x, y, fs, [j, e], k) {
    const fj = FM(fs, 900),
      fe = FB(fs * 0.72, 800),
      w = Math.max(MW(j, fj), MW(e, fe)) + fs,
      h = fs * 2.35;
    FR(x, y, w, h, 'rgba(0,0,0,.8)');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A(k), Math.max(1, fs * 0.09));
    T(j, x + fs * 0.5, y + fs * 0.85, fj, A(k), 'left', 'middle');
    T(e, x + fs * 0.5, y + fs * 1.8, fe, A(k), 'left', 'middle');
  }

  /* ---------- live parts ---------- */
  // labels, tags and digits come from a cache of small pre-drawn images at device resolution (cleared when the size
  // or era changes): text is the dearest thing on this screen to draw every frame
  const chips = new Map();
  let ckey = '',
    ck = 1;
  function chip(key, make) {
    const m = X.getTransform(),
      k = Math.hypot(m.a, m.b) || 1,
      sk = [W, H, k.toFixed(3), E.id, fontKey()].join('|');
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(key);
    if (!c) {
      const { w, h, draw } = make();
      // too large to be worth a picture in a close-up (the view magnifies the screen): drawn directly (at the whole
      // screen some chips are panel-wide, past CHIP on a 4K screen, and stay pictures)
      if (zoomed() && (w * k > CHIP || h * k > CHIP)) return { w, h, draw };
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (chips.size > 400) chips.clear();
      c = { cv, w, h };
      chips.set(key, c);
    }
    return c;
  }
  // blit a chip with its top-left at x, y, snapped to the device pixel grid so the text stays sharp
  function put(c, x, y) {
    if (c.cv)
      X.drawImage(
        c.cv,
        (Math.round(x * ck) - 1) / ck,
        (Math.round(y * ck) - 1) / ck,
        c.cv.width / ck,
        c.cv.height / ck
      );
    else {
      X.save();
      X.translate(x, y);
      c.draw();
      X.restore();
    }
  }
  // a two-part tag (Mincho + condensed caps): mode 0 outline, 1 filled, 2 dim; returns its rect
  function tag(j, e, x, y, fs, mode, k, al = 'left', lim = null) {
    const c = chip(['t', j, e, fs.toFixed(1), mode, k].join('|'), () => {
        const fj = FM(fs, 900),
          fe = FB(fs * 0.78, 800),
          wj = j ? MW(j, fj) : 0,
          we = MW(e, fe),
          p = fs * 0.42,
          w = wj + we + p * (j ? 3 : 2),
          h = fs * 1.45;
        return {
          w,
          h,
          draw() {
            const cc = mode === 2 ? A(k, 0.42) : A(k),
              tc = mode === 1 ? '#000' : cc;
            if (mode === 1) FR(0, 0, w, h, cc);
            else {
              FR(0, 0, w, h, 'rgba(0,0,0,.82)');
              SR(0.5, 0.5, w - 1, h - 1, cc, Math.max(1, fs * 0.1));
            }
            if (j) T(j, p, h / 2 + fs * 0.04, fj, tc, 'left', 'middle');
            T(e, w - p, h / 2 + fs * 0.06, fe, tc, 'right', 'middle');
          },
        };
      }),
      bx0 = al === 'right' ? x - c.w : al === 'center' ? x - c.w / 2 : x,
      // kept inside lim (the section) when given
      bx = lim ? clamp(bx0, lim[0] + 2, Math.max(lim[0] + 2, lim[1] - c.w - 2)) : bx0;
    put(c, bx, y - c.h / 2);
    return [bx, y - c.h / 2, c.w, c.h];
  }
  // what each stop's tag shows now: 0 outline, 1 filled, 2 dim; with its colour
  function stopState(i, lt) {
    if (i < a || i > b) return [2, 'a'];
    if (i === a) return lt < legs[0].t0 ? [1, 'g'] : [2, 'a'];
    const t0 = arr[i] - 3 / 24,
      t1 = i === b ? tL : hold[i] ? hold[i][1] : arr[i] + 0.4;
    if (lt < t0) {
      const nx = ST.findIndex((s, k) => k > a && k <= b && arr[k] > lt);
      return nx === i ? [flip(lt, 3) ? 1 : 0, 'b'] : [0, 'a'];
    }
    if (lt < t1) return [flip(lt, 12) ? 1 : 0, 'g'];
    return i === b ? [1, 'g'] : [2, 'a'];
  }
  function status(lt) {
    if (estop && lt >= estop.t0 && lt < estop.t1) return ['緊急停止', 'EMERGENCY STOP', 'r', flip(lt, 6) ? 1 : 0];
    if (lt >= tL) return ['固定完了', 'LOCK', 'g', strobe(lt - tL, 24, [3, 3, 3, 3, 3]) ? 1 : 0];
    if (lt < legs[0].t0) return ['待機', 'STANDBY', 'a', 0];
    if (lt >= tA) return ['到着', 'ARRIVED', 'g', 1];
    if (moving(lt)) return ['下降中', 'DESCENDING', 'b', flip(lt, 2) ? 1 : 0];
    return ['停止', 'HOLD', 'b', 0];
  }

  // the band's field: red while the emergency stop holds (swapping with the normal field at 2 Hz), green on arrival
  // and the lock (the lock comes in over five 5-frame cels, then holds)
  function fieldKey(lt) {
    // the normal field is orange; in EoE, whose orange is nearly the alarm red, it is amber
    const n = E.id === 'eoe' ? 'b' : 'a';
    if (estop && lt >= estop.t0 && lt < estop.t1) return flip(lt - estop.t0, 4) ? 'r' : n;
    if (lt >= tL) return strobe(lt - tL, 24, [5, 5, 5, 5, 5]) ? 'g' : n;
    if (lt >= tA) return 'g';
    return n;
  }
  // the next stop the car is bound for (or the last one, once there)
  const nextStop = lt => {
    const nx = ST.findIndex((st, k) => k > a && k <= b && arr[k] > lt);
    return nx < 0 ? b : nx;
  };

  /* the title band across the top: a flat colour field, the title in giant black type (cached pictures), the car's
     stamp and a hazard edge at the right; the status line is a black slot along its foot */
  function band(g, lt, d) {
    const { land, bh } = g,
      mx = W * (land ? 0.025 : 0.04),
      fk = fieldKey(lt),
      lh = H * (land ? 0.052 : 0.04),
      ly = bh - lh - H * (land ? 0.02 : 0.012),
      ink = '#000';
    FR(0, 0, W, bh, A(fk, 0.86));
    const tj = '本部 断面図',
      te = 'HQ CROSS-SECTION',
      ts = 'SECTION A–A′ // 縦断面';
    if (land) {
      const st = W * 0.14,
        sx0 = W - mx - W * 0.035 - st,
        kf = Math.min(ly * 0.78, fit(tj, FM, W * 0.44, 999)),
        kw = MW(tj, FM(kf)),
        ex = mx + kw + W * 0.022,
        ew = sx0 - ex - W * 0.02,
        ef = Math.min(
          kf * 0.44,
          fit(te, z => FB(z, 900), ew, 999, 0.86)
        ),
        cy = ly * 0.52;
      TI(tj, mx, cy, FM(kf), ink, 'left', 'middle', 1, kf * 0.012);
      TI(te, ex, cy - ef * 0.32, FB(ef, 900), ink, 'left', 'middle', 0.86);
      TI(
        ts,
        ex,
        cy + ef * 0.62,
        FC(
          Math.min(
            ef * 0.5,
            fit(ts, z => FC(z, 700), ew, 999)
          ),
          700
        ),
        ink,
        'left',
        'middle'
      );
      // the car's stamp: a black block with the band's colour knocked through
      const sy0 = ly * 0.16,
        sh0 = ly * 0.72;
      FR(sx0, sy0, st, sh0, ink);
      TI('昇降機', sx0 + st / 2, sy0 + sh0 * 0.32, FM(Math.min(sh0 * 0.3, st * 0.26)), A(fk), 'center', 'middle');
      TI(
        'CAR ' + pad(car),
        sx0 + st / 2,
        sy0 + sh0 * 0.72,
        FB(Math.min(sh0 * 0.32, st * 0.2), 900),
        A(fk),
        'center',
        'middle',
        0.9
      );
      stripes(W - mx - W * 0.022, sy0, W * 0.022, sh0, ink, Math.max(3, W * 0.006), 0);
    } else {
      const kf = Math.min(H * 0.07, fit(tj, FM, W - 2 * mx, 999)),
        ef = Math.min(
          H * 0.026,
          fit(te, z => FB(z, 900), W * 0.6, 999, 0.86)
        );
      TI(tj, mx, H * 0.046, FM(kf), ink, 'left', 'middle', 1, kf * 0.012);
      TI(te, mx, H * 0.1, FB(ef, 900), ink, 'left', 'middle', 0.86);
      TI(
        ts,
        mx,
        H * 0.127,
        FC(
          Math.min(
            ef * 0.55,
            fit(ts, z => FC(z, 700), W * 0.6, 999)
          ),
          700
        ),
        ink,
        'left',
        'middle'
      );
      const st = W * 0.28,
        sx0 = W - mx - st;
      FR(sx0, H * 0.087, st, H * 0.047, ink);
      TI(
        'CAR ' + pad(car),
        sx0 + st / 2,
        H * 0.111,
        FB(Math.min(H * 0.026, st * 0.2), 900),
        A(fk),
        'center',
        'middle',
        0.9
      );
    }
    // the status line: the state tag, what the car is passing, the next stop
    FR(mx, ly, W - 2 * mx, lh, ink);
    const [sj, se, sk, sm2] = status(lt),
      fs = lh * (land ? 0.56 : 0.46),
      lim = [mx, W - mx];
    let x = mx + lh * 0.25;
    if (land) {
      put(
        chip('sl|' + lh.toFixed(1), () => ({
          w: lh * 3.2,
          h: lh,
          draw() {
            T('状態', 0, lh * 0.36, FM(lh * 0.3), A('a', 0.85), 'left', 'middle');
            T('STATUS', 0, lh * 0.74, FB(lh * 0.24, 800), A('a', 0.85), 'left', 'middle');
          },
        })),
        x,
        ly
      );
      x += lh * 1.9;
    }
    const r1 = tag(sj, se, x, ly + lh / 2, fs, sm2, sk, 'left', lim);
    x = r1[0] + r1[2] + lh * 0.4;
    const pz = passing(d, lt);
    // what the car is passing, a size smaller if it would not fit in the rest of the line (its width as tag() makes it)
    if (pz) {
      const tw = z => MW(pz[0], FM(z, 900)) + MW(pz[1], FB(z * 0.78, 800)) + z * 0.42 * 3,
        room = W - mx - lh * 0.25 - x,
        z = tw(fs * 0.8) <= room ? fs * 0.8 : fs * 0.62;
      if (tw(z) <= room) tag(pz[0], pz[1], x, ly + lh / 2, z, 0, 'a', 'left', lim);
    }
    if (land) {
      const ns = nextStop(lt),
        [m, k] = stopState(ns, lt),
        r2 = tag(ST[ns].j, ST[ns].e, W - mx - lh * 0.25, ly + lh / 2, fs * 0.8, m, k, 'right', lim);
      put(
        chip('nx|' + (lt >= tA) + '|' + lh.toFixed(1), () => ({
          w: lh * 2.6,
          h: lh,
          draw: () =>
            T(
              lt >= tA ? 'ARRIVED' : 'NEXT ▶',
              lh * 2.5,
              lh * 0.52,
              FB(lh * 0.34, 800),
              A('a', 0.85),
              'right',
              'middle'
            ),
        })),
        r2[0] - lh * 2.7,
        ly
      );
    }
  }

  // the depth column: 深度 DEPTH, the seven-segment depth, the car's particulars, a stepped gauge of the whole drop
  function depthCol(g, lt, d, dq) {
    const { land, dx, dw, y0, y1 } = g,
      ch = y1 - y0,
      off = A('a', 0.07),
      hf = Math.min(ch * (land ? 0.062 : 0.075), dw * 0.12);
    put(
      chip('dl|' + hf.toFixed(1) + '|' + dw.toFixed(0), () => ({
        w: dw,
        h: hf * 1.6,
        draw() {
          TS('深度', 0, hf * 0.72, FM(hf), A('a'), hf * 0.02, 'left', 'middle');
          T('DEPTH', MW('深度', FM(hf)) + hf * 0.35, hf * 0.78, FB(hf * 0.62, 800), A('a'), 'left', 'middle');
          T('METRES', dw, hf * 0.78, FB(hf * 0.55, 800), A('a', 0.7), 'right', 'middle');
          FR(0, hf * 1.5, dw, 1, A('a', 0.6));
        },
      })),
      dx,
      y0
    );
    const rh0 = Math.min(dw / 3.5, ch * (land ? 0.19 : 0.2)),
      ry = y0 + hf * 1.6 + rh0 * 0.16,
      rw = readout(dx, ry, rh0, dq, A('g'), off);
    T('m', dx + rw + rh0 * 0.1, ry + rh0, FB(rh0 * 0.38, 800), A('g'), 'left', 'alphabetic');
    // the car's particulars
    const lines = [
        `CAR ${pad(car)} // ${kind}`,
        `LOAD ${load.toLocaleString('en-US')} kg`,
        `ROUTE ${ST[a].e} → ${ST[b].e}`,
        `GATE-${pad(gate)} // MAGI LINK OK`,
      ],
      lf = Math.min(ch * (land ? 0.04 : 0.05), fit(lines[2], FT, dw, 999)),
      ly0 = ry + rh0 * 1.22;
    put(
      chip('cl|' + lf.toFixed(1) + '|' + dw.toFixed(0), () => ({
        w: dw,
        h: lf * 1.3 * lines.length,
        draw: () => lines.forEach((l, i) => T(l, 0, lf * (0.65 + i * 1.3), FT(lf), A('a', 0.9), 'left', 'middle')),
      })),
      dx,
      ly0
    );
    // the gauge: 27 blocks of 50 m lit down to the car, the route's stops ticked beside it
    const gy0 = ly0 + lf * 1.3 * lines.length + ch * 0.04,
      n = 27,
      lit = Math.floor((d + 25) / 50),
      sf = Math.min(ch * 0.035, dw * 0.075);
    if (land) {
      const gw = Math.max(5, dw * 0.09),
        sp = (y1 - gy0) / n,
        yd = dd => gy0 + (dd / 1350) * (y1 - gy0);
      for (let i = 0; i < n; i++) FR(dx, gy0 + i * sp + 1, gw, Math.max(1, sp - 2), i < lit ? A('g') : A('a', 0.14));
      for (let i = a; i <= b; i++) {
        const [m, k] = stopState(i, lt),
          y = yd(ST[i].d),
          c = m === 2 ? A(k, 0.45) : A(k);
        FR(dx + gw + 2, y - 0.5, gw * 0.7, 1.5, c);
        put(
          chip(['gl', i, m, k, sf.toFixed(1)].join('|'), () => ({
            w: sf * 6.4,
            h: sf * 1.3,
            draw() {
              if (m === 1) FR(0, 0, sf * 6.4, sf * 1.3, c);
              const tc = m === 1 ? '#000' : c;
              T(pad(i + 1), sf * 0.3, sf * 0.68, FB(sf, 900), tc, 'left', 'middle');
              T(ST[i].d ? '−' + pad(ST[i].d, 4) : '±0000', sf * 2.2, sf * 0.68, FT(sf * 0.95), tc, 'left', 'middle');
            },
          })),
          dx + gw * 1.9 + 4,
          y - sf * 0.65
        );
      }
      // the car's marker
      const y = yd(d);
      X.fillStyle = A('w');
      X.beginPath();
      X.moveTo(dx - 3, y);
      X.lineTo(dx - 3 - gw * 0.8, y - gw * 0.55);
      X.lineTo(dx - 3 - gw * 0.8, y + gw * 0.55);
      X.fill();
      return;
    }
    const gh = Math.max(5, Math.min((y1 - gy0) * 0.45, ch * 0.1)),
      gy = y1 - gh,
      sp = dw / n,
      xd = dd => dx + (dd / 1350) * dw;
    for (let i = 0; i < n; i++) FR(dx + i * sp + 0.5, gy, Math.max(1, sp - 1.5), gh, i < lit ? A('g') : A('a', 0.14));
    for (let i = a; i <= b; i++) {
      const [m, k] = stopState(i, lt),
        x = xd(ST[i].d);
      FR(x - 0.5, gy - gh * 0.45, 1.5, gh * 0.4, m === 2 ? A(k, 0.45) : A(k));
    }
    const x = xd(d);
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(x, gy - 2);
    X.lineTo(x - gh * 0.4, gy - 2 - gh * 0.55);
    X.lineTo(x + gh * 0.4, gy - 2 - gh * 0.55);
    X.fill();
  }

  // the stops: one block a stop, the next one flashing as the car nears it, each lit as the car holds there
  function stopsCol(g, lt) {
    const { land, tx, tw, y0, y1 } = g,
      ch = y1 - y0,
      hf = Math.min(ch * (land ? 0.05 : 0.065), tw * 0.09);
    put(
      chip('sh|' + hf.toFixed(1) + '|' + tw.toFixed(0), () => ({
        w: tw,
        h: hf * 1.6,
        draw() {
          TS('停止階', 0, hf * 0.72, FM(hf), A('a'), hf * 0.02, 'left', 'middle');
          T('STOPS', MW('停止階', FM(hf)) + hf * 0.35, hf * 0.78, FB(hf * 0.62, 800), A('a'), 'left', 'middle');
          T(`ROUTE ${pad(a + 1)} → ${pad(b + 1)}`, tw, hf * 0.78, FB(hf * 0.55, 800), A('a', 0.7), 'right', 'middle');
          FR(0, hf * 1.5, tw, 1, A('a', 0.6));
        },
      })),
      tx,
      y0
    );
    const top = y0 + hf * 1.9,
      rh = (y1 - top) / ST.length,
      h = rh * 0.86;
    ST.forEach((st, i) => {
      const [m, k] = stopState(i, lt);
      put(
        chip(['row', i, m, k, h.toFixed(1), tw.toFixed(0)].join('|'), () => ({
          w: tw,
          h,
          draw() {
            const c = m === 2 ? A(k, 0.4) : A(k),
              tc = m === 1 ? '#000' : c,
              nf = FB(h * 0.56, 900),
              x1 = h * 0.16 + MW('00', nf) + h * 0.24;
            if (m === 1) FR(0, 0, tw, h, c);
            else SR(0.5, 0.5, tw - 1, h - 1, c, Math.max(1, h * 0.035));
            T(pad(i + 1), h * 0.16, h * 0.54, nf, tc, 'left', 'middle');
            T(st.j, x1, h * 0.33, FM(h * 0.31, 900), tc, 'left', 'middle');
            T(st.d ? '−' + pad(st.d, 4) : '±0000', tw - h * 0.14, h * 0.33, FT(h * 0.28), tc, 'right', 'middle');
            T(st.e, x1, h * 0.73, FB(h * 0.25, 800), tc, 'left', 'middle');
          },
        })),
        tx,
        top + i * rh
      );
    });
  }
  // seven-segment depth: a minus bar and four digits
  function readout(x, y, h, d, on, off) {
    const t = h * 0.19,
      str = pad(Math.round(d), 4);
    FR(x, y + h / 2 - t / 2, h * 0.34, t, d > 0 ? on : off);
    for (let i = 0; i < 4; i++)
      put(
        chip(['sd', str[i], h.toFixed(1), on].join('|'), () => ({
          w: h * 0.66,
          h,
          draw: () => seven(str[i], 0, 0, h, on, off),
        })),
        x + h * 0.5 + i * h * 0.66,
        y
      );
    return h * 0.5 + h * 0.52 * 4 + h * 0.14 * 3;
  }
  function passing(d, lt) {
    if (!moving(lt)) return null;
    if (d > 120 && d < 560) {
      const n = clamp(Math.floor(((d - 120) / 440) * NPL) + 1, 1, NPL);
      return [`第${n}装甲板`, 'PASSING ARMOUR ' + pad(n)];
    }
    if (d >= 700 && d < 1100) return ['地下空洞', 'PASSING CAVERN'];
    if (d < 120) return ['地層', 'PASSING STRATA'];
    return null;
  }

  return flickered({
    dur,
    draw(lt) {
      const g = geo(),
        { land, s, sx, sy, sw, sh } = g,
        P = (u, v) => [sx + u * sw, sy + v * sh],
        [lay, lb, fb] = getLayer(g),
        tq = quant(lt, 8),
        d = depthAt(tq),
        dq = depthAt(quant(lt, 24)),
        fs = clamp(sh * 0.021, 6, 18);
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('stat'));
      // the section prints in from the top in six steps on twos
      const rv = Math.min(1, (Math.floor(lt * 12) + 1) / 6);
      if (lb[2] && lb[3]) {
        // (in a close-up the layer holds part of the section: its rows above the section's top rv)
        const vis = lb === fb ? rv : clamp((fb[1] + fb[3] * rv - lb[1]) / lb[3], 0, 1);
        if (rv >= 1) X.drawImage(lay, lb[0], lb[1], lb[2], lb[3]);
        else if (lt >= 2 / 24 && vis > 0)
          X.drawImage(lay, 0, 0, lay.width, lay.height * vis, lb[0], lb[1], lb[2], lb[3] * vis);
      }
      // the title band, with the status line in its foot
      if (lt >= 2 / 24) band(g, lt, d);
      if (lt < 0.5) return;
      // the route: ahead dashed, behind lit
      const va = ST[a].v,
        vb = ST[b].v,
        vc = vOf(d),
        ahead = route(vc, vb).map(p => P(...p)),
        done = route(va, vc).map(p => P(...p));
      X.lineCap = 'butt';
      X.strokeStyle = A('g', 0.7);
      X.lineWidth = Math.max(1, s * 2);
      X.setLineDash([Math.max(3, s * 8), Math.max(3, s * 6)]);
      X.beginPath();
      ahead.forEach((p, i) => (i ? X.lineTo(...p) : X.moveTo(...p)));
      X.stroke();
      X.setLineDash([]);
      X.strokeStyle = A('g');
      X.lineWidth = Math.max(2, s * 5);
      X.beginPath();
      done.forEach((p, i) => (i ? X.lineTo(...p) : X.moveTo(...p)));
      X.stroke();
      // the plate the car is passing lights up
      if (moving(lt) && d > 120 && d < 560) {
        const n = clamp(Math.floor(((d - 120) / 440) * NPL), 0, NPL - 1),
          [, y] = P(0, 0.19 + n * (0.22 / NPL));
        FR(sx, y, sw, sh * (0.22 / NPL) * 0.6, A('w', 0.9));
      }
      // stop tags with their leaders
      ST.forEach((st, i) => {
        const [m, k] = stopState(i, lt),
          [x0, y0] = P(...onShaft(st.v)),
          [x1, y1] = P(st.at[0], st.at[1]);
        X.strokeStyle = m === 2 ? A(k, 0.4) : A(k);
        X.lineWidth = 1;
        L(x0, y0, x1, y1);
        FR(x0 - s * 3, y0 - s * 3, s * 6 + 1, s * 6 + 1, m === 2 ? A(k, 0.4) : A(k));
        tag(st.j, st.e, x1, y1, fs, m, k, st.at[2], [sx, sx + sw]);
      });
      // the car: upright on every leg, stepping on threes
      const [cx, cy] = P(...onShaft(vc)),
        cw = Math.max(5, sw * 0.02),
        ch = Math.max(7, sh * 0.026),
        es = estop && lt >= estop.t0 && lt < estop.t1,
        lock = lt >= tL;
      FR(cx - cw / 2, cy - ch / 2, cw, ch, es ? (flip(lt, 12) ? A('r') : '#000') : A('w'));
      SR(cx - cw / 2, cy - ch / 2, cw, ch, es ? A('r') : A('g'), Math.max(1, s * 2));
      if (moving(lt) && flip(lt, 12)) {
        X.fillStyle = A('g');
        X.beginPath();
        X.moveTo(cx - cw * 0.4, cy + ch * 0.7);
        X.lineTo(cx + cw * 0.4, cy + ch * 0.7);
        X.lineTo(cx, cy + ch * 1.15);
        X.fill();
      }
      // the car's tag sits on the side away from the nearest stop's tag
      const rs = vc >= 0.47 && vc < 0.9,
        ty = cy - ch * 0.2,
        tx = rs ? cx + cw * 1.1 : cx - cw * 1.1,
        ta = rs ? 'left' : 'right';
      if (es) tag('緊急停止', 'E-STOP', tx, ty, fs, flip(lt, 6) ? 1 : 0, 'r', ta);
      else if (lock)
        tag('', 'LOCK', cx + cw, cy - ch * 1.5, fs * 1.15, strobe(lt - tL, 24, [3, 3, 3, 3, 3]) ? 1 : 0, 'g', 'left');
      else tag('', 'CAR ' + pad(car), tx, ty, fs * 0.9, 0, 'w', ta);
      // the depth and stops columns
      if (lt >= 0.25) {
        depthCol(g, lt, d, dq);
        stopsCol(g, lt);
      }
      // sounds
      once('go', lt >= legs[0].t0, () => sfx('launch'));
      for (let i = a + 1; i < b; i++) once('st' + i, lt >= arr[i], () => sfx('relay'));
      if (estop) {
        once('es', lt >= estop.t0, () => sfx('ng'));
        once('er', lt >= estop.t1, () => sfx('relay'));
      }
      if (moving(lt) && d > 120 && d < 560) chatS('blip', 1400 + d);
      once('lock', lock, () => (sfx('lock'), sfx('stamp')));
    },
  });
});
