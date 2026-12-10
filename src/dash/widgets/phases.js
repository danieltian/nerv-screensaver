import { clamp, flip, pad, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, T } from '../../core/type.js';
import { FR, lbox } from '../../core/draw.js';
import { def } from '../widget.js';

def('phases', { minW: 220, minH: 150, pref: 'tall', w: 1.1, era: { tv: 1.5, eoe: 1.5, rb: 0.7 } }, p => {
  const nc = clamp(Math.floor(p.cw / 80), 2, 4),
    nr = clamp(Math.floor((p.ch - 40) / 17), 4, 14),
    title = pick(['DECONTAMINATION', '除染作業', 'PHASE CONTROL', 'LCL PURGE']),
    sp = Array.from({ length: nc }, () => rr(0.8, 1.6)),
    t0 = { v: null };
  return {
    title,
    draw(x, y, w, h, t) {
      if (t0.v === null) t0.v = t;
      const lt = t - t0.v,
        cw = w / nc,
        fs = Math.min(11, h * 0.06),
        rh = (h - fs * 4.6) / nr;
      for (let c = 0; c < nc; c++) {
        const cx = x + c * cw,
          done = Math.floor(lt * sp[c]) % (nr + 5);
        lbox('START', cx + cw / 2, y + 1, fs * 0.9, 'a', false, 'center', '#000');
        for (let r = 0; r < nr; r++) {
          const yy = y + fs * 2.1 + r * rh,
            g = r < done;
          T(
            'PHASE ' + pad(r + 1),
            cx + 3,
            yy + rh / 2,
            FB(Math.min(fs * 0.7, cw * 0.09), 800),
            A('a', 0.8),
            'left',
            'middle'
          );
          FR(cx + cw * 0.46, yy + rh * 0.18, cw * 0.46, rh * 0.64, g ? '#5af0a0' : A('r', 0.85));
        }
        if (done >= nr && flip(lt, 2))
          lbox('FINISHED', cx + cw / 2, y + h - fs * 1.5, fs * 0.75, 'a', false, 'center', '#000');
      }
    },
  };
});
