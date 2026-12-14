/* 07 CONSOLE, STRIPPED (today's console with everything but the warning and the controls taken away): the hazard
   column down the left (a band across the top on a tall screen), its stripes drifting and fading slowly; the
   主電源 // MAIN START tag over the LAUNCH plate, its chevrons lighting in turn; the checkboxes, the key and the note. */
import {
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
  RM,
  SR,
  X,
  boxes,
  boxesW,
  fb,
  fc,
  fitz,
  hit,
  hov,
  key,
  note,
  turn,
  tx,
  wd,
} from './kit.js';

// the hazard stripes: red bands drifting half a stripe a second and fading slowly out and back (a 4 s cycle); still
// and at full strength with reduced motion
function stripes(x, y, ww, hh, per, off, fade) {
  X.save();
  X.beginPath();
  X.rect(x, y, ww, hh);
  X.clip();
  X.fillStyle = RED;
  X.globalAlpha = fade;
  for (let k = -hh - per + off; k < ww + hh; k += per) {
    X.beginPath();
    X.moveTo(x + k, y);
    X.lineTo(x + k + per / 2, y);
    X.lineTo(x + k + per / 2 - hh, y + hh);
    X.lineTo(x + k - hh, y + hh);
    X.closePath();
    X.fill();
  }
  X.globalAlpha = 1;
  X.restore();
}
const blk = (x, y, ww, hh, lw = 2.5) => {
  FR(x, y, ww, hh, '#000');
  SR(x, y, ww, hh, RED, lw);
};
function chev(x, y, cw, ch, c, al) {
  X.globalAlpha = al;
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(x, y);
  X.lineTo(x + cw * 0.55, y);
  X.lineTo(x + cw, y + ch / 2);
  X.lineTo(x + cw * 0.55, y + ch);
  X.lineTo(x, y + ch);
  X.lineTo(x + cw * 0.45, y + ch / 2);
  X.closePath();
  X.fill();
  X.globalAlpha = 1;
}

export function draw(t, { w, h, port }) {
  const fade = RM ? 1 : 0.5 + 0.5 * Math.cos((t * Math.PI * 2) / 4);
  let l0 = 0,
    t0 = 0;
  if (!port) {
    // the column: 癲癇警告 set vertically, EPILEPSY WARNING reading upwards, the flashing-lights line beside them
    const cw = 198,
      per = cw * 0.14;
    stripes(0, 0, cw, h, per, RM ? 0 : per - ((t * per * 0.5) % per), fade);
    FR(cw, 0, 4, h, O());
    const p = 27,
      k1 = cw * 0.44,
      k2 = cw * 0.26,
      x2 = cw - p - k2,
      ch = Math.min(k1 * 0.86, (h * 0.5) / 4.3),
      hk = ch * 4 + k1 * 0.3;
    blk(p, p, k1, hk);
    [...JP].forEach((c, n) =>
      tx(c, p + k1 / 2, p + k1 * 0.15 + ch * (n + 0.5) + 2, FM(Math.min(k1, ch) * 0.78), RED, 'center', 'middle')
    );
    const y1 = p + hk + p * 0.6,
      h2 = h - p - y1;
    blk(p, y1, k1, h2);
    const fz = Math.min(k1 * 0.5, (k1 * 0.5 * (h2 - 40)) / wd(EN, FB(k1 * 0.5, 900), 1, 2));
    turn(EN, p + k1 / 2 + 1, y1 + h2 / 2, FB(fz, 900), RED, 2);
    blk(x2, p, k2, h - 2 * p, 2);
    const fd = Math.min(k2 * 0.46, (k2 * 0.46 * (h - 2 * p - 30)) / wd(FL, FC(k2 * 0.46, 700), 1, 3.2));
    turn(FL, x2 + k2 / 2 + 1, h / 2, FC(fd, 700), RED, 3.2);
    l0 = cw + 4;
  } else {
    // the band: 癲癇警告 and EPILEPSY WARNING in a row, the flashing-lights line under them
    const bp = 27,
      b1 = 135,
      b2 = 62,
      bh = bp * 2 + b1 + bp * 0.6 + b2;
    stripes(0, 0, w, bh, bh * 0.2, RM ? 0 : (t * bh * 0.1) % (bh * 0.2), fade);
    FR(0, bh, w, 4, O());
    const kf = FM(Math.min(b1 * 0.62, ((w - 2 * bp) * 0.42) / 4.2)),
      kw = wd(JP, kf) + b1 * 0.3;
    blk(bp, bp, kw, b1);
    tx(JP, bp + kw / 2, bp + b1 / 2 + 2, kf, RED, 'center', 'middle');
    const ex = bp + kw + bp * 0.6,
      ew = w - bp - ex,
      ef = fitz(EN, fb, ew * 0.86, b1 * 0.42, 1, 0.04);
    blk(ex, bp, ew, b1);
    tx(EN, ex + ew / 2, bp + b1 / 2 + 1, FB(ef, 900), RED, 'center', 'middle', 1, ef * 0.04);
    const y2 = bp + b1 + bp * 0.6,
      lw = w - 2 * bp,
      ff = fitz(FL, fc, lw * 0.92, b2 * 0.56, 1, 0.14);
    blk(bp, y2, lw, b2);
    tx(FL, bp + lw / 2, y2 + b2 / 2 + 1, FC(ff, 700), RED, 'center', 'middle', 1, ff * 0.14);
    t0 = bh + 4;
  }
  // the controls, centred in what is left
  const cw2 = w - l0,
    pw = Math.min(cw2 - (port ? 80 : 200), 900),
    x0 = l0 + (cw2 - pw) / 2,
    k = Math.min(1.5, pw / 560),
    ph = 116 * k,
    // the block (the tag, the plate, the checkboxes and the note) a little above the middle of what is left
    bh = ph + (port ? 274 : 203),
    py = t0 + Math.max(port ? 60 : 40, (h - t0 - bh) * (port ? 0.42 : 0.5)) + (port ? 48 : 40),
    on = hov('go'),
    fg = on ? O() : '#000';
  tx('主電源 // MAIN START', x0, py - 22, FB(port ? 22 : 17, 800), O(), 'left', 'alphabetic', 1, 2);
  // the plate: flat orange, inverted (black in an orange frame) while the pointer is on it
  hit('go', x0, py, pw, ph);
  FR(x0, py, pw, ph, on ? '#000' : O(0.9));
  if (on) SR(x0 + 2, py + 2, pw - 4, ph - 4, O(), 4);
  const cy = py + ph / 2,
    pl = 22 * k,
    mf = FM(64 * k),
    lx = x0 + pl + wd('起動', mf) + 18 * k,
    cwd = 22 * k,
    chh = 40 * k,
    cg = 4 * k,
    c0 = x0 + pw - 18 * k - 3 * cwd - 2 * cg,
    st = RM ? -1 : Math.floor(t * 4) % 3;
  tx('起動', x0 + pl, cy + 3 * k, mf, fg, 'left', 'middle');
  const lz = Math.min(44 * k, fitz('LAUNCH', fb, c0 - lx - 14 * k, 44 * k, 1, 0.03));
  tx('LAUNCH', lx, cy + 3 * k, FB(lz, 900), fg, 'left', 'alphabetic', 1, lz * 0.03);
  const cap = CTA(),
    cz = Math.min(13 * k, fitz(cap, fc, c0 - lx - 14 * k, 13 * k, 1, 0.06));
  tx(cap, lx, cy + 22 * k, FC(cz, 700), fg, 'left', 'middle', 1, 1);
  for (let i = 0; i < 3; i++)
    chev(c0 + i * (cwd + cg), cy - chh / 2, cwd, chh, fg, st < 0 ? 1 : [1, 0.55, 0.25][(st - i + 3) % 3]);
  // the checkboxes and the key under it, then the note
  const qh = port ? 62 : 43,
    qy = py + ph + (port ? 50 : 34);
  if (!port) {
    const r = boxes(x0, qy + qh / 2, { z: 20, c: O() });
    key('ENTER', 'LAUNCH', x0 + r.w + 40, qy + qh / 2, 14, O());
    note(x0, qy + qh + 52, pw, 14, O(0.6));
  } else {
    const bz = Math.min(40, (40 * pw) / boxesW({ z: 40, c: O() }).w);
    boxes(x0, qy + qh / 2, { z: bz, c: O() });
    note(x0, qy + qh + 70, pw, 18, O(0.6));
  }
}
