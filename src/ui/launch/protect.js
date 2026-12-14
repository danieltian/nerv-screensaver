/* 19 PROTECT 696 (the TYPE-B defence screen, 16327: rings closing on the MAGI, a boxed label over them at the corner,
   PROTECT NO. 666, which this project shows as 696): nested flat frames, straight on, stepping in on twos from the
   screen's edge to lock round the centre; inside the lock PROTECT // CODE 696 over the 起動 LAUNCH plate that lifts
   it (with the pointer on it the plate inverts and the frames step back out to the edge), the checkboxes and the
   warning; the note under the frames. */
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
  boxesW,
  fitz,
  hit,
  hov,
  note,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

// how far the lock is closed: it steps in over the first second; with the pointer on LAUNCH it steps back out
let hv = false,
  ht = -1e9;
function shut(t) {
  const on = hov('go');
  if (on !== hv) {
    hv = on;
    ht = t;
  }
  if (t < ht) ht = -1e9; // the design came on again
  const c = RM ? 1 : Math.min(1, quant(t, 12) / 1.1),
    u = RM ? 1 : Math.min(1, quant(t - ht, 12) / 0.25),
    open = on ? u : 1 - u;
  return (1 - (1 - c) ** 2) * (1 - 0.72 * open);
}

// the rings: n, then the centre box, each g in from the last at rest (s the closing, 0 all at the edge); heavy and
// thin in turn
const LW = [8, 2.5, 5, 2.5, 4, 2.5, 6];
function rings(x, y, fw, fh, g, s, n) {
  X.lineJoin = 'miter';
  for (let i = 0; i <= n; i++) {
    const d = i * g * s,
      lw = i === n ? 6 : LW[i % LW.length];
    SR(x + d + lw / 2, y + d + lw / 2, fw - 2 * d - lw, fh - 2 * d - lw, lw < 3 ? O(0.5) : O(), lw);
  }
}

// the corner label over the rings: B型防壁 and TYPE-B DEFENSE // MAGI-01, black with an outline
function corner(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.56, 900),
    jw = wd('B型防壁', jf),
    ew = wd('TYPE-B DEFENSE // MAGI-01', ef, 1, z * 0.08),
    bw = Math.max(jw, ew) + z * 0.9,
    bh = z * 2.35;
  FR(x, y, bw, bh, '#000');
  SR(x + 1.5, y + 1.5, bw - 3, bh - 3, O(), 3);
  tx('B型防壁', x + z * 0.45, y + z * 1.05, jf, O(), 'left', 'alphabetic');
  tx('TYPE-B DEFENSE // MAGI-01', x + z * 0.45, y + z * 1.85, ef, O(), 'left', 'alphabetic', 1, z * 0.08);
}

// PROTECT // CODE 696: the word, then CODE, then 696 black in a flat box; in one line (z the word's size) or two
// (the word over the code, on a narrow screen); measure: its { w, h }, or drawn from the top y, centred on cx
function protect(cx, y, z, two, measure = false) {
  const z2 = two ? z * 0.7 : z,
    pf = FB(z, 900),
    cf = FB(z2 * (two ? 0.5 : 0.4), 900),
    pw = wd('PROTECT', pf, 1, z * 0.02),
    cw = wd('// CODE', cf, 1, z2 * 0.06),
    dw = wd('696', FB(z2, 900), 1, z2 * 0.02) + z2 * 0.36,
    l2 = cw + z2 * 0.3 + dw;
  if (measure) return two ? { w: Math.max(pw, l2), h: z * 0.73 + z * 0.3 + z2 } : { w: pw + z * 0.3 + l2, h: z };
  let x = cx - (two ? pw : pw + z * 0.3 + l2) / 2,
    b2 = y + (two ? z * 1.03 + z2 * 0.86 : z * 0.86);
  tx('PROTECT', x, two ? y + z * 0.73 : b2, pf, O(), 'left', 'alphabetic', 1, z * 0.02);
  x = two ? cx - l2 / 2 : x + pw + z * 0.3;
  tx('// CODE', x, b2, cf, O(0.85), 'left', 'alphabetic', 1, z2 * 0.06);
  x += cw + z2 * 0.3;
  FR(x, b2 - z2 * 0.86, dw, z2, O());
  tx('696', x + z2 * 0.18, b2, FB(z2, 900), '#000', 'left', 'alphabetic', 1, z2 * 0.02);
}
// the size at which it fits mw, at most z
const pfit = (mw, z, two) => Math.min(z, (z * mw) / protect(0, 0, z, two, true).w);

// the LAUNCH plate: accent, black type; black with an accent frame while the pointer is on it
function plate(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = Math.min(h * 0.17, w * 0.06);
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
  } else FR(x, y, w, h, O());
  const cz = Math.max(17, Math.min(26, h * 0.13)),
    lz0 = (h - 2 * p - cz * 1.7) / 0.76,
    kw = wd('起動', FM(lz0 * 0.82)),
    lw = wd('LAUNCH', FB(lz0, 900), 1, lz0 * 0.03),
    k = Math.min(1, (w - 2 * p) / (kw + lz0 * 0.25 + lw)),
    lz = lz0 * k,
    base = y + p + lz0 * 0.76,
    x0 = x + w / 2 - (kw * k + lz * 0.25 + lw * k) / 2;
  tx('起動', x0, base, FM(lz * 0.82), ink, 'left', 'alphabetic');
  tx('LAUNCH', x0 + kw * k + lz * 0.25, base, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  const c2 = Math.min(
    cz,
    fitz(CTA(), z => FC(z, 700), w - 2 * p, cz, 1, 0.14)
  );
  tx(CTA(), x + w / 2, y + h - p, FC(c2, 700), ink, 'center', 'alphabetic', 1, c2 * 0.14);
}

// the warning in two lines (a short portrait screen): 癲癇警告 boxed and EPILEPSY WARNING, then the flashing-lights
// line in two, centred on cx and fitted to mw; returns the height
function warn2(cx, y, mw, z, draw = true) {
  const kf = FM(z * 1.1),
    kw = wd(JP, kf) + z * 0.8,
    k1 = Math.min(1, mw / (kw + z * 0.7 + wd(EN, FB(z, 900), 1, z * 0.06))),
    zz = z * k1,
    kh = zz * 1.55,
    lz = fitz('CONTAINS FLASHING LIGHTS', s => FB(s, 800), mw, zz * 0.62, 1, 0.06),
    hh = kh + zz * 0.45 + lz * 0.74 + lz * 1.3;
  if (!draw) return hh;
  const kf2 = FM(zz * 1.1),
    kw2 = wd(JP, kf2) + zz * 0.8,
    ew = wd(EN, FB(zz, 900), 1, zz * 0.06),
    x0 = cx - (kw2 + zz * 0.7 + ew) / 2,
    ly = y + kh + zz * 0.45 + lz * 0.74;
  SR(x0 + 1.25, y + 1.25, kw2 - 2.5, kh - 2.5, RED, 2.5);
  tx(JP, x0 + kw2 / 2, y + kh / 2 + zz * 0.06, kf2, RED, 'center', 'middle');
  tx(EN, x0 + kw2 + zz * 0.7, y + kh / 2 + zz * 0.05, FB(zz, 900), RED, 'left', 'middle', 1, zz * 0.06);
  tx('CONTAINS FLASHING LIGHTS', cx, ly, FB(lz, 800), RED, 'center', 'alphabetic', 1, lz * 0.06);
  tx('AND STROBE EFFECTS', cx, ly + lz * 1.3, FB(lz, 800), RED, 'center', 'alphabetic', 1, lz * 0.06);
  return hh;
}

export function draw(t, { w, h, port }) {
  const s = shut(t),
    m = port ? 40 : 48,
    nz = port ? 19 : 15,
    ny = h - m - nz * 1.45 + (port ? 0 : 6),
    fw = w - 2 * m,
    fh = ny - nz - (port ? 34 : 30) - m,
    n = port ? 4 : 5;
  // what the centre holds: the PROTECT line (two on a narrow or squarish screen), the plate, the checkboxes, the
  // warning (in a row on a wide screen, stacked on a tall phone, in two lines between)
  const two = port || w / h < 1.3,
    big = port && h >= 1400,
    cwMin = port ? 600 : 900,
    ph0 = port ? (big ? 210 : 150) : 140,
    bo = { z: port ? 32 : two ? 28 : 24, c: O(), al: 'center' },
    bh = boxesW(bo).h,
    warnW = mw => Math.min(28, (28 * mw) / warnRow(0, 0, 28, false)),
    warnH = mw => (big ? warnStack(0, 0, 54, mw, false) : two ? warn2(0, 0, mw, 38, false) : warnW(mw) * 1.55),
    // the rings' step: as wide as the room round the smallest centre allows
    pz0 = two ? 150 : 100,
    itemsH = protect(0, 0, pfit(cwMin, pz0, two), two, true).h + ph0 + bh + warnH(cwMin),
    g = Math.max(10, Math.min(two ? 40 : 30, (fh - itemsH - 6 * 40) / (2 * n), (fw - cwMin - 2 * 30) / (2 * n))),
    iw = fw - 2 * n * g,
    ih = fh - 2 * n * g,
    pad = Math.max(24, Math.min(48, iw * 0.04)),
    cw = Math.min(iw - 2 * pad, port ? 1e9 : 1000),
    cx = w / 2,
    pz = pfit(cw, pz0, two),
    pH = protect(0, 0, pz, two, true).h,
    wh = warnH(iw - 2 * pad),
    // the plate takes some of the spare height, the rest goes evenly round the items
    free0 = ih - (pH + ph0 + bh + wh) - 6 * 40,
    ph = ph0 + Math.max(0, Math.min(two ? 110 : 30, free0 * 0.4)),
    gap = Math.max(14, (ih - (pH + ph + bh + wh)) / 6);
  rings(m, m, fw, fh, g, s, n);
  corner(m, m, port ? 28 : 26);
  let y = m + n * g + gap * 1.5;
  protect(cx, y, pz, two);
  y += pH + gap;
  plate(cx - cw / 2, y, cw, ph);
  y += ph + gap;
  boxes(cx, y + bh / 2, bo);
  y += bh + gap;
  if (big) warnStack(cx, y, 54, iw - 2 * pad);
  else if (two) warn2(cx, y, iw - 2 * pad, 38);
  else warnRow(cx, y + wh / 2, warnW(iw - 2 * pad), true, 'center');
  note(w / 2, ny, port ? w - 64 : fw, nz, O(0.6), 'center');
}
