# Architecture

Plain JavaScript ES modules, a 2D canvas, a WebGL post-pass and the Web Audio API. There's **no build step, no framework and no runtime dependencies**. `npm start` only runs a small static file server.

## Why no framework

- About 95 % of the code is an immediate-mode renderer: every frame, the current scene redraws the whole canvas from its own state and the clock.
- React or Vue would only help with the ~300-line settings panel, and they would add a build step and a virtual DOM to a program that has no DOM to diff.
- Plain ES modules give explicit imports, and one file per scene and per widget, at no cost.

## Layout

```
index.html            markup: the loading screen, canvases, launch controls, settings panel; loads styles.css,
                      the web fonts (without blocking) and src/main.js
styles.css            settings panel, start dialog, fallback CSS scanlines
server.js             zero-dependency static server (npm start)
assets/               nerv-logo.png (trimmed, transparent; nerv-logo-original.png is the source); favicon.svg,
                      the tab icon, and its PNG copies (node tools/favicon.mjs renders them)
music/                the two MP3s
src/
  main.js             boot: font loading (the launch console's faces first), the loading screen, first scene,
                      the requestAnimationFrame loop
  app.js              scene manager: go(), startDash(), startEvent(), advance(), transitions, frame()
  dev.js              test and capture mode (URL parameters, see Testing)
  core/
    state.js          `state`: shared scene-manager state (now, scene, trans, paused, eraMode, cyc …)
    canvas.js         the 2D canvas (X), bloom canvas (G), W/H/DPR, status-bar heights, resize(), retarget()
    util.js           seeded RNG (R, rr, ri, pick, chance), noise (n1, fbm), flip(t,hz), mkOnce …
    era.js            ERAS palettes, current era E, A(key,alpha) colours, setEra()
    type.js           fonts (FB, FC, FT, FV, FM, FX, FF), T() text, fit(), clipT()
    draw.js           primitives: FR/SR/L, hexP, chevrons, stripes, lbox, mbox, ruler, seven(), scribble(), DS() …;
                      crtFlicker() / flickered(): the CRT flicker, rolling dark bar and glitch drawn over a scene
    vocab.js          words: labels, log lines, Angel names, alert texts, title generator
    storage.js        LS (localStorage) and IDB (IndexedDB for the viewer's MP3s)
    logo.js           LOGO image
  audio/
    engine.js         AU (context, buses, settings), impulse responses
    init.js           auInit(): builds the bus graph and room tone, pre-renders all samples
    music.js          the soundtrack: load, loop, per-mood level (cue, setMood)
    mech.js           modal-synthesis toolkit (pulse, bank, burst …) and buildSmp(): every mechanical sample
    synth.js          small oscillator and envelope helpers
    sfx.js            SFX table: the named effects the scenes call with sfx(name)
    cues.js           effects cut from the sound-design videos (sfx/): scene cues, sfx() stand-ins, ambient slices
  dash/
    widget.js         WID registry and def()
    widgets/*.js      one file per monitor-wall widget (45); widgets/index.js imports them all
    layout.js         BSP panel layout, makeDash(), panel frames and the reveal animation
    chrome.js         status bar, bottom ticker, drawDash()
  scenes/
    registry.js       EVS registry and EV()
    *.js              one file per full-screen scene (56); scenes/index.js imports them all
  render/
    crt.js            WebGL CRT shader (GL_FS), glInit(), glDraw(); era bezels
    camera.js         off-angle camera: camSet(kind), homography
  ui/
    dom.js            element lookups ($, hud, …)
    scene-picker.js   SCENES list, the scene listbox, ◀ ▶ arrows, scene lock, ← → keys (stepScene)
    gestures.js       swipes (touch strokes, trackpad horizontal wheel bursts) → stepScene
    previews.js       the listbox's square preview icons, each drawn by its scene's own code
    fps.js            the frame-rate counter under the options tab
    standby.js        the launch screen, drawn on the canvas until LAUNCH (by the frame loop while `state.standby`)
    controls.js       settings panel, keyboard, click-to-advance, start dialog, sound on/off
    toast.js          on-screen notices
tools/                headless-browser tools (see Testing)
docs/                 these notes
```

## Frame loop (`app.js` → `frame`)

1. Advance `state.now` by the frame time; capped at 0.1 s, zero while paused.
2. Clear to the era background. Draw the scene:
   - monitor wall: `drawDash(dt)`
   - full-screen scene: `scene.draw(localTime, dt)`
   - an exception in a scene ends that scene instead of freezing the show
3. When the scene's time is up, `advance()`:
   - respects the scene lock from the scene picker
   - otherwise picks the next scene: after a monitor wall, 85 % a full-screen scene; after a scene, back to a monitor wall
4. Transitions run 0.8 s; at the midpoint the scene swaps behind a black frame. Glitches cover the swap.
5. Bloom pre-pass, then the WebGL CRT pass (`glDraw`), which also applies the camera. Without WebGL there is a 2D bloom and the CSS overlays.

**Scene durations:** each scene has a natural `dur`. The CYCLE setting overrides it (`applyDur`).

**Moods:** each scene's mood picks the music track (`setMood`, see `docs/AUDIO.md`).

## Shared state

- **ES module exports are read-only bindings.** Other modules can read `W`, `H`, `E` and so on, but only the owning module can assign them.
- **Window size:** `W`, `H`, `DPR`, `TOPH`, `BOTH` live in `core/canvas.js` and change only through `resize()`.
- **Drawing target:** `X`, `W` and `H` also change, for a moment, through `retarget(ctx, w, h)`: `ui/previews.js` points them at a small offscreen canvas, draws a scene there between frames with `AU.hush` set (so its `sfx()`, `chatS()` and music `cue()` calls do nothing), and puts them back. So a scene or widget must read `X`, `W` and `H` when it draws, never keep a copy of them.
- **Era:** the current era `E` lives in `core/era.js` and changes only through `setEra()`.
- **Everything else** that several modules change goes in the `state` object in `core/state.js`: `state.now`, `state.scene`, `state.paused` and so on.

## Adding a full-screen scene

1. Create `src/scenes/<id>.js`:

   ```js
   import { W, H } from '../core/canvas.js';
   import { flip, mkOnce } from '../core/util.js';
   import { A } from '../core/era.js';
   import { FB, T } from '../core/type.js';
   import { FR } from '../core/draw.js';
   import { sfx } from '../audio/sfx.js';
   import { EV } from './registry.js';

   // era weights (how often it is picked in random mode), mood (music), factory
   EV('myscene', { tv: 2, eoe: 1, rb: 0.5 }, 'tension', () => {
     const once = mkOnce();             // per-scene "do this once" helper for sounds
     return {
       dur: 10,                         // seconds
       // cam: 'mon',                   // optional: force a camera kind, or null for none
       draw(lt, dt) {                   // lt = seconds since the scene started
         FR(0, 0, W, H, '#000');
         once('in', true, () => sfx('stat'));
         if (flip(lt, 6)) T('WARNING', W / 2, H / 2, FB(H * 0.2, 900), A('r'), 'center', 'middle'); // two-cel flash
       },
     };
   });
   ```

2. Add `import './<id>.js';` to `src/scenes/index.js`.
3. Add `['<id>', 'Display name']` to `SCENES` in `src/ui/scene-picker.js` so the scene shows in the picker. Its preview icon is drawn at 3 s; if another moment reads better, add it to `AT` in `src/ui/previews.js`.
4. Check it with `node tools/shoot.mjs <id> --t 3`, then run `node tools/stress.mjs`.

### Conventions

- **Design space:**
  - Draw in CSS pixels (`W×H`).
  - Or call `const s = DS()` for a letterboxed 1600×900 design space; `X.restore()` at the end.
- **Animation:**
  - Animate from `lt`, not by accumulating `dt`. Then `?t=` captures and the stress test reproduce frames exactly.
  - Make random choices in the factory (once per showing), not in `draw`.
  - Blinking is a hard toggle: `flip(lt, hz)` or `Math.floor(lt * hz) % 2`, never an alpha fade. See `docs/VIDEO-ANALYSIS.md` for the measured rates.
- **Colour:** use `A(key)` era colours (`a b g r w c`), so the scene works in all three eras.
- **Portrait (a phone held upright):** check `W < H` at draw time and lay the scene out for it, rather than letting a 16:9 layout shrink to a strip or run off the sides. The usual way is a portrait design space about 900 wide whose height follows the window, with side-by-side parts stacked. Keep the landscape path exactly as it was, and check it pixel by pixel against shots taken before the change. Every scene has a portrait layout since 2026-12-11 (DECISIONS.md).

## Adding a monitor-wall widget

1. Create `src/dash/widgets/<id>.js`:

   ```js
   def('myw', { minW: 160, minH: 100, pref: 'wide', w: 1, era: { tv: 1.5, rb: 0.5 } }, p => {
     // p: the panel (p.cw, p.ch content size, p.style …); set up state here
     return {
       title: 'MY WIDGET',
       draw(x, y, w, h, t, dt) { /* draw inside x, y, w, h; t = state.now */ },
     };
   });
   ```

   - `pref` is `'wide'`, `'tall'`, `'sq'` or `'any'`.
   - `strip: true` makes a one-line strip widget.
   - `full: true` draws edge to edge in cel-style panels.

2. Add it to `src/dash/widgets/index.js`. To also feature it in large panels, add its id to `HERO` in `dash/layout.js`.

## Adding a sound effect

- **A new recorded-style sample:** add it to `buildSmp()` in `audio/mech.js`, using the modal toolkit (see `docs/AUDIO.md`).
- **A new named effect:** add an entry to `SFX` in `audio/sfx.js`. Scenes call it with `sfx('name')`.
- Run `node tools/audio-test.mjs` to check levels.

## Testing

All tools start the static server on a free port and drive headless Edge or Chrome over the DevTools protocol. They need Node 22+ and no npm packages; `BROWSER=` overrides the browser path.

| command | what it does |
|---|---|
| `node tools/shoot.mjs psycho,magi --era tv --t 4.4` | screenshots to `shots/` (`all` = every scene; `--t 1,1.0417` for consecutive anime frames; `--v error` pins a variant; `--wid osc,route` for a widget wall; `--cam ev`, `--yaw 0.9` pins how oblique; `--import scenes/new.js`) |
| `node tools/stress.mjs` | every scene, widget and era at 6 sizes (300×200 to 4K), then a smoke run of the real show; non-zero exit on any error |
| `node tools/stress.mjs --only id1,id2 --nosmoke` | just these scenes/widgets (add `--import scenes/new.js` for an unregistered scene) |
| `node tools/audio-test.mjs` | renders all 21 synthesized effects offline (peak, RMS, NaN check), and, when `sfx/` exists, one cue per category plus five scene beds (still sounding at 4–5 s, no click at the loop point) |
| `node tools/sfx/extract.mjs --ref <folder>` | cuts the sound-design videos' effects into `sfx/` (see `docs/AUDIO.md`, Cues) |
| `npm run site:media` / `npm run site` | builds `_site/` with `tools/build-site.mjs`: the app with `music/` and `sfx/`, exactly what GitHub Pages deploys (the app's files under `v/<content hash>/` for cache busting), or the app files only (the claude.ai file set). The file lists live in `tools/publish-set.mjs`. `npm run serve-site` serves it at http://localhost:8081 |
| `node tools/host-test.mjs` | before republishing the artifact: serves only the published files (no `music/`) and checks the show starts and hand-loaded MP3s play and survive a reload (`--list` prints the file set) |
| `node tools/perf.mjs --size 1920x1080` | per-scene setup and draw cost (worst case: each draw is forced to finish) |
| `node tools/fps.mjs [--size 3840x2160] [--only id,id]` | live frame cost of the launch screen and every scene over its whole run on the real GPU path (drawing, raster, CRT shader), with the 1% low as fps; the 120 fps check |
| `python tools/video/analyze.py <NERV folder>/videos/x.mp4 out/` | frame-by-frame segmentation of a reference video (see `docs/VIDEO-ANALYSIS.md`) |
| `npm test` | stress plus audio test |

The same capture mode works by hand in a browser:

```
http://localhost:8080/?scene=psycho&era=tv&t=4.4&freeze=1&hud=0&cam=none&seed=7
```

The parameters are listed at the top of `src/dev.js`.

Frozen captures can hide a layer bug: the full redraw that follows the fonts' arrival lands on the captured frame, so a board that clears its layer every anime frame and redraws only part of it still looks right. Check a scene that keeps a board layer with one live, unfrozen capture too (the scene running for a few seconds, then a screenshot); all 43 original screens were checked this way on 2026-12-11.

## Code style

- `.prettierrc.json`: 120 columns, single quotes. Formatting is optional; `npx prettier --write src` applies it.
- The code was originally written as one dense file, so short names are common:

| name | meaning |
|---|---|
| `X` | 2D context |
| `FR` / `SR` | fill / stroke rect |
| `T` | text |
| `A` | era colour |
| `lt` | local time |

- Keep comments for *why*: which reference frame a screen follows, or what was measured.
