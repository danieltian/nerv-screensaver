import { X } from '../../core/canvas.js';
import { chance, pick, ri } from '../../core/util.js';
import { A, E } from '../../core/era.js';
import { FB, FC, FM, FT, FX, T, TS, fit } from '../../core/type.js';
import { FR, blink } from '../../core/draw.js';
import { LOGO } from '../../core/logo.js';
import { def } from '../widget.js';

def('ident', { minW: 200, minH: 100, pref: 'wide', w: 1, era: { tv: 0.5, eoe: 0.5, rb: 1 } }, p => {
  const org =
    E.id === 'rb' && chance(0.4)
      ? ['WILLE', '反ネルフ組織 ヴィレ', 'ANTI-NERV ORGANIZATION', 'b']
      : ['NERV', '特務機関ネルフ', 'SPECIAL AGENCY UNDER UN CONTROL', 'a'];
  const serial = `${pick(['GEHIRN', 'NERV-HQ', 'MAGI'])}-${ri(100, 999)}-${ri(1000, 9999)}`,
    bars = Array.from({ length: 90 }, () => ri(1, 3)),
    lvl = pick(['AAA', 'AA', 'A', 'B']);
  const title = pick(['IDENT', 'ID CARD', '認証', 'SECURITY CLEARANCE']);
  return {
    title,
    draw(x, y, w, h, t) {
      const nv = org[0] === 'NERV' && LOGO.ok,
        fs = fit(org[0], FM, w * (nv ? 0.3 : 0.4), h * 0.5, 0.9);
      let ox = x + 4;
      if (nv) {
        const lh = fs * 1.1;
        X.drawImage(LOGO, ox, y + h * 0.32 - lh * 0.55, lh * LOGO.ar, lh);
        ox += lh * LOGO.ar + fs * 0.18;
      }
      TS(org[0], ox, y + h * 0.32, FM(fs), A(org[3]), fs * 0.02, 'left', 'middle', 0.9);
      const bw = w * 0.38,
        bh = h * 0.3;
      let bx = x + w - 4;
      for (let i = 0; i < bars.length && bx > x + w - bw; i++) {
        FR(bx - bars[i], y + 4, bars[i], bh, A('w', 0.85));
        bx -= bars[i] + (i % 3 ? 1 : 2);
      }
      T(serial, x + w - 4, y + bh + 8, FT(Math.min(12, h * 0.11)), A('w', 0.8), 'right', 'top');
      const sf = Math.min(14, h * 0.13);
      T(`${org[1]}  //  ${org[2]}`, x + 4, y + h * 0.72, FX(org[1], sf, 700), A(org[3]), 'left', 'middle');
      T(
        "GOD'S IN HIS HEAVEN. ALL'S RIGHT WITH THE WORLD.",
        x + 4,
        y + h - 3,
        FC(Math.min(12, h * 0.11), 600),
        A('a', 0.6),
        'left',
        'bottom'
      );
      if (blink(t, 1, 0.8))
        T(`CLEARANCE ${lvl}`, x + w - 4, y + h - 3, FB(Math.min(12, h * 0.12), 800), A('r'), 'right', 'bottom');
    },
  };
});
