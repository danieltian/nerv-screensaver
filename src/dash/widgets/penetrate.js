import { flip, hash, pad, pick, ri, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FC, T, clipT } from '../../core/type.js';
import { FR, SR, mbox } from '../../core/draw.js';
import { def } from '../widget.js';

// replaces the old needle gauge: the stacked EVA body-section readout with the flashing PENETRATING tag
def('penetrate', { minW: 200, minH: 140, pref: 'any', w: 1.4, era: { tv: 1.8, eoe: 1.6, rb: 0.6 } }, p => {
  const parts = ['TORSO', 'ABDOMEN', 'PELVIS', 'L-ARM', 'R-ARM', 'HEAD', 'SPINE', 'L-LEG'],
    unit = pick(['EVA-00', 'EVA-01', 'EVA-02']),
    off = ri(3, 7),
    title = pick(['A.T.FIELD PENETRATION', '侵食状況', 'BIOLOGICAL INTERSTICE', 'CONTAMINATION']);
  let lvl = rr(0, 0.5);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      lvl += dt * 0.07;
      if (lvl > 1.35) lvl = 0;
      const fs = Math.min(12, h * 0.075),
        rh = fs * 3.3,
        rows = Math.max(2, Math.floor((h - 4) / rh)),
        lw = w * 0.56,
        gx = x + lw + 8,
        gw = x + w - gx,
        nc = Math.max(2, Math.floor(gw / 20)),
        cwd = gw / nc,
        nr = Math.max(4, Math.floor(h / 10));
      for (let r = 0; r < nr; r++)
        for (let c = 0; c < nc; c++) {
          const lit = (nr - r) / nr < lvl + hash(c * 7 + r * 3) * 0.12;
          FR(gx + c * cwd, y + r * 10 + 1, cwd - 3, 6, lit ? A('a', 0.92) : A('a', 0.13));
        }
      for (let i = 0; i < rows; i++) {
        const yy = y + 2 + i * rh,
          hit = (rows - i) / rows < lvl;
        SR(x + 1.5, yy, lw - 3, rh - 5, A('a', hit ? 1 : 0.7), 1.5);
        T(`${unit}-${pad(off + i, 3)}`, x + 6, yy + fs * 0.95, FB(fs * 0.92, 800), A('a'), 'left', 'middle');
        T(
          clipT(parts[(i + off) % parts.length] + ' : BIOLOGICAL INTERSTICE', lw - 12, FC(fs * 0.74, 700)),
          x + 6,
          yy + fs * 2.15,
          FC(fs * 0.74, 700),
          A('a', 0.85),
          'left',
          'middle'
        );
      }
      if (lvl > 0.62 && flip(t, 1.6)) {
        const fz = Math.min(h * 0.13, w * 0.075);
        mbox([['PENETRATING', 1]], x + w / 2, y + h / 2 - fz * 0.85, fz, 'a', 'center');
      }
    },
  };
});
