import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FM, MW, T, TI } from '../core/type.js';
import { FR, SR, flickered, lbox, stripes } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

/* Entry plug gauges, NERV version: the plug itself, slid along the LIFE axis (EoE, still 57855: a ticked axis with
   its boxed label and a ±0 line across it), with the battery still's boxed bilingual readouts (7374).
   - the hero is the plug: a giant flat capsule lying across the screen, sliding on twos into the spine, a
     hazard-striped socket at the side (the right edge; the foot on a tall screen), with the insertion depth
     painted big on it; under it the insertion scale, a ticked axis counting the metres to ±0 at the slot's back
     wall, a marker under the nose; at PLUG LOCK the slot's jaws close on it in two steps;
   - the LCL rises inside it as one flat colour fill in held steps, the depth figure and the plug's ring joints
     turning black under it; in about 45 % (?v=warn|calm) the pressure overshoots: one white cel, then the fill
     swaps red and orange at 2.5 a second until it vents;
   - at the nerve link a black band lands across the plug with 神経接続 / NERVE LINK and its eight lamps lighting
     one every 3 anime frames, the plug's outline flipping two-cel; it ends STABLE, the outline held green;
   - pressure, O2 saturation and temperature as three boxed bilingual readouts in the corners (the pressure box
     solid red while it is over), the title and the state boxed at the top left.
   Same random draws, timeline and sounds as the original (plugdepth.js). */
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
  void DMAX;

  /* ---------- layout ----------
     The spine is a hazard-striped band down the right edge (along the foot on a tall screen) with a slot cut into
     it; the plug's nose seats against the slot's back wall (back). The seated plug runs from 60 units in from the
     far edge (300 down on a tall screen) to the back wall (len); it slides in over 0.48 of that (0.42 on a tall
     screen), k units a metre. */
  function geo(w, h, port) {
    if (!port) {
      const SW = Math.round(clamp(w * 0.13, 130, 250)),
        face = w - SW,
        back = face + Math.round(SW * 0.74),
        len = back - 60,
        k = (len * 0.48) / tgt;
      return { port, M: 56, SW, face, back, len, k, th: 270, c: 440, ax: 646, rw: 270 };
    }
    const SH = Math.round(clamp(h * 0.14, 180, 260)),
      face = h - SH,
      back = face + Math.round(SH * 0.74),
      len = back - 300,
      k = (len * 0.42) / tgt;
    return { port, M: 44, SW: SH, face, back, len, k, th: 300, c: 400, ax: 196, rw: 300 };
  }
  // the capsule's outline: a slab with rounded ends from tail to nose (along x, or down y on a tall screen)
  function shape(g, tail, nose) {
    const r = g.th / 2,
      c = g.c;
    X.beginPath();
    if (!g.port) {
      X.moveTo(tail + r, c - r);
      X.lineTo(nose - r, c - r);
      X.arc(nose - r, c, r, -Math.PI / 2, Math.PI / 2);
      X.lineTo(tail + r, c + r);
      X.arc(tail + r, c, r, Math.PI / 2, Math.PI * 1.5);
    } else {
      X.moveTo(c + r, tail + r);
      X.lineTo(c + r, nose - r);
      X.arc(c, nose - r, r, 0, Math.PI);
      X.lineTo(c - r, tail + r);
      X.arc(c, tail + r, r, Math.PI, Math.PI * 2);
    }
    X.closePath();
  }
  // a boxed bilingual readout (7374's 内部 INTERNAL boxes): the Japanese and the English over a rule, the value big
  // under it; solid in its colour when it alarms
  function readout(x, y, al, bw, z, jp, en, val, unit, k, solid) {
    const c = A(k),
      ink = solid ? '#000' : c,
      bh = 128 * z,
      bx = al === 'right' ? x - bw : x;
    FR(bx, y, bw, bh, solid ? c : '#000');
    if (!solid) SR(bx + 2.5, y + 2.5, bw - 5, bh - 5, c, 5);
    TI(jp, bx + 18, y + 34 * z, FM(30 * z, 900), ink, 'left', 'middle');
    TI(en, bx + bw - 18, y + 36 * z, FB(19 * z, 900), ink, 'right', 'middle', 0.9);
    FR(bx + 12, y + 60 * z, bw - 24, 4, ink);
    const uf = FB(20 * z, 900),
      uw = MW(unit, uf);
    T(unit, bx + bw - 18, y + bh - 18 * z, uf, ink, 'right');
    T(val, bx + bw - 30 - uw, y + bh - 16 * z, FB((52 * z) / 0.72, 900), ink, 'right', 'alphabetic', 0.7);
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
        M = g.M,
        ph = phase(lt),
        pk = PK[ph.en],
        locked = lt >= tL,
        over = warn && lt >= tP1 && lt < tW1,
        stable = lt >= tS,
        r = g.th / 2,
        // the plug's nose and tail along its axis
        nose = g.back - (tgt - d) * g.k,
        tail = nose - g.len,
        at = f => tail + g.len * f; // a point along the plug, 0 at the tail

      /* --- the insertion scale: a ticked axis counting the metres to ±0 at the back wall, its box at the far end */
      {
        const lo = -16,
          hi = Math.floor((g.face - g.back) / g.k),
          P = m => g.back + m * g.k,
          a0 = P(lo);
        pen(O, 6);
        X.beginPath();
        if (!port) {
          X.moveTo(a0, g.ax);
          X.lineTo(g.face, g.ax);
          for (let m = lo; m <= hi; m++) {
            X.moveTo(P(m), g.ax);
            X.lineTo(P(m), g.ax + (m % 2 ? 18 : 34));
          }
        } else {
          X.moveTo(g.ax, a0);
          X.lineTo(g.ax, g.face);
          for (let m = lo; m <= hi; m++) {
            X.moveTo(g.ax, P(m));
            X.lineTo(g.ax - (m % 2 ? 18 : 34), P(m));
          }
        }
        X.stroke();
        const nf = FB(port ? 30 : 22, 900);
        for (let m = lo; m <= hi; m += 2)
          if (P(m) > g.face - 26) break;
          else if (!port) T(String(m), P(m), g.ax + 62, nf, O, 'center', 'middle');
          else T(String(m), g.ax - 48, P(m), nf, O, 'right', 'middle');
        if (!port) {
          lbox('TO SEAT', a0 - 24, g.ax - 19, 24, 'a', false, 'right', '#000');
          T('着座まで', a0 - 24, g.ax + 46, FM(22, 900), O, 'right', 'middle');
        } else {
          lbox('TO SEAT', M, a0 - 110, 30, 'a', false, 'left', '#000');
          T('着座まで', M, a0 - 40, FM(28, 900), O, 'left', 'middle');
        }
      }

      /* --- the spine: a hazard-striped band with the slot cut into it; the jaws close in two steps at the lock --- */
      const gap = !locked ? 34 : lt < tL + 1 / 12 ? 20 : 8;
      {
        const Y = A('b');
        if (!port) {
          FR(g.face, 0, g.SW, h, '#000');
          stripes(g.face, 0, g.SW, h, Y, 30, 0);
          FR(g.face, g.c - r - gap, g.back - g.face, g.th + 2 * gap, '#000');
          pen(Y, 8);
          X.beginPath();
          X.moveTo(g.face, g.c - r - gap - 4);
          X.lineTo(g.back + 4, g.c - r - gap - 4);
          X.lineTo(g.back + 4, g.c + r + gap + 4);
          X.lineTo(g.face, g.c + r + gap + 4);
          X.stroke();
        } else {
          FR(0, g.face, w, g.SW, '#000');
          stripes(0, g.face, w, g.SW, Y, 30, 0);
          FR(g.c - r - gap, g.face, g.th + 2 * gap, g.back - g.face, '#000');
          pen(Y, 8);
          X.beginPath();
          X.moveTo(g.c - r - gap - 4, g.face);
          X.lineTo(g.c - r - gap - 4, g.back + 4);
          X.lineTo(g.c + r + gap + 4, g.back + 4);
          X.lineTo(g.c + r + gap + 4, g.face);
          X.stroke();
        }
        // ±0 boxed at the back wall, over the stripes: the axis's end
        if (!port) lbox('±0', g.back + 4, g.ax - 20, 28, locked ? 'g' : 'b', locked, 'center', '#000');
        else lbox('±0', g.ax, g.back - 24, 34, locked ? 'g' : 'b', locked, 'center', '#000');
        // the marker under the nose, stepping along the axis
        X.fillStyle = A(locked ? 'g' : 'b');
        X.beginPath();
        if (!port) {
          const y = g.ax - 8;
          X.moveTo(nose, y);
          X.lineTo(nose - 20, y - 34);
          X.lineTo(nose + 20, y - 34);
        } else {
          const x = g.ax + 8;
          X.moveTo(x, nose);
          X.lineTo(x + 34, nose - 20);
          X.lineTo(x + 34, nose + 20);
        }
        X.closePath();
        X.fill();
      }

      /* --- the plug: the LCL in it, the depth figure and the ring joints in two inks, the outline --- */
      const lev = clamp(fill(q) / 100, 0, 1),
        white = warn && lt >= tP1 && lt < tP1 + AF,
        lc = white ? A('w') : over && !flip(lt - tP1, 5) ? A('r') : O,
        wy = !port ? g.c + r - lev * g.th : nose - lev * g.len; // the waterline
      X.save();
      shape(g, tail, nose);
      X.clip();
      FR(-10, -10, w + 20, h + 20, '#000');
      if (lev > 0) FR(-10, wy, w + 20, h + 20, lc);
      // what is painted on the plug, in orange over the black and black under the LCL
      const paint = ink => {
        pen(ink, 10);
        X.beginPath();
        for (const f of [0.18, 0.42, 0.9]) {
          const p = at(f);
          if (!port) {
            X.moveTo(p, g.c - r);
            X.lineTo(p, g.c + r);
          } else {
            X.moveTo(g.c - r, p);
            X.lineTo(g.c + r, p);
          }
        }
        X.stroke();
        const s = d.toFixed(2).padStart(5, '0'),
          fz = port ? 96 : 150,
          f = FB(fz / 0.72, 900),
          ax = !port ? at(0.66) : g.c,
          ay = !port ? g.c + fz / 2 : at(0.66) + fz / 2;
        // a picture once the plug is seated and the figure holds
        (lt >= tI ? TI : T)(s, ax, ay, f, ink, 'center', 'alphabetic', 0.62);
        const sw = MW(s, f) * 0.62;
        if (!port) T('m', ax + sw / 2 + 10, ay, FB(40, 900), ink, 'left');
        T(port ? 'DEPTH  深度  m' : 'DEPTH  深度', ax - sw / 2, ay - fz - 18, FB(port ? 22 : 24, 900), ink, 'left');
      };
      X.save();
      X.beginPath();
      X.rect(-10, -10, w + 20, wy + 10);
      X.clip();
      paint(O);
      X.restore();
      if (lev > 0) {
        X.save();
        X.beginPath();
        X.rect(-10, wy, w + 20, h + 20);
        X.clip();
        paint('#000');
        X.restore();
      }
      X.restore();
      // the outline: flipping two-cel while the nerves link, green once stable
      const linking = lt >= tN0 && lt < tS;
      shape(g, tail, nose);
      pen(stable ? A('g') : linking && flip(lt, 8) ? A('w') : O, 10);
      X.stroke();
      // the fill's level riding the waterline while it rises
      if (lev > 0 && lev < 1) {
        const s = `LCL ${pad(Math.round(lev * 100), 3)} %`;
        if (!port) lbox(s, Math.max(tail + r + 20, 40), wy - 46, 20, 'a', false, 'left', '#000');
        else lbox(s, g.c - r + 24, wy - 54, 28, 'a', false, 'left', '#000');
      }

      /* --- the nerve link: a black band lands across the plug, eight lamps lighting in it --- */
      if (lt >= tN0 && strobe(lt - tN0, 24, [2, 2, 2])) {
        const k = stable ? 'g' : 'a',
          c = A(k),
          bh = port ? 250 : 168,
          by = !port ? g.c - bh / 2 : at(0.5) - bh / 2,
          jf = FM(port ? 96 : 92, 900),
          jw = MW('神経接続', jf),
          bs = port ? 40 : 30,
          bp = bs + 10,
          ew = Math.max(8 * bp - 10, MW('NERVE LINK', FB(44 / 0.72, 900)) * 0.7),
          gw = jw + 40 + ew,
          x0 = !port ? Math.min(w / 2, g.face - 30 - gw / 2) - gw / 2 : w / 2 - jw / 2;
        FR(0, by, w, bh, '#000');
        FR(0, by, w, 6, c);
        FR(0, by + bh - 6, w, 6, c);
        if (!port) {
          TI('神経接続', x0, by + bh / 2 + 4, jf, c, 'left', 'middle');
          const ex = x0 + jw + 40;
          TI('NERVE LINK', ex, by + bh / 2 - 6, FB(44 / 0.72, 900), c, 'left', 'alphabetic', 0.7);
          for (let i = 0; i < NL; i++)
            if (i < nl) FR(ex + i * bp, by + bh / 2 + 16, bs, 30, c);
            else SR(ex + i * bp + 1.5, by + bh / 2 + 17.5, bs - 3, 27, c, 3);
          T(`${pad(nl)}/${pad(NL)}`, ex + 8 * bp + 10, by + bh / 2 + 44, FB(34, 900), c, 'left', 'alphabetic', 0.8);
        } else {
          TI('神経接続', w / 2, by + 74, jf, c, 'center', 'middle');
          const ex = w / 2 - (8 * bp - 10) / 2 - 60;
          TI('NERVE LINK', w / 2, by + 170, FB(40 / 0.72, 900), c, 'center', 'alphabetic', 0.7);
          for (let i = 0; i < NL; i++)
            if (i < nl) FR(ex + i * bp, by + 190, bs, 34, c);
            else SR(ex + i * bp + 1.5, by + 191.5, bs - 3, 31, c, 3);
          T(`${pad(nl)}/${pad(NL)}`, ex + 8 * bp + 14, by + 222, FB(34, 900), c, 'left', 'alphabetic', 0.8);
        }
      }

      /* --- the title and the state at the top left; the three readouts in the corners --- */
      cap(
        'ENTRY PLUG',
        port ? `エントリープラグ EVA-${unit}` : `エントリープラグ   EVA-${unit}`,
        M,
        40,
        port ? 32 : 28,
        'a'
      );
      {
        const sy = port ? 166 : 146,
          inv = ph.en === 'OVER PRESSURE' ? !flip(lt - ph.tBeg, 5) : ph.en === 'STABLE' || ph.en === 'PLUG LOCK',
          blank = ph.i > 0 && lt - ph.tBeg < 2 * AF;
        if (!blank) lbox(ph.en, M, sy, port ? 34 : 32, pk, inv, 'left', '#000');
        T(ph.jp, M, sy + (port ? 86 : 82), FM(port ? 32 : 28, 900), A(pk), 'left', 'middle');
      }
      const rows = [
          ['圧力', 'PRESSURE', pad(Math.round(pres(q)), 3), 'kPa', over ? 'r' : 'a'],
          ['酸素', 'O2 SAT.', pad(Math.min(99.9, o2(q)).toFixed(1), 4), '%', 'a'],
          ['温度', 'TEMP.', pad(temp(q).toFixed(1), 4), 'DEG.C', 'a'],
        ],
        rw = g.rw,
        spots = !port
          ? [
              [g.face - 40, 40, 'right'],
              [M, h - 40 - 128, 'left'],
              [g.face - 40, h - 40 - 128, 'right'],
            ]
          : [
              [w - 30, 40, 'right'],
              [w - 30, 210, 'right'],
              [w - 30, 380, 'right'],
            ];
      rows.forEach(([jp, en, v, u, k], i) =>
        readout(
          spots[i][0],
          spots[i][1],
          spots[i][2],
          rw,
          port ? 1.2 : 1,
          jp,
          en,
          v,
          u,
          k,
          i === 0 && over && flip(lt - tP1, 5)
        )
      );
      X.restore();
    },
  });
});
