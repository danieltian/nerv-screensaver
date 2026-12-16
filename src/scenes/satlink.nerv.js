import { X } from '../core/canvas.js';
import { chance, clamp, flip, hash, lerp, mkOnce, pad, quant, ri, rr, strobe } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;

const RE = 6371, // km
  ALT = 800, // the satellites' altitude, km
  D2R = Math.PI / 180,
  wrap = a => ((((a + 180) % 360) + 360) % 360) - 180,
  slant = el => Math.sqrt((RE + ALT) ** 2 - (RE * Math.cos(el * D2R)) ** 2) - RE * Math.sin(el * D2R);
// a square spiral of search points around the predicted position (the original's; it drives the dish's search)
const SPIRAL = (() => {
  const o = [[0, 0]];
  let x = 0,
    y = 0,
    d = 0,
    n = 1;
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  while (o.length < 40) {
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < n; i++) {
        x += dirs[d][0];
        y += dirs[d][1];
        o.push([x, y]);
      }
      d = (d + 1) % 4;
    }
    n++;
  }
  return o;
})();

/* Satellite uplink, NERV version: an azimuth / elevation sky chart on the + grid of 877 (orange + crosses in rows
   between two ticked rules), with the LIFE bars and SAFETY LINE of 57855 / 60728. The chart fills the frame:
   - azimuth 0–360 across (centred on the sky the passes use), ruled along the top and under the horizon with ticks
     every 5° and the bearings every 30°, N E S W boxed; elevation up, a signed scale down the left (±0 … +90); a
     + every 30° and 15°; along the foot the horizon mask, the Hakone ridge, as four stacked contour lines with a
     boxed callout on its peak;
   - the two passes as bold arcs, horizon to horizon, each satellite a small square on its arc with its name boxed:
     the pass the dish works solid, the other dashed and dim;
   - the dish's aim a big boxed + stepping across the chart in servo steps (on twos) from stow onto the first
     satellite; LOCK a green tag on it once locked, the reticle green;
   - in the reacquire variant (?v=reacq|clean) the new satellite is not where its ephemeris put it: a dashed PRED
     box, 信号喪失 / SIGNAL LOST, the reticle red walking a thin square spiral round the predicted spot (magnified),
     until the carrier turns up and the satellite is drawn where it was found;
   - at the side (under the chart on a tall screen) the signal as a bank of four segmented bars, the lock chain
     (CARR, BIT, FRAME, LINK), rising lamp by lamp to the link's level against the SAFETY LINE (the 3 dB margin):
     green above it, red as the setting satellite sinks below it, draining at the handover, rising again for the
     new one;
   - the dish's AZ and EL giant in the foot, under the horizon; the phase on a slab beside them (inverted on the
     original's strobes at the handover, the loss and the reacquisition), ending on a green 回線確立 /
     LINK ESTABLISHED.
   Same random draws, timeline and sounds as the original (satlink.js). */
EVN('satlink', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  // ---- the original's setup, draw for draw ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    reacq = pin === 'reacq' || (pin !== 'clean' && chance(0.35)),
    sd = rr(0, 99),
    clk0 = ri(3, 40) * 60 + ri(0, 59),
    stn = ri(2, 9),
    nA = `NV-${pad(ri(1, 19))}`,
    nB = `NV-${pad(ri(20, 39))}`,
    tHO = snap(rr(5.8, 6.4)),
    eA = rr(50, 76),
    dA = (chance(0.5) ? 1 : -1) * rr(130, 180),
    azRA = rr(0, 360),
    vA = rr(0.045, 0.058),
    uHA = 1 - Math.asin(11 / eA) / Math.PI,
    eB = rr(45, 70),
    dB = (chance(0.5) ? 1 : -1) * rr(120, 170),
    vB = rr(0.045, 0.058),
    uHB = Math.asin(14 / eB) / Math.PI,
    azRB = azRA + dA + (chance(0.5) ? 1 : -1) * rr(35, 70) - uHB * dB,
    NS = ri(9, 13), // reacq: the spiral step where the carrier turns up
    SSTEP = 0.8,
    off = reacq ? [SPIRAL[NS][0] * SSTEP, SPIRAL[NS][1] * SSTEP] : [0, 0];
  const pass = (azR, d, em, u) => ({ az: azR + d * u, el: em * Math.sin(Math.PI * u) }),
    uA = t => uHA + (t - tHO) * vA,
    uB = t => uHB + (t - tHO) * vB,
    satA = t => pass(azRA, dA, eA, uA(t)),
    satB = t => pass(azRB, dB, eB, uB(t)),
    satBx = t => {
      const p = satB(t);
      return { az: p.az + off[0], el: p.el + off[1] };
    };
  // the dish, simulated on twos
  const SR12 = 12,
    MAXT = 24,
    DA = [],
    DE = [],
    GA = [],
    GE = [];
  let tA = null,
    tB = null,
    tF = null;
  {
    const a0 = satA(0);
    let az = a0.az + (chance(0.5) ? 1 : -1) * rr(70, 120),
      el = 88;
    for (let k = 0; k <= MAXT * SR12; k++) {
      const t = k / SR12;
      let g;
      if (t < tHO) g = satA(t);
      else if (reacq && tB !== null && tF === null) {
        const s = Math.min(NS, Math.floor((k - Math.round(tB * SR12)) / 2)),
          p = satB(t);
        g = { az: p.az + SPIRAL[s][0] * SSTEP, el: p.el + SPIRAL[s][1] * SSTEP };
      } else g = tF !== null ? satBx(t) : satB(t);
      DA.push(az);
      DE.push(el);
      GA.push(g.az);
      GE.push(g.el);
      const da = wrap(g.az - az),
        de = g.el - el,
        err = Math.hypot(da, de);
      if (tA === null && t < tHO && err < 0.4) tA = snap(t);
      if (tB === null && t >= tHO && err < 0.4) tB = snap(t);
      if (reacq && tB !== null && tF === null && k >= Math.round(tB * SR12) + NS * 2 + 1 && err < 0.4) tF = snap(t);
      az += clamp(da, -6, 6);
      el += clamp(de, -3.5, 3.5);
    }
    tA = tA ?? 2;
    tB = tB ?? tHO + 1.5;
    tF = reacq ? (tF ?? tB + 2) : tB;
  }
  const LK = 4 * AF,
    tLA = tA + 4 * LK + 2 * AF,
    tLB = tF + 4 * LK + 2 * AF,
    dur = tLB + 2.3,
    dish = t => {
      const k = clamp(Math.floor(t * SR12 + 1e-6), 0, DA.length - 1);
      return { az: DA[k], el: DE[k], gaz: GA[k], gel: GE[k] };
    },
    lamp = (i, t) => (t >= tA + (i + 1) * LK && t < tHO) || t >= tF + (i + 1) * LK,
    linked = t => (t >= tLA - 2 * AF && t < tHO) || t >= tLB - 2 * AF,
    target = t => (t < tHO ? satA(t) : tF !== null && t >= tF ? satBx(t) : satB(t)),
    searching = t => reacq && t >= tB && t < tF;
  // the link budget's constants (drawn here as in the original, so both versions run the same; the margin decides
  // when the target's label warns)
  const EIRP = rr(66, 70),
    GT = rr(11, 14),
    REQ = rr(112, 114),
    margin = el => {
      const e = Math.max(1, el),
        fs = 92.45 + 20 * Math.log10(30) + 20 * Math.log10(slant(e)),
        at = Math.min(9.5, 1.3 / Math.sin(e * D2R));
      return EIRP - fs - at + GT + 228.6 - REQ;
    };
  const PH = [
    [tA, 'ACQUIRING', '捕捉中', 'a'],
    [tLA, 'SYNCHRONIZING', '同期中', 'b'],
    [tHO, `TRACKING ${nA}`, '追尾中', 'a'],
    [tB, 'HANDOVER', '衛星切替', 'b'],
    ...(reacq
      ? [
          [tF, 'SIGNAL LOST', '信号喪失', 'r'],
          [tLB, 'REACQUIRED', '再捕捉', 'b'],
        ]
      : [[tLB, 'SYNCHRONIZING', '同期中', 'b']]),
    [1e9, 'LINK ESTABLISHED', '回線確立', 'g'],
  ];
  // the terrain mask (the original's, from its seed): elevation every 15° of azimuth, a ridge near 105°
  const mk = Array.from({ length: 24 }, (_, i) => 2 + 6 * hash(i * 3.7 + sd) + (Math.abs(i - 7) < 2 ? 4 : 0)),
    mask = az => {
      const f = ((((az % 360) + 360) % 360) / 15) % 24,
        i = Math.floor(f);
      return lerp(mk[i], mk[(i + 1) % 24], f - i);
    },
    ridge = mk.indexOf(Math.max(...mk)) * 15;
  // the link's level (0–1) at an elevation, and where the 3 dB safety line stands
  const lvOf = el => clamp((margin(Math.max(0.5, el)) + 2) / 17, 0.05, 1),
    THR = 5 / 17,
    NSEG = 20;
  // the bank's four bars (the lock chain: carrier, bit sync, frame sync, uplink), 0–1 in held steps on twos: each
  // rises to the link's level as its lamp lights; after the handover the old link drains, then the new one's light
  function bars(lt) {
    const t = quant(lt, 12),
      st = v => Math.floor(clamp(v, 0, 1) * NSEG) / NSEG,
      j = i => (hash(Math.floor(lt * 6) * 1.37 + i * 7.7 + sd) - 0.5) * 0.06;
    return [0, 1, 2, 3].map(i => {
      if (t < tHO) return lamp(i, t) ? st(lvOf(satA(t).el) * (1 - 0.03 * i) + j(i)) : 0;
      if (lamp(i, t)) return st(lvOf(target(t).el) * (1 - 0.03 * i) + j(i));
      return st(lvOf(satA(tHO).el) * Math.max(0, 1 - Math.floor((t - tHO) * 12) * 0.2));
    });
  }
  // the chart's window: 360° of azimuth centred on the sky the two passes use
  const AC = (() => {
    const p = [satA(0), satA(tHO), satB(tHO), satB(dur)];
    return (
      (Math.atan2(...[0, 1].map(k => p.reduce((s, q) => s + (k ? Math.cos : Math.sin)(q.az * D2R), 0))) / D2R + 360) %
      360
    );
  })();

  /* ---------- layout: the chart over the foot (AZ, EL, the slab); the title and the signal bank at the right
     (on a tall screen the bank and the readouts under the chart) ---------- */
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}|${h}`;
    if (key === gk) return G;
    gk = key;
    let C, B, F;
    if (!port) {
      // the AZ and EL side by side, then the slab; stacked, the slab beside them, on a squarish screen
      const narrow = w < 1150,
        bw = clamp(w * 0.2, 210, 380),
        x1 = w - 30 - bw - 40;
      C = { x0: 30, x1, top: 96, hz: 600 }; // the chart: el 90 at top, the horizon at hz
      B = { x0: w - 30 - bw, x1: w - 30, y0: 150, y1: h - 56, ty: 30, narrow }; // the bank; the title above it
      if (!narrow) {
        const rs = clamp((x1 - 30) * 0.085, 70, 112);
        F = { az: [30, h - 50], el: [30 + rs * 3.65, h - 50], rs };
        F.sl = [30 + rs * 6.75, 660, x1 - 30 - rs * 6.75, h - 40 - 660];
      } else {
        const rs = 66;
        F = { az: [30, 700 + rs], el: [30, 750 + 2 * rs], rs };
        F.sl = [30 + rs * 3.7, 660, x1 - 30 - rs * 3.7, h - 40 - 660];
      }
    } else {
      const short = h < 1500,
        ch = clamp(h * (short ? 0.36 : 0.4), 400, 800),
        top = short ? 172 : 190;
      C = { x0: 24, x1: w - 24, top, hz: top + ch };
      const by0 = C.hz + 110,
        sh = short ? 120 : 180,
        by1 = h - sh - (short ? 60 : 90),
        // AZ and EL beside the bank (AZ at its head, EL at its foot), each a label over its figures
        rs = Math.min(short ? 84 : 112, (by1 + 30 - by0 - 90) / 2);
      B = { x0: 24, x1: w * 0.5, y0: by0 + 40, y1: by1, ty: short ? 34 : 46 };
      F = { az: [w * 0.5 + 40, by0 + 40 + rs], el: [w * 0.5 + 40, Math.max(by0 + 90 + 2 * rs, by1 + 20)], rs };
      F.sl = [24, h - sh - (short ? 24 : 50), w - 48, sh];
    }
    C.w = C.x1 - C.x0;
    C.h = C.hz - C.top;
    return (G = {
      port,
      w,
      h,
      C,
      B,
      F,
      KS: port ? 30 : 34, // units a search step (the spiral, magnified round the predicted spot)
      ax: az => C.x0 + (((((az - AC + 180) % 360) + 360) % 360) / 360) * C.w,
      ey: el => C.hz - (el / 90) * C.h,
    });
  }

  /* ---------- the chart and the bank's frame, one picture ---------- */
  const board = {};
  function drawBoard(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { C, B, F, ax, ey, port } = g,
        O = A('a');
      // the azimuth rules along the top and under the horizon (877's ticked rule), every 5°, labelled every 30°
      const rt = C.top - 26,
        rb = C.hz + 30;
      pen(O, 2.5);
      X.beginPath();
      for (const y of [rt, rb]) {
        X.moveTo(0, y);
        X.lineTo(C.x1 + 20, y);
      }
      for (let a = 0; a < 360; a += 5) {
        const x = ax(a),
          l = a % 30 ? (a % 10 ? 7 : 12) : 20;
        X.moveTo(x, rt);
        X.lineTo(x, rt + l);
        X.moveTo(x, rb);
        X.lineTo(x, rb - l);
      }
      X.stroke();
      const CARD = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      // the bearings every 30° (only the cardinal points on a narrow chart)
      const step = C.w < 700 ? 90 : 30;
      for (let a = 0; a < 360; a += 30) {
        const x = ax(a),
          s = CARD[a] ? `${CARD[a]} ${pad(a, 3)}` : pad(a, 3);
        if (a % step && !CARD[a]) continue;
        if (x < C.x0 + 30 || x > C.x1 - 30) continue;
        if (CARD[a]) lbox(s, x, rt - 34, 18, 'a', true, 'center');
        else T(s, x, rt - 10, FB(18 / 0.72, 900), O, 'center', 'alphabetic', 0.8);
        T(pad(a, 3), x, rb + 26, FB(16 / 0.72, 900), A('a', 0.8), 'center', 'alphabetic', 0.8);
      }
      // the grid: + crosses every 30° of azimuth and 15° of elevation (877)
      pen(A('a', 0.75), 2.5);
      X.beginPath();
      for (let a = 0; a < 360; a += 30)
        for (let e = 15; e < 90; e += 15) {
          const x = ax(a),
            y = ey(e);
          if (x < C.x0 + 20 || x > C.x1 - 10) continue;
          X.moveTo(x - 15, y);
          X.lineTo(x + 15, y);
          X.moveTo(x, y - 15);
          X.lineTo(x, y + 15);
        }
      X.stroke();
      // the elevation scale down the left, signed, the horizon ±0; ticks again at the right
      pen(O, 2.5);
      X.beginPath();
      X.moveTo(C.x0, ey(90) - 6);
      X.lineTo(C.x0, C.hz + 6);
      X.moveTo(C.x1, ey(90) - 6);
      X.lineTo(C.x1, C.hz + 6);
      for (let e = 0; e <= 90; e += 5) {
        const y = ey(e),
          l = e % 15 ? 8 : 16;
        X.moveTo(C.x0, y);
        X.lineTo(C.x0 + l, y);
        X.moveTo(C.x1, y);
        X.lineTo(C.x1 - l, y);
      }
      X.stroke();
      for (let e = 15; e <= 90; e += 15)
        T(`+${e}`, C.x0 + 22, ey(e) + 7, FB(17 / 0.72, 900), O, 'left', 'alphabetic', 0.8);
      {
        const bw = lbox('ELEVATION', C.x0 + 70, ey(90) - 13, 16, 'a', false, 'left', '#000');
        T('仰角', C.x0 + 80 + bw, ey(90) - 13 + 12, FM(16), O, 'left', 'middle');
      }
      // the horizon, and the mask over it: the Hakone ridge as stacked contour lines
      pen(O, 4);
      X.beginPath();
      X.moveTo(C.x0, C.hz);
      X.lineTo(C.x1, C.hz);
      X.stroke();
      T('±0', C.x0 + 22, C.hz - 8, FB(17 / 0.72, 900), O, 'left', 'alphabetic', 0.8);
      const fr = [1, 0.74, 0.5, 0.27];
      fr.forEach((f, k) => {
        pen(k ? A('a', 0.7) : A('b'), k ? 2 : 3);
        X.beginPath();
        for (let i = 0; i <= 180; i++) {
          const a = AC - 180 + i * 2,
            wob = k ? (hash(i * 0.37 + k * 5.1 + sd) - 0.5) * 0.6 : 0,
            x = C.x0 + (i / 180) * C.w,
            y = ey(mask(a) * f + wob);
          if (i) X.lineTo(x, y);
          else X.moveTo(x, y);
        }
        X.stroke();
      });
      {
        const x = ax(ridge),
          y = ey(mask(ridge)),
          al = x > C.x1 - 260 ? 'right' : 'left';
        pen(A('b'), 2);
        X.beginPath();
        X.moveTo(x, y - 4);
        X.lineTo(x, y - 40);
        X.stroke();
        lbox(
          `HAKONE RIDGE // MASK ${Math.round(mask(ridge))}°`,
          x + (al === 'left' ? -8 : 8),
          y - 70,
          16,
          'b',
          false,
          al,
          '#000'
        );
      }
      // the title (over the bank; at the top on a tall screen)
      cap(
        'SATELLITE UPLINK',
        B.narrow ? `衛星通信   STN 0${stn}` : `衛星通信   GROUND STN 0${stn} // KA 30 GHz`,
        port ? 24 : B.x0,
        B.ty,
        port ? 26 : 24
      );
      // the bank's frame: a ticked scale down its left, SIGNAL boxed at its head, the SAFETY LINE across it
      const sx = B.x0 + 46,
        ty = B.y1 - THR * (B.y1 - B.y0);
      pen(O, 2.5);
      X.beginPath();
      X.moveTo(sx, B.y0 - 30);
      X.lineTo(sx, B.y1);
      for (let i = 0; i <= NSEG; i += 2) {
        const y = B.y1 - (i / NSEG) * (B.y1 - B.y0);
        X.moveTo(sx, y);
        X.lineTo(sx + 12, y);
      }
      X.stroke();
      if (B.narrow) lbox('SIGNAL', B.x0, B.y0 - 44, 22, 'a', false, 'left', '#000');
      else
        T(
          '信号',
          sx + 26 + lbox('SIGNAL', sx + 18, B.y0 - 44, 22, 'a', false, 'left', '#000'),
          B.y0 - 28,
          FM(22),
          O,
          'left',
          'middle'
        );
      T('±0', sx - 8, ty - 6, FB(17 / 0.72, 900), O, 'right', 'alphabetic', 0.8);
      const bw = (B.x1 - sx - 20) / 4;
      (bw < 56 ? ['CAR', 'BIT', 'FRM', 'LNK'] : ['CARR', 'BIT', 'FRAME', 'LINK']).forEach((s, i) =>
        T(
          s,
          sx + 20 + i * bw + bw * 0.42,
          B.y1 + 26,
          FB(Math.min(15, bw * 0.36) / 0.72, 900),
          O,
          'center',
          'alphabetic',
          0.8
        )
      );
      // the foot's labels
      T('AZIMUTH  方位角', F.az[0], F.az[1] - F.rs - 20, FC(port ? 22 : 20, 700), O, 'left');
      T('ELEVATION  仰角', F.el[0], F.el[1] - F.rs - 20, FC(port ? 22 : 20, 700), O, 'left');
    });
  }

  // the chart position of an azimuth / elevation
  const P = (g, p) => [g.ax(p.az), g.ey(p.el)];
  // a pass's arc, horizon to horizon (broken where it wraps round the chart's edge)
  function arc(g, azR, d, em, sh = [0, 0]) {
    X.beginPath();
    let px = null;
    for (let i = 0; i <= 90; i++) {
      const p = pass(azR, d, em, i / 90),
        x = g.ax(p.az) + sh[0],
        y = g.ey(p.el) + sh[1];
      if (px === null || Math.abs(x - px) > g.C.w / 2) X.moveTo(x, y);
      else X.lineTo(x, y);
      px = x;
    }
    X.stroke();
  }
  // a satellite: a small solid square with its name boxed beside it
  function satMark(g, x, y, name, k, pred) {
    if (pred) {
      pen(A(k), 3, [8, 6]);
      X.strokeRect(x - 16, y - 16, 32, 32);
      X.setLineDash([]);
    } else {
      FR(x - 9, y - 9, 18, 18, '#000');
      FR(x - 7, y - 7, 14, 14, A(k));
    }
    const rt = x < g.C.x1 - 160;
    lbox(pred ? `${name} PRED` : name, rt ? x + 24 : x - 24, y - 44, 20, k, false, rt ? 'left' : 'right', '#000');
  }
  // the dish's reticle: a big + through a square box; a green LOCK tag on it once locked
  function reticle(x, y, k, locked) {
    const c = A(k),
      b = 38,
      a = 62,
      gp = 12;
    pen('#000', 10);
    X.beginPath();
    X.moveTo(x - a, y);
    X.lineTo(x + a, y);
    X.moveTo(x, y - a);
    X.lineTo(x, y + a);
    X.stroke();
    pen(c, 4);
    X.beginPath();
    X.moveTo(x - a, y);
    X.lineTo(x - gp, y);
    X.moveTo(x + gp, y);
    X.lineTo(x + a, y);
    X.moveTo(x, y - a);
    X.lineTo(x, y - gp);
    X.moveTo(x, y + gp);
    X.lineTo(x, y + a);
    // the box, open where the arms cross it
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      X.moveTo(x + sx * b, y + sy * 8);
      X.lineTo(x + sx * b, y + sy * b);
      X.lineTo(x + sx * 8, y + sy * b);
    }
    X.stroke();
    if (locked) lbox('LOCK', x + b + 8, y + b - 4, 22, 'g', true, 'left');
  }

  return flickered({
    dur,
    draw(lt) {
      const k12 = Math.floor(lt * SR12 + 1e-6),
        d = dish(lt),
        err = Math.hypot(wrap(d.gaz - d.az), d.gel - d.el),
        slew = err > 1;
      once('in', true, () => (sfx('stat'), sfx('hydraulic')));
      if (slew) once('sv' + Math.floor(k12 / 5), true, () => chatS('servo'));
      for (let i = 0; i < 4; i++) {
        once('la' + i, lt >= tA + (i + 1) * LK && lt < tHO, () => chatS(i === 3 ? 'relay' : 'stepper'));
        once('lb' + i, lt >= tF + (i + 1) * LK, () => chatS(i === 3 ? 'relay' : 'stepper'));
      }
      once('lockA', lt >= tLA, () => sfx('lock'));
      once('ho', lt >= tHO, () => (sfx('relay'), sfx('hydraulic')));
      if (reacq) {
        once('lost', lt >= tB, () => sfx('ng'));
        if (searching(lt)) once('s' + Math.floor(k12 / 2), true, () => chatS('tick', true));
        once('found', lt >= tF, () => sfx('lock'));
      }
      once('fin', lt >= tLB, () => sfx('ok'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { C, B, F, KS } = g,
        qt = quant(lt, 12),
        ho = lt >= tHO,
        srch = searching(lt),
        found = !reacq || lt >= tF,
        lk = linked(lt),
        mag = ([dx, dy]) => [(dx / SSTEP) * KS, (-dy / SSTEP) * KS];
      putBoard(drawBoard(g));

      /* --- the passes: bold arcs, the one the dish works solid, the other dashed and dim --- */
      X.save();
      X.beginPath();
      X.rect(C.x0, C.top - 10, C.w, C.h + 10);
      X.clip();
      X.lineCap = 'round';
      pen(A('w', ho ? 0.45 : 1), ho ? 4 : 7, ho ? [14, 12] : null);
      arc(g, azRA, dA, eA);
      const shB = reacq && found ? mag(off) : [0, 0];
      pen(A('w', ho ? 1 : 0.45), ho ? 7 : 4, ho ? null : [14, 12]);
      arc(g, azRB, dB, eB, shB);
      X.setLineDash([]);
      X.lineCap = 'butt';
      // the search: the square spiral round the predicted spot, thin, walked in red
      const pB = P(g, satB(qt)),
        sp = Math.max(0, Math.min(NS, Math.floor((k12 - Math.round(tB * SR12)) / 2)));
      if (srch) {
        pen(A('r', 0.45), 2);
        X.beginPath();
        for (let i = 0; i <= NS + 12; i++) {
          const [ox, oy] = mag(SPIRAL[i].map(v => v * SSTEP));
          i ? X.lineTo(pB[0] + ox, pB[1] + oy) : X.moveTo(pB[0] + ox, pB[1] + oy);
        }
        X.stroke();
        pen(A('r'), 3);
        X.beginPath();
        for (let i = 0; i <= sp; i++) {
          const [ox, oy] = mag(SPIRAL[i].map(v => v * SSTEP));
          i ? X.lineTo(pB[0] + ox, pB[1] + oy) : X.moveTo(pB[0] + ox, pB[1] + oy);
        }
        X.stroke();
      }
      // the satellites where they are now (above the horizon)
      const sA = satA(qt),
        sB = satB(qt);
      if (sA.el > 0) satMark(g, ...P(g, sA), nA, ho ? 'a' : 'w', false);
      if (sB.el > 0) {
        if (reacq && lt >= tB && !found) satMark(g, ...pB, nB, 'r', true);
        else {
          const [ox, oy] = reacq && found ? mag(off) : [0, 0];
          satMark(g, pB[0] + ox, pB[1] + oy, nB, ho ? 'w' : 'a', false);
        }
      }
      // the dish's reticle: where the dish points (on the spiral while it searches; off the predicted spot by the
      // magnified offset once the new satellite is found where it really is)
      {
        let x, y;
        if (srch) {
          const [ox, oy] = mag(SPIRAL[sp].map(v => v * SSTEP));
          [x, y] = [pB[0] + ox, pB[1] + oy];
        } else if (reacq && found) {
          const [ox, oy] = mag(off),
            [tx, ty] = P(g, satBx(lt)),
            [dx, dy] = P(g, d);
          [x, y] = [pB[0] + ox + dx - tx, pB[1] + oy + dy - ty];
        } else [x, y] = P(g, d);
        reticle(x, y, srch ? 'r' : lk ? 'g' : 'w', lk);
      }
      X.restore();

      /* --- the bank: four bars of segments against the SAFETY LINE, green above it, red below --- */
      {
        const v = bars(lt),
          sx = B.x0 + 46,
          bw = (B.x1 - sx - 20) / 4,
          sh = (B.y1 - B.y0) / NSEG,
          on = v.filter(q => q > 0),
          k = on.length && on.reduce((a, b) => a + b, 0) / on.length >= THR ? 'g' : 'r';
        X.fillStyle = A(k);
        X.beginPath();
        v.forEach((q, i) => {
          const n = Math.round(q * NSEG),
            x = sx + 20 + i * bw;
          for (let s = 0; s < n; s++) X.rect(x, B.y1 - (s + 1) * sh + 2, bw * 0.84, sh - 5);
        });
        X.fill();
        // the SAFETY LINE over the bars (57855)
        const ty = B.y1 - THR * (B.y1 - B.y0);
        FR(B.x0, ty - 2, B.x1 - B.x0, 4, A('b'));
        lbox('SAFETY LINE', sx + 10, ty - 14, 17, 'b', false, 'left', '#000');
        const nm = ho ? nB : nA;
        lbox(nm, B.x1, B.y0 - 44, 22, reacq && lt >= tB && !found ? 'r' : 'a', false, 'right', '#000');
      }

      /* --- the foot: the dish's AZ and EL giant, the phase on a slab --- */
      {
        const az = (((d.az % 360) + 360) % 360).toFixed(2),
          el = d.el.toFixed(2),
          dk = srch ? 'r' : 'w';
        for (const [v, [x, y]] of [
          [az + '°', F.az],
          [el + '°', F.el],
        ])
          T(v, x, y, FB(F.rs / 0.72, 900), A(dk), 'left', 'alphabetic', 0.62);
        const pi = PH.findIndex(p => lt < p[0]),
          [, en, jp, k] = PH[pi],
          tBeg = pi ? PH[pi - 1][0] : 0,
          fin = pi === PH.length - 1,
          inv =
            strobe(lt - tHO, 5, [1, 1, 1, 1, 5], false) ||
            (reacq && strobe(lt - tB, 5, [1, 1, 1, 1, 4], false)) ||
            (reacq && strobe(lt - tF, 5, [1, 1, 3], false)),
          solid = fin ? lt - tBeg > 0.4 || flip(lt - tBeg, 5) : k === 'r' ? flip(lt - tBeg, 5) : !inv,
          [x, y, sw, sh] = F.sl,
          c = A(k),
          ink = solid ? '#000' : c,
          jf = Math.min(
            sh * 0.36,
            fit(jp, z => FM(z), sw - 40, 999)
          ),
          ef = Math.min(
            sh * 0.2,
            fit(en, z => FB(z / 0.72, 900), sw - 40, 99, 0.8)
          );
        FR(x - 6, y - 6, sw + 12, sh + 12, '#000');
        if (solid) FR(x, y, sw, sh, c);
        else SR(x + 2, y + 2, sw - 4, sh - 4, c, 4);
        TI(jp, x + 20, y + sh * 0.12 + jf * 0.88, FM(jf, 900), ink, 'left', 'alphabetic');
        T(en, x + 20, y + sh - sh * 0.13, FB(ef / 0.72, 900), ink, 'left', 'alphabetic', 0.8);
      }
      X.restore();
    },
  });
});
