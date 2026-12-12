import { H, W, X, retarget } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { flickered, FR, L, SR, seven, stripes } from '../core/draw.js';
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
  INK = '#000';

/* The field: a spectrum from top to bottom, as the 1995 monitors' gradient bezels run (battery's bezel, schematic's
   plate), one per era: tv warm red through yellow and green to blue, eoe darker and redder, Rebuild magenta to violet. */
const SPEC = {
  tv: [
    [0, '#c8281a'],
    [0.16, '#ff6a1a'],
    [0.36, '#f2b628'],
    [0.54, '#a6d23c'],
    [0.72, '#3fb878'],
    [0.88, '#2c8ed0'],
    [1, '#3058d0'],
  ],
  eoe: [
    [0, '#9c0a1a'],
    [0.2, '#e8301a'],
    [0.42, '#ff8a1a'],
    [0.6, '#e6c23a'],
    [0.78, '#6cb84e'],
    [1, '#2a8a8a'],
  ],
  rb: [
    [0, '#b0104c'],
    [0.2, '#ff3a5a'],
    [0.42, '#ff9a30'],
    [0.6, '#d6e040'],
    [0.78, '#40d0b0'],
    [1, '#6a50ff'],
  ],
};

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
/* The windows cut into the field. Landscape, four columns: the instrument rows stacked down the left, the plug
   section and the depth ladder full height in the middle, and on the right the title printed on the field, the
   state window and the nerve-link lamps. Portrait: the title and the state window across the top, plug and ladder
   side by side, the rows two by two, the lamps in a row at the foot. */
function layout(dw, dh, port) {
  if (!port) {
    const M = 40,
      G = 28,
      av = dw - 2 * M - 3 * G,
      hh = dh - 2 * M,
      wL = av * 0.36,
      wP = av * 0.2,
      wD = av * 0.14,
      wR = av - wL - wP - wD,
      px = M + wL + G,
      lx = px + wP + G,
      rx = lx + wD + G,
      gh = (hh - 3 * G) / 4,
      th = Math.round(hh * 0.3),
      sh = Math.round(hh * 0.28);
    return {
      M,
      rows: [0, 1, 2, 3].map(i => [M, M + i * (gh + G), wL, gh]),
      schem: [px, M, wP, hh],
      lad: [lx, M, wD, hh],
      head: [rx, M, wR, th],
      stat: [rx, M + th + G, wR, sh],
      lamps: [rx, M + th + sh + 2 * G, wR, hh - th - sh - 2 * G],
    };
  }
  const M = 36,
    G = 24,
    w = dw - 2 * M,
    th = clamp(dh * 0.11, 150, 200),
    sh = clamp(dh * 0.095, 118, 170),
    gh = clamp(dh * 0.095, 118, 170),
    lh = clamp(dh * 0.085, 100, 130),
    mh = dh - (2 * M + th + sh + 2 * gh + lh + 5 * G),
    y1 = M + th + G,
    y2 = y1 + sh + G,
    y3 = y2 + mh + G,
    pw = Math.round(w * 0.56),
    gw = (w - G) / 2;
  return {
    M,
    head: [M, M, w, th],
    stat: [M, y1, w, sh],
    schem: [M, y2, pw, mh],
    lad: [M + pw + G, y2, w - pw - G, mh],
    rows: [0, 1, 2, 3].map(i => [M + (i % 2) * (gw + G), y3 + Math.floor(i / 2) * (gh + G), gw, gh]),
    lamps: [M, y3 + 2 * gh + 2 * G, w, lh],
  };
}
const inset = ([x, y, w, h], p) => [x + p, y + p, w - 2 * p, h - 2 * p];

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
   shot. Laid out as a colour-field frame (like battery and schematic): a spectrum fills the screen and every
   instrument is a black window cut into it. The plug's cross-section dropping into its socket and the INSERTION
   DEPTH ladder stand full height; the LCL instrument rows (fill, pressure, O2, temperature) are windows of their
   own; the title, unit and elapsed clock are printed on the field in black; the phase shows in a state window; the
   eight nerve-link lamps are eight small windows.
   The arc: insertion runs (depth counts up on twos, easing into the seat), the collar plates close and the plug
   LOCKs, LCL fills the capsule, pressure climbs to its mark (in about 45 % of showings it overshoots into the red,
   OVER PRESSURE: the state window and the field swap red and black at 2.5 Hz, and it vents back), the eight
   nerve-link lamps light one every 3 anime frames, and the board settles on STABLE. Every readout steps on the
   anime-frame grid. The field, the windows and everything in them that does not move are one cached layer. */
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
  const phase = lt => {
    const i = PH.findIndex(p => lt < p[0]);
    return { i, en: PH[i][1], jp: PH[i][2], tBeg: i ? PH[i - 1][0] : 0 };
  };

  /* ---- parts, each in design units. S: the static pass (drawn once into the layer), else the moving parts ---- */
  // the title, printed on the field: ENTRY PLUG, its Japanese, the unit tag (a small window) and the elapsed clock
  function header([x, y, w, h], lt, S) {
    const wide = w > h * 3,
      bw = wide ? w * 0.6 : w,
      t1 = 'ENTRY PLUG',
      j1 = 'エントリープラグ 挿入',
      j2 = 'INSERTION // LCL CONTROL',
      tb = wide ? [x + w * 0.66, y, w * 0.34, h * 0.42] : [x, y + h * 0.7, w * 0.34, h * 0.3],
      ch = wide ? Math.min(h * 0.36, (w * 0.34) / 4.8) : Math.min(h * 0.24, (w * 0.6) / 4.8);
    if (S) {
      const f1 = fit(t1, s => FB(s, 900), bw, wide ? h * 0.42 : h * 0.3, 0.82);
      TI(t1, x, y + (wide ? h * 0.24 : h * 0.15), FB(f1, 900), INK, 'left', 'middle', 0.82);
      TI(
        j1,
        x,
        y + (wide ? h * 0.62 : h * 0.41),
        fM(j1, bw * 0.92, wide ? h * 0.22 : h * 0.15),
        INK,
        'left',
        'middle',
        1,
        1
      );
      TI(
        j2,
        x + 2,
        y + (wide ? h * 0.88 : h * 0.57),
        fC(j2, bw * 0.9, wide ? h * 0.13 : h * 0.085),
        INK,
        'left',
        'middle'
      );
      // the unit tag: a small window
      const [ux, uy, uw, uh] = tb,
        tg = 'EVA-' + unit;
      FR(ux, uy, uw, uh, '#000');
      SR(ux + 1.5, uy + 1.5, uw - 3, uh - 3, A('a'), 3);
      TI('UNIT', ux + 10, uy + uh * 0.24, FB(Math.min(16, uh * 0.2), 800), A('a'), 'left', 'middle');
      TI(tg, ux + uw / 2, uy + uh * 0.62, fB(tg, uw * 0.84, uh * 0.5, 900), A('a'), 'center', 'middle');
      return;
    }
    // the elapsed clock (mm:ss:af), black segments on the field
    const f = Math.floor(lt * 24),
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
    seven(clk, x + w, wide ? y + h * 0.56 : y + h * 0.74, ch, INK, 'rgba(0,0,0,0)', 'right');
  }

  function schematic([x, y, w, h], lt, q, S) {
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
    if (S) {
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
      X.restore();
      return;
    }
    X.save();
    X.beginPath();
    X.rect(x + 2, y + 44, w - 4, h - 46);
    X.clip();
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
      ls = Math.min(
        18,
        fit(lab, s => FB(s), x + w - lx - 14, 99)
      );
    TI(lab, lx + 14, tyy, FB(ls, 800), locked ? A('g') : A('r'), 'left', 'middle');
  }

  function ladder([x, y, w, h], lt, q, S) {
    const ac = A('a'),
      locked = lt >= tL,
      d = depth(q),
      hb = Math.min(78, h * 0.12),
      sy0 = y + hb + 30,
      rh = Math.max(60, Math.min(h * 0.2, 150)),
      sh = y + h - rh - 18 - sy0,
      rx = x + Math.max(48, w * 0.3),
      yd = v => sy0 + (v / DMAX) * sh,
      fs = Math.min(18, sh / 22),
      cx0 = rx + 8,
      cw = Math.min(w * 0.17, 40),
      bp = sh / 40,
      by = y + h - rh,
      nh = Math.min(rh * 0.56, (w - 44) / 2.9);
    if (S) {
      SR(x, y, w, hb, ac, 3);
      TI('挿入深度', x + 12, y + hb * 0.46, fM('挿入深度', w - 24, hb * 0.41), ac, 'left', 'middle', 1, 0.8);
      TI('INSERTION DEPTH', x + 12, y + hb * 0.82, fC('INSERTION DEPTH', w - 24, hb * 0.26), ac, 'left', 'middle');
      // the ruler: a tick every 0.4 m, labelled every 2 m
      X.strokeStyle = ac;
      X.lineWidth = 2.5;
      L(rx, sy0, rx, sy0 + sh);
      for (let i = 0; i <= 40; i++) {
        const yy = yd(i * 0.4),
          mj = i % 5 === 0;
        L(rx - (mj ? 16 : 8), yy, rx, yy);
        if (mj) TI(pad(i * 0.4), rx - 22, yy, FB(fs, 800), ac, 'right', 'middle');
      }
      // the column's dim blocks
      for (let i = 0; i < 40; i++) SR(cx0 + 1, sy0 + i * bp + 2, cw - 2, bp - 4, A('a', 0.28), 1);
      // the readout's box
      SR(x, by, w, rh, ac, 3);
      TI('DEPTH', x + 10, by + 20, FB(16, 800), ac, 'left', 'middle');
      TI('m', x + w - 10, by + rh - 12, FB(Math.min(28, rh * 0.32), 900), ac, 'right', 'alphabetic');
      return;
    }
    // the lit column, one block per 0.4 m, whole blocks only
    const nb = Math.floor((d + 1e-6) / 0.4);
    if (nb) {
      X.fillStyle = locked ? A('g') : ac;
      X.beginPath();
      for (let i = 0; i < nb; i++) X.rect(cx0, sy0 + i * bp + 1.5, cw, bp - 3);
      X.fill();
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
    segNum(d.toFixed(2).padStart(5, '0'), x + w - 40, by + rh * 0.3, nh, locked ? A('g') : A('w'));
  }

  // one instrument row: label block | segmented bar with scale and target | readout
  function gauge([x, y, w, h], g, v, st, stc, lt, S) {
    const ac = A('a'),
      lw = w * 0.28,
      vw = w * 0.25,
      gx = x + lw + 14,
      gw = w - lw - vw - 28,
      N = 25,
      by = y + h * 0.3,
      bh = h * 0.36,
      bp = gw / N;
    if (S) {
      SR(x, y, lw, h, ac, 3);
      // three lines: the name, its Japanese, and (drawn each frame) the row's state
      const es = Math.min(
        h * 0.22,
        fit(g.en, s => FB(s, 800), lw - 20, 99, 0.86)
      );
      TI(g.en, x + 10, y + h * 0.2, FB(es, 800), ac, 'left', 'middle', 0.86);
      TI(g.jp, x + 10, y + h * 0.5, fM(g.jp, lw - 20, h * 0.26), ac, 'left', 'middle', 1, 0.6);
      for (let i = 0; i < N; i++) {
        const red = g.red != null && (i + 1) / N > g.red / g.max;
        SR(gx + i * bp + 2, by + 1, bp - 4, bh - 2, red ? A('r', 0.6) : A('a', 0.25), red ? 1.5 : 1);
      }
      // the scale under the bar and the target pointer over it
      X.strokeStyle = A('a', 0.8);
      X.lineWidth = 2;
      const sy = by + bh + 4,
        sf = Math.min(15, h * 0.13);
      for (let k = 0; k <= 4; k++) {
        const sx = gx + (gw * k) / 4;
        L(sx, sy, sx, sy + 7);
        if (h > 60) TI(String(Math.round((g.max * k) / 4)), sx, sy + 9, FB(sf, 800), A('a', 0.8), 'center', 'top');
      }
      const tx = gx + (gw * g.tgt) / g.max;
      X.fillStyle = A('w');
      X.beginPath();
      X.moveTo(tx, by - 3);
      X.lineTo(tx - 8, by - 15);
      X.lineTo(tx + 8, by - 15);
      X.closePath();
      X.fill();
      TI(g.u, x + w - 6, y + h * 0.96, FB(Math.min(16, h * 0.18), 800), ac, 'right', 'bottom');
      return;
    }
    // the lit part of the bar
    const lit = Math.floor((clamp(v / g.max, 0, 1) + 1e-6) * N);
    for (let i = 0; i < lit; i++) {
      const red = g.red != null && (i + 1) / N > g.red / g.max;
      FR(gx + i * bp + 1.5, by, bp - 3, bh, red ? A('r') : stc === 'g' ? A('g') : ac);
    }
    // status word at the foot of the label block (small, so it may blink fast)
    if (st) {
      const ss = Math.min(22, h * 0.2),
        sx = x + 10,
        sy = y + h * 0.8;
      if (st !== 'OVER') T(st, sx, sy, FB(ss, 900), A(stc), 'left', 'middle');
      else if (flip(lt, 12)) {
        FR(sx - 4, sy - ss * 0.7, ss * 3.4, ss * 1.4, A('r'));
        T(st, sx - 4 + ss * 1.7, sy, FB(ss, 900), '#000', 'center', 'middle');
      }
    }
    // the readout: seven-segment value, the unit under it
    const rx = x + w,
      nh = Math.min(h * 0.56, (vw - 10) / (DW(g.fmt(v).replace('.', '').length, 1) + 0.3));
    segNum(g.fmt(v), rx - 6, y + h * 0.1, nh, stc === 'r' && flip(lt, 6) ? A('r') : A(stc === 'a' ? 'w' : stc));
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

  // the nerve-link lamps: their label printed on the field, each lamp a small window (2 rows of 4, or one row of 8)
  function lampGeo([x, y, w, h]) {
    const row = w > h * 3,
      lw = row ? Math.min(w * 0.22, 200) : w,
      lh = row ? h : Math.min(64, h * 0.22),
      gx = row ? x + lw + 16 : x,
      gy = row ? y : y + lh + 10,
      cols = row ? 8 : 4,
      rows = row ? 1 : 2,
      g = 14,
      p = Math.min((x + w - gx + g) / cols, (y + h - gy + g) / rows),
      s = p - g,
      // the cells' block, right-aligned and centred in the height left
      ox = x + w - (cols * p - g) - gx,
      oy = (y + h - gy - (rows * p - g)) / 2;
    return {
      row,
      lw,
      lh,
      cells: Array.from({ length: NL }, (_, i) => [gx + ox + (i % cols) * p, gy + oy + Math.floor(i / cols) * p, s]),
    };
  }
  function lamps(box, lt, S) {
    const [x, y, w] = box,
      lg = lampGeo(box);
    if (S) {
      const en = 'NERVE LINK',
        jp = '神経接続',
        fs = fit(en, s => FB(s, 900), lg.lw * (lg.row ? 0.96 : 0.56), lg.lh * (lg.row ? 0.36 : 0.7), 0.86),
        f = FB(fs, 900);
      if (lg.row) {
        TI(en, x, y + lg.lh * 0.3, f, INK, 'left', 'middle', 0.86);
        TI(jp, x, y + lg.lh * 0.7, fM(jp, lg.lw * 0.9, lg.lh * 0.32), INK, 'left', 'middle', 1, 0.8);
      } else {
        TI(en, x, y + lg.lh * 0.5, f, INK, 'left', 'middle', 0.86);
        TI(jp, x + w, y + lg.lh * 0.52, fM(jp, w * 0.36, lg.lh * 0.66), INK, 'right', 'middle', 1, 0.8);
      }
      lg.cells.forEach(([cx, cy, s], i) => {
        FR(cx, cy, s, s, '#000');
        SR(cx + 1.5, cy + 1.5, s - 3, s - 3, A('a', 0.55), 3);
        TI(pad(i + 1), cx + s / 2, cy + s - 8, FB(Math.min(16, s * 0.2), 800), A('a', 0.7), 'center', 'bottom');
      });
      return;
    }
    const n = lt < tN0 ? 0 : Math.min(NL, Math.floor((lt - tN0) / (3 * AF)) + 1);
    lg.cells.forEach(([cx, cy, s], i) => {
      const fz = Math.min(16, s * 0.2);
      if (i < n) {
        FR(cx + 7, cy + 7, s - 14, s - 14, A('g'));
        T(pad(i + 1), cx + s / 2, cy + s - 8, FB(fz, 800), '#000', 'center', 'bottom');
      } else if (i === n && lt >= tN0 - 0.4 && flip(lt, 12)) FR(cx + 7, cy + 7, s - 14, s * 0.5, A('a'));
    });
  }

  // the state window: STATUS / 状況 heading with the step count, then the phase in giant words
  function state([x, y, w, h], lt) {
    const { i, en, jp, tBeg } = phase(lt),
      over = en === 'OVER PRESSURE',
      fin = en === 'STABLE',
      k = over ? 'r' : fin ? 'g' : 'a',
      // a phase comes in with one blank drawing; OVER PRESSURE swaps red and black at 2.5 Hz (a large area)
      blank = lt - tBeg < AF * 2 && i > 0,
      inv = over && flip(lt - tBeg, 5),
      c = inv ? '#000' : A(k),
      hs = Math.min(h * 0.24, 44),
      line = w > h * 3; // one line (portrait) or stacked (landscape)
    FR(x, y, w, h, inv ? A('r') : '#000');
    FR(x, y, w, hs, inv ? '#000' : A(k));
    const hf = FB(hs * 0.56, 900),
      hc = inv ? A('r') : '#000';
    TI('STATUS', x + 12, y + hs * 0.54, hf, hc, 'left', 'middle', 0.9);
    TI('状況', x + 22 + MW('STATUS', hf) * 0.9, y + hs * 0.56, FM(hs * 0.62), hc, 'left', 'middle', 1, 0.6);
    const sc = pad(Math.min(i + 1, PH.length)) + '/' + pad(PH.length);
    T(sc, x + w - 12, y + hs * 0.56, FB(hs * 0.5, 800), hc, 'right', 'middle');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    if (blank) return;
    const by = y + hs,
      bh = h - hs;
    let sx0, sy, sht;
    if (line) {
      const fs = fit(en, s => FB(s, 900), w * 0.56, bh * 0.66, 0.84),
        tw = MW(en, FB(fs, 900)) * 0.84;
      TI(en, x + 18, by + bh * 0.53, FB(fs, 900), c, 'left', 'middle', 0.84);
      const jw = Math.min(w - tw - 70, w * 0.24),
        jf = fM(jp, Math.max(20, jw), bh * 0.5);
      if (jw > 40) TI(jp, x + tw + 44, by + bh * 0.54, jf, c, 'left', 'middle', 1, 1);
      sx0 = x + tw + 44 + (jw > 40 ? MW(jp, jf) : 0) + 30;
      sy = by + 14;
      sht = bh - 28;
    } else {
      const fs = fit(en, s => FB(s, 900), w - 36, bh * 0.38, 0.84);
      TI(en, x + 18, by + bh * 0.34, FB(fs, 900), c, 'left', 'middle', 0.84);
      const jf = fM(jp, w * 0.5, bh * 0.26);
      TI(jp, x + 18, by + bh * 0.72, jf, c, 'left', 'middle', 1, 1);
      sx0 = x + 18 + MW(jp, jf) + 30;
      sy = by + bh * 0.58;
      sht = bh * 0.3;
    }
    // hazard stripes fill the rest while the pressure is over
    const sw = x + w - 14 - sx0;
    if (over && sw > 30) stripes(sx0, sy, sw, sht, inv ? '#000' : A('r'), 16, Math.floor(lt * 12) * 8);
  }

  function parts(Lo, lt, q, S) {
    header(Lo.head, lt, S);
    schematic(inset(Lo.schem, 6), lt, q, S);
    ladder(inset(Lo.lad, 12), lt, q, S);
    G.forEach((g, i) => {
      const [st, stc] = rowState(i, lt);
      gauge(inset(Lo.rows[i], 12), g, S ? 0 : g.val(q), st, stc, lt, S);
    });
    lamps(Lo.lamps, lt, S);
    if (!S) state(Lo.stat, lt);
  }

  /* ---- the cached layer: the field (the spectrum, or flat red on OVER PRESSURE's other cels), the windows and the
     still parts of every instrument; rebuilt when the size, era or fonts change ---- */
  const slots = [0, 1].map(() => ({ c: document.createElement('canvas'), k: '' }));
  function drawStatic(alarm) {
    if (alarm) FR(0, 0, W, H, A('r'));
    else {
      const gr = X.createLinearGradient(0, 0, 0, H);
      (SPEC[E.id] || SPEC.tv).forEach(([p, c]) => gr.addColorStop(p, c));
      FR(0, 0, W, H, gr);
    }
    const [dw, dh, port] = space(),
      Lo = layout(dw, dh, port),
      M = Lo.M;
    // dashes along the field's top and bottom edges, as on battery's bezel
    for (let xx = M; xx < dw - M - 18; xx += 26) {
      FR(xx, M * 0.42, 10, 4, A('g'));
      FR(xx + 14, M * 0.42, 4, 4, A('g'));
      FR(xx, dh - M * 0.42 - 4, 14, 4, A('g'));
    }
    for (const r of [Lo.schem, Lo.lad, ...Lo.rows]) {
      FR(r[0], r[1], r[2], r[3], '#000');
      SR(r[0] + 1.5, r[1] + 1.5, r[2] - 3, r[3] - 3, A('a'), 3);
    }
    parts(Lo, 0, 0, true);
    X.restore();
  }
  function layer(alarm) {
    const ly = slots[alarm ? 1 : 0],
      c = X.canvas,
      key = `${c.width}x${c.height}/${W}x${H}/${E.id}/${fontKey()}`;
    if (ly.c.width !== c.width || ly.c.height !== c.height) {
      ly.c.width = c.width;
      ly.c.height = c.height;
      ly.k = '';
    }
    if (ly.k !== key) {
      const g = ly.c.getContext('2d'),
        back = retarget(g, W, H);
      try {
        // no clear: the field covers the whole frame
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        drawStatic(alarm);
      } finally {
        back();
      }
      ly.k = key;
    }
    return ly.c;
  }

  return flickered({
    dur: tS + 1.9,
    draw(lt) {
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
      // OVER PRESSURE: the field goes red on the cels where the state window is black, so the two swap
      const ph = phase(lt),
        alarm = ph.en === 'OVER PRESSURE' && !flip(lt - ph.tBeg, 5);
      X.drawImage(layer(alarm), 0, 0, W, H);
      const [dw, dh, port] = space();
      parts(layout(dw, dh, port), lt, q, false);
      X.restore();
    },
  });
});
