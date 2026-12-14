/* 24 ACCESS CARD (the NERV pass the staff swipe at the gates, drawn as a plain original card): a flat card, NERV //
   MAGI SYSTEM, its code 696 and a stripe, standing in a card reader's slot. The reader, INSERT CARD // 認証, is LAUNCH:
   with the pointer on it the card drops a step into the slot, the reader's lamp turns green and its plate inverts.
   音響 SOUND and 音楽 MUSIC are two fields on the reader's panel; the warning ruled along the foot (stacked on a tall
   screen). */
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
  SR,
  TOUCH,
  X,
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

// the card: (x, y) its top left, cw across; plain black with an accent edge, the header band, the code, the stripe
function card(x, y, cw) {
  const ch = cw / 1.585,
    c = O(),
    u = cw / 100; // the card in hundredths of its width
  FR(x, y, cw, ch, '#000');
  SR(x + u * 0.4, y + u * 0.4, cw - u * 0.8, ch - u * 0.8, c, u * 0.8);
  // the header band: NERV and the agency's name, black on the accent
  const hb = ch * 0.27;
  FR(x, y, cw, hb, c);
  const nz = fitz('NERV', fb, cw * 0.4, hb * 0.78, 1, 0.04);
  tx('NERV', x + u * 4.5, y + hb * 0.5 + nz * 0.36, FB(nz, 900), '#000', 'left', 'alphabetic', 1, nz * 0.04);
  tx('特務機関ネルフ', x + cw - u * 4.5, y + hb * 0.52, FM(hb * 0.36), '#000', 'right', 'middle');
  // the system line, the code field, the clearance
  let yy = y + hb + ch * 0.1;
  tx('MAGI SYSTEM // ACCESS CARD', x + u * 4.5, yy, FB(u * 3, 800), c, 'left', 'middle', 1, u * 0.5);
  yy += ch * 0.17;
  const lz = u * 2.8,
    lw = wd('CODE', FB(lz, 900), 1, lz * 0.1) + lz * 1.1,
    dz = ch * 0.21;
  FR(x + u * 4.5, yy - lz * 0.85, lw, lz * 1.7, c);
  tx('CODE', x + u * 4.5 + lw / 2, yy + lz * 0.05, FB(lz, 900), '#000', 'center', 'middle', 1, lz * 0.1);
  tx('696', x + u * 4.5 + lw + u * 2.5, yy + dz * 0.36, FB(dz, 900), c, 'left', 'alphabetic', 1, dz * 0.04);
  tx('保安等級', x + cw - u * 4.5, yy - u * 1.6, FM(u * 3.2), c, 'right', 'middle');
  tx('CLEARANCE A', x + cw - u * 4.5, yy + u * 2.6, FB(u * 2.6, 900), c, 'right', 'middle', 1, u * 0.4);
  // the stripe
  FR(x, y + ch * 0.6, cw, ch * 0.09, GR(0.9));
  return ch;
}

// the reader's LAUNCH plate: accent, black type; black with an accent frame while the pointer is on it
function plate(x, y, pw, ph, on) {
  const fg = on ? O() : '#000';
  if (on) {
    FR(x, y, pw, ph, '#000');
    SR(x + 2.5, y + 2.5, pw - 5, ph - 5, O(), 5);
  } else FR(x, y, pw, ph, O());
  const pad = Math.min(ph * 0.16, pw * 0.05),
    kf = z => FM(z * 0.8),
    tot = z => wd('起動', kf(z)) + z * 0.3 + wd('LAUNCH', FB(z, 900), 1, z * 0.04),
    z0 = ph * 0.5,
    lz = Math.min(z0, (z0 * (pw - 2 * pad)) / tot(z0)),
    cz0 = Math.max(15, ph * 0.12),
    cz = Math.min(cz0, fitz(CTA(), fb, pw - 2 * pad, cz0, 1, 0.12)),
    base = y + pad + lz * 0.74;
  tx('起動', x + pad, base, kf(lz), fg);
  tx('LAUNCH', x + pad + wd('起動', kf(lz)) + lz * 0.3, base, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.04);
  tx(CTA(), x + pad, y + ph - pad * 0.85, FB(cz, 800), fg, 'left', 'alphabetic', 1, cz * 0.12);
}

// a field on the panel: an outlined box holding the checkbox, its name and its key; the whole box is the control
const AUD = [
  ['fx', '音響', 'SOUND', 'S'],
  ['mus', '音楽', 'MUSIC', 'M'],
];
function fieldW(z, j, e, k) {
  const kz = z * 0.7;
  return (
    z * 1.3 +
    z * 0.55 +
    wd(j, FM(z)) +
    z * 0.35 +
    wd(e, FB(z, 900), 1, z * 0.06) +
    (TOUCH ? 0 : z * 0.6 + wd(k, FC(kz, 700), 1, 1) + kz * 0.9)
  );
}
function field(x, y, fw, fh, z, n, j, e, k) {
  const on = AUDIO[n],
    c = O(),
    b = z * 1.3,
    my = y + fh / 2;
  hit(n, x, y, fw, fh);
  SR(x + 1, y + 1, fw - 2, fh - 2, on ? c : O(0.5), 2);
  if (hov(n)) SR(x + 6, y + 6, fw - 12, fh - 12, c, 1.5);
  let lx = x + Math.max(z * 0.7, (fw - fieldW(z, j, e, k)) / 2);
  tick(on, lx, my - b / 2, b, c, '#000');
  lx += b + z * 0.55;
  if (!on) X.globalAlpha = 0.55;
  tx(j, lx, my + z * 0.04, FM(z), c, 'left', 'middle');
  lx += wd(j, FM(z)) + z * 0.35;
  tx(e, lx, my + z * 0.05, FB(z, 900), c, 'left', 'middle', 1, z * 0.06);
  X.globalAlpha = 1;
  if (!TOUCH) key(k, '', lx + wd(e, FB(z, 900), 1, z * 0.06) + z * 0.6, my, z * 0.7, c);
}

/* the card standing in the reader: rw the reader's width, (cx, top) the card's top middle. Heights at rw: the card's
   part above the slot 0.84 of its height; the reader's band, its label row, the plate, the fields. e (0 to 1) grows the
   card and the plate into spare height on a tall screen. */
const U = (rw, e = 0) => {
  const cw = rw * (0.6 + 0.2 * e),
    ch = cw / 1.585,
    band = rw * 0.045,
    pad = rw * 0.024,
    lr = rw * 0.075,
    ph = rw * (0.2 + 0.14 * e),
    fh = rw * (0.095 + 0.03 * e);
  return { cw, ch, vis: ch * 0.84, band, pad, lr, ph, fh, rh: band + pad + lr + ph + pad * 0.6 + fh + pad };
};
function stand(cx, top, rw, fz, e = 0) {
  const u = U(rw, e),
    on = hov('go'),
    c = O(),
    rx = cx - rw / 2,
    sy = top + u.vis; // the slot: the reader's top edge
  // the card, clipped at the slot; a step further in while the pointer is on the reader
  X.save();
  X.beginPath();
  X.rect(rx - 10, top - 10, rw + 20, sy - top + 10);
  X.clip();
  card(cx - u.cw / 2, top + (on ? u.ch * 0.14 : 0), u.cw);
  X.restore();
  // the reader: its band with the slot in it, its frame
  FR(rx, sy, rw, u.band, c);
  FR(cx - u.cw / 2 - rw * 0.02, sy + u.band * 0.3, u.cw + rw * 0.04, u.band * 0.34, '#000');
  SR(rx + 1.5, sy + 1.5, rw - 3, u.rh - 3, c, 3);
  // the label row: INSERT CARD // 認証, and the lamp (green, 認証 ACCEPTED, while the pointer is on it)
  let y = sy + u.band + u.pad;
  const p = u.pad,
    lz = u.lr * 0.42,
    lf = FB(lz, 900),
    s1 = 'INSERT CARD // ',
    w1 = wd(s1, lf, 1, lz * 0.1),
    w2 = wd('認証', FM(lz * 1.15)),
    bw = w1 + w2 + lz * 1.2,
    bh = u.lr * 0.8,
    my = y + u.lr / 2;
  SR(rx + p, my - bh / 2, bw, bh, c, 2.5);
  tx(s1, rx + p + lz * 0.6, my + lz * 0.05, lf, c, 'left', 'middle', 1, lz * 0.1);
  tx('認証', rx + p + lz * 0.6 + w1, my + lz * 0.04, FM(lz * 1.15), c, 'left', 'middle');
  {
    const lamp = u.lr * 0.5,
      st = on ? '認証 ACCEPTED' : '待機 STANDBY',
      sf = FB(lz * 0.9, 900),
      sw = wd(st, sf, 1, lz * 0.08),
      lx = rx + rw - p - sw - lamp - lz * 0.6;
    if (on) FR(lx, my - lamp / 2, lamp, lamp, GR());
    else SR(lx + 1.5, my - lamp / 2 + 1.5, lamp - 3, lamp - 3, O(0.5), 3);
    tx(st, lx + lamp + lz * 0.6, my + lz * 0.05, sf, on ? GR() : O(0.6), 'left', 'middle', 1, lz * 0.08);
  }
  y += u.lr;
  // the plate; the reader from its band to the plate's foot is the control
  plate(rx + p, y, rw - 2 * p, u.ph, on);
  hit('go', rx, sy, rw, y + u.ph - sy);
  y += u.ph + p * 0.6;
  // the fields
  const fw = (rw - 2 * p - p * 0.6) / 2;
  AUD.forEach(([n, j, e, k], i) => field(rx + p + i * (fw + p * 0.6), y, fw, u.fh, fz, n, j, e, k));
  return sy + u.rh;
}
// the fields' type size for a reader rw wide (fitted to the field)
const fzOf = (rw, z0) => {
  const fw = (rw - rw * 0.048 - rw * 0.0144) / 2,
    need = Math.max(...AUD.map(([, j, e, k]) => fieldW(z0, j, e, k))) + z0 * 1.4;
  return Math.min(z0, (z0 * fw) / need, rw * 0.095 * 0.42);
};

// the unit at the top left, a boxed label at the top right
function corners(w, m, z) {
  tx('特務機関ネルフ', m, m + z, FM(z), O(), 'left', 'alphabetic');
  tx('NERV // MAGI SYSTEM', m, m + z * 1.95, FB(z * 0.54, 800), O(0.8), 'left', 'alphabetic', 1, z * 0.11);
  const s = '認証端末 // GATE 03',
    f = FB(z * 0.54, 800),
    bw = wd(s, f, 1, z * 0.08) + z * 0.9,
    bh = z * 1.25;
  SR(w - m - bw, m + z * 0.2, bw, bh, O(0.8), 2);
  tx(s, w - m - bw / 2, m + z * 0.2 + bh / 2 + 1, f, O(0.8), 'center', 'middle', 1, z * 0.08);
}

export function draw(t, { w, h, port }) {
  const m = port ? 56 : 64,
    cz = port ? 32 : 28;
  corners(w, m, cz);
  const tall = port || h > w * 0.8;
  if (!tall) {
    // the warning along the foot, ruled in red; the card and the reader in the room above it
    const wz = Math.min(30, (30 * (w - 2 * m - 140)) / warnRow(0, 0, 30, false)),
      wy = h - 150,
      tot = warnRow(0, 0, wz, false);
    pen(RED, 2);
    ln(m, wy, w / 2 - tot / 2 - 28, wy);
    ln(w / 2 + tot / 2 + 28, wy, w - m, wy);
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, h - 74, w - 2 * m, 15, O(0.6), 'center');
    const top = m - 8,
      bot = wy - 48,
      u1 = U(1),
      rw = Math.min(1100, (bot - top) / (u1.vis + u1.rh), w - 2 * m),
      u = U(rw),
      y0 = top + Math.max(0, (bot - top - u.vis - u.rh) / 2);
    stand(w / 2, y0, rw, fzOf(rw, rw * 0.036));
    return;
  }
  // a tall screen: the card and the reader, the warning (stacked in portrait), the note; spare height shared out
  const nz = port ? 20 : 15,
    ny = h - (port ? 110 : 74),
    W0 = w - 2 * m,
    wsz = port ? Math.max(44, Math.min(56, h * 0.042)) : 30,
    wh = port ? warnStack(w / 2, 0, wsz, W0, false) : wsz * 1.55,
    gb = h < 1300 ? 34 : 48,
    top = m + cz * 2.6,
    bot = ny - nz * 2.4,
    u1 = U(1),
    room = bot - top - wh - 2.6 * gb,
    rw = Math.min(W0, port ? 860 : 1100, room / (u1.vis + u1.rh)),
    hOf = e => U(rw, e).vis + U(rw, e).rh,
    e = Math.min(1, (Math.max(0, room - hOf(0)) * 0.7) / (hOf(1) - hOf(0))),
    g = gb + Math.max(0, room - hOf(e)) / 2.6;
  let y = top + g * 0.6;
  y = stand(w / 2, y, rw, fzOf(rw, port ? 38 : rw * 0.036), e) + g;
  if (port) warnStack(w / 2, y, wsz, W0);
  else warnRow(w / 2, y + wh / 2, Math.min(wsz, (wsz * W0) / warnRow(0, 0, wsz, false)), true, 'center');
  note(w / 2, ny, W0, nz, O(0.6), 'center');
}
