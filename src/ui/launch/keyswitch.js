/* 23 KEY SWITCH (the launch key of a control desk, drawn flat and straight on like the boards' flat devices): one big
   rotary key switch, its ring, its cylinder and the key's bar, with two positions, 待機 STANDBY and 起動 LAUNCH. The
   whole switch is LAUNCH: with the pointer on it the key stands at 起動 (a hard change, no turning). Beside it (under
   it on a tall screen) 音響 SOUND and 音楽 MUSIC as two small flat toggle switches; the warning ruled along the foot. */
import {
  AUDIO,
  CTA,
  FB,
  FC,
  FM,
  FR,
  O,
  RED,
  SR,
  TOUCH,
  X,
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

const D = Math.PI / 180,
  POS = 45; // the two positions, either side of twelve o'clock

// a position's label: the kanji over the English, in a box (filled when the key stands there); (x, y) its middle
function posLabel(j, e, x, y, z, cur, measure = false) {
  const jf = FM(z),
    ef = FB(z * 0.46, 900),
    jw = wd(j, jf, 1, z * 0.08),
    ew = wd(e, ef, 1, z * 0.08),
    bw = Math.max(jw, ew) + z * 0.9,
    bh = z * 2.12;
  if (measure) return { w: bw, h: bh };
  const c = O(),
    ink = cur ? '#000' : O(0.7);
  if (cur) FR(x - bw / 2, y - bh / 2, bw, bh, c);
  else SR(x - bw / 2 + 1.5, y - bh / 2 + 1.5, bw - 3, bh - 3, O(0.55), 3);
  tx(j, x + z * 0.04, y - bh / 2 + z * 0.78, jf, ink, 'center', 'middle', 1, z * 0.08);
  tx(e, x + z * 0.04, y + bh / 2 - z * 0.3, ef, ink, 'center', 'alphabetic', 1, z * 0.08);
  return { w: bw, h: bh };
}
// the label size and box for a switch of ring R
const labZ = R => Math.max(22, R * 0.19);
const labBox = R => {
  const a = posLabel('待機', 'STANDBY', 0, 0, labZ(R), false, true),
    b = posLabel('起動', 'LAUNCH', 0, 0, labZ(R), false, true);
  return { w: Math.max(a.w, b.w), h: a.h };
};
/* the switch's reach about its middle, for a ring R: labels beside the marks ('side') or over them ('top') */
function reach(R, lab) {
  const lb = labBox(R),
    me = R * 1.2 * Math.sin(POS * D); // the marks' outer ends, across and up
  if (lab === 'side') return { l: me + R * 0.06 + lb.w, t: Math.max(R, me + lb.h / 2), b: R };
  return { l: Math.max(R, me + lb.w / 2), t: Math.max(R, me + R * 0.07 + lb.h), b: R };
}

// the key's head seen end on: a flat bar with round ends, from its tip at -L (the end that points) to its bow at +T
function keyPath(L, T, th) {
  const r = th / 2;
  X.beginPath();
  X.arc(0, -L + r, r, Math.PI, 0);
  X.arc(0, T - r, r, 0, Math.PI);
  X.closePath();
}

// the switch, its middle at (cx, cy), the ring R; at 起動 while the pointer is on it
function keySwitch(cx, cy, R, lab, on) {
  const c = O(),
    dim = O(0.35),
    rw = R * 0.04;
  // the ring and a thin one inside it
  pen(c, rw);
  X.beginPath();
  X.arc(cx, cy, R - rw / 2, 0, 2 * Math.PI);
  X.stroke();
  pen(O(0.4), 2);
  X.beginPath();
  X.arc(cx, cy, R * 0.82, 0, 2 * Math.PI);
  X.stroke();
  // the travel between the positions, outside the ring, its arrow at 起動
  const ar = R * 1.13,
    a0 = (-90 - POS + 6) * D,
    a1 = (-90 + POS - 6) * D;
  pen(O(0.55), 2.5);
  X.beginPath();
  X.arc(cx, cy, ar, a0, a1);
  X.stroke();
  {
    const ex = cx + ar * Math.cos(a1),
      ey = cy + ar * Math.sin(a1),
      s = R * 0.05;
    X.save();
    X.translate(ex, ey);
    X.rotate(a1 + Math.PI / 2);
    X.fillStyle = O(0.55);
    X.beginPath();
    X.moveTo(s * 1.4, 0);
    X.lineTo(-s * 0.2, -s);
    X.lineTo(-s * 0.2, s);
    X.closePath();
    X.fill();
    X.restore();
  }
  // the two positions: a mark outside the ring and a label
  const lz = labZ(R);
  [
    [-1, '待機', 'STANDBY'],
    [1, '起動', 'LAUNCH'],
  ].forEach(([sd, j, e]) => {
    const cur = sd > 0 === on,
      a = sd * POS * D,
      dx = Math.sin(a),
      dy = -Math.cos(a);
    pen(cur ? c : dim, R * 0.06);
    X.lineCap = 'butt';
    ln(cx + dx * R * 1.05, cy + dy * R * 1.05, cx + dx * R * 1.2, cy + dy * R * 1.2);
    const mx = cx + dx * R * 1.2,
      my = cy + dy * R * 1.2,
      lb = labBox(R);
    if (lab === 'side') posLabel(j, e, mx + sd * (R * 0.06 + lb.w / 2), my, lz, cur);
    else posLabel(j, e, mx, my - R * 0.07 - lb.h / 2, lz, cur);
  });
  // the cylinder: a flat disc with its plug ring
  X.fillStyle = c;
  X.beginPath();
  X.arc(cx, cy, R * 0.46, 0, 2 * Math.PI);
  X.fill();
  pen('#000', R * 0.025);
  X.beginPath();
  X.arc(cx, cy, R * 0.36, 0, 2 * Math.PI);
  X.stroke();
  // the key: a flat bar across the cylinder, pointed at the position it stands at, black-edged over the disc
  X.save();
  X.translate(cx, cy);
  X.rotate((on ? POS : -POS) * D);
  const L = R * 0.74,
    T = R * 0.62,
    th = R * 0.2;
  X.lineJoin = 'miter';
  keyPath(L, T, th);
  pen('#000', R * 0.07);
  X.stroke();
  X.fillStyle = c;
  X.fill();
  // the bow's hole at the tail, the index line along the end that points
  X.fillStyle = '#000';
  X.beginPath();
  X.arc(0, T - th * 0.62, th * 0.22, 0, 2 * Math.PI);
  X.fill();
  FR(-th * 0.09, -L + th * 0.45, th * 0.18, L * 0.62, '#000');
  X.restore();
}

// a toggle switch: its plate (the lever up at ON, down at OFF), its checkbox square, its name and key. (x, y) the
// plate's left middle. Returns its width (or only measures it).
function toggle(x, y, z, n, j, e, k, measure = false) {
  const on = AUDIO[n],
    c = O(),
    pw = z * 1.9,
    ph = z * 3.1,
    g = z * 0.7,
    b = z * 1.3,
    jf = FM(z),
    ef = FB(z, 900),
    jw = wd(j, jf),
    ew = wd(e, ef, 1, z * 0.06),
    kz = z * 0.7,
    kw = TOUCH ? 0 : wd(k, FC(kz, 700), 1, 1) + kz * 0.9,
    W = pw + g + b + z * 0.55 + jw + z * 0.35 + ew + (kw ? z * 0.6 + kw : 0);
  if (measure) return W;
  const pad = z * 0.45;
  hit(n, x - pad, y - ph / 2 - pad, W + pad * 2, ph + pad * 2);
  if (hov(n)) SR(x - pad * 0.6, y - ph / 2 - pad * 0.6, W + pad * 1.2, ph + pad * 1.2, c, 1.5);
  // the plate and its lever: a flat block in the half it is thrown to, the other half's word faint
  const top = y - ph / 2,
    ins = z * 0.2,
    lh = (ph - ins * 3) / 2,
    lf = FB(z * 0.6, 900);
  SR(x + 1.25, top + 1.25, pw - 2.5, ph - 2.5, on ? c : O(0.55), 2.5);
  const ly = on ? top + ins : top + ins * 2 + lh,
    oy = on ? top + ins * 2 + lh : top + ins;
  FR(x + ins, ly, pw - ins * 2, lh, on ? c : O(0.45));
  tx(on ? 'ON' : 'OFF', x + pw / 2, ly + lh / 2 + z * 0.03, lf, '#000', 'center', 'middle', 1, z * 0.04);
  tx(on ? 'OFF' : 'ON', x + pw / 2, oy + lh / 2 + z * 0.03, lf, O(0.3), 'center', 'middle', 1, z * 0.04);
  // the checkbox, the name (dimmed when off) and the key
  let lx = x + pw + g;
  tick(on, lx, y - b / 2, b, c, '#000');
  lx += b + z * 0.55;
  if (!on) X.globalAlpha = 0.55;
  tx(j, lx, y + z * 0.04, jf, c, 'left', 'middle');
  lx += jw + z * 0.35;
  tx(e, lx, y + z * 0.05, ef, c, 'left', 'middle', 1, z * 0.06);
  X.globalAlpha = 1;
  if (kw) key(k, '', lx + ew + z * 0.6, y, kz, c);
  return W;
}
const TOG = [
  ['fx', '音響', 'SOUND', 'S'],
  ['mus', '音楽', 'MUSIC', 'M'],
];
const togW = z => Math.max(...TOG.map(([n, j, e, k]) => toggle(0, 0, z, n, j, e, k, true)));

// the unit at the top left, a boxed label at the top right
function corners(w, m, z) {
  tx('特務機関ネルフ', m, m + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', m, m + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.11);
  const s = '起動キー // LAUNCH KEY 01',
    f = FB(z * 0.54, 800),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.25;
  SR(w - m - bw, m + z * 0.2, bw, bh, O(0.8), 2);
  tx(s, w - m - bw / 2, m + z * 0.2 + bh / 2 + 1, f, O(0.8), 'center', 'middle', 1, z * 0.08);
}

// the switch with its click line under it, the whole of it the LAUNCH control; returns the click line's foot
function launchSwitch(cx, cy, R, lab) {
  const on = hov('go'),
    r = reach(R, lab),
    cz = Math.max(17, R * 0.085),
    cy2 = cy + R + R * 0.12 + cz,
    x0 = cx - r.l - R * 0.04,
    y0 = cy - r.t - R * 0.04;
  hit('go', x0, y0, 2 * (cx - x0), cy2 + cz * 0.6 - y0);
  if (on) SR(x0, y0, 2 * (cx - x0), cy2 + cz * 0.6 - y0, O(0.8), 2);
  keySwitch(cx, cy, R, lab, on);
  tx(CTA(), cx, cy2, FC(cz, 700), on ? O() : O(0.85), 'center', 'alphabetic', 1, cz * 0.14);
  return cy2 + cz * 0.6;
}

export function draw(t, { w, h, port }) {
  const stacked = port || h > w * 0.8,
    m = port ? 56 : 64,
    cz0 = port ? 32 : 28;
  corners(w, m, cz0);
  if (!stacked) {
    // the warning along the foot, ruled in red; the switch and the toggles in the room above it
    const wz = Math.min(30, (30 * (w - 2 * m - 140)) / warnRow(0, 0, 30, false)),
      wy = h - 150,
      tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(m, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, w - m, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, h - 74, w - 2 * m, 15, O(0.6), 'center');
    // the switch 2 × reach wide, the toggles' column beside it at z R × 0.135
    const top = m + cz0 * 2.6,
      bot = wy - 50,
      r1 = reach(240, 'side'),
      unitW = R => 2 * reach(R, 'side').l + R * 0.42 + togW(R * 0.135),
      R = Math.min(330, (bot - top) / (2.3 + (r1.t - 240) / 240), (240 * (w - 2 * m)) / unitW(240)),
      z = R * 0.135,
      rr = reach(R, 'side'),
      uw = unitW(R),
      cx = w / 2 - uw / 2 + rr.l,
      bh = rr.t + R + R * 0.3,
      cy = top + Math.max(0, (bot - top - bh) / 2) + rr.t;
    launchSwitch(cx, cy, R, 'side');
    // the toggles' column, its middle level with the switch's
    const tx0 = cx + rr.l + R * 0.42,
      ph = z * 3.1,
      gap = z * 1.4,
      ty = cy - (ph * 2 + gap) / 2 + ph / 2 + z * 0.9;
    tx('音響設定 // AUDIO', tx0, ty - ph / 2 - z * 1.1, FB(z * 0.62, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.12);
    TOG.forEach(([n, j, e, k], i) => toggle(tx0, ty + i * (ph + gap), z, n, j, e, k));
    return;
  }
  // a tall screen: the switch, its click line, the toggles (side by side, or one over the other on a phone), the
  // warning (stacked in portrait), the note
  const nz = port ? 20 : 15,
    ny = h - (port ? 110 : 74),
    W0 = w - 2 * m,
    wsz = port ? Math.max(44, Math.min(56, h * 0.042)) : 30,
    wh = port ? warnStack(w / 2, 0, wsz, W0, false) : wsz * 1.55,
    col = port && h > w * 1.45,
    gb = h < 1300 ? 34 : 50, // the least gap between the groups
    z0 = col ? 42 : port ? 36 : 30,
    z = Math.min(z0, (z0 * W0) / (col ? togW(z0) : togW(z0) * 2 + z0 * 2.4)),
    tw = togW(z),
    ph = z * 3.1,
    tg = col ? z * 1.1 : z * 2.4,
    th = (col ? ph * 2 + tg : ph) + z * 0.9,
    top = m + cz0 * 2.6,
    bot = ny - nz * 2.4,
    // the switch's share: what the toggles, the warning and the gaps leave
    fixed = th + wh + 2.6 * gb,
    rOf = R => reach(R, 'top'),
    Rw = (W0 / 2) * (300 / rOf(300).l),
    room = bot - top - fixed,
    R = Math.max(110, Math.min(Rw, port ? 330 : 380, room / (2.3 + (rOf(300).t - 300) / 300))),
    rr = rOf(R),
    bh = rr.t + R + R * 0.3,
    spare = Math.max(0, room - bh),
    g = gb + spare / 2.6;
  let y = top + g * 0.6 + rr.t;
  y = launchSwitch(w / 2, y, R, 'top') + g;
  if (col) TOG.forEach(([n, j, e, k], i) => toggle(w / 2 - tw / 2, y + ph / 2 + i * (ph + tg), z, n, j, e, k));
  else {
    const x0 = w / 2 - (tw * 2 + tg) / 2;
    TOG.forEach(([n, j, e, k], i) => toggle(x0 + i * (tw + tg), y + ph / 2, z, n, j, e, k));
  }
  y += th + g;
  if (port) warnStack(w / 2, y, wsz, W0);
  else warnRow(w / 2, y + wh / 2, Math.min(wsz, (wsz * W0) / warnRow(0, 0, wsz, false)), true, 'center');
  note(w / 2, ny, W0, nz, O(0.6), 'center');
}
