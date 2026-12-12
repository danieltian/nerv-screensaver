import { clamp } from './util.js';

export const cv = document.getElementById('cv');
// the 2D context every drawing helper and scene draws into; retarget() points it elsewhere for a moment
export let X = cv.getContext('2d');
export const gc = document.createElement('canvas'),
  G = gc.getContext('2d');
// DPR: canvas pixels per CSS pixel; DEV: the same for the screen (the CRT pass's own canvas), DPR unless sharp
export let W = 0,
  H = 0,
  DPR = 1,
  DEV = 1,
  TOPH = 40,
  BOTH = 26;
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// sharp: the free cam (ui/freecam.js) magnifies what it flies up to, so while it is on the canvas is drawn finer than
// the screen, up to the pixels a 4K screen draws anyway (the budget the frame-rate check holds) and 3× at most
let sharp = false;
export function setSharp(on) {
  if (sharp === !!on) return;
  sharp = !!on;
  resize(W || innerWidth, H || innerHeight);
}
export function resize(w = innerWidth, h = innerHeight) {
  W = w;
  H = h;
  DPR = Math.min(2, devicePixelRatio || 1);
  if (W * H * DPR * DPR > 8.3e6) DPR = Math.sqrt(8.3e6 / (W * H));
  DEV = DPR;
  if (sharp) DPR = Math.max(DPR, Math.min(3, Math.sqrt(8.3e6 / (W * H))));
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  gc.width = Math.max(1, Math.round(W / 4));
  gc.height = Math.max(1, Math.round(H / 4));
  TOPH = Math.round(clamp(H * 0.05, 30, 52));
  BOTH = Math.round(clamp(H * 0.032, 20, 30));
  setView(null);
}
/* The view: the part of the screen the canvas holds. Usually all of it, DPR canvas pixels to the CSS pixel. When a
   camera looks closely at part of the screen (render/crt.js glView: the free cam flown up to a readout, a portrait
   close-up) the canvas holds only that part, magnified to fill it, so what the camera sees is drawn at its own
   resolution, sharp however near it comes, instead of a few canvas pixels stretched across the frame.
   VZ: canvas pixels per CSS pixel; (VX, VY): the canvas's top-left corner in CSS pixels; VM: the root transform of
   the drawing target X (CSS px → its pixels), VZ·(p − (VX, VY)) for the screen's canvas. Anything that works in the
   canvas's own pixels starts from VM (root(), or X.getTransform()), never from DPR or cv.width / W. */
export let VZ = 1,
  VX = 0,
  VY = 0,
  VM = [1, 0, 0, 1, 0, 0];
// the view of the box [x0, y0, x1, y1] (CSS px), or of the whole screen (null): the box is widened to the canvas's
// shape about its middle and kept on the screen where it fits. The whole screen's root is the canvas spread over it,
// cv.width / W across and cv.height / H down (the canvas's size is rounded to the pixel, so the two can differ by a
// hair), as the scenes' own layers always drew it
export function setView(b) {
  let z = cv.width / W,
    x = 0,
    y = 0;
  if (b) {
    const a = cv.width / cv.height;
    let bw = Math.max(1e-3, b[2] - b[0]),
      bh = Math.max(1e-3, b[3] - b[1]);
    if (bw / bh < a) bw = bh * a;
    else bh = bw / a;
    x = (b[0] + b[2] - bw) / 2;
    y = (b[1] + b[3] - bh) / 2;
    x = bw < W ? clamp(x, 0, W - bw) : (W - bw) / 2;
    y = bh < H ? clamp(y, 0, H - bh) : (H - bh) / 2;
    z = cv.width / bw;
    if (z <= (cv.width / W) * 1.0001) [z, x, y] = [cv.width / W, 0, 0];
  }
  VZ = z;
  VX = x;
  VY = y;
  if (X.canvas === cv) VM = b && zoomed() ? [z, 0, 0, z, -x * z, -y * z] : [z, 0, 0, cv.height / H, 0, 0];
}
// the canvas holds part of the screen, not all of it
export const zoomed = () => VX !== 0 || VY !== 0 || VZ > (cv.width / W) * 1.0001;
// put the drawing target's root transform back (CSS px → its pixels)
export function root(g = X) {
  g.setTransform(VM[0], VM[1], VM[2], VM[3], VM[4], VM[5]);
}
// draw into another context of another size (the scene previews, a scene's offscreen layer): X, W and H point at ctx
// and w×h, and VM at m (by default ctx's canvas spread over w×h) until the returned function is called. Use it
// synchronously, between frames, and always put it back (try/finally).
export function retarget(ctx, w, h, m = null) {
  const p = [X, W, H, VM];
  X = ctx;
  W = w;
  H = h;
  VM = m || [ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0];
  return () => ([X, W, H, VM] = p);
}
