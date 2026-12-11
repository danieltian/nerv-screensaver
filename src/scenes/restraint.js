import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, pad, pick, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, TI, fit } from '../core/type.js';
import { flickered, FR, SR, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) => FB(fit(s, z => FB(z, w), maxW, maxS, sx), w),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) => FC(fit(s, z => FC(z, 700), maxW, maxS), 700);

const AF = 1 / 24,
  HU = 1.7; // a group header's height, in rows

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
// split the groups, in order, into ncol columns with the smallest tallest column (5 groups: a handful of splits)
function split(loads, ncol) {
  let best = null;
  const go = (i, cols) => {
    if (cols.length === ncol - 1) {
      const c = [...cols, i],
        st = [0, ...c.slice(0, -1)],
        cl = c.map((e, k) => loads.slice(st[k], e).reduce((a, b) => a + b, 0));
      if (cl.some(v => v === 0)) return;
      const m = Math.max(...cl);
      if (!best || m < best.m) best = { m, st, en: c };
      return;
    }
    for (let j = (cols.length ? cols[cols.length - 1] : 0) + 1; j < loads.length; j++) go(loads.length, [...cols, j]);
  };
  if (ncol <= 1) return { m: loads.reduce((a, b) => a + b, 0), st: [0], en: [loads.length] };
  go(loads.length, []);
  return best;
}
// a chunky check mark in a w×w box
function check(x, y, w, c) {
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(x + w * 0.08, y + w * 0.52);
  X.lineTo(x + w * 0.24, y + w * 0.36);
  X.lineTo(x + w * 0.42, y + w * 0.56);
  X.lineTo(x + w * 0.8, y + w * 0.1);
  X.lineTo(x + w * 0.96, y + w * 0.26);
  X.lineTo(x + w * 0.42, y + w * 0.9);
  X.closePath();
  X.fill();
}

/* Restraint release board: an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot.
   Numbered lock bolts No.01–22/24 in five groups (SAFETY LOCK of 2–4, FIRST / SECOND / THIRD LOCK BOLTS of 6,
   UMBILICAL BRIDGE of 2, which goes second in some showings), each a row: the number, a bolt drawn in its clamp, a
   flat LOCKED bar, a tick box. The groups let go in order, a bolt every 3–5 anime frames: one white cel, then the pin
   pulls back out of the clamp in three drawings on twos, the bar turns RELEASED and the tick drops in. A cleared
   group's header flips between outline and solid green on every anime frame for half a second, then stays solid.
   In about half the showings one bolt sticks (?v=stuck|clean pins it): its bar flashes ERROR, the band reads NOT
   RELEASED (red, 2.5 Hz), then RETRY, and it goes. The board ends on the band's ALL RELEASED / 拘束具 全解除, the
   title block turning green with it. Groups flow into as many columns as the window's shape allows; a short
   column's leftover is a hatched SPARE block. */
EV('restraint', { tv: 1.4, eoe: 1, rb: 1.2 }, 'tension', () => {
  const once = mkOnce(),
    unit = pick(['00', '01', '02', '01']),
    cage = ri(2, 9),
    sn = ri(2, 4),
    gs = [
      { en: 'SAFETY LOCK', jp: '安全装置', n: sn },
      { en: 'FIRST LOCK BOLTS', jp: '第一拘束具', n: 6 },
      { en: 'SECOND LOCK BOLTS', jp: '第二拘束具', n: 6 },
      { en: 'THIRD LOCK BOLTS', jp: '第三拘束具', n: 6 },
      { en: 'UMBILICAL BRIDGE', jp: 'アンビリカルブリッジ', n: 2 },
    ];
  if (chance(0.4)) gs.splice(1, 0, gs.pop());
  // the release schedule, on whole anime frames
  const bolts = [],
    // ?v=stuck|clean pins the stuck-bolt variant for test captures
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
        b.tf = t; // fails here, the sequence halts on it, then RETRY lets it go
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

  // ---- parts, in design units ----
  function title([x, y, w, h], lt) {
    const fin = lt >= tAll,
      k = fin ? 'g' : 'a',
      bw = w * 0.34,
      j = '拘束具 解除';
    FR(x, y, bw, h, A(k));
    TI(j, x + bw / 2, y + h * 0.54, fM(j, bw * 0.88, h * 0.66), '#000', 'center', 'middle', 1, 2);
    const ex = x + bw + 20,
      ew = w * 0.42,
      e = 'RESTRAINT RELEASE';
    TI(e, ex, y + h * 0.5, fB(e, ew, h * 0.62, 900, 0.8), A(k), 'left', 'middle', 0.8);
    const sub = 'LOCK BOLT RELEASE SEQUENCE // CAGE ' + pad(cage);
    TI(sub, ex, y + h * 0.92, fC(sub, ew, h * 0.18), A(k), 'left', 'alphabetic');
    // unit tag and the elapsed clock
    const tw = w - bw - ew - 40,
      rx = x + w - tw;
    if (tw < 60) return;
    SR(rx, y + 2, tw - 2, h - 4, A(k), 3);
    const tg = 'EVA-' + unit;
    TI(tg, rx + tw / 2, y + h * 0.27, fB(tg, tw * 0.8, h * 0.28, 900), A(k), 'center', 'middle');
    const f = Math.floor(lt * 24),
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
    seven(clk, rx + tw / 2, y + h * 0.5, Math.min(h * 0.38, (tw * 0.86) / 4.9), A('w'), 'rgba(0,0,0,0)', 'center');
  }

  function header(g, [x, y, w, h], lt) {
    const clr = lt >= g.t1,
      solid = clr && (lt - g.t1 > 0.5 || flip(lt - g.t1, 24)),
      run = lt >= g.t0 && !clr,
      k = clr ? 'g' : 'a';
    if (solid) FR(x, y, w, h, A('g'));
    else {
      SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
      SR(x + 7, y + 7, w - 14, h - 14, A(k), 1.5);
    }
    const c = solid ? '#000' : A(k),
      tw = w * 0.72;
    TI(g.jp, x + 14, y + h * 0.38, fM(g.jp, tw, h * 0.36), c, 'left', 'middle', 1, 1);
    TI(g.en, x + 14, y + h * 0.75, fC(g.en, tw, h * 0.24), c, 'left', 'middle');
    // the group's state tag at the right
    const tg = clr ? '解除' : run ? '作動' : '固定',
      ts = Math.min(h * 0.26, (w - tw - 30) * 0.4),
      tk = clr ? 'g' : run ? 'a' : 'r';
    if (ts > 6 && (!run || flip(lt, 6))) {
      const bw = ts * 2.5,
        bx = x + w - 12 - bw,
        by = y + h * 0.5 - ts * 0.75;
      if (solid) SR(bx, by, bw, ts * 1.5, '#000', 2);
      else FR(bx, by, bw, ts * 1.5, A(tk));
      TI(tg, bx + bw / 2, by + ts * 0.78, FM(ts), '#000', 'center', 'middle', 1, 0.5);
    }
  }

  function row(b, [x, y, w, h], lt) {
    const r = lt - b.t,
      rel = r >= 0,
      err = !rel && b.tf != null && lt >= b.tf,
      retry = err && lt >= b.tf + 0.55,
      white = rel && r < AF,
      kp = rel ? Math.min(3, Math.floor(r * 12) + 1) : 0, // pin drawings
      nw = w * 0.18,
      gw = w * 0.15,
      cw = Math.min(h * 0.8, w * 0.1),
      bx = x + nw + gw + 12,
      bw = w - nw - gw - cw - 26,
      ac = A('a');
    // the number
    const ns = Math.min(h * 0.62, fit('00', s => FB(s, 900), nw * 0.62, 99));
    TI('No.', x + 2, y + h * 0.62, FB(ns * 0.42, 800), ac, 'left', 'alphabetic');
    TI(pad(b.no), x + nw - 4, y + h * 0.5, FB(ns, 900), rel ? A('g') : A('w'), 'right', 'middle', 0.9);
    // the bolt: housing at left, clamp at right, the pin pulled back in three drawings
    const gx = x + nw + 4,
      gh = h * 0.7,
      gy = y + (h - gh) / 2;
    SR(gx, gy + gh * 0.18, gw * 0.4, gh * 0.64, ac, 2);
    SR(gx + gw * 0.7, gy, gw * 0.28, gh, rel ? A('g') : ac, 2.5);
    const pr = lerp(gx + gw * 0.92, gx + gw * 0.36, kp / 3);
    const pc = rel ? A('g') : err && flip(lt, 12) ? A('w') : A('r');
    FR(gx + gw * 0.06, gy + gh * 0.34, pr - gx - gw * 0.06, gh * 0.32, pc);
    // the status bar
    let fc = A('r'),
      tc = '#000',
      word = 'LOCKED';
    if (white) [fc, word] = [A('w'), 'RELEASED'];
    else if (rel) [fc, word] = [A('g'), 'RELEASED'];
    else if (retry) [fc, word] = [flip(lt, 12) ? A('a') : null, 'RETRY'];
    else if (err) [fc, word] = [flip(lt, 12) ? A('r') : null, 'ERROR'];
    if (fc) FR(bx, y + h * 0.1, bw, h * 0.8, fc);
    else {
      SR(bx + 1.5, y + h * 0.1 + 1.5, bw - 3, h * 0.8 - 3, retry ? A('a') : A('r'), 3);
      tc = retry ? A('a') : A('r');
    }
    const ws = Math.min(h * 0.56, fit('RELEASED', s => FB(s, 900), bw * 0.88, 99, 0.8));
    TI(word, bx + bw / 2, y + h * 0.53, FB(ws, 900), tc, 'center', 'middle', 0.8);
    // the tick box
    const cx = x + w - cw - 2,
      cy = y + (h - cw) / 2;
    SR(cx, cy, cw, cw, rel ? A('g') : A('a', 0.6), 2.5);
    if (rel && r >= AF * 2) check(cx + cw * 0.1, cy + cw * 0.08, cw * 0.84, A('g'));
  }

  function spare([x, y, w, h]) {
    stripes(x, y, w, h, A('a', 0.13), 12, 0);
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a', 0.45), 2);
    const s = Math.min(22, w * 0.08);
    FR(x + 8, y + 8, s * 5.4, s * 1.5, '#000');
    TI('予備', x + 14, y + 8 + s * 0.8, FM(s), A('a', 0.6), 'left', 'middle', 1, 0.5);
    TI('SPARE', x + 14 + s * 2.3, y + 8 + s * 0.84, FB(s * 0.8, 800), A('a', 0.6), 'left', 'middle');
  }

  function band([x, y, w, h], lt) {
    const fin = lt >= tAll,
      nRel = bolts.filter(b => lt >= b.t).length,
      err = stuck && lt >= stuck.tf && lt < stuck.t,
      retry = err && lt >= stuck.tf + 0.55,
      k = fin ? 'g' : err && !retry ? 'r' : 'a',
      // ALL RELEASED comes in swapping solid and outline at 2.5 Hz for 1.2 s; the error message the same way
      inv = fin ? lt - tAll > 1.2 || flip(lt - tAll, 5) : err && !retry && flip(lt - stuck.tf, 5),
      lw = w * 0.15;
    if (inv) FR(x, y, w, h, A(k));
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 8, y + 8, w - 16, h - 16, inv ? '#000' : A(k), 2);
    const c = inv ? '#000' : A(k);
    if (fin) {
      const e = 'ALL RELEASED',
        j = '拘束具 全解除',
        fs = fit(e, s => FB(s, 900), w * 0.56, h * 0.8, 0.84),
        tw = MW(e, FB(fs, 900)) * 0.84,
        jw = w - tw - 120;
      TI(e, x + 40, y + h * 0.54, FB(fs, 900), c, 'left', 'middle', 0.84);
      if (jw > 60) TI(j, x + 80 + tw, y + h * 0.54, fM(j, jw, h * 0.52), c, 'left', 'middle', 1, 1.5);
      return;
    }
    FR(x + 8, y + 8, lw, h - 16, A(k));
    TI('SEQUENCE', x + 8 + lw / 2, y + h * 0.36, fB('SEQUENCE', lw * 0.82, h * 0.22, 900), '#000', 'center', 'middle');
    const jf = fM('解除手順', lw * 0.8, h * 0.24);
    TI('解除手順', x + 8 + lw / 2, y + h * 0.7, jf, '#000', 'center', 'middle', 1, 0.6);
    // count: released / total
    const nh = h * 0.5,
      cr = x + w - 24,
      tot = '/' + pad(N);
    TI(tot, cr, y + h * 0.76, FB(nh * 0.6, 900), A(k), 'right', 'alphabetic');
    const ttw = MW(tot, FB(nh * 0.6, 900));
    seven(pad(nRel), cr - ttw - 10, y + h * 0.26, nh, A('w'), 'rgba(0,0,0,0)', 'right');
    const px = x + lw + 34,
      pw = cr - ttw - nh * 1.4 - 40 - px;
    if (err) {
      const m = retry ? 'RETRY // BOLT No.' + pad(stuck.no) : 'BOLT No.' + pad(stuck.no) + ' NOT RELEASED',
        mj = retry ? '再試行' : '解除不能',
        fs = fit(m, s => FB(s, 900), pw * 0.7, h * 0.5, 0.86),
        tw = MW(m, FB(fs, 900)) * 0.86;
      if (!retry || flip(lt, 6)) {
        TI(m, px, y + h * 0.54, FB(fs, 900), c, 'left', 'middle', 0.86);
        TI(mj, px + tw + 24, y + h * 0.54, fM(mj, pw - tw - 30, h * 0.44), c, 'left', 'middle', 1, 1);
      }
      return;
    }
    // progress cells, one per bolt; a hazard strip under them while the sequence runs
    const p = pw / N,
      run = lt >= gs[0].t0;
    for (let i = 0; i < N; i++) {
      const cx = px + i * p;
      if (i < nRel) FR(cx + 2, y + h * 0.2, p - 4, h * 0.4, A('g'));
      else SR(cx + 3, y + h * 0.2 + 1, p - 6, h * 0.4 - 2, A('r', 0.8), 2);
    }
    if (run) stripes(px, y + h * 0.68, pw, h * 0.14, A('a'), 10, Math.floor(lt * 12) * 5);
  }

  return flickered({
    dur: tAll + 2.4,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('in', true, () => sfx('stat'));
      once('go', lt >= gs[0].t0, () => sfx('field'));
      for (const b of bolts) if (lt >= b.t) once('b' + b.no, true, () => chatS('relay'));
      gs.forEach((g, i) => once('g' + i, lt >= g.t1, () => sfx('stamp')));
      if (stuck) {
        once('err', lt >= stuck.tf, () => sfx('ng'));
        once('retry', lt >= stuck.tf + 0.55, () => chatS('tick', false));
      }
      once('all', lt >= tAll, () => sfx('ok'));
      const [dw, dh, port] = space(),
        M = 36,
        th = port ? 124 : 110,
        bh = port ? 120 : 108,
        head = [M, 26, dw - 2 * M, th],
        bnd = [M, dh - 26 - bh, dw - 2 * M, bh],
        by0 = 26 + th + 26,
        bH = dh - 26 - bh - 26 - by0,
        bW = dw - 2 * M,
        gap = 22,
        ncol = Math.min(gs.length, Math.max(2, Math.floor((bW + gap) / (228 + gap)))),
        loads = gs.map(g => g.n + HU),
        sp = split(loads, ncol),
        cw = (bW - gap * (ncol - 1)) / ncol,
        rh = Math.min(86, bH / sp.m);
      title(head, lt);
      for (let c = 0; c < ncol; c++) {
        const x = M + c * (cw + gap);
        let y = by0;
        for (let gi = sp.st[c]; gi < sp.en[c]; gi++) {
          const g = gs[gi];
          header(g, [x, y, cw, rh * HU - 10], lt);
          y += rh * HU;
          for (const b of g.b) {
            row(b, [x, y, cw, rh - 8], lt);
            y += rh;
          }
        }
        // a short column's leftover is a hatched SPARE block
        const rest = by0 + bH - y;
        if (rest > rh * 1.3) spare([x, y + 6, cw, rest - 6]);
      }
      band(bnd, lt);
      X.restore();
    },
  });
});
