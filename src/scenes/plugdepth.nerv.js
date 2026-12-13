import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, T, TI } from '../core/type.js';
import { FR, flickered, lbox } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

/* Entry plug gauges, NERV version: the sparse bars on an axis (EoE LIFE, still 57855; CIRCULATION PUMP, 70494): the
   four LCL instruments as four fat bars of stacked slabs on one axis, each scaled to its own working value, so a
   settled bar stands on the ±0 line; the SAFETY LINE (+25 %) in red over them. ENTRY PLUG across the top in giant
   condensed letters.
   - the insertion depth is one tall ruler (0–16 m) at the side with a marker stepping down it on twos, easing into
     the seat (its dashed mark), then LOCK in green;
   - LCL FILL rises, then PRESSURE climbs to its mark; in about 45 % (?v=warn|calm) it overshoots past the safety
     line (one white cel, its slabs red, the state box swapping red and outline at 2.5 a second) and vents back; O2
     and TEMPERATURE follow the fill;
   - the eight nerve-link lamps light one every 3 anime frames; the state box steps STANDBY → INSERTION → PLUG LOCK →
     LCL FILLING → PRESSURIZE (→ OVER PRESSURE → VENTING) → NERVE LINK → STABLE.
   Same values, timeline, variant and sounds as the original (plugdepth.js), whose setup is copied so both versions
   show the same run. The plug's cross-section and the colour field go. */
EVN('plugdepth', { tv: 1.4, eoe: 1.2, rb: 1 }, 'tension', () => {
  // ---- copied from plugdepth.js: the same random draws in the same order ----
  const once = mkOnce(),
    unit = pick(['00', '01', '02', '01']),
    sd = rr(0, 99),
    DMAX = 16,
    tgt = rr(12.4, 14.6), // seated depth, m
    t0 = rr(0.35, 0.6),
    tI = t0 + rr(2.6, 3.2), // plug seated
    tL = tI + 0.25, // collar closed: LOCK
    tF0 = tL + rr(0.35, 0.55),
    tF1 = tF0 + rr(1.1, 1.5), // LCL fill
    tP0 = tF0 + rr(0.5, 0.75),
    // ?v=warn|calm pins the over-pressure variant for test captures
    pin = new URLSearchParams(location.search).get('v'),
    warn = pin === 'warn' || (pin !== 'calm' && chance(0.45)),
    pA = ri(98, 104), // ambient
    pT = ri(226, 262), // working pressure, kPa
    pPk = warn ? ri(334, 356) : pT,
    tP1 = tP0 + rr(1.3, 1.7),
    tW1 = warn ? tP1 + rr(1.0, 1.25) : tP1, // OVER PRESSURE held
    tV1 = warn ? tW1 + 0.5 : tP1, // vented back to the mark
    tN0 = tV1 + 0.25,
    NL = 8,
    tN1 = tN0 + NL * 3 * AF,
    tS = tN1 + 0.2,
    o2T = rr(96.5, 99.4),
    tA = rr(19, 24),
    tT = rr(35.6, 36.9),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    // small wobble on twos once a value has settled
    jit = (q, k, a) => (hash(Math.floor(q * 12) * 1.37 + k * 7.1 + sd) - 0.5) * a;
  const depth = q => (q < t0 ? 0 : q >= tI ? tgt : tgt * (1 - Math.pow(1 - (q - t0) / (tI - t0), 2.3))),
    fill = q => 100 * sm((q - tF0) / (tF1 - tF0)),
    pres = q => {
      if (q < tP0) return pA;
      if (q < tP1) return lerp(pA, pPk, 1 - Math.pow(1 - (q - tP0) / (tP1 - tP0), 2));
      if (q < tW1) return pPk + jit(q, 1, 6);
      if (q < tV1) return lerp(pPk, pT, (q - tW1) / (tV1 - tW1));
      return pT + jit(q, 2, 2.4);
    },
    o2 = q => (q < tF0 ? 0 : q < tN0 ? o2T * sm((q - tF0) / (tN0 - tF0)) : o2T + jit(q, 3, 0.3)),
    temp = q =>
      q < tF0 ? tA + jit(q, 4, 0.2) : q < tN0 ? lerp(tA, tT, sm((q - tF0) / (tN0 - tF0))) : tT + jit(q, 5, 0.2);
  const PH = [
    [t0, 'STANDBY', '待機'],
    [tI, 'INSERTION', '挿入'],
    [tF0, 'PLUG LOCK', 'プラグ固定'],
    [tP0, 'LCL FILLING', '注水'],
    [tP1, 'PRESSURIZE', '加圧'],
  ];
  if (warn) PH.push([tW1, 'OVER PRESSURE', '圧力異常'], [tV1, 'VENTING', '減圧']);
  PH.push([tS, 'NERVE LINK', '神経接続'], [1e9, 'STABLE', '安定']);
  const phase = lt => {
    const i = PH.findIndex(p => lt < p[0]);
    return { i, en: PH[i][1], jp: PH[i][2], tBeg: i ? PH[i - 1][0] : 0 };
  };
  // ---- end of the copied setup ----
  const pct = v => pad(Math.min(99.9, v).toFixed(1), 4),
    kpa = v => pad(Math.round(v), 3),
    deg = v => pad(v.toFixed(1), 4),
    G = [
      { en: 'LCL FILL', jp: '注水', tgt: 100, u: '%', fmt: pct, val: fill },
      { en: 'PRESSURE', jp: '圧力', tgt: pT, u: 'kPa', fmt: kpa, val: pres },
      { en: 'O2 SAT.', jp: '酸素飽和度', tgt: o2T, u: '%', fmt: pct, val: o2 },
      { en: 'TEMP.', jp: '温度', tgt: tT, u: 'DEG.C', fmt: deg, val: temp },
    ];
  // a row's state (as the original's)
  function rowState(i, lt) {
    if (i === 0) return lt < tF0 ? ['WAIT', 'a'] : lt < tF1 ? ['FILL', 'a'] : ['OK', 'g'];
    if (i === 1) {
      if (lt < tP0) return ['WAIT', 'a'];
      if (lt < tP1) return ['RISE', 'a'];
      if (warn && lt < tW1) return ['OVER', 'r'];
      if (warn && lt < tV1) return ['VENT', 'a'];
      return ['OK', 'g'];
    }
    return lt < tF0 ? ['WAIT', 'a'] : lt < tN0 ? ['RISE', 'a'] : ['OK', 'g'];
  }
  const PK = {
    STANDBY: 'a',
    INSERTION: 'a',
    'PLUG LOCK': 'g',
    'LCL FILLING': 'a',
    PRESSURIZE: 'a',
    'OVER PRESSURE': 'r',
    VENTING: 'b',
    'NERVE LINK': 'a',
    STABLE: 'g',
  };

  const TOP = 1.5, // the axis runs to +50 % over each instrument's working value
    LIM = 1.25, // the safety line
    NS = 30; // slabs to a bar (5 % each)
  function geo(w, h, port) {
    if (!port) {
      const cw = clamp(w * 0.5, 520, 820),
        x0 = 210,
        x1 = x0 + cw,
        rx = Math.round(x1 + (w - x1) * 0.24);
      return { port, M: 60, x0, x1, ax: 150, top: 200, base: 660, rx, ry0: 200, ry1: 660 };
    }
    const base = Math.round(Math.max(h - 620, 700));
    return { port, M: 50, x0: 160, x1: 650, ax: 110, top: 380, base, rx: 744, ry0: 380, ry1: base };
  }

  return flickered({
    dur: tS + 1.9,
    draw(lt) {
      const q = quant(lt, 12),
        d = depth(q);
      once('in', true, () => sfx('stat'));
      once('go', lt >= t0, () => sfx('relay'));
      if (lt >= t0 && lt < tI) once('m' + Math.floor(d / 2), d >= 2, () => chatS('blip', 1300 + d * 70));
      once('seat', lt >= tI, () => sfx('lock'));
      once('lock', lt >= tL, () => sfx('stamp'));
      once('fill', lt >= tF0, () => sfx('chatter'));
      once('pres', lt >= tP0, () => chatS('tick', false));
      if (warn) {
        once('warn', lt >= tP1, () => (sfx('alarm'), sfx('ng')));
        once('vent', lt >= tW1, () => sfx('relay'));
      }
      const nl = lt < tN0 ? 0 : Math.min(NL, Math.floor((lt - tN0) / (3 * AF)) + 1);
      once('n' + nl, nl > 0, () => chatS('relay'));
      once('ok', lt >= tS, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        O = A('a'),
        Rd = A('r'),
        ph = phase(lt),
        pk = PK[ph.en],
        M = g.M;
      // the title, the unit, the clock
      big('ENTRY PLUG', M, port ? 210 : 122, port ? 112 : 92, O, 'left', 0.62);
      const jx = port ? M : M + 600,
        jy = port ? 262 : 66;
      TI('エントリープラグ 挿入', jx, jy, FM(port ? 34 : 30), O, 'left', 'middle');
      if (port || w >= 1400)
        T('INSERTION // LCL CONTROL', jx, jy + (port ? 42 : 40), FC(port ? 22 : 20, 700), O, 'left', 'middle');
      lbox('EVA-' + unit, w - M, 40, 30, 'a', false, 'right');
      {
        const f = Math.floor(lt * 24),
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
        T('T+ ' + clk, port ? w - M : M, h - 50, FT(24), O, port ? 'right' : 'left', 'middle');
      }

      // the axis: ±0 at each instrument's working value, the safety line over it
      const { x0, x1, ax, top, base } = g,
        yv = f => base - ((base - top) * f) / TOP;
      pen(O, 2);
      X.beginPath();
      X.moveTo(ax, top - 20);
      X.lineTo(ax, base + 10);
      for (let i = 0; i <= NS; i++) {
        const y = yv((i * TOP) / NS),
          l = i % 5 ? 7 : 14;
        X.moveTo(ax - l, y);
        X.lineTo(ax, y);
      }
      X.stroke();
      for (let i = 0; i <= NS; i += 5) {
        const v = Math.round((i / NS) * TOP * 100 - 100);
        T(v ? (v > 0 ? '+' : '') + v : '±0', ax - 20, yv((i * TOP) / NS), FB(16, 800), O, 'right', 'middle');
      }
      FR(ax, base, x1 - ax + 20, 3, O);
      // the bars
      const n = G.length,
        pitch = (x1 - x0) / (n - 0.46),
        bw = pitch * 0.54,
        sp = (base - top) / NS;
      G.forEach((gg, i) => {
        const bx = x0 + i * pitch,
          v = gg.val(q),
          f = v / gg.tgt,
          lit = Math.min(NS, Math.floor(f / (TOP / NS) + 1e-6)),
          [st, sk] = rowState(i, lt),
          white = i === 1 && warn && lt >= tP1 && lt < tP1 + AF,
          over = st === 'OVER';
        // the unlit slabs as outlines, the lit ones solid: red over the safety line
        pen(A('a', 0.22), 1);
        X.beginPath();
        for (let k = lit; k < NS; k++) X.rect(bx + 0.5, base - (k + 1) * sp + 3.5, bw - 1, sp - 6);
        X.stroke();
        const lim = Math.round((LIM / TOP) * NS);
        for (const red of [false, true]) {
          X.fillStyle = white ? A('w') : red ? Rd : A(sk === 'g' ? 'g' : 'a');
          if (over && !red && !flip(lt, 6)) X.fillStyle = Rd;
          X.beginPath();
          for (let k = 0; k < lit; k++) if (k >= lim === red) X.rect(bx, base - (k + 1) * sp + 3, bw, sp - 6);
          X.fill();
        }
        // its label, state and value under the axis
        const cx = bx + bw / 2,
          ly = base + 14;
        lbox(gg.en, cx, ly, port ? 18 : 19, sk === 'r' ? 'r' : 'a', false, 'center');
        T(gg.jp, cx, ly + 50, FM(port ? 18 : 19), O, 'center', 'middle');
        T(
          gg.fmt(v),
          cx,
          ly + (port ? 116 : 108),
          FB(port ? 52 : 50, 900),
          sk === 'r' && flip(lt, 6) ? Rd : A(sk === 'g' ? 'g' : 'w'),
          'center',
          'alphabetic',
          0.72
        );
        T(gg.u, cx, ly + (port ? 140 : 128), FB(15, 800), O, 'center', 'middle');
      });
      // the ±0 line and the safety line across the bars, with their boxes
      const yT = yv(1),
        yL = yv(LIM);
      FR(ax, yT - 1.5, x1 - ax + 20, 3, A('g'));
      FR(ax, yL - 1.5, x1 - ax + 20, 3, Rd);
      lbox('±0 WORKING', x1 + 20, yT - 30, 16, 'g', false, 'right');
      lbox('SAFETY LINE', x1 + 20, yL - 30, 16, 'r', ph.en === 'OVER PRESSURE' && flip(lt, 2.5), 'right');

      // the insertion depth: one tall ruler, the seat dashed, the marker stepping down it
      {
        const { rx, ry0, ry1 } = g,
          ym = m => ry0 + ((ry1 - ry0) * m) / DMAX,
          locked = lt >= tL,
          mc = locked ? A('g') : O;
        lbox('INSERTION DEPTH', rx - 40, ry0 - (port ? 92 : 104), port ? 18 : 20, 'a', false, 'left');
        T('挿入深度', rx - 40, ry0 - (port ? 36 : 44), FM(port ? 20 : 22), O, 'left', 'middle');
        pen(O, 3);
        X.beginPath();
        X.moveTo(rx, ry0);
        X.lineTo(rx, ry1);
        X.stroke();
        pen(O, 1.5);
        X.beginPath();
        for (let i = 0; i <= DMAX * 2; i++) {
          const y = ym(i / 2),
            l = i % 4 ? 8 : 16;
          X.moveTo(rx - l, y);
          X.lineTo(rx, y);
        }
        X.stroke();
        for (let m = 0; m <= DMAX; m += 2) T(pad(m), rx - 22, ym(m), FB(16, 800), O, 'right', 'middle');
        // the seat
        pen(A('g', 0.8), 2, [6, 5]);
        X.beginPath();
        X.moveTo(rx - 26, ym(tgt));
        X.lineTo(rx + (port ? 110 : 160), ym(tgt));
        X.stroke();
        X.setLineDash([]);
        // the marker: a filled triangle on the ruler, a bar to it, the depth beside it
        const y = ym(d);
        X.fillStyle = mc;
        X.beginPath();
        X.moveTo(rx + 4, y);
        X.lineTo(rx + 26, y - 13);
        X.lineTo(rx + 26, y + 13);
        X.closePath();
        X.fill();
        FR(rx - 30, y - 1.5, 30, 3, mc);
        const ny = clamp(y, ry0 + 30, ry1 - 30);
        T(
          d.toFixed(2).padStart(5, '0'),
          rx + 34,
          ny + 8,
          FB(port ? 44 : 56, 900),
          locked ? A('g') : A('w'),
          'left',
          'alphabetic',
          0.72
        );
        T('m', rx + (port ? 134 : 170), ny + 8, FB(18, 800), O, 'left', 'alphabetic');
        if (locked) lbox('LOCK', rx + 34, ny + 18, 18, 'g', true, 'left');
        else if (lt >= t0 && lt < tI && flip(lt, 3)) T('INSERTING', rx + 34, ny + 34, FB(16, 900), O, 'left', 'middle');
      }

      // the state box with its Japanese, and the eight nerve-link lamps
      {
        const sx = port ? M : g.rx - 40,
          sy = port ? base + 200 : g.ry1 + 28,
          inv = ph.en === 'OVER PRESSURE' ? !flip(lt - ph.tBeg, 5) : ph.en === 'STABLE' || ph.en === 'PLUG LOCK',
          blank = ph.i > 0 && lt - ph.tBeg < 2 * AF;
        if (!blank) lbox(ph.en, sx, sy, port ? 36 : 30, pk, inv, 'left');
        T(ph.jp, sx, sy + (port ? 88 : 72), FM(port ? 28 : 24), A(pk), 'left', 'middle');
        const lx = port ? M : sx,
          ly = port ? base + 330 : sy + 116,
          room = (port ? w - 2 * M : w - M - lx) - 0,
          p = Math.min(port ? 96 : 44, room / 8),
          s = p - 8;
        T('NERVE LINK', lx, ly - 2, FB(port ? 20 : 16, 900), O, 'left', 'bottom');
        X.fillStyle = A('g');
        X.beginPath();
        for (let i = 0; i < nl; i++) X.rect(lx + i * p, ly + 4, s, port ? s * 0.6 : s * 0.7);
        X.fill();
        pen(A('a', 0.6), 1.5);
        X.beginPath();
        for (let i = nl; i < NL; i++) X.rect(lx + i * p + 0.75, ly + 4.75, s - 1.5, (port ? s * 0.6 : s * 0.7) - 1.5);
        X.stroke();
      }
      X.restore();
    },
  });
});
