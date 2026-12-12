import { H, W, X } from '../core/canvas.js';
import { R, clamp, mkOnce, pad, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FT, T, fit } from '../core/type.js';
import { FR, stripes } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* The WARNING logo is built from slashed slabs (v1-S13, v3-S11a): W as \/\/, an A with no crossbar, stencil gaps
   between strokes. Glyphs are polygons on a unit cap height (y down), then sheared into italics. */
const GL = {
  W: [
    1.8,
    [0, 0, 0.2, 0, 0.42, 1, 0.22, 1],
    [0.46, 1, 0.66, 1, 0.88, 0, 0.68, 0],
    [0.92, 0, 1.12, 0, 1.34, 1, 1.14, 1],
    [1.38, 1, 1.58, 1, 1.8, 0, 1.6, 0],
  ],
  A: [1.1, [0, 1, 0.42, 0, 0.68, 0, 1.1, 1, 0.86, 1, 0.55, 0.3, 0.24, 1]],
  R: [
    1.05,
    [0, 0, 0.22, 0, 0.22, 1, 0, 1],
    [0.29, 0, 0.85, 0, 1, 0.15, 1, 0.4, 0.85, 0.55, 0.29, 0.55, 0.29, 0.38, 0.77, 0.38, 0.77, 0.17, 0.29, 0.17],
    [0.5, 0.62, 0.76, 0.62, 1.05, 1, 0.79, 1],
  ],
  N: [1.4, [0, 0, 0.22, 0, 0.22, 1, 0, 1], [0.27, 0, 0.5, 0, 1.13, 1, 0.9, 1], [1.18, 0, 1.4, 0, 1.4, 1, 1.18, 1]],
  I: [0.22, [0, 0, 0.22, 0, 0.22, 1, 0, 1]],
  G: [
    1.05,
    [
      0.16, 0, 1.05, 0, 1.05, 0.2, 0.26, 0.2, 0.22, 0.24, 0.22, 0.76, 0.26, 0.8, 0.8, 0.8, 0.8, 0.64, 0.56, 0.64, 0.56,
      0.46, 1.05, 0.46, 1.05, 0.86, 0.9, 1, 0.15, 1, 0, 0.85, 0, 0.15,
    ],
  ],
};
const fb8 = z => FB(z, 800),
  GAP = 0.16,
  SLANT = 0.22,
  WORD = 'WARNING';
// draw the logo with its left edge at x, cap top at y, cap height h, stretched sx wide
function logo(x, y, h, sx, col) {
  X.fillStyle = col;
  X.beginPath();
  let ox = 0;
  for (const c of WORD) {
    const [adv, ...polys] = GL[c];
    for (const p of polys)
      for (let i = 0; i < p.length; i += 2) {
        const px = x + (ox + p[i] + (1 - p[i + 1]) * SLANT) * h * sx,
          py = y + p[i + 1] * h;
        i ? X.lineTo(px, py) : X.moveTo(px, py);
      }
    ox += adv + GAP;
  }
  X.fill();
}

/* gold static: four cels made once and reused in rotation (v1-S13: B C D E are the same four noise drawings).
   One speck per cell of a ~3.5 px grid, like the 1/60 s video static. The footage lights about half the cells at
   full gold; the owner wanted the static less prominent, so about a quarter are lit, at half the brightness. */
function noiseCels() {
  const nw = Math.round(clamp(W / 3.5, 120, 560)),
    nh = Math.max(1, Math.round((nw * H) / W));
  return [0.5, 0.42, 0.56, 0.38].map(d => {
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    const g = c.getContext('2d'),
      im = g.createImageData(nw, nh),
      p = im.data;
    for (let i = 0; i < nw * nh; i++) {
      if (R() > d * 0.55) continue;
      const b = (0.62 + R() * 0.45) * 0.5;
      p[i * 4] = Math.min(255, 204 * b);
      p[i * 4 + 1] = Math.min(255, 150 * b);
      p[i * 4 + 2] = Math.min(255, 62 * b);
      p[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  });
}

EV('warnbig', { tv: 1.8, eoe: 2.2, rb: 0.8 }, 'battle', () => {
  const once = mkOnce(),
    cels = noiseCels(),
    // the shot is a close-up rolled 11–15° so the plate rises to the right (v1-S13, v4-S17a); held still
    roll = rr(0.19, 0.26),
    tab = Array.from({ length: 24 }, () =>
      Array.from({ length: ri(14, 20) }, () => (R() < 0.3 ? 'ERR' + pad(ri(0, 99)) : pad(ri(0, 99999), 5))).join(' ')
    );
  /* Portrait: fit the plate (the logo's left end to the plate's right end, as the roll turns them) to the width, with
     the logo a fifth of the way down; the rest of the frame is the table. Returns the table's bottom (design units)
     that reaches past the screen's lower corners. */
  function frameP() {
    const c = Math.cos(roll),
      n = Math.sin(roll),
      uL = -660 * c - 145 * n - 20,
      uR = 760 * c - 120 * n + 8,
      sp = (W * 0.93) / (uR - uL),
      tx = W * 0.04 - sp * uL,
      ty = H * 0.2 + 205 * sp;
    X.translate(tx, ty);
    X.rotate(-roll);
    X.scale(sp, sp);
    return ((W - tx) / sp) * n + ((H - ty) / sp) * c + 60;
  }
  return {
    dur: 8,
    // framing is drawn into the scene, so no random camera on top of it
    cam: null,
    draw(lt) {
      once('a', true, () => sfx('alarm3'));
      once('b', lt > 4, () => sfx('alarm3'));
      // v1-S13 at true speed, one 12-af loop (0.5 s): clean and noisy cels alternate every anime frame for 8 af,
      // then dim, dim + static, dimmer, and static with the WARNING plate blacked out. The four noise cels rotate.
      // (A slower 3 Hz version was tried for comfort; the owner preferred the original speed with dimmer static.)
      const af = Math.floor(lt * 24),
        k = af % 12,
        L = Math.floor(af / 12);
      let lvl = 1,
        nz = -1,
        word = true;
      if (k < 8) nz = k % 2 ? ((k >> 1) + 2 * L) % 4 : -1;
      else if (k === 8) lvl = 0.42;
      else if (k === 9) {
        lvl = 0.42;
        nz = (L + 1) % 4;
      } else if (k === 10) lvl = 0.2;
      else {
        nz = (L + 3) % 4;
        word = false;
        lvl = 0.8;
      }
      FR(0, 0, W, H, '#000');
      if (nz >= 0) {
        X.imageSmoothingEnabled = false;
        X.drawImage(cels[nz], 0, 0, W, H);
        X.imageSmoothingEnabled = true;
      }
      const rc = CEL() ? '#d01838' : A('r'),
        dk = CEL() ? '#5a0a16' : A('r', 0.4),
        port = W < H;
      X.save();
      // portrait (a phone held upright) frames the plate, not the screen's middle: see frameP; it returns how far
      // down the table has to run to fill the tall frame
      let yb = 0;
      if (port) yb = frameP();
      else {
        const s = Math.max(W / 1600, H / 900);
        X.translate(W / 2, H / 2);
        X.rotate(-roll);
        X.scale(s, s);
      }
      const lk = port ? 1.8 : 1; // portrait draws the plate smaller, so its outlines are thickened to match
      // the plate: black backing (static never covers it) with a red outline, running off the left edge
      FR(-1200, -300, 1960, 180, '#080002');
      X.globalAlpha = lvl;
      X.strokeStyle = rc;
      X.lineWidth = 5 * lk;
      X.strokeRect(-1200, -300, 1960, 180);
      X.beginPath();
      X.arc(722, -210, 13, 0, Math.PI * 2);
      X.stroke();
      if (word) logo(-660, -275, 130, 1.1, rc);
      FR(-1200, -96, 1960, 6 * lk, rc);
      if (port) {
        // larger type, moved left so both words fit under the plate
        const d = 'DAMAGE CONTROL',
          c = 'CAUTION';
        T(d, -330, -56, FB(fit(d, fb8, 560, 58), 800), rc, 'left', 'middle');
        T(c, 330, -56, FB(fit(c, fb8, 230, 52), 800), rc, 'left', 'middle');
      } else {
        T('DAMAGE CONTROL', -40, -56, FB(34, 800), rc, 'left', 'middle');
        T('CAUTION', 430, -56, FB(30, 800), rc, 'left', 'middle');
      }
      X.globalAlpha = 1;
      if (port) {
        // the table runs down past the bottom of the tall frame and far off its left edge, rows repeating
        FR(-1700, -20, 2360, yb + 20, '#050001');
        X.globalAlpha = lvl;
        X.strokeStyle = rc;
        X.lineWidth = 3 * lk;
        X.strokeRect(-1700, -20, 2270, yb + 20);
        X.save();
        X.beginPath();
        X.rect(-1700, -20, 2275, yb + 20);
        X.clip();
        for (let i = 0; 20 + i * 50 < yb; i++)
          T(tab[i % tab.length], -1650, 20 + i * 50, FT(36), i % 5 === 2 ? rc : dk, 'left', 'middle');
        X.restore();
        stripes(580, -20, 80, yb + 20, rc, 22, 0);
        X.globalAlpha = 1;
        X.restore();
        return;
      }
      // table panel: black backing, dim rows of tiny text, a static red/black hazard column on its right edge
      FR(-1000, -20, 1660, 760, '#050001');
      X.globalAlpha = lvl;
      X.strokeStyle = rc;
      X.lineWidth = 3;
      X.strokeRect(-1000, -20, 1570, 760);
      tab.forEach((r, i) => T(r, -980, 12 + i * 29, FT(21), i % 5 === 2 ? rc : dk, 'left', 'middle'));
      stripes(580, -20, 80, 760, rc, 22, 0);
      X.globalAlpha = 1;
      X.restore();
    },
  };
});
