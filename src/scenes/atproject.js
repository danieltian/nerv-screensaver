import { H, W, X } from '../core/canvas.js';
import { R, chance, mkOnce, ordinal, pick, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FT, T } from '../core/type.js';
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
        lc = CEL() ? '#cf0038' : A('r'),
        s = Math.max(W / 1600, H / 900) * 0.98;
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
