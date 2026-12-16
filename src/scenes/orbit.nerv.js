import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, CEL } from '../core/era.js';
import { FB, FM, MW, T, TI } from '../core/type.js';
import { FR, SR, flickered, lbox, mbox, seven } from '../core/draw.js';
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

const NC0 = 12, // orbits in the first solution's bundle
  NC_ADD = 4, // and added by each new one
  NV = 60, // steps along an orbit
  V0 = -0.2, // the orbits come in from off the screen: this far before the entry point, in track lengths
  NT = 2.5, // the bundle's twists over the pass
  SPR = 0.55; // the first solution's spread over the limb, in half-spans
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

/* Orbital tracking, NERV version: the sync weave (3098 / 4865: a bundle of many thin curves, twisting and cross-linked
   like tubes, sweeping across the whole frame between white rules, + marks on a sparse grid, a tick ladder at the
   side, the time in a corner) over the Earth's limb.
   - the limb is a giant flat orange arc filling the bottom third and bleeding off both sides; above it a fat white
     rule closes the sky, a ladder of altitude ticks (0–2,000 km) stands on the side the object leaves from, and the
     time to impact counts down in giant seven-segment figures in the top corner;
   - the weave is the hero: from the first orbit solution, the solution's family of fitted orbits as one magenta
     bundle sweeping the width of the screen, in from off the edge high under the rule, twisting as a rope along the
     part the radar has seen and fanning out past it down to the limb; each of the six solutions adds orbits and
     pulls the fan tighter in one hard step (two white cels as it lands), its two outer orbits fat; where the bundle
     meets the limb the impact zone is a red slab on it, narrowing with it;
   - the unidentified object is a white square stepping along its track on twos, the track already flown a fat
     white line through the rope, its name and altitude boxed above it;
   - when the solution is fixed the weave turns red, the slab flashes white two-cel and holds, and 落下予測地点 /
     IMPACT POINT is boxed on the limb under it with its position and CEP; the state and the solution count sit
     on the limb at the left.
   Same random draws, timeline and sounds as the original (orbit.js). */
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

  void [ORBITERS, ix, iy, coast, orbs, v0, sR, el, elErr, tick, cache, phi, ecc];

  // the limb's circle, the sky's rule and the plot's scales
  function geo(w, h, port) {
    // the entry altitude sits just under the rule at the crest, so the pass starts high
    if (!port) {
      const R = Math.max(2400, w * 1.6),
        top = 630; // the limb's crest
      return { port, M: 56, cx: w / 2, cy: top + R, R, top, rule: 232, XS: w * 0.68, kpx: (top - 262) / alt0, RW: 34 };
    }
    const R = 1600,
      top = Math.round(h * 0.7);
    return { port, M: 44, cx: w / 2, cy: top + R, R, top, rule: 470, XS: w * 0.68, kpx: (top - 510) / alt0, RW: 44 };
  }
  const limbY = (g, x) => g.cy - Math.sqrt(Math.max(0, g.R * g.R - (x - g.cx) * (x - g.cx)));
  // (position along the track in the limb's half-spans, altitude km) → stage
  const P = (g, sv, alt) => {
    const x = g.cx + sv * g.XS;
    return [x, limbY(g, x) - alt * g.kpx];
  };
  /* the bundle: two strands of orbits twisting round each other (3098's weave). Each orbit sits at e (−1..1) across
     the rope, its strand f twisting the opposite way to the other, and lands across the impact zone at end, in its
     strand's order (the second strand reversed); orbits are added in order, filling in. The first two are the fan's
     outer edges */
  const NC = NC0 + NC_ADD * (NSOL - 1),
    paths = Array.from({ length: NC }, (_, i) => {
      const e = i < 2 ? -1 : ((i * 0.618034 + hash(i * 1.9 + seed) * 0.15) % 1) * 2 - 1,
        f = i % 2;
      return { e, f, end: f ? -e : e };
    });
  // the object's place along the track at t (0 at the entry, 1 at the impact), on twos
  const uAt = t => (uEnd * clamp((quant(t, 12) - T_ACQ) * OBS_HZ, 0, nObs - 1)) / (nObs - 1);
  // a stacked callout in black on the limb, centred on x
  function inked(lines, x, y, fs) {
    const zs = lines.map(l => fs * l[1]),
      fo = lines.map((l, i) => (/[^\x00-\x7f°'"]/.test(l[0]) ? FM(zs[i], 900) : FB(zs[i], 900))),
      bw = Math.max(...lines.map((l, i) => MW(l[0], fo[i]))) + fs * 1.2,
      bh = zs.reduce((a, b) => a + b * 1.2, 0) + fs * 0.6;
    SR(x - bw / 2 + 2, y + 2, bw - 4, bh - 4, '#000', 4);
    let yy = y + fs * 0.3;
    lines.forEach((l, i) => {
      T(l[0], x - bw / 2 + fs * 0.6, yy + zs[i] * 0.62, fo[i], '#000', 'left', 'middle');
      yy += zs[i] * 1.2;
    });
  }
  let wv = null,
    wk = '';
  /* solution k's bundle of n orbits, made once per solution (and size): along the part of the pass the radar had
     seen when it was computed (up to vc) the orbits keep to the track, twisting round it as a rope; past it they
     fan out over the limb, to the zone centred on the solution's impact point, half-width spread. Each strand is
     cross-linked like 3098's tubes; the two outer orbits go in a path of their own, drawn fat */
  function weave(g, k, n) {
    const key = [g.cx, g.R, g.top, g.XS, g.kpx, g.RW, k, n].map(v => +v.toFixed(3)).join('|');
    if (key === wk) return wv;
    wk = key;
    const so = sols[k],
      vc = uAt(T_SOL + k * SOL_DT),
      sp = sI + so.ea,
      spread = SPR * so.sz ** 0.8,
      pts = [],
      pa = new Path2D(),
      edge = new Path2D();
    let lo = 1e9,
      hi = -1e9;
    for (let i = 0; i < n; i++) {
      const c = paths[i],
        row = [];
      for (let j = 0; j <= NV; j++) {
        const v = V0 + ((1 - V0) * j) / NV,
          fan = v <= vc ? 0 : ((v - vc) / (1 - vc)) ** 1.25,
          [x, y] = P(g, sAt(v) + (sp - sI + c.end * spread) * fan, altAt(v)),
          amp = g.RW * Math.sqrt(1 - v);
        row.push([x, y + c.e * amp * Math.cos(2 * Math.PI * NT * v + c.f * Math.PI)]);
      }
      const to = i < 2 ? edge : pa;
      row.forEach(([x, y], j) => (j ? to.lineTo(x, y) : to.moveTo(x, y)));
      pts.push({ e: c.e, f: c.f, row });
      lo = Math.min(lo, row[NV][0]);
      hi = Math.max(hi, row[NV][0]);
    }
    // the links across each strand
    for (const f of [0, 1]) {
      const st = pts.filter(q => q.f === f).sort((a, b) => a.e - b.e);
      for (let i = 0; i + 1 < st.length; i++)
        for (let j = 2 + ((i + f * 3) % 5); j < NV - 2; j += 5) {
          pa.moveTo(...st[i].row[j]);
          pa.lineTo(...st[i + 1].row[j]);
        }
    }
    return (wv = { pa, edge, lo, hi });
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
        lastK = ks >= 0 ? T_SOL + ks * SOL_DT : 0;
      if (ks >= 0) once('s' + ks, true, () => sfx('blip', 1800 + ks * 180));
      once('fix', fixed, () => sfx('lock'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        M = g.M,
        O = A('a'),
        Wt = A('w'),
        Rd = A('r'),
        // the object, stepping along the nominal track on twos
        uq = n ? uAt(lt) : 0,
        sv = sAt(uq),
        alt = altAt(uq),
        [ox, oy] = P(g, sv, alt);

      /* --- the sky: the rule, the + marks, the altitude ladder with its corner figures --- */
      FR(M, g.rule - 3, w - 2 * M, 6, Wt);
      X.fillStyle = A('w', 0.6);
      X.beginPath();
      for (let i = 1; i <= 4; i++)
        for (let j = 1; j <= 2; j++) {
          const x = (w * i) / 5,
            y = g.rule + ((limbY(g, x) - 40 - g.rule) * j) / 3;
          X.rect(x - 14, y - 1.5, 28, 3);
          X.rect(x - 1.5, y - 14, 3, 28);
        }
      X.fill();
      {
        // on the side the object leaves from: it enters over the other
        const sd = dir > 0 ? -1 : 1,
          lx = sd > 0 ? M + 16 : w - M - 16,
          al = sd > 0 ? 'left' : 'right',
          y0 = limbY(g, lx),
          // as far up as the sky goes under the rule, in whole 500 km
          top = Math.min(TOP_KM, Math.floor((y0 - g.rule - 24) / g.kpx / 500) * 500);
        pen(Wt, 3);
        X.beginPath();
        for (let km = 0; km <= top; km += 50) {
          const y = y0 - km * g.kpx,
            l = km % 500 ? 14 : 30;
          X.moveTo(lx, y);
          X.lineTo(lx + sd * l, y);
        }
        X.stroke();
        FR(lx - 3, y0 - top * g.kpx, 6, top * g.kpx, Wt);
        const f = FB(port ? 26 : 22, 900);
        T(`${top} km`, lx + sd * 40, y0 - top * g.kpx, f, Wt, al, 'middle');
        if (top > 1000) T('1000', lx + sd * 40, y0 - 1000 * g.kpx, f, Wt, al, 'middle');
      }

      /* --- the limb: one flat arc filling the bottom, bleeding off both sides --- */
      X.fillStyle = O;
      X.beginPath();
      X.arc(g.cx, g.cy, g.R, Math.PI, Math.PI * 2);
      X.lineTo(w + 10, h + 10);
      X.lineTo(-10, h + 10);
      X.closePath();
      X.fill();

      /* --- the weave: the solution's orbits across the screen; the impact slab on the limb; the track flown --- */
      if (so) {
        const sp = sI + so.ea,
          np = fixed ? NC : NC0 + NC_ADD * ks,
          wb = weave(g, ks, np),
          fresh = lt - lastK < 2 / 24,
          wc = fixed ? Rd : fresh ? Wt : A(CEL() ? 'm' : 'c'); // magenta (Rebuild's red is pink: violet there)
        pen(wc, port ? 3 : 2.5);
        X.stroke(wb.pa);
        pen(wc, port ? 8 : 7);
        X.stroke(wb.edge);
        // the impact zone: a slab on the limb under the bundle's feet
        const pad0 = 14,
          a0 = Math.asin((wb.lo - pad0 - g.cx) / g.R),
          a1 = Math.asin((wb.hi + pad0 - g.cx) / g.R),
          on = !fixed || lt - T_FIX > 6 / 24 || flip(lt - T_FIX, 24);
        X.fillStyle = on ? Rd : Wt;
        X.beginPath();
        X.arc(g.cx, g.cy, g.R + 16, -Math.PI / 2 + a0, -Math.PI / 2 + a1);
        X.arc(g.cx, g.cy, g.R - 58, -Math.PI / 2 + a1, -Math.PI / 2 + a0, true);
        X.closePath();
        X.fill();
        if (fixed) {
          const sf = sols[NSOL - 1],
            cxp = (wb.lo + wb.hi) / 2,
            la = latC + sf.ec * 0.4,
            lo = lonOf(sp),
            lines = [
              ['落下予測地点', 1.2],
              ['IMPACT POINT', 1],
              [`${dms(la, 'N', 'S')} ${dms(lo, 'E', 'W')}`, 0.72],
              [`CEP ${fmt(spanKm * 0.25 * sf.sz * (P50 / P99) * 1000, 0)} m`, 0.72],
            ],
            fs = port ? 26 : 22,
            bx = clamp(cxp, M + 170, w - M - 170);
          if (on) inked(lines, bx, limbY(g, cxp) + 60, fs);
        }
      }
      if (n) {
        pen(Wt, port ? 14 : 12);
        X.lineCap = 'round';
        X.beginPath();
        for (let j = 0; j <= 40; j++) {
          const u = V0 + ((uq - V0) * j) / 40,
            [x, y] = P(g, sAt(u), altAt(u));
          j ? X.lineTo(x, y) : X.moveTo(x, y);
        }
        X.stroke();
        X.lineCap = 'butt';
      }

      /* --- the object: a white square, its name and altitude boxed beside it --- */
      if (n) {
        const s = port ? 40 : 34;
        FR(ox - s / 2 - 5, oy - s / 2 - 5, s + 10, s + 10, '#000');
        FR(ox - s / 2, oy - s / 2, s, s, Wt);
        // the tag above the object, or under the rope behind it while the object is still high under the rule
        const fs = port ? 24 : 20,
          up = oy - 100 - fs * 2.8 > g.rule,
          right = up ? dir > 0 !== ox > w * 0.62 : dir < 0,
          lines = [
            [tg[1], 1],
            [`ALT ${fmt(alt + (last ? last.da : 0), 0)} km`, 1],
          ];
        mbox(lines, right ? ox + 30 : ox - 30, up ? oy - 100 : oy + g.RW + 28, fs, 'w', right ? 'left' : 'right');
      } else if (flip(lt, 4)) TI('ACQUIRING', w / 2, (g.rule + g.top) / 2, FB(56, 900), Wt, 'center', 'middle', 0.8);

      /* --- the title, the time to impact; the state and the solution on the limb --- */
      cap('ORBITAL TRACKING', `軌道追跡   TRACK No.${trk}   ${radar}`, M, 40, port ? 30 : 28, 'a');
      {
        const rem = Math.max(0, T0 - quant(lt, 24)),
          str = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`,
          // as large as the room right of the title allows (six digits and two colons are 4.7 heights wide)
          dh = port ? 150 : Math.min(120, (w - 2 * M - 440) / 4.7),
          tx = port ? w / 2 : w - M,
          ty = port ? 250 : 74 + (120 - dh) / 2;
        if (!port) {
          lbox('TIME TO IMPACT', tx, 28, 22, 'r', false, 'right', null);
          T('落下まで', tx - 230, 46, FM(24, 900), Rd, 'right', 'middle');
        } else {
          lbox('TIME TO IMPACT', tx - 12, 168, 28, 'r', false, 'right', null);
          T('落下まで', tx + 12, 188, FM(32, 900), Rd, 'left', 'middle');
        }
        seven(str, tx, ty, dh, Rd, A('r', 0.08), port ? 'center' : 'right');
      }
      {
        const st = fixed ? 'SOLUTION FIXED' : ks >= 0 ? 'COMPUTING ORBIT' : 'TRACKING',
          sol = ks < 0 ? 'SOLUTION  --' : fixed ? 'SOLUTION  FIXED' : `SOLUTION  ${pad(ks + 1)} / ${pad(NSOL)}`,
          err = so ? `ERROR  ±${(spanKm * 0.25 * so.sz * (P90 / P99)).toFixed(2)} km` : 'INSUFFICIENT DATA',
          fs = port ? 30 : 26,
          sx = M,
          sy = port ? h - 250 : h - 112;
        if (fixed || (ks >= 0 && flip(lt, 2))) lbox(st, sx, sy, fs, 'a', false, 'left', '#000');
        else lbox(st, sx, sy, fs, '#000', false, 'left', null);
        T(sol + '    ' + err, sx, sy + fs * 1.45 + 34, FB(port ? 28 : 21, 900), '#000', 'left', 'middle');
      }
      X.restore();
    },
  });
});
