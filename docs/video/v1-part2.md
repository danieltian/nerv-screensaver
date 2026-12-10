# Video v1, S33 to end (S64): scene catalogue

Source: `Neon-Genesis-Evangelion-UI-Re-Sound-Design-Part-1` (1080p). Analysed from the 320×180 frame dump at 60 fps. `#k` is video frame k (file `f{k+1}.jpg`).

**Conventions**
- 1 anime frame = 1/24 s = 2.5 video frames. Clean cel shots show the 2:3 pulldown, with holds that alternate 2 and 3 video frames. "On twos" means 1/12 s.
- Many shots in this stretch change on **every video frame**: noise, the map pan, scrolls, wipes, level jitter, the circuit flicker and the 601 strobe. The TV series composited these monitor inserts on video, so their motion really runs at 60 Hz (fields), not 24 fps. For those I give rates per video frame and per second.
- Positions are fractions of frame width (W) and height (H). Colours are sampled from the frames and are approximate.
- **Segmenter corrections:** S33 is actually three different screens (energy graph → VANISHED → Tokyo-3 map), so it was under-split. S34–S41 are one shot (static, then a roll-in). S46 is three screens: a dump flash, the JA boot log, and a DELETE strobe hidden in its "black ×8" tail. S48–S63 are one shot. S64 is two screens (601 → neuron).
- S33 does not continue S32. S32 is the tilted A.T. FIELD PROJECT / LOST two-cel flash, and there is a hard cut at #1360. This range contains no non-UI footage.
- All shots in this range are flat and head-on, with no monitor bezel or off-angle camera.

---

### v1-S33a · start 22.67s · duration 1.07s · Reserve energy remaining: SEG staircase graph
- **Shows:** Black background.
  - **Left Y axis** in teal (#78d0c8). Labels "+06" (cut off at the top), "+05", "+04", "+03", "+02", "+01" sit at x 2–6 %W, spaced 12.5 %H (+05 at y 13 %, +01 at y 63 %). Each label has a long tick, with a short tick halfway between labels.
  - **Border line:** a full-width teal line at y 76 %H. Its label "BORDER LINE" is in a rounded teal-outlined box sitting on the line at x 38–66 %W.
  - **Six segment bars** climb in a staircase from lower left to upper right. Each bar is 13 %W × 4 %H, and each step moves +16 %W and −12.8 %H.
    - SEG.1 (x 12–26 %, y 70–74 %) is pale mint (#c0e8c4) with a mint label "SEG.1".
    - SEG.2 … SEG.6 have a salmon fill (#e07a55) inside a hot-red glow (#c01010), with small red labels "SEG.2" … "SEG.6" above each bar's left end. SEG.6 is cut off by the right edge at y ≈10 %.
  - **System boxes, top left** (x 10–47 %, y 14–38 %): three stacked boxes with orange outline and text (#f08850) on a dark-brown fill: "LIFE SUPPORT SYSTEM", "LINK CONTROL SYSTEM", "EXTERNAL COMMUNICATIONS". Each has a small filled indicator square (#e07a55) at x 49–51 %.
  - **Bottom left:** a pale-mint rounded block below the border line (x 0–9 %, y 77–82 %).
  - **Bottom right:** a double-outlined orange box (x 50–99 %, y 79–94 %): "RESERVE ENERGY REMAINING" / rule / "EVA-01 : ENTRY PLUG".
- **Animation (frame-accurate):** Clean 24 fps cel. The whole shot is a **two-cel flash**:
  - Cel A lights the SEG.1 bar **and** the LIFE SUPPORT indicator square.
  - Cel B turns both off.
  - Video holds are A = 3 frames, B = 2 frames, strictly alternating from #1362 to #1423. So each cel lasts 1 anime frame (1/24 s) and the full cycle is 1/12 s (12 Hz), about 13 cycles.
  - Twice (#1365–66 and #1380–81), cel B shows SEG.1 **collapsed** to a narrow bright-green (#40e060) sliver about 2 %W wide at its left end, with the label cut to "S".
  - The LINK and EXTERNAL indicators and all other bars stay static.
  - The shot ends with a hard cut to pure black (#1424).
- **Our scene:** none — new screen. It is a thematic sibling of `battery`, but nothing in our set draws a SEG staircase.
- **Differences vs ours:** Add it as a new scene or as a `battery` variant:
  - Flat camera.
  - Layout as above: teal axis and BORDER LINE, the 6-step staircase, three orange system boxes, the RESERVE ENERGY box.
  - Blink SEG.1 and the LIFE SUPPORT indicator together, on for exactly 1/24 s and off for 1/24 s, with no easing.
  - Every ~10 cycles, replace one "off" frame with the collapsed-sliver frame.
  - Optional escalation: later blink LINK CONTROL, then EXTERNAL COMMUNICATIONS.

### v1-S33b · start 23.73s · duration 2.15s · VANISHED stack scrolling up, strobing with black
- **Shows:** Pure black, with two columns of the word "VANISHED" and no other text or labels.
  - Font: heavy condensed sans caps, flat dark red (#c0000c), no glow, slightly soft.
  - Left column at x 8–48 %W, right column at x 52–95 %W (central gap ≈4 %W).
  - Cap height 13 %H, row pitch 17.8 %H.
  - The stack enters from the bottom edge: about 1¼ rows are visible at the start and about 4½ at the end (top row at y 32 %).
- **Animation (frame-accurate):**
  - **Text frames and pure-black frames alternate every anime frame for the whole shot.** Text holds 2 video frames and black 3 (switching to 3/2 halfway), so each lasts 1/24 s and the full cycle is 12 Hz. That gives 26 text flashes (#1427, 1432, … 1552, every 5 video frames).
  - While strobing, the block rises rigidly: +3.2 px@180p (1.8 %H) per visible frame, i.e. 1.5 %H per anime frame ≈ **21 %H per second** (top row from y 77 % to 32 % over 2.08 s).
  - There is no per-row stagger and no per-word flicker.
  - Hard cut to the map.
- **Our scene:** `word` (variant `vanished`). Related: `lost` (its VANISHED cells).
- **Differences vs ours:**
  - Ours makes rows appear one at a time, top-down, at fixed positions every 0.18 s. Each new row flickers at 10 Hz for 0.3 s and then holds. The reference instead has:
    1. A rigid block that starts **at the bottom** and **scrolls up** at about 21 %H/s.
    2. The **entire frame strobing** text/black every 1/24 s for the full duration.
  - Make the text much bigger: 13 %H caps and 17.8 %H pitch (ours: 8 %H font, 9.8 %H pitch).
  - Make the words span nearly the full width (8–95 %W) in a heavier condensed face.
  - Use darker, flatter red: #c0000c without glow (ours: #ff2a1a with bloom).
  - Hard cut out.

### v1-S33c · start 25.88s · duration 1.93s · Tokyo-3 topographical map, vertical pan
- **Shows:**
  - **Terrain:** full-frame red **shaded-relief** terrain, satellite-like rather than iso-lines. Mid tones are #a00010, ridges and rivers are bright #ff3030, shadows go to near black.
  - **Lake:** a black lake runs diagonally from upper centre to lower right at the start, with a small ring-shaped island and a few dots.
  - **City:** as the view travels, the Tokyo-3 city enters from the top. It is an **octagonal patch** of black blocks separated by bright red streets: an orthogonal grid (cell ≈3 %W) with rotated-square "diamond" cells at intersections and long 45° slab blocks around the perimeter.
  - **Fixed label, bottom right** (x 65–91 %W, y 70–86 %H): a rounded pale-green outline (#c5f399) containing "TOKYO-3" (bold, mint #9fffa8, white-hot core, green glow), a thin rule, and "TOPOGRAPHICAL MAP" smaller below.
- **Animation (frame-accurate):**
  - A continuous, smooth **vertical pan**: the map content moves **down** 1.95 px@180p per video frame (1.08 %H per frame) ≈ **65 %H per second**.
  - It travels about 1.26 screen heights during the shot. Phase correlation shows zero horizontal motion and no zoom.
  - It updates on every video frame (59 of 60 unique), so it is a video-composited move.
  - The label is perfectly steady.
  - Overall brightness rises ~15 % as more lit terrain and city scroll in.
  - Hard cut to TV static.
- **Our scene:** `topo`
- **Differences vs ours:** Ours draws thin red iso-contour lines on black, a small square-grid "city" and TARGET brackets. It is static, and the label blinks at 0.9 Hz after 3 s. To match the reference:
  1. Replace the contour strokes with a **filled red relief texture** (an fbm heightfield, hill-shaded into a black → #a00010 → #ff3030 ramp, with water below a level painted black).
  2. Make the city an octagonal street lattice with diamond cells and 45° perimeter slabs, set into the relief.
  3. **Pan the map downward continuously at ≈0.65 H/s.** Generate a canvas 2–3× screen height and scroll it.
  4. Keep the label steady and drop the TARGET bracket for this mode.
  5. The overall image should be mostly red, not mostly black.

### v1-S34–S41 · start 27.82s · duration 1.02s · TV static → terrain contour roll-in → spike pops
- **Merge note:** S34–S40 are 1–3-frame slices of the same noise-plus-wipe shot.
- **Shows:**
  - **Static:** full-screen white/grey salt noise (#f0f4f0 on black, ~1 px grain at 320 wide ≈ 4 px at 1280; mean luminance 55–67 %).
  - **Terrain:** near-black green ground (#051c03) with about 45 thin bright-green contour lines (#70e080, ≈0.3 %W stroke, spacing ≈2 %H). They are drawn as a perspective surface: the lines fan from a pinch point at the left edge (x 3 %, y 38 %) and sweep right in long curves, forming a bowl.
  - About 6 red contour lines (#c83040) cross the green ones, with tiny unreadable red numerals.
  - White "+" crosses (#e0e0d0) in 2 columns (x ≈12 % and 89 %) × 4 rows (y ≈9, 38, 66, 93 %).
  - **Spike:** at x 51 %, three needle peaks: a tall centre peak reaching y ≈8 % and two shorter ones at ±2 %W. They are made by the contour lines bunching upward from a base near y 52 %.
- **Animation (frame-accurate):**
  1. Full-screen noise for 4 video frames (#1669–1672, 1/15 s), regenerated every video frame.
  2. A **top-to-bottom hard-edged roll** reveals the terrain. The edge moves 10.6 px@180p per video frame (≈5.9 %H per frame, in 13/13/7 px steps) and covers the screen in 16 frames (0.27 s). Below the edge the noise keeps churning at 60 Hz. The picture itself does not slide.
  3. Hold for 12 frames (0.2 s), brightening very slightly.
  4. **The spike pops:** #1701 shows a small bump and #1702 the full height, so it appears within 2 video frames (under 1 anime frame).
  5. Hold 28 frames (0.47 s), then a hard cut.
- **Our scene:** `terrain`
- **Differences vs ours:** Ours has horizontal, gently wavy lines filling the screen, a single Gaussian spike that **grows smoothly over 3 s**, a 3×3 cross grid, two red bezier "routes" with R-labels, and a blinking ANOMALY tag. To match the reference:
  1. Bend the lines into a 3-D bowl that fans from a left-edge pinch point.
  2. Replace the routes with ~6 red contour lines carrying tiny numerals.
  3. Use 2 × 4 crosses near the left and right edges.
  4. Make the spike a **triple peak that appears in ≤1/24 s**, then holds.
  5. Add the intro: ~0.07 s of full-screen 60 Hz TV static, then a 0.27 s top-down roll-in over still-churning static.
  6. No ANOMALY tag in this shot.

### v1-S42 · start 28.83s · duration 1.15s · EVA-01 schematic, POSITION / ACCORDANCE build-up
- **Shows:** Black background.
  - **Centre panel** (x 19–86 %W, y 13–90 %H): a vertical rainbow gradient running deep red (#b01c10) at the top → orange → yellow (#d8d830) → lime (#90d030) mid → cyan (#40b8d8) → deep blue (#2030d0) at the bottom. Over it is a black negative-space drawing of EVA-01 front, back and side silhouettes, frames, a ring and armour plates. "EVA-01" is in dark-red outlined letters at the panel's top left. The top-right corner is chamfered.
  - **Left list** (x 3–18 %W): a "POSITION" header, then "R-01 L-01" … "R-21 L-21" (pitch ≈4 %H, the last row reaching the bottom edge). Text is glowing mint (#a0ffbe core, #3db258 halo) in a squarish, dot-matrix-like bold font.
  - **Right list** (x 88 %W running past the edge): "ACCORDANCE" repeated, cut off by the right edge ("ACCORDA…"), in the same colour.
  - **Joint markers:** orange glowing ring markers (#ffa020) on the EVA's joints, about 20 by the end.
- **Animation (frame-accurate):** The screen builds up in irregular, accelerating bursts, then holds:

  | Frame | What is shown | Held for |
  |---|---|---|
  | #1730 | Panel only | 6 f (0.10 s) |
  | #1736 | "POSITION" header only | 10 f |
  | #1746 | 2 rows each side, first 3–4 joint markers | 4 f |
  | #1750 | 5 rows | 11 f |
  | #1761 | 7½ rows (half-typed "R-08") | 4 f |
  | #1765 | 10 rows | 4 f |
  | #1769 | 13½ rows | 3 f |
  | #1772 | 16 rows | 3 f |
  | #1775 | All 21+ rows, ~20 markers | 24 f (0.4 s) |

  - Each update adds 2–5 rows, and updates come every 3–11 video frames, speeding up.
  - The right column grows in lock-step with the left.
  - Joint markers switch on cumulatively in step with the rows. They never blink.
  - Nothing else moves.
- **Our scene:** `schematic`
- **Differences vs ours:** The layout is already close. To match the reference:
  1. **Timing:** start with empty lists, show the header alone, then grow in accelerating bursts to the full list in ~0.75 s and hold. Ours starts at 5 rows and grows linearly at 3 rows/s (≈5 s to fill).
  2. **Markers:** ours has 9 lights at random spots blinking at 1.3 Hz. The reference has ~20 ring markers on the joints that turn on cumulatively with the rows and stay on.
  3. All ACCORDANCE rows should be full brightness (ours dims some via a 0.7 Hz flip), and the column should run off the right edge.
  4. The gradient should start deep red at the top (ours is orange-heavy, #ff3a10 → #ffb020) and end deep blue.
  5. Add a heavier mint glow halo behind the list blocks.
  6. The reference is flat head-on. Our tilted gallery camera is fine as a variant.

### v1-S43 · start 29.98s · duration 0.92s · Harmonics: sine bundle converging, then snapping to pale
- **Shows:** Black background.
  - **Rails and ruler:** thin pale-pink rails (#f0d0d0) span the full width at y 11.5 % and 88 %. Below them, at y ≈95 %, a ruler reads "-5 -4 -3 -2 -1 0 +1 +2 +3 +4 +5" with minor ticks.
  - **Counter:** top right above the rail, right-aligned to the edge, thin LCD-like digits about 5 %H tall (#c8a8a8). It shows "±0:38:50909", "±0:02:18645", "±0:01:97011" and "±0:14:12387".
  - **Grid marks:** a 4 × 3 grid of "+" crosses (x 16, 39.5, 62.5, 85.5 %), a dense ladder-like vertical dashed line at x ≈10 %W, and a few short dashes at x ≈91 % near the top and bottom.
  - **The bundle:** about 20 parallel, phase-shifted sine curves forming a thick band (y 23–79 %), roughly one period across the frame. It plateaus at the top on the left, plateaus at the bottom right of centre, and rises again at the right edge, with "X" knots where copies cross. It runs edge to edge.
  - **Colours at the start:** magenta lines (#d050d0), a red ghost copy of the band offset to the left (#a01030, about 60 % opacity), and a blue fringe on the leading edges (#4060ff).
  - **Colour at the end:** pale pink-white monochrome (#f0d8d8).
- **Animation (frame-accurate):**
  - **The band does not translate** (x and y shift are both zero).
  - #1799–1830 (0.5 s): the red ghost and blue fringe shrink and fade continuously (red-pixel count 2500 → 350, blue 1000 → 25). As the phase spread tightens, the crossing knot drifts right by ≈9 %W.
  - #1830–1841 (0.2 s): pure magenta.
  - #1842: **hard switch to pale pink-white**, held for 12 frames (0.2 s) to the cut.
  - Throughout, including the pale hold, the counter **jumps between the 4 unrelated readings** every 2–3 video frames (≈ every anime frame), in no particular order.
- **Our scene:** `harmonics`
- **Differences vs ours:**
  1. Ours drifts the whole wave (phase += 0.35 rad/s). The reference keeps the geometry fixed and animates *convergence*: the red-ghost / blue-fringe offset collapses to zero over ~0.5 s, then the colour snaps hard from magenta to pale pink ("synchronised").
  2. Counter: ours counts up smoothly (+137/s). The reference jumps between ~4 random readings, one per 1/24 s.
  3. Waves should run edge to edge. Ours start and stop inside two dotted borders.
  4. Use one dense ladder line at ~10 %W plus right-side short dashes, instead of two dotted verticals.
  5. Start in magenta mode (#d050d0 lines, #a01030 ghost) rather than ours' per-line pink-to-blue gradient.

### v1-S44 · start 30.90s · duration 1.10s · EVA cel with cycling cyan/red overlay plates
- **Shows:** Black background.
  - **Subject:** a static brown/ochre cel of an EVA unit's head and shoulder pylon in 3/4 view (x 30–80 %W), flat #8a4a22 with darker #542419 shading.
  - **Crosses:** a fixed grid of small orange "+" crosses (#ff8030), 4 columns (x 9, 36, 63, 91 %) × 3 rows (y 12, 48, 85 %).
  - **Two overlay layers** of circuit/armour-plate outlines, tilted about 20–25°:
    - Cyan layer (#70f0d0 outlines), mostly right and top. It has filled cyan tags with dark text "R01", "R07", "R15", "R02", "R13", "R12", "R10", "R14", "R11" and a small triangle.
    - Red layer (#ff2010 outlines and filled red tag blocks) over the EVA and the left side.
- **Animation (frame-accurate):**
  - A **three-phase overlap cycle**: red only → red + cyan → cyan only → repeat. Each phase lasts ~2 video frames (≈1/30 s), so the full cycle is 5.6 video frames ≈ 0.093 s (≈10.7 Hz), for 11–12 cycles in the shot.
  - Each layer is visible about ⅔ of the time and the two overlap for ⅓.
  - With every new cycle the two layers step in **opposite directions** (parallax). Cyan steps right and down, red steps left and up. Each moves ≈4.8 × 2.6 px@320×180 per cycle (≈16 %W/s horizontally, ≈15 %H/s vertically).
  - The EVA and crosses stay static.
- **Our scene:** none — new screen.
- **Differences vs ours:** New scene spec:
  - A static cel subject (an EVA head silhouette in flat brown, procedural is fine).
  - Two vector overlay layers made of plate outlines and filled tags.
  - The 3-phase overlap flash at ~10–11 Hz (phases of 1/30 s).
  - Opposite-direction stepped drift of the two layers, one step per cycle.

### v1-S45 · start 32.00s · duration 0.73s · Perspective level meter with jittering slabs
- **Shows:** Black background.
  - **Slabs:** a run of mint-green slabs (#60ffb4, with thin black gaps between them) seen in steep perspective, receding to the upper right (vanishing toward x ≈75 %W, y 0). Slabs widen toward the viewer, and the front of the lit run is at the lower left.
  - **Top axis:** an orange dashed axis (#e08030) descending to the left, with tick posts and red-orange labels (#d04020): "LEVEL 03+" (left, larger), "LEVEL 02+" (further back, smaller), and a third label cut off.
  - **Right scale:** a receding scale along the right edge of the slab run: "+1", "±0", "-1", "-2", … in small red text with dash ticks.
- **Animation (frame-accurate):**
  - The number of lit slabs (the front-edge position) **jumps between levels on every video frame** (60 Hz, occasionally holding 2 frames).
  - The first 4 frames sit at the lowest level, a narrow wedge.
  - Then it random-walks ±1 level for ~0.25 s, followed by random jumps of up to 4 levels between 5 levels.
  - Front-edge x at y 33 % for levels A–G: 76, 70, 62, 53, 41, 24, 19 %W.
  - Everything else is static.
- **Our scene:** `mentox` is the closest (same LEVEL-meter family). Otherwise this is a new screen.
- **Differences vs ours:**
  - Ours shows flat, front-on rounded bars labelled +16 to +24. Pink advances over cyan by one bar every 1.2 s.
  - The reference is a perspective 3-D slab run in a single mint colour. Its lit count jitters every 1/60 s like a VU meter.
  - Add a `mentox` variant with perspective slabs (or a strong `low` camera), LEVEL tags on a dashed axis, and per-frame random-walk jitter of the lit count.

### v1-S46a · start 32.73s · duration 0.08s · Sequence-alignment double flash
- **Shows:**
  - A dense green bold monospace protein alignment (#7fdf92 core, #196b27 dark), filling x 7–97 %W and the full height.
  - It is laid out in blocks of 8 rows labelled "Y1", "Cu", "Sc", "Bs", "Bt", "Ec", "Tt", "Ta", with position numbers over each block ("50 60 70 80 90", "100 110 120 130 140 150", "160 170 180 190 200").
  - Rows are amino-acid strings with "-" gaps. The top block is indented in a staircase.
- **Animation (frame-accurate):**
  - #1964 on for **1 video frame** (1/60 s), #1965–66 black, #1967 on for 1 frame, #1968 black, then a cut to S46b.
  - It works as a subliminal double flash.
- **Our scene:** `dump` (protein mode)
- **Differences vs ours:**
  - Ours scrolls at 5 lines/s, using thin glyphs that fill ~60 % of the width.
  - The reference has much larger, bolder glyphs filling ~90 % of the width in ~8-row blocks. It appears only as a 2× one-field flash between shots.
  - Add a "flash insert" use of `dump` (1/60 s on, 1/30 s off, twice) and increase the font size and weight.

### v1-S46b · start 32.82s · duration 0.98s · JA (Jet Alone) Hi-SYS boot log, scrolling
- **Shows:** Black background with red bitmap monospace text (#c84040 core, soft red glow, chunky PC-98-like glyphs), x 2–92 %W, line pitch ≈3 %H (~33 lines). Transcribed top first; "…" marks digits that are illegible at source resolution:
  ```
  CPU MODE High
  MEMORY Check  640TB + 2048TB    OK
  JA Hi-SYS BOOT!
  ジェット・アローン起動用オペレーティングシステム, Ver.2.2.1c
  Copyright(C) 2014,2015 日本重化学工業共同体, 通産省, 防衛庁
  CO-CPU              Check     256seg      OK
  I/O VECTORS         Check                 OK
  CONSOLE DRIVERS     Check                 OK
  ROOTING TABLES      Check                 OK
  STATUS ANALYZER     Check     SLAVE       OK
  VIRUS PROTECTION    Check     GREEN       OK
              -----  SYSTEM CONFIGURATION  ----
  addr PSP   blks   size   owner/parameters
  ---- ----  ----  ------  ---------------------
  D020 sys    1     5296   kozaic
  D22C sys    1     …16    ersdrv
  D2C4 2081   1    16384   smalldrv
  DBC3-DBF8   1    2…      <free>
  DE02-E000   1     8160   <free>
                           --- UMB total:  53 TB ---
  0586 sys    1     2144   shimem
  060D sys    1     …968   hemm386
  0706 sys    1     …      smalldrv
  07ED sys    1     …68    adam8b CON
  0C18 sys    1     …      <config>
  0CD6 <--    1     …008   share /L:500
  2081 <--    1    13712   smalldrv
  23DB-9FFF   1   508464   <free>
  ----- HEMS ver14.0 (frame: C000h) -----
  handle pages   size    name
    free   116   1856T
   total   128   2048T
  日本語認識システムKOZAIC7 Ver.2.1 /R1 for JA_Hi-SYS
  (C)2014 Reset Co.,Ltd.
  KOZAIC7をシステムに組み込みました.
  JA-SYS拡張ドライバ Ver.1.00
  ```
- **Animation (frame-accurate):**
  - The text is already fully printed; there is no typing and no cursor.
  - The whole page **scrolls up smoothly**: 2 px@180p on ~70 % of video frames (≈1.4 px per frame on average) ≈ 83 px/s ≈ **46 %H per second ≈ 15 lines/s**.
  - Hard cut to black at #2028.
- **Our scene:** `sysboot`
- **Differences vs ours:**
  - Ours types the MAGI boot text at 240 characters/s (green, or red 40 % of the time) onto a static page.
  - Add a **JA variant**: the text set above (Jet Alone header, Japan Heavy Chemical Industries copyright, KOZAIC7, HEMS ver14.0, UMB 53 TB …).
  - In that variant, show the page complete and **scroll it upward continuously at ~0.46 H/s**.
  - Use #c84040 red (warmer, pinker and less saturated than ours, #ff3a28) and a heavier bitmap-style font.

### v1-S46c · start 33.80s · duration 0.13s · DELETE strobe
- **Shows:** Black background with a centred thin red outline rectangle (stroke ≈1.5 %H, #bb0015) at x 22–77 %W, y 41–59 %H. Inside, "DELETE" in bold wide sans caps, same red, flat. Nothing else. This shot is hidden inside the segmenter's "black ×8" tail of S46.
- **Animation (frame-accurate):**
  - On for 1 video frame, off for 2: #2029, #2032, #2035.
  - That is **three 1/60 s flashes at 20 Hz**, then a cut to S47.
- **Our scene:** `word` (variant `delete`)
- **Differences vs ours:**
  - Ours flips the DELETE box at 1.4 Hz for several seconds and adds a "NN% filename" progress line (the gallery still shows only "90% PLUG_A10").
  - The reference uses three single-field flashes (1/60 s on, 1/30 s off) as a transition strobe.
  - Use darker red (#bb0015), a thin outline, a larger box (55 %W), and no progress line.
  - Add a "strobe" timing mode to `word` (also needed for 601).

### v1-S47 · start 33.93s · duration 0.88s · Wireframe human body: close-up → wide via R→L wipe
- **Shows:** Black background.
  - **Figure:** a human figure, female-looking, lying diagonally: head at upper right, arms reaching left, legs toward lower left.
  - **Mesh:** a curvilinear wireframe of red mesh lines (#ff4040, cells ≈3 %W).
  - **Colour bands:** behind the mesh, a smooth rainbow of vertical (screen-x) bands repeats across the screen: purple #7020c0 → blue #2040ff → cyan #40c0ff → green #80d020 → yellow #e0e040 → dark red #a01010 → green → blue → purple, with a band period ≈40 %W. Shading darkens toward the silhouette edges.
  - **Details:** about 25 small solid white node dots on the joints and torso, and a fixed grid of green "+" crosses (#80ff80), 6 columns (x 6–93 %) × 4 rows (y 14–94 %).
  - **Framings:** first a close-up with the torso filling the frame, then a wide view of the whole body, with a purple partial shape at the left edge.
- **Animation (frame-accurate):**
  1. Hold the close-up for 16 frames (0.27 s).
  2. A **hard vertical wipe edge moves right to left**, revealing the wide view: 13.6 px@320 per video frame (4.3 %W per frame ≈ 2.6 W/s), lasting 22 frames (0.37 s).
  3. Hold the wide view for 15 frames (0.25 s).
  - Both images are static, and the crosses stay fixed through the wipe.
- **Our scene:** `bodymesh`
- **Differences vs ours:** Ours shows abstract lofted tubes in two half-panes with a black divider, a slow sine wobble, white dot rings blinking at 1.2 Hz, and rainbow hue running along each tube. To match the reference:
  1. Draw one human-body silhouette meshed with curved grid lines, with no panes.
  2. Map the rainbow to screen-x bands instead of along the tube.
  3. Use solid white node dots that do not blink.
  4. Animate by cutting between two framings (close-up / wide) with a fast R→L hard wipe (~0.37 s), with holds on each side.

### v1-S48–S63 · start 34.82s · duration 0.50s · Green circuit-board flicker (interstitial)
- **Merge note:** 16 segments of 1–6 frames each are one shot.
- **Shows:** Full-frame green collage of circuit-board / chip-die imagery (mid #34804a, highlights #60d0a0, darks #0a4018). Dense parallel traces, pads and bus lines, plus large pale triangles/chevrons, layered semi-transparently. No text.
- **Animation (frame-accurate):**
  - A **new composition every video frame** (60 Hz; mean absolute difference ~32/255 between consecutive frames) for 30 frames.
  - #2114 and #2116 are **white-flashed** versions (luminance +85, average #89dcb4). Together with the normal frames between them they make flash / normal / flash / normal over 4 frames.
  - Hard cut to "601".
- **Our scene:** none — new screen (interstitial).
- **Differences vs ours:** Add a 0.5 s transition: a procedural green circuit texture re-randomised every frame (or every 1/30 s), with a two-frame white strobe near the end.

### v1-S64a · start 35.32s · duration 0.72s · "601" code strobe
- **Shows:** Black background with "601" alone, in a rounded-square segment-like digital font (uniform stroke ≈3 %W), mint green (#a4ff8f) with a slight glow. Centred at x 27–68 %W, y 34–64 %H (≈30 %H tall).
- **Animation (frame-accurate):**
  - **Strobe:** on for 1 video frame at #2119, 2122, 2124, 2127, 2130 and 2133, off for 1–2 frames between (≈21 Hz, duty ≈35 %).
  - From #2135 it stays **steady** for 27 frames (0.45 s), then a hard cut.
- **Our scene:** `word` (variant `count`). Related: the "CODE:601 解析不能" tag in `angel`.
- **Differences vs ours:**
  - Ours counts a big number down from 560–640 at 9 per second, in a bold sans in #5af070, with a blinking "CODE:601 解析不能" line.
  - The reference shows the fixed number **601** alone, strobing 6 times at ~21 Hz (1/60 s on) and then holding steady.
  - Use a rounded-square digital face and #a4ff8f, at about 30 %H.

### v1-S64b · start 36.03s · duration 1.08s (video ends mid-shot) · Proto neuron / EVA-00 synapse map
- **Shows:** Black background. From left to right:
  - **Left list** (x 1–15 %W): green body-part names (#6bd483 core) with a red header "SENSORY NEURON", cut off by the left edge, at y 30 %H.
  - **Lime bar:** a notched lime/olive vertical bar (#89b550, x 19–21 %W, full height).
  - **Left silhouette:** a side-profile **EVA-00** (x 21–40 %W) in a warm gradient (yellow-orange → red) with diagonal streak hatching. Red condensed labels (#e03030) sit over it: "SYNAPSE-L" (y 8 %), "SGL" / "00" (27–31 %), "NOR" / "01" (36–40 %), "PG1" (59 %), "SENSORY" / "ROOT" (64–68 %), "SPINAL" / "NERVE" (73–77 %), "AXON" / "CELL-B" (84–88 %).
  - **Centre list** (x 45–58 %W): red (#d04030), with header "MOTOR NEURON" (y 74 %).
  - **Right silhouette:** a second side-profile **EVA-00** (x 59–80 %W) in a cyan (#61969d) → blue (#2030c0) gradient. Red labels: "SYNAPSE-R" (y 7 %), "SGR" (13 %), "NOR" (19 %), "SPINAL" / "CORD" (57–61 %), "PROTO" / "TYPE" (66–71 %), and a large "EVA-00" (76 %).
  - **Purple bar:** a vertical bar (#6020a0, x 79–80.5 %W).
  - **Right list** (x 82–100 %W): green, with red header "PROTO NEURON", cut off by the right edge, at y 30 %.
  - **List text:** small bold condensed caps, line pitch ≈2.5 %H, sub-items indented. Legible items:
    - **Left:** "R-EYE, IRIS, L-EYE, R-EAR, L-EAR, INNER EAR CANALS, AURAL NERVES, NOSE, NASAL BRIDGE, NASAL PASSAGES, OLFACTORY NERVES, MOUTH, MOLARS, INCISORS, GUMS, WISDOM TEETH, JAW, CHIN, LIPS, CHEEKBONES, CHEEKS, PALATE, TONGUE, UVULA, THROAT, TRACHEA, BRONCHI, AUREOLAE(?), L-PECTORAL, R-PECTORAL, MITOCHONDRIA, PARANOIAE(?), PERSPIRATION, ESOPHAGUS, L-EUSTACHIAN TUBE, R-EUSTACHIAN TUBE, L-HAMMER, L-ANVIL, L-STIRRUP, R-HAMMER, R-ANVIL, R-STIRRUP, RIBS, FLOATING RIBS, STERNUM, XYPHOID PROCESS, L-CLAVICLE, R-CLAVICLE, MARROW, RED CORPUSCLE COUNT, WHITE CORPUSCLE COUNT, PLATELET COUNT, LYMPH NODES".
    - **Centre:** "ARTERIES, VEINS, CAPILLARIES, L-FEMUR … R-BUTTOCK, R-THIGH, R-SHIN, CALF, KNEE, KNEECAP, ANKLE, HEEL, FOOT, TOES, TARSALS, METATARSALS, L-THIGH, L-SHIN, … PITUITARY GLAND, THYROID GLAND, SKULL, FOREHEAD, FACIAL MUSCLES, R-SHOULDERBLADE, L-SHOULDERBLADE, R-ELBOW, WRIST, L-ELBOW, WRIST, R-HAND, THUMB, FOREFINGER, MIDDLE FINGER, RING FINGER, LITTLE FINGER, CARPALS, METACARPALS, L-HAND, THUMB …, L-BUTTOCK".
    - **Right:** "PELVIS, CORPUS CALLOSUM, PITUITARY GLAND, …". The right list carries the **same item sequence as the centre list**, at a different offset.
- **Animation (frame-accurate):**
  - The three lists scroll continuously. **Left and right scroll UP, the centre scrolls DOWN.**
  - All three move at ≈3.6 px@180p per video frame (2 %H per frame ≈ **1.2 screen heights/s ≈ 48 lines/s**), smoothly at 60 Hz (13/16 px per 4 frames).
  - At the start of the shot the lists are short and feed in from a fixed line: left and right from a baseline near y 88 %, growing upward; the centre from y ≈14 %, growing downward. For the first ~0.4 s this looks like rapid line-by-line printing.
  - Lists pass straight across their headers.
  - Silhouettes, bars and labels are static.
- **Our scene:** `neuron`
- **Differences vs ours:**
  1. Replace our front-view stick figure with **two EVA-00 side profiles**:
     - left: warm yellow→red with hatched streaks, beside a notched lime bar;
     - right: cyan→blue, beside a purple bar.
     - Ours has a red rail plus a magenta streak field on the left and a green rail on the right.
  2. **The lists must scroll fast and continuously** (left/right up, centre down, ~1.2 H/s). Ours are static, with a white highlight row stepping at 6 per second.
  3. Put the headers "SENSORY NEURON" and "PROTO NEURON" at y ≈30 %, cropped by the frame edges. Put "MOTOR NEURON" low (y 74 %) with the list passing it.
  4. Indent hierarchical items (R-HAND → THUMB / FOREFINGER …), and let the right column reuse the centre's list.

---

## Most important changes, by impact

1. **Frame-exact strobe and flash timing.** Add a shared helper that times effects in 1/60 s and 1/24 s steps. It needs three modes:
   - (a) a two-cel swap every anime frame, 12 Hz (S33a, S33b);
   - (b) single-field flashes (1/60 s on, 1/30 s off) for transitions (dump ×2, DELETE ×3, 601 ×6 then hold);
   - (c) a 3-phase overlap cycle at ~10.7 Hz (S44).

   Our `flip()`/`blink()` uses currently run at 0.7–2 Hz, roughly 10× slower than the reference in this whole stretch.
2. **`word` vanished:** make the full-width block scroll up from the bottom at ~21 %H/s while the whole frame strobes with black every 1/24 s. Use bigger, darker, flat red text.
3. **`neuron`:** scroll the lists continuously and fast in opposed directions (~1.2 H/s), and replace the stick figure with two EVA-00 side profiles in warm and cool gradients.
4. **`topo`:** use a filled red shaded-relief map with a black lake and an octagonal city lattice, panning down continuously at ~0.65 H/s. Keep the label steady.
5. **`terrain`:** add the 60 Hz static intro and 0.27 s top-down roll-in, draw the lines as a curved bowl, and make the triple spike pop in one frame instead of growing over 3 s.
6. **`harmonics`:** animate convergence instead of drift (red ghost and blue fringe collapse over 0.5 s, then a hard snap to pale pink). Make the counter jump between random readings every 1/24 s. Draw the waves edge to edge.
7. **`schematic`:** build up in bursts from empty to full in ~0.75 s, then hold, with ~20 joint markers turning on cumulatively and staying on.
8. **New screens:**
   - the S33a reserve-energy staircase (SEG.1 + LIFE SUPPORT blinking at 12 Hz);
   - the S44 EVA cel with parallax cyan/red overlay cycle;
   - the S48–63 green circuit interstitial;
   - a perspective, per-frame-jittering level meter as a `mentox` variant (S45).
9. **`sysboot`:** add a red JA (Jet Alone) text set, shown complete and scrolling up smoothly at ~0.46 H/s.
10. **`bodymesh`:** draw a human-body mesh with screen-x rainbow bands and solid node dots, and cut between close-up and wide framings with a 0.37 s R→L hard wipe.
11. **Motion rate:** run video-composited motion (pans, scrolls, wipes, noise, jitter) at display rate and update it every frame. Quantise cel flashes to exact 1/24 s steps. Keep these shots flat and head-on, without a bezel or tilt.
