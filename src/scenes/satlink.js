import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, quant, ri, rr, strobe } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;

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
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}

/* The static board (an opaque layer at device resolution, copied 1:1, which also clears the frame) and a cache of
   seven-segment digits drawn as small pictures, both keyed to the canvas size, the scale, the era and the font state
   (as in cardio.js). */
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
  // seven-segment text with '.', ':' and '-'; returns the width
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
const cw7 = (ch, h) => (ch === '.' ? 0.22 : ch === ':' ? 0.3 : 0.52) * h,
  w7 = (s, h) => [...s].reduce((a, ch) => a + cw7(ch, h) + h * 0.14, -h * 0.14);

const RE = 6371, // km
  ALT = 800, // the satellites' altitude, km
  D2R = Math.PI / 180,
  wrap = a => ((((a + 180) % 360) + 360) % 360) - 180,
  // the slant range to a satellite at elevation el (degrees), km
  slant = el => Math.sqrt((RE + ALT) ** 2 - (RE * Math.cos(el * D2R)) ** 2) - RE * Math.sin(el * D2R);
// a square spiral of search points around the predicted position: (0,0), (1,0), (1,1), (0,1), (-1,1) …
const SPIRAL = (() => {
  const o = [[0, 0]];
  let x = 0,
    y = 0,
    d = 0,
    n = 1;
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  while (o.length < 40) {
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < n; i++) {
        x += dirs[d][0];
        y += dirs[d][1];
        o.push([x, y]);
      }
      d = (d + 1) % 4;
    }
    n++;
  }
  return o;
})();

/* Satellite uplink (衛星通信): an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot.
   Layout G (L-shape): the polar sky plot large in the top-left corner (azimuth around, elevation inward, the terrain
   mask with a callout on its ridge, two low-orbit relay satellites' passes as dotted arcs, the dish's reticle with a
   leader to the servo panel); the panels wrap round it in an L: down its right the antenna servo (azimuth and
   elevation, actual over commanded, with a ±5° boresight magnifier) and the link budget (EIRP, path loss,
   atmosphere, G/T, C/N0 and margin as cell ladders), along its bottom the lock chain (carrier, bit sync, frame sync,
   uplink) and the pass schedule (both passes' elevation against time, the handover marked). The status is a stamp
   box in the L's elbow, and 衛星通信 is giant in the opposite (bottom-right) corner with the English and the elapsed
   clock. Portrait: the lock chain and the status stamp down the plot's right, the servo, budget and passes under it,
   the title across the bottom.
   The arc: the dish slews from stow onto the first satellite in servo steps on twos, the reticle's brackets snap in,
   the lock chain fills lamp by lamp and the whole plot inverts on hard two-cel flips; it tracks while the satellite
   sinks toward the mask and its margin runs out; at the handover a 衛星切替 plate cuts in over the plot and the dish
   swings to the second satellite, locks again, and the plot inverts and holds green under 回線確立 /
   LINK ESTABLISHED. In about a third of showings (?v=reacq; ?v=clean pins the other) the second satellite is not
   where its ephemeris put it: 信号喪失 / SIGNAL LOST (the stamp swapping red and black at 2.5 a second), the reticle
   turns red and walks a square search spiral (drawn in the magnifier) until the carrier turns up, then 再捕捉 /
   REACQUIRED and the same ending.
   The dish's path is simulated once in the factory on a 1/12 s grid, so every frame and capture is a lookup.
   Cost: the plot's lines, the mask, the dotted passes, the panels' frames, scales and labels are one layer drawn once
   a size, era and font state; a frame is a copy of it with a few polylines, the reticle, lit cells, cached
   seven-segment digits and cached words (the inverted plot redraws its lines in black for the frames it shows). */
EV('satlink', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    reacq = pin === 'reacq' || (pin !== 'clean' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    stn = ri(2, 9),
    nA = `NV-${pad(ri(1, 19))}`,
    nB = `NV-${pad(ri(20, 39))}`,
    tHO = snap(rr(5.8, 6.4)),
    // the first pass: it sets past the handover
    eA = rr(50, 76),
    dA = (chance(0.5) ? 1 : -1) * rr(130, 180),
    azRA = rr(0, 360),
    vA = rr(0.045, 0.058),
    uHA = 1 - Math.asin(11 / eA) / Math.PI,
    // the second rises on the same side of the sky
    eB = rr(45, 70),
    dB = (chance(0.5) ? 1 : -1) * rr(120, 170),
    vB = rr(0.045, 0.058),
    uHB = Math.asin(14 / eB) / Math.PI,
    azRB = azRA + dA + (chance(0.5) ? 1 : -1) * rr(35, 70) - uHB * dB,
    NS = ri(9, 13), // reacq: the spiral step where the carrier turns up
    SSTEP = 0.8, // degrees between search points
    off = reacq ? [SPIRAL[NS][0] * SSTEP, SPIRAL[NS][1] * SSTEP] : [0, 0],
    // the terrain mask: elevation every 15° of azimuth
    mk = Array.from({ length: 24 }, (_, i) => 2 + 6 * hash(i * 3.7 + sd) + (Math.abs(i - 7) < 2 ? 4 : 0)),
    mask = az => {
      const f = ((((az % 360) + 360) % 360) / 15) % 24,
        i = Math.floor(f);
      return lerp(mk[i], mk[(i + 1) % 24], f - i);
    };
  const pass = (azR, d, em, u) => ({ az: azR + d * u, el: em * Math.sin(Math.PI * u) }),
    uA = t => uHA + (t - tHO) * vA,
    uB = t => uHB + (t - tHO) * vB,
    satA = t => pass(azRA, dA, eA, uA(t)),
    satB = t => pass(azRB, dB, eB, uB(t)), // as predicted
    satBx = t => {
      const p = satB(t);
      return { az: p.az + off[0], el: p.el + off[1] };
    };

  // ---- the dish, simulated on twos ----
  const SR12 = 12,
    MAXT = 24,
    DA = [],
    DE = [],
    GA = [], // the commanded position
    GE = [];
  let tA = null,
    tB = null,
    tF = null;
  {
    const a0 = satA(0);
    let az = a0.az + (chance(0.5) ? 1 : -1) * rr(70, 120),
      el = 88;
    for (let k = 0; k <= MAXT * SR12; k++) {
      const t = k / SR12;
      let g;
      if (t < tHO) g = satA(t);
      else if (reacq && tB !== null && tF === null) {
        const s = Math.min(NS, Math.floor((k - Math.round(tB * SR12)) / 2)),
          p = satB(t);
        g = { az: p.az + SPIRAL[s][0] * SSTEP, el: p.el + SPIRAL[s][1] * SSTEP };
      } else g = tF !== null ? satBx(t) : satB(t);
      DA.push(az);
      DE.push(el);
      GA.push(g.az);
      GE.push(g.el);
      const da = wrap(g.az - az),
        de = g.el - el,
        err = Math.hypot(da, de);
      if (tA === null && t < tHO && err < 0.4) tA = snap(t);
      if (tB === null && t >= tHO && err < 0.4) tB = snap(t);
      if (reacq && tB !== null && tF === null && k >= Math.round(tB * SR12) + NS * 2 + 1 && err < 0.4) tF = snap(t);
      az += clamp(da, -6, 6);
      el += clamp(de, -3.5, 3.5);
    }
    tA = tA ?? 2;
    tB = tB ?? tHO + 1.5;
    tF = reacq ? (tF ?? tB + 2) : tB;
  }
  const LK = 4 * AF, // between lamps
    tLA = tA + 4 * LK + 2 * AF,
    tLB = tF + 4 * LK + 2 * AF,
    dur = tLB + 2.3,
    dish = t => {
      const k = clamp(Math.floor(t * SR12 + 1e-6), 0, DA.length - 1);
      return { az: DA[k], el: DE[k], gaz: GA[k], gel: GE[k] };
    },
    // the lamps of the lock chain: 0 off, 1 lit (green), for lamp i at time t
    lamp = (i, t) => (t >= tA + (i + 1) * LK && t < tHO) || t >= tF + (i + 1) * LK,
    linked = t => (t >= tLA - 2 * AF && t < tHO) || t >= tLB - 2 * AF,
    target = t => (t < tHO ? satA(t) : tF !== null && t >= tF ? satBx(t) : satB(t)),
    searching = t => reacq && t >= tB && t < tF;
  // the link budget for the target at elevation el
  const EIRP = rr(66, 70),
    GT = rr(11, 14),
    REQ = rr(112, 114),
    budget = (el, t) => {
      const q = Math.floor(t * 4),
        j = k => (hash(q * 1.7 + k * 9.1 + sd) - 0.5) * 0.3,
        e = Math.max(1, el),
        fs = 92.45 + 20 * Math.log10(30) + 20 * Math.log10(slant(e)),
        at = Math.min(9.5, 1.3 / Math.sin(e * D2R)),
        cn = EIRP - fs - at + GT + 228.6;
      return [EIRP + j(1), fs + j(2), at + j(3), GT + j(4), cn + j(5), cn - REQ + j(6)];
    };

  const PH = [
    [tA, 'ACQUIRING', '捕捉中', 'a'],
    [tLA, 'SYNCHRONIZING', '同期中', 'b'],
    [tHO, `TRACKING ${nA}`, '追尾中', 'a'],
    [tB, 'HANDOVER', '衛星切替', 'b'],
    ...(reacq
      ? [
          [tF, 'SIGNAL LOST', '信号喪失', 'r'],
          [tLB, 'REACQUIRED', '再捕捉', 'b'],
        ]
      : [[tLB, 'SYNCHRONIZING', '同期中', 'b']]),
    [1e9, 'LINK ESTABLISHED', '回線確立', 'g'],
  ];

  // ---- layout, in design units (G, L-shape): the sky plot large in the top-left corner; the servo and the link
  // budget down its right, the lock chain and the passes along its bottom; the status stamp in the L's elbow and the
  // giant 衛星通信 in the opposite (bottom-right) corner. Portrait: the lock chain and the status down the plot's right,
  // the servo, budget and passes under it, the title across the bottom. ----
  let ps = 1,
    TB = 22;
  function layout(dw, dh, port) {
    const M = 24,
      G = 12;
    if (!port) {
      const BLH = 196,
        R = Math.round(Math.min((dh - 2 * M - 72 - BLH - G) / 2, (dw - 2 * M) * 0.21)),
        PX = M + 72 + 2 * R,
        x0 = PX + G,
        w0 = dw - M - x0,
        by = dh - M - BLH;
      return {
        port,
        R,
        cx: M + 36 + R,
        cy: M + 36 + R,
        servo: [x0, M, w0, 236],
        bud: [x0, M + 236 + G, w0, 270],
        status: [x0, M + 518 + G, w0, by - G - (M + 518 + G)],
        lock: [M, by, PX - M, 70],
        pass: [M, by + 70 + G, PX - M, BLH - 70 - G],
        title: [x0, by, w0, BLH],
        lockV: false,
      };
    }
    const Wd = dw - 2 * M,
      R = Math.round(clamp((dh - 700) / 2.6, 190, 262)),
      PX = M + 68 + 2 * R,
      PB = M + 80 + 2 * R,
      x0 = PX + G,
      w0 = dw - M - x0,
      LKH = Math.round((PB - M - G) * 0.58),
      TH = Math.round(clamp(dh * 0.12, 120, 220)),
      y = PB + G,
      av = dh - M - TH - G - y - 2 * G,
      hs = Math.round(av * 0.3),
      hb = Math.round(av * 0.42);
    return {
      port,
      R,
      cx: M + 34 + R,
      cy: M + 40 + R,
      lock: [x0, M, w0, LKH],
      status: [x0, M + LKH + G, w0, PB - (M + LKH + G)],
      servo: [M, y, Wd, hs],
      bud: [M, y + hs + G, Wd, hb],
      pass: [M, y + hs + hb + 2 * G, Wd, av - hs - hb],
      title: [M, dh - M - TH, Wd, TH],
      lockV: true,
    };
  }
  // a panel: a thin frame with a filled tab at its top left (English and Japanese); its contents go inside
  const tabIn = ([x, y, w, h]) => [x + 10, y + TB + 8, w - 20, h - TB - 14];
  function panel([x, y, w, h], en, jp) {
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.7), 2);
    const ef = FB(TB * 0.62, 900),
      jf = FM(TB * 0.62),
      tw = MW(en, ef) + MW(jp, jf) + 34;
    FR(x, y, Math.min(w, tw), TB, A('a'));
    T(en, x + 10, y + TB * 0.55, ef, '#000', 'left', 'middle');
    T(jp, x + Math.min(w, tw) - 10, y + TB * 0.55, jf, '#000', 'right', 'middle');
  }

  // the sky plot: north up, azimuth clockwise, the horizon on the rim and the zenith in the middle
  const sp = (g, az, el) => {
    const r = g.R * (1 - clamp(el, 0, 90) / 90);
    return [g.cx + r * Math.sin(az * D2R), g.cy - r * Math.cos(az * D2R)];
  };
  function track(g, s, u0, u1) {
    const n = Math.max(2, Math.ceil((u1 - u0) * 60));
    for (let i = 0; i <= n; i++) {
      const p = s(u0 + ((u1 - u0) * i) / n),
        [x, y] = sp(g, p.az, p.el);
      if (i) X.lineTo(x, y);
      else X.moveTo(x, y);
    }
  }
  const pA = u => pass(azRA, dA, eA, u),
    pB = u => pass(azRB, dB, eB, u);
  // the plot's lines: rings, spokes, the mask's profile and the two passes (dashed), in one ink
  function discLines(g, ink, fillMask) {
    if (fillMask) {
      X.beginPath();
      X.arc(g.cx, g.cy, g.R, 0, Math.PI * 2);
      for (let az = 360; az >= 0; az -= 5) {
        const [x, y] = sp(g, az, mask(az));
        if (az === 360) X.moveTo(x, y);
        else X.lineTo(x, y);
      }
      X.closePath();
      X.fillStyle = A('a', 0.22);
      X.fill('evenodd');
    }
    X.strokeStyle = ink(0.75);
    X.lineWidth = 1.5;
    X.beginPath();
    for (let az = 0; az <= 360; az += 5) {
      const [x, y] = sp(g, az, mask(az));
      if (az) X.lineTo(x, y);
      else X.moveTo(x, y);
    }
    X.stroke();
    X.strokeStyle = ink(0.35);
    X.lineWidth = 1;
    X.beginPath();
    for (let az = 0; az < 360; az += 30) {
      X.moveTo(g.cx, g.cy);
      const [x, y] = sp(g, az, 0);
      X.lineTo(x, y);
    }
    for (const el of [30, 60]) {
      X.moveTo(g.cx + g.R * (1 - el / 90), g.cy);
      X.arc(g.cx, g.cy, g.R * (1 - el / 90), 0, Math.PI * 2);
    }
    X.stroke();
    X.strokeStyle = ink(1);
    X.lineWidth = 3;
    X.beginPath();
    X.arc(g.cx, g.cy, g.R, 0, Math.PI * 2);
    X.stroke();
    X.lineWidth = 2;
    X.setLineDash([3, 7]);
    X.beginPath();
    track(g, pA, 0, 1);
    track(g, pB, 0, 1);
    X.stroke();
    X.setLineDash([]);
  }

  // ---- the panels ----
  const servoGeo = r => {
    const a = tabIn(r),
      ri = Math.min(a[3] * 0.5, a[2] * 0.18),
      rw = a[2] - 2 * ri - 24,
      rh = a[3] / 2,
      lw = Math.min(rw * 0.18, 80 * ps),
      uw = 40 * ps,
      nh = Math.min(rh * 0.6, (rw - lw - uw - 10) / w7('888.88', 1));
    return {
      a,
      ri,
      ix: a[0] + a[2] - ri - 2,
      iy: a[1] + a[3] / 2,
      rw,
      rh,
      lw,
      uw,
      nh,
      ch: Math.min(rh * 0.26, nh * 0.42),
    };
  };
  function servoStatic(r) {
    panel(r, 'ANTENNA SERVO // BORESIGHT', 'アンテナ駆動');
    const g = servoGeo(r),
      x = g.a[0];
    [
      ['AZ', '方位角'],
      ['EL', '仰角'],
    ].forEach(([en, jp], i) => {
      const ry = g.a[1] + i * g.rh;
      T(en, x, ry + g.rh * 0.32, fB(en, g.lw, g.rh * 0.42, 900), A('a'), 'left', 'middle');
      T(jp, x, ry + g.rh * 0.7, fM(jp, g.lw, g.rh * 0.22), A('a', 0.85), 'left', 'middle');
      T('DEG', x + g.rw, ry + g.nh, FB(Math.min(14 * ps, g.nh * 0.4), 900), A('a'), 'right', 'alphabetic');
      T('CMD', x + g.lw + 8, ry + g.nh + 4 + g.ch / 2, FB(g.ch * 0.8, 900), A('a', 0.8), 'left', 'middle');
      if (i === 0) FR(x, ry + g.rh - 1, g.rw, 1.5, A('a', 0.3));
    });
    // the magnifier: the boresight's ±5°
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    X.arc(g.ix, g.iy, g.ri, 0, Math.PI * 2);
    X.stroke();
    X.strokeStyle = A('a', 0.4);
    X.lineWidth = 1;
    X.beginPath();
    X.arc(g.ix, g.iy, g.ri / 2, 0, Math.PI * 2);
    X.moveTo(g.ix - g.ri, g.iy);
    X.lineTo(g.ix + g.ri, g.iy);
    X.moveTo(g.ix, g.iy - g.ri);
    X.lineTo(g.ix, g.iy + g.ri);
    X.stroke();
    T('±5°', g.ix + g.ri * 0.72, g.iy + g.ri * 0.86, FB(12 * ps, 800), A('a', 0.8), 'left', 'top');
  }
  const f2 = v => (v < 0 ? '-' : ' ') + pad(Math.abs(v).toFixed(2), 6);
  function servoLive(r, lt, K) {
    const g = servoGeo(r),
      d = dish(lt),
      slew = Math.hypot(wrap(d.gaz - d.az), d.gel - d.el) > 1,
      srch = searching(lt);
    [
      [((d.az % 360) + 360) % 360, ((d.gaz % 360) + 360) % 360],
      [d.el, d.gel],
    ].forEach(([v, c], i) => {
      const ry = g.a[1] + i * g.rh,
        ex = g.a[0] + g.rw - g.uw;
      K.num7(f2(v), ex, ry, g.nh, slew ? A('b') : A('w'), 'right');
      K.num7(f2(c), ex, ry + g.nh + 4, g.ch, A('a', 0.85), 'right');
    });
    // the magnifier: the command (open square) and the carrier (solid) against the boresight
    const sc = g.ri / 5,
      tg = target(lt),
      inC = (dx, dy) => Math.hypot(dx, dy) < 4.6,
      dx = wrap(d.gaz - d.az),
      dy = d.gel - d.el;
    if (inC(dx, dy)) SR(g.ix + dx * sc - 6, g.iy - dy * sc - 6, 12, 12, A('b'), 2);
    const hx = wrap(tg.az - d.az),
      hy = tg.el - d.el,
      heard = lt < tHO ? lt >= tA : lt >= tF;
    if (heard && inC(hx, hy)) FR(g.ix + hx * sc - 5, g.iy - hy * sc - 5, 10, 10, A('g'));
    if (srch) {
      const s = Math.min(NS, Math.floor((Math.floor(lt * SR12 + 1e-6) - Math.round(tB * SR12)) / 2)),
        o = SPIRAL[Math.max(0, s)];
      X.strokeStyle = A('r');
      X.lineWidth = 2;
      X.beginPath();
      for (let i = 0; i <= Math.max(0, s); i++) {
        const px = g.ix + (SPIRAL[i][0] - o[0]) * SSTEP * sc,
          py = g.iy - (SPIRAL[i][1] - o[1]) * SSTEP * sc;
        if (i) X.lineTo(px, py);
        else X.moveTo(px, py);
      }
      X.stroke();
    }
    const [s, k] = srch
      ? ['SEARCH 探索', 'r']
      : slew
        ? ['SLEW 旋回', 'b']
        : linked(lt)
          ? ['ON TARGET', 'g']
          : ['LOCKING', 'a'];
    if (k !== 'r' || flip(lt, 3))
      TI(s, g.ix - g.ri - 10, g.a[1] + g.a[3], FB(Math.min(13 * ps, g.ri * 0.2), 900), A(k), 'right', 'bottom');
  }
  const BUD = [
    ['EIRP', 'dBW', 60, 75],
    ['PATH LOSS', 'dB', 180, 195],
    ['ATMOS LOSS', 'dB', 0, 10],
    ['SAT G/T', 'dB/K', 0, 20],
    ['C/N0', 'dBHz', 100, 130],
    ['MARGIN', 'dB', -10, 10],
  ];
  const NBC = 20,
    budGeo = r => {
      const a = tabIn(r),
        rh = a[3] / BUD.length,
        lw = Math.min(a[2] * 0.24, 130 * ps),
        uw = 40 * ps,
        nh = Math.min(rh * 0.62, (a[2] * 0.26) / w7('-888.8', 1)),
        vw = w7('888.8', nh) + uw + 8;
      return { a, rh, lw, uw, nh, vw, cx: a[0] + lw, cw: a[2] - lw - vw - 10, y0: a[1] };
    };
  function budStatic(r) {
    panel(r, 'LINK BUDGET // UPLINK', '回線計算');
    const g = budGeo(r),
      p = g.cw / NBC;
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    X.beginPath();
    BUD.forEach((_, i) => {
      for (let c = 0; c < NBC; c++) X.rect(g.cx + c * p + 1, g.y0 + i * g.rh + g.rh * 0.22, p - 2, g.rh * 0.56);
    });
    X.stroke();
    BUD.forEach(([en, u], i) => {
      const y = g.y0 + (i + 0.5) * g.rh;
      T(en, g.a[0], y, fB(en, g.lw - 8, g.rh * 0.5, 900, 0.9), i === 5 ? A('w') : A('a'), 'left', 'middle', 0.9);
      T(u, g.a[0] + g.a[2], y, FB(Math.min(13 * ps, g.rh * 0.42), 800), A('a', 0.85), 'right', 'middle');
      if (i === 4) FR(g.a[0], g.y0 + 5 * g.rh - 1, g.a[2], 1.5, A('a', 0.5));
    });
    FR(g.cx + g.cw / 2 - 1.5, g.y0 + 5 * g.rh + 2, 3, g.rh - 4, A('w'));
  }
  function budLive(r, lt, K) {
    const g = budGeo(r),
      tg = target(lt),
      v = budget(tg.el, lt),
      p = g.cw / NBC,
      lk = linked(lt) || (lt >= tA && lt < tHO) || lt >= tF,
      [x, y, w] = r,
      fills = { a: [], g: [], r: [], b: [] };
    TI(
      `TARGET ${lt < tHO ? nA : nB}`,
      x + w - 10,
      y + TB * 0.55,
      FB(TB * 0.66, 900),
      lt < tHO ? A('a') : A('c'),
      'right',
      'middle'
    );
    BUD.forEach(([, , lo, hi], i) => {
      const val = v[i],
        mg = i === 5;
      let c0 = 0,
        c1 = Math.round(((clamp(val, lo, hi) - lo) / (hi - lo)) * NBC);
      if (mg) {
        const z = NBC / 2;
        [c0, c1] = c1 < z ? [c1, z] : [z, c1];
      }
      const k = mg ? (val < 0 ? 'r' : val < 3 ? 'b' : 'g') : i === 4 ? 'b' : 'a';
      for (let c = c0; c < c1; c++)
        fills[k].push([g.cx + c * p + 2, g.y0 + i * g.rh + g.rh * 0.22 + 1, p - 4, g.rh * 0.56 - 2]);
      K.num7(
        mg ? (val < 0 ? '-' : ' ') + pad(Math.abs(val).toFixed(1), 4) : pad(val.toFixed(1), i === 1 ? 5 : 4),
        g.a[0] + g.a[2] - g.uw,
        g.y0 + (i + 0.5) * g.rh - g.nh / 2,
        g.nh,
        mg ? A(k) : lk ? A('w') : A('a', 0.6),
        'right'
      );
    });
    for (const k in fills) {
      if (!fills[k].length) continue;
      X.fillStyle = A(k);
      X.beginPath();
      for (const q of fills[k]) X.rect(q[0], q[1], q[2], q[3]);
      X.fill();
    }
    if (v[5] < 3 && flip(lt, 3))
      TI(
        v[5] < 0 ? 'NEGATIVE' : 'LOW',
        g.cx + 6,
        g.y0 + 5.5 * g.rh,
        FB(g.rh * 0.42, 900),
        A(v[5] < 0 ? 'r' : 'b'),
        'left',
        'middle'
      );
  }
  const LAMPS = [
    ['CARRIER', '搬送波'],
    ['BIT SYNC', 'ビット同期'],
    ['FRAME SYNC', '枠同期'],
    ['UPLINK', '送信'],
  ];
  // the lock chain: a label cell, then four lamps (a row in landscape, a column in portrait)
  const lockR = ([x, y, w, h], i, vert) => {
      if (vert) {
        const lh = 44 * ps,
          ch = (h - lh - 4 * 8) / 4;
        return i < 0 ? [x, y, w, lh] : [x, y + lh + 8 + i * (ch + 8), w, ch];
      }
      const lw = Math.min(110 * ps, w * 0.16),
        cw = (w - lw - 4 * 8) / 4;
      return i < 0 ? [x, y, lw, h] : [x + lw + 8 + i * (cw + 8), y, cw, h];
    },
    lampF = (w, h, en, jp) => [fB(en, w - 14, h * 0.34, 900, 0.9), fM(jp, w - 14, h * 0.28)],
    // a lamp's words: stacked in a row cell, side by side in a wide column cell
    lampWords = (x, y, w, h, en, jp, c, vert, tf = T) => {
      if (!vert) {
        const [ef, jf] = lampF(w, h, en, jp);
        tf(en, x + w / 2, y + h * 0.36, ef, c, 'center', 'middle', 0.9);
        tf(jp, x + w / 2, y + h * 0.72, jf, c, 'center', 'middle');
        return;
      }
      tf(en, x + 12, y + h / 2, fB('NO CARRIER', w * 0.56, h * 0.46, 900, 0.9), c, 'left', 'middle', 0.9);
      tf(jp, x + w - 12, y + h / 2, fM('ビット同期', w * 0.36, h * 0.42), c, 'right', 'middle');
    };
  function lockStatic(r, vert) {
    const [x, y, w, h] = lockR(r, -1, vert);
    FR(x, y, w, h, A('a'));
    T(
      'LOCK',
      x + w / 2,
      y + h * (vert ? 0.5 : 0.36),
      fB('LOCK', w * (vert ? 0.4 : 0.8), h * (vert ? 0.56 : 0.3), 900),
      '#000',
      vert ? 'right' : 'center',
      'middle'
    );
    if (vert) T('同期', x + w / 2 + 10, y + h * 0.5, FM(h * 0.5), '#000', 'left', 'middle');
    else T('同期', x + w / 2, y + h * 0.72, fM('同期', w * 0.7, h * 0.28), '#000', 'center', 'middle');
    LAMPS.forEach(([en, jp], i) => {
      const [lx, ly, lw, lh] = lockR(r, i, vert);
      SR(lx + 1, ly + 1, lw - 2, lh - 2, A('a', 0.6), 2);
      lampWords(lx, ly, lw, lh, en, jp, A('a', 0.75), vert);
    });
  }
  function lockLive(r, lt, vert) {
    LAMPS.forEach(([en, jp], i) => {
      const [x, y, w, h] = lockR(r, i, vert),
        on = lamp(i, lt),
        miss = i === 0 && searching(lt);
      if (!on && !(miss && flip(lt, 3))) return;
      FR(x + 3, y + 3, w - 6, h - 6, A(miss ? 'r' : 'g'));
      lampWords(x, y, w, h, miss ? 'NO CARRIER' : en, miss ? '信号なし' : jp, '#000', vert, TI);
    });
  }
  const passGeo = r => {
      const a = tabIn(r),
        fs = 13 * ps,
        rh = (a[3] - fs * 1.4) / 2,
        tw = Math.min(a[2] * 0.2, 130 * ps),
        nh = Math.min(rh * 0.6, 52),
        vw = w7('88.8', nh) + 30 * ps;
      return { a, fs, rh, tw, nh, vw, px: a[0] + tw + 10, pw: a[2] - tw - 10 - vw - 12 };
    },
    tX = (g, t) => g.px + (clamp(t, 0, dur) / dur) * g.pw;
  function passStatic(r) {
    panel(r, 'PASS SCHEDULE // HANDOVER', '衛星切替');
    const q = passGeo(r),
      x = q.a[0],
      w = q.a[2],
      y = q.a[1];
    [
      [nA, satA, 'a'],
      [nB, satB, 'c'],
    ].forEach(([nm, s, k], i) => {
      const ry = y + i * q.rh,
        ty = ry + q.rh * 0.12,
        th = q.rh * 0.76,
        py = ry + 3,
        ph = q.rh - 6,
        ey = el => py + ph * (1 - clamp(el, 0, 90) / 90);
      FR(x, ty, q.tw, th, A(k));
      T(nm, x + q.tw / 2, ty + th / 2, fB(nm, q.tw - 12, th * 0.6, 900), '#000', 'center', 'middle');
      X.beginPath();
      X.moveTo(q.px, py + ph);
      for (let j = 0; j <= 60; j++) X.lineTo(tX(q, (dur * j) / 60), ey(s((dur * j) / 60).el));
      X.lineTo(q.px + q.pw, py + ph);
      X.closePath();
      X.fillStyle = A(k, 0.3);
      X.fill();
      X.strokeStyle = A(k);
      X.lineWidth = 2;
      X.beginPath();
      for (let j = 0; j <= 60; j++) X.lineTo(tX(q, (dur * j) / 60), ey(s((dur * j) / 60).el));
      X.stroke();
      FR(q.px, py + ph, q.pw, 1.5, A('a', 0.6));
      // the 10° floor
      X.strokeStyle = A('r', 0.8);
      X.lineWidth = 1;
      X.setLineDash([4, 4]);
      X.beginPath();
      X.moveTo(q.px, ey(10));
      X.lineTo(q.px + q.pw, ey(10));
      X.stroke();
      X.setLineDash([]);
      T('EL', x + w, ry + q.rh * 0.5 + q.nh / 2, FB(Math.min(13 * ps, q.nh * 0.4), 900), A('a'), 'right', 'alphabetic');
    });
    const hx = tX(q, tHO),
      yb = y + 2 * q.rh;
    FR(hx - 1.5, y, 3, 2 * q.rh, A('b'));
    T('H/O', hx, yb + 2, FB(q.fs, 900), A('b'), 'center', 'top');
    T('T+0', q.px, yb + 2, FC(q.fs * 0.9, 700), A('a', 0.8), 'left', 'top');
    T(`T+${Math.round(dur)}s`, q.px + q.pw, yb + 2, FC(q.fs * 0.9, 700), A('a', 0.8), 'right', 'top');
  }
  function passLive(r, lt, K) {
    const q = passGeo(r),
      x = q.a[0],
      w = q.a[2],
      y = q.a[1],
      cx = tX(q, quant(lt, 12));
    [satA(lt), lt >= tF ? satBx(lt) : satB(lt)].forEach((p, i) => {
      const ry = y + i * q.rh,
        act = i === (lt < tHO ? 0 : 1);
      if (act && linked(lt)) {
        const ty = ry + q.rh * 0.12,
          th = q.rh * 0.76,
          nm = i ? nB : nA;
        FR(x, ty, q.tw, th, A('g'));
        TI(nm, x + q.tw / 2, ty + th / 2, fB(nm, q.tw - 12, th * 0.6, 900), '#000', 'center', 'middle');
      }
      const c = p.el < 0 ? A('a', 0.4) : p.el < 10 ? A('r') : act ? A('w') : A('a');
      K.num7(
        p.el < 0 ? '--.-' : pad(p.el.toFixed(1), 4),
        x + w - 22 * ps,
        ry + q.rh * 0.5 - q.nh / 2,
        q.nh,
        c,
        'right'
      );
    });
    FR(cx - 1.5, y - 2, 3, 2 * q.rh + 4, A('w'));
  }
  // the status stamp in the elbow: a heavy double frame, the phase in two lines; an alert swaps colour and black
  // at 2.5 a second (a large area); the ending swaps for 1.2 s, then holds solid
  const stHH = h0 => Math.min(24 * ps, h0 * 0.2);
  function statusStatic([x, y, w, h]) {
    const hh = stHH(h),
      ef = FB(hh * 0.62, 900),
      jf = FM(hh * 0.62),
      tw = MW('STATUS', ef) + MW('状況', jf) + 34;
    FR(x, y, tw, hh, A('a'));
    T('STATUS', x + 10, y + hh * 0.55, ef, '#000', 'left', 'middle');
    T('状況', x + tw - 10, y + hh * 0.55, jf, '#000', 'right', 'middle');
  }
  function statusLive([x, y0, w, h0], lt) {
    const hh = stHH(h0),
      y = y0 + hh + 4,
      h = h0 - hh - 4,
      i = PH.findIndex(p => lt < p[0]),
      [, en, jp, k] = PH[i],
      tBeg = i ? PH[i - 1][0] : 0,
      alert = k === 'r' && i < PH.length - 1,
      fin = i === PH.length - 1,
      inv = alert ? flip(lt - tBeg, 5) : fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : false,
      c = inv ? '#000' : A(k);
    if (inv) FR(x, y, w, h, A(k));
    SR(x + 2, y + 2, w - 4, h - 4, A(k), 4);
    SR(x + 10, y + 10, w - 20, h - 20, c, 1.5);
    if (i > 0 && lt - tBeg < 2 * AF) return;
    TI(
      `${pad(i + 1)}/${pad(PH.length)}`,
      x + w - 16,
      y + h - 14,
      FB(Math.min(13 * ps, h * 0.12), 800),
      c,
      'right',
      'alphabetic'
    );
    if (h > w * 0.5) {
      // a tall stamp (portrait): the Japanese over the English
      const js = fitK(jp, z => FM(z), w - 40, h * 0.36, 1, 'sjt'),
        es = fitK(en, z => FB(z, 900), w - 40, h * 0.18, 0.86, 'set');
      TI(jp, x + 20, y + h * 0.38, FM(js), c, 'left', 'middle', 1, 1);
      TI(en, x + 20, y + h * 0.72, FB(es, 900), c, 'left', 'middle', 0.86);
      return;
    }
    // a wide stamp: the Japanese, then the English, on one line
    const js = fitK(jp, z => FM(z), w * 0.4, h * 0.6, 1, 'sjw'),
      jw = MW(jp, FM(js)),
      es = fitK(en, z => FB(z, 900), w - jw - 80, h * 0.46, 0.86, 'sew');
    TI(jp, x + 22, y + h * 0.52, FM(js), c, 'left', 'middle', 1, 1);
    TI(en, x + 22 + jw + 24, y + h * 0.54, FB(es, 900), c, 'left', 'middle', 0.86);
  }
  // the title: 衛星通信 giant in its corner, the English and the elapsed clock beside it
  const titleGeo = ([x, y, w, h]) => {
    const j = '衛星通信',
      js = fit(j, z => FM(z), w * 0.72, h * 0.84),
      jw = MW(j, FM(js)),
      tw = w - jw - 18;
    return { j, js, jw, tw, tx: x, cy: y + h };
  };
  function titleStatic(r) {
    const [x, y, w, h] = r,
      g = titleGeo(r);
    TS(g.j, x + w, y + h * 0.5, FM(g.js), A('a'), 2, 'right', 'middle');
    const l = [
      ['SATELLITE', fB('SATELLITE', g.tw, h * 0.2, 900)],
      ['UPLINK', fB('UPLINK', g.tw, h * 0.2, 900)],
    ];
    T(l[0][0], x, y + h * 0.14, l[0][1], A('a'), 'left', 'middle');
    T(l[1][0], x, y + h * 0.36, l[1][1], A('a'), 'left', 'middle');
    const s = `GROUND STN 0${stn} // KA 30 GHz`;
    T(s, x, y + h * 0.54, fC(s, g.tw, h * 0.1), A('a', 0.85), 'left', 'middle');
    T('T+', x, y + h * 0.8, FB(h * 0.12, 900), A('a'), 'left', 'middle');
  }
  const clkGeo = r => {
    const [x, y, , h] = r,
      g = titleGeo(r),
      lx = x + h * 0.22;
    return { x: lx, y: y + h * 0.68, h: Math.min(h * 0.22, (g.tw - (lx - x) - 4) / w7('00:00:00', 1)) };
  };

  function paint(Lo) {
    const g = Lo;
    // the plot
    discLines(g, a => A('a', a), true);
    const cf = FB(22 * ps, 900);
    [
      ['N', 0],
      ['E', 90],
      ['S', 180],
      ['W', 270],
    ].forEach(([s, az]) => {
      const r = g.R + 26 * ps;
      T(s, g.cx + r * Math.sin(az * D2R), g.cy - r * Math.cos(az * D2R), cf, A('a'), 'center', 'middle');
    });
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    for (let az = 0; az < 360; az += 10) {
      const [x0, y0] = sp(g, az, 0),
        k = az % 30 ? 7 : 14;
      X.moveTo(x0, y0);
      X.lineTo(x0 + k * Math.sin(az * D2R), y0 - k * Math.cos(az * D2R));
    }
    X.stroke();
    for (const el of [30, 60])
      T(String(el), g.cx + 5, g.cy - g.R * (1 - el / 90) + 4, FB(14 * ps, 800), A('a', 0.85), 'left', 'top');
    // a callout on the mask's highest ridge, pointing inward
    {
      let m = 0;
      for (let i = 1; i < 24; i++) if (mk[i] > mk[m]) m = i;
      const az = m * 15,
        [x0, y0] = sp(g, az, mk[m]),
        r2 = g.R - 70 * ps,
        x1 = g.cx + r2 * Math.sin(az * D2R),
        y1 = g.cy - r2 * Math.cos(az * D2R),
        right = x1 < g.cx;
      X.strokeStyle = A('a');
      X.lineWidth = 1.5;
      X.beginPath();
      X.moveTo(x0, y0);
      X.lineTo(x1, y1);
      X.lineTo(x1 + (right ? 22 : -22), y1);
      X.stroke();
      FR(x0 - 3, y0 - 3, 6, 6, A('a'));
      const s = `MASK ${mk[m].toFixed(0)}° 地形遮蔽`,
        f = FB(13 * ps, 900),
        tw = MW(s, f) + 8,
        tx = x1 + (right ? 26 : -26);
      FR(right ? tx - 4 : tx - tw + 4, y1 - 9 * ps, tw, 18 * ps, '#000');
      T(s, tx, y1, f, A('a'), right ? 'left' : 'right', 'middle');
    }
    servoStatic(Lo.servo);
    budStatic(Lo.bud);
    lockStatic(Lo.lock, Lo.lockV);
    passStatic(Lo.pass);
    statusStatic(Lo.status);
    titleStatic(Lo.title);
  }

  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx, tag) => {
      const key = `${tag}|${s}|${w}|${h}|${E.id}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  // a leader line from the reticle to the servo panel: out, then along
  function leader(Lo, px, py, ax, ay, c) {
    X.strokeStyle = c;
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(px, py);
    if (Lo.port) X.lineTo(ax, ay - 30);
    else X.lineTo(ax - 30, ay);
    X.lineTo(ax, ay);
    X.stroke();
    FR(px - 3, py - 3, 6, 6, c);
    FR(ax - 3, ay - 3, 6, 6, c);
  }
  const arrival = lt => (lt < tHO ? tA : tF);
  function skyLive(Lo, lt, inv) {
    const g = Lo,
      ink = k => (inv ? '#000' : A(k)),
      ua = uA(lt),
      ub = uB(lt),
      lk = linked(lt),
      d = dish(lt),
      fs = 15 * ps;
    if (inv) {
      // the plot inverted: a solid disc, its lines in black
      X.fillStyle = A(lt >= tLB - 2 * AF ? 'g' : 'a');
      X.beginPath();
      X.arc(g.cx, g.cy, g.R + 1.5, 0, Math.PI * 2);
      X.fill();
      discLines(g, () => '#000', false);
    }
    // the passes flown so far, solid
    X.lineWidth = 3;
    if (ua > 0) {
      X.strokeStyle = ink('a');
      X.beginPath();
      track(g, pA, 0, Math.min(1, ua));
      X.stroke();
    }
    if (ub > 0) {
      X.strokeStyle = ink('c');
      X.beginPath();
      track(g, pB, 0, Math.min(1, ub));
      X.stroke();
    }
    const mark = (p, nm, k, sel) => {
      if (p.el < 0) return;
      const [x, y] = sp(g, p.az, p.el),
        s = 10;
      X.fillStyle = ink(k);
      X.beginPath();
      X.moveTo(x, y - s);
      X.lineTo(x + s, y);
      X.lineTo(x, y + s);
      X.lineTo(x - s, y);
      X.closePath();
      X.fill();
      if (sel) SR(x - s - 5, y - s - 5, 2 * s + 10, 2 * s + 10, ink(k), 2);
      TI(nm, x + (x < g.cx ? -16 : 16), y - 12, FB(fs, 900), ink(k), x < g.cx ? 'right' : 'left', 'bottom');
    };
    if (ua < 1) mark(satA(lt), nA, lt < tHO && lk ? 'g' : 'a', lt < tHO);
    if (ub > 0 && ub < 1) mark(lt >= tF ? satBx(lt) : satB(lt), nB, lt >= tHO && lk ? 'g' : 'c', lt >= tHO);
    // the reticle: a ring and cross, corner brackets that close in steps once it is on target
    const [x, y] = sp(g, d.az, d.el),
      [gx, gy] = sp(g, d.gaz, d.gel),
      slew = Math.hypot(wrap(d.gaz - d.az), d.gel - d.el) > 1,
      srch = searching(lt),
      k = srch ? 'r' : slew ? 'b' : lk ? 'g' : 'w',
      ta = arrival(lt),
      st = slew || srch || lt < ta ? 0 : Math.min(3, Math.floor((lt - ta) / (2 * AF)) + 1),
      bo = [36, 26, 19, 14][st];
    if (slew) {
      X.strokeStyle = ink('b');
      X.lineWidth = 1.5;
      X.setLineDash([5, 5]);
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(gx, gy);
      X.stroke();
      X.setLineDash([]);
    }
    X.strokeStyle = ink(k);
    X.lineWidth = 2.5;
    X.beginPath();
    X.arc(x, y, 9, 0, Math.PI * 2);
    X.moveTo(x - 24, y);
    X.lineTo(x - 12, y);
    X.moveTo(x + 12, y);
    X.lineTo(x + 24, y);
    X.moveTo(x, y - 24);
    X.lineTo(x, y - 12);
    X.moveTo(x, y + 12);
    X.lineTo(x, y + 24);
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      X.moveTo(x + sx * bo, y + sy * (bo - 8));
      X.lineTo(x + sx * bo, y + sy * bo);
      X.lineTo(x + sx * (bo - 8), y + sy * bo);
    }
    X.stroke();
    if (d.el > 85 && lt < 0.6) TI('STOW 格納', x + 30, y + 30, FB(fs, 900), ink('w'), 'left', 'top');
    return [x, y];
  }
  // a giant bilingual plate cut in over the plot
  function plate(Lo, jp, en, k) {
    const pw = Lo.R * 1.72,
      ph = Lo.R * 0.66,
      x = Lo.cx - pw / 2,
      y = Lo.cy - ph / 2;
    FR(x, y, pw, ph, '#000');
    SR(x + 2, y + 2, pw - 4, ph - 4, A(k), 4);
    SR(x + 12, y + 12, pw - 24, ph - 24, A(k), 2);
    const js = fitK(jp, z => FM(z), pw * 0.82, ph * 0.48, 1, 'pj'),
      es = fitK(en, z => FB(z, 900), pw * 0.8, ph * 0.18, 1, 'pe');
    TI(jp, Lo.cx, Lo.cy - ph * 0.1, FM(js), A(k), 'center', 'middle', 1, 1.5);
    TI(en, Lo.cx, Lo.cy + ph * 0.3, FB(es, 900), A(k), 'center', 'middle');
  }

  const K = kit();
  return flickered({
    dur,
    draw(lt) {
      const k = Math.floor(lt * SR12 + 1e-6),
        d = dish(lt),
        slew = Math.hypot(wrap(d.gaz - d.az), d.gel - d.el) > 1;
      once('in', true, () => (sfx('stat'), sfx('hydraulic')));
      if (slew) once('sv' + Math.floor(k / 5), true, () => chatS('servo'));
      for (let i = 0; i < 4; i++) {
        once('la' + i, lt >= tA + (i + 1) * LK && lt < tHO, () => chatS(i === 3 ? 'relay' : 'stepper'));
        once('lb' + i, lt >= tF + (i + 1) * LK, () => chatS(i === 3 ? 'relay' : 'stepper'));
      }
      once('lockA', lt >= tLA, () => sfx('lock'));
      once('ho', lt >= tHO, () => (sfx('relay'), sfx('hydraulic')));
      if (reacq) {
        once('lost', lt >= tB, () => sfx('ng'));
        if (searching(lt)) once('s' + Math.floor(k / 2), true, () => chatS('tick', true));
        once('found', lt >= tF, () => sfx('lock'));
      }
      once('fin', lt >= tLB, () => sfx('ok'));

      const [dw, dh, port] = space();
      ps = port ? 1.3 : 1;
      TB = 22 * ps;
      const Lo = layout(dw, dh, port);
      K.layer(dw, dh, () => paint(Lo));
      {
        // the plot inverts on the hard two-cel flip when a lock completes, and holds inverted at the end
        const ua = lt - tLA,
          ub = lt - tLB,
          inv = (ua >= 0 && ua < 1 && flip(ua, 5)) || (ub >= 0 && (ub > 0.8 || flip(ub, 5))),
          rp = skyLive(Lo, lt, inv),
          [sx, sy, , sh] = Lo.servo;
        leader(
          Lo,
          rp[0],
          rp[1],
          Lo.port ? sx + 60 : sx - 2,
          Lo.port ? sy - 2 : sy + sh * 0.5,
          searching(lt) ? A('r') : A('a')
        );
        servoLive(Lo.servo, lt, K);
        budLive(Lo.bud, lt, K);
        lockLive(Lo.lock, lt, Lo.lockV);
        passLive(Lo.pass, lt, K);
        statusLive(Lo.status, lt);
        const f = Math.floor(lt * 24) + clk0 * 24,
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
          cg = clkGeo(Lo.title);
        K.num7(clk, cg.x, cg.y, cg.h, A('w'), 'left');
        if (strobe(lt - tHO, 5, [1, 1, 1, 1, 5], false)) plate(Lo, '衛星切替', `HANDOVER ${nA} > ${nB}`, 'b');
        if (reacq && strobe(lt - tB, 5, [1, 1, 1, 1, 4], false)) plate(Lo, '信号喪失', 'SIGNAL LOST', 'r');
        if (reacq && strobe(lt - tF, 5, [1, 1, 3], false)) plate(Lo, '再捕捉', 'REACQUIRED', 'b');
        if (ub > 0.4) plate(Lo, '回線確立', 'LINK ESTABLISHED', 'g');
      }
      X.restore();
    },
  });
});
