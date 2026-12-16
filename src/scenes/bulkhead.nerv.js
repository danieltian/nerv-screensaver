import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, flickered, lbox } from '../core/draw.js';
import { big, cap, stage } from '../core/nerv.js';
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
// the era's orange: The End of Evangelion's own orange is nearly its red, so its amber stands in
const OR = () => (E.id === 'eoe' ? 'b' : 'a');
// the giant face at cap height h; a squeeze for it (Rebuild's face is condensed already)
const NF = h => FB(h / 0.72, 900),
  sq = x => (CEL() ? x : Math.min(1, x / 0.62));

/* Bulkhead control, NERV version: the hazard bands (3285 CAUTION: flat red and black bars, diagonal hazard stripes)
   on the bulkheads themselves: a row of giant shutter doors from edge to edge, each a flat orange slab with a
   hazard-striped bottom edge, roller slats across it and its number in giant black type.
   - the doorways under the open doors are black while every sector is normal; at the alarm the breach shows red in
     each (one white cel first; a flood rises from the floor in three drawings), in the second line's once the room
     beyond the jammed door is lost;
   - each door drops from the top in seven held steps on twos in the original's closing sequence, one white cel as
     it seals; in about 40 % (?v=fail|clean) one jams half-way and swaps red and black at 2.5 a second under a
     閉鎖不能 / FAILED box, and the second line (its doors set apart at the end of the row) drops round the room
     beyond it;
   - the kind of breach as one boxed word in a top corner, the state's word boxed at the foot, the SEALED count;
     it ends with every shutter down and a green band across them: BREACH CONTAINED / 隔壁閉鎖 完了, swapping for
     1.2 s, then held. (The End of Evangelion's orange is nearly its red, so there the doors are its amber.)
   Same random draws, timeline and sounds as the original (bulkhead.js). Its setup is copied (the block's rooms and
   passages included, though only the closing lines are drawn) so both versions show the same run. */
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

  // the state's phase and words: [phase, Japanese, English, colour, swapping] (as the original's)
  function phase(lt) {
    const fl = fail && lt >= fail.tf && lt < fail.tf + 1.2,
      sec = fail && lt >= fail.tf + 1.2 && lt < tC,
      st = lt >= tC ? 'done' : fl ? 'fail' : sec ? 'second' : lt >= t0 + 1.1 ? 'seal' : lt >= t0 ? 'alarm' : 'norm';
    return [
      st,
      ...{
        norm: ['全区画 正常', 'ALL SECTORS NORMAL', OR(), false],
        alarm: [kind.j + '検知', 'BREACH: ' + kind.e, 'r', flip(lt - t0, 5)],
        seal: ['隔壁閉鎖中', 'SEALING', OR(), false],
        fail: ['閉鎖不能', 'BULKHEAD FAILURE', 'r', fail && flip(lt - fail.tf, 5)],
        second: ['第二隔壁線', 'SECOND LINE', OR(), false],
        done: ['隔壁閉鎖 完了', 'BREACH CONTAINED', 'g', lt - tC > 1.2 || flip(lt - tC, 5)],
      }[st],
    ];
  }

  // the doors in the row: the first line by number, then the second line set apart
  const row = [...line1].sort((p, q) => p.no - q.no),
    row2 = [...line2].sort((p, q) => p.no - q.no),
    doors = [...row, ...row2];
  // the breach shows behind the first line's doors from the alarm on, behind the second line's once the room beyond
  // the jammed door is lost
  for (const p of doors) p.tr = p.second ? fail.tin : t0;
  // how far down a door is (0 open … 1 shut): seven steps on twos; the jammed one sticks past half
  function drop(p, lt) {
    const [s] = bstate(p, lt);
    if (s === 'O') return 0;
    if (s === 'S') return 1;
    if (s === 'F') return 4 / 7;
    const k = Math.min(7, Math.floor((lt - p.tc) * 12) + 1) / 7;
    return fail && p === fail.p ? Math.min(4 / 7, k) : k;
  }

  /* The layout: the doors in one row from edge to edge (two rows on a tall screen), the floor under them; the title
     and the breach's box over them, the state and the count under them. */
  const lays = new Map();
  function layout(w, h, port) {
    const key = Math.round(w) + 'x' + Math.round(h) + CEL() + fontKey();
    if (lays.has(key)) return lays.get(key);
    const M = port ? 40 : 50,
      top = port ? 250 : 128,
      bot = port ? h - 250 : h - 112,
      // two rows when one would make the doors more than seven times as tall as wide
      nr = (bot - top) / ((w - 2 * M - (doors.length - 1) * 16) / doors.length) > 7 ? 2 : 1,
      rg = 70, // between rows
      rh = (bot - top - (nr - 1) * rg) / nr,
      per = Math.ceil(doors.length / nr),
      PG = port ? 16 : 18, // the pillars between doors
      SG = port ? 44 : 64, // and before the second line
      D = [];
    for (let r = 0; r < nr; r++) {
      const ds = doors.slice(r * per, (r + 1) * per),
        gaps = ds.filter((p, i) => i > 0 && p === row2[0]).length,
        dw = (w - 2 * M - (ds.length - 1) * PG - gaps * SG) / ds.length,
        y0 = top + r * (rh + rg);
      let x = M;
      ds.forEach((p, i) => {
        if (i > 0 && p === row2[0]) x += SG;
        D.push({ p, x, y: y0, w: dw, h: rh });
        x += dw + PG;
      });
    }
    const dw = Math.min(...D.map(d => d.w)),
      hz = clamp(dw * 0.28, 30, 56),
      // the number, no taller than leaves the open door's stub (number and stripes) under a third of the doorway
      nz = Math.min(dw * 0.62, fit('88', NF, dw * 0.74, 999, sq(0.8)), (rh * 0.3 - hz) / 1.5),
      L = { M, D, top, bot, rh, nr, nz, hz, stub: nz * 1.5 + hz };
    lays.set(key, L);
    return L;
  }

  // one door: the doorway (black, or the breach's red), the slab dropped to its depth, the frame
  function door(d, L, lt, hz) {
    const { p, x, y, w, h } = d,
      O = A(OR()),
      Rd = A('r'),
      [s] = bstate(p, lt),
      e = y + L.stub + drop(p, lt) * (h - L.stub), // the slab's bottom edge
      failed = s === 'F',
      on = failed && flip(lt - fail.tf, 5),
      white = s === 'S' && lt < p.ts + AF,
      SC = white ? A('w') : failed ? (on ? Rd : '#000') : O,
      ink = failed && !on ? Rd : '#000';
    // the doorway: the breach once it has reached the room behind
    if (lt >= p.tr && e < y + h) {
      const b = lt - p.tr;
      if (b < AF) FR(x, e, w, y + h - e, A('w'));
      else if (kind.e === 'FLOODING') {
        const f = Math.min(1, (Math.floor((b - AF) * 12) + 1) / 3),
          fy = Math.max(e, y + h - h * f);
        FR(x, fy, w, y + h - fy, Rd);
      } else FR(x, e, w, y + h - e, Rd);
    }
    // the slab: flat, roller slats across it, the number over a hazard-striped edge
    FR(x, y, w, e - y, SC);
    if (failed && !on) {
      FR(x, e - 6, w, 6, Rd);
      FR(x, y, 6, e - y, Rd);
      FR(x + w - 6, y, 6, e - y, Rd);
    }
    X.fillStyle = ink;
    X.beginPath();
    for (let sy = e - hz - L.nz * 1.5 - 10; sy > y + 14; sy -= 46) X.rect(x, sy - 6, w, 6);
    X.fill();
    hz && stripeSet([[x, e - hz, w, hz]], ink, hz * 0.42);
    TI(pad(p.no), x + w / 2, e - hz - L.nz * 0.3, NF(L.nz), ink, 'center', 'alphabetic', sq(0.8));
  }

  // a word's cap height to fit maxW, a word's width (cached, so nothing is measured each frame)
  const fits = new Map(),
    fitH = (s, mw, mh, sx, ff = NF) => {
      const k = [s, Math.round(mw), Math.round(mh), sx, ff === NF, CEL(), fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, fit(s, ff, mw, mh, sx));
      return fits.get(k);
    },
    MF = z => FM(z, 900),
    wOf = (s, h, sx) => {
      const z = s.replace(/\d/g, '0'),
        k = [z, Math.round(h), sx, CEL(), fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, MW(z, NF(h)) * sx);
      return fits.get(k);
    };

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
        L = layout(w, h, port),
        O = A(OR()),
        [st, jp, en, k, inv] = phase(lt),
        hz = L.hz;
      for (const d of L.D) door(d, L, lt, hz);
      // the frames and the floors, fat
      X.fillStyle = O;
      X.beginPath();
      for (const d of L.D) {
        X.rect(d.x - 7, d.y - 7, d.w + 14, 7);
        X.rect(d.x - 7, d.y, 7, d.h);
        X.rect(d.x + d.w, d.y, 7, d.h);
      }
      for (let r = 0; r < L.nr; r++) X.rect(0, L.top + r * (L.rh + 70) + L.rh, w, 12);
      X.fill();
      // the jammed door's box, under its edge
      if (fail && lt >= fail.tf) {
        const d = L.D.find(q => q.p === fail.p),
          e = d.y + L.stub + (4 / 7) * (d.h - L.stub),
          fs = port ? 26 : 24;
        // red and white, swapping, on the breach's red
        const on = flip(lt - fail.tf, 5);
        lbox(
          '閉鎖不能 FAILED',
          clamp(d.x + d.w / 2, L.M + 140, w - L.M - 140),
          e + 24,
          fs + 4,
          on ? 'w' : 'r',
          on,
          'center',
          '#000'
        );
      }
      // the second line's label over its doors
      if (row2.length) {
        const d = L.D.find(q => q.p === row2[0]);
        T('SECOND LINE  第二隔壁線', d.x - 7, d.y - 22, FB(port ? 20 : 18, 900), O, 'left', 'alphabetic', 0.9);
      }

      // the title; the breach, one boxed word
      const fs = port ? 26 : 22;
      cap('BULKHEAD CONTROL', `隔壁制御   BLOCK ${pad(blk)}   B1–B${NL}`, L.M, port ? 50 : 28, fs, OR());
      if (lt >= t0)
        lbox(
          `${kind.j}  ${kind.e}`,
          w - L.M,
          port ? 150 : 28,
          port ? 34 : 30,
          'r',
          st !== 'alarm' || inv,
          'right',
          '#000'
        );
      else lbox('正常  NO BREACH', w - L.M, port ? 150 : 28, port ? 34 : 30, OR(), false, 'right', '#000');
      // the state and the count, under the floor
      const sealed = seq.filter(p => bstate(p, lt)[0] === 'S').length,
        tot = seq.filter(p => p.ts != null).length,
        fy = L.bot + 12,
        cnt = pad(sealed) + '/' + pad(tot),
        ch = port ? 100 : 62,
        sk = st === 'done' ? 'g' : k;
      lbox(`${jp}   ${en}`, L.M, fy + 26, port ? 28 : 26, sk, inv && st !== 'done', 'left', '#000');
      big(cnt, w - L.M, port ? h - 36 : fy + 26 + ch, ch, A(st === 'done' ? 'g' : OR()), 'right', sq(0.74));
      T(
        'SEALED',
        w - L.M - wOf(cnt, ch, sq(0.74)) - 16,
        port ? h - 36 - ch / 2 : fy + 40,
        FB(fs, 900),
        A(st === 'done' ? 'g' : OR()),
        'right',
        'middle',
        0.9
      );

      // the end: a band across the shut doors
      if (st === 'done') {
        const G = A('g'),
          ph = fitH('CONTAINED', w - 2 * L.M, 130, sq(0.62)), // portrait: two lines this tall
          bh = port ? 36 + 80 + 30 + ph + 30 + ph + 44 : 250,
          by = port ? h / 2 - bh / 2 : (L.top + L.bot) / 2 - bh / 2,
          c = inv ? '#000' : G;
        FR(0, by, w, bh, inv ? G : '#000');
        if (!inv) {
          FR(0, by, w, 10, G);
          FR(0, by + bh - 10, w, 10, G);
        }
        const en2 = 'BREACH CONTAINED',
          jp2 = '隔壁閉鎖 完了';
        if (!port) {
          const js = 64,
            eh = fitH(en2, w - 2 * L.M, bh - 60 - js * 1.3, sq(0.62));
          TI(jp2, w / 2, by + 30 + js, MF(js), c, 'center', 'alphabetic');
          big(en2, w / 2, by + bh - 34, eh, c, 'center', sq(0.62));
        } else {
          const js = 80,
            eh = ph;
          TI(jp2, w / 2, by + 36 + js, MF(js), c, 'center', 'alphabetic');
          big('BREACH', w / 2, by + 36 + js + 30 + eh, eh, c, 'center', sq(0.62));
          big('CONTAINED', w / 2, by + 36 + js + 60 + eh * 2, eh, c, 'center', sq(0.62));
        }
      }
      X.restore();
    },
  });
});
