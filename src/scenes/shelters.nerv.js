import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, mkOnce, n1, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Evacuation shelters, NERV version: the PHASE board (102843 / 96620: columns of flat plates, each labelled to its
   left, threaded on an orange spine, turning red → green; the columns' feet run into DECONTAM FINISHED boxes joined
   by one line). Here the shelters are the plates, three or four columns of them filling the board edge to edge:
   - each plate is labelled SHELTER 01 … to its left; red while its gate is open, a black occupancy stripe filling
     inside it in tenths as its people come in (each shelter on its own beat), the percentage on it;
   - its gate closing is a green slab sliding across the plate in six steps on twos; sealed is one white cel, then
     the plate green with SEALED on it;
   - in about half the showings (?v=straggler|clean) one or two gates stop half-closed and HOLD for stragglers: the
     plate swaps amber and outlined at 2.5 a second with HOLD +n as they come in, then the gate closes the rest;
   - each column's spine runs down into its district's box (DISTRICT 05, the sealed count, green once all are
     sealed); the boxes join on one line that runs into the status slab: 避難中 EVACUATING, 閉鎖中 SEALING GATES,
     扉保持 GATE nn HELD (amber, swapping), and at the end 避難完了 / ALL SEALED in green, swapping for 1.2 s, then
     held, the spines and the line green;
   - the sealed count giant, the people under shelter, the time since the alert and a key to the plates beside the
     board (above it on a tall screen). (The End of Evangelion's orange is nearly its red, so there the spines and
     labels are its amber.)
   Same random draws, timeline and sounds as the original (shelters.js). Its setup is copied (the district map
   included, though it is not drawn) so both versions show the same run. */
const AF = 1 / 24,
  CLOSE = 12 * AF; // a gate's CLOSING run before it seals
// the era's orange: The End of Evangelion's own orange is nearly its red, so its amber stands in
const OR = () => (E.id === 'eoe' ? 'b' : 'a');
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// the giant face at cap height h; a squeeze for it (Rebuild's face is condensed already)
const NF = h => FB(h / 0.72, 900),
  sq = x => (CEL() ? x : Math.min(1, x / 0.62));

EVN('shelters', { tv: 1.3, eoe: 1.4, rb: 0.9 }, 'tension', () => {
  // ---- copied from shelters.js: the same random draws in the same order ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    n = pick([36, 40, 40, 40, 42]),
    nStrag = pin === 'clean' ? 0 : pin === 'straggler' || chance(0.55) ? (chance(0.6) ? 1 : 2) : 0,
    area = String.fromCharCode(65 + ri(0, 7)) + '-' + pad(ri(2, 19)),
    ward = ri(1, 9),
    clk0 = ri(4, 40) * 60 + ri(0, 59), // seconds since the declaration when the board comes up
    T1 = Math.round(rr(1.6, 2.1) * 24) * AF, // the first gate seals
    T2 = Math.round(rr(7.6, 8.3) * 24) * AF, // the last on-time gate seals
    sh = [];
  for (let i = 0; i < n; i++) {
    const cap = ri(6, 30) * 100;
    sh.push({
      no: i + 1,
      cap,
      p0: Math.round(cap * rr(0.02, 0.22)),
      pF: Math.round(cap * (chance(0.3) ? 1 : rr(0.84, 0.99))),
      per: ri(2, 4), // anime frames between head-count steps
      ph: ri(0, 3),
      hold: false,
      arr: [],
    });
  }
  // the sealing order: random, the gaps shrinking (√ spacing), the stragglers last
  const ord = shuffle(sh),
    nOn = n - nStrag;
  ord.slice(0, nOn).forEach((s, k) => {
    const u = clamp((k + rr(-0.35, 0.35)) / Math.max(1, nOn - 1), 0, 1);
    s.ts = Math.round((T1 + (T2 - T1) * Math.sqrt(u)) * 24) * AF;
    s.tc = s.ts - CLOSE;
  });
  ord.slice(nOn).forEach((s, k) => {
    s.hold = true;
    s.tc = Math.round(rr(5.6, 6.6) * 24) * AF + k * 0.3;
    s.h0 = s.tc + 6 * AF; // the gate stops half-closed
    s.h1 = Math.round((Math.max(T2 + 0.5, s.h0 + 1.6) + k * 0.45) * 24) * AF; // stragglers in, closing again
    s.ts = s.h1 + CLOSE;
    const m = ri(2, 4);
    let t = s.h0 + 0.35;
    for (let j = 0; j < m; j++) {
      t += rr(0.18, (s.h1 - s.h0 - 0.4) / m);
      s.arr.push([Math.round(t * 24) * AF, ri(1, 3)]);
    }
  });
  const strag = ord.slice(nOn),
    tAll = Math.max(...sh.map(s => s.ts)) + 0.35,
    P = sh.reduce((a, s) => a + s.pF + s.arr.reduce((b, q) => b + q[1], 0), 0);

  // ---- the district map, in normalised coordinates ----
  const mc = ri(8, 11),
    mr = ri(6, 8),
    xs = Array.from({ length: mc + 1 }, (_, i) => (i === 0 || i === mc ? i / mc : (i + rr(-0.22, 0.22)) / mc)),
    ys = Array.from({ length: mr + 1 }, (_, j) => (j === 0 || j === mr ? j / mr : (j + rr(-0.22, 0.22)) / mr)),
    mainX = ri(2, mc - 2),
    mainY = ri(2, mr - 2),
    rv = chance(0.75)
      ? { vert: chance(0.4), y0: rr(0.25, 0.75), a: rr(0.04, 0.1), f: rr(4, 8), p: rr(0, TAU), sl: rr(-0.2, 0.2) }
      : null,
    rvY = x => rv.y0 + rv.a * Math.sin(x * rv.f + rv.p) + rv.sl * (x - 0.5) + n1(x * 6 + rv.p) * 0.02,
    RW = 0.022, // river half-width
    blocks = [];
  for (let j = 0; j < mr; j++)
    for (let i = 0; i < mc; i++) {
      const sx0 = i === mainX ? 0.011 : 0.0055,
        sx1 = i + 1 === mainX ? 0.011 : 0.0055,
        sy0 = j === mainY ? 0.013 : 0.0065,
        sy1 = j + 1 === mainY ? 0.013 : 0.0065,
        b = [xs[i] + sx0, ys[j] + sy0, xs[i + 1] - sx1, ys[j + 1] - sy1];
      if (rv) {
        // skip blocks the river runs through
        let wet = false;
        for (let q = 0; q <= 6 && !wet; q++) {
          const u = rv.vert ? b[1] + ((b[3] - b[1]) * q) / 6 : b[0] + ((b[2] - b[0]) * q) / 6,
            c = rvY(u),
            lo = rv.vert ? b[0] : b[1],
            hi = rv.vert ? b[2] : b[3];
          if (c + RW + 0.008 > lo && c - RW - 0.008 < hi) wet = true;
        }
        if (wet) continue;
      }
      const park = chance(0.1),
        sub = [];
      if (!park) {
        const r = rr(0, 1),
          gx = 0.004;
        if (r < 0.3) sub.push(b);
        else if (r < 0.75) {
          const v = chance(0.5),
            m = rr(0.35, 0.65);
          if (v) {
            const xm = b[0] + (b[2] - b[0]) * m;
            sub.push([b[0], b[1], xm - gx / 2, b[3]], [xm + gx / 2, b[1], b[2], b[3]]);
          } else {
            const ym = b[1] + (b[3] - b[1]) * m;
            sub.push([b[0], b[1], b[2], ym - gx / 2], [b[0], ym + gx / 2, b[2], b[3]]);
          }
        } else {
          const xm = (b[0] + b[2]) / 2,
            ym = (b[1] + b[3]) / 2;
          sub.push(
            [b[0], b[1], xm - gx / 2, ym - gx / 2],
            [xm + gx / 2, b[1], b[2], ym - gx / 2],
            [b[0], ym + gx / 2, xm - gx / 2, b[3]],
            [xm + gx / 2, ym + gx / 2, b[2], b[3]]
          );
        }
      }
      blocks.push({ i, j, b, park, sub, lit: rr(0, 1) });
    }
  // shelters into blocks (a second spot in a block when there are not enough)
  const dry = shuffle(blocks.filter(b => !b.park));
  sh.forEach((s, k) => {
    const bl = dry[k % Math.max(1, dry.length)] || { b: [0.4, 0.4, 0.6, 0.6], i: 4, j: 3 },
      [x0, y0, x1, y1] = bl.b,
      second = k >= dry.length;
    s.mx = x0 + (x1 - x0) * (second ? 0.72 : rr(0.3, 0.5));
    s.my = y0 + (y1 - y0) * (second ? 0.7 : rr(0.3, 0.5));
    s.bi = bl.i;
    s.bj = bl.j;
  });
  // sirens at street corners
  const sirens = Array.from({ length: ri(5, 7) }, () => ({ x: xs[ri(1, mc - 1)], y: ys[ri(1, mr - 1)], ph: ri(0, 7) }));
  // evacuation routes along the streets into some of the shelters (always the stragglers')
  const routeTo = s => {
    const i0 = clamp(s.bi + pick([-4, -3, 3, 4]), 0, mc),
      j0 = clamp(s.bj + pick([-3, -2, 2, 3]), 0, mr),
      i1 = s.mx < (xs[s.bi] + xs[s.bi + 1]) / 2 ? s.bi : s.bi + 1,
      pts = [
        [xs[i0], ys[j0]],
        [xs[i1], ys[j0]],
        [xs[i1], s.my],
        [s.mx, s.my],
      ];
    if (i0 === 0 || i0 === mc) pts[0] = [i0 ? 1.02 : -0.02, ys[j0]];
    return { s, pts };
  };
  const routes = [...strag, ...shuffle(sh.filter(s => !s.hold)).slice(0, ri(7, 10) - strag.length)].map(routeTo);
  const zones = Array.from({ length: ri(3, 4) }, (_, k) => ({
    x: rr(0.08, 0.7),
    y: (k + rr(0.2, 0.8)) / 4,
    n: ward + k,
  }));

  // ---- the state of a shelter at time lt ----
  function persons(s, lt) {
    const q = Math.floor((lt * 24 + s.ph) / s.per) * s.per - s.ph,
      tq = q * AF;
    let p;
    if (tq >= s.tc) p = s.pF;
    else {
      const u = clamp(tq / s.tc, 0, 1);
      p = Math.round(s.p0 + (s.pF - s.p0) * (1 - (1 - u) ** 1.15));
    }
    for (const [t, k] of s.arr) if (lt >= t) p += k;
    return p;
  }
  function gate(s, lt) {
    if (lt >= s.ts) return lt < s.ts + AF ? 'white' : 'sealed';
    if (s.hold && lt >= s.h0 && lt < s.h1) return 'hold';
    if (lt >= s.tc) return 'closing';
    return 'open';
  }
  // ---- end of the copied setup ----

  // the status: evacuating, sealing, a gate held, done
  function mode(lt) {
    const hs = strag.filter(s => lt >= s.h0 && lt < s.h1);
    if (lt >= tAll) return { m: 'fin', hs };
    if (hs.length) return { m: 'held', hs };
    if (lt >= T1 - CLOSE) return { m: 'seal', hs };
    return { m: 'evac', hs };
  }
  // the districts, one to a column of the board
  const dist = k => ward + k;

  /* ---------- layout ----------
     The board: three columns on a tall screen, four otherwise, each a spine with its plates down it, labelled to
     their left; the shelters in number order down each column. Under each column its district's box; a line joins
     the boxes and runs into the status slab. Beside the board (above it on a portrait screen) the title, the sealed
     count, the people, the clock and the key. */
  const lays = new Map();
  function geo(w, h, port) {
    const key = `${Math.round(w)}x${Math.round(h)}|${CEL()}|${fontKey()}`;
    if (lays.has(key)) return lays.get(key);
    const tall = port && h / w > 1.6,
      C = tall ? 3 : 4,
      R = Math.ceil(n / C),
      M = port ? 30 : 28;
    let ax0, ax1, top, slab, busY, pan, rules;
    if (!port) {
      const pw = clamp(w * 0.25, 340, 440);
      pan = { x: w - M - pw, w: pw };
      ax0 = M + 12;
      ax1 = pan.x - 34;
      top = 26;
      busY = h - M - 66;
      slab = [pan.x, busY - 72, pw, 138];
      rules = [M, ax1 + 14];
    } else {
      const tp = tall ? clamp(h * 0.15, 260, 330) : clamp(h * 0.22, 240, 300),
        shh = tall ? 176 : 136;
      pan = { x: M, w: w - 2 * M, h: tp };
      ax0 = M - 6;
      ax1 = w - M + 6;
      top = tp + 26;
      slab = [M + 40, h - M - shh, w - 2 * M - 80, shh];
      busY = slab[1] - 46;
      rules = [12, w - 12];
    }
    const sbh = port ? 68 : 58,
      sbY = busY - (port ? 36 : 26) - sbh,
      bot = sbY - 28,
      pitch = (bot - top) / R,
      ph = Math.min(pitch * 0.64, 70),
      cw = (ax1 - ax0) / C,
      pw = cw * 0.53,
      lr = cw * 0.4, // the labels' right edge, from the column's left
      fsL = Math.min(
        ph * 0.6,
        port ? 26 : 24,
        fit('SHELTER 00', z => FB(z, 900), lr - 6, 99, 0.86)
      ),
      fsP = Math.min(ph * 0.48, 22),
      cols = Array.from({ length: C }, (_, c) => {
        const x = ax0 + c * cw;
        return { x, px: x + cw * 0.43, lx: x + lr, sx: x + cw * 0.43 + pw / 2 };
      }),
      cells = sh.map((s, i) => {
        const c = Math.floor(i / R),
          r = i % R,
          col = cols[c];
        return { c, r, x: col.px, y: top + r * pitch + (pitch - ph) / 2, ly: top + r * pitch + pitch / 2 };
      }),
      bw = Math.min(cw - 24, Math.max(pw + 30, 150));
    const L = { C, R, M, top, pitch, ph, pw, cw, fsL, fsP, cols, cells, sbY, sbh, bw, busY, slab, pan, rules, port };
    L.colOf = cols.map((_, c) => sh.filter((_, i) => cells[i].c === c));
    lays.set(key, L);
    return L;
  }

  /* ---------- the board's still parts: the frame rules, the spines (green once their district is sealed), the
     labels, the line from the districts' boxes into the slab; one picture ---------- */
  const board = {};
  function still(w, h, L, done, fin) {
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}|${done}|${fin}`, () => {
      const O = A(OR()),
        G = A('g'),
        sw = L.port ? 7 : 6;
      pen(O, 3);
      X.beginPath();
      for (const x of L.rules) {
        X.moveTo(x, L.port ? L.pan.h : 0);
        X.lineTo(x, h);
      }
      X.stroke();
      L.cols.forEach((col, c) => {
        if (!L.colOf[c].length) return;
        const ok = done & (1 << c);
        // the spine, from the top (off the frame in landscape) into the district's box, and on down to the line
        FR(col.sx - sw / 2, L.port ? L.top - 22 : 0, sw, L.sbY - (L.port ? L.top - 22 : 0), ok ? G : O);
        FR(col.sx - sw / 2, L.sbY + L.sbh, sw, L.busY - L.sbY - L.sbh, ok || fin ? G : O);
        for (const s of L.colOf[c]) {
          const e = L.cells[s.no - 1];
          T('SHELTER ' + pad(s.no), col.lx, e.ly + L.fsL * 0.36, FB(L.fsL, 900), O, 'right', 'alphabetic', sq(0.86));
        }
      });
      // the line: along the boxes' feet, then into the slab (its side in landscape, its top in portrait)
      const xs = L.cols.filter((_, c) => L.colOf[c].length).map(c => c.sx),
        [sx, sy, sww] = L.slab,
        lc = fin ? G : O;
      if (!L.port) FR(xs[0] - sw / 2, L.busY - sw / 2, sx - xs[0] + sw / 2, sw, lc);
      else {
        FR(xs[0] - sw / 2, L.busY - sw / 2, xs[xs.length - 1] - xs[0] + sw, sw, lc);
        FR(sx + sww / 2 - sw / 2, L.busY, sw, sy - L.busY, lc);
      }
    });
  }

  // a word's cap height to fit a width (cached: nothing measured each frame)
  const fits = new Map(),
    fitH = (s, mw, mh, sx, ff = NF) => {
      const k = [s, Math.round(mw), Math.round(mh), sx, ff === NF, CEL(), fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, fit(s, ff, mw, mh, sx));
      return fits.get(k);
    },
    MF = z => FM(z, 900),
    wOf = (s, f, sx) => {
      const k = [s, f, sx, fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, MW(s, f) * sx);
      return fits.get(k);
    };

  // one shelter's plate
  function plate(s, e, L, lt) {
    const gt = gate(s, lt),
      { x, y } = e,
      { pw, ph, fsP } = L,
      f = FB(fsP, 900),
      mid = y + ph / 2 + fsP * 0.36;
    if (gt === 'white') return FR(x, y, pw, ph, A('w'));
    if (gt === 'sealed') {
      FR(x, y, pw, ph, A('g'));
      TI('SEALED', x + pw / 2, mid, f, '#000', 'center', 'alphabetic', sq(0.9));
      return;
    }
    if (gt === 'hold') {
      // held half-closed for stragglers: amber and outlined, swapping; HOLD and how many have come in since
      const on = flip(lt - s.h0, 5),
        k = s.arr.filter(([t]) => lt >= t).reduce((a, q) => a + q[1], 0),
        B = A('b');
      if (on) FR(x, y, pw, ph, B);
      else {
        FR(x, y, pw, ph, '#000');
        SR(x + 2, y + 2, pw - 4, ph - 4, B, 4);
      }
      T(k ? `HOLD +${k}` : 'HOLD', x + pw / 2, mid, f, on ? '#000' : B, 'center', 'alphabetic', sq(0.9));
      return;
    }
    // open: red, the occupancy stripe along its foot in tenths, the percentage
    const Rd = A('r'),
      occ = persons(s, lt) / s.cap,
      seg = Math.min(10, Math.floor(occ * 10 + 1e-6)),
      m = Math.max(4, ph * 0.12),
      sy = y + ph * 0.58,
      shh = ph * 0.42 - m,
      tw = pw - 2 * m;
    FR(x, y, pw, ph, Rd);
    SR(x + m + 1, sy + 1, tw - 2, shh - 2, '#000', 2);
    if (seg) FR(x + m, sy, (tw * seg) / 10, shh, '#000');
    T(`${Math.min(100, Math.round(occ * 100))}%`, x + m, y + ph * 0.5, FB(fsP * 0.92, 900), '#000');
    // the gate: a green slab across the plate from the left, six steps on twos (half-way for a held one, and on
    // from there once the stragglers are in)
    if (gt === 'closing') {
      const st = t0 => Math.min(6, Math.floor((lt - t0) * 12) + 1) / 6,
        fg = s.hold && lt >= s.h1 ? 0.5 + 0.5 * st(s.h1) : st(s.tc) * (s.hold ? 0.5 : 1);
      FR(x, y, pw * fg, ph, A('g'));
    }
  }

  // a district's box: its name, the count sealed, green once all are
  function distBox(c, col, L, lt) {
    const ss = L.colOf[c],
      k = ss.filter(s => lt >= s.ts + AF).length,
      ok = k === ss.length,
      O = A(OR()),
      x = col.sx - L.bw / 2,
      y = L.sbY,
      fs = L.sbh * 0.3,
      ink = ok ? '#000' : O;
    FR(x, y, L.bw, L.sbh, ok ? A('g') : '#000');
    if (!ok) SR(x + 2, y + 2, L.bw - 4, L.sbh - 4, O, 4);
    T(`DISTRICT ${pad(dist(c))}`, col.sx, y + L.sbh * 0.42, FB(fs, 900), ink, 'center', 'alphabetic', sq(0.86));
    T(
      ok ? `第${dist(c)}地区 SEALED` : `${pad(k)}/${pad(ss.length)} SEALED`,
      col.sx,
      y + L.sbh * 0.8,
      FB(fs * 0.9, 900),
      ink,
      'center',
      'alphabetic',
      sq(0.86)
    );
  }

  // the status slab at the end of the line
  function slab(L, lt, md) {
    const [x, y, sw, shh] = L.slab;
    let c,
      solid,
      jp,
      en,
      sub = '';
    if (md.m === 'fin') {
      c = A('g');
      solid = lt - tAll > 1.2 || flip(lt - tAll, 5);
      [jp, en, sub] = ['避難完了', 'ALL SEALED', `${num(P)} PERSONS`];
    } else if (md.m === 'held') {
      const s = md.hs[0],
        k = s.arr.filter(([t]) => lt >= t).reduce((a, q) => a + q[1], 0);
      c = A('b');
      solid = flip(lt - s.h0, 5);
      [jp, en, sub] = [
        '扉保持',
        `GATE ${md.hs.map(q => pad(q.no)).join('·')} HELD`,
        k ? `STRAGGLERS INBOUND +${k}` : 'STRAGGLERS INBOUND',
      ];
    } else if (md.m === 'seal') {
      c = A(OR());
      solid = true;
      [jp, en, sub] = ['閉鎖中', 'SEALING GATES', 'GATES CLOSING IN TURN'];
    } else {
      c = A(OR());
      solid = false;
      [jp, en, sub] = ['避難中', 'EVACUATING', 'SHELTERS OPEN // CITIZENS INBOUND'];
    }
    const ink = solid ? '#000' : c,
      p = shh * 0.13,
      jh = shh * 0.3,
      eh = Math.min(shh * 0.36, fitH(en, sw - 2 * p, 999, sq(0.66))),
      // the line beside the Japanese, fitted to the room left
      room = sw - 2 * p - wOf(jp, MF(jh), 1) - 24,
      fs = Math.min(
        20,
        shh * 0.13,
        fitH(sub, room, 999, sq(0.86), z => FB(z, 900))
      );
    FR(x, y, sw, shh, solid ? c : '#000');
    if (!solid) SR(x + 2.5, y + 2.5, sw - 5, shh - 5, c, 5);
    TI(jp, x + p, y + p + jh * 0.86, MF(jh), ink, 'left', 'alphabetic');
    if (fs >= 13) T(sub, x + sw - p, y + p + jh * 0.5, FB(fs, 900), ink, 'right', 'middle', sq(0.86));
    big(en, x + p, y + shh - p, eh, ink, 'left', sq(0.66));
  }

  // the key to the plates: a swatch and a word each
  function key(x, y, fs, port) {
    const items = [
        ['r', port ? 'OPEN' : 'OPEN 開放'],
        ['g', port ? 'SEALED' : 'SEALED 閉鎖'],
        ['b', port ? 'HOLD' : 'HOLD 保持'],
      ],
      sw = fs * 2.2,
      sp = port ? fs * 7.6 : 0;
    items.forEach(([k, s], i) => {
      const xx = x + (port ? i * sp : 0),
        yy = y + (port ? 0 : i * fs * 1.7);
      FR(xx, yy, sw, fs * 1.1, A(k));
      if (k === 'r') FR(xx + 3, yy + fs * 0.62, sw * 0.6, fs * 0.3, '#000');
      T(s, xx + sw + 10, yy + fs * 0.92, FB(fs, 900), A(OR()), 'left', 'alphabetic', sq(0.9));
    });
  }

  // beside the board (above it on a portrait screen): the title, the clock, the sealed count, the people, the key
  function panel(w, L, lt, sealed, people) {
    const O = A(OR()),
      { pan, port } = L,
      x = pan.x,
      t = clk0 + Math.floor(lt),
      clk = `T+${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`,
      cnt = `${pad(sealed)}/${pad(n)}`,
      fs = port ? 26 : 23;
    cap('SHELTER STATUS', `避難所   AREA ${area}   ${port ? clk : n + ' SHELTERS'}`, x, port ? 40 : 30, fs, OR());
    if (!port) {
      const cw = pan.w,
        ch = Math.min(150, fitH(cnt.replace(/\d/g, '0'), cw, 999, sq(0.74)));
      T('警報発令後  ELAPSED  ' + clk, x, 128, FB(18, 900), O, 'left', 'middle', sq(0.9));
      T('SEALED  閉鎖済', x, 178, FB(22, 900), O, 'left', 'middle', sq(0.9));
      big(cnt, x - 4, 204 + ch, ch, O, 'left', sq(0.74));
      T('UNDER SHELTER  収容人員', x, 250 + ch, FB(20, 900), O, 'left', 'middle', sq(0.9));
      big(num(people), x - 2, 276 + ch + 56, 56, O, 'left', sq(0.8));
      key(x, L.slab[1] - 30 - 18 * 4.5, 18, false);
    } else {
      // the title, the key and the people at the left; the sealed count giant at the right
      const cw = pan.w * 0.5,
        ch = Math.min(pan.h - 100, fitH(cnt.replace(/\d/g, '0'), cw, 999, sq(0.74))),
        cy = pan.h - 34,
        pz = Math.min(56, pan.h - 212);
      T('SEALED  閉鎖済', w - L.M, cy - ch - 26, FB(24, 900), O, 'right', 'middle', sq(0.9));
      big(cnt, w - L.M + 4, cy, ch, O, 'right', sq(0.74));
      key(x, 118, 17, true);
      T('UNDER SHELTER  収容人員', x, 168, FB(20, 900), O, 'left', 'middle', sq(0.9));
      big(num(people), x - 2, 186 + pz, pz, O, 'left', sq(0.8));
    }
  }

  return flickered({
    dur: tAll + 2.6,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('siren', lt >= 0.25, () => sfx('klaxon'));
      for (const s of sh) once('s' + s.no, lt >= s.ts, () => chatS('lock'));
      for (const s of strag) {
        once('h' + s.no, lt >= s.h0, () => sfx('radio'));
        s.arr.forEach(([t], i) => once(`a${s.no}.${i}`, lt >= t, () => chatS('blip', 2600)));
      }
      once('all', lt >= tAll, () => sfx('ok'));

      const { w, h, port } = stage(),
        L = geo(w, h, port),
        md = mode(lt);
      let sealed = 0,
        people = 0,
        done = 0;
      for (const s of sh) {
        if (lt >= s.ts) sealed++;
        people += persons(s, lt);
      }
      L.colOf.forEach((ss, c) => {
        if (ss.length && ss.every(s => lt >= s.ts + AF)) done |= 1 << c;
      });
      putBoard(still(w, h, L, done, md.m === 'fin'));
      sh.forEach((s, i) => plate(s, L.cells[i], L, lt));
      L.cols.forEach((col, c) => L.colOf[c].length && distBox(c, col, L, lt));
      slab(L, lt, md);
      panel(w, L, lt, sealed, people);
      X.restore();
    },
  });
});
