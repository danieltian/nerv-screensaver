import { X } from '../core/canvas.js';
import { chance, clamp, flip, fw, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
const prof = u => {
  const a = 0.28,
    v = 1 / (1 - a);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < a) return (0.5 * v * u * u) / a;
  if (u < 1 - a) return 0.5 * v * a + v * (u - a);
  return 1 - (0.5 * v * (1 - u) ** 2) / a;
};
const LV = [
  ['SURFACE', '地上', 'SURF'],
  ...Array.from({ length: 7 }, (_, i) => [`LEVEL ${i + 1}`, `第${fw(i + 1)}層`, `L${i + 1}`]),
  ['CAGE DECK', 'ケージ', 'CAGE'],
];
const CARGO = [
  'LCL TANK',
  'N2 CYLINDER',
  'CABLE DRUM',
  'COOLANT PACK',
  'FUEL CELL',
  'BATTERY UNIT',
  'RELAY RACK',
  'SENSOR POD',
  'MAGI BOARD',
  'MED SUPPLY',
  'FOOD STORES',
  'TOOL CART',
  'SPARE PUMP',
  'AMMO CRATE',
  'STEEL BEAM',
  'GENERATOR',
  'FILTER BANK',
  'SEAL PLATE',
];

/* Freight elevators, NERV version: the tall labelled columns (21233, 111157: tall thin ladders with words stacked
   beside them).
   - one tall thin column per shaft, a rung at each landing (part even spacing, part true depth, as the original),
     the levels named down the left; the shaft's number over it;
   - each car a solid block riding its hoist cable: outlined while parked, flashing as the doors close, solid
     yellow running, one white cel as it lands, then green; a yellow bracket blinks at its destination;
   - beside each car, riding with it, its job: the route, the cargo, the load;
   - the emergency brake (?v=brake|clean as the original): the car red, swapping with black, every other moving car
     HOLDs (outlined) and the status swaps red ↔ black, then BRAKE RELEASED;
   - the status boxed in the top right corner, and a giant count of the cars at their destination.
   Same cars, jobs, timing and sounds as the original (freight.js). */
EVN('freight', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    brake = pin === 'brake' || (pin !== 'clean' && chance(0.45)),
    grp = pick(['A', 'B', 'C', 'D', 'F']),
    route = ri(1, 6),
    clk0 = ri(3, 50) * 60 + ri(0, 59),
    NL = LV.length,
    dep = [0];
  for (let i = 1; i < NL; i++) dep.push(dep[i - 1] + ri(6, 15) * 10);
  const fy = dep.map((d, i) => 0.62 * (i / (NL - 1)) + 0.38 * (d / dep[NL - 1]));
  const n = pick([6, 7, 7, 8, 8]),
    CAP = 8.4,
    cargo = () => ({ cg: `${pick(CARGO)} ${pad(ri(1, 48))}`, ld: rr(4, 96) }),
    cars = Array.from({ length: n }, (_, k) => {
      const s0 = ri(0, NL - 1);
      let d;
      do d = ri(0, NL - 1);
      while (Math.abs(d - s0) < 2);
      return { k, no: k + 1, s0, legs: [{ a: s0, b: d, ...cargo() }], key: Math.abs(d - s0) + rr(-3, 3) };
    });
  const legT = (g, tC) => {
    g.tC = snap(tC);
    g.tGo = g.tC + 10 * AF;
    const lv = Math.abs(g.b - g.a);
    g.Tm = snap(Math.max(0.4 + lv * 0.3, Math.min(0.45 + lv * rr(0.5, 0.66), CAP - g.tGo)));
    g.tArr = g.tGo + g.Tm;
    g.tDone = g.tArr + 8 * AF;
  };
  let td = rr(0.4, 0.65);
  cars
    .slice()
    .sort((p, q) => q.key - p.key)
    .forEach(c => {
      legT(c.legs[0], td);
      td += rr(0.28, 0.55);
    });
  for (const c of cars) {
    const g0 = c.legs[0];
    if (g0.tDone > 5.2 || !chance(0.5)) continue;
    let d;
    do d = ri(0, NL - 1);
    while (Math.abs(d - g0.b) < 1);
    const g1 = { a: g0.b, b: d, ...cargo() };
    legT(g1, g0.tDone + rr(0.6, 1.0));
    if (g1.tArr <= CAP + 0.05) c.legs.push(g1);
  }
  const jobs = cars.flatMap(c => c.legs.map((g, i) => ({ c, g, i }))).sort((p, q) => p.g.tC - q.g.tC);
  jobs.forEach((j, i) => (j.no = i + 1));
  let bc = null,
    tB = 1e9,
    HB = 0;
  if (brake) {
    bc = cars.reduce((p, q) => (q.legs[0].Tm > p.legs[0].Tm ? q : p));
    const g = bc.legs[0];
    tB = snap(g.tGo + g.Tm * rr(0.42, 0.56));
    HB = snap(rr(1.5, 1.9));
  }
  const tR = tB + HB,
    mt = lt => (lt < tB ? lt : lt < tR ? tB : lt - HB),
    tAllM = Math.max(...jobs.map(j => j.g.tDone)),
    tAll = tAllM + HB,
    held = lt => lt >= tB && lt < tR;
  void clk0;
  function carAt(c, lt) {
    const m = mt(quant(lt, 12));
    let f = fy[c.s0],
      st = 'park',
      li = -1,
      dir = 0;
    for (let i = 0; i < c.legs.length; i++) {
      const g = c.legs[i];
      if (m < g.tC) break;
      li = i;
      dir = g.b > g.a ? 1 : -1;
      if (m < g.tGo) {
        st = 'close';
        f = fy[g.a];
        break;
      }
      if (m < g.tArr) {
        st = 'run';
        f = lerp(fy[g.a], fy[g.b], prof((m - g.tGo) / g.Tm));
        break;
      }
      f = fy[g.b];
      dir = 0;
      if (m < g.tArr + AF) st = 'white';
      else if (m < g.tDone) st = 'open';
      else st = i < c.legs.length - 1 ? 'dwell' : 'done';
      if (st !== 'dwell') break;
    }
    if (held(lt) && (st === 'run' || st === 'close')) st = c === bc ? 'ebrk' : 'hold';
    const g = c.legs[Math.max(0, li)];
    return { f, st, li, dir, g, ph: flip(lt, 12) ? 1 : 0 };
  }
  function bandState(lt, anyGo) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (held(lt)) return { mode: 'brake', inv: flip(lt - tB, 5), k: 'r' };
    if (brake && lt >= tR && lt < tR + 0.9) return { mode: 'resume', inv: false, k: 'b' };
    return { mode: anyGo ? 'run' : 'stby', inv: false, k: 'a' };
  }
  const BW = {
    fin: ['ALL CARS AT DESTINATION', '搬送完了'],
    brake: [`EMERGENCY BRAKE // CAR ${bc ? pad(bc.no) : '00'} // ALL CARS HOLD`, '非常制動'],
    resume: ['BRAKE RELEASED // RESUMING', '運転再開'],
    run: ['TRANSPORT IN PROGRESS', '搬送中'],
    stby: ['DISPATCH STANDBY', '発車待機'],
  };
  const CK = { park: 'a', close: 'a', run: 'b', hold: 'b', ebrk: 'r', white: 'w', open: 'g', dwell: 'g', done: 'g' };

  return flickered({
    dur: Math.max(9.5, tAll + 2.4),
    draw(lt) {
      const m = mt(lt);
      once('in', true, () => sfx('stat'));
      once('lift', m >= Math.min(...jobs.map(j => j.g.tGo)), () => sfx('launch'));
      jobs.forEach((j, i) => {
        once('c' + i, m >= j.g.tC, () => chatS('relay'));
        once('a' + i, m >= j.g.tArr, () => chatS('lock'));
      });
      if (brake) {
        once('brk', lt >= tB, () => (sfx('alarm'), sfx('ng')));
        once('res', lt >= tR, () => sfx('relay'));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const { w, h, port } = stage(),
        S = cars.map(c => carAt(c, lt)),
        O = A('a'),
        M = port ? 36 : 48,
        // the levels' names at the left, the shafts, the count at the right (under them in portrait)
        lw = port ? 112 : 150,
        rw = port ? 0 : Math.round(clamp(w * 0.2, 250, 330)),
        sx0 = M + lw,
        sx1 = w - M - rw - (port ? 34 : 0),
        sw = (sx1 - sx0) / n,
        cw = clamp(sw * 0.3, 26, 40),
        top = port ? 400 : 196,
        bot = port ? Math.min(h - 420, 1520) : 836,
        cy0 = top + 30,
        cy1 = bot - 30,
        yOf = f => cy0 + f * (cy1 - cy0),
        chh = clamp((cy1 - cy0) * 0.064, 30, 60),
        cxOf = k => sx0 + k * sw + cw / 2 + 6;

      // ---- the corners: the title, the status ----
      cap(
        'FREIGHT ELEVATORS',
        `貨物昇降機   GROUP ${grp} // ROUTE ${route} // ${n} SHAFTS`,
        M,
        port ? 56 : 30,
        port ? 28 : 24
      );
      const b = bandState(
          lt,
          S.some(s => s.st !== 'park')
        ),
        [ben, bjp] = BW[b.mode],
        bfs = port ? 26 : 24,
        bx = port ? M : w - M,
        by = port ? 190 : 30,
        bal = port ? 'left' : 'right';
      lbox(ben, bx, by, bfs, b.k, !!b.inv, bal, '#000');
      T(bjp, bx, by + bfs * 2.35, FM(bfs * 0.8), A(b.k), bal);

      // ---- the levels down the left: name and depth at each landing ----
      const nf = FB(port ? 19 : 17, 900),
        df = FC(port ? 15 : 13, 700);
      for (let i = 0; i < NL; i++) {
        const y = yOf(fy[i]);
        T(LV[i][0], sx0 - 18, y + 2, nf, O, 'right', 'middle', 0.85);
        T(
          i ? '-' + pad(dep[i], 4) + 'm' : '±0000m',
          sx0 - 18,
          y + (port ? 20 : 17),
          df,
          A('a', 0.7),
          'right',
          'middle'
        );
      }

      // ---- the shafts: a tall thin column each, a rung at every landing ----
      pen(O, 2);
      X.beginPath();
      for (let k = 0; k < n; k++) {
        const x = cxOf(k) - cw / 2;
        X.rect(x - 4, top, cw + 8, bot - top);
        for (let i = 0; i < NL; i++) {
          const y = yOf(fy[i]);
          X.moveTo(x - 4, y + chh / 2);
          X.lineTo(x - 16, y + chh / 2);
        }
      }
      X.stroke();
      pen(A('a', 0.35), 1.5);
      X.beginPath();
      for (let k = 0; k < n; k++) {
        const x = cxOf(k) - cw / 2;
        for (let i = 0; i < NL; i++) {
          const y = yOf(fy[i]) + chh / 2;
          X.moveTo(x - 4, y);
          X.lineTo(x + cw + 4, y);
        }
      }
      X.stroke();

      // ---- the cars, their cables, their destinations and their jobs beside them ----
      const blink = flip(lt, 6),
        hf = FB(port ? 26 : 24, 900),
        rf = FB(port ? 18 : 19, 900),
        gf = FC(port ? 16 : 16, 700);
      cars.forEach((c, k) => {
        const s = S[k],
          cx = cxOf(k),
          y = yOf(s.f),
          col = A(CK[s.st]),
          mv = s.st === 'close' || s.st === 'run' || s.st === 'hold' || s.st === 'ebrk';
        T(pad(c.no), cx, top - 14, hf, mv ? A('b') : O, 'center', 'alphabetic', 0.85);
        // the hoist cable
        FR(cx - 1, top, 2, y - chh / 2 - top, A('a', 0.6));
        // the destination bracket
        if (mv) {
          const ty = yOf(fy[s.g.b]),
            x0 = cx - cw / 2 - 12,
            x1 = cx + cw / 2 + 12;
          pen(A('b'), 3);
          X.beginPath();
          X.moveTo(x0 + 8, ty - chh / 2 - 6);
          X.lineTo(x0, ty - chh / 2 - 6);
          X.lineTo(x0, ty + chh / 2 + 6);
          X.lineTo(x0 + 8, ty + chh / 2 + 6);
          X.moveTo(x1 - 8, ty - chh / 2 - 6);
          X.lineTo(x1, ty - chh / 2 - 6);
          X.lineTo(x1, ty + chh / 2 + 6);
          X.lineTo(x1 - 8, ty + chh / 2 + 6);
          if (blink) X.stroke();
        }
        // the car
        const solid =
          s.st !== 'park' && s.st !== 'hold' && !(s.st === 'close' && !s.ph) && !(s.st === 'ebrk' && !flip(lt - tB, 5));
        if (solid) FR(cx - cw / 2, y - chh / 2, cw, chh, col);
        else SR(cx - cw / 2 + 1, y - chh / 2 + 1, cw - 2, chh - 2, col, 2.5);
        // its job, riding beside it
        const lx = cx + cw / 2 + 12,
          g = s.g,
          ly = clamp(y - chh / 2 + 4, top + 4, bot - 70),
          words = g.cg.split(' '),
          ln = [
            LV[g.a][2] + '▶' + LV[g.b][2],
            words.slice(0, -1).join(' '),
            words[words.length - 1] + '  ' + g.ld.toFixed(1) + 't',
          ];
        if (s.li >= 0 || s.st === 'park') {
          T(
            s.st === 'ebrk' ? 'E-BRK' : s.st === 'hold' ? 'HOLD' : ln[0],
            lx,
            ly + 12,
            rf,
            s.st === 'ebrk' ? A('r') : col,
            'left',
            'middle',
            0.85
          );
          if (!port && sw - cw - 18 >= 84) T(ln[1], lx, ly + 34, gf, A('a', 0.85), 'left', 'middle', 0.9);
          T(port ? g.ld.toFixed(1) + 't' : ln[2], lx, ly + (port ? 32 : 54), gf, A('a', 0.85), 'left', 'middle', 0.9);
        }
      });

      // ---- the count: the cars at their destination, giant ----
      const at = S.filter((s, k) => s.li === cars[k].legs.length - 1 && (s.st === 'open' || s.st === 'done')).length,
        mov = S.filter(s => s.st === 'run').length,
        done = lt >= tAll,
        gh = port ? 190 : Math.min(200, rw * 0.62),
        gx = port ? w / 2 : w - M,
        gy = port ? h - 120 : 640,
        gal = port ? 'center' : 'right';
      T('AT DESTINATION  到着', gx, gy - gh - (port ? 60 : 56), FB(port ? 24 : 21, 900), O, gal);
      big(pad(at), port ? gx - 20 : gx, gy, gh, A(done ? 'g' : 'b'), 'right');
      big(
        '/ ' + pad(n),
        port ? gx - 20 : gx,
        gy + (port ? 0 : 74),
        port ? gh * 0.5 : 60,
        A(done ? 'g' : 'a'),
        port ? 'left' : 'right'
      );
      T(
        'IN MOTION  ' + pad(mov) + '     JOBS  ' + pad(jobs.length),
        gx,
        gy + (port ? 56 : 120),
        FB(port ? 22 : 19, 900),
        O,
        gal
      );
      X.restore();
    },
  });
});
