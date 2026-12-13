import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T, fit } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  fr = t => Math.round(t * 24) * AF;

/* Containment injection, NERV version: the CIRCULATION PUMP shot (70494): a giant title along the top over a rule,
   a scale down a ruled column at the left, a large black field and a short row of fat mint bars along an axis.
   - the cage's eight sections across the field, the resin's level in each as one stepped line rising from the
     floor (the 0 of the scale), a thin stream falling from each nozzle while it is open;
   - the hardening thickens each section's step and turns it orange, then fat and green as it sets (one white cel);
   - the four injection pumps as stacks of fat bars under the floor (one bar a 0.5 MPa), each under its two
     sections, boxed PUMP:01 … PUMP:04 under them;
   - a leak (?v=leak|clean as the original) turns its section's step red and a red LEAK DETECTED box flashes over
     it, then VALVE SHUT and REFILL;
   - the status under the rule (STANDBY … SOLIDIFIED / 硬化完了) and one readout, the fill, then the cure.
   Same sections, timing and sounds as the original (bakelite.js). */
EVN('bakelite', { tv: 1.2, eoe: 1.0, rb: 1.0 }, 'plan', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    leak = pin === 'leak' || (pin !== 'clean' && chance(0.4)),
    NS = 8, // sections
    NL = 24, // fill steps a section
    cage = pad(ri(1, 14)),
    cap3 = ri(9, 14) * 100, // m³ a section
    sd = rr(0, 99),
    clk0 = ri(2, 40) * 60 + ri(0, 59),
    t0 = fr(rr(0.35, 0.5)),
    ord = shuffle([...Array(NS).keys()]),
    S = [];
  for (let i = 0; i < NS; i++) {
    const tO = fr(t0 + 0.25 + ord.indexOf(i) * 3 * AF); // the nozzle opens
    S.push({ i, tO, tS: tO + 10 * AF, D: rr(3.6, 4.2), per: ri(2, 4), ph: ri(0, 3), p: i >> 1, q: rr(0.85, 1.1) });
  }
  const beat = (s, lt) => (Math.floor((lt * 24 + s.ph) / s.per) * s.per - s.ph) * AF,
    base = (s, q) => {
      const u = clamp((q - s.tS) / s.D, 0, 1);
      return Math.floor((1 - (1 - u) ** 1.25) * NL + 1e-6);
    };
  let Lk = null;
  if (leak) {
    Lk = S[ri(1, NS - 2)];
    Lk.tL0 = fr(Lk.tS + Lk.D * rr(0.42, 0.52));
    Lk.tV = fr(Lk.tL0 + rr(1.0, 1.2));
    Lk.tR = fr(Lk.tV + rr(0.55, 0.7));
    Lk.l0 = base(Lk, Lk.tL0);
    Lk.lV = Math.max(2, Lk.l0 - Math.floor((Lk.tV - Lk.tL0) * 7));
  }
  function level(s, lt) {
    const q = beat(s, lt);
    if (!s.tL0 || q < s.tL0) return base(s, q);
    if (q < s.tV) return Math.max(s.lV, s.l0 - Math.floor((q - s.tL0) * 7));
    if (q < s.tR) return s.lV;
    return Math.min(NL, s.lV + Math.floor((q - s.tR) * 9));
  }
  for (const s of S) {
    let f = Math.round(s.tS * 24);
    while (f < 30 * 24 && level(s, f * AF) < NL) f++;
    s.tF = f * AF;
    s.tC = s.tF + 2 * AF;
  }
  const tAllIn = Math.max(...S.map(s => s.tS)),
    tFull = Math.max(...S.map(s => s.tF)),
    tH0 = fr(tFull + 0.5),
    DH = rr(2.3, 2.6),
    byFull = [...S].sort((a, b) => a.tF - b.tF);
  byFull.forEach((s, k) => (s.hs = tH0 + k * 2 * AF));
  const tH1 = fr(Math.max(...S.map(s => s.hs)) + DH + 2 * AF),
    dur = tH1 + 2.2;
  const open = (s, lt) => lt >= s.tO && lt < s.tC && !(s.tV && lt >= s.tV && lt < s.tR),
    hard = (s, lt) => clamp((quant(lt, 12) - s.hs) / DH, 0, 1),
    stg = h => (h <= 0 ? 0 : h >= 1 ? 4 : 1 + Math.floor(h * 3)),
    hAvg = lt => S.reduce((a, s) => a + hard(s, lt), 0) / NS,
    vol = lt => Math.round(S.reduce((a, s) => a + (level(s, lt) / NL) * cap3 * s.q, 0)),
    VMAX = S.reduce((a, s) => a + cap3 * s.q, 0);
  const P = [0, 1, 2, 3].map(p => {
    const ss = S.filter(s => s.p === p);
    return {
      ss,
      t0: fr(t0 + p * 4 * AF),
      t1: Math.max(...ss.map(s => s.tC)),
      a0: rr(0, TAU),
      pr: rr(2.2, 2.8),
      lk: ss.includes(Lk),
    };
  });
  const run = (p, lt) => lt >= p.t0 && lt < p.t1;
  function pres(p, lt) {
    if (!run(p, lt)) return 0;
    const q = quant(lt, 12),
      up = clamp((q - p.t0) / 0.33, 0, 1),
      j = (hash(Math.floor(q * 12) * 1.7 + p.a0 * 9 + sd) - 0.5) * 0.08;
    return p.pr * up * (p.lk && lt >= Lk.tL0 && lt < Lk.tV ? 0.48 : 1) + j * up;
  }
  // the original's resin readouts' draws (temperature, peak, viscosity), kept for the random state
  void [rr(21, 24), rr(50, 60), rr(0.8, 1.1)];
  void clk0;

  const PH = [
    [0, 'STANDBY', '待機', 'a'],
    [t0, 'INJECTING', '注入開始', 'a'],
    [tAllIn, 'FILLING', '充填中', 'a'],
  ];
  if (Lk)
    PH.push(
      [Lk.tL0, 'LEAK DETECTED', '漏出検知', 'r'],
      [Lk.tV, 'VALVE SHUT', '弁閉鎖', 'b'],
      [Lk.tR, 'REFILL', '再注入', 'a']
    );
  PH.push(
    [tFull, 'FILL COMPLETE', '充填完了', 'g'],
    [tH0, 'HARDENING', '硬化中', 'a'],
    [tH1, 'SOLIDIFIED', '硬化完了', 'g']
  );
  PH.sort((a, b) => a[0] - b[0]);
  const phase = lt => {
    let i = 0;
    while (i + 1 < PH.length && lt >= PH[i + 1][0]) i++;
    return i;
  };
  const TTL = 'BAKELITE INJECTION:CAGE ' + cage,
    fits = new Map(),
    fitB = (s, mw, mh) => {
      const k = s + '|' + mw + '|' + mh;
      if (!fits.has(k))
        fits.set(
          k,
          fit(s, z => FB(z / 0.72, 900), mw, mh, 0.62)
        );
      return fits.get(k);
    };

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const p of P) once('p' + p.t0, lt >= p.t0, () => chatS('relay'));
      for (const s of S) {
        once('o' + s.i, lt >= s.tO, () => chatS('tick'));
        once('c' + s.i, lt >= s.tC, () => chatS('lock'));
      }
      once('fill', lt >= tAllIn, () => sfx('chatter'));
      if (Lk) {
        once('leak', lt >= Lk.tL0, () => (sfx('alarm'), sfx('ng')));
        once('shut', lt >= Lk.tV, () => sfx('lock'));
        once('refill', lt >= Lk.tR, () => sfx('relay'));
      }
      once('full', lt >= tFull, () => sfx('ok'));
      once('hard', lt >= tH0, () => sfx('field'));
      for (const s of S) once('h' + s.i, lt >= s.hs + DH, () => chatS('blip', 1700 + s.i * 90));
      once('fin', lt >= tH1, () => (sfx('stamp'), sfx('ok')));

      const { w, h, port } = stage(),
        O = A('a'),
        G = A('g'),
        // the ruled column at the left and the rule under the title
        cx0 = port ? 30 : 50,
        cx1 = cx0 + (port ? 104 : 124),
        ty = port ? 300 : 150,
        fx0 = cx1 + (port ? 26 : 34),
        fx1 = w - (port ? 34 : 56),
        y100 = port ? 520 : 360, // the scale's 100
        floor = port ? Math.min(h - 520, 1400) : 664,
        FH = floor - y100,
        cw = (fx1 - fx0) / NS,
        nzY = y100 - (port ? 64 : 50), // the nozzles
        pb = port ? h - 260 : 836, // the pumps' baseline
        segH = port ? 26 : 19,
        segG = port ? 8 : 6;

      // ---- the rules: two down the column, one under the title ----
      FR(cx0, 0, 4, h, O);
      FR(cx1, 0, 4, h, O);
      FR(cx0, ty, w - (port ? 20 : 40) - cx0, 4, O);
      // ---- the title: giant along the top (two lines in portrait); 注入 in the column's head ----
      if (!port) {
        const th = Math.min(78, fitB(TTL, fx1 - fx0 + 10, 78));
        big(TTL, fx0 - 4, ty - 30, th, O);
      } else {
        const l1 = 'BAKELITE',
          l2 = 'INJECTION:CAGE ' + cage,
          th = Math.min(96, fitB(l2, fx1 - fx0, 96));
        big(l1, fx0 - 4, ty - 52 - th * 1.32, th, O);
        big(l2, fx0 - 4, ty - 40, th, O);
      }
      T('注入', (cx0 + cx1) / 2 + 2, ty / 2 + 10, FM(port ? 46 : 50), O, 'center', 'middle');
      T('ベークライト', (cx0 + cx1) / 2 + 2, ty - 26, FM(port ? 15 : 15), O, 'center', 'middle');

      // ---- the scale: fill % down the column, ticks on to the screen's foot ----
      pen(O, 2);
      X.beginPath();
      const step = FH / 20;
      for (let i = 0; y100 + i * step < h + step; i++) {
        const y = y100 + i * step,
          maj = i % 2 === 0;
        X.moveTo(cx1, y);
        X.lineTo(cx1 - (maj ? 22 : 12), y);
        X.moveTo(cx0 + 4, y);
        X.lineTo(cx0 + 4 + (maj ? 16 : 9), y);
      }
      X.stroke();
      const sf = FB(port ? 26 : 23, 900);
      for (let i = 0; i <= 10; i++) {
        const y = y100 + i * step * 2,
          v = 100 - i * 10;
        T(v ? '+' + v : '0', cx1 - 28, y, i === 10 ? FB(port ? 40 : 34, 900) : sf, O, 'right', 'middle', 0.8);
      }
      T('%', cx1 - 28, y100 - 34, FB(18, 900), O, 'right', 'middle');
      // the floor: the axis across the field
      FR(cx1, floor - 2, fx1 - cx1, 4, O);

      // ---- the status and the one readout, under the rule ----
      const pi = phase(lt),
        [tBeg, en, jp, k] = PH[pi],
        fin = en === 'SOLIDIFIED',
        blank = pi > 0 && lt - tBeg < 2 * AF,
        inv = fin ? lt - tBeg > 1.2 || flip(lt - tBeg, 5) : en === 'LEAK DETECTED' ? flip(lt - tBeg, 5) : false,
        sy = ty + (port ? 40 : 22);
      if (!blank) cap(en, jp, fx0, sy, port ? 30 : 26, k);
      if (inv) lbox(en, fx0, sy, port ? 30 : 26, k, true);
      const curing = lt >= tH0,
        pct = curing ? hAvg(lt) * 100 : (vol(lt) / VMAX) * 100,
        rh = port ? 90 : 62,
        rx = port ? fx1 : fx1,
        ry = port ? h - 60 : sy + rh + 24;
      T(curing ? 'CURE  硬化' : 'FILL  充填', rx, ry - rh - 12, FB(port ? 24 : 19, 900), O, 'right');
      T('%', rx, ry, FB(port ? 40 : 30, 900), O, 'right');
      T(
        pad(Math.floor(pct), 3),
        rx - (port ? 40 : 30),
        ry,
        FB(rh / 0.72, 900),
        A(fin ? 'g' : 'b'),
        'right',
        'alphabetic',
        0.62
      );

      // ---- the sections: names over the field, the nozzles, the streams, the stepped level line ----
      const cf = FB(port ? 20 : 17, 900);
      pen(A('a', 0.5), 2);
      X.beginPath();
      for (let i = 1; i < NS; i++) {
        X.moveTo(fx0 + i * cw, floor);
        X.lineTo(fx0 + i * cw, floor + 14);
        X.moveTo(fx0 + i * cw, nzY - 22);
        X.lineTo(fx0 + i * cw, nzY - 8);
      }
      X.stroke();
      const lvY = S.map(s => floor - (level(s, lt) / NL) * FH);
      for (const s of S) {
        const x = fx0 + (s.i + 0.5) * cw,
          on = open(s, lt),
          shut = s.tV && lt >= s.tV && lt < s.tR;
        T('S' + pad(s.i + 1), x, nzY - 30, cf, O, 'center', 'alphabetic');
        // the nozzle: a small block, lit while open, red while shut
        X.fillStyle = shut ? A('r') : on ? A('b') : '#000';
        X.beginPath();
        X.moveTo(x - 14, nzY - 6);
        X.lineTo(x + 14, nzY - 6);
        X.lineTo(x + 5, nzY + 8);
        X.lineTo(x - 5, nzY + 8);
        X.closePath();
        X.fill();
        if (!on && !shut) {
          pen(A('a', 0.7), 1.5);
          X.stroke();
        }
        if (on) {
          const f = lt < s.tS ? clamp(quant(lt - s.tO, 12) / (s.tS - s.tO), 0, 1) : 1,
            ye = nzY + 10 + (lvY[s.i] - nzY - 10) * f;
          FR(x - 1.5, nzY + 10, 3, ye - nzY - 10, A('b'));
        }
      }
      // the risers between the steps, thin, one path
      pen(A('b', 0.55), 2);
      X.beginPath();
      for (let i = 1; i < NS; i++) {
        if (level(S[i - 1], lt) <= 0 && level(S[i], lt) <= 0) continue;
        X.moveTo(fx0 + i * cw, lvY[i - 1]);
        X.lineTo(fx0 + i * cw, lvY[i]);
      }
      X.stroke();
      // the cure: a section's resin turns into a stack of bars under its step as it sets, outlined while curing
      // (every third slot, every second, every one), then fat solid green bars (one white cel)
      const pitch = segH + segG,
        oPath = new Path2D(),
        gPath = new Path2D(),
        wPath = new Path2D();
      for (const s of S) {
        const st = stg(hard(s, lt));
        if (!st) continue;
        const n = Math.floor((floor - 6 - lvY[s.i]) / pitch),
          bx = fx0 + s.i * cw + 8,
          bw = cw - 16,
          wc = lt >= s.hs + DH && lt < s.hs + DH + AF;
        for (let j = 0; j < n; j++) {
          const y = floor - 6 - (j + 1) * pitch + segG;
          if (st >= 4) (wc ? wPath : gPath).roundRect(bx, y, bw, segH, 4);
          else if (j % (4 - st) === 0) oPath.rect(bx, y, bw, segH);
        }
      }
      X.fillStyle = G;
      X.fill(gPath);
      X.fillStyle = A('w');
      X.fill(wPath);
      pen(O, 2);
      X.stroke(oPath);
      // each section's step: yellow liquid, thickening orange as it cures, fat green set, red while it leaks
      for (const s of S) {
        if (level(s, lt) <= 0) continue;
        const st = stg(hard(s, lt)),
          lk = s.tL0 && lt >= s.tL0 && lt < s.tV,
          wc = lt >= s.hs + DH && lt < s.hs + DH + AF,
          th = [5, 8, 11, 14, 20][st],
          c = wc ? A('w') : lk ? (flip(lt, 5) ? A('r') : '#000') : st >= 4 ? G : st ? O : A('b');
        FR(fx0 + s.i * cw + 3, lvY[s.i] - th / 2, cw - 6, th, c);
      }
      // the leak's box over its section
      if (Lk && lt >= Lk.tL0) {
        const x = clamp(fx0 + (Lk.i + 0.5) * cw, fx0 + 160, fx1 - 160),
          y = Math.min(lvY[Lk.i], floor) - (port ? 150 : 120),
          nm = '  // S' + pad(Lk.i + 1);
        if (lt < Lk.tV) {
          if (flip(lt - Lk.tL0, 5)) lbox('LEAK DETECTED' + nm, x, y, port ? 30 : 28, 'r', true, 'center');
          else lbox('LEAK DETECTED' + nm, x, y, port ? 30 : 28, 'r', false, 'center', '#000');
          T('漏出検知', x, y + (port ? 74 : 68), FM(port ? 24 : 22), A('r'), 'center', 'middle');
        } else if (lt < Lk.tR) lbox('VALVE SHUT' + nm, x, y, port ? 28 : 24, 'b', false, 'center', '#000');
        else if (lt < Lk.tR + 0.9) lbox('REFILL' + nm, x, y, port ? 28 : 24, 'a', false, 'center', '#000');
      }

      // ---- the pumps: stacks of fat mint bars, one a 0.5 MPa, under their two sections ----
      const lf = port ? 22 : 21;
      for (let p = 0; p < 4; p++) {
        const q = P[p],
          bx = fx0 + p * 2 * cw + 10,
          bw = 2 * cw - 20,
          n = Math.round(clamp(pres(q, lt), 0, 3) / 0.5),
          r = run(q, lt);
        X.fillStyle = q.lk && lt >= Lk.tL0 && lt < Lk.tV ? A('r') : G;
        X.beginPath();
        for (let j = 0; j < n; j++) X.roundRect(bx, pb - (j + 1) * (segH + segG) + segG, bw, segH, 4);
        X.fill();
        if (!r) SR(bx + 1, pb - segH, bw - 2, segH - 1, A('g', 0.4), 1.5);
        lbox('PUMP:' + pad(p + 1), bx + bw / 2, pb + 10, lf, 'a', false, 'center', null);
      }
      if (port) T('INJECTION PUMPS  注入ポンプ   MPa', fx0, pb + 92, FC(20, 700), O);
      X.restore();
    },
  });
});
