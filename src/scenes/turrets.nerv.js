import { X } from '../core/canvas.js';
import { TAU, chance, clamp, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T } from '../core/type.js';
import { FR, SR, flickered, stripes } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Weapon systems, NERV version: the rows of segmented bars (87242, MENTAL TOXICITY LEVEL: a giant red title with
   ELAPSED TIME beside it, a rule, then a row a subject, SUBJECT / 00 / FIRST.C at the left and a run of tall bars).
   One row a weapon building: BATTERY over its number in big figures and its type under, its ammunition as a run of
   tall bars (one a twelfth of its stock), the round count and a boxed lamp at the end: READY, FIRING (swapping
   white and orange on twos), RELOAD, OUT (red, the row hatched). Over the rows the scale: EMPTY, | LOW |, FULL.
   - STANDBY; the fire order cuts in (撃て / FIRE, a box swapping solid and outlined); four or five volleys go out,
     each a staggered ripple down the rows, a battery every 2–4 anime frames; a row's bars take a white cel on the
     volley's first shot and step down shot by shot, then reload;
   - the volley count, elapsed time, rounds fired and hits in the header; ends on a giant card, CEASE FIRE /
     撃ち方止め or EFFECT: NONE / 目標に効果なし (?v=cease|none), swapping twice a second, then held.
   Same batteries, volleys, shots and sounds as the original (turrets.js). */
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
const LAMPS = [
  ['READY', 'g'],
  ['FIRING', 'a'],
  ['RELOAD', 'b'],
  ['OUT', 'r'],
];
const NP = 12;
// the cap height at which a giant word fits maxW (big() sets it 0.62 wide)
const fitH = (s, maxW, maxH) => Math.min(maxH, (maxW / (MW(s, FB(100, 900)) * 0.62)) * 72);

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

  /* ---------- layout ---------- */
  function geo(w, h, port) {
    const M = port ? 36 : 56,
      top = port ? 330 : 214,
      bot = h - (port ? 60 : 40),
      nc = port && (bot - top) / N >= 54 ? 1 : 2,
      nr = Math.ceil(N / nc),
      gp = 40,
      cw = (w - M * 2 - gp * (nc - 1)) / nc,
      rh = (bot - top) / nr;
    return { M, top, bot, nc, nr, cw, rh, gp };
  }
  // one battery's row: BATTERY / number / type, the bars, the count and the lamp
  function row(b, x, y, cw, rh, q) {
    const st = bstate(b, q),
      r = rounds(b, q),
      shot = b.shots.some(s => s.first && s.t === q),
      lw = Math.min(150, cw * 0.2),
      sw = Math.min(150, cw * 0.2),
      bx = x + lw,
      bw = cw - lw - sw - 20,
      L = A('r'),
      nz = Math.min(rh * 0.62, lw * 0.5),
      cy = y + rh / 2;
    T('BATTERY', x + 4, y + rh * 0.16, FB(Math.min(rh * 0.18, 16), 900), L, 'left', 'middle');
    T(b.no, x, y + rh * 0.2 + nz, FB(nz / 0.72, 900), st === 3 ? A('r', 0.5) : L, 'left', 'alphabetic', 0.9);
    T(b.tp.en, x + 4, y + rh * 0.9, FB(Math.min(rh * 0.16, 15), 900), L, 'left', 'middle');
    // the bars: one a twelfth of the stock; hatched red once it is out
    const p = bw / NP,
      bh = rh * 0.66,
      by = cy - bh / 2,
      n = Math.ceil((r / b.cap) * NP - 1e-6);
    if (st === 3) stripes(bx, by, bw, bh, A('r', 0.35), 9, 0);
    if (n > 0) {
      X.fillStyle = shot ? A('w') : st === 2 ? A('b') : n <= 2 ? A('r') : A('c');
      X.beginPath();
      for (let i = 0; i < n; i++) X.rect(bx + i * p + p * 0.18, by, p * 0.64, bh);
      X.fill();
    }
    if (n < NP) {
      pen(A('c', 0.3), 1.5);
      X.beginPath();
      for (let i = n; i < NP; i++) X.rect(bx + i * p + p * 0.18 + 0.75, by + 0.75, p * 0.64 - 1.5, bh - 1.5);
      X.stroke();
    }
    // the rounds and the lamp
    const sx = x + cw - sw,
      [s, k] = LAMPS[st],
      lc = st === 1 && q % 2 ? A('w') : A(k),
      fill = st !== 0,
      lh = Math.min(rh * 0.5, 40);
    T(
      (b.ty === 'GUN' ? pad(r, 3) : pad(r, 2)) + ' RDS',
      sx - 10,
      y + rh * 0.16,
      FB(Math.min(rh * 0.18, 16), 900),
      L,
      'right',
      'middle'
    );
    if (fill) FR(sx, cy - lh / 2, sw, lh, lc);
    else SR(sx + 1.5, cy - lh / 2 + 1.5, sw - 3, lh - 3, lc, 2.5);
    T(
      s,
      sx + sw / 2,
      cy + 1,
      FB(Math.min(lh * 0.62, sw / 3.6 / 0.72) / 1, 900),
      fill ? '#000' : lc,
      'center',
      'middle',
      0.8
    );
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
        g = geo(w, h, port),
        L = A('r'),
        fired = shots.reduce((a, s) => a + (s.t <= q ? s.b.tp.per : 0), 0),
        hits = shots.reduce((a, s) => a + (s.hit && s.tImp <= q ? 1 : 0), 0),
        vi = vols.filter(v => q >= v.tv).length,
        f = q * 2,
        clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
      // the header: the giant title, the elapsed time and totals beside it, the order's box, a rule under
      const tx = g.M,
        th = port ? 70 : fitH('WEAPON SYSTEMS', w * 0.34, 74);
      big('WEAPON SYSTEMS', tx, port ? 110 : 112, th, L, 'left');
      const rx = port ? tx : tx + MW('WEAPON SYSTEMS', FB(th / 0.72, 900)) * 0.62 + 34,
        ry = port ? 150 : 64,
        lf = port ? 26 : w < 1500 ? 22 : 26;
      T(
        '兵装ビル 稼働状況   SECTOR ' + sector,
        port ? tx : rx,
        port ? 150 : 132,
        FM(lf * 0.8, 900),
        L,
        'left',
        'middle'
      );
      T('ELAPSED TIME : ' + clk, port ? tx : rx, port ? 194 : ry, FB(lf, 900), L, 'left', 'middle', 0.86);
      T(
        `ROUNDS FIRED : ${pad(fired, 5)}   HITS : ${pad(hits, 3)}`,
        port ? tx : rx,
        port ? 232 : ry + 36,
        FB(lf, 900),
        L,
        'left',
        'middle',
        0.86
      );
      // the fire control: the order or the volley, in a box at the right of the header
      {
        let e, j, kk, solid;
        if (q >= tEnd)
          [e, j, kk, solid] =
            endV === 'cease' ? ['CEASE FIRE', '撃ち方止め', 'g', true] : ['EFFECT: NONE', '効果なし', 'r', true];
        else if (q >= Q_CMD && q < Q_CMD + 14) [e, j, kk, solid] = ['FIRE', '撃て', 'a', hold(q - Q_CMD)];
        else if (q >= Q_CMD)
          [e, j, kk, solid] = [
            `VOLLEY ${pad(Math.max(1, vi))}/${pad(V)}`,
            `第${KN[Math.max(0, vi - 1)]}斉射`,
            'a',
            false,
          ];
        else [e, j, kk, solid] = ['STANDBY', '射撃準備', 'a', false];
        const bw = port ? 380 : w < 1500 ? 300 : 330,
          bh = port ? 110 : 120,
          bx = w - g.M - bw,
          by = port ? 160 : 28,
          c = solid ? '#000' : A(kk);
        if (solid) FR(bx, by, bw, bh, A(kk));
        SR(bx + 1.5, by + 1.5, bw - 3, bh - 3, A(kk), 3);
        T(j, bx + 18, by + bh * 0.28, FM(bh * 0.22, 900), c, 'left', 'middle');
        big(e, bx + 18, by + bh * 0.84, fitH(e, bw - 36, bh * 0.4), c, 'left');
      }
      pen(L, 3);
      X.beginPath();
      X.moveTo(g.M - 20, g.top - 52);
      X.lineTo(w - g.M + 20, g.top - 52);
      X.stroke();
      // the scale over each column's bars
      for (let c = 0; c < g.nc; c++) {
        const x = g.M + c * (g.cw + g.gp),
          lw = Math.min(150, g.cw * 0.2),
          sw = Math.min(150, g.cw * 0.2),
          bx = x + lw,
          bw = g.cw - lw - sw - 20,
          p = bw / NP,
          y = g.top - 18,
          fz = 17;
        pen(L, 2);
        X.beginPath();
        for (const i of [0, 2, NP]) {
          X.moveTo(bx + i * p + (i === NP ? -p * 0.18 : p * 0.18), y - 22);
          X.lineTo(bx + i * p + (i === NP ? -p * 0.18 : p * 0.18), y);
        }
        X.stroke();
        T('EMPTY', bx + p * 0.18 - 8, y - 11, FB(fz, 900), L, 'right', 'middle');
        T('| LOW |', bx + p * 2.18 + 6, y - 11, FB(fz, 900), L, 'left', 'middle');
        T('FULL', bx + bw - p * 0.18 - 6, y - 11, FB(fz, 900), L, 'right', 'middle');
      }
      bats.forEach((b, i) => {
        const c = Math.floor(i / g.nr),
          r = i % g.nr;
        row(b, g.M + c * (g.cw + g.gp), g.top + r * g.rh, g.cw, g.rh, q);
      });
      // the end: a giant card over the middle, swapping twice a second, then held
      if (q >= tEnd && (q - tEnd > 14 || hold(q - tEnd))) {
        const cease = endV === 'cease',
          k = cease ? 'g' : 'r',
          en = cease ? 'CEASE FIRE' : 'EFFECT: NONE',
          jp = cease ? '撃ち方止め' : '目標に効果なし',
          sub = cease ? 'ALL BATTERIES' : `DAMAGE EST. ${hits ? '0.0 %' : '---'}`,
          cw = Math.min(w - 100, 1100),
          ch = port ? 300 : 280,
          cx = w / 2,
          cy = (g.top + g.bot) / 2;
        FR(cx - cw / 2 - 12, cy - ch / 2 - 12, cw + 24, ch + 24, '#000');
        FR(cx - cw / 2, cy - ch / 2, cw, ch, A(k));
        T(jp, cx - cw / 2 + 36, cy - ch * 0.26, FM(ch * 0.17, 900), '#000', 'left', 'middle');
        T(sub, cx + cw / 2 - 36, cy - ch * 0.26, FB(ch * 0.09, 900), '#000', 'right', 'middle');
        big(en, cx, cy + ch * 0.38, fitH(en, cw - 80, ch * 0.5), '#000', 'center');
      }
      X.restore();
    },
  });
});
