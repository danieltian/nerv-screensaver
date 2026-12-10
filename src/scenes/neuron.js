import { DPR, H, W, X } from '../core/canvas.js';
import { E } from '../core/era.js';
import { chance, mkOnce, rr, strobe } from '../core/util.js';
import { FB, FC } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S64b, v2-S01b, v4-S09a/S11b/S11d: the synapse map. Three body-part lists counter-scroll (outer lists up, middle
   list down, ~12 rows/s, smooth on video) through windows split by their red headers, past two EVA-00 side profiles
   (warm streak-hatched and cool cel-shaded). Later the alarm state: every list reds out within 0.2 s, the middle list
   thickens into a solid block over 1.4 s, then the block strobes 1 anime frame on, 1 off (12 Hz). Layout in the 1600×900 design
   space, measured from v1 #2215. */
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
// EVA-00 in side view facing left, height 1 (x from the front of the helmet)
const BODY = [
  [0.07, 0.03, 0.12, 0.008, 0.17, 0.026, 0.185, 0.075, 0.155, 0.1, 0.1, 0.1, 0.07, 0.085, 0.058, 0.058], // helmet
  [0.11, 0.098, 0.16, 0.098, 0.17, 0.13, 0.12, 0.13], // neck
  [0.08, 0.13, 0.2, 0.12, 0.3, 0.2, 0.3, 0.36, 0.26, 0.44, 0.13, 0.45, 0.09, 0.36, 0.06, 0.24], // torso
  [0.15, 0.112, 0.3, 0.1, 0.345, 0.16, 0.325, 0.262, 0.2, 0.272, 0.15, 0.2], // shoulder block
  [0.17, 0.2, 0.25, 0.2, 0.25, 0.36, 0.19, 0.37], // upper arm
  [0.18, 0.372, 0.25, 0.362, 0.22, 0.5, 0.16, 0.5], // forearm
  [0.15, 0.502, 0.22, 0.502, 0.21, 0.56, 0.16, 0.572, 0.13, 0.54], // hand
  [0.12, 0.44, 0.27, 0.43, 0.28, 0.52, 0.2, 0.55, 0.12, 0.52], // pelvis
  [0.18, 0.5, 0.28, 0.5, 0.29, 0.7, 0.21, 0.71], // far thigh
  [0.21, 0.712, 0.29, 0.702, 0.31, 0.92, 0.24, 0.93], // far shin
  [0.22, 0.932, 0.32, 0.922, 0.33, 0.97, 0.2, 0.98], // far foot
  [0.1, 0.5, 0.2, 0.5, 0.18, 0.69, 0.09, 0.69], // near thigh
  [0.07, 0.682, 0.19, 0.682, 0.18, 0.742, 0.08, 0.75], // knee guard
  [0.09, 0.745, 0.18, 0.745, 0.17, 0.93, 0.1, 0.94], // near shin
  [0.02, 0.942, 0.17, 0.932, 0.18, 0.99, 0, 0.99], // near foot
];
const PITCH = 22.5,
  SPEED = 270, // design px per second (~0.3 H/s, 12 rows/s)
  T_AL = 7.4, // the alarm, then the cycle repeats (for long CYCLE settings)
  CYC = 11;

EV('neuron', { tv: 1.8, eoe: 1.6, rb: 1 }, 'plan', () => {
  const once = mkOnce(),
    v2 = chance(0.3), // v2's palette: magenta streaks beside a dark red rail
    alarm = chance(0.75),
    rb = E.id === 'rb',
    s = Math.min(W / 1600, H / 900),
    ox = (W - 1600 * s) / 2,
    oy = (H - 900 * s) / 2,
    q = s * DPR,
    off = [Math.floor(rr(0, LEFT.length)), Math.floor(rr(0, MID.length)), Math.floor(rr(0, MID.length))],
    rc = '#e03030',
    gc = rb ? '#a4ff60' : '#6be088';
  // ---- the static layer: rails, figures, labels, headers ----
  const st = document.createElement('canvas');
  st.width = Math.max(2, Math.round(W * DPR));
  st.height = Math.max(2, Math.round(H * DPR));
  const o = st.getContext('2d');
  o.scale(DPR, DPR);
  o.translate(ox, oy);
  o.scale(s, s);
  // slimmer than the drawn parts and leaning forward a little, so it stands like the EVA and not a mannequin
  const lean = (x, y) => 0.04 + x * 0.82 - (1 - y) * 0.07;
  // the silhouette as one path of its parts, each corner rounded off (cel line art, not a polygon)
  const body = (x0, y0, h, fill, after) => {
    o.save();
    o.beginPath();
    BODY.forEach(P => {
      const n = P.length / 2,
        V = i => [x0 + lean(P[((i + n) % n) * 2], P[((i + n) % n) * 2 + 1]) * h, y0 + P[((i + n) % n) * 2 + 1] * h],
        cut = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      for (let i = 0; i < n; i++) {
        const v = V(i),
          a = cut(v, V(i - 1), 0.3),
          b = cut(v, V(i + 1), 0.3);
        i ? o.lineTo(...a) : o.moveTo(...a);
        o.quadraticCurveTo(v[0], v[1], b[0], b[1]);
      }
      o.closePath();
    });
    fill();
    if (after) after();
    o.restore();
  };
  const lbl = (t, x, y, f = FC(25, 700), c = rc) => {
    o.font = f;
    o.fillStyle = c;
    o.textAlign = 'left';
    o.textBaseline = 'middle';
    o.fillText(t, x, y);
  };
  // left rail: notched lime (v1/v4) or dark red (v2)
  o.fillStyle = v2 ? '#8a0a08' : rb ? '#a4ff40' : '#89b550';
  o.beginPath();
  [
    [292, -20],
    [326, -20],
    [326, 96],
    [312, 110],
    [312, 196],
    [326, 210],
    [326, 450],
    [312, 464],
    [312, 512],
    [340, 512],
    [340, 540],
    [326, 552],
    [326, 920],
    [292, 920],
  ].forEach(([x, y]) => o.lineTo(x, y));
  o.fill();
  // warm figure: diagonal brush streaks clipped to the silhouette, yellow at the top to red at the bottom
  body(
    330,
    10,
    880,
    () => {
      o.clip();
      const g = o.createLinearGradient(380, 0, 620, 880);
      (v2
        ? [
            [0, '#c03aa0'],
            [0.5, '#a01a80'],
            [1, '#6a0d70'],
          ]
        : [
            [0, '#f0d050'],
            [0.35, '#f08a28'],
            [0.7, '#d83018'],
            [1, '#a01010'],
          ]
      ).forEach(([p, c]) => g.addColorStop(p, c));
      o.fillStyle = g;
      for (let i = 0; i < 150; i++) {
        const x = rr(330, 650),
          y = rr(0, 900),
          l = rr(30, 140),
          w = rr(3, 10),
          a = rr(-0.75, -0.45);
        o.beginPath();
        o.moveTo(x, y);
        o.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        o.lineTo(x + Math.cos(a) * l + w, y + Math.sin(a) * l + w * 0.4);
        o.lineTo(x + w * 1.6, y + w);
        o.fill();
      }
    },
    null
  );
  // cool figure: cyan → blue with a hard cel shadow down its back and dark navy seams
  body(
    948,
    18,
    880,
    () => {
      const g = o.createLinearGradient(950, 0, 1250, 0);
      g.addColorStop(0, rb ? '#70d0ff' : '#61b8c8');
      g.addColorStop(0.55, '#3a70d0');
      g.addColorStop(1, '#2030c0');
      o.fillStyle = g;
      o.fill();
      o.clip();
      o.fillStyle = 'rgba(8,16,90,.55)';
      o.beginPath();
      o.moveTo(1130, 0);
      for (let y = 0; y <= 900; y += 60) o.lineTo(1100 + Math.sin(y * 0.02) * 30 + (y / 900) * 40, y);
      o.lineTo(1300, 900);
      o.lineTo(1300, 0);
      o.fill();
    },
    () => {
      o.strokeStyle = '#0a1040';
      o.lineWidth = 3;
      o.stroke();
      // armour seams and the single lens
      const P = (x, y) => [948 + lean(x, y) * 880, 18 + y * 880];
      o.beginPath();
      [
        [0.09, 0.2, 0.2, 0.19],
        [0.1, 0.3, 0.25, 0.3],
        [0.16, 0.13, 0.16, 0.44],
        [0.2, 0.15, 0.3, 0.15],
        [0.11, 0.6, 0.19, 0.6],
        [0.12, 0.84, 0.17, 0.84],
        [0.23, 0.6, 0.28, 0.6],
      ].forEach(([a, b, c, d]) => {
        o.moveTo(...P(a, b));
        o.lineTo(...P(c, d));
      });
      o.stroke();
      o.fillStyle = '#e8f8ff';
      o.beginPath();
      o.arc(...P(0.078, 0.058), 11, 0, Math.PI * 2);
      o.fill();
      o.stroke();
    }
  );
  // right rail: thin violet
  FR0(o, 1262, 0, 24, 900, rb ? '#a070ff' : '#6a24b8');
  // labels beside the rails and figures
  [
    ['SYNAPSE-L', 338, 62],
    ['SGL', 336, 240],
    ['00', 336, 272],
    ['NOR', 336, 318],
    ['01', 336, 350],
    ['PG1-', 300, 526],
    ['SENSORY', 352, 578],
    ['ROOT', 352, 610],
    ['SPINAL', 334, 652],
    ['NERVE', 334, 684],
    ['AXON', 360, 756],
    ['CELL-B', 344, 788],
    ['SYNAPSE-R', 1022, 50],
    ['SGR', 1178, 112],
    ['NOR', 1178, 168],
    ['SPINAL', 1096, 520],
    ['CORD', 1096, 552],
    ['PROTO', 1130, 598],
    ['TYPE', 1150, 630],
  ].forEach(([t, x, y]) => lbl(t, x, y));
  lbl('EVA-00', 1094, 686, FB(40, 800));
  lbl('SENSORY NEURON', -62, 262, FC(30, 700));
  lbl('MOTOR NEURON', 632, 646, FC(30, 700));
  lbl('PROTO NEURON', 1306, 266, FC(30, 700));
  // list windows [x, top, bottom]: four lines above the outer headers, five below MOTOR NEURON
  const WIN = [
    [
      [28, 128, 226],
      [28, 296, 812],
    ],
    [
      [722, 96, 610],
      [722, 680, 800],
    ],
    [
      [1316, 128, 226],
      [1316, 296, 812],
    ],
  ];
  const lists = [LEFT, MID, MID];
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      X.drawImage(st, 0, 0, W, H);
      const t = lt % CYC,
        k = Math.floor(lt / CYC),
        al = alarm ? t - T_AL : -1;
      once('c' + Math.floor(lt / 1.6), true, () => chatS('chatter'));
      // the alarm: red-out in two cel steps, then the middle list fattens into a block, then it strobes
      const red = al >= 0.08,
        pale = al >= 0 && al < 0.08,
        fat = al < 0.2 ? 0 : Math.min(1, Math.floor(((al - 0.2) / 1.4) * 24) / 24),
        strob = al >= 1.6;
      if (al >= 0) once('ng' + k, true, () => sfx('ng'));
      if (strob) once('al' + k, true, () => sfx('alarm'));
      X.save();
      X.translate(ox, oy);
      X.scale(s, s);
      X.textAlign = 'left';
      X.textBaseline = 'middle';
      lists.forEach((Ls, c) => {
        const dir = c === 1 ? 1 : -1, // middle list scrolls down
          sh = t * SPEED,
          base = c === 1 ? WIN[1][0][1] - PITCH / 2 : 812 + PITCH / 2,
          col = pale ? '#d8ffe0' : red ? '#c01010' : c === 1 ? rc : gc;
        if (c === 1 && strob && !strobe(al - 1.6, 24, [1, 1], true, true)) return; // 1 anime frame on, 1 off: 12 Hz (v4-S11b)
        for (const [x, y0, y1] of WIN[c]) {
          X.save();
          X.beginPath();
          X.rect(x - 10, y0, 280, y1 - y0);
          X.clip();
          // item n sits at base - dir·(n·PITCH) + dir·sh … only items that have entered exist
          const n0 = Math.max(0, Math.floor((sh - (dir > 0 ? y1 - base : base - y0)) / PITCH) - 1),
            n1 = Math.floor((sh + (dir > 0 ? base - y0 : y1 - base)) / PITCH) + 1;
          for (let n = n0; n <= n1; n++) {
            const y = base + dir * (sh - n * PITCH);
            if (y < y0 - PITCH || y > y1 + PITCH) continue;
            const it = Ls[(n + off[c]) % Ls.length],
              ind = it[0] === ' ';
            if (c === 1 && fat > 0) {
              // lines thicken until they merge (brightness 40 → 80 of 255 in the reference)
              X.fillStyle = `rgb(${Math.round(110 + fat * 90)},${Math.round(8 + fat * 8)},8)`;
              X.fillRect(x - 4, y - PITCH * (0.22 + fat * 0.3), 150 + fat * 70, PITCH * (0.44 + fat * 0.6));
            }
            X.font = FC(16.5, 700);
            X.fillStyle = c === 1 && fat > 0.6 ? '#ff3020' : col;
            X.fillText(ind ? it.slice(1) : it, x + (ind ? 14 : 0), y);
          }
          X.restore();
        }
      });
      X.restore();
    },
  };
});

function FR0(o, x, y, w, h, c) {
  o.fillStyle = c;
  o.fillRect(x, y, w, h);
}
