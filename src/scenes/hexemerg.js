import { H, W, X } from '../core/canvas.js';
import { R, chance, hash, mkOnce, pick, ri, rr } from '../core/util.js';
import { E } from '../core/era.js';
import { FC, MW, fontKey } from '../core/type.js';
import { FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v3-S24: lit coverage (%) of the wall on successive frames of the flicker; the 3s are whole-wall dropouts
const COVER = [21, 47, 47, 48, 39, 19, 38, 38, 35, 55, 44, 66, 66, 44, 3, 68, 3, 3, 41, 43, 40];
const S3 = Math.sqrt(3);

// EMERGENCY hex wall (v1-S23–S24, v3-S02, v3-S23–S24). Each arc plays the reference at its real speed, on the
// anime-frame grid: cells pop in out of black 1–3 per frame, switching LIT ↔ STATIC; then every cell re-rolls
// every frame with whole-wall dropouts; then the whole wall alternates every frame. Arcs repeat with a new
// build order, cutting between two fixed framings as the reference reframes once.
EV('hexemerg', { tv: 2.4, eoe: 2.2, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    // v1/v3-S23: steep perspective, wall receding to the left and rolled; v3-S02: flat wall rolled about −12°
    steep = chance(0.72),
    dur = 9;
  // four cels of dark-red TV static (≈#430306 on average, dots up to #c02030); cel 2 is brighter, cel 3 darker
  const NS = 192,
    noise = [0.7, 0.7, 0.6, 0.8].map(th => {
      const c = document.createElement('canvas');
      c.width = c.height = NS;
      const g = c.getContext('2d'),
        im = g.createImageData(NS, NS);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = R(),
          on = v > th,
          q = R();
        im.data[i] = on ? 110 + 110 * q : 12 + 40 * q;
        im.data[i + 1] = on ? 8 + 26 * q : 2;
        im.data[i + 2] = on ? 16 + 34 * q : 4;
        im.data[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return c;
    });
  let pats = null;
  /* A lit cell's dark ▲ EMERGENCY ▼, drawn once into a picture (in the cell's own units, at the finest scale any
     cell shows it) and laid on each cell by that cell's transform. Set as text under every cell's own skew, the
     glyphs were rasterised separately per cell, and at 4K a flashing wall overflowed the GPU's glyph cache (1% low
     127 fps). */
  let mark = null;
  const markPic = s => {
    const key = s.toFixed(2) + E.id + fontKey();
    if (mark && mark.key === key) return mark.c;
    const c = document.createElement('canvas'),
      g = c.getContext('2d');
    c.width = Math.ceil(220 * s);
    c.height = Math.ceil(164 * s);
    g.setTransform(s, 0, 0, s, 110 * s, 82 * s);
    g.fillStyle = '#1a0005';
    for (const d of [-1, 1]) tri(g, d);
    const f = FC(34, 700),
      tw = MW('EMERGENCY', f);
    g.font = f;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.translate(0, 1.5);
    g.scale(Math.min(1.35, 138 / tw), 1);
    g.fillText('EMERGENCY', 0, 0);
    mark = { key, c };
    return c;
  };

  // a framing maps wall coordinates (flat-topped hexes of radius 1) to the screen
  function framing(close) {
    const ox = rr(-1, 1),
      oy = rr(-1, 1);
    if (!steep) {
      const s = H * (close ? 0.15 : 0.12) * rr(0.95, 1.05),
        a = -0.21 + rr(-0.03, 0.03),
        ca = Math.cos(a),
        sa = Math.sin(a);
      return (u, v) => {
        const x = (u + ox) * s,
          y = (v + oy) * s;
        return [W / 2 + x * ca - y * sa, H / 2 + x * sa + y * ca];
      };
    }
    // one-point perspective: the pivot (wall x = 0) sits at the right edge, hexes there are `sr` of the
    // height tall and shrink to `ratio` of that at the left edge (v1-S24: ≈45 % → ≈12 %)
    const sr = (close ? 0.6 : 0.45) * rr(0.95, 1.08),
      ratio = close ? 0.36 : 0.27,
      ang = -rr(0.36, 0.48),
      D = 6,
      F = ((sr * H) / S3) * D,
      span = W * 1.1,
      // the scale falls linearly towards the vanishing point, which lies span/(1−ratio) left of the pivot
      tT = F / (span / (1 - ratio)),
      sT = tT / Math.sqrt(1 + tT * tT),
      kT = Math.sqrt(1 - sT * sT),
      px = W * 0.52,
      py = H * (close ? 0.02 : 0),
      ca = Math.cos(ang),
      sa = Math.sin(ang);
    return (u, v) => {
      const a = u + ox,
        z = Math.max(0.05, D - a * sT),
        rx = px + (F * a * kT) / z,
        ry = py + (F * (v + oy)) / z;
      // roll about the screen centre
      return [W / 2 + rx * ca - ry * sa, H / 2 + rx * sa + ry * ca];
    };
  }

  /* the cells a framing puts on screen, with each cell's local affine frame (hex radius = 100 units) for its word
     and arrows, and its outline: the corners of a hex 8 % smaller than the cell, put through the framing itself.
     The outline used to be drawn in the local affine too, which is exact only at the centre, so in the steep
     framings neighbouring edges drifted apart or together; now the gap is the same all over the wall (owner) */
  function cellsFor(P) {
    const out = [];
    for (let i = -80; i <= 12; i++)
      for (let j = -40; j <= 40; j++) {
        const u = i * 1.5,
          v = j * S3 + (i & 1 ? S3 / 2 : 0),
          p0 = P(u, v),
          // px per local unit = px per 0.01 wall unit
          pu = P(u + 0.01, v),
          pv = P(u, v + 0.01),
          a = pu[0] - p0[0],
          b = pu[1] - p0[1],
          c = pv[0] - p0[0],
          d = pv[1] - p0[1],
          rp = Math.max(Math.hypot(a, b), Math.hypot(c, d)) * 100; // the cell's radius in px
        if (rp < 4 || rp > H * 1.6) continue;
        if (p0[0] < -rp || p0[0] > W + rp || p0[1] < -rp || p0[1] > H + rp) continue;
        const hx = [];
        for (let k = 0; k < 6; k++)
          hx.push(P(u + 0.92 * Math.cos((k * Math.PI) / 3), v + 0.92 * Math.sin((k * Math.PI) / 3)));
        out.push({ x: p0[0], y: p0[1], m: [a, b, c, d], rp, u, v, hx });
      }
    return out;
  }

  // arcs: build → per-cell flicker → whole-wall alternation, then a 1–2 frame cut to black
  const arcs = [];
  let t0 = 0,
    close = steep ? chance(0.5) : false;
  while (t0 < dur) {
    const P = framing(close),
      cells = cellsFor(P),
      n = cells.length,
      sx = steep ? 1 : 0;
    // v1: spreading from upper-right to the left and down; v3-S02: scattered, starting top-left
    const key = cells.map(c =>
      steep ? ((W - c.x) / W) * 0.75 + (c.y / H) * 0.35 + R() * 0.3 : (c.x / W) * 0.45 + (c.y / H) * 0.45 + R() * 0.6
    );
    const ord = cells.map((_, i) => i).sort((a, b) => key[a] - key[b]),
      birth = new Int16Array(n);
    // start on black with 1 lit + 1 static cell, then 1–3 more per anime frame (flat wall: all lit, ≈7 frames)
    let k = 1,
      q = 2;
    ord.forEach((ci, r) => {
      if (r < 2) return void (birth[ci] = 0);
      birth[ci] = k;
      if (--q <= 0) {
        k++;
        q = sx ? pick([1, 2, 2, 3]) : Math.max(1, Math.round((n / 7) * rr(0.5, 1.5)));
      }
    });
    const B = k + (sx ? 1 : 8),
      // build-phase state per frame: sticky LIT/STATIC with a few cells switching each frame
      bst = [],
      cur = new Uint8Array(n);
    ord.forEach((ci, r) => (cur[ci] = sx && r && (r === 1 || chance(0.3)) ? 2 : 1));
    for (let f = 0; f < B; f++) {
      if (sx) for (let i = 0; i < n; i++) if (birth[i] < f && chance(0.2)) cur[i] = cur[i] === 1 ? 2 : 1;
      bst.push(cur.slice());
    }
    const FL = ri(16, 24),
      WF = ri(6, 9) & ~1,
      len = B + FL + WF + ri(1, 2);
    arcs.push({ t0, cells, birth, bst, B, FL, WF, len, co: ri(0, COVER.length - 1), sd: R() * 1000 });
    t0 += len / 24;
    close = !close;
  }

  return {
    dur,
    cam: steep ? null : undefined,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (!pats) pats = noise.map(c => X.createPattern(c, 'repeat'));
      once('k', true, () => sfx('klaxon'));
      let ai = 0;
      while (ai < arcs.length - 1 && lt >= arcs[ai + 1].t0) ai++;
      const a = arcs[ai],
        fi = Math.floor(lt * 24),
        k = Math.floor((lt - a.t0) * 24);
      if (k >= a.B + a.FL + a.WF) return; // the cut between arcs
      const base = X.getTransform(),
        g = Math.max(1, H / 540), // noise grain in px, constant across the wall
        n = a.cells.length,
        bs = Math.hypot(base.a, base.b);
      // the finest scale a cell of this framing shows the mark at, in device pixels per unit (at most 8)
      if (a.ms === undefined || a.bs !== bs) {
        a.bs = bs;
        a.ms = Math.min(
          8,
          bs * Math.max(...a.cells.map(({ m }) => Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]))))
        );
      }
      const mk = markPic(a.ms);
      let mode = 0,
        cov = 0,
        lone = -1;
      if (k < a.B) mode = 0;
      else if (k < a.B + a.FL) {
        mode = 1;
        cov = COVER[(a.co + k - a.B) % COVER.length] / 100;
        // v3-S24 dropouts: everything STATIC except one small lit cell
        if (cov < 0.05) lone = Math.floor(hash(a.sd + k) * n);
      } else {
        mode = 2;
        once('w' + ai, true, () => sfx('alarm'));
        // v1-S24: whole wall alternates every frame; the static frames keep a single lit cell in a new place
        if ((k - a.B - a.FL) % 2) lone = Math.floor(hash(a.sd + k * 3.1) * n);
      }
      if (mode === 0 && k > 0 && a.birth.some(b => b === k)) chatS('relay');
      const nz = mode === 2 ? (lone >= 0 ? (Math.floor(k / 2) % 2 ? 2 : 3) : 0) : fi % 2;
      for (let i = 0; i < n; i++) {
        const c = a.cells[i];
        let st;
        if (mode === 0) {
          if (a.birth[i] > k) continue;
          st = a.bst[k][i];
        } else if (lone >= 0) st = i === lone ? 1 : 2;
        else if (mode === 1) st = hash(i * 12.9898 + (a.sd + k) * 78.233) < cov ? 1 : 2;
        else st = hash(i * 7.31 + a.sd + k) < 0.08 ? 2 : 1;
        const [m0, m1, m2, m3] = c.m;
        X.save();
        X.beginPath();
        c.hx.forEach(([x, y], k) => (k ? X.lineTo(x, y) : X.moveTo(x, y)));
        X.closePath();
        if (st === 1) {
          X.fillStyle = '#c4121c'; // ≈#ec1f30 once the CRT glow has lifted it
          X.fill();
          X.transform(m0, m1, m2, m3, c.x, c.y);
          X.drawImage(mk, -110, -82, 220, 164);
          X.restore();
        } else {
          X.clip();
          X.setTransform(base);
          // a new crop of the static every anime frame
          const h1 = hash(i * 3.7 + fi * 1.13),
            h2 = hash(i * 5.3 + fi * 2.71);
          X.translate(c.x - c.rp, c.y - c.rp);
          X.scale(g, g);
          X.translate(-h1 * NS, -h2 * NS);
          X.fillStyle = pats[nz];
          X.fillRect(h1 * NS, h2 * NS, (c.rp * 2) / g + 2, (c.rp * 2) / g + 2);
          X.restore();
        }
      }
    },
  };
});

// the black ▲ above the word and ▼ below it, pointing away from it
function tri(g, d) {
  g.beginPath();
  g.moveTo(0, d * 78);
  g.lineTo(25, d * 36);
  g.lineTo(-25, d * 36);
  g.closePath();
  g.fill();
}
