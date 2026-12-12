import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, pick, ri, rr, shuffle } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit, fontKey } from '../core/type.js';
import { FR, L, SR, chevrons, flickered, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 900, sx = 1) =>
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
  qa = t => Math.round(t * 24) * AF; // a time on the anime-frame grid

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped), so
   the board fills 16:9, 4:3 and portrait windows instead of letterboxing one layout. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 0.95,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1100, 1800) : 900,
    s = Math.min(W / dw, H / dh);
  X.save();
  X.translate((W - dw * s) / 2, (H - dh * s) / 2);
  X.scale(s, s);
  return [dw, dh, port];
}
// an offscreen canvas the size of the drawing target, drawn into with X, W and H pointing at it
function onLayer(o, fn) {
  const c = X.canvas;
  if (!o.c) o.c = document.createElement('canvas');
  if (o.c.width !== c.width || o.c.height !== c.height) {
    o.c.width = c.width;
    o.c.height = c.height;
  }
  const g = o.c.getContext('2d'),
    back = retarget(g, W, H);
  try {
    g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    fn();
  } finally {
    back();
  }
}

// the outside lines (invented): English name, Japanese tag
const POOL = [
  ['UN PACIFIC CMD', '国連軍'],
  ['JSSDF CENTRAL', '戦自'],
  ['TOKYO-3 CITY HALL', '市役所'],
  ['MAGI-2 MATSUSHIRO', '松代'],
  ['CABINET OFFICE', '内閣府'],
  ['DEFENSE AGENCY', '防衛庁'],
  ['CIVIL DEFENSE', '民間防衛'],
  ['FIRE DEPT. HQ', '消防本部'],
  ['PREFECTURE POLICE', '県警'],
  ['POWER GRID CTRL', '電力'],
  ['RAIL TRAFFIC CTRL', '鉄道'],
  ['MET. AGENCY', '気象庁'],
  ['NERV-2 BRANCH', '第２支部'],
  ['SATELLITE UPLINK', '衛星回線'],
  ['OUTPOST No.7', '第７哨所'],
  ['HAKONE RELAY', '箱根中継'],
  ['MED. CENTER', '医療センター'],
  ['SHELTER NETWORK', '避難所網'],
];
const MEDIA = ['FIB', 'FIB', 'SAT', 'MW', 'MW', 'CBL', 'SAT', 'CBL'];

/* External communications (通信回線). Not in the reference videos: an original switchboard in the monitors'
   vocabulary. The outside lines (UN, JSSDF, city hall, MAGI-2 …), each with its signal bars, an encryption-key lamp
   and its state; beside them the crossbar matrix patching each line onto one of eight trunks; under them a signal
   scope on the line that last changed and the line log; the title, the count and the phase run down a spine at the
   left edge (see geo()).
   The arc: the lines call and connect one by one (bars rising on twos, the key lamp blinking until the cipher locks,
   then green); interference hits a few of them (bars thrashing, routes jittering); one to three go LINE CUT in red
   (the status block swaps red ↔ black at 2.5 a second); then the switch hunts a free trunk for each (a cursor stepping
   along the row on twos) and re-patches it. In most showings every line comes back and the board ends on
   回線確保 / ALL LINES SECURE; in about one in four (?v=lost|secure pins it) the re-routing fails, the other lines
   drop one after another and it ends on 通信途絶 / COMMUNICATIONS LOST.
   Cost: one board layer holds the frames and labels (drawn once a size) and every changing part, each drawn into it
   again only when what it shows changes (at most once an anime frame); a frame is one copy of the board. */
EV('comms', { tv: 1.2, eoe: 1.4, rb: 1.0 }, 'tension', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    lost = pin === 'lost' || (pin !== 'secure' && chance(0.27)),
    n = pick([10, 11, 12, 12]),
    K = 8,
    sw = ri(1, 4),
    mode = pick(['A-7', 'B-2', 'K-11', 'S-4']),
    clk0 = ri(2, 50) * 60 + ri(0, 59),
    picks = shuffle(POOL).slice(0, n),
    LS = picks.map(([en, jp], i) => ({
      i,
      no: i + 1,
      en,
      jp,
      ch: `CH-${pad(ri(1, 64))}  ${rr(0.8, 9.9).toFixed(2)}GHz`,
      tgt: ri(3, 5),
      col: ri(0, K - 1),
    }));
  // connecting, in a random order, about 0.28 s apart
  shuffle(LS).forEach((L, k) => {
    L.tc = qa(0.45 + k * rr(0.24, 0.3));
    L.tCall = L.tc - ri(4, 7) * AF;
    L.tk = L.tc + ri(7, 11) * AF; // the cipher locks: SECURE
  });
  const tI0 = qa(Math.max(...LS.map(L => L.tk)) + rr(0.35, 0.5)), // interference
    noisy = shuffle(LS).slice(0, ri(4, 5)),
    cut = noisy.slice(0, lost ? ri(2, 3) : ri(1, 3));
  noisy.forEach((L, j) => {
    L.tn0 = tI0 + j * 2 * AF;
    L.tn1 = qa(tI0 + 1.5 + j * 3 * AF);
  });
  cut.forEach((L, j) => (L.tx = qa(tI0 + 0.6 + j * rr(0.22, 0.34))));
  const tX0 = Math.min(...cut.map(L => L.tx)),
    tR0 = qa(Math.max(...cut.map(L => L.tx)) + rr(0.9, 1.1)); // re-routing begins
  let tF = 0,
    tEnd;
  if (!lost) {
    cut.forEach((L, j) => {
      L.tr0 = qa(tR0 + j * 0.45);
      L.tr1 = qa(L.tr0 + rr(1.1, 1.4));
      L.col2 = (L.col + ri(1, K - 1)) % K;
      L.tk2 = L.tr1 + ri(7, 10) * AF;
    });
    tEnd = qa(Math.max(...cut.map(L => L.tk2)) + 0.3);
  } else {
    tF = qa(tR0 + rr(1.5, 1.8)); // every route search gives up
    cut.forEach((L, j) => {
      L.tr0 = qa(tR0 + j * 0.3);
      L.tr1 = tF;
    });
    // the rest drop one after another, each stuttering into noise first
    let t = tF + 0.35;
    shuffle(LS.filter(L => !cut.includes(L))).forEach(L => {
      L.td = qa(t);
      t += ri(3, 5) * AF;
    });
    tEnd = qa(t + 0.2);
  }

  // ---- the state of a line at time lt ----
  function ls(L, lt) {
    const af = Math.floor(lt * 24),
      a2 = Math.floor(af / 2),
      wob = hash(Math.floor(af / 6) * 1.7 + L.i * 9.1) < 0.22 ? 1 : 0,
      blink = flip(lt, 6) ? 'a' : 0,
      thrash = Math.floor(hash(a2 * 3.3 + L.i * 5.7) * 6);
    if (lt < L.tCall) return { st: 'IDLE', lvl: 0, lamp: 0, col: -1 };
    if (lt < L.tc) return { st: 'CALL', lvl: 0, lamp: 0, col: -1, ph: flip(lt, 6) };
    if (L.td != null && lt >= L.td - 6 * AF) {
      if (lt >= L.td) return { st: 'LOST', lvl: 0, lamp: 'r', col: -1, old: L.col, wh: lt < L.td + AF };
      return { st: 'NOISE', lvl: thrash, lamp: blink, col: L.col, kind: 'noise', ph: flip(lt, 12) };
    }
    if (L.tx != null && lt >= L.tx) {
      if (lt < L.tr0) return { st: 'CUT', lvl: 0, lamp: 'r', col: L.col, kind: 'cut', wh: lt < L.tx + AF };
      if (lt < L.tr1)
        return { st: 'REROUTE', lvl: 0, lamp: blink, col: -1, scan: (a2 + L.i * 3) % K, old: L.col, ph: flip(lt, 6) };
      if (lost) return { st: 'LOST', lvl: 0, lamp: 'r', col: -1, old: L.col, wh: lt < L.tr1 + AF };
      if (lt < L.tk2)
        return {
          st: 'SYNC',
          lvl: Math.min(L.tgt, Math.floor((lt - L.tr1) * 12) + 1),
          lamp: blink,
          col: L.col2,
          kind: 'sync',
        };
      return { st: 'SECURE', lvl: L.tgt - wob, lamp: 'g', col: L.col2, kind: 'ok' };
    }
    if (L.tn0 != null && lt >= L.tn0 && lt < L.tn1)
      return { st: 'NOISE', lvl: thrash, lamp: blink, col: L.col, kind: 'noise', ph: flip(lt, 12) };
    if (lt < L.tk)
      return {
        st: 'SYNC',
        lvl: Math.min(L.tgt, Math.floor((lt - L.tc) * 12) + 1),
        lamp: blink,
        col: L.col,
        kind: 'sync',
      };
    return { st: 'SECURE', lvl: L.tgt - wob, lamp: 'g', col: L.col, kind: 'ok' };
  }
  const SK = { IDLE: 'a', CALL: 'a', SYNC: 'a', SECURE: 'g', NOISE: 'b', CUT: 'r', REROUTE: 'a', LOST: 'r' };

  // ---- the log: every event, in time order ----
  const ev = [];
  for (const L of LS) ev.push({ t: L.tk, L, w: 'SECURE', k: 'g' });
  ev.push({ t: tI0, L: null, txt: 'INTERFERENCE // 2.4GHz BAND', w: 'NOISE', k: 'b' });
  for (const L of cut) {
    ev.push({ t: L.tx, L, w: 'LINE CUT', k: 'r' });
    ev.push({ t: L.tr0, L, w: 'REROUTE', k: 'a' });
    if (!lost) ev.push({ t: L.tk2, L, w: `SECURE T${L.col2 + 1}`, k: 'g' });
    else ev.push({ t: tF, L, w: 'NO ROUTE', k: 'r' });
  }
  if (lost) for (const L of LS) if (L.td != null) ev.push({ t: L.td, L, w: 'LOST', k: 'r' });
  ev.push({
    t: tEnd,
    L: null,
    txt: lost ? 'COMMUNICATIONS LOST' : 'ALL LINES SECURE',
    w: lost ? 'END' : 'OK',
    k: lost ? 'r' : 'g',
  });
  ev.sort((a, b) => a.t - b.t);
  const evAt = lt => {
    let k = 0;
    while (k < ev.length && ev[k].t <= lt) k++;
    return k;
  };
  const clk = t => {
    const s = clk0 + t;
    return `${pad(Math.floor(s / 60) % 60)}:${pad(Math.floor(s) % 60)}.${pad(Math.floor((s % 1) * 24))}`;
  };

  // ---- layout, in design units ----
  /* Layout (2026-12-11 redesign, "side spine"): a strip down the left edge carries the title (通信回線 stacked on a
     solid plate, COMMUNICATIONS turned to read upward beside it), the switch's particulars, the SECURE count with the
     clock and, at its foot, the status as a big block (the English a word a line over the Japanese; upright, the
     Japanese stacked down the block and the English turned beside it). The rest of the screen: the external lines and
     the patch matrix sharing their rows across the top, the signal monitor and the line-event log side by side under
     them. Upright, where the spine is long, a lamp per line fills it between the count and the status block. */
  function geo(dw, dh, port) {
    const M = 24,
      G = port ? 14 : 18,
      BH = 30,
      SW = port ? 144 : 214,
      y0 = 22,
      y1 = dh - 22,
      title = [M, y0, SW, port ? 300 : 332],
      sub = [M, title[1] + title[3] + 12, SW, port ? 118 : 80],
      cnt = [M, sub[1] + sub[3] + 12, SW, port ? 150 : 128],
      c1 = cnt[1] + cnt[3] + 14,
      lh = port ? Math.min(40, (y1 - c1 - 560) / (n + 1.2)) : 0,
      lamps = lh >= 26 ? [M, c1, SW, Math.round(lh * (n + 1.2))] : null,
      s1 = lamps ? lamps[1] + lamps[3] + 14 : c1,
      st = [M, s1, SW, y1 - s1],
      mx = M + SW + G,
      mw = dw - M - mx;
    let lines, mat, scope, log;
    if (!port) {
      const th = Math.round((y1 - y0 - G) * 0.62),
        lw = Math.round((mw - G) * 0.6),
        sw2 = Math.round((mw - G) * 0.44),
        by = y0 + th + G;
      lines = [mx, y0, lw, th];
      mat = [mx + lw + G, y0, mw - lw - G, th];
      scope = [mx, by, sw2, y1 - by];
      log = [mx + sw2 + G, by, mw - sw2 - G, y1 - by];
    } else {
      const th = Math.min(Math.round((y1 - y0) * 0.6), BH + 24 + 34 + n * 60),
        lw = Math.round((mw - G) * 0.6),
        by = y0 + th + G,
        bH = y1 - by;
      lines = [mx, y0, lw, th];
      mat = [mx + lw + G, y0, mw - G - lw, th];
      if (bH < 380) {
        const s2 = Math.round((mw - G) * 0.46);
        scope = [mx, by, s2, bH];
        log = [mx + s2 + G, by, mw - s2 - G, bH];
      } else {
        const s2 = Math.round((bH - G) * 0.42);
        scope = [mx, by, mw, s2];
        log = [mx, by + s2 + G, mw, bH - s2 - G];
      }
    }
    // the rows, shared by the lines panel and the matrix: under the bar and a column-head strip, over a footer
    const HS = 24,
      FS = 34,
      ry0 = lines[1] + BH + HS,
      ry1 = lines[1] + lines[3] - FS,
      rh = (ry1 - ry0) / n,
      rows = LS.map((_, i) => [lines[0], ry0 + i * rh, lines[2], rh]),
      [, , lw] = lines,
      // a row's parts, relative to its left edge
      nbw = Math.min(rh * 1.0, lw * 0.085),
      nx = nbw + 14,
      sx = lw * 0.52,
      sgw = lw * 0.13,
      lx = lw * 0.69,
      lsz = Math.min(rh * 0.46, lw * 0.05),
      stx = lw * 0.76,
      stw = lw * 0.24 - 8,
      longest = LS.reduce((a, L) => (L.en.length > a.length ? L.en : a), ''),
      // the matrix: columns right of a stub margin
      mx0 = mat[0] + Math.min(40, mat[2] * 0.12),
      cp = (mat[0] + mat[2] - 14 - mx0) / K;
    return {
      M,
      G,
      BH,
      HS,
      FS,
      sp: { title, sub, cnt, lamps, st },
      ps: port ? 1.25 : 1,
      lines,
      mat,
      scope,
      log,
      port,
      ry0,
      ry1,
      rh,
      rows,
      rg: { nbw, nx, sx, sgw, lx, lsz, stx, stw },
      nf: fB(longest, sx - nx - 12, Math.min(rh * 0.4, 21), 800, 0.9),
      jf: FM(Math.min(rh * 0.26, 14)),
      cf: FC(Math.min(rh * 0.24, 13), 600),
      sf: fB('REROUTE', stw * 0.84, rh * 0.38, 900, 0.9),
      mx0,
      cp,
      cx: k => mx0 + (k + 0.5) * cp,
      cy: i => ry0 + (i + 0.5) * rh,
    };
  }
  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline
  function bar(r, en, jp, BH, k = 'a') {
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.3, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, 0.7), 2);
  }

  /* ---------- the static board ---------- */
  function drawStatic(g, dw, dh) {
    FR(-dw, -dh, dw * 3, dh * 3, '#000');
    spineStatic(g);
    // the lines panel: column heads, each row's number and names, the rules between rows
    bar(g.lines, 'EXTERNAL LINES // LINE STATUS', '外部回線', g.BH);
    const [lx0, ly0] = g.lines,
      q = g.rg,
      hy0 = ly0 + g.BH + g.HS * 0.55,
      hf = FC(13, 700);
    T('LINE 回線', lx0 + q.nx, hy0, hf, A('a', 0.8), 'left', 'middle');
    T('SIGNAL 信号', lx0 + q.sx, hy0, hf, A('a', 0.8), 'left', 'middle');
    T('KEY 鍵', lx0 + q.lx, hy0, hf, A('a', 0.8), 'left', 'middle');
    T('STATE 状態', lx0 + q.stx, hy0, hf, A('a', 0.8), 'left', 'middle');
    X.strokeStyle = A('a', 0.3);
    X.lineWidth = 1;
    LS.forEach((Ln, i) => {
      const [x, y, w, h] = g.rows[i],
        nh = h - 10;
      FR(x + 6, y + 5, q.nbw, nh, A('a'));
      T(pad(Ln.no), x + 6 + q.nbw / 2, y + h * 0.53, fB('00', q.nbw * 0.8, nh * 0.62), '#000', 'center', 'middle');
      if (h >= 34) {
        T(Ln.en, x + q.nx, y + h * 0.4, g.nf, A('w', 0.92), 'left', 'middle', 0.9);
        TS(Ln.jp, x + q.nx, y + h * 0.78, g.jf, A('a', 0.85), 0.3, 'left', 'middle');
        T(Ln.ch, x + q.nx + MW(Ln.jp, g.jf) + 10, y + h * 0.78, g.cf, A('a', 0.6), 'left', 'middle');
      } else T(Ln.en, x + q.nx, y + h * 0.52, g.nf, A('w', 0.92), 'left', 'middle', 0.9);
      if (i) L(x + 4, y, x + w - 4, y);
    });
    // the matrix: trunk heads, media labels under the columns
    bar(g.mat, 'PATCH MATRIX // TRUNKS', '交換機', g.BH);
    const [mx, my] = g.mat,
      tf = FB(Math.min(14, g.cp * 0.36), 900);
    for (let k = 0; k < K; k++) {
      T('T' + (k + 1), g.cx(k), my + g.BH + g.HS * 0.55, tf, A('a'), 'center', 'middle');
      T(MEDIA[k], g.cx(k), g.ry1 + g.FS * 0.5, FC(Math.min(13, g.cp * 0.34), 700), A('a', 0.7), 'center', 'middle');
    }
    T('IN', mx + 8, my + g.BH + g.HS * 0.55, FC(12, 700), A('a', 0.7), 'left', 'middle');
    matGrid(g);
    // the scope and the log
    bar(g.scope, 'SIGNAL MONITOR', '信号監視', g.BH);
    bar(g.log, 'LINE EVENTS', '通信記録', g.BH);
  }
  // the spine's fixed parts: the title plate, the switch's particulars, the lamp column's bar
  function spineStatic(g) {
    const ac = A('a');
    {
      const [x, y, w, h] = g.sp.title,
        kw = Math.round(w * 0.54),
        j = '通信回線',
        ks = Math.min(kw * 0.78, ((h - 24) / 4) * 0.9);
      FR(x, y, kw, h, ac);
      [...j].forEach((c, i) =>
        TS(c, x + kw / 2, y + 12 + ((h - 24) * (i + 0.5)) / 4, FM(ks), '#000', 2, 'center', 'middle')
      );
      // COMMUNICATIONS turned to read upward, in the column beside the plate
      const e = 'COMMUNICATIONS',
        ew = w - kw,
        es = fit(e, z => FB(z, 900), h - 34, ew * 0.7, 0.84);
      SR(x + kw + 1.5, y + 1.5, ew - 3, h - 3, ac, 3);
      X.save();
      X.translate(x + kw + ew / 2, y + h / 2);
      X.rotate(-Math.PI / 2);
      T(e, 0, 0, FB(es, 900), ac, 'center', 'middle', 0.84);
      X.restore();
    }
    {
      const [x, y, w, h] = g.sp.sub,
        ls = g.port
          ? ['NERV HQ', 'EXTERNAL', 'LINE CONTROL', `CROSSBAR SW-${pad(sw)}`, 'CIPHER MODE', mode]
          : ['NERV HQ', 'EXTERNAL LINE CONTROL', `CROSSBAR SW-${pad(sw)}`, `CIPHER MODE ${mode}`],
        lh = h / ls.length,
        f = Math.min(...ls.map(s => fit(s, z => FC(z, 700), w - 18, lh * 0.82)));
      FR(x, y + 2, 4, h - 4, ac);
      ls.forEach((s, i) => T(s, x + 14, y + lh * (i + 0.5), FC(f, 700), A('a', 0.85), 'left', 'middle'));
    }
    if (g.sp.lamps) bar(g.sp.lamps, 'LINES', '回線', g.BH);
  }
  // the matrix's empty grid (redrawn under the routes whenever they change)
  function matGrid(g) {
    const [mx, , mw] = g.mat,
      x1 = mx + mw - 14,
      r = Math.min(g.cp, g.rh) * 0.16;
    X.strokeStyle = A('a', 0.22);
    X.lineWidth = 1;
    X.beginPath();
    for (let i = 0; i < n; i++) {
      X.moveTo(mx + 6, g.cy(i));
      X.lineTo(x1, g.cy(i));
    }
    for (let k = 0; k < K; k++) {
      X.moveTo(g.cx(k), g.ry0 + 2);
      X.lineTo(g.cx(k), g.ry1 - 2);
    }
    X.stroke();
    X.strokeStyle = A('a', 0.45);
    X.beginPath();
    for (let i = 0; i < n; i++)
      for (let k = 0; k < K; k++) {
        X.moveTo(g.cx(k) + r, g.cy(i));
        X.arc(g.cx(k), g.cy(i), r, 0, TAU);
      }
    X.stroke();
    // input stubs: a small arrowhead at each row's left
    X.fillStyle = A('a', 0.6);
    X.beginPath();
    const s = Math.min(6, g.rh * 0.16);
    for (let i = 0; i < n; i++) {
      const y = g.cy(i);
      X.moveTo(mx + 6, y - s);
      X.lineTo(mx + 6 + s * 1.3, y);
      X.lineTo(mx + 6, y + s);
    }
    X.fill();
  }

  /* ---------- the changing parts (each into the board, only when it changes) ---------- */
  function row(g, i, s) {
    const [x, y, w, h] = g.rows[i],
      q = g.rg;
    FR(x + q.sx - 4, y + 2, w - q.sx + 2, h - 4, '#000');
    // signal: five bars rising left to right
    const bb = y + h * 0.84,
      bt = h * 0.68,
      bp = q.sgw / 5;
    for (let b = 0; b < 5; b++) {
      const bh = bt * (0.3 + b * 0.175),
        bx = x + q.sx + b * bp;
      if (b < s.lvl) FR(bx + 1, bb - bh, bp - 3, bh, s.kind === 'noise' ? A('b') : s.st === 'SECURE' ? A('g') : A('a'));
      else SR(bx + 1.5, bb - bh + 0.5, bp - 4, bh - 1, A('a', 0.3), 1);
    }
    // the key lamp
    const lz = q.lsz,
      lx = x + q.lx,
      ly = y + (h - lz) / 2;
    if (s.wh) FR(lx, ly, lz, lz, A('w'));
    else if (s.lamp) FR(lx, ly, lz, lz, A(s.lamp));
    else SR(lx + 1, ly + 1, lz - 2, lz - 2, A('a', 0.45), 2);
    // the state box
    const bx = x + q.stx,
      by = y + h * 0.18,
      bw = q.stw,
      bh = h * 0.64,
      k = SK[s.st],
      solid =
        s.st === 'CUT' || s.st === 'LOST' || ((s.st === 'CALL' || s.st === 'NOISE' || s.st === 'REROUTE') && s.ph);
    if (s.wh) {
      FR(bx, by, bw, bh, A('w'));
      return;
    }
    if (solid) FR(bx, by, bw, bh, A(k));
    else SR(bx + 1, by + 1, bw - 2, bh - 2, s.st === 'IDLE' ? A('a', 0.35) : A(k), 2);
    T(
      s.st === 'IDLE' ? '- - - -' : s.st,
      bx + bw / 2,
      by + bh * 0.54,
      g.sf,
      solid ? '#000' : s.st === 'IDLE' ? A('a', 0.4) : A(k),
      'center',
      'middle',
      0.9
    );
  }
  // the matrix: every route over the grid
  function matrix(g, S) {
    const [mx, , mw] = g.mat,
      sq = Math.min(g.cp, g.rh) * 0.44;
    FR(mx + 3, g.ry0, mw - 6, g.ry1 - g.ry0, '#000');
    matGrid(g);
    const PR = { sync: 1, noise: 2, ok: 3, cut: 4 },
      ord = S.map((s, i) => [s, i]).sort((a, b) => (PR[a[0].kind] || 0) - (PR[b[0].kind] || 0));
    for (const [s, i] of ord) {
      const y = g.cy(i);
      if (s.col >= 0) {
        const x = g.cx(s.col),
          c = s.kind === 'ok' ? A('g') : s.kind === 'cut' ? A('r') : s.kind === 'noise' ? A('b') : A('a');
        X.strokeStyle = c;
        X.lineWidth = 3;
        if (s.kind === 'cut' || s.kind === 'noise') {
          X.setLineDash(s.kind === 'cut' ? [7, 6] : [12, 4, 3, 4]);
          X.lineDashOffset = s.kind === 'noise' ? Math.floor(s.a2 % 4) * 5 : 0;
        }
        X.beginPath();
        X.moveTo(mx + 14, y);
        X.lineTo(x, y);
        if (s.kind !== 'cut') X.lineTo(x, g.ry1 - 2);
        X.stroke();
        X.setLineDash([]);
        X.lineDashOffset = 0;
        FR(x - sq / 2, y - sq / 2, sq, sq, c);
        if (s.kind === 'cut') {
          // the broken crosspoint: a black cross through it
          X.strokeStyle = '#000';
          X.lineWidth = 2.5;
          L(x - sq * 0.32, y - sq * 0.32, x + sq * 0.32, y + sq * 0.32);
          L(x - sq * 0.32, y + sq * 0.32, x + sq * 0.32, y - sq * 0.32);
        }
      } else if (s.scan != null) {
        // hunting a free trunk: the old crosspoint red, a white cursor stepping along the row
        const xo = g.cx(s.old),
          xs = g.cx(s.scan);
        SR(xo - sq / 2, y - sq / 2, sq, sq, A('r'), 2);
        X.strokeStyle = A('w');
        X.lineWidth = 2;
        X.setLineDash([4, 4]);
        L(mx + 14, y, xs - sq / 2, y);
        X.setLineDash([]);
        SR(xs - sq / 2 - 2, y - sq / 2 - 2, sq + 4, sq + 4, A('w'), 2.5);
      } else if (s.st === 'LOST') {
        const xo = g.cx(s.old);
        SR(xo - sq / 2, y - sq / 2, sq, sq, A('r'), 2);
        X.strokeStyle = A('r');
        X.lineWidth = 2;
        L(xo - sq * 0.3, y - sq * 0.3, xo + sq * 0.3, y + sq * 0.3);
        L(xo - sq * 0.3, y + sq * 0.3, xo + sq * 0.3, y - sq * 0.3);
      }
    }
  }
  // the scope: the carrier of the line that last changed
  function scope(g, L, s, a2, lt) {
    const [x, y, w, h] = g.scope,
      ix = x + 12,
      iy = y + g.BH + 8,
      iw = w - 24,
      ih = h - g.BH - 16,
      th = Math.min(26, ih * 0.16),
      gy = iy + th + 6,
      gh = ih - th * 2 - 14,
      k = L ? SK[s.st] : 'a';
    FR(x + 3, y + g.BH + 2, w - 6, h - g.BH - 5, '#000');
    // the graticule
    X.strokeStyle = A('a', 0.2);
    X.lineWidth = 1;
    X.beginPath();
    for (let q = 0; q <= 10; q++) {
      X.moveTo(ix + (iw * q) / 10, gy);
      X.lineTo(ix + (iw * q) / 10, gy + gh);
    }
    for (let q = 0; q <= 4; q++) {
      X.moveTo(ix, gy + (gh * q) / 4);
      X.lineTo(ix + iw, gy + (gh * q) / 4);
    }
    X.stroke();
    SR(ix, gy, iw, gh, A('a', 0.5), 1.5);
    if (L) {
      T(`L${pad(L.no)} ${L.en}`, ix, iy + th * 0.5, FB(th * 0.8, 800), A('w', 0.92), 'left', 'middle', 0.9);
      const wf = FB(th * 0.8, 900),
        ww = MW(s.st, wf) * 0.9 + 16;
      FR(ix + iw - ww, iy, ww, th, A(k));
      T(s.st, ix + iw - ww / 2, iy + th * 0.54, wf, '#000', 'center', 'middle', 0.9);
    }
    // the trace
    const mid = gy + gh / 2,
      N = 120,
      st = L ? s.st : 'IDLE',
      fq = L ? 3 + (L.i % 4) : 4;
    X.strokeStyle = A(k === 'r' ? 'r' : st === 'SECURE' ? 'g' : 'w');
    X.lineWidth = 2;
    X.beginPath();
    for (let p = 0; p <= N; p++) {
      const u = p / N;
      let v = 0;
      if (st === 'SECURE' || st === 'SYNC')
        v = Math.sin(u * fq * TAU + a2 * 0.9) * (st === 'SYNC' ? 0.3 + 0.1 * s.lvl : 0.62);
      else if (st === 'NOISE') v = Math.sin(u * fq * TAU + a2 * 0.9) * 0.4 + (hash(p * 3.1 + a2 * 17.7) - 0.5) * 1.5;
      else if (st === 'REROUTE')
        v = (Math.floor(u * 16 + a2) % 4 < 2 ? 0.5 : -0.5) * (hash(Math.floor(u * 16 + a2)) < 0.5 ? 1 : 0.2);
      else if (st === 'CALL') v = Math.floor(u * 10 + a2) % 3 === 0 ? 0.6 : 0;
      else v = (hash(p + a2 * 1.3) - 0.5) * 0.04;
      X.lineTo(ix + u * iw, mid - clamp(v, -0.95, 0.95) * gh * 0.5);
    }
    X.stroke();
    if (st === 'CUT' || st === 'LOST') {
      const m = 'NO CARRIER',
        f = fB(m, iw * 0.5, gh * 0.3),
        tw = MW(m, f) + 24;
      FR(ix + iw / 2 - tw / 2, mid - gh * 0.2, tw, gh * 0.4, flip(lt, 3) ? A('r') : '#000');
      SR(ix + iw / 2 - tw / 2, mid - gh * 0.2, tw, gh * 0.4, A('r'), 2);
      T(m, ix + iw / 2, mid + 1, f, flip(lt, 3) ? '#000' : A('r'), 'center', 'middle');
    }
    // readouts under the graticule
    const rf = FT(Math.min(15, th * 0.6)),
      sn =
        L && (st === 'SECURE' || st === 'SYNC')
          ? 28 + Math.floor(hash(a2 * 0.7 + L.i) * 9)
          : st === 'NOISE'
            ? 3 + Math.floor(hash(a2) * 6)
            : 0;
    T(L ? L.ch : '----', ix, gy + gh + th * 0.6 + 4, rf, A('a', 0.85), 'left', 'middle');
    T(`S/N ${pad(sn)}dB`, ix + iw, gy + gh + th * 0.6 + 4, rf, sn < 10 ? A('r') : A('a', 0.85), 'right', 'middle');
  }
  // the log: the latest events that fit, newest at the bottom
  function logPart(g, m) {
    const [x, y, w, h] = g.log,
      lh = g.port ? 26 : 24,
      rows = Math.max(1, Math.floor((h - g.BH - 14) / lh)),
      f = FT(Math.min(16, lh * 0.66)),
      wf = FB(Math.min(15, lh * 0.6), 900);
    FR(x + 3, y + g.BH + 2, w - 6, h - g.BH - 5, '#000');
    const sh = ev.slice(Math.max(0, m - rows), m);
    sh.forEach((e, j) => {
      const yy = y + g.BH + 8 + lh * (j + 0.5),
        last = j === sh.length - 1,
        txt = e.L ? `L${pad(e.L.no)} ${e.L.en}` : e.txt,
        ww = MW(e.w, wf) + 12;
      if (last) FR(x + 6, yy - lh / 2 + 1, w - 12, lh - 2, A('a', 0.16));
      T(clk(e.t), x + 12, yy, f, A('a', 0.7), 'left', 'middle');
      const tx = x + 12 + MW('00:00.00', f) + 12,
        room = x + w - 12 - ww - tx - 8;
      if (room > 30)
        T(
          txt,
          tx,
          yy,
          room < MW(txt, f) ? FT(Math.max(8, Math.min(16, lh * 0.66) * (room / MW(txt, f)))) : f,
          A('w', 0.85),
          'left',
          'middle'
        );
      FR(x + w - 12 - ww, yy - lh * 0.38, ww, lh * 0.76, A(e.k));
      T(e.w, x + w - 12 - ww / 2, yy + 1, wf, '#000', 'center', 'middle');
    });
  }
  // the lines panel's footer: the counts
  function foot(g, c) {
    const [x, y, w, h] = g.lines,
      fy = y + h - g.FS / 2 - 1,
      f = FB(Math.min(16, g.FS * 0.48), 900);
    FR(x + 3, y + h - g.FS + 1, w - 6, g.FS - 4, '#000');
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 1.5;
    L(x + 6, y + h - g.FS + 2, x + w - 6, y + h - g.FS + 2);
    const parts = [
      ['SECURE', c.SECURE, 'g'],
      ['NOISE', c.NOISE, 'b'],
      ['CUT', c.CUT + c.LOST, 'r'],
      ['ROUTING', c.REROUTE + c.SYNC + c.CALL, 'a'],
    ];
    let px = x + 14;
    const step = (w - 28) / 4;
    for (const [lab, v, k] of parts) {
      T(`${lab} ${pad(v)}`, px, fy, f, v ? A(k) : A('a', 0.35), 'left', 'middle');
      px += step;
    }
  }
  // the spine's count box: lines secure of all, a lamp while any line is down, the clock
  function cntBox(g, c, lamp, lt) {
    const [x, y, w, h] = g.sp.cnt,
      ps = g.ps,
      down = c.CUT + c.LOST,
      k = down ? 'r' : c.SECURE === n ? 'g' : 'a',
      lf = 15 * ps,
      jf = FM(lf * 0.95),
      one = MW('SECURE', FB(lf, 900)) + MW('回線確保', jf) + 20 < w - 24,
      vy = one ? y + h * 0.5 : y + h * 0.56,
      lz = 14 * ps;
    FR(x, y, w, h, '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a'), 3);
    T('SECURE', x + 12, y + 10 + lf * 0.6, FB(lf, 900), A('a'), 'left', 'middle');
    if (one) TS('回線確保', x + w - 12, y + 10 + lf * 0.6, jf, A('a', 0.8), 0.3, 'right', 'middle');
    else TS('回線確保', x + 12, y + 14 + lf * 1.6, jf, A('a', 0.8), 0.3, 'left', 'middle');
    if (down && lamp) FR(x + 12, vy - lz / 2, lz, lz, A('r'));
    const v = `${pad(c.SECURE)}/${pad(n)}`;
    T(v, x + w - 12, vy, fitF('00/00', w - 36 - lz, h * 0.4), A(k), 'right', 'middle', 0.86);
    T('T+' + clk(lt), x + w / 2, y + h - 13 * ps, FT(16 * ps), A('a', 0.85), 'center', 'middle');
  }
  // upright, the spine's lamp column: each line's number and its state as a lit lamp
  function lampCol(g, S) {
    const [x, y, w, h] = g.sp.lamps,
      ps = g.ps,
      top = y + g.BH + 6,
      lh = (h - g.BH - 10) / n,
      nf = FB(Math.min(16 * ps, lh * 0.5), 900),
      bx = x + 12 + MW('L00', nf) + 10,
      bw = x + w - 10 - bx;
    FR(x + 3, y + g.BH + 2, w - 6, h - g.BH - 5, '#000');
    SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.7), 2);
    S.forEach((s, i) => {
      const yy = top + i * lh,
        k = SK[s.st],
        by = yy + lh * 0.14,
        bh = lh * 0.72,
        solid = s.st === 'SECURE' || s.st === 'CUT' || s.st === 'LOST' || (s.st !== 'IDLE' && s.ph);
      T('L' + pad(i + 1), x + 12, yy + lh / 2, nf, A('a', 0.85), 'left', 'middle');
      if (s.wh) FR(bx, by, bw, bh, A('w'));
      else if (solid) FR(bx, by, bw, bh, A(k));
      else SR(bx + 1, by + 1, bw - 2, bh - 2, s.st === 'IDLE' ? A('a', 0.3) : A(k), 1.5);
      if (!s.wh && s.st !== 'IDLE')
        T(
          s.st,
          bx + bw / 2,
          by + bh * 0.54,
          fitF('REROUTE', bw * 0.84, bh * 0.66),
          solid ? '#000' : A(k),
          'center',
          'middle',
          0.9
        );
    });
  }
  // the status block
  function bandState(lt, af) {
    if (lt >= tEnd)
      return { mode: lost ? 'lost' : 'fin', inv: lt - tEnd > 1.4 || flip(lt - tEnd, 5), k: lost ? 'r' : 'g' };
    if (lost && lt >= tF) return { mode: 'drop', k: 'r', ch: Math.floor(af / 2) };
    if (lt >= tR0) return { mode: 'rer', k: 'a', ch: Math.floor(af / 2) };
    if (lt >= tX0) return { mode: 'cut', k: 'r', inv: flip(lt - tX0, 5), ch: Math.floor(af / 2) };
    if (lt >= tI0) return { mode: 'noise', k: 'b', ch: Math.floor(af / 2) };
    return { mode: 'conn', k: 'a', ch: Math.floor(af / 2) };
  }
  const BW = {
    conn: ['ESTABLISHING LINES', '回線接続中'],
    noise: ['INTERFERENCE DETECTED', '電波障害'],
    cut: ['LINE CUT', '回線切断'],
    rer: ['REROUTING TRUNKS', '迂回路設定'],
    drop: ['LINES DROPPING', '回線断続'],
    fin: ['ALL LINES SECURE', '回線確保'],
    lost: ['COMMUNICATIONS LOST', '通信途絶'],
  };
  const fitMemo = new Map(),
    memo = (key, f) => {
      let v = fitMemo.get(key);
      if (v == null) {
        v = f();
        fitMemo.set(key, v);
      }
      return v;
    },
    fitK = (s, w, h, sx) => memo(`${s}|${w}|${h}|${sx}|${fontKey()}`, () => fit(s, z => FB(z, 900), w, h, sx)),
    fitJ = (s, w, h) => memo(`J${s}|${w}|${h}|${fontKey()}`, () => fit(s, z => FM(z), w, h)),
    fitF = (s, w, h) => FB(fitK(s, w, h, 0.86), 900);
  /* The status block at the spine's foot: a STATUS tag, the state in big words, and a strip running at its foot
     (hazard stripes for interference, cuts and drops, chevrons while connecting and rerouting); the cut swaps red and
     black at 2.5 a second, the endings swap for 1.4 s, then hold solid. */
  function spineStatus(g, b) {
    const [x, y, w, h] = g.sp.st,
      ps = g.ps,
      k = b.k,
      c = b.inv ? '#000' : A(k),
      ink = b.inv ? A(k) : '#000',
      [en, jp] = BW[b.mode];
    FR(x - 2, y - 2, w + 4, h + 4, '#000');
    FR(x, y, w, h, b.inv ? A(k) : '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    SR(x + 8, y + 8, w - 16, h - 16, c, 2);
    // the tag: STATUS and 通信状況 on one line, or on two in the narrow upright spine
    const two = g.port,
      tg = (two ? 50 : 30) * ps;
    FR(x + 8, y + 8, w - 16, tg, c);
    if (two) {
      T('STATUS', x + w / 2, y + 8 + tg * 0.3, FB(fitK('STATUS', w - 40, tg * 0.36, 1), 900), ink, 'center', 'middle');
      TS(
        '通信状況',
        x + w / 2,
        y + 8 + tg * 0.73,
        FM(fitJ('通信状況', w - 40, tg * 0.34)),
        ink,
        0.4,
        'center',
        'middle'
      );
    } else {
      T('STATUS', x + 16, y + 8 + tg * 0.55, FB(Math.min(tg * 0.5, (w - 32) * 0.12), 900), ink, 'left', 'middle');
      TS(
        '通信状況',
        x + w - 16,
        y + 8 + tg * 0.55,
        FM(fitJ('通信状況', (w - 32) * 0.44, tg * 0.56)),
        ink,
        0.4,
        'right',
        'middle'
      );
    }
    const big = b.mode === 'fin' || b.mode === 'lost',
      sh = big ? 0 : 26 * ps,
      ax = x + 18,
      aw = w - 36,
      ay = y + 8 + tg + 14,
      ah = y + h - 18 - (sh ? sh + 12 : 0) - ay;
    if (sh) {
      const sy = y + h - 18 - sh;
      if (b.mode === 'noise' || b.mode === 'drop' || b.mode === 'cut') stripes(ax, sy, aw, sh, c, 10, (b.ch || 0) * 7);
      else chevrons(ax, sy, aw, sh, c, (b.ch || 0) * 6, 1);
    }
    if (!g.port) {
      // the English a word a line, each as large as the block's width allows, the Japanese under them
      const ws = en.split(' '),
        sz = ws.map(s => Math.min(64, fitK(s, aw, 64, 0.84))),
        js = fitJ(jp, aw, 48),
        tot = sz.reduce((a, v) => a + v * 1.04, 0) + js * 1.3,
        kf = Math.min(1, ah / tot);
      let yy = ay + (ah - tot * kf) / 2;
      ws.forEach((s, i) => {
        const z = sz[i] * kf;
        T(s, ax, yy + z * 0.54, FB(z, 900), c, 'left', 'middle', 0.84);
        yy += z * 1.04;
      });
      yy += js * kf * 0.3;
      TS(jp, ax, yy + js * kf * 0.5, FM(js * kf), c, 1.2, 'left', 'middle');
    } else {
      // upright: the Japanese stacked down the block, the English turned beside it
      const chs = [...jp],
        jw = aw * 0.5,
        js = Math.min(jw * 0.95, (ah / chs.length) * 0.9),
        jy0 = ay + (ah - js * 1.08 * chs.length) / 2;
      chs.forEach((t, i) => TS(t, ax + jw / 2, jy0 + js * 1.08 * (i + 0.5), FM(js), c, 1.2, 'center', 'middle'));
      const ew = aw - jw - 8,
        es = fitK(en, ah * 0.96, ew * 0.8, 0.84);
      X.save();
      X.translate(ax + jw + 8 + ew / 2, ay + ah / 2);
      X.rotate(-Math.PI / 2);
      T(en, 0, 0, FB(es, 900), c, 'center', 'middle', 0.84);
      X.restore();
    }
  }

  /* ---------- the board ---------- */
  const board = { c: null, k: '', af: -1, ck: {}, g: null };
  const dirty = (id, key, f) => {
    if (board.ck[id] === key) return;
    board.ck[id] = key;
    f();
  };
  return flickered({
    dur: tEnd + (lost ? 2.4 : 2.6),
    draw(lt) {
      once('in', true, () => sfx('stat'));
      for (const Ln of LS) {
        once('c' + Ln.i, lt >= Ln.tc, () => chatS('relay'));
        once('k' + Ln.i, lt >= Ln.tk, () => chatS('blip', 1700 + Ln.i * 70));
      }
      once('noise', lt >= tI0, () => sfx('radio'));
      once('cut', lt >= tX0, () => (sfx('ng'), sfx('alarm')));
      for (const Ln of cut) {
        once('x' + Ln.i, lt >= Ln.tx, () => chatS('lock'));
        once('r' + Ln.i, lt >= Ln.tr0, () => chatS('chatter'));
        if (!lost) once('s' + Ln.i, lt >= Ln.tk2, () => chatS('relay'));
      }
      if (lost) {
        once('fail', lt >= tF, () => sfx('ng'));
        for (const Ln of LS) if (Ln.td != null) once('d' + Ln.i, lt >= Ln.td, () => chatS('lock'));
        once('end', lt >= tEnd, () => sfx('down'));
      } else once('end', lt >= tEnd, () => sfx('ok'));

      const c = X.canvas,
        af = Math.floor(lt * 24),
        size = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
      if (board.k !== size || board.af !== af)
        onLayer(board, () => {
          const [dw, dh, port] = space();
          if (board.k !== size) {
            board.g = geo(dw, dh, port);
            drawStatic(board.g, dw, dh);
            board.k = size;
            board.ck = {};
          }
          const g = board.g,
            a2 = Math.floor(af / 2),
            S = LS.map(Ln => ls(Ln, lt)),
            cnt = { IDLE: 0, CALL: 0, SYNC: 0, SECURE: 0, NOISE: 0, CUT: 0, REROUTE: 0, LOST: 0 };
          S.forEach((s, i) => {
            cnt[s.st]++;
            s.a2 = a2;
            dirty('r' + i, `${s.st}|${s.lvl}|${s.lamp}|${s.ph ? 1 : 0}|${s.wh ? 1 : 0}`, () => row(g, i, s));
          });
          dirty(
            'mat',
            S.map(
              s =>
                `${s.col}${s.kind || ''}${s.scan ?? ''}${s.st === 'LOST' ? 'L' : ''}${s.kind === 'noise' ? a2 % 4 : ''}`
            ).join(','),
            () => matrix(g, S)
          );
          const m = evAt(lt),
            fe = ev
              .slice(0, m)
              .reverse()
              .find(e => e.L),
            Lf = fe ? fe.L : null,
            sf = Lf ? S[Lf.i] : null;
          dirty('scope', `${Lf ? Lf.i : -1}|${sf ? sf.st : ''}|${a2}|${sf && sf.lvl}`, () => scope(g, Lf, sf, a2, lt));
          dirty('log', String(m), () => logPart(g, m));
          dirty('foot', Object.values(cnt).join(','), () => foot(g, cnt));
          const lamp = flip(lt, 3),
            sec = Math.floor(lt * 12);
          dirty('cnt', `${cnt.SECURE}|${cnt.CUT + cnt.LOST}|${lamp}|${sec}`, () => cntBox(g, cnt, lamp, lt));
          if (g.sp.lamps)
            dirty('lamps', S.map(s => `${s.st}${s.ph ? 1 : 0}${s.wh ? 1 : 0}`).join(','), () => lampCol(g, S));
          const b = bandState(lt, af);
          dirty('st', `${b.mode}|${b.inv}|${b.ch}`, () => spineStatus(g, b));
          board.af = af;
          X.restore();
        });
      X.drawImage(board.c, 0, 0, W, H);
    },
  });
});
