import { IDB } from '../core/storage.js';
import { toast } from '../ui/toast.js';
import { AU } from './engine.js';

/* music: "Spending Time In Preparation", looped seamlessly. It used to play in sync with "Decisive Battle", each
   scene moving a crossfader between them (decisive for alerts and combat); the owner found the crossfades jarring
   and asked for this track alone (2026-12-11). Scenes still set a level through their mood (quieter under the
   title card, the organ and the choir), and a scene's cue only sets that level now. The loop points were measured
   from the file. */
const TRK = 'music/Spending Time In Preparation.mp3';
const LOOP = [16.1386, 118.48871]; // seamless jump back from the end point to the start point
export const MZ = {
  state: 'idle',
  buf: null,
  src: {},
  g: {},
  t0: 0,
  lvl: 1,
  cur: '',
  // loudness: the level it had while it was matched to "Decisive Battle" (about 5 dB quieter, matched by ^0.6)
  gain: 1.27,
  loop: null,
};
const MOODMAP = {
  battle: 1,
  tension: 0.9,
  plan: 1,
  ambient: 1,
  organ: 0.55,
  choir: 0.55,
  silent: 0.3,
};
function decodeAB(ab) {
  return new Promise((res, rej) => {
    try {
      const p = AU.C.decodeAudioData(ab, res, rej);
      if (p && p.catch) p.catch(rej);
    } catch (e) {
      rej(e);
    }
  });
}
function musFetch() {
  return fetch(encodeURI(TRK)).then(r => {
    if (!r.ok) throw new Error(String(r.status));
    return r.arrayBuffer();
  });
}
function musIdb() {
  const a = AU.user['trk-st'];
  if (!a || !a.ab) return Promise.reject(new Error('none stored'));
  return Promise.resolve(a.ab.slice(0));
}
export const trkKey = n => (/prep|spending/i.test(n) ? 'trk-st' : '');
// the viewer can load the MP3 by hand (the claude.ai copy has no music folder); it is kept in this browser (IndexedDB)
export async function musFromFiles(fl) {
  const f = fl.find(q => trkKey(q.name));
  if (!f) {
    toast('PICK SPENDING TIME IN PREPARATION.MP3');
    return;
  }
  let ab;
  try {
    ab = await f.arrayBuffer();
  } catch (e) {
    toast('COULD NOT READ ' + f.name.slice(0, 30));
    return;
  }
  AU.user['trk-st'] = { name: f.name, ab, buf: null, trk: 1 };
  if (IDB.db) IDB.put('trk-st', { name: f.name, ab });
  toast('MUSIC FILE LOADED');
  if (MZ.state !== 'ready') {
    MZ.state = 'idle';
    if (AU.C) musLoad();
    else musUI();
  }
}
export function musLoad() {
  if (!AU.C || AU.test || MZ.state === 'loading' || MZ.state === 'ready') return;
  MZ.state = 'loading';
  musUI();
  // music/ first, then the file the viewer loaded by hand. A host without music/ may answer with a page
  // instead of a 404, so fall back on a failed decode too, not only a failed fetch.
  musFetch()
    .then(decodeAB)
    .catch(() => musIdb().then(decodeAB))
    .then(st => {
      musPrep(st);
      MZ.state = 'ready';
      musUI();
      musStart();
      if (AU.on && AU.mus) toast('MUSIC // ONLINE');
    })
    .catch(() => {
      MZ.state = 'missing';
      musUI();
      if (AU.on && AU.mus) toast('MUSIC FILE NOT FOUND // SEE SETTINGS');
    });
}
export function musPrep(st) {
  const sr = st.sampleRate,
    e = Math.min(st.length - 1, Math.round(LOOP[1] * sr)),
    s = Math.min(e - sr, Math.round(LOOP[0] * sr)),
    N = Math.round(0.08 * sr);
  // bake an 80 ms crossfade into the loop end so the jump back is seamless
  for (let c = 0; c < st.numberOfChannels; c++) {
    const d = st.getChannelData(c);
    for (let i = 0; i < N; i++) {
      const w = i / N;
      d[e - N + i] = d[e - N + i] * (1 - w) + d[s - N + i] * w;
    }
  }
  MZ.buf = st;
  MZ.loop = [s / sr, e / sr];
}
function musStart() {
  const C = AU.C;
  if (!C || MZ.state !== 'ready' || MZ.src.st) return;
  const t = C.currentTime + 0.12,
    s = C.createBufferSource(),
    g = C.createGain();
  MZ.t0 = t;
  s.buffer = MZ.buf;
  s.loop = true;
  s.loopStart = MZ.loop[0];
  s.loopEnd = MZ.loop[1];
  g.gain.value = 0;
  s.connect(g);
  g.connect(AU.mbus);
  s.start(t, 0);
  MZ.src.st = s;
  MZ.g.st = g;
  MZ.cur = '';
  musApply(1.4);
}
// glide to the scene's level (gently: about a second), or fade in when the music starts
export function musApply(fadeIn) {
  const C = AU.C;
  musUI();
  if (!C || !MZ.src.st) return;
  const key = String(MZ.lvl);
  if (key === MZ.cur && !fadeIn) return;
  MZ.cur = key;
  const p = MZ.g.st.gain,
    n = C.currentTime;
  p.cancelScheduledValues(n);
  p.setValueAtTime(p.value, n);
  p.setTargetAtTime(MZ.gain * MZ.lvl, n + 0.015, fadeIn || 0.9);
}
// a scene's music cue: once a choice of track, now only a level (the track argument is kept for the callers)
export function cue(trk, lvl = 1) {
  if (AU.hush) return; // a scene drawn as a preview doesn't steer the music
  MZ.lvl = lvl;
  musApply();
}
export function setMood(m) {
  cue('st', MOODMAP[m] ?? MOODMAP.ambient);
}
export function musUI() {
  const el = document.getElementById('musS'),
    lb = document.getElementById('bLoadMus');
  if (!el) return;
  if (lb) lb.hidden = MZ.state !== 'missing';
  el.textContent =
    MZ.state === 'ready'
      ? 'MUSIC  //  SPENDING TIME IN PREPARATION'
      : MZ.state === 'loading'
        ? 'MUSIC  //  LOADING…'
        : MZ.state === 'missing'
          ? 'MUSIC FILE NOT FOUND  —  load "Spending Time In Preparation.mp3", or drop it on the screen. It stays in this browser.'
          : 'MUSIC  //  STANDBY — TURN ON SOUND TO LOAD SPENDING TIME IN PREPARATION';
}
