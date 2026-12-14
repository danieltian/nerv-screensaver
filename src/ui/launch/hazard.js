/* 22 HAZARD SIGN (the warning plates, 3385 ALERT and 8875 危険 DANGER, made a road sign): one giant flat hazard
   triangle, a heavy red band round black with a heavy red "!" in it, and the warning set large under it, 癲癇警告,
   EPILEPSY WARNING and the flashing-lights line; on the other side the unit, the LAUNCH plate, the checkboxes and the
   note (all stacked on a tall screen). Nothing moves. */
import {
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
  X,
  boxes,
  boxesW,
  fitz,
  hit,
  hov,
  ln,
  note,
  pen,
  tx,
  wd,
} from './kit.js';

const R3 = Math.sqrt(3) / 2;
// a triangle pointing up with side s, its apex at (cx, top)
function tri(cx, top, s) {
  X.beginPath();
  X.moveTo(cx, top);
  X.lineTo(cx + s / 2, top + s * R3);
  X.lineTo(cx - s / 2, top + s * R3);
  X.closePath();
}
// the same, inset by d from each edge (about the same centroid)
function triIn(cx, top, s, d) {
  const s2 = s - 2 * Math.sqrt(3) * d,
    gy = top + (2 / 3) * s * R3;
  tri(cx, gy - (2 / 3) * s2 * R3, s2);
}

// the sign: a red band, black inside, a thin red line inside the band, the "!" as a tapered bar and a square dot
function sign(cx, top, s) {
  tri(cx, top, s);
  X.fillStyle = RED;
  X.fill();
  triIn(cx, top, s, s * 0.085);
  X.fillStyle = '#000';
  X.fill();
  triIn(cx, top, s, s * 0.12);
  X.strokeStyle = RED;
  X.lineWidth = Math.max(2, s * 0.008);
  X.lineJoin = 'miter';
  X.stroke();
  const y0 = top + s * 0.33,
    y1 = top + s * 0.6,
    a = s * 0.052,
    b = s * 0.034;
  X.beginPath();
  X.moveTo(cx - a, y0);
  X.lineTo(cx + a, y0);
  X.lineTo(cx + b, y1);
  X.lineTo(cx - b, y1);
  X.closePath();
  X.fillStyle = RED;
  X.fill();
  const q = s * 0.075;
  FR(cx - q / 2, top + s * 0.645, q, q, RED);
}

// the warning by the sign, fitted to mw and centred on x (or from x, al 'left'): 癲癇警告, EPILEPSY WARNING, the
// line in two (one if it fits large); returns the height
const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS',
  FL = L1 + ' ' + L2;
function words(cx, y, mw, z, draw = true, al = 'center') {
  const jz = Math.min(z * 1.6, fitz(JP, FM, mw, z * 1.6, 1, 0.12)),
    ez = fitz(EN, s => FB(s, 900), mw, z * 0.82, 1, 0.05),
    one = fitz(FL, s => FB(s, 800), mw, z * 0.4, 1, 0.07),
    lz2 = fitz(L1, s => FB(s, 800), mw, z * 0.46, 1, 0.07),
    two = lz2 > one * 1.15,
    lz = two ? lz2 : one,
    y1 = y + jz * 0.88,
    y2 = y1 + jz * 0.2 + ez * 0.74 + z * 0.12,
    y3 = y2 + lz * 0.6 + lz * 0.74,
    hh = y3 + (two ? lz * 1.35 : 0) - y;
  if (!draw) return hh;
  const c = al === 'center';
  tx(JP, cx + (c ? jz * 0.06 : 0), y1, FM(jz), RED, al, 'alphabetic', 1, jz * 0.12);
  tx(EN, cx, y2, FB(ez, 900), RED, al, 'alphabetic', 1, ez * 0.05);
  if (two) {
    tx(L1, cx, y3, FB(lz, 800), RED, al, 'alphabetic', 1, lz * 0.07);
    tx(L2, cx, y3 + lz * 1.35, FB(lz, 800), RED, al, 'alphabetic', 1, lz * 0.07);
  } else tx(FL, cx, y3, FB(lz, 800), RED, al, 'alphabetic', 1, lz * 0.07);
  return hh;
}

// the unit: 特務機関ネルフ, NERV // MAGI SYSTEM after it; returns the height
function unit(x, y, z) {
  tx('特務機関ネルフ', x, y + z * 0.85, FM(z), O(), 'left', 'alphabetic');
  tx(
    'NERV // MAGI SYSTEM',
    x + wd('特務機関ネルフ', FM(z)) + z * 0.6,
    y + z * 0.85,
    FB(z * 0.56, 800),
    O(0.8),
    'left',
    'alphabetic',
    1,
    z * 0.12
  );
  return z * 1.15;
}

// the LAUNCH plate: accent, black type (起動 over LAUNCH on a squarer plate); black with an accent frame while the
// pointer is on it
function plate(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = Math.max(18, Math.min(h * 0.14, w * 0.06));
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
  } else FR(x, y, w, h, O());
  const cz = Math.max(18, Math.min(28, h * 0.11)),
    room = h - 2 * p - cz * 1.7,
    base = y + h - p - cz * 1.7;
  if (w / h > 2.4) {
    const z0 = room / 0.76,
      kw = wd('起動', FM(z0 * 0.82)),
      lw = wd('LAUNCH', FB(z0, 900), 1, z0 * 0.03),
      lz = z0 * Math.min(1, (w - 2 * p) / (kw + z0 * 0.25 + lw));
    tx('起動', x + p, base - room * 0.04, FM(lz * 0.82), ink, 'left', 'alphabetic');
    tx(
      'LAUNCH',
      x + p + (kw * lz) / z0 + lz * 0.25,
      base - room * 0.04,
      FB(lz, 900),
      ink,
      'left',
      'alphabetic',
      1,
      lz * 0.03
    );
  } else {
    const lz = fitz('LAUNCH', s => FB(s, 900), w - 2 * p, (room * 0.5) / 0.73, 1, 0.03),
      kz = Math.min(fitz('起動', FM, w - 2 * p, (room * 0.42) / 0.9), lz * 1.5);
    tx('起動', x + p - kz * 0.03, base - lz * 0.73 - room * 0.08, FM(kz), ink, 'left', 'alphabetic');
    tx('LAUNCH', x + p - lz * 0.03, base - room * 0.02, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  }
  tx(CTA(), x + p, y + h - p, FC(cz, 700), ink, 'left', 'alphabetic', 1, cz * 0.14);
}

export function draw(t, { w, h, port }) {
  if (!port && w / h >= 1.35) {
    // the sign over the warning at the left; the unit, the plate, the checkboxes and the note at the right
    const m = 64,
      CW = Math.min(w - 2 * m, 2000),
      x0 = (w - CW) / 2,
      gap = 110,
      lw = Math.min((CW - gap) * 0.5, 900),
      rw = Math.min(CW - gap - lw, 760),
      gx = x0 + (CW - lw - gap - rw) / 2,
      rx = gx + lw + gap,
      // the sign as large as the height leaves after the words
      z = Math.min(80, lw / 5.2),
      wh = words(0, 0, lw, z, false),
      s = Math.min(lw * 0.82, (h - 2 * m - wh - 40) / R3),
      lh = s * R3 + 40 + wh,
      ly = (h - lh) / 2;
    sign(gx + lw / 2, ly, s);
    words(gx + lw / 2, ly + s * R3 + 40, lw, z);
    // the rule between
    pen(O(0.35), 2);
    ln(gx + lw + gap / 2, m + 20, gx + lw + gap / 2, h - m - 20);
    const uz = 30,
      bo = { z: 26, c: O() };
    if (boxesW(bo).w > rw) bo.dir = 'col';
    const bh = boxesW(bo).h,
      nz = 15,
      nh = nz * 2.45,
      ph = Math.max(200, Math.min(rw * 0.62, h - 2 * m - (uz * 1.15 + bh + nh + 3 * 50))),
      g = Math.max(36, Math.min(80, (h - 2 * m - (uz * 1.15 + ph + bh + nh)) / 3)),
      rh = uz * 1.15 + ph + bh + nh + 3 * g;
    let y = (h - rh) / 2;
    y += unit(rx, y, uz) + g;
    plate(rx, y, rw, ph);
    y += ph + g;
    boxes(rx, y + 26 * 0.65, bo);
    y += bh + g;
    note(rx, y + nz * 0.75, rw, nz, O(0.6));
    return;
  }
  if (!port && w > h) {
    // a squarer screen: the sign with the warning beside it across the top; a rule; the unit, the plate, the
    // checkboxes and the note under it
    const m = 64,
      CW = w - 2 * m,
      sg = 64,
      z = 80,
      bo = { z: 28, c: O() },
      bh = boxesW(bo).h,
      nz = 16,
      nh = nz * 2.45,
      uz = 32,
      s = Math.min(CW * 0.42, (h - 2 * m - (uz * 1.15 + 260 + bh + nz * 0.75 + nh + 3.6 * 44)) / R3),
      ww = CW - s - sg,
      wh = words(0, 0, ww, z, false),
      th = Math.max(s * R3, wh),
      ph0 = 220,
      fixed = th + uz * 1.15 + ph0 + bh + nz * 0.75 + nh,
      sp = h - 2 * m - fixed,
      ph = ph0 + Math.max(0, Math.min(120, (sp - 3.6 * 40) * 0.4)),
      g = Math.max(30, (sp - (ph - ph0)) / 3.6);
    let y = m;
    sign(m + s / 2, y + (th - s * R3) / 2, s);
    words(m + s + sg, y + (th - wh) / 2, ww, z, true, 'left');
    y += th + g / 2;
    pen(O(0.35), 2);
    ln(m, y, w - m, y);
    y += g / 2;
    y += unit(m, y, uz) + g * 0.6;
    plate(m, y, CW, ph);
    y += ph + g;
    boxes(m, y + bh / 2, bo);
    y += bh + g;
    note(m, y + nz * 0.75, CW, nz, O(0.6));
    return;
  }
  // portrait (or a screen as tall as wide): the unit, the sign, the warning, the plate, the checkboxes, the note
  const m = port ? 50 : 64,
    W0 = w - 2 * m,
    z = port ? 64 : 90,
    wh = words(0, 0, W0, z, false),
    bo = { z: port ? 34 : 30, c: O(), al: 'center' },
    bh = boxesW(bo).h,
    nz = 19,
    nh = nz * 2.45,
    uz = 32,
    ph0 = port ? 200 : 260,
    g0 = 36,
    fixed = uz * 1.15 + wh + ph0 + bh + nh + 5 * g0,
    s = Math.max(300, Math.min(W0 * (port ? 0.86 : 0.56), (h - 2 * m - fixed) / R3)),
    sp = h - 2 * m - fixed - s * R3,
    ph = ph0 + Math.max(0, Math.min(110, sp * 0.4)),
    g = g0 + Math.max(0, sp - (ph - ph0)) / 5;
  let y = m;
  y += unit(m, y, uz) + g;
  sign(w / 2, y, s);
  y += s * R3 + g * 0.8;
  words(w / 2, y, W0, z);
  y += wh + g * 1.2;
  plate(m, y, W0, ph);
  y += ph + g;
  boxes(w / 2, y + bh / 2, bo);
  y += bh + g;
  note(w / 2, y + nz * 0.75, port ? w - 64 : W0, nz, O(0.6), 'center');
}
