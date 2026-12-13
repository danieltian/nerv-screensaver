import { X } from '../core/canvas.js';
import { TAU, chance, flip, hash, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TI } from '../core/type.js';
import { FR, SR, brackets, flickered, lbox, mbox, seven } from '../core/draw.js';
import { cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const DUR = 12.5,
  T_ACQ = 0.5, // the first radar fix
  OBS_HZ = 8, // one fix every 3 anime frames
  T_SOL = 1.6, // first orbit solution
  SOL_DT = 1.15, // a new solution every …
  NSOL = 6,
  T_FIX = T_SOL + NSOL * SOL_DT + 0.15, // the solution is fixed: crosshair and callout
  TOP_KM = 2000, // the plot's altitude range
  RE_K = 1.2, // Earth radius in screen widths: the limb spans ±asin(0.5/1.2) ≈ ±24.6°
  TH_MAX = Math.asin(0.5 / RE_K),
  P50 = 1,
  P90 = 1.823, // 2-D normal: radius ratios for 50 / 90 / 99 % (√(−2 ln(1−p)))
  P99 = 2.578;

const ORBITERS = ['SAT-02', 'SAT-05', 'COMSAT 7', 'OBS-SAT 3', 'WEATHER 4', 'DSP-11', 'NAV-21'];
const TARGETS = [
  ['未確認物体', 'UNIDENTIFIED OBJECT'],
  ['目標', 'TARGET OBJECT'],
  ['未確認飛行体', 'UNKNOWN FLYING BODY'],
  ['落下物', 'DESCENDING OBJECT'],
];

const SPAN = 1.0, // radians of the ring a unit of the original's limb position covers
  RE_KM = 6378;
// 1,234.5
function fmt(v, d) {
  const s = Math.abs(v).toFixed(d),
    [a, b] = s.split('.');
  return (v < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '');
}
// 35°20'08"N
function dms(v, p, n) {
  const a = Math.abs(v),
    d = Math.floor(a),
    mf = (a - d) * 60,
    m = Math.floor(mf),
    s = Math.floor((mf - m) * 60);
  return `${d}°${pad(m)}'${pad(s)}"${v >= 0 ? p : n}`;
}

/* Orbital tracking, NERV version: concentric rings (the Type-B defense screen and the ring target, stills 16327 /
   51226): the Earth as a ring in thin lines with a tick ring round it, altitude shells and spokes about it, two
   known satellites on their circular orbits, and one boxed TIME TO IMPACT readout (16327's TIME REMAINING).
   - the unidentified object's radar fixes plot one every 3 anime frames as it sinks round the ring, the newest
     bracketed and boxed with its name and altitude, a dashed sightline from the radar site;
   - from the first orbit solution a dashed descent line runs from the last fix to the ring inside its 99 % cone,
     and the impact zone sits on the ring as nested 99 / 90 / 50 % bands that jump narrower at each of six solutions
     (a 4-frame two-cel flash on each), until the solution is fixed: a red descent line, a cross-hair on the impact
     point and its callout (落下予測地点 IMPACT POINT, position, CEP);
   - the state (TRACKING, COMPUTING ORBIT, SOLUTION FIXED) boxed at the top, the solution count and error under the
     track's name at the foot, the seven-segment countdown in its box.
   Same track, solutions, timeline and sounds as the original (orbit.js), whose setup is copied so both versions show
   the same run. The impact-area map, the orbital-elements card and the ticker go. */
EVN('orbit', { tv: 1.2, eoe: 1, rb: 1.4 }, 'plan', () => {
  // ---- copied from orbit.js: the same random draws in the same order ----
  const once = mkOnce(),
    dir = chance(0.5) ? 1 : -1, // the object travels east (1) or west
    s0 = -dir * rr(0.6, 0.7), // where the track enters (in units of the limb's half-span), just inside the screen
    sI = dir * rr(0.22, 0.5), // where it comes down
    alt0 = rr(1550, 1800), // km at the entry point
    q = rr(1.5, 1.9), // the curve's shape: level at first, steepening near the end
    uEnd = rr(0.74, 0.82), // how far along the track the last fix of the showing gets
    nObs = Math.floor((DUR - T_ACQ) * OBS_HZ) + 1,
    // the fixes: progress along the track and radar noise (km, and a little sideways)
    obs = Array.from({ length: nObs }, (_, i) => ({
      u: (uEnd * i) / (nObs - 1),
      da: (hash(i * 3.17 + 1) - 0.5) * 26,
      ds: (hash(i * 5.31 + 2) - 0.5) * 0.006,
    })),
    tg = pick(TARGETS),
    trk = pad(ri(2, 48), 2),
    lonC = rr(131, 142), // longitude at the impact point
    latC = rr(31.5, 39.5),
    spanKm = rr(85, 120), // the map's width
    // the orbit fits: along- and cross-track error of each solution, shrinking
    e0 = rr(0.16, 0.24),
    sols = Array.from({ length: NSOL }, (_, k) => ({
      ea: (k % 2 ? -1 : 1) * e0 * 0.52 ** k * rr(0.6, 1.1), // along track, units of the limb's half-span
      ec: (hash(k * 7.7 + 3) - 0.5) * 0.5 ** k, // across, units of the 99 % semi-minor
      sz: 0.66 ** k * rr(0.92, 1.06),
      rot: (hash(k * 2.3 + 9) - 0.5) * 0.25 * 0.6 ** k,
    })),
    phi = rr(-0.7, 0.7) + (chance(0.5) ? 0 : Math.PI / 2), // ground track bearing on the map
    ecc = rr(0.42, 0.58), // ellipse semi-minor / semi-major
    // the impact point on the map (fractions of the map's drawing area)
    ix = rr(0.4, 0.6),
    iy = rr(0.42, 0.62),
    seed = rr(0, 90),
    coast = rr(0, TAU), // which side the sea is on
    drop = ri(0, 2),
    orbs = [ri(380, 480), ri(700, 900), ri(1150, 1400)]
      .filter((_, i) => i !== drop)
      .map((a, i) => ({
        alt: a,
        name: ORBITERS[(ri(0, 6) + i * 3) % ORBITERS.length],
        ph: rr(0, 2.4),
        v: rr(0.08, 0.14) * (chance(0.5) ? 1 : -1),
      })),
    T0 = rr(11 * 60, 48 * 60), // T-IMPACT at the start of the showing, s
    v0 = rr(7.3, 7.7),
    sR = rr(-0.35, 0.1) * dir, // the radar site on the limb
    radar = `RADAR ${pad(ri(1, 12))}`,
    // the orbit the fits converge on: perigee under the surface, so it comes down
    el = { apo: alt0 + rr(60, 240), peri: -rr(40, 420), inc: rr(28, 62), raan: rr(0, 360), argp: rr(0, 360) },
    elErr = Array.from({ length: NSOL }, (_, k) => Array.from({ length: 5 }, () => rr(-1, 1) * 0.55 ** k)),
    // the ticker's scrolling line
    tick = `${tg[1]}  //  TRACK No.${trk}  //  ${tg[0]}  //  MAGI ORBIT DETERMINATION  //  BATCH LEAST SQUARES  //  ${radar}  //  `,
    cache = {};

  // altitude (km) along the nominal track, u in 0..1 (0 = entry, 1 = impact)
  const altAt = u => alt0 * (1 - Math.max(0, u) ** q);
  // limb position of a fix
  const sAt = u => s0 + (sI - s0) * u;
  // ---- end of the copied setup ----
  const lonOf = sv => lonC + ((sv - sI) * TH_MAX * 180) / Math.PI;

  // the rings' centre, the Earth's radius and the altitude scale; the boxes in the corners
  function geo(w, h, port) {
    if (!port) {
      const out = Math.min(410, h / 2 - 40, w / 2 - 150),
        Re = out * 0.48;
      return { port, M: 60, ex: w / 2, ey: h / 2 + 20, Re, kpx: (out - Re) / TOP_KM, out };
    }
    // between the state box and the foot
    const top = 170,
      bot = h - 440,
      out = Math.min(w / 2 - 40, (bot - top) / 2 - 10),
      Re = out * 0.46;
    return { port, M: 50, ex: w / 2, ey: (top + bot) / 2, Re, kpx: (out - Re) / TOP_KM, out };
  }
  // (position along the track in the original's limb units, altitude km) → stage
  const P = (g, sv, alt) => {
    const th = sv * SPAN,
      r = g.Re + alt * g.kpx;
    return [g.ex + r * Math.sin(th), g.ey - r * Math.cos(th)];
  };
  const arc = (g, r, a0, a1) => {
    X.beginPath();
    X.arc(g.ex, g.ey, r, -Math.PI / 2 + a0, -Math.PI / 2 + a1);
  };

  function rings(g, lt) {
    const O = A('a'),
      { ex, ey, Re } = g;
    // the altitude shells and spokes, dim; the Earth, two lines and a tick ring
    pen(A('a', 0.4), 1.5);
    X.beginPath();
    for (const km of [500, 1000, 1500, 2000]) {
      const r = Re + km * g.kpx;
      X.moveTo(ex + r, ey);
      X.arc(ex, ey, r, 0, TAU);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU,
        r0 = Re + 14,
        r1 = g.out + (i % 2 ? 0 : 16);
      X.moveTo(ex + Math.sin(a) * r0, ey - Math.cos(a) * r0);
      X.lineTo(ex + Math.sin(a) * r1, ey - Math.cos(a) * r1);
    }
    X.stroke();
    for (const km of [500, 1000, 1500, 2000]) {
      const r = Re + km * g.kpx,
        a = -0.62;
      T(`${km}km`, ex + Math.sin(a) * r - 6, ey - Math.cos(a) * r - 4, FB(15, 800), A('a', 0.75), 'right', 'bottom');
    }
    pen(O, 3);
    X.beginPath();
    X.arc(ex, ey, Re, 0, TAU);
    X.stroke();
    pen(O, 1.5);
    X.beginPath();
    X.arc(ex, ey, Re - 10, 0, TAU);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU,
        l = i % 6 ? 8 : 18;
      X.moveTo(ex + Math.sin(a) * (Re - 10), ey - Math.cos(a) * (Re - 10));
      X.lineTo(ex + Math.sin(a) * (Re - 10 - l), ey - Math.cos(a) * (Re - 10 - l));
    }
    X.stroke();
    TI('EARTH', ex, ey + Re * 0.42, FB(Re * 0.15, 900), A('a', 0.85), 'center', 'middle');
    TI('地球', ex, ey + Re * 0.62, FM(Re * 0.12, 900), A('a', 0.7), 'center', 'middle');
    // the known satellites: their orbits green, a diamond each stepping on twos, named
    const q2 = quant(lt, 12);
    for (const o of orbs) {
      const r = Re + o.alt * g.kpx,
        a = (o.ph + q2 * o.v) * (TAU / 2.6),
        x = ex + Math.sin(a) * r,
        y = ey - Math.cos(a) * r,
        s = 9;
      pen(A('g', 0.55), 1.5, [3, 7]);
      X.beginPath();
      X.arc(ex, ey, r, 0, TAU);
      X.stroke();
      X.setLineDash([]);
      X.fillStyle = A('g');
      X.beginPath();
      X.moveTo(x, y - s);
      X.lineTo(x + s, y);
      X.lineTo(x, y + s);
      X.lineTo(x - s, y);
      X.closePath();
      X.fill();
      T(o.name, x + 14, y - 10, FB(15, 800), A('g'), 'left', 'middle');
    }
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('rd', lt > 0.3, () => sfx('radio'));
      once('c' + Math.floor(lt / 1.4), lt > T_ACQ, () => chatS('chatter'));
      const n = lt < T_ACQ ? 0 : Math.min(nObs, Math.floor((lt - T_ACQ) * OBS_HZ) + 1),
        ks = lt < T_SOL ? -1 : Math.min(NSOL - 1, Math.floor((lt - T_SOL) / SOL_DT)),
        fixed = lt >= T_FIX,
        last = n ? obs[n - 1] : null,
        so = ks >= 0 ? sols[ks] : null,
        lastK = ks >= 0 ? T_SOL + ks * SOL_DT : 0,
        fresh = ks >= 0 && lt - lastK < 4 / 24; // the 4 anime frames after a new solution
      if (ks >= 0) once('s' + ks, true, () => sfx('blip', 1800 + ks * 180));
      once('fix', fixed, () => sfx('lock'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        M = g.M,
        Rd = A('r');
      rings(g, lt);
      // the boxes in the corners (and where the object's tag must not go)
      const boxes = [];
      const st = fixed ? 'SOLUTION FIXED' : ks >= 0 ? 'COMPUTING ORBIT' : 'TRACKING';
      cap('ORBITAL TRACKING', `軌道追跡   落下予測   ${radar}`, M, 40, 28);
      boxes.push([M - 10, 30, 380, 100]);
      if (!fresh || flip(lt, 24))
        lbox(st, w - M, port ? 136 : 40, 30, fixed ? 'r' : 'a', fixed || flip(lt, 2), 'right');
      boxes.push([w - M - 330, port ? 126 : 30, 340, 64]);

      // the prediction: the 99 % cone, the descent line, the impact zone's nested bands on the ring
      if (so) {
        const uc = last.u,
          sp = sI + so.ea,
          spread = 0.42 * so.sz ** 0.7, // drawn wider than the original's limb plot, so the bands read on the ring
          [cx0, cy0] = P(g, sAt(uc), altAt(uc)),
          curve = (s1, dash, col, lw) => {
            pen(col, lw, dash);
            X.beginPath();
            X.moveTo(cx0, cy0);
            for (let i = 1; i <= 40; i++) {
              const v = i / 40,
                u = uc + (1 - uc) * v,
                sv = sAt(uc) + (s1 - sAt(uc)) * v;
              X.lineTo(...P(g, sv, altAt(u)));
            }
            X.stroke();
            X.setLineDash([]);
          };
        curve(sp - spread, [4, 8], A('b', 0.6), 1.5);
        curve(sp + spread, [4, 8], A('b', 0.6), 1.5);
        curve(sp, fixed ? [] : [14, 8], fixed ? Rd : A('b'), 3);
        const inv = fresh && !flip(lt, 24),
          band = (k, r0, r1, c, solid) => {
            const a0 = (sp - spread * k) * SPAN,
              a1 = (sp + spread * k) * SPAN;
            X.beginPath();
            X.arc(g.ex, g.ey, r1, -Math.PI / 2 + a0, -Math.PI / 2 + a1);
            X.arc(g.ex, g.ey, r0, -Math.PI / 2 + a1, -Math.PI / 2 + a0, true);
            X.closePath();
            if (solid) {
              X.fillStyle = c;
              X.fill();
            } else {
              pen(c, 2);
              X.stroke();
            }
          },
          R0 = g.Re + 6;
        band(1, R0, R0 + 34, inv ? A('w') : A('b'), false);
        band(P90 / P99, R0 + 4, R0 + 30, inv ? A('w') : A('a'), true);
        band(P50 / P99, R0 + 4, R0 + 30, inv ? '#000' : Rd, true);
        const [lx, ly] = P(g, sp + spread, 0),
          [ox, oy] = [lx - g.ex, ly - g.ey],
          d = Math.hypot(ox, oy);
        T('99%', g.ex + (ox / d) * (g.Re + 56), g.ey + (oy / d) * (g.Re + 56), FB(16, 900), A('b'), 'center', 'middle');
      }

      // the radar fixes, joined; the newest bracketed, with its tag
      if (n) {
        const pts = [];
        for (let i = 0; i < n; i++) pts.push(P(g, sAt(obs[i].u) + obs[i].ds, altAt(obs[i].u) + obs[i].da));
        pen(A('r', 0.6), 1.5);
        X.beginPath();
        pts.forEach((p, i) => (i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1])));
        X.stroke();
        X.fillStyle = Rd;
        X.beginPath();
        for (const [x, y] of pts) X.rect(x - 3, y - 3, 6, 6);
        X.fill();
        const [nx, ny] = pts[n - 1];
        // the radar's sightline to it
        {
          const [rx, ry] = P(g, sR, 70),
            a1 = RE_KM + 70,
            a2 = RE_KM + altAt(last.u) + last.da,
            dth = (sAt(last.u) + last.ds - sR) * TH_MAX,
            km = Math.sqrt(a1 * a1 + a2 * a2 - 2 * a1 * a2 * Math.cos(dth));
          pen(A('g', 0.8), 1.5, [5, 7]);
          X.beginPath();
          X.moveTo(rx, ry);
          X.lineTo(nx, ny);
          X.stroke();
          X.setLineDash([]);
          FR(rx - 5, ry - 5, 10, 10, A('g'));
          T(`R ${fmt(km, 0)}km`, (rx + nx) / 2 + 10, (ry + ny) / 2, FT(19), A('g'), 'left', 'middle');
        }
        if (flip(lt, 12)) brackets(nx - 14, ny - 14, 28, 28, 8, A('w'), 2.5);
        const fs = 22,
          lines = [
            [tg[1], 1],
            [`ALT ${fmt(altAt(last.u) + last.da, 0)} km`, 0.85],
          ],
          bw = Math.max(...lines.map(l => MW(l[0], FC(fs * l[1], 700)))) + fs * 1.1,
          bh = fs * 1.85 * 1.18 + fs * 0.55,
          hit = (x, y) =>
            x < 4 ||
            x + bw > w - 4 ||
            y < 4 ||
            y + bh > h - 4 ||
            boxes.some(b => x < b[0] + b[2] && x + bw > b[0] && y < b[1] + b[3] && y + bh > b[1]);
        let pk = null;
        for (const [sd, up] of [
          [dir, true],
          [dir, false],
          [-dir, true],
          [-dir, false],
        ]) {
          const ax = nx + sd * 50,
            ay = up ? ny - 50 : ny + 50,
            bx = sd > 0 ? ax : ax - bw,
            by = up ? ay - bh : ay;
          if (!hit(bx, by)) {
            pk = { sd, up, ax, ay, bx, by };
            break;
          }
        }
        if (pk) {
          pen(Rd, 2);
          X.beginPath();
          X.moveTo(nx + pk.sd * 14, ny + (pk.up ? -14 : 14));
          X.lineTo(pk.ax, pk.ay);
          X.stroke();
          mbox(lines, pk.bx, pk.by, fs, 'r', 'left');
        }
      } else if (flip(lt, 4)) TI('ACQUIRING', g.ex, g.ey - g.out * 0.72, FB(44, 900), Rd, 'center', 'middle', 0.8);

      // the fixed impact point: a cross-hair on the ring and its callout
      if (fixed) {
        const sf = sols[NSOL - 1],
          sp = sI + sf.ea,
          [cx, cy] = P(g, sp, 0),
          r = 20,
          on = lt - T_FIX > 6 / 24 || flip(lt - T_FIX, 24);
        pen(A('w'), 2);
        X.beginPath();
        X.arc(cx, cy, r, 0, TAU);
        X.moveTo(cx - r * 2.2, cy);
        X.lineTo(cx - r * 0.6, cy);
        X.moveTo(cx + r * 0.6, cy);
        X.lineTo(cx + r * 2.2, cy);
        X.moveTo(cx, cy - r * 2.2);
        X.lineTo(cx, cy - r * 0.6);
        X.moveTo(cx, cy + r * 0.6);
        X.lineTo(cx, cy + r * 2.2);
        X.stroke();
        if (on) {
          const la = latC + sf.ec * 0.4,
            lo = lonOf(sp),
            lines = [
              ['落下予測地点', 1.2],
              ['IMPACT POINT', 1],
              [`${dms(la, 'N', 'S')} ${dms(lo, 'E', 'W')}`, 0.75],
              [`CEP ${fmt(spanKm * 0.25 * sf.sz * (P50 / P99) * 1000, 0)} m`, 0.75],
            ],
            right = cx >= g.ex,
            bx = right ? g.ex + g.Re * 0.25 : g.ex - g.Re * 0.25,
            by = g.ey - g.Re * 0.2;
          pen(Rd, 2);
          X.beginPath();
          X.moveTo(cx + (right ? -1 : 1) * r * 0.7, cy + r * 0.7);
          X.lineTo(bx, by);
          X.stroke();
          mbox(lines, bx, by, 22, 'r', right ? 'left' : 'right');
        }
      }

      // the foot: the track's name with the solution and its error; the countdown in its box
      {
        const fy = port ? h - 420 : h - 150,
          err = so ? spanKm * 0.25 * so.sz * (P90 / P99) : null,
          sol = ks < 0 ? 'NONE' : fixed ? 'FIXED' : `${pad(ks + 1)} / ${pad(NSOL)}`;
        lbox(`TRACK No.${trk}`, M, fy, 26, 'a', false, 'left');
        T(tg[0] + '   ' + tg[1], M, fy + 62, FC(20, 700), A('a'), 'left', 'middle');
        T(`SOLUTION  ${sol}`, M, fy + 94, FT(22), A(fixed ? 'r' : 'w'), 'left', 'middle');
        if (so) T(`ERROR  ±${err.toFixed(2)} km   OBS ${pad(n, 3)}`, M, fy + 122, FT(22), A('a'), 'left', 'middle');
        else if (flip(lt, 3)) T('INSUFFICIENT DATA  解析中', M, fy + 122, FT(22), A('b'), 'left', 'middle');
        // TIME TO IMPACT: a boxed label over the boxed figures, a bar at its left (16327)
        const tw = port ? w - 2 * M : 360,
          tx = port ? M : w - M - tw,
          ty = port ? h - 190 : h - 160,
          th = port ? 140 : 120,
          rem = Math.max(0, T0 - quant(lt, 24)),
          str = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`;
        lbox('TIME TO IMPACT', tx + 22, ty - 42, 20, 'a', false, 'left');
        FR(tx, ty - 42, 10, th + 42, A('a'));
        SR(tx + 22, ty + 1.5, tw - 23.5, th - 3, A('a'), 3);
        const dh = th * 0.62,
          dw = dh * 4.7, // six digits and two colons
          k = Math.min(1, (tw - 70) / Math.max(1, dw));
        seven(str, tx + 22 + (tw - 22) / 2, ty + (th - dh * k) / 2, dh * k, Rd, A('r', 0.08), 'center');
      }
      X.restore();
    },
  });
});
