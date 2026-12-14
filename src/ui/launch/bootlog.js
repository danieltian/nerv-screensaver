/* 08 BOOT LOG (the MAGI's text dumps and the PASSWORD screen's prompt): a teletype log on black that prints in line
   by line over about 1.3 s and then holds: the MAGI's boot lines with OK boxed in green, the epilepsy warning printed
   in red as part of the log, the checkboxes as two log lines, and last the prompt 起動 LAUNCH ? with a block cursor
   blinking once a second. */
import { flip } from '../../core/util.js';
import {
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
  boxes,
  boxesW,
  fitz,
  fc,
  hit,
  hov,
  ln,
  note,
  pen,
  tx,
  wd,
  X,
} from './kit.js';

const BOOT = [
  ['MAGI SYSTEM 2.0 // BOOT SEQUENCE', ''],
  ['MELCHIOR·1', 'OK'],
  ['BALTHASAR·2', 'OK'],
  ['CASPER·3', 'OK'],
  ['DISPLAY UNIT 696', 'OK'],
];
const STEP = 0.11; // seconds a line

// the rows' heights at scale k (the prompt's size is fitted to the width separately)
function rows(k, zp) {
  const bx = boxesW({ z: 24 * k, dir: 'col', keys: true });
  return [
    70 * k,
    ...BOOT.map(() => 44 * k),
    18 * k,
    62 * k,
    46 * k,
    18 * k,
    44 * k,
    bx.h + 18 * k,
    26 * k,
    zp * 0.98,
    44 * k,
  ];
}
// the prompt's parts at size z
function prompt(z) {
  const kf = FM(z * 0.8),
    lf = FB(z, 900),
    kw = wd('起動', kf),
    lw = wd('LAUNCH ?', lf, 1, z * 0.04),
    g = z * 0.28,
    cw = z * 0.42;
  return { z, kf, lf, kw, lw, g, cw, tot: kw + g + lw + g * 0.7 + cw };
}

export function draw(t, { w, h, port }) {
  const m = port ? 60 : 64,
    W0 = Math.min(w - 2 * m, port ? 800 : 1120),
    x0 = (w - W0) / 2,
    ny = h - (port ? 116 : 74),
    top = port ? m + 20 : m,
    avail = ny - 56 - top,
    sum = a => a.reduce((s, v) => s + v, 0);
  // fit: the scale that fills the room (within reason), and the prompt as large as the width allows
  const zpOf = k => {
      const p = prompt(104 * k),
        room = W0 - 34 * k - 40 * k;
      return p.tot > room ? (104 * k * room) / p.tot : 104 * k;
    },
    need = sum(rows(1, zpOf(1))),
    // no larger than the longest boot line allows across the width
    kw = (W0 * 0.97) / (34 + wd(BOOT[0][0], FC(26, 700), 1, 26 * 0.08)),
    k = Math.max(0.55, Math.min(port ? 1.8 : 1.3, kw, avail / need)),
    zp = zpOf(k),
    R = rows(k, zp),
    ind = 34 * k, // the text after the '>'
    shown = RM ? R.length : Math.floor(t / STEP) + 1,
    done = shown >= R.length;
  let y = top + (port ? Math.max(0, (avail - sum(R)) * 0.35) : 0),
    i = 0;
  const row = () => i < shown;
  const lf = FC(26 * k, 700),
    ls = 26 * k * 0.08;
  // 0: the unit's name, ruled
  if (row()) {
    tx('特務機関ネルフ', x0, y + 34 * k, FM(30 * k), O());
    const nx = x0 + wd('特務機関ネルフ', FM(30 * k)) + 22 * k,
      nw = wd('NERV // MAGI SYSTEM', FB(16 * k, 800), 1, 3 * k);
    tx('NERV // MAGI SYSTEM', nx, y + 32 * k, FB(16 * k, 800), O(0.8), 'left', 'alphabetic', 1, 3 * k);
    if (nx + nw + 40 * k + wd('TTY 01', FC(18 * k, 700), 1, 3 * k) < x0 + W0)
      tx('TTY 01', x0 + W0, y + 32 * k, FC(18 * k, 700), O(0.6), 'right', 'alphabetic', 1, 3 * k);
    pen(O(0.7), 2);
    ln(x0, y + 54 * k, x0 + W0, y + 54 * k);
  }
  y += R[i++];
  // 1–5: the boot lines, a dotted leader to OK boxed in green
  for (const [s, st] of BOOT) {
    if (row()) {
      const by = y + 30 * k;
      tx('>', x0, by, lf, O(0.7));
      tx(s, x0 + ind, by, lf, O(), 'left', 'alphabetic', 1, ls);
      if (st) {
        const ow = wd(st, FB(20 * k, 900), 1, 2 * k) + 22 * k,
          ox = x0 + W0 - ow,
          sx = x0 + ind + wd(s, lf, 1, ls) + 16 * k;
        X.save();
        pen(O(0.45), 3 * k);
        X.setLineDash([3 * k, 9 * k]);
        ln(sx, by - 4 * k, ox - 14 * k, by - 4 * k);
        X.restore();
        SR(ox, by - 25 * k, ow, 32 * k, GR(), 2);
        tx(st, ox + ow / 2, by - 8.5 * k, FB(20 * k, 900), GR(), 'center', 'middle', 1, 2 * k);
      }
    }
    y += R[i++];
  }
  y += R[i++];
  // the warning, in red: the kanji boxed, EPILEPSY WARNING, then the flashing-lights line
  if (row()) {
    const z = 34 * k,
      kf = FM(z),
      kw = wd(JP, kf) + z * 0.7,
      ef = FB(
        Math.min(
          z,
          fitz(EN, z2 => FB(z2, 900), W0 - ind - kw - z * 0.6, z, 1, 0.05)
        ),
        900
      ),
      my = y + 30 * k;
    tx('!!', x0, my + 9 * k, FB(26 * k, 900), RED);
    SR(x0 + ind, my - z * 0.78, kw, z * 1.56, RED, 2.5);
    tx(JP, x0 + ind + kw / 2, my + z * 0.05, kf, RED, 'center', 'middle');
    tx(EN, x0 + ind + kw + z * 0.6, my + z * 0.05, ef, RED, 'left', 'middle', 1, z * 0.05);
  }
  y += R[i++];
  if (row()) {
    const room = W0 - ind,
      fz = fitz(FL, fc, room, 26 * k, 1, 0.1);
    tx(FL, x0 + ind, y + 30 * k, FC(fz, 700), RED, 'left', 'alphabetic', 1, fz * 0.1);
  }
  y += R[i++];
  y += R[i++];
  // the audio: a label line, then the checkboxes
  if (row()) {
    tx('>', x0, y + 30 * k, lf, O(0.7));
    tx('AUDIO OUTPUT // 音声出力', x0 + ind, y + 30 * k, lf, O(), 'left', 'alphabetic', 1, ls);
  }
  y += R[i++];
  if (row()) boxes(x0 + ind, y + 24 * k * 0.65 + 4 * k, { z: 24 * k, c: O(), dir: 'col' });
  y += R[i++];
  y += R[i++];
  // the prompt: 起動 LAUNCH ? and the cursor, inverted while the pointer is on it
  const p = prompt(zp),
    base = y + zp * 0.8,
    on = hov('go'),
    fg = on ? '#000' : O(),
    px = x0 + Math.max(ind, wd('>', FB(zp * 0.5, 900)) + zp * 0.22);
  hit('go', x0 - 10 * k, base - zp * 0.92, W0 + 20 * k, zp * 0.92 + R[R.length - 1] + 6 * k);
  if (row()) {
    if (on) FR(px - zp * 0.15, base - zp * 0.9, p.tot + zp * 0.3, zp * 1.12, O());
    tx('>', x0, base, FB(zp * 0.5, 900), O(0.7));
    let x = px;
    tx('起動', x, base, p.kf, fg);
    x += p.kw + p.g;
    tx('LAUNCH ?', x, base, p.lf, fg, 'left', 'alphabetic', 1, zp * 0.04);
    x += p.lw + p.g * 0.7;
    if (done && (RM || flip(t, 2))) FR(x, base - zp * 0.72, p.cw, zp * 0.72, fg);
  }
  y += R[i++];
  if (row()) tx(CTA(), px, y + 30 * k, FC(22 * k, 700), O(0.85), 'left', 'alphabetic', 1, 22 * k * 0.14);
  // while it prints, the cursor waits at the head of the next line
  if (!done) {
    let yy = top + (port ? Math.max(0, (avail - sum(R)) * 0.35) : 0);
    for (let j = 0; j < shown && j < R.length; j++) yy += R[j];
    FR(x0, yy + 10 * k, 16 * k, 24 * k, O());
  }
  note(w / 2, ny, w - 2 * m, port ? 20 : 15, O(0.6), 'center');
}
