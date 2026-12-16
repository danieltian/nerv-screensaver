import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Launch route, NERV version: the original's own rail diagram (catapult.js) in the boxed labels of the support-line
   board (17830: orange outlined boxes with bold names, numbered plates). The whole rail network fills the screen in
   thin dim lines: the launch bays' boxes along the foot, the rails climbing row by row through the junctions to the
   surface exits' boxes along the top, the levels' scale down the left (SURFACE, LV-1 …, CAGES, each with its depth)
   with a dashed level line across; every rail is two track circuits split by a joint (a tick across it), every
   junction with two ways up a small diamond with its boxed number (P01 …) and a blade showing which way it lies.
   - the route sets edge by edge on the anime-frame grid: the point at its foot throws (its diamond a white cel, the
     blade swinging over, then green), its two circuits light green one after the other in a brighter, slightly
     heavier line, and the rails that could foul it lock red (flank protection); the bay's box swaps while it waits,
     the target exit's while the route sets;
   - in about a third of showings (?v=fault|clean) a point sticks half-thrown: its diamond swaps red and white, the
     rail it was sent to flashes red, POINT FAULT; then REROUTE: the route is set round it from there (often to
     another exit), the stuck rail red and the point tagged FAULT for the rest of the run;
   - ROUTE SET, LAUNCH: the car, a white block with its EVA tag, climbs the lit route at constant acceleration on
     twos, its circuit red, the route and its flank locks releasing behind it; the speed (km/h) and G in giant
     figures beside the network (under it on a narrow or tall screen), the G red past the 8 G limit, the route's
     progress (points thrown, circuits lit) in two plates that go solid green when complete. At the surface
     発進 / LIFT-OFF cuts in as a giant green slab across the top, swapping for 1.2 s, then held.
   Same random draws, timeline and sounds as the original (catapult.js). */

const AF = 1 / 24,
  RS = 1.25; // row spacing in lane widths, for the depth scale

// the rail network: lanes 0..NC-1, rows 0 (bays) .. NR-1 (surface exits); as the original builds it
function build(NC, NR) {
  const id = (c, r) => r * NC + c,
    lanes = () => new Set([...Array(NC).keys()]);
  for (let k = 0; k < 80; k++) {
    const bays = lanes(),
      exits = lanes();
    for (let i = ri(0, 2); i > 0; i--) bays.delete(ri(0, NC - 1));
    for (let i = ri(0, 1); i > 0; i--) exits.delete(ri(0, NC - 1));
    if (bays.size < 4 || exits.size < 5) continue;
    let es = [];
    for (let r = 0; r < NR - 1; r++) {
      const right = new Set(),
        pv = r === 0 || r === NR - 2 ? 0.95 : 0.8;
      for (let c = 0; c < NC; c++) {
        if (chance(pv)) es.push([c, r, c]);
        if (c < NC - 1 && chance(0.3)) {
          es.push([c, r, c + 1]);
          right.add(c);
        }
      }
      for (let c = 1; c < NC; c++) if (!right.has(c - 1) && chance(0.26)) es.push([c, r, c - 1]);
    }
    es = es.map(([c, r, c2]) => ({ c, r, c2, a: id(c, r), b: id(c2, r + 1) }));
    const fw = new Set([...bays].map(c => id(c, 0))),
      bw = new Set([...exits].map(c => id(c, NR - 1)));
    for (let r = 0; r < NR - 1; r++) for (const e of es) if (e.r === r && fw.has(e.a)) fw.add(e.b);
    for (let r = NR - 2; r >= 0; r--) for (const e of es) if (e.r === r && bw.has(e.b)) bw.add(e.a);
    const kept = es.filter(e => fw.has(e.a) && bw.has(e.b));
    if (![...bays].every(c => bw.has(id(c, 0))) || ![...exits].every(c => fw.has(id(c, NR - 1)))) continue;
    if (kept.length < NC * (NR - 1) * 0.85 || kept.filter(e => e.c !== e.c2).length < NC) continue;
    return { bays: [...bays].sort((a, b) => a - b), exits: [...exits].sort((a, b) => a - b), es: kept };
  }
  const es = [];
  for (let r = 0; r < NR - 1; r++) {
    for (let c = 0; c < NC; c++) es.push({ c, r, c2: c, a: id(c, r), b: id(c, r + 1) });
    const c = (r * 3) % (NC - 1);
    es.push({ c, r, c2: c + 1, a: id(c, r), b: id(c + 1, r + 1) });
  }
  return { bays: [...Array(NC).keys()], exits: [...Array(NC).keys()], es };
}

EVN('catapult', { tv: 1.4, eoe: 1, rb: 1.2 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    NC = ri(6, 8),
    NR = 7,
    unit = pick(['00', '01', '02', '01']),
    { bays, exits, es } = build(NC, NR),
    outs = new Map(),
    ins = new Map();
  es.forEach((e, i) => {
    e.i = i;
    (outs.get(e.a) || outs.set(e.a, []).get(e.a)).push(e);
    (ins.get(e.b) || ins.set(e.b, []).get(e.b)).push(e);
  });
  const nodes = [...new Set(es.flatMap(e => [e.a, e.b]))],
    pts = nodes.filter(n => (outs.get(n) || []).length > 1).sort((a, b) => a - b),
    pno = new Map(pts.map((n, i) => [n, i + 1])),
    normal = n => outs.get(n).find(e => e.c2 === e.c) || outs.get(n)[0],
    bayNo = new Map(bays.map((c, i) => [c, i + 1])),
    exitNo = new Map();
  {
    const pool = shuffle([...Array(38).keys()].map(i => i + 2))
      .slice(0, exits.length)
      .sort((a, b) => a - b);
    exits.forEach((c, i) => exitNo.set(c, pool[i]));
  }
  const walk = (n, acc, out) => {
    const o = outs.get(n);
    if (!o) return void out.push(acc);
    if (out.length > 3000) return;
    for (const e of o) walk(e.b, [...acc, e], out);
  };
  const all = [];
  for (const c of bays) walk(c, [], all);
  const full = all.filter(p => p.length === NR - 1),
    good = full.filter(p => p.filter(e => e.c2 !== e.c).length >= 2),
    route0 = pick(good.length ? good : full);
  let fault = null,
    route = route0;
  if (pin === 'fault' || (pin !== 'clean' && chance(0.33))) {
    const cand = route0.map((e, j) => j).filter(j => j >= 1 && j <= NR - 3 && outs.get(route0[j].a).length > 1);
    if (cand.length) {
      const j = pick(cand),
        alt = pick(outs.get(route0[j].a).filter(e => e !== route0[j])),
        rest = [alt];
      while (outs.get(rest[rest.length - 1].b)) rest.push(pick(outs.get(rest[rest.length - 1].b)));
      route = route0.slice(0, j).concat(rest);
      fault = { j, e: route0[j], n: route0[j].a };
    }
  }
  const bay0 = route[0].c,
    exit0 = route0[NR - 2].c2,
    exit1 = route[NR - 2].c2,
    onRoute = new Set(route),
    steps = [];
  let t = 0.75;
  const tRS = t;
  route.forEach((e, j) => {
    const st = { e, tThrow: null, from: null, rev: false };
    if (pno.has(e.a)) {
      st.from = normal(e.a);
      if (fault && j === fault.j) {
        fault.t0 = t;
        fault.t1 = t + 26 * AF;
        st.from = fault.e;
        t = fault.t1;
      }
      st.tThrow = t;
      st.rev = e !== st.from;
      t += (st.rev ? 5 : 2) * AF;
    }
    st.tc = [t, t + ri(3, 4) * AF];
    t = st.tc[1] + ri(3, 4) * AF;
    steps.push(st);
  });
  const tSet = t + 2 * AF,
    tLaunch = tSet + 18 * AF,
    TL = Math.round(rr(2.6, 3.2) * 24) / 24,
    tArr = tLaunch + TL,
    tLift = tArr + 14 * AF,
    dur = tLift + 2.6,
    Gpk = Math.round(rr(6.4, 9.4) * 10) / 10,
    acc = Gpk * 9.80665,
    rail = 0.5 * acc * TL * TL,
    Ln = route.reduce((s, e) => s + Math.hypot(e.c2 - e.c, RS), 0),
    mpu = rail / Ln,
    depth = r => Math.round((NR - 1 - r) * RS * mpu),
    coord = [ri(400, 3900) * (chance(0.5) ? 1 : -1), ri(300, 3600) * (chance(0.5) ? 1 : -1), ri(40, 380)],
    sgn = (v, n) => (v < 0 ? '−' : '+') + pad(Math.abs(v), n);
  const gates = [];
  {
    const top = es.filter(e => e.r === NR - 2),
      rest = shuffle(es.filter(e => e.r < NR - 2));
    for (const e of top) gates.push({ e, h: 1 });
    for (const e of rest) if (gates.length < 24) gates.push({ e, h: e.r === 0 ? 1 : ri(0, 1) });
    for (const e of rest) if (gates.length < 24 && !gates.some(g => g.e === e && g.h === 0)) gates.push({ e, h: 0 });
    gates.length = Math.min(gates.length, 24);
    gates.sort((p, q) => p.e.r * 2 + p.h - (q.e.r * 2 + q.h) || p.e.c + p.e.c2 - (q.e.c + q.e.c2));
    gates.forEach((g, i) => {
      g.no = i + 1;
      g.ev = [];
    });
  }
  const gatesOn = (e, h) => gates.filter(g => g.e === e && (h == null || g.h === h));
  steps.forEach(st => {
    st.tc.forEach((tc, h) => gatesOn(st.e, h).forEach(g => g.ev.push([tc, 'O'])));
    const foul = [...(outs.get(st.e.a) || []), ...(ins.get(st.e.b) || [])].filter(f => !onRoute.has(f));
    for (const f of foul) gatesOn(f).forEach(g => g.ev.push([st.tc[0], 'L']));
  });
  shuffle(gates.filter(g => !onRoute.has(g.e) && !route0.includes(g.e)))
    .slice(0, ri(1, 3))
    .forEach(g => g.ev.push([-1, 'L']));
  gates.forEach(g => g.ev.sort((p, q) => p[0] - q[0]));
  const nCirc = route.length * 2,
    nPts = steps.filter(st => st.tThrow != null).length;

  /* ---------- the run ---------- */
  // the car: constant acceleration from rest, stepping on twos; the fraction of the route covered, by rail length
  const carF = tt => {
      if (tt < tLaunch) return 0;
      const u = clamp((quant(tt, 12) - tLaunch) / TL, 0, 1);
      return u * u;
    },
    lens = route.map(e => Math.hypot(e.c2 - e.c, RS)),
    // [section, position along it 0–1]
    carAt = tt => {
      let d = carF(tt) * Ln;
      for (let j = 0; j < NR - 1; j++) {
        if (d <= lens[j] || j === NR - 2) return [j, clamp(d / lens[j], 0, 1)];
        d -= lens[j];
      }
    },
    speed = tt => (tt < tLaunch || tt >= tArr ? 0 : acc * (quant(tt, 24) - tLaunch) * 3.6),
    gNow = tt => {
      if (tt < tLaunch || tt >= tArr) return 0;
      const f = Math.floor(tt * 24);
      return clamp(Gpk * Math.min(1, (tt - tLaunch) / (3 * AF)) + (hash(f * 0.71) - 0.5) * 0.3, 0, 9.9);
    };
  function status(lt) {
    if (lt >= tLift) return ['LIFT-OFF', '発進', 'g'];
    if (lt >= tArr) return ['SURFACE', '地上到着', 'g'];
    if (lt >= tLaunch) return ['LAUNCH', '射出', 'a'];
    if (lt >= tSet) return ['ROUTE SET', '経路確定', 'g'];
    if (fault && lt >= fault.t0 && lt < fault.t1)
      return lt < fault.t0 + 0.6 ? ['POINT FAULT', '転轍不良', 'r'] : ['REROUTE', '迂回経路', 'a'];
    if (lt >= tRS) return ['ROUTE SETTING', '経路設定中', 'b'];
    return ['STANDBY', '待機', 'a'];
  }

  /* ---------- layout: the network edge to edge, the exits along the top, the bays along the foot, the levels'
     scale down the left; the giant readouts in a column at the right on a wide screen, under the network on a
     narrow or tall one ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    const m = port ? 40 : 34,
      col = !port && w >= 1250,
      LS = port ? 128 : 140; // the level scale's width
    let x0, x1, ey, eh, yT, yB, R; // R: the readouts' box [x, y, w, h]
    if (col) {
      const RW = clamp(w * 0.25, 340, 450);
      x0 = m + LS + 14;
      x1 = w - m - RW - 36;
      ey = 116;
      eh = 60;
      yT = ey + eh + 46;
      yB = 764;
      R = [w - m - RW, 138, RW, 730];
    } else if (!port) {
      x0 = m + LS + 14;
      x1 = w - m;
      ey = 112;
      eh = 54;
      yT = ey + eh + 40;
      yB = 584;
      R = [m, yB + 32 + eh + 26, w - 2 * m, 0];
      R[3] = h - 16 - R[1];
    } else {
      x0 = m + LS + 8;
      x1 = w - m + 10;
      ey = 196;
      eh = 66;
      yT = ey + eh + 52;
      const rh = clamp(h * 0.2, 290, 390);
      yB = h - rh - 128;
      R = [m, yB + 40 + eh + 28, w - 2 * m, 0];
      R[3] = h - 30 - R[1];
    }
    const ln = (x1 - x0) / NC,
      rs = (yB - yT) / (NR - 1);
    return (G = {
      port,
      col,
      w,
      h,
      m,
      LS,
      x0,
      x1,
      ey,
      eh,
      yT,
      yB,
      by: yB + (port ? 40 : col ? 38 : 32), // the bay boxes' top
      R,
      ln,
      rs,
      bw: Math.min(ln * 0.8, port ? 116 : 126),
      lw: port ? 3 : 2.5, // a rail
      hw: port ? 5.5 : 4.5, // a lit rail
      ps: port ? 17 : 15, // the points' numbers
      dr: port ? 11 : 9, // the points' diamonds
    });
  }
  const lx = (g, c) => g.x0 + (c + 0.5) * g.ln,
    P = (g, n) => [lx(g, n % NC), g.yB - Math.floor(n / NC) * g.rs];
  // a circuit's ends: half hh of edge e, node to joint, pulled back from the joint
  function circ(g, e, hh) {
    const [ax, ay] = P(g, e.a),
      [bx, by] = P(g, e.b),
      mx = (ax + bx) / 2,
      my = (ay + by) / 2,
      l = Math.hypot(bx - ax, by - ay) || 1,
      jx = ((bx - ax) / l) * 4,
      jy = ((by - ay) / l) * 4;
    return hh ? [mx + jx, my + jy, bx, by] : [ax, ay, mx - jx, my - jy];
  }
  // circuits [edge, half] in one colour and width
  function rails(g, list, c, lw) {
    if (!list.length) return;
    pen(c, lw);
    X.lineCap = 'butt';
    X.beginPath();
    for (const [e, hh] of list) {
      const [x1, y1, x2, y2] = circ(g, e, hh);
      X.moveTo(x1, y1);
      X.lineTo(x2, y2);
    }
    X.stroke();
  }
  // the joints between circuits: a tick across the middle of each rail given
  function joints(g, list, c) {
    pen(c, 2);
    X.beginPath();
    for (const e of list) {
      const [ax, ay] = P(g, e.a),
        [bx, by] = P(g, e.b),
        l = Math.hypot(bx - ax, by - ay),
        nx = (-(by - ay) / l) * 7,
        ny = ((bx - ax) / l) * 7,
        mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      X.moveTo(mx - nx, my - ny);
      X.lineTo(mx + nx, my + ny);
    }
    X.stroke();
  }
  // a point's diamond: outlined (dim) or filled in colour k
  function diamond(g, n, k, fill) {
    const [x, y] = P(g, n),
      r = g.dr;
    X.beginPath();
    X.moveTo(x, y - r);
    X.lineTo(x + r, y);
    X.lineTo(x, y + r);
    X.lineTo(x - r, y);
    X.closePath();
    X.fillStyle = fill ? A(k) : '#000';
    X.fill();
    if (!fill) {
      pen(A(k), 2);
      X.stroke();
    }
  }
  // a boxed plate as 17830's: outline (mode 0 dim, 1 bright) or solid with black type (2); a small word over the
  // number
  function plate(x, y, w, h, s, small, k, mode) {
    const c = mode === 0 ? A(k, 0.6) : A(k);
    FR(x - w / 2, y, w, h, mode === 2 ? c : '#000');
    if (mode !== 2) SR(x - w / 2 + 1.5, y + 1.5, w - 3, h - 3, c, mode ? 3 : 2.5);
    const ink = mode === 2 ? '#000' : c;
    TI(small, x, y + h * 0.25, FB(Math.max(13, h * 0.22), 800), ink, 'center', 'middle');
    TI(s, x, y + h * 0.64, FB(h * 0.48, 900), ink, 'center', 'middle', 0.9);
  }
  const bayPlate = (g, c, k, mode, small = 'BAY') =>
      plate(lx(g, c), g.by, g.bw, g.eh, pad(bayNo.get(c)), small, k, mode),
    exitPlate = (g, c, k, mode, small = 'EXIT') =>
      plate(lx(g, c), g.ey, g.bw, g.eh, pad(exitNo.get(c)), small, k, mode),
    // the flank rails of section j: those that could foul it
    flank = j => [...(outs.get(steps[j].e.a) || []), ...(ins.get(steps[j].e.b) || [])].filter(f => !onRoute.has(f));

  /* ---------- the network as it stands: every rail thin and dim, every box outlined; one picture ---------- */
  const board = {};
  function network(g) {
    const { w, h, m, LS, x0, x1, yT, yB, rs, port } = g;
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}`, () => {
      // the levels: a dashed line across at each row, the scale down the left with each one named and its depth
      pen(A('a', 0.3), 1.5, [6, 8]);
      X.beginPath();
      for (let r = 0; r < NR; r++) {
        X.moveTo(m + LS - 6, yB - r * rs);
        X.lineTo(x1 + 10, yB - r * rs);
      }
      X.stroke();
      X.setLineDash([]);
      const sx = m + LS - 8,
        fs = port ? 17 : 15;
      pen(A('a'), 2);
      X.beginPath();
      X.moveTo(sx, yT - rs * 0.5);
      X.lineTo(sx, yB + rs * 0.5);
      for (let q = -2; q <= (NR - 1) * 4 + 2; q++) {
        const y = yB - (q * rs) / 4;
        X.moveTo(sx, y);
        X.lineTo(sx - (q % 4 ? 7 : 16), y);
      }
      X.stroke();
      for (let r = 0; r < NR; r++) {
        const y = yB - r * rs,
          nm = r === 0 ? 'CAGES' : r === NR - 1 ? 'SURFACE' : 'LV-' + (NR - 1 - r);
        lbox(nm, m, y - fs * 1.45 - 4, fs, 'a', r === 0 || r === NR - 1, 'left', '#000');
        T(r === NR - 1 ? '±0000' : '−' + pad(depth(r), 4), m + 2, y + fs * 0.95, FB(fs, 900), A('a'), 'left', 'middle');
      }
      // every rail: two circuits, thin and dim, the joint ticked between them
      const dim = A('a', 0.5);
      rails(
        g,
        es.flatMap(e => [
          [e, 0],
          [e, 1],
        ]),
        dim,
        g.lw
      );
      pen(dim, g.lw);
      X.beginPath();
      for (const c of bays) {
        X.moveTo(lx(g, c), yB);
        X.lineTo(lx(g, c), g.by);
      }
      for (const c of exits) {
        X.moveTo(lx(g, c), yT);
        X.lineTo(lx(g, c), g.ey + g.eh);
      }
      X.stroke();
      joints(g, es, A('a', 0.8));
      // the junctions: a small square, a point a diamond with its boxed number
      for (const n of nodes) {
        if (pno.has(n)) continue;
        const [x, y] = P(g, n);
        FR(x - 3, y - 3, 6, 6, A('a', 0.7));
      }
      for (const n of pts) {
        diamond(g, n, 'a', false);
        const [x, y] = P(g, n);
        lbox('P' + pad(pno.get(n)), x + g.dr + 8, y - (g.ps * 1.45) / 2, g.ps, A('a', 0.85), false, 'left', '#000');
      }
      // the bays and the exits
      for (const c of bays) bayPlate(g, c, 'a', 0);
      for (const c of exits) exitPlate(g, c, 'a', 0);
    });
  }

  // a corner box as 17830's boxed names: the Japanese small, the English large
  function corner(lab, word, x, y, fs, k, fill, al) {
    const f1 = FM(fs * 0.62, 900),
      f2 = FB(fs * 1.12, 900),
      w1 = MW(lab, f1),
      w2 = MW(word, f2) * 0.84,
      p = fs * 0.45,
      bw = w1 + w2 + p * 3,
      bh = fs * 1.6,
      bx = al === 'right' ? x - bw : x,
      c = fill ? '#000' : A(k);
    FR(bx, y, bw, bh, fill ? A(k) : '#000');
    if (!fill) SR(bx + 1.5, y + 1.5, bw - 3, bh - 3, A(k), Math.max(2, fs * 0.1));
    TI(lab, bx + p, y + bh * 0.62, f1, c, 'left', 'middle');
    TI(word, bx + p * 2 + w1, y + bh * 0.56, f2, c, 'left', 'middle', 0.84);
  }

  // a giant readout: its caption (Japanese, English, the unit at the right) over the figures, a rule under them
  function readout(x, y, wd, dh, jp, en, unit, s, c, note, nk) {
    const lf = clamp(dh * 0.18, 18, 24);
    TI(jp + '  ' + en, x, y + lf * 0.6, FB(lf, 900), A('a'), 'left', 'middle', 0.9);
    if (note) TI(note, x + wd, y + lf * 0.6, FB(lf * 0.8, 900), A(nk || 'a'), 'right', 'middle', 0.9);
    const f = FB(dh / 0.72, 900),
      by = y + lf * 1.3 + 10 + dh,
      sw = MW(s, f) * 0.62;
    T(s, x - dh * 0.03, by, f, c, 'left', 'alphabetic', 0.62);
    TI(unit, x + sw + 8, by, FB(dh * 0.34, 900), c, 'left', 'alphabetic', 0.86);
    FR(x, by + 12, wd, 2, A('a', 0.6));
    return by + 14;
  }
  // a counter plate: its name small at the top left, the count large at the right; solid in k once complete
  function counter(x, y, wd, ht, lab, val, k, solid) {
    FR(x, y, wd, ht, solid ? A(k) : '#000');
    if (!solid) SR(x + 1.5, y + 1.5, wd - 3, ht - 3, A(k), 3);
    const ink = solid ? '#000' : A(k);
    TI(lab, x + 12, y + 20, FB(17, 900), ink, 'left', 'middle', 0.9);
    T(val, x + wd - 12, y + ht * 0.62, FB(ht * 0.52, 900), ink, 'right', 'middle', 0.9);
  }
  // the cap height at which a run of figures (and its unit) fits wd
  const fitDH = (s, unit, wd, max) =>
    Math.min(max, (wd / (MW(s, FB(100, 900)) * 0.62 + 8 + MW(unit, FB(34, 900)) * 0.86)) * 72);

  // 発進 / LIFT-OFF: a giant slab across the top, swapping solid and outlined for 1.2 s, then held
  function liftPlate(g, w, lt) {
    if (lt < tLift) return;
    const on = lt - tLift > 1.2 || flip(lt - tLift, 5),
      x0 = g.m * 0.5,
      cw = w - g.m,
      y0 = g.port ? 24 : 14,
      ch = g.ey + g.eh + (g.port ? 30 : 22) - y0,
      c = on ? '#000' : A('g');
    FR(x0 - 8, y0 - 8, cw + 16, ch + 16, '#000');
    if (on) FR(x0, y0, cw, ch, A('g'));
    SR(x0 + 3, y0 + 3, cw - 6, ch - 6, A('g'), 6);
    const j = '発進',
      s = 'LIFT-OFF',
      jh = ch * 0.56,
      jw = MW(j, FM(jh, 900)),
      eh = ch * 0.4,
      ew = MW(s, FB(eh / 0.72, 900)) * 0.62,
      sc = Math.min(1, (cw - 80) / (jw + 36 + ew)),
      tx = x0 + cw / 2 - ((jw + 36 + ew) * sc) / 2,
      cy = y0 + ch * 0.42;
    TI(j, tx, cy, FM(jh * sc, 900), c, 'left', 'middle');
    big(s, tx + (jw + 36) * sc, cy + (eh * sc) / 2, eh * sc, c, 'left');
    const l2 = `EXIT ${pad(exitNo.get(exit1))}   X${sgn(coord[0], 4)}  Y${sgn(coord[1], 4)}  ELEV +${pad(coord[2], 4)} m`;
    TI(
      l2,
      x0 + cw / 2,
      y0 + ch * 0.85,
      FB(Math.min(ch * 0.1, ((cw - 60) / MW(l2, FB(100, 800))) * 100), 800),
      c,
      'center',
      'middle'
    );
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      steps.forEach((st, j) => {
        if (st.tThrow != null && st.rev) once('p' + j, lt >= st.tThrow, () => chatS('relay'));
        st.tc.forEach((tc, hh) => once('c' + j + hh, lt >= tc, () => chatS('tick')));
      });
      if (fault) {
        once('f', lt >= fault.t0, () => sfx('ng'));
        once('rr', lt >= fault.t1, () => sfx('field'));
      }
      once('set', lt >= tSet, () => sfx('stamp'));
      once('go', lt >= tLaunch, () => sfx('launch'));
      once('arr', lt >= tArr, () => sfx('lock'));
      once('lift', lt >= tLift, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        car = lt >= tLaunch ? carAt(lt) : null,
        cc = car ? car[0] * 2 + (car[1] >= 0.5 ? 1 : 0) : -1, // the circuit the car is on
        gone = j => car && car[0] > j, // the car has left section j: its rails and locks released
        setF = lt >= tSet && lt < tSet + 0.5 && !flip(lt - tSet, 12),
        [se, sj, sk] = status(lt);

      /* --- the network, printing in from the top in six steps on twos --- */
      putBoard(network(g), Math.min(1, (Math.floor(lt * 12) + 1) / 6));

      /* --- flank protection: the rails that could foul a set section, locked red until the car has passed --- */
      const red = [];
      steps.forEach((st, j) => {
        if (lt >= st.tc[0] && !gone(j)) for (const f of flank(j)) red.push([f, 0], [f, 1]);
      });
      if (fault && lt >= fault.t1 && !gone(fault.j)) red.push([fault.e, 0], [fault.e, 1]);
      rails(g, red, A('r'), g.lw + 1);
      // the stuck point's rail: its first circuit flashing red while the point sticks
      if (fault && lt >= fault.t0 && lt < fault.t1 && flip(lt, 12)) rails(g, [[fault.e, 0]], A('r'), g.hw);

      /* --- the route: each circuit lights green as it is set (a white cel first), red under the car, then gone --- */
      const lit = { g: [], w: [], r: [] };
      steps.forEach((st, j) =>
        st.tc.forEach((tc, hh) => {
          if (lt < tc) return;
          const ci = j * 2 + hh;
          if (car && ci < cc) return;
          lit[car && ci === cc ? 'r' : lt - tc < AF || setF ? 'w' : 'g'].push([st.e, hh]);
        })
      );
      for (const k of ['g', 'w', 'r']) rails(g, lit[k], A(k), g.hw);
      // the bay's and the exit's links
      const ex = lt >= (fault ? fault.t1 : 0) ? exit1 : exit0,
        last = steps[NR - 2];
      X.lineCap = 'butt';
      if (lt >= tRS && lt < tLaunch) {
        pen(A('g'), g.hw);
        X.beginPath();
        X.moveTo(lx(g, bay0), g.yB);
        X.lineTo(lx(g, bay0), g.by);
        X.stroke();
      }
      if (lt >= last.tc[1] && lt < tLift && (!car || car[0] === NR - 2)) {
        pen(A(car ? 'r' : 'g'), g.hw);
        X.beginPath();
        X.moveTo(lx(g, ex), g.yT);
        X.lineTo(lx(g, ex), g.ey + g.eh);
        X.stroke();
      }
      // the joints over the live rails, ticked again
      {
        const eds = new Set([...red, ...lit.g, ...lit.w, ...lit.r].map(([e]) => e));
        if (eds.size) joints(g, eds, A('a', 0.8));
      }

      /* --- the points: a blade from each diamond along the way it lies; on the route a white cel as it throws, the
         blade swinging over in two drawings, then green --- */
      const dir = (n, e) => {
        const [px, py] = P(g, n),
          [bx, by] = P(g, e.b),
          l = Math.hypot(bx - px, by - py);
        return [(bx - px) / l, (by - py) / l];
      };
      const bl = Math.min(port ? 34 : 28, g.rs * 0.34);
      X.lineCap = 'round';
      for (const n of pts) {
        const st = steps.find(s => s.e.a === n),
          j = st ? steps.indexOf(st) : -1;
        let to = normal(n),
          mid = null,
          k = null,
          fill = false;
        if (st && !gone(j)) {
          if (fault && fault.n === n && lt >= fault.t0 && lt < fault.t1) {
            // stuck half-way between where it lay and where it was sent
            mid = [normal(n), fault.e];
            k = flip(lt, 12) ? 'r' : 'w';
            fill = true;
          } else if (st.tThrow != null && lt >= st.tThrow) {
            const r = lt - st.tThrow;
            if (st.rev && r < 4 * AF) mid = r < 2 * AF ? [st.from, st.e] : null;
            to = st.rev && r < 2 * AF ? st.from : st.e;
            k = r < AF ? 'w' : 'g';
            fill = r < AF || !st.rev || r >= 5 * AF || flip(r, 12);
          }
        }
        if (fault && fault.n === n && lt >= fault.t1) {
          to = steps[fault.j].e;
          k = 'r';
          fill = true;
        }
        let [ux, uy] = dir(n, to);
        if (mid) {
          const [a1, b1] = dir(n, mid[0]),
            [a2, b2] = dir(n, mid[1]),
            l = Math.hypot(a1 + a2, b1 + b2) || 1;
          [ux, uy] = [(a1 + a2) / l, (b1 + b2) / l];
        }
        const [px, py] = P(g, n);
        pen(k ? A(k) : A('a', 0.85), k ? g.hw : 3);
        X.beginPath();
        X.moveTo(px, py);
        X.lineTo(px + ux * bl, py + uy * bl);
        X.stroke();
        diamond(g, n, k || 'a', fill);
      }
      X.lineCap = 'butt';
      // the stuck point: tagged FAULT over its diamond
      if (fault && lt >= fault.t1) {
        const [px, py] = P(g, fault.n),
          fs = g.ps + 1;
        lbox('FAULT', px, py - g.dr - fs * 1.45 - 6, fs, 'r', true, 'center', '#000');
      }

      /* --- the bay in use and the exit it is bound for --- */
      if (lt < tLaunch) bayPlate(g, bay0, 'w', lt >= tRS || flip(lt, 6) ? 2 : 1);
      else bayPlate(g, bay0, 'a', 1, 'EMPTY');
      if (lt >= tRS)
        exitPlate(
          g,
          ex,
          lt >= tSet ? 'g' : 'w',
          lt >= tSet || flip(lt, 3) ? 2 : 1,
          lt >= tArr ? 'OPEN' : lt >= tSet ? 'SET' : 'EXIT'
        );

      /* --- the car: a white block on the route with its tag, stepping on twos --- */
      if (lt >= tRS) {
        let cx = lx(g, bay0),
          cy = g.yB;
        if (car) {
          const e = route[car[0]],
            [ax, ay] = P(g, e.a),
            [bx, by] = P(g, e.b);
          cx = ax + (bx - ax) * car[1];
          cy = ay + (by - ay) * car[1];
        }
        const cw = port ? 20 : 16,
          ch = cw * 1.7,
          fs = port ? 17 : 15,
          k = lt >= tLift ? 'g' : 'w',
          tw = MW('EVA-' + unit, FB(fs, 900)) + fs * 0.9,
          right = cx + cw / 2 + 8 + tw < w - 10;
        FR(cx - cw / 2 - 3, cy - ch / 2 - 3, cw + 6, ch + 6, '#000');
        FR(cx - cw / 2, cy - ch / 2, cw, ch, A(k));
        lbox(
          'EVA-' + unit,
          right ? cx + cw / 2 + 8 : cx - cw / 2 - 8,
          cy - fs * 0.72,
          fs,
          k,
          true,
          right ? 'left' : 'right'
        );
      }

      /* --- the title, the status box --- */
      const m = g.m,
        sOn = sk === 'r' ? flip(lt, 5) : ['ROUTE SET', 'LAUNCH', 'SURFACE', 'LIFT-OFF'].includes(se);
      cap('LAUNCH ROUTE', `射出経路   EVA-${unit} : CATAPULT RAIL NETWORK`, m, port ? 40 : 24, port ? 28 : 26);
      corner(sj, se, w - m, port ? 40 : 24, port ? 30 : 28, sk, sOn, 'right');

      /* --- the giant readouts: speed and G, the route's figures under them --- */
      {
        const v = speed(lt),
          gv = gNow(lt),
          run = lt >= tLaunch && lt < tArr,
          s1 = pad(Math.round(v), 4),
          s2 = gv.toFixed(1),
          c1 = run ? A('w') : A('a', 0.4),
          c2 = run ? (gv >= 8 ? A('r') : A('w')) : A('a', 0.4),
          fx = fault && lt >= fault.t0 && lt < fault.t1,
          nLit = steps.reduce((s, st) => s + st.tc.filter(tc => lt >= tc).length, 0),
          nSet = steps.filter(st => st.tThrow != null && lt >= st.tThrow).length,
          rt = fx
            ? lt < fault.t0 + 0.6
              ? `P${pad(pno.get(fault.n))} NOT IN POSITION`
              : `VIA P${pad(pno.get(fault.n))} → EXIT ${pad(exitNo.get(exit1))}`
            : `ROUTE  BAY ${pad(bayNo.get(bay0))} → EXIT ${pad(exitNo.get(ex))}`,
          rk = fx ? (lt < fault.t0 + 0.6 ? 'r' : 'w') : 'a',
          cnt = `POINTS ${pad(nSet)}/${pad(nPts)}   CIRCUITS ${pad(nLit)}/${pad(nCirc)}   RAIL ${Math.round(rail)} m`,
          vmax = `MAX ${Math.round(acc * TL * 3.6)} km/h`,
          [rx, ry, rw, rh] = g.R,
          lf = port ? 20 : 18;
        if (g.col) {
          const dh = fitDH('0000', 'km/h', rw, 150);
          let y = readout(rx, ry, rw, dh, '速度', 'SPEED', 'km/h', s1, c1, vmax);
          y = readout(rx, y + 30, rw, dh, '加速度', 'ACCEL', 'G', s2, c2, 'LIMIT 8.0 G', 'r');
          // the route's progress: points thrown and circuits lit, each a plate
          const pw = (rw - 16) / 2,
            ph = 84,
            py = y + 26,
            fk = fault && lt >= fault.t0 && lt < fault.t1 ? 'r' : null;
          counter(
            rx,
            py,
            pw,
            ph,
            'POINTS 転轍機',
            `${pad(nSet)}/${pad(nPts)}`,
            fk || (nSet === nPts ? 'g' : 'a'),
            !fk && nSet === nPts
          );
          counter(
            rx + pw + 16,
            py,
            pw,
            ph,
            'CIRCUITS 軌道回路',
            `${pad(nLit)}/${pad(nCirc)}`,
            nLit === nCirc ? 'g' : 'a',
            nLit === nCirc
          );
          lbox(`RAIL ${Math.round(rail)} m   T ${TL.toFixed(2)} s`, rx, py + ph + 22, lf, 'a', false, 'left', '#000');
          lbox(rt, rx, py + ph + 22 + lf * 2.1, lf, rk, fx, 'left', '#000');
        } else {
          const gap = port ? 40 : 34,
            w1 = (rw - gap) * 0.6,
            w2 = rw - gap - w1,
            dh = Math.min(fitDH('0000', 'km/h', w1, port ? 150 : 120), rh - lf * 4.2 - 36),
            y = readout(rx, ry, w1, dh, '速度', 'SPEED', 'km/h', s1, c1, vmax);
          readout(rx + w1 + gap, ry, w2, dh, '加速度', 'G', 'G', s2, c2, 'LIMIT 8.0', 'r');
          lbox(rt, rx, y + 14, lf, rk, fx, 'left', '#000');
          if (port) lbox(cnt, rx, y + 14 + lf * 2, lf * 0.9, 'a', false, 'left', '#000');
          else lbox(cnt, rx + rw, y + 14, lf, 'a', false, 'right', '#000');
        }
      }
      liftPlate(g, w, lt);
      X.restore();
    },
  });
});
