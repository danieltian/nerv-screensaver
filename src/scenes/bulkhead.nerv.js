import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, T, TI } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox } from '../core/draw.js';
import { pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  CL = 14 * AF; // a bulkhead's closing time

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

// diagonal stripes over every rectangle of rs at once (one clip, one fill)
function stripeSet(rs, c, s) {
  if (!rs.length) return;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  X.save();
  X.beginPath();
  for (const [x, y, w, h] of rs) {
    X.rect(x, y, w, h);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w);
    y1 = Math.max(y1, y + h);
  }
  X.clip();
  const p = s * 2,
    hh = y1 - y0;
  X.fillStyle = c;
  X.beginPath();
  for (let i = -hh - p; i < x1 - x0 + hh; i += p) {
    X.moveTo(x0 + i, y1);
    X.lineTo(x0 + i + s, y1);
    X.lineTo(x0 + i + s + hh, y0);
    X.lineTo(x0 + i + hh, y0);
    X.closePath();
  }
  X.fill();
  X.restore();
}

/* Bulkhead control, NERV version: the MAGI line shot (v4-S32, stills 103217 / 118476): a thin line drawing in a
   frame, giant Mincho at its top corners (隔壁 / 閉鎖), a code block under the left one, a boxed state under the
   right one.
   - the drawing is the block's cutaway: rooms on a grid of sectors and levels, thin outlines, the corridors and
     shafts between them; the breach starts in one room (a white cross-hair) and spreads room by room, each room one
     white cel, then red hatching (flooding rises from the floor in three drawings);
   - the bulkheads round the lost rooms are numbered and drop across their passages in sequence: three drawings on
     twos, swapping orange and red, then a solid red door; in about 40 % (?v=fail|clean) one jams half-closed
     (FAILED, swapping red and white), the room beyond is lost and a second line closes round it;
   - the code block carries the block, the levels, the kind of breach, its origin and two live readouts (the zone's
     pressure and the breach's own measure); one count (SEALED) and the state's words: 全区画 正常, the breach,
     隔壁閉鎖中, 閉鎖不能, 第二隔壁線, and 隔壁閉鎖 完了 / BREACH CONTAINED at the end.
   Same block, breach, timing, variants and sounds as the original (bulkhead.js), whose setup is copied so both
   versions show the same run. The colour field, the closing-sequence list and two of the four readouts go. */
EVN('bulkhead', { tv: 1.2, eoe: 1.5, rb: 1 }, 'battle', () => {
  // ---- copied from bulkhead.js: the same random draws in the same order ----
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
  // ---- end of the copied setup ----

  // the state's phase and words: [Japanese, English, colour, swapping] (as the original's)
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

  // the layout: the corner kanji, the code block, the framed drawing, the count and the state
  function geo(w, h, port) {
    if (!port) {
      const sw = clamp(w * 0.22, 250, 360),
        ks = Math.min(150, (sw - 40) / 2),
        fr = [sw + 10, 40, w - 2 * sw - 20, h - 80];
      return { port, M: 50, ks, fr, code: [50, 250], cnt: [50, h - 170], st: [w - 50, h - 110] };
    }
    const ks = 150,
      fr = [40, 520, w - 80, h - 860];
    return { port, M: 50, ks, fr, code: [50, 250], cnt: [50, h - 300], st: [w - 50, h - 190] };
  }
  // the drawing's grid inside the frame: sector letters over it, level names down its left
  function dgeo([x, y, w, h]) {
    const lab = 54,
      top = 40,
      gx = x + lab,
      gy = y + top,
      gw = w - lab - 20,
      gh = h - top - 20,
      cw = gw / NS,
      ch = gh / NL;
    return { gx, gy, gw, gh, cw, ch, hx: Math.min(cw * 0.12, 18), hy: Math.min(ch * 0.14, 18) };
  }
  const rr_ = (g, r) => [
    g.gx + r.s0 * g.cw + g.hx,
    g.gy + r.l * g.ch + g.hy,
    (r.s1 - r.s0 + 1) * g.cw - 2 * g.hx,
    g.ch - 2 * g.hy,
  ];
  const pth = (g, p) => (p.v ? Math.min(g.cw * 0.22, 26) : Math.min(g.ch * 0.26, 26));
  // a passage's rectangle and the centre of its bulkhead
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

  function drawing(g, lt) {
    const O = A('a'),
      Rd = A('r');
    // the sector letters and level names
    for (let s = 0; s < NS; s++) T(SEC[s], g.gx + (s + 0.5) * g.cw, g.gy - 16, FB(18, 900), O, 'center', 'middle');
    for (let l = 0; l < NL; l++)
      T('B' + (l + 1), g.gx - 14, g.gy + (l + 0.5) * g.ch, FB(18, 900), O, 'right', 'middle');
    // the lost rooms: white for one anime frame, then red hatching (or a flood rising in three drawings on twos)
    const hatch = [];
    for (const r of lost) {
      const t = tb.get(r);
      if (lt < t) continue;
      const [rx, ry, rw, rh] = rr_(g, r),
        e = lt - t;
      if (e < AF) FR(rx, ry, rw, rh, A('w'));
      else if (kind.e === 'FLOODING') {
        const f = Math.min(1, (Math.floor((e - AF) * 12) + 1) / 3);
        FR(rx, ry + rh * (1 - f), rw, rh * f, Rd);
      } else hatch.push([rx, ry, rw, rh]);
    }
    stripeSet(hatch, Rd, 7);
    // the rooms and the passages, thin
    pen(O, 2);
    X.beginPath();
    for (const r of rooms) X.rect(...rr_(g, r));
    for (const p of ps) {
      const [x, y, w, h] = prect(g, p);
      if (p.v) {
        X.moveTo(x, y);
        X.lineTo(x, y + h);
        X.moveTo(x + w, y);
        X.lineTo(x + w, y + h);
      } else {
        X.moveTo(x, y);
        X.lineTo(x + w, y);
        X.moveTo(x, y + h);
        X.lineTo(x + w, y + h);
      }
    }
    X.stroke();
    pen(Rd, 3);
    X.beginPath();
    for (const r of lost) if (lt >= tb.get(r) + AF) X.rect(...rr_(g, r));
    X.stroke();
    // the origin: a cross-hair
    if (lt >= t0) {
      const [rx, ry, rw, rh] = rr_(g, origin),
        cx = rx + rw / 2,
        cy = ry + rh / 2,
        q = Math.min(rw, rh) * 0.42;
      pen(A('w'), 2);
      X.beginPath();
      X.moveTo(cx - q, cy);
      X.lineTo(cx - q * 0.3, cy);
      X.moveTo(cx + q * 0.3, cy);
      X.lineTo(cx + q, cy);
      X.moveTo(cx, cy - q);
      X.lineTo(cx, cy - q * 0.3);
      X.moveTo(cx, cy + q * 0.3);
      X.lineTo(cx, cy + q);
      X.stroke();
      SR(cx - q * 0.3, cy - q * 0.3, q * 0.6, q * 0.6, A('w'), 2);
    }
    // the bulkheads of the closing lines: a door dropping across its passage, its number beside it
    for (const p of seq) {
      const [s, k] = bstate(p, lt),
        [x, y, w, h, cx, cy] = prect(g, p),
        T_ = 10,
        f = s === 'O' ? 0 : s === 'S' ? 1 : s === 'F' ? 0.55 : k / 3,
        c = s === 'F' ? (flip(lt - fail.tf, 5) ? Rd : A('w')) : s === 'C' ? (flip(lt, 12) ? Rd : O) : Rd;
      if (!p.v) {
        const y0 = y - 8,
          hh = h + 16;
        SR(cx - T_ / 2, y0, T_, hh, s === 'O' ? A('a', 0.8) : c, 2);
        if (f > 0) FR(cx - T_ / 2, y0, T_, hh * f, c);
      } else {
        const x0 = x - 8,
          ww = w + 16;
        SR(x0, cy - T_ / 2, ww, T_, s === 'O' ? A('a', 0.8) : c, 2);
        if (f > 0) FR(x0, cy - T_ / 2, ww * f, T_, c);
      }
      const lx = p.v ? x + w + 12 : cx,
        ly = p.v ? cy - 12 : y - 40,
        lk = s === 'O' ? 'a' : s === 'F' ? 'r' : s === 'S' ? 'r' : 'a';
      lbox(pad(p.no), lx, ly, 15, lk, s === 'S' || s === 'F', p.v ? 'left' : 'center');
      if (s === 'F')
        lbox('FAILED', lx, p.v ? ly + 26 : y + h + 12, 15, 'r', flip(lt - fail.tf, 5), p.v ? 'left' : 'center');
    }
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

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        O = A('a'),
        [st, jp, en, k, inv] = phase(lt);
      // the frame and the drawing in it
      SR(g.fr[0], g.fr[1], g.fr[2], g.fr[3], O, 3);
      drawing(dgeo(g.fr), lt);
      // the corner kanji, the state boxed under the right one
      TI('隔壁', g.M, 40 + g.ks, FM(g.ks, 900), O, 'left', 'alphabetic');
      TI('閉鎖', w - g.M, 40 + g.ks, FM(g.ks, 900), O, 'right', 'alphabetic');
      FR(g.M, 40 + g.ks + 18, g.ks * 2, 5, A('g'));
      FR(w - g.M - g.ks * 2, 40 + g.ks + 18, g.ks * 2, 5, A('g'));
      lbox(jp, w - g.M, 40 + g.ks + 40, 30, k, inv, 'right');
      // the code block: the block, its particulars, two live readouts
      {
        const [cx, cy] = g.code,
          b = bz(lt),
          f = Math.floor(lt * 24),
          jit = s => (hash(f * 0.37 + s) - 0.5) * (b > 0 && b < 1 ? 0.6 : 0.15),
          [, te, tu, tf, td] = kind.third,
          zp = 101.3 + kind.p * b + jit(1),
          tv = Math.max(0, tf(b) + jit(3) * (td ? 0.1 : 8)),
          ck = b > 0 ? 'r' : 'a',
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
        T(`CODE : ${pad(blk * 7 + 101, 3)}`, cx, cy + 24, FB(34, 800), O, 'left', 'alphabetic', 0.82);
        const lines = [
          [`BLOCK : ${pad(blk)}`, 'a'],
          [`LEVELS : B1 - B${NL}`, 'a'],
          [`BREACH : ${lt >= t0 ? kind.e : '----'}`, lt >= t0 ? 'r' : 'a'],
          [`ORIGIN : ${lt >= t0 ? rname(origin) : '----'}`, lt >= t0 ? 'r' : 'a'],
          [`ZONE PRESS : ${zp.toFixed(1).padStart(5, '0')} kPa`, ck],
          [`${te} : ${tv.toFixed(td).padStart(td ? 5 : 4, '0')} ${tu}`, ck],
          [`T+ ${clk}`, 'a'],
        ];
        lines.forEach(([s, kk], i) => T(s, cx, cy + 62 + i * 28, FT(21), A(kk), 'left', 'alphabetic'));
      }
      // the count and the state in English
      const sealed = seq.filter(p => bstate(p, lt)[0] === 'S').length,
        tot = seq.filter(p => p.ts != null).length;
      mbox(
        [
          ['SEALED', 0.7],
          [pad(sealed) + ' / ' + pad(tot), 1.6],
        ],
        g.cnt[0],
        g.cnt[1],
        34,
        st === 'done' ? 'g' : 'a'
      );
      lbox(en, g.st[0], g.st[1], port ? 34 : 30, k, inv, 'right');
      X.restore();
    },
  });
});
