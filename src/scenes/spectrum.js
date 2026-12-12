import { H, W, X, retarget } from '../core/canvas.js';
import { R, chance, clamp, flip, lerp, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF,
  L0 = 300, // the wavelength axis, nm
  L1 = 800,
  NP = 251, // points across
  NS = 20, // scans
  NW = 6; // raw scans stacked behind

/* A design space 900 units on the short side, the long side following the window's shape (clamped). X.restore()
   after. */
function space() {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
// an offscreen canvas the size of the drawing target, drawn into with X, W and H pointing at it
function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H);
  try {
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    fn();
  } finally {
    back();
  }
}
const fitMemo = new Map(),
  fitK = (s, ff, w, h, sx, tag) => {
    const key = `${tag}|${s}|${Math.round(w)}|${Math.round(h)}|${E.id}|${fontKey()}`;
    if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
    return fitMemo.get(key);
  },
  fb9 = z => FB(z, 900),
  fmz = z => FM(z);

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

/* Spectral analysis (分光分析). Not in the reference videos: an original screen in the monitors' vocabulary, an
   emission spectrometer working out what an unknown sample is, laid out round a hero readout (layout J): the top
   library match, in seven-segment digits a third of the screen high, with the leading material's name under it.
   Beside it, smaller: the spectrum (300–800 nm) with its numbered line callouts and the scan / averaging readout;
   around both, the library ranking (six candidates, re-sorted on twos as their bars rise), the picked-line list
   (λ, intensity, element, state), the sample card (ID, source, mass, exposure, slit) and an unboxed bilingual
   title. The state is a stamp box set a little askew in the corner (測定中 / ピーク検出 / 照合中 / the verdict),
   swapping solid ↔ outline at 2.5 a second for 1.2 s at every change.
   The arc: the first scan is written by a sweeping head on twos, then twenty scans are averaged, the noise falling
   with each (the latest raw scan dim under the average, older ones stacked behind in depth); a cursor steps along
   the axis picking the lines one by one; the library search raises the candidates' bars on twos (one rival climbs
   early and leads for a while, then falls back) while the hero counts up with whoever leads and the lines get their
   elements; the top match locks (one white cel, then solid green) and the stamp ends 分析完了 / IDENTIFIED. In about
   a third of showings (?v=nomatch|identified pins it) every match stalls under 60 %, the unexplained lines are
   flagged ???, the trace turns red, the hero becomes a giant ??? and the stamp ends 該当なし / NO MATCH.
   Cost: one board layer holds the title, card, headings and axes (drawn once a size) and the hero, ranking, plot,
   readout and line rows, each drawn into it again only when what it shows changes; a frame is a copy of it with the
   stamp (a cached picture) over it. */
EV('spectrum', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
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

  // ---- layout, in design units ----
  function geo(dw, dh, port) {
    const M = 28,
      g = { dw, dh, port, M };
    if (!port) {
      const lw = dw * 0.53,
        rx = M + lw + 30,
        rw = dw - M - rx;
      g.title = [M, 16, lw, 70];
      g.hero = [M, 100, lw, dh * 0.56];
      g.rank = [M, 100 + dh * 0.56 + 18, lw, dh - 24 - (100 + dh * 0.56 + 18)];
      g.card = [rx, 16, rw - 250, 170];
      g.stamp = [dw - M - 230, 22, 230, 140];
      g.spec = [rx, 206, rw, dh * 0.42];
      g.scan = [rx, 206 + dh * 0.42 + 6, rw, 34];
      g.lines = [rx, 206 + dh * 0.42 + 54, rw, dh - 24 - (206 + dh * 0.42 + 54)];
    } else {
      const w = dw - 2 * M;
      g.title = [M, 16, w - 250, 90];
      g.stamp = [dw - M - 230, 16, 230, 130];
      g.hero = [M, 160, w, dh * 0.22];
      let y = 160 + dh * 0.22 + 16;
      g.spec = [M, y, w, dh * 0.2];
      y += dh * 0.2 + 6;
      g.scan = [M, y, w, 34];
      y += 50;
      g.rank = [M, y, w, dh * 0.18];
      y += dh * 0.18 + 16;
      const bh = dh - 20 - y;
      g.lines = [M, y, w * 0.56, bh];
      g.card = [M + w * 0.56 + 20, y, w * 0.44 - 20, bh];
    }
    // the plot inside the spectrum panel: room above for the callouts, left for the scale, below for the axis
    const [sx, sy, sw, sh] = g.spec,
      cb = Math.min(34, sh * 0.12);
    g.cb = cb;
    g.pl = [sx + 46, sy + cb * 2.6 + 12, sw - 46 - 8, sh - cb * 2.6 - 12 - 26];
    const [x, y, w, h] = g.pl;
    g.X = l => x + ((l - L0) / (L1 - L0)) * w;
    g.Y = v => y + h - (clamp(v, -0.05, 1.12) / 1.12) * h;
    g.fs = port ? 22 : 17;
    return g;
  }
  // a heading: a short solid tab, English and Japanese, and a rule
  function heading(g, x, y, w, en, jp) {
    const f = FB(g.fs * 1.05, 900);
    FR(x, y, 10, g.fs * 1.5, A('a'));
    T(en, x + 20, y + g.fs * 0.78, f, A('a'), 'left', 'middle');
    TI(jp, x + 30 + MW(en, f), y + g.fs * 0.78, FM(g.fs), A('a', 0.85), 'left', 'middle', 1, 0.5);
    FR(x, y + g.fs * 1.5 + 6, w, 2, A('a', 0.6));
  }

  /* ---------- static: the title, the card, headings, the graph's axes ---------- */
  function drawStatic(g) {
    const { dw, dh } = g;
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    // the title, unboxed: kanji, the English, a rule under both
    const [tx, ty, tw, th] = g.title,
      j = '分光分析',
      e = 'SPECTRAL ANALYSIS',
      js = fitK(j, fmz, tw * 0.36, th * 0.8, 1, 'TJ'),
      jw = MW(j, FM(js)),
      es = fitK(e, fb9, tw - jw - 30, th * 0.62, 0.84, 'TE');
    TI(j, tx, ty + th * 0.5, FM(js), A('a'), 'left', 'middle', 1, 1.5);
    TI(e, tx + jw + 24, ty + th * 0.44, FB(es, 900), A('a'), 'left', 'middle', 0.84);
    const sub = `EMISSION SPECTROMETER No.${unit} // LIBRARY ${nLib.toLocaleString('en-US')} ENTRIES`;
    T(
      sub,
      tx + jw + 24,
      ty + th * 0.88,
      FC(
        fitK(sub, z => FC(z, 700), tw - jw - 30, g.fs * 0.8, 1, 'TS'),
        700
      ),
      A('a', 0.8),
      'left',
      'middle'
    );
    FR(tx, ty + th + 4, tw, 3, A('a'));
    // the hero's label
    const [hx, hy, hw] = g.hero;
    T('TOP MATCH', hx, hy + 4, FB(g.fs * 1.4, 900), A('a'), 'left', 'top');
    TI(
      '一致率',
      hx + MW('TOP MATCH', FB(g.fs * 1.4, 900)) + 16,
      hy + 4 + g.fs * 0.72,
      FM(g.fs * 1.3),
      A('a', 0.85),
      'left',
      'middle',
      1,
      0.6
    );
    // the sample card: a framed card with a cut corner, five fields
    const [cx, cy, cw, ch] = g.card;
    X.strokeStyle = A('a');
    X.lineWidth = 2.5;
    X.beginPath();
    X.moveTo(cx, cy);
    X.lineTo(cx + cw - 26, cy);
    X.lineTo(cx + cw, cy + 26);
    X.lineTo(cx + cw, cy + ch);
    X.lineTo(cx, cy + ch);
    X.closePath();
    X.stroke();
    FR(cx, cy, cw * 0.42, g.fs * 1.5, A('a'));
    T(
      'SAMPLE CARD 試料',
      cx + 8,
      cy + g.fs * 0.78,
      FB(fitK('SAMPLE CARD 試料', fb9, cw * 0.4 - 12, g.fs, 1, 'SC'), 900),
      '#000',
      'left',
      'middle'
    );
    const fields = [
        ['ID', sid],
        ['SOURCE', src],
        ['MASS', `${mass} mg`],
        ['EXPOSURE', `${expo} ms × ${NS}`],
        ['SLIT', `${slit} μm // ${L0}–${L1} nm`],
      ],
      fy = cy + g.fs * 1.5 + 8,
      rh = (ch - g.fs * 1.5 - 14) / fields.length,
      lf = FB(Math.min(rh * 0.5, g.fs * 0.8), 900);
    fields.forEach(([k, v], i) => {
      const yy = fy + rh * (i + 0.5);
      T(k, cx + 10, yy, lf, A('a', 0.85), 'left', 'middle');
      T(
        v,
        cx + cw - 10,
        yy,
        FT(fitK(v, z => FT(z), cw * 0.66, Math.min(rh * 0.6, g.fs), 1, 'CV')),
        A('w'),
        'right',
        'middle'
      );
    });
    // headings
    heading(g, g.spec[0], g.spec[1], g.spec[2], 'EMISSION SPECTRUM', '分光スペクトル');
    heading(g, g.rank[0], g.rank[1], g.rank[2], 'LIBRARY RANKING', '照合順位');
    heading(g, g.lines[0], g.lines[1], g.lines[2], 'PICKED LINES', '輝線一覧');
    // the graph's axes and scales
    const [x, y, w, h] = g.pl,
      f = FT(g.fs * 0.8);
    X.strokeStyle = A('a');
    X.lineWidth = 2;
    X.beginPath();
    X.moveTo(x, y - 6);
    X.lineTo(x, y + h);
    X.lineTo(x + w + 6, y + h);
    X.stroke();
    for (let l = L0; l <= L1; l += 50) {
      const px = g.X(l);
      FR(px - 1, y + h, 2, l % 100 ? 5 : 9, A('a'));
      if (l % 100 === 0) T(String(l), px, y + h + 10, f, A('a', 0.9), l === L1 ? 'right' : 'center', 'top');
    }
    for (let v = 0; v <= 100; v += 25) {
      FR(x - 8, g.Y(v / 100) - 1, 8, 2, A('a'));
      T(String(v), x - 12, g.Y(v / 100), f, A('a', 0.9), 'right', 'middle');
    }
    // the picked lines' column names
    const q = (g.lq = linesGeo(g)),
      hf = FB(g.fs * 0.72, 900);
    q.cols.forEach(([nm, f0]) => T(nm, q.x + f0 * q.w + 4, q.hy, hf, A('a', 0.75), 'left', 'middle'));
  }

  /* ---------- the hero: the top match, giant ---------- */
  function num7(s, x, y, h, on, off) {
    // seven-segment digits, '.', '-' and space, right-aligned at x; returns the width
    const dw = h * 0.52,
      sp = h * 0.16,
      cwOf = c => (c === '.' ? h * 0.2 : dw),
      tw = [...s].reduce((a, c) => a + cwOf(c) + sp, -sp);
    let px = x - tw;
    for (const c of s) {
      if (c === '.') FR(px, y + h - h * 0.12, h * 0.12, h * 0.12, on);
      else if (c === '-') {
        seven('8', px, y, h, off, off);
        FR(px + dw * 0.14, y + h / 2 - h * 0.05, dw * 0.72, h * 0.1, on);
      } else seven(c, px, y, h, on, off);
      px += cwOf(c) + sp;
    }
    return tw;
  }
  function heroDraw(g, v) {
    const [x, y, w, h] = g.hero,
      top = y + g.fs * 2.4,
      nh = h - g.fs * 2.4 - g.fs * 3.9,
      pf = FB(nh * 0.42, 900),
      pw = MW('%', pf) + 20,
      dh = Math.min(nh, (w - pw) / (3 * 0.68 + 0.36)),
      off = A('a', 0.07);
    FR(x, top - 2, w, h - g.fs * 2.4 + 2, '#000');
    const k = v.st === 'lock' ? 'g' : v.st === 'none' ? 'r' : v.st === 'idle' ? 'a' : 'w';
    if (v.st === 'none') {
      const qs = fitK('???', fb9, w * 0.9, nh * 1.05, 0.9, 'Q');
      TI('???', x + w / 2, top + nh / 2, FB(qs, 900), A('r'), 'center', 'middle', 0.9);
    } else {
      const s = v.st === 'idle' ? '--.-' : v.v.toFixed(1).padStart(4, ' '),
        rx = x + w - pw,
        c = v.st === 'idle' ? A('a', 0.35) : A(k);
      num7(s, rx, top + (nh - dh) / 2, dh, c, off);
      T('%', x + w - 4, top + (nh - dh) / 2 + dh, pf, c, 'right', 'alphabetic');
    }
    // under the number: who it is, or what the screen waits for
    const ly = y + h - g.fs * 3.2,
      nf = FB(g.fs * 1.7, 900);
    if (v.st === 'idle') {
      T(v.msg, x, ly + g.fs * 0.9, nf, A('a', 0.7), 'left', 'middle', 0.86);
      // the acquisition progress: twenty cells
      const cw2 = w / NS;
      for (let i = 0; i < NS; i++)
        if (i < v.n) FR(x + i * cw2, ly + g.fs * 2.1, cw2 - 3, g.fs * 0.8, A('a'));
        else SR(x + i * cw2 + 0.5, ly + g.fs * 2.1 + 0.5, cw2 - 4, g.fs * 0.8 - 1, A('a', 0.3), 1);
    } else if (v.st === 'none') {
      T('NO LIBRARY ENTRY ABOVE 60%', x, ly + g.fs * 0.9, nf, A('r'), 'left', 'middle', 0.86);
      T(
        `BEST ${v.ref} ${v.name} ${v.v.toFixed(1)}%`,
        x,
        ly + g.fs * 2.5,
        FB(g.fs, 900),
        A('r', 0.8),
        'left',
        'middle',
        0.9
      );
    } else {
      T(`${v.ref} ${v.name}`, x, ly + g.fs * 0.9, nf, A(k), 'left', 'middle', 0.86);
      T(
        v.st === 'lock' ? 'LOCKED // RANK 1' : 'LEADING // SEARCH IN PROGRESS',
        x,
        ly + g.fs * 2.5,
        FB(g.fs, 900),
        A(k, 0.8),
        'left',
        'middle',
        0.9
      );
    }
  }

  /* ---------- the library ranking ---------- */
  function rankDraw(g, rows, lt) {
    const [x, y, w, h] = g.rank,
      ry0 = y + g.fs * 1.5 + 12,
      rh = (y + h - ry0) / cand.length,
      fin = lt >= tLk,
      nf = FB(fitK('SIGNAL FLARE RESIDUE', fb9, w * 0.42, rh * 0.56, 0.86, 'RN'), 900),
      vf = FT(Math.min(rh * 0.56, g.fs * 1.2)),
      rf = FB(rh * 0.6, 900);
    FR(x, ry0 - 2, w, y + h - ry0 + 2, '#000');
    rows.forEach((r, i) => {
      const yy = ry0 + i * rh,
        c = r.c,
        isTop = c === top && !nom,
        st =
          lt < tL0
            ? 'idle'
            : !fin
              ? i === 0
                ? 'lead'
                : 'search'
              : isTop
                ? lt - tLk < AF
                  ? 'white'
                  : 'lock'
                : 'reject',
        solid = st === 'lock' || st === 'white',
        k = st === 'white' ? 'w' : st === 'lock' ? 'g' : st === 'lead' ? 'b' : 'a',
        al = st === 'reject' || st === 'idle' ? 0.45 : 1,
        tc = solid ? '#000' : A(st === 'search' ? 'w' : k, al);
      if (solid) FR(x, yy + 2, w, rh - 4, A(k));
      else if (i % 2) FR(x, yy + 2, w, rh - 4, A('a', 0.06));
      if (st === 'lead') SR(x + 1.5, yy + 3.5, w - 3, rh - 7, A('b'), 3);
      T(String(i + 1), x + 10, yy + rh / 2, rf, solid ? '#000' : A(k, al), 'left', 'middle');
      T(
        c.ref,
        x + rh * 0.9,
        yy + rh * 0.5,
        FC(Math.min(rh * 0.36, g.fs * 0.8), 700),
        solid ? '#000' : A('a', 0.8 * al),
        'left',
        'middle'
      );
      T(c.name, x + rh * 0.9 + g.fs * 4.4, yy + rh * 0.52, nf, tc, 'left', 'middle', 0.86);
      const sx0 = x + w * 0.62,
        sw = w * 0.24,
        n = 20,
        p = sw / n,
        on = Math.floor((r.v / 100) * n + 1e-6);
      X.fillStyle = solid ? '#000' : A(k, al);
      X.beginPath();
      for (let j = 0; j < on; j++) X.rect(sx0 + j * p, yy + rh * 0.3, p - 2, rh * 0.4);
      X.fill();
      X.strokeStyle = solid ? 'rgba(0,0,0,.5)' : A('a', 0.25);
      X.lineWidth = 1;
      X.beginPath();
      for (let j = on; j < n; j++) X.rect(sx0 + j * p + 0.5, yy + rh * 0.3 + 0.5, p - 3, rh * 0.4 - 1);
      X.stroke();
      T(r.v ? r.v.toFixed(1) + '%' : '--.-%', x + w - 6, yy + rh * 0.54, vf, tc, 'right', 'middle');
    });
  }

  /* ---------- the spectrum: the plot and its callouts ---------- */
  function plotDraw(g, s) {
    const [x, y, w, h] = g.pl,
      top = g.spec[1] + g.fs * 1.5 + 10,
      tk = s.fin && nom ? 'r' : 'g';
    FR(x + 2, top, w + 6, y + h - top - 2, '#000');
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1.2;
    X.beginPath();
    for (let l = L0 + 50; l < L1; l += 50)
      for (let v = 0.25; v <= 1; v += 0.25) {
        const px = g.X(l),
          py = g.Y(v);
        X.moveTo(px - 5, py);
        X.lineTo(px + 5, py);
        X.moveTo(px, py - 5);
        X.lineTo(px, py + 5);
      }
    X.stroke();
    X.save();
    X.beginPath();
    X.rect(x + 2, top, w + 6, y + h - top - 3);
    X.clip();
    X.lineJoin = 'round';
    // older raw scans stacked back and up, each hiding what is behind it
    const dx = w * 0.01,
      dy = h * 0.03;
    for (let dd = 6; dd >= 1; dd--) {
      const k = s.n - 1 - dd;
      if (k < 0) continue;
      const r = raw[k],
        pts = [];
      for (let i = 0; i < NP; i += 2) pts.push([g.X(lam(i)) + dx * dd, g.Y(r[i]) - dy * dd]);
      X.beginPath();
      X.moveTo(pts[0][0], y + h - dy * dd);
      for (const p of pts) X.lineTo(p[0], p[1]);
      X.lineTo(pts[pts.length - 1][0], y + h - dy * dd);
      X.closePath();
      X.fillStyle = '#000';
      X.fill();
      X.strokeStyle = A(tk, 0.3);
      X.lineWidth = 1.2;
      X.beginPath();
      for (const p of pts) X.lineTo(p[0], p[1]);
      X.stroke();
    }
    const n = s.n,
      upto = n ? NP : Math.floor(s.sw * (NP - 1)),
      line = (arr, c, lw) => {
        if (upto < 2) return;
        X.strokeStyle = c;
        X.lineWidth = lw;
        X.beginPath();
        for (let i = 0; i < upto; i++) X.lineTo(g.X(lam(i)), g.Y(arr[i]));
        X.stroke();
      };
    if (n) line(raw[n - 1], A('a', 0.5), 1.2);
    line(n ? avg[n - 1] : raw[0], A(tk), 2.5);
    if (!n && s.sw > 0 && s.sw < 1) FR(g.X(lam(upto)) - 1.5, y, 3, h, A('w'));
    X.restore();
    // numbered callouts on dog-leg leaders, spread where lines crowd
    const bs = g.cb,
      lf = FT(bs * 0.5),
      gap = Math.max(bs + 6, MW('000.0', lf) + 8),
      mx = peaks.map(p => g.X(p.l));
    for (let i = 1; i < nPk; i++) mx[i] = Math.max(mx[i], mx[i - 1] + gap);
    mx[nPk - 1] = Math.min(mx[nPk - 1], x + w - gap / 2);
    for (let i = nPk - 2; i >= 0; i--) mx[i] = Math.min(mx[i], mx[i + 1] - gap);
    const nf = FB(bs * 0.7, 900);
    for (let i = 0; i < s.np; i++) {
      const p = peaks[i],
        px = mx[i],
        lx = g.X(p.l),
        py = g.Y(peakAt(p)),
        nw = s.t - tPk[i] < 2 * AF,
        unk = nom && !p.id && s.t >= tAs[i],
        k = nw ? 'w' : unk ? 'r' : s.fin && !nom ? 'g' : 'a',
        by = top + 2,
        ly = by + bs + bs * 0.62 + 4;
      X.strokeStyle = A(k, 0.9);
      X.lineWidth = 1.5;
      X.beginPath();
      X.moveTo(px, ly);
      X.lineTo(lx, ly + 8);
      X.lineTo(lx, Math.max(ly + 8, py - 6));
      X.stroke();
      FR(px - bs / 2, by, bs, bs, A(k));
      T(String(i + 1), px, by + bs * 0.55, nf, '#000', 'center', 'middle');
      T(p.l.toFixed(1), px, by + bs + 2, lf, A(k), 'center', 'top');
    }
    if (s.cur !== null) {
      const cx = g.X(s.cur),
        rf = FB(bs * 0.55, 900),
        rs = `λ ${s.cur.toFixed(1)}`,
        rw = MW(rs, rf) + 12,
        rx = cx > x + w * 0.8 ? cx - rw - 4 : cx + 4;
      FR(cx - 1, y, 2, h, A('b'));
      FR(rx, y + 4, rw, bs * 0.8, A('b'));
      T(rs, rx + rw / 2, y + 4 + bs * 0.42, rf, '#000', 'center', 'middle');
    }
  }
  // the scan and averaging readout under the graph
  function scanDraw(g, n) {
    const [x, y, w, h] = g.scan,
      sn = n ? sn0 * Math.sqrt(n) : 0,
      parts = [
        [`SCAN ${pad(n)}/${NS}`, n >= NS ? 'g' : 'w'],
        [`AVG ×${pad(n)}`, 'w'],
        [`S/N ${sn.toFixed(1)}`, 'w'],
        [`INT ${(n * expo) / 1000 >= 10 ? ((n * expo) / 1000).toFixed(1) : ((n * expo) / 1000).toFixed(2)}s`, 'w'],
      ],
      f = FT(Math.min(h * 0.62, g.fs * 1.1));
    FR(x, y, w, h, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.6), 1.5);
    parts.forEach(([s, k], i) => T(s, x + 12 + (w / parts.length) * i, y + h / 2 + 1, f, A(k), 'left', 'middle'));
  }

  /* ---------- the picked lines ---------- */
  function linesGeo(g) {
    const [x, y, w, h] = g.lines,
      top = y + g.fs * 1.5 + 12,
      hh = g.fs * 1.1,
      rh = Math.min(g.fs * 2.2, (y + h - 4 - top - hh) / 6);
    return {
      x,
      w,
      hy: top + hh / 2,
      ry: top + hh,
      rh,
      cols: [
        ['No', 0],
        ['λ nm', 0.1],
        ['INT', 0.3],
        ['ELEMENT', 0.44],
        ['STATE', 0.66],
      ],
      f: FB(Math.min(rh * 0.55, g.fs), 900),
      ft: FT(Math.min(rh * 0.58, g.fs * 1.05)),
      fw: FB(Math.min(rh * 0.5, fit('UNKNOWN', fb9, w * 0.28, 99, 0.86)), 900),
    };
  }
  function lineRow(g, i, s) {
    const q = g.lq,
      y = q.ry + i * q.rh,
      h = q.rh,
      cy = y + h / 2,
      x = q.x,
      w = q.w,
      p = peaks[i];
    FR(x, y + 1, w, h - 2, i % 2 ? A('a', 0.06) : '#000');
    if (!s.on) {
      T(pad(i + 1), x + 4, cy, q.f, A('a', 0.35), 'left', 'middle');
      T('---.-', x + w * 0.1 + 4, cy, q.ft, A('a', 0.35), 'left', 'middle');
      return;
    }
    T(pad(i + 1), x + 4, cy, q.f, s.nw ? A('w') : A('a'), 'left', 'middle');
    T(p.l.toFixed(1), x + w * 0.1 + 4, cy, q.ft, A('w'), 'left', 'middle');
    T(String(Math.round(p.a * 100)), x + w * 0.3 + 4, cy, q.ft, A('w'), 'left', 'middle');
    const unk = s.as && !p.id,
      [word, wk] = !s.as ? ['PENDING', 'q'] : unk ? ['UNKNOWN', 'r'] : p.trace ? ['TRACE', 'b'] : ['MATCH', 'g'];
    T(
      s.as ? (unk ? '???' : p.id) : '----',
      x + w * 0.44 + 4,
      cy,
      q.f,
      s.as ? A(unk ? 'r' : 'g') : A('a', 0.5),
      'left',
      'middle'
    );
    const bx = x + w * 0.66,
      bw = w * 0.34 - 2,
      solid = s.as && (!unk || s.ph),
      c = wk === 'q' ? A('a', 0.55) : A(wk);
    if (solid) FR(bx, y + 3, bw, h - 6, c);
    else SR(bx + 0.75, y + 3.75, bw - 1.5, h - 7.5, c, 1.5);
    T(word, bx + bw / 2, cy + 1, q.fw, solid ? '#000' : c, 'center', 'middle', 0.86);
  }

  /* ---------- the stamp box: the state, set a little askew ---------- */
  const stC = new Map();
  function stampImg(g, s, kk) {
    const key = [s.jp, s.en, s.k, s.inv, kk.toFixed(3), E.id, fontKey()].join('|');
    let e = stC.get(key);
    if (!e) {
      const [, , w, h] = g.stamp,
        cv = document.createElement('canvas');
      cv.width = Math.ceil(w * kk);
      cv.height = Math.ceil(h * kk);
      const o = cv.getContext('2d'),
        back = retarget(o, w, h);
      try {
        o.setTransform(kk, 0, 0, kk, 0, 0);
        const c = s.inv ? '#000' : A(s.k);
        FR(0, 0, w, h, s.inv ? A(s.k) : '#000');
        SR(3, 3, w - 6, h - 6, A(s.k), 6);
        SR(13, 13, w - 26, h - 26, c, 2);
        const js = fitK(s.jp, fmz, w * 0.78, h * 0.4, 1, 'XJ'),
          es = fitK(s.en, fb9, w * 0.78, h * 0.22, 0.86, 'XE');
        TI(s.jp, w / 2, h * 0.42, FM(js), c, 'center', 'middle', 1, 1.5);
        TI(s.en, w / 2, h * 0.74, FB(es, 900), c, 'center', 'middle', 0.86);
      } finally {
        back();
      }
      e = { cv, w, h };
      stC.set(key, e);
      if (stC.size > 20) stC.delete(stC.keys().next().value);
    }
    return e;
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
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

      const c = X.canvas,
        q = quant(lt, 12),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`,
        fin = lt >= tLk,
        s = { t: lt, n, sw: sweep(lt), np: nPicked(lt), cur: cursor(q), fin },
        vals = cand.map(c2 => ({ c: c2, v: val(c2, lt) })),
        rows = lt < tL0 ? vals : vals.slice().sort((a, b) => b.v - a.v),
        best = rows[0],
        hv =
          lt < tL0
            ? { st: 'idle', n, msg: lt < tP0 ? 'ACQUIRING // AWAITING SEARCH' : 'PICKING LINES // AWAITING SEARCH' }
            : fin && nom
              ? { st: 'none', v: best.v, ref: best.c.ref, name: best.c.name }
              : {
                  st: fin ? 'lock' : 'lead',
                  v: fin ? top.f : best.v,
                  ref: (fin ? top : best.c).ref,
                  name: (fin ? top : best.c).name,
                };
      onLayer(board, () => {
        const [dw, dh, port] = space();
        if (board.k !== size) {
          board.g = geo(dw, dh, port);
          drawStatic(board.g);
          board.k = size;
          board.ck = {};
        }
        const g = board.g;
        dirty(
          'plot',
          `${n}|${s.sw}|${s.np}|${s.cur}|${fin}|${tPk.map(t => lt >= t && lt - t < 2 * AF).join('')}|${tAs.filter(t => lt >= t).length}`,
          () => plotDraw(g, s)
        );
        dirty('scan', String(n), () => scanDraw(g, n));
        dirty('hero', `${hv.st}|${hv.v === undefined ? '' : hv.v.toFixed(1)}|${hv.n}|${hv.msg}|${hv.name}`, () =>
          heroDraw(g, hv)
        );
        dirty(
          'rank',
          `${rows.map(r => r.c.ref + r.v.toFixed(1)).join(',')}|${lt < tL0}|${fin}|${fin && lt - tLk < AF}`,
          () => rankDraw(g, rows, lt)
        );
        peaks.forEach((p, i) => {
          const r = {
            on: lt >= tPk[i],
            nw: lt >= tPk[i] && lt - tPk[i] < 2 * AF,
            as: lt >= tAs[i],
            ph: lt >= tPl + 1.2 || flip(lt, 6) ? 1 : 0,
          };
          dirty('l' + i, `${r.on}|${r.nw}|${r.as}|${r.as && !p.id ? r.ph : 0}`, () => lineRow(g, i, r));
        });
        X.restore();
      });
      X.drawImage(board.c, 0, 0, W, H);
      // the stamp, a few degrees askew, over the board
      space();
      const g = board.g,
        e = stampImg(g, stampOf(lt), X.getTransform().a || 1),
        [sx, sy, sw, sh] = g.stamp;
      X.translate(sx + sw / 2, sy + sh / 2);
      X.rotate(-0.06);
      X.drawImage(e.cv, -sw / 2, -sh / 2, sw, sh);
      X.restore();
    },
  });
});
