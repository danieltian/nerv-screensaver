import { R, clamp, pick, ri, rr } from '../core/util.js';
import { AU, J, ct } from './engine.js';
import { aAD, aBQ, aCH, aGN, aNS, aOFF, aOS, aWS, smp } from './synth.js';
import { DM_CPS, hdd, keys, motor } from './mech.js';
import { cueEvent } from './cues.js';

// the dot-matrix printer's line in progress, so a jam can stop it
let prnV = null;
function prnStop(t) {
  if (!prnV) return;
  const v = prnV;
  prnV = null;
  v.g.gain.cancelScheduledValues(t);
  v.g.gain.setTargetAtTime(0, t, 0.004);
  v.srcs.forEach(s => {
    try {
      s.stop(t + 0.05);
    } catch (e) {}
  });
}
export const SFX = {
  // a tally counter advancing (rate follows the caller's value)
  blip: (f = 2200) => {
    const t = ct();
    smp(pick(AU.smp.count), t, 0.26, clamp(f / 2200, 0.7, 1.4) * J(1, 0.03), AU.desk);
  },
  // computers working: a disk seeking, someone typing, a floppy or a stepper stepping, the printer, the card
  // punch, a tape transport
  chatter: () => {
    const t = ct(),
      r = R();
    if (r < 0.28) hdd(t, rr(0.15, 0.5));
    else if (r < 0.55) keys(t, ri(3, 8), 0.9);
    else if (r < 0.66) smp(pick(AU.smp.floppy), t, 0.24, J(1, 0.03), AU.desk);
    else if (r < 0.76) smp(pick(AU.smp.printer), t, 0.2, J(1, 0.02), AU.desk);
    else if (r < 0.85) smp(pick(AU.smp.stepper), t, 0.22, J(1, 0.03), AU.desk);
    else if (r < 0.93) smp(pick(AU.smp.punch), t, 0.2, J(1, 0.02), AU.desk);
    else smp(pick(AU.smp.tape), t, 0.22, J(1, 0.02), AU.desk);
  },
  type: () => {
    const t = ct();
    smp(R() < 0.1 ? pick(AU.smp.space) : pick(AU.smp.key), t, 0.22 * J(1, 0.2), J(1, 0.015), AU.desk);
  },
  // countdown: the counter wheel; the last seconds add the AC buzzer
  tick: hi => {
    const t = ct();
    smp(R() < 0.12 ? pick(AU.smp.roll) : pick(AU.smp.count), t, 0.32, J(1, 0.02), AU.desk);
    if (hi) smp(pick(AU.smp.buzz), t + 0.03, 0.2, J(1, 0.01), AU.desk);
  },
  // approve: a toggle thrown and the relays it drives pulling in
  ok: () => {
    const t = ct();
    smp(pick(AU.smp.toggle), t, 0.38, J(1, 0.03), AU.desk);
    smp(pick(AU.smp.relay), t + rr(0.006, 0.012), 0.2, J(1, 0.03), AU.desk);
    smp(pick(AU.smp.relay), t + rr(0.02, 0.05), 0.15, J(1, 0.03), AU.desk);
  },
  // reject: two blasts of the AC buzzer
  ng: () => {
    const t = ct();
    smp(pick(AU.smp.toggle), t, 0.2, 0.85, AU.desk);
    smp(AU.smp.buzz[0], t + 0.02, 0.3, 1, AU.desk);
    smp(AU.smp.buzz[1], t + 0.22, 0.3, 1, AU.desk);
  },
  // alert: the electric alarm bell
  alarm: () => {
    smp(pick(AU.smp.bellRing), ct(), 0.13, J(1, 0.003), AU.pa);
  },
  // klaxon horn blasts
  alarm3: () => {
    const t = ct();
    for (let k = 0; k < 3; k++) smp(pick(AU.smp.horn), t + k * 0.82, 0.17, J(1, 0.01), AU.pa);
  },
  // motor siren
  klaxon: () => {
    smp(AU.smp.siren, ct(), 0.15, J(1, 0.01), AU.pa);
  },
  // decision: a knife switch thrown home
  stamp: () => {
    smp(pick(AU.smp.knife), ct(), 0.5, J(1, 0.02), AU.room);
  },
  // screen change: the monitor's rotary selector clunks two detents, a breath of static
  stat: () => {
    const t = ct();
    smp(pick(AU.smp.detent), t, 0.32, J(1, 0.03), AU.desk);
    smp(pick(AU.smp.detent), t + rr(0.06, 0.09), 0.28, J(0.96, 0.03), AU.desk);
    const n = aNS(t),
      b = aBQ('bandpass', 1800, 0.8),
      g = aGN();
    aCH(n, b, g, AU.spk);
    g.gain.setValueAtTime(0, t + 0.02);
    for (let q = t + 0.02; q < t + 0.11; q += rr(0.01, 0.02)) g.gain.setValueAtTime(rr(0.01, 0.05), q);
    g.gain.setValueAtTime(0, t + 0.11);
    aOFF(t + 0.15, n);
  },
  // target lock: a connector seated home, a counter step
  lock: () => {
    const t = ct();
    smp(pick(AU.smp.plug), t, 0.44, J(1, 0.03), AU.desk);
    smp(pick(AU.smp.count), t + 0.17, 0.22, 1.1, AU.desk);
  },
  // power transfer for the rifle: a knife switch, a motor-generator winding up, relay banks closing faster and faster, arcing at the end
  charge: (d = 8) => {
    const t = ct();
    smp(pick(AU.smp.knife), t, 0.35, 0.9, AU.room);
    motor(t + 0.1, d, 3, 70, 0.9, AU.room);
    for (let q = t + 0.4, i = 0; q < t + d - 0.1; q += Math.max(0.12, 0.5 - i * 0.025), i++)
      smp(pick(AU.smp.relay), q, 0.1 + i * 0.007, J(0.9, 0.05), AU.room);
    smp(AU.smp.arc, t + d - 0.45, 0.22, 1, AU.room);
  },
  // discharge: contactors slam, the arc cracks, the impact, debris rattling down, the generator spinning down
  fire: () => {
    const t = ct();
    smp(pick(AU.smp.knife), t, 0.42, 0.7, AU.room);
    smp(pick(AU.smp.impact), t + 0.01, 0.6, J(1, 0.03), AU.room);
    smp(AU.smp.arc, t, 0.32, 1, AU.room);
    for (let i = 0; i < 6; i++) smp(pick(AU.smp.clank), t + rr(0.3, 1.4), rr(0.06, 0.14), J(1.1, 0.2), AU.room);
    motor(t + 0.2, 2.4, 60, 1, 0.5, AU.room);
  },
  // A.T. Field: a relay bank and contactor dropping in with a burst of transformer buzz
  field: () => {
    const t = ct();
    smp(pick(AU.smp.relay), t, 0.22, 0.6, AU.room);
    smp(pick(AU.smp.relay), t + 0.012, 0.2, 0.55, AU.room);
    smp(AU.smp.latch, t + 0.02, 0.3, 0.8, AU.room);
    smp(pick(AU.smp.buzz), t + 0.03, 0.14, 0.8, AU.room);
  },
  // bell for the Sephirot: one strike of the gong, pitched
  bell: (f = 880) => {
    smp(AU.smp.bellOne, ct(), 0.32, clamp(f / 650, 0.4, 3), AU.room);
  },
  // intercom: the handset lifted off its cradle, the line keying up, hiss, squelch tail
  radio: () => {
    const t = ct(),
      D = rr(0.28, 0.5);
    smp(AU.smp.toggle[2], t, 0.16, 1.3, AU.desk);
    smp(pick(AU.smp.detent), t + 0.02, 0.14, 0.7, AU.desk);
    smp(AU.smp.relay[1], t + 0.05, 0.14, 1.1, AU.spk);
    const n = aNS(t),
      hp = aBQ('highpass', 1000, 0.7),
      g = aGN();
    aCH(n, hp, g, AU.line);
    g.gain.setValueAtTime(0, t + 0.05);
    g.gain.linearRampToValueAtTime(0.15, t + 0.053);
    g.gain.setValueAtTime(0.15, t + 0.08);
    g.gain.linearRampToValueAtTime(0.025, t + 0.1);
    g.gain.setValueAtTime(0.025, t + D);
    g.gain.linearRampToValueAtTime(0.17, t + D + 0.005);
    g.gain.setValueAtTime(0.17, t + D + 0.06);
    g.gain.linearRampToValueAtTime(0, t + D + 0.062);
    aOFF(t + D + 0.1, n);
  },
  // power-down: the breaker trips, motors and disks spin down, the tube collapses, relays drop out
  down: () => {
    const t = ct();
    smp(AU.smp.trip, t, 0.45, 1, AU.room);
    smp(AU.smp.latch, t + 0.01, 0.35, 0.75, AU.room);
    motor(t, 2.6, 55, 1, 0.8, AU.room);
    smp(AU.smp.thump, t + 0.05, 0.5, 1, AU.room);
    for (let i = 0; i < 6; i++)
      smp(pick(AU.smp.relayOff), t + 0.3 + Math.pow(R(), 0.7) * 1.6, rr(0.06, 0.12), J(0.9, 0.05), AU.desk);
  },
  // creature: glottal source with jitter and a subharmonic growl through a morphing vocal tract, layered at four sizes
  roar: () => {
    const t = ct(),
      D = 2.6,
      out = aGN(),
      w = aWS(5);
    out.connect(AU.room);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.14, t + 0.12);
    out.gain.setValueAtTime(0.14, t + D * 0.6);
    out.gain.setTargetAtTime(0, t + D * 0.6, 0.35);
    [
      [0.5, 0, 0.6],
      [0.71, 0.03, 0.7],
      [1, 0.05, 1],
      [1.33, 0.02, 0.4],
    ].forEach(([r, dl, a]) => {
      const s = t + dl,
        f0 = 45 * r,
        g = aOS(AU.pw.glot, f0),
        sub = aOS(AU.pw.glot, f0 / 2),
        sg = aGN(),
        src = aGN(a),
        jn = aNS(s),
        jl = aBQ('lowpass', 20, 0.7),
        jg = aGN(60),
        nz = aNS(s),
        nzg = aGN(0.4);
      g.frequency.setValueAtTime(f0, s);
      g.frequency.linearRampToValueAtTime(95 * r, s + D * 0.35);
      g.frequency.linearRampToValueAtTime(f0 * 0.85, s + D);
      sub.frequency.setValueAtTime(f0 / 2, s);
      sub.frequency.linearRampToValueAtTime(47.5 * r, s + D * 0.35);
      sub.frequency.linearRampToValueAtTime(f0 * 0.42, s + D);
      sg.gain.setValueAtTime(0, s);
      sg.gain.linearRampToValueAtTime(0.3, s + D * 0.35);
      sg.gain.linearRampToValueAtTime(0, s + D);
      aCH(jn, jl, jg);
      jg.connect(g.detune);
      jg.connect(sub.detune);
      g.connect(src);
      aCH(sub, sg, src);
      aCH(nz, nzg, src);
      [
        [155, 355, 8],
        [435, 550, 10],
        [1125, 1320, 12],
      ].forEach(([fa, fb, q]) => {
        const b = aBQ('bandpass', fa * r, q);
        b.frequency.setValueAtTime(fa * r, s);
        b.frequency.linearRampToValueAtTime(fb * r, s + D * 0.35);
        b.frequency.linearRampToValueAtTime(fa * r, s + D);
        aCH(src, b, w);
      });
      g.start(s);
      sub.start(s);
      aOFF(s + D + 0.1, g, sub, jn, nz);
    });
    w.connect(out);
    const sb = aNS(t, true),
      sl = aBQ('lowpass', 80, 0.7),
      sbg = aGN();
    aCH(sb, sl, sbg, out);
    aAD(sbg.gain, t, 0.6, 0.15, 0.8);
    aOFF(t + D + 0.5, sb);
    const sd = AU.C.createDelay(1),
      sdg = aGN(0.28);
    sd.delayTime.value = 0.25;
    out.connect(sd);
    sd.connect(sdg);
    sdg.connect(AU.room);
  },
  // EVA lift-off: the freight lift, then the gate
  launch: () => {
    const t = ct();
    smp(AU.smp.lift, t, 0.55, J(1, 0.02), AU.room);
    smp(pick(AU.smp.clank), t + 3.9, 0.35, 1, AU.room);
    smp(pick(AU.smp.clank), t + 4.25, 0.25, 1.1, AU.room);
  },
  // one relay (route switching)
  relay: () => {
    const t = ct();
    smp(R() < 0.5 ? pick(AU.smp.relay) : pick(AU.smp.relayOff), t, 0.2, J(1, 0.04), AU.desk);
  },
  // the newer machinery (2026-12-11), also run under the scenes' sound by machinery.js
  servo: () => smp(pick(AU.smp.servo), ct(), 0.26, J(1, 0.04), AU.desk),
  stepper: () => smp(pick(AU.smp.stepper), ct(), 0.24, J(1, 0.03), AU.desk),
  hydraulic: () => smp(pick(AU.smp.hydra), ct(), 0.34, J(1, 0.03), AU.room),
  ratchet: () => smp(pick(AU.smp.ratchet), ct(), 0.24, J(1, 0.04), AU.desk),
  fan: () => smp(pick(AU.smp.fan), ct(), 0.2, J(1, 0.03), AU.room),
  tape: () => smp(pick(AU.smp.tape), ct(), 0.24, J(1, 0.02), AU.desk),
  punch: () => smp(pick(AU.smp.punch), ct(), 0.22, J(1, 0.02), AU.desk),
  // the dot-matrix printer, driven line by line by the Teleprinter screen (mechanical only, 2026-12-11).
  // One line: the head and carriage travel for d seconds at cps characters a second, the pins firing only over
  // the runs of characters (runs: [[from, to], …] in seconds), panned from p0 to p1 along the rail; the carriage
  // knocks at the end of the line
  printLine: (d = 0.3, cps = DM_CPS, runs = null, p0 = -0.3, p1 = 0.3) => {
    const t = ct(),
      C = AU.C;
    prnStop(t);
    const out = aGN(1),
      pan = C.createStereoPanner ? C.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(clamp(p0, -1, 1), t);
      pan.pan.linearRampToValueAtTime(clamp(p1, -1, 1), t + d);
      out.connect(pan);
      pan.connect(AU.desk);
    } else out.connect(AU.desk);
    const rate = clamp(cps / DM_CPS, 0.8, 1.25),
      s = C.createBufferSource(),
      g = aGN(0);
    s.buffer = pick(AU.smp.dmRun);
    s.playbackRate.value = rate;
    s.connect(g);
    g.connect(out);
    for (const [a, b] of runs || [[0, d * 0.85]]) {
      g.gain.setTargetAtTime(0.55, t + a, 0.0008);
      g.gain.setTargetAtTime(0, t + b, 0.0015);
    }
    s.start(t, rr(0, Math.max(0, s.buffer.duration - d * rate - 0.05)));
    s.stop(t + d + 0.05);
    const c = C.createBufferSource(),
      cg = aGN(0);
    c.buffer = AU.smp.dmCarr;
    c.loop = true;
    c.connect(cg);
    cg.connect(out);
    cg.gain.setValueAtTime(0, t);
    cg.gain.linearRampToValueAtTime(0.15, t + 0.015);
    cg.gain.setValueAtTime(0.15, t + Math.max(0.016, d - 0.03));
    cg.gain.linearRampToValueAtTime(0, t + d);
    c.start(t, rr(0, 1.5));
    c.stop(t + d + 0.05);
    const k = C.createBufferSource(),
      kg = aGN(0.3);
    k.buffer = pick(AU.smp.dmStop);
    k.playbackRate.value = J(1, 0.03);
    k.connect(kg);
    kg.connect(out);
    k.start(t + Math.max(0, d - 0.03));
    prnV = { g: out, srcs: [s, c, k] };
  },
  lineFeed: () => smp(pick(AU.smp.dmFeed), ct(), 0.34, J(1, 0.03), AU.desk),
  formFeed: () => smp(pick(AU.smp.dmFF), ct(), 0.42, J(1, 0.02), AU.desk),
  headHome: () => smp(pick(AU.smp.dmHome), ct(), 0.4, J(1, 0.02), AU.desk),
  // a jam: the line stops where it is, the carriage stalls, the bell rings n times from dl seconds
  printJam: (n = 2, dl = 0.45) => {
    const t = ct();
    prnStop(t);
    smp(pick(AU.smp.dmStall), t, 0.45, J(1, 0.02), AU.desk);
    for (let k = 0; k < n; k++) smp(AU.smp.dmBell, t + dl + k * 0.34, 0.18, J(1, 0.004), AU.desk);
  },
  // the ON LINE key: its switch, and the platen taking up the paper
  printOnline: () => {
    const t = ct();
    smp(pick(AU.smp.toggle), t, 0.36, J(1.1, 0.03), AU.desk);
    smp(pick(AU.smp.dmFeed), t + 0.06, 0.18, J(1, 0.03), AU.desk);
  },
};
export function sfx(k, ...a) {
  if (!AU.on || !AU.C || AU.hush || document.hidden) return;
  if (!AU.test && AU.C.state !== 'running') return;
  try {
    if (cueEvent(k)) return; // the sound-design videos' own effect, when sfx/ has been extracted
    SFX[k](...a);
  } catch (e) {}
}
const sfxLast = {};
export function chatS(k, ...a) {
  if (AU.hush) return; // a preview drawing: don't let it use up the rate limit either
  const t = performance.now();
  if (t - (sfxLast[k] || 0) < (k === 'chatter' ? 700 : 190)) return;
  sfxLast[k] = t;
  sfx(k, ...a);
}
