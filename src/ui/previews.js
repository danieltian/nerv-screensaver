// Square preview icons for the scene list. Each scene is drawn by its own code into a small offscreen canvas at a
// moment that shows it well, then its middle square is kept. Nothing is stored: the icons are built in idle moments
// the first time the list opens, and again after an era change, with sound and music cues muted while they draw.
import { retarget } from '../core/canvas.js';
import { state } from '../core/state.js';
import { E } from '../core/era.js';
import { AU } from '../audio/engine.js';
import { EVS, VER, loadScene, loaded, makeOf } from '../scenes/registry.js';
import { makeDash } from '../dash/layout.js';
import { drawDash } from '../dash/chrome.js';

// the moment each scene is shown at (s from its start); 3 s unless another moment reads better
export const AT = {
  coolant: 1,
  trace: 0.5,
  hexpen: 1,
  plugdepth: 6.5,
  restraint: 3.5,
  orbit: 9.5,
  blast: 8,
  geofront: 4,
  selfdestruct: 9,
  seismic: 9.8,
  sonar: 10.5,
  catapult: 6.5,
  bulkhead: 4,
  radar: 9.5,
  turrets: 4.5,
  shelters: 6.5,
  recon: 12.6,
  thermal: 8.5,
  lissajous: 3.5,
  comms: 5.2,
  cipher: 5.5,
  cardio: 5.6,
  horizon: 3.4,
  freight: 5,
  teletype: 11.5,
  bakelite: 3.5,
  cable: 6.4,
  cityshift: 5.5,
  weather: 11,
  chrono: 5.5,
  airlock: 4,
  jamming: 4,
  satlink: 4,
  crane: 4.5,
  vault: 4,
  perimeter: 4.2,
  spectrum: 6.5,
  traffic: 5,
  grid: 5,
  access: 7.6,
  firesupp: 6.5,
  radiation: 4.6,
  lifesupport: 3.4,
  tapelib: 5,
  analyzer: 9,
  selftest: 4.4,
};
const RW = 384,
  RH = 216, // the scene is drawn at this size (CSS px), 16:9
  STEP = 0.25, // s between the frames drawn on the way to the moment, for scenes whose state builds up
  // the four scenes tiled into the RANDOM icon
  MIX = ['magi', 'danger', 'topo', 'psycho'];

const work = document.createElement('canvas');
work.width = RW;
work.height = RH;
const wx = work.getContext('2d');
let era = null,
  queue = [],
  busy = false;

function clear() {
  wx.setTransform(1, 0, 0, 1, 0, 0);
  wx.globalAlpha = 1;
  wx.globalCompositeOperation = 'source-over';
  wx.filter = 'none';
  wx.fillStyle = E.bg;
  wx.fillRect(0, 0, RW, RH);
}
// draw scene id into the work canvas; false if it failed
function render(id) {
  const back = retarget(wx, RW, RH),
    keep = state.scene;
  AU.hush = true;
  try {
    if (id === 'dash') {
      const s = makeDash();
      s.t0 = state.now;
      // grown panels, as on a wall that has been running for a while
      for (const p of s.panels) {
        p.born = state.now - 2;
        p.die = state.now + 1e6;
      }
      state.scene = s;
      clear();
      drawDash(0);
    } else {
      const o = makeOf(EVS[id])(),
        at = AT[id] ?? 3;
      for (let t = 0; t < at - 1e-9; t += STEP) {
        clear();
        o.draw(Math.min(t, at), STEP);
      }
      clear();
      o.draw(at, STEP);
    }
    return true;
  } catch (e) {
    return false;
  } finally {
    AU.hush = false;
    state.scene = keep;
    back();
    wx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
// the middle square of the work canvas into a list item's icon (or one quadrant of it)
function blit(cvs, q = null) {
  const c = cvs.getContext('2d'),
    n = cvs.width,
    [x, y, s] = q ? [(q % 2) * (n / 2), Math.floor(q / 2) * (n / 2), n / 2] : [0, 0, n];
  c.imageSmoothingQuality = 'high';
  c.drawImage(work, (RW - RH) / 2, 0, RH, RH, x, y, s, s);
}
function next() {
  const job = queue.shift();
  if (!job) {
    busy = false;
    return;
  }
  const [id, cvs] = job,
    need = (id === 'random' ? MIX : [id]).filter(q => q !== 'dash' && EVS[q] && !loaded(q));
  if (need.length) {
    // its scene's code hasn't arrived yet (scenes/registry.js): fetch it, then this icon again
    Promise.all(need.map(loadScene)).then(
      () => (queue.unshift(job), setTimeout(next, 0)),
      () => setTimeout(next, 0)
    );
    return;
  }
  if (id === 'random') {
    MIX.forEach((m, q) => render(m) && blit(cvs, q));
    cvs.classList.add('on');
  } else if (render(id)) {
    blit(cvs);
    cvs.classList.add('on');
  }
  // one scene per idle slot, so the show keeps its frame rate while the icons fill in
  if (window.requestIdleCallback) requestIdleCallback(next, { timeout: 120 });
  else setTimeout(next, 16);
}
// build (or rebuild after an era change) the icons of the list items: items = [[scene id, icon canvas], ...]
export function buildPreviews(items) {
  // the version slider (ui/version.js) changes the icons of the scenes that have two versions too
  if (era === E.id + VER.v) return;
  era = E.id + VER.v;
  queue = items.slice();
  if (!busy) {
    busy = true;
    setTimeout(next, 0);
  }
}
