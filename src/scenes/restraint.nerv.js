import { X } from '../core/canvas.js';
import { chance, flip, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

/* Restraint release, NERV version: the intruder bands (104987: colour bands running the full height of the screen,
   a boxed label set vertically in each).
   - each lock group is one band from top to bottom, the five of them spanning the width (wider for the groups of
     six); a band is red while its group holds, its group's name boxed vertically in its lower part with the
     Japanese name set downward beside it;
   - its bolts are fat black notches cut across its upper part; as a bolt lets go its notch closes up in two
     drawings on twos and is gone, so the band runs whole; when the last one goes the band takes one white cel and
     turns green. The group at work has its name box swapping solid and outline;
   - in about half the showings one bolt sticks (?v=stuck|clean pins it): its notch swaps white and black, the
     band's box reads ERROR and a white NOT RELEASED box names the bolt; RETRY, and it goes;
   - across the middle a black band holds the boxed title and the released count, giant;
   - at the end the whole field is green with 拘束解除 and RELEASED giant in black, held.
   Same random draws, timeline and sounds as the original (restraint.js). */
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

  /* ---------- layout ----------
     The bands span the width edge to edge, a gap between them, each as wide as 2 + its bolts; the black band
     across the middle (mid), the notches above it (nt0–nt1), the labels under it (lb0–lb1). */
  function geo(w, h, port) {
    const gap = port ? 10 : 16,
      wt = gs.map(g => 2 + g.n),
      sw = wt.reduce((a, b) => a + b, 0),
      u = (w - gap * (gs.length - 1)) / sw;
    let x = 0;
    const bands = gs.map((g, i) => {
      const r = [x, wt[i] * u];
      x += wt[i] * u + gap;
      return r;
    });
    if (!port) return { port, bands, mid: [352, 200], nt: [44, 316], lb: [592, 836] };
    const my = Math.round(h * 0.42);
    return { port, bands, mid: [my, 300], nt: [70, my - 40], lb: [my + 400, h - 60] };
  }
  // a bolt's notch height at lt: whole while it holds, closing up in two drawings on twos as it lets go, then 0
  function notch(b, lt, nh) {
    if (lt < b.t) return nh;
    const s = Math.floor((lt - b.t) * 12);
    return s === 0 ? nh * 0.55 : s === 1 ? nh * 0.2 : 0;
  }
  // the name box set vertically, reading downward, and the Japanese name set downward beside it
  function label(g, x, bw, y0, y1, ink, solid, word, port, bc) {
    let fs = port ? 42 : 28,
      jf = Math.min(port ? 40 : 28, (y1 - y0) / (g.jp.length * 1.04));
    // narrow bands take smaller words
    const k = Math.min(1, (bw - 24) / (fs * 1.5 + 10 + jf));
    fs *= k;
    jf *= k;
    const f = FB(fs, 900),
      en = word || g.en,
      tw = MW(en, f) * 0.9,
      bh = fs * 1.5, // the box's thickness across the band
      bl = Math.min(y1 - y0, tw + fs * 1.2),
      gw = bh + 10 + jf,
      bx = x + bw / 2 - gw / 2;
    X.save();
    X.translate(bx + bh, y0);
    X.rotate(Math.PI / 2);
    if (solid) FR(0, 0, bl, bh, ink);
    else SR(2, 2, bl - 4, bh - 4, ink, 4);
    T(en, bl / 2, bh / 2 + 1, f, solid ? bc : ink, 'center', 'middle', 0.9);
    X.restore();
    const jx = bx + bh + 10 + jf / 2;
    [...g.jp].forEach((ch, i) => TI(ch, jx, y0 + jf * (i * 1.04 + 0.52), FM(jf, 900), ink, 'center', 'middle'));
  }
  // a group's state at lt: 'r' locked or at work, 'w' its white cel, 'g' released
  function gst(g, lt) {
    if (lt < g.t1) return 'r';
    return lt - g.t1 < 2 * AF ? 'w' : 'g';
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
        g = geo(w, h, port),
        fin = lt >= tAll,
        done = bolts.filter(b => lt >= b.t).length,
        M = port ? 44 : 60;

      /* --- the end: the whole field green, the giant words in black, held --- */
      if (fin) {
        const G = A('g');
        FR(0, 0, w, h, G);
        const jz = Math.min(
            port ? 260 : 250,
            fit('拘束解除', z => FM(z, 900), w - 2 * M, 999)
          ),
          cy = port ? h * 0.4 : h * 0.4,
          ez = Math.min(
            port ? 170 : 150,
            fit('RELEASED', z => FB(z / 0.72, 900), w - 2 * M, 999, 0.62)
          );
        TI('拘束解除', w / 2, cy, FM(jz, 900), '#000', 'center', 'middle');
        big('RELEASED', w / 2, cy + jz * 0.62 + ez + 20, ez, '#000', 'center', 0.62);
        FR(0, cy + jz * 0.62 + ez + 70, w, 8, '#000');
        T(
          `ALL ${pad(N)} BOLTS RELEASED  //  拘束具 全解除  //  EVA-${unit}  CAGE ${pad(cage)}`,
          w / 2,
          cy + jz * 0.62 + ez + 120,
          FC(
            Math.min(
              port ? 30 : 28,
              fit(
                `ALL ${pad(N)} BOLTS RELEASED  //  拘束具 全解除  //  EVA-${unit}  CAGE ${pad(cage)}`,
                z => FC(z, 700),
                w - 2 * M,
                99
              )
            ),
            700
          ),
          '#000',
          'center',
          'middle'
        );
        lbox('RESTRAINT RELEASE', M, port ? 60 : 44, port ? 30 : 28, '#000', false, 'left', null);
        return X.restore();
      }

      /* --- the bands --- */
      const [nt0, nt1] = g.nt,
        [lb0, lb1] = g.lb,
        nh = port ? 64 : 34;
      gs.forEach((gg, i) => {
        const [x, bw] = g.bands[i],
          s = gst(gg, lt),
          col = A(s);
        FR(x, 0, bw, h, col);
        // the notches, spread down the upper part
        const pitch = (nt1 - nt0) / gg.n;
        gg.b.forEach((b, k) => {
          const cy = nt0 + pitch * (k + 0.5),
            fail = b.tf != null && lt >= b.tf && lt < b.t,
            hh = notch(b, lt, nh);
          if (hh <= 0) return;
          FR(x, cy - hh / 2, bw, hh, fail && flip(lt, 5) ? A('w') : '#000');
        });
        // the name, set vertically: solid while its group is at work (swapping) or stuck
        const busy = lt >= gg.t0 && lt < gg.t1,
          err = gg.b.some(b => b.tf != null && lt >= b.tf && lt < b.t);
        label(gg, x, bw, lb0, lb1, '#000', err ? flip(lt, 5) : busy && flip(lt, 3), err ? 'ERROR' : null, port, col);
      });

      /* --- the black band across the middle: the title and the count --- */
      const [my, mh] = g.mid,
        O = A('a');
      FR(0, my, w, mh, '#000');
      const cz = port ? 170 : 132,
        cs = `${pad(done)}/${pad(N)}`,
        cf = FB(cz / 0.72, 900);
      if (!port) {
        cap('RESTRAINT RELEASE', `拘束具 解除   EVA-${unit}  CAGE ${pad(cage)}`, M, my + 40, 30, 'a');
        T('RELEASED  解除数', w - M, my + 34, FB(24, 900), O, 'right', 'middle');
        T(cs, w - M, my + mh - 22, cf, O, 'right', 'alphabetic', 0.62);
      } else {
        cap('RESTRAINT RELEASE', `拘束具 解除   EVA-${unit}  CAGE ${pad(cage)}`, M, my + 30, 30, 'a');
        T('RELEASED  解除数', w - M, my + 40, FB(26, 900), O, 'right', 'middle');
        T(cs, w / 2, my + mh - 24, cf, O, 'center', 'alphabetic', 0.62);
      }
      // the stuck bolt named in a white box: in the middle of the band, or just under it on a tall screen
      if (stuck && lt >= stuck.tf && lt < stuck.t) {
        const retry = lt >= stuck.tf + 0.55,
          s2 = retry ? 'RETRY  No.' + pad(stuck.no) : 'No.' + pad(stuck.no) + '  NOT RELEASED',
          fs = port ? 34 : 34;
        lbox(
          s2,
          port ? w / 2 : w * 0.48,
          port ? my + mh + 24 : my + mh / 2 - fs * 0.72,
          fs,
          'w',
          !retry && flip(lt, 5),
          'center',
          '#000'
        );
      }
      X.restore();
    },
  });
});
