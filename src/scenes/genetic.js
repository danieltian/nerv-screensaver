import { H, W, X } from '../core/canvas.js';
import { clamp, hash, mkOnce, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, T } from '../core/type.js';
import { DS, flickered, FR, L, mbox } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// Genetic pattern compared with known data (v4-S51): four bands of dense gene blocks, each band one colour ramp,
// scrolling left by one block pitch per anime frame (one band toggles in place instead); BLOOD TYPE : ANALYZING
// blinks 1 af on / 1 af off.
const ZY = 450,
  SC = 10, // design px per unit; the scale runs +40 … -40
  P = 112, // block pitch, 7 % of the width
  BANDS = [
    // centre (units), half-height (units), colour at the top and at the bottom of the band
    [28, 10, '#28c8c0', '#2038b8'],
    [5, 8, '#c81848', '#d87018'],
    [-13, 8, '#38b030', '#78c838'],
    [-30, 8, '#28c0c8', '#2848c0'],
  ];
/* portrait (a phone held upright): a design space 900 units wide whose height follows the window (1200 … 1800), so
   the scale and the bands stretch down the tall frame instead of shrinking to a 16:9 strip. Returns the height;
   X.restore() after. */
function pspace() {
  const dh = clamp((900 * H) / W, 1200, 1800),
    s = Math.min(W / 900, H / dh);
  X.save();
  X.translate((W - 900 * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return dh;
}

EV('genetic', { tv: 1.6, eoe: 1.2, rb: 1.5 }, 'plan', () => {
  const once = mkOnce(),
    sd = rr(0, 999),
    alt = 2, // the band that alternates between two drawings rather than scrolling
    scan = rr(5, 7);
  // one gene block: two or three stacks of small cells, with brackets and arrow ticks, all from a hash of its index
  const block = (b, k, x0, yt, hh) => {
    const h = q => hash(b * 13.37 + k * 101.9 + q * 7.31 + sd),
      ns = 2 + Math.floor(h(1) * 2);
    for (let s = 0; s < ns; s++) {
      const sx = x0 + 6 + s * (P / ns),
        sw = 10 + Math.floor(h(s + 2) * 3) * 5,
        rows = Math.floor(hh / 8);
      for (let r = 0; r < rows; r++)
        if (h(s * 31 + r) > 0.38) X.rect(sx, yt + r * 8, sw * (h(r + s * 9) > 0.8 ? 0.5 : 1), 5);
      // bracket along the stack's left side, with a tick at each end
      if (h(s + 40) > 0.4) {
        const y0 = yt + Math.floor(h(s + 41) * rows * 0.4) * 8,
          y1 = Math.min(yt + hh, y0 + 24 + h(s + 42) * hh * 0.6);
        X.rect(sx - 5, y0, 2, y1 - y0);
        X.rect(sx - 5, y0, 5, 2);
        X.rect(sx - 5, y1 - 2, 5, 2);
      }
      // an arrow tick pointing into the next stack
      if (h(s + 50) > 0.55) {
        const ay = yt + Math.floor(h(s + 51) * rows) * 8;
        X.rect(sx + sw + 2, ay + 1, 9, 2);
        X.rect(sx + sw + 8, ay - 1, 2, 6);
      }
    }
  };
  const label = v => (v === 0 ? '±00' : (v > 0 ? '+' : '') + v);
  /* the portrait layout: the title box on top, the blood-type box at the bottom, and between them the scale stretched
     to the height, so each band is taller (more rows of cells), its cells 1.3× the landscape size; the bands run off
     the right edge as they do in landscape */
  function portrait(af, done, o) {
    const dh = pspace(),
      y0 = 200, // +40
      y1 = dh - 200, // -40
      sc = (y1 - y0) / 80,
      zy = (y0 + y1) / 2,
      m = 1.3,
      bx = 150,
      bw = 900 - bx;
    X.strokeStyle = o;
    X.fillStyle = o;
    X.lineWidth = 4;
    L(124, y0 - 14, 124, y1 + 14);
    for (let v = -40; v <= 40; v += 2) {
      const y = zy - v * sc;
      L(124, y, v % 10 ? 140 : 158, y);
      if (v % 10 === 0) T(label(v), 114, y, FB(30, 800), o, 'right', 'middle');
    }
    for (let x = bx + 80; x < 900; x += 92 * m) FR(x, y1 + 26, 4, 18, o);
    BANDS.forEach(([c, hh, ct, cb], k) => {
      const yt = zy - (c + hh) * sc,
        bh = (hh * 2 * sc) / m,
        off = k === alt ? (af % 2) * 997 : af;
      X.save();
      X.beginPath();
      X.rect(bx, yt - 4, bw, hh * 2 * sc + 8);
      X.clip();
      X.translate(bx + 10, yt);
      X.scale(m, m);
      const g = X.createLinearGradient(0, 0, 0, bh);
      g.addColorStop(0, ct);
      g.addColorStop(1, cb);
      X.beginPath();
      for (let i = 0; i * P < bw / m + P; i++) block(i + off, k, i * P, 0, bh);
      X.globalAlpha = 0.72;
      X.fillStyle = g;
      X.fill();
      X.restore();
    });
    X.globalAlpha = 1;
    FR(bx, zy - 2, bw, 4, o);
    mbox(
      [
        ['GENETIC PATTERN:', 1.4],
        ['COMPARED with KNOWN DATA', 0.75],
      ],
      880,
      28,
      52,
      'a',
      'right'
    );
    if (done || af % 2 === 0)
      mbox(
        [
          ['BLOOD TYPE : ANALYZING', 1],
          ['GL-1·2·3  SEQ.' + String(1000 + (af % 9000)).slice(-4), 0.6],
        ],
        880,
        dh - 146,
        48,
        'a',
        'right',
        true
      );
    X.restore();
  }
  return flickered({
    dur: 11,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      if (W < H) {
        once('c', true, () => sfx('chatter'));
        const done = lt > scan;
        if (done) once('m', true, () => sfx('ok'));
        return portrait(Math.floor(Math.min(lt, scan) * 24), done, A('a'));
      }
      DS();
      once('c', true, () => sfx('chatter'));
      const done = lt > scan,
        // the scroll halts when the comparison completes (our end state)
        af = Math.floor(Math.min(lt, scan) * 24),
        o = A('a');
      X.strokeStyle = o;
      X.fillStyle = o;
      X.lineWidth = 3;
      L(120, 40, 120, 860);
      for (let v = -40; v <= 40; v += 2) {
        const y = ZY - v * SC;
        L(120, y, v % 10 ? 132 : 146, y);
        if (v % 10 === 0) T(v === 0 ? '±00' : (v > 0 ? '+' : '') + v, 112, y, FB(20, 800), o, 'right', 'middle');
      }
      for (let x = 230; x < 1600; x += 92) FR(x, 872, 3, 14, o);
      // the bands: one path of cells per band, filled with the band's vertical colour ramp
      BANDS.forEach(([c, hh, ct, cb], k) => {
        const yt = ZY - (c + hh) * SC,
          bh = hh * 2 * SC,
          g = X.createLinearGradient(0, yt, 0, yt + bh),
          off = k === alt ? (af % 2) * 997 : af;
        g.addColorStop(0, ct);
        g.addColorStop(1, cb);
        X.save();
        X.beginPath();
        X.rect(150, yt - 4, 1450, bh + 8);
        X.clip();
        X.beginPath();
        for (let i = 0; i * P < 1450 + P; i++) block(i + off, k, 160 + i * P, yt, bh);
        X.globalAlpha = 0.72;
        X.fillStyle = g;
        X.fill();
        X.restore();
      });
      X.globalAlpha = 1;
      FR(150, ZY - 1.5, 1450, 3, o);
      mbox(
        [
          ['GENETIC PATTERN:', 1.4],
          ['COMPARED with KNOWN DATA', 0.75],
        ],
        1580,
        40,
        26,
        'a',
        'right'
      );
      if (done) once('m', true, () => sfx('ok'));
      // 12 Hz blink while comparing; steady once the scan is done
      if (done || af % 2 === 0)
        mbox(
          [
            ['BLOOD TYPE : ANALYZING', 1],
            ['GL-1·2·3  SEQ.' + String(1000 + (af % 9000)).slice(-4), 0.6],
          ],
          1580,
          770,
          24,
          'a',
          'right',
          true
        );
      X.restore();
    },
  });
});
