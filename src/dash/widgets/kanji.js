import { pick, rr, wpick } from '../../core/util.js';
import { A, E } from '../../core/era.js';
import { FB, FM, T, TS, fit } from '../../core/type.js';
import { FR, SR, blink, stripes } from '../../core/draw.js';
import { KANJI } from '../../core/vocab.js';
import { def } from '../widget.js';

def('kanji', { minW: 80, minH: 64, pref: 'any', w: 2, era: { tv: 2, eoe: 2, rb: 1.5 } }, p => {
  const k = pick(KANJI),
    st = pick(['fill', 'out', 'stripe', 'fill']),
    hz = rr(0.6, 2),
    sx = rr(0.74, 0.95),
    c = wpick(['a', 'r', 'b', 'g'], q => ({ a: 4, r: 3, b: 1, g: 1.5 })[q]);
  const title = pick(['STATUS', 'INDICATOR', '表示', 'ALERT', 'CONDITION', '状態']);
  return {
    title,
    draw(x, y, w, h, t) {
      const on = blink(t, hz, 0.78),
        capH = Math.min(20, h * 0.18),
        fs = fit(k[0], FM, w * 0.84, (h - capH) * 0.78, sx);
      if (st === 'stripe') {
        stripes(x, y, w, h, A(c, 0.85), Math.max(6, h * 0.08), t * 20);
        FR(x + 6, y + 6, w - 12, h - 12, E.pan);
      }
      if (st === 'fill' && on) FR(x + 2, y + 2, w - 4, h - 4, A(c, 0.92));
      if (st === 'out') SR(x + 3, y + 3, w - 6, h - 6, A(c, 0.85), 3);
      const dark = st === 'fill' && on;
      TS(
        k[0],
        x + w / 2,
        y + (h - capH) / 2 + 3,
        FM(fs),
        dark ? '#000' : A(c, on ? 1 : 0.25),
        fs * 0.025,
        'center',
        'middle',
        sx
      );
      T(k[1], x + w / 2, y + h - capH * 0.55 - 2, FB(capH * 0.8, 800), dark ? '#000' : A(c, 0.95), 'center', 'middle');
    },
  };
});
