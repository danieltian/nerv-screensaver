/* 20 LEVEL METERS (the segmented level bars under a SAFETY LINE, 57855, read as a mixing desk): 音響 SOUND and 音楽
   MUSIC are channel strips, each a tall pair of segmented meters stepping on twos a few times a second (dim and still
   while that channel is off) over its checkbox, name and key; the master is the LAUNCH plate beside them (under them
   on a tall screen). The warning ruled along the foot (stacked on a phone), the note under it. */
import { n1, quant } from '../../core/util.js';
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FC,
  FL,
  FM,
  FR,
  GR,
  JP,
  O,
  RED,
  RM,
  SR,
  X,
  fitz,
  hit,
  hov,
  key,
  keyW,
  ln,
  note,
  pen,
  tick,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

// the dB marks up the scale, at their height (0 the foot, 1 the top)
const MARKS = [
  ['+6', 1],
  ['0', 0.84],
  ['-6', 0.68],
  ['-12', 0.52],
  ['-24', 0.3],
  ['-48', 0],
];
// a channel's level at t (0 … 1), stepping six times a second; held at a steady level with reduced motion
function level(t, sd) {
  if (RM) return 0.62 + 0.04 * Math.sin(sd);
  const q = quant(t, 6);
  return Math.max(0.12, Math.min(0.97, 0.6 + 0.2 * n1(q * 0.9 + sd) + 0.14 * n1(q * 3.1 + sd * 7)));
}
// a segment's colour: green, then orange from the nominal level, red over 0 dB
const segC = (f, a) => (f < 0.62 ? GR(a) : f < 0.84 ? O(a) : `rgba(255,36,54,${a})`);

// one meter column: n segments from y (top) to y + h, lit up to lv (or none)
function column(x, y, w, h, n, lv) {
  const sg = h / n,
    gap = Math.max(3, sg * 0.22),
    lit = Math.round(lv * n);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      yy = y + h - (i + 1) * sg + gap / 2;
    FR(x, yy, w, sg - gap, segC(f, i < lit ? 1 : 0.13));
  }
}

// a channel strip: its name at the head, two meter columns and the dB scale, and at its foot the checkbox, the
// name in two languages and the key; the whole strip is the checkbox's control
function strip(t, x, y, w, h, z, ch, id, jp, en, k, sd) {
  const on = AUDIO[id],
    c = O(),
    p = Math.max(14, w * 0.08);
  hit(id, x, y, w, h);
  SR(x + 1.25, y + 1.25, w - 2.5, h - 2.5, on ? c : O(0.45), 2.5);
  if (hov(id)) SR(x + 8, y + 8, w - 16, h - 16, c, 2);
  // the head: CH 01, and ON or OFF
  const hz = z * 0.62;
  tx('CH ' + ch, x + p, y + p + hz * 0.74, FB(hz, 900), on ? c : O(0.55), 'left', 'alphabetic', 1, hz * 0.08);
  tx(
    on ? 'ON' : 'OFF',
    x + w - p,
    y + p + hz * 0.74,
    FB(hz, 900),
    on ? GR() : O(0.55),
    'right',
    'alphabetic',
    1,
    hz * 0.08
  );
  // the foot: the checkbox and the kanji (the key at the right), the English under them
  const b = z * 1.15,
    jz = z,
    ez = Math.min(
      z * 0.78,
      fitz(en, s => FB(s, 900), w - 2 * p, z * 0.78, 1, 0.08)
    ),
    kz = Math.max(13, z * 0.5),
    footH = b + z * 0.45 + ez * 0.74,
    fy = y + h - p - footH;
  pen(on ? O(0.6) : O(0.3), 2);
  ln(x + p, fy - p * 0.8, x + w - p, fy - p * 0.8);
  tick(on, x + p, fy, b, c, '#000');
  if (!on) X.globalAlpha = 0.55;
  tx(jp, x + p + b + z * 0.4, fy + b / 2 + jz * 0.04, FM(jz), c, 'left', 'middle');
  tx(en, x + p, fy + b + z * 0.45 + ez * 0.74, FB(ez, 900), c, 'left', 'alphabetic', 1, ez * 0.08);
  X.globalAlpha = 1;
  if (keyW(k, '', kz)) key(k, '', x + w - p - keyW(k, '', kz) + kz, fy + b / 2, kz, c);
  // the meters: two columns (L, R) and the scale at their right, between the head and the foot
  const my = y + p + hz + p * 0.9,
    mh = fy - p * 1.8 - my,
    sz = Math.max(15, Math.min(22, w * 0.07)),
    sw = wd('-48', FC(sz, 700)) + sz * 0.8,
    cw = Math.min(w * 0.24, (w - 2 * p - sw - 10) / 2),
    bx = x + (w - (2 * cw + 10 + sw)) / 2,
    n = Math.max(12, Math.min(30, Math.round(mh / 21)));
  column(bx, my, cw, mh, n, on ? level(t, sd) : 0);
  column(bx + cw + 10, my, cw, mh, n, on ? level(t, sd + 0.37) : 0);
  const sx = bx + 2 * cw + 10 + sz * 0.6;
  pen(on ? O(0.7) : O(0.35), 2);
  for (const [s, f] of MARKS) {
    const yy = my + mh * (1 - f);
    ln(sx - sz * 0.45, yy, sx - sz * 0.1, yy);
    tx(s, sx + sw - sz * 0.6, yy + 1, FC(sz, 700), on ? O(0.85) : O(0.4), 'right', 'middle');
  }
}

// the master: the LAUNCH plate, 主幹 MASTER at its head, 起動 over LAUNCH, the click line at its foot; accent with
// black type, black with an accent frame while the pointer is on it
function master(x, y, w, h, k = 1) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = Math.max(18, Math.min(40, Math.min(w, h) * 0.07));
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
  } else FR(x, y, w, h, O());
  const tz = Math.max(17, Math.min(26, h * 0.045)) * k,
    cz = Math.max(18, Math.min(28, h * 0.05)) * k,
    room = h - 2 * p - tz * 1.6 - cz * 1.9,
    lb = y + h - p - cz * 1.9;
  tx('主幹', x + p, y + p + tz * 0.85, FM(tz * 1.1), ink, 'left', 'alphabetic');
  tx(
    'MASTER // MAIN START',
    x + p + wd('主幹', FM(tz * 1.1)) + tz * 0.5,
    y + p + tz * 0.85,
    FB(tz * 0.8, 900),
    ink,
    'left',
    'alphabetic',
    1,
    tz * 0.12
  );
  if (w > h * 2) {
    // a wide plate: 起動 LAUNCH in one line
    const z0 = (room * 0.8) / 0.73,
      kw = wd('起動', FM(z0 * 0.82)),
      lw = wd('LAUNCH', FB(z0, 900), 1, z0 * 0.03),
      lz = z0 * Math.min(1, (w - 2 * p) / (kw + z0 * 0.25 + lw));
    tx('起動', x + p, lb - room * 0.06, FM(lz * 0.82), ink, 'left', 'alphabetic');
    tx(
      'LAUNCH',
      x + p + (kw * lz) / z0 + lz * 0.25,
      lb - room * 0.06,
      FB(lz, 900),
      ink,
      'left',
      'alphabetic',
      1,
      lz * 0.03
    );
  } else {
    // 起動 over LAUNCH
    const lz = fitz('LAUNCH', s => FB(s, 900), w - 2 * p, (room * 0.5) / 0.73, 1, 0.03),
      kz = Math.min(
        fitz('起動', s => FM(s), w - 2 * p, (room * 0.42) / 0.9),
        lz * 1.6
      );
    tx('起動', x + p - kz * 0.03, lb - lz * 0.73 - room * 0.06, FM(kz), ink, 'left', 'alphabetic');
    tx('LAUNCH', x + p - lz * 0.03, lb, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  }
  tx(CTA(), x + p, y + h - p, FC(cz, 700), ink, 'left', 'alphabetic', 1, cz * 0.14);
}

// the head: 音声出力 AUDIO OUTPUT outlined, the unit at the right
function head(x, y, w, z) {
  const jf = FM(z),
    ef = FB(z * 0.66, 900),
    jw = wd('音声出力', jf),
    bw = jw + wd('AUDIO OUTPUT', ef, 1, z * 0.08) + z * 1.3;
  SR(x + 1.25, y + 1.25, bw - 2.5, z * 1.5 - 2.5, O(), 2.5);
  tx('音声出力', x + z * 0.4, y + z * 0.8, jf, O(), 'left', 'middle');
  tx('AUDIO OUTPUT', x + z * 0.9 + jw, y + z * 0.8, ef, O(), 'left', 'middle', 1, z * 0.08);
  if (w - bw > z * 14)
    tx('NERV // MAGI SYSTEM', x + w, y + z * 0.8, FB(z * 0.62, 800), O(0.8), 'right', 'middle', 1, z * 0.12);
}

// the warning in two lines (a short portrait screen): 癲癇警告 boxed and EPILEPSY WARNING, then the flashing-lights
// line, centred on cx and fitted to mw; returns the height
function warn2(cx, y, mw, z, draw = true) {
  const kf = FM(z * 1.1),
    kw = wd(JP, kf) + z * 0.8,
    k1 = Math.min(1, mw / (kw + z * 0.7 + wd(EN, FB(z, 900), 1, z * 0.06))),
    zz = z * k1,
    kh = zz * 1.55,
    lz = fitz(FL, s => FB(s, 800), mw, zz * 0.62, 1, 0.06),
    hh = kh + zz * 0.45 + lz * 0.74;
  if (!draw) return hh;
  const kf2 = FM(zz * 1.1),
    kw2 = wd(JP, kf2) + zz * 0.8,
    ew = wd(EN, FB(zz, 900), 1, zz * 0.06),
    x0 = cx - (kw2 + zz * 0.7 + ew) / 2;
  SR(x0 + 1.25, y + 1.25, kw2 - 2.5, kh - 2.5, RED, 2.5);
  tx(JP, x0 + kw2 / 2, y + kh / 2 + zz * 0.06, kf2, RED, 'center', 'middle');
  tx(EN, x0 + kw2 + zz * 0.7, y + kh / 2 + zz * 0.05, FB(zz, 900), RED, 'left', 'middle', 1, zz * 0.06);
  tx(FL, cx, y + kh + zz * 0.45 + lz * 0.74, FB(lz, 800), RED, 'center', 'alphabetic', 1, lz * 0.06);
  return hh;
}

export function draw(t, { w, h, port }) {
  if (!port) {
    const m = 60,
      CW = Math.min(w - 2 * m, 2000),
      x0 = (w - CW) / 2,
      ny = h - 72,
      wz = Math.min(28, (28 * (CW - 160)) / warnRow(0, 0, 28, false)),
      wy = ny - 76,
      hz = 26,
      top = m + hz * 1.5 + 34,
      bot = wy - wz * 0.78 - 50;
    if (w / h >= 1.2) {
      // the strips at the left, the master plate beside them
      const sh = bot - top,
        sw = Math.max(200, Math.min(270, sh * 0.4)),
        sg = 22,
        pg = 44,
        pw = Math.min(CW - 2 * sw - sg - pg, Math.max(640, sh * 1.3), 900),
        gw = 2 * sw + sg + pg + pw,
        gx = x0 + (CW - gw) / 2,
        z = Math.min(30, sw * 0.13);
      head(gx, m, gw, hz);
      strip(t, gx, top, sw, sh, z, '01', 'fx', '音響', 'SOUND', 'S', 1.3);
      strip(t, gx + sw + sg, top, sw, sh, z, '02', 'mus', '音楽', 'MUSIC', 'M', 5.9);
      master(gx + 2 * sw + sg + pg, top, pw, sh);
    } else {
      // a squarer screen: the strips side by side, the master plate under them
      const ph = Math.max(240, Math.min(340, (bot - top) * 0.3)),
        g = 40,
        sh = bot - top - ph - g,
        sw = (CW - 28) / 2;
      head(x0, m, CW, hz);
      strip(t, x0, top, sw, sh, 36, '01', 'fx', '音響', 'SOUND', 'S', 1.3);
      strip(t, x0 + sw + 28, top, sw, sh, 36, '02', 'mus', '音楽', 'MUSIC', 'M', 5.9);
      master(x0, top + sh + g, CW, ph, 1.2);
    }
    const tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(x0, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, x0 + CW, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, ny, CW, 15, O(0.6), 'center');
    return;
  }
  // portrait: the two strips side by side, the plate under them, the warning, the note
  const m = 48,
    W0 = w - 2 * m,
    nz = 19,
    ny = h - m - nz * 1.45,
    big = h >= 1400,
    wH = big ? warnStack(w / 2, 0, 56, W0, false) : warn2(w / 2, 0, W0, 40, false),
    wTop = ny - nz - (big ? 50 : 40) - wH,
    hz = 28,
    top = m + hz * 1.5 + 30,
    ph = big ? 300 : 210,
    g = big ? 44 : 30,
    sh = wTop - g - ph - g - top,
    sw = (W0 - 24) / 2;
  head(m, m, W0, hz);
  strip(t, m, top, sw, sh, 40, '01', 'fx', '音響', 'SOUND', 'S', 1.3);
  strip(t, m + sw + 24, top, sw, sh, 40, '02', 'mus', '音楽', 'MUSIC', 'M', 5.9);
  master(m, top + sh + g, W0, ph, 1.35);
  if (big) warnStack(w / 2, wTop, 56, W0);
  else warn2(w / 2, wTop, W0, 40);
  note(w / 2, ny, w - 64, nz, O(0.6), 'center');
}
