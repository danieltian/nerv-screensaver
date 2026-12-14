/* 10 ACTIVATION CLOCK (the internal-power countdown, 活動限界まで): a hero readout, the local time in giant
   seven-segment digits with their unlit segments showing, under a flat 現地時刻 LOCAL TIME label; the LAUNCH plate and
   the checkboxes under it, the warning in a red row, the note. On a tall phone the hours, minutes and seconds stack. */
import { seven } from '../../core/draw.js';
import {
  CTA,
  FB,
  FC,
  FM,
  FR,
  O,
  SR,
  boxes,
  boxesW,
  fc,
  fitz,
  hit,
  hov,
  note,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const p2 = v => String(v).padStart(2, '0');
// the flat label: 現地時刻 LOCAL TIME, black on the accent; returns its width
function label(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.62, 900),
    jw = wd('現地時刻', jf),
    ew = wd('LOCAL TIME', ef, 1, z * 0.06),
    bw = jw + ew + z * 1.3;
  FR(x, y, bw, z * 1.5, O());
  tx('現地時刻', x + z * 0.4, y + z * 0.78, jf, '#000', 'left', 'middle');
  tx('LOCAL TIME', x + z * 0.9 + jw, y + z * 0.8, ef, '#000', 'left', 'middle', 1, z * 0.06);
  return bw;
}
// the LAUNCH plate: flat accent, black type; inverted while the pointer is on it
function plate(x, y, pw, ph, k) {
  const on = hov('go'),
    fg = on ? O() : '#000';
  hit('go', x, y, pw, ph);
  if (on) SR(x + 2, y + 2, pw - 4, ph - 4, O(), 4);
  else FR(x, y, pw, ph, O());
  const pad = Math.min(30 * k, pw * 0.05),
    kf = z => FM(z * 0.8),
    tot = z => wd('起動', kf(z)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
    z0 = Math.min(ph * 0.52, 110 * k),
    lz = Math.min(z0, (z0 * (pw - 2 * pad)) / tot(z0)),
    base = y + ph * 0.58,
    cz = Math.min(20 * k, fitz(CTA(), fc, pw - 2 * pad, 20 * k, 1, 0.14));
  tx('起動', x + pad, base, kf(lz), fg);
  tx('LAUNCH', x + pad + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + pad, y + ph - Math.max(14 * k, ph * 0.13), FC(cz, 700), fg, 'left', 'alphabetic', 1, cz * 0.14);
}

export function draw(t, { w, h, port }) {
  const d = new Date(),
    hh = p2(d.getHours()),
    mm = p2(d.getMinutes()),
    ss = p2(d.getSeconds()),
    on = O(),
    off = O(0.1);
  if (!port) {
    const m = 64,
      ny = h - 70,
      // everything but the digits, at scale k: the label, the plate row, the warning row, the gaps; the digits as
      // large as the width allows and the height leaves
      fixed = 60 + 30 + 40 + 140 + 40 + 44,
      dw = ((w - 2 * m) * 0.86) / 4.7,
      kOf = d => Math.max(0.8, Math.min(1.25, d / 270));
    // the largest dh (up to dw) whose block fits: dh + fixed × k(dh) grows with dh, so halve the interval
    let lo = 120,
      hi = Math.max(120, dw);
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2;
      if (mid + fixed * kOf(mid) <= ny - 60 - m) lo = mid;
      else hi = mid;
    }
    const dh = lo;
    const DW = dh * 4.7,
      x0 = (w - DW) / 2,
      k = kOf(dh),
      blockH = fixed * k + dh,
      y0 = m + Math.max(0, (ny - 60 - m - blockH) * 0.5);
    let y = y0;
    label(x0, y, 40 * k);
    tx('NERV // MAGI SYSTEM', x0 + DW, y + 32 * k, FB(18 * k, 800), O(0.8), 'right', 'middle', 1, 3 * k);
    y += 60 * k + 30 * k;
    seven(`${hh}:${mm}:${ss}`, x0, y, dh, on, off);
    y += dh + 40 * k;
    // the plate and, beside it, the checkboxes
    const bo = { z: 24 * k, c: O(), dir: 'col' },
      bx = boxesW(bo),
      pw = Math.min(DW - bx.w - 60 * k, DW * 0.62),
      ph = 140 * k;
    plate(x0, y, pw, ph, k);
    boxes(x0 + DW - bx.w, y + ph / 2 - bx.h / 2 + 24 * k * 0.65, bo);
    y += ph + 40 * k;
    // the warning, ruled in red across the readout's width
    const wz = Math.min(28 * k, (28 * k * DW) / warnRow(0, 0, 28 * k, false));
    warnRow(x0 + DW / 2, y + 22 * k, wz, true, 'center');
    note(w / 2, ny, w - 2 * m, 15, O(0.6), 'center');
    return;
  }
  // portrait: the stack (or one line on a short screen), the plate, the checkboxes, the warning stacked
  const m = 60,
    W0 = w - 2 * m,
    ny = h - 116,
    wsH = warnStack(w / 2, 0, 56, W0, false),
    fixed = 56 + 36 + 46 + 190 + 44 + 56 + 60 + wsH,
    room = ny - 60 - m - fixed,
    d3 = Math.min(440, (room - 60) / 3),
    three = d3 >= 230,
    dh = three ? d3 : Math.min(W0 / 4.7, room),
    digH = three ? dh * 3 + 60 : dh;
  let y = m + Math.max(0, (room - digH) * 0.35);
  label(m, y, 40);
  y += 56 + 36;
  if (three) {
    const pw = dh * 1.18,
      lw = 170,
      x = (w - pw - 36 - lw) / 2;
    [
      [hh, '時', 'HOUR'],
      [mm, '分', 'MIN'],
      [ss, '秒', 'SEC'],
    ].forEach(([v, j, e]) => {
      seven(v, x, y, dh, on, off);
      tx(j, x + pw + 36, y + dh * 0.62, FM(Math.min(96, dh * 0.34)), on, 'left', 'alphabetic');
      tx(e, x + pw + 40, y + dh * 0.62 + 52, FB(30, 900), on, 'left', 'alphabetic', 1, 3);
      y += dh + 30;
    });
    y += 16;
  } else {
    seven(`${hh}:${mm}:${ss}`, w / 2, y, dh, on, off, 'center');
    y += dh + 46;
  }
  plate(m, y, W0, 190, 1);
  y += 190 + 44;
  boxes(w / 2, y + 26, { z: 40, c: O(), al: 'center' });
  y += 56 + 60;
  warnStack(w / 2, Math.max(y, ny - 70 - wsH), 56, W0);
  note(w / 2, ny, W0, 20, O(0.6), 'center');
}
