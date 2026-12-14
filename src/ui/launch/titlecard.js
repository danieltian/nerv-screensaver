/* 05 TITLE CARD (the episode title cards): heavy white Mincho squeezed narrow and no boxes, a giant 起動 with LAUNCH
   and the click line beside it (or under it on a tall screen), the checkboxes in the same type; the warning in red
   turns a corner down the right edge and along the foot, the cards' L-shaped line. */
import { CTA, FM, FR, JP, EN, FL, RED, WH, boxes, boxesW, fitz, hit, hov, note, turn, tx, wd } from './kit.js';

const ser = z => FM(z, 900);

// the L: 癲癇警告 set vertically at the top right, EPILEPSY WARNING down the right edge, the line along the foot
function ell(w, h, port, hy) {
  const rx = w - (port ? 76 : 96),
    jz = port ? 66 : 56;
  [...JP].forEach((c, i) => tx(c, rx, hy + jz * 0.5 + i * jz * 1.08, ser(jz), RED, 'center', 'middle'));
  const ey0 = hy + jz * 4.4 + 20,
    ey1 = h - (port ? 200 : 150),
    ez = fitz(EN, ser, ey1 - ey0, port ? 54 : 46, 0.74, 0.13);
  turn(EN, rx, (ey0 + ey1) / 2, ser(ez), RED, ez * 0.13, 1, 0.74);
  const fx = rx + ez * 0.4,
    fy = h - (port ? 120 : 84),
    lines = port ? ['CONTAINS FLASHING LIGHTS', 'AND STROBE EFFECTS'] : [FL],
    fz = Math.min(...lines.map(s => fitz(s, ser, fx - (port ? 70 : 110), 34, 0.72, 0.09)));
  lines.forEach((s, i) =>
    tx(s, fx, fy - (lines.length - 1 - i) * fz * 1.2, ser(fz), RED, 'right', 'alphabetic', 0.72, fz * 0.09)
  );
  return { rx, top: fy - (lines.length - 1) * fz * 1.2 - fz * 0.8 };
}

// LAUNCH, inverted (black on a white slab) while the pointer is on it
function launch(x, y, z, on) {
  const ls = z * 0.03,
    lw = wd('LAUNCH', ser(z), 0.62, ls);
  if (on) FR(x - z * 0.08, y - z * 0.82, lw + z * 0.16, z * 0.94, WH());
  tx('LAUNCH', x, y, ser(z), on ? '#000' : WH(), 'left', 'alphabetic', 0.62, ls);
}

export function draw(t, { w, h, port }) {
  const Wc = WH(),
    on = hov('go');
  if (!port) {
    const m = 110,
      hy = 110;
    tx('NERV  //  MAGI SYSTEM', m, hy, ser(26), Wc, 'left', 'alphabetic', 0.8, 6);
    const { rx } = ell(w, h, false, hy),
      ny = h - 150,
      bo = { z: 34, c: Wc, keys: false, serif: true, sx: 0.72 },
      bh = boxesW(bo).h,
      // the block: 起動 at kz, LAUNCH and the click line in a column beside it, the checkboxes under it
      top = hy + 50,
      bot = ny - 50,
      row = kz => {
        const k = kz / 360;
        return (
          wd('起動', ser(kz), 0.78) +
          40 * k +
          Math.max(wd('LAUNCH', ser(140 * k), 0.62, 4 * k), wd(CTA(), ser(40 * k), 0.72, 3 * k))
        );
      },
      kz = Math.min(360 * Math.min(1.35, h / 900), bot - top - 25 - bh, (360 * (rx - 80 - m)) / row(360)),
      k = kz / 360,
      hb = kz + 25 + bh,
      kb = top + Math.max(0, bot - top - hb) * 0.42 + kz * 0.88,
      x0 = m - 8 * k,
      x2 = x0 + wd('起動', ser(kz), 0.78) + 40 * k;
    hit('go', x0, kb - kz * 0.9, row(kz) + 8 * k, kz * 1.02);
    tx('起動', x0, kb, ser(kz), Wc, 'left', 'alphabetic', 0.78);
    launch(x2, kb - 170 * k, 140 * k, on);
    tx(CTA(), x2 + 4 * k, kb - 104 * k, ser(40 * k), Wc, 'left', 'alphabetic', 0.72, 3 * k);
    boxes(m, kb + kz * 0.12 + 25 + bh / 2, bo);
    note(m, ny, Math.min(620, rx - 100 - m), 14, WH(0.55));
    return;
  }
  // a tall screen: 起 over 動 (or side by side where that is larger), LAUNCH and the click line under, the
  // checkboxes in a column
  const m = 70,
    hy = 120;
  tx('NERV  //  MAGI SYSTEM', m, hy, ser(30), Wc, 'left', 'alphabetic', 0.8, 6);
  const { rx, top: fTop } = ell(w, h, true, hy),
    ny = fTop - 85,
    top = hy + 60,
    avail = ny - 77 - top,
    bz = avail > 1150 ? 44 : 38,
    bo = { z: bz, c: Wc, keys: false, dir: 'col', serif: true, sx: 0.72 },
    bh = boxesW(bo).h,
    bb = bh - bz * 0.65, // the column's height below its first row's middle
    aw = rx - 50 - m,
    kzS = Math.min(430, (avail - bb) / 2.81),
    kzR = Math.min(430, (aw / wd('起動', ser(100), 0.86)) * 100, (avail - bb) / 1.87),
    stack = kzS >= kzR * 0.85,
    kz = stack ? kzS : kzR,
    k = kz / 430,
    hs = kz * (stack ? 2.81 : 1.87) + bb,
    y0 = top + Math.max(0, avail - hs) * 0.3,
    kb = y0 + kz * 0.88, // the first kanji's baseline
    lb = stack ? kb + kz * 0.953 + 210 * k : kb + kz * 0.12 + 164 * k, // LAUNCH's
    x0 = m - 10 * k,
    lz = Math.min(170 * k, fitz('LAUNCH', ser, aw, 170 * k, 0.6, 0.024));
  hit('go', x0, kb - kz * 0.9, aw, lb + 90 * k - (kb - kz * 0.9));
  if (stack) {
    tx('起', x0, kb, ser(kz), Wc, 'left', 'alphabetic', 0.86);
    tx('動', x0, kb + kz * 0.953, ser(kz), Wc, 'left', 'alphabetic', 0.86);
  } else tx('起動', x0, kb, ser(kz), Wc, 'left', 'alphabetic', 0.86);
  launch(m, lb, lz, on);
  tx(CTA(), m + 4 * k, lb + 76 * k, ser(48 * k), Wc, 'left', 'alphabetic', 0.7, 3 * k);
  boxes(m, lb + 210 * k, bo);
  note(m, ny, w - m - 170, 17, WH(0.55));
}
