import { H, VM, W, X, retarget } from '../core/canvas.js';
import { CHIP, devKey } from '../core/layer.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  fr = t => Math.round(t * 24) * AF; // snapped to the anime-frame grid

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
    );

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). The
   offset is whole device pixels, so the board layer and cached chips land on the pixel grid. X.restore() after. */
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
/* seven-segment readouts through a cache of digit pictures at device resolution (seven()'s segment paths are the
   dearest small thing on a board); '.', ':' and '-' are plain rectangles */
function digits() {
  const m = new Map();
  let key = '',
    k = 1;
  function chip(id, w, h, draw) {
    const kk = X.getTransform().a || 1,
      sk = [W, H, kk.toFixed(4), E.id].join('|');
    if (sk !== key) {
      m.clear();
      key = sk;
      k = kk;
    }
    // too large to be worth a picture (the view magnifies the screen): drawn directly
    if (w * k > CHIP || h * k > CHIP) return null;
    let c = m.get(id);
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
      if (m.size > 500) m.clear();
      c = cv;
      m.set(id, c);
    }
    return c;
  }
  return function num7(str, x, y, h, on, al = 'left') {
    const off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      dw = h * 0.52,
      sp = h * 0.14,
      pw = h * 0.2,
      cw = h * 0.3,
      wOf = c => (c === '.' ? pw : c === ':' ? cw : dw) + sp;
    let tw = -sp;
    for (const c of str) tw += wOf(c);
    let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    for (const c of str) {
      if (c === '.') FR(px + pw * 0.15, y + h - pw * 0.75, pw * 0.6, pw * 0.6, on);
      else if (c === ':') {
        const q = h * 0.1;
        FR(px + cw / 2 - q / 2 + h * 0.02, y + h * 0.28, q, q, on);
        FR(px + cw / 2 - q / 2 - h * 0.02, y + h * 0.66, q, q, on);
      } else if (c === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.08, dw * 0.76, h * 0.16, on);
      else if (c !== ' ') {
        const cv = chip(['d', c, h.toFixed(2), on, off].join('|'), h * 0.75, h, () => seven(c, 0, 0, h, on, off));
        if (cv) X.drawImage(cv, (Math.round(px * k) - 1) / k, (Math.round(y * k) - 1) / k, cv.width / k, cv.height / k);
        else seven(c, px, y, h, on, off);
      }
      px += wOf(c);
    }
    return tw;
  };
}

/* Containment injection (ベークライト注入). Not in the reference videos: an original screen in the 1995 monitors'
   vocabulary. A containment cage is flooded with a hardening resin to hold what is inside it. A cross-section of the
   open-topped cage pit: eight numbered sections between cage bars, a manifold with one injection nozzle over each, an
   elevation ruler, and the contained UNIT as a dashed schematic box; under each section its fill and state. The four
   injection pumps (impellers stepping round on twos), the resin readouts (volume, flow, temperature, viscosity) and
   the hardening percentage with its cure curve. A status window names the phase.
   The arrangement is a colour field (2026-12-11, "vary the layout"; after battery's gradient bezel and schematic's
   spectrum plate): the whole screen a flat resin-coloured gradient, edge to edge, with the panels as black windows
   cut into it, each captioned in black on the field. Landscape: the pumps across the top beside the status window,
   then the resin monitor, the cage and the cure curve side by side, and the title printed along the bottom with the
   clock window. Portrait: the title printed across the top, then the status and clock, the cage, the pumps, and the
   resin monitor beside the cure curve. The field itself is a state: it cuts hard to red at LEAK DETECTED (back at
   VALVE SHUT) and to green at SOLIDIFIED.
   The arc: STANDBY; INJECTING (the nozzles open one by one every 3 anime frames, their streams falling to the floor
   in steps); FILLING (each section's level rises one of 24 steps at a time on its own beat of 2–4 anime frames);
   FILL COMPLETE; HARDENING (section by section the liquid's yellow turns to orange and the hatching closes up as the
   cure passes 25, 50, 75 %; the exotherm lifts the temperature and the viscosity climbs five decades); it ends on
   SOLIDIFIED / 硬化完了, the status window swapping solid ↔ outline at 2.5 a second, then solid. In about 40 % of
   showings (?v=leak|clean pins it) one section breaches its floor halfway up: LEAK DETECTED (the field red, the status
   window swapping at 2.5 Hz, the level dropping, its pump's pressure sagging), VALVE SHUT (the nozzle closed, the
   breach sealed with a plate), REFILL (the nozzle opens again and the section catches up), and the show goes on.
   Cost: the field, the captions and title, frames, the ruler, walls, nozzles, pump casings, labels and the graph axes
   are drawn into one opaque layer the size of the canvas, again only when the size, era, fonts or field state change
   (three or four times a showing); a frame copies it and draws the resin, streams, lamps and numbers (digits from
   cached chips, words through TI). */
EV('bakelite', { tv: 1.2, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    leak = pin === 'leak' || (pin !== 'clean' && chance(0.4)),
    NS = 8, // sections
    NL = 24, // fill steps a section
    DEPTH = 40, // m, the pit's depth (for the ruler)
    cage = pad(ri(1, 14)),
    cap = ri(9, 14) * 100, // m³ a section
    sd = rr(0, 99),
    clk0 = ri(2, 40) * 60 + ri(0, 59),
    t0 = fr(rr(0.35, 0.5)),
    ord = shuffle([...Array(NS).keys()]),
    S = [];
  for (let i = 0; i < NS; i++) {
    const tO = fr(t0 + 0.25 + ord.indexOf(i) * 3 * AF); // the nozzle opens
    S.push({ i, tO, tS: tO + 10 * AF, D: rr(3.6, 4.2), per: ri(2, 4), ph: ri(0, 3), p: i >> 1, q: rr(0.85, 1.1) });
  }
  // a section's level (0..NL) without a leak, from the time on its own beat
  const beat = (s, lt) => (Math.floor((lt * 24 + s.ph) / s.per) * s.per - s.ph) * AF,
    base = (s, q) => {
      const u = clamp((q - s.tS) / s.D, 0, 1);
      return Math.floor((1 - (1 - u) ** 1.25) * NL + 1e-6);
    };
  let Lk = null;
  if (leak) {
    Lk = S[ri(1, NS - 2)];
    Lk.tL0 = fr(Lk.tS + Lk.D * rr(0.42, 0.52));
    Lk.tV = fr(Lk.tL0 + rr(1.0, 1.2));
    Lk.tR = fr(Lk.tV + rr(0.55, 0.7));
    Lk.l0 = base(Lk, Lk.tL0);
    Lk.lV = Math.max(2, Lk.l0 - Math.floor((Lk.tV - Lk.tL0) * 7));
  }
  function level(s, lt) {
    const q = beat(s, lt);
    if (!s.tL0 || q < s.tL0) return base(s, q);
    if (q < s.tV) return Math.max(s.lV, s.l0 - Math.floor((q - s.tL0) * 7));
    if (q < s.tR) return s.lV;
    return Math.min(NL, s.lV + Math.floor((q - s.tR) * 9));
  }
  // when each section is full (first anime frame at NL), and its nozzle closes two frames later
  for (const s of S) {
    let f = Math.round(s.tS * 24);
    while (f < 30 * 24 && level(s, f * AF) < NL) f++;
    s.tF = f * AF;
    s.tC = s.tF + 2 * AF;
  }
  const tAllIn = Math.max(...S.map(s => s.tS)), // every stream is down
    tFull = Math.max(...S.map(s => s.tF)),
    tH0 = fr(tFull + 0.5),
    DH = rr(2.3, 2.6),
    byFull = [...S].sort((a, b) => a.tF - b.tF);
  byFull.forEach((s, k) => (s.hs = tH0 + k * 2 * AF));
  const tH1 = fr(Math.max(...S.map(s => s.hs)) + DH + 2 * AF),
    dur = tH1 + 2.2;
  const open = (s, lt) => lt >= s.tO && lt < s.tC && !(s.tV && lt >= s.tV && lt < s.tR),
    hard = (s, lt) => clamp((quant(lt, 12) - s.hs) / DH, 0, 1),
    stage = h => (h <= 0 ? 0 : h >= 1 ? 4 : 1 + Math.floor(h * 3)), // liquid, three hatchings, solid
    hAvg = lt => S.reduce((a, s) => a + hard(s, lt), 0) / NS,
    vol = lt => Math.round(S.reduce((a, s) => a + (level(s, lt) / NL) * cap * s.q, 0)),
    VMAX = S.reduce((a, s) => a + cap * s.q, 0);
  // the four pumps, two sections each: running from their start until both nozzles have closed
  const P = [0, 1, 2, 3].map(p => {
    const ss = S.filter(s => s.p === p);
    return {
      ss,
      t0: fr(t0 + p * 4 * AF),
      t1: Math.max(...ss.map(s => s.tC)),
      a0: rr(0, TAU),
      pr: rr(2.2, 2.8),
      lk: ss.includes(Lk),
    };
  });
  const run = (p, lt) => lt >= p.t0 && lt < p.t1;
  function pres(p, lt) {
    if (!run(p, lt)) return 0;
    const q = quant(lt, 12),
      up = clamp((q - p.t0) / 0.33, 0, 1),
      j = (hash(Math.floor(q * 12) * 1.7 + p.a0 * 9 + sd) - 0.5) * 0.08;
    return p.pr * up * (p.lk && lt >= Lk.tL0 && lt < Lk.tV ? 0.48 : 1) + j * up;
  }
  // flow: the open nozzles' share; temperature: mixing warms the pit a little, then the cure's exotherm
  const Ta = rr(21, 24),
    Tp = rr(50, 60),
    v0 = rr(0.8, 1.1),
    flow = lt => {
      const q = quant(lt, 12),
        n = S.reduce((a, s) => a + (open(s, lt) && lt >= s.tS ? s.q : 0), 0);
      return n ? Math.round(n * (cap / 4.0) * (1 + (hash(Math.floor(q * 12) + sd) - 0.5) * 0.04)) : 0;
    },
    temp = lt => {
      const h = hAvg(lt),
        ex = h < 0.6 ? Tp * (h / 0.6) ** 1.4 : Tp * (1 - 0.28 * ((h - 0.6) / 0.4)),
        j = (hash(Math.floor(lt * 12) * 0.31 + sd) - 0.5) * 0.3;
      return Ta + 7 * (vol(lt) / VMAX) + ex + j;
    },
    visc = lt => v0 * 10 ** (5.2 * hAvg(lt) ** 1.5) * (1 + (hash(Math.floor(lt * 12) * 0.7 + sd) - 0.5) * 0.04);

  // ---- the band's phases ----
  const PH = [
    [0, 'STANDBY', '待機', 'a'],
    [t0, 'INJECTING', '注入開始', 'a'],
    [tAllIn, 'FILLING', '充填中', 'a'],
  ];
  if (Lk)
    PH.push(
      [Lk.tL0, 'LEAK DETECTED', '漏出検知', 'r'],
      [Lk.tV, 'VALVE SHUT', '弁閉鎖', 'b'],
      [Lk.tR, 'REFILL', '再注入', 'a']
    );
  PH.push(
    [tFull, 'FILL COMPLETE', '充填完了', 'g'],
    [tH0, 'HARDENING', '硬化中', 'a'],
    [tH1, 'SOLIDIFIED', '硬化完了', 'g']
  );
  PH.sort((a, b) => a[0] - b[0]);
  const phase = lt => {
    let i = 0;
    while (i + 1 < PH.length && lt >= PH[i + 1][0]) i++;
    return i;
  };

  // ---- the field: a gradient per state, chosen per era (the cel eras' resin yellow to orange; Rebuild's warmer
  // spectrum); hard cuts, no fades ----
  const FIELD = {
      norm: {
        cel: [
          [0, '#d6a826'],
          [0.5, '#e0841c'],
          [1, '#b8461a'],
        ],
        rb: [
          [0, '#e0922c'],
          [0.55, '#cc4a58'],
          [1, '#6e38b0'],
        ],
      },
      leak: {
        cel: [
          [0, '#c8141c'],
          [1, '#8a0a12'],
        ],
        rb: [
          [0, '#e8184c'],
          [1, '#9c0c38'],
        ],
      },
      solid: {
        cel: [
          [0, '#80c040'],
          [0.5, '#3fae58'],
          [1, '#2a8a7c'],
        ],
        rb: [
          [0, '#40c8a0'],
          [1, '#3070e0'],
        ],
      },
    },
    fieldOf = lt => (Lk && lt >= Lk.tL0 && lt < Lk.tV ? 'leak' : lt >= tH1 ? 'solid' : 'norm');

  // ---- layout, in design units: black windows cut into the field, each with a caption strip above it ----
  const CAP = 30;
  function cageGeo([x, y, w, h]) {
    const BH = 6,
      rul = Math.min(66, w * 0.1),
      wt = clamp(w * 0.02, 10, 18),
      chipH = clamp(h * 0.15, 48, 76),
      nozH = clamp(h * 0.13, 44, 80),
      cx0 = x + rul + wt + 10,
      cx1 = x + w - wt - 14,
      cy0 = y + BH + nozH + 8,
      cy1 = y + h - chipH - wt - 12;
    return {
      x,
      y,
      w,
      h,
      BH,
      wt,
      chipH,
      cx0,
      cx1,
      cy0,
      cy1,
      ch: cy1 - cy0,
      cw: (cx1 - cx0) / NS,
      pipeY: y + BH + Math.max(nozH * 0.36, 22),
      tipY: cy0 - 4,
      chipY: cy1 + wt + 6,
    };
  }
  // each pump's impeller, its info box, and its label in the cell's top-left corner, clear of the impeller
  function pumpGeo([x, y, w, h]) {
    const BH = 8,
      cw = (w - 16) / 4,
      ih = h - BH - 14,
      horiz = cw > ih * 1.25;
    return [0, 1, 2, 3].map(i => {
      const x0 = x + 8 + cw * i,
        lx = x0 + 6,
        ly = y + BH + 2;
      if (horiz) {
        const r = Math.min(ih / 2 - 8, cw * 0.22),
          cx = x0 + 24 + r,
          cy = y + BH + 7 + ih / 2,
          ix = cx + r + 12;
        return { x0, cw, r, cx, cy, lx, ly, info: [ix, y + BH + 10, x0 + cw - 6 - ix, ih - 6] };
      }
      const r = Math.max(12, Math.min(cw * 0.3, (ih - 66) / 2)),
        cx = x0 + cw / 2,
        cy = y + BH + 10 + r,
        iy = cy + r + 8;
      return { x0, cw, r, cx, cy, lx, ly, info: [x0 + 6, iy, cw - 12, y + h - 6 - iy] };
    });
  }
  function readGeo([x, y, w, h]) {
    const iy = y + 10,
      ih = h - 20;
    // a tall window stacks the four boxes; a flat one (a tablet held upright) puts them in one row
    if (h > w * 1.25) {
      const bh = (ih - 30) / 4;
      return [0, 1, 2, 3].map(i => [x + 10, iy + i * (bh + 10), w - 20, bh]);
    }
    const bw = (w - 30) / 2,
      bh = (ih - 10) / 2;
    if (bw / bh > 4.5) {
      const b4 = (w - 50) / 4;
      return [0, 1, 2, 3].map(i => [x + 10 + i * (b4 + 10), iy, b4, ih]);
    }
    return [0, 1, 2, 3].map(i => [x + 10 + (i % 2) * (bw + 10), iy + Math.floor(i / 2) * (bh + 10), bw, bh]);
  }
  function cureGeo([x, y, w, h]) {
    // a tall window: the percentage over the graph; a wide one: side by side
    if (h > w * 0.9) {
      const ph = Math.round(h * 0.3),
        gx = x + 52,
        gy = y + ph + 34;
      return { pct: [x + 16, y + 12, w - 32, ph], gr: [gx, gy, x + w - 18 - gx, y + h - 32 - gy] };
    }
    const lw = Math.min(w * 0.36, 300),
      gx = x + lw + 26,
      gy = y + 18;
    return { pct: [x + 14, y + 10, lw - 12, h - 20], gr: [gx, gy, x + w - 16 - gx, y + h - 30 - gy] };
  }
  function geo(dw, dh, port) {
    const M = port ? 26 : 32,
      G = 20;
    let cage, pump, read, cure, stw, clk, ttl;
    if (!port) {
      // the pumps and the status window across the top; resin, cage and cure in a row; the title along the bottom
      const tz = 128,
        sw = Math.round(clamp(dw * 0.27, 340, 480)),
        y1 = 10 + CAP,
        r1 = 148,
        y2 = y1 + r1 + G + CAP,
        h2 = dh - tz - G - y2,
        rw = Math.round(clamp(dw * 0.19, 240, 340)),
        cw = Math.round(clamp(dw * 0.25, 300, 460)),
        ckw = Math.round(clamp(dw * 0.19, 260, 340));
      pump = [M, y1, dw - 2 * M - G - sw, r1];
      stw = [dw - M - sw, y1, sw, r1];
      read = [M, y2, rw, h2];
      cage = [M + rw + G, y2, dw - 2 * M - rw - cw - 2 * G, h2];
      cure = [dw - M - cw, y2, cw, h2];
      ttl = [M, dh - tz + 4, dw - 2 * M - ckw - 2 * G, tz - 22];
      clk = [dw - M - ckw, dh - tz + CAP + 2, ckw, tz - CAP - 20];
    } else {
      // the title across the top; status and clock; the cage; the pumps; resin beside cure
      const bw = dw - 2 * M,
        th = Math.round(clamp(dh * 0.13, 150, 220)),
        y0 = 12 + th + G,
        sa = Math.round(clamp(dh * 0.085, 110, 150)),
        av = dh - M - y0 - 4 * CAP - 3 * G - sa,
        cg = Math.round(av * 0.42),
        pp = Math.round(av * 0.2),
        dd = av - cg - pp,
        ckw = Math.round(bw * 0.34),
        hw = Math.round((bw - G) / 2);
      let y = y0 + CAP;
      ttl = [M, 12, bw, th];
      stw = [M, y, bw - ckw - G, sa];
      clk = [M + bw - ckw, y, ckw, sa];
      y += sa + G + CAP;
      cage = [M, y, bw, cg];
      y += cg + G + CAP;
      pump = [M, y, bw, pp];
      y += pp + G + CAP;
      read = [M, y, hw, dd];
      cure = [M + hw + G, y, bw - hw - G, dd];
    }
    return {
      dw,
      dh,
      M,
      port,
      ttl,
      stw,
      clk,
      cage,
      pump,
      read,
      cure,
      c: cageGeo(cage),
      P: pumpGeo(pump),
      R: readGeo(read),
      C: cureGeo(cure),
    };
  }

  // a window cut into the field: its caption printed in black above it (a marker block, the English, the Japanese at
  // the right), the window black with a thin line inside its edge
  function win([x, y, w, h], en, jp) {
    const cy = y - CAP / 2 - 1,
      jf = fM(jp, w * 0.32, CAP * 0.64),
      jw = MW(jp, jf);
    FR(x, y - CAP + 7, 9, CAP - 13, '#000');
    T(en, x + 17, cy, fB(en, w - jw - 40, CAP * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, x + w, cy, jf, '#000', 0.6, 'right', 'middle');
    FR(x, y, w, h, '#000');
    SR(x + 5, y + 5, w - 10, h - 10, A('a', 0.55), 1.5);
  }
  // the field edge to edge (in device pixels, so a letterboxed window is field to its edges too), its gradient from
  // corner to corner of the screen: the canvas may hold part of it, magnified z times (core/canvas.js)
  function fieldFill(st) {
    const cw = X.canvas.width,
      ch = X.canvas.height,
      z = VM[0] / (cw / W),
      gr = X.createLinearGradient(VM[4], VM[5], VM[4] + cw * z, VM[5] + ch * z);
    FIELD[st][CEL() ? 'cel' : 'rb'].forEach(([p, c]) => gr.addColorStop(p, c));
    X.fillStyle = gr;
    X.fillRect(0, 0, cw, ch);
  }
  // in design units: register dashes down both margins, and the title printed on the field
  function fieldStatic(g) {
    const { dw, dh, M, port } = g;
    X.fillStyle = '#000';
    X.beginPath();
    for (let y = 40; y < dh - 40; y += 26) {
      X.rect(M / 2 - 2, y, 4, 12);
      X.rect(dw - M / 2 - 2, y, 4, 12);
    }
    X.fill();
    const [x, y, w, h] = g.ttl,
      j = 'ベークライト注入',
      e = 'CONTAINMENT INJECTION',
      sub = `CAGE ${cage} // HARDENING RESIN // EMERGENCY IMMOBILIZATION 緊急拘束`;
    if (port) {
      TS(j, x, y + h * 0.3, fM(j, w, h * 0.5), '#000', 2, 'left', 'middle');
      T(e, x, y + h * 0.72, fB(e, w, h * 0.26, 900, 0.82), '#000', 'left', 'middle', 0.82);
      T(sub, x, y + h * 0.96, fC(sub, w, h * 0.1), '#000', 'left', 'alphabetic');
      return;
    }
    const jf = fM(j, w * 0.56, h * 0.86),
      jw = MW(j, jf),
      ex = x + jw + 30,
      ew = x + w - ex;
    TS(j, x, y + h * 0.5, jf, '#000', 2, 'left', 'middle');
    T(e, ex, y + h * 0.36, fB(e, ew, h * 0.5, 900, 0.82), '#000', 'left', 'middle', 0.82);
    T(sub, ex, y + h * 0.84, fC(sub, ew, h * 0.17), '#000', 'left', 'middle');
  }

  /* ---------- the static board (into the layer) ---------- */
  function drawStatic(g) {
    fieldStatic(g);
    win(g.stw, 'STATUS', '状況');
    win(g.clk, 'CAGE-' + cage, '拘束ケージ');
    cageStatic(g.c);
    win(g.pump, 'INJECTION PUMPS', '注入ポンプ');
    g.P.forEach((p, i) => {
      X.strokeStyle = A('a');
      X.lineWidth = Math.max(2, p.r * 0.07);
      X.beginPath();
      X.arc(p.cx, p.cy, p.r, 0, TAU);
      X.stroke();
      // the discharge stub, tangent at the top
      FR(p.cx, p.cy - p.r - 1, p.r * 1.05, Math.max(4, p.r * 0.16), A('a', 0.8));
      const f = FB(clamp(p.r * 0.32, 11, 17), 900);
      T('P-' + (i + 1), p.lx, p.ly, f, A('a'), 'left', 'top');
      const [ix, iy, iw, ih] = p.info;
      T('MPa', ix + iw, iy + ih * 0.5, FB(clamp(ih * 0.15, 9, 14), 800), A('a', 0.8), 'right', 'top');
    });
    win(g.read, 'RESIN MONITOR', '樹脂計測');
    const RL = [
      ['VOLUME', '注入量', 'm³'],
      ['FLOW RATE', '流量', 'm³/s'],
      ['TEMPERATURE', '温度', '°C'],
      ['VISCOSITY', '粘度', 'Pa·s'],
    ];
    g.R.forEach(([x, y, w, h], i) => {
      SR(x, y, w, h, A('a', 0.75), 2);
      const [en, jp, u] = RL[i],
        jf = fM(jp, w * 0.3, h * 0.2);
      T(en, x + 10, y + h * 0.16, fB(en, w - MW(jp, jf) - 34, h * 0.15, 800), A('a'), 'left', 'middle');
      TS(jp, x + w - 10, y + h * 0.17, jf, A('a'), 0.4, 'right', 'middle');
      T(u, x + 10, y + h * 0.62, FB(clamp(h * 0.13, 10, 20), 800), A('a', 0.85), 'left', 'middle');
    });
    win(g.cure, 'HARDENING // CURE CURVE', '硬化率');
    const [px, py, pw, ph] = g.C.pct;
    T('CURE', px, py + ph * 0.12, FB(clamp(ph * 0.16, 10, 18), 800), A('a'), 'left', 'middle');
    // the graph: axes, a grid, the limit line, a legend
    const [gx, gy, gw, gh] = g.C.gr;
    if (gw > 40 && gh > 30) {
      X.strokeStyle = A('a', 0.2);
      X.lineWidth = 1;
      X.beginPath();
      for (let k = 1; k < 4; k++) {
        X.moveTo(gx, gy + (gh * k) / 4);
        X.lineTo(gx + gw, gy + (gh * k) / 4);
      }
      for (let s = 2; s < dur; s += 2) {
        X.moveTo(gx + (gw * s) / dur, gy);
        X.lineTo(gx + (gw * s) / dur, gy + gh);
      }
      X.stroke();
      X.strokeStyle = A('a', 0.8);
      X.lineWidth = 2;
      X.beginPath();
      X.moveTo(gx, gy);
      X.lineTo(gx, gy + gh);
      X.lineTo(gx + gw, gy + gh);
      X.stroke();
      X.strokeStyle = A('r', 0.8);
      X.setLineDash([6, 4]);
      X.beginPath();
      X.moveTo(gx, gy + gh * (1 - 95 / 120));
      X.lineTo(gx + gw, gy + gh * (1 - 95 / 120));
      X.stroke();
      X.setLineDash([]);
      const lf = FB(clamp(gh * 0.12, 9, 13), 800);
      T('LIMIT 95°C', gx + gw - 2, gy + gh * (1 - 95 / 120) + 3, lf, A('r'), 'right', 'top');
      T('120°', gx - 4, gy, lf, A('a', 0.7), 'right', 'middle');
      T('100%', gx + gw - 2, gy - 2, lf, A('g', 0.8), 'right', 'bottom');
      T('0', gx - 4, gy + gh, lf, A('a', 0.7), 'right', 'middle');
      const ly = gy + gh + 13;
      FR(gx, ly - 2, 16, 4, A('r'));
      T('TEMP 温度', gx + 22, ly, lf, A('a', 0.85), 'left', 'middle');
      const tx = gx + 32 + MW('TEMP 温度', lf);
      FR(tx, ly - 2, 16, 4, A('g'));
      T('CURE 硬化', tx + 22, ly, lf, A('a', 0.85), 'left', 'middle');
      T('T+' + Math.round(dur) + 's', gx + gw, ly, lf, A('a', 0.7), 'right', 'middle');
    }
  }
  function cageStatic(c) {
    win([c.x, c.y, c.w, c.h], 'CAGE CROSS-SECTION // RESIN FILL', '拘束ケージ断面');
    const ac = A('a');
    // walls and floor, hatched
    const walls = [
      [c.cx0 - c.wt, c.cy0 - 6, c.wt, c.ch + 6],
      [c.cx1, c.cy0 - 6, c.wt, c.ch + 6],
      [c.cx0 - c.wt, c.cy1, c.cx1 - c.cx0 + 2 * c.wt, c.wt],
    ];
    for (const [x, y, w, h] of walls) {
      FR(x, y, w, h, A('a', 0.16));
      stripes(x, y, w, h, A('a', 0.45), 5, 0);
      SR(x, y, w, h, ac, 2);
    }
    // the empty cage: bars between the sections, girders at each quarter
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 2;
    X.beginPath();
    for (let i = 1; i < NS; i++) {
      X.moveTo(c.cx0 + i * c.cw, c.cy0);
      X.lineTo(c.cx0 + i * c.cw, c.cy1);
    }
    for (const l of [6, 12, 18]) {
      const yy = c.cy1 - (l / NL) * c.ch;
      X.moveTo(c.cx0, yy);
      X.lineTo(c.cx1, yy);
    }
    X.stroke();
    // the manifold and the nozzles
    FR(c.cx0 - c.wt, c.pipeY - 5, c.cx1 - c.cx0 + 2 * c.wt, 10, A('a', 0.85));
    const nf = FB(clamp(Math.min(c.cw * 0.2, c.pipeY - c.y - c.BH - 9), 8, 14), 900);
    for (let i = 0; i < NS; i++) {
      const nx = c.cx0 + (i + 0.5) * c.cw,
        tw = c.cw * 0.22,
        bw = c.cw * 0.1;
      X.beginPath();
      X.moveTo(nx - tw, c.pipeY + 5);
      X.lineTo(nx + tw, c.pipeY + 5);
      X.lineTo(nx + bw, c.tipY);
      X.lineTo(nx - bw, c.tipY);
      X.closePath();
      X.fillStyle = '#000';
      X.fill();
      X.strokeStyle = ac;
      X.lineWidth = 2;
      X.stroke();
      T('N' + (i + 1), nx, c.pipeY - 8, nf, ac, 'center', 'alphabetic');
    }
    // the elevation ruler
    const rx = c.cx0 - c.wt - 8,
      rf = FB(clamp(c.ch * 0.032, 9, 14), 800);
    X.strokeStyle = ac;
    X.lineWidth = 2;
    X.beginPath();
    X.moveTo(rx, c.cy0);
    X.lineTo(rx, c.cy1);
    for (let l = 0; l <= NL; l++) {
      const yy = c.cy1 - (l / NL) * c.ch,
        mj = l % 6 === 0;
      X.moveTo(rx - (mj ? 12 : 6), yy);
      X.lineTo(rx, yy);
    }
    X.stroke();
    for (let l = 0; l <= NL; l += 6) {
      const e = -Math.round(((NL - l) / NL) * DEPTH);
      T(e ? String(e) : '±0', rx - 15, c.cy1 - (l / NL) * c.ch, rf, ac, 'right', 'middle');
    }
    T('EL m', rx - 15, c.cy0 - 22, rf, A('a', 0.7), 'right', 'middle');
    // the sections' names under the floor
    const sf = FB(clamp(c.chipH * 0.2, 9, 15), 900);
    for (let i = 0; i < NS; i++)
      T('S' + pad(i + 1), c.cx0 + (i + 0.5) * c.cw, c.chipY + c.chipH * 0.12, sf, ac, 'center', 'middle');
  }

  /* ---------- what changes (drawn over the layer every frame) ---------- */
  function hatch(x, y, w, h, st) {
    const sp = [0, 22, 14, 14, 9][st];
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.beginPath();
    for (let d = -h; d < w; d += sp) {
      X.moveTo(x + d, y + h);
      X.lineTo(x + d + h, y);
    }
    if (st >= 3)
      for (let d = 0; d < w + h; d += sp) {
        X.moveTo(x + d, y + h);
        X.lineTo(x + d - h, y);
      }
    X.strokeStyle = 'rgba(0,0,0,.5)';
    X.lineWidth = 2;
    X.stroke();
    X.restore();
  }
  function sState(s, lt) {
    if (lt < s.tO) return ['WAIT', 'a', 0];
    if (s.tL0 && lt >= s.tL0 && lt < s.tV) return ['LEAK', 'r', 2];
    if (s.tL0 && lt >= s.tV && lt < s.tR) return ['SHUT', 'b', 1];
    const h = hard(s, lt);
    if (h >= 1) return ['SOLID', 'g', 1];
    if (h > 0) return ['CURE', 'a', 0];
    if (lt >= s.tF) return ['FULL', 'g', 0];
    if (lt < s.tS) return ['INJ', 'b', 0];
    if (s.tL0 && lt >= s.tR) return ['REFILL', 'b', 0];
    return ['FILL', 'a', 0];
  }
  function cageLive(c, lt, num7) {
    const af = Math.floor(lt * 24);
    // the resin, then the cage bars showing dark through it
    const bars = [];
    for (const s of S) {
      const lv = level(s, lt);
      if (lv <= 0) continue;
      const x0 = c.cx0 + s.i * c.cw,
        yS = c.cy1 - (lv / NL) * c.ch,
        st = stage(hard(s, lt));
      FR(x0, yS, c.cw, c.cy1 - yS, st ? A('a', st >= 4 ? 0.8 : 0.62) : A('b', 0.52));
      if (st) hatch(x0, yS, c.cw, c.cy1 - yS, st);
      else FR(x0, yS - 1.5, c.cw, 3, A('w'));
      bars.push([x0, yS]);
    }
    X.beginPath();
    for (const [x0, yS] of bars) {
      for (const xx of [x0, x0 + c.cw])
        if (xx > c.cx0 + 1 && xx < c.cx1 - 1) {
          X.moveTo(xx, yS);
          X.lineTo(xx, c.cy1);
        }
      for (const l of [6, 12, 18]) {
        const yy = c.cy1 - (l / NL) * c.ch;
        if (yy > yS) {
          X.moveTo(x0, yy);
          X.lineTo(x0 + c.cw, yy);
        }
      }
    }
    X.strokeStyle = 'rgba(0,0,0,.42)';
    X.lineWidth = 2;
    X.stroke();
    // the streams: dashes falling on twos from each open nozzle to the surface (or as far as they have fallen)
    const per = 22,
      dash = 14,
      off = ((Math.floor(lt * 12) % 3) * per) / 3,
      sw = c.cw * 0.12;
    X.beginPath();
    for (const s of S) {
      if (!open(s, lt) || level(s, lt) >= NL) continue;
      const nx = c.cx0 + (s.i + 0.5) * c.cw,
        yS = c.cy1 - (level(s, lt) / NL) * c.ch,
        fall = clamp((Math.floor((af - Math.round(s.tO * 24)) / 2) * 2) / 10, 0, 1),
        yE = c.tipY + (yS - c.tipY) * (s.tV && lt >= s.tR ? 1 : fall);
      for (let yy = c.tipY + off - per; yy < yE; yy += per) {
        const a = Math.max(yy, c.tipY),
          b = Math.min(yy + dash, yE);
        if (b > a) X.rect(nx - sw / 2, a, sw, b - a);
      }
    }
    X.fillStyle = A('b');
    X.fill();
    // nozzle valve lamps: green open (white on the frames it opens), red while shut on a leak
    const ls = Math.min(c.cw * 0.14, (c.tipY - c.pipeY) * 0.34),
      ly = (c.pipeY + 5 + c.tipY) / 2 - ls / 2;
    for (const s of S) {
      const nx = c.cx0 + (s.i + 0.5) * c.cw;
      let col = null;
      if (s.tV && lt >= s.tL0 && lt < s.tR) col = lt >= s.tV ? A('r') : flip(lt, 12) ? A('r') : A('g');
      else if (open(s, lt)) col = lt - s.tO < 4 * AF && flip(lt, 12) ? A('w') : A('g');
      if (col) FR(nx - ls / 2, ly, ls, ls, col);
      else SR(nx - ls / 2 + 1, ly + 1, ls - 2, ls - 2, A('a', 0.5), 1.5);
    }
    // the leak: a breach in the floor under its section, then a sealing plate
    if (Lk && lt >= Lk.tL0) {
      const x0 = c.cx0 + Lk.i * c.cw,
        fy = c.cy1;
      if (lt < Lk.tV) {
        FR(x0, fy, c.cw, c.wt, flip(lt, 12) ? A('r') : '#000');
        X.strokeStyle = flip(lt, 12) ? '#000' : A('r');
        X.lineWidth = 3;
        X.beginPath();
        for (let k = 0; k <= 6; k++) X.lineTo(x0 + c.cw * (0.15 + k * 0.117), fy + (k % 2 ? c.wt * 0.85 : c.wt * 0.15));
        X.stroke();
        const tg = 'BREACH',
          tf = fB(tg, c.cw * 0.9, 16);
        FR(x0 + 3, fy - 30, c.cw - 6, 22, A('r'));
        TI(tg, x0 + c.cw / 2, fy - 18.5, tf, '#000', 'center', 'middle');
      } else {
        FR(x0 - 2, fy - 2, c.cw + 4, c.wt + 4, A('w'));
        TI('SEAL', x0 + c.cw / 2, fy + c.wt / 2 + 0.5, fB('SEAL', c.cw * 0.6, c.wt * 0.8), '#000', 'center', 'middle');
      }
    }
    // the contained unit: a dashed schematic box over the middle sections, with its tag
    const ux0 = c.cx0 + 3 * c.cw + c.cw * 0.14,
      ux1 = c.cx0 + 5 * c.cw - c.cw * 0.14,
      uy0 = c.cy0 + c.ch * 0.13,
      uy1 = c.cy1 - c.ch * 0.05;
    X.strokeStyle = A('w', 0.9);
    X.lineWidth = 2.5;
    X.setLineDash([10, 6]);
    X.strokeRect(ux0, uy0, ux1 - ux0, uy1 - uy0);
    X.setLineDash([]);
    const pw = (ux1 - ux0) * 0.8,
      phh = Math.min(64, c.ch * 0.14),
      pcx = (ux0 + ux1) / 2,
      pcy = uy0 + (uy1 - uy0) * 0.32;
    FR(pcx - pw / 2, pcy - phh / 2, pw, phh, '#000');
    SR(pcx - pw / 2, pcy - phh / 2, pw, phh, A('w', 0.9), 2);
    TI('UNIT', pcx, pcy - phh * 0.14, fB('UNIT', pw * 0.8, phh * 0.46), A('w'), 'center', 'middle');
    TI('拘束対象', pcx, pcy + phh * 0.26, fM('拘束対象', pw * 0.8, phh * 0.26), A('w'), 'center', 'middle');
    // under each section: its fill and its state
    const pf = FT(clamp(c.chipH * 0.22, 9, 16)),
      wf = fB('REFILL', c.cw - 14, c.chipH * 0.26),
      bh = c.chipH * 0.42,
      by = c.chipY + c.chipH * 0.56;
    for (const s of S) {
      const x0 = c.cx0 + s.i * c.cw,
        lv = level(s, lt),
        [wd, k, solid] = sState(s, lt),
        on = solid === 2 ? flip(lt, 12) : solid === 1;
      T(
        Math.round((lv / NL) * 100) + '%',
        x0 + c.cw / 2,
        c.chipY + c.chipH * 0.36,
        pf,
        lv >= NL ? A('g') : A('w'),
        'center',
        'middle'
      );
      if (on) FR(x0 + 3, by, c.cw - 6, bh, A(k));
      else SR(x0 + 4, by + 1, c.cw - 8, bh - 2, A(k, k === 'a' && wd === 'WAIT' ? 0.4 : 1), 2);
      TI(wd, x0 + c.cw / 2, by + bh * 0.54, wf, on ? '#000' : A(k), 'center', 'middle');
    }
  }
  function pumpsLive(g, lt, num7) {
    P.forEach((p, i) => {
      const q = g.P[i],
        on = run(p, lt),
        steps = Math.floor((clamp(lt, p.t0, p.t1) - p.t0) * 12),
        ang = p.a0 + steps * 0.7,
        r = q.r;
      X.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = ang + (k * TAU) / 3;
        X.moveTo(q.cx + Math.cos(a) * r * 0.2, q.cy + Math.sin(a) * r * 0.2);
        X.quadraticCurveTo(
          q.cx + Math.cos(a + 0.5) * r * 0.62,
          q.cy + Math.sin(a + 0.5) * r * 0.62,
          q.cx + Math.cos(a + 0.95) * r * 0.82,
          q.cy + Math.sin(a + 0.95) * r * 0.82
        );
      }
      X.strokeStyle = on ? A('w') : A('a', 0.55);
      X.lineWidth = Math.max(2.5, r * 0.11);
      X.lineCap = 'round';
      X.stroke();
      X.lineCap = 'butt';
      X.fillStyle = on ? A('w') : A('a', 0.55);
      X.beginPath();
      X.arc(q.cx, q.cy, r * 0.18, 0, TAU);
      X.fill();
      // the lamp and the discharge pressure
      const [ix, iy, iw, ih] = q.info,
        lowP = p.lk && lt >= Lk.tL0 && lt < Lk.tV,
        wd = lowP ? 'LOW' : on ? 'RUN' : 'STOP',
        k = lowP ? 'r' : on ? 'g' : 'a',
        lh = ih * 0.36,
        lon = lowP ? flip(lt, 12) : on;
      if (lon) FR(ix, iy, iw, lh, A(k));
      else SR(ix + 1, iy + 1, iw - 2, lh - 2, A(k, on ? 1 : 0.5), 2);
      TI(
        wd,
        ix + iw / 2,
        iy + lh * 0.54,
        fB('STOP', iw * 0.7, lh * 0.66),
        lon ? '#000' : A(k, on || lowP ? 1 : 0.6),
        'center',
        'middle'
      );
      const v = pres(p, lt),
        uw = MW('MPa', FB(clamp(ih * 0.15, 9, 14), 800)) + 8,
        vh = Math.min(ih * 0.4, (iw - uw) / 2.5);
      num7(v.toFixed(2), ix + iw - uw, iy + ih * 0.5, vh, lowP ? A('r') : on ? A('w') : A('a', 0.5), 'right');
    });
  }
  function readsLive(g, lt, num7) {
    const v = vol(lt),
      f = flow(lt),
      tc = temp(lt),
      vs = visc(lt),
      e = Math.floor(Math.log10(vs) + 1e-9),
      vals = [
        [pad(v, 5), v / VMAX, 'w'],
        [pad(f, 4), f / ((cap / 4) * 9), 'w'],
        [tc.toFixed(1).padStart(4, '0'), tc / 100, tc >= 90 ? 'r' : 'w'],
        [(vs / 10 ** e).toFixed(2), Math.log10(vs) / 6, 'w'],
      ];
    g.R.forEach(([x, y, w, h], i) => {
      const [s, fr0, k] = vals[i],
        ex = i === 3 ? 'E' + (e < 0 ? '-' : '+') + pad(Math.abs(e)) : '',
        ef = FB(clamp(h * 0.16, 10, 22), 900),
        eW = ex ? MW(ex, ef) + 8 : 0,
        vh = Math.min(h * 0.4, (w * 0.7 - eW) / (s.length * 0.62)),
        vy = y + h * 0.3;
      num7(s, x + w - 12 - eW, vy, vh, A(k), 'right');
      if (ex) T(ex, x + w - 10, vy + vh, ef, A(k), 'right', 'alphabetic');
      // a 16-step bar along the bottom
      const n = 16,
        bx = x + 10,
        bw = w - 20,
        by = y + h * 0.8,
        bh2 = Math.max(4, h * 0.1),
        p = bw / n,
        lit = Math.floor(clamp(fr0, 0, 1) * n + 1e-6);
      for (let j = 0; j < n; j++) {
        const red = i === 2 && j >= n * 0.9;
        if (j < lit) FR(bx + j * p + 1, by, p - 2, bh2, red ? A('r') : A('a'));
        else SR(bx + j * p + 1.5, by + 0.5, p - 3, bh2 - 1, red ? A('r', 0.6) : A('a', 0.3), 1);
      }
    });
  }
  function cureLive(g, lt, num7) {
    const [px, py, pw, ph] = g.C.pct,
      h = hAvg(lt),
      done = lt >= tH1,
      s = (h * 100).toFixed(1).padStart(5, '0'),
      vh = Math.min(ph * 0.5, (pw - 40) / (4 * 0.66 + 0.34)),
      tw = num7(s, px, py + ph * 0.26, vh, done ? A('g') : h > 0 ? A('w') : A('a', 0.6));
    TI('%', px + tw + 8, py + ph * 0.26 + vh, FB(Math.min(vh * 0.5, 30), 900), A('a'), 'left', 'alphabetic');
    // a 20-step bar under the number
    const n = 20,
      by = py + ph * 0.26 + vh + Math.min(16, ph * 0.1),
      bh = Math.max(5, Math.min(14, ph * 0.1)),
      p = pw / n,
      lit = Math.floor(h * n + 1e-6);
    for (let j = 0; j < n; j++)
      if (j < lit) FR(px + j * p + 1, by, p - 2, bh, done ? A('g') : A('a'));
      else SR(px + j * p + 1.5, by + 0.5, p - 3, bh - 1, A('a', 0.3), 1);
    // the curves, drawn up to now in steps of a sixth of a second
    const [gx, gy, gw, gh] = g.C.gr;
    if (gw <= 40 || gh <= 30) return;
    const tN = Math.min(quant(lt, 6), dur),
      pts = [];
    for (let t = 0; t <= tN + 1e-6; t += 1 / 6) pts.push([gx + (gw * t) / dur, temp(t), hAvg(t)]);
    X.lineWidth = 2.5;
    for (const [k, idx] of [
      ['r', 1],
      ['g', 2],
    ]) {
      X.strokeStyle = A(k);
      X.beginPath();
      for (const p of pts) {
        const v = idx === 1 ? p[1] / 120 : p[2];
        X.lineTo(p[0], gy + gh * (1 - clamp(v, 0, 1)));
      }
      X.stroke();
    }
    const cx = gx + (gw * tN) / dur;
    FR(cx - 1, gy, 2, gh, A('w', 0.6));
  }
  // the clock window: the cage's running clock
  function clockLive(g, lt, num7) {
    const [x, y, w, h] = g.clk,
      f = Math.floor(lt * 24) + clk0 * 24,
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      ch = Math.min(h * 0.5, (w - 40) / 4.9);
    num7(clk, x + w / 2, y + (h - ch) / 2, ch, A('w'), 'center');
  }
  // the status window: the phase in English and Japanese, the phase count, the fill or cure progress, hazard stripes
  // on a leak; it swaps solid ↔ outline at 2.5 Hz on LEAK DETECTED and on SOLIDIFIED (then holds solid)
  function status(g, lt, num7) {
    const [x0, y0, w0, h0] = g.stw,
      x = x0 + 5,
      y = y0 + 5,
      w = w0 - 10,
      h = h0 - 10,
      i = phase(lt),
      [tBeg, en, jp, k] = PH[i],
      fin = en === 'SOLIDIFIED',
      lk = en === 'LEAK DETECTED',
      blank = i > 0 && lt - tBeg < 2 * AF,
      inv = fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : lk && flip(lt - tBeg, 5),
      c = inv ? '#000' : A(k);
    if (inv) FR(x, y, w, h, A(k));
    SR(x + 1, y + 1, w - 2, h - 2, A(k), 2.5);
    TI(pad(i + 1) + '/' + pad(PH.length), x + w - 12, y + 10, FB(Math.min(16, h * 0.12), 800), c, 'right', 'top');
    if (blank) return;
    const px = x + 16,
      pw = w - 32;
    if (fin) {
      TI(en, x + w / 2, y + h * 0.42, fB(en, pw * 0.9, h * 0.46, 900, 0.86), c, 'center', 'middle', 0.86);
      TI(jp, x + w / 2, y + h * 0.8, fM(jp, pw * 0.6, h * 0.24), c, 'center', 'middle', 1, 1.5);
      return;
    }
    TI(en, px, y + h * 0.36, fB(en, pw * 0.82, h * 0.4, 900, 0.84), c, 'left', 'middle', 0.84);
    const jf = fM(jp, pw * 0.42, h * 0.24);
    TI(jp, px, y + h * 0.77, jf, c, 'left', 'middle', 1, 1);
    // the right end of the second line: the fill or cure progress, or hazard stripes on a leak
    const pr = en === 'HARDENING' ? ['CURE', hAvg(lt)] : lt < tFull && !lk ? ['FILL', vol(lt) / VMAX] : null,
      rx = px + pw * 0.5,
      rw = pw * 0.5;
    if (pr) {
      const vh = h * 0.24,
        pf = FB(Math.round(vh * 0.62), 900);
      TI('%', px + pw, y + h * 0.77 + vh / 2, pf, c, 'right', 'alphabetic');
      const nw = num7(
        pad(Math.min(100, Math.floor(pr[1] * 100)), 3),
        px + pw - vh * 0.9,
        y + h * 0.77 - vh / 2,
        vh,
        c,
        'right'
      );
      TI(pr[0], px + pw - vh * 0.9 - nw - 12, y + h * 0.77, pf, c, 'right', 'middle');
    } else if (lk) stripes(rx, y + h * 0.66, rw, h * 0.22, inv ? '#000' : A('r'), 12, Math.floor(lt * 12) * 7);
  }

  /* ---------- layers ---------- */
  const num7 = digits();
  let lay = null,
    lkey = '',
    gkey = '',
    G = null;
  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const p of P) once('p' + p.t0, lt >= p.t0, () => chatS('relay'));
      for (const s of S) {
        once('o' + s.i, lt >= s.tO, () => chatS('tick'));
        once('c' + s.i, lt >= s.tC, () => chatS('lock'));
      }
      once('fill', lt >= tAllIn, () => sfx('chatter'));
      if (Lk) {
        once('leak', lt >= Lk.tL0, () => (sfx('alarm'), sfx('ng')));
        once('shut', lt >= Lk.tV, () => sfx('lock'));
        once('refill', lt >= Lk.tR, () => sfx('relay'));
      }
      once('full', lt >= tFull, () => sfx('ok'));
      once('hard', lt >= tH0, () => sfx('field'));
      for (const s of S) once('h' + s.i, lt >= s.hs + DH, () => chatS('blip', 1700 + s.i * 90));
      once('fin', lt >= tH1, () => (sfx('stamp'), sfx('ok')));

      const [dw, dh, port] = space(),
        m = X.getTransform(),
        k = m.a || 1,
        fs = fieldOf(lt),
        gk = `${dw}|${dh}|${port}`,
        key = [W, H, X.canvas.width, X.canvas.height, devKey(m), E.id, fontKey(), fs].join('|');
      if (gk !== gkey || !G) {
        G = geo(dw, dh, port);
        gkey = gk;
        lkey = '';
      }
      // the board: one opaque layer the size of the canvas, under the same root, the field edge to edge under the
      // design space (keyed on the transform's scale and offset: the canvas may hold part of the screen)
      if (key !== lkey) {
        lkey = key;
        lay = lay || document.createElement('canvas');
        lay.width = Math.max(1, X.canvas.width);
        lay.height = Math.max(1, X.canvas.height);
        const o = lay.getContext('2d', { alpha: false }),
          back = retarget(o, W, H, VM);
        try {
          o.setTransform(1, 0, 0, 1, 0, 0);
          fieldFill(fs);
          o.setTransform(k, 0, 0, m.d, Math.round(m.e), Math.round(m.f));
          drawStatic(G);
        } finally {
          back();
        }
      }
      X.save();
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.drawImage(lay, 0, 0);
      X.restore();
      cageLive(G.c, lt, num7);
      pumpsLive(G, lt, num7);
      readsLive(G, lt, num7);
      cureLive(G, lt, num7);
      clockLive(G, lt, num7);
      status(G, lt, num7);
      X.restore();
    },
  });
});
