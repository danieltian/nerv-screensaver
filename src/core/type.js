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
