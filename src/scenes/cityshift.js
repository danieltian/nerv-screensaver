import { H, VM, W, X, retarget, zoomed } from '../core/canvas.js';
import { viewKey } from '../core/layer.js';
import { chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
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
  rnd = t => Math.round(t * 24) * AF, // onto the anime-frame grid
  GC = 9, // block columns: three sectors of three
  GR = 6, // block rows: two sectors of three
  LET = 'ABCDEF',
  HM = 240; // the tallest building, m

/* The board's plane: 900 units on its short side, the long side following the window's shape (clamped), so the
   board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. */
function planeDims() {
  const a = W / H,
    port = a < 1;
  return [port ? 900 : clamp(900 * a, 1200, 1900), port ? clamp(900 / a, 1100, 2000) : 900, port];
}
// the flat board: an offscreen canvas holding the plane at kp px a unit (from its pixel ox, oy: pose), drawn into
// with X, W and H pointing at it
function onPlane(o, fn) {
  const g = o.c.getContext('2d'),
    m = [o.kp, 0, 0, o.kp, -o.ox, -o.oy],
    back = retarget(g, o.dw, o.dh, m);
  try {
    g.setTransform(...m);
    fn();
  } finally {
    back();
  }
}
// map the unit square onto a screen quad (a projective map): the plane seen in perspective
function homog(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q,
    dx1 = x1 - x2,
    dx2 = x3 - x2,
    dy1 = y1 - y2,
    dy2 = y3 - y2,
    sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3,
    den = dx1 * dy2 - dx2 * dy1,
    g = (sx * dy2 - dx2 * sy) / den,
    h = (dx1 * sy - sx * dy1) / den,
    a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    d = y1 - y0 + g * y1,
    e = y3 - y0 + h * y3;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

// a device-pixel copy of one part of the layer being drawn (r, in design units): the layer's pixels there, with fn
// drawn over them. put() lays it back exactly where it came from. Only the part on the layer is kept (in a close-up
// the layer holds part of the board, magnified).
function region(r, fn) {
  const m = X.getTransform(),
    x0 = Math.max(0, Math.floor(m.a * r[0] + m.e)),
    y0 = Math.max(0, Math.floor(m.d * r[1] + m.f)),
    c = document.createElement('canvas');
  c.width = Math.max(1, Math.min(X.canvas.width, Math.ceil(m.a * (r[0] + r[2]) + m.e)) - x0);
  c.height = Math.max(1, Math.min(X.canvas.height, Math.ceil(m.d * (r[1] + r[3]) + m.f)) - y0);
  const g = c.getContext('2d');
  g.drawImage(X.canvas, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  const back = retarget(g, W, H);
  try {
    g.setTransform(m.a, 0, 0, m.d, m.e - x0, m.f - y0);
    fn();
  } finally {
    back();
  }
  return { c, x0, y0 };
}
function put(q) {
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(q.c, q.x0, q.y0);
  X.restore();
}
/* City retraction (地上部収容). Not in the reference videos: an original board in the 1995 monitors' vocabulary for
   the armoured city lowering its buildings into the base. The whole board is one flat sheet (it was seen in
   perspective and rolled a few degrees, for the owner's 2026-12-11 request to vary the boards' layouts, until the
   owner asked for it straight on 2026-12-12), the block plan on a side chosen per showing:
   - across the top of the plane, the status plate: the state as a giant slanted word with its Japanese, the full
     message and marching chevrons under it, the state tag, lamp and clock at its end; under it the title line;
   - on that side, the block plan: six lettered sectors of nine numbered blocks, each block a tile with its roof
     (the height above ground in it), a ten-step height bar and a status strip;
   - on the other, an elevation along one row of the plan (the dashed X–X' line): the buildings standing on the
     ground line over their shafts, sinking into them, the armour plates closing over each one; under it the counts
     and a per-sector table.
   The arc: every building RAISED; the order comes, and sector by sector (a wave from one corner of each) the
   buildings go LOCK RELEASE (the strip two-cel on ones) → DESCEND (bar and elevation stepping down on twos, easing in
   and out) → HATCH (the plates closing in three drawings on twos) → STOWED (one white cel, then green). In about
   45 % of showings (?v=jam|clean pins it) one building on the section row sticks half-way down: JAMMED (the plate
   swapping red ↔ black at 2.5 a second), then FORCED down on ones. The board ends on STOWED / 収容完了 (ALL
   STRUCTURES STOWED). On a phone held upright the plane stands tall: the plan turns to six blocks across and nine
   down (sectors two by three) over the elevation along one of its rows and the counts; the jammed building is on
   both rows.
   Cost: the flat board is one layer at the plane's near-side resolution; its frames are drawn once a size, every
   tile, the elevation, counts, clock and plate drawn into it again only when what they show changes (at most once
   an anime frame); the elevation's scale, earth and shafts are a device-pixel copy laid back under its buildings at
   each redraw. A frame lays the layer onto the screen in vertical strips (the map that once laid it on a
   perspective quad; flat, every strip's map is the same). */
EV('cityshift', { tv: 1.3, eoe: 1.1, rb: 1.2 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    jam = pin === 'jam' || (pin !== 'clean' && chance(0.45)),
    seq = ri(1, 9),
    clk0 = ri(3, 40) * 60 + ri(0, 59), // seconds since the alert when the board comes up
    t0 = rnd(rr(0.55, 0.8)), // the first sector starts
    gap = rr(0.95, 1.12), // between sectors
    secOrd = shuffle([0, 1, 2, 3, 4, 5]),
    bl = [];
  /* Blocks: i, j on the wide plan (sectors three across, two down: 9×6); pi, pj on the tall plan a phone gets
     (sectors two across, three down: 6×9). The elevation is cut along one row of whichever plan is showing. */
  for (let j = 0; j < GR; j++)
    for (let i = 0; i < GC; i++) {
      const s = Math.floor(j / 3) * 3 + Math.floor(i / 3);
      bl.push({
        i,
        j,
        pi: (s % 2) * 3 + (i % 3),
        pj: Math.floor(s / 2) * 3 + (j % 3),
        s,
        id: `${LET[s]}-${pad((j % 3) * 3 + (i % 3) + 1)}`,
        lot: chance(0.07),
        hm: ri(6, 24) * 10,
      });
    }
  // the jam: a building in one of the middle sectors; the section rows run through it
  const mid = bl.filter(b => secOrd.indexOf(b.s) >= 1 && secOrd.indexOf(b.s) <= 3);
  let jb = jam ? pick(mid) : null;
  if (jb) jb.lot = false;
  const sr = jb ? jb.j : ri(0, GR - 1), // the wide plan's row the elevation is cut along
    srP = jb ? jb.pj : ri(0, GC - 1), // the tall plan's
    rowW = bl.filter(b => b.j === sr).sort((a, b) => a.i - b.i),
    rowT = bl.filter(b => b.pj === srP).sort((a, b) => a.pi - b.pi);
  // at most two empty lots on either section row
  for (const r of [rowW, rowT]) {
    const lots = r.filter(b => b.lot);
    while (lots.length > 2) lots.pop().lot = false;
  }
  // each sector retracts as a wave from one of its corners
  const secT = [],
    corner = Array.from({ length: 6 }, () => [pick([0, 2]), pick([0, 2])]);
  secOrd.forEach((s, k) => (secT[s] = t0 + k * gap));
  for (const b of bl) {
    if (b.lot) continue;
    const [ci, cj] = corner[b.s],
      d = (Math.abs((b.i % 3) - ci) + Math.abs((b.j % 3) - cj)) / 4;
    b.tr = rnd(secT[b.s] + d * rr(0.85, 1.15) + rr(0, 0.22)); // lock release
    b.td = b.tr + 6 * AF; // descent starts
    b.dd = rnd(rr(1.0, 1.5)); // and takes
    b.te = b.td + b.dd; // down
    b.ts = b.te + 6 * AF; // plates closed: stowed
  }
  // the jam: it sticks part-way down, then is forced down on ones
  if (jb) {
    jb.tj = rnd(jb.td + jb.dd * pick([0.42, 0.5, 0.58])); // sticks
    jb.uj = clamp(quant(jb.tj - jb.td, 12) / jb.dd, 0, 1);
    jb.tf = jb.tj + rnd(rr(1.5, 1.85)); // forced down from here
    jb.fd = rnd(Math.max(0.3, (1 - jb.uj) * jb.dd * 0.5));
    jb.te = jb.tf + jb.fd;
    jb.ts = jb.te + 6 * AF;
  }
  const B = bl.filter(b => !b.lot),
    N = B.length,
    tAll = Math.max(...B.map(b => b.ts)) + 0.3,
    secB = [0, 1, 2, 3, 4, 5].map(s => bl.filter(b => b.s === s));
  // the side the block plan takes, chosen once a showing (it was the plane's near, larger side while the board was
  // seen in perspective)
  const near = pick(['l', 'r']);

  // ---- a building at time lt: its state and how far down it is (0 raised … 1 in its shaft), stepping on twos ----
  const dsc = (b, lt) => sm(clamp(quant(lt - b.td, 12) / b.dd, 0, 1));
  function bs(b, lt) {
    if (b.lot) return { st: 'lot', f: 0 };
    if (lt < b.tr) return { st: 'up', f: 0 };
    if (lt < b.td) return { st: 'rel', f: 0 };
    if (b === jb && lt >= b.tj && lt < b.te) {
      if (lt < b.tf) return { st: 'jam', f: sm(b.uj) };
      return { st: 'frc', f: sm(b.uj + (1 - b.uj) * clamp(quant(lt - b.tf, 24) / b.fd, 0, 1)) };
    }
    if (lt < b.te) return { st: 'dn', f: dsc(b, lt) };
    if (lt < b.ts) return { st: 'hatch', f: 1, k: Math.min(3, Math.floor((lt - b.te) * 12) + 1) };
    return { st: lt < b.ts + AF ? 'white' : 'stow', f: 1 };
  }
  const SK = { lot: 'a', up: 'a', rel: 'b', dn: 'b', jam: 'r', frc: 'r', hatch: 'w', white: 'w', stow: 'g' },
    WD = {
      up: 'RAISED',
      rel: 'RELEASE',
      dn: 'DESCEND',
      jam: 'JAMMED',
      frc: 'FORCED',
      hatch: 'HATCH',
      white: 'STOWED',
      stow: 'STOWED',
    },
    moving = st => st === 'rel' || st === 'dn' || st === 'jam' || st === 'frc' || st === 'hatch';

  // ---- layout, in plane units ----
  function geo(dw, dh, port) {
    const M = 32,
      G = port ? 16 : 18,
      BH = 30,
      bw = dw - 2 * M,
      ph = port ? 206 : 150, // the status plate
      th = port ? 70 : 40, // the title line
      plate = [M, 28, bw, ph],
      ttl = [M, 28 + ph + 10, bw, th],
      y0 = 28 + ph + 10 + th + G,
      y1 = dh - 28,
      body = y1 - y0,
      // a phone held upright gets the tall plan (6×9), so its tiles are not too narrow to read
      tall = port && dh / dw > 1.6,
      nc = tall ? GR : GC,
      nr = tall ? GC : GR;
    let plan, elev, cnt;
    if (!port) {
      // the plan as wide as keeps its tiles about square, on the side chosen for it; the section and the counts in a
      // column on the other
      const pw = Math.min((bw - G) * 0.6, ((body - BH - 26) / nr) * nc + 68),
        rw = bw - pw - G,
        eh = Math.round((body - G) * 0.56),
        px = near === 'r' ? M + rw + G : M,
        sx = near === 'r' ? M : M + pw + G;
      plan = [px, y0, pw, body];
      elev = [sx, y0, rw, eh];
      cnt = [sx, y0 + eh + G, rw, body - eh - G];
    } else {
      const ph2 = Math.min(body * (tall ? 0.58 : 0.5), ((bw - 68) / nc) * nr * (tall ? 0.72 : 1.02) + BH + 36),
        rest = body - ph2 - 2 * G,
        eh = Math.round(rest * 0.58);
      plan = [M, y0, bw, ph2];
      elev = [M, y0 + ph2 + G, bw, eh];
      cnt = [M, y0 + ph2 + G + eh + G, bw, rest - eh];
    }
    const AV = 10, // the avenues between sectors
      ga = [plan[0] + 24, plan[1] + BH + 8, plan[2] - 48, plan[3] - BH - 16],
      cw = (ga[2] - (nc / 3 - 1) * AV) / nc,
      ch = (ga[3] - (nr / 3 - 1) * AV) / nr,
      cells = bl.map(b => {
        const ci = tall ? b.pi : b.i,
          cj = tall ? b.pj : b.j;
        return [ga[0] + ci * cw + Math.floor(ci / 3) * AV, ga[1] + cj * ch + Math.floor(cj / 3) * AV, cw, ch];
      });
    return {
      M,
      G,
      BH,
      dw,
      dh,
      plate,
      ttl,
      plan,
      elev,
      cnt,
      ga,
      cells,
      cw,
      ch,
      AV,
      port,
      tall,
      nc,
      nr,
      sr: tall ? srP : sr,
      row: tall ? rowT : rowW,
    };
  }
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g) {
    const { dw, dh } = g;
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    // the plane's own edge: a heavy rule, a hairline inside it, corner ticks
    SR(6, 6, dw - 12, dh - 12, A('a', 0.85), 4);
    SR(15, 15, dw - 30, dh - 30, A('a', 0.3), 1.5);
    for (const [x, y] of [
      [15, 15],
      [dw - 15, 15],
      [dw - 15, dh - 15],
      [15, dh - 15],
    ]) {
      FR(x - 12, y - 1.5, 24, 3, A('a', 0.85));
      FR(x - 1.5, y - 12, 3, 24, A('a', 0.85));
    }
    title(g);
    bar(g.plan, 'BLOCK PLAN // ARMOURED BUILDINGS', '区画配置図', g.BH);
    planStatic(g);
    bar(g.elev, "SECTION X–X' // ELEVATION", '断面図', g.BH);
    bar(g.cnt, 'STOWAGE // SECTOR STATUS', '収容状況', g.BH);
  }
  // the title line under the plate: the Japanese, the title, the sub line and a rule
  function title(g) {
    const [x, y, w, h] = g.ttl,
      j = '都市収容',
      e = 'CITY RETRACTION',
      sub = `TOKYO-3 // ARMOURED BUILDING CONTROL // STOWAGE SEQUENCE ${pad(seq)} // ${N} STRUCTURES`;
    if (!g.port) {
      const jf = FM(h * 0.86),
        jw = MW(j, jf),
        ef = FB(h * 0.86, 900),
        ew = MW(e, ef) * 0.8,
        sx = x + jw + 18 + ew + 26,
        sf = fC(sub, x + w - sx - 80, h * 0.42);
      TS(j, x, y + h * 0.52, jf, A('a'), 1, 'left', 'middle');
      T(e, x + jw + 18, y + h * 0.55, ef, A('a'), 'left', 'middle', 0.8);
      T(sub, sx, y + h * 0.6, sf, A('a', 0.85), 'left', 'middle');
      const rx = sx + MW(sub, sf) + 18;
      if (x + w - rx > 30) {
        FR(rx, y + h * 0.6 - 1, x + w - rx, 2, A('a', 0.5));
        FR(x + w - 3, y + h * 0.6 - 8, 3, 16, A('a', 0.5));
      }
    } else {
      const l1 = h * 0.58,
        jf = FM(l1 * 0.86),
        jw = MW(j, jf);
      TS(j, x, y + l1 * 0.5, jf, A('a'), 1, 'left', 'middle');
      T(e, x + jw + 16, y + l1 * 0.53, fB(e, w - jw - 16, l1 * 0.86, 900, 0.8), A('a'), 'left', 'middle', 0.8);
      T(sub, x, y + l1 + (h - l1) * 0.55, fC(sub, w, (h - l1) * 0.62), A('a', 0.85), 'left', 'middle');
    }
  }
  function planStatic(g) {
    const [px, , pw] = g.plan,
      [gx, gy] = g.ga,
      { cw, ch, AV, nc, nr } = g,
      pW = nc * cw + (nc / 3 - 1) * AV,
      pH = nr * ch + (nr / 3 - 1) * AV;
    // the avenues: a dashed centre line between the sectors
    X.strokeStyle = A('a', 0.35);
    X.lineWidth = 1.5;
    X.setLineDash([6, 5]);
    X.beginPath();
    for (let c = 3; c < nc; c += 3) {
      const x = gx + c * cw + (c / 3 - 0.5) * AV;
      X.moveTo(x, gy);
      X.lineTo(x, gy + pH);
    }
    for (let r = 3; r < nr; r += 3) {
      const y = gy + r * ch + (r / 3 - 0.5) * AV;
      X.moveTo(gx, y);
      X.lineTo(gx + pW, y);
    }
    X.stroke();
    // the section line along its row, seen in the streets between the tiles, tagged X and X' in the margins
    const sy = gy + (g.sr + 0.5) * ch + Math.floor(g.sr / 3) * AV;
    X.strokeStyle = A('w', 0.8);
    X.lineWidth = 2;
    X.setLineDash([8, 5]);
    X.beginPath();
    X.moveTo(px + 6, sy);
    X.lineTo(px + pw - 6, sy);
    X.stroke();
    X.setLineDash([]);
    const tf = FB(14, 900);
    for (const [x, s] of [
      [px + 3, 'X'],
      [px + pw - 21, "X'"],
    ]) {
      FR(x, sy - 11, 18, 22, A('w'));
      T(s, x + 9, sy + 1, tf, '#000', 'center', 'middle', 0.8);
    }
    // the empty lots: hatched, never change
    bl.forEach((b, k) => {
      if (!b.lot) return;
      const [x, y, w, h] = g.cells[k],
        gp = Math.max(2.5, Math.min(w, h) * 0.045);
      FR(x, y, w, h, '#000');
      stripes(x + gp, y + gp, w - gp * 2, h - gp * 2, A('a', 0.13), 5, 0);
      SR(x + gp + 0.5, y + gp + 0.5, w - gp * 2 - 1, h - gp * 2 - 1, A('a', 0.35), 1);
      T('LOT', x + w / 2, y + h / 2, fB('LOT', w * 0.5, h * 0.2), A('a', 0.45), 'center', 'middle');
    });
  }

  /* ---------- one block's tile (into the board) ---------- */
  function cellGeo(g) {
    const gp = Math.max(2.5, Math.min(g.cw, g.ch) * 0.045),
      w = g.cw - gp * 2,
      h = g.ch - gp * 2,
      pd = Math.min(w, h) * 0.08,
      bw = Math.max(5, w * 0.12),
      my = h * 0.27,
      mh = h * 0.46,
      fa = w - pd * 3 - bw, // room left of the bar
      fs = Math.min(mh, fa),
      gy = h * 0.77,
      gh = h - gy - pd * 0.7,
      ww = (w - pd * 1.2) * 0.86,
      ws = Math.min(...Object.values(WD).map(s => fit(s, z => FB(z, 900), ww, gh * 0.78, 0.85)));
    return {
      gp,
      w,
      h,
      pd,
      lw: Math.max(1.5, w * 0.022),
      iy: h * 0.14,
      idf: fB('C-00', w - pd * 2, h * 0.2, 900, 0.9),
      fp: [pd + (fa - fs) / 2, my + (mh - fs) / 2, fs],
      nf: fB('000', fs * 0.78, fs * 0.5, 900, 0.9),
      bar: [w - pd - bw, my, bw, mh],
      gs: [pd * 0.6, gy, w - pd * 1.2, gh],
      wf: FB(ws, 900),
    };
  }
  const stripSolid = (st, lt) =>
    st === 'stow' || st === 'frc' || (st === 'rel' && flip(lt, 12)) || (st === 'jam' && flip(lt, 6));
  function cell(b, s, r, q, lt) {
    FR(r[0], r[1], r[2], r[3], '#000');
    const x = r[0] + q.gp,
      y = r[1] + q.gp,
      { w, h, pd } = q,
      st = s.st,
      k = SK[st];
    if (st === 'white') {
      FR(x, y, w, h, A('w'));
      return;
    }
    const col = A(k),
      up = st === 'up';
    SR(x + q.lw / 2, y + q.lw / 2, w - q.lw, h - q.lw, up ? A('a', 0.55) : col, q.lw);
    T(b.id, x + pd, y + q.iy, q.idf, st === 'stow' ? A('g') : A('w', 0.92), 'left', 'middle', 0.9);
    // the roof, seen from above: solid while it stands, an outline going down, the closed plates once stowed
    const [fx, fy, fs] = q.fp,
      hn = pad(Math.round(b.hm * (1 - s.f)), 3),
      cx = x + fx + fs / 2,
      cy = y + fy + fs / 2;
    if (st === 'stow' || st === 'hatch') {
      stripes(x + fx, y + fy, fs, fs, A(k, 0.3), Math.max(2.5, fs * 0.1), 0);
      SR(x + fx + 1, y + fy + 1, fs - 2, fs - 2, col, 2);
      FR(cx - 1, y + fy, 2, fs, col);
    } else if (up || st === 'rel' || st === 'jam') {
      FR(x + fx, y + fy, fs, fs, col);
      T(hn, cx, cy + fs * 0.03, q.nf, '#000', 'center', 'middle', 0.9);
    } else {
      SR(x + fx + 1, y + fy + 1, fs - 2, fs - 2, col, 2);
      T(hn, cx, cy + fs * 0.03, q.nf, col, 'center', 'middle', 0.9);
    }
    // the height bar: ten steps, bottom up
    const [bx, by, bw, bh] = q.bar,
      sg = bh / 10,
      n = Math.ceil((1 - s.f) * 10 - 1e-6);
    for (let i = 0; i < 10; i++) {
      const yy = y + by + bh - (i + 1) * sg + 1;
      if (i < n) FR(x + bx, yy, bw, sg - 2, up ? A('a') : col);
      else SR(x + bx + 0.5, yy + 0.5, bw - 1, sg - 3, A('a', 0.3), 1);
    }
    // the status strip
    const [gx, gy, gw, gh] = q.gs,
      sol = stripSolid(st, lt);
    if (sol) FR(x + gx, y + gy, gw, gh, col);
    else SR(x + gx + 1, y + gy + 1, gw - 2, gh - 2, up ? A('a', 0.6) : col, Math.max(1.5, gh * 0.08));
    T(
      WD[st],
      x + gx + gw / 2,
      y + gy + gh * 0.54,
      q.wf,
      sol ? '#000' : up ? A('a', 0.8) : col,
      'center',
      'middle',
      0.85
    );
  }

  /* ---------- the elevation along the section row (redrawn whole when it changes) ---------- */
  function elevGeo(g) {
    const [x, y, w, h] = g.elev,
      ax = x + 60,
      ay = y + g.BH + 8,
      aw = w - 60 - 16,
      ah = h - g.BH - 14,
      tagH = clamp(ah * 0.1, 14, 26),
      labH = clamp(ah * 0.08, 12, 22),
      Hm = (ah - tagH - labH - 12) / 2,
      yg = ay + tagH + 4 + Hm,
      slot = aw / g.row.length;
    return {
      x,
      y,
      w,
      h,
      ax,
      ay,
      aw,
      ah,
      tagH,
      labH,
      Hm,
      yg,
      yb: yg + Hm + 5,
      slot,
      bw: slot * (slot > 90 ? 0.42 : 0.56),
      sw: slot * (slot > 90 ? 0.42 : 0.56) + 6,
      tf: fB('000', slot * 0.62, tagH * 0.85, 900, 0.9),
      lf: fB('C-00', slot * 0.86, labH * 0.85, 900, 0.9),
      rf: FB(clamp(ah * 0.05, 9, 15), 800),
      jf: fB('JAMMED', slot * 1.3, 16, 900, 0.85),
    };
  }
  // what of the elevation never changes: the scale, the earth and its shafts, the labels (copied in at each redraw)
  function elevStatic(g, e) {
    FR(e.x + 3, e.y + g.BH + 2, e.w - 6, e.h - g.BH - 5, '#000');
    // the height scale, m
    const rx = e.ax - 14,
      ym = m => e.yg - (m / HM) * e.Hm;
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(rx, ym(HM));
    X.lineTo(rx, e.yb);
    for (let m = -240; m <= HM; m += 20) {
      const yy = ym(m),
        mj = m % 100 === 0;
      X.moveTo(rx - (mj ? 9 : 4), yy);
      X.lineTo(rx, yy);
    }
    X.stroke();
    for (const m of [200, 100, 0, -100, -200])
      T(m === 0 ? 'GL' : (m > 0 ? '+' : '') + m, rx - 12, ym(m), e.rf, A('a', 0.85), 'right', 'middle');
    // the earth, hatched, the shafts cut in it; the ground line; the base's ceiling under it
    stripes(e.ax - 6, e.yg, e.aw + 12, e.yb - e.yg, A('a', 0.13), 5, 0);
    FR(e.ax - 6, e.yg - 1.5, e.aw + 12, 3, A('w', 0.85));
    FR(e.ax - 6, e.yb, e.aw + 12, 3, A('c'));
    X.strokeStyle = A('a', 0.65);
    X.lineWidth = 1.5;
    X.beginPath();
    g.row.forEach((b, i) => {
      if (b.lot) return;
      const sx = e.ax + (i + 0.5) * e.slot - e.sw / 2;
      FR(sx, e.yg + 1.5, e.sw, e.yb - e.yg - 1.5, '#000');
      X.moveTo(sx, e.yg);
      X.lineTo(sx, e.yb);
      X.moveTo(sx + e.sw, e.yg);
      X.lineTo(sx + e.sw, e.yb);
    });
    X.stroke();
    g.row.forEach((b, i) => {
      const cx = e.ax + (i + 0.5) * e.slot;
      T(b.id, cx, e.yb + 5 + e.labH / 2, e.lf, b.lot ? A('a', 0.4) : A('a', 0.9), 'center', 'middle', 0.9);
      if (b.lot) T('---', cx, e.ay + e.tagH / 2, e.tf, A('a', 0.35), 'center', 'middle', 0.9);
    });
  }
  function elev(g, e, S, lt) {
    put(e.base);
    g.row.forEach((b, i) => {
      if (b.lot) return;
      const s = S[i],
        k = SK[s.st],
        cx = e.ax + (i + 0.5) * e.slot,
        my = e.ay + e.tagH / 2;
      const hb = (b.hm / HM) * e.Hm,
        jx = s.st === 'jam' ? (flip(lt, 12) ? 1.5 : -1.5) : 0,
        top = e.yg - hb + s.f * (hb + 3),
        x0 = cx - e.bw / 2 + jx,
        sx = cx - e.sw / 2,
        stowed = s.st === 'stow' || s.st === 'white';
      // the shaft mouth: open, or its two plates sliding shut
      if (s.st === 'hatch' || stowed) {
        const pw = (e.sw / 2) * (stowed ? 1 : s.k / 3),
          c = stowed ? A('g') : A('w');
        FR(sx, e.yg - 2.5, pw, 5, c);
        FR(sx + e.sw - pw, e.yg - 2.5, pw, 5, c);
      } else FR(sx + 1, e.yg - 2, e.sw - 2, 4, '#000');
      // above the ground: flat colour with dark floor bands; below it, an outline in the shaft
      const col = s.st === 'up' ? A('a') : A(k);
      if (top < e.yg - 1) {
        FR(x0, top, e.bw, e.yg - 2 - top, col);
        X.fillStyle = '#000';
        X.beginPath();
        for (let yy = top + 5; yy < e.yg - 6; yy += 8) X.rect(x0 + 3, yy, e.bw - 6, 2.5);
        X.fill();
      }
      const bt = Math.max(top, e.yg + 3),
        bb = top + hb;
      if (bb > bt + 2) SR(x0 + 1, bt, e.bw - 2, bb - bt - 1, stowed ? A('g', 0.7) : A(k, 0.6), 1.5);
      // the height above ground
      T(pad(Math.round(b.hm * (1 - s.f)), 3), cx, my, e.tf, stowed ? A('g') : col, 'center', 'middle', 0.9);
      // going down: two chevrons over the roof, stepping down on twos
      if ((s.st === 'dn' || s.st === 'frc') && top - (e.ay + e.tagH) > e.bw * 0.9) {
        const cs = e.bw * 0.22,
          ph = (Math.floor(lt * 12) % 3) / 3;
        X.fillStyle = col;
        X.beginPath();
        for (let q = 0; q < 2; q++) {
          const yy = top - cs * 3.2 + (q + ph) * cs * 1.1;
          X.moveTo(cx - cs * 1.2, yy);
          X.lineTo(cx, yy + cs * 0.8);
          X.lineTo(cx + cs * 1.2, yy);
          X.lineTo(cx + cs * 1.2, yy + cs * 0.4);
          X.lineTo(cx, yy + cs * 1.2);
          X.lineTo(cx - cs * 1.2, yy + cs * 0.4);
          X.closePath();
        }
        X.fill();
      }
      // jammed: the lock pins red on the shaft walls, a tag over the roof
      if (s.st === 'jam') {
        FR(sx - 4, e.yg + 6, 8, 8, A('r'));
        FR(sx + e.sw - 4, e.yg + 6, 8, 8, A('r'));
        const tw = e.slot * 1.4,
          th = 18,
          ty = Math.max(e.ay + e.tagH + 2, top - th - 6),
          on = flip(lt, 6);
        if (on) FR(cx - tw / 2, ty, tw, th, A('r'));
        else {
          FR(cx - tw / 2, ty, tw, th, '#000');
          SR(cx - tw / 2 + 1, ty + 1, tw - 2, th - 2, A('r'), 2);
        }
        T('JAMMED', cx, ty + th * 0.55, e.jf, on ? '#000' : A('r'), 'center', 'middle', 0.85);
      }
    });
  }

  /* ---------- counts and the sector table ---------- */
  function cntGeo(g) {
    const [x, y, w, h] = g.cnt,
      ix = x + 12,
      iy = y + g.BH + 8,
      iw = w - 24,
      ih = h - g.BH - 14,
      lw = Math.round(iw * 0.44),
      rx = ix + lw + 18,
      rw = iw - lw - 18,
      cols = ih / 6 >= 24 ? 1 : 2,
      rows = 6 / cols;
    return { ix, iy, iw, ih, lw, rx, rw, cols, rows, eh: ih / rows, ew: (rw - (cols - 1) * 12) / cols };
  }
  function cntLeft(q, nS, nM, nSec, done) {
    const { ix, iy, lw, ih } = q;
    FR(ix - 2, iy - 2, lw + 4, ih + 4, '#000');
    const h1 = ih * 0.46,
      f = Math.min(h1 * 0.34, 24),
      lab = Math.max(MW('STOWED', FB(f, 900)) * 0.9, MW('収容数', FM(f * 0.8)));
    T('STOWED', ix, iy + h1 * 0.36, FB(f, 900), A('a'), 'left', 'middle', 0.9);
    TS('収容数', ix, iy + h1 * 0.36 + f * 1.15, FM(f * 0.8), A('a', 0.75), 0.3, 'left', 'middle');
    const v = `${pad(nS)}/${pad(N)}`;
    T(
      v,
      ix + lw,
      iy + h1 * 0.52,
      fB('00/00', lw - lab - 16, h1 * 0.86, 900, 0.86),
      A(done ? 'g' : 'w'),
      'right',
      'middle',
      0.86
    );
    // the progress ticks: stowed green, moving amber-yellow
    const py = iy + h1 + 2,
      ph = Math.max(6, ih * 0.11),
      tp = lw / N;
    for (let i = 0; i < N; i++) {
      const tx = ix + i * tp;
      if (i < nS) FR(tx, py, tp - 1.5, ph, A('g'));
      else if (i < nS + nM) FR(tx, py, tp - 1.5, ph, A('b'));
      else SR(tx + 0.5, py + 0.5, tp - 2.5, ph - 1, A('a', 0.3), 1);
    }
    // two small readouts under them
    const y3 = py + ph + 8,
      h3 = iy + ih - y3;
    if (h3 < 18) return;
    const f3 = Math.min(h3 * 0.38, 18),
      half = lw / 2;
    [
      ['IN MOTION', '降下中', pad(nM), nM ? 'b' : 'a'],
      ['SECTORS', '区画完了', `${nSec}/6`, nSec === 6 ? 'g' : 'w'],
    ].forEach(([en, jp, val, k], i) => {
      const x = ix + i * half;
      T(en, x, y3 + h3 * 0.34, FB(f3 * 0.8, 900), A('a'), 'left', 'middle', 0.9);
      TS(jp, x, y3 + h3 * 0.34 + f3 * 0.95, FM(f3 * 0.66), A('a', 0.75), 0.3, 'left', 'middle');
      const lx = Math.max(MW(en, FB(f3 * 0.8, 900)) * 0.9, MW(jp, FM(f3 * 0.66))) + 10;
      T(
        val,
        x + half - 10,
        y3 + h3 * 0.5,
        fB('0/0', half - lx - 14, h3 * 0.8, 900, 0.86),
        A(k),
        'right',
        'middle',
        0.86
      );
    });
  }
  function secState(s, S) {
    const ss = secB[s].map(b => S.get(b).st).filter(st => st !== 'lot');
    if (ss.includes('jam') || ss.includes('frc')) return ['JAM', 'r'];
    if (ss.every(st => st === 'stow' || st === 'white')) return ['CLEAR', 'g'];
    if (ss.every(st => st === 'up')) return ['WAIT', 'a'];
    return ['ACTIVE', 'b'];
  }
  const SQK = { lot: null, up: null, rel: 'b', dn: 'b', hatch: 'w', jam: 'r', frc: 'r', white: 'w', stow: 'g' };
  function secEntry(q, s, S) {
    const c = s % q.cols,
      r = Math.floor(s / q.cols),
      x = q.rx + c * (q.ew + 12),
      y = q.iy + r * q.eh,
      h = q.eh - 5,
      w = q.ew,
      [word, k] = secState(s, S);
    FR(x - 1, y - 1, w + 2, q.eh, '#000');
    const ts = Math.min(h, 34),
      ty = y + (h - ts) / 2;
    FR(x, ty, ts, ts, A(k));
    T(LET[s], x + ts / 2, ty + ts * 0.54, FB(ts * 0.7, 900), '#000', 'center', 'middle');
    const wf = fB('ACTIVE', Math.min(w * 0.26, 84), h * 0.5, 900, 0.86),
      ww = MW('ACTIVE', wf) * 0.86,
      ax = x + ts + 8,
      aw = w - ts - 8 - ww - 10,
      sq = Math.min(aw / 9, h * 0.62);
    secB[s].forEach((b, i) => {
      const sx = ax + i * sq,
        sy = y + (h - sq) / 2,
        st = S.get(b).st,
        kk = SQK[st];
      if (kk) FR(sx + 1, sy + 1, sq - 2.5, sq - 2.5, A(kk));
      else SR(sx + 1.5, sy + 1.5, sq - 3.5, sq - 3.5, A('a', st === 'lot' ? 0.2 : 0.6), 1);
    });
    T(word, x + w, y + h * 0.55, wf, A(k), 'right', 'middle', 0.86);
  }

  /* ---------- the status plate across the top of the plane ----------
     The STATUS block at its left end; the state as a giant word, sheared like the WARNING plate, and its Japanese;
     under them the full message and, while the buildings move, chevrons marching on twos; the state tag, lamp and
     clock at its right end (on a phone, under the giant word). */
  const PL = {
    pre: ['ORDER', '収容命令', 'RETRACTION ORDER RECEIVED'],
    run: ['RETRACTING', '地上部収容', 'SURFACE STRUCTURES RETRACTING'],
    jam: ['JAMMED', '降下不能', `BLOCK ${jb ? jb.id : ''} JAMMED // LOCK PIN FAILURE`],
    frc: ['FORCED', '強制収容', `FORCED RETRACTION // BLOCK ${jb ? jb.id : ''}`],
    fin: ['STOWED', '収容完了', 'ALL STRUCTURES STOWED'],
  };
  const SH = 0.2; // the giant word's shear
  function plGeo(g) {
    const [x, y, w, h] = g.plate,
      lw = g.port ? 96 : 124,
      wx = x + 8 + lw + 26;
    if (!g.port) {
      const cbw = Math.min(w * 0.19, 300),
        ww = x + w - 8 - cbw - 26 - wx;
      return {
        lw,
        word: [wx, y + 10, ww, h * 0.6],
        line: [wx, y + h * 0.7, ww, h * 0.22],
        cb: [x + w - 8 - cbw, y + 8, cbw, h - 16],
      };
    }
    const cbw = Math.min(w * 0.44, 340);
    return {
      lw,
      word: [wx, y + 10, x + w - 16 - wx, h * 0.46],
      line: [wx, y + h * 0.56, x + w - 8 - cbw - 20 - wx, h * 0.36],
      cb: [x + w - 8 - cbw, y + h * 0.56, cbw, h * 0.44 - 8],
    };
  }
  function bandState(lt) {
    if (lt >= tAll) return { mode: 'fin', k: 'g', inv: lt - tAll > 1.2 || flip(lt - tAll, 5) };
    if (jb && lt >= jb.tj && lt < jb.tf) return { mode: 'jam', k: 'r', inv: flip(lt - jb.tj, 5) };
    if (jb && lt >= jb.tf && lt < jb.ts) return { mode: 'frc', k: 'r', inv: false };
    return { mode: lt < t0 ? 'pre' : 'run', k: 'a', inv: false };
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx) => {
      const key = `${s}|${w}|${h}|${sx}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  function plate(g, b) {
    const [x, y, w, h] = g.plate,
      q = g.pq,
      k = b.k,
      c = b.inv ? '#000' : A(k),
      [word, jp, line] = PL[b.mode];
    FR(x - 2, y - 2, w + 4, h + 4, b.inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    // the STATUS block
    FR(x + 8, y + 8, q.lw, h - 16, b.inv ? '#000' : A(k));
    const lc = b.inv ? A(k) : '#000',
      lx = x + 8 + q.lw / 2;
    TI('STATUS', lx, y + h * 0.42, fB('STATUS', q.lw * 0.8, 22), lc, 'center', 'middle');
    TI('収容状況', lx, y + h * 0.6, fM('収容状況', q.lw * 0.8, 20), lc, 'center', 'middle', 1, 0.6);
    stripes(x + 14, y + h - 30, q.lw - 12, 14, lc, 5, 0);
    // the giant word, sheared, its Japanese at the right end of its row
    const [wx, wy, ww, wh] = q.word,
      jf = fM(jp, ww * 0.3, wh * 0.62),
      jw = MW(jp, jf),
      fs = fitK(word, z => FB(z, 900), ww - jw - 40 - SH * wh * 0.8, wh * 1.06, 0.86),
      by = wy + wh * 0.5 + fs * 0.36;
    X.save();
    X.translate(wx, by);
    X.transform(1, 0, -SH, 1, 0, 0);
    T(word, 0, 0, FB(fs, 900), c, 'left', 'alphabetic', 0.86);
    X.restore();
    TS(jp, wx + ww, wy + wh * 0.52, jf, c, 1.4, 'right', 'middle');
    // the full message, then the chevrons' place after (or, on a phone, under) it
    const [lx2, ly, lw2, lh] = q.line,
      ms = g.port ? Math.min(lh * 0.4, 30) : lh * 0.72,
      lf = FB(
        fitK(line, z => FB(z, 900), lw2 * (g.port ? 1 : 0.62), ms, 0.86),
        900
      ),
      my = g.port ? ly + lh * 0.24 : ly + lh * 0.5,
      mw = MW(line, lf) * 0.86;
    T(line, lx2, my, lf, c, 'left', 'middle', 0.86);
    g.chevR = g.port ? [lx2, ly + lh * 0.56, lw2, lh * 0.36] : [lx2 + mw + 24, ly + lh * 0.2, lw2 - mw - 24, lh * 0.6];
    if (b.mode === 'jam') stripes(...g.chevR, c, 9, 0);
  }
  // the chevrons after the message, marching on twos (redrawn on their own)
  function plateChev(g, b, ph) {
    const [x, y, w, h] = g.chevR;
    if (w < 20) return;
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    chevrons(x, y, w, h, A(b.k, 0.85), ph * 6, 1);
  }
  // the plate's clock block: the state tag with its lamp, and the time since the alert
  function clockBox(g, sec, lamp, mode) {
    const [x, y, w, h] = g.pq.cb,
      done = mode === 'fin',
      bad = mode === 'jam' || mode === 'frc',
      tg = done ? '収容完了' : mode === 'pre' ? '収容命令' : bad ? '降下異常' : '収容作業中',
      k = done ? 'g' : mode === 'pre' ? 'a' : 'r',
      clk = `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    FR(x, y, w, h, '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(done ? 'g' : 'a'), 2);
    if (!g.port) {
      // the tag over the clock
      const ty = y + h * 0.24,
        ls = h * 0.16;
      if (done) FR(x + 8, y + 8, w - 16, h * 0.34, A('g'));
      else if (lamp) FR(x + 14, ty - ls / 2, ls, ls, A(k));
      TS(
        tg,
        x + w / 2 + (done ? 0 : ls * 0.6),
        ty,
        fM(tg, w * 0.62, h * 0.24),
        done ? '#000' : A(k),
        0.5,
        'center',
        'middle'
      );
      const dh = Math.min(h * 0.38, (w - 60) / 4.72);
      T('T+', x + 12, y + h * 0.7, FB(dh * 0.55, 900), A('a'), 'left', 'middle');
      seven(clk, x + w - 12, y + h * 0.7 - dh / 2, dh, A('w'), 'rgba(0,0,0,0)', 'right');
      return;
    }
    // a phone: the tag at the left, the clock at the right
    const tw = w * 0.36,
      ls = h * 0.2;
    if (done) FR(x + 5, y + 5, tw, h - 10, A('g'));
    else if (lamp) FR(x + 10, y + h * 0.2, ls, ls, A(k));
    TS(
      tg,
      x + 5 + tw / 2 + (done ? 0 : ls * 0.4),
      y + h * 0.58,
      fM(tg, tw * 0.8 - (done ? 0 : ls * 0.8), h * 0.38),
      done ? '#000' : A(k),
      0.5,
      'center',
      'middle'
    );
    const cx = x + tw + 14,
      dh = Math.min(h * 0.6, (x + w - 10 - cx - 30) / 4.72);
    T('T+', cx, y + h / 2 + dh * 0.18, FB(dh * 0.5, 900), A('a'), 'left', 'middle');
    seven(clk, x + w - 10, y + (h - dh) / 2, dh, A('w'), 'rgba(0,0,0,0)', 'right');
  }

  /* ---------- the plane's place on the screen ----------
     The board's rectangle, flat, scaled to fill the screen (a phone's a little inside its edges). Until 2026-12-12 it
     was a trapezoid seen in perspective and rolled a few degrees; the owner asked for it straight ("remove the camera
     tilt"). The projective map and the strips stay: they lay the flat board on any quad, here a rectangle, where every
     strip's affine map is the same. Each runs a few layer pixels into its neighbour so no seam shows. */
  function pose(o) {
    const [dw, dh, port] = planeDims(),
      wq = dw / dh, // the plane's width, in its heights: the board's own shape, so nothing is stretched
      pre = [
        [-wq / 2, -0.5],
        [wq / 2, -0.5],
        [wq / 2, 0.5],
        [-wq / 2, 0.5],
      ],
      xs = pre.map(p => p[0]),
      ys = pre.map(p => p[1]),
      bw = Math.max(...xs) - Math.min(...xs),
      bh = Math.max(...ys) - Math.min(...ys),
      s = Math.min((W * (port ? 0.98 : 1.01)) / bw, (H * 1.01) / bh),
      cx = (Math.max(...xs) + Math.min(...xs)) / 2,
      cy = (Math.max(...ys) + Math.min(...ys)) / 2,
      q = pre.map(([x, y]) => [W / 2 + (x - cx) * s, H / 2 + (y - cy) * s]),
      P = homog(q),
      ds = VM[0], // canvas px per CSS px (the canvas may hold part of the screen, magnified)
      // the layer's px a unit: the near side's scale, at most the canvas budget (in a close-up the layer holds only
      // the part on the canvas, below)
      ue = near === 'r' ? 1 : 0,
      a = P(ue, 0),
      b = P(ue, 1),
      c = P(ue, 0.5),
      d = P(Math.abs(ue - 0.02), 0.5),
      kv = Math.hypot(b[0] - a[0], b[1] - a[1]) / dh,
      kh = Math.hypot(d[0] - c[0], d[1] - c[1]) / (0.02 * dw),
      kp = Math.max(0.05, Math.min(Math.max(kv, kh) * ds, zoomed() ? Infinity : Math.sqrt(8.3e6 / (dw * dh)))),
      LW = dw * kp,
      LH = dh * kp,
      wd = (Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0]))) * ds,
      n = Math.round(clamp(wd / 24, 12, 160)),
      strips = [];
    for (let i = 0; i < n; i++) {
      const u0 = i / n,
        u1 = (i + 1) / n,
        um = (u0 + u1) / 2,
        e0 = P(u0, 0.5),
        e1 = P(u1, 0.5),
        t = P(um, 0),
        bt = P(um, 1),
        m = P(um, 0.5),
        ax = (e1[0] - e0[0]) / ((u1 - u0) * LW),
        ay = (e1[1] - e0[1]) / ((u1 - u0) * LW),
        bx = (bt[0] - t[0]) / LH,
        by = (bt[1] - t[1]) / LH,
        sx = Math.max(0, Math.floor(u0 * LW) - (i ? 1 : 0)),
        sw = Math.min(Math.ceil(LW), Math.ceil(u1 * LW) + 3) - sx;
      strips.push([ax, ay, bx, by, m[0] - ax * um * LW - bx * 0.5 * LH, m[1] - ay * um * LW - by * 0.5 * LH, sx, sw]);
    }
    // the layer's pixels x0 … x1, y0 … y1: all of them, but in a close-up (the canvas holds part of the screen,
    // magnified) only those the strips lay on the canvas (and a pixel or two round them), so the layer stays the
    // canvas's size however near the view comes
    let x0 = 0,
      y0 = 0,
      x1 = Math.ceil(LW),
      y1 = Math.ceil(LH);
    if (zoomed()) {
      const m = X.getTransform(),
        c = X.canvas,
        u = [Infinity, -Infinity],
        v = [Infinity, -Infinity];
      for (const [ax, ay, bx, by, ex, ey, sx, sw] of strips) {
        // the strip's map onto the canvas's pixels, inverted at the canvas's corners
        const ta = m.a * ax + m.c * ay,
          tb = m.b * ax + m.d * ay,
          tc = m.a * bx + m.c * by,
          td = m.b * bx + m.d * by,
          te = m.a * ex + m.c * ey + m.e,
          tf = m.b * ex + m.d * ey + m.f,
          det = ta * td - tb * tc,
          su = [sx + sw, sx],
          sv = [LH, 0];
        for (const [px, py] of [
          [0, 0],
          [c.width, 0],
          [0, c.height],
          [c.width, c.height],
        ]) {
          const pu = (td * (px - te) - tc * (py - tf)) / det,
            pv = (ta * (py - tf) - tb * (px - te)) / det;
          su[0] = Math.min(su[0], pu);
          su[1] = Math.max(su[1], pu);
          sv[0] = Math.min(sv[0], pv);
          sv[1] = Math.max(sv[1], pv);
        }
        // within the strip's own columns and the board
        su[0] = Math.max(su[0], sx);
        su[1] = Math.min(su[1], sx + sw);
        if (su[1] <= su[0] || sv[1] <= 0 || sv[0] >= LH) continue;
        u[0] = Math.min(u[0], su[0]);
        u[1] = Math.max(u[1], su[1]);
        v[0] = Math.min(v[0], sv[0]);
        v[1] = Math.max(v[1], sv[1]);
      }
      if (u[1] > u[0]) {
        x0 = clamp(Math.floor(u[0]) - 2, 0, x1 - 1);
        x1 = clamp(Math.ceil(u[1]) + 2, x0 + 1, x1);
        y0 = clamp(Math.floor(v[0]) - 2, 0, y1 - 1);
        y1 = clamp(Math.ceil(v[1]) + 2, y0 + 1, y1);
      } else [x1, y1] = [1, 1];
    }
    Object.assign(o, { dw, dh, port, kp, LH, strips, ox: x0, oy: y0 });
    if (!o.c) o.c = document.createElement('canvas');
    const cw = x1 - x0,
      ch = y1 - y0;
    if (o.c.width !== cw || o.c.height !== ch) {
      o.c.width = cw;
      o.c.height = ch;
    }
  }
  // lay the flat board onto the plane, strip by strip (each strip's columns the layer holds)
  function lay(o) {
    const m = X.getTransform(),
      h = Math.min(o.c.height, Math.ceil(o.LH) - o.oy);
    for (const s of o.strips) {
      const a = Math.max(s[6], o.ox),
        b = Math.min(s[6] + s[7], o.ox + o.c.width);
      if (b <= a) continue;
      X.setTransform(
        m.a * s[0] + m.c * s[1],
        m.b * s[0] + m.d * s[1],
        m.a * s[2] + m.c * s[3],
        m.b * s[2] + m.d * s[3],
        m.a * s[4] + m.c * s[5] + m.e,
        m.b * s[4] + m.d * s[5] + m.f
      );
      X.drawImage(o.c, a - o.ox, 0, b - a, h, a, o.oy, b - a, h);
    }
    X.setTransform(m);
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  // run f when what part `id` shows (key) has changed since it was last drawn into the board
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tAll + 2.5,
    // an original screen, always straight on (FLAT in app.js)
    cam: null,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('order', lt >= t0 - 0.25, () => sfx('klaxon'));
      once('lift', lt >= t0 + 0.3, () => sfx('launch'));
      for (const b of B) {
        once('r' + b.id, lt >= b.tr, () => chatS('relay'));
        once('s' + b.id, lt >= b.ts, () => chatS('lock'));
      }
      if (jb) {
        once('jam', lt >= jb.tj, () => (sfx('ng'), sfx('alarm')));
        once('frc', lt >= jb.tf, () => sfx('stamp'));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size) pose(board);
      if (board.k !== size || board.af !== af)
        onPlane(board, () => {
          if (board.k !== size) {
            const g = (board.g = geo(board.dw, board.dh, board.port));
            drawStatic(g);
            g.pq = plGeo(g);
            g.cq = cellGeo(g);
            g.eg = elevGeo(g);
            g.eg.base = region([g.elev[0], g.elev[1] + g.BH, g.elev[2], g.elev[3] - g.BH], () => elevStatic(g, g.eg));
            g.nq = cntGeo(g);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            q = g.cq,
            S = new Map();
          let nS = 0,
            nM = 0;
          bl.forEach((b, i) => {
            const s = bs(b, lt);
            S.set(b, s);
            if (b.lot) return;
            if (s.st === 'stow' || s.st === 'white') nS++;
            else if (moving(s.st)) nM++;
            const n = Math.ceil((1 - s.f) * 10 - 1e-6),
              sol = stripSolid(s.st, lt);
            dirty('c' + i, `${s.st}|${n}|${Math.round(b.hm * (1 - s.f))}|${sol}`, () => cell(b, s, g.cells[i], q, lt));
          });
          // the elevation: its row's states, and the jam's judder and tag
          const rs = g.row.map(b => S.get(b)),
            ek =
              rs.map(s => `${s.st}${s.f.toFixed(3)}${s.k || ''}`).join(',') +
              (rs.some(s => s.st === 'jam') ? `|${flip(lt, 12)}${flip(lt, 6)}` : '') +
              (rs.some(s => s.st === 'dn' || s.st === 'frc') ? `|${Math.floor(lt * 12) % 3}` : '');
          dirty('elev', ek, () => elev(g, g.eg, rs, lt));
          // the counts and sectors
          const done = lt >= tAll,
            nSec = [0, 1, 2, 3, 4, 5].filter(s => secState(s, S)[0] === 'CLEAR').length;
          dirty('cnt', `${nS}|${nM}|${nSec}|${done}`, () => cntLeft(g.nq, nS, nM, nSec, done));
          for (let s = 0; s < 6; s++)
            dirty('sec' + s, secB[s].map(b => S.get(b).st).join(','), () => secEntry(g.nq, s, S));
          // the plate, its chevrons, its clock
          const b = bandState(lt);
          dirty('pl', `${b.mode}|${b.inv}`, () => {
            plate(g, b);
            board.ck.chev = board.ck.clk = '';
          });
          if (b.mode === 'run' || b.mode === 'frc') {
            const ph = Math.floor(lt * 12);
            dirty('chev', `${b.mode}|${ph}`, () => plateChev(g, b, ph));
          }
          const sec = clk0 + Math.floor(lt),
            lamp = flip(lt, 3);
          dirty('clk', `${sec}|${lamp}|${b.mode}`, () => clockBox(g, sec, lamp, b.mode));
          board.af = af;
        });
      FR(0, 0, W, H, '#000');
      lay(board);
    },
  });
});
