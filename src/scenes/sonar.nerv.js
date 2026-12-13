import { X } from '../core/canvas.js';
import { TAU, clamp, flip, hash, mkOnce, n1, pad, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, MW, T } from '../core/type.js';
import { FR, L, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Lake sonar, NERV version: the noise field (7983 / 11470: a whole screen of yellow speckle). The passive waterfall
   is a speckle field in one colour, frequency across and time down, a new line on top on twos; the contact's tonal
   comes up out of the speckle as one bright white track, drifting as it closes, and a red gate brackets it once it
   is detected. The active pings are thin: each transmission a white tick at the field's left edge and a hairline
   across it, its echo a tick at the right edge, both scrolling down with the lines; and in the small half-ring plot
   beside the field a thin ring steps out on twos, the echoes make a track closing on the array.
   - bearing and range in big figures; the stage in a box: LISTENING, TONAL DETECTED, BEARING ONLY, ACTIVE PING n,
     TRACKING, CONTACT LOCKED;
   - a boxed CLASSIFYING 0n/04 swaps solid and outlined while the echoes come in, and ends on a red CLASS UNKNOWN /
     分類不能; CONTACT LOCKED / 目標捕捉 cuts in under the field, flashing, then held.
   Same contact, pings, echoes, timing and sounds as the original (sonar.js). */
const DUR = 12.5,
  RHZ = 12, // waterfall lines a second (on twos)
  NB = 128, // frequency bins, 0–500 Hz
  FMAX = 500,
  BHZ = FMAX / NB,
  RMAX = 2000, // m, the plot's range
  RING = 0.9, // s for a ping to reach the rim
  CATS = [
    ['BIOLOGIC', '生物'],
    ['SURFACE', '水上'],
    ['SUBMERSIBLE', '潜航体'],
    ['GEOLOGIC', '地質'],
    ['MECHANICAL', '機械'],
    ['UNKNOWN', '不明'],
  ],
  COLS = 64, // the field's cells across (two bins each) and down (lines)
  ROWS = 60;

// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

EVN('sonar', { tv: 1.2, eoe: 1.1, rb: 1.2 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    sd = rr(0, 99),
    hdg = ri(0, 359),
    arr = pad(ri(1, 9)),
    nOn = Math.round(rr(0.25, 0.6) * RHZ),
    nRamp = Math.round(rr(3.4, 4.2) * RHZ),
    f0 = rr(118, 172),
    drift = rr(2.5, 5),
    own = [Math.round(rr(48, 52) / BHZ), Math.round(rr(98, 102) / BHZ), Math.round(rr(330, 420) / BHZ)],
    tDet = (nOn + nRamp * 0.32) / RHZ,
    tBrg = tDet + 0.6,
    nPing = 4,
    pi = rr(1.35, 1.6),
    tP0 = tBrg + rr(1.1, 1.5),
    pings = Array.from({ length: nPing }, (_, k) => tP0 + k * pi),
    th0 = rr(-62, 62),
    th1 = th0 + rr(-16, 16),
    r0 = rr(1550, 1800),
    r1 = rr(480, 700),
    P0 = [Math.sin((th0 * Math.PI) / 180) * r0, Math.cos((th0 * Math.PI) / 180) * r0],
    P1 = [Math.sin((th1 * Math.PI) / 180) * r1, Math.cos((th1 * Math.PI) / 180) * r1],
    tEnd = pings[nPing - 1] + 4,
    z0 = rr(32, 52),
    z1 = rr(14, 30),
    floor = ri(62, 88),
    hyd = rr(8, 14),
    pos = t => {
      const f = clamp(t / tEnd, 0, 1),
        e = f * f * (3 - 2 * f) * 0.6 + f * 0.4;
      return [P0[0] + (P1[0] - P0[0]) * e, P0[1] + (P1[1] - P0[1]) * e];
    },
    depth = t => z0 + (z1 - z0) * clamp(t / tEnd, 0, 1),
    fixes = pings.map(tp => {
      let t = tp + (RING * Math.hypot(...pos(tp))) / RMAX;
      t = tp + (RING * Math.hypot(...pos(t))) / RMAX;
      const [x, y] = pos(t);
      return { t, x, y, r: Math.hypot(x, y), z: depth(t) + rr(-1.2, 1.2) };
    }),
    tLock = fixes[nPing - 1].t + 0.35,
    decoy = ri(0, 4),
    cls = Array.from({ length: nPing + 1 }, (_, k) => {
      const f = k / nPing;
      return CATS.map((_, i) =>
        i === 5
          ? clamp(0.25 + 0.75 * f + rr(-0.05, 0.05), 0, 1)
          : i === decoy
            ? clamp((k === 1 || k === 2 ? 0.75 : 0.45) * (1 - f * 0.8) + rr(-0.05, 0.1), 0, 1)
            : clamp(rr(0.2, 0.6) * (1 - f) + rr(0, 0.12), 0, 1)
      );
    }),
    shP = [rr(0, TAU), rr(0, TAU)],
    shore = a =>
      1450 +
      260 * Math.sin(a * 0.045 + shP[0]) +
      130 * Math.sin(a * 0.17 + shP[1]) +
      1100 * Math.exp(-(((a - th0) / 24) ** 2)),
    rocks = Array.from({ length: 7 }, () => {
      let a = rr(-85, 85);
      if (Math.abs(a - th0) < 22) a += a > th0 ? 26 : -26;
      return [a, rr(250, shore(a) - 120), rr(0.6, 1.4)];
    });

  /* ---------- the waterfall's levels (as the original) ---------- */
  const fT = n => f0 + (drift * n) / (DUR * RHZ);
  const str = n => (n < nOn ? 0 : 0.28 + 0.72 * clamp((n - nOn) / nRamp, 0, 1) ** 1.3);
  const lvl = (n, b) => {
    let v =
      hash(n * 0.917 + b * 1.731 + sd) ** 3 * 0.62 +
      0.22 * (1 - b / NB) ** 4 +
      0.04 * (n1(n * 0.07 + b * 0.09 + sd) + 1);
    if (b === own[0] || b === own[1]) v += 0.3;
    else if (b === own[2]) v += 0.2 * (hash(Math.floor(n / 6) + sd) > 0.3);
    const S = str(n);
    if (S > 0)
      for (let h = 1; h <= 3; h++) {
        const fb = Math.floor((fT(n) * h) / BHZ);
        if (fb >= NB) break;
        const a = S * [1, 0.62, 0.38][h - 1] * (h > 1 && S < 0.55 ? 0 : 1),
          d = Math.abs(b - fb);
        if (d === 0) v += a * (0.75 + 0.5 * hash(n * 3.3 + h * 1.7 + sd));
        else if (d === 1) v += a * 0.3 * hash(n * 5.1 + b);
      }
    return v < 0.3 ? 0 : v < 0.5 ? 1 : v < 0.7 ? 2 : v < 0.92 ? 3 : 4;
  };
  // the field's cells per level, for one step (a line a step): kept until the step changes
  let fk = -1;
  const fc = [[], [], [], [], []];
  function cells(step) {
    if (fk === step) return fc;
    fk = step;
    for (const a of fc) a.length = 0;
    for (let y = 0; y < ROWS; y++) {
      const n = step - y;
      if (n < -40) continue;
      for (let i = 0; i < COLS; i++) {
        let v = Math.max(lvl(n, i * 2), lvl(n, i * 2 + 1));
        // white only on the contact's tonal: one bright track
        if (v === 4 && (str(n) <= 0 || Math.abs(i - Math.floor(fT(n) / BHZ) / 2) > 1)) v = 3;
        if (v) fc[v].push(i, y, hash(n * 0.37 + i * 1.91 + sd));
      }
    }
    return fc;
  }

  const fixed = qt => fixes.filter(f => qt >= f.t);
  const stage_ = qt => (qt < tDet ? -1 : fixed(qt).length);
  const brgOf = (x, y) => (((hdg + (Math.atan2(x, y) * 180) / Math.PI) % 360) + 360) % 360;
  function status(qt) {
    if (qt >= tLock) return ['CONTACT LOCKED', '目標捕捉', 'r', tLock, 2];
    const i = pings.findIndex(tp => qt >= tp && qt < tp + 0.4);
    if (i >= 0) return [`ACTIVE PING ${pad(i + 1)}`, '探信', 'w', pings[i], 1];
    if (fixed(qt).length) return ['TRACKING', '追尾中', 'a', 0, 0];
    if (qt >= tBrg) return ['BEARING ONLY', '方位のみ', 'a', 0, 0];
    if (qt >= tDet) return ['TONAL DETECTED', '周波数検出', 'b', tDet, 1];
    return ['LISTENING', '聴音中', 'a', 0, 0];
  }

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) {
      const fx = 110,
        fy = 150,
        fw = Math.min(w * 0.56, 980),
        fh = 640,
        cx = fx + fw + 90,
        cw = w - cx - 64;
      return { fx, fy, fw, fh, cx, cw, R: Math.min(cw / 2 - 20, 200), py: 170, ry: 470, ky: 720, fs: 22 };
    }
    const fx = 90,
      fy = 250,
      fw = w - 150,
      fh = clamp(h - 840, 400, 900),
      by = fy + fh + 80,
      ky = h - 190;
    return { fx, fy, fw, fh, cx: 44, cw: w - 88, R: clamp(ky - 70 - by, 90, 260), py: by, ry: 0, ky, fs: 22 };
  }

  // the speckle field, its rulers, the gate on the tonal and the pings' ticks
  function field(g, lt, step, qt) {
    const { fx, fy, fw, fh, fs } = g,
      cw = fw / COLS,
      rh = fh / ROWS,
      fc = cells(step),
      kk = 'b';
    for (let v = 1; v <= 4; v++) {
      const a = fc[v],
        s = v === 1 ? 0.55 : 1.04;
      X.fillStyle = v === 4 ? A('w') : A(kk, v === 1 ? 0.3 : v === 2 ? 0.55 : 1);
      X.beginPath();
      for (let k = 0; k < a.length; k += 3) {
        const j = a[k + 2],
          ox = v === 4 ? 0 : (j - 0.5) * cw * 0.45,
          sw = cw * s * (v > 1 && v < 4 ? 0.8 + j * 0.5 : 1);
        X.rect(fx + a[k] * cw + ox + (cw - sw) / 2, fy + a[k + 1] * rh + (rh * (1 - s)) / 2, sw, rh * s);
      }
      X.fill();
    }
    // rulers: frequency under the field, time at its left
    pen(A('a'), 2);
    X.beginPath();
    X.moveTo(fx, fy + fh + 10);
    X.lineTo(fx + fw, fy + fh + 10);
    for (let f = 0; f <= FMAX; f += 25) {
      const x = fx + (f / FMAX) * fw;
      X.moveTo(x, fy + fh + 10);
      X.lineTo(x, fy + fh + (f % 100 ? 18 : 26));
    }
    X.moveTo(fx - 40, fy);
    X.lineTo(fx - 40, fy + fh);
    for (let s = 0; s <= ROWS / RHZ; s += 0.5) {
      const y = fy + s * RHZ * rh;
      X.moveTo(fx - 40, y);
      X.lineTo(fx - (s % 1 ? 50 : 58), y);
    }
    X.stroke();
    for (let f = 0; f <= FMAX; f += 100)
      T(String(f), fx + (f / FMAX) * fw, fy + fh + 46, FB(fs, 900), A('a'), 'center', 'middle', 0.86);
    T('Hz', fx + fw, fy + fh + 78, FC(fs * 0.8, 700), A('a'), 'right', 'middle');
    for (let s = 1; s <= ROWS / RHZ; s++)
      T('−' + s, fx - 64, fy + s * RHZ * rh, FB(fs * 0.9, 900), A('a'), 'right', 'middle', 0.86);
    T('s', fx - 64, fy - 18, FC(fs * 0.8, 700), A('a'), 'right', 'middle');
    // the pings: a tick at the left edge and a hairline across for the transmission, a tick at the right for its
    // echo, moving down with the lines
    pings.forEach((tp, i) => {
      if (qt < tp) return;
      const y = fy + (step - Math.floor(tp * RHZ) + 0.5) * rh;
      if (y < fy + fh) {
        pen(A('w', 0.55), 1);
        L(fx, y, fx + fw, y);
        pen(A('w'), 3);
        L(fx - 36, y, fx - 4, y);
        T('P' + (i + 1), fx - 36, y - 12, FB(fs * 0.75, 900), A('w'), 'left', 'middle');
      }
      const f = fixes[i];
      if (qt < f.t) return;
      const ye = fy + (step - Math.floor(f.t * RHZ) + 0.5) * rh;
      if (ye >= fy + fh) return;
      pen(A('b'), 3);
      L(fx + fw + 4, ye, fx + fw + 36, ye);
      T('E' + (i + 1), fx + fw + 36, ye - 12, FB(fs * 0.75, 900), A('b'), 'right', 'middle');
    });
    if (qt < tDet) return;
    // the gate on the tonal: red brackets over its top lines, the frequency in a tag over the field
    const b = Math.floor(fT(step) / BHZ) / 2,
      xl = fx + (b - 1.5) * cw,
      xr = fx + (b + 2.5) * cw,
      gh = Math.min(fh * 0.3, 150),
      col = qt - tDet < 8 / 24 && !flip(lt, 24) ? A('w') : A('r');
    pen(col, 3);
    X.beginPath();
    X.moveTo(xl + 10, fy + 2);
    X.lineTo(xl, fy + 2);
    X.lineTo(xl, fy + gh);
    X.lineTo(xl + 10, fy + gh);
    X.moveTo(xr - 10, fy + 2);
    X.lineTo(xr, fy + 2);
    X.lineTo(xr, fy + gh);
    X.lineTo(xr - 10, fy + gh);
    X.stroke();
    lbox(`${fT(step).toFixed(1)} Hz`, xr + 4, fy + gh - fs * 1.45, fs, 'r', true, 'left');
  }

  // the half-ring plot: range rings, the array at the foot, the bearing strobe, ping rings, the echoes' track
  function plot(ox, oy, R, lt, qt, fs) {
    const locked = qt >= tLock,
      fx = fixed(qt),
      PP = (x, y) => [ox + (x / RMAX) * R, oy - (y / RMAX) * R];
    pen(A('a', 0.55), 1.5);
    X.beginPath();
    for (let k = 1; k <= 4; k++) {
      X.moveTo(ox + (R * k) / 4, oy);
      X.arc(ox, oy, (R * k) / 4, 0, Math.PI, true);
    }
    X.moveTo(ox - R - 10, oy);
    X.lineTo(ox + R + 10, oy);
    for (let a = -90; a <= 90; a += 30) {
      const r = (a * Math.PI) / 180;
      X.moveTo(ox, oy);
      X.lineTo(ox + Math.sin(r) * R, oy - Math.cos(r) * R);
    }
    X.stroke();
    for (let k = 2; k <= 4; k += 2)
      T(String((RMAX * k) / 4), ox + (R * k) / 4, oy + fs * 0.9, FB(fs * 0.8, 900), A('a'), 'center', 'middle', 0.86);
    FR(ox - 6, oy - 6, 12, 12, A('a'));
    // the bearing strobe
    if (qt >= tBrg) {
      const [x, y] = pos(qt),
        th = Math.atan2(x, y);
      pen(A('b', fx.length ? 0.5 : 1), 2, [8, 6]);
      L(ox, oy, ox + Math.sin(th) * R, oy - Math.cos(th) * R);
      X.setLineDash([]);
    }
    // the ping's ring, stepping out on twos
    for (const tp of pings) {
      const d = Math.floor((qt - tp) * 12) / 12;
      if (d < 0 || d > RING) continue;
      pen(A('w'), 2);
      X.beginPath();
      X.arc(ox, oy, (R * d) / RING, Math.PI, TAU);
      X.stroke();
    }
    if (!fx.length) return;
    const pts = fx.map(f => PP(f.x, f.y));
    pen(A('a'), 1.5, [5, 5]);
    X.beginPath();
    pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
    if (locked) X.lineTo(...PP(...pos(qt)));
    X.stroke();
    X.setLineDash([]);
    pts.forEach(([x, y]) => FR(x - 4, y - 4, 8, 8, A('a')));
    const [cx, cy] = locked ? PP(...pos(qt)) : pts[pts.length - 1],
      fresh = qt - fx[fx.length - 1].t < 6 / 24,
      col = locked ? A('r') : fresh && flip(lt, 24) ? A('w') : A('b'),
      bs = locked ? 20 : 14;
    pen(col, 2.5);
    X.strokeRect(cx - bs, cy - bs, bs * 2, bs * 2);
    FR(cx - 4, cy - 4, 8, 8, col);
    T('S-01', cx + bs + 6, cy - bs, FB(fs * 0.85, 900), col, 'left', 'middle');
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const step = Math.floor(lt * RHZ),
        qt = step / RHZ;
      once('in', true, () => sfx('stat'));
      once('ch' + Math.floor(lt / 1.8), lt > 0.5, () => chatS('chatter'));
      once('det', qt >= tDet, () => sfx('blip', 2600));
      once('brg', qt >= tBrg, () => sfx('relay'));
      pings.forEach((tp, i) => once('p' + i, qt >= tp, () => sfx('relay')));
      fixes.forEach((f, i) => once('f' + i, qt >= f.t, () => sfx('blip', 2000 + i * 200)));
      once('lock', qt >= tLock, () => sfx('lock'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        fs = g.fs,
        locked = qt >= tLock,
        fx = fixed(qt),
        last = fx[fx.length - 1],
        [x, y] = pos(qt);
      field(g, lt, step, qt);
      // the title over the field, the array's particulars at the right
      cap(
        'LAKE SONAR',
        `水中探知   PASSIVE ARRAY ${arr}   DEPTH ${hyd.toFixed(1)} m`,
        g.fx - 40,
        port ? 60 : 36,
        port ? 34 : 30
      );
      T(
        `HDG ${pad(hdg, 3)}°   FLOOR ${floor} m   ${BHZ.toFixed(2)} Hz/BIN`,
        port ? g.fx - 40 : w - 64,
        port ? 175 : 52,
        FC(fs, 700),
        A('a'),
        port ? 'left' : 'right',
        'middle'
      );
      // the stage: a box at the field's top left corner, lit by events, red at the lock
      {
        const [e, j, k, t0, ev] = status(qt),
          d = qt - t0,
          solid = ev === 2 ? d > 1.2 || flip(d, 5) : ev === 1 ? flip(d, 5) : false,
          fe = FB(fs * 1.1, 900),
          bw = MW(e, fe) * 0.86 + MW(j, FM(fs, 900)) + fs * 2,
          bx = g.fx + 12,
          by = g.fy + 12;
        FR(bx, by, bw, fs * 1.7, solid ? A(k) : '#000');
        SR(bx + 1.5, by + 1.5, bw - 3, fs * 1.7 - 3, A(k), 2.5);
        T(e, bx + fs * 0.6, by + fs * 0.9, fe, solid ? '#000' : A(k), 'left', 'middle', 0.86);
        T(j, bx + bw - fs * 0.6, by + fs * 0.9, FM(fs, 900), solid ? '#000' : A(k), 'right', 'middle');
      }
      // the plot, the readouts and the classification: a column at the right, or under the field
      const R = g.R,
        ox = port ? g.cx + R + 10 : g.cx + g.cw / 2,
        oy = port ? g.py + R + 20 : g.py + R + 30;
      plot(ox, oy, R, lt, qt, fs);
      const rx = port ? ox + R + 50 : g.cx,
        ry = port ? g.py + 40 : g.ry,
        bf = port ? 62 : 70,
        brg = qt >= tBrg ? `${(brgOf(x, y) + (locked ? 0 : (hash(step) - 0.5) * 0.6)).toFixed(1)}°` : '---.-°',
        rng = locked ? Math.hypot(x, y) : last ? last.r : 0,
        rs = last ? `${Math.round(rng).toLocaleString('en-US')} m` : '----- m';
      T('BEARING 方位', rx, ry, FC(fs, 700), A('a'), 'left', 'middle');
      T(
        brg,
        rx,
        ry + bf * 1.05,
        FB(bf, 900),
        A(qt >= tBrg ? (locked ? 'r' : 'w') : 'a', qt >= tBrg ? 1 : 0.45),
        'left',
        'alphabetic',
        0.86
      );
      T('RANGE 距離', rx, ry + bf * 1.5, FC(fs, 700), A('a'), 'left', 'middle');
      T(
        rs,
        rx,
        ry + bf * 2.55,
        FB(bf, 900),
        A(last ? (locked ? 'r' : 'w') : 'a', last ? 1 : 0.45),
        'left',
        'alphabetic',
        0.86
      );
      T(
        `DEPTH ${last ? (locked ? depth(qt) : last.z).toFixed(1) : '--.-'} m   PING ${pad(pings.filter(tp => qt >= tp).length)}/${pad(nPing)}`,
        rx,
        ry + bf * 3.0,
        FC(fs, 700),
        A('a'),
        'left',
        'middle'
      );
      // the classification box
      const k = stage_(qt),
        kx = port ? g.cx : g.cx,
        ky = g.ky,
        kw = port ? g.cw : g.cw,
        kh = port ? 150 : 120,
        fin = qt >= tLock - 0.2;
      if (k < 0) {
        SR(kx + 1, ky + 1, kw - 2, kh - 2, A('a', 0.45), 2);
        T('NO CONTACT', kx + kw / 2, ky + kh / 2, FB(kh * 0.3, 900), A('a', 0.45), 'center', 'middle', 0.86);
      } else if (!fin) {
        const on = flip(lt, 3),
          v = cls[Math.min(k, nPing)],
          top = v.reduce((m, q, i) => (q > v[m] ? i : m), 0);
        if (on) FR(kx, ky, kw, kh, A('b'));
        SR(kx + 1.5, ky + 1.5, kw - 3, kh - 3, A('b'), 3);
        big(
          `CLASSIFYING ${pad(k)}/${pad(nPing)}`,
          kx + kw / 2,
          ky + kh * 0.55,
          fitH(`CLASSIFYING ${pad(k)}/${pad(nPing)}`, kw - 40, kh * 0.32),
          on ? '#000' : A('b'),
          'center'
        );
        T(
          `BEST  ${CATS[top][0]} ${Math.round(v[top] * 100)} %`,
          kx + kw / 2,
          ky + kh * 0.8,
          FB(fs * 0.9, 900),
          on ? '#000' : A('b'),
          'center',
          'middle'
        );
      } else if (lt - (tLock - 0.2) > 8 / 24 || flip(lt, 24)) {
        FR(kx, ky, kw, kh, A('r'));
        T('分類不能', kx + fs * 0.8, ky + kh * 0.24, FM(kh * 0.2, 900), '#000', 'left', 'middle');
        T(
          `STAGE ${pad(nPing)}/${pad(nPing)} // NO MATCH`,
          kx + kw - fs * 0.8,
          ky + kh * 0.24,
          FB(fs * 0.85, 900),
          '#000',
          'right',
          'middle'
        );
        big('CLASS UNKNOWN', kx + kw / 2, ky + kh * 0.88, fitH('CLASS UNKNOWN', kw - 40, kh * 0.4), '#000', 'center');
      }
      // CONTACT LOCKED under the field: flashing, then held
      if (locked && (qt - tLock > 1.2 || flip(qt - tLock, 5))) {
        const cy = g.fy + g.fh * 0.58,
          cw2 = g.fw * 0.86,
          ch = port ? 200 : 190;
        FR(g.fx + (g.fw - cw2) / 2 - 8, cy - 8, cw2 + 16, ch + 16, '#000');
        SR(g.fx + (g.fw - cw2) / 2, cy, cw2, ch, A('r'), 5);
        T('目標捕捉', g.fx + g.fw / 2, cy + ch * 0.25, FM(ch * 0.2, 900), A('r'), 'center', 'middle');
        big(
          'CONTACT LOCKED',
          g.fx + g.fw / 2,
          cy + ch * 0.86,
          fitH('CONTACT LOCKED', cw2 - 60, ch * 0.42),
          A('r'),
          'center'
        );
      }
      X.restore();
    },
  });
});
