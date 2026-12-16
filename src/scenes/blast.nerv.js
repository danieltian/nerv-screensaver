import { X } from '../core/canvas.js';
import { TAU, chance, clamp, flip, hash, lerp, mkOnce, n1, pad, pick, quant, ri, rr, strobe } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, FM, MW, T, TI, fit } from '../core/type.js';
import { FR, SR, flickered, lbox, seven } from '../core/draw.js';
import { big, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

/* Blast radius, NERV version: the DANGER card (8875: a flat red colour field, a black band across it, the words giant
   in black and red).
   - the whole screen is the red field; the estimated yield is the hero, a giant black number on it (rolling, then
     the first estimate, PRELIMINARY); the title and the state boxed small at the top left, the countdown to
     detonation in black seven-segment figures under the yield;
   - ground zero is a huge flat bull's-eye cropped off one side (the right; the foot on a tall screen): the damage
     zones as filled concentric discs in alternating black and red bands round a yellow core (TOTAL, SEVERE,
     MODERATE, LIGHT, then the evacuation line), each stepping out on twos as it lands with a small boxed radius
     label on its edge;
   - the yield is revised upward: one inverse cel (field and bands swap), then the number and every ring step out
     together in four hard steps, REVISED;
   - the shock front sweeps out from ground zero again and again as a fat yellow ring on twos; 総員退避 / EVACUATE
     comes in as a black band across the screen, swapping solid and outline twice a second; the countdown never
     reaches zero.
   No map, no contours, no tables. Same random draws, timeline and sounds as the original (blast.js). */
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
// the stages the stamp shows: Japanese, English, from
const STAGES = [
  ['待機', 'STANDBY', 0],
  ['計算中', 'COMPUTING', T_R0],
  ['再計算', 'ESTIMATE REVISED', T_REV],
  ['避難命令', 'EVACUATION ORDER', T_EVAC],
];
// the bull's-eye's discs, outermost first: zone row (5 the evacuation line), name; the discs alternate black and red
// out from the yellow core
const RINGS = [
  [5, 'EVAC'],
  [3, 'LIGHT'],
  [2, 'MODERATE'],
  [1, 'SEVERE'],
  [0, 'TOTAL'],
];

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

  void [hob, sd, a0, gzRef, river, roads, towns, cache, n1, fireball, ZONES];

  /* ---------- layout: the yield down the left, the bull's-eye off the right (the foot on a tall screen) ---------- */
  function geo(w, h, port) {
    if (!port) {
      const lc = clamp(w * 0.38, 400, 640),
        RE = clamp((w - lc) * 0.8, 360, 900);
      return { port, M: 56, lc, RE, gx: lc + 14 + RE, gy: 450, yb: 500, band: [h - 188, 150] };
    }
    const cz = clamp(h * 0.15, 170, 300),
      yb = 210 + cz,
      end = yb + 190,
      RE = clamp((h - end - 60) / 1.3, 380, 820);
    return { port, M: 44, cz, RE, gx: w / 2 + 70, gy: h - 0.3 * RE, yb, band: [end + 16, 190] };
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
        M = g.M,
        { gx, gy } = g,
        kpx = g.RE / evac(Yf);
      // the yield as known now: rolling digits, the first estimate, then the revision in four hard steps
      const rev = lt >= T_REV,
        st = rev ? Math.min(4, Math.floor((lt - T_REV) / REV_STEP) + 1) : 0,
        at = fn => (rev ? lerp(fn(Y1), fn(Yf), st / 4) : fn(Y1)),
        Y = at(y => y),
        stepping = rev && st < 4,
        rolling = lt >= T_Y && lt < T_R0 - 0.1,
        af = Math.floor(lt * 24),
        ringT = k => T_R0 + k * RING_DT, // when zone row k (0..3 zones, 4 thermal, 5 evacuation) starts
        grown = (k, R) => {
          const t = lt - ringT(k);
          if (t < 0) return 0;
          const p = Math.min(1, quant(t, 12) / GROW);
          return R * (1 - (1 - p) ** 2);
        },
        rpx = k => grown(k, at(y => zr(k, y)) * kpx),
        // the field and the ink, swapped for the revision's one inverse cel
        inv = rev && lt - T_REV < 2 / 24,
        F = inv ? '#000' : A('r'),
        K = inv ? A('r') : '#000',
        Yl = A('b'),
        // a boxed word in the ink: outlined, or solid with the field's colour in it
        tag = (s, x, y, fs, al, solid) => {
          const f = FC(fs, 700),
            p = fs * 0.45,
            bw = MW(s, f) + 2 * p,
            bh = fs * 1.45,
            bx = al === 'right' ? x - bw : x;
          if (solid) FR(bx, y, bw, bh, K);
          else SR(bx + 1.5, y + 1.5, bw - 3, bh - 3, K, Math.max(2, fs * 0.12));
          T(s, bx + p, y + bh / 2 + fs * 0.05, f, solid ? F : K, 'left', 'middle');
        };
      FR(0, 0, w, h, F);

      /* --- the bull's-eye: filled discs, outermost first, alternating ink and field round the yellow core --- */
      RINGS.forEach(([k], i) => {
        const r = rpx(k);
        if (r <= 0) return;
        X.beginPath();
        X.arc(gx, gy, r, 0, TAU);
        X.fillStyle = k === 0 ? Yl : i % 2 ? K : F;
        X.fill();
        if (k && !(i % 2)) {
          pen(K, 10);
          X.beginPath();
          X.arc(gx, gy, r - 5, 0, TAU);
          X.stroke();
        }
      });
      // the shock front: a fat yellow ring sweeping out on twos, again and again
      if (lt >= T_SHOCK) {
        const c = (lt - T_SHOCK) % (SWEEP + SWEEP_GAP),
          p = quant(c, 12) / SWEEP;
        if (p <= 1) {
          pen(Yl, 12);
          X.beginPath();
          X.arc(gx, gy, Math.max(6, evac(Yf) * Math.pow(p, 0.75) * kpx), 0, TAU);
          X.stroke();
        }
      }
      // ground zero: a fat cross on the core
      if (lt >= T_GZ && (lt - T_GZ > 0.5 || flip(lt - T_GZ, 12))) {
        const r = Math.max(26, rpx(0) * 0.55);
        FR(gx - r, gy - 4, r * 2, 8, '#000');
        FR(gx - 4, gy - r, 8, r * 2, '#000');
      }
      // each ring's radius, boxed on its edge once it has landed: along a ray to the left (up on a tall screen)
      RINGS.forEach(([k, nm], i) => {
        if (lt < ringT(k) + GROW) return;
        const r = rpx(k),
          j = RINGS.length - 1 - i, // 0 for the core, outward
          off = Math.min(r * 0.8, (j % 2 ? -1 : 1) * (port ? 34 + 20 * j : 30 + 14 * j)), // across the ray
          along = Math.sqrt(Math.max(0, r * r - off * off)),
          px = port ? gx + off : gx - along,
          py = port ? gy - along : gy + off,
          fs = port ? 26 : 22,
          fresh = lt < ringT(k) + GROW + 4 / 24,
          lab = `${nm} ${(r / kpx).toFixed(1)} km`;
        if (fresh && !flip(lt, 24)) return;
        const lw = MW(lab, FC(fs, 700)) + fs * 0.9; // the box's width, to keep it on the screen
        if (!port)
          lbox(
            lab,
            Math.min(Math.max(px + 14, g.lc + 30), w - 12 - lw),
            clamp(py - fs * 0.72, 24, h - 220),
            fs,
            'b',
            stepping,
            'left',
            '#000'
          );
        else
          lbox(
            lab,
            off < 0 ? Math.max(px - 14, 12 + lw) : Math.min(px + 14, w - 12 - lw),
            clamp(py + 16, g.band[0] + g.band[1] + 20, h - 60),
            fs,
            'b',
            stepping,
            off < 0 ? 'right' : 'left',
            '#000'
          );
      });

      /* --- the title and the state, small, at the top left --- */
      {
        const k = lt >= T_EVAC ? 3 : rev ? 2 : lt >= T_R0 ? 1 : 0,
          [sj, se, s0] = STAGES[k],
          on = k === 0 || strobe(lt - s0, 24, [4, 4, 4, 4, 4]),
          fs = port ? 30 : 26;
        tag(`${wp[1]}  BLAST RADIUS`, M, 36, fs, 'left', false);
        T(`${wp[0]}   SECTOR ${sector}   HOB ${hob} m`, M, 36 + fs * 2.3, FC(fs * 0.74, 700), K, 'left', 'middle');
        if (on) {
          const sx = port ? w - M : M,
            sy = port ? 36 : 36 + fs * 3.3;
          tag(se, sx, sy, fs, port ? 'right' : 'left', k >= 2);
          T(sj, sx, sy + fs * 2.4, FM(fs * 0.9, 900), K, port ? 'right' : 'left', 'middle');
        }
      }

      /* --- the yield: the hero, giant and black; its chip; the countdown under it --- */
      {
        const lx = M - 6,
          maxW = port ? w - 2 * M - 150 : (g.lc - M - 20) * 0.74,
          cz = Math.min(
            port ? g.cz : 300,
            fit('88.8', z => FB(z / 0.72, 900), maxW, 999, 0.62)
          ),
          yb = g.yb,
          ys = lt < T_Y ? '--.-' : rolling ? (hash(af * 1.37) * 90 + 5).toFixed(1) : Y.toFixed(1),
          f = FB(cz / 0.72, 900);
        T('ESTIMATED YIELD  推定威力', M, yb - cz - 30, FB(port ? 28 : 24, 900), K, 'left', 'alphabetic');
        if (lt >= T_Y || flip(lt, 4)) {
          if (rolling || stepping) T(ys, lx, yb, f, K, 'left', 'alphabetic', 0.62);
          else big(ys, lx, yb, cz, K, 'left', 0.62);
          const nw = MW(ys, f) * 0.62;
          TI('Mt', lx + nw + 10, yb, FB(cz * 0.36, 900), K, 'left', 'alphabetic', 0.8);
        }
        if (lt >= T_Y && !rolling) {
          const fs = port ? 26 : 22;
          tag(rev ? 'REVISED' : 'PRELIMINARY', M, yb + 22, fs, 'left', rev && (lt > T_REV + 1.2 || flip(lt, 6)));
        }
        // the countdown to detonation
        const rem = Math.max(0, T0 - quant(lt, 24)),
          cs = `${pad(Math.floor(rem / 60))}:${pad(Math.floor(rem % 60))}:${pad(Math.floor((rem % 1) * 100))}`,
          off = inv ? 'rgba(255,0,0,0.12)' : 'rgba(0,0,0,0.14)';
        if (port) {
          // the label beside the figures
          const cy = yb + 90;
          T('DETONATION IN', M, cy + 35, FB(26, 900), K, 'left', 'middle');
          T('起爆まで', M, cy + 69, FM(24, 900), K, 'left', 'middle');
          seven(cs, M + 300, cy, 64, K, off, 'left');
        } else {
          // the label over the figures, so they keep clear of the bull's-eye on a narrow screen
          T('DETONATION IN   起爆まで', M, yb + 82, FB(22, 900), K, 'left', 'middle');
          seven(cs, M, yb + 102, 54, K, off, 'left');
        }
      }

      /* --- 総員退避 / EVACUATE: a band across the screen, solid and outline twice a second --- */
      if (lt >= T_EVAC) {
        const [by, bh] = g.band,
          solid = flip(lt - T_EVAC, 4),
          c = solid ? F : K;
        FR(0, by, w, bh, solid ? K : F);
        if (!solid) {
          FR(0, by, w, 10, K);
          FR(0, by + bh - 10, w, 10, K);
        }
        // the two words side by side, as large as the band and the width allow
        let jf = bh * 0.66,
          ez = Math.min(bh * 0.62, 150);
        const k = Math.min(
          1,
          (w - 2 * M) / (MW('総員退避', FM(jf, 900)) + 40 + MW('EVACUATE', FB(ez / 0.72, 900)) * 0.62)
        );
        jf *= k;
        ez *= k;
        const ef = FB(ez / 0.72, 900),
          jw = MW('総員退避', FM(jf, 900)),
          x0 = w / 2 - (jw + 40 + MW('EVACUATE', ef) * 0.62) / 2;
        TI('総員退避', x0, by + bh / 2 + 4, FM(jf, 900), c, 'left', 'middle');
        TI('EVACUATE', x0 + jw + 40, by + bh / 2 + ez / 2, ef, c, 'left', 'alphabetic', 0.62);
      }
      X.restore();
    },
  });
});
