import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { CJK, FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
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

const AF = 1 / 24,
  qa = t => Math.round(t * 24) * AF, // a time on the anime-frame grid
  NC = 16, // key length = columns
  NR = 4,
  TRY = 8 * AF, // a column's trial run before it locks
  hex = v => (v & 255).toString(16).toUpperCase().padStart(2, '0'),
  GL = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=?';

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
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

// the intercepted messages (invented, routine), set in four lines of sixteen
const MSG = [
  ['RELIEF CONVOY 12', 'ARRIVES GATE C', 'AT 0430 HOURS', 'CONFIRM RECEIPT'],
  ['POWER RESTORED', 'TO SECTOR 7', 'GRID STABLE', 'END MESSAGE'],
  ['SUPPLY TRAIN 04', 'DELAYED 40 MIN', 'REROUTE VIA', 'LINE 3 // OVER'],
  ['HEAVY RAIN OVER', 'LAKE ASHI AFTER', '1800 // SECURE', 'LOOSE EQUIPMENT'],
  ['INSPECTION TEAM', 'DEPARTS 0615', 'ETA HQ 0900', 'NO REPLY NEEDED'],
  ['SHELTER 22', 'RESUPPLY DONE', 'ALL STAFF', 'ACCOUNTED FOR'],
  ['CABLE REPAIR', 'ON ROUTE 1 DONE', 'TRAFFIC OPEN', 'AT 2200 HOURS'],
  ['CHANGE OF SHIFT', 'MOVED TO 0700', 'CAFETERIA OPEN', 'UNTIL 2300'],
];
const MAGI = [
  ['MELCHIOR·1', 'メルキオール'],
  ['BALTHASAR·2', 'バルタザール'],
  ['CASPER·3', 'カスパー'],
];

/* Decryption (暗号解読). Not in the reference videos: an original screen in the monitors' vocabulary, the MAGI
   breaking an intercepted transmission. Laid out as tall columns across the width, each under a solid head (the
   owner's 2026-12-11 request to vary the boards' layouts), with the title small in the top-left corner:
   - the ciphertext: 64 bytes as four lines of sixteen running down the column, the key's sixteen bytes beside them
     (a repeating key, so each key byte found resolves a whole row), each cell's hex beside or over the character it
     decodes to;
   - the frequency analysis: 32 bins as bars down the column, the counters (attempt, key length, columns, trials)
     under it;
   - one column for each of the three MAGI, searching its third of the key space: state word, % and a tall bar;
   - the candidate keys scrolling past on twos;
   - the status in a column of its own: the attempt counter and clock, the state as stacked kanji with the English
     turned to run up beside it, chevrons running down it.
   A phone held upright gets two rows of columns (ciphertext, frequency, status over the MAGI and candidates).
   The arc: the bytes come in (four a frame), the histogram builds and fixes the key length, then the search runs:
   row after row (in the order the key bytes are found, not top to bottom) cycles through glyphs on twos and locks
   into plain text with one white cel. In about two showings in five (?v=retry|clean pins it) MAGI tries a full key
   early: the remaining rows decode to red garbage, KEY REJECTED swaps the status column red ↔ black at 2.5 a second
   and turns the MAGI heads red, the garbage clears and the search runs again (ATTEMPT 02). It ends on 解読完了 /
   DECRYPTED with the message in green and every head green: an ordinary, harmless message (a convoy time, a
   repaired cable).
   Cost: one board layer holds the frames and labels (drawn once a size) and every changing part, each drawn into it
   again only when what it shows changes (at most once an anime frame); a frame is one copy of the board. */
EV('cipher', { tv: 1.1, eoe: 1.4, rb: 1.1 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    retry = pin === 'retry' || (pin !== 'clean' && chance(0.4)),
    msg = pick(MSG).map(s => s.padEnd(NC, ' ')),
    key = Array.from({ length: NC }, () => ri(0, 255)),
    ct = msg.map((s, r) => [...s].map((ch, c) => (ch.charCodeAt(0) + key[c] + r * 41) & 255)),
    src = pick(['UNKNOWN', 'UNIDENTIFIED', 'NOT REGISTERED']),
    fq = rr(3.1, 9.9).toFixed(2),
    clk0 = ri(2, 50) * 60 + ri(0, 59),
    tRx = qa(0.9), // received; frequency analysis
    tKL = qa(rr(1.3, 1.45)), // the key length is fixed
    tS0 = qa(rr(1.7, 1.9)), // the search begins
    ord = shuffle([...Array(NC).keys()]),
    col = Array.from({ length: NC }, () => ({})),
    hist = Array.from({ length: 32 }, (_, i) => 0.12 + 0.5 * hash(i * 3.7 + key[0]) ** 2),
    pk = shuffle([...Array(32).keys()]).slice(0, 3),
    fin = [rr(0.55, 0.9), rr(0.55, 0.9), rr(0.55, 0.9)];
  pk.forEach((b, i) => (hist[b] = 0.86 + i * 0.05));
  let tA = 0,
    tB = 0,
    tC = 0,
    tEnd,
    m = NC;
  if (!retry) {
    const gap = rr(0.4, 0.44);
    ord.forEach((c, k) => {
      col[c].tTry = qa(tS0 + k * gap);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = k;
    });
    tEnd = qa(Math.max(...col.map(q => q.tOk)) + 0.25);
  } else {
    // the first attempt: some columns found, then a full key guessed for the rest, and rejected
    m = ri(8, 10);
    const gap = rr(0.3, 0.34);
    ord.slice(0, m).forEach((c, k) => {
      col[c].tTry = qa(tS0 + k * gap);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = k;
    });
    tA = qa(Math.max(...ord.slice(0, m).map(c => col[c].tOk)) + 0.2); // verifying the guessed key
    tB = qa(tA + 0.5); // rejected: garbage in red
    tC = qa(tB + 1.4); // cleared; searching again
    ord.slice(m).forEach((c, k) => {
      col[c].bad = true;
      col[c].tTry = qa(tC + 0.25 + k * 0.36);
      col[c].tOk = col[c].tTry + TRY;
      col[c].k = m + k;
    });
    tEnd = qa(Math.max(...col.map(q => q.tOk)) + 0.25);
  }
  // seconds spent searching by lt (the search stops while a guessed key is checked)
  const sTime = lt =>
      retry ? clamp(lt, tS0, tA) - tS0 + Math.max(0, clamp(lt, tC, tEnd) - tC) : clamp(lt, tS0, tEnd) - tS0,
    sTot = sTime(1e9),
    jc = lt => Math.floor(sTime(lt) * 12), // candidate keys tried (one a drawing)
    match = new Map(ord.map(c => [jc(col[c].tOk - AF / 2), c])),
    finder = ord[NC - 1] % 3;

  // ---- states at time lt ----
  function colState(c, lt) {
    const q = col[c];
    if (q.bad && lt >= tA && lt < tC) return lt < tB ? 'try' : 'bad';
    if (lt < q.tTry) return 'wait';
    if (lt < q.tOk) return 'try';
    if (lt < q.tOk + AF) return 'flash';
    return 'ok';
  }
  const glyph = (r, c, a2) => GL[Math.floor(hash(a2 * 7.1 + r * 3.3 + c * 1.7) * GL.length)];
  function magiState(i, lt) {
    const q = quant(lt, 12),
      p = fin[i] * (sTime(q) / sTot) ** 0.9;
    if (lt >= tEnd) return { p, w: i === finder ? 'FOUND' : 'AGREE', k: 'g', solid: i === finder };
    if (retry && lt >= tB && lt < tC) return { p, w: 'REJECT', k: 'r', solid: true };
    if (retry && lt >= tA && lt < tB) return { p, w: 'VERIFY', k: 'a', solid: flip(lt, 6) };
    if (lt < tS0) return { p, w: 'STANDBY', k: 'a', solid: false, dim: true };
    // a MATCH for the system that found the column just locked
    for (const c of ord) {
      const t = col[c].tOk;
      if (lt >= t && lt < t + 8 * AF && col[c].k % 3 === i) return { p, w: 'MATCH', k: 'w', solid: true };
    }
    return { p, w: 'SEARCH', k: 'a', solid: false };
  }
  const clk = t => {
    const s = clk0 + t;
    return `${pad(Math.floor(s / 60) % 60)}:${pad(Math.floor(s) % 60)}.${pad(Math.floor((s % 1) * 24))}`;
  };

  // ---- layout, in design units: the columns, left to right ----
  const COLS = ['ct', 'fq', 'm0', 'm1', 'm2', 'cd', 'st'];
  function geo(dw, dh, port) {
    const M = 24,
      G = 12,
      TT = port ? 84 : 46, // the title, in the top-left corner
      HD = port ? 66 : 60, // the column heads
      lh = port ? 24 : 22,
      y0 = 14 + TT + 14,
      y1 = dh - 18,
      bw = dw - 2 * M,
      cols = {},
      row = (keys, fr, y, h) => {
        const iw = bw - (keys.length - 1) * G;
        let x = M;
        keys.forEach((k, i) => {
          const w = i === keys.length - 1 ? M + bw - x : Math.round(iw * fr[i]);
          cols[k] = [x, y, w, h];
          x += w + G;
        });
      };
    if (!port)
      row(
        COLS,
        dw < 1500 ? [0.29, 0.11, 0.08, 0.08, 0.08, 0.22, 0.14] : [0.3, 0.115, 0.075, 0.075, 0.075, 0.235, 0.125],
        y0,
        y1 - y0
      );
    else {
      // a phone held upright: two rows of columns
      const h1 = Math.round((y1 - y0 - G) * 0.56);
      row(['ct', 'fq', 'st'], [0.6, 0.2, 0.2], y0, h1);
      row(['m0', 'm1', 'm2', 'cd'], [0.15, 0.15, 0.15, 0.55], y0 + h1 + G, y1 - y0 - h1 - G);
    }
    const g = { M, G, TT, HD, lh, port, dw, col: cols };
    // the ciphertext: the row numbers, the key, then the four lines of sixteen running down the column
    const [cx, cy, cw0, ch0] = cols.ct,
      SH = port ? 30 : 26,
      LC = clamp(cw0 * 0.075, 24, 40),
      KC = clamp(cw0 * 0.15, 40, 74),
      kx = cx + 8 + LC,
      gx0 = kx + KC + 6,
      cw = (cx + cw0 - 8 - gx0) / NR,
      sy = cy + HD + 6,
      ry0 = sy + SH,
      rh = (cy + ch0 - 6 - ry0) / NC,
      side = cw / rh > 1.5; // wide cells: the hex beside the character, not over it
    Object.assign(g, {
      SH,
      LC,
      KC,
      kx,
      gx0,
      cw,
      sy,
      ry0,
      rh,
      side,
      cell: (r, c) => [gx0 + r * cw, ry0 + c * rh, cw, rh],
      hf: FT(side ? Math.min(rh * 0.42, cw * 0.2, 15) : Math.min(cw * 0.3, rh * 0.2, 16)),
      chf: FB(side ? Math.min(rh * 0.74, cw * 0.42) : Math.min(rh * 0.5, cw * 0.72), 900),
      kf: FB(Math.min(KC * 0.34, rh * 0.52, 18), 900),
      lf: FT(Math.min(15, lh * 0.66)),
    });
    // the frequency column: the 32 bins down it, the counters under them
    const [fx, fy, fw, fh] = cols.fq,
      SA = Math.round(clamp((fh - HD) * 0.3, 110, 230)),
      ht = fy + HD + 16;
    g.hg = { x: fx + 34, y: ht, w: fw - 34 - 10, h: fy + fh - SA - 16 - ht };
    g.sa = [fx + 10, fy + fh - SA, fw - 20, SA - 8];
    g.mg = [0, 1, 2].map(i => magiGeo(g, i));
    g.sg = stGeo(g);
    return g;
  }
  function magiGeo(g, i) {
    const [x, y, w, h] = g.col['m' + i],
      t = y + g.HD + 36, // under the three columns' common caption
      wh = clamp(h * 0.06, 26, 40),
      ph = clamp(h * 0.07, 28, 48),
      py = t + wh + 8,
      sy = py + ph + 10,
      by = sy + 20,
      bb = y + h - 14;
    return { x, y, w, h, wb: [x + 6, t, w - 12, wh], py, ph, sy, bar: [x + w * 0.38, by, w * 0.48, bb - by] };
  }
  function stGeo(g) {
    const [x, y, w, h] = g.col.st,
      t = y + g.HD + 4,
      ah = clamp(h * 0.15, 80, 130),
      by = t + ah + 8,
      big = [x, by, w, y + h - by],
      ix = x + 14,
      iy = by + 14,
      iw = w - 28,
      ih = big[3] - 28,
      sw = clamp(w * 0.15, 14, 30),
      sth = clamp(ih * 0.14, 40, 84);
    return { at: [x, t, w, ah], big, ix, iy, iw, ih, sw, sth, strip: [x + w - 14 - sw, iy, sw, ih] };
  }
  // a column head: solid, black words (a large one over a small one)
  function head(g, id, big, small, k = 'a') {
    const [x, y, w] = g.col[id],
      h = g.HD;
    FR(x, y, w, h, A(k));
    if (CJK.test(big)) TS(big, x + 8, y + h * 0.38, fM(big, w - 16, h * 0.46), '#000', 0.5, 'left', 'middle');
    else T(big, x + 8, y + h * 0.38, fB(big, w - 16, h * 0.38, 900, 0.9), '#000', 'left', 'middle', 0.9);
    if (CJK.test(small)) TS(small, x + 8, y + h * 0.78, fM(small, w - 16, h * 0.24), '#000', 0.3, 'left', 'middle');
    else T(small, x + 8, y + h * 0.78, fB(small, w - 16, h * 0.22, 900, 0.9), '#000', 'left', 'middle', 0.9);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    title(g);
    for (const id of COLS) {
      const [x, y, w, h] = g.col[id];
      SR(x + 1, y + g.HD + 5, w - 2, h - g.HD - 6, A('a', 0.6), 2);
    }
    head(g, 'fq', '頻度解析', 'FREQUENCY ANALYSIS');
    head(g, 'cd', '候補鍵', 'CANDIDATE KEYS');
    ctStatic(g);
    fqStatic(g);
    MAGI.forEach((_, i) => mgStatic(g, i));
    mgCaption(g);
    const [ax, ay, aw, ah] = g.sg.at;
    SR(ax + 1, ay + 1, aw - 2, ah - 2, A('a', 0.6), 2);
  }
  // the title, small in the top-left corner, and a leader rule after it
  function title(g) {
    const x = g.M,
      y = 14,
      h = g.TT,
      j = '暗号解読',
      e = 'DECRYPTION',
      sub = `INTERCEPTED TRANSMISSION // SOURCE ${src} // ${fq}MHz // 64 BYTES // MAGI PRIORITY AAA`;
    let rx, ry;
    if (!g.port) {
      const jf = FM(h * 0.66),
        jw = MW(j, jf),
        ef = FB(h * 0.62, 900),
        ew = MW(e, ef) * 0.8,
        sx = x + jw + 16 + ew + 24,
        sf = fC(sub, g.dw - g.M - sx - 120, h * 0.3);
      TS(j, x, y + h * 0.52, jf, A('a'), 0.8, 'left', 'middle');
      T(e, x + jw + 16, y + h * 0.55, ef, A('a'), 'left', 'middle', 0.8);
      T(sub, sx, y + h * 0.6, sf, A('a', 0.8), 'left', 'middle');
      rx = sx + MW(sub, sf) + 16;
      ry = y + h * 0.6;
    } else {
      const l1 = h * 0.56,
        jf = FM(l1 * 0.86),
        jw = MW(j, jf),
        sf = fC(sub, g.dw - 2 * g.M, (h - l1) * 0.62);
      TS(j, x, y + l1 * 0.5, jf, A('a'), 0.8, 'left', 'middle');
      T(e, x + jw + 14, y + l1 * 0.53, FB(l1 * 0.8, 900), A('a'), 'left', 'middle', 0.8);
      T(sub, x, y + l1 + (h - l1) * 0.55, sf, A('a', 0.8), 'left', 'middle');
      rx = x + jw + 14 + MW(e, FB(l1 * 0.8, 900)) * 0.8 + 16;
      ry = y + l1 * 0.53;
    }
    const re = g.dw - g.M;
    if (re - rx > 30) {
      FR(rx, ry - 1, re - rx, 2, A('a', 0.45));
      for (let tx = re; tx > rx + 8; tx -= 24) FR(tx - 2, ry - 5, 2, 10, A('a', 0.45));
    }
  }
  function ctStatic(g) {
    const [cx, , cw0] = g.col.ct,
      lx = cx + 8,
      sf = FB(Math.min(14, g.SH * 0.5), 900),
      my = g.sy + g.SH / 2 - 2;
    T('No', lx + g.LC / 2, my, sf, A('a', 0.8), 'center', 'middle');
    T('KEY', g.kx + g.KC * 0.38, my, sf, A('a'), 'center', 'middle');
    TS('鍵', g.kx + g.KC * 0.82, my, FM(Math.min(14, g.SH * 0.5)), A('a', 0.8), 0.3, 'center', 'middle');
    for (let r = 0; r < NR; r++)
      T(`+${hex(r * NC)}h`, g.gx0 + (r + 0.5) * g.cw, my, sf, A('a', 0.8), 'center', 'middle');
    const rf = FT(Math.min(14, g.rh * 0.42, g.LC * 0.42));
    for (let c = 0; c < NC; c++)
      T(pad(c + 1), lx + g.LC / 2, g.ry0 + (c + 0.5) * g.rh, rf, A('a', 0.7), 'center', 'middle');
    FR(cx + 6, g.ry0 - 3, cw0 - 12, 1.5, A('a', 0.5));
    X.strokeStyle = A('a', 0.25);
    X.lineWidth = 1;
    X.beginPath();
    for (let r = 0; r <= NR; r++) {
      const x = g.gx0 + r * g.cw;
      X.moveTo(x, g.ry0);
      X.lineTo(x, g.ry0 + g.rh * NC);
    }
    for (let c = 1; c <= NC; c++) {
      X.moveTo(lx, g.ry0 + c * g.rh);
      X.lineTo(g.gx0 + NR * g.cw, g.ry0 + c * g.rh);
    }
    X.stroke();
  }
  function fqStatic(g) {
    const { x, y, w, h } = g.hg;
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(x - 3, y - 4);
    X.lineTo(x - 3, y + h + 4);
    for (let q = 0; q <= 4; q++) {
      X.moveTo(x - 8, y + (h * q) / 4);
      X.lineTo(x - 3, y + (h * q) / 4);
    }
    X.stroke();
    for (let q = 0; q <= 4; q++)
      T(hex(q * 64 - (q === 4 ? 1 : 0)), x - 10, y + (h * q) / 4, FT(11), A('a', 0.7), 'right', 'middle');
    T('BYTE', x + w, y - 8, FT(10), A('a', 0.6), 'right', 'middle');
    // the counters: four rows under a rule
    const [sx, sy, sw] = g.sa;
    FR(sx - 4, sy - 8, sw + 8, 1.5, A('a', 0.5));
    statRows(g).forEach(([rx, ry, rw, rh], i) => {
      T(SL[i], rx, ry + rh * 0.24, FB(Math.min(13, rh * 0.28), 900), A('a', 0.85), 'left', 'middle');
      if (i) FR(rx, ry - 1, rw, 1, A('a', 0.2));
    });
  }
  function statRows(g) {
    const [x, y, w, h] = g.sa,
      rh = h / 4;
    return [0, 1, 2, 3].map(i => [x, y + rh * i, w, rh]);
  }
  const SL = ['ATTEMPT', 'KEY LENGTH', 'KEY BYTES', 'TRIALS'],
    SV = ['00', '00', '00/16', '0.00E+00'];
  // a MAGI column's fixed parts: the scale beside its bar, its share of the key space
  function mgStatic(g, i) {
    const q = g.mg[i],
      [bx, by, , bh] = q.bar;
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 1;
    X.beginPath();
    X.moveTo(bx - 6, by);
    X.lineTo(bx - 6, by + bh);
    for (let p = 0; p <= 10; p++) {
      const yy = by + bh - (bh * p) / 10;
      X.moveTo(bx - (p % 5 ? 10 : 15), yy);
      X.lineTo(bx - 6, yy);
    }
    X.stroke();
    const tf = FT(Math.min(11, q.w * 0.1));
    for (const p of [0, 50, 100]) T(String(p), bx - 17, by + bh - (bh * p) / 100, tf, A('a', 0.7), 'right', 'middle');
    const s = `KEY SPACE ${i + 1}/3`;
    T(s, q.x + q.w / 2, q.sy, fC(s, q.w - 14, 13), A('a', 0.75), 'center', 'middle');
  }
  // the three MAGI columns' common caption, laid across their tops
  function mgCaption(g) {
    const a = g.mg[0],
      c = g.mg[2],
      x = a.x + 5,
      y = a.y + g.HD + 10,
      w = c.x + c.w - 5 - x,
      h = 18,
      en = 'MAGI KEY SEARCH // 2^128',
      jp = '鍵探索',
      jf = fM(jp, w * 0.2, 13),
      jw = MW(jp, jf);
    FR(x, y, w, h, '#000');
    SR(x + 0.75, y + 0.75, w - 1.5, h - 1.5, A('a', 0.8), 1.5);
    T(en, x + 8, y + h * 0.55, fB(en, w - jw - 30, 12, 900, 0.9), A('a'), 'left', 'middle', 0.9);
    TS(jp, x + w - 8, y + h * 0.55, jf, A('a', 0.85), 0.3, 'right', 'middle');
  }

  /* ---------- the changing parts (each into the board, only when it changes) ---------- */
  function cell(g, r, c, shown, st, a2, done) {
    const [x, y, w, h] = g.cell(r, c);
    FR(x + 1, y + 1, w - 2, h - 2, st === 'flash' ? A('w') : '#000');
    if (!shown) return;
    const resolved = st === 'ok' || st === 'flash',
      hx = g.side ? x + w * 0.26 : x + w / 2,
      hy = g.side ? y + h * 0.52 : y + h * 0.2,
      px = g.side ? x + w * 0.68 : x + w / 2,
      py = g.side ? y + h * 0.54 : y + h * 0.62,
      ch = msg[r][c];
    T(hex(ct[r][c]), hx, hy, g.hf, resolved ? A('a', 0.5) : A('a'), 'center', 'middle');
    if (st === 'wait') {
      // not yet known: a small hollow square
      const z = Math.min(w, h) * (g.side ? 0.3 : 0.2);
      SR(px - z / 2, py - z / 2, z, z, A('a', 0.4), 1.5);
    } else if (st === 'try') T(glyph(r, c, a2), px, py, g.chf, A('a'), 'center', 'middle');
    else if (st === 'bad') T(glyph(r, c, 99), px, py, g.chf, A('r'), 'center', 'middle');
    else if (ch === ' ')
      FR(
        px - w * 0.14,
        py + h * (g.side ? 0.22 : 0.14),
        w * 0.28,
        Math.max(2, h * 0.05),
        st === 'flash' ? '#000' : A(done ? 'g' : 'w', 0.5)
      );
    else T(ch, px, py, g.chf, st === 'flash' ? '#000' : A(done ? 'g' : 'w'), 'center', 'middle');
  }
  function keyCell(g, c, st, a2) {
    const x = g.kx,
      y = g.ry0 + c * g.rh,
      w = g.KC,
      h = g.rh;
    FR(x + 1, y + 1, w - 2, h - 2, '#000');
    const k = st === 'ok' || st === 'flash' ? 'g' : st === 'bad' ? 'r' : 'a',
      solid = st === 'flash' || st === 'bad';
    if (solid) FR(x + 3, y + 3, w - 6, h - 6, A(k));
    else SR(x + 4, y + 4, w - 8, h - 8, st === 'wait' ? A('a', 0.4) : A(k), 2);
    const s =
      st === 'wait'
        ? '??'
        : st === 'try'
          ? hex(hash(a2 * 5.3 + c) * 256)
          : st === 'bad'
            ? hex(hash(c * 9.7) * 256)
            : hex(key[c]);
    T(s, x + w / 2, y + h * 0.53, g.kf, solid ? '#000' : st === 'wait' ? A('a', 0.45) : A(k), 'center', 'middle');
  }
  // the histogram: the bins down the column, each bar growing to the right
  function histo(g, lt, a2) {
    const { x, y, w, h } = g.hg,
      p = h / 32,
      grow = clamp(Math.floor((lt - 0.6) * 12) / 10, 0, 1),
      cur = lt >= tS0 && lt < tEnd ? a2 % 32 : -1;
    FR(x - 1, y - 2, w + 3, h + 4, '#000');
    for (let b = 0; b < 32; b++) {
      const v = hist[b] * grow,
        bl = (Math.round(v * 12) / 12) * w;
      if (bl <= 0) continue;
      const peak = grow >= 1 && pk.includes(b) && lt >= tKL;
      FR(x, y + b * p + 1, bl, Math.max(1, p - 2.5), peak ? A('w') : b === cur ? A('b') : A('a', 0.85));
    }
    if (cur >= 0) SR(x - 1, y + cur * p - 0.5, w + 1, p + 1, A('b'), 1.5);
  }
  function stats(g, lt) {
    const J = jc(lt),
      att = retry && lt >= tC ? 2 : 1,
      nok = col.filter((q, c) => {
        const s = colState(c, lt);
        return s === 'ok' || s === 'flash';
      }).length,
      vals = [
        [pad(att), att > 1 ? 'b' : 'w'],
        [lt >= tKL ? '16' : '--', lt >= tKL ? 'w' : 'a'],
        [`${pad(nok)}/${NC}`, nok === NC ? 'g' : 'w'],
        [J ? (J * 1.37e9 + 2.1e10).toExponential(2).toUpperCase() : '0', 'w'],
      ];
    statRows(g).forEach(([x, y, w, h], i) => {
      FR(x, y + h * 0.42, w, h * 0.56, '#000');
      T(vals[i][0], x + w, y + h * 0.7, g.sf[i], A(vals[i][1]), 'right', 'middle');
    });
  }
  // a MAGI column: its state word, its %, its bar of thirty segments filling bottom up
  function magiCol(g, i, s) {
    const q = g.mg[i],
      [wx, wy, ww, wh] = q.wb,
      c = s.dim ? A('a', 0.4) : A(s.k);
    FR(wx - 2, wy - 2, ww + 4, wh + 4, '#000');
    if (s.solid) FR(wx, wy, ww, wh, c);
    else SR(wx + 1, wy + 1, ww - 2, wh - 2, c, 2);
    T(s.w, wx + ww / 2, wy + wh * 0.54, g.wf, s.solid ? '#000' : c, 'center', 'middle', 0.9);
    FR(q.x + 4, q.py, q.w - 8, q.ph, '#000');
    T(
      (s.p * 100).toFixed(1) + '%',
      q.x + q.w / 2,
      q.py + q.ph * 0.54,
      g.vf,
      A(s.k === 'a' ? 'w' : s.k),
      'center',
      'middle',
      0.9
    );
    const [bx, by, bw, bh] = q.bar,
      segs = 30,
      sp = bh / segs,
      lit = Math.floor(s.p * segs + 1e-6);
    FR(bx - 2, by - 2, bw + 4, bh + 4, '#000');
    X.fillStyle = A(s.k === 'w' ? 'a' : s.k);
    X.beginPath();
    for (let k = 0; k < lit; k++) X.rect(bx, by + bh - (k + 1) * sp + 1, bw, sp - 2.5);
    X.fill();
    X.strokeStyle = A('a', 0.25);
    X.lineWidth = 1;
    X.beginPath();
    for (let k = lit; k < segs; k++) X.rect(bx + 0.5, by + bh - (k + 1) * sp + 1.5, bw - 1, sp - 3.5);
    X.stroke();
  }
  /* the candidate list: newest at the top, one more each drawing while the search runs. A narrow column (4:3)
     gives each key two lines: its number and bytes, then its score and verdict */
  function cands(g, lt) {
    const [x, y0, w, h] = g.col.cd,
      y = y0 + g.HD + 4,
      bh = h - g.HD - 4,
      lh = g.lh,
      eh = g.two ? lh * 2 : lh,
      rows = Math.max(1, Math.floor((bh - 14) / eh)),
      J = jc(lt),
      f = g.lf;
    FR(x + 3, y + 3, w - 6, bh - 6, '#000');
    for (let r = 0; r < rows; r++) {
      const j = J - r;
      if (j < 0 || lt < tS0) break;
      const yy = y + 8 + eh * r + lh / 2,
        y2 = g.two ? yy + lh : yy,
        mc = match.get(j),
        hit = mc != null,
        bytes = Array.from({ length: g.nb }, (_, b) =>
          hit && b === 0 ? hex(key[mc]) : hex(hash(j * 13.1 + b * 7.7) * 256)
        ).join(' '),
        sc = hit ? (0.9 + hash(j) * 0.09).toFixed(3) : (hash(j * 3.9) * 0.4).toFixed(3),
        c = hit ? A('g') : r === 0 ? A('w') : A('a', 0.75);
      if (r === 0) FR(x + 6, yy - lh / 2 + 1, w - 12, eh - 2, A('a', 0.16));
      else if (g.two) FR(x + 10, yy - lh / 2, w - 20, 1, A('a', 0.2));
      T('#' + String(j + 4096).padStart(6, '0'), x + 12, yy, f, A('a', 0.6), 'left', 'middle');
      T(bytes, x + 12 + MW('#000000', f) + 12, yy, f, c, 'left', 'middle');
      const v = hit ? `R${pad(mc + 1)} MATCH` : 'NG',
        vw = MW('R00 MATCH', g.vf2) + 12;
      T(sc, x + w - 18 - vw, y2, f, c, 'right', 'middle');
      if (hit) FR(x + w - 12 - vw, y2 - lh * 0.38, vw, lh * 0.76, A('g'));
      T(v, x + w - 12 - vw / 2, y2 + 1, g.vf2, hit ? '#000' : A('a', 0.6), 'center', 'middle');
    }
  }
  // the status column's top: the attempt counter and the clock
  function attBox(g, lt) {
    const [x, y, w, h] = g.sg.at,
      att = retry && lt >= tC ? 2 : 1,
      ls = Math.min(14, w * 0.09),
      lf = FB(ls, 900),
      lw = MW('ATTEMPT', lf);
    FR(x + 4, y + 4, w - 8, h - 8, '#000');
    T('ATTEMPT', x + 10, y + h * 0.2, lf, A('a'), 'left', 'middle');
    TS('試行', x + 10, y + h * 0.2 + ls * 1.3, FM(ls), A('a', 0.8), 0.3, 'left', 'middle');
    const dh = Math.max(8, Math.min(h * 0.52, (w - 28 - lw) / 1.18));
    seven(
      pad(att),
      x + w - 10,
      y + h * 0.1,
      dh,
      att > 1 ? A('b') : A('w'),
      CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      'right'
    );
    T('T+' + clk(lt), x + w - 10, y + h * 0.82, FT(Math.min(14, w * 0.085)), A('a', 0.8), 'right', 'middle');
  }
  // the status
  function bandState(lt, af) {
    const ch = Math.floor(af / 2);
    if (lt >= tEnd) return { mode: 'fin', inv: lt - tEnd > 1.4 || flip(lt - tEnd, 5), k: 'g' };
    if (retry && lt >= tC) return { mode: 'retry', k: 'b', ch };
    if (retry && lt >= tB) return { mode: 'reject', k: 'r', inv: flip(lt - tB, 5) };
    if (retry && lt >= tA) return { mode: 'verify', k: 'a', ch };
    if (lt >= tS0) return { mode: 'search', k: 'a', ch };
    if (lt >= tRx) return { mode: 'freq', k: 'a', ch };
    return { mode: 'rx', k: 'a', ch };
  }
  const BW = {
    rx: ['RECEIVING TRANSMISSION', '受信中'],
    freq: ['FREQUENCY ANALYSIS', '頻度解析'],
    search: ['KEY SEARCH IN PROGRESS', '鍵探索中'],
    verify: ['VERIFYING FULL KEY', '照合中'],
    reject: ['KEY REJECTED', '鍵不一致'],
    retry: ['RETRY // ATTEMPT 02', '再探索'],
    fin: ['DECRYPTED', '解読完了'],
  };
  const fitMemo = new Map(),
    fitK = (s, w, h, sx) => {
      const k = `${s}|${w}|${h}|${sx}|${fontKey()}`;
      if (!fitMemo.has(k))
        fitMemo.set(
          k,
          fit(s, z => FB(z, 900), w, h, sx)
        );
      return fitMemo.get(k);
    };
  /* The status column's body: the state's Japanese stacked down it, the English turned to run up beside it, and a
     strip at the right (chevrons running down, or stripes); at the end, the recovered message's first line as a
     stamp at the foot. KEY REJECTED swaps the whole column red ↔ black, DECRYPTED green ↔ black, at 2.5 a second. */
  function stBody(g, b) {
    const q = g.sg,
      [x, y, w, h] = q.big,
      k = b.k,
      c = b.inv ? '#000' : A(k),
      [en, jp] = BW[b.mode],
      fin = b.mode === 'fin',
      rw = q.iw - (fin ? 0 : q.sw + 10),
      rh = q.ih - (fin ? q.sth + 12 : 0),
      kw = rw * 0.56,
      ew = rw - kw,
      ch = [...jp],
      ks = Math.min(kw * 0.92, rh / (ch.length * 1.08)),
      ky = q.iy + (rh - ks * 1.08 * ch.length) / 2;
    FR(x, y, w, h, b.inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 7, y + 7, w - 14, h - 14, c, 1.5);
    ch.forEach((s, i) => TS(s, q.ix + kw / 2, ky + ks * 1.08 * (i + 0.5), FM(ks), c, 1, 'center', 'middle'));
    X.save();
    X.translate(q.ix + kw + ew / 2, q.iy + rh / 2);
    X.rotate(-Math.PI / 2);
    T(en, 0, 0, FB(fitK(en, rh * 0.96, ew * 0.86, 0.86), 900), c, 'center', 'middle', 0.86);
    X.restore();
    if (fin) {
      const m1 = msg[0].trim(),
        sy = q.iy + q.ih - q.sth;
      SR(q.ix, sy, q.iw, q.sth, c, 2);
      T(
        'PLAINTEXT',
        q.ix + q.iw / 2,
        sy + q.sth * 0.26,
        fB('PLAINTEXT', q.iw - 16, q.sth * 0.2),
        c,
        'center',
        'middle'
      );
      T(m1, q.ix + q.iw / 2, sy + q.sth * 0.64, fB(m1, q.iw - 16, q.sth * 0.36, 900, 0.9), c, 'center', 'middle', 0.9);
    }
  }
  function stStrip(g, b) {
    const [x, y, w, h] = g.sg.strip,
      c = b.inv ? '#000' : A(b.k, 0.85);
    FR(x - 1, y - 1, w + 2, h + 2, b.inv ? A(b.k) : '#000');
    if (b.mode === 'reject') stripes(x, y, w, h, c, 10, 0);
    else if (b.mode === 'freq' || b.mode === 'verify') stripes(x, y, w, h, c, 8, b.ch * 7);
    else {
      // chevrons pointing down the column, stepping on twos
      X.save();
      X.translate(x + w, y);
      X.rotate(Math.PI / 2);
      chevrons(0, 0, h, w, c, b.ch * 6, 1);
      X.restore();
    }
  }

  /* ---------- the board ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tEnd + 2.5,
    draw(lt) {
      const af = Math.floor(lt * 24);
      once('in', true, () => sfx('stat'));
      for (let r = 0; r < NR; r++) once('h' + r, af >= 4 + r * 4, () => chatS('type'));
      once('freq', lt >= tRx, () => sfx('chatter'));
      once('kl', lt >= tKL, () => chatS('blip', 2400));
      for (const c of ord) {
        once('t' + c, lt >= col[c].tTry, () => chatS('tick'));
        once('o' + c, lt >= col[c].tOk, () => chatS('blip', 1500 + col[c].k * 60));
      }
      if (retry) {
        once('A', lt >= tA, () => sfx('relay'));
        once('B', lt >= tB, () => (sfx('ng'), sfx('alarm')));
        once('C', lt >= tC, () => chatS('chatter'));
      }
      once('end', lt >= tEnd, () => (sfx('stamp'), sfx('ok')));

      const c = X.canvas,
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            const g = (board.g = geo(dw, dh, port)),
              q = g.mg[0];
            g.vf = fB('100.0%', q.w - 14, q.ph * 0.8, 900, 0.9);
            g.wf = fB('STANDBY', q.wb[2] * 0.84, q.wb[3] * 0.5, 900, 0.9);
            g.vf2 = FB(Math.min(14, g.lh * 0.56), 900);
            g.sf = statRows(g).map(([, , w, h], i) => fB(SV[i], w, Math.min(24, h * 0.5), 900));
            // as many bytes of each candidate as its column has room for
            const cw = g.col.cd[2],
              f = g.lf,
              room = cw - 36 - MW('#000000', f),
              tail = MW('0.000', f) + 16 + MW('R00 MATCH', g.vf2) + 12,
              bw1 = MW('00 ', f);
            g.two = (room - tail) / bw1 < 4;
            g.nb = clamp(Math.floor((g.two ? room : room - tail) / bw1), 2, 8);
            drawStatic(g, dw, dh);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            a2 = Math.floor(af / 2),
            done = lt >= tEnd;
          for (let cc = 0; cc < NC; cc++) {
            const st = colState(cc, lt),
              cyc = st === 'try' ? a2 : 0;
            dirty('k' + cc, `${st}|${cyc}`, () => keyCell(g, cc, st, a2));
            for (let r = 0; r < NR; r++) {
              const shown = af >= 4 + Math.floor((r * NC + cc) / 4);
              dirty(`c${r}.${cc}`, `${shown}|${st}|${cyc}|${done}`, () => cell(g, r, cc, shown, st, a2, done));
            }
          }
          // the heads that carry the state: the ciphertext's (green once recovered), the MAGI's (red while a key
          // is rejected, green at the end), the status column's
          dirty('hct', String(done), () =>
            done
              ? head(g, 'ct', '平文', 'PLAINTEXT RECOVERED', 'g')
              : head(g, 'ct', '傍受電文', 'CIPHERTEXT // 64 BYTES')
          );
          const hm = done ? 'g' : retry && lt >= tB && lt < tC ? 'r' : 'a';
          dirty('hm', hm, () => MAGI.forEach(([en, jp], i) => head(g, 'm' + i, en, jp, hm)));
          const grow = clamp(Math.floor((lt - 0.6) * 12), 0, 10),
            cur = lt >= tS0 && lt < tEnd ? a2 % 32 : -1;
          dirty('hist', `${grow}|${cur}|${lt >= tKL}`, () => histo(g, lt, a2));
          dirty(
            'stats',
            `${jc(lt)}|${retry && lt >= tC}|${lt >= tKL}|${col.map((q, i) => colState(i, lt)).join('')}`,
            () => stats(g, lt)
          );
          for (let i = 0; i < 3; i++) {
            const s = magiState(i, lt);
            dirty('m' + i, `${s.p.toFixed(3)}|${s.w}|${s.solid}`, () => magiCol(g, i, s));
          }
          dirty('cand', String(jc(lt)), () => cands(g, lt));
          dirty('att', `${Math.floor(lt * 12)}|${retry && lt >= tC}`, () => attBox(g, lt));
          const b = bandState(lt, af);
          dirty('hst', b.k, () => head(g, 'st', '解読状況', 'STATUS', b.k));
          dirty('stb', `${b.mode}|${b.inv}`, () => {
            stBody(g, b);
            board.ck.stc = '';
          });
          if (b.mode !== 'fin') dirty('stc', `${b.mode}|${b.inv}|${b.ch}`, () => stStrip(g, b));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
    },
  });
});
