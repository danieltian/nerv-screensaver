/* 34 SKYLINE (第3新東京市 on the monitors before an attack, its towers up in the 迎撃態勢 posture, drawn flat as a
   line cel): the city's silhouette along the foot, generic towers in black outlined in the accent, the far row dimmer,
   a few lit windows changing one at a time on twos and two aircraft lamps blinking once a second, all far below the
   warning. Above it, under a black sky: the warning in a red-outlined box, 迎撃態勢 READY in giant type, the LAUNCH
   plate and the checkboxes. The note under the ground line. */
import { flip, quant } from '../../core/util.js';
import {
  CTA,
  FB,
  FM,
  FR,
  O,
  RED,
  RM,
  SR,
  X,
  boxes,
  boxesW,
  fb,
  fitz,
  hit,
  hov,
  note,
  tx,
  warnRow,
  warnStack,
  wd,
} from './kit.js';

// a seeded random (the same city every frame) and a hash for the windows
const rng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hsh = n => {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

/* the city for a band w across and H high: the far row (tall, some set back, a few masts) and the near row (lower,
   with window slots); kept while the stage's shape stays */
let city = null;
function build(w, H) {
  const key = `${w.toFixed(1)}|${H.toFixed(1)}`;
  if (city && city.key === key) return city;
  const r = rng(1995),
    k = Math.max(0.8, Math.min(1.35, H / 300)),
    far = [],
    near = [],
    wins = [];
  for (let x = -30 - r() * 40; x < w + 30;) {
    const tw = (60 + r() * 86) * k,
      th = H * (0.38 + r() * 0.46),
      v = r();
    far.push({ x, w: tw, h: th, step: v < 0.4 ? 0.5 + r() * 0.3 : 0, mast: v > 0.82 ? H * (0.06 + r() * 0.06) : 0 });
    x += tw * (0.7 + r() * 0.55);
  }
  for (let x = -20 - r() * 30; x < w + 20;) {
    const tw = (48 + r() * 80) * k,
      th = H * (0.16 + r() * 0.36),
      T = { x, w: tw, h: th, step: r() < 0.25 ? 0.62 + r() * 0.2 : 0, mast: 0 };
    near.push(T);
    // window slots on the near row's lower block
    const sx = 15 * k,
      sy = 20 * k,
      hb = T.step ? th * T.step : th,
      cols = Math.floor((tw - 14 * k) / sx),
      rows = Math.floor((hb - 18 * k) / sy),
      ox = x + (tw - cols * sx) / 2 + 4.5 * k;
    for (let c = 0; c < cols; c++)
      for (let q = 0; q < rows; q++)
        wins.push({ x: ox + c * sx, y: hb - 14 * k - q * sy, p: 3 + r() * 6, ph: r() * 9, n: wins.length });
    x += tw * (0.85 + r() * 0.5);
  }
  // the two tallest far towers carry the aircraft lamps
  const tall = far.filter(T => T.x > 40 && T.x + T.w < w - 40).sort((a, b) => b.h + b.mast - (a.h + a.mast));
  tall.slice(0, 2).forEach(T => (T.mast = T.mast || H * 0.1));
  city = { key, far, near, wins, k, lamps: tall.slice(0, 2) };
  return city;
}

// a tower from the ground at gy on g: black, outlined up its sides and over its top (set back near the top if step)
function tower(g, T, gy, c, lw) {
  const { x, w } = T;
  g.beginPath();
  g.moveTo(x, gy);
  if (T.step) {
    const h1 = gy - T.h * T.step,
      ins = w * 0.2;
    g.lineTo(x, h1);
    g.lineTo(x + ins, h1);
    g.lineTo(x + ins, gy - T.h);
    g.lineTo(x + w - ins, gy - T.h);
    g.lineTo(x + w - ins, h1);
    g.lineTo(x + w, h1);
  } else {
    g.lineTo(x, gy - T.h);
    g.lineTo(x + w, gy - T.h);
  }
  g.lineTo(x + w, gy);
  g.fillStyle = '#000';
  g.fill();
  g.strokeStyle = c;
  g.lineWidth = lw;
  g.lineJoin = 'miter';
  g.lineCap = 'butt';
  g.stroke();
  if (T.mast) {
    g.lineWidth = lw * 0.8;
    g.beginPath();
    g.moveTo(x + w / 2, gy - T.h);
    g.lineTo(x + w / 2, gy - T.h - T.mast);
    g.stroke();
  }
}

/* a picture kept in device pixels: painted once by paint(g) in stage units on its own canvas, then copied each frame;
   painted again when its key or the stage's transform changes (drawn directly under a turned transform) */
const SP = {};
function sprite(S, key, x, y, w, h, paint) {
  const m = X.getTransform();
  if (m.b || m.c) return paint(X);
  const ox = Math.floor(m.a * x + m.e) - 2,
    oy = Math.floor(m.d * y + m.f) - 2,
    k = [
      key,
      m.a.toFixed(5),
      m.d.toFixed(5),
      (m.e - ox).toFixed(2),
      (m.f - oy).toFixed(2),
      w.toFixed(2),
      h.toFixed(2),
    ].join('|');
  if (S.k !== k) {
    const c = S.c || (S.c = document.createElement('canvas'));
    c.width = Math.ceil(m.a * w) + 5;
    c.height = Math.ceil(m.d * h) + 5;
    const g = c.getContext('2d');
    g.setTransform(m.a, 0, 0, m.d, m.e - ox, m.f - oy);
    paint(g);
    S.k = k;
  }
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(S.c, ox, oy);
  X.restore();
}

function skyline(t, w, gy, H) {
  const C = build(w, H),
    k = C.k;
  // the towers and the ground, still: kept as a picture
  sprite(SP, `${C.key}|${gy.toFixed(2)}|${O()}`, 0, gy - H - 4, w, H + 8, g => {
    for (const T of C.far) tower(g, T, gy, O(0.42), 2);
    for (const T of C.near) tower(g, T, gy, O(), 3);
    g.fillStyle = O();
    g.fillRect(0, gy - 1.5, w, 3);
  });
  // the windows: each changes now and then, on twos; held still with reduced motion
  const T = RM ? 0 : quant(t, 12);
  X.fillStyle = O(0.9);
  for (const v of C.wins) {
    const e = Math.floor((T + v.ph) / v.p);
    if (hsh(v.n * 7919 + e * 104729 + 17) < 0.1) X.fillRect(v.x, gy - v.y - 10 * k, 6 * k, 10 * k);
  }
  // the aircraft lamps, once a second
  if (RM || flip(t, 1))
    for (const L of C.lamps) FR(L.x + L.w / 2 - 4.5 * k, gy - L.h - L.mast - 4 * k, 9 * k, 9 * k, RED);
}

// the LAUNCH plate: flat accent, black type; black with an accent frame while the pointer is on it
function plate(x, y, pw, ph) {
  const on = hov('go'),
    ink = on ? O() : '#000';
  hit('go', x, y, pw, ph);
  if (on) {
    FR(x, y, pw, ph, '#000');
    SR(x + 2.5, y + 2.5, pw - 5, ph - 5, O(), 5);
  } else FR(x, y, pw, ph, O());
  const p = Math.min(pw * 0.05, ph * 0.18),
    cz = Math.max(15, Math.min(22, ph * 0.12)),
    z0 = (ph - 2 * p - cz * 1.7) / 0.74,
    tot = z => wd('起動', FM(z * 0.82)) + z * 0.26 + wd('LAUNCH', FB(z, 900), 1, z * 0.03),
    lz = Math.min(z0, (z0 * (pw - 2 * p)) / tot(z0)),
    base = y + p + z0 * 0.74 - (z0 - lz) * 0.37,
    ccz = Math.min(cz, fitz(CTA(), fb, pw - 2 * p, cz, 1, 0.12));
  tx('起動', x + p, base, FM(lz * 0.82), ink, 'left', 'alphabetic');
  tx(
    'LAUNCH',
    x + p + wd('起動', FM(lz * 0.82)) + lz * 0.26,
    base,
    FB(lz, 900),
    ink,
    'left',
    'alphabetic',
    1,
    lz * 0.03
  );
  tx(CTA(), x + p, y + ph - p, FB(ccz, 900), ink, 'left', 'alphabetic', 1, ccz * 0.12);
}

// 迎撃態勢 READY: in one line, or the kanji over READY (stack); returns the height (or only measures it)
function headline(x, y, bw, stack, draw = true) {
  const jf = z => FM(z),
    ef = z => FB(z, 900),
    jw = z => wd('迎撃態勢', jf(z), 1, z * 0.04),
    ew = z => wd('READY', ef(z), 1, z * 0.04);
  if (!stack) {
    const z = Math.min(132, (132 * bw) / (jw(132) + 132 * 0.32 + ew(132)));
    if (draw) {
      tx('迎撃態勢', x, y + z * 0.88, jf(z), O(), 'left', 'alphabetic', 1, z * 0.04);
      tx('READY', x + jw(z) + z * 0.32, y + z * 0.88, ef(z), O(), 'left', 'alphabetic', 1, z * 0.04);
    }
    return z * 0.92;
  }
  const jz = Math.min(200, (200 * bw) / jw(200)),
    ez = Math.min(240, (240 * bw) / ew(240));
  if (draw) {
    tx('迎撃態勢', x + bw / 2, y + jz * 0.88, jf(jz), O(), 'center', 'alphabetic', 1, jz * 0.04);
    tx('READY', x + bw / 2, y + jz * 0.92 + jz * 0.22 + ez * 0.74, ef(ez), O(), 'center', 'alphabetic', 1, ez * 0.04);
  }
  return jz * 0.92 + jz * 0.22 + ez * 0.74;
}

// the small label over the headline: 第3新東京市 TOKYO-3, outlined; returns its height
function label(x, y, z) {
  const jf = FM(z),
    ef = FB(z * 0.72, 800),
    jw = wd('第3新東京市', jf),
    ew = wd('TOKYO-3', ef, 1, z * 0.12),
    bw = jw + ew + z * 1.5,
    bh = z * 1.6;
  SR(x + 1, y + 1, bw - 2, bh - 2, O(0.85), 2);
  tx('第3新東京市', x + z * 0.5, y + bh / 2 + z * 0.06, jf, O(), 'left', 'middle');
  tx('TOKYO-3', x + z + jw, y + bh / 2 + z * 0.05, ef, O(), 'left', 'middle', 1, z * 0.12);
  return bh;
}

export function draw(t, { w, h, port }) {
  const m = port ? 48 : 56,
    nz = port ? 18 : 15,
    BW = port ? w - 2 * m : Math.min(w - 2 * m, 1320),
    x0 = (w - BW) / 2,
    top = port ? 44 : 40;
  // the warning box: the row (landscape) or the stack (portrait) in a red frame on black
  let wz, wbW, wbH;
  if (!port) {
    wz = Math.min(32, (32 * (BW - 80)) / warnRow(0, 0, 32, false));
    wbW = warnRow(0, 0, wz, false) + wz * 2;
    wbH = wz * 1.55 + wz * 1.3;
  } else {
    wz = 50;
    wbW = BW;
    wbH = warnStack(w / 2, 0, wz, BW - 80, false) + 64;
  }
  // the plate and the checkboxes
  const bo = port ? { z: 34, c: O(), al: 'center' } : { z: 26, c: O(), dir: 'col' },
    bx = boxesW(bo),
    ph = port ? 168 : 136,
    lbH = (port ? 26 : 22) * 1.6,
    noteB = (port ? 36 : 26) + nz * 2.2, // the note and the margin under it
    skyMin = port ? 230 : 190,
    // the stack, with the smallest gaps: what's left is shared between the city and the gaps
    hl1 = headline(0, 0, BW, false, false),
    hl2 = headline(0, 0, BW, true, false),
    g0 = port ? 30 : 30,
    base = top + wbH + g0 + lbH + g0 * 0.5 + ph + g0 + (port ? bx.h + g0 : 0) + g0 + skyMin + 24 + noteB,
    stack = port && h - base - hl1 > 420,
    hlH = stack ? hl2 : hl1,
    spare = Math.max(0, h - base - hlH),
    sky = skyMin + Math.min(spare * 0.55, port ? 420 : 160),
    g = g0 + (spare - (sky - skyMin)) / (port ? 5 : 4);
  let y = top;
  // the warning
  const wx = port ? x0 : w / 2 - wbW / 2;
  FR(wx, y, wbW, wbH, '#000');
  SR(wx + 1.5, y + 1.5, wbW - 3, wbH - 3, RED, 3);
  if (port) warnStack(w / 2, y + 32, wz, BW - 80);
  else warnRow(w / 2, y + wbH / 2, wz, true, 'center');
  y += wbH + g;
  // the label, the headline
  label(x0, y, port ? 26 : 22);
  y += lbH + g * 0.5;
  headline(x0, y, BW, stack);
  y += hlH + g;
  // the plate, the checkboxes beside it (landscape) or under it
  if (!port) {
    const pw = BW - bx.w - 70;
    plate(x0, y, pw, ph);
    boxes(x0 + BW - bx.w, y + ph / 2 - bx.h / 2 + bo.z * 0.65, bo);
    y += ph + g;
  } else {
    plate(x0, y, BW, ph);
    y += ph + g;
    boxes(w / 2, y + bx.h / 2, bo);
    y += bx.h + g;
  }
  // the city, its tallest towers at the top of what is left, and the note under the ground
  const gy = h - noteB - 24,
    H = gy - y;
  skyline(t, w, gy, H);
  note(w / 2, gy + 24 + nz * 0.9, w - 2 * m, nz, O(0.6), 'center');
}
