/* 14 MONOLITHS (the council's tall black slabs, numbered in red): three slabs standing on black, each the whole of its
   control: 01 LAUNCH (起 over 動 set tall, then LAUNCH; lit in the accent while the pointer is on it), 02 音響 SOUND
   and 03 音楽 MUSIC (a big checkbox each). The warning in a row above them, the fan note at the foot. */
import {
  AUDIO,
  CTA,
  FB,
  FC,
  FM,
  FR,
  O,
  RED,
  SR,
  X,
  fb,
  fc,
  fitz,
  fm,
  hit,
  hov,
  key,
  keyW,
  note,
  tick,
  tx,
  warnRow,
  warnStack,
} from './kit.js';

// a slab: black (or lit), a thin frame, its number in red over a red rule; returns where its content starts
function slab(x, y, w, h, num, lit, hv) {
  const ink = lit ? '#000' : RED,
    p = w * 0.1,
    nz = fitz('00', fb, w * 0.5, w * 0.36),
    nb = y + p + nz * 0.72;
  FR(x, y, w, h, lit ? O() : '#000');
  SR(x + 1, y + 1, w - 2, h - 2, lit || hv ? O() : O(0.6), hv && !lit ? 3.5 : 2.5);
  tx(num, x + w / 2 + nz * 0.01, nb, FB(nz, 900), ink, 'center', 'alphabetic', 1, nz * 0.02);
  FR(x + p, nb + nz * 0.24, w - 2 * p, Math.max(2, w * 0.012), ink);
  return nb + nz * 0.24 + w * 0.012;
}

// 01: LAUNCH
function launchSlab(x, y, w, h) {
  const on = hov('go'),
    ink = on ? '#000' : O(),
    p = w * 0.1;
  hit('go', x, y, w, h);
  const top = slab(x, y, w, h, '01', on, false) + p * 0.6,
    cz = fitz(CTA(), fc, w - 2 * p, Math.max(15, Math.min(22, w * 0.065)), 1, 0.1),
    bot = y + h - p - cz * 1.6,
    room = bot - top,
    lz = fitz('LAUNCH', fb, w - 2 * p, Math.min(w * 0.3, room * 0.16), 1, 0.02),
    kz = Math.min(w - 2 * p, (room - lz * 0.72 - room * 0.08) / 2.02),
    gh = kz * 2.02 + room * 0.06 + lz * 0.72,
    g0 = top + (room - gh) / 2;
  tx('起', x + w / 2, g0 + kz * 0.5, FM(kz), ink, 'center', 'middle');
  tx('動', x + w / 2, g0 + kz * 1.52, FM(kz), ink, 'center', 'middle');
  tx('LAUNCH', x + w / 2, g0 + gh, FB(lz, 900), ink, 'center', 'alphabetic', 1, lz * 0.02);
  tx(CTA(), x + w / 2, y + h - p, FC(cz, 700), ink, 'center', 'alphabetic', 1, cz * 0.1);
}

// 02, 03: a checkbox each, its name under it, ON or OFF, the key
function boxSlab(x, y, w, h, num, n, jp, en, k) {
  const on = AUDIO[n],
    hv = hov(n),
    c = O(),
    p = w * 0.1;
  hit(n, x, y, w, h);
  const top = slab(x, y, w, h, num, false, hv) + p * 0.6,
    kz = Math.max(15, Math.min(22, w * 0.065)),
    kh = keyW(k, '', kz) ? kz * 2.4 : 0,
    bot = y + h - p - kh,
    room = bot - top,
    b = Math.min(w * 0.46, room * 0.34),
    jz = fitz(jp, fm, w - 2 * p, b * 0.62),
    ez = fitz(en, fb, w - 2 * p, b * 0.36, 1, 0.06),
    oz = ez * 0.8,
    gh = b + b * 0.28 + jz * 0.9 + b * 0.16 + ez * 0.72 + b * 0.2 + oz * 0.72,
    g0 = top + (room - gh) / 2;
  tick(on, x + w / 2 - b / 2, g0, b, c, '#000');
  if (!on) X.globalAlpha = 0.55;
  let yy = g0 + b + b * 0.28;
  tx(jp, x + w / 2, yy + jz * 0.45, FM(jz), c, 'center', 'middle');
  yy += jz * 0.9 + b * 0.16 + ez * 0.72;
  tx(en, x + w / 2 + ez * 0.03, yy, FB(ez, 900), c, 'center', 'alphabetic', 1, ez * 0.06);
  yy += b * 0.2 + oz * 0.72;
  tx(on ? 'ON' : 'OFF', x + w / 2, yy, FC(oz, 700), c, 'center', 'alphabetic', 1, oz * 0.2);
  X.globalAlpha = 1;
  if (kh) key(k, '', x + w / 2 - (keyW(k, '', kz) - kz) / 2, y + h - p - kz * 0.8, kz, c);
}

function three(x0, y, sw, sh, gap) {
  launchSlab(x0, y, sw, sh);
  boxSlab(x0 + sw + gap, y, sw, sh, '02', 'fx', '音響', 'SOUND', 'S');
  boxSlab(x0 + 2 * (sw + gap), y, sw, sh, '03', 'mus', '音楽', 'MUSIC', 'M');
}

export function draw(t, { w, h, port }) {
  if (!port) {
    const m = 56,
      wz = Math.min(30, (30 * (w - 2 * m)) / warnRow(0, 0, 30, false)),
      wy = m + wz * 0.8,
      nz = 15;
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, h - m - nz * 1.45, w - 2 * m, nz, O(0.6), 'center');
    const top = wy + wz * 0.78 + 48,
      rh = h - m - nz * 2.45 - 44 - top,
      gap = 64,
      sw = Math.min((w - 2 * m - 2 * gap) / 3, rh / 1.6, 440),
      sh = Math.min(rh, sw * 2.5);
    three(w / 2 - (3 * sw + 2 * gap) / 2, top + (rh - sh) / 2, sw, sh, gap);
  } else {
    const m = 44,
      nz = 18,
      sH = warnStack(w / 2, m, 56, w - 2 * m);
    note(w / 2, h - m - nz * 1.45, w - 2 * m, nz, O(0.6), 'center');
    const top = m + sH + 50,
      rh = h - m - nz * 2.45 - 40 - top,
      gap = 26,
      sw = (w - 2 * m - 2 * gap) / 3,
      sh = Math.min(rh, sw * 3.4);
    three(m, top + (rh - sh) / 2, sw, sh, gap);
  }
}
