import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, flip, hash, mkOnce, n1, n2, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit } from '../core/type.js';
import { FR, L, SR, flickered, lbox, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Blast radius (被害予測). Not in the reference videos: an original screen in the monitors' vocabulary, an estimate
   of what an N² weapon would do to the ground around ground zero. An invented hilly relief map (flat cel height
   bands, contours, a river, roads, settlements, spot heights; not Tokyo-3) under a km grid centred on ground zero.
   The arc: the ground-zero marker drops in; the yield readout rolls and settles on a first estimate; the damage
   rings step out one after another on twos (TOTAL, SEVERE, MODERATE, LIGHT, then the dashed thermal radius), each
   labelled with its radius as it lands, and the evacuation zone's hatching comes in a quadrant at a time; then the
   yield is revised upward and every ring jumps out to its new radius (two-cel flicker between old and new). After
   that a shock front sweeps out from ground zero on twos, again and again, with its radius, arrival time and Mach
   number, and the EVACUATE / 総員退避 plate swaps outlined ↔ filled at 2 a second (on 8 anime frames, off 4),
   under the photosensitive limit. The countdown to detonation runs the whole time and never reaches zero.
   The map is drawn once per size into an offscreen canvas; rings, labels and readouts are drawn each frame. */
const DUR = 13,
  T_GZ = 0.35, // ground zero marker drops in
  T_Y = 0.7, // yield readout starts rolling
  T_R0 = 1.2, // first ring
  RING_DT = 0.6, // between rings
  GROW = 0.5, // a ring's growth, on twos
  T_REV = 6.2, // yield revised
  T_SHOCK = 7, // shock-front sweeps start
  SWEEP = 1.9,
  SWEEP_GAP = 0.7,
  T_EVAC = 7.4; // EVACUATE plate

// the zones: name, Japanese, overpressure, radius coefficient (km per Mt^⅓), colour key
const ZONES = [
  ['TOTAL', '全壊', '140 kPa', 0.95, 'r'],
  ['SEVERE', '大破', '70 kPa', 1.6, 'r'],
  ['MODERATE', '中破', '35 kPa', 2.45, 'a'],
  ['LIGHT', '小破', '7 kPa', 4.3, 'b'],
];
const WEAPONS = [
  ['N²爆雷', 'N² MINE'],
  ['N²爆弾', 'N² BOMB'],
  ['N²弾頭', 'N² WARHEAD'],
  ['N²地雷', 'N² GROUND MINE'],
];

EV('blast', { tv: 1.2, eoe: 1.4, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    Yf = rr(14, 60), // the revised (final) yield, Mt
    Y1 = Yf * rr(0.5, 0.72), // first estimate
    wp = pick(WEAPONS),
    hob = ri(9, 26) * 100, // height of burst, m
    gzx = rr(0.42, 0.58), // ground zero in the map panel
    gzy = rr(0.45, 0.6),
    sd = rr(0, 90),
    a0 = rr(0, TAU), // the angle the ring labels start at
    T0 = rr(95, 420), // seconds to detonation at the start of the showing
    sector = `${String.fromCharCode(65 + ri(0, 7))}-${pad(ri(2, 31))}`,
    gzRef = [ri(10, 89), ri(10, 89)],
    // roads and the river: random walks across the map (normalised coordinates), made once
    walk = (y0, wob, ang) => {
      const p = [];
      let x = -0.1,
        y = y0;
      const ph = rr(0, 50);
      for (let i = 0; i <= 60; i++) {
        p.push([x, y]);
        x += 1.2 / 60;
        y += n1(ph + i * 0.11) * wob + Math.tan(ang) * (1.2 / 60);
      }
      return p;
    },
    river = { pts: walk(rr(0.15, 0.85), 0.022, rr(-0.35, 0.35)), vert: chance(0.5) },
    roads = Array.from({ length: ri(2, 3) }, () => ({ pts: walk(rr(0.1, 0.9), 0.012, rr(-0.5, 0.5)), vert: chance(0.5) })),
    towns = Array.from({ length: ri(3, 5) }, (_, i) => ({
      x: rr(0.12, 0.88),
      y: rr(0.15, 0.85),
      n: ri(9, 22),
      name: String.fromCharCode(65 + i),
      seed: rr(0, 99),
    })),
    cache = {};
  const rad = (k, Y) => ZONES[k][3] * Math.cbrt(Y),
    thermal = Y => 2.9 * Y ** 0.4,
    evac = Y => rad(3, Y) * 1.3,
    fireball = Y => 0.62 * Y ** 0.4;

  /* ---------- layout ---------- */
  function geo() {
    const land = W >= H * 1.15,
      s = (land ? Math.min(W, H * 1.6) : Math.min(W * 1.45, H)) / 100,
      m = s * 1.6,
      hh = s * 7.4,
      top = m + hh,
      bot = H - m - s * 2.6;
    let Mp, Cp;
    if (land) {
      const mw = Math.min((W - m * 3) * 0.64, (bot - top) * 1.25);
      Mp = { x: m, y: top, w: mw, h: bot - top };
      Cp = { x: m * 2 + mw, y: top, w: W - mw - m * 3, h: bot - top };
    } else {
      const av = bot - top - m;
      Mp = { x: m, y: top, w: W - m * 2, h: av * 0.56 };
      Cp = { x: m, y: top + av * 0.56 + m, w: W - m * 2, h: av * 0.44 };
    }
    const bh = s * 2.3,
      // the map area inside the panel, ground zero, and the scale: the final evacuation radius fills 46 % of it
      mx = Mp.x + 1,
      my = Mp.y + bh,
      mw = Mp.w - 2,
      mh = Mp.h - bh - 1,
      gx = mx + mw * gzx,
      gy = my + mh * gzy,
      kpx = (Math.min(mw, mh) * 0.46) / evac(Yf); // px per km
    return { land, s, m, hh, top, bot, Mp, Cp, bh, mx, my, mw, mh, gx, gy, kpx };
  }
  // the right-hand column's blocks
  function blocks(g) {
    const { m, Cp, land } = g;
    if (land) {
      const h = Cp.h - m * 3,
        y1 = Cp.y,
        h1 = h * 0.24,
        y2 = y1 + h1 + m,
        h2 = h * 0.36,
        y3 = y2 + h2 + m,
        h3 = h * 0.23,
        y4 = y3 + h3 + m;
      return {
        yld: { x: Cp.x, y: y1, w: Cp.w, h: h1 },
        tab: { x: Cp.x, y: y2, w: Cp.w, h: h2 },
        shk: { x: Cp.x, y: y3, w: Cp.w, h: h3 },
        evc: { x: Cp.x, y: y4, w: Cp.w, h: Cp.y + Cp.h - y4 },
      };
    }
    const cw = (Cp.w - m) / 2,
      h1 = (Cp.h - m * 2) * 0.36,
      y2 = Cp.y + h1 + m,
      h2 = (Cp.h - m * 2) * 0.4,
      y3 = y2 + h2 + m;
    return {
      yld: { x: Cp.x, y: Cp.y, w: cw, h: h1 },
      shk: { x: Cp.x + cw + m, y: Cp.y, w: cw, h: h1 },
      tab: { x: Cp.x, y: y2, w: Cp.w, h: h2 },
      evc: { x: Cp.x, y: y3, w: Cp.w, h: Cp.y + Cp.h - y3 },
    };
  }

  /* ---------- the static layer ---------- */
  function layer(g) {
    const c = X.canvas,
      // the web fonts may still be loading on the first frames: build again once they are in
      key = `${c.width}x${c.height}/${W}x${H}/${E.id}/${document.fonts ? document.fonts.status : ''}`;
    if (cache.k !== key) {
      const o = cache.c || document.createElement('canvas');
      o.width = c.width;
      o.height = c.height;
      const ctx = o.getContext('2d'),
        back = retarget(ctx, W, H);
      try {
        ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        header(g);
        mapStatic(g);
        colStatic(g);
        const fy = g.bot + g.s * 1.3;
        X.strokeStyle = A('a', 0.55);
        X.lineWidth = 1;
        L(g.m, fy, W - g.m, fy);
        for (let i = 0; i <= 80; i++) {
          const x = g.m + ((W - g.m * 2) * i) / 80;
          L(x, fy, x, fy - g.s * (i % 10 ? 0.35 : 0.8));
        }
      } finally {
        back();
      }
      cache.c = o;
      cache.k = key;
    }
    return cache.c;
  }
  function header(g) {
    const { s, m, hh } = g,
      jf = hh * 0.78;
    TS('被害予測', m, m + jf * 0.92, FM(jf), A('a'), jf * 0.03, 'left', 'alphabetic', 0.94);
    const x1 = m + MW('被害予測', FM(jf)) * 0.94 + s * 1.6,
      room = Math.max(10, W - x1 - m - cdW(g) - s * 1.5),
      ef = fit('BLAST DAMAGE ESTIMATE', z => FB(z, 900), room, hh * 0.46, 0.9);
    T('BLAST DAMAGE ESTIMATE', x1, m + hh * 0.46, FB(ef, 900), A('a'), 'left', 'alphabetic', 0.9);
    FR(x1, m + hh * 0.56, Math.min(room, s * 60), Math.max(1.5, s * 0.22), A('a'));
    const sub = `${wp[1]}  //  AIRBURST HOB ${fmt(hob, 0)} m  //  TARGET AREA ${sector}  //  ${wp[0]}`;
    T(sub, x1, m + hh * 0.82, FC(Math.min(s * 1.5, fit(sub, z => FC(z, 700), room, 99)), 700), A('a', 0.85));
  }
  // the countdown block at the top right: its width and font sizes
  function cdW(g) {
    return Math.min(g.s * 24, W * 0.3);
  }
  function bar(r, title, jp, s, k = 'a') {
    const bh = s * 2.3;
    FR(r.x, r.y, r.w, bh, A(k));
    const f = FB(bh * 0.62, 900),
      jw = MW(jp, FM(bh * 0.7));
    T(title, r.x + s * 0.7, r.y + bh * 0.54, f, '#000', 'left', 'middle', Math.min(0.92, (r.w - jw - s * 2.2) / Math.max(1, MW(title, f))));
    TS(jp, r.x + r.w - s * 0.7, r.y + bh * 0.56, FM(bh * 0.7), '#000', bh * 0.02, 'right', 'middle');
    SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, A(k, 0.7), Math.max(1, s * 0.12));
    return bh;
  }
  function iso(F, gx, gy, lv, tx, ty) {
    X.beginPath();
    for (let j = 0; j < gy; j++)
      for (let i = 0; i < gx; i++) {
        const a = F[j * (gx + 1) + i] - lv,
          b = F[j * (gx + 1) + i + 1] - lv,
          c = F[(j + 1) * (gx + 1) + i + 1] - lv,
          d = F[(j + 1) * (gx + 1) + i] - lv,
          m = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
        if (m === 0 || m === 15) continue;
        const f = (p, r) => p / (p - r),
          Tp = [tx(i + f(a, b)), ty(j)],
          Rp = [tx(i + 1), ty(j + f(b, c))],
          Bp = [tx(i + f(d, c)), ty(j + 1)],
          Lq = [tx(i), ty(j + f(a, d))],
          sg = (p, r) => {
            X.moveTo(p[0], p[1]);
            X.lineTo(r[0], r[1]);
          };
        if (m === 1 || m === 14) sg(Lq, Bp);
        else if (m === 2 || m === 13) sg(Bp, Rp);
        else if (m === 3 || m === 12) sg(Lq, Rp);
        else if (m === 4 || m === 11) sg(Tp, Rp);
        else if (m === 6 || m === 9) sg(Tp, Bp);
        else if (m === 7 || m === 8) sg(Lq, Tp);
        else if (m === 5) (sg(Lq, Tp), sg(Bp, Rp));
        else (sg(Lq, Bp), sg(Tp, Rp));
      }
    X.stroke();
  }
  const NB = 7; // height bands
  function mapStatic(g) {
    const { s, Mp, mx, my, mw, mh, gx: GX, gy: GY, kpx } = g;
    bar(Mp, 'RELIEF MAP  //  GROUND ZERO', '爆心地図', s);
    X.save();
    X.beginPath();
    X.rect(mx, my, mw, mh);
    X.clip();
    // the heightfield: rolling fbm hills with sharp ridges, normalised to 0..1
    const nx = 150,
      cs = mw / nx,
      ny = Math.max(4, Math.ceil(mh / cs)),
      F = new Float32Array((nx + 1) * (ny + 1)),
      nm = Math.min(mw, mh) / 1.6;
    let lo = 1e9,
      hi = -1e9;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = (i * cs) / nm,
          y = (j * cs) / nm,
          v = fbm(x * 1.3 + sd, y * 1.3 - sd) * 0.7 + (1 - Math.abs(n2(x * 2.6 + sd * 2, y * 2.6 + 7))) * 0.42;
        F[j * (nx + 1) + i] = v;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    for (let n = 0; n < F.length; n++) F[n] = (F[n] - lo) / (hi - lo || 1);
    // flat cel bands, per pixel from the bilinear field so the band edges sit on the contours
    const k = Math.min(1, 800 / mw),
      iw = Math.max(2, Math.round(mw * k)),
      ih = Math.max(2, Math.round(mh * k)),
      im = new ImageData(iw, ih),
      ca = hexRGB(E.a),
      cc = hexRGB(E.c),
      BA = [0.03, 0.06, 0.09, 0.13, 0.17, 0.22, 0.28];
    for (let y = 0; y < ih; y++) {
      const fy = y / k / cs,
        j = Math.min(ny - 1, fy | 0),
        ty = fy - j;
      for (let x = 0; x < iw; x++) {
        const fx = x / k / cs,
          i = Math.min(nx - 1, fx | 0),
          tx = fx - i,
          n = j * (nx + 1) + i,
          v = (F[n] * (1 - tx) + F[n + 1] * tx) * (1 - ty) + (F[n + nx + 1] * (1 - tx) + F[n + nx + 2] * tx) * ty,
          o = (y * iw + x) * 4;
        if (v < 0.1) {
          // a lake in the lowest ground
          im.data[o] = cc[0];
          im.data[o + 1] = cc[1];
          im.data[o + 2] = cc[2];
          im.data[o + 3] = 0.2 * 255;
        } else {
          im.data[o] = ca[0];
          im.data[o + 1] = ca[1];
          im.data[o + 2] = ca[2];
          im.data[o + 3] = BA[Math.min(NB - 1, Math.floor(v * NB))] * 255;
        }
      }
    }
    const tc = document.createElement('canvas');
    tc.width = iw;
    tc.height = ih;
    tc.getContext('2d').putImageData(im, 0, 0);
    X.drawImage(tc, mx, my, mw, mh);
    const tx = i => mx + i * cs,
      ty = j => my + j * cs;
    X.lineWidth = 1;
    for (let q = 1; q < 21; q++) {
      const idx = q % 3 === 0;
      X.strokeStyle = A('a', idx ? 0.55 : 0.25);
      X.lineWidth = idx ? Math.max(1, s * 0.12) : 1;
      iso(F, nx, ny, q / 21, tx, ty);
    }
    X.strokeStyle = A('c', 0.9);
    X.lineWidth = Math.max(1.2, s * 0.15);
    iso(F, nx, ny, 0.1, tx, ty);
    // the river, roads and settlements
    const P = (p, vert) => (vert ? [mx + p[1] * mw, my + p[0] * mh] : [mx + p[0] * mw, my + p[1] * mh]),
      line = (o, col, lw) => {
        X.strokeStyle = col;
        X.lineWidth = lw;
        X.beginPath();
        o.pts.forEach((p, i) => (i ? X.lineTo(...P(p, o.vert)) : X.moveTo(...P(p, o.vert))));
        X.stroke();
      };
    X.lineJoin = X.lineCap = 'round';
    line(river, A('c', 0.9), Math.max(1.5, s * 0.3));
    for (const r of roads) {
      line(r, A('w', 0.55), Math.max(2.5, s * 0.42));
      line(r, '#000', Math.max(1, s * 0.18));
    }
    for (const t of towns) {
      const cx = mx + t.x * mw,
        cy = my + t.y * mh,
        b = Math.max(2, s * 0.5);
      X.fillStyle = A('a', 0.75);
      for (let i = 0; i < t.n; i++) {
        const a = hash(t.seed + i) * TAU,
          d = Math.sqrt(hash(t.seed + i * 1.7)) * s * 3.2;
        X.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, b * (0.7 + hash(i + t.seed) * 0.8), b);
      }
      T(`集落${t.name}`, cx + s * 3.8, cy - s * 0.9, FM(s * 1.05, 700), A('w', 0.8), 'left', 'middle');
      T(`SETTLEMENT ${t.name}`, cx + s * 3.8, cy + s * 0.5, FC(s * 0.9, 600), A('w', 0.6), 'left', 'middle');
    }
    // spot heights on the highest ground of a few patches
    for (let p = 0; p < 6; p++) {
      const i0 = Math.floor(hash(sd + p * 3.1) * nx * 0.8),
        j0 = Math.floor(hash(sd + p * 5.7) * ny * 0.8);
      let bi = i0,
        bj = j0,
        bv = -1;
      for (let j = j0; j < Math.min(ny, j0 + ny * 0.2); j++)
        for (let i = i0; i < Math.min(nx, i0 + nx * 0.2); i++)
          if (F[j * (nx + 1) + i] > bv) ((bv = F[j * (nx + 1) + i]), (bi = i), (bj = j));
      if (bv < 0.55) continue;
      const x = tx(bi),
        y = ty(bj),
        r = s * 0.55;
      X.fillStyle = A('w', 0.85);
      X.beginPath();
      X.moveTo(x, y - r);
      X.lineTo(x + r * 0.85, y + r * 0.6);
      X.lineTo(x - r * 0.85, y + r * 0.6);
      X.closePath();
      X.fill();
      T(`${Math.round(180 + bv * 1100)}`, x + r * 1.3, y, FT(s * 0.95), A('w', 0.8), 'left', 'middle');
    }
    // km grid centred on ground zero
    const step = 5,
      n0 = Math.ceil(Math.max(mw, mh) / (step * kpx)) + 1;
    X.strokeStyle = A('w', 0.16);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = -n0; i <= n0; i++) {
      const x = Math.round(GX + i * step * kpx) + 0.5,
        y = Math.round(GY + i * step * kpx) + 0.5;
      X.moveTo(x, my);
      X.lineTo(x, my + mh);
      X.moveTo(mx, y);
      X.lineTo(mx + mw, y);
    }
    X.stroke();
    const lf = FT(s * 0.95);
    for (let i = -n0; i <= n0; i++) {
      if (!i) continue;
      const x = GX + i * step * kpx,
        y = GY + i * step * kpx;
      if (x > mx + s * 2 && x < mx + mw - s * 2)
        T(`${i < 0 ? 'W' : 'E'}${Math.abs(i * step)}`, x + s * 0.3, my + mh - s * 0.4, lf, A('w', 0.7), 'left', 'bottom');
      if (y > my + s * 2 && y < my + mh - s * 1.5)
        T(`${i < 0 ? 'N' : 'S'}${Math.abs(i * step)}`, mx + s * 0.4, y - s * 0.25, lf, A('w', 0.7), 'left', 'bottom');
    }
    // scale bar and north arrow, top right
    const kb = 10 * kpx,
      sx = mx + mw - s * 1.2 - kb,
      sy = my + s * 1.8;
    FR(sx, sy, kb / 2, s * 0.4, A('w', 0.85));
    SR(sx + kb / 2, sy, kb / 2, s * 0.4, A('w', 0.85), 1);
    T('0', sx, sy - s * 0.3, FT(s * 0.9), A('w', 0.8), 'center', 'bottom');
    T('10km', sx + kb, sy - s * 0.3, FT(s * 0.9), A('w', 0.8), 'center', 'bottom');
    const ax = mx + mw - s * 2.2,
      ay = sy + s * 2.6;
    X.fillStyle = A('w', 0.85);
    X.beginPath();
    X.moveTo(ax, ay);
    X.lineTo(ax + s * 0.7, ay + s * 2);
    X.lineTo(ax, ay + s * 1.5);
    X.closePath();
    X.fill();
    X.strokeStyle = A('w', 0.85);
    X.beginPath();
    X.moveTo(ax, ay);
    X.lineTo(ax - s * 0.7, ay + s * 2);
    X.lineTo(ax, ay + s * 1.5);
    X.stroke();
    T('N', ax, ay + s * 3.4, FB(s * 1.1, 900), A('w', 0.85), 'center', 'middle');
    X.restore();
  }
  // the right column's frames and fixed labels
  function colStatic(g) {
    const { s } = g,
      b = blocks(g);
    let bh = bar(b.yld, 'ESTIMATED YIELD', '推定出力', s);
    T(wp[1], b.yld.x + s * 0.9, b.yld.y + bh + s * 1.4, FB(s * 1.3, 900), A('a'), 'left', 'middle', 0.9);
    TS(wp[0], b.yld.x + b.yld.w - s * 0.9, b.yld.y + bh + s * 1.4, FM(s * 1.25), A('a'), 0.3, 'right', 'middle');
    bh = bar(b.tab, 'DAMAGE ZONES', '被害区分', s);
    const tr = tabRows(g, b.tab, bh);
    T('ZONE', tr.cx[0], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'left', 'middle');
    T('OVERPRESSURE', tr.cx[1], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'right', 'middle');
    T('RADIUS', tr.cx[2], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'right', 'middle');
    TAB.forEach((r, i) => {
      const y = tr.y0 + tr.rh * (i + 0.5);
      FR(tr.cx[0], y - tr.f * 0.35, tr.f * 0.7, tr.f * 0.7, A(r[3]));
      T(r[0], tr.cx[0] + tr.f * 1.1, y, FB(tr.f, 800), A('a', 0.95), 'left', 'middle', 0.9);
      if (tr.jp)
        TS(r[1], tr.cx[0] + tr.nw, y, FM(tr.f * 0.85), A('a', 0.7), 0.3, 'left', 'middle');
      X.strokeStyle = A('a', 0.22);
      X.lineWidth = 1;
      L(tr.cx[0], y + tr.rh * 0.5, tr.cx[2], y + tr.rh * 0.5);
    });
    bh = bar(b.shk, 'SHOCK FRONT', '衝撃波面', s);
    shkRows(g, b.shk, bh).forEach(r => {
      T(r.en, r.x, r.y, FB(r.f, 800), A('a', 0.95), 'left', 'middle', 0.9);
    });
  }
  // the zone table: the four rings, the thermal radius and the evacuation line
  const TAB = [...ZONES.map(z => [z[0], z[1], z[2], z[4]]), ['THERMAL', '熱線', '3RD DEG', 'w'], ['EVAC LINE', '避難', '—', 'b']];
  function tabRows(g, r, bh) {
    const { s } = g,
      y0 = r.y + bh + s * 2,
      rh = (r.h - bh - s * 2.4) / TAB.length,
      f = Math.min(rh * 0.6, s * 1.4, r.w / 20),
      x0 = r.x + s * 0.9,
      x2 = r.x + r.w - s * 0.9,
      x1 = x0 + (x2 - x0) * 0.72,
      nw = Math.max(...TAB.map(r => MW(r[0], FB(f, 800)))) * 0.9 + f * 1.1 + s * 0.5,
      jp = x1 - x0 - MW('140 kPa', FT(f * 1.05)) - s > nw + f * 2;
    return { y0, rh, f, cx: [x0, x1, x2], jp, nw };
  }
  function shkRows(g, r, bh) {
    const { s } = g,
      ls = ['RADIUS', 'ARRIVAL', 'VELOCITY'],
      rh = (r.h - bh - s * 0.8) / ls.length,
      f = Math.min(rh * 0.55, s * 1.4, r.w / 12);
    return ls.map((en, i) => ({ en, x: r.x + s * 0.9, y: r.y + bh + s * 0.4 + rh * (i + 0.5), w: r.w - s * 1.8, f }));
  }

  // the evacuation hatching as a repeating tile (45° stripes tile seamlessly in a square of one period)
  function hatch(g) {
    const k = X.canvas.width / W,
      sw = Math.max(2, g.s * 0.32),
      key = `${k}/${sw}/${E.id}`;
    if (cache.hk !== key) {
      const p = Math.max(2, Math.round(sw * 2 * k)),
        t = document.createElement('canvas');
      t.width = t.height = p;
      const back = retarget(t.getContext('2d'), p, p);
      try {
        stripes(0, 0, p, p, A('b', 0.32), p / 2);
      } finally {
        back();
      }
      cache.hp = X.createPattern(t, 'repeat');
      cache.hp.setTransform(new DOMMatrix().scale(1 / k));
      cache.hk = key;
    }
    return cache.hp;
  }

  /* ---------- per frame ---------- */
  return flickered({
    dur: DUR,
    draw(lt) {
      const g = geo(),
        { s, mx, my, mw, mh, gx, gy, kpx } = g,
        b = blocks(g);
      X.drawImage(layer(g), 0, 0, W, H);
      once('in', true, () => sfx('stat'));
      once('gz', lt >= T_GZ, () => sfx('lock'));
      once('rev', lt >= T_REV, () => sfx('relay'));
      once('ev', lt >= T_EVAC, () => sfx('klaxon'));
      if (lt >= T_Y && lt < T_R0) chatS('chatter');
      for (let k = 0; k < 6; k++) once('r' + k, lt >= T_R0 + k * RING_DT + GROW, () => sfx('blip', 1500 + k * 220));
      if (lt >= T_EVAC + 0.5) once('tk' + Math.floor(lt), true, () => chatS('tick'));

      // the yield as known now: rolling digits, the first estimate, the revision
      const rev = lt >= T_REV,
        flick = rev && lt < T_REV + 0.5, // new ↔ old ↔ new, two-cel, 4 anime frames each (3 a second at most)
        showNew = rev && (!flick || flip(lt - T_REV, 6)),
        Y = showNew ? Yf : Y1,
        rolling = (lt >= T_Y && lt < T_R0 - 0.1) || (rev && lt < T_REV + 0.3),
        af = Math.floor(lt * 24);

      /* --- the map --- */
      X.save();
      X.beginPath();
      X.rect(mx, my, mw, mh);
      X.clip();
      const ringT = k => T_R0 + k * RING_DT, // when ring k (0..3 zones, 4 thermal, 5 evacuation) starts
        grown = (k, R) => {
          const t = lt - ringT(k);
          if (t < 0) return 0;
          const p = Math.min(1, quant(t, 12) / GROW);
          return R * (1 - (1 - p) ** 2);
        };
      // evacuation zone: hatching between LIGHT and the evacuation line, a quadrant at a time
      const tE = ringT(5);
      if (lt >= tE) {
        const q = Math.min(4, Math.floor((lt - tE) * 12) + 1),
          r0 = rad(3, Y) * kpx,
          r1 = evac(Y) * kpx;
        // one pattern fill of the annulus (or the quadrants of it shown so far): stripes drawn through an annulus
        // clip cost ~40 ms a frame
        const q0 = -Math.PI / 2,
          q1 = q0 + (q * Math.PI) / 2;
        X.fillStyle = hatch(g);
        X.beginPath();
        if (q < 4) {
          X.arc(gx, gy, r1, q0, q1);
          X.arc(gx, gy, r0, q1, q0, true);
          X.closePath();
        } else {
          X.arc(gx, gy, r1, 0, TAU);
          X.arc(gx, gy, r0, 0, TAU, true);
        }
        X.fill();
        X.strokeStyle = A('b', 0.9);
        X.lineWidth = Math.max(1.5, s * 0.18);
        X.setLineDash([s * 1.2, s * 0.5]);
        X.beginPath();
        X.arc(gx, gy, r1, -Math.PI / 2, -Math.PI / 2 + (q * Math.PI) / 2);
        X.stroke();
        X.setLineDash([]);
      }
      // thermal radius: dashed
      const rT = grown(4, thermal(Y) * kpx);
      if (rT > 0) {
        X.strokeStyle = A('w', 0.85);
        X.lineWidth = Math.max(1.5, s * 0.2);
        X.setLineDash([s * 0.5, s * 0.5]);
        X.beginPath();
        X.arc(gx, gy, rT, 0, TAU);
        X.stroke();
        X.setLineDash([]);
      }
      // the damage rings, outermost first so TOTAL's fill sits on top
      for (let k = 3; k >= 0; k--) {
        const r = grown(k, rad(k, Y) * kpx);
        if (r <= 0) continue;
        const col = ZONES[k][4];
        if (k === 0) {
          X.fillStyle = A('r', 0.55);
          X.beginPath();
          X.arc(gx, gy, r, 0, TAU);
          X.fill();
        } else if (k === 1) {
          X.fillStyle = A('r', 0.14);
          X.beginPath();
          X.arc(gx, gy, r, 0, TAU);
          X.arc(gx, gy, rad(0, Y) * kpx, 0, TAU, true);
          X.fill();
        }
        X.strokeStyle = A(col);
        X.lineWidth = Math.max(2, s * (k ? 0.32 : 0.25));
        X.beginPath();
        X.arc(gx, gy, r, 0, TAU);
        X.stroke();
      }
      // the shock front: a thick ring sweeping out from ground zero on twos, again and again
      let front = null;
      if (lt >= T_SHOCK) {
        const c = (lt - T_SHOCK) % (SWEEP + SWEEP_GAP),
          p = quant(c, 12) / SWEEP;
        if (p <= 1) {
          front = evac(Yf) * Math.pow(p, 0.75);
          const r = front * kpx;
          X.strokeStyle = A('w');
          X.lineWidth = Math.max(3, s * 0.5);
          X.beginPath();
          X.arc(gx, gy, r, 0, TAU);
          X.stroke();
          X.strokeStyle = A('w', 0.4);
          X.lineWidth = Math.max(1, s * 0.15);
          X.beginPath();
          X.arc(gx, gy, Math.max(0, r - s * 1.2), 0, TAU);
          X.stroke();
        }
      }
      // ground zero: crosshair across the map, marker and tag
      if (lt >= T_GZ) {
        const on = lt - T_GZ > 0.5 || flip(lt - T_GZ, 12);
        X.strokeStyle = A('r', 0.6);
        X.lineWidth = 1;
        L(mx, gy, mx + mw, gy);
        L(gx, my, gx, my + mh);
        if (on) {
          const r = s * 0.9;
          X.fillStyle = A('r');
          X.beginPath();
          X.moveTo(gx, gy - r);
          X.lineTo(gx + r, gy);
          X.lineTo(gx, gy + r);
          X.lineTo(gx - r, gy);
          X.closePath();
          X.fill();
          X.strokeStyle = A('w');
          X.lineWidth = Math.max(1.5, s * 0.16);
          X.beginPath();
          X.arc(gx, gy, r * 1.8, 0, TAU);
          X.stroke();
        }
      }
      // ring labels: each on its ring at its own angle, once the ring has landed
      const LB = [...ZONES.map((z, k) => [k, z[0], rad(k, Y), z[4]]), [4, 'THERMAL', thermal(Y), 'w'], [5, 'EVAC', evac(Y), 'b']];
      LB.forEach(([k, nm, km], i) => {
        if (lt < ringT(k) + GROW) return;
        const a = a0 + (i * TAU) / 6,
          r = km * kpx,
          px = gx + Math.cos(a) * r,
          py = gy + Math.sin(a) * r,
          col = LB[i][3],
          fs = s * 1.05,
          lab = `${nm} ${km.toFixed(1)}km`,
          lw = MW(lab, FC(fs, 700)) + fs * 0.9,
          right = Math.cos(a) >= 0,
          bx = right ? clamp(px + s * 0.6, mx + 2, mx + mw - lw - 2) : clamp(px - s * 0.6, mx + lw + 2, mx + mw - 2),
          by = clamp(py - fs * 0.72, my + 2, my + mh - fs * 1.5),
          fresh = lt < ringT(k) + GROW + 4 / 24;
        X.fillStyle = A(col);
        X.fillRect(px - s * 0.35, py - s * 0.35, s * 0.7, s * 0.7);
        if (!fresh || flip(lt, 24)) lbox(lab, bx, by, fs, col, fresh, right ? 'left' : 'right', 'rgba(0,0,0,.75)');
      });
      if (lt >= T_GZ + 0.2) {
        // the ground-zero tag, between the LIGHT and THERMAL labels (the outer rings', so clear of the centre)
        const tg = `爆心 GZ  ${pad(gzRef[0])}${pad(gzRef[1])}`,
          fs = s * 1.1,
          ca = Math.cos(a0 + (7 * Math.PI) / 6),
          sa = Math.sin(a0 + (7 * Math.PI) / 6),
          tx = gx + ca * s * 2.4,
          ty = gy + sa * s * 2.4 - (sa < 0 ? fs * 1.45 : 0);
        lbox(tg, tx, ty, fs, 'r', false, ca >= 0 ? 'left' : 'right', '#000');
      }
      X.restore();

      /* --- the right column --- */
      // yield: big numerals
      {
        const r = b.yld,
          bh = g.bh,
          tx = rolling ? (hash(af * 1.37) * 90 + 5).toFixed(1) : Y.toFixed(1),
          fy = r.y + bh + s * 2.6,
          avail = r.y + r.h - fy - s * 0.6,
          f = Math.min(avail * 1.05, fit('88.8', z => FB(z, 900), r.w * 0.5 - s * 2.5, 999, 0.86)),
          ff = FB(f, 900);
        if (lt >= T_Y) {
          T(tx, r.x + r.w * 0.5 - s * 1.5, fy + avail * 0.5 + f * 0.04, ff, A(rev && !rolling ? 'r' : 'a'), 'right', 'middle', 0.86);
          T('Mt', r.x + r.w * 0.5 - s * 0.9, fy + avail * 0.5 + f * 0.3, FB(f * 0.36, 900), A('a'), 'left', 'alphabetic');
          if (rev && !rolling && (lt > T_REV + 1.2 || flip(lt, 6)))
            lbox('REVISED', r.x + r.w - s * 0.9, fy + avail * 0.12, s * 1.1, 'r', true, 'right');
          else if (!rev && !rolling) lbox('PRELIMINARY', r.x + r.w - s * 0.9, fy + avail * 0.12, s * 1.1, 'a', false, 'right');
          T(`FIREBALL ${fireball(Y).toFixed(2)} km`, r.x + r.w - s * 0.9, fy + avail * 0.78, FT(s * 1.05), A('w', 0.85), 'right', 'middle');
        } else if (flip(lt, 6)) T('---.-', r.x + r.w * 0.5, fy + avail * 0.5, ff, A('a', 0.5), 'center', 'middle', 0.86);
      }
      // the zone table's values
      {
        const tr = tabRows(g, b.tab, g.bh);
        TAB.forEach((row, i) => {
          const y = tr.y0 + tr.rh * (i + 0.5),
            k = i,
            landed = lt >= ringT(k) + GROW,
            km = i < 4 ? rad(i, Y) : i === 4 ? thermal(Y) : evac(Y),
            f = FT(tr.f * 1.05),
            hot = landed && lt < ringT(k) + GROW + 4 / 24 && flip(lt, 24),
            v = landed ? `${km.toFixed(1)} km` : lt >= ringT(k) ? '計算中' : '---.-';
          T(landed ? row[2] : '', tr.cx[1], y, f, A('w', 0.75), 'right', 'middle');
          if (hot) FR(tr.cx[2] - MW(v, f) - s * 0.4, y - tr.f * 0.65, MW(v, f) + s * 0.5, tr.f * 1.3, A(row[3]));
          T(v, tr.cx[2], y, landed ? f : FM(tr.f * 0.85), hot ? '#000' : A(flick && landed ? 'r' : 'w'), 'right', 'middle');
        });
      }
      // shock front readouts
      {
        const rows = shkRows(g, b.shk, g.bh),
          tt = front == null ? null : arrival(front),
          v = [
            front == null ? '---.-' : `${front.toFixed(2)} km`,
            front == null ? '---.-' : `T+${tt.toFixed(1)} s`,
            front == null ? '---.-' : `MACH ${(1 + 5.5 / (front + 0.9)).toFixed(2)}`,
          ];
        rows.forEach((r, i) => T(v[i], r.x + r.w, r.y, FT(r.f * 1.05), A(front == null ? 'a' : 'w', front == null ? 0.5 : 1), 'right', 'middle'));
      }
      // EVACUATE: a hard two-cel swap, outlined ↔ filled, 2 a second (on 8 anime frames, off 4)
      {
        const r = b.evc,
          on = lt >= T_EVAC && strobe(lt - T_EVAC, 24, [8, 4], true, true),
          col = lt >= T_EVAC ? 'r' : 'a';
        FR(r.x, r.y, r.w, r.h, on ? A('r') : '#000');
        SR(r.x + 1, r.y + 1, r.w - 2, r.h - 2, A(col, lt >= T_EVAC ? 1 : 0.6), Math.max(2, s * 0.25));
        const sh = Math.min(r.h * 0.16, s * 1.2);
        stripes(r.x + 2, r.y + 2, r.w - 4, sh, on ? '#000' : A(col, lt >= T_EVAC ? 0.9 : 0.35), sh * 0.7);
        stripes(r.x + 2, r.y + r.h - 2 - sh, r.w - 4, sh, on ? '#000' : A(col, lt >= T_EVAC ? 0.9 : 0.35), sh * 0.7);
        const ih = r.h - sh * 2 - 4,
          iy = r.y + 2 + sh,
          tc = on ? '#000' : A(col);
        if (lt >= T_EVAC) {
          const jf = Math.min(ih * 0.62, (r.w * 0.36) / 4),
            ef = fit('EVACUATE', z => FB(z, 900), r.w * 0.58 - s * 1.4, ih * 0.78, 0.86);
          TS('総員退避', r.x + s * 1, iy + ih / 2 + jf * 0.36, FM(jf), tc, jf * 0.03, 'left', 'alphabetic');
          T('EVACUATE', r.x + r.w - s * 1, iy + ih / 2 + ef * 0.05, FB(ef, 900), tc, 'right', 'middle', 0.86);
        } else {
          const f = Math.min(ih * 0.4, s * 1.8);
          T('DAMAGE ESTIMATE IN PROGRESS', r.x + r.w / 2, iy + ih / 2, FB(Math.min(f, fit('DAMAGE ESTIMATE IN PROGRESS', z => FB(z, 900), r.w * 0.9, 99, 0.9)), 900), A('a', flip(lt, 2) ? 0.9 : 0.5), 'center', 'middle', 0.9);
        }
      }
      // header: status chip and the countdown to detonation
      {
        const st = lt >= T_EVAC ? 'EVACUATION ORDER' : rev ? 'ESTIMATE REVISED' : lt >= T_R0 ? 'COMPUTING' : 'STANDBY',
          rem = Math.max(0, T0 - quant(lt, 24)),
          str = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`,
          tw = cdW(g),
          x0 = W - g.m - tw,
          lf = s * 1.15,
          // DETONATION / 起爆まで on the left of the block, the digits filling the rest
          lw = Math.max(MW('DETONATION', FB(lf, 900)) * 0.9, MW('起爆まで', FM(lf * 0.9))) + s * 0.8,
          dy = g.m + g.hh * 0.4,
          dh = Math.min(g.hh * 0.52, ((tw - lw) / 8.2) * 1.7);
        lbox(st, W - g.m, g.m, s * 1.3, lt >= T_EVAC ? 'r' : 'a', lt >= T_EVAC, 'right');
        T('DETONATION', x0, dy + dh * 0.32, FB(lf, 900), A('r'), 'left', 'middle', 0.9);
        TS('起爆まで', x0, dy + dh * 0.32 + lf * 1.25, FM(lf * 0.9), A('r', 0.85), 0.3, 'left', 'middle');
        seven(str, W - g.m, dy, dh, A('r'), A('r', 0.08), 'right');
      }
      // footer
      T(
        `MAGI DAMAGE ASSESSMENT // ${wp[1]} // YIELD ${Y.toFixed(1)} Mt // HOB ${hob} m // GZ GRID ${pad(gzRef[0])}${pad(gzRef[1])} // ITER ${pad(Math.min(999, af), 3)}`,
        g.m,
        g.bot + s * 0.85,
        FT(s * 0.95),
        A('a', 0.75),
        'left',
        'bottom'
      );
    },
  });
});

// seconds for the shock to reach r km: fast at first, slowing to the speed of sound
function arrival(r) {
  return Math.max(0, r / 0.34 - 6 * Math.log(1 + r / 2));
}
function hexRGB(h) {
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
}
function fmt(v, d) {
  const s = Math.abs(v).toFixed(d),
    [a, b] = s.split('.');
  return (v < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '');
}
