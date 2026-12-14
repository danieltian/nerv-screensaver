/* 01 SIGN-ON (the PASSWORD screen, 72833): one line on black, 起動 LAUNCH and a block cursor blinking once a second;
   the click line and the checkboxes under it; the warning ruled along the foot (stacked on a tall screen). */
import { flip } from '../../core/util.js';
import {
  CTA,
  FB,
  FC,
  FM,
  FR,
  O,
  RED,
  RM,
  boxes,
  boxesW,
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

export function draw(t, { w, h, port }) {
  const m = port ? 60 : 64;
  tx('特務機関ネルフ', m, m + 26, FM(28), O());
  tx('NERV // MAGI SYSTEM', m, m + 54, FB(15, 800), O(0.8), 'left', 'alphabetic', 1, 3);
  // the line: 起動 LAUNCH and the cursor, as large as the width allows
  let z = port ? 124 : 132;
  const parts = () => {
    const kf = FM(z * 0.8),
      lf = FB(z, 900),
      ls = z * 0.05,
      kw = wd('起動', kf),
      lw = wd('LAUNCH', lf, 1, ls),
      g = z * 0.3,
      cw = z * 0.42;
    return { kf, lf, ls, kw, lw, g, cw, tot: kw + g + lw + g * 0.75 + cw };
  };
  let p = parts();
  if (p.tot > w - 2 * m) {
    z *= (w - 2 * m) / p.tot;
    p = parts();
  }
  const sz = port ? 27 : 22,
    bo = { z: port ? 40 : 21, c: O(), al: 'center' },
    bx = boxesW(bo),
    ctaY = z * 0.62, // the click line under the base
    boxY = ctaY + (port ? 110 : 76); // the checkboxes' middle under the base
  // where it all goes: the warning along the foot, the line in the room above it
  let base, wTop;
  if (!port) {
    const wz = Math.min(30, (30 * (w - 2 * m - 140)) / warnRow(0, 0, 30, false)),
      wy = h - 150,
      tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(m, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, w - m, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, h - 74, w - 2 * m, 15, O(0.6), 'center');
    wTop = wy - 40;
    base = Math.min(h * 0.45 + z * 0.36, wTop - boxY - bx.h);
  } else {
    const ny = h - 120,
      sh = warnStack(w / 2, 0, 64, w - 2 * m, false),
      sy = ny - 80 - sh,
      ry = sy - 50;
    pen(RED, 2);
    ln(m, ry, w - m, ry);
    warnStack(w / 2, sy, 64, w - 2 * m);
    note(w / 2, ny, w - 2 * m, 20, O(0.6), 'center');
    // the block (cap height to the checkboxes' foot) centred between the unit's name and the rule
    const top = m + 80,
      bh = z * 0.72 + boxY + bx.h / 2;
    base = top + Math.max(0, (ry - top - bh) / 2) + z * 0.72;
  }
  // the line, inverted while the pointer is on it
  const on = hov('go'),
    x0 = w / 2 - p.tot / 2,
    fg = on ? '#000' : O();
  hit('go', x0 - z * 0.2, base - z * 0.95, p.tot + z * 0.4, z * 0.95 + ctaY + sz * 0.6);
  if (on) FR(x0 - z * 0.2, base - z * 0.95, p.tot + z * 0.4, z * 1.2, O());
  let x = x0;
  tx('起動', x, base, p.kf, fg);
  x += p.kw + p.g;
  tx('LAUNCH', x, base, p.lf, fg, 'left', 'alphabetic', 1, p.ls);
  x += p.lw + p.g * 0.75;
  if (RM || flip(t, 2)) FR(x, base - z * 0.72, p.cw, z * 0.72, fg);
  tx(CTA(), w / 2, base + ctaY, FC(sz, 700), O(0.85), 'center', 'alphabetic', 1, sz * 0.14);
  boxes(w / 2, base + boxY, bo);
}
