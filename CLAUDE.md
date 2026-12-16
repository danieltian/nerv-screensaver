# NERV MAGI Screensaver: project context

A full-screen generative screensaver that recreates the command-centre monitors of *Neon Genesis Evangelion* (1995 TV series, *End of Evangelion*, *Rebuild*) as original procedural canvas drawing. It plays two of the owner's soundtrack MP3s (*Decisive Battle* and *Spending Time In Preparation*, locked in sync; the settings pick the one heard) and 1990s machine-room sound effects synthesized in the browser.

## Read these first

| file | covers |
|---|---|
| `docs/DECISIONS.md` | every design decision and the request behind it |
| `docs/ARCHITECTURE.md` | module layout, the frame loop, how to add a scene or widget |
| `docs/VISUALS.md` | CRT shader, camera, palettes, drawing conventions |
| `docs/AUDIO.md` | music sync measurements, effects synthesis, sources |
| `docs/SCENES.md` | scene catalogue and which reference each one follows |
| `docs/VIDEO-ANALYSIS.md` | frame-by-frame study of the reference videos (scene timing, two-cel flashing) |

## Running

- `npm start` serves the folder at http://localhost:8080 with a zero-dependency Node server (`server.js`). Opening the URL is required:
  - the code is ES modules, which browsers won't load from file://
  - the music is fetched from `music/`
- No compile step and no runtime dependencies in development: the browser loads the ES modules in `src/` as they are.
- Scenes load on demand: `src/scenes/index.js` is a generated list (id, era weights, mood, loader). After adding, renaming or removing a scene, or changing its era weights or mood, run `npm run scenes` (`tools/scene-list.mjs`); `npm test` and the Pages workflow fail if the list is stale.
- **Two versions (2026-12-12, until the owner has chosen):** every original scene (`plugdepth` and every scene after it in the picker) also has a NERV version, `src/scenes/<id>.nerv.js` (`EVN()`, same id, era weights and mood). Since 2026-12-15 the NERV version is a variant of its scene: each time the scene starts (picked in the selector and clicked, landed on at random, or stepped to with ← →) one of the two plays at random (`makeOf` in `src/scenes/registry.js`); the ORIGINAL / NERV slider is gone. Test URLs pin one with `?ver=orig|nerv` (a capture naming a `?scene=` plays the original without it). When the owner says which to keep: `node tools/keep-version.mjs nerv|orig <ids>` (`--list` shows what is left). See ARCHITECTURE.md → *Two versions of a scene* and DECISIONS.md §13 and §17.
- `npm run site:media` builds `_site/` (`tools/build-site.mjs --media`): the app bundled and minified with esbuild (each scene its own chunk, source maps alongside; run `npm ci` first), plus `music/` and `sfx/`, the exact folder GitHub Pages serves. `npm run site` builds the app alone (the claude.ai file set); `npm run serve-site` serves `_site/` at http://localhost:8081.

## Hard rules

- Draw everything in code. The reference stills and videos live outside the repo, in the `screenshots\` and `videos\` folders of the owner's reference folder; they are reference material only.
- Public copies are published from the file lists in `tools/publish-set.mjs`. The app is `index.html`, `styles.css`, `assets/nerv-logo.png`, the tab icons (`assets/favicon-32.png`, `favicon-192.png` and `apple-touch-icon.png`, the NERV logo, which `tools/favicon.mjs` renders from `assets/nerv-logo-original.png`) and everything in `src/`. Never `shots/`, `docs/` or `tools/`.
  - **GitHub Pages:** `.github/workflows/pages.yml` runs `npm ci` and `tools/build-site.mjs --media` on every push to `main` and deploys `_site/` (the app bundled and minified, 2026-12-11): the app plus `music/` (the two MP3s) and `sfx/` (owner's decision, 2026-12-10). The build fails if the MP3s or `sfx/index.json` are missing from it. Cache busting: the build puts the app's own files under `v/<content hash>/` and points `index.html` there, and an inline script in `index.html` reloads a page the browser kept from before a deploy (`version.txt`); see `tools/build-site.mjs`.
  - **claude.ai artifact:** Private, slug `2def16ae-c78c-4da7-b7b8-cf80c613046d` (https://claude.ai/artifact/6fz1RpPRRC2PY8gVw4MHor), published with `publish_files`.
  - Before republishing the artifact, run `node tools/host-test.mjs` (`--list` prints the file set).

## Owner's preferences (from feedback)

- **Look:** match the 1995 cels, not a modern dashboard.
  - Flat colour, chunky outlined labels, giant condensed words.
  - **Two-cel flashing** (hard toggles between two stills, `flip(t,hz)`) rather than fades.
  - Check new screens against the stills and videos in the reference folder outside the repo.
  - Where the footage shows **666** (the PROTECT screens), ours reads **696**.
  - Original screens keep their information (main display, readouts, sequences, status, bilingual title) but vary how it is arranged from screen to screen: side spines, triptychs, split screens, tile walls, overlay cards, ribbons, L-shapes, colour-field frames, hero readouts, columns, posters. Not one template of title top-left, clock top-right, main display with satellite panels and a status band at the bottom; and not stripped down to one display either (2026-12-11). Since 2026-12-12 each original also has a leaner NERV version (black field, one subject, two or three colours, a few boxed labels, giant words or flat slabs: DECISIONS.md §13), and the owner is choosing between them scene by scene. Since 2026-12-15 each NERV version is an instrument the operators read (a chart, plan, board or bank of meters filling the frame, every mark labelled), never a picture of the thing (DECISIONS.md §16). No board drawn tilted or in perspective either: Launch route, City retraction, Perimeter sensors and MAGI self-diagnostic were, and are flat since 2026-12-12.
- **Camera:**
  - Every scene is shot **straight on** (2026-12-12: "Remove the off-axis camera for each scene"): the scenes' off-angle shots, the monitor wall's push-ins and the portrait close-ups are gone. Only the free cam moves.
  - **Free cam** (2026-12-11, `src/ui/freecam.js`): C or FREE CAM in a 撮影 / CAMERA settings row turns it on. Since 2026-12-12 it flies like a first-person camera, so it can be brought close to an element and given a wide lens for the series' dynamic close-ups: W A S D move it (forward along its line of sight), R and F raise and lower it, Q and E tilt it (roll), Shift is faster, a drag turns it the way the mouse or finger moves, the wheel or a pinch sets the lens FOV (8–120°, the camera stays put); RESET puts it straight on. On a touch screen with no mouse it flies like a mobile FPS (2026-12-12): a hexagonal thumb stick bottom left moves it, two buttons bottom right tilt it and two above them raise and lower it while held, a drag anywhere else looks and a pinch sets the FOV; the pad (`#pad`) shows only while the free cam is on and the settings are closed, and dims when idle. It never passes through the screen. While it is on, those keys steer (so F and S don't toggle full screen and sound), drags and swipes never change the scene, a click still does, and the canvas is drawn finer (up to the 4K pixel budget). Since 2026-12-12 close-ups stay sharp however near the camera comes: the canvas holds only the part of the screen in view, magnified (the view, `core/canvas.js` `setView`, set each frame by `render/crt.js` `glView`), so scene code works in device pixels only through the root transform `VM`, and its caches follow the view (`core/layer.js`; ARCHITECTURE.md → Conventions). The CRT toggle moved from C to V.
- **CRT:** full glow; visible but not heavy colour fringing; no heavy blur at the corners.
- **Sound:**
  - Since 2026-12-10 the effects are the ones in the three sound-design videos (v1–v3, not v4) and, since 2026-12-11, the owner's "new set" of three clips, cut per shot into `sfx/` and played with the scene that draws that shot (`src/audio/cues.js`, `docs/AUDIO.md`).
  - Since 2026-12-11 synthesized machinery plays among them for variety and more mechanical sound: a layer under every scene's bed that follows the cut effects' profile, and part of each event (`src/audio/machinery.js`).
  - SOUND (the effects) and MUSIC are separate switches since 2026-12-13, set at LAUNCH by the launch screen's checkboxes; the audio runs while either is on.
  - A scene's sound lasts the **whole scene**: its shots are joined and looped seamlessly until the next scene. The owner rejected sub-second snippets.
  - The synthesized set is the fallback (hosted copy, or before extraction). Its brief still stands: mechanical and 1990s (keyboards, relays, switches, counters, drives, printer, bells, buzzers, freight lift), never tonal "beep boop", modal synthesis.
- **Launch screen:** no dialog box: the canvas draws the whole launch screen; `#boot` only holds transparent buttons over the drawn places.
  - **Twelve designs kept (2026-12-13)** of the thirty-seven tried: Sign-on, Emergency band, Title card, Boot log, Activation clock (redrawn as the battery scene's racing timer), Split screen, Ribbons, Tile wall, Colour field, Hazard sign, Test card, Flowchart. One file each in `src/ui/launch/` (listed in `index.js`, shared pieces in `kit.js`, host `src/ui/standby.js`); each load picks one at random (`?launch=<id>` picks one for screenshots). The evaluation bar that named it with ◀ ▶ was turned off on 2026-12-15, all twelve kept. To narrow them further: `node tools/keep-launch.mjs <ids>` (deletes the rest; `--keep-picker` turns the bar back on). See DECISIONS.md §14 and §17.
  - Every design keeps the epilepsy warning (nothing flashes beside it), LAUNCH, the 音響 SOUND and 音楽 MUSIC checkboxes (no START WITHOUT SOUND) and the fan note.
  - The 設定 / OPTIONS tab and the FPS counter are hidden until LAUNCH (2026-12-13).
- **Loading:** show the page as soon as possible and preload the rest behind it (2026-12-11).
  - `index.html` shows a plain loading screen (system monospace, TV orange) from the first paint until the launch console's own fonts are in (at most 3 s). The web-font stylesheet never blocks.
  - Effects are fetched as Ogg Opus (`tools/sfx/compress.mjs`, WAV as the fallback). Audio loads the music first (only the part that plays), then the scene on screen's cues, then the rest. See `docs/AUDIO.md`.
- **Settings and scenes:**
  - The options button (a 設定 / OPTIONS tab on the right screen edge, near the bottom, with a frame-rate counter under it) toggles settings; the panel never auto-hides; an X in its header (since 2026-12-10) and Esc close it.
  - The panel shows its controls as a game does (2026-12-12): key caps, and icons for the pointer actions (only the device's own: click, drag and wheel with a mouse; tap, swipe, drag and pinch on a touch screen with no mouse), with what they do, the free cam's under its readout and the rest at the foot, not a paragraph. Each row's section name (場面 SCENE, 周期 CYCLE …) sits on its own line above the row's controls (2026-12-15). Its stripes glide at full strength, without fading (2026-12-15). On a narrow portrait screen its striped 設定 / OPTIONS band is gone: 設定 sits left of NERV // MAGI DISPLAY SYSTEM in the header and the moving stripes run behind each section's name (SCENE, CYCLE, SYSTEM, CAMERA, MUSIC).
  - A click anywhere changes the scene.
  - GLOW (G) has its own button beside CRT (2026-12-12). There are no number keys for scenes since 2026-12-12 (nine keys for 100 scenes made no sense): ← →, the selector and swipes pick scenes.
  - The scene selector defaults to RANDOM; picking a scene locks the show to it. RANDOM picks uniformly from all 100 entries of the list (the monitor wall included), never the one on screen; no weights (2026-12-11).
  - No era control: the palette (TV / EoE / Rebuild) changes by itself, quietly, on about one scene change in five; no toast (2026-12-11).
  - A 音楽 / MUSIC row picks the track: DECISIVE BATTLE (the default) or SPENDING TIME, with a 1 s crossfade (`musPick` in `src/audio/music.js`). AUTO, the crossfader following each scene's mood, was removed on 2026-12-12; a scene's mood now only sets the level.
  - ← and → step to the previous and next scene in the selector's list, wrapping round (2026-12-11), and a toast at the bottom centre names the scene. With a scene picked, the pick moves with them; on RANDOM the show goes on at random afterwards. SPACE and N still skip to a random scene.
  - Swipes do the same (2026-12-11, `src/ui/gestures.js`): a horizontal swipe on a touch screen, or a two-finger horizontal swipe on a Mac trackpad, steps to the next (swipe left) or previous (swipe right) scene with the same toast. A tap or click still does what it did.

## Version control

- Git repo, branch `main`. Commits use the owner's GitHub no-reply address and are signed with the owner's SSH key; the same key is used for SSH auth (`core.sshCommand`). All of this is in the repo's local git config; the global config (another identity) is untouched.
- `git log --show-signature` verifies against the allowed-signers file named in the local git config (`gpg.ssh.allowedSignersFile`).

## Verifying changes

Tools live in `tools/` and need the server running. See `docs/ARCHITECTURE.md` → *Testing*.

- **Screenshots of a scene at a fixed time and era:** `index.html?scene=psycho&era=tv&t=4.4&freeze=1&hud=0`, rendered by headless Edge (`tools/shoot.mjs`).
- **Launch screen designs:** `index.html?era=tv&launch=signon&lt=2` holds one at 2 s; `node tools/launch-shots.mjs [ids]` shoots them at eight screen shapes (`shots/launch/`).
- **Stress test:** every scene, widget and era at sizes from 300×200 to 4K (`tools/stress.mjs`).
- **Audio test:** renders every effect offline and reports levels and NaNs (`tools/audio-test.mjs`).
- **Per-scene detail:**
  - Check flashing frame by frame with consecutive anime-frame times: `--t 3,3.0417,3.0833`.
  - Pin a scene variant with `--v error`.
  - Measure scene cost with `tools/perf.mjs` (CPU worst case) and `tools/fps.mjs` (live GPU frame cost at 4K; every scene should keep its 1% low at 120 fps or more).
- **Before changing a scene:** read its entry in `docs/SCENES.md` and its reference shots in `docs/video/`.
