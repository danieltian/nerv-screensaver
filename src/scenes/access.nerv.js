import { X } from '../core/canvas.js';
import { A, E } from '../core/era.js';
import { chance, flip, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { FB, FC, FM, FX, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* the floor plan in a 10 × 12 grid, as the original: rooms x0, y0, x1, y1 and the door [u, v, wall] ('v': in a
   wall of constant u, 'h': of constant v); the stair cores, the lift lobby and its four lifts */
const ROOMS = [
  [0.2, 0.2, 4.2, 2.4, [4.2, 1.3, 'v']],
  [0.2, 2.4, 4.2, 4.6, [4.2, 3.5, 'v']],
  [0.2, 5.8, 4.2, 8.0, [4.2, 6.9, 'v']],
  [0.2, 8.0, 3.2, 10.6, [3.2, 9.95, 'v']],
  [5.8, 0.2, 9.8, 2.4, [5.8, 1.3, 'v']],
  [5.8, 2.4, 9.8, 4.6, [5.8, 3.5, 'v']],
  [5.8, 5.8, 9.8, 8.0, [5.8, 6.9, 'v']],
  [6.8, 8.0, 9.8, 10.6, [6.8, 9.95, 'v']],
];
const CORES = [
    [3.2, 8.0, 4.2, 9.4],
    [5.8, 8.0, 6.8, 9.4],
  ],
  LOBBY = [0.2, 10.6, 9.8, 11.8],
  LIFTS = [
    [0.55, 10.95, 1.55, 11.7],
    [1.75, 10.95, 2.75, 11.7],
    [7.25, 10.95, 8.25, 11.7],
    [8.45, 10.95, 9.45, 11.7],
  ];
const RN = [
  ['MAGI TERMINAL', '端末室'],
  ['DATA ARCHIVE', '資料室'],
  ['SERVER ROOM', '電算室'],
  ['LAB 2', '第二実験室'],
  ['COMMS', '通信室'],
  ['POWER', '電源室'],
  ['BRIEFING', '会議室'],
  ['CONTROL', '制御室'],
  ['RECORDS', '記録室'],
  ['CRYPTO', '暗号室'],
];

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
// an lbox's width, without drawing it
const lboxW = (s, fs) => mwK(s, FX(s, fs, 700)) + fs * 0.9;

/* Badge control (access), NERV version: the MAGI board (5072 / 119673: flat polygons with fat outlines and their
   names on them, fat orange connectors across the black between them to a boxed label at the hub). The level's
   floor plan fills the frame (lying on its side on a wide screen, upright on a tall one):
   - the rooms are flat dim polygons, the corner towards the hub cut as the MAGI board's, each with its code, boxed
     name and clearance; the stair cores hatched, the lift lobby with its four lifts; a + grid in the black;
   - the corridors are fat connectors (the spine, the cross corridor, the checkpoint), each door a short stub off
     them; the level's code boxed at the hub where they cross;
   - every door, exit and turnstile is a gate bar on its wall with its number boxed beside it: amber while secure,
     green while open. Each badge read happens at its door, on the corridor side: a green tick for a grant, a red
     block for a refusal; the intruder's refusals at one door count up on theirs (×1 … ×4) and stay;
   - the forced door's bar and its FORCED tag blink two-cel; then the lockdown sweeps out from it, a thin red ring
     stepping on twos from gate to gate, each bar turning red and thick, each room filling red with its name in black
     as its door seals (the MELCHIOR plate), the corridors red;
   - at the side (above and below the plan on a tall screen): the boxed title, GATES LOCKED giant, the status slab,
     the last badge read, the granted and denied counts and a legend of the gate marks. It ends on LEVEL SECURED /
     区画封鎖, or (?v=false|secured) on FALSE TRIGGER — RELEASED / 誤検知 解除, the gates unlocking in the same sweep
     behind a green ring and traffic resuming.
   Nothing large flashes: a read marks only its door; the rooms turn red one at a time and never back and forth; the
   status slab (a twentieth of the screen) cuts in three times at most in a stage's first second and not at all when
   the stage before it lasted under a second. So no second has more than three large screen changes (the
   photosensitivity limit the full-screen cards of round two had to be budgeted against).
   Same random draws, timeline and sounds as the original (access.js). */
EVN('access', { tv: 1.2, eoe: 1.4, rb: 1.0 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    fals = pin === 'false' || (pin !== 'secured' && chance(0.4)),
    lvl = ri(3, 9),
    zone = String.fromCharCode(65 + ri(0, 5)),
    c0 = ri(6, 23) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    clock = t => {
      const s = (((c0 + Math.floor(t)) % 86400) + 86400) % 86400;
      return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    },
    names = shuffle(RN),
    badge = () => `${pad(ri(0, 9999), 4)}-${pad(ri(0, 9999), 4)}`,
    pool = Array.from({ length: 16 }, () => ({ id: badge(), lv: ri(2, 5) }));
  const GATES = [];
  ROOMS.forEach((r, i) => {
    const [u, v, o] = r[4],
      left = Math.abs(u - r[2]) < 1e-6;
    GATES.push({
      id: `D-${pad(i + 1)}`,
      u,
      v,
      o,
      kind: 'door',
      dir: left ? [-1, 0] : [1, 0],
      req: i === 3 || i === 7 ? 2 : ri(2, 5),
      room: i,
    });
  });
  GATES.push({ id: 'D-09', u: 0.2, v: 5.2, o: 'v', kind: 'exit', dir: [1, 0], req: 2 });
  GATES.push({ id: 'D-10', u: 9.8, v: 5.2, o: 'v', kind: 'exit', dir: [-1, 0], req: 2 });
  GATES.push({ id: 'D-11', u: 5.0, v: 0.2, o: 'h', kind: 'blast', dir: [0, 1], req: 5 });
  [4.1, 5.0, 5.9].forEach((u, i) =>
    GATES.push({ id: `T-${i + 1}`, u, v: 10.6, o: 'h', kind: 'turn', dir: [0, 1], req: 1 })
  );
  const NG = GATES.length,
    TURN = GATES.filter(g => g.kind === 'turn').map(g => GATES.indexOf(g)),
    tgt = pick([0, 1, 2, 4, 5, 6]),
    intr = { id: badge(), lv: 2 };
  GATES[tgt].req = pick([4, 5]);
  const roomName = i => (i === 3 ? ['SECURITY', '警備室'] : i === 7 ? ['LOCKERS', '更衣室'] : names[i]);

  // the arc (as the original)
  const T_DENY = rr(2.6, 3.1),
    DG = rr(0.5, 0.58),
    ND = 4,
    T_FORCE = T_DENY + ND * DG + rr(0.3, 0.45),
    T_LOCK = T_FORCE + 0.62,
    SWEEP = NG / 12,
    T_END = T_LOCK + SWEEP + rr(1.1, 1.4),
    DUR = T_END + rr(2.9, 3.3),
    ord = GATES.map((g, i) => i).sort(
      (a, b) =>
        Math.hypot(GATES[a].u - GATES[tgt].u, GATES[a].v - GATES[tgt].v) -
        Math.hypot(GATES[b].u - GATES[tgt].u, GATES[b].v - GATES[tgt].v)
    ),
    rank = new Array(NG);
  ord.forEach((g, r) => (rank[g] = r));
  const lockT = i => T_LOCK + rank[i] / 12,
    unlockT = i => T_END + 0.5 + rank[i] / 12;

  // the log rows (as the original)
  const rows = [];
  let pers = ri(31, 64);
  const P0 = pers,
    G0 = ri(900, 2400),
    D0 = ri(2, 9);
  function norm(t) {
    const turn = chance(0.45),
      gi = turn
        ? pick(TURN)
        : pick(GATES.map((g, i) => i).filter(i => GATES[i].kind === 'door' && i !== tgt && (t < T_LOCK || fals)));
    const g = GATES[gi],
      cand = pool.filter(b => b.lv >= g.req),
      b = cand.length ? pick(cand) : { id: badge(), lv: g.req };
    let dir = '';
    if (turn) {
      dir = pers < 12 || chance(0.55) ? 'IN' : 'OUT';
      if (t >= 0) pers += dir === 'IN' ? 1 : -1;
    }
    rows.push({ t, g: gi, id: b.id, lv: b.lv, res: 'GRANTED', note: dir || '—', dir });
  }
  for (let i = 24; i >= 1; i--) norm(-i * 0.52 + rr(-0.1, 0.1));
  pers = P0;
  for (let t = rr(0.3, 0.5); t < T_DENY - 0.3; t += rr(0.42, 0.62)) norm(t);
  for (let i = 0; i < ND; i++) {
    const t = T_DENY + i * DG;
    rows.push({ t, g: tgt, id: intr.id, lv: intr.lv, res: 'DENIED', note: 'INVALID CREDENTIAL' });
    if (i < 2) norm(t + DG / 2);
  }
  rows.push({ t: T_FORCE, g: tgt, id: '----–----', lv: 0, res: 'FORCED', note: 'DOOR FORCED' });
  const sys = (t, txt) => rows.push({ t, g: -1, res: 'SYS', note: txt });
  sys(T_LOCK, `LOCKDOWN — LEVEL B${lvl} // 区画封鎖`);
  sys(T_LOCK + 0.42, 'TURNSTILES T-1 TO T-3 LOCKED');
  sys(T_LOCK + 0.84, 'DOORS D-01 TO D-11 LOCKED');
  {
    const b = pick(pool);
    rows.push({ t: T_LOCK + SWEEP + 0.45, g: pick(TURN), id: b.id, lv: b.lv, res: 'DENIED', note: 'LOCKDOWN' });
  }
  if (!fals) {
    sys(T_END, 'LEVEL SECURED // 区画封鎖完了');
    sys(T_END + 0.55, `HEADCOUNT FROZEN — ${pad(pers, 3)} ON LEVEL`);
    const b = pick(pool);
    rows.push({ t: T_END + 1.35, g: pick(TURN), id: b.id, lv: b.lv, res: 'DENIED', note: 'LOCKDOWN' });
    sys(T_END + 2.1, `CCTV RECORD ${GATES[tgt].id} // 映像記録 保存`);
  } else {
    sys(T_END, `${GATES[tgt].id} CONTACT SENSOR FAULT // 誤検知`);
    sys(T_END + 0.42, 'FALSE TRIGGER — LOCKDOWN RELEASED');
    for (let t = T_END + 1.85; t < DUR - 0.2; t += rr(0.45, 0.6)) norm(t);
  }
  rows.sort((a, b) => a.t - b.t);
  const GR = rows.filter(r => r.t >= 0 && r.res === 'GRANTED'),
    DN = rows.filter(r => r.t >= 0 && r.res === 'DENIED'),
    READS = rows.filter(r => r.t >= 0 && (r.res === 'GRANTED' || r.res === 'DENIED'));
  const countAt = (L, q) => {
    let n = 0;
    for (const r of L) if (r.t <= q) n++;
    return n;
  };
  const STG = [
    ['NORMAL TRAFFIC', '通常運用', 'g'],
    ['INVALID CREDENTIAL', '認証失敗', 'b'],
    ['DOOR FORCED', '強制開放', 'r'],
    ['LOCKDOWN', '区画封鎖中', 'r'],
    ['LEVEL SECURED', '区画封鎖', 'r'],
    ['FALSE TRIGGER — RELEASED', '誤検知 解除', 'g'],
  ];
  const stageAt = q => (q >= T_END ? (fals ? 5 : 4) : q >= T_LOCK ? 3 : q >= T_FORCE ? 2 : q >= T_DENY ? 1 : 0),
    stT = [0, T_DENY, T_FORCE, T_LOCK, T_END, T_END];

  /* ---------- the gates at time q (as the original's gateAt) ---------- */
  const lastAt = (gi, q) => {
      let e = null;
      for (const r of rows) {
        if (r.t > q) break;
        if (r.g === gi) e = r;
      }
      return e;
    },
    lockedAt = (i, q) => q >= lockT(i) && !(fals && q >= unlockT(i)),
    gateAt = (i, q) => {
      if (lockedAt(i, q)) return 'lock';
      if (i === tgt && q >= T_FORCE && !(fals && q >= T_END)) return 'forced';
      const e = lastAt(i, q);
      if (e && q - e.t < 0.9 && (!fals || e.t >= T_END || q < T_LOCK)) {
        if (e.res === 'GRANTED') return 'open';
        if (e.res === 'DENIED') return 'deny';
      }
      return 'sec';
    },
    // the refusals counted on a gate's red block: the intruder's at the target door, kept from the first one (until
    // a false trigger is cleared); elsewhere one, for 0.9 s; with the time of the last (it cuts in on it)
    denyAt = (i, q) => {
      let n = 0,
        t0 = 0;
      for (const r of DN) {
        if (r.t > q) break;
        if (r.g === i) {
          n++;
          t0 = r.t;
        }
      }
      if (!n) return null;
      if (i === tgt) return fals && q >= T_END ? null : [n, t0];
      return q - t0 < 0.9 ? [1, t0] : null;
    },
    lockedN = q => {
      let n = 0;
      for (let i = 0; i < NG; i++) if (lockedAt(i, q)) n++;
      return n;
    },
    corrRed = q => q >= T_LOCK && !(fals && q >= T_END + 0.5 + SWEEP);

  /* ---------- geometry: the plan (u across, v down; lying on its side on a wide screen) and the readouts ---------- */
  let G = null;
  function geo(w, h, port) {
    if (G && G.w === w && G.h === h) return G;
    const wide = !port,
      m = port ? 36 : 44,
      L = 26;
    let R, Tp, B, cx, cw, bot;
    if (wide) {
      cw = Math.min(520, Math.max(380, w * 0.3));
      cx = w - m - cw;
      R = cx - 40;
      Tp = 26;
      B = h - 26;
    } else {
      bot = Math.min(420, Math.max(290, h * 0.21));
      R = w - 26;
      Tp = 300;
      B = h - bot;
    }
    const ku = (wide ? B - Tp : R - L) / 9.6,
      kv = (wide ? R - L : B - Tp) / 11.6,
      P = (u, v) => (wide ? [L + (v - 0.2) * kv, Tp + (u - 0.2) * ku] : [L + (u - 0.2) * ku, Tp + (v - 0.2) * kv]),
      RC = (u0, v0, u1, v1) => {
        const [a, b] = P(u0, v0),
          [c, d] = P(u1, v1);
        return [Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)];
      },
      D = ([du, dv]) => (wide ? [dv, du] : [du, dv]),
      hub = P(5.0, 5.2),
      ga = 7; // half the gutter between neighbouring rooms
    // a room: its rectangle less the gutter, the corner nearest the hub cut (the MAGI board's polygons)
    const poly = (r, cut = true) => {
      const [x, y, rw, rh] = RC(r[0], r[1], r[2], r[3]),
        x0 = x + ga,
        y0 = y + ga,
        x1 = x + rw - ga,
        y1 = y + rh - ga,
        c = Math.min(x1 - x0, y1 - y0) * 0.3,
        K = [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ];
      let ci = -1,
        best = 1e9;
      if (cut)
        K.forEach(([a, b], k) => {
          const d = Math.hypot(a - hub[0], b - hub[1]);
          if (d < best) {
            best = d;
            ci = k;
          }
        });
      const pts = [];
      K.forEach(([a, b], k) => {
        if (k !== ci) return pts.push([a, b]);
        const [pa, pb] = K[(k + 3) % 4],
          [na, nb] = K[(k + 1) % 4];
        pts.push([a + Math.sign(pa - a) * c, b + Math.sign(pb - b) * c]);
        pts.push([a + Math.sign(na - a) * c, b + Math.sign(nb - b) * c]);
      });
      return { pts, box: [x0, y0, x1 - x0, y1 - y0] };
    };
    const rooms = ROOMS.map(r => poly(r)),
      lobby = poly(LOBBY, false),
      gates = GATES.map(g => {
        const barH = (g.o === 'v') === wide,
          len = 0.8 * (g.o === 'v' ? kv : ku) * (g.kind === 'turn' ? 0.72 : g.kind === 'blast' ? 1.3 : 1);
        return { a: P(g.u, g.v), barH, len, inw: D(g.dir), al: barH ? [1, 0] : [0, 1] };
      });
    // the connectors: [u0, v0, u1, v1, width, run off the plan at the start, at the end]
    const CN = [
      [5.0, 0.2, 5.0, 9.95, 20, 1, 0],
      [0.2, 5.2, 9.8, 5.2, 20, 1, 1],
      [3.2, 9.95, 6.8, 9.95, 16, 0, 0],
      ...[4.1, 5.0, 5.9].map(u => [u, 9.95, u, 10.6, 14, 0, 0]),
      ...[0, 1, 2, 4, 5, 6].map(i => [GATES[i].u, GATES[i].v, 5.0, GATES[i].v, 14, 0, 0]),
    ];
    const ext = wide ? 40 : 20,
      conn = CN.map(([u0, v0, u1, v1, wd, o0, o1]) => {
        let [ax, ay] = P(u0, v0),
          [bx, by] = P(u1, v1);
        const vert = Math.abs(ax - bx) < 0.5;
        if (vert) {
          if (o0) ay += ay < by ? -ext : ext;
          if (o1) by += by < ay ? -ext : ext;
          return [ax - wd / 2, Math.min(ay, by) - wd / 2, wd, Math.abs(by - ay) + wd];
        }
        if (o0) ax += ax < bx ? -ext : ext;
        if (o1) bx += bx < ax ? -ext : ext;
        return [Math.min(ax, bx) - wd / 2, ay - wd / 2, Math.abs(bx - ax) + wd, wd];
      });
    return (G = { w, h, port, wide, m, L, R, Tp, B, cx, cw, bot, ku, kv, P, RC, D, hub, rooms, lobby, gates, conn });
  }

  /* ---------- drawing pieces ---------- */
  const polyPath = pts => {
    X.beginPath();
    pts.forEach(([a, b], k) => (k ? X.lineTo(a, b) : X.moveTo(a, b)));
    X.closePath();
  };
  // a room's code, boxed name, Japanese name and clearance, centred away from its door; ink on the dim polygon, or
  // black on a sealed (red) one
  function roomLabel(i, g, sealed) {
    const [x, y, rw, rh] = g.rooms[i].box,
      gt = g.gates[i],
      [en, jp] = roomName(i),
      ink = sealed ? '#000' : A('a'),
      big0 = g.port ? 30 : 26,
      fs = Math.max(14, Math.min(big0, fitB(en, rw * 0.74, 0.86))),
      f = FB(fs, 900),
      tw = mwK(en, f) * 0.86,
      bh = fs * 1.3,
      jz = Math.max(14, Math.min(g.port ? 26 : 22, fitM(jp, rw * 0.7))),
      cz = g.port ? 19 : 17,
      // the block's height: code, name box, Japanese
      hb = cz + 10 + bh + 8 + jz,
      ext = gt.inw[0] ? rw : rh,
      cx = x + rw / 2 + gt.inw[0] * ext * 0.1,
      cy = y + rh / 2 + gt.inw[1] * ext * 0.1,
      y0 = cy - hb / 2;
    T(
      `R-${lvl}${pad(i + 1)}   LV${GATES[i].req}`,
      cx,
      y0 + cz * 0.8,
      FC(cz, 700),
      sealed ? '#000' : A('a', 0.8),
      'center'
    );
    pen(ink, sealed ? 4 : 3);
    X.strokeRect(cx - tw / 2 - fs * 0.35, y0 + cz + 10, tw + fs * 0.7, bh);
    T(en, cx, y0 + cz + 10 + bh / 2 + fs * 0.04, f, ink, 'center', 'middle', 0.86);
    T(jp, cx, y0 + cz + 18 + bh + jz * 0.86, FM(jz, 900), sealed ? '#000' : A('a', 0.85), 'center');
  }
  // a tick in a green box (a grant), centred at x, y
  function tick(x, y, s) {
    FR(x - s / 2, y - s / 2, s, s, A('g'));
    pen('#000', Math.max(3, s * 0.13));
    X.lineJoin = 'miter';
    X.beginPath();
    X.moveTo(x - s * 0.3, y + s * 0.02);
    X.lineTo(x - s * 0.08, y + s * 0.24);
    X.lineTo(x + s * 0.32, y - s * 0.24);
    X.stroke();
  }

  /* the base: what never changes (the + grid, the level's outline and its ruler ticks, the cores, the lobby and its
     lifts, the rooms dim, the connectors amber, the hub) */
  const baseO = {},
    stateO = {};
  function paintBase(g) {
    const { P, RC, ku, kv, wide } = g,
      ac = A('a');
    // the + grid, every grid unit
    pen(A('a', 0.3), 1.5);
    X.beginPath();
    for (let u = 0; u <= 10; u++)
      for (let v = 0; v <= 12; v++) {
        const [x, y] = P(u, v);
        X.moveTo(x - 6, y);
        X.lineTo(x + 6, y);
        X.moveTo(x, y - 6);
        X.lineTo(x, y + 6);
      }
    X.stroke();
    // the level's outline, a thin line outside the walls with a tick every half unit
    {
      const [x, y, rw, rh] = RC(0.2, 0.2, 9.8, 11.8),
        o = 12;
      pen(A('a', 0.55), 2);
      X.strokeRect(x - o, y - o, rw + 2 * o, rh + 2 * o);
      X.beginPath();
      const su = wide ? ku : kv,
        sv = wide ? kv : ku;
      for (let k = 0, n = Math.floor(rw / (sv * 0.5)); k <= n; k++) {
        const tx = x + k * sv * 0.5,
          tl = k % 2 ? 6 : 12;
        X.moveTo(tx, y - o);
        X.lineTo(tx, y - o - tl);
        X.moveTo(tx, y + rh + o);
        X.lineTo(tx, y + rh + o + tl);
      }
      for (let k = 0, n = Math.floor(rh / (su * 0.5)); k <= n; k++) {
        const ty = y + k * su * 0.5,
          tl = k % 2 ? 6 : 12;
        X.moveTo(x - o, ty);
        X.lineTo(x - o - tl, ty);
        X.moveTo(x + rw + o, ty);
        X.lineTo(x + rw + o + tl, ty);
      }
      X.stroke();
    }
    // the stair cores: hatched
    for (const r of CORES) {
      const [x, y, rw, rh] = RC(...r),
        b = [x + 7, y + 7, rw - 14, rh - 14];
      X.save();
      X.beginPath();
      X.rect(...b);
      X.clip();
      pen(A('a', 0.55), 2);
      X.beginPath();
      for (let k = -b[3]; k < b[2]; k += 11) {
        X.moveTo(b[0] + k, b[1] + b[3]);
        X.lineTo(b[0] + k + b[3], b[1]);
      }
      X.stroke();
      X.restore();
      pen(ac, 3);
      X.strokeRect(...b);
    }
    // the lobby: a dim polygon, its lifts outlined and crossed, its name between them
    {
      const lb = g.lobby;
      polyPath(lb.pts);
      X.fillStyle = A('a', 0.12);
      X.fill();
      pen(ac, 4);
      X.stroke();
      pen(A('a', 0.7), 2);
      for (const r of LIFTS) {
        const [x, y, rw, rh] = RC(...r);
        X.strokeRect(x, y, rw, rh);
        X.beginPath();
        X.moveTo(x, y);
        X.lineTo(x + rw, y + rh);
        X.moveTo(x + rw, y);
        X.lineTo(x, y + rh);
        X.stroke();
      }
      // the name in the free stretch between the left lifts and the turnstiles' tags
      const [mx, my] = P(3.25, 11.2),
        fz = Math.min(g.port ? 20 : 18, fitB('LOBBY', Math.min(ku, kv * 1.1) * 0.86, 0.9));
      T('LOBBY', mx, my - 2, FB(fz, 900), A('a', 0.9), 'center', 'alphabetic', 0.9);
      T('昇降機', mx, my + fz + 2, FM(fz * 0.95, 900), A('a', 0.8), 'center');
    }
    // the rooms: flat dim polygons, fat outlines, their names
    g.rooms.forEach((r, i) => {
      polyPath(r.pts);
      X.fillStyle = '#000';
      X.fill();
      X.fillStyle = A('a', 0.16);
      X.fill();
      pen(ac, 5);
      X.lineJoin = 'miter';
      X.stroke();
      roomLabel(i, g, false);
    });
    // the connectors
    X.fillStyle = ac;
    for (const c of g.conn) X.fillRect(...c);
    hubBox(g, ac);
  }
  // the hub: the level's code boxed where the corridors cross (the MAGI board's MAGI)
  function hubBox(g, c) {
    const [x, y] = g.hub,
      s = g.port ? 46 : 40,
      f = FB(s, 900),
      bw = Math.max(mwK(`B${lvl}`, f) * 0.9 + 28, 96),
      bh = s * 0.72 + 50,
      y0 = y - bh / 2;
    FR(x - bw / 2, y0, bw, bh, '#000');
    pen(c, 4);
    X.strokeRect(x - bw / 2, y0, bw, bh);
    T(`B${lvl}`, x, y0 + 10 + s * 0.72, f, c, 'center', 'alphabetic', 0.9);
    T(`ZONE ${zone}`, x, y0 + bh - 9, FC(17, 700), c, 'center');
  }

  /* the state: the sealed rooms, the corridors once red, every gate's bar, tag, tick and block; drawn again only
     when something in it changes (at most once an anime frame) */
  function snap(q) {
    const s = [],
      gs = [];
    for (let i = 0; i < NG; i++) {
      const st = gateAt(i, q),
        d = denyAt(i, q);
      gs.push({ st, d: d ? [d[0], d[1], q - d[1] < 1 / 12] : null });
      s.push(st[0], d ? d[0] + (q - d[1] < 1 / 12 ? 'c' : '') : '-');
    }
    const red = corrRed(q),
      // the forced door's tag blinks two-cel from the forcing to the end (3 changes a second)
      fb = q >= T_FORCE && !(fals && q >= T_END) ? flip(q - T_FORCE, 3) : null,
      fault = fals && q >= T_END;
    return { gs, red, fb, fault, key: s.join('') + (red ? 'R' : '') + fb + fault };
  }
  function paintState(g, S) {
    // sealed rooms: solid red, their names black (the MELCHIOR plate)
    g.rooms.forEach((r, i) => {
      if (S.gs[i].st !== 'lock') return;
      polyPath(r.pts);
      X.fillStyle = A('r');
      X.fill();
      pen(A('r'), 5);
      X.stroke();
      roomLabel(i, g, true);
    });
    if (S.red) {
      X.fillStyle = A('r');
      for (const c of g.conn) X.fillRect(...c);
      hubBox(g, A('r'));
    }
    const tz = g.port ? 18 : 17,
      th = tz * 1.45,
      ts = g.port ? 28 : 26;
    GATES.forEach((gt, i) => {
      const { a, barH, len, inw, al } = g.gates[i],
        { st, d } = S.gs[i],
        lock = st === 'lock',
        forced = i === tgt && S.fb !== null,
        bt = lock ? 18 : 12,
        bc = st === 'open' ? A('g') : st === 'sec' ? A('a') : A('r'),
        [bx, by, bw, bh] = barH ? [a[0] - len / 2, a[1] - bt / 2, len, bt] : [a[0] - bt / 2, a[1] - len / 2, bt, len];
      // the bar: solid, or (forced, off cel) only its outline: the door standing open
      if (forced && !S.fb && !lock) {
        pen(A('r'), 3);
        X.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
      } else FR(bx, by, bw, bh, bc);
      // a locked bar is edged in black, to stand off its red room
      if (lock) {
        pen('#000', 3);
        X.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
      }
      // the tag, inside, beside the bar
      const word = forced ? `${gt.id} FORCED` : i === tgt && S.fault ? `${gt.id} FAULT` : gt.id,
        tw = lboxW(word, tz),
        off = bt / 2 + 8,
        tcx = a[0] + inw[0] * (off + tw / 2),
        tcy = a[1] + inw[1] * (off + th / 2);
      if (forced) {
        // on its cel red with a black edge (it shows on the sealed red room too), off it black
        FR(tcx - tw / 2, tcy - th / 2, tw, th, S.fb ? A('r') : '#000');
        pen(S.fb ? '#000' : A('r'), Math.max(1.5, tz * 0.1));
        X.strokeRect(tcx - tw / 2 + 1, tcy - th / 2 + 1, tw - 2, th - 2);
        T(word, tcx, tcy + tz * 0.05, FX(word, tz, 700), S.fb ? '#000' : A('r'), 'center', 'middle');
      } else if (i === tgt && S.fault) lbox(word, tcx, tcy - th / 2, tz, 'a', false, 'center', '#000');
      else if (lock) {
        FR(tcx - tw / 2, tcy - th / 2, tw, th, '#000');
        lbox(word, tcx, tcy - th / 2, tz, 'r', false, 'center', null);
      } else lbox(word, tcx, tcy - th / 2, tz, st === 'open' ? 'g' : 'a', st === 'open', 'center', '#000');
      // the reader's answer, on the corridor side beside the stub
      const side = 7 + 6,
        ox = a[0] - inw[0] * (8 + ts / 2),
        oy = a[1] - inw[1] * (8 + ts / 2);
      if (st === 'open') tick(ox + al[0] * (side + ts / 2), oy + al[1] * (side + ts / 2), ts);
      if (d) {
        const s = `×${d[0]}`,
          f = FB(ts * 0.72, 900),
          dw = Math.max(ts, mwK(s, f) * 0.9 + 12),
          cx = ox + al[0] * (side + dw / 2),
          cy = oy + al[1] * (side + ts / 2);
        if (d[2]) {
          pen(A('r'), 3);
          X.strokeRect(cx - dw / 2 + 1.5, cy - ts / 2 + 1.5, dw - 3, ts - 3);
        } else {
          FR(cx - dw / 2, cy - ts / 2, dw, ts, A('r'));
          T(s, cx, cy + ts * 0.27, f, '#000', 'center', 'alphabetic', 0.9);
        }
      }
    });
  }

  /* ---------- the readouts ---------- */
  function slab(x, y, sw, sh, q, st) {
    const [en, jp, k] = STG[st],
      since = q - stT[st],
      prev = st ? stT[st] - stT[Math.min(st - 1, 3)] : 9,
      on = !st || since >= 2 / 3 || prev < 1 || flip(since, 3),
      ink = on ? '#000' : A(k);
    if (on) FR(x, y, sw, sh, A(k));
    else {
      pen(A(k), 6);
      X.strokeRect(x + 3, y + 3, sw - 6, sh - 6);
    }
    const ez = Math.min(sh * 0.4, fitB(en, sw - 44) * 0.72),
      jz = Math.min(sh * 0.3, fitM(jp, sw - 44));
    big(en, x + 22, y + sh * 0.14 + ez, ez, ink);
    TI(jp, x + 22, y + sh - sh * 0.13, FM(jz, 900), ink);
  }
  // GATES LOCKED, giant; x, y the label's top-left, z the figures' cap height
  function giant(x, y, z, q) {
    const nl = lockedN(q),
      k = q >= T_LOCK ? (fals && q >= T_END + 0.5 ? 'g' : 'r') : 'a',
      lz = z > 160 ? 24 : 22,
      f = FB(z / 0.72, 900),
      s = pad(nl),
      by = y + lz + 14 + z;
    T('GATES LOCKED  施錠', x, y + lz, FC(lz, 700), A(k));
    T(s, x, by, f, A(k), 'left', 'alphabetic', 0.72);
    const nw = mwK('00', f) * 0.72;
    T(`/ ${NG}`, x + nw + 18, by, FB((z * 0.34) / 0.72, 900), A(k), 'left', 'alphabetic', 0.8);
  }
  function counts(x, y, z, gap, q, stack) {
    const lz = 20,
      f = FB(z / 0.72, 900),
      items = [
        ['GRANTED  許可', pad(G0 + countAt(GR, q), 4), 'g'],
        ['DENIED  拒否', pad(D0 + countAt(DN, q), 4), 'r'],
      ];
    items.forEach(([l, n, k], i) => {
      const ix = stack ? x : x + i * gap,
        iy = stack ? y + i * gap : y;
      T(l, ix, iy + lz, FC(lz, 700), A(k));
      T(n, ix, iy + lz + 10 + z, f, A(k), 'left', 'alphabetic', 0.72);
    });
  }
  // the last badge read: its gate, the badge, its clearance and the answer (on the next line where it can't follow
  // the box)
  function lastRead(x, y, fs, lt, maxW) {
    let r = null;
    for (const e of READS) {
      if (e.t > lt) break;
      r = e;
    }
    const bw = lbox('LAST READ  読取', x, y, fs, 'a', false, 'left', null);
    if (!r) return false;
    const s = `${GATES[r.g].id}   ${r.id}   LV${r.lv}`,
      f = FC(fs * 1.2, 700),
      rf = FB(fs * 1.1, 900),
      sw = mwK(s, f),
      need = sw + 16 + mwK(r.res, rf) * 0.86,
      under = bw + 14 + need > maxW,
      tx = under ? x : x + bw + 14,
      ty = y + fs * 1.45 * 0.5 + fs * 0.42 + (under ? fs * 1.9 : 0);
    T(s, tx, ty, f, A('a'));
    T(r.res, tx + sw + 16, ty, rf, A(r.res === 'GRANTED' ? 'g' : 'r'), 'left', 'alphabetic', 0.86);
    return under;
  }
  // the legend: the marks a gate shows (set smaller where the row would not fit)
  function legend(x, y, maxW, fs0) {
    const items = [
        ['SECURE', 'a', 0],
        ['OPEN', 'g', 1],
        ['REFUSED', 'r', 2],
        ['LOCKED', 'r', 3],
      ],
      sw = 30,
      need = items.reduce((a, [s, , kind]) => a + (kind === 1 || kind === 2 ? 22 : sw) + 30 + mwK(s, FC(fs0, 700)), 0),
      fs = Math.max(14, need > maxW ? fs0 * ((maxW - 4 * 52) / (need - 4 * 52)) : fs0),
      f = FC(fs, 700);
    let px = x;
    for (const [s, k, kind] of items) {
      const c = A(k);
      if (kind === 1) tick(px + 11, y, 22);
      else if (kind === 2) FR(px, y - 11, 22, 22, c);
      else FR(px, y - (kind === 3 ? 9 : 6), sw, kind === 3 ? 18 : 12, c);
      const ix = px + (kind === 1 || kind === 2 ? 22 : sw) + 8;
      T(s, ix, y + fs * 0.36, f, c);
      px = ix + mwK(s, f) + 22;
      if (px > x + maxW) break;
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12);
      once('in', true, () => sfx('stat'));
      rows.forEach((r, i) => {
        if (r.t < 0) return;
        once('r' + i, lt >= r.t && lt < r.t + 0.3, () => {
          if (r.res === 'GRANTED') chatS('blip', r.dir ? 2400 : 1900);
          else if (r.res === 'DENIED') chatS('ng');
          else if (r.res === 'SYS') chatS('type');
        });
      });
      once('force', lt >= T_FORCE, () => sfx('alarm'));
      once('lock', lt >= T_LOCK, () => sfx('klaxon'));
      for (let n = 0; n < NG; n += 3) once('lk' + n, lt >= T_LOCK + n / 12, () => sfx('relay'));
      once('sealed', lt >= T_LOCK + SWEEP, () => sfx('lock'));
      once('end', lt >= T_END, () => sfx(fals ? 'ok' : 'stamp'));
      if (fals) for (let n = 0; n < NG; n += 4) once('ul' + n, lt >= T_END + 0.5 + n / 12, () => sfx('relay'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        st = stageAt(q),
        S = snap(q),
        k0 = `${w}x${h}|${E.id}|${fontKey()}`;
      // the state is drawn over a copy of the base, so one picture goes to the screen each frame
      const BL = boardLayer(baseO, w, h, k0, () => paintBase(g));
      putBoard(
        boardLayer(stateO, w, h, k0 + '|' + S.key, () => {
          X.save();
          X.setTransform(1, 0, 0, 1, 0, 0);
          X.drawImage(BL.c, 0, 0);
          X.restore();
          paintState(g, S);
        })
      );

      // the sweep: a thin ring stepping out from the forced door gate by gate on twos (green as it unlocks)
      for (const [t0, k] of [[T_LOCK, 'r'], ...(fals ? [[T_END + 0.5, 'g']] : [])]) {
        const n = Math.floor((q - t0) * 12 + 1e-6);
        if (n < 0 || n >= NG) continue;
        const gi = ord[n],
          d = Math.hypot(GATES[gi].u - GATES[tgt].u, GATES[gi].v - GATES[tgt].v) + 0.3,
          [cx, cy] = g.gates[tgt].a,
          rx = d * (g.wide ? g.kv : g.ku),
          ry = d * (g.wide ? g.ku : g.kv);
        X.save();
        X.beginPath();
        X.rect(g.L - 14, g.Tp - 14, g.R - g.L + 28, g.B - g.Tp + 28);
        X.clip();
        pen(A(k), 3);
        X.beginPath();
        X.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        X.stroke();
        X.restore();
      }

      // the readouts: a column at the side, or bands above and below the plan
      const title = `入退室管理   LEVEL B${lvl} // ZONE ${zone} // ${clock(lt)}`;
      if (!port) {
        const x = g.cx,
          cw = g.cw;
        cap('ACCESS CONTROL', title, x, 36, 28);
        giant(x, 150, Math.min(200, cw / 2.2), q);
        slab(x, 430, cw, 128, q, st);
        const under = lastRead(x, 590, 18, lt, cw);
        counts(x, under ? 684 : 650, Math.min(70, (cw / 2 - 30) / 2.6), cw / 2, q, false);
        legend(x, h - 56, cw, 18);
      } else {
        const m = g.m,
          y0 = g.B + 34,
          gz = Math.max(118, Math.min(184, g.bot * 0.44));
        cap('ACCESS CONTROL', title, m, 36, 32);
        slab(m, 140, w - 2 * m, 128, q, st);
        giant(m, y0, gz, q);
        counts(w / 2 + 60, y0, Math.min(64, gz * 0.4), gz * 0.4 + 52, q, true);
        lastRead(m, y0 + gz + 60, 19, lt, w - 2 * m);
        if (g.bot >= 360) legend(m, h - 46, w - 2 * m, 19);
      }
      X.restore();
    },
  });
});
