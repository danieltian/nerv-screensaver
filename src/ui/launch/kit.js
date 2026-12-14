/* The launch screens' shared pieces (src/ui/launch/<id>.js; the host is src/ui/standby.js).
   Each launch screen is one file whose draw(t, S) paints the whole screen on a stage (lstage) and marks where its
   controls are (hit): LAUNCH ('go') and the two checkboxes ('fx' 音響 SOUND, 'mus' 音楽 MUSIC, drawn by boxes()).
   The host lays transparent buttons over those places, so clicks, keyboard focus and screen readers work.
   Every screen keeps the epilepsy warning (JP, EN, FL: nothing flashes beside it), LAUNCH, the checkboxes and the
   fan-tribute note (N1, N2). The type is fixed whatever the era (the palette still follows it). */
import { H, RM, W, X } from '../../core/canvas.js';
import { A } from '../../core/era.js';
import { FR, SR } from '../../core/draw.js';
import { LS } from '../../core/storage.js';

export { A, FR, SR, RM, X };
export const RED = '#ff2436',
  JP = '癲癇警告',
  EN = 'EPILEPSY WARNING',
  FL = 'CONTAINS FLASHING LIGHTS AND STROBE EFFECTS',
  N1 = 'UNOFFICIAL FAN TRIBUTE · PLAYS “DECISIVE BATTLE” AND “SPENDING TIME IN PREPARATION”',
  N2 = 'ONCE RUNNING, THE 設定 OPTIONS TAB OPENS THE SETTINGS AND A CLICK CHANGES THE SCREEN';
// a touchscreen with no mouse (a phone or tablet): no key caps, "tap" for "click"
export const TOUCH = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
export const CTA = () => (TOUCH ? 'TAP TO START' : 'CLICK OR PRESS ENTER');
export const O = (a = 1) => A('a', a),
  WH = (a = 1) => A('w', a),
  GR = (a = 1) => A('g', a);

// the fixed faces (the console's own, preloaded by main.js): FB Archivo, FC Archivo Narrow, FM Noto Serif JP
const zs = s => Math.max(1, Math.round(s * 10) / 10);
export const FB = (s, w = 900) => `${w} ${zs(s)}px "Archivo","Arial Black","Helvetica Neue",Arial,sans-serif`,
  FC = (s, w = 700) => `${w} ${zs(s)}px "Archivo Narrow","Arial Narrow","Yu Gothic",sans-serif`,
  FM = (s, w = 900) =>
    `${w} ${zs(s)}px "Noto Serif JP","Yu Mincho","YuMincho","Hiragino Mincho ProN","MS PMincho",serif`;
export const fb = z => FB(z, 900),
  fc = z => FC(z, 700),
  fm = z => FM(z, 900);

/* The stage: the screen in units whose size depends on the shape, black, the transform set (X.restore() after).
   - landscape: short side 900 on a screen at least 16:10 (1600 × 900 at 16:9, wider on a wider screen); a squarer
     one is 1440 wide and taller (1440 × 1080 at 4:3, 1440 × 1440 square, up to 1440 × 1800 at 4:5);
   - portrait (taller than 4:5): 900 wide (900 × 1950 on a phone, 900 × 1200 on a 3:4 tablet).
   foot: CSS px kept clear at the bottom (the evaluation bar), left out of the stage. */
export function lstage(foot = 0) {
  FR(0, 0, W, H, '#000');
  const h2 = Math.max(1, H - foot),
    port = h2 / W > 1.25,
    s = port ? W / 900 : W / h2 >= 1.6 ? h2 / 900 : W / 1440;
  X.save();
  X.scale(s, s);
  return { w: W / s, h: h2 / s, port, s };
}

/* the controls: where each is (stage units, set by draw every frame), whether the pointer is over it, and the
   checkboxes' state (remembered between visits) */
export const HIT = {},
  BTN = {},
  AUDIO = { fx: LS.get('nerv-fx', '1') === '1', mus: LS.get('nerv-mus', '1') === '1' };
export function hit(n, x, y, w, h) {
  HIT[n] = [x, y, w, h];
}
// the pointer is on it, or the keyboard has moved to it (after a Tab: LAUNCH has the focus from the start, unmarked)
export const hov = n =>
  !!(BTN[n] && (BTN[n].matches(':hover') || (document.body.classList.contains('kbd') && BTN[n].matches(':focus'))));

// text with letter spacing (px) and a horizontal squeeze (sx)
export function tx(s, x, y, f, c, al = 'left', bl = 'alphabetic', sx = 1, ls = 0) {
  X.font = f;
  X.fillStyle = c;
  X.textAlign = al;
  X.textBaseline = bl;
  X.letterSpacing = ls + 'px';
  if (sx !== 1) {
    X.save();
    X.translate(x, y);
    X.scale(sx, 1);
    X.fillText(s, 0, 0);
    X.restore();
  } else X.fillText(s, x, y);
  X.letterSpacing = '0px';
}
export function wd(s, f, sx = 1, ls = 0) {
  X.font = f;
  X.letterSpacing = ls + 'px';
  const w = X.measureText(s).width;
  X.letterSpacing = '0px';
  return w * sx;
}
// the size, at most z, at which s fits mw (ls in em)
export const fitz = (s, ff, mw, z, sx = 1, ls = 0) => Math.min(z, (z * mw) / Math.max(1, wd(s, ff(z), sx, ls * z)));
export function pen(c, w) {
  X.strokeStyle = c;
  X.lineWidth = w;
  X.setLineDash([]);
}
export function ln(x1, y1, x2, y2) {
  X.beginPath();
  X.moveTo(x1, y1);
  X.lineTo(x2, y2);
  X.stroke();
}
// a key cap and what it does; returns the x after it (nothing on a touchscreen)
export function key(k, s, x, y, z, c) {
  if (TOUCH) return x;
  const f = FC(z, 700),
    kw = wd(k, f, 1, 1) + z * 0.9,
    kh = z * 1.6;
  SR(x + 0.75, y - kh / 2, kw - 1.5, kh, c, 1.5);
  tx(k, x + kw / 2, y + 1, f, c, 'center', 'middle', 1, 1);
  if (!s) return x + kw + z;
  tx(s, x + kw + z * 0.5, y + 1, f, c, 'left', 'middle', 1, 1);
  return x + kw + z * 0.5 + wd(s, f, 1, 1) + z * 1.4;
}
export const keyW = (k, s, z) =>
  TOUCH ? 0 : wd(k, FC(z, 700), 1, 1) + z * 0.9 + (s ? z * 0.5 + wd(s, FC(z, 700), 1, 1) + z * 1.4 : z);
// the fan note, two lines fitted to mw; returns the height used
export function note(x, y, mw, z, c, al = 'left') {
  const k = Math.min(fitz(N1, fc, mw, z, 1, 0.06), fitz(N2, fc, mw, z, 1, 0.06));
  tx(N1, x, y, FC(k, 600), c, al, 'alphabetic', 1, k * 0.06);
  tx(N2, x, y + k * 1.45, FC(k, 600), c, al, 'alphabetic', 1, k * 0.06);
  return k * 2.45;
}
// text turned a quarter: dir -1 reads upwards, 1 downwards
export function turn(s, x, y, f, c, ls = 0, dir = -1, sx = 1) {
  X.save();
  X.translate(x, y);
  X.rotate((dir * Math.PI) / 2);
  tx(s, 0, 0, f, c, 'center', 'middle', sx, ls);
  X.restore();
}
// the warning in one row: 癲癇警告 in an outlined red box, EPILEPSY WARNING, the flashing-lights line; returns its width
export function warnRow(x, y, z, draw = true, al = 'left') {
  const kf = FM(z * 1.1),
    kw = wd(JP, kf) + z * 0.8,
    kh = z * 1.55,
    ef = FB(z, 900),
    ew = wd(EN, ef, 1, z * 0.06),
    lf = FC(z * 0.72, 700),
    lw = wd(FL, lf, 1, z * 0.08),
    g = z * 0.8,
    tot = kw + g + ew + g + lw;
  if (!draw) return tot;
  const x0 = al === 'center' ? x - tot / 2 : al === 'right' ? x - tot : x;
  SR(x0 + 1, y - kh / 2, kw - 2, kh, RED, 2.5);
  tx(JP, x0 + kw / 2, y + z * 0.06, kf, RED, 'center', 'middle');
  tx(EN, x0 + kw + g, y + z * 0.05, ef, RED, 'left', 'middle', 1, z * 0.06);
  tx(FL, x0 + kw + g + ew + g, y + z * 0.05, lf, RED, 'left', 'middle', 1, z * 0.08);
  return tot;
}
// the warning stacked (portrait): 癲癇警告 black on a red block, EPILEPSY WARNING, the line in two; returns the height
export function warnStack(cx, y, z, mw, draw = true) {
  const kz = Math.min(z * 1.5, fitz(JP, fm, mw * 0.8, z * 1.5)),
    kf = FM(kz),
    kw = wd(JP, kf, 1, kz * 0.1) + kz * 0.8,
    kh = kz * 1.45,
    ez = fitz(EN, fb, mw, z, 1, 0.06),
    lz = z * 0.62,
    yy = y + kh + ez * 1.25 + lz * 1.7;
  if (!draw) return yy + lz * 1.3 - y;
  FR(cx - kw / 2, y, kw, kh, RED);
  tx(JP, cx + kz * 0.05, y + kh / 2 + kz * 0.05, kf, '#000', 'center', 'middle', 1, kz * 0.1);
  tx(EN, cx, y + kh + ez * 1.25, FB(ez, 900), RED, 'center', 'alphabetic', 1, ez * 0.06);
  tx('CONTAINS FLASHING LIGHTS', cx, yy, FC(lz, 700), RED, 'center', 'alphabetic', 1, lz * 0.1);
  tx('AND STROBE EFFECTS', cx, yy + lz * 1.3, FC(lz, 700), RED, 'center', 'alphabetic', 1, lz * 0.1);
  return yy + lz * 1.3 - y;
}

/* the two checkboxes, 音響 SOUND (the effects) and 音楽 MUSIC: a square, filled and ticked when on; the label, dimmed
   when off; the key (S, M) on a desktop. (x, y) is the anchor (al) of the first row's middle; dir 'row' or 'col'.
   o: { z, c, ink (the tick's colour), keys, dir, al, serif (Mincho labels), sx (their squeeze), measure (only size) }.
   Returns { w, h }. */
const AUD = [
  ['fx', '音響', 'SOUND', 'S'],
  ['mus', '音楽', 'MUSIC', 'M'],
];
// a checkbox's square, b across from (x, y): filled and ticked in ink when on, outlined when off
export function tick(on, x, y, b, c, ink) {
  if (!on) return SR(x + 1.5, y + 1.5, b - 3, b - 3, c, 3);
  FR(x, y, b, b, c);
  pen(ink, b * 0.16);
  X.lineJoin = 'miter';
  X.lineCap = 'butt';
  X.beginPath();
  X.moveTo(x + b * 0.2, y + b * 0.5);
  X.lineTo(x + b * 0.42, y + b * 0.72);
  X.lineTo(x + b * 0.8, y + b * 0.27);
  X.stroke();
}
export function boxes(x, y, o) {
  const { z, c, ink = '#000', dir = 'row', al = 'left', serif = false, sx = 1, measure = false } = o,
    keys = o.keys !== undefined ? o.keys && !TOUCH : !TOUCH,
    b = z * 1.3,
    kz = z * 0.7,
    jf = FM(z),
    ef = serif ? FM(z) : FB(z, 900),
    els = z * (serif ? 0.1 : 0.06),
    P = AUD.map(([, j, e, k]) => {
      const jw = wd(j, jf, sx),
        ew = wd(e, ef, sx, els),
        kw = keys ? z * 0.6 + wd(k, FC(kz, 700), 1, 1) + kz * 0.9 : 0;
      return { jw, ew, w: b + z * 0.55 + jw + z * 0.35 + ew + kw };
    }),
    g = z * 1.8,
    rg = b + z * 0.75,
    W2 = dir === 'row' ? P[0].w + g + P[1].w : Math.max(P[0].w, P[1].w),
    H2 = dir === 'row' ? b : b + rg;
  if (measure) return { w: W2, h: H2 };
  const x0 = al === 'center' ? x - W2 / 2 : al === 'right' ? x - W2 : x,
    pad = z * 0.45;
  P.forEach((p, i) => {
    const [n, j, e, k] = AUD[i],
      on = AUDIO[n],
      xi = dir === 'row' ? x0 + (i ? P[0].w + g : 0) : x0,
      yi = dir === 'row' ? y : y + i * rg;
    hit(n, xi - pad, yi - b / 2 - pad, p.w + pad * 2, b + pad * 2);
    if (hov(n)) SR(xi - pad * 0.6, yi - b / 2 - pad * 0.6, p.w + pad * 1.2, b + pad * 1.2, c, 1.5);
    tick(on, xi, yi - b / 2, b, c, ink);
    if (!on) X.globalAlpha = 0.55;
    let lx = xi + b + z * 0.55;
    tx(j, lx, yi + z * 0.04, jf, c, 'left', 'middle', sx);
    lx += p.jw + z * 0.35;
    tx(e, lx, yi + z * 0.05, ef, c, 'left', 'middle', sx, els);
    X.globalAlpha = 1;
    if (keys) key(k, '', lx + p.ew + z * 0.6, yi, kz, c);
  });
  return { w: W2, h: H2 };
}
export const boxesW = o => boxes(0, 0, { ...o, measure: true });
