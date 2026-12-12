import { state } from './core/state.js';
import { G, H, RM, W, X, cv, gc, root, zoomed } from './core/canvas.js';
import { R, chance, clamp, pick, rngState, rr } from './core/util.js';
import { LS } from './core/storage.js';
import { A, CEL, E, ERAS, setEra } from './core/era.js';
import { CJK, FB, FM, T } from './core/type.js';
import { AU } from './audio/engine.js';
import { setMood } from './audio/music.js';
import { sfx } from './audio/sfx.js';
import { cueScene } from './audio/cues.js';
import { makeDash } from './dash/layout.js';
import { drawDash } from './dash/chrome.js';
import { EVS, loadScene } from './scenes/registry.js';
import { GL, glDraw, glView } from './render/crt.js';
import { camSet } from './render/camera.js';
import { SCN, goScene, scnI } from './ui/scene-picker.js';
import { drawStandby } from './ui/standby.js';

state.cyc = +LS.get('nerv-cycle', '0') || 0;
AU.mus = LS.get('nerv-mus', '1') === '1';
AU.vol = clamp(+LS.get('nerv-vol', '70') / 100, 0, 1);
// a change of screen: usually the 0.8 s glitch with a black midpoint; sometimes a hard cut as in the footage,
// either one white field between the two screens (v4-S23b–S26) or about three black frames (v4-S19 → S20a, v4-S20b)
export function go(fn) {
  const r = RM ? 1 : R();
  if (r < 0.1 || (r < 0.25 && state.scene && state.scene.type === 'ev')) {
    const hard = r < 0.1 ? 'white' : 'black';
    state.trans = { t0: state.now, dur: hard === 'white' ? 1 / 24 : 3 / 24, fn, sw: false, hard };
    return;
  }
  sfx('stat');
  state.trans = {
    t0: state.now,
    dur: RM ? 0.35 : 0.8,
    fn,
    sw: false,
    txt: chance(0.35) ? pick(['NO SIGNAL', '回線切断', 'SIGNAL RESTORED', 'MAGI LINK // RESYNC', '映像回復']) : '',
  };
}
export function applyDur(s) {
  s.nat = s.dur;
  if (state.cyc > 0) s.dur = state.cyc;
}
export const DASH_MOOD = { normal: 'ambient', caution: 'plan', alert: 'battle' },
  // scenes always shot straight on, never with the off-angle camera (nor the portrait close-ups): a few from the
  // footage, and every original screen, the ones not based on a reference still ("(original)" in docs/SCENES.md;
  // owner, 2026-12-11: "remove the off axis camera mode" for them). The free cam still turns them.
  FLAT = new Set([
    ...['title', 'seele', 'tree', 'sysboot'],
    ...['plugdepth', 'restraint', 'orbit', 'blast', 'geofront', 'selfdestruct', 'seismic', 'catapult', 'radar'],
    ...['sonar', 'shelters', 'recon', 'thermal', 'bulkhead', 'turrets', 'lissajous', 'cityshift', 'weather'],
    ...['comms', 'cardio', 'horizon', 'bakelite', 'cable', 'cipher', 'freight', 'teletype', 'jamming', 'satlink'],
    ...['traffic', 'grid', 'perimeter', 'spectrum', 'chrono', 'airlock', 'crane', 'vault', 'radiation'],
    ...['lifesupport', 'tapelib', 'analyzer', 'access', 'firesupp', 'selftest'],
  ]);
// the palette (TV, End of Evangelion, Rebuild) changes by itself, quietly, on about one scene change in five; the
// settings no longer choose or announce it (owner, 2026-12-11). Capture URLs pin it (dev.js sets eraMode).
function shiftEra() {
  if (state.eraMode === 'auto' && state.dashN + (state.lastEv ? 1 : 0) > 1 && chance(0.2))
    setEra(pick(Object.values(ERAS).filter(e => e !== E)));
}
export function startDash() {
  shiftEra();
  state.dashN++;
  state.scene = makeDash();
  state.scene.t0 = state.now;
  applyDur(state.scene);
  camSet(state.dashN > 1 && chance(0.2) ? 'dash' : null, state.scene.dur);
  setMood(DASH_MOOD[state.scene.alert]);
  cueScene('dash'); // cuts the last scene's sound with the picture
  if (state.scene.alert === 'alert') sfx('alarm3');
}
// events can ask for a camera ('ev' angled close-up, 'mon' monitor with bezel, 'tilt' dutch angle); otherwise about a third are shot off-angle
// A random pick is made among the scenes whose code has loaded (the rest are still arriving in the background,
// scenes/registry.js), all equally likely; explicit picks are loaded first by goScene (ui/scene-picker.js).
export function startEvent(id) {
  const pool = Object.values(EVS).filter(q => q.make && q.id !== state.lastEv),
    e = id ? EVS[id] : pool.length ? pick(pool) : null;
  if (!e || !e.make) {
    // not loaded yet (or nothing is): the monitor wall instead, and the scene's code on its way
    if (e) loadScene(e.id).catch(() => {});
    startDash();
    return;
  }
  shiftEra();
  state.lastEv = e.id;
  // the random state the scene is made from: the camera's look at the scene (render/focus.js) makes its copy from
  // it, so the copy has the same layout
  const seed = rngState(),
    o = e.make();
  state.scene = { type: 'ev', id: e.id, dur: o.dur, draw: o.draw, t0: state.now, snd: o.snd, seed };
  applyDur(state.scene);
  cueScene(e.id, o.snd);
  camSet(
    FLAT.has(e.id) ? null : o.cam !== undefined ? o.cam : chance(0.3) ? pick(['ev', 'ev', 'low', 'mon']) : null,
    state.scene.dur,
    { id: e.id, seed }
  );
  setMood(e.mood);
}
export function advance() {
  const id = SCN[scnI][0];
  if (id !== 'random') {
    goScene(id);
    return;
  }
  // random play (owner, 2026-12-11: "randomize through all 100 scenes with just completely random, no weights"):
  // every entry of the scene list equally likely, the monitor wall included, never the one on screen; a scene whose
  // code hasn't arrived yet gives way to one that has (scenes/registry.js)
  const cur = state.scene.type === 'dash' ? 'dash' : state.scene.id,
    nx = pick(['dash', ...Object.keys(EVS)].filter(q => q !== cur));
  if (nx === 'dash') go(startDash);
  else if (EVS[nx].make) go(() => startEvent(nx));
  else go(() => startEvent());
}
function glitch(k) {
  const cw = cv.width,
    ch = cv.height,
    n = Math.ceil(k * 8);
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < n; i++) {
    const sy = rr(0, ch),
      sh = rr(2, ch * 0.06 * k + 3),
      dx = rr(-1, 1) * cw * 0.04 * k;
    X.drawImage(cv, 0, sy, cw, Math.min(sh, ch - sy), dx, sy, cw, Math.min(sh, ch - sy));
  }
  if (chance(k)) {
    X.globalCompositeOperation = 'lighter';
    X.fillStyle = A(pick(['a', 'r', 'c', 'b']), 0.25 * k);
    X.fillRect(0, rr(0, ch), cw, rr(2, ch * 0.02));
  }
  X.restore();
}
function bloomPrep() {
  const gw = gc.width,
    gh = gc.height;
  G.globalCompositeOperation = 'copy';
  G.imageSmoothingQuality = 'medium';
  G.filter = 'blur(2px)';
  G.drawImage(cv, 0, 0, gw, gh);
  G.filter = 'none';
}
function bloom() {
  bloomPrep();
  X.save();
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.globalCompositeOperation = 'lighter';
  X.globalAlpha = CEL() ? 0.42 : 0.6;
  X.drawImage(gc, 0, 0, cv.width, cv.height);
  X.restore();
}
export function frame(ms) {
  requestAnimationFrame(frame);
  const tt = ms / 1000;
  let dt = Math.min(0.1, Math.max(0, tt - state.last));
  state.last = tt;
  if (state.paused) dt = 0;
  state.now += dt;
  if (!state.paused) state.frameNo++;
  // the part of the screen the canvas holds this frame: all of it, or what a close-up looks at (render/crt.js)
  glView();
  if (zoomed()) {
    // the canvas can reach past the screen's edge, which nothing draws: black, for the glow's sake
    X.setTransform(1, 0, 0, 1, 0, 0);
    X.fillStyle = '#000';
    X.fillRect(0, 0, cv.width, cv.height);
  }
  root();
  X.globalAlpha = 1;
  X.globalCompositeOperation = 'source-over';
  X.fillStyle = E.bg;
  X.fillRect(0, 0, W, H);
  // before LAUNCH the standby backdrop is drawn instead of a scene; after LAUNCH it stays until the first
  // transition switches to the first scene
  if (state.standby === 'leaving' && (!state.trans || state.trans.sw)) state.standby = false;
  try {
    if (state.standby) drawStandby(state.now);
    else if (state.scene.type === 'dash') drawDash(dt);
    else state.scene.draw(state.now - state.scene.t0, dt);
  } catch (e) {
    console.error(e);
    if (state.scene.type !== 'dash') state.scene.dur = 0;
  }
  root();
  X.globalAlpha = 1;
  X.globalCompositeOperation = 'source-over';
  if (!state.trans && !state.paused && !state.standby && state.now - state.scene.t0 > state.scene.dur) advance();
  let gk = 0;
  if (state.trans) {
    const k = (state.now - state.trans.t0) / state.trans.dur;
    if (!state.trans.sw && k >= (state.trans.hard ? 0 : 0.5)) {
      state.trans.sw = true;
      state.trans.fn();
    }
    if (k >= 1) {
      state.trans = null;
      if (state.scPend) {
        const q = state.scPend;
        state.scPend = null;
        goScene(q);
      }
    } else if (state.trans.hard) {
      X.fillStyle = state.trans.hard === 'white' ? '#f2f2ee' : '#000';
      X.fillRect(0, 0, W, H);
    } else {
      gk = 1 - Math.abs(k - 0.5) * 2;
      if (Math.abs(k - 0.5) < 0.07) {
        X.fillStyle = '#000';
        X.fillRect(0, 0, W, H);
        if (state.trans.txt)
          T(
            state.trans.txt,
            W / 2,
            H / 2,
            CJK.test(state.trans.txt) ? FM(Math.min(W, H) * 0.05) : FB(Math.min(W, H) * 0.05, 900),
            A('a', 0.9),
            'center',
            'middle'
          );
      }
    }
  }
  if (state.scene.type === 'dash' && !state.paused && chance(dt * 0.07)) state.mg = state.now + 0.14;
  if (state.now < state.mg) gk = Math.max(gk, 0.3);
  if (gk > 0 && !RM) glitch(gk);
  if (GL.on) {
    if (state.glowOn) bloomPrep();
    try {
      glDraw();
    } catch (e) {
      console.error(e);
      GL.on = false;
      document.body.classList.remove('gl');
    }
  } else if (state.glowOn) bloom();
}
