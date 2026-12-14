/* 25 ANNUNCIATOR (the lamp panels on the bridge consoles, and the flat lit plates of the stills: DANGER, WARNING
   REFUSED): a grid of flat rectangular lamps holding steady, nothing blinking. 主電源 MAIN POWER and the MAGI lit
   green; 音響 SOUND and 音楽 MUSIC lit green when on and dark when off, each lamp its checkbox; a red lamp holding the
   whole warning in heavy black type; one big accent lamp, 起動 LAUNCH, inverted while the pointer is on it. */
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FL,
  FM,
  FR,
  GR,
  JP,
  O,
  RED,
  SR,
  TOUCH,
  fb,
  fitz,
  fm,
  hit,
  hov,
  key,
  note,
  tick,
  tx,
  wd,
} from './kit.js';

// a lamp's window: lit, a flat field of its colour with a thin black lens line inset; dark, an outline
function body(x, y, w, h, col, lit) {
  const i = Math.max(5, Math.min(w, h) * 0.045);
  if (lit) {
    FR(x, y, w, h, col);
    SR(x + i, y + i, w - 2 * i, h - 2 * i, '#000', 1.5);
  } else {
    SR(x + 1.5, y + 1.5, w - 3, h - 3, O(0.45), 3);
    SR(x + i, y + i, w - 2 * i, h - 2 * i, O(0.18), 1.5);
  }
}
// a legend, kanji over English centred on cx within mw; in one row (kanji, then English) where that is larger
function legend(cx, cy, mw, zj, j, e, ink) {
  const jz = Math.min(zj, fitz(j, fm, mw, zj)),
    ez = Math.min(zj * 0.46, fitz(e, fb, mw, zj * 0.46, 1, 0.08)),
    rowW = z => wd(j, FM(z)) + z * 0.4 + wd(e, FB(z * 0.62, 900), 1, z * 0.05),
    rz = Math.min(zj * 1.15, (zj * mw) / rowW(zj));
  if (rz * 0.62 > ez * 1.2) {
    const x0 = cx - rowW(rz) / 2;
    tx(j, x0, cy + rz * 0.04, FM(rz), ink, 'left', 'middle');
    tx(e, x0 + wd(j, FM(rz)) + rz * 0.4, cy + rz * 0.05, FB(rz * 0.62, 900), ink, 'left', 'middle', 1, rz * 0.05);
    return;
  }
  const hh = jz * 0.95 + ez * 0.35 + ez * 0.74,
    y0 = cy - hh / 2;
  tx(j, cx, y0 + jz * 0.47, FM(jz), ink, 'center', 'middle');
  tx(e, cx, y0 + hh, FB(ez, 900), ink, 'center', 'alphabetic', 1, ez * 0.08);
}
// a status lamp, lit green
function status(x, y, w, h, j, e) {
  body(x, y, w, h, GR(), true);
  legend(x + w / 2, y + h / 2, w * 0.8, h * 0.3, j, e, '#000');
}
// a checkbox lamp: lit green when on, dark when off; its square at the left, its key at the foot on a desktop
function toggle(x, y, w, h, n, j, e, k) {
  const on = AUDIO[n],
    ink = on ? '#000' : O(0.6),
    b = Math.min(h * 0.3, w * 0.16),
    i = Math.max(5, Math.min(w, h) * 0.045);
  hit(n, x, y, w, h);
  body(x, y, w, h, GR(), on);
  if (hov(n)) SR(x + i * 2.2, y + i * 2.2, w - i * 4.4, h - i * 4.4, on ? '#000' : O(), 2.5);
  const bx = x + i * 2 + w * 0.06;
  if (on) tick(true, bx, y + h / 2 - b / 2, b, '#000', GR());
  else tick(false, bx, y + h / 2 - b / 2, b, O(0.6), '#000');
  const lx = bx + b + w * 0.05,
    lw = x + w - i * 2 - w * 0.04 - lx;
  legend(lx + lw / 2, y + h / 2, lw, h * 0.3, j, e, ink);
  // the key: a black cap on the lit lamp (thin lines on a bright field smear), an outlined one on the dark
  if (!TOUCH) {
    const kz = Math.max(15, h * 0.11),
      kw = wd(k, FB(kz, 900)) + kz * 0.9,
      kh = kz * 1.55,
      kx = x + w - i * 2.6 - kw,
      ky = y + h - i * 2.6 - kh;
    if (on) {
      FR(kx, ky, kw, kh, '#000');
      tx(k, kx + kw / 2, ky + kh / 2 + kz * 0.04, FB(kz, 900), GR(), 'center', 'middle');
    } else key(k, '', kx, ky + kh / 2, kz, O(0.6));
  }
}
// the warning lamp: red, the warning in heavy black type (the flashing-lights line in two where it is narrow)
const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS';
function warnLamp(x, y, w, h) {
  body(x, y, w, h, RED, true);
  const mw = w * 0.84;
  let jz = Math.min(h * 0.3, fitz(JP, fm, mw * 0.9, h * 0.3, 1, 0.12)),
    ez = Math.min(jz * 0.5, fitz(EN, fb, mw, jz * 0.5, 1, 0.06)),
    lz = Math.min(ez * 0.56, fitz(FL, fb, mw, ez * 0.56, 1, 0.06));
  const two = lz < ez * 0.54;
  if (two) lz = Math.min(ez * 0.62, fitz(L1, fb, mw, ez * 0.62, 1, 0.06));
  const hOf = () => jz + ez * 0.45 + ez * 0.74 + lz * 0.9 + lz * 0.74 + (two ? lz * 1.4 : 0),
    k = Math.min(1, (h * 0.84) / hOf());
  jz *= k;
  ez *= k;
  lz *= k;
  const hh = hOf(),
    y0 = y + h / 2 - hh / 2,
    cx = x + w / 2;
  tx(JP, cx + jz * 0.06, y0 + jz * 0.5, FM(jz), '#000', 'center', 'middle', 1, jz * 0.12);
  let yy = y0 + jz + ez * 0.45 + ez * 0.74;
  tx(EN, cx, yy, FB(ez, 900), '#000', 'center', 'alphabetic', 1, ez * 0.06);
  yy += lz * 0.9 + lz * 0.74;
  tx(two ? L1 : FL, cx, yy, FB(lz, 900), '#000', 'center', 'alphabetic', 1, lz * 0.06);
  if (two) tx(L2, cx, yy + lz * 1.4, FB(lz, 900), '#000', 'center', 'alphabetic', 1, lz * 0.06);
}
// the LAUNCH lamp: accent, black type; black with an accent frame while the pointer is on it
function launchLamp(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    i = Math.max(5, Math.min(w, h) * 0.045);
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
    SR(x + i, y + i, w - 2 * i, h - 2 * i, O(), 1.5);
  } else body(x, y, w, h, O(), true);
  const mw = w * 0.84,
    one = z => wd('起動', FM(z * 0.84)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.03),
    z0 = h * 0.4,
    lz = Math.min(z0, (z0 * mw) / one(z0)),
    cz = Math.min(Math.max(15, h * 0.075), fitz(CTA(), fb, mw, h * 0.075, 1, 0.12)),
    hh = lz * 0.74 + lz * 0.42 + cz * 0.74,
    y0 = y + h / 2 - hh / 2,
    x0 = x + w / 2 - one(lz) / 2;
  tx('起動', x0, y0 + lz * 0.74, FM(lz * 0.84), ink, 'left', 'alphabetic');
  tx(
    'LAUNCH',
    x0 + wd('起動', FM(lz * 0.84)) + lz * 0.3,
    y0 + lz * 0.74,
    FB(lz, 900),
    ink,
    'left',
    'alphabetic',
    1,
    lz * 0.03
  );
  tx(CTA(), x + w / 2, y0 + hh, FB(cz, 800), ink, 'center', 'alphabetic', 1, cz * 0.12);
}

// the unit at the top left, the panel's name boxed at the top right
function corners(w, m, z) {
  tx('特務機関ネルフ', m, m + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', m, m + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.11);
  const s = '警報表示盤 // ANNUNCIATOR',
    f = FB(z * 0.54, 800),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.25;
  SR(w - m - bw, m + z * 0.2, bw, bh, O(0.8), 2);
  tx(s, w - m - bw / 2, m + z * 0.2 + bh / 2 + 1, f, O(0.8), 'center', 'middle', 1, z * 0.08);
}

export function draw(t, { w, h, port }) {
  const m = port ? 56 : 64,
    cz = port ? 32 : 28,
    nz = port ? 20 : 15,
    ny = h - (port ? 110 : 74),
    G = port ? 16 : 18, // the gutter
    top = m + cz * 2.6 + (port ? 10 : 6),
    bot = ny - nz * 1.2 - (port ? 44 : 40);
  corners(w, m, cz);
  if (!port && h < w) {
    // four across: the status lamps and the checkbox lamps; under them the warning and LAUNCH, two wide and twice as
    // high (more on a squarer screen)
    const W0 = Math.min(w - 2 * m, 1900),
      x0 = (w - W0) / 2,
      cw = (W0 - 3 * G) / 4,
      room = bot - top - G,
      a = Math.min(cw * 0.66, Math.max(110, room / 3)),
      b = Math.min(room - a, a * 3.2, cw * 2.1),
      y0 = top + Math.max(0, (room - a - b) / 2),
      X2 = c => x0 + c * (cw + G);
    status(X2(0), y0, cw, a, '主電源', 'MAIN POWER');
    status(X2(1), y0, cw, a, '三系統', 'MAGI ONLINE');
    toggle(X2(2), y0, cw, a, 'fx', '音響', 'SOUND', 'S');
    toggle(X2(3), y0, cw, a, 'mus', '音楽', 'MUSIC', 'M');
    warnLamp(X2(0), y0 + a + G, cw * 2 + G, b);
    launchLamp(X2(2), y0 + a + G, cw * 2 + G, b);
    note(w / 2, Math.max(y0 + a + G + b + 44 + nz, ny), w - 2 * m, nz, O(0.6), 'center');
    return;
  }
  // portrait (and a landscape screen taller than wide): two across: the status lamps, the checkbox lamps, the
  // warning, LAUNCH; spare height to the big ones
  const W0 = w - 2 * m,
    cw = (W0 - G) / 2,
    room = bot - top - 3 * G,
    a = Math.max(110, Math.min(170, room * 0.15)),
    big = Math.min((room - 2 * a) / 2, port ? 420 : 480),
    y0 = top + Math.max(0, (room - 2 * a - 2 * big) / 2);
  let y = y0;
  status(m, y, cw, a, '主電源', 'MAIN POWER');
  status(m + cw + G, y, cw, a, '三系統', 'MAGI ONLINE');
  y += a + G;
  toggle(m, y, cw, a, 'fx', '音響', 'SOUND', 'S');
  toggle(m + cw + G, y, cw, a, 'mus', '音楽', 'MUSIC', 'M');
  y += a + G;
  warnLamp(m, y, W0, big * 0.92);
  y += big * 0.92 + G;
  launchLamp(m, y, W0, big * 1.08);
  y += big * 1.08;
  note(w / 2, Math.max(y + 44 + nz, ny), W0, nz, O(0.6), 'center');
}
