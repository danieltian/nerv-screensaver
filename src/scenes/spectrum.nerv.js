import { X } from '../core/canvas.js';
import { R, chance, clamp, flip, lerp, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  L0 = 300, // the wavelength axis, nm
  L1 = 800,
  NP = 251, // points across
  NS = 20; // scans

// the reference library: invented materials and the emission lines (nm) that identify them
const LIB = [
  [
    'COOLANT RESIDUE C-3',
    [
      [589.0, 'Na I'],
      [766.5, 'K I'],
      [393.4, 'Ca II'],
      [518.4, 'Mg I'],
    ],
  ],
  [
    'HULL ALLOY DUST',
    [
      [438.4, 'Fe I'],
      [352.5, 'Ni I'],
      [425.4, 'Cr I'],
      [527.0, 'Fe I'],
    ],
  ],
  [
    'SEAWATER AEROSOL',
    [
      [589.0, 'Na I'],
      [518.4, 'Mg I'],
      [422.7, 'Ca I'],
      [769.9, 'K I'],
    ],
  ],
  [
    'CABLE SHEATH ASH',
    [
      [324.8, 'Cu I'],
      [510.6, 'Cu I'],
      [422.7, 'Ca I'],
      [553.5, 'Ba I'],
    ],
  ],
  [
    'FILTER CERAMIC F-9',
    [
      [396.2, 'Al I'],
      [390.6, 'Si I'],
      [308.2, 'Al I'],
      [670.8, 'Li I'],
    ],
  ],
  [
    'HYDRAULIC FLUID H-2',
    [
      [516.5, 'C2'],
      [388.3, 'CN'],
      [656.3, 'H α'],
      [777.2, 'O I'],
    ],
  ],
  [
    'SIGNAL FLARE RESIDUE',
    [
      [460.7, 'Sr I'],
      [640.8, 'Sr I'],
      [670.8, 'Li I'],
      [553.5, 'Ba I'],
    ],
  ],
  [
    'LUBRICANT GRADE 4',
    [
      [656.3, 'H α'],
      [486.1, 'H β'],
      [516.5, 'C2'],
      [777.2, 'O I'],
    ],
  ],
  [
    'BATTERY ELECTROLYTE',
    [
      [670.8, 'Li I'],
      [610.4, 'Li I'],
      [766.5, 'K I'],
      [589.0, 'Na I'],
    ],
  ],
  [
    'WELD FUME W-1',
    [
      [438.4, 'Fe I'],
      [403.1, 'Mn I'],
      [425.4, 'Cr I'],
      [324.8, 'Cu I'],
    ],
  ],
  [
    'INSULATOR GLASS G-7',
    [
      [390.6, 'Si I'],
      [589.0, 'Na I'],
      [455.4, 'Ba II'],
      [396.2, 'Al I'],
    ],
  ],
];

/* Spectral analysis, NERV version: sparse bars on an axis (70494 CIRCULATION PUMP): two rules meeting at the top
   left, the heading along the top one (SPECTRAL ANALYSIS : SAMPLE ...), the intensity ruler down the left one, and the
   emission spectrum as a row of thin bars of stacked cells standing on the wavelength axis (300-800 nm), green.
   - the first scan is written by a sweep on twos, then twenty scans are averaged, the noise settling in the bars;
   - a red cursor steps along the axis picking the lines: each picked bar turns orange (one white cel first) and gets
     a boxed label on a leader, its wavelength, then its element as the library search assigns it (??? in red when
     nothing fits);
   - the match is the one giant readout beside the bars, counting up with whichever candidate leads (a rival climbs
     early and falls back), the leader's name under it; it locks green (one white cel) and the status box ends
     分析完了 / IDENTIFIED, or (?v=nomatch|identified) it becomes a giant red ??? and the box ends 該当なし / NO MATCH.
   On a tall screen the match sits over the bars. Same random draws, timeline and sounds as the original
   (spectrum.js). */
EVN('spectrum', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    nom = pin === 'nomatch' || (pin !== 'identified' && chance(0.33)),
    sid = `${String.fromCharCode(65 + ri(0, 7))}${ri(1, 9)}-${pad(ri(1, 999), 3)}`,
    unit = ri(1, 4),
    src = pick(['CAGE DECK FILTER', 'COOLING DUCT 4', 'EXCAVATION SITE', 'LOWER SHAFT SWAB', 'INTAKE SCREEN B']),
    nLib = ri(2, 9) * 512 + ri(0, 255),
    mass = rr(0.6, 24).toFixed(2),
    expo = ri(2, 12) * 50,
    slit = pick([10, 25, 50]),
    sn0 = rr(4.5, 6.5); // signal to noise of one scan

  // ---- the sample, its lines and the candidates ----
  const idx = shuffle(LIB.map((_, i) => i)),
    trueE = idx[0],
    others = idx.slice(1, 6);
  let peaks;
  if (!nom) {
    peaks = LIB[trueE][1].map(([l, id]) => ({ l, id }));
    const extra = [
      [589.0, 'Na I'],
      [656.3, 'H α'],
      [777.2, 'O I'],
    ].filter(([l]) => !peaks.some(p => Math.abs(p.l - l) < 6));
    if (extra.length && chance(0.75)) {
      const [l, id] = pick(extra);
      peaks.push({ l, id, trace: true });
    }
  } else {
    peaks = shuffle(LIB[trueE][1])
      .slice(0, 2)
      .map(([l, id]) => ({ l, id }));
    const nU = ri(3, 4);
    while (peaks.length < 2 + nU) {
      const l = Math.round(rr(330, 785) * 10) / 10;
      if (!peaks.some(p => Math.abs(p.l - l) < 22)) peaks.push({ l, id: null });
    }
  }
  peaks.forEach(p => {
    p.l = Math.round((p.l + rr(-0.3, 0.3)) * 10) / 10;
    p.a = p.trace ? rr(0.16, 0.32) : rr(0.3, 0.95);
    p.sg = rr(2.4, 4.6);
  });
  peaks.sort((a, b) => a.l - b.l);
  pick(peaks.filter(p => !p.trace)).a = 1;
  const nPk = peaks.length;
  // the spectrum: a gently curved baseline and gaussian lines; twenty noisy scans of it, and their running average
  const bp = rr(0, 6),
    lam = i => L0 + ((L1 - L0) * i) / (NP - 1),
    sig = new Float32Array(NP);
  for (let i = 0; i < NP; i++) {
    const l = lam(i);
    let v = 0.06 + 0.035 * Math.sin(((l - L0) / (L1 - L0)) * 3.1 + bp) + ((l - L0) / (L1 - L0)) * 0.03;
    for (const p of peaks) v += p.a * 0.92 * Math.exp(-((l - p.l) ** 2) / (2 * p.sg * p.sg));
    sig[i] = v;
  }
  const gauss = () => (R() + R() + R() - 1.5) * 0.16,
    raw = [],
    avg = [];
  {
    const cum = new Float32Array(NP);
    for (let k = 0; k < NS; k++) {
      const r = new Float32Array(NP),
        a = new Float32Array(NP);
      for (let i = 0; i < NP; i++) {
        const nz = gauss();
        r[i] = sig[i] + nz;
        cum[i] += nz;
        a[i] = sig[i] + cum[i] / (k + 1);
      }
      raw.push(r);
      avg.push(a);
    }
  }
  const peakAt = p => avg[NS - 1][clamp(Math.round(((p.l - L0) / (L1 - L0)) * (NP - 1)), 0, NP - 1)];
  // match scores: the share of an entry's lines in the sample; the answer near certain, or nothing over 60
  const cand = shuffle([trueE, ...others]).map(e => {
    const lines = LIB[e][1],
      m = lines.filter(([l]) => peaks.some(p => Math.abs(p.l - l) < 1.5)).length / lines.length;
    let f = 9 + 62 * m + rr(-5, 5);
    if (!nom && e === trueE) f = rr(96.5, 99.4);
    if (nom) f = Math.min(f, rr(41, 58));
    return { e, name: LIB[e][0], ref: `REF-${pad(ri(10, 2047), 4)}`, f: clamp(f, 3, 99.4), bump: rr(0, 9) };
  });
  cand.filter(c => nom || c.e !== trueE).sort((a, b) => b.f - a.f)[0].bump = rr(22, 30);
  const top = cand.reduce((a, b) => (b.f > a.f ? b : a));

  // ---- the timeline ----
  const tS0 = 0.6,
    SW1 = 1.0, // the first scan's sweep
    SP = 4 * AF, // a scan, then
    tSE = tS0 + SW1 + (NS - 1) * SP,
    tP0 = snap(tS0 + SW1 + 11 * SP),
    PP = 7 * AF,
    tPk = peaks.map((_, i) => tP0 + (i + 1) * PP),
    tL0 = snap(Math.max(tSE, tPk[nPk - 1]) + 0.3),
    tL1 = snap(tL0 + rr(2.3, 2.7)),
    tAs = peaks.map((_, i) => snap(tL0 + ((i + 1) * (tL1 - tL0)) / (nPk + 1))),
    tLk = snap(tL1 + 0.3),
    tPl = snap(tLk + 0.4), // the slab cuts in
    dur = tPl + 2.6;
  const nScan = t => (t < tS0 + SW1 ? 0 : Math.min(NS, 1 + Math.floor((t - tS0 - SW1) / SP + 1e-6))),
    sweep = t => (t < tS0 ? 0 : t >= tS0 + SW1 ? 1 : Math.floor(((t - tS0) / SW1) * 12) / 12),
    nPicked = t => tPk.filter(x => t >= x).length,
    // the picking cursor: steps from one line to the next on twos
    cursor = t => {
      if (t < tP0 || t >= tPk[nPk - 1] + 0.25) return null;
      const i = nPicked(t);
      if (i >= nPk) return peaks[nPk - 1].l;
      const a = i ? peaks[i - 1].l : L0,
        u = Math.floor((t - (i ? tPk[i - 1] : tP0)) * 12) / (12 * PP);
      return lerp(a, peaks[i].l, Math.min(1, u * 1.4));
    },
    val = (c, t) => {
      const u = clamp((quant(t, 12) - tL0) / (tL1 - tL0), 0, 1);
      return u <= 0 ? 0 : clamp(c.f * (1 - (1 - u) ** 2) + c.bump * Math.sin(Math.PI * u), 0, 99.9);
    };

  const phase = t => (t >= tLk ? 'fin' : t >= tL0 ? 'lib' : t >= tP0 ? 'peak' : 'acq'),
    PS = { acq: tS0, peak: tP0, lib: tL0, fin: tLk },
    stampOf = t => {
      const ph = phase(t),
        u = t - PS[ph],
        [jp, en, k] =
          ph === 'fin'
            ? nom
              ? ['該当なし', 'NO MATCH', 'r']
              : ['分析完了', 'IDENTIFIED', 'g']
            : ph === 'lib'
              ? ['照合中', 'SEARCHING', 'b']
              : ph === 'peak'
                ? ['ピーク検出', 'PEAK PICKING', 'a']
                : ['測定中', 'ACQUIRING', 'a'];
      // every change cuts in swapping solid ↔ outline at 2.5 a second for 1.2 s; the verdict then stays solid
      return { jp, en, k, inv: ph === 'fin' ? u > 1.2 || flip(u, 5) : u >= 0 && u < 1.2 && flip(u, 5) };
    };

  // ---- layout: the frame of rules, the ruler at the left, the bars on the axis; the match beside (over) them ----
  function geo(w, h, port) {
    if (!port) {
      const cw = clamp(w * 0.25, 300, 390),
        pw = w - 232 - cw - 110;
      return {
        port,
        rx: 190,
        ry: 132,
        plot: [232, 210, pw, 560],
        col: [w - 50 - cw, 200, cw],
        st: h - 180,
        nb: clamp(Math.round(pw / 18), 26, 48),
      };
    }
    return {
      port,
      rx: 124,
      ry: 150,
      plot: [164, 640, w - 214, Math.min(900, h - 1010)],
      col: [164, 220, w - 214],
      st: h - 190,
      nb: 34,
    };
  }
  // a bin's value: the highest point of the average under it (so a line is never lost between bins)
  function binVal(sc, b, nb) {
    const a = avg[sc - 1],
      i0 = Math.floor((b * (NP - 1)) / nb),
      i1 = Math.floor(((b + 1) * (NP - 1)) / nb);
    let v = -1;
    for (let i = i0; i <= i1; i++) v = Math.max(v, a[i]);
    return v;
  }
  const binOf = (l, nb) => clamp(Math.floor(((l - L0) / (L1 - L0)) * nb), 0, nb - 1);

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('sw', lt >= tS0, () => sfx('stepper'));
      const n = nScan(lt);
      once('n' + n, n > 0, () => chatS('tick'));
      tPk.forEach((t, i) => once('p' + i, lt >= t, () => chatS('punch')));
      once('lib', lt >= tL0, () => sfx('tape'));
      tAs.forEach((t, i) => once('a' + i, lt >= t, () => chatS('relay')));
      once('lk', lt >= tLk, () => (nom ? sfx('ng') : sfx('lock')));
      once('fin', lt >= tPl, () => (nom ? sfx('stamp') : sfx('ok')));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        q = quant(lt, 12),
        fin = lt >= tLk,
        np = nPicked(lt),
        [px, py, pw, ph] = g.plot,
        y0 = py + ph, // the zero line
        Y = v => y0 - (clamp(v, 0, 1.12) / 1.12) * ph,
        Xl = l => px + ((l - L0) / (L1 - L0)) * pw,
        O = A('a');
      // the frame: two rules meeting, as on the pump screen
      FR(g.rx - 2, 0, 4, h, O);
      FR(g.rx, g.ry - 2, w - g.rx - 40, 4, O);
      const head = `SPECTRAL ANALYSIS : SAMPLE ${sid}`,
        hs = Math.min(port ? 46 : 54, fit(head, z => FB(z, 900), w - g.rx - 90, 999, 0.72) * 0.72);
      big(head, g.rx + 30, g.ry - 26, hs, O, 'left', 0.72);
      const sub = `分光分析   ${src} // MASS ${mass} mg // EXPOSURE ${expo} ms // SLIT ${slit} μm // UNIT ${unit}`;
      T(
        sub,
        g.rx + 30,
        g.ry + 30,
        FC(
          Math.min(
            port ? 18 : 18,
            fit(sub, z => FC(z, 700), w - g.rx - 90, 999)
          ),
          700
        ),
        O
      );
      // the ruler: intensity, 0 to 100, down the left rule
      pen(O, 2);
      X.beginPath();
      for (let k = 0; k <= 22; k++) {
        const y = Y(k * 0.05);
        X.moveTo(g.rx, y);
        X.lineTo(g.rx - (k % 2 ? 14 : 30), y);
      }
      X.stroke();
      const rf = FB((port ? 17 : 18) / 0.72, 900);
      for (let k = 0; k <= 10; k += 2) T(`+${k * 10}`, g.rx - 36, Y(k * 0.1), rf, O, 'right', 'middle', 0.7);
      FR(g.rx, y0 - 1.5, pw + (px - g.rx) + 10, 3, O);
      T('0', g.rx - 36, y0, rf, O, 'right', 'middle', 0.7);
      // the axis: wavelength under the zero line
      for (let l = 300; l <= 800; l += 50) {
        const x = Xl(l);
        FR(x - 1, y0, 2, l % 100 ? 8 : 16, O);
        if (l % 100 === 0) T(`${l}`, x, y0 + 38, rf, O, 'center', 'alphabetic', 0.7);
      }
      T('λ nm', px + pw, y0 + 66, FC(port ? 18 : 16, 700), O, 'right');
      // the bars: thin stacked cells, the average's height in each bin; the first scan written by a sweep
      const nb = g.nb,
        bp = pw / nb,
        bw = Math.max(6, bp * 0.48),
        cell = port ? 18 : 15,
        picked = new Map();
      peaks.forEach((p, i) => {
        if (lt >= tPk[i]) picked.set(binOf(p.l, nb), i);
      });
      if (n > 0 || lt >= tS0) {
        const sc = Math.max(1, n),
          sw = sweep(lt),
          cols = { g: [], a: [], w: [], r: [] };
        for (let b = 0; b < nb; b++) {
          if ((b + 0.5) / nb > sw) break;
          const v = binVal(sc, b, nb),
            m = Math.max(1, Math.round(((clamp(v, 0, 1.12) / 1.12) * ph) / cell)),
            pi = picked.get(b),
            k = pi === undefined ? 'g' : lt - tPk[pi] < 2 * AF ? 'w' : fin && nom && !peaks[pi].id ? 'r' : 'a',
            x = px + b * bp + (bp - bw) / 2;
          for (let c = 0; c < m; c++) cols[k].push([x, y0 - 4 - (c + 1) * cell + 2, bw, cell - 4]);
        }
        for (const k in cols) {
          if (!cols[k].length) continue;
          X.fillStyle = A(k);
          X.beginPath();
          for (const r of cols[k]) X.rect(r[0], r[1], r[2], r[3]);
          X.fill();
        }
      }
      // the picking cursor
      const cu = cursor(q);
      if (cu !== null) {
        FR(Xl(cu) - 1.5, py - 20, 3, ph + 20, A('r'));
        T(`${cu.toFixed(1)}`, Xl(cu) + 6, py - 6, FC(port ? 18 : 16, 700), A('r'));
      }
      // the boxed labels on the picked lines: the wavelength, then the element (??? when none fits)
      const lf = port ? 17 : 16;
      peaks.forEach((p, i) => {
        if (lt < tPk[i]) return;
        const b = binOf(p.l, nb),
          x = px + (b + 0.5) * bp,
          bt =
            y0 -
            4 -
            Math.max(1, Math.round(((clamp(binVal(Math.max(1, n), b, nb), 0, 1.12) / 1.12) * ph) / cell)) * cell,
          as = lt >= tAs[i],
          unk = as && !p.id,
          s = as ? `${p.id || '???'}  ${p.l.toFixed(1)}` : `λ ${p.l.toFixed(1)}`,
          k = unk ? 'r' : as ? 'b' : 'a',
          ly = Math.max(py - 70, bt - 34 - (i % 2) * 40),
          bw2 = MW(s, FC(lf, 700)) + lf * 0.9;
        FR(x - 1, ly + lf * 1.45, 2, bt - ly - lf * 1.45 - 4, A(k));
        if (!unk || lt >= tPl + 1.2 || flip(lt, 6)) {
          FR(x - bw2 / 2, ly, bw2, lf * 1.45, '#000');
          SR(x - bw2 / 2 + 1, ly + 1, bw2 - 2, lf * 1.45 - 2, A(k), 2);
          T(s, x, ly + lf * 0.76, FC(lf, 700), A(k), 'center', 'middle');
        }
      });
      // the scans
      T(
        n < NS ? `SCAN ${pad(n)} / ${NS}  //  AVERAGING` : `SCAN ${NS} / ${NS}  //  ${np} OF ${nPk} LINES PICKED`,
        px,
        y0 + 66,
        FC(port ? 18 : 16, 700),
        O
      );
      // the match: one giant readout, the leader's name under it
      const vals = cand.map(c => ({ c, v: val(c, lt) })),
        best = lt < tL0 ? null : vals.slice().sort((a, b) => b.v - a.v)[0],
        [cx, cy, cw] = g.col;
      T('LIBRARY MATCH  照合率', cx, cy, FC(port ? 22 : 20, 700), O);
      const gh = port ? 170 : 150,
        gy = cy + 26 + gh;
      let hv, hk, nm, ref;
      if (!best) {
        hv = '00.0';
        hk = 'a';
        nm = lt < tP0 ? 'ACQUIRING // AWAITING SEARCH' : 'PICKING LINES // AWAITING SEARCH';
        ref = `LIBRARY ${nLib} ENTRIES`;
      } else if (fin && nom) {
        hv = '???';
        hk = 'r';
        nm = 'NO ENTRY OVER 60 %';
        ref = `BEST ${best.c.ref} ${best.v.toFixed(1)} %`;
      } else {
        const c = fin ? top : best.c;
        hv = (fin ? top.f : best.v).toFixed(1);
        hk = fin ? (lt - tLk < AF ? 'w' : 'g') : 'b';
        nm = c.name;
        ref = `${c.ref} // LIBRARY ${nLib} ENTRIES`;
      }
      const pc = hv === '???' ? 0 : gh * 0.42,
        gs = Math.min(gh, fit(hv, z => FB(z, 900), cw - pc, 999, 0.62) * 0.72);
      T(
        hv,
        pc ? cx + cw - pc : cx,
        gy,
        FB(gs / 0.72, 900),
        A(hk, best ? 1 : 0.3),
        pc ? 'right' : 'left',
        'alphabetic',
        0.62
      );
      if (pc) T('%', cx + cw, gy, FB(gh * 0.36, 900), A(hk, best ? 1 : 0.3), 'right');
      const ns = Math.min(port ? 38 : 34, fit(nm, z => FB(z, 900), cw, 999, 0.72) * 0.72);
      T(nm, cx, gy + 22 + ns, FB(ns / 0.72, 900), A(best ? hk : 'a'), 'left', 'alphabetic', 0.72);
      T(ref, cx, gy + 52 + ns, FC(port ? 18 : 17, 700), O);
      // the status box
      const st = stampOf(lt),
        sx = port ? 164 : cx,
        sw = port ? w - 214 : cw,
        sh = port ? 110 : 100,
        c = st.inv ? '#000' : A(st.k),
        js = Math.min(
          sh * 0.42,
          fit(st.jp, z => FM(z, 900), sw - 32, 999)
        ),
        es = Math.min(sh * 0.2, fit(st.en, z => FB(z, 900), sw - 32, 999, 0.72) * 0.72);
      T('STATUS  分析状況', sx, g.st - 12, FC(port ? 20 : 17, 700), O);
      FR(sx, g.st, sw, sh, st.inv ? A(st.k) : '#000');
      SR(sx + 1.5, g.st + 1.5, sw - 3, sh - 3, A(st.k), 3);
      TI(st.jp, sx + 16, g.st + sh * 0.37, FM(js, 900), c, 'left', 'middle');
      big(st.en, sx + 16, g.st + sh * 0.84, es, c, 'left', 0.72);
      X.restore();
    },
  });
});
