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
  - The panel never auto-hides. Esc also closes it; the X was removed at the user's request.
  - H hides the button for a clean screen.
- **Changing scenes:**
  - A click anywhere changes the scene, like Space.
  - Double-click fullscreen was removed because it clashed with click-to-advance; F still works.
- **Cycle timing:** a button group: natural, 5 s … 2 min.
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
- **Scene previews:** "show a square preview icon in front of each scene name" in the settings panel's scene list. Each icon is the scene itself, drawn by its own code into a small offscreen canvas (`ui/previews.js`, `retarget()` in `core/canvas.js`) at a moment that shows it well, with its sounds muted, and cropped to the middle square; RANDOM gets a 2×2 mosaic. Nothing is stored or shipped: the icons are built in idle moments when the list first opens, and again after an era change, so they always match the current code and era.
