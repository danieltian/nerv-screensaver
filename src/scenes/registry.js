/* ---------- full-screen events ----------
   Every scene is known from the start (scenes/index.js: id, era weights, mood), but its code loads only when it is
   about to be shown, and the rest preload in the background (owner, 2026-12-11: "keeping the scenes as .js files,
   loading the one that the app is currently on, and then preloading the rest behind the scenes"). A scene's file
   calls EV() when it loads, which fills in its make().
   Two versions (owner, 2026-12-12): each original scene also has a NERV version, redrawn in the 1995 monitor
   language, in a file of its own (<id>.nerv.js, which calls EVN()). The slider at the foot of the screen
   (ui/version.js) picks which one plays. Once the owner has chosen, tools/keep-version.mjs deletes the other file. */
import { LIST } from './index.js';

export const EVS = {};
for (const [id, era, mood, load, alt] of LIST)
  EVS[id] = { id, era, mood, make: null, load, alt: alt ? { make: null, load: alt } : null };
export function EV(id, era, mood, make) {
  // the file's own values win (they are what scenes/index.js was made from); an unlisted file (stress --import)
  // registers itself here
  EVS[id] = Object.assign(EVS[id] || { id, alt: null }, { era, mood, make });
}
// a NERV version: the same id, era weights and mood as its original (tools/scene-list.mjs checks that they match)
export function EVN(id, era, mood, make) {
  const e = (EVS[id] ||= { id, era, mood, make: null, alt: null });
  (e.alt ||= { load: null }).make = make;
}
// which version plays where a scene has two: 'orig' or 'nerv' (ui/version.js; test URLs take ?ver=)
export const VER = { v: 'orig' };
// the make() of the version that plays
export const makeOf = e => (VER.v === 'nerv' && e.alt && e.alt.make) || e.make;
// a scene is ready once all of its files have loaded
export const loaded = id => !!(EVS[id] && EVS[id].make && (!EVS[id].alt || EVS[id].alt.make));
const pend = {};
// a scene's code (both versions where it has two), loaded once; resolves to its entry (null for an unknown id),
// rejects if a file fails to load (a later call tries again)
export function loadScene(id) {
  const e = EVS[id];
  if (!e) return Promise.resolve(null);
  if (loaded(id)) return Promise.resolve(e);
  const one = o => (o.make || !o.load ? null : o.load());
  return (pend[id] ||= Promise.all([one(e), e.alt && one(e.alt)]).then(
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
  const run = () =>
    q.length
      ? loadScene(q.shift())
          .catch(() => {})
          .then(run)
      : Promise.resolve();
  return Promise.all(Array.from({ length: Math.min(n, q.length) }, run));
}
