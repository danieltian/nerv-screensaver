import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Bulkhead control: damage control for one block of the base, an original screen in the 1995 monitors' vocabulary
   (not drawn after a reference shot). A flat cutaway grid of the block: sectors A… across, levels B1… down, rooms
   (some two sectors wide, a few voids of solid rock), corridors between rooms on a level and shafts between levels,
   every passage with a numbered bulkhead (隔壁). A breach (contamination, fire, flooding or decompression, per showing)
   starts in one room and spreads room by room through the open passages, each room turning red; the bulkheads round
   the lost rooms close in sequence, each OPEN → CLOSING (the two leaves running in on twos, flashing) → SEALED (green),
   and the containment line turns green round the red. A status line prints the closing sequence; zone readouts
   (pressure, O₂ and one for the kind of breach) drift as the rooms go, the outer line holding 101.3 kPa.
   In about 40 % of showings (?v=fail|clean) one bulkhead jams half-closed (FAILED, 閉鎖不能), the breach takes the room
   beyond it, and a second line closes round that room instead. Ends on 隔壁閉鎖 完了 / BREACH CONTAINED.
   Laid out as a colour field (like danger and battery): the whole screen one flat warning colour that cuts to the
   status's colour at each change (amber, red at the breach and a failure, the sealing colour, green when contained),
   with the title, the clock and the status printed on it in black and the cutaway, the closing sequence and the
   readouts as black windows cut into it, each with a tab and its label on the field above.
   The windows, title and labels are drawn once into a layer keyed to size and era and copied 1:1 to the device
   pixels over the field; the live parts are flat rectangles, short strokes and cached text chips. */

const AF = 1 / 24,
  CL = 14 * AF; // a bulkhead's closing time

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

// an adaptive design space (900 on the short side), offset by whole device pixels. X.restore() after
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}
// fills the canvas with the field colour and copies the layer (transparent outside its windows and words) 1:1 onto
// the device pixels, its top rv for the print-in. Through the design-space scale the copy resampled (4 ms a frame at
// 1920×1080); 1:1 it is a plain copy
function blit(lay, rv, fc) {
  const m = X.getTransform(),
    ox = Math.round(m.e),
    oy = Math.round(m.f),
    lw = lay.width,
    rh = Math.round(lay.height * rv);
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.fillStyle = fc;
  X.fillRect(0, 0, X.canvas.width, X.canvas.height);
  if (rh > 0) X.drawImage(lay, 0, 0, lw, rh, ox, oy, lw, rh);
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

const KINDS = [
  { j: '汚染', e: 'CONTAMINATION', w: 'CONTAM.', third: ['汚染度', 'CONTAM.', 'ppm', v => 840 * v, 0], p: -6, o: -5 },
  { j: '火災', e: 'FIRE', w: 'FIRE', third: ['温度', 'TEMP.', '°C', v => 22 + 610 * v, 0], p: 9, o: -8 },
  { j: '浸水', e: 'FLOODING', w: 'FLOOD', third: ['水位', 'WATER', 'm', v => 3.8 * v, 1], p: 38, o: -1.5 },
  { j: '減圧', e: 'DECOMPRESSION', w: 'DECOMP.', third: ['漏洩', 'LEAK', 'm³/s', v => 12.4 * v, 1], p: -58, o: -9 },
];
const USES = [
  ['発電', 'POWER'],
  ['冷却', 'COOLING'],
  ['倉庫', 'STORES'],
  ['通信', 'COMMS'],
  ['居住', 'QUARTERS'],
  ['制御', 'CONTROL'],
  ['配電', 'SWITCHGEAR'],
  ['換気', 'VENTILATION'],
  ['整備', 'MAINTENANCE'],
  ['医務', 'MEDICAL'],
];

// the block: rooms on a grid of NS sectors × NL levels (some two sectors wide, some cells solid rock), and the
// passages between them: corridors along a level, shafts between levels. Connected, every passage a bulkhead
function build(NS, NL) {
  for (let k = 0; k < 60; k++) {
    const rooms = [],
      voids = [];
    for (let l = 0; l < NL; l++)
      for (let s = 0; s < NS;) {
        const r = rr(0, 1);
        if (r < 0.08 && s > 0) {
          voids.push([s, l]);
          s++;
        } else if (r < 0.26 && s < NS - 1) {
          rooms.push({ s0: s, s1: s + 1, l });
          s += 2;
        } else {
          rooms.push({ s0: s, s1: s, l });
          s++;
        }
      }
    rooms.forEach((r, i) => (r.i = i));
    const ps = [],
      par = rooms.map((r, i) => i),
      find = i => (par[i] === i ? i : (par[i] = find(par[i]))),
      join = (a, b) => (par[find(a)] = find(b));
    // corridors between rooms side by side; shafts between rooms one above the other
    const side = [],
      over = [];
    for (const a of rooms)
      for (const b of rooms) {
        if (a.l === b.l && b.s0 === a.s1 + 1) side.push([a, b]);
        if (b.l === a.l + 1 && b.s0 <= a.s1 && b.s1 >= a.s0) over.push([a, b]);
      }
    for (const [a, b] of side) if (chance(0.78)) ps.push({ a, b, v: false });
    for (const [a, b] of over)
      if (chance(0.4)) ps.push({ a, b, v: true, s: ri(Math.max(a.s0, b.s0), Math.min(a.s1, b.s1)) });
    ps.forEach(p => join(p.a.i, p.b.i));
    // join what is left apart: a shaft or a corridor between two parts, until one part remains
    for (const [a, b] of shuffle([...side, ...over]))
      if (find(a.i) !== find(b.i)) {
        const v = a.l !== b.l;
        ps.push(v ? { a, b, v, s: ri(Math.max(a.s0, b.s0), Math.min(a.s1, b.s1)) } : { a, b, v });
        join(a.i, b.i);
      }
    if (new Set(rooms.map(r => find(r.i))).size > 1) continue;
    if (ps.length < 18) continue;
    // a shaft may not share a column position with another between the same two levels
    const seen = new Set();
    if (ps.some(p => p.v && (seen.has(p.a.l + ':' + p.s) || !seen.add(p.a.l + ':' + p.s)))) continue;
    // bulkheads numbered in reading order: down the levels, across each
    ps.sort(
      (p, q) => p.a.l + (p.v ? 0.5 : 0) - (q.a.l + (q.v ? 0.5 : 0)) || (p.v ? p.s : p.a.s1) - (q.v ? q.s : q.a.s1)
    );
    ps.forEach((p, i) => (p.no = i + 1));
    for (const r of rooms) r.ps = ps.filter(p => p.a === r || p.b === r);
    return { rooms, ps, voids };
  }
  return null;
}

EV('bulkhead', { tv: 1.2, eoe: 1.5, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    blk = ri(2, 14),
    kind = pick(KINDS);
  let NS = 0,
    NL = 0,
    net = null;
  while (!net) {
    NS = ri(6, 8);
    NL = ri(4, 5);
    net = build(NS, NL);
  }
  const { rooms, ps, voids } = net,
    SEC = 'ABCDEFGH',
    rname = r => SEC[r.s0] + (r.s1 > r.s0 ? SEC[r.s1] : '') + '-B' + (r.l + 1),
    other = (p, r) => (p.a === r ? p.b : p.a);
  // what the rooms are for: the wide ones always say, about half the others
  for (const r of rooms) r.use = r.s1 > r.s0 || chance(0.45) ? pick(USES) : null;

  // ---- the breach: an origin with two or more passages, then a few rooms beyond it, each a little later. Of a few
  // tries, the zone whose containment line has 4–9 bulkheads (a corner origin can leave just one) ----
  const deg = Math.max(...rooms.map(r => r.ps.length)),
    starts = rooms
      .filter(r => r.ps.length >= 2 && r.l > 0 && r.l < NL - 1)
      .concat(rooms.filter(r => r.ps.length >= Math.min(3, deg))),
    t0 = Math.round(1.2 * 24) * AF;
  function zoneTry() {
    const origin = pick(starts),
      tb = new Map([[origin, t0]]),
      lost = [origin],
      nb = shuffle(origin.ps.map(p => other(p, origin))),
      n1 = Math.min(nb.length - 1, ri(2, 3));
    // the first ring goes one room after another, the next room on a little later still
    let tr = t0 + rr(1.0, 1.3);
    for (let i = 0; i < n1; i++) {
      lost.push(nb[i]);
      tb.set(nb[i], Math.round(tr * 24) * AF);
      tr += rr(0.75, 1.1);
    }
    if (lost.length < 3 || chance(0.6)) {
      const par = pick(lost.slice(1)),
        cand = par.ps.map(p => other(p, par)).filter(r => !tb.has(r));
      if (cand.length) {
        const r = pick(cand);
        lost.push(r);
        tb.set(r, Math.round(Math.max(tb.get(par) + rr(0.9, 1.3), tr) * 24) * AF);
      }
    }
    const n = ps.filter(p => tb.has(p.a) !== tb.has(p.b)).length;
    return { origin, tb, lost, sc: n >= 4 && n <= 9 ? 100 - Math.abs(n - 6) : n };
  }
  let zb = zoneTry();
  for (let i = 0; i < 30 && zb.sc < 90; i++) {
    const z = zoneTry();
    if (z.sc > zb.sc) zb = z;
  }
  const { origin, tb, lost } = zb;
  const inR = r => tb.has(r),
    line1 = ps.filter(p => inR(p.a) !== inR(p.b)),
    inner = p => (inR(p.a) ? p.a : p.b),
    outer = p => (inR(p.a) ? p.b : p.a),
    // passages inside the lost zone stay open; the breach runs through them
    interior = ps.filter(p => inR(p.a) && inR(p.b));
  // the closing sequence: in the order the breach reaches each bulkhead, a new one every 3–5 anime frames at least
  line1.sort((p, q) => tb.get(inner(p)) - tb.get(inner(q)) || p.no - q.no);
  let tq = t0 + 8 * AF;
  for (const p of line1) {
    tq = Math.max(tq + ri(4, 6) * AF, Math.round((tb.get(inner(p)) - 0.4) * 24) * AF);
    p.tc = tq;
    p.ts = tq + CL;
  }
  // the fail variant: one bulkhead jams half-closed; the room beyond it is lost and a second line closes round it
  let fail = null,
    line2 = [];
  if (pin === 'fail' || (pin !== 'clean' && chance(0.4))) {
    const cand = line1.filter((p, i) => i > 0 && outer(p).ps.some(q => q !== p && !inR(other(q, outer(p)))));
    if (cand.length) {
      const p = pick(cand),
        o = outer(p),
        tf = p.ts;
      p.ts = null;
      fail = { p, o, tf, tin: tf + 22 * AF };
      tb.set(o, fail.tin);
      lost.push(o);
      line2 = o.ps.filter(q => q !== p && !line1.includes(q));
      let t2 = tf + 14 * AF;
      for (const q of line2) {
        t2 += ri(4, 6) * AF;
        q.tc = t2;
        q.ts = t2 + CL;
        q.second = true;
      }
    }
  }
  const seq = [...line1, ...line2],
    tSealed = Math.max(...seq.filter(p => p.ts != null).map(p => p.ts)),
    tC = Math.max(tSealed, ...lost.map(r => tb.get(r) + 0.4)) + 6 * AF,
    dur = tC + 3.2;

  // a passage's state at a time: 'O' open, 'C' closing (k: drawing 1–3), 'S' sealed, 'F' failed
  function bstate(p, t) {
    if (p.tc == null || t < p.tc) return ['O', 0];
    if (fail && p === fail.p && t >= fail.tf) return ['F', 2];
    if (p.ts != null && t >= p.ts) return ['S', 3];
    // the leaves run in on twos: three drawings, the last held
    return ['C', Math.min(3, Math.floor((t - p.tc) * 12) + 1)];
  }
  // readouts: b is how much of the lost zone has gone, easing in over 0.6 s after each room
  const bz = t => {
    let s = 0;
    for (const r of lost) s += clamp((t - tb.get(r)) / 0.6, 0, 1);
    return s / lost.length;
  };

  /* ---------- layout ---------- */
  /* The screen in design units: the title, the clock and the status printed in black on the field; three black
     windows cut into it (the cutaway, the closing sequence, the readouts), each with its label printed on the field
     just above it. Landscape: the title, status and sequence down the left third, the cutaway large on the right
     with the readouts in a strip under it. Portrait: title, status, the cutaway across, then the sequence and the
     readouts side by side. */
  const LBL = 30; // a window label's height, above the window
  function layout(dw, dh, port) {
    const M = 30,
      G = 22;
    if (!port) {
      const lw = Math.round(dw * 0.34),
        rx = M + lw + 34,
        rw = dw - M - rx,
        sy = M + 262,
        ly = sy + 140 + G + LBL,
        dy = M + LBL,
        d1 = Math.round((dh - 2 * M) * 0.68) - LBL,
        ry = dy + d1 + 18 + LBL;
      return {
        port,
        head: [M, M, lw, 250],
        stat: [M, sy, lw, 140],
        list: [M, ly, lw, dh - M - ly],
        dia: [rx, dy, rw, d1],
        read: [rx, ry, rw, dh - M - ry],
      };
    }
    const bw = dw - 2 * M,
      sy = M + 262,
      dy = sy + 140 + G + LBL,
      d1 = Math.round((dh - M - dy) * 0.56),
      wy = dy + d1 + G + LBL,
      cw = Math.round((bw - 24) * 0.55);
    return {
      port,
      head: [M, M, bw, 250],
      stat: [M, sy, bw, 140],
      dia: [M, dy, bw, d1],
      list: [M, wy, cw, dh - M - wy],
      read: [M + cw + 24, wy, bw - cw - 24, dh - M - wy],
    };
  }
  function dgeo([x, y, w, h]) {
    const hd = 6,
      lab = clamp(w * 0.08, 46, 80),
      top = 26,
      gx = x + lab,
      gy = y + hd + top,
      gw = w - lab - 14,
      gh = h - hd - top - 14,
      cw = gw / NS,
      ch = gh / NL;
    return { x, y, w, h, hd, lab, gx, gy, gw, gh, cw, ch, hx: Math.min(cw * 0.1, 16), hy: Math.min(ch * 0.13, 16) };
  }
  // a room's rectangle
  const rr_ = (g, r) => [
    g.gx + r.s0 * g.cw + g.hx,
    g.gy + r.l * g.ch + g.hy,
    (r.s1 - r.s0 + 1) * g.cw - 2 * g.hx,
    g.ch - 2 * g.hy,
  ];
  // a passage's width across, and its rectangle with the centre of its bulkhead
  const pth = (g, p) => (p.v ? Math.min(g.cw * 0.18, 22) : Math.min(g.ch * 0.24, 22));
  function prect(g, p) {
    if (!p.v) {
      const x0 = g.gx + (p.a.s1 + 1) * g.cw - g.hx,
        cy = g.gy + (p.a.l + 0.62) * g.ch,
        ph = pth(g, p);
      return [x0, cy - ph / 2, g.hx * 2, ph, x0 + g.hx, cy];
    }
    const cx = g.gx + (p.s + 0.5) * g.cw,
      y0 = g.gy + (p.a.l + 1) * g.ch - g.hy,
      pw = pth(g, p);
    return [cx - pw / 2, y0, pw, g.hy * 2, cx, y0 + g.hy];
  }

  /* ---------- the field and the static layer ---------- */
  // the field's colour follows the status: amber, red at the breach (and the failure), the sealing colour while
  // the lines close, green once contained. Big flat areas are drawn at about 60–80 % (the CRT glow brightens them)
  const FK = { norm: 'a', alarm: 'r', seal: 'b', fail: 'r', second: 'b', done: 'g' };
  const fieldC = k => {
    if (k === 'r' && CEL()) return '#c8001f';
    const h = E[k],
      f = { a: 0.8, b: 0.74, g: 0.6, r: 0.8 }[k];
    return `rgb(${[1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * f)).join(',')})`;
  };
  let lay = null,
    lkey = '';
  function getLayer(dw, dh, Lo) {
    const k = X.getTransform().a || 1,
      key = [W, H, k.toFixed(4), E.id, fontKey()].join('|');
    if (key !== lkey) {
      lkey = key;
      lay = lay || document.createElement('canvas');
      lay.width = Math.max(1, Math.ceil(dw * k));
      lay.height = Math.max(1, Math.ceil(dh * k));
      const o = lay.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 0, 0);
        title(Lo.head);
        for (const r of [Lo.dia, Lo.list, Lo.read]) FR(r[0], r[1], r[2], r[3], '#000');
        grid(Lo.dia);
        labels(Lo);
      } finally {
        back();
      }
    }
    return lay;
  }

  // the title, in black on the field: the kanji large, the English under it, the block's particulars, and the
  // BLOCK tag beside the live clock
  function title([x, y, w, h]) {
    const j = '隔壁閉鎖',
      jf = fM(j, Math.min(w, 620), h * 0.46),
      jw = MW(j, jf);
    TS(j, x - 2, y + h * 0.24, jf, '#000', 2.5, 'left', 'middle');
    const e = 'BULKHEAD CONTROL',
      ew = Math.max(jw, Math.min(w, 560));
    T(e, x, y + h * 0.6, fB(e, ew, h * 0.24, 900, 0.84), '#000', 'left', 'middle', 0.84);
    FR(x, y + h * 0.71, ew, 4, '#000');
    const sub = `DAMAGE CONTROL // BLOCK ${pad(blk)} // LEVELS B1–B${NL} // 防災区画`;
    T(sub, x, y + h * 0.79, fC(sub, ew, h * 0.085), '#000', 'left', 'middle');
    const tg = 'BLOCK-' + pad(blk),
      tf = FB(h * 0.1, 900);
    FR(x, y + h * 0.85, MW(tg, tf) + 20, h * 0.15, '#000');
    T(tg, x + 10, y + h * 0.925, tf, A('a'), 'left', 'middle');
  }
  function clockGeo([x, y, w, h]) {
    const tg = 'BLOCK-' + pad(blk),
      tf = FB(h * 0.1, 900),
      tw = MW(tg, tf) + 20;
    return { tg, tf, tw, x, y: y + h * 0.85, h: h * 0.15 };
  }

  // the window labels on the field: kanji, English, and (for the cutaway) the section mark at the right
  // res: room kept free at the right (the closing sequence's live count)
  function label(x, y, w, j, e, r, res = 0) {
    const yc = y - LBL / 2 - 2,
      jf = FM(LBL * 0.66),
      jw = MW(j, jf);
    FR(x, y - LBL - 2, jw + 16, LBL - 2, '#000');
    TS(j, x + 8, yc + 1, jf, A('a'), 0.5, 'left', 'middle');
    T(
      e,
      x + jw + 26,
      yc + 1,
      fB(e, Math.min(w * 0.62 - jw, w - jw - 36 - res), LBL * 0.56, 900),
      '#000',
      'left',
      'middle'
    );
    if (r) T(r, x + w, yc + 1, FB(LBL * 0.42, 900), '#000', 'right', 'middle');
  }
  function labels(Lo) {
    const [dx, dy, dw] = Lo.dia;
    label(dx, dy, dw, '区画図', `SECTOR MAP // BLOCK ${pad(blk)} CUTAWAY`, '断面 SECTION');
    const [lx, ly, lw] = Lo.list;
    label(lx, ly, lw, '閉鎖手順', 'CLOSING SEQUENCE', null, MW('SEALED 00 / 00', FB(LBL * 0.5, 900)));
    const [rx, ry, rw] = Lo.read;
    label(rx, ry, rw, '環境', `ATMOSPHERE // ${kind.e}`);
  }

  function grid(rect) {
    const g = dgeo(rect),
      { x, y, w, h, gx, gy, gw, gh, cw, ch } = g,
      ac = A('a');
    SR(x + 5, y + 5, w - 10, h - 10, A('a', 0.55), 1.5);
    // sector letters across the top, levels down the left
    const ls = clamp(Math.min(cw, ch) * 0.2, 10, 18);
    for (let s = 0; s < NS; s++) T(SEC[s], gx + (s + 0.5) * cw, gy - 12, FB(ls, 900), A('a', 0.85), 'center', 'middle');
    X.strokeStyle = A('a', 0.25);
    X.lineWidth = 1;
    X.setLineDash([4, 6]);
    X.beginPath();
    for (let s = 1; s < NS; s++) {
      X.moveTo(gx + s * cw, gy - 4);
      X.lineTo(gx + s * cw, gy + gh);
    }
    X.stroke();
    X.setLineDash([]);
    for (let l = 0; l < NL; l++) {
      const yy = gy + (l + 0.5) * ch;
      T('B' + (l + 1), x + 12, yy - ls * 0.2, FB(ls * 1.1, 900), A('a', 0.9), 'left', 'alphabetic');
      T('−' + pad(220 + l * 45, 4), x + 12, yy + ls * 0.95, FT(ls * 0.8), A('a', 0.65), 'left', 'alphabetic');
    }
    // solid rock where a room isn't
    for (const [s, l] of voids) {
      const vx = gx + s * cw + g.hx,
        vy = gy + l * ch + g.hy;
      stripes(vx, vy, cw - 2 * g.hx, ch - 2 * g.hy, A('a', 0.12), 7, 0);
    }
    // passages: two walls each, under the rooms' outlines
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 1.5;
    X.beginPath();
    for (const p of ps) {
      const [px, py, pw, ph] = prect(g, p);
      if (!p.v) {
        X.moveTo(px, py);
        X.lineTo(px + pw, py);
        X.moveTo(px, py + ph);
        X.lineTo(px + pw, py + ph);
      } else {
        X.moveTo(px, py);
        X.lineTo(px, py + ph);
        X.moveTo(px + pw, py);
        X.lineTo(px + pw, py + ph);
      }
    }
    X.stroke();
    // rooms: outline, name, and what it is for
    const rs = clamp(Math.min(cw * 0.15, ch * 0.16), 8, 15);
    for (const r of rooms) {
      const [rx, ry, rw, rh] = rr_(g, r);
      SR(rx, ry, rw, rh, ac, 2);
      T(rname(r), rx + 5, ry + rs * 0.95, FB(rs * 0.85, 800), A('a', 0.85), 'left', 'alphabetic');
      if (r.use && rh > rs * 3.4 && rw > rs * 3.2) {
        const [uj, ue] = r.use;
        T(uj, rx + 5, ry + rs * 2.25, FM(rs * 0.95, 900), A('a', 0.6), 'left', 'alphabetic');
        if (rw > MW(ue, FB(rs * 0.62, 800)) + 10)
          T(ue, rx + 5, ry + rs * 3.2, FB(rs * 0.62, 800), A('a', 0.5), 'left', 'alphabetic');
      }
    }
    // bulkhead numbers beside their passages
    const ns = clamp(Math.min(cw, ch) * 0.13, 8, 13);
    for (const p of ps) {
      const [, , , , bx, by] = prect(g, p),
        s = pad(p.no),
        f = FB(ns, 900),
        tw = MW(s, f) + 4;
      const lx = p.v ? bx + 11 : bx - tw / 2,
        ly = p.v ? by - ns * 0.55 : by - pth(g, p) / 2 - ns * 1.25;
      FR(lx, ly, tw, ns * 1.1, '#000');
      T(s, lx + 2, ly + ns * 0.58, f, A('a', 0.8), 'left', 'middle');
    }
  }

  /* ---------- cached chips ---------- */
  const chips = new Map();
  let ckey = '',
    ck = 1;
  function chip(id, w, h, draw) {
    const k = X.getTransform().a || 1,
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
  const put = (c, x, y) =>
    X.drawImage(c.cv, (Math.round(x * ck) - 1) / ck, (Math.round(y * ck) - 1) / ck, c.cv.width / ck, c.cv.height / ck);
  // a seven-segment digit from the chip cache (seven segment paths a digit were the dearest small thing a frame)
  const dig = (h, on, off) => (ch, x, y) =>
    put(
      chip(['d', ch, h.toFixed(1), on, off].join('|'), h * 0.75, h, () => seven(ch, 0, 0, h, on, off)),
      x,
      y
    );

  /* ---------- live parts ---------- */
  function zone(g, lt) {
    // the lost rooms: white for one anime frame, then red; a flood rises from the floor in three drawings on twos
    for (const r of lost) {
      const t = tb.get(r);
      if (lt < t) continue;
      const [rx, ry, rw, rh] = rr_(g, r),
        e = lt - t;
      if (e < AF) {
        FR(rx, ry, rw, rh, A('w'));
        continue;
      }
      if (kind.e === 'FLOODING') {
        const f = Math.min(1, (Math.floor((e - AF) * 12) + 1) / 3);
        FR(rx + 2, ry + rh * (1 - f) + 2, rw - 4, rh * f - 4, A('r', 0.62));
        SR(rx, ry, rw, rh, A('r'), 3);
      } else
        // red with a dark hatch, from a chip per room size (the hatch is many small fills)
        put(
          chip(['zr', rw.toFixed(1), rh.toFixed(1)].join('|'), rw, rh, () => {
            FR(2, 2, rw - 4, rh - 4, A('r', 0.62));
            stripes(2, 2, rw - 4, rh - 4, 'rgba(0,0,0,.22)', 8, 0);
            SR(1.5, 1.5, rw - 3, rh - 3, A('r'), 3);
          }),
          rx,
          ry
        );
      // the kind of breach, in the room, swapping solid and outline twice a second
      const rs = clamp(Math.min(g.cw * 0.16, g.ch * 0.17), 8, 16),
        cc = chip(['zw', rs.toFixed(1)].join('|'), rs * 5.6, rs * 1.4, () => {
          FR(0, 0, rs * 5.6, rs * 1.4, '#000');
          TS(kind.j, rs * 0.3, rs * 0.74, FM(rs * 0.95), A('r'), 0.4, 'left', 'middle');
          T(kind.w, rs * 2.3, rs * 0.76, fB(kind.w, rs * 3.1, rs * 0.75, 900), A('r'), 'left', 'middle');
        });
      if (rh > rs * 2.4 && rw > cc.w + 8 && (r !== origin || flip(lt, 4)))
        put(cc, rx + rw / 2 - cc.w / 2, ry + rh * 0.62 - cc.h / 2);
    }
    // the origin: a cross-hair on the room it started in
    if (lt >= t0) {
      const [rx, ry, rw, rh] = rr_(g, origin),
        cx = rx + rw / 2,
        cy = ry + rh * 0.62,
        q = Math.min(rw, rh) * 0.42;
      X.strokeStyle = A('w', 0.9);
      X.lineWidth = 1.5;
      X.beginPath();
      X.moveTo(cx - q, cy);
      X.lineTo(cx - q * 0.55, cy);
      X.moveTo(cx + q * 0.55, cy);
      X.lineTo(cx + q, cy);
      X.moveTo(cx, cy - q);
      X.lineTo(cx, cy - q * 0.55);
      X.moveTo(cx, cy + q * 0.55);
      X.lineTo(cx, cy + q);
      X.stroke();
    }
    // open passages between lost rooms run red too
    for (const p of interior)
      if (lt >= Math.max(tb.get(p.a), tb.get(p.b))) {
        const [px, py, pw, ph] = prect(g, p);
        FR(px - 1, py + 1, pw + 2, ph - 2, A('r', 0.62));
      }
    if (fail && lt >= fail.tin) {
      const [px, py, pw, ph] = prect(g, fail.p);
      FR(px - 1, py + 1, pw + 2, ph - 2, A('r', 0.62));
    }
  }

  function bulkheads(g, lt) {
    // every passage's bulkhead: open leaves tucked into the walls; closing ones run in; sealed ones whole
    const open = [];
    for (const p of ps) {
      const [s, kd] = bstate(p, lt),
        [px, py, pw, ph, bx, by] = prect(g, p),
        len = p.v ? pw : ph,
        f = s === 'O' ? 0.14 : s === 'S' ? 0.5 : s === 'F' ? 0.3 : [0.14, 0.24, 0.36, 0.5][kd],
        th = Math.max(4, Math.min(8, (p.v ? ph : pw) * 0.5));
      if (s === 'O') {
        open.push([p, len, th, bx, by]);
        continue;
      }
      const c =
        s === 'S'
          ? lt - p.ts < AF
            ? A('w')
            : A('g')
          : s === 'F'
            ? flip(lt, 12)
              ? A('r')
              : A('w')
            : flip(lt - p.tc, 12)
              ? A('b')
              : A('w');
      // the two leaves, each f of the opening, from opposite walls; sealed, one bar standing past both walls
      const a = len * f;
      if (s === 'S') {
        if (p.v) FR(bx - len / 2 - 4, by - th / 2 - 1, len + 8, th + 2, c);
        else FR(bx - th / 2 - 1, by - len / 2 - 4, th + 2, len + 8, c);
      } else if (p.v) {
        FR(bx - len / 2 - 2, by - th / 2, a + 2, th, c);
        FR(bx + len / 2 - a, by - th / 2, a + 2, th, c);
      } else {
        FR(bx - th / 2, by - len / 2 - 2, th, a + 2, c);
        FR(bx - th / 2, by + len / 2 - a, th, a + 2, c);
      }
      // the number tag lights with it
      const ns = clamp(Math.min(g.cw, g.ch) * 0.13, 8, 13),
        st = s === 'S' ? 'g' : s === 'F' ? 'r' : 'b',
        cc = chip(['bn', p.no, st, ns.toFixed(1)].join('|'), ns * 2, ns * 1.1, () => {
          FR(0, 0, ns * 2, ns * 1.1, A(st));
          T(pad(p.no), ns, ns * 0.6, FB(ns, 900), '#000', 'center', 'middle');
        }),
        lx = p.v ? bx + 10 : bx - cc.w / 2,
        ly = p.v ? by - ns * 0.55 : by - pth(g, p) / 2 - ns * 1.25;
      put(cc, lx, ly);
    }
    // the open ones in one pass
    X.fillStyle = A('a', 0.75);
    for (const [p, len, th, bx, by] of open) {
      const a = len * 0.14;
      if (p.v) {
        X.fillRect(bx - len / 2 - 2, by - th / 2, a + 2, th);
        X.fillRect(bx + len / 2 - a, by - th / 2, a + 2, th);
      } else {
        X.fillRect(bx - th / 2, by - len / 2 - 2, th, a + 2);
        X.fillRect(bx - th / 2, by + len / 2 - a, th, a + 2);
      }
    }
  }

  // the closing sequence: a row for each bulkhead, printed as its sequence starts; the list moves up a whole row
  // at a time once it is full. The count of sealed ones is printed on the field, at the right of the label
  function list([x, y, w, h], lt) {
    const y0 = y + 12,
      rh = clamp((h - 12) / 9, 22, 40),
      cap = Math.max(1, Math.floor((h - 12 + 4) / rh)),
      shown = seq.filter(p => lt >= p.tc),
      from = Math.max(0, shown.length - cap);
    shown.slice(from).forEach((p, i) => {
      const [s] = bstate(p, lt),
        wh = (s === 'S' && lt - p.ts < AF) || lt - p.tc < AF,
        blink = (s === 'C' && !flip(lt - p.tc, 6)) || (s === 'F' && !flip(lt, 6)),
        cc = chip(['row', p.no, s, wh, blink, w.toFixed(0), rh.toFixed(1)].join('|'), w - 20, rh - 4, () => {
          const hh = rh - 4,
            ww = w - 20,
            k = s === 'S' ? 'g' : s === 'F' ? 'r' : 'b',
            nw = hh * 2.3;
          // number block
          if (p.second) stripes(0, 0, nw, hh, A('a', 0.5), 5, 0);
          FR(p.second ? 3 : 0, p.second ? 3 : 0, p.second ? nw - 6 : nw, p.second ? hh - 6 : hh, A('a'));
          T(pad(p.no), nw / 2, hh * 0.55, FB(hh * 0.62, 900), '#000', 'center', 'middle');
          // where
          const loc = p.v
              ? `B${p.a.l + 1}/B${p.b.l + 1}  SHAFT ${SEC[p.s]}`
              : `B${p.a.l + 1}  ${SEC[p.a.s1]}–${SEC[p.b.s0]}`,
            lw = ww - nw - hh * 4.4 - 16;
          if (lw > 30) T(loc, nw + 10, hh * 0.56, fC(loc, lw, hh * 0.56), A('a', 0.95), 'left', 'middle');
          // state cell
          const sw = hh * 4.2,
            sx = ww - sw,
            word = s === 'S' ? 'SEALED' : s === 'F' ? 'FAILED' : 'CLOSING',
            solid = wh || !blink;
          if (solid) FR(sx, 0, sw, hh, wh ? A('w') : A(k));
          else SR(sx + 1, 1, sw - 2, hh - 2, A(k), 2);
          T(
            word,
            sx + sw / 2,
            hh * 0.56,
            fB('CLOSING', sw * 0.84, hh * 0.6, 900, 0.85),
            solid ? '#000' : A(k),
            'center',
            'middle',
            0.85
          );
        });
      put(cc, x + 10, y0 + i * rh);
    });
    const nS = seq.filter(p => p.ts != null && lt >= p.ts).length;
    T(
      `SEALED ${pad(nS)} / ${pad(seq.length - (fail ? 1 : 0))}`,
      x + w,
      y - LBL / 2 - 1,
      FB(LBL * 0.5, 900),
      '#000',
      'right',
      'middle'
    );
  }

  // the four readouts: in a row of cells (landscape, the strip under the cutaway) or stacked (portrait)
  function readouts([x, y, w, h], lt, port) {
    const b = bz(lt),
      f = Math.floor(lt * 24),
      jit = s => (hash(f * 0.37 + s) - 0.5) * (b > 0 && b < 1 ? 0.6 : 0.15),
      lineDip =
        fail && lt >= fail.tin ? clamp(1 - (lt - fail.tin) / 1.6, 0, 1) * clamp((lt - fail.tin) / 0.3, 0, 1) : 0,
      [tj, te, tu, tf, td] = kind.third,
      rows = [
        ['区画気圧', 'ZONE PRESS.', 'kPa', 101.3 + kind.p * b + jit(1), 1, 'r'],
        ['酸素濃度', 'ZONE O₂', '%', 20.9 + kind.o * b + jit(2) * 0.2, 1, 'r'],
        [tj, te, tu, Math.max(0, tf(b) + jit(3) * (td ? 0.1 : 8)), td, 'r'],
        ['外周気圧', 'LINE PRESS.', 'kPa', 101.3 + Math.sign(kind.p) * 7.5 * lineDip + jit(4) * 0.2, 1, 'g'],
      ],
      n = rows.length,
      off = A('a', 0.08);
    rows.forEach(([j, e, u, v, dp, k], i) => {
      const cw = port ? w - 20 : (w - 20) / n,
        ch = port ? (h - 16) / n : h - 16,
        cx = x + 10 + (port ? 0 : i * cw),
        cy = y + 8 + (port ? i * ch : 0),
        ls = clamp(port ? ch * 0.27 : ch * 0.13, 11, 22),
        dh = port ? Math.min(ch * 0.6, cw * 0.13) : Math.min(ch * 0.42, cw * 0.2),
        live = k === 'g' ? lineDip > 0 : b > 0 && b < 1,
        str = Math.abs(v)
          .toFixed(dp)
          .padStart(dp ? 5 : 4, '0'),
        c = k === 'g' ? (lineDip > 0.05 ? A('b') : A('g')) : b > 0 ? A('r') : A('w');
      X.strokeStyle = A('a', 0.5);
      X.lineWidth = 1;
      if (i) port ? L(cx, cy, cx + cw, cy) : L(cx, cy + 4, cx, cy + ch - 4);
      put(
        chip(['rl', i, cw.toFixed(0), ls.toFixed(1)].join('|'), port ? cw * 0.42 : cw - 16, ls * 2.6, () => {
          TS(j, 0, ls * 0.75, FM(ls), A('a'), 0.4, 'left', 'middle');
          T(e + '  ' + u, 0, ls * 2.0, FB(ls * 0.72, 800), A('a', 0.85), 'left', 'middle');
        }),
        cx + (port ? 0 : 10),
        port ? cy + ch * 0.18 : cy + 8
      );
      const cc = live && flip(lt, 6) && k === 'g' ? A('w') : c,
        ny = port ? cy + (ch - dh) / 2 : cy + ch - dh - 12;
      num7((v < 0 ? '-' : '') + str, cx + cw - 10, ny, dh, cc, off, 'right', dig(dh, cc, off));
    });
  }

  // the status's phase and words: [Japanese, English, colour, swapping]
  function phase(lt) {
    const fl = fail && lt >= fail.tf && lt < fail.tf + 1.2,
      sec = fail && lt >= fail.tf + 1.2 && lt < tC,
      st = lt >= tC ? 'done' : fl ? 'fail' : sec ? 'second' : lt >= t0 + 1.1 ? 'seal' : lt >= t0 ? 'alarm' : 'norm';
    return [
      st,
      ...{
        norm: ['全区画 正常', 'ALL SECTORS NORMAL', 'a', false],
        alarm: [kind.j + '検知', 'BREACH: ' + kind.e, 'r', flip(lt - t0, 5)],
        seal: ['隔壁閉鎖中', 'SEALING', 'b', false],
        fail: ['閉鎖不能', 'BULKHEAD FAILURE', 'r', fail && flip(lt - fail.tf, 5)],
        second: ['第二隔壁線', 'SECOND LINE', 'b', false],
        done: ['隔壁閉鎖 完了', 'BREACH CONTAINED', 'g', lt - tC > 1.2 || flip(lt - tC, 5)],
      }[st],
    ];
  }
  /* the status, printed in black on the field under the title: STATUS 状態 in a black block, the state's words
     beside it (swapping to field-coloured words on a black plate at 2.5 Hz when the state changes), a line under
     them (the block, the origin, the jammed bulkhead, or a cell per bulkhead of the sequence), and a black hazard
     stripe below the frame, running on twos. At the end the words fill the frame on two lines. */
  function status([x, y, w, h], lt, fc) {
    const [st, j, e, , inv] = phase(lt),
      lw = Math.min(w * 0.2, h * 0.95),
      px = x + lw + 18,
      pw = w - lw - 30,
      ink = inv ? fc : '#000';
    SR(x + 1.5, y + 1.5, w - 3, h - 3, '#000', 3);
    FR(x, y, lw, h, '#000');
    TI('STATUS', x + lw / 2, y + h * 0.36, fB('STATUS', lw * 0.8, h * 0.17, 900), fc, 'center', 'middle');
    TI('状態', x + lw / 2, y + h * 0.64, fM('状態', lw * 0.66, h * 0.22), fc, 'center', 'middle');
    stripes(x, y + h + 6, w, 12, '#000', 10, Math.floor(lt * 12) * 5);
    if (st === 'done') {
      if (inv) FR(px - 10, y + 10, x + w - px, h - 20, '#000');
      TI(j, px, y + h * 0.33, fM(j, pw, h * 0.36), ink, 'left', 'middle', 1, 1.5);
      TI(e, px, y + h * 0.73, fB(e, pw, h * 0.3, 900, 0.84), ink, 'left', 'middle', 0.84);
      return;
    }
    const jf = fM(j, pw * 0.42, h * 0.32),
      jw = MW(j, jf),
      ef = fB(e, pw - jw - 20, h * 0.28, 900, 0.84);
    if (inv) FR(px - 10, y + 10, x + w - px, h * 0.48, '#000');
    TI(j, px, y + h * 0.33, jf, ink, 'left', 'middle', 1, 1.2);
    TI(e, px + jw + 20, y + h * 0.34, ef, ink, 'left', 'middle', 0.84);
    const ly = y + h * 0.74,
      lh = h * 0.2;
    let sub = null;
    if (st === 'norm') sub = `BLOCK ${pad(blk)} // ${rooms.length} ROOMS ${ps.length} BULKHEADS`;
    else if (st === 'alarm') sub = `ORIGIN ${rname(origin)} // 発生区画`;
    else if (st === 'fail') sub = flip(lt, 6) ? `No.${pad(fail.p.no)} JAMMED // ${rname(fail.o)} LOST` : null;
    if (st === 'norm' || st === 'alarm' || st === 'fail') {
      if (sub) T(sub, px, ly, fB(sub, pw, lh * 0.9, 800), '#000', 'left', 'middle');
      return;
    }
    // sealed bulkheads, a cell each: black once sealed, swapping while closing, white for the jammed one
    const n = seq.length,
      q = pw / n;
    X.strokeStyle = '#000';
    X.lineWidth = 2;
    X.beginPath();
    seq.forEach((p, i) => {
      const [s] = bstate(p, lt),
        cx = px + i * q;
      if (s === 'S') FR(cx + 2, ly - lh / 2, q - 4, lh, '#000');
      else if (s === 'F') FR(cx + 2, ly - lh / 2, q - 4, lh, A('w'));
      else if (s === 'C' && flip(lt, 12)) FR(cx + 2, ly - lh / 2, q - 4, lh, '#000');
      else X.rect(cx + 3, ly - lh / 2 + 1, q - 6, lh - 2);
    });
    X.stroke();
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('al', lt >= t0, () => sfx('alarm'));
      for (const r of lost) once('r' + r.i, lt >= tb.get(r), () => chatS('field'));
      for (const p of seq) {
        once('c' + p.no, lt >= p.tc, () => chatS('relay'));
        if (p.ts != null) once('s' + p.no, lt >= p.ts, () => chatS('lock'));
      }
      if (fail) once('f', lt >= fail.tf, () => sfx('ng'));
      once('ok', lt >= tC, () => sfx('ok'));
      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port),
        lay = getLayer(dw, dh, Lo),
        fc = fieldC(FK[phase(lt)[0]]);
      // the screen prints in from the top in six steps on twos, over the field
      const rv = Math.min(1, Math.floor(lt * 12) / 6);
      blit(lay, rv, fc);
      if (rv < 1) return X.restore();
      const g = dgeo(Lo.dia);
      // the elapsed clock, in black on the field beside the BLOCK tag
      {
        const c = clockGeo(Lo.head),
          f = Math.floor(lt * 24),
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
          ch = c.h * 0.78,
          ghost = 'rgba(0,0,0,.16)';
        num7(clk, c.x + c.tw + 16, c.y + (c.h - ch) / 2, ch, '#000', ghost, 'left', dig(ch, '#000', ghost));
      }
      zone(g, lt);
      bulkheads(g, lt);
      list(Lo.list, lt);
      readouts(Lo.read, lt, port);
      status(Lo.stat, lt, fc);
      X.restore();
    },
  });
});
