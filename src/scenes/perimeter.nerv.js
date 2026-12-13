import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, lerp, mkOnce, n1, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  md = (a, n) => ((a % n) + n) % n,
  CL = 12 * AF, // a shutter's CLOSING run
  YSH = 1.92; // where the inside track ends, just above the shutter row (strip units)
// a run's speed profile (accelerate, cruise, brake), 0–1 in and out
const prof = u => {
  const a = 0.3,
    v = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) return (0.5 * v * u * u) / a;
  if (u < 1 - a) return 0.5 * v * a + v * (u - a);
  return 1 - (0.5 * v * (1 - u) ** 2) / a;
};

/* Perimeter sensors, NERV version: the giant boxed word and its column of labels (153212 PENETRATING, 14527).
   - the left half is one giant word in a heavy box, the perimeter's state: SECURE, BREACH (swapping solid and
     outline at 2.5 a second as the fence is cut), PENETRATING while the target crosses the corridor, BREACHED once
     it is through the inner fence, VERIFYING / FAULT in the false-alarm variant (?v=false|contained), and the
     verdict CONTAINED or FALSE ALARM; its Japanese under it, the status line and the track (target, zone, speed,
     time since the breach) under that, and a thick leader from the box to the zone the target is in;
   - down the right, every zone of the fence as a row: its three beams as fat bars (red once broken, one white cel
     first, yellow for a fault), its shutter as a slab (hatched while closing, a white cel, solid red), and a box
     with its number and state (flooded solid red where the target is, two-cel; BREACHED behind it).
   The target breaks the beams zone by zone, gets through, the shutters drop (its own first) and it is contained;
   or beams trip out of order with no seismic response, VERIFYING, one zone goes to SENSOR FAULT, the other's beams
   reset and it ends FALSE ALARM. Same random draws, timeline and sounds as the original (perimeter.js). */
EVN('perimeter', { tv: 1.2, eoe: 1.2, rb: 1.0 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    fals = pin === 'false' || pin === 'fault' || (pin !== 'contained' && chance(0.35)),
    NZ = pick([12, 14, 16]),
    RG = 3, // beams per zone
    sd = rr(0, 50),
    sector = pick(['EAST', 'WEST', 'NORTH', 'SOUTH', 'NE', 'SW']),
    MU = 12, // metres to a zone
    clk0 = ri(1, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59);

  /* Positions are (z, y): z in zones along the fence (zone k spans k to k+1, unwrapped; its number is k mod NZ),
     y in strip units: 0 the outer fence, 1 the inner fence, YSH above the shutters. */
  const d = chance(0.5) ? 1 : -1,
    z0 = ri(0, NZ - 1),
    tCut = snap(rr(1.4, 1.9)),
    trip = new Map(), // beam (zone * RG + j) → time
    reset = new Map(),
    camA = new Map(), // zone → assigned time
    shTc = new Map(), // zone → closing time
    SPL = [],
    hits = [];
  let tX = 1e9,
    tStop = 1e9,
    tCon = 1e9,
    tDiag = 1e9,
    tF = 1e9,
    tEnd = 1e9,
    camR = 1e9,
    zE = z0,
    zS = z0;
  const rungZ = b => Math.floor(b / RG) + (md(b, RG) + 0.5) / RG,
    zOf = z => Math.floor(z),
    // the nearest camera (one per zone, 0.3 of the way in) not yet assigned
    near = p => {
      let best = null;
      for (let k = Math.floor(p.z) - 2; k <= Math.floor(p.z) + 2; k++) {
        if (camA.has(k)) continue;
        const dd = Math.hypot(k + 0.3 - p.z, (1.55 - p.y) * 0.35);
        if (!best || dd < best.d) best = { k, d: dd };
      }
      return best ? best.k : null;
    };
  if (!fals) {
    const nz = ri(2, 3);
    zE = z0 + (nz - 1) * d;
    const za = z0 + (d > 0 ? rr(0.12, 0.28) : rr(0.72, 0.88)),
      zb = zE + (d > 0 ? rr(0.62, 0.82) : rr(0.18, 0.38));
    zS = Math.floor(zb + d * rr(0.05, 0.35)); // the shutter it is headed for
    const zsh = zS + 0.5,
      W1 = [lerp(zb, zsh, 0.5), 1.45];
    tX = snap(tCut + rr(2.7, 3.2));
    tStop = snap(tX + rr(2.3, 2.6));
    const l1 = Math.hypot(W1[0] - zb, (W1[1] - 1) * 0.4),
      l2 = Math.hypot(zsh - W1[0], (YSH - W1[1]) * 0.4);
    for (let t = tCut; t <= tStop + 1e-6; t += AF) {
      let z, y;
      if (t < tX) {
        const w = (t - tCut) / (tX - tCut),
          e = w + 0.05 * Math.sin(w * TAU * 2),
          base = 0.5 + 0.22 * n1(t * 1.3 + sd);
        z = za + (zb - za) * e;
        y = w < 0.12 ? lerp(0, base, w / 0.12) : w > 0.86 ? lerp(base, 1, (w - 0.86) / 0.14) : base;
      } else {
        const u = prof((t - tX) / (tStop - tX)) * (l1 + l2);
        if (u < l1) {
          z = lerp(zb, W1[0], u / l1);
          y = lerp(1, W1[1], u / l1);
        } else {
          z = lerp(W1[0], zsh, (u - l1) / l2);
          y = lerp(W1[1], YSH, (u - l1) / l2);
        }
      }
      SPL.push({ t, z, y, in: t >= tX });
    }
    // the beams it breaks, in order
    for (let k = Math.min(z0, zE); k <= Math.max(z0, zE); k++)
      for (let j = 0; j < RG; j++) {
        const b = k * RG + j,
          zr = rungZ(b);
        if ((zr - za) * d <= 0 || (zb - zr) * d <= 0) continue;
        const q = SPL.find(p => !p.in && (p.z - zr) * d >= 0);
        if (q) trip.set(b, q.t);
      }
    // cameras: one when the fence is cut, one at each new zone, one when it is inside
    const ev = [tCut + 0.35];
    for (let i = 1; i < SPL.length; i++) if (!SPL[i].in && zOf(SPL[i].z) !== zOf(SPL[i - 1].z)) ev.push(SPL[i].t + 0.2);
    ev.push(tX + 0.3);
    for (const t of ev.slice(0, 4)) {
      const c = near(tgt(t));
      if (c !== null) camA.set(c, snap(t));
    }
    // shutters: the target's first, then outward
    [0, -1, 1, -2, 2, -3, 3].forEach((o, i) => shTc.set(zS + o, snap(tX + (i ? 0.8 + i * 0.26 : 0.45))));
    tCon = snap(Math.max(tStop + 0.4, tX + 0.8 + 6 * 0.26 + CL + 0.25));
  } else {
    const nh = ri(6, 8);
    let t = tCut;
    for (let i = 0; i < nh; i++) {
      const k = i === 0 || chance(0.55) ? z0 : z0 + d,
        b = k * RG + ri(0, RG - 1);
      hits.push({ t: snap(t), b, z: rungZ(b), y: rr(0.3, 0.7) });
      if (!trip.has(b)) trip.set(b, snap(t));
      t += rr(0.3, 0.6);
    }
    tDiag = snap(hits[nh - 1].t + 0.6);
    tF = snap(tDiag + 1.3);
    tEnd = snap(tF + 0.9);
    camR = snap(tF + 0.4);
    for (const h of [hits[0], hits[2]]) {
      const c = near(h);
      if (c !== null) camA.set(c, snap(h.t + 0.35));
    }
    for (let j = 0; j < RG; j++) reset.set((z0 + d) * RG + j, snap(tF + 0.35));
    zE = z0 + d;
  }
  const dur = fals ? tEnd + 2.4 : tCon + 2.6,
    zLo = Math.min(z0, zE, zS),
    zHi = Math.max(z0, zE, zS) + 1,
    zC = (zLo + zHi) / 2; // the middle of the stretch on screen
  // the target at time t: {z, y}, or null
  function tgt(t) {
    if (t < tCut) return null;
    if (!fals) return SPL[Math.min(SPL.length - 1, Math.floor((t - tCut) * 24 + 1e-6))];
    if (t >= camR) return null;
    let h = null;
    for (const x of hits) if (x.t <= t) h = x;
    return h;
  }
  // a zone's seismic response at time t, 0–1 (none for a sensor fault)
  function seisAmp(k, t) {
    if (fals || t < tCut || t > tStop) return 0;
    const p = tgt(t);
    return p ? clamp(1 - Math.hypot(p.z - k - 0.5, (p.y - 1.3) * 0.3) / 1.1, 0, 1) ** 1.3 : 0;
  }
  const rungSt = (b, t) => {
    if (fals && Math.floor(b / RG) === z0 && t >= tF) return 'f';
    const tr = trip.has(b) ? trip.get(b) : 1e9,
      rs = reset.has(b) ? reset.get(b) : 1e9;
    return tr <= t && t < rs ? (t - tr < 2 * AF ? 'w' : 'r') : 'o';
  };
  // a zone's state: sec, track (flooded solid), flashb (the cut's black cel), trip (dark), fault
  function zst(k, t, tg) {
    if (fals && k === z0 && t >= tF) return 'fault';
    let tr = !fals && k === z0 && t >= tCut;
    for (let j = 0; j < RG; j++) if (rungSt(k * RG + j, t) !== 'o') tr = true;
    if (!tr) return 'sec';
    if (k === z0 && t < tCut + 1.4) return flip(t - tCut, 5) ? 'track' : 'flashb';
    if (tg && zOf(tg.z) === k && tg.y <= 1.05 && t < (fals ? tDiag : tX)) return 'track';
    return 'trip';
  }
  function shSt(k, t) {
    const tc = shTc.has(k) ? shTc.get(k) : 1e9;
    if (t < tc) return ['open', 0];
    if (t < tc + CL) return ['closing', Math.floor((t - tc) * 12) / (CL * 12)];
    if (t < tc + CL + AF) return ['white', 1];
    return ['closed', 1];
  }

  const zname = k => pad(md(k, NZ) + 1),
    // a zone number's unwrapped index near the incident (the stretch on screen), or the number itself
    zk = n => {
      for (let k = zLo - 4; k <= zHi + 4; k++) if (md(k, NZ) === n) return k;
      return n;
    },
    camOn = (k, t) => camA.has(k) && camA.get(k) <= t && t < camR,
    // the shutter sequence: by closing order, or (no closing) the stretch's shutters standing by
    shList = !fals
      ? [...shTc.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k)
      : [-3, -2, -1, 0, 1, 2, 3].map(o => zE + o);
  // the status: what the band says from when
  const ST = fals
    ? [
        [0, 'sec'],
        [tCut, 'cut'],
        [tCut + 1.4, 'trk'],
        [tDiag, 'verify'],
        [tF, 'fault'],
        [tEnd, 'fin'],
      ]
    : [
        [0, 'sec'],
        [tCut, 'cut'],
        [tCut + 1.4, 'trk'],
        [tX, 'shut'],
        [tCon, 'fin'],
      ];
  function status(lt, tg) {
    let i = 0;
    while (i < ST.length - 1 && lt >= ST[i + 1][0]) i++;
    const [t0, mode] = ST[i],
      u = lt - t0,
      fin = mode === 'fin',
      inv = fin ? u > 1.2 || flip(u, 5) : i > 0 && u < 1.2 && flip(u, 5),
      z = tg && tg.z !== undefined ? zOf(tg.z) : z0,
      [en, jp, k] = {
        sec: ['PERIMETER SECURE // POLLING ZONES', '監視中', 'a'],
        cut: [`INTRUDER ALERT // ZONE ${zname(z0)} FENCE CUT`, '侵入警報', 'r'],
        trk: [`TRACKING // ZONE ${zname(z)}`, '追跡中', 'r'],
        shut: ['INNER FENCE BREACHED // SHUTTERS CLOSING', '隔壁閉鎖', 'r'],
        verify: ['VERIFYING // NO VISUAL // NO SEISMIC', '確認中', 'b'],
        fault: [`SENSOR FAULT // ZONE ${zname(z0)}`, '感知器故障', 'b'],
        fin: fals ? ['FALSE ALARM // SENSOR FAULT', '誤報', 'b'] : ['TARGET TRACKED AND CONTAINED', '侵入者捕捉', 'g'],
      }[mode];
    return { mode, en, jp, k, inv };
  }

  // ---- the giant word: the perimeter's state ----
  const WORD = {
    sec: ['SECURE', '監視中'],
    cut: ['BREACH', '侵入'],
    trk: ['PENETRATING', '追跡中'],
    shut: ['BREACHED', '隔壁閉鎖'],
    verify: ['VERIFYING', '確認中'],
    fault: ['FAULT', '感知器故障'],
    fin: fals ? ['FALSE ALARM', '誤報'] : ['CONTAINED', '侵入者捕捉'],
  };
  // the track: target, zone, speed, time since the breach (the original's readout, shortened)
  function track(t, tg) {
    if (!tg) return [fals && t >= tF ? 'NONE' : 'NO CONTACT', '--', '--', '--'];
    const con = !fals && t >= tCon,
      tb = Math.min(quant(t, 12), fals ? 1e9 : tCon) - tCut;
    let spd = fals ? 'ERR' : '0.0m/s';
    if (!fals && t < tStop) {
      const i = SPL.indexOf(tg),
        p0 = SPL[Math.max(0, i - 6)],
        dx = (tg.z - p0.z) * MU,
        dy = (tg.y - p0.y) * 4;
      spd = `${(Math.hypot(dx, dy) / Math.max(AF, tg.t - p0.t)).toFixed(1)}m/s`;
    }
    return [
      fals ? 'UNCONFIRMED' : con ? 'CONTAINED' : 'TGT-01',
      tg.y > 1.05 ? 'INNER' : `Z${zname(zOf(tg.z))}`,
      spd,
      `T+${tb.toFixed(2).padStart(5, '0')}`,
    ];
  }
  const ZW = { sec: 'SECURE', trip: 'BREACHED', track: 'BREACH', flashb: 'BREACH', fault: 'FAULT' };

  // ---- layout ----
  function geo(w, h, port) {
    if (!port) {
      const cw = Math.min(600, w * 0.38);
      return { port, box: [60, 240, w - cw - 170, 280], col: [w - 50 - cw, 130, cw, h - 180], jy: 640 };
    }
    return { port, box: [50, 190, w - 100, 250], col: [50, 760, w - 100, h - 820], jy: 530 };
  }
  // a zone's row: three beam bars, the shutter slab, the box with the number and state
  function row(g, n, y, rh, lt, tg) {
    const [cx, , cw] = g.col,
      k = zk(n),
      st = zst(k, lt, tg),
      bh = rh * 0.78,
      bw = Math.min(44, cw * 0.075),
      ph = flip(lt, 6);
    for (let j = 0; j < RG; j++) {
      const b = rungSt(k * RG + j, lt),
        x = cx + j * (bw + 8);
      if (b === 'o') SR(x + 1, y + 1, bw - 2, bh - 2, A('g', 0.8), 2);
      else FR(x, y, bw, bh, b === 'w' ? A('w') : b === 'f' ? A('b') : A('r'));
    }
    const sx = cx + RG * (bw + 8) + 8,
      sw = bw * 0.7;
    if (shTc.has(k) || (fals && shList.includes(k))) {
      const [s] = shSt(k, lt);
      if (s === 'closed' || s === 'white') FR(sx, y, sw, bh, A(s === 'white' ? 'w' : 'r'));
      else if (s === 'closing') {
        if (flip(lt, 12)) stripes(sx, y, sw, bh, A('r'), 5, 0);
        SR(sx + 1, y + 1, sw - 2, bh - 2, A('r'), 2);
      } else SR(sx + 1, y + 1, sw - 2, bh - 2, A('a', 0.5), 1.5);
    }
    const x = sx + sw + 16,
      w = cx + cw - x,
      kk = st === 'sec' ? 'a' : st === 'fault' ? 'b' : 'r',
      solid = st === 'track' && ph,
      c = solid ? '#000' : A(kk, st === 'sec' ? 0.75 : 1);
    if (solid) FR(x, y, w, bh, A('r'));
    else {
      if (st === 'fault') stripes(x + 2, y + 2, w - 4, bh - 4, A('b', 0.25), 8, 0);
      SR(x + 1, y + 1, w - 2, bh - 2, A(kk, st === 'sec' ? 0.55 : 1), st === 'sec' ? 1.5 : 3);
    }
    const fs = Math.min(bh * 0.5, 26);
    T(`ZONE ${zname(k)}`, x + 12, y + bh / 2 + 1, FB(fs / 0.72, 900), c, 'left', 'middle', 0.8);
    T(ZW[st], x + w - 12, y + bh / 2 + 1, FC(fs * 0.95, 700), c, 'right', 'middle');
    return y + bh / 2;
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('cut', lt >= tCut, () => (sfx('alarm'), sfx('relay')));
      for (const [b, t] of trip) once('b' + b, lt >= t && t > tCut, () => chatS('relay'));
      for (const [k, t] of camA) once('c' + k, lt >= t, () => sfx('servo'));
      if (!fals) {
        once('x', lt >= tX, () => (sfx('klaxon'), sfx('hydraulic')));
        for (const [k, c] of shTc) once('s' + k, lt >= c + CL, () => chatS('lock'));
        once('con', lt >= tCon, () => (sfx('stamp'), sfx('ok')));
      } else {
        once('vf', lt >= tDiag, () => sfx('tape'));
        once('ft', lt >= tF, () => (sfx('stamp'), sfx('ng')));
        once('rs', lt >= tF + 0.35, () => sfx('ratchet'));
        once('end', lt >= tEnd, () => sfx('ok'));
      }
      const { w, h, port } = stage(),
        g = geo(w, h, port),
        tg = tgt(quant(lt, 12)),
        ss = status(lt, tg),
        [word, jw] = WORD[ss.mode],
        k = ss.k,
        [bx, by, bw, bh] = g.box,
        [cx, cy, , ch] = g.col,
        rh = ch / NZ;
      cap('PERIMETER SENSORS', `外周警戒   OUTER PERIMETER NET // SECTOR ${sector} // ${NZ} ZONES`, 50, 38, 28);
      // the column of zones
      T('BEAMS', cx, cy - 12, FC(port ? 18 : 16, 700), A('a'));
      T('ZONE / STATE', cx + g.col[2], cy - 12, FC(port ? 18 : 16, 700), A('a'), 'right');
      const ys = [];
      for (let n = 0; n < NZ; n++) ys.push(row(g, n, cy + n * rh, rh, lt, tg));
      // the leader from the word's box to the zone in question
      const zn = tg && tg.z !== undefined ? md(zOf(tg.z), NZ) : ss.mode === 'sec' ? -1 : md(z0, NZ);
      if (zn >= 0) {
        pen(A(k), 6);
        X.beginPath();
        if (!port) {
          const mx = (bx + bw + cx) / 2;
          X.moveTo(bx + bw, by + bh / 2);
          X.lineTo(mx, by + bh / 2);
          X.lineTo(mx, ys[zn]);
          X.lineTo(cx - 8, ys[zn]);
        } else {
          const ex = w - 22;
          X.moveTo(bx + bw, by + bh / 2);
          X.lineTo(ex, by + bh / 2);
          X.lineTo(ex, ys[zn]);
          X.lineTo(cx + g.col[2] + 6, ys[zn]);
        }
        X.stroke();
      }
      // the giant word in its heavy box: solid with the word in black while it swaps, and at the end
      const inv = ss.inv,
        c = inv ? '#000' : A(k);
      FR(bx, by, bw, bh, inv ? A(k) : '#000');
      SR(bx + 4, by + 4, bw - 8, bh - 8, A(k), 8);
      const es = Math.min(bh * 0.62, fit(word, z => FB(z, 900), bw - 90, 999, 0.62) * 0.72);
      big(word, bx + bw / 2, by + bh / 2 + es / 2, es, c, 'center', 0.62);
      // its Japanese, the status line and the track under it
      const jy = g.jy;
      TI(jw, bx, jy, FM(port ? 74 : 66, 900), A(k), 'left', 'alphabetic');
      T(ss.en, bx, jy + 44, FC(port ? 24 : 21, 700), A(k));
      const tv = track(lt, tg),
        tl = ['TARGET 目標', 'ZONE 区域', 'SPEED 速度', 'T+BREACH 経過'],
        tw = bw / 4;
      tl.forEach((s, i) => {
        const vs = Math.min(port ? 30 : 28, fit(tv[i], z => FB(z, 900), tw - 16, 999, 0.7) * 0.72);
        T(s, bx + i * tw, jy + 100, FC(port ? 18 : 16, 700), A('a'));
        T(
          tv[i],
          bx + i * tw,
          jy + (port ? 146 : 140),
          FB(vs / 0.72, 900),
          A(tg ? 'w' : 'a', tg ? 1 : 0.6),
          'left',
          'alphabetic',
          0.7
        );
      });
      X.restore();
    },
  });
});
