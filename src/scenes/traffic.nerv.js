import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
const GATES = [
  ['GATE', 'ゲート'],
  ['UNDERPASS', '地下道'],
  ['TUNNEL', 'トンネル'],
  ['RAMP', '斜路'],
];

/* Traffic control, NERV version: a 1990s traffic control mimic board, drawn as the support-line diagram draws its lines
   (17830: fat flat bands shading green → yellow → red between boxed labels), with the big solid triangles of the
   INTRUDER TRACE PATH screen (108904 / 108988). The district's road map fills the frame, edge to edge:
   - each road a fat band with a dashed black centre line, the avenues and the ring road wider than the streets, on
     black; the blocks between them black, a thin outline and their number (PARK, its outline dashed); the roads
     beyond the district's crossings dim; the avenues' and streets' names boxed at the edges;
   - each segment's band coloured by its flow: green free, yellow slow, red jammed (its load as the original's,
     draining once the evacuation priority is out); each crossing a box with a two-lamp signal head (GO green, or
     yellow on the change; STOP red);
   - the three evacuation routes: big white triangles stepping along their bands to the exits on twos, crossing by
     crossing three anime frames apart (the green wave), each route's letter at its start; each exit a box at the
     frame's edge with its gate's name;
   - in the jam variant (?v=jam|clean) a crossing on a route jams: a red box and JAM 渋滞, the road behind it red; a
     detour round the block lights with yellow triangles;
   - from about 6.5 s the roads close: hazard-striped barriers drop across every segment, sweeping across the map,
     the closed bands grey; each route closes behind its last vehicles, its exit's barrier CLOSING (two-cel), one
     white cel, then down and the box red, CLOSED;
   - in the foot the title, the state on a slab (swapping solid and outlined at each change, ending on a green
     道路閉鎖完了 / ROADS CLOSED), a key, and at the bottom right the vehicles cleared giant over the clock;
   - on a tall screen the map is turned a quarter (the avenues across the screen), the title above it.
   Same random draws, timeline and sounds as the original (traffic.js). */
EVN('traffic', { tv: 1.2, eoe: 1.1, rb: 1.0 }, 'plan', () => {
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

  // ---- the status box (the original's slot) ----
  function slotState(lt) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (lt >= tJ && lt < tRr) return { mode: 'jam', inv: flip(lt - tJ, 5), k: 'r' };
    if (lt >= tRr && lt < tJc) return { mode: 'det', inv: lt < tRr + 0.8 && flip(lt - tRr, 5), k: 'g' };
    if (lt >= tCl) return { mode: 'close', inv: lt < tCl + 0.8 && flip(lt - tCl, 5), k: 'r' };
    if (lt >= tP) return { mode: 'prio', inv: lt < tP + 0.8 && flip(lt - tP, 5), k: 'g' };
    return { mode: 'norm', inv: false, k: 'a' };
  }
  const MSG = {
    norm: ['NORMAL FLOW', '通常交通'],
    prio: ['EVACUATION PRIORITY', '優先信号'],
    jam: ['CONGESTION', '渋滞発生'],
    det: ['DETOUR OPEN', '迂回誘導'],
    close: ['CLOSING ROADS', '道路閉鎖中'],
    fin: ['ROADS CLOSED', '道路閉鎖完了'],
  };

  /* ---------- layout: the mimic board over the foot (title, slab, key, the count); turned a quarter on a tall
     screen, with the title above it ---------- */
  const AW = 26, // an avenue's band
    NB = 36; // a crossing's box
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    const short = port && h < 1500,
      map = port ? [0, short ? 116 : 150, w, h - (short ? 116 : 150) - (short ? 330 : 440)] : [0, 0, w, h - 216],
      [mx, my, mw, mh] = map,
      nx = f => (f - xs[0]) / (xs[NC - 1] - xs[0]),
      ny = f => (f - ys[0]) / (ys[NR - 1] - ys[0]),
      // the avenues run along the screen's x (y on a tall screen), the streets the other way; room at the ends for
      // the exits
      a0 = port ? my + 96 : mx + 150,
      a1 = port ? my + mh - 96 : mx + mw - 150,
      s0 = port ? mx + 104 : my + 96,
      s1 = port ? mx + mw - 104 : my + mh - 96,
      av = xs.map(f => a0 + nx(f) * (a1 - a0)),
      st = ys.map(f => s0 + ny(f) * (s1 - s0)),
      sw = j => (j === ring ? 30 : 20); // a street's band (the ring road wider)
    return (G = {
      port,
      short,
      w,
      h,
      map,
      av,
      st,
      sw,
      TS: port ? 36 : w < 1150 ? 32 : 40, // the triangles' size
      P: (i, j) => (port ? [st[j], av[i]] : [av[i], st[j]]),
      D: (di, dj) => (port ? [dj, di] : [di, dj]),
      foot: my + mh,
    });
  }
  // a segment's band width
  const bandW = (g, s) => (s.h ? g.sw(s.j1) : AW);
  // a road's run between its crossings' boxes, in the direction of flow (fd)
  function run(g, s, fd = 1) {
    const [x1, y1] = g.P(s.i1, s.j1),
      [x2, y2] = g.P(s.i2, s.j2),
      l = Math.hypot(x2 - x1, y2 - y1),
      ux = (x2 - x1) / l,
      uy = (y2 - y1) / l,
      e = NB / 2,
      a = [x1 + ux * e, y1 + uy * e],
      b = [x2 - ux * e, y2 - uy * e];
    return fd > 0 ? [a, b] : [b, a];
  }
  const SIDE = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
  // the exit road: from the route's last crossing to the map's edge (b), where its label sits; its band width
  function stub(g, R) {
    const [i, j] = R.nodes[R.nodes.length - 1],
      [x, y] = g.P(i, j),
      [sx, sy] = g.D(...SIDE[R.side]),
      [mx, my, mw, mh] = g.map;
    return {
      a: [x + (sx * NB) / 2, y + (sy * NB) / 2],
      b: [sx ? (sx < 0 ? mx : mx + mw) : x, sy ? (sy < 0 ? my : my + mh) : y],
      sx,
      sy,
      wd: R.side === 'L' || R.side === 'R' ? g.sw(j) : AW,
    };
  }
  // the exit's label box at the map's edge: [x, y, w, h]
  function exitBox(g, R) {
    const sb = stub(g, R),
      [ex, ey] = sb.b,
      bw = Math.max(118, MW(R.gate[0], FB(15 / 0.72, 900)) * 0.8 + 28),
      bh = 58;
    return [
      sb.sx < 0 ? ex + 6 : sb.sx > 0 ? ex - 6 - bw : ex - bw / 2,
      sb.sy < 0 ? ey + 6 : sb.sy > 0 ? ey - 6 - bh : ey - bh / 2,
      bw,
      bh,
    ];
  }
  // a road's band from p to q (on a straight run), wd wide, added to the current path
  function band(p, q, wd) {
    const x0 = Math.min(p[0], q[0]),
      y0 = Math.min(p[1], q[1]);
    if (Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1])) X.rect(x0, y0 - wd / 2, Math.abs(q[0] - p[0]), wd);
    else X.rect(x0 - wd / 2, y0, wd, Math.abs(q[1] - p[1]));
  }
  // the dashed centre line along p → q, added to the current path
  function centre(p, q) {
    X.moveTo(p[0], p[1]);
    X.lineTo(q[0], q[1]);
  }
  // a hazard-striped barrier across the road at m (blocks of the hazard colour and black, outlined), the road wd wide
  // and running across the screen (hz) or up it; its blocks are added to `blk`, its frame to `frm`
  function barrier(m, wd, hz, blk, frm) {
    const L = wd + 30,
      th = 14,
      n = Math.max(3, Math.round(L / 11) | 1),
      u = L / n,
      [x, y, bw, bh] = hz ? [m[0] - th / 2, m[1] - L / 2, th, L] : [m[0] - L / 2, m[1] - th / 2, L, th];
    frm.push([x, y, bw, bh]);
    for (let k = 0; k < n; k += 2) blk.push(hz ? [x, y + k * u, bw, u] : [x + k * u, y, u, bh]);
  }
  function drawBarriers(blk, frm, c) {
    X.fillStyle = '#000';
    X.beginPath();
    for (const r of frm) X.rect(...r);
    X.fill();
    X.fillStyle = c;
    X.beginPath();
    for (const r of blk) X.rect(...r);
    X.fill();
    pen(c, 2);
    X.beginPath();
    for (const [x, y, w, h] of frm) X.rect(x, y, w, h);
    X.stroke();
  }
  // a solid triangle pointing (ux, uy), s long and as wide, added to the current path
  function triP(x, y, s, ux, uy) {
    X.moveTo(x + (ux * s) / 2, y + (uy * s) / 2);
    X.lineTo(x - (ux * s) / 2 - (uy * s) / 2, y - (uy * s) / 2 + (ux * s) / 2);
    X.lineTo(x - (ux * s) / 2 + (uy * s) / 2, y - (uy * s) / 2 - (ux * s) / 2);
    X.closePath();
  }
  // where the big triangles sit along a run p → q: as many as fit, stepping a third of their pitch on twos (ph)
  function triAt(p, q, TS, ph) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      ux = (q[0] - p[0]) / l,
      uy = (q[1] - p[1]) / l,
      inner = l - TS,
      out = [];
    if (inner <= 0) return out;
    const n = Math.max(1, Math.round(inner / (TS * 2.2))),
      pitch = inner / n;
    for (let k = 0; k < n; k++) {
      const u = TS / 2 + (k + ph / 3) * pitch;
      out.push([p[0] + ux * u, p[1] + uy * u, ux, uy]);
    }
    return out;
  }
  // the slow flow's colour, and the barriers' hazard colour: the era's yellow (its orange in Rebuild, whose yellow
  // key is cyan)
  const SL = () => (E.id === 'rb' ? 'a' : 'b');
  // an ordinary road's flow colour: its steady load (the original's density without its wobble), draining once the
  // priority order is out: green free, yellow slow, red jammed
  function flowK(s, q) {
    let d = s.d0;
    if (q >= tP) d *= 1 - clamp((q - tP - s.dl) / s.dr, 0, 1);
    return d > 0.78 ? 'r' : d > 0.58 ? 'b' : 'g';
  }
  const exitKey = new Set(
    routes.map(R => R.side + (R.side === 'L' || R.side === 'R' ? R.nodes.at(-1)[1] : R.nodes.at(-1)[0]))
  );

  /* ---------- the board: the black blocks, outlined and numbered; the roads beyond the district dim; the road
     names at the edges; the title and the key; one picture ---------- */
  const board = {};
  function drawBoard(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { map, av, st, sw, port, P } = g,
        [mx, my, mw, mh] = map;
      X.save();
      X.beginPath();
      X.rect(mx, my, mw, mh);
      X.clip();
      // the blocks: a thin outline clear of the roads, the block's number (PARK for a park, its outline dashed)
      const edges = (R, lo, hi, wd) => [lo, ...R.map((c, k) => [c - wd(k) / 2 - 14, c + wd(k) / 2 + 14]).flat(), hi];
      const ae = edges(av, (port ? my : mx) - 40, (port ? my + mh : mx + mw) + 40, () => AW),
        se = edges(st, (port ? mx : my) - 40, (port ? mx + mw : my + mh) + 40, sw),
        fN = FB(15 / 0.72, 900);
      blocks.forEach((b, bi) => {
        const [a0, a1] = [ae[b.i * 2], ae[b.i * 2 + 1]],
          [s0, s1] = [se[b.j * 2], se[b.j * 2 + 1]],
          [bx, by, bw, bh] = port ? [s0, a0, s1 - s0, a1 - a0] : [a0, s0, a1 - a0, s1 - s0];
        if (bw < 30 || bh < 30) return;
        pen(A('a', b.park ? 0.5 : 0.4), 1.5, b.park ? [6, 6] : null);
        X.strokeRect(bx, by, bw, bh);
        const lx = Math.max(bx, mx + 4) + 8,
          ly = Math.max(by, my + 4) + 22;
        if (lx + 40 < bx + bw && ly < by + bh - 4)
          T(b.park ? 'PARK' : pad(bi + 1), lx, ly, fN, A('a', b.park ? 0.7 : 0.55), 'left', 'alphabetic', 0.8);
      });
      X.setLineDash([]);
      // the roads beyond the district's crossings, dim (an exit's road is drawn with the live roads)
      const outer = [];
      av.forEach((c, i) => {
        const [x0, y0] = P(i, 0),
          [x1, y1] = P(i, NR - 1),
          // the avenue's ends: before its first street and after its last
          e0 = port ? [mx, y0] : [x0, my],
          e1 = port ? [mx + mw, y1] : [x1, my + mh];
        if (!exitKey.has('T' + i)) outer.push([e0, port ? [x0 - NB / 2, y0] : [x0, y0 - NB / 2], AW]);
        if (!exitKey.has('B' + i)) outer.push([port ? [x1 + NB / 2, y1] : [x1, y1 + NB / 2], e1, AW]);
      });
      st.forEach((c, j) => {
        const [x0, y0] = P(0, j),
          [x1, y1] = P(NC - 1, j),
          e0 = port ? [x0, my] : [mx, y0],
          e1 = port ? [x1, my + mh] : [mx + mw, y1];
        if (!exitKey.has('L' + j)) outer.push([e0, port ? [x0, y0 - NB / 2] : [x0 - NB / 2, y0], sw(j)]);
        if (!exitKey.has('R' + j)) outer.push([port ? [x1, y1 + NB / 2] : [x1 + NB / 2, y1], e1, sw(j)]);
      });
      X.fillStyle = A('a', 0.32);
      X.beginPath();
      for (const [p, q, wd] of outer) band(p, q, wd);
      X.fill();
      pen('#000', 2.5, [12, 10]);
      X.beginPath();
      for (const [p, q] of outer) centre(p, q);
      X.stroke();
      X.setLineDash([]);
      X.restore();
      // the road names at the map's edges (an exit's road gets its exit box instead)
      const fs = 16;
      colN.forEach((s, i) => {
        const [x, y] = P(i, 0);
        if (exitKey.has('T' + i)) return;
        if (port) lbox(s, mx + 6, y - fs * 0.72 - 2, fs, 'a', false, 'left', '#000');
        else lbox(s, x, my + 6, fs, 'a', false, 'center', '#000');
      });
      rowN.forEach((s, j) => {
        const [x, y] = P(0, j);
        if (exitKey.has('L' + j)) return;
        if (port) lbox(s, x, my + 6, fs, j === ring ? 'b' : 'a', false, 'center', '#000');
        else lbox(s, mx + 6, y - fs * 0.72 - 2, fs, j === ring ? 'b' : 'a', false, 'left', '#000');
      });
      // the title (in the foot; above the map on a tall screen)
      const fy = g.foot,
        sub = `交通管制   DISTRICT ${pad(ward)} // ${NRt} EVACUATION ROUTES`;
      if (port) cap('TRAFFIC CONTROL', sub, 30, g.short ? 32 : 44, 26);
      else cap('TRAFFIC CONTROL', sub, 30, fy + 18, 24);
      // the key: the flow colours, the route and detour triangles, the barrier (no room on a squarish screen)
      if (port || g.w >= 1150) {
        const [kx, ky] = port ? [g.w * 0.5, fy + 146] : [Math.min(g.w * 0.4, 640), fy + 64],
          f = FB(15 / 0.72, 900),
          dx = port ? 140 : 150,
          lab = (x, y, s, k) => T(s, x + 44, y + 17, f, A(k), 'left', 'alphabetic', 0.8);
        [
          ['g', 'FREE'],
          [SL(), 'SLOW'],
          ['r', 'JAMMED'],
        ].forEach(([k, s], i) => {
          const x = kx + i * dx,
            y = ky;
          FR(x, y + 2, 36, 18, A(k));
          FR(x + 4, y + 10, 10, 2.5, '#000');
          FR(x + 22, y + 10, 10, 2.5, '#000');
          lab(x, y, s, k);
        });
        const y2 = ky + 40;
        X.fillStyle = A('w');
        X.beginPath();
        triP(kx + 18, y2 + 11, 24, 1, 0);
        X.fill();
        lab(kx, y2, 'ROUTE', 'w');
        X.fillStyle = A('b');
        X.beginPath();
        triP(kx + dx + 18, y2 + 11, 24, 1, 0);
        X.fill();
        lab(kx + dx, y2, 'DETOUR', 'b');
        const blk = [],
          frm = [];
        barrier([kx + 2 * dx + 18, y2 + 11], 6, false, blk, frm);
        drawBarriers(blk, frm, A(SL()));
        lab(kx + 2 * dx, y2, 'CLOSED', SL());
      }
    });
  }
  const fmtN = v => String(v).replace(/\B(?=(\d{3})+$)/g, ',');
  // the slab: steady and solid in a state, swapping solid and outlined for its first 0.8 s (all along for the jam)
  const T0 = { norm: 0, prio: tP, jam: tJ, det: tRr, close: tCl, fin: tAll };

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

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        [mx, my, mw, mh] = g.map,
        { TS } = g,
        q = quant(lt, 12),
        ph = Math.floor(lt * 12) % 3,
        fin = lt >= tAll;
      putBoard(drawBoard(g));

      /* --- the roads: each segment's band in its flow colour (grey once closed), the dashed centre line, the routes'
         triangles, the barriers --- */
      X.save();
      X.beginPath();
      X.rect(mx, my, mw, mh);
      X.clip();
      const bands = { g: [], b: [], r: [], x: [] },
        lines = [],
        tris = { w: [], b: [] },
        blk = [],
        frm = [];
      for (const s of segs) {
        const v = segAt(s, lt),
          wd = bandW(g, s),
          [p, e] = run(g, s);
        // the band runs the whole way between the crossings' centres (their boxes cover the ends)
        const c1 = g.P(s.i1, s.j1),
          c2 = g.P(s.i2, s.j2),
          k = v.mode === 'closed' ? 'x' : v.mode === 'jam' ? 'r' : v.mode === 'chev' ? 'g' : flowK(s, q);
        bands[k].push([c1, c2, wd]);
        lines.push([p, e]);
        if (v.mode === 'closed') barrier([(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2], wd, s.h !== g.port, blk, frm);
        else if (v.mode === 'chev' && v.d > 0.08)
          tris[v.k === 'b' ? 'b' : 'w'].push(...triAt(...run(g, s, v.fd), TS, ph));
      }
      // the exit roads, from the last crossing to the edge
      routes.forEach(R => {
        const v = stubAt(R, lt),
          sb = stub(g, R);
        bands[v.mode === 'closed' ? 'x' : 'g'].push([sb.a, sb.b, sb.wd]);
        lines.push([sb.a, sb.b]);
        if (v.mode === 'chev' && v.d > 0.08) tris.w.push(...triAt(sb.a, sb.b, TS, ph));
      });
      for (const k of ['x', 'g', 'b', 'r']) {
        X.fillStyle = k === 'x' ? A('w', 0.2) : A(k === 'b' ? SL() : k);
        X.beginPath();
        for (const [p, e, wd] of bands[k]) band(p, e, wd);
        X.fill();
      }
      pen('#000', 2.5, [12, 10]);
      X.beginPath();
      for (const [p, e] of lines) centre(p, e);
      X.stroke();
      X.setLineDash([]);
      for (const k of ['w', 'b']) {
        if (!tris[k].length) continue;
        X.fillStyle = '#000';
        X.beginPath();
        for (const [x, y, ux, uy] of tris[k]) triP(x, y, TS + 10, ux, uy);
        X.fill();
        X.fillStyle = A(k);
        X.beginPath();
        for (const [x, y, ux, uy] of tris[k]) triP(x, y, TS, ux, uy);
        X.fill();
      }
      drawBarriers(blk, frm, A(SL()));
      // the crossings: a box each with a two-lamp head (GO lit green, or yellow on the change; STOP lit red)
      {
        const lamps = { g: [], b: [], r: [] };
        X.fillStyle = '#000';
        X.beginPath();
        for (const n of nodes) {
          const [x, y] = g.P(n.i, n.j);
          X.rect(x - NB / 2, y - NB / 2, NB, NB);
          const s = nodeAt(n, lt),
            k = s.m === 'red' || s.m === 'jam' ? 'r' : s.m === 'prio' || s.m === 'det' ? 'g' : s.l;
          lamps[k].push(k === 'r' ? [x + 3, y - 6] : [x - 15, y - 6]);
        }
        X.fill();
        pen(A('a'), 2.5);
        X.beginPath();
        for (const n of nodes) {
          const [x, y] = g.P(n.i, n.j);
          X.rect(x - NB / 2 + 1.5, y - NB / 2 + 1.5, NB - 3, NB - 3);
        }
        X.stroke();
        // the unlit lamps' rims
        pen(A('a', 0.55), 1.5);
        X.beginPath();
        for (const n of nodes) {
          const [x, y] = g.P(n.i, n.j);
          X.rect(x - 15, y - 6, 12, 12);
          X.rect(x + 3, y - 6, 12, 12);
        }
        X.stroke();
        for (const k of ['g', 'b', 'r']) {
          X.fillStyle = A(k);
          X.beginPath();
          for (const [x, y] of lamps[k]) X.rect(x, y, 12, 12);
          X.fill();
        }
      }
      // each route's letter at its start, once it is lit (red once the route closes behind its last vehicles)
      routes.forEach(R => {
        if (lt < R.tOn[0]) return;
        const [x, y] = g.P(...R.nodes[0]);
        lbox(R.gl, x + NB / 2 + 4, y + NB / 2 + 4, 18, lt >= R.tRed[0] ? 'r' : 'g', true, 'left');
      });
      X.restore();
      // the jam: a red box round its crossing, JAM boxed beside it
      if (jn && lt >= tJ && lt < tJc) {
        const [x, y] = g.P(jn.i, jn.j),
          r = 32;
        SR(x - r, y - r, r * 2, r * 2, A('r'), 6);
        if (flip(lt - tJ, 6) || lt - tJ > 1) {
          // clear of the road (above the box where the route runs across the screen, beside it where it runs up or
          // down): JAM on a red tag, 渋滞 after it on black
          const R = routes[rj],
            [ax, ay] = g.P(...R.nodes[jm - 1]),
            [bx, by] = g.P(...R.nodes[jm + 1]),
            across = Math.abs(bx - ax) > Math.abs(by - ay),
            jw = MW('渋滞', FM(22)),
            tw = MW('JAM', FC(22, 700)) + 22 * 0.9 + jw + 20,
            tx = across ? x - r : x + r + 10 + tw < w ? x + r + 10 : x - r - 10 - tw,
            ty = across ? y - r - 42 : y - 16,
            bw = lbox('JAM', tx, ty, 22, 'r', true, 'left');
          FR(tx + bw, ty, jw + 20, 22 * 1.45, '#000');
          T('渋滞', tx + bw + 10, ty + 16, FM(22), A('r'), 'left', 'middle');
        }
      }
      // the exits: a barrier dropping across the exit road by its box (CLOSING two-cel, one white cel, then down), the
      // box CLOSED in red
      routes.forEach(R => {
        const sb = stub(g, R),
          gs = gateAt(R, lt),
          [bx, by, bw, bh] = exitBox(g, R),
          on = gs === 'closed' || gs === 'white' || (gs === 'closing' && flip(lt, 6)),
          k = gs === 'white' ? 'w' : gs === 'open' ? 'g' : 'r',
          gx = sb.sx ? (sb.sx < 0 ? bx + bw + 16 : bx - 16) : sb.b[0],
          gy = sb.sy ? (sb.sy < 0 ? by + bh + 16 : by - 16) : sb.b[1];
        if (on) {
          const b1 = [],
            f1 = [];
          barrier([gx, gy], sb.wd + 8, !!sb.sx, b1, f1);
          drawBarriers(b1, f1, A(gs === 'white' ? 'w' : SL()));
        }
        const solid = gs === 'closed' || gs === 'white',
          c = A(k);
        FR(bx, by, bw, bh, solid ? c : '#000');
        if (!solid) SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, c, 3);
        const ink = solid ? '#000' : c;
        T(`EXIT ${R.gl}`, bx + bw / 2, by + 26, FB(22 / 0.72, 900), ink, 'center', 'alphabetic', 0.8);
        T(
          gs === 'open' ? R.gate[0] : gs === 'closing' ? 'CLOSING' : 'CLOSED',
          bx + bw / 2,
          by + bh - 9,
          FB(15 / 0.72, 900),
          ink,
          'center',
          'alphabetic',
          0.8
        );
      });

      /* --- the foot: the slab, the vehicles cleared giant and the clock --- */
      const b = slotState(lt),
        [en, jp] = MSG[b.mode],
        age = lt - T0[b.mode],
        solid = b.mode === 'jam' ? flip(age, 5) : age > (b.mode === 'fin' ? 1.2 : 0.8) || flip(age, 5),
        fy = g.foot,
        [sx, sy, sww, shh] = port
          ? [30, fy + 24, w - 60, g.short ? 96 : 110]
          : [30, fy + 96, w < 1150 ? w * 0.5 - 60 : Math.min(w * 0.4, 640) - 60, 100];
      {
        // the Japanese beside the English (over it in a narrow slab)
        const c = A(b.k),
          ink = solid ? '#000' : c,
          side = sww >= 560,
          jf = side ? Math.min(shh * 0.5, 56) : shh * 0.36,
          jw = side ? MW(jp, FM(jf, 900)) + 20 : 0,
          ef = Math.min(
            shh * (side ? 0.3 : 0.24),
            fit(en, z => FB(z / 0.72, 900), sww - jw - 44, 99, 0.8)
          );
        if (solid) FR(sx, sy, sww, shh, c);
        else SR(sx + 2, sy + 2, sww - 4, shh - 4, c, 4);
        if (side) {
          TI(jp, sx + 20, sy + shh / 2, FM(jf, 900), ink, 'left', 'middle');
          T(en, sx + 20 + jw, sy + shh / 2 + ef / 2, FB(ef / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
        } else {
          TI(jp, sx + 18, sy + shh * 0.1 + jf * 0.9, FM(jf, 900), ink, 'left', 'alphabetic');
          T(en, sx + 18, sy + shh - shh * 0.13, FB(ef / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
        }
      }
      {
        const ch = port ? (g.short ? 110 : 150) : 112,
          cx = port ? 30 : w - 30,
          al = port ? 'left' : 'right',
          cy = port ? h - (g.short ? 64 : 84) : h - 62,
          s = fmtN(cleared(lt)),
          t = clk0 + Math.floor(lt),
          tc = `T+ ${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
        T('VEHICLES CLEARED  退避車両', cx, cy - ch - 18, FC(port ? 22 : 20, 700), A('a'), al);
        T(s, cx, cy, FB(ch / 0.72, 900), A(fin ? 'g' : 'b'), al, 'alphabetic', 0.66);
        T(tc, cx, cy + (port ? 50 : 44), FB((port ? 30 : 26) / 0.72, 900), A('a'), al, 'alphabetic', 0.8);
      }
      X.restore();
    },
  });
});
