import { H, W, X, retarget } from '../core/canvas.js';
import { chance, cycle, mkOnce, ri, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FB, FC, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { cue } from '../audio/music.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24;

// map the unit square onto a screen quad (a projective map), so the panel can be drawn in steep perspective
function homog(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q,
    dx1 = x1 - x2,
    dx2 = x3 - x2,
    dy1 = y1 - y2,
    dy2 = y3 - y2,
    sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3,
    den = dx1 * dy2 - dx2 * dy1,
    g = (sx * dy2 - dx2 * sy) / den,
    h = (dx1 * sy - sx * dy1) / den,
    a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    d = y1 - y0 + g * y1,
    e = y3 - y0 + h * y3;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

// v4-S30: COOLANT CIRCULATION CYCLE, tilted ≈ −25° in steep perspective. A hard state machine: all five conduits
// FULL with mint digits, a 2–3 anime-frame blackout, then STOP in red with one conduit's header filled solid red and
// only its red digit left; then back. Sometimes opened by v4-S23a, the CIRCULATION PUMP chart whose seven low
// slab bars flicker through a fixed 4-state loop, one state per anime frame.
EV('coolant', { tv: 1.5, eoe: 1, rb: 0.8 }, 'tension', () => {
  const once = mkOnce(),
    tp = chance(0.4) ? rr(2.8, 3.6) : 0, // pump chart first, then a hard cut
    // FULL / blank / STOP / blank … with the stopping conduit chosen afresh each time
    seq = [];
  for (let t = tp, k = 0; t < 12; k++) {
    const full = k % 2 === 0,
      hold = full ? (k ? rr(1.3, 1.9) : rr(1.6, 2.4)) : rr(1.8, 2.4);
    seq.push({ t, full, hold, c: ri(0, 4) });
    t += hold + ri(2, 3) * AF;
  }
  // the pump chart's four fixed states: slabs above zero for each of the seven pumps
  const pump = Array.from({ length: 4 }, () => Array.from({ length: 7 }, () => ri(0, 3)));
  function pumpChart(lt) {
    const or = '#d2683f',
      mint = E.id === 'rb' ? '#70f0ff' : '#80ffce',
      u = H / 100,
      x0 = Math.min(W * 0.12, u * 16),
      zy = u * 84,
      su = u * 4.45, // one slab = 10 units
      st = pump[cycle(lt, 24, 4)];
    FR(0, 0, W, H, '#000');
    // ruler +150 … -30, the title over an orange rule
    X.strokeStyle = or;
    X.lineWidth = Math.max(1, u * 0.25);
    X.beginPath();
    X.moveTo(x0, 0);
    X.lineTo(x0, H);
    X.moveTo(x0 - u * 6, 0);
    X.lineTo(x0 - u * 6, H);
    for (let v = -30; v <= 150; v += 2) {
      const y = zy - (v / 10) * su;
      X.moveTo(x0 - u * (v % 10 ? 1.5 : 3), y);
      X.lineTo(x0, y);
    }
    X.moveTo(x0, u * 12);
    X.lineTo(W, u * 12);
    X.moveTo(x0, zy);
    X.lineTo(W, zy);
    X.stroke();
    for (let v = -30; v <= 150; v += 10)
      T((v > 0 ? '+' : '') + v, x0 - u * 3.4, zy - (v / 10) * su, FB(u * 1.6, 800), or, 'right', 'middle');
    T('CIRCULATION PUMP:REACTOR COOLANT', x0 + u * 2, u * 6.5, FB(u * 7.5, 900), or, 'left', 'middle', 0.8);
    const gap = u * 1.4,
      bw = (W - x0) / 6.6 - gap;
    for (let i = 0; i < 7; i++) {
      const x = x0 + u * 1.5 + i * (bw + gap);
      if (x > W) break;
      for (let k = -1; k < st[i]; k++) FR(x, zy - (k + 1) * su + u * 0.25, bw, su - u * 0.5, mint);
      X.strokeStyle = or;
      X.lineWidth = Math.max(1, u * 0.3);
      X.beginPath();
      X.roundRect ? X.roundRect(x, zy + su * 1.1, bw, u * 3.6, u * 0.8) : X.rect(x, zy + su * 1.1, bw, u * 3.6);
      X.stroke();
      T('PUMP:0' + (i + 1), x + bw / 2, zy + su * 1.1 + u * 1.9, FC(u * 2.8, 700), or, 'center', 'middle');
    }
  }
  const ptc = new Map(); // big type on the panel, drawn once per size into its own canvas (see ptxt)
  function cyclePanel(lt) {
    const rb = E.id === 'rb',
      or = '#e07030',
      mint = rb ? '#70f0ff' : '#80f0c0',
      red = '#d00818';
    let s = seq[0];
    for (const q of seq) if (lt >= q.t) s = q;
    const blank = lt >= s.t + s.hold,
      i0 = seq.indexOf(s);
    if (!s.full) once('stop' + i0, true, () => (sfx('down'), i0 === 1 && (cue('db'), sfx('alarm3'))));
    else if (i0) once('full' + i0, true, () => sfx('ok'));
    else once('tick' + Math.floor(lt * 1.3), true, () => chatS('tick', false));
    // the panel quad: short far side at the left, tall near side at the right, the whole thing rolled ≈ −25°
    const P = homog([
        [W * 0.06, H * 0.38],
        [W * 0.98, -H * 0.14],
        [W * 1.06, H * 0.97],
        [W * 0.15, H * 0.88],
      ]),
      p = (x, y) => P(x / 1000, y / 600);
    FR(0, 0, W, H, '#000');
    const poly = (pts, fill, stroke, lw) => {
      X.beginPath();
      pts.forEach(([x, y], k) => {
        const q = p(x, y);
        k ? X.lineTo(q[0], q[1]) : X.moveTo(q[0], q[1]);
      });
      X.closePath();
      if (fill) {
        X.fillStyle = fill;
        X.fill();
      }
      if (stroke) {
        X.strokeStyle = stroke;
        X.lineWidth = lw;
        X.stroke();
      }
    };
    const rect = (x, y, w, h, f, c, lw) =>
      poly(
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        f,
        c,
        lw
      );
    // text laid on the panel: the local affine of the projective map at the anchor
    const txt = (s, x, y, f, c, al = 'left', sx = 1) => {
      const a = p(x, y),
        b = p(x + 1, y),
        d = p(x, y + 1);
      X.save();
      X.transform(b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]);
      T(s, 0, 0, f, c, al, 'middle', sx);
      X.restore();
    };
    /* big type in the panel's full perspective. The local affine above is exact only at its anchor, so a glyph
       hundreds of units tall stood upright while the columns around it leaned and converged (owner: "the numbers
       seem to be at a different perspective"). Here the text is drawn flat into its own canvas (cached per string,
       colour and size), then laid onto the panel in a grid of small tiles, each with the local affine at its own
       corner, which follows the projective map closely. bw × bh is the text's box in panel units: centred on x for
       'center', starting at x for 'left'; y is its middle. */
    const ptxt = (s, x, y, f, c, al, sx, bw, bh, nx, ny) => {
      const a = p(x, y),
        b = p(x + 1, y),
        r = Math.min(6, Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.4), // texture px per panel unit
        key = [s, f, c, sx, bw, bh, r.toFixed(2)].join('|');
      let tx = ptc.get(key);
      if (!tx) {
        tx = document.createElement('canvas');
        tx.width = Math.max(2, Math.ceil(bw * r));
        tx.height = Math.max(2, Math.ceil(bh * r));
        const o = tx.getContext('2d'),
          back = retarget(o, tx.width, tx.height);
        try {
          o.setTransform(r, 0, 0, r, 0, 0);
          T(s, al === 'center' ? bw / 2 : 0, bh / 2, f, c, al, 'middle', sx);
        } finally {
          back();
        }
        if (ptc.size > 40) ptc.clear();
        ptc.set(key, tx);
      }
      const x0 = al === 'center' ? x - bw / 2 : x,
        y0 = y - bh / 2,
        du = bw / nx,
        dv = bh / ny,
        sw = tx.width / nx,
        sh = tx.height / ny;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const q0 = p(x0 + i * du, y0 + j * dv),
            q1 = p(x0 + (i + 1) * du, y0 + j * dv),
            q2 = p(x0 + i * du, y0 + (j + 1) * dv);
          X.save();
          X.transform((q1[0] - q0[0]) / sw, (q1[1] - q0[1]) / sw, (q2[0] - q0[0]) / sh, (q2[1] - q0[1]) / sh, q0[0], q0[1]);
          // each tile runs 3 texture px into its neighbours, so their soft edges overlap and no seam shows
          const ew = Math.min(sw + 3, tx.width - i * sw),
            eh = Math.min(sh + 3, tx.height - j * sh);
          X.drawImage(tx, i * sw, j * sh, ew, eh, 0, 0, ew, eh);
          X.restore();
        }
    };
    const lw = Math.max(1.5, H * 0.004);
    // pale yellow bezel stripes down both sides
    poly(
      [
        [-60, -260],
        [-36, -260],
        [-36, 760],
        [-60, 760],
      ],
      '#e8e890'
    );
    poly(
      [
        [1036, -260],
        [1064, -260],
        [1064, 760],
        [1036, 760],
      ],
      '#e8e890'
    );
    rect(0, -150, 470, 70, null, or, lw);
    txt('COOLANT CIRCULATION CYCLE', 18, -115, FB(44, 900), or, 'left', 0.8);
    for (let i = 0; i < 5; i++) {
      const x = i * 200,
        dead = !s.full && i === s.c;
      rect(x + 6, 0, 188, 600, null, or, lw);
      rect(x + 6, 0, 70, 34, null, or, lw);
      txt('No.' + (i + 1), x + 14, 18, FB(26, 900), or);
      rect(x + 6, 34, 188, 80, dead && !blank ? red : null, or, lw);
      if (!blank) {
        if (!dead) ptxt(s.full ? 'FULL' : 'STOP', x + 22, 62, FB(46, 900), s.full ? mint : red, 'left', 0.9, 168, 56, 4, 2);
        txt('CONDUIT', x + 22, 98, FC(20, 700), or);
        // huge condensed digits: all five while FULL, only the stopped conduit's in red
        if (s.full || dead) ptxt(String(i + 1), x + 100, 330, FB(330, 900), s.full ? mint : red, 'center', 0.62, 180, 300, 4, 10);
      }
    }
    // the base rails
    rect(-20, 600, 1040, 26, null, or, lw);
    rect(-20, 626, 1040, 26, null, or, lw);
  }
  return {
    dur: tp + 6.4,
    cam: null,
    draw(lt) {
      once('c', true, () => sfx('chatter'));
      if (lt < tp) pumpChart(lt);
      else {
        once('cut', true, () => sfx('stat'));
        cyclePanel(lt);
      }
    },
  };
});
