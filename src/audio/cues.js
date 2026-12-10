import { R, pick, rr } from '../core/util.js';
import { state } from '../core/state.js';
import { AU, ct } from './engine.js';
import { aGN } from './synth.js';

/* ---------- sound effects cut from the sound-design videos ----------
   tools/sfx/extract.mjs cuts one cue per reference shot into sfx/ (git-ignored and never published: someone else's
   recordings). Each cue belongs to the scenes that draw its shot, and to a category of sfx() calls it can stand in for.
   - A scene with its own cue plays it as the scene comes on, the way each shot in the videos carries its own sound.
   - sfx(name) plays a cue of the name's category, preferring the current scene's own cues.
   - The monitor wall's ambient ticks play short slices of the data cues.
   Without sfx/index.json (the hosted copy, or before extraction) every call stays on the synthesized effects. */
export const CUE = { state: 'off', list: [], buf: new Map() };

// which sfx() names each category can stand in for
export const CAT = {
  alarm: ['alarm', 'alarm3', 'klaxon'],
  error: ['ng', 'fire'],
  stamp: ['stamp', 'ok', 'lock', 'field'],
  glitch: ['stat'],
  collapse: ['down'],
  data: ['blip', 'tick', 'type', 'chatter', 'relay'],
  power: ['charge', 'launch'],
  signal: ['bell', 'radio', 'roar'],
};
const CAT_OF = {};
for (const [c, names] of Object.entries(CAT)) for (const n of names) CAT_OF[n] = c;

// how each sfx() name plays its cue: gain, and an optional slice [min, max] seconds for frequent small events
const SHAPE = {
  alarm: { g: 0.75 },
  alarm3: { g: 0.9 },
  klaxon: { g: 0.9 },
  ng: { g: 0.8 },
  fire: { g: 0.9 },
  stamp: { g: 0.7, cut: [0.5, 0.8] },
  ok: { g: 0.5, cut: [0.25, 0.45] },
  lock: { g: 0.55, cut: [0.3, 0.5] },
  field: { g: 0.6, cut: [0.4, 0.7] },
  stat: { g: 0.45, cut: [0.18, 0.32] },
  down: { g: 0.8 },
  blip: { g: 0.28, cut: [0.06, 0.14] },
  tick: { g: 0.4, cut: [0.08, 0.16] },
  type: { g: 0.25, cut: [0.05, 0.1] },
  chatter: { g: 0.3, cut: [0.2, 0.45] },
  relay: { g: 0.3, cut: [0.1, 0.22] },
  charge: { g: 0.8 },
  launch: { g: 0.85 },
  bell: { g: 0.6, cut: [0.5, 0.9] },
  radio: { g: 0.55, cut: [0.4, 0.7] },
  roar: { g: 0.85 },
};
const SCENE_GAIN = 0.8,
  MAX_VOICES = 6;

function decode(ab) {
  return new Promise((res, rej) => {
    try {
      const p = AU.C.decodeAudioData(ab, res, rej);
      if (p && p.catch) p.catch(rej);
    } catch (e) {
      rej(e);
    }
  });
}
// loads sfx/index.json and every cue it lists; resolves to the number of cues ready
export async function cueLoad(force = false) {
  if (!AU.C || (AU.test && !force) || CUE.state !== 'off') return CUE.list.length;
  CUE.state = 'loading';
  try {
    const r = await fetch('sfx/index.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    const ix = await r.json(); // a host that answers a missing file with a page fails here too
    const got = await Promise.all(
      (ix.cues || []).map(c =>
        fetch('sfx/' + encodeURIComponent(c.file))
          .then(q => (q.ok ? q.arrayBuffer() : Promise.reject(new Error(String(q.status)))))
          .then(decode)
          .then(
            b => [c, b],
            () => null
          )
      )
    );
    for (const g of got)
      if (g) {
        CUE.buf.set(g[0].id, g[1]);
        CUE.list.push({ ...g[0], scenes: g[0].scenes || {} });
      }
  } catch (e) {}
  CUE.state = CUE.list.length ? 'ready' : 'none';
  return CUE.list.length;
}

const live = [];
let sceneVoice = null;
function bus() {
  if (!AU.cue) {
    AU.cue = aGN(1);
    AU.cue.connect(AU.sbus);
  }
  return AU.cue;
}
function stop(v, t = ct()) {
  if (!v || v.done) return;
  v.done = true;
  try {
    v.gn.gain.cancelScheduledValues(t);
    v.gn.gain.setValueAtTime(v.gn.gain.value, t);
    v.gn.gain.linearRampToValueAtTime(0, t + 0.03);
    v.s.stop(t + 0.04);
  } catch (e) {}
}
// one cue, whole or a slice of it; a slice starts at a random point and gets short fades so it never clicks
function play(c, g, cut) {
  const b = CUE.buf.get(c.id);
  if (!b) return null;
  const t = ct(),
    s = AU.C.createBufferSource(),
    gn = aGN(0);
  s.buffer = b;
  s.connect(gn);
  gn.connect(bus());
  let off = 0,
    d = b.duration;
  if (cut) {
    d = Math.min(b.duration, rr(cut[0], cut[1]));
    off = R() * Math.max(0, b.duration - d);
  }
  const f = Math.min(0.012, d / 4);
  gn.gain.setValueAtTime(0, t);
  gn.gain.linearRampToValueAtTime(g, t + (cut ? f : 0.002));
  gn.gain.setValueAtTime(g, t + d - f);
  gn.gain.linearRampToValueAtTime(0, t + d);
  s.start(t, off, d);
  const v = { s, gn, done: false };
  s.onended = () => {
    v.done = true;
    const i = live.indexOf(v);
    if (i >= 0) live.splice(i, 1);
  };
  live.push(v);
  while (live.filter(q => !q.done).length > MAX_VOICES) stop(live.find(q => !q.done));
  return v;
}
const ownCues = (id, snd) =>
  CUE.list.filter(c => {
    const v = c.scenes[id];
    return v && (v === '*' || v === snd);
  });

// a scene comes on: the last scene's sound is cut with the picture, and this scene's own cue plays if it has one
export function cueScene(id, snd) {
  if (CUE.state !== 'ready' || !AU.on || !AU.C) return false;
  stop(sceneVoice);
  sceneVoice = null;
  const own = ownCues(id, snd);
  if (!own.length) return false;
  sceneVoice = play(pick(own), SCENE_GAIN);
  return true;
}
// sfx(name): true when a cue played instead of the synthesized effect
export function cueEvent(name) {
  if (CUE.state !== 'ready') return false;
  const cat = CAT_OF[name];
  if (!cat) return false;
  const pool = CUE.list.filter(c => c.cat === cat);
  if (!pool.length) return false;
  const sc = state.scene,
    own = sc && sc.type === 'ev' ? pool.filter(c => ownCues(sc.id, sc.snd).includes(c)) : [],
    sh = SHAPE[name] || { g: 0.6 };
  play(pick(own.length ? own : pool), sh.g, sh.cut);
  return true;
}
// the monitor wall's background: a short slice of a data or signal cue, quiet
export function cueAmbient() {
  if (CUE.state !== 'ready') return false;
  const pool = CUE.list.filter(c => c.cat === 'data' || c.cat === 'signal');
  if (!pool.length) return false;
  play(pick(pool), rr(0.12, 0.2), [0.15, 0.5]);
  return true;
}
