import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { LS } from '../core/storage.js';
import { go, startDash, startEvent } from '../app.js';
import { loadScene, loaded } from '../scenes/registry.js';
import { $ } from './dom.js';
import { booted, wake } from './controls.js';
import { buildPreviews } from './previews.js';
import { sceneToast } from './toast.js';

const SCENES = [
  ['dash', 'Monitors'],
  ['alert', 'Alert'],
  ['danger', 'Danger / Refused / Emergency'],
  ['magi', 'MAGI vote'],
  ['title', 'Title card'],
  ['seele', 'SEELE'],
  ['battery', 'Battery limit'],
  ['activate', 'Activation'],
  ['angel', 'Angel detected'],
  ['yashima', 'Yashima'],
  ['tree', 'Instrumentality'],
  ['pattern', 'Blood pattern'],
  ['bloodtype', 'Blood type: Blue'],
  ['protect', 'Type-B defense'],
  ['lost', 'Signal lost'],
  ['psycho', 'Psychograph'],
  ['hexpen', 'A.T. Field penetration'],
  ['syncbars', 'Sync columns'],
  ['brain', 'Brainwave'],
  ['fieldlines', 'Field lines'],
  ['solenoid', 'Solenoid graph'],
  ['energy', 'Energy observation'],
  ['fuel', 'Fuel bundle'],
  ['sysboot', 'System boot'],
  ['intruder', 'Intruder alert'],
  ['topo', 'Tokyo-3 map'],
  ['word', 'Password / Delete / Top secret / 601'],
  ['deleted', 'Deleted records'],
  ['atstatus', 'A.T. Field status'],
  ['coolant', 'Coolant cycle'],
  ['hexemerg', 'Emergency hex wall'],
  ['schematic', 'EVA schematic'],
  ['neuron', 'Synapse map'],
  ['harmonics', 'Harmonics'],
  ['essence', 'Psychic essence signal'],
  ['multinom', 'Multinominal analysis'],
  ['warnbig', 'Warning / damage control'],
  ['dump', 'Memory dump'],
  ['trace', 'Intruder trace path'],
  ['netmap', 'MAGI network'],
  ['magihex', 'Protect 696 lattice'],
  ['atproject', 'A.T. Field project'],
  ['terrain', 'Terrain contours'],
  ['logic', 'LOGICsys'],
  ['genetic', 'Genetic pattern'],
  ['mentox', 'Mental toxicity'],
  ['net3d', 'Network status'],
  ['bodymesh', 'Wireframe body'],
  ['reserve', 'Reserve energy (SEG)'],
  ['levelwall', 'Level wall'],
  ['torus', 'Inner torus (5th Angel)'],
  ['capture', 'Capture target'],
  ['decon', 'Decontamination'],
  ['slots', 'Circuit disconnect'],
  ['die', 'Circuit die (interstitial)'],
  ['overlay', 'EVA plate overlay'],
  ['life', 'LIFE bars (safety line)'],
  ['plugdepth', 'Entry plug gauges'],
  ['restraint', 'Restraint release'],
  ['orbit', 'Orbital tracking'],
  ['blast', 'Blast radius'],
  ['geofront', 'Base cross-section'],
  ['selfdestruct', 'Self-destruct'],
  ['seismic', 'Seismic array'],
  ['catapult', 'Launch route'],
  ['radar', 'Search radar'],
  ['sonar', 'Lake sonar'],
  ['shelters', 'Evacuation shelters'],
  ['recon', 'Satellite recon'],
  ['thermal', 'Thermal imaging'],
  ['bulkhead', 'Bulkhead control'],
  ['turrets', 'Weapon systems'],
  ['lissajous', 'Sync oscilloscope'],
  ['cityshift', 'City retraction'],
  ['weather', 'Atmospheric data'],
  ['comms', 'Communications'],
  ['cardio', 'Pilot vital signs'],
  ['horizon', 'Flight attitude'],
  ['bakelite', 'Containment injection'],
  ['cable', 'Umbilical cable'],
  ['cipher', 'Decryption'],
  ['freight', 'Freight elevators'],
  ['teletype', 'Teleprinter'],
  ['jamming', 'Electronic warfare'],
  ['satlink', 'Satellite uplink'],
  ['traffic', 'Traffic control'],
  ['grid', 'Power grid'],
  ['perimeter', 'Perimeter sensors'],
  ['spectrum', 'Spectral analysis'],
  ['chrono', 'Clock synchronization'],
  ['airlock', 'Airlock cycle'],
  ['crane', 'Gantry crane'],
  ['vault', 'Vault locks'],
  ['radiation', 'Radiation monitoring'],
  ['lifesupport', 'Life support'],
  ['tapelib', 'Tape library'],
  ['analyzer', 'Logic analyzer'],
  ['access', 'Access control'],
  ['firesupp', 'Fire suppression'],
  ['selftest', 'MAGI self-diagnostic'],
];
// scene list: RANDOM, or lock the show to one scene (clicks, SPACE and the cycle timer then replay only that scene)
export const SCN = [['random', 'Random'], ...SCENES],
  scList = $('scList'),
  scBtn = $('scBtn'),
  scName = $('scName'),
  scPrev = $('scPrev'),
  scNext = $('scNext');
export let scnI = Math.max(
    0,
    SCN.findIndex(s => s[0] === LS.get('nerv-scene', 'random'))
  ),
  scAct = 0;
// each item: a square preview icon (src/ui/previews.js fills it in) and the scene's name
const ICONS = [];
SCN.forEach(([v, l], i) => {
  const li = document.createElement('li'),
    ic = document.createElement('canvas'),
    nm = document.createElement('span');
  li.id = 'sco-' + v;
  li.setAttribute('role', 'option');
  ic.className = 'th';
  ic.width = ic.height = 80;
  ic.setAttribute('aria-hidden', 'true');
  nm.textContent = l.toUpperCase();
  li.append(ic, nm);
  ICONS.push([v, ic]);
  li.addEventListener('click', e => {
    e.stopPropagation();
    closeList(true);
    pickScene(i);
  });
  scList.appendChild(li);
});
function scUI() {
  scName.textContent = SCN[scnI][1].toUpperCase();
  [...scList.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === scnI)));
  scPrev.disabled = scnI === 0;
  scNext.disabled = scnI === SCN.length - 1;
}
// a scene asked for by name: its code is loaded first if it hasn't arrived yet, then the cut; if another scene is
// asked for meanwhile, only the latest is shown
let want = null;
export function goScene(id) {
  want = id;
  if (id === 'random') return go(() => startEvent());
  if (id === 'dash') return go(startDash);
  if (loaded(id)) return go(() => startEvent(id));
  loadScene(id).then(
    () => {
      if (want !== id) return;
      if (state.trans) state.scPend = id;
      else go(() => startEvent(id));
    },
    () => {}
  );
}
function pickScene(i) {
  scnI = clamp(i, 0, SCN.length - 1);
  LS.set('nerv-scene', SCN[scnI][0]);
  scUI();
  wake();
  if (!booted) return;
  if (state.trans) state.scPend = SCN[scnI][0];
  else goScene(SCN[scnI][0]);
}
// the arrow keys (owner, 2026-12-11): the next or previous scene in this list from the one on screen, wrapping
// round. During a cut it counts from the scene the cut is going to. With a scene picked, the pick moves with it; on
// RANDOM the show jumps there and goes on at random afterwards. A toast at the bottom centre names it.
let nav = null; // the last scene the arrows asked for, and the cut taking the show there
export function stepScene(d) {
  const n = SCENES.length,
    sc = state.scene,
    cur =
      state.scPend ||
      (nav && state.trans && state.trans === nav.tr ? nav.id : sc ? (sc.type === 'dash' ? 'dash' : sc.id) : null);
  let i = SCENES.findIndex(s => s[0] === cur);
  if (i < 0) i = d > 0 ? -1 : 0;
  const j = (((i + d) % n) + n) % n,
    [id, name] = SCENES[j];
  sceneToast(j + 1, n, name);
  if (scnI !== 0) pickScene(j + 1);
  else {
    wake();
    if (state.trans) state.scPend = id;
    else goScene(id);
  }
  nav = { id, tr: state.trans };
}
function setAct(i) {
  scAct = clamp(i, 0, SCN.length - 1);
  [...scList.children].forEach((li, k) => li.classList.toggle('act', k === scAct));
  const li = scList.children[scAct];
  scList.setAttribute('aria-activedescendant', li.id);
  li.scrollIntoView({ block: 'nearest' });
}
function openList() {
  const r = scBtn.getBoundingClientRect(),
    below = innerHeight - r.bottom - 12,
    above = r.top - 12,
    down = below >= Math.min(320, above);
  scList.style.left = Math.max(8, Math.min(r.left, innerWidth - r.width - 8)) + 'px';
  scList.style.minWidth = r.width + 'px';
  scList.style.maxHeight = Math.max(160, Math.min(420, down ? below : above)) + 'px';
  if (down) {
    scList.style.top = r.bottom + 'px';
    scList.style.bottom = 'auto';
  } else {
    scList.style.top = 'auto';
    scList.style.bottom = innerHeight - r.top + 'px';
  }
  scList.hidden = false;
  // keep the list on screen: it can be wider than its button (long names), so place it by its own width
  scList.style.left = Math.max(8, Math.min(r.left, innerWidth - scList.offsetWidth - 8)) + 'px';
  scBtn.setAttribute('aria-expanded', 'true');
  setAct(scnI);
  buildPreviews(ICONS);
  try {
    scList.focus({ preventScroll: true });
  } catch (e) {}
}
function closeList(focus) {
  if (scList.hidden) return;
  scList.hidden = true;
  scBtn.setAttribute('aria-expanded', 'false');
  if (focus)
    try {
      scBtn.focus({ preventScroll: true });
    } catch (e) {}
}
scBtn.addEventListener('click', () => {
  if (scList.hidden) openList();
  else closeList(true);
});
scPrev.addEventListener('click', () => pickScene(scnI - 1));
scNext.addEventListener('click', () => pickScene(scnI + 1));
scList.addEventListener('keydown', e => {
  const k = e.key;
  if (k === 'ArrowDown') setAct(scAct + 1);
  else if (k === 'ArrowUp') setAct(scAct - 1);
  else if (k === 'Home') setAct(0);
  else if (k === 'End') setAct(SCN.length - 1);
  else if (k === 'PageDown') setAct(scAct + 8);
  else if (k === 'PageUp') setAct(scAct - 8);
  else if (k === 'Enter' || k === ' ') {
    closeList(true);
    pickScene(scAct);
  } else if (k === 'Escape') closeList(true);
  else if (k === 'Tab') closeList(false);
  else return;
  e.preventDefault();
  e.stopPropagation();
});
document.addEventListener('pointerdown', e => {
  if (!scList.hidden && !e.target.closest('#scList,#scBtn')) closeList(false);
});
addEventListener('resize', () => closeList(false));
scUI();
