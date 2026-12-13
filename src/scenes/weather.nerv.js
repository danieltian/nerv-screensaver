import { X } from '../core/canvas.js';
import { TAU, chance, clamp, fbm, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, L, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  rnd = t => Math.round(t * 24) * AF,
  NL = 64,
  NP = 40,
  RAD = Math.PI / 180;

/* Atmospheric data, NERV version: the field lines with numbers at the corners (9694 / 10062: a ruler up the left,
   level lines green above the zero line and orange under it, curving field lines across them, and four signed
   eight-place numbers in the corners). The line-of-fire map is that field: the ruler counts km north and south of
   the firing point, the level lines run across, the isobars (every 2 hPa) are the curving lines with the low and
   high marked 低 / 高, the coast a heavier line, the line of fire dashed from the firing point to the target, the
   eight weather stations small boxes that light as they report; the four corners carry the line of fire's
   temperature, pressure, humidity and air density, rolling while they are measured.
   - the correction is the hero: AZ and EL in giant figures (the wind's direction and speed while they are
     measured), the five terms (wind, air density, temperature, humidity, earth rotation) as a row of boxes that
     compute and lock one by one, a white cel each, the total stepping on;
   - in about 45 % of showings (?v=gust|calm) a station on the line of fire reports a gust: WIND SHIFT, the wind
     readouts jump and the wind term recalculates;
   - then the corrected line of fire steps across the map in six drawings on twos and the status box ends on
     CORRECTION APPLIED / 補正値確定.
   Same weather, stations, terms, timeline and sounds as the original (weather.js). */

// contour segments [x0, y0, x1, y1] (in 0–1) of a field sampled on an (n+1)² grid, by marching squares
const TB = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [
    [3, 0],
    [2, 1],
  ],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [
    [3, 2],
    [0, 1],
  ],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];
function contour(F, n, lev) {
  const S = [],
    N1 = n + 1;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = F[j * N1 + i],
        b = F[j * N1 + i + 1],
        c = F[(j + 1) * N1 + i + 1],
        d = F[(j + 1) * N1 + i],
        k = (a > lev ? 8 : 0) | (b > lev ? 4 : 0) | (c > lev ? 2 : 0) | (d > lev ? 1 : 0);
      if (!k || k === 15) continue;
      const e = q =>
        q === 0
          ? [(i + (lev - a) / (b - a)) / n, j / n]
          : q === 1
            ? [(i + 1) / n, (j + (lev - b) / (c - b)) / n]
            : q === 2
              ? [(i + (lev - d) / (c - d)) / n, (j + 1) / n]
              : [i / n, (j + (lev - a) / (d - a)) / n];
      for (const [p, q] of TB[k]) S.push([...e(p), ...e(q)]);
    }
  return S;
}
const sgn = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? '' : v < 0 ? '-' : '+') + Math.abs(v).toFixed(d);
// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

EVN('weather', { tv: 1.1, eoe: 0.9, rb: 1.2 }, 'plan', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    gust = pin === 'gust' || (pin !== 'calm' && chance(0.45)),
    clk0 = ri(1, 50) * 60 + ri(0, 59),
    fp = [rr(0.12, 0.24), rr(0.52, 0.64)],
    tg = [rr(0.76, 0.88), rr(0.36, 0.48)],
    lofD = Math.hypot(tg[0] - fp[0], tg[1] - fp[1]),
    brg = (Math.atan2(tg[0] - fp[0], -(tg[1] - fp[1])) / RAD + 360) % 360,
    rngKm = rr(9, 22),
    kmW = rngKm / lofD,
    tC = rr(12, 31),
    rh = ri(45, 94),
    pr = rr(996, 1018),
    wd0 = rr(0, 360),
    ws0 = rr(2.5, 8.5),
    wdG = (wd0 + rr(18, 35) * pick([-1, 1]) + 360) % 360,
    wsG = ws0 * rr(1.7, 2.1) + 2,
    es = 6.1078 * Math.pow(10, (7.5 * tC) / (tC + 237.3)),
    rho = (pr * 100 - 0.378 * (rh / 100) * es * 100) / (287.05 * (tC + 273.15));
  const lo = [rr(0.5, 2), rr(0.5, 2)],
    cdir = rr(0, TAU),
    landF = (x, y) =>
      fbm(x * 2.3 + lo[0], y * 2.3 + lo[1]) * 0.9 + 1.2 * ((x - 0.5) * Math.cos(cdir) + (y - 0.5) * Math.sin(cdir));
  const lift = Math.max(0, 0.16 - landF(...fp));
  const LF = new Float32Array((NL + 1) ** 2);
  for (let j = 0; j <= NL; j++) for (let i = 0; i <= NL; i++) LF[j * (NL + 1) + i] = landF(i / NL, j / NL) + lift;
  const coast = contour(LF, NL, 0);
  const low = [rr(0.05, 0.95), rr(0.05, 0.95)],
    high = [1 - low[0] + rr(-0.15, 0.15), 1 - low[1] + rr(-0.15, 0.15)],
    dL = rr(9, 16),
    dH = rr(5, 9),
    pg = [rr(-3, 3), rr(-3, 3)],
    pf0 = (x, y) =>
      -dL * Math.exp(-((x - low[0]) ** 2 + (y - low[1]) ** 2) / 0.09) +
      dH * Math.exp(-((x - high[0]) ** 2 + (y - high[1]) ** 2) / 0.12) +
      pg[0] * x +
      pg[1] * y;
  let lofMean = 0;
  for (let k = 0; k <= 10; k++)
    lofMean += pf0(fp[0] + ((tg[0] - fp[0]) * k) / 10, fp[1] + ((tg[1] - fp[1]) * k) / 10) / 11;
  const pf = (x, y) => pr + pf0(x, y) - lofMean,
    PF = new Float32Array((NP + 1) ** 2);
  let pMin = 1e9,
    pMax = -1e9;
  for (let j = 0; j <= NP; j++)
    for (let i = 0; i <= NP; i++) {
      const v = pf(i / NP, j / NP);
      PF[j * (NP + 1) + i] = v;
      pMin = Math.min(pMin, v);
      pMax = Math.max(pMax, v);
    }
  const isob = [];
  for (let lev = Math.ceil(pMin / 2) * 2; lev <= pMax; lev += 2) isob.push({ lev, seg: contour(PF, NP, lev) });
  // (the original's rain echoes: their two draws, kept so both versions show the same run)
  const ro = [rr(0, 50), rr(0, 50)];
  const ST = [],
    near = (x, y, d) =>
      ST.some(s => Math.hypot(s.x - x, s.y - y) < d) ||
      Math.hypot(fp[0] - x, fp[1] - y) < d ||
      Math.hypot(tg[0] - x, tg[1] - y) < d;
  for (const u of [0.27, 0.5, 0.73]) {
    const o = rr(-0.025, 0.025);
    ST.push({
      x: fp[0] + (tg[0] - fp[0]) * u + o * (tg[1] - fp[1]),
      y: fp[1] + (tg[1] - fp[1]) * u - o * (tg[0] - fp[0]),
      lof: true,
    });
  }
  for (let tries = 0; ST.length < 8 && tries < 400; tries++) {
    const x = rr(0.1, 0.9),
      y = rr(0.33, 0.67);
    if (!near(x, y, 0.1)) ST.push({ x, y, lof: false });
  }
  const nos = shuffle(ST.map((_, i) => i + 1));
  ST.forEach((s, i) => {
    s.no = nos[i];
    s.dir = (wd0 + rr(-18, 18) + 360) % 360;
    s.spd = ws0 * rr(0.75, 1.25);
  });
  const repOrd = shuffle(ST);
  repOrd.forEach((s, k) => (s.tr = rnd(0.35 + k * 0.2)));
  const gs = ST[1];
  const CND = [
      ['気温', 'TEMPERATURE', 'DEG.C', v => v.toFixed(1), tC, 0.1],
      ['湿度', 'HUMIDITY', '%', v => String(Math.round(v)), rh, 1],
      ['気圧', 'PRESSURE', 'hPa', v => v.toFixed(1), pr, 0.1],
      ['風向', 'WIND DIR', 'DEG', v => pad(Math.round(v) % 360, 3), wd0, 1],
      ['風速', 'WIND SPEED', 'm/s', v => v.toFixed(1), ws0, 0.1],
      ['空気密度', 'AIR DENSITY', 'kg/m3', v => v.toFixed(3), rho, 0.001],
    ],
    tM0 = CND.map((_, k) => rnd(0.6 + k * 0.32)),
    tM1 = tM0.map(t => t + rnd(rr(0.7, 0.9)));
  const rk = rngKm / 10,
    lv = [Math.sin(brg * RAD), Math.cos(brg * RAD)],
    windT = (wd, ws) => {
      const w = [Math.sin((wd + 180) * RAD) * ws, Math.cos((wd + 180) * RAD) * ws],
        cross = w[0] * lv[1] - w[1] * lv[0],
        head = -(w[0] * lv[0] + w[1] * lv[1]);
      return [-0.16 * rk * cross, 0.05 * rk * head];
    },
    TERMS = [
      ['風', 'WIND', windT(wd0, ws0)],
      ['空気密度', 'AIR DENSITY', [0, ((rho - 1.225) / 1.225) * 4 * rk]],
      ['気温', 'TEMPERATURE', [0, (15 - tC) * 0.02 * rk]],
      ['湿度', 'HUMIDITY', [0, (rh - 60) * 0.004 * rk]],
      ['地球自転', 'EARTH ROTATION', [-0.08 * rk, 0.05 * rk * Math.sin(brg * RAD)]],
    ],
    windG = windT(wdG, wsG);
  const tc0 = [],
    tc1 = [];
  let t = Math.max(...tM1) + 0.3,
    tG = 1e9,
    tGl = 1e9;
  const tC0 = t;
  TERMS.forEach((_, k) => {
    tc0[k] = rnd(t);
    tc1[k] = rnd(t + rr(0.6, 0.75));
    t = tc1[k] + 0.12;
    if (gust && k === 1) {
      tG = rnd(t + 0.2);
      tGl = rnd(tG + 1.3);
      t = tGl + 0.2;
    }
  });
  const tS0 = rnd(t),
    tS1 = rnd(tS0 + 0.5),
    tA0 = tS1 + 5 * AF,
    tA1 = tA0 + 12 * AF,
    tFin = tA1 + 4 * AF;
  const termV = (k, lt) => (k === 0 && lt >= tGl ? windG : TERMS[k][2]),
    chain = lt => {
      const P = [[0, 0]];
      TERMS.forEach((_, k) => {
        const v = termV(k, lt),
          p = P[P.length - 1];
        P.push([p[0] + v[0], p[1] + v[1]]);
      });
      return P;
    };
  const roll = (s, lt, k, hz = 12) => {
    const q = Math.floor(lt * hz);
    return s.replace(/\d/g, (_, i) => String(Math.floor(hash(q * 13.1 + k * 3.7 + i * 1.9) * 10)));
  };
  function cond(k, lt, hz = 12) {
    const [, , , fmt, v0, u] = CND[k],
      wind = k === 3 || k === 4,
      v = wind && lt >= tG ? (k === 3 ? wdG : wsG) : v0;
    if (lt < tM0[k]) return { st: 'wait', s: fmt(v0).replace(/\d/g, '8') };
    if (lt < tM1[k]) return { st: 'meas', s: roll(fmt(v0), lt, k, hz) };
    if (wind && lt >= tG && lt < tG + 0.6) return { st: 'gust', s: roll(fmt(v), lt, k, hz) };
    const sec = Math.floor(lt),
      h = hash(sec * 2.3 + k * 7.1),
      w = h < 0.25 ? -u : h > 0.75 ? u : 0;
    return { st: wind && lt >= tG && lt < tGl ? 'gust' : 'ok', s: fmt(v + w) };
  }
  function term(k, lt) {
    const v = termV(k, lt);
    if (lt < tc0[k]) return { st: 'wait', v };
    if (lt < tc1[k]) return { st: 'calc', v };
    if (k === 0 && lt >= tG && lt < tGl) return { st: 'recalc', v };
    return { st: 'ok', v };
  }
  function phase(lt) {
    if (lt >= tFin) return 'fin';
    if (lt >= tG && lt < tGl) return 'gust';
    if (lt >= tS1) return 'apply';
    if (lt >= tC0) return 'calc';
    return 'acq';
  }
  const STP = {
    acq: ['ACQUIRING', '気象観測中', 'a'],
    calc: ['COMPUTING CORRECTION', '補正値計算中', 'a'],
    gust: [`WIND SHIFT // STN ${pad(gs.no)}`, '突風警報', 'r'],
    apply: ['APPLYING CORRECTION', '補正値入力', 'b'],
    fin: ['CORRECTION APPLIED', '補正値確定', 'g'],
  };
  void ro;
  void kmW;

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    if (!port) {
      const fw = Math.min(w - 680, 900);
      return { f: [120, 60, fw, 780], col: [120 + fw + 60, 44, w - fw - 230, 812], fs: 22 };
    }
    const two = h >= 1700,
      fh = clamp(h - (two ? 920 : 700), 480, 1000);
    return { f: [100, 250, w - 140, fh], col: [40, 250 + fh + 70, w - 80, h - fh - 380], fs: 24, two };
  }

  // the field: ruler, level lines, isobars, coast, line of fire, stations, the four corner numbers
  function field([x, y, w, h], lt, fs) {
    // the map's square, centred in the field: (u, v) 0–1 → the field
    const s = Math.max(w, h),
      ox = x + (w - s) / 2,
      oy = y + (h - s) / 2,
      M = (u, v) => [ox + u * s, oy + v * s],
      zy = M(0, fp[1])[1],
      kmU = s / (rngKm / lofD); // units a km
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    // the level lines every 2 km, green north of the firing point, orange south, broken where the corner numbers sit
    const step = 2 * kmU,
      n0 = Math.ceil((y - zy) / step),
      n1 = Math.floor((y + h - zy) / step);
    for (const north of [true, false]) {
      pen(A(north ? 'g' : 'a', 0.85), 2.5);
      X.beginPath();
      for (let n = n0; n <= n1; n++) {
        if (n === 0 || n < 0 !== north) continue;
        const yy = zy + n * step;
        X.moveTo(x, yy);
        X.lineTo(x + w, yy);
      }
      X.stroke();
    }
    // the isobars, the coast
    pen(A('c'), 2);
    X.beginPath();
    for (const { seg } of isob)
      for (const [a, b, c, d] of seg) {
        X.moveTo(...M(a, b));
        X.lineTo(...M(c, d));
      }
    X.stroke();
    pen(A('b'), 3);
    X.beginPath();
    for (const [a, b, c, d] of coast) {
      X.moveTo(...M(a, b));
      X.lineTo(...M(c, d));
    }
    X.stroke();
    for (const [p, ch, k] of [
      [low, '低', 'r'],
      [high, '高', 'c'],
    ]) {
      const [px, py] = M(...p);
      T(ch, px, py, FM(48, 900), A(k), 'center', 'middle');
    }
    // the line of fire; the corrected one stepping across in six drawings on twos
    const [ax, ay] = M(...fp),
      [bx, by] = M(...tg);
    pen(A('w'), 2, [12, 8]);
    L(ax, ay, bx, by);
    X.setLineDash([]);
    if (lt >= tA0) {
      const ap = Math.min(6, Math.floor((lt - tA0) * 12) + 1) / 6,
        tot = chain(lt).at(-1),
        da = tot[0] * 0.03 * ap,
        dl = 1 + tot[1] * 0.015 * ap,
        c = Math.cos(da),
        sn = Math.sin(da),
        dx = (bx - ax) * dl,
        dy = (by - ay) * dl,
        ex = ax + dx * c - dy * sn,
        ey = ay + dx * sn + dy * c;
      pen(A(lt >= tFin ? 'g' : 'w'), 4);
      L(ax, ay, ex, ey);
      pen(A(lt >= tFin ? 'g' : 'w'), 3);
      X.strokeRect(ex - 14, ey - 14, 28, 28);
    }
    FR(ax - 9, ay - 9, 18, 18, A('w'));
    pen(A('r'), 3);
    X.strokeRect(bx - 12, by - 12, 24, 24);
    L(bx - 22, by, bx + 22, by);
    L(bx, by - 22, bx, by + 22);
    T('FIRING POINT', ax, ay + 30, FB(fs * 0.8, 900), A('w'), 'center', 'middle');
    T(
      'TARGET  ' + rngKm.toFixed(1) + ' km  ' + pad(brg.toFixed(1), 5) + '°',
      bx,
      by - 36,
      FB(fs * 0.8, 900),
      A('r'),
      'center',
      'middle'
    );
    // the stations: small boxes, a white cel as each reports, red while one reports the gust
    for (const st of ST) {
      if (lt < st.tr) continue;
      const [px, py] = M(st.x, st.y),
        g = gust && st === gs && lt >= tG && lt < tGl,
        fresh = lt - st.tr < AF || (gust && st === gs && lt >= tG && lt - tG < AF),
        c = fresh ? A('w') : g ? A('r') : A('a');
      if (g && flip(lt, 5)) FR(px - 9, py - 9, 18, 18, c);
      else {
        pen(c, 2.5);
        X.strokeRect(px - 9, py - 9, 18, 18);
      }
      T(pad(st.no), px + 14, py - 12, FB(fs * 0.75, 900), c, 'left', 'middle');
    }
    X.restore();
    // the ruler up the left: km north (+) and south (−) of the firing point
    pen(A('w'), 2.5);
    X.beginPath();
    X.moveTo(x - 14, y);
    X.lineTo(x - 14, y + h);
    for (let n = n0; n <= n1; n++) {
      const yy = zy + n * step;
      X.moveTo(x - 14, yy);
      X.lineTo(x - (n % 5 ? 24 : 34), yy);
    }
    X.stroke();
    pen(A('w'), 2.5);
    L(x - 34, zy, x + w, zy);
    for (let n = n0; n <= n1; n++)
      if (n % 2 === 0)
        T(
          n ? (n < 0 ? '+' : '-') + Math.abs(n * 2) : '0',
          x - 40,
          zy + n * step,
          FB(fs, 900),
          A('w'),
          'right',
          'middle',
          0.86
        );
    T('km', x - 40, y - 4, FC(fs * 0.8, 700), A('w'), 'right', 'middle');
    // the corner numbers: temperature, pressure, humidity, air density, eight places, signed, rolling while measured
    const corner = (k, cx, cy, al) => {
      const c = cond(k, lt),
        [jp, en] = CND[k],
        raw = c.s.replace('.', ''),
        neg = raw.startsWith('-'),
        digits = raw.replace('-', '').padStart(8, '0').slice(-8),
        str = (neg ? '−' : '+') + digits,
        z = Math.min(fs * 2.4, ((w / 2 - 50) / (MW('+00000000', FB(100, 900)) * 0.72)) * 72),
        tw = MW(str, FB(z / 0.72, 900)) * 0.72,
        col = c.st === 'wait' ? A('w', 0.35) : c.st === 'meas' ? A('a') : c.st === 'gust' ? A('r') : A('w');
      FR(al === 'right' ? cx - tw - 12 : cx - 6, cy - z - 8, tw + 18, z + 16, '#000');
      T(str, cx, cy, FB(z / 0.72, 900), col, al, 'alphabetic', 0.72);
      T(
        `${en} ${jp}  ${c.st === 'wait' ? '' : c.s} ${CND[k][2]}`,
        cx,
        cy + fs * 0.95,
        FC(fs * 0.8, 700),
        col,
        al,
        'middle'
      );
    };
    corner(0, x + 16, y + fs * 3.4, 'left');
    corner(2, x + w - 16, y + fs * 3.4, 'right');
    corner(1, x + 16, y + h - fs * 1.6, 'left');
    corner(5, x + w - 16, y + h - fs * 1.6, 'right');
  }

  return flickered({
    dur: tFin + 2.5,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const s of ST) once('r' + s.no, lt >= s.tr, () => chatS('blip', 1500 + s.no * 140));
      CND.forEach((_, k) => once('m' + k, lt >= tM1[k], () => chatS('tick')));
      once('calc', lt >= tC0, () => sfx('chatter'));
      TERMS.forEach((_, k) => once('t' + k, lt >= tc1[k], () => chatS('relay')));
      if (gust) {
        once('gust', lt >= tG, () => (sfx('radio'), sfx('ng')));
        once('regl', lt >= tGl, () => chatS('relay'));
      }
      once('sum', lt >= tS1, () => sfx('stamp'));
      once('aim', lt >= tA0, () => sfx('lock'));
      once('fin', lt >= tFin, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        fs = g.fs,
        ph = phase(lt);
      field(g.f, lt, fs);
      const [cx, cy, cw] = g.col;
      if (port) cap('ATMOSPHERIC DATA', '気象観測   LINE OF FIRE   BALLISTIC CORRECTION', 40, 60, 32);
      else cap('ATMOSPHERIC DATA', '気象観測   LINE OF FIRE   BALLISTIC CORRECTION', cx, cy, 28);
      const sec = clk0 + Math.floor(lt);
      T(
        `${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`,
        port ? w - 40 : cx + cw,
        port ? 90 : cy + 22,
        FB(34, 900),
        A('w'),
        'right',
        'middle',
        0.8
      );
      // the hero: AZ and EL (the wind's direction and speed while it is measured, and through a gust)
      let n = 0;
      TERMS.forEach((_, k) => {
        const ts = term(k, lt);
        if (ts.st !== 'wait' && ts.st !== 'calc') n = k + 1;
      });
      const windMode = ph === 'acq' || ph === 'gust',
        fresh = TERMS.some((_, k) => lt >= tc1[k] && lt < tc1[k] + AF),
        y0 = port ? cy : cy + 120,
        stk = !port || g.two,
        hz = Math.min(stk ? 112 : 120, fitH('AZ +0.00', stk ? cw : cw / 2 - 20, 999));
      let labs, vals, cols;
      if (windMode) {
        const r = [cond(3, lt, 6), cond(4, lt, 6)];
        labs = ['WIND FROM  風向  DEG', 'WIND SPEED  風速  m/s'];
        vals = r.map(c => c.s);
        cols = r.map(c =>
          A(c.st === 'wait' ? 'w' : c.st === 'gust' ? 'r' : c.st === 'meas' ? 'a' : 'w', c.st === 'wait' ? 0.3 : 1)
        );
      } else {
        const v = n ? chain(lt)[n] : null,
          c = !n ? A('w', 0.3) : ph === 'fin' ? A('g') : lt >= tS1 || fresh ? A('w') : A('a');
        labs = ['AZIMUTH  方位補正  mrad', 'ELEVATION  仰角補正  mrad'];
        vals = v ? v.map(q => sgn(q) || '0.00') : ['8.88', '8.88'];
        cols = [c, c];
      }
      for (let i = 0; i < 2; i++) {
        const x = stk ? cx : cx + (i * cw) / 2,
          y = stk ? y0 + i * (hz + 64) : y0;
        T(labs[i], x, y, FC(fs, 700), A('a'), 'left', 'middle');
        T(
          (windMode ? '' : i ? 'EL ' : 'AZ ') + vals[i],
          x,
          y + 18 + hz,
          FB(hz / 0.72, 900),
          cols[i],
          'left',
          'alphabetic',
          0.62
        );
      }
      // the terms: five boxes, computing (swapping on twos), locked (solid), recalculating (red)
      const ty = stk ? y0 + 2 * (hz + 64) + 10 : y0 + hz + 80,
        tw = (cw - 4 * 10) / 5,
        th = 64;
      TERMS.forEach(([jp, en], k) => {
        const ts = term(k, lt),
          x = cx + k * (tw + 10),
          kk = ts.st === 'recalc' ? 'r' : ts.st === 'ok' ? (ph === 'fin' ? 'g' : 'a') : 'a',
          on = ts.st === 'ok' || ((ts.st === 'calc' || ts.st === 'recalc') && flip(lt, 6)),
          cel = lt >= tc1[k] && lt < tc1[k] + AF,
          c = cel ? A('w') : A(kk, ts.st === 'wait' ? 0.4 : 1);
        if (on || cel) FR(x, ty, tw, th, c);
        else SR(x + 1.5, ty + 1.5, tw - 3, th - 3, c, 2);
        const ink = on || cel ? '#000' : c;
        T(jp, x + tw / 2, ty + th * 0.32, FM(Math.min(22, tw / (jp.length + 0.5)), 900), ink, 'center', 'middle');
        T(
          en,
          x + tw / 2,
          ty + th * 0.74,
          FB(Math.min(15, (tw / MW(en, FB(100, 900))) * 100 * 0.9), 900),
          ink,
          'center',
          'middle'
        );
      });
      // the status box
      const [se, sj, sk] = STP[ph],
        sy = ty + th + 30,
        sh = 96,
        inv =
          ph === 'fin'
            ? lt - tFin > 1.2 || flip(lt - tFin, 5)
            : ph === 'gust'
              ? lt - tG < 1 && flip(lt - tG, 5)
              : false;
      if (inv) FR(cx, sy, cw, sh, A(sk));
      SR(cx + 1.5, sy + 1.5, cw - 3, sh - 3, A(sk), 3);
      T(sj, cx + 20, sy + sh * 0.3, FM(26, 900), inv ? '#000' : A(sk), 'left', 'middle');
      big(se, cx + 20, sy + sh * 0.86, fitH(se, cw - 40, sh * 0.36), inv ? '#000' : A(sk), 'left');
      if (gust && lt >= tG && lt < tGl + 0.6 && !inv)
        lbox(
          `STN ${pad(gs.no)}  ${pad(Math.round(wdG), 3)}° ${wsG.toFixed(1)} m/s`,
          cx + cw,
          sy + sh + 14,
          fs * 0.9,
          'r',
          flip(lt, 5),
          'right',
          '#000'
        );
      X.restore();
    },
  });
});
