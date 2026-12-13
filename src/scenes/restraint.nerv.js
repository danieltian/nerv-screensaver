import { X } from '../core/canvas.js';
import { chance, flip, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, T } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

/* Restraint release, NERV version: the START / DECONTAM columns (v4-S29's tail, the bars under START): one column
   per lock group, a fat bar per bolt, red while it holds and green once it lets go; the groups go in order.
   - each column is headed by the group's name in a box with its Japanese name under it, and ends in its state:
     LOCKED (red outline), RELEASING (orange, blinking), RELEASED (solid green);
   - a bolt lets go with one white cel, then its bar is green;
   - in about half the showings one bolt sticks (?v=stuck|clean pins it): its bar swaps red and black, the column
     ends in ERROR and a red NOT RELEASED box names it; RETRY, and it goes;
   - the count of released bolts at the foot; at the end a green ALL RELEASED card over the middle, flashing on
     and off twice, then held.
   Same groups, timing and sounds as the original (restraint.js). */
EVN('restraint', { tv: 1.4, eoe: 1, rb: 1.2 }, 'tension', () => {
  const once = mkOnce(),
    unit = pick(['00', '01', '02', '01']),
    cage = ri(2, 9),
    sn = ri(2, 4),
    gs = [
      { en: 'SAFETY LOCK', jp: '安全装置', n: sn },
      { en: '1ST LOCK BOLTS', jp: '第一拘束具', n: 6 },
      { en: '2ND LOCK BOLTS', jp: '第二拘束具', n: 6 },
      { en: '3RD LOCK BOLTS', jp: '第三拘束具', n: 6 },
      { en: 'UMBILICAL BRIDGE', jp: 'アンビリカルブリッジ', n: 2 },
    ];
  if (chance(0.4)) gs.splice(1, 0, gs.pop());
  const bolts = [],
    pin = new URLSearchParams(location.search).get('v'),
    stuckG = pin === 'stuck' || (pin !== 'clean' && chance(0.5)) ? ri(1, 3) : -1;
  let t = Math.round(rr(0.6, 0.85) * 24) * AF,
    no = 0;
  gs.forEach((g, gi) => {
    g.t0 = t;
    g.b = [];
    const si = gi === stuckG ? ri(1, g.n - 1) : -1;
    for (let k = 0; k < g.n; k++) {
      t += ri(3, 5) * AF;
      const b = { no: ++no, t, tf: null };
      if (k === si) {
        b.tf = t;
        b.t = t = t + Math.round(rr(1.0, 1.25) * 24) * AF;
      }
      g.b.push(b);
      bolts.push(b);
    }
    g.t1 = t + 3 * AF;
    t = g.t1 + Math.round(rr(0.42, 0.7) * 24) * AF;
  });
  const N = bolts.length,
    tAll = gs[gs.length - 1].t1 + 0.3,
    stuck = bolts.find(b => b.tf != null);

  // the columns' boxes: five in a row, or three over two on a tall screen
  function cols(w, h, port) {
    if (!port) {
      const m = 70,
        gp = 44,
        cw = (w - m * 2 - gp * 4) / 5;
      return gs.map((g, i) => [m + i * (cw + gp), 150, cw, 620]);
    }
    const m = 50,
      gp = 34,
      cw = (w - m * 2 - gp * 2) / 3,
      ch = Math.min(640, (h - 560) / 2);
    return gs.map((g, i) => [m + (i % 3) * (cw + gp), 230 + Math.floor(i / 3) * (ch + 50), cw, ch]);
  }
  function column(g, [x, y, cw, ch], lt) {
    const O = A('a'),
      cx = x + cw / 2,
      top = y + 96,
      bot = y + ch - 74,
      pitch = (bot - top) / 6,
      bh = pitch * 0.7,
      fs = cw < 200 ? 16 : 19;
    cap(g.en, g.jp, cx, y, fs, 'a', 'center');
    let err = false;
    for (let k = 0; k < 6; k++) {
      const by = top + k * pitch,
        b = g.b[k];
      if (!b) {
        // a spare slot: an outline only
        SR(x + 40, by, cw - 40, bh, A('a', 0.35), 1.5);
        continue;
      }
      T(pad(b.no), x + 30, by + bh / 2, FC(17, 700), O, 'right', 'middle');
      const fail = b.tf != null && lt >= b.tf && lt < b.t;
      if (fail) err = true;
      const c = lt >= b.t ? (lt - b.t < AF ? '#fff' : A('g')) : fail ? (flip(lt, 5) ? A('r') : '#000') : A('r');
      FR(x + 40, by, cw - 40, bh, c);
      if (fail) {
        SR(x + 41, by + 1, cw - 42, bh - 2, A('r'), 2);
        T(
          flip(lt, 5) ? 'ERROR' : '',
          x + 40 + (cw - 40) / 2,
          by + bh / 2 + 1,
          FB(bh * 0.5, 900),
          '#000',
          'center',
          'middle',
          0.8
        );
      }
    }
    const sy = y + ch - 44;
    if (lt >= g.t1) lbox('RELEASED', cx, sy, 20, 'g', true, 'center');
    else if (err) lbox('ERROR', cx, sy, 20, 'r', flip(lt, 2.5), 'center');
    else if (lt >= g.t0) lbox('RELEASING', cx, sy, 20, 'a', flip(lt, 3), 'center');
    else lbox('LOCKED', cx, sy, 20, 'r', false, 'center', null);
  }

  return flickered({
    dur: tAll + 2.4,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('go', lt >= gs[0].t0, () => sfx('field'));
      for (const b of bolts) if (lt >= b.t) once('b' + b.no, true, () => chatS('relay'));
      gs.forEach((g, i) => once('g' + i, lt >= g.t1, () => sfx('stamp')));
      if (stuck) {
        once('err', lt >= stuck.tf, () => sfx('ng'));
        once('retry', lt >= stuck.tf + 0.55, () => chatS('tick', false));
      }
      once('all', lt >= tAll, () => sfx('ok'));
      const { w, h, port } = stage(),
        fin = lt >= tAll,
        done = bolts.filter(b => lt >= b.t).length;
      cap('RESTRAINT RELEASE', '拘束具 解除   LOCK BOLT RELEASE SEQUENCE', port ? 50 : 70, 44, 30, fin ? 'g' : 'a');
      cap('EVA-' + unit, 'CAGE ' + pad(cage), w - (port ? 50 : 70), port ? 130 : 44, 30, 'a', 'right');
      const cs = cols(w, h, port);
      gs.forEach((g, i) => column(g, cs[i], lt));
      // the foot: the stuck bolt, the elapsed time, the count
      const fy = port ? h - 150 : 868,
        lx = port ? 50 : 70,
        rx = w - lx;
      if (stuck && lt >= stuck.tf && lt < stuck.t) {
        const retry = lt >= stuck.tf + 0.55;
        lbox(
          retry ? 'RETRY  No.' + pad(stuck.no) : 'No.' + pad(stuck.no) + '  NOT RELEASED',
          lx,
          fy - (port ? 120 : 62),
          24,
          'r',
          !retry && flip(lt, 2.5)
        );
      }
      T('ELAPSED  00:00:' + pad(Math.floor(Math.min(lt, tAll))), lx, fy, FC(20, 700), A('a'));
      T('RELEASED', rx, fy - 52, FC(20, 700), A(fin ? 'g' : 'a'), 'right');
      big(pad(done) + ' / ' + pad(N), rx, fy, 44, A(fin ? 'g' : 'b'), 'right', 0.7);
      // the end: the card over the middle, on and off twice on twos, then held
      if (fin) {
        const s = lt - tAll,
          on = s > 0.5 || Math.floor(s * 12) % 2 === 0;
        if (on) {
          const cw = Math.min(w - 120, 980),
            chh = 230,
            cx = w / 2,
            cy = port ? h / 2 : 460;
          X.save();
          FR(cx - cw / 2 - 10, cy - chh / 2 - 10, cw + 20, chh + 20, '#000');
          FR(cx - cw / 2, cy - chh / 2, cw, chh, A('g'));
          big('ALL RELEASED', cx, cy + 34, 96, '#000', 'center', 0.62);
          T('拘束具 全解除', cx, cy + 86, FM(30, 900), '#000', 'center', 'middle');
          X.restore();
        }
      }
      X.restore();
    },
  });
});
