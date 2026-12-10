import { X } from '../../core/canvas.js';
import { chance, pick, rr } from '../../core/util.js';
import { A } from '../../core/era.js';
import { FB, FM, FX, T, clipT } from '../../core/type.js';
import { blink, chamf } from '../../core/draw.js';
import { PROPOSALS } from '../../core/vocab.js';
import { chatS } from '../../audio/sfx.js';
import { def } from '../widget.js';

def('magi', { minW: 170, minH: 100, pref: 'wide', w: 2, era: { tv: 1, eoe: 1.6, rb: 0.8 } }, p => {
  const nm = ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3'];
  let st = [0, 0, 0],
    next = rr(1, 3);
  const pr = pick(PROPOSALS);
  const title = pick(['MAGI SYSTEM', 'MAGI', '三賢者', '合議システム']);
  return {
    title,
    draw(x, y, w, h, t, dt) {
      next -= dt;
      if (next <= 0) {
        const pend = [0, 1, 2].filter(i => !st[i]);
        if (pend.length) {
          const i = pick(pend);
          st[i] = chance(0.62) ? 1 : 2;
          chatS(st[i] === 1 ? 'ok' : 'blip', st[i] === 1 ? 0 : 300);
          next = rr(0.6, 1.5);
        } else {
          st = [0, 0, 0];
          next = rr(2.5, 3.5);
        }
      }
      const tf = Math.min(14, h * 0.12);
      T('提訴', x + 4, y + 3, FM(tf, 900), A('a'), 'left', 'top');
      T(
        clipT(`${pr[0]} / ${pr[1]}`, w - tf * 3, FX(pr[0], tf, 700)),
        x + tf * 2.6,
        y + 3,
        FX(pr[0], tf, 700),
        A('w', 0.9),
        'left',
        'top'
      );
      const bw = (w - 16) / 3,
        bh = h * 0.5,
        by = y + h * 0.24;
      for (let i = 0; i < 3; i++) {
        const bx = x + 4 + i * (bw + 4),
          s = st[i];
        chamf(bx, by, bw, bh, Math.min(10, bw * 0.1));
        X.fillStyle = s === 0 ? A('a', blink(t + i * 0.3, 2) ? 0.16 : 0.05) : s === 1 ? A('g', 0.92) : A('r', 0.92);
        X.fill();
        X.strokeStyle = A('a', 0.9);
        X.lineWidth = 2;
        X.stroke();
        T(nm[i], bx + bw / 2, by + bh * 0.2, FB(Math.min(12, bw * 0.1), 800), s ? '#000' : A('a'), 'center', 'middle');
        T(
          s === 0 ? '審議中' : s === 1 ? '承認' : '否決',
          bx + bw / 2,
          by + bh * 0.62,
          FM(Math.min(bh * 0.38, bw * 0.24)),
          s ? '#000' : A('a', 0.85),
          'center',
          'middle'
        );
      }
      if (st.every(s => s)) {
        const ok = st.filter(s => s === 1).length >= 2,
          rf = Math.min(h * 0.2, 24);
        T(ok ? '可決' : '否決', x + w / 2, y + h - rf * 0.55, FM(rf), A(ok ? 'g' : 'r'), 'center', 'middle');
        T(
          ok ? 'PASSED' : 'REJECTED',
          x + w / 2 + rf * 1.6,
          y + h - rf * 0.55,
          FB(rf * 0.6, 800),
          A(ok ? 'g' : 'r'),
          'left',
          'middle'
        );
      } else
        T(
          'DELIBERATING',
          x + w / 2,
          y + h - 9,
          FB(Math.min(12, h * 0.11), 700),
          A('a', blink(t, 1.5) ? 0.9 : 0.4),
          'center',
          'middle'
        );
    },
  };
});
