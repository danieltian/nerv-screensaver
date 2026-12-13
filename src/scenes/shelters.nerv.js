import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, n1, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, T, TI } from '../core/type.js';
import { FR, flickered, hexP, lbox, mbox } from '../core/draw.js';
import { pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  CLOSE = 12 * AF, // a gate's CLOSING run before it seals
  S3 = Math.sqrt(3);
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// the part of a flat-topped hexagon (centre cx, cy, radius r) below the height y0 (its lower part filled)
function hexBelow(cx, cy, r, y0) {
  const h = (r * S3) / 2,
    c = clamp(y0 - cy, -h, h),
    hw = r - Math.abs(c) / S3;
  X.beginPath();
  X.moveTo(cx - hw, cy + c);
  X.lineTo(cx + hw, cy + c);
  if (c < 0) X.lineTo(cx + r, cy);
  X.lineTo(cx + r / 2, cy + h);
  X.lineTo(cx - r / 2, cy + h);
  if (c < 0) X.lineTo(cx - r, cy);
  X.closePath();
}

/* Evacuation shelters, NERV version: the hex lattice (v1-S23 / v3-S02, stills 12250 / 12904): one hexagon per
   shelter, packed into one cluster with a hole or two, beside giant Mincho 避難 / 状況.
   - an open shelter is a green outline filling from the bottom in ten steps as its people come in (each on its own
     beat); its gate CLOSING swaps solid orange and outline on twos; SEALED is one white cel, then solid orange;
   - in about half the showings (?v=straggler|clean) one or two gates stop half-closed and HOLD for stragglers: the
     hexagon swaps solid red and outline at 2.5 a second with a red callout (its number, GATE HELD, the arrivals
     counting up), and seals last;
   - one count (SEALED n / N) with the people under shelter and the time since the declaration; the status word
     under it; at the end 避難 / 完了 on a mint plate, swapping for 1.2 s, then held: ALL SHELTERS SEALED.
   Same shelters, timing, variants and sounds as the original (shelters.js), whose setup is copied (the district
   map included, though it is not drawn) so both versions show the same run. The cell grid with its bars, the map,
   sirens and routes go. */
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

  /* The lattice: flat-topped cells on offset columns, the n nearest an ellipse's centre (a little jitter on the
     edge, an inner cell or two left out), numbered in reading order. Worked out once for each shape of screen. */
  const lat = {};
  function lattice(asp) {
    const key = asp.toFixed(2);
    if (lat[key]) return lat[key];
    const cand = [];
    for (let c = -9; c <= 9; c++)
      for (let r = -8; r <= 8; r++) {
        const x = c * 1.5,
          y = r * S3 + (c & 1 ? S3 / 2 : 0),
          d = Math.hypot(x / asp, y) + hash(c * 13.1 + r * 7.7 + 3) * 1.6;
        cand.push({ x, y, d, hole: hash(c * 5.3 + r * 11.9 + 1) < 0.06 && Math.hypot(x / asp, y) < 4 });
      }
    cand.sort((a, b) => a.d - b.d);
    const cells = [];
    for (const c of cand) {
      if (cells.length >= sh.length) break;
      if (!c.hole) cells.push(c);
    }
    cells.sort((a, b) => Math.round(a.y / (S3 / 2)) - Math.round(b.y / (S3 / 2)) || a.x - b.x);
    const x0 = Math.min(...cells.map(c => c.x)) - 1,
      x1 = Math.max(...cells.map(c => c.x)) + 1,
      y0 = Math.min(...cells.map(c => c.y)) - S3 / 2,
      y1 = Math.max(...cells.map(c => c.y)) + S3 / 2;
    return (lat[key] = { cells, x0, x1, y0, y1 });
  }

  // the corner's state: evacuating, sealing, a gate held, done
  function mode(lt) {
    const hs = strag.filter(s => lt >= s.h0 && lt < s.h1);
    if (lt >= tAll) return { m: 'fin', k: 'g', hs, w: ['ALL SHELTERS SEALED', '全扉閉鎖'] };
    if (hs.length)
      return {
        m: 'held',
        k: 'r',
        hs,
        w: [`GATE${hs.length > 1 ? 'S' : ''} No.${hs.map(s => pad(s.no)).join(', ')} HELD`, '扉保持'],
      };
    if (lt >= T1 - CLOSE) return { m: 'seal', k: 'a', hs, w: ['SEALING SHELTER GATES', '閉鎖作業中'] };
    return { m: 'evac', k: 'a', hs, w: ['EVACUATION IN PROGRESS', '避難誘導中'] };
  }

  function geo(w, h, port) {
    if (!port) {
      const lx = 460;
      return { port, M: 60, ks: 160, ky: 316, area: [lx, 40, w - 60 - lx, 690], co: 752, cnt: 560 };
    }
    const ks = clamp((h - 1000) * 0.2, 90, 170),
      top = 160 + ks * 1.25,
      ah = h - 580 - top;
    return { port, M: 50, ks, ky: 150 + ks, area: [50, top, w - 100, ah], co: top + ah + 22, cnt: h - 420 };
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
        g = geo(w, h, port),
        [ax, ay, aw, ah] = g.area,
        L = lattice(clamp(aw / ah, 0.8, 1.6) * 1.15),
        r = Math.min(aw / (L.x1 - L.x0), ah / (L.y1 - L.y0)),
        ox = ax + aw / 2 - ((L.x0 + L.x1) / 2) * r,
        oy = ay + ah / 2 - ((L.y0 + L.y1) / 2) * r,
        md = mode(lt),
        fin = md.m === 'fin';
      let sealed = 0,
        people = 0;
      const where = [];
      sh.forEach((s, i) => {
        const c = L.cells[i],
          cx = ox + c.x * r,
          cy = oy + c.y * r,
          rr_ = r - 3.5,
          gt = gate(s, lt),
          p = persons(s, lt),
          seg = Math.min(10, Math.floor((p / s.cap) * 10 + 1e-6)),
          hh = (rr_ * S3) / 2;
        where[i] = [cx, cy];
        people += p;
        if (gt === 'sealed' || gt === 'white') sealed++;
        let solid = false,
          k = 'g';
        if (gt === 'white') ((solid = true), (k = 'w'));
        else if (gt === 'sealed') ((solid = true), (k = 'a'));
        else if (gt === 'closing') ((solid = flip(lt, 12)), (k = 'a'));
        else if (gt === 'hold') ((solid = flip(lt - s.h0, 5)), (k = 'r'));
        const C = A(k);
        if (solid) {
          hexP(cx, cy, rr_);
          X.fillStyle = C;
          X.fill();
        } else {
          if (seg > 0) {
            hexBelow(cx, cy, rr_, cy + hh - (2 * hh * seg) / 10);
            X.fillStyle = A(k, 0.42);
            X.fill();
          }
          hexP(cx, cy, rr_);
          pen(C, 2.5);
          X.stroke();
        }
        T(pad(s.no), cx, cy + 1, FB(r * 0.5, 900), solid ? '#000' : C, 'center', 'middle', 0.85);
      });
      // the held gates' callouts, in the band under the lattice: the shelter, GATE HELD, the stragglers arrived
      md.hs.forEach((s, j) => {
        const [cx, cy] = where[sh.indexOf(s)],
          bx = clamp(cx - 80, ax, w - g.M - 400),
          by = g.co + j * 48,
          n = s.arr.filter(([t]) => lt >= t).reduce((a, q) => a + q[1], 0);
        pen(A('r'), 2.5);
        X.beginPath();
        X.moveTo(cx, cy + r * 0.5);
        X.lineTo(cx, by - 8 - (md.hs.length - 1 - j) * 6);
        X.lineTo(bx + 20, by - 8 - (md.hs.length - 1 - j) * 6);
        X.lineTo(bx + 20, by);
        X.stroke();
        lbox(`SHELTER ${pad(s.no, 3)}  GATE HELD   +${n}`, bx, by, 24, 'r', flip(lt - s.h0, 2.5), 'left');
      });

      // the title, the giant kanji (避難 / 状況, at the end 避難 / 完了 on a mint plate)
      const M = g.M;
      mbox(
        [
          ['EVACUATION', 1],
          ['SHELTER STATUS', 1],
        ],
        M,
        44,
        port ? 30 : 34,
        'a'
      );
      {
        const ks = g.ks,
          kc = fin ? A('g') : A('a'),
          inv = fin && (lt - tAll > 1.2 || flip(lt - tAll, 5)),
          two = fin ? ['避難', '完了'] : ['避難', '状況'],
          rows = port ? [two.join('')] : two,
          kw = ks * (port ? 4 : 2),
          kx = port ? (w - kw) / 2 : M;
        if (inv) FR(kx - 14, g.ky - ks * 1.02, kw + 28, ks * 1.12 * rows.length + 4, kc);
        rows.forEach((s, i) => TI(s, kx, g.ky + i * ks * 1.1, FM(ks, 900), inv ? '#000' : kc, 'left', 'alphabetic'));
      }
      // the count, the people under shelter, the status word, the clock
      const cx = M,
        cy = g.cnt;
      mbox(
        [
          ['SEALED', 0.7],
          [pad(sealed) + ' / ' + pad(sh.length), 1.6],
        ],
        cx,
        cy,
        36,
        fin ? 'g' : 'a'
      );
      T(`${num(people)} PERSONS UNDER SHELTER`, cx, cy + 150, FC(22, 700), A('a'), 'left', 'middle');
      const sk = md.k,
        on = md.m === 'held' ? flip(lt - md.hs[0].h0, 5) : fin ? lt - tAll > 1.2 || flip(lt - tAll, 5) : false;
      lbox(md.w[0], cx, cy + 180, port ? 28 : 26, sk, on || (fin && true), 'left');
      T(md.w[1], cx, cy + 250, FM(26), A(sk), 'left', 'middle');
      const sec = clk0 + Math.floor(lt);
      T(
        `DECLARED  T+ ${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}   AREA ${area}`,
        port ? cx : cx,
        port ? h - 40 : h - 34,
        FT(20),
        A('a', 0.85),
        'left',
        'middle'
      );
      X.restore();
    },
  });
});
