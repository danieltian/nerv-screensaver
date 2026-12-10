import { H, W, X } from '../core/canvas.js';
import { clamp, flip, hash, mkOnce } from '../core/util.js';
import { FB, FC, T } from '../core/type.js';
import { DS, FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v1-S29 / v3-S28 / v4-S44: the MAGI network map. Five foreign MAGI copies hack toward Tokyo-3 across a funnel of
// gradient barrier walls. Two cels alternate on every anime frame for the whole shot: A carries the blue intrusion
// web (a fresh random set on every appearance), B the clean map with the two COLLAPSING tags.
const OR = '#ff8a2a',
  // slots of one MAGI unit in its own frame (upright, as MATSUSHIRO): two tall slots on top, one below
  SLOT = [
    [-91, -48, 72, 117, '1'],
    [89, -48, 72, 117, '3'],
    [0, 45, 68, 120, '2'],
  ],
  DOT = [
    [-91, 3],
    [89, 3],
    [0, 96],
  ],
  UNITS = [
    { x: 805, y: 250, a: 0, n: '02', reg: 1 },
    { x: 305, y: 330, a: -Math.PI / 4, n: '06', reg: 0 },
    { x: 1295, y: 330, a: Math.PI / 4, n: '03', reg: 2 },
    { x: 158, y: 689, a: -Math.PI / 2, n: '04', reg: 0 },
    { x: 1442, y: 689, a: Math.PI / 2, n: '05', reg: 2 },
  ],
  // the open zones the blue lines may cross; the walls clip them (v3-S28: they never cross a corridor band)
  REG = [
    [
      [-260, 281],
      [182, 281],
      [338, -60],
      [577, -60],
      [577, 500],
      [412, 728],
      [412, 867],
      [-260, 867],
    ],
    [
      [603, -60],
      [997, -60],
      [997, 398],
      [603, 398],
    ],
  ];
REG.push(REG[0].map(([x, y]) => [1600 - x, y]));
// left-hand walls (mirrored for the right): the SUPPORT LINE V, the outer funnel, the 3rd. DEFENSE LINE band
const SIDE = [
    [
      [-260, 268],
      [167, 268],
      [-20, -10],
    ],
    [
      [167, 268],
      [330, -30],
    ],
    [
      [590, -30],
      [590, 505],
      [425, 735],
      [425, 880],
      [-260, 880],
    ],
    [
      [667, 580],
      [578, 736],
      [578, 930],
    ],
    [
      [425, 743],
      [578, 743],
    ],
  ],
  // the MATSUSHIRO box floor and the MAIN BARRIER box
  WALLS = [
    [
      [590, 411],
      [1010, 411],
    ],
    [
      [590, 505],
      [667, 580],
      [933, 580],
      [1010, 505],
    ],
    ...SIDE,
    ...SIDE.map(w => w.map(([x, y]) => [1600 - x, y])),
  ];
// rounded outline path (the anime's labels are rounded boxes)
function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  X.beginPath();
  X.moveTo(x + r, y);
  X.arcTo(x + w, y, x + w, y + h, r);
  X.arcTo(x + w, y + h, x, y + h, r);
  X.arcTo(x, y + h, x, y, r);
  X.arcTo(x, y, x + w, y, r);
  X.closePath();
}
// orange rounded label box, one or more centred lines; a: rotation about the centre
function tag(lines, x, y, fs, a = 0, c = OR) {
  if (typeof lines === 'string') lines = [lines];
  const f = FC(fs, 700);
  X.font = f;
  const tw = Math.max(...lines.map(s => X.measureText(s).width)),
    w = tw + fs * 0.7,
    h = lines.length * fs * 1.02 + fs * 0.38;
  X.save();
  X.translate(x, y);
  if (a) X.rotate(a);
  rrect(-w / 2, -h / 2, w, h, fs * 0.32);
  X.fillStyle = 'rgba(0,0,0,.82)';
  X.fill();
  X.strokeStyle = c;
  X.lineWidth = Math.max(1.5, fs * 0.11);
  X.stroke();
  lines.forEach((s, i) => T(s, 0, -h / 2 + fs * 0.24 + (i + 0.5) * fs * 1.02, f, c, 'center', 'middle'));
  X.restore();
}
function unit(u) {
  const c = Math.cos(u.a),
    s = Math.sin(u.a),
    P = (lx, ly) => [u.x + lx * c - ly * s, u.y + lx * s + ly * c];
  X.save();
  X.translate(u.x, u.y);
  X.rotate(u.a);
  // body: the union of a wide top bar and a stem, outlined by stroking both before filling both
  X.strokeStyle = '#ff4a26';
  X.lineWidth = 6;
  X.strokeRect(-142, -121, 284, 145);
  X.strokeRect(-49, 10, 98, 110);
  X.fillStyle = '#d82416';
  X.fillRect(-142, -121, 284, 145);
  X.fillRect(-49, 10, 98, 110);
  SLOT.forEach(([sx, sy, w, h]) => {
    rrect(sx - w / 2, sy - h / 2, w, h, 9);
    X.fillStyle = '#000';
    X.fill();
    X.strokeStyle = '#ff7a1a';
    X.lineWidth = 3.5;
    X.stroke();
  });
  X.restore();
  // names and digits stay upright whatever the unit's rotation
  const [mx, my] = P(0, -63);
  T('MAGI', mx, my - 17, FB(24, 800), '#8c1008', 'center', 'middle', 0.85);
  T(u.n, mx, my + 17, FB(32, 800), '#8c1008', 'center', 'middle', 0.85);
  SLOT.forEach(([sx, sy, , , d]) => {
    const [px, py] = P(sx, sy);
    T(d, px, py + 2, FB(54, 900), '#ffa628', 'center', 'middle', 0.9);
  });
}
function poly(pts) {
  X.beginPath();
  pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
}

EV('netmap', { tv: 2, eoe: 1.8, rb: 1.2 }, 'battle', () => {
  const once = mkOnce();
  return {
    dur: 12,
    // v1-S29: flat, front-on, no bezel
    cam: null,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      once('c' + Math.floor(lt / 1.7), lt > 1, () => chatS('chatter'));
      DS();
      const celA = flip(lt, 24),
        set = Math.floor(lt * 12);
      // cel A: the intrusion web, a new random set every time the cel comes round (12 sets a second)
      if (celA) {
        // the web thickens over the shot: ~13 lines per slot at first, ~24 by 6 s
        const per = 13 + Math.round(11 * clamp(lt / 6, 0, 1));
        X.lineWidth = 1.6;
        UNITS.forEach((u, ui) => {
          const c = Math.cos(u.a),
            s = Math.sin(u.a),
            base = Math.atan2(c, -s);
          X.save();
          poly(REG[u.reg]);
          X.clip();
          DOT.forEach(([dx, dy], di) => {
            const ox = u.x + dx * c - dy * s,
              oy = u.y + dx * s + dy * c,
              k0 = set * 7.31 + ui * 131.7 + di * 17.3;
            for (let pass = 0; pass < 2; pass++) {
              X.strokeStyle = pass ? '#a6bcff' : '#4258ff';
              X.beginPath();
              for (let i = 0; i < per; i++) {
                const h1 = hash(k0 + i * 3.1),
                  h2 = hash(k0 + i * 5.7 + 0.3);
                if (h2 > 0.78 !== !!pass) continue;
                const th = base + (h1 + hash(k0 + i * 9.9) - 1) * 1.45,
                  len = 260 + hash(k0 + i * 2.3 + 0.7) * 900;
                X.moveTo(ox, oy);
                X.lineTo(ox + Math.cos(th) * len, oy + Math.sin(th) * len);
              }
              X.stroke();
            }
          });
          X.restore();
        });
      }
      // barrier walls: thick tubes shaded green at the top through yellow and orange to red at the bottom
      const g = X.createLinearGradient(0, 0, 0, 900);
      g.addColorStop(0, '#44d24a');
      g.addColorStop(0.36, '#6cd442');
      g.addColorStop(0.5, '#a8cc3a');
      g.addColorStop(0.64, '#c4ae32');
      g.addColorStop(0.78, '#d4702a');
      g.addColorStop(0.9, '#d8401e');
      g.addColorStop(1, '#d42016');
      X.strokeStyle = g;
      X.lineWidth = 24;
      X.lineJoin = 'miter';
      X.lineCap = 'butt';
      WALLS.forEach(w => {
        poly(w);
        X.stroke();
      });
      UNITS.forEach(unit);
      if (celA)
        UNITS.forEach(u => {
          const c = Math.cos(u.a),
            s = Math.sin(u.a);
          DOT.forEach(([dx, dy]) => {
            const x = u.x + dx * c - dy * s,
              y = u.y + dx * s + dy * c;
            X.fillStyle = 'rgba(255,60,200,.35)';
            X.beginPath();
            X.arc(x, y, 15, 0, 7);
            X.fill();
            X.fillStyle = '#7a9cff';
            X.beginPath();
            X.arc(x, y, 6, 0, 7);
            X.fill();
            X.fillStyle = '#e8f0ff';
            X.beginPath();
            X.arc(x, y, 2.5, 0, 7);
            X.fill();
          });
        });
      // MAGI-01 under Tokyo-3: the pale cyan home block with its three slots
      X.fillStyle = '#b6eee6';
      X.fillRect(752, 668, 96, 100);
      X.fillRect(664, 757, 272, 160);
      [
        [800, 741, 60, 116, '2'],
        [718, 834, 64, 118, '3'],
        [882, 834, 64, 118, '1'],
      ].forEach(([x, y, w, h, d]) => {
        rrect(x - w / 2, y - h / 2, w, h, 8);
        X.fillStyle = '#000';
        X.fill();
        X.strokeStyle = '#6a3010';
        X.lineWidth = 3;
        X.stroke();
        T(d, x, y + 2, FB(52, 900), '#ffa628', 'center', 'middle', 0.9);
      });
      T('MAGI', 800, 829, FB(22, 800), '#16a07a', 'center', 'middle', 0.9);
      T('01', 800, 868, FB(34, 800), '#16a07a', 'center', 'middle', 0.9);
      // labels
      tag('SUPPORT LINE', 436, 36, 22);
      tag('SUPPORT LINE', 1164, 36, 22);
      tag('SUPPORT LINE', 40, 302, 22);
      tag('SUPPORT LINE', 1560, 302, 22);
      tag('MATSUSHIRO', 800, 100, 24);
      T('CHINA', 422, 132, FC(22, 700), OR, 'center', 'middle');
      tag('BEIJING', 450, 170, 24);
      T('GERMANY', 1178, 132, FC(22, 700), OR, 'center', 'middle');
      tag('BERLIN', 1150, 170, 24);
      T('U.S.A', 36, 474, FC(22, 700), OR, 'left', 'middle');
      tag('MASSACHUSETTS', 172, 511, 24);
      T('GERMANY', 1564, 474, FC(22, 700), OR, 'right', 'middle');
      tag('HAMBURG', 1470, 511, 24);
      tag('1st. DEFENSE LINE', 800, 461, 21);
      T('MAIN BARRIER', 800, 506, FB(40, 900), '#ffae30', 'center', 'middle', 0.86);
      tag('2nd. DEFENSE LINE', 800, 549, 21);
      tag('3rd. DEFENSE LINE', 532, 640, 17, -0.95);
      tag('3rd. DEFENSE LINE', 1068, 640, 17, 0.95);
      tag('TOKYO-3', 800, 638, 30);
      tag(['FINAL', 'DEFENSE', 'ZONE'], 702, 712, 17);
      tag(['FINAL', 'DEFENSE', 'ZONE'], 898, 712, 17);
      tag(['LEFT', 'FLANK'], 500, 812, 22);
      tag(['RIGHT', 'FLANK'], 1100, 812, 22);
      tag('LEFT SIDE BARRIER', 622, 836, 13, -Math.PI / 2);
      tag('RIGHT SIDE BARRIER', 978, 836, 13, Math.PI / 2);
      // cel B: the main barrier is giving way on both flanks
      if (!celA) {
        once('x', true, () => sfx('alarm'));
        [437, 1163].forEach(x => {
          rrect(x - 90, 494, 180, 52, 10);
          X.fillStyle = '#a5081d';
          X.fill();
          X.strokeStyle = '#ff3a4a';
          X.lineWidth = 3;
          X.stroke();
          T('COLLAPSING', x, 521, FC(30, 700), '#ff6070', 'center', 'middle');
        });
      }
      X.restore();
    },
  };
});
