import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FT, MW, T, fit } from '../core/type.js';
import { FR, SR, flickered, mbox } from '../core/draw.js';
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
  FAULT: ['異常', 'LOAD FAULT'],
};
const SPIN = { LOAD: 0.25, SEEK: 1.4, READ: 0.6, WRITE: 0.5, REWIND: -1.4 };

/* a short portrait or narrow landscape screen: the layout drawn at its least size (900 × H0, or 1200 × 900) and
   scaled down to fit, centred on the black */
function fitStage({ w, h, port }, H0) {
  const s = port ? Math.min(1, h / H0) : Math.min(1, w / 1200);
  if (s < 1) {
    if (port) {
      X.translate((w - w * s) / 2, 0);
      h = H0;
    } else {
      X.translate(0, (h - h * s) / 2);
      w = 1200;
    }
    X.scale(s, s);
  }
  return { w, h, port };
}

/* Tape library, NERV version: the MULTINOMINAL ANALYSIS sheets (7729 / 8077). The catalogue is three orange data
   sheets side by side, one per rack, each under its rack's name in red: a big black header (CARTRIDGE CATALOGUE)
   with a green tab (the rack's count), two column heads, and sixteen rows of tiny black text (slot, volume, where
   it is, its code). The volume being fetched is a black bar flashing across its sheet; a cartridge out of its slot
   shows where it went (→ DRV 2, → ACC); the restore set is marked down the margin.
   - the accessor's lane is one thin line down the right of the sheets, the picker a white block riding it on twos
     (carrying its cartridge's number); the four drives hang off the lane at their mouths as boxes (state, volume,
     two reels turning on twos, the block count), the CAP under them;
   - the status boxed under the title (STANDBY, RESTORING, LOAD FAULT red, SPARE COPY, RESTORE COMPLETE green,
     swapping solid and outline at 2.5 Hz at a change); the count of volumes read big at the foot.
   Same library, schedule, variants (?v=fault|complete) and sounds as the original (tapelib.js). */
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
  function accAt(t) {
    if (t < T0) return V0;
    for (const o of ops)
      if (t < o.t1) return o.k === 'move' ? o.v0 + (o.v1 - o.v0) * sm(clamp((t - o.t0) / (o.t1 - o.t0), 0, 1)) : o.v;
    const o = ops[ops.length - 1];
    return o.k === 'move' ? o.v1 : o.v;
  }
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
  // each slot's code column: three groups of digits from its label, the same every time
  const code = s => {
    let n = 7;
    for (const ch of s.label || 'EMPTY' + s.c + s.r) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    const g = k => pad(Math.floor(hash(n * 0.0013 + k * 7.1) * 1000), 3);
    return `${g(1)} ${g(2)} ${g(3)}`;
  };
  slots.forEach(s => (s.code = code(s)));

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port) {
      const sx0 = 50,
        lane = Math.max(w * 0.655, w - 560),
        gap = 22,
        sw = (lane - 28 - sx0 - 2 * gap) / 3;
      return {
        sheets: [0, 1, 2].map(i => [sx0 + i * (sw + gap), 120, sw, 712]),
        body: [236, 806],
        lane,
        drv: [lane + 26, w - 50],
        title: [w - 50, 40],
        stat: [w - 50, 128],
        count: [w - 50, 878, 64],
        fs: 15,
      };
    }
    const sx0 = 28,
      lane = w - 26,
      gap = 12,
      sw = (lane - 18 - sx0 - 2 * gap) / 3,
      top = 300,
      bh = clamp(h - 880, 560, 1200);
    return {
      sheets: [0, 1, 2].map(i => [sx0 + i * (sw + gap), top, sw, bh]),
      body: [top + 120, top + bh - 22],
      lane,
      drv: [28, w - 28],
      drvY: top + bh + 40,
      title: [50, 50, 'left'],
      stat: [50, 150, 'left'],
      count: [w - 50, h - 60, 84],
      fs: 13,
    };
  }

  // a drive: its box, its state and volume, two reels turning on twos, its block count
  function drive(d, x, y, w, h, lt) {
    const ds = drvAt(d, lt),
      [jp, en] = DST[ds.st],
      act = ds.st !== 'IDLE',
      flt = ds.st === 'FAULT',
      fl = flt ? flip(lt, 8) : ds.st === 'LOAD' || ds.st === 'EJECT' ? flip(lt, 6) : false,
      solid = ds.st === 'READ' || fl,
      k = flt ? 'r' : 'a',
      c = act ? A(k) : A('a', 0.45),
      ink = solid ? '#000' : c;
    FR(x, y, w, h, solid ? c : '#000');
    SR(x + 1, y + 1, w - 2, h - 2, c, 2);
    const fs = Math.min(h * 0.27, 24);
    T(`DRIVE ${d + 1}`, x + 10, y + h * 0.3, FB(fs, 900), ink, 'left', 'middle', 0.82);
    T(`${en}  ${jp}`, x + 10, y + h * 0.58, FC(fs * 0.8, 700), ink, 'left', 'middle');
    let sub = 'NO CARTRIDGE';
    if (d === 3) sub = `${bkS.label}  BLK ${pad(bk.b0 + Math.floor(lt * 1200), 6)}`;
    else if (ds.j) {
      const pos = tapePos(ds, lt);
      sub = `${ds.j.label}  BLK ${pad(ds.j.b0 + Math.floor(pos * 40000), 6)}`;
    }
    T(sub, x + 10, y + h * 0.82, FT(fs * 0.72), ink, 'left', 'middle');
    // the reels
    const r = Math.min(h * 0.3, 24),
      pos = act && ds.st !== 'FAULT' ? tapePos(ds, lt) : 0,
      spin = SPIN[ds.st] ? quant(lt, 12) * SPIN[ds.st] * TAU : 0;
    [
      [x + w - r * 3.4, 1 - pos],
      [x + w - r * 1.3, pos],
    ].forEach(([cx, pk], i) => {
      const cy = y + h / 2,
        a0 = spin * (i ? 1.08 : 1);
      pen(ink, 1.5);
      X.beginPath();
      X.arc(cx, cy, r, 0, TAU);
      X.moveTo(cx + r * (0.35 + 0.55 * clamp(pk, 0, 1)), cy);
      X.arc(cx, cy, r * (0.35 + 0.55 * clamp(pk, 0, 1)), 0, TAU);
      for (let s = 0; s < 3; s++) {
        const a = a0 + (s * TAU) / 3;
        X.moveTo(cx, cy);
        X.lineTo(cx + Math.cos(a) * r * 0.32, cy + Math.sin(a) * r * 0.32);
      }
      X.stroke();
    });
  }

  const dur = Math.max(9.5, tEnd + 2.3);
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

      const { w, h, port } = fitStage(stage(), 1700),
        G = lay(w, h, port),
        [b0, b1] = G.body,
        rh = (b1 - b0) / NS,
        tq = quant(lt, 12),
        O = A('a'),
        ink = '#000';

      // the sheets
      G.sheets.forEach(([x, y, sw, sh], c) => {
        const cut = Math.min(54, sw * 0.16);
        // the sheet: flat orange, its corner cut at the bottom left
        X.fillStyle = O;
        X.beginPath();
        X.moveTo(x, y);
        X.lineTo(x + sw, y);
        X.lineTo(x + sw, y + sh);
        X.lineTo(x + cut, y + sh);
        X.lineTo(x, y + sh - cut);
        X.closePath();
        X.fill();
        // the rack's name in red above it
        big('RACK-' + 'ABC'[c], x + 8, y - 14, port ? 34 : 44, A('r'), 'left', 0.7);
        // the header, the green tab, the column heads
        const n = slots.filter(s => s.c === c && 'LT'.includes(slotSt(s, lt)[0])).length,
          tab = `IN ${pad(n)}/${NS}`,
          tf = FB(port ? 15 : 19, 900),
          tw = MW(tab, tf) * 0.85 + 16,
          hs = 'CARTRIDGE CATALOGUE',
          hf = Math.min(
            port ? 26 : 34,
            fit(hs, z => FB(z, 900), sw - tw - 30, 99, 0.78)
          );
        T(hs, x + 10, y + 8 + (hf + 4) / 2 + hf * 0.36, FB(hf, 900), ink, 'left', 'alphabetic', 0.78);
        FR(x + sw - tw - 6, y + 8, tw, hf + 4, A('g'));
        T(tab, x + sw - 14, y + 10 + (hf + 4) / 2, tf, ink, 'right', 'middle', 0.85);
        FR(x + 6, y + hf + 18, sw - 12, 2, ink);
        const ch = b0 - 10;
        T('SLOT / VOLUME', x + 10, ch, FC(G.fs, 700), ink);
        T('LOCATION / CODE', x + sw * 0.52, ch, FC(G.fs, 700), ink);
        FR(x + sw * 0.5 - 1, b0 - 30, 1.5, b1 - b0 + 30, ink);
        // the rows: tiny black text; the fetched one a flashing black bar
        const f = FT(Math.min(G.fs, rh * 0.62));
        for (let r = 0; r < NS; r++) {
          const s = slots[c * NS + r],
            [st, a] = slotSt(s, lt),
            ry = b0 + r * rh,
            cy = ry + rh / 2,
            inv = st === 'T' && a;
          if (inv) FR(x + 4, ry + 1, sw - 8, rh - 2, ink);
          const tc = inv ? O : st === 'E' ? 'rgba(0,0,0,.4)' : ink;
          if (s.kind === 'rs' || s.kind === 'cpy') {
            X.fillStyle = tc;
            X.beginPath();
            X.moveTo(x + 4, cy - 5);
            X.lineTo(x + 10, cy);
            X.lineTo(x + 4, cy + 5);
            X.fill();
          }
          T(`${pad(r + 1)}  ${st === 'E' ? '-- EMPTY --' : s.label}`, x + 14, cy + 1, f, tc, 'left', 'middle');
          const loc =
            st === 'O'
              ? '→ ' + a
              : st === 'F'
                ? '→ CAP  REJECT'
                : st === 'T'
                  ? 'FETCH  取出'
                  : st === 'E'
                    ? ''
                    : s.code;
          T(loc, x + sw * 0.52, cy + 1, f, tc, 'left', 'middle');
          if (st === 'O' || st === 'F') {
            pen(ink, 1.5);
            X.strokeRect(x + 5, ry + 2, sw - 10, rh - 4);
          }
          if (st === 'F') FR(x + 14, cy, sw * 0.36, 1.5, ink);
        }
      });

      // the lane: one thin line, the rack rows ticked down it, the picker riding it
      const lx = G.lane,
        yv = v => b0 + v * (b1 - b0);
      pen(A('a', 0.8), 1.5);
      X.beginPath();
      X.moveTo(lx, b0);
      X.lineTo(lx, b1);
      for (let r = 0; r < NS; r++) {
        X.moveTo(lx - 7, yv(vS(r)));
        X.lineTo(lx, yv(vS(r)));
      }
      X.stroke();
      // the drives (and the CAP) hang off the lane at their mouths; in portrait they sit in a row under the sheets
      const [dx0, dx1] = G.drv;
      if (!port) {
        const dh = (b1 - b0) * DU * 0.8;
        for (let d = 0; d < ND; d++) {
          const cy = yv(vD(d));
          pen(A('a', 0.8), 1.5);
          X.beginPath();
          X.moveTo(lx, cy);
          X.lineTo(dx0, cy);
          X.stroke();
          drive(d, dx0, cy - dh / 2, dx1 - dx0, dh, lt);
        }
      } else {
        const gw = (dx1 - dx0 - 12) / 2,
          dh = 118;
        for (let d = 0; d < ND; d++)
          drive(d, dx0 + (d % 2) * (gw + 12), G.drvY + Math.floor(d / 2) * (dh + 12), gw, dh, lt);
      }
      {
        // the CAP: the I/O station, where a rejected cartridge goes
        const cy = port ? G.drvY + 2 * 130 + 30 : yv(VCAP),
          cx = port ? dx0 : dx0,
          rej = fj && lt >= fj.mBack,
          on = rej && (lt - fj.mBack > 1.2 || flip(lt, 8)),
          s = rej ? `CAP  I/O  ${fj.label}  REJECTED` : 'CAP  I/O STATION  EMPTY';
        if (!port) {
          pen(A('a', 0.8), 1.5);
          X.beginPath();
          X.moveTo(lx, cy);
          X.lineTo(dx0, cy);
          X.stroke();
        }
        const cf = FC(18, 700),
          cw = MW(s, cf) + 20;
        FR(cx, cy - 15, cw, 30, on ? A('r') : '#000');
        SR(cx + 1, cy - 14, cw - 2, 28, A(rej ? 'r' : 'a', rej ? 1 : 0.6), 1.5);
        T(s, cx + 10, cy + 1, cf, on ? '#000' : A(rej ? 'r' : 'a', rej ? 1 : 0.6), 'left', 'middle');
      }
      // the picker: a white block on the lane, the cartridge it carries beside it
      {
        const v = accAt(tq),
          y = yv(v),
          o = opAt(tq),
          cj = carried(tq),
          bw = 22,
          bh = Math.max(14, rh * 0.9);
        FR(lx - bw / 2, y - bh / 2, bw, bh, A('w'));
        if (o && (o.k === 'get' || o.k === 'put')) {
          const f = Math.floor((tq - o.t0) * 12 + 1e-6),
            ext = [0.5, 1, 0.5][f] ?? 0,
            len = 18 * ext;
          FR(o.side > 0 ? lx + bw / 2 : lx - bw / 2 - len, y - 2, len, 4, A('w'));
        }
        if (cj) {
          const s = cj.label,
            f = FB(16, 900),
            tw = MW(s, f) * 0.85 + 12,
            bx = port ? lx - bw / 2 - tw - 4 : lx - bw / 2 - tw - 4;
          FR(bx, y - 11, tw, 22, A(cj.fault && tq >= cj.tFault ? 'r' : 'w'));
          T(s, bx + 6, y + 1, f, '#000', 'left', 'middle', 0.85);
        }
      }

      // the title, the status, the count
      const tal = G.title[2] || 'right';
      cap(
        'TAPE LIBRARY',
        `磁気テープ保管庫   VAULT ${vault} // MAGI ARCHIVE ARC-${arc}`,
        G.title[0],
        G.title[1],
        30,
        'a',
        tal
      );
      {
        const s = status(lt),
          since = lt - s.t0,
          inv = s.k === 'r' ? flip(since, 5) : s.e === 'STANDBY' ? false : since > 0.84 || flip(since, 5);
        const [sw2] = mbox(
          [
            [s.e, 1],
            [`${s.j}  ${s.sub}`, 0.72],
          ],
          G.stat[0],
          G.stat[1],
          port ? 32 : 30,
          s.k,
          G.stat[2] || 'right',
          inv
        );
        const sec = clk0 + Math.floor(lt);
        T(
          `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
          port ? G.stat[0] + sw2 + 16 : G.stat[0] - sw2 - 16,
          G.stat[1] + 30,
          FT(20),
          A('a'),
          port ? 'left' : 'right'
        );
      }
      {
        const nRest = RJ.filter((j, i) => lt >= eff(i).tR1).length,
          mb = Math.round(RJ.reduce((a, j, i) => a + eff(i).mb * readF(eff(i), lt), 0)),
          [cx, cy, cz] = G.count,
          done = lt >= tEnd,
          lab = `READ  読取   ${pad(mb, 4)} MB`;
        big(`${pad(nRest)} / ${pad(RJ.length)}`, cx, cy, cz, A(done ? 'g' : 'b'), 'right', 0.7);
        T(lab, cx, cy - cz - 16, FC(19, 700), A(done ? 'g' : 'a'), 'right');
      }
      X.restore();
    },
  });
});
