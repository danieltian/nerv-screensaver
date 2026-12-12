import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, CEL, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, TS, fit, fontKey } from '../core/type.js';
import { FR, SR, chevrons, flickered, seven, stripes } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

const AF = 1 / 24,
  fr = t => Math.round(t * 24) * AF; // snapped to the anime-frame grid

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

/* An adaptive design space: 900 units on the short side, the long side following the window's shape (clamped). The
   offset is whole device pixels, so the board layer and cached chips land on the pixel grid. X.restore() after. */
function space() {
  const a = W / H,
    port = a < 1,
    dw = port ? 900 : clamp(900 * a, 1200, 1900),
    dh = port ? clamp(900 / a, 1200, 1800) : 900,
    s = Math.min(W / dw, H / dh),
    k0 = X.getTransform().a || 1;
  X.save();
  X.translate(Math.round(((W - dw * s) / 2) * k0) / k0, Math.round(((H - dh * s) / 2) * k0) / k0);
  X.scale(s, s);
  return [dw, dh, port];
}
// copies the opaque board layer 1:1 onto the device pixels and blacks out the rest of the canvas (this replaces the
// full-screen clear)
function blit(lay) {
  const m = X.getTransform(),
    ox = Math.round(m.e),
    oy = Math.round(m.f),
    cw = X.canvas.width,
    ch = X.canvas.height,
    lw = lay.width,
    lh = lay.height;
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.fillStyle = '#000';
  if (ox > 0) X.fillRect(0, 0, ox, ch);
  if (ox + lw < cw) X.fillRect(ox + lw, 0, cw - ox - lw, ch);
  if (oy > 0) X.fillRect(0, 0, cw, oy);
  if (oy + lh < ch) X.fillRect(0, oy + lh, cw, ch - oy - lh);
  X.drawImage(lay, ox, oy);
  X.restore();
}
/* seven-segment readouts through a cache of digit pictures at device resolution (seven()'s segment paths are the
   dearest small thing on a board); '.', ':' and '-' are plain rectangles */
function digits() {
  const m = new Map();
  let key = '',
    k = 1;
  function chip(id, w, h, draw) {
    const kk = X.getTransform().a || 1,
      sk = [W, H, kk.toFixed(4), E.id].join('|');
    if (sk !== key) {
      m.clear();
      key = sk;
      k = kk;
    }
    let c = m.get(id);
    if (!c) {
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k) + 2);
      cv.height = Math.max(1, Math.ceil(h * k) + 2);
      const o = cv.getContext('2d'),
        back = retarget(o, W, H);
      try {
        o.setTransform(k, 0, 0, k, 1, 1);
        draw();
      } finally {
        back();
      }
      if (m.size > 500) m.clear();
      c = cv;
      m.set(id, c);
    }
    return c;
  }
  return function num7(str, x, y, h, on, al = 'left') {
    const off = CEL() ? 'rgba(0,0,0,0)' : A('a', 0.07),
      dw = h * 0.52,
      sp = h * 0.14,
      pw = h * 0.2,
      cw = h * 0.3,
      wOf = c => (c === '.' ? pw : c === ':' ? cw : dw) + sp;
    let tw = -sp;
    for (const c of str) tw += wOf(c);
    let px = al === 'right' ? x - tw : al === 'center' ? x - tw / 2 : x;
    for (const c of str) {
      if (c === '.') FR(px + pw * 0.15, y + h - pw * 0.75, pw * 0.6, pw * 0.6, on);
      else if (c === ':') {
        const q = h * 0.1;
        FR(px + cw / 2 - q / 2 + h * 0.02, y + h * 0.28, q, q, on);
        FR(px + cw / 2 - q / 2 - h * 0.02, y + h * 0.66, q, q, on);
      } else if (c === '-') FR(px + dw * 0.12, y + h / 2 - h * 0.08, dw * 0.76, h * 0.16, on);
      else if (c !== ' ') {
        const cv = chip(['d', c, h.toFixed(2), on, off].join('|'), h * 0.75, h, () => seven(c, 0, 0, h, on, off));
        X.drawImage(cv, (Math.round(px * k) - 1) / k, (Math.round(y * k) - 1) / k, cv.width / k, cv.height / k);
      }
      px += wOf(c);
    }
    return tw;
  };
}

/* Umbilical cable (アンビリカルケーブル). Not in the reference videos: an original screen in the 1995 monitors'
   vocabulary, the power cable that feeds a unit in the field. The field map (contour rings, a river, a grid) with the
   planned cable route from the power station, a mark every 200 m, four junction boxes and a spare power socket; the
   paid-out cable is lit, power chevrons run along it on twos and the UNIT tag rides its end. The cable reel (spokes
   stepping round with the payout, the wound cable shrinking), its payout / remaining / speed readouts and brake lamp;
   the tension strip chart with its warning and limit lines; the connector face with nine pins, the lock and
   power-source lamps, voltage and current; the unit's clock and the internal-power clock. A status block names the
   phase.
   The arrangement is a split (2026-12-11, "vary the layout"): the field map and the connector are two displays of
   equal weight side by side (stacked in portrait), with the reel and the tension chart in a narrow column between
   them (the chart's time running down it, now at the top; a row in portrait, the chart across). The title, the
   unit's clock, the ACTIVE TIME clock and the status are one plate set into the connector display's bottom-right
   corner, the screen's corner.
   The arc: POWER FEED NORMAL while the cable pays out; the cable snags behind the unit, the reel brakes and the
   tension climbs through WARN into OVER (TENSION WARNING, the status block swapping red ↔ black at 2.5 Hz). Then one
   of three endings (?v=cut|purge|reconnect pins one): the cable parts at the snag (CABLE SEVERED: a white cel, the
   map's cable dark from the station and red past the break, the pins dead, the source lamp to INTERNAL and its clock
   running down from 5:00), ending on ケーブル切断 内部電源に切替 / CABLE SEVERED — SWITCHING TO INTERNAL POWER; or
   the unit drops the cable first (UMBILICAL PURGE: the pins let go one every 2 anime frames), ending on ケーブル排除
   内部電源に切替; or, after the cut, the unit walks to the spare socket on internal power and plugs in (the pins
   light one by one), ending on RECONNECTED / 再接続 with external power restored.
   Cost: frames, the map's terrain, route and labels, the reel's flange, the chart's axes, the connector face and the
   plate's titles are drawn once a size into an opaque layer; a frame copies it and draws the cable, markers, spokes,
   trace, pins, lamps, clocks, status and numbers (digits from cached chips, words through TI). */
EV('cable', { tv: 1.4, eoe: 1.1, rb: 1.2 }, 'battle', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    rv = rr(0, 1),
    end = ['cut', 'purge', 'reconnect'].includes(pin) ? pin : rv < 0.45 ? 'cut' : rv < 0.7 ? 'purge' : 'reconnect',
    unit = pick(['00', '01', '02', '01']),
    reel = pad(ri(1, 12)),
    sock = 'B-' + pad(ri(1, 24)),
    cap = pick([2000, 2200, 2500]), // m on the reel
    sd = rr(0, 99),
    clk0 = ri(2, 40) * 60 + ri(0, 59);

  // ---- the route, in map coordinates (0–1 each way), and its length in metres ----
  const NP = 7,
    pts = [[0.07, rr(0.66, 0.84)]];
  for (let k = 1; k < NP; k++) {
    const py = pts[k - 1][1];
    pts.push([0.07 + (0.8 * k) / (NP - 1) + rr(-0.03, 0.03), clamp(py + rr(-0.24, 0.2), 0.14, 0.86)]);
  }
  const Lr = cap * rr(0.82, 0.9),
    raw = pts.slice(1).map((p, k) => Math.hypot((p[0] - pts[k][0]) * 1.4, p[1] - pts[k][1])),
    rawT = raw.reduce((a, b) => a + b, 0),
    segM = raw.map(d => (d * Lr) / rawT),
    cum = [0];
  segM.forEach(d => cum.push(cum[cum.length - 1] + d));
  // the point m metres along the route, and the route's points up to there
  function at(m) {
    let j = 0;
    while (j < segM.length - 1 && m > cum[j + 1]) j++;
    const f = clamp((m - cum[j]) / segM[j], 0, 1);
    return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f, j];
  }
  function upto(m0, m1) {
    const a = at(m0),
      b = at(m1),
      out = [[a[0], a[1]]];
    for (let j = a[2] + 1; j <= b[2]; j++) out.push(pts[j]);
    out.push([b[0], b[1]]);
    return out;
  }

  // ---- timing ----
  const recon = end === 'reconnect',
    purge = end === 'purge',
    tW0 = fr(recon ? rr(3.9, 4.3) : rr(5.0, 5.5)), // the cable snags
    tPg = purge ? fr(tW0 + rr(1.0, 1.2)) : 0, // purge command
    tCut = purge ? tPg + 18 * AF : fr(tW0 + (recon ? rr(1.25, 1.4) : rr(1.4, 1.65))), // the cable parts (or is free)
    tSw = tCut + 3 * AF, // the source switches to internal
    tRc0 = recon ? fr(tCut + rr(2.2, 2.5)) : 1e9, // plugging into the spare socket
    tRc1 = recon ? tRc0 + 18 * AF : 1e9,
    tEnd = recon ? tRc1 : purge ? tCut + 0.5 : tCut + 1.0,
    dur = tEnd + (recon ? 2.4 : 2.7);
  // payout: a varying run until the snag, then the reel brakes to a stop in 0.8 s
  const P0 = Lr * rr(0.3, 0.38),
    v = rr(68, 84),
    w0 = 1.4,
    pa = rr(0, TAU),
    Am = (0.12 * v) / w0,
    run = q => P0 + v * q + Am * (Math.sin(w0 * q + pa) - Math.sin(pa)),
    PW = run(tW0),
    payout = q => (q < tW0 ? run(q) : PW + v * Math.min(q - tW0, 0.8) - (v / 1.6) * Math.min(q - tW0, 0.8) ** 2),
    speed = q => (q < tW0 ? v * (1 + 0.12 * Math.cos(w0 * q + pa)) : Math.max(0, v * (1 - (q - tW0) / 0.8))),
    PE = payout(99), // where the unit stops
    mS = PW - Lr * rr(0.07, 0.12); // the snag (and the break), behind the unit
  // the spare socket near where the unit stops, and its walk there
  const uE = at(PE),
    sk = [
      clamp(uE[0] + rr(0.07, 0.12) * pick([-1, 1]), 0.1, 0.9),
      clamp(uE[1] + pick([-1, 1]) * rr(0.15, 0.22), 0.12, 0.88),
    ],
    walk = [[uE[0], uE[1]], [sk[0], uE[1]], sk],
    tWk0 = tCut + 0.5,
    tWk1 = tRc0 - 0.2;
  function unitAt(lt) {
    const q = quant(lt, 12);
    if (!recon || q < tWk0) return at(payout(q));
    const u = clamp((q - tWk0) / (tWk1 - tWk0), 0, 1),
      l1 = Math.abs(walk[1][0] - walk[0][0]),
      l2 = Math.abs(walk[2][1] - walk[1][1]),
      d = u * (l1 + l2);
    if (d <= l1) return [walk[0][0] + Math.sign(walk[1][0] - walk[0][0]) * d, walk[0][1]];
    return [walk[1][0], walk[1][1] + Math.sign(walk[2][1] - walk[1][1]) * (d - l1)];
  }
  const JB = [0.2, 0.42, 0.64, 0.86].map((f, i) => ({ i, m: (f + rr(-0.03, 0.03)) * Lr }));
  // tension, kN: normal around Tn; from the snag it climbs (past the 400 limit by the break); nothing once parted
  const Tn = rr(140, 180),
    Tpk = rr(455, 480),
    TW = 300,
    TL = 400;
  function tension(q) {
    const n = (hash(Math.floor(q * 12) * 1.37 + sd) - 0.5) * 34 + 22 * Math.sin(q * 2.3 + sd);
    if (q < tW0) return Tn + n;
    if (recon && q >= tRc1) return 40 + n * 0.3;
    if (q >= tCut) return 0;
    const u = clamp((q - tW0) / 1.5, 0, 1),
      tt = Tn + (Tpk - Tn) * u ** 1.5 + n * 0.5;
    if (purge && q >= tPg) return (tPg < q ? tension(tPg - 1e-6) : tt) * (1 - (q - tPg) / (tCut - tPg));
    return tt;
  }
  let tOver = 1e9;
  for (let f = Math.round(tW0 * 24); f < Math.round(tCut * 24); f++)
    if (tension(f * AF) >= TL) {
      tOver = f * AF;
      break;
    }
  const live = lt => lt < tCut || lt >= tRc1, // external power on the cable
    volt = lt => (live(lt) ? 6.6 + (hash(Math.floor(lt * 12) * 0.9 + sd) - 0.5) * 0.06 : 0),
    curr = lt =>
      live(lt)
        ? (lt >= tRc1 ? 0.4 : 1.32 + (lt >= tW0 ? 0.5 * clamp((lt - tW0) / 1.2, 0, 1) : 0)) +
          (hash(Math.floor(lt * 12) * 1.1 + sd) - 0.5) * 0.05
        : 0,
    internal = lt => lt >= tSw && lt < tRc1;
  function pinSt(k, lt) {
    if (purge && lt >= tPg) return lt >= tPg + k * 2 * AF ? 'off' : 'on';
    if (lt >= tRc0) return lt >= tRc0 + k * 2 * AF ? 'on' : 'dead';
    if (lt >= tCut) return 'dead';
    return 'on';
  }

  // ---- the band's phases ----
  const fin = recon
      ? ['RECONNECTED', '再接続', 'EXTERNAL POWER RESTORED', '外部電源復旧', 'g']
      : purge
        ? [
            'CABLE PURGED — SWITCHING TO INTERNAL POWER',
            'ケーブル排除 内部電源に切替',
            'CABLE PURGED',
            'SWITCHING TO INTERNAL POWER',
            'r',
          ]
        : [
            'CABLE SEVERED — SWITCHING TO INTERNAL POWER',
            'ケーブル切断 内部電源に切替',
            'CABLE SEVERED',
            'SWITCHING TO INTERNAL POWER',
            'r',
          ],
    PH = [
      [0, 'POWER FEED NORMAL', '給電中', 'a'],
      [tW0, 'TENSION WARNING', '張力異常', 'r'],
    ];
  if (purge) PH.push([tPg, 'UMBILICAL PURGE', 'ケーブル排除', 'b']);
  else PH.push([tCut, 'CABLE SEVERED', 'ケーブル切断', 'r']);
  if (recon) PH.push([tCut + 1.0, 'INTERNAL POWER', '内部電源', 'b'], [tRc0, 'CONNECTING', '接続中', 'b']);
  PH.push([tEnd, 'FIN', '', fin[4]]);
  const phase = lt => {
    let i = 0;
    while (i + 1 < PH.length && lt >= PH[i + 1][0]) i++;
    return i;
  };

  // ---- layout, in design units: a split ----
  /* Two displays of equal weight, the field map and the connector, side by side (stacked in portrait), with a narrow
     column between them for the reel and the tension chart (a row in portrait). The title, the clocks and the status
     are one plate set into the connector display's bottom-right corner, the screen's corner. */
  function geo(dw, dh, port) {
    const M = 24,
      G = 16,
      y0 = 18,
      y1 = dh - 18,
      hh = y1 - y0,
      BH = 30;
    let map, conn, reelP, tens;
    if (!port) {
      const cw = Math.round(clamp(dw * 0.18, 240, 320)),
        dd = Math.round((dw - 2 * M - 2 * G - cw) / 2),
        cx = M + dd + G,
        rh = Math.round(hh * 0.56);
      map = [M, y0, dd, hh];
      conn = [dw - M - dd, y0, dd, hh];
      reelP = [cx, y0, cw, rh];
      tens = [cx, y0 + rh + G, cw, hh - rh - G];
    } else {
      const bw = dw - 2 * M,
        ch = Math.round(clamp(hh * 0.2, 250, 330)),
        dd = Math.round((hh - 2 * G - ch) / 2),
        my = y0 + dd + G,
        rw = Math.round((bw - G) * 0.55);
      map = [M, y0, bw, dd];
      reelP = [M, my, rw, ch];
      tens = [M + rw + G, my, bw - rw - G, ch];
      conn = [M, my + ch + G, bw, hh - dd - ch - 2 * G];
    }
    const mA = [map[0] + 8, map[1] + BH + 8, map[2] - 16, map[3] - BH - 40];
    // the reel: a tall panel puts the drum over the readout rows, a wide one beside them; the brake lamp under them
    const [rx, ry, rw, rh] = reelP;
    let R, dc, rows, brk;
    if (rh > rw * 1.2) {
      R = Math.max(20, Math.min(rw * 0.3, rh * 0.18));
      dc = [rx + rw / 2 - 12, ry + BH + 18 + R];
      const ty = dc[1] + R + 18,
        bh = 38,
        r3 = (ry + rh - 14 - bh - 8 - ty) / 3;
      rows = [0, 1, 2].map(i => [rx + 14, ty + i * r3, rw - 28, r3]);
      brk = [rx + 14, ry + rh - 14 - bh, rw - 28, bh];
    } else {
      R = Math.max(20, Math.min((rh - BH - 24) / 2, rw * 0.17));
      dc = [rx + 20 + R, ry + BH + (rh - BH) / 2];
      const tx = rx + 20 + 2 * R + 48,
        bh = Math.min(34, (rh - BH) * 0.15),
        r3 = (rh - BH - 14 - bh - 8) / 3;
      rows = [0, 1, 2].map(i => [tx, ry + BH + 6 + i * r3, rx + rw - 12 - tx, r3]);
      brk = [tx, ry + rh - 8 - bh, rx + rw - 12 - tx, bh];
    }
    // the tension chart: in the narrow column the time runs down the chart (now at the top), elsewhere across it;
    // the value and its state chip under it
    const [tx, ty, tw, th] = tens,
      vert = tw < 330,
      gr = vert
        ? [tx + 40, ty + BH + 30, tw - 56, th - BH - 30 - 112]
        : [tx + 56, ty + BH + 14, tw - 72, th - BH - 14 - 26 - 92],
      tv = vert ? [tx + 14, ty + th - 98, tw - 28, 86] : [tx + 14, ty + th - 86, tw - 28, 76],
      tvWide = tv[2] > tv[3] * 3.4;
    // the connector display: the face, the three lamps, the volt and current cells, and the corner plate
    const [kx, ky, kw, kh] = conn,
      pw = Math.round(kw * (port ? 0.5 : 0.62)),
      ph = Math.round(kh * (port ? 0.6 : 0.42)),
      plate = [kx + kw - pw, ky + kh - ph, pw, ph];
    let face, lamps, cells;
    if (!port) {
      // the face across the top; lamps and cells down the left of the plate
      const fy0 = ky + BH + 10,
        fy1 = plate[1] - 10,
        fr = Math.max(18, Math.min((kw - 40) * 0.42, (fy1 - fy0) / 2 - 4)),
        lx = kx + 12,
        lw = plate[0] - 14 - lx,
        lh = Math.min(40, ph * 0.12),
        cy0 = plate[1] + 3 * (lh + 8) + 4,
        c2 = (ky + kh - 12 - cy0 - 8) / 2;
      face = [kx + kw / 2, (fy0 + fy1) / 2, fr];
      lamps = [0, 1, 2].map(i => [lx, plate[1] + i * (lh + 8), lw, lh]);
      cells = [0, 1].map(i => [lx, cy0 + i * (c2 + 8), lw, c2]);
    } else {
      // the face down the left; lamps and cells above the plate
      const fx0 = kx + 12,
        fx1 = plate[0] - 12,
        fy0 = ky + BH + 10,
        fy1 = ky + kh - 12,
        fr = Math.max(18, Math.min((fx1 - fx0) / 2 - 4, (fy1 - fy0) / 2 - 4)),
        ax = plate[0],
        aw = kx + kw - 12 - ax,
        lh = Math.min(40, (plate[1] - fy0) * 0.26),
        lw = (aw - 16) / 3,
        cy0 = fy0 + lh + 10,
        c2 = (aw - 10) / 2;
      face = [(fx0 + fx1) / 2, (fy0 + fy1) / 2, fr];
      lamps = [0, 1, 2].map(i => [ax + i * (lw + 8), fy0, lw, lh]);
      cells = [0, 1].map(i => [ax + i * (c2 + 10), cy0, c2, plate[1] - 10 - cy0]);
    }
    // inside the plate: the kanji strip, the English title and its subtitle, the unit's clock, the active time, the
    // status block
    const [qx, qy, qw, qh] = plate,
      ix = qx + 10,
      iw = qw - 20,
      Q = [0.12, 0.1, 0.085, 0.08, 0.18].map(f => qh * f);
    let yy = qy + 10;
    const P = {};
    P.kj = [ix, yy, iw, Q[0]];
    yy += Q[0] + 6;
    P.en = [ix, yy, iw, Q[1]];
    yy += Q[1];
    P.sub = [ix, yy, iw, Q[2]];
    yy += Q[2] + 6;
    P.clk = [ix, yy, iw, Q[3]];
    yy += Q[3] + 6;
    P.act = [ix, yy, iw, Q[4]];
    yy += Q[4] + 6;
    P.st = [ix, yy, iw, qy + qh - 10 - yy];
    return {
      port,
      map,
      reelP,
      tens,
      conn,
      BH,
      mA,
      R,
      dc,
      rows,
      brk,
      vert,
      gr,
      tv,
      tvWide,
      plate,
      face,
      lamps,
      cells,
      P,
    };
  }
  const mp = (g, u, w) => [g.mA[0] + u * g.mA[2], g.mA[1] + w * g.mA[3]];

  // a panel title bar: solid, black heavy text, Japanese at the right; the panel's outline (heavier for the two
  // displays)
  function bar(r, en, jp, k = 'a', heavy = false) {
    const BH = 30;
    FR(r[0], r[1], r[2], BH, A(k));
    const jf = fM(jp, r[2] * 0.34, BH * 0.72),
      jw = MW(jp, jf);
    T(en, r[0] + 10, r[1] + BH * 0.55, fB(en, r[2] - jw - 34, BH * 0.62, 900, 0.9), '#000', 'left', 'middle', 0.9);
    TS(jp, r[0] + r[2] - 10, r[1] + BH * 0.56, jf, '#000', 0.5, 'right', 'middle');
    SR(r[0] + 1, r[1] + 1, r[2] - 2, r[3] - 2, A(k, heavy ? 1 : 0.7), heavy ? 3 : 2);
    if (heavy) SR(r[0] + 6, r[1] + BH + 4, r[2] - 12, r[3] - BH - 10, A(k, 0.35), 1);
  }

  // ---- terrain for the map (random once a showing) ----
  const hills = Array.from({ length: 3 }, (_, k) => ({
      x: rr(0.15, 0.85),
      y: (k + rr(0.2, 0.8)) / 3,
      r: rr(0.05, 0.08),
      n: ri(4, 6),
      p1: rr(0, TAU),
      p2: rr(0, TAU),
    })),
    river = (() => {
      const y0 = rr(0.2, 0.8),
        a = rr(0.05, 0.12),
        f = rr(3, 6),
        p = rr(0, TAU);
      return Array.from({ length: 41 }, (_, i) => [i / 40, clamp(y0 + a * Math.sin((i / 40) * f + p), 0.05, 0.95)]);
    })();

  /* ---------- the static board (into the layer) ---------- */
  function drawStatic(g) {
    mapStatic(g);
    bar(g.reelP, 'CABLE REEL ' + reel, '巻取ドラム');
    // the drum: flange rings and the fairlead the cable leaves by
    const [dx, dy] = g.dc,
      R = g.R;
    X.strokeStyle = A('a');
    X.lineWidth = 3;
    X.beginPath();
    X.arc(dx, dy, R, 0, TAU);
    X.stroke();
    X.lineWidth = 1.5;
    X.strokeStyle = A('a', 0.5);
    X.beginPath();
    X.arc(dx, dy, R * 0.94, 0, TAU);
    X.stroke();
    FR(dx + R + 14, dy - R - 2, 14, 14, A('a'));
    const RL = [
      ['PAYOUT', '送出長', 'm'],
      ['REMAINING', '残量', 'm'],
      ['SPEED', '送出速度', 'm/s'],
    ];
    g.rows.forEach(([x, y, w, h], i) => {
      const f = Math.min(h * 0.28, 20);
      T(RL[i][0], x, y + h * 0.3, FB(f, 900), A('a'), 'left', 'middle');
      TS(RL[i][1], x, y + h * 0.3 + f * 1.15, FM(f * 0.8), A('a', 0.8), 0.3, 'left', 'middle');
      T(RL[i][2], x + w, y + h * 0.8, FB(Math.min(16, h * 0.24), 800), A('a', 0.85), 'right', 'alphabetic');
      FR(x, y + h - 1, w, 1, A('a', 0.25));
    });
    tensStatic(g);
    connStatic(g);
    plateStatic(g);
  }
  function tensStatic(g) {
    bar(g.tens, 'CABLE TENSION', '張力');
    const [gx, gy, gw, gh] = g.gr,
      lf = FB(clamp((g.vert ? gw : gh) * 0.07, 9, 13), 800);
    X.strokeStyle = A('a', 0.18);
    X.lineWidth = 1;
    X.beginPath();
    if (g.vert) {
      // tension across (0 at the left), time down (now at the top)
      const tx = t => gx + gw * (t / 500);
      for (let k = 1; k < 5; k++) {
        X.moveTo(tx(k * 100), gy);
        X.lineTo(tx(k * 100), gy + gh);
      }
      for (let k = 1; k < 10; k++) {
        X.moveTo(gx, gy + (gh * k) / 10);
        X.lineTo(gx + gw, gy + (gh * k) / 10);
      }
      X.stroke();
      X.strokeStyle = A('a', 0.8);
      X.lineWidth = 2;
      X.beginPath();
      X.moveTo(gx + gw, gy);
      X.lineTo(gx, gy);
      X.lineTo(gx, gy + gh);
      X.stroke();
      X.setLineDash([6, 4]);
      for (const [t, k, s] of [
        [TW, 'b', 'WARN'],
        [TL, 'r', 'LIMIT'],
      ]) {
        X.strokeStyle = A(k, 0.85);
        X.beginPath();
        X.moveTo(tx(t), gy);
        X.lineTo(tx(t), gy + gh);
        X.stroke();
        // WARN to the left of its line, LIMIT to the right of its own, so the two never meet
        T(s, tx(t) + (t === TW ? -3 : 3), gy + gh - 3, lf, A(k), t === TW ? 'right' : 'left', 'bottom');
      }
      X.setLineDash([]);
      for (const t of [0, 200, 400]) T(String(t), tx(t), gy - 5, lf, A('a', 0.8), 'center', 'bottom');
      T('kN', gx + gw, gy - 5, lf, A('a', 0.8), 'right', 'bottom');
      T('NOW', gx - 6, gy, lf, A('a', 0.7), 'right', 'top');
      T('-5s', gx - 6, gy + gh, lf, A('a', 0.7), 'right', 'bottom');
    } else {
      const ty = t => gy + gh * (1 - t / 500);
      for (let k = 1; k < 5; k++) {
        X.moveTo(gx, ty(k * 100));
        X.lineTo(gx + gw, ty(k * 100));
      }
      for (let k = 1; k < 10; k++) {
        X.moveTo(gx + (gw * k) / 10, gy);
        X.lineTo(gx + (gw * k) / 10, gy + gh);
      }
      X.stroke();
      X.strokeStyle = A('a', 0.8);
      X.lineWidth = 2;
      X.beginPath();
      X.moveTo(gx, gy);
      X.lineTo(gx, gy + gh);
      X.lineTo(gx + gw, gy + gh);
      X.stroke();
      X.setLineDash([6, 4]);
      for (const [t, k, s] of [
        [TW, 'b', 'WARN'],
        [TL, 'r', 'LIMIT'],
      ]) {
        X.strokeStyle = A(k, 0.85);
        X.beginPath();
        X.moveTo(gx, ty(t));
        X.lineTo(gx + gw, ty(t));
        X.stroke();
        T(s, gx + 4, ty(t) - 3, lf, A(k), 'left', 'bottom');
      }
      X.setLineDash([]);
      for (const t of [0, 200, 400]) T(String(t), gx - 6, ty(t), lf, A('a', 0.8), 'right', 'middle');
      T('kN', gx - 6, gy - 4, lf, A('a', 0.8), 'right', 'bottom');
      T('-5s', gx, gy + gh + 4, lf, A('a', 0.7), 'left', 'top');
      T('NOW', gx + gw, gy + gh + 4, lf, A('a', 0.7), 'right', 'top');
    }
    const [vx, vy, vw, vh] = g.tv,
      kf = FB(Math.min(18, vh * 0.2), 800);
    if (g.tvWide) T('kN', vx + vw * 0.5 - 6, vy + vh * 0.5 + vh * 0.2, kf, A('a', 0.85), 'right', 'alphabetic');
    else T('kN', vx + vw, vy + vh * 0.5, kf, A('a', 0.85), 'right', 'alphabetic');
  }
  function connStatic(g) {
    bar(g.conn, 'CONNECTOR // POWER SOURCE', '接続端子', 'a', true);
    // the connector face: rim, key, pin seats
    const [px, py, pr] = g.face;
    X.strokeStyle = A('a');
    X.lineWidth = 3;
    X.beginPath();
    X.arc(px, py, pr, 0, TAU);
    X.stroke();
    X.lineWidth = 1.5;
    X.beginPath();
    X.arc(px, py, pr * 0.84, 0, TAU);
    X.stroke();
    FR(px - pr * 0.1, py - pr - 2, pr * 0.2, pr * 0.2, A('a'));
    const CL = [
      ['VOLT', '電圧', 'kV'],
      ['CURRENT', '電流', 'kA'],
    ];
    g.cells.forEach(([x, y, w, h], i) => {
      const f = FB(clamp(h * 0.16, 10, 16), 900);
      SR(x + 1, y + 1, w - 2, h - 2, A('a', 0.6), 1.5);
      T(CL[i][0], x + 10, y + 8, f, A('a'), 'left', 'top');
      T(CL[i][1], x + w - 10, y + 8, FM(clamp(h * 0.15, 10, 15)), A('a', 0.85), 'right', 'top');
      T(CL[i][2], x + w - 10, y + h - 8, FB(clamp(h * 0.15, 10, 16), 800), A('a', 0.85), 'right', 'alphabetic');
    });
  }
  // the corner plate: black on the display's corner, a solid strip with the kanji, the title, the clocks
  function plateStatic(g) {
    const [x, y, w, h] = g.plate,
      P = g.P;
    FR(x - 10, y - 10, w + 10, h + 10, '#000');
    SR(x + 1.5, y + 1.5, w - 3, h - 3, A('a'), 3);
    SR(x + 6, y + 6, w - 12, h - 12, A('a', 0.45), 1);
    const j = 'アンビリカルケーブル',
      [kx, ky, kw, kh] = P.kj;
    FR(kx, ky, kw, kh, A('a'));
    TS(j, kx + kw / 2, ky + kh * 0.54, fM(j, kw * 0.92, kh * 0.74), '#000', 1.5, 'center', 'middle');
    const e = 'UMBILICAL CABLE',
      [ex, ey, ew, eh] = P.en;
    T(e, ex, ey + eh * 0.52, fB(e, ew, eh * 0.86, 900, 0.8), A('a'), 'left', 'middle', 0.8);
    // the subtitle over two lines
    const sub = ['EXTERNAL POWER SUPPLY // FIELD DEPLOYMENT 電源供給', `REEL ${reel} → UNIT-${unit}`],
      [sx, sy, sw, sh] = P.sub,
      sf = fC(sub[0], sw, sh * 0.44);
    sub.forEach((t, i) => T(t, sx, sy + sh * (0.27 + i * 0.48), sf, A('a', 0.85), 'left', 'middle'));
    // the unit's tag and its running clock
    const [cx, cy, cw, ch] = P.clk,
      tg = 'UNIT-' + unit,
      tf = fB(tg, cw * 0.3, ch * 0.66),
      tw = MW(tg, tf) + 16;
    FR(cx, cy, tw, ch, A('a'));
    T(tg, cx + tw / 2, cy + ch * 0.54, tf, '#000', 'center', 'middle');
    // the active time: its label (the clock is drawn live)
    const [ax, ay, aw, ah] = P.act,
      af = fB('ACTIVE TIME', aw * 0.4, ah * 0.22);
    SR(ax, ay, aw, ah, A('a', 0.6), 1.5);
    T('ACTIVE TIME', ax + 8, ay + 6, af, A('a'), 'left', 'top');
    T('活動限界', ax + 8, ay + 10 + ah * 0.22, fM('活動限界', aw * 0.24, ah * 0.2), A('a', 0.85), 'left', 'top');
  }
  function mapStatic(g) {
    bar(g.map, 'FIELD MAP // CABLE ROUTE', '敷設経路図', 'a', true);
    const [ax, ay, aw, ah] = g.mA,
      s = Math.min(aw, ah);
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    // grid with coordinates
    X.strokeStyle = A('a', 0.14);
    X.lineWidth = 1;
    X.beginPath();
    // ten columns by seven rows, turned for a tall map
    const [gx, gy] = aw >= ah ? [10, 7] : [7, 10];
    for (let i = 1; i < gx; i++) {
      X.moveTo(ax + (aw * i) / gx, ay);
      X.lineTo(ax + (aw * i) / gx, ay + ah);
    }
    for (let j = 1; j < gy; j++) {
      X.moveTo(ax, ay + (ah * j) / gy);
      X.lineTo(ax + aw, ay + (ah * j) / gy);
    }
    X.stroke();
    const cf = FB(clamp(s * 0.026, 8, 12), 800);
    for (let i = 0; i < gx; i++)
      T(String.fromCharCode(65 + i), ax + (aw * (i + 0.5)) / gx, ay + 3, cf, A('a', 0.45), 'center', 'top');
    for (let j = 0; j < gy; j++)
      T(String(j + 1), ax + 3, ay + (ah * (j + 0.5)) / gy, cf, A('a', 0.45), 'left', 'middle');
    // contour rings round the hills
    X.strokeStyle = A('g', 0.42);
    X.lineWidth = 1.5;
    for (const hl of hills) {
      const [cx, cy] = mp(g, hl.x, hl.y);
      for (let k = 1; k <= hl.n; k++) {
        const r = hl.r * s * k * 0.9;
        X.beginPath();
        for (let q = 0; q <= 48; q++) {
          const a = (q / 48) * TAU,
            rr2 = r * (1 + 0.16 * Math.sin(3 * a + hl.p1) + 0.08 * Math.sin(5 * a + hl.p2 + k * 0.3));
          X.lineTo(cx + Math.cos(a) * rr2 * 1.25, cy + Math.sin(a) * rr2);
        }
        X.closePath();
        X.stroke();
      }
    }
    // the river
    X.strokeStyle = A('c', 0.6);
    X.lineWidth = Math.max(4, s * 0.012);
    X.beginPath();
    river.forEach(p => X.lineTo(...mp(g, p[0], p[1])));
    X.stroke();
    // the planned route, dashed, with its marks every 200 m (labelled every 400)
    X.strokeStyle = A('a', 0.5);
    X.lineWidth = 2;
    X.setLineDash([7, 5]);
    X.beginPath();
    pts.forEach(p => X.lineTo(...mp(g, p[0], p[1])));
    X.stroke();
    X.setLineDash([]);
    const mf = FB(clamp(s * 0.024, 8, 12), 800);
    X.strokeStyle = A('a', 0.85);
    X.lineWidth = 2;
    for (let m = 200; m < Lr; m += 200) {
      const [u, w, j] = at(m),
        [x, y] = mp(g, u, w),
        [x0, y0] = mp(g, ...pts[j]),
        [x1, y1] = mp(g, ...pts[j + 1]),
        l = Math.hypot(x1 - x0, y1 - y0) || 1,
        nx = -(y1 - y0) / l,
        ny = (x1 - x0) / l;
      X.beginPath();
      X.moveTo(x - nx * 6, y - ny * 6);
      X.lineTo(x + nx * 6, y + ny * 6);
      X.stroke();
      if (m % 400 === 0) T(String(m), x + nx * 16, y + ny * 16, mf, A('a', 0.8), 'center', 'middle');
    }
    X.restore();
    // the power station at the route's start
    const [sx, sy] = mp(g, pts[0][0], pts[0][1]),
      ss = clamp(s * 0.06, 16, 30);
    FR(sx - ss / 2, sy - ss / 2, ss, ss, A('a'));
    T('PS', sx, sy + 1, FB(ss * 0.5, 900), '#000', 'center', 'middle');
    T('POWER 電源', sx - ss / 2, sy + ss / 2 + 4, mf, A('a'), 'left', 'top');
    // junction boxes and the spare socket
    const js = clamp(s * 0.035, 10, 18);
    for (const b of JB) {
      const [x, y] = mp(g, ...at(b.m));
      SR(x - js / 2, y - js / 2, js, js, A('a'), 2);
      T('JB-' + (b.i + 1), x + js / 2 + 3, y - js / 2 - 2, mf, A('a', 0.9), 'left', 'bottom');
    }
    const [kx, ky] = mp(g, sk[0], sk[1]),
      kr = clamp(s * 0.03, 9, 16);
    X.strokeStyle = A('c');
    X.lineWidth = 2.5;
    X.beginPath();
    X.arc(kx, ky, kr, 0, TAU);
    X.stroke();
    FR(kx - kr * 0.45, ky - kr * 0.15, kr * 0.25, kr * 0.3, A('c'));
    FR(kx + kr * 0.2, ky - kr * 0.15, kr * 0.25, kr * 0.3, A('c'));
    T('SOCKET ' + sock, kx - kr - 4, ky - 2, mf, A('c'), 'right', 'bottom');
    T('予備電源', kx - kr - 4, ky + 2, FM(clamp(s * 0.026, 9, 13)), A('c'), 'right', 'top');
    // north arrow and scale
    const nx = ax + aw - 20,
      ny = ay + 26;
    X.fillStyle = A('a', 0.8);
    X.beginPath();
    X.moveTo(nx, ny - 14);
    X.lineTo(nx + 7, ny + 6);
    X.lineTo(nx, ny + 2);
    X.lineTo(nx - 7, ny + 6);
    X.closePath();
    X.fill();
    T('N', nx, ny + 9, mf, A('a', 0.8), 'center', 'top');
    // the legend row under the map
    const ly = g.map[1] + g.map[3] - 16,
      lf = FB(clamp(s * 0.026, 9, 13), 800);
    let x = g.map[0] + 12;
    FR(x, ly - 2, 22, 4, A('b'));
    T('CABLE 給電', x + 28, ly, lf, A('a', 0.85), 'left', 'middle');
    x += 40 + MW('CABLE 給電', lf);
    X.strokeStyle = A('a', 0.6);
    X.lineWidth = 2;
    X.setLineDash([7, 5]);
    X.beginPath();
    X.moveTo(x, ly);
    X.lineTo(x + 22, ly);
    X.stroke();
    X.setLineDash([]);
    T('ROUTE 予定', x + 28, ly, lf, A('a', 0.85), 'left', 'middle');
    x += 40 + MW('ROUTE 予定', lf);
    SR(x, ly - 6, 12, 12, A('a'), 2);
    T('JUNCTION 中継', x + 18, ly, lf, A('a', 0.85), 'left', 'middle');
    const sc = 'GRID 250m',
      sw = g.map[2] * 0.14,
      rx = g.map[0] + g.map[2] - 12;
    if (x + 40 + MW('JUNCTION 中継', lf) < rx - sw - MW(sc, lf) - 10) {
      FR(rx - sw, ly - 2, sw, 4, A('w', 0.8));
      T(sc, rx - sw - 8, ly, lf, A('w', 0.7), 'right', 'middle');
    }
  }

  const poly = (g, P) => {
    X.beginPath();
    P.forEach(p => X.lineTo(...mp(g, p[0], p[1])));
    X.stroke();
  };
  function mapLive(g, lt) {
    const q = quant(lt, 12),
      P = payout(q),
      [ax, ay, aw, ah] = g.mA,
      s = Math.min(aw, ah);
    X.save();
    X.beginPath();
    X.rect(ax, ay, aw, ah);
    X.clip();
    // the cable: lit while it carries power; dark from the station and red past the break once severed
    const cutAt = purge ? P : mS;
    X.lineCap = 'round';
    if (lt < tCut) {
      X.strokeStyle = A('b');
      X.lineWidth = 4.5;
      poly(g, upto(0, P));
      // power chevrons running out along it on twos
      const sp = 26,
        cs = 5,
        off = (Math.floor(lt * 12) % 4) * (sp / 4),
        L = upto(0, P).map(p => mp(g, p[0], p[1]));
      X.fillStyle = A('w');
      X.beginPath();
      let o = off;
      for (let i = 0; i < L.length - 1; i++) {
        const [x0, y0] = L[i],
          [x1, y1] = L[i + 1],
          l = Math.hypot(x1 - x0, y1 - y0);
        if (l < 1) continue;
        const ux = (x1 - x0) / l,
          uy = (y1 - y0) / l;
        for (let d = o; d < l; d += sp) {
          const cx = x0 + ux * d,
            cy = y0 + uy * d;
          X.moveTo(cx + ux * cs, cy + uy * cs);
          X.lineTo(cx - ux * cs - uy * cs, cy - uy * cs + ux * cs);
          X.lineTo(cx - ux * cs * 0.3, cy - uy * cs * 0.3);
          X.lineTo(cx - ux * cs + uy * cs, cy - uy * cs - ux * cs);
          X.closePath();
        }
        o = (sp - ((l - o) % sp)) % sp;
      }
      X.fill();
      // the snag: the stretch past it flashes red on twos, a ring marks the point
      if (lt >= tW0) {
        if (flip(lt, 12)) {
          X.strokeStyle = A('r');
          X.lineWidth = 5;
          poly(g, upto(mS, P));
        }
        const [x, y] = mp(g, ...at(mS)),
          r = flip(lt, 12) ? 12 : 8;
        X.strokeStyle = A('r');
        X.lineWidth = 2.5;
        X.beginPath();
        X.arc(x, y, r, 0, TAU);
        X.stroke();
        TI('SNAG 引掛り', x, y + 16, FB(clamp(s * 0.03, 10, 14), 900), A('r'), 'center', 'top');
      }
    } else {
      X.strokeStyle = A('a', 0.5);
      X.lineWidth = 3.5;
      poly(g, upto(0, cutAt));
      if (!purge) {
        X.strokeStyle = A('r');
        X.setLineDash([8, 6]);
        poly(g, upto(mS, P));
        X.setLineDash([]);
        const [x, y] = mp(g, ...at(mS)),
          r = 9;
        X.lineWidth = 4;
        X.beginPath();
        X.moveTo(x - r, y - r);
        X.lineTo(x + r, y + r);
        X.moveTo(x + r, y - r);
        X.lineTo(x - r, y + r);
        X.stroke();
        TI('SEVERED 切断', x, y + 14, FB(clamp(s * 0.03, 10, 14), 900), A('r'), 'center', 'top');
      }
    }
    X.lineCap = 'butt';
    // junction boxes passed
    const js = clamp(s * 0.035, 10, 18);
    for (const b of JB)
      if (P >= b.m) {
        const [x, y] = mp(g, ...at(b.m)),
          k = lt < tCut || b.m < mS ? (lt < tCut ? 'g' : 'a') : 'r';
        FR(x - js / 2 + 3, y - js / 2 + 3, js - 6, js - 6, A(k));
      }
    // the walk to the spare socket and the new connection
    if (recon && lt >= tWk0) {
      X.strokeStyle = A('b', 0.8);
      X.lineWidth = 2;
      X.setLineDash([4, 4]);
      poly(g, walk);
      X.setLineDash([]);
    }
    const [ux, uy] = mp(g, ...unitAt(lt));
    if (recon && lt >= tRc1) {
      const [kx, ky] = mp(g, sk[0], sk[1]);
      X.strokeStyle = A('g');
      X.lineWidth = 4.5;
      X.beginPath();
      X.moveTo(kx, ky);
      X.lineTo(ux, uy);
      X.stroke();
    }
    X.restore();
    // the unit: a square with its tag (red while the tension is over, amber on internal power)
    const us = clamp(s * 0.03, 10, 16),
      k = lt >= tW0 && lt < tCut ? 'r' : internal(lt) ? 'b' : lt >= tRc1 ? 'g' : 'w',
      tg = 'UNIT-' + unit,
      tf = FB(clamp(s * 0.034, 11, 16), 900),
      tw = MW(tg, tf) + 12,
      th = clamp(s * 0.05, 16, 24),
      tx = clamp(ux + us, ax, ax + aw - tw),
      tyy = clamp(uy - us - th, ay, ay + ah - th);
    FR(ux - us / 2, uy - us / 2, us, us, A(k));
    if (purge && lt >= tCut) SR(ux - us * 1.2, uy - us * 1.2, us * 2.4, us * 2.4, A('b'), 2);
    X.strokeStyle = A(k);
    X.lineWidth = 1.5;
    X.beginPath();
    X.moveTo(ux + us / 2, uy - us / 2);
    X.lineTo(tx, tyy + th);
    X.stroke();
    FR(tx, tyy, tw, th, A(k));
    TI(tg, tx + tw / 2, tyy + th / 2 + 0.5, tf, '#000', 'center', 'middle');
    if (purge && lt >= tCut)
      TI('PURGED 排除', ux, uy + us * 1.4, FB(clamp(s * 0.03, 10, 14), 900), A('b'), 'center', 'top');
  }
  function reelLive(g, lt, num7) {
    const q = quant(lt, 12),
      P = payout(q),
      rem = cap - P,
      [dx, dy] = g.dc,
      R = g.R,
      r0 = R * 0.3,
      rw = r0 + (R * 0.86 - r0) * clamp(rem / cap, 0, 1),
      ang = P * 0.02,
      cut = lt >= tCut;
    // the wound cable, its layers, and the spokes
    X.fillStyle = A('a', 0.55);
    X.beginPath();
    X.arc(dx, dy, rw, 0, TAU);
    X.arc(dx, dy, r0, 0, TAU, true);
    X.fill();
    X.strokeStyle = 'rgba(0,0,0,.5)';
    X.lineWidth = 1.5;
    X.beginPath();
    for (let r = r0 + (rw - r0) / 4; r < rw - 1; r += (rw - r0) / 4) {
      X.moveTo(dx + r, dy);
      X.arc(dx, dy, r, 0, TAU);
    }
    X.stroke();
    X.strokeStyle = A('w');
    X.lineWidth = Math.max(2.5, R * 0.05);
    X.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = ang + (k * TAU) / 6;
      X.moveTo(dx + Math.cos(a) * R * 0.12, dy + Math.sin(a) * R * 0.12);
      X.lineTo(dx + Math.cos(a) * R * 0.94, dy + Math.sin(a) * R * 0.94);
    }
    X.stroke();
    X.fillStyle = A('w');
    X.beginPath();
    X.arc(dx, dy, R * 0.12, 0, TAU);
    X.fill();
    // the cable off the top of the drum to the fairlead (red and slack once parted)
    X.strokeStyle = cut ? A('r') : lt >= tW0 && flip(lt, 12) ? A('r') : A('b');
    X.lineWidth = 4;
    X.beginPath();
    X.moveTo(dx, dy - rw);
    X.lineTo(dx + R + 21, dy - R + 5);
    if (!cut) X.lineTo(dx + R + 21, g.reelP[1] + g.BH + 2);
    else X.lineTo(dx + R + 21, dy - R + 5 + R * 0.5);
    X.stroke();
    // the brake lamp, under the readouts
    const brake = lt >= tW0 + 0.15,
      [bx, by, bw, bh] = g.brk;
    if (brake) FR(bx, by, bw, bh, A('r'));
    else SR(bx + 1, by + 1, bw - 2, bh - 2, A('a', 0.5), 1.5);
    TI(
      'BRAKE 制動',
      bx + bw / 2,
      by + bh * 0.54,
      fB('BRAKE 制動', bw * 0.6, bh * 0.62),
      brake ? '#000' : A('a', 0.6),
      'center',
      'middle'
    );
    // the three readouts, at the bottom right of their rows
    const vals = [
      P.toFixed(1).padStart(6, '0'),
      pad(Math.max(0, Math.round(rem)), 4),
      speed(q).toFixed(1).padStart(4, '0'),
    ];
    g.rows.forEach(([x, y, w, h], i) => {
      const vh = Math.min(h * 0.48, (w - 114) / 3.5),
        k = i === 2 && lt >= tW0 ? 'r' : 'w';
      num7(vals[i], x + w - 44, y + h - vh - 5, vh, A(k), 'right');
    });
  }
  function tensLive(g, lt, num7) {
    const [gx, gy, gw, gh] = g.gr,
      f0 = Math.floor(lt * 12),
      N = 60;
    X.strokeStyle = A('w');
    X.lineWidth = 2.5;
    X.beginPath();
    for (let i = 0; i <= N; i++) {
      const t = clamp(tension((f0 - N + i) / 12), 0, 500) / 500;
      if (g.vert) X.lineTo(gx + gw * t, gy + gh * (1 - i / N));
      else X.lineTo(gx + (gw * i) / N, gy + gh * (1 - t));
    }
    X.stroke();
    const t = tension(f0 / 12),
      [vx, vy, vw, vh] = g.tv,
      [st, k] = t >= TL ? ['OVER', 'r'] : t >= TW ? ['WARN', 'b'] : t <= 0 ? ['NO LOAD', 'a'] : ['NORMAL', 'g'],
      on = st === 'OVER' ? flip(lt, 12) : st !== 'NO LOAD',
      col = t >= TL ? A('r') : A('w');
    let chip;
    if (g.tvWide) {
      const nh = Math.min(vh * 0.4, (vw * 0.5 - 40) / 2.2);
      num7(pad(Math.round(t), 3), vx + vw * 0.5 - 34, vy + vh * 0.7 - nh, nh, col, 'right');
      chip = [vx + vw * 0.56, vy + vh * 0.18, vw * 0.44, vh * 0.64];
    } else {
      const nh = Math.min(vh * 0.42, (vw - 36) / 2.6);
      num7(pad(Math.round(t), 3), vx + vw - 34, vy + vh * 0.5 - nh, nh, col, 'right');
      chip = [vx, vy + vh * 0.62, vw, Math.min(vh * 0.34, 34)];
    }
    const [sx, sy, sw, sh] = chip;
    if (on) FR(sx, sy, sw, sh, A(k));
    else SR(sx + 1, sy + 1, sw - 2, sh - 2, A(k), 2);
    TI(st, sx + sw / 2, sy + sh * 0.54, fB('NO LOAD', sw * 0.8, sh * 0.62), on ? '#000' : A(k), 'center', 'middle');
  }
  function connLive(g, lt, num7) {
    const [px, py, pr] = g.face,
      pinR = pr * 0.13;
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * TAU - Math.PI / 2,
        x = k < 8 ? px + Math.cos(a) * pr * 0.6 : px,
        y = k < 8 ? py + Math.sin(a) * pr * 0.6 : py,
        st = pinSt(k, lt);
      X.beginPath();
      X.arc(x, y, pinR, 0, TAU);
      if (st === 'on') {
        X.fillStyle = A('g');
        X.fill();
      } else {
        X.strokeStyle = st === 'dead' ? A('r') : A('a', 0.6);
        X.lineWidth = 2;
        X.stroke();
      }
    }
    // the lamps: LOCK / EXTERNAL / INTERNAL
    const rel = purge && lt >= tPg,
      L = [
        [
          rel ? 'RELEASED' : 'LOCKED',
          rel ? 'b' : lt >= tCut && lt < tRc1 ? 'a' : 'g',
          rel || !(lt >= tCut && lt < tRc1),
        ],
        ['EXTERNAL', 'g', !internal(lt)],
        ['INTERNAL', 'b', internal(lt)],
      ],
      [, , lw, lh] = g.lamps[0],
      lf = fB('RELEASED', lw * 0.84, lh * 0.5);
    L.forEach(([s, k, on], i) => {
      const [x, y] = g.lamps[i];
      if (on) FR(x, y, lw, lh, A(k));
      else SR(x + 1, y + 1, lw - 2, lh - 2, A(k, 0.5), 2);
      TI(s, x + lw / 2, y + lh * 0.54, lf, on ? '#000' : A(k, 0.55), 'center', 'middle');
    });
    // volts and amps
    const V = [volt(lt).toFixed(2), curr(lt).toFixed(2)],
      on = live(lt);
    g.cells.forEach(([x, y, w, h], i) => {
      const vh = Math.min(h * 0.46, (w - 56) / 2.6);
      num7(V[i], x + w - 38, y + h - vh - 10, vh, on ? A('w') : A('r'), 'right');
    });
  }
  // the corner plate's live parts: the unit's clock, the active time running down from 5:00, the status
  function plateLive(g, lt, num7) {
    const P = g.P,
      [cx, cy, cw, ch] = P.clk,
      f = Math.floor(lt * 24) + clk0 * 24,
      clk = pad(Math.floor(f / 1440) % 60) + ':' + pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24),
      h1 = Math.min(ch * 0.8, (cw * 0.62) / 4.7);
    num7(clk, cx + cw, cy + (ch - h1) / 2, h1, A('w'), 'right');
    const [ax, ay, aw, ah] = P.act,
      it = lt >= tRc1 ? tRc1 - tSw : Math.max(0, quant(lt, 12) - tSw),
      left = Math.max(0, 300 - (internal(lt) || lt >= tRc1 ? it : 0)),
      cs = Math.floor(left * 100),
      ac = pad(Math.floor(cs / 6000)) + ':' + pad(Math.floor(cs / 100) % 60) + ':' + pad(cs % 100),
      h2 = Math.min(ah * 0.62, (aw * 0.6) / 4.7);
    num7(ac, ax + aw - 10, ay + (ah - h2) / 2, h2, internal(lt) ? A('b') : A('a', 0.45), 'right');
    status(g, lt, num7);
  }
  // the status block at the foot of the plate: a STATUS tab, the phase and its Japanese, and at the right of the
  // second line the payout, hazard stripes on a warning, or chevrons; it swaps solid ↔ outline at 2.5 Hz on the
  // over-tension warning and the cut, one white cel as the cable parts, and the endings over three lines
  function status(g, lt, num7) {
    const [x, y, w, h] = g.P.st,
      i = phase(lt),
      [tBeg, en, jp, k] = PH[i],
      isFin = en === 'FIN',
      white = en === 'CABLE SEVERED' && lt - tBeg < AF,
      blank = i > 0 && lt - tBeg < 2 * AF && !white,
      inv = isFin
        ? lt - tBeg > 1.2 || flip(lt - tBeg, 5)
        : (en === 'TENSION WARNING' && lt >= tOver) || en === 'CABLE SEVERED'
          ? flip(lt - (en === 'CABLE SEVERED' ? tBeg : tOver), 5)
          : false,
      c = inv ? '#000' : A(k);
    if (white) {
      FR(x, y, w, h, A('w'));
      return;
    }
    if (inv) FR(x, y, w, h, A(k));
    SR(x + 1, y + 1, w - 2, h - 2, A(k), 2.5);
    const th = Math.min(h * 0.26, 24),
      tf = FB(Math.round(th * 0.66), 900),
      tw = MW('STATUS', tf) + MW('状況', FM(Math.round(th * 0.6))) + 30;
    FR(x + 1, y + 1, tw, th, inv ? '#000' : A(k));
    TI('STATUS', x + 9, y + 1 + th * 0.54, tf, inv ? A(k) : '#000', 'left', 'middle');
    TI('状況', x + tw - 8, y + 1 + th * 0.54, FM(Math.round(th * 0.6)), inv ? A(k) : '#000', 'right', 'middle');
    if (blank) return;
    const px = x + 12,
      pw = w - 24,
      by = y + th + 4,
      bh = y + h - 4 - by;
    if (isFin) {
      const L = recon ? [fin[0], fin[2] + ' // ' + fin[3], fin[1]] : [fin[2], fin[3], fin[1]];
      TI(L[0], px, by + bh * 0.26, fB(L[0], pw, bh * 0.42, 900, 0.86), c, 'left', 'middle', 0.86);
      TI(L[1], px, by + bh * 0.6, fB(L[1], pw, bh * 0.2, 900, 0.86), c, 'left', 'middle', 0.86);
      TI(L[2], px, by + bh * 0.86, fM(L[2], pw, bh * 0.2), c, 'left', 'middle', 1, 1);
      return;
    }
    TI(en, px, by + bh * 0.32, fB(en, pw, bh * 0.44, 900, 0.86), c, 'left', 'middle', 0.86);
    const jf = fM(jp, pw * 0.46, bh * 0.3),
      jw = MW(jp, jf),
      rx = px + jw + 18,
      rw = px + pw - rx,
      ry = by + bh * 0.64,
      rh = bh * 0.32,
      warn = en === 'TENSION WARNING' || en === 'CABLE SEVERED';
    TI(jp, px, by + bh * 0.8, jf, c, 'left', 'middle', 1, 1);
    if (warn) stripes(rx, ry, rw, rh, inv ? '#000' : A('r'), 12, Math.floor(lt * 12) * 7);
    else if (en === 'POWER FEED NORMAL') {
      const vh = rh * 0.9,
        uf = FB(Math.round(vh * 0.6), 900);
      TI('m', px + pw, ry + rh / 2 + vh / 2, uf, c, 'right', 'alphabetic');
      const nw = num7(
        pad(Math.round(payout(quant(lt, 12))), 4),
        px + pw - vh * 0.7,
        ry + (rh - vh) / 2,
        vh,
        c,
        'right'
      );
      TI('OUT', px + pw - vh * 0.7 - nw - 10, ry + rh / 2, uf, c, 'right', 'middle');
    } else chevrons(rx, ry, rw, rh, A(k), Math.floor(lt * 12) * 8, 1);
  }

  /* ---------- layers ---------- */
  const num7 = digits();
  let lay = null,
    lkey = '',
    gkey = '',
    G = null;
  return flickered({
    dur,
    draw(lt) {
      const q = quant(lt, 12),
        P = payout(q);
      once('in', true, () => sfx('stat'));
      once('m' + Math.floor(P / 200), lt < tW0, () => chatS('tick'));
      for (const b of JB) once('jb' + b.i, P >= b.m && b.m > P0, () => chatS('blip', 1900));
      once('snag', lt >= tW0, () => (sfx('relay'), sfx('alarm')));
      once('over', lt >= tOver, () => sfx('ng'));
      if (purge) {
        once('pg', lt >= tPg, () => sfx('relay'));
        for (let k = 0; k < 9; k++) once('pn' + k, lt >= tPg + k * 2 * AF, () => chatS('relay'));
      }
      once('cut', lt >= tCut, () => (purge ? sfx('lock') : sfx('stamp'), sfx('down')));
      once('sw', lt >= tSw, () => sfx('field'));
      if (recon) {
        for (let k = 0; k < 9; k++) once('rn' + k, lt >= tRc0 + k * 2 * AF, () => chatS('lock'));
        once('rc', lt >= tRc1, () => sfx('ok'));
      } else once('end', lt >= tEnd, () => sfx('alarm3'));

      const [dw, dh, port] = space(),
        k = X.getTransform().a || 1,
        gk = `${dw}|${dh}|${port}`,
        key = [W, H, k.toFixed(4), E.id, fontKey()].join('|');
      if (gk !== gkey || !G) {
        G = geo(dw, dh, port);
        gkey = gk;
        lkey = '';
      }
      if (key !== lkey) {
        lkey = key;
        lay = lay || document.createElement('canvas');
        lay.width = Math.max(1, Math.ceil(dw * k));
        lay.height = Math.max(1, Math.ceil(dh * k));
        const o = lay.getContext('2d', { alpha: false }),
          back = retarget(o, W, H);
        try {
          o.setTransform(1, 0, 0, 1, 0, 0);
          o.fillStyle = '#000';
          o.fillRect(0, 0, lay.width, lay.height);
          o.setTransform(k, 0, 0, k, 0, 0);
          drawStatic(G);
        } finally {
          back();
        }
      }
      blit(lay);
      mapLive(G, lt);
      reelLive(G, lt, num7);
      tensLive(G, lt, num7);
      connLive(G, lt, num7);
      plateLive(G, lt, num7);
      X.restore();
    },
  });
});
