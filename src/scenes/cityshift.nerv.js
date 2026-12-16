import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, n1, pad, pick, quant, ri, rr, shuffle, sm } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* City retraction, NERV version: the TOKYO-3 TOPOGRAPHICAL MAP (26375: red contour line work round the city, the
   lake a black void, a green boxed TOKYO-3 / TOPOGRAPHICAL MAP label) with the + grid of 877. A plan of the city
   centre, not a skyline:
   - the six lettered sectors are big outlined blocks, each headed by its giant letter and its count stowed, its nine
     buildings square plates labelled A-01 …; the caldera's contours enter from the frame's corners and Lake Ashi
     (芦ノ湖) lies hatched at one edge; + crosses mark the streets between the blocks;
   - sector by sector, block by block in the original's sequence, a building goes from UP (an outlined plate) to
     RELEASED (hazard stripes, as its locks let go) to SINKING (a depth bar filling the plate from the top on twos,
     its depth on it) to STOWED (dark, the armour plates closing over it in three drawings and one white cel, then
     capped with an X); a sector whose buildings are all down turns its letter green;
   - in about 45 % (?v=jam|clean) one sticks part-way: its plate swaps solid red and outlined at 2.5 a second with a
     JAMMED tag, then it is FORCED down on ones in red;
   - the stowed count giant; the step word on a slab (ORDER 収容命令, RETRACTING 地上部収容, JAMMED 降下不能 swapping,
     FORCED 強制収容, STOWED 収容完了 in green, swapping for 1.2 s, then held); a key to the plates.
   The End of Evangelion's orange is nearly its red, so there the plates are its amber.
   Same random draws, timeline and sounds as the original (cityshift.js). Its setup is copied so both versions show
   the same run. */
const AF = 1 / 24,
  rnd = t => Math.round(t * 24) * AF, // onto the anime-frame grid
  GC = 9, // block columns: three sectors of three
  GR = 6, // block rows: two sectors of three
  LET = 'ABCDEF';
// the era's orange: The End of Evangelion's own orange is nearly its red, so its amber stands in
const OR = () => (E.id === 'eoe' ? 'b' : 'a');
// the giant face at cap height h; a squeeze for it (Rebuild's face is condensed already)
const NF = h => FB(h / 0.72, 900),
  sq = x => (CEL() ? x : Math.min(1, x / 0.62));
// a closed wobbly loop round (cx, cy), radii rx, ry, its wobble seeded by k
function loop(cx, cy, rx, ry, k, amp, n = 160) {
  X.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU,
      r = 1 + amp * (n1(Math.cos(a) * 1.7 + k * 3.1 + 7) * 0.7 + n1(Math.sin(a) * 3.3 - k * 1.3) * 0.3);
    const x = cx + Math.cos(a) * rx * r,
      y = cy + Math.sin(a) * ry * r;
    i ? X.lineTo(x, y) : X.moveTo(x, y);
  }
  X.closePath();
}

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
    return lt < t0 ? { mode: 'pre', k: OR(), inv: false } : { mode: 'run', k: OR(), inv: false };
  }

  // the sector's count down
  const secN = s => secB[s].filter(b => !b.lot).length;

  // a word's cap height to fit a width, a line's width (cached, so nothing is measured each frame)
  const fits = new Map(),
    fitH = (s, mw, mh, sx, ff = NF) => {
      const k = [s, Math.round(mw), Math.round(mh), sx, ff === NF, CEL(), fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, fit(s, ff, mw, mh, sx));
      return fits.get(k);
    },
    wOf = (s, f) => {
      const k = [s, f, fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, MW(s, f));
      return fits.get(k);
    },
    MF = z => FM(z, 900),
    // the size at which a line of the heavy face, squeezed by sx, is maxW wide (its digits measured as zeros, so a
    // count keeps one size), at most fs
    fitW = (s, maxW, fs, sx) => Math.min(fs, (100 * maxW) / Math.max(1, wOf(s.replace(/\d/g, '0'), FB(100, 900)) * sx)),
    // the first of the lines that fits maxW no smaller than 14 (at most fs); failing that the last, made to fit
    fitLine = (cands, maxW, fs, sx) => {
      let z = 0,
        c = cands[0];
      for (c of cands) if ((z = fitW(c, maxW, fs, sx)) >= 14) break;
      return [c, z];
    };

  /* ---------- layout ----------
     The six sectors as big blocks, the streets between them, in one of three arrangements:
     - beside: three across and two down, the readouts in a column beside the map, Lake Ashi at its left edge (a wide
       screen);
     - stacked: three across and two down at the full width, the TOKYO-3 label, the title, the step's slab and the
       count in a band above, the lake and the key at the foot (a squarer screen, where the column would squeeze the
       blocks; a portrait screen that is not tall, with the slab as a band of its own);
     - tall: two across and three down (the original's portrait plan), the readouts above, the lake and key at the
       foot (a phone held upright).
     Of beside and stacked a wide screen takes the one whose plates come out larger. */
  // the six blocks in a map rect: their size, header, padding, and the plates' size (from the block's width and
  // height both: as square as the room allows)
  function blocks(mx, my, mw, mh, SC, SRn, sg) {
    const sw = (mw - (SC - 1) * sg) / SC,
      sh = (mh - (SRn - 1) * sg) / SRn,
      hh = clamp(sh * 0.2, 56, 86),
      pd = clamp(sw * 0.05, 10, 18),
      pg = clamp(sw * 0.04, 8, 14),
      pwM = (sw - 2 * pd - 2 * pg) / 3,
      phM = (sh - hh - pd - 2 * pg) / 3,
      pw = Math.min(pwM, phM * 1.3),
      ph = Math.min(phM, pw * 1.15);
    return { mx, my, mw, mh, SC, SRn, sg, sw, sh, hh, pd, pg, pw, ph, size: Math.min(pw, ph) };
  }
  const lays = new Map();
  function geo(w, h, port) {
    const key = `${Math.round(w)}x${Math.round(h)}|${CEL()}|${fontKey()}`;
    if (lays.has(key)) return lays.get(key);
    const tall = port && h / w > 1.6,
      M = port ? 30 : 26,
      sg = port ? 34 : 36;
    let L;
    // beside (a wide screen)
    const pwd = clamp(w * 0.25, 340, 440),
      side = blocks(120, M, w - M - pwd - 36 - 120, h - 2 * M, 3, 2, sg);
    // stacked, on a wide screen: the band's columns: the label and title, the slab, the count
    const capF = 22,
      capW = Math.max(
        wOf('CITY RETRACTION', FB(capF, 700)) + capF * 1.4,
        wOf(`都市収容   SEQ 00   T+00:00:00`, FB(capF * 0.72, 700))
      ),
      lw = Math.max(Math.min(330, w * 0.28), capW),
      bandH = 164,
      footH = 90,
      stack = blocks(M, M + bandH + 18, w - 2 * M, h - (M + bandH + 18) - footH - 12, 3, 2, sg);
    if (!port && side.size >= stack.size) {
      const pan = { x: w - M - pwd, y: M, w: pwd };
      L = { ...side, mode: 'beside', pan };
      L.lake = { cx: -40, cy: h * 0.6, rx: 160, ry: 260, lx: 14, ly: h * 0.6 - 30 };
      L.tk = [pan.x, pan.y, Math.min(330, pan.w * 0.8), 104];
      L.capX = pan.x;
      L.capY = pan.y + 104 + 26;
      L.cnt = { cx: pan.x, cb: L.capY + 254, cw: pan.w, ch: 130, al: 'left' };
      L.slab = [pan.x, h - M - 210, pan.w, 210];
      L.keyAt = [pan.x, L.slab[1] - 30 - 2 * 42, 2, pan.w / 2];
    } else if (!port) {
      const cw = clamp(w * 0.26, 230, 340);
      L = { ...stack, mode: 'stacked' };
      L.lake = { cx: w * 0.22, cy: h + 40, rx: w * 0.26, ry: footH + 26, lx: M, ly: h - footH + 16 };
      L.tk = [M, M, Math.min(330, lw), 84];
      L.capX = M;
      L.capY = M + 84 + 20;
      L.cnt = { cx: w - M, cb: M + bandH - 4, cw, ch: bandH - 50, al: 'right' };
      L.slab = [M + lw + 24, M, w - 2 * M - lw - cw - 48, bandH];
      L.keyAt = [w * 0.5, h - footH + 8, 2, (w * 0.5 - M) / 2];
    } else {
      const tp = tall ? clamp(h * 0.21, 360, 440) : clamp(h * 0.26, 290, 330),
        lb = tall ? clamp(h * 0.11, 150, 230) : 112,
        th = tall ? 104 : 84;
      L = { ...blocks(M, tp + 8, w - 2 * M, h - (tp + 8) - lb - 22, tall ? 2 : 3, tall ? 3 : 2, sg) };
      L.mode = tall ? 'tall' : 'stacked';
      L.lake = { cx: w * 0.3, cy: h + 50, rx: w * 0.33, ry: lb + 40, lx: M, ly: h - lb + 26 };
      L.tk = [M, M, Math.min(330, (w - 2 * M) * 0.42), th];
      L.capX = M;
      L.capY = M + th + 22;
      L.cnt = { cx: w - M, cb: L.capY + 50, cw: (w - 2 * M) * 0.5, ch: L.capY + 50 - M - 52, al: 'right' };
      const sy = L.capY + 74;
      L.slab = [M, sy, w - 2 * M, L.my - 14 - sy];
      L.keyAt = [w * 0.6, h - lb + 2, tall ? 1 : 2, (w * 0.4 - M) / (tall ? 1 : 2)];
    }
    Object.assign(L, { M, port, tall });
    const { mx, my, sw, sh, hh, pd, pg, pw, ph } = L,
      cols = L.mode === 'tall' ? 2 : 3;
    L.sec = Array.from({ length: 6 }, (_, s) => {
      const c = s % cols,
        r = Math.floor(s / cols);
      return { x: mx + c * (sw + sg), y: my + r * (sh + sg) };
    });
    L.plate = new Map();
    for (const b of bl) {
      const S = L.sec[b.s],
        x0 = S.x + (sw - 3 * pw - 2 * pg) / 2,
        y0 = S.y + hh + (sh - hh - pd - 3 * ph - 2 * pg) / 2;
      L.plate.set(b, [x0 + (b.i % 3) * (pw + pg), y0 + (b.j % 3) * (ph + pg), pw, ph]);
    }
    // the plates' type: each line fitted to the plate's width
    L.fs = clamp(Math.min(pw, ph) * 0.19, 14, 22);
    L.fl = fitW('D-00', pw - 12, L.fs, sq(0.86)); // the label
    L.fj = Math.min(fitW('JAMMED', pw - 10, L.fs, sq(0.8)), fitW('FORCED', pw - 10, L.fs, sq(0.8)));
    L.fd = fitW('−000', pw - 12, L.fs, sq(0.86)); // the depth
    L.band = L.fl * 1.35;
    // the headers: the room right of the giant letter
    L.lh = hh * 0.66;
    L.hx = 14 + L.lh * 0.95;
    L.hw = sw - L.hx - 12;
    L.fh = clamp(hh * 0.3, 14, 24); // their type, before fitting
    lays.set(key, L);
    return L;
  }

  // a little plate for the key, drawn in the state it names
  function mini(x, y, s, st) {
    const O = A(OR());
    if (st === 'stow') {
      FR(x, y, s, s, A(OR(), 0.22));
      pen(A(OR(), 0.6), 2);
      X.beginPath();
      X.moveTo(x, y);
      X.lineTo(x + s, y + s);
      X.moveTo(x + s, y);
      X.lineTo(x, y + s);
      X.stroke();
    } else if (st === 'rel') stripes(x, y, s, s, O, s * 0.18, 0);
    else if (st === 'dn') FR(x, y, s, s * 0.55, O);
    SR(x + 1, y + 1, s - 2, s - 2, st === 'stow' ? A(OR(), 0.6) : O, 2.5);
  }

  /* ---------- the map's still parts: the caldera's contours, the lake, the + grid, the sector blocks and their
     letters (green once stowed), the TOKYO-3 label, the key; one picture ---------- */
  const board = {};
  function still(w, h, L, done) {
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}|${done}`, () => {
      const O = A(OR()),
        G = A('g'),
        { mx, my, mw, mh, sw, sh, sg } = L,
        cx = mx + mw / 2,
        cy = my + mh / 2,
        R0 = Math.hypot(mw, mh) * 0.5;
      // the caldera: wobbly rings round the city, entering from the corners
      X.lineJoin = 'round';
      for (let k = 0; k < 18; k++) {
        pen(A('r', k % 4 ? 0.6 : 1), k % 4 ? 2 : 3.5);
        loop(cx, cy, R0 * (0.86 + k * 0.06), R0 * (0.8 + k * 0.06) * (mh / mw) ** 0.3, k, 0.07);
        X.stroke();
      }
      // Lake Ashi: its shore and a hatch of fine diagonals in it
      const { lake } = L;
      X.save();
      loop(lake.cx, lake.cy, lake.rx, lake.ry, 31, 0.12, 120);
      X.fillStyle = '#000';
      X.fill();
      X.clip();
      pen(A('r', 0.6), 2);
      X.beginPath();
      for (let d = -h; d < w + h; d += 14) {
        X.moveTo(d, 0);
        X.lineTo(d - h, h);
      }
      X.stroke();
      X.restore();
      pen(A('r'), 4);
      loop(lake.cx, lake.cy, lake.rx, lake.ry, 31, 0.12, 120);
      X.stroke();
      // the + grid of the streets: a cross at every crossing of the blocks' grid, and half-way along each street
      pen(A(OR(), 0.75), 3);
      X.beginPath();
      const px = sw + sg,
        py = sh + sg,
        ox = mx - sg / 2,
        oy = my - sg / 2,
        r = Math.min(14, sg * 0.4);
      for (let i = -Math.ceil(ox / (px / 2)); ox + (i * px) / 2 < w + r; i++)
        for (let j = -Math.ceil(oy / (py / 2)); oy + (j * py) / 2 < h + r; j++) {
          const x = ox + (i * px) / 2,
            y = oy + (j * py) / 2;
          if (i % 2 && j % 2) continue;
          X.moveTo(x - r, y);
          X.lineTo(x + r, y);
          X.moveTo(x, y - r);
          X.lineTo(x, y + r);
        }
      X.stroke();
      // the sectors: black blocks with fat outlines, a header ruled off, the giant letter
      L.sec.forEach((S, s) => {
        const ok = done & (1 << s),
          C = ok ? G : O,
          { lh } = L,
          // the name, fitted to the room right of the letter (the kanji alone where both will not fit)
          [nm, z] = fitLine([`SECTOR ${LET[s]}  第${s + 1}区画`, `第${s + 1}区画`], L.hw, L.fh, sq(0.86));
        FR(S.x, S.y, sw, sh, '#000');
        SR(S.x + 2, S.y + 2, sw - 4, sh - 4, C, 4);
        FR(S.x, S.y + L.hh - 2, sw, 3, C);
        TI(LET[s], S.x + 14, S.y + (L.hh + lh) / 2, NF(lh), C, 'left', 'alphabetic', sq(0.8));
        T(nm, S.x + L.hx, S.y + L.hh * 0.38, FB(z, 900), C, 'left', 'middle', sq(0.86));
      });
      // the lake's name, boxed
      const lf = L.port ? 20 : 18;
      FR(lake.lx, lake.ly, lf * 4.6, lf * 3.1, '#000');
      SR(lake.lx + 1.5, lake.ly + 1.5, lf * 4.6 - 3, lf * 3.1 - 3, A('r'), 2.5);
      T('芦ノ湖', lake.lx + lf * 0.45, lake.ly + lf * 1.3, MF(lf * 1.05), A('r'), 'left', 'alphabetic');
      T(
        'LAKE ASHI',
        lake.lx + lf * 0.45,
        lake.ly + lf * 2.6,
        FB(lf * 0.78, 900),
        A('r'),
        'left',
        'alphabetic',
        sq(0.86)
      );
      // the TOKYO-3 / TOPOGRAPHICAL MAP label (26375), green
      const [tx, ty, tw, th] = L.tk;
      FR(tx, ty, tw, th, '#000');
      SR(tx + 2, ty + 2, tw - 4, th - 4, G, 4);
      big(
        'TOKYO-3',
        tx + 16,
        ty + th * 0.47,
        Math.min(th * 0.34, fitH('TOKYO-3', tw - 32, 999, sq(0.8))),
        G,
        'left',
        sq(0.8)
      );
      FR(tx + 14, ty + th * 0.57, tw - 28, 3, G);
      T(
        'TOPOGRAPHICAL MAP',
        tx + 16,
        ty + th * 0.84,
        FB(fitW('TOPOGRAPHICAL MAP', tw - 32, th * 0.2, sq(0.86)), 900),
        G,
        'left',
        'alphabetic',
        sq(0.86)
      );
      // the key: UP, RELEASED, SINKING, STOWED
      const items = [
          ['up', 'UP 地上'],
          ['rel', 'RELEASED 解放'],
          ['dn', 'SINKING 降下'],
          ['stow', 'STOWED 収容'],
        ],
        ks = 30,
        [kx, ky, kc, kw] = L.keyAt,
        kf = Math.min(...items.map(([, s]) => fitW(s, kw - ks - 18, 18, sq(0.86))));
      FR(kx - 8, ky - 8, kw * kc + 8, Math.ceil(4 / kc) * (ks + 12) + 4, '#000');
      items.forEach(([st, s], i) => {
        const x = kx + (i % kc) * kw,
          y = ky + Math.floor(i / kc) * (ks + 12);
        mini(x, y, ks, st);
        T(s, x + ks + 10, y + ks / 2, FB(kf, 900), O, 'left', 'middle', sq(0.86));
      });
    });
  }

  // one building's plate: its label in a band at the top, its state below; every line fitted to its width
  function plateDraw(b, S, [x, y, pw, ph], L, lt) {
    const O = A(OR()),
      Rd = A('r'),
      { band } = L,
      fL = FB(L.fl, 900),
      fD = FB(L.fd, 900),
      by = y + band,
      bh = ph - band,
      st = S.st,
      depth = `−${pad(Math.round(S.f * b.hm), 3)}`;
    if (st === 'white') return FR(x, y, pw, ph, A('w'));
    if (st === 'lot') {
      pen(A(OR(), 0.4), 2, [6, 6]);
      X.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
      X.setLineDash([]);
      T(b.id, x + 6, y + band * 0.74, fL, A(OR(), 0.4), 'left', 'alphabetic', sq(0.86));
      T('LOT', x + pw / 2, by + bh / 2 + L.fl * 0.36, fL, A(OR(), 0.4), 'center', 'alphabetic', sq(0.86));
      return;
    }
    let edge = O,
      lab = O;
    if (st === 'stow') {
      // dark, capped with an X
      edge = lab = A(OR(), 0.55);
      FR(x, by, pw, bh, A(OR(), 0.2));
      pen(edge, 3);
      X.beginPath();
      X.moveTo(x, by);
      X.lineTo(x + pw, by + bh);
      X.moveTo(x + pw, by);
      X.lineTo(x, by + bh);
      X.stroke();
    } else if (st === 'rel') stripes(x, by, pw, bh, O, bh * 0.16, 0);
    else if (st === 'dn' || st === 'hatch') {
      // the depth bar: the plate filling from the top as it goes down, its depth on it
      FR(x, by, pw, Math.round(bh * S.f), O);
      if (st === 'hatch') {
        // the armour plates closing over the shaft, from both sides
        const p = (pw / 2) * (S.k / 3);
        FR(x, by, p, bh, A('w'));
        FR(x + pw - p, by, p, bh, A('w'));
      } else T(depth, x + pw - 6, by + bh - 7, fD, S.f > 0.82 ? '#000' : O, 'right', 'alphabetic', sq(0.86));
    } else if (st === 'jam' || st === 'frc') {
      // jammed: solid red swapping with outlined; forced down: red, filling on ones
      edge = lab = Rd;
      const on = st === 'frc' || flip(lt - jb.tj, 5);
      if (on) FR(x, by, pw, bh, Rd);
      else FR(x, by, pw, Math.round(bh * S.f), A('r', 0.45));
      T(
        st === 'jam' ? 'JAMMED' : 'FORCED',
        x + pw / 2,
        by + bh * 0.42,
        FB(L.fj, 900),
        on ? '#000' : Rd,
        'center',
        'middle',
        sq(0.8)
      );
      T(depth, x + pw - 6, by + bh - 7, fD, on ? '#000' : Rd, 'right', 'alphabetic', sq(0.86));
    }
    SR(x + 1.5, y + 1.5, pw - 3, ph - 3, edge, 3);
    FR(x, y + band - 1, pw, 2, edge);
    T(b.id, x + 6, y + band * 0.74, fL, lab, 'left', 'alphabetic', sq(0.86));
  }

  // the step's slab: its Japanese, its word giant, its line
  function slab(L, lt) {
    const b = bandState(lt),
      [word, jp, line] = PL[b.mode],
      c = A(b.k),
      solid = b.mode === 'pre' || b.mode === 'run' ? true : b.inv,
      ink = solid ? '#000' : c,
      [x, y, sw, shh] = L.slab,
      p = Math.min(18, shh * 0.11),
      jh = Math.min(shh * 0.26, 58),
      eh = Math.min(shh * 0.4, fitH(word, sw - 2 * p, 999, sq(0.66))),
      // the line beside the Japanese where it fits, else under it where there is room
      beside = Math.min(
        18,
        fitH(line, sw - 2 * p - wOf(jp, MF(jh)) - 20, 999, sq(0.86), z => FB(z, 900))
      ),
      under = Math.min(
        18,
        fitH(line, sw - 2 * p, 999, sq(0.86), z => FB(z, 900))
      ),
      gapU = shh - 2 * p - jh - eh;
    FR(x, y, sw, shh, solid ? c : '#000');
    if (!solid) SR(x + 2.5, y + 2.5, sw - 5, shh - 5, c, 5);
    TI(jp, x + p, y + p + jh * 0.86, MF(jh), ink, 'left', 'alphabetic');
    if (beside >= 14) T(line, x + sw - p, y + p + jh * 0.45, FB(beside, 900), ink, 'right', 'middle', sq(0.86));
    else if (under >= 14 && gapU > under * 1.6)
      T(line, x + p, y + p + jh + gapU / 2, FB(under, 900), ink, 'left', 'middle', sq(0.86));
    big(word, x + p, y + shh - p, eh, ink, 'left', sq(0.66));
  }

  // the readouts: the title with the clock, the stowed count
  function readouts(w, L, lt, nS) {
    const O = A(OR()),
      { port } = L,
      t = clk0 + Math.floor(lt),
      clk = `T+${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`,
      cnt = `${pad(nS)}/${pad(N)}`,
      fs = port ? 24 : 22,
      sub = `都市収容   SEQ ${pad(seq)}   ${clk}`,
      ty = L.capY,
      tw = Math.max(wOf('CITY RETRACTION', FB(fs, 700)) + fs, wOf(sub, FB(fs * 0.72, 700)));
    FR(L.capX - 6, ty - 6, tw + 20, fs * 2.7 + 12, '#000');
    cap('CITY RETRACTION', sub, L.capX, ty, fs, OR());
    const { cx, cb, cw, ch, al } = L.cnt,
      h_ = Math.min(ch, fitH(cnt.replace(/\d/g, '0'), cw, 999, sq(0.74)));
    FR(al === 'right' ? cx - cw - 10 : cx - 10, cb - h_ - 50, cw + 20, h_ + 62, '#000');
    T('STOWED  収容数', cx, cb - h_ - 26, FB(fs, 900), O, al, 'middle', sq(0.9));
    big(cnt, cx + (al === 'right' ? 4 : -4), cb, h_, O, al, sq(0.74));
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
        L = geo(w, h, port),
        S = new Map(),
        secS = [0, 0, 0, 0, 0, 0];
      let nS = 0,
        done = 0;
      for (const b of bl) {
        const s = bs(b, lt);
        S.set(b, s);
        if (s.st === 'stow' || s.st === 'white') {
          nS++;
          secS[b.s]++;
        }
      }
      secB.forEach((ss, s) => ss.every(b => b.lot || lt >= b.ts + AF) && (done |= 1 << s));
      putBoard(still(w, h, L, done));
      for (const b of bl) plateDraw(b, S.get(b), L.plate.get(b), L, lt);
      // each sector's count, in its header
      L.sec.forEach((Sc, s) => {
        const ok = done & (1 << s),
          k = `${pad(secS[s])}/${pad(secN(s))}`,
          [ln, z] = fitLine(ok ? ['ALL STOWED  収容済', '収容済'] : [`${k} STOWED`, k], L.hw, L.fh, sq(0.86));
        T(ln, Sc.x + L.hx, Sc.y + L.hh * 0.74, FB(z, 900), A(ok ? 'g' : OR()), 'left', 'middle', sq(0.86));
      });
      readouts(w, L, lt, nS);
      slab(L, lt);
      X.restore();
    },
  });
});
