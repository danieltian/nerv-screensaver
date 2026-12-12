import { H, VM, W, X, retarget } from '../core/canvas.js';
import { CHIP, onLayer, putLayer, viewKey } from '../core/layer.js';
import {
  TAU,
  clamp,
  fbm,
  flip,
  hash,
  lerp,
  mkOnce,
  n1,
  n2,
  pad,
  pick,
  quant,
  ri,
  rr,
  strobe,
  chance,
} from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, flickered, lbox, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Blast radius (被害予測). Not in the reference videos: an original screen in the monitors' vocabulary, an estimate
   of what an N² weapon would do to the ground around ground zero. An invented hilly relief map (flat cel height
   bands, contours, a river, roads, settlements, spot heights; not Tokyo-3) under a km grid centred on ground zero.
   Layout (2026-12-11 redesign, "hero readout"): the estimated yield is the picture, a giant black number on a red
   field (danger's crimson in the cel eras, the era red in Rebuild) filling the top left; the damage map sits smaller
   beside it, under the title and the countdown to detonation; the zone table (with a radius bar per zone) runs under
   the yield, the shock-front readouts under the map, and the status is a rubber-stamp box on the red field.
   The arc: the ground-zero marker drops in; the yield rolls and settles on a first estimate (PRELIMINARY); the
   damage rings step out one after another on twos (TOTAL, SEVERE, MODERATE, LIGHT, then the dashed thermal
   radius), each labelled with its radius as it lands, and the evacuation zone's hatching comes in a quadrant at a
   time; then the yield is revised upward: one inverse cel of the yield field (2 anime frames), and the number and
   every ring are pushed out to the new estimate in four hard steps, the first estimate's rings left as thin dashed
   ghosts. After that a shock front sweeps out from ground zero on twos, again and again, with its radius, arrival
   time and Mach number, and 総員退避 / EVACUATE takes over the red field, swapping solid ↔ thin outline at 2 a
   second (solid 8 anime frames, outline 4), under the photosensitive limit; the stamp stamps each new state in with
   three hard flashes. The countdown to detonation runs the whole time and never reaches zero.
   The field, map, frames and fixed labels are drawn once per size into an offscreen layer; rings, labels and
   readouts are drawn each frame, the giant words as cached pictures. */
const DUR = 13,
  T_GZ = 0.35, // ground zero marker drops in
  T_Y = 0.7, // yield readout starts rolling
  T_R0 = 1.2, // first ring
  RING_DT = 0.6, // between rings
  GROW = 0.5, // a ring's growth, on twos
  T_REV = 6.2, // yield revised
  REV_STEP = 3 / 24, // the revision pushes the rings out in four steps, 3 anime frames apart
  T_SHOCK = 7, // shock-front sweeps start
  SWEEP = 1.9,
  SWEEP_GAP = 0.7,
  T_EVAC = 7.4; // EVACUATE takes the yield field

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
// the stages the stamp shows: Japanese, English, from
const STAGES = [
  ['待機', 'STANDBY', 0],
  ['計算中', 'COMPUTING', T_R0],
  ['再計算', 'ESTIMATE REVISED', T_REV],
  ['避難命令', 'EVACUATION ORDER', T_EVAC],
];
const INK = '#000';
// the red of the yield field (filled at ~65 % in the cel eras: the CRT glow brightens big flat areas), and the red
// type inside black chips on it
const fieldC = edge => (CEL() ? (edge ? '#76000b' : '#a60016') : A('r', edge ? 0.5 : 0.72)),
  hot = () => (CEL() ? '#ff2a36' : A('r'));

/* TO: a line of text as a thin outline only (no fill), drawn once into a cached picture and placed on whole device
   pixels, like TI. Outlined text is never cached by the browser, and the giant words are on screen for seconds. */
const TOC = new Map();
function TO(s, x, y, f, c, lw, al = 'left', bl = 'alphabetic', sx = 1) {
  const m = X.getTransform(),
    paint = g => {
      g.font = f;
      g.textAlign = al;
      g.textBaseline = bl;
      g.lineJoin = 'round';
      g.lineWidth = lw;
      g.strokeStyle = c;
      g.strokeText(s, 0, 0);
    },
    direct = () => {
      X.save();
      X.translate(x, y);
      X.scale(sx, 1);
      paint(X);
      X.restore();
    };
  if (m.b || m.c || m.a <= 0 || m.d <= 0 || !s) return direct();
  const key = [s, f, c, lw, sx, m.a.toFixed(4), m.d.toFixed(4), al, bl, fontKey()].join('|');
  let e = TOC.get(key);
  if (!e) {
    X.font = f;
    X.textAlign = al;
    X.textBaseline = bl;
    const mt = X.measureText(s),
      p = lw + 2,
      l = mt.actualBoundingBoxLeft * sx + p,
      w = l + mt.actualBoundingBoxRight * sx + p,
      t = mt.actualBoundingBoxAscent + p,
      h = t + mt.actualBoundingBoxDescent + p,
      cw = Math.ceil(w * m.a),
      ch = Math.ceil(h * m.d);
    // as TI: a word larger than half the canvas is drawn directly (a close-up, core/canvas.js's view, can magnify a
    // word far past anything worth keeping as a picture)
    if (cw < 1 || ch < 1 || cw > 4096 || ch > 4096 || cw * ch > X.canvas.width * X.canvas.height * 0.5) return direct();
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const g = cv.getContext('2d');
    g.setTransform(m.a, 0, 0, m.d, 0, 0);
    g.translate(l, t);
    g.scale(sx, 1);
    paint(g);
    e = { cv, ox: l * m.a, oy: t * m.d };
    TOC.set(key, e);
    if (TOC.size > 12) TOC.delete(TOC.keys().next().value);
  }
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(e.cv, Math.round(m.a * x + m.e - e.ox), Math.round(m.d * y + m.f - e.oy));
  X.restore();
}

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
    roads = Array.from({ length: ri(2, 3) }, () => ({
      pts: walk(rr(0.1, 0.9), 0.012, rr(-0.5, 0.5)),
      vert: chance(0.5),
    })),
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
    fireball = Y => 0.62 * Y ** 0.4,
    // zone row k's radius (0..3 zones, 4 thermal, 5 evacuation)
    zr = (k, Y) => (k < 4 ? rad(k, Y) : k === 4 ? thermal(Y) : evac(Y));

  /* ---------- layout ---------- */
  // landscape: the yield field top left with the zone table under it; the title block, the map and the shock front
  // down the right. Portrait: title, yield, map, zone table and shock front stacked.
  function geo() {
    const land = W >= H * 1.15,
      s = (land ? Math.min(W, H * 1.6) : Math.min(W * 1.45, H)) / 100,
      m = s * 1.6,
      top = m,
      bot = H - m - s * 2.6;
    let Hr, Tb, Tt, Mp, Sk;
    if (land) {
      const lw = (W - m * 3) * 0.56,
        rx = m * 2 + lw,
        rw = W - m - rx,
        hh = (bot - top) * 0.62,
        th = s * 10.5,
        sh = s * 10;
      Hr = { x: m, y: top, w: lw, h: hh };
      Tb = { x: m, y: top + hh + m, w: lw, h: bot - top - hh - m };
      Tt = { x: rx, y: top, w: rw, h: th };
      Sk = { x: rx, y: bot - sh, w: rw, h: sh };
      Mp = { x: rx, y: top + th + m, w: rw, h: bot - sh - m - (top + th + m) };
    } else {
      const w = W - m * 2,
        th = s * 10.5,
        av = bot - top - th - m * 4,
        hh = av * 0.29,
        mh = av * 0.34,
        sh = av * 0.135;
      Tt = { x: m, y: top, w, h: th };
      Hr = { x: m, y: top + th + m, w, h: hh };
      Mp = { x: m, y: Hr.y + hh + m, w, h: mh };
      Tb = { x: m, y: Mp.y + mh + m, w, h: av - hh - mh - sh };
      Sk = { x: m, y: bot - sh, w, h: sh };
    }
    const bh = s * 2.3,
      // the map area inside its panel, ground zero, and the scale: the final evacuation radius fills 46 % of it
      mx = Mp.x + 1,
      my = Mp.y + bh,
      mw = Mp.w - 2,
      mh = Mp.h - bh - 1,
      gx = mx + mw * gzx,
      gy = my + mh * gzy,
      kpx = (Math.min(mw, mh) * 0.46) / evac(Yf);
    return { land, s, m, top, bot, Hr, Tb, Tt, Mp, Sk, bh, mx, my, mw, mh, gx, gy, kpx };
  }
  // the yield field's parts: caption, the giant number's box, the stamp, the bottom row
  function hero(g) {
    const { Hr, s } = g,
      p = Math.max(s * 0.9, Hr.h * 0.04),
      cap = Math.min(Hr.h * 0.085, s * 2.4),
      foot = Math.min(Hr.h * 0.12, s * 3),
      sw = Math.min(Hr.w * 0.3, Hr.h * 0.56),
      sh = sw * 0.46,
      st = { x: Hr.x + Hr.w - p - sw, y: Hr.y + p * 1.2, w: sw, h: sh },
      // the words' area: between the caption and the bottom row (the stamp sits in its top right corner)
      nb = { x: Hr.x + p, y: Hr.y + p + cap * 1.4, w: Hr.w - p * 2, h: Hr.h - p * 2 - cap * 1.4 - foot * 1.3 },
      ny = Math.max(nb.y, st.y + st.h + s * 0.3);
    // the number's area: under the stamp
    return { p, cap, foot, st, nb, nn: { x: nb.x, y: ny, w: nb.w, h: nb.y + nb.h - ny } };
  }

  /* ---------- the static layer ----------
     In the canvas's own pixels, under its root transform (the canvas may hold only part of the screen) */
  function layer(g) {
    const c = X.canvas,
      // the web fonts may still be loading on the first frames: build again once they are in
      key = `${c.width}x${c.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
    if (cache.k !== key) {
      // drawn into a cleared canvas, as new (setting its size clears it and its state)
      if (cache.c) cache.c.width = 0;
      onLayer(cache, () => {
        heroStatic(g);
        titleStatic(g);
        mapStatic(g);
        tabStatic(g);
        shkStatic(g);
        const fy = g.bot + g.s * 1.3;
        X.strokeStyle = A('a', 0.55);
        X.lineWidth = 1;
        L(g.m, fy, W - g.m, fy);
        for (let i = 0; i <= 80; i++) {
          const x = g.m + ((W - g.m * 2) * i) / 80;
          L(x, fy, x, fy - g.s * (i % 10 ? 0.35 : 0.8));
        }
        cache.k = key;
      });
    }
    return cache.c;
  }
  // the red field, its frame and the fixed captions
  function heroStatic(g) {
    const { Hr, s } = g,
      h = hero(g),
      gr = X.createRadialGradient(
        Hr.x + Hr.w / 2,
        Hr.y + Hr.h / 2,
        0,
        Hr.x + Hr.w / 2,
        Hr.y + Hr.h / 2,
        Math.hypot(Hr.w, Hr.h) / 2
      );
    gr.addColorStop(0, fieldC(false));
    gr.addColorStop(1, fieldC(true));
    FR(Hr.x, Hr.y, Hr.w, Hr.h, gr);
    SR(Hr.x + h.p * 0.45, Hr.y + h.p * 0.45, Hr.w - h.p * 0.9, Hr.h - h.p * 0.9, INK, Math.max(1, s * 0.14));
    // caption: 推定出力 ESTIMATED YIELD, top left
    const jf = FM(h.cap * 1.1, 900),
      jw = MW('推定出力', jf);
    TS('推定出力', Hr.x + h.p, Hr.y + h.p + h.cap * 0.62, jf, INK, h.cap * 0.03, 'left', 'middle');
    const room = h.st.x - (Hr.x + h.p + jw + s) - s;
    if (room > s * 4)
      T(
        'ESTIMATED YIELD',
        Hr.x + h.p + jw + s,
        Hr.y + h.p + h.cap * 0.66,
        FB(
          fit('ESTIMATED YIELD', z => FB(z, 900), room, h.cap * 0.8, 0.9),
          900
        ),
        INK,
        'left',
        'middle',
        0.9
      );
    // the bottom row: the weapon, on the right
    const fy = Hr.y + Hr.h - h.p - h.foot / 2,
      ef = FB(
        Math.min(
          h.foot * 0.62,
          fit(wp[1], z => FB(z, 900), Hr.w * 0.32, 99, 0.9)
        ),
        900
      ),
      ew = MW(wp[1], ef) * 0.9;
    T(wp[1], Hr.x + Hr.w - h.p, fy, ef, INK, 'right', 'middle', 0.9);
    TS(wp[0], Hr.x + Hr.w - h.p - ew - s * 0.8, fy, FM(h.foot * 0.62), INK, 0.4, 'right', 'middle');
    X.fillStyle = INK;
    FR(Hr.x + h.p, Hr.y + Hr.h - h.p - h.foot * 1.15, Hr.w - h.p * 2, Math.max(1, s * 0.14), INK);
  }
  // the title block: 被害予測 / BLAST DAMAGE ESTIMATE, the weapon line, the countdown's label
  function titleStatic(g) {
    const { Tt, s } = g,
      jf = Tt.h * 0.38,
      jx = Tt.x;
    TS('被害予測', jx, Tt.y + jf * 0.92, FM(jf), A('a'), jf * 0.03, 'left', 'alphabetic', 0.94);
    const x1 = jx + MW('被害予測', FM(jf)) * 0.94 + s * 1.2,
      room = Math.max(10, Tt.x + Tt.w - x1),
      ef = fit('BLAST DAMAGE ESTIMATE', z => FB(z, 900), room, jf * 0.5, 0.9);
    T('BLAST DAMAGE ESTIMATE', x1, Tt.y + jf * 0.5, FB(ef, 900), A('a'), 'left', 'alphabetic', 0.9);
    FR(x1, Tt.y + jf * 0.62, room, Math.max(1.5, s * 0.22), A('a'));
    const sub = `AIRBURST HOB ${fmt(hob, 0)} m  //  TARGET AREA ${sector}  //  ${wp[0]}`;
    T(
      sub,
      x1,
      Tt.y + jf * 0.95,
      FC(
        Math.min(
          s * 1.4,
          fit(sub, z => FC(z, 700), room, 99)
        ),
        700
      ),
      A('a', 0.85)
    );
    const cy = Tt.y + jf * 1.25,
      lf = Math.min(s * 1.3, (Tt.h - jf * 1.25) * 0.3);
    T('DETONATION', Tt.x, cy + lf * 1.1, FB(lf, 900), A('r'), 'left', 'middle', 0.9);
    TS('起爆まで', Tt.x, cy + lf * 2.5, FM(lf * 0.95), A('r', 0.85), 0.3, 'left', 'middle');
  }
  // the countdown's digits: right of its label, filling the rest of the block's bottom
  function cdGeo(g) {
    const { Tt, s } = g,
      jf = Tt.h * 0.38,
      cy = Tt.y + jf * 1.25,
      lf = Math.min(s * 1.3, (Tt.h - jf * 1.25) * 0.3),
      lw = Math.max(MW('DETONATION', FB(lf, 900)) * 0.9, MW('起爆まで', FM(lf * 0.95))) + s * 1.2,
      dh = Math.min(Tt.y + Tt.h - cy - s * 0.3, (Tt.w - lw) / 5.1);
    return { x: Tt.x + Tt.w, y: Tt.y + Tt.h - dh - s * 0.15, dh };
  }
  function bar(r, title, jp, s, k = 'a') {
    const bh = s * 2.3;
    FR(r.x, r.y, r.w, bh, A(k));
    const f = FB(bh * 0.62, 900),
      jw = MW(jp, FM(bh * 0.7));
    T(
      title,
      r.x + s * 0.7,
      r.y + bh * 0.54,
      f,
      '#000',
      'left',
      'middle',
      Math.min(0.92, (r.w - jw - s * 2.2) / Math.max(1, MW(title, f)))
    );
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
        T(
          `${i < 0 ? 'W' : 'E'}${Math.abs(i * step)}`,
          x + s * 0.3,
          my + mh - s * 0.4,
          lf,
          A('w', 0.7),
          'left',
          'bottom'
        );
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

  // the zone table: the four rings, the thermal radius and the evacuation line; wide tables add a radius bar per zone
  const TAB = [
    ...ZONES.map(z => [z[0], z[1], z[2], z[4]]),
    ['THERMAL', '熱線', '3RD DEG', 'w'],
    ['EVAC LINE', '避難', '—', 'b'],
  ];
  function tabRows(g) {
    const { s, Tb: r, bh } = g,
      y0 = r.y + bh + s * 2,
      rh = (r.h - bh - s * 2.4) / TAB.length,
      f = Math.min(rh * 0.6, s * 1.4, r.w / 20),
      x0 = r.x + s * 0.9,
      wide = r.w > s * 48,
      x2 = wide ? r.x + r.w * 0.6 : r.x + r.w - s * 0.9,
      x1 = x0 + (x2 - x0) * (wide ? 0.66 : 0.72),
      nw = Math.max(...TAB.map(r => MW(r[0], FB(f, 800)))) * 0.9 + f * 1.1 + s * 0.5,
      jp = x1 - x0 - MW('140 kPa', FT(f * 1.05)) - s > nw + f * 2,
      bar = wide ? [x2 + s * 1.6, r.x + r.w - s * 0.9] : null;
    return { y0, rh, f, cx: [x0, x1, x2], jp, nw, bar };
  }
  function tabStatic(g) {
    const { s, Tb } = g;
    bar(Tb, 'DAMAGE ZONES', '被害区分', s);
    const tr = tabRows(g);
    T('ZONE', tr.cx[0], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'left', 'middle');
    T('OVERPRESSURE', tr.cx[1], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'right', 'middle');
    T('RADIUS', tr.cx[2], tr.y0 - tr.rh * 0.55, FC(tr.f * 0.85, 700), A('a', 0.7), 'right', 'middle');
    if (tr.bar) {
      const [b0, b1] = tr.bar;
      T('0', b0, tr.y0 - tr.rh * 0.55, FT(tr.f * 0.8), A('a', 0.7), 'left', 'middle');
      T(`${Math.ceil(evac(Yf))} km`, b1, tr.y0 - tr.rh * 0.55, FT(tr.f * 0.8), A('a', 0.7), 'right', 'middle');
    }
    TAB.forEach((r, i) => {
      const y = tr.y0 + tr.rh * (i + 0.5);
      FR(tr.cx[0], y - tr.f * 0.35, tr.f * 0.7, tr.f * 0.7, A(r[3]));
      T(r[0], tr.cx[0] + tr.f * 1.1, y, FB(tr.f, 800), A('a', 0.95), 'left', 'middle', 0.9);
      if (tr.jp) TS(r[1], tr.cx[0] + tr.nw, y, FM(tr.f * 0.85), A('a', 0.7), 0.3, 'left', 'middle');
      X.strokeStyle = A('a', 0.22);
      X.lineWidth = 1;
      L(tr.cx[0], y + tr.rh * 0.5, tr.bar ? tr.bar[1] : tr.cx[2], y + tr.rh * 0.5);
      if (tr.bar) SR(tr.bar[0] + 0.5, y - tr.rh * 0.26, tr.bar[1] - tr.bar[0] - 1, tr.rh * 0.52, A('a', 0.3), 1);
    });
  }
  // the shock front's three readouts: side by side in a wide panel, stacked in a tall one
  function shkRows(g) {
    const { s, Sk: r, bh } = g,
      ls = ['RADIUS', 'ARRIVAL', 'VELOCITY'],
      ih = r.h - bh - s * 0.8;
    if (r.w / ih > 3.4) {
      const cw = (r.w - s * 1.8) / 3,
        f = Math.min(ih * 0.3, s * 1.3);
      return ls.map((en, i) => ({
        en,
        x: r.x + s * 0.9 + cw * i,
        y: r.y + bh + s * 0.4 + ih * 0.28,
        vy: r.y + bh + s * 0.4 + ih * 0.7,
        w: cw - s * 1.2,
        f,
        wide: true,
      }));
    }
    const rh = ih / ls.length,
      f = Math.min(rh * 0.55, s * 1.4, r.w / 12);
    return ls.map((en, i) => ({
      en,
      x: r.x + s * 0.9,
      y: r.y + bh + s * 0.4 + rh * (i + 0.5),
      vy: r.y + bh + s * 0.4 + rh * (i + 0.5),
      w: r.w - s * 1.8,
      f,
    }));
  }
  function shkStatic(g) {
    bar(g.Sk, 'SHOCK FRONT', '衝撃波面', g.s);
    shkRows(g).forEach(r => T(r.en, r.x, r.y, FB(r.f, 800), A('a', 0.95), 'left', 'middle', 0.9));
  }

  // the evacuation hatching as a repeating tile (45° stripes tile seamlessly in a square of one period), at the
  // canvas's scale (a close-up magnifies it) up to a tile of CHIP pixels
  function hatch(g) {
    const sw = Math.max(2, g.s * 0.32),
      k = Math.min(VM[0], CHIP / (sw * 2)),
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

  // the status stamp: a double-ruled box, tilted a little, the stage in spaced kanji over a rule and English beneath
  function stamp(g, k, solid) {
    const h = hero(g),
      r = h.st,
      [jp, en] = STAGES[k],
      lw = Math.max(1.2, r.h * 0.035),
      c = solid ? hot() : INK;
    X.save();
    X.translate(r.x + r.w / 2, r.y + r.h / 2);
    X.rotate(-0.07);
    if (solid) FR(-r.w / 2, -r.h / 2, r.w, r.h, INK);
    SR(-r.w / 2, -r.h / 2, r.w, r.h, INK, lw * 1.6);
    SR(-r.w / 2 + lw * 2.4, -r.h / 2 + lw * 2.4, r.w - lw * 4.8, r.h - lw * 4.8, c, lw * 0.7);
    const jf = FM(Math.min(r.h * 0.4, (r.w * 0.78) / jp.length), 900);
    T(jp.split('').join(jp.length < 4 ? ' ' : ''), 0, -r.h * 0.12, jf, c, 'center', 'middle');
    FR(-r.w * 0.38, r.h * 0.12, r.w * 0.76, lw * 0.8, c);
    T(
      en,
      0,
      r.h * 0.29,
      FB(
        fit(en, z => FB(z, 900), r.w * 0.8, r.h * 0.17, 0.9),
        900
      ),
      c,
      'center',
      'middle',
      0.9
    );
    X.restore();
  }

  /* ---------- per frame ---------- */
  return flickered({
    dur: DUR,
    draw(lt) {
      const g = geo(),
        { s, mx, my, mw, mh, gx, gy, kpx, Hr } = g,
        hg = hero(g);
      putLayer(layer(g));
      once('in', true, () => sfx('stat'));
      once('gz', lt >= T_GZ, () => sfx('lock'));
      once('rev', lt >= T_REV, () => sfx('relay'));
      once('ev', lt >= T_EVAC, () => sfx('klaxon'));
      if (lt >= T_Y && lt < T_R0) chatS('chatter');
      for (let k = 0; k < 6; k++) once('r' + k, lt >= T_R0 + k * RING_DT + GROW, () => sfx('blip', 1500 + k * 220));
      if (lt >= T_EVAC + 0.5) once('tk' + Math.floor(lt), true, () => chatS('tick'));

      // the yield as known now: rolling digits, the first estimate, then the revision in four hard steps
      const rev = lt >= T_REV,
        st = rev ? Math.min(4, Math.floor((lt - T_REV) / REV_STEP) + 1) : 0,
        at = fn => (rev ? lerp(fn(Y1), fn(Yf), st / 4) : fn(Y1)),
        Y = at(y => y),
        stepping = rev && st < 4,
        inv = rev && lt < T_REV + 2 / 24, // the yield field's inverse cel as the revision lands
        rolling = lt >= T_Y && lt < T_R0 - 0.1,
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
        },
        rpx = k => grown(k, at(y => zr(k, y)) * kpx);
      // evacuation zone: hatching between LIGHT and the evacuation line, a quadrant at a time
      const tE = ringT(5);
      if (lt >= tE) {
        const q = Math.min(4, Math.floor((lt - tE) * 12) + 1),
          r0 = at(y => rad(3, y)) * kpx,
          r1 = at(evac) * kpx;
        // one pattern fill of the annulus (stripes drawn through an annulus clip cost ~40 ms a frame)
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
        X.arc(gx, gy, r1, q0, q1);
        X.stroke();
        X.setLineDash([]);
      }
      // the first estimate's rings, left as thin dashed ghosts once the revision has pushed them out
      if (rev) {
        X.strokeStyle = A('w', 0.45);
        X.lineWidth = 1;
        X.setLineDash([s * 0.4, s * 0.5]);
        X.beginPath();
        for (let k = 0; k < 4; k++) {
          const r = rad(k, Y1) * kpx;
          X.moveTo(gx + r, gy);
          X.arc(gx, gy, r, 0, TAU);
        }
        X.stroke();
        X.setLineDash([]);
      }
      // thermal radius: dashed
      const rT = rpx(4);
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
        const r = rpx(k);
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
          X.arc(gx, gy, Math.min(r, rpx(0)), 0, TAU, true);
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
      const LB = [...ZONES.map((z, k) => [k, z[0], z[4]]), [4, 'THERMAL', 'w'], [5, 'EVAC', 'b']];
      LB.forEach(([k, nm, col], i) => {
        if (lt < ringT(k) + GROW) return;
        const a = a0 + (i * TAU) / 6,
          r = rpx(k),
          km = r / kpx,
          px = gx + Math.cos(a) * r,
          py = gy + Math.sin(a) * r,
          fs = s * 1.05,
          lab = `${nm} ${km.toFixed(1)}km`,
          lw = MW(lab, FC(fs, 700)) + fs * 0.9,
          right = Math.cos(a) >= 0,
          bx = right ? clamp(px + s * 0.6, mx + 2, mx + mw - lw - 2) : clamp(px - s * 0.6, mx + lw + 2, mx + mw - 2),
          by = clamp(py - fs * 0.72, my + 2, my + mh - fs * 1.5),
          fresh = lt < ringT(k) + GROW + 4 / 24;
        X.fillStyle = A(col);
        X.fillRect(px - s * 0.35, py - s * 0.35, s * 0.7, s * 0.7);
        if (!fresh || flip(lt, 24))
          lbox(lab, bx, by, fs, col, fresh || stepping, right ? 'left' : 'right', 'rgba(0,0,0,.75)');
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

      /* --- the yield field: the giant number, or 総員退避 / EVACUATE --- */
      if (inv) FR(Hr.x, Hr.y, Hr.w, Hr.h, INK);
      const ink = inv ? hot() : INK;
      if (lt >= T_EVAC) {
        // the plate: solid black 8 anime frames, thin outline 4 (2 a second)
        const solid = strobe(lt - T_EVAC, 24, [8, 4], true, true),
          rows = evacRows(g);
        for (const [str, x, y, f, sx, z] of rows)
          if (solid) TI(str, x, y, f, INK, 'center', 'middle', sx);
          else TO(str, x, y, f, INK, Math.max(1.2, z * 0.016), 'center', 'middle', sx);
      } else {
        const nb = hg.nn,
          tx = lt < T_Y ? '---.-' : rolling ? (hash(af * 1.37) * 90 + 5).toFixed(1) : Y.toFixed(1),
          f = numSize(g),
          ff = FB(f, 900),
          mtf = FB(f * 0.3, 900),
          mtw = MW('Mt', mtf),
          xr = nb.x + nb.w / 2 + (MW('88.8', ff) * 0.86) / 2 - mtw * 0.55,
          yc = nb.y + nb.h * 0.54;
        if (lt >= T_Y) {
          // rolling and stepping digits change every few frames: plain text; a settled number is a cached picture
          if (rolling || stepping) T(tx, xr, yc, ff, ink, 'right', 'middle', 0.86);
          else TI(tx, xr, yc, ff, ink, 'right', 'middle', 0.86);
          T('Mt', xr + f * 0.08, yc + f * 0.34, mtf, ink, 'left', 'alphabetic');
        } else if (flip(lt, 4)) TI('---.-', nb.x + nb.w / 2, yc, ff, 'rgba(0,0,0,.55)', 'center', 'middle', 0.86);
      }
      // the bottom row: PRELIMINARY / REVISED and the fireball; after the plate takes the field, the yield too
      {
        const fy = Hr.y + Hr.h - hg.p - hg.foot / 2,
          cf = hg.foot * 0.56,
          x0 = Hr.x + hg.p;
        let x = x0;
        if (lt >= T_Y && !rolling) {
          const chip = rev ? 'REVISED' : 'PRELIMINARY',
            on = rev && (lt > T_REV + 1.2 || flip(lt, 6)),
            w = MW(chip, FB(cf, 900)) + cf * 0.9;
          FR(x, fy - cf * 0.72, w, cf * 1.44, on ? INK : 'rgba(0,0,0,0)');
          if (!on) SR(x + 0.5, fy - cf * 0.72 + 0.5, w - 1, cf * 1.44 - 1, ink, Math.max(1, s * 0.13));
          T(chip, x + w / 2, fy + cf * 0.04, FB(cf, 900), on ? hot() : ink, 'center', 'middle');
          x += w + cf;
          if (lt >= T_EVAC) {
            const ys = `${Y.toFixed(1)} Mt`;
            T(ys, x, fy, FB(cf * 1.15, 900), INK, 'left', 'middle', 0.9);
            x += MW(ys, FB(cf * 1.15, 900)) * 0.9 + cf;
          }
          T(`FIREBALL ${fireball(Y).toFixed(2)} km`, x, fy, FT(cf * 0.95), ink, 'left', 'middle');
        }
      }
      // the status stamp: each new state stamps in with three hard flashes (4 anime frames a state, 3 a second)
      {
        const k = lt >= T_EVAC ? 3 : rev ? 2 : lt >= T_R0 ? 1 : 0,
          t = lt - STAGES[k][2],
          solid = k === 3 ? strobe(t, 24, [4, 4, 4, 4, 4], true) : k > 0 && strobe(t, 24, [4, 4, 4, 4, 4], false);
        stamp(g, k, solid);
      }

      /* --- the zone table's values and radius bars --- */
      {
        const tr = tabRows(g);
        TAB.forEach((row, i) => {
          const y = tr.y0 + tr.rh * (i + 0.5),
            landed = lt >= ringT(i) + GROW,
            km = at(yy => zr(i, yy)),
            f = FT(tr.f * 1.05),
            hot2 = landed && lt < ringT(i) + GROW + 4 / 24 && flip(lt, 24),
            v = landed ? `${km.toFixed(1)} km` : lt >= ringT(i) ? '計算中' : '---.-';
          T(landed ? row[2] : '', tr.cx[1], y, f, A('w', 0.75), 'right', 'middle');
          if (hot2) FR(tr.cx[2] - MW(v, f) - s * 0.4, y - tr.f * 0.65, MW(v, f) + s * 0.5, tr.f * 1.3, A(row[3]));
          T(
            v,
            tr.cx[2],
            y,
            landed ? f : FM(tr.f * 0.85),
            hot2 ? '#000' : A(stepping && landed ? 'r' : 'w'),
            'right',
            'middle'
          );
          if (tr.bar) {
            const r = rpx(i) / kpx,
              bw = ((tr.bar[1] - tr.bar[0] - 4) * Math.min(1, r / evac(Yf))) | 0;
            if (bw > 0) FR(tr.bar[0] + 2, y - tr.rh * 0.26 + 2, bw, tr.rh * 0.52 - 4, A(row[3], landed ? 0.9 : 0.5));
          }
        });
      }
      // shock front readouts
      {
        const tt = front == null ? null : arrival(front),
          v = [
            front == null ? '---.-' : `${front.toFixed(2)} km`,
            front == null ? '---.-' : `T+${tt.toFixed(1)} s`,
            front == null ? '---.-' : `MACH ${(1 + 5.5 / (front + 0.9)).toFixed(2)}`,
          ];
        shkRows(g).forEach((r, i) =>
          T(
            v[i],
            r.wide ? r.x : r.x + r.w,
            r.vy,
            FT(r.wide ? r.f * 1.35 : r.f * 1.05),
            A(front == null ? 'a' : 'w', front == null ? 0.5 : 1),
            r.wide ? 'left' : 'right',
            'middle'
          )
        );
      }
      // the countdown to detonation
      {
        const cd = cdGeo(g),
          rem = Math.max(0, T0 - quant(lt, 24)),
          str = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`;
        seven(str, cd.x, cd.y, cd.dh, A('r'), A('r', 0.08), 'right');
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

  // the giant number's font size: '88.8' plus its 'Mt' fill the number box
  function numSize(g) {
    const nb = hero(g).nn,
      k = `${nb.w}|${nb.h}|${fontKey()}`;
    if (cache.nk !== k) {
      cache.nk = k;
      cache.ns = Math.min(
        nb.h * 1.15,
        fit('88.8', z => FB(z, 900), nb.w * 0.78, 9999, 0.86)
      );
    }
    return cache.ns;
  }
  // 総員退避 beside the stamp and EVACUATE under both, filling the words' box
  function evacRows(g) {
    const h = hero(g),
      nb = h.nb,
      s = g.s,
      k = `${nb.w}|${nb.h}|${h.st.x}|${fontKey()}`;
    if (cache.ek !== k) {
      const jw = h.st.x - s - nb.x,
        jz = fit('総員退避', z => FM(z, 900), jw * 0.96, nb.h * 0.44),
        y2 = nb.y + Math.max(jz * 0.98, h.st.y + h.st.h - nb.y) + s * 0.4,
        ez = fit('EVACUATE', z => FB(z, 900), nb.w * 0.96, (nb.y + nb.h - y2) * 1.25, 0.86);
      cache.ek = k;
      cache.er = [
        ['総員退避', nb.x + jw / 2, nb.y + jz * 0.5, FM(jz, 900), 1, jz],
        ['EVACUATE', nb.x + nb.w / 2, (y2 + nb.y + nb.h) / 2, FB(ez, 900), 0.86, ez],
      ];
    }
    return cache.er;
  }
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
