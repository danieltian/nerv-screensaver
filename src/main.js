import './dash/widgets/index.js';
import './scenes/index.js';
import { state } from './core/state.js';
import { resize } from './core/canvas.js';
import { pick } from './core/util.js';
import { IDB } from './core/storage.js';
import { ERAS, setEra } from './core/era.js';
import { LOGO } from './core/logo.js';
import { AU } from './audio/engine.js';
import { musUI, setMood } from './audio/music.js';
import { makeDash } from './dash/layout.js';
import { glInit } from './render/crt.js';
import { DASH_MOOD, applyDur, frame } from './app.js';
import { $, bMus, vol } from './ui/dom.js';
import { cycUI, eraLabel, volFill } from './ui/controls.js';
import './ui/fps.js';

/* ---------- boot ---------- */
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
if (document.fonts)
  usedGlyphs()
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
document.querySelectorAll('img.nlogo').forEach(i => (i.src = LOGO.src));
glInit();
resize();
setEra(state.eraMode === 'auto' ? pick(Object.values(ERAS)) : ERAS[state.eraMode]);
eraLabel();
cycUI();
vol.value = String(Math.round(AU.vol * 100));
volFill();
bMus.setAttribute('aria-pressed', String(AU.mus));
state.scene = makeDash();
state.scene.t0 = 0;
// until LAUNCH the frame loop draws the launch screen (ui/standby.js), not a scene; test and capture URLs (any
// query beyond ?era= and ?seed=) draw scenes from the start as before
state.standby = [...new URLSearchParams(location.search).keys()].every(k => k === 'era' || k === 'seed');
applyDur(state.scene);
state.dashN = 1;
setMood(DASH_MOOD[state.scene.alert]);
musUI();
IDB.open()
  .then(ok => (ok ? IDB.all() : {}))
  .then(all => {
    for (const k in all) {
      const v = all[k];
      if (v && v.ab) AU.user[k] = { name: String(v.name || 'file'), ab: v.ab, buf: null };
    }
  });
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
