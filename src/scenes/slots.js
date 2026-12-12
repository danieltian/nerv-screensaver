import { H, VM, W, X } from '../core/canvas.js';
import { clamp, lerp, mkOnce } from '../core/util.js';
import { chatS, sfx } from '../audio/sfx.js';
import { BH, BW, slotBoard } from '../dash/widgets/slant.js';
import { EV } from './registry.js';

/* "Circuit disconnect": the orange slot board losing its slots (v1-S10, v3-S07, v4-S03–S04, v4-S11c).
   Full-bleed and head-on. Breaks come in three accelerating bursts at the reference's real speed: the first shot
   (0.8 s still, then 0.38/0.12/0.25 s … down to 2 af), the second shot after a ~1.3 s hold (25/20/13 vf …), then a
   final rush, leaving a few slots standing at the cut. The board itself is in dash/widgets/slant.js.
   Portrait (W < H): covering the screen with the 16:9 board would show a 400-unit sliver of it, cut through the
   labels at both edges. Instead a window about 700 units wide (widening to the landscape framing as the screen
   squares up) over the top of the staircase and the lower half of the 45° block, the board's wiring filling the height
   above and below; a label the screen edge would cut is left out, so every number shown is whole. */
EV('slots', { tv: 1.6, eoe: 1.4, rb: 0.5 }, 'tension', () => {
  const frame = () => {
      if (W >= H) {
        const s = Math.max(W / BW, H / BH);
        return [s, (W - BW * s) / 2, (H - BH * s) / 2];
      }
      const k = clamp((W / H - 0.6) / 0.4, 0, 1),
        s = W / lerp(700, 900, k);
      return [s, W / 2 - lerp(860, BW / 2, k) * s, H / 2 - lerp(412, BH / 2, k) * s];
    },
    [s, ox, oy] = frame(),
    bd = slotBoard([-ox / s, -oy / s, (W - ox) / s, (H - oy) / s]),
    once = mkOnce();
  bd.reset(1);
  return {
    dur: 9,
    draw(lt) {
      const [s, ox, oy] = frame();
      X.save();
      X.translate(ox, oy);
      X.scale(s, s);
      if (W < H) wholeText(() => bd.draw(lt));
      else bd.draw(lt);
      X.restore();
      once('in', true, () => sfx('chatter'));
      // a relay drops out with each break (chatS spaces them, so the fast runs read as a rattle)
      const n = bd.count(lt);
      once('b' + n, n > 0, () => chatS('relay'));
    },
  };
});

// runs fn with every fillText that the screen's edge would cut left out. The board draws its labels itself, so this
// is the one place that can keep only whole ones; it changes nothing else that fn draws. The screen's edges are in the
// canvas's pixels, through its root transform (the canvas may hold only part of the screen: core/canvas.js, the view).
function wholeText(fn) {
  const ctx = X,
    ft = ctx.fillText,
    [a, , , d, x0, y0] = VM,
    x1 = x0 + W * a,
    y1 = y0 + H * d;
  ctx.fillText = function (s, x, y, ...rest) {
    const m = ctx.measureText(s),
      t = ctx.getTransform();
    for (const px of [x - m.actualBoundingBoxLeft, x + m.actualBoundingBoxRight])
      for (const py of [y - m.actualBoundingBoxAscent, y + m.actualBoundingBoxDescent]) {
        const qx = t.a * px + t.c * py + t.e,
          qy = t.b * px + t.d * py + t.f;
        if (qx < x0 || qy < y0 || qx > x1 || qy > y1) return;
      }
    ft.call(ctx, s, x, y, ...rest);
  };
  try {
    fn();
  } finally {
    delete ctx.fillText;
  }
}
