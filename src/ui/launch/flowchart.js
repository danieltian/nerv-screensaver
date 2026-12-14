/* 35 FLOWCHART (the MAGI's procedure diagrams and the support-line board, 17830: boxes joined by lines, drawn flat):
   the start-up as a flow of outlined boxes: 主電源 MAIN POWER → MAGI 承認 → the branch to 音響 SOUND and 音楽 MUSIC
   (each box its checkbox) → 癲癇警告, the whole warning in a red box → the big accent box 起動 LAUNCH, the button.
   The connectors' dashes step slowly toward LAUNCH on twos (still with reduced motion). Left to right on a wide
   screen, a U on a squarer one, top to bottom in portrait. */
import { quant } from '../../core/util.js';
import {
  AUDIO,
  CTA,
  EN,
  FB,
  FM,
  FR,
  JP,
  O,
  RED,
  RM,
  SR,
  TOUCH,
  X,
  fb,
  fitz,
  hit,
  hov,
  key,
  keyW,
  note,
  pen,
  tick,
  tx,
  wd,
} from './kit.js';

const L1 = 'CONTAINS FLASHING LIGHTS',
  L2 = 'AND STROBE EFFECTS';

// a connector through the points P (x0, y0, x1, y1, …), dashed, its dashes stepping toward the end on twos; an
// arrowhead there unless open
function wire(t, P, k, c, open = false) {
  const s = 15 * k,
    n = P.length,
    x2 = P[n - 2],
    y2 = P[n - 1],
    a = Math.atan2(y2 - P[n - 3], x2 - P[n - 4]),
    ca = Math.cos(a),
    sa = Math.sin(a),
    T = RM ? 0 : quant(t, 12);
  pen(c, Math.max(2, 3 * k));
  X.setLineDash([16 * k, 10 * k]);
  X.lineDashOffset = -((T * 15 * k) % (26 * k));
  X.lineCap = 'butt';
  X.lineJoin = 'miter';
  X.beginPath();
  X.moveTo(P[0], P[1]);
  for (let i = 2; i < n - 2; i += 2) X.lineTo(P[i], P[i + 1]);
  // the last point drawn short, at the arrowhead's base
  if (open) X.lineTo(x2, y2);
  else X.lineTo(x2 - ca * s * 0.9, y2 - sa * s * 0.9);
  X.stroke();
  X.setLineDash([]);
  X.lineDashOffset = 0;
  if (open) return;
  X.fillStyle = c;
  X.beginPath();
  X.moveTo(x2, y2);
  X.lineTo(x2 - ca * s - sa * s * 0.55, y2 - sa * s + ca * s * 0.55);
  X.lineTo(x2 - ca * s + sa * s * 0.55, y2 - sa * s - ca * s * 0.55);
  X.closePath();
  X.fill();
}

/* the boxes: m(k) measures one at scale k ({ w, h, … }), draw(x, y, w, h, k) draws it in that place, its content
   centred (and, for the warning and LAUNCH, made larger where the place allows) */

// a step done: its name (Mincho, or mixed with Latin) over its English, outlined
function duo(segs, en) {
  const m = k => {
    const z = 40 * k,
      ez = 17 * k,
      pad = 22 * k,
      P = segs.map(([s, f]) => [s, f(z), wd(s, f(z))]),
      lw = P.reduce((a, p) => a + p[2], 0) + (P.length - 1) * z * 0.22,
      ef = FB(ez, 900),
      ew = wd(en, ef, 1, ez * 0.14);
    return { z, ez, P, lw, ef, w: Math.max(lw, ew) + 2 * pad, h: 2 * pad + z * 0.86 + 13 * k + ez * 0.72 };
  };
  return {
    m,
    draw(x, y, w, h, k) {
      const q = m(k),
        gh = q.z * 0.86 + 13 * k + q.ez * 0.72,
        by = y + (h - gh) / 2 + q.z * 0.86;
      FR(x, y, w, h, '#000');
      SR(x + 1.25, y + 1.25, w - 2.5, h - 2.5, O(), 2.5);
      let xx = x + w / 2 - q.lw / 2;
      for (const [s, f, sw] of q.P) {
        tx(s, xx, by, f, O(), 'left', 'alphabetic');
        xx += sw + q.z * 0.22;
      }
      tx(en, x + w / 2, y + (h + gh) / 2, q.ef, O(0.85), 'center', 'alphabetic', 1, q.ez * 0.14);
    },
  };
}
const PWR = duo([['主電源', z => FM(z)]], 'MAIN POWER'),
  MAGI = duo(
    [
      ['MAGI', z => FB(z * 0.8, 900)],
      ['承認', z => FM(z)],
    ],
    'APPROVED'
  );

// a checkbox as a box of the flow: the square, its name and its key; the whole box is the control
function tog(n, jp, en, kc) {
  const m = k => {
    const z = 26 * k,
      b = 32 * k,
      pad = 18 * k,
      jf = FM(z),
      ef = FB(z * 0.88, 900),
      jw = wd(jp, jf),
      ew = wd(en, ef, 1, z * 0.06),
      kz = 15 * k,
      kw = TOUCH ? 0 : keyW(kc, '', kz) - kz;
    return {
      z,
      b,
      pad,
      jf,
      ef,
      jw,
      ew,
      kz,
      kw,
      w: 2 * pad + b + 13 * k + jw + 9 * k + ew + (kw ? 16 * k + kw : 0),
      h: 2 * pad + b,
    };
  };
  return {
    m,
    draw(x, y, w, h, k) {
      const q = m(k),
        on = AUDIO[n],
        c = O(),
        cy = y + h / 2;
      hit(n, x, y, w, h);
      FR(x, y, w, h, '#000');
      SR(x + 1.25, y + 1.25, w - 2.5, h - 2.5, on ? c : O(0.45), 2.5);
      if (hov(n)) SR(x + 7 * k, y + 7 * k, w - 14 * k, h - 14 * k, c, 1.5);
      // the content's left edge, so it sits centred in a box wider than it
      let lx = x + (w - q.w) / 2 + q.pad;
      tick(on, lx, cy - q.b / 2, q.b, c, '#000');
      if (!on) X.globalAlpha = 0.55;
      lx += q.b + 13 * k;
      tx(jp, lx, cy + q.z * 0.04, q.jf, c, 'left', 'middle');
      lx += q.jw + 9 * k;
      tx(en, lx, cy + q.z * 0.05, q.ef, c, 'left', 'middle', 1, q.z * 0.06);
      X.globalAlpha = 1;
      if (q.kw) key(kc, '', lx + q.ew + 16 * k, cy, q.kz, c);
    },
  };
}
const SND = tog('fx', '音響', 'SOUND', 'S'),
  MUS = tog('mus', '音楽', 'MUSIC', 'M');

// the warning: 癲癇警告 black on a red block (heavy type on red), EPILEPSY WARNING, the line in two; a red frame
const WARN = {
  m(k) {
    const kz = 46 * k,
      kf = FM(kz),
      kw = wd(JP, kf, 1, kz * 0.08) + kz * 0.6,
      kh = kz * 1.36,
      ez = 27 * k,
      ef = FB(ez, 900),
      ew = wd(EN, ef, 1, ez * 0.05),
      lz = 17.5 * k,
      lf = FB(lz, 800),
      lw = Math.max(wd(L1, lf, 1, lz * 0.08), wd(L2, lf, 1, lz * 0.08)),
      pad = 24 * k,
      gh = kh + 17 * k + ez * 0.72 + 15 * k + lz * 0.72 + lz * 1.42;
    return { k, kz, kf, kw, kh, ez, ef, lz, lf, gh, w: Math.max(kw, ew, lw) + 2 * pad, h: gh + 2 * pad };
  },
  draw(x, y, w, h, k) {
    const q0 = this.m(k),
      q = this.m(k * Math.min(1.35, (w - 4 * k) / q0.w, (h - 4 * k) / q0.h)),
      cx = x + w / 2;
    FR(x, y, w, h, '#000');
    SR(x + 1.75, y + 1.75, w - 3.5, h - 3.5, RED, 3.5);
    let yy = y + (h - q.gh) / 2;
    FR(cx - q.kw / 2, yy, q.kw, q.kh, RED);
    tx(JP, cx + q.kz * 0.04, yy + q.kh / 2 + q.kz * 0.05, q.kf, '#000', 'center', 'middle', 1, q.kz * 0.08);
    yy += q.kh + 17 * q.k + q.ez * 0.72;
    tx(EN, cx, yy, q.ef, RED, 'center', 'alphabetic', 1, q.ez * 0.05);
    yy += 15 * q.k + q.lz * 0.72;
    tx(L1, cx, yy, q.lf, RED, 'center', 'alphabetic', 1, q.lz * 0.08);
    tx(L2, cx, yy + q.lz * 1.42, q.lf, RED, 'center', 'alphabetic', 1, q.lz * 0.08);
  },
};

// LAUNCH: the big accent box, 起動 over LAUNCH and the click line, black type; black with an accent frame under the
// pointer
const GO = {
  m(k) {
    const lz = 80 * k,
      kz = lz * 0.86,
      pad = 26 * k,
      cz = 18 * k,
      lw = wd('LAUNCH', FB(lz, 900), 1, lz * 0.03),
      kw = wd('起動', FM(kz), 1, kz * 0.12);
    return {
      lz,
      kz,
      pad,
      cz,
      lw,
      kw,
      gh: kz * 0.88 + 14 * k + lz * 0.74 + 20 * k + cz * 0.72,
      w: Math.max(lw, kw) + 2 * pad,
    };
  },
  draw(x, y, w, h, k) {
    const q0 = this.m(k),
      h0 = q0.gh + 2 * q0.pad,
      q = this.m(k * Math.min(1.7, (w - 6 * k) / q0.w, (h - 6 * k) / h0)),
      on = hov('go'),
      ink = on ? O() : '#000',
      cx = x + w / 2,
      kk = q.lz / 80;
    hit('go', x, y, w, h);
    if (on) {
      FR(x, y, w, h, '#000');
      SR(x + 3, y + 3, w - 6, h - 6, O(), 6);
    } else FR(x, y, w, h, O());
    let yy = y + (h - q.gh) / 2 + q.kz * 0.88;
    tx('起動', cx + q.kz * 0.06, yy, FM(q.kz), ink, 'center', 'alphabetic', 1, q.kz * 0.12);
    yy += 14 * kk + q.lz * 0.74;
    tx('LAUNCH', cx, yy, FB(q.lz, 900), ink, 'center', 'alphabetic', 1, q.lz * 0.03);
    const cz = Math.min(q.cz, fitz(CTA(), fb, w - 2 * q.pad, q.cz, 1, 0.12));
    tx(CTA(), cx, yy + 20 * kk + cz * 0.72, FB(cz, 900), ink, 'center', 'alphabetic', 1, cz * 0.12);
  },
};

// the header: 起動手順 STARTUP SEQUENCE, a flat label; returns its height
function header(x, y, z, right) {
  const jf = FM(z),
    ef = FB(z * 0.6, 900),
    jw = wd('起動手順', jf),
    ew = wd('STARTUP SEQUENCE', ef, 1, z * 0.08),
    bh = z * 1.5;
  FR(x, y, jw + ew + z * 1.4, bh, O());
  tx('起動手順', x + z * 0.45, y + bh / 2 + z * 0.06, jf, '#000', 'left', 'middle');
  tx('STARTUP SEQUENCE', x + z * 0.95 + jw, y + bh / 2 + z * 0.05, ef, '#000', 'left', 'middle', 1, z * 0.08);
  if (right) tx('NERV // MAGI SYSTEM', right, y + bh / 2 + 2, FB(z * 0.55, 800), O(0.8), 'right', 'middle', 1, z * 0.1);
  return bh;
}

// the flow in its places: B the boxes ([x, y, w, h] for each), C the connectors (flat point lists; the one where the
// MUSIC line joins the SOUND line has no arrowhead)
function flow(t, k, B, C) {
  const c = O(0.9);
  C.forEach((P, i) => wire(t, P, k, c, i === 4));
  PWR.draw(...B.P, k);
  MAGI.draw(...B.M, k);
  SND.draw(...B.S, k);
  MUS.draw(...B.U, k);
  WARN.draw(...B.W, k);
  GO.draw(...B.L, k);
}

export function draw(t, { w, h, port }) {
  const m = port ? 48 : 56,
    nz = port ? 18 : 15,
    hz = port ? 30 : 26,
    top = m + header(m, m, hz, port ? 0 : w - m) + (port ? 44 : 34),
    bot = h - m - nz * 2.3 - (port ? 44 : 34),
    AW = w - 2 * m,
    AH = bot - top;
  note(w / 2, h - m - nz * 1.45, AW, nz, O(0.6), 'center');
  const M1 = k => {
    const P = PWR.m(k),
      Mg = MAGI.m(k),
      S = SND.m(k),
      U = MUS.m(k);
    return { P, Mg, S, U, B: Math.max(S.w, U.w), sh: S.h, Wn: WARN.m(k), L: GO.m(k) };
  };
  const q1 = M1(1);
  if (port) {
    // top to bottom: the two steps, the two checkboxes side by side, the warning, LAUNCH the whole width
    const G = 36,
      Av = 56,
      sw = Math.max(q1.P.w, q1.Mg.w) * 1.15,
      wide = Math.max(2 * q1.B + G, q1.Wn.w, q1.L.w, sw),
      tall = q1.P.h + q1.Mg.h + q1.sh + q1.Wn.h + q1.L.gh + 2 * q1.L.pad + 4 * Av,
      k = Math.min(1.5, AW / wide, AH / tall),
      q = M1(k),
      SW = Math.max(q.B, (AW * 0.92 - G * k) / 2),
      PW = Math.max(q.P.w, q.Mg.w) * 1.15,
      WW = Math.max(q.Wn.w, Math.min(AW, 2 * SW + G * k)),
      ph = Math.max(q.P.h, q.Mg.h),
      L0 = q.L.gh + 2 * q.L.pad,
      spare = Math.max(0, AH - (2 * ph + q.sh + q.Wn.h + L0 + 4 * Av * k)),
      av = Av * k + Math.min(spare * 0.5, 50 * k * 4) / 4,
      LH = L0 + Math.min(spare - (av - Av * k) * 4, L0 * 0.9),
      cx = w / 2,
      pT = top + Math.max(0, (AH - (2 * ph + q.sh + q.Wn.h + LH + 4 * av)) / 2),
      mT = pT + ph + av,
      sT = mT + ph + av,
      wT = sT + q.sh + av,
      lT = wT + q.Wn.h + av,
      scx = cx - (G * k) / 2 - SW / 2,
      mcx = cx + (G * k) / 2 + SW / 2,
      sy = mT + ph + av / 2,
      my = sT + q.sh + av / 2;
    return flow(
      t,
      k,
      {
        P: [cx - PW / 2, pT, PW, ph],
        M: [cx - PW / 2, mT, PW, ph],
        S: [cx - (G * k) / 2 - SW, sT, SW, q.sh],
        U: [cx + (G * k) / 2, sT, SW, q.sh],
        W: [cx - WW / 2, wT, WW, q.Wn.h],
        L: [cx - AW / 2, lT, AW, LH],
      },
      [
        [cx, pT + ph, cx, mT],
        [cx, mT + ph, cx, sy, scx, sy, scx, sT],
        [cx, mT + ph, cx, sy, mcx, sy, mcx, sT],
        [scx, sT + q.sh, scx, my, cx, my, cx, wT],
        [mcx, sT + q.sh, mcx, my, cx, my],
        [cx, wT + q.Wn.h, cx, lT],
      ]
    );
  }
  const A1 = 62, // the connectors' least length
    BG = 26, // the gap between the two checkboxes
    // one row or a U, whichever comes out larger (the row unless the U is a fifth larger)
    L1 = q1.L.gh + 2 * q1.L.pad,
    AB = 56, // the U's stub at the right where the two checkboxes' lines join
    VG = 90, // the U's gap between its rows
    kRow = Math.min(
      1.45,
      AW / (q1.P.w + q1.Mg.w + q1.B + q1.Wn.w + q1.L.w * 1.1 + 4 * A1),
      AH / Math.max(L1, 2 * q1.sh + BG, q1.Wn.h)
    ),
    kU = Math.min(
      1.6,
      AW / (Math.max(q1.P.w + q1.Mg.w + q1.B + 2 * A1, q1.L.w * 1.2 + q1.Wn.w + A1) + AB),
      AH / (Math.max(q1.P.h, q1.Mg.h, 2 * q1.sh + BG) + VG + Math.max(L1, q1.Wn.h))
    );
  if (kRow >= kU * 0.8) {
    // left to right in one row
    const k = kRow,
      q = M1(k),
      ph = Math.max(q.P.h, q.Mg.h),
      LW = q.L.w * 1.1,
      LH = Math.max(q.L.gh + 2 * q.L.pad, 2 * q.sh + BG * k + 40 * k, q.Wn.h * 1.15),
      used = q.P.w + q.Mg.w + q.B + q.Wn.w + LW,
      A = Math.min(A1 * k * 1.9, (AW - used) / 4),
      cy = top + AH / 2,
      pX = (w - used - 4 * A) / 2,
      mX = pX + q.P.w + A,
      bX = mX + q.Mg.w + A,
      wX = bX + q.B + A,
      lX = wX + q.Wn.w + A,
      sY = cy - (BG * k) / 2 - q.sh / 2,
      uY = cy + (BG * k) / 2 + q.sh / 2,
      sx = mX + q.Mg.w + A / 2,
      mx = bX + q.B + A / 2;
    return flow(
      t,
      k,
      {
        P: [pX, cy - ph / 2, q.P.w, ph],
        M: [mX, cy - ph / 2, q.Mg.w, ph],
        S: [bX, sY - q.sh / 2, q.B, q.sh],
        U: [bX, uY - q.sh / 2, q.B, q.sh],
        W: [wX, cy - q.Wn.h / 2, q.Wn.w, q.Wn.h],
        L: [lX, cy - LH / 2, LW, LH],
      },
      [
        [pX + q.P.w, cy, mX, cy],
        [mX + q.Mg.w, cy, sx, cy, sx, sY, bX, sY],
        [mX + q.Mg.w, cy, sx, cy, sx, uY, bX, uY],
        [bX + q.B, sY, mx, sY, mx, cy, wX, cy],
        [bX + q.B, uY, mx, uY, mx, cy],
        [wX + q.Wn.w, cy, lX, cy],
      ]
    );
  }
  // a U: the steps and the checkboxes along the top, down at the right into the warning, back left to LAUNCH
  const k = kU,
    q = M1(k),
    ph = Math.max(q.P.h, q.Mg.h),
    R1H = Math.max(ph, 2 * q.sh + BG * k),
    LW0 = q.L.w * 1.2,
    D = Math.max(q.P.w + q.Mg.w + q.B + 2 * A1 * k, LW0 + q.Wn.w + A1 * k) + AB * k,
    spareH = Math.max(0, AH - (R1H + VG * k + Math.max(q.L.gh + 2 * q.L.pad, q.Wn.h))),
    vg = VG * k + Math.min(spareH * 0.4, 80 * k),
    LH = Math.max(q.L.gh + 2 * q.L.pad, q.Wn.h) + Math.min(spareH * 0.3, 120 * k),
    R2H = Math.max(LH, q.Wn.h),
    y0 = top + (AH - (R1H + vg + R2H)) / 2,
    x0 = (w - D) / 2,
    cy1 = y0 + R1H / 2,
    cy2 = y0 + R1H + vg + R2H / 2,
    bR = x0 + D - AB * k, // the checkboxes' and the warning's right edge
    A = (bR - q.B - x0 - q.P.w - q.Mg.w) / 2,
    mX = x0 + q.P.w + A,
    bX = bR - q.B,
    sY = cy1 - (BG * k) / 2 - q.sh / 2,
    uY = cy1 + (BG * k) / 2 + q.sh / 2,
    sx = mX + q.Mg.w + A / 2,
    jx = bR + AB * k * 0.6,
    wX = bR - q.Wn.w,
    LW = Math.max(LW0, Math.min(wX - x0 - A1 * k * 1.4, LW0 * 1.25));
  flow(
    t,
    k,
    {
      P: [x0, cy1 - ph / 2, q.P.w, ph],
      M: [mX, cy1 - ph / 2, q.Mg.w, ph],
      S: [bX, sY - q.sh / 2, q.B, q.sh],
      U: [bX, uY - q.sh / 2, q.B, q.sh],
      W: [wX, cy2 - q.Wn.h / 2, q.Wn.w, q.Wn.h],
      L: [x0, cy2 - LH / 2, LW, LH],
    },
    [
      [x0 + q.P.w, cy1, mX, cy1],
      [mX + q.Mg.w, cy1, sx, cy1, sx, sY, bX, sY],
      [mX + q.Mg.w, cy1, sx, cy1, sx, uY, bX, uY],
      [bR, sY, jx, sY, jx, cy2, bR, cy2],
      [bR, uY, jx, uY],
      [wX, cy2, x0 + LW, cy2],
    ]
  );
}
