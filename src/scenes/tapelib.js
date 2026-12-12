import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, pad, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, fit, fontKey } from '../core/type.js';
import { FR, L, SR, brackets, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Tape library (磁気テープ保管庫): an original plan screen in the 1995 monitors' vocabulary, not drawn after a
   reference shot. Laid out as columns filling the width (layout K, 2026-12-11):
   - three cartridge racks, A B C, each a column of 16 numbered slots: a cartridge end-on with its white VOL-nnnn
     label and barcode, an empty slot dashed, a slot whose cartridge is out hatched with where it went (→ DRV 2,
     → ACC); the slot the accessor is bound for flashes;
   - the accessor's lane: two rails with rack teeth, the rack rows ticked down one side and the drive mouths and the
     CAP (the I/O station) down the other. The picker steps up and down it on twos, reaches out with its gripper in
     four drawings, and carries the cartridge in its cradle; small markers in every gutter show the row it is on;
   - the drive bay: DRIVE 1–4, each with its state block (LOAD, SEEK, READ, WRITE, REWIND, EJECT), the cartridge in
     its mouth, two reels turning on twos whose tape packs trade size as the tape runs, the block counter and a bar.
     DRIVE 4 writes a backup the whole time; below the drives, the CAP;
   - the job queue: RESTORE and BACKUP jobs with their volume, destination, state and percent;
   - the status in a column of its own at the right, full height: a plate with the state's kanji stacked down it and
     its English run down the side (swapping solid and outline at 2.5 Hz for a moment at each change), a ladder of
     the mount stages (FETCHED, MOUNTED, READ, RETURNED) with a cell per volume, and the counters;
   - the title small at the top left corner, the library's particulars and the accessor's position beside it.
   The arc: a MAGI archive restore of three consecutive volumes (two, if three would run past the scene's 9–14 s) runs
   as a pipeline of mounts. The accessor fetches a volume, a drive loads, seeks and reads it, and the accessor fetches
   the next meanwhile; read volumes rewind and are put back. It ends on 復元完了 RESTORE COMPLETE. In about a third of
   the showings (?v=fault|complete pins it) one cartridge fails to load: LOAD FAULT // VOL-nnnn, the accessor takes it
   to the CAP and fetches the spare copy (CPY-nnnn) from the copy pool. The whole run is scheduled in the factory, so
   a frozen frame repeats.
   Portrait: the racks, lane and bay across the top, the queue and the status side by side below.
   Frame cost: the board is one layer the size of the canvas; each part of it is redrawn only when what it shows
   changes (most of them a few times a showing, the turning drives on twos); only the picker is drawn every frame. */

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  NS = 16, // slots in a rack
  ND = 4, // drives
  DU = 1 / (ND + 0.62), // a drive's share of the bay's height; the CAP takes the rest
  vS = r => (r + 0.5) / NS, // the lane's position (0 top, 1 bottom) of a rack row, a drive's mouth, the CAP
  vD = d => (d + 0.5) * DU,
  VCAP = 1 - 0.31 * DU,
  V0 = 0.5; // where the accessor parks

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). */
function space() {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
// draw into an offscreen canvas the size of the drawing target, with X, W and H pointing at it
function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H);
  try {
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    fn();
  } finally {
    back();
  }
}
// fonts fitted to a width and a height, memoised (measuring text is the dear part of fitting)
const FZ = new Map(),
  fz = (k, f) => {
    const key = k + '|' + E.id + '|' + fontKey();
    let v = FZ.get(key);
    if (v === undefined) {
      if (FZ.size > 4000) FZ.clear();
      FZ.set(key, (v = f()));
    }
    return v;
  },
  q1 = v => v.toFixed(1),
  fB = (s, mw, ms, w = 900, sx = 1) =>
    FB(
      fz(`B${w}|${s}|${q1(mw)}|${q1(ms)}|${sx}`, () => fit(s, z => FB(z, w), mw, ms, sx)),
      w
    ),
  fM = (s, mw, ms) => FM(fz(`M|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, z => FM(z), mw, ms))),
  fC = (s, mw, ms) =>
    FC(
      fz(`C|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, z => FC(z, 700), mw, ms)),
      700
    ),
  fT = (s, mw, ms) => FT(fz(`T|${s}|${q1(mw)}|${q1(ms)}`, () => fit(s, FT, mw, ms)));
// a label's barcode, the same bars every time
function barcode(s, x, y, w, h, c) {
  let n = 7;
  for (const ch of s) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  X.fillStyle = c;
  for (let px = x; px < x + w - 1;) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    const bw = 0.7 + ((n >>> 8) % 3) * 0.7;
    X.fillRect(px, y, Math.min(bw, x + w - px), h);
    px += bw + 0.8 + ((n >>> 12) % 2) * 0.9;
  }
}
// a cartridge end-on: the shell in colour k, the white label with the serial and a barcode, the grip notch
function cart(x, y, w, h, label, k) {
  FR(x, y, w, h, A(k, 0.3));
  SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A(k), 1.5);
  FR(x + w * 0.9, y + h * 0.22, w * 0.06, h * 0.56, A(k));
  const lx = x + w * 0.05,
    ly = y + h * 0.17,
    lw = w * 0.8,
    lh = h * 0.66;
  FR(lx, ly, lw, lh, A('w', 0.95));
  const tw = lw * 0.64;
  T(
    label,
    lx + tw / 2 + lw * 0.02,
    ly + lh * 0.56,
    fB('VOL-0000', tw * 0.92, lh * 0.78, 800, 0.9),
    '#000',
    'center',
    'middle',
    0.9
  );
  barcode(label, lx + tw + lw * 0.04, ly + lh * 0.14, lw - tw - lw * 0.08, lh * 0.72, '#000');
}

// what each drive state shows
const DST = {
  IDLE: ['待機', 'IDLE', 'a'],
  LOAD: ['装填', 'LOAD', 'b'],
  SEEK: ['検索', 'SEEK', 'b'],
  READ: ['読取', 'READ', 'g'],
  WRITE: ['書込', 'WRITE', 'c'],
  REWIND: ['巻戻', 'REWIND', 'b'],
  EJECT: ['排出', 'EJECT', 'a'],
  FAULT: ['異常', 'LOAD FAULT', 'r'],
};
// how fast the reels turn in each state, revolutions a second (under 2, so three spokes on twos read forwards)
const SPIN = { LOAD: 0.25, SEEK: 1.4, READ: 0.6, WRITE: 0.5, REWIND: -1.4 };

EV('tapelib', { tv: 1.3, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    // ?v=fault|complete pins the ending for test captures
    pin = new URLSearchParams(location.search).get('v'),
    fault = pin === 'fault' || (pin !== 'complete' && chance(0.35)),
    vault = ri(1, 9),
    arc = ri(1100, 9800),
    clk0 = ri(3600, 82000),
    job0 = ri(1200, 8700),
    rb0 = ri(100, 9900), // the restore set: three consecutive volumes
    used = new Set([rb0, rb0 + 1, rb0 + 2]),
    serial = () => {
      let n;
      do n = ri(100, 9999);
      while (used.has(n));
      used.add(n);
      return n;
    },
    vol = n => 'VOL-' + pad(n, 4);

  /* ---------- the library's contents ---------- */
  const slots = [];
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < NS; r++) {
      const e = chance(0.15);
      slots.push({ c, r, kind: e ? 'empty' : 'vol', label: e ? '' : vol(serial()), job: null });
    }
  const vols = () => shuffle(slots.filter(s => s.kind === 'vol'));
  // the restore set is shelved in three different racks, rows apart, so the accessor travels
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
  bkS.kind = 'bk'; // out in DRIVE 4, being written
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

  /* ---------- the schedule: the accessor's moves and grips one after another, the drives' phases ---------- */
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
      // a grip takes six anime frames; the cartridge changes hands at the middle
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
      // the spare copy goes first: the restore waits on it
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
  // shorter reads until the run fits the scene's length, and two volumes if three will not fit
  let S = null;
  for (const nv of [3, 2])
    for (const rs of [1, 0.85, 0.72, 0.6]) if (!S || S.tEnd > (fault ? 11.4 : 10.9)) S = sim(rs, nv);
  const { ops, dph } = S,
    J = S.J,
    RJ = S.R, // the three restore volumes; a faulty one is replaced by the spare
    fj = RJ.find(j => j.fault) || null,
    spare = S.spare,
    tEnd = S.tEnd,
    eff = i => (RJ[i].fault ? spare : RJ[i]);
  J.forEach(j => (j.slot.job = j));

  // the job queue: the restores (and the spare's job once it is called), the backup, and jobs held behind them
  const rows = J.map(j => ({ k: 'rs', j }));
  rows.push({ k: 'bk' });
  const FILL = [
    ['BACKUP', '保留', 'HOLD'],
    ['VERIFY', '待機', 'QUEUED'],
    ['INVENTORY', '待機', 'QUEUED'],
    ['EXPORT', '保留', 'HOLD'],
    ['BACKUP', '保留', 'HOLD'],
  ];
  for (let i = 0; rows.length < 8; i++) rows.push({ k: 'f', f: FILL[i], label: vol(serial()) });
  let jn = job0;
  rows.forEach(q => (q.no = jn += ri(1, 4)));

  /* ---------- state at a time ---------- */
  function accAt(t) {
    if (t < T0) return V0;
    for (const o of ops)
      if (t < o.t1) return o.k === 'move' ? o.v0 + (o.v1 - o.v0) * sm(clamp((t - o.t0) / (o.t1 - o.t0), 0, 1)) : o.v;
    const o = ops[ops.length - 1];
    return o.k === 'move' ? o.v1 : o.v;
  }
  const opAt = t => ops.find(o => t >= o.t0 && t < o.t1) || null;
  // the cartridge in the picker's cradle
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
  function tapePos(ds, t) {
    const { st, j, p } = ds,
      f = p ? clamp((t - p.t0) / (p.t1 - p.t0), 0, 1) : 0;
    if (st === 'SEEK') return j.sp * sm(f);
    if (st === 'READ') return j.sp + j.len * f;
    if (st === 'REWIND') return (j.sp + j.len) * (1 - sm(f));
    if (st === 'WRITE') return ds.pos;
    return 0;
  }
  const readF = (j, t) => (t < j.tR0 ? 0 : t >= j.tR1 ? 1 : (t - j.tR0) / (j.tR1 - j.tR0));
  // a queue row's state: [English, Japanese, colour, percent] (or RSV, the spare's row before it is called)
  function jobSt(j, t) {
    if (j.spare && t < fj.tFault) return ['RSV'];
    if (t < j.tF0) return ['QUEUED', '待機', 'a', 0];
    if (j.fault) {
      if (t < j.mIn) return ['FETCH', '取出', 'b', 0];
      if (t < j.tFault) return ['LOAD', '装填', 'b', 0];
      if (t < j.mBack) return ['FAULT', '異常', 'r', 0];
      return ['REJECT', '排出', 'r', 0];
    }
    if (t < j.mIn) return ['FETCH', '取出', 'b', 0];
    if (t < j.tL1) return ['LOAD', '装填', 'b', 0];
    if (t < j.tR0) return ['SEEK', '検索', 'b', 0];
    if (t < j.tR1) return ['READ', '読取', 'g', readF(j, t)];
    if (t < j.mBack) return ['RETURN', '返却', 'b', 1];
    return ['DONE', '完了', 'g', 1];
  }
  function status(t) {
    const n = E.id === 'eoe' ? 'b' : 'a';
    if (t >= tEnd) return { j: '復元完了', e: 'RESTORE COMPLETE', k: 'g', t0: tEnd, sub: `${RJ.length} VOLUMES` };
    if (fj && t >= fj.tFault && t < fj.mBack)
      return { j: '装填異常', e: 'LOAD FAULT', k: 'r', t0: fj.tFault, sub: fj.label };
    if (fj && t >= fj.mBack && t < spare.mIn)
      return { j: '予備取出', e: 'SPARE COPY', k: 'b', t0: fj.mBack, sub: spare.label };
    if (t >= T0)
      return { j: '復元中', e: 'RESTORING', k: n, t0: fj && t >= spare.mIn ? spare.mIn : T0, sub: 'ARC-' + arc };
    return { j: '待機', e: 'STANDBY', k: 'a', t0: 0, sub: 'ARC-' + arc };
  }
  // the ladder: per stage, a cell per volume: 0 not yet, 1 done, 2 at fault, 3 in progress
  const STAGES = [
    ['取出', 'FETCHED'],
    ['装填', 'MOUNTED'],
    ['読取', 'READ'],
    ['返却', 'RETURNED'],
  ];
  function ladder(t) {
    return STAGES.map((_, si) =>
      RJ.map((j, i) => {
        const e = eff(i),
          bad = j.fault && t >= j.tFault && t < spare.mIn;
        if (si === 0) return (e.mGet != null && t >= e.mGet) || (j.fault && t >= j.mGet && !bad) ? 1 : bad ? 2 : 0;
        if (si === 1)
          return t >= e.tL1 ? 1 : bad ? 2 : t >= (e.mIn ?? 1e9) || (j.fault && t >= j.mIn && t < j.tFault) ? 3 : 0;
        if (si === 2) return t >= e.tR1 ? 1 : t >= (e.tR0 ?? 1e9) ? 3 : 0;
        return t >= e.mBack ? 1 : t >= (e.mOut ?? 1e9) ? 3 : 0;
      })
    );
  }

  /* ---------- layout ---------- */
  function geo(dw, dh, port) {
    const m = port ? 20 : 22,
      gap = port ? 9 : 11,
      th = port ? 62 : 50,
      hh = port ? 70 : 66,
      g = { dw, dh, port, m, gap, th, hh },
      col = (x, y, w, h) => ({ r: [x, y, w, h], hd: [x, y, w, hh], b: [x, y + hh + gap * 0.6, w, h - hh - gap * 0.6] }),
      across = (ws, x0, w0) => {
        const u = (w0 - gap * (ws.length - 1)) / ws.reduce((a, b) => a + b, 0),
          xs = [];
        let x = x0;
        for (const w of ws) {
          xs.push([x, u * w]);
          x += u * w + gap;
        }
        return xs;
      };
    if (!port) {
      const xs = across([1, 1, 1, 0.56, 1.48, 1.42, 1.1], m, dw - m * 2),
        top = m + th + gap,
        h = dh - m - top;
      g.racks = [0, 1, 2].map(i => col(xs[i][0], top, xs[i][1], h));
      g.lane = col(xs[3][0], top, xs[3][1], h);
      g.bay = col(xs[4][0], top, xs[4][1], h);
      g.queue = col(xs[5][0], top, xs[5][1], h);
      g.stat = col(xs[6][0], m, xs[6][1], dh - m * 2);
      g.title = [m, m, xs[5][0] + xs[5][1] - m, th];
    } else {
      const xs = across([1, 1, 1, 0.52, 1.5], m, dw - m * 2),
        top = m + th + gap,
        split = top + (dh - top - m) * (dh < 1500 ? 0.55 : 0.6),
        y2 = split + gap * 1.5,
        h2 = dh - m - y2,
        qw = (dw - m * 2 - gap) * 0.55;
      g.racks = [0, 1, 2].map(i => col(xs[i][0], top, xs[i][1], split - top));
      g.lane = col(xs[3][0], top, xs[3][1], split - top);
      g.bay = col(xs[4][0], top, xs[4][1], split - top);
      g.queue = col(m, y2, qw, h2);
      g.stat = col(m + qw + gap, y2, dw - m * 2 - qw - gap, h2);
      g.title = [m, m, dw - m * 2, th];
    }
    const [, by, , bh] = g.lane.b;
    g.by = by;
    g.bh = bh;
    g.rh = bh / NS;
    g.nw = Math.min(g.racks[0].b[2] * 0.17, g.rh * 0.9); // a rack's number strip
    const [bx, , bw] = g.bay.b;
    g.drv = [0, 1, 2, 3].map(d => [bx, by + d * DU * bh, bw, DU * bh - gap * 0.55]);
    g.cap = [bx, by + ND * DU * bh, bw, bh - ND * DU * bh];
    const [qx, qy, qw, qh] = g.queue.b,
      // as many rows as fit at a readable height (the held jobs at the end drop first)
      nq = clamp(Math.floor(qh / 62), Math.min(rows.length, J.length + 1), rows.length),
      qr = qh / nq;
    g.qr = rows.slice(0, nq).map((_, i) => [qx, qy + i * qr, qw, qr - gap * 0.5]);
    const [sx, sy, sw, sh] = g.stat.b;
    if (sw / sh < 0.5) {
      g.plate = [sx, sy, sw, sh * 0.44];
      g.lad = [sx, sy + sh * 0.44 + gap, sw, sh * 0.3 - gap];
      g.cnt = [sx, sy + sh * 0.74 + gap, sw, sh * 0.26 - gap];
    } else {
      const pw = sw * 0.42;
      g.plate = [sx, sy, pw, sh];
      g.lad = [sx + pw + gap, sy, sw - pw - gap, sh * 0.56];
      g.cnt = [sx + pw + gap, sy + sh * 0.56 + gap, sw - pw - gap, sh * 0.44 - gap];
    }
    const [tx, ty, tw, tth] = g.title,
      aw = Math.min(tw * (port ? 0.34 : 0.24), 300);
    g.accR = [tx + tw - aw, ty, aw, tth];
    // the small dynamic parts of the column heads
    g.racks.forEach(c => (c.lw = Math.min(hh * 0.86, c.hd[2] * 0.3)));
    g.hdR = c => [c.hd[0] + (c.lw || 0) + 5, c.hd[1] + c.hd[3] * 0.7, c.hd[2] - (c.lw || 0) - 9, c.hd[3] * 0.25];
    return g;
  }
  const slotR = (g, s) => {
    const [x, , w] = g.racks[s.c].b;
    return [x + g.nw + 3, g.by + s.r * g.rh + 3, w - g.nw - 6, g.rh - 6];
  };

  /* ---------- the static board ---------- */
  function head(c, jp, en, k = 'a', lw = 0) {
    const [x, y, w, h] = c.hd,
      x0 = x + lw + 6,
      tw = w - lw - 12;
    SR(x + 1, y + 1, w - 2, h - 2, A(k), 2);
    FR(x, y, w, Math.max(3, h * 0.07), A(k));
    T(jp, x0, y + h * 0.3, fM(jp, tw, h * 0.27), A(k), 'left', 'middle');
    T(en, x0, y + h * 0.55, fB(en, tw, h * 0.2, 900, 0.9), A(k), 'left', 'middle', 0.9);
  }
  function title(g) {
    const [x, y, w, h] = g.title,
      j = '磁気テープ保管庫',
      jf = fM(j, w * 0.36, h * 0.58),
      bw = MW(j, jf) + h * 0.5;
    FR(x, y, bw, h, A('a'));
    T(j, x + bw / 2, y + h * 0.55, jf, '#000', 'center', 'middle');
    const ex = x + bw + h * 0.3,
      e = 'TAPE LIBRARY',
      ef = fB(e, w * 0.2, h * 0.5, 900, 0.86),
      ew = MW(e, ef) * 0.86;
    T(e, ex, y + h * 0.36, ef, A('a'), 'left', 'middle', 0.86);
    const sub = `MAGI ARCHIVE // VAULT ${pad(vault)} // SET ARC-${arc}`,
      sf = fC(sub, Math.max(ew, w * 0.18), h * 0.24),
      sw = MW(sub, sf);
    T(sub, ex, y + h * 0.8, sf, A('a', 0.85), 'left', 'middle');
    // the library's particulars, in small cells along the strip up to the accessor's readout
    let px = ex + Math.max(ew, sw) + h * 0.45;
    const cw = h * 1.45;
    for (const [a, b] of [
      ['CELLS', '48'],
      ['DRIVES', '04'],
      ['ACCESSOR', '01'],
      ['CAP', '01'],
    ]) {
      if (px + cw > g.accR[0] - h * 0.3) break;
      SR(px + 0.5, y + 0.5, cw - 1, h - 1, A('a', 0.6), 1);
      T(a, px + cw / 2, y + h * 0.27, fB(a, cw * 0.8, h * 0.2, 800), A('a', 0.8), 'center', 'middle');
      T(b, px + cw / 2, y + h * 0.66, fB('00', cw * 0.7, h * 0.44, 900), A('w'), 'center', 'middle');
      px += cw + h * 0.15;
    }
  }
  function rackStatic(g, i) {
    const c = g.racks[i],
      [x, y, , h] = c.hd,
      ch = 'ABC'[i],
      lw = c.lw;
    head(c, '棚 ' + ch, 'RACK ' + ch + ' // 01–16', 'a', lw);
    FR(x, y, lw, h, A('a'));
    T(ch, x + lw / 2, y + h * 0.55, fB('W', lw * 0.8, h * 0.78, 900), '#000', 'center', 'middle');
    const [bx, by, bw, bh] = c.b,
      rh = g.rh,
      nf = fT('00', g.nw * 0.8, rh * 0.42);
    SR(bx + 0.5, by + 0.5, bw - 1, bh - 1, A('a', 0.55), 1);
    FR(bx, by, g.nw, bh, A('a', 0.1));
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    X.beginPath();
    for (let r = 1; r < NS; r++) {
      X.moveTo(bx, by + r * rh);
      X.lineTo(bx + bw, by + r * rh);
    }
    X.moveTo(bx + g.nw, by);
    X.lineTo(bx + g.nw, by + bh);
    X.stroke();
    for (let r = 0; r < NS; r++) T(pad(r + 1), bx + g.nw / 2, by + (r + 0.5) * rh, nf, A('a', 0.8), 'center', 'middle');
  }
  function laneStatic(g) {
    const c = g.lane;
    head(c, '搬送機', 'ACCESSOR');
    const [bx, by, bw, bh] = c.b,
      r0 = bx + bw * 0.25,
      r1 = bx + bw * 0.75,
      tf = fT('D0', bw * 0.18, g.rh * 0.4);
    SR(bx + 0.5, by + 0.5, bw - 1, bh - 1, A('a', 0.55), 1);
    X.strokeStyle = A('a', 0.75);
    X.lineWidth = 2;
    L(r0, by + 4, r0, by + bh - 4);
    L(r1, by + 4, r1, by + bh - 4);
    X.strokeStyle = A('a', 0.35);
    X.lineWidth = 1;
    X.beginPath();
    for (let yy = by + 6; yy < by + bh - 4; yy += 6) {
      X.moveTo(r0 + 1, yy);
      X.lineTo(r0 + 5, yy);
      X.moveTo(r1 - 5, yy);
      X.lineTo(r1 - 1, yy);
    }
    X.stroke();
    // the rack rows ticked down the left, the drive mouths and the CAP down the right
    for (let r = 0; r < NS; r++) {
      const y = by + vS(r) * bh;
      FR(bx, y - 0.5, bw * 0.05, 1.5, A('a', 0.7));
      T(pad(r + 1), bx + bw * 0.135, y, tf, A('a', 0.65), 'center', 'middle');
    }
    for (let d = 0; d <= ND; d++) {
      const y = by + (d < ND ? vD(d) : VCAP) * bh;
      FR(bx + bw * 0.95, y - 1, bw * 0.05, 2, A('b', 0.9));
      T(d < ND ? 'D' + (d + 1) : 'IO', bx + bw * 0.865, y, tf, A('b', 0.85), 'center', 'middle');
    }
  }
  function bayStatic(g) {
    head(g.bay, '駆動装置', 'DRIVE BAY // 3490E × 4');
  }
  function queueStatic(g) {
    head(g.queue, '処理待ち', 'JOB QUEUE // MAGI-ARC');
    rows.forEach((q, i) => {
      if (q.k !== 'f' || !g.qr[i]) return;
      const [x, y, w, h] = g.qr[i];
      qFrame(q, x, y, w, h, q.f[0], 'a', false);
      qLines(g, q, x, y, w, h, q.label, '→ MAGI-2', q.f[1], q.f[2], 'a', null, false);
    });
  }
  function statStatic(g) {
    const n = E.id === 'eoe' ? 'b' : 'a';
    head(g.stat, '状態表示', 'STATUS // RESTORE', n);
  }
  function drawStatic(g) {
    FR(0, 0, g.dw, g.dh, '#000');
    title(g);
    for (let i = 0; i < 3; i++) rackStatic(g, i);
    laneStatic(g);
    bayStatic(g);
    queueStatic(g);
    statStatic(g);
  }

  /* ---------- the parts that change, each redrawn into the board when its key changes ---------- */
  function accRead(g, v, o) {
    const [x, y, w, h] = g.accR;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A('b', 0.8), 1.5);
    const lw = w * 0.3;
    FR(x, y, lw, h, A('b'));
    T('ACC', x + lw / 2, y + h * 0.36, fB('ACC', lw * 0.7, h * 0.32), '#000', 'center', 'middle');
    T('位置', x + lw / 2, y + h * 0.72, fM('位置', lw * 0.6, h * 0.26), '#000', 'center', 'middle');
    const mm = Math.round(v * 4800),
      row = clamp(Math.floor(v * NS) + 1, 1, NS),
      f = fT('Y 0000 mm', (w - lw) * 0.6, h * 0.36);
    T('Y ' + pad(mm, 4) + ' mm', x + lw + 8, y + h * 0.34, f, A('w'), 'left', 'middle');
    T('ROW ' + pad(row), x + lw + 8, y + h * 0.74, f, A('b'), 'left', 'middle');
    const ok = o ? (o.k === 'move' ? 'MOVE' : o.k === 'idle' ? 'HOLD' : o.k === 'get' ? 'GRIP' : 'PLACE') : 'PARK';
    T(ok, x + w - 8, y + h * 0.54, fB('PLACE', (w - lw) * 0.32, h * 0.4), A('b'), 'right', 'middle');
  }
  function headCount(g, c, a, b, k) {
    const [x, y, w, h] = g.hdR(c);
    FR(x, y, w, h, '#000');
    const f = fB('LOADED 00/00', w * 0.9, h * 0.9, 800);
    T(a, x + 2, y + h / 2, f, A('a', 0.75), 'left', 'middle');
    T(b, x + w - 2, y + h / 2, f, A(k), 'right', 'middle');
  }
  function slotCell(g, s, st) {
    const [x, y, w, h] = slotR(g, s);
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    const kind = st[0];
    if (kind === 'E') {
      X.setLineDash([3, 3]);
      SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a', 0.35), 1);
      X.setLineDash([]);
      T('空 EMPTY', x + w / 2, y + h / 2, fB('空 EMPTY', w * 0.6, h * 0.42, 800), A('a', 0.35), 'center', 'middle');
      return;
    }
    if (kind === 'O' || kind === 'F') {
      const k = kind === 'F' ? 'r' : 'b';
      stripes(x, y, w, h, A(k, 0.16), Math.max(3, h * 0.16), 0);
      SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A(k, 0.8), 1.5);
      const tx = kind === 'F' ? '不良 → CAP' : '→ ' + st[1],
        f = kind === 'F' ? fB('不良 → CAP', w * 0.48, h * 0.46, 900) : fB('→ DRV 0', w * 0.42, h * 0.46, 900);
      FR(x + w * 0.08, y + h * 0.2, w * 0.84, h * 0.6, '#000');
      T(
        s.label,
        x + w * 0.11,
        y + h * 0.52,
        fB('VOL-0000', w * 0.34, h * 0.4, 800, 0.9),
        A(k, 0.7),
        'left',
        'middle',
        0.9
      );
      T(tx, x + w * 0.9, y + h * 0.52, f, A(k), 'right', 'middle');
      return;
    }
    const k = s.kind === 'cln' ? 'c' : s.kind === 'cpy' ? 'b' : 'a';
    cart(x, y, w, h, s.label, k);
    if (kind === 'T' && st[1]) SR(x - 1, y - 1, w + 2, h + 2, A('w'), 2.5);
  }
  function reel(cx, cy, R, fill, ang, k) {
    const hub = R * 0.3,
      pk = hub + (R * 0.94 - hub) * Math.sqrt(clamp(fill, 0, 1));
    X.fillStyle = A(k, 0.38);
    X.beginPath();
    X.arc(cx, cy, pk, 0, TAU);
    X.fill();
    X.strokeStyle = A(k, 0.6);
    X.lineWidth = 1.5;
    X.beginPath();
    X.arc(cx, cy, R, 0, TAU);
    X.stroke();
    X.strokeStyle = A(k);
    X.lineWidth = Math.max(1.5, R * 0.09);
    X.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = ang + (i * TAU) / 3;
      X.moveTo(cx + Math.cos(a) * hub, cy + Math.sin(a) * hub);
      X.lineTo(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96);
    }
    X.stroke();
    X.fillStyle = '#000';
    X.beginPath();
    X.arc(cx, cy, hub, 0, TAU);
    X.fill();
    X.lineWidth = 2;
    X.stroke();
    FR(cx - hub * 0.25, cy - hub * 0.25, hub * 0.5, hub * 0.5, A(k));
  }
  function driveCell(g, d, ds, t) {
    const [x, y, w, h] = g.drv[d],
      st = ds.st,
      [sj, se, sk] = DST[st],
      j = ds.j,
      idle = st === 'IDLE',
      lab = d === 3 ? bkS.label : j ? j.label : null,
      k = idle ? 'a' : sk;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A(k, idle ? 0.5 : 0.95), idle ? 1.5 : 2.5);
    // the header: the drive's number at the left, its state block at the right
    const hh = h * 0.22;
    FR(x + 1, y + 1, w * 0.4, hh, A('a', 0.85));
    T('DRIVE ' + (d + 1), x + 7, y + hh * 0.58, fB('DRIVE 0', w * 0.3, hh * 0.62, 900), '#000', 'left', 'middle');
    const bw = w * 0.52,
      bx = x + w - bw - 4,
      by = y + 4,
      bh = hh - 3,
      on = st === 'FAULT' ? flip(t, 8) : st === 'LOAD' || st === 'EJECT' ? flip(t, 6) : !idle,
      tc = on ? '#000' : A(sk, idle ? 0.5 : 1);
    if (on) FR(bx, by, bw, bh, A(sk));
    else SR(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, A(sk, idle ? 0.45 : 1), 1.5);
    T(sj, bx + bh * 0.25, by + bh * 0.55, fM('巻戻', bw * 0.3, bh * 0.66), tc, 'left', 'middle');
    T(
      se,
      bx + bw - bh * 0.25,
      by + bh * 0.56,
      fB('LOAD FAULT', bw * 0.6, bh * 0.56, 900, 0.86),
      tc,
      'right',
      'middle',
      0.86
    );
    // the mouth, with the cartridge in it, then the two reels and the tape between them over the head
    const ry = y + hh + h * 0.05,
      rh = h * 0.47,
      cy = ry + rh / 2,
      mw = w * 0.2,
      mh = Math.min(rh * 0.5, mw * 0.42);
    SR(x + 6, cy - mh / 2 - 3, mw + 6, mh + 6, A('a', 0.55), 1.5);
    if (lab) cart(x + 9, cy - mh / 2, mw, mh, lab, st === 'FAULT' ? 'r' : d === 3 ? 'a' : 'a');
    const R = Math.min(rh * 0.5, w * 0.14),
      c1 = x + w * 0.47,
      c2 = x + w * 0.82,
      pos = tapePos(ds, t),
      ang = quant(t, 12) * (SPIN[st] || 0) * TAU,
      rk = idle || st === 'EJECT' || st === 'FAULT' ? 'a' : sk,
      hx = (c1 + c2) / 2,
      hy = cy + R * 0.92;
    if (!idle && st !== 'EJECT') {
      const p1 = R * 0.3 + (R * 0.94 - R * 0.3) * Math.sqrt(1 - pos),
        p2 = R * 0.3 + (R * 0.94 - R * 0.3) * Math.sqrt(pos);
      X.strokeStyle = A('w', 0.7);
      X.lineWidth = 1.2;
      X.beginPath();
      X.moveTo(c1, cy + p1);
      X.lineTo(hx - R * 0.3, hy);
      X.lineTo(hx + R * 0.3, hy);
      X.lineTo(c2, cy + p2);
      X.stroke();
    }
    reel(c1, cy, R, idle || st === 'EJECT' || st === 'FAULT' ? (idle ? 0 : 1) : 1 - pos, ang, rk);
    reel(c2, cy, R, idle || st === 'EJECT' || st === 'FAULT' ? 0 : pos, ang * 1.15, rk);
    FR(hx - R * 0.22, hy - 1, R * 0.44, R * 0.24, A(st === 'READ' || st === 'WRITE' ? sk : 'a', 0.9));
    // the footer: the volume, the block counter, a bar
    const fy = ry + rh + h * 0.05,
      fh = y + h - 5 - fy,
      ff = fT('VOL-0000  BLK 000000', w * 0.94, fh * 0.42),
      rd = d === 3 ? ds.pos : j && !j.fault ? readF(j, t) : 0,
      blk = d === 3 ? bk.b0 + Math.floor(t * 12) * 37 : j && !j.fault ? j.b0 + Math.floor(pos * 52000) : 0;
    T(lab || '-- NO CARTRIDGE --', x + 8, fy + fh * 0.28, ff, lab ? A('w') : A('a', 0.45), 'left', 'middle');
    if (lab && st !== 'FAULT') T('BLK ' + pad(blk, 6), x + w - 8, fy + fh * 0.28, ff, A(k), 'right', 'middle');
    if (st === 'FAULT') T('CARTRIDGE NOT LOADED', x + w - 8, fy + fh * 0.28, ff, A('r'), 'right', 'middle');
    const gw = w - 16 - w * 0.22,
      gy = fy + fh * 0.62,
      gh = Math.max(3, fh * 0.26);
    SR(x + 8.5, gy + 0.5, gw - 1, gh - 1, A(k, 0.6), 1);
    FR(x + 10, gy + 2, Math.max(0, (gw - 4) * rd), gh - 4, A(k));
    T(pad(Math.floor(rd * 100), 3) + '%', x + w - 8, gy + gh / 2, ff, A(k), 'right', 'middle');
  }
  function capCell(g, t) {
    const [x, y, w, h] = g.cap,
      rej = fj && t >= fj.mBack,
      fresh = rej && t - fj.mBack < 1.2;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A(rej ? 'r' : 'b', rej ? 0.95 : 0.6), rej ? 2.5 : 1.5);
    const lw = Math.min(w * 0.3, h * 1.4);
    FR(x + 1, y + 1, lw, h - 2, A(rej ? 'r' : 'b', rej ? 1 : 0.8));
    T('CAP', x + 1 + lw / 2, y + h * 0.36, fB('CAP', lw * 0.7, h * 0.34), '#000', 'center', 'middle');
    T('排出口', x + 1 + lw / 2, y + h * 0.7, fM('排出口', lw * 0.8, h * 0.24), '#000', 'center', 'middle');
    const cx = x + lw + 8,
      cw = w - lw - 14;
    if (!rej) {
      T(
        'I/O STATION // EMPTY',
        cx,
        y + h / 2,
        fB('I/O STATION // EMPTY', cw, h * 0.26, 800),
        A('b', 0.6),
        'left',
        'middle'
      );
      return;
    }
    cart(cx, y + h * 0.14, cw * 0.55, h * 0.42, fj.label, 'r');
    if (!fresh || flip(t, 8))
      T('不良 REJECT', cx, y + h * 0.78, fB('不良 REJECT', cw * 0.9, h * 0.26, 900), A('r'), 'left', 'middle');
  }
  function qFrame(q, x, y, w, h, type, k, act) {
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A(k, act ? 0.95 : 0.45), act ? 2 : 1);
    FR(x, y, Math.max(4, w * 0.025), h, A(type === 'RESTORE' ? 'b' : type === 'BACKUP' ? 'c' : 'a', act ? 1 : 0.5));
  }
  // a queue row's three lines: the job number and type, the volume and where it goes, the bar, percent and state
  function qLines(g, q, x, y, w, h, label, dest, sj, se, k, pct, act) {
    const px = x + Math.max(4, w * 0.025) + 7,
      pw = x + w - 7 - px,
      type = q.k === 'f' ? q.f[0] : q.k === 'bk' ? 'BACKUP' : 'RESTORE',
      dim = act ? 1 : 0.55,
      f1 = fB('JOB 0000', pw * 0.4, h * 0.24, 900);
    T('JOB ' + pad(q.no, 4), px, y + h * 0.22, f1, A('w', act ? 1 : 0.6), 'left', 'middle');
    const tf = fB('INVENTORY', pw * 0.4, h * 0.19, 800),
      tw = MW('INVENTORY', tf) + h * 0.2;
    SR(x + w - 7 - tw, y + h * 0.1, tw, h * 0.24, A('a', 0.7 * dim), 1);
    T(type, x + w - 7 - tw / 2, y + h * 0.225, tf, A('a', dim), 'center', 'middle');
    const f2 = fT('VOL-0000  → DRV 0', pw * 0.8, h * 0.2);
    T(label + '  ' + dest, px, y + h * 0.5, f2, A(k, dim), 'left', 'middle');
    // the bar, the percent, and the state block
    const sw = pw * 0.34,
      bw = pw - sw - pw * 0.2,
      by = y + h * 0.7,
      bh = Math.max(3, h * 0.16);
    SR(px + 0.5, by + 0.5, bw - 1, bh - 1, A(k, 0.6 * dim), 1);
    if (pct != null) FR(px + 2, by + 2, Math.max(0, (bw - 4) * pct), bh - 4, A(k));
    T(
      pct == null ? '---%' : pad(Math.floor(pct * 100), 3) + '%',
      px + bw + pw * 0.03,
      by + bh / 2,
      fT('000%', pw * 0.16, h * 0.2),
      A(k, dim),
      'left',
      'middle'
    );
    const sx = x + w - 7 - sw,
      sh = h * 0.26,
      sy = by + bh / 2 - sh / 2;
    if (act) FR(sx, sy, sw, sh, A(k));
    else SR(sx + 0.5, sy + 0.5, sw - 1, sh - 1, A(k, 0.6 * dim), 1);
    const c = act ? '#000' : A(k, dim);
    T(sj, sx + sh * 0.2, sy + sh * 0.55, fM('待機', sw * 0.34, sh * 0.72), c, 'left', 'middle');
    T(
      se,
      sx + sw - sh * 0.2,
      sy + sh * 0.56,
      fB('RETURN', sw * 0.56, sh * 0.62, 900, 0.86),
      c,
      'right',
      'middle',
      0.86
    );
  }
  function qRow(g, i, t) {
    const q = rows[i],
      [x, y, w, h] = g.qr[i];
    if (q.k === 'bk') {
      const p = (bk.p0 + bk.rate * t) % 1;
      qFrame(q, x, y, w, h, 'BACKUP', 'c', true);
      qLines(g, q, x, y, w, h, bkS.label, '→ DRV 4', '書込', 'WRITE', 'c', p, true);
      return;
    }
    const j = q.j,
      s = jobSt(j, t);
    if (s[0] === 'RSV') {
      FR(x - 1, y - 1, w + 2, h + 2, '#000');
      X.setLineDash([4, 4]);
      SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a', 0.35), 1);
      X.setLineDash([]);
      T(
        '予備 // RESERVED',
        x + w / 2,
        y + h / 2,
        fB('予備 // RESERVED', w * 0.6, h * 0.24, 800),
        A('a', 0.35),
        'center',
        'middle'
      );
      return;
    }
    const act = s[0] !== 'QUEUED',
      k = s[2] === 'a' ? 'a' : s[2];
    qFrame(q, x, y, w, h, 'RESTORE', k, act && s[0] !== 'DONE');
    const dest = j.fault && t >= j.mOut ? '→ CAP' : '→ DRV ' + (j.drive + 1);
    qLines(g, q, x, y, w, h, j.label, dest, s[1], s[0], k, s[3], act);
  }
  // the status plate: the state's kanji stacked down it, its English run down the side
  function plate(g, s, inv) {
    const [x, y, w, h] = g.plate,
      c = A(s.k),
      tc = inv ? '#000' : c;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    if (inv) FR(x, y, w, h, c);
    else {
      SR(x + 1.5, y + 1.5, w - 3, h - 3, c, 3);
      SR(x + 7, y + 7, w - 14, h - 14, c, 1.2);
    }
    const n = s.j.length,
      kw = w * 0.6,
      ks = Math.min(kw * 0.86, (h * 0.86) / n),
      ky = y + h / 2 - (ks * n) / 2 + ks / 2;
    [...s.j].forEach((ch, i) => T(ch, x + w * 0.07 + kw / 2, ky + i * ks, FM(ks, 900), tc, 'center', 'middle'));
    // the English, read top to bottom, with the volume or set after it
    const e = s.e + ' // ' + s.sub,
      ew = w - kw - w * 0.1,
      ef = fB(e, h * 0.86, ew * 0.7, 900, 0.86);
    X.save();
    X.translate(x + w * 0.07 + kw + ew * 0.55, y + h / 2);
    X.rotate(Math.PI / 2);
    T(e, 0, 0, ef, tc, 'center', 'middle', 0.86);
    X.restore();
    FR(x + w * 0.07 + kw + ew * 0.05, y + h * 0.06, 2, h * 0.88, inv ? '#000' : A(s.k, 0.5));
  }
  function ladderBox(g, L4, t) {
    const [x, y, w, h] = g.lad,
      n = E.id === 'eoe' ? 'b' : 'a',
      rh = h / 4;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    L4.forEach((cells, si) => {
      const yy = y + si * rh,
        done = cells.filter(c => c === 1).length,
        all = done === cells.length,
        k = cells.includes(2) ? 'r' : all ? 'g' : n,
        f = fB('RETURNED', w * 0.36, rh * 0.2, 900);
      SR(x + 0.5, yy + 0.5, w - 1, rh - 4, A(k, 0.7), 1);
      FR(x, yy, w * 0.05, rh - 3.5, A(k));
      T(pad(si + 1), x + w * 0.09, yy + rh * 0.24, fB('00', w * 0.1, rh * 0.2), A(k), 'left', 'middle');
      T(STAGES[si][0], x + w * 0.22, yy + rh * 0.24, fM('取出', w * 0.2, rh * 0.22), A(k), 'left', 'middle');
      T(STAGES[si][1], x + w * 0.44, yy + rh * 0.25, f, A(k), 'left', 'middle');
      T(
        done + '/' + cells.length,
        x + w - 6,
        yy + rh * 0.25,
        fB('0/0', w * 0.16, rh * 0.24),
        A('w'),
        'right',
        'middle'
      );
      const cw = (w - w * 0.09 - 8) / cells.length;
      cells.forEach((c, i) => {
        const cx = x + w * 0.09 + i * cw,
          cy = yy + rh * 0.46,
          ch = rh * 0.38;
        if (c === 1) FR(cx, cy, cw - 4, ch, A('g'));
        else if (c === 2) FR(cx, cy, cw - 4, ch, flip(t, 8) ? A('r') : '#000');
        else if (c === 3) {
          stripes(cx, cy, cw - 4, ch, A(n, 0.6), 4, quant(t, 12) * 24);
          SR(cx + 0.5, cy + 0.5, cw - 5, ch - 1, A(n), 1);
        } else SR(cx + 0.5, cy + 0.5, cw - 5, ch - 1, A('a', 0.35), 1);
        if (c === 2) SR(cx + 0.5, cy + 0.5, cw - 5, ch - 1, A('r'), 1.5);
        const lab = (RJ[i].fault && t >= fj.mBack ? spare : RJ[i]).label.slice(4);
        T(
          lab,
          cx + (cw - 4) / 2,
          cy + ch / 2,
          fT('0000', (cw - 4) * 0.7, ch * 0.6),
          c === 1 ? '#000' : A('w', 0.7),
          'center',
          'middle'
        );
      });
    });
  }
  function counters(g, t, nRest, mb, fin) {
    const [x, y, w, h] = g.cnt,
      k = fin ? 'g' : E.id === 'eoe' ? 'b' : 'a';
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A(k, 0.7), 1.5);
    const p = Math.max(5, w * 0.05),
      lf = fB('RESTORED', w * 0.5, h * 0.09, 900);
    T('RESTORED', x + p, y + h * 0.1, lf, A(k), 'left', 'middle');
    T('復元数', x + w - p, y + h * 0.1, fM('復元数', w * 0.3, h * 0.1), A(k), 'right', 'middle');
    const sh = Math.min(h * 0.3, w * 0.3),
      tot = '/' + pad(RJ.length),
      tf = FB(sh * 0.5, 900);
    T(tot, x + w - p, y + h * 0.2 + sh, tf, A(k), 'right', 'alphabetic');
    seven(
      pad(nRest),
      x + w - p - MW(tot, tf) - p * 0.6,
      y + h * 0.2,
      sh,
      fin ? A('g') : A('w'),
      'rgba(0,0,0,0)',
      'right'
    );
    const f2 = fT('DATA 0,000 MB', w - p * 2, h * 0.1);
    T('DATA ' + mb.toLocaleString('en-US') + ' MB', x + p, y + h * 0.66, f2, A('w', 0.85), 'left', 'middle');
    const sec = (clk0 + Math.floor(t)) % 86400,
      clk = pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60),
      ch = Math.min(h * 0.18, (w - p * 2) / 5.2);
    seven(clk, x + p, y + h * 0.76, ch, A(k), 'rgba(0,0,0,0)', 'left');
  }

  /* ---------- the picker, drawn every frame over the board ---------- */
  function picker(g, t) {
    const tq = quant(t, 12),
      v = accAt(tq),
      o = opAt(tq),
      [bx, by, bw, bh] = g.lane.b,
      y = by + v * bh,
      cw = bw * 0.62,
      ch = Math.max(10, g.rh * 1.1),
      cx = bx + bw / 2,
      cj = carried(tq),
      c = A('w');
    // the row it is on, marked in every gutter of the library
    X.fillStyle = A('w', 0.9);
    X.beginPath();
    const tri = (x, dir) => {
      X.moveTo(x, y);
      X.lineTo(x - dir * 6, y - 4.5);
      X.lineTo(x - dir * 6, y + 4.5);
      X.closePath();
    };
    for (const cc of [...g.racks, g.lane, g.bay]) {
      tri(cc.b[0] - 1, 1);
      tri(cc.b[0] + cc.b[2] + 1, -1);
    }
    X.fill();
    // the target of the next grip, bracketed
    const i = o ? ops.indexOf(o) : -1,
      nx =
        o && (o.k === 'get' || o.k === 'put') ? o : i >= 0 && ops[i + 1] && ops[i + 1].k !== 'move' ? ops[i + 1] : null;
    if (nx && nx.tg) {
      const r = nx.tg.s
        ? slotR(g, nx.tg.s)
        : nx.tg.cap
          ? g.cap
          : [g.drv[nx.tg.d][0], g.drv[nx.tg.d][1], g.drv[nx.tg.d][2] * 0.3, g.drv[nx.tg.d][3]];
      brackets(r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8, Math.min(10, r[3] * 0.4), A('w'), 2);
    }
    // the gripper: out in two drawings, held, back (on twos)
    if (o && (o.k === 'get' || o.k === 'put')) {
      const f = Math.floor((tq - o.t0) * 12 + 1e-6),
        ext = [0.5, 1, 0.5][f] ?? 0,
        x0 = cx + (o.side * cw) / 2,
        len = ((bw - cw) / 2 + g.gap * 0.85) * ext;
      FR(o.side > 0 ? x0 : x0 - len, y - ch * 0.12, len, ch * 0.24, A('b'));
      const ex = x0 + o.side * len;
      FR(ex - (o.side > 0 ? 0 : 3), y - ch * 0.42, 3, ch * 0.84, A('b'));
    }
    // the carriage on its rails, with its wheels; the cartridge in its cradle
    FR(cx - cw / 2, y - ch / 2, cw, ch, '#000');
    SR(cx - cw / 2, y - ch / 2, cw, ch, c, 2);
    FR(bx + bw * 0.25 - 2.5, y - ch * 0.45, 5, ch * 0.25, c);
    FR(bx + bw * 0.25 - 2.5, y + ch * 0.2, 5, ch * 0.25, c);
    FR(bx + bw * 0.75 - 2.5, y - ch * 0.45, 5, ch * 0.25, c);
    FR(bx + bw * 0.75 - 2.5, y + ch * 0.2, 5, ch * 0.25, c);
    if (cj) {
      FR(cx - cw * 0.4, y - ch * 0.32, cw * 0.8, ch * 0.64, A(cj.fault && tq >= cj.tFault ? 'r' : 'a'));
      T(cj.label.slice(4), cx, y + ch * 0.02, fB('0000', cw * 0.66, ch * 0.5, 900), '#000', 'center', 'middle');
    } else T('ACC', cx, y + ch * 0.02, fB('ACC', cw * 0.6, ch * 0.42, 900), A('w', 0.8), 'center', 'middle');
  }

  const board = { c: null, k: '', ck: {}, g: null, af: -1 },
    dirty = (id, key, f) => {
      if (board.ck[id] === key) return;
      board.ck[id] = key;
      f();
    };
  const dur = Math.max(9.5, tEnd + 2.3);
  return flickered({
    dur,
    draw(lt) {
      /* sounds: the accessor's servo at each move with the stepper as it goes, the ratchet of its gripper, the
         tape transports, the fault's buzzer, the completion */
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

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          // a new size, era or font state: the whole board again, from black
          if (board.k !== size) FR(0, 0, W, H, '#000');
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            tq = quant(lt, 12),
            v = accAt(tq),
            o = opAt(tq);
          dirty('acc', `${Math.round(v * 4800)}|${o ? o.k : ''}`, () => accRead(g, v, o));
          // the racks: each slot, and each rack's count in its head
          const ss = slots.map(s => slotSt(s, lt));
          for (let cI = 0; cI < 3; cI++) {
            const n = ss.filter((q, i) => slots[i].c === cI && (q[0] === 'L' || q[0] === 'T')).length;
            dirty('rc' + cI, n, () => headCount(g, g.racks[cI], 'IN', pad(n) + '/' + NS, 'a'));
          }
          slots.forEach((s, i) => dirty('s' + i, ss[i].join('|'), () => slotCell(g, s, ss[i])));
          dirty('ln', o ? o.k : 'park', () =>
            headCount(
              g,
              g.lane,
              '',
              o ? { move: '移動 MOVE', idle: '待機 HOLD', get: '把持 GRIP', put: '挿入 PLACE' }[o.k] : '待機 PARK',
              'b'
            )
          );
          // the drives
          let act = 0;
          for (let d = 0; d < ND; d++) {
            const ds = drvAt(d, lt),
              spin = SPIN[ds.st] ? Math.floor(lt * 12) : 0,
              fl = ds.st === 'FAULT' ? flip(lt, 8) : ds.st === 'LOAD' || ds.st === 'EJECT' ? flip(lt, 6) : 0;
            if (ds.st !== 'IDLE') act++;
            dirty('d' + d, `${ds.st}|${ds.j ? ds.j.i : '-'}|${spin}|${fl}`, () => driveCell(g, d, ds, lt));
          }
          dirty('bc', act, () => headCount(g, g.bay, 'ACTIVE', act + '/' + ND, 'g'));
          const capK = fj && lt >= fj.mBack ? (lt - fj.mBack < 1.2 ? flip(lt, 8) : 2) : 0;
          dirty('cap', capK, () => capCell(g, lt));
          // the queue
          rows.forEach((q, i) => {
            if (q.k === 'f' || !g.qr[i]) return;
            const s = q.k === 'bk' ? ['W', Math.floor(((bk.p0 + bk.rate * lt) % 1) * 100)] : jobSt(q.j, lt),
              key =
                q.k === 'bk'
                  ? s.join('|')
                  : `${s[0]}|${Math.floor((s[3] || 0) * 100)}|${q.j.mOut != null && lt >= q.j.mOut}`;
            dirty('q' + i, key, () => qRow(g, i, lt));
          });
          const nDone = RJ.filter((j, i) => lt >= eff(i).mBack).length;
          dirty('qc', nDone, () =>
            headCount(g, g.queue, 'RESTORE', nDone + '/' + RJ.length, nDone === RJ.length ? 'g' : 'b')
          );
          // the status column
          const s = status(lt),
            since = lt - s.t0,
            inv = s.k === 'r' ? flip(since, 5) : s.e === 'STANDBY' ? false : since > 0.84 || flip(since, 5);
          dirty('pl', `${s.e}|${inv}`, () => plate(g, s, inv));
          const L4 = ladder(lt),
            blink = L4.some(r => r.includes(2)) ? flip(lt, 8) : 0,
            run = L4.some(r => r.includes(3)) ? Math.floor(lt * 12) : 0;
          dirty('ld', `${L4.map(r => r.join('')).join('|')}|${blink}|${run}`, () => ladderBox(g, L4, lt));
          const nRest = RJ.filter((j, i) => lt >= eff(i).tR1).length,
            mb = Math.round(RJ.reduce((a, j, i) => a + eff(i).mb * readF(eff(i), lt), 0));
          dirty('cn', `${nRest}|${mb}|${Math.floor(lt)}|${lt >= tEnd}`, () => counters(g, lt, nRest, mb, lt >= tEnd));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      space();
      picker(board.g, lt);
      X.restore();
    },
  });
});
