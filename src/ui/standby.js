import { H, RM, W, X } from '../core/canvas.js';
import { A, E } from '../core/era.js';
import { TAU, flip, hash, quant } from '../core/util.js';

/* The launch screen (the owner's pick, "C, console", of nine mock-ups): the standby backdrop itself carries the
   epilepsy warning and the controls, with no dialog box. Drawn by the frame loop until LAUNCH, through the CRT pass
   like everything else:
   - a full-height hazard column at the left edge: 癲癇警告 set vertically, EPILEPSY WARNING reading upwards, and the
     line CONTAINS FLASHING LIGHTS AND STROBE EFFECTS;
   - beside it, a console in a black, outlined panel over the hex lattice (so it stands out, owner, 2026-12-11): a
     主電源 // MAIN START tag over a scale, the giant flat LAUNCH plate in corner brackets (its chevrons light in turn),
     START WITHOUT SOUND, the ENTER / ESC keys, the MAGI lamps and the fan-tribute note;
   - the radar ring as a gauge behind it, its sweep stepping on twos; a scan line stepping down the tube; a few
     lattice cells lit, re-picked twice a second; corner brackets and labels (unit, clock, STANDBY lamp, AWAITING
     OPERATOR). Nothing flashes.
   The two controls are real buttons (#bGo, #bQuiet in #boot), transparent and laid over their drawn plates each time
   the layout changes, so clicks, keyboard focus and screen readers work; a hovered button's plate is drawn inverted.
   Everything that never changes is drawn once into a layer per size, era and font state. */
const RED = '#ff2436',
  MIN = s => `900 ${s}px "Noto Serif JP","Yu Mincho","YuMincho","Hiragino Mincho ProN",serif`,
  ARC = (s, w = 900) => `${w} ${s}px "Archivo","Arial Black",sans-serif`,
  NAR = (s, w = 700) => `${w} ${s}px "Archivo Narrow","Arial Narrow",sans-serif`,
  NOTE =
    'Unofficial fan tribute. Plays “Decisive Battle” and “Spending Time In Preparation”. Once it is running, the 設定 OPTIONS tab on the right edge opens the settings and a click anywhere changes the screen.';

function tx(g, s, x, y, f, c, al = 'left', bl = 'middle', ls = 0) {
  g.font = f;
  g.fillStyle = c;
  g.textAlign = al;
  g.textBaseline = bl;
  g.letterSpacing = ls + 'px';
  g.fillText(s, x, y);
  g.letterSpacing = '0px';
}
function mw(g, s, f, ls = 0) {
  g.font = f;
  g.letterSpacing = ls + 'px';
  const w = g.measureText(s).width;
  g.letterSpacing = '0px';
  return w;
}
// text turned to read upwards
function up(g, s, x, y, f, c, ls = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(-Math.PI / 2);
  tx(g, s, 0, 0, f, c, 'center', 'middle', ls);
  g.restore();
}
function wrap(g, s, f, maxW) {
  const out = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const t = cur ? cur + ' ' + w : w;
    if (mw(g, t, f) > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
function hexPath(g, x, y, r) {
  g.beginPath();
  for (let k = 0; k < 6; k++) g.lineTo(x + r * Math.cos((k * Math.PI) / 3), y + r * Math.sin((k * Math.PI) / 3));
  g.closePath();
}

// a touchscreen with no mouse (a phone or tablet): no keyboard hints
const TOUCH = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
// the layout, in CSS px, for this size (recomputed with the still layer, when the size, era or fonts change)
let lay = null;
// the console's panel kept clear of the options tab (on a short screen it reaches down beside it) and inside the
// corner labels (on a short screen it moves up): laid out again, narrower or higher, until it fits
function layout(g) {
  let o = { cap: Infinity, lift: 0 },
    L;
  for (let n = 0; n < 3; n++) {
    L = layoutAt(g, o);
    const p = L.pan,
      gr = document.getElementById('gear')?.getBoundingClientRect(),
      cap =
        gr && gr.width && p.x + p.w > gr.left - 8 && p.y + p.h > gr.top - 8 && p.y < gr.bottom + 8
          ? Math.min(o.cap, gr.left - 8 - L.pad)
          : o.cap,
      lift = o.lift + Math.max(0, Math.min(p.y + p.h - L.labBot, p.y - L.labTop));
    if (cap === o.cap && lift === o.lift) break;
    o = { cap, lift };
  }
  return L;
}
function layoutAt(g, { cap, lift }) {
  // portrait (a phone held upright): the hazard column becomes a band across the top
  const m = Math.min(W, H),
    port = W < H,
    cw = port ? 0 : Math.round(Math.max(64, m * 0.22)),
    // the band: a row of 癲癇警告 and EPILEPSY WARNING, then the flashing-lights line, inside a margin
    bp = m * 0.03,
    b1 = Math.round(Math.max(44, W * 0.15)),
    b2 = Math.round(b1 * 0.46),
    bh = port ? Math.round(bp * 2 + b1 + bp * 0.6 + b2) : 0,
    l0 = port ? 0 : cw + 4, // the content's left edge
    T = port ? bh + 4 : 0, // and its top
    r = Math.max(14, m * 0.055),
    x1 = l0 + Math.max(16, m * 0.075),
    x9 = Math.min(W - Math.max(48, m * 0.09), cap),
    // the console is at most about one screen height wide, centred in the room beside the warning column: across the
    // whole of a 16:9 screen it was "very wide" (owner, 2026-12-12)
    pw = Math.max(120, Math.min(x9 - x1, Math.max(640, m))),
    x0 = x1 + Math.max(0, (x9 - x1 - pw) / 2),
    // the plate's content at scale 1, so it can shrink to fit a narrow screen
    need = 22 + mw(g, '起動', MIN(64)) + 18 + mw(g, 'LAUNCH', ARC(44), 1.3) + 30 + 3 * 22 + 8 + 18,
    k = Math.min((m * 0.26) / 116, pw / need),
    ph = 116 * k,
    ty = T + (H - T) * (port ? 0.32 : 0.3) - lift,
    py = ty + m * 0.016,
    wide = pw >= 640,
    qf = NAR(Math.max(12, Math.min(15, m * 0.019))),
    qw = Math.max(m * 0.27, mw(g, 'START WITHOUT SOUND', qf, 1.2) + 32),
    qh = Math.max(40, m * 0.056),
    qy = py + ph + m * 0.04,
    // the MAIN START tag's height, and the note under the controls
    th = Math.max(16, m * 0.034),
    nz = Math.max(11, Math.min(15, m * 0.019)),
    nf = NAR(nz, 500),
    lh = Math.max(14, m * 0.025),
    ny = qy + qh + (wide || TOUCH ? m * 0.03 : m * 0.03 + 40),
    notes = wrap(g, NOTE, nf, wide ? pw * 0.62 : pw),
    // the console's panel round all of it, in front of the lattice and the gauge
    pad = Math.max(20, m * 0.032),
    pan = { x: x0 - pad, y: ty - th - pad, w: pw + pad * 2 },
    // the corner labels' margin and size, and the room they leave between them
    cp = m * 0.035,
    fs = Math.max(10, m * 0.022);
  pan.h = ny + (notes.length - 1) * lh + nz * 1.25 + pad - pan.y;
  return {
    m,
    port,
    cw,
    bp,
    b1,
    b2,
    bh,
    l0,
    T,
    r,
    h3: Math.sqrt(3) * r,
    x0,
    pw,
    k,
    ph,
    ty,
    py,
    wide,
    qf,
    qw,
    qh,
    qy,
    th,
    nf,
    lh,
    ny,
    notes,
    pad,
    pan,
    cp,
    fs,
    labTop: T + cp + fs * 3.7 + 6,
    labBot: H - cp - fs * 2.1 - 6,
    gx: W - m * 0.3,
    gy: T + (H - T) * 0.36,
    gR: m * 0.25,
  };
}

// the still layer, redrawn whenever a batch of web fonts has arrived: the console's own faces come first (see
// src/main.js) while the scenes' keep loading, so the fonts' overall status alone would miss them
let still = null,
  stillKey = '',
  fontsIn = 0;
if (document.fonts) document.fonts.addEventListener('loadingdone', () => fontsIn++);
function stillLayer() {
  const c = X.canvas,
    key = [c.width, c.height, E.a, fontsIn, document.fonts ? document.fonts.status : ''].join('|');
  if (still && stillKey === key) return still;
  still = still || document.createElement('canvas');
  still.width = c.width;
  still.height = c.height;
  const g = still.getContext('2d'),
    s = c.width / W;
  g.setTransform(s, 0, 0, s, 0, 0);
  lay = layout(g);
  const { r, h3, gx, gy, gR, port } = lay,
    a = (al = 1) => A('a', al);
  // the lattice
  g.strokeStyle = a(0.32);
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 0; i * 1.5 * r < W + r; i++)
    for (let j = -1; j * h3 < H + h3; j++) {
      const x = i * 1.5 * r,
        y = j * h3 + (i % 2 ? h3 / 2 : 0);
      for (let n = 0; n <= 6; n++) {
        const q = (n * Math.PI) / 3,
          px = x + r * 0.94 * Math.cos(q),
          py = y + r * 0.94 * Math.sin(q);
        n ? g.lineTo(px, py) : g.moveTo(px, py);
      }
    }
  g.stroke();
  // the gauge ring (its sweep is drawn live)
  g.fillStyle = 'rgba(0,0,0,.6)';
  g.beginPath();
  g.arc(gx, gy, gR, 0, TAU);
  g.fill();
  g.strokeStyle = a(0.6);
  g.lineWidth = 2;
  for (const f of [1, 0.9]) {
    g.beginPath();
    g.arc(gx, gy, gR * f, 0, TAU);
    g.stroke();
  }
  g.beginPath();
  for (let i = 0; i < 120; i++) {
    const q = (i / 120) * TAU,
      l = i % 10 ? gR * 0.025 : gR * 0.06;
    g.moveTo(gx + Math.cos(q) * gR, gy + Math.sin(q) * gR);
    g.lineTo(gx + Math.cos(q) * (gR - l), gy + Math.sin(q) * (gR - l));
  }
  g.stroke();
  consolePanel(g, lay);
  if (port) hazardBand(g, lay);
  else hazardColumn(g, lay);
  stillText(g, lay);
  stillKey = key;
  place();
  return still;
}
// the epilepsy warning as a band across the top (portrait)
function hazardBand(g, { bp, b1, b2, bh }) {
  const a = (al = 1) => A('a', al);
  // its stripes move, so they are drawn live under this layer (hazardStripes); here the band is left clear
  g.clearRect(0, 0, W, bh);
  g.fillStyle = a();
  g.fillRect(0, bh, W, 4);
  g.strokeStyle = RED;
  g.lineWidth = 2.5;
  const box = (x, y, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(x, y, w, h);
    g.strokeRect(x, y, w, h);
  };
  // 癲癇警告, as large as the row allows
  const kf = MIN(Math.min(b1 * 0.62, ((W - 2 * bp) * 0.42) / 4.2)),
    kw = mw(g, '癲癇警告', kf) + b1 * 0.3,
    y1 = bp;
  box(bp, y1, kw, b1);
  tx(g, '癲癇警告', bp + kw / 2, y1 + b1 / 2 + 2, kf, RED, 'center', 'middle');
  // EPILEPSY WARNING, fitted to what is left of the row
  const ex = bp + kw + bp * 0.6,
    ew = W - bp - ex,
    ef = Math.min(b1 * 0.42, (ew * 0.86 * b1 * 0.42) / mw(g, 'EPILEPSY WARNING', ARC(b1 * 0.42), 2));
  box(ex, y1, ew, b1);
  tx(g, 'EPILEPSY WARNING', ex + ew / 2, y1 + b1 / 2 + 1, ARC(ef), RED, 'center', 'middle', 2);
  // the flashing-lights line across the band
  const y2 = y1 + b1 + bp * 0.6,
    fl = 'CONTAINS FLASHING LIGHTS AND STROBE EFFECTS',
    lw = W - 2 * bp,
    fit = (s, f, max, w, sp) => {
      // the largest size up to max whose line, letter spacing (sp × size) included, fits w
      let z = max;
      while (z > 6 && mw(g, s, f(z), z * sp) > w) z *= 0.95;
      return z;
    },
    ff = fit(fl, NAR, b2 * 0.56, lw * 0.92, 0.14);
  box(bp, y2, lw, b2);
  tx(g, fl, bp + lw / 2, y2 + b2 / 2 + 1, NAR(ff), RED, 'center', 'middle', ff * 0.14);
}
// the epilepsy warning as a column down the left (landscape)
function hazardColumn(g, { m, cw }) {
  const a = (al = 1) => A('a', al);
  // its stripes move, so they are drawn live under this layer (hazardStripes); here the column is left clear
  g.clearRect(0, 0, cw, H);
  g.fillStyle = a();
  g.fillRect(cw, 0, 4, H);
  const p = m * 0.03,
    k1 = cw * 0.44,
    k2 = cw * 0.26,
    x1 = p,
    x2 = cw - p - k2,
    ch = Math.min(k1 * 0.86, (H * 0.5) / 4.3),
    hk = ch * 4 + k1 * 0.3;
  g.fillStyle = '#000';
  g.fillRect(x1, p, k1, hk);
  g.strokeStyle = RED;
  g.lineWidth = 2.5;
  g.strokeRect(x1, p, k1, hk);
  [...'癲癇警告'].forEach((c2, n) =>
    tx(g, c2, x1 + k1 / 2, p + k1 * 0.15 + ch * (n + 0.5) + 2, MIN(Math.min(k1, ch) * 0.78), RED, 'center')
  );
  const y1 = p + hk + p * 0.6,
    h2 = H - p - y1;
  g.fillStyle = '#000';
  g.fillRect(x1, y1, k1, h2);
  g.strokeRect(x1, y1, k1, h2);
  const fz = Math.min(k1 * 0.5, (k1 * 0.5 * Math.max(20, h2 - 40)) / mw(g, 'EPILEPSY WARNING', ARC(k1 * 0.5), 2));
  up(g, 'EPILEPSY WARNING', x1 + k1 / 2 + 1, y1 + h2 / 2, ARC(fz), RED, 2);
  g.fillStyle = '#000';
  g.fillRect(x2, p, k2, H - 2 * p);
  g.lineWidth = 2;
  g.strokeRect(x2, p, k2, H - 2 * p);
  const fl = 'CONTAINS FLASHING LIGHTS AND STROBE EFFECTS',
    fd = Math.min(k2 * 0.46, (k2 * 0.46 * (H - 2 * p - 30)) / mw(g, fl, NAR(k2 * 0.46), 3.2));
  up(g, fl, x2 + k2 / 2 + 1, H / 2, NAR(fd), RED, 3.2);
}
// the MAIN START tag and its scale, and the note
function stillText(g, lay) {
  const { m, x0, pw, ty, th } = lay,
    a = (al = 1) => A('a', al);
  const tf = ARC(Math.max(10, m * 0.018), 800),
    tag = '主電源 // MAIN START',
    tw = mw(g, tag, tf, 1.5) + 20;
  g.fillStyle = a();
  g.fillRect(x0, ty - th, tw, th);
  tx(g, tag, x0 + 10, ty - th / 2 + 1, tf, '#000', 'left', 'middle', 1.5);
  g.strokeStyle = a(0.9);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x0 + tw + 10, ty - 1);
  g.lineTo(x0 + pw, ty - 1);
  const n = 40,
    sx = (x0 + pw - (x0 + tw + 10)) / n;
  for (let i = 0; i <= n; i++) {
    const x = x0 + tw + 10 + sx * i;
    g.moveTo(x, ty - 1);
    g.lineTo(x, ty - 1 - (i % 5 ? th * 0.3 : th * 0.62));
  }
  g.stroke();
  if (sx > 6)
    for (let i = 0; i <= n; i += 10)
      tx(
        g,
        String(i * 2.5).padStart(3, '0'),
        x0 + tw + 10 + sx * i + (i === n ? -5 : 5),
        ty - th * 0.85,
        NAR(Math.max(9, m * 0.017)),
        a(0.95),
        i === n ? 'right' : 'left',
        'middle',
        1
      );
  // the note
  const { nf, lh, ny } = lay;
  lay.notes.forEach((l, i) => tx(g, l, x0, ny + i * lh, nf, a(0.9), 'left', 'top'));
}
// the console's panel (owner, 2026-12-11: "put the Launch button back in a panel-like box so that it stands out from
// the background"): flat black over the lattice and the gauge, in an accent frame with a faint inner rule, set off
// by a flat offset block like a cel's drop shadow
function consolePanel(g, { m, pan: p }) {
  const a = (al = 1) => A('a', al),
    d = Math.round(Math.max(6, m * 0.012));
  g.fillStyle = a(0.2);
  g.fillRect(p.x + d, p.y + d, p.w, p.h);
  g.fillStyle = '#000';
  g.fillRect(p.x, p.y, p.w, p.h);
  g.strokeStyle = a();
  g.lineWidth = 2.5;
  g.strokeRect(p.x + 1.25, p.y + 1.25, p.w - 2.5, p.h - 2.5);
  g.strokeStyle = a(0.3);
  g.lineWidth = 1;
  g.strokeRect(p.x + 6.5, p.y + 6.5, p.w - 13, p.h - 13);
}
// everything but the console's panel, for what is drawn live behind it (the gauge's sweep, the scan line)
function behindPanel() {
  const p = lay.pan;
  X.save();
  X.beginPath();
  X.rect(0, 0, W, H);
  X.rect(p.x, p.y, p.w, p.h);
  X.clip('evenodd');
}

// the plate's caption: as large as 14 units allows, shrunk so it ends before the chevrons (at some widths it ran
// under them); worked out once per layout
const CAP = 'CLICK TO START · SOUND AND MUSIC ON';
let capKey = '',
  capZ = 0;
function capSize(x, end, k) {
  const key = [x, end, k, fontsIn].join('|');
  if (key !== capKey) {
    let z = 14 * k;
    while (z > 6 && mw(X, CAP, NAR(z), z * 0.06) > end - x) z *= 0.96;
    capKey = key;
    capZ = z;
  }
  return capZ;
}
// the hazard stripes, moving like a marquee (owner's requests): drawn live under the still layer, whose boxes and
// text cover them. They glide (no steps) half a stripe a second in the warning's reading direction: up the
// column, where EPILEPSY WARNING reads upwards, and left to right along the portrait band. They also fade
// slowly all the way out and back to full strength (a 4 s cycle). A steady drift and a slow fade, never a
// flicker, beside the epilepsy warning. With reduced motion they stand still at full strength.
// (A stripe is the band x + y = k … k + per/2: raising k moves it right, or equally down, so the column, moving
// up, lowers k.)
function hazardStripes(t, { port, cw, bh }) {
  const w = port ? W : cw,
    h = port ? bh : H,
    per = Math.max(20, port ? bh * 0.2 : cw * 0.14),
    run = (t * per * 0.5) % per,
    off = RM ? 0 : port ? run : per - run,
    fade = RM ? 1 : 0.5 + 0.5 * Math.cos((t * Math.PI * 2) / 4);
  X.fillStyle = '#000';
  X.fillRect(0, 0, w, h);
  X.save();
  X.beginPath();
  X.rect(0, 0, w, h);
  X.clip();
  X.fillStyle = RED;
  X.globalAlpha = fade;
  for (let k = -h - per + off; k < w + h; k += per) {
    X.beginPath();
    X.moveTo(k, 0);
    X.lineTo(k + per / 2, 0);
    X.lineTo(k + per / 2 - h, h);
    X.lineTo(k - h, h);
    X.closePath();
    X.fill();
  }
  X.globalAlpha = 1;
  X.restore();
}

// lay the transparent buttons over their drawn plates
function place() {
  const go = document.getElementById('bGo'),
    q = document.getElementById('bQuiet');
  if (!go || !q || !lay) return;
  Object.assign(go.style, { left: lay.x0 + 'px', top: lay.py + 'px', width: lay.pw + 'px', height: lay.ph + 'px' });
  Object.assign(q.style, { left: lay.x0 + 'px', top: lay.qy + 'px', width: lay.qw + 'px', height: lay.qh + 'px' });
}

function chev(x, y, w, h, col, al) {
  X.globalAlpha = al;
  X.fillStyle = col;
  X.beginPath();
  X.moveTo(x, y);
  X.lineTo(x + w * 0.55, y);
  X.lineTo(x + w, y + h / 2);
  X.lineTo(x + w * 0.55, y + h);
  X.lineTo(x, y + h);
  X.lineTo(x + w * 0.45, y + h / 2);
  X.closePath();
  X.fill();
  X.globalAlpha = 1;
}

export function drawStandby(t) {
  const layer = stillLayer(),
    { m, r, h3, x0, pw, k, ph, py, wide, qf, qw, qh, qy, gx, gy, gR, l0, T } = lay,
    a = (al = 1) => A('a', al),
    go = document.getElementById('bGo'),
    qb = document.getElementById('bQuiet'),
    hov = !!(go && go.matches(':hover')),
    qhov = !!(qb && qb.matches(':hover'));
  X.fillStyle = '#000';
  X.fillRect(0, 0, W, H);
  // a few cells lit, two drawings a second (not under the column)
  const sl = Math.floor(t * 2),
    cols = Math.ceil(W / (1.5 * r)) + 1,
    rows = Math.ceil(H / h3) + 1;
  X.fillStyle = a(0.24);
  for (let n = 0, lit = 0; n < 27 && lit < 9; n++) {
    const i = Math.floor(hash(sl * 3.1 + n * 7.7) * cols),
      j = Math.floor(hash(sl * 5.3 + n * 2.9) * rows),
      x = i * 1.5 * r,
      y = j * h3 + (i % 2 ? h3 / 2 : 0);
    if (x < l0 + r || y < T + r) continue;
    hexPath(X, x, y, r * 0.9);
    X.fill();
    lit++;
  }
  hazardStripes(t, lay);
  X.drawImage(layer, 0, 0, W, H);
  // behind the console's panel: the gauge's sweep, on twos
  behindPanel();
  const sw = quant(t, 12) * 0.9;
  X.strokeStyle = a(0.95);
  X.lineWidth = 4;
  X.beginPath();
  X.arc(gx, gy, gR * 0.95, sw, sw + 0.35);
  X.stroke();
  // and the scan line, stepping down once every 6 s
  const sy = T + ((quant(t, 12) / 6) % 1) * (H - T),
    sh = Math.min(H * 0.05, sy - T);
  X.fillStyle = a(0.1);
  X.fillRect(l0, sy - sh, W, sh);
  X.fillStyle = a(0.7);
  X.fillRect(l0, sy, W, Math.max(1.5, H * 0.004));
  X.restore();
  // the LAUNCH plate: flat accent, inverted on hover; the chevrons light in turn, four steps a second
  const fg = hov ? a() : '#000';
  X.fillStyle = hov ? '#000' : a(0.86);
  X.fillRect(x0, py, pw, ph);
  if (hov) {
    X.strokeStyle = a();
    X.lineWidth = Math.max(3, 3 * k);
    X.strokeRect(x0 + X.lineWidth / 2, py + X.lineWidth / 2, pw - X.lineWidth, ph - X.lineWidth);
  }
  const cy = py + ph / 2,
    pl = 22 * k;
  tx(X, '起動', x0 + pl, cy + 3 * k, MIN(64 * k), fg);
  const lx = x0 + pl + mw(X, '起動', MIN(64 * k)) + 18 * k,
    cwd = 22 * k,
    chh = 40 * k,
    cg = 4 * k,
    c0 = x0 + pw - 18 * k - 3 * cwd - 2 * cg,
    st = RM ? -1 : Math.floor(t * 4) % 3,
    cs = capSize(lx, c0 - 14 * k, k);
  tx(X, 'LAUNCH', lx, cy + 3 * k, ARC(44 * k), fg, 'left', 'alphabetic', 1.3 * k);
  tx(X, CAP, lx, cy + 12 * k, NAR(cs), fg, 'left', 'top', cs * 0.06);
  for (let i = 0; i < 3; i++)
    chev(c0 + i * (cwd + cg), cy - chh / 2, cwd, chh, fg, st < 0 ? 1 : [1, 0.55, 0.25][(st - i + 3) % 3]);
  // its socket's corner brackets
  X.strokeStyle = a();
  X.lineWidth = 3;
  const o = 8,
    b = 18;
  for (const [px, pyy, dx, dy] of [
    [x0 - o, py - o, 1, 1],
    [x0 + pw + o, py - o, -1, 1],
    [x0 - o, py + ph + o, 1, -1],
    [x0 + pw + o, py + ph + o, -1, -1],
  ]) {
    X.beginPath();
    X.moveTo(px + dx * b, pyy);
    X.lineTo(px, pyy);
    X.lineTo(px, pyy + dy * b);
    X.stroke();
  }
  // START WITHOUT SOUND, filled on hover
  X.fillStyle = qhov ? a() : '#000';
  X.fillRect(x0, qy, qw, qh);
  X.strokeStyle = a();
  X.lineWidth = 2;
  X.strokeRect(x0 + 1, qy + 1, qw - 2, qh - 2);
  tx(X, 'START WITHOUT SOUND', x0 + qw / 2, qy + qh / 2 + 1, qf, qhov ? '#000' : a(), 'center', 'middle', 1.2);
  // the keys: beside it on a wide screen, under it on a narrow one, and not on a touchscreen
  const hf = NAR(Math.max(11, Math.min(13.5, m * 0.018))),
    hy = wide ? qy + qh / 2 : qy + qh + 22;
  let hx = wide ? x0 + qw + m * 0.03 : x0;
  for (const [key, s] of TOUCH
    ? []
    : [
        ['ENTER', 'LAUNCH'],
        ['ESC', 'SILENT'],
      ]) {
    const kw = mw(X, key, hf, 1) + 12;
    X.strokeStyle = a();
    X.lineWidth = 1.5;
    X.strokeRect(hx + 0.75, hy - 11, kw - 1.5, 22);
    tx(X, key, hx + 6, hy + 1, hf, a(), 'left', 'middle', 1);
    hx += kw + 8;
    tx(X, s, hx, hy + 1, hf, a(), 'left', 'middle', 1);
    hx += mw(X, s, hf, 1) + 22;
  }
  // the MAGI lamps, at the right on a wide screen, if the keys leave room for them
  const names = ['MELCHIOR·1', 'BALTHASAR·2', 'CASPER·3'],
    lw = 112,
    lh = 24,
    m0 = x0 + pw - (names.length * lw + (names.length - 1) * 8);
  if (wide && hx - 22 + 16 <= m0) {
    let mx = m0;
    for (const nm of names) {
      X.strokeStyle = A('g');
      X.lineWidth = 1.5;
      X.strokeRect(mx + 0.75, qy + (qh - lh) / 2 + 0.75, lw - 1.5, lh - 1.5);
      tx(X, nm, mx + lw / 2, qy + qh / 2 + 1, NAR(12), A('g'), 'center', 'middle', 1.2);
      mx += lw + 8;
    }
  }
  // corner brackets and labels, the left ones beside the column, the top ones under the band
  const { cp: p, fs, pan } = lay,
    bl = m * 0.06;
  X.strokeStyle = a();
  X.lineWidth = 3;
  for (const [x1, y1, dx, dy] of [
    [l0 + p, T + p, 1, 1],
    [W - p, T + p, -1, 1],
    [l0 + p, H - p, 1, -1],
    [W - p, H - p, -1, -1],
  ]) {
    X.beginPath();
    X.moveTo(x1 + dx * bl, y1);
    X.lineTo(x1, y1);
    X.lineTo(x1, y1 + dy * bl);
    X.stroke();
  }
  const ix = p + fs * 0.8,
    iy = p + fs * 0.6,
    it = T + iy;
  tx(X, '特務機関ネルフ', l0 + ix, it + fs, MIN(fs * 1.4), a());
  tx(X, 'NERV // MAGI SYSTEM', l0 + ix, it + fs * 2.6, ARC(fs * 0.8, 800), a());
  const d = new Date(),
    hms = [d.getHours(), d.getMinutes(), d.getSeconds()].map(v => String(v).padStart(2, '0')).join(':');
  tx(X, hms, W - ix, it + fs, NAR(fs * 1.5, 600), a(), 'right');
  tx(X, 'LOCAL TIME // 現地時刻', W - ix, it + fs * 2.6, ARC(fs * 0.75, 800), a(), 'right');
  // the bottom ones only where the console's panel leaves room for them (a very short screen)
  if (pan.y + pan.h > lay.labBot) return;
  const by = H - iy - fs * 0.8;
  X.fillStyle = A('g', flip(t, 1) ? 1 : 0.25);
  X.fillRect(l0 + ix, by - fs * 0.45, fs * 0.9, fs * 0.9);
  tx(X, '待機中', l0 + ix + fs * 1.5, by, MIN(fs * 1.2), A('g'));
  tx(X, 'STANDBY', l0 + ix + fs * 5.4, by, ARC(fs * 0.9, 800), A('g'));
  if (W - l0 > 700) tx(X, 'AWAITING OPERATOR // 操作待ち', W - ix - 44, by, ARC(fs * 0.85, 800), a(), 'right');
}
