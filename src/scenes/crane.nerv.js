import { X } from '../core/canvas.js';
import { chance, clamp, flip, mkOnce, pad, quant, ri, rr, shuffle } from '../core/util.js';
import { A } from '../core/era.js';
import { FB, FC, MW, T } from '../core/type.js';
import { FR, L, SR, flickered, lbox, mbox } from '../core/draw.js';
import { big, cap, pen, stage } from '../core/nerv.js';
import { chatS, sfx } from '../audio/sfx.js';
import { EVN } from './registry.js';

const AF = 1 / 24,
  snap = t => Math.round(t * 24) * AF;
// a run's trapezoid speed profile (accelerate, cruise, brake), 0–1 in and out; its speed and acceleration
const PA = 0.28,
  PV = 1 / (1 - PA),
  prof = u => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    if (u < PA) return (0.5 * PV * u * u) / PA;
    if (u < 1 - PA) return 0.5 * PV * PA + PV * (u - PA);
    return 1 - (0.5 * PV * (1 - u) ** 2) / PA;
  },
  vprof = u => (u <= 0 || u >= 1 ? 0 : u < PA ? (PV * u) / PA : u < 1 - PA ? PV : (PV * (1 - u)) / PA),
  aprof = u => (u <= 0 || u >= 1 ? 0 : u < PA ? PV / PA : u < 1 - PA ? 0 : -PV / PA);
// the hall, in metres: X along the runway, Y across the bridge's span, Z up
const HX = 48,
  HY = 30,
  ZT = 18,
  ZG = 16,
  CW = 6,
  CD = 4.5,
  CH = 2.4,
  SL = 1.6,
  SWL = 60,
  LIM = 6,
  EXA = 2.4;
const OBN = [
  ['STORES', '資材'],
  ['PUMP SKID', 'ポンプ'],
  ['CABLE DRUMS', '電線'],
  ['SPARE ROTOR', '予備品'],
  ['TRANSFORMER', '変圧器'],
  ['PIPE RACK', '配管'],
  ['VALVE CRATES', '弁類'],
  ['TEST RIG', '試験台'],
];
const ref = (x, y) =>
  `${String.fromCharCode(65 + clamp(Math.floor(y / 6), 0, 4))}${clamp(Math.floor(x / 6) + 1, 1, 8)}`;

/* a short portrait or narrow landscape screen: the layout drawn at its least size (900 × H0, or 1200 × 900) and
   scaled down to fit, centred on the black */
function fitStage({ w, h, port }, H0) {
  const s = port ? Math.min(1, h / H0) : Math.min(1, w / 1200);
  if (s < 1) {
    if (port) {
      X.translate((w - w * s) / 2, 0);
      h = H0;
    } else {
      X.translate(0, (h - h * s) / 2);
      w = 1200;
    }
    X.scale(s, s);
  }
  return { w, h, port };
}

/* Gantry crane, NERV version: the EVA plate overlay (31191 / 31258). One side elevation of the hall fills the
   screen, flat, over a field of + marks: the load hangs from the trolley as three flat orange plates, a red outline
   plate laid over it, and red callout lines run from the load, the slings, the hook and the trolley to boxed codes
   (L 01, L 02, R 01, R 02) with what each is and where it stands; the hook's route is one thin line (up to the
   clearance, along, down to the set-down mark); the stored equipment stands on the floor as outlined plates.
   - the lift sequence's step as a giant word at the foot (HOOK ON … SET DOWN), its number and kanji above it;
   - the load on the hook big at the right foot, the sway angle under it (red past the 6° limit);
   - a thin plan of the hall in the middle of the foot carries the traverse (Y), the L-shaped route and the crate;
   - the status boxed at the top right: LIFT PREPARATION, LIFTING OPERATION, SWAY LIMIT // HOLD (red, swapping at
     2.5 Hz while the anti-sway takes the swing down), SWAY DAMPED // RESUMING, LOAD SET DOWN (green);
   - the plates go red during the hold, white for one cel at touchdown, then green.
   Same simulation, schedule, variants (?v=sway|clean) and sounds as the original (crane.js). */
EVN('crane', { tv: 1.2, eoe: 1.0, rb: 1.1 }, 'plan', () => {
  const once = mkOnce(),
    pin = new URLSearchParams(location.search).get('v'),
    swayV = pin === 'sway' || (pin !== 'clean' && chance(0.45)),
    hall = ri(2, 7),
    cno = ri(1, 3),
    lot = pad(ri(1, 60)),
    mass = Math.round(rr(18, 54) * 10) / 10,
    clk0 = ri(1, 20) * 3600 + ri(0, 59) * 60 + ri(0, 59),
    q2 = v => Math.round(v * 2) / 2,
    OBS = shuffle(OBN);
  // the pick and set-down points: the long leg is along X
  let xs = q2(rr(6, 12)),
    xt = q2(rr(35, 42));
  if (chance(0.5)) {
    xs = HX - xs;
    xt = HX - xt;
  }
  const ys = q2(rr(6, 24));
  let yt;
  do yt = q2(rr(6, 24));
  while (Math.abs(yt - ys) < 7);
  // stored equipment: the first sits across the long leg, so the load has to be lifted clear of it
  const ob = [],
    clear = (x, y, w, h) =>
      [
        [xs, ys],
        [xt, yt],
      ].every(
        ([cx, cy]) => x > cx + CW / 2 + 2 || x + w < cx - CW / 2 - 2 || y > cy + CD / 2 + 2 || y + h < cy - CD / 2 - 2
      ) && ob.every(o => x > o.x + o.w + 1.5 || x + w < o.x - 1.5 || y > o.y + o.h + 1.5 || y + h < o.y - 1.5);
  {
    const w = q2(rr(4, 7)),
      h = q2(rr(4, 7));
    ob.push({
      x: q2((xs + xt) / 2 - w / 2 + rr(-3, 3)),
      y: q2(clamp(ys - h / 2 + rr(-1, 1), 1, HY - h - 1)),
      w,
      h,
      z: q2(rr(4, 5.5)),
      nm: OBS[0],
    });
  }
  for (let k = 0; k < 80 && ob.length < 4; k++) {
    const w = q2(rr(3, 8)),
      h = q2(rr(3, 6)),
      x = q2(rr(1.5, HX - w - 1.5)),
      y = q2(rr(1.5, HY - h - 1.5));
    if (clear(x, y, w, h)) ob.push({ x, y, w, h, z: q2(rr(1.5, 4.5)), nm: OBS[ob.length] });
  }
  const Zc = q2(Math.max(...ob.map(o => o.z)) + 1.5);

  // ---- the schedule (as the original) ----
  const tSl = 6 * AF,
    tTk = snap(rr(0.85, 1.0)),
    tH0 = tTk + 12 * AF,
    TH = snap(0.5 + Zc * 0.11),
    tH1 = tH0 + TH,
    tX0 = tH1 + 6 * AF,
    TXb = 1.0 + Math.abs(xt - xs) * 0.055;
  const W2 = ((Math.PI * 2) / 1.5) ** 2,
    C0 = 0.9,
    CHD = 2.4;
  function sim(acc, kf, cOf, t1) {
    const n = Math.ceil(t1 * 24) + 2,
      out = new Float32Array(n),
      dt = 1 / 240;
    let th = 0,
      om = 0;
    for (let i = 0; i < n * 10; i++) {
      const t = i * dt;
      if (i % 10 === 0) out[i / 10] = th;
      om += (-W2 * th - cOf(t) * om - kf * acc(t)) * dt;
      th += om * dt;
    }
    return out;
  }
  const peak = (r, a, b) => {
    let m = 0;
    for (let i = Math.max(0, Math.floor(a * 24)); i <= Math.min(r.length - 1, Math.ceil(b * 24)); i++)
      m = Math.max(m, Math.abs(r[i]));
    return m || 1;
  };
  const accOf = (d, t0, Tm) => t => (d / Tm / Tm) * aprof((t - t0) / Tm);
  let TX = snap(TXb),
    best = -1;
  if (swayV)
    for (let j = 0; j < 8; j++) {
      const Tm = snap(TXb + j * 2 * AF),
        r = sim(accOf(xt - xs, tX0, Tm), 1, () => C0, tX0 + Tm + 1.6),
        q = peak(r, tX0 + Tm * (1 - PA), tX0 + Tm + 1.3) / peak(r, tX0, tX0 + Tm * (1 - PA));
      if (q > best) {
        best = q;
        TX = Tm;
      }
    }
  const tX1 = tX0 + TX,
    tDec = tX0 + TX * (1 - PA),
    accX = accOf(xt - xs, tX0, TX),
    r1 = sim(accX, 1, () => C0, tX1 + 2),
    pPre = peak(r1, tX0, tDec),
    pPost = peak(r1, tDec, tX1 + 1.3);
  let kx,
    tHs = 1e9,
    tHe = -1,
    HB = 0;
  if (swayV) {
    kx = Math.min((1.5 * LIM) / pPost, (0.92 * LIM) / pPre);
    if (pPost * kx < LIM * 1.15) kx = (1.2 * LIM) / pPost;
    let i = Math.floor(tDec * 24);
    while (i < r1.length - 1 && Math.abs(r1[i] * kx) <= LIM) i++;
    tHs = i * AF;
    const t0 = Math.max(tHs, tX1),
      r2 = sim(accX, kx, t => (t >= tHs ? CHD : C0), t0 + 3);
    let j = r2.length - 1;
    while (j > 0 && Math.abs(r2[j]) < 1.2) j--;
    HB = clamp(snap(j * AF - t0 + 0.25), 1.4, 2.0);
    tHe = t0 + HB;
  } else kx = (0.55 * LIM) / Math.max(pPre, pPost);
  const tY0 = (swayV ? tHe : tX1) + 6 * AF,
    TY = snap(0.7 + Math.abs(yt - ys) * 0.065),
    tY1 = tY0 + TY,
    tL0 = tY1 + 6 * AF,
    TL = TH,
    tL1 = tL0 + TL,
    tSet = tL1,
    tAll = tSet + 20 * AF,
    DUR = Math.max(10, tAll + (swayV ? 1.7 : 2.2)),
    thx = sim(accX, kx, t => (t >= tHs && t < tHe ? CHD : C0), DUR + 0.5),
    accY = accOf(yt - ys, tY0, TY),
    ry = sim(accY, 1, () => C0, DUR + 0.5),
    ky = (0.45 * LIM) / peak(ry, tY0, tY1 + 1.5),
    thy = ry.map(v => v * ky);
  const held = lt => lt >= tHs && lt < tHe;

  // ---- the crane's state at time lt (on twos) ----
  const ph = (t, a, Tm) => clamp((t - a) / Tm, 0, 1);
  function at(lt) {
    const t = quant(lt, 12),
      fi = Math.min(thx.length - 1, Math.round(t * 24)),
      ux = ph(t, tX0, TX),
      uy = ph(t, tY0, TY),
      uh = ph(t, tH0, TH),
      ul = ph(t, tL0, TL),
      x = xs + (xt - xs) * prof(ux),
      y = ys + (yt - ys) * prof(uy),
      z = Zc * (t < tL0 ? prof(uh) : 1 - prof(ul)),
      td = clamp(z / 0.6, 0, 1),
      sx = thx[fi] * td,
      sy = thy[fi] * td;
    let ld;
    if (t < tTk) ld = 0;
    else if (t < tH0) ld = mass * 0.97 * prof(ph(t, tTk, 10 * AF));
    else if (t < tSet) ld = mass * (1 + 0.06 * (1 - ph(t, tH0, 8 * AF)) + 0.004 * Math.abs(sx + sy));
    else ld = mass * (1 - prof(ph(t, tSet + AF, 10 * AF)));
    const mode =
      t < tSl
        ? 'idle'
        : t < tTk
          ? 'sling'
          : t < tH0
            ? 'take'
            : t < tH1
              ? 'hoist'
              : t >= tX0 && t < tX1
                ? 'travel'
                : t >= tY0 && t < tY1
                  ? 'traverse'
                  : t >= tL0 && t < tL1
                    ? 'lower'
                    : t >= tSet && t < tSet + 2 * AF
                      ? 'white'
                      : t >= tSet
                        ? 'set'
                        : 'gap';
    return { x, y, z, sx, sy, ld, mode, hold: held(lt), sw: Math.hypot(sx, sy) };
  }
  const STEPS = [
    ['HOOK ON', '玉掛け', tSl, tTk],
    ['TAKE UP', '地切り', tTk, tH0],
    ['HOIST UP', '巻上げ', tH0, tH1],
    ['TRAVEL X', '走行', tX0, tX1],
    ['TRAVERSE Y', '横行', tY0, tY1],
    ['LOWER', '巻下げ', tL0, tL1],
    ['SET DOWN', '着床', tL1, tAll],
  ];
  const MSG = {
    stby: ['LIFT PREPARATION', '玉掛け準備'],
    run: ['LIFTING OPERATION', '揚重作業中'],
    hold: ['SWAY LIMIT // HOLD', '振れ止め'],
    resume: ['SWAY DAMPED // RESUMING', '運転再開'],
    fin: ['LOAD SET DOWN', '吊荷着床'],
  };
  function statusAt(lt) {
    if (lt >= tAll) return { m: 'fin', k: 'g', fill: lt - tAll > 1.2 || flip(lt - tAll, 5) };
    if (held(lt)) return { m: 'hold', k: 'r', fill: flip(lt - tHs, 5) };
    if (swayV && lt >= tHe && lt < tHe + 0.9) return { m: 'resume', k: 'b', fill: false };
    return { m: lt < tTk ? 'stby' : 'run', k: 'a', fill: false };
  }

  /* ---------- layout ---------- */
  function lay(w, h, port) {
    if (!port) {
      const fy = 690,
        s = Math.min((w - 280) / HX, (fy - 272) / 16.6);
      return {
        fy,
        s,
        x0: (w - HX * s) / 2,
        title: [70, 44],
        stat: [w - 70, 40, 'right'],
        labs: [
          [w * 0.06, 196],
          [w * 0.27, 196],
          [w * 0.6, 196],
          [w * 0.8, 196],
        ],
        plan: [w * 0.5 - 95, 760, 3.7],
        step: [70, 852, 76],
        load: [w - 70, 852, 76],
      };
    }
    const s = (w - 150) / HX,
      fy = clamp(h * 0.5 + 40, 780, 1060),
      top = fy - ZT * s,
      k = 10;
    return {
      fy,
      s,
      x0: (w - HX * s) / 2 + 25,
      title: [50, 50],
      stat: [50, 150, 'left'],
      labs: [
        [50, top - 230],
        [50, top - 130],
        [w * 0.52, top - 230],
        [w * 0.52, top - 130],
      ],
      plan: [(w - HX * k) / 2, fy + 110, k],
      step: [50, h - 250, 88],
      load: [w - 50, h - 80, 88],
    };
  }

  // the field of + marks, one path
  function crosses(w, h) {
    const g = 150,
      ox = ((w / 2) % g) - g / 2,
      oy = 75;
    pen(A('a', 0.45), 1.5);
    X.beginPath();
    for (let x = ox; x < w + g; x += g)
      for (let y = oy; y < h; y += g) {
        X.moveTo(x - 9, y);
        X.lineTo(x + 9, y);
        X.moveTo(x, y - 9);
        X.lineTo(x, y + 9);
      }
    X.stroke();
  }

  return flickered({
    dur: DUR,
    draw(lt) {
      once('in', true, () => sfx('stat'));
      once('sl', lt >= tSl, () => sfx('relay'));
      once('tk', lt >= tTk, () => (chatS('lock'), sfx('ratchet')));
      once('h0', lt >= tH0, () => sfx('servo'));
      once('h1', lt >= tH1, () => chatS('relay'));
      once('x0', lt >= tX0, () => sfx('launch'));
      once('x1', lt >= tX1, () => chatS('relay'));
      if (swayV) {
        once('hs', lt >= tHs, () => (sfx('alarm'), sfx('ng')));
        once('he', lt >= tHe, () => sfx('hydraulic'));
      }
      once('y0', lt >= tY0, () => sfx('stepper'));
      once('y1', lt >= tY1, () => chatS('relay'));
      once('l0', lt >= tL0, () => sfx('servo'));
      once('set', lt >= tSet, () => sfx('stamp'));
      once('all', lt >= tAll, () => sfx('ok'));

      const { w, h, port } = fitStage(stage(), 1700),
        G = lay(w, h, port),
        S = at(lt),
        { fy, s, x0 } = G,
        ex = m => x0 + m * s,
        ez = m => fy - m * s,
        on = S.mode !== 'idle' && S.mode !== 'sling' && S.mode !== 'take',
        down = S.mode === 'set' || S.mode === 'white',
        ck = S.hold ? 'r' : S.mode === 'white' ? 'w' : S.mode === 'set' ? 'g' : 'a',
        O = A('a');
      crosses(w, h);

      // the hall: the floor, the trolley rails, the height ruler
      FR(ex(0), fy, HX * s, 3, O);
      pen(A('a', 0.6), 2);
      L(ex(0), ez(ZG), ex(HX), ez(ZG));
      pen(A('a', 0.8), 1.5);
      X.beginPath();
      X.moveTo(ex(0) - 16, ez(0));
      X.lineTo(ex(0) - 16, ez(ZT));
      for (let m = 0; m <= ZT; m++) {
        X.moveTo(ex(0) - 16, ez(m));
        X.lineTo(ex(0) - (m % 5 ? 22 : 30), ez(m));
      }
      for (let m = 0; m <= HX; m += 6) {
        X.moveTo(ex(m), fy + 3);
        X.lineTo(ex(m), fy + 12);
      }
      X.stroke();
      for (let m = 0; m <= ZG; m += 5) T('+' + pad(m), ex(0) - 34, ez(m), FB(15, 800), O, 'right', 'middle');
      // the stored equipment: outlined plates on the floor
      for (const o of ob) {
        SR(ex(o.x), ez(o.z), o.w * s, o.z * s, A('a', 0.6), 1.5);
        T(o.nm[0], ex(o.x) + 4, ez(o.z) - 6, FC(port ? 13 : 15, 700), A('a', 0.7));
      }
      // the hook's route: one thin line, the part run solid
      const ry0 = ez(0) - 2,
        ryc = ez(Zc);
      pen(A('b', 0.4), 1.5, [6, 6]);
      X.beginPath();
      X.moveTo(ex(xs), ry0);
      X.lineTo(ex(xs), ryc);
      X.lineTo(ex(xt), ryc);
      X.lineTo(ex(xt), ry0);
      X.stroke();
      if (lt >= tH0) {
        pen(A('b'), 1.5);
        X.beginPath();
        X.moveTo(ex(xs), ry0);
        if (lt < tX0) X.lineTo(ex(xs), ez(S.z));
        else {
          X.lineTo(ex(xs), ryc);
          X.lineTo(ex(S.x), ryc);
          if (lt >= tL0) X.lineTo(ex(xt), ez(S.z));
        }
        X.stroke();
      }
      pen(A('a'), 2);
      // the pick and set-down marks under the floor; the set box's brackets blink until the load is down
      [
        [xs, 'PICK  吊上点', 'a', false],
        [xt, 'SET  着床点', down ? 'g' : 'b', !down && !flip(lt, 5)],
      ].forEach(([m, sv, k, dim]) => {
        pen(A(k, dim ? 0.4 : 1), dim ? 1.5 : 3);
        X.beginPath();
        X.moveTo(ex(m - CW / 2), fy + 8);
        X.lineTo(ex(m - CW / 2), fy + 18);
        X.lineTo(ex(m + CW / 2), fy + 18);
        X.lineTo(ex(m + CW / 2), fy + 8);
        X.stroke();
        T(sv, ex(m), fy + 40, FC(17, 700), A(k), 'center', 'middle');
      });

      // the trolley, the rope, the hook and the load
      const tx = ex(S.x),
        lr = ZG - 1.2 - (S.z + CH + SL),
        phi = (S.sx * EXA * Math.PI) / 180,
        hx = tx + lr * Math.sin(phi) * s,
        hy = ez(ZG - 0.6) + lr * Math.cos(phi) * s,
        tyT = ez(ZG + 0.5);
      FR(tx - 1.8 * s, tyT, 3.6 * s, 1.1 * s, O);
      FR(tx - 1.2 * s, tyT + 0.3 * s, 2.4 * s, 0.4 * s, '#000');
      pen(A('w'), 1.5);
      L(tx - 2, ez(ZG - 0.6), hx - 2, hy);
      L(tx + 2, ez(ZG - 0.6), hx + 2, hy);
      const cw = CW * s,
        chh = CH * s,
        sy = 0.6 * s,
        cy = sy + SL * s,
        rot = (px, py) => [hx + px * Math.cos(phi) + py * Math.sin(phi), hy - px * Math.sin(phi) + py * Math.cos(phi)];
      X.save();
      X.translate(hx, hy);
      X.rotate(-phi);
      FR(-0.5 * s, 0, 1.0 * s, sy, A('w'));
      pen(A('w'), 1.5);
      L(0, sy, -cw / 2 + 2, cy);
      L(0, sy, cw / 2 - 2, cy);
      // three flat plates
      const g = Math.max(2, s * 0.12),
        pw = (cw - 2 * g) / 3;
      for (let i = 0; i < 3; i++) {
        const px = -cw / 2 + i * (pw + g);
        if (on || down) FR(px, cy, pw, chh, A(ck));
        else SR(px + 1, cy + 1, pw - 2, chh - 2, A(ck), 2);
      }
      if (on || down) FR(-cw / 2, cy + chh * 0.72, cw, Math.max(1.5, chh * 0.07), '#000');
      T(
        mass.toFixed(1) + 't',
        0,
        cy + chh * 0.42,
        FB(Math.min(chh * 0.36, pw * 0.4), 900),
        on || down ? '#000' : A(ck),
        'center',
        'middle'
      );
      if (S.mode === 'sling' && flip(lt, 6)) SR(-cw / 2 - 5, cy - 5, cw + 10, chh + 10, A('b'), 1.5);
      // the red overlay plate, offset as the cel's is
      pen(A('r'), 2);
      X.beginPath();
      const ox = -cw / 2 - 10,
        oy = cy - 12,
        ow = cw + 24,
        oh = chh + 20,
        c = Math.min(14, oh * 0.3);
      X.moveTo(ox + c, oy);
      X.lineTo(ox + ow, oy);
      X.lineTo(ox + ow, oy + oh - c);
      X.lineTo(ox + ow - c, oy + oh);
      X.lineTo(ox, oy + oh);
      X.lineTo(ox, oy + c);
      X.closePath();
      X.stroke();
      X.restore();

      // the callouts: red lines from the parts to their boxed codes
      const tg = [
        rot(-cw / 2 - 10, cy + chh / 2),
        rot(-cw / 4, (sy + cy) / 2),
        rot(0.5 * s, sy / 2),
        [tx + 1.8 * s, tyT + 0.55 * s],
      ];
      const LB = [
        ['L 01', `LOAD  LOT-${lot}  ${CW}×${CD}×${CH}m`],
        ['L 02', `SLINGS  4-LEG  ${SL}m`],
        ['R 01', `HOOK  Z ${S.z.toFixed(1)}m`],
        ['R 02', `TROLLEY  X ${S.x.toFixed(1)}m`],
      ];
      LB.forEach(([code, sub], i) => {
        const [lx, ly] = G.labs[i],
          bw = lbox(code, lx, ly, 24, 'r', false, 'left', '#000');
        T(sub, lx, ly + 54, FC(17, 700), A('a'));
        const [px, py] = tg[i],
          sx0 = lx + bw / 2,
          sy0 = ly + 35;
        pen(A('r'), 1.5);
        X.beginPath();
        X.moveTo(sx0, sy0 + 28);
        X.lineTo(sx0, sy0 + 34);
        X.lineTo(px, py);
        X.stroke();
        FR(px - 3, py - 3, 6, 6, A('r'));
      });

      // the plan: one thin line drawing, the route, the bridge, the crate
      {
        const [px, py, k] = G.plan,
          P = (u, v) => [px + u * k, py + v * k];
        pen(A('a', 0.8), 1.5);
        X.strokeRect(px, py, HX * k, HY * k);
        pen(A('b', 0.7), 1.5);
        X.beginPath();
        X.moveTo(...P(xs, ys));
        X.lineTo(...P(xt, ys));
        X.lineTo(...P(xt, yt));
        X.stroke();
        pen(A('a', 0.8), 1);
        L(px + S.x * k, py, px + S.x * k, py + HY * k);
        const [cx, cy2] = P(S.x, S.y);
        FR(cx - (CW * k) / 2, cy2 - (CD * k) / 2, CW * k, CD * k, on || down ? A(ck) : '#000');
        if (!on && !down) SR(cx - (CW * k) / 2, cy2 - (CD * k) / 2, CW * k, CD * k, A(ck), 1.5);
        T('PLAN  平面', px, py - 9, FC(15, 700), A('a'));
        T(`Y ${S.y.toFixed(1)}m`, px + HX * k, py - 9, FC(15, 700), A('b'), 'right');
        T(`ROUTE ${ref(xs, ys)} → ${ref(xt, ys)} → ${ref(xt, yt)}`, px, py + HY * k + 20, FC(15, 700), A('a', 0.8));
      }

      // the title and the status
      cap(
        'GANTRY CRANE',
        `天井クレーン   HALL ${hall} // CRANE No.${cno} // RATED ${SWL}t`,
        G.title[0],
        G.title[1],
        30
      );
      const st = statusAt(lt),
        [en, jp] = MSG[st.m],
        [sx2, sy2, sal] = G.stat,
        [, bh] = mbox(
          [
            [en, 1],
            [jp, 0.8],
          ],
          sx2,
          sy2,
          28,
          st.k,
          sal,
          st.fill
        ),
        sec = clk0 + Math.floor(lt),
        clk = `T+ ${pad(Math.floor(sec / 3600) % 24)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
      T(clk, sx2, sy2 + bh + 26, FC(20, 700), A('a'), sal);

      // the step, giant, at the foot
      let si = -1;
      STEPS.forEach((q, i) => {
        if (lt >= q[2]) si = i;
      });
      const [stx, sty, stz] = G.step,
        hold = S.hold,
        word = hold ? 'HOLD' : si < 0 ? 'STANDBY' : STEPS[si][0],
        wk = hold ? 'r' : lt >= tAll ? 'g' : 'a',
        sub = hold
          ? 'STEP 05 / 07   振れ止め'
          : si < 0
            ? 'STEP 00 / 07   待機'
            : `STEP ${pad(si + 1)} / 07   ${STEPS[si][1]}`;
      T(sub, stx, sty - stz - 22, FC(21, 700), A(wk));
      if (!hold || flip(lt - tHs, 5)) big(word, stx, sty, stz, A(wk), 'left', 0.62);
      // the load and the sway
      const [lx2, ly2, lz] = G.load,
        lred = hold,
        swr = S.sw > LIM;
      const lf = FB(lz / 0.72, 900),
        ls = S.ld.toFixed(1),
        sx3 = lx2 - MW('00.0', lf) - 34;
      T('LOAD  荷重  t', lx2, ly2 - lz - 22, FC(21, 700), A('a'), 'right');
      T(ls, lx2, ly2, lf, A(lred ? 'r' : 'b'), 'right');
      T('SWAY  振れ角', sx3, ly2 - 34, FC(19, 700), A(swr ? 'r' : 'a'), 'right');
      T(`${S.sw.toFixed(1)}° / ${LIM}°`, sx3, ly2, FB(28, 800), A(swr ? 'r' : 'a'), 'right');
      X.restore();
    },
  });
});
