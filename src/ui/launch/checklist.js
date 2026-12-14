/* 09 CHECKLIST (the launch sequence the bridge reads out before a sortie): a short ruled table, each step's name in
   Japanese and English with its status at the right: MAIN POWER and the MAGI done in green, the epilepsy warning a
   red row marked 注意 CAUTION, the effects and the music as rows whose status is their checkbox, and under the table
   one flat LAUNCH plate. */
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
  SR,
  fitz,
  fc,
  fb,
  hit,
  hov,
  key,
  keyW,
  ln,
  note,
  pen,
  tick,
  tx,
  wd,
  X,
} from './kit.js';

// a status label in an outlined box, right-aligned at x; returns its width
function stat(jp, en, x, y, z, c) {
  const jf = FM(z * 1.05),
    ef = FB(z * 0.82, 900),
    jw = wd(jp, jf),
    ew = wd(en, ef, 1, z * 0.08),
    bw = jw + ew + z * 1.6,
    bh = z * 1.7;
  SR(x - bw, y - bh / 2, bw, bh, c, 2.5);
  tx(jp, x - bw + z * 0.55, y + z * 0.05, jf, c, 'left', 'middle');
  tx(en, x - bw + z * 0.55 + jw + z * 0.5, y + z * 0.06, ef, c, 'left', 'middle', 1, z * 0.08);
  return bw;
}

export function draw(t, { w, h, port }) {
  const m = port ? 56 : 64,
    W0 = Math.min(w - 2 * m, port ? 820 : 1300),
    x0 = (w - W0) / 2,
    ny = h - (port ? 116 : 70),
    top = port ? m + 10 : m - 6,
    // the table's rows at scale 1: the header, five steps (the warning's taller), the gap, the plate
    rh = port ? 96 : 76,
    wr = port ? 196 : 100,
    need = 74 + rh * 4 + wr + 34 + (port ? 230 : 150) + 40,
    k = Math.max(0.6, Math.min(port ? 1.45 : 1.1, (ny - 50 - top) / need)),
    z = (port ? 25 : 23) * k,
    nx = x0 + 70 * k, // the step's name, after its number
    sx = x0 + W0; // the status column's right edge
  let y = top + Math.max(0, (ny - 50 - top - need * k) * 0.45);
  // the header: the title boxed, the unit at the right, a thick rule
  {
    const tf = FM(36 * k),
      ef = FB(22 * k, 900),
      tw = wd('発進準備', tf) + wd('LAUNCH SEQUENCE', ef, 1, 2 * k) + 50 * k;
    FR(x0, y, tw, 52 * k, O());
    tx('発進準備', x0 + 16 * k, y + 27 * k, tf, '#000', 'left', 'middle');
    tx('LAUNCH SEQUENCE', x0 + 34 * k + wd('発進準備', tf), y + 28 * k, ef, '#000', 'left', 'middle', 1, 2 * k);
    if (W0 - tw > 300 * k)
      tx('NERV // MAGI SYSTEM', sx, y + 28 * k, FB(16 * k, 800), O(0.8), 'right', 'middle', 1, 3 * k);
    pen(O(), 4 * k);
    ln(x0, y + 66 * k, sx, y + 66 * k);
    y += 74 * k;
  }
  // a step: its number, its name in two languages (the English under the Japanese on a narrow screen)
  const name = (n, jp, en, yy, c, hh) => {
    const my = yy + hh / 2;
    tx(n, x0 + 4 * k, my + 1, FB(24 * k, 900), c === RED ? RED : O(0.55), 'left', 'middle');
    const jf = FM(z * 1.25);
    tx(jp, nx, port ? my - z * 0.6 : my + z * 0.06, jf, c, 'left', 'middle');
    if (port) tx(en, nx, my + z * 0.85, FB(z * 0.82, 900), c, 'left', 'middle', 1, z * 0.08);
    else tx(en, nx + wd(jp, jf) + z * 0.7, my + z * 0.07, FB(z * 0.9, 900), c, 'left', 'middle', 1, z * 0.08);
  };
  const rule = yy => {
    pen(O(0.35), 1.5);
    ln(x0, yy, sx, yy);
  };
  // 01, 02: done
  for (const [n, jp, en, sj, se] of [
    ['01', '主電源', 'MAIN POWER', '接続', 'ON LINE'],
    ['02', '三系統', 'MAGI SYSTEM', '承認', 'APPROVED'],
  ]) {
    name(n, jp, en, y, O(), rh * k);
    stat(sj, se, sx, y + (rh * k) / 2, z * 0.8, GR());
    y += rh * k;
    rule(y);
  }
  // 03: the warning, in red, the flashing-lights line under it
  {
    const hh = wr * k,
      jf = FM(z * 1.25),
      ty = y + (port ? 34 * k : 32 * k);
    tx('03', x0 + 4 * k, ty + 1, FB(24 * k, 900), RED, 'left', 'middle');
    tx(JP, nx, ty + z * 0.06, jf, RED, 'left', 'middle');
    const sw = stat('注意', 'CAUTION', sx, ty, z * 0.8, RED),
      room = sx - nx;
    if (port) {
      // the English under the kanji, then the line in two
      const ez = fitz(EN, fb, room, z * 1.05, 1, 0.08),
        lz = fitz('CONTAINS FLASHING LIGHTS', fc, room, z * 1.0, 1, 0.1),
        ly = ty + z * 0.95 + ez * 0.5;
      tx(EN, nx, ly, FB(ez, 900), RED, 'left', 'middle', 1, ez * 0.08);
      tx('CONTAINS FLASHING LIGHTS', nx, ly + ez * 0.6 + lz * 1.1, FC(lz, 700), RED, 'left', 'middle', 1, lz * 0.1);
      tx('AND STROBE EFFECTS', nx, ly + ez * 0.6 + lz * 2.45, FC(lz, 700), RED, 'left', 'middle', 1, lz * 0.1);
    } else {
      const ex = nx + wd(JP, jf) + z * 0.7,
        ez = fitz(EN, fb, sx - sw - 24 * k - ex, z * 0.9, 1, 0.08);
      tx(EN, ex, ty + z * 0.07, FB(ez, 900), RED, 'left', 'middle', 1, ez * 0.08);
      const lz = fitz(FL, fc, room, z * 0.95, 1, 0.1);
      tx(FL, nx, y + hh * 0.7, FC(lz, 700), RED, 'left', 'middle', 1, lz * 0.1);
    }
    y += hh;
    rule(y);
  }
  // 04, 05: the effects and the music, their status the checkbox (the whole row is the control)
  for (const [n, jp, en, id, kc] of [
    ['04', '音響', 'SOUND', 'fx', 'S'],
    ['05', '音楽', 'MUSIC', 'mus', 'M'],
  ]) {
    const hh = rh * k,
      my = y + hh / 2,
      on = AUDIO[id],
      b = z * 1.7,
      kz = z * 0.62,
      kw = keyW(kc, '', kz),
      bx = sx - b - (kw ? kw + z * 0.4 : 0),
      st = on ? 'ON' : 'OFF',
      sf = FB(z * 0.9, 900);
    hit(id, x0 - 8 * k, y + 2, W0 + 16 * k, hh - 4);
    if (hov(id)) SR(x0 - 6 * k, y + 4, W0 + 12 * k, hh - 8, O(), 1.5);
    if (!on) X_alpha(0.55);
    name(n, jp, en, y, O(), hh);
    tx(st, bx - z * 0.7, my + z * 0.06, sf, on ? GR() : O(), 'right', 'middle', 1, z * 0.08);
    X_alpha(1);
    tick(on, bx, my - b / 2, b, O(), '#000');
    if (kw) key(kc, '', sx - kw + kz * 0.4, my, kz, O(0.85));
    y += hh;
    rule(y);
  }
  // the LAUNCH plate: flat accent, black type; inverted while the pointer is on it
  y += 34 * k;
  {
    const ph = (port ? 230 : 150) * k,
      on = hov('go'),
      fg = on ? O() : '#000';
    hit('go', x0, y, W0, ph);
    if (on) SR(x0 + 2, y + 2, W0 - 4, ph - 4, O(), 4);
    else FR(x0, y, W0, ph, O());
    const pad = 30 * k,
      kf = z => FM(z * 0.8),
      parts = zz => wd('起動', kf(zz)) + zz * 0.3 + wd('LAUNCH', FB(zz, 900), 1, zz * 0.04),
      lz = Math.min((port ? 120 : 96) * k, ((W0 - 2 * pad) * (port ? 104 : 96) * k) / parts((port ? 104 : 96) * k)),
      base = y + ph * (port ? 0.56 : 0.6);
    tx('起動', x0 + pad, base, kf(lz), fg);
    tx('LAUNCH', x0 + pad + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
    const cz = Math.min(22 * k, fitz(CTA(), fc, W0 - 2 * pad, 22 * k, 1, 0.14));
    tx(CTA(), x0 + pad, y + ph - (port ? 32 : 24) * k, FC(cz, 700), fg, 'left', 'alphabetic', 1, cz * 0.14);
    if (!port) key('ENTER', '', x0 + W0 - pad - keyWidth('ENTER', 16 * k), y + ph - 30 * k, 16 * k, fg);
  }
  note(w / 2, ny, w - 2 * m, port ? 20 : 15, O(0.6), 'center');
}
// the label's dimming for an unticked row
function X_alpha(a) {
  X.globalAlpha = a;
}
const keyWidth = (k, z) => keyW(k, '', z) - z;
