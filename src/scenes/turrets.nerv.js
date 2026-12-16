import { X } from '../core/canvas.js';
import { TAU, chance, clamp, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, hexP, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Weapon systems, NERV version: the ANALYSIS PATTERN window (1166: an orange field, a great black ellipse cut in
   steps, a 3 × 3 set of outlined + crosshairs over it, a boxed title at the top, the STILL 1/10¹² sec box at the
   foot) with the A.T. field's orange hexes (12250).
   - the target is a red boxed mark in the ellipse (目標, its hits counted on its tag), edging in on held steps;
   - each round that strikes it lands as a white + burst, and a shard of A.T. field, two or three orange hexes,
     flashes where it struck (on, off, on); a miss is a smaller + out in the black;
   - down the right side (under the window on a tall screen) the battery board: the 12–20 weapon buildings as
     black plates in number order, each with its number, its type, its rounds left as a bar and a count; a firing
     battery's plate is yellow and takes a white cel on each shot, one reloading is outlined with RELOAD, one that
     has run dry red with OUT;
   - ROUNDS FIRED giant in black on the field; the order in the foot box: STANDBY, 撃て / FIRE (swapping solid and
     outlined), then the volley;
   - four or five volleys; the end is a slab across the ellipse, CEASE FIRE / 撃ち方止め in green or EFFECT: NONE /
     効果なし in red (?v=cease|none), swapping with the window twice a second, then held.
   Same random draws, timeline and sounds as the original (turrets.js). */

const QS = 12,
  Q_CMD = 11;
const hold = d => Math.floor(d / 3) % 2 === 0;
const KN = ['一', '二', '三', '四', '五', '六'];
const TYPES = {
  GUN: { en: 'AUTOCANNON', jp: '機関砲', per: 10, shots: [5, 7], si: 1, rl: [5, 7], fly: 4, stock: [30, 60] },
  MSL: { en: 'MISSILE', jp: 'ミサイル', per: 1, shots: [2, 4], si: 2, rl: [18, 25], fly: 12, stock: [5, 12] },
  HOW: { en: 'HOWITZER', jp: '榴弾砲', per: 1, shots: [2, 3], si: 3, rl: [11, 14], fly: 9, stock: [12, 24] },
  VLS: { en: 'VLS CELLS', jp: '垂直発射', per: 1, shots: [4, 4], si: 2, rl: [0, 0], fly: 14, stock: [6, 14] },
};
// the giant face at cap height h; a squeeze for it (Rebuild's face is condensed already)
const NF = h => FB(h / 0.72, 900),
  sq = x => (CEL() ? x : Math.min(1, x / 0.62));
// a crosshair as the still draws it: each arm a thin outlined bar
function cross(x, y, r, t, c, lw) {
  pen(c, lw);
  X.strokeRect(x - r, y - t / 2, r * 2, t);
  X.strokeRect(x - t / 2, y - r, t, r * 2);
}
// a fat + (a burst)
function plus(x, y, r, t, c) {
  FR(x - r, y - t / 2, r * 2, t, c);
  FR(x - t / 2, y - r, t, r * 2, c);
}

EVN('turrets', { tv: 1.3, eoe: 1.3, rb: 1.1 }, 'battle', () => {
  /* ---------- the original's setup, draw for draw ---------- */
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    endV = pin === 'cease' || pin === 'none' ? pin : chance(0.5) ? 'cease' : 'none',
    sector = pad(ri(1, 9)),
    N = pick([12, 16, 16, 20]),
    nos = shuffle(Array.from({ length: 48 }, (_, i) => i + 1))
      .slice(0, N)
      .sort((a, b) => a - b),
    sd = rr(0, 60);
  const C = [0.5, 0.52],
    ang0 = rr(0, TAU),
    bats = nos.map((no, i) => {
      const ty = pick(['GUN', 'GUN', 'MSL', 'MSL', 'HOW', 'VLS']),
        tp = TYPES[ty],
        a = ang0 + (i / N) * TAU + rr(-0.12, 0.12),
        r = rr(0.17, 0.36);
      return {
        no: pad(no),
        ty,
        tp,
        r0: ri(...tp.stock) * tp.per,
        mp: [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r],
        ev: [],
        tOut: Infinity,
        shots: [],
      };
    });
  if (chance(0.35)) {
    const b = pick(bats);
    b.r0 = 0;
    b.tOut = -1;
  }
  bats.forEach(b => (b.cap = Math.max(b.r0, b.tp.stock[1] * b.tp.per)));
  const phi = rr(0, TAU),
    tSpd = rr(0.011, 0.015);
  const V = ri(4, 5),
    gap = ri(17, 21),
    vols = [],
    shots = [];
  bats.forEach(b => {
    b.left = b.r0;
    b.busy = 0;
  });
  for (let v = 0; v < V; v++) {
    const tv = Q_CMD + 3 + v * gap,
      mode = v === 0 ? 'ripple' : pick(['ripple', 'reverse', 'random', 'type']),
      st = pick([1, 1, 2]);
    let cand = bats.filter(b => b.left > 0 && b.busy <= tv && (v === 0 || chance(0.82)));
    if (mode === 'reverse') cand.reverse();
    else if (mode === 'random') cand = shuffle(cand);
    else if (mode === 'type') cand.sort((a, b) => a.ty.localeCompare(b.ty));
    let tl = tv;
    cand.forEach((b, j) => {
      const t0 = tv + j * st,
        ns = ri(...b.tp.shots),
        e = { t0, shots: [] };
      for (let s = 0; s < ns && b.left >= b.tp.per; s++) {
        const ts = t0 + s * b.tp.si;
        b.left -= b.tp.per;
        const hit = chance(0.84),
          sh = {
            b,
            t: ts,
            first: s === 0,
            left: b.left,
            hit,
            tImp: ts + Math.round(b.tp.fly * rr(0.9, 1.15)),
            cv: rr(-0.25, 0.25),
            mo: [rr(-1, 1), rr(-1, 1)],
          };
        e.shots.push(sh);
        b.shots.push(sh);
        shots.push(sh);
      }
      if (!e.shots.length) return;
      e.t1 = e.shots[e.shots.length - 1].t + 2;
      e.r1 = e.t1 + (b.left > 0 ? ri(...b.tp.rl) : 0);
      if (b.left <= 0) b.tOut = e.t1;
      b.busy = e.r1;
      b.ev.push(e);
      tl = Math.max(tl, e.t1);
    });
    vols.push({ tv, t1: tl, n: cand.length, mode });
  }
  const tLast = Math.max(...shots.map(s => s.tImp), Q_CMD + 24),
    tEnd = tLast + 6,
    DUR = tEnd / QS + 2.6;
  shots.sort((a, b) => a.t - b.t);
  // the original's map (lake, river, its bend), not drawn here: its draws, so both versions show the same run
  const mapDraws = [
    rr(0.38, 0.62),
    rr(0.38, 0.62),
    ...Array.from({ length: 9 }, () => rr(-0.06, 0.06)),
    rr(-0.5, 0.5),
    rr(0.12, 0.2) * (chance(0.5) ? 1 : -1),
  ];

  const bstate = (b, t) => {
    if (t >= b.tOut) return 3;
    for (const e of b.ev) {
      if (t >= e.t0 && t < e.t1) return 1;
      if (t >= e.t1 && t < e.r1) return 2;
    }
    return 0;
  };
  const rounds = (b, t) => {
    let r = b.r0;
    for (const s of b.shots) if (s.t <= t) r = s.left;
    return r;
  };
  // the target in the window, as a fraction of the ellipse's radii: coming in from the edge along the original's
  // heading, a held step every half second
  const tgt = q => {
    const u = Math.min(0.3, (Math.floor(Math.max(0, q) / 6) * 6 * tSpd) / QS) / 0.3,
      r = 0.34 - 0.22 * u;
    return [Math.cos(phi) * r * 1.1, Math.sin(phi) * r];
  };

  /* ---------- layout ----------
     The window (the ellipse) fills the left of a wide screen with the battery board down the right and the giant
     count under it; on a tall screen the window is at the top, the count under it, the board below. */
  const lays = new Map();
  function geo(w, h, port) {
    const key = `${Math.round(w)}x${Math.round(h)}`;
    if (lays.has(key)) return lays.get(key);
    const M = port ? 30 : 26;
    let E_, bx, by, bwid, bhgt, bc, cnt, title, foot;
    if (!port) {
      const bw = clamp(w * 0.24, 360, 460);
      bx = w - M - bw;
      bwid = bw;
      by = M;
      bc = 2;
      cnt = { x: w - M, y: h - M - 8, w: bw, h: 118, al: 'right' };
      bhgt = cnt.y - cnt.h - 70 - by;
      const ew = bx - 2 * M - 10;
      E_ = { cx: M + ew / 2, cy: h * 0.505, rx: ew / 2, ry: Math.min(h * 0.37, ew * 0.33) };
      title = [M, M];
      foot = [M, h - M - 36];
    } else {
      const tall = h / w > 1.6;
      E_ = { cx: w / 2, cy: tall ? 500 : 380, rx: w / 2 - 20, ry: tall ? 330 : 220 };
      title = [M, M];
      const cy0 = E_.cy + E_.ry + 70;
      foot = [M, cy0];
      cnt = { x: w - M, y: cy0 + (tall ? 150 : 120), w: w * 0.58, h: tall ? 120 : 100, al: 'right' };
      bx = M;
      bwid = w - 2 * M;
      by = cnt.y + (tall ? 60 : 44);
      bhgt = h - M - by;
      bc = N <= 12 || tall ? 3 : 4;
    }
    const br = Math.ceil(N / bc),
      g = port ? 14 : 12,
      pw = (bwid - (bc - 1) * g) / bc,
      pitch = (bhgt + g) / br,
      ph = Math.min(pitch - g, port ? 130 : 88),
      B = bats.map((_, i) => {
        const c = Math.floor(i / br),
          r = i % br;
        return [bx + c * (pw + g), by + r * pitch, pw, ph];
      });
    const L = { M, E: E_, B, pw, ph, cnt, title, foot, port, bx, by, bwid };
    lays.set(key, L);
    return L;
  }

  /* ---------- the window's still parts: the orange field, the ellipse cut in steps, the crosshairs; one picture */
  const board = {};
  function still(w, h, L) {
    return boardLayer(board, w, h, `${w}x${h}|${E.id}|${fontKey()}`, () => {
      const { cx, cy, rx, ry } = L.E,
        st = 12;
      FR(0, 0, w, h, A('a'));
      // the ellipse in steps of 12 units, as the still's is cut on the monitor's coarse raster
      X.fillStyle = '#000';
      X.beginPath();
      for (let y = Math.ceil((cy - ry) / st) * st; y < cy + ry; y += st) {
        const v = (y + st / 2 - cy) / ry;
        if (Math.abs(v) >= 1) continue;
        const half = Math.round((rx * Math.sqrt(1 - v * v)) / st) * st;
        X.rect(cx - half, y, half * 2, st + 0.5);
      }
      X.fill();
      // a ring of range ticks just inside the rim, and a fine centre line each way
      pen(A('a', 0.45), 2);
      X.beginPath();
      for (let k = 0; k < 72; k++) {
        const a = (k / 72) * TAU,
          l = k % 6 ? 0.04 : 0.08;
        X.moveTo(cx + Math.cos(a) * rx * 0.9, cy + Math.sin(a) * ry * 0.9);
        X.lineTo(cx + Math.cos(a) * rx * (0.9 - l), cy + Math.sin(a) * ry * (0.9 - l));
      }
      X.moveTo(cx - rx * 0.86, cy);
      X.lineTo(cx + rx * 0.86, cy);
      X.moveTo(cx, cy - ry * 0.86);
      X.lineTo(cx, cy + ry * 0.86);
      X.stroke();
      // the 3 × 3 crosshairs
      const cr = Math.min(rx, ry) * (L.port ? 0.2 : 0.18),
        ct = cr * 0.15;
      for (const fx of [-0.82, 0, 0.82])
        for (const fy of [-0.78, 0, 0.78]) cross(cx + fx * rx, cy + fy * ry, cr, ct, A('b'), 3);
    });
  }

  // a word's cap height to fit maxW, a word's width (cached, so nothing is measured each frame)
  const fits = new Map(),
    fitH = (s, mw, mh, sx, ff = NF) => {
      const k = [s, Math.round(mw), Math.round(mh), sx, ff === NF, CEL(), fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, fit(s, ff, mw, mh, sx));
      return fits.get(k);
    },
    MF = z => FM(z, 900),
    wOf = (s, f) => {
      const k = [s, f, fontKey()].join('|');
      if (!fits.has(k)) fits.set(k, MW(s, f));
      return fits.get(k);
    };

  // the target's centre and half size
  function tpos(L, q) {
    const { cx, cy, rx, ry } = L.E,
      [fx, fy] = tgt(q);
    return [cx + fx * rx, cy + fy * ry, Math.min(rx, ry) * 0.3, fx];
  }
  // the target: a red boxed mark, its tag with the hits
  function target(L, [x, y, s, fx], hits) {
    const Rd = A('r');
    SR(x - s, y - s, s * 2, s * 2, Rd, 6);
    // corner ticks outside the box and a + at its centre
    pen(Rd, 4);
    X.beginPath();
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      X.moveTo(x + dx * (s + 10), y + dy * (s - 18));
      X.lineTo(x + dx * (s + 10), y + dy * (s + 10));
      X.lineTo(x + dx * (s - 18), y + dy * (s + 10));
    }
    X.stroke();
    plus(x, y, s * 0.3, 5, Rd);
    const fs = L.port ? 24 : 22,
      right = fx < 0.25,
      tx = right ? x + s + 26 : x - s - 26;
    lbox('目標 TARGET', tx, y - s - 4, fs, 'r', true, right ? 'left' : 'right');
    lbox(`HITS ${pad(hits, 3)}`, tx, y - s + fs * 1.45 + 2, fs, 'r', false, right ? 'left' : 'right', '#000');
  }

  // the strikes: a shard of A.T. field (one to three hexes of its lattice) flashing where each round lands, on,
  // off, on (pass 0, under the target's box), and a white + there (pass 1, over it); a miss a smaller + in the black
  function strikes(L, q, [tx, ty, ts], pass) {
    const { cx, cy, rx, ry } = L.E,
      hr = Math.min(rx, ry) * 0.062,
      Wt = A('w');
    if (!pass) {
      X.fillStyle = A('a');
      pen('#000', 4);
      X.lineJoin = 'miter';
    }
    shots.forEach((s, i) => {
      const d = q - s.tImp;
      if (d < 0 || d > 2) return;
      if (s.hit) {
        const x = tx + s.mo[0] * ts * 1.05,
          y = ty + s.mo[1] * ts * 1.05;
        if (pass) return plus(x, y, hr * 0.95, Math.max(5, hr * 0.22), Wt);
        if (d === 1) return;
        // the hex at the strike and its neighbours on the side away from the target (a flat-topped hex's
        // neighbours lie at 30° + k·60°)
        const out = Math.atan2(y - ty, x - tx),
          k0 = Math.round((out - Math.PI / 6) / (Math.PI / 3)),
          k = s.b.ty === 'GUN' ? 1 : 2 + Math.floor(hash(i * 3.1 + 0.7) * 1.99),
          dd = hr * Math.sqrt(3) * 1.06;
        for (let j = 0; j < k; j++) {
          const a = Math.PI / 6 + (k0 + (j === 2 ? 1 : 0)) * (Math.PI / 3),
            o = j ? dd : 0;
          hexP(x + Math.cos(a) * o, y + Math.sin(a) * o, hr);
          X.fill();
          X.stroke();
        }
      } else if (pass && d !== 1) {
        const a = phi + s.mo[0] * 2.2,
          r = 0.45 + Math.abs(s.mo[1]) * 0.3;
        plus(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, hr * 0.6, Math.max(4, hr * 0.15), Wt);
      }
    });
  }

  // the battery board: a plate per weapon building: its number, its rounds left (or its state), the rounds as a bar
  function plates(L, q) {
    const { pw, ph } = L,
      O = A('a'),
      Y = A('b'),
      Rd = A('r'),
      p = clamp(pw * 0.05, 7, 12),
      nh = Math.min(ph * 0.42, pw * 0.2),
      fs = clamp(Math.min(ph * 0.36, pw * 0.115), 14, 30),
      bh = ph * 0.17;
    bats.forEach((b, i) => {
      const [x, y] = L.B[i],
        st = bstate(b, q),
        shot = b.shots.some(s => s.t === q),
        left = rounds(b, q),
        fill = st === 1 ? (shot ? A('w') : Y) : st === 3 ? Rd : '#000',
        ink = st === 1 || st === 3 ? '#000' : st === 2 ? Y : O,
        nb = y + p + nh;
      FR(x, y, pw, ph, fill);
      if (st === 2) SR(x + 2, y + 2, pw - 4, ph - 4, Y, 4);
      TI(b.no, x + p, nb, NF(nh), ink, 'left', 'alphabetic', sq(0.8));
      T(
        st === 1 ? 'FIRING' : st === 2 ? 'RELOAD' : st === 3 ? 'OUT' : `${left} RDS`,
        x + pw - p,
        nb,
        FB(fs, 900),
        ink,
        'right',
        'alphabetic',
        sq(0.84)
      );
      // the rounds left as a bar in tenths
      const ty = y + ph - p - bh,
        tw = pw - 2 * p,
        f = Math.ceil((left / b.cap) * 10 - 1e-6) / 10;
      SR(x + p + 1, ty + 1, tw - 2, bh - 2, ink, 2);
      if (f > 0) FR(x + p, ty, tw * f, bh, ink);
    });
  }

  // the order in the foot box: STANDBY, FIRE swapping, the volley
  function order(L, q, vi) {
    let s, solid;
    if (q >= Q_CMD && q < Q_CMD + 14) [s, solid] = ['撃て   FIRE', hold(q - Q_CMD)];
    else if (q >= Q_CMD)
      [s, solid] = [`第${KN[Math.max(0, vi - 1)]}斉射   VOLLEY ${pad(Math.max(1, vi))}/${pad(V)}`, false];
    else [s, solid] = ['射撃準備   STANDBY', false];
    const [x, y] = L.foot;
    lbox(s, x, y, L.port ? 28 : 26, 'b', solid, 'left', '#000');
  }

  // the end: a slab across the ellipse
  function slab(L) {
    const { cx, cy, rx, ry } = L.E,
      cease = endV === 'cease',
      c = A(cease ? 'g' : 'r'),
      en = cease ? 'CEASE FIRE' : 'EFFECT: NONE',
      jp = cease ? '撃ち方止め' : '効果なし',
      sw = rx * 2 * 0.94,
      shh = Math.min(ry * 0.9, 300),
      x = cx - sw / 2,
      y = cy - shh / 2,
      jh = shh * 0.24,
      eh = Math.min(shh * 0.42, fitH(en, sw - 80, 999, sq(0.7)));
    FR(x, y, sw, shh, c);
    TI(jp, cx, y + shh * 0.1 + jh, MF(jh), '#000', 'center', 'alphabetic');
    big(en, cx, y + shh * 0.86, eh, '#000', 'center', sq(0.7));
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      const q = Math.floor(lt * QS + 1e-6);
      once('in', true, () => sfx('stat'));
      once('cmd', q >= Q_CMD, () => sfx('alarm'));
      vols.forEach((v, i) => once('v' + i, q >= v.tv, () => (i ? chatS('chatter') : sfx('fire'))));
      for (const s of shots) {
        if (s.t > q) break;
        once('s' + s.t + '/' + s.b.no, true, () => chatS('relay'));
      }
      for (const b of bats) once('o' + b.no, q >= b.tOut && b.tOut > 0, () => chatS('tick'));
      once('end', q >= tEnd, () => sfx(endV === 'none' ? 'ng' : 'ok'));

      const { w, h, port } = stage(),
        L = geo(w, h, port),
        fired = shots.reduce((a, s) => a + (s.t <= q ? s.b.tp.per : 0), 0),
        hits = shots.reduce((a, s) => a + (s.hit && s.tImp <= q ? 1 : 0), 0),
        vi = vols.filter(v => q >= v.tv).length;
      putBoard(still(w, h, L));
      // the title on the window's top edge
      {
        const s = `ANALYSIS PATTERN ▪ 兵装ビル SECTOR ${sector} ▪ ${N} BATTERIES`,
          room = (port ? w - L.M : L.bx - 24) - L.title[0];
        lbox(
          s,
          L.title[0],
          L.title[1],
          Math.min(port ? 24 : 26, room / (wOf(s, FM(100, 900)) / 100 + 0.9)),
          'b',
          false,
          'left',
          '#000'
        );
      }
      // the window: the target, the strikes; at the end the slab across it, swapping twice a second, then held
      if (q >= tEnd && (q - tEnd > 14 || hold(q - tEnd))) slab(L);
      else {
        const tp = tpos(L, q);
        strikes(L, q, tp, 0);
        target(L, tp, hits);
        strikes(L, q, tp, 1);
      }
      order(L, q, vi);
      plates(L, q);
      // ROUNDS FIRED, giant, black on the field
      const { cnt } = L,
        s = pad(fired, 5),
        ch = Math.min(cnt.h, fitH('00000', cnt.w, 999, sq(0.74)));
      T(
        'ROUNDS FIRED  発射弾数',
        cnt.x,
        cnt.y - ch - 18,
        FB(port ? 24 : 22, 900),
        '#000',
        cnt.al,
        'alphabetic',
        sq(0.9)
      );
      big(s, cnt.x + 4, cnt.y, ch, '#000', cnt.al, sq(0.74));
      X.restore();
    },
  });
});
