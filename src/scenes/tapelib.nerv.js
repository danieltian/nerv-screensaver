import { X } from '../core/canvas.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { chance, clamp, flip, mkOnce, pad, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, fit, fontKey } from '../core/type.js';
import { FR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  NS = 16,
  ND = 4,
  DU = 1 / (ND + 0.62),
  vS = r => (r + 0.5) / NS,
  vD = d => (d + 0.5) * DU,
  VCAP = 1 - 0.31 * DU,
  V0 = 0.5;
const DST = {
  IDLE: ['待機', 'IDLE'],
  LOAD: ['装填', 'LOAD'],
  SEEK: ['検索', 'SEEK'],
  READ: ['読取', 'READ'],
  WRITE: ['書込', 'WRITE'],
  REWIND: ['巻戻', 'REWIND'],
  EJECT: ['排出', 'EJECT'],
  FAULT: ['異常', 'FAULT'],
};

// fit() and MW() remembered per string, font, width and font state: measured once, not on every frame
const MEMO = new Map();
const mem = (k, f) => {
  k += '|' + fontKey();
  let v = MEMO.get(k);
  if (v === undefined) MEMO.set(k, (v = f()));
  return v;
};
const fitB = (s, mw, sx = 0.62) => mem(`b|${s}|${Math.round(mw)}|${sx}`, () => fit(s, z => FB(z, 900), mw, 999, sx));
const fitM = (s, mw) => mem(`m|${s}|${Math.round(mw)}`, () => fit(s, z => FM(z, 900), mw, 999));
const mwK = (s, f) => mem(`w|${s}|${f}`, () => MW(s, f));

/* Tape library, NERV version: the START columns (93823) as tall slabs. The library is the screen: a wall of 48
   cartridges edge to edge, three racks of sixteen tall flat orange slabs like book spines, each with its volume's
   number big and vertical in black.
   - the accessor is a fat white bar on a fat rail under the wall, moving on twos; the requested cartridge lights
     white, the bar's arm reaches up to it in three drawings and the slab leaves the wall (an outline is left), the
     bar carries its number to a drive and reaches down into it;
   - the four drives are big boxed slots under the rail: the state word big (LOAD, SEEK, READ, REWIND, EJECT), the
     box solid orange while it reads, a stepped bar filling as it reads; the fourth is writing a backup all along.
     The CAP (the I/O station) is a narrow box after them;
   - the status boxed at the top right (STANDBY, RESTORING, LOAD FAULT red, SPARE COPY, RESTORE COMPLETE green), the
     restored count giant at the bottom right (02/03); in the fault variant (?v=fault|complete) a drive's load fails,
     its box swaps red and black, the bar takes the cartridge to the CAP (red) and fetches the spare copy;
   - it ends on a green RESTORE COMPLETE band across the wall, swapping at 2.5 a second and then held.
   Same random draws, timeline and sounds as the original (tapelib.js). */
EVN('tapelib', { tv: 1.3, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    fault = pin === 'fault' || (pin !== 'complete' && chance(0.35)),
    vault = ri(1, 9),
    arc = ri(1100, 9800),
    clk0 = ri(3600, 82000),
    job0 = ri(1200, 8700),
    rb0 = ri(100, 9900),
    used = new Set([rb0, rb0 + 1, rb0 + 2]),
    serial = () => {
      let n;
      do n = ri(100, 9999);
      while (used.has(n));
      used.add(n);
      return n;
    },
    vol = n => 'VOL-' + pad(n, 4);
  void clk0;

  /* ---------- the library's contents (as the original) ---------- */
  const slots = [];
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < NS; r++) {
      const e = chance(0.15);
      slots.push({ c, r, kind: e ? 'empty' : 'vol', label: e ? '' : vol(serial()), job: null });
    }
  const vols = () => shuffle(slots.filter(s => s.kind === 'vol'));
  const sel = [];
  for (const s of vols()) if (sel.length < 3 && !sel.some(q => q.c === s.c || Math.abs(q.r - s.r) < 3)) sel.push(s);
  for (const s of vols()) if (sel.length < 3 && !sel.includes(s)) sel.push(s);
  sel.forEach((s, i) => {
    s.kind = 'rs';
    s.label = vol(rb0 + i);
  });
  const cln = vols()[0];
  cln.kind = 'cln';
  cln.label = 'CLN-' + pad(ri(1, 9), 4);
  const bkS = vols()[0];
  bkS.kind = 'bk';
  const fi = fault ? ri(0, 1) : -1,
    cpS = fault ? vols()[0] : null;
  if (cpS) {
    cpS.kind = 'cpy';
    cpS.label = 'CPY-' + pad(rb0 + fi, 4);
  }
  const P = [0, 1, 2, 3].map(() => ({
      seek: snap(rr(0.42, 0.72)),
      read: snap(rr(1.25, 1.9)),
      sp: rr(0.08, 0.28),
      len: rr(0.45, 0.66),
      mb: ri(180, 790),
      b0: ri(1000, 9000),
    })),
    bk = { p0: rr(0.2, 0.42), rate: rr(0.016, 0.026), b0: ri(20000, 90000) };

  /* ---------- the schedule (as the original) ---------- */
  const T0 = 18 * AF;
  function sim(rs, nv) {
    const ops = [],
      dph = [[], [], [], []],
      J = sel.slice(0, nv).map((s, i) => ({
        i,
        slot: s,
        label: s.label,
        drive: i,
        fault: i === fi,
        ...P[i],
        read: snap(P[i].read * rs),
      })),
      spare = cpS
        ? { i: 3, slot: cpS, label: cpS.label, drive: fi, spare: true, ...P[3], read: snap(P[3].read * rs) }
        : null,
      fq = [...J],
      rq = [];
    let t = T0,
      v = V0;
    const move = v1 => {
        const d = Math.abs(v1 - v);
        if (d < 1e-4) return;
        const dt = Math.max(3 * AF, snap(0.12 + d * 0.62));
        ops.push({ k: 'move', t0: t, t1: t + dt, v0: v, v1 });
        t += dt;
        v = v1;
      },
      grip = (k, side, tg, j) => {
        ops.push({ k, t0: t, t1: t + 6 * AF, v, side, tg, j });
        t += 6 * AF;
        return t - 3 * AF;
      },
      ph = (d, t0, t1, st, j) => {
        const p = { t0, t1, st, j };
        dph[d].push(p);
        return p;
      };
    function fetch(j) {
      j.tF0 = t;
      move(vS(j.slot.r));
      j.mGet = grip('get', -1, { s: j.slot }, j);
      move(vD(j.drive));
      j.mIn = grip('put', 1, { d: j.drive }, j);
      let u = t;
      if (j.fault) {
        ph(j.drive, j.mIn, u + 12 * AF, 'LOAD', j);
        j.tFault = u += 12 * AF;
        j.ej = ph(j.drive, u, 1e9, 'FAULT', j);
        rq.push({ j, t: u + 6 * AF });
        return;
      }
      ph(j.drive, j.mIn, (u += 11 * AF), 'LOAD', j);
      j.tL1 = u;
      ph(j.drive, u, (u += j.seek), 'SEEK', j);
      j.tR0 = u;
      ph(j.drive, u, (u += j.read), 'READ', j);
      j.tR1 = u;
      ph(j.drive, u, (u += 10 * AF), 'REWIND', j);
      j.ej = ph(j.drive, u, 1e9, 'EJECT', j);
      rq.push({ j, t: u });
    }
    function ret(r) {
      const j = r.j;
      if (r.t > t) {
        ops.push({ k: 'idle', t0: t, t1: r.t, v });
        t = r.t;
      }
      move(vD(j.drive));
      j.mOut = grip('get', 1, { d: j.drive }, j);
      j.ej.t1 = j.mOut;
      if (j.fault) {
        move(VCAP);
        j.mBack = grip('put', 1, { cap: 1 }, j);
        fq.unshift(spare);
      } else {
        move(vS(j.slot.r));
        j.mBack = grip('put', -1, { s: j.slot }, j);
      }
    }
    for (let guard = 0; guard < 40; guard++) {
      const due = rq.filter(r => r.t <= t + 1e-6).sort((a, b) => b.j.fault - a.j.fault || a.t - b.t);
      if (fq.length && fq[0].spare) fetch(fq.shift());
      else if (due.length) {
        rq.splice(rq.indexOf(due[0]), 1);
        ret(due[0]);
      } else if (fq.length) fetch(fq.shift());
      else if (rq.length) {
        const r = rq.reduce((a, b) => (b.t < a.t ? b : a));
        rq.splice(rq.indexOf(r), 1);
        ret(r);
      } else break;
    }
    return { ops, dph, J: spare ? [...J, spare] : J, R: J, spare, tEnd: t + 3 * AF };
  }
  let S = null;
  for (const nv of [3, 2])
    for (const rs of [1, 0.85, 0.72, 0.6]) if (!S || S.tEnd > (fault ? 11.4 : 10.9)) S = sim(rs, nv);
  const { ops, dph } = S,
    J = S.J,
    RJ = S.R,
    fj = RJ.find(j => j.fault) || null,
    spare = S.spare,
    tEnd = S.tEnd,
    eff = i => (RJ[i].fault ? spare : RJ[i]);
  J.forEach(j => (j.slot.job = j));
  // the original's job queue draws its filler rows' serials and job numbers here: the same draws
  const rows = J.map(j => ({ k: 'rs', j }));
  rows.push({ k: 'bk' });
  for (let i = 0; rows.length < 8; i++) rows.push({ k: 'f', label: vol(serial()) });
  let jn = job0;
  rows.forEach(q => (q.no = jn += ri(1, 4)));

  /* ---------- state at a time (as the original) ---------- */
  const opAt = t => ops.find(o => t >= o.t0 && t < o.t1) || null;
  const carried = t => J.find(j => (t >= j.mGet && t < j.mIn) || (j.mOut != null && t >= j.mOut && t < j.mBack));
  function slotSt(s, t) {
    if (s.kind === 'empty') return ['E'];
    if (s.kind === 'bk') return ['O', 'DRV 4'];
    const j = s.job;
    if (!j || t < j.tF0) return ['L'];
    if (t < j.mGet) return ['T', flip(t, 8)];
    if (j.mBack != null && t >= j.mBack) return j.fault ? ['F'] : ['L'];
    if (t < j.mIn || (j.mOut != null && t >= j.mOut)) return ['O', 'ACC'];
    return ['O', 'DRV ' + (j.drive + 1)];
  }
  function drvAt(d, t) {
    if (d === 3) return { st: 'WRITE', pos: (bk.p0 + bk.rate * t) % 1 };
    for (const p of dph[d]) if (t >= p.t0 && t < p.t1) return { st: p.st, j: p.j, p };
    return { st: 'IDLE' };
  }
  const readF = (j, t) => (t < j.tR0 ? 0 : t >= j.tR1 ? 1 : (t - j.tR0) / (j.tR1 - j.tR0));
  function status(t) {
    if (t >= tEnd) return { j: '復元完了', e: 'RESTORE COMPLETE', k: 'g', t0: tEnd, sub: `${RJ.length} VOLUMES` };
    if (fj && t >= fj.tFault && t < fj.mBack)
      return { j: '装填異常', e: 'LOAD FAULT', k: 'r', t0: fj.tFault, sub: fj.label };
    if (fj && t >= fj.mBack && t < spare.mIn)
      return { j: '予備取出', e: 'SPARE COPY', k: 'b', t0: fj.mBack, sub: spare.label };
    if (t >= T0)
      return { j: '復元中', e: 'RESTORING', k: 'a', t0: fj && t >= spare.mIn ? spare.mIn : T0, sub: 'ARC-' + arc };
    return { j: '待機', e: 'STANDBY', k: 'a', t0: 0, sub: 'ARC-' + arc };
  }
  /* ---------- layout ----------
     The wall from under the title to just over the rail, edge to edge; the drives and the CAP hang under the rail at
     the left (across the screen on a tall one), the restored count beside them (under them on a tall one). */
  function lay(w, h, port) {
    const m = port ? 30 : 44,
      gap = port ? 12 : 16,
      capW = port ? 90 : 96;
    let wy0, rail, dy0, dy1, DW, cnt;
    if (!port) {
      wy0 = 146;
      rail = h - 186;
      dy0 = rail + 32;
      dy1 = h - 36;
      DW = clamp(w - 2 * m - 440, 560, 1500);
      cnt = [w - m, h - 36, 112, 'right'];
    } else {
      // (a short tall screen, a tablet, gives the wall more of its height: smaller drives and count)
      const k = clamp((h - 1200) / 750, 0, 1);
      wy0 = 222;
      rail = h - 460 - 100 * k;
      dy0 = rail + 32;
      dy1 = rail + 212 + 40 * k;
      DW = w - 2 * m;
      cnt = [w - m, h - 50, 130 + 60 * k, 'right'];
    }
    const wy1 = rail - 30,
      g = port ? 16 : 14,
      rh = (wy1 - wy0 - 2 * g) / 3,
      p = (w - 2 * m) / NS,
      sw = p - (port ? 6 : 10),
      dw = (DW - capW - ND * gap) / ND,
      dx = d => m + d * (dw + gap),
      capX = m + DW - capW;
    return { m, port, wy0, wy1, rail, g, rh, p, sw, dy0, dy1, dw, dx, capW, capX, cnt, w, h };
  }
  // where the accessor's bar is along the rail for a lane position v (a slot's row, a drive, the CAP, its home)
  function xOf(G, v) {
    for (let r = 0; r < NS; r++) if (Math.abs(v - vS(r)) < 1e-9) return G.m + (r + 0.5) * G.p;
    for (let d = 0; d < ND; d++) if (Math.abs(v - vD(d)) < 1e-9) return G.dx(d) + G.dw / 2;
    if (Math.abs(v - VCAP) < 1e-9) return G.capX + G.capW / 2;
    return G.m + v * (G.w - 2 * G.m);
  }
  function accX(G, t) {
    if (t < T0) return xOf(G, V0);
    for (const o of ops)
      if (t < o.t1)
        return o.k === 'move'
          ? xOf(G, o.v0) + (xOf(G, o.v1) - xOf(G, o.v0)) * sm(clamp((t - o.t0) / (o.t1 - o.t0), 0, 1))
          : xOf(G, o.v);
    const o = ops[ops.length - 1];
    return xOf(G, o.k === 'move' ? o.v1 : o.v);
  }
  // a slot's look: E empty, L in, T requested (white), O out on its job (an outline), B out in drive 4 (the backup),
  // F rejected to the CAP (a red outline)
  function vis(s, t) {
    const [st] = slotSt(s, t);
    if (st === 'E') return 'E';
    if (s.kind === 'bk') return 'B';
    return st;
  }
  const lab = s => (s.kind === 'cln' ? 'CLN' : s.label.slice(4));

  // the wall, in its own units from its top left: 48 tall slabs, each volume's number vertical in black
  function paintWall(G, st) {
    // the label runs down from the slab's top to its black band, as large as that and the slab's width allow
    const room = G.rh - G.sw * 0.72 - 14,
      lf = FB(Math.min(G.sw * 0.6, fitB('8888', room, 0.8) * 0.72) / 0.72, 900);
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < NS; r++) {
        const i = c * NS + r,
          v = st[i],
          x = r * G.p + (G.p - G.sw) / 2,
          y = c * (G.rh + G.g);
        if (v === 'E') continue;
        if (v === 'O' || v === 'B' || v === 'F') {
          pen(A(v === 'F' ? 'r' : v === 'O' ? 'w' : 'a'), 6);
          X.strokeRect(x + 3, y + 3, G.sw - 6, G.rh - 6);
          continue;
        }
        FR(x, y, G.sw, G.rh, A(v === 'T' ? 'w' : 'a'));
        X.save();
        X.translate(x + G.sw / 2, y + G.sw * 0.3);
        X.rotate(Math.PI / 2);
        T(lab(slots[i]), 0, 0, lf, '#000', 'left', 'middle', 0.8);
        X.restore();
        FR(x, y + G.rh - G.sw * 0.42, G.sw, 6, '#000');
      }
  }

  // a drive: a big boxed slot under the rail
  function drive(G, d, lt) {
    const x = G.dx(d),
      y = G.dy0,
      bw = G.dw,
      bh = G.dy1 - G.dy0,
      ds = drvAt(d, lt),
      [jp, en] = DST[ds.st],
      act = ds.st !== 'IDLE',
      flt = ds.st === 'FAULT',
      solid = ds.st === 'READ' || (flt && flip(lt, 5)),
      c = flt ? A('r') : A('a', act ? 1 : 0.5),
      ink = solid ? '#000' : c,
      pd = Math.min(16, bw * 0.08);
    if (solid) FR(x, y, bw, bh, c);
    pen(c, 6);
    X.strokeRect(x + 3, y + 3, bw - 6, bh - 6);
    const sf = Math.min(22, bh * 0.17);
    T(`DRIVE ${d + 1}`, x + pd, y + pd + sf * 0.8, FB(sf, 900), ink, 'left', 'alphabetic', 0.85);
    T(jp, x + bw - pd, y + pd + sf * 0.8, FM(sf * 0.95, 900), ink, 'right');
    const ez = Math.min(bh * 0.3, fitB(en, bw - 2 * pd, 0.75) * 0.72);
    T(en, x + pd, y + bh * 0.62, FB(ez / 0.72, 900), ink, 'left', 'alphabetic', 0.75);
    const j = d === 3 ? null : ds.j;
    T(d === 3 ? bkS.label : j ? j.label : 'NO CARTRIDGE', x + pd, y + bh - pd - 12, FC(sf * 0.9, 700), ink);
    if (ds.st === 'READ') {
      const n = Math.floor(readF(j, lt) * 8 + 1e-6);
      for (let k = 0; k < 8; k++) {
        const sx = x + pd + (k * (bw - 2 * pd)) / 8;
        if (k < n) FR(sx, y + bh - pd - 6, (bw - 2 * pd) / 8 - 4, 8, '#000');
      }
    }
  }

  const dur = Math.max(9.5, tEnd + 2.3),
    wall = {};
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const oNow = opAt(lt);
      ops.forEach((o, i) => {
        if (o.k === 'move') once('o' + i, lt >= o.t0, () => sfx('servo'));
        else if (o.k === 'get') once('o' + i, lt >= o.t0 + 3 * AF, () => sfx('ratchet'));
        else if (o.k === 'put') once('o' + i, lt >= o.t0 + 3 * AF, () => sfx('relay'));
      });
      if (oNow && oNow.k === 'move') chatS('stepper');
      J.forEach((j, i) => {
        once('ld' + i, lt >= j.mIn, () => sfx('tape'));
        if (j.tR0 != null) once('sk' + i, lt >= j.tL1, () => chatS('tape'));
        if (j.tR1 != null) once('rw' + i, lt >= j.tR1, () => sfx('tape'));
      });
      if (fj) {
        once('flt', lt >= fj.tFault, () => sfx('ng'));
        once('cap', lt >= fj.mBack, () => sfx('stamp'));
      }
      once('end', lt >= tEnd, () => (sfx('ok'), sfx('stamp')));

      const { w, h, port } = stage(),
        G = lay(w, h, port),
        tq = quant(lt, 12),
        W2 = w - 2 * G.m;

      // the wall (a cached picture: it changes only when a slot does)
      {
        const st = slots.map(s => vis(s, tq)),
          wh = G.wy1 - G.wy0;
        X.save();
        X.translate(G.m, G.wy0);
        const L = boardLayer(wall, W2, wh, st.join('') + '|' + fontKey(), () => paintWall(G, st));
        X.restore();
        putBoard(L);
      }

      // the rail, the drives, the CAP
      FR(G.m, G.rail - 5, W2, 10, A('a'));
      for (let d = 0; d < ND; d++) drive(G, d, lt);
      {
        const x = G.capX,
          y = G.dy0,
          cw = G.capW,
          ch = G.dy1 - G.dy0,
          rej = fj && tq >= fj.mBack,
          on = rej && (lt - fj.mBack > 1.2 || flip(lt - fj.mBack, 5)),
          c = A(rej ? 'r' : 'a', rej ? 1 : 0.5),
          ink = on ? '#000' : c;
        if (on) FR(x, y, cw, ch, c);
        pen(c, 6);
        X.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
        T('CAP', x + cw / 2, y + 34, FB(22, 900), ink, 'center', 'alphabetic', 0.85);
        T('I/O', x + cw / 2, y + 60, FC(18, 700), ink, 'center');
        if (rej) {
          const s = fj.label.slice(4),
            z = Math.min(ch * 0.3, fitB(s, cw - 18, 0.8) * 0.72);
          T(s, x + cw / 2, y + ch - 16, FB(z / 0.72, 900), ink, 'center', 'alphabetic', 0.8);
        }
      }

      // the accessor: its arm reaching up into the wall or down into a drive in three drawings, the bar on the rail
      {
        const x = accX(G, tq),
          o = opAt(tq),
          cj = carried(tq),
          bw = Math.max(G.p * 1.8, 120),
          bh = port ? 56 : 50,
          y0 = G.rail - bh / 2;
        if (o && (o.k === 'get' || o.k === 'put')) {
          const f = clamp(Math.floor((tq - o.t0) * 12 + 1e-6), 0, 2),
            ext = [0.5, 1, 0.5][f];
          if (o.side < 0) {
            const ty = G.wy0 + o.tg.s.c * (G.rh + G.g) + G.rh * 0.5,
              L = (y0 - ty) * ext;
            FR(x - 9, y0 - L, 18, L, A('w'));
          } else {
            const L = (G.dy0 + 20 - (y0 + bh)) * ext;
            FR(x - 9, y0 + bh, 18, L, A('w'));
          }
        }
        const red = cj && cj.fault && tq >= cj.tFault;
        FR(x - bw / 2, y0, bw, bh, A(red ? 'r' : 'w'));
        if (cj) {
          const s = cj.label.slice(4),
            z = Math.min(bh * 0.7, fitB(s, bw - 20, 0.8) * 0.72);
          T(s, x, y0 + bh / 2 + z / 2, FB(z / 0.72, 900), '#000', 'center', 'alphabetic', 0.8);
        } else {
          pen('#000', 6);
          X.beginPath();
          X.moveTo(x, y0 + 8);
          X.lineTo(x, y0 + bh - 8);
          X.stroke();
        }
      }

      // the end: a green RESTORE COMPLETE band across the wall's middle rack
      if (lt >= tEnd) {
        const on = lt - tEnd > 1.2 || flip(lt - tEnd, 5),
          F = on ? A('g') : '#000',
          ink = on ? '#000' : A('g'),
          by = G.wy0 + G.rh + G.g - 12,
          bh = G.rh + 24;
        FR(0, by - 12, w, bh + 24, '#000');
        FR(0, by, w, bh, F);
        if (!port) {
          const z = Math.min(bh * 0.62, fitB('RESTORE COMPLETE', W2 * 0.94) * 0.72);
          big('RESTORE COMPLETE', w / 2, by + bh / 2 + z / 2, z, ink, 'center');
        } else {
          const z = Math.min(bh * 0.36, fitB('COMPLETE', W2 * 0.94) * 0.72);
          big('RESTORE', w / 2, by + bh / 2 - z * 0.18, z, ink, 'center');
          big('COMPLETE', w / 2, by + bh / 2 + z * 1.18, z, ink, 'center');
        }
      }

      // the title, the status, the restored count
      const ts = port ? 38 : 30;
      cap('TAPE LIBRARY', `磁気テープ保管庫   VAULT ${vault} // ARC-${arc}`, G.m, 40, ts, 'a');
      {
        const s = status(lt),
          since = lt - s.t0,
          inv = s.k === 'r' ? flip(since, 5) : s.e === 'STANDBY' ? false : since > 0.84 || flip(since, 5),
          fs = port ? 44 : 36;
        lbox(s.e, w - G.m, 40, fs, s.k, inv, 'right', '#000');
        T(`${s.j}   ${s.sub}`, w - G.m, 40 + fs * 1.45 + fs * 0.75, FC(fs * 0.6, 700), A(s.k), 'right');
      }
      {
        const nRest = RJ.filter((j, i) => lt >= eff(i).tR1).length,
          [cx, cy, cz, al] = G.cnt,
          k = lt >= tEnd ? 'g' : 'a';
        big(`${pad(nRest)}/${pad(RJ.length)}`, cx, cy, cz, A(k), al, 0.7);
        T('VOLUMES RESTORED  復元', cx, cy - cz - (port ? 26 : 18), FC(port ? 26 : 20, 700), A(k), al);
      }
      X.restore();
    },
  });
});
