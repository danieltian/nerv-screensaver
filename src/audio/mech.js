import { state } from '../core/state.js';
import { R, TAU, clamp, pick, ri, rr } from '../core/util.js';
import { AU, J, ct } from './engine.js';
import { aBQ, aCH, aGN, aNS, aOFF, aOS, smp } from './synth.js';
import { cueAmbient } from './cues.js';

/* ---------- mechanical sound synthesis ----------
   Every effect is rendered once into sample buffers by modal synthesis (FoleyAutomatic / Traer–McDermott style):
   a raised-cosine contact pulse (shorter = harder) drives 4–12 damped resonators per part, whose ring time is set
   in cycles d (plastic d≈3–8, steel parts d≈15–150, per Klatzky & Pai), plus a multi-band noise transient,
   contact bounces, friction scrapes and a chassis. Nothing is an oscillator tone, and every variant is re-rolled. */
function bpJS(f, q, sr) {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr,
    al = Math.sin(w) / (2 * q),
    a0 = 1 + al,
    b0 = al / a0,
    b2 = -al / a0,
    a1 = (-2 * Math.cos(w)) / a0,
    a2 = (1 - al) / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return x => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}
function mkBuf(dur, ch, fn) {
  const C = AU.C,
    sr = C.sampleRate,
    n = Math.max(1, Math.floor(dur * sr)),
    b = C.createBuffer(ch, n, sr);
  for (let c = 0; c < ch; c++) {
    const d = b.getChannelData(c);
    fn(d, sr, c);
    let pk = 0;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
    if (pk > 0) for (let i = 0; i < n; i++) d[i] *= 0.9 / pk;
  }
  return b;
}
// a part's modes: n frequencies log-uniform in [f0,f1], ring time d cycles, amplitude falling `slope` dB/octave
function mset(n, f0, f1, d0, d1, slope = 4.5, ga = 1) {
  const m = [];
  for (let i = 0; i < n; i++) {
    const f = f0 * Math.pow(f1 / f0, Math.random());
    m.push({
      f,
      d: d0 + Math.random() * (d1 - d0),
      a: ga * Math.pow(f / f0, -slope / 6.02) * (0.45 + Math.random() * 0.55),
    });
  }
  return m;
}
// per-strike variation of the same part: small shifts in frequency, damping and gain
function mjit(ms, pf = 0.03, pg = 0.25, sc = 1) {
  return ms.map(m => ({
    f: m.f * sc * (1 + (Math.random() * 2 - 1) * pf),
    d: m.d * (1 + (Math.random() * 2 - 1) * 0.12),
    a: m.a * Math.max(0.05, 1 + (Math.random() * 2 - 1) * pg),
  }));
}
// contact force: raised-cosine pulse of duration tau, area-normalised so `amp` is the impulse strength
function pulse(ex, t, tau, amp, sr) {
  const L = Math.max(2, Math.round(tau * sr)),
    i0 = Math.round(t * sr),
    k = (2 * amp) / L;
  for (let i = 0; i < L; i++) {
    const j = i0 + i;
    if (j >= 0 && j < ex.length) ex[j] += k * 0.5 * (1 - Math.cos((TAU * i) / L));
  }
}
// damped two-pole resonators driven by the excitation (their state carries across repeated strikes)
function bank(ex, ms, out, sr, gain = 1) {
  for (const m of ms) {
    const w = (TAU * m.f) / sr;
    if (w >= 2.9) continue;
    const r = Math.exp(-m.f / (m.d * sr)),
      c1 = 2 * r * Math.cos(w),
      c2 = -r * r,
      g = m.a * gain * Math.sin(w);
    let y1 = 0,
      y2 = 0;
    for (let n = 0; n < ex.length; n++) {
      const y = g * ex[n] + c1 * y1 + c2 * y2;
      y2 = y1;
      y1 = y;
      out[n] += y;
    }
  }
}
// the broadband part of a hit: octave bands of noise, high bands dying first
const BURST = [
  [500, 0.006],
  [1000, 0.004],
  [2000, 0.003],
  [4000, 0.002],
  [8000, 0.001],
];
function burst(out, t, sr, amp, bands = BURST) {
  const i0 = Math.max(0, Math.round(t * sr));
  for (const [f, dec] of bands) {
    if (f > sr * 0.45) continue;
    const bp = bpJS(f, 1.2, sr),
      N = Math.min(out.length - i0, Math.ceil(dec * sr * 7));
    for (let n = 0; n < N; n++) out[i0 + n] += bp((Math.random() * 2 - 1) * Math.exp(-n / (dec * sr))) * amp;
  }
}
// friction: band-limited noise with stick-slip grain, rising and falling over the stroke
function scrape(out, t, dur, sr, f, amp) {
  const bp = bpJS(f, 1.5, sr),
    i0 = Math.round(t * sr),
    N = Math.min(out.length - i0, Math.round(dur * sr)),
    st = Math.max(1, Math.round(sr * 0.0012));
  let g = 0;
  for (let n = 0; n < N; n++) {
    if (n % st === 0) g = 0.25 + Math.random() * 0.75;
    out[i0 + n] += bp((Math.random() * 2 - 1) * g) * Math.sin(Math.PI * Math.min(1, (n / N) * 1.1)) * amp;
  }
}
function rnd(dur, fn) {
  return mkBuf(dur, 1, (d, sr) => fn(d, sr, () => new Float32Array(d.length)));
}
export function buildSmp() {
  const S = AU.smp;
  // keyboard: one board (plate, caps, switch housings, springs); each key re-rolls its cap a little
  const KB = {
    plate: mset(7, 250, 1200, 5, 15, 3),
    cap: mset(9, 1200, 5000, 3, 6, 4),
    hous: mset(11, 2000, 9000, 4, 8, 4),
    spring: mset(3, 3000, 8000, 50, 150, 0),
  };
  const key = big =>
    rnd(0.22, (o, sr, E) => {
      const sc = big ? 0.62 : 1,
        cap = mjit(KB.cap, 0.08, 0.25, sc),
        plate = mjit(KB.plate, 0.05, 0.3, sc),
        hous = mjit(KB.hous, 0.05, 0.25),
        spr = mjit(KB.spring, 0.03, 0.3, big ? 0.5 : 1),
        eC = E(),
        eP = E(),
        eH = E(),
        eS = E();
      const tc = rr(0.003, 0.007),
        tb = tc + rr(0.006, 0.016),
        tau = rr(0.00015, 0.00035),
        hard = rr(0.75, 1.1),
        tr = tb + Math.exp(Math.log(0.1) + (R() - 0.5) * 0.6);
      pulse(eC, 0.001, rr(0.0005, 0.001), 0.12, sr); // fingertip meets the cap
      pulse(eH, tc, rr(0.00005, 0.0001), 0.45, sr);
      burst(o, tc, sr, 0.35, [
        [4000, 0.0015],
        [8000, 0.001],
      ]); // switch click
      pulse(eC, tb, tau, hard, sr);
      pulse(eP, tb, tau * 1.4, hard * 1.1, sr);
      pulse(eS, tb, 0.0001, 0.3, sr);
      burst(o, tb, sr, 0.9 * hard); // bottom-out: cap clack, plate thock, spring
      let bt = tb,
        ba = 0.32;
      for (let i = 0; i < ri(1, 2); i++) {
        bt += rr(0.0015, 0.004);
        pulse(eC, bt, tau, hard * ba, sr);
        pulse(eP, bt, tau, hard * ba * 0.6, sr);
        ba *= 0.4;
      }
      pulse(eC, tr, rr(0.0001, 0.0002), 0.34, sr);
      pulse(eH, tr + 0.001, 0.00008, 0.15, sr);
      pulse(eP, tr, 0.0002, 0.22, sr);
      pulse(eS, tr, 0.0001, 0.12, sr);
      burst(o, tr, sr, 0.25); // key-up top-out
      if (big) for (let i = 0; i < 3; i++) pulse(eS, tb + rr(0.003, 0.008), 0.00008, 0.25, sr); // stabiliser wire
      bank(eC, cap, o, sr, 1);
      bank(eP, plate, o, sr, 1.25);
      bank(eH, hous, o, sr, 0.55);
      bank(eS, spr, o, sr, big ? 0.28 : 0.1);
    });
  S.key = Array.from({ length: 12 }, () => key(false));
  S.space = [key(true), key(true)];
  // toggle switch: lever friction, over-centre snap, contact bounce, lever hitting its stop
  const tog = k =>
    rnd(0.14, (o, sr, E) => {
      const met = mset(8, 1500 * k, 6000 * k, 10, 30, 3),
        pan = mset(6, 200 * k, 900 * k, 8, 20, 2),
        eM = E(),
        eP = E();
      scrape(o, 0, rr(0.005, 0.015), sr, 3500, 0.06);
      const ts = rr(0.008, 0.016);
      pulse(eM, ts, 0.00005, 1, sr);
      pulse(eP, ts, 0.00008, 0.8, sr);
      burst(o, ts, sr, 0.8);
      let bt = ts,
        ba = 0.45;
      for (let i = 0; i < ri(2, 4); i++) {
        bt += rr(0.0003, 0.001);
        pulse(eM, bt, 0.00005, ba, sr);
        ba *= 0.5;
      }
      const th = ts + rr(0.002, 0.006);
      pulse(eP, th, 0.00015, 0.7, sr);
      pulse(eM, th, 0.0001, 0.35, sr);
      burst(o, th, sr, 0.35, [
        [500, 0.005],
        [1000, 0.004],
        [2000, 0.002],
      ]);
      bank(eM, met, o, sr, 1);
      bank(eP, pan, o, sr, 1.4);
    });
  S.toggle = [tog(1), tog(0.85), tog(1.15)];
  // relay: armature striking the core (steel) radiated by the plastic cover, then contact bounce; release is brighter and quieter
  const rel = off =>
    rnd(0.08, (o, sr, E) => {
      const st = mset(8, 2000, 7000, 15, 40, 3),
        cov = mset(6, 600, 2500, 4, 8, 2),
        eS = E(),
        eC = E(),
        t0 = 0.002,
        g = off ? 0.55 : 1;
      pulse(eS, t0, 0.00008, g, sr);
      pulse(eC, t0, 0.0001, g * 0.8, sr);
      burst(o, t0, sr, 0.6 * g, [
        [2000, 0.002],
        [4000, 0.0015],
        [8000, 0.001],
      ]);
      [0.0004, 0.0008, 0.0012].forEach((dt, i) =>
        pulse(eS, t0 + dt + rr(0, 0.0002), 0.00005, g * [0.4, 0.2, 0.1][i], sr)
      );
      bank(eS, st, o, sr, off ? 1.2 : 1);
      bank(eC, cov, o, sr, 1.3);
    });
  S.relay = [rel(0), rel(0), rel(0)];
  S.relayOff = [rel(1), rel(1)];
  // solenoid / heavy latch: slow heavy plunger, steel ring, a big mount "thunk", one rebound
  const sol = () =>
    rnd(0.5, (o, sr, E) => {
      const st = mset(8, 800, 3000, 20, 60, 3),
        mnt = mset(5, 120, 500, 10, 20, 1.5),
        eS = E(),
        eM = E(),
        t0 = 0.002;
      pulse(eS, t0, rr(0.0003, 0.0006), 1, sr);
      pulse(eM, t0, 0.0006, 1.4, sr);
      burst(o, t0, sr, 0.9, [
        [300, 0.01],
        [600, 0.008],
        [1200, 0.005],
        [2500, 0.003],
        [5000, 0.0015],
      ]);
      const tr = t0 + rr(0.003, 0.006);
      pulse(eS, tr, 0.0004, 0.22, sr);
      pulse(eM, tr, 0.0006, 0.25, sr);
      bank(eS, st, o, sr, 1);
      bank(eM, mnt, o, sr, 1.6);
    });
  S.latch = sol();
  S.latch2 = sol();
  // rotary selector detent: wiper scrape, ball snapping into the notch
  const det = () =>
    rnd(0.07, (o, sr, E) => {
      const sp = mset(4, 3000, 8000, 20, 40, 2),
        sh = mset(5, 400, 1500, 8, 15, 2),
        eS = E(),
        eH = E();
      scrape(o, 0, rr(0.005, 0.015), sr, 2500, 0.05);
      const ts = rr(0.008, 0.018);
      pulse(eS, ts, 0.00008, 0.7, sr);
      pulse(eH, ts, 0.0001, 1, sr);
      burst(o, ts, sr, 0.4, [
        [1000, 0.003],
        [2000, 0.002],
        [4000, 0.0012],
      ]);
      bank(eS, sp, o, sr, 0.8);
      bank(eH, sh, o, sr, 1.3);
    });
  S.detent = [det(), det(), det()];
  // connector seating: pins sliding in, latch springs clicking, the shell seating against the panel
  const plug = () =>
    rnd(0.45, (o, sr, E) => {
      const lat = mset(4, 3000, 7000, 15, 30, 2),
        sh = mset(6, 1000, 4000, 6, 12, 3),
        pan = mset(5, 300, 1000, 8, 15, 2),
        eL = E(),
        eS = E(),
        eP = E(),
        ins = rr(0.04, 0.08);
      scrape(o, 0.005, ins, sr, rr(1800, 3200), 0.15);
      const tl = 0.005 + ins;
      pulse(eL, tl, 0.00006, 0.6, sr);
      pulse(eL, tl + rr(0.003, 0.008), 0.00006, 0.35, sr);
      const tq = tl + rr(0.01, 0.02);
      pulse(eS, tq, 0.0002, 1, sr);
      pulse(eP, tq, 0.00025, 0.9, sr);
      burst(o, tq, sr, 0.55);
      bank(eL, lat, o, sr, 0.9);
      bank(eS, sh, o, sr, 1);
      bank(eP, pan, o, sr, 1.3);
    });
  S.plug = [plug(), plug()];
  // tally counter: pawl (steel) then number wheel (plastic) into the housing; a carry rolls extra wheels
  const cnt = carry =>
    rnd(0.07, (o, sr, E) => {
      const paw = mset(5, 2000, 6000, 20, 40, 2),
        whl = mset(6, 1000, 3000, 3, 6, 3),
        hou = mset(4, 400, 1200, 5, 10, 2),
        eA = E(),
        eW = E(),
        eH = E();
      pulse(eA, 0.001, 0.00006, 0.8, sr);
      const tw = 0.001 + rr(0.002, 0.004);
      pulse(eW, tw, 0.0001, 1, sr);
      pulse(eH, tw, 0.00012, 0.8, sr);
      burst(o, tw, sr, 0.35, [
        [1000, 0.002],
        [2000, 0.0015],
        [4000, 0.001],
      ]);
      for (let i = 0; i < carry; i++) {
        const tc = tw + (i + 1) * rr(0.002, 0.005);
        pulse(eW, tc, 0.0001, 1.1, sr);
        pulse(eH, tc, 0.00012, 0.9, sr);
        pulse(eA, tc, 0.00006, 0.4, sr);
      }
      bank(eA, paw, o, sr, 0.6);
      bank(eW, whl, o, sr, 1);
      bank(eH, hou, o, sr, 1.2);
    });
  S.count = [cnt(0), cnt(0), cnt(0)];
  S.roll = [cnt(2), cnt(3)];
  // hard-disk seek: coil-current step knocking the casting, a faint actuator mode; long seeks knock twice
  const cast = mset(8, 1000, 5000, 10, 30, 3),
    bfly = mset(1, 5000, 9000, 20, 40, 0);
  const seek = dbl =>
    rnd(0.05, (o, sr, E) => {
      const e = E(),
        e2 = E();
      pulse(e, 0.001, 0.00015, 1, sr);
      pulse(e2, 0.001, 0.00008, 1, sr);
      if (dbl) {
        const t2 = 0.001 + rr(0.003, 0.01);
        pulse(e, t2, 0.00015, 0.8, sr);
        pulse(e2, t2, 0.00008, 0.8, sr);
      }
      bank(e, mjit(cast, 0.03, 0.3), o, sr, 1);
      bank(e2, bfly, o, sr, 0.35);
    });
  S.seek = [seek(0), seek(0), seek(1), seek(1)];
  // floppy: head-load clack, stepper bursts (the "zzzt" pitch is the step train itself), recalibrate thuds, jacket rub
  const flo = () =>
    rnd(1.3, (o, sr, E) => {
      const car = mset(6, 500, 3000, 8, 20, 2),
        hed = mset(6, 700, 2500, 10, 25, 2),
        e = E(),
        eH = E();
      pulse(eH, 0.005, 0.0004, 1.2, sr);
      burst(o, 0.005, sr, 0.4, [
        [500, 0.006],
        [1000, 0.004],
        [2000, 0.003],
      ]);
      let t = 0.06;
      while (t < 1.1) {
        const n = ri(8, 60),
          step = pick([0.003, 0.006]) * (1 + rr(-0.05, 0.05));
        for (let i = 0; i < n && t < 1.15; i++) {
          pulse(e, t, 0.0001, rr(0.8, 1.1), sr);
          t += step * (1 + rr(-0.04, 0.04));
        }
        t += rr(0.03, 0.15);
      }
      if (R() < 0.5) for (let i = 0; i < 4; i++) pulse(e, 1.17 + i * 0.012, 0.0003, 1.6, sr);
      bank(e, car, o, sr, 1);
      bank(eH, hed, o, sr, 1);
      let lp = 0;
      for (let n = 0; n < o.length; n++) {
        lp += 0.08 * (Math.random() * 2 - 1 - lp);
        o[n] += lp * 0.6 * (0.6 + 0.4 * Math.sin((TAU * 5 * n) / sr));
      }
    });
  S.floppy = [flo(), flo()];
  // dot-matrix: column strikes at ~1.5 kHz weighted by pins fired, platen and head modes, carriage return and line feed
  const prn = () =>
    rnd(1.6, (o, sr, E) => {
      const plat = mset(6, 300, 1500, 2, 4, 1.5),
        head = mset(7, 1000, 5000, 4, 8, 3),
        e = E(),
        eH = E();
      let t = 0.02;
      const rate = rr(1300, 1700);
      while (t < 1.25) {
        for (let c = ri(3, 9); c > 0; c--) {
          for (let col = 0; col < 9; col++) {
            const pins = R() < 0.15 ? 0 : ri(1, 9);
            if (pins) pulse(e, t, 0.00008, Math.pow(pins, 0.7) / 4, sr);
            t += (1 / rate) * (1 + rr(-0.02, 0.02));
          }
          t += 2 / rate;
        }
        t += (4 / rate) * ri(1, 3);
      }
      burst(o, 1.3, sr, 0.7, [
        [300, 0.01],
        [700, 0.008],
        [1500, 0.004],
      ]);
      pulse(eH, 1.3, 0.0006, 1.5, sr);
      for (let i = 0; i < 4; i++) pulse(eH, 1.34 + i * 0.006, 0.0002, 0.5, sr);
      bank(e, plat, o, sr, 1);
      bank(e, head, o, sr, 0.8);
      bank(eH, head, o, sr, 1);
    });
  S.printer = [prn(), prn()];
  // electric alarm bell: Farnell's telephone-bell partials, a second gong slightly detuned, trembler striking ~21 times a second
  const RB = [
    [0.501, 2.4],
    [0.7, 2.4],
    [1, 2.4],
    [2.002, 1.8],
    [3, 1.8],
    [9.6, 1.8],
    [2.49, 0.5],
    [2.571, 0.5],
    [11, 0.5],
    [3.05, 0.28],
    [6.242, 0.28],
    [12.49, 0.28],
    [13, 0.14],
    [16, 0.14],
    [24, 0.14],
  ];
  const ring = (f0, dur) =>
    rnd(dur + 1.6, (o, sr, E) => {
      const gong = f =>
          RB.filter(([r]) => r * f < sr * 0.44).map(([r, T]) => ({
            f: r * f,
            d: (r * f * T) / 3,
            a: 1 / (1 + r * 0.35),
          })),
        e = E(),
        rate = rr(19, 23);
      let t = 0.002;
      do {
        pulse(e, t + rr(-0.001, 0.001), 0.00015, 1 + rr(-0.1, 0.1), sr);
        burst(o, t, sr, 0.05, [
          [3000, 0.0006],
          [6000, 0.0004],
        ]);
        t += 1 / rate;
      } while (t < dur);
      bank(e, gong(f0), o, sr, 0.6);
      bank(e, gong(f0 * 1.0046), o, sr, 0.45);
    });
  S.bellRing = [ring(650, 0.62), ring(700, 0.62)];
  S.bellOne = ring(650, 0);
  // AC buzzer: armature hammering the pole 100 times a second (50 Hz mains), jittered, with misses and a rattle-down
  const buz = dur =>
    rnd(dur + 0.06, (o, sr, E) => {
      const arm = mset(8, 1000, 6000, 10, 30, 3),
        hou = mset(6, 300, 1200, 5, 15, 2),
        e = E();
      let t = 0.002,
        str = 1;
      while (t < dur) {
        if (R() > 0.04)
          pulse(e, t + rr(-0.0003, 0.0003), 0.00012, Math.min(1, t / 0.035) * str * (1 + rr(-0.15, 0.15)), sr);
        if (R() < 0.05) pulse(e, t + 0.0015, 0.0001, 0.3, sr);
        t += 0.01;
        str = clamp(str + rr(-0.05, 0.05), 0.7, 1.2);
      }
      for (let i = 0; i < 4; i++) pulse(e, dur + 0.004 * i + rr(0, 0.002), 0.0001, 0.5 / (i + 1), sr);
      bank(e, arm, o, sr, 1);
      bank(e, hou, o, sr, 1.3);
    });
  S.buzz = [buz(0.14), buz(0.14), buz(0.09)];
  // klaxon horn: a motor-driven cog striking a steel diaphragm, the strike rate winding up, into a horn
  const horn = () =>
    rnd(0.75, (o, sr, E) => {
      const dia = mset(7, 400, 3000, 15, 40, 2),
        hrn = [
          { f: 520, d: 4, a: 1 },
          { f: 1250, d: 5, a: 0.7 },
          { f: 2600, d: 5, a: 0.4 },
        ],
        e = E();
      let t = 0.005;
      while (t < 0.6) {
        const rate = 110 + 220 * (1 - Math.exp(-t / 0.08)) - (t > 0.52 ? (t - 0.52) * 1500 : 0);
        pulse(e, t, 0.00015, 1 + rr(-0.1, 0.1), sr);
        t += (1 / Math.max(60, rate)) * (1 + rr(-0.01, 0.01));
      }
      bank(e, dia, o, sr, 1);
      bank(e, hrn, o, sr, 1.4);
    });
  S.horn = [horn(), horn()];
  // motor siren: air chopped by the rotor ports, puffs rising and falling in rate, through the horn, with turbulence
  S.siren = rnd(3.6, (o, sr, E) => {
    const e = E(),
      hrn = [
        { f: 700, d: 3, a: 1 },
        { f: 1400, d: 3, a: 0.7 },
        { f: 2300, d: 3, a: 0.4 },
        { f: 420, d: 2.5, a: 0.6 },
      ],
      top = 160 + 540 * (1 - Math.exp(-2.1 / 0.7));
    let ph = 0,
      nf = 0;
    for (let n = 0; n < o.length; n++) {
      const t = n / sr,
        f = t < 2.1 ? 160 + 540 * (1 - Math.exp(-t / 0.7)) : 250 + (top - 250) * Math.exp(-(t - 2.1) / 0.9),
        env = Math.min(1, t / 0.3) * (t > 3.2 ? Math.max(0, 1 - (t - 3.2) / 0.4) : 1);
      ph += f / sr;
      const puff = Math.pow(Math.max(0, Math.sin(Math.PI * (ph % 1))), 6);
      e[n] = puff * env * 0.02;
      nf += 0.3 * (Math.random() * 2 - 1 - nf);
      o[n] += nf * puff * env * 0.4;
    }
    bank(e, hrn, o, sr, 1);
  });
  // heavy steel impact: plate modes, deck/panel thunk, micro-collisions, low rumble tail
  const imp = () =>
    rnd(1.6, (o, sr, E) => {
      const st = mset(10, 140, 3200, 30, 120, 3),
        pan = mset(6, 60, 300, 8, 25, 1),
        e = E(),
        eP = E();
      pulse(e, 0.002, 0.0005, 1, sr);
      pulse(eP, 0.002, 0.001, 1.6, sr);
      burst(o, 0.002, sr, 1.2, [
        [150, 0.03],
        [300, 0.02],
        [600, 0.012],
        [1200, 0.008],
        [2500, 0.004],
        [5000, 0.002],
      ]);
      [0.004, 0.009].forEach((dt, i) => {
        pulse(e, 0.002 + dt, 0.0004, 0.3 / (i + 1), sr);
        pulse(eP, 0.002 + dt, 0.0008, 0.3 / (i + 1), sr);
      });
      bank(e, st, o, sr, 1);
      bank(eP, pan, o, sr, 1.8);
      let lp = 0,
        lp2 = 0;
      for (let n = 0; n < o.length; n++) {
        const t = n / sr;
        lp += 0.02 * (Math.random() * 2 - 1 - lp);
        lp2 += 0.02 * (lp - lp2);
        o[n] += lp2 * 14 * Math.min(1, t / 0.03) * Math.exp(-t / 0.45);
      }
    });
  S.impact = [imp(), imp()];
  // knife switch thrown home: blade wiping into the jaws, copper/steel seat, slate panel, the arc on make
  const knife = () =>
    rnd(0.9, (o, sr, E) => {
      const cu = mset(8, 400, 3000, 20, 60, 2.5),
        pan = mset(5, 80, 400, 10, 30, 1),
        e = E(),
        eP = E(),
        wipe = rr(0.04, 0.09);
      scrape(o, 0.01, wipe, sr, 2200, 0.25);
      scrape(o, 0.01, wipe, sr, 3600, 0.12);
      const ts = 0.01 + wipe;
      pulse(e, ts, rr(0.0003, 0.0006), 1, sr);
      pulse(eP, ts, 0.0008, 1.5, sr);
      burst(o, ts, sr, 1, [
        [200, 0.02],
        [400, 0.012],
        [800, 0.008],
        [1600, 0.005],
        [3200, 0.003],
      ]);
      for (let i = ri(6, 16); i > 0; i--)
        burst(o, ts + rr(0, 0.025), sr, rr(0.1, 0.35), [
          [3000, 0.0006],
          [6000, 0.0004],
        ]);
      bank(e, cu, o, sr, 1);
      bank(eP, pan, o, sr, 1.6);
    });
  S.knife = [knife(), knife()];
  // breaker trip: spring-driven snap, internal hits, plastic case, panel thump
  S.trip = rnd(0.4, (o, sr, E) => {
    const cs = mset(7, 1000, 4000, 4, 8, 3),
      pan = mset(5, 100, 300, 6, 15, 1),
      e = E(),
      eP = E();
    pulse(e, 0.002, 0.00005, 1, sr);
    burst(o, 0.002, sr, 0.8);
    for (let i = ri(2, 4); i > 0; i--) pulse(e, 0.002 + rr(0.003, 0.01), 0.00008, rr(0.3, 0.6), sr);
    pulse(eP, 0.004, 0.001, 1.3, sr);
    bank(e, cs, o, sr, 1);
    bank(eP, pan, o, sr, 1.6);
  });
  // electrical arc: Poisson crackle plus a 100 Hz magnetostrictive buzz in the housing
  S.arc = rnd(0.5, (o, sr, E) => {
    const hs = mset(5, 400, 2000, 4, 10, 2),
      e = E();
    for (let i = 0; i < 45; i++) {
      const t = Math.pow(R(), 1.5) * 0.45;
      burst(o, t, sr, rr(0.15, 0.6) * Math.max(0.1, 1 - t * 1.6), [
        [2500, 0.0005],
        [5000, 0.0004],
        [9000, 0.0003],
      ]);
    }
    for (let t = 0; t < 0.2; t += 0.01) pulse(e, t + rr(-0.0005, 0.0005), 0.0002, (1 - t * 4.5) * rr(0.5, 1), sr);
    bank(e, hs, o, sr, 1);
  });
  // low panel thump (a CRT collapsing, a cabinet door)
  S.thump = rnd(0.35, (o, sr, E) => {
    const ms = mset(5, 45, 160, 5, 12, 0),
      e = E();
    pulse(e, 0.002, 0.003, 1, sr);
    burst(o, 0.002, sr, 0.25, [
      [100, 0.04],
      [200, 0.02],
    ]);
    bank(e, ms, o, sr, 1);
  });
  // steel gate / shaft clatter
  const clank = () =>
    rnd(0.6, (o, sr, E) => {
      const ms = mset(7, 300, 4000, 20, 80, 2.5),
        e = E();
      let t = 0.002;
      for (let i = ri(3, 7); i > 0; i--) {
        pulse(e, t, rr(0.0002, 0.0006), rr(0.3, 1), sr);
        t += rr(0.01, 0.08);
      }
      bank(e, ms, o, sr, 1);
    });
  S.clank = [clank(), clank(), clank()];
  // freight lift: brake solenoid, contactors, brush-motor noise gated at rotation, gear mesh, shoe rumble, rail joints, brake set
  S.lift = rnd(4.8, (o, sr, E) => {
    const D = 3.8,
      brk = mset(7, 300, 2500, 20, 50, 2),
      cab = mset(6, 80, 400, 8, 20, 1),
      e = E(),
      eC = E(),
      bp = bpJS(4000, 1, sr),
      bp2 = bpJS(900, 1.2, sr);
    let ph = 0,
      mph = 0,
      am = 1,
      lp = 0;
    pulse(e, 0.01, 0.0005, 1, sr);
    pulse(eC, 0.01, 0.001, 1, sr);
    burst(o, 0.01, sr, 0.6, [
      [300, 0.01],
      [800, 0.006],
      [2000, 0.003],
    ]);
    for (let n = 0; n < o.length; n++) {
      const t = n / sr,
        sp =
          t < 0.3
            ? 0
            : t < D - 0.6
              ? 1 - Math.pow(1 - Math.min(1, (t - 0.3) / 1.4), 6)
              : Math.max(0, 1 - (t - (D - 0.6)) / 0.6),
        hz = sp * 24;
      ph += hz / sr;
      mph += (hz * 14) / sr;
      if (n % 480 === 0) am = 0.9 + Math.random() * 0.2;
      const nz = Math.random() * 2 - 1;
      lp += 0.01 * (nz - lp);
      o[n] +=
        bp(nz * Math.pow(ph % 1, 4)) * sp * 0.5 +
        bp2(nz) * sp * 0.1 +
        Math.sin(TAU * mph) * sp * 0.025 * am +
        lp * 3 * sp;
    }
    for (let t = 0.9; t < D - 0.6; t += rr(0.35, 0.6)) {
      pulse(eC, t, 0.002, 0.6, sr);
      pulse(e, t + rr(0, 0.01), 0.0004, 0.15, sr);
    }
    pulse(e, D, 0.0006, 1.2, sr);
    pulse(eC, D, 0.0015, 1.4, sr);
    burst(o, D, sr, 0.8, [
      [150, 0.03],
      [400, 0.015],
      [1000, 0.006],
    ]);
    bank(e, brk, o, sr, 1);
    bank(eC, cab, o, sr, 1.5);
  });
}
// typing: lognormal key intervals (median ~170 ms), longer gaps after a space; each buffer carries its own key-up
export function keys(t0, n, g = 1, dest) {
  let t = t0;
  for (let i = 0; i < n; i++) {
    const sp = R() < 0.14;
    smp(
      sp ? pick(AU.smp.space) : pick(AU.smp.key),
      t,
      (sp ? 0.24 : 0.2) * g * J(1, 0.25),
      J(1, 0.015),
      dest || AU.desk
    );
    t += sp ? rr(0.25, 0.4) : 0.17 * Math.exp((R() + R() + R() - 1.5) * 0.55);
  }
  return t;
}
// disk activity: Poisson-timed seeks
export function hdd(t0, dur, g = 1) {
  let t = t0;
  while (t < t0 + dur) {
    smp(pick(AU.smp.seek), t, rr(0.12, 0.24) * g, J(1, 0.03), AU.desk);
    t += -Math.log(1 - R() * 0.999) * 0.014 + 0.004;
  }
}
// a brush motor spinning up or down: noise gated by the rotor phase (phasor⁴), as in Farnell's motor practical
export function motor(t, d, hz0, hz1, g = 1, dest) {
  const C = AU.C,
    n = aNS(t),
    bp = aBQ('bandpass', 4000, 1),
    n2 = aBQ('bandpass', 900, 1.2),
    g2 = aGN(0.25),
    gg = aGN(0),
    out = aGN(0),
    sw = aOS('sawtooth', Math.max(0.5, hz0)),
    ws = C.createWaveShaper(),
    cv = new Float32Array(256);
  for (let i = 0; i < 256; i++) cv[i] = Math.pow(i / 255, 4);
  ws.curve = cv;
  sw.frequency.setValueAtTime(Math.max(0.5, hz0), t);
  sw.frequency.exponentialRampToValueAtTime(Math.max(0.5, hz1), t + d);
  aCH(sw, ws);
  ws.connect(gg.gain);
  aCH(n, bp, gg, out);
  aCH(n, n2, g2, gg);
  out.connect(dest || AU.room);
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.14 * g, t + Math.min(0.4, d * 0.3));
  out.gain.setValueAtTime(0.14 * g, t + d * 0.75);
  out.gain.linearRampToValueAtTime(0, t + d);
  sw.start(t);
  sw.stop(t + d + 0.05);
  aOFF(t + d + 0.05, n);
}
// background life of the machine room while the monitors run
export function ambTick() {
  try {
    if (!AU.on || !AU.C || AU.C.state !== 'running' || document.hidden || !state.scene || state.scene.type !== 'dash')
      return;
  } catch (e) {
    return;
  }
  if (cueAmbient()) return; // slices of the videos' data sounds instead of the modelled machine room
  const t = ct() + 0.05,
    r = R();
  if (r < 0.3) keys(t, ri(4, 14), 0.5);
  else if (r < 0.55) hdd(t, rr(0.2, 0.8), 0.6);
  else if (r < 0.67) smp(pick(AU.smp.floppy), t, 0.12, J(1, 0.02), AU.desk);
  else if (r < 0.78) smp(pick(AU.smp.printer), t, 0.1, J(1, 0.02), AU.desk);
  else if (r < 0.9) smp(pick(AU.smp.toggle), t, 0.12, J(1, 0.05), AU.desk);
  else smp(AU.smp.lift, t, 0.3, J(1, 0.02), AU.hall);
}
