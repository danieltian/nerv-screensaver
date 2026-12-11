# Decision log

What was decided while building the NERV screensaver, and why. Newest decisions last. Each entry records the request that triggered it, so later contributors can tell a deliberate choice from an accident.

## 1. Origin

- **Request:** a screensaver that generates NERV-style command-centre UI from *Neon Genesis Evangelion*, drawing on the TV series, *End of Evangelion* and the *Rebuild* films.
- **Built:**
  - One self-contained HTML page drawing on a 2D canvas.
  - Two kinds of screen: **monitor walls** (a BSP layout of ~50 widget types) and **full-screen events** (alerts, MAGI votes, Angel detection and so on).
  - Three eras with their own palettes and type (`tv`, `eoe`, `rb`).
- **Rule:** everything is original drawing code. Readouts are generated and no anime artwork is copied.

## 2. Look: the 1995 cels, not a 2026 dashboard

- **Feedback:** early versions looked like a modern dashboard.
- **Change:** the style moved to how the 1995 cels draw screens:
  - flat colour fields (orange, red, mint green on black)
  - chunky outlined label boxes (`lbox`, `mbox`)
  - giant condensed words, chevron hazard bands, hex fills, seven-segment counters
- **Moving arrows move the way they point** (owner's correction, 2026-12-10): a `<` strip scrolls left, a `>` strip right. `chevrons()` in `core/draw.js` derives the scroll from `dir`, so callers pass a growing offset and never flip its sign themselves. The bands on the `alert` and `danger` cards stay static, as in the footage.
- **Fonts:** Archivo and Archivo Narrow stand in for the heavy Helvetica-style labels; Noto Serif JP 900 for the Mincho kanji; VT323 and Courier for terminal text.
- **Reference material:**
  - 173 reference frames in `screenshots/` of the reference folder outside the repo
  - four reference videos in `videos/` of the same folder (see `docs/VIDEO-ANALYSIS.md`)
  - new screens are drawn after these
- **Two-cel flashing:**
  - Many anime screens alternate hard between two stills (DANGER / blank, red / green bars, triangles up / down).
  - We do this with `flip(t, hz)` toggles, never fades.
- **Off-angle shots:**
  - The footage shows monitors filmed at an angle.
  - A WebGL camera (homography) frames scenes at fixed angles.
  - The user asked twice that it **never pans or zooms during a shot**, and that framing **stays wide**, so most of the panel is visible and the bezel shows on the far side.
  - **Steeper angles** (owner's request, 2026-12-10): the steepest shots went from about 24–35° to about 52–57°. The ranges still start shallow, so every shot is a fixed angle somewhere in between. At the steep end, 82–90 % of the panel is still in shot (`docs/VISUALS.md` → Camera).
- **696, not 666** (owner's request, 2026-12-10): the PROTECT screens (`protect`, `magihex`) read 696 where the footage reads 666. That covers the label, the banner and the glyph fields. In `protect`, the glyph field's lower half is turned upright, because 696 upside down would read 969.

## 3. NERV logo

- The user supplied `nerv logo.png`. A trimmed copy is used everywhere the emblem appears:
  - left of "NERV" in the top bar
  - on both sides of "NERV" in the boot dialog
  - as the settings button
- An earlier hand-drawn leaf was removed at the user's request.

## 4. Music

1. First attempt: a composed synth score, then sampled-orchestra renditions. The user rejected both ("random synthesized effects").
2. **Final:** the user's two MP3s, *Decisive Battle* and *Spending Time In Preparation*, kept locally in `music/`.
3. They are the same arrangement at the same tempo (100.04 BPM).
4. Both play at once, locked to the sample, and each scene moves a crossfader:
   - decisive for alerts and combat
   - preparation for monitors and deliberation
5. Some events switch mid-scene, e.g. Yashima's fire order and the activation lift-off.
6. Measurements and method are in `docs/AUDIO.md`. The user asked whether more time-stretching would help. It isn't needed: alignment stays within 0.4 ms across the whole loop.
7. **Since 2026-12-11:** "limit it to just Spending Time in Preparation. The crossfade is a little bit jarring." Only that track loads and loops; there is no crossfader. Scenes still set a level through their mood (0.3 under title cards, 0.55 for organ and choir scenes, 0.9 for tension, 1 otherwise), gliding over about a second; a scene's `cue('db')` now only sets the level. The playback gain is 1.27, the level the track had when it was matched to Decisive Battle (about 5 dB quieter, matched by ^0.6). *Decisive Battle.mp3* stays in `music/` and on the site but is not loaded.

## 5. Sound effects

Three generations:

1. **Oscillator "beeps":** rejected as "beep boop".
2. **Sci-fi sound design** (FM pips, sirens, a positron charge): rejected as still sci-fi.
3. **Current: 1990s machine room**, built by modal synthesis.
   - **Sounds:** keyboards, switches, relays, connectors, tally counters, disk and floppy drives, a dot-matrix printer, an electric bell, an AC buzzer, a klaxon horn, a motor siren, a knife switch, a freight lift.
   - **Method:** a raised-cosine contact pulse drives damped resonators. Ring time per part is set in cycles: plastic is short, only metal parts sustain. Noise transients, contact bounces and per-strike variation complete each sound.
   - The method and its sources are in `docs/AUDIO.md`.
   - **Kept on purpose:** the Berserk roar stays organic; bells stay tonal because real bells are.

## 6. CRT treatment

- A WebGL1 post-pass replaced the CSS scanline overlays, which are kept only as a fallback.
- **Tuning history:**
  1. "Too clean" → added soft focus, glow, grain, scanlines and fringing.
  2. "Too blurry at the corners" → reduced curvature, soft focus and edge fringing.
  3. "Bring the glow back" → glow restored to full.
  4. "Fringing barely noticeable" → now mostly an even ~2 px horizontal offset, plus mild radial growth.
  5. "Increase the chromatic aberration just a smidge" (2026-12-10) → tried about 25 % more (2.5 px horizontal); the owner pulled it back to 2 px the same day, so the numbers are unchanged.
- Current numbers are in `docs/VISUALS.md`.

## 7. Settings and interaction

- **Settings button:** the NERV emblem in the bottom-right corner toggles the settings panel.
  - The panel never auto-hides. Esc also closes it.
  - An early X was removed at the user's request; on 2026-12-10 the owner asked for it back: "add in a X icon to close the settings panel when it's open." It sits in the panel header's top-right corner.
  - **The button's look (2026-12-10):** the owner first asked for "the word OPTIONS below [the logo] with a black background, no spacing in between", the logo at full opacity in a see-through square. Then for the square's black back at 50 %, and for the Japanese above the English: first katakana (オプション), then "kanji instead of kana, slightly larger, in the same font the scenes use", then "larger, with a subtle glow, like in the scenes".
  - Asked "following the same aesthetic of the scenes, how would you show the options button?", I mocked up three versions on a live scene: a command plate in the style of the boot screen's ENGAGE button, a caption box like the TOKYO-3 map label, and a tiny monitor-wall panel with a title tab. The owner tried the command plate first (the emblem on black beside a flat accent block reading 設定 / OPTIONS / SYSTEM CONFIG), then "let's try C now".
  - Version C, the panel tab, was a tiny monitor-wall panel with the emblem, a 設定 OPTIONS title tab and a code chip. The owner then asked: "go back to how I had it originally, but add an orange border around the words below the icon."
  - The owner then disliked the bordered plate and asked for variants. I mocked up four on a live scene: one frame round both, an inset label, a filled plate and corner brackets. The owner chose "the inset brackets. Remove the logo."
  - The bracketed plate (a black plate reading 設定 over OPTIONS in inset corner brackets, no emblem) was then up for improvement; of five more mock-ups (wall tab, hex key, status chip, edge tab, chevron key) the owner chose the edge tab.
  - **Now:** a tab on the screen's right edge, open on its right side: 設定 ("settings") set vertically in 19 px heavy Mincho (Noto Serif JP 900, the stack of `FM` in `core/type.js`) over OPTIONS turned to read upwards, accent type on black in an accent outline. Two text-shadows stand in for the CRT bloom, which never reaches the page's own HTML. Hover and the open panel light it (accent ground, black type). The settings panel opens beside it, bottom-aligned.
  - H hides the button for a clean screen.
- **Changing scenes:**
  - A click anywhere changes the scene, like Space.
  - Double-click fullscreen was removed because it clashed with click-to-advance; F still works.
- **Cycle timing:** natural, 5 s … 2 min. First a button group; since 2026-12-11 (owner: "change the cycle group buttons to a slider with labels for each position") a slider with nine stops and a label centred under each, the current one lit. Dragging changes the setting as it goes and announces it on release; a label can be clicked; T still steps through the settings. Then: "NERV doesn't use a gray background or rounded corners, so style it to look like the NERV aesthetic." Both sliders (cycle and volume) now have a square black track in an accent outline, filled with dark accent up to the handle, and a square accent handle with a black core line; the cycle track has a short tick above each label. (A restyle of the scrollbars, done first by mistake, was undone.)
- **Settings panel sections:** "show me variations for the settings panel." Of four mock-ups (command header, wall panel, kanji sections, hazard header) the owner chose the kanji sections: each row of the panel opens with an accent block carrying a vertical kanji label in heavy Mincho over its English (場面 SCENE, 周期 CYCLE, 装置 SYSTEM), with a rule between the rows; the rows' own text labels are hidden (the cycle label stays as the slider's accessible name). The panel is 830 px wide so the system row fits on one line. Then, of four more mock-ups built on the sections (header bar, title column, rack index, status bar), the owner chose the title column: a column of accent/black stripes down the panel's left carries 設定 set vertically over OPTIONS turned to read upwards, matching the start panel's warning column; the section blocks are outlined (black, accent outline and type) rather than filled, and the panel is 890 px wide.
- **The launch screen:** first the start panel stood over a running scene; the owner: "change it to something that has the NERV aesthetic, but isn't a scene", so a standby backdrop (hex lattice, radar ring, scan line, corner labels) went behind it, then brightened ("so dark that it's almost impossible to see"). Then: "integrate the panel with the backdrop … promoting the backdrop to just 'the launch screen'", with two more directions (an alert-panel screen, a CRT sign-on). Of nine mock-ups the owner chose "C, console", and there is no dialog box any more. `ui/standby.js` draws the whole launch screen on the canvas, through the CRT pass, until LAUNCH:
  - a full-height red hazard column at the left edge carrying 癲癇警告 (vertical), EPILEPSY WARNING (reading upwards) and CONTAINS FLASHING LIGHTS AND STROBE EFFECTS;
  - on the hex lattice beside it a console: a 主電源 // MAIN START tag over a scale, the giant flat LAUNCH plate in corner brackets (chevrons lighting in turn, four steps a second; inverted on hover), START WITHOUT SOUND, the ENTER / ESC keys, the MAGI lamps and the fan-tribute note;
  - the radar ring as a gauge behind it (sweep on twos), a scan line stepping down every 6 s, a few lit cells re-picked twice a second, corner brackets and labels (unit, clock, a STANDBY lamp blinking once a second, AWAITING OPERATOR). Nothing flashes.
  - The controls are real buttons in `#boot`, transparent and laid over their drawn plates whenever the layout is recomputed, so clicks, the keyboard focus ring and screen readers work; `#boot` also holds visually hidden text (heading, warning, note). The plate shrinks to fit narrow screens, where the keys and note move under START WITHOUT SOUND and the MAGI lamps are left out.
  - Its still parts are drawn once per size, era and font state. LAUNCH hands over at the first transition's midpoint; scenes don't advance meanwhile; URLs with test parameters (anything beyond ?era= and ?seed=) skip it.
- **Frame-rate counter:** "put a FPS counter below the options button." A small box the tab's width sits under it on the right edge, accent type, red below 30. H hides it with the tab. Then: "update it faster than once a second; when it's clicked on, show a frame graph and 1% low." It now shows the frames of the last half second, refreshed ten times a second. Clicked, it opens a panel beside it (描画周期 FRAME TIME): the last 240 frame times as bars, red past 33 ms, against dashed 60 and 30 fps guides, with AVG, 1% LOW (the frame rate of the slowest 1 % of the last 600 frames) and MAX (the longest frame, ms). Gaps over a second (a hidden or paused page) are not counted. It shares the corner with the settings panel, so opening one closes the other; Esc closes it.
- **Scene selector:** a custom listbox.
  - Orange scrollbar; RANDOM first and the default.
  - Joined ◀ / ▶ arrows that don't wrap.
  - Choosing a scene **locks** the show to it: clicks, Space and the cycle timer replay that scene only.
  - The choice is remembered in `localStorage`.
  - Number keys 1–9 jump to a scene once and don't change the lock.
- **Removed:** the "custom effect files" upload section, at the user's request.

## 8. Hosting

- **Hosted copy:** a private artifact the user owns.
  - Slug `2def16ae-c78c-4da7-b7b8-cf80c613046d`, https://claude.ai/artifact/6fz1RpPRRC2PY8gVw4MHor
  - Published without the MP3s (see §4).
  - **Before:** one self-contained `index.html` (272 KB, logo as base64).
  - **Now (2026-12-10):** the same multi-file build as the folder: `index.html`, `styles.css`, `assets/nerv-logo.png` and `src/`.
  - On the host, `music/` doesn't exist. The page falls back to the copies the viewer loaded by hand, kept in IndexedDB under the same keys as the single-file version, so files loaded there still work. It also falls back when the host answers a missing file with a page instead of a 404.
- **Local use:**
  - **Before:** `index.html` was opened directly (file://), with a generated `music.js` (base64 MP3s) and `build-music.ps1` as the workaround for browsers blocking file:// fetches.
  - **Now:** a zero-dependency Node static server (`npm start`). The page fetches the MP3s directly, so `music.js` and the script are gone.
- **GitHub (2026-12-10):**
  - **Why a workflow and not a branch:** "Deploy from a branch" can only serve a branch's root or `/docs`. The root would also expose `docs/`, `tools/` and `shots/`, and `/docs` is our documentation. `.github/workflows/pages.yml` instead builds `_site/` with `tools/build-site.mjs` and deploys it as a Pages artifact. No `gh-pages` branch exists, and nothing generated is committed.
  - **Recordings on Pages (owner's request, 2026-12-10):** "Add the music and sfx folders to the output."
    - **Before:** the workflow built the app only and failed if any MP3 or WAV reached `_site/`. The site played the synthesized effects and asked visitors to load their own MP3s.
    - **Now:** the workflow runs `build-site.mjs --media`, so `_site/` also holds `music/` (the two MP3s) and `sfx/` (`index.json` and the 65 cut WAVs), about 20 MB in all. The site plays like `npm start`. The build fails if the MP3s or `sfx/index.json` are missing.
    - The claude.ai copy is unchanged: still the app only.
  - **Local build:** `npm run site:media` builds the identical folder. `npm run site` builds the app alone.
  - **No bundling:** the site is the same ES modules as development (132 modules, 281 KB gzipped, four import levels). A minified bundle would mostly save the first visit's load time, and can be added to the build step later.

## 9. Code structure

- The single 2,800-line HTML file became hard to maintain, and others may build on the project.
- It was split into native ES modules: one file per scene, one per widget, small core modules (rendering, audio, UI). There's no build step and **no framework**:
  - React and Vue would only help the ~100-line settings panel.
  - 95% of the code is an immediate-mode canvas renderer driven by one `requestAnimationFrame` loop, which a framework would only slow and complicate.
- Layout and conventions: `docs/ARCHITECTURE.md`.

## 10. Matching the reference videos frame by frame

- **Request:** the owner added the four videos the screenshots came from and asked for every scene to be checked against them "examining every frame", because NERV screens rely on rapidly toggling between two stills.
- **Method:** `tools/video/analyze.py` segmented the videos and found recurring drawings. Six catalogues (`docs/video/`) then described each shot by eye, with frame-accurate timing and a per-scene diff.
- **Main finding:** our flashing was 10–20× too slow. The anime swaps complete pictures every anime frame (1/24 s), its screens play one-way events, and video-composited parts (scrolls, pans, static) move every field. Details are in `docs/VIDEO-ANALYSIS.md`.
- **Changes:**
  - Shared timing helpers (`flip(t,24)`, `cycle`, `strobe`, `quant`).
  - Every scene with a reference was reworked (one file per scene let seven agents work in parallel).
  - Eight new screens found in the footage: `reserve`, `levelwall`, `torus`, `capture`, `decon`, `slots`, `die`, `overlay`.
  - Some catalogue details were dropped on purpose:
    - The reference camera pans and tilts, and the v3 zoom-out, are left out (camera rule, §2). Where the content didn't fit the screen, as in `decon`, hard reframes replace the move.
    - Real-world marks, like the UN emblem, are replaced by invented ones.
    - Large flat colours are drawn darker than sampled, because the CRT glow brightens them about 1.5–1.8×.
    - Sound stays mechanical and is timed to the events. A strobe burst gets one sound, not one per flash.
- **Test tooling grew to match:** URL test mode (`src/dev.js`), `shoot` with consecutive anime-frame times and pinned variants (`--v`), scoped stress runs, and a perf probe.

## 11. Sound effects from the sound-design videos

- **Request (2026-12-10):** use the sound effects in the reference videos instead of the generated ones, from every video except v4 (Interfaces of NGE, upscaled).
- **What the footage is:** v1–v3 are fan-made sound redesigns. Each shot carries its own designed sound, cut with the picture, and there is no music under it.
- **Decision:**
  - One cue per catalogued shot. The last scene's sound is cut with the picture, as in the videos.
  - The scenes' existing sfx() events play cues of a matching category (alarm, error, stamp, glitch, collapse, data, power, signal).
- **Correction, the same day:** the owner heard sub-second snippets and asked for the sound to cover the entire scene.
  - **Cause:** a shot in the videos lasts 0.5–2.4 s, but our scenes run 6–13 s. On top of that, the scene's cue was the oldest voice, so it was the first stopped once more than six sounds played.
  - **Now:** each scene plays a **bed**, its own cues joined and looped seamlessly until the next scene comes on. The bed is exempt from the voice limit.
  - **Scenes with no shot in v1–v3** borrow the beds of the most similar screens, apart from title, SEELE and Instrumentality, which stay with the music. The monitor wall gets a quiet bed of data cues.
  - **Events:** an event whose category the bed already holds plays nothing extra, because the bed carries it.
- **Earlier sound brief:** "mechanical 1990s, nothing tonal" (§5) now describes only the fallback set. The videos' cues include tonal alarms and data chirps; the owner asked for them by name.
- **Hard cuts:** the audit for missing screens found single white frames and short black lead-ins between shots (v4-S23b–S26, v4-S19 → S20a, v4-S20b). `go()` now makes 10 % of screen changes a one-frame white flash, and another 15 % of changes away from a full-screen scene about three black frames. These cuts play no glitch sound, so the next scene's cue starts on the cut.

## 12. Departures from the footage for comfort and feel

- **Request (2026-12-10):** five changes to individual screens.
- **System boot:** "should look like a terminal that's continuously outputting lines, not a scrolling screenshot." The log now prints live: line-by-line bursts, a hold before each Check row's OK, pauses at headers and reboots, a one-line jump at each newline, and a blinking underscore cursor. The footage's smooth pan of a pre-printed page is dropped.
- **Circuit disconnect:** "after the circuit is disconnected, the sine or sawtooth line should show but stay still." The spike that appears on a wire after its slot splits keeps its own height, place and direction instead of re-drawing every anime frame. The `slant` widget on the monitor wall shares the drawing, so it changed too.
- **Tokyo-3 map:** "the scrolling is too fast, and it should have a subtle CRT pulsing effect." A first pass slowed the pan to 0.25 H/s and added a slow brightness throb. Then: "slow it down a tad; by CRT pulsing I meant that CRT flashing effect; apply a subtle glow so it looks more analog." That pass used 0.2 H/s with a rare dip (3 % of fields) and a band rolling down every 6 s. Third: "slow it down some more, 0.1 screen heights per second; speed up the CRT flicker." Now the pan is 0.1 H/s (the footage pans at 0.65 H/s); the map carries the boot screen's kind of CRT flicker, stronger and quicker (a 0–6 % per-field shimmer, a 15 % one-field dip on 8 % of fields, about five a second, and a faint band rolling down about every 1.9 s), and a soft phosphor glow; the label stays steady.
- **ERROR strobe:** "a little too epileptic, slow down the flashing rate." Each red or black state now holds 4 anime frames, 3 red flashes a second (the usual photosensitivity ceiling), instead of swapping every anime frame (12 Hz). It applies to `danger` ERROR and to `word`'s PASSWORD → ERROR.
- **Chromatic aberration:** tried slightly stronger, then pulled back to 2 px (§6, item 5).
- **City map widget (`city`, "buildings going up and down"):** "these are tall buildings being raised and lowered out of the ground, so only have them go in one direction slowly, not reversing; if a building sinks into the ground, stop it at ground level and keep it highlighted green instead of hiding it." About 30 % of buildings move, each one way at 2.5–6 % of its height a second; risers stop at full height, sinkers stop flush with the street with their roofs filled green. Then: "the rendering is odd, make sure the buildings are rendered so that the front ones cover up the back ones." The blocks had been painted near to far, with every wall drawn and the faces see-through, so they read as tangled wireframes. They are now painted far to near, each showing only its two walls and roof that face the viewer, all opaque.
- **Yashima's shot:** "the gun shot comes from the lower left corner to the center; make the fire effect directly in the middle, as if the gun is looking through the scope." The beam from the screen's corner is gone. The shot is now seen down the barrel, inside the scope's circle. A white core in a blue halo starts on the crosshair and shrinks to a point as the beam races away. A corkscrew of streaks is drawn into the centre, and two blast rings push out to the scope's edge. A hit ends in a small four-point starburst on the target. It steps on twos (12 fps) like a cel effect. The one-frame white muzzle flash before it stays.
- **Request (2026-12-10, second batch):** a list of fixes across many screens.
- **CRT flicker on more screens:** "the typical CRT flickering, darker bar going up the screen, and the occasional glitch" for intruder, and the same flicker for the EVA schematic, synapse map, LOGICsys, genetic pattern, reserve energy, level wall, LIFE bars, the red hex memory dump and the psychic essence signal. `crtFlicker(lt, { glitch })` in `core/draw.js` draws it over a finished frame: every field the picture dims 0–5 %, about one field in 25 dips 12 %, and a soft dark bar (16 % of the height) rolls up the screen about every 3.5 s. With `glitch` (first intruder only, now every flickering screen by default), in about half of all 4 s slots the picture tears for 2–3 fields: a few horizontal slices jump sideways. `flickered(scene, opts)` wraps a scene object so its draw always ends with it. Topo and the boot log keep their own flicker.
  - Then: "also add the occasional scan line not 100 % in line with the others, where the picture distorts to one side a bit before restoring." A smooth sideways bend of a band of the picture was tried. The owner: "remove the distort effect; what I really wanted was more like the tear effect you added to the intruder scene." The bend is gone, and the tears (a few horizontal slices jumping sideways for 2–3 fields, in about half of all 4 s slots) are now on by default on every flickering screen.
- **Frame rate:** "the FPS for harmonics is very low … evaluate the FPS for each scene, e.g. terrain when the white noise appears". `tools/perf.mjs` at 1920×1080 showed three causes:
  - Harmonics stroked 30 paths per bundle, half of them dashed, about 56 ms a frame. Its 15 strands are now one prebuilt path, and the cross-ties are plain segments prebuilt for 6 crawl phases, so a bundle is two strokes with no dashing.
  - The CRT flicker's tears and the (since removed) bend copied the canvas onto itself strip by strip, and each such copy duplicates the whole canvas, about 300 ms on those frames. They now cut strips from one snapshot per frame.
  - Terrain drew its whole picture twice a frame while it rolled in under the static.
  - Measured live in a real browser at 2× pixel density, the worst were still harmonics (about 35 fps), terrain (55) and the solenoid graph (56); everything else ran at 90 fps or more. All three were stroking long thin paths again every display frame.
    - Harmonics now rasterises its strands, and each of 4 crawl phases of its ties, once into white masks (at most 2048 px wide). Each bundle is the masks tinted on a scratch canvas and blitted at its offset.
    - Terrain keeps two stills of each run's picture, before and with the spike, drawn once; the flickering drop line is drawn live.
    - The solenoid ribbons change only once an anime frame, so they are drawn into a layer once an anime frame, at no more than one pixel per design unit, and blitted between.
    - After this, harmonics ran at about 228 fps, terrain 225 and solenoid 174, and no scene was below about 100 fps on that display.
- **Frame rate, all screens (2026-12-11):** "analyze the FPS for each screen and fix any low FPS issues; the target is 120 FPS or higher." `tools/fps.mjs` times every frame of the launch screen and of each scene's whole run at 3840×2160 on the real GPU path: from the frame's start until the GPU has finished it (drawing, raster, CRT shader), no readback. Uncapped headless frame intervals were tried first and dropped: with vsync off the GPU saturates and frames stall 15–150 ms at random, which a capped display never sees.
  - Most scenes cost under 1 ms a frame (1% low 300–2000 fps). Measured in all three palettes, these were short of 120 fps at their 1% low, or close:
    - The boot log (43 fps) set all ~36 lines every frame, outlined, which the browser can't cache. Finished lines now live in a screen-buffer layer that is appended to and copied up as the page moves, on whole device pixels (pixel-identical to drawing them live); only the line being typed is set each frame. Now 476 fps or better.
    - The restraint board (68 fps) and the plug depth gauge (94–127 fps) overflowed the GPU's glyph cache once their bands showed big words (ALL RELEASED 拘束具 全解除, OVER PRESSURE 圧力異常), so every frame rasterised all their text again. Their labels and band words are now cached pictures (`TI` in `core/type.js`, see VISUALS.md). Now 500 and 526 fps.
    - The SEELE monoliths' numerals were set every frame at a new size; their labels are now sprites drawn once at the largest size and scaled.
    - The emergency hex wall (127 fps in the EoE palette) set ▲ EMERGENCY ▼ as text under every lit cell's own skew, so each cell's glyphs were rasterised separately and a flashing wall overflowed the glyph cache. The mark is now one picture laid on each cell by its transform: 769–909 fps.
    - In the Rebuild palette the memory dump's soup (75 fps) chose a new type size every anime frame, so every glyph was rasterised again. It now uses three sizes (14 rows for a run's first page, then 15, or 25 for small pages), and the glyphs stay cached.
  - Scenes that build layers or pictures still spend 20–90 ms on their first frame doing it (the newer boards most); that frame falls in the transition's black hold.
- **New screens (2026-12-11):** asked for ideas for more screens, I suggested six original ones; the owner: "let's implement these new screens." `plugdepth`, `restraint`, `orbit`, `blast`, `geofront` and `selfdestruct` are described in `docs/SCENES.md` (Not in the reference videos). They are original designs in the footage's conventions, with no characters. Then: "come up with 10 more screens": `seismic`, `catapult`, `radar`, `sonar`, `shelters`, `recon`, `thermal`, `bulkhead`, `turrets` and `lissajous`, likewise original and described there.
- **Start panel:** "show me some variations of how it could be improved." Of four mock-ups (command header, title card, hazard frame, wall panel) the owner chose the command header, "but also make the engage button look clickable; right now it looks more like a design element." Then: "change ENGAGE to LAUNCH": the key reads 起動 LAUNCH, and the key labels ENTER LAUNCH / ESC SILENT. Then: "the button looks a lot more clickable now, but I don't like how it deviated from the NERV aesthetic." Of five flat mock-ups (chevron plate, target brackets, key label, armed switch, outlined key) the owner chose the chevron plate: a flat, square accent plate with no shading, rounding or glow, whose three black chevrons light in turn toward its right end (a hard four-a-second cycle) and which swaps to black with accent type and outline on hover; keyboard focus shows the white ring. START WITHOUT SOUND is a flat outlined button again. The keycap description below is superseded. The owner also asked for full redesigns of the panel; of four mock-ups (title card, MAGI approval, boot terminal, warning column) the owner chose the warning column. The epilepsy warning now runs down a red hazard-striped column at the panel's left (癲癇警告 set vertically, EPILEPSY WARNING turned to read upwards, each in a black box with a red outline), with the accent header, a red "CONTAINS FLASHING LIGHTS AND STROBE EFFECTS" line, the LAUNCH plate and the controls beside it; under 560 px wide the column becomes a band across the top. The panel opens with an accent header (the emblem in black, 特務機関ネルフ / NERV // MAGI SYSTEM, the three MAGI as green chips), the epilepsy warning strip under it, then the controls. ENGAGE is a keycap: an accent plate on a darker base, a black ▶ key at its right end, "CLICK TO START" in its caption, lifting 2 px on hover, sinking onto its base when pressed, and glowing softly while it waits. START WITHOUT SOUND is a smaller key of the same kind, and ENTER / ESC are shown as key labels.
- **Epilepsy warning:** "on the engage panel, add a banner at the top that says EPILEPSY WARNING in the same alert/warning style as the scenes, with the Japanese kanji for the same warning." A red-outlined black plate runs across the top of the panel between red/black hazard stripes. It reads 癲癇警告 in heavy Mincho over EPILEPSY WARNING in heavy Archivo, with "CONTAINS FLASHING LIGHTS AND STROBE EFFECTS" under them. It never blinks.
- **Photosensitive comfort:** "reduce the flickering rate to prevent epilepsy" (warning/damage control), "reduce the red flash speed" (the memory dump's white text) and "prevent epilepsy with the flashing" (network status).
  - The dump's full-screen red flashes are 12, 10 and 8 anime frames apart (2–3 a second), not 6, 5 and 3. Then: "the red flash should only be 1 frame", so each lasts one field (1/60 s).
  - `warnbig` and `net3d` were first slowed to a step every 4 anime frames. Then: "restore the old flickering speed, but make the yellow noise background less prominent" and "restore the old flashing speed, but make the color less prominent". Both swap every anime frame again. `warnbig`'s gold static lights about a quarter of its cells (was half) at half the brightness. `net3d`'s one-cel elements (ray fans, node rings, status panels) draw at about half strength.
- **Memory dump, green alignment:** "should show line by line instead of smooth scrolling, like a terminal." The page now moves up a whole line at a time; then "make the line scrolling faster": 6–13 lines a second.
- **Coolant cycle:** "the numbers seem to be at a different perspective from the rest of the screen." The big digits and FULL/STOP were drawn with the panel's perspective measured at one point, so they stood upright while the columns leaned. They are now drawn flat into their own canvas and laid onto the panel in small tiles, each following the panel's projective map.
- **Emergency hex wall:** "the hexes are supposed to have the same uniform gap." Each hex's outline is now its six corners put through the wall's perspective, so the gap is even across the wall, narrowing only with distance.
- **Multinominal analysis:** "make the text darker." The labels are #1c0500 and the data digits #2a0900 (were #4a1400 and #6e2e02).
- **Psychic essence signal:** "needs more flickering and flashing." Besides the CRT flicker, the blob field blacks out for one anime frame about once a second. In each 1.7 s slot a 0.6 s burst of two-cel flashing (2 anime frames per state) hits one label: the title box or LIBIDO or DESTRUDO swapping outlined ↔ filled, or the from/to lines dropping out.
- **Terrain contours:** "the white noise is obviously an overlay that scrolls down off the screen; make it look like it's actually white noise before the picture shows." The footage's hard-edged wipe is gone. After 6 fields of full static the picture tunes in over 24 fields. It shows through static that thins out field by field, rolls vertically with the dark blanking bar at the wrap and settles, while bands of heavier interference tear across it.
- **Figures redrawn:** "the EVA drawing looks like it was done by a kindergartener" (schematic), "the EVA on the left looks all screwed up" (synapse map), "the drawing of the body looks very crude" (wireframe body) and "the drawing of the EVA is incredibly crude" (plate overlay). The schematic and synapse-map figures are now an original armoured giant, drawn with curved paths, flat cel fills and hard shadows, rather than the series' own unit designs. Only the screens' layout, colours and timing follow the footage. The wireframe body is a lofted human mesh, 7.5 heads tall.
  - Then: "synapse map and EVA schematic, the EVA should look like a cross section diagram." Both now show the giant cut open. The armour is a hatched section band, and inside are a skeleton frame (vertebrae, ribs, pelvis, limb tubes with joint hubs), a chest core, and cables and fluid lines. The schematic adds hidden lines, a height dimension and numbered callouts; in the synapse map the nerves (cord, side chains, limb trunks with synapse nodes) are the brightest feature.
  - Then the owner asked for the figures from the videos themselves. We don't paste frames from the footage or redraw the series' unit designs, so instead: "within your abilities, match it as best you can." Both screens now follow the footage in everything except the figure, which stays the original giant (its own crested helmet, shoulders and armour).
    - **Schematic:** the plate is all gradient (colours sampled from v1 and v4) with the figures and machinery as black negative space edged by thin gradient seams. Its outline has both top corners chamfered, and the label is a thin black tab. Five views at one scale stand on a dark lower housing: front, front with a core ring, three-quarter, back behind a ladder, and side in a framed bay. Amber ring markers sit on the joints, and the lists are set at v1's measured sizes. The cutaway interior is gone, since the footage shows none.
    - **Synapse map:** on the left, a close-up of the giant's helmet and shoulders in profile, drawn in horizontal brush bands and broken streaks (yellow to red; magenta in the v2 palette). On the right, the whole giant from a low three-quarter angle in a flat teal-to-blue gradient with black plate shadows. Both are cut by their window edges as in the footage. Labels, lists, rails and colours were measured from v1, v2 and v4, and the alarm state follows v4-S11b.
- **Plate overlay layers:** "the red and white overlays are supposed to be a futuristic transparent overlay showing the parts; right now they just scroll across the screen for no reason." A first pass made them outlines of the subject's parts that stepped into registration.
  - The owner: "the overlay is still off; refer to [v1] at 31 seconds" and "it should look like a random motor part, not the EVA itself."
  - The subject is now an original geared electric motor in flat ochre/brown cel tones: a finned body, a fan cover, an end flange, a jaw coupling, a ribbed reducer, a terminal box with cables, and a base plate.
  - The layers follow v1-S44 itself. Laid over each other, the reference's red and cyan frames turn out to be one board drawing at two offsets, so ours are too. The board is a screen-wide technical drawing: panels between channels, long runs slanting about 28°, steps, notches, saw-tooth stretches, double lines, triangles, and sheared tags (cyan R01–R15, red L01–L15).
  - Cyan covers the right and top behind the motor; red covers the left and the middle over it, with some panels tinting it like red glass.
  - The 3-phase cycle (red, both, cyan; 1/32 s each) and the opposite-direction steps are kept, restarting every 12 cycles (about 1.1 s, the shot's length) so the layers never wander off.
  - The owner: "I didn't literally mean a motor, I meant an ambiguous-looking mechanical device, something that obviously looks mechanical but whose purpose cannot be discerned. The overlay should also have to do with the item rather than just random overlays that scroll past the screen."
    - **Subject:** an original assembly with no readable purpose: a ribbed housing with a hinged hatch and flap, a vented block with a three-tube sensor cluster, a mast with a disc, a bolted canister on a bracket, a flanged port with a pipe and tee, a six-port pod slung underneath, a telescopic strut and cables.
    - **Overlays:** both layers come from the device's own geometry. Red is its exterior: plates on each housing face, some tinting it like red glass, and a stepped frame hugging it whose edges run on to the screen edges, with L01–L15 tags and leaders on the left. Cyan is a section through it: inner chambers, a shaft with bearings, ducts, the canister's piston and spring, the pod's rotor, a valve, and a larger stepped frame, with R01–R15 tags and leaders on the right.
    - **Motion:** the 3-phase rhythm is kept. Most cycles both layers sit exactly on the device; now and then they jump one to three small steps apart in opposite directions and return a step per cycle, like an analysis lining up. Nothing drifts or scrolls.
- **Inner torus:** "spin the circle and hold it for a few seconds after it's done shifting colours; slow down the shifting a bit." The fill steps are 1.5× further apart. The ring's radial marks turn at 0.7 rad/s, stepped on twos, from the moment they appear, and the finished torus holds, still turning, before the repeat: first 3 s, then "hold the end state longer", 6 s. A showing is the shot and its repeat, about 17 s.
- **Scene previews:** "show a square preview icon in front of each scene name" in the settings panel's scene list. Each icon is the scene itself, drawn by its own code into a small offscreen canvas (`ui/previews.js`, `retarget()` in `core/canvas.js`) at a moment that shows it well, with its sounds muted, and cropped to the middle square; RANDOM gets a 2×2 mosaic. Nothing is stored or shipped: the icons are built in idle moments when the list first opens, and again after an era change, so they always match the current code and era.
