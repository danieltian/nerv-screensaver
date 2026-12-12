import { H, W, X, retarget } from '../core/canvas.js';
import { A, CEL, E } from '../core/era.js';
import { chance, clamp, mkOnce, pad, pick, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { FB, FC, FM, FT, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Access control (入退室管理). Not in the reference videos: an original screen in the monitors' vocabulary, the
   security board for one secure level of the headquarters. Layout (2026-12-11, "split"): two displays of equal
   weight side by side, the floor plan of the level (corridors, numbered doors and the checkpoint turnstiles, each
   with its lock state in a tag) and the access log (time, gate, anonymous badge number, clearance, GRANTED / DENIED
   and the reason), with a narrow column of counters between them (PERSONNEL ON LEVEL, the GRANTED and DENIED counts,
   the alert level as a five-step ladder). The title and the status sit in a corner plate over the log: the kanji
   stacked down a spine at its left edge, the stage in its bottom row. Portrait stacks plate, plan, counters (a
   row) and log. No people are drawn: badge numbers and counts only.
   The arc:
   - NORMAL TRAFFIC: badges are read at the doors and turnstiles; a granted door swings open for a moment, a
     turnstile turns a third, the head count follows the turnstiles;
   - INVALID CREDENTIAL: one badge is refused at one door again and again (amber callout on the plan, counting);
   - DOOR FORCED: that door's contact opens without a read: red row, red leaf swung wide, alert level 4;
   - LOCKDOWN: every door and turnstile locks in a sweep out from the forced door, one gate a drawing on twos,
     behind a red ring; the corridors go red, the head count freezes;
   - the end: 区画封鎖 / LEVEL SECURED (red), or (?v=false) 誤検知 解除 / FALSE TRIGGER — RELEASED: a sensor fault,
     the gates unlock in the same sweep (green ring), the alert steps back down and traffic resumes. ?v=secured pins
     the first. Either way the end word cuts in across the plan as a boxed plate, flashing three times and holding.
   The log scrolls on twos: a new row pushes the list up in three drawings. Everything that moves is drawn on twos
   into one layer over a copy of the static one (frames, walls, room names, column heads, drawn once per size); each
   display frame is one copy of that layer. */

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
/* landscape: plan | counter column | plate over log. Portrait: plate, plan, counters, log, stacked */
function layout(dw, dh, port) {
  const M = 30,
    G = 18;
  if (!port) {
    const CW = 184,
      dW = (dw - 2 * M - CW - 2 * G) / 2,
      cx = M + dW + G,
      rx = cx + CW + G,
      PT = 168;
    return {
      plan: [M, M, dW, dh - 2 * M],
      col: [cx, M, CW, dh - 2 * M],
      plate: [rx, M, dW, PT],
      log: [rx, M + PT + G, dW, dh - 2 * M - PT - G],
      port,
      cv: true,
    };
  }
  // the plan takes the height it needs to fill the width (its grid is 12 × 10 lying down, plus its bar and legend)
  // and the log the rest. Short portrait windows (tablets) can't give it that: there the counters stand as a column
  // beside the plan, as in landscape, and the plate is slimmer
  const short = dh < 1500,
    PT = short ? 132 : 160;
  if (short) {
    const CW = 200,
      av = dh - 2 * M - PT - 2 * G,
      ph = av * 0.58,
      y1 = M + PT + G,
      y3 = y1 + ph + G,
      pw = dw - 2 * M - CW - G;
    return {
      plate: [M, M, dw - 2 * M, PT],
      plan: [M, y1, pw, ph],
      col: [M + pw + G, y1, CW, ph],
      log: [M, y3, dw - 2 * M, dh - M - y3],
      port,
      cv: true,
    };
  }
  const CH = clamp((dh - 2 * M) * 0.1, 120, 150),
    av = dh - 2 * M - PT - CH - 3 * G,
    ph = Math.min(av * 0.58, ((dw - 2 * M - 28) / 12) * 10 + 92),
    y1 = M + PT + G,
    y2 = y1 + ph + G,
    y3 = y2 + CH + G;
  return {
    plate: [M, M, dw - 2 * M, PT],
    plan: [M, y1, dw - 2 * M, ph],
    col: [M, y2, dw - 2 * M, CH],
    log: [M, y3, dw - 2 * M, dh - M - y3],
    port,
    cv: false,
  };
}

/* ---------- the floor plan, in a 10 × 12 grid (tall); a wide display draws it transposed ---------- */
const PW = 10,
  PH = 12;
// rooms: x0, y0, x1, y1 and the door [u, v, wall] ('v': in a wall of constant u, 'h': of constant v)
const ROOMS = [
  [0.2, 0.2, 4.2, 2.4, [4.2, 1.3, 'v']],
  [0.2, 2.4, 4.2, 4.6, [4.2, 3.5, 'v']],
  [0.2, 5.8, 4.2, 8.0, [4.2, 6.9, 'v']],
  [0.2, 8.0, 3.2, 10.6, [3.2, 9.95, 'v']], // the security office, onto the checkpoint
  [5.8, 0.2, 9.8, 2.4, [5.8, 1.3, 'v']],
  [5.8, 2.4, 9.8, 4.6, [5.8, 3.5, 'v']],
  [5.8, 5.8, 9.8, 8.0, [5.8, 6.9, 'v']],
  [6.8, 8.0, 9.8, 10.6, [6.8, 9.95, 'v']], // lockers
];
const HALLS = [
    [4.2, 0.2, 5.8, 9.4], // the spine
    [0.2, 4.6, 9.8, 5.8], // the cross corridor
    [3.2, 9.4, 6.8, 10.6], // the checkpoint
  ],
  LOBBY = [0.2, 10.6, 9.8, 11.8],
  CORES = [
    [3.2, 8.0, 4.2, 9.4],
    [5.8, 8.0, 6.8, 9.4],
  ],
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
// gate states: tag word, colour key, filled tag
const GS = {
  sec: ['SEC', 'a', false],
  open: ['OPEN', 'g', true],
  deny: ['DENY', 'r', false],
  forced: ['FORCED', 'r', true],
  lock: ['LOCK', 'r', true],
};
const LVN = [
  ['NORMAL', '平常'],
  ['CAUTION', '注意'],
  ['ALERT', '警戒'],
  ['BREACH', '侵入'],
  ['LOCKDOWN', '封鎖'],
];
const lvK = n => (n <= 1 ? 'g' : n <= 3 ? 'b' : 'r');

EV('access', { tv: 1.2, eoe: 1.4, rb: 1.0 }, 'tension', () => {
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
  // the gates: the room doors, the stairs, the north blast door, the checkpoint turnstiles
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
    tgt = pick([0, 1, 2, 4, 5, 6]), // the door refused again and again, then forced
    intr = { id: badge(), lv: 2 };
  GATES[tgt].req = pick([4, 5]);
  const roomName = i => (i === 3 ? ['SECURITY', '警備室'] : i === 7 ? ['LOCKERS', '更衣室'] : names[i]);

  // the arc
  const T_DENY = rr(2.6, 3.1),
    DG = rr(0.5, 0.58),
    ND = 4,
    T_FORCE = T_DENY + ND * DG + rr(0.3, 0.45),
    T_LOCK = T_FORCE + 0.62,
    SWEEP = NG / 12,
    T_END = T_LOCK + SWEEP + rr(1.1, 1.4),
    DUR = T_END + rr(2.9, 3.3),
    // the lock sweep: out from the forced door, one gate a drawing
    ord = GATES.map((g, i) => i).sort(
      (a, b) =>
        Math.hypot(GATES[a].u - GATES[tgt].u, GATES[a].v - GATES[tgt].v) -
        Math.hypot(GATES[b].u - GATES[tgt].u, GATES[b].v - GATES[tgt].v)
    ),
    rank = new Array(NG);
  ord.forEach((g, r) => (rank[g] = r));
  const lockT = i => T_LOCK + rank[i] / 12,
    unlockT = i => T_END + 0.5 + rank[i] / 12;

  // the log rows: time, gate, badge, clearance, result, note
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
    DN = rows.filter(r => r.t >= 0 && r.res === 'DENIED');
  // head count: the turnstiles' INs and OUTs since the start
  const persAt = q => {
      let p = P0;
      for (const r of GR) if (r.t <= q && r.dir) p += r.dir === 'IN' ? 1 : -1;
      return p;
    },
    countAt = (L, q) => {
      let n = 0;
      for (const r of L) if (r.t <= q) n++;
      return n;
    },
    lastAt = (gi, q) => {
      let e = null;
      for (const r of rows) {
        if (r.t > q) break;
        if (r.g === gi) e = r;
      }
      return e;
    },
    alertAt = q => {
      if (fals && q >= T_END + 0.5) return Math.max(1, 4 - Math.floor((q - T_END - 0.5) * 4));
      if (q >= T_LOCK) return 5;
      if (q >= T_FORCE) return 4;
      if (q >= T_DENY + 2 * DG) return 3;
      if (q >= T_DENY) return 2;
      return 1;
    },
    gateAt = (i, q) => {
      const locked = q >= lockT(i) && !(fals && q >= unlockT(i));
      if (locked) return 'lock';
      if (i === tgt && q >= T_FORCE && !(fals && q >= T_END)) return 'forced';
      const e = lastAt(i, q);
      if (e && q - e.t < 0.9 && (!fals || e.t >= T_END || q < T_LOCK)) {
        if (e.res === 'GRANTED') return 'open';
        if (e.res === 'DENIED') return 'deny';
      }
      return 'sec';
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

  /* ---------- the plan's geometry ---------- */
  function planGeo([x, y, w, h]) {
    const hb = 34,
      lg = 30,
      p = 14,
      ax = x + p,
      ay = y + hb + p,
      aw = w - 2 * p,
      ah = h - hb - 2 * p - lg,
      wide = aw > ah * 1.05,
      gw = wide ? PH : PW,
      gh = wide ? PW : PH,
      k = Math.min(aw / gw, ah / gh),
      ox = ax + (aw - gw * k) / 2,
      oy = ay + (ah - gh * k) / 2,
      P = (u, v) => (wide ? [ox + v * k, oy + u * k] : [ox + u * k, oy + v * k]),
      RC = (x0, y0, x1, y1) => {
        const [a, b] = P(x0, y0),
          [c, d] = P(x1, y1);
        return [Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)];
      },
      // a gate's gap runs along screen y ('y') or x ('x')
      run = o => ((o === 'v') !== wide ? 'y' : 'x'),
      D = ([du, dv]) => (wide ? [dv, du] : [du, dv]);
    return { k, wide, P, RC, run, D, hb, lg, area: [ax, ay, aw, ah], legend: [x + p, y + h - lg - 6, w - 2 * p, lg] };
  }
  // a gate's tag: a box beside the gate, into the room / corridor / lobby
  function tagBox(g, pg) {
    const { k, P, D } = pg,
      tw = g.kind === 'turn' ? Math.min(k * 0.84, 74) : Math.min(k * 1.05, 92),
      th = Math.min(k * 0.62, 50),
      [px, py] = P(g.u, g.v),
      [dx, dy] = D(g.dir),
      off = k * 0.22;
    let x = px - tw / 2,
      y = py - th / 2;
    if (dx > 0) x = px + off;
    else if (dx < 0) x = px - off - tw;
    if (dy > 0) y = py + off;
    else if (dy < 0) y = py - off - th;
    return [x, y, tw, th];
  }

  // the counter column's parts: personnel, granted, denied, alert (tall in the column, a row in portrait)
  function colParts([x, y, w, h], vert) {
    const g = 12;
    if (vert) {
      const a = Math.min(160, h * 0.19),
        b = Math.min(130, h * 0.155);
      return {
        cells: [
          [x, y, w, a],
          [x, y + a + g, w, b],
          [x, y + a + b + 2 * g, w, b],
          [x, y + a + 2 * b + 3 * g, w, h - a - 2 * b - 3 * g],
        ],
        vert: true,
      };
    }
    const cw = (w - 3 * g) / 4;
    return { cells: [0, 1, 2, 3].map(i => [x + (cw + g) * i, y, cw, h]), vert: false };
  }
  const HEAD = [
    ['PERSONNEL ON LEVEL', '在室人数'],
    ['GRANTED', '許可'],
    ['DENIED', '拒否'],
    ['ALERT LEVEL', '警戒度'],
  ];
  const headH = h => Math.min(48, h * 0.34);
  // the plate's parts: the kanji spine at the left, the title row, the status row
  function plateParts([x, y, w, h]) {
    const p = 10,
      sw = Math.min(56, h * 0.36),
      bx = x + p + sw + 12,
      bw = x + w - p - bx,
      th = (h - 3 * p) * 0.56;
    return {
      spine: [x + p, y + p, sw, h - 2 * p],
      title: [bx, y + p, bw, th],
      status: [bx, y + 2 * p + th, bw, h - 3 * p - th],
    };
  }
  // the log's geometry: header bar, column heads, the rows' window and the columns
  function logGeo([x, y, w, h], port) {
    const hb = 34,
      ch = 26,
      rh = port ? 36 : 28,
      wy = y + hb + ch + 6,
      wh = h - hb - ch - 12,
      fs = Math.min(rh * 0.56, w * 0.027),
      cols = [0.018, 0.17, 0.29, 0.5, 0.585, 0.76].map(f => x + w * f);
    return { hb, ch, rh, fs, win: [x + 6, wy, w - 12, wh], cols, n: Math.ceil(wh / rh) + 1 };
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
  // a display's frame with its header bar: title on the bar, Japanese at its right
  function frame([x, y, w, h], en, jp, right, narrow = !!right) {
    const ac = A('a'),
      hb = 34;
    SR(x, y, w, h, ac, 3);
    FR(x, y, w, hb, ac);
    const jf = fM(jp, w * 0.3, hb * 0.66),
      jw = MW(jp, jf);
    TS(jp, x + w - 10, y + hb / 2 + 1, jf, '#000', 0.5, 'right', 'middle');
    const room = w - jw - 34;
    T(
      en,
      x + 10,
      y + hb / 2 + 1,
      fB(en, room * (narrow ? (w < 560 ? 0.52 : 0.62) : 0.95), hb * 0.62, 900),
      '#000',
      'left',
      'middle'
    );
    if (right) {
      const f = fB(right, room * 0.34, hb * 0.48, 800);
      T(right, x + w - jw - 24, y + hb / 2 + 1, f, '#000', 'right', 'middle');
    }
  }
  function drawStatic(Lo) {
    const ac = A('a');
    /* the plan */
    {
      frame(Lo.plan, `FLOOR PLAN // LEVEL B${lvl}`, '平面図', `ZONE ${zone} // ${NG} READERS`);
      const pg = planGeo(Lo.plan),
        { k, RC, P, run } = pg,
        wl = Math.max(2, k * 0.06);
      // halls: a faint field and a centre line; the lobby, cores and lifts
      for (const r of HALLS) FR(...RC(...r), A('a', 0.07));
      FR(...RC(...LOBBY), A('a', 0.04));
      for (const r of CORES) {
        const b = RC(...r);
        stripes(b[0], b[1], b[2], b[3], A('a', 0.3), Math.max(2, k * 0.08));
        SR(b[0], b[1], b[2], b[3], A('a', 0.7), wl * 0.6);
      }
      for (const r of LIFTS) {
        const [x, y, w, h] = RC(...r);
        SR(x, y, w, h, A('a', 0.55), 1.5);
        X.strokeStyle = A('a', 0.4);
        X.lineWidth = 1;
        X.beginPath();
        X.moveTo(x, y);
        X.lineTo(x + w, y + h);
        X.moveTo(x + w, y);
        X.lineTo(x, y + h);
        X.stroke();
      }
      {
        const [lx, ly, lw, lh] = RC(...LOBBY),
          s = 'ELEV. LOBBY  昇降機',
          f = fC(s, (pg.wide ? lh : lw) * 0.3, k * 0.26);
        if (pg.wide) {
          X.save();
          X.translate(lx + lw * 0.5, ly + lh / 2);
          X.rotate(-Math.PI / 2);
          T(s, 0, 0, f, A('a', 0.6), 'center', 'middle');
          X.restore();
        } else T(s, lx + lw / 2, ly + lh * 0.42, f, A('a', 0.6), 'center', 'middle');
        const cp = RC(...HALLS[2]);
        T(
          'CHECKPOINT',
          cp[0] + cp[2] / 2,
          cp[1] + cp[3] * 0.42,
          fC('CHECKPOINT', cp[2] * 0.8, k * 0.22),
          A('a', 0.6),
          'center',
          'middle'
        );
        T('検問所', cp[0] + cp[2] / 2, cp[1] + cp[3] * 0.42 + k * 0.26, FM(k * 0.2), A('a', 0.5), 'center', 'middle');
      }
      // rooms: walls, code, name
      ROOMS.forEach((r, i) => {
        const [x, y, w, h] = RC(r[0], r[1], r[2], r[3]),
          [en, jp] = roomName(i),
          code = `R-${lvl}${pad(i + 1)}`,
          // the label's area: the room less the strip its door's tag stands in
          [du, dv] = pg.D(GATES[i].dir),
          ts = k * 1.4,
          lx = du > 0 ? x + ts : x,
          ly = dv > 0 ? y + ts : y,
          lw = du ? w - ts : w,
          lh = dv ? h - ts : h,
          cx = lx + lw / 2,
          cy = ly + lh / 2 - k * 0.15,
          mw = lw * 0.84;
        SR(x, y, w, h, ac, wl);
        T(code, cx, cy - k * 0.32, fB(code, mw, k * 0.24, 900), A('a', 0.75), 'center', 'middle');
        T(en, cx, cy, fB(en, mw, k * 0.24, 800), A('w', 0.8), 'center', 'middle');
        T(jp, cx, cy + k * 0.3, fM(jp, mw, k * 0.22), A('a', 0.7), 'center', 'middle');
        const lv = GATES[i].req;
        T(`LV${lv}`, cx, cy + k * 0.62, FT(k * 0.2), A('a', 0.6), 'center', 'middle');
      });
      // the outer wall: doubled
      {
        const [x, y, w, h] = RC(0.2, 0.2, 9.8, 11.8);
        SR(x, y, w, h, ac, wl * 1.4);
        SR(x - wl * 2.2, y - wl * 2.2, w + wl * 4.4, h + wl * 4.4, A('a', 0.5), Math.max(1, wl * 0.5));
        // the checkpoint wall
        const [a, b] = P(0.2, 10.6),
          [c, d] = P(9.8, 10.6);
        X.strokeStyle = ac;
        X.lineWidth = wl;
        X.beginPath();
        X.moveTo(a, b);
        X.lineTo(c, d);
        X.stroke();
      }
      // gaps: each gate cuts its wall
      for (const g of GATES) {
        const [px, py] = P(g.u, g.v),
          gl = (g.kind === 'turn' ? 0.62 : g.kind === 'blast' ? 1.1 : 0.8) * k,
          t = wl * 3;
        if (run(g.o) === 'y') FR(px - t / 2, py - gl / 2, t, gl, '#000');
        else FR(px - gl / 2, py - t / 2, gl, t, '#000');
        // jambs
        X.fillStyle = ac;
        const j = wl * 1.6;
        if (run(g.o) === 'y') {
          FR(px - j, py - gl / 2 - wl, j * 2, wl, ac);
          FR(px - j, py + gl / 2, j * 2, wl, ac);
        } else {
          FR(px - gl / 2 - wl, py - j, wl, j * 2, ac);
          FR(px + gl / 2, py - j, wl, j * 2, ac);
        }
      }
      // compass and scale
      {
        const [ax, ay, aw] = pg.area,
          s = k * 0.34,
          nx = ax + aw - s * 1.4,
          ny = ay + s * 1.2;
        X.strokeStyle = A('w', 0.7);
        X.lineWidth = 1.5;
        X.beginPath();
        X.arc(nx, ny, s, 0, Math.PI * 2);
        X.stroke();
        X.fillStyle = A('w', 0.8);
        X.beginPath();
        X.moveTo(nx, ny - s);
        X.lineTo(nx + s * 0.35, ny + s * 0.3);
        X.lineTo(nx - s * 0.35, ny + s * 0.3);
        X.closePath();
        X.fill();
        T('N', nx, ny + s * 1.5, FB(s * 0.7, 900), A('w', 0.8), 'center', 'middle');
      }
      // the legend
      {
        const [x, y, w, h] = pg.legend,
          items = [
            ['sec', '施錠'],
            ['open', '開錠'],
            ['deny', '拒否'],
            ['forced', '強制'],
            ['lock', '封鎖'],
          ],
          cw = w / items.length,
          f = FB(
            Math.min(
              14,
              h * 0.5,
              fit('FORCED', z => FB(z, 800), cw * 0.5, 99)
            ),
            800
          ),
          jf = FM(Math.min(13, h * 0.46));
        items.forEach(([s, jp], i) => {
          const [en, kc, fill] = GS[s],
            bx = x + cw * i,
            bw = Math.min(cw * 0.62, MW(en, f) + 12);
          if (fill) FR(bx, y + 4, bw, h - 8, A(kc));
          else SR(bx + 1, y + 5, bw - 2, h - 10, A(kc), 2);
          T(en, bx + bw / 2, y + h / 2 + 1, f, fill ? '#000' : A(kc), 'center', 'middle');
          if (cw - bw > 34) T(jp, bx + bw + 6, y + h / 2 + 1, jf, A('a', 0.75), 'left', 'middle');
        });
        FR(x, y - 4, w, 1.5, A('a', 0.4));
      }
    }
    /* the counter column */
    {
      const cp = colParts(Lo.col, Lo.cv);
      if (cp.vert) {
        FR(Lo.col[0] - 10, Lo.col[1], 2, Lo.col[3], A('a', 0.5));
        FR(Lo.col[0] + Lo.col[2] + 8, Lo.col[1], 2, Lo.col[3], A('a', 0.5));
      }
      cp.cells.forEach(([x, y, w, h], i) => {
        const hh = headH(h),
          k = i === 2 ? 'r' : i === 1 ? 'g' : 'a';
        SR(x, y, w, h, A(k), 2.5);
        FR(x, y, w, hh, A(k));
        const [en, jp] = HEAD[i];
        TS(jp, x + 8, y + hh * 0.34, fM(jp, w - 16, hh * 0.4), '#000', 0.5, 'left', 'middle');
        T(en, x + 8, y + hh * 0.76, fB(en, w - 16, hh * 0.32, 900), '#000', 'left', 'middle');
        if (i === 3) {
          // the ladder's labels
          const L = ladder([x, y, w, h], cp.vert);
          L.forEach(([lx, ly, lw, lh], n) => {
            SR(lx + 1, ly + 1, lw - 2, lh - 2, A(lvK(n + 1), 0.5), 1.5);
          });
        }
      });
    }
    /* the plate: kanji spine, title row, status label */
    {
      const [x, y, w, h] = Lo.plate,
        pp = plateParts(Lo.plate),
        c = Math.min(24, h * 0.16);
      X.strokeStyle = ac;
      X.lineWidth = 3;
      X.beginPath();
      X.moveTo(x + c, y);
      X.lineTo(x + w, y);
      X.lineTo(x + w, y + h);
      X.lineTo(x, y + h);
      X.lineTo(x, y + c);
      X.closePath();
      X.stroke();
      // the spine: 入退室管理 stacked
      {
        const [sx, sy, sw, sh] = pp.spine,
          ch = '入退室管理',
          z = Math.min(sw * 0.74, (sh - 12) / ch.length);
        FR(sx, sy, sw, sh, ac);
        for (let i = 0; i < ch.length; i++)
          T(
            ch[i],
            sx + sw / 2,
            sy + 6 + z * (i + 0.5) + (sh - 12 - z * ch.length) / 2,
            FM(z * 0.92),
            '#000',
            'center',
            'middle'
          );
      }
      const [tx, ty, tw, th] = pp.title,
        cw = Math.min(tw * 0.34, 210),
        en = 'ACCESS CONTROL',
        sub = `SECURITY LEVEL B${lvl} // ZONE ${zone} // ${NG} GATE READERS ON LINE`;
      T(en, tx, ty + th * 0.42, fB(en, tw - cw - 20, th * 0.62, 900, 0.86), ac, 'left', 'middle', 0.86);
      T(sub, tx, ty + th * 0.86, fC(sub, tw - cw - 20, th * 0.2), A('a', 0.8), 'left', 'middle');
      SR(tx + tw - cw, ty, cw, th, ac, 2);
      T(
        'LOCAL TIME 現地時刻',
        tx + tw - cw + 8,
        ty + th * 0.2,
        fC('LOCAL TIME 現地時刻', cw - 16, th * 0.18),
        A('a', 0.8),
        'left',
        'middle'
      );
      const [sx, sy, sw, sh] = pp.status,
        lw = Math.min(tw * 0.18, 118);
      FR(sx, sy, lw, sh, ac);
      T('STATUS', sx + lw / 2, sy + sh * 0.36, fB('STATUS', lw * 0.8, sh * 0.3, 900), '#000', 'center', 'middle');
      TS('状況', sx + lw / 2, sy + sh * 0.72, FM(Math.min(sh * 0.28, lw * 0.32)), '#000', 0.6, 'center', 'middle');
      FR(sx + lw, sy + sh - 2, sw - lw, 2, A('a', 0.5));
    }
    /* the log */
    {
      frame(Lo.log, 'ACCESS LOG // GATE READERS', '入退室記録', null, true);
      const lg = logGeo(Lo.log, Lo.port),
        [x, y, w] = Lo.log,
        hy = y + lg.hb + lg.ch / 2 + 2,
        f = fB('BADGE ID', w * 0.15, lg.ch * 0.56, 800),
        H2 = ['TIME', 'GATE', 'BADGE ID', 'LV', 'RESULT', 'NOTE'];
      H2.forEach((s, i) => T(s, lg.cols[i], hy, f, A('a', 0.8), 'left', 'middle'));
      FR(x + 6, y + lg.hb + lg.ch + 1, w - 12, 1.5, A('a', 0.6));
      // ruled lines behind the rows
      const [wx, wy, ww, wh] = lg.win;
      for (let yy = wy + lg.rh; yy < wy + wh; yy += lg.rh) FR(wx, yy, ww, 1, A('a', 0.12));
    }
  }
  // the alert ladder: five cells (5 at the top in the column, 1 at the left in a row)
  function ladder([x, y, w, h], vert) {
    const hh = headH(h);
    if (vert) {
      const dh = Math.min(90, (h - hh) * 0.3),
        ly = y + hh + dh + 18,
        lh = (y + h - 10 - ly) / 5;
      return [0, 1, 2, 3, 4].map(n => [x + 10, ly + lh * (4 - n), w - 20, lh - 4]);
    }
    const ly = y + h - Math.min(26, (h - hh) * 0.3) - 6,
      lw = (w - 16) / 5;
    return [0, 1, 2, 3, 4].map(n => [x + 8 + lw * n, ly, lw - 3, Math.min(26, (h - hh) * 0.3)]);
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
  // one gate on the plan: the leaf (or the turnstile's arms) and its tag
  function gate(i, st, q, pg) {
    const g = GATES[i],
      { k, P, run, D } = pg,
      [px, py] = P(g.u, g.v),
      ry = run(g.o) === 'y',
      [en, kc, fill] = GS[st],
      c = A(kc),
      wl = Math.max(2, k * 0.06);
    X.lineCap = 'round';
    if (g.kind === 'turn') {
      // the arms turn a third for each pass, in three drawings
      let n = 0,
        part = 0;
      for (const r of GR) {
        if (r.t > q) break;
        if (r.g === i) {
          n++;
          part = Math.min(3, Math.floor((q - r.t) * 12) + 1);
        }
      }
      const ang = ((n - 1) * 120 + part * 40) * (Math.PI / 180) + 0.3,
        R = k * 0.24;
      X.strokeStyle = c;
      X.lineWidth = Math.max(2, k * 0.05);
      X.beginPath();
      X.arc(px, py, R * 0.32, 0, Math.PI * 2);
      for (let a = 0; a < 3; a++) {
        const t = ang + (a * Math.PI * 2) / 3;
        X.moveTo(px + Math.cos(t) * R * 0.32, py + Math.sin(t) * R * 0.32);
        X.lineTo(px + Math.cos(t) * R, py + Math.sin(t) * R);
      }
      X.stroke();
      if (st === 'lock') {
        X.lineWidth = Math.max(3, k * 0.09);
        X.beginPath();
        if (ry) {
          X.moveTo(px, py - k * 0.31);
          X.lineTo(px, py + k * 0.31);
        } else {
          X.moveTo(px - k * 0.31, py);
          X.lineTo(px + k * 0.31, py);
        }
        X.stroke();
      }
    } else {
      const gl = (g.kind === 'blast' ? 1.1 : 0.8) * k,
        h0 = ry ? [px, py - gl / 2] : [px - gl / 2, py],
        [du, dv] = D(g.dir);
      X.strokeStyle = c;
      if (st === 'open' || st === 'forced') {
        // the leaf swung into the room (or along the corridor), from the hinge
        const sw = st === 'forced' ? 1.25 : 0.95,
          base = ry ? Math.PI / 2 : 0,
          side = (ry ? du : dv) || 1,
          a = base - side * sw * (ry ? 1 : -1);
        X.lineWidth = wl * 1.2;
        X.beginPath();
        X.moveTo(...h0);
        X.lineTo(h0[0] + Math.cos(a) * gl, h0[1] + Math.sin(a) * gl);
        X.stroke();
        X.lineWidth = 1;
        X.setLineDash([3, 3]);
        X.beginPath();
        X.moveTo(...h0);
        X.lineTo(ry ? px : px + gl / 2, ry ? py + gl / 2 : py);
        X.stroke();
        X.setLineDash([]);
      } else {
        X.lineWidth = st === 'lock' ? wl * 2 : wl * 1.2;
        X.beginPath();
        if (ry) {
          X.moveTo(px, py - gl / 2);
          X.lineTo(px, py + gl / 2);
        } else {
          X.moveTo(px - gl / 2, py);
          X.lineTo(px + gl / 2, py);
        }
        X.stroke();
        if (st === 'lock') {
          const b = k * 0.16;
          FR(px - b / 2, py - b / 2, b, b, c);
        }
      }
    }
    X.lineCap = 'butt';
    // the tag: the gate number over its state
    const [x, y, w, h] = tagBox(g, pg),
      inv = (st === 'forced' || st === 'deny') && Math.floor(q * 12) % 4 < 2;
    FR(x, y, w, h, '#000');
    SR(x + 0.5, y + 0.5, w - 1, h - 1, c, 1.5);
    FR(x, y, w, h * 0.48, fill || inv ? c : A('a', 0.25));
    T(
      g.id,
      x + w / 2,
      y + h * 0.26,
      fB(g.id, w * 0.86, h * 0.36, 900),
      fill || inv ? '#000' : A('w'),
      'center',
      'middle'
    );
    T(en, x + w / 2, y + h * 0.75, fB(en, w * 0.86, h * 0.34, 900), c, 'center', 'middle');
  }
  function drawMoving(Lo, q) {
    const pg = planGeo(Lo.plan),
      { k, P, RC } = pg,
      st = stageAt(q),
      [snm, sjp, skc] = STG[st];
    /* the plan */
    {
      const [ax, ay, aw, ah] = Lo.plan;
      X.save();
      X.beginPath();
      X.rect(ax + 3, ay + 34, aw - 6, ah - 37);
      X.clip();
      // lockdown: the halls go red as the sweep passes
      const locked = q >= T_LOCK && !(fals && q >= T_END + 0.5 + SWEEP);
      if (locked) for (const r of HALLS) FR(...RC(...r), A('r', 0.16));
      // the sweep ring: out from the forced door, at the radius of the gate locking now
      const sweep = (t0, kc) => {
        const n = Math.floor((q - t0) * 12);
        if (n < 0 || n >= NG) return;
        const g = GATES[ord[n]],
          [cx, cy] = P(GATES[tgt].u, GATES[tgt].v),
          [gx, gy] = P(g.u, g.v),
          r = Math.max(k * 0.4, Math.hypot(gx - cx, gy - cy));
        X.strokeStyle = A(kc, 0.85);
        X.lineWidth = Math.max(2, k * 0.06);
        X.beginPath();
        X.arc(cx, cy, r, 0, Math.PI * 2);
        X.stroke();
        X.strokeStyle = A(kc, 0.35);
        X.lineWidth = 1;
        X.beginPath();
        X.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
        X.stroke();
      };
      sweep(T_LOCK, 'r');
      if (fals) sweep(T_END + 0.5, 'g');
      for (let i = 0; i < NG; i++) gate(i, gateAt(i, q), q, pg);
      // callouts at the refused door: INVALID CREDENTIAL ×n, then DOOR FORCED
      if (q >= T_DENY && q < T_LOCK + 1.2 && !(fals && q >= T_END)) {
        const g = GATES[tgt],
          [x, y, w, h] = tagBox(g, pg),
          forced = q >= T_FORCE,
          n = Math.min(ND, Math.floor((q - T_DENY) / DG) + 1),
          l1 = forced ? 'DOOR FORCED' : 'INVALID CREDENTIAL',
          l2 = forced ? '強制開放' : `認証失敗 ×${n}`,
          kc = forced ? 'r' : 'b',
          fs = Math.min(k * 0.26, 22),
          bw = Math.max(MW(l1, FB(fs, 900)), MW(l2, FM(fs))) + fs * 1.2,
          bh = fs * 2.7,
          [du] = pg.D(g.dir),
          bx = clamp(du < 0 ? x : du > 0 ? x + w - bw : x + w / 2 - bw / 2, ax + 6, ax + aw - bw - 6),
          by = y - bh - 6 < ay + 40 ? y + h + 6 : y - bh - 6,
          on = !forced || Math.floor((q - T_FORCE) * 12) % 4 < 2 || q >= T_LOCK;
        FR(bx, by, bw, bh, on ? A(kc) : '#000');
        SR(bx, by, bw, bh, A(kc), 2);
        T(l1, bx + bw / 2, by + bh * 0.33, FB(fs, 900), on ? '#000' : A(kc), 'center', 'middle');
        T(l2, bx + bw / 2, by + bh * 0.72, FM(fs), on ? '#000' : A(kc), 'center', 'middle');
      }
      X.restore();
      // the end word cuts in across the plan: a boxed plate, three flashes on twos (2 Hz), then held
      if (q >= T_END && strobe(q - T_END, 12, [3, 3, 3, 3, 3])) {
        const [px, py, pw, ph] = pg.area,
          bw = pw * 0.9,
          bh = Math.min(ph * 0.3, bw * 0.42),
          bx = px + (pw - bw) / 2,
          by = py + (ph - bh) / 2,
          c = A(skc),
          en = fals ? 'FALSE TRIGGER' : 'LEVEL SECURED',
          jp = sjp,
          sub = fals ? 'LOCKDOWN RELEASED // 封鎖解除' : `ALL ${NG} GATES LOCKED // 全ゲート施錠`;
        FR(bx, by, bw, bh, '#000');
        SR(bx, by, bw, bh, c, 3);
        SR(bx + 8, by + 8, bw - 16, bh - 16, c, 1.5);
        TI(jp, bx + bw / 2, by + bh * 0.3, fM(jp, bw * 0.7, bh * 0.34), c, 'center', 'middle');
        TI(en, bx + bw / 2, by + bh * 0.62, fB(en, bw * 0.84, bh * 0.26, 900, 0.86), c, 'center', 'middle', 0.86);
        T(sub, bx + bw / 2, by + bh * 0.85, fC(sub, bw * 0.7, bh * 0.1), c, 'center', 'middle');
      }
    }
    /* the counters */
    {
      const cp = colParts(Lo.col, Lo.cv),
        off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
        frozen = q >= T_LOCK && !(fals && q >= T_END),
        vals = [
          [pad(persAt(frozen ? T_LOCK : q), 3), frozen ? A('r') : A('w')],
          [pad(G0 + countAt(GR, q), 4), A('g')],
          [pad(D0 + countAt(DN, q), 3), A('r')],
        ];
      vals.forEach(([s, c], i) => {
        const [x, y, w, h] = cp.cells[i],
          hh = headH(h),
          n = s.length,
          dh = Math.min((h - hh) * 0.62, (w - 20) / (n * 0.66 - 0.14));
        // a new denial inverts its cell for two drawings
        const last = i === 2 ? DN.filter(r => r.t <= q).pop() : null,
          inv = last && q - last.t < 2 / 12;
        if (inv) FR(x + 3, y + hh + 3, w - 6, h - hh - 6, c);
        seven(s, x + w / 2, y + hh + (h - hh - dh) / 2, dh, inv ? '#000' : c, inv ? 'rgba(0,0,0,0)' : off, 'center');
        if (i === 0 && frozen && w > 120)
          T('FROZEN', x + w - 6, y + h - 6, FB(Math.min(13, h * 0.1), 900), A('r'), 'right', 'alphabetic');
      });
      // the alert level: the big digit and the ladder
      const [x, y, w, h] = cp.cells[3],
        hh = headH(h),
        lv = alertAt(q),
        c = A(lvK(lv)),
        L = ladder(cp.cells[3], cp.vert);
      if (cp.vert) {
        const dh = Math.min(90, (h - hh) * 0.3);
        seven(String(lv), x + 14, y + hh + 10, dh, c, off, 'left');
        T(
          LVN[lv - 1][0],
          x + w - 10,
          y + hh + 10 + dh * 0.36,
          fB(LVN[lv - 1][0], w - dh * 0.6 - 34, 20, 900),
          c,
          'right',
          'middle'
        );
        T(
          LVN[lv - 1][1],
          x + w - 10,
          y + hh + 10 + dh * 0.78,
          fM(LVN[lv - 1][1], w - dh * 0.6 - 34, 22),
          c,
          'right',
          'middle'
        );
      } else {
        const dh = Math.min((h - hh) * 0.5, 60);
        seven(String(lv), x + 10, y + hh + 6, dh, c, off, 'left');
        T(
          LVN[lv - 1][0],
          x + w - 8,
          y + hh + 6 + dh * 0.5,
          fB(LVN[lv - 1][0], w - dh * 0.6 - 30, 18, 900),
          c,
          'right',
          'middle'
        );
      }
      L.forEach(([lx, ly, lw, lh], n) => {
        const on = n < lv,
          kc = lvK(n + 1),
          top = n === lv - 1;
        if (on) FR(lx + 3, ly + 3, lw - 6, lh - 6, A(kc, top ? 1 : 0.55));
        if (cp.vert) {
          const f = FB(Math.min(lh * 0.42, 15), 900);
          T(`${n + 1}`, lx + 10, ly + lh / 2, f, on ? '#000' : A(kc, 0.6), 'left', 'middle');
          T(LVN[n][0], lx + lw - 10, ly + lh / 2, f, on ? '#000' : A(kc, 0.6), 'right', 'middle');
        }
      });
    }
    /* the plate: the clock and the status row (a new stage comes in with one blank drawing and its row inverted
       for the next two; the alarm stages swap filled ↔ outline at 2 a second; the end flashes three times) */
    {
      const pp = plateParts(Lo.plate),
        [tx, ty, tw, th] = pp.title,
        cw = Math.min(tw * 0.34, 210),
        dh = Math.min(th * 0.5, (cw - 20) / 5.6);
      seven(clock(q), tx + tw - cw / 2, ty + th * 0.36, dh, A('w'), 'rgba(0,0,0,0)', 'center');
      const [sx, sy, sw, sh] = pp.status,
        lw = Math.min(tw * 0.18, 118),
        t0 = stT[st],
        d = Math.floor((q - t0) * 12),
        fresh = st && d < 1,
        alarm = st === 2 || st === 3,
        inv =
          st &&
          (d < 3 ||
            (alarm && Math.floor((q - t0) * 4) % 2 === 0) ||
            (st >= 4 && strobe(q - t0, 12, [3, 3, 3, 3, 3, 3], false))),
        ex = sx + lw + 14,
        ew = sw - lw - 14,
        col = A(skc);
      if (inv && !fresh) FR(ex - 6, sy, ew + 6, sh - 3, col);
      if (!fresh) {
        const c = inv ? '#000' : col,
          tag = `${pad(Math.min(st, 4) + 1)}/05`,
          tf = FB(Math.min(15, sh * 0.26), 800),
          tgw = MW(tag, tf) + 12,
          fs = fit(snm, z => FB(z, 900), (ew - tgw) * 0.64, sh * 0.6, 0.84),
          tw2 = MW(snm, FB(fs, 900)) * 0.84,
          jw = ew - tgw - tw2 - 30;
        T(snm, ex, sy + sh * 0.5, FB(fs, 900), c, 'left', 'middle', 0.84);
        if (jw > 30) TS(sjp, ex + tw2 + 14, sy + sh * 0.52, fM(sjp, jw, sh * 0.44), c, 0.8, 'left', 'middle');
        T(tag, sx + sw - 6, sy + sh - 9, tf, c, 'right', 'alphabetic');
      }
    }
    /* the log: rows on twos, the newest pushing the list up in three drawings */
    {
      const lg = logGeo(Lo.log, Lo.port),
        [wx, wy, ww, wh] = lg.win,
        shown = [];
      for (const r of rows) {
        if (r.t > q) break;
        shown.push(r);
      }
      const nw = shown.length ? shown[shown.length - 1] : null,
        d = nw ? Math.floor((q - nw.t) * 12) : 9,
        shift = (lg.rh * Math.max(0, 2 - d)) / 3,
        vis = shown.slice(-lg.n),
        f = FT(lg.fs),
        fb = FB(lg.fs * 0.92, 900),
        cols = lg.cols,
        // a note's font, shrunk to fit what is left of the row
        nf = (s, x0, bold) =>
          bold
            ? FB(
                Math.min(
                  lg.fs * 0.92,
                  fit(s, z => FB(z, 900), wx + ww - 16 - x0, 99)
                ),
                900
              )
            : FC(
                Math.min(
                  lg.fs,
                  fit(s, z => FC(z, 700), wx + ww - 16 - x0, 99)
                ),
                700
              );
      X.save();
      X.beginPath();
      X.rect(wx, wy, ww, wh);
      X.clip();
      vis.forEach((r, j) => {
        const y = wy + wh - (vis.length - j) * lg.rh + shift,
          yc = y + lg.rh / 2 + 1,
          isNew = r === nw && d < 2,
          old = vis.length - j > 9 ? 0.55 : 1;
        if (y + lg.rh < wy) return;
        if (r.res === 'FORCED') {
          const on = q - r.t > 1.25 || Math.floor((q - r.t) * 4) % 2 === 0;
          FR(wx, y + 2, ww, lg.rh - 3, on ? A('r') : A('r', 0.25));
          const c = on ? '#000' : A('r');
          T(clock(r.t), cols[0], yc, f, c, 'left', 'middle');
          T(GATES[r.g].id, cols[1], yc, fb, c, 'left', 'middle');
          T(r.id, cols[2], yc, f, c, 'left', 'middle');
          T('—', cols[3], yc, f, c, 'left', 'middle');
          T('FORCED', cols[4], yc, fb, c, 'left', 'middle');
          T(r.note, cols[5], yc, nf(r.note, cols[5], true), c, 'left', 'middle');
          return;
        }
        if (r.res === 'SYS') {
          if (isNew) FR(wx, y + 2, ww, lg.rh - 3, A('a', 0.3));
          T(clock(r.t), cols[0], yc, f, A('a'), 'left', 'middle');
          T('▶ SYS', cols[1], yc, fb, A('a'), 'left', 'middle');
          T(r.note, cols[2], yc, nf(r.note, cols[2], true), A('b'), 'left', 'middle');
          return;
        }
        const den = r.res === 'DENIED';
        if (isNew) FR(wx, y + 2, ww, lg.rh - 3, A(den ? 'r' : 'a', den ? 0.35 : 0.2));
        T(clock(r.t), cols[0], yc, f, A('a', 0.85 * old), 'left', 'middle');
        T(GATES[r.g].id, cols[1], yc, fb, A('w', old), 'left', 'middle');
        T(r.id, cols[2], yc, f, A(den && r.g === tgt ? 'b' : 'w', old), 'left', 'middle');
        T(`LV${r.lv}`, cols[3], yc, f, A('a', old), 'left', 'middle');
        if (den) {
          const cw = MW('DENIED', fb) + 12;
          FR(cols[4] - 4, y + 4, cw, lg.rh - 7, A('r', old));
          T('DENIED', cols[4] + 2, yc, fb, '#000', 'left', 'middle');
          T(r.note, cols[5], yc, nf(r.note, cols[5]), A('r', old), 'left', 'middle');
        } else {
          T('GRANTED', cols[4], yc, fb, A('g', old), 'left', 'middle');
          T(r.note, cols[5], yc, nf(r.note, cols[5]), A('a', 0.8 * old), 'left', 'middle');
        }
      });
      X.restore();
      // the newest row's cursor
      if (nw && Math.floor(q * 12) % 6 < 4) {
        const y = wy + wh - lg.rh + shift;
        FR(wx + ww - 10, y + lg.rh * 0.3, 6, lg.rh * 0.4, A('w'));
      }
      // the count of rows today, in the header
      const [lx, ly, lw] = Lo.log,
        jw = MW('入退室記録', fM('入退室記録', lw * 0.3, 34 * 0.66)),
        rd = `${pad(G0 + D0 + countAt(GR, q) + countAt(DN, q), 5)} READS TODAY`;
      T(rd, lx + lw - jw - 24, ly + lg.hb / 2 + 1, fB(rd, lw * 0.24, 15, 800), '#000', 'right', 'middle');
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = quant(lt, 12);
      once('in', true, () => sfx('stat'));
      // each row as it arrives: a counter step for a grant, the buzzer for a refusal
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
