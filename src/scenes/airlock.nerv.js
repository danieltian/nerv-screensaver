import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
const STEPS = [
  ['密閉', 'SEAL'],
  ['排気', 'PURGE'],
  ['均圧', 'EQUALISE'],
  ['開放', 'OPEN'],
];

/* Airlock cycle, NERV version: the giant word card (8875 DANGER: a flat colour field, a black band across it with
   the giant word, boxed Mincho above): the cycle's step as the card.
   - the field is the step's colour (orange through the cycle, red for the leak, yellow for the reseal, green at
     the end), the band black with the step's English giant in it (SEAL, PURGE, EQUALISE, OPEN), its Japanese in a
     black box above (密閉 ...), and the chamber's pressure as one big boxed readout below, stepping on twos;
   - in the corners, small and black: the lock's name, the sequence (four boxes: done solid, the active one
     two-cel, PASS 02 after a reseal), the inner and outer doors' states (CLOSING, BOLT n/4, LOCKED, OPENING, OPEN)
     and the outer zone's pressure;
   - in the leak variant (?v=leak|clean) the seal leaks during the purge: SEAL LEAK / 漏洩, the card swapping field
     and band on a two-cel flip at 2 a second; then RESEAL / 再密閉 and the purge runs again;
   - it ends on DOOR OPEN / 気圧均一 扉開放, swapping for 1.2 s and then held as a green band on black.
   Same random draws, timeline and sounds as the original (airlock.js). */
EVN('airlock', { tv: 1.2, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    leak = pin === 'leak' || (pin !== 'clean' && chance(0.4)),
    lockNo = ri(1, 9),
    zone = pick(['B', 'C', 'D', 'F']) + '-' + ri(2, 9),
    P0 = 101.3,
    Pv = Math.round(rr(7, 13) * 10) / 10, // the purge's floor
    Po = Math.round(rr(83, 94) * 10) / 10, // the outer zone's pressure
    gin = [20.9, 78.1, 420, 45],
    o2 = rr(15.2, 17.2),
    gout = [o2, 98.4 - o2 - rr(0, 1.2), Math.round(rr(900, 2400)), Math.round(rr(70, 88))];
  // ---- the schedule ----
  const tS0 = snap(0.45), // the inner door starts closing
    tS1 = tS0 + 8 / 12, // shut
    tB = tS1 + 0.1, // its bolts throw, one every three anime frames
    tS2 = snap(tB + 4 * 0.125 + 0.1), // SEALED
    tP = snap(tS2 + 0.2); // the vent opens
  let tL = null,
    tR = null,
    tR2 = null,
    Pl = 0,
    Pr = 0,
    tP2 = tP;
  if (leak) {
    tL = snap(tP + rr(0.9, 1.2)); // the fall stalls
    tR = snap(tL + 1.2); // the inner bolts draw
    tR2 = snap(tR + 1.15); // and are home again
    tP2 = snap(tR2 + 0.2);
  }
  const tPe = snap(tP2 + (leak ? 2.0 : 2.4)),
    tE = snap(tPe + 0.25),
    tEe = snap(tE + (leak ? 1.6 : 1.8)),
    tO = snap(tEe + 0.25), // the outer bolts draw
    tO1 = tO + 0.6, // the outer door starts opening
    tF = snap(tO1 + 8 / 12 + 0.15),
    dur = tF + 2.5;
  const fall = (a, t0, k) => t => Pv + (a - Pv) * Math.exp(-(t - t0) / k);
  if (leak) {
    Pl = fall(P0, tP, 0.55)(tL);
    Pr = Pl + 7 * (tR2 - tL);
  }
  // the chamber's pressure at time t (held on twos by the caller)
  function press(t) {
    if (t < tP) return P0;
    if (leak && t < tP2) return t < tL ? fall(P0, tP, 0.55)(t) : Pl + 7 * (Math.min(t, tR2) - tL);
    if (t < tPe) return fall(leak ? Pr : P0, tP2, 0.5)(t);
    if (t < tE) return Pv;
    if (t < tEe) return Po - (Po - Pv) * Math.exp(-(t - tE) / 0.42);
    return Po;
  }
  const Pq = t => Math.round(press(quant(t, 12)) * 10) / 10;
  // the share of the chamber's gas let in from the outer zone (only through the equalising line)
  const mix = (P, t) => (t < tE || P <= Pv + 0.05 ? 0 : clamp((P - Pv) / P, 0, 1));
  // door: 0 shut, 1 open, in eight steps on twos
  const steps8 = (t, t0) => clamp(Math.floor((t - t0) * 12) / 8, 0, 1),
    innerPos = t => 1 - steps8(t, tS0),
    outerPos = t => steps8(t, tO1);
  // bolts thrown (0–4)
  function boltsIn(t) {
    let n = [0, 1, 2, 3].filter(k => t >= tB + k * 0.125).length;
    if (leak && t >= tR) {
      const out = [0, 1, 2, 3].filter(k => t >= tR + k * 0.125).length,
        back = [0, 1, 2, 3].filter(k => t >= tR + 0.6 + k * 0.125).length;
      n = 4 - out + back;
    }
    return n;
  }
  const boltsOut = t => 4 - [0, 1, 2, 3].filter(k => t >= tO + k * 0.125).length;
  const vent = t => (t >= tP && t < (leak ? tL + 0.3 : tPe)) || (leak && t >= tP2 && t < tPe),
    eqv = t => t >= tE && t < tEe,
    fault = t => leak && t >= tL && t < tR2;
  function stepState(i, t) {
    if (i === 0) {
      if (leak && t >= tL && t < tR) return 'fault';
      if (leak && t >= tR && t < tR2) return 'active';
      return t >= tS2 ? 'done' : t >= tS0 ? 'active' : 'wait';
    }
    if (i === 1) {
      if (leak && t >= tL && t < tP2) return 'hold';
      return t >= tPe ? 'done' : t >= tP ? 'active' : 'wait';
    }
    if (i === 2) return t >= tEe ? 'done' : t >= tE ? 'active' : 'wait';
    return t >= tF ? 'done' : t >= tO ? 'active' : 'wait';
  }
  const doorWord = (pos, nb, leaky, inner) =>
    leaky
      ? ['LEAK', 'r']
      : pos >= 1
        ? ['OPEN', 'g']
        : pos > 0
          ? [inner ? 'CLOSING' : 'OPENING', 'a']
          : nb === 4
            ? ['LOCKED', 'b']
            : [`BOLT ${nb}/4`, 'a'];
  // the giant word at lt: the step (or the leak, the reseal, the ending)
  function word(lt) {
    if (lt >= tF)
      return {
        jp: '気圧均一 扉開放',
        en: 'CYCLE COMPLETE — DOOR OPEN',
        k: 'g',
        inv: lt - tF > 1.2 || flip(lt - tF, 5),
      };
    if (leak && lt >= tL && lt < tR) return { jp: '漏洩', en: 'SEAL LEAK // INNER DOOR', k: 'r', inv: false };
    if (leak && lt >= tR && lt < tP2) return { jp: '再密閉', en: 'RESEAL // PASS 02', k: 'b', inv: false };
    const i = lt >= tO ? 3 : lt >= tE ? 2 : lt >= tP ? 1 : 0;
    return { jp: STEPS[i][0], en: STEPS[i][1], k: 'a', inv: false };
  }

  // ---- the card at lt: its words, its colour, and whether field and band are swapped ----
  function card(lt) {
    const wd = word(lt);
    if (lt >= tF) return { ...wd, w: 'DOOR OPEN' };
    if (leak && lt >= tL && lt < tR) return { ...wd, w: 'SEAL LEAK', inv: flip(lt - tL, 4) };
    if (leak && lt >= tR && lt < tP2) return { ...wd, w: 'RESEAL' };
    return { ...wd, w: wd.en };
  }

  // ---- layout ----
  function geo(w, h, port) {
    if (!port)
      return {
        port,
        band: [h * 0.37, h * 0.27],
        jy: h * 0.37 - 36,
        py: h * 0.64 + 36,
        seq: [w - 60, 44],
        foot: h - 50,
      };
    return { port, band: [h * 0.4, h * 0.16], jy: h * 0.4 - 40, py: h * 0.56 + 40, seq: [w - 50, 200], foot: h - 60 };
  }
  // a box drawn round [x, y, w, h] in ink, solid or not
  const boxed = (x, y, w, h, ink, solid, lw = 4) =>
    solid ? FR(x, y, w, h, ink) : SR(x + lw / 2, y + lw / 2, w - lw, h - lw, ink, lw);

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('s0', lt >= tS0, () => sfx('hydraulic'));
      once('b0', lt >= tB, () => sfx('ratchet'));
      once('s2', lt >= tS2, () => sfx('lock'));
      once('v0', lt >= tP, () => sfx('servo'));
      once('f0', lt >= tP + 0.15, () => sfx('fan'));
      if (leak) {
        once('lk', lt >= tL, () => sfx('ng'));
        once('lk2', lt >= tL + 0.2, () => sfx('alarm'));
        once('r0', lt >= tR, () => sfx('ratchet'));
        once('r1', lt >= tR + 0.6, () => sfx('hydraulic'));
        once('r2', lt >= tR2, () => sfx('lock'));
        once('v2', lt >= tP2, () => sfx('servo'));
        once('f2', lt >= tP2 + 0.15, () => sfx('fan'));
      }
      once('e0', lt >= tE, () => sfx('hydraulic'));
      once('o0', lt >= tO, () => sfx('ratchet'));
      once('o1', lt >= tO1, () => sfx('hydraulic'));
      once('fin', lt >= tF, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        cd = card(lt),
        F = cd.inv ? '#000' : A(cd.k), // the field
        ink = cd.inv ? A(cd.k) : '#000'; // what is drawn on it
      FR(0, 0, w, h, cd.inv ? F : A(cd.k, 0.84));
      // the band and the giant word in it
      const [by, bh] = g.band;
      FR(0, by, w, bh, ink);
      const es = Math.min(bh * 0.68, fit(cd.w, z => FB(z, 900), w - (port ? 100 : 200), 999, 0.66) * 0.72);
      big(cd.w, w / 2, by + bh / 2 + es / 2, es, F, 'center', 0.66);
      // the Japanese, boxed, over the band
      const jsz = port ? 110 : 96,
        js = Math.min(
          jsz,
          fit(cd.jp, z => FM(z, 900), w - 160, 999)
        ),
        jw = MW(cd.jp, FM(js, 900)) + js * 0.9,
        jh = js * 1.5;
      boxed(w / 2 - jw / 2, g.jy - jh, jw, jh, ink, false, 5);
      TI(cd.jp, w / 2, g.jy - jh / 2 + js * 0.04, FM(js, 900), ink, 'center', 'middle');
      // the pressure under it: one big boxed readout
      const P = Pq(lt),
        ps = port ? 104 : 86,
        pf = FB(ps / 0.72, 900),
        pv = P.toFixed(1).padStart(5, '0'),
        unit = 'kPa',
        pw = Math.max(MW('000.0', pf) * 0.7 + MW(unit, FB(ps * 0.4, 900)) + ps * 0.9, port ? 560 : 480),
        ph = ps * 1.7;
      boxed(w / 2 - pw / 2, g.py, pw, ph, ink, false, 5);
      T('CHAMBER PRESSURE  室内気圧', w / 2 - pw / 2 + 18, g.py + 30, FC(port ? 22 : 19, 700), ink);
      T(unit, w / 2 + pw / 2 - 18, g.py + ph - 20, FB(ps * 0.4, 900), ink, 'right');
      T(pv, w / 2 + pw / 2 - 30 - MW(unit, FB(ps * 0.4, 900)), g.py + ph - 20, pf, ink, 'right', 'alphabetic', 0.7);
      // the corners: the lock's name; the sequence; the doors and the outer zone
      const fs = port ? 22 : 19;
      T(`AIRLOCK ${pad(lockNo)}`, port ? 50 : 60, 44 + 40, FB(40 / 0.72, 900), ink, 'left', 'alphabetic', 0.7);
      T(`気閘   ZONE ${zone} // ${P0} kPa SIDE`, port ? 50 : 60, 44 + 72, FC(fs, 700), ink);
      const sb = port ? (w - 100 - 3 * 12) / 4 : 118,
        sh = port ? 56 : 46,
        [sx1, sy] = g.seq;
      STEPS.forEach(([, en], i) => {
        const x = sx1 - (4 - i) * sb - (3 - i) * 12,
          s = stepState(i, lt),
          solid = s === 'done' || s === 'fault' || (s === 'active' && flip(lt, 3)),
          c = solid ? F : ink;
        boxed(x, sy, sb, sh, ink, solid, 3);
        T(
          s === 'fault' ? 'FAULT' : s === 'hold' ? 'HOLD' : en,
          x + sb / 2,
          sy + sh / 2 + 1,
          FB((sh * 0.42) / 0.72, 900),
          c,
          'center',
          'middle',
          0.7
        );
      });
      if (leak && lt >= tR) T('PASS 02', sx1, sy + sh + 28, FC(fs, 700), ink, 'right');
      const [iw] = doorWord(innerPos(lt), boltsIn(lt), fault(lt), true),
        [ow] = doorWord(outerPos(lt), boltsOut(lt), false, false),
        ds = port ? 34 : 30,
        fy = g.foot;
      T('INNER DOOR  内扉', port ? 50 : 60, fy - ds - 14, FC(fs, 700), ink);
      T(iw, port ? 50 : 60, fy, FB(ds / 0.72, 900), ink, 'left', 'alphabetic', 0.72);
      T(`OUTER DOOR  外扉   ZONE ${zone} ${Po} kPa`, w - (port ? 50 : 60), fy - ds - 14, FC(fs, 700), ink, 'right');
      T(ow, w - (port ? 50 : 60), fy, FB(ds / 0.72, 900), ink, 'right', 'alphabetic', 0.72);
      pen(ink, 3);
      X.beginPath();
      X.moveTo(port ? 50 : 60, fy - ds - 40);
      X.lineTo(w - (port ? 50 : 60), fy - ds - 40);
      X.stroke();
      X.restore();
    },
  });
});
