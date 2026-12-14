/* 17 HEXAGONS (NERV's hexagon cells, three of them, without the lattice): one large flat hexagon in the accent holding
   起動 LAUNCH, and two smaller ones set against its edges for 音響 SOUND and 音楽 MUSIC, each holding its checkbox.
   The warning in a row under them, the fan note at the foot. */
import {
  AUDIO,
  CTA,
  FB,
  FC,
  FM,
  O,
  X,
  fb,
  fc,
  fitz,
  hit,
  hov,
  key,
  keyW,
  note,
  tick,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

const S3 = Math.sqrt(3) / 2;
// a flat-topped hexagon's outline
function hex(cx, cy, r) {
  X.beginPath();
  for (let k = 0; k < 6; k++) X.lineTo(cx + r * Math.cos((k * Math.PI) / 3), cy + r * Math.sin((k * Math.PI) / 3));
  X.closePath();
}

// the big one: accent, black type; black with an accent frame while the pointer is on it
function launchHex(cx, cy, r) {
  const on = hov('go'),
    ink = on ? O() : '#000';
  hit('go', cx - r, cy - r * S3, 2 * r, 2 * r * S3);
  hex(cx, cy, r);
  X.fillStyle = on ? '#000' : O();
  X.fill();
  if (on) {
    hex(cx, cy, r - 5);
    X.strokeStyle = O();
    X.lineWidth = 8;
    X.lineJoin = 'miter';
    X.stroke();
  }
  // the type within the hexagon's middle band (its width there is 1.5 r at most)
  const mw = r * 1.3,
    lz = fitz('LAUNCH', fb, mw, r * 0.42, 1, 0.02),
    kz = Math.min(r * 0.5, (mw * 0.95) / 2),
    cz = fitz(CTA(), fc, r * 1.15, Math.max(15, r * 0.085), 1, 0.12),
    gh = kz * 0.9 + r * 0.08 + lz * 0.72 + r * 0.1 + cz * 0.72,
    y0 = cy - gh / 2;
  tx('起動', cx, y0 + kz * 0.45, FM(kz), ink, 'center', 'middle');
  tx('LAUNCH', cx, y0 + kz * 0.9 + r * 0.08 + lz * 0.72, FB(lz, 900), ink, 'center', 'alphabetic', 1, lz * 0.02);
  tx(CTA(), cx, y0 + gh, FC(cz, 700), ink, 'center', 'alphabetic', 1, cz * 0.12);
}

// a small one: outlined, its checkbox, its name and its key
function boxHex(cx, cy, r, n, jp, en, k) {
  const on = AUDIO[n],
    c = O();
  hit(n, cx - r, cy - r * S3, 2 * r, 2 * r * S3);
  hex(cx, cy, r - 1.5);
  X.strokeStyle = on ? c : O(0.5);
  X.lineWidth = 3;
  X.lineJoin = 'miter';
  X.stroke();
  if (hov(n)) {
    hex(cx, cy, r - 10);
    X.lineWidth = 2;
    X.strokeStyle = c;
    X.stroke();
  }
  const b = r * 0.38,
    jz = r * 0.32,
    row = b + r * 0.12 + wd(jp, FM(jz)),
    ez = fitz(en, fb, r * 1.2, r * 0.24, 1, 0.08),
    kz = Math.max(14, r * 0.13),
    kw = keyW(k, '', kz),
    gh = b + r * 0.14 + ez * 0.72 + (kw ? r * 0.14 + kz * 1.6 : 0),
    y0 = cy - gh / 2,
    x0 = cx - row / 2;
  tick(on, x0, y0, b, c, '#000');
  if (!on) X.globalAlpha = 0.55;
  tx(jp, x0 + b + r * 0.12, y0 + b / 2 + jz * 0.04, FM(jz), c, 'left', 'middle');
  tx(en, cx + ez * 0.04, y0 + b + r * 0.14 + ez * 0.72, FB(ez, 900), c, 'center', 'alphabetic', 1, ez * 0.08);
  X.globalAlpha = 1;
  if (kw) key(k, '', cx - (kw - kz) / 2, y0 + gh - kz * 0.8, kz, c);
}

// the three: the small ones against the big one's right-hand edges (landscape) or its lower edges (portrait)
function cluster(cx, cy, R, r, port) {
  const d = S3 * (R + r) + 16;
  launchHex(cx, cy, R);
  if (!port) {
    boxHex(cx + d * S3, cy - d * 0.5, r, 'fx', '音響', 'SOUND', 'S');
    boxHex(cx + d * S3, cy + d * 0.5, r, 'mus', '音楽', 'MUSIC', 'M');
  } else {
    boxHex(cx - d * S3, cy + d * 0.5, r, 'fx', '音響', 'SOUND', 'S');
    boxHex(cx + d * S3, cy + d * 0.5, r, 'mus', '音楽', 'MUSIC', 'M');
  }
}

export function draw(t, { w, h, port }) {
  if (!port) {
    // with the small ones at 0.62 R the cluster is 2.832 R + 14 wide and 2.474 R + 16 high
    const m = 56,
      nz = 15,
      wz = Math.min(28, (28 * (w - 2 * m)) / warnRow(0, 0, 28, false)),
      below = 48 + wz * 1.55 + 44 + nz * 2.45,
      R = Math.min(330, (h - 2 * m - 40 - below) / 2.48, (w - 2 * m) / 2.85),
      r = R * 0.62,
      ch = 2.474 * R + 16,
      cw = 2.832 * R + 14,
      top = m + 20 + Math.max(0, (h - 2 * m - 40 - below - ch) / 2),
      cy = top + ch / 2,
      cx = w / 2 - cw / 2 + R;
    tx('特務機関ネルフ', m, m + 26, FM(28), O(), 'left', 'alphabetic');
    tx('NERV // MAGI SYSTEM', m, m + 52, FB(15, 800), O(0.8), 'left', 'alphabetic', 1, 3);
    cluster(cx, cy, R, r, false);
    const wy = top + ch + 48 + wz * 0.78;
    warnRow(w / 2, wy, wz, true, 'center');
    note(w / 2, Math.max(wy + wz * 0.78 + 44 + nz, h - m - nz * 1.45), w - 2 * m, nz, O(0.6), 'center');
  } else {
    // the cluster is 2 R wide at the big one plus the small ones' reach, and from -0.866 R to cy + 0.5 d + 0.866 r
    const m = 44,
      nz = 18,
      R = Math.min(224, (w / 2 - 38) / 1.835),
      r = R * 0.62,
      d = S3 * (R + r) + 16,
      ch = S3 * R + d * 0.5 + S3 * r,
      sH = warnStack(w / 2, 0, 54, w - 2 * m, false),
      tot = ch + 60 + sH + 50 + nz * 2.45,
      top = m + 70 + Math.max(0, (h - 2 * m - 70 - tot) / 2),
      cy = top + S3 * R;
    tx('特務機関ネルフ', m, m + 30, FM(32), O(), 'left', 'alphabetic');
    tx('NERV // MAGI SYSTEM', m, m + 58, FB(17, 800), O(0.8), 'left', 'alphabetic', 1, 3);
    cluster(w / 2, cy, R, r, true);
    const wy = top + ch + 60;
    warnStack(w / 2, wy, 54, w - 2 * m);
    note(w / 2, Math.max(wy + sH + 50 + nz, h - m - nz * 1.45), w - 2 * m, nz, O(0.6), 'center');
  }
}
