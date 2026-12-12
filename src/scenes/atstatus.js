import { H, W, X } from '../core/canvas.js';
import { TAU, hash, mkOnce, pick, rr, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FX, MW, T } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// A.T. Field status cross grid (v2-S01a). Two stills swap A2 B2 A2 B1 (anime frames): A is the cross lattice and
// rulers; B adds the edge-cropped status rows and the unit box. Grey interference ripples spread from the middle
// in about half a second, redrawn on every swap; each ripple arc restarts with new lobes.
EV('atstatus', { tv: 1.8, eoe: 1, rb: 1.3 }, 'plan', () => {
  const once = mkOnce(),
    dur = 10,
    unit = pick(['EVA-13', 'EVA-13', 'EVA-13', 'EVA-05', 'EVA-08', 'EVA-02']),
    rb = E.id === 'rb',
    C = rb
      ? { x: A('r', 0.9), l: A('a'), ru: A('g', 0.8), mj: A('g'), bx: A('a'), bf: 'rgba(70,6,24,.92)' }
      : { x: '#d8644c', l: '#ee9074', ru: '#90c8a0', mj: '#7cf0a0', bx: '#f59a68', bf: '#5a0a00' },
    // faint dark-red patches in the black
    patches = Array.from({ length: 4 }, () => [rr(0, 1), rr(0.15, 0.85), rr(0.15, 0.35)]),
    // ripple arcs: grey dashed rings appear ≈0.3 s in and reach the edges ≈0.9 s in; two lobes (figure-8)
    ripples = [];
  for (let t = 0; t < dur;) {
    const len = rr(1.1, 1.45),
      d = rr(0.14, 0.24),
      cy = rr(0.42, 0.58);
    ripples.push({ t0: t, len, a: [0.5 - d + rr(-0.04, 0.04), cy], b: [0.5 + d * rr(0.6, 1.1), cy + rr(-0.06, 0.06)] });
    t += len;
  }
  return {
    dur,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      // u: the lattice's unit, the screen height. Portrait sizes it from the width instead (a 4:3 picture's
      // spacing across it) and runs more rows of crosses down the screen, as landscape runs more columns.
      const port = W < H,
        u = port ? Math.min(H, W * 0.95) : H;
      for (const [px, py, pr] of patches) {
        const g = X.createRadialGradient(px * W, py * H, 0, px * W, py * H, pr * H);
        g.addColorStop(0, 'rgba(58,8,6,.3)');
        g.addColorStop(1, 'rgba(58,8,6,0)');
        X.fillStyle = g;
        X.fillRect(px * W - pr * H, py * H - pr * H, pr * H * 2, pr * H * 2);
      }
      const k = Math.floor(lt * 24),
        // A2 B2 A2 B1: the label layer is the B still
        B = !strobe((k % 7) + 0.5, 1, [2, 2, 2, 1], true, false),
        // which still is up (a new index on every swap), for the ±1 px jitter and the ripple redraw
        sw = Math.floor(k / 7) * 4 + [0, 0, 1, 1, 2, 2, 3][k % 7],
        jx = Math.round(hash(sw * 1.7) * 2 - 1),
        jy = Math.round(hash(sw * 2.3) * 2 - 1),
        ts = (Math.floor(k / 7) * 7 + [0, 0, 2, 2, 4, 4, 6][k % 7]) / 24; // time of the current still
      // ripple
      let ri = 0;
      while (ri < ripples.length - 1 && ts >= ripples[ri + 1].t0) ri++;
      const rp = ripples[ri],
        rt = ts - rp.t0;
      if (rt > 0.3) {
        if (ri === 0) once('f', true, () => sfx('field'));
        else once('r' + ri, true, () => chatS('relay'));
        const Rm = Math.hypot(W, H),
          R0 = W * 0.15,
          Rr = rt < 0.44 ? R0 * ((rt - 0.3) / 0.14) : R0 + (Rm - R0) * Math.min(1, (rt - 0.44) / 0.46),
          sp = u * 0.05;
        X.strokeStyle = 'rgba(122,110,106,.9)';
        X.lineWidth = Math.max(1, u * 0.0028);
        X.setLineDash([u * 0.007, u * 0.016]);
        X.lineDashOffset = -sw * u * 0.004;
        for (const [cx, cy] of [rp.a, rp.b]) {
          X.beginPath();
          for (let r = Rr; r > sp * 0.5; r -= sp) {
            X.moveTo(cx * W + r, cy * H);
            X.arc(cx * W, cy * H, r, 0, TAU);
          }
          X.stroke();
        }
        X.setLineDash([]);
      }
      X.save();
      X.translate(jx, jy);
      // rulers along the top and bottom, ticks pointing inwards (portrait: kept just inside the status rows)
      const ry0 = port ? H * 0.008 + u * 0.092 : H * 0.1,
        ry1 = port ? H * 0.992 - u * 0.082 : H * 0.91;
      ruler(ry0, 1);
      ruler(ry1, -1);
      // hollow outlined plus crosses on a staggered lattice: 3 / 4 (edge-cut) / 3 at a 4:3 picture's spacing
      const p = u * 0.4,
        L = u * 0.093,
        a = u * 0.013,
        fs = u * 0.032;
      X.strokeStyle = C.x;
      X.lineWidth = Math.max(1.5, u * 0.0042);
      const nx = Math.ceil(W / 2 / p) + 1;
      for (const [row, y, off] of port
        ? rows(H * 0.51, u * 0.23, Math.min(H * 0.51 - ry0, ry1 - H * 0.51) - u * 0.05 - L)
        : [
            ['α', 0.28, 0],
            ['β', 0.51, 0.5],
            ['γ', 0.74, 0],
          ])
        for (let n = -nx; n <= nx; n++) {
          const cx = W / 2 + (n + off) * p,
            cy = port ? y : H * y;
          if (cx < -L || cx > W + L) continue;
          plus(cx, cy, L, a);
          const s = row + (n < 0 ? '-0' + -n : n > 0 ? '+0' + n : '±00');
          T(s, cx + a + H * 0.008, cy - L * 0.56, FB(fs, 800), C.l, 'left', 'middle', 0.85);
        }
      if (B) {
        // the label layer: status rows cut by the screen edges, and the unit box between β-01 and β±00
        // (portrait: a whole box in the middle of each row, cut ones either side)
        const bh = u * 0.075,
          bw = u * 0.46,
          gap = u * 0.025,
          bx = port ? W / 2 - bw / 2 - Math.ceil((W / 2 - bw / 2) / (bw + gap)) * (bw + gap) : -bw * 0.62;
        [
          [H * 0.008, 5, bx],
          [H * 0.992 - bh, 9, bx],
        ].forEach(([y, u0, x0]) => {
          for (let i = 0; x0 + i * (bw + gap) < W; i++) {
            const s = 'A.T.FIELD STATUS: EVA-' + String(u0 + i).padStart(2, '0');
            sbox(s, x0 + i * (bw + gap), y, bw, bh, C);
          }
        });
        const f = FB(bh * 0.62, 900),
          uw = MW(unit, f) * 0.85 + bh * 0.6;
        sbox(unit, W / 2 - uw / 2, H * 0.51 - bh / 2, uw, bh, C);
      }
      X.restore();

      function ruler(y, d) {
        X.strokeStyle = C.ru;
        X.lineWidth = Math.max(1.5, u * 0.004);
        X.beginPath();
        X.moveTo(0, y);
        X.lineTo(W, y);
        X.stroke();
        // a tall green tick under every cross column, short white ones every eighth between
        const st = u * 0.05,
          n = Math.ceil(W / st / 2) + 1;
        for (let i = -n; i <= n; i++) {
          const x = W / 2 + i * st;
          if (i % 8 === 0) {
            X.strokeStyle = C.mj;
            X.lineWidth = Math.max(2, u * 0.005);
            X.beginPath();
            X.moveTo(x, y);
            X.lineTo(x, y + d * u * 0.03);
            X.stroke();
          } else {
            X.strokeStyle = 'rgba(230,240,230,.8)';
            X.lineWidth = Math.max(1, u * 0.0025);
            X.beginPath();
            X.moveTo(x, y);
            X.lineTo(x, y + d * u * (i % 4 ? 0.011 : 0.018));
            X.stroke();
          }
          FR(x + st / 2 - 1, y + d * u * 0.005 - 1, 2, 2, 'rgba(230,240,230,.55)');
        }
      }
    },
  };
});

// portrait lattice rows: β (offset half a step) at mid, then α / γ, and on outwards through the Greek alphabet as
// far as `half` reaches; the spacing stretches or closes up a little so the outer rows meet the rulers. Rows are
// [name, y in px, offset].
const GK = 'αβγδεζηθικλμνξοπρστυφχψω';
function rows(mid, sp0, half) {
  const n = Math.max(1, Math.round(half / sp0)),
    sp = Math.min(sp0 * 1.3, half / n),
    out = [];
  for (let j = -n; j <= n; j++) out.push([GK[(((1 + j) % 24) + 24) % 24], mid + j * sp, j % 2 ? 0 : 0.5]);
  return out;
}
// outline of a thick plus, as the reference draws its crosses (double line, not a single stroke)
function plus(cx, cy, L, a) {
  const P = [
    [-a, -L],
    [a, -L],
    [a, -a],
    [L, -a],
    [L, a],
    [a, a],
    [a, L],
    [-a, L],
    [-a, a],
    [-L, a],
    [-L, -a],
    [-a, -a],
  ];
  X.beginPath();
  P.forEach(([x, y], i) => (i ? X.lineTo(cx + x, cy + y) : X.moveTo(cx + x, cy + y)));
  X.closePath();
  X.stroke();
}
// rounded status box: dark-red fill, orange outline and heavy condensed caps
function sbox(s, x, y, w, h, C) {
  const c = h * 0.28;
  X.beginPath();
  X.moveTo(x + c, y);
  X.arcTo(x + w, y, x + w, y + h, c);
  X.arcTo(x + w, y + h, x, y + h, c);
  X.arcTo(x, y + h, x, y, c);
  X.arcTo(x, y, x + w, y, c);
  X.closePath();
  X.fillStyle = C.bf;
  X.fill();
  X.strokeStyle = C.bx;
  X.lineWidth = Math.max(1.5, h * 0.06);
  X.stroke();
  const f = FX(s, h * 0.66, 700),
    tw = MW(s, f);
  T(s, x + w / 2, y + h * 0.54, f, C.bx, 'center', 'middle', Math.min(1, (w - h * 0.5) / tw));
}
