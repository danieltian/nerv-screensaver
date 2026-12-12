import { H, W, X } from '../core/canvas.js';
import { onLayer, putLayer, viewKey } from '../core/layer.js';
import { E } from '../core/era.js';
import { chance, hash, mkOnce, rr, strobe } from '../core/util.js';
import { FB, FC } from '../core/type.js';
import { FR, crtFlicker } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S64b, v2-S01b, v4-S09a/S11b/S11d: the synapse map, matched to the footage in the 1600×900 design space (v1's
   16:9 frame; v4 shows the same screen unstretched at 4:3). Three body-part lists counter-scroll (outer lists up,
   middle list down, ~12 rows/s) through windows split by their headers. Between them, two windows show the same
   armoured giant (an original design, not the show's unit):
   - left: a close-up of its helmet and shoulders in profile, built of brush streaks (yellow to dark red; v2 magenta),
     cut off by the window's right edge, beside a notched lime rail (v2 dark red);
   - right: the whole giant from a low three-quarter angle, a flat gradient cel (teal-grey to deep blue; v2 blue to
     green) with black shadows and seams, cut off by the window's left edge, before a violet rail (v2 olive).
   Labels are fitted to the boxes measured on v1 #2215 (height and width), lists to its rows. The alarm state
   (v4-S11b): the lists go pale, then smear into red bars within 0.2 s, the middle list fattens into a solid block over
   1.4 s, then the block strobes 1 video frame in 4 (12 Hz, 25 % duty). */
const LEFT = [
  'R-EYE', 'IRIS', 'L-EYE', 'R-EAR', 'L-EAR', 'INNER EAR CANALS', 'AURAL NERVES', 'NOSE', 'NASAL BRIDGE',
  'NASAL PASSAGES', 'OLFACTORY NERVES', 'MOUTH', 'MOLARS', 'INCISORS', 'CUSPIDS', 'GUMS', 'WISDOM TEETH', 'JAW',
  'CHIN', 'LIPS', 'CHEEKBONES', 'CHEEKS', 'PALATE', 'TONGUE', 'UVULA', 'THROAT', 'TRACHEA', 'BRONCHI', 'ALVEOLAE',
  'L-PECTORAL', 'R-PECTORAL', 'MITOCHONDRIA', 'PERSPIRATION', 'ESOPHAGUS', 'L-EUSTACHIAN TUBE', 'R-EUSTACHIAN TUBE',
  'L-HAMMER', 'L-ANVIL', 'L-STIRRUP', 'R-HAMMER', 'R-ANVIL', 'R-STIRRUP', 'RIBS', 'FLOATING RIBS', 'STERNUM',
  'XYPHOID PROCESS', 'L-CLAVICLE', 'R-CLAVICLE', 'MARROW', 'RED CORPUSCLE COUNT', 'WHITE CORPUSCLE COUNT',
  'PLATELET COUNT', 'LYMPH NODES', 'R-LUNG', 'L-LUNG', 'STOMACH', 'SMALL INTESTINE', 'LARGE INTESTINE',
  'INTESTINAL BACTERIA', 'COLON', 'L-BICEPS', 'L-TRICEPS', 'L-DELTOIDS', 'R-BICEPS', 'R-TRICEPS', 'R-DELTOIDS',
]; // prettier-ignore
// the middle and right lists run the same sequence at different offsets; a leading space indents a sub-item
const FINGERS = [
    ' THUMB',
    ' FOREFINGER',
    ' MIDDLE FINGER',
    ' RING FINGER',
    ' LITTLE FINGER',
    ' CARPALS',
    ' METACARPALS',
  ],
  LEG = [' CALF', ' KNEE', ' KNEECAP', ' ANKLE', ' HEEL', ' FOOT', ' TOES', ' TARSALS', ' METATARSALS'];
const MID = [
  'TACTILE NEURONS', 'TIBIA', 'FIBULA', 'CRANIUM', 'CEREBELLUM', 'AORTA', 'VERTEBRAE', 'VENA CAVA', 'PELVIS',
  'CORPUS CALLOSUM', 'PITUITARY GLAND', 'THYROID GLAND', 'SKULL', 'FOREHEAD', 'FACIAL MUSCLES', 'R-SHOULDERBLADE',
  'L-SHOULDERBLADE', 'R-ELBOW', 'WRIST', 'L-ELBOW', 'WRIST', 'R-HAND', ...FINGERS, 'L-HAND', ...FINGERS,
  'L-BUTTOCK', 'R-BUTTOCK', 'R-THIGH', 'R-SHIN', ...LEG, 'L-THIGH', 'L-SHIN', ...LEG, 'ARTERIES', 'VEINS',
  'CAPILLARIES', 'L-FEMUR', 'R-FEMUR', 'LIVER', 'L-KIDNEY', 'R-KIDNEY', 'L-FEMORAL ARTERY', 'L-FEMORAL VEIN',
  'R-FEMORAL ARTERY', 'R-FEMORAL VEIN', 'SPLEEN', 'BLADDER', 'GALL BLADDER',
]; // prettier-ignore

/* ---- the giant, front-on in a 1000-unit box (x from its centre line, + its near side; y down from the crest to the
   soles). A shape is [x0, y0, ...segments]; a segment is [x, y] (line), [cx, cy, x, y] (quadratic) or
   [c1x, c1y, c2x, c2y, x, y] (cubic). `sym` shapes give the right half only, from the centre line round to the centre
   line, and are mirrored; limbs are given on the near side and mirrored whole for the far side. ---- */
const flipX = a => a.map((v, i) => (i % 2 ? v : -v));
function sym([x0, y0, ...S]) {
  const P = [[x0, y0], ...S.map(s => s.slice(-2))],
    back = [];
  for (let k = S.length - 1; k >= 0; k--) {
    const s = S[k],
      c = s.length === 6 ? [s[2], s[3], s[0], s[1]] : s.length === 4 ? [s[0], s[1]] : [];
    back.push(flipX([...c, ...P[k]]));
  }
  return [x0, y0, ...S, ...back];
}
const far = ([x, y, ...S]) => [-x, y, ...S.map(flipX)];
const oval = (cx, cy, rx, ry, k = 0.5523) => [
  cx - rx, cy,
  [cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry],
  [cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy],
  [cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry],
  [cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
]; // prettier-ignore
// every pair of numbers in a shape, turned by angle a (radians, clockwise on screen) about (px, py)
const turn = (sh, px, py, a) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    R = g => g.map((v, i) => (i % 2 ? py + (g[i - 1] - px) * s + (v - py) * c : px + (v - px) * c - (g[i + 1] - py) * s));
  return [...R(sh.slice(0, 2)), ...sh.slice(2).map(R)];
};
// parts: `ln` seam lines over the part, `sw` the width of its black cel shadow (units)
const ARM = [
  { sh: [98, 196, [150, 194], [158, 250, 160, 296, 156, 330], [112, 336], [106, 296, 100, 250, 98, 196]],
    ln: [[102, 250, [157, 246]], [106, 290, [159, 286]]] }, // upper arm, two bands
  { sh: oval(134, 338, 26, 17), sw: 5 }, // elbow
  { sh: [164, 370, [180, 392], [178, 444], [168, 456]], sw: 3 }, // blade on the outside of the forearm
  { sh: [108, 344, [160, 340], [172, 380, 172, 430, 166, 468], [122, 474], [114, 432, 106, 388, 108, 344]],
    ln: [[136, 352, [143, 452]], [119, 452, [168, 448]]] }, // gauntlet: ridge and cuff
  { sh: [118, 466, [164, 466], [174, 494, 176, 530, 168, 560], [162, 578, 146, 584, 136, 576],
      [126, 556, 124, 532, 122, 514], [112, 506, 110, 488, 118, 466]],
    ln: [[138, 512, [138, 542, 146, 574]], [152, 510, [154, 540, 160, 568]]], sw: 5 }, // hand, fingers curled in
  { sh: [120, 482, [106, 498, 104, 520, 114, 534], [126, 526], [120, 510, 122, 496, 130, 486]], sw: 4 }, // thumb
]; // prettier-ignore
const PAULDRON = [
  { sh: [94, 222, [166, 220], [162, 254], [140, 264, 114, 262, 100, 252]], sw: 5 },
  { sh: [84, 190, [176, 188], [172, 230], [146, 242, 112, 240, 92, 228]], sw: 5 },
  { sh: [62, 132, [92, 102, 150, 100, 176, 132], [184, 156, 184, 180, 176, 202], [150, 214, 108, 212, 82, 200],
      [66, 180, 58, 156, 62, 132]],
    ln: [[76, 140, [106, 118, 150, 118, 170, 142]], [124, 154, [128, 186]], [138, 152, [142, 188]], [152, 154, [156, 190]]],
    sw: 10 }, // a rounded shell over two lames
]; // prettier-ignore
const legT = sh => turn(sh, 50, 460, -0.035); // the legs stand a little apart
const LEGP = [
  { sh: [30, 916, [88, 914], [104, 940, 112, 968, 114, 1000], [16, 1000], [16, 966, 22, 940, 30, 916]] }, // boot
  { sh: [18, 960, [110, 958], [114, 1000], [16, 1000]], sw: 4 }, // toe cap
  { sh: [36, 894, [84, 892], [82, 926], [38, 928]], sw: 4 }, // ankle
  { sh: [26, 714, [88, 706], [106, 770, 104, 846, 88, 900], [36, 904], [28, 840, 20, 776, 26, 714]],
    ln: [[58, 756, [60, 896]], [92, 760, [80, 800, 84, 880]]] }, // shin guard over a heavy calf
  { sh: [6, 474, [30, 446, 76, 432, 96, 452], [106, 520, 102, 610, 88, 690], [28, 700], [16, 630, 8, 550, 6, 474]] }, // thigh
  { sh: [30, 500, [84, 486], [80, 630], [44, 646]], sw: 5 }, // thigh plate
  { sh: [22, 668, [90, 660], [88, 716], [56, 756], [26, 724]], sw: 6 }, // knee guard
].map(p => ({ ...p, sh: legT(p.sh), ln: p.ln?.map(legT) })); // prettier-ignore
const PEC = { sh: [4, 150, [44, 140, 80, 148, 94, 176], [98, 208, 90, 236, 74, 256], [44, 262, 18, 256, 6, 244], [2, 200, 4, 150]],
  ln: [[50, 226, [80, 214]], [54, 238, [78, 228]]], sw: 9 }; // prettier-ignore
const JAW = { sh: [28, 56, [40, 62], [38, 88], [22, 98]], sw: 3 }; // cheek guard
// the near boot turned out towards the viewer's side, as the foot in the footage is
const LEGN = LEGP.map((p, i) =>
  i === 0
    ? { ...p, sh: legT([30, 916, [88, 914], [124, 926, 168, 952, 190, 1000], [16, 1000], [16, 966, 22, 940, 30, 916]]) }
    : i === 1
      ? { ...p, sh: legT([18, 960, [150, 956], [190, 1000], [16, 1000]]) }
      : p
);
// back to front: far arm, legs, body, head, far shoulder, near arm, near shoulder
const FIG = [
  ...ARM.map(p => ({ ...p, far: 1 })),
  ...LEGP.map(p => ({ ...p, far: 1 })),
  ...LEGN,
  { sh: sym([0, 92, [20, 92], [24, 136], [0, 136]]), ln: [[-21, 108, [21, 108]], [-23, 122, [23, 122]]], sw: 4 }, // neck
  { sh: sym([0, 126, [44, 124], [74, 126, 98, 136, 108, 158], [112, 196, 106, 238, 92, 276], [80, 310, 60, 344, 48, 372],
      [44, 404], [0, 404]]), sw: 14 }, // torso
  { ...PEC, far: 1 },
  PEC,
  { sh: sym([0, 258, [56, 254], [52, 292], [0, 298]]), sw: 6 }, // abdomen: three ribbed plates
  { sh: sym([0, 296, [50, 292], [46, 326], [0, 332]]), sw: 6 },
  { sh: sym([0, 330, [45, 326], [42, 362], [0, 368]]), sw: 6 },
  { sh: sym([0, 386, [54, 384], [72, 390, 82, 404, 84, 426], [76, 452], [44, 470], [22, 510], [0, 520]]),
    ln: [[-56, 404, [0, 412, 56, 404]]], sw: 8 }, // pelvis and belt
  { sh: sym([0, 416, [20, 414], [16, 466], [0, 486]]), sw: 4 }, // groin plate
  { sh: sym([0, 116, [30, 110], [58, 124], [44, 150], [0, 158]]), sw: 5 }, // gorget
  { sh: sym([0, 2, [16, 2, 28, 10, 31, 28], [33, 40, 33, 50, 32, 60], [27, 84], [10, 102], [0, 106]]),
    ln: [[10, 62, [5, 98]], [-10, 62, [-5, 98]]], sw: 5 }, // helmet and mouth guard
  { sh: sym([0, -10, [5, -8], [8, 40], [0, 46]]), sw: 2 }, // crest
  { ...JAW, far: 1 },
  JAW,
  { sh: sym([0, 47, [30, 40], [31, 48], [0, 57]]), lens: sym([0, 50, [26, 44], [27, 47], [0, 53]]) }, // visor slit
  ...PAULDRON.map(p => ({ ...p, far: 1 })),
  ...ARM,
  ...PAULDRON,
].map(p => (p.far ? { ...p, sh: far(p.sh), ln: p.ln?.map(far) } : p));

/* ---- the same giant's helmet and shoulders in profile, facing left, for the streak close-up (design px). Each region
   is filled with brush streaks at its own angle (radians, rising to the right): `rag` streaks end raggedly towards
   the back, `tail` streaks trail thin tails out to the lower left. Back to front. ---- */
const PROFILE = [
  { sh: [560, 150, [600, 70], [650, -10], [650, 270], [598, 262]], a: -0.85, gap: [8, 30], w: [3, 9], brk: 1 }, // far shoulder
  { sh: [446, 344, [520, 380], [600, 540], [650, 660], [650, 940], [478, 940], [452, 800], [430, 650], [408, 520],
      [414, 420]], a: -1.05, gap: [7, 26], w: [2, 9], tail: 0.5, brk: 1 }, // chest and flank
  { sh: [496, 328, [566, 300], [606, 404], [520, 424]], a: -0.32, gap: [9, 12], w: [5, 8], rag: 1 }, // neck
  { sh: [520, 372, [540, 330, 600, 316, 650, 332], [662, 520], [620, 540, 560, 536, 522, 512],
      [506, 470, 508, 410, 520, 372]], a: -0.6, gap: [9, 16], w: [4, 9], tail: 0.35, brk: 1 }, // shoulder shell
  { sh: [544, 500, [636, 512], [618, 692], [540, 692]], a: -1.15, gap: [8, 18], w: [3, 8], tail: 0.4, brk: 1 }, // upper arm
  { sh: [532, 690, [620, 694], [592, 900], [508, 900]], a: -1.2, gap: [8, 18], w: [2, 7], tail: 0.4, brk: 1 }, // forearm
  { sh: [424, 146, [440, 122, 470, 112, 500, 112], [540, 112, 574, 126, 588, 156], [598, 186, 596, 236, 584, 272],
      [562, 304], [540, 318, 512, 326, 496, 330], [446, 344], [432, 334], [422, 296], [416, 244], [416, 196],
      [416, 176, 418, 160, 424, 146]], a: -0.04, gap: [10, 22], w: [5, 15], rag: 1 }, // helmet
  { sh: [436, 128, [456, 110, 490, 102, 530, 102], [560, 102, 584, 110, 596, 122], [586, 128], [560, 118, 520, 114, 486, 116],
      [462, 118, 446, 126, 440, 134]], solid: 1 }, // crest, a low fin from brow to nape
]; // prettier-ignore
// the helmet's visor slot and cheek-guard seam, cut through the streaks in black
const VISOR = [410, 190, [506, 184], [506, 198], [410, 208]],
  CHEEK = [452, 250, [480, 248, 500, 262, 506, 300], [500, 328]];

/* ---- rails, traced from v1 #2215 ---- */
const RAIL_L = [
  [[302, -10], [412, -10], [412, 0], [304, 52], [302, 52]],
  [[302, 84], [316, 84], [316, 104], [340, 124], [340, 156], [302, 156]],
  [[302, 166], [340, 166], [340, 184], [328, 196], [310, 196], [310, 228], [302, 228]],
  [[300, 240], [309, 240], [309, 312], [300, 312]],
  [[298, 320], [307, 320], [307, 452], [303, 460], [298, 458]],
  [[296, 472], [302, 472], [322, 494], [322, 506], [296, 506]],
  [[293, 540], [392, 540], [392, 556], [384, 560], [293, 626]],
  [[348, 586], [348, 632], [322, 640], [302, 652], [302, 630]],
  [[400, 540], [428, 540], [428, 560], [400, 560]],
  [[309, 688], [322, 688], [322, 706], [362, 706], [362, 734], [338, 738], [304, 782], [304, 806], [291, 806], [291, 762],
    [309, 736]],
  [[303, 816], [338, 816], [346, 832], [346, 876], [320, 880], [320, 910], [292, 910], [292, 834]],
]; // prettier-ignore
const RAIL_R = [
  [[1263, -10], [1290, -10], [1290, 52], [1263, 62]],
  [[1263, 84], [1291, 70], [1291, 106], [1281, 110], [1281, 170], [1289, 175], [1289, 752], [1280, 756], [1280, 810],
    [1288, 815], [1288, 910], [1262, 910], [1262, 878], [1248, 876], [1240, 870], [1242, 850], [1252, 840], [1262, 834],
    [1262, 750], [1278, 734], [1278, 214], [1263, 198], [1263, 150], [1255, 146], [1253, 136], [1260, 130], [1262, 108]],
]; // prettier-ignore
// the plug on the right window's edge beside MOTOR NEURON
const PLUG = [[954, 636], [978, 636], [978, 643], [988, 643], [988, 652], [978, 652], [978, 658], [954, 658]];
// labels: text, left x, middle y, cap height, width (the box measured on v1, glow included)
const LABELS = [
  ['SYNAPSE-L', 338, 71, 17.5, 186], ['SGL', 323, 238, 17.5, 59], ['00', 322, 266, 17.5, 38], ['NOR', 322, 313, 17.5, 64],
  ['01', 321, 341, 17.5, 30], ['PG1-', 300, 525, 17.5, 54], ['SENORY', 363, 579, 17.5, 128], ['ROOT', 362, 607, 17.5, 86],
  ['SPINAL', 332, 652, 17.5, 112], ['NERVE', 347, 681, 18.3, 104], ['AXON', 363, 754, 16.7, 90],
  ['CELL-B', 331, 783, 18.3, 122], ['SYNAPSE-R', 1026, 51, 18.3, 188], ['SGR', 1179, 114, 17.5, 61],
  ['NOR', 1178, 169, 17.5, 64], ['SPINAL', 1097, 522, 18.3, 112], ['CORD', 1096, 550, 17.5, 88],
  ['PROTO', 1133, 595, 20.8, 126], ['TYPE', 1162, 632, 21.7, 96], ['EVA-00', 1099, 682, 36.7, 162],
]; // prettier-ignore
// headers: MOTOR NEURON as measured; the outer two (cut by the screen edges) take its letter width
const HEAD_MOTOR = ['MOTOR NEURON', 636, 646, 22.5, 318];
// list windows [x, top, bottom]: four lines above the outer headers, five below MOTOR NEURON
const WIN = [
  [
    [36, 128, 226],
    [36, 298, 806],
  ],
  [
    [716, 128, 600],
    [716, 690, 800],
  ],
  [
    [1304, 128, 226],
    [1304, 298, 806],
  ],
];
const PITCH = 22.5,
  SPEED = 270, // design px per second (~0.3 H/s, 12 rows/s)
  T_AL = 7.4, // the alarm, then the cycle repeats (for long CYCLE settings)
  CYC = 11,
  KF = 0.64, // the far half of the giant, foreshortened by the three-quarter turn
  GLOW = 0.5, // how much of a measured box is glow, per side
  // portrait halves: from SENSORY NEURON's first letter to the right window's edge, and from there to the end of
  // PROTO NEURON; RG the gap between them (design px)
  PX = [-58, 954, 1640],
  RG = 36;

EV('neuron', { tv: 1.8, eoe: 1.6, rb: 1 }, 'plan', () => {
  const once = mkOnce(),
    v2 = chance(0.3), // v2's palette: magenta streaks, a dark red rail, a blue-to-green giant and an olive rail
    alarm = chance(0.75),
    rb = E.id === 'rb',
    seed = rr(0, 1000),
    off = [Math.floor(rr(0, LEFT.length)), Math.floor(rr(0, MID.length)), Math.floor(rr(0, MID.length))],
    lab = '#f27048',
    COL = [rb ? '#a4ff60' : '#6ae89a', '#cc4c26', rb ? '#a4ff60' : '#6ae89a'];
  // the 1600×900 design space, fitted to the drawing target as it is now (previews retarget W and H)
  const geo = () => {
    if (W < H) {
      /* portrait: fitted whole, the 16:9 frame was a thin band. It is cut in two at the right window's left edge and
         the halves stacked, one scale for both: the left list, the streak close-up and the middle list on top; the
         giant, its rail and the right list under them. Each half is centred and clipped to the frame's height (the
         rails run off it, as at its top and bottom edges); the outer headers, which the frame's sides cut, show
         whole. rows: the screen point of the design origin and the design x span of each half */
      const tw = PX[1] - PX[0],
        bw = PX[2] - PX[1],
        s = Math.min((W * 0.98) / tw, (H * 0.98) / (1800 + RG)),
        oy = (H - (1800 + RG) * s) / 2;
      return {
        s,
        rows: [
          { ox: (W - tw * s) / 2 - PX[0] * s, oy, x0: PX[0] - 100, x1: PX[1] },
          { ox: (W - bw * s) / 2 - PX[1] * s, oy: oy + (900 + RG) * s, x0: PX[1], x1: PX[2] + 100 },
        ],
      };
    }
    const s = Math.min(W / 1600, H / 900);
    return { s, ox: (W - 1600 * s) / 2, oy: (H - 900 * s) / 2 };
  };
  // list type: cap height 16.5, stretched so METACARPALS is 144 wide, as on v1; widths of items cached for the bars
  const LT = { font: '', sx: 1, w: new Map() };
  function listType(g) {
    const cap = (o => {
      o.font = FB(100, 700);
      return o.measureText('H').actualBoundingBoxAscent / 100;
    })(g);
    LT.font = FB(16.5 / cap, 800);
    g.font = LT.font;
    LT.sx = 144 / g.measureText('METACARPALS').width;
    LT.w.clear();
  }
  /* ---- the static layer: rails, figures, labels, headers; rebuilt when the drawing target changes size or view (it
     is the canvas's own pixels, under its root transform: the canvas may hold only part of the screen) ---- */
  const st = {};
  let stKey = '';
  function layer() {
    const c = X.canvas,
      key = `${c.width}x${c.height}/${W}x${H}/${viewKey()}`;
    if (key !== stKey) {
      stKey = key;
      // drawn into a cleared canvas, as new (setting its size clears it and its state)
      if (st.c) st.c.width = 0;
      onLayer(st, build);
    }
    return st.c;
  }
  function build() {
    const { s, ox, oy, rows } = geo(),
      o = X;
    if (rows)
      for (const r of rows) {
        o.save();
        o.translate(r.ox, r.oy);
        o.scale(s, s);
        o.beginPath();
        o.rect(r.x0, 0, r.x1 - r.x0, 900);
        o.clip();
        paint(o);
        o.restore();
      }
    else {
      o.translate(ox, oy);
      o.scale(s, s);
      paint(o);
    }
    listType(o);
  }
  function paint(o) {
    const path = (sh, T = (x, y) => [x, y], close = true, p = new Path2D()) => {
        const [x0, y, ...S] = sh;
        p.moveTo(...T(x0, y));
        for (const g of S) {
          const q = [];
          for (let i = 0; i < g.length; i += 2) q.push(...T(g[i], g[i + 1]));
          if (g.length === 2) p.lineTo(...q);
          else if (g.length === 4) p.quadraticCurveTo(...q);
          else p.bezierCurveTo(...q);
        }
        if (close) p.closePath();
        return p;
      },
      poly = pts => {
        const p = new Path2D();
        pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
        p.closePath();
        return p;
      },
      grad = (x0, y0, x1, y1, stops) => {
        const g = o.createLinearGradient(x0, y0, x1, y1);
        stops.forEach(([p, c]) => g.addColorStop(p, c));
        return g;
      };
    o.lineJoin = 'round';
    o.lineCap = 'round';
    // ---- left rail (v1/v4 lime, v2 dark red) ----
    o.fillStyle = v2
      ? '#8a0a08'
      : grad(0, 0, 0, 900, [
          [0, rb ? '#a4ff40' : '#7cb032'],
          [1, rb ? '#c8ff40' : '#9ab232'],
        ]);
    RAIL_L.forEach(p => o.fill(poly(p)));
    // ---- the streak close-up, in the window from the rail to x 642 ----
    {
      const base = v2
          ? grad(420, 60, 640, 880, [
              [0, '#d24cb4'],
              [0.45, '#a01a80'],
              [1, '#5a0a60'],
            ])
          : grad(420, 100, 640, 860, [
              [0, '#e0a840'],
              [0.22, '#d87028'],
              [0.42, '#b82818'],
              [0.7, '#8c0e18'],
              [1, '#640810'],
            ]),
        m = o.getTransform(),
        inside = (p, x, y) => {
          const q = m.transformPoint(new DOMPoint(x, y));
          return o.isPointInPath(p, q.x, q.y);
        };
      let n = 0;
      const R = () => hash(seed + ++n * 1.618);
      o.save();
      o.beginPath();
      o.rect(296, -20, 346, 940);
      o.clip();
      for (const rg of PROFILE) {
        const p = path(rg.sh);
        // a region hides what is behind it, then takes its streaks
        o.fillStyle = '#000';
        o.fill(p);
        o.fillStyle = base;
        if (rg.solid) {
          o.fill(p);
          o.strokeStyle = '#000';
          o.lineWidth = 4;
          o.stroke(p);
          continue;
        }
        const d = [Math.cos(rg.a), Math.sin(rg.a)],
          nv = [-d[1], d[0]],
          pts = [];
        for (let i = 0; i < rg.sh.length; i++)
          if (typeof rg.sh[i] === 'number') i % 2 || pts.push([rg.sh[i], rg.sh[i + 1]]);
          else for (let j = 0; j < rg.sh[i].length; j += 2) pts.push([rg.sh[i][j], rg.sh[i][j + 1]]);
        const dot = (a, b) => a[0] * b[0] + a[1] * b[1],
          ts = pts.map(q => dot(q, d)),
          ns = pts.map(q => dot(q, nv)),
          t0 = Math.min(...ts) - 4,
          t1 = Math.max(...ts) + 4,
          at = (t, s) => [d[0] * t + nv[0] * s, d[1] * t + nv[1] * s],
          tails = [];
        o.save();
        o.clip(p);
        for (let s = Math.min(...ns) + R() * rg.gap[0]; s < Math.max(...ns); ) {
          const w = rg.w[0] + R() * (rg.w[1] - rg.w[0]),
            // ragged streaks stop short of the back and taper to a point; broken ones come in lengths with gaps
            e = rg.rag ? t1 - R() * (t1 - t0) * 0.4 : t1,
            tp = rg.rag ? 24 + R() * 30 : 0;
          for (let a = t0; a < e; ) {
            const b = rg.brk ? Math.min(e, a + (t1 - t0) * (0.25 + R() * 0.8)) : e,
              u = rg.brk ? Math.min(30, (b - a) / 3) : 0,
              q = rg.brk
                ? [at(a, s), at(a + u, s - w / 2), at(b - u, s - w / 2), at(b, s + w * 0.1), at(b - u, s + w / 2), at(a + u, s + w / 2)]
                : [at(a, s - w / 2), at(b - tp, s - w / 2), at(b, s + w * 0.2), at(b - tp, s + w / 2), at(a, s + w / 2)];
            o.beginPath();
            q.forEach((v, i) => (i ? o.lineTo(...v) : o.moveTo(...v)));
            o.fill();
            a = b + 8 + R() * 50;
          }
          if (rg.tail && R() < rg.tail) tails.push([s, w]);
          s += w + rg.gap[0] + R() * (rg.gap[1] - rg.gap[0]) - rg.w[0];
        }
        o.restore();
        // tails: from where a streak enters the region, a thin taper out to the lower left
        for (const [s, w] of tails) {
          let t = t0;
          while (t < t1 && !inside(p, ...at(t, s))) t += 3;
          if (t >= t1) continue;
          const l = 24 + R() * 70;
          o.beginPath();
          o.moveTo(...at(t + 6, s - w / 2));
          o.lineTo(...at(t - l, s - w * 0.1));
          o.lineTo(...at(t + 6, s + w / 2));
          o.fill();
        }
      }
      o.fillStyle = '#000';
      o.fill(path(VISOR));
      o.strokeStyle = '#000';
      o.lineWidth = 5;
      o.stroke(path(CHEEK, undefined, false));
      o.restore();
      // PG1 runs into the figure
      o.strokeStyle = v2 ? '#c03020' : '#b8b840';
      o.lineWidth = 2.5;
      o.beginPath();
      o.moveTo(356, 525);
      o.lineTo(386, 525);
      o.stroke();
    }
    // ---- the giant, low three-quarter view, in the window from x 954 to the rail ----
    {
      const cx = 980,
        top = 25,
        h = 842,
        k = h / 1010,
        SX = 1.1, // v1's frame is the 4:3 picture stretched to 16:9
        // looked at from below: the body shortens towards the head and widens towards the feet
        T = (x, y) => {
          const u = (y + 10) / 1010;
          return [cx + x * (x < 0 ? KF : 1) * k * SX * (0.9 + 0.2 * u), top + (u - 0.075 * Math.sin(Math.PI * u) ** 2) * h];
        },
        base = v2
          ? grad(954, 0, 1150, 0, [
              [0, '#8cb8d8'],
              [0.45, '#5c9cbc'],
              [0.75, '#48a07a'],
              [1, '#3a8c5c'],
            ])
          : grad(950, 0, 1130, 0, [
              [0, rb ? '#70c8f0' : '#5290a4'],
              [0.35, rb ? '#4a98e8' : '#4080b4'],
              [0.55, rb ? '#2060e0' : '#1a4cac'],
              [0.78, rb ? '#1430d8' : '#0a26a0'],
              [1, rb ? '#1020d0' : '#0614a0'],
            ]);
      o.save();
      o.beginPath();
      o.rect(954, -20, 336, 940);
      o.clip();
      for (const pt of FIG) {
        const p = path(pt.sh, T);
        if (pt.lens) {
          o.fillStyle = '#000';
          o.fill(p);
          o.fillStyle = v2 ? '#a8e8d0' : '#8cd4e8';
          o.fill(path(pt.lens, T));
          continue;
        }
        o.fillStyle = base;
        o.fill(p);
        if (pt.far) {
          o.fillStyle = 'rgba(0,8,40,.2)';
          o.fill(p);
        }
        // the black cel shadow: the part less itself moved towards the light (above, a little to the right), so it
        // falls under plates and along their inner sides
        const sw = (pt.sw ?? 8) * k * 2.2,
          sh = new Path2D();
        sh.rect(-400, -400, 2400, 1700);
        sh.addPath(p, new DOMMatrix([1, 0, 0, 1, sw * 0.45, -sw]));
        o.save();
        o.clip(p);
        o.clip(sh, 'evenodd');
        o.fillStyle = '#000';
        o.fillRect(900, -20, 400, 940);
        o.restore();
        o.strokeStyle = '#000';
        o.lineWidth = 2.6;
        o.stroke(p);
        if (pt.ln) {
          o.lineWidth = 2.2;
          const q = new Path2D();
          pt.ln.forEach(l => path(l, T, false, q));
          o.stroke(q);
        }
      }
      o.restore();
      o.fillStyle = v2 ? '#5c9cbc' : '#4a8cc4';
      o.fill(poly(PLUG));
    }
    // ---- right rail (violet; v2 olive) ----
    o.fillStyle = v2 ? '#5a8a28' : rb ? '#7040d0' : '#480c80';
    RAIL_R.forEach(p => o.fill(poly(p)));
    // ---- labels and headers, each fitted to its measured box, with a black keyline ----
    const capOf = f => {
        o.font = f(100);
        return o.measureText('H').actualBoundingBoxAscent / 100;
      },
      cap = capOf(z => FC(z, 700)),
      fit = (t, x, y, ch, w, sx = 0, al = 'left') => {
        o.font = FC((ch - GLOW * 2) / cap, 700);
        const k = sx || (w - GLOW * 2) / o.measureText(t).width;
        o.save();
        o.translate(x + (al === 'left' ? GLOW : 0), y + (ch - GLOW * 2) / 2);
        o.scale(k, 1);
        o.textAlign = al;
        o.textBaseline = 'alphabetic';
        o.strokeStyle = '#000';
        o.lineWidth = 5;
        o.strokeText(t, 0, 0);
        o.fillStyle = lab;
        o.fillText(t, 0, 0);
        o.restore();
        return k;
      };
    LABELS.forEach(l => fit(...l));
    const hs = fit(...HEAD_MOTOR);
    o.font = FC((20.8 - GLOW * 2) / cap, 700);
    fit('SENSORY NEURON', 293 - GLOW, 262, 20.8, 0, (293 - GLOW * 2) / o.measureText('NSORY NEURON').width, 'right');
    fit('PROTO NEURON', 1307, 268, 22.5, 0, hs);
  }
  return {
    dur: 11,
    draw(lt) {
      const { s, ox, oy, rows } = geo();
      FR(0, 0, W, H, '#000');
      putLayer(layer());
      const t = lt % CYC,
        k = Math.floor(lt / CYC),
        al = alarm ? t - T_AL : -1;
      once('c' + Math.floor(lt / 1.6), true, () => chatS('chatter'));
      // the alarm: pale for a moment, then every line smears into a red bar; the middle list fattens into a block,
      // then strobes
      const red = al >= 0.08,
        pale = al >= 0 && al < 0.08,
        fat = al < 0.2 ? 0 : Math.min(1, Math.floor(((al - 0.2) / 1.4) * 24) / 24),
        strob = al >= 1.6;
      if (al >= 0) once('ng' + k, true, () => sfx('ng'));
      if (strob) once('al' + k, true, () => sfx('alarm'));
      X.save();
      if (!rows) {
        X.translate(ox, oy);
        X.scale(s, s);
      }
      X.font = LT.font;
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      [LEFT, MID, MID].forEach((Ls, c) => {
        const dir = c === 1 ? 1 : -1, // middle list scrolls down
          sh = t * SPEED,
          base = c === 1 ? WIN[1][0][1] - PITCH / 2 : WIN[0][1][2] + PITCH / 2;
        // 1 video frame on, 3 off: 12 Hz at 25 % duty (v4-S11b)
        if (c === 1 && strob && !strobe(al - 1.6, 48, [1, 3], true, true)) return;
        // portrait: the right list is in the lower half
        const r = rows?.[c === 2 ? 1 : 0];
        if (r) {
          X.save();
          X.translate(r.ox, r.oy);
          X.scale(s, s);
        }
        for (const [x, y0, y1] of WIN[c]) {
          X.save();
          X.beginPath();
          X.rect(x - 10, y0, c === 1 ? 230 : 280, y1 - y0);
          X.clip();
          // item n sits at base - dir·(n·PITCH) + dir·sh … only items that have entered exist
          const n0 = Math.max(0, Math.floor((sh - (dir > 0 ? y1 - base : base - y0)) / PITCH) - 1),
            n1 = Math.floor((sh + (dir > 0 ? base - y0 : y1 - base)) / PITCH) + 1;
          for (let n = n0; n <= n1; n++) {
            const y = base + dir * (sh - n * PITCH);
            if (y < y0 - PITCH || y > y1 + PITCH) continue;
            const it = Ls[(n + off[c]) % Ls.length],
              ind = it[0] === ' ',
              txt = ind ? it.slice(1) : it,
              lx = x + (ind ? 17 : 0);
            if (red) {
              // smeared into a bar the width of the line
              let w = LT.w.get(txt);
              if (w === undefined) LT.w.set(txt, (w = X.measureText(txt).width * LT.sx));
              const f = c === 1 ? fat : 0;
              X.fillStyle = 'rgba(150,16,24,.25)';
              X.fillRect(lx - 3, y - 9 - f * 4, w + 6 + f * 60, 18 + f * 8);
              X.fillStyle = f > 0 ? `rgb(${Math.round(150 + f * 60)},${Math.round(16 + f * 12)},24)` : 'rgba(150,16,24,.8)';
              X.fillRect(lx, y - 6.5 - f * 4, w + f * 56, 13 + f * 8);
              continue;
            }
            X.save();
            X.translate(lx, y);
            X.scale(LT.sx, 1);
            X.fillStyle = pale ? '#f6d0cc' : COL[c];
            X.fillText(txt, 0, 0);
            X.restore();
          }
          X.restore();
        }
        if (r) X.restore();
      });
      X.restore();
      crtFlicker(lt);
    },
  };
});
