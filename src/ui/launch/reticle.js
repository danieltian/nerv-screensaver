/* 16 RETICLE (the targeting sights): one big sight drawn flat and straight on, corner brackets, crosshair ticks and a
   range scale whose marker steps along it on twos, framing 起動 LAUNCH: the sight is the button, its brackets closing
   in and thickening while the pointer is on it. The warning on a red bar under it, then the checkboxes and the note. */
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
  X,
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
  wd,
} from './kit.js';

// the sight over (x, y, w, h)
function sight(t, x, y, w, h, port) {
  const on = hov('go'),
    c = O(),
    a = Math.min(w, h) * 0.16, // the brackets' arms
    lw = on ? 9 : 5,
    i = on ? Math.min(w, h) * 0.05 : 0; // closing in
  hit('go', x, y, w, h);
  pen(c, lw);
  X.lineCap = 'butt';
  X.lineJoin = 'miter';
  for (const [cx, cy, dx, dy] of [
    [x + i, y + i, 1, 1],
    [x + w - i, y + i, -1, 1],
    [x + i, y + h - i, 1, -1],
    [x + w - i, y + h - i, -1, -1],
  ]) {
    X.beginPath();
    X.moveTo(cx + dx * a, cy + dy * lw * 0.5);
    X.lineTo(cx + dx * lw * 0.5, cy + dy * lw * 0.5);
    X.lineTo(cx + dx * lw * 0.5, cy + dy * a);
    X.stroke();
  }
  // the crosshair's ticks, in from the middle of each side
  const mx = x + w / 2,
    my = y + h / 2,
    tl = Math.min(w, h) * 0.11;
  pen(c, 4);
  ln(mx, y + h * 0.05, mx, y + h * 0.05 + tl);
  ln(mx, y + h * 0.95, mx, y + h * 0.95 - tl);
  ln(x + w * 0.03, my, x + w * 0.03 + tl, my);
  ln(x + w * 0.97, my, x + w * 0.97 - tl, my);
  // the range scale along the top, inside the brackets, and its marker stepping along it
  const s0 = x + a + w * 0.04,
    s1 = x + w - a - w * 0.04,
    sy = y + h * 0.1,
    n = 40;
  pen(O(0.6), 2);
  for (let k = 0; k <= n; k++) {
    const sx = s0 + ((s1 - s0) * k) / n;
    if (Math.abs(sx - mx) < 4) continue;
    ln(sx, sy, sx, sy + (k % 5 ? h * 0.018 : h * 0.04));
  }
  const fz = Math.max(14, Math.min(19, h * 0.035));
  for (let k = 0; k <= n; k += 10) {
    const sx = s0 + ((s1 - s0) * k) / n;
    tx(
      String(k * 25).padStart(4, '0'),
      sx,
      sy + h * 0.04 + fz * 1.2,
      FC(fz, 700),
      O(0.7),
      'center',
      'alphabetic',
      1,
      1
    );
  }
  const u = RM ? 0.5 : 0.5 + 0.38 * Math.sin(quant(t, 12) * 0.5),
    px = s0 + (s1 - s0) * u;
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(px, sy - 4);
  X.lineTo(px - fz * 0.6, sy - 4 - fz);
  X.lineTo(px + fz * 0.6, sy - 4 - fz);
  X.closePath();
  X.fill();
  // 起動 LAUNCH in the middle: in one line, or 起動 over LAUNCH in a narrow sight; the click line under it
  const cz = Math.max(16, Math.min(26, h * 0.045)),
    mw = w - 2 * (w * 0.03 + tl) - 170; // clear of the side ticks
  if (!port) {
    const z0 = Math.min(h * 0.3, 220),
      kw = wd('起動', FM(z0 * 0.8)),
      lw2 = wd('LAUNCH', FB(z0, 900), 1, z0 * 0.03),
      z = Math.min(z0, (z0 * mw) / (kw + z0 * 0.25 + lw2)),
      tot = (kw + z0 * 0.25 + lw2) * (z / z0),
      base = my + z * 0.3,
      x0 = mx - tot / 2;
    tx('起動', x0, base, FM(z * 0.8), c, 'left', 'alphabetic');
    tx('LAUNCH', x0 + (kw + z0 * 0.25) * (z / z0), base, FB(z, 900), c, 'left', 'alphabetic', 1, z * 0.03);
    tx(CTA(), mx, base + z * 0.3 + cz * 1.4, FC(cz, 700), O(0.85), 'center', 'alphabetic', 1, cz * 0.14);
  } else {
    const lz = fitz('LAUNCH', fb, mw, h * 0.2, 1, 0.03),
      kz = Math.min(lz * 1.1, (mw * 0.9) / 2),
      base = my + lz * 0.55;
    tx('起動', mx, base - lz * 0.72 - kz * 0.62, FM(kz), c, 'center', 'middle');
    tx('LAUNCH', mx, base, FB(lz, 900), c, 'center', 'alphabetic', 1, lz * 0.03);
    tx(CTA(), mx, base + lz * 0.3 + cz * 1.4, FC(cz, 700), O(0.85), 'center', 'alphabetic', 1, cz * 0.14);
  }
}

// the warning on a red bar, heavy black type (thin type smears on red under the glow), 癲癇警告 red on a black block:
// one row, or stacked when the bar is narrow; returns its height
function warnBar(x, y, w, z, draw = true) {
  const K = '#000',
    kf = FM(z * 1.1),
    kw = wd(JP, kf) + z * 0.8,
    ew = wd(EN, FB(z, 900), 1, z * 0.06),
    lw = wd(FL, FB(z * 0.62, 800), 1, z * 0.06),
    row = kw + z * 0.8 + ew + z * 0.8 + lw,
    p = z * 0.55;
  if (row + 2 * p <= w) {
    const bh = z * 2.3;
    if (!draw) return bh;
    FR(x, y, w, bh, RED);
    const x0 = x + (w - row) / 2,
      my = y + bh / 2;
    FR(x0, my - z * 0.78, kw, z * 1.56, K);
    tx(JP, x0 + kw / 2, my + z * 0.06, kf, RED, 'center', 'middle');
    tx(EN, x0 + kw + z * 0.8, my + z * 0.05, FB(z, 900), K, 'left', 'middle', 1, z * 0.06);
    tx(FL, x0 + kw + z * 0.8 + ew + z * 0.8, my + z * 0.04, FB(z * 0.62, 800), K, 'left', 'middle', 1, z * 0.06);
    return bh;
  }
  // stacked: 癲癇警告 and EPILEPSY WARNING over the line in two
  const kz = Math.min(
      z * 1.5,
      fitz(JP, z2 => FM(z2), (w - 2 * p) * 0.9, z * 1.5)
    ),
    ez = fitz(EN, fb, w - 2 * p, z * 1.05, 1, 0.05),
    lz = fitz('CONTAINS FLASHING LIGHTS', fb, w - 2 * p, z * 0.7, 1, 0.06),
    bh = p + kz * 1.12 + ez * 1.3 + lz * 1.4 * 2 + p * 0.8;
  if (!draw) return bh;
  FR(x, y, w, bh, RED);
  const cx = x + w / 2;
  let yy = y + p + kz * 0.5;
  const bw = wd(JP, FM(kz), 1, kz * 0.1) + kz * 0.6;
  FR(cx - bw / 2, yy - kz * 0.62, bw, kz * 1.24, K);
  tx(JP, cx + kz * 0.05, yy + kz * 0.04, FM(kz), RED, 'center', 'middle', 1, kz * 0.1);
  yy += kz * 0.62 + ez * 1.15;
  tx(EN, cx, yy, FB(ez, 900), K, 'center', 'alphabetic', 1, ez * 0.05);
  yy += lz * 1.45;
  tx('CONTAINS FLASHING LIGHTS', cx, yy, FB(lz, 800), K, 'center', 'alphabetic', 1, lz * 0.06);
  yy += lz * 1.3;
  tx('AND STROBE EFFECTS', cx, yy, FB(lz, 800), K, 'center', 'alphabetic', 1, lz * 0.06);
  return bh;
}

export function draw(t, { w, h, port }) {
  const m = port ? 44 : 56,
    CW = Math.min(w - 2 * m, port ? 900 : 1500),
    x0 = (w - CW) / 2,
    wz = port ? 46 : 30,
    bo = { z: port ? 36 : 22, c: O(), al: 'center' },
    bh = boxesW(bo).h,
    nz = port ? 18 : 15,
    lab = port ? 64 : 52, // the labels over the sight
    wb = warnBar(0, 0, CW, wz, false),
    below = 28 + wb + (port ? 70 : 52) + bh + (port ? 70 : 52) + nz * 2.45,
    RH = Math.min(h - 2 * m - lab - below, CW * (port ? 0.9 : 0.5)),
    y0 = m + lab + Math.max(0, (h - 2 * m - lab - below - RH) / 2);
  // the labels: the unit on the left, the sight's name on the right
  const ly = y0 - lab * 0.42;
  tx('特務機関ネルフ', x0, ly, FM(port ? 30 : 24), O(), 'left', 'alphabetic');
  tx(
    'NERV // MAGI SYSTEM',
    x0 + wd('特務機関ネルフ', FM(port ? 30 : 24)) + 16,
    ly,
    FB(port ? 16 : 14, 800),
    O(0.8),
    'left',
    'alphabetic',
    1,
    2.5
  );
  tx('照準 // LAUNCH SIGHT', x0 + CW, ly, FB(port ? 16 : 14, 800), O(0.8), 'right', 'alphabetic', 1, 2.5);
  sight(t, x0, y0, CW, RH, port);
  let y = y0 + RH + 28;
  warnBar(x0, y, CW, wz);
  y += wb + (port ? 70 : 52);
  boxes(w / 2, y + bh / 2, bo);
  y += bh + (port ? 70 : 52);
  note(w / 2, Math.max(y, h - m - nz * 1.45), CW, nz, O(0.6), 'center');
}
