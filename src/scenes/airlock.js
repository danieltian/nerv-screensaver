import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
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
const size = f => parseFloat(f.split(' ')[1]);

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  PMAX = 120; // the dial's full scale, kPa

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
const STEPS = [
  ['密閉', 'SEAL'],
  ['排気', 'PURGE'],
  ['均圧', 'EQUALISE'],
  ['開放', 'OPEN'],
];
const GAS = [
  ['O2', '酸素', '%', 25],
  ['N2', '窒素', '%', 100],
  ['CO2', '炭酸', 'ppm', 3000],
  ['HUMIDITY', '湿度', '%RH', 100],
];
const SK = { wait: 'a', active: 'b', done: 'g', fault: 'r', hold: 'a' };

/* Airlock cycle (気閘). Not in the reference videos: an original screen in the monitors' vocabulary. Layout: overlay
   cards. The chamber's cross-section is full-bleed: it runs the length of the screen (down its height in portrait)
   between two massive split blast doors at the screen's edges (hazard-striped halves sliding into slots in the
   hull, four bolts each, the door's state on a tag at its seam); the hull is a hatched band either side, the vent
   line with its valve and fan through one band, the equalising line through the other, each with a leader-line
   callout. The pressure is the chamber's fill: a stack of bricks stepping against a kPa scale, the reading riding
   on its top edge, blue bricks for the base's air, green for the outer zone's; the cycle's step is a giant
   bilingual word in the chamber. Framed cards float in the corners over it: the title (気閘, lock number, the
   two sides' pressures), the pressure (dial, seven-segment kPa, a stepped bar, OUTER and ΔP), the gas composition
   (O2, N2, CO2, humidity, with a LOW O2 caution) and the cycle sequence (SEAL → PURGE → EQUALISE → OPEN, each
   WAIT / ACTIVE / DONE / FAULT / HOLD, and the PASS). The status runs as a ticker along the top edge, inverting at
   2.5 a second for a second at each change. The arc: the inner door closes on twos and its bolts throw; the vent
   opens and the fill falls in steps to near vacuum; the equalising valve lets the outer atmosphere in (the bricks
   green, the O2 falling to LOW); the outer bolts draw and the door opens; it ends on 気圧均一 扉開放 / CYCLE
   COMPLETE — DOOR OPEN. In about 40 % of showings (?v=leak|clean pins it) the inner seal leaks during the purge:
   the fill stalls and creeps back, the chamber inverts to red on a two-cel flip (2 a second) under 漏洩 SEAL LEAK
   with the ticker red, the gasket is marked, the inner bolts draw and throw again (再密閉 RESEAL, PASS 02) and the
   cycle repeats from the purge.
   Geometry is laid out along the chamber (a) and across it (c) and drawn through a swap of x and y in portrait;
   text is always placed in screen space.
   Cost: one board layer holds the hull, the scale and the cards' frames (drawn once a size) and the fill (clipped
   round the cards), each door, the valves, the fan, the callouts and every card's readouts, each drawn into it
   again only when what it shows changes; a frame is a copy of the board with the flow chevrons, the dial's
   needle, the ticker and the giant step word (cached pictures, TI) drawn over it. */
EV('airlock', { tv: 1.2, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    leak = pin === 'leak' || (pin !== 'clean' && chance(0.4)),
    lockNo = ri(1, 9),
    zone = pick(['B', 'C', 'D', 'F']) + '-' + ri(2, 9),
    P0 = 101.3,
    Pv = Math.round(rr(7, 13) * 10) / 10, // the purge's floor
    Po = Math.round(rr(83, 94) * 10) / 10, // the outer zone's pressure
    gin = [20.9, 78.1, 420, 45],
    o2 = rr(15.2, 17.2),
    gout = [o2, 98.4 - o2 - rr(0, 1.2), Math.round(rr(900, 2400)), Math.round(rr(70, 88))];
  // ---- the schedule ----
  const tS0 = snap(0.45), // the inner door starts closing
    tS1 = tS0 + 8 / 12, // shut
    tB = tS1 + 0.1, // its bolts throw, one every three anime frames
    tS2 = snap(tB + 4 * 0.125 + 0.1), // SEALED
    tP = snap(tS2 + 0.2); // the vent opens
  let tL = null,
    tR = null,
    tR2 = null,
    Pl = 0,
    Pr = 0,
    tP2 = tP;
  if (leak) {
    tL = snap(tP + rr(0.9, 1.2)); // the fall stalls
    tR = snap(tL + 1.2); // the inner bolts draw
    tR2 = snap(tR + 1.15); // and are home again
    tP2 = snap(tR2 + 0.2);
  }
  const tPe = snap(tP2 + (leak ? 2.0 : 2.4)),
    tE = snap(tPe + 0.25),
    tEe = snap(tE + (leak ? 1.6 : 1.8)),
    tO = snap(tEe + 0.25), // the outer bolts draw
    tO1 = tO + 0.6, // the outer door starts opening
    tF = snap(tO1 + 8 / 12 + 0.15),
    dur = tF + 2.5;
  const fall = (a, t0, k) => t => Pv + (a - Pv) * Math.exp(-(t - t0) / k);
  if (leak) {
    Pl = fall(P0, tP, 0.55)(tL);
    Pr = Pl + 7 * (tR2 - tL);
  }
  // the chamber's pressure at time t (held on twos by the caller)
  function press(t) {
    if (t < tP) return P0;
    if (leak && t < tP2) return t < tL ? fall(P0, tP, 0.55)(t) : Pl + 7 * (Math.min(t, tR2) - tL);
    if (t < tPe) return fall(leak ? Pr : P0, tP2, 0.5)(t);
    if (t < tE) return Pv;
    if (t < tEe) return Po - (Po - Pv) * Math.exp(-(t - tE) / 0.42);
    return Po;
  }
  const Pq = t => Math.round(press(quant(t, 12)) * 10) / 10;
  // the share of the chamber's gas let in from the outer zone (only through the equalising line)
  const mix = (P, t) => (t < tE || P <= Pv + 0.05 ? 0 : clamp((P - Pv) / P, 0, 1));
  // door: 0 shut, 1 open, in eight steps on twos
  const steps8 = (t, t0) => clamp(Math.floor((t - t0) * 12) / 8, 0, 1),
    innerPos = t => 1 - steps8(t, tS0),
    outerPos = t => steps8(t, tO1);
  // bolts thrown (0–4)
  function boltsIn(t) {
    let n = [0, 1, 2, 3].filter(k => t >= tB + k * 0.125).length;
    if (leak && t >= tR) {
      const out = [0, 1, 2, 3].filter(k => t >= tR + k * 0.125).length,
        back = [0, 1, 2, 3].filter(k => t >= tR + 0.6 + k * 0.125).length;
      n = 4 - out + back;
    }
    return n;
  }
  const boltsOut = t => 4 - [0, 1, 2, 3].filter(k => t >= tO + k * 0.125).length;
  const vent = t => (t >= tP && t < (leak ? tL + 0.3 : tPe)) || (leak && t >= tP2 && t < tPe),
    eqv = t => t >= tE && t < tEe,
    fault = t => leak && t >= tL && t < tR2;
  function stepState(i, t) {
    if (i === 0) {
      if (leak && t >= tL && t < tR) return 'fault';
      if (leak && t >= tR && t < tR2) return 'active';
      return t >= tS2 ? 'done' : t >= tS0 ? 'active' : 'wait';
    }
    if (i === 1) {
      if (leak && t >= tL && t < tP2) return 'hold';
      return t >= tPe ? 'done' : t >= tP ? 'active' : 'wait';
    }
    if (i === 2) return t >= tEe ? 'done' : t >= tE ? 'active' : 'wait';
    return t >= tF ? 'done' : t >= tO ? 'active' : 'wait';
  }
  const doorWord = (pos, nb, leaky, inner) =>
    leaky
      ? ['LEAK', 'r']
      : pos >= 1
        ? ['OPEN', 'g']
        : pos > 0
          ? [inner ? 'CLOSING' : 'OPENING', 'a']
          : nb === 4
            ? ['LOCKED', 'b']
            : [`BOLT ${nb}/4`, 'a'];
  // the giant word at lt: the step (or the leak, the reseal, the ending)
  function word(lt) {
    if (lt >= tF)
      return {
        jp: '気圧均一 扉開放',
        en: 'CYCLE COMPLETE — DOOR OPEN',
        k: 'g',
        inv: lt - tF > 1.2 || flip(lt - tF, 5),
      };
    if (leak && lt >= tL && lt < tR) return { jp: '漏洩', en: 'SEAL LEAK // INNER DOOR', k: 'r', inv: false };
    if (leak && lt >= tR && lt < tP2) return { jp: '再密閉', en: 'RESEAL // PASS 02', k: 'b', inv: false };
    const i = lt >= tO ? 3 : lt >= tE ? 2 : lt >= tP ? 1 : 0;
    return { jp: STEPS[i][0], en: STEPS[i][1], k: 'a', inv: false };
  }
  // the ticker's message, and when it changed
  function tick(lt) {
    if (lt >= tF) return ['fin', 'CYCLE COMPLETE — DOOR OPEN // 気圧均一 扉開放', 'g', tF];
    if (leak && lt >= tL && lt < tR) return ['leak', 'SEAL LEAK — INNER DOOR // 漏洩検知', 'r', tL];
    if (leak && lt >= tR && lt < tP2) return ['reseal', 'RECYCLING — RESEAL INNER DOOR // 再密閉', 'b', tR];
    if (lt >= tO) return ['open', 'OPENING OUTER DOOR // 開扉中', 'a', tO];
    if (lt >= tE) return ['eq', 'EQUALISING PRESSURE // 均圧中', 'a', tE];
    if (lt >= tP2) return ['purge', 'PURGING CHAMBER // 排気中', 'a', tP2];
    if (lt >= tP) return ['purge', 'PURGING CHAMBER // 排気中', 'a', tP];
    return ['seal', 'SEALING INNER DOOR // 密閉中', 'a', 0];
  }

  // ---- layout: along the chamber (a) and across it (c), in design units ----
  function geo(dw, dh, port) {
    const La = port ? dh : dw,
      Lc = port ? dw : dh,
      TK = port ? 40 : 36, // the ticker
      mT = port ? TK + 14 : 14, // the margin at the chamber's start (the top, in portrait, under the ticker)
      mE = 14,
      dT = clamp(La * 0.07, 70, 130), // a door's thickness
      jw = dT * 0.32, // its jamb, where the bolts live
      cb = Lc * 0.25, // the hull band either side
      a0 = mT + dT + jw, // the chamber's inside
      a1 = La - mE - dT - jw,
      ia = a1 - a0,
      ih = Lc - 2 * cb,
      m = (a, c) => (port ? [c, a] : [a, c]),
      mr = (a, c, wa, wc) => (port ? [c, a, wc, wa] : [a, c, wa, wc]),
      I = mr(a0, cb, ia, ih), // the chamber in screen space
      av = a0 + ia * 0.45,
      ae = a0 + ia * 0.55;
    // the cards, in screen space: [title, pressure, gas, steps]
    let cards;
    if (!port) {
      const cw = clamp(dw * 0.2, 240, 360),
        th = cb - TK - 22,
        bh = cb - 32;
      cards = [
        [a0 + 18, TK + 12, cw, th],
        [a1 - 18 - cw, TK + 12, cw, Math.min(cb - TK + ih * 0.14, 290)],
        [a0 + 18, Lc - cb + 16, cw, bh],
        [a1 - 18 - cw, Lc - cb + 16, cw, bh],
      ];
    } else {
      const cw = 330,
        ht = clamp(ia * 0.17, 170, 240),
        hp = clamp(ia * 0.24, 220, 330),
        hg = clamp(ia * 0.17, 170, 240),
        hs = clamp(ia * 0.22, 210, 300);
      cards = [
        [16, a0 + 12, cw, ht],
        [dw - 16 - cw, a0 + 12, cw, hp],
        [16, a1 - 12 - hg, cw, hg],
        [dw - 16 - cw, a1 - 12 - hs, cw, hs],
      ];
    }
    return {
      La,
      Lc,
      TK,
      mT,
      mE,
      dT,
      jw,
      cb,
      a0,
      a1,
      ia,
      ih,
      m,
      mr,
      I,
      av,
      ae,
      port,
      dw,
      dh,
      cards,
      pw: 24,
      vs: 22,
      fr: 24,
    };
  }
  // run fn with the drawing in chamber coordinates (x along the chamber, y across it)
  function local(g, fn) {
    X.save();
    if (g.port) X.transform(0, 1, 1, 0, 0, 0);
    fn();
    X.restore();
  }
  // the fill's bricks, in screen space: bottom up; where the reading may ride (clear of the cards at the right)
  function brickGeo(g) {
    const [x, y, w, h] = g.I,
      n = clamp(Math.round(h / 18), 12, 44),
      bh = (h - 8) / n,
      sx = x + Math.min(70, w * 0.14),
      fs = Math.min(h * 0.1, w * 0.11, 58),
      rx = x + w - 14,
      over = r => r[0] < rx && r[0] + r[2] > rx - fs * 3 && r[1] < y + h && r[1] + r[3] > y,
      tr = g.cards[1],
      br = g.cards[3];
    return {
      x,
      y,
      w,
      h,
      n,
      bh,
      sx,
      bw: x + w - 10 - sx,
      fs,
      rx,
      ry0: over(tr) ? tr[1] + tr[3] + fs + 8 : y + fs + 6,
      ry1: over(br) ? br[1] - 10 : y + h - 8,
    };
  }
  const lvl = P => (clamp(P, 0, 110) / P0) * 0.86; // the fill's height as a share of the chamber
  const vC = g => g.cb * 0.7, // the vent valve, across the chamber
    fC2 = g => g.cb * 0.36, // the fan
    eC = g => g.Lc - g.cb * 0.55; // the equalising valve

  /* ---------- the static board ---------- */
  function drawStatic(g) {
    FR(-g.dw, -g.dh, g.dw * 3, g.dh * 3, '#000');
    local(g, () => {
      // the hull: a hatched band either side, heavy edges on the chamber
      for (const c0 of [0, g.Lc - g.cb]) {
        stripes(g.mT, c0, g.La - g.mT - g.mE, g.cb, A('a', 0.13), 9, 0);
        FR(g.mT, c0 === 0 ? g.cb - 6 : c0, g.La - g.mT - g.mE, 6, A('a'));
        FR(g.mT, c0 === 0 ? 0 : g.Lc - 2, g.La - g.mT - g.mE, 2, A('a', 0.5));
      }
      // the lines: the vent through the near band, the equalising line through the far one
      for (const [a, c0, c1] of [
        [g.av, 0, g.cb - 6],
        [g.ae, g.Lc - g.cb + 6, g.Lc],
      ]) {
        FR(a - g.pw / 2, c0, g.pw, c1 - c0, '#000');
        FR(a - g.pw / 2, c0, g.pw, c1 - c0, A('c', 0.2));
        FR(a - g.pw / 2, c0, 2.5, c1 - c0, A('c'));
        FR(a + g.pw / 2 - 2.5, c0, 2.5, c1 - c0, A('c'));
      }
    });
    const q = g.bq;
    T('kPa', q.x + 10, q.y + 14, FC(Math.min(15, q.h * 0.035), 700), A('w', 0.8), 'left', 'middle');
    cardsStatic(g);
  }
  function scale(g, inv) {
    const q = g.bq,
      f = FC(Math.min(15, q.h * 0.035), 700),
      c = inv ? '#000' : A('w', 0.85);
    for (let v = 0; v <= 100; v += 10) {
      const y = q.y + q.h - 4 - lvl(v) * (q.h - 8);
      FR(q.sx - (v % 20 ? 8 : 16), y - 1, v % 20 ? 8 : 16, 2, c);
      if (v % 20 === 0) T(String(v), q.sx - 20, y, f, c, 'right', 'middle');
    }
    FR(q.sx - 2, q.y + 4, 2, q.h - 8, c);
  }
  // the chamber: its fill of bricks and the reading on its top edge, clipped round the cards; red field on the leak
  function fill(g, P, m, inv) {
    const q = g.bq;
    X.save();
    X.beginPath();
    X.rect(q.x, q.y, q.w, q.h);
    for (const r of g.cards) X.rect(r[0] - 2, r[1] - 2, r[2] + 4, r[3] + 4);
    X.clip('evenodd');
    FR(q.x, q.y, q.w, q.h, inv ? A('r') : '#000');
    scale(g, inv);
    const lit = Math.round(lvl(P) * q.n),
      res = m > 0 ? Math.round(lvl(Pv) * q.n) : q.n,
      top = q.y + q.h - 4 - lit * q.bh;
    for (let j = 0; j < q.n; j++) {
      const y = q.y + q.h - 4 - (j + 1) * q.bh + q.bh * 0.15,
        h = q.bh * 0.7;
      if (j < lit) FR(q.sx + 6, y, q.bw - 6, h, inv ? '#000' : j < res ? A('c') : A('g'));
      else if (!inv) FR(q.sx + 6, y, q.bw - 6, h, A('c', 0.07));
    }
    const s = P.toFixed(1),
      fs = q.fs,
      f = FT(fs),
      tw = MW(s, f),
      uf = FB(fs * 0.36, 900),
      uw = MW('kPa', uf),
      ry = clamp(top - 8, q.ry0, q.ry1);
    FR(q.rx - tw - uw - 22, ry - fs * 0.95, tw + uw + 22, fs * 1.05, inv ? A('r') : '#000');
    T(s, q.rx - uw - 8, ry, f, inv ? '#000' : A('w'), 'right', 'alphabetic');
    T('kPa', q.rx, ry, uf, inv ? '#000' : A('a'), 'right', 'alphabetic');
    FR(q.sx, top - 1.5, q.rx - tw - uw - 26 - q.sx, 3, inv ? '#000' : A('w'));
    X.restore();
  }
  // a door: its slots in the hull, the two halves (open by pos), its jamb and bolts, its state tag; marked on a leak
  function door(g, right, pos, nb, mark, wd) {
    const a = right ? g.La - g.mE - g.dT : g.mT;
    local(g, () => {
      const ja = right ? a - g.jw : a + g.dT,
        half = g.ih / 2,
        x0 = right ? ja : a - g.dT * 0.15,
        x1 = right ? a + g.dT + g.dT * 0.15 : ja + g.jw;
      FR(x0 - 2, 0, x1 - x0 + 4, g.Lc, '#000');
      SR(a + 1, 1, g.dT - 2, g.cb - 2, A('a', 0.6), 2);
      SR(a + 1, g.Lc - g.cb + 1, g.dT - 2, g.cb - 2, A('a', 0.6), 2);
      const off = pos * half;
      for (const [c0, dc] of [
        [g.cb, -off],
        [g.cb + half, off],
      ]) {
        FR(a + 2, c0 + dc, g.dT - 4, half, A('a'));
        stripes(a + 2, c0 + dc, g.dT - 4, half, '#000', Math.max(5, g.dT * 0.12), 0);
        SR(a + 3, c0 + dc + 1, g.dT - 6, half - 2, A('a'), 2);
        FR(a + 2, c0 + dc + (dc <= 0 ? half - 5 : 0), g.dT - 4, 5, A('w', 0.8));
      }
      SR(ja + 1, g.cb + 1, g.jw - 2, g.ih - 2, A('a', 0.6), 1.5);
      const bh = Math.max(6, g.ih * 0.05);
      for (let b = 0; b < 4; b++) {
        const c = g.cb + g.ih * [0.12, 0.34, 0.66, 0.88][b] - bh / 2;
        if (b < nb) FR(right ? ja : a - g.dT * 0.12, c, g.jw + g.dT * 1.12, bh, A('w'));
        else SR(ja + 3, c + 1, g.jw - 6, bh - 2, A('w', 0.55), 1.5);
      }
      if (mark) {
        SR(a - 4, g.cb - 4, g.dT + 8, g.ih + 8, A('r'), 5);
        FR(ja + g.jw * 0.2, g.cb + g.ih * 0.47, g.jw * 0.6, g.ih * 0.06, A('r'));
      }
    });
    // the state tag on the seam (screen space)
    const [x, y] = g.m(a + g.dT / 2, g.Lc / 2),
      tw = g.port ? Math.min(g.ih * 0.5, 200) : g.dT * 1.15,
      th = Math.min(30, g.dT * 0.3),
      [s, k] = wd,
      solid = k !== 'a';
    FR(x - tw / 2, y - th / 2, tw, th, solid ? A(k) : '#000');
    SR(x - tw / 2 + 1, y - th / 2 + 1, tw - 2, th - 2, A(k), 2);
    T(s, x, y + 1, fB('OPENING', tw * 0.84, th * 0.66, 900, 0.85), solid ? '#000' : A(k), 'center', 'middle', 0.85);
  }
  function valve(g, a, c, open) {
    local(g, () => {
      const s = g.vs;
      FR(a - s - 3, c - s - 3, s * 2 + 6, s * 2 + 6, '#000');
      X.beginPath();
      X.moveTo(a - s, c - s);
      X.lineTo(a + s, c + s);
      X.lineTo(a - s, c + s);
      X.lineTo(a + s, c - s);
      X.closePath();
      X.fillStyle = open ? A('g') : '#000';
      X.fill();
      X.strokeStyle = open ? A('g') : A('c');
      X.lineWidth = 3;
      X.stroke();
    });
  }
  function fan(g, k) {
    local(g, () => {
      const r = g.fr,
        a = g.av,
        c = fC2(g);
      FR(a - r - 3, c - r - 3, r * 2 + 6, r * 2 + 6, '#000');
      X.strokeStyle = A('c');
      X.lineWidth = 2;
      X.beginPath();
      X.arc(a, c, r, 0, TAU);
      X.stroke();
      X.fillStyle = k >= 0 ? A('g') : A('c', 0.7);
      for (let b = 0; b < 3; b++) {
        const t = (b / 3) * TAU + Math.max(0, k) * (TAU / 12);
        X.beginPath();
        X.moveTo(a, c);
        X.arc(a, c, r * 0.82, t, t + 0.65);
        X.closePath();
        X.fill();
      }
    });
  }
  // the valves' callouts: a leader from the valve to a small label on the hull
  function calls(g) {
    const P = g.port,
      cb = g.cb,
      Lc = g.Lc;
    return P
      ? [
          ['v1', [g.av, vC(g)], [g.av + 40, 14], 'tl'],
          ['v2', [g.ae, eC(g)], [g.ae + 40, Lc - cb + 14], 'tl'],
        ]
      : [
          ['v1', [g.av, vC(g)], [g.av + 56, g.TK + 22], 'tl'],
          ['v2', [g.ae, eC(g)], [g.ae - 56, Lc - cb * 0.78], 'tr'],
        ];
  }
  function callout(g, spec, lines, clear) {
    const [, anc, lab, al] = spec,
      [lx, ly] = g.m(...lab),
      fs = g.port ? 21 : 18,
      maxW = g.port ? g.cb - 30 : 220,
      fonts = lines.map((l, i) =>
        i
          ? FT(
              Math.min(
                fs * 0.9,
                fit(l[0], z => FT(z), maxW, 99)
              )
            )
          : fB(l[0], maxW, fs, 900, 0.9)
      ),
      lh = fs * 1.3,
      w = Math.max(...lines.map((l, i) => MW(l[0], fonts[i]) * (i ? 1 : 0.9))) + 16,
      h = lh * lines.length + 10,
      x = al === 'tr' ? lx - w : lx,
      y = ly;
    if (clear) FR(clear[0], clear[1], clear[2], clear[3], '#000');
    const [ax, ay] = g.m(...anc),
      ex = clamp(ax, x, x + w),
      ey = ay < y ? y : y + h;
    X.strokeStyle = A('w', 0.75);
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(ax, ay);
    X.lineTo(ex, ey);
    X.stroke();
    FR(ax - 4, ay - 4, 8, 8, A('w'));
    FR(x, y, w, h, '#000');
    SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.7), 1.5);
    lines.forEach((l, i) => T(l[0], x + 8, y + 5 + lh * (i + 0.55), fonts[i], A(l[1]), 'left', 'middle', i ? 1 : 0.9));
    return [x - 1, y - 1, w + 2, h + 2];
  }

  /* ---------- the cards ---------- */
  const HB = 26; // a card's title bar
  function card(r, en, jp) {
    const [x, y, w, h] = r;
    FR(x - 3, y - 3, w + 6, h + 6, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.85), 2);
    FR(x, y, w, HB, A('a'));
    const jf = fM(jp, w * 0.3, HB * 0.7),
      jw = MW(jp, jf);
    T(en, x + 8, y + HB * 0.56, fB(en, w - jw - 30, HB * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, x + w - 8, y + HB * 0.56, jf, '#000', 0.4, 'right', 'middle');
    // corner ticks outside the frame
    for (const [cx, cy, dx, dy] of [
      [x - 6, y - 6, 1, 1],
      [x + w + 6, y - 6, -1, 1],
      [x - 6, y + h + 6, 1, -1],
      [x + w + 6, y + h + 6, -1, -1],
    ]) {
      FR(dx > 0 ? cx : cx - 12, cy - 1, 12, 2, A('a'));
      FR(cx - 1, dy > 0 ? cy : cy - 12, 2, 12, A('a'));
    }
  }
  // the pressure card's parts
  function prGeo(r) {
    const [x, y, w, h] = r,
      ih = h - HB - 14,
      d = Math.min(ih, w * 0.48),
      gr = d / 2 - 2,
      gx = x + 10 + d / 2,
      gy = y + HB + 7 + ih / 2,
      rx = x + 10 + d + 14,
      rw = x + w - 10 - rx,
      top = y + HB + 8,
      th = Math.max(8, Math.min(ih * 0.32, rw / 3.6)),
      ty = top + 18,
      by = ty + th + 8,
      bh = Math.min(14, ih * 0.08),
      oy = by + bh + 16,
      dy = oy + 22;
    return { gx, gy, gr, rx, rw, top, ih, th, ty, by, bh, oy, dy };
  }
  const ang = P => Math.PI * 0.75 + (clamp(P, 0, PMAX) / PMAX) * Math.PI * 1.5;
  function cardsStatic(g) {
    const [tc, pc, gc, sc] = g.cards;
    // the title card: 気閘 in a solid block, the English, the two sides
    card(tc, `PERSONNEL LOCK No.${lockNo}`, `第${pad(lockNo)}号`);
    {
      const [x, y, w, h] = tc,
        ih = h - HB - 12,
        bw = Math.min(ih * 0.9, w * 0.34),
        iy = y + HB + 6;
      FR(x + 8, iy, bw, ih, A('a'));
      TS('気閘', x + 8 + bw / 2, iy + ih / 2, fM('気閘', bw * 0.84, ih * 0.6), '#000', 1.5, 'center', 'middle');
      const tx = x + 8 + bw + 10,
        tw = x + w - 8 - tx,
        e = 'AIRLOCK CYCLE';
      T(e, tx, iy + ih * 0.2, fB(e, tw, ih * 0.34, 900, 0.84), A('a'), 'left', 'middle', 0.84);
      const l1 = `INNER  BASE   ${P0.toFixed(1)} kPa`,
        l2 = `OUTER  ZONE ${zone} ${Po.toFixed(1)} kPa`,
        lf = fT(l2, tw, ih * 0.16);
      T(l1, tx, iy + ih * 0.56, lf, A('w', 0.9), 'left', 'middle');
      T(l2, tx, iy + ih * 0.76, lf, A('g'), 'left', 'middle');
      T(
        'INTERLOCKED DOORS 連動',
        tx,
        iy + ih * 0.94,
        fC('INTERLOCKED DOORS 連動', tw, ih * 0.13),
        A('a', 0.8),
        'left',
        'middle'
      );
    }
    // the pressure card: the dial's scale, the vacuum zone, the outer zone's pressure as the target band
    card(pc, 'CHAMBER PRESSURE', '室内気圧');
    const p = (g.pq = prGeo(pc)),
      r = p.gr;
    if (r >= 8) {
      X.lineWidth = Math.max(2, r * 0.06);
      X.strokeStyle = A('r');
      X.beginPath();
      X.arc(p.gx, p.gy, r * 0.9, ang(0), ang(20));
      X.stroke();
      X.strokeStyle = A('g');
      X.beginPath();
      X.arc(p.gx, p.gy, r * 0.9, ang(Po - 2), ang(Po + 2));
      X.stroke();
      X.strokeStyle = A('a');
      X.lineWidth = 2;
      X.beginPath();
      X.arc(p.gx, p.gy, r, ang(0), ang(PMAX));
      X.stroke();
      const f = FB(Math.max(6, r * 0.14), 900);
      for (let v = 0; v <= PMAX; v += 5) {
        const a = ang(v),
          maj = v % 20 === 0,
          r0 = r * (maj ? 0.8 : 0.86);
        X.beginPath();
        X.moveTo(p.gx + Math.cos(a) * r0, p.gy + Math.sin(a) * r0);
        X.lineTo(p.gx + Math.cos(a) * r, p.gy + Math.sin(a) * r);
        X.lineWidth = maj ? 2.5 : 1.2;
        X.stroke();
        if (maj)
          T(
            String(v),
            p.gx + Math.cos(a) * r * 0.62,
            p.gy + Math.sin(a) * r * 0.62,
            f,
            A('w', 0.85),
            'center',
            'middle'
          );
      }
      T('kPa', p.gx, p.gy + r * 0.45, FB(Math.max(6, r * 0.15), 900), A('a'), 'center', 'middle');
    }
    if (p.rw > 40) {
      T('PRESSURE', p.rx, p.top + 6, FB(Math.min(14, p.rw * 0.09), 900), A('a'), 'left', 'middle', 0.9);
      T('OUTER ' + Po.toFixed(1) + ' kPa', p.rx, p.oy, fT('OUTER 000.0 kPa', p.rw, 16), A('g'), 'left', 'middle');
    }
    // the gas card's labels
    card(gc, 'GAS COMPOSITION', '気体組成');
    gsRows(g).forEach((rw, i) => {
      const q = gsGeo(rw),
        [x, y, w, h] = rw;
      T(GAS[i][0], x, y + h * 0.5, FB(q.f, 900), A('a'), 'left', 'middle', 0.9);
      TS(
        GAS[i][1],
        x + MW(GAS[i][0], FB(q.f, 900)) * 0.9 + 6,
        y + h * 0.5,
        FM(q.f * 0.8),
        A('a', 0.75),
        0.3,
        'left',
        'middle'
      );
      if (i < 3) FR(x, y + h - 0.5, w, 1, A('a', 0.22));
    });
    // the steps card
    card(sc, 'CYCLE SEQUENCE', '作動手順');
  }
  function readout(g, P) {
    const p = g.pq;
    if (p.rw < 40) return;
    const th = p.th,
      ty = p.ty,
      ip = String(Math.floor(P + 1e-6)).padStart(3, '0'),
      dp = String(Math.round(P * 10) % 10);
    FR(p.rx - 2, ty - 2, p.rw + 4, th + 4, '#000');
    const k = P < 20 ? 'r' : Math.abs(P - Po) < 0.05 ? 'g' : 'w',
      tw = seven(ip, p.rx, ty, th, A(k), A('w', 0.07));
    FR(p.rx + tw + th * 0.1, ty + th * 0.9, th * 0.1, th * 0.1, A(k));
    seven(dp, p.rx + tw + th * 0.3, ty, th, A(k), A('w', 0.07));
    const n = 20,
      sw = p.rw / n,
      lit = Math.round((P / PMAX) * n);
    FR(p.rx - 1, p.by - 1, p.rw + 2, p.bh + 2, '#000');
    for (let i = 0; i < n; i++)
      FR(p.rx + i * sw + 1, p.by, sw - 2, p.bh, i < lit ? (i < 4 ? A('r') : A(k === 'g' ? 'g' : 'a')) : A('a', 0.15));
    const d = P - Po,
      s = 'ΔP ' + (d >= 0 ? '+' : '-') + Math.abs(d).toFixed(1).padStart(5, '0');
    FR(p.rx - 1, p.dy - 12, p.rw + 2, 24, '#000');
    T(s, p.rx, p.dy, fT('ΔP +000.0', p.rw, 20), Math.abs(d) < 0.05 ? A('g') : A('w'), 'left', 'middle');
  }
  function gsRows(g) {
    const [x, y, w, h] = g.cards[2],
      iy = y + HB + 6,
      ih = h - HB - 12;
    return GAS.map((q, i) => [x + 10, iy + (ih / 4) * i, w - 20, ih / 4]);
  }
  function gsGeo(r) {
    const [x, y, w, h] = r;
    return { vx: x + w * 0.64, bx: x + w * 0.67, bw: w * 0.33, f: Math.min(h * 0.5, w * 0.055, 16) };
  }
  function gasRow(g, i, v, warn) {
    const r = gsRows(g)[i],
      q = gsGeo(r),
      [x, y, w, h] = r,
      txt = i === 2 ? String(Math.round(v)).padStart(4, '0') : v.toFixed(1),
      u = GAS[i][2];
    FR(x + w * 0.39, y + 2, w * 0.61, h - 4, '#000');
    T(
      txt + ' ' + u,
      q.vx,
      y + h * 0.5,
      fT('0000 %RH', w * 0.24, Math.min(q.f, h * 0.6)),
      warn ? A('r') : A('w'),
      'right',
      'middle'
    );
    const n = 14,
      sw = q.bw / n,
      lit = Math.round(clamp(v / GAS[i][3], 0, 1) * n),
      bh = Math.min(h * 0.42, 14);
    for (let j = 0; j < n; j++)
      FR(q.bx + j * sw + 1, y + (h - bh) / 2, sw - 2, bh, j < lit ? (warn ? A('r') : A('c')) : A('a', 0.14));
    if (warn) {
      const s = 'LOW 低酸素',
        ff = FB(Math.min(bh * 0.8, 12), 900),
        tw = MW(s, ff) + 8;
      FR(q.bx + q.bw - tw, y + (h - bh) / 2 - 1, tw, bh + 2, A('r'));
      T(s, q.bx + q.bw - 4, y + h / 2 + 1, ff, '#000', 'right', 'middle');
    }
  }
  function stepRows(g) {
    const [x, y, w, h] = g.cards[3],
      iy = y + HB + 6,
      ih = h - HB - 12 - Math.min(30, h * 0.14);
    return STEPS.map((s, i) => [x + 10, iy + (ih / 4) * i, w - 20, ih / 4 - 3]);
  }
  function step(g, i, s, ph, pass) {
    const [x, y, w, h] = stepRows(g)[i],
      k = SK[s],
      col = A(k),
      solid = s === 'done' || ((s === 'active' || s === 'fault') && ph),
      f = Math.min(h * 0.62, 22),
      tgW = w * 0.34;
    FR(x - 1, y - 1, w + 2, h + 2, '#000');
    T(pad(i + 1), x, y + h * 0.55, FB(f * 0.7, 900), s === 'wait' ? A('a', 0.6) : col, 'left', 'middle');
    T(
      STEPS[i][1],
      x + f * 1.3,
      y + h * 0.55,
      fB('EQUALISE', w - tgW - f * 1.3 - f * 2.4, f, 900, 0.86),
      s === 'wait' ? A('a', 0.7) : col,
      'left',
      'middle',
      0.86
    );
    TS(
      STEPS[i][0],
      x + w - tgW - 8,
      y + h * 0.55,
      FM(f * 0.8),
      s === 'wait' ? A('a', 0.6) : col,
      0.3,
      'right',
      'middle'
    );
    const tx = x + w - tgW;
    if (solid) FR(tx, y + 2, tgW, h - 4, col);
    else SR(tx + 1, y + 3, tgW - 2, h - 6, col, s === 'wait' ? 1 : 2);
    const sw = {
      wait: 'WAIT',
      active: i === 0 && pass > 1 ? 'RESEAL' : 'ACTIVE',
      done: 'DONE',
      fault: 'FAULT',
      hold: 'HOLD',
    }[s];
    T(
      sw,
      tx + tgW / 2,
      y + h * 0.55,
      fB('RESEAL', tgW * 0.8, h * 0.55, 900, 0.85),
      solid ? '#000' : col,
      'center',
      'middle',
      0.85
    );
  }
  function passBox(g, pass) {
    const [x, y, w, h] = g.cards[3],
      ph = Math.min(30, h * 0.14),
      py = y + h - ph - 6,
      s = `PASS ${pad(pass)}`,
      k = pass > 1 ? 'r' : 'a';
    FR(x + 8, py - 1, w - 16, ph + 2, '#000');
    FR(x + 8, py, w * 0.36, ph, A(k));
    T(
      s,
      x + 8 + w * 0.18,
      py + ph * 0.55,
      fB('PASS 00', w * 0.3, ph * 0.66, 900, 0.86),
      '#000',
      'center',
      'middle',
      0.86
    );
    const m = pass > 1 ? 'CYCLE REPEATED 再試行' : 'INTERLOCK ON 連動中';
    T(m, x + w - 10, py + ph * 0.55, fC(m, w * 0.56, ph * 0.56), A(k), 'right', 'middle');
  }

  /* ---------- over the board: the giant word, the ticker ---------- */
  function bigWord(g, w) {
    const q = g.bq,
      rr0 = q.fs * 3.4 + 30, // the reading's room at the right
      wide = g.port && w.jp.length > 3, // portrait: a long word (the ending) across the whole screen
      cx = wide ? g.dw / 2 : g.port ? q.sx + q.bw / 2 : q.sx + (q.bw - rr0) / 2,
      cy = q.y + q.h * (g.port ? 0.5 : 0.56),
      pw = wide ? g.dw - 40 : g.port ? q.bw * 0.94 : Math.min((q.bw - rr0) * 0.92, 980),
      jf = fM(w.jp, pw * 0.86, Math.min(q.h * (g.port ? 0.14 : 0.3), 220)),
      js = size(jf),
      ef = fB(w.en, pw * 0.86, js * 0.34, 900, 0.86),
      es = size(ef),
      ph = js * 1.05 + es * 1.25 + 30,
      px = cx - pw / 2,
      py = cy - ph / 2,
      c = A(w.k),
      tc = w.inv ? '#000' : c;
    FR(px, py, pw, ph, w.inv ? c : '#000');
    SR(px + 3, py + 3, pw - 6, ph - 6, w.inv ? '#000' : c, 4);
    TI(w.jp, cx, py + 12 + js * 0.52, jf, tc, 'center', 'middle', 1, 2);
    TI(w.en, cx, py + 18 + js * 1.05 + es * 0.5, ef, tc, 'center', 'middle', 0.86);
  }
  const tickW = new Map();
  function ticker(g, lt) {
    const [id, msg, k, t0] = tick(lt),
      fin = id === 'fin',
      inv = fin
        ? lt - t0 > 1.2 || flip(lt - t0, 5)
        : id === 'leak'
          ? flip(lt - t0, 5)
          : t0 > 0 && lt - t0 < 1 && flip(lt - t0, 5),
      TK = g.TK,
      c = A(k),
      tc = inv ? '#000' : c,
      f = FB(TK * 0.5, 900),
      item = `◆ STATUS 作動状況 ▶ ${msg}  ◆  AIRLOCK No.${lockNo}  ◆  PASS ${leak && lt >= tR ? '02' : '01'}  `,
      key = item + '|' + f;
    if (!tickW.has(key)) tickW.set(key, MW(item, f) + 40);
    const iw = tickW.get(key),
      off = ((Math.floor(lt * 12) * 7) % iw) + 0;
    FR(0, 0, g.dw, TK, inv ? c : '#000');
    FR(0, TK - 3, g.dw, 3, c);
    X.save();
    X.beginPath();
    X.rect(0, 0, g.dw, TK);
    X.clip();
    for (let x = -off; x < g.dw; x += iw) TI(item, x, TK * 0.5, f, tc, 'left', 'middle');
    X.restore();
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('s0', lt >= tS0, () => sfx('hydraulic'));
      once('b0', lt >= tB, () => sfx('ratchet'));
      once('s2', lt >= tS2, () => sfx('lock'));
      once('v0', lt >= tP, () => sfx('servo'));
      once('f0', lt >= tP + 0.15, () => sfx('fan'));
      if (leak) {
        once('lk', lt >= tL, () => sfx('ng'));
        once('lk2', lt >= tL + 0.2, () => sfx('alarm'));
        once('r0', lt >= tR, () => sfx('ratchet'));
        once('r1', lt >= tR + 0.6, () => sfx('hydraulic'));
        once('r2', lt >= tR2, () => sfx('lock'));
        once('v2', lt >= tP2, () => sfx('servo'));
        once('f2', lt >= tP2 + 0.15, () => sfx('fan'));
      }
      once('e0', lt >= tE, () => sfx('hydraulic'));
      once('o0', lt >= tO, () => sfx('ratchet'));
      once('o1', lt >= tO1, () => sfx('hydraulic'));
      once('fin', lt >= tF, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        P = Pq(lt),
        m = mix(P, lt),
        inv = leak && lt >= tL && lt < tR && flip(lt - tL, 4),
        key = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== key || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== key) {
            const g = (board.g = geo(dw, dh, port));
            g.bq = brickGeo(g);
            g.cs = calls(g);
            g.cr = {};
            drawStatic(g);
            board.k = key;
            board.ck = {};
          }
          const g = board.g;
          let redraw = false;
          dirty('fill', `${P}|${Math.round(m * 40)}|${inv}`, () => fill(g, P, m, inv));
          const ip = innerPos(lt),
            nbi = boltsIn(lt),
            mk = fault(lt) && flip(lt, 5),
            wi = doorWord(ip, nbi, fault(lt), true);
          dirty('di', `${ip}|${nbi}|${mk}|${wi[0]}`, () => {
            door(g, false, ip, nbi, mk, wi);
            redraw = true;
          });
          const op = outerPos(lt),
            nbo = boltsOut(lt),
            wo = doorWord(op, nbo, false, false);
          dirty('do', `${op}|${nbo}|${wo[0]}`, () => {
            door(g, true, op, nbo, false, wo);
            redraw = true;
          });
          const vo = vent(lt),
            eo = eqv(lt),
            fk = vo ? Math.floor(af / 2) % 4 : -1;
          dirty('vv', vo, () => valve(g, g.av, vC(g), vo));
          dirty('ev', eo, () => valve(g, g.ae, eC(g), eo));
          dirty('fan', fk, () => fan(g, fk));
          g.cs.forEach(spec => {
            const lines =
                spec[0] === 'v1'
                  ? [['V-1 VENT 排気弁', 'c'], vo ? ['OPEN', 'g'] : ['SHUT', 'c']]
                  : [['V-2 EQUALISE 均圧弁', 'c'], eo ? ['OPEN', 'g'] : ['SHUT', 'c']],
              k = lines.map(l => l.join(':')).join('|');
            if (redraw) delete board.ck['k' + spec[0]];
            dirty('k' + spec[0], k, () => (g.cr[spec[0]] = callout(g, spec, lines, g.cr[spec[0]])));
          });
          // the cards' readouts
          dirty('pr', P, () => readout(g, P));
          gin.forEach((v0, i) => {
            const v = lerp(v0, gout[i], m),
              warn = i === 0 && v < 19.5;
            dirty('g' + i, `${v.toFixed(1)}|${warn}`, () => gasRow(g, i, v, warn));
          });
          const pass = leak && lt >= tR ? 2 : 1;
          STEPS.forEach((_, i) => {
            const s = stepState(i, lt),
              ph = flip(lt, 5);
            dirty('st' + i, `${s}|${s === 'active' || s === 'fault' ? ph : 0}|${pass}`, () => step(g, i, s, ph, pass));
          });
          dirty('ps', pass, () => passBox(g, pass));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
      // over the board: the flow in the open lines, the dial's needle, the giant word, the ticker
      const g = board.g;
      space();
      const ch = Math.floor(af / 2) * 6,
        flow = (a, c0, c1) =>
          local(g, () => {
            X.translate(a, c0);
            X.rotate(-Math.PI / 2);
            chevrons(0, -g.pw / 2 + 4, c0 - c1, g.pw - 8, A('g'), ch, 1);
          });
      if (vent(lt)) {
        flow(g.av, g.cb - 6, vC(g) + g.vs + 3);
        flow(g.av, vC(g) - g.vs - 3, fC2(g) + g.fr + 3);
      }
      if (eqv(lt)) {
        flow(g.ae, g.Lc, eC(g) + g.vs + 3);
        flow(g.ae, eC(g) - g.vs - 3, g.Lc - g.cb + 6);
      }
      const p = g.pq;
      if (p.gr >= 8) {
        const a = ang(P),
          r = p.gr * 0.84,
          wd = p.gr * 0.05;
        X.fillStyle = A('w');
        X.beginPath();
        X.moveTo(p.gx + Math.cos(a) * r, p.gy + Math.sin(a) * r);
        X.lineTo(p.gx + Math.cos(a + Math.PI / 2) * wd, p.gy + Math.sin(a + Math.PI / 2) * wd);
        X.lineTo(p.gx - Math.cos(a) * wd * 2, p.gy - Math.sin(a) * wd * 2);
        X.lineTo(p.gx + Math.cos(a - Math.PI / 2) * wd, p.gy + Math.sin(a - Math.PI / 2) * wd);
        X.closePath();
        X.fill();
        X.beginPath();
        X.arc(p.gx, p.gy, wd * 1.6, 0, TAU);
        X.fillStyle = A('a');
        X.fill();
      }
      bigWord(g, word(lt));
      ticker(g, lt);
      X.restore();
    },
  });
});
