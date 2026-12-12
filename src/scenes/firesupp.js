import { H, W, X, retarget } from '../core/canvas.js';
import { A, E } from '../core/era.js';
import { chance, clamp, mkOnce, n1, pad, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Fire suppression (消火設備). Not in the reference videos: an original screen in the monitors' vocabulary, the
   gas-flooding panel for a block of computer rooms. Layout (2026-12-11, "hero readout"): the seconds to agent
   release are the picture, giant seven-segment digits in a black window between red hazard bands, taking more than a
   third of the screen; the zone plan sits smaller beside it (four rooms of racks, each with its smoke and heat
   detectors, nozzles and the duct damper on its outer wall; the agent room and the corridor); the sequence runs
   under the countdown as a row of six arrow cells, the agent cylinders (BANK A main, BANK B reserve) under that; the
   title block, the zone table (smoke, heat, state per zone) and the status stamp stack beside. Portrait: title,
   countdown, sequence, plan with the stamp beside it, table, cylinders.
   The arc: one smoke detector goes to PRE-ALARM, then FIRE; the zone's heat detector follows (two detectors:
   CONFIRMED) and the zone goes red; the evacuation alarm sounds once and the countdown starts; the dampers close one
   by one, each blade turning in three drawings; at zero the window inverts for two drawings and turns to the
   discharge percentage: the main bank's valves open one a drawing and each cylinder's pressure falls in four hard
   steps, the agent hatching fills the zone in three densities, the nozzles spray in two cels; then HOLD, and
   消火完了 / FIRE EXTINGUISHED. The variant (?v=abort; ?v=extinguished pins the other) is stopped by the manual
   hold (手動停止) a few seconds short: the digits freeze and flash at 2 a second, a red band crosses the window,
   and the cylinders stay full. The status stamp stamps each new state in with three flashes.
   Everything that moves is drawn on twos into one layer over a copy of the static one (frames, hazard bands, plan,
   labels, drawn once per size); each display frame is one copy of that layer. */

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

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
/* landscape: countdown, sequence and cylinders down the left (60 %); title, plan, table and stamp down the right.
   Portrait: title, countdown, sequence, plan | stamp, table, cylinders. */
function layout(dw, dh, port) {
  const M = 28,
    G = 16;
  if (!port) {
    const LW = (dw - 2 * M - G) * 0.6,
      RW = dw - 2 * M - G - LW,
      rx = M + LW + G,
      ih = dh - 2 * M,
      hh = ih * 0.62,
      sh = 66,
      th = 84,
      ph = (ih - th - 3 * G) * 0.55,
      tb = (ih - th - 3 * G) * 0.26;
    return {
      hero: [M, M, LW, hh],
      seq: [M, M + hh + G, LW, sh],
      tank: [M, M + hh + sh + 2 * G, LW, ih - hh - sh - 2 * G],
      title: [rx, M, RW, th],
      plan: [rx, M + th + G, RW, ph],
      tab: [rx, M + th + ph + 2 * G, RW, tb],
      stamp: [rx, M + th + ph + tb + 3 * G, RW, ih - th - ph - tb - 3 * G],
      port,
    };
  }
  const w = dw - 2 * M,
    av = dh - 2 * M - 5 * G,
    // short windows (tablets): the plan needs more of the height to read
    P = (dh < 1500 ? [0.07, 0.31, 0.06, 0.26, 0.135, 0.165] : [0.075, 0.36, 0.065, 0.21, 0.12, 0.17]).map(f => f * av),
    y = [M];
  for (let i = 1; i < P.length; i++) y.push(y[i - 1] + P[i - 1] + G);
  const pw = w * 0.7;
  return {
    title: [M, y[0], w, P[0]],
    hero: [M, y[1], w, P[1]],
    seq: [M, y[2], w, P[2]],
    plan: [M, y[3], pw, P[3]],
    stamp: [M + pw + G, y[3], w - pw - G, P[3]],
    tab: [M, y[4], w, P[4]],
    tank: [M, y[5], w, P[5]],
    port,
  };
}

/* ---------- the zone plan, in a 16 × 9.6 grid ---------- */
const GW = 16,
  GH = 9.6,
  ZR = [
    [0.3, 0.6, 6.45, 4.8],
    [6.45, 0.6, 12.6, 4.8],
    [0.3, 4.8, 6.45, 9.0],
    [6.45, 4.8, 12.6, 9.0],
  ],
  CORR = [12.6, 0.6, 13.8, 9.0],
  AGR = [13.8, 0.6, 15.7, 9.0],
  // within a zone (fractions): smoke detectors, heat detector, nozzles, the damper on the outer wall
  DET = [
    ['S', 0.64, 0.17],
    ['S', 0.82, 0.86],
    ['H', 0.2, 0.86],
  ],
  NOZ = [
    [0.3, 0.52],
    [0.72, 0.52],
  ];
const ZN = [
  ['COMPUTER ROOM A', '電算室A'],
  ['COMPUTER ROOM B', '電算室B'],
  ['CABLE VAULT', 'ケーブル室'],
  ['UPS ROOM', '無停電電源室'],
  ['TAPE LIBRARY', 'テープ庫'],
  ['SWITCHGEAR', '配電盤室'],
  ['MAGI ANNEX', 'MAGI別室'],
];
// detector states: tag, colour key
const DS_ = {
  norm: ['NORMAL', 'a'],
  pre: ['PRE-ALARM', 'b'],
  fire: ['FIRE', 'r'],
};
const SEQ = [
  ['DETECT', '感知'],
  ['CONFIRM', '確認'],
  ['EVACUATE ZONE', '退避'],
  ['DAMPERS CLOSED', 'ダンパー閉'],
  ['DISCHARGE', '放出'],
  ['HOLD', '保持'],
];
const NCYL = 5,
  P_FULL = 15.0,
  P_STEPS = [15.0, 10.4, 6.1, 2.9, 0.9];

EV('firesupp', { tv: 1.3, eoe: 1.3, rb: 1.0 }, 'battle', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    abort = pin === 'abort' || (pin !== 'extinguished' && chance(0.35)),
    DELAY = 6,
    T_D1 = rr(0.4, 0.55),
    T_D1F = T_D1 + rr(0.65, 0.8),
    T_D2 = T_D1F + rr(0.3, 0.4),
    T_CONF = T_D2 + rr(0.4, 0.5),
    T_EVAC = T_CONF + rr(0.8, 0.95),
    T_DMP0 = T_EVAC + 1.0,
    DMP_DT = 0.45,
    T_DMPD = T_DMP0 + 3 * DMP_DT + 0.3,
    T_DIS = T_EVAC + DELAY,
    T_AB = T_DIS - rr(1.6, 3.0),
    STEP_DT = 0.26, // a cylinder's pressure step
    T_HOLD = T_DIS + (NCYL - 1) / 12 + 4 * STEP_DT + 0.1,
    T_EXT = T_HOLD + 1.0,
    DUR = abort ? T_AB + rr(3.8, 4.2) : T_EXT + rr(2.0, 2.3),
    fz = ri(0, 3),
    names = shuffle(ZN).slice(0, 4),
    block = `${ri(2, 9)}-${String.fromCharCode(65 + ri(0, 5))}`,
    c0 = ri(0, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    clock = t => {
      const s = Math.floor(c0 + t) % 86400;
      return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    },
    base = ZR.map(() => ({ sm: rr(0.02, 0.18), ht: rr(21, 26), sd: rr(0, 50) })),
    // the order the damper blades close in: the fire zone's first
    dOrd = [fz, ...[0, 1, 2, 3].filter(i => i !== fz)],
    dRank = [0, 0, 0, 0];
  dOrd.forEach((z, r) => (dRank[z] = r));
  const disOn = !abort;

  /* ---------- the state at time q (stepped on twos by the caller) ---------- */
  // detector d (0..2) of zone z
  const detAt = (z, d, q) => {
      if (z !== fz) return 'norm';
      if (d === 0) return q >= T_D1F ? (disOn && q >= T_EXT + 0.4 ? 'pre' : 'fire') : q >= T_D1 ? 'pre' : 'norm';
      if (d === 2) return q >= T_CONF ? (disOn && q >= T_EXT + 0.2 ? 'norm' : 'fire') : q >= T_D2 ? 'pre' : 'norm';
      return 'norm';
    },
    // damper z: 0 open … 3 closed (three drawings)
    dmpAt = (z, q) => clamp(Math.floor((q - T_DMP0 - dRank[z] * DMP_DT) * 12) + 1, 0, 3),
    // cylinder i of bank A: its pressure, and whether its valve is open
    cylAt = (i, q) => {
      if (!disOn || q < T_DIS + i / 12) return [P_FULL, false];
      const k = Math.min(4, Math.floor((q - T_DIS - i / 12) / STEP_DT) + 1);
      return [P_STEPS[k] + (k ? 0.1 * n1(i * 3.3 + k) : 0), q < T_HOLD];
    },
    disPct = q => {
      if (!disOn || q < T_DIS) return 0;
      let s = 0;
      for (let i = 0; i < NCYL; i++) s += (P_FULL - cylAt(i, q)[0]) / (P_FULL - P_STEPS[4]);
      return clamp(Math.round((s / NCYL) * 100), 0, 100);
    },
    // the fire zone's smoke (% obscuration per metre) and heat (°C)
    smokeAt = (z, q) => {
      const b = base[z];
      if (z !== fz) return b.sm + 0.03 * n1(q * 2 + b.sd);
      let v = b.sm;
      if (q >= T_D1) v = 1.1 + (q - T_D1) * 2.4;
      if (q >= T_CONF) v = Math.min(9.6, 3.4 + (q - T_CONF) * 0.9);
      if (disOn && q >= T_DIS) v = Math.max(1.2, v - (q - T_DIS) * 2.6);
      return v + 0.08 * n1(q * 5 + b.sd);
    },
    heatAt = (z, q) => {
      const b = base[z];
      if (z !== fz) return b.ht + 0.3 * n1(q * 1.3 + b.sd);
      let v = b.ht;
      if (q >= T_D1F) v = b.ht + (q - T_D1F) * 26;
      if (q >= T_CONF) v = Math.min(96, b.ht + (T_CONF - T_D1F) * 26 + (q - T_CONF) * 7);
      if (disOn && q >= T_DIS) v = Math.max(34, v - (q - T_DIS) * 14);
      return v + 0.6 * n1(q * 4 + b.sd);
    },
    zoneAt = (z, q) => {
      if (z !== fz) return q >= T_EVAC ? ['STANDBY', 'a'] : ['NORMAL', 'a'];
      if (!disOn && q >= T_AB) return ['MANUAL HOLD', 'b'];
      if (disOn && q >= T_EXT) return ['EXTINGUISHED', 'g'];
      if (disOn && q >= T_HOLD) return ['HOLD', 'b'];
      if (disOn && q >= T_DIS) return ['DISCHARGE', 'c'];
      if (q >= T_EVAC) return ['EVACUATE', 'r'];
      if (q >= T_CONF) return ['FIRE', 'r'];
      if (q >= T_D1) return ['PRE-ALARM', 'b'];
      return ['NORMAL', 'a'];
    },
    // sequence step i: 0 pending, 1 active, 2 done, 3 aborted
    seqAt = (i, q) => {
      const done = [T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD, T_EXT][i],
        start = [T_D1, T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD][i];
      if (!disOn && q >= T_AB && i >= 4) return 3;
      if (q >= done) return 2;
      if (q >= start) return 1;
      return 0;
    },
    STG = [
      ['監視中', 'MONITORING', 'g', 0],
      ['予備警報', 'PRE-ALARM', 'b', T_D1],
      ['火災確認', 'FIRE CONFIRMED', 'r', T_CONF],
      ['退避警報', 'EVACUATE', 'r', T_EVAC],
      ['放出中', 'DISCHARGE', 'c', T_DIS],
      ['保持', 'HOLD', 'b', T_HOLD],
      ['消火完了', 'FIRE EXTINGUISHED', 'g', T_EXT],
      ['手動停止', 'MANUAL HOLD', 'b', T_AB],
      ['放出中止', 'DISCHARGE ABORTED', 'b', T_AB + 1.5],
    ],
    stageAt = q => {
      if (!disOn && q >= T_AB) return q >= T_AB + 1.5 ? 8 : 7;
      if (disOn && q >= T_EXT) return 6;
      if (disOn && q >= T_HOLD) return 5;
      if (disOn && q >= T_DIS) return 4;
      if (q >= T_EVAC) return 3;
      if (q >= T_CONF) return 2;
      if (q >= T_D1) return 1;
      return 0;
    };

  /* ---------- geometry ---------- */
  const BAR = 32;
  function planGeo([x, y, w, h]) {
    const p = 10,
      ax = x + p,
      ay = y + BAR + p,
      aw = w - 2 * p,
      ah = h - BAR - 2 * p,
      k = Math.min(aw / GW, ah / GH),
      ox = ax + (aw - GW * k) / 2,
      oy = ay + (ah - GH * k) / 2,
      P = (u, v) => [ox + u * k, oy + v * k],
      RC = (x0, y0, x1, y1) => [ox + x0 * k, oy + y0 * k, (x1 - x0) * k, (y1 - y0) * k],
      zp = (z, fx, fy) => {
        const [x0, y0, x1, y1] = ZR[z];
        return P(x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy);
      };
    return { k, P, RC, zp, area: [ax, ay, aw, ah] };
  }
  // the damper of zone z: on the outer wall, at the middle (top wall for the upper zones, bottom for the lower)
  const dmpPos = z => {
    const [x0, y0, x1, y1] = ZR[z];
    return z < 2 ? [(x0 + x1) / 2, y0, -1] : [(x0 + x1) / 2, y1, 1];
  };
  // the countdown window's parts: caption row, digits, the delay bar
  function heroParts([x, y, w, h]) {
    const hz = Math.max(14, Math.min(24, h * 0.045)),
      p = Math.max(14, w * 0.02),
      cap = Math.min(64, h * 0.13),
      bar = Math.min(34, h * 0.075),
      iy = y + hz + p * 0.6,
      ih = h - 2 * hz - p * 1.2;
    return {
      hz,
      p,
      cap: [x + p, iy, w - 2 * p, cap],
      dig: [x + p, iy + cap + p * 0.4, w - 2 * p, ih - cap - bar - p * 0.8],
      bar: [x + p, iy + ih - bar, w - 2 * p, bar],
    };
  }
  // the zone table's rows
  function tabGeo([x, y, w, h]) {
    const ch = 22,
      ry = y + BAR + ch + 4,
      rh = (h - BAR - ch - 8) / 4,
      cols = [0.02, 0.12, 0.5, 0.66, 0.8].map(f => x + w * f);
    return { ch, ry, rh, cols, fs: Math.min(rh * 0.5, 18) };
  }
  // the cylinders: two banks side by side, NCYL each
  function tankGeo([x, y, w, h]) {
    const bw = (w - 30) / 2,
      iy = y + BAR + 8,
      ih = h - BAR - 14,
      lab = Math.min(64, bw * 0.17),
      banks = [0, 1].map(b => {
        const bx = x + 10 + b * (bw + 10),
          cx0 = bx + lab + 8,
          cw = (bw - lab - 16) / NCYL;
        return { bx, bw, cx0, cw };
      });
    return { iy, ih, lab, banks };
  }

  /* ---------- static layer ---------- */
  let lay = null,
    layKey = '';
  const keyOf = () => {
    const c = X.canvas,
      m = X.getTransform();
    return [c.width, c.height, W, H, E.id, m.a, m.e, m.f, fontKey()].join('|');
  };
  function layerFor(cv, draw) {
    const c = X.canvas,
      m = X.getTransform();
    if (cv.width !== c.width || cv.height !== c.height) {
      cv.width = c.width;
      cv.height = c.height;
    }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    const back = retarget(g, W, H);
    try {
      draw(g, m);
    } finally {
      back();
    }
    return cv;
  }
  function staticLayer(Lo) {
    const key = keyOf();
    if (lay && key === layKey) return lay;
    lay = layerFor(lay || document.createElement('canvas'), (g, m) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.setTransform(m);
      drawStatic(Lo);
    });
    layKey = key;
    return lay;
  }
  // a panel: outline and a filled header bar with the English left and the Japanese right
  function panel([x, y, w, h], en, jp, k = 'a') {
    const c = A(k);
    SR(x, y, w, h, c, 2.5);
    FR(x, y, w, BAR, c);
    const jf = fM(jp, w * 0.34, BAR * 0.66),
      jw = MW(jp, jf);
    TS(jp, x + w - 10, y + BAR / 2 + 1, jf, '#000', 0.5, 'right', 'middle');
    T(en, x + 10, y + BAR / 2 + 1, fB(en, w - jw - 34, BAR * 0.6, 900), '#000', 'left', 'middle');
  }
  function drawStatic(Lo) {
    const ac = A('a');
    /* the countdown window: hazard bands top and bottom, red side rules, the fixed labels */
    {
      const [x, y, w, h] = Lo.hero,
        hp = heroParts(Lo.hero),
        rc = A('r');
      FR(x, y, w, hp.hz, rc);
      stripes(x, y, w, hp.hz, '#000', hp.hz * 0.7);
      FR(x, y + h - hp.hz, w, hp.hz, rc);
      stripes(x, y + h - hp.hz, w, hp.hz, '#000', hp.hz * 0.7, hp.hz * 0.7);
      FR(x, y, 4, h, rc);
      FR(x + w - 4, y, 4, h, rc);
      SR(x + 10, y + hp.hz + 6, w - 20, h - 2 * hp.hz - 12, A('r', 0.5), 1.2);
      // the delay bar's label
      const [bx, by, bw, bh] = hp.bar,
        lf = fB('PRE-DISCHARGE DELAY', bw * 0.22, bh * 0.42, 900);
      T('PRE-DISCHARGE DELAY', bx, by + bh * 0.32, lf, A('r', 0.9), 'left', 'middle');
      T('放出遅延', bx, by + bh * 0.8, FM(bh * 0.36), A('r', 0.8), 'left', 'middle');
    }
    /* the sequence: six arrow cells */
    {
      const [x, y, w, h] = Lo.seq,
        n = SEQ.length,
        cw = w / n,
        tip = Math.min(18, cw * 0.12);
      SEQ.forEach(([en, jp], i) => {
        const cx = x + cw * i;
        arrow(cx, y, cw - 4, h, tip, A('a', 0.55), 1.5, false);
        T(pad(i + 1), cx + tip + 6, y + h * 0.3, FB(Math.min(14, h * 0.22), 900), A('a', 0.7), 'left', 'middle');
      });
    }
    /* the cylinders */
    {
      panel(Lo.tank, 'AGENT CYLINDERS // IG-541', '消火剤容器');
      const tg = tankGeo(Lo.tank);
      tg.banks.forEach((b, bi) => {
        const lab = tg.lab,
          k = bi ? 'a' : 'a';
        FR(b.bx, tg.iy, lab, tg.ih, A(k, bi ? 0.35 : 1));
        const L = bi ? 'B' : 'A';
        T(
          L,
          b.bx + lab / 2,
          tg.iy + tg.ih * 0.36,
          FB(Math.min(lab * 0.9, tg.ih * 0.42), 900),
          '#000',
          'center',
          'middle'
        );
        const en = bi ? 'RESERVE' : 'MAIN',
          jp = bi ? '予備' : '主';
        T(en, b.bx + lab / 2, tg.iy + tg.ih * 0.68, fB(en, lab * 0.86, tg.ih * 0.12, 900), '#000', 'center', 'middle');
        T(jp, b.bx + lab / 2, tg.iy + tg.ih * 0.84, fM(jp, lab * 0.8, tg.ih * 0.12), '#000', 'center', 'middle');
        for (let i = 0; i < NCYL; i++) {
          const r = cylRect(tg, b, i);
          capsule(r, A('a', 0.85), 2);
          T(
            `${L}-${i + 1}`,
            r[0] + r[2] / 2,
            r[1] - r[2] * 0.42 - 4,
            FB(Math.min(13, r[2] * 0.36), 900),
            A('a', 0.8),
            'center',
            'alphabetic'
          );
        }
      });
    }
    /* the title block */
    {
      const [x, y, w, h] = Lo.title,
        jp = '消火設備',
        cw = Math.min(w * 0.3, 190),
        jz = fit(jp, z => FM(z), (w - cw) * 0.42, h * 0.8),
        jw = MW(jp, FM(jz));
      TS(jp, x, y + h * 0.5, FM(jz), ac, jz * 0.03, 'left', 'middle');
      const ex = x + jw + 14,
        ew = w - cw - jw - 28,
        en = 'FIRE SUPPRESSION',
        sub = `GAS FLOODING // BLOCK ${block} // ZONES 1–4`;
      T(en, ex, y + h * 0.4, fB(en, ew, h * 0.36, 900, 0.86), ac, 'left', 'middle', 0.86);
      FR(ex, y + h * 0.58, ew, 2, ac);
      T(sub, ex, y + h * 0.76, fC(sub, ew, h * 0.18), A('a', 0.85), 'left', 'middle');
      SR(x + w - cw, y + 4, cw, h - 8, ac, 2);
      T(
        'SYSTEM TIME 時刻',
        x + w - cw + 8,
        y + 4 + (h - 8) * 0.2,
        fC('SYSTEM TIME 時刻', cw - 16, (h - 8) * 0.18),
        A('a', 0.8),
        'left',
        'middle'
      );
    }
    /* the zone plan */
    {
      panel(Lo.plan, 'ZONE PLAN // DETECTORS', '区画図');
      const pg = planGeo(Lo.plan),
        { k, RC, P, zp } = pg,
        wl = Math.max(1.5, k * 0.07);
      // corridor and agent room
      FR(...RC(...CORR), A('a', 0.07));
      SR(...RC(...AGR), ac, wl);
      {
        const [x, y, w, h] = RC(...AGR);
        T('AGENT', x + w / 2, y + k * 0.5, fB('AGENT', w * 0.84, k * 0.4, 900), A('a', 0.8), 'center', 'middle');
        T('消火剤室', x + w / 2, y + k * 1.0, fM('消火剤室', w * 0.84, k * 0.36), A('a', 0.7), 'center', 'middle');
        // the cylinders seen from above: two banks
        for (let b = 0; b < 2; b++)
          for (let i = 0; i < NCYL; i++) {
            const [cx, cy] = P(AGR[0] + 0.55 + b * 0.8, AGR[1] + 2.0 + i * 1.1);
            X.strokeStyle = A('a', b ? 0.45 : 0.8);
            X.lineWidth = 1.5;
            X.beginPath();
            X.arc(cx, cy, k * 0.3, 0, Math.PI * 2);
            X.stroke();
          }
        const [cx, cy, cw, ch] = RC(...CORR);
        X.save();
        X.translate(cx + cw / 2, cy + ch / 2);
        X.rotate(-Math.PI / 2);
        T('CORRIDOR  廊下', 0, 0, fC('CORRIDOR  廊下', ch * 0.6, cw * 0.4), A('a', 0.6), 'center', 'middle');
        X.restore();
      }
      // the zones: walls, racks, names
      ZR.forEach((r, z) => {
        const [x, y, w, h] = RC(...r);
        // racks: two rows
        X.strokeStyle = A('a', 0.32);
        X.lineWidth = 1;
        for (const fy of [0.36, 0.68]) {
          const n = 7,
            rw = (w * 0.76) / n;
          for (let i = 0; i < n; i++) X.strokeRect(x + w * 0.12 + rw * i, y + h * fy - h * 0.055, rw - 2, h * 0.11);
        }
        SR(x, y, w, h, ac, wl);
        const [en, jp] = names[z];
        // the name in the top aisle, left of the first smoke detector
        T(`Z${z + 1}`, x + k * 0.2, y + k * 0.5, FB(k * 0.56, 900), ac, 'left', 'middle');
        T(en, x + k * 1.05, y + k * 0.38, fB(en, w * 0.42, k * 0.32, 800), A('w', 0.8), 'left', 'middle');
        T(jp, x + k * 1.05, y + k * 0.78, fM(jp, w * 0.42, k * 0.3), A('a', 0.75), 'left', 'middle');
      });
      // the agent pipes: a header through each row of zones from the agent room, nozzle drops
      X.strokeStyle = A('c', 0.7);
      X.lineWidth = Math.max(1.5, k * 0.07);
      X.beginPath();
      for (const row of [0, 2]) {
        const [, y0, , y1] = ZR[row],
          py = y0 + (y1 - y0) * 0.52,
          [ax, ay] = P(AGR[0] + 0.4, py),
          [bx] = P(ZR[row][0] + 0.6, py);
        X.moveTo(ax, ay);
        X.lineTo(bx, ay);
      }
      X.stroke();
      for (let z = 0; z < 4; z++) {
        // the selector valve where the pipe enters the zone: a bow-tie
        const [, y0, x1, y1] = ZR[z],
          [vx, vy] = P(x1 - 0.35, y0 + (y1 - y0) * 0.52),
          s = k * 0.2;
        X.fillStyle = A('c', 0.8);
        X.beginPath();
        X.moveTo(vx - s, vy - s);
        X.lineTo(vx + s, vy + s);
        X.lineTo(vx + s, vy - s);
        X.lineTo(vx - s, vy + s);
        X.closePath();
        X.fill();
        for (const [fx, fy] of NOZ) {
          const [nx, ny] = zp(z, fx, fy);
          SR(nx - k * 0.12, ny - k * 0.12, k * 0.24, k * 0.24, A('c', 0.9), 1.5);
        }
        // the damper's duct stub outside the wall
        const [du, dv, side] = dmpPos(z),
          [dx, dy] = P(du, dv),
          dw = k * 0.8,
          dh = k * 0.45;
        SR(dx - dw / 2, side < 0 ? dy - dh : dy, dw, dh, ac, 1.5);
        T(
          `DMP-${z + 1}`,
          dx + dw / 2 + 4,
          side < 0 ? dy - dh / 2 : dy + dh / 2,
          FB(k * 0.26, 800),
          A('a', 0.75),
          'left',
          'middle'
        );
      }
      // the outer wall
      {
        const [x, y, w, h] = RC(0.3, 0.6, 15.7, 9.0);
        SR(x - wl * 2, y - wl * 2, w + wl * 4, h + wl * 4, A('a', 0.45), 1);
      }
    }
    /* the zone table */
    {
      panel(Lo.tab, 'ZONE STATUS', '区画状態');
      const tg = tabGeo(Lo.tab),
        [x, y, w] = Lo.tab,
        hf = FB(Math.min(13, tg.ch * 0.6), 800),
        hy = y + BAR + tg.ch / 2 + 2;
      ['ZONE', 'AREA 区画', 'SMOKE %/m', 'HEAT °C', 'STATE'].forEach((s, i) =>
        T(s, tg.cols[i], hy, hf, A('a', 0.8), 'left', 'middle')
      );
      FR(x + 6, y + BAR + tg.ch + 1, w - 12, 1.2, A('a', 0.55));
      for (let z = 0; z < 4; z++) {
        const ry = tg.ry + tg.rh * z,
          yc = ry + tg.rh / 2;
        T(`Z${z + 1}`, tg.cols[0], yc, FB(tg.fs, 900), ac, 'left', 'middle');
        const [en, jp] = names[z],
          room = tg.cols[2] - tg.cols[1] - 10;
        T(en, tg.cols[1], yc - tg.fs * 0.28, fB(en, room, tg.fs * 0.66, 800), A('w', 0.8), 'left', 'middle');
        T(jp, tg.cols[1], yc + tg.fs * 0.42, fM(jp, room, tg.fs * 0.56), A('a', 0.7), 'left', 'middle');
        if (z < 3) FR(x + 6, ry + tg.rh, w - 12, 1, A('a', 0.18));
      }
    }
    /* the stamp's box */
    {
      const [x, y, w, h] = Lo.stamp;
      SR(x, y, w, h, ac, 2.5);
      const lf = Math.min(14, h * 0.11);
      T('SYSTEM STATUS', x + 10, y + lf * 1.1, fB('SYSTEM STATUS', w * 0.36, lf, 900), ac, 'left', 'middle');
      const sw = MW('SYSTEM STATUS', fB('SYSTEM STATUS', w * 0.36, lf, 900));
      T('状態', x + 18 + sw, y + lf * 1.1, fM('状態', w * 0.14, lf), ac, 'left', 'middle');
      FR(x + 6, y + lf * 2.2, w - 12, 1.2, A('a', 0.5));
    }
  }
  // an arrow cell: a box whose right end comes to a point, its left end notched
  function arrow(x, y, w, h, tip, c, lw, fill) {
    X.beginPath();
    X.moveTo(x, y);
    X.lineTo(x + w - tip, y);
    X.lineTo(x + w, y + h / 2);
    X.lineTo(x + w - tip, y + h);
    X.lineTo(x, y + h);
    X.lineTo(x + tip, y + h / 2);
    X.closePath();
    if (fill) {
      X.fillStyle = c;
      X.fill();
    } else {
      X.strokeStyle = c;
      X.lineWidth = lw;
      X.stroke();
    }
  }
  // a cylinder seen from the side: a capsule with a domed top
  function capsule([x, y, w, h], c, lw) {
    const r = w / 2;
    X.beginPath();
    X.moveTo(x, y + h);
    X.lineTo(x, y + r);
    X.arc(x + r, y + r, r, Math.PI, 0);
    X.lineTo(x + w, y + h);
    X.closePath();
    X.strokeStyle = c;
    X.lineWidth = lw;
    X.stroke();
  }
  function cylRect(tg, b, i) {
    const w = Math.min(b.cw * 0.46, tg.ih * 0.3),
      top = tg.iy + Math.min(26, tg.ih * 0.18),
      h = tg.ih - (top - tg.iy) - Math.min(30, tg.ih * 0.22);
    return [b.cx0 + b.cw * (i + 0.5) - w / 2, top, w, h];
  }

  /* ---------- the layer of everything that moves, redrawn on twos ---------- */
  let dyn = null,
    dynKey = '';
  function frameLayer(Lo, sl, q) {
    const key = keyOf() + '|' + q;
    if (dyn && key === dynKey) return dyn;
    dyn = layerFor(dyn || document.createElement('canvas'), (g, m) => {
      g.drawImage(sl, 0, 0);
      g.setTransform(m);
      drawMoving(Lo, q);
    });
    dynKey = key;
    return dyn;
  }
  function drawMoving(Lo, q) {
    const st = stageAt(q),
      off = A('a', 0.08);
    /* the countdown window */
    {
      const [x, y, w, h] = Lo.hero,
        hp = heroParts(Lo.hero),
        [cx, cy, cw, ch] = hp.cap,
        [dx, dy, dW, dH] = hp.dig,
        [bx, by, bw, bh] = hp.bar,
        counting = q >= T_EVAC,
        frozen = !disOn && q >= T_AB,
        rem = frozen ? T_DIS - T_AB : clamp(T_DIS - q, 0, DELAY),
        pct = disOn && q >= T_DIS,
        inv = disOn && q >= T_DIS && q < T_DIS + 2 / 12;
      if (inv) FR(x + 4, y + hp.hz, w - 8, h - 2 * hp.hz, A('r'));
      const ink = inv ? '#000' : null;
      // caption: what the digits are
      const cap = pct
          ? q >= T_HOLD
            ? q >= T_EXT
              ? ['鎮火', 'FIRE OUT // AGENT HOLD', 'g']
              : ['保持', 'AGENT HOLD // SOAK', 'b']
            : ['放出量', 'AGENT DISCHARGED', 'c']
          : frozen
            ? ['放出停止', 'RELEASE STOPPED AT', 'b']
            : counting
              ? ['放出まで', 'SECONDS TO AGENT RELEASE', rem <= 3 ? 'r' : 'b']
              : ['待機', 'AUTO RELEASE // ARMED', 'a'],
        cc = ink || A(cap[2]),
        jz = Math.min(ch * 0.92, cw * 0.14),
        jw = MW(cap[0], FM(jz));
      TS(cap[0], cx, cy + ch * 0.52, FM(jz), cc, jz * 0.02, 'left', 'middle');
      T(cap[1], cx + jw + 16, cy + ch * 0.36, fB(cap[1], cw * 0.42, ch * 0.4, 900), cc, 'left', 'middle');
      T(
        `ZONE ${fz + 1} // ${names[fz][0]}`,
        cx + jw + 16,
        cy + ch * 0.8,
        fC(`ZONE ${fz + 1} // ${names[fz][0]}`, cw * 0.42, ch * 0.26),
        ink || A('a', 0.85),
        'left',
        'middle'
      );
      {
        // the zone chip, right
        const zs = `第${fz + 1}区画`,
          zf = fM(zs, cw * 0.2, ch * 0.5),
          zw = MW(zs, zf) + 24;
        FR(cx + cw - zw, cy + ch * 0.12, zw, ch * 0.76, ink || A(q >= T_CONF ? 'r' : 'a'));
        T(zs, cx + cw - zw / 2, cy + ch * 0.52, zf, inv ? A('r') : '#000', 'center', 'middle');
      }
      // the digits: whole seconds big, hundredths small; or the discharge percentage
      if (pct) {
        const s = pad(disPct(q), 3),
          c = ink || A(q >= T_HOLD ? 'g' : 'c'),
          dh = Math.min(dH * 0.96, dW / (s.length * 0.66 - 0.14 + 0.75)),
          tw = dh * (s.length * 0.66 - 0.14),
          x0 = dx + (dW - tw - dh * 0.7) / 2;
        seven(s, x0, dy + (dH - dh) / 2, dh, c, ink ? 'rgba(0,0,0,0)' : off, 'left');
        T('%', x0 + tw + dh * 0.08, dy + (dH + dh) / 2, FB(dh * 0.5, 900), c, 'left', 'alphabetic');
      } else {
        // before the count the preset shows dim; the frozen count flashes at 2 a second for a while, then holds
        const lit = !(frozen && q < T_AB + 1.5 && Math.floor((q - T_AB) * 4) % 2 === 1),
          c = !counting ? A('a', 0.42) : frozen ? A('b') : rem <= 3 ? A('r') : A('b'),
          sec = Math.min(99, Math.floor(rem + 1e-6)),
          cs = Math.min(99, Math.floor((rem - sec) * 100 + 1e-6)),
          big = pad(sec),
          sm = pad(cs),
          dh = Math.min(dH * 0.98, dW / (1.18 + 0.2 + 0.5 + 0.1)),
          tw = dh * (1.18 + 0.2 + 0.5),
          x0 = dx + (dW - tw) / 2,
          y0 = dy + (dH - dh) / 2;
        seven(big, x0, y0, dh, lit ? c : off, off, 'left');
        const fx = x0 + dh * 1.18 + dh * 0.08;
        if (lit) FR(fx, y0 + dh * 0.9, dh * 0.1, dh * 0.1, c);
        seven(sm, fx + dh * 0.2, y0, dh * 0.42, lit ? c : off, off, 'left');
        T('SEC', fx + dh * 0.2, y0 + dh * 0.62, FB(dh * 0.16, 900), c, 'left', 'middle');
        T('秒', fx + dh * 0.2, y0 + dh * 0.86, FM(dh * 0.16), c, 'left', 'middle');
      }
      // the delay bar: 24 cells emptying as the delay runs out
      {
        const lw =
            Math.max(MW('PRE-DISCHARGE DELAY', fB('PRE-DISCHARGE DELAY', bw * 0.22, bh * 0.42, 900)), bw * 0.2) + 16,
          x1 = bx + lw,
          n = 24,
          gw = (bw - lw - 90) / n,
          left = pct ? 0 : Math.ceil((rem / DELAY) * n - 1e-6),
          c = A(frozen ? 'b' : 'r');
        for (let i = 0; i < n; i++) {
          const r = [x1 + gw * i + 1, by + 3, gw - 3, bh - 6];
          if (i < left) FR(...r, counting ? c : A('r', 0.35));
          else SR(r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1, A('r', 0.4), 1);
        }
        T(`${rem.toFixed(1)} s`, bx + bw, by + bh / 2, FT(bh * 0.6), ink || A('r'), 'right', 'middle');
      }
      // the manual hold: a red band across the lower part of the window, held
      if (frozen) {
        const yb = dy + dH * 0.62,
          hb = Math.min(dH * 0.3, 110),
          on = q >= T_AB + 2 / 12 || Math.floor((q - T_AB) * 12) % 2 === 0;
        if (on) {
          FR(x + 4, yb, w - 8, hb, A('r'));
          const jp = '手動停止',
            en = 'MANUAL HOLD — DISCHARGE ABORTED',
            jz = fit(jp, z => FM(z), w * 0.3, hb * 0.72),
            jw = MW(jp, FM(jz));
          TI(jp, x + w * 0.05, yb + hb / 2, FM(jz), '#000', 'left', 'middle');
          TI(
            en,
            x + w * 0.05 + jw + 24,
            yb + hb / 2,
            fB(en, w * 0.9 - jw - 24, hb * 0.4, 900, 0.86),
            '#000',
            'left',
            'middle',
            0.86
          );
        }
      }
    }
    /* the sequence */
    {
      const [x, y, w, h] = Lo.seq,
        n = SEQ.length,
        cw = w / n,
        tip = Math.min(18, cw * 0.12);
      SEQ.forEach(([en, jp], i) => {
        const s = seqAt(i, q),
          cx = x + cw * i,
          ab = s === 3,
          blink = s === 1 && Math.floor(q * 4) % 2 === 0,
          fill = s === 2 || ab || blink,
          c = A(ab ? 'r' : s === 2 ? (i >= 4 ? 'c' : 'a') : s === 1 ? 'b' : 'a', s ? 1 : 0.55);
        if (fill) arrow(cx, y, cw - 4, h, tip, c, 0, true);
        else if (s) arrow(cx, y, cw - 4, h, tip, c, 2.5, false);
        const tc = fill ? '#000' : s ? c : A('a', 0.6),
          lab = ab ? (i === 4 ? 'ABORT' : 'MANUAL HOLD') : en,
          jl = ab ? (i === 4 ? '中止' : '手動停止') : jp,
          tx = cx + tip + 6,
          tw = cw - 2 * tip - 14;
        T(pad(i + 1), tx, y + h * 0.3, FB(Math.min(14, h * 0.22), 900), tc, 'left', 'middle');
        const nw = MW(pad(i + 1), FB(Math.min(14, h * 0.22), 900)) + 6;
        T(jl, tx + nw, y + h * 0.3, fM(jl, tw - nw, h * 0.24), tc, 'left', 'middle');
        T(lab, tx, y + h * 0.7, fB(lab, tw, h * 0.3, 900, 0.9), tc, 'left', 'middle', 0.9);
      });
    }
    /* the cylinders: pressure as a fill rising from the base, the value under, the valve on top */
    {
      const tg = tankGeo(Lo.tank),
        [px, py, pw] = Lo.tank;
      tg.banks.forEach((b, bi) => {
        for (let i = 0; i < NCYL; i++) {
          const [p, open] = bi ? [P_FULL, false] : cylAt(i, q),
            r = cylRect(tg, b, i),
            f = clamp(p / P_FULL, 0, 1),
            fh = (r[3] - r[2] * 0.5) * f,
            c = A(bi ? 'a' : p < 3 ? 'r' : p < P_FULL ? 'b' : 'c', bi ? 0.5 : 0.85);
          FR(r[0] + 3, r[1] + r[3] - fh, r[2] - 6, fh - 2, c);
          // the valve: a block on the neck, filled while it flows
          const vw = r[2] * 0.5,
            vy = r[1] - r[2] * 0.42 + 2;
          if (open) FR(r[0] + (r[2] - vw) / 2, vy, vw, r[2] * 0.3, A('r'));
          else SR(r[0] + (r[2] - vw) / 2, vy, vw, r[2] * 0.3, A('a', 0.6), 1.2);
          T(
            p.toFixed(1),
            r[0] + r[2] / 2,
            r[1] + r[3] + Math.min(16, tg.ih * 0.12),
            FT(Math.min(16, r[2] * 0.46)),
            A(bi ? 'a' : 'w', bi ? 0.6 : 1),
            'center',
            'middle'
          );
        }
        // the bank's state, in its label block
        const s = bi ? 'STANDBY' : disOn && q >= T_DIS ? (q >= T_HOLD ? 'EMPTY' : 'FLOWING') : 'READY',
          lab = tg.lab;
        T(s, b.bx + lab / 2, tg.iy + tg.ih * 0.1, fB(s, lab * 0.9, 12, 900), '#000', 'center', 'middle');
      });
      // the manifold pressure, in the header bar
      const mp = disOn && q >= T_DIS && q < T_HOLD ? 12.4 - (q - T_DIS) * 6 + 0.3 * n1(q * 9) : 0,
        ms = `MANIFOLD ${Math.max(0, mp).toFixed(1)} MPa`;
      T(ms, px + pw * 0.62, py + BAR / 2 + 1, fB(ms, pw * 0.22, BAR * 0.5, 800), '#000', 'right', 'middle');
    }
    /* the title block's clock */
    {
      const [x, y, w, h] = Lo.title,
        cw = Math.min(w * 0.3, 190),
        dh = Math.min((h - 8) * 0.46, (cw - 20) / 5.6);
      seven(clock(q), x + w - cw / 2, y + 4 + (h - 8) * 0.38, dh, A('w'), 'rgba(0,0,0,0)', 'center');
    }
    /* the zone plan */
    {
      const pg = planGeo(Lo.plan),
        { k, RC, P, zp } = pg,
        [ax, ay, aw, ah] = Lo.plan;
      X.save();
      X.beginPath();
      X.rect(ax + 2, ay + BAR, aw - 4, ah - BAR - 2);
      X.clip();
      // the fire zone: red once confirmed; the agent hatching in three densities once it flows
      const [zx, zy, zw, zh] = RC(...ZR[fz]);
      if (q >= T_CONF) FR(zx, zy, zw, zh, A('r', 0.16));
      if (disOn && q >= T_DIS) {
        const d = Math.min(3, Math.floor((q - T_DIS) / 0.35) + 1),
          sp = [0, 26, 16, 10][d] * (k / 40);
        X.save();
        X.beginPath();
        X.rect(zx, zy, zw, zh);
        X.clip();
        X.strokeStyle = A('c', 0.5);
        X.lineWidth = Math.max(1.5, k * 0.06);
        X.beginPath();
        for (let o = -zh; o < zw; o += sp) {
          X.moveTo(zx + o, zy + zh);
          X.lineTo(zx + o + zh, zy);
        }
        X.stroke();
        X.restore();
        // the nozzles spray: two cels
        if (q < T_HOLD) {
          const cel = Math.floor(q * 12) % 2;
          X.strokeStyle = A('c');
          X.lineWidth = Math.max(1.5, k * 0.05);
          X.beginPath();
          for (const [fx, fy] of NOZ) {
            const [nx, ny] = zp(fz, fx, fy);
            for (let a = 0; a < 8; a++) {
              const t = ((a + cel * 0.5) * Math.PI) / 4,
                r0 = k * 0.25,
                r1 = k * (0.6 + 0.2 * (a % 2));
              X.moveTo(nx + Math.cos(t) * r0, ny + Math.sin(t) * r0);
              X.lineTo(nx + Math.cos(t) * r1, ny + Math.sin(t) * r1);
            }
          }
          X.stroke();
        }
      }
      // the pipe to the fire zone lights while the agent flows
      if (disOn && q >= T_DIS && q < T_HOLD) {
        const row = fz < 2 ? 0 : 2,
          [, y0, , y1] = ZR[row],
          py = y0 + (y1 - y0) * 0.52,
          [a1] = P(AGR[0] + 0.4, py),
          [b1, b2] = P(ZR[fz][0] + 0.6, py);
        X.strokeStyle = A('c');
        X.lineWidth = Math.max(3, k * 0.14);
        X.beginPath();
        X.moveTo(a1, b2);
        X.lineTo(b1, b2);
        X.stroke();
      }
      // detectors: smoke as circles, heat as diamonds; state by colour; a ring on twos round one in FIRE
      for (let z = 0; z < 4; z++)
        DET.forEach(([kind, fx, fy], d) => {
          const s = detAt(z, d, q),
            [px, py] = zp(z, fx, fy),
            r = k * 0.24,
            c = A(DS_[s][1], s === 'norm' ? 0.75 : 1),
            fl = s !== 'norm' && (s === 'fire' || Math.floor(q * 6) % 2 === 0);
          X.beginPath();
          if (kind === 'S') X.arc(px, py, r, 0, Math.PI * 2);
          else {
            X.moveTo(px, py - r * 1.2);
            X.lineTo(px + r * 1.2, py);
            X.lineTo(px, py + r * 1.2);
            X.lineTo(px - r * 1.2, py);
            X.closePath();
          }
          if (fl) {
            X.fillStyle = c;
            X.fill();
          } else {
            X.fillStyle = '#000';
            X.fill();
            X.strokeStyle = c;
            X.lineWidth = 1.5;
            X.stroke();
          }
          T(kind, px, py + 1, FB(r * 1.1, 900), fl ? '#000' : c, 'center', 'middle');
          if (s === 'fire') {
            const rr2 = r * (1.7 + 0.5 * (Math.floor(q * 12) % 3));
            X.strokeStyle = A('r', 0.8);
            X.lineWidth = 1.5;
            X.beginPath();
            X.arc(px, py, rr2, 0, Math.PI * 2);
            X.stroke();
          }
          // the tripped detectors' tags
          if (s !== 'norm') {
            const tag = `${kind}D-${z + 1}${d + 1} ${DS_[s][0]}`,
              f = FB(Math.min(k * 0.28, 14), 900),
              tw = MW(tag, f) + 8,
              tx = clamp(px + r * 1.6, ax + 4, ax + aw - tw - 4);
            FR(tx, py - k * 0.2, tw, k * 0.4, '#000');
            SR(tx, py - k * 0.2, tw, k * 0.4, c, 1.2);
            T(tag, tx + 4, py + 1, f, c, 'left', 'middle');
          }
        });
      // the damper blades: open across the duct, turning to close over three drawings
      for (let z = 0; z < 4; z++) {
        const [du, dv, side] = dmpPos(z),
          [dx, dy] = P(du, dv),
          dh = k * 0.45,
          s = dmpAt(z, q),
          a = (Math.PI / 2) * (1 - s / 3),
          cy2 = side < 0 ? dy - dh / 2 : dy + dh / 2,
          L2 = k * 0.36,
          c = A(s === 3 ? 'g' : s ? 'b' : 'a');
        X.strokeStyle = c;
        X.lineWidth = Math.max(2, k * 0.08);
        X.beginPath();
        X.moveTo(dx - Math.cos(a) * L2, cy2 - Math.sin(a) * L2 * 0.5);
        X.lineTo(dx + Math.cos(a) * L2, cy2 + Math.sin(a) * L2 * 0.5);
        X.stroke();
        if (s === 3) T('CLOSED', dx - k * 0.5, cy2, FB(k * 0.24, 900), c, 'right', 'middle');
      }
      // EVACUATE on the fire zone while the count runs
      if (q >= T_EVAC && q < T_DIS && !(!disOn && q >= T_AB) && Math.floor(q * 4) % 2 === 0) {
        const s = 'EVACUATE 退避',
          f = fB(s, zw * 0.6, k * 0.42, 900),
          tw = MW(s, f) + 16,
          [tx, ty] = zp(fz, 0.5, 0.52);
        FR(tx - tw / 2, ty - k * 0.32, tw, k * 0.64, A('r'));
        T(s, tx, ty + 1, f, '#000', 'center', 'middle');
      }
      X.restore();
    }
    /* the zone table's live values */
    {
      const tg = tabGeo(Lo.tab),
        [x, , w] = Lo.tab;
      for (let z = 0; z < 4; z++) {
        const ry = tg.ry + tg.rh * z,
          yc = ry + tg.rh / 2,
          sm = smokeAt(z, q),
          ht = heatAt(z, q),
          [zs, zk] = zoneAt(z, q),
          hot = z === fz && q >= T_D1,
          f = FT(tg.fs);
        if (hot) FR(x + 3, ry + 2, w - 6, tg.rh - 3, A(zk, 0.14));
        T(Math.max(0, sm).toFixed(2), tg.cols[2], yc, f, A(sm > 1 ? 'r' : 'w', 0.95), 'left', 'middle');
        T(ht.toFixed(1), tg.cols[3], yc, f, A(ht > 50 ? 'r' : ht > 35 ? 'b' : 'w', 0.95), 'left', 'middle');
        const sf = fB(zs, x + w - tg.cols[4] - 12, tg.fs * 0.9, 900),
          sw = MW(zs, sf) + 10,
          fill = z === fz && zk !== 'a';
        if (fill) FR(tg.cols[4] - 5, yc - tg.fs * 0.68, sw, tg.fs * 1.36, A(zk));
        T(zs, tg.cols[4], yc + 1, sf, fill ? '#000' : A(zk, 0.8), 'left', 'middle');
      }
    }
    /* the stamp: the state in big kanji over its English; each new state stamps in with three flashes on twos, 2 a second */
    {
      const [x, y, w, h] = Lo.stamp,
        [jp, en, kc, t0] = STG[st],
        lf = Math.min(14, h * 0.11),
        iy = y + lf * 2.2 + 6,
        ih = h - (iy - y) - 8,
        bw = w - 16,
        c = A(kc),
        solid = st > 0 && strobe(q - t0, 12, [3, 3, 3, 3, 3], st === 6 || st === 8),
        bx = x + 8;
      if (solid) FR(bx, iy, bw, ih, c);
      SR(bx, iy, bw, ih, c, 3);
      SR(bx + 6, iy + 6, bw - 12, ih - 12, solid ? '#000' : c, 1.2);
      const tc = solid ? '#000' : c,
        jz = fit(jp, z => FM(z), bw * 0.8, ih * 0.5);
      TI(jp, bx + bw / 2, iy + ih * 0.4, FM(jz), tc, 'center', 'middle');
      TI(en, bx + bw / 2, iy + ih * 0.78, fB(en, bw * 0.82, ih * 0.2, 900, 0.9), tc, 'center', 'middle', 0.9);
      const tag = st >= 7 ? 'MANUAL' : `STEP ${pad(st + 1)}/07`;
      T(tag, x + w - 10, y + lf * 1.1, fB(tag, w * 0.36, lf, 900), A('a', 0.8), 'right', 'middle');
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12);
      once('in', true, () => sfx('stat'));
      once('d1', lt >= T_D1, () => sfx('blip', 1800));
      once('d1f', lt >= T_D1F, () => sfx('alarm'));
      once('d2', lt >= T_D2, () => chatS('blip', 2100));
      once('conf', lt >= T_CONF, () => sfx('relay'));
      once('evac', lt >= T_EVAC, () => sfx('klaxon'));
      // the countdown's whole seconds
      if (lt >= T_EVAC && lt < (disOn ? T_DIS : T_AB)) {
        const s = Math.ceil(T_DIS - lt);
        once('s' + s, true, () => chatS('tick', s <= 3));
      }
      for (let z = 0; z < 4; z++) once('dm' + z, lt >= T_DMP0 + dRank[z] * DMP_DT, () => sfx('servo'));
      if (disOn) {
        once('dis', lt >= T_DIS, () => sfx('hydraulic'));
        for (let i = 0; i < NCYL; i += 2) once('v' + i, lt >= T_DIS + i / 12, () => sfx('relay'));
        once('dis2', lt >= T_DIS + 0.5, () => sfx('hydraulic'));
        once('hold', lt >= T_HOLD, () => sfx('lock'));
        once('ext', lt >= T_EXT, () => sfx('ok'));
      } else {
        once('ab', lt >= T_AB, () => sfx('stamp'));
        once('ab2', lt >= T_AB + 0.25, () => sfx('ng'));
        once('ab3', lt >= T_AB + 1.5, () => sfx('relay'));
      }

      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port),
        sl = staticLayer(Lo),
        fl = frameLayer(Lo, sl, q);
      X.save();
      X.setTransform(1, 0, 0, 1, 0, 0);
      X.drawImage(fl, 0, 0);
      X.restore();
      X.restore();
    },
  });
});
