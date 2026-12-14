/* 02 DANGER CARD (the DANGER / 危険 screen, 8891): the warning is the screen. A dark red field crossed by a black band
   holding EPILEPSY WARNING in giant type in the field's red, 癲癇警告 boxed above it and the flashing-lights line boxed
   below; LAUNCH and the checkboxes take the white ALERT boxes' places, the unit's name the top-left one. */
import {
  CTA,
  EN,
  FB,
  FC,
  FL,
  FM,
  FR,
  JP,
  N1,
  N2,
  SR,
  boxes,
  boxesW,
  fb,
  fc,
  fitz,
  hit,
  hov,
  note,
  tx,
  wd,
} from './kit.js';

const F = '#a00a1e', // the field
  K = '#000',
  P = '#ffe6ee', // the ALERT boxes' white
  NOTE = 'rgba(0,0,0,.75)';

// the giant word(s) in the black band: one line, or EPILEPSY / WARNING on a narrow screen; returns the band's height
function band(w, b0, bh, two, draw = true) {
  if (!two) {
    const z = fitz(EN, fb, w * 0.93, (bh * 0.62) / 0.72, 0.92, 0.01);
    if (draw) tx(EN, w / 2, b0 + bh / 2 + z * 0.36, FB(z, 900), F, 'center', 'alphabetic', 0.92, z * 0.01);
    return (z * 0.72) / 0.62;
  }
  const z = fitz('EPILEPSY', fb, w * 0.88, (bh * 0.345) / 0.72, 0.92),
    cap = z * 0.72,
    g = cap * 0.3,
    top = b0 + (bh - 2 * cap - g) / 2;
  if (draw) {
    tx('EPILEPSY', w / 2, top + cap, FB(z, 900), F, 'center', 'alphabetic', 0.92);
    tx('WARNING', w / 2, top + 2 * cap + g, FB(z, 900), F, 'center', 'alphabetic', 0.92);
  }
  return cap * 2.9;
}
// 癲癇警告 boxed, black on the red, centred on cy; returns its height
function kanji(cx, cy, kz) {
  const kf = FM(kz),
    kw = wd(JP, kf, 1, kz * 0.1) + kz * 0.8,
    kh = kz * 1.4;
  SR(cx - kw / 2, cy - kh / 2, kw, kh, K, 4);
  tx(JP, cx + kz * 0.05, cy + kz * 0.05, kf, K, 'center', 'middle', 1, kz * 0.1);
  return kh;
}
// the flashing-lights line boxed, black on the red, from y; returns its height
function flBox(cx, y, lz, lines, draw = true) {
  const lw = Math.max(...lines.map(s => wd(s, FB(lz, 900), 1, lz * 0.08))) + lz * 1.6,
    lh = lz * (0.9 + lines.length * 1.25);
  if (!draw) return lh;
  SR(cx - lw / 2, y, lw, lh, K, 3);
  lines.forEach((s, i) =>
    tx(s, cx + lz * 0.04, y + lz * 1.12 + i * lz * 1.25, FB(lz, 900), K, 'center', 'middle', 1, lz * 0.08)
  );
  return lh;
}
// the LAUNCH plate: an outlined white box (filled white, the type in the field's red, while the pointer is on it)
function plate(px, py, pw, ph, pz) {
  const on = hov('go'),
    c = on ? F : P;
  hit('go', px, py, pw, ph);
  if (on) FR(px, py, pw, ph, P);
  else SR(px + 2, py + 2, pw - 4, ph - 4, P, 4);
  const kf = FM(pz),
    x0 = px + pz * 0.45;
  tx('起動', x0, py + ph * 0.5 + pz * 0.05, kf, c, 'left', 'middle');
  const lx = x0 + wd('起動', kf) + pz * 0.35,
    lz = Math.min(pz * 0.8, fitz('LAUNCH', fb, px + pw - pz * 0.35 - lx, pz * 0.8, 1, 0.05));
  tx('LAUNCH', lx, py + ph * 0.52, FB(lz, 900), c, 'left', 'alphabetic', 1, pz * 0.04);
  const cz = Math.min(
    pz * 0.26,
    fitz(CTA(), z => FC(z, 700), px + pw - pz * 0.35 - lx, pz * 0.26, 1, 0.1)
  );
  tx(CTA(), lx, py + ph * 0.52 + pz * 0.42, FC(cz, 700), c, 'left', 'alphabetic', 1, 2);
}
// the fan note in four lines (where the bottom row leaves a narrow space), its last baseline at y
function note4(x, y, mw, z, c) {
  const k = N2.indexOf(' AND A CLICK'),
    L = [N1.slice(0, N1.indexOf(' · ')), N1.slice(N1.indexOf(' · ') + 3), N2.slice(0, k), N2.slice(k + 1)],
    f = Math.min(...L.map(s => fitz(s, fc, mw, z, 1, 0.06)));
  L.forEach((s, i) => tx(s, x, y - (3 - i) * f * 1.45, FC(f, 600), c, 'left', 'alphabetic', 1, f * 0.06));
}
// the unit's ALERT box, top left
function unit(m, az) {
  const aw = wd('NERV // MAGI SYSTEM', FB(az, 900), 1, az * 0.06) + az * 1.1;
  SR(m, m, aw, az * 1.5, P, 3);
  tx('NERV // MAGI SYSTEM', m + az * 0.55, m + az * 0.8, FB(az, 900), P, 'left', 'middle', 1, az * 0.06);
  return aw;
}

export function draw(t, { w, h, port }) {
  FR(0, 0, w, h, F);
  if (!port) {
    const m = 56,
      two = w / h < 1.5, // a squarish screen: the word in two lines
      bh = band(w, 0, two ? Math.min(h * 0.36, 620) : h * 0.27, two, false),
      b0 = h * 0.49 - bh / 2,
      b1 = b0 + bh;
    FR(0, b0, w, bh, K);
    band(w, b0, bh, two);
    unit(m, 24);
    const ab = m + 36;
    kanji(w / 2, Math.max(ab + 84, b0 * 0.52), 84);
    flBox(w / 2, b1 + 44, 30, [FL]);
    // the bottom row: the note left, the checkboxes in a column, the plate right
    const pw = 560,
      ph = 128,
      px = w - m - pw,
      py = h - m - ph,
      o = { z: 22, c: P, ink: F, dir: 'col', al: 'right' },
      bx = boxesW(o);
    plate(px, py, pw, ph, 60);
    boxes(px - 34, py + ph - bx.h + 22 * 0.65, o);
    const nw = px - 34 - bx.w - 70 - m;
    // where the row leaves too little room for the note's two lines, it takes four
    if (nw >= 620) note(m, h - m - 22, nw, 14, NOTE);
    else note4(m, h - m - 4, nw + 20, 16, NOTE);
    return;
  }
  // portrait: the unit at the top; the plate and the checkboxes at the foot; the kanji, the band, the flashing-lights
  // box and the note between, their sizes growing with the height
  const m = 50,
    u = Math.min(1, Math.max(0, (h - 1130) / 700)),
    kz = 84 + 20 * u,
    lz = 30 + 4 * u,
    nz = 18 + 2 * u,
    ph = 140 + 30 * u,
    pz = 68 + 12 * u,
    G = 28 + 30 * u,
    lines = ['CONTAINS FLASHING LIGHTS', 'AND STROBE EFFECTS'],
    bh = band(w, 0, h * 0.22, true, false),
    kh = kz * 1.4,
    lh = flBox(0, 0, lz, lines, false),
    nh = nz * 2.45,
    bo = { z: 40, c: P, ink: F, al: 'center' },
    bxh = boxesW(bo).h,
    ab = m + 45, // the unit's box
    py = h - m - ph,
    rowY = py - 34 - bxh / 2, // the checkboxes' middle
    room = rowY - bxh / 2 - ab,
    need = kh + bh + lh + nh + 5 * G,
    // the spare height, shared out: most above the kanji and between the note and the checkboxes
    ex = Math.max(0, room - need),
    gA = G + ex * 0.25,
    gB = G + ex * 0.1,
    gC = G + ex * 0.1,
    gD = G + ex * 0.1;
  const ky = ab + gA,
    b0 = ky + kh + gB,
    ly = b0 + bh + gC,
    ny = ly + lh + gD + nz;
  unit(m, 30);
  kanji(w / 2, ky + kh / 2, kz);
  FR(0, b0, w, bh, K);
  band(w, b0, bh, true);
  flBox(w / 2, ly, lz, lines);
  note(w / 2, ny, w - 2 * m, nz, NOTE, 'center');
  boxes(w / 2, rowY, bo);
  plate(m, py, w - 2 * m, ph, pz);
}
