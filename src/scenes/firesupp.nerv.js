import { X } from '../core/canvas.js';
import { A, E } from '../core/era.js';
import { TAU, chance, clamp, flip, hash, mkOnce, n1, n2, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, flickered, lbox, seven, stripes } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

// the original's zone plan (four rooms; only their number is used here) and the rooms it names
const ZR = [
  [0.3, 0.6, 6.45, 4.8],
  [6.45, 0.6, 12.6, 4.8],
  [0.3, 4.8, 6.45, 9.0],
  [6.45, 4.8, 12.6, 9.0],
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
const NCYL = 5,
  P_FULL = 15.0,
  P_STEPS = [15.0, 10.4, 6.1, 2.9, 0.9];
// the sequence plates (the original's six steps)
const SEQ = [
  ['DETECT', '感知'],
  ['CONFIRM', '確認'],
  ['EVACUATE', '退避'],
  ['DAMPERS', 'ダンパー閉'],
  ['DISCHARGE', '放出'],
  ['HOLD', '保持'],
];
// within a zone (fractions): the agent pipe's line and its two nozzles
const PIPE = 0.6,
  NOZ = [0.3, 0.72];
// the fire's dot density per level (the noise field of 7983), and what is left of it at each step of the discharge
const DL = [0.05, 0.11, 0.18, 0.26, 0.35, 0.45, 0.56, 0.67, 0.78],
  KF = [1, 0.5, 0.22, 0.07, 0];

// fit() and MW() remembered per string, font, width and font state: measured once, not on every frame
const MEMO = new Map();
const mem = (k, f) => {
  k += '|' + fontKey();
  let v = MEMO.get(k);
  if (v === undefined) MEMO.set(k, (v = f()));
  return v;
};
const fitB = (s, mw, sx = 0.62) => mem(`b|${s}|${Math.round(mw)}|${sx}`, () => fit(s, z => FB(z, 900), mw, 999, sx));
const fitM = (s, mw) => mem(`m|${s}|${Math.round(mw)}`, () => fit(s, z => FM(z, 900), mw, 999));
const mwK = (s, f) => mem(`w|${s}|${f}`, () => MW(s, f));
// the width of a seven() figure string at height h
const segW = (s, h) => [...s].reduce((a, c) => a + (c === ':' ? 0.3 : 0.52) * h, 0) + (s.length - 1) * 0.14 * h;

/* Fire suppression, NERV version: the dot-noise field (7983: a field of fine yellow-orange granules, dense enough to
   read as a surface) for the fire, on the protected rooms' plan.
   - the plan fills the frame (with the countdown at the side on a wide screen, above it on a tall one): four zones
     as outlined rooms with their names boxed, their heat boxed, their detectors as + crosses with boxed codes, the
     duct damper a plate astride the outer wall that closes in three drawings, the agent pipe through them with its
     nozzles, the corridor and the agent room with its five cylinders as plates whose pressure bars drop in four
     hard steps at discharge (the pipes lit white while the agent runs);
   - each zone is a field of granules whose density is its heat: a sparse dim scatter in the quiet rooms, the fire
     zone filling with yellow granules in held steps as its smoke and heat rise, the field boiling between two cels
     (3 changes a second); its smoke and heat detectors trip PRE-ALARM, then FIRE;
   - the seconds to agent release in a hazard-banded window, giant seven-segment figures; at zero the window turns to
     the agent discharged in percent, the fire zone floods with white hatching from its pipe outward in three
     drawings and the granules die out in four steps;
   - the sequence is a row of plates (DETECT, CONFIRM, EVACUATE, DAMPERS, DISCHARGE, HOLD) lighting in turn, the
     active one blinking two-cel, the done ones solid; the status a slab with the word and its kanji, ending FIRE
     EXTINGUISHED / 消火完了;
   - in the manual-hold variant (?v=abort|extinguished) the figures freeze and blink, the slab reads MANUAL HOLD /
     手動停止, then DISCHARGE ABORTED / 放出中止, the last two plates struck red and the fire left burning.
   Nothing large flashes: the fire's field changes its pattern, not its brightness, and the slab cuts in three times
   at most in a stage's first second.
   Same random draws, timeline and sounds as the original (firesupp.js). */
EVN('firesupp', { tv: 1.3, eoe: 1.3, rb: 1.0 }, 'battle', () => {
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
    STEP_DT = 0.26,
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
    dOrd = [fz, ...[0, 1, 2, 3].filter(i => i !== fz)],
    dRank = [0, 0, 0, 0];
  dOrd.forEach((z, r) => (dRank[z] = r));
  const disOn = !abort;

  /* ---------- the state at time q (as the original) ---------- */
  const detAt = (z, d, q) => {
      if (z !== fz) return 'norm';
      if (d === 0) return q >= T_D1F ? (disOn && q >= T_EXT + 0.4 ? 'pre' : 'fire') : q >= T_D1 ? 'pre' : 'norm';
      if (d === 2) return q >= T_CONF ? (disOn && q >= T_EXT + 0.2 ? 'norm' : 'fire') : q >= T_D2 ? 'pre' : 'norm';
      return 'norm';
    },
    dmpAt = (z, q) => clamp(Math.floor((q - T_DMP0 - dRank[z] * DMP_DT) * 12) + 1, 0, 3),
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
    // the fire zone's smoke and heat without their flutter (the granules' level steps on these)
    smoke0 = q => {
      let v = base[fz].sm;
      if (q >= T_D1) v = 1.1 + (q - T_D1) * 2.4;
      if (q >= T_CONF) v = Math.min(9.6, 3.4 + (q - T_CONF) * 0.9);
      if (disOn && q >= T_DIS) v = Math.max(1.2, v - (q - T_DIS) * 2.6);
      return v;
    },
    heat0 = (z, q) => {
      const b = base[z];
      if (z !== fz) return b.ht;
      let v = b.ht;
      if (q >= T_D1F) v = b.ht + (q - T_D1F) * 26;
      if (q >= T_CONF) v = Math.min(96, b.ht + (T_CONF - T_D1F) * 26 + (q - T_CONF) * 7);
      if (disOn && q >= T_DIS) v = Math.max(34, v - (q - T_DIS) * 14);
      return v;
    },
    heatAt = (z, q) => heat0(z, q) + (z === fz ? 0.6 * n1(q * 4 + base[z].sd) : 0.3 * n1(q * 1.3 + base[z].sd)),
    zoneAt = (z, q) => {
      if (z !== fz) return q >= T_EVAC ? ['STANDBY', 'a'] : ['NORMAL', 'a'];
      if (!disOn && q >= T_AB) return ['MANUAL HOLD', 'b'];
      if (disOn && q >= T_EXT) return ['EXTINGUISHED', 'g'];
      if (disOn && q >= T_HOLD) return ['HOLD', 'b'];
      if (disOn && q >= T_DIS) return ['DISCHARGE', 'w'];
      if (q >= T_EVAC) return ['EVACUATE', 'r'];
      if (q >= T_CONF) return ['FIRE', 'r'];
      if (q >= T_D1) return ['PRE-ALARM', 'b'];
      return ['NORMAL', 'a'];
    },
    // sequence step i: 0 pending, 1 active, 2 done, 3 aborted; and when it started
    seqStart = i => [T_D1, T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD][i],
    seqAt = (i, q) => {
      const done = [T_D1F, T_CONF, T_EVAC + 0.8, T_DMPD, T_HOLD, T_EXT][i];
      if (!disOn && q >= T_AB && i >= 4) return 3;
      if (q >= done) return 2;
      if (q >= seqStart(i)) return 1;
      return 0;
    },
    STG = [
      ['監視中', 'MONITORING', 'g', 0],
      ['予備警報', 'PRE-ALARM', 'b', T_D1],
      ['火災確認', 'FIRE CONFIRMED', 'r', T_CONF],
      ['退避警報', 'EVACUATE', 'r', T_EVAC],
      ['放出中', 'DISCHARGE', 'w', T_DIS],
      ['保持', 'HOLD', 'b', T_HOLD],
      ['消火完了', 'FIRE EXTINGUISHED', 'g', T_EXT],
      ['手動停止', 'MANUAL HOLD', 'b', T_AB],
      ['放出中止', 'DISCHARGE ABORTED', 'b', T_AB + 1.5],
    ],
    // the stage before each (for the slab's cut-in)
    PREV = [0, 0, 1, 2, 3, 4, 5, 3, 7],
    stageAt = q => {
      if (!disOn && q >= T_AB) return q >= T_AB + 1.5 ? 8 : 7;
      if (disOn && q >= T_EXT) return 6;
      if (disOn && q >= T_HOLD) return 5;
      if (disOn && q >= T_DIS) return 4;
      if (q >= T_EVAC) return 3;
      if (q >= T_CONF) return 2;
      if (q >= T_D1) return 1;
      return 0;
    },
    // the fire zone's granules: their level (0–8, on its smoke and heat), what the discharge has left of them, the
    // cel they boil on
    levelAt = q => Math.round(clamp(((heat0(fz, q) - 24) / 70) * 0.8 + (smoke0(q) / 9.6) * 0.32, 0, 1) * 8),
    killAt = q => (disOn && q >= T_DIS ? Math.min(4, Math.floor((q - T_DIS) / STEP_DT) + 1) : 0);

  /* ---------- layout ---------- */
  let G = null;
  function lay(w, h, port) {
    if (G && G.w === w && G.h === h) return G;
    const m = port ? 32 : 30;
    let plan, win, slab, seq, cols;
    if (!port) {
      const cw = clamp(w * 0.3, 380, 540),
        cx = w - m - cw,
        sh = 92,
        sy = h - m - sh;
      plan = [m, m, cx - 34 - m, sy - 24 - m];
      win = [cx, 132, cw, 410];
      slab = [cx, 566, cw, 130];
      seq = [m, sy, w - 2 * m, sh];
      cols = 6;
    } else {
      const wh = clamp(h * 0.2, 220, 400),
        ph = clamp(h * 0.052, 76, 100),
        sh = 2 * ph + 16,
        sy = h - m - sh,
        y1 = 128 + wh + 18;
      win = [m, 128, w - 2 * m, wh];
      slab = [m, y1, w - 2 * m, 104];
      plan = [m, y1 + 104 + 32, w - 2 * m, sy - 40 - (y1 + 136)];
      seq = [m, sy, w - 2 * m, sh];
      cols = 3;
    }
    // the plan: four zones 2 × 2, the corridor and the agent room at their side (wide) or under them (tall)
    const [px, py, pw, ph] = plan,
      wideP = pw / ph > 1.15,
      g = 14,
      zones = [],
      pipes = [];
    let corr, agent;
    if (wideP) {
      const aw = clamp(pw * 0.15, 130, 200),
        cr = clamp(pw * 0.05, 44, 66),
        zw = (pw - aw - cr - g) / 2,
        zh = (ph - g) / 2;
      for (let z = 0; z < 4; z++) zones.push([px + (z % 2) * (zw + g), py + Math.floor(z / 2) * (zh + g), zw, zh]);
      corr = [px + 2 * zw + g, py, cr, ph];
      agent = [px + pw - aw, py, aw, ph];
      const hx = corr[0] + cr / 2,
        r0 = zones[0][1] + zh * PIPE,
        r1 = zones[2][1] + zh * PIPE;
      pipes.push([hx, r0, hx, r1], [agent[0], py + ph / 2, hx, py + ph / 2]);
      for (const ry of [r0, r1]) pipes.push([px + zw * 0.16, ry, hx, ry]);
    } else {
      const ah = clamp(ph * 0.2, 120, 190),
        cr = clamp(pw * 0.07, 44, 66),
        zw = (pw - cr) / 2,
        zh = (ph - ah - g - 40) / 2;
      for (let z = 0; z < 4; z++) zones.push([px + (z % 2) * (zw + cr), py + Math.floor(z / 2) * (zh + g), zw, zh]);
      corr = [px + zw, py, cr, 2 * zh + g];
      agent = [px, py + ph - ah, pw, ah];
      const hx = corr[0] + cr / 2,
        r0 = zones[0][1] + zh * PIPE,
        r1 = zones[2][1] + zh * PIPE;
      pipes.push([hx, r0, hx, agent[1]]);
      for (const ry of [r0, r1]) pipes.push([px + zw * 0.16, ry, px + pw - zw * 0.16, ry]);
    }
    // the granules of each zone, two cels: [x, y, r, turn, threshold], placed once for the zone's size
    const cell = 8,
      dots = zones.map(([, , zw, zh], z) =>
        [0, 1].map(cel => {
          const out = [],
            sd = z * 31.7 + cel * 13.3,
            nx = Math.floor((zw - 14) / cell),
            ny = Math.floor((zh - 14) / cell);
          for (let j = 0; j < ny; j++)
            for (let i = 0; i < nx; i++) {
              const v = hash(i * 12.9898 + j * 78.233 + sd),
                cl = 0.5 + 0.5 * n2(i * 0.17 + sd, j * 0.17 - sd * 0.5),
                k = v / (0.3 + 1.4 * cl);
              if (k > 0.85) continue;
              out.push([
                7 + (i + 0.5 + (hash(v * 91.7) - 0.5) * 0.7) * cell,
                7 + (j + 0.5 + (hash(v * 37.3) - 0.5) * 0.7) * cell,
                cell * (0.3 + 0.22 * hash(v * 13.1)),
                hash(v * 7.7) * Math.PI,
                k,
              ]);
            }
          return out;
        })
      );
    // each zone's furniture, scaled to the room: the detectors (smoke upper right, smoke and heat along the foot),
    // the heat box at the bottom right, the damper on the outer wall (the top rooms' top wall, the others' foot)
    const zg = zones.map(([x, y, zw, zh], z) => {
      const s = clamp(Math.min(zw / 380, zh / 330), 0.72, 1.15),
        f = v => Math.max(14, v * s),
        top = z < 2;
      return {
        s,
        zf: f(port ? 22 : 21),
        df: f(16),
        sf: f(18),
        hz: 30 * s,
        det: [
          [x + Math.min(zw - 60 * s, zw * 0.78), y + zh * 0.4],
          [x + zw * 0.44, y + zh * 0.85],
          [x + Math.max(60 * s, zw * 0.13), y + zh * 0.85],
        ],
        dmp: [x + zw * (top ? 0.84 : 0.28), top ? y : y + zh],
        top,
      };
    });
    return (G = { w, h, port, m, plan, win, slab, seq, cols, wideP, zones, zg, corr, agent, pipes, dots });
  }

  /* ---------- the granule fields ---------- */
  function paintDots(list, d, col) {
    X.fillStyle = col;
    X.beginPath();
    for (const [x, y, r, a, k] of list) {
      if (k >= d) continue;
      X.moveTo(x + r * 1.4 * Math.cos(a), y + r * 1.4 * Math.sin(a));
      X.ellipse(x, y, r * 1.4, r * 0.75, a, 0, TAU);
    }
    X.fill();
  }
  /* the still picture: black, the quiet zones' sparse scatter, and everything of the plan that does not change (the
     fire zone's field is a picture of its own laid over it, and its name and nozzles are set again on that) */
  const staticO = {},
    fireO = [{}, {}],
    seqO = {};
  function paintStatic(g) {
    g.zones.forEach(([x, y], z) => {
      if (z === fz) return;
      X.save();
      X.translate(x, y);
      paintDots(g.dots[z][0], DL[0], A('a', 0.5));
      X.restore();
    });
    const ac = A('a');
    // the corridor: its name; the agent room: its frame, title and the cylinders' plates
    {
      const [x, y, cw, ch] = g.corr;
      pen(A('a', 0.5), 2);
      X.setLineDash([10, 8]);
      X.strokeRect(x + 6, y + 1, cw - 12, ch - 2);
      X.setLineDash([]);
      const cz = Math.min(22, cw - 16);
      FR(x + cw / 2 - cz / 2 - 4, y + 10, cz + 8, cz * 2 + 16, '#000');
      T('廊', x + cw / 2, y + 14 + cz * 0.88, FM(cz, 900), A('a', 0.85), 'center');
      T('下', x + cw / 2, y + 18 + cz * 1.88, FM(cz, 900), A('a', 0.85), 'center');
    }
    {
      const [x, y, aw, ah] = g.agent;
      pen(ac, 5);
      X.strokeRect(x + 2.5, y + 2.5, aw - 5, ah - 5);
      lbox('AGENT', x + 14, y + 14, 20, 'a', true, 'left', null);
      T('消火剤  IG-541', x + 14, y + 14 + 29 + 24, FM(Math.min(19, fitM('消火剤  IG-541', aw - 28)), 900), ac);
      cylGeo(g).forEach(([cx, cy, cw, ch], i) => {
        pen(A('a', 0.8), 3);
        X.strokeRect(cx, cy, cw, ch);
        T(`A-${i + 1}`, cx + 10, cy + 24, FB(20, 900), ac, 'left', 'alphabetic', 0.86);
      });
    }
    // the pipes: thin, the nozzles on them (white only while the agent runs through them)
    pen(A('a', 0.6), 3);
    X.beginPath();
    for (const [a, b, c, d] of g.pipes) {
      X.moveTo(a, b);
      X.lineTo(c, d);
    }
    X.stroke();
    // the zones: their walls, names, nozzles, the quiet ones' detectors, the dampers' names
    g.zones.forEach((r, z) => {
      const [x, y, zw, zh] = r,
        Z = g.zg[z];
      pen(ac, 5);
      X.strokeRect(x + 2.5, y + 2.5, zw - 5, zh - 5);
      zoneFixed(g, z);
      if (z !== fz)
        Z.det.forEach(([dx, dy], d) =>
          detector(dx, dy, `${d === 2 ? 'HD' : 'SD'}-${z + 1}${d + 1}`, 'norm', Z.df, Z.s)
        );
      // the damper's name, outside the wall beside its plate
      const [dx, dy] = Z.dmp;
      T(`DMP-${z + 1}`, dx + 33 * Z.s + 8, Z.top ? dy - 4 : dy + Z.df * 0.95, FC(Z.df, 700), A('a', 0.9));
    });
  }
  // a zone's name (a black plate at the top left, Z1 filled, the room's name and its kanji) and its two nozzles
  function zoneFixed(g, z) {
    const [x, y, zw, zh] = g.zones[z],
      Z = g.zg[z],
      P = plate(g, z),
      ac = A('a');
    lbox(`Z${z + 1}`, x + 14, y + 14, Z.zf, 'a', true, 'left', null);
    FR(x + 14 + P.zbw + 6, y + 10, P.nw + 16, P.ph, '#000');
    T(names[z][0], x + 14 + P.zbw + 14, y + 14 + P.nf * 0.9, FB(P.nf, 900), ac, 'left', 'alphabetic', 0.86);
    T(names[z][1], x + 14 + P.zbw + 14, y + 20 + P.nf + P.jf * 0.86, FM(P.jf, 900), A('a', 0.85));
    for (const fx of NOZ) {
      const nx = x + zw * fx,
        ny = y + zh * PIPE;
      FR(nx - 8, ny - 8, 16, 16, '#000');
      pen(A('a', 0.9), 3);
      X.strokeRect(nx - 6.5, ny - 6.5, 13, 13);
    }
  }
  // a zone's name plate: the Z box's width, the name's and kanji's sizes (fitted to the room left of the upper
  // detector), the plate's width and height
  function plate(g, z) {
    const [x, , zw] = g.zones[z],
      Z = g.zg[z],
      [en, jp] = names[z],
      zbw = mwK(`Z${z + 1}`, FC(Z.zf, 700)) + Z.zf * 0.9,
      room = Math.max(60, Z.det[0][0] - x - 50 * Z.s - (14 + zbw + 6 + 16 + 8)),
      nf = Math.max(14, Math.min((g.port ? 24 : 22) * Z.s, fitB(en, room, 0.86))),
      jf = Math.max(14, Math.min(19 * Z.s, fitM(jp, room))),
      nw = Math.max(mwK(en, FB(nf, 900)) * 0.86, mwK(jp, FM(jf, 900)));
    return { zbw, nf, jf, nw, ph: nf + jf + 22 };
  }
  // the cylinders' plates in the agent room: stacked (wide) or side by side (tall)
  function cylGeo(g) {
    const [x, y, aw, ah] = g.agent,
      gap = 10,
      top = 88,
      out = [];
    if (g.wideP) {
      const ch = Math.min(96, (ah - top - 14 - 4 * gap) / NCYL);
      for (let i = 0; i < NCYL; i++) out.push([x + 12, y + top + i * (ch + gap), aw - 24, ch]);
    } else {
      const lx = x + 200,
        cw = (aw - 212 - 4 * gap) / NCYL;
      for (let i = 0; i < NCYL; i++) out.push([lx + i * (cw + gap), y + 14, cw, ah - 28]);
    }
    return out;
  }

  // a detector: a + cross, its code boxed over it; amber, PRE-ALARM yellow, FIRE red and filled
  function detector(x, y, code, st, fs, sc) {
    const k = st === 'fire' ? 'r' : st === 'pre' ? 'b' : 'a',
      s = 13 * sc;
    FR(x - s - 3, y - 4, 2 * s + 6, 8, '#000');
    FR(x - 4, y - s - 3, 8, 2 * s + 6, '#000');
    FR(x - s, y - 2, 2 * s, 4, A(k));
    FR(x - 2, y - s, 4, 2 * s, A(k));
    lbox(st === 'fire' ? `${code} FIRE` : code, x, y - s - 6 - fs * 1.45, fs, k, st !== 'norm', 'center', '#000');
  }

  /* ---------- the countdown window ---------- */
  const fmt2 = n => pad(Math.min(99, Math.max(0, n)));
  function windowCard(g, q, st) {
    const [x, y, ww, wh] = g.win,
      hz = 20,
      run = st === 3,
      dis = st >= 4 && st <= 6,
      held = st >= 7,
      k = run ? 'r' : dis ? (st === 6 ? 'g' : st === 5 ? 'b' : 'w') : held ? 'b' : 'a',
      c = A(k);
    // hazard bands top and bottom, the frame between them
    FR(x, y, ww, hz, c);
    stripes(x, y, ww, hz, '#000', hz * 0.7);
    FR(x, y + wh - hz, ww, hz, c);
    stripes(x, y + wh - hz, ww, hz, '#000', hz * 0.7, hz * 0.7);
    pen(c, 4);
    X.strokeRect(x + 2, y + hz, ww - 4, wh - 2 * hz);
    // the caption: the kanji boxed, the English after it
    const [jp, en] =
        st === 3
          ? ['放出まで', 'SECONDS TO AGENT RELEASE']
          : st === 4
            ? ['放出', 'AGENT DISCHARGED']
            : st === 5
              ? ['保持', 'AGENT HOLD // SOAK']
              : st === 6
                ? ['消火完了', 'AGENT DISCHARGED']
                : st === 7
                  ? ['手動停止', 'RELEASE STOPPED AT']
                  : st === 8
                    ? ['放出中止', 'RELEASE STOPPED AT']
                    : ['放出遅延', 'PRE-DISCHARGE DELAY'],
      side = ww / wh > 1.6,
      kz = g.port ? 34 : 30,
      kf = FM(kz, 900),
      kw = mwK(jp, kf) + kz * 0.8,
      cy = y + hz + 22,
      lw = side ? Math.min(ww * 0.38, 320) : ww,
      under = side || ww - kw - 70 < 300;
    pen(c, 3);
    X.strokeRect(x + 22, cy, kw, kz * 1.4);
    TI(jp, x + 22 + kw / 2, cy + kz * 0.72, kf, c, 'center', 'middle');
    {
      // the English after the kanji, or under it beside the figures
      const room = under ? lw - 44 : ww - kw - 70,
        ef = FC(Math.min(g.port ? 26 : 22, (room / Math.max(1, mwK(en, FC(100, 700)))) * 100), 700);
      if (under) T(en, x + 22, cy + kz * 1.4 + 34, ef, c);
      else T(en, x + 22 + kw + 16, cy + kz * 0.92, ef, c);
    }
    // the figures: seconds and hundredths, or the agent discharged in percent
    let a,
      b = '',
      pct = false;
    if (dis) {
      a = pad(disPct(q), 3);
      pct = true;
    } else {
      const r = held ? T_DIS - T_AB : st === 3 ? clamp(T_DIS - q, 0, DELAY) : DELAY,
        s = Math.floor(r + 1e-6);
      a = fmt2(s);
      b = fmt2(Math.floor((r - s) * 100 + 1e-6));
    }
    const top = side ? y + hz + 24 : cy + kz * 1.4 + (under ? 58 : 24),
      foot = y + wh - hz - 50,
      fx0 = side ? x + lw : x,
      room = (side ? ww - lw : ww) - 56,
      wf = segW(a, 1) + (b ? 0.12 + 0.2 + segW(b, 0.5) : 0.15 + 0.62),
      dh = Math.min(foot - top, room / wf),
      tw = wf * dh,
      x0 = fx0 + (side ? ww - lw : ww) / 2 - tw / 2,
      on = st === 7 ? flip(q - T_AB, 3) : true,
      fc = st < 3 ? A('a', 0.55) : c,
      off = A(k, 0.09),
      dy = top + (foot - top - dh) / 2;
    seven(a, x0, dy, dh, on ? fc : off, off);
    const ax = x0 + segW(a, dh);
    if (b) {
      FR(ax + dh * 0.06, dy + dh - dh * 0.12, dh * 0.12, dh * 0.12, on ? fc : off);
      seven(b, ax + dh * 0.32, dy + dh * 0.5, dh * 0.5, on ? fc : off, off);
    } else if (pct) T('%', ax + dh * 0.15, dy + dh, FB((dh * 0.55) / 0.72, 900), fc, 'left', 'alphabetic', 0.9);
    // the line at its foot
    const ft =
      st === 3
        ? `EVACUATE ZONE ${fz + 1} // DAMPERS ${[0, 1, 2, 3].filter(z => dmpAt(z, q) >= 3).length} / 4 CLOSED`
        : dis
          ? `${NCYL} CYLINDERS // ZONE ${fz + 1} ${names[fz][0]}`
          : held
            ? `MANUAL HOLD // ZONE ${fz + 1} // CYLINDERS FULL`
            : `AUTO RELEASE // GAS FLOODING // ${DELAY}.0 s`;
    T(ft, x + 22, y + wh - hz - 18, FC(Math.min(g.port ? 22 : 19, ((ww - 44) / mwK(ft, FC(100, 700))) * 100), 700), c);
  }

  // the status slab: the word and its kanji in black on the stage's colour, cutting in three times when it comes
  // (not when the stage before it lasted under a second)
  function slab(g, q, st) {
    const [x, y, sw, sh] = g.slab,
      [jp, en, k, t0] = STG[st],
      since = q - t0,
      prev = t0 - STG[PREV[st]][3],
      on = !st || since >= 2 / 3 || prev < 1 || flip(since, 3),
      ink = on ? '#000' : A(k);
    if (on) FR(x, y, sw, sh, A(k));
    else {
      pen(A(k), 6);
      X.strokeRect(x + 3, y + 3, sw - 6, sh - 6);
    }
    const ez = Math.min(sh * 0.36, fitB(en, sw - 44) * 0.72),
      jz = Math.min(sh * 0.3, fitM(jp, sw - 44));
    big(en, x + 22, y + sh * 0.13 + ez, ez, ink);
    TI(jp, x + 22, y + sh - sh * 0.13, FM(jz, 900), ink);
  }

  // the sequence: six plates in a row (two rows of three on a tall screen), ▶ between them
  function paintSeq(g, S) {
    const [, , sw, sh] = g.seq,
      x = 0,
      y = 0,
      n = SEQ.length,
      cols = g.cols,
      rws = n / cols,
      gap = 26,
      vg = 16,
      pw = (sw - (cols - 1) * gap) / cols,
      ph = (sh - (rws - 1) * vg) / rws;
    SEQ.forEach(([en, jp], i) => {
      const px = x + (i % cols) * (pw + gap),
        py = y + Math.floor(i / cols) * (ph + vg),
        [s, b] = S[i],
        k = s === 3 ? 'r' : s === 1 ? 'b' : 'a',
        fill = s === 2 || (s === 1 && b),
        ink = fill ? '#000' : s === 0 ? A('a', 0.5) : A(k);
      if (fill) FR(px, py, pw, ph, A(k));
      else {
        pen(s === 0 ? A('a', 0.45) : A(k), 3);
        X.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
      }
      const lz = Math.min(18, ph * 0.22),
        ez = Math.min(ph * 0.36, fitB(en, pw - 28, 0.8) * 0.72);
      T(pad(i + 1), px + 14, py + 10 + lz, FB(lz, 900), ink, 'left', 'alphabetic', 0.9);
      T(jp, px + 14 + mwK('00', FB(lz, 900)) * 0.9 + 10, py + 10 + lz, FM(lz, 900), ink);
      T(en, px + 14, py + ph - 14, FB(ez / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
      if (s === 3) {
        // struck: the step that will not run
        pen(A('r'), 4);
        X.beginPath();
        X.moveTo(px + 6, py + ph - 6);
        X.lineTo(px + pw - 6, py + 6);
        X.stroke();
        T('中止', px + pw - 12, py + 10 + lz, FM(lz, 900), A('r'), 'right');
      }
      // the ▶ to the next step
      if (i % cols < cols - 1) {
        const ax = px + pw + gap / 2,
          ay = py + ph / 2;
        X.fillStyle = A('a', 0.6);
        X.beginPath();
        X.moveTo(ax - 6, ay - 9);
        X.lineTo(ax + 7, ay);
        X.lineTo(ax - 6, ay + 9);
        X.closePath();
        X.fill();
      }
    });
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

      const { w, h, port } = stage(),
        g = lay(w, h, port),
        st = stageAt(q),
        k0 = `${w}x${h}|${E.id}|${fontKey()}`;
      putBoard(boardLayer(staticO, w, h, k0, () => paintStatic(g)));

      // the fire zone's field: its level, the discharge's toll, the cel it boils on; each cel's picture kept
      const [zx, zy, zw, zh] = g.zones[fz],
        lv = levelAt(q),
        kl = killAt(q),
        hot = lv > 0,
        cel = hot && kl < 4 && !flip(q, 3) ? 1 : 0,
        d = DL[lv] * KF[kl];
      X.save();
      X.translate(zx + 6, zy + 6);
      const FL = boardLayer(fireO[cel], zw - 12, zh - 12, `${k0}|${lv}|${kl}`, () => {
        X.translate(-6, -6);
        paintDots(g.dots[fz][cel], d, hot ? A('b') : A('a', 0.5));
      });
      X.restore();
      putBoard(FL);
      // the agent: white hatching flooding out from the pipe's line in three drawings, then held
      if (disOn && q >= T_DIS) {
        const f = [0.24, 0.55, 1][Math.min(2, Math.floor((q - T_DIS) * 6))],
          py = zy + zh * PIPE,
          y0 = Math.max(zy + 5, py - zh * PIPE * f),
          y1 = Math.min(zy + zh - 5, py + zh * (1 - PIPE) * f);
        X.save();
        X.beginPath();
        X.rect(zx + 5, y0, zw - 10, y1 - y0);
        X.clip();
        pen(A('w', 0.9), 2.5);
        X.beginPath();
        for (let o = -zh; o < zw; o += 15) {
          X.moveTo(zx + o, zy + zh);
          X.lineTo(zx + o + zh, zy);
        }
        X.stroke();
        X.restore();
      }
      // the fire zone's pipe, name and nozzles, over its field
      X.save();
      X.beginPath();
      X.rect(zx + 6, zy + 6, zw - 12, zh - 12);
      X.clip();
      pen(A('a', 0.6), 3);
      X.beginPath();
      for (const [a, b, c, e] of g.pipes) {
        X.moveTo(a, b);
        X.lineTo(c, e);
      }
      X.stroke();
      X.restore();
      zoneFixed(g, fz);

      // the zones' states: the fire zone's walls in its colour, every zone's heat, state word, detectors, damper
      const lit = disOn && q >= T_DIS && q < T_HOLD;
      if (lit) {
        pen(A('w'), 6);
        X.beginPath();
        for (const [a, b, c, e] of g.pipes) {
          X.moveTo(a, b);
          X.lineTo(c, e);
        }
        X.stroke();
      }
      g.zones.forEach(([x, y, zw2, zh2], z) => {
        const [word, zk] = zoneAt(z, q),
          fire = z === fz;
        if (fire && q >= T_D1) {
          pen(A(zk), 6);
          X.strokeRect(x + 3, y + 3, zw2 - 6, zh2 - 6);
        }
        // the heat, boxed at the bottom right
        const Z = g.zg[z],
          sc = Z.s,
          hz = Z.hz,
          hs = `${Math.round(heatAt(z, q))}°C`,
          hf = FB(hz / 0.72, 900),
          hw = mwK('000°C', hf) * 0.8 + 20 * sc,
          hb = hz + 22 * sc,
          hx = x + zw2 - 14 - hw,
          hy = y + zh2 - 14 - hb,
          hk = fire && q >= T_D1F && !(disOn && q >= T_EXT) ? 'r' : fire && disOn && q >= T_EXT ? 'g' : 'a';
        FR(hx, hy, hw, hb, '#000');
        pen(A(hk), 3);
        X.strokeRect(hx + 1.5, hy + 1.5, hw - 3, hb - 3);
        T(hs, hx + hw - 10 * sc, hy + 11 * sc + hz, hf, A(hk), 'right', 'alphabetic', 0.8);
        // the state word, under the name plate
        lbox(word, x + 14, y + 16 + plate(g, z).ph, Z.sf, zk, fire && zk !== 'a', 'left', '#000');
        // the fire zone's detectors (the others' are in the still picture)
        if (fire)
          Z.det.forEach(([dx, dy], d) =>
            detector(dx, dy, `${d === 2 ? 'HD' : 'SD'}-${z + 1}${d + 1}`, detAt(z, d, q), Z.df, sc)
          );
        // the damper: a plate of three leaves astride the outer wall, closing one a drawing
        const dm = dmpAt(z, q),
          dw = 66 * sc,
          dh2 = 24 * sc,
          dx = Z.dmp[0] - dw / 2,
          dy = Z.dmp[1] - dh2 / 2;
        FR(dx, dy, dw, dh2, '#000');
        for (let l = 0; l < 3; l++)
          if (l < dm) FR(dx + 4 + l * ((dw - 8) / 3), dy + 4, (dw - 8) / 3 - 3, dh2 - 8, A('a'));
        pen(A('a'), 3);
        X.strokeRect(dx + 1.5, dy + 1.5, dw - 3, dh2 - 3);
        // the nozzles spraying, two cels
        if (fire && lit)
          for (const fx of NOZ) {
            const nx = x + zw2 * fx,
              ny = y + zh2 * PIPE,
              r = flip(q, 6) ? 22 : 15;
            pen(A('w'), 3);
            X.beginPath();
            for (let a = 0; a < 4; a++) {
              const t = (a * Math.PI) / 2 + Math.PI / 4;
              X.moveTo(nx + Math.cos(t) * 10, ny + Math.sin(t) * 10);
              X.lineTo(nx + Math.cos(t) * r, ny + Math.sin(t) * r);
            }
            X.stroke();
          }
      });
      // the cylinders: each plate's pressure bar and figure; white-edged while its valve is open
      cylGeo(g).forEach(([cx, cy, cw, ch], i) => {
        const [p, open] = cylAt(i, q),
          f = p / P_FULL,
          wide = g.wideP;
        if (open) {
          pen(A('w'), 4);
          X.strokeRect(cx, cy, cw, ch);
        }
        const pf = FB(20, 900),
          pc = A(open ? 'w' : 'a');
        if (wide) T(p.toFixed(1), cx + cw - 10, cy + 24, pf, pc, 'right', 'alphabetic', 0.86);
        else T(p.toFixed(1), cx + cw / 2, cy + ch - 10, pf, pc, 'center', 'alphabetic', 0.86);
        if (wide) {
          const bx = cx + 10,
            bw = cw - 20,
            bh = Math.min(24, Math.max(8, ch - 46)),
            by = cy + ch - 10 - bh;
          FR(bx, by, bw * f, bh, A('a'));
          pen(A('a', 0.5), 1.5);
          X.strokeRect(bx, by, bw, bh);
        } else {
          const bw = Math.min(cw - 20, 26),
            bx = cx + cw / 2 - bw / 2,
            by = cy + 34,
            bh = ch - 70;
          FR(bx, by + bh * (1 - f), bw, bh * f, A('a'));
          pen(A('a', 0.5), 1.5);
          X.strokeRect(bx, by, bw, bh);
        }
      });

      // the readouts: the title, the countdown window, the status slab, the sequence
      const ts = port ? 32 : 28,
        tx = port ? g.m : g.win[0];
      cap('FIRE SUPPRESSION', `消火設備   BLOCK ${block} // ${clock(lt)}`, tx, 34, ts);
      windowCard(g, q, st);
      slab(g, q, st);
      const S = SEQ.map((e, i) => {
        const s = seqAt(i, q);
        return [s, s === 1 ? flip(q - seqStart(i), 3) : false];
      });
      X.save();
      X.translate(g.seq[0], g.seq[1]);
      const SL = boardLayer(seqO, g.seq[2], g.seq[3], k0 + '|' + S.join(';'), () => paintSeq(g, S), null);
      X.restore();
      putBoard(SL);
      X.restore();
    },
  });
});
