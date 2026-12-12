import { H, W, X } from '../core/canvas.js';
import { chance, hash, lerp, mkOnce, n1, pad, pick, rr, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FX, MW, T, fit } from '../core/type.js';
import { FR, L, mbox, ruler } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const PILOTS = [
  ['EVA-01 PILOT :', 'SHINJI IKARI'],
  ['EVA-00 PILOT :', 'REI AYANAMI'],
  ['EVA-02 PILOT :', 'S.A.LANGLEY'],
  ['EVA-03 PILOT :', 'TOJI SUZUHARA'],
];

/* --- scribble drawings, precomputed in a normalised [-1, 1] box (each flash shows a complete new drawing) --- */
function scrib(kind, sd, n) {
  const P = new Float32Array(n * 2),
    h = k => hash(sd * 13.7 + k * 3.1),
    fx = [0, 1, 2, 3].map(k => 0.4 + h(k) * (kind === 'loose' ? 3.2 : 4.5)),
    fy = [0, 1, 2, 3].map(k => 0.4 + h(k + 9) * (kind === 'loose' ? 3.2 : 4.5));
  let mx = 1e-6,
    my = 1e-6;
  for (let i = 0; i < n; i++) {
    const q = i * (kind === 'loose' ? 0.05 : 0.045);
    let x, y;
    if (kind === 'rect') {
      // concentric rounded-rectangle loops breathing in and out, with two small swirls inside (v2-S06 #161)
      const a = q * 2.3,
        r = 0.6 + 0.38 * Math.sin(q * 0.19 + sd) + 0.05 * n1(q * 1.7 + sd),
        c = Math.cos(a),
        s = Math.sin(a),
        sw = Math.max(0, Math.sin(q * 0.11 + sd * 2)) ** 6;
      x = Math.sign(c) * Math.abs(c) ** 0.4 * r * (1 - sw) + sw * 0.25 * c;
      y = Math.sign(s) * Math.abs(s) ** 0.4 * r * (1 - sw) + sw * (0.25 * s + (h(5) > 0.5 ? 0.4 : -0.4));
    } else if (kind === 'hatch') {
      // fast back-and-forth strokes sweeping up and down: the chaotic hatching variant
      x = Math.sin(q * 3.3 + n1(q * 0.45 + sd) * 2.5);
      x = Math.sign(x) * Math.abs(x) ** 0.55;
      y = Math.sin(q * 0.29 + sd) * 0.85 + n1(q * 1.3 + sd) * 0.2;
    } else {
      x = fx.reduce((v, f, k) => v + Math.sin(q * f + h(k + 20) * 9) / (k + 1.5), 0) + n1(q * 2.1 + sd) * 0.25;
      y = fy.reduce((v, f, k) => v + Math.sin(q * f + h(k + 30) * 9) / (k + 1.5), 0) + n1(q * 1.9 + sd + 7) * 0.25;
    }
    P[i * 2] = x;
    P[i * 2 + 1] = y;
    mx = Math.max(mx, Math.abs(x));
    my = Math.max(my, Math.abs(y));
  }
  // normalise, and push the density outwards so the tangle fills a rectangular block
  const sq = kind === 'loose' ? 1.2 : 1.9;
  for (let i = 0; i < n; i++) {
    P[i * 2] = Math.tanh((sq * P[i * 2]) / mx) / Math.tanh(sq);
    P[i * 2 + 1] = Math.tanh((sq * P[i * 2 + 1]) / my) / Math.tanh(sq);
  }
  return P;
}
function drawP(P, x0, y0, sx, sy, from) {
  X.beginPath();
  if (from) X.moveTo(from[0], from[1]);
  for (let i = 0; i < P.length; i += 2) {
    const x = x0 + P[i] * sx,
      y = y0 + P[i + 1] * sy;
    i || from ? X.lineTo(x, y) : X.moveTo(x, y);
  }
  X.stroke();
}
// translucent filled warning box with light text (v2-S05 / v2-S17)
function warn(lines, x, y, fs, edge, fill, txt, al = 'left') {
  let yy = y;
  for (const [s, k] of lines) {
    const f = FX(s, fs * k, 800),
      w = MW(s, f) + fs * 1.1,
      h = fs * k * 1.35,
      bx = al === 'right' ? x - w : x;
    FR(bx, yy, w, h, fill);
    X.strokeStyle = edge;
    X.lineWidth = Math.max(2, fs * 0.13);
    X.strokeRect(bx + 1.5, yy + 1.5, w - 3, h - 3);
    T(s, bx + fs * 0.55, yy + h / 2 + fs * 0.04, f, txt, 'left', 'middle');
    yy += h + fs * 0.35;
  }
}
// the bottom scale, numbered every 10 ticks. Portrait sets the numbers in the condensed face, as large as their
// spacing allows (in the wide face they had to shrink to a few pixels to stay apart)
function xRuler(port, x, y, len, n, c, lab, fs, widest) {
  if (!port) return ruler(x, y, len, false, n, c, lab, fs, 10);
  ruler(x, y, len, false, n, c, null, fs, 10);
  const z = Math.min(
      fs * 1.2,
      fit(widest, q => FC(q, 700), (len / n) * 10 * 0.8, 99)
    ),
    f = FC(z, 700);
  for (let i = 0; i <= n; i += 10) {
    const s = lab(i / 10);
    if (s != null) T(s, x + (i / n) * len, y + z * 0.95, f, c, 'center', 'middle');
  }
}
// the sizes mbox() and warn() will give these lines, for laying the portrait header out before drawing it
const mbW = (lines, fs) => Math.max(...lines.map(([s, k]) => MW(s, FX(s, fs * k, 700)))) + fs * 1.1,
  mbH = (lines, fs) => fs * (lines.reduce((a, l) => a + l[1] * 1.18, 0) + 0.55),
  wnW = (lines, fs) => Math.max(...lines.map(([s, k]) => MW(s, FX(s, fs * k, 800)))) + fs * 1.1;

EV('psycho', { tv: 2.6, eoe: 2, rb: 1 }, 'plan', () => {
  const lang = chance(0.4),
    pil = lang ? PILOTS[2] : pick(PILOTS.filter(p => p !== PILOTS[2])),
    once = mkOnce(),
    sd = rr(0, 50),
    // default: the trace runs alone for a moment, then trace and warning alternate on every anime frame (v2-S06,
    // v4-S53). Asuka: the tangle phase, then at `lim` the link collapse with its 12 Hz line strobe (v4-S40b).
    lim = lang ? rr(4, 6) : rr(1.2, 2.4),
    // six block drawings for the default branch, six loose tangles for Asuka; two block variants add a noisy tail
    kinds = lang
      ? ['loose', 'loose', 'loose', 'loose', 'loose', 'loose']
      : ['tangle', 'rect', 'hatch', 'tangle', 'rect', 'hatch'],
    SC = kinds.map((k, i) => scrib(k, sd + i * 7.3, 1100)),
    tails = [false, false, true, false, true, false],
    // v2-S06: the trace stills loop B C D E F E F G; v2-S17: the tangles A B C D E F B D F A on holds 2,2,2,1,2…
    SEQ = [0, 1, 2, 3, 4, 3, 4, 5],
    SEQ17 = [0, 1, 2, 3, 4, 5, 1, 3, 5, 0],
    HOLD17 = [2, 2, 2, 1, 2, 2, 2, 1, 2, 2],
    steps = Array.from({ length: 8 }, (_, i) => [
      0.1 + i * 0.12 + rr(-0.03, 0.03),
      0.12 + (i / 8) * 0.78 + rr(-0.04, 0.04),
    ]),
    // links: where each horizontal bends down (v2-S17: about -20 … -15)
    bend = Array.from({ length: 10 }, (_, i) => -21 + i * 0.6 + rr(-0.6, 0.6));
  const seq17 = af => {
    const tot = HOLD17.reduce((a, b) => a + b, 0);
    let k = af % tot,
      i = 0;
    while (k >= HOLD17[i]) k -= HOLD17[i++];
    return SEQ17[i] + 6 * Math.floor(af / tot);
  };
  return {
    dur: 12,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      /* portrait (W < H): sized from the width, the type came out 5–7 px tall. There it is sized for a phone held
         upright (fs from 4 % of the width), the header boxes stack when they cannot sit side by side, the graph
         starts under them and runs nearly to the foot, and the scale numbers shrink only as far as their spacing
         needs. */
      const port = W < H,
        o = A('a'),
        fs = port ? Math.min(H * 0.022, W * 0.04) : Math.min(H * 0.028, W * 0.019),
        // the left margin clears the vertical scale's numbers (default branch only)
        L0 = port ? (lang ? W * 0.04 : Math.max(W * 0.04, MW('+12', FB(fs * 0.8, 800)) + 5 + W * 0.025)) : W * 0.06,
        R0 = port ? W * 0.95 : W * 0.97,
        B0 = port ? H * 0.91 : H * 0.9,
        af = Math.floor(lt * 24),
        on = lt > lim;
      let T0 = H * 0.17;
      once('c', true, () => sfx('chatter'));
      if (on)
        once('x', true, () => {
          cue('db');
          sfx('alarm3');
        });
      once('d' + Math.floor(lt / 1.3), lt < lim, () => chatS('chatter'));
      if (lang) {
        // v2-S17 / v4-S40b: S.A.LANGLEY, ten LINK lines converging on ±0, a pale-yellow tangle to the right
        const who = `${pil[1]} : ${pil[0].replace(' :', '')}`;
        // the orange rule under the header (portrait: Phase 4 and the pilot go under the box, not beside it)
        let bar = H * 0.13;
        if (port) {
          const [, hbh] = mbox([['PSYCHOGRAPHIC DISPLAY', 1.2]], L0, H * 0.02, fs, 'a'),
            py = H * 0.02 + hbh + fs * 0.9,
            wf = Math.min(
              fs * 1.3,
              fit(who, z => FB(z, 900), R0 - L0, 99)
            );
          T('Phase 4', L0, py, FB(fs * 1.05, 800), o, 'left', 'middle');
          T(who, L0, py + fs * 0.7 + wf * 0.75, FB(wf, 900), o, 'left', 'middle');
          bar = py + fs * 0.7 + wf * 1.5 + fs * 0.4;
          T0 = bar + H * 0.04;
        } else {
          const [hbw] = mbox([['PSYCHOGRAPHIC DISPLAY', 1.2]], L0, H * 0.035, fs, 'a');
          T('Phase 4', L0 + hbw + fs, H * 0.052, FB(fs * 1.05, 800), o, 'left', 'middle');
          T(who, L0 + hbw + fs, H * 0.052 + fs * 1.4, FB(fs * 1.3, 900), o, 'left', 'middle');
        }
        FR(L0, bar, R0 - L0, Math.max(3, H * 0.005), o);
        const lab = j => (j === 5 ? null : (j < 5 ? '-' : '+') + Math.abs(j - 5) * 10);
        xRuler(port, L0, B0, R0 - L0, 100, o, lab, fs * 0.75, '-50');
        T('±0', (L0 + R0) / 2, B0 + fs * 1.1, FB(fs * 1.2, 900), o, 'center', 'middle');
        const xa = v => lerp(L0, R0, (v + 50) / 100),
          zx = xa(0),
          zy = B0 - Math.max(3, H * 0.006),
          lx = L0 + fs * 4.6;
        // phase 1: a new tangle every 2 anime frames (a few frames drop lines and tangle together);
        // phase 2: the tangle is gone, the lines are on 1 af / off 1 af and the boxes go bright / dim with them
        const di = seq17(af),
          drop = !on && hash(di * 5.1 + sd) < 0.08,
          noH = !on && di % 6 >= 3,
          linesOn = on ? af % 2 === 0 : !drop,
          boxOn = on ? true : strobe(lt, 24, [2, 2, 2, 1, 2, 1], true, true);
        for (let i = 0; i < 10; i++) {
          const yy = T0 + i * (B0 - T0) * 0.045 + fs * 0.2,
            k = 10 - i;
          T('LINK A', L0 + fs * 0.3, yy, FB(fs * 0.75, 800), o, 'left', 'middle');
          const sx = L0 + fs * 0.3 + MW('LINK A', FB(fs * 0.75, 800)) + 1;
          T(String(k), sx, yy - fs * 0.3, FB(fs * 0.45, 800), o, 'left', 'middle');
          if (!linesOn) continue;
          const bx = xa(bend[i]),
            r = Math.min(fs * 1.2, (zy - yy) * 0.3);
          X.strokeStyle = '#f0e080';
          X.lineWidth = Math.max(1.2, H / 600);
          X.beginPath();
          if (noH) X.moveTo(bx + r * 0.3, yy + r);
          else {
            X.moveTo(on ? 0 : lx, yy);
            X.lineTo(bx - r, yy);
            X.quadraticCurveTo(bx, yy, bx + r * 0.3, yy + r);
          }
          X.lineTo(zx, zy);
          if (on) X.lineTo(R0, zy);
          X.stroke();
        }
        if (!on && linesOn) {
          const P = SC[di % 6],
            tt = port ? bar + H * 0.02 : H * 0.15,
            cx = lerp(zx, R0, 0.5),
            cy = (tt + zy) / 2;
          X.strokeStyle = '#f4edb1';
          X.lineWidth = Math.max(1.2, H / 560);
          drawP(P, cx, cy, (R0 - zx) * 0.49, (zy - tt) * 0.49, [zx, zy]);
          // v4-S40b: on some drawings the upper part of the tangle is red
          if (hash(di * 2.3 + sd) < 0.2) {
            X.save();
            X.beginPath();
            X.rect(zx, 0, W, cy - (zy - tt) * 0.15);
            X.clip();
            X.strokeStyle = '#e01848';
            drawP(P, cx, cy, (R0 - zx) * 0.49, (zy - tt) * 0.49);
            X.restore();
          }
        }
        if (boxOn) {
          const dim = on && af % 2 === 1,
            wl = [
              ['APPROACHING LIMITS', 1.25],
              [on ? 'DANGER' : 'DANGER!', 1.25],
            ];
          X.globalAlpha = dim ? 0.4 : 1;
          warn(
            wl,
            // portrait: pulled left as far as it must be to end inside the graph
            port ? Math.min(lerp(zx, R0, 0.12), R0 - wnW(wl, fs)) : lerp(zx, R0, 0.12),
            port ? bar + H * 0.07 : H * 0.2,
            fs,
            '#ff3060',
            'rgba(150,20,44,.55)',
            '#ff4a70'
          );
          X.globalAlpha = 1;
        }
        return;
      }
      // v2-S05–S06 / v4-S53: Phase 4 LINK A+ — green verticals only at +30/+60/+90, "+" crosses every 10 units
      const xv = v => lerp(L0, R0, (v + 10) / 120),
        g = A('g', 0.8),
        hl = [
          ['PSYCHOGRAPHIC DISPLAY', 1.2],
          ['Phase 4   LINK A+', 0.85],
        ],
        pl = [
          [pil[0], 0.9],
          [pil[1], 1.4],
          ['DATA ANALYZED BY CASPER', 0.6],
        ];
      // the two header boxes; portrait stacks them (the pilot's under the title's, at the right) when the width has
      // no room for both, and starts the graph under them
      let hx = L0 + 6,
        hy = H * 0.035,
        px = R0 - 4,
        pby = H * 0.025;
      if (port) {
        const hh = mbH(hl, fs),
          ph = mbH(pl, fs),
          side = mbW(hl, fs) + mbW(pl, fs) + fs < W * 0.92;
        hx = W * 0.04;
        hy = H * 0.02;
        px = W * 0.96;
        pby = side ? hy : hy + hh + fs * 0.5;
        T0 = (side ? hy + Math.max(hh, ph) : pby + ph) + H * 0.03 + fs * 0.6;
      }
      ruler(L0, T0, B0 - T0, true, 60, o, j => (j < 12 ? '+' + pad(12 - j) : null), fs * 0.8, 5);
      const lab = j => (j === 1 ? '±0' : j === 0 ? '-10' : '+' + (j - 1) * 10);
      xRuler(port, L0, B0, R0 - L0, 120, o, lab, fs * 0.75, '+110');
      FR(L0, B0 - 1, R0 - L0, 2.5, o);
      const rows = 7,
        ry = r => T0 + ((B0 - T0) * (r + 0.5)) / rows;
      X.strokeStyle = A('g', 0.7);
      X.lineWidth = 1.3;
      for (let v = 0; v <= 110; v += 10) {
        if (v % 30 === 0 && v) continue;
        for (let r = 0; r < rows; r++) {
          const x = xv(v),
            y = ry(r);
          L(x - 5, y, x + 5, y);
          L(x, y - 5, x, y + 5);
        }
      }
      // the verticals carry ladder ticks: a double tick at every row, small ones between
      X.strokeStyle = g;
      X.lineWidth = 2;
      for (const v of [30, 60, 90]) {
        const x = xv(v);
        L(x, T0 - H * 0.03, x, B0);
        for (let r = 0; r < rows * 4; r++) {
          const y = T0 + ((B0 - T0) * (r + 2)) / (rows * 4),
            k = r % 4 === 0 ? 7 : 3;
          L(x - k, y, x + k, y);
          if (k > 3) L(x - k, y + 3, x + k, y + 3);
        }
      }
      mbox(hl, hx, hy, fs, 'a');
      mbox(pl, px, pby, fs, 'a', 'right');
      // after `lim`: the trace still and the blank still with the warning alternate on every anime frame
      if (on && af % 2 === 1) {
        warn(
          [
            ['APPROACHING LIMITS', 1.5],
            ['DANGER', 1.8],
          ],
          R0 - 6,
          T0 + (B0 - T0) * 0.42,
          fs,
          '#ff3a30',
          'rgba(222,37,35,.88)',
          '#ffe4dc',
          'right'
        );
        return;
      }
      // the complete trace: rising curve, dense block of loops, staircase descent, skyline blip
      const tc = '#ffa24a',
        bt = T0 + (B0 - T0) * 0.03,
        bb = B0 - (B0 - T0) * 0.02,
        di = SEQ[Math.floor(lt * 12) % SEQ.length],
        P = SC[di];
      X.strokeStyle = tc;
      X.lineWidth = Math.max(1.8, H / 380);
      X.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40,
          x = lerp(xv(0), xv(30), u),
          y = B0 - (B0 - bt) * Math.pow(u, 2.4);
        i ? X.lineTo(x, y) : X.moveTo(x, y);
      }
      X.stroke();
      X.lineWidth = Math.max(1.4, H / 500);
      drawP(P, (xv(30) + xv(59)) / 2, (bt + bb) / 2, (xv(59) - xv(30)) / 2, (bb - bt) / 2);
      X.lineWidth = Math.max(1.8, H / 380);
      const xs = xv(60),
        xe = xv(90),
        ty = v => T0 + (B0 - T0) * v;
      X.beginPath();
      X.moveTo(xs, ty(0.1));
      let py = 0.1;
      for (const [f, yy] of steps) {
        const x = lerp(xs, xe, Math.min(1, f));
        X.lineTo(x, ty(py));
        X.lineTo(x, ty(yy));
        py = yy;
      }
      X.lineTo(xe, ty(py));
      X.lineTo(xe, B0 - 2);
      // the small skyline at +90 … +110
      for (let i = 0; i < 6; i++) {
        const x = lerp(xe, xv(108), i / 6),
          hh = (B0 - T0) * (0.02 + 0.035 * hash(i * 3.3 + sd));
        X.lineTo(x, B0 - 2 - hh);
        X.lineTo(lerp(xe, xv(108), (i + 0.6) / 6), B0 - 2 - hh);
        X.lineTo(lerp(xe, xv(108), (i + 0.6) / 6), B0 - 2);
      }
      X.stroke();
      if (tails[di]) {
        // a jagged noisy tail zig-zagging down to +90
        X.lineWidth = Math.max(1.2, H / 600);
        X.beginPath();
        for (let i = 0; i <= 30; i++) {
          const u = i / 30,
            x = lerp(xv(59), xe, u) + n1(i * 0.9 + di * 7) * W * 0.012,
            jag = (B0 - T0) * (0.015 + 0.05 * hash(i * 3.7 + di)) * (1 - u * 0.5),
            y = lerp(ty(0.45), B0 - 3, u) + (i % 2 ? -jag : jag);
          i ? X.lineTo(x, y) : X.moveTo(x, y);
        }
        X.stroke();
      }
    },
  };
});
