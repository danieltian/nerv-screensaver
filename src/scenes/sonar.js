import { H, VM, W, X, retarget } from '../core/canvas.js';
import { putLayer, viewKey } from '../core/layer.js';
import { TAU, clamp, flip, hash, mkOnce, n1, pad, ri, rr } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, FX, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Lake sonar (水中探知). Not in the reference videos: an original screen in the monitors' vocabulary.
   Laid out as a triptych (like magi's three blocks): the passive waterfall in the middle, standing taller than its
   wings; the left wing the bearing / range plot over the active-ping log, the right wing the classification over
   the contact data, the two wings split at the same height; short data links run from each wing into the middle.
   The status is a ribbon across the top: the title in a black inset over the left wing, the array's particulars in
   one over the right, and the state in the middle over the waterfall, a black cell that lights and swaps solid ↔
   outline at 2.5 Hz when something happens (tonal detected, each ping) and goes red at the lock.
   The waterfall: frequency across, time down, a new line on top on twos, in five flat levels. Under the speckle and
   two steady own-noise lines, a tonal appears at the top, faint and broken, and strengthens into a solid line with
   its harmonics, drifting up a little as the contact closes; a gate brackets it once detected.
   The plot, a forward half circle: a bearing strobe first (bearing only), then active pings, rings stepping out on
   twos, each echo a fix logged in the ping log; the fixes make a track closing on the array, with its course
   vector, until the contact is locked and followed. The classification bars (each class falls away until only
   UNKNOWN is left: CLASS UNKNOWN) and the contact readouts with a depth gauge from the surface to the lake floor.
   Portrait stacks the triptych: the plot and ping log over the waterfall, the classification and data under it.
   The static layer is drawn once per size; the waterfall is a 128 × 120 image updated one line per step and
   drawn scaled; the rest is a few dozen primitives a frame. */
const DUR = 12.5,
  RHZ = 12, // waterfall lines a second (on twos)
  NB = 128, // frequency bins, 0–500 Hz
  NR = 120, // lines of history: 10 s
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
  ROWS = [
    ['BEARING', '方位'],
    ['RANGE', '距離'],
    ['DEPTH', '深度'],
    ['SPEED', '速力'],
    ['TONAL', '周波数'],
    ['SNR', '信号強度'],
  ];

EV('sonar', { tv: 1.2, eoe: 1.1, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    sd = rr(0, 99),
    hdg = ri(0, 359),
    arr = pad(ri(1, 9)),
    // the tonal: when it starts (waterfall lines), how long it takes to come up, its frequency and drift
    nOn = Math.round(rr(0.25, 0.6) * RHZ),
    nRamp = Math.round(rr(3.4, 4.2) * RHZ),
    f0 = rr(118, 172),
    drift = rr(2.5, 5), // Hz over the showing, upward: closing
    own = [Math.round(rr(48, 52) / BHZ), Math.round(rr(98, 102) / BHZ), Math.round(rr(330, 420) / BHZ)],
    tDet = (nOn + nRamp * 0.32) / RHZ,
    tBrg = tDet + 0.6,
    nPing = 4,
    pi = rr(1.35, 1.6),
    tP0 = tBrg + rr(1.1, 1.5),
    pings = Array.from({ length: nPing }, (_, k) => tP0 + k * pi),
    // the contact: bearing (relative, degrees) and range in, then closing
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
    hyd = rr(8, 14), // the array's own depth
    // echo times: the ring reaches the contact
    pos = t => {
      const f = clamp(t / tEnd, 0, 1),
        e = f * f * (3 - 2 * f) * 0.6 + f * 0.4;
      return [P0[0] + (P1[0] - P0[0]) * e, P0[1] + (P1[1] - P0[1]) * e];
    },
    depth = t => z0 + (z1 - z0) * clamp(t / tEnd, 0, 1),
    fixes = pings.map(tp => {
      // solve r(t) = RMAX (t − tp) / RING for the echo; two passes are plenty
      let t = tp + (RING * Math.hypot(...pos(tp))) / RMAX;
      t = tp + (RING * Math.hypot(...pos(t))) / RMAX;
      const [x, y] = pos(t);
      return { t, x, y, r: Math.hypot(x, y), z: depth(t) + rr(-1.2, 1.2) };
    }),
    tLock = fixes[nPing - 1].t + 0.35,
    // classification: one row of confidences per stage (detection, then each echo); UNKNOWN wins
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
    // the far shore: a jagged line round the plot, opening into a bay on the contact's bearing; a few bottom returns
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
    }),
    cache = {},
    // the waterfall: levels per line, kept as an image a line high per step
    wf = { c: document.createElement('canvas'), step: null, era: null, img: null };
  wf.c.width = NB;
  wf.c.height = NR;

  /* ---------- the waterfall ---------- */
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
  const rgb = (k, a) => {
    const h = E[k];
    return [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * a));
  };
  function waterfall(step) {
    const era = E.id;
    if (wf.step === step && wf.era === era) return wf.c;
    const g = wf.c.getContext('2d'),
      mk = CEL() ? 'a' : 'b',
      pal = [rgb(mk, 0.07), rgb(mk, 0.3), rgb(mk, 0.62), rgb(CEL() ? 'b' : 'g', 1), rgb('w', 1)],
      row = (d, y, n) => {
        for (let b = 0; b < NB; b++) {
          const c = pal[lvl(n, b)],
            o = (y * NB + b) * 4;
          d[o] = c[0];
          d[o + 1] = c[1];
          d[o + 2] = c[2];
          d[o + 3] = 255;
        }
      };
    if (!wf.img) wf.img = g.createImageData(NB, NR);
    const d = wf.img.data;
    if (wf.era === era && wf.step === step - 1) {
      // one new line on top, the rest moves down
      d.copyWithin(NB * 4, 0, NB * 4 * (NR - 1));
      row(d, 0, step);
    } else for (let y = 0; y < NR; y++) row(d, y, step - y);
    g.putImageData(wf.img, 0, 0);
    wf.step = step;
    wf.era = era;
    return wf.c;
  }

  /* ---------- layout ---------- */
  /* the triptych: Wp the waterfall (middle), Pp the plot and Lp the ping log (left wing), Cp the classification
     and Rp the contact data (right wing). Portrait: the wings above and below the waterfall instead. */
  function geo() {
    const land = W >= H * 1.1,
      s = (land ? Math.min(W, H * 1.7) : Math.min(W * 1.5, H)) / 100,
      m = s * 1.5,
      rh = s * (land ? 6.2 : 10), // the status ribbon
      top = m + rh + m * 1.1,
      bot = H - m - s * 2.2;
    let Wp, Pp, Lp, Cp, Rp;
    if (land) {
      const gp = m * 1.8,
        cw = (W - m * 2 - gp * 2) * 0.37,
        ww = (W - m * 2 - gp * 2 - cw) / 2,
        wy = top + s * 3.4, // the wings stand a step lower than the middle
        wh = bot - wy,
        h1 = (wh - m) * 0.58,
        rx = W - m - ww;
      Wp = { x: m + ww + gp, y: top, w: cw, h: bot - top };
      Pp = { x: m, y: wy, w: ww, h: h1 };
      Lp = { x: m, y: wy + h1 + m, w: ww, h: wh - h1 - m };
      Cp = { x: rx, y: wy, w: ww, h: h1 };
      Rp = { x: rx, y: wy + h1 + m, w: ww, h: wh - h1 - m };
    } else {
      const gp = m * 1.6,
        av = bot - top - gp * 2,
        wh = av * 0.3,
        y2 = top + wh + gp,
        fh = av - wh * 2,
        y3 = y2 + fh + gp,
        pw = (W - m * 3) * 0.6,
        cw = (W - m * 3) / 2;
      Pp = { x: m, y: top, w: pw, h: wh };
      Lp = { x: m * 2 + pw, y: top, w: W - m * 3 - pw, h: wh };
      Wp = { x: m, y: y2, w: W - m * 2, h: fh };
      Cp = { x: m, y: y3, w: cw, h: bot - y3 };
      Rp = { x: m * 2 + cw, y: y3, w: cw, h: bot - y3 };
    }
    return { land, s, m, rh, top, bot, Wp, Pp, Lp, Cp, Rp };
  }
  // the ribbon's three parts: the title inset (L), the state cell (M) and the particulars inset (R)
  function rib(g) {
    const { s, m, rh, land } = g;
    if (land) {
      const lw = g.Pp.w,
        rw = g.Cp.w;
      return {
        L: { x: m, y: m, w: lw, h: rh },
        M: { x: m + lw + m * 0.7, y: m, w: W - m * 2 - lw - rw - m * 1.4, h: rh },
        R: { x: W - m - rw, y: m, w: rw, h: rh },
      };
    }
    const h1 = rh * 0.54,
      iw = (W - m * 3) * 0.64;
    return {
      L: { x: m, y: m, w: iw, h: h1 },
      R: { x: m * 2 + iw, y: m, w: W - m * 3 - iw, h: h1 },
      M: { x: m, y: m + h1 + s * 0.6, w: W - m * 2, h: rh - h1 - s * 0.6 },
    };
  }
  // the waterfall's image area
  const wg = g => {
    const { Wp, s } = g,
      bh = s * 2.3,
      tl = Math.min(s * 4.2, Wp.w * 0.14),
      x0 = Wp.x + tl,
      x1 = Wp.x + Wp.w - s * 0.8,
      y0 = Wp.y + bh + s * 2.2,
      y1 = Wp.y + Wp.h - s * 2.6;
    return { bh, x0, x1, y0, y1, bw: (x1 - x0) / NB, rh: (y1 - y0) / NR };
  };
  // the half-circle plot: own array at O, radius R
  const pg = g => {
    const { Pp, s } = g,
      bh = s * 2.3,
      R = Math.max(10, Math.min(Pp.w / 2 - s * 4, Pp.h - bh - s * 5.4));
    return { bh, R, ox: Pp.x + Pp.w / 2, oy: Pp.y + Pp.h - s * 2.4 };
  };
  const PP = (p, x, y) => [p.ox + (x / RMAX) * p.R, p.oy - (y / RMAX) * p.R];
  const rows = (r, n, s, top = 0) => {
    const bh = s * 2.3,
      u = (r.h - bh - s * 0.6 - top) / n;
    return Array.from({ length: n }, (_, i) => ({
      x: r.x + s * 0.8,
      y: r.y + bh + s * 0.3 + top + i * u,
      w: r.w - s * 1.6,
      h: u,
      f: Math.min(u * 0.46, s * 1.3),
    }));
  };
  // the depth gauge's strip in the readouts panel, and the rows beside it
  const dgw = g => (g.Rp.w > g.s * 22 ? g.s * 5.2 : 0);
  const rrows = g => {
    const w = dgw(g);
    return rows({ ...g.Rp, w: g.Rp.w - w }, ROWS.length, g.s);
  };
  const crows = g => rows(g.Cp, CATS.length, g.s, g.Cp.h * 0.34);

  /* ---------- the static layer ---------- */
  function layer(g) {
    const c = X.canvas,
      key = `${c.width}x${c.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
    if (cache.k !== key) {
      const o = cache.c || document.createElement('canvas');
      o.width = c.width;
      o.height = c.height;
      const ctx = o.getContext('2d'),
        back = retarget(ctx, W, H, VM);
      try {
        // the canvas's own pixels, under its root transform (the canvas may hold part of the screen)
        ctx.setTransform(...VM);
        drawStatic(g);
      } finally {
        back();
      }
      cache.c = o;
      cache.k = key;
    }
    return cache.c;
  }
  function bar(r, title, jp, g) {
    const { s } = g,
      bh = s * 2.3;
    FR(r.x, r.y, r.w, bh, A('a'));
    const jw = MW(jp, FM(bh * 0.7)),
      f = FB(
        Math.min(
          bh * 0.62,
          fit(title, z => FB(z, 900), Math.max(4, r.w - jw - s * 2.4), 99, 0.92)
        ),
        900
      );
    T(title, r.x + s * 0.7, r.y + bh * 0.54, f, '#000', 'left', 'middle', 0.92);
    TS(jp, r.x + r.w - s * 0.7, r.y + bh * 0.56, FM(bh * 0.7), '#000', bh * 0.02, 'right', 'middle');
    SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, A('a', 0.7), Math.max(1, s * 0.12));
    return bh;
  }
  function drawStatic(g) {
    const { s, m } = g,
      { L: rl, R: rr_ } = rib(g),
      lw = Math.max(1.5, s * 0.16);
    // the ribbon's title inset: the kanji on an amber block, the English beside it
    {
      const { x, y, w, h } = rl,
        jt = '水中探知',
        jf = FM(
          Math.min(
            h * 0.6,
            fit(jt, z => FM(z), w * 0.42, 99)
          )
        ),
        bw = MW(jt, jf) + h * 0.36;
      FR(x, y, w, h, '#000');
      FR(x, y, bw, h, A('a'));
      TS(jt, x + bw / 2, y + h * 0.54, jf, '#000', h * 0.012, 'center', 'middle');
      SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a'), lw);
      const ex = x + bw + s * 0.9,
        ew = w - bw - s * 1.8,
        e = 'LAKE SONAR';
      if (ew > s * 4) {
        T(
          e,
          ex,
          y + h * 0.5,
          FB(
            Math.min(
              h * 0.46,
              fit(e, z => FB(z, 900), ew, 99, 0.88)
            ),
            900
          ),
          A('a'),
          'left',
          'alphabetic',
          0.88
        );
        FR(ex, y + h * 0.6, ew, Math.max(1, s * 0.16), A('a', 0.8));
        const sub = 'PASSIVE + ACTIVE  //  湖底聴音';
        T(
          sub,
          ex,
          y + h * 0.84,
          FC(
            Math.min(
              h * 0.17,
              fit(sub, z => FC(z, 700), ew, 99)
            ),
            700
          ),
          A('a', 0.85)
        );
      }
    }
    // the particulars inset, mirroring it: the array's number large, its heading and mode under it
    {
      const { x, y, w, h } = rr_,
        a = `ARRAY ${arr}`,
        nw = Math.min(w * 0.48, MW(a, FB(h * 0.5, 900)) * 0.88 + s * 1.6);
      FR(x, y, w, h, '#000');
      FR(x + w - nw, y, nw, h, A('a'));
      SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a'), lw);
      T(
        a,
        x + w - nw / 2,
        y + h * 0.42,
        FB(
          Math.min(
            h * 0.44,
            fit(a, z => FB(z, 900), nw - s * 1.2, 99, 0.88)
          ),
          900
        ),
        '#000',
        'center',
        'middle',
        0.88
      );
      TS(
        '聴音器',
        x + w - nw / 2,
        y + h * 0.78,
        FM(
          Math.min(
            h * 0.22,
            fit('聴音器', z => FM(z), nw * 0.6, 99)
          )
        ),
        '#000',
        h * 0.006,
        'center',
        'middle'
      );
      const lines = ['HYDROPHONE ARRAY', `HDG ${pad(hdg, 3)}°  //  HEAD-UP`, `ACTIVE ${RMAX} m  //  LOFAR ${FMAX} Hz`],
        tw = w - nw - s * 1.8;
      if (tw > s * 4) {
        const f = FC(
          Math.min(
            h * 0.2,
            fit(lines[2], z => FC(z, 700), tw, 99)
          ),
          700
        );
        lines.forEach((l, i) => T(l, x + s * 0.9, y + h * (0.3 + i * 0.26), f, A('a', i ? 0.85 : 1), 'left', 'middle'));
      }
    }
    wfStatic(g);
    ppiStatic(g);
    logStatic(g);
    clsStatic(g);
    readStatic(g);
    // the data links from the wings into the middle: short lines ending in an arrowhead at the waterfall
    X.strokeStyle = A('a', 0.7);
    X.fillStyle = A('a', 0.7);
    X.lineWidth = Math.max(1, s * 0.14);
    const link = (x0, y0, x1, y1) => {
      const a = Math.atan2(y1 - y0, x1 - x0),
        ah = s * 0.7;
      L(x0, y0, x1 - Math.cos(a) * ah, y1 - Math.sin(a) * ah);
      X.beginPath();
      X.moveTo(x1, y1);
      X.lineTo(x1 - Math.cos(a - 0.5) * ah, y1 - Math.sin(a - 0.5) * ah);
      X.lineTo(x1 - Math.cos(a + 0.5) * ah, y1 - Math.sin(a + 0.5) * ah);
      X.closePath();
      X.fill();
    };
    const { Wp, Pp, Lp, Cp, Rp } = g;
    if (g.land)
      for (const [p, k] of [
        [Pp, 0.4],
        [Pp, 0.6],
        [Lp, 0.5],
      ]) {
        const y = Math.round(p.y + p.h * k) + 0.5;
        link(p.x + p.w + s * 0.4, y, Wp.x - s * 0.3, y);
        const q = p === Lp ? Rp : Cp,
          yy = Math.round(q.y + q.h * k) + 0.5;
        link(q.x - s * 0.4, yy, Wp.x + Wp.w + s * 0.3, yy);
      }
    else
      for (const k of [0.3, 0.7]) {
        const x = Math.round(Wp.x + Wp.w * k) + 0.5;
        link(x, Pp.y + Pp.h + s * 0.3, x, Wp.y - s * 0.3);
        link(x, Cp.y - s * 0.3, x, Wp.y + Wp.h + s * 0.3);
      }
    const fy = g.bot + s * 1.2;
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 1;
    X.beginPath();
    X.moveTo(m, fy);
    X.lineTo(W - m, fy);
    for (let i = 0; i <= 80; i++) {
      const x = m + ((W - m * 2) * i) / 80;
      X.moveTo(x, fy);
      X.lineTo(x, fy - s * (i % 10 ? 0.35 : 0.8));
    }
    X.stroke();
  }
  function wfStatic(g) {
    const { s, Wp } = g,
      q = wg(g);
    bar(Wp, 'PASSIVE WATERFALL  //  LOFAR', '周波数分析', g);
    SR(q.x0 - 0.5, q.y0 - 0.5, q.x1 - q.x0 + 1, q.y1 - q.y0 + 1, A('a', 0.7), 1);
    const f = FT(Math.max(6, Math.min(s * 1.05, q.bw * 9)));
    // frequency scale under the picture
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 1;
    X.beginPath();
    for (let hz = 0; hz <= FMAX; hz += 25) {
      const x = Math.round(q.x0 + (hz / FMAX) * (q.x1 - q.x0)) + 0.5;
      X.moveTo(x, q.y1);
      X.lineTo(x, q.y1 + s * (hz % 100 ? 0.35 : 0.7));
    }
    X.stroke();
    for (let hz = 0; hz <= FMAX; hz += 100)
      T(
        hz === FMAX ? `${hz} Hz` : String(hz),
        q.x0 + (hz / FMAX) * (q.x1 - q.x0),
        q.y1 + s * 1.5,
        f,
        A('a', 0.85),
        hz ? (hz === FMAX ? 'right' : 'center') : 'left',
        'middle'
      );
    // time down the left, newest on top
    X.beginPath();
    for (let k = 0; k <= NR; k += RHZ) {
      const y = Math.round(q.y0 + k * q.rh) + 0.5;
      X.moveTo(q.x0, y);
      X.lineTo(q.x0 - s * (k % (RHZ * 2) ? 0.35 : 0.7), y);
    }
    X.stroke();
    for (let k = 0; k <= NR; k += RHZ * 2)
      T(k ? `-${k / RHZ}s` : '0', q.x0 - s * 0.9, q.y0 + k * q.rh, f, A('a', 0.85), 'right', 'middle');
    // own-noise lines named under the scale
    own
      .slice(0, 2)
      .forEach((b, i) =>
        T(
          i ? 'OWN 2' : 'OWN 1',
          q.x0 + (b + 0.5) * q.bw,
          q.y0 - s * 0.6,
          FT(Math.max(6, s * 0.85)),
          A('a', 0.6),
          'center',
          'bottom'
        )
      );
  }
  function ppiStatic(g) {
    const { s, Pp } = g,
      p = pg(g);
    bar(Pp, `BEARING / RANGE  //  ACTIVE ${RMAX} m`, '方位距離', g);
    X.save();
    // the half disc in flat dark tint
    X.fillStyle = A('a', 0.06);
    X.beginPath();
    X.arc(p.ox, p.oy, p.R, Math.PI, TAU);
    X.closePath();
    X.fill();
    // the shore: flat land from the waterline out to the rim
    X.save();
    X.beginPath();
    X.arc(p.ox, p.oy, p.R, Math.PI, TAU);
    X.closePath();
    X.clip();
    X.beginPath();
    for (let a = -92; a <= 92; a += 2) {
      const r = (a * Math.PI) / 180,
        q = (Math.min(shore(a), RMAX * 1.2) / RMAX) * p.R;
      a > -92
        ? X.lineTo(p.ox + Math.sin(r) * q, p.oy - Math.cos(r) * q)
        : X.moveTo(p.ox + Math.sin(r) * q, p.oy - Math.cos(r) * q);
    }
    X.lineTo(p.ox + p.R * 1.3, p.oy);
    X.lineTo(p.ox + p.R * 1.3, p.oy - p.R * 1.3);
    X.lineTo(p.ox - p.R * 1.3, p.oy - p.R * 1.3);
    X.lineTo(p.ox - p.R * 1.3, p.oy);
    X.closePath();
    X.fillStyle = A('a', 0.2);
    X.fill();
    X.strokeStyle = A('a', 0.65);
    X.lineWidth = Math.max(1, s * 0.15);
    X.stroke();
    X.restore();
    const sa = th0 > 0 ? -60 : 60,
      sq = ((shore(sa) + RMAX) / 2 / RMAX) * p.R,
      sr = (sa * Math.PI) / 180;
    if (shore(sa) < RMAX * 0.9) {
      T(
        'SHORE',
        p.ox + Math.sin(sr) * sq,
        p.oy - Math.cos(sr) * sq,
        FB(Math.max(6, s * 0.9), 800),
        A('a', 0.8),
        'center',
        'bottom'
      );
      T(
        '湖岸',
        p.ox + Math.sin(sr) * sq,
        p.oy - Math.cos(sr) * sq + s * 0.2,
        FM(Math.max(6, s * 0.85), 700),
        A('a', 0.7),
        'center',
        'top'
      );
    }
    rocks.forEach(([a, r, z]) => {
      const q = (r / RMAX) * p.R,
        t = (a * Math.PI) / 180,
        d = Math.max(1.5, s * 0.3 * z);
      FR(p.ox + Math.sin(t) * q - d, p.oy - Math.cos(t) * q - d * 0.6, d * 2, d * 1.2, A('a', 0.4));
    });
    // range rings
    X.lineWidth = 1;
    for (let k = 1; k <= 4; k++) {
      X.strokeStyle = A('a', k === 4 ? 0.85 : 0.32);
      X.lineWidth = k === 4 ? Math.max(1.5, s * 0.2) : 1;
      X.beginPath();
      X.arc(p.ox, p.oy, (p.R * k) / 4, Math.PI, TAU);
      X.stroke();
    }
    const lf = FT(Math.max(6, s * 0.95));
    for (let k = 1; k <= 4; k++)
      T(`${(RMAX * k) / 4}`, p.ox + (p.R * k) / 4 - 2, p.oy + s * 0.4, lf, A('a', 0.7), 'right', 'top');
    T('m', p.ox + p.R + s * 0.5, p.oy + s * 0.4, lf, A('a', 0.6), 'left', 'top');
    // bearing spokes every 15°, labelled in true bearing every 30°
    X.beginPath();
    for (let a = -90; a <= 90; a += 15) {
      const r = (a * Math.PI) / 180,
        c = Math.sin(r),
        d = Math.cos(r);
      X.moveTo(p.ox + c * p.R * 0.06, p.oy - d * p.R * 0.06);
      X.lineTo(p.ox + c * p.R, p.oy - d * p.R);
    }
    X.strokeStyle = A('a', 0.22);
    X.lineWidth = 1;
    X.stroke();
    X.beginPath();
    for (let a = -90; a <= 90; a += 5) {
      const r = (a * Math.PI) / 180,
        c = Math.sin(r),
        d = Math.cos(r),
        t = a % 15 ? s * 0.4 : s * 0.8;
      X.moveTo(p.ox + c * p.R, p.oy - d * p.R);
      X.lineTo(p.ox + c * (p.R + t), p.oy - d * (p.R + t));
    }
    X.strokeStyle = A('a', 0.85);
    X.stroke();
    const bf = FB(Math.max(6, s * 1.05), 800);
    for (let a = -90; a <= 90; a += 30) {
      const r = (a * Math.PI) / 180;
      T(
        pad((((hdg + a) % 360) + 360) % 360, 3),
        p.ox + Math.sin(r) * (p.R + s * 2),
        p.oy - Math.cos(r) * (p.R + s * 2) + (Math.abs(a) === 90 ? -s * 0.8 : 0),
        bf,
        A('a', a ? 0.85 : 1),
        'center',
        'middle'
      );
    }
    // the array: a flat bar with its baffles
    FR(p.ox - s * 1.6, p.oy - s * 0.25, s * 3.2, s * 0.5, A('w'));
    T('ARRAY', p.ox, p.oy + s * 0.6, FB(Math.max(6, s * 0.9), 800), A('w', 0.85), 'center', 'top');
    X.restore();
    T('HEAD-UP', Pp.x + s * 0.8, Pp.y + p.bh + s * 1.2, FB(Math.max(6, s * 0.95), 800), A('a', 0.7), 'left', 'middle');
    T(
      `HDG ${pad(hdg, 3)}°`,
      Pp.x + s * 0.8,
      Pp.y + p.bh + s * 2.5,
      FT(Math.max(6, s * 0.95)),
      A('a', 0.7),
      'left',
      'middle'
    );
  }
  function clsStatic(g) {
    const { s, Cp } = g;
    bar(Cp, 'CLASSIFICATION', '類別判定', g);
    crows(g).forEach((r, i) => {
      const f = FB(r.f, 800),
        lw = r.w * 0.38;
      T(
        CATS[i][0],
        r.x,
        r.y + r.h * 0.5,
        FB(
          Math.min(
            r.f,
            fit(CATS[i][0], z => FB(z, 800), lw * 0.7, 99, 0.88)
          ),
          800
        ),
        A(i === 5 ? 'r' : 'a'),
        'left',
        'middle',
        0.88
      );
      T(
        CATS[i][1],
        r.x + lw * 0.97,
        r.y + r.h * 0.5,
        FM(r.f * 0.8, 700),
        A(i === 5 ? 'r' : 'a', 0.75),
        'right',
        'middle'
      );
      // the bar's empty segments
      const bx = r.x + lw + s * 0.4,
        bw = r.w - lw - s * 0.4 - MW('100%', f) - s * 0.6,
        sw = bw / 10;
      X.strokeStyle = A(i === 5 ? 'r' : 'a', 0.3);
      X.lineWidth = 1;
      for (let k = 0; k < 10; k++)
        X.strokeRect(
          Math.round(bx + k * sw) + 0.5,
          Math.round(r.y + r.h * 0.22) + 0.5,
          Math.max(1, Math.round(sw - s * 0.25)),
          Math.round(r.h * 0.56)
        );
    });
  }
  function readStatic(g) {
    const { s, Rp } = g;
    bar(Rp, 'CONTACT DATA', '目標諸元', g);
    rrows(g).forEach((r, i) => {
      const f = FB(r.f, 800),
        lw = MW(ROWS[i][0], f) * 0.9;
      T(ROWS[i][0], r.x, r.y + r.h * 0.5, f, A('a'), 'left', 'middle', 0.9);
      T(ROWS[i][1], r.x + lw + s * 0.4, r.y + r.h * 0.5, FM(r.f * 0.78, 700), A('a', 0.75), 'left', 'middle');
      if (i < ROWS.length - 1) {
        X.strokeStyle = A('a', 0.22);
        X.lineWidth = 1;
        L(r.x, Math.round(r.y + r.h) + 0.5, r.x + r.w, Math.round(r.y + r.h) + 0.5);
      }
    });
    // the depth gauge: surface to the floor
    const w = dgw(g);
    if (!w) return;
    const d = dg(g);
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1;
    L(d.x - s * 0.5 + 0.5, Rp.y + s * 2.3, d.x - s * 0.5 + 0.5, Rp.y + Rp.h);
    FR(d.x, d.y0, d.w, d.y1 - d.y0, A('c', 0.14));
    FR(d.x, d.y1, d.w, Math.max(2, s * 0.6), A('a', 0.55));
    X.strokeStyle = A('c', 0.8);
    L(d.x, d.y0 + 0.5, d.x + d.w, d.y0 + 0.5);
    X.strokeStyle = A('a', 0.7);
    X.beginPath();
    for (let z = 0; z <= floor; z += 5) {
      const y = Math.round(d.y0 + (z / floor) * (d.y1 - d.y0)) + 0.5;
      X.moveTo(d.x + d.w, y);
      X.lineTo(d.x + d.w - s * (z % 10 ? 0.35 : 0.7), y);
    }
    X.stroke();
    const f = FT(Math.max(6, s * 0.8));
    for (let z = 0; z < floor - 6; z += 20)
      T(String(z), d.x + d.w - s * 0.9, d.y0 + (z / floor) * (d.y1 - d.y0), f, A('a', 0.75), 'right', 'middle');
    T(`${floor}`, d.x + d.w - s * 0.9, d.y1 - s * 0.1, f, A('a'), 'right', 'bottom');
    T('FLOOR', d.x + d.w / 2, d.y1 + s * 0.9, FB(Math.max(6, s * 0.75), 800), A('a', 0.8), 'center', 'top');
    T('湖面', d.x + d.w / 2, d.y0 - s * 0.35, FM(Math.max(6, s * 0.85), 700), A('c'), 'center', 'bottom');
    // the array's own depth
    const hy = d.y0 + (hyd / floor) * (d.y1 - d.y0);
    FR(d.x + s * 0.3, hy - s * 0.15, s * 1.3, s * 0.3, A('w'));
  }
  const dg = g => {
    const { s, Rp } = g,
      w = dgw(g);
    return { x: Rp.x + Rp.w - w + s * 0.3, w: w - s * 1, y0: Rp.y + s * 2.3 + s * 1.6, y1: Rp.y + Rp.h - s * 2 };
  };
  // the ping log: a row per ping under a line of column heads; its columns (narrow panels drop time and bearing)
  const lrows = g => rows(g.Lp, nPing, g.s, g.s * 1.5);
  const lcol = (g, r) => {
    const sw = r.f * 4.4,
      nb = r.f * 2.5,
      wide = r.w > g.s * 26;
    return {
      nb,
      sw,
      wide,
      tx: r.x + nb + g.s * 0.7,
      rx: wide ? r.x + r.w * 0.6 : r.x + r.w - sw - g.s * 0.7,
      bx: r.x + r.w - sw - g.s * 0.7,
      sx: r.x + r.w - sw,
    };
  };
  function logStatic(g) {
    const { s, Lp } = g;
    bar(Lp, 'ACTIVE PINGS  //  CW 3.5 kHz', '探信記録', g);
    const R = lrows(g),
      c = lcol(g, R[0]),
      hy = Lp.y + s * 2.3 + s * 1.05,
      hf = FT(Math.max(6, s * 0.8)),
      hc = A('a', 0.7);
    T('No.', R[0].x, hy, hf, hc, 'left', 'middle');
    if (c.wide) {
      T('T+ s', c.tx, hy, hf, hc, 'left', 'middle');
      T('BEARING', c.bx, hy, hf, hc, 'right', 'middle');
    }
    T('RANGE', c.rx, hy, hf, hc, 'right', 'middle');
    T('STATE', c.sx + c.sw / 2, hy, hf, hc, 'center', 'middle');
    R.forEach((r, i) => {
      const bh = r.h * 0.62,
        by = r.y + (r.h - bh) / 2;
      SR(r.x + 0.5, by + 0.5, c.nb - 1, bh - 1, A('a', 0.6), 1);
      T(pad(i + 1), r.x + c.nb / 2, r.y + r.h / 2, FB(r.f, 900), A('a', 0.6), 'center', 'middle');
      SR(c.sx + 0.5, by + 0.5, c.sw - 1, bh - 1, A('a', 0.3), 1);
      T('---', c.sx + c.sw / 2, r.y + r.h / 2, FB(r.f * 0.8, 800), A('a', 0.4), 'center', 'middle');
      X.strokeStyle = A('a', 0.22);
      X.lineWidth = 1;
      if (i < nPing - 1) L(r.x, Math.round(r.y + r.h) + 0.5, r.x + r.w, Math.round(r.y + r.h) + 0.5);
    });
  }

  /* ---------- live ---------- */
  const fixed = qt => fixes.filter(f => qt >= f.t);
  const stage = qt => (qt < tDet ? -1 : fixed(qt).length);
  const brgOf = (x, y) => (((hdg + (Math.atan2(x, y) * 180) / Math.PI) % 360) + 360) % 360;

  function wfDyn(g, lt, step, qt) {
    const { s } = g,
      q = wg(g);
    X.save();
    X.imageSmoothingEnabled = false;
    X.drawImage(waterfall(step), q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0);
    X.restore();
    if (qt < tDet) return;
    // the gate: brackets either side of the tonal's top lines and its frequency
    const b = Math.floor(fT(step) / BHZ),
      xl = q.x0 + (b - 2) * q.bw,
      xr = q.x0 + (b + 3) * q.bw,
      gh = Math.min((q.y1 - q.y0) * 0.3, s * 9),
      col = qt - tDet < 8 / 24 && !flip(lt, 24) ? A('w') : A('r'),
      lw = Math.max(1.5, s * 0.18);
    X.strokeStyle = col;
    X.lineWidth = lw;
    X.beginPath();
    X.moveTo(xl + s * 0.6, q.y0 + 1);
    X.lineTo(xl, q.y0 + 1);
    X.lineTo(xl, q.y0 + gh);
    X.lineTo(xl + s * 0.6, q.y0 + gh);
    X.moveTo(xr - s * 0.6, q.y0 + 1);
    X.lineTo(xr, q.y0 + 1);
    X.lineTo(xr, q.y0 + gh);
    X.lineTo(xr - s * 0.6, q.y0 + gh);
    X.stroke();
    // the triangle and the frequency over the picture
    const cx = (xl + xr) / 2;
    X.fillStyle = col;
    X.beginPath();
    X.moveTo(cx, q.y0 - s * 0.2);
    X.lineTo(cx - s * 0.6, q.y0 - s * 1.1);
    X.lineTo(cx + s * 0.6, q.y0 - s * 1.1);
    X.closePath();
    X.fill();
    const tag = `${fT(step).toFixed(1)} Hz`,
      tf = FB(Math.max(6, s * 1.05), 800),
      tw = MW(tag, tf) + s,
      tx = clamp(cx + s * 1, q.x0, q.x1 - tw);
    FR(tx, q.y0 - s * 2.15, tw, s * 1.5, col);
    T(tag, tx + s * 0.5, q.y0 - s * 1.38, tf, '#000', 'left', 'middle');
    // harmonics once they show
    if (str(step) >= 0.55)
      for (let h = 2; h <= 3; h++) {
        const hb = Math.floor((fT(step) * h) / BHZ);
        if (hb >= NB) break;
        const hx = q.x0 + (hb + 0.5) * q.bw;
        X.strokeStyle = A('b');
        X.lineWidth = Math.max(1, s * 0.12);
        L(hx - s * 0.5, q.y0 + gh * 0.5, hx - s * 0.5, q.y0 + 1);
        L(hx + s * 0.5, q.y0 + gh * 0.5, hx + s * 0.5, q.y0 + 1);
        T(`×${h}`, hx, q.y0 + gh * 0.5 + s * 0.3, FB(Math.max(6, s * 0.9), 800), A('b'), 'center', 'top');
      }
  }

  function ppiDyn(g, lt, qt) {
    const { s, Pp } = g,
      p = pg(g),
      fx = fixed(qt),
      locked = qt >= tLock;
    X.save();
    X.beginPath();
    X.rect(Pp.x + 1, Pp.y + p.bh, Pp.w - 2, Pp.h - p.bh - 1);
    X.clip();
    // the bearing strobe: passive, from the array to the rim
    if (qt >= tBrg) {
      const [x, y] = pos(qt),
        th = Math.atan2(x, y) + (locked ? 0 : (hash(Math.floor(qt * RHZ) * 1.9) - 0.5) * 0.012),
        ex = p.ox + Math.sin(th) * p.R,
        ey = p.oy - Math.cos(th) * p.R;
      X.strokeStyle = A('b', fx.length ? 0.45 : 1);
      X.lineWidth = Math.max(1.5, s * (fx.length ? 0.14 : 0.24));
      X.setLineDash([s * 0.6, s * 0.4]);
      L(p.ox, p.oy, ex, ey);
      X.setLineDash([]);
      if (!fx.length && (qt - tBrg > 8 / 24 || flip(lt, 24)))
        lbox(
          `BRG ${brgOf(x, y).toFixed(1)}°  BEARING ONLY`,
          ex + (x >= 0 ? -s * 0.5 : s * 0.5),
          ey + s * 0.4,
          Math.max(6, s * 1.05),
          'b',
          false,
          x >= 0 ? 'right' : 'left'
        );
    }
    // the ping: a ring stepping out on twos
    for (const tp of pings) {
      const d = Math.floor((qt - tp) * 12) / 12;
      if (d < 0 || d > RING) continue;
      const r = (p.R * d) / RING;
      X.strokeStyle = A('w');
      X.lineWidth = Math.max(2, s * 0.3);
      X.beginPath();
      X.arc(p.ox, p.oy, r, Math.PI, TAU);
      X.stroke();
      X.strokeStyle = A('w', 0.45);
      X.lineWidth = 1;
      X.beginPath();
      X.arc(p.ox, p.oy, r * 0.9, Math.PI, TAU);
      X.stroke();
    }
    // the fixes: dots joined into a track, the course vector, the contact's brackets and tag
    if (fx.length) {
      const pts = fx.map(f => PP(p, f.x, f.y));
      X.strokeStyle = A('a');
      X.lineWidth = Math.max(1, s * 0.15);
      X.setLineDash([s * 0.35, s * 0.3]);
      X.beginPath();
      pts.forEach(([x, y], i) => (i ? X.lineTo(x, y) : X.moveTo(x, y)));
      if (locked) X.lineTo(...PP(p, ...pos(qt)));
      X.stroke();
      X.setLineDash([]);
      const d = Math.max(2, s * 0.35);
      pts.forEach(([x, y]) => FR(x - d, y - d, d * 2, d * 2, A('a')));
      const [cx, cy] = locked ? PP(p, ...pos(qt)) : pts[pts.length - 1];
      if (fx.length >= 2) {
        const a = fx[fx.length - 2],
          b = fx[fx.length - 1],
          k = 1.6,
          [vx, vy] = PP(p, b.x + (b.x - a.x) * k, b.y + (b.y - a.y) * k),
          ang = Math.atan2(vy - cy, vx - cx),
          len = Math.hypot(vx - pts[pts.length - 1][0], vy - pts[pts.length - 1][1]),
          ex = cx + Math.cos(ang) * len,
          ey = cy + Math.sin(ang) * len,
          ah = s * 0.9;
        X.strokeStyle = A('r');
        X.lineWidth = Math.max(1.5, s * 0.2);
        L(cx, cy, ex, ey);
        X.fillStyle = A('r');
        X.beginPath();
        X.moveTo(ex, ey);
        X.lineTo(ex - Math.cos(ang - 0.45) * ah, ey - Math.sin(ang - 0.45) * ah);
        X.lineTo(ex - Math.cos(ang + 0.45) * ah, ey - Math.sin(ang + 0.45) * ah);
        X.closePath();
        X.fill();
      }
      // a fresh echo flashes two-cel for six frames
      const last = fx[fx.length - 1],
        fresh = qt - last.t < 6 / 24,
        bs = s * (locked ? 2 : 1.4),
        col = locked ? A('r') : fresh && flip(lt, 24) ? A('w') : A('b');
      FR(cx - s * 0.5, cy - s * 0.5, s, s, col);
      X.strokeStyle = col;
      X.lineWidth = Math.max(1.5, s * 0.2);
      X.beginPath();
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        X.moveTo(cx + sx * bs, cy + sy * bs * 0.45);
        X.lineTo(cx + sx * bs, cy + sy * bs);
        X.lineTo(cx + sx * bs * 0.45, cy + sy * bs);
      }
      X.stroke();
      if (locked) {
        // the lock: lines out to the rim's ticks, LOCK on the bracket
        L(cx - bs * 2.4, cy, cx - bs * 1.3, cy);
        L(cx + bs * 1.3, cy, cx + bs * 2.4, cy);
        L(cx, cy - bs * 2.4, cx, cy - bs * 1.3);
        L(cx, cy + bs * 1.3, cx, cy + bs * 2.4);
      }
      const right = cx < p.ox + p.R * 0.3,
        tx = cx + (right ? bs * 1.6 : -bs * 1.6),
        tf = Math.max(6, s * 1.0);
      if (!locked)
        T(`S-01  ${fresh ? 'ECHO' : 'TRACK'}`, tx, cy - bs * 0.6, FB(tf, 800), col, right ? 'left' : 'right', 'middle');
      else if (lt - tLock > 8 / 24 || flip(lt, 24)) {
        const [x, y] = pos(qt),
          fs = Math.max(6, Math.min(s * 1.25, p.R / 9)),
          lines = [
            ['目標捕捉', 1.25],
            ['CONTACT LOCKED', 1],
            [`BRG ${brgOf(x, y).toFixed(1)}°  RNG ${Math.round(Math.hypot(x, y))} m`, 0.72],
          ],
          // the callout's width (as mbox measures it): on the other side of the contact, or pushed back inside the
          // panel, when it would run off its edge
          mw = Math.max(...lines.map(([t, z]) => MW(t, FX(t, fs * z, 700)))) + fs * 1.1,
          x0 = Pp.x + s * 0.5,
          x1 = Pp.x + Pp.w - s * 0.5;
        let al = right ? 'left' : 'right',
          bx = tx;
        if (right && tx + mw > x1) {
          if (cx - bs * 1.6 - mw >= x0) [al, bx] = ['right', cx - bs * 1.6];
          else bx = Math.max(x0, x1 - mw);
        } else if (!right && tx - mw < x0) {
          if (cx + bs * 1.6 + mw <= x1) [al, bx] = ['left', cx + bs * 1.6];
          else bx = Math.min(x1, x0 + mw);
        }
        mbox(lines, bx, clamp(cy - fs * 6.2, Pp.y + p.bh + s * 0.5, p.oy - fs * 6), fs, 'r', al);
      }
    }
    X.restore();
  }

  function clsDyn(g, lt, qt) {
    const { s, Cp } = g,
      k = stage(qt),
      R = crows(g),
      top = Cp.y + s * 2.3 + s * 0.4,
      bh = Cp.h * 0.34 - s * 0.4,
      fin = qt >= tLock - 0.2;
    // the verdict: giant in its box once only UNKNOWN is left
    if (k < 0) {
      const f = Math.min(
        bh * 0.42,
        fit('NO CONTACT', z => FB(z, 900), Cp.w - s * 3, 99, 0.86)
      );
      T('NO CONTACT', Cp.x + Cp.w / 2, top + bh / 2, FB(f, 900), A('a', 0.45), 'center', 'middle', 0.86);
    } else if (!fin) {
      const t = `CLASSIFYING  ${pad(k)}/${pad(nPing)}`,
        f = Math.min(
          bh * 0.34,
          fit(t, z => FB(z, 900), Cp.w - s * 4, 99, 0.86)
        );
      if (flip(lt, 3)) FR(Cp.x + s * 0.8, top + bh * 0.12, Cp.w - s * 1.6, bh * 0.76, A('b', 0.16));
      SR(
        Cp.x + s * 0.8 + 0.5,
        top + bh * 0.12 + 0.5,
        Cp.w - s * 1.6 - 1,
        bh * 0.76 - 1,
        A('b'),
        Math.max(1.5, s * 0.16)
      );
      T(t, Cp.x + Cp.w / 2, top + bh / 2, FB(f, 900), A('b'), 'center', 'middle', 0.86);
    } else if (lt - (tLock - 0.2) > 8 / 24 || flip(lt, 24)) {
      // 分類不能 on a line of its own, CLASS UNKNOWN as wide as the box under it
      const t = 'CLASS UNKNOWN',
        f = Math.min(
          bh * 0.5,
          fit(t, z => FB(z, 900), Cp.w - s * 3.4, 99, 0.82)
        ),
        jf = Math.min(bh * 0.27, s * 2.2);
      FR(Cp.x + s * 0.8, top + bh * 0.04, Cp.w - s * 1.6, bh * 0.92, A('r'));
      TS('分類不能', Cp.x + s * 1.7, top + bh * 0.06 + jf * 1.05, FM(jf), '#000', jf * 0.03, 'left', 'alphabetic');
      T(
        `STAGE ${pad(nPing)}/${pad(nPing)}  //  NO MATCH`,
        Cp.x + Cp.w - s * 1.7,
        top + bh * 0.06 + jf * 1.0,
        FB(jf * 0.55, 800),
        '#000',
        'right',
        'alphabetic',
        0.9
      );
      T(t, Cp.x + Cp.w / 2, top + bh * 0.9, FB(f, 900), '#000', 'center', 'alphabetic', 0.82);
    }
    if (k < 0) return;
    // the bars: hard steps at each stage; a scan highlight hops down the rows until the verdict
    const v = cls[Math.min(k, nPing)],
      scan = fin ? -1 : Math.floor(lt * 6) % CATS.length;
    R.forEach((r, i) => {
      const f = FB(r.f, 800),
        lw = r.w * 0.38,
        bx = r.x + lw + s * 0.4,
        bw = r.w - lw - s * 0.4 - MW('100%', f) - s * 0.6,
        sw = bw / 10,
        n = Math.round(v[i] * 10),
        col = A(i === 5 ? 'r' : i === scan ? 'w' : 'a');
      for (let j = 0; j < n; j++)
        FR(
          Math.round(bx + j * sw) + 1,
          Math.round(r.y + r.h * 0.22) + 1,
          Math.max(1, Math.round(sw - s * 0.25)) - 1,
          Math.round(r.h * 0.56) - 1,
          col
        );
      T(
        `${pad(n * 10, 3)}%`,
        r.x + r.w,
        r.y + r.h * 0.5,
        FT(r.f * 1.05),
        A(i === 5 ? 'r' : 'w', n ? 1 : 0.45),
        'right',
        'middle'
      );
    });
  }

  function readDyn(g, lt, qt) {
    const { s } = g,
      R = rrows(g),
      fx = fixed(qt),
      last = fx[fx.length - 1],
      locked = qt >= tLock,
      [x, y] = pos(qt),
      vf = r => FT(r.f * 1.1),
      put = (i, v, on, k = 'w') =>
        T(v, R[i].x + R[i].w, R[i].y + R[i].h * 0.52, vf(R[i]), A(on ? k : 'a', on ? 1 : 0.45), 'right', 'middle'),
      fresh = last && qt - last.t < 6 / 24 && flip(lt, 24);
    put(
      0,
      qt >= tBrg ? `${(brgOf(x, y) + (locked ? 0 : (hash(Math.floor(qt * RHZ)) - 0.5) * 0.6)).toFixed(1)}°` : '---.-°',
      qt >= tBrg,
      locked ? 'r' : 'w'
    );
    const rng = locked ? Math.hypot(x, y) : last ? last.r : 0;
    put(1, last ? `${Math.round(rng).toLocaleString('en-US')} m` : '----- m', !!last, fresh ? 'b' : locked ? 'r' : 'w');
    put(2, last ? `${(locked ? depth(qt) : last.z).toFixed(1)} m` : '--.- m', !!last, fresh ? 'b' : 'w');
    let spd = '--.- kt';
    if (fx.length >= 2) {
      const a = fx[fx.length - 2],
        b = fx[fx.length - 1];
      spd = `${((Math.hypot(b.x - a.x, b.y - a.y) / (b.t - a.t)) * 1.944 * 0.1).toFixed(1)} kt`;
    }
    put(3, spd, fx.length >= 2);
    const step = Math.floor(lt * RHZ);
    put(4, qt >= tDet ? `${fT(step).toFixed(2)} Hz` : '---.-- Hz', qt >= tDet, 'b');
    const snr = qt >= tDet ? -2 + str(step) * 24 + (hash(step * 1.3) - 0.5) * 1.5 : null;
    put(5, snr == null ? '-- dB' : `${snr >= 0 ? '+' : ''}${snr.toFixed(1)} dB`, snr != null);
    // the contact's depth on the gauge, from the first echo
    if (dgw(g) && last) {
      const d = dg(g),
        z = locked ? depth(qt) : last.z,
        zy = d.y0 + (z / floor) * (d.y1 - d.y0),
        col = A(locked ? 'r' : 'b');
      X.fillStyle = col;
      X.beginPath();
      X.moveTo(d.x + d.w * 0.15, zy);
      X.lineTo(d.x + d.w * 0.15 + s * 1.1, zy - s * 0.65);
      X.lineTo(d.x + d.w * 0.15 + s * 1.1, zy + s * 0.65);
      X.closePath();
      X.fill();
      X.strokeStyle = col;
      X.lineWidth = 1;
      L(d.x + d.w * 0.15 + s * 1.1, zy, d.x + d.w, zy);
    }
  }

  function logDyn(g, lt, qt) {
    const R = lrows(g),
      locked = qt >= tLock;
    R.forEach((r, i) => {
      const tp = pings[i];
      if (qt < tp) return; // the static layer shows the empty row
      const c = lcol(g, r),
        f = fixes[i],
        yc = r.y + r.h / 2,
        bh = r.h * 0.62,
        by = yc - bh / 2,
        echo = qt >= f.t,
        fresh = echo && qt - f.t < 6 / 24,
        vf = FT(r.f * 1.05);
      FR(r.x, by, c.nb, bh, A('a'));
      T(pad(i + 1), r.x + c.nb / 2, yc, FB(r.f, 900), '#000', 'center', 'middle');
      if (c.wide) T(tp.toFixed(1), c.tx, yc, vf, A('w', 0.9), 'left', 'middle');
      T(
        echo ? `${Math.round(f.r).toLocaleString('en-US')} m` : '----- m',
        c.rx,
        yc,
        vf,
        echo ? A(fresh ? 'b' : 'w') : A('a', 0.5),
        'right',
        'middle'
      );
      if (c.wide)
        T(
          echo ? `${brgOf(f.x, f.y).toFixed(1)}°` : '---.-°',
          c.bx,
          yc,
          vf,
          echo ? A('w') : A('a', 0.5),
          'right',
          'middle'
        );
      // the state: TX swapping solid ↔ outline while the ring is out, then ECHO (white for six frames), and LOCK on
      // the last one once the contact is locked
      const [word, k, solid] =
        locked && i === nPing - 1
          ? ['LOCK', 'r', true]
          : echo
            ? ['ECHO', fresh && flip(lt, 24) ? 'w' : 'b', true]
            : ['TX', 'w', flip(lt, 12)];
      FR(c.sx, by, c.sw, bh, solid ? A(k) : '#000');
      if (!solid) SR(c.sx + 0.5, by + 0.5, c.sw - 1, bh - 1, A(k), Math.max(1, g.s * 0.14));
      T(
        word,
        c.sx + c.sw / 2,
        yc,
        FB(
          Math.min(
            r.f,
            fit('ECHO', z => FB(z, 900), c.sw * 0.78, 99)
          ),
          900
        ),
        solid ? '#000' : A(k),
        'center',
        'middle'
      );
    });
  }

  // the state the ribbon shows: [English, Japanese, colour, when it began, 0 steady | 1 event | 2 the lock]
  function status(qt) {
    if (qt >= tLock) return ['CONTACT LOCKED', '目標捕捉', 'r', tLock, 2];
    const i = pings.findIndex(tp => qt >= tp && qt < tp + 0.4);
    if (i >= 0) return [`ACTIVE PING ${pad(i + 1)}`, '探信', 'w', pings[i], 1];
    if (fixed(qt).length) return ['TRACKING', '追尾中', 'a', 0, 0];
    if (qt >= tBrg) return ['BEARING ONLY', '方位のみ', 'a', 0, 0];
    if (qt >= tDet) return ['TONAL DETECTED', '周波数検出', 'b', tDet, 1];
    return ['LISTENING', '聴音中', 'a', 0, 0];
  }
  // the ribbon's state cell: black and outlined while steady; an event lights it, swapping solid ↔ outline at
  // 2.5 Hz while it lasts; the lock swaps for 1.2 s, then holds solid red
  function ribbon(g, qt) {
    const { M } = rib(g),
      { s } = g,
      [e, j, k, t0, ev] = status(qt),
      d = qt - t0,
      solid = ev === 2 ? d > 1.2 || flip(d, 5) : ev === 1 ? flip(d, 5) : false,
      c = solid ? '#000' : A(k),
      lw = Math.max(1.5, s * 0.2);
    FR(M.x, M.y, M.w, M.h, solid ? A(k) : '#000');
    SR(M.x + lw / 2, M.y + lw / 2, M.w - lw, M.h - lw, A(k), lw);
    // STATUS 状態 at the left end, then the state centred in the rest
    const tw = Math.min(M.w * 0.16, M.h * 1.6),
      rest = M.w - tw - s * 1.2;
    FR(M.x + lw * 2, M.y + lw * 2, tw, M.h - lw * 4, solid ? '#000' : A(k));
    TI(
      'STATUS',
      M.x + lw * 2 + tw / 2,
      M.y + M.h * 0.38,
      FB(
        Math.min(
          M.h * 0.24,
          fit('STATUS', z => FB(z, 900), tw * 0.8, 99)
        ),
        900
      ),
      solid ? A(k) : '#000',
      'center',
      'middle'
    );
    TI(
      '状態',
      M.x + lw * 2 + tw / 2,
      M.y + M.h * 0.7,
      FM(
        Math.min(
          M.h * 0.26,
          fit('状態', z => FM(z), tw * 0.6, 99)
        )
      ),
      solid ? A(k) : '#000',
      'center',
      'middle'
    );
    const ef = FB(
        Math.min(
          M.h * 0.56,
          fit(e, z => FB(z, 900), rest * 0.66, 99, 0.88)
        ),
        900
      ),
      jf = FM(
        Math.min(
          M.h * 0.5,
          fit(j, z => FM(z), rest * 0.26, 99)
        )
      ),
      ew = MW(e, ef) * 0.88,
      jw = MW(j, jf),
      x0 = M.x + tw + s * 1.2 + (rest - ew - jw - s * 1.6) / 2;
    TI(e, x0, M.y + M.h * 0.54, ef, c, 'left', 'middle', 0.88);
    TI(j, x0 + ew + s * 1.6, M.y + M.h * 0.55, jf, c, 'left', 'middle');
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const g = geo(),
        step = Math.floor(lt * RHZ),
        qt = step / RHZ;
      FR(0, 0, W, H, '#000');
      putLayer(layer(g));
      once('in', true, () => sfx('stat'));
      once('ch' + Math.floor(lt / 1.8), lt > 0.5, () => chatS('chatter'));
      once('det', qt >= tDet, () => sfx('blip', 2600));
      once('brg', qt >= tBrg, () => sfx('relay'));
      pings.forEach((tp, i) => once('p' + i, qt >= tp, () => sfx('relay')));
      fixes.forEach((f, i) => once('f' + i, qt >= f.t, () => sfx('blip', 2000 + i * 200)));
      once('lock', qt >= tLock, () => sfx('lock'));
      wfDyn(g, lt, step, qt);
      ppiDyn(g, lt, qt);
      logDyn(g, lt, qt);
      clsDyn(g, lt, qt);
      readDyn(g, lt, qt);
      ribbon(g, qt);
      const { s, m } = g,
        foot = `MAGI ACOUSTIC NET // ARRAY ${arr} // FFT ${NB * 2} // ${BHZ.toFixed(2)} Hz/BIN // PING ${pad(pings.filter(tp => qt >= tp).length)}/${pad(nPing)} // LINE ${pad(step, 4)}`;
      // under the ruler at the foot, centred on the triptych
      T(
        foot,
        W / 2,
        g.bot + s * 1.55,
        FT(Math.min(s * 0.95, fit(foot, FT, W - m * 2, 99))),
        A('a', 0.75),
        'center',
        'top'
      );
    },
  });
});
