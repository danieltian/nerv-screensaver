/* 03 EMERGENCY BAND (the 非常事態 / EMERGENCY screen, 5374): one giant 起動 LAUNCH between two striped bars whose
   dark-red chevrons point at it and drift slowly towards it; the warning rides the top bar on black, the checkboxes,
   the key and the note the bottom one. */
import { stripes } from '../../core/draw.js';
import {
  A,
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
  SR,
  X,
  boxes,
  boxesW,
  fb,
  fitz,
  hit,
  hov,
  key,
  keyW,
  ln,
  note,
  pen,
  tx,
  wd,
} from './kit.js';

// a striped bar, the stripes mirrored about the middle so they make chevrons pointing down (or up) at the word
function bar(w, y, hh, down, s, off) {
  if (hh <= 0) return;
  const D = A('r', 0.34);
  X.save();
  X.beginPath();
  X.rect(0, y, w, hh);
  X.clip();
  if (down) X.translate(0, y);
  else {
    X.translate(0, y + hh);
    X.scale(1, -1);
  }
  stripes(w / 2, 0, w / 2, hh, D, s, off);
  X.translate(w / 2, 0);
  X.scale(-1, 1);
  stripes(0, 0, w / 2, hh, D, s, off);
  X.restore();
}
// the top bar's warning, its block's top at y: |癲癇警告| on black, then the English on black; returns its height
function warning(w, y, kz, ez0, lines, draw = true) {
  const kf = FM(kz),
    kt = wd(JP, kf, 1, kz * 0.35),
    ky = y + kz * 0.75,
    ew = Math.max(...lines.map(s => wd(s, FB(ez0, 900), 1, ez0 * 0.08))),
    ez = Math.min(ez0, (ez0 * (w - 80)) / ew),
    ew2 = (ew * ez) / ez0,
    ey = ky + kz * 1.25,
    hh = kz * 2 + ez * (lines.length * 1.4 + 0.3);
  if (!draw) return hh;
  FR(w / 2 - kt / 2 - kz * 0.8, ky - kz * 0.75, kt + kz * 1.6, kz * 1.5, '#000');
  tx(JP, w / 2 + kz * 0.17, ky + kz * 0.04, kf, RED, 'center', 'middle', 1, kz * 0.35);
  FR(w / 2 - kt / 2 - kz * 0.62, ky - kz * 0.5, kz * 0.12, kz, RED);
  FR(w / 2 + kt / 2 + kz * 0.5, ky - kz * 0.5, kz * 0.12, kz, RED);
  FR(w / 2 - ew2 / 2 - 18, ey - ez * 0.3, ew2 + 36, ez * (0.6 + lines.length * 1.4), '#000');
  lines.forEach((s, i) =>
    tx(s, w / 2, ey + ez * 0.75 + i * ez * 1.4, FB(ez, 900), RED, 'center', 'middle', 1, ez * 0.08)
  );
  return hh;
}

export function draw(t, { w, h, port }) {
  const s = port ? 56 : 62,
    off = RM ? 0 : -((t * 20) % (s * 2)),
    // the warning's block, and the bottom bar's black box
    kz = port ? 84 : 76,
    ez = port ? 30 : 22,
    lines = port ? [EN, FL] : [EN + '  ·  ' + FL],
    wh = warning(w, 0, kz, ez, lines, false),
    pad = port ? Math.max(50, h * 0.05) : 40,
    bh = port ? 240 : 150,
    // the bars: as in the still (about the top 30 % and the bottom 28 %), and never smaller than what they carry
    z0 = Math.max(port ? h * 0.25 : h * 0.3, wh + 2 * pad + 14),
    z1 = h - Math.max(port ? h * 0.3 : h * 0.28, bh + 2 * pad + 14);
  bar(w, 0, z0 - 14, true, s, off);
  bar(w, z1 + 14, h - z1 - 14, false, s, off);
  warning(w, (z0 - 14 - wh) / 2, kz, ez, lines);
  // the giant word, centred between the bars, inverted while the pointer is on it
  const mid = (z0 + z1) / 2,
    sx = 0.66,
    on = hov('go'),
    fg = on ? '#000' : O();
  if (!port) {
    const lz0 = ((z1 - z0) * 0.5) / 0.72,
      kw = wd('起動', FM(lz0 * 0.86)),
      lw = wd('LAUNCH', FB(lz0, 900), sx),
      tot = kw + lz0 * 0.14 + lw,
      k = Math.min(1, (w * 0.88) / tot),
      lz = lz0 * k,
      cap = lz * 0.72,
      base = mid + (cap - 80) / 2,
      x0 = w / 2 - (tot * k) / 2;
    hit('go', x0 - 24, base - cap - 24, tot * k + 48, cap + 104);
    if (on) FR(x0 - 24, base - cap - 24, tot * k + 48, cap + 40, O());
    tx('起動', x0, base, FM(lz * 0.86), fg);
    tx('LAUNCH', x0 + (kw + lz0 * 0.14) * k, base, FB(lz, 900), fg, 'left', 'alphabetic', sx);
    pen(O(), 4);
    ln(w * 0.06, base + 26, w * 0.94, base + 26);
    tx(CTA(), w / 2, base + 66, FC(22, 700), O(0.9), 'center', 'middle', 1, 3);
  } else {
    // 起動 over LAUNCH; their block (起動's top to the click line) is 1.41 lz + 90 high
    const lz = Math.min(fitz('LAUNCH', fb, w * 0.88, 400, sx), (z1 - z0 - 140) / 1.41),
      base = mid - (90 - 1.41 * lz) / 2,
      lw = wd('LAUNCH', FB(lz, 900), sx),
      top = base - 1.41 * lz;
    hit('go', w / 2 - lw / 2 - 24, top - 20, lw + 48, 1.41 * lz + 110);
    if (on) FR(w / 2 - lw / 2 - 24, top - 20, lw + 48, 1.41 * lz + 40, O());
    tx('起動', w / 2, base - lz * 0.86, FM(lz * 0.62), fg, 'center');
    tx('LAUNCH', w / 2, base, FB(lz, 900), fg, 'center', 'alphabetic', sx);
    pen(O(), 4);
    ln(w * 0.06, base + 30, w * 0.94, base + 30);
    tx(CTA(), w / 2, base + 76, FC(28, 700), O(0.9), 'center', 'middle', 1, 3);
  }
  // the bottom bar's black box: the checkboxes (and, on a desktop, the key), then the note
  const bw = port ? w - 100 : Math.min(w - 120, 980),
    bTop = z1 + 14 + (h - z1 - 14 - bh) / 2;
  FR(w / 2 - bw / 2, bTop, bw, bh, '#000');
  SR(w / 2 - bw / 2, bTop, bw, bh, O(0.6), 1.5);
  if (port) {
    const o = { z: 40, c: O(), al: 'center' },
      bx = boxesW(o);
    o.z *= Math.min(1, (bw - 60) / bx.w);
    boxes(w / 2, bTop + 55, o);
    note(w / 2, bTop + 157, bw - 60, 18, O(0.6), 'center');
  } else {
    const kw = keyW('ENTER', 'LAUNCH', 15),
      o = { z: 21, c: O() },
      bx = boxesW(o);
    o.z *= Math.min(1, (bw - 60 - (kw ? kw + 44 : 0)) / bx.w);
    const by = bTop + 47,
      r = boxes(w / 2 - bw / 2 + 30, by, o);
    key('ENTER', 'LAUNCH', w / 2 - bw / 2 + 30 + r.w + 44, by, 15, O());
    note(w / 2 - bw / 2 + 30, by + 64, bw - 60, 14, O(0.6));
  }
}
