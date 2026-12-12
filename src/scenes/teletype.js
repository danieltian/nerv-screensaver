import { H, VM, W, X, zoomed } from '../core/canvas.js';
import { CHIP, onLayer, putLayer, viewKey } from '../core/layer.js';
import { chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { CJK, FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, seven } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

const TW = 1 / 12, // one drawing on twos
  snap = t => Math.round(t * 12) * TW,
  COLS = 46; // print columns

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped).
   Returns the space and its mapping to CSS pixels; with apply, also sets it on X (X.restore() after). */
function space(apply = true) {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    ox = (W - dw * s) / 2,
    oy = (H - dh * s) / 2;
  if (apply) {
    X.save();
    X.translate(ox, oy);
    X.scale(s, s);
  }
  return { dw, dh, port, s, ox, oy };
}

/* ---------- the dot-matrix face ---------- */
// 5×7, after the classic character-generator ROMs; each glyph is 7 rows of 5 bits
const G57S = {
  A: '0e1111111f1111',
  B: '1e11111e11111e',
  C: '0e11101010110e',
  D: '1c12111111121c',
  E: '1f10101e10101f',
  F: '1f10101e101010',
  G: '0e11101711110f',
  H: '1111111f111111',
  I: '0e04040404040e',
  J: '0702020202120c',
  K: '11121418141211',
  L: '1010101010101f',
  M: '111b1515111111',
  N: '11111915131111',
  O: '0e11111111110e',
  P: '1e11111e101010',
  Q: '0e11111115120d',
  R: '1e11111e141211',
  S: '0f10100e01011e',
  T: '1f040404040404',
  U: '1111111111110e',
  V: '11111111110a04',
  W: '1111111515150a',
  X: '11110a040a1111',
  Y: '1111110a040404',
  Z: '1f01020408101f',
  0: '0e11131519110e',
  1: '040c040404040e',
  2: '0e11010204081f',
  3: '1f02040201110e',
  4: '02060a121f0202',
  5: '1f101e0101110e',
  6: '0608101e11110e',
  7: '1f010204080808',
  8: '0e11110e11110e',
  9: '0e11110f01020c',
  '.': '00000000000c0c',
  ',': '000000000c0408',
  ':': '000c0c000c0c00',
  ';': '000c0c000c0408',
  '-': '0000001f000000',
  '+': '0004041f040400',
  '/': '00010204081000',
  '(': '02040808080402',
  ')': '08040202020408',
  '[': '0e08080808080e',
  ']': '0e02020202020e',
  '=': '00001f001f0000',
  '*': '0004150e150400',
  '#': '0a0a1f0a1f0a0a',
  '%': '18190204081303',
  '>': '08040201020408',
  '<': '02040810080402',
  _: '0000000000001f',
  "'": '0c040800000000',
  '!': '04040404040004',
  '?': '0e110102040004',
  '&': '0c12140815120d',
  '|': '04040404040404',
  '@': '0e11010d15150e',
};
const G57 = {};
for (const [ch, h] of Object.entries(G57S))
  G57[ch] = Array.from({ length: 7 }, (_, r) => parseInt(h.slice(r * 2, r * 2 + 2), 16));
G57[' '] = [0, 0, 0, 0, 0, 0, 0];
// kanji and kana: sampled once from a 16 px gothic face (MS Gothic's embedded bitmaps where it is installed)
const KB = new Map();
function kanjiBits(ch) {
  let b = KB.get(ch);
  if (b) return b;
  b = [];
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.font = '16px "MS Gothic","Osaka-Mono","Noto Sans JP","Yu Gothic",monospace';
    g.textBaseline = 'top';
    g.fillText(ch, 0, 0);
    const d = g.getImageData(0, 0, 16, 16).data;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (d[(y * 16 + x) * 4 + 3] > 110) b.push([x, y]);
  } catch (e) {}
  KB.set(ch, b);
  return b;
}
/* A glyph atlas: every character set once as dots at the device pitch P (a line is 10 P tall, a column 6 P wide),
   in one ink; normal, double-width (each dot column struck twice) or a 16-dot kanji in two columns. */
const ATL = new Map();
function atlas(P, ink) {
  const key = `${P}|${ink}`;
  let a = ATL.get(key);
  if (a) return a;
  if (ATL.size > 6) ATL.clear();
  const sw = Math.ceil(12 * P) + 1,
    sh = Math.ceil(10 * P) + 1,
    cv = document.createElement('canvas');
  cv.width = sw * 16;
  cv.height = sh * 12;
  a = { cv, g: cv.getContext('2d'), sw, sh, P, ink, map: new Map(), next: 0 };
  ATL.set(key, a);
  return a;
}
function glyph(a, ch, x2) {
  const key = (x2 ? '2' : '1') + ch;
  let i = a.map.get(key);
  if (i != null) return i;
  i = a.next++ % 192;
  a.map.set(key, i);
  const g = a.g,
    ox = (i % 16) * a.sw,
    oy = Math.floor(i / 16) * a.sh;
  g.clearRect(ox, oy, a.sw, a.sh);
  g.fillStyle = a.ink;
  strike(g, ch, x2, a.P, ox, oy);
  return i;
}
// a character's dots in a cell at (ox, oy), at the device pitch P, in g's fill style
function strike(g, ch, x2, P, ox, oy) {
  g.beginPath();
  const dot = (x, y, r) => {
    if (r < 1.3) g.rect(x - r, y - r, r * 2, r * 2);
    else {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
  };
  if (CJK.test(ch)) {
    const pk = P * 0.6,
      x0 = ox + (12 * P - 16 * pk) / 2,
      y0 = oy + P * 0.2;
    for (const [x, y] of kanjiBits(ch)) dot(x0 + (x + 0.5) * pk, y0 + (y + 0.5) * pk, pk * 0.56);
  } else {
    const rows = G57[ch.toUpperCase()] || G57['?'],
      r = P * 0.56;
    rows.forEach((bits, y) => {
      for (let x = 0; x < 5; x++)
        if (bits & (16 >> x)) {
          const cy = oy + (y + 2) * P;
          if (x2) {
            dot(ox + (2 * x + 1) * P, cy, r);
            dot(ox + (2 * x + 2) * P, cy, r);
          } else dot(ox + (x + 1) * P, cy, r);
        }
    });
  }
  g.fill();
}
// a print line's characters: { ch, col, w } in columns
function cells(s, x2) {
  const out = [];
  let col = 0;
  for (const ch of s) {
    const w = CJK.test(ch) || x2 ? 2 : 1;
    if (ch !== ' ') out.push({ ch, col, w });
    col += w;
  }
  return { cs: out, n: col };
}
const colsOf = (s, x2) => cells(s, x2).n;
const center = (s, x2) => ' '.repeat(Math.max(0, Math.floor((COLS - colsOf(s, x2)) / 2 / (x2 ? 2 : 1)))) + s;

/* Teleprinter (印字出力). Not in the reference videos: an original screen in the monitors' vocabulary, a line
   printer's output monitor. Continuous-feed paper with tractor holes along both edges, pale bands every three
   lines and a tear perforation between pages, printed in a 5×7 dot-matrix face (titles double-width, kanji as
   16-dot bitmaps, a two-colour ribbon for titles and flagged rows); the print head rides its rail on the platen,
   bidirectional (alternate lines print right to left), and the printer's readouts follow it (job, mode, line,
   column, speed, ribbon, buffer, paper).
   Layout G (L-shape, 2026-12-11 redesign): the paper large in the bottom left corner, the readouts wrapping round
   it in an L (along its top and down its right), 印字出力 giant in the opposite corner, struck in the printer's own
   16-dot face, and the status in the L's elbow under it (see geo()).
   The arc: the tail of the previous job is on the paper, its perforation just above the head; the new report
   prints line by line, the head and the text advancing in chunks on twos, the paper stepping up a line at each
   feed, so the earlier job scrolls away; at the end a form feed runs the page up to its perforation and the status
   reads END OF REPORT / 出力終了 (solid ↔ outline at 2.5 a second, then solid). In about 40 % of showings
   (?v=jam|clean pins it) the paper jams mid-line: the head stops red, the status swaps red ↔ black at 2.5 Hz for
   1.4–1.8 s, then FEED RESTORED and printing runs on. Printing is scheduled in "print time", which stands still
   during the jam.
   Cost: the paper is a ring of line slots in device pixels, each finished line set once (from a dot glyph atlas)
   into its slot with its paper; a frame copies the visible slots (two blits), sets the line being printed from the
   atlas, and draws the head. The frames, labels, the corner's kanji and the readouts live in a board layer,
   readouts and status redrawn only on change, the status's words as cached pictures. */
EV('teletype', { tv: 1.3, eoe: 1.0, rb: 0.9 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    jam = pin === 'jam' || (pin !== 'clean' && chance(0.4)),
    job = ri(120, 980),
    jobS = `${pad(job, 4)}-${pick(['A', 'B', 'C', 'D'])}${ri(1, 9)}`,
    term = `${pad(ri(1, 12))}${pick(['A', 'B', 'C'])}`,
    lp = `LP-${pad(ri(2, 9))}`,
    tod = ri(8, 21) * 3600 + ri(0, 59) * 60 + ri(0, 59), // time of day when the showing starts
    hms = s => `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;

  /* ---------- the report ---------- */
  const ln = (s, ink = 'w', x2 = false) => ({ s, ink, x2 }),
    sg = v => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(1),
    SECS = {
      power: k => {
        const r = [ln(`SEC.${k}  POWER DISTRIBUTION  電力配分`), ln('BLOCK     LOAD MW    RATED    DIFF  STATUS')];
        for (let i = 0; i < ri(3, 5); i++) {
          const rated = ri(8, 14) * 100,
            ld = rated + rr(-60, 40),
            hi = ld - rated > 25;
          r.push(
            ln(
              `${('A-' + pad(i + 1)).padEnd(8)}${ld.toFixed(1).padStart(9)}${String(rated).padStart(9)}${sg(ld - rated).padStart(8)}  ${hi ? 'HIGH' : ld - rated < -45 ? 'LOW' : 'NORMAL'}`,
              hi ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      coolant: k => {
        const r = [ln(`SEC.${k}  COOLANT LOOPS  冷却系統`), ln('LOOP    TEMP C   FLOW L/S   PRESS   STATUS')];
        for (let i = 0; i < ri(3, 5); i++) {
          const tc = rr(18, 46),
            hot = tc > 41;
          r.push(
            ln(
              `${('C-' + pad(i + 1)).padEnd(6)}${tc.toFixed(1).padStart(8)}${rr(120, 980).toFixed(0).padStart(11)}${rr(2, 9).toFixed(2).padStart(9)}   ${hot ? 'CHECK' : 'NORMAL'}`,
              hot ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      magi: k => {
        const rej = ri(0, 3),
          v = i => (i === rej ? 'REJECT' : 'APPROVE'),
          r = [ln(`SEC.${k}  MAGI DELIBERATION  審議記録`), ln('UNIT           VOTE      CONF   LATENCY')];
        ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3'].forEach((u, i) =>
          r.push(
            ln(
              `${u.padEnd(15)}${v(i).padEnd(9)}${(i === rej ? rr(0.2, 0.5) : rr(0.9, 0.99)).toFixed(3).padStart(5)}${(rr(2, 9) / 1000).toFixed(3).padStart(9)}s`,
              i === rej ? 'r' : 'w'
            )
          )
        );
        r.push(ln(rej < 3 ? 'RESULT   2-1   MOTION CARRIED' : 'RESULT   3-0   UNANIMOUS'));
        return r;
      },
      sensor: k => {
        const r = [ln(`SEC.${k}  SENSOR SWEEP  観測記録`), ln('SECT    BEARING   RANGE KM    RETURN')];
        for (let i = 0; i < ri(3, 5); i++) {
          const hit = chance(0.2);
          r.push(
            ln(
              `${('S-' + pad(ri(1, 36))).padEnd(6)}${rr(0, 359.9).toFixed(1).padStart(9)}${rr(0.5, 40).toFixed(2).padStart(11)}    ${hit ? 'CONTACT' : 'NEGATIVE'}`,
              hit ? 'r' : 'w'
            )
          );
        }
        return r;
      },
      errors: k => {
        const r = [ln(`SEC.${k}  ERROR LOG  異常記録`), ln('TIME      CODE     UNIT     MESSAGE')],
          M = ['RIBBON LOW', 'PARITY ERR', 'RETRY OK', 'LINK DROP', 'CRC FAIL', 'TIMEOUT', 'BUFFER OVF'];
        let s = tod - ri(600, 3000);
        for (let i = 0; i < ri(3, 5); i++) {
          s += ri(20, 400);
          const m = pick(M);
          r.push(
            ln(
              `${hms(s)}  E-${ri(256, 4095).toString(16).toUpperCase().padStart(4, '0')}   ${pick(['MAGI-1', 'MAGI-2', 'MAGI-3', lp, 'NET-04'])}   ${m}`,
              m === 'RETRY OK' ? 'w' : 'r'
            )
          );
        }
        return r;
      },
    },
    secs = shuffle(Object.keys(SECS)).slice(0, 2),
    mo = ri(1, 12),
    origin = pick(['MAGI-01 MELCHIOR', 'MAGI-02 BALTHASAR', 'MAGI-03 CASPER']),
    REP = [
      ln(center('MAGI SYSTEM REPORT', true), 'r', true),
      ln(center('定時報告書'), 'r'),
      ln('='.repeat(COLS)),
      ln(`REPORT NO. ${jobS}`.padEnd(36) + 'PAGE 01/01'),
      ln(`DATE 2015.${pad(mo)}.${pad(ri(1, 28))}   TIME ${hms(tod)}   TERM ${term}`),
      ln(`ORIGIN ${origin}`.padEnd(32) + 'CLASS A-1'),
      ln('-'.repeat(COLS)),
      ...SECS[secs[0]](1),
      ln('-'.repeat(COLS)),
      ...SECS[secs[1]](2),
      ln('='.repeat(COLS)),
      ln(center('END OF REPORT', true), 'r', true),
      ln(center('出力終了'), 'r'),
    ];
  // the previous job's tail, already on the paper
  const PRE = [];
  {
    let s = tod - ri(240, 900);
    const pj = pad(job - 1, 4);
    for (let i = 0; i < 58; i++) {
      s += ri(1, 9);
      PRE.push(
        i % 9 === 8
          ? ln(i % 18 === 17 ? '' : '-'.repeat(COLS))
          : ln(
              `${hms(s)}  J-${pj}  SEQ ${pad(i + 40, 4)}  ${pick(['CHK', 'XFR', 'SYN', 'LOG'])}  ${chance(0.1) ? 'RETRY' : 'OK'}`
            )
      );
    }
    PRE.push(
      ln('-'.repeat(COLS)),
      ln(`TOTAL ${ri(180, 900)} RECORDS   ERRORS ${pad(ri(0, 3), 3)}`),
      ln(center(`*** END OF JOB ${pj} ***`), 'r'),
      ln(''),
      ln('')
    );
  }
  const P0 = PRE.length, // the report's first line on the paper
    PL = REP.length + ri(3, 5), // its page
    N = P0 + PL, // the paper after the report's page: the next page
    LINES = [...PRE, ...REP, ...Array.from({ length: PL - REP.length }, () => ln(''))].map(l => ({
      ...l,
      ...cells(l.s, l.x2),
    }));

  // ---- the print schedule (print time), snapped to twos ----
  // each line's speed and the pause after its feed are drawn once; the whole report is then sped up if need be so
  // that the page reaches its perforation by about 9.4 s (the arc stays within 9–14 s, a jam included)
  for (let n = P0; n < N; n++) {
    LINES[n].cps0 = rr(125, 165) * (n - P0 < 2 ? 0.8 : 1);
    LINES[n].gap = n >= P0 + REP.length ? 0 : chance(0.35) ? TW : 0;
  }
  let t = 0;
  for (let pass = 0, sp = 1; pass < 4; pass++) {
    let dir = 1,
      head = 0;
    t = 0.5;
    for (let n = P0; n < N; n++) {
      const l = LINES[n],
        cs = l.cs;
      l.h0 = head;
      if (cs.length) {
        const a = cs[0].col,
          b = cs[cs.length - 1].col + cs[cs.length - 1].w;
        l.dir = dir;
        l.a = a;
        l.b = b;
        l.cps = l.cps0 * sp;
        l.tS = t;
        l.tE = t + snap((b - a) / l.cps + TW * 0.5);
        head = dir > 0 ? b : a;
        dir = -dir;
        t = l.tE;
      } else l.tS = l.tE = t;
      l.tF = t + TW; // the line feed
      t = l.tF + l.gap;
    }
    if (t <= 9.4) break;
    sp *= (t - 3) / (9.4 - 3); // about 3 s of the schedule are feeds and pauses
  }
  const tDone = t; // the page is at its perforation
  // the jam: part way through a long row in the middle of the report
  let tJ = 1e9,
    JH = 0;
  if (jam) {
    const cand = [];
    for (let n = P0 + 8; n < P0 + REP.length - 4; n++) if (LINES[n].b - LINES[n].a >= 28) cand.push(n);
    const l = LINES[cand.length ? pick(cand) : P0 + 9];
    tJ = snap(l.tS + (l.tE - l.tS) * rr(0.35, 0.6));
    JH = snap(rr(1.4, 1.8));
  }
  const tR = tJ + JH,
    pt = lt => (lt < tJ ? lt : lt < tR ? tJ : lt - JH),
    tAll = tDone + JH + TW,
    jammed = lt => lt >= tJ && lt < tR,
    totalChars = LINES.slice(P0, P0 + REP.length).reduce((a, l) => a + l.cs.length, 0);
  // the paper and head at print time q
  function at(q) {
    let fed = P0;
    while (fed < N && LINES[fed].tF <= q) fed++;
    let col = 0,
      k = 0,
      busy = false;
    if (fed < N) {
      const l = LINES[fed];
      if (!l.cs.length || q < l.tS) col = l.h0;
      else if (q >= l.tE) col = l.dir > 0 ? l.b : l.a;
      else {
        k = Math.floor((q - l.tS) * l.cps);
        col = l.dir > 0 ? Math.min(l.b, l.a + k) : Math.max(l.a, l.b - k);
        busy = true;
      }
    }
    let printed = 0;
    for (let n = P0; n < Math.min(fed + 1, P0 + REP.length); n++) {
      const l = LINES[n];
      printed += n < fed || q >= l.tE ? l.cs.length : busy && n === fed ? l.cs.filter(c => shows(l, c, col)).length : 0;
    }
    return { fed, col, busy, printed };
  }
  // is this character on the paper yet, with the head at col
  const shows = (l, c, col) => (l.dir > 0 ? c.col < col : c.col >= col);
  const complete = (n, q) => n < P0 || n >= N || q >= LINES[n].tE;

  /* ---- layout (G, L-shape), in design units ----
     Landscape: the paper fills the bottom left corner, its platen on the screen's lower edge, as wide as the paper
     wants at that height; the readouts wrap round it in an L, job, mode, line and column along its top, the
     carriage's speed, ribbon, buffer and paper down its right; 印字出力 fills the opposite (top right) corner,
     giant, struck in the printer's own 16-dot face, with the English and the clock under it; the status sits in
     the L's elbow, under the kanji where the two arms meet. Portrait: the paper across the bottom, full width (its
     dots would shrink with an arm beside it); above it the L turns round the corner's kanji: job to column down
     the left, the status in the elbow under them and the carriage's readouts beside it. */
  // the corner's giant kanji: four in a row or two by two, whichever is bigger in w × (h less the English)
  function kanjiFit(w, h, fixed) {
    const tH = clamp(w * 0.1, 30, 60),
      tx = tH + 44,
      a = Math.min((w - 24) / 4, 180),
      b = Math.min((w - 24) / 2, (h - tx - 14) / 2, 200),
      two = b > a,
      gs = Math.floor(two ? b : a);
    return { gs, two, tH, h: fixed ? h : Math.min(h, gs * (two ? 2 : 1) + tx + 14) };
  }
  // a readout cell: a box with a label tab (wide arms) or a ruled row, label left and value right (narrow ones)
  function cell(r, fr) {
    const [x, y, w, h] = r,
      row = w / h >= 3,
      th = Math.round(clamp(h * 0.24, 18, 30));
    return {
      r,
      fr,
      row,
      th,
      vb: row ? [x + w * 0.42, y + 4, w * 0.58 - 10, h - 8] : [x + 10, y + th + 6, w - 20, h - th - 12],
    };
  }
  function geo(dw, dh, port) {
    const M = 24,
      G = 16,
      BH = 30,
      o = { M, G, BH, port };
    if (!port) {
      const TA = 150,
        ph = dh - 2 * M - TA - G,
        pb = clamp(ph * 0.12, 56, 86),
        want = COLS * 6 * ((ph - BH - 10 - pb) / 200) + 2 * (40 + 10) + 24,
        arm = Math.round(clamp(dw - 2 * M - G - want, 340, dw * 0.44)),
        pw = dw - 2 * M - G - arm,
        ax = M + pw + G,
        kj = kanjiFit(arm, dh * 0.36),
        SH = 168,
        sy = M + kj.h + G + SH + G,
        cw = (pw - 30) / 4;
      o.paper = [M, M + TA + G, pw, ph];
      o.corner = [ax, M, arm, kj.h];
      o.kj = kj;
      o.stat = [ax, M + kj.h + G, arm, SH];
      o.side = [ax, sy, arm, dh - M - sy];
      o.cells = [0, 1, 2, 3].map(i => cell([M + i * (cw + 10), M, cw, TA], true));
      const rh = (o.side[3] - BH - 8) / 4;
      for (let i = 0; i < 4; i++) o.cells.push(cell([ax + 4, sy + BH + 4 + i * rh, arm - 8, rh], false));
    } else {
      const bw = dw - 2 * M,
        TR = Math.round(clamp(dh * 0.4, 430, 720)),
        kw = Math.round(bw * 0.46),
        colW = bw - kw - G,
        SH = Math.round(clamp(TR * 0.3, 130, 200)),
        kh = TR - SH - G,
        rh = (kh - 24) / 4,
        sx = M + colW + G,
        sy = M + kh + G;
      o.corner = [sx, M, kw, kh];
      o.kj = kanjiFit(kw, kh, true);
      o.stat = [M, sy, colW, SH];
      o.side = [sx, sy, kw, SH];
      o.paper = [M, M + TR + G, bw, dh - 2 * M - TR - G];
      o.cells = [0, 1, 2, 3].map(i => cell([M, M + i * (rh + 8), colW, rh], true));
      const cw = (kw - 14) / 2,
        ch = (SH - BH - 12) / 2;
      for (let i = 0; i < 4; i++)
        o.cells.push(cell([sx + 4 + (i % 2) * (cw + 6), sy + BH + 4 + Math.floor(i / 2) * ch, cw, ch], false));
    }
    return o;
  }
  // the paper's geometry in device pixels, as the whole screen has it (d: device pixels per CSS pixel there); in a
  // close-up (the canvas holds part of the screen, magnified) that same paper through the root transform, so the
  // lines don't move or change pitch as the view comes nearer
  function paperGeo(g, sp, d) {
    const [ax, ay, aw, ah] = g.paper,
      pb = clamp(ah * 0.12, 56, 86), // the platen band
      wh = ah - g.BH - 10 - pb, // the paper window
      tw = clamp(aw * 0.05, 22, 40), // tractor strips
      tp = 10, // text pad either side
      p = Math.min((aw - 24 - 2 * tw - 2 * tp) / (COLS * 6), wh / (20 * 10)),
      k = sp.s * d,
      dv = (x, y) => [(sp.ox + x * sp.s) * d, (sp.oy + y * sp.s) * d];
    // whole device pixels per dot where the dots are big enough, rounded down when rounding up would not fit
    let P = p * k;
    if (P >= 2) P = Math.round(P) * COLS * 6 + 2 * (tw + tp) * k > (aw - 12) * k ? Math.floor(P) : Math.round(P);
    const LH = Math.max(4, Math.round(10 * P)),
      twD = Math.round(tw * k),
      tpD = Math.round(tp * k),
      pwD = Math.round(COLS * 6 * P) + 2 * (twD + tpD),
      [wx0, wy0] = dv(ax, ay + g.BH + 10),
      [, wy1] = dv(ax, ay + g.BH + 10 + wh),
      awD = aw * k,
      x0 = Math.round(wx0 + (awD - pwD) / 2),
      top = Math.round(wy0),
      yPL = Math.round(wy1) - LH, // the print line's slot
      V = Math.ceil((yPL - top) / LH) + 1,
      pbD = pb * sp.s * d,
      pg = { P, LH, twD, tpD, pwD, x0, top, yPL, V, R: V + 3, tx: x0 + twD + tpD, pb, pbD, ring: true, atl: true };
    /* In a close-up the paper ring, the whole window at the paper's full width, and the glyph atlas would outgrow
       the canvas: the lines on it (j0 … j1 above the print line) are struck straight onto it every frame instead,
       from the atlas while that is no larger than the canvas (and 2 CHIP a side), dot by dot past that, when only a
       few characters are in view. */
    if (zoomed()) {
      const f = VM[0] / d,
        cw = X.canvas.width,
        ch = X.canvas.height;
      for (const q of ['P', 'LH', 'twD', 'tpD', 'pwD', 'pbD']) pg[q] *= f;
      for (const q of ['x0', 'tx']) pg[q] = pg[q] * f + VM[4];
      for (const q of ['top', 'yPL']) pg[q] = pg[q] * f + VM[5];
      const ya = Math.max(pg.top, 0),
        yb = Math.min(pg.yPL + pg.LH, ch),
        aw2 = 16 * (Math.ceil(12 * pg.P) + 1),
        ah2 = 12 * (Math.ceil(10 * pg.P) + 1);
      pg.ring = false;
      pg.atl = aw2 * ah2 <= cw * ch && Math.max(aw2, ah2) <= 2 * CHIP;
      pg.j0 = Math.max(0, Math.floor((pg.yPL - yb) / pg.LH));
      pg.j1 = Math.min(V, Math.ceil((pg.yPL + pg.LH - ya) / pg.LH));
    }
    return pg;
  }
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh, pg, sp) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    corner(g);
    // the paper panel: its bar, the platen band with the rail and the tear bar
    bar(g.paper, `PRINTER OUTPUT // JOB ${jobS}`, '出力用紙', g.BH);
    const [ax, ay, aw, ah] = g.paper,
      py = ay + ah - pg.pb;
    FR(ax + 3, py, aw - 6, pg.pb - 3, A('a', 0.1));
    X.strokeStyle = A('a');
    X.lineWidth = 3;
    L(ax + 3, py, ax + aw - 3, py);
    // the tear bar: a serrated edge just under the print line
    X.fillStyle = A('a');
    X.beginPath();
    for (let x = ax + 6; x < ax + aw - 10; x += 10) {
      X.moveTo(x, py);
      X.lineTo(x + 5, py - 5);
      X.lineTo(x + 10, py);
    }
    X.fill();
    // the rail the head rides
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 2;
    const ry = py + pg.pb * 0.62;
    L(ax + 14, ry, ax + aw - 14, ry);
    L(ax + 14, ry + 6, ax + aw - 14, ry + 6);
    const pf = Math.min(13, pg.pb * 0.2);
    T('PLATEN', ax + 14, py + pg.pb - 8, FB(pf, 800), A('a', 0.7), 'left', 'alphabetic');
    TS('紙送り', ax + aw - 14, py + pg.pb - 8, FM(pf), A('a', 0.7), 0.3, 'right', 'alphabetic');
    // the window's frame (the paper itself is copied over it every frame)
    const x0 = ((pg.x0 - VM[4]) / VM[0] - sp.ox) / sp.s,
      pw = pg.pwD / VM[0] / sp.s;
    X.strokeStyle = A('a', 0.45);
    X.lineWidth = 1.5;
    L(x0 - 4, ay + g.BH + 6, x0 - 4, py);
    L(x0 + pw + 4, ay + g.BH + 6, x0 + pw + 4, py);
    // the readouts: the carriage arm's bar and frame, every cell's label, the job and mode (fixed)
    bar(g.side, 'PRINTER STATUS // CARRIAGE', '印字状態', g.BH);
    g.cells.forEach((_, i) => cellStatic(g, i));
  }
  // the corner: 印字出力 as the printer would strike it, emphasized (each dot struck twice, half a dot apart), over
  // a faint unlit matrix; TELEPRINTER and the clock under it, the device line at the foot
  function corner(g) {
    const [x, y, w, h] = g.corner,
      { gs, two, tH } = g.kj,
      pd = gs / 16,
      r = pd * 0.44,
      nc = two ? 2 : 4,
      gx = x + (w - nc * gs - pd * 0.5) / 2,
      gy = y + 6,
      at = c => [gx + (c % nc) * gs, gy + Math.floor(c / nc) * gs],
      dot = (cx, cy) => {
        X.moveTo(cx + r, cy);
        X.arc(cx, cy, r, 0, Math.PI * 2);
      };
    X.fillStyle = A('a', 0.1);
    X.beginPath();
    for (let c = 0; c < 4; c++) {
      const [ox, oy] = at(c);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) dot(ox + (i + 0.5) * pd, oy + (j + 0.5) * pd);
    }
    X.fill();
    X.fillStyle = A('a');
    X.beginPath();
    [...'印字出力'].forEach((ch, c) => {
      const [ox, oy] = at(c);
      for (const [i, j] of kanjiBits(ch)) {
        dot(ox + (i + 0.5) * pd, oy + (j + 0.5) * pd);
        dot(ox + (i + 1) * pd, oy + (j + 0.5) * pd);
      }
    });
    X.fill();
    const ty = gy + gs * (two ? 2 : 1) + 8,
      ch = Math.min(tH * 0.66, (w * 0.4) / 4.75),
      e = 'TELEPRINTER',
      sub = `MAGI CENTRAL // OUTPUT DEVICE ${lp} // 9-PIN DOT MATRIX // ${COLS} COL`;
    g.clk = [x + w - ch * 4.75 - 8, ty + (tH - ch) / 2, ch * 4.75 + 8, ch];
    T(e, x + 6, ty + tH * 0.55, fB(e, w - g.clk[2] - 30, tH, 900, 0.8), A('a'), 'left', 'middle', 0.8);
    FR(x + 6, ty + tH + 6, w - 12, 2, A('a', 0.6));
    T(sub, x + 6, ty + tH + 28, fC(sub, w - 12, 16), A('a', 0.85), 'left', 'alphabetic');
  }
  function clockDraw(g, sec) {
    const [x, y, w, h] = g.clk;
    FR(x, y - 2, w, h + 4, '#000');
    seven(hms(sec), x + w, y, h, A('w'), 'rgba(0,0,0,0)', 'right');
  }
  const SL = [
    ['JOB', '作業番号'],
    ['MODE', '印字方式'],
    ['LINE', '行'],
    ['COLUMN', '桁位置'],
    ['SPEED', '速度'],
    ['RIBBON', 'リボン'],
    ['BUFFER', '記憶'],
    ['PAPER', '用紙'],
  ];
  const vfMemo = new Map();
  // a value font fitted to a value box for the template s
  function vfont(vb, s) {
    const [, , w, h] = vb,
      k = `${w}|${h}|${s}|${E.id}|${fontKey()}`;
    if (!vfMemo.has(k))
      vfMemo.set(
        k,
        FB(
          Math.min(
            h * 0.58,
            fit(s, z => FB(z, 900), w, 99, 0.86)
          ),
          900
        )
      );
    return vfMemo.get(k);
  }
  function cellStatic(g, i) {
    const c = g.cells[i],
      [x, y, w, h] = c.r,
      [en, jp] = SL[i];
    if (c.fr) SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.55), 1.5);
    else {
      X.strokeStyle = A('a', 0.22);
      X.lineWidth = 1;
      L(x + 4, y + h - 0.5, x + w - 4, y + h - 0.5);
    }
    if (c.row) {
      const f = Math.min(h * 0.36, 18);
      T(en, x + 8, y + h * 0.42, fB(en, w * 0.38, f), A('a'), 'left', 'middle', 0.9);
      TS(jp, x + 8, y + h * 0.42 + f * 1.05, FM(f * 0.72), A('a', 0.75), 0.3, 'left', 'middle');
    } else {
      // the label tab: solid, the English and the Japanese in black
      const th = c.th,
        ef = fB(en, w * 0.5, th * 0.64),
        ew = MW(en, ef),
        jf = fM(jp, Math.max(10, w - ew - 44), th * 0.62),
        tw = Math.min(w, ew + MW(jp, jf) + 28);
      FR(x, y, tw, th, A('a'));
      T(en, x + 8, y + th * 0.56, ef, '#000', 'left', 'middle');
      TS(jp, x + 16 + ew, y + th * 0.56, jf, '#000', 0.4, 'left', 'middle');
    }
    const [vx, vy, vw, vh] = c.vb;
    if (i === 0) T(`J-${jobS}`, vx + vw, vy + vh / 2, vfont(c.vb, 'J-0000-A0'), A('w'), 'right', 'middle', 0.86);
    if (i === 1)
      T('DRAFT // BI-DIR', vx + vw, vy + vh / 2, vfont(c.vb, 'DRAFT // BI-DIR'), A('w'), 'right', 'middle', 0.86);
  }
  // a readout's value, redrawn on change
  function cellVal(g, i, v) {
    const vb = g.cells[i].vb,
      [vx, vy, vw, vh] = vb,
      cy = vy + vh / 2,
      rx = vx + vw;
    FR(vx - 2, vy - 1, vw + 4, vh + 2, '#000');
    if (i === 2) T(v, rx, cy, vfont(vb, '000/000'), A('w'), 'right', 'middle', 0.86);
    else if (i === 3 || i === 4) {
      const sh = Math.min(vh * 0.64, vw / 2.6);
      seven(v, rx, cy - sh / 2, sh, A(v === '000' ? 'a' : 'w', v === '000' ? 0.5 : 1), A('w', 0.06), 'right');
    } else if (i === 6) {
      const nseg = 16,
        sw = vw / nseg,
        bh = Math.min(vh * 0.44, 30),
        lit = Math.round(v * nseg);
      for (let s = 0; s < nseg; s++) {
        const sx = vx + s * sw;
        if (s < lit) FR(sx + 1, cy - bh / 2, sw - 2, bh, A('a'));
        else SR(sx + 1.5, cy - bh / 2 + 0.5, sw - 3, bh - 1, A('a', 0.3), 1);
      }
    } else {
      // RIBBON and PAPER: a chip
      const bh = Math.min(vh * 0.6, 44),
        bw = Math.min(vw, bh * 3.4),
        k = i === 5 ? (v === 'RED' ? 'r' : 'w') : v === 'JAM' ? 'r' : v === 'TEAR' ? 'g' : 'a',
        solid = i === 5 || v !== 'OK',
        f = FB(
          Math.min(
            bh * 0.62,
            fit('BLACK', z => FB(z, 900), bw * 0.8, 99, 0.86)
          ),
          900
        );
      if (solid) FR(rx - bw, cy - bh / 2, bw, bh, A(k));
      else SR(rx - bw + 1, cy - bh / 2 + 1, bw - 2, bh - 2, A(k), 2);
      T(v, rx - bw / 2, cy + 1, f, solid ? '#000' : A(k), 'center', 'middle', 0.86);
    }
  }
  // the status in the elbow: STATUS 出力状況 down a solid tab; the state large in Japanese with the English under
  // it, the chevrons marching beneath; the lamp, and the state's tag where it differs from the Japanese. A jam
  // swaps red ↔ black at 2.5 a second; the ending swaps green solid ↔ outline for 1.2 s, then holds solid.
  function bandState(lt, af, q) {
    if (lt >= tAll) return { mode: 'fin', inv: lt - tAll > 1.2 || flip(lt - tAll, 5), k: 'g' };
    if (jammed(lt)) return { mode: 'jam', inv: flip(lt - tJ, 5), k: 'r' };
    if (jam && lt >= tR && lt < tR + 0.9) return { mode: 'resume', inv: false, k: 'b', ch: Math.floor(af / 2) };
    if (q >= LINES[P0 + REP.length - 1].tF) return { mode: 'ff', inv: false, k: 'a', ch: Math.floor(af / 2) };
    return { mode: q < LINES[P0].tS ? 'wait' : 'print', inv: false, k: 'a', ch: Math.floor(af / 2) };
  }
  const SM = {
    wait: ['受信中', 'RECEIVING DATA', '待機中'],
    print: ['印字中', `PRINTING REPORT // J-${jobS}`, '印字中'],
    resume: ['印字再開', 'FEED RESTORED // RESUMING', '印字中'],
    ff: ['改頁', 'FORM FEED // TEAR OFF', '印字中'],
    jam: ['紙詰まり', `PAPER JAM // ${lp} // FEED ERROR`, '紙詰まり'],
    fin: ['出力終了', 'END OF REPORT', '出力終了'],
  };
  const fitMemo = new Map(),
    fitK = (s, ff, w, h, sx) => {
      const key = `${s}|${w}|${h}|${sx}|${E.id}|${fontKey()}`;
      if (!fitMemo.has(key)) fitMemo.set(key, fit(s, ff, w, h, sx));
      return fitMemo.get(key);
    };
  const statGeo = g => {
    const [x, y, w, h] = g.stat,
      lw = Math.round(Math.min(w * 0.24, 150));
    return { x, y, w, h, lw, px: x + lw + 26, pw: w - lw - 44 };
  };
  function statusDraw(g, b, lamp) {
    const { x, y, w, h, lw, px, pw } = statGeo(g),
      k = b.k,
      c = b.inv ? '#000' : A(k),
      tc = b.inv ? A(k) : '#000',
      [mj, me, tag] = SM[b.mode],
      chev = b.mode !== 'jam' && b.mode !== 'fin';
    FR(x - 2, y - 2, w + 4, h + 4, b.inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 8, y + 8, w - 16, h - 16, c, 2);
    FR(x + 8, y + 8, lw, h - 16, c);
    TI('STATUS', x + 8 + lw / 2, y + h * 0.4, fB('STATUS', lw * 0.8, h * 0.17), tc, 'center', 'middle');
    TI('出力状況', x + 8 + lw / 2, y + h * 0.63, fM('出力状況', lw * 0.8, h * 0.16), tc, 'center', 'middle', 1, 0.6);
    const ls = Math.round(h * 0.11),
      lx = x + w - 20 - ls,
      ly = y + 20;
    if (lamp) FR(lx, ly, ls, ls, c);
    else SR(lx + 1, ly + 1, ls - 2, ls - 2, c, 1.5);
    if (tag !== mj) TI(tag, lx - 8, ly + ls / 2, fM(tag, pw * 0.3, ls * 1.4), c, 'right', 'middle', 1, 0.5);
    const jy = y + h * (chev ? 0.34 : 0.38),
      jf = FM(fitK(mj, z => FM(z), pw * 0.62, h * (chev ? 0.3 : 0.36), 1)),
      ef = fitK(me, z => FB(z, 900), pw, h * (chev ? 0.17 : 0.2), 0.86);
    TI(mj, px, jy, jf, c, 'left', 'middle', 1, 1);
    TI(me, px, y + h * (chev ? 0.6 : 0.7), FB(ef, 900), c, 'left', 'middle', 0.86);
  }
  // the chevrons under the words, marching on twos (redrawn on their own)
  function statusChev(g, b, ph) {
    const { y, h, px, pw } = statGeo(g),
      cy = y + h * 0.71,
      ch = h * 0.14;
    FR(px - 2, cy - 2, pw + 4, ch + 4, '#000');
    chevrons(px, cy, pw, ch, A(b.k, 0.85), ph * 6, 1);
  }

  /* ---------- the paper ring ---------- */
  const ring = { c: null, k: '', slot: [] };
  // a slot: the paper for line n (band, tractor strips and holes, a perforation under a page's last line) and,
  // when it is complete, its text, from g's x 0 at y (into the ring, or straight onto the canvas in a close-up)
  function paintSlot(g, pg, n, done, y) {
    const w = pg.pwD,
      LH = pg.LH,
      pi = (((n - P0) % PL) + PL) % PL;
    g.fillStyle = Math.floor(pi / 3) % 2 ? A('a', 0.06) : A('g', 0.12);
    g.fillRect(0, y, w, LH);
    g.fillStyle = A('a', 0.05);
    g.fillRect(0, y, pg.twD, LH);
    g.fillRect(w - pg.twD, y, pg.twD, LH);
    // the strips' perforations, dotted
    g.fillStyle = A('a', 0.35);
    const dd = Math.max(1, Math.round(LH / 10));
    for (let q = 0; q < LH; q += dd * 3) {
      g.fillRect(pg.twD - dd, y + q, dd, dd);
      g.fillRect(w - pg.twD, y + q, dd, dd);
    }
    // tractor holes, one every other line
    if (n % 2 === 0) {
      const hr = Math.min(pg.twD * 0.26, LH * 0.34);
      g.fillStyle = '#000';
      g.strokeStyle = A('a', 0.55);
      g.lineWidth = Math.max(1, LH / 22);
      for (const hx of [pg.twD / 2, w - pg.twD / 2]) {
        g.beginPath();
        g.arc(hx, y + LH / 2, hr, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    // the tear perforation under a page's last line
    if (pi === PL - 1) {
      g.fillStyle = A('w', 0.7);
      const dl = Math.max(2, Math.round(LH / 4)),
        th = Math.max(1, Math.round(LH / 14));
      for (let x = 0; x < w; x += dl * 2) g.fillRect(x, y + LH - th, dl, th);
    }
    if (done && n >= 0 && n < LINES.length) setLine(g, pg, LINES[n], 0, y, null);
  }
  // set a line's characters (all, or those the head has passed) from the atlas (or dot by dot: paperGeo) at device
  // x0, y; those off g's canvas (a close-up holds part of the line) are skipped
  function setLine(g, pg, l, x0, y, col) {
    if (!l.cs.length) return;
    const ink = A(l.ink === 'r' ? 'r' : 'w'),
      a = pg.atl ? atlas(pg.P, ink) : null,
      cw = 6 * pg.P,
      tx = x0 + pg.twD + pg.tpD,
      sw = Math.ceil(12 * pg.P) + 1,
      lo = -g.getTransform().e,
      hi = lo + g.canvas.width;
    if (!a) g.fillStyle = ink;
    for (const c of l.cs) {
      if (col != null && !shows(l, c, col)) continue;
      const x = Math.round(tx + c.col * cw);
      if (x + sw < lo || x > hi) continue;
      if (!a) {
        strike(g, c.ch, l.x2, pg.P, x, y);
        continue;
      }
      const i = glyph(a, c.ch, l.x2);
      g.drawImage(a.cv, (i % 16) * a.sw, Math.floor(i / 16) * a.sh, a.sw, a.sh, x, y, a.sw, a.sh);
    }
  }
  function paper(pg, q, s, lt) {
    const fed = s.fed;
    if (pg.ring) {
      const key = `${pg.pwD}|${pg.LH}|${pg.R}|${E.id}`;
      if (!ring.c) ring.c = document.createElement('canvas');
      if (ring.k !== key) {
        ring.c.width = pg.pwD;
        ring.c.height = pg.R * pg.LH;
        ring.k = key;
        ring.slot = [];
      }
      for (let n = fed - pg.V; n <= fed; n++) {
        const r = ((n % pg.R) + pg.R) % pg.R,
          done = n < fed && complete(n, q),
          sk = `${n}|${done}`;
        if (ring.slot[r] !== sk) {
          const g = ring.c.getContext('2d');
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, r * pg.LH, pg.pwD, pg.LH);
          paintSlot(g, pg, n, done, r * pg.LH);
          ring.slot[r] = sk;
        }
      }
    }
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.beginPath();
    X.rect(pg.x0, pg.top, pg.pwD, pg.yPL + pg.LH - pg.top);
    X.clip();
    if (pg.ring) {
      // copy the visible slots: line n sits at yPL - (fed - n) LH
      let n = fed - pg.V;
      while (n <= fed) {
        const r = ((n % pg.R) + pg.R) % pg.R,
          k = Math.min(fed - n + 1, pg.R - r);
        X.drawImage(ring.c, 0, r * pg.LH, pg.pwD, k * pg.LH, pg.x0, pg.yPL - (fed - n) * pg.LH, pg.pwD, k * pg.LH);
        n += k;
      }
    } else {
      // a close-up: the lines on the canvas, struck onto it
      X.setTransform(1, 0, 0, 1, pg.x0, 0);
      for (let n = fed - pg.j1; n <= fed - pg.j0; n++)
        paintSlot(X, pg, n, n < fed && complete(n, q), pg.yPL - (fed - n) * pg.LH);
      X.setTransform(1, 0, 0, 1, 0, 0);
    }
    // the line under the head
    if (fed < N) {
      const l = LINES[fed];
      if (q >= l.tE) setLine(X, pg, l, pg.x0, pg.yPL, null);
      else if (s.busy || jammed(lt)) setLine(X, pg, l, pg.x0, pg.yPL, s.col);
    }
    X.restore();
  }
  // the print head on its carriage: rides the rail, its nose at the print line
  function headLive(pg, s, lt) {
    const cx = pg.tx + s.col * 6 * pg.P,
      hw = 6 * pg.P * 4.2,
      top = pg.yPL + pg.LH,
      k = jammed(lt) ? 'r' : 'a',
      bh = Math.round(pg.pbD * 0.7),
      rb = Math.max(1, Math.round(pg.LH * 0.08));
    X.save();
    X.setTransform(1, 0, 0, 1, 0, 0);
    // the ribbon: a strip across the print line's foot
    X.fillStyle = A(k, 0.55);
    X.fillRect(pg.x0, top - rb, pg.pwD, rb);
    // the carriage body, the nose with its pins, the cable slots
    X.fillStyle = A(k);
    X.fillRect(Math.round(cx - hw / 2), top + 2, Math.round(hw), bh);
    X.fillRect(
      Math.round(cx - hw * 0.16),
      Math.round(top - pg.LH * 0.55),
      Math.round(hw * 0.32),
      Math.round(pg.LH * 0.55) + 3
    );
    X.fillStyle = '#000';
    X.fillRect(
      Math.round(cx - hw * 0.07),
      Math.round(top - pg.LH * 0.45),
      Math.max(1, Math.round(hw * 0.14)),
      Math.round(pg.LH * 0.4)
    );
    X.fillRect(
      Math.round(cx - hw * 0.38),
      Math.round(top + 2 + bh * 0.3),
      Math.round(hw * 0.76),
      Math.max(1, Math.round(bh * 0.14))
    );
    X.fillRect(
      Math.round(cx - hw * 0.38),
      Math.round(top + 2 + bh * 0.58),
      Math.round(hw * 0.76),
      Math.max(1, Math.round(bh * 0.14))
    );
    X.restore();
  }

  /* ---------- sound: the printer itself, mechanical only (owner, 2026-12-11) ---------- */
  // a line from print time q0 on: the pins fire over its words, the head travels from where it is to the line's
  // end (panned along the rail), the carriage knocks
  const panOf = col => (col / COLS - 0.5) * 0.8;
  function printSound(l, q0, col0) {
    const tau0 = Math.max(0, q0 - l.tS),
      d = Math.max(0.03, l.tE - l.tS - tau0),
      span = [];
    for (const c of l.cs) {
      const a = (l.dir > 0 ? c.col - l.a : l.b - c.col - c.w) / l.cps - tau0,
        b = a + c.w / l.cps;
      if (b > 0) span.push([Math.max(0, a), b]);
    }
    span.sort((x, y) => x[0] - y[0]);
    const runs = [];
    for (const r of span) {
      const last = runs[runs.length - 1];
      if (last && r[0] - last[1] < 0.3 / l.cps) last[1] = Math.max(last[1], r[1]);
      else runs.push(r);
    }
    sfx('printLine', d, l.cps, runs, panOf(col0), panOf(l.dir > 0 ? l.b : l.a));
  }

  /* ---------- layers ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null, pg: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tAll + 2.3,
    draw(lt) {
      const q = quant(pt(lt), 12),
        s = at(q),
        af = Math.floor(lt * 24);
      // the head homes; each line (and the rest of it after a jam) is printed; the platen feeds a line after
      // each; the form feed runs the page up; a jam stalls the carriage and rings the bell
      once('in', true, () => sfx('headHome'));
      if (s.busy && !jammed(lt))
        once('p' + s.fed + (lt >= tR ? 'r' : ''), true, () => printSound(LINES[s.fed], pt(lt), s.col));
      if (s.fed < P0 + REP.length && q >= LINES[s.fed].tE && !jammed(lt))
        once('f' + s.fed, true, () => sfx('lineFeed'));
      once('ff', q >= LINES[P0 + REP.length - 1].tF, () => sfx('formFeed'));
      if (jam) {
        once('jam', lt >= tJ, () => sfx('printJam'));
        once('res', lt >= tR, () => sfx('printOnline'));
      }
      once('all', lt >= tAll, () => sfx('printOnline'));

      const c = X.canvas,
        d = c.width / W, // device px per CSS px on the whole screen (the paper's geometry is set there: paperGeo)
        size = `${c.width}x${c.height}/${viewKey()}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const sp = space();
          if (board.k !== size) {
            const g = (board.g = geo(sp.dw, sp.dh, sp.port)),
              pg = (board.pg = paperGeo(g, sp, d));
            drawStatic(g, sp.dw, sp.dh, pg, sp);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            fin = lt >= tAll,
            line = Math.min(REP.length, Math.max(1, s.fed - P0 + 1)),
            l = LINES[Math.min(s.fed, N - 1)],
            jm = jammed(lt);
          dirty('r2', line, () => cellVal(g, 2, `${pad(line, 3)}/${pad(REP.length, 3)}`));
          dirty('r3', s.col, () => cellVal(g, 3, pad(Math.round(s.col), 3)));
          const cps = s.busy && !jm ? String(Math.round(l.cps)).padStart(3, '0') : '000';
          dirty('r4', cps, () => cellVal(g, 4, cps));
          const ink = s.fed < P0 + REP.length && l.ink === 'r' ? 'RED' : 'BLACK';
          dirty('r5', ink, () => cellVal(g, 5, ink));
          const buf = 1 - s.printed / totalChars;
          dirty('r6', Math.round(buf * 16), () => cellVal(g, 6, buf));
          const pp = jm ? 'JAM' : fin ? 'TEAR' : s.fed >= P0 + REP.length ? 'FEED' : 'OK';
          dirty('r7', pp, () => cellVal(g, 7, pp));
          const b = bandState(lt, af, q),
            lamp = b.mode === 'fin' || flip(lt, 3),
            sec = tod + Math.floor(af / 24);
          dirty('clk', sec, () => clockDraw(g, sec));
          dirty('band', `${b.mode}|${b.inv}|${lamp}`, () => {
            statusDraw(g, b, lamp);
            board.ck.chev = '';
          });
          if (b.mode !== 'jam' && b.mode !== 'fin') dirty('chev', `${b.mode}|${b.ch}`, () => statusChev(g, b, b.ch));
          board.af = af;
          X.restore();
        });
      putLayer(board.c);
      paper(board.pg, q, s, lt);
      headLive(board.pg, s, lt);
    },
  });
});
