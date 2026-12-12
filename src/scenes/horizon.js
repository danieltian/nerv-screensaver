import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, n1, pad, quant, ri, rr } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24;

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). The
   offset is whole device pixels, so the layer and the cached digits land on the pixel grid. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}

/* The static board (an opaque layer at device resolution, copied 1:1, which also clears the frame) and a cache of
   seven-segment digits drawn as small pictures. Both are keyed to the canvas size, the scale, the era and the font
   state (fontKey: the load generation, not document.fonts.status alone). */
function kit() {
  let lay = null,
    lkey = '',
    ckey = '',
    ck = 1;
  const chips = new Map(),
    sizeKey = () => [W, H, (X.getTransform().a || 1).toFixed(4), E.id, fontKey()].join('|');
  function layer(dw, dh, paint) {
    const k = X.getTransform().a || 1,
      key = sizeKey();
    if (key !== lkey || !lay) {
      lkey = key;
      lay = lay || document.createElement('canvas');
      lay.width = Math.max(1, Math.ceil(dw * k));
      lay.height = Math.max(1, Math.ceil(dh * k));
      const o = lay.getContext('2d', { alpha: false }),
        back = retarget(o, W, H);
      try {
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.fillStyle = '#000';
        o.fillRect(0, 0, lay.width, lay.height);
        o.setTransform(k, 0, 0, k, 0, 0);
        paint();
      } finally {
        back();
      }
    }
    // copy it 1:1 onto the device pixels and black out the margins
    const m = X.getTransform(),
      ox = Math.round(m.e),
      oy = Math.round(m.f),
      cw = X.canvas.width,
      ch = X.canvas.height;
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.fillStyle = '#000';
    if (ox > 0) X.fillRect(0, 0, ox, ch);
    if (ox + lay.width < cw) X.fillRect(ox + lay.width, 0, cw - ox - lay.width, ch);
    if (oy > 0) X.fillRect(0, 0, cw, oy);
    if (oy + lay.height < ch) X.fillRect(0, oy + lay.height, cw, ch - oy - lay.height);
    X.drawImage(lay, ox, oy);
    X.restore();
  }
  function chip(id, w, h, draw) {
    const k = X.getTransform().a || 1,
      sk = sizeKey();
    if (sk !== ckey) {
      chips.clear();
      ckey = sk;
      ck = k;
    }
    let c = chips.get(id);
    if (!c) {
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (chips.size > 400) chips.clear();
      c = { cv };
      chips.set(id, c);
    }
    return c;
  }
  const put = (c, x, y) =>
    X.drawImage(c.cv, (Math.round(x * ck) - 1) / ck, (Math.round(y * ck) - 1) / ck, c.cv.width / ck, c.cv.height / ck);
  // seven-segment text with '.', ':', '-' and '/'; returns the width
  function num7(str, x, y, h, on, al = 'left') {
    const off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      dw = h * 0.52,
      tw = w7(str, h);
    let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    for (const ch of str) {
      if (ch === '.') FR(px + h * 0.05, y + h - h * 0.12, h * 0.12, h * 0.12, on);
      else if (ch === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.07, dw * 0.76, h * 0.14, on);
      else if (ch === ':') {
        const q = h * 0.1;
        FR(px + h * 0.1 + h * 0.02, y + h * 0.28, q, q, on);
        FR(px + h * 0.1 - h * 0.02, y + h * 0.66, q, q, on);
      } else if (ch === '/') {
        X.fillStyle = on;
        X.beginPath();
        X.moveTo(px + h * 0.24, y);
        X.lineTo(px + h * 0.36, y);
        X.lineTo(px + h * 0.12, y + h);
        X.lineTo(px, y + h);
        X.closePath();
        X.fill();
      } else if (ch !== ' ')
        put(
          chip(`d|${ch}|${h.toFixed(2)}|${on}|${off}`, h * 0.75, h, () => seven(ch, 0, 0, h, on, off)),
          px,
          y
        );
      px += cw7(ch, h) + h * 0.14;
    }
    return tw;
  }
  return { layer, num7 };
}
const cw7 = (ch, h) => (ch === '.' ? 0.22 : ch === ':' ? 0.3 : ch === '/' ? 0.36 : 0.52) * h,
  w7 = (s, h) => [...s].reduce((a, ch) => a + cw7(ch, h) + h * 0.14, -h * 0.14);

const D2R = Math.PI / 180;

/* Flight attitude (飛行姿勢): an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot.
   The cockpit display of a transport wing carrying a cargo unit slung under it: an artificial horizon (flat sky and
   ground, a pitch ladder every 5 degrees, a fixed roll scale with a moving pointer), airspeed and altitude tapes, a
   heading tape with the drop-zone course bug; a payload panel (a side view of the carrier with the unit on four
   release hooks, each hook's lamp and load cell), a route map (waypoints, the drop zone, the track flown so far) and
   a column of load readouts (flight clock, release countdown, load factor, total load).
   The arrangement is an L (2026-12-11, "vary the layout"): the flight display large in one corner (top right in
   landscape, top left in portrait); the payload panel, the route map and the load readouts wrap round its two inner
   sides; the status stands in the L's elbow against the display's inner corner, a stamp box with a STATUS tab; and
   飛行姿勢 fills the corner opposite the display as a solid plate (stacked down a column in portrait).
   The arc: level CRUISE; TURBULENCE (the horizon rolling and pitching in steps on twos, the tapes and the load cells
   jumping); DZ APPROACH (a banked turn onto the drop heading, slowing and descending, the hooks ARMED one by one);
   the RELEASE countdown (3.0 s in tenths on twos); release: the hooks open one after another, the unit drops away in
   steps, the loads fall to zero, the wing pitches up as it lightens, and the status ends on PAYLOAD RELEASED / 投下.
   In about a third of showings (?v=abort|release pins it) one hook reports a FAULT with about a second to go: the
   countdown freezes, the hooks lock again, the wing climbs away banking, and the status ends held on RELEASE ABORT /
   投下中止.
   The frames, tape backgrounds, labels, the title plate, the carrier's silhouette and the map are one layer drawn
   once a size and era; a frame is a copy of it with the horizon, the moving tape scales, the unit, the readouts and
   the status drawn over it. */
EV('horizon', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    abort = pin === 'abort' || (pin !== 'release' && chance(0.35)),
    sd = rr(0, 99),
    flt = pad(ri(1, 4)),
    clk0 = ri(10, 50) * 60 + ri(0, 59),
    tT0 = Math.round(rr(2.0, 2.5) * 24) * AF, // turbulence
    tT1 = tT0 + Math.round(rr(2.3, 2.7) * 24) * AF,
    tAp = tT1, // approach: the turn onto the drop heading
    tArm = tAp + 0.6,
    tC0 = tAp + Math.round(1.9 * 24) * AF, // the countdown starts
    CD = 3,
    tR = tC0 + CD, // release
    tAb = abort ? tC0 + Math.round(rr(1.7, 2.1) * 24) * AF : 1e9, // hook fault
    fh = ri(0, 3), // the hook that fails
    tEnd = abort ? tAb : tR,
    dur = tEnd + (abort ? 2.8 : 2.4),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    hd0 = ri(240, 300),
    turn = (chance(0.5) ? 1 : -1) * ri(32, 46),
    hdZ = (hd0 + turn + 360) % 360,
    v0 = ri(280, 300),
    vZ = ri(205, 215),
    a0 = ri(84, 96) * 100,
    aZ = ri(55, 64) * 100,
    loads = [0, 1, 2, 3].map(() => rr(296, 324)),
    tot = loads.reduce((a, b) => a + b, 0);
  // turbulence envelope, and the after-release pitch-up / go-around
  const turb = t => (t < tT0 || t > tT1 ? 0 : Math.min(1, (t - tT0) / 0.25, (tT1 - t) / 0.4)),
    turnU = t => sm((t - tAp) / 1.6),
    nz = (t, f, k) => n1(t * f + sd + k * 17.3);
  function att(t) {
    const tb = turb(t),
      bank = Math.sin(Math.PI * clamp((t - tAp) / 1.6, 0, 1)) * 24 * Math.sign(turn);
    let roll = 1.2 * nz(t, 0.8, 1) + tb * (11 * nz(t, 3.1, 2) + 4 * nz(t, 7.3, 3)) + bank,
      pitch = 2 + 0.5 * nz(t, 0.6, 4) + tb * (4 * nz(t, 2.7, 5) + 1.5 * nz(t, 6.1, 6));
    if (t > tAp) pitch -= 3.5 * Math.sin(Math.PI * clamp((t - tAp) / 1.9, 0, 1));
    if (!abort && t > tR) pitch += 4.5 * sm((t - tR) / 0.35) * (1 - 0.4 * sm((t - tR - 0.6) / 1.2));
    if (abort && t > tAb + 0.3) {
      const u = sm((t - tAb - 0.3) / 0.9);
      pitch += 8 * u;
      roll += -Math.sign(turn) * 18 * u;
    }
    return [roll, pitch];
  }
  const hdg = t => {
      let h = hd0 + turn * turnU(t) + 0.6 * nz(t, 0.5, 7) + turb(t) * 3 * nz(t, 2.2, 8);
      if (abort && t > tAb + 0.3) h += -Math.sign(turn) * 14 * sm((t - tAb - 0.3) / 2.2);
      return (h + 720) % 360;
    },
    spd = t => {
      let v = lerp(v0, vZ, sm((t - tAp) / 1.8)) + 1.5 * nz(t, 0.9, 9) + turb(t) * 11 * nz(t, 3.3, 10);
      if (!abort && t > tR) v += 14 * sm((t - tR) / 1.6);
      if (abort && t > tAb + 0.3) v += 22 * sm((t - tAb - 0.3) / 2);
      return v;
    },
    alt = t => {
      let a = lerp(a0, aZ, sm((t - tAp + 0.2) / 2.0)) + 12 * nz(t, 0.7, 11) + turb(t) * 90 * nz(t, 2.4, 12);
      if (!abort && t > tR) a += 260 * sm((t - tR) / 2);
      if (abort && t > tAb + 0.3) a += 900 * sm((t - tAb - 0.3) / 2.4);
      return a;
    },
    gLoad = t => 1 + turb(t) * 0.38 * nz(t, 4.1, 13) + 0.015 * nz(t, 1.3, 14);
  // the hooks: LOCK → ARMED → OPEN (or FAULT, and the rest back to LOCK)
  function hook(i, t) {
    if (abort && t >= tAb) {
      if (i === fh) return 'FAULT';
      return t < tAb + 0.5 + i * 3 * AF ? 'ARMED' : 'LOCK';
    }
    if (t >= tR + i * 2 * AF) return t < tR + i * 2 * AF + AF ? 'WHITE' : 'OPEN';
    if (t >= tArm + i * 4 * AF) return 'ARMED';
    return 'LOCK';
  }
  const HK = { LOCK: 'a', ARMED: 'b', OPEN: 'g', FAULT: 'r', WHITE: 'w' },
    tFall = tR + 7 * AF, // the unit leaves after the last hook opens
    fallY = t => (abort || t < tFall ? 0 : 0.5 * 2600 * Math.pow(quant(t - tFall, 12), 2)),
    load = (i, t) => {
      if (!abort && t >= tR + i * 2 * AF) return t < tFall ? loads[i] * 0.4 : 0;
      return loads[i] * gLoad(t) + turb(t) * 30 * nz(t, 5.1, 20 + i);
    };

  // ---- the route: normalised map coordinates, the DZ the fourth point ----
  const rp = [[rr(-0.04, 0.04), rr(0.6, 0.85)]];
  for (let i = 1; i < 5; i++) {
    const [px, py] = rp[i - 1];
    // the drop zone and the exit stay clear of the distance readout in the top right corner
    rp.push([px + rr(0.2, 0.26), clamp(py + rr(-0.32, 0.22), i >= 3 ? 0.42 : 0.12, 0.88)]);
  }
  const segL = rp.slice(1).map((p, i) => Math.hypot(p[0] - rp[i][0], p[1] - rp[i][1])),
    LT = segL.reduce((a, b) => a + b, 0),
    uDZ = segL.slice(0, 3).reduce((a, b) => a + b, 0) / LT,
    u0 = uDZ * rr(0.42, 0.5),
    routeU = t => {
      const q = quant(t, 12);
      return abort && q > tAb ? lerp(u0, uDZ, tAb / tR) + ((q - tAb) / tR) * (uDZ - u0) : lerp(u0, uDZ, q / tR);
    },
    at = u => {
      let d = u * LT,
        i = 0;
      while (i < segL.length - 1 && d > segL[i]) d -= segL[i++];
      const f = clamp(d / segL[i], 0, 1.4);
      return [lerp(rp[i][0], rp[i + 1][0], f), lerp(rp[i][1], rp[i + 1][1], f), i];
    },
    NMK = rr(150, 190); // nautical miles across the map
  // a coastline: land to one side, two contour rings on it
  const coast = [],
    landL = chance(0.5);
  {
    let x = rr(0.35, 0.65);
    for (let i = 0; i <= 16; i++) {
      coast.push([x, i / 16]);
      x = clamp(x + rr(-0.07, 0.07), 0.2, 0.8);
    }
  }
  const rings = [0, 1].map(() => ({
    x: landL ? rr(0.06, 0.2) : rr(0.8, 0.94),
    y: rr(0.2, 0.8),
    r: rr(0.05, 0.1),
  }));

  // ---- phases of the status band ----
  const PH = [
    [tT0, 'CRUISE', '巡航', 'a'],
    [tT1, 'TURBULENCE', '乱気流', 'b'],
    [tC0, 'DZ APPROACH', '投下進入', 'a'],
    [tEnd, 'RELEASE', '投下秒読み', 'r'],
    [1e9, abort ? 'RELEASE ABORT' : 'PAYLOAD RELEASED', abort ? '投下中止' : '投下', abort ? 'r' : 'g'],
  ];

  // ---- layout, in design units: an L round the flight display ----
  let ps = 1,
    BH = 28;
  function layout(dw, dh, port) {
    const M = 24,
      G = 14,
      y0 = 18,
      y1 = dh - 18;
    if (!port) {
      // the display at the top right; the L down the left side and along the bottom; the title at the bottom left
      const lw = Math.round(dw * 0.34),
        bh = Math.round((y1 - y0) * 0.32),
        ph = y1 - y0 - bh - G,
        px = M + lw + G,
        sh = Math.round(ph * 0.3),
        by = y0 + ph + G,
        lcw = Math.round(clamp((dw - M - px) * 0.27, 220, 300)),
        mx = px + lcw + G;
      return {
        port,
        pfd: [px, y0, dw - M - px, ph],
        pay: [M, y0, lw, ph - sh - G],
        st: [M, y0 + ph - sh, lw, sh],
        ttl: [M, by, lw, bh],
        lds: [px, by, lcw, bh],
        map: [mx, by, dw - M - mx, bh],
      };
    }
    // portrait: the display at the top left; the L down the right side and along the bottom; the title bottom right
    const ra = Math.round(dw * 0.27),
      ph = Math.round((y1 - y0) * 0.44),
      pw = dw - 2 * M - ra - G,
      rx = M + pw + G,
      sh = Math.round(ph * 0.4),
      by = y0 + ph + G,
      bh = y1 - by,
      pa = Math.round((bh - G) * 0.48);
    return {
      port,
      pfd: [M, y0, pw, ph],
      lds: [rx, y0, ra, ph - sh - G],
      st: [rx, y0 + ph - sh, ra, sh],
      pay: [M, by, pw, pa],
      map: [M, by + pa + G, pw, bh - pa - G],
      ttl: [rx, by, ra, bh],
    };
  }
  // the flight display's parts: the tapes run its full height, the heading tape sits under the horizon
  function pfdGeo([x, y, w, h]) {
    const ix = x + 8,
      iy = y + BH + 8,
      iw = w - 16,
      ih = h - BH - 16,
      tw = Math.round(clamp(iw * 0.13, 84, 124)),
      hh = Math.round(clamp(ih * 0.12, 52, 80)),
      lab = 22 * ps,
      th = ih - lab;
    return {
      spd: [ix, iy, tw, th],
      spdL: [ix, iy + th, tw, lab],
      alt: [ix + iw - tw, iy, tw, th],
      altL: [ix + iw - tw, iy + th, tw, lab],
      adi: [ix + tw + 12, iy, iw - 2 * tw - 24, ih - hh - 10],
      hdg: [ix + tw + 12, iy + ih - hh, iw - 2 * tw - 24, hh],
    };
  }
  // the payload panel: the side view above the hook rows, or beside them when the panel is wide and short
  function payGeo([x, y, w, h]) {
    const ix = x + 8,
      iy = y + BH + 8,
      iw = w - 16,
      ih = h - BH - 16;
    if (iw > ih * 2.1) {
      const sw = Math.round(iw * 0.44);
      return { sch: [ix, iy, sw, ih], rows: [ix + sw + 14, iy, iw - sw - 14, ih] };
    }
    const sh = Math.round(ih * 0.42);
    return { sch: [ix, iy, iw, sh], rows: [ix, iy + sh + 10, iw, ih - sh - 10] };
  }
  const mapGeo = ([x, y, w, h]) => [x + 6, y + BH + 6, w - 12, h - BH - 12],
    // the load readouts: four cells down the column
    ldsGeo = ([x, y, w, h]) => {
      const g = 8,
        ch = (h - 3 * g) / 4;
      return [0, 1, 2, 3].map(i => [x, y + i * (ch + g), w, ch]);
    },
    LDS = [
      [`FLT ${flt}`, '飛行時間', 'T+'],
      ['RELEASE T-', '投下秒読み', ''],
      ['LOAD G', '荷重倍数', ''],
      ['TOTAL LOAD', '総重量', 't'],
    ];

  // ---- the static board ----
  function bar([x, y, w], en, jp) {
    FR(x, y, w, BH, A('a'));
    const jf = fM(jp, w * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, x + 10, y + BH * 0.56, fB(en, w - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    T(jp, x + w - 10, y + BH * 0.56, jf, '#000', 'right', 'middle');
  }
  const frame = ([x, y, w, h]) => SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.7), 2);
  // the title plate in the corner opposite the display: solid, the kanji giant (stacked down the column in portrait)
  function title([x, y, w, h], port) {
    const j = '飛行姿勢',
      e = 'FLIGHT ATTITUDE';
    FR(x, y, w, h, A('a'));
    SR(x + 6, y + 6, w - 12, h - 12, '#000', 2);
    if (!port) {
      const m = Math.round(w * 0.06),
        sub = `TRANSPORT WING ${flt} // CARGO UNIT CARRIER // 飛行制御 FLIGHT CONTROL`;
      TS(j, x + m, y + h * 0.36, fM(j, w - 2 * m, h * 0.5), '#000', 2, 'left', 'middle');
      T(e, x + m, y + h * 0.73, fB(e, w - 2 * m, h * 0.19, 900, 0.8), '#000', 'left', 'middle', 0.8);
      T(sub, x + m, y + h * 0.89, fC(sub, w - 2 * m, h * 0.07), '#000', 'left', 'middle');
      return;
    }
    const m = Math.round(w * 0.08),
      cs = Math.min(w * 0.76, (h * 0.66) / 4.2),
      f = FM(cs),
      y0 = y + h * 0.03;
    for (let i = 0; i < 4; i++) TS(j[i], x + w / 2, y0 + cs * 1.05 * (i + 0.5), f, '#000', 2, 'center', 'middle');
    const rest = y + h - 12 - (y0 + cs * 4.2),
      lh = Math.min(rest * 0.26, 64),
      ey = y0 + cs * 4.2 + rest * 0.06;
    ['FLIGHT', 'ATTITUDE'].forEach((s, i) =>
      T(s, x + m, ey + lh * (i + 0.5), fB(s, w - 2 * m, lh, 900, 0.8), '#000', 'left', 'middle', 0.8)
    );
    const sl = [`TRANSPORT WING ${flt}`, 'CARGO UNIT CARRIER', '飛行制御 FLIGHT CONTROL'],
      sf = fC(sl[2], w - 2 * m, Math.min(rest * 0.09, 20));
    sl.forEach((s, i) => T(s, x + m, y + h - 14 - (2 - i) * rest * 0.1, sf, '#000', 'left', 'alphabetic'));
  }
  function tapeLabel([x, y, w, h], en) {
    FR(x, y, w, h, A('a'));
    T(en, x + w / 2, y + h * 0.55, fB(en, w - 10, h * 0.7, 900), '#000', 'center', 'middle');
  }
  function pfdStatic(r) {
    frame(r);
    bar(r, 'PRIMARY FLIGHT DISPLAY // ATTITUDE', '姿勢指示');
    const g = pfdGeo(r);
    for (const t of [g.spd, g.alt, g.hdg]) {
      FR(t[0], t[1], t[2], t[3], A('a', 0.07));
      SR(t[0], t[1], t[2], t[3], A('a', 0.6), 2);
    }
    tapeLabel(g.spdL, 'IAS KT');
    tapeLabel(g.altL, 'ALT FT');
  }
  // the carrier in side view, in the schematic box (kept to a side-view shape when the box is wide): fuselage, nose
  // to the right, tail fin, wing, engines
  const carrier = ([x0, y, w0, h]) => {
    const w = Math.min(w0, h * 2.2),
      x = x0 + (w0 - w) / 2,
      fy = y + h * 0.27,
      fh = Math.max(16, h * 0.13),
      fx = x + w * 0.08,
      fw = w * 0.84;
    return { fx, fy, fw, fh, bx: x + w * 0.24, bw: w * 0.52, by: fy + fh + h * 0.12, bh: h * 0.34 };
  };
  function payStatic(r) {
    frame(r);
    bar(r, 'PAYLOAD // CARGO UNIT 01 // SLING RELEASE', '積載物');
    const { sch, rows } = payGeo(r),
      [x, y, w, h] = sch,
      c = carrier(sch);
    SR(x, y, w, h, A('a', 0.4), 1.5);
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // ground line far below, dashed
    X.strokeStyle = A('a', 0.35);
    X.lineWidth = 2;
    X.setLineDash([10, 8]);
    X.beginPath();
    X.moveTo(x, y + h - 14);
    X.lineTo(x + w, y + h - 14);
    X.stroke();
    X.setLineDash([]);
    // tail fin, fuselage with a rounded nose, the wing and two engines
    X.fillStyle = A('a', 0.25);
    X.strokeStyle = A('a');
    X.lineWidth = 2.5;
    X.beginPath();
    X.moveTo(c.fx + c.fw * 0.02, c.fy);
    X.lineTo(c.fx - c.fw * 0.02, c.fy - c.fh * 1.25);
    X.lineTo(c.fx + c.fw * 0.1, c.fy - c.fh * 1.25);
    X.lineTo(c.fx + c.fw * 0.2, c.fy);
    X.closePath();
    X.fill();
    X.stroke();
    X.beginPath();
    X.moveTo(c.fx, c.fy);
    X.lineTo(c.fx + c.fw - c.fh, c.fy);
    X.arc(c.fx + c.fw - c.fh, c.fy + c.fh / 2, c.fh / 2, -Math.PI / 2, Math.PI / 2);
    X.lineTo(c.fx + c.fw * 0.12, c.fy + c.fh);
    X.closePath();
    X.fill();
    X.stroke();
    FR(c.fx + c.fw * 0.36, c.fy + c.fh * 0.3, c.fw * 0.3, c.fh * 0.22, A('a'));
    T('TRANSPORT', c.fx + c.fw * 0.5, c.fy - 8, FB(Math.min(15 * ps, h * 0.07), 900), A('a'), 'center', 'bottom');
    X.restore();
    // the hook rows' fixed parts
    for (let i = 0; i < 4; i++) {
      const { ry, rh } = rowGeo(rows, i),
        fs = Math.min(
          20 * ps,
          rh * 0.36,
          fit('HOOK 4', z => FB(z, 900), rows[2] * 0.3 - 16, 99)
        );
      SR(rows[0], ry + 2, rows[2], rh - 6, A('a', 0.5), 1.5);
      T('HOOK ' + (i + 1), rows[0] + 10, ry + rh * 0.36, FB(fs, 900), A('a'), 'left', 'middle');
      T('フック' + (i + 1), rows[0] + 10, ry + rh * 0.7, FM(fs * 0.7), A('a', 0.85), 'left', 'middle');
      T('t', rows[0] + rows[2] - 8, ry + rh - 10, FB(fs * 0.7, 900), A('a'), 'right', 'alphabetic');
    }
  }
  const rowGeo = (rows, i) => {
    const rh = rows[3] / 4,
      ry = rows[1] + i * rh,
      [x, , w] = rows;
    return {
      ry,
      rh,
      lamp: [x + w * 0.3, ry + rh * 0.2, w * 0.2, rh * 0.5],
      bar: [x + w * 0.54, ry + rh * 0.3, w * 0.22, rh * 0.34],
      nx: x + w - 22,
      nh: Math.min(rh * 0.5, (w * 0.2) / w7('888', 1)),
    };
  };
  function ldsStatic(r, port) {
    ldsGeo(r).forEach(([x, y, w, h], i) => {
      const [en, jp, u] = LDS[i],
        fs = Math.min(15 * ps, h * 0.24);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.8), 2);
      FR(x + 1, y + 1, 6, h - 2, A('a'));
      // the Japanese at the right, or under the English in the narrow portrait column
      T(en, x + 16, y + 8, fB(en, w * (port ? 0.84 : 0.56), fs, 900), A('a'), 'left', 'top');
      if (port) T(jp, x + 16, y + 12 + fs, fM(jp, w * 0.6, fs * 0.8), A('a', 0.85), 'left', 'top');
      else T(jp, x + w - 10, y + 8, fM(jp, w * 0.36, fs * 0.9), A('a', 0.85), 'right', 'top');
      if (u === 'T+') T(u, x + 16, y + h - 10, FB(Math.min(h * 0.3, 22 * ps), 900), A('a'), 'left', 'alphabetic');
      else if (u) T(u, x + w - 10, y + h - 10, FB(fs, 900), A('a'), 'right', 'alphabetic');
    });
  }
  function mapStatic(r) {
    frame(r);
    bar(r, 'ROUTE // DROP ZONE', '航路図');
    const [x, y, w, h] = mapGeo(r),
      mp = (u, v) => [x + u * w, y + v * h];
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // land
    X.fillStyle = A('a', 0.1);
    X.beginPath();
    X.moveTo(...mp(landL ? 0 : 1, 0));
    for (const p of coast) X.lineTo(...mp(p[0], p[1]));
    X.lineTo(...mp(landL ? 0 : 1, 1));
    X.closePath();
    X.fill();
    X.strokeStyle = A('a', 0.7);
    X.lineWidth = 2;
    X.beginPath();
    coast.forEach((p, i) => (i ? X.lineTo(...mp(p[0], p[1])) : X.moveTo(...mp(p[0], p[1]))));
    X.stroke();
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1.5;
    for (const g of rings)
      for (const k of [1, 0.6]) {
        X.beginPath();
        X.ellipse(...mp(g.x, g.y), g.r * k * w, g.r * k * h * 1.2, 0, 0, Math.PI * 2);
        X.stroke();
      }
    // the grid
    X.strokeStyle = A('a', 0.14);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 1; i < 8; i++) {
      X.moveTo(x + (w * i) / 8, y);
      X.lineTo(x + (w * i) / 8, y + h);
    }
    for (let i = 1; i < 5; i++) {
      X.moveTo(x, y + (h * i) / 5);
      X.lineTo(x + w, y + (h * i) / 5);
    }
    X.stroke();
    // the planned route, dashed, and its waypoints
    X.strokeStyle = A('w', 0.55);
    X.lineWidth = 2;
    X.setLineDash([9, 6]);
    X.beginPath();
    rp.forEach((p, i) => (i ? X.lineTo(...mp(p[0], p[1])) : X.moveTo(...mp(p[0], p[1]))));
    X.stroke();
    X.setLineDash([]);
    const fs = Math.min(15 * ps, h * 0.08);
    rp.forEach((p, i) => {
      if (i === 3) return;
      const [px, py] = mp(p[0], p[1]);
      SR(px - 6, py - 6, 12, 12, A('w'), 2);
      T(i === 4 ? 'EXIT' : 'WP' + pad(i + 1), px + 10, py + 12, FB(fs, 900), A('w', 0.85), 'left', 'top');
    });
    // the drop zone: a ring and a cross
    const [dx, dy] = mp(rp[3][0], rp[3][1]),
      dr = Math.min(w, h) * 0.07;
    X.strokeStyle = A('r');
    X.lineWidth = 2.5;
    X.beginPath();
    X.arc(dx, dy, dr, 0, Math.PI * 2);
    X.moveTo(dx - dr * 1.4, dy);
    X.lineTo(dx + dr * 1.4, dy);
    X.moveTo(dx, dy - dr * 1.4);
    X.lineTo(dx, dy + dr * 1.4);
    X.stroke();
    T('DZ 投下地点', dx + dr + 6, dy - dr - 2, FB(fs, 900), A('r'), 'left', 'bottom');
    X.restore();
    // a scale bar
    const sl = w / 8,
      sy = y + h - 10;
    FR(x + 10, sy - 3, sl, 4, A('a'));
    T(`${Math.round(NMK / 8)} NM`, x + 14 + sl, sy, FB(Math.min(13 * ps, h * 0.07), 800), A('a'), 'left', 'middle');
  }
  function paint(Lo) {
    title(Lo.ttl, Lo.port);
    pfdStatic(Lo.pfd);
    payStatic(Lo.pay);
    mapStatic(Lo.map);
    ldsStatic(Lo.lds, Lo.port);
  }

  // ---- the live parts ----
  function adi([x, y, w, h], roll, pitch) {
    const cx = x + w / 2,
      cy = y + h / 2,
      R = Math.min(w, h) / 2,
      ppd = R / 20,
      big = w + h;
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.translate(cx, cy);
    X.rotate(-roll * D2R);
    X.translate(0, pitch * ppd);
    FR(-big, -big, big * 2, big, A('c', 0.34));
    FR(-big, 0, big * 2, big, A('a', 0.27));
    FR(-big, -1.5, big * 2, 3, A('w'));
    // the pitch ladder: every 5 degrees, labelled every 10, the dives dashed
    const fs = Math.max(12 * ps, R * 0.085);
    X.strokeStyle = A('w');
    X.lineWidth = 2.5;
    for (const dn of [false, true]) {
      X.setLineDash(dn ? [8, 6] : []);
      X.beginPath();
      for (let d = -30; d <= 30; d += 5) {
        if (!d || d < 0 !== dn) continue;
        const yy = -d * ppd,
          l = d % 10 ? R * 0.12 : R * 0.28;
        X.moveTo(-l, yy);
        X.lineTo(l, yy);
        if (!(d % 10)) {
          const e = d > 0 ? R * 0.05 : -R * 0.05;
          X.moveTo(-l, yy);
          X.lineTo(-l, yy + e);
          X.moveTo(l, yy);
          X.lineTo(l, yy + e);
        }
      }
      X.stroke();
    }
    X.setLineDash([]);
    for (let d = -30; d <= 30; d += 10) {
      if (!d) continue;
      const yy = -d * ppd,
        l = R * 0.28;
      T(String(Math.abs(d)), -l - 8, yy, FB(fs, 900), A('w'), 'right', 'middle');
      T(String(Math.abs(d)), l + 8, yy, FB(fs, 900), A('w'), 'left', 'middle');
    }
    X.restore();
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // the roll scale (fixed) and its pointer (turning with the horizon)
    const ra = R * 0.84;
    X.strokeStyle = A('w');
    X.lineWidth = 2.5;
    X.beginPath();
    X.arc(cx, cy, ra, -Math.PI / 2 - 60 * D2R, -Math.PI / 2 + 60 * D2R);
    for (const d of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const a = (d - 90) * D2R,
        l = Math.abs(d) % 30 ? R * 0.05 : R * 0.09;
      X.moveTo(cx + Math.cos(a) * ra, cy + Math.sin(a) * ra);
      X.lineTo(cx + Math.cos(a) * (ra + l), cy + Math.sin(a) * (ra + l));
    }
    X.stroke();
    // the zero mark, a fixed triangle
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(cx, cy - ra);
    X.lineTo(cx - R * 0.04, cy - ra - R * 0.08);
    X.lineTo(cx + R * 0.04, cy - ra - R * 0.08);
    X.closePath();
    X.fill();
    const pa = (-roll - 90) * D2R,
      px = cx + Math.cos(pa) * ra,
      py = cy + Math.sin(pa) * ra,
      nx = Math.cos(pa),
      ny = Math.sin(pa);
    X.fillStyle = Math.abs(roll) > 30 ? A('r') : A('b');
    X.beginPath();
    X.moveTo(px - nx * 2, py - ny * 2);
    X.lineTo(px - nx * R * 0.09 - ny * R * 0.045, py - ny * R * 0.09 + nx * R * 0.045);
    X.lineTo(px - nx * R * 0.09 + ny * R * 0.045, py - ny * R * 0.09 - nx * R * 0.045);
    X.closePath();
    X.fill();
    // the fixed aircraft symbol
    const s = R * 0.3,
      t = Math.max(5, R * 0.035);
    X.fillStyle = A('b');
    X.strokeStyle = '#000';
    X.lineWidth = 2;
    for (const sg of [-1, 1]) {
      X.beginPath();
      X.moveTo(cx + sg * s * 0.35, cy - t / 2);
      X.lineTo(cx + sg * (s * 0.35 + s), cy - t / 2);
      X.lineTo(cx + sg * (s * 0.35 + s), cy + t / 2);
      X.lineTo(cx + sg * (s * 0.35 + t), cy + t / 2);
      X.lineTo(cx + sg * (s * 0.35 + t), cy + t * 2.6);
      X.lineTo(cx + sg * s * 0.35, cy + t * 2.6);
      X.closePath();
      X.fill();
      X.stroke();
    }
    X.fillRect(cx - t / 2, cy - t / 2, t, t);
    X.strokeRect(cx - t / 2, cy - t / 2, t, t);
    X.restore();
    SR(x - 1, y - 1, w + 2, h + 2, A('a'), 2.5);
    // bank and pitch read out in the corners
    const f = FB(Math.max(10, Math.min(16 * ps, R * 0.08)), 900);
    T(
      `BANK ${roll < 0 ? 'L' : 'R'}${pad(Math.round(Math.abs(roll)))}`,
      x + 10,
      y + h - 10,
      f,
      A('w'),
      'left',
      'bottom'
    );
    T(
      `PITCH ${pitch < 0 ? '-' : '+'}${pad(Math.round(Math.abs(pitch)))}`,
      x + w - 10,
      y + h - 10,
      f,
      A('w'),
      'right',
      'bottom'
    );
  }
  // a vertical tape: the scale moving past a fixed value box
  function vtape([x, y, w, h], v, span, minor, lab, fmt, right, bug, K) {
    const cy = y + h / 2,
      pp = h / span,
      fs = Math.min(17 * ps, w * 0.2);
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    const ex = right ? x : x + w,
      dir = right ? 1 : -1;
    for (let m = Math.ceil((v - span / 2) / minor) * minor; m <= v + span / 2; m += minor) {
      const yy = cy - (m - v) * pp,
        mj = Math.round(m / minor) % Math.round(lab / minor) === 0;
      X.moveTo(ex, yy);
      X.lineTo(ex + dir * (mj ? w * 0.22 : w * 0.12), yy);
    }
    X.stroke();
    for (let m = Math.ceil((v - span / 2) / lab) * lab; m <= v + span / 2; m += lab) {
      const yy = cy - (m - v) * pp;
      if (Math.abs(yy - cy) < fs * 1.4) continue;
      T(fmt(m), right ? x + w * 0.3 : x + w * 0.7, yy, FB(fs, 800), A('a'), right ? 'left' : 'right', 'middle');
    }
    // the target bug
    const by = cy - (bug - v) * pp;
    if (by > y - 10 && by < y + h + 10) {
      X.fillStyle = A('c');
      X.beginPath();
      X.moveTo(ex, by);
      X.lineTo(ex + dir * w * 0.14, by - 9);
      X.lineTo(ex + dir * w * 0.14, by + 9);
      X.closePath();
      X.fill();
    }
    X.restore();
    // the value box with its pointer
    const bh = Math.min(h * 0.14, w * 0.42),
      bx = x + 4,
      bw = w - 8;
    FR(bx, cy - bh / 2, bw, bh, '#000');
    SR(bx, cy - bh / 2, bw, bh, A('w'), 2.5);
    X.fillStyle = A('w');
    X.beginPath();
    const tip = right ? x - 8 : x + w + 8,
      base = right ? bx : bx + bw;
    X.moveTo(tip, cy);
    X.lineTo(base, cy - bh * 0.25);
    X.lineTo(base, cy + bh * 0.25);
    X.closePath();
    X.fill();
    const s = fmt(Math.round(v), true),
      nh = Math.min(bh * 0.62, (bw - 12) / w7(s, 1));
    K.num7(s, bx + bw / 2, cy - nh / 2, nh, A('w'), 'center');
  }
  function htape([x, y, w, h], v, bug, K) {
    const cx = x + w / 2,
      pp = w / 70,
      fs = Math.min(16 * ps, h * 0.3),
      top = y + h * 0.42;
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    for (let d = Math.ceil((v - 35) / 5) * 5; d <= v + 35; d += 5) {
      const xx = cx + (d - v) * pp;
      X.moveTo(xx, y + h);
      X.lineTo(xx, y + h - (d % 10 ? h * 0.16 : h * 0.3));
    }
    X.stroke();
    for (let d = Math.ceil((v - 35) / 10) * 10; d <= v + 35; d += 10) {
      const xx = cx + (d - v) * pp;
      if (Math.abs(xx - cx) < h * 0.9) continue;
      T(pad((d + 360) % 360, 3), xx, y + h * 0.55, FB(fs, 800), A('a'), 'center', 'middle');
    }
    let db = bug - v;
    if (db > 180) db -= 360;
    if (db < -180) db += 360;
    const bx = clamp(cx + db * pp, x + 6, x + w - 6);
    X.fillStyle = A('c');
    X.beginPath();
    X.moveTo(bx, y + h - 2);
    X.lineTo(bx - 9, y + h - 16);
    X.lineTo(bx + 9, y + h - 16);
    X.closePath();
    X.fill();
    X.restore();
    // the value box
    const s = pad(Math.round(v) % 360, 3),
      bh = h * 0.56,
      nh = bh * 0.66,
      bw = w7(s, nh) + 24;
    FR(cx - bw / 2, y + 2, bw, bh, '#000');
    SR(cx - bw / 2, y + 2, bw, bh, A('w'), 2.5);
    K.num7(s, cx, y + 2 + (bh - nh) / 2, nh, A('w'), 'center');
    void top;
  }
  function payLive(r, lt, K) {
    const { sch, rows } = payGeo(r),
      [x, y, w, h] = sch,
      c = carrier(sch),
      dy = fallY(lt),
      hs = [0, 1, 2, 3].map(i => hook(i, lt));
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // slings from the belly to the unit while any hook holds it
    const hx = i => c.bx + c.bw * (0.12 + i * 0.253);
    if (dy === 0) {
      X.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        X.strokeStyle = A(HK[hs[i]]);
        X.beginPath();
        X.moveTo(hx(i), c.fy + c.fh);
        X.lineTo(hx(i), c.by);
        X.stroke();
      }
    }
    // the unit: a hatched box
    if (c.by + dy < y + h) {
      const by = c.by + dy;
      FR(c.bx, by, c.bw, c.bh, '#000');
      stripes(c.bx, by, c.bw, c.bh, A('b', 0.3), 9, 0);
      SR(c.bx, by, c.bw, c.bh, A('b'), 3);
      const lf = Math.min(c.bh * 0.3, c.bw * 0.14);
      FR(c.bx + c.bw * 0.12, by + c.bh * 0.5 - lf * 0.75, c.bw * 0.76, lf * 1.5, '#000');
      TI('UNIT 01', c.bx + c.bw / 2, by + c.bh * 0.5, FB(lf, 900), A('b'), 'center', 'middle');
      if (dy > 0) {
        // falling: chevrons under it
        X.fillStyle = A('g');
        for (let k = 0; k < 2; k++) {
          const cy = by + c.bh + 10 + k * 14,
            cx = c.bx + c.bw / 2;
          X.beginPath();
          X.moveTo(cx - 14, cy);
          X.lineTo(cx, cy + 9);
          X.lineTo(cx + 14, cy);
          X.lineTo(cx + 14, cy + 5);
          X.lineTo(cx, cy + 14);
          X.lineTo(cx - 14, cy + 5);
          X.closePath();
          X.fill();
        }
      }
    }
    // the hooks on the belly
    for (let i = 0; i < 4; i++) {
      const k = HK[hs[i]],
        on = hs[i] !== 'FAULT' || flip(lt, 6);
      FR(hx(i) - 7, c.fy + c.fh - 2, 14, 12, on ? A(k) : '#000');
      SR(hx(i) - 7, c.fy + c.fh - 2, 14, 12, A(k), 2);
    }
    if (dy > 0) {
      const f = FB(Math.min(18 * ps, h * 0.09), 900);
      T('SEPARATION 分離', x + w / 2, y + h - 22, f, A('g'), 'center', 'bottom');
    }
    X.restore();
    // the hook rows
    for (let i = 0; i < 4; i++) {
      const g = rowGeo(rows, i),
        st = hs[i],
        k = HK[st],
        [lx, ly, lw, lh] = g.lamp,
        blinkOff =
          (st === 'FAULT' && !flip(lt, 6)) || (st === 'ARMED' && lt < tArm + i * 4 * AF + 6 * AF && !flip(lt, 12));
      if (!blinkOff) {
        FR(lx, ly, lw, lh, A(k));
        T(
          st === 'WHITE' ? 'OPEN' : st,
          lx + lw / 2,
          ly + lh / 2,
          FB(Math.min(lh * 0.6, lw * 0.22), 900),
          '#000',
          'center',
          'middle'
        );
      } else SR(lx + 1, ly + 1, lw - 2, lh - 2, A(k), 2);
      const v = load(i, lt),
        [bx, by, bw, bh] = g.bar,
        n = Math.round(clamp(v / 420, 0, 1) * 10);
      X.fillStyle = v > 380 ? A('r') : A('a');
      X.beginPath();
      for (let j = 0; j < n; j++) X.rect(bx + (j * bw) / 10 + 1, by, bw / 10 - 2, bh);
      X.fill();
      SR(bx, by - 2, bw, bh + 4, A('a', 0.5), 1);
      K.num7(pad(Math.round(v), 3), g.nx, g.ry + (g.rh - g.nh) / 2 - 2, g.nh, v > 380 ? A('r') : A('w'), 'right');
    }
  }
  function mapLive(r, lt, K) {
    const [x, y, w, h] = mapGeo(r),
      mp = (u, v) => [x + u * w, y + v * h],
      u = routeU(lt),
      [ax, ay, si] = at(u);
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // the track flown so far
    X.strokeStyle = A('b');
    X.lineWidth = 3.5;
    X.beginPath();
    const [sx, sy] = at(0);
    X.moveTo(...mp(sx, sy));
    for (let i = 1; i <= si; i++) X.lineTo(...mp(rp[i][0], rp[i][1]));
    X.lineTo(...mp(ax, ay));
    X.stroke();
    // the aircraft: a triangle pointing along its leg
    const [p0, p1] = [rp[si], rp[si + 1]],
      a = Math.atan2((p1[1] - p0[1]) * h, (p1[0] - p0[0]) * w),
      [px, py] = mp(ax, ay),
      s = Math.min(w, h) * 0.05;
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(px + Math.cos(a) * s, py + Math.sin(a) * s);
    X.lineTo(px + Math.cos(a + 2.5) * s * 0.7, py + Math.sin(a + 2.5) * s * 0.7);
    X.lineTo(px + Math.cos(a - 2.5) * s * 0.7, py + Math.sin(a - 2.5) * s * 0.7);
    X.closePath();
    X.fill();
    // the drop zone box, blinking during the countdown (a small element)
    if (lt >= tC0 && lt < tEnd + 1 && flip(lt, 6)) {
      const [dx, dy] = mp(rp[3][0], rp[3][1]),
        dr = Math.min(w, h) * 0.11;
      SR(dx - dr, dy - dr, dr * 2, dr * 2, abort && lt >= tAb ? A('r') : A('w'), 2.5);
    }
    X.restore();
    // distance to the drop zone
    const dn = Math.max(0, (uDZ - u) * LT * NMK),
      s7 = dn.toFixed(1).padStart(4, '0'),
      nh = Math.min(h * 0.13, 30 * ps),
      fs = Math.min(14 * ps, h * 0.08);
    FR(x + w - w7(s7, nh) - 70 * ps, y + 4, w7(s7, nh) + 66 * ps, nh + fs + 16, '#000');
    T('DIST TO DZ', x + w - 8, y + 8, FB(fs, 900), A('a'), 'right', 'top');
    K.num7(s7, x + w - 8 - 34 * ps, y + 12 + fs, nh, dn < 1 ? A('r') : A('w'), 'right');
    T('NM', x + w - 8, y + 12 + fs + nh, FB(fs, 900), A('a'), 'right', 'bottom');
  }
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) {
        if (fitMemo.size > 200) fitMemo.clear();
        fitMemo.set(key, fit(s, ff, w, h, sx));
      }
      return fitMemo.get(key);
    },
    mwMemo = new Map(),
    mwK = (s, f) => {
      const key = `${s}|${f}|${fontKey()}`;
      if (!mwMemo.has(key)) {
        if (mwMemo.size > 200) mwMemo.clear();
        mwMemo.set(key, MW(s, f));
      }
      return mwMemo.get(key);
    };
  const cdLeft = lt => Math.max(0, abort && lt >= tAb ? tR - tAb : tR - quant(lt, 12));
  // the load readouts: flight clock, release countdown, load factor, total load
  function ldsLive(r, lt, q, K) {
    const cells = ldsGeo(r),
      f = Math.floor(lt * 24) + clk0 * 24,
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      on = lt >= tC0,
      red = abort && lt >= tAb,
      gv = gLoad(q),
      tl = [0, 1, 2, 3].reduce((a, i) => a + load(i, lt), 0),
      V = [
        [clk, A('w'), 1],
        [on ? cdLeft(lt).toFixed(1) : '-.-', red ? A('r') : on ? A('w') : A('a', 0.5), !red || flip(lt, 3)],
        [gv.toFixed(2), Math.abs(gv - 1) > 0.25 ? A('r') : A('w'), 1],
        [pad(Math.round(tl), 4), tl < 1 ? A('g') : A('w'), 1],
      ];
    cells.forEach(([x, y, w, h], i) => {
      const [s, col, show] = V[i],
        uw = i === 0 ? 40 * ps : i === 3 ? 22 * ps : 4,
        nh = Math.min(h * 0.46, (w - 26 - uw) / w7(i === 0 ? '00:00:00' : s, 1));
      if (show) K.num7(s, x + w - 10 - (i === 0 ? 0 : uw), y + h - nh - 9, nh, col, 'right');
    });
  }
  // the status, a stamp box in the L's elbow: a STATUS tab with the phase count, the phase in English and Japanese,
  // the release countdown in big segments, hazard stripes through the turbulence; solid on the final state
  function status([x, y, w, h], lt, K, port) {
    const i = PH.findIndex(p => lt < p[0]),
      [, en, jp, k] = PH[i],
      tBeg = i ? PH[i - 1][0] : 0,
      fin = i === PH.length - 1,
      cd = en === 'RELEASE',
      inv = fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : false,
      blank = i > 0 && lt - tBeg < 2 * AF,
      c = inv ? '#000' : A(k),
      hd = Math.round(Math.min(h * (port ? 0.13 : 0.2), 40 * ps)),
      sc = pad(i + 1) + '/' + pad(PH.length);
    FR(x, y, w, h, inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    FR(x + 6, y + 6, w - 12, hd, c);
    const tc = inv ? A(k) : '#000',
      tk = port ? 0.8 : 1,
      tf = FB(Math.round(hd * 0.62 * tk), 900);
    TI('STATUS', x + 14, y + 6 + hd * 0.54, tf, tc, 'left', 'middle');
    TI('状況', x + 20 + mwK('STATUS', tf), y + 6 + hd * 0.54, FM(Math.round(hd * 0.56 * tk)), tc, 'left', 'middle');
    TI(sc, x + w - 14, y + 6 + hd * 0.54, FB(Math.round(hd * 0.5 * tk), 800), tc, 'right', 'middle');
    if (blank) return;
    const bx = x + 18,
      bw = w - 36,
      by = y + 6 + hd,
      bh = y + h - 8 - by;
    if (!port) {
      // line 1: the phase (and the countdown); line 2: the Japanese, and stripes through the turbulence
      const l1 = by + bh * 0.4,
        l2 = by + bh * 0.8,
        fs = fitK(en, z => FB(z, 900), bw * (cd ? 0.44 : 1), bh * 0.46, 0.84, 'en');
      TI(en, bx, l1, FB(fs, 900), c, 'left', 'middle', 0.84);
      if (cd) {
        const nh = bh * 0.44,
          tf2 = FB(Math.round(nh * 0.8), 900),
          jx = bx + mwK(en, FB(fs, 900)) * 0.84 + 24;
        TI('T-', jx, l1, tf2, c, 'left', 'middle');
        K.num7(cdLeft(lt).toFixed(1), jx + mwK('T-', tf2) + 10, l1 - nh / 2, nh, A('w'), 'left');
      }
      const js = fitK(jp, z => FM(z), bw * 0.5, bh * 0.3, 1, 'jp'),
        jw = mwK(jp, FM(js));
      TI(jp, bx, l2, FM(js), c, 'left', 'middle', 1, 1);
      if (k === 'b') stripes(bx + jw + 24, l2 - bh * 0.15, bw - jw - 24, bh * 0.3, c, 14, Math.floor(lt * 12) * 7);
      return;
    }
    // portrait: the phase a word a line, the Japanese, then the countdown or the stripes
    const lh = bh * (cd ? 0.2 : 0.24),
      words = en.split(' '),
      fs = Math.min(...words.map(wd => fitK(wd, z => FB(z, 900), bw, lh, 0.84, 'pw')));
    let yy = by + 10;
    for (const wd of words) {
      TI(wd, bx, yy + fs * 0.5, FB(fs, 900), c, 'left', 'middle', 0.84);
      yy += fs * 1.04;
    }
    const js = fitK(jp, z => FM(z), bw, bh * 0.16, 1, 'pj');
    TI(jp, bx, yy + js * 0.66, FM(js), c, 'left', 'middle', 1, 1);
    yy += js * 1.4;
    if (cd) {
      const nh = Math.min(bh * 0.2, (bw - 60) / w7('0.0', 1));
      TI('T-', bx, yy + nh / 2, FB(Math.round(nh * 0.7), 900), c, 'left', 'middle');
      K.num7(cdLeft(lt).toFixed(1), bx + bw, yy, nh, A('w'), 'right');
    } else if (k === 'b') stripes(bx, y + h - 14 - bh * 0.16, bw, bh * 0.16, c, 14, Math.floor(lt * 12) * 7);
  }

  const K = kit();
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('turb', lt >= tT0, () => sfx('radio'));
      once('ap', lt >= tAp, () => sfx('relay'));
      for (let i = 0; i < 4; i++) once('arm' + i, lt >= tArm + i * 4 * AF, () => chatS('relay'));
      once('cd', lt >= tC0, () => sfx('stamp'));
      for (let s = CD - 1; s >= 0; s--)
        once('s' + s, lt >= tR - s - 1e-6 && lt < tAb && s > 0, () => chatS('tick', s === 1));
      if (abort) once('ab', lt >= tAb, () => (sfx('ng'), sfx('alarm')));
      else {
        once('rel', lt >= tR, () => sfx('stamp'));
        once('fall', lt >= tFall, () => sfx('lock'));
        once('ok', lt >= tR + 0.6, () => sfx('ok'));
      }

      const [dw, dh, port] = space();
      ps = port ? 1.35 : 1;
      BH = 28 * ps;
      const Lo = layout(dw, dh, port),
        q = quant(lt, 12),
        [roll, pitch] = att(q);
      K.layer(dw, dh, () => paint(Lo));
      const g = pfdGeo(Lo.pfd);
      adi(g.adi, roll, pitch);
      vtape(g.spd, spd(q), 80, 10, 20, (m, box) => (box ? pad(m, 3) : String(m)), false, vZ, K);
      vtape(g.alt, alt(q), 1000, 100, 200, (m, box) => (box ? pad(m, 5) : String(m)), true, aZ, K);
      htape(g.hdg, hdg(q), hdZ, K);
      payLive(Lo.pay, lt, K);
      mapLive(Lo.map, lt, K);
      ldsLive(Lo.lds, lt, q, K);
      status(Lo.st, lt, K, port);
      X.restore();
    },
  });
});
