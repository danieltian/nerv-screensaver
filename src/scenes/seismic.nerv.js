import { X } from '../core/canvas.js';
import { TAU, clamp, flip, hash, mkOnce, n1, pad, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, TI } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox, ruler } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Seismic array, NERV version: the vertical signal traces (v1-S12 / 5217): one green line per station running down
   the screen, the record's time going down with it and a red time line stepping down on twos.
   - the stations' codes in boxes along the top, the record seconds on a ruler at the right edge;
   - each event's P and S waves reach the stations in turn by distance: a short orange P tick and a red S tick across
     the trace at the arrival, white for one anime frame as it is picked, lettered for the event in hand; the
     station's box goes solid for a quarter second;
   - the three events (each nearer and stronger: the source is moving on HQ) are stacked down the one record;
   - beside it the event boxes EV-01..03, the step reached as a slab (MONITORING, DETECTED, LOCATING, SOLVED, SOURCE
     MOVING, EPICENTRE LOCKED; Japanese over English), one giant magnitude, the depth and the epicentre;
   - each event's first pick puts up a 震動検知 callout over the record for a second.
   Same stations, events, timing and sounds as the original (seismic.js); its epicentre map and tables go. */
const DUR = 12.5,
  RHZ = 12, // record steps a second (on twos)
  SPN = 8, // samples a step
  DTS = 1 / 12, // record seconds a sample: 96 samples a scene second, so the record runs 8× real time
  KD = RHZ * SPN * DTS, // record seconds per scene second
  VP = 5.9, // km/s
  VS = 3.4,
  CLOSE = 0.5, // s for a range circle to close on its true radius
  NST = Math.ceil(DUR * RHZ) + 1, // record steps in the showing
  AF = 1 / 24;
const CODES = [
  'KMR',
  'ASG',
  'TNZ',
  'OWK',
  'SNG',
  'HKB',
  'MYN',
  'KGR',
  'NBT',
  'YMS',
  'TKO',
  'OHR',
  'SKM',
  'IZK',
  'GTB',
  'KZN',
];

EVN('seismic', { tv: 1.3, eoe: 1.1, rb: 1 }, 'tension', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    nS = ri(8, 12),
    codes = shuffle(CODES),
    a0 = rr(0, TAU),
    // stations spread round HQ, one close by; rows are in station-number order, not by direction
    sta = shuffle(
      Array.from({ length: nS }, (_, i) => {
        const a = a0 + (i / nS) * TAU + rr(-0.22, 0.22),
          r = i === 0 ? rr(1.5, 4) : rr(10, 32);
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, sd: rr(0, 99), g: rr(0.8, 1.2) };
      })
    ).map((s, i) => ({ ...s, code: codes[i] })),
    // the source: three events on a line from 40–45 km out towards HQ
    aS = rr(0, TAU),
    r0 = rr(40, 45),
    aE = aS + rr(-0.5, 0.5),
    rE = rr(1.5, 4),
    p0 = [Math.cos(aS) * r0, Math.sin(aS) * r0],
    p1 = [Math.cos(aE) * rE, Math.sin(aE) * rE],
    fr = [0, rr(0.42, 0.5), rr(0.8, 0.86)],
    tE = [rr(0.45, 0.75), rr(3.9, 4.3), rr(7.1, 7.4)],
    mag = [rr(2.6, 3.2), rr(3.7, 4.2), rr(4.8, 5.4)],
    dep = [rr(9, 13), rr(5, 7.5), rr(0.8, 2.4)],
    nSol = Math.max(3, Math.ceil(nS * 0.6)), // circles closed before the solution is given
    evs = tE.map((t, k) => {
      const x = p0[0] + (p1[0] - p0[0]) * fr[k] + rr(-1.5, 1.5),
        y = p0[1] + (p1[1] - p0[1]) * fr[k] + rr(-1.5, 1.5),
        o = t * KD,
        st = sta.map(s => {
          const de = Math.hypot(s.x - x, s.y - y),
            dh = Math.hypot(de, dep[k]),
            tP = o + dh / VP,
            tS = o + dh / VS;
          return { de, tP, tS, pP: tP / KD, pS: tS / KD, a: ((10 ** (0.5 * (mag[k] - 3)) * 14) / (dh + 6)) * s.g };
        }),
        order = st.map((_, i) => i).sort((a, b) => st[a].pS - st[b].pS),
        ea = rr(0, TAU),
        em = rr(3, 6);
      return {
        k,
        x,
        y,
        z: dep[k],
        M: mag[k],
        o,
        st,
        ex: Math.cos(ea) * em,
        ey: Math.sin(ea) * em,
        p1: Math.min(...st.map(q => q.pP)),
        tSol: st[order[nSol - 1]].pS + CLOSE + 2 / 24,
      };
    }),
    tLock = evs[2].tSol + 0.3;
  // the original's clock, relief and lake: drawn here only to keep the random draws in step
  ri(0, 86399) + rr(0, 1);
  Array.from({ length: 4 }, () => [rr(-44, 44), rr(-44, 44), rr(9, 18), [rr(0, TAU), rr(0, TAU), rr(0, TAU)]]);
  [rr(-22, 22), rr(-22, 22), rr(5, 8), [rr(0, TAU), rr(0, TAU), rr(0, TAU)]];
  // the event sequence: [Japanese, English, when it is reached (scene s), colour, event number]
  const steps = [['監視中', 'MONITORING', 0, 'a', 0]];
  evs.forEach((e, k) => {
    steps.push(
      ['震動検知', 'DETECTED', e.p1, 'r', k + 1],
      ['震源推定', 'LOCATING', e.p1 + 0.6, 'b', k + 1],
      ['震源決定', 'SOLVED', e.tSol, k === 2 ? 'r' : 'w', k + 1]
    );
    if (k === 1) steps.push(['震源移動', 'SOURCE MOVING', Math.min(e.tSol + 0.5, evs[2].p1 - 0.1), 'r', 0]);
  });
  steps.push(['震源確定', 'EPICENTRE LOCKED', tLock, 'r', 0]);

  /* ---------- the record ---------- */
  // the ground motion at station i, sample n (n = 0 at the start of the showing), as the original
  const sig0 = (i, n) => {
    const s = sta[i],
      tau = n * DTS;
    let v = (hash(n * 0.7311 + s.sd) - 0.5) * 0.14 + n1(n * 0.11 + s.sd) * 0.07;
    for (const e of evs) {
      const q = e.st[i],
        u = tau - q.tP;
      if (u < 0 || u > 45) continue;
      const nz = hash(n * 1.937 + i * 3.1 + e.k * 7.7) - 0.5;
      v += q.a * 0.32 * Math.exp(-u / 2) * (Math.sin(u * 10.5 + s.sd) * 0.7 + nz * 0.7);
      const w = tau - q.tS;
      if (w >= 0) v += q.a * Math.min(1, w / 0.35) * Math.exp(-w / 4) * (Math.sin(w * 5.6 + s.sd * 2) * 0.6 + nz * 1.1);
    }
    return v;
  };
  // each record step's swing, for the whole showing, made once: the lowest and highest deflection of its eight
  // samples (soft-clipped at the column's edges), so a trace is two points a step
  const env = sta.map((_, i) => {
    const a = new Float32Array(NST * 2);
    for (let j = 0; j < NST; j++) {
      let lo = 1,
        hi = -1;
      for (let m = 0; m < SPN; m++) {
        const d = Math.tanh(sig0(i, j * SPN + m) * 1.1);
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
      }
      a[j * 2] = lo;
      a[j * 2 + 1] = hi;
    }
    return a;
  });
  // the latest event whose first arrival has been picked
  const cur = qt => {
    let c = -1;
    evs.forEach((e, k) => qt >= e.p1 && (c = k));
    return c;
  };
  const nClosed = (e, qt) => e.st.reduce((a, q) => a + (qt >= q.pS + CLOSE), 0);
  // how far the estimate still is from the truth (1 at three circles, falling as more close)
  const errF = (e, qt, nc) => (qt >= e.tSol ? (qt >= tLock || e.k < 2 ? 0 : 0.06) : 2 / Math.max(2, nc - 1));
  const brg = (x, y) => (((Math.atan2(x, y) * 180) / Math.PI + 360) % 360).toFixed(0).padStart(3, '0');

  /* ---------- layout: the record on the right (under the readouts on a tall screen) ---------- */
  function geo(w, h, port) {
    if (!port) {
      const m = 60,
        sw = clamp(w * 0.22, 250, 330);
      return { port, m, sw, x0: m + sw + 50, x1: w - 120, y0: 150, y1: h - 46, rx: w - 36 };
    }
    return { port, m: 50, sw: w - 100, x0: 50, x1: w - 110, y0: 590, y1: h - 56, rx: w - 30 };
  }

  // the step reached: a slab, solid while it is fresh news, its Japanese over its English
  function slab(x, y, sw, sh, lt, qt) {
    let at = 0;
    steps.forEach((st, i) => qt >= st[2] && (at = i));
    const [jp, en, t0, k, ev] = steps[at],
      last = at === steps.length - 1;
    let solid = at > 0;
    if (en === 'DETECTED') solid = qt - t0 >= 0.6 || flip(lt, 12);
    if (en === 'SOURCE MOVING') solid = flip(lt, 2);
    const white = last && qt - t0 < AF;
    if (solid || white) FR(x, y, sw, sh, white ? A('w') : A(k));
    else SR(x + 1.5, y + 1.5, sw - 3, sh - 3, A(k), 3);
    const c = solid || white ? '#000' : A(k);
    TI(jp, x + 18, y + sh * 0.36, FM(sh * 0.36, 900), c, 'left', 'middle');
    TI(ev ? `EV-${pad(ev)}  ${en}` : en, x + 18, y + sh * 0.76, FB(sh * 0.17, 900), c, 'left', 'middle', 0.9);
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const step = Math.floor(lt * RHZ),
        qt = step / RHZ,
        c = cur(qt);
      once('in', true, () => sfx('stat'));
      once('ch' + Math.floor(lt / 1.6), lt > 0.4, () => chatS('chatter'));
      evs.forEach((e, k) => {
        once('e' + k, qt >= e.p1, () => sfx('field'));
        once('s' + k, qt >= e.tSol, () => sfx('relay'));
        e.st.forEach((q, i) => once(`p${k}.${i}`, qt >= q.pS, () => chatS('blip', 1600 + i * 120)));
      });
      once('lock', qt >= tLock, () => sfx('lock'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { m, x0, x1, y0, y1 } = g,
        cw = (x1 - x0) / nS,
        hw = cw * 0.44,
        cx = i => x0 + (i + 0.5) * cw,
        // record seconds → y: the whole showing runs down the record
        yOf = tau => y0 + (tau / (NST * SPN * DTS)) * (y1 - y0),
        ny = yOf(qt * KD),
        e = c >= 0 ? evs[c] : null;

      /* --- the record --- */
      // the stations' boxes and numbers, each solid for a quarter second as it picks
      const lf = clamp(cw * 0.26, 13, 18);
      sta.forEach((s, i) => {
        const fresh =
          e && e.st[i] && [e.st[i].pP, e.st[i].pS].some(t => qt - t >= 0 && qt - t < 6 * AF) && flip(lt, 12);
        lbox(s.code, cx(i), y0 - 66, lf, 'a', !!fresh, 'center', null);
        T(pad(i + 1), cx(i), y0 - 18, FC(15, 700), A('a', 0.7), 'center');
      });
      // the columns' rails, dim
      pen(A('g', 0.22), 1);
      X.beginPath();
      for (let i = 0; i < nS; i++) {
        X.moveTo(cx(i), y0);
        X.lineTo(cx(i), y1);
      }
      X.stroke();
      // the traces down to the time line: two points a record step, the step's swing
      const nUp = Math.min(NST, step + 1),
        dy = (y1 - y0) / NST;
      pen(A('g'), 2);
      X.lineJoin = 'round';
      X.beginPath();
      for (let i = 0; i < nS; i++) {
        const a = env[i],
          x = cx(i);
        X.moveTo(x + a[0] * hw, y0);
        for (let j = 0; j < nUp; j++) {
          X.lineTo(x + a[j * 2] * hw, y0 + j * dy + dy * 0.25);
          X.lineTo(x + a[j * 2 + 1] * hw, y0 + j * dy + dy * 0.75);
        }
      }
      X.stroke();
      // the picks: P orange, S red, white on the anime frame they are made; lettered for the event in hand
      const ticks = (key, col, fresh) => {
        pen(col, 2.5);
        X.beginPath();
        evs.forEach((ev, k) =>
          ev.st.forEach((q, i) => {
            const t = key === 'P' ? q.pP : q.pS;
            if (qt < t || qt - t < AF !== fresh) return;
            const y = yOf(key === 'P' ? q.tP : q.tS);
            X.moveTo(cx(i) - hw * 0.8, y);
            X.lineTo(cx(i) + hw * 0.8, y);
          })
        );
        X.stroke();
      };
      ticks('P', A('a'), false);
      ticks('S', A('r'), false);
      ticks('P', A('w'), true);
      ticks('S', A('w'), true);
      if (e)
        e.st.forEach((q, i) => {
          const tf = FB(Math.min(15, cw * 0.2), 900);
          if (qt >= q.pP) T('P', cx(i) + hw * 0.86, yOf(q.tP) - 2, tf, A('a'), 'left', 'bottom');
          if (qt >= q.pS) T('S', cx(i) + hw * 0.86, yOf(q.tS) - 2, tf, A('r'), 'left', 'bottom');
        });
      // the time line and the record seconds
      pen(A('r'), 3);
      L(x0 - 24, ny, x1 + 24, ny);
      ruler(g.rx, y0, y1 - y0, true, 20, A('g'), i => pad(i * 25, 3), 14, 5);
      T('s', g.rx - 4, y1 + 22, FC(14, 700), A('g'), 'right');

      /* --- the readouts --- */
      const nc = e ? nClosed(e, qt) : 0,
        ok = nc >= 3,
        f = e ? errF(e, qt, nc) : 1,
        sol = e && qt >= e.tSol,
        mv = ok ? (e.M + (hash(nc * 1.7 + c) - 0.5) * 0.9 * f).toFixed(1) : '-.-',
        mk = !ok ? A('a', 0.45) : c === 2 && sol ? A('r') : sol ? A('w') : A('b'),
        ex = e ? e.x + e.ex * f : 0,
        ey = e ? e.y + e.ey * f : 0,
        depth = ok ? `${Math.max(0.1, e.z + (hash(nc * 2.9 + c) - 0.5) * 6 * f).toFixed(1)} km` : '--.- km',
        epi = ok ? `${brg(ex, ey)}°  ${Math.hypot(ex, ey).toFixed(1)} km` : '---°  --.- km',
        rc = ok ? A('w') : A('a', 0.5);
      // the events: three boxes, solid once solved, the one in hand blinking while it is worked
      const evBoxes = (x, y) => {
        T('EVENT', x, y - 10, FC(18, 700), A('a'));
        evs.forEach((ev, k) => {
          const solved = qt >= ev.tSol,
            now = k === c && !solved,
            col = solved ? (k === 2 ? 'r' : 'w') : now ? 'b' : A('a', 0.35);
          lbox('EV-' + pad(k + 1), x + k * 92, y, 20, col, solved || (now && flip(lt, 3)), 'left', null);
        });
      };
      if (!port) {
        cap('SEISMIC ARRAY', `地震観測網   ${pad(nS)} STATIONS`, m, 44, 28);
        evBoxes(m, 168);
        slab(m, 240, g.sw, 120, lt, qt);
        T('MAGNITUDE', m, 560, FC(22, 700), A('b'));
        big('M' + mv, m - 4, 690, 112, mk, 'left', 0.66);
        T('DEPTH', m, 748, FC(20, 700), A('a'));
        T(depth, m + g.sw, 748, FC(24, 700), rc, 'right');
        T('EPICENTRE', m, 784, FC(20, 700), A('a'));
        T(epi, m + g.sw, 784, FC(24, 700), rc, 'right');
      } else {
        cap('SEISMIC ARRAY', `地震観測網   ${pad(nS)} STATIONS`, m, 50, 30);
        evBoxes(m, 176);
        slab(w - m - 380, 150, 380, 120, lt, qt);
        T('MAGNITUDE', m, 300, FC(24, 700), A('b'));
        big('M' + mv, m - 4, 430, 112, mk, 'left', 0.66);
        T('DEPTH', w - m - 380, 340, FC(20, 700), A('a'));
        T(depth, w - m, 340, FC(24, 700), rc, 'right');
        T('EPICENTRE', w - m - 380, 380, FC(20, 700), A('a'));
        T(epi, w - m, 380, FC(24, 700), rc, 'right');
      }
      // each event's first pick: a callout over the record for a second, coming in on ones
      if (c >= 0 && qt - evs[c].p1 < 1.1 && (qt - evs[c].p1 > 6 * AF || flip(lt, 24)))
        mbox(
          [
            ['震動検知', 1.25],
            [`EVENT ${pad(c + 1)}  //  ${c === 2 ? 'NEAR FIELD' : c ? 'REGIONAL' : 'DISTANT'}`, 0.9],
          ],
          x1 - 6,
          Math.min(ny + 18, y1 - 110),
          24,
          c === 2 ? 'r' : 'b',
          'right'
        );
      X.restore();
    },
  });
});
