import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, brackets, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Launch route: the base's catapult rail network as a flat route-setting diagram, an original screen in the 1995
   monitors' vocabulary (not drawn after a reference shot). Numbered launch bays at the bottom, rails climbing through
   rows of junctions to numbered surface exits; every rail is two track circuits split by insulated joints, every
   junction with two ways up is a numbered point (P01 …), and 24 launch gates sit on the circuits.
   The route sets edge by edge on the anime-frame grid: the point at its foot throws (white cel, then the blade moves
   in two drawings on twos), its circuits light one after the other, its gates flip CLOSED → OPEN and the rails that
   could foul it are locked (flank protection: their gates LOCKED). In about a third of showings (?v=fault|clean) a
   point sticks half-thrown (POINT FAULT) and the route is set round it from there, often to another exit. Then ROUTE
   SET, LAUNCH: the car climbs at constant acceleration, stepping on twos, its circuit red and the route releasing
   behind it (gates closing again), the speed and G readouts climbing; it locks at the surface (SURFACE, final safety
   release) and the band ends on LIFT-OFF / 発進 with the exit's coordinates. Speed, G, rail length and depths agree:
   rail = ½·a·t².
   The whole board (title, gate ribbon, readouts, network) is drawn as one tilted plane (see plane()), and the status
   band runs slanted under it and off both edges of the screen; 発進 / LIFT-OFF also cuts in as a giant plate over the
   network, italic on top of the plane's slant. The board's fixed parts are drawn once, through the plane's map, into a
   full-screen layer keyed to size, era and fonts; the live parts are a few lines, small rectangles and cached text
   chips laid through the same map. */

const AF = 1 / 24,
  RS = 1.25; // row spacing in lane widths, for the depth scale

const fB = (s, maxW, maxS, w = 800, sx = 1) =>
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

/* The board's plane (2026-12-11 redesign, layout I): the whole board is one flat sheet in board units, BW wide and
   BH tall with the status band under it, laid onto the screen tilted like warnbig's slanted plate: rolled so it
   rises to the right, sheared so its verticals lean, and (landscape) a little foreshortened. Landscape boards are
   1600 wide, portrait ones 900 wide and as tall as the screen wants. Returns the board and its map, an affine
   [a, b, c, d, e, f] in CSS px, fitted so the board and band fill the screen. */
function plane() {
  const port = W / H < 1.1,
    BW = port ? 900 : 1600,
    BH = port ? clamp(BW * (H / W) * 0.86, 1150, 1750) : clamp(BW * (H / W) * 0.9, 760, 1000),
    TH = BH + 18 + (port ? 100 : 90), // down to the band's foot
    th = port ? 0.1 : 0.125, // roll, rad
    sh = port ? -0.14 : -0.2, // lean
    q = port ? 1 : 0.84, // foreshortening
    co = Math.cos(th),
    si = Math.sin(th),
    // board → screen without scale or offset: shear (x += sh·y), squash (y ·= q), then roll (counter-clockwise)
    a = co,
    b = -si,
    c = co * sh + si * q,
    d = -si * sh + co * q,
    pts = [
      [0, 0],
      [BW, 0],
      [0, TH],
      [BW, TH],
    ].map(([x, y]) => [a * x + c * y, b * x + d * y]),
    xs = pts.map(p => p[0]),
    ys = pts.map(p => p[1]),
    bw = Math.max(...xs) - Math.min(...xs),
    bh = Math.max(...ys) - Math.min(...ys),
    // the board's own corners may run a little off the screen; the content is inset from them
    s = Math.min((W * (port ? 0.97 : 1.04)) / bw, (H * 0.99) / bh),
    e = W / 2 - (s * (Math.max(...xs) + Math.min(...xs))) / 2,
    f = H / 2 - (s * (Math.max(...ys) + Math.min(...ys))) / 2;
  return { port, BW, BH, M: [a * s, b * s, c * s, d * s, e, f] };
}

// copies a full-canvas opaque layer 1:1 onto the device pixels: its top rv, for the print-in, the rest black
function blit(lay, rv) {
  const cw = X.canvas.width,
    ch = X.canvas.height,
    rh = Math.round(ch * rv);
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  if (rh > 0) X.drawImage(lay, 0, 0, cw, rh, 0, 0, cw, rh);
  if (rh < ch) {
    X.fillStyle = '#000';
    X.fillRect(0, rh, cw, ch - rh);
  }
  X.restore();
}

// seven-segment digits with '.', '-' and ':'; dg draws one digit (seven() by default, a cached chip in the scene)
function num7(str, x, y, h, on, off, al = 'left', dg = (ch, px, py) => seven(ch, px, py, h, on, off)) {
  const dw = h * 0.52,
    sp = h * 0.14,
    pw = h * 0.2,
    cw = h * 0.3,
    wOf = ch => (ch === '.' ? pw : ch === ':' ? cw : dw) + sp;
  let tw = -sp;
  for (const ch of str) tw += wOf(ch);
  let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
  for (const ch of str) {
    if (ch === '.') FR(px + pw * 0.15, y + h - pw * 0.75, pw * 0.6, pw * 0.6, on);
    else if (ch === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.08, dw * 0.76, h * 0.16, on);
    else if (ch === ':') {
      const q = h * 0.1;
      FR(px + cw / 2 - q / 2 + h * 0.02, y + h * 0.28, q, q, on);
      FR(px + cw / 2 - q / 2 - h * 0.02, y + h * 0.66, q, q, on);
    } else dg(ch, px, y);
    px += wOf(ch);
  }
  return tw;
}

// the rail network: lanes 0..NC-1, rows 0 (bays) .. NR-1 (surface exits). Edges climb one row, straight up or to a
// neighbouring lane; dead ends are pruned so every rail lies on some bay → exit path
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
  // fallback: a ladder with a crossover on every row
  const es = [];
  for (let r = 0; r < NR - 1; r++) {
    for (let c = 0; c < NC; c++) es.push({ c, r, c2: c, a: id(c, r), b: id(c, r + 1) });
    const c = (r * 3) % (NC - 1);
    es.push({ c, r, c2: c + 1, a: id(c, r), b: id(c + 1, r + 1) });
  }
  return { bays: [...Array(NC).keys()], exits: [...Array(NC).keys()], es };
}

EV('catapult', { tv: 1.4, eoe: 1, rb: 1.2 }, 'plan', () => {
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
    // points: junctions with two ways up, numbered bottom to top, left to right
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
  // every path from a bay to the surface (a handful of hundred at most)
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
  // the fault variant: a point on the way sticks, and the route is set round it from there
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
    // the schedule, on whole anime frames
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
        st.from = fault.e; // the blade was half-way toward the edge it failed to reach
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
    // depths agree with the rail length: lane widths across, RS lane widths a row
    Ln = route.reduce((s, e) => s + Math.hypot(e.c2 - e.c, RS), 0),
    mpu = rail / Ln,
    depth = r => Math.round((NR - 1 - r) * RS * mpu),
    coord = [ri(400, 3900) * (chance(0.5) ? 1 : -1), ri(300, 3600) * (chance(0.5) ? 1 : -1), ri(40, 380)],
    sgn = (v, n) => (v < 0 ? '−' : '+') + pad(Math.abs(v), n);

  // gates: one on the top circuit of every rail into an exit, the rest spread over the network, at most one a rail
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
  // gate events: OPEN as its circuit lights; LOCKED when a route rail it could foul is set; a few locked already
  steps.forEach(st => {
    st.tc.forEach((tc, h) => gatesOn(st.e, h).forEach(g => g.ev.push([tc, 'O'])));
    const foul = [...(outs.get(st.e.a) || []), ...(ins.get(st.e.b) || [])].filter(f => !onRoute.has(f));
    for (const f of foul) gatesOn(f).forEach(g => g.ev.push([st.tc[0], 'L']));
  });
  shuffle(gates.filter(g => !onRoute.has(g.e) && !route0.includes(g.e)))
    .slice(0, ri(1, 3))
    .forEach(g => g.ev.push([-1, 'L']));
  gates.forEach(g => g.ev.sort((p, q) => p[0] - q[0]));
  const nCirc = route.length * 2;

  // the car: constant acceleration from rest, stepping on twos; the fraction of the route covered
  const carF = tt => {
    if (tt < tLaunch) return 0;
    const u = clamp((quant(tt, 12) - tLaunch) / TL, 0, 1);
    return u * u;
  };
  const speed = tt => (tt < tLaunch || tt >= tArr ? 0 : acc * (quant(tt, 24) - tLaunch) * 3.6),
    gNow = tt => {
      if (tt < tLaunch || tt >= tArr) return 0;
      const f = Math.floor(tt * 24);
      return clamp(Gpk * Math.min(1, (tt - tLaunch) / (3 * AF)) + (hash(f * 0.71) - 0.5) * 0.3, 0, 9.9);
    };

  /* ---------- layout, in board units ---------- */
  /* Landscape: the title across the top, the 24 gates as a ribbon of two rows under it, then the readouts (unit and
     clock, speed and G, the route figures) in a column at the left and the rail network filling the rest. Portrait:
     title, the gates in four rows, the network, then the readouts in a row. The status band runs under the board and
     on past both ends of it, off the screen. */
  function layout(pl) {
    const { BW, BH, port } = pl,
      band = [0, BH + 18, BW, port ? 100 : 90];
    if (!port) {
      const y0 = 240,
        mh = BH - y0,
        rw = 470;
      return {
        port,
        head: [0, 0, BW, 96],
        gate: [0, 112, BW, 110],
        gc: 12,
        unit: [0, y0, rw, 58],
        met: [0, y0 + 76, rw, mh - 76 - 128],
        info: [0, y0 + mh - 112, rw, 112],
        dia: [rw + 30, y0, BW - rw - 30, mh],
        band,
      };
    }
    const rh = 300,
      y0 = 352,
      dh = BH - y0 - rh - 22,
      ry = y0 + dh + 22;
    return {
      port,
      head: [0, 0, BW, 110],
      gate: [0, 124, BW, 210],
      gc: 6,
      dia: [0, y0, BW, dh],
      met: [0, ry, BW * 0.6, rh],
      unit: [BW * 0.64, ry, BW * 0.36, 58],
      info: [BW * 0.64, ry + 80, BW * 0.36, rh - 80],
      band,
    };
  }
  function dgeo([x, y, w, h]) {
    const hd = 30,
      lab = clamp(w * 0.12, 62, 110),
      gx = x + lab,
      gw = w - lab - 12,
      eh = clamp(h * 0.085, 28, 54),
      top = y + hd + 14 + eh + 16,
      bot = y + h - 12 - eh - 16,
      ln = gw / NC,
      rs = (bot - top) / (NR - 1);
    return { x, y, w, h, hd, lab, gx, gw, eh, top, bot, ln, rs, bw: Math.min(ln * 0.78, eh * 2.4) };
  }
  const P = (g, n) => [g.gx + ((n % NC) + 0.5) * g.ln, g.bot - Math.floor(n / NC) * g.rs];
  // a circuit's ends (half h of edge e), pulled back from the joints by gap
  function circ(g, e, h, gap = 5) {
    const [ax, ay] = P(g, e.a),
      [bx, by] = P(g, e.b),
      mx = (ax + bx) / 2,
      my = (ay + by) / 2,
      [x1, y1, x2, y2] = h ? [mx, my, bx, by] : [ax, ay, mx, my],
      l = Math.hypot(x2 - x1, y2 - y1) || 1,
      ux = (x2 - x1) / l,
      uy = (y2 - y1) / l;
    return [x1 + ux * gap, y1 + uy * gap, x2 - ux * gap, y2 - uy * gap];
  }
  // the board's map onto the screen, on top of whatever transform the canvas has
  const onPlane = M => {
    X.save();
    X.transform(...M);
  };

  /* ---------- the static layer: the whole board, drawn onto a full-screen layer through the plane's map ---------- */
  let lay = null,
    lkey = '';
  function getLayer(pl, Lo) {
    const cv = X.canvas,
      m = X.getTransform(),
      key = [cv.width, cv.height, W, H, m.a.toFixed(4), E.id, fontKey()].join('|');
    if (key !== lkey) {
      lkey = key;
      lay = lay || document.createElement('canvas');
      lay.width = cv.width;
      lay.height = cv.height;
      const o = lay.getContext('2d', { alpha: false }),
        back = retarget(o, W, H);
      try {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.fillStyle = '#000';
        o.fillRect(0, 0, lay.width, lay.height);
        o.setTransform(m);
        onPlane(pl.M);
        planeGrid(pl);
        title(Lo.head, 'a');
        network(Lo.dia);
        boardStatic(Lo);
        X.restore();
      } finally {
        back();
      }
    }
    return lay;
  }

  // the plane itself, faint, out to the screen's edges round the board: a 100-unit grid with a cross at every fourth
  // crossing, so the empty corners the tilt leaves read as more of the same sheet
  function planeGrid({ BW, BH }) {
    X.strokeStyle = A('a', 0.09);
    X.lineWidth = 1;
    X.beginPath();
    for (let x = -2400; x <= BW + 2400; x += 100) {
      X.moveTo(x, -1600);
      X.lineTo(x, BH + 1600);
    }
    for (let y = -1600; y <= BH + 1600; y += 100) {
      X.moveTo(-2400, y);
      X.lineTo(BW + 2400, y);
    }
    X.stroke();
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 2;
    X.beginPath();
    for (let x = -2400; x <= BW + 2400; x += 400)
      for (let y = -1600; y <= BH + 1600; y += 400) {
        X.moveTo(x - 14, y);
        X.lineTo(x + 14, y);
        X.moveTo(x, y - 14);
        X.lineTo(x, y + 14);
      }
    X.stroke();
  }
  // the title: 射出経路 knocked out of a solid block, LAUNCH ROUTE and its sub-line, hazard stripes at the far end
  function title([x, y, w, h], k) {
    const bw = Math.min(w * 0.24, h * 3.4),
      j = '射出経路';
    FR(x, y, bw, h, A(k));
    TS(j, x + bw / 2, y + h * 0.54, fM(j, bw * 0.86, h * 0.68), '#000', 2, 'center', 'middle');
    const ex = x + bw + 20,
      sw = Math.min(w * 0.08, 120),
      ew = w - bw - 20 - sw - 30,
      e = 'LAUNCH ROUTE';
    T(e, ex, y + h * 0.48, fB(e, ew, h * 0.66, 900, 0.8), A(k), 'left', 'middle', 0.8);
    const sub = 'EVA CATAPULT RAIL NETWORK // ROUTE CONTROL 経路制御';
    T(sub, ex, y + h * 0.95, fC(sub, ew * 0.8, h * 0.17), A(k), 'left', 'alphabetic');
    stripes(x + w - sw, y, sw, h, A(k), 14, 0);
  }

  function network(rect) {
    const g = dgeo(rect),
      { x, y, w, h, hd, gx, gw, eh, top, bot, bw } = g,
      ac = A('a');
    SR(x, y, w, h, A('a', 0.7), 2);
    brackets(x - 6, y - 6, w + 12, h + 12, 22, ac, 3);
    // header strip
    FR(x, y, w, hd, A('a', 0.85));
    TS('軌道網', x + 12, y + hd * 0.55, FM(hd * 0.62), '#000', 0.6, 'left', 'middle');
    T(
      'RAIL NETWORK // CATAPULT LINES',
      x + 12 + hd * 2.2,
      y + hd * 0.56,
      fC('RAIL NETWORK // CATAPULT LINES', w * 0.45, hd * 0.56),
      '#000',
      'left',
      'middle'
    );
    T('縮尺不同 NOT TO SCALE', x + w - 12, y + hd * 0.56, FB(hd * 0.42, 800), '#000', 'right', 'middle');
    // rows: dashed level lines, depth labels at the left
    X.strokeStyle = A('a', 0.2);
    X.lineWidth = 1;
    X.setLineDash([6, 6]);
    X.beginPath();
    for (let r = 0; r < NR; r++) {
      const yy = bot - r * g.rs;
      X.moveTo(gx - 6, yy);
      X.lineTo(gx + gw, yy);
    }
    X.stroke();
    X.setLineDash([]);
    const ls = clamp(g.rs * 0.26, 9, 17);
    for (let r = 0; r < NR; r++) {
      const yy = bot - r * g.rs,
        nm = r === 0 ? 'CAGES' : r === NR - 1 ? 'SURFACE' : 'LV-' + (NR - 1 - r);
      T(nm, x + 10, yy - ls * 0.25, FB(ls * 0.82, 800), A('a', 0.85), 'left', 'alphabetic');
      T(
        r === NR - 1 ? '±0000' : '−' + pad(depth(r), 4),
        x + 10,
        yy + ls * 0.95,
        FT(ls * 0.9),
        A('a', 0.7),
        'left',
        'alphabetic'
      );
    }
    // the rails: every circuit, dim
    X.lineCap = 'butt';
    X.strokeStyle = A('a', 0.4);
    X.lineWidth = 5;
    X.beginPath();
    for (const e of es)
      for (let hh = 0; hh < 2; hh++) {
        const [x1, y1, x2, y2] = circ(g, e, hh);
        X.moveTo(x1, y1);
        X.lineTo(x2, y2);
      }
    X.stroke();
    // nodes; points as diamonds with their numbers
    const ps = clamp(g.rs * 0.2, 9, 15);
    for (const n of nodes) {
      const [px, py] = P(g, n);
      if (pno.has(n)) continue;
      FR(px - 3, py - 3, 6, 6, A('a', 0.6));
    }
    for (const n of pts) {
      const [px, py] = P(g, n),
        r = 8;
      X.beginPath();
      X.moveTo(px, py - r);
      X.lineTo(px + r, py);
      X.lineTo(px, py + r);
      X.lineTo(px - r, py);
      X.closePath();
      X.fillStyle = '#000';
      X.fill();
      X.strokeStyle = ac;
      X.lineWidth = 2;
      X.stroke();
      const s = 'P' + pad(pno.get(n)),
        f = FB(ps * 0.8, 800),
        tw = MW(s, f);
      FR(px + 11, py + 3, tw + 6, ps * 1.05, 'rgba(0,0,0,.85)');
      T(s, px + 14, py + 3 + ps * 0.55, f, A('a', 0.9), 'left', 'middle');
    }
    // gate numbers beside their bars
    for (const gt of gates) {
      const [x1, y1, x2, y2] = circ(g, gt.e, gt.h),
        mx = (x1 + x2) / 2,
        my = (y1 + y2) / 2,
        s = pad(gt.no),
        f = FB(ps * 0.72, 800),
        tw = MW(s, f),
        side = gt.e.c2 < gt.e.c ? 1 : -1, // away from the way the rail leans
        lx = side > 0 ? mx + 15 : mx - 15 - tw - 4;
      FR(lx, my - ps * 0.5, tw + 4, ps, 'rgba(0,0,0,.85)');
      T(s, lx + 2, my + ps * 0.04, f, A('a', 0.75), 'left', 'middle');
    }
    // bays and exits
    const bf = Math.min(eh * 0.52, bw * 0.42);
    for (const c of bays) {
      const cx = gx + (c + 0.5) * g.ln,
        by = bot + 16;
      SR(cx - bw / 2, by, bw, eh, ac, 2);
      L(cx, bot + 6, cx, by);
      T(pad(bayNo.get(c)), cx, by + eh * 0.42, FB(bf, 900), ac, 'center', 'middle');
      T('BAY', cx, by + eh * 0.82, FB(bf * 0.4, 800), A('a', 0.8), 'center', 'middle');
    }
    for (const c of exits) {
      const cx = gx + (c + 0.5) * g.ln,
        ey = top - 16 - eh;
      SR(cx - bw / 2, ey, bw, eh, ac, 2);
      X.strokeStyle = ac;
      X.lineWidth = 2;
      L(cx, top - 6, cx, top - 16);
      T(pad(exitNo.get(c)), cx, ey + eh * 0.42, FB(bf, 900), ac, 'center', 'middle');
      T('EXIT', cx, ey + eh * 0.82, FB(bf * 0.4, 800), A('a', 0.8), 'center', 'middle');
    }
  }

  // the gate ribbon's label and grid
  function gateGeo(Lo) {
    const [x, y, w, h] = Lo.gate,
      lab = Lo.port ? [x, y, w, 32] : [x, y, 170, h],
      cells = Lo.port ? [x, y + 40, w, h - 40] : [x + 182, y, w - 182, h];
    return { lab, cells, gc: Lo.gc };
  }
  function boardStatic(Lo) {
    // the gates' label: a solid block (landscape) or strip (portrait)
    const { lab } = gateGeo(Lo),
      [lx, ly, lw, lh] = lab;
    FR(lx, ly, lw, lh, A('a', 0.85));
    if (Lo.port) {
      TS('射出ゲート', lx + 10, ly + lh * 0.55, FM(lh * 0.6), '#000', 0.6, 'left', 'middle');
      T(
        'LAUNCH GATE 01–24',
        lx + 10 + lh * 3.3,
        ly + lh * 0.56,
        fB('LAUNCH GATE 01–24', lw * 0.42, lh * 0.56, 800),
        '#000',
        'left',
        'middle'
      );
    } else {
      TS('射出ゲート', lx + 12, ly + lh * 0.24, fM('射出ゲート', lw - 24, lh * 0.26), '#000', 0.6, 'left', 'middle');
      T('LAUNCH GATE', lx + 12, ly + lh * 0.5, fB('LAUNCH GATE', lw - 24, lh * 0.2, 900), '#000', 'left', 'middle');
      T('01–24', lx + 12, ly + lh * 0.7, FB(lh * 0.16, 900), '#000', 'left', 'middle');
    }
    // speed and G: their labels over the digits
    const [x, y, w, h] = Lo.met,
      hh = h / 2,
      ls = clamp(hh * 0.2, 12, 24);
    [
      ['速度', 'SPEED', 'km/h'],
      ['加速度', 'ACCEL', 'G'],
    ].forEach(([j, e, u], i) => {
      const yy = y + i * hh;
      X.strokeStyle = A('a', 0.6);
      X.lineWidth = 1.5;
      L(x, yy + 1, x + w, yy + 1);
      TS(j, x, yy + ls * 1.1, FM(ls * 1.05), A('a'), 0.5, 'left', 'middle');
      T(e, x + MW(j, FM(ls * 1.05)) + 10, yy + ls * 1.15, FB(ls * 0.8, 800), A('a'), 'left', 'middle');
      T(u, x + w, yy + ls * 1.15, FB(ls * 0.8, 800), A('a', 0.8), 'right', 'middle');
    });
    // the unit's tag and the elapsed clock's caption
    const [ux, uy, uw, uh] = Lo.unit,
      tw = Math.min(uw * 0.36, 150),
      tg = 'EVA-' + unit;
    FR(ux, uy, tw, uh, A('a'));
    T(tg, ux + tw / 2, uy + uh * 0.54, fB(tg, tw * 0.84, uh * 0.56, 900), '#000', 'center', 'middle');
    T('ELAPSED', ux + tw + 14, uy + uh * 0.3, FB(uh * 0.22, 800), A('a', 0.8), 'left', 'middle');
    TS('経過', ux + tw + 14, uy + uh * 0.72, FM(uh * 0.26), A('a', 0.8), 0.4, 'left', 'middle');
    const [ix, iy, iw] = Lo.info;
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1.5;
    L(ix, iy, ix + iw, iy);
  }

  /* ---------- cached text chips (rebuilt when the size, era or fonts change); drawn through the plane's map ---------- */
  const chips = new Map();
  let ckey = '',
    ck = 1;
  function chip(id, w, h, draw) {
    const m = X.getTransform(),
      k = Math.min(8, Math.max(1, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d))),
      sk = [W, H, k.toFixed(4), E.id, fontKey()].join('|');
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(id);
    if (!c) {
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (chips.size > 600) chips.clear();
      c = { cv, w, h };
      chips.set(id, c);
    }
    return c;
  }
  const put = (c, x, y) => X.drawImage(c.cv, x - 1 / ck, y - 1 / ck, c.cv.width / ck, c.cv.height / ck);
  // a seven-segment digit from the chip cache (seven segment paths a digit were the dearest small thing a frame)
  const dig = (h, on, off) => (ch, x, y) =>
    put(
      chip(['d', ch, h.toFixed(1), on, off].join('|'), h * 0.75, h, () => seven(ch, 0, 0, h, on, off)),
      x,
      y
    );

  /* ---------- live state ---------- */
  function gateState(g, tt) {
    let s = 'C',
      at = -9;
    for (const [te, v] of g.ev)
      if (te <= tt) {
        s = v;
        at = te;
      }
    return [s, tt - at < AF];
  }
  // where the car is: [fraction of the route, circuit index]
  function carAt(g, tt) {
    const f = carF(tt),
      ls = route.map(e => {
        const [ax, ay] = P(g, e.a),
          [bx, by] = P(g, e.b);
        return Math.hypot(bx - ax, by - ay);
      }),
      tot = ls.reduce((a, b) => a + b, 0);
    let d = f * tot;
    for (let j = 0; j < route.length; j++) {
      if (d <= ls[j] || j === route.length - 1) {
        const u = clamp(d / ls[j], 0, 1),
          [ax, ay] = P(g, route[j].a),
          [bx, by] = P(g, route[j].b);
        return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, ci: j * 2 + (u >= 0.5 ? 1 : 0) };
      }
      d -= ls[j];
    }
  }
  // the phase the band shows
  function status(lt) {
    if (lt >= tLift) return 'lift';
    if (lt >= tArr) return 'arr';
    if (lt >= tLaunch) return 'go';
    if (lt >= tSet) return 'set';
    if (fault && lt >= fault.t0 && lt < fault.t1) return lt < fault.t0 + 0.6 ? 'fault' : 'reroute';
    if (lt >= tRS) return 'setting';
    return 'stby';
  }

  function drawRoute(g, lt) {
    const car = lt >= tLaunch ? carAt(g, lt) : null,
      setF = lt >= tSet && lt < tSet + 0.5 && !flip(lt - tSet, 12);
    X.lineCap = 'butt';
    X.lineWidth = 7;
    steps.forEach((st, j) =>
      st.tc.forEach((tc, h) => {
        if (lt < tc) return;
        const ci = j * 2 + h;
        let c = lt - tc < AF || setF ? A('w') : A('g');
        if (car) {
          if (ci < car.ci) return; // released behind the car
          if (ci === car.ci) c = A('r');
        }
        const [x1, y1, x2, y2] = circ(g, st.e, h);
        X.strokeStyle = c;
        L(x1, y1, x2, y2);
      })
    );
    // the failed rail: its first circuit flashing red while the point sticks
    if (fault && lt >= fault.t0 && lt < fault.t1 && flip(lt, 12)) {
      const [x1, y1, x2, y2] = circ(g, fault.e, 0);
      X.strokeStyle = A('r');
      X.lineWidth = 5;
      L(x1, y1, x2, y2);
    }
    // point blades: the way each point lies
    X.lineCap = 'round';
    for (const n of pts) {
      const st = steps.find(s => s.e.a === n),
        [px, py] = P(g, n);
      let to = normal(n),
        mid = null,
        c = A('a', 0.8),
        hot = false;
      if (st) {
        if (fault && fault.n === n && lt >= fault.t0 && lt < fault.t1) {
          // stuck half-way between where it lay and where it was sent
          mid = fault.e === normal(n) ? [fault.e, st.e] : [normal(n), fault.e];
          c = flip(lt, 12) ? A('r') : A('w');
          hot = true;
        } else if (lt >= st.tThrow) {
          const r = lt - st.tThrow;
          if (st.rev && r < 4 * AF) mid = r < 2 * AF ? [st.from, st.e] : null;
          to = st.rev && r < 2 * AF ? st.from : st.e;
          c = r < AF ? A('w') : A('g');
          hot = true;
        }
      }
      const dir = e => {
          const [bx, by] = P(g, e.b),
            l = Math.hypot(bx - px, by - py);
          return [(bx - px) / l, (by - py) / l];
        },
        bl = Math.min(26, g.rs * 0.36);
      let [ux, uy] = dir(to);
      if (mid) {
        const [a1, b1] = dir(mid[0]),
          [a2, b2] = dir(mid[1]),
          l = Math.hypot(a1 + a2, b1 + b2) || 1;
        [ux, uy] = [(a1 + a2) / l, (b1 + b2) / l];
      }
      X.strokeStyle = c;
      X.lineWidth = hot ? 5 : 3.5;
      L(px, py, px + ux * bl, py + uy * bl);
      if (hot) {
        X.beginPath();
        X.moveTo(px, py - 8);
        X.lineTo(px + 8, py);
        X.lineTo(px, py + 8);
        X.lineTo(px - 8, py);
        X.closePath();
        X.fillStyle = c;
        X.fill();
        // N(ormal) / R(everse) / FAULT tag
        const tg = mid && fault && fault.n === n && lt < fault.t1 ? 'FAULT' : to === normal(n) ? 'N' : 'R',
          ps = clamp(g.rs * 0.2, 9, 15),
          f = FB(ps * 0.8, 900),
          tw = MW(tg, f) + 6,
          lx = px - 12 - tw;
        FR(lx, py - ps * 0.55, tw, ps * 1.1, c);
        T(tg, lx + tw / 2, py + ps * 0.03, f, '#000', 'center', 'middle');
      }
    }
    X.lineCap = 'butt';
    // gate bars across the rails
    for (const gt of gates) {
      const [s, wh] = gateState(gt, lt),
        onR = steps.findIndex(st => st.e === gt.e);
      let ss = s;
      if (car && onR >= 0 && onR * 2 + gt.h < car.ci) ss = 'C'; // shut again behind the car
      const [x1, y1, x2, y2] = circ(g, gt.e, gt.h),
        mx = (x1 + x2) / 2,
        my = (y1 + y2) / 2,
        l = Math.hypot(x2 - x1, y2 - y1) || 1,
        nx = -(y2 - y1) / l,
        ny = (x2 - x1) / l,
        c = wh ? A('w') : ss === 'O' ? A('g') : ss === 'L' ? A('r') : A('a'),
        hl = 11;
      X.strokeStyle = c;
      X.lineWidth = ss === 'L' ? 6 : 4;
      if (ss === 'O') {
        // drawn open: the two leaves pulled clear of the rail
        L(mx + nx * hl, my + ny * hl, mx + nx * 6, my + ny * 6);
        L(mx - nx * hl, my - ny * hl, mx - nx * 6, my - ny * 6);
      } else L(mx + nx * hl, my + ny * hl, mx - nx * hl, my - ny * hl);
    }
    // the bay and exit in use
    const bwid = g.bw,
      eh = g.eh,
      bx = g.gx + (bay0 + 0.5) * g.ln,
      ex = (lt >= (fault ? fault.t1 : 0) ? exit1 : exit0) * g.ln + g.gx + g.ln / 2,
      eNo = exitNo.get(lt >= (fault ? fault.t1 : 0) ? exit1 : exit0),
      bf = Math.min(eh * 0.52, bwid * 0.42);
    {
      const by = g.bot + 16,
        solid = lt < tLaunch && (lt >= tRS || flip(lt, 6)),
        c = lt >= tLaunch ? A('a') : A('b');
      if (lt >= tLaunch) SR(bx - bwid / 2 + 4, by + 4, bwid - 8, eh - 8, A('b', 0.7), 1.5);
      else if (solid) {
        FR(bx - bwid / 2, by, bwid, eh, c);
        T(pad(bayNo.get(bay0)), bx, by + eh * 0.42, FB(bf, 900), '#000', 'center', 'middle');
        T('BAY', bx, by + eh * 0.82, FB(bf * 0.4, 800), '#000', 'center', 'middle');
      }
    }
    {
      const ey = g.top - 16 - eh,
        k = lt >= tSet ? 'g' : 'b',
        solid = lt >= tLift ? lt - tLift > 1.2 || flip(lt - tLift, 6) : lt >= tSet || (lt >= tRS && flip(lt, 3));
      if (solid) {
        FR(ex - bwid / 2, ey, bwid, eh, A(k));
        T(pad(eNo), ex, ey + eh * 0.42, FB(bf, 900), '#000', 'center', 'middle');
        T(lt >= tSet ? 'OPEN' : 'EXIT', ex, ey + eh * 0.82, FB(bf * 0.4, 800), '#000', 'center', 'middle');
      } else SR(ex - bwid / 2 - 4, ey - 4, bwid + 8, eh + 8, A(k), 2);
    }
    // the car
    if (lt >= tRS) {
      const c = car || { x: bx, y: g.bot },
        cw = Math.min(16, g.ln * 0.2),
        chh = cw * 1.6,
        lit = lt >= tArr ? (lt >= tLift ? A('g') : A('w')) : A('w');
      FR(c.x - cw / 2 - 2, c.y - chh / 2 - 2, cw + 4, chh + 4, '#000');
      FR(c.x - cw / 2, c.y - chh / 2, cw, chh, lit);
      if (lt >= tLaunch && lt < tArr) FR(c.x - cw / 2, c.y + chh / 2 - 3, cw, 3, A('r'));
      const tg = 'EVA-' + unit,
        ps = clamp(g.rs * 0.2, 9, 15),
        cc = chip('car|' + ps.toFixed(1) + '|' + (lt >= tLift ? 'g' : 'w'), ps * 4.6, ps * 1.3, () => {
          const f = FB(ps * 0.82, 900);
          FR(0, 0, ps * 4.6, ps * 1.3, A(lt >= tLift ? 'g' : 'w'));
          T(tg, ps * 2.3, ps * 0.68, f, '#000', 'center', 'middle');
        }),
        right = c.x + cw / 2 + 8 + cc.w < g.gx + g.gw;
      put(cc, right ? c.x + cw / 2 + 8 : c.x - cw / 2 - 8 - cc.w, c.y - cc.h / 2);
    }
  }

  // the 24 gates, a cell each, in the ribbon; the open count on the label
  function gatePanel(Lo, lt, car) {
    const { lab, cells, gc } = gateGeo(Lo),
      [x, y, w, h] = cells,
      gr = Math.ceil(24 / gc),
      cw = (w + 6) / gc - 6,
      chh = (h + 6) / gr - 6,
      nO = gates.filter(g => gateState(g, lt)[0] === 'O').length;
    gates.forEach((g, i) => {
      let [s, wh] = gateState(g, lt);
      const onR = steps.findIndex(st => st.e === g.e);
      if (car && onR >= 0 && onR * 2 + g.h < car.ci) [s, wh] = ['C', false];
      const cc = chip(['gc', g.no, s, wh, cw.toFixed(1), chh.toFixed(1)].join('|'), cw, chh, () => {
        const k = wh ? 'w' : s === 'O' ? 'g' : s === 'L' ? 'r' : 'a',
          fill = k !== 'a',
          tc = fill ? '#000' : A('a'),
          word = s === 'O' ? 'OPEN' : s === 'L' ? 'LOCKED' : 'CLOSED';
        if (fill) FR(0, 0, cw, chh, A(k));
        else SR(1, 1, cw - 2, chh - 2, A('a'), 2);
        const ns = Math.min(chh * 0.62, cw * 0.3);
        T(pad(g.no), 6, chh * 0.54, FB(ns, 900), tc, 'left', 'middle', 0.9);
        const wx = 6 + MW(pad(g.no), FB(ns, 900)) * 0.9 + 5;
        // one size for all three words, fitted to the widest
        T(
          word,
          (wx + cw - 4) / 2,
          chh * 0.55,
          fB('LOCKED', cw - wx - 10, chh * 0.46, 900, 0.85),
          tc,
          'center',
          'middle',
          0.85
        );
      });
      put(cc, x + (i % gc) * (cw + 6), y + Math.floor(i / gc) * (chh + 6));
    });
    const s = 'OPEN ' + pad(nO) + ' / 24',
      [lx, ly, lw, lh] = lab;
    if (Lo.port) T(s, lx + lw - 10, ly + lh * 0.55, FB(lh * 0.5, 900), '#000', 'right', 'middle');
    else T(s, lx + 12, ly + lh * 0.88, fB('OPEN 00 / 24', lw - 24, lh * 0.15, 900), '#000', 'left', 'middle');
  }

  function meters([x, y, w, h], lt) {
    const hh = h / 2,
      ls = clamp(hh * 0.2, 12, 24),
      dh = Math.min(hh - ls * 2.6, w * 0.17),
      off = A('a', 0.08),
      v = speed(lt),
      gv = gNow(lt),
      run = lt >= tLaunch && lt < tArr,
      bx = x + dh * 3.2,
      bw = w - (bx - x),
      vmax = acc * TL * 3.6,
      c1 = run ? A('g') : A('w'),
      c2 = run ? A('b') : A('w');
    num7(pad(Math.round(v), 4), x, y + ls * 2.3, dh, c1, off, 'left', dig(dh, c1, off));
    num7(gv.toFixed(1).padStart(4, '0'), x, y + hh + ls * 2.3, dh, c2, off, 'left', dig(dh, c2, off));
    if (bw <= 40) return;
    // speed against the top speed and G against 10 G, as bars of 20 blocks
    const n = 20,
      bh = dh * 0.36,
      p = bw / n,
      by1 = y + ls * 2.3 + dh - bh,
      by2 = y + hh + ls * 2.3 + dh - bh,
      l1 = Math.round((v / vmax) * n),
      l2 = Math.round((gv / 10) * n);
    X.strokeStyle = A('a', 0.35);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < n; i++) {
      if (i < l1) FR(bx + i * p + 1, by1, p - 2, bh, A('g'));
      else X.rect(bx + i * p + 1.5, by1 + 0.5, p - 3, bh - 1);
      if (i < l2) FR(bx + i * p + 1, by2, p - 2, bh, i >= 16 ? A('r') : A('b'));
      else X.rect(bx + i * p + 1.5, by2 + 0.5, p - 3, bh - 1);
    }
    X.stroke();
    put(
      chip(['ml', bw.toFixed(0), ls.toFixed(1), E.id].join('|'), bw, hh + ls, () => {
        const f = FB(ls * 0.7, 800);
        T('MAX ' + Math.round(vmax) + ' km/h', 0, ls * 0.8, f, A('a', 0.8), 'left', 'alphabetic');
        T('PEAK ' + Gpk.toFixed(1) + ' G', 0, hh + ls * 0.8, f, A('a', 0.8), 'left', 'alphabetic');
        T('LIMIT 8.0', bw, hh + ls * 0.8, f, A('r', 0.8), 'right', 'alphabetic');
      }),
      bx,
      by1 - 8 - ls * 0.8
    );
  }

  function info([x, y, w, h], lt) {
    const ex = lt >= (fault ? fault.t1 : 0) ? exit1 : exit0,
      nLit = steps.reduce((s, st) => s + st.tc.filter(tc => lt >= tc).length, 0),
      nPt = steps.filter(st => st.tThrow != null),
      nSet = nPt.filter(st => lt >= st.tThrow).length,
      lines = [
        `ROUTE  BAY ${pad(bayNo.get(bay0))} → EXIT ${pad(exitNo.get(ex))}`,
        `POINTS ${pad(nSet)}/${pad(nPt.length)}   CIRCUITS ${pad(nLit)}/${pad(nCirc)}`,
        `RAIL ${Math.round(rail)} m   T ${TL.toFixed(2)} s`,
      ],
      n = lines.length,
      fs = Math.min((h - 10) / n / 1.3, 22, fit(lines[1], FT, w, 99)),
      f = FT(fs);
    lines.forEach((l, i) => T(l, x, y + 8 + fs * 0.7 + i * fs * 1.3, f, A('a', 0.92), 'left', 'middle'));
  }

  // the band's words per phase: [Japanese, English, colour, solid]
  function phase(st, lt) {
    return {
      stby: ['待機', 'STANDBY', 'a', false],
      setting: ['経路設定中', 'ROUTE SETTING', 'b', false],
      fault: ['転轍不良', 'POINT FAULT', 'r', fault && flip(lt - fault.t0, 5)],
      reroute: ['迂回経路', 'REROUTE', 'a', false],
      set: ['経路確定', 'ROUTE SET', 'g', lt - tSet < 0.6 ? flip(lt - tSet, 5) : false],
      go: ['射出', 'LAUNCH', 'a', lt - tLaunch < 0.6 ? !flip(lt - tLaunch, 5) : false],
      arr: ['地上到着', 'SURFACE', 'g', false],
      lift: ['発進', 'LIFT-OFF', 'g', lt - tLift > 1.2 || flip(lt - tLift, 5)],
    }[st];
  }
  // where the band's live part starts, per phase (measured once)
  const bgeo = new Map();
  function bandGeo(st, w, h) {
    const key = [st, w.toFixed(0), h.toFixed(0)].join('|');
    let g = bgeo.get(key);
    if (!g) {
      const [j, e] = phase(st, 0),
        lw = w * 0.15;
      if (st === 'lift') {
        const fj = fM(j, w * 0.16, h * 0.62),
          jw = MW(j, fj),
          fe = fB(e, w * 0.36, h * 0.66, 900, 0.82),
          ew = MW(e, fe) * 0.82;
        g = { fj, jw, fe, ew, rx: 30 + jw + 24 + ew + 36 };
      } else {
        const fj = fM(j, w * 0.2, h * 0.5),
          jw = MW(j, fj),
          fe = fB(e, w * 0.24, h * 0.5, 900, 0.84),
          ew = MW(e, fe) * 0.84;
        g = { lw, fj, jw, fe, ew, rx: lw + 30 + jw + 18 + ew + 30 };
      }
      g.rw = w - 24 - g.rx;
      bgeo.set(key, g);
    }
    return g;
  }
  // the band's frame and words, drawn once per phase into a chip (large stroked Mincho is dear to draw)
  function bandFace(st, inv, w, h) {
    const [j, e, k] = phase(st, 0),
      c = inv ? '#000' : A(k),
      g = bandGeo(st, w, h);
    if (inv) FR(0, 0, w, h, A(k));
    else FR(0, 0, w, h, '#000');
    SR(1.5, 1.5, w - 3, h - 3, A(k), 3);
    SR(8, 8, w - 16, h - 16, inv ? '#000' : A(k), 2);
    if (st === 'lift') {
      TS(j, 30, h * 0.54, g.fj, c, 2, 'left', 'middle');
      T(e, 30 + g.jw + 24, h * 0.55, g.fe, c, 'left', 'middle', 0.82);
      const eNo = exitNo.get(exit1);
      if (g.rw > 80) {
        const l1 = `EXIT ${pad(eNo)} // 第${eNo}射出口`,
          l2 = `X${sgn(coord[0], 4)}  Y${sgn(coord[1], 4)}  ELEV +${pad(coord[2], 4)} m`,
          fs = Math.min(h * 0.22, fit(l2, FT, g.rw, 99));
        T(l1, g.rx, h * 0.38, FB(fs * 0.95, 900), c, 'left', 'middle');
        T(l2, g.rx, h * 0.68, FT(fs), c, 'left', 'middle');
      }
      return;
    }
    FR(8, 8, g.lw, h - 16, A(k));
    T('STATUS', 8 + g.lw / 2, h * 0.36, fB('STATUS', g.lw * 0.8, h * 0.22, 900), '#000', 'center', 'middle');
    TS('状態', 8 + g.lw / 2, h * 0.68, fM('状態', g.lw * 0.8, h * 0.26), '#000', 0.6, 'center', 'middle');
    const px = g.lw + 30;
    TS(j, px, h * 0.54, g.fj, c, 1.2, 'left', 'middle');
    T(e, px + g.jw + 18, h * 0.55, g.fe, c, 'left', 'middle', 0.84);
    if (g.rw < 60) return;
    let sub = null;
    if (st === 'stby') sub = `BAY ${pad(bayNo.get(bay0))} // AWAITING ROUTE`;
    else if (st === 'reroute') sub = `VIA P${pad(pno.get(fault.n))} // EXIT ${pad(exitNo.get(exit1))}`;
    else if (st === 'arr') sub = '最終安全装置 解除 // FINAL SAFETY RELEASE';
    if (sub) T(sub, g.rx, h * 0.55, fB(sub, g.rw, h * 0.3, 800), c, 'left', 'middle');
  }

  // the status band: under the board, slanted with it, running on past both its ends and off the screen
  function band([x, y, w, h], lt) {
    const st = status(lt),
      [, , k, inv] = phase(st, lt),
      c = inv ? '#000' : A(k),
      g = bandGeo(st, w, h);
    // the band's run beyond the board: its colour (solid when the face is), its two rules, hazard blocks
    const run = 4000;
    FR(x - run, y, run, h, inv ? A(k) : '#000');
    FR(x + w, y, run, h, inv ? A(k) : '#000');
    for (const yy of [y + 1.5, y + h - 4.5]) {
      FR(x - run, yy, run, 3, A(k));
      FR(x + w, yy, run, 3, A(k));
    }
    stripes(x - 260, y + 12, 220, h - 24, inv ? '#000' : A(k), 16, 0);
    stripes(x + w + 40, y + 12, 220, h - 24, inv ? '#000' : A(k), 16, 0);
    put(
      chip(['band', st, !!inv, w.toFixed(0), h.toFixed(0)].join('|'), w, h, () => bandFace(st, !!inv, w, h)),
      x,
      y
    );
    if (st === 'lift' || g.rw < 60 || st === 'stby' || st === 'reroute' || st === 'arr') return;
    const rx = x + g.rx,
      rw = g.rw;
    if (st === 'fault' || st === 'go') {
      const sub =
        st === 'fault'
          ? `P${pad(pno.get(fault.n))} NOT IN POSITION // 転轍機 異常`
          : `${pad(Math.round(speed(lt)), 4)} km/h  ${gNow(lt).toFixed(1)} G`;
      if (st !== 'fault' || flip(lt, 6))
        T(
          sub,
          rx,
          y + h * 0.55,
          FB(
            Math.min(
              h * 0.3,
              fit('0000 km/h  0.0 G // ', z => FB(z, 800), rw, 99)
            ),
            800
          ),
          c,
          'left',
          'middle'
        );
      return;
    }
    // circuits lit, one cell each, with a hazard strip under while the route sets
    const nLit = steps.reduce((s, q) => s + q.tc.filter(tc => lt >= tc).length, 0),
      p = rw / nCirc;
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 2;
    X.beginPath();
    for (let i = 0; i < nCirc; i++)
      if (i < nLit) FR(rx + i * p + 2, y + h * 0.22, p - 4, h * 0.36, A(st === 'set' ? 'g' : 'b'));
      else X.rect(rx + i * p + 3, y + h * 0.22 + 1, p - 6, h * 0.36 - 2);
    X.stroke();
    if (st === 'setting') stripes(rx, y + h * 0.66, rw, h * 0.13, A('a'), 10, Math.floor(lt * 12) * 5);
    else T('ALL CIRCUITS CLEAR // 全回路 確保', rx, y + h * 0.74, FB(h * 0.14, 800), A('g'), 'left', 'middle');
  }

  // 発進 / LIFT-OFF: a giant plate over the board, italic on top of the board's own slant, swapping solid and
  // outlined at 2.5 Hz for its first 1.2 s and then holding solid
  function liftPlate(Lo, lt) {
    const inv = lt - tLift > 1.2 || flip(lt - tLift, 5),
      [dx, dy, dw, dh] = Lo.dia,
      w = Lo.port ? dw * 0.96 : dw * 0.98,
      h = Lo.port ? Math.min(dh * 0.4, 300) : Math.min(dh * 0.56, 320),
      cx = dx + dw / 2,
      cy = dy + dh * 0.5,
      cc = chip(['lift', inv, w.toFixed(0), h.toFixed(0)].join('|'), w, h, () => {
        const c = inv ? '#000' : A('g'),
          j = '発進',
          e = 'LIFT-OFF',
          fj = Math.min(h * 0.7, fit(j, FM, w * 0.3, 999)),
          jw = MW(j, FM(fj)),
          fe = Math.min(
            h * 0.56,
            fit(e, z => FB(z, 900), w - jw - 120, 999, 0.84)
          ),
          ew = MW(e, FB(fe, 900)) * 0.84,
          x0 = (w - jw - 40 - ew) / 2;
        FR(0, 0, w, h, inv ? A('g') : '#000');
        SR(3, 3, w - 6, h - 6, A('g'), 6);
        SR(16, 16, w - 32, h - 32, c, 3);
        TS(j, x0, h * 0.53, FM(fj), c, fj * 0.02, 'left', 'middle');
        T(e, x0 + jw + 40, h * 0.55, FB(fe, 900), c, 'left', 'middle', 0.84);
      });
    X.save();
    X.translate(cx, cy);
    X.transform(1, 0, -0.24, 1, 0, 0);
    put(cc, -w / 2, -h / 2);
    X.restore();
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
      const pl = plane(),
        Lo = layout(pl),
        lay = getLayer(pl, Lo);
      // the screen prints in from the top in six steps on twos
      const rv = Math.min(1, Math.floor(lt * 12) / 6);
      blit(lay, rv);
      if (rv < 1) return;
      onPlane(pl.M);
      const g = dgeo(Lo.dia),
        car = lt >= tLaunch ? carAt(g, lt) : null;
      // the title turns green at lift-off
      if (lt >= tLift) {
        const [hx, hy, hw, hh] = Lo.head;
        FR(hx - 2, hy - 2, hw + 4, hh + 4, '#000');
        put(
          chip('title-g|' + hw.toFixed(0), hw, hh, () => title([0, 0, hw, hh], 'g')),
          hx,
          hy
        );
      }
      // the elapsed clock beside the unit's tag
      {
        const [ux, uy, uw, uh] = Lo.unit,
          tw = Math.min(uw * 0.36, 150),
          x0 = ux + tw + 14 + uh * 1.7,
          f = Math.floor(lt * 24),
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
          ch = Math.min(uh * 0.78, (ux + uw - x0) / 4.4);
        num7(clk, x0, uy + (uh - ch) / 2, ch, A('w'), 'rgba(0,0,0,0)', 'left', dig(ch, A('w'), 'rgba(0,0,0,0)'));
      }
      drawRoute(g, lt);
      gatePanel(Lo, lt, car);
      meters(Lo.met, lt);
      info(Lo.info, lt);
      band(Lo.band, lt);
      if (lt >= tLift) liftPlate(Lo, lt);
      X.restore();
    },
  });
});
