import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, pick, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A } from '../core/era.js';
import { FC, FM, T, TI } from '../core/type.js';
import { FR, flickered, lbox, mbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  rnd = t => Math.round(t * 24) * AF, // onto the anime-frame grid
  GC = 9, // block columns: three sectors of three
  GR = 6, // block rows: two sectors of three
  LET = 'ABCDEF';

// diagonal stripes over every rectangle of rs at once (one clip, one fill): the sync columns' slabs
function stripeSet(rs, c, s, off) {
  if (!rs.length) return;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  X.save();
  X.beginPath();
  for (const [x, y, w, h] of rs) {
    X.rect(x, y, w, h);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w);
    y1 = Math.max(y1, y + h);
  }
  X.clip();
  const p = s * 2,
    o = ((off % p) + p) % p,
    hh = y1 - y0;
  X.fillStyle = c;
  X.beginPath();
  for (let i = -hh - p + o; i < x1 - x0 + hh; i += p) {
    X.moveTo(x0 + i, y1);
    X.lineTo(x0 + i + s, y1);
    X.lineTo(x0 + i + s + hh, y0);
    X.lineTo(x0 + i + hh, y0);
    X.closePath();
  }
  X.fill();
  X.restore();
}
function rects(rs, c, lw, dash = null) {
  if (!rs.length) return;
  pen(c, lw, dash);
  X.beginPath();
  for (const [x, y, w, h] of rs) X.rect(x, y, w, h);
  X.stroke();
  X.setLineDash([]);
}

/* City retraction, NERV version: the diagonal-stripe columns (v4-S10, stills 28871 / 32412 / 10839): every building
   a column of diagonal stripes standing on a ground line, sinking into it.
   - the six lettered sectors of nine buildings in two rows of three on a wide screen (two across and three down on a
     tall one, as the original's plans); each sector's chip under its group: WAIT, ACTIVE, JAM, CLEAR;
   - a raised building is green; on its lock release the stripes swap green and orange on ones, then it sinks on twos
     in orange stripes, its old height left as a dashed ghost; the armour plates close over its shaft in three
     drawings, one white cel, then an orange cap: STOWED;
   - one giant outlined word for the state (ORDER, RETRACTING, JAMMED, FORCED, STOWED) with its Japanese, and the
     STOWED count;
   - in about 45 % (?v=jam|clean) one building sticks part-way: solid red swapping with black, a red callout naming
     it, then FORCED down on ones in red stripes.
   Same blocks, waves, timing and sounds as the original (cityshift.js), whose setup is copied so both versions show
   the same run. The block plan's tiles, the elevation's earth and shafts and the sector table go. */
EVN('cityshift', { tv: 1.3, eoe: 1.1, rb: 1.2 }, 'tension', () => {
  // ---- copied from cityshift.js: the same random draws in the same order ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    jam = pin === 'jam' || (pin !== 'clean' && chance(0.45)),
    seq = ri(1, 9),
    clk0 = ri(3, 40) * 60 + ri(0, 59), // seconds since the alert when the board comes up
    t0 = rnd(rr(0.55, 0.8)), // the first sector starts
    gap = rr(0.95, 1.12), // between sectors
    secOrd = shuffle([0, 1, 2, 3, 4, 5]),
    bl = [];
  for (let j = 0; j < GR; j++)
    for (let i = 0; i < GC; i++) {
      const s = Math.floor(j / 3) * 3 + Math.floor(i / 3);
      bl.push({
        i,
        j,
        pi: (s % 2) * 3 + (i % 3),
        pj: Math.floor(s / 2) * 3 + (j % 3),
        s,
        id: `${LET[s]}-${pad((j % 3) * 3 + (i % 3) + 1)}`,
        lot: chance(0.07),
        hm: ri(6, 24) * 10,
      });
    }
  const mid = bl.filter(b => secOrd.indexOf(b.s) >= 1 && secOrd.indexOf(b.s) <= 3);
  let jb = jam ? pick(mid) : null;
  if (jb) jb.lot = false;
  const sr = jb ? jb.j : ri(0, GR - 1),
    srP = jb ? jb.pj : ri(0, GC - 1),
    rowW = bl.filter(b => b.j === sr).sort((a, b) => a.i - b.i),
    rowT = bl.filter(b => b.pj === srP).sort((a, b) => a.pi - b.pi);
  for (const r of [rowW, rowT]) {
    const lots = r.filter(b => b.lot);
    while (lots.length > 2) lots.pop().lot = false;
  }
  const secT = [],
    corner = Array.from({ length: 6 }, () => [pick([0, 2]), pick([0, 2])]);
  secOrd.forEach((s, k) => (secT[s] = t0 + k * gap));
  for (const b of bl) {
    if (b.lot) continue;
    const [ci, cj] = corner[b.s],
      d = (Math.abs((b.i % 3) - ci) + Math.abs((b.j % 3) - cj)) / 4;
    b.tr = rnd(secT[b.s] + d * rr(0.85, 1.15) + rr(0, 0.22)); // lock release
    b.td = b.tr + 6 * AF; // descent starts
    b.dd = rnd(rr(1.0, 1.5)); // and takes
    b.te = b.td + b.dd; // down
    b.ts = b.te + 6 * AF; // plates closed: stowed
  }
  if (jb) {
    jb.tj = rnd(jb.td + jb.dd * pick([0.42, 0.5, 0.58])); // sticks
    jb.uj = clamp(quant(jb.tj - jb.td, 12) / jb.dd, 0, 1);
    jb.tf = jb.tj + rnd(rr(1.5, 1.85)); // forced down from here
    jb.fd = rnd(Math.max(0.3, (1 - jb.uj) * jb.dd * 0.5));
    jb.te = jb.tf + jb.fd;
    jb.ts = jb.te + 6 * AF;
  }
  const B = bl.filter(b => !b.lot),
    N = B.length,
    tAll = Math.max(...B.map(b => b.ts)) + 0.3,
    secB = [0, 1, 2, 3, 4, 5].map(s => bl.filter(b => b.s === s));
  pick(['l', 'r']); // the original's block-plan side (kept so the generator stays in step)

  // a building at time lt: its state and how far down it is (0 raised … 1 in its shaft), stepping on twos
  const dsc = (b, lt) => sm(clamp(quant(lt - b.td, 12) / b.dd, 0, 1));
  function bs(b, lt) {
    if (b.lot) return { st: 'lot', f: 0 };
    if (lt < b.tr) return { st: 'up', f: 0 };
    if (lt < b.td) return { st: 'rel', f: 0 };
    if (b === jb && lt >= b.tj && lt < b.te) {
      if (lt < b.tf) return { st: 'jam', f: sm(b.uj) };
      return { st: 'frc', f: sm(b.uj + (1 - b.uj) * clamp(quant(lt - b.tf, 24) / b.fd, 0, 1)) };
    }
    if (lt < b.te) return { st: 'dn', f: dsc(b, lt) };
    if (lt < b.ts) return { st: 'hatch', f: 1, k: Math.min(3, Math.floor((lt - b.te) * 12) + 1) };
    return { st: lt < b.ts + AF ? 'white' : 'stow', f: 1 };
  }
  function secState(s, S) {
    const ss = secB[s].map(b => S.get(b).st).filter(st => st !== 'lot');
    if (ss.includes('jam') || ss.includes('frc')) return ['JAM', 'r'];
    if (ss.every(st => st === 'stow' || st === 'white')) return ['CLEAR', 'g'];
    if (ss.every(st => st === 'up')) return ['WAIT', 'a'];
    return ['ACTIVE', 'b'];
  }
  const PL = {
    pre: ['ORDER', '収容命令', 'RETRACTION ORDER RECEIVED'],
    run: ['RETRACTING', '地上部収容', 'SURFACE STRUCTURES RETRACTING'],
    jam: ['JAMMED', '降下不能', `BLOCK ${jb ? jb.id : ''} JAMMED // LOCK PIN FAILURE`],
    frc: ['FORCED', '強制収容', `FORCED RETRACTION // BLOCK ${jb ? jb.id : ''}`],
    fin: ['STOWED', '収容完了', 'ALL STRUCTURES STOWED'],
  };
  function bandState(lt) {
    if (lt >= tAll) return { mode: 'fin', k: 'g', inv: lt - tAll > 1.2 || flip(lt - tAll, 5) };
    if (jb && lt >= jb.tj && lt < jb.tf) return { mode: 'jam', k: 'r', inv: flip(lt - jb.tj, 5) };
    if (jb && lt >= jb.tf && lt < jb.ts) return { mode: 'frc', k: 'r', inv: true };
    return lt < t0 ? { mode: 'pre', k: 'a', inv: false } : { mode: 'run', k: 'a', inv: flip(lt - t0, 1.5) };
  }

  /* The layout: the sectors in rows (three to a row on a wide screen, two on a tall one), each row on its own
     ground line; the title over them, the giant word and the count under them. */
  function geo(w, h, port) {
    const M = port ? 40 : 60,
      rows = port
        ? [
            [0, 1],
            [2, 3],
            [4, 5],
          ]
        : [
            [0, 1, 2],
            [3, 4, 5],
          ],
      top = port ? 190 : 150,
      bot = port ? h - 430 : 640,
      rh = (bot - top) / rows.length,
      lab = 44, // the chips under a ground line
      k = Math.min(port ? 1.5 : 0.9, (rh - lab - 20) / 240), // units a metre
      sg = port ? 40 : 50, // between sectors
      gw = (w - 2 * M - sg * (rows[0].length - 1)) / rows[0].length,
      pitch = gw / 9,
      cw = pitch * 0.74,
      sec = [];
    rows.forEach((r, ri_) =>
      r.forEach((s, c) => {
        const gx = M + c * (gw + sg);
        sec[s] = { gx, gy: top + (ri_ + 1) * rh - lab, gw };
      })
    );
    const col = b => {
      const q = sec[b.s],
        n = (b.j % 3) * 3 + (b.i % 3);
      return { x: q.gx + n * pitch + (pitch - cw) / 2, gy: q.gy, H: b.hm * k };
    };
    return { M, rows, top, bot, rh, k, cw, sec, col, gys: rows.map((_, i) => top + (i + 1) * rh - lab) };
  }

  return flickered({
    dur: tAll + 2.5,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('order', lt >= t0 - 0.25, () => sfx('klaxon'));
      once('lift', lt >= t0 + 0.3, () => sfx('launch'));
      for (const b of B) {
        once('r' + b.id, lt >= b.tr, () => chatS('relay'));
        once('s' + b.id, lt >= b.ts, () => chatS('lock'));
      }
      if (jb) {
        once('jam', lt >= jb.tj, () => (sfx('ng'), sfx('alarm')));
        once('frc', lt >= jb.tf, () => sfx('stamp'));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        S = new Map(),
        O = A('a'),
        G = A('g'),
        Rd = A('r'),
        set = { up: [], rel: [], dn: [], jam: [], frc: [], ghost: [], lot: [], hatch: [], white: [], stow: [] },
        move = Math.floor(lt * 12) * 5;
      let nS = 0;
      for (const b of bl) {
        const s = bs(b, lt),
          c = g.col(b),
          cw = g.cw;
        S.set(b, s);
        if (s.st === 'lot') {
          set.lot.push([c.x, c.gy - 10, cw, 10]);
          continue;
        }
        if (s.st !== 'up') set.ghost.push([c.x + 1, c.gy - c.H + 1, cw - 2, c.H - 2]);
        const hh = Math.round((c.H * (1 - s.f)) / 2) * 2;
        if (s.st === 'stow' || s.st === 'white') {
          nS++;
          set[s.st].push([c.x - 3, c.gy - 12, cw + 6, 12]);
        } else if (s.st === 'hatch') {
          const p = (cw / 2 + 3) * (s.k / 3);
          set.hatch.push([c.x - 3, c.gy - 12, p, 12], [c.x + cw + 3 - p, c.gy - 12, p, 12]);
        } else if (hh > 0) set[s.st].push([c.x, c.gy - hh, cw, hh]);
      }
      const sw = Math.max(5, g.cw * 0.16);
      // the dashed ghosts of the old heights, under everything
      rects(set.ghost, A('g', 0.45), 1.5, [6, 6]);
      rects(set.lot, A('a', 0.45), 1.5, [4, 4]);
      // raised: green stripes; releasing: green and orange swapping on ones; sinking: orange, moving on twos
      const relC = flip(lt, 24) ? G : O;
      stripeSet(set.up, G, sw, 0);
      stripeSet(set.rel, relC, sw, 0);
      stripeSet(set.dn, O, sw, move);
      stripeSet(set.frc, Rd, sw, Math.floor(lt * 24) * 6);
      rects(set.up, G, 2);
      rects(set.rel, relC, 2);
      rects(set.dn, O, 2);
      rects(set.frc, Rd, 2.5);
      // the jammed building: solid red swapping with black at 2.5 a second
      for (const [x, y, ww, hh] of set.jam) {
        if (flip(lt - jb.tj, 5)) FR(x, y, ww, hh, Rd);
        rects([[x + 1, y + 1, ww - 2, hh - 2]], Rd, 3);
      }
      for (const [x, y, ww, hh] of set.hatch) FR(x, y, ww, hh, A('w'));
      for (const [x, y, ww, hh] of set.white) FR(x, y, ww, hh, A('w'));
      for (const [x, y, ww, hh] of set.stow) FR(x, y, ww, hh, O);
      // the ground lines, and each sector's chip under its group
      pen(O, 5);
      X.beginPath();
      for (const gy of g.gys) {
        X.moveTo(g.M - 24, gy + 1);
        X.lineTo(w - g.M + 24, gy + 1);
      }
      X.stroke();
      for (let s = 0; s < 6; s++) {
        const q = g.sec[s],
          [word, k] = secState(s, S),
          solid = k === 'g' || ((k === 'b' || k === 'r') && flip(lt, k === 'r' ? 5 : 3));
        lbox(`SECTOR ${LET[s]}   ${word}`, q.gx + q.gw / 2, q.gy + 14, port ? 19 : 17, k, solid, 'center');
      }
      // the jammed building's callout
      if (jb && lt >= jb.tj && lt < jb.ts) {
        const c = g.col(jb),
          s = S.get(jb),
          ty = c.gy - Math.max(c.H * (1 - s.f), 12),
          left = c.x > w / 2,
          bx = left ? c.x - 30 : c.x + g.cw + 30,
          by = Math.max(g.top - 40, ty - 92);
        pen(Rd, 2);
        X.beginPath();
        X.moveTo(c.x + g.cw / 2, ty - 4);
        X.lineTo(bx, by + 44);
        X.stroke();
        lbox(
          s.st === 'jam' ? `BLOCK ${jb.id}  JAMMED` : `BLOCK ${jb.id}  FORCED`,
          bx,
          by,
          22,
          'r',
          s.st === 'frc' || flip(lt, 2.5),
          left ? 'right' : 'left'
        );
      }

      // the title and the sequence
      const f = Math.floor(lt),
        clk =
          pad(Math.floor((clk0 + f) / 3600)) + ':' + pad(Math.floor((clk0 + f) / 60) % 60) + ':' + pad((clk0 + f) % 60);
      cap('CITY RETRACTION', '都市収容   ARMOURED BUILDING CONTROL', g.M, 40, 28);
      cap('TOKYO-3', `STOWAGE SEQUENCE ${pad(seq)}   T+ ${clk}`, w - g.M, 40, 28, 'a', 'right');

      // the giant word in its outlined box (v4-S41's PENETRATING), its Japanese and message beside it
      const b = bandState(lt),
        [word, jp, line] = PL[b.mode],
        kc = A(b.k),
        bw = port ? w - 2 * g.M : Math.min(560, w * 0.4),
        bh = port ? 170 : 150,
        bx = g.M,
        by = port ? h - 400 : h - 40 - bh;
      FR(bx, by, bw, bh, b.inv ? kc : '#000');
      pen(kc, 5);
      X.strokeRect(bx + 2.5, by + 2.5, bw - 5, bh - 5);
      big(word, bx + bw / 2, by + bh / 2 + (port ? 50 : 46), port ? 112 : 100, b.inv ? '#000' : kc, 'center', 0.5);
      const jx = port ? bx : bx + bw + 24,
        jy = port ? by + bh + 50 : by + 52;
      TI(jp, jx, jy, FM(port ? 44 : 40), kc, 'left', 'middle');
      T(line, jx, jy + (port ? 48 : 46), FC(port ? 22 : 19, 700), kc, 'left', 'middle');
      mbox(
        [
          ['STOWED', 0.7],
          [pad(nS) + ' / ' + pad(N), 1.8],
        ],
        w - g.M,
        port ? h - 220 : by,
        40,
        lt >= tAll ? 'g' : 'a',
        'right'
      );
      X.restore();
    },
  });
});
