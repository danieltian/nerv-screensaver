import { state } from '../core/state.js';
import { resize } from '../core/canvas.js';
import { LS } from '../core/storage.js';
import { toast } from './toast.js';
import { ERAS, setEra } from '../core/era.js';
import { AU } from '../audio/engine.js';
import { musApply, musFromFiles, musLoad, musUI, trkKey } from '../audio/music.js';
import { auInit } from '../audio/init.js';
import { sfx } from '../audio/sfx.js';
import { makeDash } from '../dash/layout.js';
import { GL } from '../render/crt.js';
import { advance, go, startDash, startEvent } from '../app.js';
import { $, bCrt, bMus, bPause, bSnd, eraL, hud, hudEra, vol } from './dom.js';
import { SCN, goScene, scnI, stepScene } from './scene-picker.js';

export let idleT,
  gearHidden = false,
  booted = false;
const bootEl = $('boot'),
  gear = $('gear');
// the emblem button is always there; the settings panel stays open until the emblem, its X or Esc closes it. Only the cursor hides when idle.
export function wake(ms = 3500) {
  document.body.classList.remove('idle');
  clearTimeout(idleT);
  if (!booted) return;
  idleT = setTimeout(() => {
    if (hud.hidden) document.body.classList.add('idle');
  }, ms);
}
function openHud() {
  hud.hidden = false;
  gear.setAttribute('aria-expanded', 'true');
  musUI();
  wake();
}
function closeHud() {
  hud.hidden = true;
  gear.setAttribute('aria-expanded', 'false');
  if (!gearHidden)
    try {
      gear.focus({ preventScroll: true });
    } catch (e) {}
}
function toggleHud() {
  if (hud.hidden) openHud();
  else closeHud();
}
function toggleGear() {
  gearHidden = !gearHidden;
  document.body.classList.toggle('nogear', gearHidden);
  if (gearHidden && !hud.hidden) closeHud();
  toast(gearHidden ? 'OPTIONS BUTTON HIDDEN // H TO SHOW' : 'OPTIONS BUTTON // SHOWN');
}
export function eraLabel() {
  eraL.textContent = state.eraMode === 'auto' ? 'AUTO' : state.eraMode.toUpperCase();
  hudEra.textContent = 'ERA: ' + (state.eraMode === 'auto' ? 'AUTO' : ERAS[state.eraMode].name);
}
function cycleEra() {
  const m = ['auto', 'tv', 'eoe', 'rb'];
  state.eraMode = m[(m.indexOf(state.eraMode) + 1) % m.length];
  LS.set('nerv-era', state.eraMode);
  eraLabel();
  if (state.eraMode === 'auto') toast('ERA // AUTO CYCLE');
  else {
    setEra(ERAS[state.eraMode], true);
    if (!state.trans) go(startDash);
  }
}
/* cycle timing: a slider with a stop per setting and a label under each stop (owner's request, in place of a row of
   buttons). The slider shows the setting; a label can be clicked too. */
const CYCS = [0, 5, 10, 15, 20, 30, 45, 60, 120],
  CYCL = ['NATURAL', '5 S', '10 S', '15 S', '20 S', '30 S', '45 S', '60 S', '2 MIN'],
  cycR = $('cycR'),
  cycT = $('cycT');
const cycText = v =>
  v ? `every ${CYCL[CYCS.indexOf(v)].replace(' S', ' seconds').replace('2 MIN', '2 minutes')}` : 'natural timing';
export function cycUI() {
  const i = Math.max(0, CYCS.indexOf(state.cyc));
  cycR.value = String(i);
  cycR.setAttribute('aria-valuetext', cycText(CYCS[i]));
  cycR.style.setProperty('--f', String(i / (CYCS.length - 1)));
  [...cycT.children].forEach((b, k) => b.classList.toggle('on', k === i));
}
function setCycle(v, quiet) {
  state.cyc = v;
  LS.set('nerv-cycle', String(v));
  cycUI();
  if (state.scene) state.scene.dur = state.cyc > 0 ? state.cyc : state.scene.nat || state.scene.dur;
  if (!quiet) toast(state.cyc > 0 ? `CYCLE // EVERY ${CYCL[CYCS.indexOf(v)]}` : 'CYCLE // NATURAL TIMING');
}
function toggleFs() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else {
      const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => toast('FULLSCREEN UNAVAILABLE HERE'));
      else if (!p) toast('FULLSCREEN UNAVAILABLE HERE');
    }
  } catch (e) {
    toast('FULLSCREEN UNAVAILABLE HERE');
  }
}
function toggleCrt() {
  GL.crt = !GL.crt;
  const off = !GL.crt;
  document.body.classList.toggle('nocrt', off);
  bCrt.setAttribute('aria-pressed', String(!off));
  toast(off ? 'CRT FILTER // OFF' : 'CRT FILTER // ON');
}
function togglePause() {
  state.paused = !state.paused;
  bPause.setAttribute('aria-pressed', String(state.paused));
  toast(state.paused ? 'PAUSED // 停止' : 'RESUMED // 再開');
}
function soundOn() {
  if (!auInit()) {
    toast('AUDIO UNAVAILABLE IN THIS BROWSER');
    return false;
  }
  AU.on = true;
  const C = AU.C;
  const p = C.resume && C.resume();
  if (p && p.catch) p.catch(() => {});
  AU.master.gain.cancelScheduledValues(C.currentTime);
  AU.master.gain.setTargetAtTime(AU.vol, C.currentTime, 0.05);
  AU.bed.gain.setTargetAtTime(1, C.currentTime, 0.6);
  bSnd.setAttribute('aria-pressed', 'true');
  LS.set('nerv-snd', '1');
  musLoad();
  musApply();
  return true;
}
function soundOff() {
  AU.on = false;
  bSnd.setAttribute('aria-pressed', 'false');
  LS.set('nerv-snd', '0');
  if (AU.C) {
    const C = AU.C;
    AU.master.gain.setTargetAtTime(0, C.currentTime, 0.05);
    AU.bed.gain.setTargetAtTime(0, C.currentTime, 0.05);
    setTimeout(() => {
      if (!AU.on) C.suspend && C.suspend().catch(() => {});
    }, 300);
  }
}
const afterResume = f => {
  const p = AU.C && AU.C.resume && AU.C.resume();
  Promise.resolve(p).then(f, () => {});
};
function toggleSound() {
  if (AU.on) {
    soundOff();
    toast('SOUND // OFF');
  } else if (soundOn()) {
    toast(AU.mus ? 'SOUND // ON  —  MUSIC + EFFECTS' : 'SOUND // ON  —  EFFECTS ONLY');
    afterResume(() => sfx('ok'));
  }
}
function setMusic(on) {
  AU.mus = on;
  LS.set('nerv-mus', on ? '1' : '0');
  bMus.setAttribute('aria-pressed', String(on));
  if (AU.C) AU.mbus.gain.setTargetAtTime(on ? 1 : 0, AU.C.currentTime, 0.1);
}
function toggleMusic() {
  setMusic(!AU.mus);
  toast(AU.mus ? 'MUSIC // ON' : 'MUSIC // OFF');
}
function engage(withSound) {
  if (booted) return;
  booted = true;
  if (state.standby) state.standby = 'leaving';
  bootEl.classList.add('gone');
  setTimeout(() => {
    bootEl.hidden = true;
  }, 700);
  if (withSound) {
    setMusic(true);
    if (soundOn())
      afterResume(() => {
        sfx('stamp');
        setTimeout(() => sfx('chatter'), 350);
      });
  }
  if (!state.trans) {
    if (scnI > 0) goScene(SCN[scnI][0]);
    else go(startDash);
  }
  wake(4500);
}
const EV_KEYS = [null, 'alert', 'magi', 'title', 'seele', 'battery', 'activate', 'angel', 'yashima', 'tree'];
$('bNext').addEventListener('click', () => {
  if (!state.trans) advance();
});
$('bEra').addEventListener('click', cycleEra);
$('bFs').addEventListener('click', toggleFs);
bCrt.addEventListener('click', toggleCrt);
bPause.addEventListener('click', togglePause);
bSnd.addEventListener('click', toggleSound);
bMus.addEventListener('click', toggleMusic);
CYCL.forEach((l, k) => {
  // a label under each stop, centred on it; clicking it moves the slider there
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = l;
  b.tabIndex = -1; // the slider itself is the keyboard control
  b.style.setProperty('--f', String(k / (CYCL.length - 1)));
  b.addEventListener('click', () => {
    setCycle(CYCS[k]);
    wake();
  });
  cycT.appendChild(b);
});
// dragging updates as it goes (quietly); letting go announces the setting
cycR.addEventListener('input', () => {
  setCycle(CYCS[+cycR.value], true);
  wake();
});
cycR.addEventListener('change', () => setCycle(CYCS[+cycR.value]));
// the volume slider's fill (see the sliders in styles.css)
export const volFill = () => vol.style.setProperty('--f', String(+vol.value / 100));
vol.addEventListener('input', () => {
  volFill();
  AU.vol = +vol.value / 100;
  LS.set('nerv-vol', vol.value);
  if (AU.C && AU.on) AU.master.gain.setTargetAtTime(AU.vol, AU.C.currentTime, 0.05);
});
addEventListener('click', e => {
  if (!booted || state.trans || e.button !== 0) return;
  const tg = e.target;
  if (tg && tg.closest && tg.closest('#hud,#gear,#boot,#fps,#fpsG')) return;
  advance();
  wake();
});
addEventListener('mousemove', () => wake());
addEventListener('pointerdown', () => wake());
$('bGo').addEventListener('click', () => engage(true));
$('bQuiet').addEventListener('click', () => engage(false));
gear.addEventListener('click', toggleHud);
$('hudX').addEventListener('click', closeHud);
$('bLoadMus').addEventListener('click', () => $('musIn').click());
$('musIn').addEventListener('change', () => {
  const fl = [...($('musIn').files || [])];
  $('musIn').value = '';
  if (fl.length) musFromFiles(fl);
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const fl = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  if (!booted || !fl.length) return;
  if (fl.some(f => trkKey(f.name))) {
    musFromFiles(fl);
    return;
  }
  toast('DROP BOTH MP3s TO LOAD THE MUSIC');
});
document.addEventListener('visibilitychange', () => {
  if (!AU.C) return;
  if (document.hidden) AU.C.suspend && AU.C.suspend().catch(() => {});
  else if (AU.on) AU.C.resume && AU.C.resume().catch(() => {});
});
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target.tagName;
  if (tg === 'SELECT' || tg === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (!booted) {
    if (k === 'escape') engage(false);
    else if ((k === 'enter' || k === ' ') && tg !== 'BUTTON') {
      e.preventDefault();
      engage(true);
    }
    return;
  }
  if (k === 'escape') {
    if (!hud.hidden) closeHud();
    return;
  }
  if (k === ' ' || k === 'n') {
    if (tg !== 'BUTTON' || k !== ' ') {
      e.preventDefault();
      if (!state.trans) advance();
    }
  } else if (k === 'arrowright' || k === 'arrowleft') {
    e.preventDefault();
    stepScene(k === 'arrowright' ? 1 : -1);
    return; // stepScene wakes the HUD's idle timer itself
  } else if (k === 'e') cycleEra();
  else if (k === 'f') toggleFs();
  else if (k === 'c') toggleCrt();
  else if (k === 'p') togglePause();
  else if (k === 's') toggleSound();
  else if (k === 'm') toggleMusic();
  else if (k === 't') setCycle(CYCS[(CYCS.indexOf(state.cyc) + 1) % CYCS.length]);
  else if (k === 'g') {
    state.glowOn = !state.glowOn;
    toast(state.glowOn ? 'GLOW // ON' : 'GLOW // OFF');
  } else if (k === 'h') toggleGear();
  else if (/^[0-9]$/.test(k) && !state.trans) {
    const id = EV_KEYS[+k];
    go(id ? () => startEvent(id) : startDash);
  } else return;
  wake();
});
let rzT;
addEventListener('resize', () => {
  resize();
  clearTimeout(rzT);
  rzT = setTimeout(() => {
    if (state.scene && state.scene.type === 'dash') {
      const t0 = state.scene.t0,
        d = state.scene.dur,
        n = state.scene.nat;
      state.scene = makeDash();
      state.scene.t0 = t0;
      state.scene.dur = d;
      state.scene.nat = n;
    }
  }, 150);
});
