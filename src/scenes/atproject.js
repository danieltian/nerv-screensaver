import { H, W, X } from '../core/canvas.js';
import { R, chance, mkOnce, ordinal, pick, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FT, T, fit } from '../core/type.js';
import { FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* v1-S32: an extreme close-up of the A.T. FIELD PROJECT board, rolled ~12° so it rises to the right and seen from
   below-left, so the verticals lean. The header is cropped by the top edge. LOST flashes on ones for the whole shot,
   from the first frame (1 af off, 1 af on: a 12 Hz cycle); nothing else moves. */
EV('atproject', { tv: 2, eoe: 1.6, rb: 1 }, 'battle', () => {
  const once = mkOnce(),
    an = chance(0.5) ? 17 : ri(12, 16),
    p1 = pick([
      ['none', 'EVA-02'],
      ['none', 'EVA-02'],
      ['S.A.LANGLEY', 'EVA-02'],
      ['R.AYANAMI', 'EVA-00'],
    ]),
    p2 = pick([
      ['S.IKARI', 'EVA-01'],
      ['S.IKARI', 'EVA-01'],
      ['none', 'EVA-01'],
    ]),
    roll = rr(0.19, 0.23),
    bits = Array.from({ length: 40 }, () => Array.from({ length: 10 }, () => (R() < 0.5 ? '1' : '0')).join(''));
  /* Portrait: the same rolled, sheared board, re-flowed for a narrow screen. The header breaks onto two lines,
     the boxes go on two rows (ANGEL, then the two pilots) and LOST is fitted to the width. Each row slides along
     the board so it stays centred on the screen: one tall column would lean off the side. The yellow bars stand
     upright just outside the rows, with the binary columns beyond them, cut by the screen edges. */
  function portrait(lt, o, lc) {
    const ca = Math.cos(roll),
      sa = Math.sin(roll),
      sk = 0.24,
      k = sk + sa / ca, // the slide along x, per unit of y, that keeps a row at the same screen x
      D = 860, // column width, board units
      tf = z => FB(z, 900),
      fT = Math.min(fit('A.T.FIELD', tf, D, 230, 0.8), fit('PROJECT', tf, D, 230, 0.8)),
      fL = fit('LOST', tf, D, 560, 0.84),
      cT = fT * 0.72,
      cL = fL * 0.72,
      // screen offset (before scaling) of board point x, y
      sx = (x, y) => ca * x + (sk * ca + sa) * y,
      sy = (x, y) => -sa * x + (ca - sk * sa) * y;
    // rows, top down, for a gap multiplier g: [left, top, width, height]
    const lay = g => {
      const r = [];
      let y = 0;
      r.push([-D / 2, y, D, cT]);
      y += cT * 1.3;
      r.push([-D / 2, y, D, cT]);
      y += cT + 70 * g;
      r.push([-D / 2, y, 320, 180]);
      y += 180 + 26 * g;
      r.push([-D / 2, y, 843, 180]);
      y += 180 + 80 * g;
      r.push([-D / 2, y, D, cL]);
      const mid = (y + cL) / 2;
      return r.map(([x, t, w, h]) => [x, t - mid, w, h]);
    };
    const box = rs => {
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (const [x, t, w, h] of rs) {
        const dx = -k * (t + h / 2);
        for (const [px, py] of [
          [x, t],
          [x + w, t],
          [x, t + h],
          [x + w, t + h],
        ]) {
          const X1 = sx(px + dx, py),
            Y1 = sy(px + dx, py);
          x0 = Math.min(x0, X1);
          x1 = Math.max(x1, X1);
          y0 = Math.min(y0, Y1);
          y1 = Math.max(y1, Y1);
        }
      }
      return [x0, x1, y0, y1];
    };
    // fit the width first, then spread the rows to use some of the spare height
    let b = box(lay(1)),
      s = Math.min((W * 0.8) / (b[1] - b[0]), (H * 0.86) / (b[3] - b[2]));
    const g = Math.min(2.4, Math.max(1, 1 + (((H * 0.8) / s - (b[3] - b[2])) * ca) / 176)),
      rs = lay(g);
    b = box(rs);
    s = Math.min((W * 0.8) / (b[1] - b[0]), (H * 0.86) / (b[3] - b[2]));
    const at = r => -k * (r[1] + r[3] / 2); // a row's slide
    X.save();
    X.translate(W / 2 - (s * (b[0] + b[1])) / 2, H / 2 - (s * (b[2] + b[3])) / 2);
    X.rotate(-roll);
    X.transform(1, 0, sk, 1, 0, 0);
    X.scale(s, s);
    // the bars and the binary beyond them stand upright on the screen, so they slide with y like the rows
    const xl = b[0] / ca - 20, // inner edges of the bars, just clear of the rows
      xr = b[1] / ca + 20,
      yr = H / s; // more than the screen's height either way
    for (let i = 0, y = -yr * 0.6; y < yr * 0.6; i++, y += 34) {
      const bt = bits[i % bits.length],
        kk = Math.min(1, Math.max(0, (y / yr) * 0.9 + 0.5)),
        c = CEL()
          ? `rgb(${Math.round(218 - 92 * kk)},${Math.round(138 - 95 * kk)},${Math.round(70 - 60 * kk)})`
          : A('a', 1 - kk * 0.6);
      T(bt, xl - 56 - k * y, y, FT(30), c, 'right', 'middle');
      T(bt.slice(0, 5), xr + 56 - k * y, y, FT(30), c, 'left', 'middle');
    }
    X.fillStyle = o;
    for (const [x0, x1] of [
      [xl - 44, xl],
      [xr, xr + 44],
    ]) {
      X.beginPath();
      X.moveTo(x0 + k * yr, -yr);
      X.lineTo(x1 + k * yr, -yr);
      X.lineTo(x1 - k * yr, yr);
      X.lineTo(x0 - k * yr, yr);
      X.closePath();
      X.fill();
    }
    const [r0, r1, r2, r3, r4] = rs,
      bx = (x, t, w, a, bb) => {
        X.strokeStyle = o;
        X.lineWidth = 7;
        X.beginPath();
        X.roundRect ? X.roundRect(x, t, w, 180, 26) : X.rect(x, t, w, 180);
        X.stroke();
        T(a, x + 22, t + 43, FB(40, 800), o, 'left', 'middle', 0.82);
        T(bb, x + 20, t + 133, FB(100, 900), o, 'left', 'middle', 0.78);
      };
    T('A.T.FIELD', r0[0] + at(r0), r0[1] + cT, tf(fT), o, 'left', 'alphabetic', 0.8);
    T('PROJECT', r1[0] + at(r1), r1[1] + cT, tf(fT), o, 'left', 'alphabetic', 0.8);
    bx(r2[0] + at(r2), r2[1], 320, ordinal(an).toLowerCase(), 'ANGEL');
    bx(r3[0] + at(r3), r3[1], 380, 'PILOT: ' + p1[0], p1[1]);
    bx(r3[0] + at(r3) + 398, r3[1], 445, 'PILOT: ' + p2[0], p2[1]);
    if (Math.floor(lt * 24) % 2) T('LOST', r4[0] + at(r4), r4[1] + cL, tf(fL), lc, 'left', 'alphabetic', 0.84);
    X.restore();
  }
  return {
    dur: 8,
    // the framing is part of the shot, so no random camera on top of it
    cam: null,
    draw(lt) {
      once('l', true, () => {
        sfx('stamp');
        sfx('ng');
      });
      once('a', lt > 3.5, () => sfx('alarm'));
      FR(0, 0, W, H, '#000');
      const o = CEL() ? '#fcc957' : A('b'),
        lc = CEL() ? '#cf0038' : A('r');
      if (W < H) return portrait(lt, o, lc);
      const s = Math.max(W / 1600, H / 900) * 0.98;
      X.save();
      X.translate(W * 0.5, H * 0.42);
      X.rotate(-roll);
      X.transform(1, 0, 0.24, 1, 0, 0);
      X.scale(s, s);
      // binary columns, orange darkening toward the bottom (#da8a46 → #7e2b0a)
      bits.forEach((b, i) => {
        const y = -600 + i * 34,
          k = Math.min(1, Math.max(0, (y + 300) / 800)),
          c = `rgb(${Math.round(218 - 92 * k)},${Math.round(138 - 95 * k)},${Math.round(70 - 60 * k)})`;
        T(b, -860, y, FT(30), CEL() ? c : A('a', 1 - k * 0.6), 'left', 'middle');
        T(b.slice(0, 5), 745, y, FT(30), CEL() ? c : A('a', 1 - k * 0.6), 'left', 'middle');
      });
      // thick yellow side bars; the right one leans less (it is further from the lens)
      X.fillStyle = o;
      X.fillRect(-640, -700, 44, 1400);
      X.beginPath();
      X.moveTo(690, -700);
      X.lineTo(740, -700);
      X.lineTo(600, 700);
      X.lineTo(550, 700);
      X.closePath();
      X.fill();
      T('A.T.FIELD PROJECT', -575, -335, FB(132, 900), o, 'left', 'alphabetic', 0.8);
      const box = (x, w, a, b) => {
        X.strokeStyle = o;
        X.lineWidth = 7;
        X.beginPath();
        X.roundRect ? X.roundRect(x, -305, w, 180, 26) : X.rect(x, -305, w, 180);
        X.stroke();
        T(a, x + 22, -262, FB(40, 800), o, 'left', 'middle', 0.82);
        T(b, x + 20, -172, FB(100, 900), o, 'left', 'middle', 0.78);
      };
      box(-575, 320, ordinal(an).toLowerCase(), 'ANGEL');
      box(-238, 380, 'PILOT: ' + p1[0], p1[1]);
      box(160, 445, 'PILOT: ' + p2[0], p2[1]);
      // LOST on the odd anime frames: the shot opens on the board alone
      if (Math.floor(lt * 24) % 2) T('LOST', -560, 370, FB(560, 900), lc, 'left', 'alphabetic', 0.84);
      X.restore();
    },
  };
});
