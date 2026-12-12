import { H, VM, W, X } from './canvas.js';
import { clamp, fbm, hash, n1, quant } from './util.js';
import { A, CC } from './era.js';
import { CJK, FB, FF, FX, MW, T, TI, TS, fit } from './type.js';

/* ---------- drawing primitives ---------- */
export function L(x1, y1, x2, y2) {
  X.beginPath();
  X.moveTo(x1, y1);
  X.lineTo(x2, y2);
  X.stroke();
}
export function SR(x, y, w, h, c, lw = 1) {
  X.strokeStyle = c;
  X.lineWidth = lw;
  X.strokeRect(x, y, w, h);
}
export function FR(x, y, w, h, c) {
  X.fillStyle = c;
  X.fillRect(x, y, w, h);
}
export function hexP(cx, cy, r, flat = true) {
  X.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + (flat ? 0 : Math.PI / 6);
    const px = cx + r * Math.cos(a),
      py = cy + r * Math.sin(a);
    i ? X.lineTo(px, py) : X.moveTo(px, py);
  }
  X.closePath();
}
export function chamf(x, y, w, h, c) {
  X.beginPath();
  X.moveTo(x + c, y);
  X.lineTo(x + w - c, y);
  X.lineTo(x + w, y + c);
  X.lineTo(x + w, y + h - c);
  X.lineTo(x + w - c, y + h);
  X.lineTo(x + c, y + h);
  X.lineTo(x, y + h - c);
  X.lineTo(x, y + c);
  X.closePath();
}
export function stripes(x, y, w, h, c, s, off = 0) {
  X.save();
  X.beginPath();
  X.rect(x, y, w, h);
  X.clip();
  X.fillStyle = c;
  const p = s * 2,
    o = ((off % p) + p) % p;
  for (let i = -h - p + o; i < w + h; i += p) {
    X.beginPath();
    X.moveTo(x + i, y + h);
    X.lineTo(x + i + s, y + h);
    X.lineTo(x + i + s + h, y);
    X.lineTo(x + i + h, y);
    X.closePath();
    X.fill();
  }
  X.restore();
}
// a strip of sideways chevrons: dir 1 draws ">" and -1 draws "<"; a growing off moves them the way they point
export function chevrons(x, y, w, h, c, off, dir = 1) {
  X.save();
  X.beginPath();
  X.rect(x, y, w, h);
  X.clip();
  X.fillStyle = c;
  const s = h * 0.9,
    st = s * 1.05,
    o = (((off * dir) % st) + st) % st,
    t = y + h * 0.05,
    b = y + h * 0.95,
    m = y + h / 2;
  for (let px = x - st * 2 + o; px < x + w + st; px += st) {
    X.beginPath();
    if (dir > 0) {
      X.moveTo(px, t);
      X.lineTo(px + s * 0.45, t);
      X.lineTo(px + s * 0.9, m);
      X.lineTo(px + s * 0.45, b);
      X.lineTo(px, b);
      X.lineTo(px + s * 0.45, m);
    } else {
      X.moveTo(px + s * 0.9, t);
      X.lineTo(px + s * 0.45, t);
      X.lineTo(px, m);
      X.lineTo(px + s * 0.45, b);
      X.lineTo(px + s * 0.9, b);
      X.lineTo(px + s * 0.45, m);
    }
    X.closePath();
    X.fill();
  }
  X.restore();
}
export function grid(x, y, w, h, nx, ny, c) {
  nx = Math.max(1, nx);
  ny = Math.max(1, ny);
  X.strokeStyle = c;
  X.lineWidth = 1;
  X.beginPath();
  for (let i = 0; i <= nx; i++) {
    const px = Math.round(x + (w * i) / nx) + 0.5;
    X.moveTo(px, y);
    X.lineTo(px, y + h);
  }
  for (let j = 0; j <= ny; j++) {
    const py = Math.round(y + (h * j) / ny) + 0.5;
    X.moveTo(x, py);
    X.lineTo(x + w, py);
  }
  X.stroke();
}
export function brackets(x, y, w, h, s, c, lw = 1.5) {
  X.strokeStyle = c;
  X.lineWidth = lw;
  X.beginPath();
  X.moveTo(x, y + s);
  X.lineTo(x, y);
  X.lineTo(x + s, y);
  X.moveTo(x + w - s, y);
  X.lineTo(x + w, y);
  X.lineTo(x + w, y + s);
  X.moveTo(x + w, y + h - s);
  X.lineTo(x + w, y + h);
  X.lineTo(x + w - s, y + h);
  X.moveTo(x + s, y + h);
  X.lineTo(x, y + h);
  X.lineTo(x, y + h - s);
  X.stroke();
}
export const blink = (t, hz = 2, duty = 0.5) => (((t * hz) % 1) + 1) % 1 < duty;
// anime-style label box: outlined (or filled) rectangle around heavy condensed caps
export function lbox(s, x, y, fs, k = 'a', fill = false, al = 'left', bg = 'rgba(0,0,0,.6)') {
  const c = CC(k),
    f = FX(s, fs, 700),
    tw = MW(s, f),
    p = fs * 0.45,
    w = tw + p * 2,
    h = fs * 1.45,
    bx = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  if (fill) FR(bx, y, w, h, c);
  else {
    if (bg) FR(bx, y, w, h, bg);
    SR(bx + 1, y + 1, w - 2, h - 2, c, Math.max(1.5, fs * 0.1));
  }
  T(s, bx + p, y + h / 2 + fs * 0.05, f, fill ? '#000' : c, 'left', 'middle');
  return w;
}
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function segShape(cx, cy, l, t, v) {
  X.beginPath();
  if (!v) {
    X.moveTo(cx - l / 2, cy);
    X.lineTo(cx - l / 2 + t / 2, cy - t / 2);
    X.lineTo(cx + l / 2 - t / 2, cy - t / 2);
    X.lineTo(cx + l / 2, cy);
    X.lineTo(cx + l / 2 - t / 2, cy + t / 2);
    X.lineTo(cx - l / 2 + t / 2, cy + t / 2);
  } else {
    X.moveTo(cx, cy - l / 2);
    X.lineTo(cx + t / 2, cy - l / 2 + t / 2);
    X.lineTo(cx + t / 2, cy + l / 2 - t / 2);
    X.lineTo(cx, cy + l / 2);
    X.lineTo(cx - t / 2, cy + l / 2 - t / 2);
    X.lineTo(cx - t / 2, cy - l / 2 + t / 2);
  }
  X.closePath();
  X.fill();
}
function digit(d, x, y, w, h, on, off) {
  const m = SEG[d] || 0,
    t = w * 0.19,
    g = t * 0.14;
  X.save();
  X.translate(x + h * 0.1, y);
  X.transform(1, 0, -0.1, 1, 0, 0);
  const lh = w - t - g * 2,
    lv = h / 2 - t / 2 - g * 2;
  [
    [w / 2, t / 2, 1],
    [w / 2, h / 2, 64],
    [w / 2, h - t / 2, 8],
  ].forEach(q => {
    X.fillStyle = m & q[2] ? on : off;
    segShape(q[0], q[1], lh, t, false);
  });
  [
    [w - t / 2, h / 4 + t / 4, 2],
    [w - t / 2, (h * 3) / 4 - t / 4, 4],
    [t / 2, (h * 3) / 4 - t / 4, 16],
    [t / 2, h / 4 + t / 4, 32],
  ].forEach(q => {
    X.fillStyle = m & q[2] ? on : off;
    segShape(q[0], q[1], lv, t, true);
  });
  X.restore();
}
export function seven(s, x, y, h, on, off, al = 'left') {
  const dw = h * 0.52,
    sp = h * 0.14,
    cw = h * 0.3;
  let tw = -sp;
  for (const ch of s) tw += (ch === ':' ? cw : dw) + sp;
  let px = al === 'center' ? x - tw / 2 : al === 'right' ? x - tw : x;
  for (const ch of s) {
    if (ch === ':') {
      const q = h * 0.1;
      X.fillStyle = on;
      X.fillRect(px + cw / 2 - q / 2 + h * 0.02, y + h * 0.28, q, q);
      X.fillRect(px + cw / 2 - q / 2 - h * 0.02, y + h * 0.66, q, q);
      px += cw + sp;
    } else {
      digit(+ch, px, y, dw, h, on, off);
      px += dw + sp;
    }
  }
  return tw;
}

/* --- widgets drawn after the 1995 TV monitors: flat colour fields, chunky shapes, giant words --- */
export function drawBlob(x, y, w, h, t, sd, cs) {
  const cols = Math.ceil(w / cs),
    rows = Math.ceil(h / cs),
    cx = x + w / 2,
    cy = y + h / 2,
    R0 = Math.min(w, h) * 0.46;
  X.save();
  X.beginPath();
  X.rect(x, y, w, h);
  X.clip();
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const px = x + i * cs,
        py = y + j * cs,
        dx = (px - cx) / (R0 * 1.3),
        dy = (py - cy) / (R0 * 0.9),
        d = Math.hypot(dx, dy);
      if (d > 1.3) continue;
      const v = fbm(((i * cs) / R0) * 2.2 + sd + t * 0.2, ((j * cs) / R0) * 2.2 - t * 0.15) * 0.9 + (1 - d) * 1.25;
      if (v > 0.5) {
        X.fillStyle = v > 1.15 ? '#1e0000' : v > 0.85 ? '#560400' : '#8a1200';
        X.fillRect(px, py, cs - 1, cs - 1);
      }
    }
  const yc = '#ffe14a';
  X.strokeStyle = yc;
  X.lineWidth = Math.max(2, cs * 0.35);
  const s = cs * 2.4;
  for (const a of [0.18, 0.5, 0.82])
    for (const b of [0.2, 0.5, 0.8]) {
      const x0 = x + w * a,
        y0 = y + h * b;
      L(x0 - s, y0, x0 + s, y0);
      L(x0, y0 - s, x0, y0 + s);
    }
  X.restore();
}
export function banner(lt, word, sub, k, t0) {
  const bh = Math.min(H * 0.3, W * 0.22),
    by = H / 2 - bh / 2,
    // the word lands in two steps on twos (three sizes in all): a size per frame made every frame of the entrance
    // rasterise its giant glyphs afresh (up to 15 ms a frame on a phone)
    pop = clamp(quant(lt - t0, 12) * 6, 0, 1);
  FR(0, by, W, bh, 'rgba(0,0,0,.92)');
  FR(0, by, W, 4, A(k));
  FR(0, by + bh - 4, W, 4, A(k));
  const ff = FF(word, 900),
    fs = fit(word, ff, W * 0.8, bh * 0.6, 0.9) * (1.25 - 0.25 * pop);
  if (CJK.test(word)) TI(word, W / 2, by + bh * 0.45, ff(fs), A(k), 'center', 'middle', 0.9, fs * 0.02);
  else TI(word, W / 2, by + bh * 0.45, ff(fs), A(k), 'center', 'middle', 0.9);
  TI(
    sub,
    W / 2,
    by + bh * 0.85,
    FX(sub, Math.min(bh * 0.1, fit(sub, FF(sub), W * 0.9, 99)), 700),
    A(k, 0.95),
    'center',
    'middle'
  );
}
export function ruler(x, y, len, vert, n, c, lab, fs, major = 5) {
  X.strokeStyle = c;
  X.lineWidth = 1.5;
  X.beginPath();
  if (vert) {
    X.moveTo(x, y);
    X.lineTo(x, y + len);
  } else {
    X.moveTo(x, y);
    X.lineTo(x + len, y);
  }
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * len,
      tl = i % major ? 5 : 11;
    if (vert) {
      X.moveTo(x, y + q);
      X.lineTo(x + tl, y + q);
    } else {
      X.moveTo(x + q, y);
      X.lineTo(x + q, y - tl);
    }
  }
  X.stroke();
  if (lab)
    for (let i = 0; i <= n; i += major) {
      const q = (i / n) * len,
        s = lab(i / major);
      if (s == null) continue;
      if (vert) T(s, x - 5, y + q, FB(fs, 800), c, 'right', 'middle');
      else T(s, x + q, y + fs * 0.95, FB(fs, 800), c, 'center', 'middle');
    }
}
// stacked callout box, as the anime letters its two- and three-line labels: lines = [[text, scale], ...]
export function mbox(lines, x, y, fs, k, al = 'left', fill = false) {
  const c = CC(k),
    zs = lines.map(s => fs * (s[1] || 1)),
    fo = lines.map((s, i) => FX(s[0], zs[i], 700)),
    w = Math.max(...lines.map((s, i) => MW(s[0], fo[i]))) + fs * 1.1,
    h = zs.reduce((a, b) => a + b * 1.18, 0) + fs * 0.55,
    bx = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  FR(bx, y, w, h, fill ? c : 'rgba(0,0,0,.72)');
  if (!fill) SR(bx + 1.5, y + 1.5, w - 3, h - 3, c, Math.max(2, fs * 0.12));
  let yy = y + fs * 0.3;
  lines.forEach((s, i) => {
    T(s[0], bx + fs * 0.55, yy + zs[i] * 0.62, fo[i], fill ? '#000' : c, 'left', 'middle');
    yy += zs[i] * 1.18;
  });
  return [w, h];
}
export function scribble(seed, cx, cy, sx, sy, col, lw, n) {
  const a = hash(seed * 1.31) * 9,
    b = hash(seed * 2.17) * 9,
    f1 = 1.3 + hash(seed * 3.7) * 1.1,
    f2 = 0.45 + hash(seed * 5.1) * 0.6,
    f3 = 0.8 + hash(seed * 6.3) * 0.8,
    f4 = 0.3 + hash(seed * 7.9) * 0.3;
  X.strokeStyle = col;
  X.lineWidth = lw;
  X.beginPath();
  for (let i = 0; i < n; i++) {
    const q = i * 0.05,
      px = Math.sin(q * f1 + a) * 0.48 + Math.sin(q * f2 + b) * 0.3 + n1(q * 0.55 + a) * 0.3 + n1(q * 2.3 + b) * 0.16,
      py = Math.sin(q * f3 + b) * 0.43 + Math.cos(q * f4 + a) * 0.28 + n1(q * 0.4 + b) * 0.34 + n1(q * 2.7 + a) * 0.16;
    i ? X.lineTo(cx + px * sx, cy + py * sy) : X.moveTo(cx + px * sx, cy + py * sy);
  }
  X.stroke();
}

/* --- more screens from the reference frames --- */
// draw in a fixed 1600×900 design space, letterboxed to the canvas
export function DS() {
  const s = Math.min(W / 1600, H / 900);
  X.save();
  X.translate((W - 1600 * s) / 2, (H - 900 * s) / 2);
  X.scale(s, s);
  return s;
}

/* ---------- the CRT flicker on a scene ----------
   The tube's own unsteadiness, drawn over a finished frame (call it last in draw): every field (1/60 s) the picture
   dims by 0–5 %, now and then a field dips 12 %, and a soft darker bar rolls UP the screen about every 3.5 s.
   Every few seconds the picture tears for a field or two: a few horizontal slices jump sideways (first only on
   intruder; the owner asked for it on every flickering screen, in place of a sideways bend that was tried).
   glitch: false turns the tears off. Everything is keyed to time, so a frozen frame (?freeze=1) shows the same
   thing every time. k scales the depth. */
export function crtFlicker(lt, { glitch = true, k = 1 } = {}) {
  const fd = Math.floor(lt * 60),
    dim = (hash(fd * 0.37 + 5) < 0.04 ? 0.12 : 0.05 * hash(fd)) * k;
  FR(0, 0, W, H, `rgba(0,0,0,${dim.toFixed(3)})`);
  // the bar: 16 % of the height, darkest in the middle, entering at the bottom and leaving at the top
  const bh = H * 0.16,
    by = (1.1 - ((lt * 0.32) % 1.4)) * H,
    g = X.createLinearGradient(0, by, 0, by + bh);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.5, `rgba(0,0,0,${(0.22 * k).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  FR(0, by, W, bh, g);
  if (!glitch) return;
  // a glitch window opens in about one 4 s slot in two, somewhere in the slot, for 2–3 fields
  const slot = Math.floor(lt / 4),
    at = slot * 4 + 0.5 + hash(slot * 3.1) * 3,
    f0 = Math.floor(at * 60);
  if (hash(slot * 7.7 + 1) > 0.55 || fd < f0 || fd > f0 + 1 + (hash(slot) < 0.5 ? 1 : 0)) return;
  // the slices in the canvas's own pixels, through the root transform (the canvas may hold only part of the screen)
  const c = snap(),
    [sx, , , sy, ox, oy] = VM,
    n = 2 + Math.floor(hash(fd * 1.3) * 3);
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < n; i++) {
    const y = hash(fd * 2.9 + i) * H * 0.92,
      h = H * (0.012 + hash(fd * 4.1 + i) * 0.05),
      dx = (hash(fd * 5.3 + i) - 0.5) * W * 0.09;
    X.drawImage(c, 0, y * sy + oy, c.width, h * sy, dx * sx, y * sy + oy, c.width, h * sy);
  }
  X.restore();
  // the torn field is a touch brighter
  FR(0, 0, W, H, 'rgba(255,255,255,.03)');
}
/* a copy of the frame so far, to cut strips from. Drawing a canvas onto itself makes the browser copy the whole
   canvas for every call, which cost ~300 ms a frame with a hundred strips; one copy per frame is cheap */
let snapC = null;
function snap() {
  const c = X.canvas;
  if (!snapC) snapC = document.createElement('canvas');
  if (snapC.width !== c.width || snapC.height !== c.height) {
    snapC.width = c.width;
    snapC.height = c.height;
  }
  const g = snapC.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(c, 0, 0);
  return snapC;
}
// a scene object whose draw ends with the CRT flicker (whatever path the draw returns by)
export function flickered(sc, o) {
  const d = sc.draw;
  sc.draw = function (lt, dt) {
    d.call(this, lt, dt);
    crtFlicker(lt, o);
  };
  return sc;
}
