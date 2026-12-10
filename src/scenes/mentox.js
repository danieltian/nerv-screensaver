import { H, W, X } from '../core/canvas.js';
import { chance, clamp, hash, mkOnce, pick, quant, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { DS, FR, L } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

function pill(x, y, w, h, r, c) {
  X.beginPath();
  X.roundRect ? X.roundRect(x, y, w, h, r) : X.rect(x, y, w, h);
  X.fillStyle = c;
  X.fill();
}
// v4-S31b: the five-stop gradient of the wide panel's thin bars, left to right
const GRAD = ['#557867', '#5e7c93', '#26489e', '#091074', '#40107a'].map(h =>
  [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
);
function grad(f) {
  const q = clamp(f, 0, 1) * 4,
    i = Math.min(3, Math.floor(q)),
    k = q - i,
    a = GRAD[i],
    b = GRAD[i + 1];
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',')})`;
}

// MENTAL TOXICITY LEVEL.
//   v4-S39 close-up: tall mint pills under a cut-off title; the crimson level alternates every anime frame between
//     a base and a spike of 2–4 bars (12 Hz, random spike height). Here the base also creeps up as the scene runs.
//   v4-S31b wide panel: three subjects, thin bars graded sage → blue → violet, red type; static. Sometimes shown
//     first, then a hard cut to the close-up.
EV('mentox', { tv: 1.8, eoe: 1.6, rb: 0.8 }, 'tension', () => {
  const once = mkOnce(),
    sd = rr(0, 99),
    tp = chance(0.45) ? rr(3, 3.8) : 0,
    cd = tp ? 6 : 8.5,
    // base level steps (in bars) at accelerating times after the cut
    steps = [tp + cd * rr(0.32, 0.4), tp + cd * rr(0.6, 0.66)],
    rows = [
      ['00', 'FIRST.C', 24],
      ['01', 'THIRD.C', 29],
      ['02', 'SECOND.C', 28],
    ];
  function panel(lt) {
    const red = '#d52a20';
    DS();
    T('MENTAL TOXICITY LEVEL', 110, 90, FB(64, 900), red, 'left', 'middle', 0.72);
    T('ELAPSED TIME: 120 min.', 760, 72, FC(36, 700), red, 'left', 'middle');
    T('L.C.L. PURITY   :99.9999989%', 760, 112, FC(36, 700), red, 'left', 'middle');
    FR(80, 140, 1440, 4, red);
    const x0 = 300,
      x1 = 1160, // +0
      pitch = 26,
      fs = 24;
    [
      ['-100.0', x0],
      ['+0', x1],
      ['+10.0', x1 + 150],
      ['+16.0', x1 + 260],
    ].forEach(([s, x]) => T(s, x, 172, FC(fs, 700), red, 'center', 'middle'));
    // bars arrive in a burst at the start, then the panel holds
    const k = clamp(quant(lt, 12) / 0.6, 0, 1);
    rows.forEach(([n, c, nb], r) => {
      const y = 230 + r * 215;
      T('SUBJECT', 110, y + 10, FC(20, 700), red, 'left', 'middle');
      T(n, 110, y + 70, FB(84, 900), red, 'left', 'middle', 0.9);
      T(c, 110, y + 132, FC(20, 700), red, 'left', 'middle');
      T('| CAUTION |', x1 + 70, y - 8, FC(22, 700), red, 'center', 'middle');
      T('| DANGE', x1 + 270, y - 8, FC(22, 700), red, 'left', 'middle');
      FR(x0 - 2, y - 22, 3, 20, red);
      const m = Math.floor(nb * k);
      for (let i = 0; i < m; i++) pill(x0 + i * pitch, y + 8, 16, 150, 8, grad(i / 30));
    });
    X.restore();
  }
  function close(lt) {
    const rb = E.id === 'rb',
      o = '#f08020',
      mint = rb ? '#70f0ff' : '#74ecbe',
      crim = '#e0105a',
      u = H / 100,
      pitch = Math.max(u * 11, W / 11.5),
      bw = pitch * 0.68,
      x0 = -bw * 0.62,
      af = Math.floor(lt * 24);
    // base 1, 2, 3 red bars; every other anime frame a spike of 1–3 more (mostly 1)
    const base = 1 + steps.filter(t => lt >= t).length,
      spike = af % 2 ? [1, 1, 1, 2, 3][Math.floor(hash(af * 1.7 + sd) * 4.999)] : 0;
    steps.forEach((t, i) => once('st' + i, lt >= t, () => sfx('tick', i > 0)));
    once('fl', true, () => chatS('blip', 900));
    const n = base + spike;
    // the title, too big for the screen and cut off at the top
    T('MENTAL TOXICITY LEVEL', x0 + pitch * 2.1, u * 4.5, FB(u * 19, 900), o, 'left', 'middle', 0.78);
    // dotted rulers above and below the bars
    X.strokeStyle = o;
    X.lineWidth = Math.max(1, u * 0.35);
    for (const y of [u * 15.5, u * 97.5]) {
      X.beginPath();
      for (let x = 0; x < W; x += u * 0.9) {
        X.moveTo(x, y);
        X.lineTo(x, y + u * 1.6);
      }
      X.stroke();
    }
    for (let i = 0; i * pitch + x0 < W; i++) {
      const x = x0 + i * pitch;
      // +16 on the second bar, then +18 …: the +17 tick is lost behind the cursor
      T('+' + (i < 2 ? 15 + i : 16 + i), x + bw / 2, u * 22.5, FB(u * 5.2, 800), o, 'center', 'middle', 0.86);
      L(x + bw / 2, u * 25.5, x + bw / 2, u * 28);
      L(x + bw / 2, u * 94.5, x + bw / 2, u * 97);
      pill(x, u * 29, bw, u * 65, bw * 0.22, i < n ? crim : mint);
    }
    // the thin orange cursor between the second and third bars
    FR(x0 + pitch * 2 - (pitch - bw) / 2 - u * 0.25, u * 14, u * 0.5, u * 86, o);
  }
  return {
    dur: tp + cd,
    cam: chance(0.6) ? pick(['ev', 'low']) : null,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('stat'));
      if (lt < tp) panel(lt);
      else {
        if (tp) once('cut', true, () => sfx('relay'));
        close(lt);
      }
    },
  };
});
