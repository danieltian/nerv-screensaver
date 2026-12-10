import { rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FR, blink, drawBlob, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('blob', { minW: 180, minH: 130, pref: 'any', w: 1.5, full: 1, era: { tv: 2, eoe: 1, rb: 0.8 } }, p => {
  const sd = rr(0, 99);
  return {
    title: '',
    draw(x, y, w, h, t) {
      FR(x, y, w, h, A('a'));
      drawBlob(x, y, w, h, t, sd, Math.max(4, Math.round(Math.min(w, h) / 26)));
      const fs = Math.min(14, h * 0.075);
      lbox(
        'ANALYSIS PATTERN - BLOOD TYPE - ' + (blink(t, 0.5, 0.5) ? 'BLUE' : '????'),
        x + 6,
        y + 6,
        fs,
        '#2a0700',
        false,
        'left',
        null
      );
      lbox('STILL 1/10 sec', x + 6, y + h - 6 - fs * 1.45, fs, '#2a0700', false, 'left', null);
    },
  };
});
