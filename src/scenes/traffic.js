import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
// an offscreen canvas the size of the drawing target, drawn into with X, W and H pointing at it
function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H);
  try {
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    fn();
  } finally {
    back();
  }
}
const GATES = [
  ['GATE', 'ゲート'],
  ['UNDERPASS', '地下道'],
  ['TUNNEL', 'トンネル'],
  ['RAMP', '斜路'],
];

/* Road traffic control (交通管制). Not in the reference videos: an original screen in the monitors' vocabulary, the
   city's traffic-control board while the population evacuates, laid out as a poster: a huge title band across the
   top third (the flat colour field of the DANGER / EMERGENCY frames, giant black kanji and English, the clock), with
   the status as a slim black slot inside it; below it, in a row, the road map, the key-intersection table and the
   totals. The map: one district as an 8 × 5 grid of numbered intersections (one row the ring road, invented blocks
   between), each intersection's signal a lamp cycling green / amber / red, each road's flow a row of cells; three
   evacuation routes run to exits at the map's edge through a GATE, UNDERPASS, TUNNEL or RAMP. The table: the key
   intersections and the exits (mode word, signal head, a ten-cell queue bar). The totals: vehicles cleared, routes
   open, roads closed.
   The arc: ordinary traffic (signals cycling, cell counts wobbling on twos); the priority order, then each route
   gets a green wave (its signals go green one after another, 3 anime frames apart, and its road turns to chevrons
   marching to the exit on twos) while the other roads empty; from about 6.5 s the roads close: the other signals
   go ALL RED in a sweep across the map, each route's signals go red behind its last vehicles, and its exit gate
   CLOSING (the barrier stepping across the road, two-cel) then CLOSED (one white cel, then red). The status slot
   ends on ROADS CLEARED AND CLOSED / 道路閉鎖完了, swapping solid ↔ outline at 2.5 a second, then solid. In about 45 %
   of showings (?v=jam|clean pins it) one intersection on a route jams: its ring flashes red, the road behind it
   backs up solid red, the slot flashes CONGESTION; a second later a detour round the block opens (amber chevrons),
   then the jam clears and the route runs on.
   Cost: one board layer holds the title band, the frames, the map and the labels (drawn once a size) and every
   readout (table rows, totals, clock, status slot), each drawn into it again only when what it shows changes; a
   frame is a copy of the board with the flow cells, chevrons, gates and signal lamps drawn over it. */
EV('traffic', { tv: 1.2, eoe: 1.1, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    NC = 8,
    NR = 5,
    ward = ri(1, 9),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    VEH = ri(18, 42) * 100 + ri(0, 99),
    BASE = ri(120, 600),
    xs = Array.from({ length: NC }, (_, i) => (i + 0.5 + rr(-0.16, 0.16)) / NC),
    ys = Array.from({ length: NR }, (_, j) => (j + 0.5 + rr(-0.13, 0.13)) / NR),
    ring = ri(1, NR - 2),
    colN = Array.from({ length: NC }, (_, i) => `AV${i + 1}`),
    rowN = Array.from({ length: NR }, (_, j) => (j === ring ? 'RING' : 'ST-' + String.fromCharCode(65 + j))),
    nid = (i, j) => j * NC + i;
  let jam = pin === 'jam' || (pin !== 'clean' && chance(0.45));

  // ---- roads: every grid segment between neighbouring intersections ----
  const segs = [],
    segOf = new Map(),
    sk = (i1, j1, i2, j2) => `${i1},${j1},${i2},${j2}`;
  const addSeg = (i1, j1, i2, j2) => {
    const s = { id: segs.length, i1, j1, i2, j2, h: j1 === j2, d0: rr(0.25, 0.85), dl: rr(0, 2.6), dr: rr(1.8, 4.2) };
    segs.push(s);
    segOf.set(sk(i1, j1, i2, j2), s);
  };
  for (let j = 0; j < NR; j++) for (let i = 0; i < NC - 1; i++) addSeg(i, j, i + 1, j);
  for (let i = 0; i < NC; i++) for (let j = 0; j < NR - 1; j++) addSeg(i, j, i, j + 1);
  // the segment between two neighbouring nodes, and which way p → q runs along it (+1 from its first node)
  const segBy = (p, q) => {
    const fwd = q[0] > p[0] || q[1] > p[1];
    return [fwd ? segOf.get(sk(p[0], p[1], q[0], q[1])) : segOf.get(sk(q[0], q[1], p[0], p[1])), fwd ? 1 : -1];
  };
  // the blocks between the roads: some split by an alley, a few parks
  const blocks = [];
  for (let j = 0; j <= NR; j++)
    for (let i = 0; i <= NC; i++) blocks.push({ i, j, park: chance(0.08), sp: ri(0, 3), m: rr(0.35, 0.65) });

  // ---- the evacuation routes: L-shaped runs along the streets to an exit at the map's edge ----
  const used = new Set(),
    sides = shuffle(['L', 'R', 'T', 'B']),
    routes = [];
  for (let r = 0; r < 3; r++) {
    let best = null;
    for (let tr = 0; tr < 80 && !best; tr++) {
      const side = sides[(r + Math.floor(tr / 20)) % 4];
      if (routes.some(q => q.side === side)) continue;
      const ex =
          side === 'L'
            ? [0, ri(0, NR - 1)]
            : side === 'R'
              ? [NC - 1, ri(0, NR - 1)]
              : side === 'T'
                ? [ri(1, NC - 2), 0]
                : [ri(1, NC - 2), NR - 1],
        st = [ri(0, NC - 1), ri(0, NR - 1)],
        horiz = side === 'L' || side === 'R';
      if (Math.abs(st[0] - ex[0]) + Math.abs(st[1] - ex[1]) < 6) continue;
      if (horiz ? Math.abs(st[0] - ex[0]) < 3 : Math.abs(st[1] - ex[1]) < 2) continue;
      // first leg across the exit's direction, second leg out to the exit
      const nodes = [st.slice()],
        p = st.slice();
      if (horiz) {
        while (p[1] !== ex[1]) ((p[1] += Math.sign(ex[1] - p[1])), nodes.push(p.slice()));
        while (p[0] !== ex[0]) ((p[0] += Math.sign(ex[0] - p[0])), nodes.push(p.slice()));
      } else {
        while (p[0] !== ex[0]) ((p[0] += Math.sign(ex[0] - p[0])), nodes.push(p.slice()));
        while (p[1] !== ex[1]) ((p[1] += Math.sign(ex[1] - p[1])), nodes.push(p.slice()));
      }
      const ss = nodes.slice(1).map((q, k) => segBy(nodes[k], q));
      if (ss.some(([s]) => used.has(s.id))) continue;
      best = { side, nodes, ss };
    }
    if (!best) continue;
    best.ss.forEach(([s]) => used.add(s.id));
    routes.push({ ...best, no: routes.length + 1, gate: pick(GATES), gl: String.fromCharCode(65 + routes.length) });
  }
  const NRt = routes.length;

  // ---- timing ----
  const tP = snap(rr(0.75, 1.0)), // the priority order
    tCl = snap(rr(6.3, 6.8) + (jam ? 0.9 : 0)); // the roads start closing
  routes.forEach((R, r) => {
    R.t0 = snap(tP + 0.3 + r * rr(0.42, 0.55));
    R.tOn = R.nodes.map((_, k) => R.t0 + k * 3 * AF); // the green wave
    R.tRC = snap(tCl + 0.45 + r * rr(0.45, 0.55));
    R.tRed = R.nodes.map((_, k) => R.tRC + k * 2 * AF); // red behind the last vehicles
    R.gc = R.tRed[R.tRed.length - 1] + 2 * AF; // the gate starts closing
    R.gs = R.gc + 12 * AF; // and is shut
  });

  // ---- intersections ----
  const nodes = [];
  for (let j = 0; j < NR; j++)
    for (let i = 0; i < NC; i++)
      nodes.push({
        i,
        j,
        no: nid(i, j) + 1,
        ph: rr(0, 3.2),
        tOn: 1e9,
        tRed: snap(tCl + (i / (NC - 1)) * 1.1 + rr(0, 0.15)),
        rt: false,
      });
  routes.forEach(R =>
    R.nodes.forEach(([i, j], k) => {
      const n = nodes[nid(i, j)];
      if (!n.rt) n.tRed = 0;
      n.rt = true;
      n.tOn = Math.min(n.tOn, R.tOn[k]);
      n.tRed = Math.max(n.tRed, R.tRed[k]);
    })
  );
  routes.forEach((R, r) =>
    R.ss.forEach(([s, fd], k) => {
      s.r = r;
      s.k = k;
      s.fd = fd;
    })
  );

  // ---- the jam: an intersection inside a straight run of the longest route, with a detour round the block ----
  let rj = -1,
    jm = -1,
    jn = null,
    tJ = 1e9,
    tRr = 1e9,
    tJc = 1e9;
  if (jam) {
    const cand = [];
    routes.forEach((R, r) => {
      for (let m = 1; m < R.nodes.length - 1; m++) {
        const a = R.nodes[m - 1],
          b = R.nodes[m + 1];
        if (a[0] !== b[0] && a[1] !== b[1]) continue; // a corner
        const h = a[1] === b[1];
        for (const sg of [1, -1]) {
          const off = h ? [0, sg] : [sg, 0],
            d = [a, R.nodes[m], b].map(p => [p[0] + off[0], p[1] + off[1]]);
          if (d.some(p => p[0] < 0 || p[0] >= NC || p[1] < 0 || p[1] >= NR)) continue;
          const path = [a, ...d, b],
            ds = path.slice(1).map((q, k) => segBy(path[k], q));
          if (ds.some(([s]) => used.has(s.id))) continue;
          cand.push({ r, m, path, ds, sc: R.nodes.length + rr(0, 2) - Math.abs(m - R.nodes.length / 2) * 0.5 });
        }
      }
    });
    if (cand.length) {
      const c = cand.reduce((p, q) => (q.sc > p.sc ? q : p));
      rj = c.r;
      jm = c.m;
      const R = routes[rj];
      jn = nodes[nid(...R.nodes[jm])];
      tJ = snap(Math.max(rr(2.9, 3.4), R.tOn[jm] + 0.6));
      tRr = tJ + snap(rr(0.9, 1.1));
      tJc = tRr + snap(rr(1.2, 1.5));
      const dRed = R.tRed[jm];
      c.path.slice(1, 4).forEach(([i, j]) => {
        const n = nodes[nid(i, j)];
        n.det = true;
        n.tRed = Math.max(n.tRed, dRed);
      });
      c.ds.forEach(([s, fd]) => {
        s.det = true;
        s.dfd = fd;
        s.dRed = dRed;
      });
    } else jam = false;
  }
  const tAll = Math.max(...routes.map(R => R.gs), ...nodes.map(n => n.tRed)) + 0.35;

  // ---- states at time lt ----
  function nodeAt(n, lt) {
    if (lt >= n.tRed) return { m: 'red', l: 'r' };
    if (n === jn && lt >= tJ && lt < tJc) return { m: 'jam', l: 'r' };
    if (n.det && lt >= tRr) return { m: 'det', l: 'g' };
    if (lt >= n.tOn) return { m: 'prio', l: 'g' };
    const c = (lt + n.ph) % 3.2;
    return { m: 'norm', l: c < 1.4 ? 'g' : c < 1.8 ? 'b' : 'r' };
  }
  // a road's display: ordinary flow cells, chevrons to the exit, backed-up red, or closed
  function segAt(s, lt) {
    const q = quant(lt, 12),
      na = nodes[nid(s.i1, s.j1)],
      nb = nodes[nid(s.i2, s.j2)];
    if (q >= Math.max(na.tRed, nb.tRed)) return { mode: 'closed' };
    if (s.r !== undefined) {
      const R = routes[s.r],
        tOn = R.tOn[s.k];
      if (q >= tOn) {
        let d = Math.min(0.95, 0.5 + (q - tOn) * 0.8) * clamp((R.tRed[s.k] - q) / 1.1, 0, 1);
        if (s.r === rj && q >= tJ && q < tJc) {
          if (s.k < jm) return { mode: 'jam', d: 1 };
          d = q < tRr ? 0.12 : 0.5;
        }
        return { mode: 'chev', d, k: 'g', fd: s.fd };
      }
    }
    if (s.det && q >= tRr) return { mode: 'chev', d: 0.85 * clamp((s.dRed - q) / 1.0, 0, 1), k: 'b', fd: s.dfd };
    let d = s.d0 + 0.16 * (hash(Math.floor(q * 2) * 7.1 + s.id * 3.3) - 0.5);
    if (q >= tP) d *= 1 - clamp((q - tP - s.dl) / s.dr, 0, 1);
    return { mode: 'cells', d: clamp(d, 0, 1), k: d > 0.72 ? 'b' : 'a' };
  }
  function gateAt(R, lt) {
    if (lt >= R.gs) return lt < R.gs + AF ? 'white' : 'closed';
    if (lt >= R.gc) return 'closing';
    return 'open';
  }
  // the exit road beyond the last intersection
  function stubAt(R, lt) {
    const q = quant(lt, 12),
      tOn = R.tOn[R.tOn.length - 1];
    if (q >= R.gs) return { mode: 'closed' };
    if (q >= tOn && q < R.gc) return { mode: 'chev', d: 0.9 * clamp((R.gc - q) / 1.0, 0, 1), k: 'g', fd: 1 };
    return { mode: 'cells', d: 0, k: 'a' };
  }
  const effT = t => (jam ? t - 0.6 * clamp(t - tJ, 0, tJc - tJ) : t),
    cleared = lt => {
      const u = clamp((effT(quant(lt, 12)) - tP) / (effT(tCl + 1.4) - tP), 0, 1);
      return BASE + Math.round(VEH * (1 - (1 - u) ** 1.7));
    };

  // ---- the key rows of the table: each route's start and corner, the jam, then the exits ----
  const keyN = [];
  routes.forEach(R => {
    const ns = R.nodes;
    keyN.push(nodes[nid(...ns[0])]);
    for (let k = 1; k < ns.length - 1; k++)
      if (ns[k - 1][0] !== ns[k + 1][0] && ns[k - 1][1] !== ns[k + 1][1]) keyN.push(nodes[nid(...ns[k])]);
  });
  if (jn) keyN.push(jn);
  const rows = [...new Set(keyN)]
    .slice(0, 7)
    .sort((p, q) => p.no - q.no)
    .map(n => ({ n, adj: [] }))
    .concat(routes.map(R => ({ R })));
  rows.forEach(rw => {
    if (rw.n)
      rw.adj = segs.filter(sg => (sg.i1 === rw.n.i && sg.j1 === rw.n.j) || (sg.i2 === rw.n.i && sg.j2 === rw.n.j));
  });

  // ---- layout, in design units: the poster ----
  function geo(dw, dh, port) {
    const M = 22,
      G = 16,
      bw = dw - 2 * M,
      th = port ? clamp(dh * 0.21, 250, 340) : Math.round(dh * 0.31),
      sh = port ? 66 : 58,
      title = [M, M, bw, th],
      slot = [M + 12, M + th - sh - 12, bw - 24, sh],
      y0 = M + th + G,
      y1 = dh - M;
    let map, tab, tot;
    if (!port) {
      const w = bw - 2 * G,
        mw = w * 0.52,
        tw = w * 0.3;
      map = [M, y0, mw, y1 - y0];
      tab = [M + mw + G, y0, tw, y1 - y0];
      tot = [M + mw + tw + 2 * G, y0, w - mw - tw, y1 - y0];
    } else {
      const h = y1 - y0 - G,
        mh = h * 0.5,
        tw = (bw - G) * 0.64;
      map = [M, y0, bw, mh];
      tab = [M, y0 + mh + G, tw, h - mh];
      tot = [M + tw + G, y0 + mh + G, bw - tw - G, h - mh];
    }
    const BH = 30,
      g = { M, G, BH, title, slot, map, tab, tot, port };
    // the road area inside the map panel: gutters for the street names, a legend row under it
    const gl = 44,
      gt = 20,
      leg = 26,
      ax = map[0] + gl,
      ay = map[1] + BH + gt,
      aw = map[2] - gl - 10,
      ah = map[3] - BH - gt - leg - 6,
      rw = clamp(Math.min(aw / NC, ah / NR) * 0.15, 7, 17);
    g.m = {
      ax,
      ay,
      aw,
      ah,
      leg,
      rw,
      P: (i, j) => [ax + xs[i] * aw, ay + ys[j] * ah],
      wRow: j => (j === ring ? rw * 1.5 : rw),
    };
    return g;
  }
  // a road's straight run between the cross streets at its ends: from-point, unit direction, length
  function segGeo(g, s) {
    const m = g.m,
      [x1, y1] = m.P(s.i1, s.j1),
      [x2, y2] = m.P(s.i2, s.j2),
      e1 = (s.h ? m.rw : m.wRow(s.j1)) / 2 + 3,
      e2 = (s.h ? m.rw : m.wRow(s.j2)) / 2 + 3;
    return s.h
      ? { x: x1 + e1, y: y1, ux: 1, uy: 0, len: x2 - x1 - e1 - e2, w: m.wRow(s.j1) }
      : { x: x1, y: y1 + e1, ux: 0, uy: 1, len: y2 - y1 - e1 - e2, w: m.rw };
  }
  function stubGeo(g, R) {
    const m = g.m,
      [i, j] = R.nodes[R.nodes.length - 1],
      [x, y] = m.P(i, j),
      wR = m.wRow(j),
      e = (R.side === 'L' || R.side === 'R' ? m.rw : wR) / 2 + 3;
    switch (R.side) {
      case 'L':
        return { x: x - e, y, ux: -1, uy: 0, len: x - e - m.ax + 2, w: wR };
      case 'R':
        return { x: x + e, y, ux: 1, uy: 0, len: m.ax + m.aw - x - e + 2, w: wR };
      case 'T':
        return { x, y: y - e, ux: 0, uy: -1, len: y - e - m.ay + 2, w: m.rw };
      default:
        return { x, y: y + e, ux: 0, uy: 1, len: m.ay + m.ah - y - e + 2, w: m.rw };
    }
  }
  // the flow cells along a run
  function cellsOf(sg, cs) {
    const n = Math.max(1, Math.floor((sg.len + 3) / (cs + 3))),
      st = sg.len / n,
      th = sg.w * 0.46,
      out = [];
    for (let k = 0; k < n; k++) {
      const a = st * k + 1.5,
        b = st * (k + 1) - 1.5,
        x0 = sg.x + sg.ux * a,
        y0 = sg.y + sg.uy * a,
        x1 = sg.x + sg.ux * b,
        y1 = sg.y + sg.uy * b;
      out.push(
        sg.ux
          ? [Math.min(x0, x1), y0 - th / 2, Math.abs(x1 - x0), th]
          : [x0 - th / 2, Math.min(y0, y1), th, Math.abs(y1 - y0)]
      );
    }
    return out;
  }
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    TI(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TI(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    titleBand(g);
    bar(g.map, 'ROAD NETWORK // SIGNAL CONTROL', '道路網 信号制御', g.BH);
    mapStatic(g);
    bar(g.tab, 'KEY INTERSECTIONS // EXITS', '主要交差点', g.BH);
    tabStatic(g);
    bar(g.tot, 'TRAFFIC TOTALS', '交通集計', g.BH);
    totStatic(g);
  }
  // the poster's title band: a flat colour field, giant black kanji and English, the clock in its corner
  function titleBand(g) {
    const [x, y, w, h] = g.title,
      sl = g.slot,
      top = y + 10,
      ah = sl[1] - top - 8, // the room above the status slot
      j = '交通管制',
      e1 = 'TRAFFIC',
      e2 = 'CONTROL',
      sub = `ROAD TRAFFIC CONTROL CENTER // DISTRICT ${pad(ward)} // EVACUATION ROUTES ${routes.map(R => R.gl).join('·')}`;
    FR(x, y, w, h, A('a'));
    SR(x + 4, y + 4, w - 8, h - 8, '#000', 2);
    if (!g.port) {
      // the kanji on the left; the English stacked in two lines to their right; the clock top right
      const jf = fM(j, w * 0.5, ah * 0.92),
        jw = MW(j, jf);
      TI(j, x + 22, top + ah * 0.52, jf, '#000', 'left', 'middle');
      const ex = x + 22 + jw + 30,
        ew = x + w - 22 - ex,
        ef = fB('CONTROL', ew * 0.62, ah * 0.4, 900, 0.82);
      TI(e1, ex, top + ah * 0.27, ef, '#000', 'left', 'middle', 0.82);
      TI(e2, ex, top + ah * 0.7, ef, '#000', 'left', 'middle', 0.82);
      TI(sub, ex, top + ah * 0.97, fB(sub, ew, ah * 0.08, 900, 0.9), '#000', 'left', 'bottom', 0.9);
      g.clk = [x + w - 22, top + ah * 0.06, Math.min(ah * 0.17, ew * 0.05)];
    } else {
      const jf = fM(j, w * 0.62, ah * 0.6),
        jw = MW(j, jf);
      TI(j, x + 18, top + ah * 0.34, jf, '#000', 'left', 'middle');
      const ef = fB('TRAFFIC CONTROL', w - 36, ah * 0.24, 900, 0.82);
      TI('TRAFFIC CONTROL', x + 18, top + ah * 0.8, ef, '#000', 'left', 'middle', 0.82);
      TI(sub, x + 18, top + ah, fB(sub, w - 36, ah * 0.07, 900, 0.9), '#000', 'left', 'bottom', 0.9);
      const cx = x + 18 + jw + 24;
      g.clk = [x + w - 18, top + ah * 0.1, Math.min(ah * 0.16, (x + w - 18 - cx) / 6)];
    }
  }
  // the clock: T+ and seven segments, black on the band
  function clock(g, sec) {
    const [rx, y, dh] = g.clk,
      clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    FR(rx - dh * 6.4, y - 3, dh * 6.4 + 4, dh + 6, A('a'));
    const tw = seven(clk, rx, y, dh, '#000', 'rgba(0,0,0,.12)', 'right');
    T('T+', rx - tw - dh * 0.25, y + dh * 0.55, FB(dh * 0.55, 900), '#000', 'right', 'middle');
  }
  function mapStatic(g) {
    const m = g.m,
      { ax, ay, aw, ah, rw } = m;
    // street edges: x and y extents of the gaps between blocks
    const cx = [ax - 1e3, ...xs.map(u => ax + u * aw), ax + aw + 1e3],
      cy = [ay - 1e3, ...ys.map(v => ay + v * ah), ay + ah + 1e3],
      hx = [0, ...xs.map(() => rw / 2), 0],
      hy = [0, ...ys.map((_, j) => m.wRow(j) / 2), 0];
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    for (const b of blocks) {
      const x0 = Math.max(ax, cx[b.i] + hx[b.i]),
        x1 = Math.min(ax + aw, cx[b.i + 1] - hx[b.i + 1]),
        y0 = Math.max(ay, cy[b.j] + hy[b.j]),
        y1 = Math.min(ay + ah, cy[b.j + 1] - hy[b.j + 1]);
      if (x1 - x0 < 4 || y1 - y0 < 4) continue;
      if (b.park) {
        stripes(x0, y0, x1 - x0, y1 - y0, A('g', 0.16), 7, 0);
        SR(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1, A('g', 0.4), 1);
        continue;
      }
      const sub = [];
      if (b.sp === 1 && x1 - x0 > 30) {
        const xm = x0 + (x1 - x0) * b.m;
        sub.push([x0, y0, xm - 2, y1], [xm + 2, y0, x1, y1]);
      } else if (b.sp === 2 && y1 - y0 > 30) {
        const ym = y0 + (y1 - y0) * b.m;
        sub.push([x0, y0, x1, ym - 2], [x0, ym + 2, x1, y1]);
      } else sub.push([x0, y0, x1, y1]);
      for (const [a, c, d, e] of sub) {
        FR(a, c, d - a, e - c, A('a', 0.09));
        SR(a + 0.5, c + 0.5, d - a - 1, e - c - 1, A('a', 0.36), 1);
      }
    }
    // unlit flow cells on every road
    X.strokeStyle = A('a', 0.22);
    X.lineWidth = 1;
    for (const s of segs) {
      s.sg = segGeo(g, s);
      for (const c of (s.cells = cellsOf(s.sg, g.cs))) X.strokeRect(c[0] + 0.5, c[1] + 0.5, c[2] - 1, c[3] - 1);
    }
    // the evacuation routes: a dim outline along each, so the board shows them before the order
    X.strokeStyle = A('g', 0.35);
    X.lineWidth = 1.5;
    X.setLineDash([5, 4]);
    for (const R of routes) {
      X.beginPath();
      R.nodes.forEach(([i, j], k) => {
        const [x, y] = m.P(i, j);
        k ? X.lineTo(x, y) : X.moveTo(x, y);
      });
      const sg = (R.sg = stubGeo(g, R));
      X.lineTo(sg.x + sg.ux * sg.len, sg.y + sg.uy * sg.len);
      X.stroke();
    }
    X.setLineDash([]);
    // intersection numbers
    const nf = FB(clamp(rw * 0.72, 8, 12), 900);
    for (const n of nodes) {
      const [x, y] = m.P(n.i, n.j);
      TI(pad(n.no), x + rw * 0.62 + 1, y - m.wRow(n.j) * 0.62 - 1, nf, A('a', n.rt ? 1 : 0.6), 'left', 'bottom');
      SR(x - rw * 0.55, y - rw * 0.55, rw * 1.1, rw * 1.1, A('a', 0.45), 1);
    }
    // exits: the gate's name beside its barrier
    const gf = FB(clamp(rw * 0.78, 8, 13), 900);
    for (const R of routes) {
      const sg = R.sg,
        bx = sg.x + sg.ux * (sg.len - rw * 1.1),
        by = sg.y + sg.uy * (sg.len - rw * 1.1),
        lab = `${R.gate[0]} ${R.gl}`;
      R.bp = [bx, by];
      if (sg.ux)
        TI(lab, bx + (sg.ux > 0 ? -4 : 4), by - sg.w / 2 - 3, gf, A('w'), sg.ux > 0 ? 'right' : 'left', 'bottom', 0.9);
      else TI(lab, bx + sg.w / 2 + 4, by + (sg.uy > 0 ? -2 : 2), gf, A('w'), 'left', sg.uy > 0 ? 'bottom' : 'top', 0.9);
    }
    X.restore();
    // street names in the gutters
    const sf = FB(clamp(rw * 0.75, 8, 13), 900);
    xs.forEach((u, i) => TI(colN[i], ax + u * aw, ay - 5, sf, A('a', 0.8), 'center', 'bottom', 0.9));
    ys.forEach((v, j) =>
      TI(rowN[j], ax - 6, ay + v * ah, sf, A(j === ring ? 'w' : 'a', 0.85), 'right', 'middle', 0.86)
    );
    SR(ax - 0.5, ay - 0.5, aw + 1, ah + 1, A('a', 0.5), 1);
    // the legend
    const ly = g.map[1] + g.map[3] - m.leg / 2 - 4,
      lf = FC(Math.min(12, m.leg * 0.48), 700),
      items = [
        ['g', 'PRIORITY 優先'],
        ['b', 'DETOUR 迂回'],
        ['a', 'FLOW 交通量'],
        ['r', 'CONGESTED / CLOSED 渋滞・閉鎖'],
      ];
    let lx = g.map[0] + 14;
    for (const [k, s] of items) {
      const w = 20 + MW(s, lf) + 22;
      if (lx + w - 22 > g.map[0] + g.map[2] - 8) break;
      FR(lx, ly - 5, 14, 10, A(k));
      TI(s, lx + 20, ly + 1, lf, A('a', 0.85), 'left', 'middle');
      lx += w;
    }
  }

  /* ---------- the key-intersection table ---------- */
  const TC = [
    ['No', 0.12],
    ['LOCATION', 0.3],
    ['MODE', 0.26],
    ['SIGNAL', 0.32],
  ];
  function tabGeo(g) {
    const [x, y, w, h] = g.tab,
      hy = y + g.BH + 4,
      hh = Math.min(24, h * 0.06),
      ry = hy + hh + 4,
      rh = Math.min(64, (y + h - 6 - ry) / Math.max(rows.length, 8)),
      iw = w - 20;
    let cx = x + 10;
    const cols = TC.map(([nm, f]) => {
      const c = { nm, x: cx, w: iw * f };
      cx += iw * f;
      return c;
    });
    const fs = Math.min(rh * 0.3, 17);
    return {
      hy,
      hh,
      ry,
      rh,
      cols,
      f: FB(fs, 800),
      fc: FC(fs * 1.08, 700),
      fw: fB('PRIORITY', cols[2].w - 14, rh * 0.28, 900, 0.86),
    };
  }
  function tabStatic(g) {
    const q = (g.q = tabGeo(g)),
      [x, , w] = g.tab,
      f = FB(Math.min(q.hh * 0.62, 14), 800);
    q.cols.forEach(c => TI(c.nm, c.x + 4, q.hy + q.hh / 2, f, A('a', 0.8), 'left', 'middle'));
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1;
    L(x + 8, q.hy + q.hh + 1, x + w - 8, q.hy + q.hh + 1);
  }
  // a row's state: [mode word, colour key, two-cel?, lamp, queue 0–1, queue colour]
  function rowAt(rw, lt) {
    if (rw.n) {
      const n = rw.n,
        s = nodeAt(n, lt),
        q = Math.max(
          0,
          ...rw.adj.map(sg => {
            const v = segAt(sg, lt);
            return v.mode === 'jam' ? 1 : v.d || 0;
          })
        ),
        W0 = {
          norm: ['NORMAL', 'a'],
          prio: ['PRIORITY', 'g'],
          det: ['DETOUR', 'b'],
          jam: ['JAM', 'r'],
          red: ['ALL RED', 'r'],
        }[s.m];
      return [W0[0], W0[1], s.m === 'jam', s.l, q, s.m === 'jam' ? 'r' : q > 0.72 ? 'b' : s.m === 'prio' ? 'g' : 'a'];
    }
    const R = rw.R,
      gs = gateAt(R, lt),
      st = stubAt(R, lt);
    if (gs === 'open') return ['OPEN', 'g', false, 'g', st.d || 0, 'g'];
    if (gs === 'closing') return ['CLOSING', 'a', true, 'b', 0, 'a'];
    return ['CLOSED', 'r', false, 'r', 0, 'r'];
  }
  // a row: two lines, the number, place, mode and signal head over a ten-cell queue bar
  function tRow(g, rw, i, v, ph) {
    const q = g.q,
      [x, , w] = g.tab,
      y = q.ry + i * q.rh,
      cl = q.cols,
      cy = y + q.rh * 0.32,
      [word, k, two, lamp] = v,
      c = word === 'NORMAL' ? A('a', 0.7) : A(k);
    FR(x + 4, y, w - 8, q.rh * 0.6, '#000');
    if (i % 2) FR(x + 6, y + 1, w - 12, q.rh * 0.6 - 1, A('a', 0.06));
    const no = rw.n ? pad(rw.n.no) : `X-${rw.R.gl}`,
      loc = rw.n ? `${colN[rw.n.i]}×${rowN[rw.n.j]}` : `${rw.R.gate[0]} ${rw.R.gl}`;
    T(no, cl[0].x + 4, cy, q.f, rw.n ? A('w') : A('a'), 'left', 'middle');
    T(loc, cl[1].x + 2, cy, q.fc, A('a'), 'left', 'middle', 0.9);
    // the mode word in its box: NORMAL and OPEN outlined, JAM and CLOSING two-cel, the rest solid
    const bx = cl[2].x + 2,
      bw = cl[2].w - 8,
      by = y + 3,
      bh = q.rh * 0.6 - 6,
      solid = word === 'NORMAL' || word === 'OPEN' ? false : two ? ph : true;
    if (solid) FR(bx, by, bw, bh, c);
    else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, c, 1.5);
    T(word, bx + bw / 2, by + bh * 0.55, q.fw, solid ? '#000' : c, 'center', 'middle', 0.86);
    // the signal head: red, amber, green
    const ls = Math.min(bh, (cl[3].w - 16) / 3);
    ['r', 'b', 'g'].forEach((kk, j) => {
      const lx = cl[3].x + 4 + j * (ls + 4),
        ly = by + (bh - ls) / 2;
      if (kk === lamp) FR(lx, ly, ls, ls, A(kk));
      else SR(lx + 0.75, ly + 0.75, ls - 1.5, ls - 1.5, A(kk, 0.4), 1.5);
    });
  }
  // the queue bar under the row: ten cells
  function tQueue(g, i, v) {
    const q = g.q,
      [x, , w] = g.tab,
      y = q.ry + i * q.rh + q.rh * 0.6,
      bh = q.rh * 0.4 - 4,
      n = 10,
      x0 = q.cols[1].x + 2,
      cw = (x + w - 14 - x0) / n,
      lit = Math.round(v[4] * n);
    FR(q.cols[0].x, y, x + w - 10 - q.cols[0].x, bh + 2, '#000');
    if (i % 2) FR(x + 6, y, w - 12, bh + 2, A('a', 0.06));
    TI('Q', q.cols[0].x + 4, y + bh / 2, FB(bh * 0.8, 900), A('a', 0.6), 'left', 'middle');
    for (let k = 0; k < n; k++) {
      const cx = x0 + k * cw;
      if (k < lit) FR(cx, y, cw - 2, bh, A(v[5]));
      else SR(cx + 0.5, y + 0.5, cw - 3, bh - 1, A('a', 0.25), 1);
    }
  }

  /* ---------- totals: three readouts, each its label over its value ---------- */
  const TL = [
    ['VEHICLES CLEARED', '通過台数'],
    ['ROUTES OPEN', '開放経路'],
    ['ROADS CLOSED', '閉鎖道路'],
  ];
  function totStatic(g) {
    const [x, y, w, h] = g.tot,
      iy = y + g.BH + 6,
      ih = h - g.BH - 12,
      rh = ih / 3;
    g.tg = [0, 1, 2].map(i => {
      const ry = iy + rh * i,
        f = Math.min(rh * 0.13, w * 0.08, 20),
        top = ry + f * 2.7,
        vh = ry + rh - top - 8,
        vw = w - 24;
      TI(TL[i][0], x + 12, ry + f * 0.8, FB(f, 900), A('a'), 'left', 'middle', 0.9);
      TI(TL[i][1], x + 12, ry + f * 1.95, FM(f * 0.8), A('a', 0.75), 'left', 'middle');
      if (i) {
        X.strokeStyle = A('a', 0.4);
        X.lineWidth = 1;
        L(x + 8, ry, x + w - 8, ry);
      }
      return {
        clr: [x + 8, top - 2, w - 16, vh + 4],
        x: x + w - 12,
        cy: top + vh / 2,
        f:
          i === 0
            ? Math.min(vh * 0.7, vw / (5 * 0.66 + 0.2))
            : FB(
                fit('00/00', z => FB(z, 900), vw, vh * 0.8, 0.86),
                900
              ),
      };
    });
  }
  function totals(g, v, done) {
    g.tg.forEach((t, i) => {
      FR(...t.clr, '#000');
      if (i === 0) seven(pad(v.veh, 5), t.x, t.cy - t.f / 2, t.f, A('w'), A('w', 0.06), 'right');
      else if (i === 1)
        T(`${pad(v.open)}/${pad(NRt)}`, t.x, t.cy, t.f, A(v.open ? 'g' : done ? 'r' : 'w'), 'right', 'middle', 0.86);
      else T(`${pad(v.cl)}/${segs.length}`, t.x, t.cy, t.f, A(done ? 'r' : v.cl ? 'b' : 'w'), 'right', 'middle', 0.86);
    });
  }

  /* ---------- the status slot, inside the title band ---------- */
  function slotState(lt, af) {
    const ch = Math.floor(af / 2);
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (lt >= tJ && lt < tRr) return { mode: 'jam', inv: flip(lt - tJ, 5), k: 'r' };
    if (lt >= tRr && lt < tJc) return { mode: 'det', inv: false, k: 'b', ch };
    if (lt >= tCl) return { mode: 'close', inv: lt < tCl + 0.8 && flip(lt - tCl, 5), k: 'r', ch };
    if (lt >= tP) return { mode: 'prio', inv: lt < tP + 0.8 && flip(lt - tP, 5), k: 'g', ch };
    return { mode: 'norm', inv: false, k: 'w', ch };
  }
  const MSG = {
    norm: ['NORMAL TRAFFIC FLOW', '通常交通'],
    prio: ['EVACUATION PRIORITY SIGNALS', '優先信号'],
    det: ['DETOUR OPEN // REROUTING', '迂回誘導'],
    close: ['CLOSING ROADS AND GATES', '道路閉鎖中'],
    fin: ['ROADS CLEARED AND CLOSED', '道路閉鎖完了'],
  };
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  function slot(g, b) {
    const [x, y, w, h] = g.slot,
      k = b.k,
      c = b.inv ? '#000' : A(k);
    FR(x - 2, y - 2, w + 4, h + 4, b.inv ? A(k) : '#000');
    if (!b.inv) SR(x + 2, y + 2, w - 4, h - 4, A(k), 2);
    // the label block at the left, then the message, then chevrons marching on twos
    const lw = Math.min(w * 0.17, 190);
    FR(x + 6, y + 6, lw, h - 12, b.inv ? '#000' : A(k));
    TI(
      'STATUS',
      x + 6 + lw * 0.06,
      y + h / 2,
      fB('STATUS', lw * 0.5, h * 0.42),
      b.inv ? A(k) : '#000',
      'left',
      'middle'
    );
    TI('交通状況', x + lw, y + h / 2, fM('交通状況', lw * 0.4, h * 0.34), b.inv ? A(k) : '#000', 'right', 'middle');
    const px = x + lw + 22,
      pw = w - lw - 34,
      [m, mj] = b.mode === 'jam' ? [`CONGESTION // CROSSING No.${pad(jn.no)}`, '渋滞発生'] : MSG[b.mode],
      fs = fitK(m, s => FB(s, 900), pw * 0.6, h * 0.56, 0.86, 'S'),
      tw = MW(m, FB(fs, 900)) * 0.86;
    T(m, px, y + h * 0.54, FB(fs, 900), c, 'left', 'middle', 0.86);
    const jx = px + tw + 18,
      jf = fM(mj, Math.max(10, pw * 0.25), h * 0.5),
      jw = MW(mj, jf);
    TI(mj, jx, y + h * 0.54, jf, c, 'left', 'middle');
    const cx = jx + jw + 18;
    if (b.ch !== undefined && b.mode !== 'norm' && x + w - 12 - cx > 20)
      chevrons(cx, y + h * 0.3, x + w - 12 - cx, h * 0.4, A(k, 0.85), b.ch * 6, 1);
  }

  /* ---------- live: flow cells, chevrons, gates and signal lamps over the map ---------- */
  // chevrons marching along a run on twos; gaps (from the density) travel with them
  function chevRun(sg, d, fd, step, sid) {
    const s = sg.w * 0.78,
      ln = s * 0.55,
      sp = s * 0.95,
      shift = Math.floor(step / 3),
      o = (step % 3) * (sp / 3),
      L0 = sg.len,
      ux = sg.ux * fd,
      uy = sg.uy * fd,
      bx = fd > 0 ? sg.x : sg.x + sg.ux * L0,
      by = fd > 0 ? sg.y : sg.y + sg.uy * L0,
      px = -uy,
      py = ux,
      t = ln * 0.5,
      e = s * 0.45;
    for (let k = 0; ; k++) {
      const p = o + k * sp;
      if (p + ln > L0) break;
      if (hash((k - shift) * 1.73 + sid * 9.1) > d) continue;
      const x0 = bx + ux * p,
        y0 = by + uy * p;
      X.moveTo(x0 + px * e, y0 + py * e);
      X.lineTo(x0 + ux * t + px * e, y0 + uy * t + py * e);
      X.lineTo(x0 + ux * ln, y0 + uy * ln);
      X.lineTo(x0 + ux * t - px * e, y0 + uy * t - py * e);
      X.lineTo(x0 - px * e, y0 - py * e);
      X.lineTo(x0 + ux * t * 0.95, y0 + uy * t * 0.95);
      X.closePath();
    }
  }
  function mapLive(g, lt) {
    const m = g.m,
      step = Math.floor(lt * 12);
    X.save();
    X.beginPath();
    X.rect(m.ax, m.ay, m.aw, m.ah);
    X.clip();
    const chev = { g: [], b: [] },
      closed = [];
    for (const s of segs) {
      const v = segAt(s, lt);
      if (v.mode === 'closed') {
        closed.push(s.sg);
        continue;
      }
      if (v.mode === 'chev') {
        chev[v.k].push([s.sg, v.d, v.fd, s.id]);
        continue;
      }
      const n = s.cells.length,
        lit = v.mode === 'jam' ? n : Math.round(v.d * n);
      if (!lit) continue;
      X.fillStyle = A(v.mode === 'jam' ? 'r' : v.k);
      // the queue fills from the far end of the run (the stop line)
      for (let k = 0; k < lit; k++) {
        const c = s.cells[n - 1 - k];
        X.fillRect(c[0], c[1], c[2], c[3]);
      }
    }
    for (const R of routes) {
      const v = stubAt(R, lt);
      if (v.mode === 'chev') chev.g.push([R.sg, v.d, 1, 50 + R.no]);
      else if (v.mode === 'closed') closed.push(R.sg);
    }
    for (const k of ['g', 'b']) {
      if (!chev[k].length) continue;
      X.fillStyle = A(k);
      X.beginPath();
      for (const [sg, d, fd, id] of chev[k]) chevRun(sg, d, fd, step, id);
      X.fill();
    }
    // closed roads: a red line down the middle
    if (closed.length) {
      X.strokeStyle = A('r', 0.85);
      X.lineWidth = Math.max(2, m.rw * 0.22);
      X.beginPath();
      for (const sg of closed) {
        X.moveTo(sg.x, sg.y);
        X.lineTo(sg.x + sg.ux * sg.len, sg.y + sg.uy * sg.len);
      }
      X.stroke();
    }
    // the exit barriers: two posts while open; a bar stepping across the road while closing; red when shut
    for (const R of routes) {
      const gs = gateAt(R, lt),
        sg = R.sg,
        [bx, by] = R.bp,
        w = sg.w + 6,
        t = Math.max(3, m.rw * 0.4),
        f = gs === 'open' ? 0 : gs === 'closing' ? Math.min(1, (Math.floor((lt - R.gc) * 12) + 1) / 6) : 1;
      X.fillStyle = gs === 'white' ? A('w') : gs === 'closing' ? A('b') : gs === 'closed' ? A('r') : A('g');
      if (sg.ux !== 0) {
        X.fillRect(bx - t / 2, by - w / 2 - t, t, t);
        X.fillRect(bx - t / 2, by + w / 2, t, t);
        if (f) X.fillRect(bx - t / 2, by - w / 2, t, w * f);
      } else {
        X.fillRect(bx - w / 2 - t, by - t / 2, t, t);
        X.fillRect(bx + w / 2, by - t / 2, t, t);
        if (f) X.fillRect(bx - w / 2, by - t / 2, w * f, t);
      }
      if (gs === 'closing' && flip(lt - R.gc, 6)) {
        X.strokeStyle = A('b');
        X.lineWidth = 1.5;
        X.strokeRect(bx - w * 0.75, by - w * 0.75, w * 1.5, w * 1.5);
      }
    }
    // signal lamps; a ring round the priority ones; the jam's ring two-cel
    const ls = m.rw * 0.82,
      byK = { g: [], b: [], r: [] },
      rings = { g: [], b: [] };
    let jr = null;
    for (const n of nodes) {
      const s = nodeAt(n, lt),
        [x, y] = m.P(n.i, n.j);
      byK[s.l].push([x, y]);
      if (s.m === 'prio') rings.g.push([x, y]);
      else if (s.m === 'det') rings.b.push([x, y]);
      else if (s.m === 'jam') jr = [x, y];
    }
    for (const k of ['g', 'b', 'r']) {
      X.fillStyle = A(k);
      for (const [x, y] of byK[k]) X.fillRect(x - ls / 2, y - ls / 2, ls, ls);
    }
    X.lineWidth = 2;
    for (const k of ['g', 'b']) {
      if (!rings[k].length) continue;
      X.strokeStyle = A(k);
      X.beginPath();
      for (const [x, y] of rings[k]) X.rect(x - ls, y - ls, ls * 2, ls * 2);
      X.stroke();
    }
    X.restore();
    if (jr) {
      const r = m.rw * 1.6,
        fj = clamp(m.rw * 0.85, 9, 15),
        jf = FB(fj, 900);
      X.strokeStyle = A('r');
      X.lineWidth = 3;
      X.strokeRect(jr[0] - r, jr[1] - r, r * 2, r * 2);
      if (flip(lt - tJ, 6)) {
        X.fillStyle = A('r');
        X.fillRect(jr[0] - r, jr[1] - r - fj * 1.3, fj * 2.6 + 8, fj * 1.3);
        TI('JAM', jr[0] - r + 4, jr[1] - r - fj * 0.62, jf, '#000', 'left', 'middle');
      }
    }
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: Math.max(10, tAll + 2.4),
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('prio', lt >= tP, () => (sfx('relay'), sfx('servo')));
      routes.forEach((R, r) => {
        once('r' + r, lt >= R.t0, () => chatS('stepper'));
        R.tOn.forEach((t, k) => once(`w${r}.${k}`, lt >= t, () => chatS('tick')));
        once('gc' + r, lt >= R.gc, () => sfx('hydraulic'));
        once('gs' + r, lt >= R.gs, () => chatS('lock'));
      });
      if (jam) {
        once('jam', lt >= tJ, () => (sfx('ng'), sfx('alarm')));
        once('det', lt >= tRr, () => (sfx('relay'), chatS('ratchet')));
        once('jc', lt >= tJc, () => chatS('lock'));
      }
      once('cl', lt >= tCl, () => sfx('ratchet'));
      once('all', lt >= tAll, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port));
            g.cs = g.m.rw * 0.62;
            drawStatic(g, dw, dh);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            done = lt >= tAll,
            ph = flip(lt, 6);
          rows.forEach((rw, i) => {
            const v = rowAt(rw, lt);
            dirty('r' + i, `${v[0]}|${v[3]}|${v[2] ? ph : 0}`, () => tRow(g, rw, i, v, ph));
            dirty('q' + i, `${Math.round(v[4] * 10)}|${v[5]}`, () => tQueue(g, i, v));
          });
          const v = {
            veh: cleared(lt),
            open: routes.filter(R => lt >= R.t0 && lt < R.gs).length,
            cl: segs.filter(s => segAt(s, lt).mode === 'closed').length,
          };
          dirty('tot', `${v.veh}|${v.open}|${v.cl}|${done}`, () => totals(g, v, done));
          const sec = clk0 + Math.floor(af / 24);
          dirty('clk', sec, () => clock(g, sec));
          const b = slotState(lt, af);
          dirty('slot', `${b.mode}|${b.inv}|${b.ch}`, () => slot(g, b));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      mapLive(board.g, lt);
      X.restore();
    },
  });
});
