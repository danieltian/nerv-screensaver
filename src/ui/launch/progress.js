/* 26 PROGRESS BAR (the segmented level bars of the MENTAL TOXICITY LEVEL screen, 87242, made one): one giant bar of
   flat segments, 起動準備 MAGI BOOT, filling segment by segment on twos once when the design comes on (about 1.2 s; full
   from the start with reduced motion), its percentage in giant figures over its right end and 完了 COMPLETE lit at
   100 %; the LAUNCH plate and the checkboxes under it, the warning ruled in red, the note. */
import { quant } from '../../core/util.js';
import {
  CTA,
  FB,
  FC,
  FM,
  FR,
  GR,
  O,
  RED,
  RM,
  SR,
  boxes,
  boxesW,
  fb,
  fitz,
  hit,
  hov,
  ln,
  note,
  pen,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const FILL = 1.2; // seconds to fill

// the boxed label, black on the accent: 起動準備 MAGI BOOT; returns its width
function label(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.62, 900),
    jw = wd('起動準備', jf),
    ew = wd('MAGI BOOT', ef, 1, z * 0.08),
    bw = jw + ew + z * 1.3;
  FR(x, y, bw, z * 1.5, O());
  tx('起動準備', x + z * 0.4, y + z * 0.78, jf, '#000', 'left', 'middle');
  tx('MAGI BOOT', x + z * 0.9 + jw, y + z * 0.8, ef, '#000', 'left', 'middle', 1, z * 0.08);
  return bw;
}
// the status beside it: 進行中 LOADING outlined, then 完了 COMPLETE lit green (a hard change, once)
function status(x, y, z, done) {
  const s = done ? '完了 COMPLETE' : '進行中 LOADING',
    f = FB(z * 0.62, 900),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.5;
  if (done) FR(x, y, bw, bh, GR());
  else SR(x + 1.5, y + 1.5, bw - 3, bh - 3, O(0.5), 3);
  tx(s, x + bw / 2, y + bh / 2 + z * 0.04, f, done ? '#000' : O(0.6), 'center', 'middle', 1, z * 0.08);
}
// the readout, right-aligned at x on the baseline y: the figures giant, the % after them
function readout(x, y, z, pct) {
  const pf = FB(z * 0.42, 900),
    pw = wd('%', pf);
  tx('%', x, y, pf, GR(), 'right', 'alphabetic');
  tx(String(pct), x - pw - z * 0.08, y, FB(z, 900), GR(), 'right', 'alphabetic', 0.86, z * 0.02);
}
// the bar: its frame, n segments (lit of them green), the scale under it; returns the scale's foot
function bar(x, y, bw, bh, n, lit) {
  const p = Math.max(8, bh * 0.07),
    gp = Math.max(5, ((bw - 2 * p) / n) * 0.28),
    sw = (bw - 2 * p - gp * (n - 1)) / n;
  SR(x + 1.5, y + 1.5, bw - 3, bh - 3, O(), 3);
  for (let i = 0; i < n; i++) FR(x + p + i * (sw + gp), y + p, sw, bh - 2 * p, i < lit ? GR() : O(0.1));
  // the scale: a tick under each segment's start, the quarters taller and named
  const sy = y + bh + 6,
    fz = Math.max(16, bh * 0.11);
  pen(O(0.6), 1.5);
  for (let i = 0; i <= n; i++) {
    const tx0 = x + p + i * (sw + gp) - (i === n ? gp : 0),
      q = (i * 4) % n === 0;
    ln(tx0, sy, tx0, sy + (q ? fz * 0.75 : fz * 0.35));
    if (q)
      tx(
        String((i * 100) / n),
        tx0,
        sy + fz * 0.75 + fz * 1.05,
        FC(fz, 700),
        O(0.8),
        i === 0 ? 'left' : i === n ? 'right' : 'center',
        'alphabetic',
        1,
        1
      );
  }
  return sy + fz * 2;
}
// the LAUNCH plate: accent, black type; inverted while the pointer is on it
function plate(x, y, pw, ph) {
  const on = hov('go'),
    fg = on ? O() : '#000';
  hit('go', x, y, pw, ph);
  if (on) {
    FR(x, y, pw, ph, '#000');
    SR(x + 2.5, y + 2.5, pw - 5, ph - 5, O(), 5);
  } else FR(x, y, pw, ph, O());
  const pad = Math.min(ph * 0.17, pw * 0.05),
    kf = z => FM(z * 0.8),
    tot = z => wd('起動', kf(z)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
    z0 = ph * 0.5,
    lz = Math.min(z0, (z0 * (pw - 2 * pad)) / tot(z0)),
    cz0 = Math.max(15, ph * 0.12),
    cz = Math.min(cz0, fitz(CTA(), fb, pw - 2 * pad, cz0, 1, 0.12)),
    base = y + pad + lz * 0.74;
  tx('起動', x + pad, base, kf(lz), fg);
  tx('LAUNCH', x + pad + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + pad, y + ph - pad * 0.8, FB(cz, 800), fg, 'left', 'alphabetic', 1, cz * 0.12);
}
// the unit at the top left, a boxed label at the top right
function corners(w, m, z) {
  tx('特務機関ネルフ', m, m + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', m, m + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.11);
  const s = 'BOOT SEQUENCE // 三系統',
    f = FB(z * 0.54, 800),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.25;
  SR(w - m - bw, m + z * 0.2, bw, bh, O(0.8), 2);
  tx(s, w - m - bw / 2, m + z * 0.2 + bh / 2 + 1, f, O(0.8), 'center', 'middle', 1, z * 0.08);
}

export function draw(t, { w, h, port }) {
  const n = port ? 20 : 32,
    lit = RM ? n : Math.min(n, Math.floor((n * quant(t, 12)) / FILL)),
    pct = Math.round((100 * lit) / n),
    done = lit >= n,
    m = port ? 56 : 64,
    cz = port ? 32 : 28,
    nz = port ? 20 : 15,
    ny = h - (port ? 110 : 74),
    top = m + cz * 2.6;
  corners(w, m, cz);
  if (!port) {
    // at k 1: the readout row 125, 18, the bar 170, its scale 40, 30, the plate 140; then 34, the warning row
    const wz = Math.min(28, (28 * (w - 2 * m)) / warnRow(0, 0, 28, false)),
      bot = ny - nz * 1.2 - 30,
      avail = bot - top,
      k = Math.max(0.6, Math.min(1.3, (avail - 34 - wz * 1.6) / 523, (w - 2 * m) / 1400)),
      W0 = 1400 * k,
      x0 = (w - W0) / 2;
    let spare = Math.max(0, avail - 523 * k - 34 - wz * 1.6);
    const bh = 170 * k + Math.min(spare * 0.5, 170 * k);
    spare -= bh - 170 * k;
    const g = spare / 4;
    let y = top + g;
    // the readout row: the label and the status on the left, the figures on the right
    const rz = 170 * k,
      lz = 40 * k,
      base = y + 122 * k;
    status(x0 + label(x0, base - lz * 1.5, lz) + 14 * k, base - lz * 1.5, lz, done);
    readout(x0 + W0, base, rz, pct);
    y = base + 18 * k;
    y = bar(x0, y, W0, bh, n, lit) + 30 * k + g;
    // the plate and, beside it, the checkboxes
    const bo = { z: 26 * k, c: O(), dir: 'col' },
      bx = boxesW(bo),
      ph = 140 * k,
      pw = W0 - bx.w - 70 * k;
    plate(x0, y, pw, ph);
    boxes(x0 + W0 - bx.w, y + ph / 2 - bx.h / 2 + bo.z * 0.65, bo);
    y += ph + 34 * k + g;
    // the warning, ruled in red to the bar's width
    const tot = warnRow(0, 0, wz, false),
      wy = y + wz * 0.8;
    pen(RED, 2);
    if (W0 - tot > 120) {
      ln(x0, wy, w / 2 - tot / 2 - 28, wy);
      ln(w / 2 + tot / 2 + 28, wy, x0 + W0, wy);
    }
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, ny, w - 2 * m, nz, O(0.6), 'center');
    return;
  }
  // portrait: the label and status, the figures, the bar and its scale, the plate, the checkboxes, the warning
  const W0 = w - 2 * m,
    wsz = Math.max(44, Math.min(56, h * 0.042)),
    wh = warnStack(w / 2, 0, wsz, W0, false),
    bo = { z: Math.min(40, (40 * W0) / boxesW({ z: 40 }).w), c: O(), al: 'center' },
    bx = boxesW(bo),
    bot = ny - nz * 2.4,
    // at k 1: the label row 60, 16, the figures 150, 20, the bar 220, its scale 46, 36, the plate 190, 36
    fixed = 60 + 16 + 150 + 20 + 220 + 46 + 36 + 190 + 36,
    rest = bx.h + 40 + wh + 30,
    k = Math.max(0.6, Math.min(1, (bot - top - rest) / fixed)),
    lz = 40 * Math.min(1, k * 1.1);
  let spare = Math.max(0, bot - top - rest - fixed * k);
  const bh = 220 * k + Math.min(spare * 0.4, 200),
    g = (spare - (bh - 220 * k)) / 5;
  let y = top + g;
  status(m + label(m, y, lz) + 14, y, lz, done);
  y += 60 * k + 16 * k + g * 0.5;
  readout(m + W0, y + 146 * k, 200 * k, pct);
  y += 150 * k + 20 * k;
  y = bar(m, y, W0, bh, n, lit) + 36 * k + g;
  plate(m, y, W0, 190 * k);
  y += 190 * k + 36 * k + g * 0.5;
  boxes(w / 2, y + bx.h / 2, bo);
  y += bx.h + 40 + g;
  warnStack(w / 2, y, wsz, W0);
  note(w / 2, ny, W0, nz, O(0.6), 'center');
}
