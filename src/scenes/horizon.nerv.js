import { X } from '../core/canvas.js';
import { chance, clamp, flip, lerp, mkOnce, n1, pad, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, MW, T } from '../core/type.js';
import { FR, SR, flickered, lbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  D2R = Math.PI / 180;

/* Flight attitude, NERV version: the capture-ellipse shot (81120, the A.T. field caught in a frame), drawn flat.
   - a double yellow frame, a red crosshair through its centre ending in T marks, red corner brackets;
   - the drop zone as a big flat green ellipse in it, small while far off and growing as the wing closes on it
     (the distance flown along the route); outlined in cruise, solid from the countdown, red at an abort;
   - the horizon as one orange line across the frame, rolling and pitching with the wing (in steps on twos);
   - the status in a black box with end caps at the centre (CRUISE, TURBULENCE, DZ APPROACH, RELEASE T-x.x,
     PAYLOAD RELEASED / RELEASE ABORT), the cargo unit hanging under it, dropping away in steps at the release;
   - four HOOK boxes at the foot (LOCK, ARMED, OPEN, FAULT) and the altitude as one readout.
   Same timeline, variants (?v=abort|release) and sounds as the original (horizon.js). */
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
  const HK = { LOCK: 'a', ARMED: 'b', OPEN: 'g', FAULT: 'r', WHITE: 'w' },
    tFall = tR + 7 * AF, // the unit leaves after the last hook opens
    fallY = t => (abort || t < tFall ? 0 : 0.5 * 2600 * Math.pow(quant(t - tFall, 12), 2));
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

  const PH = [
    [tT0, 'CRUISE', '巡航', 'a'],
    [tT1, 'TURBULENCE', '乱気流', 'b'],
    [tC0, 'DZ APPROACH', '投下進入', 'a'],
    [tEnd, 'RELEASE', '投下秒読み', 'r'],
    [1e9, abort ? 'RELEASE ABORT' : 'PAYLOAD RELEASED', abort ? '投下中止' : '投下', abort ? 'r' : 'g'],
  ];
  const cdLeft = lt => Math.max(0, abort && lt >= tAb ? tR - tAb : tR - quant(lt, 12)),
    // how near the drop zone, 0 (where the showing starts) to 1 (over it)
    near = lt => clamp((routeU(lt) - u0) / (uDZ - u0), 0, 1);

  // a T mark: a line from (x, y) out to (x + dx, y + dy), a bar across its far end
  function tee(x, y, dx, dy, s) {
    X.moveTo(x, y);
    X.lineTo(x + dx, y + dy);
    const ex = x + dx,
      ey = y + dy;
    if (dx) {
      X.moveTo(ex, ey - s);
      X.lineTo(ex, ey + s);
    } else {
      X.moveTo(ex - s, ey);
      X.lineTo(ex + s, ey);
    }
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
        q = quant(lt, 12),
        [roll, pitch] = att(q),
        pi = PH.findIndex(p => lt < p[0]),
        [, en, jp, k] = PH[pi],
        tBeg = pi ? PH[pi - 1][0] : 0,
        fin = pi === PH.length - 1,
        cd = en === 'RELEASE',
        bad = abort && lt >= tAb,
        // the frame: wide in landscape, tall in portrait
        M = port ? 70 : 170,
        fx0 = M,
        fx1 = w - M,
        fy0 = port ? 330 : 150,
        fy1 = port ? Math.min(h - 620, fy0 + 860) : 690,
        cx = (fx0 + fx1) / 2,
        cy = (fy0 + fy1) / 2,
        ix0 = fx0 + 26,
        ix1 = fx1 - 26,
        iy0 = fy0 + 26,
        iy1 = fy1 - 26,
        Y = A('b'),
        Rd = A('r'),
        O = A('a');

      // ---- the title and the wing's tag, hugging the frame's corners ----
      cap('FLIGHT ATTITUDE', '飛行姿勢   TRANSPORT WING ' + flt + ' // CARGO UNIT CARRIER', fx0, port ? 60 : 36, 26);
      T(
        'DROP ZONE // 投下地点  HDG ' + pad(Math.round(hdg(q)) % 360, 3) + ' → ' + pad(hdZ, 3),
        fx0,
        fy1 + 40,
        FB(18, 900),
        O
      );

      // ---- the crosshair and the corner brackets, red ----
      pen(Rd, 3);
      X.beginPath();
      const ext = port ? 70 : 110,
        tick = 18;
      tee(cx, fy0, 0, -ext, tick);
      tee(cx, fy1, 0, ext, tick);
      tee(fx0, cy, -ext * 0.7, 0, tick);
      tee(fx1, cy, ext * 0.7, 0, tick);
      // T marks above and below the frame at its quarters
      for (const fx of [0.25, 0.75]) {
        const x = lerp(fx0, fx1, fx);
        tee(x, fy0 - 34, 0, -46, 34);
        tee(x, fy1 + 34, 0, 46, 34);
      }
      // corner brackets, just outside the frame
      for (const [x, y, sx, sy] of [
        [fx0, fy0, -1, -1],
        [fx1, fy0, 1, -1],
        [fx0, fy1, -1, 1],
        [fx1, fy1, 1, 1],
      ]) {
        const bx = x + sx * 22,
          by = y + sy * 22;
        X.moveTo(bx, by - sy * 46);
        X.lineTo(bx, by);
        X.lineTo(bx - sx * 46, by);
      }
      X.stroke();

      // ---- the frame: a thick yellow outline and a thin one inside it ----
      SR(fx0, fy0, fx1 - fx0, fy1 - fy0, Y, 6);
      SR(ix0, iy0, ix1 - ix0, iy1 - iy0, Y, 2);

      // ---- inside the frame (clipped): the drop zone, its cross, the horizon ----
      X.save();
      X.beginPath();
      X.rect(ix0 + 1, iy0 + 1, ix1 - ix0 - 2, iy1 - iy0 - 2);
      X.clip();
      const nr = near(lt),
        kz = 0.42 + 0.58 * sm(nr),
        rx = ((ix1 - ix0) / 2) * 0.9 * kz,
        ry = Math.min(((iy1 - iy0) / 2) * 0.84, (rx / kz) * 0.66) * kz,
        white = !abort && lt >= tR && lt < tR + AF,
        solid = lt >= tC0 && !bad,
        ek = bad ? 'r' : 'g';
      X.beginPath();
      X.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (white) {
        X.fillStyle = A('w');
        X.fill();
      } else if (solid || (bad && lt < tAb + AF)) {
        X.fillStyle = A(ek);
        X.fill();
      } else {
        pen(A(ek), bad ? 5 : 4);
        if (!bad || lt - tAb > 1.2 || flip(lt - tAb, 5)) X.stroke();
        // an inner ring while it is still far
        X.beginPath();
        X.ellipse(cx, cy, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
        pen(A(ek, 0.5), 2, [10, 8]);
        X.stroke();
        X.setLineDash([]);
      }
      // the cross through it, with small T ends: dark on the solid field, red on the empty one
      pen(solid || white ? '#000' : A('r', 0.7), solid ? 3 : 2);
      X.beginPath();
      tee(cx, cy - 60, 0, -(ry - 70) * 0.7, 10);
      tee(cx, cy + 60, 0, (ry - 70) * 0.7, 10);
      tee(cx - 200, cy, -Math.max(0, rx - 220) * 0.7, 0, 10);
      tee(cx + 200, cy, Math.max(0, rx - 220) * 0.7, 0, 10);
      X.stroke();
      // the horizon: one line through the frame, turned by the bank and shifted by the pitch
      const ppd = (iy1 - iy0) / 40,
        L = (ix1 - ix0 + iy1 - iy0) * 0.8;
      X.save();
      X.translate(cx, cy);
      X.rotate(-roll * D2R);
      X.translate(0, pitch * ppd);
      FR(-L, -3, L * 2, 6, O);
      // its pitch marks, short, every 10 degrees above and below
      pen(O, 2);
      X.beginPath();
      for (const d of [-20, -10, 10, 20]) {
        X.moveTo(-60, -d * ppd);
        X.lineTo(60, -d * ppd);
      }
      X.stroke();
      X.restore();
      // the cargo unit: under the status box while it hangs, falling away in steps after the release
      const ub = { w: port ? 190 : 210, h: port ? 58 : 50 },
        uy = cy + 62 + fallY(lt);
      if (uy < iy1) {
        FR(cx - ub.w / 2, uy, ub.w, ub.h, A('b'));
        T('UNIT 01', cx, uy + ub.h / 2 + 2, FB(ub.h * 0.52, 900), '#000', 'center', 'middle', 0.8);
        if (!fallY(lt)) {
          // the four slings up to the carrier
          X.beginPath();
          for (let i = 0; i < 4; i++) {
            const sx = cx - ub.w / 2 + 18 + (i * (ub.w - 36)) / 3;
            X.moveTo(sx, uy);
            X.lineTo(sx, cy + 40);
          }
          pen(A('b'), 3);
          X.stroke();
        }
      }
      X.restore();

      // bank and pitch in the frame's lower corners
      const bf = FB(17, 900);
      T(`BANK ${roll < 0 ? 'L' : 'R'}${pad(Math.round(Math.abs(roll)))}`, ix0 + 12, iy1 - 12, bf, O);
      T(`PITCH ${pitch < 0 ? '-' : '+'}${pad(Math.round(Math.abs(pitch)))}`, ix1 - 12, iy1 - 12, bf, O, 'right');

      // ---- the status: a black box with yellow end caps at the centre (one blank cel between phases) ----
      const blank = pi > 0 && lt - tBeg < 2 * AF;
      if (!blank) {
        const s = cd ? 'RELEASE  T-' + cdLeft(lt).toFixed(1) : en,
          fs = port ? 46 : 54,
          bf = FB(fs / 0.72, 900),
          bw = Math.min(ix1 - ix0 - 120, MW(cd ? 'RELEASE  T-0.0' : s, bf) * 0.62 + 64),
          bh = fs * 1.5,
          bx = cx - bw / 2,
          by = cy - bh / 2,
          inv = fin && (lt - tBeg > 1.2 || flip(lt - tBeg, 5));
        FR(bx - 30, by - 6, 18, bh + 12, Y);
        FR(bx + bw + 12, by - 6, 18, bh + 12, Y);
        FR(bx, by, bw, bh, inv ? A(k) : '#000');
        SR(bx + 2, by + 2, bw - 4, bh - 4, A(k), 3);
        if (cd) T(s, cx, cy + fs * 0.36, bf, A(k), 'center', 'alphabetic', 0.62);
        else big(s, cx, cy + fs * 0.36, fs, inv ? '#000' : A(k), 'center');
        // the Japanese in a small box over it
        lbox(jp, cx, by - 46, 20, k, inv, 'center');
      }

      // ---- the foot: the four hooks and the altitude ----
      // in a row of four, or two by two on a tall or narrow screen (the altitude keeps the right of the foot)
      const two = port || fx1 - fx0 < 1100,
        hy = port ? fy1 + 120 : fy1 + (two ? 78 : 92),
        hw = port ? (fx1 - fx0 - 20) / 2 : two ? Math.min(220, (fx1 - fx0 - 340) / 2) : 162,
        hh = port ? 64 : two ? 38 : 48,
        hf = FB(port ? 26 : two ? 19 : 21, 900);
      T('SLING RELEASE  投下装置', fx0, hy - 12, FB(17, 900), O);
      for (let i = 0; i < 4; i++) {
        const st = hook(i, lt),
          kk = HK[st],
          x = fx0 + (two ? (i % 2) * (hw + 20) : i * (hw + 14)),
          y = hy + (two ? Math.floor(i / 2) * (hh + (port ? 16 : 8)) : 0),
          blinkOff =
            (st === 'FAULT' && !flip(lt, 6)) || (st === 'ARMED' && lt < tArm + i * 4 * AF + 6 * AF && !flip(lt, 12)),
          fill = st === 'OPEN' || st === 'WHITE' || (st === 'FAULT' && !blinkOff) || (st === 'ARMED' && !blinkOff);
        if (fill) FR(x, y, hw, hh, A(kk));
        else SR(x + 1, y + 1, hw - 2, hh - 2, A(kk), 2.5);
        T('HOOK ' + (i + 1), x + 12, y + hh / 2 + 1, hf, fill ? '#000' : A(kk), 'left', 'middle', 0.8);
        T(st === 'WHITE' ? 'OPEN' : st, x + hw - 12, y + hh / 2 + 1, hf, fill ? '#000' : A(kk), 'right', 'middle', 0.8);
      }
      // the altitude: one readout
      const ax = fx1,
        ay = port ? h - 90 : 868,
        ah = port ? 120 : 92,
        av = pad(Math.round(alt(q)), 5);
      T('ALTITUDE  高度', ax, ay - ah - 16, FB(19, 900), O, 'right');
      T('FT', ax, ay, FB(30, 900), O, 'right');
      T(av, ax - 48, ay, FB(ah / 0.72, 900), bad ? Rd : A('b'), 'right', 'alphabetic', 0.62);
      if (port) {
        // the distance to the zone, under the hooks
        const dn = Math.max(0, (uDZ - routeU(lt)) * LT * NMK);
        T('DIST TO DZ  ' + dn.toFixed(1) + ' NM', fx0, ay, FB(28, 900), O);
      } else {
        const dn = Math.max(0, (uDZ - routeU(lt)) * LT * NMK);
        T('DIST TO DZ  ' + dn.toFixed(1) + ' NM', fx1, fy0 - 30, FB(20, 900), O, 'right');
      }
      X.restore();
    },
  });
});
