import { R, clamp, pick } from '../core/util.js';
import { AU, J, ct } from './engine.js';
import { aBQ, aCH, aGN, smp } from './synth.js';
import { BANDS, PROFILE } from './profile.js';

/* ---------- the machine room under the scenes' sound ----------
   The owner (2026-12-11): "combine some generated sound effects with the extracted ones for some variety …
   there's a lack of mechanical sounds." While a scene's bed of cut effects plays (cues.js), synthesized machinery
   runs under it: relays, counters, keys, disks, steppers, servos, ratchets, valves, fans, tape, the punch and the
   printer (mech.js). Every choice follows the bed's categories, from the profile of the cut effects (profile.js):
   - what: a pool of mechanisms per category (data → keys, disks, counters, printer; power → servos, steppers, fan,
     valve; stamp → latches, detents, plugs …);
   - how often: an eighth of the category's transients a second (the cues run at 7–11), so about one mechanism a
     second, Poisson-timed;
   - how it sounds: an EQ that leans the machinery the way the category's cues lean against the whole library (a
     low shelf from the 63–250 Hz bands, a peak at the strongest of the 500 Hz–2 kHz bands, a high shelf from the
     4–8 kHz bands), so it sits inside the cues' colour instead of on top of it.
   The layer runs 10–14 dB under the bed, starts and stops with it, and is quieter still under the monitor wall. */
const POOL = {
  data: ['key', 'seek', 'count', 'relay', 'printer', 'punch', 'stepper', 'floppy', 'tape'],
  power: ['servo', 'relay', 'stepper', 'fan', 'hydra', 'latch', 'ratchet'],
  stamp: ['latch', 'relay', 'detent', 'plug', 'toggle', 'ratchet'],
  error: ['relay', 'relayOff', 'toggle', 'latch', 'stepper', 'buzz'],
  alarm: ['relay', 'servo', 'latch', 'stepper'],
  signal: ['servo', 'tape', 'stepper', 'seek', 'fan', 'detent'],
  collapse: ['clank', 'relayOff', 'thump', 'ratchet', 'hydra'],
  glitch: ['relay', 'detent', 'toggle'],
};
// each mechanism's level in the layer (its buffers are normalised to the same peak)
const GAIN = {
  key: 0.11,
  seek: 0.1,
  count: 0.12,
  relay: 0.1,
  relayOff: 0.09,
  printer: 0.07,
  punch: 0.08,
  stepper: 0.1,
  floppy: 0.07,
  tape: 0.09,
  servo: 0.11,
  fan: 0.08,
  hydra: 0.12,
  latch: 0.11,
  latch2: 0.11,
  ratchet: 0.1,
  detent: 0.1,
  plug: 0.1,
  toggle: 0.1,
  buzz: 0.05,
  clank: 0.08,
  thump: 0.12,
};
const buf = k => {
  const v = AU.smp && AU.smp[k];
  return Array.isArray(v) ? pick(v) : v;
};
// the blend of the bed's categories: pool, rate and EQ, weighted by how many of the bed's cues are in each
function blend(cats) {
  const w = {};
  for (const c of cats) if (PROFILE[c] && POOL[c]) w[c] = (w[c] || 0) + 1;
  const ks = Object.keys(w),
    n = ks.reduce((a, k) => a + w[k], 0);
  if (!n) return null;
  const eq = BANDS.map((_, i) => ks.reduce((a, k) => a + PROFILE[k].eq[i] * w[k], 0) / n),
    rate = ks.reduce((a, k) => a + PROFILE[k].rate * w[k], 0) / n,
    pool = ks.flatMap(k => Array(w[k]).fill(POOL[k]).flat());
  return { eq, rate: clamp(rate / 8, 0.4, 1.6), pool };
}
// low shelf, the strongest mid band as a peak, high shelf (each within ±6 dB)
function chain(eq, level) {
  const lo = clamp((eq[0] + eq[1] + eq[2]) / 3, -6, 6),
    hi = clamp((eq[6] + eq[7]) / 2, -6, 6);
  let mi = 3;
  for (let i = 4; i <= 5; i++) if (Math.abs(eq[i]) > Math.abs(eq[mi])) mi = i;
  const input = aGN(level),
    ls = aBQ('lowshelf', 200, 0.7, lo),
    pk = aBQ('peaking', BANDS[mi], 1, clamp(eq[mi], -6, 6)),
    hs = aBQ('highshelf', 4000, 0.7, hi),
    out = aGN(1);
  aCH(input, ls, pk, hs, out);
  out.connect(AU.desk);
  return { input, out };
}
let run = null;
// fire mechanisms from the blend between t0 and t1 (context time)
function plan(r, t0, t1) {
  while (r.next < t1) {
    if (r.next >= t0) {
      const k = pick(r.mix.pool),
        b = buf(k);
      if (b) smp(b, r.next, (GAIN[k] || 0.1) * J(1, 0.25), J(1, 0.04), r.ch.input);
    }
    r.next += -Math.log(1 - R() * 0.999) / r.mix.rate;
  }
}
// start the layer for a bed made of cues of these categories; quiet scales it (the monitor wall's bed is quiet)
export function machineryStart(cats, quiet = 1) {
  machineryStop();
  if (!AU.C || !AU.smp || !AU.smp.servo) return;
  const mix = blend(cats);
  if (!mix) return;
  const r = { mix, ch: chain(mix.eq, 1.3 * quiet), next: ct() + 0.4 + R() * 0.6, tok: {} };
  run = r;
  // the test renders offline: plan the first stretch at once; the show plans a second ahead, twice a second
  if (AU.test) return plan(r, ct(), ct() + 5);
  const tick = () => {
    if (run !== r) return;
    if (!document.hidden && AU.on) plan(r, ct(), ct() + 1.1);
    else r.next = Math.max(r.next, ct() + 0.5);
    r.timer = setTimeout(tick, 500);
  };
  tick();
}
export function machineryStop() {
  if (!run) return;
  const r = run;
  run = null;
  clearTimeout(r.timer);
  const t = ct();
  try {
    r.ch.input.gain.cancelScheduledValues(t);
    r.ch.input.gain.setTargetAtTime(0, t, 0.04);
  } catch (e) {}
  if (!AU.test)
    setTimeout(() => {
      try {
        r.ch.out.disconnect();
      } catch (e) {}
    }, 2500);
}
