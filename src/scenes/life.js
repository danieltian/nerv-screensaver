import { H, W } from '../core/canvas.js';
import { mkOnce } from '../core/util.js';
import { flickered, FR } from '../core/draw.js';
import { sfx } from '../audio/sfx.js';
import { lifeBoard, lifeClimb } from '../dash/widgets/life.js';
import { EV } from './registry.js';

const HOLD = 2;

/* LIFE bars at the SAFETY LINE, full frame (v4-S18a; stills videoframe_57855 red, videoframe_60728 green).
   The reference shot is 3.65 s: four red bars creep up one brick at a time at irregular moments 0.2–1.7 s apart,
   then all four turn mint at once, heights unchanged, 0.28 s after the last step, and hold until the cut. Here the
   climb is a little longer (2–4 steps a bar, the last at 4–5.4 s) and the green holds 2 s. A longer CYCLE setting
   replays the arc with fresh climbs, each a hard cut back to red. The board is shared with the `life` widget
   (dash/widgets/life.js); it is laid out on a 3:2 area at most, so the bricks keep the 4:3 cel's proportions. */
EV('life', { tv: 1.6, eoe: 1.2, rb: 0.6 }, 'tension', () => {
  const climbs = Array.from({ length: 3 }, () => lifeClimb({ steps: [2, 4], t0: [0.4, 1.4], minT: 4, maxT: 5.4 })),
    ends = [],
    once = mkOnce();
  climbs.reduce((t, c) => (ends.push(t + c.tg + HOLD), t + c.tg + HOLD), 0);
  return flickered({
    dur: ends[0],
    draw(lt) {
      const tl = lt % ends[ends.length - 1],
        i = ends.findIndex(e => tl < e),
        t0 = i ? ends[i - 1] : 0,
        loop = Math.floor(lt / ends[ends.length - 1]),
        bw = Math.min(W, H * 1.5);
      FR(0, 0, W, H, '#000');
      const { steps, green } = lifeBoard((W - bw) / 2, 0, bw, H, tl - t0, climbs[i], {
        fs: H * 0.038,
        pitch: H / 21,
        // the CRT lifts the bars: filled darker, they render near the footage's #eb1a03 / #64edb7 bricks
        lvl: [0.72, 0.62],
      });
      // a tally counter advances with each brick; the toggle and its relays when the bars go green
      const k = loop + '-' + i;
      once('s' + k + '-' + steps, steps > 0, () => sfx('blip', 900));
      once('g' + k, green, () => sfx('ok'));
    },
  });
});
