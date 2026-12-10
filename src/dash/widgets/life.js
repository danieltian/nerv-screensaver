import { X } from '../../core/canvas.js';
import { clamp, pick, ri, rr, shuffle } from '../../core/util.js';
import { A, CEL } from '../../core/era.js';
import { FB, MW, T } from '../../core/type.js';
import { L } from '../../core/draw.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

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
   heights unchanged, with a big green glow. The widget holds that, then starts a new climb. */
def('life', { minW: 170, minH: 120, pref: 'any', w: 1.3, era: { tv: 1.8, eoe: 1.5, rb: 0.7 } }, p => {
  const title = pick(['LIFE SIGN', '生命維持', 'LIFE SUPPORT', 'PILOT VITALS']);
  let t0 = null,
    bars = [],
    tg = 0,
    tEnd = 0,
    seen = 0,
    said = false;
  // top brick index per bar: 0 is the first brick above the line, negative is below it
  function climb(t) {
    t0 = t;
    const fin = shuffle([ri(2, 3), ri(2, 3), ri(1, 3), 0]);
    bars = fin.map(f => {
      const start = f - ri(1, 3),
        ts = [];
      let q = rr(0.3, 1.2);
      for (let j = start; j < f; j++) {
        ts.push(q);
        q += rr(0.2, 1.7);
      }
      return { start, ts };
    });
    const last = Math.max(0.5, ...bars.map(b => b.ts[b.ts.length - 1] || 0));
    tg = last + rr(0.25, 0.5);
    tEnd = t0 + tg + rr(1.2, 2.5);
    seen = 0;
    said = false;
  }
  return {
    title,
    draw(x, y, w, h, t) {
      if (t0 === null || t > tEnd) climb(t);
      const lt = t - t0,
        green = lt >= tg,
        cel = CEL(),
        org = cel ? '#ff5a1e' : A('a'),
        col = green ? (cel ? '#6af5a2' : A('g')) : cel ? '#e0140a' : A('r'),
        fs = clamp(h * 0.05, 6, 15),
        ax = x + Math.max(fs * 2.6, w * 0.065),
        sl = y + h * 0.37,
        pitch = clamp(h / 21, 5, 40),
        gap = Math.max(2, pitch * 0.26),
        bx0 = x + w * 0.255,
        bw = w * 0.139,
        bp = w * 0.181;
      // axis and ticks
      X.strokeStyle = org;
      X.lineWidth = Math.max(1.2, fs * 0.12);
      L(ax, y, ax, y + h);
      for (let k = -8; k <= 12; k++) {
        const ty = sl + k * pitch * 1.5;
        if (ty > y && ty < y + h) L(ax, ty, ax + fs * 0.55, ty);
      }
      // bars: bricks counted from the line, running off the bottom of the panel
      let steps = 0;
      bars.forEach((b, i) => {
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
      if (steps > seen) chatS('blip', 900);
      seen = steps;
      if (green && !said) {
        said = true;
        chatS('ok');
      }
      // SAFETY LINE over the bars, its pill on the axis, ±0 to the left
      X.strokeStyle = org;
      X.lineWidth = Math.max(1.2, fs * 0.13);
      L(ax - fs * 1.6, sl, x + w * 0.97, sl);
      T('±0', ax - fs * 0.3, sl - fs * 0.55, FB(fs * 0.95, 800), org, 'right', 'middle');
      pill('SAFETY LINE', ax + fs * 0.4, sl, fs * 0.72, org, Math.max(1, fs * 0.1));
      pill('LIFE', ax + w * 0.03, y + h * 0.12, fs * 1.6, cel ? '#ff2a1a' : A('r'), Math.max(1.5, fs * 0.16));
    },
  };
});
