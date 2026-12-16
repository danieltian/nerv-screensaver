import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, n1, pad, pick, quant, ri, rr, sm, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Base cross-section, NERV version: the terrain contour stack (28217 / 28400: thin green level lines stacked across
   the whole frame, bunching and fanning, white + survey marks on a grid) drawn as a geological section, with the
   signed scale ruler of 23195 (figures and ticks down the left edge) as the depth scale.
   - the ground fills the frame edge to edge in line work: the topsoil's strata as thin wavy green lines; the 22
     armour plates as a band of 22 straight orange lines, each numbered at the right edge (the numbers staggered like
     a ruler's ticks); the rock under them as more green lines that drape over the cavern, a huge arched void the
     lines stop at, its vault and floor bold orange; the headquarters a line-drawn pyramid hatched across; the strata
     under the floor, the lowest level a boxed chamber; the hills at both ends of the surface as stacked contours;
   - the depth ruler down the left edge, signed (+ above the surface, − below), lit white from the surface down to
     the car, a marker at its depth;
   - the lift's route is one bold line (the shaft, the inclined rail across the cavern, the lower shaft) with a tick
     and a boxed tag at each stop; the car is a white boxed tag stepping down it on twos, the line behind it white,
     the plate it is passing lit white across the frame; the tags swap solid and outline as the car reaches them;
   - the depth in giant figures in the cavern, the next stop or what the car is passing under it, the status in the
     corner box (待機 STANDBY, 下降中 DESCENDING, 停止 HOLD, 到着 ARRIVED); the emergency stop (about 30 %) turns the
     readout into a red slab, the route red; it ends on a green LOCK / 固定完了 slab.
   Same random draws, timeline and sounds as the original (geofront.js). */

// the depth scale: section height fraction v ↔ metres (the original's, so the stops keep its depths)
const VT = [0.1, 0.19, 0.41, 0.5, 0.83, 0.97],
  DT = [0, 120, 560, 700, 1150, 1350];
function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
}
const dOf = v => interp(v, VT, DT),
  NPL = 22,
  // the stops
  ST = [
    { v: 0.1, j: '地上', e: 'SURFACE GATE' },
    { v: 0.19, j: '第1装甲板', e: 'ARMOUR 01' },
    { v: 0.41, j: '第22装甲板', e: 'ARMOUR 22' },
    { v: 0.5, j: '地下空洞', e: 'GEOFRONT' },
    { v: 0.8, j: '本部', e: 'HQ LEVEL' },
    { v: 0.965, j: '最深部', e: 'LOWEST LEVEL' },
  ].map(s => ({ ...s, d: Math.round(dOf(s.v)) })),
  DD = ST.map(s => s.d),
  AL = '特殊装甲板 22層  ARMOUR PLATES × 22';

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
    // the original's skyline (drawn there; here only its draws are kept)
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
  // depth at time tt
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
      return nx === i ? [flip(lt, 3) ? 1 : 0, 'w'] : [0, 'a'];
    }
    if (lt < t1) return [flip(lt, 12) ? 1 : 0, 'g'];
    return i === b ? [1, 'g'] : [2, 'a'];
  }
  function status(lt) {
    if (estop && lt >= estop.t0 && lt < estop.t1) return ['緊急停止', 'EMERGENCY STOP', 'r', flip(lt, 6) ? 1 : 0];
    if (lt >= tL) return ['固定完了', 'LOCK', 'g', strobe(lt - tL, 24, [3, 3, 3, 3, 3]) ? 1 : 0];
    if (lt < legs[0].t0) return ['待機', 'STANDBY', 'a', 0];
    if (lt >= tA) return ['到着', 'ARRIVED', 'g', 1];
    if (moving(lt)) return ['下降中', 'DESCENDING', 'w', flip(lt, 2) ? 1 : 0];
    return ['停止', 'HOLD', 'w', 0];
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

  /* ---------- layout: the section edge to edge, the sky over it; the stops' depths ↔ y on a ruler not to scale
     (the armour and the cavern get the room) ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}|${fontKey()}`;
    if (key === gk) return G;
    gk = key;
    let RX, Ys, Y1, Y2, Y3, F, Y5, us, pc, hb;
    if (!port) {
      RX = 84;
      Ys = 150;
      Y1 = 228;
      Y2 = 492;
      Y3 = 562;
      F = 820;
      Y5 = 864;
      us = Math.max(w * 0.3, RX + 330);
      pc = w * 0.71;
      hb = w * 0.13;
    } else {
      RX = 96;
      Ys = clamp(h * 0.155, 230, 310);
      const B = h - 30,
        Hs = B - Ys;
      Y1 = Ys + Hs * 0.085;
      Y2 = Y1 + Hs * 0.27;
      Y3 = Y2 + Hs * 0.06;
      F = Y3 + Hs * 0.425;
      Y5 = B - 36;
      us = w * 0.27;
      pc = w * 0.69;
      hb = w * 0.2;
    }
    const Yhq = F - (port ? 18 : 14),
      // the cavern: a vault the width of the screen standing on the floor (a superellipse, flatter-topped on a tall
      // screen), its ceiling meeting the shaft at the GEOFRONT stop
      cx = w / 2,
      rx = w * (port ? 0.56 : 0.5),
      pw = port ? 3 : 2.5,
      se = x => {
        const u = Math.abs(x - cx) / rx;
        return u >= 1 ? 0 : (1 - u ** pw) ** (1 / pw);
      },
      ry = (F - Y3) / se(us),
      ceil = x => F - ry * se(x),
      // the depth readout's block in portrait: right of the shaft under the vault, over the pyramid (which is set
      // lower on a squat screen to make room)
      pdy = Y3 + 64,
      pdh = port ? Math.min(150, F - ry * 0.25 - 12 - 104 - pdy) : 0,
      // the headquarters: a pyramid on the floor; the HQ stop on its left flank
      ap = port ? Math.max(F - ry * 0.42, pdy + pdh + 116) : F - ry * 0.6,
      fx = pc - (hb * (Yhq - ap)) / (F - ap),
      DY = [Ys, Y1, Y2, Y3, Yhq, Y5],
      yOf = d => {
        let i = 1;
        while (i < DD.length - 1 && d > DD[i]) i++;
        return DY[i - 1] + ((DY[i] - DY[i - 1]) * (d - DD[i - 1])) / (DD[i] - DD[i - 1]);
      },
      // where the ruler's scale compresses (a stretch at under two thirds the metres-to-units of the one above it):
      // its break marks, at the top of each compressed stretch
      brk = [1, 2, 3, 4]
        .filter(i => (DY[i + 1] - DY[i]) / (DD[i + 1] - DD[i]) < ((DY[i] - DY[i - 1]) / (DD[i] - DD[i - 1])) * 0.66)
        .map(i => DY[i]),
      fs = port ? 22 : 19,
      // the depth readout's block: digits dh tall, the label over them, the info line under them
      dh0 = port ? 150 : 140,
      dwOf = z => MW('0000', FB(z / 0.72, 900)) * 0.62 + MW('m', FB(z * 0.42, 900)) * 0.8 + 10,
      slope = (Yhq - Y3) / Math.max(1, fx - us);
    let dx, dy, dh;
    if (!port) {
      dx = RX + 30;
      dh = clamp((dh0 * (us - 50 - dx)) / dwOf(dh0), 70, dh0);
      dy = F - 14 - 26 - 18 - dh - 16 - 30; // the block's top
    } else {
      dh = clamp(pdh, 80, dh0);
      dy = pdy;
      // right of the rail at the block's foot
      const foot = dy + dh + 104;
      dx = Math.max(us + 70, us + (foot - Y3) / slope + 40);
      dh = clamp(Math.min(dh, (dh0 * (w - 40 - dx)) / dwOf(dh0)), 80, dh0);
    }
    return (G = {
      port,
      w,
      h,
      RX,
      Ys,
      Y1,
      Y2,
      Y3,
      F,
      Y5,
      Yhq,
      us,
      pc,
      hb,
      ap,
      fx,
      cx,
      rx,
      ry,
      ceil,
      yOf,
      fs,
      dx,
      dy,
      dh,
      slope,
      brk,
      sp: (Y2 - Y1) / NPL,
      ex: w - (port ? 86 : 90), // where the armour lines end
      // the armour band's name: its box (the plate lit as the car passes it goes round it)
      alab: [port ? w * 0.36 : w * 0.5, (Y1 + Y2) / 2 - fs * 0.72, MW(AL, FM(fs, 900)) + fs * 0.9, fs * 1.45],
    });
  }
  // the car's place on its route at depth d: the shaft, the inclined rail, the lower shaft
  function posOf(g, d) {
    const dC = ST[3].d,
      dH = ST[4].d;
    if (d <= dC) return [g.us, g.yOf(d)];
    if (d <= dH) {
      const f = (d - dC) / (dH - dC);
      return [g.us + (g.fx - g.us) * f, g.Y3 + (g.Yhq - g.Y3) * f];
    }
    return [g.fx, g.yOf(d)];
  }
  function route(g, d0, d1) {
    const p = [posOf(g, d0)];
    for (const d of [ST[3].d, ST[4].d]) if (d > d0 && d < d1) p.push(posOf(g, d));
    p.push(posOf(g, d1));
    return p;
  }
  const plateY = (g, i) => g.Y1 + (i + 0.5) * g.sp;

  /* ---------- the section: everything that stands still, one picture ---------- */
  // a stack of n thin wavy lines filling a band from top(x) to bot(x): each line a fraction of the band, bent by a
  // smooth wave that is strongest mid-band (so the lines bunch and fan as in 28217 but never cross)
  function stack(x0, x1, top, bot, n, seed, amp = 1) {
    const s1 = hash(seed) * 9 + ph,
      s2 = hash(seed + 1.3) * 9 - ph,
      s3 = hash(seed + 2.7) * 50;
    X.beginPath();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        bend = Math.sin(Math.PI * u) * amp;
      for (let x = x0, k = 0; x <= x1 + 6; x += 6, k++) {
        const dl =
            0.13 * Math.sin(x * 0.0042 + s1 + u * 0.8) +
            0.06 * Math.sin(x * 0.0115 + s2 - u * 1.2) +
            0.012 * n1(x * 0.035 + u * 3 + s3),
          y0 = top(x),
          y = y0 + (bot(x) - y0) * (u + dl * bend);
        k ? X.lineTo(x, y) : X.moveTo(x, y);
      }
    }
    X.stroke();
  }
  const board = {};
  function field(g) {
    const { w, h, port, RX, Ys, Y1, Y2, Y3, F, Y5, Yhq, us, pc, hb, ap, fx, ceil, ex } = g;
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}`, () => {
      const lw = port ? 2 : 1.7,
        sw = port ? 22 : 18; // the shafts' cut
      /* the strata: green line stacks */
      X.lineJoin = 'round';
      pen(A('g', 0.85), lw);
      // the hills at both ends of the surface: stacked contours
      X.beginPath();
      for (const side of [0, 1])
        for (let k = 0; k < 5; k++) {
          const hh = (port ? 70 : 58) - k * (port ? 13 : 11),
            reach = w * (port ? 0.3 : 0.17) * (1 - k * 0.12);
          for (let s = 0; s <= 40; s++) {
            const f = s / 40,
              x = side ? w - reach * f : reach * f,
              y = Ys - hh * (1 - sm(f)) - 3 * n1(f * 6 + k + side * 9 + ph);
            s ? X.lineTo(x, y) : X.moveTo(x, y);
          }
        }
      X.stroke();
      stack(
        RX,
        w,
        () => Ys + 6,
        () => Y1 - 6,
        Math.round((Y1 - Ys) / 9),
        1
      );
      // the rock over the cavern, draped on its vault (the lines bunch over its crown)
      stack(
        RX,
        w,
        () => Y2 + 4,
        x => Math.min(F, ceil(x)) - 4,
        port ? 16 : 12,
        2,
        0.8
      );
      // the rock under the floor, off the foot of the screen
      stack(
        RX,
        w,
        () => F + 6,
        () => h + 12,
        Math.round((h - F) / 10),
        3
      );
      /* the armour: 22 straight lines, numbered at the right edge in two staggered columns */
      const sp = g.sp,
        nf = clamp(sp * 1.25, 14, 18);
      pen(A('a'), port ? 3.5 : 3);
      X.beginPath();
      for (let i = 0; i < NPL; i++) {
        const y = plateY(g, i);
        X.moveTo(RX, y);
        X.lineTo(i % 2 ? ex + 34 : ex, y);
      }
      X.stroke();
      for (let i = 0; i < NPL; i++)
        T(pad(i + 1), i % 2 ? ex + 40 : ex + 6, plateY(g, i), FB(nf, 900), A('a'), 'left', 'middle', 0.9);
      // the surface
      pen(A('a'), 4);
      X.beginPath();
      X.moveTo(RX, Ys);
      X.lineTo(w, Ys);
      X.stroke();
      /* the shafts and the rail cut through it all */
      pen('#000', sw);
      X.lineJoin = 'miter';
      X.beginPath();
      X.moveTo(us, Ys - 2);
      X.lineTo(us, Y3);
      X.lineTo(fx, Yhq);
      X.lineTo(fx, Y5);
      X.stroke();
      /* the cavern: the void, its vault and floor bold */
      X.fillStyle = '#000';
      X.beginPath();
      X.moveTo(0, F);
      for (let x = 0; x <= w; x += 6) X.lineTo(x, Math.min(F, ceil(x)));
      X.lineTo(w, F);
      X.closePath();
      X.fill();
      // the route over the void again (the cut above took the vault's line away under it)
      pen(A('a'), port ? 5 : 4);
      X.beginPath();
      for (let x = 0; x <= w; x += 6) x ? X.lineTo(x, Math.min(F, ceil(x))) : X.moveTo(x, Math.min(F, ceil(x)));
      X.stroke();
      pen(A('a'), port ? 5 : 4);
      X.beginPath();
      X.moveTo(0, F);
      X.lineTo(w, F);
      X.stroke();
      // the headquarters: a line-drawn pyramid, hatched across
      X.save();
      X.beginPath();
      X.moveTo(pc, ap);
      X.lineTo(pc + hb, F);
      X.lineTo(pc - hb, F);
      X.closePath();
      X.clip();
      pen(A('a', 0.8), 1.5);
      X.beginPath();
      for (let y = ap + 8; y < F; y += port ? 10 : 8) {
        X.moveTo(pc - hb, y);
        X.lineTo(pc + hb, y);
      }
      X.stroke();
      X.restore();
      pen(A('a'), port ? 4 : 3.5);
      X.beginPath();
      X.moveTo(pc, ap);
      X.lineTo(pc + hb, F);
      X.lineTo(pc - hb, F);
      X.closePath();
      X.stroke();
      // its name beside the right flank
      lbox('本部 NERV HQ', pc + hb * 0.3 + 14, ap + (F - ap) * 0.3 - g.fs * 0.72, g.fs, 'a', false, 'left', '#000');
      // the lowest level: a boxed chamber at the foot of the lower shaft
      const cw = port ? 130 : 110,
        chh = port ? 38 : 30;
      FR(fx - cw / 2, Y5 - chh / 2, cw, chh, '#000');
      SR(fx - cw / 2, Y5 - chh / 2, cw, chh, A('a'), 3);
      /* the ruler: signed depth figures down the left edge (23195), a tick every 50 m, a figure and a long tick every
         100 m unless it would come within 30 units of the last one drawn (where the scale compresses); not to scale,
         so each compressed stretch opens with a break mark */
      FR(0, 0, RX, h, '#000');
      const rf = port ? 17 : 15,
        figs = [];
      for (let d = -400, ly = -99; d <= 1500; d += 100) {
        const y = g.yOf(d);
        if (y < 12 || y > h - 12 || y - ly < 30) continue;
        ly = y;
        figs.push(d);
      }
      pen(A('a'), 2);
      X.beginPath();
      X.moveTo(RX - 3, 0);
      X.lineTo(RX - 3, h);
      for (let d = -400; d <= 1500; d += 50) {
        const y = g.yOf(d);
        if (y < 6 || y > h - 6) continue;
        X.moveTo(RX - 3, y);
        X.lineTo(RX - (figs.includes(d) ? 16 : 9), y);
      }
      X.stroke();
      for (const d of figs)
        T(
          d ? (d < 0 ? '+' : '−') + Math.abs(d) : '±0',
          RX - 20,
          g.yOf(d),
          FB(rf, 900),
          A('a'),
          'right',
          'middle',
          0.86
        );
      // the break marks: the ruler cut, two slanted strokes across the cut
      for (const y of g.brk) {
        FR(RX - 8, y - 5, 10, 10, '#000');
        pen(A('a'), 2.5);
        X.beginPath();
        X.moveTo(RX - 13, y - 2);
        X.lineTo(RX + 7, y - 9);
        X.moveTo(RX - 13, y + 9);
        X.lineTo(RX + 7, y + 2);
        X.stroke();
      }
      /* the bands' names */
      lbox('地層 STRATA', w * (port ? 0.56 : 0.62), (Ys + Y1) / 2 - g.fs * 0.72, g.fs, 'g', false, 'left', '#000');
      lbox(AL, ...g.alab.slice(0, 2), g.fs, 'a', false, 'left', '#000');
      /* the survey marks: white + crosses on a grid, as 28217's */
      pen(A('w', 0.85), 2);
      X.beginPath();
      const cl = port ? 16 : 14;
      for (const fxu of [0.13, 0.9])
        for (const fyu of port ? [0.08, 0.3, 0.52, 0.74, 0.95] : [0.07, 0.36, 0.64, 0.93]) {
          const x = RX + (w - RX) * fxu,
            y = h * fyu;
          X.moveTo(x - cl, y);
          X.lineTo(x + cl, y);
          X.moveTo(x, y - cl);
          X.lineTo(x, y + cl);
        }
      X.stroke();
    });
  }

  // a corner box: a small label, then the word large
  function corner(lab, word, x, y, fs, k, fill, al) {
    const f1 = FM(fs * 0.62, 900),
      f2 = FB(fs * 1.12, 900),
      w1 = MW(lab, f1),
      w2 = MW(word, f2) * 0.84,
      p = fs * 0.45,
      bw = w1 + w2 + p * 3,
      bh = fs * 1.6,
      bx = al === 'right' ? x - bw : x,
      c = fill ? '#000' : A(k);
    if (fill) FR(bx, y, bw, bh, A(k));
    else {
      FR(bx, y, bw, bh, '#000');
      SR(bx + 1.5, y + 1.5, bw - 3, bh - 3, A(k), Math.max(2, fs * 0.1));
    }
    TI(lab, bx + p, y + bh * 0.62, f1, c, 'left', 'middle');
    TI(word, bx + p * 2 + w1, y + bh * 0.56, f2, c, 'left', 'middle', 0.84);
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const tq = quant(lt, 12),
        d = depthAt(tq),
        dq = depthAt(quant(lt, 24)),
        lock = lt >= tL;
      if (lt >= 0.5) {
        once('go', lt >= legs[0].t0, () => sfx('launch'));
        for (let i = a + 1; i < b; i++) once('st' + i, lt >= arr[i], () => sfx('relay'));
        if (estop) {
          once('es', lt >= estop.t0, () => sfx('ng'));
          once('er', lt >= estop.t1, () => sfx('relay'));
        }
        if (moving(lt) && d > 120 && d < 560) chatS('blip', 1400 + d);
        once('lock', lock, () => (sfx('lock'), sfx('stamp')));
      }
      const { w, h, port } = stage(),
        g = geo(w, h, port),
        es = estop && lt >= estop.t0 && lt < estop.t1,
        [sj, se, sk, sOn] = status(lt),
        fs = g.fs,
        on = lt >= 0.5 && (lt >= 0.75 || flip(lt, 12));

      /* --- the section, printing in from the top in six steps on twos --- */
      putBoard(field(g), Math.min(1, (Math.floor(lt * 12) + 1) / 6));

      // the plate the car is passing lights white, the width of the screen, its number solid
      if (moving(lt) && d > 120 && d < 560) {
        const n = clamp(Math.floor(((d - 120) / 440) * NPL), 0, NPL - 1),
          y = plateY(g, n),
          sw = port ? 22 : 18,
          nf = clamp(g.sp * 1.25, 14, 18),
          nx = n % 2 ? g.ex + 40 : g.ex + 6,
          e = n % 2 ? g.ex + 34 : g.ex;
        FR(g.RX, y - 2.5, g.us - sw / 2 - g.RX, 5, A('w'));
        const [lx, ly, lw, lh] = g.alab,
          under = y > ly - 3 && y < ly + lh + 3;
        if (under) {
          FR(g.us + sw / 2, y - 2.5, lx - 2 - g.us - sw / 2, 5, A('w'));
          FR(lx + lw + 2, y - 2.5, e - lx - lw - 2, 5, A('w'));
        } else FR(g.us + sw / 2, y - 2.5, e - g.us - sw / 2, 5, A('w'));
        FR(nx - 3, y - nf * 0.62, MW(pad(n + 1), FB(nf, 900)) * 0.9 + 6, nf * 1.24, A('w'));
        T(pad(n + 1), nx, y, FB(nf, 900), '#000', 'left', 'middle', 0.9);
      }

      /* --- the ruler, lit from the surface down to the car, a marker at its depth --- */
      if (lt >= 0.5) {
        const y = g.yOf(d),
          k = es ? 'r' : lock ? 'g' : 'w';
        // (cut at the ruler's break marks)
        let y0 = g.Ys;
        for (const yb of g.brk)
          if (yb < y) {
            FR(g.RX - 1, y0, 6, Math.max(0, yb - 6 - y0), A(k));
            y0 = yb + 6;
          }
        FR(g.RX - 1, y0, 6, Math.max(0, y - y0), A(k));
        X.fillStyle = A(k);
        X.beginPath();
        X.moveTo(g.RX + 6, y);
        X.lineTo(g.RX + 22, y - 9);
        X.lineTo(g.RX + 22, y + 9);
        X.closePath();
        X.fill();
      }

      /* --- the route: one bold line, white behind the car, orange ahead (red while stopped) --- */
      const lw = port ? 8 : 6;
      if (on) {
        const d0 = ST[a].d,
          d1 = ST[b].d,
          line = (pts, c, wd) => {
            pen(c, wd);
            X.lineJoin = 'miter';
            X.beginPath();
            pts.forEach((p, i) => (i ? X.lineTo(...p) : X.moveTo(...p)));
            X.stroke();
          };
        line(route(g, d0, d1), A(es ? 'r' : 'a'), lw);
        if (d > d0) line(route(g, d0, d), A(es ? 'r' : lock ? 'g' : 'w'), lw + 2);
      }

      /* --- the stops: a tick across the route and a boxed tag each, solid or outlined as the car reaches it --- */
      ST.forEach((st, i) => {
        const [mo, k] = stopState(i, lt),
          [x, y] = posOf(g, st.d),
          c = mo === 2 ? A(k, 0.55) : A(k),
          s = `${st.d ? '−' + st.d : '±0'}  ${st.e}`,
          tl = port ? 20 : 16;
        // the tick across the line
        FR(x - tl, y - 2.5, tl * 2, 5, c);
        // clear of the car's tag, which rides the line
        let tx = x + (port ? 66 : 56),
          ty = y - fs * 0.72,
          al = 'left';
        if (i === 0) ty = g.Ys - fs * 1.45 - 14;
        if (i === 3) ty -= 8; // over the vault's line, clear of the car on the rail
        if (i === 4) {
          tx = x + tl + 14;
          ty = y - fs * 1.45 - 24;
        }
        if (i === 5) tx = x + (port ? 76 : 66);
        if (mo === 2) lbox(s, tx, ty, fs, c, false, al, '#000');
        else lbox(s, tx, ty, fs, k, mo === 1, al, '#000');
      });

      /* --- the car: a white boxed tag on the line, stepping on twos --- */
      if (lt >= 0.5) {
        const [cx, cy] = posOf(g, d),
          cf = port ? 22 : 18,
          s = 'CAR ' + pad(car),
          cw = MW(s, FB(cf, 900)) * 0.9 + cf,
          ch = cf * 1.5,
          k = es ? (flip(lt, 12) ? 'r' : 'w') : lock ? 'g' : 'w';
        FR(cx - cw / 2 - 4, cy - ch / 2 - 4, cw + 8, ch + 8, '#000');
        FR(cx - cw / 2, cy - ch / 2, cw, ch, A(k));
        TI(s, cx, cy + cf * 0.04, FB(cf, 900), '#000', 'center', 'middle', 0.9);
      }

      /* --- the title and the status box --- */
      const m = port ? 40 : 34,
        tf = port ? 28 : 26,
        ty0 = port ? 40 : 26;
      cap(
        'BASE CROSS-SECTION',
        `ジオフロント 本部断面図   CAR ${pad(car)} // ${kind}  ${load.toLocaleString('en-US')} kg   GATE-${pad(gate)}`,
        g.RX + 24,
        ty0,
        tf
      );
      corner(sj, se, w - m, ty0, port ? 30 : 28, sk, !!sOn, 'right');

      /* --- the depth, giant; a red slab on the emergency stop, a green LOCK slab at the end --- */
      if (lt >= 0.25) {
        const { dx, dy, dh } = g,
          ds = pad(Math.round(dq), 4),
          f = FB(dh / 0.72, 900),
          dw = MW(ds, f) * 0.62,
          uf = FB(dh * 0.42, 900),
          bw = dw + MW('m', uf) * 0.8 + 10,
          lockOn = lock && strobe(lt - tL, 24, [3, 3, 3, 3, 3]),
          esOn = es && flip(lt - estop.t0, 4),
          slab = lockOn ? 'g' : esOn ? 'r' : null,
          dk = es ? 'r' : lt >= tA ? 'g' : 'w',
          c = slab ? '#000' : A(dk),
          lc = slab ? '#000' : A(es ? 'r' : lock ? 'g' : 'a'),
          by = dy + 30 + dh, // the digits' baseline
          pw = Math.max(bw, 260) + 36,
          phh = dh + 30 + 18 + 26 + 30;
        FR(dx - 18, dy - 16, pw, phh, slab ? A(slab) : '#000');
        if (!slab && (es || lock)) SR(dx - 16, dy - 14, pw - 4, phh - 4, A(es ? 'r' : 'g'), 3);
        const lab = es ? '緊急停止  EMERGENCY STOP' : lock ? '固定完了  LOCK' : '深度  DEPTH',
          lf = port ? 24 : 22;
        TI(lab, dx, dy + lf * 0.5, FB(lf, 900), lc, 'left', 'middle', 0.9);
        T(ds, dx - dh * 0.03, by, f, c, 'left', 'alphabetic', 0.62);
        TI('m', dx + dw + 6, by, uf, c, 'left', 'alphabetic', 0.8);
        // what the car is passing, or the next stop
        const nx = nextStop(lt),
          pass = passing(d, lt),
          rd = lt >= tA ? `ARRIVED  ${ST[b].e}  −${ST[b].d} m` : pass || `NEXT  ${ST[nx].e}  −${ST[nx].d} m`;
        if (slab) T(rd, dx, by + 18 + 13, FB(18, 900), '#000', 'left', 'middle', 0.9);
        else lbox(rd, dx, by + 18, 18, es ? 'r' : lt >= tA ? 'g' : 'a', false, 'left', '#000');
      }
      X.restore();
    },
  });
});
