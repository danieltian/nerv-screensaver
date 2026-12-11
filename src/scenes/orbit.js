import { H, W, X, retarget } from '../core/canvas.js';
import { TAU, chance, fbm, flip, hash, mkOnce, pad, pick, quant, ri, rr } from '../core/util.js';
import { A, E } from '../core/era.js';
import { FB, FC, FM, FT, MW, T, TS, fit } from '../core/type.js';
import { FR, L, SR, brackets, flickered, lbox, mbox, seven } from '../core/draw.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EV } from './registry.js';

/* Orbital tracking (軌道追跡 / 落下予測). Not in the reference videos: an original screen in the monitors' vocabulary.
   Left, a side view in the plane of the track: the curve of the Earth's limb with altitude shells, longitude
   spokes and two known satellites on their orbits; an unidentified object's radar fixes plot one every 3 anime
   frames as it sinks, and once there is a solution a dashed projected descent line runs ahead of the last fix to
   the surface, inside a 99 % cone that narrows with every solution. Right, the impact area in plan: an invented
   coast under a lat/long grid, with the nested 50/90/99 % impact ellipses, which jump smaller and closer at each
   new solution (hard steps, a 4-frame two-cel flash on the update) until the solution is fixed and the refined
   impact point gets its crosshair and callout. Readouts: ALT, VEL, ERROR RADIUS, OBS and a seven-segment T-IMPACT
   counting down. The static layers (both panels' grids, the map, the labels) are drawn once per size into an
   offscreen canvas; only the track, the ellipses and the readouts are drawn each frame. */
const DUR = 12.5,
  T_ACQ = 0.5, // the first radar fix
  OBS_HZ = 8, // one fix every 3 anime frames
  T_SOL = 1.6, // first orbit solution
  SOL_DT = 1.15, // a new solution every …
  NSOL = 6,
  T_FIX = T_SOL + NSOL * SOL_DT + 0.15, // the solution is fixed: crosshair and callout
  TOP_KM = 2000, // the plot's altitude range
  RE_K = 1.2, // Earth radius in panel widths: the limb spans ±asin(0.5/1.2) ≈ ±24.6°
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

EV('orbit', { tv: 1.2, eoe: 1, rb: 1.4 }, 'plan', () => {
  const once = mkOnce(),
    dir = chance(0.5) ? 1 : -1, // the object travels east (1) or west
    s0 = -dir * rr(0.6, 0.7), // where the track enters (in units of the limb's half-span), just inside the panel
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
    // the impact point on the map (fractions of the map panel)
    ix = rr(0.4, 0.6),
    iy = rr(0.42, 0.62),
    seed = rr(0, 90),
    coast = rr(0, TAU), // which side the sea is on
    drop = ri(0, 2),
    orbs = [ri(380, 480), ri(700, 900), ri(1150, 1400)].filter((_, i) => i !== drop).map((a, i) => ({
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
    cache = {};

  // altitude (km) along the nominal track, u in 0..1 (0 = entry, 1 = impact)
  const altAt = u => alt0 * (1 - Math.max(0, u) ** q);
  // limb position of a fix
  const sAt = u => s0 + (sI - s0) * u;

  /* ---------- layout ---------- */
  function geo() {
    const land = W >= H * 1.15,
      s = (land ? Math.min(W, H * 1.6) : Math.min(W * 1.45, H)) / 100,
      m = s * 1.6,
      hh = s * 7.4,
      top = m + hh,
      bot = H - m - s * 2.6;
    let Lp, Mp, Rp;
    if (land) {
      const lw = (W - m * 3) * 0.6,
        bx = m * 2 + lw,
        bw = W - bx - m,
        mh = Math.min(bw * 0.82, (bot - top) * 0.58);
      Lp = { x: m, y: top, w: lw, h: bot - top };
      Mp = { x: bx, y: top, w: bw, h: mh };
      Rp = { x: bx, y: top + mh + m, w: bw, h: bot - top - mh - m };
    } else {
      const av = bot - top - m * 2;
      Lp = { x: m, y: top, w: W - m * 2, h: av * 0.4 };
      Mp = { x: m, y: top + av * 0.4 + m, w: W - m * 2, h: av * 0.37 };
      Rp = { x: m, y: Mp.y + Mp.h + m, w: W - m * 2, h: av * 0.23 };
    }
    const Re = Lp.w * RE_K,
      ex = Lp.x + Lp.w / 2,
      apex = Lp.y + Lp.h * 0.83,
      ey = apex + Re,
      kpx = (Lp.h * 0.83 - s * 3.6) / TOP_KM;
    return { land, s, m, hh, top, bot, Lp, Mp, Rp, Re, ex, ey, kpx };
  }
  // limb plot: (position along the limb, altitude km) → screen
  const LP = (g, sv, alt) => {
    const th = sv * TH_MAX,
      r = g.Re + alt * g.kpx;
    return [g.ex + r * Math.sin(th), g.ey - r * Math.cos(th)];
  };
  const lonOf = sv => lonC + ((sv - sI) * TH_MAX * 180) / Math.PI;
  // map: km per px, and lat/long of a map point
  const kmpx = g => spanKm / g.Mp.w;
  const llOf = (g, x, y) => {
    const k = kmpx(g),
      cx = g.Mp.x + g.Mp.w * ix,
      cy = g.Mp.y + g.Mp.h * iy;
    return [latC - ((y - cy) * k) / 111, lonC + ((x - cx) * k) / (111 * Math.cos((latC * Math.PI) / 180))];
  };
  const pxOfLL = (g, la, lo) => {
    const k = kmpx(g),
      cx = g.Mp.x + g.Mp.w * ix,
      cy = g.Mp.y + g.Mp.h * iy;
    return [cx + ((lo - lonC) * 111 * Math.cos((latC * Math.PI) / 180)) / k, cy - ((la - latC) * 111) / k];
  };

  // the map's drawing area, the impact point, and each solution's 99 % semi-major axis and centre (px)
  const mapG = g => {
    const { Mp } = g,
      bh = g.s * 2.3,
      mw = Mp.w - 2,
      mh = Mp.h - bh - 1;
    return { mx0: Mp.x + 1, my0: Mp.y + bh, mw, mh, nm: Math.min(mw, mh), Ix: Mp.x + Mp.w * ix, Iy: Mp.y + Mp.h * iy };
  };
  const a99 = (g, so) => mapG(g).nm * 0.5 * so.sz;
  const ctr = (g, so) => {
    const { nm, Ix, Iy } = mapG(g),
      ka = (so.ea / e0) * nm * 0.22,
      kc = so.ec * nm * 0.5 * so.sz * ecc;
    return [Ix + Math.cos(phi) * ka - Math.sin(phi) * kc, Iy + Math.sin(phi) * ka + Math.cos(phi) * kc];
  };

  /* ---------- the static layer ---------- */
  function layer(g) {
    const c = X.canvas,
      // the web fonts may still be loading on the first frames: build again once they are in
      key = `${c.width}x${c.height}/${W}x${H}/${E.id}/${document.fonts ? document.fonts.status : ''}`;
    if (cache.k !== key) {
      const o = cache.c || document.createElement('canvas');
      o.width = c.width;
      o.height = c.height;
      const ctx = o.getContext('2d'),
        back = retarget(ctx, W, H);
      try {
        ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        drawStatic(g);
      } finally {
        back();
      }
      cache.c = o;
      cache.k = key;
    }
    return cache.c;
  }
  function drawStatic(g) {
    const { s } = g;
    header(g);
    limbStatic(g);
    mapStatic(g);
    readStatic(g);
    // footer rule with ticks
    const fy = g.bot + s * 1.3;
    X.strokeStyle = A('a', 0.55);
    X.lineWidth = 1;
    L(g.m, fy, W - g.m, fy);
    for (let i = 0; i <= 80; i++) {
      const x = g.m + ((W - g.m * 2) * i) / 80;
      L(x, fy, x, fy - s * (i % 10 ? 0.35 : 0.8));
    }
  }
  function header(g) {
    const { s, m, hh } = g,
      jf = hh * 0.78;
    TS('軌道追跡', m, m + jf * 0.92, FM(jf), A('a'), jf * 0.03, 'left', 'alphabetic', 0.94);
    const x1 = m + MW('軌道追跡', FM(jf)) * 0.94 + s * 1.6,
      ef = fit('ORBITAL TRACKING', z => FB(z, 900), Math.max(10, W - x1 - m - s * 20), hh * 0.46, 0.9);
    T('ORBITAL TRACKING', x1, m + hh * 0.46, FB(ef, 900), A('a'), 'left', 'alphabetic', 0.9);
    FR(x1, m + hh * 0.56, Math.min(W - x1 - m, s * 60), Math.max(1.5, s * 0.22), A('a'));
    const sub = `${tg[1]}  //  TRACK No.${trk}  //  ${tg[0]}`;
    T(sub, x1, m + hh * 0.82, FC(Math.min(s * 1.5, fit(sub, z => FC(z, 700), W - x1 - m, 99)), 700), A('a', 0.85));
  }
  function bar(r, title, jp, g) {
    const { s } = g,
      bh = s * 2.3;
    FR(r.x, r.y, r.w, bh, A('a'));
    const f = FB(bh * 0.62, 900);
    T(title, r.x + s * 0.7, r.y + bh * 0.54, f, '#000', 'left', 'middle', 0.92);
    TS(jp, r.x + r.w - s * 0.7, r.y + bh * 0.56, FM(bh * 0.7), '#000', bh * 0.02, 'right', 'middle');
    SR(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, A('a', 0.7), Math.max(1, s * 0.12));
    return bh;
  }
  function limbStatic(g) {
    const { s, Lp, Re, ex, ey, kpx } = g;
    const bh = bar(Lp, 'TRAJECTORY PLOT  //  PLANE OF TRACK', '軌道面', g);
    X.save();
    X.beginPath();
    X.rect(Lp.x + 1, Lp.y + bh, Lp.w - 2, Lp.h - bh - 1);
    X.clip();
    // atmosphere: a flat band up to the entry interface
    X.fillStyle = A('c', 0.16);
    X.beginPath();
    X.arc(ex, ey, Re + 120 * kpx, 0, TAU);
    X.fill();
    // the Earth: a flat disc with horizontal hatching
    X.fillStyle = E.id === 'rb' ? '#05060c' : '#0c0500';
    X.beginPath();
    X.arc(ex, ey, Re, 0, TAU);
    X.fill();
    X.save();
    X.clip();
    X.strokeStyle = A('a', 0.16);
    X.lineWidth = 1;
    X.beginPath();
    for (let y = ey - Re; y < Lp.y + Lp.h; y += Math.max(3, s * 0.55)) {
      X.moveTo(Lp.x, Math.round(y) + 0.5);
      X.lineTo(Lp.x + Lp.w, Math.round(y) + 0.5);
    }
    X.stroke();
    X.restore();
    // altitude shells and longitude spokes
    X.lineWidth = 1;
    for (let a = 200; a <= TOP_KM + 400; a += 200) {
      X.strokeStyle = A('a', a % 1000 ? 0.18 : 0.38);
      X.beginPath();
      X.arc(ex, ey, Re + a * kpx, 0, TAU);
      X.stroke();
    }
    X.setLineDash([s * 0.5, s * 0.4]);
    X.strokeStyle = A('b', 0.6);
    X.beginPath();
    X.arc(ex, ey, Re + 120 * kpx, 0, TAU);
    X.stroke();
    X.setLineDash([]);
    const deg = Math.PI / 180,
      l0 = lonOf(0);
    for (let d = Math.ceil((l0 - 30) / 2) * 2; d <= l0 + 30; d += 2) {
      const th = (d - l0) * deg,
        big = d % 10 === 0;
      X.strokeStyle = A('a', big ? 0.4 : 0.2);
      X.beginPath();
      X.moveTo(ex + (Re - s * 1.2) * Math.sin(th), ey - (Re - s * 1.2) * Math.cos(th));
      X.lineTo(ex + (Re + 2600 * kpx) * Math.sin(th), ey - (Re + 2600 * kpx) * Math.cos(th));
      X.stroke();
      if (d % 4 === 0) {
        const r = Re - s * 2.4;
        T(
          `${d >= 0 ? d : -d}°${d >= 0 ? 'E' : 'W'}`,
          ex + r * Math.sin(th),
          ey - r * Math.cos(th),
          FT(s * 1.05),
          A('a', 0.75),
          'center',
          'middle'
        );
      }
    }
    // the limb itself
    X.strokeStyle = A('a');
    X.lineWidth = Math.max(2, s * 0.35);
    X.beginPath();
    X.arc(ex, ey, Re, 0, TAU);
    X.stroke();
    // known orbits: dashed green circles
    X.lineWidth = Math.max(1, s * 0.15);
    X.setLineDash([s * 1.2, s * 0.6]);
    for (const o of orbs) {
      X.strokeStyle = A('g', 0.6);
      X.beginPath();
      X.arc(ex, ey, Re + o.alt * kpx, 0, TAU);
      X.stroke();
    }
    X.setLineDash([]);
    // altitude labels down the left edge, orbit names at the right
    const lx = Lp.x + s * 0.8;
    for (let a = 400; a <= TOP_KM; a += 400) {
      const r = Re + a * kpx,
        dx = lx - ex,
        y = ey - Math.sqrt(Math.max(0, r * r - dx * dx));
      if (y < Lp.y + bh + s) continue;
      T(`${a}`, lx, y - s * 0.3, FT(s * 1.1), A('a', 0.85), 'left', 'bottom');
      T('km', lx + MW(`${a}`, FT(s * 1.1)) + s * 0.25, y - s * 0.3, FT(s * 0.8), A('a', 0.6), 'left', 'bottom');
    }
    const ry = (alt, x) => {
      const r = Re + alt * kpx,
        dx = x - ex;
      return ey - Math.sqrt(Math.max(0, r * r - dx * dx));
    };
    const rx = Lp.x + Lp.w - s * 0.8;
    T('ENTRY INTERFACE 120km', rx, ry(120, rx) - s * 0.4, FC(s * 1.05, 700), A('b', 0.85), 'right', 'bottom');
    for (const o of orbs)
      T(`${o.name}  ${o.alt}km`, rx, ry(o.alt, rx) - s * 0.4, FC(s * 1.05, 700), A('g', 0.9), 'right', 'bottom');
    // scale notes, top left
    T('ALT km', lx, Lp.y + bh + s * 1.6, FB(s * 1.1, 800), A('a', 0.8), 'left', 'middle');
    T('VERT ×1.5', lx, Lp.y + bh + s * 3, FT(s * 0.95), A('a', 0.55), 'left', 'middle');
    X.restore();
    // the orbital elements box
    const b = elBox(g);
    if (b) {
      FR(b.x, b.y, b.w, b.h, 'rgba(0,0,0,.8)');
      SR(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, A('a', 0.75), Math.max(1, s * 0.12));
      FR(b.x, b.y, b.w, b.rh, A('a', 0.85));
      T('ORBITAL ELEMENTS', b.x + b.f * 0.5, b.y + b.rh * 0.55, FB(b.f, 900), '#000', 'left', 'middle', 0.9);
      TS('軌道要素', b.x + b.w - b.f * 0.5, b.y + b.rh * 0.55, FM(b.f * 0.95), '#000', 0.3, 'right', 'middle');
      EL.forEach((e, i) => {
        const y = b.y + b.rh * (i + 1.55);
        T(e, b.x + b.f * 0.5, y, FC(b.f * 0.95, 700), A('a', 0.9), 'left', 'middle');
        X.strokeStyle = A('a', 0.22);
        X.lineWidth = 1;
        L(b.x + b.f * 0.5, y + b.rh * 0.45, b.x + b.w - b.f * 0.5, y + b.rh * 0.45);
      });
    }
  }
  const EL = ['SEMI-MAJOR AXIS', 'ECCENTRICITY', 'INCLINATION', 'R.A. ASC. NODE', 'ARG. OF PERIGEE', 'PERIGEE ALT'];
  // the elements box sits high on the side the object is heading for (landscape panels only)
  function elBox(g) {
    const { s, Lp } = g,
      w = Math.min(Lp.w * 0.34, s * 24),
      f = Math.min(s * 1.05, w / 17),
      rh = f * 1.75,
      h = rh * (EL.length + 1.1);
    if (!g.land || w < s * 15 || h > Lp.h * 0.42) return null;
    const x = dir > 0 ? Lp.x + Lp.w - s * 1.2 - w : Lp.x + s * 7,
      y = Lp.y + s * 2.3 + s * 1.2;
    return { x, y, w, h, rh, f };
  }
  // the elements of solution k
  function elems(k) {
    const e = elErr[k],
      apo = el.apo + e[0] * 160,
      peri = el.peri + e[1] * 380,
      a = 6378.1 + (apo + peri) / 2;
    return [
      `${fmt(a, 1)} km`,
      ((apo - peri) / (2 * a)).toFixed(5),
      `${(el.inc + e[2] * 4).toFixed(3)}°`,
      `${deg360(el.raan + e[3] * 7).toFixed(2)}°`,
      `${deg360(el.argp + e[4] * 15).toFixed(2)}°`,
      `${fmt(peri, 1)} km`,
    ];
  }
  function iso(F, gx, gy, lv, tx, ty) {
    X.beginPath();
    for (let j = 0; j < gy; j++)
      for (let i = 0; i < gx; i++) {
        const a = F[j * (gx + 1) + i] - lv,
          b = F[j * (gx + 1) + i + 1] - lv,
          c = F[(j + 1) * (gx + 1) + i + 1] - lv,
          d = F[(j + 1) * (gx + 1) + i] - lv,
          m = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
        if (m === 0 || m === 15) continue;
        const f = (p, r) => p / (p - r),
          Tp = [tx(i + f(a, b)), ty(j)],
          Rp = [tx(i + 1), ty(j + f(b, c))],
          Bp = [tx(i + f(d, c)), ty(j + 1)],
          Lq = [tx(i), ty(j + f(a, d))],
          sg = (p, r) => {
            X.moveTo(p[0], p[1]);
            X.lineTo(r[0], r[1]);
          };
        if (m === 1 || m === 14) sg(Lq, Bp);
        else if (m === 2 || m === 13) sg(Bp, Rp);
        else if (m === 3 || m === 12) sg(Lq, Rp);
        else if (m === 4 || m === 11) sg(Tp, Rp);
        else if (m === 6 || m === 9) sg(Tp, Bp);
        else if (m === 7 || m === 8) sg(Lq, Tp);
        else if (m === 5) (sg(Lq, Tp), sg(Bp, Rp));
        else (sg(Lq, Bp), sg(Tp, Rp));
      }
    X.stroke();
  }
  function mapStatic(g) {
    const { s, Mp } = g;
    const bh = bar(Mp, 'IMPACT PREDICTION', '落下予測', g),
      x0 = Mp.x + 1,
      y0 = Mp.y + bh,
      w = Mp.w - 2,
      h = Mp.h - bh - 1;
    X.save();
    X.beginPath();
    X.rect(x0, y0, w, h);
    X.clip();
    // the coast: a noise field tilted so the sea lies to one side
    const gx = 90,
      cs = w / gx,
      gy = Math.max(4, Math.ceil(h / cs)),
      F = new Float32Array((gx + 1) * (gy + 1)),
      nm = Math.min(w, h),
      cxs = Math.cos(coast),
      sns = Math.sin(coast);
    for (let j = 0; j <= gy; j++)
      for (let i = 0; i <= gx; i++) {
        const px = (i * cs) / nm,
          py = (j * cs) / nm;
        F[j * (gx + 1) + i] =
          fbm(px * 2.2 + seed, py * 2.2 - seed) * 0.9 + ((px - w / nm / 2) * cxs + (py - h / nm / 2) * sns) * 0.55;
      }
    // flat land tones, three heights (cel bands), drawn per pixel from the bilinear field so their edges meet
    // the contour lines
    const k = Math.min(1, 700 / w),
      iw = Math.max(2, Math.round(w * k)),
      ih = Math.max(2, Math.round(h * k)),
      im = new ImageData(iw, ih),
      rgb = hexRGB(E.a);
    for (let y = 0; y < ih; y++) {
      const fy = (y / k / cs) | 0,
        ty = y / k / cs - fy,
        j = Math.min(gy - 1, fy);
      for (let x = 0; x < iw; x++) {
        const fx = x / k / cs,
          i = Math.min(gx - 1, fx | 0),
          tx = fx - i,
          n = j * (gx + 1) + i,
          v =
            (F[n] * (1 - tx) + F[n + 1] * tx) * (1 - ty) +
            (F[n + gx + 1] * (1 - tx) + F[n + gx + 2] * tx) * ty,
          al = v < 0 ? 0 : v < 0.18 ? 0.1 : v < 0.36 ? 0.17 : 0.26,
          o = (y * iw + x) * 4;
        im.data[o] = rgb[0];
        im.data[o + 1] = rgb[1];
        im.data[o + 2] = rgb[2];
        im.data[o + 3] = al * 255;
      }
    }
    const tc = document.createElement('canvas');
    tc.width = iw;
    tc.height = ih;
    tc.getContext('2d').putImageData(im, 0, 0);
    X.drawImage(tc, x0, y0, w, h);
    const tx = i => x0 + i * cs,
      ty = j => y0 + j * cs;
    X.lineWidth = 1;
    X.strokeStyle = A('a', 0.35);
    iso(F, gx, gy, 0.18, tx, ty);
    iso(F, gx, gy, 0.36, tx, ty);
    X.setLineDash([s * 0.4, s * 0.4]);
    X.strokeStyle = A('c', 0.55);
    iso(F, gx, gy, -0.14, tx, ty);
    X.setLineDash([]);
    X.strokeStyle = A('a', 0.95);
    X.lineWidth = Math.max(1.2, s * 0.17);
    iso(F, gx, gy, 0, tx, ty);
    // lat/long grid every 10'
    const [laT, loL] = llOf(g, x0, y0),
      [laB, loR] = llOf(g, x0 + w, y0 + h),
      st = 1 / 6;
    X.lineWidth = 1;
    X.strokeStyle = A('w', 0.22);
    X.beginPath();
    const lats = [],
      lons = [];
    for (let la = Math.ceil(laB / st) * st; la <= laT; la += st) {
      const y = Math.round(pxOfLL(g, la, lonC)[1]) + 0.5;
      X.moveTo(x0, y);
      X.lineTo(x0 + w, y);
      lats.push([la, y]);
    }
    for (let lo = Math.ceil(loL / st) * st; lo <= loR; lo += st) {
      const x = Math.round(pxOfLL(g, latC, lo)[0]) + 0.5;
      X.moveTo(x, y0);
      X.lineTo(x, y0 + h);
      lons.push([lo, x]);
    }
    X.stroke();
    const lf = FT(s * 0.95);
    for (const [la, y] of lats) if (y > y0 + s * 1.5) T(dm(la, 'N', 'S'), x0 + s * 0.4, y - s * 0.25, lf, A('w', 0.7));
    let nx = -1e9;
    for (const [lo, x] of lons) {
      const t = dm(lo, 'E', 'W'),
        tw = MW(t, lf);
      if (x < nx || x + tw > x0 + w - s * 0.5) continue;
      T(t, x + s * 0.3, y0 + h - s * 0.4, lf, A('w', 0.7), 'left', 'bottom');
      nx = x + tw + s * 1.2;
    }
    // scale bar, top right
    const kb = 20 / kmpx(g),
      sx = x0 + w - s * 1 - kb,
      sy = y0 + s * 1.8;
    FR(sx, sy, kb / 2, s * 0.4, A('w', 0.85));
    SR(sx + kb / 2, sy, kb / 2, s * 0.4, A('w', 0.85), 1);
    T('0', sx, sy - s * 0.3, FT(s * 0.9), A('w', 0.8), 'center', 'bottom');
    T('20km', sx + kb, sy - s * 0.3, FT(s * 0.9), A('w', 0.8), 'center', 'bottom');
    X.restore();
  }
  // readout panel frame and labels
  function readStatic(g) {
    const { s, Rp } = g,
      bh = bar(Rp, 'TRACK DATA', '観測値', g);
    const L1 = rows(g, bh);
    for (const r of L1) {
      const ew = MW(r.en, FB(r.f, 800)) * 0.9 + s * 0.6,
        vw = MW(r.tpl, FT(r.f * 1.05)) + s * 0.8;
      T(r.en, r.x, r.y, FB(r.f, 800), A('a', 0.95), 'left', 'middle', 0.9);
      if (ew + MW(r.jp, FM(r.f * 0.85)) < r.w - vw)
        TS(r.jp, r.x + ew, r.y, FM(r.f * 0.85), A('a', 0.7), 0.3, 'left', 'middle');
      X.strokeStyle = A('a', 0.3);
      X.lineWidth = 1;
      L(r.x, r.y + r.f * 0.85, r.x + r.w, r.y + r.f * 0.85);
    }
    const tb = timerBox(g, bh);
    T('T-IMPACT', tb.x, tb.y - tb.f * 0.2, FB(tb.f, 900), A('r'), 'left', 'bottom', 0.9);
    TS('落下まで', tb.x + tb.w, tb.y - tb.f * 0.2, FM(tb.f * 0.9), A('r', 0.85), 0.3, 'right', 'bottom');
  }
  // label, Japanese label, the widest value (the Japanese label is left out where it would meet the value)
  const RL = [
    ['ALT', '高度', '1,999.9 km'],
    ['VEL', '速度', '9.999 km/s'],
    ['ERROR RADIUS', '誤差半径', '±99.99 km'],
    ['OBS', '観測数', '000'],
    ['SOLUTION', '軌道解', '00 / 00'],
  ];
  // the readout rows: left part of the panel (or the top, when the panel is narrow)
  function rows(g, bh) {
    const { s, Rp } = g,
      side = Rp.w > Rp.h * 1.25,
      x = Rp.x + s * 0.9,
      w = side ? Rp.w * 0.5 - s * 1.6 : Rp.w - s * 1.8,
      y0 = Rp.y + bh + s * 0.6,
      hh = side ? Rp.h - bh - s * 1.2 : (Rp.h - bh) * 0.56,
      rh = hh / RL.length,
      f = Math.min(rh * 0.5, s * 1.6, w / 11);
    return RL.map((r, i) => ({ en: r[0], jp: r[1], tpl: r[2], x, y: y0 + rh * (i + 0.5), w, f }));
  }
  function timerBox(g, bh) {
    const { s, Rp } = g,
      side = Rp.w > Rp.h * 1.25,
      x = side ? Rp.x + Rp.w * 0.5 + s * 0.4 : Rp.x + s * 0.9,
      w = side ? Rp.w * 0.5 - s * 1.3 : Rp.w - s * 1.8,
      yt = side ? Rp.y + bh : Rp.y + bh + (Rp.h - bh) * 0.56,
      ht = side ? Rp.h - bh : (Rp.h - bh) * 0.44,
      f = Math.min(s * 1.5, ht * 0.2),
      dh = Math.min(ht - f * 2.6, w / 4.6);
    return { x, y: yt + (ht - dh) / 2 + f * 0.6, w, h: dh, f };
  }

  /* ---------- per frame ---------- */
  return flickered({
    dur: DUR,
    draw(lt) {
      const g = geo(),
        { s, Lp, Mp } = g;
      X.drawImage(layer(g), 0, 0, W, H);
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

      /* --- the limb plot --- */
      const bh = s * 2.3;
      X.save();
      X.beginPath();
      X.rect(Lp.x + 1, Lp.y + bh, Lp.w - 2, Lp.h - bh - 1);
      X.clip();
      // satellites on their orbits, stepped on twos
      const q2 = quant(lt, 12);
      for (const o of orbs) {
        const sv = ((((o.ph + q2 * o.v) % 2.6) + 2.6) % 2.6) - 1.3,
          [x, y] = LP(g, sv, o.alt),
          r = s * 0.45;
        X.fillStyle = A('g');
        X.beginPath();
        X.moveTo(x, y - r);
        X.lineTo(x + r, y);
        X.lineTo(x, y + r);
        X.lineTo(x - r, y);
        X.closePath();
        X.fill();
      }
      if (so) {
        // projected descent: from the last fix to the predicted impact, with the 99 % cone
        const uc = last.u,
          sp = sI + so.ea,
          spread = 0.13 * so.sz,
          [cx0, cy0] = LP(g, sAt(uc), altAt(uc)),
          curve = (s1, dash, col, lw) => {
            X.setLineDash(dash);
            X.strokeStyle = col;
            X.lineWidth = lw;
            X.beginPath();
            X.moveTo(cx0, cy0);
            for (let i = 1; i <= 40; i++) {
              const v = i / 40,
                u = uc + (1 - uc) * v,
                sv = sAt(uc) + (s1 - sAt(uc)) * v;
              X.lineTo(...LP(g, sv, altAt(u)));
            }
            X.stroke();
            X.setLineDash([]);
          };
        curve(sp - spread, [s * 0.3, s * 0.5], A('b', 0.45), 1);
        curve(sp + spread, [s * 0.3, s * 0.5], A('b', 0.45), 1);
        curve(sp, fixed ? [] : [s * 0.9, s * 0.5], A(fixed ? 'r' : 'b'), Math.max(1.5, s * 0.22));
        // the impact zone on the limb: a thick arc with end ticks
        const t0 = (sp - spread) * TH_MAX,
          t1 = (sp + spread) * TH_MAX;
        X.strokeStyle = A('r');
        X.lineWidth = Math.max(3, s * 0.55);
        X.beginPath();
        X.arc(g.ex, g.ey, g.Re, -Math.PI / 2 + Math.min(t0, t1), -Math.PI / 2 + Math.max(t0, t1));
        X.stroke();
        X.lineWidth = Math.max(1.5, s * 0.2);
        for (const sv of [sp - spread, sp + spread]) {
          const [ax, ay] = LP(g, sv, -40),
            [bx, by] = LP(g, sv, 90);
          L(ax, ay, bx, by);
        }
        // the predicted impact point: a downward triangle on the limb
        const [px, py] = LP(g, sp, 0),
          tr = s * 0.9;
        if (!fresh || flip(lt, 24)) {
          X.fillStyle = A('r');
          X.beginPath();
          X.moveTo(px, py);
          X.lineTo(px - tr * 0.7, py - tr * 1.3);
          X.lineTo(px + tr * 0.7, py - tr * 1.3);
          X.closePath();
          X.fill();
        }
        const lon = llOf(g, ...ctr(g, so))[1];
        T(
          `${fixed ? 'IMPACT' : 'PRED'} ${dm(lon, 'E', 'W')}`,
          px,
          py - tr * 1.7,
          FB(s * 1.15, 800),
          A(fixed ? 'r' : 'b'),
          'center',
          'bottom',
          0.9
        );
      }
      // the radar fixes, joined, newest bracketed
      if (n) {
        const pts = [];
        for (let i = 0; i < n; i++) pts.push(LP(g, sAt(obs[i].u) + obs[i].ds, altAt(obs[i].u) + obs[i].da));
        X.strokeStyle = A('r', 0.55);
        X.lineWidth = Math.max(1, s * 0.12);
        X.beginPath();
        pts.forEach((p, i) => (i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1])));
        X.stroke();
        const ps = Math.max(2.5, s * 0.42);
        X.fillStyle = A('r');
        X.beginPath();
        for (const [x, y] of pts) X.rect(x - ps / 2, y - ps / 2, ps, ps);
        X.fill();
        const [nx, ny] = pts[n - 1];
        if (flip(lt, 12)) brackets(nx - ps * 2.2, ny - ps * 2.2, ps * 4.4, ps * 4.4, ps * 1.1, A('w'), Math.max(1.5, s * 0.15));
        // the target's tag follows the newest fix: ahead of it and above, unless that runs into the elements box
        // or out of the panel, then below, then behind
        const fs = s * 1.05,
          lines = [
            [tg[1], 1],
            [`ALT ${fmt(altAt(last.u) + last.da, 0)}km`, 0.85],
          ],
          bw = Math.max(...lines.map(l => MW(l[0], FC(fs * l[1], 700)))) + fs * 1.1,
          bhh = fs * 1.85 * 1.18 + fs * 0.55,
          eb = elBox(g),
          hit = (x, y) =>
            x < Lp.x + 2 ||
            x + bw > Lp.x + Lp.w - 2 ||
            y < Lp.y + bh + 2 ||
            y + bhh > Lp.y + Lp.h - 2 ||
            (eb && x < eb.x + eb.w && x + bw > eb.x && y < eb.y + eb.h && y + bhh > eb.y);
        let pick0 = null;
        for (const [sd, up] of [
          [dir, true],
          [dir, false],
          [-dir, true],
          [-dir, false],
        ]) {
          const ax = nx + sd * s * 3,
            ay = up ? ny - s * 4 : ny + s * 4,
            bx = sd > 0 ? ax : ax - bw,
            by = up ? ay - bhh : ay;
          if (!hit(bx, by)) {
            pick0 = { sd, up, ax, ay, bx, by };
            break;
          }
        }
        if (pick0) {
          const { sd, up, ax, ay, bx, by } = pick0;
          X.strokeStyle = A('r', 0.8);
          X.lineWidth = 1;
          L(nx + sd * ps * 2.2, ny + (up ? -1 : 1) * ps * 2.2, ax, ay);
          mbox(lines, bx, by, fs, 'r', 'left');
        }
      } else if (flip(lt, 4))
        T('ACQUIRING', Lp.x + Lp.w / 2, Lp.y + Lp.h * 0.35, FB(s * 2.4, 900), A('r'), 'center', 'middle', 0.9);
      // the radar site on the limb and its sightline to the newest fix
      const [rx, ry] = LP(g, sR, 0),
        [rx2, ry2] = LP(g, sR, 70),
        rd = s * 0.8;
      X.fillStyle = A('g');
      X.beginPath();
      X.arc(rx2, ry2, rd, Math.PI * 0.15, Math.PI * 1.15, true);
      X.closePath();
      X.fill();
      X.strokeStyle = A('g');
      X.lineWidth = Math.max(1.5, s * 0.18);
      L(rx, ry, rx2, ry2);
      T(radar, rx2 + rd * 1.6, ry2 - rd * 0.6, FB(s * 1.05, 800), A('g'), 'left', 'bottom', 0.9);
      if (n) {
        const p = LP(g, sAt(last.u) + last.ds, altAt(last.u) + last.da),
          km = (Math.hypot(p[0] - rx2, p[1] - ry2) * 6378) / g.Re;
        X.setLineDash([s * 0.25, s * 0.35]);
        X.strokeStyle = A('g', 0.75);
        X.lineWidth = 1;
        L(rx2, ry2, p[0], p[1]);
        X.setLineDash([]);
        T(`R ${fmt(km, 0)}km`, (rx2 + p[0]) / 2 + s * 0.5, (ry2 + p[1]) / 2, FT(s * 0.95), A('g', 0.9), 'left', 'middle');
      }
      X.restore();
      const eb = elBox(g);
      if (eb) {
        const v = ks >= 0 ? elems(ks) : null;
        EL.forEach((_, i) => {
          const y = eb.y + eb.rh * (i + 1.55),
            f = FT(eb.f),
            t = v ? v[i] : '---.---',
            hot = fresh && flip(lt, 24);
          if (hot) FR(eb.x + eb.w - eb.f * 0.4 - MW(t, f) - s * 0.3, y - eb.rh * 0.4, MW(t, f) + s * 0.4, eb.rh * 0.8, A('a'));
          T(t, eb.x + eb.w - eb.f * 0.5, y, f, hot ? '#000' : A(i === 5 && v ? 'r' : 'w'), 'right', 'middle');
        });
      }

      /* --- the impact map --- */
      const { mx0, my0, mw, mh, nm, Ix, Iy } = mapG(g);
      X.save();
      X.beginPath();
      X.rect(mx0, my0, mw, mh);
      X.clip();
      // ground track through the impact point
      X.strokeStyle = A('r', 0.4);
      X.lineWidth = 1;
      X.setLineDash([s * 0.8, s * 0.5]);
      L(Ix - Math.cos(phi) * nm * 2, Iy - Math.sin(phi) * nm * 2, Ix + Math.cos(phi) * nm * 2, Iy + Math.sin(phi) * nm * 2);
      X.setLineDash([]);
      if (!so) {
        if (flip(lt, 3))
          T('INSUFFICIENT DATA', mx0 + mw / 2, my0 + mh / 2, FB(s * 1.8, 900), A('b'), 'center', 'middle', 0.9);
        T('解析中', mx0 + mw / 2, my0 + mh / 2 + s * 2.2, FM(s * 1.4), A('b', 0.8), 'center', 'middle');
      } else {
        // the previous solution, dotted
        if (ks > 0) {
          const pv = sols[ks - 1],
            [px, py] = ctr(g, pv),
            a = a99(g, pv);
          X.setLineDash([2, s * 0.45]);
          X.strokeStyle = A('a', 0.55);
          X.lineWidth = Math.max(1, s * 0.14);
          X.beginPath();
          X.ellipse(px, py, a, a * ecc, phi + pv.rot, 0, TAU);
          X.stroke();
          X.setLineDash([]);
        }
        const [cx, cy] = ctr(g, so),
          a = a99(g, so),
          rot = phi + so.rot,
          el = (k, fill, stroke, lw) => {
            X.beginPath();
            X.ellipse(cx, cy, (a * k) / P99, ((a * k) / P99) * ecc, rot, 0, TAU);
            if (fill) {
              X.fillStyle = fill;
              X.fill();
            }
            if (stroke) {
              X.strokeStyle = stroke;
              X.lineWidth = lw;
              X.stroke();
            }
          };
        const lw = Math.max(1.5, s * 0.2),
          inv = fresh && !flip(lt, 24);
        el(P99, inv ? A('b', 0.35) : A('b', 0.08), A('b'), lw);
        el(P90, inv ? A('a', 0.45) : A('a', 0.12), A('a'), lw);
        el(P50, inv ? A('w', 0.8) : A('r', 0.55), A('r'), lw);
        // percentage tags along the semi-minor axis
        const nx = -Math.sin(rot),
          ny = Math.cos(rot),
          tf = FT(s * 0.95);
        for (const [k, lab, col] of [
          [P99, '99%', 'b'],
          [P90, '90%', 'a'],
          [P50, '50%', 'r'],
        ]) {
          const d = ((a * k) / P99) * ecc + s * 0.2;
          if (d < s * 0.9 && k !== P99) continue;
          T(lab, cx + nx * d, cy + ny * d, tf, A(col), 'center', ny > 0 ? 'top' : 'bottom');
        }
        if (!fixed) {
          // centre cross of the current solution
          const c = s * 0.8;
          X.strokeStyle = A('w');
          X.lineWidth = 1;
          L(cx - c, cy, cx + c, cy);
          L(cx, cy - c, cx, cy + c);
        }
      }
      if (fixed) {
        // the refined impact point: crosshair with a gap and a ring, then the callout
        const [cx, cy] = ctr(g, sols[NSOL - 1]),
          r = s * 1.5,
          on = lt - T_FIX > 6 / 24 || flip(lt - T_FIX, 24);
        X.strokeStyle = A('w');
        X.lineWidth = Math.max(1.5, s * 0.18);
        L(mx0, cy, cx - r * 1.6, cy);
        L(cx + r * 1.6, cy, mx0 + mw, cy);
        L(cx, my0, cx, cy - r * 1.6);
        L(cx, cy + r * 1.6, cx, my0 + mh);
        X.beginPath();
        X.arc(cx, cy, r, 0, TAU);
        X.stroke();
        if (on) {
          const [la, lo] = llOf(g, cx, cy),
            right = cx < mx0 + mw * 0.55,
            bx = right ? cx + r * 2.2 : cx - r * 2.2,
            by = cy - s * 7.6 > my0 + s ? cy - s * 7.6 : cy + r * 1.8;
          X.strokeStyle = A('r');
          X.lineWidth = Math.max(1.5, s * 0.16);
          L(cx + (right ? r : -r) * 0.72, cy - r * 0.72, bx, by + s * 2);
          mbox(
            [
              ['落下予測地点', 1.2],
              ['IMPACT POINT', 1],
              [`${dms(la, 'N', 'S')} ${dms(lo, 'E', 'W')}`, 0.75],
              [`CEP ${fmt(a99(g, sols[NSOL - 1]) * kmpx(g) * 1000 * (P50 / P99), 0)} m`, 0.75],
            ],
            bx,
            by,
            s * 1.3,
            'r',
            right ? 'left' : 'right'
          );
        }
      }
      X.restore();

      /* --- readouts --- */
      const L1 = rows(g, bh),
        alt = last ? altAt(last.u) + last.da : alt0 + 60,
        vel = v0 + (last ? 0.85 * last.u ** 2 + last.ds * 8 : 0),
        err = so ? ((a99(g, so) * P90) / P99) * kmpx(g) : null,
        val = [
          `${fmt(alt, 1)} km`,
          `${vel.toFixed(3)} km/s`,
          err == null ? '---.-' : `±${err.toFixed(2)} km`,
          pad(n, 3),
          ks < 0 ? 'NONE' : fixed ? 'FIXED' : `${pad(ks + 1, 2)} / ${pad(NSOL, 2)}`,
        ];
      L1.forEach((r, i) => {
        const hot = (i === 2 || i === 4) && fresh && flip(lt, 24),
          f = FT(r.f * 1.05);
        if (hot) FR(r.x + r.w - MW(val[i], f) - s * 0.5, r.y - r.f * 0.62, MW(val[i], f) + s * 0.6, r.f * 1.24, A('a'));
        T(val[i], r.x + r.w - s * 0.2, r.y, f, hot ? '#000' : A(i === 4 && fixed ? 'r' : 'w'), 'right', 'middle');
      });
      const tb = timerBox(g, bh),
        rem = Math.max(0, T0 - quant(lt, 24)),
        mm = Math.floor(rem / 60),
        ss = Math.floor(rem % 60),
        ff = Math.floor((rem % 1) * 100),
        str = `${pad(mm)}:${pad(ss)}:${pad(ff)}`,
        dw = seven(str, -9999, -9999, tb.h, '#000', '#000'),
        dh = Math.min(tb.h, (tb.h * tb.w) / Math.max(1, dw));
      seven(str, tb.x, tb.y + (tb.h - dh), dh, A('r'), A('r', 0.08));

      // header: the status chip, top right
      const st = fixed ? 'SOLUTION FIXED' : ks >= 0 ? 'COMPUTING ORBIT' : 'TRACKING',
        cf = s * 1.5;
      if (!fresh || flip(lt, 24)) lbox(st, W - g.m, g.m + g.hh * 0.14, cf, fixed ? 'r' : 'a', fixed || flip(lt, 2), 'right');
      // footer: the fit's numbers
      const rs = so ? (0.9 * 0.55 ** ks + 0.02 * hash(n)).toFixed(4) : '-.----';
      T(
        `MAGI ORBIT DETERMINATION // BATCH LEAST SQUARES // OBS ${pad(n, 3)} // RESIDUAL ${rs} // EPOCH ${pad(
          Math.floor(lt * 24),
          4
        )}`,
        g.m,
        g.bot + s * 0.85,
        FT(s * 0.95),
        A('a', 0.75),
        'left',
        'bottom'
      );
    },
  });
});

/* ---------- helpers ---------- */
const deg360 = v => ((v % 360) + 360) % 360;
function hexRGB(h) {
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
}
// 1,234.5
function fmt(v, d) {
  const s = Math.abs(v).toFixed(d),
    [a, b] = s.split('.');
  return (v < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '');
}
// 35°20'N
function dm(v, p, n) {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.round((a - d) * 60);
  return m === 60 ? `${d + 1}°00'${v >= 0 ? p : n}` : `${d}°${pad(m)}'${v >= 0 ? p : n}`;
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
