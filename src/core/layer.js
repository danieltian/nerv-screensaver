import { H, VM, W, X, retarget } from './canvas.js';

/* ---------- caches of the canvas's own pixels ----------
   The canvas can hold part of the screen, magnified (core/canvas.js, the view: the free cam flown up to a readout),
   so a picture cached in the canvas's pixels holds only for the transform it was drawn under: its key carries that
   transform (viewKey, devKey), and it is never allowed to grow past the canvas (boardLayer crops it to the part on
   the canvas; in a close-up a sprite too large to be worth caching is drawn directly: CHIP). */

// the root transform of the drawing target, as a cache key
export const viewKey = () => VM.map(v => +v.toFixed(3)).join(',');
// the current transform, as a cache key for device pixels drawn under it: its scale, and its offset to the pixel
export function devKey(m = X.getTransform()) {
  return `${m.a.toFixed(4)},${m.b.toFixed(4)},${m.c.toFixed(4)},${m.d.toFixed(4)},${Math.round(m.e)},${Math.round(m.f)}`;
}
// the largest side, in pixels, of a sprite cached in a close-up (zoomed()); past it the sprite is drawn directly. At
// the normal view every sprite is cached as before
export const CHIP = 1024;

// o.c: an offscreen canvas the size of the drawing target, under the same root transform, so its pixels are the
// target's; fn draws into it with X, W and H pointing at it. Key what is kept in it with viewKey(). putLayer copies
// it back pixel for pixel.
export function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H, VM);
  try {
    g.setTransform(VM[0], VM[1], VM[2], VM[3], VM[4], VM[5]);
    fn();
  } finally {
    back();
  }
}
export function putLayer(c) {
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(c, 0, 0);
  X.restore();
}

/* A still picture of a board dw × dh units, drawn at the current transform (a scale, no turn), cached in o: only the
   part of it on the canvas, in the canvas's own pixels, drawn again when key, the transform or that part changes.
   paint draws the board in its own units from (0, 0), with X pointing at the cache; bg fills the cache first (null:
   transparent). Returns the cache and where it goes on the canvas, in its pixels, for putBoard: c, its corner (x, y)
   and size (w, h); the whole board's corner, rounded to the pixel (ox, oy), and size (fw, fh). */
export function boardLayer(o, dw, dh, key, paint, bg = '#000') {
  const m = X.getTransform(),
    k = m.a,
    ky = m.d,
    c = X.canvas,
    ox = Math.round(m.e),
    oy = Math.round(m.f),
    fw = Math.max(1, Math.ceil(dw * k)),
    fh = Math.max(1, Math.ceil(dh * ky)),
    x0 = Math.max(0, ox),
    y0 = Math.max(0, oy),
    w = Math.max(0, Math.min(c.width, ox + fw) - x0),
    h = Math.max(0, Math.min(c.height, oy + fh) - y0),
    full = `${key}|${k.toFixed(4)},${ky.toFixed(4)}|${ox - x0},${oy - y0},${w},${h}`;
  if (o.key !== full || !o.c) {
    o.key = full;
    o.c = o.c || document.createElement('canvas');
    o.c.width = Math.max(1, w);
    o.c.height = Math.max(1, h);
    const g = o.c.getContext('2d', { alpha: !bg }),
      back = retarget(g, W, H);
    try {
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, o.c.width, o.c.height);
      }
      if (w && h) {
        g.setTransform(k, 0, 0, ky, ox - x0, oy - y0);
        paint();
      }
    } finally {
      back();
    }
  }
  return { c: o.c, x: x0, y: y0, w, h, ox, oy, fw, fh };
}
// copy a boardLayer onto the canvas pixel for pixel: the whole board, or its top rv (0–1) for a print-in
export function putBoard(L, rv = 1) {
  const h = Math.min(L.h, L.oy + Math.round(L.fh * rv) - L.y);
  if (h <= 0 || L.w <= 0) return;
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(L.c, 0, 0, L.w, h, L.x, L.y, L.w, h);
  X.restore();
}
