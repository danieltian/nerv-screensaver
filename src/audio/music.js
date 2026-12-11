import { clamp } from '../core/util.js';
import { IDB } from '../core/storage.js';
import { toast } from '../ui/toast.js';
import { AU } from './engine.js';

/* music: "Decisive Battle" and "Spending Time In Preparation" are one arrangement at one tempo (100 BPM).
   Both play at once, locked to the sample, and each scene only moves a crossfader between them:
   decisive for alerts and combat, preparation for monitors and deliberation.
   The offset, the slight speed difference and the loop points were measured from the two files. */
const TRK = { db: 'music/Decisive Battle.mp3', st: 'music/Spending Time In Preparation.mp3' };
const MAP_A = 1.16331,
  MAP_B = 1.00015635; // time in Spending = MAP_A + MAP_B × time in Decisive
const LOOP = { db: [14.973, 117.3075], st: [16.1386, 118.48871] }; // seamless jump back from the end point to the start point
export const MZ = {
  state: 'idle',
  buf: null,
  src: {},
  g: {},
  t0: 0,
  want: 'st',
  lvl: 1,
  cur: '',
  gain: { db: 0.9, st: 1.2 },
  loop: null,
  off: MAP_A,
  rate: MAP_B,
};
const MOODMAP = {
  battle: ['db', 1],
  tension: ['db', 0.85],
  plan: ['st', 1],
  ambient: ['st', 1],
  organ: ['st', 0.55],
  choir: ['st', 0.55],
  silent: ['st', 0.3],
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
  return Promise.all(
    ['db', 'st'].map(k =>
      fetch(encodeURI(TRK[k])).then(r => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
    )
  );
}
function musIdb() {
  const a = AU.user['trk-db'],
    b = AU.user['trk-st'];
  if (!a || !b || !a.ab || !b.ab) return Promise.reject(new Error('none stored'));
  return Promise.resolve([a.ab.slice(0), b.ab.slice(0)]);
}
export const trkKey = n => (/decisive/i.test(n) ? 'trk-db' : /prep|spending/i.test(n) ? 'trk-st' : '');
// the viewer can load the two MP3s by hand (the claude.ai copy has no music folder); they are kept in this browser (IndexedDB)
export async function musFromFiles(fl) {
  const got = {};
  for (const f of fl) {
    const k = trkKey(f.name);
    if (k && !got[k]) got[k] = f;
  }
  if (!got['trk-db'] || !got['trk-st']) {
    toast('PICK BOTH: DECISIVE BATTLE + SPENDING TIME IN PREPARATION');
    return;
  }
  for (const k of ['trk-db', 'trk-st']) {
    let ab;
    try {
      ab = await got[k].arrayBuffer();
    } catch (e) {
      toast('COULD NOT READ ' + got[k].name.slice(0, 30));
      return;
    }
    AU.user[k] = { name: got[k].name, ab, buf: null, trk: 1 };
    if (IDB.db) IDB.put(k, { name: got[k].name, ab });
  }
  toast('MUSIC FILES LOADED');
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
  // music/ first, then the files the viewer loaded by hand. A host without music/ may answer with a page
  // instead of a 404, so fall back on a failed decode too, not only a failed fetch.
  const decBoth = ([x, y]) => Promise.all([decodeAB(x), decodeAB(y)]);
  musFetch()
    .then(decBoth)
    .catch(() => musIdb().then(decBoth))
    .then(([db, st]) => {
      musPrep(db, st);
      MZ.state = 'ready';
      musUI();
      musStart();
      if (AU.on && AU.mus) toast('MUSIC // ONLINE');
    })
    .catch(() => {
      MZ.state = 'missing';
      musUI();
      if (AU.on && AU.mus) toast('MUSIC FILES NOT FOUND // SEE SETTINGS');
    });
}
// MP3 decoders differ in how much encoder delay they trim, so re-measure the offset between the two decodes here
function musCal(db, st, t) {
  const sr = db.sampleRate,
    dec = 4,
    n = Math.floor((1.2 * sr) / dec),
    srch = 0.05,
    m = Math.floor((srch * sr) / dec);
  const mono = (b, from, len) => {
    const o = new Float32Array(len),
      c0 = b.getChannelData(0),
      c1 = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0);
    for (let i = 0; i < len; i++) {
      let s = 0;
      const j = from + i * dec;
      for (let k = 0; k < dec; k++) s += c0[j + k] + c1[j + k];
      o[i] = s;
    }
    return o;
  };
  const A = mono(db, Math.floor(t * sr), n),
    ex = MAP_A + MAP_B * t,
    B = mono(st, Math.floor((ex - srch) * sr), n + 2 * m);
  let best = -Infinity,
    bi = m;
  for (let l = 0; l <= 2 * m; l++) {
    let s = 0;
    for (let i = 0; i < n; i += 2) s += A[i] * B[i + l];
    if (s > best) {
      best = s;
      bi = l;
    }
  }
  return ex - srch + (bi * dec) / sr - MAP_B * t;
}
export function musPrep(db, st) {
  const sr = db.sampleRate;
  let a = MAP_A;
  try {
    if (db.duration > 60 && st.duration > 60) {
      const m = musCal(db, st, 40);
      if (Math.abs(m - MAP_A) < 0.045) a = m;
    }
  } catch (e) {}
  const sh = a - MAP_A,
    fr = {};
  for (const k of ['db', 'st']) {
    const b = k === 'db' ? db : st,
      L = k === 'db' ? LOOP.db : [LOOP.st[0] + sh, LOOP.st[1] + sh],
      e = Math.min(b.length - 1, Math.round(L[1] * sr)),
      s = Math.min(e - sr, Math.round(L[0] * sr));
    fr[k] = [s, e];
    // bake an 80 ms crossfade into the loop end so the jump back is seamless
    const N = Math.round(0.08 * sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < N; i++) {
        const w = i / N;
        d[e - N + i] = d[e - N + i] * (1 - w) + d[s - N + i] * w;
      }
    }
  }
  // loudness match: Spending Time is the thinner, quieter mix
  const rms = (b, s, e) => {
    let q = 0,
      n = 0;
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c);
      for (let i = s; i < e; i += 11) {
        q += d[i] * d[i];
        n++;
      }
    }
    return Math.sqrt(q / Math.max(1, n));
  };
  const rd = rms(db, fr.db[0], fr.db[1]),
    rs = rms(st, fr.st[0], fr.st[1]);
  MZ.gain = { db: 0.9, st: clamp(0.9 * Math.pow(rd / Math.max(1e-4, rs), 0.6), 0.9, 2) };
  MZ.buf = { db, st };
  MZ.off = a;
  MZ.loop = { db: [fr.db[0] / sr, fr.db[1] / sr], st: [fr.st[0] / sr, fr.st[1] / sr] };
  MZ.rate = (fr.st[1] - fr.st[0]) / (fr.db[1] - fr.db[0]);
}
function musStart() {
  const C = AU.C;
  if (!C || MZ.state !== 'ready' || MZ.src.db) return;
  const t = C.currentTime + 0.12;
  MZ.t0 = t;
  for (const k of ['db', 'st']) {
    const s = C.createBufferSource(),
      g = C.createGain();
    s.buffer = MZ.buf[k];
    s.loop = true;
    s.loopStart = MZ.loop[k][0];
    s.loopEnd = MZ.loop[k][1];
    if (k === 'st') s.playbackRate.value = MZ.rate;
    g.gain.value = 0;
    s.connect(g);
    g.connect(AU.mbus);
    s.start(t, k === 'st' ? MZ.off : 0);
    MZ.src[k] = s;
    MZ.g[k] = g;
  }
  MZ.cur = '';
  musApply(1.4);
}
export function musApply(fadeIn) {
  const C = AU.C;
  musUI();
  if (!C || !MZ.src.db) return;
  const key = MZ.want + MZ.lvl;
  if (key === MZ.cur && !fadeIn) return;
  const n = C.currentTime,
    toD = MZ.want === 'db',
    sw = MZ.cur && MZ.cur[0] !== key[0];
  MZ.cur = key;
  const gd = toD ? MZ.gain.db * MZ.lvl : 0,
    gs = toD ? 0 : MZ.gain.st * MZ.lvl;
  // into Decisive: hit fast; back to Preparation: let Decisive linger under it
  const td = fadeIn || (sw ? (toD ? 0.1 : 1.1) : 0.6),
    ts = fadeIn || (sw ? (toD ? 0.35 : 0.7) : 0.6);
  for (const [k, v, tc] of [
    ['db', gd, td],
    ['st', gs, ts],
  ]) {
    const p = MZ.g[k].gain;
    p.cancelScheduledValues(n);
    p.setValueAtTime(p.value, n);
    p.setTargetAtTime(v, n + 0.015, tc);
  }
}
export function cue(trk, lvl = 1) {
  if (AU.hush) return; // a scene drawn as a preview doesn't steer the music
  MZ.want = trk;
  MZ.lvl = lvl;
  musApply();
}
export function setMood(m) {
  const q = MOODMAP[m] || MOODMAP.ambient;
  cue(q[0], q[1]);
}
export function musUI() {
  const el = document.getElementById('musS'),
    lb = document.getElementById('bLoadMus');
  if (!el) return;
  if (lb) lb.hidden = MZ.state !== 'missing';
  el.textContent =
    MZ.state === 'ready'
      ? `MUSIC  //  NOW: ${MZ.want === 'db' ? 'DECISIVE BATTLE' : 'SPENDING TIME IN PREPARATION'}  —  the two tracks run in sync and crossfade with the screen`
      : MZ.state === 'loading'
        ? 'MUSIC  //  LOADING THE TWO TRACKS…'
        : MZ.state === 'missing'
          ? 'MUSIC FILES NOT FOUND  —  load "Decisive Battle.mp3" and "Spending Time In Preparation.mp3" (both at once), or drop them on the screen. They stay in this browser.'
          : 'MUSIC  //  STANDBY — TURN ON SOUND TO LOAD DECISIVE BATTLE + SPENDING TIME IN PREPARATION';
}
