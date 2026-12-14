/* 11 SPLIT SCREEN (the split frames of the bridge's monitors, a colour field beside black): a diptych. One half a
   flat red field carrying the whole epilepsy warning in black, 癲癇 / 警告 giant; the other black, with 起動 / LAUNCH
   giant in the accent, the click line, the checkboxes and the note. Side by side on a wide screen, red over black on a
   tall one. */
import { CTA, EN, FB, FC, FL, FM, FR, O, SR, boxes, boxesW, fb, fc, fitz, fm, hit, hov, note, tx, wd } from './kit.js';

const F = '#a00a1e',
  K = '#000';

// a small black-outlined label on the red
function tag(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.7, 900),
    jw = wd('注意', jf),
    bw = jw + wd('CAUTION', ef, 1, z * 0.08) + z * 1.2;
  SR(x, y, bw, z * 1.5, K, 2.5);
  tx('注意', x + z * 0.35, y + z * 0.78, jf, K, 'left', 'middle');
  tx('CAUTION', x + z * 0.75 + jw, y + z * 0.8, ef, K, 'left', 'middle', 1, z * 0.08);
}

// the warning on the red, inside (x, y, ww, hh): the kanji in two lines (one on a short, wide block), the English
function warning(x, y, ww, hh, two) {
  const pad = Math.min(70, ww * 0.08),
    iw = ww - 2 * pad;
  tag(x + pad, y + pad * 0.7, 28);
  const top = y + pad * 0.7 + 42 + 30,
    // the kanji's size: two lines of two, or one of four; then the English under them
    kz = two
      ? Math.min(iw / 2.08, (hh - (top - y) - pad - 190) / 2.1)
      : Math.min(fitz('癲癇警告', fm, iw, 300), (hh - (top - y) - pad - 170) * 0.95),
    ez = fitz(EN, fb, iw, Math.max(40, kz * 0.42), 1, 0.03),
    narrow = wd(FL, FC(ez * 0.5, 700), 1, ez * 0.05) > iw,
    lz = narrow ? fitz('CONTAINS FLASHING LIGHTS', fc, iw, ez * 0.62, 1, 0.1) : fitz(FL, fc, iw, ez * 0.5, 1, 0.1),
    blockH = (two ? kz * 2.05 : kz * 1.02) + ez * 1.15 + lz * (narrow ? 2.9 : 1.6),
    y0 = top + Math.max(0, (y + hh - pad - top - blockH) * 0.45);
  let yy = y0;
  if (two) {
    tx('癲癇', x + pad - kz * 0.03, yy + kz * 0.88, FM(kz), K);
    tx('警告', x + pad - kz * 0.03, yy + kz * 1.93, FM(kz), K);
    yy += kz * 2.05;
  } else {
    tx('癲癇警告', x + pad, yy + kz * 0.88, FM(kz), K);
    yy += kz * 1.02;
  }
  yy += ez * 0.95;
  tx(EN, x + pad, yy, FB(ez, 900), K, 'left', 'alphabetic', 1, ez * 0.03);
  yy += lz * 1.6;
  if (narrow) {
    tx('CONTAINS FLASHING LIGHTS', x + pad, yy, FC(lz, 700), K, 'left', 'alphabetic', 1, lz * 0.1);
    tx('AND STROBE EFFECTS', x + pad, yy + lz * 1.3, FC(lz, 700), K, 'left', 'alphabetic', 1, lz * 0.1);
  } else tx(FL, x + pad, yy, FC(lz, 700), K, 'left', 'alphabetic', 1, lz * 0.1);
}

// the launch half, inside (x, y, ww, hh)
function launch(x, y, ww, hh, port) {
  const pad = Math.min(70, ww * 0.08),
    iw = ww - 2 * pad,
    ny = y + hh - (port ? 116 : 70);
  tx('特務機関ネルフ', x + pad, y + pad * 0.7 + 30, FM(30), O());
  tx('NERV // MAGI SYSTEM', x + pad, y + pad * 0.7 + 58, FB(16, 800), O(0.8), 'left', 'alphabetic', 1, 3);
  const bo = { z: port ? 40 : 24, c: O() },
    row = boxesW(bo).w <= iw,
    bx = boxesW(row ? bo : { ...bo, dir: 'col' }),
    top = y + pad * 0.7 + 100,
    cz = port ? 28 : 22,
    rest = cz * 1.6 + 60 + bx.h, // the click line and the checkboxes under the word
    room = ny - 70 - top - rest,
    lz = Math.min(fitz('LAUNCH', fb, iw, 400, 0.9, 0.02), room / 1.8),
    kz = lz * 0.95,
    kh = kz * 1.06, // the kanji's line, clear of LAUNCH's caps
    blockH = kh + lz * 0.78 + rest,
    y0 = top + Math.max(0, (ny - 70 - top - blockH) * 0.45),
    on = hov('go'),
    fg = on ? '#000' : O(),
    bw = Math.max(wd('起動', FM(kz)), wd('LAUNCH', FB(lz, 900), 0.9, lz * 0.02));
  hit('go', x + pad - 20, y0 - 10, bw + 40, kh + lz * 0.78 + cz * 1.6 + 30);
  if (on) FR(x + pad - 20, y0 - 10, bw + 40, kh + lz * 0.78 + 34, O());
  tx('起動', x + pad, y0 + kz * 0.86, FM(kz), fg);
  tx('LAUNCH', x + pad, y0 + kh + lz * 0.73, FB(lz, 900), fg, 'left', 'alphabetic', 0.9, lz * 0.02);
  const cy = y0 + kh + lz * 0.78 + cz * 1.6;
  tx(CTA(), x + pad, cy, FC(cz, 700), O(0.85), 'left', 'alphabetic', 1, cz * 0.14);
  boxes(x + pad, cy + 60 + (bo.z * 1.3) / 2, row ? bo : { ...bo, dir: 'col' });
  note(x + pad, ny, iw, port ? 20 : 15, O(0.6));
}

export function draw(t, { w, h, port }) {
  if (!port) {
    const sx = Math.round(w * 0.5);
    FR(0, 0, sx, h, F);
    warning(0, 0, sx, h, true);
    launch(sx, 0, w - sx, h, false);
  } else {
    const sy = Math.round(h * 0.42);
    FR(0, 0, w, sy, F);
    warning(0, 0, w, sy, h >= 1500);
    launch(0, sy, w, h - sy, true);
  }
}
