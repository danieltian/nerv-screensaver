import { clamp } from './util.js';

export const cv = document.getElementById('cv'),
  X = cv.getContext('2d');
export const gc = document.createElement('canvas'),
  G = gc.getContext('2d');
export let W = 0,
  H = 0,
  DPR = 1,
  TOPH = 40,
  BOTH = 26;
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function resize(w = innerWidth, h = innerHeight) {
  W = w;
  H = h;
  DPR = Math.min(2, devicePixelRatio || 1);
  if (W * H * DPR * DPR > 8.3e6) DPR = Math.sqrt(8.3e6 / (W * H));
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  gc.width = Math.max(1, Math.round(W / 4));
  gc.height = Math.max(1, Math.round(H / 4));
  TOPH = Math.round(clamp(H * 0.05, 30, 52));
  BOTH = Math.round(clamp(H * 0.032, 20, 30));
}
