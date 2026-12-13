import { X } from '../core/canvas.js';
import { chance, flip, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI } from '../core/type.js';
import { FR, flickered, mbox, stripes } from '../core/draw.js';
import { pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  NB = 8,
  NC = 40,
  UNITS = [
    ['MELCHIOR', '1', 'メルキオール'],
    ['BALTHASAR', '2', 'バルタザール'],
    ['CASPER', '3', 'カスパー'],
  ],
  CHK = [
    ['CPU', '演算装置'],
    ['BUS', '母線'],
    ['CACHE', '緩衝記憶'],
    ['I/O', '入出力'],
    ['CLOCK', '同期信号'],
    ['POWER', '電源'],
  ],
  MARCH = [
    { d: 0, r: null, w: 0, ops: 'WRITE 0', n: 1 },
    { d: 1, r: 0, w: 1, ops: 'READ 0 / WRITE 1', n: 2 },
    { d: 1, r: 1, w: 0, ops: 'READ 1 / WRITE 0', n: 2 },
    { d: -1, r: 0, w: 1, ops: 'READ 0 / WRITE 1', n: 2 },
    { d: -1, r: 1, w: 0, ops: 'READ 1 / WRITE 0', n: 2 },
    { d: 0, r: 0, w: null, ops: 'READ 0', n: 1 },
  ];
function mkSweep(p, k, t0, S) {
  const n = Array.from({ length: S }, (_, i) => Math.round(((i + 1) * NC) / S)),
    st = [];
  for (let q = 0, i = 0; q < NC; q++) {
    while (n[i] <= q) i++;
    st.push(i);
  }
  return { p, k, t0, S, n, st, d: MARCH[k].d, t1: t0 + S / 12 };
}
const at = (sw, q) => (sw.d < 0 ? NC - 1 - q : q);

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

/* MAGI self-diagnostic, NERV version: the MAGI shot (5747 / 119694). The three MAGI are flat slabs around the hub
   (BALTHASAR·2 above, CASPER·3 and MELCHIOR·1 below, orange bars to MAGI in the middle), filled orange while a check
   runs on them, white for one cel at each pass, green once they pass, red when one fails (hatched under 切断 when it
   is taken off-line); giant 自己診断 in Mincho at the top left over teal rules, and the code block under it (CODE,
   FILE, EXTENTION, EX_MODE, PRIORITY) as the shot has it. The fault is a boxed code under the block (the bank, the
   fault kind, the bit errors), then the map-out, then the unit's failure.
   The memory under the slabs as a flat wall of cells, 8 banks × 40 addresses, the march sweeping it column by
   column on twos (the step's words over it: M2 ⇑ READ 1 / WRITE 0); the faulty bank's cells flash red, it is hatched
   out, the re-run turns the rest green. The status boxed at the foot (POWER-ON SELF TEST … 自己診断完了 ALL SYSTEMS
   NOMINAL or 2 OF 3 OPERATIONAL), swapping solid and outline at 2.5 Hz at each change.
   Same POST, march, fault, timeline, variants (?v=offline|nominal) and sounds as the original (selftest.js). */
EVN('selftest', { tv: 1.2, eoe: 1.2, rb: 1.2 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    off = pin === 'offline' || (pin !== 'nominal' && chance(0.35)),
    fb = ri(1, NB - 2),
    kind = pick(['SA0', 'SA0', 'SA1', 'TF']),
    ke = { SA1: 1, SA0: 2, TF: 3 }[kind],
    KN = { SA0: 'STUCK-AT-0', SA1: 'STUCK-AT-1', TF: 'TRANSITION FAULT' }[kind],
    xp = kind === 'SA0' ? 1 : 0,
    prog = pad(ri(2, 19)),
    fc = new Map(),
    fu = off ? ri(0, 2) : -1,
    fk = off ? pick([2, 3]) : -1,
    UN = u => `${UNITS[u][0]}-${UNITS[u][1]}`,
    cap0 = NB * 256,
    cap1 = (NB - 1) * 256;
  {
    const n = ri(4, 7),
      c0 = ri(3, NC - n - 3);
    for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || chance(0.8)) fc.set(c0 + i, ri(1, 4));
    for (let i = ri(1, 2); i > 0; i--) fc.set(ri(0, NC - 1), ri(1, 3));
  }
  const g0 = new Uint8Array(NB * NC).map(() => (chance(0.5) ? 1 : 0));
  for (const c of fc.keys()) g0[fb * NC + c] = kind === 'SA1' ? 1 : 0;
  const wr = (b, c, old, w) => {
    if (b !== fb || !fc.has(c)) return w;
    if (kind === 'SA0') return 0;
    if (kind === 'SA1') return 1;
    return old === 1 && w === 0 ? 1 : w;
  };
  const vals = UNITS.map(() => [
      `${ri(1180, 1320)} MIPS`,
      'PARITY 00',
      `HIT ${rr(97.2, 99.7).toFixed(1)}%`,
      'CH 16/16',
      `SKEW ${rr(0.008, 0.04).toFixed(3)}`,
      `${rr(47.6, 48.4).toFixed(1)} V`,
    ]),
    fval = fk === 2 ? `HIT ${rr(31, 58).toFixed(1)}%` : `CH ${pad(ri(7, 12))}/16`;

  /* ---------- the schedule (as the original) ---------- */
  const ev = UNITS.map(() => CHK.map(() => [])),
    U = UNITS.map(() => ({}));
  let tM = 0;
  UNITS.forEach((_, u) => {
    let t = 14 * AF + u * ri(1, 2) * 2 * AF;
    U[u].t0 = t;
    for (const k of [0, 1, 4, 5]) {
      ev[u][k].push([t, 'T']);
      t += ri(2, 3) * 2 * AF;
      ev[u][k].push([t, 'K']);
      t += 2 * AF;
    }
    U[u].pe = t;
    tM = Math.max(tM, t);
  });
  tM += 2 * AF;
  const sweeps = [];
  let t = tM;
  for (let k = 0; k <= ke; k++) {
    sweeps.push(mkSweep(1, k, t, 7));
    t += 16 * AF;
  }
  const tH = t,
    tMap = tH + 20 * AF,
    tMapE = tMap + 16 * AF,
    tR = tMap + 22 * AF;
  t = tR;
  for (let k = 0; k < 6; k++) {
    sweeps.push(mkSweep(2, k, t, 4));
    t += 10 * AF;
  }
  const tS = t + 2 * AF,
    swE = sweeps[ke],
    swV = sweeps[sweeps.length - 1],
    eT = new Map([...fc.keys()].map(c => [c, swE.t0 + swE.st[at(swE, c)] / 12])),
    tE1 = Math.min(...eT.values()),
    bits = [...fc.values()].reduce((a, b) => a + b, 0),
    c1 = [...eT].sort((p, q) => p[1] - q[1])[0][0],
    tMapC = c => tMap + Math.floor((c * 8) / NC) * 2 * AF;
  let tF1 = 1e9,
    tOff = 1e9,
    tEnd = 0;
  UNITS.forEach((_, u) => {
    let t = tS + u * ri(0, 2) * 2 * AF,
      skip = false;
    U[u].ss = t;
    for (const k of [2, 3]) {
      if (skip) {
        ev[u][k].push([t, 'S']);
        continue;
      }
      ev[u][k].push([t, 'T']);
      t += ri(2, 3) * 2 * AF;
      if (u === fu && k === fk) {
        ev[u][k].push([t, 'F']);
        tF1 = t;
        t += 12 * AF;
        ev[u][k].push([t, 'R']);
        t += 6 * AF;
        ev[u][k].push([t, 'F']);
        t += 10 * AF;
        tOff = t;
        skip = true;
        continue;
      }
      ev[u][k].push([t, 'K']);
      t += 2 * AF;
    }
    U[u].se = t;
    tEnd = Math.max(tEnd, t);
  });
  tEnd += 6 * AF;
  const dur = tEnd + 2.4,
    PH = [
      [0, 'post'],
      [tM, 'march'],
      [tH, 'fault'],
      [tMap, 'map'],
      [tR, 'retest'],
      [tS, 'sub'],
      ...(off
        ? [
            [tF1, 'subfail'],
            [tOff, 'offline'],
          ]
        : []),
      [tEnd, 'done'],
    ];
  function phase(t) {
    let i = 0;
    while (i < PH.length - 1 && t >= PH[i + 1][0]) i++;
    return { i, t0: PH[i][0], id: PH[i][1] };
  }

  /* ---------- state at a time (as the original) ---------- */
  function mem(t) {
    const v = g0.slice();
    let cur = null,
      last = null,
      ops = 0;
    for (const sw of sweeps) {
      if (t < sw.t0) break;
      const i = Math.floor((t - sw.t0) * 12 + 1e-6),
        done = i >= sw.S ? NC : sw.n[i],
        el = MARCH[sw.k];
      ops += done * el.n * (sw.p === 2 ? NB - 1 : NB);
      if (el.w !== null)
        for (let q = 0; q < done; q++) {
          const c = at(sw, q);
          for (let b = 0; b < NB; b++) {
            if (sw.p === 2 && b === fb) continue;
            const j = b * NC + c;
            v[j] = wr(b, c, v[j], el.w);
          }
        }
      last = { sw, i: Math.min(i, sw.S - 1), lo: i >= sw.S ? NC : i ? sw.n[i - 1] : 0, hi: done };
      if (i < sw.S) cur = last;
    }
    return { v, cur, last, ops };
  }
  const head = (cu, c) => {
    const q = at(cu.sw, c);
    return q >= Math.max(cu.lo, cu.hi - 3) && q < cu.hi;
  };
  function cellCh(b, c, t, m) {
    if (b === fb) {
      if (t >= tMapC(c)) return 'x';
      if (fc.has(c) && t >= eT.get(c)) return flip(t - eT.get(c), 12) ? 'E' : 'e';
    }
    const cu = m.cur;
    if (cu && !(cu.sw.p === 2 && b === fb) && head(cu, c)) return 'w';
    if (b !== fb && t >= swV.t0 + swV.st[at(swV, c)] / 12) return 'g';
    return m.v[b * NC + c] ? '1' : '0';
  }
  function chk(u, k, t) {
    let s = 'P',
      te = 0;
    for (const [tt, v] of ev[u][k])
      if (tt <= t) {
        s = v;
        te = tt;
      }
    if (s === 'K' && t - te < AF) return 'W';
    if (s === 'T' || s === 'R') return flip(t - te, 12) ? s : s.toLowerCase();
    if (s === 'F') return flip(t - te, 8) ? 'F' : 'f';
    return s;
  }
  function unitF(u, t) {
    if (u === fu && t >= tOff) return 'off';
    if (u === fu && t >= tF1) return flip(t - tF1, 5) ? 'fault' : 'faulb';
    if (t < U[u].t0) return 'stby';
    if (t < U[u].pe) return 'post';
    if (t < U[u].ss) return 'ready';
    if (t < U[u].se) return 'test';
    return 'on';
  }
  const hex = v => v.toString(16).toUpperCase().padStart(4, '0'),
    adr = (c, b) => ((c * NB + b) * 0x20) & 0xffff;
  function wordsAt(t, ph, m) {
    switch (ph.id) {
      case 'post':
        return { tag: 'POST', txt: 'CPU · BUS · CLOCK · POWER', k: 'a' };
      case 'march':
      case 'retest': {
        const sw = m.last ? m.last.sw : sweeps[0],
          el = MARCH[sw.k],
          err = sw === swE && t >= tE1;
        return {
          tag: 'M' + sw.k,
          txt: `${el.d > 0 ? '⇑' : el.d < 0 ? '⇓' : '⇕'} ${el.ops}`,
          k: err ? 'r' : 'a',
          sub: `PASS ${sw.p} // ${sw.k + 1} OF 6 // MARCH C−`,
        };
      }
      case 'fault':
        return { tag: 'HALT', txt: `EXPECT ${xp} / READ ${1 - xp}`, k: 'r', sub: `BANK ${fb} // ${KN}` };
      case 'map':
        return { tag: 'MAP', txt: `MAP OUT // BANK ${fb}`, k: 'b', sub: `CAPACITY ${cap0} → ${cap1} KB` };
      case 'sub':
        return { tag: 'SUB', txt: 'CACHE · I/O', k: 'a', sub: 'UNIT CHECK // MAGI-1 · 2 · 3' };
      case 'subfail':
        return { tag: 'ERR', txt: `${UN(fu)} ${CHK[fk][0]} FAIL`, k: 'r', sub: 'RETRY // 1 OF 1' };
      case 'offline':
        return { tag: 'OFF', txt: `${UN(fu)} OFFLINE`, k: 'r', sub: '2 OF 3 OPERATIONAL' };
      default:
        return {
          tag: 'END',
          txt: off ? 'COMPLETE // DEGRADED' : 'COMPLETE // NOMINAL',
          k: off ? 'b' : 'g',
          sub: 'MARCH C− 10N VERIFIED',
        };
    }
  }
  function bandAt(t) {
    const ph = phase(t),
      u = t - ph.t0,
      done = ph.id === 'done',
      inv = done ? u > 1.2 || flip(u, 5) : ph.i > 0 && u < 1.2 && flip(u, 5),
      [jp, en, k, sub] = {
        post: ['起動時自己診断', 'POWER-ON SELF TEST', 'a', `ROUTINE ${prog} // MAGI-1 · 2 · 3`],
        march: ['記憶検査', 'MEMORY MARCH C−', 'a', `${NB} BANKS × ${NC} // ${cap0} KB`],
        fault: ['記憶障害', `MEMORY FAULT // BANK ${fb}`, 'r', `${KN} // ${pad(bits, 4)} BIT ERRORS`],
        map: ['切離', `BANK ${fb} MAPPED OUT`, 'b', `CAPACITY ${cap0} → ${cap1} KB`],
        retest: ['再検査', 'RETEST // PASS 2', 'a', `${NB - 1} OF ${NB} BANKS // ${cap1} KB`],
        sub: ['装置検査', 'CACHE · I/O CHECK', 'a', `ROUTINE ${prog} // 3 UNITS`],
        subfail: ['装置異常', off ? `${UN(fu)} ${CHK[fk][0]} FAIL` : '', 'r', 'RETRY // 1 OF 1'],
        offline: ['切断', off ? `${UN(fu)} OFFLINE` : '', 'r', '2 OF 3 OPERATIONAL'],
        done: [
          '自己診断完了',
          off ? '2 OF 3 OPERATIONAL' : 'ALL SYSTEMS NOMINAL',
          off ? 'b' : 'g',
          off ? `${UN(fu)} OFFLINE // BANK ${fb} MAPPED OUT` : `BANK ${fb} MAPPED OUT // ${cap1} KB`,
        ],
      }[ph.id];
    return { id: ph.id, jp, en, k, sub, inv };
  }

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port)
      return {
        kan: [56, 150, 116],
        code: [60, 250],
        fault: [60, 470],
        stat: [60, 868],
        magi: [610, 40, w - 670, 520],
        words: [610, 610],
        grid: [610, 646, w - 670, 150],
        read: [610, 850],
      };
    return {
      kan: [40, 210, 200],
      code: [44, 320],
      fault: [44, 560],
      stat: [44, h - 60],
      magi: [40, 680, w - 80, 600],
      words: [40, 1340],
      grid: [40, 1378, w - 80, 180],
      read: [40, 1620],
    };
  }
  // the slabs around the hub, flat, their inner corners cut toward it
  function slabs(x, y, w, h) {
    const hx = x + w / 2,
      hy = y + h * 0.6,
      bw = w * 0.36,
      by1 = y + h * 0.46,
      c = bw * 0.22,
      sy0 = y + h * 0.56;
    const B = [
        [hx - bw / 2, y],
        [hx + bw / 2, y],
        [hx + bw / 2, by1 - c],
        [hx + bw / 2 - c, by1],
        [hx - bw / 2 + c, by1],
        [hx - bw / 2, by1 - c],
      ],
      sw = w * 0.4,
      C = [
        [x, sy0],
        [x + sw - c, sy0],
        [x + sw, sy0 + c],
        [x + sw, y + h],
        [x, y + h],
      ],
      M = [
        [x + w - sw + c, sy0],
        [x + w, sy0],
        [x + w, y + h],
        [x + w - sw, y + h],
        [x + w - sw, sy0 + c],
      ];
    // the units' order is MELCHIOR, BALTHASAR, CASPER
    return {
      hub: [hx, hy],
      poly: [M, B, C],
      lab: [
        [x + w - sw / 2 + c / 3, sy0 + (y + h - sy0) * 0.42],
        [hx, y + (by1 - y) * 0.44],
        [x + sw / 2 - c / 3, sy0 + (y + h - sy0) * 0.42],
      ],
      sw: [sw, bw * 1.08, sw],
      ends: [
        [x + w - sw + c / 2, sy0 + c / 2],
        [hx, by1],
        [x + sw - c / 2, sy0 + c / 2],
      ],
    };
  }
  const path = pts => {
    X.beginPath();
    pts.forEach(([px, py], i) => (i ? X.lineTo(px, py) : X.moveTo(px, py)));
    X.closePath();
  };

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      UNITS.forEach((_, u) =>
        CHK.forEach((_, k) =>
          ev[u][k].forEach(([tt, s], j) =>
            once(`u${u}${k}${j}`, lt >= tt && s !== 'S', () =>
              s === 'K' ? chatS('tick') : s === 'F' ? sfx('ng') : chatS('relay')
            )
          )
        )
      );
      sweeps.forEach((sw, j) => once('s' + j, lt >= sw.t0, () => chatS('stepper')));
      for (const [c, tt] of eT) once('e' + c, lt >= tt, () => chatS('punch'));
      once('halt', lt >= tH, () => sfx('ng'));
      once('map', lt >= tMap, () => sfx('tape'));
      once('mapd', lt >= tMapE, () => sfx('lock'));
      if (off) once('off', lt >= tOff, () => sfx('lock'));
      once('end', lt >= tEnd, () => sfx('ok'));

      const { w, h, port } = fitStage(stage(), 1900),
        G = lay(w, h, port),
        O = A('a'),
        ph = phase(lt),
        m = mem(lt);

      // the giant title over its teal rules, the code block under it
      {
        const [kx, ky, kz] = G.kan,
          f = FM(kz, 900);
        TI('自己診断', kx, ky, f, O, 'left', 'alphabetic');
        const kw = MW('自己診断', f);
        FR(kx, ky + 18, kw, 2.5, A('g'));
        FR(kx, ky + 26, kw, 2.5, A('g'));
        if (ph.id === 'done') {
          const on = lt - tEnd > 1.2 || flip(lt - tEnd, 5),
            bz = kz * 0.42,
            bw = MW('完了', FM(bz, 900)) + bz * 0.6,
            bx = port ? kx + kw - bw : kx + kw + 18,
            by = port ? ky + 44 : ky - bz * 1.3;
          if (on) {
            FR(bx, by, bw, bz * 1.4, A(off ? 'b' : 'g'));
            T('完了', bx + bz * 0.3, by + bz * 0.72, FM(bz, 900), '#000', 'left', 'middle');
          }
        }
        const [cx, cy] = G.code,
          mapped = lt >= tMap;
        TI(`CODE : 2${prog}`, cx, cy + 40, FB(56 / 0.72, 900), O, 'left', 'alphabetic', 0.9);
        const lf = FT(port ? 26 : 24);
        [
          'FILE : MAGI_SYS',
          `EXTENTION : ${mapped ? cap1 : cap0}`,
          `EX_MODE : MARCH C−  PASS ${lt >= tR ? 2 : 1}`,
          'PRIORITY : AAA',
        ].forEach((s, i) => T(s, cx + 6, cy + 86 + i * (port ? 36 : 32), lf, O));
      }

      // the fault: a boxed code, then the map-out, then the unit's failure
      {
        const [fx, fy] = G.fault,
          errs = [...eT].reduce((a, [c, tt]) => a + (lt >= tt ? fc.get(c) : 0), 0),
          fs = port ? 28 : 26;
        let lines = null,
          k = 'r',
          fill = false;
        if (off && lt >= tF1) {
          lines = [
            [`FAULT ${UN(fu)}`, 1],
            [`${CHK[fk][0]} ${CHK[fk][1]}  ${fval}${lt >= tOff ? '  // 切断 OFFLINE' : ''}`, 0.72],
          ];
          fill = lt < tOff && flip(lt - tF1, 5);
        } else if (lt >= tMap) {
          lines = [
            [`BANK ${fb} MAPPED OUT  切離`, 1],
            [`${KN} // ${pad(bits, 4)} BITS // ${cap0} → ${cap1} KB`, 0.72],
          ];
          k = 'b';
        } else if (lt >= tE1) {
          lines = [
            [`FAULT CODE : B${fb}-${hex(adr(c1, fb))}`, 1],
            [`${KN} // ${pad(errs, 4)} BIT ERRORS // EXP ${xp} READ ${1 - xp}`, 0.72],
          ];
          fill = lt >= tH && lt < tH + 1.2 && flip(lt - tH, 5);
        }
        if (lines) mbox(lines, fx, fy, fs, k, 'left', fill);
      }

      // the MAGI
      {
        const [mx, my, mw, mh] = G.magi,
          S = slabs(mx, my, mw, mh),
          [hx, hy] = S.hub;
        // the bars to the hub
        pen(O, Math.max(6, mw * 0.012));
        X.beginPath();
        S.ends.forEach(([ex, ey]) => {
          X.moveTo(hx, hy);
          X.lineTo(ex, ey);
        });
        X.stroke();
        FR(hx - mw * 0.07, hy - mh * 0.05, mw * 0.14, mh * 0.1, '#000');
        TI('MAGI', hx, hy + 2, FM(Math.min(mw * 0.05, 46), 900), O, 'center', 'middle');
        UNITS.forEach(([nm, no], u) => {
          const f = unitF(u, lt),
            cs = CHK.map((_, k) => chk(u, k, lt)),
            white = cs.includes('W'),
            nOk = cs.filter(s => s === 'K' || s === 'W').length,
            kk = cs.findIndex(s => 'TtRrFf'.includes(s)),
            fail = f === 'fault' || f === 'off',
            fillK = white
              ? 'w'
              : f === 'off'
                ? 'r'
                : f === 'fault'
                  ? 'r'
                  : f === 'faulb'
                    ? null
                    : f === 'ready' || f === 'on'
                      ? 'g'
                      : f === 'post' || f === 'test'
                        ? 'a'
                        : null,
            poly = S.poly[u];
          path(poly);
          X.fillStyle = fillK ? A(fillK) : '#000';
          X.fill();
          X.strokeStyle = A(fail || f === 'faulb' ? 'r' : fillK && fillK !== 'w' ? fillK : 'a');
          X.lineWidth = 2;
          X.stroke();
          if (f === 'off') {
            X.save();
            path(poly);
            X.clip();
            stripes(mx - 10, my - 10, mw + 20, mh + 20, 'rgba(0,0,0,.55)', 10);
            X.restore();
          }
          const [lx, ly] = S.lab[u],
            ink = fillK ? '#000' : A(f === 'faulb' ? 'r' : 'a'),
            nz = Math.min(S.sw[u] * 0.13, 58);
          T(`${nm}·${no}`, lx, ly, FB(nz, 900), ink, 'center', 'middle', 0.9);
          let sub;
          if (f === 'off') sub = '切断  OFFLINE';
          else if (kk >= 0) sub = `${CHK[kk][0]}  ${CHK[kk][1]}  ${'Ff'.includes(cs[kk]) ? 'FAIL' : 'TEST'}`;
          else if (f === 'stby') sub = 'STANDBY  待機';
          else sub = `${nOk} / 6  PASS`;
          T(sub, lx, ly + nz * 0.95, FC(nz * 0.48, 700), ink, 'center', 'middle');
          const val = kk >= 0 && 'Ff'.includes(cs[kk]) && u === fu ? fval : kk >= 0 ? vals[u][kk] : '';
          if (val) T(val, lx, ly + nz * 1.6, FT(nz * 0.42), ink, 'center', 'middle');
        });
      }

      // the memory: the step's words over a flat wall of cells
      {
        const wd = wordsAt(lt, ph, m),
          [wx, wy] = G.words,
          tf = FB(port ? 26 : 24, 900),
          tw = MW(wd.tag, tf) + 18;
        FR(wx, wy - 22, tw, 32, A(wd.k));
        T(wd.tag, wx + 9, wy - 5, tf, '#000', 'left', 'middle');
        T(wd.txt, wx + tw + 14, wy + 4, FB(port ? 32 : 34, 900), A(wd.k), 'left', 'alphabetic', 0.85);
        if (wd.sub) T(wd.sub, G.grid[0] + G.grid[2], wy + 4, FC(18, 700), A(wd.k), 'right');
        const [gx, gy, gw, gh] = G.grid,
          lw = 44,
          cw = (gw - lw) / NC,
          rh = gh / NB,
          groups = { 1: [], 0: [], w: [], g: [], E: [], e: [], x: [] };
        for (let b = 0; b < NB; b++) {
          for (let c = 0; c < NC; c++) groups[cellCh(b, c, lt, m)].push([gx + lw + c * cw, gy + b * rh]);
          const bk = b === fb && lt >= tE1 ? (lt >= tMap ? 'b' : 'r') : 'a';
          T('B' + b, gx, gy + b * rh + rh / 2 + 1, FB(Math.min(rh * 0.7, 18), 900), A(bk), 'left', 'middle');
        }
        const COL = { 1: A('a'), 0: A('a', 0.2), w: A('w'), g: A('g'), E: A('r'), e: '#000', x: '#000' };
        for (const k in groups) {
          if (!groups[k].length) continue;
          X.fillStyle = COL[k];
          X.beginPath();
          for (const [x, y] of groups[k]) X.rect(x + 1, y + 1, cw - 2, rh - 2);
          X.fill();
        }
        if (groups.e.length || groups.x.length) {
          pen(A(groups.x.length ? 'b' : 'r'), 1.5);
          X.beginPath();
          for (const [x, y] of [...groups.e, ...groups.x]) X.rect(x + 1.5, y + 1.5, cw - 3, rh - 3);
          X.stroke();
          if (groups.x.length) {
            X.beginPath();
            for (const [x, y] of groups.x) {
              X.moveTo(x + 2, y + rh - 2);
              X.lineTo(x + cw - 2, y + 2);
            }
            X.stroke();
          }
        }
        // the readouts under it
        const errs = [...eT].reduce((a, [c, tt]) => a + (lt >= tt ? fc.get(c) : 0), 0),
          last = m.last,
          addr =
            ph.id === 'fault' || ph.id === 'map'
              ? hex(adr(c1, fb))
              : last
                ? hex(adr(at(last.sw, Math.max(0, last.hi - 1)), (last.i * 3 + last.sw.k) % NB))
                : '0000',
          [rx, ry] = G.read;
        T(
          `ERR ${pad(errs, 4)} BITS   //   ADDR ${addr}   //   BANKS ${lt >= tMap ? NB - 1 : NB}/${NB}  ${lt >= tMap ? cap1 : cap0} KB   //   OPS ${m.ops.toLocaleString('en-US')}`,
          rx,
          ry,
          FC(port ? 18 : 20, 700),
          A(errs ? 'r' : 'a')
        );
      }

      // the status at the foot
      {
        const b = bandAt(lt),
          fs = port ? 30 : 32,
          hh = fs * (1 + 0.72) * 1.18 + fs * 0.55,
          [sx, sy] = G.stat;
        mbox(
          [
            [b.en || b.jp, 1],
            [b.jp, 0.72],
          ],
          sx,
          sy - hh,
          fs,
          b.k,
          'left',
          b.inv
        );
        T(b.sub, sx, sy - hh - 14, FC(port ? 19 : 18, 700), A(b.k));
      }
      X.restore();
    },
  });
});
