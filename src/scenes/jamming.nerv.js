import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, quant, ri, rr, shuffle, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox, stripes } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
const NB = 120, // spectrum bins across 7.90–8.40 GHz
  F0 = 7.9,
  F1 = 8.4,
  REQ = 6, // the S/J the link needs, dB
  CK = ['c', 'g', 'b', 'w']; // the four carriers' bands

/* Electronic warfare, NERV version: the intruder bands (104987: vertical colour bands, boxed partition labels,
   a vertical boxed UNIDENTIFIED INTRUDER, a big boxed INTRUDER ALERT over the lower right).
   - the X band as vertical bands across the screen: each of our four carriers a band of its own colour, the
     jammers red bands that block whatever they cover (the sweep crossing the band, the barrage burying the
     middle, the followers chasing the hops); a jammer weakened by the null steering turns to stripes and the
     carriers show through; noise is black; under the bands the spectrum as one thin trace and the frequency axis;
   - each carrier boxed LINK #n over its band, riding its hops, turning red JAMMED or LOST;
   - a vertical boxed label up the barrage (BARRAGE JAMMER 弾幕妨害, FULL BAND at the loss);
   - the big boxed status: MONITORING → INTRUDER ALERT → JAMMED (flashing in as the barrage opens) → ECCM ENGAGED
     → JAMMER NULLED / POWER UP → LINK HELD (inverted) or a full-screen 回線喪失 / LINK LOST card;
   - the four ECCM modes as boxes lighting in turn, and the S/J ratio as one readout.
   Same model, timeline, endings (?v=held|lost) and sounds as the original (jamming.js). */
EVN('jamming', { tv: 1.2, eoe: 1.1, rb: 1.2 }, 'tension', () => {
  // ---- the original's setup and model, copied as they are (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    lost = pin === 'lost' || (pin !== 'held' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    net = ri(2, 9),
    set = ri(1, 24),
    tJ1 = snap(rr(1.4, 1.9)), // the sweep jammer appears
    tJ2 = tJ1 + snap(rr(1.2, 1.5)), // the barrage opens
    tE = tJ2 + snap(rr(1.1, 1.35)), // ECCM engages
    tH = tE + snap(0.5), // hopping starts
    tP = tH + snap(rr(1.7, 2.0)), // null steering and power boost
    tEnd = tP + snap(lost ? 2.0 : 1.9),
    dur = tEnd + 2.3,
    Dk = rr(24, 38), // the far station, km
    JR = rr(52, 74), // the jammer, km
    bc = rr(0.42, 0.58) * NB, // the barrage's centre and width, bins
    bwd = rr(0.4, 0.5) * NB,
    sweepP = rr(1.4, 1.8),
    LAG = 2, // the follower's lag, hops
    c0 = [0.14, 0.36, 0.6, 0.84].map(f => Math.round(f * NB + rr(-3, 3))),
    cand = [];
  for (let b = 4; b < NB - 4; b += 3) cand.push(b);
  const hs = shuffle(cand),
    sets = [0, 1, 2, 3].map(i => hs.slice(i * 8, i * 8 + 8)),
    lostOrd = shuffle([0, 1, 2, 3]),
    tLost = [0, 0, 0, 0];
  lostOrd.forEach((l, k) => (tLost[l] = snap(tP + 0.55 + k * 0.32)));
  const sw = [
    ['FREQ HOP', '周波数跳躍', tE],
    ['ERROR CORR', '誤り訂正', tE + 6 * AF],
    ['NULL STEER', '零点指向', tP],
    ['POWER BOOST', '出力増強', tP + 6 * AF],
  ];

  // ---- the model, on the anime grid (q is a multiple of 1/12 s) ----
  const hop = q =>
      q < tH
        ? -1
        : q < tP
          ? Math.floor((q - tH) * 6 + 1e-6)
          : Math.floor((tP - tH) * 6 + 1e-6) + Math.floor((q - tP) * 12 + 1e-6),
    chan = (i, q) => {
      const h = hop(q);
      return h < 0 ? c0[i] : sets[i][h % 8];
    },
    cLev = (i, q) => (!lost && q >= tP + 6 * AF ? 0.7 : 0.6) + 0.04 * hash(i * 3.1 + Math.round(q * 12) * 0.71 + sd),
    barr = q => {
      if (q < tJ2) return null;
      const g = Math.floor(clamp((q - tJ2) / 0.5, 0, 1) * 6) / 6;
      let lo = bc - (bwd / 2) * g,
        hi = bc + (bwd / 2) * g,
        lv = 0.82;
      if (lost && q >= tP) {
        const e = Math.floor(clamp((q - tP) / 0.7, 0, 1) * 6) / 6;
        lo = lerp(lo, 0, e);
        hi = lerp(hi, NB, e);
        lv = 0.82 + 0.12 * e;
      } else if (!lost && q >= tP + 0.25) lv = 0.82 - 0.13 * clamp(Math.floor((q - tP - 0.25) * 6), 0, 4);
      return { lo, hi, lv };
    },
    jSpot = q => (lost || q < tP + 0.25 ? 0.95 : 0.38), // spot jammers, nulled in the held ending
    sweepAt = q => (((q - tJ1) / sweepP) % 1) * NB;
  // the level (0–1) and kind (0 noise, 1 carrier, 2 jammer) of bin b; carriers left out with car = false
  let lvV = 0,
    lvK = 0;
  function lev(b, q, car = true) {
    const k = Math.round(q * 12);
    let v = 0.06 + 0.08 * hash(b * 1.731 + k * 7.13 + sd),
      kd = 0;
    if (car)
      for (let i = 0; i < 4; i++) {
        if (lost && q >= tLost[i] + 0.5) continue;
        const d = Math.abs(b - chan(i, q));
        if (d <= 1) {
          const cv = cLev(i, q) * (d ? 0.7 : 1);
          if (cv > v) ((v = cv), (kd = 1));
        }
      }
    if (q >= tJ1) {
      const d = Math.abs(b - sweepAt(q));
      if (d <= 2.5) {
        const jv = jSpot(q) * (1 - d * 0.1) + 0.03 * hash(b + k * 3.3);
        if (jv > v) ((v = jv), (kd = 2));
      }
    }
    const B = barr(q);
    if (B && b >= B.lo && b < B.hi) {
      const e = Math.min(b - B.lo, B.hi - 1 - b),
        jv = (B.lv + 0.1 * (hash(b * 2.9 + k * 1.37 + sd) - 0.5)) * (e < 1 ? 0.7 : 1);
      if (jv > v) ((v = jv), (kd = 2));
    }
    const h = hop(q);
    if (h >= LAG)
      for (let i = 0; i < 4; i++) {
        const d = Math.abs(b - sets[i][(h - LAG) % 8]);
        if (d <= 1) {
          const jv = jSpot(q) * (d ? 0.75 : 0.92);
          if (jv > v) ((v = jv), (kd = 2));
        }
      }
    lvV = Math.min(1, v);
    lvK = kd;
  }
  // a link's state: OK, JAM (the jammer is above the carrier on its channel) or LOST
  const linkSt = (i, q) => {
    if (lost && q >= tLost[i]) return 2;
    if (q < tJ1) return 0;
    lev(chan(i, q), q, false);
    return lvK === 2 && lvV > cLev(i, q) ? 1 : 0;
  };
  // the S/J ratio, on a quarter-second cycle (null before the jammer)
  const sjr = t => {
    const q = Math.floor(t * 4) / 4,
      j = hash(q * 9.7 + sd) - 0.5,
      s = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
    if (q < tJ1) return null;
    if (q < tJ2) return 11 + j * 3;
    if (q < tH) return -7.5 + j * 2;
    if (q < tP) return lerp(-7.5, 1.5, (q - tH) / (tP - tH)) + j * 1.5;
    const p = s((q - tP) / (tEnd - tP));
    return lost ? lerp(1.5, -19, p) + j * 1.2 : lerp(1.5, 13.5, p) + j * 0.8;
  };
  const btr = v => clamp(Dk * Math.pow(10, (v - REQ) / 20), 0, 99.9);

  const PH = [
    [tJ1, 'MONITORING', '監視中', 'a'],
    [tE, 'JAMMING DETECTED', '妨害探知', 'r'],
    [tP, 'ECCM ENGAGED', '対抗手段発動', 'b'],
    [tEnd, lost ? 'JAMMER POWER UP' : 'JAMMER NULLED', lost ? '妨害出力増大' : '妨害抑圧', lost ? 'r' : 'a'],
    [1e9, lost ? 'LINK LOST' : 'LINK HELD', lost ? '回線喪失' : '通信確保', lost ? 'r' : 'g'],
  ];
  // the step ladder: when each step starts, its words and colour
  const STEPS = [
    [tJ1, 'SWEEP', '掃引妨害', 'r'],
    [tJ2, 'BARRAGE', '弾幕妨害', 'r'],
    [tE, 'ECCM', '対抗手段', 'b'],
    [tH, 'HOP', '周波数跳躍', 'b'],
    [tP, lost ? 'POWER UP' : 'NULL', lost ? '妨害増強' : '妨害抑圧', lost ? 'r' : 'a'],
    [tEnd, lost ? 'LOST' : 'HELD', lost ? '回線喪失' : '通信確保', lost ? 'r' : 'g'],
  ];
  void [Dk, JR, btr, set, clk0, STEPS, linkSt];

  // the status words: the original's phases, with the sweep's alert and the barrage's JAMMED between
  const ST = [
    [tJ1, 'MONITORING', '監視中', 'a'],
    [tJ2, 'INTRUDER ALERT', '妨害探知', 'r'],
    [tE, 'JAMMED', '妨害', 'r'],
    [tP, 'ECCM ENGAGED', '対抗手段発動', 'b'],
    [tEnd, lost ? 'JAMMER POWER UP' : 'JAMMER NULLED', lost ? '妨害出力増大' : '妨害抑圧', lost ? 'r' : 'a'],
    [1e9, lost ? 'LINK LOST' : 'LINK HELD', lost ? '回線喪失' : '通信確保', lost ? 'r' : 'g'],
  ];
  // a band's kind at bin b: 0 noise, 1 + i carrier i, -1 a jammer on top, -2 a jammer weakened by the nulling
  const kinds = new Int8Array(NB),
    lvls = new Float32Array(NB);
  function scan(q) {
    for (let b = 0; b < NB; b++) {
      lev(b, q);
      lvls[b] = lvV;
      let k = 0;
      if (lvK === 2) k = lvV >= 0.6 ? -1 : -2;
      else if (lvK === 1)
        for (let i = 0; i < 4; i++) if (Math.abs(b - chan(i, q)) <= 1 && !(lost && q >= tLost[i] + 0.5)) k = 1 + i;
      kinds[b] = k;
    }
  }

  // a giant word's width (big() at cap height h), measured once
  const wm = new Map(),
    wOf = (s, h) => {
      const k = s + '|' + h + '|' + E.id + fontKey();
      if (!wm.has(k)) wm.set(k, MW(s, FB(h / 0.72, 900)) * 0.62);
      return wm.get(k);
    };
  return flickered({
    dur,
    draw(lt) {
      const q = quant(lt, 12),
        h = hop(q);
      once('in', true, () => (sfx('stat'), sfx('fan')));
      once('j1', lt >= tJ1, () => (sfx('alarm'), chatS('relay')));
      once('j2', lt >= tJ2, () => (sfx('radio'), sfx('ng')));
      once('tbl', lt >= tE, () => sfx('punch'));
      sw.forEach((s, i) => once('sw' + i, lt >= s[2], () => sfx(i % 2 ? 'relay' : 'stepper')));
      once('h' + h, h >= 0, () => chatS('tick', h % 2 === 0));
      once('p', lt >= tP, () => (lost ? sfx('alarm3') : sfx('lock')));
      if (lost) tLost.forEach((t, i) => once('l' + i, lt >= t, () => chatS('stamp')));
      once('fin', lt >= tEnd, () => (lost ? sfx('down') : sfx('ok')));

      const { w, h: sh, port } = stage(),
        O = A('a'),
        M = port ? 30 : 50,
        fx0 = M,
        fx1 = w - M,
        fy0 = port ? 330 : 112,
        fy1 = port ? Math.min(sh - 640, 1300) : 690,
        bw = (fx1 - fx0) / NB,
        bx = b => fx0 + b * bw;

      // ---- the title and the ECCM modes ----
      cap('ELECTRONIC WARFARE', `電子戦   NET 0${net} // X BAND // SET ${pad(set)}`, M, port ? 56 : 24, port ? 28 : 22);
      {
        const ew = port ? (w - 2 * M - 10) / 2 : 168,
          eh = port ? 46 : 38;
        sw.forEach(([en, , t0], i) => {
          const x = port ? M + (i % 2) * (ew + 10) : w - M - (4 - i) * (ew + 8) + 8,
            y = port ? 180 + Math.floor(i / 2) * (eh + 10) : 24,
            on = lt >= t0,
            fill = on && (lt - t0 > 0.8 || flip(lt - t0, 5)),
            k = i >= 2 && lost ? 'r' : 'b';
          if (fill) FR(x, y, ew, eh, A(k));
          else SR(x + 1, y + 1, ew - 2, eh - 2, A(on ? k : 'a', on ? 1 : 0.45), 2);
          T(
            en,
            x + ew / 2,
            y + eh / 2 + 1,
            FB(port ? 20 : 17, 900),
            fill ? '#000' : A(on ? k : 'a', on ? 1 : 0.55),
            'center',
            'middle',
            0.86
          );
        });
      }

      // ---- the bands ----
      scan(q);
      const sweepOn = q >= tJ1 && q < tJ2 + 0.6;
      let b0 = 0;
      for (let b = 1; b <= NB; b++) {
        if (b < NB && kinds[b] === kinds[b0]) continue;
        const k = kinds[b0],
          x = bx(b0),
          ww = bx(b) - x;
        if (k === -1) FR(x, fy0, ww, fy1 - fy0, A('r'));
        else if (k === -2) {
          SR(x, fy0 + 1, ww, fy1 - fy0 - 2, A('r', 0.8), 2);
          stripes(x, fy0, ww, fy1 - fy0, A('r', 0.45), 18, 0);
        } else if (k > 0) FR(x - bw, fy0, ww + 2 * bw, fy1 - fy0, A(CK[k - 1]));
        b0 = b;
      }
      // a thin frame round the field
      SR(fx0 - 6, fy0 - 6, fx1 - fx0 + 12, fy1 - fy0 + 12, A('a', 0.6), 2);

      // ---- the spectrum: one trace under the bands, and the frequency axis ----
      const sy0 = fy1 + 22,
        sy1 = fy1 + (port ? 150 : 96);
      pen(O, 2);
      X.beginPath();
      for (let b = 0; b < NB; b++) {
        const y = sy1 - lvls[b] * (sy1 - sy0);
        b ? X.lineTo(bx(b + 0.5), y) : X.moveTo(bx(0.5), y);
      }
      X.stroke();
      // the line the links need
      pen(A('g', 0.7), 1.5, [8, 6]);
      X.beginPath();
      X.moveTo(fx0, sy1 - 0.5 * (sy1 - sy0));
      X.lineTo(fx1, sy1 - 0.5 * (sy1 - sy0));
      X.stroke();
      X.setLineDash([]);
      pen(O, 2);
      X.beginPath();
      X.moveTo(fx0, sy1 + 4);
      X.lineTo(fx1, sy1 + 4);
      for (let i = 0; i <= 10; i++) {
        X.moveTo(fx0 + (i * (fx1 - fx0)) / 10, sy1 + 4);
        X.lineTo(fx0 + (i * (fx1 - fx0)) / 10, sy1 + (i % 2 ? 12 : 18));
      }
      X.stroke();
      const af = FB(port ? 17 : 15, 900);
      for (let i = 0; i <= 10; i += 2)
        T(
          (F0 + ((F1 - F0) * i) / 10).toFixed(2),
          fx0 + (i * (fx1 - fx0)) / 10,
          sy1 + 38,
          af,
          O,
          i ? (i === 10 ? 'right' : 'center') : 'left'
        );
      T('GHz', fx1, sy1 + 60, af, O, 'right');

      // ---- the labels on the bands ----
      // the carriers: LINK #n boxed over their bands, riding the hops
      const lfs = port ? 20 : 22;
      for (let i = 0; i < 4; i++) {
        const isLost = lost && q >= tLost[i],
          c = chan(i, q),
          jam = !isLost && kinds[c] !== 1 + i && q >= tJ1,
          k = isLost ? 'r' : jam ? (flip(lt, 6) ? 'w' : 'r') : 'a',
          x = clamp(bx(c + 0.5), fx0 + 40, fx1 - 40),
          y = fy0 + 24 + (port ? i * 80 : (i % 2) * 84);
        mbox(
          [
            ['LINK', 1],
            [isLost ? 'LOST' : jam ? 'JAMMED' : '#' + (i + 1), 1],
          ],
          x,
          y,
          lfs,
          k,
          'center',
          false
        );
      }
      // the jammer: a vertical boxed label up the sweep, then the barrage
      {
        const B = barr(q),
          full = lost && q >= tP,
          [s, sj] = full
            ? ['FULL BAND JAMMER', '全域妨害']
            : B
              ? ['BARRAGE JAMMER', '弾幕妨害']
              : sweepOn
                ? ['SWEEP JAMMER', '掃引妨害']
                : ['', ''],
          x = B ? bx((B.lo + B.hi) / 2) : bx(sweepAt(q)) + 40,
          y = (fy0 + fy1) / 2 + (port ? 120 : 40);
        if (s && (B || q >= tJ1)) {
          X.save();
          X.translate(clamp(x, fx0 + 30, fx1 - 30), y);
          X.rotate(Math.PI / 2);
          const fs = port ? 26 : 30,
            w1 = lbox(s, -fs * 1.6, -fs * 0.72, fs, 'r', false, 'center', '#000');
          lbox(sj, w1 / 2 - fs * 1.6 + 12, -fs * 0.72, fs, 'r', true, 'left');
          X.restore();
        }
      }

      // ---- the big boxed status over the lower right, the S/J readout at the lower left ----
      const i = ST.findIndex(p => lt < p[0]),
        [en, jp, k] = ST[i].slice(1),
        tBeg = i ? ST[i - 1][0] : 0,
        fin = i === ST.length - 1,
        blank = i > 0 && lt - tBeg < 2 * AF,
        inv = fin ? lt - tBeg > 0.8 || flip(lt - tBeg, 5) : k === 'r' ? flip(lt - tBeg, 5) : false,
        // the barrage's JAMMED cuts in with two hard flips, then holds (the original's plate)
        cut = en === 'JAMMED' ? strobe(lt - tJ2, 5, [1, 1, 1, 1, 5], true) : true,
        bh = port ? 116 : 96,
        bfs = bh * 0.72,
        bwid = Math.min(fx1 - fx0 - 40, 64 + wOf(en, bfs * 0.72)),
        rx = port ? w / 2 + bwid / 2 : fx1 - 40,
        by = port ? sy1 + 110 : fy1 - 40 - bh;
      if (!blank && cut) {
        T('SUBCOMPUTER // NET 0' + net, rx - bwid, by - 14, FB(port ? 24 : 26, 900), A(k), 'left', 'alphabetic', 0.86);
        FR(rx - bwid, by, bwid, bh, inv ? A(k) : '#000');
        SR(rx - bwid + 2, by + 2, bwid - 4, bh - 4, A(k), 4);
        big(en, rx - bwid / 2, by + bh / 2 + bfs * 0.36, bfs * 0.72, inv ? '#000' : A(k), 'center', 0.62);
        T(jp, rx, by + bh + (port ? 40 : 34), FM(port ? 28 : 24), A(k), 'right', 'middle');
      }
      {
        const v = sjr(lt),
          ry = port ? sh - 70 : fy1 - 30,
          ok = v != null && v >= REQ;
        if (!port) FR(fx0 + 10, ry - 96, 300, 110, '#000');
        T(
          'S/J RATIO  信号対妨害比   REQ +' + REQ + ' dB',
          M + (port ? 0 : 20),
          ry - (port ? 78 : 66),
          FB(port ? 20 : 17, 900),
          O
        );
        T('dB', M + (port ? 230 : 210), ry, FB(port ? 26 : 22, 900), O);
        T(
          v == null ? '--.-' : (v < 0 ? '-' : '+') + Math.abs(v).toFixed(1).padStart(4, '0'),
          M + (port ? 220 : 200),
          ry,
          FB((port ? 62 : 48) / 0.72, 900),
          v == null ? A('a', 0.5) : ok ? A('g') : A('r'),
          'right',
          'alphabetic',
          0.7
        );
      }

      // ---- the loss fills the screen: red and black swap at 2.5 a second for 1.2 s, then it holds red ----
      if (lost && lt >= tEnd) {
        const u = lt - tEnd,
          iv = u > 1.2 || flip(u, 5),
          c = iv ? '#000' : A('r');
        X.save();
        X.setTransform(1, 0, 0, 1, 0, 0);
        X.fillStyle = iv ? A('r') : '#000';
        X.fillRect(0, 0, X.canvas.width, X.canvas.height);
        X.restore();
        SR(24, 24, w - 48, sh - 48, c, 4);
        const js = Math.min((w * 0.86) / (port ? 2 : 4), sh * (port ? 0.2 : 0.4)),
          es = Math.min(port ? 120 : 170, (w * 0.7) / 5);
        if (port) {
          TI('回線', w / 2, sh * 0.27, FM(js), c, 'center', 'middle');
          TI('喪失', w / 2, sh * 0.27 + js * 1.1, FM(js), c, 'center', 'middle');
        } else TI('回線喪失', w / 2, sh * 0.42, FM(js), c, 'center', 'middle');
        big('LINK LOST', w / 2, sh * (port ? 0.72 : 0.8), es, c, 'center', 0.8);
        T(
          'ALL CARRIERS BURIED // 全回線途絶',
          w / 2,
          sh * (port ? 0.72 : 0.8) + 60,
          FB(port ? 30 : 28, 900),
          c,
          'center'
        );
      }
      X.restore();
    },
  });
});
