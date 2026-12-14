import { X } from '../core/canvas.js';
import { LS } from '../core/storage.js';
import { APP } from '../paths.js';
import { LAUNCHES, PICKER } from './launch/index.js';
import { AUDIO, BTN, HIT, lstage } from './launch/kit.js';

/* The launch screen: drawn on the canvas by the frame loop until LAUNCH, through the CRT pass like everything else,
   with no dialog box. There are several designs (src/ui/launch/, listed in launch/index.js; owner, 2026-12-13): one is
   picked at random on each load (?launch=<id> picks one) and, while the owner is choosing, a bar at the foot (#lvar)
   names it and steps through them (← → too). Each keeps the epilepsy warning, LAUNCH, the 音響 SOUND and 音楽 MUSIC
   checkboxes (they say what plays once launched; S and M toggle them) and the fan note.
   The controls are real buttons in #boot (#bGo, and #bFx and #bMu with role="checkbox"), transparent and laid over
   the places the design marks each frame (kit.js hit), so clicks, keyboard focus and screen readers work. Each design
   is its own chunk, loaded when it is first shown, its kanji asked of the web font from its own source. */
const $ = id => document.getElementById(id),
  FOOT = PICKER && LAUNCHES.length > 1 ? 56 : 0,
  Q = new URLSearchParams(location.search),
  want = Q.get('launch'),
  // ?lt=2 holds the design at 2 s from its start, for screenshots (tools/launch-shots.mjs)
  LT = Q.has('lt') ? +Q.get('lt') : NaN;
BTN.go = $('bGo');
BTN.fx = $('bFx');
BTN.mus = $('bMu');
let cur = LAUNCHES.findIndex(l => l[0] === want);
if (cur < 0) cur = Math.floor(Math.random() * LAUNCHES.length);
const got = {},
  pend = {};
let shown = null, // the design on screen: the last one loaded, while the next one loads
  t0 = 0; // when it came on, so each starts from its beginning
export const launchId = () => LAUNCHES[cur][0];

const kanji = s => [...new Set(s.match(/[　-ヿ㐀-鿿＀-￯]/g) || [])].join('');
const src = f =>
  fetch(new URL(`src/ui/launch/${f}.js`, APP), { cache: 'force-cache' })
    .then(r => r.text())
    .catch(() => '');
// a design's kanji (and the Mincho's Latin), read from its source: the Pages build copies these files as they are
function glyphs(...files) {
  if (!document.fonts) return Promise.resolve();
  return Promise.all(files.map(src))
    .then(t => document.fonts.load('900 40px "Noto Serif JP"', kanji(t.join('')) + 'LAUNCH'))
    .catch(() => {});
}
function load(i) {
  const [id, , imp] = LAUNCHES[i];
  if (got[id]) return Promise.resolve(got[id]);
  if (!pend[id])
    pend[id] = imp().then(
      m => (got[id] = m),
      e => {
        console.error('launch screen', id, e);
        delete pend[id];
        return null;
      }
    );
  return pend[id];
}
// the first design and its type, asked for by main.js on the launch screen only (test URLs have none): the loading
// screen waits for these
export function launchFonts() {
  show(cur);
  return Promise.all([load(cur), glyphs('kit', launchId())]);
}
const seen = new Set([launchId()]);
function show(i) {
  const n = LAUNCHES.length;
  cur = ((i % n) + n) % n;
  label();
  const id = launchId();
  if (!seen.has(id)) {
    seen.add(id);
    glyphs(id);
  }
  // and the neighbours, so stepping on is quick
  load(cur).then(() => {
    if (!FOOT) return;
    load((cur + 1) % n);
    load((cur + n - 1) % n);
  });
}
export const stepLaunch = d => show(cur + d);

// the checkboxes: what plays once launched (controls.js engage reads AUDIO)
export function toggleAud(n) {
  AUDIO[n] = !AUDIO[n];
  LS.set(n === 'fx' ? 'nerv-fx' : 'nerv-mus', AUDIO[n] ? '1' : '0');
  ariaAud();
}
function ariaAud() {
  BTN.fx.setAttribute('aria-checked', String(AUDIO.fx));
  BTN.mus.setAttribute('aria-checked', String(AUDIO.mus));
}
ariaAud();
// focus rings only once the keyboard is used to move around (styles.css body.kbd)
addEventListener('keydown', e => e.key === 'Tab' && document.body.classList.add('kbd'));
BTN.fx.addEventListener('click', () => toggleAud('fx'));
BTN.mus.addEventListener('click', () => toggleAud('mus'));

// the evaluation bar
const bar = $('lvar');
function label() {
  if (!FOOT) return;
  $('lvN').textContent = `${String(cur + 1).padStart(2, '0')} / ${LAUNCHES.length}  ${LAUNCHES[cur][1]}`;
}
bar.hidden = !FOOT;
label();
$('lvP').addEventListener('click', () => stepLaunch(-1));
$('lvX').addEventListener('click', () => stepLaunch(1));

// lay the transparent buttons over the places the design marked (stage units × its scale = CSS px)
function place(s) {
  for (const n of ['go', 'fx', 'mus']) {
    const b = BTN[n],
      r = HIT[n],
      css = r ? `${r[0] * s}|${r[1] * s}|${r[2] * s}|${r[3] * s}` : 'none';
    if (b.dataset.r === css) continue;
    b.dataset.r = css;
    if (!r) b.style.display = 'none';
    else
      Object.assign(b.style, {
        display: '',
        left: r[0] * s + 'px',
        top: r[1] * s + 'px',
        width: r[2] * s + 'px',
        height: r[3] * s + 'px',
      });
  }
}

export function drawStandby(t) {
  const m = got[launchId()];
  if (m && m !== shown) {
    shown = m;
    t0 = t;
    document.body.dataset.launch = launchId();
  }
  for (const k in HIT) delete HIT[k];
  const S = lstage(FOOT);
  try {
    if (shown) shown.draw(LT >= 0 ? LT : t - t0, S);
  } finally {
    X.restore();
  }
  place(S.s);
}
