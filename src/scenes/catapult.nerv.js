import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, L, SR, flickered, lbox } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  RS = 1.25; // row spacing in lane widths, for the depth scale

/* Launch route, NERV version: the reserve-energy shot's stepped line (23228: SEG.1 … SEG.6 climbing over a BORDER
   LINE, stacked boxed labels with lamps, a two-line caption box). The route from the cage to the surface is a
   staircase of six sections, one a level, each a bar of two track circuits with its section number over it and the
   point at its foot in a small box; a depth ruler stands at the left, the cage level is the cyan border line with the
   bay's box on it, the exit's box waits at the top.
   - the route sets section by section: the point throws (white cel, then green N / R), its two circuits light one
     after the other; three stacked boxes count the points, circuits and launch gates, their lamps lighting when done;
   - in about a third of showings (?v=fault|clean) a point sticks half-thrown: its section swaps red and black and a
     red POINT FAULT box names it; then REROUTE: the sections above it are set again to another exit;
   - ROUTE SET and LAUNCH cut in as giant words; the car climbs the staircase at constant acceleration on twos, its
     circuit red and the route releasing behind it, speed and G in big figures; SURFACE, then 発進 / LIFT-OFF held.
   Same network, route, schedule, numbers and sounds as the original (catapult.js). */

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

// a box of two lines split by a rule (23228's RESERVE ENERGY REMAINING / EVA-01 : ENTRY PLUG); x as al says
function box2(l1, l2, x, y, fs, k, al = 'left') {
  const f1 = FB(fs, 900),
    f2 = FB(fs * 0.86, 800),
    w = Math.max(MW(l1, f1) * 0.86, MW(l2, f2) * 0.9) + fs * 1.2,
    h = fs * 2.75,
    bx = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x,
    c = A(k);
  FR(bx, y, w, h, '#000');
  SR(bx + 1.5, y + 1.5, w - 3, h - 3, c, Math.max(2, fs * 0.1));
  T(l1, bx + fs * 0.6, y + fs * 1.0, f1, c, 'left', 'middle', 0.86);
  FR(bx + fs * 0.5, y + fs * 1.62, w - fs, Math.max(1.5, fs * 0.07), c);
  T(l2, bx + fs * 0.6, y + fs * 2.13, f2, c, 'left', 'middle', 0.9);
  return w;
}

// a boxed label of an English word and its Japanese (lbox sets a line with kanji wholly in Mincho)
function tag2(en, jp, x, y, fs, k, fill, al = 'left') {
  const fe = FB(fs, 900),
    fj = FM(fs * 0.9, 900),
    ew = MW(en, fe) * 0.86,
    jw = jp ? MW(jp, fj) : 0,
    p = fs * 0.5,
    gp = jp ? fs * 0.6 : 0,
    w = ew + gp + jw + p * 2,
    h = fs * 1.5,
    bx = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x,
    c = A(k),
    ink = fill ? '#000' : c;
  FR(bx, y, w, h, fill ? c : '#000');
  if (!fill) SR(bx + 1.5, y + 1.5, w - 3, h - 3, c, Math.max(2, fs * 0.1));
  T(en, bx + p, y + h * 0.54, fe, ink, 'left', 'middle', 0.86);
  if (jp) T(jp, bx + p + ew + gp, y + h * 0.54, fj, ink, 'left', 'middle');
  return w;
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
  function gateState(g, tt) {
    let s = 'C';
    for (const [te, v] of g.ev) if (te <= tt) s = v;
    return s;
  }
  // the section's rail as planned at lt: the old plan above a stuck point until the reroute
  const plan = (j, lt) => (fault && j >= fault.j && lt < fault.t1 ? route0[j] : route[j]);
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

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    const M = port ? 44 : 64,
      rx = port ? 110 : 150, // the depth ruler's line
      x0 = rx + (port ? 40 : 60),
      x1 = w - M,
      yB = port ? h - 470 : h - 150, // cage level
      yT = port ? 470 : 175, // surface
      sw = (x1 - x0) / (NR - 1),
      lv = r => yB - ((yB - yT) * r) / (NR - 1);
    return { M, rx, x0, x1, yB, yT, sw, lv, bh: clamp((yB - yT) / 18, 26, 44) };
  }

  // one section: its bar of two circuits at the level it climbs to, the number over it, the point's box at its foot
  function section(g, j, lt, car, port) {
    const st = steps[j],
      e = plan(j, lt),
      xs = g.x0 + j * g.sw,
      bx = xs + g.sw * 0.08,
      bw = g.sw * 0.84,
      hw = (bw - 6) / 2,
      y = g.lv(j + 1) - g.bh / 2,
      lf = clamp(g.sw * 0.1, 15, 22),
      stuck = fault && fault.j === j && lt >= fault.t0 && lt < fault.t1,
      setF = lt >= tSet && lt < tSet + 0.5 && !flip(lt - tSet, 12),
      replanned = fault && j >= fault.j && lt < fault.t1;
    // SEC.n over the bar, the lane under it
    T('SEC.' + (j + 1), bx, y - lf * 0.55, FB(lf * 1.05, 800), A(lt >= st.tc[1] && !replanned ? 'g' : 'a'), 'left');
    T(
      'L' + (e.c + 1) + (e.c2 !== e.c ? ' → L' + (e.c2 + 1) : ''),
      bx + bw,
      y + g.bh + lf * 1.05,
      FC(lf * 0.85, 700),
      A('a', 0.75),
      'right'
    );
    for (let h = 0; h < 2; h++) {
      const cx = bx + h * (hw + 6),
        tc = st.tc[h],
        ci = j * 2 + h;
      let fill = null;
      if (stuck) fill = flip(lt, 12) ? A('r') : null;
      else if (!replanned && lt >= tc) {
        fill = lt - tc < AF || setF ? A('w') : A('g');
        if (car) {
          const cc = car[0] * 2 + (car[1] >= 0.5 ? 1 : 0);
          if (ci < cc) fill = 'rel';
          else if (ci === cc) fill = lt >= tLift ? A('g') : lt >= tArr ? A('w') : A('r');
        }
      }
      if (fill === 'rel') SR(cx + 1, y + 1, hw - 2, g.bh - 2, A('a', 0.4), 1.5);
      else if (fill) FR(cx, y, hw, g.bh, fill);
      else {
        pen(stuck ? A('r') : A('a', replanned ? 0.45 : 0.7), 2, replanned ? [6, 5] : null);
        X.strokeRect(cx + 1, y + 1, hw - 2, g.bh - 2);
        X.setLineDash([]);
      }
    }
    // the point: a small box at the section's foot with its number and the way it lies
    if (!pno.has(e.a)) return;
    const s0 = 'P' + pad(pno.get(e.a)),
      ps = lf * 0.95,
      py = g.lv(j) - g.bh / 2 - ps * 1.45 - 6;
    let tag = s0 + ' ' + (e === normal(e.a) ? 'N' : 'R'),
      k = 'a',
      fill = false;
    if (stuck) [tag, k, fill] = [s0 + ' FAULT', flip(lt, 12) ? 'r' : 'w', true];
    else if (!replanned && st.tThrow != null && lt >= st.tThrow) {
      const r = lt - st.tThrow,
        mid = st.rev && r < 2 * AF;
      [tag, k, fill] = [s0 + ' ' + (mid ? '··' : e === normal(e.a) ? 'N' : 'R'), r < AF ? 'w' : 'g', true];
    }
    if (port && j % 2) return void lbox(tag, xs + g.sw * 0.04, py - ps * 1.6, ps, k, fill, 'left', '#000');
    lbox(tag, xs + g.sw * 0.04, py, ps, k, fill, 'left', '#000');
  }

  // the staircase: the thin stepped line from the bay to the exit, through the sections' left ends
  function stair(g) {
    pen(A('a', 0.6), 2);
    X.beginPath();
    X.moveTo(g.x0 - 30, g.lv(0));
    for (let j = 0; j < NR - 1; j++) {
      const xs = g.x0 + j * g.sw;
      X.lineTo(xs + g.sw * 0.04, g.lv(j));
      X.lineTo(xs + g.sw * 0.04, g.lv(j + 1));
    }
    X.lineTo(g.x1, g.lv(NR - 1));
    X.stroke();
  }

  // the depth ruler: a level a major tick, its depth beside it (the +05— scale at 23228's left)
  function ruler(g, port) {
    const C = A('c'),
      fs = port ? 20 : 24;
    pen(C, 2.5);
    X.beginPath();
    X.moveTo(g.rx, g.yT - 40);
    X.lineTo(g.rx, g.yB);
    for (let r = 0; r < NR; r++) {
      const y = g.lv(r);
      X.moveTo(g.rx - 4, y);
      X.lineTo(g.rx + 30, y);
      if (r < NR - 1) {
        const ym = (y + g.lv(r + 1)) / 2;
        X.moveTo(g.rx + 8, ym);
        X.lineTo(g.rx + 22, ym);
      }
    }
    X.stroke();
    for (let r = 0; r < NR; r++) {
      const y = g.lv(r);
      T(r === NR - 1 ? '±0' : '−' + depth(r), g.rx - 10, y, FB(fs, 900), C, 'right', 'middle', 0.8);
    }
    T('DEPTH m', g.rx - 10, g.yT - 56, FC(fs * 0.7, 700), C, 'right', 'middle');
    // the surface: a dashed cyan line
    pen(A('c', 0.7), 1.5, [10, 8]);
    L(g.rx + 30, g.yT, g.x1, g.yT);
    X.setLineDash([]);
    // the cage level: the border line, solid, its box over the middle
    FR(g.rx, g.yB - 3, g.x1 + g.M - g.rx, 6, C);
    const lab = 'CAGE LEVEL  −' + pad(depth(0), 4) + ' m';
    lbox(lab, (g.x0 + g.x1) / 2 + g.sw * 0.6, g.yB - fs * 0.72, fs, 'c', false, 'center', '#000');
  }

  // the bay at the foot (green bar under the line, like 23228's), the exit at the top
  function ends(g, lt, port) {
    const fs = port ? 22 : 26,
      bayOn = lt < tLaunch && (lt >= tRS || flip(lt, 6)),
      by = g.yB + 22,
      bn = 'BAY ' + pad(bayNo.get(bay0));
    if (lt >= tLaunch) lbox(bn + '  EMPTY', g.x0 - 30, by, fs, 'a', false, 'left', '#000');
    else lbox(bn + '  EVA-' + unit, g.x0 - 30, by, fs, 'b', bayOn, 'left', '#000');
    const ex = lt >= (fault ? fault.t1 : 0) ? exit1 : exit0,
      fresh = fault && lt >= fault.t1 && lt - fault.t1 < AF,
      on = lt >= tLift ? lt - tLift > 1.2 || flip(lt - tLift, 6) : lt >= tSet || (lt >= tRS && flip(lt, 3)),
      s = 'EXIT ' + pad(exitNo.get(ex)) + (lt >= tSet ? '  OPEN' : '');
    lbox(s, g.x1, g.yT - g.bh / 2 - fs * 2.6, fs, fresh ? 'w' : lt >= tSet ? 'g' : 'b', on, 'right', '#000');
  }

  // the stacked boxes with their lamps (23228's LIFE SUPPORT / LINK CONTROL / EXTERNAL COMMUNICATIONS)
  function stack(x, y, fs, lt, car) {
    const nSet = steps.filter(st => st.tThrow != null && lt >= st.tThrow).length,
      nLit = steps.reduce((s, st) => s + st.tc.filter(tc => lt >= tc).length, 0),
      nO = gates.filter(gt => {
        if (gateState(gt, lt) !== 'O') return false;
        const onR = steps.findIndex(st => st.e === gt.e);
        return !(car && onR >= 0 && onR * 2 + gt.h < car[0] * 2 + (car[1] >= 0.5 ? 1 : 0));
      }).length,
      rows = [
        ['ROUTE POINTS', nSet, nPts],
        ['TRACK CIRCUITS', nLit, nCirc],
        ['LAUNCH GATES OPEN', nO, 24],
      ],
      f = FB(fs, 900),
      lw = Math.max(...rows.map(r => MW(r[0] + '  00/00', f))) * 0.86 + fs * 1.2,
      h = fs * 1.6;
    rows.forEach(([s, n, of], i) => {
      const yy = y + i * (h + 8),
        done = n >= of && of > 0,
        busy = n > 0 && !done;
      FR(x, yy, lw, h, '#000');
      SR(x + 1.5, yy + 1.5, lw - 3, h - 3, A('a'), Math.max(2, fs * 0.1));
      T(s, x + fs * 0.55, yy + h * 0.54, f, A('a'), 'left', 'middle', 0.86);
      T(pad(n) + '/' + pad(of), x + lw - fs * 0.55, yy + h * 0.54, f, A(done ? 'g' : 'a'), 'right', 'middle', 0.86);
      // the lamp
      const lx = x + lw + 10,
        lc = done ? A('g') : busy ? (flip(lt, 3) ? A('a') : null) : null;
      if (lc) FR(lx, yy, h * 0.62, h, lc);
      else SR(lx + 1, yy + 1, h * 0.62 - 2, h - 2, A('a', 0.6), 2);
    });
    return 3 * (h + 8);
  }

  // speed and G, big, with their labels
  function meters(x, y, fs, lt, al) {
    const v = speed(lt),
      gv = gNow(lt),
      run = lt >= tLaunch && lt < tArr,
      c = A(run ? 'w' : 'a', run ? 1 : 0.55),
      nf = FB(fs, 900),
      w = MW('0000', nf) * 0.8,
      ux = al === 'right' ? x - fs * 1.9 : x + w + fs * 0.2,
      vx = al === 'right' ? ux - fs * 0.25 : x;
    T(
      'SPEED 速度',
      vx + (al === 'right' ? 0 : 0),
      y - fs * 0.92,
      FC(fs * 0.3, 700),
      A('a'),
      al === 'right' ? 'right' : 'left'
    );
    T(pad(Math.round(v), 4), vx, y, nf, c, al === 'right' ? 'right' : 'left', 'alphabetic', 0.8);
    T('km/h', ux, y, FB(fs * 0.3, 800), A('a'), 'left');
    const y2 = y + fs * 1.35;
    T(
      'ACCEL 加速度   PEAK ' + Gpk.toFixed(1) + ' G',
      vx,
      y2 - fs * 0.92,
      FC(fs * 0.3, 700),
      A('a'),
      al === 'right' ? 'right' : 'left'
    );
    T(
      gv.toFixed(1).padStart(4, '0'),
      vx,
      y2,
      nf,
      run && gv >= 8 ? A('r') : run ? A('b') : c,
      al === 'right' ? 'right' : 'left',
      'alphabetic',
      0.8
    );
    T('G', ux, y2, FB(fs * 0.3, 800), A('a'), 'left');
  }

  // the giant word: ROUTE SET and LAUNCH flash in for half a second, LIFT-OFF / 発進 cuts in and holds
  function word(w, h, port, lt) {
    let s = null,
      j = '',
      k = 'g',
      on = true;
    if (lt >= tLift) {
      [s, j, k] = ['LIFT-OFF', '発進', 'g'];
      on = lt - tLift > 1.2 || flip(lt - tLift, 5);
    } else if (lt >= tLaunch && lt < tLaunch + 0.6)
      [s, k, on] = ['LAUNCH', 'a', !flip(lt - tLaunch, 5) || lt - tLaunch > 0.4];
    else if (lt >= tSet && lt < tSet + 0.6) [s, k, on] = ['ROUTE SET', 'g', flip(lt - tSet, 5) || lt - tSet > 0.4];
    if (!s) return;
    const cw = Math.min(w - 80, port ? 840 : 1100),
      ch = port ? 300 : 250,
      cx = w / 2,
      cy = port ? h * 0.47 : h * 0.47,
      c = on ? '#000' : A(k);
    FR(cx - cw / 2 - 10, cy - ch / 2 - 10, cw + 20, ch + 20, '#000');
    if (on) FR(cx - cw / 2, cy - ch / 2, cw, ch, A(k));
    SR(cx - cw / 2 + 3, cy - ch / 2 + 3, cw - 6, ch - 6, A(k), 6);
    if (j) {
      const jh = ch * 0.62,
        jf = FM(jh, 900),
        jw = MW(j, jf),
        eh = ch * 0.42,
        ew = MW(s, FB(eh / 0.72, 900)) * 0.62,
        sc = Math.min(1, (cw - 120) / (jw + 40 + ew)),
        x0 = cx - ((jw + 40 + ew) * sc) / 2;
      T(j, x0, cy - ch * 0.06, FM(jh * sc, 900), c, 'left', 'middle');
      big(s, x0 + (jw + 40) * sc, cy - ch * 0.06 + (eh * sc) / 2, eh * sc, c, 'left');
      const eNo = exitNo.get(exit1),
        l2 = `EXIT ${pad(eNo)}   X${sgn(coord[0], 4)}  Y${sgn(coord[1], 4)}  ELEV +${pad(coord[2], 4)} m`;
      T(
        l2,
        cx,
        cy + ch * 0.36,
        FB(Math.min(ch * 0.1, ((cw - 60) / MW(l2, FB(100, 800))) * 100), 800),
        c,
        'center',
        'middle'
      );
    } else {
      const eh = Math.min(ch * 0.56, ((cw - 80) / MW(s, FB(100, 900)) / 0.62) * 72);
      big(s, cx, cy + eh / 2, eh, c, 'center');
    }
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      steps.forEach((st, j) => {
        if (st.tThrow != null && st.rev) once('p' + j, lt >= st.tThrow, () => chatS('relay'));
        st.tc.forEach((tc, h) => once('c' + j + h, lt >= tc, () => chatS('tick')));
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
        [se, sj, sk] = status(lt);
      ruler(g, port);
      stair(g);
      for (let j = 0; j < NR - 1; j++) section(g, j, lt, car, port);
      ends(g, lt, port);
      // the car on its section, with its tag
      if (lt >= tRS) {
        const [j, u] = car || [0, 0],
          xs = g.x0 + j * g.sw + g.sw * 0.08,
          cx = car ? xs + u * g.sw * 0.84 : g.x0 - 6,
          cy = car ? g.lv(j + 1) : g.yB,
          cw = 16,
          chh = g.bh * 1.5,
          lit = lt >= tLift ? A('g') : A('w');
        FR(cx - cw / 2 - 3, cy - chh / 2 - 3, cw + 6, chh + 6, '#000');
        FR(cx - cw / 2, cy - chh / 2, cw, chh, lit);
        if (car) {
          const right = cx + 100 < g.x1;
          lbox(
            'EVA-' + unit,
            right ? cx + 14 : cx - 14,
            cy - chh / 2 - 34,
            18,
            lt >= tLift ? 'g' : 'w',
            true,
            right ? 'left' : 'right'
          );
        }
      }
      // the stacked boxes, the status under them
      const sx = port ? g.M : g.x0,
        sy = port ? 150 : 60,
        fs = port ? 26 : 24,
        sh = stack(sx, sy, fs, lt, car),
        sOn = sk === 'r' ? flip(lt, 5) : se === 'LIFT-OFF' || se === 'ROUTE SET' || se === 'SURFACE';
      tag2(se, sj, sx, sy + sh + 10, fs * 1.15, sk, sOn, 'left');
      if (fault && lt >= fault.t0 && lt < fault.t1) {
        const s =
          lt < fault.t0 + 0.6
            ? `P${pad(pno.get(fault.n))} NOT IN POSITION`
            : `VIA P${pad(pno.get(fault.n))} → EXIT ${pad(exitNo.get(exit1))}`;
        lbox(s, sx, sy + sh + 10 + fs * 1.15 * 1.5 + 10, fs, lt < fault.t0 + 0.6 ? 'r' : 'a', false, 'left', '#000');
      }
      // the readouts and the caption box: bottom right (landscape), at the foot (portrait)
      if (port) {
        meters(g.M, h - 250, 92, lt, 'left');
        box2('LAUNCH ROUTE  射出経路', 'EVA-' + unit + ' : CATAPULT RAIL', w - g.M, h - 150, 30, 'a', 'right');
        T(
          `ROUTE  BAY ${pad(bayNo.get(bay0))} → EXIT ${pad(exitNo.get(lt >= (fault ? fault.t1 : 0) ? exit1 : exit0))}   RAIL ${Math.round(rail)} m`,
          w - g.M,
          h - 182,
          FC(20, 700),
          A('a'),
          'right'
        );
      } else {
        const mf = clamp(w * 0.06, 64, 96);
        meters(g.x1 - mf * 1.6, g.yB - mf * 2.2, mf, lt, 'right');
        box2('LAUNCH ROUTE  射出経路', 'EVA-' + unit + ' : CATAPULT RAIL NETWORK', g.x1, g.yB + 26, 30, 'a', 'right');
        T(
          `ROUTE  BAY ${pad(bayNo.get(bay0))} → EXIT ${pad(exitNo.get(lt >= (fault ? fault.t1 : 0) ? exit1 : exit0))}   RAIL ${Math.round(rail)} m   T ${TL.toFixed(2)} s`,
          sx,
          sy + sh + 10 + fs * 1.15 * 1.5 + fs * 1.45 + 46,
          FC(20, 700),
          A('a'),
          'left',
          'middle'
        );
      }
      word(w, h, port, lt);
      X.restore();
    },
  });
});
