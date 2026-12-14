/* 27 GAUGE (the console's flat dials and the scales of the gauge boards, made one big half-dial): an arc with its
   ticks and a few figures, a red zone at the top of the scale and a green one at READY; the needle sweeps up on twos
   once when the design comes on and holds there, and 待機完了 READY lights (at once with reduced motion). The LAUNCH
   plate sits under the dial's hub with 音響 SOUND and 音楽 MUSIC either side of it; the warning ruled along the foot. */
import { quant } from '../../core/util.js';
import {
  AUDIO,
  CTA,
  FB,
  FC,
  FM,
  FR,
  GR,
  O,
  RED,
  RM,
  SR,
  TOUCH,
  X,
  boxes,
  boxesW,
  fb,
  fitz,
  hit,
  hov,
  key,
  ln,
  note,
  pen,
  tick,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const READY = 70, // where the needle comes to rest, in the middle of the green zone
  SWEEP = 1.2; // seconds
const ang = v => Math.PI + (v / 100) * Math.PI; // 0 at the left end of the arc, 100 at the right

// a band along the arc from v0 to v1 between radii r0 and r1
function band(cx, cy, r0, r1, v0, v1, c) {
  X.fillStyle = c;
  X.beginPath();
  X.arc(cx, cy, r1, ang(v0), ang(v1));
  X.arc(cx, cy, r0, ang(v1), ang(v0), true);
  X.closePath();
  X.fill();
}

// the READY label, boxed: lit green once the needle is there; (x, y) its lower left corner; returns its size
function readyLabel(x, y, z, lit, measure = false) {
  const jf = FM(z),
    ef = FB(z * 0.62, 900),
    jw = wd('待機完了', jf),
    ew = wd('READY', ef, 1, z * 0.1),
    bw = jw + ew + z * 1.3,
    bh = z * 1.5;
  if (measure) return { w: bw, h: bh };
  const ink = lit ? '#000' : O(0.6);
  if (lit) FR(x, y - bh, bw, bh, GR());
  else SR(x + 1.5, y - bh + 1.5, bw - 3, bh - 3, O(0.5), 3);
  tx('待機完了', x + z * 0.4, y - bh / 2 + z * 0.03, jf, ink, 'left', 'middle');
  tx('READY', x + z * 0.9 + jw, y - bh / 2 + z * 0.05, ef, ink, 'left', 'middle', 1, z * 0.1);
  return { w: bw, h: bh };
}

// the dial: its hub at (cx, cy), the arc R; v the needle's value; READY's label beside the zone ('side') or over
// the arc's shoulder on a leader ('top', where the width is short)
function dial(cx, cy, R, v, lit, lab) {
  const c = O(),
    aw = R * 0.026;
  // the zones, then the arc and its base
  band(cx, cy, R * 0.86, R * 0.97, 58, 82, lit ? GR() : GR(0.35));
  band(cx, cy, R * 0.86, R * 0.97, 88, 100, RED);
  pen(c, aw);
  X.beginPath();
  X.arc(cx, cy, R - aw / 2, Math.PI, 2 * Math.PI);
  X.stroke();
  pen(O(0.4), 2);
  X.beginPath();
  X.arc(cx, cy, R * 0.8, Math.PI, 2 * Math.PI);
  X.stroke();
  pen(c, aw * 0.6);
  ln(cx - R, cy, cx + R, cy);
  // the ticks: every 2, longer every 10; the figures every 20
  const fz = Math.max(17, R * 0.075);
  for (let i = 0; i <= 50; i++) {
    const val = i * 2,
      a = ang(val),
      big = val % 10 === 0,
      r1 = R * 0.97,
      r0 = big ? R * 0.84 : R * 0.91;
    pen(big ? c : O(0.7), big ? R * 0.012 : 2);
    ln(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    if (val % 20 === 0) {
      const rr = R * 0.71,
        end = val === 0 || val === 100;
      tx(
        String(val),
        cx + Math.cos(a) * rr,
        end ? cy - fz * 0.45 : cy + Math.sin(a) * rr + fz * 0.36,
        FC(fz, 700),
        O(0.9),
        'center',
        'alphabetic',
        1,
        1
      );
    }
  }
  // the dial's name, left of the needle's resting line
  const nz = fitz('準備率 // READINESS', fb, R * 0.56, Math.max(15, R * 0.05), 1, 0.12);
  tx('準備率 // READINESS', cx - R * 0.08, cy - R * 0.2, FB(nz, 900), O(0.75), 'right', 'alphabetic', 1, nz * 0.12);
  // the needle: a flat wedge from the hub; the hub over it
  const a = ang(v),
    L = R * 0.93,
    bw = R * 0.035,
    nx = Math.cos(a),
    ny = Math.sin(a);
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(cx + nx * L, cy + ny * L);
  X.lineTo(cx - ny * bw - nx * R * 0.12, cy + nx * bw - ny * R * 0.12);
  X.lineTo(cx + ny * bw - nx * R * 0.12, cy - nx * bw - ny * R * 0.12);
  X.closePath();
  X.fill();
  X.beginPath();
  X.arc(cx, cy, R * 0.085, 0, 2 * Math.PI);
  X.fill();
  X.fillStyle = '#000';
  X.beginPath();
  X.arc(cx, cy, R * 0.03, 0, 2 * Math.PI);
  X.fill();
  // READY, boxed outside the arc where the needle rests
  const ra = ang(READY),
    rz = Math.max(20, R * 0.075);
  if (lab === 'side') readyLabel(cx + Math.cos(ra) * R * 1.04, cy + Math.sin(ra) * R * 1.04, rz, lit);
  else {
    const lb = readyLabel(0, 0, rz, lit, true),
      lx = cx + Math.cos(ra) * R;
    pen(lit ? GR() : O(0.5), 2.5);
    ln(lx, cy + Math.sin(ra) * R * 1.02, lx, cy - R * 1.07);
    readyLabel(Math.min(lx - rz * 0.6, cx + R - lb.w), cy - R * 1.07, rz, lit);
  }
}
// how far the dial and its READY label reach above the hub and right of it, for an arc R
function dialReach(R, lab) {
  const ra = ang(READY),
    lb = readyLabel(0, 0, Math.max(20, R * 0.075), false, true);
  if (lab === 'side')
    return { up: Math.max(R, -Math.sin(ra) * R * 1.04 + lb.h), right: Math.max(R, Math.cos(ra) * R * 1.04 + lb.w) };
  return { up: R * 1.07 + lb.h, right: R }; // the label kept within the arc's width
}

// the LAUNCH plate: accent, black type; black with an accent frame while the pointer is on it
function plate(x, y, pw, ph) {
  const on = hov('go'),
    fg = on ? O() : '#000';
  hit('go', x, y, pw, ph);
  if (on) {
    FR(x, y, pw, ph, '#000');
    SR(x + 2.5, y + 2.5, pw - 5, ph - 5, O(), 5);
  } else FR(x, y, pw, ph, O());
  const pad = Math.min(ph * 0.17, pw * 0.05),
    kf = z => FM(z * 0.8),
    tot = z => wd('起動', kf(z)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
    z0 = ph * 0.5,
    lz = Math.min(z0, (z0 * (pw - 2 * pad)) / tot(z0)),
    cz0 = Math.max(15, ph * 0.12),
    cz = Math.min(cz0, fitz(CTA(), fb, pw - 2 * pad, cz0, 1, 0.12)),
    x0 = x + pw / 2 - tot(lz) / 2,
    base = y + pad + lz * 0.74;
  tx('起動', x0, base, kf(lz), fg);
  tx('LAUNCH', x0 + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + pw / 2, y + ph - pad * 0.8, FB(cz, 800), fg, 'center', 'alphabetic', 1, cz * 0.12);
}

// one checkbox in a row: the square, the name (dimmed when off), the key on a desktop; (x, y) its outer end's middle
// (al 'right': it ends at x). Returns its size.
const AUD = { fx: ['音響', 'SOUND', 'S'], mus: ['音楽', 'MUSIC', 'M'] };
function check(n, x, y, z, al, measure = false) {
  const [j, e, k] = AUD[n],
    on = AUDIO[n],
    c = O(),
    b = z * 1.3,
    jf = FM(z),
    ef = FB(z, 900),
    jw = wd(j, jf),
    ew = wd(e, ef, 1, z * 0.06),
    kz = z * 0.7,
    kw = TOUCH ? 0 : wd(k, FC(kz, 700), 1, 1) + kz * 0.9,
    W = b + z * 0.55 + jw + z * 0.35 + ew + (kw ? z * 0.6 + kw : 0);
  if (measure) return { w: W, h: b };
  const x0 = al === 'right' ? x - W : x,
    pad = z * 0.45;
  hit(n, x0 - pad, y - b / 2 - pad, W + pad * 2, b + pad * 2);
  if (hov(n)) SR(x0 - pad * 0.6, y - b / 2 - pad * 0.6, W + pad * 1.2, b + pad * 1.2, c, 1.5);
  tick(on, x0, y - b / 2, b, c, '#000');
  let lx = x0 + b + z * 0.55;
  if (!on) X.globalAlpha = 0.55;
  tx(j, lx, y + z * 0.04, jf, c, 'left', 'middle');
  lx += jw + z * 0.35;
  tx(e, lx, y + z * 0.05, ef, c, 'left', 'middle', 1, z * 0.06);
  X.globalAlpha = 1;
  if (kw) key(k, '', lx + ew + z * 0.6, y, kz, c);
  return { w: W, h: b };
}

// the unit at the top left, a boxed label at the top right
function corners(w, m, z) {
  tx('特務機関ネルフ', m, m + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', m, m + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.11);
  const s = '主機関 // MAIN UNIT 01',
    f = FB(z * 0.54, 800),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.25;
  SR(w - m - bw, m + z * 0.2, bw, bh, O(0.8), 2);
  tx(s, w - m - bw / 2, m + z * 0.2 + bh / 2 + 1, f, O(0.8), 'center', 'middle', 1, z * 0.08);
}

export function draw(t, { w, h, port }) {
  // the sweep: on twos, easing out, over SWEEP seconds
  const u = RM ? 1 : Math.min(1, quant(t, 12) / SWEEP),
    v = READY * (1 - Math.pow(1 - u, 3)),
    lit = u >= 1,
    m = port ? 56 : 64,
    cz = port ? 32 : 28,
    nz = port ? 20 : 15,
    ny = h - (port ? 110 : 74),
    top = m + cz * 2.6;
  corners(w, m, cz);
  const tall = port || h > w * 0.8;
  if (!tall) {
    // the warning along the foot, ruled in red; the dial, the plate and the checkboxes above it
    const wz = Math.min(30, (30 * (w - 2 * m - 140)) / warnRow(0, 0, 30, false)),
      wy = h - 150,
      tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(m, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, w - m, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, h - 74, w - 2 * m, 15, O(0.6), 'center');
    // R: what's left over the plate (0.36 R, 0.13 R under the hub) and the gaps; the checkboxes either side of it
    const bot = wy - 50,
      r1 = dialReach(1000, 'side'),
      R = Math.min(520, (bot - top - 40) / (r1.up / 1000 + 0.13 + 0.36), (w - 2 * m) / ((2 * r1.right) / 1000)),
      rr = dialReach(R, 'side'),
      ph = R * 0.36,
      used = rr.up + R * 0.13 + ph,
      cy = top + Math.max(0, (bot - top - used) / 2) + rr.up,
      cx = w / 2;
    dial(cx, cy, R, v, lit, 'side');
    const py = cy + R * 0.13,
      pw = R * 1.3,
      z = Math.max(20, R * 0.07);
    plate(cx - pw / 2, py, pw, ph);
    check('fx', cx - pw / 2 - z * 1.4, py + ph / 2, z, 'right');
    check('mus', cx + pw / 2 + z * 1.4, py + ph / 2, z, 'left');
    return;
  }
  // a tall screen: the dial, the plate under its hub, the checkboxes, the warning (stacked in portrait), the note
  const W0 = w - 2 * m,
    wsz = port ? Math.max(44, Math.min(56, h * 0.042)) : 30,
    wh = port ? warnStack(w / 2, 0, wsz, W0, false) : wsz * 1.55,
    bz = port ? (h < 1300 ? 36 : 40) : 30,
    bo = { z: Math.min(bz, (bz * W0) / boxesW({ z: bz }).w), c: O(), al: 'center' },
    bx = boxesW(bo),
    gb = h < 1300 ? 34 : 48,
    bot = ny - nz * 2.4,
    r1 = dialReach(1000, 'top'),
    room = bot - top - wh - bx.h - 3.6 * gb,
    // the dial's height (reach up), the plate (0.4 R, at least 150)
    pmin = h < 1300 ? 130 : 150, // the plate's least height
    R = Math.max(
      160,
      Math.min(
        (W0 / 2) * (1000 / r1.right),
        port ? 420 : 560,
        (room - pmin) / (r1.up / 1000 + 0.13),
        room / (r1.up / 1000 + 0.13 + 0.4)
      )
    ),
    rr = dialReach(R, 'top'),
    ph = Math.max(pmin, R * 0.4),
    spare = Math.max(0, room - rr.up - R * 0.13 - ph),
    g = gb + spare / 3.6;
  let y = top + g * 0.6 + rr.up;
  dial(w / 2, y, R, v, lit, 'top');
  y += R * 0.13;
  plate(m, y, W0, ph);
  y += ph + g;
  boxes(w / 2, y + bx.h / 2, bo);
  y += bx.h + g;
  if (port) warnStack(w / 2, y, wsz, W0);
  else warnRow(w / 2, y + wh / 2, Math.min(wsz, (wsz * W0) / warnRow(0, 0, wsz, false)), true, 'center');
  note(w / 2, ny, W0, nz, O(0.6), 'center');
}
