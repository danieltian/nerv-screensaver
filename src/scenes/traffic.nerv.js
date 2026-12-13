import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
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
const GREEK = ['α', 'β', 'γ', 'δ', 'ε'];

/* Traffic control, NERV version: the grid of + marks with labels (877): every intersection of the district is a +
   with its label (row α–ε, column offset ±00 from the middle avenue), between two green rulers; the roads are thin
   lines between them.
   - the three evacuation routes get their green wave: crosses turn green one after another, three anime frames
     apart, and the road behind them becomes a thick green line with gaps marching to the exit on twos; the other
     roads thin out as they empty;
   - in the jam variant (?v=jam|clean) one crossing on a route jams: a red box round its +, the road behind it
     thick red; a detour round the block opens as a dashed green line and the status box reads DETOUR OPEN;
   - from about 6.5 s the roads close: the other crosses go red in a sweep across the map, each route goes red
     behind its last vehicles and its exit's boxed gate label goes CLOSING (two-cel), one white cel, CLOSED (solid
     red); closed roads are thick red;
   - one count: the vehicles cleared; the status box swaps solid / outline at each change and ends ROADS CLEARED
     AND CLOSED / 道路閉鎖完了.
   On a tall screen the map is turned a quarter (columns down the screen). Same random draws, timeline and sounds
   as the original (traffic.js). */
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
    norm: ['NORMAL TRAFFIC FLOW', '通常交通'],
    prio: ['EVACUATION PRIORITY SIGNALS', '優先信号'],
    det: ['DETOUR OPEN // REROUTING', '迂回誘導'],
    close: ['CLOSING ROADS AND GATES', '道路閉鎖中'],
    fin: ['ROADS CLEARED AND CLOSED', '道路閉鎖完了'],
  };

  // ---- layout: the map between two rulers; on a tall screen turned a quarter ----
  function geo(w, h, port) {
    const map = port ? [130, 330, w - 260, h - 760] : [220, 210, w - 440, h - 470],
      [x, y, mw, mh] = map,
      cols = port ? NR : NC,
      rows = port ? NC : NR;
    return {
      port,
      map,
      arm: clamp(Math.min(mw / cols, mh / rows) * 0.2, 14, 30),
      P: (i, j) => (port ? [x + ys[j] * mw, y + xs[i] * mh] : [x + xs[i] * mw, y + ys[j] * mh]),
      // a grid direction on screen
      D: (di, dj) => (port ? [dj, di] : [di, dj]),
      rul: [y - 90, y + mh + 90],
      foot: port ? y + mh + 150 : y + mh + 130,
    };
  }
  const SIDE = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
  // the exit road: from the route's last crossing to the map's edge
  function stub(g, R) {
    const [i, j] = R.nodes[R.nodes.length - 1],
      [x, y] = g.P(i, j),
      [sx, sy] = g.D(...SIDE[R.side]),
      [mx, my, mw, mh] = g.map,
      e = g.arm + 6;
    return {
      x0: x + sx * e,
      y0: y + sy * e,
      x1: sx ? (sx < 0 ? mx : mx + mw) : x,
      y1: sy ? (sy < 0 ? my : my + mh) : y,
      sx,
      sy,
    };
  }
  // a road's run between its crossings' arms, in the direction of flow (fd)
  function run(g, s, fd = 1) {
    const [x1, y1] = g.P(s.i1, s.j1),
      [x2, y2] = g.P(s.i2, s.j2),
      l = Math.hypot(x2 - x1, y2 - y1),
      ux = (x2 - x1) / l,
      uy = (y2 - y1) / l,
      e = g.arm + 6,
      a = [x1 + ux * e, y1 + uy * e],
      b = [x2 - ux * e, y2 - uy * e];
    return fd > 0 ? [a, b] : [b, a];
  }
  function line(p, q) {
    X.moveTo(p[0], p[1]);
    X.lineTo(q[0], q[1]);
  }
  // a ruler: a line with ticks every so often, the long ones every fifth
  function ruler(x, y, w, dir) {
    pen(A('g'), 3);
    X.beginPath();
    X.moveTo(x, y);
    X.lineTo(x + w, y);
    const n = Math.round(w / 18);
    for (let k = 0; k <= n; k++) {
      const px = x + (k * w) / n;
      X.moveTo(px, y);
      X.lineTo(px, y + dir * (k % 5 ? 8 : 18));
    }
    X.stroke();
  }
  const offs = i => {
    const o = i - Math.floor(NC / 2);
    return (o < 0 ? '-' : o > 0 ? '+' : '±') + pad(Math.abs(o));
  };
  const fmtN = v => String(v).replace(/\B(?=(\d{3})+$)/g, ',');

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
        step = Math.floor(lt * 12),
        fin = lt >= tAll;
      // the rulers, above and below
      ruler(mx - 90, g.rul[0], mw + 180, 1);
      ruler(mx - 90, g.rul[1], mw + 180, -1);
      // the roads: ordinary ones thin, fading as they empty; routes and the detour thick green with gaps marching
      // on twos; backed-up and closed ones thick red
      const thick = { r: [], g: [] },
        flow = [];
      for (const s of segs) {
        const v = segAt(s, lt);
        if (v.mode === 'cells') {
          pen(A('a', 0.25 + 0.6 * v.d), s.h && s.j1 === ring ? 3.5 : 2);
          X.beginPath();
          line(...run(g, s));
          X.stroke();
        } else if (v.mode === 'closed' || v.mode === 'jam') thick.r.push(run(g, s));
        else flow.push([run(g, s, v.fd), v.d, v.k === 'b']);
      }
      routes.forEach(R => {
        const v = stubAt(R, lt),
          sb = stub(g, R),
          p = [
            [sb.x0, sb.y0],
            [sb.x1, sb.y1],
          ];
        if (v.mode === 'closed') thick.r.push(p);
        else if (v.mode === 'chev') flow.push([p, v.d, false]);
        else {
          pen(A('a', 0.25), 2);
          X.beginPath();
          line(...p);
          X.stroke();
        }
      });
      for (const [p, d, det] of flow) {
        const on = det ? 10 : 6 + 20 * d,
          gap = det ? 10 : 8 + 14 * (1 - d);
        pen(A('g'), det ? 6 : 4 + 5 * d, [on, gap]);
        X.lineDashOffset = -(step % 4) * ((on + gap) / 4);
        X.beginPath();
        line(...p);
        X.stroke();
      }
      X.lineDashOffset = 0;
      pen(A('r'), 9);
      X.beginPath();
      for (const p of thick.r) line(...p);
      X.stroke();
      X.setLineDash([]);
      // the crossings: a + each, its colour its signal (orange in ordinary traffic), its label at its shoulder
      const a = g.arm,
        lf = FC(Math.max(14, a * 0.62), 700);
      for (const n of nodes) {
        const [x, y] = g.P(n.i, n.j),
          m = nodeAt(n, lt).m,
          k = m === 'red' || m === 'jam' ? 'r' : m === 'prio' || m === 'det' ? 'g' : 'a',
          t = Math.max(4, a * 0.24);
        FR(x - a, y - t / 2, a * 2, t, A(k));
        FR(x - t / 2, y - a, t, a * 2, A(k));
        T(GREEK[n.j] + offs(n.i), x + a * 0.3, y - a * 0.3, lf, A(k === 'a' ? 'a' : k, k === 'a' ? 0.85 : 1));
      }
      // the jam: a box round its crossing, the word in a tab flashing on ones
      if (jn && lt >= tJ && lt < tJc) {
        const [x, y] = g.P(jn.i, jn.j),
          r = a * 1.45;
        SR(x - r, y - r, r * 2, r * 2, A('r'), 3);
        if (flip(lt - tJ, 6)) lbox('JAM  渋滞', x - r, y - r - a * 1.3, a * 0.8, 'r', true);
      }
      // the exits: a boxed label each beyond the map's edge, its state under it
      const gf = port ? 18 : 17;
      routes.forEach(R => {
        const sb = stub(g, R),
          st = gateAt(R, lt),
          [k, word, fill] =
            st === 'closed'
              ? ['r', 'CLOSED 閉鎖', true]
              : st === 'white'
                ? ['w', 'CLOSED 閉鎖', true]
                : st === 'closing'
                  ? ['a', 'CLOSING', flip(lt, 6)]
                  : ['g', 'OPEN', false],
          lab = `EXIT ${R.gl}`,
          bw = MW(lab, FC(gf, 700)) + gf * 0.9,
          bh = gf * 1.45,
          bx = sb.sx < 0 ? sb.x1 - 14 - bw : sb.sx > 0 ? sb.x1 + 14 : sb.x1 - bw / 2,
          by = sb.sy < 0 ? sb.y1 - 12 - bh - gf * 1.2 : sb.sy > 0 ? sb.y1 + 14 : sb.y1 - bh / 2;
        lbox(lab, bx, by, gf, k, fill, 'left', '#000');
        T(`${R.gate[0]} // ${word}`, bx, by + bh + gf * 0.95, FC(gf * 0.78, 700), A(k === 'w' ? 'r' : k));
      });
      // the title, the status box and the count
      cap(
        'TRAFFIC CONTROL',
        `交通管制   DISTRICT ${pad(ward)} // EVACUATION ROUTES ${routes.map(R => R.gl).join('·')}`,
        50,
        38,
        28,
        fin ? 'g' : 'a'
      );
      const b = slotState(lt),
        [en, jp] = b.mode === 'jam' ? [`CONGESTION // CROSSING No.${pad(jn.no)}`, '渋滞発生'] : MSG[b.mode],
        sx = 50,
        sy = g.foot,
        sw = port ? w - 100 : Math.min(840, w - 520),
        sh = port ? 84 : 70,
        c = b.inv ? '#000' : A(b.k);
      T('STATUS  交通状況', sx, sy - 10, FC(port ? 20 : 17, 700), A('a'));
      FR(sx, sy, sw, sh, b.inv ? A(b.k) : '#000');
      SR(sx + 1.5, sy + 1.5, sw - 3, sh - 3, A(b.k), 3);
      const js = Math.min(
          sh * 0.5,
          fit(jp, z => FM(z, 900), sw * 0.3, 999)
        ),
        jw = MW(jp, FM(js, 900)),
        es = Math.min(sh * 0.4, fit(en, z => FB(z, 900), sw - jw - 60, 999, 0.7) * 0.72);
      TI(jp, sx + 16, sy + sh / 2 + 2, FM(js, 900), c, 'left', 'middle');
      big(en, sx + jw + 38, sy + sh / 2 + es / 2, es, c, 'left', 0.7);
      const cy = port ? sy + sh + 60 : sy - 10,
        cx = w - 50,
        ch = port ? 84 : 76;
      T('VEHICLES CLEARED  退避車両', cx, cy, FC(port ? 20 : 17, 700), A('a'), 'right');
      T(fmtN(cleared(lt)), cx, cy + ch + 14, FB(ch / 0.72, 900), A(fin ? 'g' : 'b'), 'right', 'alphabetic', 0.66);
      X.restore();
    },
  });
});
