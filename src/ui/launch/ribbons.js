/* 12 RIBBONS (the warning tapes run across the bridge's screens in an emergency): two flat red ribbons across the
   screen carrying the epilepsy warning over and over in black, gliding slowly in opposite directions (32 units a
   second; still with reduced motion); 起動 LAUNCH giant between them, the click line; the checkboxes and the note
   under the lower ribbon. */
import { CTA, EN, FB, FC, FL, FM, FR, JP, O, RED, RM, boxes, boxesW, fb, fitz, hit, hov, note, tx, wd } from './kit.js';

const SPEED = 32;
// one ribbon: red, two black rules inside its edges, the warning repeating; dir -1 glides left, 1 right
function ribbon(y, w, rh, t, dir) {
  FR(0, y, w, rh, RED);
  const r = Math.max(2, rh * 0.035),
    e = rh * 0.1;
  FR(0, y + e, w, r, '#000');
  FR(0, y + rh - e - r, w, r, '#000');
  const z = rh * 0.42,
    my = y + rh / 2 + z * 0.04,
    seg = [
      [JP, FM(z * 1.08), 0],
      [EN, FB(z, 900), z * 0.05],
      [FL, FC(z * 1.02, 700), z * 0.09],
    ],
    gap = z * 1.4,
    ws = seg.map(([s, f, ls]) => wd(s, f, 1, ls)),
    P = ws.reduce((a, b) => a + b + gap, 0),
    off = RM ? 0 : (((dir * t * SPEED) % P) + P) % P;
  for (let x = off - P; x < w; x += P) {
    let xx = x;
    seg.forEach(([s, f, ls], i) => {
      if (xx < w && xx + ws[i] > 0) tx(s, xx, my, f, '#000', 'left', 'middle', 1, ls);
      xx += ws[i];
      FR(xx + gap / 2 - z * 0.14, my - z * 0.14, z * 0.28, z * 0.28, '#000');
      xx += gap;
    });
  }
}

export function draw(t, { w, h, port }) {
  const m = port ? 60 : 64,
    ny = h - (port ? 116 : 70),
    W0 = w - 2 * m,
    rh = port ? 112 : 100,
    cz = port ? 28 : 22,
    bo = { z: port ? 40 : 24, c: O(), al: 'center' },
    bx = boxesW(bo);
  tx('特務機関ネルフ', m, m + 26, FM(28), O());
  tx('NERV // MAGI SYSTEM', m, m + 54, FB(15, 800), O(0.8), 'left', 'alphabetic', 1, 3);
  const top = m + 84,
    bot = ny - 56,
    on = hov('go'),
    fg = on ? '#000' : O();
  if (!port) {
    // 起動 LAUNCH on one line, as large as the width and the height between the ribbons allow
    // the least room each part needs, then what is left shared out in five equal gaps
    const tot = z => wd('起動', FM(z * 0.8)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
      c1 = cz * 2.4,
      fixed = rh * 2 + 44 + c1 + 30 + 44 + bx.h,
      z = Math.min((W0 * 0.92 * 200) / tot(200), (bot - top - fixed) / 0.8),
      g = Math.max(0, bot - top - fixed - z * 0.8) / 5,
      y1 = top + g,
      base = y1 + rh + 44 + g + z * 0.76,
      y2 = base + c1 + 30 + g,
      x0 = w / 2 - tot(z) / 2;
    ribbon(y1, w, rh, t, -1);
    hit('go', x0 - z * 0.15, base - z * 0.86, tot(z) + z * 0.3, z * 0.86 + cz * 2);
    if (on) FR(x0 - z * 0.15, base - z * 0.86, tot(z) + z * 0.3, z * 1.06, O());
    tx('起動', x0, base, FM(z * 0.8), fg);
    tx('LAUNCH', x0 + wd('起動', FM(z * 0.8)) + z * 0.3, base, FB(z, 900), fg, 'left', 'alphabetic', 1, z * 0.04);
    tx(CTA(), w / 2, base + cz * 1.9, FC(cz, 700), O(0.85), 'center', 'alphabetic', 1, cz * 0.14);
    ribbon(y2, w, rh, t, 1);
    boxes(w / 2, y2 + rh + 44 + g + bx.h / 2, bo);
  } else {
    // 起動 over LAUNCH
    const lz0 = fitz('LAUNCH', fb, W0 * 0.96, 400, 1, 0.03),
      c1 = cz * 2.4,
      fixed = rh * 2 + 56 + c1 + 36 + 56 + bx.h,
      lz = Math.min(lz0, (bot - top - fixed) / (0.9 * 1.08 + 0.2 + 0.76)),
      kz = lz * 0.9,
      blk = kz * 1.08 + lz * 0.2 + lz * 0.76,
      g = Math.max(0, bot - top - fixed - blk) / 5,
      y1 = top + g,
      ky = y1 + rh + 56 + g + kz * 0.88,
      base = ky + kz * 0.2 + lz * 0.2 + lz * 0.76,
      y2 = base + c1 + 36 + g,
      bw = Math.max(wd('起動', FM(kz)), wd('LAUNCH', FB(lz, 900), 1, lz * 0.03));
    ribbon(y1, w, rh, t, -1);
    hit('go', w / 2 - bw / 2 - 24, ky - kz * 0.9, bw + 48, base - ky + kz * 0.9 + cz * 2);
    if (on) FR(w / 2 - bw / 2 - 24, ky - kz * 0.9, bw + 48, base - ky + kz * 0.9 + lz * 0.16, O());
    tx('起動', w / 2, ky, FM(kz), fg, 'center');
    tx('LAUNCH', w / 2, base, FB(lz, 900), fg, 'center', 'alphabetic', 1, lz * 0.03);
    tx(CTA(), w / 2, base + cz * 1.9, FC(cz, 700), O(0.85), 'center', 'alphabetic', 1, cz * 0.14);
    ribbon(y2, w, rh, t, 1);
    boxes(w / 2, y2 + rh + 56 + g + bx.h / 2, bo);
  }
  note(w / 2, ny, W0, port ? 20 : 15, O(0.6), 'center');
}
