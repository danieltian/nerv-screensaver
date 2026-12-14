/* 06 ONE PLATE (the LOST plate, 89841): LAUNCH as one giant flat orange slab with its word filling it (起動 over
   LAUNCH on a tall slab); the warning ruled above it, the checkboxes, the key and the note below. */
import {
  CTA,
  X,
  FB,
  FC,
  FM,
  FR,
  O,
  boxes,
  boxesW,
  fb,
  fitz,
  hit,
  hov,
  key,
  keyW,
  note,
  pen,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

// the slab, inverted (black with an orange rule) while the pointer is on it; returns the type's colour
function slab(px, py, pw, ph, on) {
  const c = on ? O() : '#000';
  FR(px, py, pw, ph, on ? '#000' : O());
  if (on) {
    pen(O(), 5);
    X.strokeRect(px + 2.5, py + 2.5, pw - 5, ph - 5);
  }
  pen(c, 5);
  X.strokeRect(px + 18, py + 18, pw - 36, ph - 36);
  return c;
}

export function draw(t, { w, h, port }) {
  const on = hov('go');
  if (!port) {
    // the warning row, the slab, then the controls: as a block, centred on a tall screen
    const m = 150,
      pw = Math.min(w - 2 * m, 1900),
      px = (w - pw) / 2,
      wz = Math.min(28, (28 * pw) / warnRow(0, 0, 28, false)),
      bo = { z: 21, c: O() },
      bx = boxesW(bo),
      rowW = bx.w + 44 + keyW('ENTER', 'LAUNCH', 15),
      nw = Math.min(560, pw - rowW - 60),
      below = nw < 320, // the note under the controls, not beside them
      tail = 34 + 46 + (below ? 60 : 0) + 40, // the slab's foot to the block's foot
      head = wz * 0.8 + 78, // the warning row's top to the slab's top
      ph = Math.min(Math.max(300, h - 192 - head - tail), pw * 0.45),
      y0 = Math.max(40, (h - (head + ph + tail)) / 2),
      wy = y0 + wz * 0.8,
      py = wy + 78;
    warnRow(px, wy, wz);
    hit('go', px, py, pw, ph);
    const c = slab(px, py, pw, ph, on),
      kz = 44,
      kw = wd('起動', FM(kz)) + kz * 0.7;
    FR(px + 40, py + 40, kw, kz * 1.35, c);
    tx('起動', px + 40 + kw / 2, py + 40 + kz * 0.72, FM(kz), on ? '#000' : O(), 'center', 'middle');
    const z = fitz('LAUNCH', fb, pw * 0.86, (ph * 0.5) / 0.72, 0.84, 0.02);
    tx('LAUNCH', px + pw / 2, py + ph * 0.72, FB(z, 900), c, 'center', 'alphabetic', 0.84, z * 0.02);
    tx(CTA(), px + pw / 2, py + ph - 52, FC(23, 700), c, 'center', 'middle', 1, 3);
    const qy = py + ph + 34 + 23;
    const r = boxes(px, qy, bo);
    key('ENTER', 'LAUNCH', px + r.w + 44, qy, 15, O());
    if (below) note(px, qy + 60, Math.min(pw, 760), 13, O(0.6));
    else note(px + pw, qy - 7, nw, 13, O(0.6), 'right');
    return;
  }
  // a tall screen: the warning stacked at the top, the note at the foot, the slab in between
  const m = 60,
    pw = w - 2 * m,
    px = m,
    wz = h < 1500 ? 50 : 60,
    sh = warnStack(w / 2, 0, wz, pw, false),
    wy = 90,
    ny = h - 150,
    qy = ny - 100, // the checkboxes' middle
    py = wy + sh + 80,
    ph = Math.min(qy - 26 - 60 - py, pw * 1.25),
    pyy = py + (qy - 26 - 60 - py - ph) * 0.5;
  warnStack(w / 2, wy, wz, pw);
  hit('go', px, pyy, pw, ph);
  const c = slab(px, pyy, pw, ph, on);
  if (ph >= pw * 0.8) {
    // 起動 over LAUNCH, centred in the slab above the click line
    const av = ph - 140,
      z = fitz('LAUNCH', fb, pw * 0.88, Math.min(400, (av * 0.4) / 0.72), 0.7, 0.02),
      kz = Math.min(z * 1.45, (av - z * 0.72) / 1.15),
      kb = pyy + 40 + (av - kz * 1.1 - z * 0.72) / 2 + kz * 0.88;
    tx('起動', px + pw / 2, kb, FM(kz), c, 'center', 'alphabetic');
    tx('LAUNCH', px + pw / 2, kb + kz * 0.22 + z * 0.72, FB(z, 900), c, 'center', 'alphabetic', 0.7, z * 0.02);
  } else {
    // a short slab: the small 起動 box and LAUNCH across it
    const kz = 44,
      kw = wd('起動', FM(kz)) + kz * 0.7;
    FR(px + 40, pyy + 40, kw, kz * 1.35, c);
    tx('起動', px + 40 + kw / 2, pyy + 40 + kz * 0.72, FM(kz), on ? '#000' : O(), 'center', 'middle');
    const z = fitz('LAUNCH', fb, pw * 0.86, (ph * 0.42) / 0.72, 0.84, 0.02);
    tx('LAUNCH', px + pw / 2, pyy + ph * 0.7, FB(z, 900), c, 'center', 'alphabetic', 0.84, z * 0.02);
  }
  tx(CTA(), px + pw / 2, pyy + ph - 62, FC(28, 700), c, 'center', 'middle', 1, 3);
  boxes(w / 2, qy, { z: 40, c: O(), al: 'center' });
  note(w / 2, ny, pw, 19, O(0.6), 'center');
}
