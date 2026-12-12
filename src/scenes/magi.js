import { H, W, X } from '../core/canvas.js';
import { chance, clamp, hash, mkOnce, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FM, FT, MW, T, TS } from '../core/type.js';
import { FR, banner, stripes } from '../core/draw.js';
import { PROPOSALS } from '../core/vocab.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// The MAGI vote, in three variants:
//  vote  the episode-13 layout deliberating a proposal: hard blink cycles counted in anime frames (panels 4 on /
//        2 off, 審議中 9 on / 3 off), each MAGI settling on light blue (approve) or crimson (deny);
//  hack  v4-S35: MELCHIOR hacked red, CASPER and BALTHASAR turn blue and reject, a close-up of a red CASPER corner
//        where one cell blinks blue, then CODE:378 — all three crimson — and the blue reclaims them block by block
//        from that corner (v2-S04);
//  code  v4-S32: the compact square-panel screen (CODE:132) strobing a fresh random set of lit panels every frame.
// fills measured from v4-S35 (mint ≈ #64fe94, light blue ≈ #5ea3da, crimson ≈ #a50102 on screen), set deeper here
// because the CRT glow lifts large flat areas by about half again
const MINT = '#44b866',
  BLUE = '#36629a',
  CRIM = '#6c0204',
  INK = '#0a0e38',
  TEAL = '#3a9a8a',
  AF = 1 / 24,
  NM = ['BALTHASAR·2', 'CASPER·3', 'MELCHIOR·1'],
  // panel outlines in their boxes: BALTHASAR's chamfered base, CASPER and MELCHIOR cut at the inner top corner
  SHP = [
    [
      [0, 0],
      [1, 0],
      [1, 0.7],
      [0.73, 1],
      [0.27, 1],
      [0, 0.7],
    ],
    [
      [0, 0],
      [0.62, 0],
      [1, 0.36],
      [1, 1],
      [0, 1],
    ],
    [
      [0.38, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0.36],
    ],
  ],
  BOXS = [
    [-0.22, -0.52, 0.44, 0.48],
    [-0.64, -0.2, 0.47, 0.44],
    [0.17, -0.2, 0.47, 0.44],
  ],
  // v4-S32 strobe: lit combinations [BALTHASAR, CASPER, MELCHIOR] and how often each was seen over 46 frames
  COMBO = [
    [[0, 0, 1], 14],
    [[1, 1, 0], 11],
    [[1, 0, 0], 7],
    [[0, 0, 0], 6],
    [[1, 1, 1], 5],
    [[0, 1, 1], 3],
  ];
// the code variant's screen in frame units: landscape is v4-S32's 316×228 frame; portrait (a phone held upright) a
// 264×366 frame with the headings and the CODE block above the MAGI figure rather than either side of it, and the
// readouts larger. hx: heading x; code: x, y, size; file: x, y, line step, size; res: x, y, scale; cc: MAGI centre
const CODE_L = { hx: [15, 208], code: [18, 58, 14], file: [18, 74, 8, 7.4], res: [240, 58, 1], cc: [158, 125] },
  CODE_P = { hx: [15, 156], code: [18, 64, 20], file: [18, 86, 13, 11], res: [189, 58, 1.5], cc: [132, 260] };
// hard blink with an on/off count in anime frames, counted from t0
const blinkAF = (t, t0, on, off) => t >= t0 && Math.floor((t - t0) * 24) % (on + off) < on;
const pickCombo = h => {
  let r = h * 46;
  for (const [c, w] of COMBO) if ((r -= w) < 0) return c;
  return COMBO[0][0];
};
// blocks for the dissolve: a grid of cells merged into mixed-size, mostly wide rectangles; each block's arrival
// time grows with distance from the seed, slow at first then fast (v2-S04), with a few red stragglers
function blocks(seed, t0, span) {
  const NC = 24,
    NR = 14,
    used = new Set(),
    out = [];
  for (let r = 0; r < NR; r++)
    for (let c = 0; c < NC; c++) {
      if (used.has(r * NC + c)) continue;
      let bw = pick([1, 2, 2, 3, 3, 4]),
        bh = pick([1, 1, 1, 2]);
      bw = Math.min(bw, NC - c);
      bh = Math.min(bh, NR - r);
      for (let y = r; y < r + bh; y++)
        for (let x = c; x < c + bw; x++)
          if (used.has(y * NC + x)) {
            bw = Math.max(1, x - c);
            bh = 1;
          }
      for (let y = r; y < r + bh; y++) for (let x = c; x < c + bw; x++) used.add(y * NC + x);
      const u = (c + bw / 2) / NC,
        v = (r + bh / 2) / NR,
        d = Math.min(1, Math.max(0, Math.hypot(u - seed[0], (v - seed[1]) * 0.8) / 1.15 + rr(-0.07, 0.07)));
      out.push({
        x: c / NC,
        y: r / NR,
        w: bw / NC,
        h: bh / NR,
        t: t0 + Math.pow(d, 1.5) * span + (chance(0.07) ? rr(0.12, 0.3) : 0),
      });
    }
  return out;
}

EV('magi', { tv: 2.4, eoe: 2.5, rb: 1.5 }, 'plan', () => {
  // ?v=vote|hack|code pins the variant for test captures
  const pin = new URLSearchParams(location.search).get('v'),
    mode = ['vote', 'hack', 'code'].includes(pin)
      ? pin
      : chance(0.28)
        ? 'code'
        : chance(E.id === 'eoe' ? 0.55 : 0.3)
          ? 'hack'
          : 'vote',
    hack = mode === 'hack',
    pr = pick(PROPOSALS),
    code = ri(100, 999),
    ext = ri(1000, 9999),
    once = mkOnce();
  // vote: each MAGI blinks while it deliberates, then settles; two of three decide
  const votes = [chance(0.6), chance(0.55), chance(0.6)],
    q = t => Math.round(t * 24) / 24,
    rt = shuffle([rr(2.2, 3.2), rr(3.8, 4.8), rr(5.4, 6.6)]).map(q),
    pass = votes.filter(Boolean).length >= 2,
    decided = Math.max(...rt) + 0.5;
  // hack timeline (seconds from the cut), from v4-S35 at true speed
  const H_RED = 0.91,
    H_BLINK = H_RED + 2 * AF,
    H_SYNC = 1.92,
    H_BLUE = 2.77,
    H_MSTEADY = 3.21,
    H_CSTEADY = 3.42,
    H_REJ = 3.67,
    H_CLOSE = 4.9,
    H_378 = 7.59,
    H_POP = H_378 + 1.08,
    H_END = H_378 + 1.42,
    dis = [blocks([0.15, 0.9], 0.6, 0.6), blocks([0, 1], 0, 0.7), blocks([0, 0.7], 0.6, 0.6)],
    closeCells = Array.from({ length: 5 }, () => [rr(0.05, 0.6), rr(0.25, 0.8), rr(0.15, 0.4), rr(0.1, 0.25)]);
  // code variant: strobe until tS, then the panels settle on the vote
  const tS = q(rr(4.2, 5.6)),
    cVotes = votes.map(Number),
    cPass = pass,
    cDec = tS + 0.6,
    endBanner = mode === 'code' ? cDec + 0.9 : hack ? H_END + 0.7 : decided + 1;
  // the headings' sizes; portrait (a phone held upright) sets them larger, against the width
  function hdim() {
    const por = W < H,
      nar = W < 760,
      hf = por ? Math.min(H * 0.06, W * 0.11) : Math.min(H * 0.075, W * (nar ? 0.08 : 0.05));
    return { por, nar, hf, cf: hf * 0.42, y0: H * 0.04 };
  }
  function geo() {
    if (W < H) {
      // portrait: the trio as wide as the screen allows, stretched upright (ky) into the height under the headings
      // (and the proposal, in the vote)
      const { hf, cf, y0 } = hdim(),
        top = y0 + hf * 1.95 + cf * (mode === 'vote' ? 11.2 : 6.6),
        bot = H * 0.95,
        S = Math.min(W * 0.72, (bot - top) / 0.76),
        ky = clamp((bot - top) / (0.76 * S), 1, 1.7),
        cx = W / 2,
        cy = (top + bot) / 2 + 0.14 * S * ky;
      return {
        nar: true,
        S,
        ky,
        cx,
        cy,
        box: BOXS.map(([x, y, w, h]) => [cx + x * S, cy + y * S * ky, w * S, h * S * ky]),
      };
    }
    const nar = W < 760,
      S = Math.min(W * (nar ? 0.76 : 0.66), H * (nar ? 0.8 : 1.06)),
      cx = W * (nar ? 0.5 : 0.56),
      cy = H * (nar ? 0.6 : 0.58);
    return { nar, S, ky: 1, cx, cy, box: BOXS.map(([x, y, w, h]) => [cx + x * S, cy + y * S, w * S, h * S]) };
  }
  function path(i, b) {
    const [bx, by, bw, bh] = b;
    X.beginPath();
    SHP[i].forEach(([u, v], k) => (k ? X.lineTo(bx + u * bw, by + v * bh) : X.moveTo(bx + u * bw, by + v * bh)));
    X.closePath();
  }
  // one ep-13 panel: fill (null = unlit, black), optional dissolve blocks, dark name (nf: its size) when lit
  function panel(i, b, S, fill, dissolve, nf = S * 0.052) {
    const [bx, by, bw, bh] = b;
    path(i, b);
    X.fillStyle = fill || '#000';
    X.fill();
    if (dissolve) {
      X.save();
      path(i, b);
      X.clip();
      dissolve.forEach(k => {
        X.fillStyle = k.c;
        X.fillRect(bx + k.x * bw, by + k.y * bh, k.w * bw + 0.8, k.h * bh + 0.8);
      });
      X.restore();
    }
    path(i, b);
    X.strokeStyle = A('a');
    X.lineWidth = Math.max(1.5, S * 0.004);
    X.stroke();
    if (fill)
      T(
        NM[i],
        bx + bw * 0.5,
        by + bh * (i ? 0.6 : 0.5),
        FB(nf, 800),
        INK,
        'center',
        'middle',
        bw / Math.max(bw, MW(NM[i], FB(nf, 800)) * 1.15)
      );
  }
  function bar(x, y, w, h) {
    FR(x, y, w, h, TEAL);
    stripes(x, y, w, h, 'rgba(0,30,26,.55)', h * 0.5, 0);
  }
  // the 審議中 / 決議 result box under 決議
  function result(x, y, fs, word, kind) {
    const f = FM(fs, 900),
      w = MW(word, f) + fs * 0.8,
      h = fs * 1.5,
      c = kind === 'wait' ? '#f0b030' : kind === 'ok' ? BLUE : '#d02a20';
    FR(x - w, y, w, h, kind === 'wait' ? '#140800' : kind === 'ok' ? '#06122a' : '#3a0404');
    X.strokeStyle = c;
    X.lineWidth = Math.max(1.5, fs * 0.08);
    X.strokeRect(x - w + 2, y + 2, w - 4, h - 4);
    T(word, x - w / 2, y + h / 2 + fs * 0.04, f, c, 'center', 'middle');
  }
  // headings, the CODE block, 決議; `a` = time since the shot began (boot build-up)
  function heads(a, cd, ex, mod, pri, word, kind, prop) {
    if (a < 5 * AF) return;
    const { por, nar, hf, y0 } = hdim(),
      hx = W * 0.04,
      rx = W * 0.96;
    TS('提訴', hx, y0 + hf, FM(hf), A('a'), hf * 0.02, 'left', 'alphabetic');
    bar(hx, y0 - hf * 0.12, hf * 2.3, hf * 0.12);
    bar(hx, y0 + hf * 1.2, hf * 2.3, hf * 0.16);
    TS('決議', rx, y0 + hf, FM(hf), A('a'), hf * 0.02, 'right', 'alphabetic');
    bar(rx - hf * 2.3, y0 - hf * 0.12, hf * 2.3, hf * 0.12);
    bar(rx - hf * 2.3, y0 + hf * 1.2, hf * 2.3, hf * 0.16);
    const cf = hf * 0.42;
    [`CODE : ${cd}`, 'FILE:MAGI_SYS', `EXTENTION:${ex}`, `EX_MODE:${mod}`, `PRIORITY:${pri}`].forEach((s, i) => {
      if (a >= 7 * AF + i * AF)
        T(
          s,
          hx,
          y0 + hf * 1.95 + i * cf * 1.3 + (i ? cf * 0.45 : 0),
          i ? FT(cf * 0.85) : FB(cf * 1.25, 800),
          A('a'),
          'left',
          'middle'
        );
    });
    if (prop && por && a > 0.5) {
      // portrait has the room the narrow landscape lacks: the proposal under the CODE block, larger, fitted to the width
      const f1 = FB(cf * 0.95, 800),
        f0 = FM(cf * 1.05, 700),
        mw = rx - hx;
      T(prop[1], hx, y0 + hf * 1.95 + cf * 8.6, f1, A('w', 0.85), 'left', 'middle', Math.min(1, mw / MW(prop[1], f1)));
      T(prop[0], hx, y0 + hf * 1.95 + cf * 10.1, f0, A('w', 0.85), 'left', 'middle', Math.min(1, mw / MW(prop[0], f0)));
    } else if (prop && !nar && a > 0.5) {
      T(prop[1], hx, y0 + hf * 1.95 + cf * 8.4, FB(cf * 0.72, 800), A('w', 0.85), 'left', 'middle');
      T(prop[0], hx, y0 + hf * 1.95 + cf * 9.7, FM(cf * 0.82, 700), A('w', 0.85), 'left', 'middle');
    }
    if (word) result(rx, y0 + hf * 1.6, hf * 0.42, word, kind);
  }
  // the ep-13 frame: connector bars, MAGI, the three panels
  function layout(a, fills, diss) {
    if (a < 2 * AF) return;
    const { S, ky, cx, cy, box } = geo();
    X.strokeStyle = A('a');
    X.lineWidth = Math.max(4, S * 0.024);
    X.lineCap = 'butt';
    // chamfer to chamfer: CASPER ↔ BALTHASAR left, BALTHASAR right ↔ MELCHIOR, and a bar under MAGI
    const bl = [box[0][0] + 0.135 * box[0][2], box[0][1] + 0.85 * box[0][3]],
      br = [box[0][0] + 0.865 * box[0][2], box[0][1] + 0.85 * box[0][3]],
      c1 = [box[1][0] + 0.81 * box[1][2], box[1][1] + 0.18 * box[1][3]],
      m1 = [box[2][0] + 0.19 * box[2][2], box[2][1] + 0.18 * box[2][3]];
    X.beginPath();
    X.moveTo(c1[0], c1[1]);
    X.lineTo(bl[0], bl[1]);
    X.moveTo(br[0], br[1]);
    X.lineTo(m1[0], m1[1]);
    X.moveTo(cx - S * 0.2, cy + S * 0.17 * ky);
    X.lineTo(cx + S * 0.2, cy + S * 0.17 * ky);
    X.stroke();
    TS('MAGI', cx, cy + S * 0.07 * ky, FM(S * 0.05, 900), A('a'), S * 0.001, 'center', 'middle');
    // (the upright portrait panels take a larger name, squeezed to the panel's width)
    box.forEach((b, i) => panel(i, b, S, a >= 0.35 ? fills[i] : null, diss && diss[i], ky > 1 ? S * 0.068 : undefined));
  }
  return {
    dur: mode === 'code' ? endBanner + 2.6 : hack ? endBanner + 1.8 : endBanner + 2.6,
    cam: hack ? (chance(0.7) ? 'tilt' : 'ev') : mode === 'vote' ? (chance(0.45) ? 'ev' : null) : undefined,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      once('c', true, () => sfx('chatter'));
      if (mode === 'code') return drawCode(lt);
      if (hack) return drawHack(lt);
      // vote
      once('lit', lt >= 0.35, () => sfx('relay'));
      const fills = [0, 1, 2].map(i => {
        if (lt < 0.91) return MINT;
        if (lt >= rt[i]) {
          once('v' + i, true, () => sfx(votes[i] ? 'ok' : 'ng'));
          return votes[i] ? BLUE : CRIM;
        }
        return blinkAF(lt, 0.91, 4, 2) ? MINT : null;
      });
      layout(lt, fills);
      const done = lt >= decided;
      if (done) once('d', true, () => sfx('stamp'));
      heads(
        lt,
        code,
        ext,
        'OFF',
        'AAA',
        done ? (pass ? '可決' : '否決') : lt >= 0.91 && blinkAF(lt, 0.91, 9, 3) ? '審議中' : null,
        done ? (pass ? 'ok' : 'ng') : 'wait',
        pr
      );
      if (lt >= endBanner && lt < endBanner + 2.6)
        banner(
          lt,
          pass ? '可決' : '否決',
          pass ? 'RESOLUTION PASSED // 2 OF 3 APPROVE' : 'RESOLUTION REJECTED // MAJORITY DENIES',
          pass ? 'g' : 'r',
          endBanner
        );
    },
  };
  function drawHack(lt) {
    if (lt >= H_CLOSE && lt < H_378) return drawClose(lt - H_CLOSE);
    const late = lt >= H_378,
      a = late ? lt - H_378 + 1 : lt;
    let fills, diss, word, kind;
    if (!late) {
      once('lit', lt >= 0.35, () => sfx('relay'));
      once('red', lt >= H_RED, () => sfx('ng'));
      once('blue', lt >= H_BLUE, () => sfx('ok'));
      const sync = blinkAF(lt, H_BLINK, 4, 2),
        cb = lt < H_BLUE ? MINT : BLUE;
      fills = [
        lt < H_SYNC || lt >= H_CSTEADY || sync ? cb : null,
        lt < H_SYNC || lt >= H_CSTEADY || sync ? cb : null,
        lt < H_RED ? MINT : lt < H_BLINK ? null : lt >= H_MSTEADY || sync ? CRIM : null,
      ];
      if (lt >= H_REJ) {
        once('rej', true, () => sfx('stamp'));
        word = '否決';
        kind = 'ng';
      } else if (lt >= H_BLINK && blinkAF(lt, H_BLINK, 9, 3)) {
        word = '審議中';
        kind = 'wait';
      }
    } else {
      // CODE:378: everything crimson; blue reclaims it block by block, a new set of blocks every anime frame
      const tq = Math.floor((lt - H_378) * 24) / 24;
      once('378', true, () => sfx('chatter'));
      fills = [CRIM, CRIM, CRIM];
      diss = dis.map((bs, i) =>
        bs
          .map((k, j) =>
            tq >= k.t
              ? { ...k, c: BLUE }
              : tq >= k.t - 2 * AF && hash(j * 3.3 + i * 17 + Math.floor(tq * 24)) < 0.5
                ? { ...k, c: '#000' }
                : null
          )
          .filter(Boolean)
      );
      [0.3, 0.65, 0.95].forEach(t => once('d' + t, lt - H_378 >= t, () => chatS('relay')));
      // 審議中 drops out in three one-frame pops three frames apart, then 否決
      const p = Math.floor((lt - H_POP) * 24);
      if (lt >= H_END) {
        once('end', true, () => sfx('stamp'));
        word = '否決';
        kind = 'ng';
      } else if (!(p >= 0 && p % 3 === 0)) {
        word = '審議中';
        kind = 'wait';
      }
    }
    layout(a, fills, diss);
    heads(a, late ? 378 : 239, late ? 6008 : 4088, 'OFF', 'AAA', word, kind);
    if (lt >= endBanner) banner(lt, 'ACCESS DENIED', '逆ハック成功 // CASPER HOLDS // MAGI RECLAIMED', 'g', endBanner);
  }
  // close-up on the bottom-left corner of a red CASPER: one cell blinks blue 5 on / 3 off, four times, then holds
  function drawClose(c) {
    const { S, ky, box } = geo(),
      [bx, by, bw, bh] = box[1],
      por = W < H,
      // portrait: at least tall enough to fill the screen above the corner, and lines drawn as at a wider screen
      Z = por ? Math.max((1.3 * W) / bw, (0.95 * H) / bh) : (1.3 * W) / bw,
      lr = por ? W * 1.8 : W;
    X.save();
    X.translate(W * 0.18, H * 0.9);
    X.scale(Z, Z);
    X.translate(-bx, -(by + bh));
    path(1, box[1]);
    X.fillStyle = CRIM;
    X.fill();
    X.save();
    path(1, box[1]);
    X.clip();
    X.strokeStyle = '#300002';
    X.lineWidth = (2.2 * lr) / 1280 / Z;
    closeCells.forEach(([u, v, w, h]) => X.strokeRect(bx + u * bw, by + v * bh, w * bw, h * bh));
    T(NM[1], bx + bw * 0.5, by + bh * 0.6, FB(S * 0.052, 800), INK, 'center', 'middle');
    const on = c >= 32 * AF || Math.floor(c * 24) % 8 < 5;
    once('cl' + Math.floor(c * 3), c < 32 * AF && on, () => sfx('tick'));
    once('hold', c >= 32 * AF, () => sfx('lock'));
    // the cell keeps its shape when portrait stretches the panel upright
    if (ky === 1) FR(bx + 0.006 * bw, by + 0.935 * bh, 0.07 * bw, 0.058 * bh, on ? BLUE : '#000');
    else FR(bx + 0.006 * bw, by + bh - (0.065 * bh) / ky, 0.07 * bw, (0.058 * bh) / ky, on ? BLUE : '#000');
    X.restore();
    path(1, box[1]);
    X.strokeStyle = A('a');
    X.lineWidth = (2 * lr) / 1280 / Z;
    X.stroke();
    X.restore();
  }
  // v4-S32: framed square-panel screen; the lit set changes every anime frame, then settles on the vote
  function drawCode(lt) {
    const por = W < H,
      D = por ? CODE_P : CODE_L,
      h = por ? Math.min((W * 0.92) / 264, (H * 0.86) / 366) * 366 : Math.min(H * 0.82, (W * 0.92) / 1.386),
      w = por ? (h / 366) * 264 : h * 1.386,
      bx = (W - w) / 2,
      by = por ? (H - h) / 2 : H * 0.53 - h / 2,
      u = h / (por ? 366 : 228),
      P = (x, y) => [bx + x * u, by + y * u],
      OR = '#d8903a',
      n = Math.floor(lt * 24);
    if (lt < 2 * AF) return;
    X.strokeStyle = OR;
    X.lineWidth = Math.max(1.5, 2 * u);
    X.strokeRect(bx, by, w, h);
    const [ccx, ccy] = P(...D.cc);
    X.beginPath();
    X.arc(ccx, ccy, 75 * u, 0, 7);
    X.stroke();
    TS('MAGI', ccx, ccy - 3 * u, FM(17 * u, 900), OR, u * 0.3, 'center', 'middle');
    if (lt >= 5 * AF) {
      D.hx.forEach((x, i) => {
        FR(...P(x, 8), 93 * u, 4 * u, TEAL);
        FR(...P(x, 43), 93 * u, 4 * u, TEAL);
        T(i ? '決議' : '提訴', ...P(x + 46.5, 27), FM(25 * u, 900), '#f0a830', 'center', 'middle');
      });
      ['FILE:MAGI_SYS', 'EXTENTION:2048', 'EX_MODE:ON', 'PRIORITY:A__'].forEach((s, i) => {
        if (lt >= 8 * AF) T(s, ...P(D.file[0], D.file[1] + i * D.file[2]), FT(D.file[3] * u), OR, 'left', 'middle');
      });
      if (lt >= 7 * AF) T('CODE:132', ...P(D.code[0], D.code[1]), FB(D.code[2] * u, 800), OR, 'left', 'middle', 0.9);
    }
    // vote state
    let lit;
    if (lt < 0.3) lit = [0, 0, 0];
    else if (lt < tS) {
      once('s', true, () => sfx('relay'));
      once('sr' + Math.floor(lt / 0.37), true, () => chatS('relay'));
      // a fresh combination every frame; a repeat of the previous frame's is mostly re-rolled
      lit = pickCombo(hash(n * 1.37));
      if (lit === pickCombo(hash((n - 1) * 1.37)) && hash(n * 5.91) < 0.8) lit = pickCombo(hash(n * 9.13 + 0.5));
    } else {
      lit = cVotes;
      once('set', true, () => sfx(cPass ? 'ok' : 'ng'));
    }
    // squares: BALTHASAR upright on top; CASPER and MELCHIOR the same square turned -120° and +120° about MAGI
    [
      [0, 'BALTHASAR', '2'],
      [(-2 * Math.PI) / 3, 'CASPER', '3'],
      [(2 * Math.PI) / 3, 'MELCHIOR', '1'],
    ].forEach(([rot, nm, d], i) => {
      X.save();
      X.translate(ccx, ccy);
      X.rotate(rot);
      X.translate(0, -76 * u);
      const s = 82 * u,
        on = lit[i];
      FR(-s / 2, -s / 2, s, s, on ? '#4abd74' : '#000');
      X.strokeStyle = on ? '#6ab070' : OR;
      X.lineWidth = Math.max(1, 1.6 * u);
      X.strokeRect(-s / 2, -s / 2, s, s);
      if (on) {
        // text turned upright where the square is upside down
        const fl = Math.cos(rot) < -0.1;
        X.rotate(fl ? Math.PI : 0);
        T(d, 0, (fl ? 18 : -18) * u, FB(30 * u, 900), '#000', 'center', 'middle');
        T(nm, 0, (fl ? -30 : 30) * u, FB(11 * u, 800), '#000', 'center', 'middle');
      }
      X.restore();
    });
    if (lt >= 6 * AF) {
      const [rx, ry] = P(D.res[0], D.res[1]),
        v = u * D.res[2],
        done = lt >= cDec,
        word = done ? (cPass ? '可決' : '否決') : '審議中',
        bw = 40 * v * (done ? 0.8 : 1);
      if (done) once('d', true, () => sfx('stamp'));
      FR(rx + 40 * v - bw, ry, bw, 22 * v, done && cPass ? '#06122a' : '#3a0404');
      X.strokeStyle = done && cPass ? BLUE : '#c01010';
      X.lineWidth = Math.max(1, v);
      X.strokeRect(rx + 40 * v - bw, ry, bw, 22 * v);
      const wc = done && cPass ? BLUE : '#e02020';
      T(word, rx + 40 * v - bw / 2, ry + 11.5 * v, FM(11 * v, 900), wc, 'center', 'middle');
    }
    if (lt >= endBanner && lt < endBanner + 2.6)
      banner(
        lt,
        cPass ? '可決' : '否決',
        cPass ? 'RESOLUTION PASSED // 2 OF 3 APPROVE' : 'RESOLUTION REJECTED // MAJORITY DENIES',
        cPass ? 'g' : 'r',
        endBanner
      );
  }
});
