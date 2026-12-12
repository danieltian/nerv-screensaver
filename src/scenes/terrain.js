import { H, VM, W, X, retarget } from '../core/canvas.js';
import { putLayer, viewKey } from '../core/layer.js';
import { E } from '../core/era.js';
import { R, TAU, flip, hash, mkOnce, n2, pad, ri, rr } from '../core/util.js';
import { FT, T } from '../core/type.js';
import { FR, L } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S34–S41: TV static, then a contour terrain whose lines fan from a pinch point at the left edge into a bowl; a
   0.2 s hold, then a triple needle spike pops in within one anime frame and holds. The arc plays three times a
   showing on fresh terrain. The footage reveals the picture with a hard-edged top-to-bottom wipe through the static;
   the owner found that read as an overlay sliding off, so ours tunes in like a set finding the signal: full static,
   then the picture appears through static that thins out field by field, rolling vertically (with the dark blanking
   bar at the wrap) and settling, with a few bands of heavier interference tearing across it. */
const CYC = 3.65,
  ROLL0 = 6 / 60, // static only
  ROLL = 24 / 60, // the lock-in
  POP = ROLL0 + ROLL + 0.2, // spike: one field small, then full
  SPLIT = 0.55; // line families: radiating fan and bowl above, steep diagonals below

EV('terrain', { tv: 1.6, eoe: 1.2, rb: 1.4 }, 'plan', () => {
  const once = mkOnce(),
    nl = 56,
    // four pre-drawn static cels at ~320 px across (the reference grain), re-picked every field
    nw = 320,
    nh = Math.max(2, Math.round((320 * H) / Math.max(1, W))),
    cels = Array.from({ length: 4 }, () => {
      const c = document.createElement('canvas');
      c.width = nw;
      c.height = nh;
      const g = c.getContext('2d'),
        im = g.createImageData(nw, nh);
      for (let i = 0; i < nw * nh; i++) {
        const v = R() < 0.58 ? 190 + R() * 65 : R() * 50;
        im.data[i * 4] = v * 0.96;
        im.data[i * 4 + 1] = v;
        im.data[i * 4 + 2] = v * 0.96;
        im.data[i * 4 + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return c;
    }),
    // one set of terrain parameters per run of the arc
    runs = Array.from({ length: 6 }, () => ({
      xp: rr(0.02, 0.05),
      yp: rr(0.34, 0.42),
      dip: rr(0.2, 0.27),
      sd: rr(0, 99),
      xs: rr(0.45, 0.6),
      os: SPLIT * rr(0.8, 0.9), // the bowl-bottom lines carry the needles
      reds: Array.from({ length: 6 }, (_, i) => [
        i < 3 ? rr(0.02, 0.3) : rr(0.62, 1),
        rr(-0.12, 0.12),
        rr(0, 0.4),
        rr(0.55, 1.05),
        ri(10, 99),
      ]),
    })),
    geo = [];
  // the line family: y(s, o) for s along the line (0 = pinch) and o across the family (0 = top)
  function build(q) {
    const r = runs[q],
      x0 = W * r.xp,
      y0 = H * r.yp,
      xsW = W * r.xs,
      xs = [];
    for (let x = x0; x < W + 8; x += Math.max(2, W / 380)) if (Math.abs(x - xsW) > W * 0.035) xs.push(x);
    for (let x = xsW - W * 0.035; x <= xsW + W * 0.035; x += Math.max(0.5, W / 2400)) xs.push(x);
    xs.sort((a, b) => a - b);
    // upper lines radiate from the pinch and sag into the bowl before rising at the right; the lower lines are
    // steep wavy diagonals that start off the left edge (v1 #1715)
    const Y = (s, o) => {
      const x = r.xp + s * (1 - r.xp),
        wav = 0.014 * n2(x * 10 + r.sd, o * 9) + 0.005 * n2(x * 27 + r.sd, o * 23);
      if (o < SPLIT) {
        const u = o / SPLIT,
          m = -1.5 + u * 2.3,
          bowl = r.dip * Math.exp(-(((u - 0.78) / 0.24) ** 2)) * Math.sin(Math.PI * Math.min(1, s / 0.95)) ** 1.4,
          rise = 0.2 * Math.max(0, Math.min(1, (x - 0.55) / 0.45)) ** 1.5 * Math.min(1, u * 1.6);
        return H * (r.yp + (u - 0.5) * 0.012 + m * s * 0.62 + bowl - rise + wav * Math.min(1, s * 4));
      }
      const w = (o - SPLIT) / (1 - SPLIT);
      return H * (r.yp + 0.1 + w * 0.66 + 0.44 * x - 0.06 * Math.sin(Math.PI * x) + wav);
    };
    const lines = [];
    for (let i = 0; i < nl; i++) {
      const o = i / (nl - 1),
        P = new Float32Array(xs.length * 2);
      xs.forEach((x, k) => {
        P[k * 2] = x;
        P[k * 2 + 1] = Y((x - x0) / (W - x0), o);
      });
      lines.push(P);
    }
    // the base of the needles: where the bowl-bottom line crosses the spike's x
    const ss = (xsW - x0) / (W - x0),
      reds = r.reds.map(([o, tilt, a, b, n]) => {
        const P = [];
        for (let s = a; s <= b; s += 0.01) P.push([x0 + s * (W - x0), Y(s, o) + tilt * H * (s - a)]);
        return [P, n];
      });
    geo[q] = { lines, reds, xsW, base: Y(ss, r.os), x0 };
  }
  /* The picture only changes when the needle pops, so it is drawn into a canvas of its own in two states, before
     the spike and with it (the flickering drop line is drawn live on top), and each frame is a copy. Drawing its
     56 long contours every frame, twice while it rolled in, held the scene near 55 fps on a 2× display. Only the
     current run's two stills are kept. A still is the canvas's own pixels, under its root transform: when the canvas
     holds only part of the screen (core/canvas.js, the view) it holds only that part, so it can't roll; the rolling
     picture is then drawn directly. */
  let pic = { q: -1, s: [] };
  const still = (G, r, rb, cy, q, m) => {
    const c = X.canvas,
      key = viewKey();
    if (pic.q !== q) pic = { q, s: [] };
    const o0 = pic.s[m];
    if (o0 && o0.width === c.width && o0.height === c.height && o0.k === key) return o0;
    const o = document.createElement('canvas');
    o.width = c.width;
    o.height = c.height;
    o.k = key;
    const g = o.getContext('2d'),
      back = retarget(g, W, H, VM);
    try {
      g.setTransform(...VM);
      picture(G, r, rb, m ? POP + 0.1 : 0, cy);
    } finally {
      back();
    }
    return (pic.s[m] = o);
  };
  // the canvas holds the whole screen
  const whole = () => !VM[4] && !VM[5] && VM[0] * W <= X.canvas.width + 1e-6;
  return {
    dur: 11,
    draw(lt) {
      const cy = Math.floor(lt / CYC),
        q = cy % runs.length,
        s = lt - cy * CYC,
        fld = Math.floor(lt * 60);
      once('st' + cy, true, () => sfx('stat'));
      const noise = () => {
        X.imageSmoothingEnabled = true;
        const m = Math.min(16, nh / 4);
        X.drawImage(cels[fld % 4], hash(fld) * m, hash(fld + 0.5) * m, nw - m, nh - m, 0, 0, W, H);
      };
      if (s < ROLL0) {
        noise();
        return;
      }
      if (!geo[q]) build(q);
      const G = geo[q],
        r = runs[q],
        // lock-in progress, stepped per field; the vertical hold settles as it nears 1
        ph = Math.min(1, Math.floor((s - ROLL0) * 60 + 1) / (ROLL * 60)),
        roll = ph < 1 ? Math.round((1 - ph) ** 2 * H * 0.7) : 0,
        rb = E.id === 'rb';
      FR(0, 0, W, H, '#041a03');
      const pk = s < POP ? 0 : s < POP + 1 / 60 ? 0.15 : 1;
      if (pk === 0.15) picture(G, r, rb, s, cy); // the one field of a small bump, drawn live
      else {
        if (roll && !whole())
          for (const off of [roll, roll - H]) {
            X.save();
            X.translate(0, off);
            X.beginPath();
            X.rect(0, 0, W, H);
            X.clip();
            picture(G, r, rb, pk ? POP + 0.1 : 0, cy);
            X.restore();
          }
        else {
          const im = still(G, r, rb, cy, q, pk ? 1 : 0);
          if (roll) for (const off of [roll, roll - H]) X.drawImage(im, 0, off, W, H);
          else putLayer(im);
        }
        if (pk) dropLine(G, s);
      }
      if (roll) FR(0, roll - H * 0.035, W, H * 0.035, '#000'); // the blanking bar where the rolling picture wraps
      if (ph < 1) {
        // static over the picture, thinning out (with a flutter), and bands of heavier interference
        X.save();
        X.globalAlpha = Math.min(1, (0.12 + (1 - ph) * 0.88) * (0.8 + 0.2 * hash(fld * 1.7)));
        noise();
        X.globalAlpha = Math.min(1, 1.3 * (1 - ph));
        for (let b = 0; b < 3; b++) {
          const y = hash(fld * 2.3 + b) * H,
            h = H * (0.015 + hash(fld * 3.1 + b) * 0.06);
          X.save();
          X.beginPath();
          X.rect(0, y, W, h);
          X.clip();
          noise();
          X.restore();
        }
        X.restore();
      }
    },
  };

  function picture(G, r, rb, s, cy) {
    // spike: one field of a small bump, then full height (v1 #1701 → #1702)
    const pk = s < POP ? 0 : s < POP + 1 / 60 ? 0.15 : 1;
    if (pk) once('pk' + cy, true, () => sfx('field'));
    const amp = Math.max(H * 0.3, G.base - H * 0.08) * pk, // the centre needle reaches y ≈ 8 %
      nx = [
        [0, 1],
        [-0.02, 0.55],
        [0.02, 0.48],
      ],
      nwid = W * 0.004;
    X.strokeStyle = rb ? '#a4ff40' : '#70e080';
    X.lineWidth = Math.max(1, W * 0.0015);
    X.lineJoin = 'round';
    G.lines.forEach((P, i) => {
      const o = i / (nl - 1),
        a = amp * Math.exp(-(((o - r.os) / 0.035) ** 2));
      X.beginPath();
      for (let k = 0; k < P.length; k += 2) {
        let y = P[k + 1];
        if (a > 0.5) {
          const dx = P[k] - G.xsW;
          if (Math.abs(dx) < W * 0.035)
            for (const [ox, h] of nx) y -= a * h * Math.exp(-(((dx - ox * W) / nwid) ** 2));
        }
        k ? X.lineTo(P[k], y) : X.moveTo(P[k], y);
      }
      X.stroke();
    });
    // ~6 red contours crossing the green ones, with tiny numerals and tick clusters
    X.strokeStyle = '#c83040';
    X.lineWidth = Math.max(1, W * 0.0013);
    const nf = FT(Math.max(6, H * 0.014));
    G.reds.forEach(([P, n]) => {
      X.beginPath();
      P.forEach(([x, y], k) => (k ? X.lineTo(x, y) : X.moveTo(x, y)));
      X.stroke();
      const [x, y] = P[Math.min(P.length - 1, 3)];
      for (let t = 0; t < 4; t++) L(x + t * H * 0.008, y - H * 0.012, x + t * H * 0.008, y + H * 0.004);
      T(pad(n, 3), x + H * 0.04, y - H * 0.006, nf, '#c83040', 'left', 'bottom');
    });
    // white crosses: two columns near the edges, four rows
    X.strokeStyle = '#e0e0d0';
    X.lineWidth = Math.max(1, W * 0.0014);
    const cs = Math.min(W, H) * 0.018;
    for (const cx of [0.12, 0.89])
      for (const cy of [0.09, 0.38, 0.66, 0.93]) {
        L(W * cx - cs, H * cy, W * cx + cs, H * cy);
        L(W * cx, H * cy - cs, W * cx, H * cy + cs);
      }
  }
  // a red drop line from the peak flickers on a few frames after the pop (v1 #1722–1729)
  function dropLine(G, s) {
    if (s > POP + 0.35 && flip(s, 12)) {
      const x = G.xsW + W * 0.03;
      X.strokeStyle = '#d83040';
      L(x, H * 0.06, x, G.base + H * 0.06);
      X.beginPath();
      X.arc(x, G.base + H * 0.07, H * 0.008, 0, TAU);
      X.stroke();
      for (let t = 1; t < 6; t++) L(x - H * 0.006, H * 0.06 + t * H * 0.08, x + H * 0.006, H * 0.06 + t * H * 0.08);
    }
  }
});
