/* 36 TACTICAL MAP (the Tokyo-3 topographical map and the contour boards, 27397 and 28400, sparse and straight on):
   a framed map with a few grid lines, their letters and numbers along the edges, and three hills drawn as nested
   contour outlines (seeded, the same every frame). In the middle one target box, the LAUNCH button, tagged
   TARGET // 目標, its corner brackets closing on it under the pointer. Two legend boxes in the map's lower corners:
   the checkboxes, and the warning in red. The note under the map. */
import { flip } from '../../core/util.js';
import {
  CTA,
  EN,
  FB,
  FC,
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
  hit,
  hov,
  ln,
  note,
  pen,
  tx,
  wd,
} from './kit.js';

const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS';
const rng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// the hills: where each is (fractions of the map, landscape and portrait), its size and its rings' shapes, the same
// every frame
const HILLS = (() => {
  const r = rng(2015);
  return [
    [0.2, 0.3, 0.3, 0.1, 1, 3],
    [0.8, 0.27, 0.74, 0.55, 0.85, 3],
    [0.55, 0.83, 0.24, 0.7, 0.62, 2],
  ].map(([u, v, pu, pv, s, n]) => ({
    u,
    v,
    pu,
    pv,
    s,
    rings: Array.from({ length: n }, (_, j) => ({
      f: 1 - j * 0.3,
      dx: (r() - 0.5) * 0.12 * j,
      dy: (r() - 0.5) * 0.12 * j,
      a: [0.1 + r() * 0.08, 0.06 + r() * 0.06, 0.03 + r() * 0.04],
      p: [r() * 6.28, r() * 6.28, r() * 6.28],
    })),
  }));
})();

// the map: its frame, the grid and its coordinates outside the frame, the hills
function map(x, y, w, h, cell, port) {
  const cols = Math.max(3, Math.round(w / cell)),
    rows = Math.max(3, Math.round(h / cell)),
    cw = w / cols,
    ch = h / rows;
  X.save();
  X.beginPath();
  X.rect(x, y, w, h);
  X.clip();
  pen(GR(0.2), 1.5);
  for (let i = 1; i < cols; i++) ln(x + i * cw, y, x + i * cw, y + h);
  for (let j = 1; j < rows; j++) ln(x, y + j * ch, x + w, y + j * ch);
  // the hills, each ring a closed outline (wider than high on a wide map)
  const R = port ? w * 0.24 : Math.min(w, h) * 0.2,
    ax = Math.max(1, Math.min(1.5, w / h));
  X.lineJoin = 'round';
  for (const H of HILLS) {
    const cx = x + (port ? H.pu : H.u) * w,
      cy = y + (port ? H.pv : H.v) * h;
    H.rings.forEach((g, j) => {
      pen(GR(0.62 - j * 0.12), 2);
      X.beginPath();
      for (let i = 0; i <= 64; i++) {
        const th = (i / 64) * Math.PI * 2,
          k =
            1 +
            g.a[0] * Math.sin(th + g.p[0]) +
            g.a[1] * Math.sin(2 * th + g.p[1]) +
            g.a[2] * Math.sin(3 * th + g.p[2]),
          rr = R * H.s * g.f * k,
          px = cx + (g.dx * R + Math.cos(th) * rr) * ax,
          py = cy + g.dy * R + Math.sin(th) * rr;
        i ? X.lineTo(px, py) : X.moveTo(px, py);
      }
      X.stroke();
    });
  }
  X.restore();
  // the frame, the column letters over it and the row numbers left of it
  SR(x, y, w, h, GR(0.75), 2.5);
  const f = FC(15, 700);
  pen(GR(0.75), 2);
  for (let i = 0; i < cols; i++) {
    tx(String.fromCharCode(65 + i), x + (i + 0.5) * cw, y - 12, f, GR(0.85), 'center', 'alphabetic', 1, 1);
    if (i) ln(x + i * cw, y - 8, x + i * cw, y);
  }
  for (let j = 0; j < rows; j++) {
    tx(String(j + 1).padStart(2, '0'), x - 12, y + (j + 0.5) * ch, f, GR(0.85), 'right', 'middle', 1, 1);
    if (j) ln(x - 8, y + j * ch, x, y + j * ch);
  }
  return { cols, rows, cw, ch };
}

// the target box, centred at (cx, cy): 起動 LAUNCH (in a line, or stacked) and the click line on black, an accent
// frame and four corner brackets that close on it under the pointer (the box turns accent); its tag over its left
// corner, the grid reference under its right one
function target(t, cx, cy, bw, ref, stack) {
  const pad = Math.min(36, bw * 0.06),
    kf = z => FM(stack ? z * 0.9 : z * 0.82),
    kw = z => wd('起動', kf(z), 1, stack ? z * 0.12 : 0),
    lw = z => wd('LAUNCH', FB(z, 900), 1, z * 0.03),
    tot = z => (stack ? Math.max(kw(z), lw(z)) : kw(z) + z * 0.26 + lw(z)),
    lz = Math.min(stack ? 130 : 96, ((stack ? 130 : 96) * (bw - 2 * pad)) / tot(stack ? 130 : 96)),
    cz = Math.min(stack ? 24 : 20, Math.max(15, lz * 0.22)),
    body = stack ? lz * 0.82 + lz * 0.26 + lz * 0.74 : lz * 0.74,
    bh = pad * 2 + body + lz * 0.3 + cz * 0.72,
    x = cx - bw / 2,
    y = cy - bh / 2,
    on = hov('go'),
    ink = on ? '#000' : O(),
    d = on ? 0 : Math.max(18, Math.min(30, lz * 0.26)), // the brackets' distance from the box
    bl = Math.max(24, Math.min(40, lz * 0.36));
  hit('go', x - d, y - d, bw + 2 * d, bh + 2 * d);
  FR(x, y, bw, bh, on ? O() : '#000');
  SR(x + 1.5, y + 1.5, bw - 3, bh - 3, O(), 3);
  if (stack) {
    const kb = y + pad + lz * 0.82;
    tx('起動', cx + lz * 0.06, kb, kf(lz), ink, 'center', 'alphabetic', 1, lz * 0.12);
    tx('LAUNCH', cx, kb + lz * 0.26 + lz * 0.74, FB(lz, 900), ink, 'center', 'alphabetic', 1, lz * 0.03);
  } else {
    const base = y + pad + lz * 0.74,
      x0 = cx - tot(lz) / 2;
    tx('起動', x0, base, kf(lz), ink);
    tx('LAUNCH', x0 + kw(lz) + lz * 0.26, base, FB(lz, 900), ink, 'left', 'alphabetic', 1, lz * 0.03);
  }
  tx(CTA(), cx, y + bh - pad, on ? FB(cz, 900) : FC(cz, 700), ink, 'center', 'alphabetic', 1, cz * 0.14);
  // the brackets
  pen(O(), 5);
  X.lineCap = 'butt';
  X.lineJoin = 'miter';
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const px = cx + sx * (bw / 2 + d + 2.5),
      py = cy + sy * (bh / 2 + d + 2.5);
    X.beginPath();
    X.moveTo(px - sx * bl, py);
    X.lineTo(px, py);
    X.lineTo(px, py - sy * bl);
    X.stroke();
  }
  // TARGET // 目標, a flat tag (its square blinks once a second), and the grid reference
  const tz = 17,
    tf = FB(tz, 900),
    jf = FM(tz * 1.2),
    tw = tz * 1.6 + wd('TARGET //', tf, 1, tz * 0.1) + tz * 0.4 + wd('目標', jf) + tz * 0.6,
    th = tz * 1.75,
    ty = y - d - 5 - 12 - th;
  FR(x - d - 2.5, ty, tw, th, O());
  if (RM || flip(t, 2)) FR(x - d - 2.5 + tz * 0.5, ty + th / 2 - tz * 0.3, tz * 0.6, tz * 0.6, '#000');
  tx('TARGET //', x - d - 2.5 + tz * 1.6, ty + th / 2 + 1, tf, '#000', 'left', 'middle', 1, tz * 0.1);
  tx('目標', x - d - 2.5 + tw - tz * 0.6, ty + th / 2 + 1, jf, '#000', 'right', 'middle');
  tx(ref, x + bw + d + 2.5, y + bh + d + 5 + 12 + 15, FC(17, 700), O(0.85), 'right', 'alphabetic', 1, 1.5);
  return { bh, d };
}

// a legend box: black, framed, its title over a rule; returns the title band's height
function legend(x, y, w, h, title, c, z) {
  FR(x, y, w, h, '#000');
  SR(x + 1.25, y + 1.25, w - 2.5, h - 2.5, c, 2.5);
  tx(title, x + z * 0.8, y + z * 1.45, FB(z, 900), c, 'left', 'alphabetic', 1, z * 0.12);
  pen(c, 1.5);
  ln(x, y + z * 2.2, x + w, y + z * 2.2);
  return z * 2.2;
}
// the warning legend's content at scale k: 癲癇警告 black on a red block, EPILEPSY WARNING, the line in two
function warnM(k) {
  const kz = 44 * k,
    kw = wd(JP, FM(kz), 1, kz * 0.08) + kz * 0.6,
    ez = 27 * k,
    lz = 17.5 * k;
  return {
    kz,
    kw,
    ez,
    lz,
    w: Math.max(kw, wd(EN, FB(ez, 900), 1, ez * 0.05), wd(L1, FB(lz, 800), 1, lz * 0.08)),
    h: kz * 1.36 + 15 * k + ez * 0.72 + 14 * k + lz * 0.72 + lz * 1.42,
  };
}
function warnLegend(x, y, w, h, z) {
  const th = legend(x, y, w, h, '凡例 // CAUTION', RED, z),
    pad = z * 1.2,
    q0 = warnM(1),
    k = Math.min(1.6, (w - 2 * pad) / q0.w, (h - th - 2 * pad) / q0.h),
    q = warnM(k),
    x0 = x + pad;
  let yy = y + th + (h - th - q.h) / 2;
  FR(x0, yy, q.kw, q.kz * 1.36, RED);
  tx(JP, x0 + q.kz * 0.3, yy + q.kz * 0.68 + q.kz * 0.05, FM(q.kz), '#000', 'left', 'middle', 1, q.kz * 0.08);
  yy += q.kz * 1.36 + 15 * k + q.ez * 0.72;
  tx(EN, x0, yy, FB(q.ez, 900), RED, 'left', 'alphabetic', 1, q.ez * 0.05);
  yy += 14 * k + q.lz * 0.72;
  tx(L1, x0, yy, FB(q.lz, 800), RED, 'left', 'alphabetic', 1, q.lz * 0.08);
  tx(L2, x0, yy + q.lz * 1.42, FB(q.lz, 800), RED, 'left', 'alphabetic', 1, q.lz * 0.08);
}

export function draw(t, { w, h, port }) {
  const nz = port ? 18 : 15,
    mL = port ? 74 : 84, // room for the row numbers
    mR = port ? 40 : 48,
    mT = port ? 64 : 58, // room for the column letters
    nB = port ? 50 : 40,
    fx = mL,
    fy = mT,
    fw = w - mL - mR,
    fh = h - mT - nB - nz * 2.45 - (port ? 36 : 26);
  const G = map(fx, fy, fw, fh, port ? 170 : 190, port);
  // the map's name in its top left corner
  {
    const z = port ? 22 : 19,
      jf = FM(z),
      ef = FB(z * 0.68, 800),
      jw = wd('第3新東京市', jf),
      ew = wd('TACTICAL MAP', ef, 1, z * 0.14),
      bw = jw + ew + z * 1.5;
    FR(fx + 16, fy + 16, bw, z * 1.6, '#000');
    SR(fx + 17, fy + 17, bw - 2, z * 1.6 - 2, GR(0.85), 2);
    tx('第3新東京市', fx + 16 + z * 0.5, fy + 16 + z * 0.86, jf, GR(), 'left', 'middle');
    tx('TACTICAL MAP', fx + 16 + z + jw, fy + 16 + z * 0.86, ef, GR(), 'left', 'middle', 1, z * 0.14);
  }
  // the legends: the checkboxes and the warning, in the map's lower corners (side by side in portrait too)
  const lz = port ? 17 : 15,
    bo = { z: port ? 30 : 24, c: O(), dir: 'col' },
    bx = boxesW(bo),
    in_ = 18,
    aw = bx.w + bo.z * 2.2,
    ah = lz * 2.2 + bx.h + bo.z * 2.4,
    q1 = warnM(1),
    ww = port ? fw - 3 * in_ - aw : Math.min(fw * 0.4, q1.w * 1.3 + lz * 2.4),
    wh = Math.max(
      ah,
      port ? lz * 2.2 + q1.h * Math.min(1.6, (ww - lz * 2.4) / q1.w) + lz * 2.4 : lz * 2.2 + q1.h * 1.15 + lz * 2.4
    ),
    ly = fy + fh - in_ - wh;
  // the target in the middle of what's above the legends, the grid reference of its cell under it
  const tw = port ? fw - 2 * 70 : Math.min(640, fw * 0.42),
    cx = fx + fw / 2,
    cy = port ? fy + (ly - fy) * 0.47 : fy + fh * 0.44,
    col = String.fromCharCode(65 + Math.min(G.cols - 1, Math.floor((cx - fx) / G.cw))),
    row = String(Math.min(G.rows, Math.floor((cy - fy) / G.ch) + 1)).padStart(2, '0');
  // the target's lines out to the frame, under the boxes
  pen(O(0.35), 1.5);
  ln(fx, cy, fx + fw, cy);
  ln(cx, fy, cx, fy + fh);
  legend(fx + in_, fy + fh - in_ - ah, aw, ah, '凡例 // AUDIO', O(0.85), lz);
  boxes(fx + in_ + bo.z * 1.1, fy + fh - in_ - ah + lz * 2.2 + bo.z * 1.2 + bo.z * 0.65, bo);
  warnLegend(fx + fw - in_ - ww, ly, ww, wh, lz);
  target(t, cx, cy, tw, `GRID ${col}-${row}  ·  35°14′N 139°04′E`, port && ly - fy > 800);
  note(w / 2, h - nB - nz * 1.45, w - 2 * mR, nz, O(0.6), 'center');
}
