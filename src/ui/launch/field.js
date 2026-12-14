/* 21 COLOUR FIELD (the flat colour-field cards, 3385 ALERT and 89841 LOST: one word in black filling a flat field,
   cut by the frame): the whole screen the accent, a giant black 起動 bleeding off the screen's edges (起 over 動 at the
   left, in a row across the top on a tall screen); beside it LAUNCH black with accent type (inverted while the pointer
   is on it), the checkboxes and the note in black, and the warning in heavy red on a black slab. All type on the
   field is heavy so the glow doesn't smear it. */
import { fontKey } from '../../core/type.js';
import { AUDIO, CTA, EN, FB, FM, FR, JP, N1, N2, O, RED, SR, TOUCH, X, hit, hov, tick, tx, wd } from './kit.js';

const K = '#000';
// a glyph's ink above and below its baseline, per unit of size (measured once the face is in)
function ink(c) {
  X.font = FM(100);
  const mt = X.measureText(c);
  return [mt.actualBoundingBoxAscent / 100, mt.actualBoundingBoxDescent / 100];
}

// the unit: 特務機関ネルフ and NERV // MAGI SYSTEM, black
function unit(x, y, z) {
  tx('特務機関ネルフ', x, y + z * 0.85, FM(z), K, 'left', 'alphabetic');
  tx(
    'NERV // MAGI SYSTEM',
    x + wd('特務機関ネルフ', FM(z)) + z * 0.6,
    y + z * 0.85,
    FB(z * 0.62, 900),
    K,
    'left',
    'alphabetic',
    1,
    z * 0.12
  );
  return z * 1.15;
}

// LAUNCH: a black box with accent type, the click line under the word; the field's colour with a heavy black frame
// and black type while the pointer is on it
function launch(x, y, w, h) {
  const on = hov('go'),
    ink = on ? K : O(),
    p = Math.min(h * 0.16, w * 0.06);
  hit('go', x, y, w, h);
  if (on) SR(x + 4, y + 4, w - 8, h - 8, K, 8);
  else FR(x, y, w, h, K);
  const cz = Math.max(18, Math.min(30, h * 0.13)),
    room = h - 2 * p - cz * 1.7,
    lz = Math.min(room / 0.73, ((w - 2 * p) * 100) / wd('LAUNCH', FB(100, 900), 1, 3)),
    cy = y + p + (room + lz * 0.73) / 2 - lz * 0.04;
  tx('LAUNCH', x + p - lz * 0.03, cy, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  tx(CTA(), x + p, y + h - p, FB(cz * 0.8, 900), ink, 'left', 'alphabetic', 1, cz * 0.14);
  const kz = cz * 0.62;
  if (!TOUCH) {
    const kw = wd('ENTER', FB(kz, 900), 1, 1) + kz * 1.2;
    SR(x + w - p - kw + 1.5, y + h - p - kz * 1.25, kw - 3, kz * 1.7, ink, 3);
    tx('ENTER', x + w - p - kw / 2, y + h - p - kz * 0.38, FB(kz, 900), ink, 'center', 'middle', 1, 1);
  }
}

// a checkbox in black: the square (ticked in the accent), 音響 SOUND, the key in a heavy cap; returns its width
function chk(x, y, z, id, jp, en, k, measure = false) {
  const b = z * 1.3,
    jf = FM(z),
    ef = FB(z, 900),
    jw = wd(jp, jf),
    ew = wd(en, ef, 1, z * 0.06),
    kz = z * 0.72,
    kw = TOUCH ? 0 : wd(k, FB(kz, 900)) + kz * 1.1,
    w = b + z * 0.55 + jw + z * 0.35 + ew + (kw ? z * 0.6 + kw : 0);
  if (measure) return w;
  const on = AUDIO[id],
    pad = z * 0.45;
  hit(id, x - pad, y - b / 2 - pad, w + pad * 2, b + pad * 2);
  if (hov(id)) SR(x - pad * 0.6, y - b / 2 - pad * 0.6, w + pad * 1.2, b + pad * 1.2, K, 2.5);
  tick(on, x, y - b / 2, b, K, O());
  if (!on) X.globalAlpha = 0.55;
  let lx = x + b + z * 0.55;
  tx(jp, lx, y + z * 0.04, jf, K, 'left', 'middle');
  lx += jw + z * 0.35;
  tx(en, lx, y + z * 0.05, ef, K, 'left', 'middle', 1, z * 0.06);
  X.globalAlpha = 1;
  if (kw) {
    const kx = lx + ew + z * 0.6;
    SR(kx + 1.25, y - kz * 0.8, kw - 2.5, kz * 1.6, K, 2.5);
    tx(k, kx + kw / 2, y + 1, FB(kz, 900), K, 'center', 'middle');
  }
  return w;
}
// the two, in a row if they fit mw, else a column; returns the height (or measures it)
function checks(x, y, z, mw, draw = true) {
  const a = chk(0, 0, z, 'fx', '音響', 'SOUND', 'S', true),
    b = chk(0, 0, z, 'mus', '音楽', 'MUSIC', 'M', true),
    row = a + z * 1.8 + b <= mw,
    hh = row ? z * 1.3 : z * 1.3 * 2 + z * 0.75;
  if (draw) {
    chk(x, y + z * 0.65, z, 'fx', '音響', 'SOUND', 'S');
    if (row) chk(x + a + z * 1.8, y + z * 0.65, z, 'mus', '音楽', 'MUSIC', 'M');
    else chk(x, y + z * 0.65 + z * 2.05, z, 'mus', '音楽', 'MUSIC', 'M');
  }
  return hh;
}

/* the warning on a black slab, heavy red type: 癲癇警告 beside EPILEPSY WARNING and the flashing-lights line (in
   two), or above them, whichever comes out larger in w × h; returns the height it needs at width w when h is 0 */
const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS';
function slab(x, y, w, h, stack = false) {
  const p = Math.min(w * 0.05, 36),
    iw = w - 2 * p,
    kw = wd(JP, FM(150), 1, 12),
    ew = wd(EN, FB(70, 900), 1, 4),
    lw = Math.max(wd(L1, FB(40, 900), 1, 3), wd(L2, FB(40, 900), 1, 3)),
    rowW = kw + 70 + Math.max(ew, lw),
    stW = Math.max(kw, ew, lw),
    kr = iw / rowW,
    ks = iw / stW,
    rowH = 150 * kr + 2 * p,
    stH = 319 * ks + 2 * p;
  if (!h) return !stack && kr * 150 >= 60 ? rowH : stH;
  const ih = h - 2 * p,
    r = Math.min(kr, ih / 150),
    st = Math.min(ks, ih / 319),
    cx = x + w / 2,
    cy = y + h / 2;
  FR(x, y, w, h, K);
  if (!stack && r * 150 >= 60 && r >= st * 0.8) {
    const k = r,
      x0 = cx - (rowW * k) / 2,
      tx0 = x0 + (kw + 70) * k,
      top = cy - 73 * k;
    tx(JP, x0, cy + 6 * k, FM(150 * k), RED, 'left', 'middle', 1, 12 * k);
    FR(tx0 - 36 * k, cy - 70 * k, 5 * k, 140 * k, RED);
    tx(EN, tx0, top + 50.4 * k, FB(70 * k, 900), RED, 'left', 'alphabetic', 1, 4 * k);
    tx(L1, tx0, top + 103.2 * k, FB(40 * k, 900), RED, 'left', 'alphabetic', 1, 3 * k);
    tx(L2, tx0, top + 146 * k, FB(40 * k, 900), RED, 'left', 'alphabetic', 1, 3 * k);
  } else {
    const k = st,
      top = cy - 159.5 * k;
    tx(JP, cx + 6 * k, top + 70 * k, FM(150 * k), RED, 'center', 'middle', 1, 12 * k);
    tx(EN, cx, top + 225 * k, FB(70 * k, 900), RED, 'center', 'alphabetic', 1, 4 * k);
    tx(L1, cx, top + 276 * k, FB(40 * k, 900), RED, 'center', 'alphabetic', 1, 3 * k);
    tx(L2, cx, top + 319 * k, FB(40 * k, 900), RED, 'center', 'alphabetic', 1, 3 * k);
  }
}

// the slab's type scale at width w: in a row, or stacked in a height h
function slabK(w, h, stack) {
  const p = Math.min(w * 0.05, 36),
    iw = w - 2 * p;
  if (!stack) return iw / (wd(JP, FM(150), 1, 12) + 70 + wd(EN, FB(70, 900), 1, 4));
  const stW = Math.max(wd(JP, FM(150), 1, 12), wd(EN, FB(70, 900), 1, 4), wd(L1, FB(40, 900), 1, 3));
  return Math.min(iw / stW, (h - 2 * p) / 319);
}

// the fan note in heavy black type, each sentence from a new line, wrapped to mw at z in lines of even length;
// returns the height. The breaks are found once per width, size and font state (a search of some 900 text
// measurements, 1.6 ms a frame at 4K when it ran every frame)
const NL = new Map();
function noteK(x, y, mw, z, draw = true) {
  const f = FB(z, 800),
    ls = z * 0.05,
    key = `${mw.toFixed(1)}|${z}|${fontKey()}`,
    L = NL.get(key) || noteLines(mw, f, ls);
  if (!NL.has(key)) {
    if (NL.size > 16) NL.clear();
    NL.set(key, L);
  }
  if (draw) L.forEach((l, i) => tx(l, x, y + z * 0.74 + i * z * 1.45, f, K, 'left', 'alphabetic', 1, ls));
  return z * 0.74 + (L.length - 1) * z * 1.45;
}
function noteLines(mw, f, ls) {
  const wrap = (s, mw) => {
      const L = [];
      let cur = '';
      for (const wo of s.split(' ')) {
        const t2 = cur ? cur + ' ' + wo : wo;
        if (cur && wd(t2, f, 1, ls) > mw) {
          L.push(cur);
          cur = wo;
        } else cur = t2;
      }
      L.push(cur);
      return L;
    },
    L = [];
  for (const s of [N1, N2]) {
    // the narrowest width that still takes no more lines than mw does
    const n = wrap(s, mw).length;
    let lo = mw / (n + 1),
      hi = mw;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (wrap(s, mid).length <= n) hi = mid;
      else lo = mid;
    }
    L.push(...wrap(s, hi));
  }
  return L;
}

export function draw(t, { w, h, port }) {
  FR(0, 0, w, h, O());
  if (!port && w > h) {
    // 起 over 動 at the left, cut by the top and the foot (and the left edge on a squarer screen); the rest beside
    const m = 56,
      gap = 64,
      cMin = 660;
    // the two glyphs' ink 0.06 apart, a tenth of each cut off at the top and the foot
    const [a1, d1] = ink('起'),
      [a2, d2] = ink('動'),
      gk = 0.06;
    let s = h / (a1 + d1 + gk + a2 + d2 - 0.1 * (a1 + d1 + a2 + d2)),
      kx = m * 0.5;
    if (kx + s + gap + cMin + m > w) kx = Math.max(-s * 0.28, w - m - cMin - gap - s);
    if (kx + s + gap + cMin + m > w) s = w - m - cMin - gap - kx;
    const top = h / 2 - (s * (a1 + d1 + gk + a2 + d2)) / 2;
    tx('起', kx, top + s * a1, FM(s), K, 'left', 'alphabetic');
    tx('動', kx, top + s * (a1 + d1 + gk + a2), FM(s), K, 'left', 'alphabetic');
    const x0 = kx + s + gap,
      cw = Math.min(w - m - x0, 1000),
      cx = x0 + (w - m - x0 - cw) / 2,
      uz = 30,
      bz = 28,
      nz = 16,
      ch = checks(0, 0, bz, cw, false),
      nh = noteK(0, 0, cw, nz, false),
      g0 = 36,
      // the warning in a row, or stacked in the height left if the row would set it small
      rowH = slab(0, 0, cw, 0),
      left = h - 2 * m - (uz * 1.15 + 220 + ch + nh + 4 * g0),
      kr = slabK(cw, 0, false),
      stack = kr < 0.55 && slabK(cw, left, true) > kr * 1.15,
      sh = stack ? Math.min(left, slab(0, 0, cw, 0, true)) : rowH,
      lh = Math.max(170, Math.min(300, h - 2 * m - (uz * 1.15 + ch + sh + nh + 4 * g0))),
      tot = uz * 1.15 + lh + ch + sh + nh,
      g = Math.max(22, (h - 2 * m - tot) / 4);
    let y = m + Math.max(0, (h - 2 * m - tot - 4 * g) / 2);
    y += unit(cx, y, uz) + g;
    launch(cx, y, cw, lh);
    y += lh + g;
    checks(cx, y, bz, cw);
    y += ch + g;
    slab(cx, y, cw, sh, stack);
    y += sh + g;
    noteK(cx, y, cw, nz);
    return;
  }
  // portrait (or a screen as tall as wide): 起動 in a row across the top, cut by both sides and the top; the rest
  // stacked under it (the warning stacked too on a tall screen)
  const m = 52,
    W0 = w - 2 * m,
    uz = 32,
    bz = 36,
    nz = 19,
    tall = port && h >= 1400,
    ch = checks(0, 0, bz, W0, false),
    sh = slab(0, 0, W0, 0, tall),
    nh = noteK(0, 0, W0, nz, false),
    lh0 = port ? 200 : 280,
    g0 = 34,
    rest = uz * 1.15 + lh0 + ch + sh + nh + 5 * g0 + m,
    [ka, kd] = ink('起動'),
    s = Math.max(w * 0.5, Math.min(w * 0.64, (h - rest) / ((ka + kd) * 0.9))),
    kb = s * (ka + kd) * 0.9, // the row's foot (a tenth of its top cut off)
    lh = lh0 + Math.max(0, Math.min(160, (h - rest - kb) * 0.5)),
    tot = uz * 1.15 + lh + ch + sh + nh,
    g = Math.max(22, (h - m - kb - tot) / 5);
  tx('起動', w / 2, kb - s * kd, FM(s), K, 'center', 'alphabetic', 1, -s * 0.02);
  let y = kb + g;
  y += unit(m, y, uz) + g;
  launch(m, y, W0, lh);
  y += lh + g;
  checks(m, y, bz, W0);
  y += ch + g;
  slab(m, y, W0, sh, tall);
  y += sh + g;
  noteK(m, y, W0, nz);
}
