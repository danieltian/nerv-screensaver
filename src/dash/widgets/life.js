import { X } from '../../core/canvas.js';
import { clamp, pick, ri, rr, shuffle } from '../../core/util.js';
import { A, CEL, E } from '../../core/era.js';
import { FB, MW, T } from '../../core/type.js';
import { L } from '../../core/draw.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

// a #rrggbb colour at brightness f
const mix = (c, f) => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * f)).join(',')})`;
// rounded outline label, as the LIFE and SAFETY LINE pills are drawn
function pill(s, x, y, fs, c, lw) {
  const f = FB(fs, 800),
    w = MW(s, f) + fs * 0.7,
    h = fs * 1.35;
  X.fillStyle = '#000';
  X.strokeStyle = c;
  X.lineWidth = lw;
  X.beginPath();
  if (X.roundRect) X.roundRect(x, y - h / 2, w, h, h * 0.28);
  else X.rect(x, y - h / 2, w, h);
  X.fill();
  X.stroke();
  T(s, x + fs * 0.35, y + fs * 0.04, f, c, 'left', 'middle');
}

/* v4-S18a: LIFE bars. Four bars of thin bricks creep up one brick at a time, each at its own irregular moments
   (0.2–1.7 s apart), while red. Once every bar is over the SAFETY LINE they all switch to mint green at once,
   heights unchanged, with a big green glow (0.28 s after the last step in the reference), and hold.
   Drawn by the `life` widget below (looping climbs) and full-screen by scenes/life.js (one climb per showing).

   A climb, in seconds from its start. Each bar's top brick is counted from the line: 1 is the first brick above it,
   0 the brick just under it. The reference ends with three bars 3 bricks over the line and one just over it
   (still videoframe_60728), having started around 1, 2, 0 and −2 (videoframe_57855).
   steps: [min, max] steps per bar; t0: [min, max] time of a bar's first step; the step times are stretched or
   squeezed so the last one falls between minT and maxT. */
export function lifeClimb({ steps = [1, 3], t0 = [0.3, 1.2], minT = 0, maxT = Infinity } = {}) {
  const fin = shuffle([ri(2, 3), ri(2, 3), ri(2, 3), 1]);
  let bars = fin.map(f => {
    const start = f - ri(steps[0], steps[1]),
      ts = [];
    let q = rr(t0[0], t0[1]);
    for (let j = start; j < f; j++) {
      ts.push(q);
      q += rr(0.2, 1.7);
    }
    return { start, ts };
  });
  let last = Math.max(0.5, ...bars.map(b => b.ts[b.ts.length - 1] || 0));
  const fit = clamp(last, minT, maxT);
  if (fit !== last) {
    bars = bars.map(b => ({ start: b.start, ts: b.ts.map(q => (q * fit) / last) }));
    last = fit;
  }
  return { bars, tg: last + rr(0.25, 0.4) };
}

/* The board in x, y, w, h at climb time lt (the geometry measured off the 4:3 frames: axis at 6 % of the width,
   SAFETY LINE 37 % down, bars from 25.5 % at an 18 % pitch, ≈21 brick pitches to the height, ticks every 1.5 bricks).
   o: { fs: label size, pitch: brick pitch, lvl: [red, mint] brightness of the bars (a full-screen board is filled
   darker, since the CRT glow brightens big flat areas) }.
   Returns { steps, green }: bricks added so far and whether the bars are mint. */
export function lifeBoard(x, y, w, h, lt, cl, o = {}) {
  const fs = o.fs || clamp(h * 0.05, 6, 15),
    pitch = o.pitch || clamp(h / 21, 5, 40),
    green = lt >= cl.tg,
    cel = CEL(),
    org = cel ? '#ff5a1e' : A('a'),
    col = mix(green ? (cel ? '#6af5a2' : E.g) : cel ? '#e0140a' : E.r, o.lvl ? o.lvl[+green] : 1),
    ax = x + Math.max(fs * 2.6, w * 0.065),
    sl = y + h * 0.37,
    gap = Math.max(2, pitch * 0.26),
    bx0 = x + w * 0.255,
    bw = w * 0.139,
    bp = w * 0.181;
  // axis and ticks
  X.strokeStyle = org;
  X.lineWidth = Math.max(1.2, fs * 0.12);
  L(ax, y, ax, y + h);
  for (let k = -12; k <= 16; k++) {
    const ty = sl + k * pitch * 1.5;
    if (ty > y && ty < y + h) L(ax, ty, ax + fs * 0.55, ty);
  }
  // bars: bricks counted from the line, running off the bottom of the panel
  let steps = 0;
  cl.bars.forEach((b, i) => {
    const n = b.ts.filter(q => lt >= q).length,
      top = b.start + n,
      x0 = bx0 + i * bp,
      ytop = sl - top * pitch + gap / 2;
    steps += n;
    if (x0 > x + w) return;
    X.save();
    X.shadowColor = col;
    X.shadowBlur = pitch * (green ? 2.2 : 1.1);
    X.globalAlpha *= green ? 0.4 : 0.25;
    X.fillStyle = col;
    X.fillRect(x0, ytop, bw, y + h - ytop);
    X.restore();
    X.fillStyle = col;
    X.beginPath();
    for (let yy = ytop; yy < y + h; yy += pitch) X.rect(x0, yy, bw, pitch - gap);
    X.fill();
  });
  // SAFETY LINE over the bars, its pill on the axis, ±0 to the left
  X.strokeStyle = org;
  X.lineWidth = Math.max(1.2, fs * 0.13);
  L(ax - fs * 1.6, sl, x + w * 0.97, sl);
  T('±0', ax - fs * 0.3, sl - fs * 0.55, FB(fs * 0.95, 800), org, 'right', 'middle');
  pill('SAFETY LINE', ax + fs * 0.4, sl, fs * 0.72, org, Math.max(1, fs * 0.1));
  pill('LIFE', ax + w * 0.03, y + h * 0.12, fs * 1.6, cel ? '#ff2a1a' : A('r'), Math.max(1.5, fs * 0.16));
  return { steps, green };
}

// the monitor-wall version: the climb loops, holding green for a while before a new one starts
def('life', { minW: 170, minH: 120, pref: 'any', w: 1.3, era: { tv: 1.8, eoe: 1.5, rb: 0.7 } }, p => {
  const title = pick(['LIFE SIGN', '生命維持', 'LIFE SUPPORT', 'PILOT VITALS']);
  let t0 = null,
    cl = null,
    tEnd = 0,
    seen = 0,
    said = false;
  return {
    title,
    draw(x, y, w, h, t) {
      if (t0 === null || t > tEnd) {
        t0 = t;
        cl = lifeClimb();
        tEnd = t0 + cl.tg + rr(1.2, 2.5);
        seen = 0;
        said = false;
      }
      const { steps, green } = lifeBoard(x, y, w, h, t - t0, cl);
      if (steps > seen) chatS('blip', 900);
      seen = steps;
      if (green && !said) {
        said = true;
        chatS('ok');
      }
    },
  };
});
