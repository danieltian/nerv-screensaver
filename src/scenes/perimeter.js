import { H, VM, W, X, retarget, zoomed } from '../core/canvas.js';
import { CHIP, viewKey } from '../core/layer.js';
import { TAU, chance, clamp, flip, lerp, mkOnce, n1, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  md = (a, n) => ((a % n) + n) % n,
  CL = 12 * AF, // a shutter's CLOSING run
  YSH = 1.92; // where the inside track ends, just above the shutter row (strip units)

// draw into the offscreen canvas c, w×h units at k device pixels a unit, with X, W and H pointing at it; the canvas
// is resized (and so cleared) only when its size changes. r: the part of those pixels it holds (x0, y0, w, h), or
// null for all of them
function paintInto(c, w, h, k, r, fn) {
  const [x0, y0, cw, ch] = r || [0, 0, Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k))];
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  const g = c.getContext('2d'),
    m = [k, 0, 0, k, -x0, -y0],
    back = retarget(g, w, h, m);
  try {
    g.setTransform(...m);
    fn();
  } finally {
    back();
  }
}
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
const fitMemo = new Map(),
  fitK = (s, ff, w, h, sx, tag) => {
    const key = `${tag}|${s}|${Math.round(w)}|${Math.round(h)}|${E.id}|${fontKey()}`;
    if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
    return fitMemo.get(key);
  },
  fb9 = z => FB(z, 900),
  fmz = z => FM(z);

/* Perimeter sensors (外周警戒). Not in the reference videos: an original screen in the monitors' vocabulary, laid
   out as one flat board (layout I; sheared into a slant after warnbig's plate until the owner asked for it straight,
   2026-12-12). On the board:
   - a status band along its top edge: the title block (外周警戒 / PERIMETER SENSORS), the state message, which
     swaps solid ↔ outline at 2.5 a second for 1.2 s at every change, and the clock;
   - the fence display: one stretch of the outer perimeter unrolled into a strip, the outer fence above, the inner
     below, the corridor crossed by beam sensors like ladder rungs, three to a zone; each zone a column with its
     number huge above the strip, a seismic pickup and a camera inside, and a row of defence shutters along the
     bottom;
   - below it, the zone table (every zone: beams intact, seismic level, camera, state), the track readout (target,
     position, speed, heading, zone, time since the breach) and the shutter sequence list.
   The arc: a bracket polls the zones; the outer fence is cut and the zone's column floods, red ↔ black at 2.5 a
   second, under a slanted 侵入 / BREACH plate; the target moves along the corridor breaking the beams one by one,
   zone by zone (the zone it is in floods solid red, the ones behind stay dark red), a track line following on twos
   and cameras slewing onto it; it breaks through the inner fence, the shutters drop in steps (hatched two-cel, a
   white cel, solid red), its own first; it stops against a closed shutter, bracketed, and the slanted plate ends on
   侵入者捕捉 / TARGET TRACKED AND CONTAINED. In about a third of showings (?v=false|contained pins it) beams trip out
   of order in two zones with no seismic response and no visual (VERIFYING), then the first zone goes to a hatched
   SENSOR FAULT, the other's beams reset, and the plate ends 誤報 / FALSE ALARM.
   Cost: the plane is drawn flat into one layer at its on-screen scale: frames and headings once a size, each zone
   column, table row, readout, list row and the band again only when what it shows changes; a frame is that layer
   copied onto the screen, with the beams, track, cones, rings, shutters and the plate (a cached picture) over it. */
EV('perimeter', { tv: 1.2, eoe: 1.2, rb: 1.0 }, 'tension', () => {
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

  // ---- the plane, laid out flat in plane units ----
  function geo(port) {
    const PW = port ? 800 : 1700,
      PH = port ? 1720 : 960,
      g = { port, PW, PH, fs: port ? 25 : 19 };
    if (!port) {
      g.band = [0, 0, PW, 92];
      g.title = [0, 0, 500, 92];
      g.stat = [516, 6, PW - 516 - 306, 80];
      g.clock = [PW - 296, 0, 296, 92];
      g.main = [0, 108, PW, 524];
      g.tab = [0, 650, 820, PH - 650];
      g.trk = [846, 650, 384, PH - 650];
      g.shl = [1256, 650, PW - 1256, PH - 650];
    } else {
      g.band = [0, 0, PW, 176];
      g.title = [0, 0, PW, 88];
      g.stat = [0, 100, PW - 280, 72];
      g.clock = [PW - 270, 96, 270, 80];
      g.main = [0, 192, PW, 780];
      g.tab = [0, 992, PW, 400];
      g.trk = [0, 1412, 384, PH - 1412];
      g.shl = [404, 1412, PW - 404, PH - 1412];
    }
    const [mx, my, mw, mh] = g.main,
      f = port
        ? { n0: 0.02, n1: 0.27, s0: 0.33, s1: 0.5, yp: 0.56, yc: 0.64, h0: 0.82, h1: 0.93 }
        : { n0: 0.02, n1: 0.36, s0: 0.43, s1: 0.65, yp: 0.7, yc: 0.78, h0: 0.84, h1: 0.94 };
    for (const k in f) g[k] = my + f[k] * mh;
    g.nv = port ? 2.6 : 4.6;
    g.zw = mw / g.nv;
    g.X = z => mx + mw / 2 + (z - zC) * g.zw;
    g.Y = y => (y <= 1 ? g.s0 + y * (g.s1 - g.s0) : g.s1 + ((y - 1) * (g.h0 - 8 - g.s1)) / (YSH - 1));
    g.k0 = Math.floor(zC - g.nv / 2) - 1;
    g.k1 = Math.ceil(zC + g.nv / 2) + 1;
    g.u = Math.min(g.zw, mh * 0.5);
    return g;
  }
  // where the plane sits on screen: centred and scaled to fit, flat (it was sheared into a slant until the owner asked
  // for it straight, 2026-12-12)
  function place(g) {
    const s = Math.min(W / g.PW, H / g.PH) * 0.97;
    X.translate(W / 2, H / 2);
    X.scale(s, s);
    X.translate(-g.PW / 2, -g.PH / 2);
    return s;
  }
  // a panel's heading: a solid tab, the English and the Japanese, a rule under them
  function heading(g, r, en, jp) {
    const [x, y, w] = r,
      f = FB(g.fs * 1.05, 900);
    FR(x, y, 10, g.fs * 1.5, A('a'));
    T(en, x + 20, y + g.fs * 0.78, f, A('a'), 'left', 'middle');
    TI(jp, x + 30 + MW(en, f), y + g.fs * 0.78, FM(g.fs), A('a', 0.85), 'left', 'middle', 1, 0.5);
    FR(x, y + g.fs * 1.5 + 6, w, 2, A('a', 0.6));
  }

  /* ---------- static: the plane's frame, the title block, headings ---------- */
  function drawStatic(g) {
    const { PW, PH } = g;
    FR(0, 0, PW, PH, '#000');
    // the title block
    const [tx, ty, tw, th] = g.title,
      j = '外周警戒',
      e = 'PERIMETER SENSORS';
    FR(tx, ty, tw, th, A('a'));
    const js = fitK(j, fmz, tw * 0.46, th * 0.72, 1, 'TJ'),
      jw = MW(j, FM(js));
    TI(j, tx + 18, ty + th * 0.54, FM(js), '#000', 'left', 'middle', 1, 1.5);
    const es = fitK(e, fb9, tw - jw - 56, th * 0.42, 0.84, 'TE');
    TI(e, tx + jw + 38, ty + th * 0.42, FB(es, 900), '#000', 'left', 'middle', 0.84);
    const sub = `OUTER PERIMETER NET // SECTOR ${sector}`;
    T(
      sub,
      tx + jw + 38,
      ty + th * 0.8,
      FC(
        fitK(sub, z => FC(z, 700), tw - jw - 56, Math.min(th * 0.17, g.fs * 0.85), 1, 'TS'),
        700
      ),
      '#000',
      'left',
      'middle'
    );
    // the plane's edge and the rule under the band
    SR(2, 2, PW - 4, PH - 4, A('a', 0.85), 4);
    FR(0, g.band[3] + 4, PW, 3, A('a'));
    // panel headings
    heading(g, g.tab, `ZONE TABLE // ${NZ} ZONES`, '区域一覧');
    heading(g, g.trk, 'TARGET TRACK', '目標追跡');
    heading(g, g.shl, 'SHUTTER SEQUENCE', '隔壁閉鎖順');
    // the zone table's column names
    const q = (g.tq = tabGeo(g)),
      hf = FB(g.fs * 0.72, 900);
    for (const c0 of q.sub)
      q.cols.forEach(([nm, f0]) => T(nm, c0 + f0 * q.sw + 4, q.hy, hf, A('a', 0.75), 'left', 'middle'));
    const sq = (g.sq = shGeo(g));
    sq.cols.forEach(([nm, f0]) => T(nm, sq.x + f0 * sq.w + 4, sq.hy, hf, A('a', 0.75), 'left', 'middle'));
    g.rq = trkGeo(g);
    g.rq.rows.forEach(([x, y, w, h], i) => {
      T(TL[i][0], x, y + h * 0.38, FB(g.fs * 0.82, 900), A('a'), 'left', 'middle');
      TI(TL[i][1], x, y + h * 0.38 + g.fs * 0.9, FM(g.fs * 0.62), A('a', 0.7), 'left', 'middle');
      if (i) FR(x, y, w, 1, A('a', 0.25));
    });
  }

  /* ---------- a zone's column of the fence display ---------- */
  function drawCol(g, k, s, t) {
    const x = g.X(k),
      zw = g.zw,
      [mx, my, mw, mh] = g.main,
      cx0 = Math.max(x, mx),
      cx1 = Math.min(x + zw, mx + mw);
    if (cx1 <= cx0) return;
    X.save();
    X.beginPath();
    X.rect(cx0, my, cx1 - cx0, mh);
    X.clip();
    FR(x, my, zw, mh, '#000');
    if (s === 'track') FR(x, my, zw, mh, A('r'));
    else if (s === 'trip') FR(x, my, zw, mh, A('r', 0.3));
    else if (s === 'fault') stripes(x, my, zw, mh, A('b', 0.22), 18, 0);
    const ink = c => (s === 'track' ? '#000' : c);
    // the column's edges: dashed, solid across the strip
    X.strokeStyle = ink(A('a', 0.55));
    X.lineWidth = 2;
    X.setLineDash([10, 8]);
    for (const ex of [x + 2, x + zw - 2]) {
      L(ex, my, ex, g.s0 - 16);
      L(ex, g.s1 + 16, ex, my + mh);
    }
    X.setLineDash([]);
    X.lineWidth = 4;
    for (const ex of [x + 2, x + zw - 2]) L(ex, g.s0 - 16, ex, g.s1 + 16);
    // the number, huge, and its labels
    const nh = g.n1 - g.n0,
      nf = fitK('00', fb9, zw * 0.78, nh * 0.8, 0.9, 'N'),
      sf = clamp(nh * 0.09, 12, g.fs),
      c = s === 'sec' ? A('a') : s === 'fault' ? A('b') : s === 'trip' || s === 'flashb' ? A('r') : '#000';
    TI(zname(k), x + zw * 0.5, g.n0 + nh * 0.56, FB(nf, 900), c, 'center', 'middle', 0.9);
    T(`ZONE ${zname(k)}`, x + 12, g.n0 + 2, FB(sf, 900), ink(A('a', 0.9)), 'left', 'top');
    TI(`第${zname(k)}区域`, x + zw - 12, g.n0 + 2, FM(sf), ink(A('a', 0.9)), 'right', 'top');
    const w = s === 'sec' ? 'SECURE' : s === 'fault' ? 'FAULT' : s === 'trip' ? 'BREACHED' : 'BREACH',
      wk = s === 'sec' ? A('g') : s === 'fault' ? A('b') : s === 'trip' || s === 'flashb' ? A('r') : '#000';
    T(w, x + zw * 0.5, g.n1 + 2, FB(sf * 1.1, 900), wk, 'center', 'top');
    // the strip: hatch, fences, posts
    if (s !== 'track') stripes(x, g.s0, zw, g.s1 - g.s0, A('a', 0.07), 10, 0);
    X.strokeStyle = ink(A('a'));
    X.lineWidth = 7;
    L(x, g.s0, x + zw, g.s0);
    X.lineWidth = 5;
    L(x, g.s1, x + zw, g.s1);
    X.fillStyle = ink(A('a'));
    for (let j = 0; j <= RG; j++) {
      const px = g.X(k + j / RG);
      X.fillRect(px - 5, g.s0 - 9, 10, 18);
      X.fillRect(px - 4, g.s1 - 7, 8, 14);
    }
    // the seismic pickup and the camera inside the inner fence
    const cf = FC(Math.max(11, g.fs * 0.72), 700),
      xp = g.X(k + 0.55);
    X.strokeStyle = ink(A('b'));
    X.lineWidth = 2;
    X.beginPath();
    X.arc(xp, g.yp, 6, 0, TAU);
    X.stroke();
    T(`SEIS-${zname(k)}`, xp + 12, g.yp, cf, ink(A('b', 0.8)), 'left', 'middle');
    const xc = g.X(k + 0.2),
      on = camOn(k, t),
      neg = on && fals && t >= tDiag,
      tw = Math.max(70, g.fs * 4),
      th = g.fs * 1.15,
      tf = FB(fitK('CAM-00', fb9, tw * 0.84, th * 0.72, 0.9, 'C'), 900);
    FR(xc - 7, g.yc - 7, 14, 14, ink(A('b')));
    if (on) FR(xc + 14, g.yc - th / 2, tw, th, neg ? A('r') : s === 'track' ? '#000' : A('b'));
    else SR(xc + 14.75, g.yc - th / 2 + 0.75, tw - 1.5, th - 1.5, ink(A('b', 0.6)), 1.5);
    T(
      neg ? 'NO VIS' : `CAM-${zname(k)}`,
      xc + 14 + tw / 2,
      g.yc + 1,
      tf,
      on ? (s === 'track' && !neg ? A('b') : '#000') : ink(A('b', 0.8)),
      'center',
      'middle',
      0.9
    );
    // the shutter's frame and name
    const sw = zw * 0.62;
    X.strokeStyle = ink(A('w', 0.7));
    X.lineWidth = 3;
    X.strokeRect(x + zw / 2 - sw / 2, g.h0, sw, g.h1 - g.h0);
    T(`SH-${zname(k)} 隔壁`, x + zw / 2 - sw / 2, g.h1 + 4, cf, ink(A('w', 0.75)), 'left', 'top');
    X.restore();
  }

  /* ---------- the zone table ---------- */
  function tabGeo(g) {
    const [x, y, w, h] = g.tab,
      half = Math.ceil(NZ / 2),
      top = y + g.fs * 1.5 + 14,
      hh = g.fs * 1.1,
      rh = (y + h - 6 - top - hh) / half,
      sw = (w - 24) / 2;
    return {
      half,
      sw,
      sub: [x, x + sw + 24],
      hy: top + hh / 2,
      ry: top + hh,
      rh,
      cols: [
        ['ZONE', 0],
        ['BEAMS', 0.17],
        ['SEISMIC', 0.38],
        ['CAM', 0.6],
        ['STATE', 0.74],
      ],
      f: FB(Math.min(rh * 0.55, g.fs * 0.95), 900),
      fw: FB(Math.min(rh * 0.5, fit('BREACHED', fb9, sw * 0.24, 99, 0.86)), 900),
    };
  }
  const ZK = { sec: 'g', trip: 'r', track: 'r', flashb: 'r', fault: 'b' },
    ZWD = { sec: 'SECURE', trip: 'BREACHED', track: 'BREACH', flashb: 'BREACH', fault: 'FAULT' };
  function tabRow(g, n, v) {
    const q = g.tq,
      x = q.sub[n < q.half ? 0 : 1],
      y = q.ry + (n % q.half) * q.rh,
      w = q.sw,
      h = q.rh,
      cy = y + h / 2,
      k = ZK[v.st];
    FR(x, y + 1, w, h - 2, (n % q.half) % 2 ? A('a', 0.06) : '#000');
    T(`Z${pad(n + 1)}`, x + 4, cy, q.f, v.st === 'sec' ? A('a') : A(k), 'left', 'middle');
    // beams: a lamp each
    const lx = x + w * 0.17 + 4,
      lw = (w * 0.19) / RG;
    v.beams.forEach((b, j) => {
      if (b === 'o') SR(lx + j * lw + 0.75, cy - h * 0.22, lw - 5, h * 0.44, A('g', 0.8), 1.5);
      else FR(lx + j * lw, cy - h * 0.22, lw - 4, h * 0.44, b === 'w' ? A('w') : b === 'f' ? A('b') : A('r'));
    });
    // seismic: six steps
    const sx = x + w * 0.38 + 4,
      sp = (w * 0.2) / 6;
    for (let i = 0; i < 6; i++)
      if (i < v.seis) FR(sx + i * sp, cy - h * 0.18, sp - 2, h * 0.36, i >= 4 ? A('r') : A('b'));
      else SR(sx + i * sp + 0.5, cy - h * 0.18 + 0.5, sp - 3, h * 0.36 - 1, A('b', 0.3), 1);
    T(v.cam ? pad(n + 1) : '--', x + w * 0.6 + 4, cy, q.f, v.cam ? A('b') : A('a', 0.4), 'left', 'middle');
    const bx = x + w * 0.74,
      bw = w * 0.26 - 2,
      solid = v.st !== 'sec' && !(v.st === 'track' && !v.ph);
    if (solid) FR(bx, y + 3, bw, h - 6, A(k));
    else SR(bx + 0.75, y + 3.75, bw - 1.5, h - 7.5, A(k, v.st === 'sec' ? 0.6 : 1), 1.5);
    T(ZWD[v.st], bx + bw / 2, cy + 1, q.fw, solid ? '#000' : A(k, v.st === 'sec' ? 0.8 : 1), 'center', 'middle', 0.86);
  }

  /* ---------- the track readout ---------- */
  const TL = [
    ['TARGET', '目標'],
    ['POSITION', '位置'],
    ['SPEED', '速度'],
    ['HEADING', '方位'],
    ['ZONE', '区域'],
    ['T+BREACH', '経過'],
  ];
  function trkGeo(g) {
    const [x, y, w, h] = g.trk,
      top = y + g.fs * 1.5 + 14,
      rh = (y + h - 4 - top) / TL.length,
      lw = Math.min(w * 0.4, g.fs * 6);
    return {
      rows: TL.map((_, i) => [x, top + i * rh, w, rh]),
      lw,
      vf: FT(fit('X+0000 Y+00', z => FT(z), w - lw - 8, Math.min(rh * 0.5, g.fs * 1.3))),
    };
  }
  function trkVal(g, i, s, k) {
    const q = g.rq,
      [x, y, w, h] = q.rows[i];
    FR(x + q.lw, y + 2, w - q.lw, h - 4, '#000');
    T(s, x + w - 4, y + h * 0.5, q.vf, A(k), 'right', 'middle');
  }
  function trkVals(t, tg) {
    const none = ['----', 'a'];
    if (!tg) return [fals && t >= tF ? ['NONE // FAULT', 'b'] : ['NO CONTACT', 'g'], none, none, none, none, none];
    const sg = v => (v < 0 ? '-' : '+') + String(Math.abs(Math.round(v))).padStart(4, '0'),
      con = !fals && t >= tCon,
      tb = Math.min(quant(t, 12), fals ? 1e9 : tCon) - tCut,
      el = [`T+${tb.toFixed(2).padStart(5, '0')}`, con ? 'g' : 'w'],
      zn = tg.y > 1.05 ? ['INNER', 'r'] : [`Z${zname(zOf(tg.z))}`, 'r'];
    let spd = ['ERR', 'r'],
      hdg = ['ERR', 'r'];
    if (!fals) {
      const i = SPL.indexOf(tg),
        p0 = SPL[Math.max(0, i - 6)],
        dx = (tg.z - p0.z) * MU,
        dy = (tg.y - p0.y) * 4,
        v = Math.hypot(dx, dy) / Math.max(AF, tg.t - p0.t);
      if (t >= tStop) {
        spd = ['0.0m/s', 'g'];
        hdg = ['HOLD', 'g'];
      } else {
        spd = [`${v.toFixed(1)}m/s`, 'w'];
        hdg = [`${pad(Math.round(md((Math.atan2(dx, -dy) * 180) / Math.PI, 360)) % 360, 3)}°`, 'w'];
      }
    }
    return [
      fals ? ['UNCONFIRMED', 'b'] : con ? ['CONTAINED', 'g'] : ['TGT-01', 'r'],
      [`X${sg((tg.z - zLo) * MU)} Y${sg(tg.y * 4)}`, 'w'],
      spd,
      hdg,
      zn,
      el,
    ];
  }

  /* ---------- the shutter sequence ---------- */
  function shGeo(g) {
    const [x, y, w, h] = g.shl,
      top = y + g.fs * 1.5 + 14,
      hh = g.fs * 1.1,
      rh = (y + h - 4 - top - hh) / shList.length;
    return {
      x,
      w,
      hy: top + hh / 2,
      ry: top + hh,
      rh,
      cols: [
        ['No', 0],
        ['SHUTTER', 0.13],
        ['STATE', 0.42],
        ['CLOSED AT', 0.74],
      ],
      f: FB(Math.min(rh * 0.56, g.fs * 0.95), 900),
      ft: FT(Math.min(rh * 0.56, g.fs)),
      fw: FB(Math.min(rh * 0.5, fit('CLOSING', fb9, w * 0.26, 99, 0.86)), 900),
    };
  }
  function shRow(g, i, v) {
    const q = g.sq,
      k = shList[i],
      y = q.ry + i * q.rh,
      h = q.rh,
      cy = y + h / 2,
      x = q.x,
      w = q.w;
    FR(x, y + 1, w, h - 2, i % 2 ? A('a', 0.06) : '#000');
    T(pad(i + 1), x + 4, cy, q.f, A('a', 0.8), 'left', 'middle');
    T(`SH-${zname(k)}`, x + w * 0.13 + 4, cy, q.f, v.st === 'open' ? A('w', 0.8) : A('w'), 'left', 'middle');
    const [word, kk, solid] =
        v.st === 'open'
          ? [fals ? 'STANDBY' : 'OPEN', 'g', false]
          : v.st === 'closing'
            ? ['CLOSING', 'b', v.ph]
            : v.st === 'white'
              ? ['SHUT', 'w', true]
              : ['SHUT', 'r', true],
      bx = x + w * 0.42,
      bw = w * 0.3;
    if (solid) FR(bx, y + 3, bw, h - 6, A(kk));
    else SR(bx + 0.75, y + 3.75, bw - 1.5, h - 7.5, A(kk, v.st === 'open' ? 0.6 : 1), 1.5);
    T(word, bx + bw / 2, cy + 1, q.fw, solid ? '#000' : A(kk, v.st === 'open' ? 0.8 : 1), 'center', 'middle', 0.86);
    const tc = shTc.has(k) ? shTc.get(k) + CL - tCut : 0;
    T(
      v.st === 'closed' || v.st === 'white' ? `T+${tc.toFixed(2)}` : '--.--',
      x + w - 4,
      cy,
      q.ft,
      A('w', 0.85),
      'right',
      'middle'
    );
  }

  /* ---------- the band: the state message and the clock ---------- */
  function band(g, s) {
    const [x, y, w, h] = g.stat,
      c = s.inv ? '#000' : A(s.k);
    FR(x - 4, y - 4, w + 8, h + 8, '#000');
    FR(x, y, w, h, s.inv ? A(s.k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(s.k), 3);
    const js = fitK(s.jp, fmz, w * 0.26, h * 0.62, 1, 'BJ'),
      jw = MW(s.jp, FM(js)),
      es = fitK(s.en, fb9, w - jw - 60, h * 0.5, 0.86, 'BE');
    TI(s.en, x + 18, y + h * 0.54, FB(es, 900), c, 'left', 'middle', 0.86);
    TI(s.jp, x + w - 18, y + h * 0.54, FM(js), c, 'right', 'middle', 1, 1);
  }
  function clock(g, sec, lamp, k) {
    const [x, y, w, h] = g.clock,
      dh = Math.min(h * 0.5, (w - 70) / 5.3);
    FR(x, y, w, h, '#000');
    SR(x + 1.5, y + 7.5, w - 3, h - 15, A('a'), 2);
    if (lamp) FR(x + 14, y + h / 2 - 8, 16, 16, A(k));
    T('TIME', x + 14, y + 20, FB(g.fs * 0.6, 900), A('a'), 'left', 'top');
    const clk = `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    seven(clk, x + w - 14, y + (h - dh) / 2, dh, A('w'), 'rgba(0,0,0,0)', 'right');
  }

  /* ---------- live, over the copied plane ---------- */
  function live(g, lt, af, tg, st) {
    const q = quant(lt, 12),
      [mx, my, mw, mh] = g.main,
      ink = (k, c) => (st[k] === 'track' ? '#000' : c);
    X.save();
    X.beginPath();
    X.rect(mx, my, mw, mh);
    X.clip();
    // the beams: whole (green), broken (a gap with jagged ends), faulted (dashed amber)
    for (let k = g.k0; k <= g.k1; k++)
      for (let j = 0; j < RG; j++) {
        const b = k * RG + j,
          s = rungSt(b, lt),
          x = g.X(rungZ(b)),
          y0 = g.s0 + 9,
          y1 = g.s1 - 7;
        if (s === 'o') {
          X.strokeStyle = ink(k, A('g'));
          X.lineWidth = 3;
          L(x, y0, x, y1);
        } else if (s === 'f') {
          X.strokeStyle = A('b');
          X.lineWidth = 4;
          X.setLineDash([8, 6]);
          L(x, y0, x, y1);
          X.setLineDash([]);
        } else {
          const m = (y0 + y1) / 2,
            gp = (y1 - y0) * 0.16;
          X.strokeStyle = s === 'w' ? A('w') : ink(k, A('r'));
          X.lineWidth = 5;
          X.beginPath();
          X.moveTo(x, y0);
          X.lineTo(x, m - gp);
          X.lineTo(x + 7, m - gp + 6);
          X.moveTo(x, y1);
          X.lineTo(x, m + gp);
          X.lineTo(x - 7, m + gp - 6);
          X.stroke();
        }
      }
    // seismic rings stepping out on twos
    X.lineWidth = 2;
    for (let k = g.k0; k <= g.k1; k++) {
      const a = seisAmp(k, q);
      if (a < 0.15) continue;
      const xp = g.X(k + 0.55);
      X.strokeStyle = ink(k, A('b'));
      X.beginPath();
      const n = 1 + Math.floor(md(Math.floor(af / 2) + k, 3) * a * 1.4);
      for (let i = 1; i <= n; i++) {
        X.moveTo(xp + 6 + i * 8, g.yp);
        X.arc(xp, g.yp, 6 + i * 8, 0, TAU);
      }
      X.stroke();
    }
    // the polling bracket, stepping along the zone numbers until the cut
    if (lt < tCut) {
      const n = Math.max(1, Math.floor(g.nv)),
        k = Math.floor(zC - g.nv / 2 + 0.5) + (Math.floor(af / 4) % n),
        x0 = g.X(k) + 8,
        x1 = g.X(k + 1) - 8,
        y0 = g.n0 + 26,
        y1 = g.n1 - 2,
        s = 20;
      X.strokeStyle = A('w');
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(x0, y0 + s);
      X.lineTo(x0, y0);
      X.lineTo(x0 + s, y0);
      X.moveTo(x1 - s, y0);
      X.lineTo(x1, y0);
      X.lineTo(x1, y0 + s);
      X.moveTo(x1, y1 - s);
      X.lineTo(x1, y1);
      X.lineTo(x1 - s, y1);
      X.moveTo(x0 + s, y1);
      X.lineTo(x0, y1);
      X.lineTo(x0, y1 - s);
      X.stroke();
    }
    // the shutters: open is two jambs; closing drops in steps, hatched two-cel; then a white cel, then solid
    for (let k = g.k0; k <= g.k1; k++) {
      const [s, f] = shSt(k, lt),
        x = g.X(k + 0.5),
        w = g.zw * 0.62,
        h = g.h1 - g.h0;
      if (s === 'open') {
        FR(x - w / 2 + 3, g.h0 + 3, w * 0.08, h - 6, ink(k, A('g', 0.8)));
        FR(x + w / 2 - 3 - w * 0.08, g.h0 + 3, w * 0.08, h - 6, ink(k, A('g', 0.8)));
        continue;
      }
      const hh = (h - 6) * Math.max(0.12, f),
        c = s === 'white' ? A('w') : s === 'closed' ? A('r') : flip(lt, 12) ? A('b') : A('r');
      if (s === 'closing') stripes(x - w / 2 + 3, g.h0 + 3, w - 6, hh, c, 12, 0);
      else FR(x - w / 2 + 3, g.h0 + 3, w - 6, hh, c);
    }
    // the track, the cameras' cones and the target
    if (tg) {
      X.strokeStyle = fals && lt >= tF ? A('b') : A('w');
      X.lineWidth = 3;
      X.setLineDash([10, 7]);
      X.beginPath();
      if (!fals) {
        const n = Math.min(SPL.length, Math.floor((q - tCut) * 24) + 1);
        for (let i = 0; i < n; i += 2) X.lineTo(g.X(SPL[i].z), g.Y(SPL[i].y));
      } else for (const h of hits) if (h.t <= lt) X.lineTo(g.X(h.z), g.Y(h.y));
      X.stroke();
      X.setLineDash([]);
      const x = g.X(tg.z),
        y = g.Y(tg.y);
      for (const [k] of camA) {
        if (!camOn(k, lt) || k < g.k0 || k > g.k1) continue;
        const cx = g.X(k + 0.2),
          a = Math.atan2(y - g.yc, x - cx),
          r = Math.hypot(x - cx, y - g.yc) + 30;
        X.beginPath();
        X.moveTo(cx, g.yc);
        X.lineTo(cx + Math.cos(a - 0.14) * r, g.yc + Math.sin(a - 0.14) * r);
        X.lineTo(cx + Math.cos(a + 0.14) * r, g.yc + Math.sin(a + 0.14) * r);
        X.closePath();
        X.strokeStyle = ink(k, A('b'));
        X.lineWidth = 2;
        X.stroke();
      }
      const con = !fals && lt >= tCon,
        r = Math.max(12, g.fs * 0.75),
        c = st[zOf(tg.z)] === 'track' && tg.y <= 1.05 ? '#000' : con ? A('g') : fals && lt >= tF ? A('b') : A('w');
      X.strokeStyle = c;
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(x, y - r);
      X.lineTo(x + r, y);
      X.lineTo(x, y + r);
      X.lineTo(x - r, y);
      X.closePath();
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        X.moveTo(x + dx * r * 1.3, y + dy * r * 1.3);
        X.lineTo(x + dx * r * 2.1, y + dy * r * 2.1);
      }
      X.stroke();
      if (flip(lt, 6) || con) FR(x - r * 0.4, y - r * 0.4, r * 0.8, r * 0.8, c);
      const lf = FB(g.fs * 0.9, 900);
      if (con) {
        SR(x - r * 2.8, y - r * 2.8, r * 5.6, r * 5.6, A('g'), 3);
        T('CONTAINED 捕捉', x + r * 3.2, y - r * 1.6, lf, A('g'), 'left', 'middle');
      } else T(fals ? 'TGT-??' : 'TGT-01', x + r * 1.6, y - r * 1.6, lf, c, 'left', 'alphabetic');
      if (!fals && lt >= tCut + 1.4 && lt < tX) {
        const w = g.zw * 0.7;
        chevrons(d > 0 ? x - w - r : x + r, g.s1 + 8, w, 14, ink(zOf(tg.z), A('w', 0.8)), Math.floor(af / 2) * 7, d);
      }
    }
    X.restore();
  }
  // the slanted plates: 侵入 / BREACH at the cut, and the verdict; pictures cached per wording and state
  const pc = new Map();
  function plateAt(lt) {
    if (!fals && lt >= tCon)
      return ['侵入者捕捉', 'TARGET TRACKED AND CONTAINED', 'g', lt - tCon > 1.2 || flip(lt - tCon, 5), 0.3];
    if (fals && lt >= tEnd)
      return ['誤報', 'FALSE ALARM // SENSOR FAULT', 'b', lt - tEnd > 1.2 || flip(lt - tEnd, 5), 0.3];
    if (lt >= tCut && lt < tCut + 1.4) return ['侵入', `BREACH // ZONE ${zname(z0)}`, 'r', !flip(lt - tCut, 5), 0.72];
    return null;
  }
  // a plate's size (pw × ph units) and type sizes
  function plateGeo(g, jp, en) {
    const [, , mw, mh] = g.main,
      ph = g.port ? mh * 0.3 : mh * 0.42,
      maxw = mw * 0.86,
      js = fitK(jp, fmz, maxw * 0.84, ph * 0.46, 1, 'PJ'),
      es = fitK(en, fb9, maxw * 0.86, ph * 0.21, 0.86, 'PE'),
      pw = Math.min(maxw, Math.max(MW(jp, FM(js)), MW(en, FB(es, 900)) * 0.86) + ph * 0.5);
    return { pw, ph, js, es };
  }
  // a plate from (0, 0)
  function platePaint({ pw, ph, js, es }, jp, en, k, inv) {
    const c = inv ? '#000' : A(k);
    FR(0, 0, pw, ph, inv ? A(k) : '#000');
    SR(3, 3, pw - 6, ph - 6, A(k), 6);
    SR(14, 14, pw - 28, ph - 28, c, 2.5);
    TI(jp, pw / 2, ph * 0.4, FM(js), c, 'center', 'middle', 1, 2);
    TI(en, pw / 2, ph * 0.78, FB(es, 900), c, 'center', 'middle', 0.86);
  }
  function plate(g, p, kk) {
    const [jp, en, k, inv, at] = p,
      [mx, my, mw, mh] = g.main;
    if (zoomed()) {
      // in a close-up (the view magnifies the screen) a plate past CHIP a side is drawn directly, not cached
      const q = plateGeo(g, jp, en);
      if (Math.max(q.pw, q.ph) * kk > CHIP) {
        X.save();
        X.translate(mx + mw / 2 - q.pw / 2, my + mh * at - q.ph / 2);
        platePaint(q, jp, en, k, inv);
        X.restore();
        return;
      }
    }
    const key = [jp, en, k, inv, kk.toFixed(3), E.id, fontKey(), g.port].join('|');
    let e = pc.get(key);
    if (!e) {
      const q = plateGeo(g, jp, en),
        cv = document.createElement('canvas');
      paintInto(cv, q.pw, q.ph, kk, null, () => platePaint(q, jp, en, k, inv));
      e = { cv, pw: q.pw, ph: q.ph };
      pc.set(key, e);
      if (pc.size > 24) pc.delete(pc.keys().next().value);
    }
    X.drawImage(e.cv, mx + mw / 2 - e.pw / 2, my + mh * at - e.ph / 2, e.pw, e.ph);
  }

  // the part of a picture fw × fh device pixels, at (0, 0) in X's units, that is on the canvas, with a pixel or two
  // round it: [x0, y0, w, h], in its pixels
  function onCanvas(fw, fh) {
    const m = X.getTransform(),
      W1 = Math.max(1, Math.ceil(fw)),
      H1 = Math.max(1, Math.ceil(fh)),
      x0 = clamp(Math.floor(-m.e) - 2, 0, W1 - 1),
      y0 = clamp(Math.floor(-m.f) - 2, 0, H1 - 1),
      x1 = clamp(Math.ceil(X.canvas.width - m.e) + 2, x0 + 1, W1),
      y1 = clamp(Math.ceil(X.canvas.height - m.f) + 2, y0 + 1, H1);
    return [x0, y0, x1 - x0, y1 - y0];
  }

  /* ---------- layers ---------- */
  const board = { c: document.createElement('canvas'), size: '', ck: {}, g: null, kk: 1 };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur,
    cam: null,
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
      const cvs = X.canvas,
        af = Math.floor(lt * 24),
        q = quant(lt, 12),
        tg = tgt(q),
        port = W < H * 0.95,
        size = `${cvs.width}x${cvs.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
      FR(0, 0, W, H, '#000');
      X.save();
      if (board.size !== size) {
        board.g = geo(port);
        board.ck = {};
      }
      const g = board.g,
        s = place(g),
        kk = s * VM[0],
        // the plane's pixels on the canvas: all of them, but in a close-up (the canvas holds part of the screen,
        // magnified) only those, so the layer stays the canvas's size
        cr = zoomed() ? onCanvas(g.PW * kk, g.PH * kk) : null;
      // the flat plane, each part drawn again when what it shows changes
      const st = {};
      for (let k = g.k0; k <= g.k1; k++) st[k] = zst(k, lt, tg);
      const zs = Array.from({ length: NZ }, (_, n) => {
          const k = zk(n),
            v = zst(k, lt, tg);
          return {
            st: v,
            beams: Array.from({ length: RG }, (_, j) => rungSt(k * RG + j, lt)),
            seis: Math.round(seisAmp(k, q) * 6),
            cam: camOn(k, lt),
            ph: v === 'track' && flip(lt, 6) ? 1 : 0,
          };
        }),
        sv = trkVals(lt, tg),
        ss = status(lt, tg),
        sec = clk0 + Math.floor(lt),
        lamp = flip(lt, 3),
        shv = shList.map(k => {
          const [v] = shSt(k, lt);
          return { st: v, ph: v === 'closing' && flip(lt, 12) ? 1 : 0 };
        });
      paintInto(board.c, g.PW, g.PH, kk, cr, () => {
        if (board.size !== size) {
          drawStatic(g);
          board.size = size;
        }
        for (let k = g.k0; k <= g.k1; k++)
          dirty('k' + k, `${st[k]}|${camOn(k, lt)}|${fals && lt >= tDiag}`, () => drawCol(g, k, st[k], lt));
        zs.forEach((v, n) =>
          dirty('z' + n, `${v.st}|${v.beams.join('')}|${v.seis}|${v.cam}|${v.ph}`, () => tabRow(g, n, v))
        );
        sv.forEach(([v, k], i) => dirty('r' + i, `${v}|${k}`, () => trkVal(g, i, v, k)));
        shv.forEach((v, i) => dirty('h' + i, `${v.st}|${v.ph}`, () => shRow(g, i, v)));
        dirty('band', `${ss.mode}|${ss.en}|${ss.inv}`, () => band(g, ss));
        dirty('clk', `${sec}|${lamp}|${ss.k}`, () => clock(g, sec, lamp, ss.k));
      });
      if (cr) X.drawImage(board.c, cr[0] / kk, cr[1] / kk, cr[2] / kk, cr[3] / kk);
      else X.drawImage(board.c, 0, 0, g.PW, g.PH);
      live(g, lt, af, tg, st);
      const p = plateAt(lt);
      if (p) plate(g, p, kk);
      X.restore();
    },
  });
});
