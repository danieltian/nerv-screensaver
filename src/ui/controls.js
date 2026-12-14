import { state } from '../core/state.js';
import { resize } from '../core/canvas.js';
import { LS } from '../core/storage.js';
import { toast } from './toast.js';
import { AU } from '../audio/engine.js';
import { MZ, musApply, musFromFiles, musLoad, musPick, musUI, trkKey } from '../audio/music.js';
import { auInit } from '../audio/init.js';
import { sfx } from '../audio/sfx.js';
import { makeDash } from '../dash/layout.js';
import { GL } from '../render/crt.js';
import { advance, go, startDash } from '../app.js';
import { $, bCrt, bMus, bPause, bSnd, hud, vol } from './dom.js';
import { SCN, goScene, scnI, stepScene } from './scene-picker.js';
import { steerKey, toggleFree } from './freecam.js';
import { stepLaunch, toggleAud } from './standby.js';
import { AUDIO } from './launch/kit.js';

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
function toggleGlow() {
  state.glowOn = !state.glowOn;
  $('bGlow').setAttribute('aria-pressed', String(state.glowOn));
  toast(state.glowOn ? 'GLOW // ON' : 'GLOW // OFF');
}
function togglePause() {
  state.paused = !state.paused;
  bPause.setAttribute('aria-pressed', String(state.paused));
  toast(state.paused ? 'PAUSED // 停止' : 'RESUMED // 再開');
}
/* SOUND (the effects, AU.fx) and MUSIC (AU.mus) are separate switches (owner, 2026-12-13: the launch screen's two
   checkboxes, and S and M in the settings): each has its own bus, and the audio runs (AU.on) while either is on. */
function audioOn() {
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
  AU.sbus.gain.setTargetAtTime(AU.fx ? 0.9 : 0, C.currentTime, 0.1);
  musLoad();
  musApply();
  return true;
}
function audioOff() {
  AU.on = false;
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
function setFx(on) {
  AU.fx = on;
  LS.set('nerv-fx', on ? '1' : '0');
  bSnd.setAttribute('aria-pressed', String(on));
  if (AU.C) AU.sbus.gain.setTargetAtTime(on ? 0.9 : 0, AU.C.currentTime, 0.1);
}
function setMusic(on) {
  AU.mus = on;
  LS.set('nerv-mus', on ? '1' : '0');
  bMus.setAttribute('aria-pressed', String(on));
  if (AU.C) AU.mbus.gain.setTargetAtTime(on ? 1 : 0, AU.C.currentTime, 0.1);
}
// the audio follows the two switches: on while either is, off (and the context suspended) when neither is
function audioFollow() {
  if (AU.fx || AU.mus) return AU.on || audioOn();
  if (AU.on) audioOff();
  return false;
}
function toggleSound() {
  setFx(!AU.fx);
  if (audioFollow() && AU.fx) afterResume(() => sfx('ok'));
  toast(AU.fx ? 'SOUND // ON' : 'SOUND // OFF');
}
function toggleMusic() {
  setMusic(!AU.mus);
  audioFollow();
  toast(AU.mus ? 'MUSIC // ON' : 'MUSIC // OFF');
}
function engage() {
  if (booted) return;
  booted = true;
  gear.disabled = false; // the options tab and the frame counter, hidden on the launch screen (styles.css)
  document.body.classList.remove('standby');
  if (state.standby) state.standby = 'leaving';
  bootEl.classList.add('gone');
  setTimeout(() => {
    bootEl.hidden = true;
  }, 700);
  // what plays is what the launch screen's checkboxes say (ui/standby.js)
  setFx(AUDIO.fx);
  setMusic(AUDIO.mus);
  if (audioFollow() && AU.fx)
    afterResume(() => {
      sfx('stamp');
      setTimeout(() => sfx('chatter'), 350);
    });
  if (!state.trans) {
    if (scnI > 0) goScene(SCN[scnI][0]);
    else go(startDash);
  }
  wake(4500);
}
// the music track (owner, 2026-12-11; AUTO, the crossfader following the screens, removed 2026-12-12): either song
const TRK = { db: $('trkDb'), st: $('trkSt') };
export function trkUI() {
  for (const [k, b] of Object.entries(TRK)) b.setAttribute('aria-pressed', String(MZ.pick === k));
}
for (const [k, b] of Object.entries(TRK))
  b.addEventListener('click', () => {
    musPick(k);
    trkUI();
    wake();
  });
$('bNext').addEventListener('click', () => {
  if (!state.trans) advance();
});
$('bFs').addEventListener('click', toggleFs);
bCrt.addEventListener('click', toggleCrt);
$('bGlow').addEventListener('click', toggleGlow);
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
  if (tg && tg.closest && tg.closest('#hud,#gear,#boot,#fps,#fpsG,#pad,#ver')) return;
  advance();
  wake();
});
addEventListener('mousemove', () => wake());
addEventListener('pointerdown', () => wake());
$('bGo').addEventListener('click', engage);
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
  // the launch screen: Enter (or Space) launches, S and M tick the checkboxes, ← → step through the designs
  if (!booted) {
    if ((k === 'enter' || k === ' ') && tg !== 'BUTTON') {
      e.preventDefault();
      engage();
    } else if (k === 's') toggleAud('fx');
    else if (k === 'm') toggleAud('mus');
    else if (k === 'arrowright' || k === 'arrowleft') {
      e.preventDefault();
      stepLaunch(k === 'arrowright' ? 1 : -1);
    }
    return;
  }
  if (k === 'escape') {
    if (!hud.hidden) closeHud();
    return;
  }
  // with the free cam on, W A S D R F Q E steer it (ui/freecam.js) before anything else sees them
  if (steerKey(e)) return wake();
  if (k === ' ' || k === 'n') {
    if (tg !== 'BUTTON' || k !== ' ') {
      e.preventDefault();
      if (!state.trans) advance();
    }
  } else if (k === 'arrowright' || k === 'arrowleft') {
    e.preventDefault();
    stepScene(k === 'arrowright' ? 1 : -1);
    return; // stepScene wakes the HUD's idle timer itself
  } else if (k === 'f') toggleFs();
  else if (k === 'c') toggleFree();
  else if (k === 'v') toggleCrt();
  else if (k === 'p') togglePause();
  else if (k === 's') toggleSound();
  else if (k === 'm') toggleMusic();
  else if (k === 't') setCycle(CYCS[(CYCS.indexOf(state.cyc) + 1) % CYCS.length]);
  else if (k === 'g') toggleGlow();
  else if (k === 'h') toggleGear();
  else return;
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
