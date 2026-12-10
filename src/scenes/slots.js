import { H, W, X } from '../core/canvas.js';
import { mkOnce } from '../core/util.js';
import { chatS, sfx } from '../audio/sfx.js';
import { BH, BW, slotBoard } from '../dash/widgets/slant.js';
import { EV } from './registry.js';

/* "Circuit disconnect": the orange slot board losing its slots (v1-S10, v3-S07, v4-S03–S04, v4-S11c).
   Full-bleed and head-on. Breaks come in three accelerating bursts at the reference's real speed: the first shot
   (0.8 s still, then 0.38/0.12/0.25 s … down to 2 af), the second shot after a ~1.3 s hold (25/20/13 vf …), then a
   final rush, leaving a few slots standing at the cut. The board itself is in dash/widgets/slant.js. */
EV('slots', { tv: 1.6, eoe: 1.4, rb: 0.5 }, 'tension', () => {
  const cover = () => {
      const s = Math.max(W / BW, H / BH);
      return [s, (W - BW * s) / 2, (H - BH * s) / 2];
    },
    [s, ox, oy] = cover(),
    bd = slotBoard([-ox / s, -oy / s, (W - ox) / s, (H - oy) / s]),
    once = mkOnce();
  bd.reset(1);
  return {
    dur: 9,
    draw(lt) {
      const [s, ox, oy] = cover();
      X.save();
      X.translate(ox, oy);
      X.scale(s, s);
      bd.draw(lt);
      X.restore();
      once('in', true, () => sfx('chatter'));
      // a relay drops out with each break (chatS spaces them, so the fast runs read as a rattle)
      const n = bd.count(lt);
      once('b' + n, n > 0, () => chatS('relay'));
    },
  };
});
