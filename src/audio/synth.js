import { R } from '../core/util.js';
import { AU, J } from './engine.js';

/* ---------- effects ----------
   Built like a sound designer would: every effect is an exciter into a resonant body, radiated through a
   space (the bridge's small console speakers, the command-hall PA, or the cage itself). Contacts, relays and
   latches are pre-rendered from filtered noise; metal uses inharmonic modes; nothing is a bare sine beep,
   and every play varies slightly in pitch, level and timing. */
const SHC = {};
function shp(k) {
  if (SHC[k]) return SHC[k];
  const c = new Float32Array(2048),
    n = Math.tanh(k);
  for (let i = 0; i < 2048; i++) c[i] = Math.tanh((i / 1023.5 - 1) * k) / n;
  return (SHC[k] = c);
}
export function aWS(k) {
  const w = AU.C.createWaveShaper();
  w.curve = shp(k);
  w.oversample = '2x';
  return w;
}
export function aBQ(type, f, q, g) {
  const b = AU.C.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  if (q != null) b.Q.value = q;
  if (g != null) b.gain.value = g;
  return b;
}
export function aGN(v = 0) {
  const g = AU.C.createGain();
  g.gain.value = v;
  return g;
}
export function aOS(type, f) {
  const o = AU.C.createOscillator();
  if (typeof type === 'string') o.type = type;
  else o.setPeriodicWave(type);
  o.frequency.value = f;
  return o;
}
export function aNS(t, brown) {
  const s = AU.C.createBufferSource();
  s.buffer = brown ? AU.bn : AU.nb;
  s.loop = true;
  s.start(t, R() * 1.8);
  return s;
}
export function aCH(...n) {
  for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]);
  return n[n.length - 1];
}
export function aOFF(t, ...s) {
  s.forEach(o => {
    try {
      o.stop(t);
    } catch (e) {}
  });
}
export function aAD(p, t, pk, a, tau) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(pk, t + a);
  p.setTargetAtTime(0, t + a, tau);
}
function aGate(p, t, pk, a, hold, r) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(pk, t + a);
  p.setValueAtTime(pk, t + a + hold);
  p.linearRampToValueAtTime(0, t + a + hold + r);
}
export function smp(buf, t, g, rate, dest) {
  if (!buf) return;
  const s = AU.C.createBufferSource(),
    gn = aGN(g);
  s.buffer = buf;
  s.playbackRate.value = rate || 1;
  s.connect(gn);
  gn.connect(dest || AU.spk);
  s.start(t);
}
// inharmonic modal body: [freq, amp, decay seconds]
function modes(t, list, g, dest) {
  const o = aGN(g);
  o.connect(dest);
  list.forEach(([f, a, d]) => {
    const s = aOS('sine', J(f, 0.012)),
      m = aGN();
    s.connect(m);
    m.connect(o);
    aAD(m.gain, t, a, 0.001, d / 3);
    s.start(t);
    s.stop(t + d * 2.4 + 0.05);
  });
  return o;
}
