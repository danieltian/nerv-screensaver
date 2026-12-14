/* 32 KEYPAD (the code entry of the self-destruct and PASSWORD screens, drawn as a flat pad): a display over a numeric
   keypad, 1 to 9, a double-width 0 and CLR, outlined; 6, 9 and 6 are pressed in turn as the screen comes on and the
   display reads CODE 696 in seven-segment digits. The wide ENTER key under the pad is LAUNCH (起動 LAUNCH, inverted
   while the pointer is on it). The checkboxes beside the display, the warning beside the pad (under it on a tall
   screen), the note at the foot. */
import { seven } from '../../core/draw.js';
import {
  CTA,
  EN,
  FB,
  FL,
  FM,
  FR,
  JP,
  O,
  RED,
  RM,
  SR,
  TOUCH,
  boxes,
  boxesW,
  fb,
  fitz,
  fm,
  hit,
  hov,
  key,
  keyW,
  note,
  tx,
  warnStack,
  wd,
} from './kit.js';

const CODE = '696',
  T = [0.45, 0.85, 1.25], // when each digit is pressed
  PRESS = 0.22; // how long a key stays down
// how many digits are in, and the key down now (its label), at t
function typed(t) {
  if (RM) return { n: 3, down: '' };
  const n = T.filter(v => t >= v).length,
    down = n && t - T[n - 1] < PRESS ? CODE[n - 1] : '';
  return { n, down };
}

// the display: outlined, 暗号 CODE boxed at its top left, the code's four places in seven-segment digits at the right
function display(x, y, dw, dh, t) {
  const c = O(),
    p = Math.min(dh * 0.14, 22);
  SR(x + 1.25, y + 1.25, dw - 2.5, dh - 2.5, c, 2.5);
  const lz = Math.max(15, Math.min(26, dh * 0.15)),
    jf = FM(lz),
    ef = FB(lz * 0.68, 900),
    lw = wd('暗号', jf) + lz * 0.4 + wd('CODE', ef, 1, lz * 0.08) + lz * 0.9;
  FR(x + p, y + p, lw, lz * 1.5, c);
  tx('暗号', x + p + lz * 0.45, y + p + lz * 0.78, jf, '#000', 'left', 'middle');
  tx('CODE', x + p + lz * 0.85 + wd('暗号', jf), y + p + lz * 0.8, ef, '#000', 'left', 'middle', 1, lz * 0.08);
  // the digits: as tall as the display, right of the label, the empty places' segments unlit
  const { n } = typed(t),
    dg = Math.min(dh - 2 * p, (dw - 3 * p - lw) / 2.7),
    adv = dg * 0.66,
    xr = x + dw - p - dg * 0.05,
    yd = y + dh - p - dg,
    off = O(0.1);
  for (let i = 0; i < 4; i++) {
    const xi = xr - (4 - i) * adv + dg * 0.14,
      ch = i === 0 || i > n ? '8' : CODE[i - 1],
      lit = i > 0 && i <= n;
    seven(ch, xi, yd, dg, lit ? c : off, off);
  }
}

// the pad: 1–9, a double-width 0 and CLR; the key pressed now filled
function pad(x, y, kw, kh, g, t) {
  const c = O(),
    { down } = typed(t),
    K = [
      ['1', 0, 0, 1],
      ['2', 1, 0, 1],
      ['3', 2, 0, 1],
      ['4', 0, 1, 1],
      ['5', 1, 1, 1],
      ['6', 2, 1, 1],
      ['7', 0, 2, 1],
      ['8', 1, 2, 1],
      ['9', 2, 2, 1],
      ['0', 0, 3, 2],
      ['CLR', 2, 3, 1],
    ];
  for (const [l, i, j, s] of K) {
    const kx = x + i * (kw + g),
      ky = y + j * (kh + g),
      ww = kw * s + g * (s - 1),
      on = l === down,
      ink = on ? '#000' : c;
    if (on) FR(kx, ky, ww, kh, c);
    else SR(kx + 1.25, ky + 1.25, ww - 2.5, kh - 2.5, c, 2.5);
    const z = l === 'CLR' ? Math.min(kh * 0.36, kw * 0.3) : kh * 0.52;
    tx(l, kx + ww / 2, ky + kh / 2 + z * 0.05, FB(z, 900), ink, 'center', 'middle', 1, z * 0.04);
  }
}

// the ENTER key, which is LAUNCH: accent, black type (起動 LAUNCH, the click line, ENTER at the right); inverted
// while the pointer is on it
function enter(x, y, ew, eh) {
  const on = hov('go'),
    ink = on ? O() : '#000';
  hit('go', x, y, ew, eh);
  if (on) {
    FR(x, y, ew, eh, '#000');
    SR(x + 2.5, y + 2.5, ew - 5, eh - 5, O(), 5);
  } else FR(x, y, ew, eh, O());
  const p = Math.min(eh * 0.16, 28),
    cz = Math.max(15, Math.min(24, eh * 0.15)),
    kz = Math.max(14, Math.min(20, eh * 0.13)),
    kw = keyW('ENTER', '', kz) - (TOUCH ? 0 : kz),
    tot = z => wd('起動', FM(z * 0.82)) + z * 0.28 + wd('LAUNCH', FB(z, 900), 1, z * 0.03),
    z0 = (eh - 2 * p - cz * 1.5) / 0.74,
    z = Math.min(z0, (z0 * (ew - 2 * p)) / tot(z0)),
    base = y + p + z * 0.74,
    cf = Math.min(
      cz,
      fitz(CTA(), q => FB(q, 800), ew - 2 * p - (kw ? kw + p : 0), cz, 1, 0.12)
    );
  tx('起動', x + p, base, FM(z * 0.82), ink, 'left', 'alphabetic');
  tx('LAUNCH', x + p + wd('起動', FM(z * 0.82)) + z * 0.28, base, FB(z, 900), ink, 'left', 'alphabetic', 1, z * 0.03);
  tx(CTA(), x + p, y + eh - p, FB(cf, 800), ink, 'left', 'alphabetic', 1, cf * 0.12);
  if (kw) key('ENTER', '', x + ew - p - kw, y + eh - p - kz * 0.62, kz, ink);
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
    ny = h - m + 8 - nz * 1.45;
  note(w / 2, ny, w - (port ? 56 : 2 * m), nz, O(0.6), 'center');
  const top = m,
    bot = ny - nz - (port ? 50 : 40);
  if (!port && h / w < 0.95) {
    // the display, the pad and ENTER in a column of key heights u (8.2 u high, 5.98 u wide: the keys 1.9 u wide);
    // the checkboxes level with the display at the right, the warning level with ENTER's foot
    const u = Math.min(130, (bot - top) / 8.2, (w - 2 * m - 100 - 560) / 5.98),
      g = u * 0.14,
      kw = u * 1.9,
      PW = 3 * kw + 2 * g,
      dh = u * 1.6,
      eh = u * 1.75,
      colW = Math.min(900, w - 2 * m - 100 - PW),
      x0 = (w - (PW + 100 + colW)) / 2,
      bh = 8.2 * u,
      y0 = top + (bot - top - bh) / 2,
      colX = x0 + PW + 100;
    display(x0, y0, PW, dh, t);
    pad(x0, y0 + dh + g * 2, kw, u, g, t);
    const ey = y0 + dh + g * 2 + 4 * u + 3 * g + g * 2;
    enter(x0, ey, PW, eh);
    const bz = Math.max(26, Math.min(34, u * 0.32)),
      bo = { z: bz, c: O(), dir: 'col' },
      bb = boxesW(bo);
    boxes(colX, y0 + dh / 2 - bb.h / 2 + bz * 0.65, bo);
    // the warning, larger, in the middle of the room between the checkboxes and ENTER's foot
    const wz = Math.min(110, u * 1.05),
      wh = warnBlock(colX, 0, colW, wz, false),
      wt = y0 + dh / 2 + bb.h / 2 + 50;
    warnBlock(colX, Math.max(wt, wt + (ey + eh - wt - wh) / 2), colW, wz);
    return;
  }
  // portrait (and a squarer screen): the display with the checkboxes beside it, the pad as wide as the screen (or
  // 1000), ENTER, the warning stacked
  const cw = Math.min(w - 2 * m, 1000),
    x0 = (w - cw) / 2,
    wz = h < 1300 ? 44 : 54,
    wh = warnStack(w / 2, 0, wz, cw, false),
    // in key heights: the display 1.6, the gap 0.28, the pad 4.42, the gap 0.28, ENTER 1.5; then the warning
    u = Math.max(60, Math.min(150, (bot - top - wh - 60) / 8.08)),
    spare = Math.max(0, bot - top - wh - 60 - 8.08 * u),
    gp = 60 + spare * 0.4,
    g = u * 0.14,
    kw = (cw - 2 * g) / 3,
    dh = u * 1.6,
    eh = u * 1.5,
    bz = 34,
    bo = { z: bz, c: O(), dir: 'col' },
    bb = boxesW(bo),
    dw = cw - bb.w - 50;
  let y = top + spare * 0.3;
  display(x0, y, dw, dh, t);
  boxes(x0 + cw - bb.w, y + dh / 2 - bb.h / 2 + bz * 0.65, bo);
  y += dh + g * 2;
  pad(x0, y, kw, u, g, t);
  y += 4 * u + 3 * g + g * 2;
  enter(x0, y, cw, eh);
  y += eh + gp;
  warnStack(w / 2, y, wz, cw);
}
