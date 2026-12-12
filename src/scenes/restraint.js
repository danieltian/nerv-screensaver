import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI, fit } from '../core/type.js';
import { flickered, FR, SR, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) =>
    FB(
      fit(s, z => FB(z, w), maxW, maxS, sx),
      w
    ),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) =>
    FC(
      fit(s, z => FC(z, 700), maxW, maxS),
      700
    );

const AF = 1 / 24,
  NR = 6; // rows in a column: the largest group

// diagonal stripes of width s over every rectangle in rs, as one clip and one fill
function hatch(rs, c, s) {
  X.save();
  X.beginPath();
  for (const [x, y, w, h] of rs) X.rect(x, y, w, h);
  X.clip();
  X.fillStyle = c;
  X.beginPath();
  for (const [x, y, w, h] of rs)
    for (let i = -h - ((x + y) % (s * 2)); i < w + h; i += s * 2) {
      X.moveTo(x + i, y + h);
      X.lineTo(x + i + s, y + h);
      X.lineTo(x + i + s + h, y);
      X.lineTo(x + i + h, y);
      X.closePath();
    }
  X.fill();
  X.restore();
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

/* Restraint release board: an original screen in the 1995 monitors' vocabulary, not drawn after a reference shot,
   laid out as columns filling the width (the sync board's tall columns of slanted bars):
   - one tall column per lock group: SAFETY LOCK of 2–4, FIRST / SECOND / THIRD LOCK BOLTS of 6, UMBILICAL BRIDGE
     of 2 (which goes second in some showings). The column head carries the group's name and its state as a block
     (固定 LOCKED, 作動 blinking while it runs, 解除 once clear); a cleared head flips between outline and solid
     green on every anime frame for half a second, then stays solid. Under it, a cell per numbered bolt No.01–22/24:
     the number, the bolt in its clamp, a tick box, and a status bar that is hazard-striped red while LOCKED. A
     short column's leftover is a hatched SPARE block.
   - the groups let go in order, a bolt every 3–5 anime frames: one white cel, then the pin pulls back out of the
     clamp in three drawings on twos, the bar turns solid RELEASED and the tick drops in;
   - the last column is the sequence: its head the released count (seven-segment) out of the total, then the unit
     and the elapsed clock, a cell per bolt down the column beside a hazard strip that marches while it runs. In
     about half the showings one bolt sticks (?v=stuck|clean pins it): its bar flashes ERROR and the sequence column
     shows NOT RELEASED (red, swapping solid and outline at 2.5 Hz), then RETRY, and it goes. The board ends with
     the sequence column turning green, ALL RELEASED running up it and 拘束具 全解除 down it, and the title green;
   - the title is small, at the top left corner, with a hazard strip running on from it. */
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

  /* ---------- layout ---------- */
  // the title strip, then the columns: five groups and the sequence, in one row, or in two on a tall screen
  function geo() {
    const port = W < H,
      m = Math.min(W, H) * 0.025,
      gap = Math.max(4, m * 0.55),
      th = port ? Math.min(H * 0.045, W * 0.09) : Math.min(H * 0.07, W * 0.045),
      top = m + th + gap * 1.4,
      bot = H - m,
      cols = [];
    const kinds = [...gs.map((g, gi) => gi), -1]; // -1: the sequence column
    if (!port) {
      const u = (W - m * 2 - gap * 5) / 5.85;
      let x = m;
      kinds.forEach(k => {
        const w = k < 0 ? u * 0.85 : u;
        cols.push({ k, r: [x, top, w, bot - top] });
        x += w + gap;
      });
    } else {
      const ch = (bot - top - gap * 1.6) / 2,
        u = (W - m * 2 - gap * 2) / 3;
      kinds.forEach((k, i) =>
        cols.push({ k, r: [m + (i % 3) * (u + gap), top + Math.floor(i / 3) * (ch + gap * 1.6), u, ch] })
      );
    }
    return { port, m, gap, th, top, cols };
  }

  /* ---------- the title, small at the corner ---------- */
  function title(g, lt) {
    const { m, th, port } = g,
      fin = lt >= tAll,
      k = fin ? 'g' : 'a',
      j = '拘束具 解除',
      jf = fM(j, W * 0.3, th * 0.64),
      bw = MW(j, jf) + th * 0.6;
    FR(m, m, bw, th, A(k));
    TI(j, m + bw / 2, m + th * 0.54, jf, '#000', 'center', 'middle', 1, 1);
    const ex = m + bw + th * 0.3,
      e = 'RESTRAINT RELEASE',
      ef = fB(e, W * (port ? 0.42 : 0.24), th * 0.5, 900, 0.8);
    TI(e, ex, m + th * 0.38, ef, A(k), 'left', 'middle', 0.8);
    const sub = 'LOCK BOLT RELEASE SEQUENCE // CAGE ' + pad(cage),
      ew = MW(e, ef) * 0.8;
    TI(sub, ex, m + th * 0.82, fC(sub, Math.max(ew, W * 0.18), th * 0.24), A(k, 0.9), 'left', 'middle');
    // a hazard strip runs on from it to the edge, marching on twos while the bolts let go
    const sx = ex + Math.max(ew, MW(sub, fC(sub, Math.max(ew, W * 0.18), th * 0.24))) + th * 0.5,
      run = lt >= gs[0].t0 && !fin;
    if (W - m - sx > th) {
      FR(sx, m + th * 0.3, W - m - sx, th * 0.4, '#000');
      stripes(sx, m + th * 0.3, W - m - sx, th * 0.4, A(k, 0.85), th * 0.2, run ? quant(lt, 12) * th * 1.2 : 0);
    }
  }

  /* ---------- a group's column ---------- */
  const headH = ([, , w, h]) => Math.min(h * 0.2, w * 0.62);
  function head(gr, [x, y, w, h], lt) {
    const clr = lt >= gr.t1,
      solid = clr && (lt - gr.t1 > 0.5 || flip(lt - gr.t1, 24)),
      run = lt >= gr.t0 && !clr,
      k = clr ? 'g' : 'a',
      p = Math.max(3, w * 0.05);
    if (solid) FR(x, y, w, h, A('g'));
    else {
      SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
      SR(x + 6, y + 6, w - 12, h - 12, A(k), 1.5);
    }
    const c = solid ? '#000' : A(k);
    TI(gr.jp, x + p * 1.3, y + h * 0.24, fM(gr.jp, w - p * 2.6, h * 0.24), c, 'left', 'middle', 1, 1);
    TI(gr.en, x + p * 1.3, y + h * 0.46, fC(gr.en, w - p * 2.6, h * 0.15), c, 'left', 'middle');
    // the group's state, as a block across the foot of the head, with its released count
    const nr = gr.b.filter(b => lt >= b.t).length,
      tg = clr ? '解除' : run ? '作動' : '固定',
      te = clr ? 'RELEASED' : run ? 'ACTIVE' : 'LOCKED',
      tk = clr ? 'g' : run ? 'a' : 'r',
      bx = x + p * 1.3,
      by = y + h * 0.6,
      bw = w - p * 2.6,
      bh = h * 0.3;
    if (!run || flip(lt, 6)) {
      if (solid) SR(bx, by, bw, bh, '#000', 2);
      else FR(bx, by, bw, bh, A(tk));
      const ts = Math.min(bh * 0.7, bw * 0.2),
        tw = MW(tg, FM(ts)),
        ef = fB(te, bw * 0.42, ts * 0.62, 900),
        ew = MW(te, ef),
        cn = `${pad(nr)}/${pad(gr.n)}`,
        cf = FT(Math.min(bh * 0.5, bw * 0.12));
      TI(tg, bx + bh * 0.3, by + bh * 0.52, FM(ts), '#000', 'left', 'middle', 1, 0.5);
      TI(te, bx + bh * 0.4 + tw, by + bh * 0.54, ef, '#000', 'left', 'middle');
      if (bh * 0.9 + tw + ew + MW(cn, cf) < bw)
        T(cn, bx + bw - bh * 0.25, by + bh * 0.54, cf, '#000', 'right', 'middle');
    }
  }

  // a bolt's cell; a LOCKED bar's rectangle goes on `hz`, to be hazard-striped with the others in one pass
  function cell(b, [x, y, w, h], lt, hz) {
    const r = lt - b.t,
      rel = r >= 0,
      err = !rel && b.tf != null && lt >= b.tf,
      retry = err && lt >= b.tf + 0.55,
      white = rel && r < AF,
      kp = rel ? Math.min(3, Math.floor(r * 12) + 1) : 0, // pin drawings
      ac = A('a'),
      p = Math.max(2, w * 0.035),
      lh = h * 0.48, // the upper line: number, bolt, tick
      cw = Math.min(lh * 0.86, w * 0.16);
    SR(x + 0.5, y + 0.5, w - 1, h - 1, A('a', 0.3), 1);
    // the number
    const nf = Math.min(
        lh * 0.8,
        fit('00', s => FB(s, 900), w * 0.2, 99)
      ),
      nx = x + p + MW('No.', FB(nf * 0.38, 800)) + p * 0.4;
    TI('No.', x + p, y + lh * 0.72, FB(nf * 0.38, 800), ac, 'left', 'alphabetic');
    TI(pad(b.no), nx, y + lh * 0.56, FB(nf, 900), rel ? A('g') : A('w'), 'left', 'middle', 0.9);
    // the bolt: housing at left, clamp at right, the pin pulled back in three drawings
    const gx = nx + MW('00', FB(nf, 900)) * 0.9 + p * 1.2,
      gw = x + w - p * 2 - cw - gx,
      gh = lh * 0.6,
      gy = y + (lh - gh) / 2 + lh * 0.06;
    if (gw > 10) {
      SR(gx, gy + gh * 0.18, gw * 0.3, gh * 0.64, ac, 2);
      SR(gx + gw * 0.76, gy, gw * 0.22, gh, rel ? A('g') : ac, 2.5);
      const pr = lerp(gx + gw * 0.94, gx + gw * 0.36, kp / 3),
        pc = rel ? A('g') : err && flip(lt, 12) ? A('w') : A('r');
      FR(gx + gw * 0.05, gy + gh * 0.34, pr - gx - gw * 0.05, gh * 0.32, pc);
    }
    // the tick box
    const cx = x + w - p - cw,
      cy = y + (lh - cw) / 2 + lh * 0.06;
    SR(cx, cy, cw, cw, rel ? A('g') : A('a', 0.6), 2);
    if (rel && r >= AF * 2) check(cx + cw * 0.1, cy + cw * 0.08, cw * 0.84, A('g'));
    // the status bar
    const bx = x + p,
      by = y + lh + h * 0.04,
      bw = w - p * 2,
      bh = h - lh - h * 0.04 - p;
    let fc = null,
      tc = '#000',
      word = 'LOCKED';
    if (white) [fc, word] = [A('w'), 'RELEASED'];
    else if (rel) [fc, word] = [A('g'), 'RELEASED'];
    else if (retry) [fc, word] = [flip(lt, 12) ? A('a') : null, 'RETRY'];
    else if (err) [fc, word] = [flip(lt, 12) ? A('r') : null, 'ERROR'];
    const ws = Math.min(
      bh * 0.66,
      fit('RELEASED', s => FB(s, 900), bw * 0.8, 99, 0.8)
    );
    if (fc) FR(bx, by, bw, bh, fc);
    else if (err) {
      SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, retry ? A('a') : A('r'), 3);
      tc = retry ? A('a') : A('r');
    } else {
      // LOCKED: red hazard stripes, the word on a black chip
      hz.push([bx, by, bw, bh]);
      SR(bx + 1, by + 1, bw - 2, bh - 2, A('r'), 2);
      const lw = MW('LOCKED', FB(ws, 900)) * 0.8 + ws * 0.8;
      return () => {
        FR(bx + bw / 2 - lw / 2, by + bh * 0.16, lw, bh * 0.68, '#000');
        TI('LOCKED', bx + bw / 2, by + bh * 0.53, FB(ws, 900), A('r'), 'center', 'middle', 0.8);
      };
    }
    TI(word, bx + bw / 2, by + bh * 0.53, FB(ws, 900), tc, 'center', 'middle', 0.8);
    return null;
  }

  function spare([x, y, w, h]) {
    stripes(x, y, w, h, A('a', 0.13), 12, 0);
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a', 0.45), 2);
    const s = Math.min(22, w * 0.09, h * 0.3);
    FR(x + 8, y + 8, s * 5.4, s * 1.5, '#000');
    TI('予備', x + 14, y + 8 + s * 0.8, FM(s), A('a', 0.6), 'left', 'middle', 1, 0.5);
    TI('SPARE', x + 14 + s * 2.3, y + 8 + s * 0.84, FB(s * 0.8, 800), A('a', 0.6), 'left', 'middle');
  }

  /* ---------- the sequence column ---------- */
  function sequence([x, y, w, h], hh, lt) {
    const fin = lt >= tAll,
      nRel = bolts.filter(b => lt >= b.t).length,
      err = stuck && lt >= stuck.tf && lt < stuck.t,
      retry = err && lt >= stuck.tf + 0.55,
      k = fin ? 'g' : err && !retry ? 'r' : 'a',
      run = lt >= gs[0].t0 && !fin,
      p = Math.max(3, w * 0.06);
    // head: SEQUENCE 解除手順, then the released count in seven segments
    FR(x, y, w, hh, A(k));
    TI('SEQUENCE', x + p, y + hh * 0.17, fB('SEQUENCE', w * 0.48, hh * 0.15, 900), '#000', 'left', 'middle');
    TI('解除手順', x + w - p, y + hh * 0.17, fM('解除手順', w * 0.3, hh * 0.15), '#000', 'right', 'middle', 1, 0.6);
    const tot = '/' + pad(N),
      tf = FB(Math.min(hh * 0.26, w * 0.16), 900),
      ttw = MW(tot, tf),
      sh = Math.min(hh * 0.5, (w - p * 2 - ttw) / 1.4);
    FR(x + p * 0.6, y + hh * 0.33, w - p * 1.2, hh * 0.6, '#000');
    TI(tot, x + w - p, y + hh * 0.86, tf, A(k), 'right', 'alphabetic');
    seven(pad(nRel), x + w - p - ttw - p * 0.5, y + hh * 0.38, sh, A('w'), 'rgba(0,0,0,0)', 'right');
    // the body
    const by = y + hh + Math.max(4, w * 0.04),
      bh = y + h - by;
    SR(x + 1.5, by + 1.5, w - 3, bh - 3, A(k), 3);
    if (fin) return allReleased([x, by, w, bh], lt);
    // the unit and the elapsed clock
    const uf = Math.min(bh * 0.04, w * 0.14),
      tg = 'EVA-' + unit;
    TI(tg, x + p, by + p + uf * 0.6, FB(uf, 900), A(k), 'left', 'middle');
    const f = Math.floor(lt * 24),
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      ch = Math.min(uf * 1.3, (w - p * 2) / 4.9);
    seven(clk, x + p, by + p + uf * 1.5, ch, A('w'), 'rgba(0,0,0,0)', 'left');
    // a cell per bolt down the column, a hazard strip beside them
    const cy0 = by + p + uf * 1.5 + ch + p,
      ce = by + bh - p,
      cwid = (w - p * 3) * 0.66,
      sx = x + p * 2 + cwid,
      sw = w - p * 3 - cwid,
      ph = (ce - cy0) / N;
    for (let i = 0; i < N; i++) {
      const yy = cy0 + i * ph;
      if (i < nRel) FR(x + p, yy + 1, cwid, ph - 2, A('g'));
      else SR(x + p + 1, yy + 1.5, cwid - 2, ph - 3, A('r', 0.8), Math.min(2, ph * 0.12));
    }
    FR(sx, cy0, sw, ce - cy0, '#000');
    stripes(sx, cy0, sw, ce - cy0, A(k, run ? 0.9 : 0.4), sw * 0.5, run ? quant(lt, 12) * sw * 1.5 : 0);
    // the stuck bolt: NOT RELEASED over the lower column, then RETRY
    if (err) {
      const inv = !retry && flip(lt - stuck.tf, 5),
        ey = cy0 + (ce - cy0) * 0.52,
        eh = (ce - cy0) * 0.44,
        kk = retry ? 'a' : 'r';
      FR(x + p * 0.5, ey, w - p, eh, inv ? A(kk) : '#000');
      SR(x + p * 0.5 + 1.5, ey + 1.5, w - p - 3, eh - 3, A(kk), 3);
      if (!retry || flip(lt, 6)) {
        const c = inv ? '#000' : A(kk),
          mj = retry ? '再試行' : '解除不能',
          me = retry ? 'RETRY' : 'NOT RELEASED',
          mw = w - p * 2.4;
        TI(mj, x + w / 2, ey + eh * 0.24, fM(mj, mw, eh * 0.2), c, 'center', 'middle', 1, 1);
        TI(me, x + w / 2, ey + eh * 0.5, fB(me, mw, eh * 0.16, 900, 0.86), c, 'center', 'middle', 0.86);
        TI(
          'BOLT No.' + pad(stuck.no),
          x + w / 2,
          ey + eh * 0.76,
          fB('BOLT No.00', mw, eh * 0.14, 900),
          c,
          'center',
          'middle'
        );
      }
    }
  }
  // ALL RELEASED: the column comes in swapping solid and outline at 2.5 Hz for 1.2 s, then holds solid; the English
  // runs up it and the Japanese down it, set vertically
  function allReleased([x, y, w, h], lt) {
    const inv = lt - tAll > 1.2 || flip(lt - tAll, 5),
      c = inv ? '#000' : A('g');
    if (inv) FR(x, y, w, h, A('g'));
    SR(x + 6, y + 6, w - 12, h - 12, c, 2);
    const e = 'ALL RELEASED',
      j = '拘束具全解除',
      cw = (w - 16) * 0.5,
      ef = fit(e, s => FB(s, 900), h * 0.9, cw * 1.1, 0.84),
      jf = Math.min(cw * 0.84, (h * 0.9) / j.length);
    X.save();
    X.translate(x + 8 + cw * 0.5, y + h / 2);
    X.rotate(-Math.PI / 2);
    T(e, 0, 0, FB(ef, 900), c, 'center', 'middle', 0.84);
    X.restore();
    const jx = x + w - 8 - cw * 0.5,
      jy = y + h / 2 - (jf * j.length) / 2 + jf * 0.5;
    [...j].forEach((ch, i) => TI(ch, jx, jy + i * jf, FM(jf), c, 'center', 'middle', 1, 1));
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
      const g = geo(),
        hz = [],
        later = [];
      title(g, lt);
      const hh = Math.min(...g.cols.map(c => headH(c.r)));
      for (const { k, r } of g.cols) {
        if (k < 0) continue;
        const gr = gs[k],
          [x, y, w, h] = r,
          gp = Math.max(3, h * 0.012),
          rh = (h - hh - gp) / NR;
        head(gr, [x, y, w, hh], lt);
        let yy = y + hh + gp;
        for (const b of gr.b) {
          const f = cell(b, [x, yy, w, rh - gp], lt, hz);
          if (f) later.push(f);
          yy += rh;
        }
        if (y + h - yy > rh * 0.6) spare([x, yy, w, y + h - yy]);
      }
      // every LOCKED bar's hazard stripes in one pass, then their words over them
      if (hz.length) {
        hatch(hz, A('r', 0.85), Math.max(3, Math.min(...hz.map(b => b[3])) * 0.22));
        later.forEach(f => f());
      }
      const sc = g.cols.find(c => c.k < 0);
      sequence(sc.r, hh, lt);
    },
  });
});
