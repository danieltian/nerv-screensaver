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
// floor projection: a low, wide plane; yawed a little so the hex rows are not square to the frame. cx: the screen x of
// the axis, hz the horizon, ch the eye height (portrait moves all three; landscape: 800, HZ, CH)
const F = 1000,
  CH = 4,
  HZ = -100,
  YAW = 0.1,
  cy0 = Math.cos(YAW),
  sy0 = Math.sin(YAW);
const proj = (cx, hz, ch) => (x, y, z) => {
  const xr = x * cy0 - (z - 7) * sy0,
    zr = 7 + x * sy0 + (z - 7) * cy0;
  return [cx + (F * xr) / zr, hz + (F * (ch - y)) / zr, zr];
};
// flat-top hex grid on the plane y; returns hex centres and the de-duplicated vertices
function hexGrid(P, r, y, z0, z1) {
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
/* the screen as seen in one design space: the projection, the hexagon (top), the box the floor nodes are taken from
   (box: their extent, the far rim's y, the middle cluster's extent) and the limits the choices below use (lim: the y
   past which a node counts as front, or no longer a fan corner's target; the x band of the rim hubs; the fans'
   half-widths). hexPt places a point given in the landscape frame near the hexagon; inX (portrait only) keeps labels
   and BREAK tags on nodes whose tag fits inside the frame. */
const LAND = {
  P: proj(800, HZ, CH),
  top: TOP,
  hexPt: (x, y) => [x, y],
  box: { x0: -200, x1: 1800, y0: 290, y1: 960, far: 430, m0: 40, m1: 1560, my0: 400, my1: 720 },
  lim: { front: 720, fanY: 760, hub0: 150, hub1: 1450, fanW: 560, hubW: 420 },
  // the status panels: [x, y, align] for the seven DIRECT CONNECTION boxes
  pan: [
    [1594, 18, 'right'],
    [1594, 114, 'right'],
    [1594, 500, 'right'],
    [1594, 700, 'right'],
    [1594, 800, 'right'],
    [6, 712, 'left'],
    [6, 808, 'left'],
  ],
};
/* portrait (W < H): a 900-wide design space as tall as the screen (Hd, 1200 to 2000). The 16:9 frame fitted whole
   was a thin band; here the same camera looks down a narrower, deeper strip of the floor: its far rim at 36 % of the
   height, the eye raised on tall screens so the nearest row (z 2.6) reaches the foot. The hexagon is narrowed to the
   width and floats over the rim at most 1.35 × as tall; the panels keep their corners, the lower ones spread down
   the floor as they sit in landscape. */
function portraitView(Hd) {
  const rim = Hd * 0.36,
    ch = Math.max(CH, (Hd * 0.64 + 30) / (F * (1 / 2.6 - 1 / 10.1))),
    hz = rim - (F * ch) / 10.1,
    ky = Math.min(1.35, (rim - 230) / 247),
    hexPt = (x, y) => [450 + (x - 761) * 0.78, rim - (296 - y) * ky],
    fl = f => rim + (Hd - rim) * f,
    pf = y => fl((y - 296) / 604);
  return {
    P: proj(450, hz, ch),
    top: TOP.map(([x, y, s]) => [...hexPt(x, y), s]),
    hexPt,
    inX: ([x]) => x > 4 && x < 830,
    // the narrow view leaves most of the grid off to the sides: hexes wholly outside this x band are not drawn (it
    // covers the widest portrait screen, a square one pillarboxed to 1200 design px)
    cull: [-200, 1100],
    box: { x0: -100, x1: 1000, y0: rim - 6, y1: Hd + 60, far: fl(0.22), m0: 40, m1: 860, my0: fl(0.17), my1: fl(0.7) },
    lim: { front: fl(0.7), fanY: fl(0.77), hub0: 100, hub1: 800, fanW: 315, hubW: 236 },
    pan: [
      [894, 18, 'right'],
      [894, 114, 'right'],
      [894, pf(500), 'right'],
      [894, pf(700), 'right'],
      [894, pf(800), 'right'],
      [6, pf(712), 'left'],
      [6, pf(808), 'left'],
    ],
  };
}
// the grids and the nodes of a view
function grids(V) {
  const { P, box: b, cull } = V,
    cyan = hexGrid(P, 1, 0, 2.6, 10.1),
    blue = hexGrid(P, 0.5, -0.25, 2.4, 10.3),
    nodes = cyan.vx.filter(([x, y]) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1),
    seen = g =>
      cull
        ? { ...g, hx: g.hx.filter(({ pts }) => pts.some(([x]) => x > cull[0]) && pts.some(([x]) => x < cull[1])) }
        : g;
  return {
    ...V,
    cyan: seen(cyan),
    blue: seen(blue),
    nodes,
    far: nodes.filter(([, y]) => y < b.far),
    mid: blue.vx.filter(([x, y]) => x > b.m0 && x < b.m1 && y > b.my0 && y < b.my1),
  };
}
/* a showing's random choices on a view, drawn from the random helpers given (landscape: the shared generator, in the
   order the scene always drew them, so a seed gives the same screen) */
function choose(V, { rr, ri, chance, shuffle }) {
  const { far, mid, top, lim } = V,
    // portrait keeps the labels and BREAK tags on nodes whose label fits inside the frame
    nodes = V.inX ? V.nodes.filter(V.inX) : V.nodes;
  // labels: 3-digit numbers along the far rim, a dense cluster of small 4-digit ones in the middle, a few in front
  const labs = [];
  shuffle(V.inX ? far.filter(V.inX) : far)
    .slice(0, 15)
    .forEach((p, i) => labs.push({ p, s: FAR[i % FAR.length], el: true, gone: rr(3, 16) }));
  shuffle(mid)
    .slice(0, 60)
    .forEach(p => labs.push({ p, s: String(ri(1000, 9999)), el: chance(0.6), gone: rr(2.5, 16) }));
  shuffle(nodes.filter(([, y]) => y > lim.front))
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
      { p: V.hexPt(rr(420, 620), rr(130, 200)), t: rr(4, 8) },
      { p: [top[2][0] + 80, top[2][1] - 6], t: rr(6, 9) },
    ];
  // the fans: from the six hexagon corners down to floor nodes, and from six rim hubs on to nodes in front
  const src = top.map(([x, y]) => [x, y]),
    hubs = shuffle(far.filter(([x]) => x > lim.hub0 && x < lim.hub1)).slice(0, 6);
  src.push(...hubs);
  const keep = 2, // the corner whose fan survives to the end ('53', top right), as in v4-S42
    keepHubs = hubs
      .map((h, i) => [Math.abs(h[0] - top[keep][0]), i + 6])
      .sort((a, b) => a[0] - b[0])
      .slice(0, 2)
      .map(a => a[1]);
  const fan = [];
  src.forEach(([sx, sy], si) => {
    const pool = (si < 6 ? V.nodes.filter(([, y]) => y < lim.fanY) : V.nodes.filter(([, y]) => y > sy + 60)).filter(
        ([x]) => Math.abs(x - sx) < (si < 6 ? lim.fanW : lim.hubW)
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
  return { ...V, labs, tags, brk, src, fan };
}
// a small seeded generator with the same helpers, for the portrait choices (made on the first portrait frame, so the
// shared generator is not drawn on outside the factory)
function rng(seed) {
  let a = seed >>> 0;
  const R = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + R() * (b - a);
  return {
    rr,
    ri: (a, b) => Math.floor(rr(a, b + 1)),
    chance: p => R() < p,
    shuffle: a => {
      a = a.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(R() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

EV('net3d', { tv: 1.4, eoe: 1.2, rb: 1.8 }, 'tension', () => {
  const once = mkOnce(),
    land = choose(grids(LAND), { rr, ri, chance, shuffle });
  const stat = shuffle(STAT),
    num = () => String(ri(1, 9)).padStart(2, '0'),
    nums = Array.from({ length: 7 }, num),
    ext2 = rr(3.5, 5);
  // the portrait view for the current design height, its choices drawn from one seed per showing (so a height comes
  // back the same after a resize)
  let pv = null;
  const pseed = Math.floor(ext2 * 1e9);
  return {
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      let V = land;
      if (W < H) {
        const Hd = Math.round(clamp((900 * H) / W, 1200, 2000)),
          s = Math.min(W / 900, H / Hd);
        if (pv?.Hd !== Hd) pv = { Hd, ...choose(grids(portraitView(Hd)), rng(pseed)) };
        V = pv;
        X.save();
        X.translate((W - 900 * s) / 2, (H - Hd * s) / 2);
        X.scale(s, s);
      } else DS();
      const { cyan, blue, top, labs, tags, brk, src, fan, pan } = V;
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
      top.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
      X.closePath();
      X.stroke();
      if (celA) {
        // cel A: the ray fans, thinning as links are cut (at .45 opacity from 2026-12-11; "a little more opaque",
        // owner 2026-12-13: .62)
        const tq = (tf * 5) / 24;
        let n = 0;
        X.strokeStyle = 'rgba(244,234,168,.62)';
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
        top.forEach(([x, y]) => {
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
      top.forEach(([x, y, s], i) => {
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
        pan.forEach(([x, y, al], i) =>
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
