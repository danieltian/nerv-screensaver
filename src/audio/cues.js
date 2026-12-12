import { R, pick, rr, shuffle } from '../core/util.js';
import { state } from '../core/state.js';
import { AU, ct } from './engine.js';
import { machineryStart, machineryStop } from './machinery.js';
import { musSettled } from './music.js';
import { aGN } from './synth.js';

/* ---------- sound effects cut from the sound-design videos ----------
   tools/sfx/extract.mjs cuts one cue per reference shot into sfx/ (deployed to GitHub Pages, left out of the claude.ai
   copy). Each cue belongs to the scenes that draw its shot, and to a category of sfx() calls it can stand in for.
   - Every scene has a bed: its own cues joined end to end and looped without a seam for as long as the scene is on
     screen. The videos cut every 0.5–2.4 s, so a shot's sound alone is far shorter than one of our scenes (6–13 s).
     The first cue plays whole, with the hit of its cut; the loop then skips that hit.
   - Scenes with no shot in the videos borrow the cues of the screens most like them (KIN); the monitor wall's bed is
     a few data cues, quiet. Title, SEELE and Instrumentality stay with the music.
   - sfx(name) plays a cue of the name's category, unless the bed already holds that category (it carries the sound).
   Without sfx/index.json (the claude.ai copy, or before extraction) every call stays on the synthesized effects.
   Loading: each cue comes as Ogg Opus (a tenth of the WAV's size; tools/sfx/compress.mjs) where the browser plays
   Opus, else as the WAV, which is also the fallback when a decode fails. The index arrives first; then the cues of
   the scene on screen, at once and at high priority; then, once the music is in (music.js, musSettled), all the
   others in the background, a few at a time at low priority. A scene whose cues have not arrived yet asks for them
   and starts its bed when they come. CUE.list holds the cues that have arrived; ALL, every cue in the index. */
export const CUE = { state: 'off', list: [], buf: new Map() };
let ALL = [];
const OPUS = (() => {
    try {
      return !!new Audio().canPlayType('audio/ogg; codecs=opus');
    } catch (e) {
      return false;
    }
  })(),
  LANES = 4; // cues fetched at once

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
const SCENE_GAIN = 0.8, // the bed's first cue, the hit of the cut
  BED_GAIN = 0.6, // the bed once it loops
  DASH_GAIN = 0.2, // the monitor wall's bed
  MAX_VOICES = 6, // event voices; the bed is never stolen
  XF = 0.03, // crossfade between the cues of a bed, s
  SKIP = 0.15, // the loop starts this far into the first cue, past the hit of its cut, s
  SEAM = 0.06; // crossfade at the loop point, s
// scenes with no shot in the sound-design videos borrow the cues of the screens most like them
const KIN = {
  activate: ['sysboot', 'syncbars'],
  yashima: ['atproject', 'reserve'],
  bloodtype: ['pattern', 'angel'],
  solenoid: ['harmonics', 'fieldlines'],
  energy: ['reserve', 'harmonics'],
  fuel: ['reserve', 'levelwall'],
  intruder: ['trace', 'hexemerg'],
  coolant: ['levelwall', 'schematic'],
  logic: ['magi', 'netmap'],
  genetic: ['pattern', 'neuron'],
  mentox: ['psycho', 'syncbars'],
  torus: ['net3d', 'fieldlines'],
  capture: ['trace', 'atproject'],
  decon: ['levelwall', 'slots'],
  life: ['battery', 'syncbars'],
  plugdepth: ['levelwall', 'battery'],
  restraint: ['slots', 'sysboot'],
  orbit: ['terrain', 'netmap'],
  blast: ['topo', 'hexemerg'],
  geofront: ['levelwall', 'terrain'],
  selfdestruct: ['magi', 'danger'],
  seismic: ['brain', 'fieldlines'],
  catapult: ['netmap', 'sysboot'],
  radar: ['terrain', 'trace'],
  sonar: ['brain', 'harmonics'],
  shelters: ['slots', 'sysboot'],
  recon: ['topo', 'trace'],
  thermal: ['pattern', 'topo'],
  bulkhead: ['protect', 'hexemerg'],
  turrets: ['danger', 'reserve'],
  lissajous: ['harmonics', 'brain'],
  cityshift: ['levelwall', 'slots'],
  weather: ['terrain', 'topo'],
  comms: ['netmap', 'sysboot'],
  cardio: ['syncbars', 'brain'],
  horizon: ['terrain', 'trace'],
  bakelite: ['levelwall', 'reserve'],
  cable: ['battery', 'reserve'],
  freight: ['slots', 'levelwall'],
  jamming: ['netmap', 'trace'],
  satlink: ['trace', 'terrain'],
  traffic: ['topo', 'slots'],
  grid: ['reserve', 'battery'],
  perimeter: ['trace', 'hexemerg'],
  spectrum: ['pattern', 'brain'],
  chrono: ['sysboot', 'magi'],
  airlock: ['levelwall', 'reserve'],
  crane: ['slots', 'levelwall'],
  vault: ['magi', 'protect'],
  radiation: ['trace', 'topo'],
  lifesupport: ['syncbars', 'battery'],
  tapelib: ['dump', 'sysboot'],
  analyzer: ['slots', 'levelwall'],
  access: ['deleted', 'multinom'],
  firesupp: ['schematic', 'reserve'],
  selftest: ['net3d', 'topo'],
};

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
// the load queue: cue entries still to fetch (todo) and being fetched (fly); `now` holds the ids wanted at once,
// ahead of the background; `waits`, the scenes waiting on cues
const Q = { todo: [], fly: new Set(), now: new Set(), bg: false, done: null, waits: [] },
  pending = id => Q.fly.has(id) || Q.todo.some(c => c.id === id);
function fetchCue(c) {
  const pri = Q.now.has(c.id) ? 'high' : 'low',
    get = f =>
      fetch('sfx/' + encodeURIComponent(f), { priority: pri })
        .then(q => (q.ok ? q.arrayBuffer() : Promise.reject(new Error(String(q.status)))))
        .then(decode);
  return (OPUS && c.ogg ? get(c.ogg).catch(() => get(c.file)) : get(c.file)).then(
    b => {
      CUE.buf.set(c.id, b);
      CUE.list.push(c);
    },
    () => {}
  );
}
function pump() {
  while (Q.fly.size < LANES) {
    let i = Q.todo.findIndex(c => Q.now.has(c.id));
    if (i < 0 && Q.bg) i = 0;
    if (i < 0 || !Q.todo.length) break;
    const [c] = Q.todo.splice(i, 1);
    Q.fly.add(c.id);
    fetchCue(c).then(() => {
      Q.fly.delete(c.id);
      Q.now.delete(c.id);
      // a scene waiting on its cues starts its bed once they have all come in (or failed)
      Q.waits = Q.waits.filter(w => (w.ids.some(pending) ? true : (w.go(), false)));
      pump();
    });
  }
  if (!Q.fly.size && !Q.todo.length && Q.done) {
    Q.done(CUE.list.length);
    Q.done = null;
  }
}
// fetch these cues ahead of the background, then call go
function want(cues, go) {
  const ids = cues.map(c => c.id).filter(pending);
  if (!ids.length) return go();
  for (const id of ids) Q.now.add(id);
  Q.waits.push({ ids, go });
  pump();
}
// loads sfx/index.json, then the cues as above. Resolves once every cue has arrived (the audio test awaits that;
// the app does not), to the number of cues ready.
export async function cueLoad(force = false) {
  if (!AU.C || (AU.test && !force) || CUE.state !== 'off') return CUE.list.length;
  CUE.state = 'loading';
  try {
    const r = await fetch('sfx/index.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    const ix = await r.json(); // a host that answers a missing file with a page fails here too
    ALL = (ix.cues || []).map(c => ({ ...c, scenes: c.scenes || {} }));
  } catch (e) {}
  if (!ALL.length) {
    CUE.state = 'none';
    return 0;
  }
  CUE.state = 'ready';
  Q.todo = ALL.slice();
  const all = new Promise(r => (Q.done = r));
  // the scene already on screen asks for its cues first, and gets its bed when they arrive
  const sc = state.scene;
  if (!AU.test && sc) cueScene(sc.type === 'ev' ? sc.id : 'dash', sc.snd);
  // the rest once the music is in (at most 20 s from now); a test loads everything at once
  Promise.race([
    AU.test || force ? null : musSettled,
    new Promise(r => setTimeout(r, AU.test || force ? 0 : 20000)),
  ]).then(() => {
    Q.bg = true;
    pump();
  });
  pump();
  return all;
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
// screens whose own cues are too few for a bed also take these screens' cues: Decryption kept only a hum once
// its horn cue went (owner, 2026-12-11: the klaxon gone, "not the rest"), so the boot log's computer chatter joins it
const ALSO = { cipher: ['sysboot'] };
// a scene's own cues: those of its variant, else any of the scene's, else those of its KIN screens (from the whole
// index, arrived or not)
function sceneCues(id, snd) {
  const of = (sid, exact) =>
    ALL.filter(c => {
      const v = c.scenes[sid];
      return v && (!exact || v === '*' || v === snd);
    });
  let own = of(id, true);
  if (!own.length) own = of(id, false);
  if (!own.length && KIN[id]) own = [...new Set(KIN[id].flatMap(k => of(k, false)))];
  if (ALSO[id]) own = [...new Set([...own, ...ALSO[id].flatMap(k => of(k, false))])];
  return own;
}

// joins cues end to end with short equal-power crossfades, then folds the end into the loop start so the loop
// [a, end) plays without a seam. Returns { buf, a, first, cues } (a and first in seconds), or null.
export function cueBed(cues) {
  const bs = cues.map(c => CUE.buf.get(c.id)).filter(Boolean);
  if (!bs.length || !AU.C) return null;
  const sr = bs[0].sampleRate,
    x = Math.round(XF * sr),
    n = bs.reduce((s, b) => s + b.length, 0) - x * (bs.length - 1),
    out = AU.C.createBuffer(2, n, sr),
    a = Math.min(Math.round(SKIP * sr), Math.floor(bs[0].length * 0.2)),
    xl = Math.max(1, Math.min(a, Math.round(SEAM * sr), Math.floor((n - a) / 3)));
  for (let ch = 0; ch < 2; ch++) {
    const o = out.getChannelData(ch);
    let pos = 0;
    bs.forEach((b, j) => {
      const d = b.getChannelData(Math.min(ch, b.numberOfChannels - 1)),
        L = d.length;
      for (let i = 0; i < L; i++) {
        let v = d[i];
        if (j > 0 && i < x) v *= Math.sin(((i / x) * Math.PI) / 2);
        if (j < bs.length - 1 && i >= L - x) v *= Math.cos((((i - (L - x)) / x) * Math.PI) / 2);
        o[pos + i] += v;
      }
      pos += L - x;
    });
    // the last xl samples fade into the xl samples just before a, so the jump from the end back to a continues
    // the signal exactly where it would have gone on
    for (let i = 0; i < xl; i++) {
      const k = ((i + 0.5) / xl) * (Math.PI / 2),
        e = n - xl + i;
      o[e] = o[e] * Math.cos(k) + o[a - xl + i] * Math.sin(k);
    }
  }
  return { buf: out, a: a / sr, first: bs[0].duration, cues };
}
function playBed(bed, g0, g1) {
  const t = ct(),
    s = AU.C.createBufferSource(),
    gn = aGN(0);
  s.buffer = bed.buf;
  s.loop = true;
  s.loopStart = bed.a;
  s.loopEnd = bed.buf.duration;
  s.connect(gn);
  gn.connect(bus());
  gn.gain.setValueAtTime(0, t);
  gn.gain.linearRampToValueAtTime(g0, t + 0.002);
  if (g1 !== g0) {
    gn.gain.setValueAtTime(g0, t + bed.first);
    gn.gain.linearRampToValueAtTime(g1, t + bed.first + 0.6);
  }
  s.start(t);
  return { s, gn, done: false, cues: bed.cues, t0: t, bed };
}

// a scene comes on: the last scene's sound is cut with the picture, and this scene's bed starts and loops until
// the next scene comes on
let sceneTok = null;
// screens whose sound is their own machine only, with no cut cues and no machinery layer: the Teleprinter is a
// dot-matrix printer (owner, 2026-12-11: "the sound should be mechanical only")
const MECH_ONLY = new Set(['teletype']);
let mechOnly = false;
export function cueScene(id, snd) {
  mechOnly = MECH_ONLY.has(id);
  if (CUE.state !== 'ready' || !AU.on || !AU.C) return false;
  stop(sceneVoice);
  sceneVoice = null;
  machineryStop();
  if (mechOnly) return false;
  const dash = id === 'dash',
    pool = dash ? ALL.filter(c => c.cat === 'data') : sceneCues(id, snd);
  if (!pool.length) return false;
  const order = shuffle(pool.slice()).slice(0, dash ? 5 : 6),
    tok = (sceneTok = {}),
    start = () => {
      if (sceneTok !== tok || sceneVoice || !AU.on) return; // another scene has come on meanwhile
      const got = order.filter(c => CUE.buf.has(c.id)),
        bed = cueBed(got);
      if (!bed) return;
      sceneVoice = dash ? playBed(bed, DASH_GAIN, DASH_GAIN) : playBed(bed, SCENE_GAIN, BED_GAIN);
      CUE.bed = { id, cues: got.map(c => c.id), dur: bed.buf.duration, loop: bed.buf.duration - bed.a, bed };
      // synthesized machinery under it, following its categories (machinery.js)
      machineryStart(
        got.map(c => c.cat),
        dash ? 0.4 : 1
      );
    };
  // cues that haven't arrived yet are fetched first; the bed starts when they're in. True when the bed plays or
  // waits for its cues.
  want(order, start);
  return !!sceneVoice || order.some(c => pending(c.id));
}
const bedHas = cat => sceneVoice && !sceneVoice.done && sceneVoice.cues.some(c => c.cat === cat);
// how often an sfx() name plays its synthesized mechanism instead of a cut cue (2026-12-11, for variety and more
// mechanical sound): the mechanical names about half the time, the alarms and voices now and then
const SYNTH = {
  relay: 0.75,
  type: 0.7,
  chatter: 0.6,
  tick: 0.55,
  blip: 0.5,
  lock: 0.5,
  ok: 0.5,
  launch: 0.5,
  field: 0.45,
  stamp: 0.4,
  charge: 0.4,
  down: 0.4,
  fire: 0.3,
  ng: 0.25,
  klaxon: 0.25,
  alarm: 0.2,
  alarm3: 0.2,
  radio: 0.2,
  stat: 0.15,
  bell: 0.15,
  roar: 0.1,
};
// sfx(name): true when a cue played instead of the synthesized effect, or when the bed already carries it
export function cueEvent(name) {
  if (CUE.state !== 'ready' || mechOnly) return false;
  const cat = CAT_OF[name];
  if (!cat) return false;
  if (bedHas(cat)) return true;
  if (!AU.test && R() < (SYNTH[name] || 0)) return false; // the synthesized mechanism this time
  const pool = CUE.list.filter(c => c.cat === cat);
  if (!pool.length) return false;
  const sh = SHAPE[name] || { g: 0.6 };
  play(pick(pool), sh.g, sh.cut);
  return true;
}
// the monitor wall's background: its bed carries it; before the bed exists, a short slice of a data cue, quiet
export function cueAmbient() {
  if (CUE.state !== 'ready') return false;
  if (bedHas('data')) return true;
  const pool = CUE.list.filter(c => c.cat === 'data' || c.cat === 'signal');
  if (!pool.length) return false;
  play(pick(pool), rr(0.12, 0.2), [0.15, 0.5]);
  return true;
}
