import { H, VM, W, X } from '../core/canvas.js';
import { CHIP } from '../core/layer.js';
import { flip, mkOnce, pick, rr, shuffle } from '../core/util.js';
import { FB, MW, T } from '../core/type.js';
import { DS, FR } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// v1-S30 / v3-S29 / v4-S46: PROTECT 666 in the footage; ours reads 696 (owner's request, 2026-12-10).
// Rows of wide, squashed, outlined "696" groups slide sideways (alternate rows in opposite directions, near rows
// faster, with ghost trails) over a static double-line hex lattice. The MAGI-01 badge flashes on every anime frame
// between FRONT (bright, white labels, over everything) and BEHIND (dark, buried under the rows). v1: the rows
// multiply until the badge is barely visible.
const COLS = ['#7ee0a0', '#f0e0a0', '#f09a30', '#e03024'],
  GH = 40, // glyph height in design units; a "6" is about twice as wide as it is tall
  GW = 76,
  GP = 14,
  GRP = 3 * GW + 2 * GP,
  HR = 228,
  HQ = 0.68, // the lattice and the badge are flat-topped hexes squashed vertically
  BX = 800,
  BY = 490;
// one squashed "6": a wide bowl with the stem curling over its top
function six(g, x, y) {
  const r = GH * 0.31;
  g.beginPath();
  g.moveTo(x + r, y + GH * 0.38);
  g.arcTo(x + GW, y + GH * 0.38, x + GW, y + GH, r);
  g.arcTo(x + GW, y + GH, x, y + GH, r);
  g.arcTo(x, y + GH, x, y + GH * 0.38, r);
  g.arcTo(x, y + GH * 0.38, x + GW, y + GH * 0.38, r);
  g.moveTo(x, y + GH * 0.69);
  g.lineTo(x, y + GH * 0.3);
  g.quadraticCurveTo(x, y, x + GH * 0.32, y);
  g.lineTo(x + GW * 0.9, y);
  g.lineTo(x + GW * 0.97, y + GH * 0.1);
}
// a "9" is the same glyph turned half a turn about its centre
function nine(g, x, y) {
  g.save();
  g.translate(x + GW, y + GH);
  g.rotate(Math.PI);
  six(g, 0, 0);
  g.restore();
}
function hexLat(x0, y0, x1, y1, ox, oy) {
  const dx = 1.5 * HR,
    dy = Math.sqrt(3) * HR * HQ;
  X.beginPath();
  for (let i = Math.floor((x0 - ox) / dx) - 1; i <= Math.ceil((x1 - ox) / dx) + 1; i++)
    for (let j = Math.floor((y0 - oy) / dy) - 1; j <= Math.ceil((y1 - oy) / dy) + 1; j++) {
      const cx = ox + i * dx,
        cy = oy + j * dy + (i & 1 ? dy / 2 : 0);
      for (let k = 0; k <= 6; k++) {
        const a = (k * Math.PI) / 3,
          px = cx + HR * Math.cos(a),
          py = cy + HR * HQ * Math.sin(a);
        k ? X.lineTo(px, py) : X.moveTo(px, py);
      }
    }
}
function badgeHex() {
  X.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    X.lineTo(BX + HR * Math.cos(a), BY + HR * HQ * Math.sin(a));
  }
  X.closePath();
}
function box(s, x, y, fs, fill, line, ink) {
  const f = FB(fs, 800),
    w = MW(s, f) * 0.82 + fs * 0.7,
    h = fs * 1.3;
  FR(x - w / 2, y - h / 2, w, h, fill);
  if (line) {
    X.strokeStyle = line;
    X.lineWidth = 2;
    X.strokeRect(x - w / 2, y - h / 2, w, h);
  }
  T(s, x, y + fs * 0.04, f, ink, 'center', 'middle', 0.82);
}
function badge(front) {
  badgeHex();
  X.fillStyle = front ? 'rgba(222,96,70,.86)' : 'rgba(150,36,18,.9)';
  X.fill();
  X.strokeStyle = front ? '#ffc0b0' : '#d05030';
  X.lineWidth = 3;
  X.stroke();
  const fill = front ? 'rgba(170,44,34,.7)' : '#c84a26',
    line = front ? '#ffe0e8' : null,
    ink = front ? '#fff0f4' : '#2a0400';
  box('MELCHIOR-1', BX, BY - 96, 26, fill, line, ink);
  box('BALTHASAR-2', BX - 112, BY - 4, 22, fill, line, ink);
  box('CASPER-3', BX, BY + 96, 26, fill, line, ink);
  T('MAGI-01', BX + 70, BY - 8, FB(62, 900), front ? '#fff4f4' : '#140000', 'center', 'middle', 0.78);
  box('ORIGINAL', BX + 74, BY + 36, 15, fill, line, ink);
}

EV('magihex', { tv: 1.6, eoe: 2.4, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    spr = {},
    // three depths of rows; a row's direction alternates with its neighbour's (v3-S29, v4-S46)
    rows = shuffle(
      Array.from({ length: 28 }, (_, i) => (i < 11 ? 0 : i < 20 ? 1 : 2)).map(d => ({
        d,
        sc: [rr(0.42, 0.62), rr(0.75, 1), rr(1.15, 1.45)][d],
        v: [rr(45, 90), rr(85, 140), rr(160, 260)][d],
        c: pick(COLS),
        gap: rr(0.12, 0.85),
        o: rr(0, 2000),
      }))
    );
  // the flood: about half the rows from the start, the rest arriving in bursts (v1-S30 doubles them within 1.9 s);
  // a last burst of near rows at 6–7.5 s buries the badge
  const BURST = [0, 0, 0.3, 0.6, 0.95, 1.3, 1.7, 6, 6.6, 7.4];
  rows.forEach((r, i) => {
    r.y = ((i + 0.5) / rows.length) * 1.06 - 0.03 + rr(-0.012, 0.012);
    r.dir = i & 1 ? 1 : -1;
  });
  shuffle(rows).forEach((r, i) => {
    r.t0 = i < 14 ? 0 : r.d === 2 && i > 20 ? pick(BURST.slice(7)) : pick(BURST.slice(2, 7));
  });
  rows.sort((a, b) => a.d - b.d);
  // pre-rendered "696" groups, one per colour, at the current resolution; at most CHIP pixels wide (a close-up, the
  // view in core/canvas.js, magnifies them past that)
  function sprites(k) {
    if (spr.k === k) return spr;
    spr.k = k;
    const res = Math.min(k * 1.5, CHIP / (GRP + 16));
    COLS.forEach(c => {
      const cv = document.createElement('canvas'),
        g = cv.getContext('2d');
      cv.width = Math.ceil((GRP + 16) * res);
      cv.height = Math.ceil((GH * 1.36 + 16) * res);
      g.scale(res, res);
      g.translate(8, 8);
      g.lineJoin = g.lineCap = 'round';
      for (let p = 0; p < 2; p++) {
        g.strokeStyle = p ? 'rgba(255,255,255,.55)' : c;
        g.lineWidth = p ? GH * 0.06 : GH * 0.2;
        for (let n = 0; n < 3; n++) {
          (n === 1 ? nine : six)(g, n * (GW + GP), 0);
          g.stroke();
        }
      }
      // each group is underlined with a bar
      g.globalAlpha = 0.75;
      g.fillStyle = c;
      g.fillRect(0, GH * 1.2, GRP, GH * 0.1);
      spr[c] = cv;
    });
    return spr;
  }
  return {
    dur: 11,
    // v1-S30 is a flat, full-frame view
    cam: null,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      const s = DS(),
        S = sprites(s * VM[0]),
        mx = (W / s - 1600) / 2,
        my = (H / s - 900) / 2,
        x0 = -mx,
        x1 = 1600 + mx,
        y0 = -my,
        y1 = 900 + my,
        front = flip(lt, 24);
      // faint red lattice far behind
      X.lineWidth = 2;
      X.strokeStyle = 'rgba(170,28,18,.6)';
      hexLat(x0, y0, x1, y1, BX + 0.75 * HR, BY - 40);
      X.stroke();
      if (!front) badge(false);
      rows.forEach(r => {
        if (lt < r.t0) return;
        once('r' + r.t0, r.t0 > 0, () => chatS('relay'));
        const w = GRP * r.sc,
          h = (GH * 1.36 + 16) * r.sc,
          pitch = w * (1 + r.gap),
          y = y0 + r.y * (y1 - y0) - h / 2,
          off = (((r.o + lt * r.v * r.dir) % pitch) + pitch) % pitch,
          sp = S[r.c],
          // near rows smear: one or two ghost copies trailing behind their direction of travel
          gh = r.d === 2 ? [0.3, 0.16] : r.d === 1 ? [0.26] : [];
        X.globalAlpha = r.d ? 1 : 0.8;
        for (let x = x0 - pitch + off; x < x1 + pitch; x += pitch) {
          gh.forEach((a, k) => {
            X.globalAlpha = a;
            X.drawImage(sp, x - r.dir * (k + 1) * 16 * r.sc, y, w + 16 * r.sc, h);
          });
          X.globalAlpha = r.d ? 1 : 0.8;
          X.drawImage(sp, x, y, w + 16 * r.sc, h);
        }
        X.globalAlpha = 1;
      });
      // static double-line lattice: an orange and a green stroke side by side
      X.lineWidth = 3.5;
      X.strokeStyle = '#e0a040';
      hexLat(x0, y0, x1, y1, BX - 4, BY - 4);
      X.stroke();
      X.strokeStyle = '#40c080';
      hexLat(x0, y0, x1, y1, BX + 4, BY + 4);
      X.stroke();
      if (front) badge(true);
      X.restore();
    },
  };
});
