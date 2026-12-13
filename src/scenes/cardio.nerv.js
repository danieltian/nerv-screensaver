import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, n1, pad, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, T, TI } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox, ruler } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

// a heart-shaped lamp (as the original's)
function heart(cx, cy, s) {
  X.beginPath();
  X.moveTo(cx, cy + s * 0.5);
  X.bezierCurveTo(cx - s * 0.2, cy + s * 0.3, cx - s * 0.5, cy + s * 0.05, cx - s * 0.5, cy - s * 0.18);
  X.bezierCurveTo(cx - s * 0.5, cy - s * 0.42, cx - s * 0.12, cy - s * 0.5, cx, cy - s * 0.24);
  X.bezierCurveTo(cx + s * 0.12, cy - s * 0.5, cx + s * 0.5, cy - s * 0.42, cx + s * 0.5, cy - s * 0.18);
  X.bezierCurveTo(cx + s * 0.5, cy + s * 0.05, cx + s * 0.2, cy + s * 0.3, cx, cy + s * 0.5);
  X.closePath();
}

/* Pilot vital signs, NERV version: the psychograph frame (v2-S05 / v4-S53, stills 169654, 169946): green vertical
   lines with + crosses between them, an orange ruler down the left and along the foot, one trace, and boxes in the
   corners (VITAL SIGN DISPLAY / Phase n, the pilot's plate, the alarm boxes like APPROACHING LIMITS / DANGER).
   - the ECG is the one trace, written by a sweeping bar with an erase gap ahead of it (5 s across), the breathing
     curve a thin second line under it on its own 10 s sweep; premature beats are marked PVC, the injection SED;
   - the heart rate in a box over the frame, its lamp lit on every beat; SpO2 and blood pressure in a second box;
   - the phase in the title's sub line, the state in the alarm boxes at the right (TACHYCARDIA swapping solid and
     outline at 2.5 a second), the sedative's ten dose cells at the foot.
   Same data, timeline, variants (?v=hold|stable) and sounds as the original (cardio.js), whose setup is copied so
   both versions show the same run. The sync ratio, temperature, respiration rate and the trend strip go. */
EVN('cardio', { tv: 1.2, eoe: 1.1, rb: 1.1 }, 'tension', () => {
  // ---- copied from cardio.js: the same random draws in the same order ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    hold = pin === 'hold' || (pin !== 'stable' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    hb = rr(66, 76), // resting heart rate
    hp = rr(162, 174), // the peak
    ht = hold ? rr(124, 134) : rr(74, 84), // where it settles
    tS1 = Math.round(rr(2.0, 2.6) * 24) * AF, // stress begins
    tA = tS1 + Math.round(rr(2.2, 2.7) * 24) * AF, // the rate passes 140: TACHYCARDIA
    tSed = tA + Math.round(rr(1.5, 1.9) * 24) * AF, // the sedative goes in
    NC = 10,
    tSedE = tSed + NC * 2 * AF,
    tD = tSedE + 0.25, // the rate starts to fall
    tSt = tD + 2.1, // settled
    dur = tSt + (hold ? 2.4 : 2.2),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    so0 = ri(97, 99),
    sdip = ri(4, 6),
    rb0 = rr(12, 16),
    rpk = rr(28, 34),
    tb0 = rr(36.4, 36.8),
    bs0 = ri(112, 122),
    bd0 = ri(70, 78),
    sy0 = rr(66, 74),
    off = rr(0, 5), // where the ECG sweep is when the screen comes up
    offR = rr(0, 10),
    WS = 5, // seconds across the ECG
    WR = 10; // seconds across the respiration trace
  const HR = t => {
      if (t < tS1) return hb + 2 * n1(t * 0.7 + sd);
      if (t < tA) return lerp(hb + 2 * n1(tS1 * 0.7 + sd), 140, Math.pow((t - tS1) / (tA - tS1), 1.5));
      if (t < tA + 0.7) return lerp(140, hp, sm((t - tA) / 0.7));
      if (t < tD) return hp + 4 * n1((t - tA - 0.7) * 2 + sd);
      const s = hp + 4 * n1((tD - tA - 0.7) * 2 + sd);
      if (t < tD + 2.1) return lerp(s, ht, 1 - Math.pow(1 - (t - tD) / 2.1, 2));
      return ht + (hold ? 5 : 2) * n1((t - tD - 2.1) * 0.9 + sd + 3);
    },
    stress = t => clamp((HR(t) - hb) / (hp - hb), 0, 1),
    RRate = t => rb0 + (rpk - rb0) * stress(t);

  // the beats: an R time each and the trace's vertices around it (absolute time, mV-ish)
  const B = [];
  function mkBeat(t, RR, pvc) {
    const a = rr(0.9, 1.05);
    let v;
    if (pvc)
      v = [
        [-0.03, 0],
        [0.01, 0.3],
        [0.045, 1.15],
        [0.09, 0.05],
        [0.125, -0.55],
        [0.17, -0.15],
        [0.21, 0],
        [0.25, -0.2],
        [0.29, -0.12],
        [0.33, 0],
      ];
    else {
      const f = clamp(RR / 0.85, 0.4, 1.25),
        q = Math.min(1, 0.5 + f * 0.6),
        pc = -0.17 * f;
      v = [
        [pc - 0.04 * f, 0],
        [pc - 0.02 * f, 0.07],
        [pc, 0.12],
        [pc + 0.02 * f, 0.07],
        [pc + 0.04 * f, 0],
        [-0.045 * q, 0],
        [-0.025 * q, -0.13],
        [0, a],
        [0.028 * q, -0.3],
        [0.055 * q, 0],
        [Math.max(0.1 * f, 0.065 * q), 0.02],
        [0.2 * f, 0.06],
        [0.26 * f, 0.24],
        [0.31 * f, 0.18],
        [0.36 * f, 0],
      ];
    }
    v = v.map(([d, y]) => [t + d, y]);
    return { t, pvc, v, t0: v[0][0], t1: v[v.length - 1][0] };
  }
  {
    let t = -7 + rr(0, 0.6),
      comp = false;
    while (t < dur + 1) {
      const r0 = (60 / HR(t)) * (1 + rr(-0.025, 0.025));
      let dt = r0,
        pvc = false;
      if (comp) {
        dt = r0 * 1.4;
        comp = false;
      } else if (t > tA - 0.1 && t < tD - 0.4 && B.length && !B[B.length - 1].pvc && chance(0.22)) {
        dt = r0 * 0.62;
        pvc = comp = true;
      }
      t += dt;
      B.push(mkBeat(t, r0, pvc));
    }
  }
  const lastBeat = t => {
      let lo = 0,
        hi = B.length - 1;
      if (B[0].t > t) return -1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (B[m].t <= t) lo = m;
        else hi = m - 1;
      }
      return lo;
    },
    firstEnd = t => {
      let lo = 0,
        hi = B.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (B[m].t1 < t) lo = m + 1;
        else hi = m;
      }
      return lo;
    },
    ecgV = t => {
      const b = B[firstEnd(t)];
      if (!b || t < b.t0) return 0;
      const v = b.v;
      for (let i = 1; i < v.length; i++)
        if (t <= v[i][0]) return lerp(v[i - 1][1], v[i][1], (t - v[i - 1][0]) / (v[i][0] - v[i - 1][0] || 1));
      return 0;
    },
    hrShown = t => {
      const i = lastBeat(t);
      return i >= 2 ? (60 * 2) / (B[i].t - B[i - 2].t) : HR(t);
    };
  // the breathing phase, integrated once on a 1/48 s grid
  const RG0 = -12,
    RDT = 1 / 48,
    ph = [];
  {
    let p = rr(0, 1);
    for (let t = RG0; t < dur + 1.5; t += RDT) {
      ph.push(p);
      p += (RRate(t) / 60) * RDT;
    }
  }
  const respV = t => {
    const i = clamp((t - RG0) / RDT, 0, ph.length - 1.001),
      j = Math.floor(i),
      u = (ph[j] + (ph[j + 1] - ph[j]) * (i - j)) % 1,
      s = u < 0.4 ? -Math.cos((Math.PI * u) / 0.4) : Math.cos((Math.PI * (u - 0.4)) / 0.6);
    return s * (0.85 - 0.35 * stress(t));
  };
  const jit = (q, k, a) => (hash(Math.floor(q * 12) * 1.37 + k * 7.1 + sd) - 0.5) * a;
  const PH = [
    [tS1, 'MONITORING', '監視中', 'a'],
    [tA, 'STRESS RISING', '心拍上昇', 'a'],
    [tSed, 'TACHYCARDIA', '頻脈警報', 'r'],
    [tD, 'SEDATION', '鎮静剤投与', 'b'],
    [tSt, 'RECOVERING', '回復中', 'a'],
    [1e9, hold ? 'WARNING HELD' : 'STABLE', hold ? '警戒継続' : '安定', hold ? 'r' : 'g'],
  ];
  // ---- end of the copied setup ----

  const hrState = lt =>
    lt < tS1
      ? ['NORMAL', 'g']
      : lt < tA
        ? ['RISING', 'a']
        : lt < tD
          ? ['HIGH', 'r']
          : lt < tSt
            ? ['FALLING', 'a']
            : hold
              ? ['HIGH', 'r']
              : ['NORMAL', 'g'];

  // the frame and the parts round it, in stage units
  function geo(w, h, port) {
    if (!port) {
      const fx0 = 150,
        fx1 = w - 100,
        fy0 = 150,
        fy1 = 760;
      return {
        port,
        fx0,
        fx1,
        fy0,
        fy1,
        hr: [fx0 + 24, fy0 + 24],
        vit: [fx0 + 24, fy0 + 204, 'left'],
        st: [fx1 - 24, fy0 + 318],
        foot: h - 62,
      };
    }
    const fx0 = 110,
      fx1 = w - 40,
      fy0 = 430,
      fy1 = h - 250;
    return {
      port,
      fx0,
      fx1,
      fy0,
      fy1,
      hr: [50, 176],
      vit: [w - 50, 300, 'right'],
      st: [w - 50, 176],
      foot: h - 150,
    };
  }

  // the psychograph frame: green lines, crosses between them and ticks on them, the rulers
  function frame(g) {
    const { fx0, fx1, fy0, fy1 } = g,
      rf = g.port ? 19 : 15,
      fw = fx1 - fx0,
      fh = fy1 - fy0,
      nc = Math.max(5, Math.round(fw / 130)),
      cw = fw / nc,
      nr = Math.max(6, Math.round(fh / 68)),
      rh = fh / nr,
      G = A('g');
    pen(G, 2);
    X.beginPath();
    for (let i = 0; i <= nc; i++) {
      X.moveTo(fx0 + i * cw, fy0);
      X.lineTo(fx0 + i * cw, fy1);
    }
    X.stroke();
    pen(G, 1.5);
    X.beginPath();
    for (let j = 1; j < nr; j++) {
      const y = fy0 + j * rh;
      for (let i = 0; i <= nc; i++) {
        const x = fx0 + i * cw;
        X.moveTo(x - 7, y);
        X.lineTo(x + 7, y);
        if (i < nc) {
          const cx = x + cw / 2;
          X.moveTo(cx - 7, y);
          X.lineTo(cx + 7, y);
          X.moveTo(cx, y - 7);
          X.lineTo(cx, y + 7);
        }
      }
    }
    X.stroke();
    const O = A('a');
    ruler(fx0 - 14, fy0, fh, true, 24, O, i => (i < 3 ? '+' : i > 3 ? '-' : '±') + pad(Math.abs(12 - i * 4)), rf, 4);
    pen(O, 3);
    X.beginPath();
    X.moveTo(fx0 - 14, fy1 + 4);
    X.lineTo(fx1, fy1 + 4);
    X.stroke();
    ruler(fx0, fy1 + 4, fw, false, 50, O, i => (i ? '+' + pad(i * 5) : '±0'), rf, 5);
  }

  // a sweep: the trace written left to right by a bar, the old sweep still showing beyond an erase gap
  function sweep(a, ws, of, now, path, col, lw, val) {
    const [x, y, w, h] = a,
      xh = (((now + of) % ws) / ws) * w,
      gap = w * 0.045,
      ts = now - (xh / w) * ws,
      mx0 = t => x + ((t - ts) / ws) * w,
      mx1 = t => x + ((t - ts + ws) / ws) * w;
    X.save();
    X.beginPath();
    X.rect(x, y, w, h);
    X.clip();
    X.strokeStyle = col;
    X.lineWidth = lw;
    X.lineJoin = 'round';
    X.beginPath();
    if (xh + gap < w) path(ts - ws + ((xh + gap) / w) * ws, ts, mx1);
    if (xh > 1) path(ts, now, mx0);
    X.stroke();
    FR(x + xh + 2, y, 3, h, A('w', 0.22));
    FR(x + xh - 5, val(now) - 5, 10, 10, A('w'));
    X.restore();
  }
  // where a moment of the ECG is on the frame, or null once the sweep has erased it
  function ecgX(g, now, t) {
    const fw = g.fx1 - g.fx0,
      xh = (((now + off) % WS) / WS) * fw,
      ts = now - (xh / fw) * WS;
    if (t > now) return null;
    if (t >= ts) return g.fx0 + ((t - ts) / WS) * fw;
    const x = g.fx0 + ((t - ts + WS) / WS) * fw;
    return x - g.fx0 < xh + fw * 0.045 || t < ts - WS ? null : x;
  }
  function traces(g, now) {
    const { fx0, fx1, fy0, fy1 } = g,
      fw = fx1 - fx0,
      fh = fy1 - fy0,
      a = [fx0, fy0, fw, fh],
      base = fy0 + fh * 0.5,
      amp = Math.min(fh * 0.34, 250),
      my = v => base - v * amp;
    sweep(
      a,
      WS,
      off,
      now,
      (ta, tb, mx) => {
        X.moveTo(mx(ta), my(ecgV(ta)));
        let last = ta;
        for (let i = firstEnd(ta); i < B.length && B[i].t0 <= tb; i++)
          for (const [vt, vv] of B[i].v)
            if (vt > last && vt < tb) {
              X.lineTo(mx(vt), my(vv));
              last = vt;
            }
        X.lineTo(mx(tb), my(ecgV(tb)));
      },
      A('b'),
      3,
      t => my(ecgV(t))
    );
    const rb = fy0 + fh * 0.84,
      ra = Math.min(fh * 0.08, 64),
      ry = v => rb - v * ra;
    sweep(
      a,
      WR,
      offR,
      now,
      (ta, tb, mx) => {
        const dx = (6 / fw) * WR;
        X.moveTo(mx(ta), ry(respV(ta)));
        for (let t = ta + dx; t < tb; t += dx) X.lineTo(mx(t), ry(respV(t)));
        X.lineTo(mx(tb), ry(respV(tb)));
      },
      A('a'),
      2,
      t => ry(respV(t))
    );
    T('ECG II', fx1 - 10, fy0 + 26, FB(18, 900), A('b'), 'right', 'middle');
    T('RESP', fx0 + 10, rb - ra - 22, FB(16, 900), A('a'), 'left', 'middle');
    // PVC over the premature beats still on the screen; SED where the injection went in
    for (let i = firstEnd(now - WS * 2); i < B.length && B[i].t <= now; i++) {
      if (!B[i].pvc) continue;
      const x = ecgX(g, now, B[i].t);
      if (x != null) T('PVC', x + 16, fy0 + 12, FB(16, 900), A('r'), 'center', 'top');
    }
    const xs = ecgX(g, now, tSed);
    if (xs != null) {
      FR(xs - 1.5, fy0, 3, fh, A('w'));
      T('SED', xs + 6, fy1 - 10, FB(16, 900), A('w'), 'left', 'bottom');
    }
  }

  // the heart-rate box: the lamp, HEART RATE, the rate in giant figures, its state
  function hrBox(x, y, lt, port) {
    const hr = Math.round(clamp(hrShown(lt), 30, 199)),
      i = lastBeat(lt),
      lit = i >= 0 && lt - B[i].t < 3 * AF,
      [st, sc] = hrState(lt),
      hi = hr > 140 || sc === 'r',
      k = hi ? 'r' : 'b',
      bw = port ? 400 : 330,
      bh = port ? 186 : 160;
    FR(x, y, bw, bh, 'rgba(0,0,0,.72)');
    SR(x + 1.5, y + 1.5, bw - 3, bh - 3, A(k), 3);
    X.fillStyle = A('r');
    heart(x + 30, y + 30, 28);
    if (lit) X.fill();
    else {
      pen(A('r'), 2);
      X.stroke();
    }
    T('HEART RATE', x + 54, y + 31, FB(22, 900), A(k), 'left', 'middle', 0.85);
    T('心拍数', x + bw - 14, y + 31, FM(20), A(k), 'right', 'middle');
    const nh = port ? 118 : 100;
    T(
      pad(hr, 3),
      x + 16,
      y + bh - 16,
      FB(nh / 0.72, 900),
      hi ? A('r') : lt >= tSt && !hold ? A('g') : A('w'),
      'left',
      'alphabetic',
      0.72
    );
    T('BPM', x + bw - 14, y + bh - 50, FB(22, 900), A(k), 'right', 'alphabetic', 0.85);
    if (sc !== 'r' || flip(lt, 6)) TI(st, x + bw - 14, y + bh - 16, FB(20, 900), A(sc), 'right', 'alphabetic');
  }

  // the phase's boxes at the right: a small one over a big one (the psychograph's APPROACHING LIMITS / DANGER)
  function stateBoxes(x, y, lt) {
    const i = PH.findIndex(p => lt < p[0]),
      [, en, jp, k] = PH[i],
      tBeg = i ? PH[i - 1][0] : 0,
      fin = i === PH.length - 1,
      alarm = k === 'r' && !fin,
      inv = alarm ? flip(lt - tBeg, 5) : fin ? lt - tBeg > 1.2 || !flip(lt - tBeg, 5) : false,
      blank = i > 0 && lt - tBeg < 2 * AF,
      warn = en === 'STRESS RISING' || en === 'TACHYCARDIA';
    lbox(warn ? 'APPROACHING LIMITS' : jp, x, y, 24, warn ? 'r' : k, false, 'right');
    if (!blank) lbox(en, x, y + 46, 44, k, inv, 'right');
    return i;
  }

  // the sedative at the foot: its name, ten dose cells on twos, the dose and the injector's state
  function sedative(x, y, lt) {
    const n = lt < tSed ? 0 : Math.min(NC, Math.floor((lt - tSed) / (2 * AF)) + 1),
      st = lt < tSed ? ['STANDBY', 'a'] : lt < tSedE ? ['INJECTING', 'b'] : ['COMPLETE', 'g'];
    T('SEDATIVE', x, y + 10, FB(24, 900), A('a'), 'left', 'middle', 0.85);
    T('鎮静剤', x, y + 40, FM(20), A('a'), 'left', 'middle');
    const cx = x + 112,
      p = 38;
    X.fillStyle = A(lt < tSedE ? 'b' : 'g');
    X.beginPath();
    for (let i = 0; i < n; i++) X.rect(cx + i * p, y, p - 8, 46);
    X.fill();
    pen(A('a', 0.6), 1.5);
    X.beginPath();
    for (let i = n; i < NC; i++) X.rect(cx + i * p + 0.75, y + 0.75, p - 9.5, 44.5);
    X.stroke();
    const dx = cx + NC * p + 14;
    T((n * 0.5).toFixed(1), dx, y + 44, FB(52 / 0.72, 900), n ? A('w') : A('a', 0.6), 'left', 'alphabetic', 0.72);
    T('MG', dx + 90, y + 44, FB(20, 900), A('a'), 'left', 'alphabetic');
    if (st[1] !== 'b' || flip(lt, 6)) lbox(st[0], dx + 130, y + 6, 22, st[1], st[1] === 'g', 'left');
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      const ib = lastBeat(lt);
      if (ib >= 0 && lt - B[ib].t < 0.2) once('b' + ib, true, () => chatS('tick', false));
      once('rise', lt >= tS1, () => chatS('relay'));
      once('alert', lt >= tA, () => (sfx('alarm'), sfx('ng')));
      once('sed', lt >= tSed, () => sfx('relay'));
      const nc = lt < tSed ? 0 : Math.min(NC, Math.floor((lt - tSed) / (2 * AF)) + 1);
      once('c' + nc, nc > 0, () => chatS('blip', 1500 + nc * 90));
      once('sedE', lt >= tSedE, () => sfx('lock'));
      once('fin', lt >= tSt, () => (hold ? sfx('ng') : sfx('ok')));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        q = quant(lt, 12);
      frame(g);
      traces(g, q);
      const i = PH.findIndex(p => lt < p[0]),
        m = port ? 50 : 60;
      cap('VITAL SIGN DISPLAY', `Phase ${i + 1}   LINK A   生体監視`, m, 44, 28, 'b');
      mbox(
        [
          ['PILOT 01 :', 0.8],
          ['BIOMETRIC TELEMETRY', 1],
        ],
        w - m,
        40,
        24,
        'b',
        'right'
      );
      T('DATA ANALYZED BY CASPER', w - m, 132, FC(18, 700), A('b'), 'right');
      hrBox(g.hr[0], g.hr[1], lt, port);
      // SpO2 and blood pressure, each on its own cycle (as the original's cells)
      {
        const q2 = Math.floor(lt * 2) / 2,
          sp = Math.round(so0 - sdip * stress(q2 - 0.9) + jit(q2, 1, 0.8)),
          qb = Math.floor(lt / 1.5) * 1.5,
          sb = stress(qb),
          sys = Math.round(bs0 + 50 * sb + jit(qb, 4, 4)),
          dia = Math.round(bd0 + 26 * sb + jit(qb, 5, 3)),
          bad = sp < 95 || sys >= 150;
        mbox(
          [
            [`SpO2   ${pad(clamp(sp, 0, 99))} %`, 1],
            [`BP   ${sys}/${pad(dia)}`, 1],
          ],
          g.vit[0],
          g.vit[1],
          24,
          bad ? 'r' : 'a',
          g.vit[2]
        );
      }
      stateBoxes(g.st[0], g.st[1], lt);
      sedative(port ? 50 : g.fx0, g.foot, lt);
      // the elapsed clock
      {
        const f = Math.floor(lt * 24) + clk0 * 24,
          clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
        T('T+ ' + clk, port ? w - 50 : g.fx1, port ? h - 46 : g.foot + 40, FT(28), A('a'), 'right', 'alphabetic');
      }
      X.restore();
    },
  });
});
