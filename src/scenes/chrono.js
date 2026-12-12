import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, n1, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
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
    ),
  fT = (s, maxW, maxS) => FT(fit(s, z => FT(z), maxW, maxS));

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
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
// an offscreen canvas the size of the drawing target, drawn into with X, W and H pointing at it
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
// a point a fraction u of the way along a polyline
function along(P, u) {
  const Ls = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])),
    tot = Ls.reduce((a, b) => a + b, 0);
  let d = clamp(u, 0, 1) * tot,
    i = 0;
  while (i < Ls.length - 1 && d > Ls[i]) d -= Ls[i++];
  const f = Ls[i] ? Math.min(1, d / Ls[i]) : 0;
  return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f];
}

// invented outstations of the base's time network
const STN = [
  ['SUBSTATION 4', '第四変電所'],
  ['PUMP HOUSE B', 'Ｂ揚水所'],
  ['RELAY TOWER 12', '第十二中継塔'],
  ['OBSERVATORY 2', '第二観測所'],
  ['NORTH DEPOT 9', '北第九車庫'],
  ['TRANSIT HUB', '交通中枢'],
  ['WEST GRID', '西送電網'],
  ['CABLE VAULT 3', '第三電纜庫'],
  ['WATER WORKS', '浄水施設'],
  ['SIGNAL HUT 6', '第六信号所'],
  ['LEVEL 5 RELAY', '第五層中継所'],
  ['FREIGHT CONTROL', '貨物管制室'],
  ['RADAR SITE 2', '第二電探所'],
  ['DAM GATE 1', '第一堰堤'],
  ['VENT SHAFT 8', '第八換気塔'],
];
const SW = {
  drift: ['DRIFT', 'a'],
  slew: ['SLEW', 'b'],
  lock: ['LOCK 同期', 'g'],
  white: ['LOCK 同期', 'w'],
  nolock: ['NO LOCK', 'r'],
  iso: ['ISOLATED 切離', 'r'],
};
const SCALE = 50, // ms at the ends of the columns and the plot (square-root scale)
  NB = 10; // bricks in each half of a column
const sq = v => Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / SCALE));

/* Clock synchronization (時刻同期). Not in the reference videos: an original screen in the monitors' vocabulary.
   Layout: a side spine. Down a strip at the left edge: the title (時刻同期 stacked in a solid block, CLOCK
   SYNCHRONIZATION rotated beside it), the master's stats (LOCKED n/N, MAX ERROR, SYNC PULSE) and the status as a
   big block. The rest: the master clock as a giant seven-segment time of day (its milliseconds on twos), the SYNC
   port under it with the bus feeding one tall column per station (8–10 invented outstations; two banks in
   portrait), and the offset-history plot along the foot. A column: the station's number and name, its phase dial,
   bricks above or below the SYNC LINE for its offset (square-root scale, ±50 ms at the ends), the offset in huge
   digits and its state word. The arc: the offsets drift (dials turning), the master ticks once a second; at
   2.3–2.8 s SYNC COMMAND (the status block swapping solid ↔ outline at 2.5 a second) and the port sends a pulse
   down every feed once a second (a ring on the port); each column SLEWs (its bricks ringing either side of the
   line, the last digits settling last) and LOCKs, snapping to the line as one green plate (one white cel first),
   one after another, faster and faster; the plot shows every trace converging on zero. All in: the whole line
   turns into one green band and the status reads ALL CLOCKS SYNCED / 同期完了. In about 40 % of showings
   (?v=isolate|clean pins it) one station hunts and never settles: its bricks flip red and the status turns NO LOCK,
   then ISOLATED: its column hatched red, its feed cut, the status ends on 回線切離.
   Cost: one board layer holds the spine's frames and title, the scale, the bus and the heads (drawn once a size)
   and the readout, stats, status, every column and the plot (drawn on a step at a time), each drawn into it again
   only when what it shows changes; a frame is a copy of the board with the pulses, the port's ring and the plot's
   cursor drawn over it. */
EV('chrono', { tv: 1.1, eoe: 1.1, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    iso = pin === 'isolate' || (pin !== 'clean' && chance(0.4)),
    n = pick([8, 9, 10, 10]),
    net = pick(['A', 'B', 'C', 'E']) + '-' + ri(1, 4),
    clk0 = ri(0, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59), // the master's time of day when the board comes up
    tc = snap(rr(2.3, 2.8)), // the sync command
    T2 = snap(rr(7.9, 8.4)), // the last station locks
    st = shuffle(STN)
      .slice(0, n)
      .map((nm, i) => ({
        no: i + 1,
        en: nm[0],
        jp: nm[1],
        o0: (chance(0.5) ? 1 : -1) * rr(5, 42),
        d: rr(-6, 6), // drift, ms a second
        wa: rr(0.4, 1.8),
        ph: rr(0, 60),
        w: rr(5.5, 9), // the loop's ringing, rad/s
        ts: snap(tc + 0.5 + rr(0, 0.3)), // the first pulse arrives: slewing starts
      }));
  const ord = shuffle(st),
    fs = iso ? ord.pop() : null;
  ord.forEach((s, k) => {
    const u = clamp((k + rr(-0.3, 0.3)) / Math.max(1, ord.length - 1), 0, 1);
    s.tl = snap(Math.max(s.ts + 1, tc + 1.5 + (T2 - tc - 1.5) * Math.sqrt(u)));
  });
  if (fs) {
    fs.fail = true;
    fs.o0 = Math.sign(fs.o0) * rr(26, 40);
    fs.tf = snap(rr(6.4, 6.9)); // NO LOCK declared
    fs.ti = snap(Math.max(T2 + 0.4, fs.tf + 1.5)); // cut off
  }
  const tEnd = (fs ? fs.ti : Math.max(...ord.map(s => s.tl))) + 0.4,
    dur = tEnd + 2.6;

  // ---- a station's offset and state at time t ----
  const raw = (s, t) => s.o0 + s.d * t + s.wa * n1(t * 1.3 + s.ph);
  st.forEach(s => {
    s.oS = raw(s, s.ts);
  });
  function off(s, t) {
    if (t < s.ts) return raw(s, t);
    const u = t - s.ts;
    if (s.fail) return s.oS * (0.3 + 0.7 * Math.exp(-u / 0.6)) * Math.cos(s.w * 0.7 * u) + Math.sign(s.oS) * u * 1.8;
    if (t >= s.tl) return 0;
    // a cubic envelope: the offset rings round zero, wide at first, the last digits settling last
    return s.oS * (1 - u / (s.tl - s.ts)) ** 3 * Math.cos(s.w * u);
  }
  function state(s, t) {
    if (s.fail) return t >= s.ti ? 'iso' : t >= s.tf ? 'nolock' : t >= s.ts ? 'slew' : 'drift';
    if (t >= s.tl) return t < s.tl + AF ? 'white' : 'lock';
    return t >= s.ts ? 'slew' : 'drift';
  }
  const fmt = v => (Math.abs(v) < 0.0005 ? '0.000' : (v < 0 ? '-' : '+') + Math.abs(v).toFixed(3));

  // ---- layout, in design units ----
  function geo(dw, dh, port) {
    const M = port ? 18 : 24,
      spW = port ? 150 : clamp(dw * 0.155, 200, 270),
      spine = [M, M, spW, dh - 2 * M],
      mx = M + spW + (port ? 22 : 34), // the main area
      mw = dw - M - mx,
      rh = port ? Math.min(124, mw / 5.95) : Math.min(dh * 0.19, mw / 5.95),
      rw = rh * 5.83,
      rx = mx + (mw - rw) / 2,
      ry = port ? 56 : 52,
      R = port ? 17 : 21,
      P = [mx + mw / 2, ry + rh + 22 + R],
      busY = P[1] + R + 16,
      ph = port ? clamp(dh * 0.13, 140, 230) : dh * 0.21, // the plot, along the foot
      pt = dh - M - ph,
      plot = [mx + 50, pt + 26, mw - 60, ph - 52],
      banks = port && n > 6 ? 2 : 1,
      per = Math.ceil(n / banks),
      SX = port ? 58 : 100, // the scale at the left of the columns
      cw = (mw - SX) / per,
      top = busY + 24,
      bot = pt - 22,
      bh = (bot - top - (banks - 1) * 34) / banks,
      cols = [],
      bk = [];
    for (let b = 0; b < banks; b++) {
      const y0 = top + b * (bh + 34),
        y1 = y0 + bh,
        head = Math.min(56, bh * 0.13),
        dd = Math.min(cw * 0.26, bh * 0.08, 34), // the phase dial
        foot = Math.min(cw * 0.42 + 30, bh * 0.25),
        z0 = y0 + head + dd + 8,
        z1 = y1 - foot;
      bk.push({ y0, y1, z0, z1, yc: (z0 + z1) / 2, half: (z1 - z0) / 2 - 4 });
      for (let i = 0; i < per && b * per + i < n; i++)
        cols.push({ b, x: mx + SX + cw * (i + 0.5), y0, y1, z0, z1, head, dd, foot });
    }
    // pulse paths: from the port along the bus, down the column's feed (bank 2: by the scale's side)
    const sx = mx + SX * 0.3,
      paths = cols.map(c => {
        const ft = c.y0 + 4;
        if (c.b === 0)
          return [
            [P[0], busY],
            [c.x, busY],
            [c.x, ft],
          ];
        const by2 = c.y0 - 14;
        return [
          [P[0], busY],
          [sx, busY],
          [sx, by2],
          [c.x, by2],
          [c.x, ft],
        ];
      });
    return {
      M,
      spine,
      mx,
      mw,
      rh,
      rw,
      rx,
      ry,
      R,
      P,
      busY,
      pt,
      ph,
      plot,
      SX,
      sx,
      cw,
      bw: cw * 0.58,
      cols,
      bk,
      paths,
      port,
      dw,
      dh,
    };
  }
  // fonts worked out once a layout
  function fonts(g) {
    const fw = g.cw * 0.86,
      c0 = g.cols[0],
      fh = c0.foot,
      no = fB('00', fw * 0.36, c0.head * 0.62, 900, 0.9),
      nw = fw - MW('00', no) * 0.9 - 8; // the name's room beside the number
    return {
      no,
      en: FC(Math.min(c0.head * 0.28, ...st.map(s => fit(s.en, z => FC(z, 700), nw, 999))), 700),
      jp: FM(Math.min(c0.head * 0.26, ...st.map(s => fit(s.jp, z => FM(z), nw, 999)))),
      dg: fB('-00.000', fw, fh * 0.5, 900, 0.82),
      tg: fB('ISOLATED 切離', (g.bw * 0.86) / 0.85, fh * 0.2, 900, 0.85),
      sc: FC(Math.min(15, g.SX * 0.17), 700),
    };
  }

  /* ---------- the spine: title, stats, status ---------- */
  function spineGeo(g) {
    const [x, y, w, h] = g.spine,
      tH = Math.min(h * (g.port ? 0.3 : 0.38), w * 2.6),
      sH = Math.min(h * (g.port ? 0.27 : 0.3), 330),
      ty = y + tH + 14,
      cells = [0, 1, 2].map(i => [x, ty + (sH / 3) * i, w, sH / 3 - 6]);
    return { x, y, w, h, tH, cells, st: [x, ty + sH + 8, w, y + h - ty - sH - 8] };
  }
  function spineStatic(g) {
    const q = g.sq,
      { x, y, w, tH } = q,
      kw = w * 0.5,
      j = '時刻同期',
      kf = FM(Math.min(kw * 0.8, (tH - 24) / 4.15));
    // the title: the kanji stacked in a solid block, the English rotated beside it
    FR(x, y, kw, tH, A('a'));
    for (let i = 0; i < 4; i++)
      TS(j[i], x + kw / 2, y + 12 + ((tH - 24) / 4) * (i + 0.5), kf, '#000', 1.5, 'center', 'middle');
    const e = 'CLOCK SYNCHRONIZATION',
      ew = w - kw - 10,
      ef = fB(e, tH - 8, ew * 0.62, 900, 0.86),
      es = parseFloat(ef.split(' ')[1]),
      sub = `MAGI TIME DIST. // CS-02 // NET ${net}`,
      sf = fC(sub, tH - 8, Math.max(8, ew - es * 0.95 - 6));
    X.save();
    X.translate(x + kw + 8, y + tH);
    X.rotate(-Math.PI / 2);
    T(e, 2, es * 0.82, ef, A('a'), 'left', 'alphabetic', 0.86);
    T(sub, 2, es * 0.82 + parseFloat(sf.split(' ')[1]) + 6, sf, A('a', 0.8), 'left', 'alphabetic');
    X.restore();
    // the stats' frames and labels
    const SL = [
      ['LOCKED', '同期局'],
      ['MAX ERROR', '最大誤差'],
      ['SYNC PULSE', '同期信号'],
    ];
    q.cells.forEach(([cx, cy, cw2, chh], i) => {
      SR(cx + 1, cy + 1, cw2 - 2, chh - 2, A('a', 0.6), 2);
      FR(cx, cy, 6, chh, A('a'));
      const lf = fB(SL[i][0], cw2 * 0.5, Math.min(18, chh * 0.2), 900, 0.9);
      T(SL[i][0], cx + 14, cy + 6 + chh * 0.14, lf, A('a'), 'left', 'middle', 0.9);
      TS(
        SL[i][1],
        cx + cw2 - 8,
        cy + 6 + chh * 0.14,
        fM(SL[i][1], cw2 * 0.4, Math.min(16, chh * 0.18)),
        A('a', 0.75),
        0.3,
        'right',
        'middle'
      );
    });
  }
  function stats(g, locked, err, pulse) {
    g.sq.cells.forEach(([x, y, w, h], i) => {
      const vy = y + h * 0.3,
        vh = h * 0.62;
      FR(x + 8, vy, w - 12, vh, '#000');
      if (i === 0) {
        const s = `${pad(locked)}/${pad(n)}`;
        T(
          s,
          x + w - 10,
          vy + vh / 2,
          fB('00/00', w - 30, vh * 0.92, 900, 0.86),
          A(locked === n ? 'g' : 'w'),
          'right',
          'middle',
          0.86
        );
      } else if (i === 1)
        T(
          `±${err.toFixed(3)}ms`,
          x + w - 10,
          vy + vh / 2,
          fT('±00.000ms', w - 30, vh * 0.7),
          A(err < 0.0005 ? 'g' : 'w'),
          'right',
          'middle'
        );
      else
        T(
          pulse ? '1PPS' : 'HOLD',
          x + w - 10,
          vy + vh / 2,
          fB('HOLD', w - 30, vh * 0.92, 900, 0.86),
          A(pulse ? 'b' : 'a'),
          'right',
          'middle',
          0.86
        );
    });
  }
  // the status: a big block at the foot of the spine
  function statusAt(lt, af) {
    const locked = st.filter(s => !s.fail && lt >= s.tl).length;
    if (lt >= tEnd)
      return fs
        ? {
            m: 'fin',
            l: ['ISOLATED', `STATION ${pad(fs.no)}`, '回線切離'],
            k: 'r',
            inv: lt - tEnd > 1.2 || flip(lt - tEnd, 5),
          }
        : { m: 'fin', l: ['SYNCED', 'ALL CLOCKS', '同期完了'], k: 'g', inv: lt - tEnd > 1.2 || flip(lt - tEnd, 5) };
    if (fs && lt >= fs.tf)
      return { m: 'nl', l: ['NO LOCK', `STATION ${pad(fs.no)}`, '同期不能'], k: 'r', inv: flip(lt - fs.tf, 5) };
    if (lt >= tc && lt < tc + 0.85)
      return { m: 'cmd', l: ['SYNC CMD', 'ISSUED 1PPS', '同期指令'], k: 'b', inv: flip(lt - tc, 5) };
    if (lt >= tc)
      return {
        m: 'sync',
        l: ['SYNC', `${pad(locked)} OF ${pad(n)} LOCKED`, '同期中'],
        k: 'b',
        inv: false,
        ch: Math.floor(af / 2),
      };
    return {
      m: 'drift',
      l: ['DRIFT', 'OFFSETS WANDERING', '時刻誤差検出'],
      k: 'a',
      inv: false,
      ch: Math.floor(af / 2),
    };
  }
  function status(g, b) {
    const [x, y, w, h] = g.sq.st,
      c = b.inv ? '#000' : A(b.k);
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    if (b.inv) FR(x, y, w, h, A(b.k));
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(b.k), 3);
    T('STATUS', x + 12, y + 18, FB(Math.min(16, w * 0.08), 900), c, 'left', 'middle', 0.9);
    TS('同期状況', x + w - 12, y + 18, FM(Math.min(15, w * 0.07)), c, 0.3, 'right', 'middle');
    const iw = w - 24,
      ch = b.ch !== undefined ? Math.min(20, h * 0.1) : 0,
      ah = h - 40 - ch - 16,
      f1 = fB(b.l[0], iw, ah * 0.42, 900, 0.86),
      s1 = parseFloat(f1.split(' ')[1]),
      f2 = fB(b.l[1], iw, ah * 0.16, 900, 0.86),
      s2 = parseFloat(f2.split(' ')[1]),
      f3 = fM(b.l[2], iw, ah * 0.3),
      s3 = parseFloat(f3.split(' ')[1]),
      gap = (ah - s1 - s2 - s3) / 4,
      y1 = y + 36 + gap + s1 * 0.5;
    T(b.l[0], x + w / 2, y1, f1, c, 'center', 'middle', 0.86);
    T(b.l[1], x + w / 2, y1 + s1 * 0.5 + gap + s2 * 0.5, f2, c, 'center', 'middle', 0.86);
    TS(b.l[2], x + w / 2, y1 + s1 * 0.5 + s2 + gap * 2 + s3 * 0.5, f3, c, 1, 'center', 'middle');
  }
  function statusCh(g, b) {
    const [x, y, w, h] = g.sq.st,
      chh = Math.min(20, h * 0.1),
      cy = y + h - chh - 12;
    FR(x + 10, cy - 1, w - 20, chh + 2, '#000');
    chevrons(x + 12, cy, w - 24, chh, A(b.k, 0.85), b.ch * 6, 1);
  }

  /* ---------- the main area ---------- */
  function mainStatic(g) {
    const f = g.f;
    // the readout's labels
    const lf = fB('MASTER CLOCK', g.rw * 0.3, Math.max(10, g.rh * 0.13), 900, 0.9);
    T('MASTER CLOCK', g.rx, g.ry - 12, lf, A('a'), 'left', 'alphabetic', 0.9);
    TS(
      '主時計',
      g.rx + MW('MASTER CLOCK', lf) * 0.9 + 14,
      g.ry - 12,
      FM(Math.max(10, g.rh * 0.13)),
      A('a'),
      0.5,
      'left',
      'alphabetic'
    );
    const sub = 'CAESIUM STD CS-02 // JST UTC+09:00';
    T(sub, g.rx + g.rw, g.ry - 12, fC(sub, g.rw * 0.42, Math.max(9, g.rh * 0.1)), A('a', 0.8), 'right', 'alphabetic');
    // the bus
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 2;
    X.beginPath();
    const xs = g.cols.filter(c => c.b === 0).map(c => c.x);
    X.moveTo(Math.min(g.P[0], ...xs), g.busY);
    X.lineTo(Math.max(g.P[0], ...xs), g.busY);
    X.moveTo(g.P[0], g.P[1]);
    X.lineTo(g.P[0], g.busY);
    if (g.bk.length > 1) {
      X.moveTo(Math.min(g.P[0], ...xs), g.busY);
      X.lineTo(g.sx, g.busY);
      X.lineTo(g.sx, g.bk[1].y0 - 14);
      X.lineTo(Math.max(...g.cols.filter(c => c.b === 1).map(c => c.x)), g.bk[1].y0 - 14);
    }
    X.stroke();
    // the port
    const [px, py] = g.P,
      r = g.R;
    X.beginPath();
    X.arc(px, py, r, 0, TAU);
    X.fillStyle = '#000';
    X.fill();
    X.strokeStyle = A('a');
    X.lineWidth = 3;
    X.stroke();
    X.beginPath();
    X.arc(px, py, r * 0.55, 0, TAU);
    X.fillStyle = A('a');
    X.fill();
    const pf = FB(Math.max(9, r * 0.6), 900);
    T('SYNC PORT 同期端子', px + r + 10, py, pf, A('b'), 'left', 'middle');
    // the scale at the left of each bank, with the SYNC LINE tag
    for (const b of g.bk) {
      const x = g.mx + g.SX - 14;
      FR(x - 1, b.z0, 2, b.z1 - b.z0, A('a', 0.8));
      for (const v of [-50, -25, -10, -5, -1, 1, 5, 10, 25, 50]) {
        const y = b.yc - sq(v) * b.half,
          maj = Math.abs(v) === 50 || Math.abs(v) === 10 || Math.abs(v) === 1;
        FR(x - (maj ? 12 : 7), y - 1, maj ? 12 : 7, 2, A('a', 0.8));
        if (maj) T((v > 0 ? '+' : '') + v, x - 16, y, f.sc, A('a'), 'right', 'middle');
      }
      T('ms', x - 16, b.z0 - 8, f.sc, A('a', 0.7), 'right', 'alphabetic');
      const tf = fB('SYNC LINE', g.SX - 26, 14, 900, 0.9),
        tw = MW('SYNC LINE', tf) * 0.9 + 10;
      FR(x - 18 - tw, b.yc - 10, tw, 20, '#000');
      SR(x - 18 - tw + 1, b.yc - 9, tw - 2, 18, A('a'), 1.5);
      T('SYNC LINE', x - 18 - tw / 2, b.yc + 1, tf, A('a'), 'center', 'middle', 0.9);
    }
    // the plot's frame, scale and label
    const [px0, py0, pw, ph] = g.plot,
      pf2 = FC(Math.min(13, ph * 0.12), 700);
    TS('誤差推移', g.mx, g.pt + 10, FM(15), A('a'), 0.4, 'left', 'middle');
    T('OFFSET HISTORY // ALL STATIONS', g.mx + 76, g.pt + 10, FB(14, 900), A('a'), 'left', 'middle', 0.9);
    SR(px0, py0, pw, ph, A('a', 0.45), 1);
    for (const v of [-50, -10, 10, 50]) {
      const y = py0 + ph / 2 - (sq(v) * ph) / 2;
      FR(px0, y - 0.5, pw, 1, A('a', 0.18));
      T((v > 0 ? '+' : '') + v, px0 - 6, y, pf2, A('a', 0.75), 'right', 'middle');
    }
    FR(px0, py0 + ph / 2 - 1, pw, 2, A('w', 0.55));
    T('0', px0 - 6, py0 + ph / 2, pf2, A('w', 0.8), 'right', 'middle');
    for (let s = 0; s <= Math.ceil(dur); s++) {
      const x = px0 + (s / dur) * pw;
      if (x > px0 + pw + 0.5) break;
      FR(x - 0.5, py0 + ph, 1, s % 2 ? 4 : 7, A('a', 0.6));
      if (s % 2 === 0) T(`T+${pad(s)}`, x, py0 + ph + 15, pf2, A('a', 0.7), 'center', 'middle');
    }
    g.cols.forEach((c, i) => head(g, i, 'a'));
  }
  // a column's head: its feed from the bus, its number and name (redrawn in green when locked, red when cut off)
  function head(g, i, k) {
    const c = g.cols[i],
      s = st[i],
      f = g.f,
      fy = c.b ? c.y0 - 14 : g.busY;
    FR(c.x - g.cw / 2 + 2, fy + 3, g.cw - 4, c.y0 + c.head - fy - 4, '#000');
    X.strokeStyle = k === 'g' ? A('g') : k === 'r' ? A('r') : A('a', 0.6);
    X.lineWidth = 2;
    X.beginPath();
    X.moveTo(c.x, fy);
    X.lineTo(c.x, c.y0 + 4);
    X.stroke();
    if (k === 'r') {
      const e = 6,
        y = (fy + c.y0) / 2;
      FR(c.x - e - 3, y - e - 3, e * 2 + 6, e * 2 + 6, '#000');
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(c.x - e, y - e);
      X.lineTo(c.x + e, y + e);
      X.moveTo(c.x + e, y - e);
      X.lineTo(c.x - e, y + e);
      X.stroke();
    }
    const hx = c.x - g.cw * 0.43,
      col = k === 'r' ? A('r') : k === 'g' ? A('g') : A('a');
    T(pad(s.no), hx, c.y0 + c.head * 0.55, f.no, col, 'left', 'middle', 0.9);
    T(s.en, c.x + g.cw * 0.43, c.y0 + c.head * 0.34, f.en, k === 'r' ? A('r') : A('w', 0.9), 'right', 'middle');
    TS(s.jp, c.x + g.cw * 0.43, c.y0 + c.head * 0.76, f.jp, col, 0.3, 'right', 'middle');
  }
  // a column's phase dial, bricks and foot
  function column(g, i, v, sk, ph) {
    const c = g.cols[i],
      bk = g.bk[c.b],
      f = g.f,
      [word, k] = SW[sk],
      col = A(k),
      x0 = c.x - g.cw / 2 + 2,
      bw = g.bw,
      bx = c.x - bw / 2;
    FR(x0, c.y0 + c.head, g.cw - 4, c.y1 - c.y0 - c.head + 2, '#000');
    if (sk === 'white') {
      FR(bx - 4, c.z0, bw + 8, c.y1 - c.z0, A('w'));
      return;
    }
    const out = sk === 'iso',
      lock = sk === 'lock';
    // the phase dial: the hand turns with the offset; locked, a solid disc with the hand at the top
    const r = Math.max(3, c.dd / 2),
      dx = c.x,
      dy = c.y0 + c.head + r + 2;
    X.beginPath();
    X.arc(dx, dy, r, 0, TAU);
    if (lock) {
      X.fillStyle = col;
      X.fill();
    } else {
      X.strokeStyle = out ? A('r') : A('a', 0.85);
      X.lineWidth = 1.5;
      X.stroke();
    }
    X.strokeStyle = lock ? '#000' : out ? A('r') : A('w');
    X.lineWidth = Math.max(1.5, r * 0.16);
    X.beginPath();
    if (out) {
      const e = r * 0.6;
      X.moveTo(dx - e, dy - e);
      X.lineTo(dx + e, dy + e);
      X.moveTo(dx + e, dy - e);
      X.lineTo(dx - e, dy + e);
    } else {
      const a = -Math.PI / 2 + v * 0.22;
      X.moveTo(dx, dy);
      X.lineTo(dx + Math.cos(a) * r * 0.85, dy + Math.sin(a) * r * 0.85);
    }
    X.stroke();
    // the bricks
    const bh = bk.half / NB,
      lit = Math.abs(v) < 0.0005 ? 0 : Math.max(1, Math.ceil(Math.abs(sq(v)) * NB - 1e-9)),
      side = v < 0 ? 1 : -1, // screen direction: a positive offset stands above the line
      on = sk === 'nolock' ? (ph ? A('r') : null) : sk === 'drift' ? A('a') : col;
    if (out) {
      stripes(bx, c.z0 + 2, bw, c.z1 - c.z0 - 4, A('r', 0.45), 7, 0);
      SR(bx + 1, c.z0 + 3, bw - 2, c.z1 - c.z0 - 6, A('r'), 2);
    } else
      for (const sd of [-1, 1])
        for (let j = 0; j < NB; j++) {
          const y = sd < 0 ? bk.yc - 6 - (j + 1) * bh : bk.yc + 6 + j * bh,
            l = sd === side && j < lit;
          if (l && on) FR(bx, y + bh * 0.14, bw, bh * 0.72, on);
          else if (l) SR(bx + 1, y + bh * 0.14 + 1, bw - 2, bh * 0.72 - 2, A('r'), 2);
          else FR(bx, y + bh * 0.14, bw, bh * 0.72, A('a', 0.09));
        }
    if (lock) FR(x0, bk.yc - 9, g.cw - 4, 18, col);
    else FR(x0, bk.yc - 1, g.cw - 4, 2, A('a', 0.9));
    // the foot: the offset in huge digits, the state under it
    const fy = c.z1 + 6,
      dh = c.foot * 0.5;
    T(out ? '---.---' : fmt(v), c.x, fy + dh * 0.55, f.dg, sk === 'drift' ? A('w') : col, 'center', 'middle', 0.82);
    const ty = fy + dh + 6,
      th = Math.min(c.foot * 0.3, c.y1 - ty - 2),
      solid = lock || out || ((sk === 'slew' || sk === 'nolock') && ph);
    if (th < 6) return;
    if (solid) FR(bx, ty, bw, th, col);
    else SR(bx + 1, ty + 1, bw - 2, th - 2, col, 2);
    T(word, c.x, ty + th * 0.54, f.tg, solid ? '#000' : col, 'center', 'middle', 0.85);
  }
  // the master's time of day and milliseconds
  function readout(g, sec, ms) {
    const th = g.rh,
      hms = `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
    FR(g.rx - 4, g.ry - 4, g.rw + 8, th + 8, '#000');
    const tw = seven(hms, g.rx, g.ry, th, A('w'), A('w', 0.06)),
      d = th * 0.08;
    FR(g.rx + tw + th * 0.1, g.ry + th - d, d, d, A('a'));
    seven(pad(ms, 3), g.rx + tw + th * 0.3, g.ry + th * 0.55, th * 0.45, A('a'), A('a', 0.07));
  }
  // the whole line, snapped green once every station is in
  function snapLine(g) {
    for (const b of g.bk) FR(g.mx + g.SX - 14, b.yc - 9, g.dw - g.M - (g.mx + g.SX - 14), 18, A('g'));
  }
  // the history plot: drawn on a step (1/12 s) at a time
  const pY = (g, v) => g.plot[1] + g.plot[3] / 2 - ((sq(v) * g.plot[3]) / 2) * 0.96,
    pX = (g, t) => g.plot[0] + (t / dur) * g.plot[2];
  function plotSteps(g, k0, k1) {
    const [x0, y0, pw, ph] = g.plot;
    X.save();
    X.beginPath();
    X.rect(x0, y0, pw, ph);
    X.clip();
    X.lineWidth = 1.5;
    for (let k = k0 + 1; k <= k1; k++) {
      const t0 = (k - 1) / 12,
        t1 = k / 12;
      if (t0 < tc && t1 >= tc) {
        const x = pX(g, tc);
        X.strokeStyle = A('b');
        X.setLineDash([4, 3]);
        X.beginPath();
        X.moveTo(x, y0);
        X.lineTo(x, y0 + ph);
        X.stroke();
        X.setLineDash([]);
        T('SYNC', x + 4, y0 + 10, FB(Math.min(12, ph * 0.12), 900), A('b'), 'left', 'middle');
      }
      for (const s of st) {
        if (s.fail && t0 >= s.ti) continue;
        const sk = state(s, t1);
        X.strokeStyle =
          sk === 'drift' ? A('a', 0.75) : sk === 'slew' ? A('b') : sk === 'lock' || sk === 'white' ? A('g') : A('r');
        X.beginPath();
        X.moveTo(pX(g, t0), pY(g, off(s, t0)));
        X.lineTo(pX(g, t1), pY(g, off(s, t1)));
        X.stroke();
      }
    }
    X.restore();
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null, ps: 0 };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      // the master's second ticks until the command, then a tick with every pulse
      const sec = Math.floor(lt);
      once('t' + sec, lt >= 0.2, () => chatS('tick', lt >= tc));
      once('cmd', lt >= tc, () => sfx('relay'));
      once('slew', lt >= tc + 0.5, () => sfx('stepper'));
      for (const s of st) if (!s.fail) once('l' + s.no, lt >= s.tl, () => chatS('lock'));
      if (fs) {
        once('nl', lt >= fs.tf, () => sfx('ng'));
        once('iso', lt >= fs.ti, () => sfx('stamp'));
      } else once('ok', lt >= tEnd, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        tq = quant(lt, 12),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port));
            g.f = fonts(g);
            g.sq = spineGeo(g);
            FR(-dw, -dh, dw * 3, dh * 3, '#000');
            spineStatic(g);
            mainStatic(g);
            board.k = size;
            board.ck = {};
            board.ps = 0;
          }
          const g = board.g,
            all = !fs && lt >= tEnd;
          st.forEach((s, i) => {
            const sk = state(s, lt),
              k = sk === 'iso' ? 'r' : sk === 'lock' ? 'g' : 'a';
            dirty('h' + i, k, () => head(g, i, k));
            const v = sk === 'lock' || sk === 'white' ? 0 : off(s, tq),
              ph = sk === 'slew' ? flip(lt, 6) : sk === 'nolock' ? flip(lt, 5) : false;
            dirty('c' + i, `${fmt(v)}|${sk}|${ph}|${all}`, () => {
              column(g, i, v, sk, ph);
              if (all) snapLine(g);
            });
          });
          dirty('snap', all, () => all && snapLine(g));
          const ms = Math.floor(tq * 1000) % 1000;
          dirty('clk', `${sec}|${ms}`, () => readout(g, clk0 + sec, ms));
          const live = st.filter(s => !(s.fail && lt >= s.ti)),
            locked = st.filter(s => !s.fail && lt >= s.tl).length,
            mx = Math.max(...live.map(s => Math.abs(state(s, lt) === 'lock' ? 0 : off(s, tq))));
          dirty('st', `${locked}|${mx.toFixed(3)}|${lt >= tc}`, () => stats(g, locked, mx, lt >= tc));
          const b = statusAt(lt, af);
          dirty('stat', `${b.m}|${b.inv}|${b.l[1]}`, () => {
            status(g, b);
            delete board.ck.sch;
          });
          if (b.ch !== undefined) dirty('sch', b.ch, () => statusCh(g, b));
          // the plot, on from the last step drawn
          const k = Math.floor(lt * 12);
          if (k < board.ps) {
            FR(g.plot[0] + 1, g.plot[1] + 1, g.plot[2] - 2, g.plot[3] - 2, '#000');
            FR(g.plot[0], g.plot[1] + g.plot[3] / 2 - 1, g.plot[2], 2, A('w', 0.55));
            board.ps = 0;
          }
          if (k > board.ps) {
            plotSteps(g, board.ps, k);
            board.ps = k;
          }
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      // over the board: the pulses on their way down the feeds, the port's ring, the plot's cursor
      const g = board.g;
      space();
      if (lt >= tc) {
        const tp = tc + Math.floor(lt - tc),
          u = (tq - tp) / 0.5;
        if (u <= 1)
          g.paths.forEach((P, i) => {
            const s = st[i];
            if (s.fail && tp >= s.ti) return;
            const [x, y] = along(P, u);
            FR(x - 5, y - 5, 10, 10, state(s, lt) === 'lock' ? A('g') : A('w'));
          });
        const rs = Math.floor((lt - tp) * 12);
        if (rs < 4) {
          X.strokeStyle = A('b');
          X.lineWidth = 2;
          X.beginPath();
          X.arc(g.P[0], g.P[1], g.R * (1.3 + rs * 0.4), 0, TAU);
          X.stroke();
        }
      }
      FR(pX(g, Math.min(tq, dur)) - 0.75, g.plot[1], 1.5, g.plot[3], A('w', 0.6));
      X.restore();
    },
  });
});
