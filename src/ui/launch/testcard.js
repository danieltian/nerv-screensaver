/* 33 TEST CARD (a broadcast test card, the still a station showed before a transmission, in the 1995 flat colours):
   vertical bars in the era's own colours only, the reversed strip under them, and over their middle a black card that
   is the LAUNCH button: 特別放送 SPECIAL BROADCAST over 起動 LAUNCH. The warning in red on the black strip at the
   foot, the checkboxes and the note under it. Nothing moves. */
import {
  CTA,
  FB,
  FC,
  FM,
  FR,
  GR,
  O,
  SR,
  WH,
  boxes,
  boxesW,
  fc,
  fitz,
  hit,
  hov,
  note,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const RD = (a = 1) => `rgba(255,36,54,${a})`;
// a colour at its alpha over black, as an opaque one (the bars fill most of the screen: no blending)
const solid = c => {
  const [r, g, b, a = 1] = c.match(/[\d.]+/g).map(Number);
  return `rgb(${Math.round(r * a)},${Math.round(g * a)},${Math.round(b * a)})`;
};
// the bars, left to right, brightest first (the card's 75 % bars, in the palette); the strip under them reversed,
// black under every other bar
const BARS = () => [WH(0.7), O(0.92), GR(0.78), O(0.48), RD(0.88), GR(0.36), WH(0.2)].map(solid);

// the station's name in a small black box over the first bar
function ident(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.5, 800),
    bw = Math.max(wd('特務機関ネルフ', jf), wd('NERV // MAGI SYSTEM', ef, 1, z * 0.1)) + z * 1.1;
  FR(x, y, bw, z * 2.45, '#000');
  tx('特務機関ネルフ', x + z * 0.55, y + z * 1.25, jf, O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', x + z * 0.55, y + z * 2.0, ef, O(0.85), 'left', 'alphabetic', 1, z * 0.1);
}

// the card's type at size z (LAUNCH's), in one line or with 起動 over LAUNCH (stack): the label's and the click
// line's sizes, the widest line and the height it all takes
function cardType(z, cw, stack) {
  const pad = z * (stack ? 0.36 : 0.42),
    kf = FM(stack ? z * 0.92 : z * 0.8),
    lf = FB(z, 900),
    kw = wd('起動', kf, 1, stack ? z * 0.12 : 0),
    lw = wd('LAUNCH', lf, 1, z * 0.04),
    tot = stack ? Math.max(kw, lw) : kw + z * 0.28 + lw,
    hz = z * (stack ? 0.24 : 0.3), // the label's type
    hh = hz * 1.75,
    cz = Math.min(z * (stack ? 0.18 : 0.2), fitz(CTA(), fc, cw - 2 * pad, z * 0.2, 1, 0.16)),
    body = stack ? z * 0.3 + z * 0.84 + z * 0.3 + z * 0.74 : z * 0.34 + z * 0.74;
  return { pad, z, kf, lf, kw, tot, hz, hh, cz, stack, h: pad + hh + body + z * 0.3 + cz * 0.75 + pad };
}
const fitCard = (z0, cw, stack) => {
  const c = cardType(z0, cw, stack),
    room = cw - 2 * c.pad - z0 * 0.2;
  return c.tot > room ? cardType((z0 * room) / c.tot, cw, stack) : c;
};

// the card, centred at (cx, cy), cw across: black with a fine accent frame; accent with black type under the pointer
function card(cx, cy, cw, c) {
  const ch = c.h,
    x = cx - cw / 2,
    y = cy - ch / 2,
    on = hov('go'),
    bg = on ? O() : '#000',
    ink = on ? '#000' : O(),
    z = c.z;
  hit('go', x, y, cw, ch);
  FR(x, y, cw, ch, bg);
  SR(x + z * 0.09, y + z * 0.09, cw - z * 0.18, ch - z * 0.18, ink, Math.max(2, z * 0.02));
  // 特別放送 SPECIAL BROADCAST: a flat label, inverted against the card
  const jf = FM(c.hz * 1.15),
    ef = FB(c.hz, 900),
    jw = wd('特別放送', jf),
    ew = wd('SPECIAL BROADCAST', ef, 1, c.hz * 0.12),
    lw = jw + ew + c.hz * 1.6,
    ly = y + c.pad;
  FR(cx - lw / 2, ly, lw, c.hh, ink);
  tx('特別放送', cx - lw / 2 + c.hz * 0.5, ly + c.hh / 2 + c.hz * 0.06, jf, bg, 'left', 'middle');
  tx(
    'SPECIAL BROADCAST',
    cx + lw / 2 - c.hz * 0.5 - ew,
    ly + c.hh / 2 + c.hz * 0.05,
    ef,
    bg,
    'left',
    'middle',
    1,
    c.hz * 0.12
  );
  // 起動 LAUNCH, in a line or stacked
  if (c.stack) {
    const kb = ly + c.hh + z * 0.3 + z * 0.84;
    tx('起動', cx + z * 0.06, kb, c.kf, ink, 'center', 'alphabetic', 1, z * 0.12);
    tx('LAUNCH', cx, kb + z * 0.3 + z * 0.74, c.lf, ink, 'center', 'alphabetic', 1, z * 0.04);
  } else {
    const base = ly + c.hh + z * 0.34 + z * 0.74,
      x0 = cx - c.tot / 2;
    tx('起動', x0, base, c.kf, ink);
    tx('LAUNCH', x0 + c.kw + z * 0.28, base, c.lf, ink, 'left', 'alphabetic', 1, z * 0.04);
  }
  // heavy type on the accent (thin type smears under the glow)
  tx(
    CTA(),
    cx,
    y + ch - c.pad,
    on ? FB(c.cz, 900) : FC(c.cz, 700),
    ink,
    'center',
    'alphabetic',
    1,
    c.cz * (on ? 0.1 : 0.16)
  );
}

export function draw(t, { w, h, port }) {
  const B = BARS(),
    n = B.length,
    m = port ? 56 : 64,
    nz = port ? 18 : 15,
    bo = { z: port ? 34 : 22, c: O(), al: 'center' },
    bx = boxesW(bo);
  // the foot, measured: the warning (a row, or stacked on a tall screen), the checkboxes, the note
  const wz = port ? 54 : Math.min(30, (30 * (w - 2 * m)) / warnRow(0, 0, 30, false)),
    wH = port ? warnStack(w / 2, 0, wz, w - 2 * m, false) : wz * 1.55,
    nH = nz * 2.2,
    // the gaps grow a little with spare height, so a tall phone has no empty band
    g = port ? Math.min(78, Math.max(44, (h - 1130) * 0.05 + 44)) : Math.min(46, Math.max(30, (h - 900) * 0.06 + 30)),
    footH = g * 1.1 + wH + g + bx.h + g + nH + g * 0.8,
    sH = port ? 56 : Math.min(60, 38 + (h - 900) * 0.04), // the reversed strip
    bH = h - footH - sH, // the bars
    bw = w / n;
  // the bars and the strip under them
  for (let i = 0; i < n; i++) {
    const x = Math.round(i * bw),
      x2 = Math.round((i + 1) * bw);
    FR(x, 0, x2 - x, bH, B[i]);
    FR(x, bH, x2 - x, sH, i % 2 ? '#000' : B[n - 1 - i]);
  }
  ident(port ? 36 : 44, port ? 36 : 40, port ? 26 : 24);
  // the card over the bars' middle
  const cw = port ? w - 2 * 92 : Math.max(640, Math.min(980, w * 0.5, w - 2 * m)),
    z0 = port ? Math.min(150, Math.max(110, bH * 0.14)) : Math.min(140, Math.max(96, bH * 0.19));
  // 起動 over LAUNCH where the bars leave room above and below the card
  let c = fitCard(z0, cw, false);
  const st = fitCard(z0 * 1.2, cw, true);
  if (st.h < bH - 280) c = st;
  card(w / 2, bH / 2 + (port ? 0 : 8), cw, c);
  // the foot on black
  let y = bH + sH + g * 1.1;
  if (port) warnStack(w / 2, y, wz, w - 2 * m);
  else warnRow(w / 2, y + wH / 2, wz, true, 'center');
  y += wH + g;
  boxes(w / 2, y + bx.h / 2, bo);
  y += bx.h + g + nz * 0.72;
  note(w / 2, y, w - 2 * m, nz, O(0.6), 'center');
}
