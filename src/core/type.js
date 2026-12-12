import { X } from './canvas.js';
import { clamp } from './util.js';
import { CEL } from './era.js';

/* ---------- type ---------- */
export const CJK = /[　-ヿ㐀-鿿＀-￯]/;
export const sz = s => Math.max(1, Math.round(s * 10) / 10);
export const FM = (s, w = 900) =>
  `${w} ${sz(s)}px "Noto Serif JP","Yu Mincho","YuMincho","Hiragino Mincho ProN","MS PMincho",serif`;
export const FC = (s, w = 600) =>
  CEL()
    ? `${clamp(w, 500, 700)} ${sz(s)}px "Archivo Narrow","Arial Narrow","Yu Gothic","Hiragino Sans",sans-serif`
    : `${w} ${sz(s)}px "Barlow Condensed","Arial Narrow","Yu Gothic","Hiragino Sans",sans-serif`;
export const FB = (s, w = 800) =>
  CEL()
    ? `${clamp(w, 700, 900)} ${sz(s)}px "Archivo","Arial Black","Helvetica Neue",Arial,sans-serif`
    : `700 ${sz(s)}px "Barlow Condensed","Arial Narrow",sans-serif`;
export const FT = s =>
  CEL()
    ? `600 ${sz(s)}px "Archivo Narrow","Arial Narrow","Yu Gothic",sans-serif`
    : `400 ${sz(s)}px "Share Tech Mono",Consolas,"Yu Gothic","Hiragino Sans",monospace`;
export const FV = s => (CEL() ? `400 ${sz(s * 1.3)}px "VT323","Courier New","Yu Gothic",monospace` : FT(s));
export const FX = (s, size, w = 600) => (CJK.test(s) ? FM(size, w >= 700 ? 900 : 700) : FC(size, w));
export const FF = (s, w = 700) => (CJK.test(s) ? z => FM(z, 900) : z => FB(z, w));
export function T(s, x, y, f, c, al = 'left', bl = 'alphabetic', sx = 1) {
  X.font = f;
  X.fillStyle = c;
  X.textAlign = al;
  X.textBaseline = bl;
  if (sx !== 1) {
    X.save();
    X.translate(x, y);
    X.scale(sx, 1);
    X.fillText(s, 0, 0);
    X.restore();
  } else X.fillText(s, x, y);
}
export function TS(s, x, y, f, c, lw, al = 'left', bl = 'alphabetic', sx = 1) {
  X.font = f;
  X.textAlign = al;
  X.textBaseline = bl;
  X.save();
  X.translate(x, y);
  X.scale(sx, 1);
  X.lineJoin = 'round';
  X.lineWidth = Math.max(0.5, lw);
  X.strokeStyle = c;
  X.strokeText(s, 0, 0);
  X.fillStyle = c;
  X.fillText(s, 0, 0);
  X.restore();
}
/* TI: T (or, with lw, TS) for large words that stay the same for many frames, drawn as a cached picture. Glyphs
   are cached by the GPU per size, and at 4K a board of big words at a dozen sizes overflows that cache, so every
   frame rasterises them all again (restraint's ending: 11 ms a frame). A picture is drawn once per string, font,
   colour and scale, and placed on whole device pixels (a shift of under half a pixel). Rotated or skewed
   transforms, and pictures over 4096 px, fall back to drawing the text. */
const TIC = new Map();
let tiBytes = 0;
// the font state for cache keys: document.fonts.status reads "loaded" for a moment before a web font starts
// downloading, so a picture cached then would keep the fallback face; every finished load bumps the generation
let fontGen = 0;
if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener('loadingdone', () => fontGen++);
export const fontKey = () => (typeof document !== 'undefined' && document.fonts ? document.fonts.status : '') + fontGen;
export function TI(s, x, y, f, c, al = 'left', bl = 'alphabetic', sx = 1, lw = 0) {
  const m = X.getTransform();
  if (m.b || m.c || m.a <= 0 || m.d <= 0 || !s)
    return lw ? TS(s, x, y, f, c, lw, al, bl, sx) : T(s, x, y, f, c, al, bl, sx);
  const k = m.a,
    ky = m.d,
    key = [s, f, c, sx, lw, k.toFixed(4), ky.toFixed(4), al, bl, fontKey()].join('|');
  let e = TIC.get(key);
  if (e) {
    TIC.delete(key);
    TIC.set(key, e);
  } else {
    X.font = f;
    X.textAlign = al;
    X.textBaseline = bl;
    const mt = X.measureText(s),
      p = Math.max(0.5, lw) + 2,
      l = mt.actualBoundingBoxLeft * sx + p,
      w = l + mt.actualBoundingBoxRight * sx + p,
      t = mt.actualBoundingBoxAscent + p,
      h = t + mt.actualBoundingBoxDescent + p,
      cw = Math.ceil(w * k),
      ch = Math.ceil(h * ky);
    // a word larger than half the canvas is set directly: a close-up (the view, core/canvas.js) can magnify a word
    // far past anything worth keeping as a picture
    if (cw > 4096 || ch > 4096 || cw < 1 || ch < 1 || cw * ch > X.canvas.width * X.canvas.height * 0.5)
      return lw ? TS(s, x, y, f, c, lw, al, bl, sx) : T(s, x, y, f, c, al, bl, sx);
    const cv = document.createElement('canvas'),
      g = cv.getContext('2d');
    cv.width = cw;
    cv.height = ch;
    g.setTransform(k, 0, 0, ky, 0, 0);
    g.translate(l, t);
    g.scale(sx, 1);
    g.font = f;
    g.textAlign = al;
    g.textBaseline = bl;
    g.fillStyle = g.strokeStyle = c;
    if (lw) {
      g.lineJoin = 'round';
      g.lineWidth = Math.max(0.5, lw);
      g.strokeText(s, 0, 0);
    }
    g.fillText(s, 0, 0);
    e = { cv, ox: l * k, oy: t * ky, b: cw * ch * 4 };
    TIC.set(key, e);
    tiBytes += e.b;
    for (const [q, v] of TIC) {
      if (tiBytes <= 48e6) break;
      TIC.delete(q);
      tiBytes -= v.b;
    }
  }
  const ax = m.a * x + m.e,
    ay = m.d * y + m.f;
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(e.cv, Math.round(ax - e.ox), Math.round(ay - e.oy));
  X.restore();
}
export const MW = (s, f) => {
  X.font = f;
  return X.measureText(s).width;
};
export function fit(s, ff, maxW, maxS, sx = 1) {
  const w = MW(s, ff(100)) * sx;
  return Math.max(4, Math.min(maxS, w > 0 ? (100 * maxW) / w : maxS));
}
export function clipT(s, mw, f) {
  X.font = f;
  if (X.measureText(s).width <= mw) return s;
  while (s.length > 1 && X.measureText(s + '…').width > mw) s = s.slice(0, -1);
  return s + '…';
}
