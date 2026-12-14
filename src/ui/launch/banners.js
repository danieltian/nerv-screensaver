/* 28 BANNERS (hanging banners set tategaki, after the MAIN column of the MAGI code still, 117088): full-height strips
   edge to edge: a red one carrying 癲癇警告 down it with the English turned to read along it, a wide accent one that is
   LAUNCH (起動 and the word's letters stacked giant), two black ones that are the 音響 SOUND and 音楽 MUSIC checkboxes,
   and on a wide screen the unit's own; the note under them. On a tall screen the strips are full-width bands. */
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FC,
  FM,
  FR,
  JP,
  O,
  RED,
  SR,
  TOUCH,
  X,
  fc,
  fitz,
  hit,
  hov,
  key,
  note,
  tick,
  tx,
  wd,
} from './kit.js';

const G = 14, // the gutter between strips
  L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS',
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// a word's characters stacked down a column centred on cx from top: kanji at pitch 1.02 z, Latin caps at 0.9 z
const JQ = 1.02,
  LQ = 0.9;
function stackJ(s, cx, top, z, c) {
  [...s].forEach((ch, i) => tx(ch, cx, top + i * z * JQ + z * 0.55, FM(z), c, 'center', 'middle'));
}
function stackL(s, cx, top, z, c) {
  [...s].forEach((ch, i) => tx(ch, cx, top + i * z * LQ + z * 0.72, FB(z, 900), c, 'center', 'alphabetic'));
}
const stackJH = (s, z) => [...s].length * z * JQ - z * 0.06,
  stackLH = (s, z) => ([...s].length - 1) * z * LQ + z * 0.72,
  // the widest letter of s at size z
  stackLW = (s, z) => Math.max(...[...s].map(ch => wd(ch, FB(z, 900))));
// caps turned a quarter to read downwards from top, centred on cx (their tops face right, as Latin set in tategaki)
function down(s, cx, top, z, c, ls = 0) {
  X.save();
  X.translate(cx, top);
  X.rotate(Math.PI / 2);
  tx(s, 0, z * 0.05, FB(z, 900), c, 'left', 'middle', 1, ls);
  X.restore();
}

/* the warning strip: red, black heavy type (thin type smears on red under the glow). Tall: columns read right to
   left, 癲癇警告 stacked, then EPILEPSY WARNING and the flashing-lights line in two, turned. Wide (a band): the kanji
   beside the English or above it, whichever comes out larger. */
function warnStrip(x, y, sw, sh) {
  FR(x, y, sw, sh, RED);
  const K = '#000',
    p = clamp(Math.min(sw, sh) * 0.09, 16, 44);
  if (sh > sw * 1.2) {
    // sizes at k = 1: the kanji 100, the English 60, the lines 40; the columns' widths are the caps' height
    const eh = wd(EN, FB(60, 900), 1, 2.4),
      lh = Math.max(wd(L1, FB(40, 900), 1, 2), wd(L2, FB(40, 900), 1, 2)),
      colH = Math.max(stackJH(JP, 100), eh, lh),
      cols = [100, 30, 60 * 0.74, 22, 40 * 0.74, 14, 40 * 0.74],
      colW = cols.reduce((a, b) => a + b),
      k = Math.min((sh - 2 * p) / colH, (sw - 2 * p) / colW, 1.6),
      gx = x + (sw - colW * k) / 2,
      top = y + p + Math.max(0, sh - 2 * p - colH * k) * 0.3;
    let cx = gx + colW * k;
    const next = i => {
      const c = cx - (cols[i] * k) / 2;
      cx -= (cols[i] + (cols[i + 1] || 0)) * k;
      return c;
    };
    stackJ(JP, next(0), top, 100 * k, K);
    down(EN, next(2), top, 60 * k, K, 2.4 * k);
    down(L1, next(4), top, 40 * k, K, 2 * k);
    down(L2, next(6), top, 40 * k, K, 2 * k);
    return;
  }
  const iw = sw - 2 * p,
    ih = sh - 2 * p,
    kw = wd(JP, FM(150), 1, 12),
    ew = wd(EN, FB(70, 900), 1, 4),
    lw = Math.max(wd(L1, FB(40, 900), 1, 3), wd(L2, FB(40, 900), 1, 3)),
    rowW = kw + 70 + Math.max(ew, lw),
    stW = Math.max(kw, ew, lw),
    kr = Math.min(iw / rowW, ih / 150),
    ks = Math.min(iw / stW, ih / 319),
    cx = x + sw / 2,
    cy = y + sh / 2;
  if (kr >= ks) {
    const k = kr,
      x0 = cx - (rowW * k) / 2,
      tx0 = x0 + (kw + 70) * k,
      tp = cy - 73 * k;
    tx(JP, x0, cy + 6 * k, FM(150 * k), K, 'left', 'middle', 1, 12 * k);
    FR(tx0 - 36 * k, cy - 70 * k, 5 * k, 140 * k, K);
    tx(EN, tx0, tp + 50.4 * k, FB(70 * k, 900), K, 'left', 'alphabetic', 1, 4 * k);
    tx(L1, tx0, tp + 103.2 * k, FB(40 * k, 900), K, 'left', 'alphabetic', 1, 3 * k);
    tx(L2, tx0, tp + 146 * k, FB(40 * k, 900), K, 'left', 'alphabetic', 1, 3 * k);
  } else {
    const k = ks,
      tp = cy - 159.5 * k;
    tx(JP, cx + 6 * k, tp + 70 * k, FM(150 * k), K, 'center', 'middle', 1, 12 * k);
    tx(EN, cx, tp + 225 * k, FB(70 * k, 900), K, 'center', 'alphabetic', 1, 4 * k);
    tx(L1, cx, tp + 276 * k, FB(40 * k, 900), K, 'center', 'alphabetic', 1, 3 * k);
    tx(L2, cx, tp + 319 * k, FB(40 * k, 900), K, 'center', 'alphabetic', 1, 3 * k);
  }
}

/* the LAUNCH strip: accent, black type; black with an accent frame while the pointer is on it. 起動 stacked giant,
   the letters of LAUNCH stacked beside it as long (tategaki); on a band too wide for that, 起動 over LAUNCH. The click
   line at the foot. */
function launchStrip(x, y, sw, sh) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = clamp(Math.min(sw, sh) * 0.07, 18, 44);
  hit('go', x, y, sw, sh);
  if (on) {
    FR(x, y, sw, sh, '#000');
    SR(x + 3, y + 3, sw - 6, sh - 6, O(), 6);
  } else FR(x, y, sw, sh, O());
  const cz = clamp(Math.min(sw, sh) * 0.04, 17, 28),
    cf = Math.min(
      cz,
      fitz(CTA(), z => FB(z, 800), sw - 2 * p, cz, 1, 0.12)
    ),
    room = sh - 2 * p - cz * 2.2,
    // tategaki: the letters' column as long as the kanji's (2.04 K): z = 2.04 K / 5.22
    zr = (2 * JQ - 0.06) / (5 * LQ + 0.72),
    lwr = stackLW('LAUNCH', 100 * zr) / 100,
    Kv = Math.min((sw - 2 * p) / (1.14 + lwr), room / (2 * JQ - 0.06), 600),
    // across: 起動 over LAUNCH, as wide as each other
    lr = wd('起動', FM(100)) / wd('LAUNCH', FB(100, 900), 1, 2),
    Kh = Math.min((sw - 2 * p) / (wd('起動', FM(100)) / 100), room / (1 + 0.14 + 0.72 * lr)),
    cy = y + sh - p - cz * 2.2;
  if (Kv >= Kh * 0.85) {
    const K = Kv,
      z = K * zr,
      lw = stackLW('LAUNCH', z),
      gw = K + K * 0.14 + lw,
      gx = x + (sw - gw) / 2,
      top = y + p + Math.max(0, room - stackJH('起動', K)) * 0.3;
    stackJ('起動', gx + gw - K / 2, top, K, ink);
    stackL('LAUNCH', gx + lw / 2, top + (stackJH('起動', K) - stackLH('LAUNCH', z)) / 2, z, ink);
  } else {
    const K = Kh,
      z = K * lr,
      gh = K + K * 0.14 + z * 0.72,
      top = y + p + Math.max(0, room - gh) * 0.45,
      gx = x + (sw - wd('起動', FM(K))) / 2;
    tx('起動', gx, top + K * 0.5, FM(K), ink, 'left', 'middle');
    tx('LAUNCH', gx, top + gh, FB(z, 900), ink, 'left', 'alphabetic', 1, z * 0.02);
  }
  tx(CTA(), x + sw / 2, cy + cz * 2.2, FB(cf, 800), ink, 'center', 'alphabetic', 1, cf * 0.12);
}

/* a checkbox strip: black, outlined (dimmed when off), the whole strip the control: the box at the top, 音響 stacked
   with the letters of SOUND beside it, the key at the foot. As a band: the box, the name across, the key at the right. */
function audioStrip(x, y, sw, sh, n, jp, en, k) {
  const on = AUDIO[n],
    c = O(),
    p = clamp(Math.min(sw, sh) * 0.11, 14, 36);
  hit(n, x, y, sw, sh);
  SR(x + 1.5, y + 1.5, sw - 3, sh - 3, on ? c : O(0.45), 3);
  if (hov(n)) SR(x + 10, y + 10, sw - 20, sh - 20, c, 2);
  const kz = clamp(Math.min(sw, sh) * 0.1, 16, 26),
    kw = TOUCH ? 0 : wd(k, FC(kz, 700), 1, 1) + kz * 0.9;
  if (sh > sw) {
    const iw = sw - 2 * p,
      b = Math.min(iw * 0.66, 130),
      zr = (2 * JQ - 0.06) / (4 * LQ + 0.72),
      lwr = stackLW(en, 100 * zr) / 100,
      keyH = kw ? kz * 1.6 + p * 0.8 : 0,
      jz = Math.min(iw / (1.16 + lwr), (sh - 2 * p - b * 1.3 - keyH) / (2 * JQ), 150),
      ez = jz * zr,
      lw = stackLW(en, ez),
      gw = jz * 1.16 + lw,
      gx = x + (sw - gw) / 2,
      top = y + p + Math.max(0, sh - 2 * p - b * 1.3 - keyH - stackJH(jp, jz)) * 0.12;
    tick(on, x + (sw - b) / 2, top, b, c, '#000');
    const ly = top + b * 1.3;
    if (!on) X.globalAlpha = 0.55;
    stackJ(jp, gx + gw - jz / 2, ly, jz, c);
    stackL(en, gx + lw / 2, ly + (stackJH(jp, jz) - stackLH(en, ez)) / 2, ez, c);
    X.globalAlpha = 1;
    // the state, giant and turned, in the strip's spare length
    const sy = ly + stackJH(jp, jz) + jz * 0.7,
      sl = y + sh - p - keyH - jz * 0.4 - sy,
      oz = Math.min((iw * 0.86) / 0.72, sl / (wd('OFF', FB(100, 900), 1, 2) / 100));
    if (oz > jz * 0.7) down(on ? 'ON' : 'OFF', x + sw / 2, sy, oz, on ? c : O(0.45), oz * 0.02);
    key(k, '', x + (sw - kw) / 2, y + sh - p - kz * 0.8, kz, c);
    return;
  }
  const b = sh * 0.46,
    keyR = kw ? kw + p : 0,
    jz0 = sh * 0.42,
    ez0 = sh * 0.34,
    lw0 = wd(jp, FM(jz0)) + jz0 * 0.4 + wd(en, FB(ez0, 900), 1, ez0 * 0.06),
    f = Math.min(1, (sw - 2 * p - b - p * 0.7 - keyR) / lw0),
    jz = jz0 * f,
    ez = ez0 * f,
    my = y + sh / 2;
  tick(on, x + p, my - b / 2, b, c, '#000');
  const lx = x + p + b + p * 0.7;
  if (!on) X.globalAlpha = 0.55;
  tx(jp, lx, my + jz * 0.04, FM(jz), c, 'left', 'middle');
  tx(en, lx + wd(jp, FM(jz)) + jz * 0.4, my + ez * 0.05, FB(ez, 900), c, 'left', 'middle', 1, ez * 0.06);
  X.globalAlpha = 1;
  key(k, '', x + sw - p - kw, my, kz, c);
}

// the unit's strip (a wide screen's spare width): 特務機関ネルフ stacked, NERV // MAGI SYSTEM turned beside it
function unitStrip(x, y, sw, sh) {
  SR(x + 1, y + 1, sw - 2, sh - 2, O(0.3), 2);
  const p = clamp(sw * 0.12, 14, 34),
    U = '特務機関ネルフ',
    S = 'NERV // MAGI SYSTEM',
    uz = Math.min((sw - 2 * p) / 1.52, (sh - 2 * p) / stackJH(U, 1), 90),
    nz = uz * 0.42,
    gw = uz * 1.52,
    gx = x + (sw - gw) / 2;
  stackJ(U, gx + gw - uz / 2, y + p, uz, O(0.8));
  down(S, gx + nz * 0.37, y + p + uz * 0.08, nz, O(0.55), nz * 0.12);
}

export function draw(t, { w, h, port }) {
  if (!port) {
    // strips from the top edge down to the note's band, in natural widths (of their height) grown to fill the width;
    // the unit's strip only where the width has room for it
    const nz = 15,
      FH = Math.round(nz * 2.45 + 46),
      sh = h - FH,
      base = [
        ['warn', 0.42],
        ['go', 0.8],
        ['fx', 0.22],
        ['mus', 0.22],
      ],
      sum = l => l.reduce((a, s) => a + s[1], 0);
    let list = [...base, ['unit', 0.2]],
      f = (w - (list.length - 1) * G) / (sum(list) * sh);
    if (f < 1) {
      list = base;
      f = (w - (list.length - 1) * G) / (sum(list) * sh);
    }
    let x = 0;
    list.forEach(([id, k], i) => {
      const sw = i === list.length - 1 ? w - x : Math.round(k * sh * f);
      if (id === 'warn') warnStrip(x, 0, sw, sh);
      else if (id === 'go') launchStrip(x, 0, sw, sh);
      else if (id === 'fx') audioStrip(x, 0, sw, sh, 'fx', '音響', 'SOUND', 'S');
      else if (id === 'mus') audioStrip(x, 0, sw, sh, 'mus', '音楽', 'MUSIC', 'M');
      else unitStrip(x, 0, sw, sh);
      x += sw + G;
    });
    note(w / 2, sh + (FH - 2.17 * nz) / 2 + 0.72 * nz, w - 96, nz, O(0.6), 'center');
    return;
  }
  // portrait: full-width bands from the top edge: the warning, LAUNCH (the spare height), SOUND, MUSIC; the note
  const nz = 18,
    FH = Math.round(nz * 2.45 + 56),
    hb = h - FH - 3 * G,
    ah = Math.round(clamp(hb * 0.13, 120, 190)),
    rh = Math.round(clamp(hb * 0.25, 220, 400)),
    lh = hb - 2 * ah - rh;
  let y = 0;
  warnStrip(0, y, w, rh);
  y += rh + G;
  launchStrip(0, y, w, lh);
  y += lh + G;
  audioStrip(0, y, w, ah, 'fx', '音響', 'SOUND', 'S');
  y += ah + G;
  audioStrip(0, y, w, ah, 'mus', '音楽', 'MUSIC', 'M');
  y += ah;
  note(w / 2, y + (h - y - 2.17 * nz) / 2 + 0.72 * nz, w - 56, nz, O(0.6), 'center');
}
