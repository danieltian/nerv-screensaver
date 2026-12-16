import { X } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, n1, pad, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit, fontKey } from '../core/type.js';
import { FR, SR, flickered, lbox, seven, stripes } from '../core/draw.js';
import { boardLayer, putBoard } from '../core/layer.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24;

/* Flight attitude, NERV version: the psychographic display (147840 / 15169: a ruled frame with its title boxed on
   the top rule, labelled lines running in from the left and bending to meet at one point, a signed scale with dense
   ticks along the bottom rule). The screen is the drop's flight profile, edge to edge: the distance to the drop
   zone across (NM, signed, ±0 over the zone), the altitude up.
   - the approach corridors are ten thin yellow lines (CORRIDOR A¹ … A¹⁰) running level from the left edge, bending
     where the descent begins and meeting at the gate onto the release run; the run carries on level to the
     release point over ±0, a dashed drop line under it to the drop zone, a hatched bracket on the bottom scale;
   - the flown track is a white trace drawn on twos from the start, jittering through the turbulence (a hatched
     band marks it), the transport a boxed + with its call sign and the cargo unit's tag hung under it;
   - at the release the tag drops down the drop line in held steps onto the zone, which goes white for a cel and
     green, and the trace climbs away; at an abort (?v=abort|release) the zone goes dark and the transport climbs
     away over it with the unit still on its hooks;
   - the release countdown giant in seven segments (red for its last three seconds, frozen at an abort), the phase
     on a slab over it (RELEASE ABORT swapping red and black, then held), the four hooks as plates (LOCKED, ARMED,
     RELEASED, FAULT) with their loads, pitch, roll, altitude and speed as plain figures by the title.
   Same random draws, timeline and sounds as the original (horizon.js). */
EVN('horizon', { tv: 1.1, eoe: 1.0, rb: 1.3 }, 'plan', () => {
  // ---- the original's setup, copied draw for draw (the slider replays the same random state) ----
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    abort = pin === 'abort' || (pin !== 'release' && chance(0.35)),
    sd = rr(0, 99),
    flt = pad(ri(1, 4)),
    clk0 = ri(10, 50) * 60 + ri(0, 59),
    tT0 = Math.round(rr(2.0, 2.5) * 24) * AF, // turbulence
    tT1 = tT0 + Math.round(rr(2.3, 2.7) * 24) * AF,
    tAp = tT1, // approach: the turn onto the drop heading
    tArm = tAp + 0.6,
    tC0 = tAp + Math.round(1.9 * 24) * AF, // the countdown starts
    CD = 3,
    tR = tC0 + CD, // release
    tAb = abort ? tC0 + Math.round(rr(1.7, 2.1) * 24) * AF : 1e9, // hook fault
    fh = ri(0, 3), // the hook that fails
    tEnd = abort ? tAb : tR,
    dur = tEnd + (abort ? 2.8 : 2.4),
    sm = p => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p)),
    hd0 = ri(240, 300),
    turn = (chance(0.5) ? 1 : -1) * ri(32, 46),
    hdZ = (hd0 + turn + 360) % 360,
    v0 = ri(280, 300),
    vZ = ri(205, 215),
    a0 = ri(84, 96) * 100,
    aZ = ri(55, 64) * 100,
    loads = [0, 1, 2, 3].map(() => rr(296, 324)),
    tot = loads.reduce((a, b) => a + b, 0);
  const turb = t => (t < tT0 || t > tT1 ? 0 : Math.min(1, (t - tT0) / 0.25, (tT1 - t) / 0.4)),
    turnU = t => sm((t - tAp) / 1.6),
    nz = (t, f, k) => n1(t * f + sd + k * 17.3);
  function att(t) {
    const tb = turb(t),
      bank = Math.sin(Math.PI * clamp((t - tAp) / 1.6, 0, 1)) * 24 * Math.sign(turn);
    let roll = 1.2 * nz(t, 0.8, 1) + tb * (11 * nz(t, 3.1, 2) + 4 * nz(t, 7.3, 3)) + bank,
      pitch = 2 + 0.5 * nz(t, 0.6, 4) + tb * (4 * nz(t, 2.7, 5) + 1.5 * nz(t, 6.1, 6));
    if (t > tAp) pitch -= 3.5 * Math.sin(Math.PI * clamp((t - tAp) / 1.9, 0, 1));
    if (!abort && t > tR) pitch += 4.5 * sm((t - tR) / 0.35) * (1 - 0.4 * sm((t - tR - 0.6) / 1.2));
    if (abort && t > tAb + 0.3) {
      const u = sm((t - tAb - 0.3) / 0.9);
      pitch += 8 * u;
      roll += -Math.sign(turn) * 18 * u;
    }
    return [roll, pitch];
  }
  const hdg = t => {
      let h = hd0 + turn * turnU(t) + 0.6 * nz(t, 0.5, 7) + turb(t) * 3 * nz(t, 2.2, 8);
      if (abort && t > tAb + 0.3) h += -Math.sign(turn) * 14 * sm((t - tAb - 0.3) / 2.2);
      return (h + 720) % 360;
    },
    alt = t => {
      let a = lerp(a0, aZ, sm((t - tAp + 0.2) / 2.0)) + 12 * nz(t, 0.7, 11) + turb(t) * 90 * nz(t, 2.4, 12);
      if (!abort && t > tR) a += 260 * sm((t - tR) / 2);
      if (abort && t > tAb + 0.3) a += 900 * sm((t - tAb - 0.3) / 2.4);
      return a;
    };
  // the hooks: LOCK → ARMED → OPEN (or FAULT, and the rest back to LOCK)
  function hook(i, t) {
    if (abort && t >= tAb) {
      if (i === fh) return 'FAULT';
      return t < tAb + 0.5 + i * 3 * AF ? 'ARMED' : 'LOCK';
    }
    if (t >= tR + i * 2 * AF) return t < tR + i * 2 * AF + AF ? 'WHITE' : 'OPEN';
    if (t >= tArm + i * 4 * AF) return 'ARMED';
    return 'LOCK';
  }
  const tFall = tR + 7 * AF; // the unit leaves after the last hook opens
  // the route (the same draws as the original's map), the DZ its fourth point
  const rp = [[rr(-0.04, 0.04), rr(0.6, 0.85)]];
  for (let i = 1; i < 5; i++) {
    const [px, py] = rp[i - 1];
    rp.push([px + rr(0.2, 0.26), clamp(py + rr(-0.32, 0.22), i >= 3 ? 0.42 : 0.12, 0.88)]);
  }
  const segL = rp.slice(1).map((p, i) => Math.hypot(p[0] - rp[i][0], p[1] - rp[i][1])),
    LT = segL.reduce((a, b) => a + b, 0),
    uDZ = segL.slice(0, 3).reduce((a, b) => a + b, 0) / LT,
    u0 = uDZ * rr(0.42, 0.5),
    routeU = t => {
      const q = quant(t, 12);
      return abort && q > tAb ? lerp(u0, uDZ, tAb / tR) + ((q - tAb) / tR) * (uDZ - u0) : lerp(u0, uDZ, q / tR);
    },
    NMK = rr(150, 190);
  // the original's coastline and contour rings (drawn only there; their draws keep the random state in step)
  {
    const landL = chance(0.5);
    let x = rr(0.35, 0.65);
    for (let i = 0; i <= 16; i++) x = clamp(x + rr(-0.07, 0.07), 0.2, 0.8);
    for (let i = 0; i < 2; i++) [landL ? rr(0.06, 0.2) : rr(0.8, 0.94), rr(0.2, 0.8), rr(0.05, 0.1)];
  }
  void tot;
  void clk0;
  void hdZ;

  const PH = [
    [tT0, 'CRUISE', '巡航', 'a'],
    [tT1, 'TURBULENCE', '乱気流', 'b'],
    [tC0, 'DZ APPROACH', '投下進入', 'a'],
    [tEnd, 'RELEASE', '投下秒読み', 'r'],
    [1e9, abort ? 'RELEASE ABORT' : 'PAYLOAD RELEASED', abort ? '投下中止' : '投下', abort ? 'r' : 'g'],
  ];

  // ---- the profile: the signed distance to the zone (NM: −D0 at the start, ±0 over it), the altitude ----
  const dnm = t => (routeU(t) - uDZ) * LT * NMK,
    D0 = -dnm(0),
    xB = dnm(tAp - 0.2), // the descent begins: where the corridors bend
    xG = dnm(tAp + 1.8), // and ends: where they meet, the gate onto the release run
    kc = clamp(Math.floor((a0 - aZ - 400) / 500), 2, 8), // the transport's corridor, counted from the lowest
    LV = Array.from({ length: 10 }, (_, i) => a0 + 500 * (i - kc)), // the corridors' levels, ft
    AB = aZ - 1500, // the chart's floor and ceiling, ft
    AT = LV[9] + 350,
    toGo = lt => (abort && lt >= tAb ? tR - tAb : Math.max(0, tR - quant(lt, 12))),
    TF = 0.5, // the fall, s
    tLand = tFall + TF,
    fallF = lt => (abort || lt < tFall ? 0 : Math.min(1, (quant(lt - tFall, 12) / TF) ** 2)),
    bob = q => turb(q) * (16 * nz(q, 3.1, 2) + 6 * nz(q, 7.3, 3)), // the trace's jitter, units
    gLoad = t => 1 + turb(t) * 0.38 * nz(t, 4.1, 13) + 0.015 * nz(t, 1.3, 14),
    load = (i, t) => {
      if (!abort && t >= tR + i * 2 * AF) return t < tFall ? loads[i] * 0.4 : 0;
      return loads[i] * gLoad(t) + turb(t) * 30 * nz(t, 5.1, 20 + i);
    },
    spd = t => {
      let v = lerp(v0, vZ, sm((t - tAp) / 1.8)) + 1.5 * nz(t, 0.9, 9) + turb(t) * 11 * nz(t, 3.3, 10);
      if (!abort && t > tR) v += 14 * sm((t - tR) / 1.6);
      if (abort && t > tAb + 0.3) v += 22 * sm((t - tAb - 0.3) / 2);
      return v;
    },
    HW = { LOCK: 'LOCKED', ARMED: 'ARMED', OPEN: 'RELEASED', WHITE: 'RELEASED', FAULT: 'FAULT' };

  // ---- layout: the chart edge to edge between two rules; the slab and the countdown right of the gate, the hooks
  // in the corner under the lowest corridor (on a tall screen: the slab and the countdown above the chart, the hooks
  // right of the gate) ----
  let gk = '',
    G = null;
  function geo(w, h, port) {
    const key = `${w}x${h}`;
    if (key === gk) return G;
    gk = key;
    const short = h < 1500;
    let g;
    if (!port) g = { M: 48, ty: 30, sy: 148, sh: 84, yT: 124, yB: 798, XL: -D0 * 1.27, lf: 17, vh: 30 };
    else if (!short)
      g = { M: 40, ty: 44, sy: 290, sh: 96, ch: 200, yT: 730, yB: h - 150, XL: -D0 * 1.2, lf: 19, vh: 32 };
    else g = { M: 40, ty: 36, sy: 244, sh: 70, ch: 116, yT: 524, yB: h - 100, XL: -D0 * 1.2, lf: 18, vh: 28 };
    Object.assign(g, { port, short, w, h, XR: D0 * (port ? 0.26 : 0.34) });
    g.c0 = g.yT + 28;
    g.c1 = g.yB - 12;
    g.X = v => ((v - g.XL) / (g.XR - g.XL)) * w;
    g.Y = a => g.c0 + ((AT - a) / (AT - AB)) * (g.c1 - g.c0);
    g.blk = port ? [g.M, w - g.M] : [Math.max(g.X(xG) + 56, w - 660), w - g.M];
    const bw = g.blk[1] - g.blk[0];
    if (!port) g.ch = Math.min(170, (bw - 10) / 2.94);
    g.cy = g.sy + g.sh + (port ? (short ? 48 : 70) : 52);
    // the hooks: a row of four under the lowest corridor, left of the bend; on a tall screen a column of four (two
    // by two on a short one) right of the gate, clear of the climb after an abort
    if (!port) {
      const hw = g.X(xB) - 28 - g.M,
        n = hw >= 4 * 112 + 36 ? 4 : 2;
      g.hk = { x: g.M, y: g.Y(LV[0]) + 24, n, pw: (hw - 12 * (n - 1)) / n, ph: n === 4 ? 62 : 54 };
    } else {
      const x = g.X(xG) + 44,
        n = short ? 2 : 1;
      g.hk = { x, y: g.c0 + 16, n, pw: (w - g.M - x - 12 * (n - 1)) / n, ph: short ? 62 : 72 };
    }
    return (G = g);
  }

  // ---- the chart's still parts, one picture: the rules and the scale, the corridors, the run, the labels ----
  const board = {};
  function chart(g) {
    return boardLayer(board, g.w, g.h, `${g.w}x${g.h}|${E.id}|${fontKey()}`, () => {
      const { w, yT, yB, M, lf } = g,
        O = A('a');
      // the rules, edge to edge
      FR(0, yT - 3, w, 6, O);
      FR(0, yB, w, 6, O);
      // the signed scale under the bottom rule: a tick a tenth of a step, longer at the half and the whole
      const span = g.XR - g.XL,
        step = span > 110 ? 20 : 10,
        mn = step / 10;
      pen(O, 2);
      X.beginPath();
      for (let k = Math.ceil(g.XL / mn); k * mn <= g.XR; k++) {
        const x = g.X(k * mn),
          l = k % 10 === 0 ? 24 : k % 5 === 0 ? 17 : 10;
        X.moveTo(x, yB + 6);
        X.lineTo(x, yB + 6 + l);
      }
      X.stroke();
      for (let k = Math.ceil(g.XL / step); k * step <= g.XR + 1e-6; k++) {
        const v = k * step,
          zero = v === 0,
          s = zero ? '±0' : (v > 0 ? '+' : '-') + Math.abs(v),
          fs = zero ? 32 : 23,
          x = g.X(v);
        // a figure that would run off an edge is left out
        if (x > 36 && x < w - 36) T(s, x, yB + 36 + fs, FB(fs / 0.72, 900), O, 'center', 'alphabetic', 0.84);
      }
      // what the axes are: in the corner under the hooks
      T('ALTITUDE FT ↑    DISTANCE TO DZ NM →', M, yB - 13, FB(14 / 0.72, 900), O, 'left', 'alphabetic', 0.86);
      // the corridors: level from the left edge, bending where the descent begins, meeting at the gate
      const xb = g.X(xB),
        xg = g.X(xG),
        yg = g.Y(aZ),
        x0 = g.X(0);
      X.lineJoin = 'round';
      for (let i = 0; i < 10; i++) {
        const y = g.Y(LV[i]),
          mine = i === kc;
        pen(mine ? A('b') : A('b', 0.72), mine ? 3.5 : 2);
        X.beginPath();
        X.moveTo(0, y);
        X.arcTo(xb, y, xg, yg, 34);
        X.lineTo(xg, yg);
        X.stroke();
      }
      // the release run: from the gate to the release point over ±0, dashed past it; the drop line under it
      pen(A('b'), 3.5);
      X.beginPath();
      X.moveTo(xg, yg);
      X.lineTo(x0, yg);
      X.stroke();
      pen(A('b', 0.6), 2, [12, 10]);
      X.beginPath();
      X.moveTo(x0, yg);
      X.lineTo(w, yg);
      X.stroke();
      pen(A('b', 0.85), 2.5, [8, 8]);
      X.beginPath();
      X.moveTo(x0, yg);
      X.lineTo(x0, yB);
      X.stroke();
      X.setLineDash([]);
      // the gate and the release point: + marks, boxed names under the run
      for (const [x, s] of [
        [xg, 'GATE'],
        [x0, 'RELEASE PT'],
      ]) {
        FR(x - 14, yg - 2.5, 28, 5, A('b'));
        FR(x - 2.5, yg - 14, 5, 28, A('b'));
        lbox(s, x + 10, yg + 12, 16, 'b', false, 'left', '#000');
      }
      // the corridors' names over their lines at the left, as the still's LINK A¹ … A¹⁰; the transport's in a slab
      const f = FB(lf / 0.72, 900),
        fs = FB((lf * 0.62) / 0.72, 900);
      if (g.port) T('CORRIDORS 進入路', M, yT + 24, FB(15 / 0.72, 900), O, 'left', 'alphabetic', 0.86);
      for (let i = 0; i < 10; i++) {
        const y = g.Y(LV[i]) - 9,
          s = g.port ? 'A' : 'CORRIDOR A',
          n = String(i + 1),
          tw = MW(s, f) * 0.84,
          nw = MW(n, fs) * 0.84,
          c = i === kc ? '#000' : O;
        if (i === kc) FR(M - 8, y - lf - 7, tw + nw + 18, lf + 12, O);
        T(s, M, y, f, c, 'left', 'alphabetic', 0.84);
        T(n, M + tw + 2, y - lf * 0.5, fs, c, 'left', 'alphabetic', 0.84);
      }
    });
  }

  // ---- a hook's plate: its number, its load, its state ----
  // the cap height at which RELEASED, the longest state, fits a plate w wide (measured once a width, era and font
  // load)
  const fitM = new Map(),
    fitR = w => {
      const k = `${w}|${E.id}|${fontKey()}`;
      if (!fitM.has(k)) fitM.set(k, fit('RELEASED', z => FB(z, 900), w - 22, 99, 0.8) * 0.72);
      return fitM.get(k);
    };
  function plate(i, lt, x, y, w, h) {
    const st = hook(i, lt),
      fresh = st === 'ARMED' && !abort && lt < tArm + i * 4 * AF + 8 * AF && !flip(lt, 6),
      fault = st === 'FAULT' && flip(lt, 6);
    let fill = null,
      k = 'a';
    if (st === 'ARMED') ((fill = fresh ? null : A('b')), (k = 'b'));
    else if (st === 'WHITE') fill = A('w');
    else if (st === 'OPEN') k = 'g';
    else if (st === 'FAULT') ((fill = fault ? A('r') : null), (k = 'r'));
    const c = fill ? '#000' : A(k);
    FR(x, y, w, h, fill || '#000');
    if (!fill) SR(x + 1.5, y + 1.5, w - 3, h - 3, A(k), 3);
    // the state word fitted to the plate (RELEASED the longest), the top line over it
    const fs = Math.min(clamp(w / 11, 14, 17), h * 0.27),
      ws = Math.min(26, h * 0.36, fitR(w)),
      ff = FB(fs / 0.72, 900);
    T('HOOK ' + (i + 1), x + 10, y + 7 + fs, ff, c, 'left', 'alphabetic', 0.84);
    T(
      pad(Math.round(Math.max(0, load(i, quant(lt, 12)))), 3) + ' t',
      x + w - 10,
      y + 7 + fs,
      ff,
      c,
      'right',
      'alphabetic',
      0.84
    );
    T(HW[st], x + 10, y + h - 9, FB(ws / 0.72, 900), c, 'left', 'alphabetic', 0.8);
  }

  return flickered({
    dur,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('turb', lt >= tT0, () => sfx('radio'));
      once('ap', lt >= tAp, () => sfx('relay'));
      for (let i = 0; i < 4; i++) once('arm' + i, lt >= tArm + i * 4 * AF, () => chatS('relay'));
      once('cd', lt >= tC0, () => sfx('stamp'));
      for (let s = CD - 1; s >= 0; s--)
        once('s' + s, lt >= tR - s - 1e-6 && lt < tAb && s > 0, () => chatS('tick', s === 1));
      if (abort) once('ab', lt >= tAb, () => (sfx('ng'), sfx('alarm')));
      else {
        once('rel', lt >= tR, () => sfx('stamp'));
        once('fall', lt >= tFall, () => sfx('lock'));
        once('ok', lt >= tR + 0.6, () => sfx('ok'));
      }

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { M, yT, yB } = g,
        q = quant(lt, 12),
        pi = PH.findIndex(p => lt < p[0]),
        [, en, jp, pk] = PH[pi],
        t0 = pi ? PH[pi - 1][0] : 0,
        fin = pi === PH.length - 1,
        bad = abort && lt >= tAb,
        // the abort's first 1.2 s: the slab and the countdown swap with black
        off = bad && lt - tAb < 1.2 && !flip(lt - tAb, 5);

      putBoard(chart(g));

      // ---- the turbulence: a hatched band over the corridors, from where it began to where it ended (or the
      // transport is now) ----
      if (lt >= tT0) {
        const xa = g.X(dnm(tT0)),
          xe = g.X(dnm(Math.min(lt, tT1))),
          y1 = g.Y(LV[0]) + 12,
          hh = y1 - yT - 3;
        X.save();
        X.beginPath();
        X.rect(xa, yT + 3, Math.max(0, xe - xa), hh);
        X.clip();
        pen(A('b', 0.3), 2);
        X.beginPath();
        for (let x = xa - hh; x < xe; x += 16) {
          X.moveTo(x, y1);
          X.lineTo(x + hh, yT + 3);
        }
        X.stroke();
        X.restore();
        FR(xa - 1.5, yT + 3, 3, hh, A('b'));
        if (lt >= tT1) FR(xe - 1.5, yT + 3, 3, hh, A('b'));
        const lw = lbox('TURBULENCE', xa + 10, yT + 14, 17, 'b', lt < tT1, 'left', '#000');
        FR(xa + 10 + lw, yT + 14, 66, 17 * 1.45, '#000');
        TI('乱気流', xa + 18 + lw, yT + 14 + 17 * 0.73, FM(17, 900), A('b'), 'left', 'middle');
      }

      // ---- the drop zone: a hatched bracket on the bottom scale; red, white as the unit lands, then green; an
      // outline after an abort ----
      const x0 = g.X(0),
        landed = !abort && lt >= tLand,
        zk = bad ? 'r' : landed ? (lt < tLand + AF ? 'w' : 'g') : 'r',
        lk = zk === 'w' ? 'g' : zk,
        zw = port ? 40 : 48;
      {
        const c = A(zk);
        FR(x0 - zw - 6, yB - 34, 6, 34, c);
        FR(x0 + zw, yB - 34, 6, 34, c);
        if (bad) SR(x0 - zw + 4, yB - 22, zw * 2 - 8, 18, c, 3);
        else stripes(x0 - zw, yB - 22, zw * 2, 22, c, 7);
        const s = landed ? 'TOUCHDOWN' : 'DROP ZONE',
          fs = 17,
          rt = x0 + zw + 230 < w,
          ly = yB - 36,
          lx = rt ? x0 + zw + 14 : x0 - zw - 14,
          lw = lbox(s, lx, ly, fs, lk, landed, rt ? 'left' : 'right', '#000');
        TI(
          '投下地点',
          rt ? lx + lw + 8 : lx - lw - 8,
          ly + fs * 0.73,
          FM(fs, 900),
          A(lk),
          rt ? 'left' : 'right',
          'middle'
        );
      }

      // ---- the hooks: four plates ----
      {
        const { x, y, n, pw, ph } = g.hk;
        for (let i = 0; i < 4; i++) plate(i, lt, x + (i % n) * (pw + 12), y + Math.floor(i / n) * (ph + 10), pw, ph);
      }

      // ---- the flown track: a white trace drawn on twos ----
      {
        const n = Math.floor(lt * 12);
        pen(A('w'), 4);
        X.lineJoin = 'round';
        X.beginPath();
        for (let k = 0; k <= n; k++) {
          const t = k / 12,
            x = g.X(dnm(t)),
            y = g.Y(alt(t)) + bob(t);
          k ? X.lineTo(x, y) : X.moveTo(x, y);
        }
        X.stroke();
      }
      // ---- the unit's tag: hung under the transport, or falling down the drop line in held steps ----
      const mx = g.X(dnm(lt)),
        my = g.Y(alt(q)) + bob(q);
      if (lt < tFall || abort) {
        FR(mx - 1.5, my + 14, 3, 12, A('b'));
        lbox('UNIT 01', mx, my + 26, 15, 'b', true, 'center');
      } else {
        const ux = g.X(dnm(tFall)),
          y1 = g.Y(alt(tFall)) + 26,
          uy = lerp(y1, yB - 58, fallF(lt));
        lbox('UNIT 01', ux, uy, 15, landed ? 'g' : 'b', true, 'center');
      }
      // ---- the transport: a boxed +, its call sign ahead of it (behind it near the right edge) ----
      {
        const l = 22,
          c = A('w'),
          rt = mx + 150 < w;
        FR(mx - l - 3, my - 5.5, 2 * l + 6, 11, '#000');
        FR(mx - 5.5, my - l - 3, 11, 2 * l + 6, '#000');
        SR(mx - 12, my - 12, 24, 24, c, 3);
        FR(mx - l, my - 2.5, 2 * l, 5, c);
        FR(mx - 2.5, my - l, 5, 2 * l, c);
        lbox('WING ' + flt, rt ? mx + 28 : mx - 28, my - 40, 17, 'w', false, rt ? 'left' : 'right', '#000');
      }

      // ---- the title on the top rule, and the plain figures beside it ----
      {
        const tf = port ? 30 : 32,
          ty = g.ty,
          bw = lbox('FLIGHT PROFILE', M, ty, tf, 'a', false, 'left', '#000'),
          lf = FB((port ? 21 : 20) / 0.72, 900),
          l1 = `飛行姿勢 // PHASE ${pi + 1}`,
          l2 = `TRANSPORT WING ${flt} : CARGO UNIT 01`,
          lx = port ? M : M + bw + 22,
          ly = port ? ty + tf * 1.45 + (g.short ? 30 : 34) : ty + 22;
        T(l1, lx, ly, lf, A('a'), 'left', 'alphabetic', 0.86);
        T(l2, lx, ly + (g.short ? 28 : 30), lf, A('a'), 'left', 'alphabetic', 0.86);
        const [roll, pitch] = att(q),
          f1 = v => Math.abs(v).toFixed(1).padStart(4, '0'),
          figs = [
            ['PITCH 縦揺れ', (pitch < 0 ? '-' : '+') + f1(pitch) + '°'],
            ['ROLL 横揺れ', (roll < 0 ? 'L' : 'R') + f1(roll) + '°'],
            ['ALT FT 高度', pad(Math.round(alt(q) / 10) * 10, 5)],
            ['IAS KT 速度', pad(Math.round(spd(q)), 3)],
            ['HDG 方位', pad(Math.round(hdg(q)) % 360, 3)],
          ],
          vh = g.vh,
          cw = port ? (w - 2 * M) / 5 : 150,
          room = w - M - (lx + Math.max(MW(l1, lf), MW(l2, lf)) * 0.86 + 40),
          nf = port ? 5 : clamp(Math.floor(room / cw), 2, 5),
          fy = port ? ly + (g.short ? 52 : 60) : 34;
        for (let i = 0; i < nf; i++) {
          const x = port ? M + i * cw : w - M - (nf - 1 - i) * cw,
            al = port ? 'left' : 'right';
          T(figs[i][0], x, fy + 16, FC(port ? 17 : 16, 700), A('a'), al, 'alphabetic');
          T(figs[i][1], x, fy + 24 + vh, FB(vh / 0.72, 900), A('w'), al, 'alphabetic', 0.78);
        }
      }

      // ---- the phase on a slab, the countdown giant under it ----
      {
        const [bx0, bx1] = g.blk,
          bw = bx1 - bx0,
          { sy, sh, cy, ch } = g;
        // the slab: outlined in cruise and approach, solid yellow in turbulence and red for the countdown, one
        // white cel at each change; at the end green, or red swapping with black for 1.2 s and then held
        {
          let fill = pk === 'a' ? null : A(pk);
          if (pi && lt - t0 < AF) fill = A('w');
          if (off) fill = null;
          const c = fill ? '#000' : A(pk);
          FR(bx0, sy, bw, sh, fill || '#000');
          if (!fill) SR(bx0 + 2, sy + 2, bw - 4, sh - 4, A(pk), 4);
          const jf = FM(sh * 0.36, 900),
            jw = MW(jp, jf),
            eh = Math.min(sh * 0.5, ((bw - jw - 70) / (MW(en, FB(100, 900)) * 0.62)) * 72);
          big(en, bx0 + 22, sy + sh / 2 + eh / 2, eh, c);
          TI(jp, bx1 - 22, sy + sh / 2, jf, c, 'right', 'middle');
        }
        const ck = fin ? (abort ? 'r' : 'g') : en === 'RELEASE' ? 'r' : 'a',
          cs = Math.round(toGo(lt) * 100),
          s = pad(Math.floor(cs / 100)) + ':' + pad(cs % 100),
          lf = FB((port ? 19 : 17) / 0.72, 900),
          lw = MW('TIME TO RELEASE', lf) * 0.86;
        T('TIME TO RELEASE', bx0, cy - 16, lf, A(ck), 'left', 'alphabetic', 0.86);
        TI('投下まで', bx0 + lw + 10, cy - 16, FM(port ? 19 : 17, 900), A(ck), 'left', 'alphabetic');
        if (!off) seven(s, bx0, cy, ch, A(ck), 'rgba(0,0,0,0)', 'left');
      }
      X.restore();
    },
  });
});
