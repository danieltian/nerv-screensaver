import { DPR, H, W, X } from '../core/canvas.js';
import { E } from '../core/era.js';
import { TAU, mkOnce, pad, pick, shuffle } from '../core/util.js';
import { FB } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S42, v4-S01: an EVA schematic plate (vertical red → blue gradient over black negative-space line art) with a
   POSITION / ACCORDANCE print-out. The plate shows alone, then the header, then the rows print in accelerating
   bursts to 21 rows in ~1 s and hold; ~20 joint markers switch on with the rows and never blink. Layout in the
   1600×900 design space, measured from v1 #1790. */
// v4-S01 at true speed: [time, rows shown]
const BURSTS = [
  [0.44, 1],
  [0.46, 2],
  [0.58, 5],
  [0.94, 8],
  [1.06, 9],
  [1.08, 10],
  [1.2, 13],
  [1.34, 16],
  [1.39, 18],
  [1.42, 21],
];
const HEAD_T = 0.42,
  CYC = 5.5,
  PL = 300, // plate box
  PT = 106,
  PR = 1388,
  PB = 825,
  ROW0 = 70,
  PITCH = 37.6;
// right half of a front-view EVA, figure height 1 (horn tip 0, soles 1); parts mirror about x = 0
const FRONT = {
  neck: [0, 0.118, 0.02, 0.118, 0.026, 0.15, 0, 0.15],
  pylon: [0.056, 0.15, 0.064, 0.09, 0.092, 0.052, 0.114, 0.07, 0.13, 0.19, 0.084, 0.206],
  torso: [0, 0.145, 0.054, 0.148, 0.074, 0.205, 0.07, 0.3, 0.054, 0.36, 0.062, 0.42, 0, 0.43],
  upper: [0.092, 0.212, 0.13, 0.208, 0.132, 0.335, 0.104, 0.34],
  fore: [0.106, 0.348, 0.134, 0.342, 0.142, 0.47, 0.116, 0.476],
  hand: [0.116, 0.482, 0.142, 0.476, 0.15, 0.52, 0.13, 0.534],
  hips: [0, 0.428, 0.064, 0.422, 0.076, 0.48, 0.014, 0.5, 0, 0.5],
  thigh: [0.016, 0.502, 0.076, 0.486, 0.07, 0.662, 0.026, 0.668],
  knee: [0.022, 0.672, 0.073, 0.666, 0.07, 0.714, 0.025, 0.718],
  shin: [0.026, 0.722, 0.07, 0.718, 0.06, 0.93, 0.031, 0.934],
  foot: [0.02, 0.94, 0.064, 0.936, 0.082, 1, 0.014, 1],
};
const HEADS = {
  // EVA-01: narrow jaw, a single horn
  'EVA-01': [
    [0, 0.06, 0.028, 0.066, 0.04, 0.092, 0.03, 0.112, 0.012, 0.124, 0, 0.124],
    [0, 0, 0.007, 0.066, 0, 0.07],
  ],
  // EVA-00: a round helmet with one lens
  'EVA-00': [[0, 0.052, 0.03, 0.058, 0.042, 0.085, 0.036, 0.114, 0.014, 0.124, 0, 0.124]],
  // EVA-02: wider head with the two side horns
  'EVA-02': [
    [0, 0.062, 0.03, 0.066, 0.042, 0.09, 0.034, 0.114, 0.012, 0.124, 0, 0.124],
    [0.03, 0.07, 0.07, 0.03, 0.044, 0.086],
  ],
};
// side view, facing left: [polygon] in the same units (x from the body axis)
const SIDE = [
  [-0.03, 0.06, 0.01, 0.055, 0.03, 0.08, 0.024, 0.115, -0.006, 0.124, -0.034, 0.1],
  [-0.05, 0.075, -0.03, 0.06, -0.026, 0.08],
  [-0.004, 0.12, 0.02, 0.12, 0.024, 0.15, -0.006, 0.15],
  [-0.036, 0.15, 0.04, 0.142, 0.07, 0.2, 0.05, 0.31, 0.046, 0.42, -0.03, 0.43, -0.05, 0.3, -0.05, 0.2],
  [0.02, 0.105, 0.075, 0.1, 0.085, 0.2, 0.03, 0.2],
  [-0.012, 0.2, 0.026, 0.2, 0.03, 0.34, -0.004, 0.345],
  [-0.004, 0.35, 0.03, 0.345, 0.012, 0.47, -0.02, 0.468],
  [-0.022, 0.474, 0.012, 0.476, 0.006, 0.53, -0.024, 0.52],
  [-0.03, 0.43, 0.046, 0.425, 0.05, 0.5, -0.03, 0.5],
  [-0.03, 0.5, 0.04, 0.5, 0.03, 0.67, -0.024, 0.672],
  [-0.028, 0.676, 0.034, 0.674, 0.026, 0.72, -0.03, 0.718],
  [-0.024, 0.724, 0.024, 0.724, 0.024, 0.93, -0.012, 0.934],
  [-0.05, 0.94, 0.03, 0.94, 0.034, 1, -0.054, 1],
];

EV('schematic', { tv: 2, eoe: 1, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    unit = pick(['EVA-01', 'EVA-01', 'EVA-01', 'EVA-00', 'EVA-02']),
    s = Math.min(W / 1600, H / 900),
    ox = (W - 1600 * s) / 2,
    oy = (H - 900 * s) / 2,
    q = s * DPR, // offscreen px per design unit
    rb = E.id === 'rb',
    joints = [];
  // ---- the plate, drawn once ----
  const pc = document.createElement('canvas');
  pc.width = Math.max(2, Math.ceil((PR - PL) * q));
  pc.height = Math.max(2, Math.ceil((PB - PT) * q));
  const o = pc.getContext('2d');
  o.scale(q, q);
  o.translate(-PL, -PT);
  const gr = o.createLinearGradient(0, PT, 0, PB);
  // v4-S01: dark brick red at the top, a narrow yellow band, deep blue at the bottom
  (rb
    ? [
        [0, '#a01040'],
        [0.2, '#d03a40'],
        [0.4, '#d0a040'],
        [0.55, '#50c080'],
        [0.75, '#3070e0'],
        [1, '#4020c0'],
      ]
    : [
        [0, '#a01c10'],
        [0.17, '#c44a10'],
        [0.35, '#c8c028'],
        [0.48, '#88cc30'],
        [0.62, '#40c050'],
        [0.75, '#38a8d0'],
        [0.88, '#3050d0'],
        [1, '#2020a8'],
      ]
  ).forEach(([p, c]) => gr.addColorStop(p, c));
  const poly = (P, mx = 0, sx = 1) => {
    o.beginPath();
    for (let i = 0; i < P.length; i += 2) o.lineTo(mx + P[i] * sx, P[i + 1]);
    o.closePath();
  };
  const outline = [PL, PT, 1310, PT, PR, 176, PR, 676, 1318, 752, 1170, 752, 1170, PB, PL, PB];
  poly(outline);
  o.fillStyle = gr;
  o.fill();
  o.save();
  poly(outline);
  o.clip();
  o.fillStyle = '#000';
  // the black field the figures stand in, leaving a gradient frame and a header band
  o.fillRect(334, 196, 1026, 590);
  o.fillRect(1170, 752, 40, 40);
  // header band cut-outs: slots, a ring, the slanted ribs under the chamfer
  [
    [600, 124, 120, 22],
    [740, 124, 54, 22],
    [600, 158, 70, 18],
    [820, 140, 150, 16],
    [312, 214, 10, 60],
    [312, 300, 10, 120],
    [312, 450, 10, 40],
  ].forEach(([x, y, w, h]) => {
    o.beginPath();
    o.roundRect(x, y, w, h, Math.min(w, h) / 2);
    o.fill();
  });
  for (let i = 0; i < 5; i++) {
    poly([1150 + i * 34, 112, 1172 + i * 34, 112, 1220 + i * 34, 190, 1198 + i * 34, 190]);
    o.fill();
  }
  o.lineWidth = 9;
  o.strokeStyle = '#000';
  o.beginPath();
  o.arc(1040, 150, 22, 0, TAU);
  o.stroke();
  joints.push([1040, 150]);
  // the unit tab, top left: darker red with outlined letters
  o.fillStyle = 'rgba(40,0,0,.45)';
  o.beginPath();
  o.roundRect(352, 118, 220, 58, 8);
  o.fill();
  o.font = FB(40, 900);
  o.textAlign = 'center';
  o.textBaseline = 'middle';
  o.lineWidth = 3;
  o.strokeStyle = '#1a0000';
  o.fillStyle = gr;
  o.fillText(unit, 462, 148);
  o.strokeText(unit, 462, 148);
  // ---- the figures, cut back out of the black field in the gradient ----
  o.fillStyle = gr;
  o.strokeStyle = '#000';
  o.lineJoin = 'round';
  const fig = (cx, top, h, back, core) => {
    const sc = h,
      head = HEADS[unit];
    for (const k of Object.keys(FRONT))
      for (const sx of [1, -1]) {
        poly(
          FRONT[k].map((v, i) => (i & 1 ? top + v * sc : v * sc)),
          cx,
          sx
        );
        o.fill();
        o.lineWidth = 3;
        o.stroke();
      }
    head.forEach((P, n) => {
      if (back && n) return;
      for (const sx of [1, -1]) {
        // heads drawn 1.35× about the neck: at plate scale the true proportion reads as a dot
        poly(
          P.map((v, i) => (i & 1 ? top + (0.124 - (0.124 - v) * 1.35) * sc : v * 1.35 * sc)),
          cx,
          sx
        );
        o.fill();
        o.lineWidth = 2;
        o.stroke();
      }
    });
    // armour seams
    o.lineWidth = 3;
    o.beginPath();
    if (back) {
      o.rect(cx - 0.022 * sc, top + 0.17 * sc, 0.044 * sc, 0.13 * sc); // entry-plug hatch
      o.moveTo(cx, top + 0.3 * sc);
      o.lineTo(cx, top + 0.42 * sc);
    } else {
      o.moveTo(cx - 0.05 * sc, top + 0.24 * sc);
      o.lineTo(cx, top + 0.28 * sc);
      o.lineTo(cx + 0.05 * sc, top + 0.24 * sc);
    }
    o.stroke();
    if (core) {
      o.lineWidth = 0.014 * sc;
      o.beginPath();
      o.ellipse(cx, top + 0.3 * sc, 0.11 * sc, 0.05 * sc, 0, 0, TAU);
      o.stroke();
      o.beginPath();
      o.ellipse(cx, top + 0.3 * sc, 0.05 * sc, 0.022 * sc, 0, 0, TAU);
      o.stroke();
    }
    for (const sx of [1, -1])
      for (const [x, y] of [
        [0.112, 0.21],
        [0.12, 0.342],
        [0.13, 0.478],
        [0.045, 0.5],
        [0.048, 0.69],
      ])
        joints.push([cx + sx * x * sc, top + y * sc]);
    if (core) joints.push([cx - 0.11 * sc, top + 0.3 * sc], [cx + 0.11 * sc, top + 0.3 * sc]);
  };
  // the cage: gantry beams and restraint pillars behind the units
  o.fillStyle = gr;
  [
    [334, 292, 1026, 16],
    [334, 528, 1026, 12],
    [556, 196, 14, 590],
    [772, 196, 14, 590],
    [990, 196, 14, 590],
  ].forEach(([x, y, w, h]) => {
    o.fillRect(x, y, w, h);
    o.strokeRect(x, y, w, h);
  });
  fig(450, 214, 560, false, false);
  fig(660, 206, 580, false, true);
  fig(880, 214, 560, true, false);
  // side view, plus the gantry ladder beside it
  const sx0 = 1230,
    st = 214,
    sh = 560;
  SIDE.forEach(P => {
    poly(
      P.map((v, i) => (i & 1 ? st + v * sh : v * sh)),
      sx0
    );
    o.fill();
    o.lineWidth = 3;
    o.stroke();
  });
  joints.push([sx0 + 0.008 * sh, st + 0.2 * sh], [sx0 + 0.01 * sh, st + 0.5 * sh], [sx0, st + 0.69 * sh]);
  o.fillRect(1052, 440, 10, 340);
  o.fillRect(1112, 440, 10, 340);
  for (let y = 460; y < 780; y += 34) o.fillRect(1052, y, 70, 8);
  // frame brackets at the left and right of the field, and the emblem ring at lower left
  poly([340, 230, 372, 230, 372, 244, 352, 244, 352, 420, 372, 420, 372, 434, 340, 434]);
  o.fill();
  poly([1352, 220, 1320, 220, 1320, 236, 1338, 236, 1338, 560, 1320, 560, 1320, 576, 1352, 576]);
  o.fill();
  o.lineWidth = 12;
  o.strokeStyle = gr;
  o.beginPath();
  o.arc(372, 650, 26, 0.6, TAU - 0.4);
  o.stroke();
  o.beginPath();
  o.arc(372, 650, 8, 0, TAU);
  o.fill();
  o.restore();
  // ---- the two print-out columns, rendered once with their heavy mint halo ----
  const txt = (w, lines, x, clipR) => {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w * q));
    c.height = Math.max(2, Math.ceil(900 * q));
    const g = c.getContext('2d');
    g.scale(q, q);
    g.font = FB(34, 800);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    for (const [blur, col, a] of [
      [26, '#2fa64a', 0.6],
      [9, '#3db258', 1],
      [0, '#a8ffc4', 1],
    ]) {
      g.shadowColor = col;
      g.shadowBlur = blur * q;
      g.globalAlpha = a;
      g.fillStyle = blur ? '#5fe08a' : col;
      lines.forEach((s, i) => {
        g.save();
        g.translate(x, ROW0 + i * PITCH);
        g.scale(0.9, 1);
        g.fillText(s, 0, 0);
        g.restore();
      });
    }
    return { c, w, clipR };
  };
  const rows = Array.from({ length: 21 }, (_, i) => `R-${pad(i + 1)} L-${pad(i + 1)}`),
    left = txt(300, ['POSITION', ...rows], 50),
    right = txt(260, ['', ...rows.map(() => 'ACCORDANCE')], 18);
  const order = shuffle(joints).slice(0, 21);
  // rows printed at time t (fractional while a burst's last row is half drawn)
  const shown = t => {
    let n = 0,
      prev = 0;
    for (const [bt, k] of BURSTS)
      if (t >= bt) {
        prev = n;
        n = k;
        if (t < bt + 1 / 48 && k - prev > 1) return k - 0.5;
      }
    return n;
  };
  const col = (L, x0, t, n) => {
    if (n <= 0 && t < HEAD_T) return;
    const rowsVis = 1 + Math.floor(n),
      half = n % 1 ? 1 : 0,
      hY = ROW0 + (rowsVis - 0.5 + half) * PITCH,
      dx = ox + x0 * s,
      dw = Math.min(L.w * s, L.clipR ? ox + 1600 * s - dx : 1e9);
    if (dw <= 0) return;
    const fh = Math.min(900, hY) * s;
    X.drawImage(L.c, 0, 0, (dw / s) * q, (fh / s) * q, dx, oy, dw, fh);
    if (half) {
      const ry = ROW0 + rowsVis * PITCH - PITCH / 2;
      X.drawImage(L.c, 0, ry * q, (dw / s) * q * 0.5, PITCH * q, dx, oy + ry * s, dw * 0.5, PITCH * s);
    }
  };
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const k = Math.floor(lt / CYC),
        t = lt - k * CYC;
      once('c' + k, true, () => sfx('chatter'));
      X.drawImage(pc, ox + PL * s, oy + PT * s, (PR - PL) * s, (PB - PT) * s);
      const n = shown(t),
        nr = shown(t - 1 / 48); // the right column starts one video frame later
      if (t >= HEAD_T) once('h' + k, true, () => sfx('relay'));
      if (n > 0) once('b' + k + '-' + Math.ceil(n), true, () => chatS('blip', 2000 + n * 40));
      col(left, 0, t, t >= HEAD_T ? n : -1);
      if (nr > 0) col(right, 1392, t, nr);
      // joint markers switch on with the rows and stay on
      const m = n > 0 ? Math.min(order.length, Math.ceil(n * 0.95) + 2) : 0;
      for (let i = 0; i < m; i++) {
        const [x, y] = order[i],
          px = ox + x * s,
          py = oy + y * s;
        X.fillStyle = '#ffa020';
        X.beginPath();
        X.arc(px, py, 9 * s, 0, TAU);
        X.fill();
        X.fillStyle = '#fff0a8';
        X.beginPath();
        X.arc(px, py, 3.8 * s, 0, TAU);
        X.fill();
      }
    },
  };
});
