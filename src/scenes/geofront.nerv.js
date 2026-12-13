import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, sm, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI } from '../core/type.js';
import { FR, L, SR, flickered, lbox } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Base cross-section, NERV version: one thin line drawing in one colour on black (the line work of 28400 / 103217):
   the section under the city, giant Mincho 断面 beside it and a big outlined depth readout.
   - the drawing: the city's blocks on the surface (the lowered ones dashed), the strata, the 22 armour plates as
     lines, the cavern's vault, the pyramid headquarters with its floors, the inclined rail, the levels below and
     the shafts; the depth scale up its left edge. It prints in from the top in six steps on twos;
   - the lift car (white) steps down its route in held steps on threes, the route behind it lit green and the route
     ahead dashed; the armour plate it passes lights white; the stops' tags blink as it nears and reaches them;
   - the depth in giant outlined figures, counting on ones (solid while the car holds), the status (待機 STANDBY,
     下降中 DESCENDING, 停止 HOLD, 緊急停止 EMERGENCY STOP in about 30 %, 到着 ARRIVED, 固定完了 LOCK), what the
     car is passing, the car's particulars.
   Same route, schedule, variants and sounds as the original (geofront.js); its title band and stops column go. */

// the depth scale: section height fraction v ↔ metres. Not to scale: the armour and the cavern get the room.
const VT = [0.1, 0.19, 0.41, 0.5, 0.83, 0.97],
  DT = [0, 120, 560, 700, 1150, 1350];
function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
const dOf = v => interp(v, VT, DT),
  vOf = d => interp(d, DT, VT);
// the lift's route (u across, v down): vertical through strata and armour, an inclined rail across the cavern to the
// headquarters' flank, vertical again to the lowest level. v only grows along it, so v alone places the car.
const SH = [
  [0.25, 0.1],
  [0.25, 0.5],
  [0.55, 0.8],
  [0.55, 0.965],
];
function onShaft(v) {
  for (let i = 1; i < SH.length; i++)
    if (v <= SH[i][1] || i === SH.length - 1) {
      const [u0, v0] = SH[i - 1],
        [u1, v1] = SH[i],
        f = clamp((v - v0) / (v1 - v0), 0, 1);
      return [u0 + (u1 - u0) * f, v0 + (v1 - v0) * f];
    }
}
// the shaft between two depths, as section points
function route(va, vb) {
  const p = [onShaft(va)];
  for (const s of SH) if (s[1] > va && s[1] < vb) p.push(s);
  p.push(onShaft(vb));
  return p;
}
const DOME = [0.5, 0.83, 0.47, 0.39], // cavern ceiling: centre u, v, radii
  PYR = [0.665, 0.6, 0.83, 0.135], // headquarters: centre u, apex v, base v, half base
  NPL = 22,
  // the stops, and where each one's tag sits (u, v, alignment)
  ST = [
    { v: 0.1, j: '地上', e: 'SURFACE GATE', at: [0.29, 0.062, 'left'] },
    { v: 0.19, j: '第1装甲板', e: 'ARMOUR 01', at: [0.29, 0.19, 'left'] },
    { v: 0.41, j: '第22装甲板', e: 'ARMOUR 22', at: [0.29, 0.41, 'left'] },
    { v: 0.5, j: '地下空洞', e: 'GEOFRONT', at: [0.215, 0.5, 'right'] },
    { v: 0.8, j: '本部', e: 'HQ LEVEL', at: [0.515, 0.785, 'right'] },
    { v: 0.965, j: '最深部', e: 'LOWEST LEVEL', at: [0.635, 0.962, 'left'] },
  ].map(s => ({ ...s, d: Math.round(dOf(s.v)) }));

EVN('geofront', { tv: 1.3, eoe: 1.2, rb: 1.1 }, 'plan', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    q = x => Math.round(x * 24) / 24,
    [a, b] = pick([
      [0, 4],
      [0, 4],
      [0, 5],
      [0, 5],
      [3, 5],
      [1, 4],
    ]),
    car = ri(1, 12),
    kind = pick(['PERSONNEL', 'CARGO', 'EXPRESS', 'SERVICE']),
    load = ri(3, 48) * 50,
    gate = ri(2, 18),
    ph = rr(0, 9),
    // the skyline: blocks of the city on the surface; a few lowered into the ground (dashed outline)
    city = [];
  for (let u = 0.035; u < 0.96;) {
    const w = rr(0.012, 0.034);
    if (Math.abs(u + w / 2 - 0.25) > 0.032)
      city.push([u, w, rr(0.014, 0.062) * (chance(0.15) ? 1.35 : 1), chance(0.22), chance(0.4)]);
    u += w + rr(0.003, 0.012);
  }
  // the schedule: legs of steady motion (eased at both ends) and holds at the stops between
  const span = ST[b].d - ST[a].d,
    TB = rr(4.8, 5.6),
    legs = [],
    arr = [],
    hold = [];
  let estop = null;
  if (chance(0.3)) {
    let k = a;
    for (let i = a; i < b; i++) if (ST[i + 1].d - ST[i].d > ST[k + 1].d - ST[k].d) k = i;
    estop = { i: k, f: rr(0.35, 0.65), len: q(rr(0.9, 1.3)) };
  }
  let t = 0.8;
  arr[a] = t;
  for (let i = a; i < b; i++) {
    const d0 = ST[i].d,
      d1 = ST[i + 1].d,
      lg = q(Math.max(0.55, (TB * (d1 - d0)) / span));
    if (estop && estop.i === i) {
      const t1 = q(t + lg * estop.f),
        dm = Math.round(d0 + (d1 - d0) * estop.f);
      legs.push({ t0: t, t1, d0, d1: dm });
      Object.assign(estop, { t0: t1, t1: t1 + estop.len, d: dm });
      t = estop.t1;
      legs.push({ t0: t, t1: q(t + lg * (1 - estop.f)), d0: dm, d1 });
      t = legs[legs.length - 1].t1;
    } else {
      legs.push({ t0: t, t1: t + lg, d0, d1 });
      t += lg;
    }
    arr[i + 1] = t;
    if (i + 1 < b) {
      hold[i + 1] = [t, t + q(rr(0.35, 0.6))];
      t = hold[i + 1][1];
    }
  }
  const tA = t,
    tL = tA + 4 / 24,
    dur = tA + 2.8;
  // depth at time tt: the car steps on threes (8 drawings a second), the readout on ones
  function depthAt(tt) {
    if (tt <= legs[0].t0) return legs[0].d0;
    for (const g of legs)
      if (tt < g.t1) return tt < g.t0 ? g.d0 : g.d0 + (g.d1 - g.d0) * sm((tt - g.t0) / (g.t1 - g.t0));
    return legs[legs.length - 1].d1;
  }
  const moving = tt => legs.some(g => tt >= g.t0 && tt < g.t1);

  // what each stop's tag shows now: 0 outline, 1 filled, 2 dim; with its colour
  function stopState(i, lt) {
    if (i < a || i > b) return [2, 'a'];
    if (i === a) return lt < legs[0].t0 ? [1, 'g'] : [2, 'a'];
    const t0 = arr[i] - 3 / 24,
      t1 = i === b ? tL : hold[i] ? hold[i][1] : arr[i] + 0.4;
    if (lt < t0) {
      const nx = ST.findIndex((s, k) => k > a && k <= b && arr[k] > lt);
      return nx === i ? [flip(lt, 3) ? 1 : 0, 'b'] : [0, 'a'];
    }
    if (lt < t1) return [flip(lt, 12) ? 1 : 0, 'g'];
    return i === b ? [1, 'g'] : [2, 'a'];
  }
  function status(lt) {
    if (estop && lt >= estop.t0 && lt < estop.t1) return ['緊急停止', 'EMERGENCY STOP', 'r', flip(lt, 6) ? 1 : 0];
    if (lt >= tL) return ['固定完了', 'LOCK', 'g', strobe(lt - tL, 24, [3, 3, 3, 3, 3]) ? 1 : 0];
    if (lt < legs[0].t0) return ['待機', 'STANDBY', 'a', 0];
    if (lt >= tA) return ['到着', 'ARRIVED', 'g', 1];
    if (moving(lt)) return ['下降中', 'DESCENDING', 'b', flip(lt, 2) ? 1 : 0];
    return ['停止', 'HOLD', 'b', 0];
  }
  // the next stop the car is bound for (or the last one, once there)
  const nextStop = lt => {
    const nx = ST.findIndex((st, k) => k > a && k <= b && arr[k] > lt);
    return nx < 0 ? b : nx;
  };
  function passing(d, lt) {
    if (!moving(lt)) return null;
    if (d > 120 && d < 560) return 'PASSING ARMOUR ' + pad(clamp(Math.floor(((d - 120) / 440) * NPL) + 1, 1, NPL));
    if (d >= 700 && d < 1100) return 'PASSING CAVERN';
    if (d < 120) return 'PASSING STRATA';
    return null;
  }

  /* ---------- the drawing, as paths in stage units, made again only when the section moves ---------- */
  let pk = '',
    paths = null;
  function drawing(sx, sy, sw, sh) {
    const key = [sx, sy, sw, sh].join('|');
    if (key === pk) return paths;
    pk = key;
    const P = (u, v) => [sx + u * sw, sy + v * sh],
      main = new Path2D(),
      thin = new Path2D(),
      dash = new Path2D(),
      line = (p, ...pts) => pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))),
      wave = (v0, amp, f, p) => u => v0 + amp * Math.sin(u * f + p) + amp * 0.4 * Math.sin(u * f * 2.7 + p * 1.7);
    // the surface, the hills at both ends, the gate house over the shaft
    line(main, P(0, 0.1), P(1, 0.1));
    main.moveTo(...P(0, 0.035));
    main.quadraticCurveTo(...P(0.03, 0.03), ...P(0.07, 0.1));
    main.moveTo(...P(1, 0.045));
    main.quadraticCurveTo(...P(0.965, 0.04), ...P(0.92, 0.1));
    main.rect(...P(0.233, 0.083), sw * 0.034, sh * 0.017);
    // the city: blocks with their floors; a lowered block keeps only its dashed outline
    for (const [u, w, h, down, ant] of city) {
      const [x, y] = P(u, 0.1 - h),
        bw = w * sw,
        bh = h * sh;
      if (down) {
        dash.rect(x, y, bw, bh);
        continue;
      }
      main.rect(x, y, bw, bh);
      for (let wy = y + bh * 0.2; wy < y + bh - 4; wy += 8) line(thin, [x + bw * 0.25, wy], [x + bw * 0.75, wy]);
      if (ant) line(thin, [x + bw / 2, y], [x + bw / 2, y - sh * 0.012]);
    }
    // the strata, the armour's top, the 22 plates
    for (const f of [wave(0.127, 0.006, 11, ph), wave(0.158, 0.007, 7, ph + 2)])
      line(main, ...Array.from({ length: 61 }, (_, k) => P(k / 60, f(k / 60))));
    for (let i = 0; i <= NPL; i++)
      line(i % NPL ? thin : main, P(0, 0.19 + (i * 0.22) / NPL), P(1, 0.19 + (i * 0.22) / NPL));
    // the cavern: an elliptical vault over a flat floor, its survey arcs dashed
    const [dx, dy] = P(DOME[0], DOME[1]),
      rx = DOME[2] * sw,
      ry = DOME[3] * sh;
    main.moveTo(dx - rx, dy);
    main.ellipse(dx, dy, rx, ry, 0, Math.PI, Math.PI * 2);
    for (const f of [0.84, 0.66]) {
      dash.moveTo(dx - rx * f, dy);
      dash.ellipse(dx, dy, rx * f, ry * f, 0, Math.PI, Math.PI * 2);
    }
    line(main, P(0.03, 0.83), P(0.97, 0.83));
    // the lake and the trees on the floor
    main.moveTo(...P(0.08, 0.83));
    main.quadraticCurveTo(...P(0.22, 0.88), ...P(0.36, 0.83));
    for (let i = 0; i < 11; i++) {
      const u = 0.815 + i * 0.012 + hash(i + ph) * 0.004,
        hh = 0.014 + hash(i * 2.3 + ph) * 0.012;
      line(thin, P(u - 0.007, 0.83), P(u, 0.83 - hh), P(u + 0.007, 0.83));
    }
    // the headquarters: the pyramid, its floors and its axis
    const [pu, pv0, pv1, ph0] = PYR;
    line(main, P(pu, pv0), P(pu + ph0, pv1), P(pu - ph0, pv1), P(pu, pv0));
    for (let v = pv0 + 0.045; v < pv1; v += 0.034) {
      const hw = (ph0 * (v - pv0)) / (pv1 - pv0);
      line(thin, P(pu - hw, v), P(pu + hw, v));
    }
    line(thin, P(pu, pv0), P(pu, pv1));
    // the inclined rail: two rails, zig-zag bracing, pylons to the floor
    const [r0x, r0y] = P(0.25, 0.5),
      [r1x, r1y] = P(0.55, 0.8),
      rl = Math.hypot(r1x - r0x, r1y - r0y),
      nx = (-(r1y - r0y) / rl) * sh * 0.007,
      ny = ((r1x - r0x) / rl) * sh * 0.007,
      nz = Math.max(6, Math.round(rl / (sh * 0.016)));
    line(main, [r0x + nx, r0y + ny], [r1x + nx, r1y + ny]);
    line(main, [r0x - nx, r0y - ny], [r1x - nx, r1y - ny]);
    line(
      thin,
      ...Array.from({ length: nz + 1 }, (_, i) => {
        const f = i / nz,
          sg = i % 2 ? 1 : -1;
        return [r0x + (r1x - r0x) * f + nx * sg, r0y + (r1y - r0y) * f + ny * sg];
      })
    );
    for (const u of [0.33, 0.41, 0.49]) {
      const [x, y] = P(u, 0.5 + (u - 0.25)),
        [, fy] = P(u, 0.83);
      line(main, [x, y + ny], [x, fy]);
      line(main, [x - sw * 0.008, fy], [x + sw * 0.008, fy]);
    }
    // the levels under the floor, the lowest chamber
    for (let k = 0; k < 5; k++) line(thin, P(0.42, 0.85 + k * 0.02), P(0.76, 0.85 + k * 0.02));
    main.rect(...P(0.5, 0.945), sw * 0.12, sh * 0.03);
    // the shafts: two walls each
    for (const [u, v0, v1] of [
      [0.25, 0.1, 0.5],
      [0.55, 0.8, 0.965],
    ]) {
      line(main, P(u - 0.009, v0), P(u - 0.009, v1));
      line(main, P(u + 0.009, v0), P(u + 0.009, v1));
    }
    // the depth scale up the left edge: a tick every 50 m, longer every 200 m
    const rx0 = sx + 4;
    line(thin, [rx0, P(0, 0.1)[1]], [rx0, P(0, 0.97)[1]]);
    for (let d = 0; d <= 1350; d += 50) {
      const y = P(0, vOf(d))[1];
      line(thin, [rx0, y], [rx0 + (d % 200 ? 7 : 16), y]);
    }
    return (paths = { main, thin, dash, P });
  }

  /* ---------- layout: the section on the left, the words on the right (under it on a tall screen) ---------- */
  function geo(w, h, port) {
    if (!port) {
      const sw = Math.min(1000, w - 560);
      return { port, sx: 44, sy: 46, sw, sh: 812, rx: 44 + sw + 50, rr: w - 44 };
    }
    const sh = clamp(h - 840, 600, 1080);
    return { port, sx: 40, sy: 250, sw: w - 80, sh, rx: 50, rr: w - 50 };
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      if (lt >= 0.5) {
        once('go', lt >= legs[0].t0, () => sfx('launch'));
        for (let i = a + 1; i < b; i++) once('st' + i, lt >= arr[i], () => sfx('relay'));
        if (estop) {
          once('es', lt >= estop.t0, () => sfx('ng'));
          once('er', lt >= estop.t1, () => sfx('relay'));
        }
      }
      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { sx, sy, sw, sh } = g,
        tq = quant(lt, 8),
        d = depthAt(tq),
        dq = depthAt(quant(lt, 24)),
        { main, thin, dash, P } = drawing(sx, sy, sw, sh),
        fs = 16;

      /* --- the drawing, printing in from the top in six steps on twos --- */
      const rv = Math.min(1, (Math.floor(lt * 12) + 1) / 6);
      if (lt >= 2 / 24) {
        X.save();
        X.beginPath();
        X.rect(sx - 20, sy - 30, sw + 40, (sh + 30) * rv + 30);
        X.clip();
        pen(A('a'), 2);
        X.stroke(main);
        pen(A('a', 0.6), 1);
        X.stroke(thin);
        pen(A('a', 0.6), 1, [6, 5]);
        X.stroke(dash);
        X.setLineDash([]);
        // the figures on it
        for (let dd = 0; dd <= 1200; dd += 200)
          T(dd ? '−' + dd : '±0', sx + 20, P(0, vOf(dd))[1], FC(14, 700), A('a', 0.8), 'left', 'middle');
        for (const i of [1, 6, 11, 16, 22])
          T(pad(i), sx + sw - 4, P(0, 0.19 + (i - 0.5) * (0.22 / NPL))[1], FC(13, 700), A('a', 0.8), 'right', 'middle');
        T('NERV', ...P(PYR[0] + PYR[3] * 0.42, 0.815), FB(15, 800), A('a'), 'center', 'middle');
        for (let k = 0; k < 5; k++)
          T('B' + pad(k + 1), ...P(0.775, 0.85 + k * 0.02), FC(12, 700), A('a', 0.7), 'left', 'middle');
        [
          [0.012, 'A'],
          [0.988, 'A′'],
        ].forEach(([u, mk]) => T(mk, P(u, 0)[0], P(0, 0.1)[1] - 34, FB(18, 800), A('a'), 'center', 'middle'));
        X.restore();
        SR(sx - 14, sy - 30, sw + 28, sh + 44, A('a'), 1.5);
      }

      /* --- the words --- */
      const [sj, se, sk, sOn] = status(lt),
        nx = nextStop(lt),
        pass = passing(d, lt),
        held = !moving(lt) && lt >= legs[0].t0,
        es = estop && lt >= estop.t0 && lt < estop.t1,
        dk = es ? 'r' : lt >= tA ? 'g' : 'a',
        ds = pad(Math.round(dq), 4),
        { rx, rr: rr2 } = g;
      let y0;
      if (!port) {
        TI('断面', rr2 + 6, 140, FM(196, 900), A('a'), 'right', 'middle');
        cap('BASE CROSS-SECTION', 'ジオフロント 本部断面図   NOT TO SCALE', rr2, 266, 24, 'a', 'right');
        y0 = 380;
      } else {
        TI('断面', w - 40, 130, FM(170, 900), A('a'), 'right', 'middle');
        cap('BASE CROSS-SECTION', 'ジオフロント 本部断面図', 50, 50, 28);
        y0 = sy + sh + 60;
      }
      // the depth: giant figures in outline, solid while the car holds
      if (lt >= 0.25) {
        T('深度', rx, y0, FM(26, 900), A(dk));
        T('DEPTH', rx + 64, y0, FB(20, 900), A(dk), 'left', 'alphabetic', 0.9);
        const dh = port ? 170 : 140,
          f = FB(dh / 0.72, 900),
          dy = y0 + 22 + dh,
          dw = MW(ds, f) * 0.7;
        X.save();
        X.translate(rx - 4, dy);
        X.scale(0.7, 1);
        X.font = f;
        X.textAlign = 'left';
        X.textBaseline = 'alphabetic';
        if (held || lt >= tA) {
          X.fillStyle = A(dk);
          X.fillText(ds, 0, 0);
        } else {
          X.lineJoin = 'round';
          pen(A(dk), 3);
          X.strokeText(ds, 0, 0);
        }
        X.restore();
        T('m', rx + dw + 4, dy, FB(48, 900), A(dk));
        // the status, what the car is passing, the car
        const sy2 = dy + 34;
        lbox(sj, rx, sy2, 34, sk, !!sOn, 'left', null);
        T(se, rx + MW(sj, FM(34, 900)) + 50, sy2 + 25, FB(22, 900), A(sk), 'left', 'middle', 0.9);
        const lines = [
          pass || (lt >= tA ? 'ARRIVED  ' + ST[b].e : 'NEXT  ' + ST[nx].e + '  −' + ST[nx].d + ' m'),
          `CAR ${pad(car)} // ${kind} // LOAD ${load.toLocaleString('en-US')} kg`,
          `ROUTE ${ST[a].e} → ${ST[b].e} // GATE-${pad(gate)}`,
        ];
        lines.forEach((s, i) => T(s, rx, sy2 + 94 + i * 30, FC(21, 700), A(i ? 'a' : sk, i ? 0.85 : 1)));
      }

      if (lt < 0.5) return X.restore();
      /* --- the route, the stops, the car --- */
      const va = ST[a].v,
        vb = ST[b].v,
        vc = vOf(d),
        ahead = route(vc, vb).map(p => P(...p)),
        done = route(va, vc).map(p => P(...p));
      pen(A('g', 0.8), 2, [8, 6]);
      X.beginPath();
      ahead.forEach((p, i) => (i ? X.lineTo(...p) : X.moveTo(...p)));
      X.stroke();
      X.setLineDash([]);
      pen(A('g'), 5);
      X.beginPath();
      done.forEach((p, i) => (i ? X.lineTo(...p) : X.moveTo(...p)));
      X.stroke();
      // the plate the car is passing lights up
      if (moving(lt) && d > 120 && d < 560) {
        const n = clamp(Math.floor(((d - 120) / 440) * NPL), 0, NPL - 1);
        FR(sx, P(0, 0.19 + n * (0.22 / NPL))[1], sw, Math.max(2, sh * (0.22 / NPL) * 0.5), A('w'));
      }
      // the stops' tags, with their leaders
      ST.forEach((st, i) => {
        const [mo, k] = stopState(i, lt),
          [x0, y1] = P(...onShaft(st.v)),
          [x1, y2] = P(st.at[0], st.at[1]),
          col = mo === 2 ? A(k, 0.45) : A(k);
        pen(col, 1);
        L(x0, y1, x1, y2);
        FR(x0 - 4, y1 - 4, 8, 8, col);
        lbox(st.e, x1, y2 - fs * 0.72, fs, mo === 2 ? col : k, mo === 1, st.at[2], '#000');
      });
      // the car: upright, stepping on threes; E-STOP and LOCK tags beside it
      const [cx, cy] = P(...onShaft(vc)),
        cw = 18,
        chh = 26,
        lock = lt >= tL;
      FR(cx - cw / 2 - 3, cy - chh / 2 - 3, cw + 6, chh + 6, '#000');
      FR(cx - cw / 2, cy - chh / 2, cw, chh, es ? (flip(lt, 12) ? A('r') : '#000') : A('w'));
      SR(cx - cw / 2, cy - chh / 2, cw, chh, es ? A('r') : A('w'), 2);
      const rs = vc >= 0.47 && vc < 0.9,
        tx = rs ? cx + 22 : cx - 22,
        ta = rs ? 'left' : 'right';
      if (es) lbox('E-STOP', tx, cy - 14, 18, 'r', flip(lt, 6), ta, '#000');
      else if (lock) lbox('LOCK', cx + 22, cy - 50, 20, 'g', strobe(lt - tL, 24, [3, 3, 3, 3, 3]), 'left', '#000');
      else T('CAR ' + pad(car), tx, cy, FB(16, 900), A('w'), ta, 'middle');
      // sounds
      if (moving(lt) && d > 120 && d < 560) chatS('blip', 1400 + d);
      once('lock', lock, () => (sfx('lock'), sfx('stamp')));
      X.restore();
    },
  });
});
