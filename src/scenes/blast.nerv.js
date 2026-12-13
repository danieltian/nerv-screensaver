import { X } from '../core/canvas.js';
import {
  TAU,
  chance,
  clamp,
  fbm,
  flip,
  hash,
  lerp,
  mkOnce,
  n1,
  n2,
  pad,
  pick,
  quant,
  ri,
  rr,
  strobe,
} from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox, seven } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Blast radius, NERV version: the topographic map (v2 / 27397, 26375): the ground round ground zero as thin red
   line work (contours, a river, roads, the towns' blocks and the city round ground zero) with one green boxed
   label, and beside it the estimated yield as a giant number.
   - the ground-zero marker drops in; the yield rolls and settles on a first estimate (PRELIMINARY); the damage
     rings step out one after another on twos (TOTAL a solid red disc, SEVERE, MODERATE, LIGHT, then the dashed
     thermal radius), each named with its radius as it lands, and the evacuation zone's hatching comes in a quadrant
     at a time;
   - the yield is revised upward: the number goes red and pushes every ring out in four hard steps, the first
     estimate's rings left as thin dashed ghosts (REVISED);
   - a shock front sweeps out from ground zero on twos, again and again, its radius, arrival and Mach under the
     countdown; 総員退避 / EVACUATE takes the status box as a red slab, swapping solid ↔ outline (8 frames / 4);
   - the status stamps each new state in with hard flashes; the countdown to detonation never reaches zero.
   Same data, timing and sounds as the original (blast.js); its zone table and cel relief go. */
const DUR = 13,
  T_GZ = 0.35, // ground zero marker drops in
  T_Y = 0.7, // yield readout starts rolling
  T_R0 = 1.2, // first ring
  RING_DT = 0.6, // between rings
  GROW = 0.5, // a ring's growth, on twos
  T_REV = 6.2, // yield revised
  REV_STEP = 3 / 24, // the revision pushes the rings out in four steps, 3 anime frames apart
  T_SHOCK = 7, // shock-front sweeps start
  SWEEP = 1.9,
  SWEEP_GAP = 0.7,
  T_EVAC = 7.4; // EVACUATE takes the status box

// the zones: name, Japanese, overpressure, radius coefficient (km per Mt^⅓), colour key
const ZONES = [
  ['TOTAL', '全壊', '140 kPa', 0.95, 'r'],
  ['SEVERE', '大破', '70 kPa', 1.6, 'a'],
  ['MODERATE', '中破', '35 kPa', 2.45, 'a'],
  ['LIGHT', '小破', '7 kPa', 4.3, 'b'],
];
const WEAPONS = [
  ['N²爆雷', 'N² MINE'],
  ['N²爆弾', 'N² BOMB'],
  ['N²弾頭', 'N² WARHEAD'],
  ['N²地雷', 'N² GROUND MINE'],
];
// the stages the stamp shows: Japanese, English, from, colour
const STAGES = [
  ['待機', 'STANDBY', 0, 'a'],
  ['計算中', 'COMPUTING', T_R0, 'b'],
  ['再計算', 'ESTIMATE REVISED', T_REV, 'r'],
  ['避難命令', 'EVACUATION ORDER', T_EVAC, 'r'],
];
// seconds for the shock to reach r km: fast at first, slowing to the speed of sound
const arrival = r => Math.max(0, r / 0.34 - 6 * Math.log(1 + r / 2));

EVN('blast', { tv: 1.2, eoe: 1.4, rb: 1 }, 'battle', () => {
  // the original's setup, draw for draw (the version slider replays the same random state into either make())
  const once = mkOnce(),
    Yf = rr(14, 60), // the revised (final) yield, Mt
    Y1 = Yf * rr(0.5, 0.72), // first estimate
    wp = pick(WEAPONS),
    hob = ri(9, 26) * 100, // height of burst, m
    gzx = rr(0.42, 0.58), // ground zero in the map panel
    gzy = rr(0.45, 0.6),
    sd = rr(0, 90),
    a0 = rr(0, TAU), // the angle the ring labels start at
    T0 = rr(95, 420), // seconds to detonation at the start of the showing
    sector = `${String.fromCharCode(65 + ri(0, 7))}-${pad(ri(2, 31))}`,
    gzRef = [ri(10, 89), ri(10, 89)],
    // roads and the river: random walks across the map (normalised coordinates), made once
    walk = (y0, wob, ang) => {
      const p = [];
      let x = -0.1,
        y = y0;
      const ph = rr(0, 50);
      for (let i = 0; i <= 60; i++) {
        p.push([x, y]);
        x += 1.2 / 60;
        y += n1(ph + i * 0.11) * wob + Math.tan(ang) * (1.2 / 60);
      }
      return p;
    },
    river = { pts: walk(rr(0.15, 0.85), 0.022, rr(-0.35, 0.35)), vert: chance(0.5) },
    roads = Array.from({ length: ri(2, 3) }, () => ({
      pts: walk(rr(0.1, 0.9), 0.012, rr(-0.5, 0.5)),
      vert: chance(0.5),
    })),
    towns = Array.from({ length: ri(3, 5) }, (_, i) => ({
      x: rr(0.12, 0.88),
      y: rr(0.15, 0.85),
      n: ri(9, 22),
      name: String.fromCharCode(65 + i),
      seed: rr(0, 99),
    })),
    cache = {};
  const rad = (k, Y) => ZONES[k][3] * Math.cbrt(Y),
    thermal = Y => 2.9 * Y ** 0.4,
    evac = Y => rad(3, Y) * 1.3,
    fireball = Y => 0.62 * Y ** 0.4,
    // zone row k's radius (0..3 zones, 4 thermal, 5 evacuation)
    zr = (k, Y) => (k < 4 ? rad(k, Y) : k === 4 ? thermal(Y) : evac(Y));

  /* ---------- the ground, as line work in the map's unit square (made once) ---------- */
  // contours of an invented relief: marching squares over a grid
  const NG = 64,
    LEV = Array.from({ length: 12 }, (_, i) => 0.1 + i * 0.072),
    hgt = (u, v) => fbm(u * 2.4 + sd, v * 2.4 - sd) * 0.65 + (1 - Math.abs(n2(u * 4.6 + sd * 2, v * 4.6 + 7))) * 0.4,
    F = new Float32Array((NG + 1) * (NG + 1)),
    segs = [];
  let lo = 1e9,
    hi = -1e9;
  for (let j = 0; j <= NG; j++)
    for (let i = 0; i <= NG; i++) {
      const v = hgt(i / NG, j / NG);
      F[j * (NG + 1) + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  for (let n = 0; n < F.length; n++) F[n] = (F[n] - lo) / (hi - lo || 1);
  for (const lv of LEV)
    for (let j = 0; j < NG; j++)
      for (let i = 0; i < NG; i++) {
        const c = [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j + 1],
          ],
          v = c.map(([a, b]) => F[b * (NG + 1) + a]),
          hit = [];
        // where the level crosses each of the cell's four edges
        for (let e = 0; e < 4; e++) {
          const a = v[e],
            b = v[(e + 1) % 4];
          if (a < lv !== b < lv) {
            const f = (lv - a) / (b - a),
              [x0, y0] = c[e],
              [x1, y1] = c[(e + 1) % 4];
            hit.push([(x0 + (x1 - x0) * f) / NG, (y0 + (y1 - y0) * f) / NG]);
          }
        }
        if (hit.length >= 2) segs.push(...hit[0], ...hit[1]);
        if (hit.length === 4) segs.push(...hit[2], ...hit[3]);
      }
  // the towns' blocks, and the city round ground zero: small squares on a street grid
  const blocks = [];
  towns.forEach((t, k) => {
    const nc = Math.ceil(Math.sqrt(t.n));
    for (let b = 0; b < t.n; b++)
      if (hash(t.seed + b * 1.7) > 0.18)
        blocks.push([t.x + ((b % nc) - nc / 2) * 0.016, t.y + (Math.floor(b / nc) - nc / 2) * 0.016, 0.011]);
  });
  for (let a = -7; a <= 7; a++)
    for (let b = -7; b <= 7; b++) {
      const d = Math.hypot(a, b) / 7.5 + (hash(a * 7.3 + b * 3.1 + sd) - 0.5) * 0.35;
      if (d < 1 && (a || b)) blocks.push([gzx + a * 0.019, gzy + b * 0.019, d < 0.5 ? 0.014 : 0.011]);
    }
  // the paths, in stage units, made again only when the map moves
  let gp = null,
    gk = '';
  function ground(mx, my, mw, mh) {
    const k = [mx, my, mw, mh].join('|');
    if (k === gk) return gp;
    gk = k;
    const P = (u, v) => [mx + u * mw, my + v * mh],
      wk = w => (w.vert ? w.pts.map(([x, y]) => [y, x]) : w.pts),
      cont = new Path2D(),
      city = new Path2D(),
      road = new Path2D(),
      riv = new Path2D();
    for (let n = 0; n < segs.length; n += 4) {
      cont.moveTo(...P(segs[n], segs[n + 1]));
      cont.lineTo(...P(segs[n + 2], segs[n + 3]));
    }
    for (const [u, v, s] of blocks) {
      const [x, y] = P(u, v);
      city.rect(x - (s * mw) / 2, y - (s * mw) / 2, s * mw, s * mw);
    }
    for (const r of roads) wk(r).forEach((p, i) => (i ? road.lineTo(...P(...p)) : road.moveTo(...P(...p))));
    wk(river).forEach((p, i) => (i ? riv.lineTo(...P(...p)) : riv.moveTo(...P(...p))));
    return (gp = { cont, city, road, riv });
  }

  /* ---------- layout: the map down the right, the yield and the readouts on the left (stacked on a tall screen) */
  function geo(w, h, port) {
    let mx, my, mw, mh;
    if (!port) {
      mx = Math.max(520, w * 0.36);
      my = 28;
      mw = w - 28 - mx;
      mh = h - 56;
    } else {
      mx = 28;
      my = 470;
      mw = w - 56;
      mh = clamp(h - 900, 380, 1100);
    }
    const gx = mx + mw * gzx,
      gy = my + mh * gzy,
      kpx = (Math.min(mw, mh) * 0.46) / evac(Yf);
    return { port, mx, my, mw, mh, gx, gy, kpx };
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('gz', lt >= T_GZ, () => sfx('lock'));
      once('rev', lt >= T_REV, () => sfx('relay'));
      once('ev', lt >= T_EVAC, () => sfx('klaxon'));
      if (lt >= T_Y && lt < T_R0) chatS('chatter');
      for (let k = 0; k < 6; k++) once('r' + k, lt >= T_R0 + k * RING_DT + GROW, () => sfx('blip', 1500 + k * 220));
      if (lt >= T_EVAC + 0.5) once('tk' + Math.floor(lt), true, () => chatS('tick'));

      const { w, h, port } = stage(),
        g = geo(w, h, port),
        { mx, my, mw, mh, gx, gy, kpx } = g;
      // the yield as known now: rolling digits, the first estimate, then the revision in four hard steps
      const rev = lt >= T_REV,
        st = rev ? Math.min(4, Math.floor((lt - T_REV) / REV_STEP) + 1) : 0,
        at = fn => (rev ? lerp(fn(Y1), fn(Yf), st / 4) : fn(Y1)),
        Y = at(y => y),
        stepping = rev && st < 4,
        rolling = lt >= T_Y && lt < T_R0 - 0.1,
        af = Math.floor(lt * 24),
        ringT = k => T_R0 + k * RING_DT, // when ring k (0..3 zones, 4 thermal, 5 evacuation) starts
        grown = (k, R) => {
          const t = lt - ringT(k);
          if (t < 0) return 0;
          const p = Math.min(1, quant(t, 12) / GROW);
          return R * (1 - (1 - p) ** 2);
        },
        rpx = k => grown(k, at(y => zr(k, y)) * kpx);

      /* --- the map --- */
      X.save();
      X.beginPath();
      X.rect(mx, my, mw, mh);
      X.clip();
      const gd = ground(mx, my, mw, mh);
      pen(A('r', 0.6), 1.2);
      X.stroke(gd.cont);
      pen(A('r', 0.85), 1.5);
      X.stroke(gd.city);
      pen(A('r', 0.7), 2.5);
      X.stroke(gd.road);
      pen(A('r'), 14);
      X.stroke(gd.riv);
      pen('#000', 10);
      X.stroke(gd.riv);
      // the evacuation zone: radial hatching between LIGHT and the evacuation line, a quadrant at a time
      const tE = ringT(5);
      if (lt >= tE) {
        const nq = Math.min(4, Math.floor((lt - tE) * 12) + 1),
          r0 = at(y => rad(3, y)) * kpx,
          r1 = at(evac) * kpx;
        pen(A('b', 0.55), 2);
        X.beginPath();
        for (let i = 0; i < nq * 18; i++) {
          const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 36);
          X.moveTo(gx + Math.cos(a) * r0, gy + Math.sin(a) * r0);
          X.lineTo(gx + Math.cos(a) * r1, gy + Math.sin(a) * r1);
        }
        X.stroke();
        pen(A('b'), 2.5, [12, 6]);
        X.beginPath();
        X.arc(gx, gy, r1, -Math.PI / 2, -Math.PI / 2 + (nq * Math.PI) / 2);
        X.stroke();
        X.setLineDash([]);
      }
      // the first estimate's rings, thin dashed ghosts once the revision has pushed them out
      if (rev) {
        pen(A('w', 0.5), 1, [5, 6]);
        X.beginPath();
        for (let k = 0; k < 4; k++) {
          const r = rad(k, Y1) * kpx;
          X.moveTo(gx + r, gy);
          X.arc(gx, gy, r, 0, TAU);
        }
        X.stroke();
        X.setLineDash([]);
      }
      // the thermal radius, dashed
      const rT = rpx(4);
      if (rT > 0) {
        pen(A('w'), 2, [8, 7]);
        X.beginPath();
        X.arc(gx, gy, rT, 0, TAU);
        X.stroke();
        X.setLineDash([]);
      }
      // the damage rings, outermost first; TOTAL a solid disc
      for (let k = 3; k >= 0; k--) {
        const r = rpx(k);
        if (r <= 0) continue;
        X.beginPath();
        X.arc(gx, gy, r, 0, TAU);
        if (k === 0) {
          X.fillStyle = A('r');
          X.fill();
        } else {
          pen(A(ZONES[k][4]), k === 1 ? 5 : 3.5);
          X.stroke();
        }
      }
      // the shock front: a thick ring sweeping out on twos, again and again
      let front = null;
      if (lt >= T_SHOCK) {
        const c = (lt - T_SHOCK) % (SWEEP + SWEEP_GAP),
          p = quant(c, 12) / SWEEP;
        if (p <= 1) {
          front = evac(Yf) * Math.pow(p, 0.75);
          pen(A('w'), 5);
          X.beginPath();
          X.arc(gx, gy, front * kpx, 0, TAU);
          X.stroke();
        }
      }
      // ground zero: the crosshair across the map, the marker
      if (lt >= T_GZ) {
        pen(A('r', 0.7), 1);
        L(mx, gy, mx + mw, gy);
        L(gx, my, gx, my + mh);
        if (lt - T_GZ > 0.5 || flip(lt - T_GZ, 12)) {
          const r = 13;
          X.fillStyle = A('w');
          X.beginPath();
          X.moveTo(gx, gy - r);
          X.lineTo(gx + r, gy);
          X.lineTo(gx, gy + r);
          X.lineTo(gx - r, gy);
          X.closePath();
          X.fill();
          T(`爆心 GZ ${pad(gzRef[0])}${pad(gzRef[1])}`, gx + 18, gy - 16, FC(17, 700), A('w'));
        }
      }
      // the rings' names, each at its own angle, once landed
      const LB = [...ZONES.map((z, k) => [k, z[0], z[4]]), [4, 'THERMAL', 'w'], [5, 'EVAC', 'b']];
      LB.forEach(([k, nm, col], i) => {
        if (lt < ringT(k) + GROW) return;
        const a = a0 + (i * TAU) / 6,
          r = rpx(k),
          lab = `${nm} ${(r / kpx).toFixed(1)} km`,
          px = gx + Math.cos(a) * r,
          py = gy + Math.sin(a) * r,
          right = Math.cos(a) >= 0,
          fresh = lt < ringT(k) + GROW + 4 / 24,
          f = FB(17, 900),
          tw = MW(lab, f) * 0.9;
        FR(px - 5, py - 5, 10, 10, A(col));
        if (!fresh || flip(lt, 24)) {
          const tx = right ? clamp(px + 10, mx + 4, mx + mw - tw - 4) : clamp(px - 10, mx + tw + 4, mx + mw - 4),
            ty = clamp(py - 12, my + 14, my + mh - 6);
          FR(right ? tx - 3 : tx - tw - 3, ty - 12, tw + 6, 22, '#000');
          T(lab, tx, ty, f, A(stepping ? 'r' : col), right ? 'left' : 'right', 'middle', 0.9);
        }
      });
      X.restore();
      pen(A('r'), 2);
      X.strokeRect(mx, my, mw, mh);
      // the one boxed label, as TOKYO-3 TOPOGRAPHICAL MAP
      mbox(
        [
          ['被害予測', 1.25],
          ['DAMAGE ESTIMATE MAP', 0.62],
        ],
        mx + mw - 24,
        my + mh - 120,
        34,
        'g',
        'right'
      );

      /* --- the yield, the status, the countdown, the shock front --- */
      const k = lt >= T_EVAC ? 3 : rev ? 2 : lt >= T_R0 ? 1 : 0,
        [sj, se, s0, sk] = STAGES[k],
        sOn =
          k === 3 ? strobe(lt - s0, 24, [4, 4, 4, 4, 4], true) : k > 0 && strobe(lt - s0, 24, [4, 4, 4, 4, 4], false),
        lx = port ? 50 : 44,
        cw = port ? w - 100 : mx - lx - 40,
        ty = port ? 50 : 36,
        yy = port ? 160 : 168,
        ny = port ? 340 : 390;
      cap(wp[1] + '  BLAST RADIUS', `${wp[0]}   SECTOR ${sector}   HOB ${hob} m`, lx, ty, port ? 30 : 28);
      T('ESTIMATED YIELD', lx, yy, FC(22, 700), A('a'));
      const ys = lt < T_Y ? '---.-' : rolling ? (hash(af * 1.37) * 90 + 5).toFixed(1) : Y.toFixed(1),
        yh = Math.min(
          port ? 170 : 190,
          fit('88.8', z => FB(z / 0.72, 900), cw * 0.72, 999, 0.62)
        ),
        ycol = A(stepping ? 'r' : 'b');
      if (lt >= T_Y || flip(lt, 4)) {
        // a settled number is a cached picture; rolling and stepping ones change every few frames
        if (rolling || stepping) T(ys, lx - 6, ny, FB(yh / 0.72, 900), ycol, 'left', 'alphabetic', 0.62);
        else big(ys, lx - 6, ny, yh, lt >= T_Y ? ycol : A('a', 0.4), 'left', 0.62);
        const nw = MW(ys, FB(yh / 0.72, 900)) * 0.62;
        TI('Mt', lx + nw + 6, ny, FB(yh * 0.42, 900), ycol, 'left', 'alphabetic', 0.8);
      }
      if (lt >= T_Y && !rolling) {
        const chip = rev ? 'REVISED' : 'PRELIMINARY';
        lbox(chip, lx, ny + 22, 20, rev ? 'r' : 'a', rev && (lt > T_REV + 1.2 || flip(lt, 6)), 'left', null);
        T(`FIREBALL ${fireball(Y).toFixed(2)} km`, lx + 190, ny + 37, FC(20, 700), A('a'), 'left', 'middle');
      }
      // the status: a stamp; on the evacuation order a red slab, solid 8 anime frames, outline 4
      const sy = port ? g.my + g.mh + 40 : 486,
        sh = k === 3 ? 170 : 96,
        sw = port ? cw : Math.min(cw, 460);
      if (k === 3) {
        const solid = strobe(lt - T_EVAC, 24, [8, 4], true, true),
          c = solid ? '#000' : A('r');
        if (solid) FR(lx, sy, sw, sh, A('r'));
        else SR(lx + 2, sy + 2, sw - 4, sh - 4, A('r'), 4);
        TI('総員退避', lx + sw / 2, sy + sh * 0.4, FM(Math.min(sh * 0.5, (sw - 40) / 4), 900), c, 'center', 'middle');
        TI('EVACUATE', lx + sw / 2, sy + sh * 0.82, FB(30, 900), c, 'center', 'middle', 0.9);
      } else {
        const c = sOn ? '#000' : A(sk);
        if (sOn) FR(lx, sy, sw, sh, A(sk));
        else SR(lx + 1.5, sy + 1.5, sw - 3, sh - 3, A(sk), 3);
        TI(sj, lx + 20, sy + sh * 0.4, FM(sh * 0.4, 900), c, 'left', 'middle');
        TI(se, lx + 20, sy + sh * 0.8, FB(18, 900), c, 'left', 'middle', 0.9);
      }
      // the countdown to detonation
      const cy = sy + sh + (port ? 40 : 46),
        rem = Math.max(0, T0 - quant(lt, 24)),
        cs = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`;
      T('DETONATION IN', lx, cy, FC(20, 700), A('r'));
      seven(cs, lx, cy + 14, 64, A('r'), A('r', 0.08));
      // the shock front's figures
      const sf = front == null ? null : front,
        line =
          sf == null
            ? 'SHOCK FRONT  ---.-'
            : `SHOCK FRONT  ${sf.toFixed(2)} km   T+${arrival(sf).toFixed(1)} s   MACH ${(1 + 5.5 / (sf + 0.9)).toFixed(2)}`;
      T(line, lx, cy + 116, FC(20, 700), A(sf == null ? 'a' : 'w', sf == null ? 0.5 : 1));
      X.restore();
    },
  });
});
