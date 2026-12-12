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
}
// draw into another context of another size (the scene previews): X, W and H point at ctx and w×h until the returned
// function is called. Use it synchronously, between frames, and always put it back (try/finally).
export function retarget(ctx, w, h) {
  const p = [X, W, H];
  X = ctx;
  W = w;
  H = h;
  return () => ([X, W, H] = p);
}
