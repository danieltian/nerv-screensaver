import './dash/widgets/index.js';
import { state } from './core/state.js';
import { resize } from './core/canvas.js';
import { pick } from './core/util.js';
import { IDB, LS } from './core/storage.js';
import { loadAll } from './scenes/registry.js';
import { ERAS, setEra } from './core/era.js';
import { LOGO } from './core/logo.js';
import { AU } from './audio/engine.js';
import { musUI, setMood } from './audio/music.js';
import { makeDash } from './dash/layout.js';
import { glInit } from './render/crt.js';
import { DASH_MOOD, applyDur, frame } from './app.js';
import { $, bMus, vol } from './ui/dom.js';
import { cycUI, trkUI, volFill } from './ui/controls.js';
import { freeUI } from './ui/freecam.js';
import { launchFonts } from './ui/standby.js';
import './ui/fps.js';
import './ui/gestures.js';

/* ---------- boot ---------- */
// The web fonts' stylesheet comes with media="print" (index.html), so it never holds up the first paint or the
// scripts. Switch it on once it has arrived (a print sheet that has loaded has a .sheet), and only then ask for
// the faces: before that the browser knows no "Noto Serif JP" to load.
function fontCss() {
  const l = document.getElementById('gf');
  return new Promise(res => {
    if (!l || l.media !== 'print') return res();
    const on = () => {
      l.media = 'all';
      res();
    };
    if (l.sheet) return on();
    l.addEventListener('load', on, { once: true });
    l.addEventListener('error', on, { once: true });
    setTimeout(on, 8000);
  });
}
// The Japanese web font is split into subsets. Load the ones covering every kanji and kana the scenes draw
// (canvas text does not trigger font loading by itself).
async function usedGlyphs() {
  const urls = [
    ...new Set(
      performance
        .getEntriesByType('resource')
        .map(e => e.name)
        .filter(u => /\.js(\?|$)/.test(u))
    ),
  ];
  const txt = await Promise.all(
    urls.map(u =>
      fetch(u, { cache: 'force-cache' })
        .then(r => r.text())
        .catch(() => '')
    )
  );
  return [...new Set(txt.join('').match(/[　-ヿ㐀-鿿＀-￯]/g) || [])].join('');
}
{
  const nc = document.createElement('canvas');
  nc.width = nc.height = 128;
  const nx = nc.getContext('2d'),
    id = nx.createImageData(128, 128);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.random() * 255;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
    id.data[i + 3] = 255;
  }
  nx.putImageData(id, 0, 0);
  $('noise').style.backgroundImage = `url(${nc.toDataURL()})`;
}
// The launch screen's own faces and kanji come first, and the loading screen waits for these alone; then every
// face and every kanji the scenes draw. The launch screen's kanji are read from its own source (ui/standby.js
// launchFonts, which also loads the design picked for this visit), so they can't drift. (These run once this module
// has, so state.standby is known: test and capture URLs load no launch screen.)
const consoleFonts = !document.fonts
  ? Promise.resolve().then(() => state.standby && launchFonts())
  : fontCss()
      .then(() =>
        Promise.all([
          state.standby && launchFonts(),
          document.fonts.load('900 20px "Archivo"'),
          document.fonts.load('800 20px "Archivo"'),
          document.fonts.load('700 20px "Archivo Narrow"'),
          document.fonts.load('600 20px "Archivo Narrow"'),
        ])
      )
      .catch(() => {});
// the scenes' code streams in behind the launch screen once the console's own type has been asked for: the scene
// picked in the settings first (if any), then the rest a few at a time (scenes/registry.js)
const scenesIn = consoleFonts.then(() => loadAll([LS.get('nerv-scene', '')], 4));
if (document.fonts)
  consoleFonts
    .then(usedGlyphs)
    .then(jp =>
      Promise.all([
        document.fonts.load('900 40px "Noto Serif JP"', jp + 'EPISODE:0123456789NERVWILLE'),
        document.fonts.load('700 40px "Noto Serif JP"', jp + 'ABC'),
        document.fonts.load('900 20px "Archivo"'),
        document.fonts.load('800 20px "Archivo"'),
        document.fonts.load('700 20px "Archivo"'),
        document.fonts.load('700 20px "Archivo Narrow"'),
        document.fonts.load('600 20px "Archivo Narrow"'),
        document.fonts.load('500 20px "Archivo Narrow"'),
        document.fonts.load('20px "VT323"'),
        document.fonts.load('700 20px "Barlow Condensed"'),
        document.fonts.load('600 20px "Barlow Condensed"'),
        document.fonts.load('20px "Share Tech Mono"'),
      ])
    )
    .catch(() => {});
// the kanji of the scenes that arrived after that first request (usedGlyphs reads the scripts loaded so far)
if (document.fonts)
  scenesIn
    .then(usedGlyphs)
    .then(jp =>
      Promise.all([
        document.fonts.load('900 40px "Noto Serif JP"', jp),
        document.fonts.load('700 40px "Noto Serif JP"', jp),
      ])
    )
    .catch(() => {});
document.querySelectorAll('img.nlogo').forEach(i => (i.src = LOGO.src));
glInit();
resize();
setEra(pick(Object.values(ERAS)));
cycUI();
vol.value = String(Math.round(AU.vol * 100));
volFill();
bMus.setAttribute('aria-pressed', String(AU.mus));
state.scene = makeDash();
state.scene.t0 = 0;
// until LAUNCH the frame loop draws the launch screen (ui/standby.js), not a scene, with the options tab and the frame
// counter hidden (styles.css body.standby); test and capture URLs (any query beyond ?era=, ?seed=, ?launch= and ?lt=) draw
// scenes from the start as before
state.standby = [...new URLSearchParams(location.search).keys()].every(k =>
  ['era', 'seed', 'launch', 'lt'].includes(k)
);
document.body.classList.toggle('standby', !!state.standby);
// the loading screen (index.html): the program is running; it comes off once the web fonts are in, so the launch
// console appears in its own type, or after 3 s with whatever has arrived. Test and capture URLs skip it.
{
  const ld = $('load'),
    ok = id => {
      const b = $(id);
      if (b) {
        b.textContent = 'OK';
        b.className = 'ok';
      }
    },
    off = () => ld && ld.isConnected && requestAnimationFrame(() => requestAnimationFrame(() => ld.remove()));
  ok('ldP');
  if (!state.standby) ld && ld.remove();
  else {
    consoleFonts.then(() => (ok('ldF'), off()));
    setTimeout(off, 3000);
  }
}
applyDur(state.scene);
state.dashN = 1;
setMood(DASH_MOOD[state.scene.alert]);
musUI();
trkUI();
freeUI();
IDB.open()
  .then(ok => (ok ? IDB.all() : {}))
  .then(all => {
    for (const k in all) {
      const v = all[k];
      if (v && v.ab) AU.user[k] = { name: String(v.name || 'file'), ab: v.ab, buf: null };
    }
  });
// keyboard focus on LAUNCH, so Enter starts; a touchscreen has no keyboard and would only show the focus ring
if (!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches))
  try {
    $('bGo').focus({ preventScroll: true });
  } catch (e) {}
// test and capture mode: ?scene=psycho&era=tv&t=4.4&freeze=1&hud=0 (see docs/ARCHITECTURE.md, Testing)
// A failure here must not stop the show from starting.
if (location.search.length > 1)
  try {
    await (await import('./dev.js')).setup(new URLSearchParams(location.search));
  } catch (e) {
    console.error('test mode', e);
  }
requestAnimationFrame(frame);
