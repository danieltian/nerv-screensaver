import { X } from '../core/canvas.js';
import { TAU, clamp, fbm, flip, hash, mkOnce, pad, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Lake sonar, NERV version: the contour chart (9694 / 10062 / 10422: level lines across the whole frame, curving
   field lines over them, a ruler's figures at the side, signed eight-place numbers in the corners). The lake bed is
   the chart, a plan from the array outward filling the screen: a green level line every 100 m of range, the bed's
   depth contours as blue lines curving over them, the shore white; the array a boxed tag at the foot.
   - the contact is first heard (TONAL DETECTED: the frequency corner stops rolling), then held on a bearing (a fat
     dashed yellow line from the array); each active ping is a straight white line stepping up the chart on twos
     from the array to the edge of range; each echo is a + fix, and the fixes join into a fat yellow track closing on
     the array, its S-01 box beside the newest; at CONTACT LOCKED the track, the box and the depth go red;
   - the contact's depth in giant figures; CLASSIFYING 0n/04 a giant slab swapping solid and outlined while the
     echoes come in, ending on a red CLASS UNKNOWN / 分類不能 slab; the status in a box; the corner numbers (the
     tonal in mHz, the bearing, the range in mm) roll until each is measured.
   Laid out with the captions on the half of the chart the contact keeps away from (above the chart on a tall
   screen). Same random draws, timeline and sounds as the original (sonar.js). */
const DUR = 12.5,
  RHZ = 12, // waterfall lines a second (on twos)
  NB = 128, // frequency bins, 0–500 Hz
  FMAX = 500,
  BHZ = FMAX / NB,
  RMAX = 2000, // m, the edge of range
  RING = 0.9, // s for a ping to reach the edge of range
  AF = 1 / 24,
  CATS = [
    ['BIOLOGIC', '生物'],
    ['SURFACE', '水上'],
    ['SUBMERSIBLE', '潜航体'],
    ['GEOLOGIC', '地質'],
    ['MECHANICAL', '機械'],
    ['UNKNOWN', '不明'],
  ];

// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);
// marching squares: the segments where a field sampled on an (nx+1) × (ny+1) grid crosses lev, in grid units
const MS = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [
    [3, 0],
    [2, 1],
  ],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [
    [3, 2],
    [0, 1],
  ],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];
function contour(F, nx, ny, lev, out) {
  const N1 = nx + 1;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = F[j * N1 + i],
        b = F[j * N1 + i + 1],
        c = F[(j + 1) * N1 + i + 1],
        d = F[(j + 1) * N1 + i],
        k = (a > lev ? 8 : 0) | (b > lev ? 4 : 0) | (c > lev ? 2 : 0) | (d > lev ? 1 : 0);
      if (!k || k === 15) continue;
      const e = q =>
        q === 0
          ? [i + (lev - a) / (b - a), j]
          : q === 1
            ? [i + 1, j + (lev - b) / (c - b)]
            : q === 2
              ? [i + (lev - d) / (c - d), j + 1]
              : [i, j + (lev - a) / (d - a)];
      for (const [p, r] of MS[k]) out.push(...e(p), ...e(r));
    }
}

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

  // the tonal's frequency at waterfall line n (as the original)
  const fT = n => f0 + (drift * n) / (DUR * RHZ);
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
  // the lake bed: the distance in from the shore (m; negative on land), the rocks as shoals, a little swell. Seen
  // from a point 1500 m behind the array, so the depth contours run across the chart in long bends (the shore's
  // bearings spread to match) rather than all meeting at the array
  const QB = 1500,
    bed = (x, y) => {
      const a = clamp((Math.atan2(x, y + QB) * 180 * 2) / Math.PI, -100, 100);
      let v = shore(a) + QB - Math.hypot(x, y + QB) + 140 * fbm(x / 520 + sd, y / 520 - sd);
      for (const [ra, rr_, rs] of rocks) {
        const rx = Math.sin((ra * Math.PI) / 180) * rr_,
          ry = Math.cos((ra * Math.PI) / 180) * rr_;
        v -= 260 * rs * Math.exp(-((x - rx) ** 2 + (y - ry) ** 2) / 150 ** 2);
      }
      return v;
    };

  /* ---------- layout: the array at the foot; the captions on the half the contact keeps away from (in landscape),
     or above the chart (portrait) ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    const right = P0[0] + P1[0] >= 0; // the contact keeps to the right of the array
    let s, ax, ay, top;
    if (!port) {
      s = Math.min((h - 110) / 2100, (w / 2 - 40) / 1800);
      ax = w / 2;
      ay = h - 66;
      top = 0;
    } else {
      const xs = [0, P0[0], P1[0]],
        lo = Math.min(...xs) - 260,
        hi = Math.max(...xs) + 260;
      top = clamp(h * 0.34, 400, 680);
      s = Math.min((w - 60) / (hi - lo), (h - 150 - top) / RMAX);
      ax = w / 2 - ((lo + hi) / 2) * s;
      ay = h - 140;
    }
    const m = port ? 50 : 40,
      // the captions' column
      cx0 = port ? m : right ? m : w / 2 + 130,
      cx1 = port ? w - m : right ? w / 2 - 130 : w - m;
    return (G = { port, w, h, s, ax, ay, top, right, m, cx0, cx1, P: (x, y) => [ax + x * s, ay - y * s] });
  }

  /* ---------- the chart: the level lines, the bed's contours, the shore; one picture ---------- */
  const board = {};
  function chart(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { w, h, s, ax, ay } = g;
      // the level lines: every 100 m of range, the 500 m ones brighter, their figures at the contact's side
      pen(A('g', 0.42), 1.5);
      X.beginPath();
      for (let r = 100; ay - r * s > -10; r += 100)
        if (r % 500) {
          X.moveTo(0, ay - r * s);
          X.lineTo(w, ay - r * s);
        }
      X.stroke();
      pen(A('g', 0.85), 2.5);
      X.beginPath();
      for (let r = 0; ay - r * s > -10; r += 500) {
        X.moveTo(0, ay - r * s);
        X.lineTo(w, ay - r * s);
      }
      X.stroke();
      for (let r = 500; ay - r * s > 30; r += 500)
        T(
          String(r),
          g.right ? w - 14 : 14,
          ay - r * s - 8,
          FB(20, 900),
          A('g'),
          g.right ? 'right' : 'left',
          'bottom',
          0.86
        );
      // the bed's contours: every 80 m in from the shore, the shore itself white
      const nx = Math.ceil(w / 14),
        ny = Math.ceil(h / 14),
        cw = w / nx,
        ch = h / ny,
        F = new Float32Array((nx + 1) * (ny + 1));
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) F[j * (nx + 1) + i] = bed((i * cw - ax) / s, (ay - j * ch) / s);
      const seg = [],
        sh = [];
      for (let lev = -2400; lev <= 3200; lev += 80) if (lev) contour(F, nx, ny, lev, seg);
      contour(F, nx, ny, 0, sh);
      const draw = (a, c, lw) => {
        pen(c, lw);
        X.beginPath();
        for (let k = 0; k < a.length; k += 4) {
          X.moveTo(a[k] * cw, a[k + 1] * ch);
          X.lineTo(a[k + 2] * cw, a[k + 3] * ch);
        }
        X.stroke();
      };
      X.lineCap = 'round';
      draw(seg, A('c'), 2.5);
      draw(sh, A('w'), 4);
      X.lineCap = 'butt';
    });
  }

  // a box of the Japanese and the English
  function box2(jp, en, x, y, fs, k, fill, al = 'left') {
    const fj = FM(fs * 0.7, 900),
      fe = FB(fs * 1.1, 900),
      jw = MW(jp, fj),
      ew = MW(en, fe) * 0.84,
      p = fs * 0.45,
      bw = jw + ew + p * 3,
      bh = fs * 1.6,
      bx = al === 'right' ? x - bw : x,
      c = fill ? '#000' : A(k);
    FR(bx, y, bw, bh, fill ? A(k) : '#000');
    if (!fill) SR(bx + 1.5, y + 1.5, bw - 3, bh - 3, A(k), Math.max(2, fs * 0.1));
    T(jp, bx + p, y + bh * 0.58, fj, c, 'left', 'middle');
    T(en, bx + p * 2 + jw, y + bh * 0.55, fe, c, 'left', 'middle', 0.84);
  }
  // a signed eight-place corner number: rolling (dim) until measured
  function corner(v, roll, x, y, al, step, seed) {
    const s = roll
      ? (hash(step * 0.31 + seed) > 0.5 ? '+' : '−') + pad(Math.floor(hash(step * 1.37 + seed * 7.1) * 1e8), 8)
      : (v < 0 ? '−' : '+') + pad(Math.round(Math.abs(v)) % 1e8, 8);
    FR(al === 'right' ? x - 250 : x - 6, y - 4, 256, 46, '#000');
    T(s, x, y + 21, FB(40, 900), A('w', roll ? 0.5 : 1), al, 'middle', 0.8);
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
        locked = qt >= tLock,
        fx = fixed(qt),
        last = fx[fx.length - 1],
        [x, y] = pos(qt),
        { P, ax, ay, s } = g;

      /* --- the chart, printing in from the top in six steps on twos --- */
      putBoard(chart(g), Math.min(1, (Math.floor(lt * 12) + 1) / 6));

      // the bearing: a fat dashed line from the array, once the contact is held on one
      if (qt >= tBrg) {
        const th = Math.atan2(x, y),
          R = RMAX * 1.3;
        pen(A('b', fx.length ? 0.45 : 1), 6, [22, 14]);
        X.beginPath();
        X.moveTo(ax, ay);
        X.lineTo(ax + Math.sin(th) * R * s, ay - Math.cos(th) * R * s);
        X.stroke();
        X.setLineDash([]);
      }
      // each ping: a straight line stepping up the chart on twos, from the array to the edge of range
      for (const tp of pings) {
        const d = Math.floor((qt - tp) * 12) / 12;
        if (d < 0 || d > RING) continue;
        FR(0, ay - (d / RING) * RMAX * s - 3, w, 6, A('w'));
      }
      // the echoes: + fixes joined into a fat track closing on the array; red at the lock
      if (fx.length) {
        const pts = fx.map(f => P(f.x, f.y)),
          tk = locked ? 'r' : 'b';
        if (locked) pts.push(P(x, y));
        if (pts.length > 1) {
          pen(A(tk), 10);
          X.lineJoin = 'round';
          X.beginPath();
          pts.forEach(([px, py], i) => (i ? X.lineTo(px, py) : X.moveTo(px, py)));
          X.stroke();
        }
        fx.forEach((f, i) => {
          const [px, py] = P(f.x, f.y),
            c = qt - f.t < 2 * AF ? A('w') : A(tk),
            l = 22;
          FR(px - l - 3, py - 6, l * 2 + 6, 12, '#000');
          FR(px - 6, py - l - 3, 12, l * 2 + 6, '#000');
          FR(px - l, py - 3, l * 2, 6, c);
          FR(px - 3, py - l, 6, l * 2, c);
          if (i === fx.length - 1 && !locked) T('E' + (i + 1), px + l + 6, py + l, FB(18, 900), c, 'left', 'middle');
        });
        const [cx, cy] = locked ? P(x, y) : pts[fx.length - 1],
          rt = cx < w - 160;
        lbox('S-01', rt ? cx + 30 : cx - 30, cy - 54, 26, locked ? 'r' : 'b', locked, rt ? 'left' : 'right', '#000');
      }
      // the array: a boxed tag at the foot
      FR(ax - 9, ay - 9, 18, 18, A('a'));
      lbox(`ARRAY ${arr}  //  HDG ${pad(hdg, 3)}°`, ax, ay + 16, 20, 'a', false, 'center', '#000');

      /* --- the corner numbers: the tonal (mHz), the bearing, the range (mm) --- */
      {
        const tr = g.right || port ? w - g.m : g.m,
          ta = g.right || port ? 'right' : 'left',
          fy = port ? 36 : 24,
          by = h - 62;
        corner(fT(step) * 1000, qt < tDet, tr, fy, ta, step, 1);
        const rb = g.right || port; // the bearing at the bottom right, the range at the bottom left (or the reverse)
        corner(brgOf(x, y) * 1e5, qt < tBrg, rb ? w - g.m : g.m, by, rb ? 'right' : 'left', step, 2);
        corner(
          Math.hypot(...pos(last ? (locked ? qt : last.t) : 0)) * 1000,
          !last,
          rb ? g.m : w - g.m,
          by,
          rb ? 'left' : 'right',
          step,
          3
        );
      }

      /* --- the captions: the title, the status, the depth, the classification --- */
      const { cx0, cx1 } = g,
        cwid = cx1 - cx0,
        al = !port && !g.right ? 'right' : 'left',
        ex = al === 'right' ? cx1 : cx0;
      {
        const tf = port ? 30 : 28,
          sub = `水中探知   PASSIVE ARRAY ${arr}   FLOOR ${floor} m`,
          tw = Math.max(MW('LAKE SONAR', FC(tf, 700)) + tf * 0.9, MW(sub, FC(tf * 0.72, 700)));
        FR(al === 'right' ? ex - tw - 12 : ex - 12, (port ? 50 : 30) - 12, tw + 24, tf * 2.9 + 16, '#000');
        cap('LAKE SONAR', sub, ex, port ? 50 : 30, tf, 'a', al);
        const [e, j, k, t0, ev] = status(qt),
          d = qt - t0,
          solid = ev === 2 ? d > 1.2 || flip(d, 5) : ev === 1 ? flip(d, 5) : false;
        box2(j, e, ex, port ? 150 : 128, 28, k, solid, al);
      }
      const z = last ? (locked ? depth(qt) : last.z) : null,
        dk = locked ? 'r' : 'w',
        // the depth and the slab: stacked in the column, or side by side above a short portrait chart
        side = port && g.top < 560,
        dy0 = port ? 250 : 230,
        dh = port ? (side ? 100 : 150) : Math.min(140, cwid * 0.24),
        kx = side ? cx0 + cwid * 0.42 : cx0,
        kw = side ? cwid * 0.58 : cwid,
        ky = side ? dy0 : dy0 + dh + 70,
        kh = side ? dh + 54 : port ? 190 : 170;
      {
        const zs = z == null ? '00.0' : z.toFixed(1),
          f = FB(dh / 0.72, 900),
          zw = MW(zs, f) * 0.62,
          bx = al === 'right' ? ex - zw - dh * 0.5 : ex;
        FR(bx - 12, dy0 - 10, zw + dh * 0.5 + 24, dh + 64, '#000');
        T('DEPTH 深度', bx, dy0 + 14, FC(22, 700), A('a'), 'left', 'middle');
        T(zs, bx, dy0 + 40 + dh, f, A(z == null ? 'a' : dk, z == null ? 0.3 : 1), 'left', 'alphabetic', 0.62);
        T(
          'm',
          bx + zw + 6,
          dy0 + 40 + dh,
          FB(dh * 0.4, 900),
          A(z == null ? 'a' : dk, z == null ? 0.3 : 1),
          'left',
          'alphabetic',
          0.8
        );
      }
      // the classification: a giant slab
      {
        const k = stage_(qt),
          fin = qt >= tLock - 0.2;
        FR(kx - 8, ky - 8, kw + 16, kh + 16, '#000');
        if (k < 0) {
          SR(kx + 1.5, ky + 1.5, kw - 3, kh - 3, A('a', 0.45), 3);
          big(
            'NO CONTACT',
            kx + kw / 2,
            ky + kh * 0.62,
            fitH('NO CONTACT', kw - 60, kh * 0.34),
            A('a', 0.45),
            'center'
          );
        } else if (!fin) {
          const on = flip(lt, 3),
            v = cls[Math.min(k, nPing)],
            top_ = v.reduce((mm, q, i) => (q > v[mm] ? i : mm), 0),
            s1 = `CLASSIFYING ${pad(k)}/${pad(nPing)}`;
          if (on) FR(kx, ky, kw, kh, A('b'));
          SR(kx + 2, ky + 2, kw - 4, kh - 4, A('b'), 4);
          big(s1, kx + kw / 2, ky + kh * 0.58, fitH(s1, kw - 50, kh * 0.38), on ? '#000' : A('b'), 'center');
          T(
            `BEST  ${CATS[top_][0]} ${Math.round(v[top_] * 100)} %`,
            kx + kw / 2,
            ky + kh * 0.8,
            FB(Math.min(24, kh * 0.13), 900),
            on ? '#000' : A('b'),
            'center',
            'middle'
          );
        } else if (lt - (tLock - 0.2) > 8 / 24 || flip(lt, 24)) {
          FR(kx, ky, kw, kh, A('r'));
          TI('分類不能', kx + 22, ky + kh * 0.24, FM(kh * 0.19, 900), '#000', 'left', 'middle');
          T(
            `${pad(nPing)}/${pad(nPing)} // NO MATCH`,
            kx + kw - 22,
            ky + kh * 0.24,
            FB(Math.min(22, kh * 0.12), 900),
            '#000',
            'right',
            'middle'
          );
          big(
            'CLASS UNKNOWN',
            kx + kw / 2,
            ky + kh * 0.86,
            fitH('CLASS UNKNOWN', kw - 50, kh * 0.42),
            '#000',
            'center'
          );
        }
      }
      X.restore();
    },
  });
});
