/* 18 SYNC GRAPH (the synchro graph, 3098: waveforms between two heavy rules on a sparse graticule of crosses, a ±5
   scale at the foot): an orange wave and a green one sliding slowly into phase on twos and holding there, the green
   locked inside the orange; beside it (under it on a tall screen) the hero readout シンクロ率 SYNC RATIO climbing to
   100.0 %, the LAUNCH plate under it, the checkboxes; the warning ruled along the foot. */
import { quant } from '../../core/util.js';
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
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const LOCK = 6, // seconds to slide into phase
  LAG = 2.6; // the green wave's lag at the start (radians)
const p2 = v => String(v).padStart(2, '0');

// where the waves are at t (on twos): the green's lag and size, the common travel, the ratio, locked or not
function phase(t) {
  const q = RM ? LOCK : quant(t, 12),
    u = Math.min(1, q / LOCK),
    e = 1 - (1 - u) ** 3;
  return { q, lag: LAG * (1 - e), amp: 0.66 + 0.34 * e, go: RM ? 0 : q * 0.4, ratio: 12 + 88 * e, locked: u >= 1 };
}

// a label: jp and en, black on a flat c (fill) or c on black in a c outline; returns its width
function label(jp, en, x, y, z, c, fill = true, draw = true) {
  const jf = FM(z),
    ef = FB(z * 0.66, 900),
    jw = wd(jp, jf),
    ew = wd(en, ef, 1, z * 0.08),
    bw = jw + ew + z * 1.3;
  if (!draw) return bw;
  const ink = fill ? '#000' : c;
  if (fill) FR(x, y, bw, z * 1.5, c);
  else SR(x + 1.25, y + 1.25, bw - 2.5, z * 1.5 - 2.5, c, 2.5);
  tx(jp, x + z * 0.4, y + z * 0.8, jf, ink, 'left', 'middle');
  tx(en, x + z * 0.9 + jw, y + z * 0.8, ef, ink, 'left', 'middle', 1, z * 0.08);
  return bw;
}

// the graph's head: its name in an outlined label, the elapsed time at the right
function head(x, y, gw, z, P) {
  label('同調波形', 'SYNCHRO GRAPH', x, y, z, O(), false);
  const s = Math.floor(P.q),
    f = Math.floor((P.q % 1) * 24);
  tx(
    `±0:${p2(Math.floor(s / 60))}:${p2(s % 60)}:${p2(f)}`,
    x + gw,
    y + z * 0.8,
    FC(z * 1.15, 700),
    O(0.85),
    'right',
    'middle',
    1,
    z * 0.08
  );
}

// the graph: two heavy rules, a sparse graticule of crosses, a ladder at the left, the two waves between the rules,
// the ±5 scale under them (sc high); k scales the line work
function graph(x, y, gw, gh, sc, k, P) {
  const rw = 7 * k,
    top = y + rw,
    bot = y + gh - rw,
    cy = (top + bot) / 2,
    A = (bot - top) * 0.36,
    lam = Math.max(gh * 1.6, gw / 2.1),
    kk = (2 * Math.PI) / lam;
  FR(x, y, gw, rw, O());
  FR(x, y + gh - rw, gw, rw, O());
  // the crosses: six columns, three rows
  pen(O(0.5), 2 * k);
  const cr = 11 * k;
  for (let i = 1; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const cx = x + (gw * i) / 6,
        yy = top + ((bot - top) * (j + 0.5)) / 3;
      ln(cx - cr, yy, cx + cr, yy);
      ln(cx, yy - cr, cx, yy + cr);
    }
  // the ladder
  const lx = x + gw * 0.07;
  pen(O(0.4), 2 * k);
  for (let yy = top + 14 * k; yy < bot - 8 * k; yy += 15 * k) ln(lx - 9 * k, yy, lx + 9 * k, yy);
  // the waves: the orange as a ribbon of two strokes, the green one line (inside the ribbon once locked)
  X.save();
  X.beginPath();
  X.rect(x, top, gw, bot - top);
  X.clip();
  X.lineJoin = 'round';
  X.lineCap = 'butt';
  const wave = (ph, a, off) => {
    X.beginPath();
    for (let d = 0; d <= gw + 8; d += 6) {
      const yy = cy + off - a * A * Math.sin(kk * d + ph);
      d ? X.lineTo(x + d, yy) : X.moveTo(x + d, yy);
    }
    X.stroke();
  };
  pen(O(), 3.5 * k);
  wave(-P.go, 1, -8 * k);
  wave(-P.go, 1, 8 * k);
  pen(GR(), 4.5 * k);
  wave(-P.go - P.lag, P.amp, 0);
  X.restore();
  // the scale: a tick each unit (a short one between), -5 … +5 under them
  const sy = y + gh + 12 * k,
    lz = Math.min(22 * k, sc * 0.42);
  pen(O(0.85), 2 * k);
  for (let i = -5; i <= 5; i++) {
    const sx = x + gw / 2 + (i * gw) / 11;
    ln(sx, sy, sx, sy + (i ? 12 : 18) * k);
    if (i < 5) {
      const hx = sx + gw / 22;
      ln(hx, sy, hx, sy + 6 * k);
    }
    tx(i > 0 ? '+' + i : String(i), sx, sy + 22 * k + lz * 0.72, FB(lz, 900), O(0.85), 'center', 'alphabetic');
  }
}

// the readout: the ratio, one decimal, right-aligned at x so the % stays put; green once locked
const pctW = z => wd('%', FB(z * 0.42, 900)) + z * 0.06;
function ratio(x, base, z, P) {
  const c = P.locked ? GR() : O(),
    s = (Math.round(P.ratio * 10) / 10).toFixed(1),
    pw = pctW(z);
  tx(s, x - pw, base, FB(z, 900), c, 'right', 'alphabetic', 1, z * 0.02);
  tx('%', x, base, FB(z * 0.42, 900), c, 'right', 'alphabetic');
}
const ratioW = z => wd('100.0', FB(z, 900), 1, z * 0.02) + pctW(z);
// its status: 同調中 SYNCHRONIZING outlined, then 同調完了 SYNC LOCKED on green
const status = (x, y, z, P, draw = true) =>
  P.locked
    ? label('同調完了', 'SYNC LOCKED', x, y, z, GR(), true, draw)
    : label('同調中', 'SYNCHRONIZING', x, y, z, O(), false, draw);

// the LAUNCH plate: accent, black type; black with an accent frame while the pointer is on it
function plate(x, y, w, h) {
  const on = hov('go'),
    ink = on ? O() : '#000',
    p = Math.min(h * 0.17, w * 0.06);
  hit('go', x, y, w, h);
  if (on) {
    FR(x, y, w, h, '#000');
    SR(x + 2.5, y + 2.5, w - 5, h - 5, O(), 5);
  } else FR(x, y, w, h, O());
  const cz = Math.max(17, Math.min(26, h * 0.13)),
    lz0 = (h - 2 * p - cz * 1.7) / 0.76,
    kw = wd('起動', FM(lz0 * 0.82)),
    lw = wd('LAUNCH', FB(lz0, 900), 1, lz0 * 0.03),
    k = Math.min(1, (w - 2 * p) / (kw + lz0 * 0.25 + lw)),
    lz = lz0 * k,
    base = y + p + lz0 * 0.76;
  tx('起動', x + p, base, FM(lz * 0.82), ink, 'left', 'alphabetic');
  tx('LAUNCH', x + p + kw * k + lz * 0.25, base, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  const c2 = Math.min(
    cz,
    fitz(CTA(), z => FC(z, 700), w - 2 * p, cz, 1, 0.14)
  );
  tx(CTA(), x + p, y + h - p, FC(c2, 700), ink, 'left', 'alphabetic', 1, c2 * 0.14);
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
  const P = phase(t);
  if (!port) {
    const m = 60,
      CW = Math.min(w - 2 * m, 2000),
      x0 = (w - CW) / 2,
      ny = h - 72,
      wz = Math.min(28, (28 * (CW - 160)) / warnRow(0, 0, 28, false)),
      wy = ny - 76,
      bot = wy - wz * 0.78 - 56,
      hz = 24,
      hh = hz * 1.5 + 18,
      sc = 56,
      lz = 26,
      sz = 26;
    if (w / h >= 1.3) {
      // the graph at the left; the column at the right: SYNC RATIO, the readout, its status, the plate, the
      // checkboxes (in a column if a row won't fit)
      const colW = Math.max(460, Math.min(640, CW * 0.34)),
        gap = 80,
        gw = CW - colW - gap,
        gh = Math.min(bot - m - hh - sc, gw * 0.7),
        gy = m + Math.max(0, (bot - m - hh - gh - sc) / 2);
      head(x0, gy, gw, hz, P);
      graph(x0, gy + hh, gw, gh, sc, 1, P);
      const x1 = x0 + gw + gap,
        rz = Math.min(190, (190 * colW) / ratioW(190)),
        bo = { z: 22, c: O() };
      if (boxesW(bo).w > colW) bo.dir = 'col';
      const bx = boxesW(bo),
        fixed = lz * 1.5 + 18 + rz * 0.73 + 22 + sz * 1.5 + 48 + 40 + bx.h,
        ph = Math.max(120, Math.min(190, bot - m - fixed)),
        ch = fixed + ph;
      let y = m + Math.max(0, (bot - m - ch) / 2);
      label('シンクロ率', 'SYNC RATIO', x1, y, lz, O());
      y += lz * 1.5 + 18 + rz * 0.73;
      ratio(x1 + colW, y, rz, P);
      y += 22;
      status(x1 + colW - status(0, 0, sz, P, false), y, sz, P);
      y += sz * 1.5 + 48;
      plate(x1, y, colW, ph);
      y += ph + 40;
      boxes(x1, y + 22 * 0.65, bo);
    } else {
      // a squarer screen: the graph across the top; under it the readout at the left, the plate and the
      // checkboxes at the right
      const rw = CW * 0.42,
        gap = 64,
        pw = CW - rw - gap,
        rz = Math.min(200, (200 * rw) / ratioW(200)),
        bo = { z: 24, c: O() },
        bx = boxesW(bo),
        ph = 190,
        RH = Math.max(lz * 1.5 + 18 + rz * 0.73 + 22 + sz * 1.5, ph + 36 + bx.h),
        g0 = 56,
        gh = Math.max(280, Math.min(bot - m - hh - sc - g0 - RH, CW * 0.6)),
        ex = Math.max(0, bot - m - hh - sc - g0 - RH - gh) / 3;
      let y = m + ex;
      head(x0, y, CW, hz, P);
      graph(x0, y + hh, CW, gh, sc, 1, P);
      y += hh + gh + sc + g0 + ex;
      const ry = y + (RH - (lz * 1.5 + 18 + rz * 0.73 + 22 + sz * 1.5)) / 2;
      label('シンクロ率', 'SYNC RATIO', x0, ry, lz, O());
      ratio(x0 + rw, ry + lz * 1.5 + 18 + rz * 0.73, rz, P);
      status(x0 + rw - status(0, 0, sz, P, false), ry + lz * 1.5 + 18 + rz * 0.73 + 22, sz, P);
      const py = y + (RH - ph - 36 - bx.h) / 2;
      plate(x0 + rw + gap, py, pw, ph);
      boxes(x0 + rw + gap, py + ph + 36 + bx.h / 2, bo);
    }
    // the warning ruled across the foot, the note under it
    const tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(x0, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, x0 + CW, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, ny, CW, 15, O(0.6), 'center');
    return;
  }
  // portrait: the graph, the readout row, the plate, the checkboxes, the warning (stacked on a tall screen), the note
  const m = 50,
    W0 = w - 2 * m,
    nz = 19,
    ny = h - m - nz * 1.45,
    big = h >= 1400,
    wH = big ? warnStack(w / 2, 0, 56, W0, false) : warn2(w / 2, 0, W0, 40, false),
    wTop = ny - nz - (big ? 50 : 40) - wH,
    hz = 32,
    hh = hz * 1.5 + 16,
    sc = 58,
    lz = 34,
    sz = 28,
    lw = Math.max(label('シンクロ率', 'SYNC RATIO', 0, 0, lz, O(), true, false), status(0, 0, sz, P, false)),
    rz = Math.min(200, ((W0 - lw - 30) * 200) / ratioW(200)),
    RH = Math.max(lz * 1.5 + 14 + sz * 1.5, rz * 0.73),
    ph = big ? 190 : 150,
    bo = { z: 34, c: O(), al: 'center' },
    bh = boxesW(bo).h,
    g0 = big ? 44 : 30,
    room = wTop - g0 - m,
    fixed = hh + sc + RH + ph + bh + 4 * g0,
    gh = Math.max(180, Math.min(room - fixed, W0 * 0.78)),
    g = g0 + Math.max(0, room - fixed - gh) / 6;
  let y = m + g - g0;
  head(m, y, W0, hz, P);
  y += hh;
  graph(m, y, W0, gh, sc, 1, P);
  y += gh + sc + g;
  label('シンクロ率', 'SYNC RATIO', m, y, lz, O());
  status(m, y + lz * 1.5 + 14, sz, P);
  ratio(w - m, y + RH - (RH - rz * 0.73) / 2, rz, P);
  y += RH + g;
  plate(m, y, W0, ph);
  y += ph + g;
  boxes(w / 2, y + bh / 2, bo);
  y += bh + g;
  if (big) warnStack(w / 2, Math.max(y, wTop), 56, W0);
  else warn2(w / 2, Math.max(y, wTop), W0, 40);
  note(w / 2, ny, w - 64, nz, O(0.6), 'center');
}
