/* 29 RADAR (the wide-area search scope of the Angel-approach screens, drawn flat and bare): one circular scope straight
   on, two range rings, a crosshair and a sweep line stepping round on twos, once every eight seconds; a single blip
   holds still, and its leader runs to the LAUNCH plate, which is its label. Beside the scope (under it on a tall
   screen) the checkboxes and the warning, well away from the sweep; the note at the foot. */
import { quant } from '../../core/util.js';
import {
  CTA,
  EN,
  FB,
  FC,
  FL,
  FM,
  FR,
  JP,
  O,
  RED,
  RM,
  SR,
  X,
  boxes,
  boxesW,
  fb,
  fc,
  fitz,
  fm,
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

const TAU = Math.PI * 2;

// the scope: rings, crosshair, ticks, the sweep (and a flat wedge behind it), the blip at (bx, by)
function scope(t, cx, cy, R, bx, by) {
  // the sweep: a quarter turn every 2 s, stepping on twos (held still with reduced motion)
  const a = RM ? -Math.PI / 2 + 2.2 : -Math.PI / 2 + (quant(t, 12) / 8) * TAU,
    wedge = 0.5;
  X.fillStyle = O(0.09);
  X.beginPath();
  X.moveTo(cx, cy);
  X.arc(cx, cy, R, a - wedge, a);
  X.closePath();
  X.fill();
  // the crosshair, past the ring a little, and the ticks every 30°
  pen(O(0.42), 1.5);
  ln(cx - R * 1.06, cy, cx + R * 1.06, cy);
  ln(cx, cy - R * 1.06, cx, cy + R * 1.06);
  pen(O(0.8), 2.5);
  for (let k = 0; k < 12; k++) {
    if (k % 3 === 0) continue;
    const u = (k * TAU) / 12,
      c = Math.cos(u),
      s = Math.sin(u);
    ln(cx + c * R, cy + s * R, cx + c * R * 1.05, cy + s * R * 1.05);
  }
  // the rings
  pen(O(0.55), 2);
  X.beginPath();
  X.arc(cx, cy, R * 0.5, 0, TAU);
  X.stroke();
  pen(O(), 3.5);
  X.beginPath();
  X.arc(cx, cy, R, 0, TAU);
  X.stroke();
  // the ranges, on the vertical
  const rz = Math.max(14, R * 0.045);
  tx('10 KM', cx + rz * 0.5, cy - R * 0.5 - rz * 0.5, FC(rz, 700), O(0.7), 'left', 'alphabetic', 1, 1);
  tx('20 KM', cx + rz * 0.5, cy - R - rz * 0.5, FC(rz, 700), O(0.7), 'left', 'alphabetic', 1, 1);
  // the sweep line, and the centre
  pen(O(), 3);
  ln(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R);
  const q = R * 0.025;
  FR(cx - q, cy - q, 2 * q, 2 * q, O());
  // the blip: a square in a bracket
  const bq = R * 0.024,
    bb = R * 0.06;
  FR(bx - bq, by - bq, 2 * bq, 2 * bq, O());
  SR(bx - bb, by - bb, 2 * bb, 2 * bb, O(), 2.5);
  return bb;
}

// the scope's name, boxed: 広域索敵 WIDE AREA SEARCH; returns its height
function label(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.62, 900),
    jw = wd('広域索敵', jf),
    ew = wd('WIDE AREA SEARCH', ef, 1, z * 0.08),
    bw = jw + ew + z * 1.4,
    bh = z * 1.55;
  SR(x + 1, y + 1, bw - 2, bh - 2, O(), 2);
  tx('広域索敵', x + z * 0.45, y + bh / 2 + z * 0.04, jf, O(), 'left', 'middle');
  tx('WIDE AREA SEARCH', x + z * 0.95 + jw, y + bh / 2 + z * 0.05, ef, O(), 'left', 'middle', 1, z * 0.08);
  return bh;
}

// the LAUNCH plate: flat accent, black type, the click line under; inverted while the pointer is on it
function plate(x, y, pw, ph) {
  const on = hov('go'),
    fg = on ? O() : '#000';
  hit('go', x, y, pw, ph);
  if (on) {
    FR(x, y, pw, ph, '#000');
    SR(x + 2.5, y + 2.5, pw - 5, ph - 5, O(), 5);
  } else FR(x, y, pw, ph, O());
  const pad = Math.min(30, pw * 0.06, ph * 0.16),
    kf = z => FM(z * 0.8),
    tot = z => wd('起動', kf(z)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
    cz = Math.max(15, Math.min(24, ph * 0.12)),
    z0 = Math.min((ph - 2 * pad - cz * 1.7) / 0.76, 150),
    lz = Math.min(z0, (z0 * (pw - 2 * pad)) / tot(z0)),
    base = y + pad + (ph - 2 * pad - cz * 1.7) / 2 + lz * 0.38,
    cf = Math.min(
      cz,
      fitz(CTA(), z => FB(z, 800), pw - 2 * pad, cz, 1, 0.12)
    );
  tx('起動', x + pad, base, kf(lz), fg);
  tx('LAUNCH', x + pad + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + pad, y + ph - pad, FB(cf, 800), fg, 'left', 'alphabetic', 1, cf * 0.12);
}

// the warning as a block, left-aligned: 癲癇警告 black on red, EPILEPSY WARNING, the flashing-lights line (in two if
// narrow); fitted to mw; returns its height (or only measures it)
function warnBlock(x, y, mw, z, draw = true) {
  const kz = fitz(JP, fm, mw * 0.9, z, 1, 0.08),
    kh = kz * 1.4,
    ez = fitz(EN, fb, mw, z * 0.6, 1, 0.05),
    one = fitz(FL, fb, mw, z * 0.34, 1, 0.06),
    two = one < z * 0.28,
    L1 = 'CONTAINS FLASHING LIGHTS',
    lz = two ? fitz(L1, fb, mw, z * 0.34, 1, 0.06) : one,
    hh = kh + ez * 0.35 + ez * 0.72 + lz * 0.9 + lz * 0.72 + (two ? lz * 1.35 : 0);
  if (!draw) return hh;
  FR(x, y, wd(JP, FM(kz), 1, kz * 0.08) + kz * 0.5, kh, RED);
  tx(JP, x + kz * 0.25, y + kh / 2 + kz * 0.05, FM(kz), '#000', 'left', 'middle', 1, kz * 0.08);
  let yy = y + kh + ez * 0.35 + ez * 0.72;
  tx(EN, x, yy, FB(ez, 900), RED, 'left', 'alphabetic', 1, ez * 0.05);
  yy += lz * 0.9 + lz * 0.72;
  if (!two) tx(FL, x, yy, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  else {
    tx(L1, x, yy, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
    tx('AND STROBE EFFECTS', x, yy + lz * 1.35, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  }
  return hh;
}

export function draw(t, { w, h, port }) {
  const m = port ? 48 : 56,
    nz = port ? 18 : 15,
    ny = h - m + 8 - nz * 1.45; // the note's first line
  note(w / 2, ny, w - (port ? 56 : 2 * m), nz, O(0.6), 'center');
  const bot = ny - nz - (port ? 44 : 34); // the content's foot
  if (!port && w / h >= 1.4) {
    // side by side: the scope at the left, the plate (level with the blip), the checkboxes and the warning at the right
    const gap = 110,
      colMin = 560,
      R = Math.min((bot - m - 8) / 2, (w - 2 * m - gap - colMin) / 2),
      colW = Math.min(820, w - 2 * m - gap - 2 * R),
      gx = (w - (2 * R + gap + colW)) / 2,
      cx = gx + R,
      cy = m + 4 + (bot - m - 8) / 2,
      colX = gx + 2 * R + gap,
      // the column's parts, top to bottom: the plate (its middle level with the blip), the checkboxes, the warning
      bo = { z: 26, c: O(), dir: 'row' },
      bx = boxesW(bo),
      bcol = bx.w > colW,
      bh = boxesW({ ...bo, dir: bcol ? 'col' : 'row' }).h,
      wz = 86,
      wh = warnBlock(colX, 0, colW, wz, false),
      ph = Math.min(210, Math.max(150, (bot - m) * 0.24)),
      rb = R * 0.62,
      // the plate's middle level with a blip up and to the right, unless the rest needs it higher
      py = Math.max(m + 60, Math.min(cy - R * 0.38 - ph / 2, bot - wh - 56 - bh - 52 - ph)),
      by = Math.max(cy - rb * 0.95, Math.min(cy + rb * 0.95, py + ph / 2)),
      bxp = cx + Math.sqrt(Math.max(0, rb * rb - (by - cy) * (by - cy)));
    label(colX, m - 6, 22);
    const bb = scope(t, cx, cy, R, bxp, by);
    pen(O(), 2);
    ln(bxp + bb, by, colX, by);
    plate(colX, py, colW, ph);
    let y = py + ph + 52;
    boxes(colX, y + bh / 2 - (bcol ? bh / 2 - 26 * 0.65 : 0), { ...bo, dir: bcol ? 'col' : 'row' });
    y += bh;
    warnBlock(colX, Math.max(y + 56, bot - wh), colW, wz);
    return;
  }
  // stacked: the name, the scope, the plate under it (the blip's leader dropping to it), the checkboxes, the warning;
  // all but the scope made smaller (to 0.7) where the height leaves the scope too small
  const cw = Math.min(w - 2 * m, 1100),
    x0 = (w - cw) / 2,
    rowZ = Math.min(30, (30 * cw) / warnRow(0, 0, 30, false)),
    row = !port && rowZ >= 22,
    Rt = Math.min(cw / 2 - 20, port ? 300 : 340);
  let L;
  for (let k = 1; ; k -= 0.05) {
    const lz = (port ? 26 : 22) * Math.max(k, 0.85),
      wz = (port ? 56 : 50) * k,
      bo = { z: (port ? 38 : 28) * Math.max(k, 0.8), c: O(), al: 'center' },
      gaps = [30, 50, 44, 50].map(v => v * k),
      fixed =
        lz * 1.55 +
        (port ? 200 : 180) * k +
        boxesW(bo).h +
        (row ? rowZ * 1.6 : warnStack(w / 2, 0, wz, cw, false)) +
        gaps.reduce((a, b) => a + b);
    L = { k, lz, wz, bo, gaps, fixed, R: Math.min(cw / 2 - 20, (bot - m - fixed) / 2) };
    if (L.R >= Rt || k <= 0.71) break;
  }
  const { k, lz, wz, bo, gaps, fixed } = L,
    R = Math.max(110, L.R),
    spare = Math.max(0, bot - m - fixed - 2 * R),
    g = gaps.map(v => v + spare / gaps.length),
    ph = (port ? 200 : 180) * k,
    bh = boxesW(bo).h;
  let y = m;
  label(x0, y, lz);
  y += lz * 1.55 + g[0];
  const cx = w / 2,
    cy = y + R,
    bxp = cx + R * 0.36,
    byp = cy + Math.sqrt(R * 0.62 * R * 0.62 - R * 0.36 * R * 0.36);
  const bb = scope(t, cx, cy, R, bxp, byp);
  y += 2 * R + g[1];
  pen(O(), 2);
  ln(bxp, byp + bb, bxp, y);
  plate(x0, y, cw, ph);
  y += ph + g[2];
  boxes(w / 2, y + bh / 2, bo);
  y += bh + g[3];
  if (row) warnRow(w / 2, y + rowZ * 0.8, rowZ, true, 'center');
  else warnStack(w / 2, y, wz, cw);
}
