/* 30 STAMP (the MAGI 提訴 sheet's FILE / CODE lines, 103217, made a paper order): a flat form panel, 命令書 ORDER
   SHEET, its ruled fields FILE MAGI-LAUNCH and CODE 696, 音響 SOUND and 音楽 MUSIC whose values are their checkboxes,
   and 注意 CAUTION the warning in red; beside it (under it on a tall screen) a giant square seal, 承認 over 起動, that
   is the LAUNCH button: outlined in the accent, filled solid while the pointer is on it, as if pressed. */
import {
  AUDIO,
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
  SR,
  TOUCH,
  X,
  fitz,
  hit,
  hov,
  key,
  ln,
  note,
  pen,
  tick,
  tx,
  wd,
} from './kit.js';

const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS',
  fbz = z => FB(z, 900),
  fb8 = z => FB(z, 800);

/* the form, fw wide at scale k; narrow: the labels' Japanese over their English and the warning in four lines.
   Returns its height (draw false only measures it). */
function form(x, y, fw, k, narrow, draw = true) {
  const hh = 58 * k,
    rh = (narrow ? 92 : 78) * k,
    ch = (narrow ? 228 : 146) * k,
    H0 = hh + rh * 4 + ch;
  if (!draw) return H0;
  const lw = (narrow ? 150 : 236) * k, // the labels' column
    vx = x + lw + 26 * k, // the values' left edge
    vw = x + fw - 26 * k - vx,
    c = O();
  // the sheet: outlined, the header bar filled
  SR(x + 1, y + 1, fw - 2, H0 - 2, c, 2.5);
  FR(x, y, fw, hh, c);
  const tf = FM(32 * k),
    tw = wd('命令書', tf);
  tx('命令書', x + 20 * k, y + hh / 2 + 2 * k, tf, '#000', 'left', 'middle');
  tx('ORDER SHEET', x + 34 * k + tw, y + hh / 2 + 2 * k, FB(19 * k, 900), '#000', 'left', 'middle', 1, 2 * k);
  const ow = 34 * k + tw + wd('ORDER SHEET', FB(19 * k, 900), 1, 2 * k);
  if (fw - ow > 330 * k)
    tx(
      'NERV // MAGI SYSTEM',
      x + fw - 20 * k,
      y + hh / 2 + 2 * k,
      FB(15 * k, 800),
      '#000',
      'right',
      'middle',
      1,
      3 * k
    );
  // the label column's rule
  pen(O(0.4), 1.5);
  ln(x + lw, y + hh, x + lw, y + H0);
  // a field's label: the Japanese and the English beside it, or over it when narrow
  const lab = (jp, en, yy, hgt, col) => {
    const my = yy + hgt / 2;
    if (narrow) {
      tx(jp, x + 18 * k, my - 6 * k, FM(32 * k), col, 'left', 'alphabetic');
      tx(en, x + 18 * k, my + 24 * k, FB(19 * k, 900), col, 'left', 'alphabetic', 1, 1.5 * k);
    } else {
      const jf = FM(28 * k);
      tx(jp, x + 20 * k, my + 1 * k, jf, col, 'left', 'middle');
      tx(en, x + 32 * k + wd(jp, jf), my + 2 * k, FB(16 * k, 900), col, 'left', 'middle', 1, 2 * k);
    }
  };
  const rule = yy => {
    pen(O(0.4), 1.5);
    ln(x, yy, x + fw, yy);
  };
  let yy = y + hh;
  // FILE and CODE
  for (const [jp, en, v, z] of [
    ['書類', 'FILE', 'MAGI-LAUNCH', 40],
    ['番号', 'CODE', '696', 52],
  ]) {
    lab(jp, en, yy, rh, O(0.85));
    const vz = fitz(v, fbz, vw, z * k, 1, 0.06);
    tx(v, vx, yy + rh / 2 + vz * 0.36, FB(vz, 900), c, 'left', 'alphabetic', 1, vz * 0.06);
    yy += rh;
    rule(yy);
  }
  // SOUND and MUSIC: the value is the checkbox, ON or OFF, the key at the right; the whole row the control
  for (const [n, jp, en, kc] of [
    ['fx', '音響', 'SOUND', 'S'],
    ['mus', '音楽', 'MUSIC', 'M'],
  ]) {
    const on = AUDIO[n],
      my = yy + rh / 2,
      b = 44 * k,
      kz = 17 * k;
    hit(n, x, yy, fw, rh);
    if (hov(n)) SR(x + 6, yy + 6, fw - 12, rh - 12, c, 1.5);
    if (!on) X.globalAlpha = 0.55;
    lab(jp, en, yy, rh, O(0.85));
    X.globalAlpha = 1;
    tick(on, vx, my - b / 2, b, c, '#000');
    tx(
      on ? 'ON' : 'OFF',
      vx + b + 20 * k,
      my + 13 * k,
      FB(36 * k, 900),
      on ? c : O(0.5),
      'left',
      'alphabetic',
      1,
      2 * k
    );
    if (!TOUCH) key(kc, '', x + fw - 24 * k - (wd(kc, FC(kz, 700), 1, 1) + kz * 0.9), my, kz, O(0.85));
    yy += rh;
    rule(yy);
  }
  // CAUTION: the warning, in red
  lab('注意', 'CAUTION', yy, narrow ? 100 * k : ch, RED);
  if (narrow) {
    const kz = fitz(JP, z => FM(z), vw, 44 * k, 1, 0.1),
      ez = fitz(EN, fbz, vw, 34 * k, 1, 0.05),
      lz = Math.min(fitz(L1, fb8, vw, 27 * k, 1, 0.06), fitz(L2, fb8, vw, 27 * k, 1, 0.06));
    let by = yy + 22 * k + kz * 0.88;
    tx(JP, vx, by, FM(kz), RED, 'left', 'alphabetic', 1, kz * 0.1);
    by += 18 * k + ez * 0.74;
    tx(EN, vx, by, FB(ez, 900), RED, 'left', 'alphabetic', 1, ez * 0.05);
    by += 16 * k + lz * 0.74;
    tx(L1, vx, by, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
    tx(L2, vx, by + lz * 1.35, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  } else {
    const jf = FM(40 * k),
      jw = wd(JP, jf, 1, 4 * k),
      ez = fitz(EN, fbz, vw - jw - 20 * k, 34 * k, 1, 0.05),
      lz = fitz(FL, fb8, vw, 24 * k, 1, 0.06),
      by = yy + ch * 0.44;
    tx(JP, vx, by, jf, RED, 'left', 'alphabetic', 1, 4 * k);
    tx(EN, vx + jw + 20 * k, by - 1 * k, FB(ez, 900), RED, 'left', 'alphabetic', 1, ez * 0.05);
    tx(FL, vx, by + 24 * k + lz * 0.74, FB(lz, 800), RED, 'left', 'alphabetic', 1, lz * 0.06);
  }
  return H0;
}

/* the seal, S square: a thick frame, 承認 over 起動; outlined in the accent, filled solid while the pointer is on it.
   LAUNCH and the click line under it, part of the button. Returns the height used. */
const SEAL = 1.36; // the seal and its caption's height, in S
function seal(x, y, S) {
  const on = hov('go'),
    c = O(),
    bw = S * 0.075,
    ink = on ? '#000' : c,
    lz = fitz('LAUNCH', fbz, S, S * 0.3, 1, 0.04),
    cz = Math.min(S * 0.06, 26),
    cf = fitz(CTA(), z => FB(z, 800), S, cz, 1, 0.12),
    hgt = S * SEAL;
  hit('go', x - 10, y - 10, S + 20, hgt + 20);
  if (on) FR(x, y, S, S, c);
  else {
    X.strokeStyle = c;
    X.lineWidth = bw;
    X.lineJoin = 'miter';
    X.strokeRect(x + bw / 2, y + bw / 2, S - bw, S - bw);
  }
  // the four characters, each in a quarter of the inside
  const ins = bw + S * 0.05,
    cell = (S - 2 * ins) / 2,
    kz = cell * 0.96;
  [
    ['承', 0, 0],
    ['認', 1, 0],
    ['起', 0, 1],
    ['動', 1, 1],
  ].forEach(([ch, i, j]) =>
    tx(ch, x + ins + cell * (i + 0.5), y + ins + cell * (j + 0.5) + kz * 0.04, FM(kz), ink, 'center', 'middle')
  );
  const ly = y + S + S * 0.06 + lz * 0.72;
  tx('LAUNCH', x + S / 2, ly, FB(lz, 900), c, 'center', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + S / 2, y + hgt, FB(cf, 800), O(0.9), 'center', 'alphabetic', 1, cf * 0.12);
  return hgt;
}

export function draw(t, { w, h, port }) {
  const m = port ? 48 : 60,
    nz = port ? 18 : 15,
    ny = h - m + 8 - nz * 1.45;
  note(w / 2, ny, w - (port ? 56 : 2 * m), nz, O(0.6), 'center');
  const top = m,
    bot = ny - nz - (port ? 50 : 40),
    ah = bot - top,
    aw = w - 2 * m;
  // side by side: the form (930 × 526 at k = 1) and the seal (0.8 of its height); stacked: the seal under it
  const W1 = 930,
    H1 = form(0, 0, 0, 1, false, false),
    kSide = port ? 0 : Math.min(1.3, ah / Math.max(H1, H1 * 0.8 * SEAL), aw / (W1 + 90 + H1 * 0.8)),
    narrow = port || aw < 1000,
    W2 = narrow ? 660 : W1,
    H2 = form(0, 0, 0, 1, narrow, false),
    kStack = Math.min(port ? 1.35 : 1, aw / W2, ah / (H2 + 60 + H2 * 0.5 * SEAL));
  if (kSide >= kStack) {
    const k = kSide,
      fw = W1 * k,
      fh = H1 * k,
      S = fh * 0.8,
      gw = fw + 90 * k + S,
      x0 = (w - gw) / 2,
      y0 = top + (ah - fh) / 2;
    form(x0, y0, fw, k, false);
    seal(x0 + fw + 90 * k, y0 + (fh - S * SEAL) / 2, S);
    return;
  }
  // stacked: the form as wide as it may be; the seal as large as the height left lets it, centred under it
  const k = kStack,
    fw = Math.min(aw, W2 * k * 1.15),
    fh = H2 * k,
    S = Math.min(fw * 0.7, (ah - fh - 60 * k) / SEAL),
    gap = Math.max(60 * k, (ah - fh - S * SEAL) / 3),
    y0 = top + Math.max(0, (ah - fh - gap - S * SEAL) / 2);
  form((w - fw) / 2, y0, fw, k, narrow);
  seal((w - S) / 2, y0 + fh + gap, S);
}
