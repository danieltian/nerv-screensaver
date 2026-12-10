import { pick } from '../../core/util.js';
import { A, E } from '../../core/era.js';
import { CJK, FB, FM, MW, T } from '../../core/type.js';
import { FR, stripes } from '../../core/draw.js';
import { def } from '../widget.js';

def('hazard', { strip: true, w: 1.4 }, p => {
  const tx = pick(['DANGER', 'KEEP CLEAR', '危険', '立入禁止', 'RESTRICTED AREA', 'LEVEL-A SECURITY ZONE']),
    k = pick(['a', 'a', 'r', 'b']);
  return {
    title: '',
    draw(x, y, w, h, t) {
      stripes(x, y, w, h, A(k, 0.9), h * 0.45, t * 30);
      const f = CJK.test(tx) ? FM(h * 0.55) : FB(h * 0.52, 900),
        tw = MW(tx, f) + 34;
      FR(x + w / 2 - tw / 2, y, tw, h, E.pan);
      T(tx, x + w / 2, y + h / 2 + 1, f, A(k), 'center', 'middle');
    },
  };
});
