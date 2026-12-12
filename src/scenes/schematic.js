import { H, VM, W, X } from '../core/canvas.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { E } from '../core/era.js';
import { TAU, clamp, mkOnce, pad, pick, shuffle } from '../core/util.js';
import { FB, FC } from '../core/type.js';
import { FR, crtFlicker } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S42, v4-S01: a unit schematic plate with a POSITION / ACCORDANCE print-out. As in the footage the plate is the
   gradient (banding sampled from both videos) and everything on it is black negative space: five standing views of a
   unit, the gantry, a clamp arm, frames and slots, with thin gradient seams where black parts overlap. The plate shows
   alone, then the header, then the rows print in accelerating bursts to 21 rows in ~1 s and hold; ~20 joint markers
   switch on with the rows and never blink. Layout in the 1600×900 design space, measured from v1 #1790. The unit and
   the machinery are original drawings (a tall, lean armoured giant, not the one in the footage); only the screen's
   composition, colours, line conventions and timing follow the reference. */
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
  ROW0 = 91, // the POSITION header's centre; R-01 … R-21 follow at PITCH
  PITCH = 37.6,
  SEG = 10, // line segments per curve when a path is flattened
  // portrait: the print-out block under the plate. In its own canvases' units: the rows from RT (the header's glow)
  // to the foot, the ACCORDANCE column RX to the right of the POSITION column, the text from x 57 to CW + 57
  PG = 34,
  RT = 64,
  RX = 320,
  CW = 623;

// ---- the unit: an original armoured giant. Shapes are SVG-style paths (absolute M L Q C Z) in units of its height
// (crest y = 0, soles y = 1), flattened to points once. Kinds:
//   c  a centre part, drawn as its right half from the axis back to the axis and mirrored into one shape
//   m  a part on the right, drawn on both sides        p  a single part (side view)
//   k  a visor slot on the right (both sides)          K  a single visor slot
const pts = d => {
  const tk = d.trim().split(/[\s,]+/),
    P = [];
  let i = 0,
    c = 'M',
    x = 0,
    y = 0;
  const n = () => +tk[i++];
  while (i < tk.length) {
    if (/[A-Z]/.test(tk[i])) c = tk[i++];
    if (c === 'Z') continue;
    if (c === 'M' || c === 'L') {
      x = n();
      y = n();
      P.push([x, y]);
    } else {
      const a = [x, y, n(), n(), n(), n()];
      if (c === 'C') a.push(n(), n());
      for (let k = 1; k <= SEG; k++) {
        const t = k / SEG,
          u = 1 - t;
        P.push(
          c === 'Q'
            ? [u * u * a[0] + 2 * u * t * a[2] + t * t * a[4], u * u * a[1] + 2 * u * t * a[3] + t * t * a[5]]
            : [
                u * u * u * a[0] + 3 * u * u * t * a[2] + 3 * u * t * t * a[4] + t * t * t * a[6],
                u * u * u * a[1] + 3 * u * u * t * a[3] + 3 * u * t * t * a[5] + t * t * t * a[7],
              ]
        );
      }
      [x, y] = a.slice(-2);
    }
  }
  return P;
};
const parts = L => L.map(([k, d]) => [k, pts(d)]);

// front and back: legs, then the pelvis and trunk, then the head, then the arms over them
const LEGS = parts([
  ['m', 'M .013 .468 L .066 .41 Q .08 .5 .07 .6 L .062 .672 L .025 .676 Q .012 .58 .013 .468 Z'], // thigh
  ['m', 'M .026 .708 L .062 .704 Q .072 .77 .059 .85 L .049 .934 L .03 .936 Q .02 .82 .026 .708 Z'], // shin
  ['m', 'M .022 .668 L .064 .664 L .063 .708 L .044 .728 L .024 .712 Z'], // knee guard
  ['m', 'M .027 .928 L .051 .928 Q .062 .962 .068 1 L .014 1 Q .016 .962 .027 .928 Z'], // foot
]);
const TRUNK = parts([
  ['c', 'M 0 .35 L .042 .345 Q .058 .358 .065 .388 L .06 .416 L .036 .45 L .014 .482 L 0 .488'], // pelvis
  ['c', 'M 0 .318 L .046 .31 L .042 .348 L 0 .354'], // abdomen, two bands
  ['c', 'M 0 .282 L .05 .27 L .046 .31 L 0 .318'],
  ['c', 'M 0 .098 L .016 .098 L .02 .134 L 0 .136'], // neck
  ['c', 'M 0 .128 L .022 .126 Q .05 .128 .07 .146 L .081 .172 L .077 .225 Q .07 .258 .05 .27 L 0 .282'], // chest
]);
const DORSAL = parts([['c', 'M 0 .142 L .016 .142 L .02 .156 L .02 .286 L .014 .3 L 0 .302']]); // back view only
const ARMS = parts([
  ['m', 'M .084 .19 L .114 .196 Q .122 .26 .12 .318 L .098 .322 Q .09 .26 .084 .19 Z'], // upper arm
  ['m', 'M .1 .344 L .125 .34 Q .136 .4 .13 .468 L .112 .472 Q .1 .41 .1 .344 Z'], // forearm
  ['m', 'M .097 .318 L .121 .314 L .125 .344 L .101 .348 Z'], // elbow
  ['m', 'M .111 .47 L .132 .466 Q .142 .5 .139 .53 L .133 .558 L .12 .563 Q .11 .53 .111 .47 Z'], // hand
  ['m', 'M .09 .142 L .104 .07 L .116 .072 L .114 .148 Z'], // shoulder fin
  ['m', 'M .058 .15 Q .084 .126 .114 .136 L .133 .18 L .119 .222 L .096 .214 L .08 .19 Z'], // pauldron
]);
// heads by unit: front (f) and side (s, facing left)
const HEADS = Object.fromEntries(
  Object.entries({
    // a tall pointed helm whose cranium sweeps far back, a chevron visor
    'EVA-01': {
      f: [
        ['c', 'M 0 .014 Q .02 .022 .03 .048 L .034 .072 L .027 .093 L .012 .108 L 0 .11'],
        ['k', 'M .004 .058 L .03 .051 L .03 .06 L .006 .067 Z'],
      ],
      s: [
        ['p', 'M -.037 .07 Q -.034 .04 -.01 .03 Q .016 .02 .04 .015 L .053 .022 Q .046 .05 .03 .074 L .024 .09 L .008 .104 L -.014 .108 L -.03 .098 Z'],
        ['K', 'M -.038 .056 L -.016 .058 L -.018 .066 L -.037 .068 Z'],
      ],
    },
    // a smooth dome and a straight visor band
    'EVA-00': {
      f: [
        ['c', 'M 0 .028 Q .034 .03 .036 .066 L .032 .088 L .02 .102 L 0 .108'],
        ['k', 'M 0 .058 L .03 .058 L .029 .066 L 0 .066 Z'],
      ],
      s: [
        ['p', 'M -.034 .05 Q -.026 .028 0 .028 Q .03 .03 .032 .064 L .03 .086 L .008 .104 L -.016 .106 L -.03 .096 L -.036 .07 Z'],
        ['K', 'M -.037 .056 L -.02 .056 L -.02 .064 L -.036 .064 Z'],
      ],
    },
    // a squarer helm, cheek guards that flare out at the jaw, four visor slots
    'EVA-02': {
      f: [
        ['c', 'M 0 .03 L .024 .032 L .035 .046 L .037 .07 L .05 .092 L .03 .097 L .014 .108 L 0 .11'],
        ['k', 'M .005 .055 L .015 .055 L .015 .064 L .005 .064 Z'],
        ['k', 'M .019 .055 L .03 .055 L .029 .064 L .019 .064 Z'],
      ],
      s: [
        ['p', 'M -.035 .05 Q -.02 .03 .006 .032 Q .03 .034 .034 .06 L .03 .08 L .046 .1 L .006 .104 L -.014 .108 L -.03 .098 L -.037 .07 Z'],
        ['K', 'M -.038 .055 L -.016 .055 L -.017 .064 L -.037 .064 Z'],
      ],
    },
  }).map(([u, h]) => [u, { f: parts(h.f), s: parts(h.s) }])
);
// side view, facing left (front is -x)
const SIDE = parts([
  ['p', 'M -.034 .42 L .044 .42 Q .05 .55 .03 .672 L -.026 .676 Q -.05 .56 -.034 .42 Z'], // thigh
  ['p', 'M -.028 .712 L .032 .708 Q .05 .77 .033 .85 L .018 .932 L -.014 .934 Q -.026 .82 -.028 .712 Z'], // shin
  ['p', 'M -.034 .666 L .03 .662 L .032 .712 L -.02 .722 L -.042 .698 Z'], // knee guard
  ['p', 'M -.018 .926 L .022 .926 L .03 1 L -.078 1 Q -.07 .968 -.032 .954 Z'], // foot
  ['p', 'M .034 .138 L .058 .15 L .06 .28 L .038 .294 Z'], // dorsal housing
  ['p', 'M .004 .146 L .034 .078 L .043 .082 L .026 .152 Z'], // shoulder fin, behind the head
  ['p', 'M -.028 .35 L .033 .346 Q .056 .37 .054 .42 L .036 .462 L -.022 .472 Q -.042 .42 -.028 .35 Z'], // pelvis
  ['p', 'M -.032 .278 L .038 .27 L .033 .35 L -.028 .354 Q -.038 .32 -.032 .278 Z'], // abdomen
  ['p', 'M -.018 .096 L .016 .094 L .024 .136 L -.02 .136 Z'], // neck
  ['p', 'M -.03 .128 L .02 .124 Q .042 .14 .046 .18 L .04 .27 L -.03 .28 Q -.056 .25 -.06 .2 Q -.056 .15 -.03 .128 Z'], // chest
]);
const SIDE_ARM = parts([
  ['p', 'M -.016 .2 L .014 .2 Q .017 .26 .012 .32 L -.014 .322 Q -.02 .26 -.016 .2 Z'], // upper arm
  ['p', 'M -.017 .344 L .015 .342 Q .014 .41 .006 .47 L -.017 .472 Q -.027 .41 -.017 .344 Z'], // forearm
  ['p', 'M -.016 .318 L .014 .316 L .016 .346 L -.015 .348 Z'], // elbow
  ['p', 'M -.019 .468 L .006 .466 Q .012 .5 .006 .54 L -.006 .564 L -.018 .558 Q -.026 .51 -.019 .468 Z'], // hand
  ['p', 'M -.034 .152 Q -.022 .128 .008 .128 Q .034 .132 .038 .162 L .031 .2 L .004 .216 L -.026 .208 Z'], // pauldron
]);
// joints the markers sit on: right side of a front / back view, and the side view, in figure units
const JOINTS_F = [
    [0.1, 0.172], // shoulder
    [0.111, 0.331], // elbow
    [0.121, 0.469], // wrist
    [0.045, 0.45], // hip
    [0.043, 0.692], // knee
  ],
  JOINTS_S = [
    [0, 0.172],
    [0, 0.332],
    [-0.006, 0.469],
    [0.006, 0.44],
    [-0.004, 0.69],
  ];
// half-width scale of the near (+x) and far (−x) side in each view; the three-quarter view turns the unit to its left
const TURN = { f: [1, 1], core: [1, 1], b: [1, 1], q: [0.82, 0.5] };
// where the units stand: [axis x, crest y, height, view]. As in v1 #1790: five views across the bay at one scale, the
// legs running down to the base rail; the back view stands in the gantry bay behind the ladder, the side view in the
// framed bay at the right
const FIGS = [
  [494, 252, 600, 'f'],
  [668, 252, 600, 'core'],
  [846, 252, 600, 'q'],
  [1104, 252, 600, 'b'],
  [1290, 264, 466, 's'], // smaller, standing inside its framed bay
];
// the core housing of the centre view: [y, ring radius] in figure units
const CORE = [0.205, 0.044];

EV('schematic', { tv: 2, eoe: 1, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    unit = pick(['EVA-01', 'EVA-01', 'EVA-01', 'EVA-00', 'EVA-02']),
    rb = E.id === 'rb',
    joints = [
      [906, 142], // the clamp arm's pivot ring
      [1218, 256], // the clamp's jaw
    ];
  for (const [cx, top, h, v] of FIGS)
    if (v === 's') for (const [x, y] of JOINTS_S) joints.push([cx + x * h, top + y * h]);
    else
      for (const sx of [1, -1])
        for (const [x, y] of JOINTS_F) {
          // the far arm of the turned view is behind its body
          if (v === 'q' && sx < 0 && y < 0.44) continue;
          joints.push([cx + sx * TURN[v][sx > 0 ? 0 : 1] * x * h, top + y * h]);
        }
  joints.push(...[1, -1].map(sx => [FIGS[1][0] + sx * CORE[1] * 600, FIGS[1][1] + CORE[0] * 600]));
  const order = shuffle(joints).slice(0, 21);
  // ---- the plate and the two print-out columns, rendered for the current size and scale (W, H and the root transform
  // are read when drawing: the scene previews retarget them, a resize rebuilds, a close-up magnifies them) ----
  let cache = { key: '' };
  // the plate, in design units, its corner (PL, PT) at o's origin
  const plate = o => {
    o.translate(-PL, -PT);
    o.lineJoin = 'round';
    o.lineCap = 'round';
    const gr = o.createLinearGradient(0, PT, 0, PB);
    // sampled down the plate in v1 #1790 and v4 #40: a dark brick-red top with a deeper red band, brown-orange, a
    // narrow pale yellow, yellow-green, green, sea green, pale blue, then blue into a deep navy foot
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
          [0, '#9c3a14'],
          [0.12, '#861806'],
          [0.2, '#a6421a'],
          [0.27, '#b8742e'],
          [0.34, '#e6c446'],
          [0.41, '#bcc43a'],
          [0.48, '#90b030'],
          [0.56, '#6aa83a'],
          [0.64, '#6aac58'],
          [0.71, '#74ae8c'],
          [0.77, '#7cb4b0'],
          [0.82, '#6aa4c2'],
          [0.86, '#4686c8'],
          [0.9, '#2050b8'],
          [0.94, '#0c22a0'],
          [1, '#081878'],
        ]
    ).forEach(([p, c]) => gr.addColorStop(p, c));
    const poly = P => {
      o.beginPath();
      for (let i = 0; i < P.length; i += 2) o.lineTo(P[i], P[i + 1]);
      o.closePath();
    };
    const blk = (lw = 0) => {
      o.fillStyle = '#000';
      o.fill();
      if (!lw) return;
      o.strokeStyle = '#000';
      o.lineWidth = lw;
      o.stroke();
    };
    // a black shape with a thin gradient seam round it, so it reads where it overlaps other black
    const seam = (lw = 2.6) => {
      o.fillStyle = '#000';
      o.fill();
      o.strokeStyle = gr;
      o.lineWidth = lw;
      o.stroke();
    };
    const slot = (x, y, w, h) => {
      o.beginPath();
      o.roundRect(x, y, w, h, Math.min(w, h) / 2);
    };
    // the plate: an irregular octagon, chamfered at both top corners, its lower right cut away
    const outline = [PL, 150, 344, PT, 1300, PT, PR, 180, PR, 700, 1336, 752, 1170, 752, 1170, PB, PL, PB];
    poly(outline);
    o.fillStyle = gr;
    o.fill();
    o.save();
    poly(outline);
    o.clip();
    // ---- behind the units: the gantry's rails and restraint posts ----
    [
      [332, 330, 864, 20],
      [332, 552, 864, 10],
    ].forEach(([x, y, w, h]) => {
      o.beginPath();
      o.rect(x, y, w, h);
      seam(2);
    });
    for (const x of [752, 958]) {
      o.beginPath();
      o.roundRect(x, 214, 30, 590, [10, 10, 0, 0]);
      seam(2);
      slot(x + 10, 236, 10, 70);
      o.fillStyle = gr;
      o.fill();
      slot(x + 10, 372, 10, 160);
      o.fill();
    }
    o.strokeStyle = gr;
    o.lineWidth = 2;
    o.beginPath();
    o.moveTo(346, 340);
    o.lineTo(1182, 340);
    o.stroke();
    // the lower housing the units' legs are locked into, lit through a row of windows and two seams
    poly([332, 612, 412, 612, 426, 598, 1180, 598, 1196, 612, 1196, 798, 332, 798]);
    blk();
    o.strokeStyle = gr;
    o.lineWidth = 2.4;
    o.beginPath();
    o.moveTo(346, 626);
    o.lineTo(1182, 626);
    o.moveTo(346, 764);
    o.lineTo(1182, 764);
    o.stroke();
    for (const [x, y, w, h] of [
      [400, 652, 22, 92],
      [568, 640, 18, 104],
      [752, 652, 30, 70],
      [934, 640, 22, 104],
      [1166, 652, 14, 92],
    ]) {
      slot(x, y, w, h);
      o.fillStyle = gr;
      o.fill();
    }
    // the left strip's housing, carrying the emblem ring
    o.beginPath();
    o.roundRect(332, 470, 84, 330, [18, 18, 0, 0]);
    blk();
    // ---- the units: black silhouettes, each part edged with a thin gradient seam ----
    const unitDraw = (cx, top, h, v) => {
      const [kn, kf] = TURN[v] || [1, 1],
        X0 = (x, sx) => cx + (sx > 0 ? kn : -kf) * x * h,
        Y0 = y => top + y * h;
      const shape = (k, P, sx) => {
        o.beginPath();
        if (v === 's') P.forEach(([x, y]) => o.lineTo(cx + x * h, Y0(y)));
        else if (k === 'c') {
          // right half down, left half back up: one closed shape with no seam on the axis
          P.forEach(([x, y]) => o.lineTo(X0(x, 1), Y0(y)));
          for (let i = P.length - 1; i >= 0; i--) o.lineTo(X0(P[i][0], -1), Y0(P[i][1]));
        } else P.forEach(([x, y]) => o.lineTo(X0(x, sx), Y0(y)));
        o.closePath();
      };
      const draw = (L, sides = [1, -1]) => {
        for (const [k, P] of L)
          for (const sx of k === 'm' || k === 'k' ? sides : [1]) {
            shape(k, P, sx);
            if (k === 'k' || k === 'K') {
              o.fillStyle = gr;
              o.fill();
            } else seam(3.2);
          }
      };
      const hd = HEADS[unit];
      if (v === 's') {
        draw(SIDE);
        draw(hd.s);
        draw(SIDE_ARM);
        return;
      }
      if (v === 'q') {
        // turned: the far limbs first, mostly hidden behind the body; a dashed seam down the near flank
        draw(LEGS, [-1]);
        draw(ARMS, [-1]);
        draw(LEGS, [1]);
        draw(TRUNK);
        draw(hd.f, [1, -1]);
        draw(ARMS, [1]);
        o.strokeStyle = gr;
        o.lineWidth = 2.4;
        o.setLineDash([9, 6]);
        o.beginPath();
        o.moveTo(X0(0.07, 1), Y0(0.17));
        o.quadraticCurveTo(X0(0.06, 1), Y0(0.3), X0(0.052, 1), Y0(0.4));
        o.moveTo(X0(0.11, 1), Y0(0.36));
        o.lineTo(X0(0.122, 1), Y0(0.45));
        o.stroke();
        o.setLineDash([]);
        return;
      }
      draw(LEGS);
      draw(TRUNK);
      if (v === 'b') draw(DORSAL);
      draw(v === 'b' ? hd.f.filter(([k]) => k === 'c') : hd.f);
      if (v === 'core') {
        // the core housing: a gradient ring set into the chest with four vanes, flanked by marker lugs
        const [cy, r] = CORE,
          y = Y0(cy);
        o.strokeStyle = gr;
        o.lineWidth = 5;
        o.beginPath();
        o.arc(cx, y, r * h, 0, TAU);
        o.stroke();
        o.lineWidth = 3;
        o.beginPath();
        o.arc(cx, y, r * 0.5 * h, 0, TAU);
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 2;
          o.moveTo(cx + Math.cos(a) * r * 0.5 * h, y + Math.sin(a) * r * 0.5 * h);
          o.lineTo(cx + Math.cos(a) * r * 0.86 * h, y + Math.sin(a) * r * 0.86 * h);
        }
        o.moveTo(cx - r * 1.5 * h, y);
        o.lineTo(cx - r * h, y);
        o.moveTo(cx + r * h, y);
        o.lineTo(cx + r * 1.5 * h, y);
        o.stroke();
      }
      draw(ARMS);
    };
    for (const [cx, top, h, v] of FIGS) unitDraw(cx, top, h, v);
    // ---- in front: the ladder before the back view, the bays' frames, the header, the side strip ----
    o.beginPath();
    o.rect(1016, 470, 9, 330);
    o.rect(1060, 470, 9, 330);
    for (let y = 488; y < 790; y += 30) o.rect(1016, y, 53, 7);
    blk();
    // the side view's bay: a heavy frame with a chamfered foot, and its inner rail
    o.strokeStyle = '#000';
    o.lineWidth = 9;
    poly([1206, 250, 1368, 250, 1368, 690, 1322, 736, 1206, 736]);
    o.stroke();
    o.lineWidth = 4;
    o.beginPath();
    o.moveTo(1222, 268);
    o.lineTo(1222, 720);
    o.stroke();
    // the base rail the units stand on, with its footing slots below
    o.beginPath();
    o.rect(320, 788, 850, 9);
    blk();
    for (let x = 352; x < 1150; x += 58) {
      slot(x, 806, 34, 8);
      blk();
    }
    // the left strip: a rail, brackets and slots, and the emblem ring at its foot
    o.beginPath();
    o.rect(318, 214, 7, 584);
    blk();
    poly([336, 236, 372, 236, 372, 250, 350, 250, 350, 420, 372, 420, 372, 434, 336, 434]);
    blk();
    [
      [304, 220, 9, 56],
      [304, 300, 9, 110],
      [304, 440, 9, 40],
    ].forEach(r => {
      slot(...r);
      blk();
    });
    o.strokeStyle = gr;
    o.lineWidth = 9;
    o.beginPath();
    o.arc(374, 540, 24, 0.6, TAU - 0.4);
    o.stroke();
    o.beginPath();
    o.arc(374, 540, 8, 0, TAU);
    o.fillStyle = gr;
    o.fill();
    o.lineWidth = 5;
    o.beginPath();
    o.moveTo(356, 540);
    o.lineTo(398, 540);
    o.stroke();
    // the header, left: the unit's label in a chamfered tab between two bars, slanted vents before it
    poly([352, 206, 352, 150, 386, 118, 790, 118, 822, 150, 822, 206]);
    o.strokeStyle = '#000';
    o.lineWidth = 7;
    o.stroke();
    slot(468, 128, 236, 16);
    blk();
    slot(452, 186, 300, 13);
    blk();
    for (let i = 0; i < 2; i++) {
      poly([368 + i * 26, 196, 380 + i * 26, 196, 420 + i * 26, 140, 408 + i * 26, 140]);
      blk();
    }
    for (let i = 0; i < 3; i++) {
      poly([770 + i * 10, 160, 776 + i * 10, 160, 788 + i * 10, 140, 782 + i * 10, 140]);
      blk();
    }
    o.font = FC(52, 500);
    o.textAlign = 'center';
    o.textBaseline = 'middle';
    o.fillStyle = '#000';
    o.save();
    o.translate(600, 164);
    o.scale(1.18, 1);
    o.fillText(unit, 0, 0);
    o.restore();
    // the header, right: a dark housing with the clamp arm swinging down from its pivot ring towards the bays
    poly([840, PT, 1300, PT, PR, 180, PR, 236, 1250, 236, 1196, 286, 1150, 286, 1150, 244, 840, 244]);
    blk();
    o.save();
    o.translate(906, 142);
    o.rotate(0.36);
    o.beginPath();
    o.roundRect(-14, -22, 352, 44, 22);
    o.fillStyle = gr;
    o.fill();
    o.strokeStyle = '#000';
    o.lineWidth = 5;
    o.stroke();
    slot(40, -8, 170, 16);
    blk();
    slot(230, -12, 80, 24);
    blk();
    o.restore();
    o.strokeStyle = gr;
    o.lineWidth = 10;
    o.beginPath();
    o.arc(906, 142, 26, 0, TAU);
    o.stroke();
    o.beginPath();
    o.arc(906, 142, 14, 0, TAU);
    blk();
    // vents under the top-right chamfer
    for (let i = 0; i < 4; i++) {
      poly([1262 + i * 22, 112, 1274 + i * 22, 112, 1306 + i * 22, 166, 1294 + i * 22, 166]);
      o.fillStyle = gr;
      o.fill();
    }
    o.restore();
  };
  // the two print-out columns, with their heavy mint halo; the font is stretched so a row spans the width it does in
  // v1 (R-01 L-01 ≈ 218 design px). g is in design units, q pixels to the unit (the halo's blur is in pixels)
  const txt = (g, q, lines, x) => {
    g.font = FB(37, 800);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const sx = 218 / g.measureText('R-01 L-01').width;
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
        g.scale(sx, 1);
        g.fillText(s, 0, 0);
        g.restore();
      });
    }
  };
  /* A picture w × h design units at q pixels to the unit, painted by paint(g, q), kept whole while it has no more
     pixels than the canvas: always, unless a close-up (core/canvas.js, the view) magnifies it past that. Then only the
     part of it on the canvas is kept, as it is put (part, core/layer.js). */
  const pic = (w, h, q, paint) => {
    const p = { w, h, paint, L: {} };
    if (w * q * h * q > X.canvas.width * X.canvas.height) return p;
    p.c = document.createElement('canvas');
    p.c.width = Math.max(2, Math.ceil(w * q));
    p.c.height = Math.max(2, Math.ceil(h * q));
    const g = p.c.getContext('2d');
    g.scale(q, q);
    paint(g, q);
    return p;
  };
  // put a picture kept only in part at (x, y), s px to the design unit: all of it, or what lies in the boxes
  // ([x, y, w, h] each)
  const part = (p, x, y, s, boxes) => {
    X.save();
    X.translate(x, y);
    X.scale(s, s);
    const B = boardLayer(p.L, p.w, p.h, '', () => p.paint(X, X.getTransform().a), null);
    X.restore();
    if (!boxes) return putBoard(B);
    for (const b of boxes) {
      X.save();
      X.beginPath();
      X.rect(...b);
      X.clip();
      putBoard(B);
      X.restore();
    }
  };
  // qc: the columns' resolution, and port: their portrait set, in which ACCORDANCE is whole
  const build = (q, qc = q, port = false) => {
    const rows = Array.from({ length: 21 }, (_, i) => `R-${pad(i + 1)} L-${pad(i + 1)}`),
      txtCol = (w, lines, x, clipR) => ({ ...pic(w, 900, qc, (g, q) => txt(g, q, lines, x)), clipR });
    return {
      pc: pic(PR - PL, PB - PT, q, plate),
      left: txtCol(port ? 330 : 300, ['POSITION', ...rows], 57),
      right: txtCol(port ? 400 : 260, ['', ...rows.map(() => 'ACCORDANCE')], 16),
    };
  };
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
  const col = (L, x0, t, n, s, ox, oy, q) => {
    if (n <= 0 && t < HEAD_T) return;
    const rowsVis = 1 + Math.floor(n),
      half = n % 1 ? 1 : 0,
      hY = ROW0 + (rowsVis - 0.5 + half) * PITCH,
      dx = ox + x0 * s,
      dw = Math.min(L.w * s, L.clipR ? ox + 1600 * s - dx : 1e9);
    if (dw <= 0) return;
    const fh = Math.min(900, hY) * s,
      ry = ROW0 + rowsVis * PITCH - PITCH / 2,
      boxes = [[dx, oy, dw, fh]];
    if (half) boxes.push([dx, oy + ry * s, dw * 0.5, PITCH * s]);
    // kept only in part (a close-up): the same boxes, clipped
    if (!L.c) return part(L, dx, oy, s, boxes);
    X.drawImage(L.c, 0, 0, (dw / s) * q, (fh / s) * q, dx, oy, dw, fh);
    if (half) X.drawImage(L.c, 0, ry * q, (dw / s) * q * 0.5, PITCH * q, dx, oy + ry * s, dw * 0.5, PITCH * s);
  };
  return {
    dur: 11,
    draw(lt) {
      const port = W < H;
      // the plate's design space: s, and the screen point of the design origin
      let s = Math.min(W / 1600, H / 900),
        ox = (W - 1600 * s) / 2,
        oy = (H - 900 * s) / 2,
        // portrait: the print-out's scale (ks × s) and the screen point of its POSITION column's origin
        ks = 1,
        cx = 0,
        cy = 0;
      if (port) {
        // portrait (W < H): the 16:9 frame left the plate a narrow band. The plate goes across the top, as wide as
        // the screen allows, and the two columns under it, side by side and enlarged to fill the height left
        const ph = PB - PT + PG;
        s = Math.min((W * 0.94) / (PR - PL), (H * 0.94) / (ph + 900 - RT));
        ks = clamp(Math.min((W * 0.9) / (s * CW), ((H * 0.94) / s - ph) / (900 - RT)), 1, 2.2);
        const top = (H - (ph + (900 - RT) * ks) * s) / 2;
        ox = (W - (PR - PL) * s) / 2 - PL * s;
        oy = top - PT * s;
        cx = W / 2 - (CW / 2 + 57) * s * ks;
        cy = top + ph * s - RT * s * ks;
      }
      const q = s * VM[0], // offscreen px per design unit
        key = `${X.canvas.width}x${X.canvas.height}/${W}x${H}@${VM[0]}`;
      if (cache.key !== key) cache = { key, ...(port ? build(q, q * ks, true) : build(q)) };
      FR(0, 0, W, H, '#000');
      const k = Math.floor(lt / CYC),
        t = lt - k * CYC;
      once('c' + k, true, () => sfx('chatter'));
      if (cache.pc.c) X.drawImage(cache.pc.c, ox + PL * s, oy + PT * s, (PR - PL) * s, (PB - PT) * s);
      else part(cache.pc, ox + PL * s, oy + PT * s, s);
      const n = shown(t),
        nr = shown(t - 1 / 48); // the right column starts one video frame later
      if (t >= HEAD_T) once('h' + k, true, () => sfx('relay'));
      if (n > 0) once('b' + k + '-' + Math.ceil(n), true, () => chatS('blip', 2000 + n * 40));
      if (port) {
        const sk = s * ks;
        col(cache.left, 0, t, t >= HEAD_T ? n : -1, sk, cx, cy, q * ks);
        if (nr > 0) col(cache.right, 0, t, nr, sk, cx + RX * sk, cy, q * ks);
      } else {
        col(cache.left, 0, t, t >= HEAD_T ? n : -1, s, ox, oy, q);
        if (nr > 0) col(cache.right, 1392, t, nr, s, ox, oy, q);
      }
      // joint markers switch on with the rows and stay on: v1 #1790's amber lamps, a dark rim round a yellow face
      // with a dark pin, in a faint glow
      const m = n > 0 ? Math.min(order.length, Math.ceil(n * 0.95) + 2) : 0;
      for (let i = 0; i < m; i++) {
        const [x, y] = order[i],
          px = ox + x * s,
          py = oy + y * s;
        for (const [r, c] of [
          [14, 'rgba(255,150,30,.22)'],
          [10, '#b84a0c'],
          [7.6, '#ffc22c'],
          [2.4, '#b06a10'],
        ]) {
          X.fillStyle = c;
          X.beginPath();
          X.arc(px, py, r * s, 0, TAU);
          X.fill();
        }
      }
      crtFlicker(lt);
    },
  };
});
