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
  /* --- more machinery (2026-12-11; the owner: "there's a lack of mechanical sounds"): servo and stepper motors,
     a hydraulic valve and ram, a ratchet, a cooling fan, a tape transport and a card punch. The same method as
     above: contact pulses into resonator banks, rotor-gated noise for motors, gated band noise for air and oil. */
  // a servo moving to a new position: a small brush motor (noise gated by the rotor) driving a gear train, whose
  // teeth mesh as an impact train into the gearbox modes, accelerating and braking; then the end stop
  const servo = () =>
    rnd(0.8, (o, sr, E) => {
      const D = rr(0.3, 0.55),
        gb = mset(8, 700, 3200, 8, 25, 3),
        stop = mset(5, 1500, 5000, 4, 9, 3),
        e = E(),
        es = E(),
        bp = bpJS(rr(2500, 3800), 1.1, sr),
        top = rr(55, 90),
        teeth = ri(9, 14);
      let ph = 0,
        mesh = 0;
      for (let n = 0; n < o.length; n++) {
        const t = n / sr;
        if (t > D) break;
        const sp = Math.pow(Math.sin(Math.PI * (t / D)), 0.7),
          hz = top * sp,
          m0 = mesh;
        ph += hz / sr;
        mesh += (hz * teeth) / sr;
        if (Math.floor(mesh) !== Math.floor(m0)) pulse(e, t, 0.00015, 0.05 * sp * rr(0.7, 1.2), sr);
        o[n] += bp((Math.random() * 2 - 1) * Math.pow(ph % 1, 3)) * sp * 0.35;
      }
      pulse(es, D + 0.004, 0.0003, 0.7, sr);
      burst(o, D + 0.004, sr, 0.2, [
        [1500, 0.002],
        [4000, 0.001],
      ]);
      bank(e, gb, o, sr, 1);
      bank(es, stop, o, sr, 1);
    });
  S.servo = [servo(), servo(), servo()];
  // a stepper motor: a run of steps, each the rotor snapping onto the next detent (steel stator modes, the body
  // below), the rate rising and falling along the run
  const stepper = () =>
    rnd(0.75, (o, sr, E) => {
      const st = mset(7, 500, 2600, 15, 45, 2.5),
        body = mset(5, 150, 600, 6, 14, 1),
        e = E(),
        eb = E(),
        n = ri(18, 60),
        D = rr(0.25, 0.55);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1),
          t = 0.005 + D * (u - Math.sin(TAU * u) / TAU),
          a = rr(0.25, 0.4);
        pulse(e, t, 0.0003, a, sr);
        pulse(eb, t, 0.0008, a * 0.5, sr);
      }
      bank(e, st, o, sr, 1);
      bank(eb, body, o, sr, 1.2);
    });
  S.stepper = [stepper(), stepper(), stepper()];
  // a hydraulic valve and ram: the valve solenoid clunks open, oil rushes through (band noise with flutter) while
  // the ram travels, the ram seats with a heavy thud, the valve shuts
  const hydra = () =>
    rnd(1.3, (o, sr, E) => {
      const sol = mset(6, 250, 2200, 12, 35, 2),
        ram = mset(5, 50, 220, 6, 14, 0),
        e = E(),
        er = E(),
        D = rr(0.45, 0.9),
        bp = bpJS(rr(700, 1300), 0.9, sr),
        bp2 = bpJS(rr(2500, 4000), 1.5, sr);
      pulse(e, 0.004, 0.0006, 1, sr);
      burst(o, 0.004, sr, 0.35, [
        [500, 0.006],
        [1500, 0.003],
        [4000, 0.0015],
      ]);
      let fl = 0;
      for (let n = Math.round(0.03 * sr); n < o.length; n++) {
        const t = n / sr;
        if (t > 0.03 + D) break;
        const u = (t - 0.03) / D,
          env = Math.min(1, u * 8) * Math.min(1, (1 - u) * 5),
          nz = Math.random() * 2 - 1;
        if (n % 64 === 0) fl = 0.6 + Math.random() * 0.4;
        o[n] += (bp(nz) * 0.5 + bp2(nz) * 0.15) * env * fl;
      }
      pulse(er, 0.03 + D, 0.004, 1.3, sr);
      burst(o, 0.03 + D, sr, 0.4, [
        [120, 0.03],
        [300, 0.012],
      ]);
      pulse(e, 0.04 + D + rr(0.05, 0.12), 0.0005, 0.5, sr);
      bank(e, sol, o, sr, 1);
      bank(er, ram, o, sr, 1.5);
    });
  S.hydra = [hydra(), hydra()];
  // a ratchet: the pawl dropping over 8–20 teeth, quick then slowing, each a hit on small steel parts, with the
  // pawl's scrape between
  const ratchet = () =>
    rnd(0.7, (o, sr, E) => {
      const pawl = mset(6, 2200, 7000, 20, 60, 2),
        hous = mset(5, 600, 2000, 5, 12, 3),
        e = E(),
        eh = E();
      let t = 0.004,
        gap = rr(0.012, 0.02);
      for (let i = ri(8, 20); i > 0 && t < 0.62; i--) {
        const a = rr(0.4, 0.8);
        pulse(e, t, 0.0002, a, sr);
        pulse(eh, t, 0.0006, a * 0.6, sr);
        scrape(o, t + 0.001, gap * 0.7, sr, 5000, 0.03);
        t += gap;
        gap *= rr(1.03, 1.12);
      }
      bank(e, pawl, o, sr, 1);
      bank(eh, hous, o, sr, 1);
    });
  S.ratchet = [ratchet(), ratchet(), ratchet()];
  // a cooling fan spinning up or running down: air chopped by the blades (noise gated at blades × rotation) and
  // an occasional bearing tick
  const fan = up =>
    rnd(1.6, (o, sr, E) => {
      const bp = bpJS(rr(900, 1600), 0.8, sr),
        bp2 = bpJS(rr(3000, 5000), 1.2, sr),
        blades = ri(5, 9),
        top = rr(30, 50),
        brg = mset(4, 3000, 8000, 30, 90, 1),
        e = E();
      let ph = 0,
        rot = 0;
      for (let n = 0; n < o.length; n++) {
        const u = n / o.length,
          sp = up ? 1 - Math.pow(1 - Math.min(1, u * 1.4), 3) : Math.pow(1 - u, 1.5),
          hz = top * sp,
          r0 = rot,
          nz = Math.random() * 2 - 1;
        rot += hz / sr;
        ph += (hz * blades) / sr;
        const gate = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(TAU * ph), 2);
        o[n] += (bp(nz) * 0.4 + bp2(nz) * 0.08) * gate * sp * Math.min(1, u * 30) * Math.min(1, (1 - u) * 12);
        if (Math.floor(rot) !== Math.floor(r0) && Math.random() < 0.5) pulse(e, n / sr, 0.0002, 0.05 * sp, sr);
      }
      bank(e, brg, o, sr, 1);
    });
  S.fan = [fan(true), fan(false)];
  // a tape transport: the pinch roller engages, the capstan motor runs with tape hiss over the heads, the reels
  // brake
  const tape = () =>
    rnd(1.4, (o, sr, E) => {
      const D = rr(0.6, 1.0),
        ms = mset(6, 400, 2500, 10, 30, 2.5),
        brk = mset(5, 200, 1200, 8, 20, 1.5),
        e = E(),
        eb = E(),
        bp = bpJS(rr(3000, 6000), 0.7, sr),
        bp2 = bpJS(4000, 1, sr),
        rot = rr(25, 40);
      pulse(e, 0.004, 0.0005, 0.9, sr);
      burst(o, 0.004, sr, 0.25, [
        [1000, 0.003],
        [3000, 0.0015],
      ]);
      let ph = 0;
      for (let n = Math.round(0.02 * sr); n < o.length; n++) {
        const t = n / sr;
        if (t > 0.02 + D) break;
        const env = Math.min(1, (t - 0.02) * 12) * Math.min(1, (0.02 + D - t) * 20),
          nz = Math.random() * 2 - 1;
        ph += rot / sr;
        o[n] += (bp(nz) * 0.12 + bp2(nz) * Math.pow(ph % 1, 4) * 0.25) * env;
      }
      pulse(eb, 0.02 + D, 0.002, 1, sr);
      pulse(eb, 0.02 + D + rr(0.03, 0.06), 0.0015, 0.4, sr);
      bank(e, ms, o, sr, 1);
      bank(eb, brk, o, sr, 1.2);
    });
  S.tape = [tape(), tape()];
  // a card punch: the die strikes 12–26 times at 15–25 a second (steel on steel, the frame below, the chads),
  // then the card slides out and its stop thuds
  const punch = () =>
    rnd(1.6, (o, sr, E) => {
      const die = mset(7, 900, 4500, 10, 30, 2.5),
        frame = mset(5, 120, 500, 6, 14, 0.5),
        e = E(),
        ef = E(),
        rate = rr(15, 25),
        n = ri(12, 26);
      for (let i = 0; i < n; i++) {
        const t = 0.005 + i / rate + rr(-0.002, 0.002),
          a = rr(0.5, 0.9);
        pulse(e, t, 0.00025, a, sr);
        pulse(ef, t, 0.002, a * 0.4, sr);
        burst(o, t + 0.001, sr, 0.08, [
          [3000, 0.001],
          [7000, 0.0006],
        ]);
      }
      const tEnd = 0.005 + n / rate + 0.05;
      scrape(o, tEnd, 0.12, sr, 2500, 0.08);
      pulse(ef, tEnd + 0.12, 0.003, 0.6, sr);
      bank(e, die, o, sr, 1);
      bank(ef, frame, o, sr, 1.3);
    });
  S.punch = [punch(), punch()];

  // the dot-matrix printer (the Teleprinter screen, 2026-12-11: "mechanical only"). One machine, so every part
  // shares its modes: needle tips and the head body (steel), the rubber platen (heavily damped), the plastic case,
  // the stepper stators and the gear train. 9 columns a character and 2 blank, DM_CPS characters a second.
  const DM = {
    pin: mset(6, 2500, 7000, 8, 20, 2),
    head: mset(7, 900, 4500, 4, 10, 3),
    plat: mset(6, 250, 1400, 2, 5, 1.5),
    box: mset(6, 120, 700, 4, 10, 1),
    step: mset(6, 500, 2400, 12, 35, 2.5),
    gear: mset(5, 1500, 5000, 8, 20, 3),
  };
  // printing: the pins fire column by column (1-9 of them, now and then none), each strike a needle on the ribbon
  // and platen with the head body and case answering; continuous characters, gated to words by the player
  const dmRun = () =>
    rnd(3, (o, sr, E) => {
      const eP = E(),
        eL = E(),
        eH = E();
      let t = 0.004;
      const dt = 1 / (DM_CPS * 11);
      while (t < 2.96) {
        for (let col = 0; col < 11; col++) {
          const pins = col >= 9 || R() < 0.12 ? 0 : ri(1, 9);
          if (pins) {
            const a = Math.pow(pins, 0.7) / 4;
            pulse(eP, t, 0.00006, a, sr);
            pulse(eL, t, 0.0003, a * 0.8, sr);
            pulse(eH, t + 0.0002, 0.00015, a * 0.35, sr);
          }
          t += dt * (1 + rr(-0.015, 0.015));
        }
      }
      bank(eP, DM.pin, o, sr, 0.5);
      bank(eL, DM.plat, o, sr, 1);
      bank(eH, DM.head, o, sr, 0.9);
      bank(eL, DM.box, o, sr, 0.6);
    });
  S.dmRun = [dmRun(), dmRun()];
  // the carriage stepper and belt under the head as it travels (looped by the player)
  S.dmCarr = rnd(2, (o, sr, E) => {
    const e = E(),
      eb = E(),
      rate = 540;
    for (let t = 0.001; t < 2; t += (1 / rate) * (1 + rr(-0.01, 0.01))) {
      pulse(e, t, 0.0004, rr(0.2, 0.3), sr);
      pulse(eb, t, 0.001, 0.12, sr);
    }
    bank(e, DM.step, o, sr, 0.6);
    bank(eb, DM.box, o, sr, 1);
    scrape(o, 0, 2, sr, 1800, 0.012);
    // ends fade into each other so the loop has no seam
    const L = Math.round(0.02 * sr);
    for (let i = 0; i < L; i++) {
      const k = i / L;
      o[o.length - L + i] = o[o.length - L + i] * (1 - k) + o[i] * k;
    }
  });
  // the moving parts outside the head, damped (2026-12-11): the stepper housings, the gear train and the carriage
  // frame are plastic and rubber-mounted. With the steel stator modes (DM.step, which ring for up to half a second)
  // a run of steps sounded like "dropping some metal balls down a metal tube" (owner), so these knock and buzz
  // instead
  const DMD = {
    motor: mset(6, 250, 1400, 2, 5, 1.5),
    gear: mset(5, 1200, 4000, 3, 7, 3),
    frame: mset(6, 150, 900, 2, 5, 1),
    clack: mset(7, 400, 2800, 2.5, 6, 2.5),
  };
  // the head reaching the end of its line and reversing: the motor brakes (a short dense growl) and the carriage
  // knocks against its belt
  const dmStop = () =>
    rnd(0.08, (o, sr, E) => {
      const e = E(),
        ek = E(),
        d = rr(0.01, 0.016);
      for (let t = 0.001; t < d; t += 1 / rr(900, 1100)) pulse(e, t, 0.0006, 0.05 + 0.25 * (1 - t / d), sr);
      pulse(ek, d, 0.0018, rr(0.7, 1), sr);
      burst(o, d, sr, 0.1, [
        [400, 0.003],
        [900, 0.002],
        [2000, 0.0012],
      ]);
      bank(e, DMD.motor, o, sr, 1);
      bank(ek, DMD.clack, o, sr, 0.8);
      bank(ek, DMD.frame, o, sr, 1.2);
    });
  S.dmStop = [dmStop(), dmStop(), dmStop()];
  // line feed: the platen stepper buzzes through its steps at a steady rate, the gears rattling under it, the
  // paper sliding, the detent holding
  const steps = (o, sr, E, t0, D, rate, ramp, tractor) => {
    const e = E(),
      eg = E(),
      eb = E();
    let i = 0;
    for (let t = t0; t < t0 + D; t += (1 / rate) * (1 + rr(-0.04, 0.04)), i++) {
      const u = Math.min(1, (t - t0) / ramp, (t0 + D - t) / ramp),
        a = rr(0.25, 0.4) * (0.3 + 0.7 * Math.max(0, u));
      pulse(e, t, 0.0007, a, sr);
      pulse(eg, t + rr(0.0004, 0.0012), 0.0002, a * 0.35, sr);
      pulse(eb, t, 0.0012, a * 0.45, sr);
      if (tractor && i % 18 === 0) pulse(eb, t, 0.0008, 0.5, sr);
    }
    pulse(eb, t0 + D + 0.002, 0.002, 0.4, sr);
    bank(e, DMD.motor, o, sr, 1);
    bank(eg, DMD.gear, o, sr, 0.6);
    bank(eb, DMD.frame, o, sr, 1);
  };
  const dmFeed = () =>
    rnd(0.1, (o, sr, E) => {
      const D = rr(0.035, 0.05);
      steps(o, sr, E, 0.002, D, rr(420, 520), 0.008, false);
      scrape(o, 0.003, D + 0.012, sr, 3000, 0.025);
    });
  S.dmFeed = [dmFeed(), dmFeed(), dmFeed()];
  // form feed: the platen runs the page up to its perforation, the tractor pins clicking through the holes, the
  // paper rustling
  const dmFF = () =>
    rnd(0.52, (o, sr, E) => {
      const D = rr(0.36, 0.44);
      steps(o, sr, E, 0.003, D, rr(560, 640), 0.03, true);
      scrape(o, 0.01, D, sr, 2800, 0.05);
      scrape(o, 0.03, D * 0.9, sr, 6000, 0.03);
    });
  S.dmFF = [dmFF(), dmFF()];
  // power-up: the head runs to the left stop and knocks it, backs off a few steps, the platen takes up the slack
  const dmHome = () =>
    rnd(0.6, (o, sr, E) => {
      const D = rr(0.26, 0.34),
        ek = E();
      steps(o, sr, E, 0.004, D, rr(700, 800), 0.06, false);
      pulse(ek, D + 0.006, 0.002, 1, sr);
      burst(o, D + 0.006, sr, 0.2, [
        [500, 0.003],
        [1200, 0.002],
      ]);
      steps(o, sr, E, D + 0.07, 0.04, 400, 0.01, false);
      steps(o, sr, E, D + 0.16, 0.03, 450, 0.008, false);
      scrape(o, 0.01, D, sr, 1600, 0.02);
      bank(ek, DMD.clack, o, sr, 0.8);
      bank(ek, DMD.frame, o, sr, 1.3);
    });
  S.dmHome = [dmHome(), dmHome()];
  // a jam: the carriage stepper stalls (the rotor jumping between detents instead of turning), the pins hammering
  // one spot, then the motor is cut and the head drops back with a knock
  const dmStall = () =>
    rnd(0.62, (o, sr, E) => {
      const e = E(),
        eP = E(),
        eb = E(),
        D = rr(0.3, 0.4);
      for (let t = 0.002; t < D; t += 1 / rr(110, 170)) pulse(e, t, 0.0005, rr(0.15, 0.5), sr);
      for (let t = 0.002; t < D * 0.6; t += 1 / (DM_CPS * 11)) pulse(eP, t, 0.0001, rr(0.2, 0.6), sr);
      pulse(eb, D + 0.01, 0.002, 1, sr);
      pulse(eb, D + 0.03, 0.0015, 0.35, sr);
      bank(e, DMD.motor, o, sr, 1);
      bank(e, DMD.frame, o, sr, 1);
      bank(eP, DM.plat, o, sr, 0.8);
      bank(eP, DM.head, o, sr, 0.5);
      bank(eb, DMD.frame, o, sr, 1.4);
    });
  S.dmStall = [dmStall(), dmStall()];
  // the printer's bell: one strike of a small gong
  S.dmBell = ring(1450, 0);
}
// the dot-matrix printer's characters a second at playback rate 1
export const DM_CPS = 140;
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
