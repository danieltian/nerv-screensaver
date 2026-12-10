import { pad, pick } from '../../core/util.js';
import { A } from '../../core/era.js';
import { seven } from '../../core/draw.js';
import { def } from '../widget.js';

def('clock', { minW: 220, minH: 90, pref: 'wide', w: 1, era: { tv: 1.1, eoe: 1, rb: 0.8 } }, p => ({
  title: pick(['STANDARD TIME', '標準時', 'TOKYO-3 TIME']),
  draw(x, y, w, h) {
    const d = new Date(),
      s = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
      dh = Math.min(h * 0.66, w / 5.2);
    seven(s, x + w / 2, y + (h - dh) / 2, dh, A('b'), A('a', 0.07), 'center');
  },
}));
