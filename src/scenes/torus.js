import { H, W, X } from '../core/canvas.js';
import { TAU, clamp, lerp, mkOnce, quant } from '../core/util.js';
import { FB, MW, T, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// fill steps, in anime frames after the outline-only hold: v4-S15, then its repeat v4-S19
const ARCS = [
  { hold: 13, at: [0, 6, 8, 11, 14, 17, 21, 25, 29, 33] },
  { hold: 7, at: [0, 8, 10, 13, 16, 19, 24, 28, 32, 35] },
];
// ring colours at fill steps 1, 4, 7 and 10 (band = outer band, then the radial fill from the tick circle
// inwards: outer, middle, crimson, inner edge); the steps between are mixed from these
const KEYS = [
  [1, ['#2a1488', '#24107c', '#1c0a70', '#160862', '#100054']],
  [4, ['#6e4670', '#5e3060', '#4c1c50', '#40104a', '#300840']],
  [7, ['#a8845a', '#946040', '#7c3a34', '#7a1834', '#4a0820']],
  [10, ['#d0a048', '#b8843a', '#904a2c', '#a81a3c', '#5a0012']],
];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function fillAt(n) {
  let a = KEYS[0],
    b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++)
    if (n >= KEYS[i][0] && n <= KEYS[i + 1][0]) {
      a = KEYS[i];
      b = KEYS[i + 1];
    }
  const f = clamp((n - a[0]) / (b[0] - a[0] || 1), 0, 1);
  return a[1].map((c, i) => {
    const p = rgb(c),
      q = rgb(b[1][i]);
    return `rgb(${p.map((v, j) => Math.round(lerp(v, q[j], f) * 0.6)).join(',')})`;
  });
}
const PAL = Array.from({ length: 11 }, (_, n) => (n ? fillAt(n) : null));

// 5th ANGEL A.T. Field / INNER TORUS REACTOR (v4-S15–S16, v4-S19). A navy panel on a yellow-green-blue
// gradient; the torus starts as a thin red ticked outline, then fills in 10 hard colour steps about 4 anime
// frames apart (blue-violet → purple → mauve-brown → gold rim over crimson). The shot is replayed with the S19
// timing after 3 black fields, as the reference repeats it. At the owner's request the steps come half as far apart
// again as the footage's, the ring spins (its radial marks turning, stepped on twos) from the moment they appear,
// and the finished torus holds, still spinning, for 6 s before the repeat.
const SLOW = 1.5, // fill steps this much further apart than the footage's
  REST = 6, // seconds the finished torus holds
  SPIN = 0.7; // rad/s
EV('torus', { tv: 1.6, eoe: 1.2, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    arcs = [];
  for (let t = 0, i = 0; i < 2; i++) {
    const a = ARCS[i],
      at = a.at.map(f => Math.round(f * SLOW)),
      len = (a.hold + at[9]) / 24 + REST;
    arcs.push({ t0: t, len, hold: a.hold, at });
    t += len + 3 / 60;
  }
  const dur = arcs[1].t0 + arcs[1].len;
  return {
    dur,
    draw(lt) {
      let ai = 0;
      while (ai < arcs.length - 1 && lt >= arcs[ai + 1].t0) ai++;
      const ac = arcs[ai],
        k = Math.floor((lt - ac.t0) * 24);
      if (lt - ac.t0 >= ac.len) {
        FR(0, 0, W, H, '#000'); // the black fields between the shot and its repeat
        return;
      }
      let n = 0;
      while (n < 10 && k >= ac.hold + ac.at[n]) n++;
      once('f' + ai, n >= 1, () => sfx('field'));
      once('l' + ai, n >= 10, () => sfx('lock'));
      draw(n, quant(Math.max(0, lt - ac.t0 - (ac.hold + ac.at[1]) / 24), 12) * SPIN);
    },
  };

  function draw(n, rot) {
    /* a 4:3 picture centred on the screen; the backdrop runs full bleed.
       Portrait (W < H): the 4:3 picture sat in the middle third, its callout past the right edge. There the ruler
       and the "— 0" stub close in on the panel so that it can take the width (ruler to stub: 1.027 u); the callout
       sits above the panel's top-right corner, larger; the backdrop's crosses go in rows above and below instead of
       columns either side. The group (callout top to ruler foot, 1.2 u) is centred, with room for a row of crosses
       above and below it (1.43 u in all). */
    const port = W < H,
      u = port ? Math.min((W * 0.96) / 1.027, (H * 0.94) / 1.43) : Math.min(H, W * 0.75),
      x0 = port ? W / 2 - u * 0.6845 : (W - (u * 4) / 3) / 2,
      y0 = port ? H / 2 - u * 0.429 : (H - u) / 2,
      cx = x0 + u * 0.68,
      cy = y0 + u * 0.514,
      Ro = u * 0.41,
      Rt = u * 0.347,
      Ri = u * 0.222,
      OR = '#ff7c1e',
      lw = Math.max(1, u * 0.004);
    const bg = port ? X.createLinearGradient(0, 0, 0, H) : X.createLinearGradient(0, y0, 0, y0 + u);
    bg.addColorStop(0, '#606a14');
    bg.addColorStop(0.4, '#2c5c1a');
    bg.addColorStop(0.75, '#24503e');
    bg.addColorStop(1, '#2a4658');
    FR(0, 0, W, H, bg);
    // the rulers and crosshair marks on the backdrop
    const cross = (x, y, s, c) => {
      X.strokeStyle = c;
      X.lineWidth = lw;
      X.beginPath();
      X.moveTo(x - s, y);
      X.lineTo(x + s, y);
      X.moveTo(x, y - s);
      X.lineTo(x, y + s);
      X.stroke();
    };
    if (port) {
      // rows above the callout and below the ruler, as far as the screen goes
      const up = cy - u * 0.7 - u * 0.08,
        dn = cy + u * 0.53 + u * 0.08;
      for (let m = 0; m < 9; m++)
        for (const x of [-0.405, -0.135, 0.135, 0.405]) {
          if (up - m * u * 0.36 > u * 0.025) cross(cx + x * u, up - m * u * 0.36, u * 0.03, 'rgba(255,120,110,.85)');
          if (dn + m * u * 0.36 < H - u * 0.025)
            cross(cx + x * u, dn + m * u * 0.36, u * 0.03, 'rgba(255,120,110,.85)');
        }
    } else
      for (let m = 0; cx - u * (0.62 + m * 0.36) > -u * 0.1; m++)
        for (const y of [0.105, 0.375, 0.645, 0.9]) {
          cross(cx - u * (0.62 + m * 0.36), y0 + y * u, u * 0.03, 'rgba(255,120,110,.85)');
          if (m || y > 0.2) cross(cx + u * (0.6 + m * 0.36), y0 + y * u, u * 0.03, 'rgba(255,120,110,.85)');
        }
    // portrait: the ruler 0.05 u left of the panel, its numbers larger
    const rx = port ? cx - u * 0.487 : x0 + u * 0.15,
      fs = port ? u * 0.03 : u * 0.022;
    X.strokeStyle = OR;
    X.lineWidth = lw;
    X.beginPath();
    for (let i = -8; i <= 8; i++) {
      const y = cy + i * u * 0.064;
      X.moveTo(rx - u * 0.022, y);
      X.lineTo(rx, y);
    }
    // the centre line: "0 —" on the left, "— 0" on the right, a tick top and bottom
    X.moveTo(rx + (port ? u * 0.026 : u * 0.02), cy);
    X.lineTo(cx - u * 0.437, cy);
    X.moveTo(cx + u * 0.445, cy);
    X.lineTo(cx + (port ? u * 0.49 : u * 0.51), cy);
    X.moveTo(cx, y0);
    X.lineTo(cx, y0 + u * 0.055);
    X.moveTo(cx, y0 + u * 0.962);
    X.lineTo(cx, y0 + u);
    X.stroke();
    for (let i = -8; i <= 8; i++)
      if (i) T(String(Math.abs(i)), rx + u * 0.008, cy + i * u * 0.064, FB(fs, 800), OR, 'left', 'middle');
    T('0', rx + u * 0.004, cy, FB(fs, 800), OR, 'left', 'middle');
    T('0', cx + (port ? u * 0.5 : u * 0.53), cy, FB(fs, 800), OR, 'left', 'middle');
    // the panel
    const pl = cx - u * 0.437,
      pt = y0 + u * 0.069,
      pw = u * 0.882,
      ph = u * 0.889;
    FR(pl, pt, pw, ph, '#030322'); // ≈#0a0a50 navy once the glow has lifted it
    X.strokeStyle = '#b0f0ff';
    X.lineWidth = Math.max(1.5, u * 0.006);
    X.strokeRect(pl, pt, pw, ph);
    for (const [dx, y] of [
      [-0.245, 0.12],
      [0.25, 0.12],
      [-0.245, 0.91],
      [0.25, 0.91],
    ])
      cross(cx + dx * u, y0 + y * u, u * 0.03, '#f05068');
    // the torus
    const p = PAL[n];
    if (p) {
      X.beginPath();
      X.arc(cx, cy, Ro, 0, TAU);
      X.arc(cx, cy, Rt, 0, TAU, true);
      const gb = X.createRadialGradient(cx, cy, Rt, cx, cy, Ro);
      gb.addColorStop(0, p[1]);
      gb.addColorStop(0.35, p[0]);
      gb.addColorStop(1, p[0]);
      X.fillStyle = gb;
      X.fill();
      X.beginPath();
      X.arc(cx, cy, Rt, 0, TAU);
      const gi = X.createRadialGradient(cx, cy, Ri, cx, cy, Rt);
      gi.addColorStop(0, p[4]);
      gi.addColorStop(0.22, p[3]);
      gi.addColorStop(0.6, p[2]);
      gi.addColorStop(1, p[1]);
      X.fillStyle = gi;
      X.fill();
    }
    if (n >= 2) {
      // the fine inner tick circle and 12 black radial marks across the outer band
      X.strokeStyle = 'rgba(30,8,10,.75)';
      X.lineWidth = lw * 0.8;
      X.beginPath();
      X.arc(cx, cy, Rt, 0, TAU);
      for (let i = 0; i < 36; i++) {
        const a = rot + (i / 36) * TAU;
        X.moveTo(cx + Math.cos(a) * Rt, cy + Math.sin(a) * Rt);
        X.lineTo(cx + Math.cos(a) * (Rt - u * 0.014), cy + Math.sin(a) * (Rt - u * 0.014));
      }
      X.stroke();
      X.strokeStyle = '#000';
      X.lineWidth = u * 0.008;
      X.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = -1.38 + rot + (i / 12) * TAU;
        X.moveTo(cx + Math.cos(a) * Rt, cy + Math.sin(a) * Rt);
        X.lineTo(cx + Math.cos(a) * Ro, cy + Math.sin(a) * Ro);
      }
      X.stroke();
    }
    // the outer edge: a thin red ticked outline on its own, an orange rim once filled
    X.strokeStyle = n ? '#f0a040' : '#ff4848';
    X.lineWidth = lw;
    X.beginPath();
    X.arc(cx, cy, Ro, 0, TAU);
    if (!n)
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU,
          l = i % 18 ? u * 0.016 : u * 0.03;
        X.moveTo(cx + Math.cos(a) * Ro, cy + Math.sin(a) * Ro);
        X.lineTo(cx + Math.cos(a) * (Ro - l), cy + Math.sin(a) * (Ro - l));
      }
    X.stroke();
    // the black core with N/E/S/W marks, and its label
    X.fillStyle = '#000';
    X.beginPath();
    X.arc(cx, cy, Ri, 0, TAU);
    X.fill();
    X.strokeStyle = OR;
    X.lineWidth = lw;
    X.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      X.moveTo(cx + Math.cos(a) * Ri * 0.9, cy + Math.sin(a) * Ri * 0.9);
      X.lineTo(cx + Math.cos(a) * Ri * 0.78, cy + Math.sin(a) * Ri * 0.78);
    }
    X.stroke();
    // the core's label (portrait: a size larger, and moved left as far as it must be to end inside the core)
    const lk = port ? 1.25 : 1,
      lf = FB(u * 0.021 * lk, 800),
      lwid = MW('INNER TORUS REACTOR', lf),
      lx = port ? Math.min(cx - u * 0.035, cx + u * 0.205 - lwid) : cx - u * 0.035;
    T('INNER TORUS REACTOR', lx, cy + u * 0.016 * lk, lf, OR, 'left', 'middle');
    FR(lx, cy + u * 0.03 * lk, lwid, Math.max(1, u * 0.003), OR);
    T('active', lx + lwid, cy + u * 0.052 * lk, lf, OR, 'right', 'middle');
    // callout over the panel's top-right corner (portrait: above it, from just right of the centre tick to the
    // right edge of the group, its lower edge just over the panel's)
    const bx = port ? cx + u * 0.03 : cx + u * 0.33,
      bw = port ? u * 0.485 : u * 0.33,
      bh = port ? u * 0.24 : u * 0.18,
      by = port ? cy - u * 0.43 - bh : y0 + u * 0.042,
      f1 = port
        ? Math.min(
            u * 0.075,
            fit('5th ANGEL:', z => FB(z, 800), bw - u * 0.04, 999, 0.9)
          )
        : u * 0.05,
      f2 = port
        ? Math.min(
            u * 0.05,
            fit('A.T.Field; extended', z => FB(z, 800), bw - u * 0.04, 999, 0.9)
          )
        : u * 0.033;
    FR(bx, by, bw, bh, '#000');
    X.strokeStyle = OR;
    X.lineWidth = Math.max(1.5, u * 0.005);
    X.strokeRect(bx, by, bw, bh);
    T('5th ANGEL:', bx + u * 0.02, by + bh * 0.34, FB(f1, 800), OR, 'left', 'middle', 0.9);
    T('A.T.Field; extended', bx + u * 0.02, by + bh * 0.74, FB(f2, 800), OR, 'left', 'middle', 0.9);
  }
});
