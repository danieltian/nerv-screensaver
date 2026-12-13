/* ---------- the version slider ----------
   The original scenes have a second, NERV version (owner, 2026-12-12: "create the NERV version for each, but keep
   the original. Add a slider on the bottom of the page that I can use to pick between the two"): the slider at the
   foot of the screen shows while the scene on screen has two versions and picks which one plays, for every such
   scene, remembered across visits. Moving it swaps the scene on screen at the same moment, so the two can be
   compared shot for shot. It goes once the owner has chosen and tools/keep-version.mjs has deleted the other files
   (with no scene left that has two versions it never shows). */
import { state } from '../core/state.js';
import { root } from '../core/canvas.js';
import { rngState, setSeed } from '../core/util.js';
import { LS } from '../core/storage.js';
import { AU } from '../audio/engine.js';
import { EVS, VER, makeOf } from '../scenes/registry.js';
import { applyDur } from '../app.js';
import { $ } from './dom.js';

const box = $('ver'),
  sw = $('verSw'),
  STEP = 0.25;
VER.v = LS.get('nerv-ver', 'orig') === 'nerv' ? 'nerv' : 'orig';
const two = () => {
  const s = state.scene;
  return !!(s && s.type === 'ev' && EVS[s.id] && EVS[s.id].alt);
};
function paint() {
  sw.setAttribute('aria-checked', String(VER.v === 'nerv'));
  box.dataset.v = VER.v;
}
// shown while the scene on screen has two versions (app.js calls this as each scene starts)
export function verShow() {
  const on = two();
  box.hidden = !on;
  document.body.classList.toggle('ver', on);
}
export function setVer(v, save = true) {
  if (v !== 'orig' && v !== 'nerv') return;
  const was = VER.v;
  VER.v = v;
  paint();
  if (save) LS.set('nerv-ver', v);
  if (v === was || !two()) return;
  // the other version at the same moment, with the same random draws (the same unit, cage, faults … where the two
  // versions roll them alike); run up to it silently (some scenes build their state frame by frame, and their
  // one-off sounds would otherwise all fire at once), then let the frame loop carry on with it
  const s = state.scene,
    lt = state.now - s.t0,
    cur = rngState();
  if (s.rng != null) setSeed(s.rng);
  const o = makeOf(EVS[s.id])();
  AU.hush = true;
  try {
    for (let t = 0; t < lt; t += STEP) {
      root();
      o.draw(t, STEP);
    }
  } catch (e) {
    // a draw that fails here fails in the frame loop too, where it is reported
  } finally {
    AU.hush = false;
    setSeed(cur);
  }
  Object.assign(s, { draw: o.draw, dur: o.dur, snd: o.snd });
  applyDur(s);
}
paint();
sw.addEventListener('click', () => setVer(VER.v === 'nerv' ? 'orig' : 'nerv'));
$('verO').addEventListener('click', () => setVer('orig'));
$('verN').addEventListener('click', () => setVer('nerv'));
