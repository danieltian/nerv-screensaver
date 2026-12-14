/* 37 DOT MATRIX (a railway departure board's dot-matrix panel): LAUNCH spelled giant in round dots, lit in the
   accent and the unlit ones showing dim, with 起動 in Mincho beside it (above it on a squarer screen); the panel is
   the LAUNCH button and under the pointer its lit and unlit dots swap, a hard toggle. When it comes on, the letters
   are set column by column on twos. The click line in small dots, the checkboxes, the warning in a row (stacked
   in portrait), the note. */
import { quant } from '../../core/util.js';
import { FB, FM, O, RM, TOUCH, X, boxes, boxesW, fm, fitz, hit, hov, note, tx, warnRow, warnStack, wd } from './kit.js';

// a 5 × 7 font: each glyph's seven rows, top to bottom
const F5 = {
  A: '.###. #...# #...# ##### #...# #...# #...#',
  B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '###.. #..#. #...# #...# #...# #..#. ###..',
  E: '##### #.... #.... ####. #.... #.... #####',
  F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .####',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  J: '..### ...#. ...#. ...#. ...#. #..#. .##..',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# #...# ##..# #.#.# #..## #...# #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  Z: '##### ....# ...#. ..#.. .#... #.... #####',
  0: '.###. #...# #..## #.#.# ##..# #...# .###.',
  1: '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
  2: '.###. #...# ....# ...#. ..#.. .#... #####',
  3: '##### ...#. ..#.. ...#. ....# #...# .###.',
  4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  5: '##### #.... ####. ....# ....# #...# .###.',
  6: '..##. .#... #.... ####. #...# #...# .###.',
  7: '##### ....# ...#. ..#.. .#... .#... .#...',
  8: '.###. #...# #...# .###. #...# #...# .###.',
  9: '.###. #...# #...# .#### ....# ...#. .##..',
  '-': '..... ..... ..... .###. ..... ..... .....',
  '/': '..... ....# ...#. ..#.. .#... #.... .....',
  ':': '..... ..#.. ..#.. ..... ..#.. ..#.. .....',
  '.': '..... ..... ..... ..... ..... .##.. .##..',
  ' ': '..... ..... ..... ..... ..... ..... .....',
};
// the grid of a line of text, with a border of unlit dots (b): rows of 0/1
function grid(s, b) {
  const cols = s.length * 6 - 1 + 2 * b,
    G = Array.from({ length: 7 + 2 * b }, () => new Uint8Array(cols));
  [...s].forEach((ch, i) =>
    (F5[ch] || F5[' ']).split(' ').forEach((row, r) => {
      for (let c = 0; c < 5; c++) if (row[c] === '#') G[r + b][b + i * 6 + c] = 1;
    })
  );
  return { G, cols, rows: 7 + 2 * b };
}
// a line's dots as two paths (lit, unlit), kept while its place and pitch stay
const cache = {};
function dots(name, s, b, x, y, p, r) {
  const key = `${s}|${b}|${x.toFixed(2)}|${y.toFixed(2)}|${p.toFixed(3)}|${r.toFixed(3)}`,
    c = cache[name];
  if (c && c.key === key) return c;
  const { G, cols, rows } = grid(s, b),
    lit = new Path2D(),
    off = new Path2D();
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const P = G[i][j] ? lit : off,
        cx = x + (j + 0.5) * p,
        cy = y + (i + 0.5) * p;
      P.moveTo(cx + r, cy);
      P.arc(cx, cy, r, 0, Math.PI * 2);
    }
  return (cache[name] = { key, lit, off, cols, rows, w: cols * p, h: rows * p });
}
const lineW = (s, b) => s.length * 6 - 1 + 2 * b; // in dots

/* a picture kept in device pixels: painted once by paint(g) in stage units on its own canvas, then copied each frame;
   painted again when its key or the stage's transform changes (drawn directly under a turned transform) */
function sprite(S, key, x, y, w, h, paint) {
  const m = X.getTransform();
  if (m.b || m.c) return paint(X);
  const ox = Math.floor(m.a * x + m.e) - 2,
    oy = Math.floor(m.d * y + m.f) - 2,
    k = [
      key,
      m.a.toFixed(5),
      m.d.toFixed(5),
      (m.e - ox).toFixed(2),
      (m.f - oy).toFixed(2),
      w.toFixed(2),
      h.toFixed(2),
    ].join('|');
  if (S.k !== k) {
    const c = S.c || (S.c = document.createElement('canvas'));
    c.width = Math.ceil(m.a * w) + 5;
    c.height = Math.ceil(m.d * h) + 5;
    const g = c.getContext('2d');
    g.setTransform(m.a, 0, 0, m.d, m.e - ox, m.f - oy);
    paint(g);
    S.k = k;
  }
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(S.c, ox, oy);
  X.restore();
}
const SP = { off: {}, on: {}, cta: {} };

// the panel: LAUNCH in dots on black, framed; the lit and unlit swap under the pointer (each look kept as a sprite).
// Set column by column on twos over its first 0.75 s (all at once with reduced motion)
function panel(t, x, y, p) {
  const D = dots('go', 'LAUNCH', 1, x, y, p, p * 0.36),
    on = hov('go'),
    hi = O(),
    lo = O(0.13),
    u = RM ? 1 : Math.min(1, quant(t, 12) / 0.75),
    bx = x - p * 0.5,
    by = y - p * 0.5,
    bw = D.w + p,
    bh = D.h + p,
    // the box, the unlit dots and the lit ones (in a clip, while they're being set)
    paint = (g, lit, clip) => {
      g.fillStyle = '#000';
      g.fillRect(bx, by, bw, bh);
      g.strokeStyle = on ? hi : O(0.55);
      g.lineWidth = 3;
      g.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
      g.fillStyle = on ? hi : lo;
      g.fill(D.off);
      g.fillStyle = lit;
      g.fill(D.lit);
      if (!clip) return;
      g.save();
      g.beginPath();
      g.rect(clip, by, bx + bw - clip, bh);
      g.clip();
      g.fillStyle = on ? hi : lo;
      g.fill(D.lit);
      g.restore();
    };
  hit('go', bx, by, bw, bh);
  if (u >= 1) sprite(on ? SP.on : SP.off, `${D.key}|${hi}`, bx, by, bw, bh, g => paint(g, on ? lo : hi));
  // the columns not yet set show as unlit
  else paint(X, on ? lo : hi, x + Math.round(u * D.cols) * p);
  return D;
}
// a small line of dots (the click line), lit and unlit
function small(s, x, y, p) {
  const D = dots('cta', s, 0, x, y, p, p * 0.38);
  sprite(SP.cta, `${D.key}|${O()}`, x, y, D.w, D.h, g => {
    g.fillStyle = O(0.1);
    g.fill(D.off);
    g.fillStyle = O(0.8);
    g.fill(D.lit);
  });
  return D;
}

// the unit, top left
function unit(x, y, z) {
  tx('特務機関ネルフ', x, y + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', x, y + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.1);
  return z * 2.2;
}

export function draw(t, { w, h, port }) {
  const m = port ? 56 : 64,
    nz = port ? 18 : 15,
    AW = w - 2 * m,
    cta = TOUCH ? 'TAP TO START' : 'CLICK OR PRESS ENTER',
    nC = lineW('LAUNCH', 1), // the panel's columns (rows: 9)
    sC = lineW(cta, 0);
  if (!port) {
    // the warning over the note at the foot; the panel and its line centred in the room above them
    const bo = { z: 24, c: O(), dir: 'col' },
      bx = boxesW(bo),
      wz = Math.min(30, (30 * AW) / warnRow(0, 0, 30, false)),
      ny = h - 40 - nz * 1.45,
      wy = ny - nz * 0.72 - 46 - wz * 0.78,
      top = m * 0.75 + unit(m, m * 0.75, 26) + 36,
      RH = wy - wz * 0.78 - 44 - top,
      beside = w / h >= 1.5,
      kw1 = wd('起動', FM(76)) / 10, // 起動's width per dot of pitch, at 7.6 dots high
      // the pitch: the panel (with 起動 beside it) as wide as the width allows and as tall as the room leaves
      p = Math.min(46, beside ? AW / (kw1 + 39) : AW / 37, RH / (beside ? 12.2 : 16.8)),
      PW = nC * p,
      sp = Math.min(p * 0.27, PW / sC),
      kz = beside ? p * 7.6 : p * 4.2,
      kw = wd('起動', FM(kz)),
      bh = beside ? 9 * p + 1.3 * p + 7 * sp : kz * 0.95 + 0.6 * p + 9 * p + 1.3 * p + 7 * sp,
      x0 = (w - (beside ? kw + 2 * p + PW : PW)) / 2,
      px = beside ? x0 + kw + 2 * p : x0;
    let y = top + Math.max(0, (RH - bh) / 2);
    if (beside) tx('起動', x0, y + 5 * p + kz * 0.38, FM(kz), O(), 'left', 'alphabetic');
    else {
      // 起動 over the panel's left, the checkboxes over its right
      tx('起動', x0 - kz * 0.03, y + kz * 0.86, FM(kz), O(), 'left', 'alphabetic');
      boxes(px + PW, y + kz * 0.45 - bx.h / 2 + bo.z * 0.65, { ...bo, al: 'right' });
      y += kz * 0.95 + 0.6 * p;
    }
    panel(t, px, y + 0.5 * p, p);
    y += 9 * p + 1.3 * p;
    // the click line in small dots under the panel; beside it, under 起動, the checkboxes
    small(cta, px, y, sp);
    if (beside) boxes(x0, y + 3.5 * sp - bx.h / 2 + bo.z * 0.65, bo);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, ny, AW, nz, O(0.6), 'center');
    return;
  }
  // portrait: 起動, the panel the whole width, the click line, the checkboxes, the warning stacked, the note
  const bo = { z: 34, c: O(), al: 'center' },
    bx = boxesW(bo),
    p = AW / (nC + 1),
    sp = Math.min(p * 0.42, AW / sC),
    wz = 54,
    wH = warnStack(w / 2, 0, wz, AW, false),
    uH = 30 * 2.2,
    nH = nz * 2.45 + 50,
    fixed = m * 0.8 + uH + 9 * p + 7 * sp + bx.h + wH + nH,
    g0 = 34,
    room = h - fixed - 6 * g0,
    kz = Math.max(110, Math.min(fitz('起動', fm, AW * 0.92, 420, 1, 0.1), room / 0.95)),
    spare = Math.max(0, room - kz * 0.95),
    g = g0 + Math.min(spare / 6, 60);
  let y = m * 0.8;
  unit(m, y, 30);
  y += uH + g;
  tx('起動', w / 2 + kz * 0.05, y + kz * 0.86, FM(kz), O(), 'center', 'alphabetic', 1, kz * 0.1);
  y += kz * 0.95 + g;
  const PW = nC * p;
  panel(t, (w - PW) / 2, y + 0.5 * p, p);
  y += 9 * p + g;
  small(cta, (w - sC * sp) / 2, y, sp);
  y += 7 * sp + g;
  boxes(w / 2, y + bx.h / 2, bo);
  y += bx.h + g;
  warnStack(w / 2, y, wz, AW);
  note(w / 2, h - 50 - nz * 1.45, AW, nz, O(0.6), 'center');
}
