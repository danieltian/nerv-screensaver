// Test and capture mode, loaded by main.js only when the URL has parameters.
//
//   ?scene=psycho        start on this scene ('dash' = the monitor wall)
//   ?era=tv|eoe|rb       fixed era (not saved)
//   ?t=4.4               fast-forward the scene to 4.4 s
//   ?freeze=1            hold that frame (pauses the clock)
//   ?hud=0               hide the start dialog, emblem button, settings and toasts
//   ?free=x,y,z,yaw,pitch,roll,fov   the free cam, on: its place in screen heights from the screen's middle (+ right,
//                        + up, out from the screen), its heading and roll in degrees and its lens (ui/freecam.js)
//   ?seed=123            repeatable randomness
//   ?v=error             pin a scene variant (scenes with variants read it themselves)
//   ?ver=nerv|orig       which version plays where a scene has two (scenes/registry.js). Without it, a capture
//                        that names a ?scene= plays the original; otherwise either, at random, as in the show. The
//                        stress and perf runs draw both versions of every such scene whatever it says.
//   ?wid=hex,osc,route   monitor wall whose panels use these widgets, in order (repeats if needed)
//   ?crt=0               no CRT pass
//   ?view=0              the canvas holds the whole screen even in a close-up (render/crt.js GL.whole), to compare
//   ?import=scenes/x.js  load a module that is not registered yet (a new scene in progress), before anything else
//   ?stress=1            draw every scene, widget and era at six sizes; result in #result and document.title
//   ?only=psycho,osc     limit the stress test to these scenes / widgets
//   ?perf=1              time every scene's setup and draw at the window size; result in #result
//   ?audiotest=1         render every sound effect offline; result in #result and document.title
//
// tools/shoot.mjs, tools/stress.mjs and tools/audio-test.mjs drive these from headless Edge or Chrome.
import { state } from './core/state.js';
import { W, H, X, resize, setSharp } from './core/canvas.js';
import { setSeed } from './core/util.js';
import { ERAS, setEra } from './core/era.js';
import { AU } from './audio/engine.js';
import { auInit } from './audio/init.js';
import { SFX } from './audio/sfx.js';
import { CAT, CUE, cueEvent, cueLoad, cueScene } from './audio/cues.js';
import { machineryStart } from './audio/machinery.js';
import { WID } from './dash/widget.js';
import { makeDash, makePanel } from './dash/layout.js';
import { drawDash } from './dash/chrome.js';
import { EVS, VER, loadAll } from './scenes/registry.js';
import { GL } from './render/crt.js';
import { applyDur, startEvent } from './app.js';

const STEP = 1 / 30;

function report(text) {
  let el = document.getElementById('result');
  if (!el) {
    el = document.createElement('pre');
    el.id = 'result';
    el.style.cssText =
      'position:fixed;left:0;top:0;z-index:20;margin:0;padding:6px;background:#000;color:#fff;font:12px monospace;white-space:pre-wrap';
    document.body.appendChild(el);
  }
  el.textContent = text;
  document.title = text.split('\n')[0];
}

// draw the current scene from its start to lt, so state that builds up frame by frame is right
function fastForward(lt) {
  const sc = state.scene;
  // whole 1/30 s steps, then one partial step, so the held frame is exactly lt
  for (let t = 0; t < lt - 1e-9;) {
    const d = Math.min(STEP, lt - t);
    t += d;
    state.now += d;
    if (sc.type === 'dash') drawDash(d);
    else sc.draw(state.now - sc.t0, d);
  }
}

function forceWidgets(ids) {
  const sc = state.scene;
  sc.panels.forEach((p, i) => {
    const d = WID.find(w => w.id === ids[i % ids.length]);
    if (!d) return;
    p.def = d;
    p.wid = d.make(p);
    p.born = state.now - 1;
    p.die = state.now + 1e6;
  });
}

function stress(only) {
  const pin0 = VER.pin;
  const want = id => !only || only.includes(id);
  const errs = [];
  let n = 0;
  const cerr = console.error;
  console.error = (...a) => errs.push('console: ' + a.map(String).join(' '));
  const sizes = [
    [1920, 1080],
    [1280, 720],
    [720, 900],
    [400, 800],
    [3840, 2160],
    [300, 200],
  ];
  for (const [w, h] of sizes) {
    resize(w, h);
    for (const era of ['tv', 'eoe', 'rb']) {
      setEra(ERAS[era]);
      for (const id in EVS) {
        if (!want(id)) continue;
        // both versions where the scene has two (scenes/registry.js)
        for (const v of EVS[id].alt ? ['orig', 'nerv'] : ['orig'])
          try {
            VER.pin = v;
            startEvent(id);
            for (let lt = 0; lt < state.scene.dur + 0.5; lt += 0.1) {
              state.now += 0.1;
              state.scene.draw(state.now - state.scene.t0, 0.1);
              n++;
            }
          } catch (e) {
            errs.push(`${era}/${id}${v === 'nerv' ? '.nerv' : ''}@${w}x${h}: ${e.message}`);
          }
        VER.pin = pin0;
      }
      for (let rep = 0; rep < (only ? 0 : 4); rep++) {
        try {
          state.scene = makeDash();
          state.scene.t0 = state.now;
          for (let k = 0; k < 120; k++) {
            state.now += 0.5;
            drawDash(0.5);
            n++;
          }
        } catch (e) {
          errs.push(`${era}/dash@${w}x${h}: ${e.message}`);
        }
      }
      for (const d of WID) {
        if (!want(d.id)) continue;
        try {
          const r = {
            x: 10,
            y: 10,
            w: d.strip ? 600 : Math.max(d.minW || 120, 140) + 20,
            h: d.strip ? 36 : Math.max(d.minH || 80, 100) + 40,
            strip: !!d.strip,
          };
          const p = makePanel(r, state.now - 5, {});
          if (p.def.id !== d.id) {
            p.def = d;
            p.wid = d.make(p);
          }
          for (let k = 0; k < 40; k++) {
            state.now += 0.3;
            p.wid.draw(p.cx, p.cy, p.cw, p.ch, state.now, 0.3);
            n++;
          }
        } catch (e) {
          errs.push(`${era}/widget:${d.id}@${w}x${h}: ${e.message}`);
        }
      }
    }
  }
  console.error = cerr;
  resize();
  state.scene = makeDash();
  state.scene.t0 = state.now;
  state.paused = true;
  const uniq = [...new Set(errs)];
  report(
    `STRESS frames=${n} errors=${errs.length} scenes=${Object.keys(EVS).length} widgets=${WID.length}\n` +
      uniq.slice(0, 40).join('\n')
  );
}

function perf() {
  const rows = [],
    pin0 = VER.pin;
  for (const [id, v] of Object.keys(EVS).flatMap(id =>
    EVS[id].alt
      ? [
          [id, 'orig'],
          [id, 'nerv'],
        ]
      : [[id, 'orig']]
  )) {
    VER.pin = v;
    const t0 = performance.now();
    startEvent(id);
    const make = performance.now() - t0;
    const sc = state.scene;
    let lt = 0,
      tot = 0,
      mx = 0;
    for (let k = 0; k < 150; k++) {
      lt += STEP;
      state.now += STEP;
      const a = performance.now();
      sc.draw(lt, STEP);
      X.getImageData(0, 0, 1, 1); // wait for the canvas to finish drawing, so the time is the real cost
      const d = performance.now() - a;
      if (k >= 10) {
        tot += d;
        mx = Math.max(mx, d);
      }
    }
    rows.push([id + (v === 'nerv' ? '.nerv' : ''), make, tot / 140, mx]);
  }
  VER.pin = pin0;
  rows.sort((a, b) => b[2] - a[2]);
  state.scene = makeDash();
  state.scene.t0 = state.now;
  state.paused = true;
  report(
    `PERF ${W}x${H} scenes=${rows.length} (ms: setup / avg draw / max draw)\n` +
      rows
        .map(
          r =>
            `${r[0].padEnd(16)} ${r[1].toFixed(1).padStart(6)} ${r[2].toFixed(2).padStart(7)} ${r[3].toFixed(1).padStart(7)}`
        )
        .join('\n')
  );
}

async function audioTest() {
  const SR = 48000,
    oc = new OfflineAudioContext(2, SR * 180, SR);
  const t0 = performance.now();
  AU.fx = AU.mus = true;
  auInit(oc);
  const initMs = Math.round(performance.now() - t0);
  AU.on = true;
  AU.test = true;
  AU.master.gain.value = AU.vol;
  const args = {
    blip: [2200],
    tick: [true],
    bell: [880],
    charge: [3],
    // a line of four words printed left to right across the rail
    printLine: [
      1,
      140,
      [
        [0, 0.21],
        [0.25, 0.5],
        [0.54, 0.7],
        [0.74, 0.95],
      ],
      -0.4,
      0.4,
    ],
  };
  const len = {
    charge: 3.6,
    roar: 3,
    klaxon: 3.8,
    fire: 2.8,
    down: 2.8,
    alarm3: 2.6,
    stamp: 1.2,
    bell: 3,
    launch: 5,
    field: 1.2,
    alarm: 2.4,
    chatter: 1.5,
  };
  const segs = [],
    errs = [];
  let t = 0.3;
  for (const k of Object.keys(SFX)) {
    AU.tOv = t;
    try {
      SFX[k](...(args[k] || []));
    } catch (e) {
      errs.push(`${k}: ${e.message}`);
    }
    const d = len[k] || 1;
    segs.push([k, t, t + d]);
    t += d + 0.3;
  }
  // the cues cut from the sound-design videos (only when sfx/ has been extracted): one per category, played
  // through the same path as in the show
  const nCue = await cueLoad(true);
  if (nCue)
    for (const [cat, names] of Object.entries(CAT)) {
      AU.tOv = t;
      if (!cueEvent(names[0])) errs.push(`cue ${cat}: nothing played`);
      segs.push(['cue:' + cat, t, t + 2.5]);
      t += 2.8;
    }
  // scene beds: each must still sound at the end of a 5 s stretch, and its loop point must not click (the jump
  // from the end back to the loop start is no bigger than the bed's own sample-to-sample steps)
  if (nCue)
    for (const [id, snd] of [['alert', 'chev'], ['battery'], ['protect'], ['life'], ['dash']]) {
      AU.tOv = t;
      if (!cueScene(id, snd)) errs.push(`bed ${id}: nothing played`);
      else {
        const { buf, a } = CUE.bed.bed,
          o = buf.getChannelData(0),
          ai = Math.round(a * buf.sampleRate),
          steps = [];
        for (let i = 1; i < o.length; i += 7) steps.push(Math.abs(o[i] - o[i - 1]));
        steps.sort((p, q) => p - q);
        // the end is folded into the samples just before the loop start, so the seam's jump is the signal's own
        // step there: a click is a jump well beyond both that step and the bed's usual steps
        const jump = Math.abs(o[ai] - o[o.length - 1]),
          p99 = steps[Math.floor(steps.length * 0.99)],
          local = Math.abs(o[ai] - o[ai - 1]);
        if (jump > Math.max(p99, local * 1.5))
          errs.push(`bed ${id}: loop seam jumps ${jump.toFixed(4)} (p99 step ${p99.toFixed(4)})`);
      }
      segs.push(['bed:' + id + ' 0-1s', t, t + 1]);
      segs.push(['bed:' + id + ' 4-5s', t + 4, t + 5]);
      t += 5;
    }
  // the synthesized machinery under the beds (machinery.js), alone, for four categories
  if (nCue)
    for (const cat of ['data', 'power', 'stamp', 'signal']) {
      AU.tOv = t;
      cueScene('title'); // no bed: stops the last one and its machinery
      machineryStart([cat, cat, cat]);
      segs.push(['machinery:' + cat, t + 0.5, t + 5]);
      t += 5.3;
    }
  AU.tOv = t;
  cueScene('title'); // no bed: stops the last one
  AU.tOv = null;
  const buf = await oc.startRendering();
  const c0 = buf.getChannelData(0),
    c1 = buf.getChannelData(1);
  const db = x => (20 * Math.log10(x + 1e-9)).toFixed(1);
  const rows = segs.map(([name, a, b]) => {
    let pk = 0,
      ss = 0,
      c = 0,
      nan = 0;
    for (let i = Math.floor(a * SR); i < Math.min(c0.length, Math.floor(b * SR)); i++) {
      const v = Math.max(Math.abs(c0[i]), Math.abs(c1[i]));
      if (!Number.isFinite(v)) {
        nan++;
        continue;
      }
      pk = Math.max(pk, v);
      ss += c0[i] * c0[i];
      c++;
    }
    const rms = 10 * Math.log10(ss / Math.max(1, c) + 1e-12);
    if (name.startsWith('bed:') && name.endsWith('4-5s') && rms < -50) errs.push(`${name}: the bed went quiet`);
    return `${name.padEnd(20)} peak ${db(pk)} dB  rms ${(10 * Math.log10(ss / Math.max(1, c) + 1e-12)).toFixed(1)} dB${nan ? '  NaN ' + nan : ''}`;
  });
  const bad = rows.filter(r => r.includes('NaN')).length + errs.length; // after rows: they add quiet beds to errs
  report(
    `AUDIOTEST effects=${segs.length} cues=${nCue} errors=${bad} init=${initMs}ms\n${errs.join('\n')}${errs.length ? '\n' : ''}${rows.join('\n')}`
  );
}

export async function setup(q) {
  // the tools work with every scene: all their code first (it loads on demand in the show, scenes/registry.js)
  await loadAll([q.get('scene')], 8);
  for (const m of q.getAll('import')) {
    const u = new URL(m, import.meta.url);
    if (u.origin === location.origin) await import(u.href); // only this site's own modules
  }
  if (q.get('hud') === '0') document.body.classList.add('capture');
  if (q.has('seed')) setSeed(+q.get('seed') || 1);
  const era = q.get('era');
  if (ERAS[era]) {
    state.eraMode = era;
    setEra(ERAS[era]);
  }
  if (q.get('crt') === '0') {
    GL.on = false;
    document.body.classList.remove('gl');
  }
  const ver = q.get('ver');
  VER.pin = ver === 'orig' || ver === 'nerv' ? ver : q.has('scene') ? 'orig' : null;
  if (q.get('stress') === '1') return stress(q.has('only') ? q.get('only').split(',') : null);
  if (q.get('audiotest') === '1') return audioTest();
  if (q.get('perf') === '1') return perf();

  const id = q.get('scene');
  if (id && id !== 'dash' && EVS[id]) startEvent(id);
  else if (id === 'dash' || q.has('wid')) {
    state.scene = makeDash();
    state.scene.t0 = state.now;
    applyDur(state.scene);
  }
  if (q.has('wid')) forceWidgets(q.get('wid').split(','));
  if (q.has('free') && GL.on) {
    const [x = 0, y = 0, z = 2.2, yaw = 0, pitch = 0, roll = 0, fov = 25.6] = q.get('free').split(',').map(Number),
      r = Math.PI / 180;
    Object.assign(GL.free.a, { x, y, z, yaw: yaw * r, pitch: pitch * r, roll: roll * r, fov });
    GL.free.on = 1;
    setSharp(true);
  }
  if (q.get('view') === '0') GL.whole = true;
  const t = +q.get('t') || 0;
  if (t > 0) fastForward(t);
  if (q.get('freeze') === '1') state.paused = true;
  window.__nerv = { state, W, H, GL };
}
