import { H, W, X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, ri, rr, shuffle } from '../core/util.js';
import { FB, FC, MW, T } from '../core/type.js';
import { DS, FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v1-S28 / v3-S27 / v4-S42: NETWORK STATUS ANALYSIS, a 3-D hex net seen from slightly above. Two cels alternate on
// every anime frame and are never shown together: A the yellow ray fans from the floating pink hexagon down to the
// floor nodes, B the node ellipses and the orange status panels. Over the shot the links are cut (the fans thin
// from six sources to one), node labels drop out and red BREAK tags appear.
const CY = '#62e6d2',
  OR = '#f8a020',
  // the floating hexagon's corners, in design space (the camera never moves, so they are fixed on screen)
  TOP = [
    [222, 122, '62'],
    [667, 49, ''],
    [1089, 100, '53'],
    [1300, 222, '63'],
    [955, 300, '74'],
    [478, 222, '73'],
  ],
  FAR = ['242', '326', '143', '243', '327', '401', '144', '328', '329', '145', '245', '400', '402', '403', '430'],
  STAT = ['DISCONNECTED', 'SUSPENDED', 'PROTOCOL TIME OUT', 'DISCONNECTED', 'SUSPENDED', 'NO CARRIER'];
// floor projection: a low, wide plane; yawed a little so the hex rows are not square to the frame
const F = 1000,
  CH = 4,
  HZ = -100,
  YAW = 0.1,
  cy0 = Math.cos(YAW),
  sy0 = Math.sin(YAW);
function P(x, y, z) {
  const xr = x * cy0 - (z - 7) * sy0,
    zr = 7 + x * sy0 + (z - 7) * cy0;
  return [800 + (F * xr) / zr, HZ + (F * (CH - y)) / zr, zr];
}
// flat-top hex grid on the plane y; returns hex centres and the de-duplicated vertices
function hexGrid(r, y, z0, z1) {
  const hx = [],
    vx = new Map(),
    dz = r * Math.sqrt(3);
  for (let i = -Math.ceil(13 / (1.5 * r)); i <= Math.ceil(13 / (1.5 * r)); i++)
    for (let j = Math.floor(z0 / dz) - 1; j <= Math.ceil(z1 / dz) + 1; j++) {
      const x = i * 1.5 * r,
        z = j * dz + (i & 1 ? dz / 2 : 0);
      if (z < z0 || z > z1) continue;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3,
          vx0 = x + r * Math.cos(a),
          vz0 = z + r * Math.sin(a),
          p = P(vx0, y, vz0);
        pts.push(p);
        const key = Math.round(vx0 * 100) + ',' + Math.round(vz0 * 100);
        if (!vx.has(key)) vx.set(key, p);
      }
      hx.push({ z, pts });
    }
  return { hx, vx: [...vx.values()] };
}
function hexPath(hx) {
  X.beginPath();
  hx.forEach(({ pts }) => {
    pts.forEach(([x, y], k) => (k ? X.lineTo(x, y) : X.moveTo(x, y)));
    X.closePath();
  });
}
// orange outlined status panel; lines = [[text, size, xscale]]
function panel(lines, x, y, al) {
  const ws = lines.map(([s, z, sx = 0.78]) => MW(s, FC(z, 700)) * sx),
    w = Math.max(...ws) + 26,
    h = lines.reduce((a, [, z]) => a + z * 1.08, 0) + 16,
    bx = al === 'right' ? x - w : x;
  FR(bx, y, w, h, 'rgba(0,0,0,.86)');
  X.strokeStyle = OR;
  X.lineWidth = 3.5;
  X.strokeRect(bx + 2, y + 2, w - 4, h - 4);
  let yy = y + 8;
  lines.forEach(([s, z, sx = 0.78]) => {
    T(s, bx + 13, yy + z * 0.56, FC(z, 700), OR, 'left', 'middle', sx);
    yy += z * 1.08;
  });
}

EV('net3d', { tv: 1.4, eoe: 1.2, rb: 1.8 }, 'tension', () => {
  const once = mkOnce(),
    cyan = hexGrid(1, 0, 2.6, 10.1),
    blue = hexGrid(0.5, -0.25, 2.4, 10.3),
    nodes = cyan.vx.filter(([x, y]) => x > -200 && x < 1800 && y > 290 && y < 960),
    far = nodes.filter(([, y]) => y < 430),
    mid = blue.vx.filter(([x, y]) => x > 40 && x < 1560 && y > 400 && y < 720);
  // labels: 3-digit numbers along the far rim, a dense cluster of small 4-digit ones in the middle, a few in front
  const labs = [];
  shuffle(far)
    .slice(0, 15)
    .forEach((p, i) => labs.push({ p, s: FAR[i % FAR.length], el: true, gone: rr(3, 16) }));
  shuffle(mid)
    .slice(0, 60)
    .forEach(p => labs.push({ p, s: String(ri(1000, 9999)), el: chance(0.6), gone: rr(2.5, 16) }));
  shuffle(nodes.filter(([, y]) => y > 720))
    .slice(0, 10)
    .forEach(p => labs.push({ p, s: String(ri(1000, 9999)), el: true, gone: rr(4, 18) }));
  const tags = shuffle(mid)
      .slice(0, 16)
      .map(p => ({ p, w: rr(30, 52) })),
    // red BREAK tags appear one by one as the links are cut (v4-S42 from about 2.2 s into the shot)
    brk = [
      ...shuffle(nodes)
        .slice(0, 9)
        .map(p => ({ p, t: rr(3, 10) })),
      { p: [rr(420, 620), rr(130, 200)], t: rr(4, 8) },
      { p: [TOP[2][0] + 80, TOP[2][1] - 6], t: rr(6, 9) },
    ];
  // the fans: from the six hexagon corners down to floor nodes, and from six rim hubs on to nodes in front
  const src = TOP.map(([x, y]) => [x, y]),
    hubs = shuffle(far.filter(([x]) => x > 150 && x < 1450)).slice(0, 6);
  src.push(...hubs);
  const keep = 2, // the corner whose fan survives to the end ('53', top right), as in v4-S42
    keepHubs = hubs
      .map((h, i) => [Math.abs(h[0] - TOP[keep][0]), i + 6])
      .sort((a, b) => a[0] - b[0])
      .slice(0, 2)
      .map(a => a[1]);
  const fan = [];
  src.forEach(([sx, sy], si) => {
    const pool = (si < 6 ? nodes.filter(([, y]) => y < 760) : nodes.filter(([, y]) => y > sy + 60)).filter(
        ([x]) => Math.abs(x - sx) < (si < 6 ? 560 : 420)
      ),
      n = si < 6 ? ri(13, 18) : ri(8, 12),
      alive = si === keep || keepHubs.includes(si),
      ts = rr(2.2, 7.2);
    shuffle(pool)
      .slice(0, n)
      .forEach(p =>
        fan.push({ s: si, p, cut: alive ? (chance(0.7) ? 99 : rr(3, 9)) : Math.max(0.9, ts - rr(0, 1.8)) })
      );
  });
  const stat = shuffle(STAT),
    num = () => String(ri(1, 9)).padStart(2, '0'),
    nums = Array.from({ length: 7 }, num),
    ext2 = rr(3.5, 5);
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      DS();
      // the two cels swap every anime frame (v1-S28). A slower swap was tried for comfort; the owner preferred the
      // original speed with the flashing elements toned down (the fans and node rings at about half their brightness)
      const celA = flip(lt, 24),
        // the fan cel is redrawn every 5 anime frames, the label cel every 7 (v1-S28)
        tf = Math.floor((lt * 24) / 5),
        tl = (Math.floor((lt * 24) / 7) * 7) / 24;
      // floor: the dense slate-blue mesh under the big cyan hexes
      X.lineJoin = 'round';
      X.strokeStyle = '#4a6aa4';
      X.lineWidth = 1.3;
      hexPath(blue.hx);
      X.stroke();
      X.strokeStyle = CY;
      [
        [0, 5, 4.2],
        [5, 7.5, 3],
        [7.5, 99, 2],
      ].forEach(([a, b, lw]) => {
        X.lineWidth = lw;
        hexPath(cyan.hx.filter(h => h.z >= a && h.z < b));
        X.stroke();
      });
      // the floating hexagon
      X.strokeStyle = '#f2d4e4';
      X.lineWidth = 4;
      X.beginPath();
      TOP.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
      X.closePath();
      X.stroke();
      if (celA) {
        // cel A: the ray fans, thinning as links are cut
        const tq = (tf * 5) / 24;
        let n = 0;
        X.strokeStyle = 'rgba(244,234,168,.45)';
        X.lineWidth = 1.5;
        X.beginPath();
        fan.forEach((f, i) => {
          if (tq >= f.cut || hash(i * 3.7 + tf * 1.31) < 0.07) return;
          n++;
          X.moveTo(src[f.s][0], src[f.s][1]);
          X.lineTo(f.p[0], f.p[1]);
        });
        X.stroke();
        once('r' + Math.floor(lt / 0.85), lt > 1 && n > 12, () => chatS('relay'));
      } else {
        // cel B: node ellipses (toned down, like everything that exists in one cel only)
        X.save();
        X.globalAlpha = 0.5;
        X.strokeStyle = OR;
        X.lineWidth = 1.6;
        labs.forEach(({ p, el, gone }) => {
          if (!el || tl >= gone) return;
          const s = clamp(150 / p[2] / 14, 0.55, 1.3);
          X.beginPath();
          X.ellipse(p[0], p[1], 11 * s, 4.5 * s, 0, 0, TAU);
          X.stroke();
        });
        TOP.forEach(([x, y]) => {
          X.strokeStyle = '#ff4a6a';
          X.lineWidth = 2.5;
          X.beginPath();
          X.ellipse(x, y, 17, 7, 0, 0, TAU);
          X.stroke();
        });
        X.restore();
      }
      // node numbers (both cels); labels drop out over the shot
      labs.forEach(({ p, s, gone }) => {
        if (tl >= gone) return;
        const z = clamp(150 / p[2], 9, 19);
        T(s, p[0] + z * 0.2, p[1] - z * 0.45, FB(z, 800), OR, 'left', 'bottom', 0.8);
      });
      TOP.forEach(([x, y, s], i) => {
        if (s && tl < 8 + i) T(s, x, y - 14, FB(19, 800), OR, 'center', 'bottom', 0.85);
      });
      tags.forEach(({ p, w }) => FR(p[0] + 8, p[1] - 4, w, 9, '#e02050'));
      brk.forEach(({ p, t }, i) => {
        if (tl < t) return;
        once('b' + i, true, () => chatS('ng'));
        FR(p[0], p[1] - 9, 58, 18, '#e02050');
        T('BREAK', p[0] + 29, p[1] + 1, FB(12, 800), '#3a0010', 'center', 'middle', 0.85);
      });
      if (!celA) {
        // cel B: the status panels, at half strength so the swap reads as a flicker rather than a flash
        X.save();
        X.globalAlpha = 0.5;
        panel([['NETWORK STATUS ANALYSIS', 40, 0.7]], 6, 18);
        panel(
          [
            [(lt > ext2 ? '2nd ' : '') + 'EXTERNAL NETWORK : RIGHT', 44, 0.66],
            ['FROM  NERV COMMAND CONTROL', 22],
            ['TO  TOKYO-3 CENTRAL N.O.C.', 22],
          ],
          6,
          96
        );
        [
          [1594, 18, 'right'],
          [1594, 114, 'right'],
          [1594, 500, 'right'],
          [1594, 700, 'right'],
          [1594, 800, 'right'],
          [6, 712, 'left'],
          [6, 808, 'left'],
        ].forEach(([x, y, al], i) =>
          panel(
            [
              [nums[i] + '  RIGHT DIRECT CONNECTION', 19],
              [stat[i % stat.length], 34, 0.72],
            ],
            x,
            y,
            al
          )
        );
        X.restore();
      }
      X.restore();
    },
  };
});
