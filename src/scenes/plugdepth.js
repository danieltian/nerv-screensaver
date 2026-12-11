import { H, W, X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { flickered, FR, L, SR, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

// a font fitted to maxW, at most maxS tall
const fB = (s, maxW, maxS, w = 800, sx = 1) => FB(fit(s, z => FB(z, w), maxW, maxS, sx), w),
  fM = (s, maxW, maxS) => FM(fit(s, z => FM(z), maxW, maxS)),
  fC = (s, maxW, maxS) => FC(fit(s, z => FC(z, 700), maxW, maxS), 700);

const AF = 1 / 24;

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
function layout(dw, dh, port) {
  const M = 36;
  if (!port) {
    const y0 = 154,
      bh = dh - 146 - y0,
      sw = clamp(dw * 0.2, 230, 360),
      lw = clamp(dw * 0.15, 190, 260),
      rx = M + sw + lw + 48;
    return {
      head: [M, 26, dw - 2 * M, 104],
      stat: [M, dh - 122, dw - 2 * M, 96],
      schem: [M, y0, sw, bh],
      lad: [M + sw + 24, y0, lw, bh],
      rows: [rx, y0, dw - M - rx, bh],
    };
  }
  const y0 = 170,
    bh = dh - 160 - y0,
    h1 = Math.round(bh * 0.5);
  return {
    head: [M, 26, dw - 2 * M, 120],
    stat: [M, dh - 136, dw - 2 * M, 110],
    schem: [M, y0, 470, h1],
    lad: [M + 494, y0, dw - 2 * M - 494, h1],
    rows: [M, y0 + h1 + 24, dw - 2 * M, bh - h1 - 24],
  };
}

// seven-segment digits with an optional decimal point (seven() itself has none); returns the width
const DW = (n, h) => n * h * 0.52 + Math.max(0, n - 1) * h * 0.14;
function segNum(s, x, y, h, on, al = 'right') {
  const [a, b] = s.split('.'),
    g = b ? h * 0.26 : 0,
    wa = DW(a.length, h),
    w = wa + (b ? g + DW(b.length, h) : 0),
    x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x,
    off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07);
  seven(a, x0, y, h, on, off);
  if (b) {
    FR(x0 + wa + g * 0.28, y + h * 0.88, h * 0.12, h * 0.12, on);
    seven(b, x0 + wa + g, y, h, on, off);
  }
  return w;
}
// a capsule: flat top, round bottom
function capsule(x, y, w, len) {
  const r = w / 2;
  X.beginPath();
  X.moveTo(x, y);
  X.lineTo(x + w, y);
  X.lineTo(x + w, y + len - r);
  X.arc(x + r, y + len - r, r, 0, Math.PI);
  X.closePath();
}
// a column of downward chevrons, scrolled by off (0–1 of a pitch)
function downChev(cx, y, h, s, off, col) {
  X.save();
  X.beginPath();
  X.rect(cx - s, y, s * 2, h);
  X.clip();
  X.fillStyle = col;
  const p = s * 0.9;
  for (let yy = y - p * 2 + off * p; yy < y + h + p; yy += p) {
    X.beginPath();
    X.moveTo(cx - s * 0.8, yy);
    X.lineTo(cx, yy + s * 0.5);
    X.lineTo(cx + s * 0.8, yy);
    X.lineTo(cx + s * 0.8, yy + s * 0.32);
    X.lineTo(cx, yy + s * 0.82);
    X.lineTo(cx - s * 0.8, yy + s * 0.32);
    X.closePath();
    X.fill();
  }
  X.restore();
}

/* Entry-plug insertion monitor: an original screen in the 1995 monitors' vocabulary, not drawn after a reference
   shot. Left, a cross-section of the plug dropping into its socket between guide rails; centre, the INSERTION DEPTH ladder with a stepped lit column and a moving index; right, a stack of LCL
   instrument rows (fill, pressure, O2, temperature) and the nerve-link lamps; a status band names the phase.
   The arc: insertion runs (depth counts up on twos, easing into the seat), the collar plates close and the plug
   LOCKs, LCL fills the capsule, pressure climbs to its mark (in about 45 % of showings it overshoots into the red,
   OVER PRESSURE flashes at 2.5 Hz and it vents back), the eight nerve-link lamps light one every 3 anime frames,
   and the board settles on STABLE. Every readout steps on the anime-frame grid. */
EV('plugdepth', { tv: 1.4, eoe: 1.2, rb: 1 }, 'tension', () => {
  const once = mkOnce(),
    unit = pick(['00', '01', '02', '01']),
    sd = rr(0, 99),
    DMAX = 16,
    tgt = rr(12.4, 14.6), // seated depth, m
    t0 = rr(0.35, 0.6),
    tI = t0 + rr(2.6, 3.2), // plug seated
    tL = tI + 0.25, // collar closed: LOCK
    tF0 = tL + rr(0.35, 0.55),
    tF1 = tF0 + rr(1.1, 1.5), // LCL fill
    tP0 = tF0 + rr(0.5, 0.75),
    // ?v=warn|calm pins the over-pressure variant for test captures
    pin = new URLSearchParams(location.search).get('v'),
    warn = pin === 'warn' || (pin !== 'calm' && chance(0.45)),
    pA = ri(98, 104), // ambient
    pT = ri(226, 262), // working pressure, kPa
    pPk = warn ? ri(334, 356) : pT,
    tP1 = tP0 + rr(1.3, 1.7),
    tW1 = warn ? tP1 + rr(1.0, 1.25) : tP1, // OVER PRESSURE held
    tV1 = warn ? tW1 + 0.5 : tP1, // vented back to the mark
    tN0 = tV1 + 0.25,
    NL = 8,
    tN1 = tN0 + NL * 3 * AF,
    tS = tN1 + 0.2,
    o2T = rr(96.5, 99.4),
    tA = rr(19, 24),
    tT = rr(35.6, 36.9),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    // small wobble on twos once a value has settled
    jit = (q, k, a) => (hash(Math.floor(q * 12) * 1.37 + k * 7.1 + sd) - 0.5) * a;
  const depth = q => (q < t0 ? 0 : q >= tI ? tgt : tgt * (1 - Math.pow(1 - (q - t0) / (tI - t0), 2.3))),
    fill = q => 100 * sm((q - tF0) / (tF1 - tF0)),
    pres = q => {
      if (q < tP0) return pA;
      if (q < tP1) return lerp(pA, pPk, 1 - Math.pow(1 - (q - tP0) / (tP1 - tP0), 2));
      if (q < tW1) return pPk + jit(q, 1, 6);
      if (q < tV1) return lerp(pPk, pT, (q - tW1) / (tV1 - tW1));
      return pT + jit(q, 2, 2.4);
    },
    o2 = q => (q < tF0 ? 0 : q < tN0 ? o2T * sm((q - tF0) / (tN0 - tF0)) : o2T + jit(q, 3, 0.3)),
    temp = q =>
      q < tF0 ? tA + jit(q, 4, 0.2) : q < tN0 ? lerp(tA, tT, sm((q - tF0) / (tN0 - tF0))) : tT + jit(q, 5, 0.2);
  const PH = [
    [t0, 'STANDBY', '待機'],
    [tI, 'INSERTION', '挿入'],
    [tF0, 'PLUG LOCK', 'プラグ固定'],
    [tP0, 'LCL FILLING', '注水'],
    [tP1, 'PRESSURIZE', '加圧'],
  ];
  if (warn) PH.push([tW1, 'OVER PRESSURE', '圧力異常'], [tV1, 'VENTING', '減圧']);
  PH.push([tS, 'NERVE LINK', '神経接続'], [1e9, 'STABLE', '安定']);

  // ---- parts, each in design units ----
  function header([x, y, w, h], lt) {
    const bw = w * 0.4,
      t1 = 'ENTRY PLUG';
    FR(x, y, bw, h, lt >= tS ? A('g') : A('a'));
    const f1 = fit(t1, s => FB(s, 900), bw * 0.9, h * 0.8, 0.82);
    TI(t1, x + bw / 2, y + h * 0.54, FB(f1, 900), '#000', 'center', 'middle', 0.82);
    const jx = x + bw + 18,
      jw = w * 0.78 - bw - 36,
      j1 = 'エントリープラグ 挿入',
      j2 = 'INSERTION // LCL CONTROL';
    TI(j1, jx, y + h * 0.36, fM(j1, jw, h * 0.42), A('a'), 'left', 'middle', 1, 1);
    TI(j2, jx, y + h * 0.8, fC(j2, jw, h * 0.26), A('a'), 'left', 'middle');
    // unit tag and the elapsed clock (mm:ss:af)
    const rx = x + w,
      tg = 'EVA-' + unit,
      ts = Math.min(h * 0.3, fit(tg, s => FB(s, 900), w * 0.2, 99));
    SR(rx - w * 0.22, y + 2, w * 0.22 - 2, h - 4, A('a'), 3);
    TI(tg, rx - w * 0.11, y + h * 0.27, FB(ts, 900), A('a'), 'center', 'middle');
    const f = Math.floor(lt * 24),
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      ch = Math.min(h * 0.4, (w * 0.2) / 4.9);
    seven(clk, rx - w * 0.11, y + h * 0.5, ch, A('w'), 'rgba(0,0,0,0)', 'center');
  }

  function schematic([x, y, w, h], lt, q) {
    const cx = x + w / 2,
      sw = Math.min(w * 0.42, h * 0.2),
      wt = sw * 0.28,
      yT = y + h * 0.34,
      yB = y + h * 0.95,
      Lh = yB - yT,
      pw = sw * 0.8,
      pl = Lh * 0.86,
      plH = wt * 0.62,
      pyS = yT + Lh * 0.08,
      py0 = yT - plH - 12 - pl,
      d = depth(q),
      py = lerp(py0, pyS, d / tgt),
      locked = lt >= tL,
      // collar plates close over the plug in three drawings on twos
      kc = lt < tI ? 0 : Math.min(3, Math.floor((lt - tI) * 12) + 1),
      ac = A('a'),
      dim = A('a', 0.22);
    SR(x, y, w, h, A('a', 0.6), 2);
    TI('PLUG POSITION', x + 12, y + 26, fB('PLUG POSITION', w * 0.6, 22), ac);
    TI('位置', x + w - 12, y + 30, FM(26), ac, 'right', 'alphabetic', 1, 0.6);
    X.save();
    X.beginPath();
    X.rect(x + 2, y + 44, w - 4, h - 46);
    X.clip();
    // guide rails above the mouth
    X.strokeStyle = A('a', 0.7);
    X.lineWidth = 3;
    X.setLineDash([14, 8]);
    L(cx - sw / 2 - 4, y + 44, cx - sw / 2 - 4, yT - plH);
    L(cx + sw / 2 + 4, y + 44, cx + sw / 2 + 4, yT - plH);
    X.setLineDash([]);
    // the socket: two walls and a floor, hatched, ribs every eighth
    for (const sx of [cx - sw / 2 - wt, cx + sw / 2]) {
      FR(sx, yT, wt, Lh, dim);
      stripes(sx, yT, wt, Lh, A('a', 0.35), 7, 0);
      SR(sx, yT, wt, Lh, ac, 3);
    }
    FR(cx - sw / 2 - wt, yB, sw + wt * 2, wt * 0.55, dim);
    SR(cx - sw / 2 - wt, yB, sw + wt * 2, wt * 0.55, ac, 3);
    X.strokeStyle = ac;
    X.lineWidth = 2;
    for (let k = 1; k < 8; k++) {
      const ry = yT + (Lh * k) / 8;
      L(cx + sw / 2 + wt, ry, cx + sw / 2 + wt + 10, ry);
      L(cx - sw / 2 - wt - 10, ry, cx - sw / 2 - wt, ry);
    }
    // the plug: cream outline, dark inside, LCL rising from its round end, three bands
    const px = cx - pw / 2;
    capsule(px, py, pw, pl);
    X.fillStyle = '#080402';
    X.fill();
    const fl = fill(q) / 100;
    if (fl > 0) {
      X.save();
      capsule(px, py, pw, pl);
      X.clip();
      const ly = py + pl - pl * fl;
      FR(px, ly, pw, pl * fl, A('b', 0.85));
      FR(px, ly, pw, 3, A('w'));
      X.restore();
    }
    X.strokeStyle = locked ? A('g') : A('w');
    X.lineWidth = 4;
    capsule(px, py, pw, pl);
    X.stroke();
    X.lineWidth = 2.5;
    for (const b of [0.12, 0.42, 0.7]) L(px, py + pl * b, px + pw, py + pl * b);
    FR(cx - pw * 0.3, py - pw * 0.18, pw * 0.6, pw * 0.18, locked ? A('g') : A('w'));
    // collar plates: pulled out while the plug runs, sliding home at the seat
    const pwid = sw / 2 + wt,
      op = (sw / 2 + 6) * (1 - kc / 3);
    for (const dir of [-1, 1]) {
      const bx = dir < 0 ? cx - pwid - op : cx + op;
      FR(bx, yT - plH, pwid, plH, kc === 3 ? A('g') : '#000');
      SR(bx, yT - plH, pwid, plH, kc === 3 ? A('g') : ac, 3);
      // lock lamp on each plate
      FR(bx + (dir < 0 ? 6 : pwid - 6 - plH * 0.5), yT - plH * 0.75, plH * 0.5, plH * 0.5, locked ? '#000' : A('r'));
    }
    // insertion chevrons either side, scrolling down on twos while the plug runs
    const run = lt >= t0 && lt < tI,
      off = run ? (Math.floor(lt * 12) % 3) / 3 : 0,
      cs = Math.min(wt * 1.05, (w / 2 - sw / 2 - wt) * 0.62);
    if (cs > 6 && lt < tL)
      for (const dir of [-1, 1])
        downChev(cx + dir * (sw / 2 + wt + cs * 1.1), yT, Lh * 0.62, cs, off, run ? A('a') : A('a', 0.35));
    X.restore();
    // depth marks along the right wall, the target notch
    const tyy = pyS + pl,
      lx = cx + sw / 2 + wt + 14;
    X.strokeStyle = locked ? A('g') : A('r');
    X.lineWidth = 3;
    L(cx - sw / 2, tyy, lx + 10, tyy);
    const lab = locked ? 'SEATED' : 'SEAT',
      ls = Math.min(18, fit(lab, s => FB(s), x + w - lx - 14, 99));
    TI(lab, lx + 14, tyy, FB(ls, 800), locked ? A('g') : A('r'), 'left', 'middle');
  }

  function ladder([x, y, w, h], lt, q) {
    const ac = A('a'),
      locked = lt >= tL,
      d = depth(q);
    SR(x, y, w, 78, ac, 3);
    TI('挿入深度', x + 12, y + 36, fM('挿入深度', w - 24, 32), ac, 'left', 'middle', 1, 0.8);
    TI('INSERTION DEPTH', x + 12, y + 64, fC('INSERTION DEPTH', w - 24, 20), ac, 'left', 'middle');
    const sy0 = y + 108,
      rh = Math.max(60, h * 0.2),
      sh = y + h - rh - 18 - sy0,
      rx = x + Math.max(48, w * 0.3),
      yd = v => sy0 + (v / DMAX) * sh,
      fs = Math.min(18, sh / 22);
    // the ruler: a tick every 0.4 m, labelled every 2 m
    X.strokeStyle = ac;
    X.lineWidth = 2.5;
    L(rx, sy0, rx, sy0 + sh);
    for (let i = 0; i <= 40; i++) {
      const yy = yd(i * 0.4),
        mj = i % 5 === 0;
      L(rx - (mj ? 16 : 8), yy, rx, yy);
      if (mj) T(pad(i * 0.4), rx - 22, yy, FB(fs, 800), ac, 'right', 'middle');
    }
    // the lit column, one block per 0.4 m, whole blocks only
    const cx0 = rx + 8,
      cw = Math.min(w * 0.17, 40),
      nb = Math.floor((d + 1e-6) / 0.4),
      bp = sh / 40;
    for (let i = 0; i < 40; i++) {
      const yy = sy0 + i * bp;
      if (i < nb) FR(cx0, yy + 1.5, cw, bp - 3, locked ? A('g') : ac);
      else SR(cx0 + 1, yy + 2, cw - 2, bp - 4, A('a', 0.28), 1);
    }
    // target line
    const ty = yd(tgt);
    X.strokeStyle = locked ? A('g') : A('r');
    X.lineWidth = 3;
    X.setLineDash([10, 6]);
    L(rx - 30, ty, x + w, ty);
    X.setLineDash([]);
    // the index: a pointer and a value tag riding the depth
    const iy = yd(d),
      ix = cx0 + cw + 6,
      ps = 16;
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(ix, iy);
    X.lineTo(ix + ps, iy - ps * 0.7);
    X.lineTo(ix + ps, iy + ps * 0.7);
    X.closePath();
    X.fill();
    const vs = d.toFixed(1),
      vw = x + w - (ix + ps + 4);
    // the TARGET label steps aside while the tag passes it
    if (Math.abs(iy - ty) > 36)
      T('TARGET', x + w - 4, ty - 6, FB(Math.min(16, w * 0.09), 800), A('r'), 'right', 'bottom');
    if (vw > 30) {
      FR(ix + ps + 2, iy - 15, vw - 2, 30, locked ? A('g') : A('w'));
      T(vs, ix + ps + 2 + (vw - 2) / 2, iy + 1, FB(Math.min(22, vw * 0.4), 900), '#000', 'center', 'middle');
    }
    // the readout
    const by = y + h - rh;
    SR(x, by, w, rh, ac, 3);
    TI('DEPTH', x + 10, by + 20, FB(16, 800), ac, 'left', 'middle');
    TI('m', x + w - 10, by + rh - 12, FB(Math.min(28, rh * 0.32), 900), ac, 'right', 'alphabetic');
    const nh = Math.min(rh * 0.56, (w - 44) / 2.9);
    segNum(d.toFixed(2).padStart(5, '0'), x + w - 40, by + rh * 0.3, nh, locked ? A('g') : A('w'));
  }

  // one instrument row: label block | segmented bar with scale and target | readout
  function gauge([x, y, w, h], g, v, st, stc, lt) {
    const ac = A('a'),
      lw = w * 0.27,
      vw = w * 0.25,
      gx = x + lw + 14,
      gw = w - lw - vw - 28;
    SR(x, y, lw, h, ac, 3);
    const es = Math.min(h * 0.3, fit(g.en, s => FB(s, 800), lw - 20, 99, 0.86));
    TI(g.en, x + 10, y + h * 0.34, FB(es, 800), ac, 'left', 'middle', 0.86);
    TI(g.jp, x + 10, y + h * 0.74, fM(g.jp, lw - 20, h * 0.28), ac, 'left', 'middle', 1, 0.6);
    // the bar
    const N = 25,
      by = y + h * 0.3,
      bh = h * 0.36,
      bp = gw / N,
      lit = Math.floor((clamp(v / g.max, 0, 1) + 1e-6) * N);
    for (let i = 0; i < N; i++) {
      const bx = gx + i * bp,
        red = g.red != null && (i + 1) / N > g.red / g.max;
      if (i < lit) FR(bx + 1.5, by, bp - 3, bh, red ? A('r') : stc === 'g' ? A('g') : ac);
      else SR(bx + 2, by + 1, bp - 4, bh - 2, red ? A('r', 0.6) : A('a', 0.25), red ? 2 : 1);
    }
    // the scale under it and the target pointer over it
    X.strokeStyle = A('a', 0.8);
    X.lineWidth = 2;
    const sy = by + bh + 4,
      sf = Math.min(15, h * 0.13);
    for (let k = 0; k <= 4; k++) {
      const sx = gx + (gw * k) / 4;
      L(sx, sy, sx, sy + 7);
      if (h > 60) T(String(Math.round((g.max * k) / 4)), sx, sy + 9, FB(sf, 800), A('a', 0.8), 'center', 'top');
    }
    const tx = gx + (gw * g.tgt) / g.max;
    X.fillStyle = A('w');
    X.beginPath();
    X.moveTo(tx, by - 3);
    X.lineTo(tx - 8, by - 15);
    X.lineTo(tx + 8, by - 15);
    X.closePath();
    X.fill();
    // status word over the right end of the bar (small, so it may blink fast)
    if (st) {
      // in the label block's lower right corner
      const ss = Math.min(20, h * 0.22),
        sx = x + lw - 8,
        sy = y + h * 0.74;
      if (st !== 'OVER') T(st, sx, sy, FB(ss, 900), A(stc), 'right', 'middle');
      else if (flip(lt, 12)) {
        FR(sx - ss * 3.2, sy - ss * 0.7, ss * 3.4, ss * 1.4, A('r'));
        T(st, sx - ss * 1.5, sy, FB(ss, 900), '#000', 'center', 'middle');
      }
    }
    // the readout: seven-segment value with the unit under it
    const rx = x + w,
      nh = Math.min(h * 0.56, (vw - 10) / (DW(g.fmt(v).replace('.', '').length, 1) + 0.3));
    segNum(g.fmt(v), rx - 6, y + h * 0.1, nh, stc === 'r' && flip(lt, 6) ? A('r') : A(stc === 'a' ? 'w' : stc));
    T(g.u, rx - 6, y + h * 0.96, FB(Math.min(16, h * 0.18), 800), ac, 'right', 'bottom');
  }
  const pct = v => pad(Math.min(99.9, v).toFixed(1), 4),
    kpa = v => pad(Math.round(v), 3),
    deg = v => pad(v.toFixed(1), 4),
    G = [
      { en: 'LCL FILL', jp: '注水', max: 100, tgt: 100, u: '%', fmt: pct, val: fill },
      { en: 'LCL PRESSURE', jp: '圧力', max: 400, red: 320, tgt: pT, u: 'kPa', fmt: kpa, val: pres },
      { en: 'O2 SATURATION', jp: '酸素飽和度', max: 100, tgt: o2T, u: '%', fmt: pct, val: o2 },
      { en: 'TEMPERATURE', jp: '温度', max: 60, red: 45, tgt: tT, u: 'DEG.C', fmt: deg, val: temp },
    ];
  function rowState(i, lt) {
    if (i === 0) return lt < tF0 ? ['WAIT', 'a'] : lt < tF1 ? ['FILL', 'a'] : ['OK', 'g'];
    if (i === 1) {
      if (lt < tP0) return ['WAIT', 'a'];
      if (lt < tP1) return ['RISE', 'a'];
      if (warn && lt < tW1) return ['OVER', 'r'];
      if (warn && lt < tV1) return ['VENT', 'a'];
      return ['OK', 'g'];
    }
    return lt < tF0 ? ['WAIT', 'a'] : lt < tN0 ? ['RISE', 'a'] : ['OK', 'g'];
  }

  function lamps([x, y, w, h], lt) {
    const ac = A('a'),
      lw = w * 0.27;
    SR(x, y, lw, h, ac, 3);
    const en = 'NERVE LINK';
    TI(en, x + 10, y + h * 0.34, fB(en, lw - 20, h * 0.3, 800, 0.86), ac, 'left', 'middle', 0.86);
    TI('神経接続', x + 10, y + h * 0.74, fM('神経接続', lw - 20, h * 0.28), ac, 'left', 'middle', 1, 0.6);
    const gx = x + lw + 14,
      gw = w - lw - 14,
      p = gw / NL,
      n = lt < tN0 ? 0 : Math.min(NL, Math.floor((lt - tN0) / (3 * AF)) + 1),
      s = Math.min(p * 0.7, h * 0.56);
    for (let i = 0; i < NL; i++) {
      const lx = gx + i * p + (p - s) / 2,
        ly = y + h * 0.08;
      if (i < n) FR(lx, ly, s, s, A('g'));
      else if (i === n && lt >= tN0 - 0.4 && flip(lt, 12)) FR(lx, ly, s, s, A('a'));
      else SR(lx + 1.5, ly + 1.5, s - 3, s - 3, A('a', 0.45), 3);
      const c = i < n ? A('g') : A('a', 0.7);
      T(pad(i + 1), lx + s / 2, ly + s + 4, FB(Math.min(16, h * 0.2), 800), c, 'center', 'top');
    }
  }

  function status([x, y, w, h], lt) {
    const ac = A('a'),
      i = PH.findIndex(p => lt < p[0]),
      [tEnd, en, jp] = PH[i],
      tBeg = i ? PH[i - 1][0] : 0,
      over = en === 'OVER PRESSURE',
      fin = en === 'STABLE',
      k = over ? 'r' : fin ? 'g' : 'a',
      // a phase comes in with one blank drawing; OVER PRESSURE swaps red and black at 2.5 Hz (a large area)
      blank = lt - tBeg < AF * 2 && i > 0,
      inv = over && flip(lt - tBeg, 5);
    SR(x, y, w, h, A(k), 3);
    SR(x + 7, y + 7, w - 14, h - 14, A(k), 2);
    const lw = w * 0.15;
    FR(x + 7, y + 7, lw, h - 14, A(k));
    TI('STATUS', x + 7 + lw / 2, y + h * 0.36, fB('STATUS', lw * 0.8, h * 0.24, 900), '#000', 'center', 'middle');
    TI('状況', x + 7 + lw / 2, y + h * 0.7, FM(Math.min(h * 0.26, lw * 0.35)), '#000', 'center', 'middle', 1, 0.6);
    const ex = x + lw + 26,
      ew = w * 0.5,
      ww = x + w - 14 - ex;
    if (inv) FR(x + lw + 10, y + 10, w - lw - 20, h - 20, A('r'));
    if (!blank) {
      const fs = fit(en, s => FB(s, 900), ew, h * 0.78, 0.84),
        tw = MW(en, FB(fs, 900)) * 0.84,
        jw = Math.min(ww - tw - 40, w * 0.22);
      TI(en, ex, y + h * 0.54, FB(fs, 900), inv ? '#000' : A(k), 'left', 'middle', 0.84);
      let jx = ex + tw;
      if (jw > 40) {
        const jf = fM(jp, jw, h * 0.5);
        TI(jp, ex + tw + 36, y + h * 0.54, jf, inv ? '#000' : A(k), 'left', 'middle', 1, 1);
        jx += 36 + MW(jp, jf);
      }
      // hazard stripes fill the rest of the band while the pressure is over
      const sx0 = jx + 40,
        sw = x + w - 110 - sx0;
      if (over && sw > 30) stripes(sx0, y + 14, sw, h - 28, inv ? '#000' : A('r'), 16, Math.floor(lt * 12) * 8);
    }
    // step counter at the far right
    const sc = pad(Math.min(i + 1, PH.length)) + '/' + pad(PH.length);
    TI(sc, x + w - 16, y + h - 14, FB(Math.min(16, h * 0.17), 800), inv ? '#000' : A(k), 'right', 'alphabetic');
  }

  return flickered({
    dur: tS + 1.9,
    draw(lt) {
      FR(0, 0, W, H, '#000');
      const q = quant(lt, 12),
        d = depth(q);
      once('in', true, () => sfx('stat'));
      once('go', lt >= t0, () => sfx('relay'));
      if (lt >= t0 && lt < tI) once('m' + Math.floor(d / 2), d >= 2, () => chatS('blip', 1300 + d * 70));
      once('seat', lt >= tI, () => sfx('lock'));
      once('lock', lt >= tL, () => sfx('stamp'));
      once('fill', lt >= tF0, () => sfx('chatter'));
      once('pres', lt >= tP0, () => chatS('tick', false));
      if (warn) {
        once('warn', lt >= tP1, () => (sfx('alarm'), sfx('ng')));
        once('vent', lt >= tW1, () => sfx('relay'));
      }
      const nl = lt < tN0 ? 0 : Math.min(NL, Math.floor((lt - tN0) / (3 * AF)) + 1);
      once('n' + nl, nl > 0, () => chatS('relay'));
      once('ok', lt >= tS, () => sfx('ok'));
      const [dw, dh, port] = space(),
        Lo = layout(dw, dh, port);
      header(Lo.head, lt);
      schematic(Lo.schem, lt, q);
      ladder(Lo.lad, lt, q);
      const [rx, ry, rw, rh] = Lo.rows,
        p = rh / 5;
      G.forEach((g, i) => {
        const [st, stc] = rowState(i, lt);
        gauge([rx, ry + i * p, rw, p - 14], g, g.val(q), st, stc, lt);
      });
      lamps([rx, ry + 4 * p, rw, p - 14], lt);
      status(Lo.stat, lt);
      X.restore();
    },
  });
});
