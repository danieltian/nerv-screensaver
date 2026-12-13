/* ---------- the NERV versions' shared pieces ----------
   Each original scene has a NERV version (src/scenes/<id>.nerv.js; owner, 2026-12-12: the originals "lean more
   towards cassette futurism rather than the NERV aesthetic ... a little too detailed with a little too much going
   on"). Those are drawn in the 1995 monitors' language: a black field, one subject, two or three colours, a few
   small boxed labels, giant words or flat slabs, each borrowing one device from the reference stills.
   They lay out on a stage whose short side is 900 units: 1600 × 900 on a 16:9 screen, 900 × 1950 on a tall phone. */
import { H, W, X } from './canvas.js';
import { A } from './era.js';
import { FB, FC, T, TI } from './type.js';
import { FR, lbox } from './draw.js';

// a black screen, then the stage's transform; returns its size in units. Call X.restore() when done.
export function stage() {
  FR(0, 0, W, H, '#000');
  const s = Math.min(W, H) / 900;
  X.save();
  X.scale(s, s);
  return { w: W / s, h: H / s, port: W < H, s };
}
// a boxed caption with a small line under it (the psychograph's PSYCHOGRAPHIC DISPLAY / Phase 4 LINK A); x is the
// box's left edge, centre or right edge as al says; returns the box's width
export function cap(s, sub, x, y, fs, k = 'a', al = 'left') {
  const w = lbox(s, x, y, fs, k, false, al, null);
  if (sub) T(sub, x, y + fs * 2.35, FC(fs * 0.72, 700), A(k), al);
  return w;
}
// a giant condensed word, h its cap height, kept as a picture (type.js TI)
export const big = (s, x, y, h, c, al = 'left', sx = 0.62) => TI(s, x, y, FB(h / 0.72, 900), c, al, 'alphabetic', sx);
// stroke style in one call
export function pen(c, w, dash = null) {
  X.strokeStyle = c;
  X.lineWidth = w;
  X.setLineDash(dash || []);
}
