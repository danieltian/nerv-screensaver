import { X } from '../core/canvas.js';
import { A } from '../core/era.js';
import { chance, flip, mkOnce, pad, pick, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* ---------- the floor plan, in a 10 × 12 grid (as the original) ---------- */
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
const HALLS = [
    [4.2, 0.2, 5.8, 9.4],
    [0.2, 4.6, 9.8, 5.8],
    [3.2, 9.4, 6.8, 10.6],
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
const LVN = [
  ['NORMAL', '平常'],
  ['CAUTION', '注意'],
  ['ALERT', '警戒'],
  ['BREACH', '侵入'],
  ['LOCKDOWN', '封鎖'],
];
const lvK = n => (n <= 1 ? 'g' : n <= 3 ? 'b' : 'r');

/* a short portrait or narrow landscape screen: the layout drawn at its least size (900 × H0, or 1200 × 900) and
   scaled down to fit, centred on the black */
function fitStage({ w, h, port }, H0) {
  const s = port ? Math.min(1, h / H0) : Math.min(1, w / 1200);
  if (s < 1) {
    if (port) {
      X.translate((w - w * s) / 2, 0);
      h = H0;
    } else {
      X.translate(0, (h - h * s) / 2);
      w = 1200;
    }
    X.scale(s, s);
  }
  return { w, h, port };
}

/* Access control, NERV version: the PASSWORD prompt (72833) and the LOST card (89841). The left of the screen is a
   black terminal: one word and a cursor, BADGE ▮; at each read the badge's number types itself in on twos, the gate
   and its clearance above it, the answer under it (ACCESS GRANTED, green). A refusal cuts in as a LOST-style card:
   a red slab with DENIED giant in black across it, flashing on its first frames; the forced door is a FORCED card
   swapping red and black; the end a SECURED card (red) or a RELEASED card (green, the false trigger), flashing three
   times and held.
   - the level's floor plan on the right as one thin line drawing (rooms, the spine, the cross corridor, the
     checkpoint, the lobby), each gate a small square: outlined when secure, green open, red when refused, forced or
     locked. The lockdown sweeps out from the forced door behind a thin red ring, one gate a drawing, and the
     corridors turn red; on a false trigger a green ring unlocks them the same way;
   - the alert level boxed at the top right, the head count big at the foot (frozen by the lockdown), the granted and
     denied counts beside it, the stage boxed under the terminal.
   Same level, gates, log, timeline, variants (?v=secured|false) and sounds as the original (access.js). */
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

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port) {
      const pw = Math.min(500, w * 0.33),
        k = Math.min(pw / 10, 640 / 12),
        px = w - 60 - 10 * k;
      return {
        plan: [px, 170, k],
        term: [60, 200, px - 120, 450],
        title: [60, 44],
        alert: [w - 60, 40],
        stage: [60, 686],
        pers: [60, 868],
        cnt: [330, 868],
      };
    }
    const k = Math.max(16, Math.min((w - 140) / 10, (h - 1030) / 12)),
      px = (w - 10 * k) / 2;
    return {
      plan: [px, 750, k],
      term: [40, 260, w - 80, 370],
      title: [50, 50],
      alert: [w - 50, 150],
      stage: [50, 652],
      pers: [50, h - 70],
      cnt: [340, h - 70],
    };
  }

  // a LOST-style card: a slab of colour k with the word giant in black across it, a line under it
  function card(r, word, sub, k) {
    const [x, y, w, h] = r,
      f = FB(100 / 0.72, 900),
      cz = Math.min(h * 0.5, (100 * (w * 0.88)) / (MW(word, f) * 0.62));
    FR(x, y, w, h, A(k));
    big(word, x + w / 2, y + h * 0.5 + cz * 0.42, cz, '#000', 'center', 0.62);
    T(sub, x + w / 2, y + h * 0.84, FM(Math.min(34, h * 0.08)), '#000', 'center', 'middle');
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

      const { w, h, port } = fitStage(stage(), 1600),
        G = lay(w, h, port),
        O = A('a'),
        st = stageAt(q);

      // the plan: one thin line drawing; the corridors red under the lockdown
      {
        const [px, py, k] = G.plan,
          P = (u, v) => [px + u * k, py + v * k],
          R = ([x0, y0, x1, y1]) => X.rect(px + x0 * k, py + y0 * k, (x1 - x0) * k, (y1 - y0) * k),
          sealed = q >= T_LOCK && !(fals && q >= T_END + 0.5 + SWEEP);
        pen(A('a', 0.85), 1.5);
        X.beginPath();
        ROOMS.forEach(r => R(r));
        R(LOBBY);
        LIFTS.forEach(R);
        CORES.forEach(([x0, y0, x1, y1]) => {
          R([x0, y0, x1, y1]);
          X.moveTo(...P(x0, y0));
          X.lineTo(...P(x1, y1));
          X.moveTo(...P(x1, y0));
          X.lineTo(...P(x0, y1));
        });
        X.stroke();
        pen(sealed ? A('r') : A('a', 0.85), sealed ? 2.5 : 1.5);
        X.beginPath();
        HALLS.forEach(R);
        X.stroke();
        // the ring: out from the forced door as the gates lock (red), or unlock (green)
        const ring = (t0, k2) => {
          const f = (lt - t0) / SWEEP;
          if (f < 0 || f > 1.15) return;
          const [cx, cy] = P(GATES[tgt].u, GATES[tgt].v);
          X.save();
          X.beginPath();
          X.rect(px, py, 10 * k, 12 * k);
          X.clip();
          pen(A(k2), 2);
          X.beginPath();
          X.arc(cx, cy, f * 13 * k, 0, Math.PI * 2);
          X.stroke();
          X.restore();
        };
        ring(T_LOCK, 'r');
        if (fals) ring(T_END + 0.5, 'g');
        // the gates
        const gs = Math.max(9, k * 0.34);
        GATES.forEach((g, i) => {
          const s = gateAt(i, q),
            [x, y] = P(g.u, g.v);
          if (s === 'sec') {
            FR(x - gs / 2, y - gs / 2, gs, gs, '#000');
            SR(x - gs / 2, y - gs / 2, gs, gs, O, 2);
          } else if (s === 'open') FR(x - gs / 2, y - gs / 2, gs, gs, A('g'));
          else if (s === 'lock') FR(x - gs / 2, y - gs / 2, gs, gs, A('r'));
          else if (flip(lt, 6)) FR(x - gs / 2, y - gs / 2, gs, gs, A('r'));
          else {
            FR(x - gs / 2, y - gs / 2, gs, gs, '#000');
            SR(x - gs / 2, y - gs / 2, gs, gs, A('r'), 2);
          }
        });
        // the refused door, named
        if (q >= T_DENY) {
          const g = GATES[tgt],
            [x, y] = P(g.u, g.v),
            rn = roomName(g.room),
            right = g.dir[0] < 0,
            lx = right ? x + k * 0.9 : x - k * 0.9;
          pen(A('r'), 1.5);
          X.beginPath();
          X.moveTo(x, y);
          X.lineTo(lx, y - k * 0.9);
          X.stroke();
          lbox(
            `${g.id} ${rn[0]}`,
            lx,
            y - k * 0.9 - 30,
            20,
            'r',
            q >= T_FORCE && q < T_LOCK,
            right ? 'left' : 'right',
            '#000'
          );
        }
        T(`LEVEL B${lvl} // ZONE ${zone}   平面図`, px, py - 14, FC(18, 700), O);
        T(`${NG} GATES`, px + 10 * k, py - 14, FC(18, 700), O, 'right');
      }

      // the terminal: the prompt, or a card over it
      {
        const [tx, ty, tw, th] = G.term,
          cx = tx + tw / 2,
          cy = ty + th / 2;
        // the read under way: the last badge read
        let r = null;
        for (const e of READS) if (e.t <= lt) r = e;
        const card0 = (() => {
          if (lt >= T_END) {
            const s = lt - T_END;
            if (!strobe(s, 12, [1, 1, 1, 1, 1, 1])) return 'blank';
            return fals
              ? ['RELEASED', '誤検知 解除   FALSE TRIGGER', 'g']
              : ['SECURED', '区画封鎖   LEVEL SECURED', 'r'];
          }
          if (lt >= T_FORCE && lt < T_LOCK)
            return flip(lt - T_FORCE, 6) ? ['FORCED', `${GATES[tgt].id}  強制開放   DOOR FORCED`, 'r'] : 'black';
          if (r && r.res === 'DENIED') {
            const u = lt - r.t - 0.22;
            if (u >= 0 && u < 0.5 && strobe(u, 24, [1, 1, 1, 1, 1, 1, 99]))
              return ['DENIED', '認証失敗   ACCESS DENIED', 'r'];
          }
          return null;
        })();
        if (card0 === 'black') {
          SR(tx, ty, tw, th, A('r'), 3);
          big('FORCED', cx, cy + 60, Math.min(th * 0.3, 150), A('r'), 'center', 0.62);
        } else if (card0 === 'blank') {
          // the end card's off cels: the terminal black
        } else if (card0) card([tx, ty, tw, th], card0[0], card0[1], card0[2]);
        else {
          const pf = FB(port ? 52 : 64, 700),
            id = r ? r.id : '',
            u = r ? lt - r.t : 9,
            n = r ? Math.min(id.length, Math.floor(u * 24) * 2) : 0,
            full = 'BADGE ' + (r ? id : '0000-0000'),
            fw = MW(full, pf),
            x0 = cx - fw / 2,
            s = 'BADGE ' + id.slice(0, n),
            sw = MW(s, pf),
            locked = q >= T_LOCK && !(fals && q >= T_END + 0.5);
          T(s, x0, cy + 20, pf, O);
          if (flip(lt, 3) || n < id.length) FR(x0 + sw + 10, cy - 30, port ? 20 : 24, port ? 54 : 64, O);
          if (r) {
            const g = GATES[r.g];
            T(`GATE ${g.id}   //   CLEARANCE ${g.req}   //   ${clock(r.t)}`, x0, cy - 64, FC(22, 700), O);
            if (n >= id.length) {
              const ok = r.res === 'GRANTED',
                nDen = DN.filter(e => e.t <= lt && e.note === 'INVALID CREDENTIAL').length,
                msg = ok
                  ? `ACCESS GRANTED   ${r.dir ? 'TURNSTILE ' + r.dir : 'DOOR RELEASED'}`
                  : `ACCESS DENIED   ${r.note}${r.note === 'INVALID CREDENTIAL' ? '   ×' + nDen : ''}`;
              T(msg, x0, cy + 74, FB(port ? 24 : 28, 900), A(ok ? 'g' : 'r'), 'left', 'alphabetic', 0.85);
            }
          }
          if (locked) T('TERMINAL LOCKED   端末封鎖', x0, cy + 120, FC(22, 700), A('r'));
        }
      }

      // the title, the alert level, the stage
      cap('ACCESS CONTROL', `入退室管理   LEVEL B${lvl} // ZONE ${zone} // ${clock(lt)}`, G.title[0], G.title[1], 30);
      {
        const n = alertAt(q),
          [ax, ay] = G.alert,
          k = lvK(n),
          bw = lbox(`ALERT ${n}  ${LVN[n - 1][0]}`, ax, ay, 30, k, n >= 4 && (n === 5 || flip(lt, 4)), 'right', '#000');
        T(`警戒度  ${LVN[n - 1][1]}`, ax - bw, ay + 70, FM(24), A(k), 'left');
      }
      {
        const [jp, en, k] = [STG[st][1], STG[st][0], STG[st][2]],
          since = q - stT[st],
          fill = st > 0 && (since > 1.2 ? st >= 3 : flip(since, 5)),
          [sx, sy] = G.stage,
          bw = lbox(en, sx, sy, port ? 30 : 34, k, fill, 'left', '#000');
        T(jp, sx + bw + 16, sy + (port ? 22 : 25), FM(port ? 26 : 30), A(k), 'left', 'middle');
      }
      // the head count, and the reads
      {
        const frozen = q >= T_LOCK && !(fals && q >= T_END + 0.5),
          [x, y] = G.pers,
          k = frozen ? 'r' : 'a';
        T('PERSONNEL ON LEVEL  在室人数', x, y - 92, FC(20, 700), A(k));
        T(pad(persAt(q), 3), x, y, FB(80 / 0.72, 900), A(frozen ? 'r' : 'b'));
        const [cx, cy] = G.cnt;
        T(
          `GRANTED  許可   ${pad(G0 + countAt(GR, q), 4)}`,
          cx,
          cy - 40,
          FB(26, 900),
          A('g'),
          'left',
          'alphabetic',
          0.85
        );
        T(`DENIED  拒否   ${pad(D0 + countAt(DN, q), 4)}`, cx, cy, FB(26, 900), A('r'), 'left', 'alphabetic', 0.85);
      }
      X.restore();
    },
  });
});
