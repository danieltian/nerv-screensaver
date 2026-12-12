/* ---------- full-screen events ----------
   Every scene is known from the start (scenes/index.js: id, era weights, mood), but its code loads only when it is
   about to be shown, and the rest preload in the background (owner, 2026-12-11: "keeping the scenes as .js files,
   loading the one that the app is currently on, and then preloading the rest behind the scenes"). A scene's file
   calls EV() when it loads, which fills in its make(). */
import { LIST } from './index.js';

export const EVS = {};
for (const [id, era, mood, load] of LIST) EVS[id] = { id, era, mood, make: null, load };
export function EV(id, era, mood, make) {
  // the file's own values win (they are what scenes/index.js was made from); an unlisted file (stress --import)
  // registers itself here
  EVS[id] = Object.assign(EVS[id] || { id }, { era, mood, make });
}
export const loaded = id => !!(EVS[id] && EVS[id].make);
const pend = {};
// a scene's code, loaded once; resolves to its entry (null for an unknown id), rejects if the file fails to load
// (a later call tries again)
export function loadScene(id) {
  const e = EVS[id];
  if (!e) return Promise.resolve(null);
  if (e.make || !e.load) return Promise.resolve(e);
  return (pend[id] ||= e.load().then(
    () => e,
    err => {
      delete pend[id];
      throw err;
    }
  ));
}
// every scene's code, `first` before the rest, a few files at a time; resolves when all have been tried
export function loadAll(first = [], n = 4) {
  const q = [...new Set([...first.filter(id => EVS[id]), ...Object.keys(EVS)])].filter(id => !loaded(id));
  const run = () => (q.length ? loadScene(q.shift()).catch(() => {}).then(run) : Promise.resolve());
  return Promise.all(Array.from({ length: Math.min(n, q.length) }, run));
}
