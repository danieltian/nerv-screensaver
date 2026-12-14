/* 15 LIFT SHAFT (the launch elevator of the sortie sequence, drawn flat as on the route boards): one tall shaft, its
   rails and its depth marks up from 第7ケージ at -1200 M, and a carriage rising slowly up it on twos to hold under the
   top, where the LAUNCH plate is the shaft's exit. Beside the shaft, the checkboxes; the warning in a red block over
   the note. */
import { quant } from '../../core/util.js';
import {
  CTA,
  EN,
  FB,
  FC,
  FM,
  FR,
  JP,
  O,
  RED,
  RM,
  SR,
  X,
  boxes,
  fb,
  fitz,
  fm,
  hit,
  hov,
  ln,
  note,
  pen,
  tx,
  wd,
} from './kit.js';

const DEPTH = 1200;

// the LAUNCH plate: accent, black type, inverted while the pointer is on it
function plate(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = h * 0.17;
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
  } else FR(x, y, w, h, O());
  const cz = Math.max(16, Math.min(26, h * 0.12)),
    lz0 = (h - 2 * p - cz * 1.6) / 0.76,
    kw = wd('起動', FM(lz0 * 0.82)),
    lw = wd('LAUNCH', FB(lz0, 900), 1, lz0 * 0.03),
    k = Math.min(1, (w - 2 * p) / (kw + lz0 * 0.25 + lw)),
    lz = lz0 * k,
    base = y + p + lz * 0.76;
  tx('起動', x + p, base, FM(lz * 0.82), ink, 'left', 'alphabetic');
  tx('LAUNCH', x + p + kw * k + lz * 0.25, base, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  tx(CTA(), x + p, y + h - p, FC(cz, 700), ink, 'left', 'alphabetic', 1, cz * 0.14);
}

// the shaft from y0 (the plate's underside) down to y1 (the cage), its centre at sx and half its width rw; fz the
// marks' type size. The carriage's depth is read out to the right of the rails.
function shaft(t, sx, y0, y1, rw, fz) {
  const c = O(),
    d2y = d => y0 + (d / DEPTH) * (y1 - y0);
  // the ties across the shaft every 100 M, then the rails over them
  pen(O(0.22), 2);
  for (let d = 100; d < DEPTH; d += 100) ln(sx - rw, d2y(d), sx + rw, d2y(d));
  pen(c, 6);
  ln(sx - rw, y0, sx - rw, y1);
  ln(sx + rw, y0, sx + rw, y1);
  pen(O(0.45), 2);
  ln(sx - rw + 12, y0, sx - rw + 12, y1);
  ln(sx + rw - 12, y0, sx + rw - 12, y1);
  // the depth marks on the left, named each 200 M
  pen(O(0.8), 2.5);
  for (let d = 0; d <= DEPTH; d += 100) {
    const y = d2y(d),
      big = d % 200 === 0;
    ln(sx - rw - (big ? rw * 0.55 : rw * 0.3), y, sx - rw - 3, y);
    if (big && d > 0 && d < DEPTH)
      tx(
        '-' + String(d).padStart(4, '0') + ' M',
        sx - rw - rw * 0.75,
        y,
        FC(fz, 700),
        O(0.85),
        'right',
        'middle',
        1,
        1
      );
  }
  // the cage at the foot, named under it
  FR(sx - rw - 14, y1, rw * 2 + 28, 8, c);
  tx('第7ケージ', sx, y1 + 14 + fz * 1.2, FM(fz * 1.25), c, 'center', 'alphabetic');
  tx('CAGE 07  ·  -1200 M', sx, y1 + 20 + fz * 2.5, FC(fz * 0.85, 700), O(0.8), 'center', 'alphabetic', 1, 1.5);
  // the carriage, rising on twos over 8 s to hold just under the plate (there from the start with reduced motion)
  const u = RM ? 1 : Math.min(1, quant(t, 12) / 8),
    e = 1 - Math.pow(1 - u, 3),
    ch = rw * 1.9,
    cy = y1 - 10 - ch - e * (y1 - y0 - ch - 28),
    dep = Math.max(0, Math.round((DEPTH * (cy + ch / 2 - y0)) / (y1 - y0) / 10) * 10),
    cw = rw * 2 - 34;
  FR(sx - cw / 2, cy, cw, ch, c);
  tx('07', sx, cy + ch * 0.56, FB(Math.min(cw * 0.42, ch * 0.4), 900), '#000', 'center', 'middle', 1, 1);
  const rx = sx + rw + rw * 0.3,
    ry = cy + ch / 2;
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(rx, ry);
  X.lineTo(rx + fz * 0.8, ry - fz * 0.5);
  X.lineTo(rx + fz * 0.8, ry + fz * 0.5);
  X.closePath();
  X.fill();
  tx('-' + String(dep).padStart(4, '0') + ' M', rx + fz * 1.15, ry + 1, FB(fz * 1.1, 900), c, 'left', 'middle', 1, 1);
}

// the warning as a red block: 癲癇警告 black on red, EPILEPSY WARNING, the flashing-lights line (in two if narrow);
// fitted to mw; returns its height (or only measures it)
function warnBlock(x, y, mw, z, draw = true) {
  const kz = fitz(JP, fm, mw * 0.9, z, 1, 0.08),
    kh = kz * 1.4,
    ez = fitz(EN, fb, mw, z * 0.62, 1, 0.05),
    one = fitz('CONTAINS FLASHING LIGHTS AND STROBE EFFECTS', fb, mw, z * 0.36, 1, 0.06),
    two = one < z * 0.3,
    lz = two ? fitz('CONTAINS FLASHING LIGHTS', fb, mw, z * 0.36, 1, 0.06) : one,
    hh = kh + ez * 0.3 + ez * 0.72 + lz * 0.9 + lz * 0.72 + (two ? lz * 1.35 : 0);
  if (!draw) return hh;
  FR(x, y, wd(JP, FM(kz), 1, kz * 0.08) + kz * 0.5, kh, RED);
  tx(JP, x + kz * 0.25, y + kh / 2 + kz * 0.05, FM(kz), '#000', 'left', 'middle', 1, kz * 0.08);
  let yy = y + kh + ez * 0.3 + ez * 0.72;
  tx(EN, x, yy, FB(ez, 900), RED, 'left', 'alphabetic', 1, ez * 0.05);
  yy += lz * 0.9 + lz * 0.72;
  if (!two)
    tx('CONTAINS FLASHING LIGHTS AND STROBE EFFECTS', x, yy, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  else {
    tx('CONTAINS FLASHING LIGHTS', x, yy, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
    tx('AND STROBE EFFECTS', x, yy + lz * 1.35, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  }
  return hh;
}

export function draw(t, { w, h, port }) {
  const m = port ? 44 : 56,
    nz = port ? 18 : 15,
    CW = Math.min(w - 2 * m, 1400),
    x0 = (w - CW) / 2,
    ph = port ? 230 : Math.min(210, h * 0.22),
    rw = port ? 48 : 58,
    fz = port ? 21 : 19,
    sx = x0 + (port ? 150 : 190),
    px = port ? x0 : sx - rw - 40,
    sb = h - m - (port ? nz * 2.45 + 50 : 0) - fz * 3.2 - 30;
  plate(px, m, x0 + CW - px, ph);
  shaft(t, sx, m + ph, sb, rw, fz);
  // beside the shaft: AUDIO and the checkboxes at the top, the warning and the note at the foot
  const rx = sx + rw + (port ? 170 : 220),
    rcw = x0 + CW - rx,
    top = m + ph + (port ? 70 : 64),
    bz = port ? 34 : 28;
  tx('音響設定 // AUDIO', rx, top, FB(port ? 19 : 17, 800), O(0.8), 'left', 'alphabetic', 1, 3);
  boxes(rx, top + bz * 1.9, { z: bz, c: O(), dir: 'col' });
  const wz = port ? 84 : 70,
    wh = warnBlock(rx, 0, rcw, wz, false);
  if (port) {
    warnBlock(rx, sb - wh, rcw, wz);
    note(w / 2, h - m - nz * 1.45, w - 2 * m, nz, O(0.6), 'center');
  } else {
    const ny = h - m - nz * 1.45;
    warnBlock(rx, ny - nz * 3.4 - wh, rcw, wz);
    note(rx, ny, rcw, nz, O(0.6));
  }
}
