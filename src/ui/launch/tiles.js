/* 13 TILE WALL (the monitor wall's flat panels): one subject a tile, even black gutters between them: the LAUNCH slab,
   the two checkboxes made big (音響 SOUND and 音楽 MUSIC, ON or OFF in giant type, each tile the whole of its
   control), the warning on a red tile, the unit and the fan note on a small one. Side by side on a wide screen,
   stacked on a tall one. */
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FC,
  FM,
  N1,
  N2,
  FR,
  JP,
  O,
  RED,
  SR,
  X,
  fb,
  fitz,
  fm,
  hit,
  hov,
  key,
  keyW,
  tick,
  tx,
  wd,
} from './kit.js';

const G = 16; // the gutter

// the LAUNCH slab: accent, black type; black with an accent frame while the pointer is on it
function launchTile(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = Math.min(w, h) * 0.09;
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 3, y + 3, w - 6, h - 6, O(), 6);
  } else FR(x, y, w, h, O());
  const tz = Math.max(15, Math.min(24, h * 0.045)),
    cz = Math.max(16, Math.min(28, h * 0.05)),
    room = h - 2 * p - tz * 1.8 - cz * 2.2, // for 起動 and LAUNCH
    lz = fitz('LAUNCH', fb, w - 2 * p, (room * 0.5) / 0.72, 1, 0.02),
    kz = fitz('起動', fm, w - 2 * p, (room * 0.4) / 0.88),
    lb = y + h - p - cz * 2.1;
  tx('主電源 // MAIN START', x + p, y + p + tz * 0.75, FB(tz, 800), ink, 'left', 'alphabetic', 1, tz * 0.14);
  tx('起動', x + p - kz * 0.04, lb - lz * 0.72 - room * 0.07 - kz * 0.44, FM(kz), ink, 'left', 'middle');
  tx('LAUNCH', x + p - lz * 0.03, lb, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.02);
  tx(CTA(), x + p, y + h - p, FC(cz, 700), ink, 'left', 'alphabetic', 1, cz * 0.14);
}

// a checkbox made big: its square and name at the top, ON or OFF giant along the foot, the key at the right
function toggleTile(x, y, w, h, n, jp, en, k) {
  const on = AUDIO[n],
    c = O(),
    dim = O(0.45),
    p = Math.min(w, h) * 0.11,
    b = Math.min(h * 0.3, w * 0.2);
  hit(n, x, y, w, h);
  SR(x + 1.5, y + 1.5, w - 3, h - 3, on ? c : dim, 3);
  if (hov(n)) SR(x + 9, y + 9, w - 18, h - 18, c, 2);
  tick(on, x + p, y + p, b, c, '#000');
  const lx = x + p + b + p * 0.55,
    lw = x + w - p - lx,
    jz0 = b * 0.6,
    ez0 = b * 0.46,
    tot = wd(jp, FM(jz0)) + ez0 * 0.4 + wd(en, FB(ez0, 900), 1, ez0 * 0.06),
    k1 = Math.min(1, lw / tot),
    jz = jz0 * k1,
    ez = ez0 * k1,
    my = y + p + b / 2;
  if (!on) X.globalAlpha = 0.55;
  tx(jp, lx, my + jz * 0.04, FM(jz), c, 'left', 'middle');
  tx(en, lx + wd(jp, FM(jz)) + ez * 0.4, my + ez * 0.05, FB(ez, 900), c, 'left', 'middle', 1, ez * 0.06);
  X.globalAlpha = 1;
  const kz = Math.max(16, Math.min(24, h * 0.08)),
    kw = keyW(k, '', kz),
    room = h - 2 * p - b - p * 0.5,
    oz = fitz('OFF', fb, w - 2 * p - kw - (kw ? p * 0.5 : 0), room / 0.72, 1, 0.02);
  tx(on ? 'ON' : 'OFF', x + p - oz * 0.03, y + h - p, FB(oz, 900), on ? c : dim, 'left', 'alphabetic', 1, oz * 0.02);
  if (kw) key(k, '', x + w - p - kw + kz, y + h - p - kz * 0.8, kz, c);
}

// the warning on a red tile, heavy black type (thin type smears on red under the glow): the kanji beside the
// English or above it, whichever comes out larger
const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS';
function warnTile(x, y, w, h) {
  FR(x, y, w, h, RED);
  const K = '#000',
    p = Math.min(w, h) * 0.12,
    iw = w - 2 * p,
    ih = h - 2 * p,
    kw = wd(JP, FM(150), 1, 12),
    ew = wd(EN, FB(70, 900), 1, 4),
    lw = Math.max(wd(L1, FB(40, 900), 1, 3), wd(L2, FB(40, 900), 1, 3)),
    rowW = kw + 70 + Math.max(ew, lw),
    stW = Math.max(kw, ew, lw),
    kr = Math.min(iw / rowW, ih / 150),
    ks = Math.min(iw / stW, ih / 319),
    cx = x + w / 2,
    cy = y + h / 2;
  if (kr >= ks) {
    const k = kr,
      x0 = cx - (rowW * k) / 2,
      tx0 = x0 + (kw + 70) * k,
      top = cy - 73 * k;
    tx(JP, x0, cy + 6 * k, FM(150 * k), K, 'left', 'middle', 1, 12 * k);
    FR(tx0 - 36 * k, cy - 70 * k, 5 * k, 140 * k, K);
    tx(EN, tx0, top + 50.4 * k, FB(70 * k, 900), K, 'left', 'alphabetic', 1, 4 * k);
    tx(L1, tx0, top + 103.2 * k, FB(40 * k, 900), K, 'left', 'alphabetic', 1, 3 * k);
    tx(L2, tx0, top + 146 * k, FB(40 * k, 900), K, 'left', 'alphabetic', 1, 3 * k);
  } else {
    const k = ks,
      top = cy - 159.5 * k;
    tx(JP, cx + 6 * k, top + 70 * k, FM(150 * k), K, 'center', 'middle', 1, 12 * k);
    tx(EN, cx, top + 225 * k, FB(70 * k, 900), K, 'center', 'alphabetic', 1, 4 * k);
    tx(L1, cx, top + 276 * k, FB(40 * k, 900), K, 'center', 'alphabetic', 1, 3 * k);
    tx(L2, cx, top + 319 * k, FB(40 * k, 900), K, 'center', 'alphabetic', 1, 3 * k);
  }
}
// the fan note wrapped to fill a box: each of its two sentences from a new line, the size the largest that fits
function noteFill(x, y, w, h, z0, c) {
  let z = z0,
    lines;
  for (;;) {
    const f = FC(z, 600);
    lines = [];
    for (const s of [N1, N2]) {
      let cur = '';
      for (const wo of s.split(' ')) {
        const t2 = cur ? cur + ' ' + wo : wo;
        if (cur && wd(t2, f, 1, z * 0.06) > w) {
          lines.push(cur);
          cur = wo;
        } else cur = t2;
      }
      lines.push(cur);
    }
    if ((lines.length - 1) * z * 1.4 + z * 0.72 <= h || z < 8) break;
    z *= 0.93;
  }
  const n = lines.length;
  lines.forEach((l, i) => tx(l, x, y + h - (n - 1 - i) * z * 1.4, FC(z, 600), c, 'left', 'alphabetic', 1, z * 0.06));
}

// the unit's name and the fan note, on a small outlined tile
function noteTile(x, y, w, h) {
  SR(x + 1, y + 1, w - 2, h - 2, O(0.5), 2);
  const p = Math.min(w, h) * 0.13,
    hz = fitz('特務機関ネルフ', fm, (w - 2 * p) * 0.48, Math.min(30, h * 0.15)),
    by = y + p + hz * 0.8;
  tx('特務機関ネルフ', x + p, by, FM(hz), O(), 'left', 'alphabetic');
  const nx = x + p + wd('特務機関ネルフ', FM(hz)) + hz * 0.6,
    nf = fitz('NERV // MAGI SYSTEM', fb, x + w - p - nx, hz * 0.55, 1, 0.12);
  tx('NERV // MAGI SYSTEM', nx, by, FB(nf, 800), O(0.85), 'left', 'alphabetic', 1, nf * 0.12);
  noteFill(x + p, by + hz * 0.9, w - 2 * p, y + h - p - (by + hz * 0.9), Math.min(24, h * 0.12), O(0.65));
}

export function draw(t, { w, h, port }) {
  if (!port) {
    // the slab at the left over the red tile; the two checkboxes at the right over the note
    const m = 56,
      GW = Math.min(w - 2 * m, 1900, (h - 2 * m) * 2.1),
      GH = Math.min(h - 2 * m, GW * 0.72),
      x0 = (w - GW) / 2,
      y0 = (h - GH) / 2,
      lw = Math.round(GW * 0.62),
      rw = GW - lw - G,
      rC = GH * 0.27,
      rT = (GH - rC - 2 * G) / 2,
      x1 = x0 + lw + G,
      y2 = y0 + 2 * rT + 2 * G;
    launchTile(x0, y0, lw, 2 * rT + G);
    toggleTile(x1, y0, rw, rT, 'fx', '音響', 'SOUND', 'S');
    toggleTile(x1, y0 + rT + G, rw, rT, 'mus', '音楽', 'MUSIC', 'M');
    warnTile(x0, y2, lw, rC);
    noteTile(x1, y2, rw, rC);
  } else {
    // the red tile, the slab, the two checkboxes side by side, the note
    const m = 48,
      GW = w - 2 * m,
      wh = 250,
      th = 220,
      nh = 150,
      lh = Math.min(GW * 0.95, h - 2 * m - wh - th - nh - 3 * G),
      tw = (GW - G) / 2;
    let y = (h - (wh + lh + th + nh + 3 * G)) / 2;
    warnTile(m, y, GW, wh);
    y += wh + G;
    launchTile(m, y, GW, lh);
    y += lh + G;
    toggleTile(m, y, tw, th, 'fx', '音響', 'SOUND', 'S');
    toggleTile(m + tw + G, y, tw, th, 'mus', '音楽', 'MUSIC', 'M');
    y += th + G;
    noteTile(m, y, GW, nh);
  }
}
