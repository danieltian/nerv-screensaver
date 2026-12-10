import { H, W, X } from '../core/canvas.js';
import { chance, clamp, hash, mkOnce, pick, ri, rr, strobe } from '../core/util.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// palettes sampled from the frames: v1-S22 die, v3-S21 boil, v1-S48–S63 green
const PAL = {
  die: { bg: '#521404', mid: '#7a240a', hi: '#a43a14', dk: '#300202' },
  boil: { bg: '#5e1806', mid: '#7e220a', hi: '#a63c12', dk: '#3a0404' },
  green: { bg: '#164428', mid: '#2a6a40', hi: '#5cc898', dk: '#052a10' },
};

/* One square-ish chip-die / circuit tile that wraps both ways: logic blocks (bar clusters, cell grids, pads),
   bus bundles with 45° jogs, blotchy translucent patches and a few pale triangles. Drawn small; scaling it up to
   the screen gives the soft look of the filmed artwork. u is one 160th of the tile width. */
function tile(w, h, P) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d'),
    u = w / 160,
    // call fn at the element's place and at each wrapped copy that shows on the tile
    wr = (x, y, bw, bh, fn) => {
      for (const ox of [-w, 0, w])
        for (const oy of [-h, 0, h])
          if (x + ox < w && x + ox + bw > 0 && y + oy < h && y + oy + bh > 0) fn(x + ox, y + oy);
    };
  g.fillStyle = P.bg;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const bw = rr(10, 60) * u,
      bh = rr(10, 60) * u,
      col = pick([P.hi, P.dk, P.dk, P.mid]),
      a = rr(0.15, 0.4);
    wr(rr(0, w), rr(0, h), bw, bh, (x, y) => {
      g.globalAlpha = a;
      g.fillStyle = col;
      g.fillRect(x, y, bw, bh);
    });
  }
  g.globalAlpha = 1;
  // logic blocks
  for (let i = 0; i < 70; i++) {
    const bw = rr(6, 34) * u,
      bh = rr(5, 34) * u,
      kind = pick(['v', 'v', 'h', 'grid', 'dots', 'solid']),
      p = rr(0.9, 2.2) * u,
      a = pick([P.hi, P.mid]),
      b = P.dk;
    wr(rr(0, w), rr(0, h), bw, bh, (x, y) => {
      g.fillStyle = b;
      g.fillRect(x, y, bw, bh);
      g.fillStyle = a;
      if (kind === 'v') for (let q = x; q < x + bw; q += p) g.fillRect(q, y, p * 0.5, bh);
      else if (kind === 'h') for (let q = y; q < y + bh; q += p) g.fillRect(x, q, bw, p * 0.5);
      else if (kind === 'grid')
        for (let q = y; q < y + bh; q += p * 1.4)
          for (let r = x; r < x + bw; r += p * 1.4) g.fillRect(r, q, p * 0.7, p * 0.7);
      else if (kind === 'dots')
        for (let q = y + p; q < y + bh; q += p * 2)
          for (let r = x + p; r < x + bw; r += p * 2) {
            g.beginPath();
            g.arc(r, q, p * 0.55, 0, 7);
            g.fill();
          }
      else {
        g.strokeStyle = a;
        g.lineWidth = u * 0.6;
        g.strokeRect(x + u, y + u, bw - 2 * u, bh - 2 * u);
      }
    });
  }
  // bus bundles
  g.lineCap = 'square';
  for (let i = 0; i < 22; i++) {
    const n = ri(2, 6),
      sp = rr(1, 2) * u,
      vert = chance(0.5),
      len = rr(30, 120) * u,
      j = rr(0.3, 0.7) * len,
      dj = rr(-10, 10) * u,
      col = pick([P.hi, P.dk]),
      lw = rr(0.35, 0.8) * u,
      x0 = rr(0, w),
      y0 = rr(0, h),
      bb = len + Math.abs(dj) + n * sp;
    wr(x0 - bb, y0 - bb, bb * 2, bb * 2, (x, y) => {
      x += bb;
      y += bb;
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const o = k * sp;
        if (vert) {
          g.moveTo(x + o, y);
          g.lineTo(x + o, y + j);
          g.lineTo(x + o + dj, y + j + Math.abs(dj));
          g.lineTo(x + o + dj, y + len);
        } else {
          g.moveTo(x, y + o);
          g.lineTo(x + j, y + o);
          g.lineTo(x + j + Math.abs(dj), y + o + dj);
          g.lineTo(x + len, y + o + dj);
        }
      }
      g.stroke();
    });
  }
  // pale triangles and chevrons
  for (let i = 0; i < 5; i++) {
    const s = rr(8, 18) * u,
      up = chance(0.5),
      a = rr(0.25, 0.5);
    wr(rr(0, w) - s * 1.3, rr(0, h) - s, s * 2.6, s * 2, (x, y) => {
      x += s * 1.3;
      y += s;
      g.globalAlpha = a;
      g.fillStyle = P.hi;
      g.beginPath();
      g.moveTo(x, y + (up ? -s : s));
      g.lineTo(x + s * 1.3, y);
      g.lineTo(x - s * 1.3, y);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    });
  }
  return c;
}

// draw a wrapping tile across the screen, shifted by (ox, oy) screen pixels
function layer(img, ox, oy, a) {
  const x0 = (((ox % W) + W) % W) - W,
    y0 = (((oy % H) + H) % H) - H;
  X.globalAlpha = a;
  for (const dx of [0, W]) for (const dy of [0, H]) X.drawImage(img, x0 + dx, y0 + dy, W, H);
  X.globalAlpha = 1;
}

/* Sub-second circuit interstitials, stretched to 2.6 s:
   - 'die' (v1-S22): a double exposure of one orange chip-die texture. On every anime frame one copy jumps left by
     18 % of the width and the other down by 18 % of the height: a blur-free strobe scroll.
   - 'boil' (v3-S21): three or four translucent orange circuit layers, each jumping to a random whole tile step
     (18 % W or H) on every video frame, 30 Hz. It boils rather than scrolls; overall brightness stays put.
   - 'green' (v1-S48–S63): a green circuit collage recomposed on every field (60 Hz), ending on two single-field
     white flashes (flash / normal / flash / normal). */
EV('die', { tv: 0.7, eoe: 0.6, rb: 0.4 }, 'tension', () => {
  const v = pick(['die', 'boil', 'green']),
    tw = clamp(Math.round(W * 0.45), 96, 640),
    th = Math.max(54, Math.round((tw * H) / W)),
    texs = Array.from({ length: v === 'die' ? 1 : 2 }, () => tile(tw, th, PAL[v])),
    nl = v === 'boil' ? ri(3, 4) : 3,
    sd = rr(0, 99),
    once = mkOnce(),
    dur = 2.6;
  return {
    dur,
    variant: v,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      if (v === 'die') {
        const f = Math.floor(lt * 24);
        layer(texs[0], -0.18 * W * f, 0, 1);
        layer(texs[0], W * 0.37, H * 0.29 + 0.18 * H * f, 0.5);
        return;
      }
      const f = Math.floor(lt * (v === 'boil' ? 30 : 60));
      for (let i = 0; i < nl; i++) {
        const h1 = hash(f * 1.37 + i * 17.1 + sd),
          h2 = hash(f * 2.71 + i * 5.3 + sd),
          img = texs[(i + (h1 > 0.5 ? 1 : 0)) % texs.length];
        // boil: whole 18 % steps along one axis; green: anywhere
        const ox = v === 'boil' ? (h1 < 0.5 ? Math.floor(h2 * 6) * 0.18 * W : 0) : h1 * W,
          oy = v === 'boil' ? (h1 >= 0.5 ? Math.floor(h2 * 6) * 0.18 * H : 0) : h2 * H;
        layer(img, ox + i * W * 0.31, oy + i * H * 0.23, i ? 0.45 : 1);
      }
      // v1 #2114 / #2116: two white-flashed fields just before the cut
      if (v === 'green' && lt > dur - 0.12 && strobe(lt - (dur - 0.12), 60, [1, 1, 1, 1], false)) {
        once('fl', true, () => sfx('relay'));
        X.globalCompositeOperation = 'lighter';
        X.fillStyle = 'rgba(255,255,255,.33)';
        X.fillRect(0, 0, W, H);
        X.globalCompositeOperation = 'source-over';
      }
    },
  };
});
