/* 31 WORD WALL (the VANISHED wall, 135877: one word repeated in an even grid): the screen tiled dim with 起動 LAUNCH,
   one large lit cell in the middle that is the LAUNCH button, a black band across holding the warning in red, and the
   checkboxes and the note in black boxes cut out of the wall, all on the grid. A few cells light up in turn, one
   every half second or so, on twos and well below the warning (held still with reduced motion). The dim wall is
   drawn once into an offscreen canvas, kept until the size, the transform or the palette changes. */
import { quant } from '../../core/util.js';
import {
  CTA,
  FB,
  FC,
  FM,
  FR,
  N1,
  N2,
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

// the grid: one word a cell, ww its width; px, py the pitch; nc × nr cells from (ox, oy)
function grid(w, h, port) {
  const z = port ? 22 : 21,
    lz = z * 0.8,
    kw = wd('起動', FM(z)),
    ww = kw + z * 0.28 + wd('LAUNCH', FB(lz, 900), 1, lz * 0.04),
    px = Math.round(ww + z * 1.15),
    py = Math.round(z * 1.8),
    nc = Math.floor((w - 40) / px),
    nr = Math.floor((h - 24) / py);
  return { z, lz, kw, ww, px, py, nc, nr, ox: Math.round((w - nc * px) / 2), oy: Math.round((h - nr * py) / 2) };
}
// one word in cell (c, r), drawn with the context g (the offscreen canvas's, or the screen's)
function word(g, G, c, r, col) {
  const x = G.ox + c * G.px + (G.px - G.ww) / 2,
    y = G.oy + r * G.py + G.py / 2;
  g.fillStyle = col;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.font = FM(G.z);
  g.fillText('起動', x, y + G.z * 0.04);
  g.font = FB(G.lz, 900);
  g.letterSpacing = G.lz * 0.04 + 'px';
  g.fillText('LAUNCH', x + G.kw + G.z * 0.28, y + G.lz * 0.06);
  g.letterSpacing = '0px';
}

// the dim wall, cached in the screen's own pixels
const WALL = { c: null, key: '' };
let ready = false; // the faces are in (until then the cache would keep the fallback's glyphs)
function wall(G) {
  const m = X.getTransform(),
    cv = X.canvas,
    col = O(0.2);
  if (!ready && document.fonts)
    ready = document.fonts.check(FM(G.z), '起動') && document.fonts.check(FB(G.lz, 900), 'LAUNCH');
  const key = [cv.width, cv.height, m.a, m.d, m.e, m.f, G.px, G.py, G.nc, G.nr, G.ox, G.oy, col, ready].join('|');
  if (WALL.key !== key) {
    WALL.key = key;
    const c = (WALL.c = WALL.c || document.createElement('canvas'));
    c.width = cv.width;
    c.height = cv.height;
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(m);
    for (let r = 0; r < G.nr; r++) for (let k = 0; k < G.nc; k++) word(g, G, k, r, col);
  }
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(WALL.c, 0, 0);
  X.restore();
}

// a little integer hash (0–1)
function hsh(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// the LAUNCH slab: accent, black type (起動 LAUNCH in a line, or 起動 over LAUNCH, whichever is larger) and the
// click line; black with an accent frame while the pointer is on it
function slab(x, y, sw, sh) {
  const on = hov('go'),
    ink = on ? O() : '#000';
  hit('go', x, y, sw, sh);
  if (on) {
    FR(x, y, sw, sh, '#000');
    SR(x + 3, y + 3, sw - 6, sh - 6, O(), 6);
  } else FR(x, y, sw, sh, O());
  const p = Math.min(sw, sh) * 0.1,
    cz = Math.max(16, Math.min(28, sh * 0.065)),
    cf = Math.min(
      cz,
      fitz(CTA(), z => FB(z, 800), sw - 2 * p, cz, 1, 0.12)
    ),
    room = sh - 2 * p - cz * 1.9,
    iw = sw - 2 * p,
    kw = wd('起動', FM(100)) / 100,
    lw = wd('LAUNCH', FB(100, 900), 1, 3) / 100,
    // in a line: 起動 at 0.82 of LAUNCH's size; stacked: LAUNCH under 起動, as wide
    z1 = Math.min(iw / (kw * 0.82 + 0.3 + lw), room / 0.78),
    k2 = Math.min(iw / kw, room / (1 + 0.12 + (0.72 * kw) / lw)),
    cy = y + sh - p;
  if (z1 * 0.82 >= k2 * 0.8) {
    const z = z1,
      tot = z * (kw * 0.82 + 0.3 + lw),
      x0 = x + (sw - tot) / 2,
      base = y + p + (room + z * 0.72) / 2;
    tx('起動', x0, base, FM(z * 0.82), ink, 'left', 'alphabetic');
    tx('LAUNCH', x0 + z * (kw * 0.82 + 0.3), base, FB(z, 900), ink, 'left', 'alphabetic', 1, z * 0.03);
  } else {
    const K = k2,
      z = (K * kw) / lw,
      gh = K + K * 0.12 + z * 0.72,
      top = y + p + (room - gh) / 2,
      x0 = x + (sw - K * kw) / 2;
    tx('起動', x0, top + K * 0.5, FM(K), ink, 'left', 'middle');
    tx('LAUNCH', x0, top + gh, FB(z, 900), ink, 'left', 'alphabetic', 1, z * 0.03);
  }
  tx(CTA(), x + sw / 2, cy, FB(cf, 800), ink, 'center', 'alphabetic', 1, cf * 0.12);
}

export function draw(t, { w, h, port }) {
  const G = grid(w, h, port),
    { px, py, nc, nr, ox, oy } = G,
    // cells (c0, r0) to (c1, r1) as a stage rectangle
    rect = (c0, r0, c1, r1) => [ox + c0 * px, oy + r0 * py, (c1 - c0 + 1) * px, (r1 - r0 + 1) * py],
    // a run of n of the nc columns, centred (n of nc's parity, so that it can be)
    run = n => {
      n = Math.max(1, Math.min(nc, n));
      if ((nc - n) % 2) n = n < nc ? n + 1 : n - 1;
      return [(nc - n) / 2, (nc + n) / 2 - 1];
    };
  wall(G);
  // the warning band, across, a row under the top; the note's box a row above the foot
  const wz = port ? 0 : Math.min(32, (32 * (w - 120)) / warnRow(0, 0, 32, false)),
    sz = port ? Math.min(52, Math.max(40, (h - 1100) * 0.02 + 40)) : 0,
    wh = port ? warnStack(w / 2, 0, sz, w - 120, false) : wz * 1.55,
    wbR = Math.ceil((wh + (port ? 56 : 44)) / py),
    nz = port ? 18 : 15,
    nW = Math.max(wd(N1, FC(nz, 600), 1, nz * 0.06), wd(N2, FC(nz, 600), 1, nz * 0.06)),
    [nc0, nc1] = run(Math.ceil((nW + 48) / px)),
    nbR = Math.ceil((nz * 2.17 + 28) / py),
    nr0 = nr - 1 - nbR,
    // the checkboxes' box, snug; the slab over it, both centred in the rows between the band and the note
    bo = { z: port ? 34 : 26, c: O(), al: 'center' },
    bxw = boxesW(bo),
    [bc0, bc1] = run(Math.ceil((bxw.w + 56) / px)),
    bbR = Math.ceil((bxw.h + 30) / py),
    A = 1 + wbR + 1,
    B = nr0 - 1,
    [sc0, sc1] = run(Math.max(3, Math.round(nc * (port ? 0.6 : 0.5)))),
    // the slab no taller than it is wide
    sR = Math.max(
      3,
      Math.min(Math.round(nr * (port ? 0.3 : 0.36)), Math.ceil(((sc1 - sc0 + 1) * px) / py), B - A - 1 - bbR)
    ),
    r0 = A + Math.max(0, Math.floor((B - A - sR - 1 - bbR) / 2)),
    cuts = [
      [sc0, r0, sc1, r0 + sR - 1],
      [bc0, r0 + sR + 1, bc1, r0 + sR + bbR],
      [nc0, nr0, nc1, nr0 + nbR - 1],
    ];
  // the band: black across the screen, ruled in red
  const by = oy + py,
    bh = wbR * py;
  FR(0, by, w, bh, '#000');
  pen(RED, 2);
  ln(0, by + 1, w, by + 1);
  ln(0, by + bh - 1, w, by + bh - 1);
  if (port) warnStack(w / 2, by + (bh - wh) / 2, sz, w - 120);
  else warnRow(w / 2, by + bh / 2, wz, true, 'center');
  // the lit cells: four lamps, each on one cell for 2.4 s, stepping on twos, a staggered quarter apart
  const free = [];
  for (let r = A + 1; r < nr; r++)
    for (let c = 0; c < nc; c++)
      if (!cuts.some(([c0, q0, c1, q1]) => c >= c0 && c <= c1 && r >= q0 && r <= q1)) free.push(c + r * nc);
  const tq = RM ? 0 : quant(t, 12),
    D = 2.4;
  for (let i = 0; i < 4 && free.length; i++) {
    const s = Math.floor((tq + (i * D) / 4) / D),
      cell = free[Math.floor(hsh(s * 7919 + i * 104729 + 17) * free.length)];
    word(X, G, cell % nc, Math.floor(cell / nc), O());
  }
  // the cut-outs: the slab, the checkboxes' box and the note's box
  const [sx, sy, sw, sh] = rect(...cuts[0]);
  slab(sx + 4, sy + 4, sw - 8, sh - 8);
  const [kx, ky, kw, kh] = rect(...cuts[1]);
  FR(kx, ky, kw, kh, '#000');
  SR(kx + 4, ky + 4, kw - 8, kh - 8, O(0.5), 2);
  boxes(kx + kw / 2, ky + kh / 2, bo);
  // (across the screen, as the warning's band is, where the note needs more than the wall's width)
  let [qx, qy, qw, qh] = rect(...cuts[2]);
  if (nW + 48 > nc * px) [qx, qw] = [0, w];
  FR(qx, qy, qw, qh, '#000');
  SR(qx + 4, qy + 4, qw - 8, qh - 8, O(0.3), 1.5);
  note(qx + qw / 2, qy + (qh - nz * 2.17) / 2 + nz * 0.72, qw - 56, nz, O(0.65), 'center');
}
