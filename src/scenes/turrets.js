import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Weapon systems (兵装ビル 稼働状況). Not in the reference videos: an original screen in the monitors' vocabulary.
   The city's defence emplacements as a status board. A grid of numbered weapon buildings (autocannon, missile,
   howitzer, VLS), each a cell with its type, a round counter, READY / FIRING / RELOAD / OUT lamps and an ammunition
   pip bar. After STANDBY the fire order comes (撃て / FIRE) and four or five volleys go out, each in a staggered
   sequence (a ripple along the grid, its reverse, by type or at random), a battery every 2–3 anime frames; a firing
   cell takes a white cel on each shot, its counter steps down, then it reloads; a battery that runs dry goes OUT
   under red hatching. A small map beside it shows the batteries round an invented city, the target coming in on
   twos, and every shot's interception track running out to it on twos, ending in a burst (or a miss beside it).
   Totals: ROUNDS FIRED and HITS in seven segments, the lamp counts and a damage estimate that never moves off 0.0 %
   in half the showings. Ends ALL BATTERIES // CEASE FIRE (撃ち方止め) or EFFECT: NONE (目標に効果なし); ?v=cease|none
   pins it. Laid out as a side spine: the title (兵装ビル stacked, WEAPON SYSTEMS turned to run down beside it, the
   sub-title on a rail at the screen edge), the mission clock, the VOLLEY count and the fire-control state (the order
   as a big block, its Japanese stacked) run down a strip at the left edge; the grid fills the middle, the map and
   the totals stand beside it. Static parts are drawn once per size into a layer; the rest moves on twos and is drawn
   into a second layer 12 times a second.
   Everything moves on twos, so the timeline counts twos (q, 1/12 s) from the start of the scene. */
const QS = 12, // twos a second
  Q_CMD = 11; // the fire order (0.92 s)
// a two-cel swap on twos, each state held 3 twos (2 swaps a second)
const hold = d => Math.floor(d / 3) % 2 === 0;
const KN = ['一', '二', '三', '四', '五', '六'];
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

// per type: rounds a shot, shots a volley, twos between shots, reload (twos), flight (twos), stock in shots
const TYPES = {
  GUN: { en: 'AUTOCANNON', jp: '機関砲', per: 10, shots: [5, 7], si: 1, rl: [5, 7], fly: 4, stock: [30, 60] },
  MSL: { en: 'MISSILE', jp: 'ミサイル', per: 1, shots: [2, 4], si: 2, rl: [18, 25], fly: 12, stock: [5, 12] },
  HOW: { en: 'HOWITZER', jp: '榴弾砲', per: 1, shots: [2, 3], si: 3, rl: [11, 14], fly: 9, stock: [12, 24] },
  VLS: { en: 'VLS CELLS', jp: '垂直発射', per: 1, shots: [4, 4], si: 2, rl: [0, 0], fly: 14, stock: [6, 14] },
};
const LAMPS = [
  ['READY', 'g'],
  ['FIRING', 'a'],
  ['RELOAD', 'b'],
  ['OUT', 'r'],
];

function space() {
  const a = W / H,
    dw = a >= 1 ? clamp(900 * a, 900, 2000) : 900,
    dh = a >= 1 ? 900 : clamp(900 / a, 900, 1800),
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return { dw, dh, stack: a < 0.95 };
}

EV('turrets', { tv: 1.3, eoe: 1.3, rb: 1.1 }, 'battle', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    endV = pin === 'cease' || pin === 'none' ? pin : chance(0.5) ? 'cease' : 'none',
    sector = pad(ri(1, 9)),
    N = pick([12, 16, 16, 20]),
    nos = shuffle(Array.from({ length: 48 }, (_, i) => i + 1))
      .slice(0, N)
      .sort((a, b) => a - b),
    sd = rr(0, 60);

  // the batteries, round the city on the map (unit square, city centre at C)
  const C = [0.5, 0.52],
    ang0 = rr(0, TAU),
    bats = nos.map((no, i) => {
      const ty = pick(['GUN', 'GUN', 'MSL', 'MSL', 'HOW', 'VLS']),
        tp = TYPES[ty],
        a = ang0 + (i / N) * TAU + rr(-0.12, 0.12),
        r = rr(0.17, 0.36);
      return {
        no: pad(no),
        ty,
        tp,
        r0: ri(...tp.stock) * tp.per,
        mp: [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r],
        ev: [],
        tOut: Infinity,
        shots: [],
      };
    });
  // one battery already dry in some showings
  if (chance(0.35)) {
    const b = pick(bats);
    b.r0 = 0;
    b.tOut = -1;
  }
  bats.forEach(b => (b.cap = Math.max(b.r0, b.tp.stock[1] * b.tp.per)));

  // the target comes in from the edge toward the city
  const phi = rr(0, TAU),
    P0 = [C[0] + Math.cos(phi) * 0.44, C[1] + Math.sin(phi) * 0.44],
    tSpd = rr(0.011, 0.015),
    tgtAt = q => {
      const d = Math.min(0.3, (Math.max(0, q) / QS) * tSpd);
      return [P0[0] - Math.cos(phi) * d, P0[1] - Math.sin(phi) * d];
    };

  // the volleys: each battery that is ready joins (most do), in a staggered order
  const V = ri(4, 5),
    gap = ri(17, 21),
    vols = [],
    shots = [];
  bats.forEach(b => {
    b.left = b.r0;
    b.busy = 0;
  });
  for (let v = 0; v < V; v++) {
    const tv = Q_CMD + 3 + v * gap,
      mode = v === 0 ? 'ripple' : pick(['ripple', 'reverse', 'random', 'type']),
      st = pick([1, 1, 2]); // a battery every 2 or 4 anime frames
    let cand = bats.filter(b => b.left > 0 && b.busy <= tv && (v === 0 || chance(0.82)));
    if (mode === 'reverse') cand.reverse();
    else if (mode === 'random') cand = shuffle(cand);
    else if (mode === 'type') cand.sort((a, b) => a.ty.localeCompare(b.ty));
    let tl = tv;
    cand.forEach((b, j) => {
      const t0 = tv + j * st,
        ns = ri(...b.tp.shots),
        e = { t0, shots: [] };
      for (let s = 0; s < ns && b.left >= b.tp.per; s++) {
        const ts = t0 + s * b.tp.si;
        b.left -= b.tp.per;
        const hit = chance(0.84),
          sh = {
            b,
            t: ts,
            first: s === 0,
            left: b.left,
            hit,
            tImp: ts + Math.round(b.tp.fly * rr(0.9, 1.15)),
            cv: rr(-0.25, 0.25),
            mo: [rr(-1, 1), rr(-1, 1)],
          };
        e.shots.push(sh);
        b.shots.push(sh);
        shots.push(sh);
      }
      if (!e.shots.length) return;
      e.t1 = e.shots[e.shots.length - 1].t + 2;
      e.r1 = e.t1 + (b.left > 0 ? ri(...b.tp.rl) : 0);
      if (b.left <= 0) b.tOut = e.t1;
      b.busy = e.r1;
      b.ev.push(e);
      tl = Math.max(tl, e.t1);
    });
    vols.push({ tv, t1: tl, n: cand.length, mode });
  }
  const tLast = Math.max(...shots.map(s => s.tImp), Q_CMD + 24),
    tEnd = tLast + 6,
    DUR = tEnd / QS + 2.6;
  shots.sort((a, b) => a.t - b.t);

  const bstate = (b, t) => {
    if (t >= b.tOut) return 3;
    for (const e of b.ev) {
      if (t >= e.t0 && t < e.t1) return 1;
      if (t >= e.t1 && t < e.r1) return 2;
    }
    return 0;
  };
  const rounds = (b, t) => {
    let r = b.r0;
    for (const s of b.shots) if (s.t <= t) r = s.left;
    return r;
  };

  /* ---------- layout ----------
     The spine down the left edge, then the grid; the map and the totals in a column at the right (landscape), or
     the map above the grid and the totals below it (portrait). */
  function layout({ dw, dh, stack }) {
    const M = 28,
      G = 16,
      sw = stack ? clamp(dw * 0.17, 136, 170) : clamp(dw * 0.11, 150, 200),
      sp = [M, M, sw, dh - 2 * M],
      x0 = M + sw + G,
      w0 = dw - M - x0,
      top = M,
      bot = dh - M;
    let gr, mp, to;
    if (!stack) {
      const gw = (w0 - G) * 0.64,
        rx = x0 + gw + G,
        rw = x0 + w0 - rx,
        mh = (bot - top) * 0.58;
      gr = [x0, top, gw, bot - top];
      mp = [rx, top, rw, mh];
      to = [rx, top + mh + G, rw, bot - top - mh - G];
    } else {
      const mh = Math.min(w0 * 0.62, dh * 0.28),
        tH = 170;
      mp = [x0, top, w0, mh];
      to = [x0, bot - tH, w0, tH];
      gr = [x0, top + mh + G, w0, bot - tH - G - (top + mh + G)];
    }
    // the grid: the column count that brings the cells nearest a 1.8 : 1 shape
    const [gx, gy, gw, gh] = gr;
    let best = null;
    for (let c = 1; c <= 8; c++) {
      const rows = Math.ceil(N / c),
        cw = gw / c,
        ch = gh / rows,
        sc = Math.abs(Math.log(cw / ch / 1.8));
      if (!best || sc < best.sc) best = { sc, c, rows, cw, ch };
    }
    const cells = [];
    for (let i = 0; i < best.c * best.rows; i++)
      cells.push([gx + (i % best.c) * best.cw, gy + Math.floor(i / best.c) * best.ch, best.cw, best.ch]);
    return { sp, gr, mp, to, cells, stack };
  }

  /* ---------- layers ---------- */
  const stat = { c: document.createElement('canvas'), k: '' },
    dyn = { c: document.createElement('canvas'), k: '' };
  function paintLayer(ly, key, fn) {
    const c = X.canvas;
    if (ly.c.width !== c.width || ly.c.height !== c.height) {
      ly.c.width = c.width;
      ly.c.height = c.height;
      ly.k = '';
    }
    if (ly.k !== key) {
      const g = ly.c.getContext('2d'),
        back = retarget(g, W, H);
      try {
        // no clear: both layers start with an opaque full-frame fill or copy
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        fn();
      } finally {
        back();
      }
      ly.k = key;
    }
    return ly.c;
  }

  /* ---------- cells ---------- */
  // a cell's parts, from its box (inset by a gap)
  const cellGeo = ([x0, y0, w0, h0]) => {
    const g = Math.min(10, w0 * 0.05),
      x = x0 + g / 2,
      y = y0 + g / 2,
      w = w0 - g,
      h = h0 - g,
      p = Math.min(w, h * 1.8) * 0.045,
      lw = (w - p * 2 - 3 * 4) / 4,
      lh = h * 0.2,
      ly = y + h * 0.47;
    return { x, y, w, h, p, lw, lh, ly, lf: Math.min(lh * 0.56, lw / 3.7), py: y + h * 0.78, ph: h * 0.12 };
  };
  const lampX = (cg, i) => cg.x + cg.p + i * (cg.lw + 4);
  const NP = 12;
  function cellStatic(b, box) {
    const cg = cellGeo(box),
      { x, y, w, h, p } = cg,
      hh = h * 0.4;
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.75), 2);
    // number and type
    const nf = FB(hh * 0.72, 900);
    T('No.', x + p, y + hh * 0.36, FB(hh * 0.26, 800), A('a'), 'left', 'middle');
    T(b.no, x + p, y + hh * 0.78, nf, A('a'), 'left', 'middle', 0.9);
    const nw = MW(b.no, nf) * 0.9 + p * 1.2,
      tw = w * 0.5 - nw;
    if (tw > 20) {
      TS(
        b.tp.jp,
        x + p + nw,
        y + hh * 0.42,
        FM(Math.min(hh * 0.34, tw / b.tp.jp.length)),
        A('a'),
        0.4,
        'left',
        'middle'
      );
      T(
        b.tp.en,
        x + p + nw,
        y + hh * 0.8,
        FC(Math.min(hh * 0.24, tw / (b.tp.en.length * 0.5)), 700),
        A('a', 0.8),
        'left',
        'middle'
      );
    }
    // the lamps, dim
    LAMPS.forEach(([s], i) => {
      const lx = lampX(cg, i);
      SR(lx + 0.5, cg.ly + 0.5, cg.lw - 1, cg.lh - 1, A('a', 0.4), 1.5);
      T(s, lx + cg.lw / 2, cg.ly + cg.lh * 0.54, FB(cg.lf, 900), A('a', 0.4), 'center', 'middle', 0.86);
    });
    // the pip bar's outlines
    const pw = (w - p * 2) / NP;
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1.2;
    X.beginPath();
    for (let i = 0; i < NP; i++) X.rect(x + p + i * pw + 1, cg.py, pw - 3, cg.ph);
    X.stroke();
  }
  function spareStatic(box) {
    const { x, y, w, h } = cellGeo(box);
    stripes(x, y, w, h, A('a', 0.1), 10, 0);
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.35), 1.5);
    const s = Math.min(h * 0.16, w * 0.09);
    TS('予備', x + 10, y + 8 + s * 0.6, FM(s), A('a', 0.5), 0.4, 'left', 'middle');
    T('SPARE', x + 14 + s * 2.2, y + 8 + s * 0.64, FB(s * 0.78, 800), A('a', 0.5), 'left', 'middle');
  }
  function cellDyn(b, box, q) {
    const cg = cellGeo(box),
      { x, y, w, h, p } = cg,
      hh = h * 0.4,
      st = bstate(b, q),
      r = rounds(b, q),
      // a white cel on the first shot of each volley (only then: many cells flashing on every shot is too much)
      shot = b.shots.some(s => s.first && s.t === q);
    // firing: a heavy frame
    if (st === 1) {
      SR(x + 1.5, y + 1.5, w - 3, h - 3, shot ? A('w') : A('a'), 4);
      if (shot) FR(x + 4, y + 4, w - 8, h * 0.4 - 4, A('w', 0.9));
    }
    if (st === 3) stripes(x + 2, y + 2, w - 4, h - 4, A('r', 0.22), 9, 0);
    // the round counter
    const ds = b.ty === 'GUN' ? pad(r, 3) : pad(r, 2),
      cc = shot && st === 1 ? '#000' : st === 3 ? A('r') : A('w');
    T(ds, x + w - p, y + hh * 0.62, FB(hh * 0.66, 900), cc, 'right', 'middle', 0.9);
    T('RDS', x + w - p, y + hh * 1.08, FB(hh * 0.2, 800), shot ? '#000' : A('a', 0.7), 'right', 'middle');
    // the lit lamp; FIRING swaps white and orange on twos
    const [s, k] = LAMPS[st],
      lx = lampX(cg, st),
      lc = st === 1 && q % 2 ? A('w') : A(k);
    FR(lx, cg.ly, cg.lw, cg.lh, lc);
    T(s, lx + cg.lw / 2, cg.ly + cg.lh * 0.54, FB(cg.lf, 900), '#000', 'center', 'middle', 0.86);
    // the pips
    const pw = (w - p * 2) / NP,
      n = Math.ceil((r / b.cap) * NP - 1e-6);
    if (n > 0) {
      X.fillStyle = st === 2 ? A('b') : n <= 2 ? A('r') : A('a');
      X.beginPath();
      for (let i = 0; i < n; i++) X.rect(x + p + i * pw + 1, cg.py, pw - 3, cg.ph);
      X.fill();
    }
  }

  /* ---------- the map ---------- */
  const mapGeo = ([x, y, w, h]) => {
    const hb = clamp(h * 0.09, 24, 38),
      mx = x + 2,
      my = y + hb + 2,
      mw = w - 4,
      mh = h - hb - 4,
      s = Math.min(mw, mh) * 1.1;
    return { x, y, w, h, hb, mx, my, mw, mh, s, ox: mx + mw / 2 - C[0] * s, oy: my + mh / 2 - C[1] * s };
  };
  const MP = (mg, [u, v]) => [mg.ox + u * mg.s, mg.oy + v * mg.s];
  // the invented city: blocks inside a ring road, sparse suburbs out to the map's edges, a lake, a river
  const blocks = [],
    subs = [],
    lake = [rr(0.38, 0.62), rr(0.38, 0.62)],
    rv = Array.from({ length: 9 }, (_, i) => [-0.9 + i * 0.35, rr(-0.06, 0.06)]),
    rvA = rr(-0.5, 0.5),
    rvY = rr(0.12, 0.2) * (chance(0.5) ? 1 : -1);
  for (let i = -26; i < 52; i++)
    for (let j = -8; j < 34; j++) {
      const u = (i + 0.5) / 26,
        v = (j + 0.5) / 26,
        d = Math.hypot(u - C[0], v - C[1]);
      if (Math.hypot(u - lake[0], v - lake[1]) < 0.07) continue;
      const n = fbm(u * 5 + sd, v * 5);
      if (d <= 0.3) {
        if (n + (0.3 - d) * 1.6 > 0.12) blocks.push([u, v, d < 0.12]);
      } else if (d > 0.34 && n > 0.28) subs.push([u, v]);
    }
  function bar([x, y, w], hh, en, jp) {
    FR(x, y, w, hh, A('a'));
    T(en, x + 10, y + hh * 0.55, fB(en, w * 0.62, hh * 0.6, 900, 0.85), '#000', 'left', 'middle', 0.85);
    TS(jp, x + w - 10, y + hh * 0.55, fM(jp, w * 0.3, hh * 0.68), '#000', 0.6, 'right', 'middle');
  }
  function mapStatic(r) {
    const mg = mapGeo(r),
      { x, y, w, h, s } = mg;
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
    bar(r, mg.hb, 'INTERCEPT MAP', '迎撃図');
    X.save();
    X.beginPath();
    X.rect(mg.mx, mg.my, mg.mw, mg.mh);
    X.clip();
    // grid
    X.strokeStyle = A('a', 0.16);
    X.lineWidth = 1;
    X.beginPath();
    for (let gx = mg.ox - Math.ceil((mg.ox - mg.mx) / (s / 10)) * (s / 10); gx < mg.mx + mg.mw; gx += s / 10) {
      X.moveTo(gx, mg.my);
      X.lineTo(gx, mg.my + mg.mh);
    }
    for (let gy = mg.oy - Math.ceil((mg.oy - mg.my) / (s / 10)) * (s / 10); gy < mg.my + mg.mh; gy += s / 10) {
      X.moveTo(mg.mx, gy);
      X.lineTo(mg.mx + mg.mw, gy);
    }
    X.stroke();
    // the lake and the ring road
    const [lx, ly] = MP(mg, lake);
    X.fillStyle = A('c', 0.45);
    X.beginPath();
    X.ellipse(lx, ly, s * 0.06, s * 0.045, 0.4, 0, TAU);
    X.fill();
    const [cx, cy] = MP(mg, C);
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 2;
    X.beginPath();
    X.arc(cx, cy, s * 0.31, 0, TAU);
    X.stroke();
    X.strokeStyle = A('a', 0.3);
    X.beginPath();
    X.arc(cx, cy, s * 0.13, 0, TAU);
    X.stroke();
    // the river, then the blocks
    X.strokeStyle = A('c', 0.4);
    X.lineWidth = Math.max(3, s * 0.014);
    X.lineJoin = 'round';
    X.beginPath();
    rv.forEach(([u, dv], i) => {
      const [px, py] = MP(mg, [
        C[0] + u * Math.cos(rvA) - (rvY + dv) * Math.sin(rvA),
        C[1] + u * Math.sin(rvA) + (rvY + dv) * Math.cos(rvA),
      ]);
      i ? X.lineTo(px, py) : X.moveTo(px, py);
    });
    X.stroke();
    const q = s / 26;
    X.fillStyle = A('a', 0.12);
    X.beginPath();
    for (const [u, v] of subs) {
      const [bx, by] = MP(mg, [u, v]);
      X.rect(bx - q * 0.32, by - q * 0.32, q * 0.64, q * 0.64);
    }
    X.fill();
    X.fillStyle = A('a', 0.22);
    X.beginPath();
    for (const [u, v, core] of blocks) {
      if (core) continue;
      const [bx, by] = MP(mg, [u, v]);
      X.rect(bx - q * 0.4, by - q * 0.4, q * 0.8, q * 0.8);
    }
    X.fill();
    X.fillStyle = A('a', 0.42);
    X.beginPath();
    for (const [u, v, core] of blocks) {
      if (!core) continue;
      const [bx, by] = MP(mg, [u, v]);
      X.rect(bx - q * 0.4, by - q * 0.4, q * 0.8, q * 0.8);
    }
    X.fill();
    // the target's expected track
    const [ax, ay] = MP(mg, P0),
      [ex, ey] = MP(mg, [C[0] + Math.cos(phi) * 0.13, C[1] + Math.sin(phi) * 0.13]);
    X.setLineDash([s * 0.012, s * 0.012]);
    X.strokeStyle = A('r', 0.5);
    X.lineWidth = 1.5;
    L(ax, ay, ex, ey);
    X.setLineDash([]);
    // batteries
    const bs = s * 0.022,
      bf = FB(s * 0.03, 800);
    for (const b of bats) {
      const [bx, by] = MP(mg, b.mp);
      SR(bx - bs / 2, by - bs / 2, bs, bs, A('a'), 1.5);
      T(b.no, bx, by + bs * 0.6, bf, A('a', 0.85), 'center', 'top');
    }
    X.restore();
    T('N', x + w - 14, mg.my + 18, FB(14, 900), A('a', 0.8), 'center', 'middle');
    T(`SECTOR ${sector} // 1 : 50,000`, mg.mx + 8, mg.my + mg.mh - 8, FC(13, 700), A('a', 0.7), 'left', 'bottom');
  }
  function mapDyn(r, q) {
    const mg = mapGeo(r),
      s = mg.s;
    X.save();
    X.beginPath();
    X.rect(mg.mx, mg.my, mg.mw, mg.mh);
    X.clip();
    // battery squares: filled while firing (white on a shot), crossed out when dry
    const bs = s * 0.022;
    for (const b of bats) {
      const st = bstate(b, q),
        [bx, by] = MP(mg, b.mp);
      if (st === 1) FR(bx - bs / 2, by - bs / 2, bs, bs, b.shots.some(x => x.t === q) ? A('w') : A('a'));
      else if (st === 2) FR(bx - bs / 2, by - bs / 2, bs, bs, A('b', 0.8));
      else if (st === 3) {
        X.strokeStyle = A('r');
        X.lineWidth = 2;
        L(bx - bs * 0.7, by - bs * 0.7, bx + bs * 0.7, by + bs * 0.7);
        L(bx - bs * 0.7, by + bs * 0.7, bx + bs * 0.7, by - bs * 0.7);
      }
    }
    // the target
    const [tx, ty] = MP(mg, tgtAt(q)),
      td = s * 0.035;
    X.fillStyle = A('r');
    X.beginPath();
    X.moveTo(tx, ty - td);
    X.lineTo(tx + td, ty);
    X.lineTo(tx, ty + td);
    X.lineTo(tx - td, ty);
    X.closePath();
    X.fill();
    // the shots in flight: a track from the battery, its head stepping on twos; then a burst
    X.lineWidth = 1.5;
    for (const sh of shots) {
      if (sh.t > q) break;
      const age = q - sh.tImp;
      if (age > 6) continue;
      const [bx, by] = MP(mg, sh.b.mp),
        imp = tgtAt(sh.tImp),
        [ix, iy] = MP(mg, sh.hit ? imp : [imp[0] + sh.mo[0] * 0.05, imp[1] + sh.mo[1] * 0.05]),
        f = clamp((q - sh.t) / (sh.tImp - sh.t), 0, 1),
        // missiles bow out a little
        bow = sh.b.ty === 'MSL' || sh.b.ty === 'VLS' ? sh.cv : 0,
        mx = (bx + ix) / 2 - (iy - by) * bow,
        my = (by + iy) / 2 + (ix - bx) * bow,
        P = u => [
          (1 - u) ** 2 * bx + 2 * (1 - u) * u * mx + u * u * ix,
          (1 - u) ** 2 * by + 2 * (1 - u) * u * my + u * u * iy,
        ];
      X.strokeStyle = age > 0 ? A('a', 0.35) : sh.b.ty === 'GUN' ? A('b', 0.9) : A('w', 0.85);
      X.beginPath();
      X.moveTo(bx, by);
      const n = bow ? 6 : 1;
      for (let i = 1; i <= n; i++) X.lineTo(...P((f * i) / n));
      X.stroke();
      if (age < 0) {
        const [hx, hy] = P(f);
        FR(hx - 2.5, hy - 2.5, 5, 5, A('w'));
      } else {
        // the burst: three drawings on twos, shrinking
        const k = age;
        if (k < 3) {
          const rs = s * (sh.hit ? 0.05 : 0.03) * [1, 0.7, 0.4][k];
          X.strokeStyle = sh.hit ? A('w') : A('a');
          X.lineWidth = 2;
          X.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU + sh.cv;
            X.moveTo(ix + Math.cos(a) * rs * 0.3, iy + Math.sin(a) * rs * 0.3);
            X.lineTo(ix + Math.cos(a) * rs, iy + Math.sin(a) * rs);
          }
          X.stroke();
          X.lineWidth = 1.5;
        }
      }
    }
    X.restore();
    // the target's label, outside the clip so it is never cut
    const lf = s * 0.06,
      side = tx > mg.mx + mg.mw / 2 ? -1 : 1,
      al = side > 0 ? 'left' : 'right';
    TS('目標', tx + side * td * 1.6, ty - td * 0.7, FM(lf), A('r'), 0.6, al, 'middle');
    T('TARGET', tx + side * td * 1.6, ty + td * 0.75, FB(lf * 0.5, 900), A('r'), al, 'middle');
  }

  /* ---------- the spine ---------- */
  // the rail (the sub-title turned to run down the screen edge), then a column: the title block, the mission clock,
  // the VOLLEY count, the fire-control state
  function spineGeo([x, y, w, h], stack) {
    const rw = Math.round(w * 0.2),
      cx = x + rw + 8,
      cw = w - rw - 8,
      g = 14,
      kb = h * (stack ? 0.27 : 0.33),
      ck = h * (stack ? 0.045 : 0.065),
      vb = h * (stack ? 0.13 : 0.17),
      yc = y + kb + g,
      yv = yc + ck + g,
      ys = yv + vb + g;
    return { rw, cx, cw, kb, yk: y, yc, ck, yv, vb, ys, sh: y + h - ys, hs: clamp(h * 0.085, 50, 76) };
  }
  function spineStatic(r, stack) {
    const [x, y, , h] = r,
      k = spineGeo(r, stack),
      sub = `URBAN DEFENCE // INTERCEPT BATTERIES // SECTOR ${sector} // 兵装ビル稼働状況`;
    FR(x, y, 2, h, A('a', 0.7));
    FR(x + k.rw - 2, y, 2, h, A('a', 0.7));
    X.save();
    X.translate(x + k.rw / 2, y + 12);
    X.rotate(Math.PI / 2);
    T(sub, 0, 0, fC(sub, h - 24, k.rw * 0.62), A('a', 0.9), 'left', 'middle');
    X.restore();
    // the title block: 兵装ビル stacked, WEAPON SYSTEMS turned to run down beside it
    FR(k.cx, k.yk, k.cw, k.kb, A('a'));
    const J = [...'兵装ビル'],
      cs = Math.min(k.cw * 0.56, (k.kb * 0.86) / J.length),
      jx = k.cx + k.cw * 0.36,
      jy = k.yk + (k.kb - cs * J.length) / 2;
    J.forEach((c, i) => TI(c, jx, jy + cs * (i + 0.5), FM(cs), '#000', 'center', 'middle', 1, cs * 0.03));
    X.save();
    X.translate(k.cx + k.cw * 0.8, k.yk + k.kb * 0.05);
    X.rotate(Math.PI / 2);
    T('WEAPON SYSTEMS', 0, 0, fB('WEAPON SYSTEMS', k.kb * 0.9, k.cw * 0.28, 900, 0.86), '#000', 'left', 'middle', 0.86);
    X.restore();
    // the state block's heading strip: FIRE CONTROL over 射撃管制
    FR(k.cx, k.ys, k.cw, k.hs, A('a'));
    T(
      'FIRE CONTROL',
      k.cx + 8,
      k.ys + k.hs * 0.3,
      fB('FIRE CONTROL', k.cw - 16, k.hs * 0.36, 900, 0.86),
      '#000',
      'left',
      'middle',
      0.86
    );
    TS('射撃管制', k.cx + 8, k.ys + k.hs * 0.72, fM('射撃管制', k.cw - 16, k.hs * 0.38), '#000', 0.4, 'left', 'middle');
  }
  function spineDyn(r, q, stack) {
    const k = spineGeo(r, stack),
      { cx, cw } = k;
    // the mission clock
    const f = q * 2,
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      ch = Math.min(k.ck * 0.8, (cw * 0.96) / 4.75);
    seven(clk, cx + cw / 2, k.yc + (k.ck - ch) / 2, ch, A('w'), 'rgba(0,0,0,0)', 'center');
    // the VOLLEY count: red while the batteries are firing
    const vi = vols.filter(v => q >= v.tv).length,
      on = q >= Q_CMD && q < tEnd,
      ink = on ? '#000' : A('a'),
      { yv, vb } = k;
    if (on) FR(cx, yv, cw, vb, A('r'));
    else SR(cx + 1.5, yv + 1.5, cw - 3, vb - 3, A('a'), 3);
    const lab = q < Q_CMD ? 'STANDBY' : q >= tEnd ? 'COMPLETE' : 'VOLLEY';
    TI(lab, cx + 10, yv + vb * 0.17, fB(lab, cw * 0.56, vb * 0.15, 900, 0.86), ink, 'left', 'middle', 0.86);
    TI('斉射', cx + cw - 10, yv + vb * 0.18, fM('斉射', cw * 0.22, vb * 0.14), ink, 'right', 'middle', 1, 0.4);
    const dh = Math.min(vb * 0.56, (cw * 0.62) / 1.18);
    seven(
      q < Q_CMD ? '00' : pad(Math.max(1, vi)),
      cx + 12,
      yv + vb * 0.34,
      dh,
      ink,
      on ? 'rgba(0,0,0,0)' : A('a', 0.08)
    );
    TI('/' + pad(V), cx + cw - 10, yv + vb * 0.9, FB(Math.min(vb * 0.2, cw * 0.14), 900), ink, 'right', 'alphabetic');
    // the fire-control state: the order as a big block (solid or outlined, swapping 2 a second as it comes in),
    // its Japanese stacked down the block and the English under it
    let e, j, kk, solid;
    if (q >= tEnd) {
      const sw = q - tEnd > 14 || hold(q - tEnd);
      if (endV === 'cease') [e, j, kk, solid] = ['ALL BATTERIES // CEASE FIRE', '撃ち方止め', 'g', sw];
      else [e, j, kk, solid] = ['EFFECT: NONE', '目標に効果なし', 'r', sw];
    } else if (q >= Q_CMD && q < Q_CMD + 14) [e, j, kk, solid] = ['FIRE', '撃て', 'a', hold(q - Q_CMD)];
    else if (q >= Q_CMD)
      [e, j, kk, solid] = [`VOLLEY ${pad(Math.max(1, vi))}`, `第${KN[Math.max(0, vi - 1)]}斉射`, 'a', false];
    else [e, j, kk, solid] = ['STANDBY', '射撃準備', 'a', false];
    const by = k.ys + k.hs + 8,
      bh = k.sh - k.hs - 8,
      c = solid ? '#000' : A(kk);
    if (solid) FR(cx, by, cw, bh, A(kk));
    SR(cx + 1.5, by + 1.5, cw - 3, bh - 3, A(kk), 3);
    SR(cx + 8, by + 8, cw - 16, bh - 16, c, 2);
    const ch2 = [...j],
      en = e.split(' // '),
      ez = Math.min(bh * 0.09, cw * 0.2),
      jh = bh * 0.86 - en.length * ez * 1.25,
      cs = Math.min(cw * 0.6, (jh - bh * 0.08) / ch2.length),
      jy = by + bh * 0.06 + (jh - bh * 0.06 - cs * ch2.length) / 2;
    ch2.forEach((t, i) => TI(t, cx + cw / 2, jy + cs * (i + 0.5), FM(cs), c, 'center', 'middle', 1, cs * 0.02));
    en.forEach((t, i) =>
      TI(t, cx + cw / 2, by + jh + ez * (i + 0.6) * 1.25, fB(t, cw - 28, ez, 900, 0.86), c, 'center', 'middle', 0.86)
    );
    // between the volleys and before the order: a stepping bar along the foot of the block
    if (!solid && q < tEnd) {
      const p = (q % 24) / 24;
      FR(cx + 14 + (cw - 28) * p * (11 / 12), by + bh - 18, (cw - 28) / 12, 4, A(kk));
    }
  }

  const toGeo = ([x, y, w, h]) => {
    const hb = clamp(h * 0.16, 24, 38);
    return { x, y, w, h, hb, iy: y + hb + 8, ih: h - hb - 14 };
  };
  function totStatic(r) {
    const tg = toGeo(r);
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A('a', 0.8), 2);
    bar(r, tg.hb, 'FIRE CONTROL // TOTALS', '射撃集計');
  }
  function totDyn(r, q) {
    const { x, w, iy, ih } = toGeo(r),
      fired = shots.reduce((a, s) => a + (s.t <= q ? s.b.tp.per : 0), 0),
      hits = shots.reduce((a, s) => a + (s.hit && s.tImp <= q ? 1 : 0), 0),
      landed = shots.filter(s => s.tImp <= q).length,
      // the seven-segment readouts, side by side over the top 58 %
      sh = Math.min(ih * 0.36, (w * 0.5 - 30) / 3.8),
      lf = Math.min(ih * 0.11, 17),
      y1 = iy + lf * 1.3;
    // each label with its Japanese at the right of its half, when there is room for both
    const lab = (en, jp, x0, x1) => {
      const f = FB(lf, 900);
      T(en, x0, iy + lf * 0.6, f, A('a'), 'left', 'middle', 0.86);
      if (MW(en, f) * 0.86 + MW(jp, FM(lf)) + 16 < x1 - x0)
        T(jp, x1, iy + lf * 0.6, FM(lf), A('a', 0.85), 'right', 'middle');
    };
    lab('ROUNDS FIRED', '発射弾数', x + 14, x + w * 0.5 - 14);
    seven(pad(fired, 5), x + 14, y1, sh, A('w'), A('a', 0.08));
    lab('HITS', '命中', x + w * 0.5 + 14, x + w - 14);
    seven(pad(hits, 3), x + w * 0.5 + 14, y1, sh, A('w'), A('a', 0.08));
    const rate = landed ? ((hits / landed) * 100).toFixed(1) + ' %' : '--.- %';
    T(rate, x + w - 14, y1 + sh, FT(lf * 1.1), A('a'), 'right', 'bottom');
    // the lamp counts and the damage estimate
    const y2 = y1 + sh + lf * 0.9,
      cnt = [0, 0, 0, 0];
    for (const b of bats) cnt[bstate(b, q)]++;
    const cw = (w - 28) / 4,
      ch2 = Math.min(lf * 1.7, iy + ih - y2 - lf * 2);
    if (ch2 > 8)
      LAMPS.forEach(([s, k], i) => {
        const cx = x + 14 + i * cw;
        FR(cx, y2, cw - 8, ch2, A(k, cnt[i] ? 1 : 0.2));
        T(
          s + ' ' + pad(cnt[i]),
          cx + 8,
          y2 + ch2 / 2,
          FB(Math.min(ch2 * 0.56, (cw - 20) / 5.2), 900),
          '#000',
          'left',
          'middle',
          0.86
        );
      });
    const y3 = y2 + Math.max(ch2, 0) + lf * 1.1,
      dmg = !hits ? '---' : endV === 'none' ? '0.0 %' : (Math.min(hits, 60) * 0.12).toFixed(1) + ' %',
      bad = hits && endV === 'none';
    if (y3 < iy + ih) {
      T('DAMAGE EST. // 損害評価', x + 14, y3, FB(lf, 900), A('a'), 'left', 'middle', 0.86);
      const dc = bad && q >= tEnd - 14 && !hold(q) ? A('w') : bad ? A('r') : A('w');
      T(dmg + (bad ? '  NO EFFECT' : ''), x + w - 14, y3, FT(lf * 1.15), dc, 'right', 'middle');
    }
  }
  function drawStatic() {
    FR(0, 0, W, H, '#000');
    const sp = space(),
      g = layout(sp);
    spineStatic(g.sp, g.stack);
    g.cells.forEach((c, i) => (i < N ? cellStatic(bats[i], c) : spareStatic(c)));
    mapStatic(g.mp);
    totStatic(g.to);
    X.restore();
  }
  function drawDyn(q) {
    X.drawImage(stat.c, 0, 0, W, H);
    const sp = space(),
      g = layout(sp);
    spineDyn(g.sp, q, g.stack);
    for (let i = 0; i < N; i++) cellDyn(bats[i], g.cells[i], q);
    mapDyn(g.mp, q);
    totDyn(g.to, q);
    X.restore();
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = Math.floor(lt * QS + 1e-6);
      once('in', true, () => sfx('stat'));
      once('cmd', q >= Q_CMD, () => sfx('alarm'));
      vols.forEach((v, i) => once('v' + i, q >= v.tv, () => (i ? chatS('chatter') : sfx('fire'))));
      for (const s of shots) {
        if (s.t > q) break;
        once('s' + s.t + '/' + s.b.no, true, () => chatS('relay'));
      }
      for (const b of bats) once('o' + b.no, q >= b.tOut && b.tOut > 0, () => chatS('tick'));
      once('end', q >= tEnd, () => sfx(endV === 'none' ? 'ng' : 'ok'));
      const c = X.canvas,
        base = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      paintLayer(stat, base, drawStatic);
      X.drawImage(
        paintLayer(dyn, base + '/' + q, () => drawDyn(q)),
        0,
        0,
        W,
        H
      );
    },
  });
});
