# Video v4 scene catalogue, part B (S29 to S56)

Source: `Interfaces-of-Neon-Genesis-Evangelion-upscaled` (1080p, 47.952 fps, 8441 frames). This part covers 80.8 s to 176.0 s.

## How to read the timings (important)

- **vf** means one video frame (1/48 s). **af** means one anime frame (1/24 s), so 2 vf = 1 af.
- **The v4 video is motion-interpolated from 23.976 to 47.952 fps. It is not frame-doubled.** The evidence:
  - Every hard cut has a single morphed "melting" frame between the two shots. The 1-frame "scenes" S33, S36, S43, S45, S47, S50 and S54 are exactly these frames, and so is the first or last frame of most other scenes.
  - Pans change on every vf.
  - On-twos flashes appear as **1 vf on, 3 vf off**: the interpolator renders the synthetic frame between an "on" and an "off" frame as dark.
  
  So the real animation is on the even (or odd) vf only, and the in-between vf are synthetic. A pattern that reads `on 1 vf / off 3 vf` (4-vf period) is really **1 af on / 1 af off: a 12 Hz square wave at 50 % duty**. All anime-frame counts below have been corrected for this.
- **Segmenter fixes:**
  - The 1-frame scenes listed above are morph frames. I merged each into its neighbour.
  - The segmenter **under-split** several scenes, so I split them myself:
    - S31 is 4 different screens (a to d).
    - S34 is 3 screens.
    - S35 is one screen in 3 phases. It also absorbs the last 0.35 s of S34 and S36.
    - S38 is 2 screens.
    - S40 is 3 screens.
- S29 does **not** continue a screen from S28 (fuel bundle). It begins after a morph frame.

---

### v4-S29 · start 80.81s · duration 3.02s · 8th Angel "CAPTURE" target
- **Shows:**
  - Black background.
  - A large horizontal ellipse (about 60 % of width) inside a perspective "open box" frame. The frame's top and right edges are thick olive-yellow bevels (#a3b34a to #c8c860). The rest is thin olive lines with red corner ticks.
  - The ellipse is first dark maroon (#5e0000), then bright green (#32be4e).
  - Thin red (#8a1010) crosshair lines with end ticks span the box.
  - A centred label **CAPTURE**: orange-red (#e04020) caps on black, in a box with small orange end caps.
  - Top-left, tiny red 2-line text: "SUPERELECTROMAGNETIC / …SCREEN? A.T. FIELD". The second line is only partly legible.
  - Bottom-left: **8th ANGEL** (red-orange) above an illegible sub-line.
- **Animation (frame-accurate):**
  - Opens with the red ellipse only (no crosshair or label) for 12 vf (6 af, 0.25 s).
  - Hard cut to the green ellipse with crosshair and CAPTURE.
  - The label and crosshair then blink off briefly, together. Runs measured: on 35 vf, off 3, on 35, off 3, on 33, off 5, on 17, then cut. That is **on about 17 to 18 af (0.73 s), off 1 to 2 af (0.06 to 0.1 s)**, a cycle of about 0.79 s.
  - The ellipse and box are static. There is no camera move.
- **Our scene:** none (new screen).
- **Differences vs ours:**
  - This is a new screen to add: a "target lock" panel.
  - Animate it as a red-to-green state change after 6 af.
  - Then blink the label and crosshair: 18 af on, 1 to 2 af off. It is not a symmetric blink.

### v4-S30 · start 83.83s · duration 0.50s · Coolant circulation cycle (FULL → STOP)
- **Shows:**
  - The panel is tilted about −25° with strong perspective. A pale yellow (#e8e890) bezel stripe runs along the left and right.
  - Orange (#e07030) outlined header: **COOLANT CIRCULATION CYCLE**.
  - Five stepped column headers **No.1 to No.5**, each with a status word and **CONDUIT** below.
  - State A: all five read **FULL** in mint (#80f0c0), with huge mint digits **1 2 3 4 5** (each larger to the right because of the perspective).
  - State C: No.1, No.2, No.4 and No.5 read **STOP** in red (#c00010). No.3's status box becomes a solid red filled box (its text is illegible). All digits are gone except one big red **3**.
- **Animation (frame-accurate):** A (FULL 1-5) for 7 vf (about 3 af; the clip starts mid-shot), then everything blank for 5 vf (2 to 3 af, 0.1 s), then C (STOP and red 3) for 11 vf (about 5 af), then cut. All transitions are hard cuts; there are no fades.
- **Our scene:** coolant
- **Differences vs ours:**
  - Ours mixes the two states: No.1 STOP plus cyan 2-5 FULL.
  - The reference is a sequence:
    1. All FULL with digits 1-5 in **mint, not cyan**.
    2. A 2-3 af blackout of all status text and digits.
    3. All STOP in red, with No.3's header filled solid red and only a red "3" left.
  - Add this as a looping state machine: FULL hold, 2-3 af blank, STOP hold.
  - The digits are narrower and condensed.

### v4-S31a · start 84.33s · duration 2.29s · Green chevron columns switching off
- **Shows:**
  - Black background with about 6 vertical column groups of bright mint/lime parallelogram bars (#7ee8a0 to #5af07a).
  - The bars slant about ±30°. Neighbouring columns slant in opposite directions, forming chevrons/herringbone.
  - Each bar has a small orange-red cap on its left end.
  - Between columns there are red (#c02020) code tags (illegible) on a thin red ladder/circuit framework.
  - Two pairs of short horizontal green bars sit near the bottom.
- **Animation (frame-accurate):**
  - The display is **erased left to right**: bars go dark individually in a ragged sweep. Whole column groups vanish, sometimes from the bottom up within a column.
  - The left edge of the lit area moves from about 12 % to about 80 % of the width in 1.9 s (about 36 % of width per second), with a slight drift.
  - The last bar is gone at 86.3 s, followed by 0.3 s of black.
- **Our scene:** syncbars (closest; it may be a separate screen).
- **Differences vs ours:**
  - Ours has red bars all slanted the same way, with SYNC tags.
  - The reference is mint green with orange end caps, mirrored slants (chevrons) and red tags.
  - Add a "shutdown" mode: bars switch off one by one in a left-to-right sweep (about 0.4 widths/s), stepped per anime frame.

### v4-S31b · start 86.65s · duration 2.86s · MENTAL TOXICITY LEVEL (full panel, 3 subjects)
- **Shows:**
  - Black background with red (#d52a20) text.
  - Top line: **MENTAL TOXICITY LEVEL** (condensed) beside **ELAPSED TIME: 120 min.** / **L.C.L. PURITY :99.9999989%**, with a red rule underneath.
  - Scale labels: **-100.0**, **+0**, **+10.0**, **+16.0**. Zone tags **| CAUTION |** and **| DANGE(R)** (cut off at the right edge).
  - Three rows, labelled at the left with a big red number:
    - **SUBJECT 00 FIRST.C**: about 24 bars, ending just before +0.
    - **SUBJECT 01 THIRD.C**: about 29 bars, into CAUTION.
    - **SUBJECT 02 SECOND.C**: about 28 bars.
  - Each row is a run of thin vertical rounded bars whose colour grades left to right: sage green #557867, steel blue #5e7c93, royal blue #26489e, navy #091074, violet #40107a.
- **Animation (frame-accurate):** fully static for 137 vf (2.86 s). There is no flicker or camera move.
- **Our scene:** mentox (layout variant).
- **Differences vs ours:**
  - Ours is the close-up pill-bar design (see S39).
  - This is the wide 3-subject panel: thin bars in a green-to-blue-to-violet gradient, red typography, and ELAPSED TIME / L.C.L. PURITY text.
  - Add it as an alternate layout for mentox. A static hold is acceptable.

### v4-S31c · start 89.53s · duration 3.65s · LOST card
- **Shows:**
  - A full-frame crimson panel (#d50024) with a dark vignette border.
  - Huge black condensed bold **LOST** filling about 75 % of the width.
- **Animation (frame-accurate):** 5 identical pulses with an 18 af (0.75 s) cycle. Each pulse:
  1. LOST snaps to full black.
  2. It holds for 11 to 12 af (0.48 s).
  3. It **fades out linearly over 4 to 5 af** (0.19 s) to a plain red panel.
  4. The panel stays blank for 2 af (0.08 s).
  5. LOST snaps back.
  
  The red panel stays constant.
- **Our scene:** lost (ours is the VANISHED/CONTACT grid; this is a separate full-screen state).
- **Differences vs ours:**
  - Add a "LOST" card state to lost: crimson field with black text.
  - Animate it as snap on, hold, fade out, short blank, at 0.75 s per cycle.

### v4-S31d · start 93.20s · duration 9.66s · Decontamination phases (START → DECONTAM FINISHED)
- **Shows:**
  - Three identical vertical columns on black, framed by red vertical rules.
  - Each column has an orange (#e08020) header box reading **START**, then rows **PHASE 01 to PHASE 17**.
  - Each row is a wide red (#c00010) rounded rectangle with a small red label "PHASE nn" on its left.
  - An orange vertical spine line runs through each column.
  - At the bottom are orange boxes **DECONTAM / FINISHED**, joined by an orange bracket to one line.
  - Completed phases are mint (#7de8a8).
- **Animation (frame-accurate):**
  - The header box is empty orange for 2 af; then **START** appears.
  - PHASE 01 turns green at +0.70 s. **After that, one phase flips red to mint every 12 af (0.500 s), exactly** (measured flips at 4503 + 24n vf, n = 0 to 16), in all three columns at the same time, as a hard switch.
  - About 0.48 s after PHASE 17 flips, "DECONTAM FINISHED" dissolves in over about 1 af.
  - Throughout, the camera **tilts down continuously** at about 0.13 frame-heights/s (about 1 px per af at 180 px), so the active row stays mid-screen. The row pitch is about 10 % of the frame height.
- **Our scene:** none (new screen).
- **Differences vs ours:** a new screen. It is cheap to add: a deterministic 12 af step clock, a three-column ladder, a slow vertical scroll, and an end state.

### v4-S32–S33 · start 102.85s · duration 1.94s · MAGI vote, compact variant (CODE:132)
- **Shows:**
  - A framed panel with an orange border (#d8903a).
  - Top-left: **提訴** in orange-yellow serif, between two teal (#3a9a8a) bars. Below it: **CODE:132**, then the small lines **FILE:MAGI_SYS / EXTENTION:2048 / EX_MODE:ON / PRIORITY:A__**.
  - Top-right: **決議** between teal bars, and below it a dark-red box with **審議中** in red.
  - Centre: an orange circle linking three **square** panels:
    - top, upright: **2 / BALTHASAR**;
    - lower-left, rotated about −30°: **CASPER / 3**;
    - lower-right, rotated about +30°: **MELCHIOR / 1**.
  - **MAGI** in orange serif at the centre.
  - Lit panels are pale mint (#aff3b2) with black text. Unlit panels are black with an orange outline.
- **Animation (frame-accurate):**
  - **A 24 Hz random strobe: every anime frame shows a different combination of lit panels.**
  - Over 46 af the combinations were: MELCHIOR alone 14, BALTHASAR+CASPER 11, BALTHASAR alone 7, none 6, all three 5, CASPER+MELCHIOR 3.
  - The same combination repeats on consecutive frames only 4 times. CASPER is never lit alone.
  - Text and frame are static, with no camera move.
- **Our scene:** magi (layout variant).
- **Differences vs ours:**
  - Ours is the episode-13 layout: pentagon-cut panels, CODE:699, a static lit CASPER.
  - Add this square-panel variant: CODE:132, EXTENTION:2048, EX_MODE:ON, and 審議中 in its own red box under 決議.
  - **Above all, a per-anime-frame random-subset strobe** (switching every 1/24 s, hard on/off, no easing).

### v4-S34a · start 104.79s · duration 3.38s · SUBCOMPUTER #1 INTRUDER ALERT
- **Shows:**
  - The whole frame is soft-edged vertical colour bands:
    - a red (#b40014) column at the left carrying a vertical outlined label **UNIDENTIFIED INTRUDER**;
    - then **PARTITION #1** (violet-blue gradient #6a2ac0 to #3a20a0), **#2** (deep indigo), **#3** (royal blue #2050d0 with a thin steel-grey strip), **#4** (olive green #6a8030) and **#5** (ochre #b09020 fading to brick red);
    - thin black gaps between some bands.
  - Each partition has a small orange outlined tag "PARTITION / #n" at the top.
  - Bottom-right, overlapping #2 to #5: **SUBCOMPUTER #1** above a large condensed orange outlined box **INTRUDER ALERT**. The T is cut off by the frame.
  - The intrusion is **one magenta/crimson (#e0288a, #d01060) "spearhead"** coming out of the red column. It is tall in #1, then narrows in steps: medium in #2, thin in #3, a needle into #4.
- **Animation (frame-accurate):**
  - The spear tip **probes**: it extends and retracts by 10 to 15 % of the width every 2 to 5 af while advancing.
  - It reaches #2 at +0.1 s, falls back, reaches #3 at +1.2 s, and reaches the #4 needle at +1.6 s.
  - After that it holds, with the needle tip shimmering for 1.8 s. The bands are static.
- **Our scene:** intruder
- **Differences vs ours:**
  - Ours has neon flat bars with black gaps, and separate pink blocks at random heights in each column.
  - The reference has:
    - touching, soft-gradient bands in deep colours (violet, indigo, blue, grey-blue, olive, ochre);
    - a red column behind the UNIDENTIFIED INTRUDER label;
    - **a single connected stepped spear** growing left to right with a jittering tip, not per-column blocks;
    - a much larger, condensed alert box.

### v4-S34b · start 108.17s · duration 2.42s · INTRUDER TRACE PATH
- **Shows:**
  - A dark blood-red background (#6a0004) covered in a black printed-circuit maze, with black triangle markers ▼▲ in pairs.
  - The overlay is orange (#ea6a3c):
    - an outlined header **INTRUDER TRACE PATH**;
    - 5 lines of tiny digits under it (approximately "0422535568072217791307922224680630…", "2650674124286592485130685152126841…", "6953654852215975425625695234871028…", "8956302157965801297633654692150571…", "6369517396546741201564892649566720…");
    - two large timecodes at the bottom-right.
- **Animation (frame-accurate):**
  - **The overlay is on for 1 af and off for 1 af (12 Hz).**
  - Each flash shows the next timecode pair from a fixed cycle of 5: 25:86:47/94:15:30 → 30:94:15/58:67:22 → 22:58:67/16:09:41 → 41:16:09/74:10:22 → 65:38:61/86:47:25 → repeat. The pair changes every 2 af; a full cycle is 0.42 s.
  - The circuit background moves on **every** af. It scrolls vertically about ¼ of the frame height per af, which reads as a strobing blur, and the triangles ride along with it.
- **Our scene:** trace
- **Differences vs ours:**
  - Ours is bright orange-red (#f03010) with sparse lines.
  - The reference is much darker blood red, with a dense black circuit maze.
  - The overlay should strobe at 12 Hz, the timecodes should cycle through 5 fixed pairs (one per flash), and the background should scroll very fast.
  - Our layout (header, digit block, triangles, timecodes) is already right.

### v4-S34c · start 110.61s · duration 7.78s · LOGICsys infection (green → red)
- **Shows:**
  - A tilted, slightly perspective wiring diagram in mint (#7ae8a0) on black.
  - The subsystems are vertical cell stacks, each with a narrow index strip of small square markers beside it:
    - **MAIN**: the left stack, with big letters "M A I N" below it and small text "…main / …9 / system 2.0 / …";
    - **I/Osys**: top middle;
    - **LOGICsys**: tall, below;
    - **CIsys**: centre;
    - **X-prog**: an outlined box of code lines, with labels on its left.
  - Right edge: a slanted panel of dense red text lines.
  - Straight link lines join the stacks. Tiny code labels sit to the right of each stack.
- **Animation (frame-accurate):**
  - 0 to 3.4 s: all green, with a slow push-in/pan in small steps about every 3 af.
  - 114.01 s: **X-prog and CIsys, with their link lines, turn red at once** (#c00010, hard switch).
  - Within 4 af, I/Osys and LOGICsys show **random mixed red/green cells** (about 50 %). These hold for 1.7 s.
  - 115.97 s: both turn solid red.
  - 116.0 to 116.5 s: MAIN gets red cells from the top.
  - 116.70 s: cut to a close-up of the MAIN area (a giant green slanted MAIN bar, green letters).
  - 117.14 s: the MAIN bar and letters snap to red and hold for 1.23 s.
  - 118.39 s: black.
- **Our scene:** logic
- **Differences vs ours:**
  - Ours fills each column red from the bottom like a bar graph.
  - In the reference, **infection is per subsystem and propagates along the links**: X-prog/CIsys first, then I/Osys and LOGICsys via a random mixed-cell state, then MAIN.
  - Link lines take the colour of the infected subsystem.
  - Run it as a timed state machine (green, mixed, red) with hard per-cell switches, and end on all red.

### v4-S35–S36 (+ S34 tail) · start 118.39s · duration 9.80s · MAGI vote: Melchior hacked → Casper reclaimed (CODE:239 / CODE:378)
- **Shows:**
  - The episode-13 MAGI layout, close and tilted.
  - Top-left: **提訴** in orange serif with hatched teal bars. Below it **CODE:239** (later **CODE:378**), then **FILE:MAGI_SYS / EXTENTION:4088** (later **6008**) **/ EX_MODE:OFF / PRIORITY:AAA**.
  - **決議** at the right, with an outlined **審議中** box beneath it (yellow-orange) that later becomes **否決** (dim red on a dark-red box).
  - Panels with cut corners: **BALTHASAR·2**, **CASPER·3**, **MELCHIOR·1**.
  - Thick orange connector bars around **MAGI** in orange serif.
  - Lit panel colours: mint (#94ee98), then light blue (#82a5d7), or crimson (#9e0307) for Melchior. Panel text is dark.
- **Animation (frame-accurate):**
  - **Boot (118.39 s):** black (2 af), then the thin orange outlines and MAGI label (3 af), then 提訴/決議 and the hatched bars, then the CODE text (about 2 af each), then the panels light (118.74 s).
  - **All three mint** for 0.56 s.
  - **MELCHIOR** goes dark for 2 af, then blinks **red 4 af / dark 2 af** (0.25 s cycle).
  - **審議中** appears together with it and blinks **9 af on / 3 af off** (0.5 s cycle, its own phase).
  - From 120.31 s **CASPER and BALTHASAR blink in sync with MELCHIOR** (4 on / 2 off, 6 cycles).
  - From 121.16 s CASPER and BALTHASAR are **light blue** instead of mint, while still blinking.
  - MELCHIOR stops blinking (stays red) at 121.6 s.
  - 122.06 s: 審議中 becomes **否決** (steady). The panels hold lit for 1.1 s.
  - **Close-up (123.29 s, 2.69 s):** a red CASPER panel corner. One small cell in its bottom-left corner **blinks light blue 5 af / black 3 af** (0.33 s cycle) 4 times, then stays blue (hold 1.35 s).
  - **CODE:378 wide shot (125.98 s):**
    - All three panels are crimson.
    - Light-blue cells spread from that corner as a **blocky, ragged pixel dissolve** (new blocks every af).
    - CASPER is fully blue after about 0.7 s.
    - BALTHASAR and MELCHIOR start at about 0.6 s and are fully blue after about 1.2 s.
    - 審議中 then drops out with three 1 af "pops" 3 af apart, and **否決** appears at 127.4 s.
    - A slow push-in continues to the end.
- **Our scene:** magi
- **Differences vs ours:**
  - Ours has a static lit CASPER (pale cyan) and 審議中 inside BALTHASAR.
  - The reference has:
    - solid fills in mint, light blue or crimson, with dark text;
    - 審議中/否決 as a separate box under 決議;
    - **hard blink cycles counted in anime frames** (4/2 for the panels, 9/3 for 審議中);
    - the red takeover of one panel;
    - the **blocky cell-by-cell recolour dissolve**;
    - the boot build-up.
  - Text values: CODE 239 or 378, EXTENTION 4088 or 6008, PRIORITY:AAA, EX_MODE:OFF.

### v4-S37 · start 128.19s · duration 2.90s · Harmonics: EVA 01 / SUBJECT: REI AYANAMI
- **Shows:**
  - A graph field between two thick cream (#f0e0c8) horizontal rules.
  - Grey "+" grid markers, x axis **-5 … 0 … +5** with ticks, and a dashed vertical cursor near -4.3.
  - Three bundles of about 15 thin sine waves each (one wavelength across the field, crossing in a lattice):
    - magenta-pink (#e070d0);
    - orange (#e08030) with a dark red shadow (#a01020);
    - blue (#3070e0), drawn as double lines with little node circles.
  - Top-right:
    - an orange outlined box **EVA 01**;
    - below it, in orange, **SUBJECT: REI AYANAMI**;
    - above it, a white counter **+0:02:97011** (other values seen: +0:14:12387, +0:01:97011, +0:02:12695, +0:38:50909, +0:02:18645, +0:01:50911).
- **Animation (frame-accurate):**
  - The waves are redrawn on every af with a small phase drift.
  - Over the 2.9 s **the orange and blue bundles slide into phase with the pink bundle and merge** (synchronisation), ending as a single pink bundle.
  - **The counter changes every 2 af** (0.083 s) to a random value from a small set.
- **Our scene:** harmonics
- **Differences vs ours:**
  - Ours is one white monochrome bundle with ±0:02:20074.
  - The reference uses 3 coloured bundles (pink, orange, blue) that converge over a few seconds.
  - Add the EVA 01 / SUBJECT: REI AYANAMI labels.
  - Use cream frame rules, and a counter that jumps every 2 af.

### v4-S38a · start 131.09s · duration 9.13s · VANISHED list
- **Shows:** black (0.77 s lead-in), then two centred columns of large condensed bold red (#b2050d to #d01020) **VANISHED VANISHED** rows, nothing else. The row pitch is 17 % of the frame height.
- **Animation (frame-accurate):**
  - **On for 1 af, off for 1 af (12 Hz)**. The off frames are pure black.
  - The list **scrolls up at a constant 1.6 px per af at 180 px height** (about 21 % of frame height per second, measured exactly at 3.2 px per flash).
  - It starts as one row rising from the bottom edge. A new row enters every about 0.8 s, and after about 4.3 s the screen is full (6 to 7 rows) and keeps scrolling.
- **Our scene:** lost
- **Differences vs ours:**
  - Ours is a static grid of IDs plus VANISHED/CONTACT words.
  - The reference is just VANISHED in two columns.
  - It needs the 12 Hz strobe, the continuous upward scroll, and the list growing from an empty screen.

### v4-S38b · start 140.22s · duration 1.94s · WARNING / REFUSED / DUMMYPLUG REI-00
- **Shows:**
  - A bright red panel (#d60004) filling about 85 % of the width, with darker red (#8a0004 to #b70609) bars:
    - **WARNING** in dark text centred in the top bar;
    - diagonal hazard-stripe brackets in all four corners;
    - **REFUSED** large, in a thin dark outlined box;
    - **DUMMYPLUG** above **REI-00** at the bottom, between dark bars.
- **Animation (frame-accurate):**
  - The box is empty for 2 af after the cut.
  - Then **REFUSED snaps on (near-black), fades out linearly over 4 to 5 af, stays blank 2 af, and repeats**: a 7 af cycle (0.29 s), 6 times.
  - The panel itself is static.
- **Our scene:** danger
- **Differences vs ours:**
  - Ours is orange-red (#f04020) with arrow chevrons at the sides, and "TYPE-0".
  - The reference is pure red, with corner hazard brackets and **REI-00**.
  - Animate REFUSED as a snap-on/fade-out pulse at 3.4 Hz.

### v4-S39 · start 142.16s · duration 2.86s · MENTAL TOXICITY LEVEL (close-up bars)
- **Shows:**
  - A big orange (#f08020) **MENTAL TOXICITY LE(VEL)** cut off at the top.
  - Orange dotted rulers above and below the bars.
  - Scale **+16, (+17 hidden), +18 … +23** with short tick marks.
  - Tall rounded vertical bars in mint (#80f0c8). The leftmost ones are crimson (#e0105a).
  - A thin orange vertical cursor line between the first and second full bars.
- **Animation (frame-accurate):**
  - **The red level alternates every af between a base (1 red bar) and a spike of 2 to 4 red bars** (mostly 2, sometimes 3 or 4): a 12 Hz flicker with random spike height.
  - Hard switches; there is nothing else.
- **Our scene:** mentox
- **Differences vs ours:**
  - Our layout matches well (pink and cyan pills).
  - The colours should be mint (#80f0c8), not cyan, and crimson (#e0105a), not hot pink.
  - The orange rulers should be dotted.
  - **The red count must flicker per anime frame**, alternating base and spike, not sit static at 4.

### v4-S40a · start 145.02s · duration 1.98s · Brainwave (red bands, green traces)
- **Shows:**
  - Black background with dark-red (#3c0001 to #5a0008) vertical bands alternating with black.
  - Vertical orange labels **TEMPORAL LOBE, AMYGDALA, HIPPOCAMPUS, PARIETAL LOBE, MOTOR CORTEX, SENSORY CORTEX**.
  - Numbers 00 to 05 top, and -00 to -05 bottom.
  - An orange tick ruler at the left and a red horizontal line at about 30 % height.
  - Bright mint (#92e3a9) glowing vertical traces, one per lobe: noisy ones, bursty ones, and a smooth sine for MOTOR CORTEX.
- **Animation (frame-accurate):** the traces are **redrawn on every af** (they boil, and spikes jump along the trace). There is no alternation. There is a slow sideways drift.
- **Our scene:** brain
- **Differences vs ours:** ours has yellow-to-green gradient bars with thin traces. Add this variant: dark red bands, bright mint glowing traces, and a per-af redraw (boil).

### v4-S40b · start 147.00s · duration 3.61s · PSYCHOGRAPHIC DISPLAY Phase 4, S.A.LANGLEY (link collapse)
- **Shows:**
  - Orange (#f07030) text:
    - an outlined **PSYCHOGRAPHIC DISPLAY** box;
    - **Phase 4**;
    - **S.A.LANGLEY : EVA-02 PILOT**;
    - an orange rule underneath.
  - Ten labels **LINK A¹ … LINK A¹⁰** at the left.
  - Ten pale yellow (#f0e080) horizontal level lines that bend down and converge to one point at **±0** on an orange axis running **-50 … +50**.
  - In phase 1 there is a yellow scribble tangle to the right.
  - Red (#e01848) outlined boxes **APPROACHING LIMITS** and **DANGER**.
- **Animation (frame-accurate):**
  - **Phase 1 (1.4 s):** the tangle is redrawn on every af, a new scribble each time. The red boxes flash, and some frames drop the lines and tangle entirely.
  - **Phase 2 (2.2 s, from 148.40 s):**
    - The tangle is gone and the links run flat to the right after converging.
    - **The yellow lines are on 1 af and off 1 af (12 Hz)**.
    - The red boxes alternate bright and dim (about 40 %) in phase with the lines.
- **Our scene:** psycho (variant).
- **Differences vs ours:**
  - Ours is the Toji layout: one rising curve, a tangle, one falling curve, and teal gridlines.
  - Add the Asuka variant: ten LINK lines converging to ±0, no gridlines, and the APPROACHING LIMITS/DANGER boxes.
  - Animate a per-af tangle redraw, then the 12 Hz line strobe.

### v4-S40c · start 150.61s · duration 2.09s · Brainwave flat-lining (blue gradient bars)
- **Shows:**
  - The same labels and ruler as S40a.
  - Six vertical gradient bars: indigo (#3d398e) at the top, grey-blue (#676e96) in the middle, olive-khaki (#69766d to #626940) at the bottom, fading to black.
  - Thin pale grey traces between them.
- **Animation (frame-accurate):**
  - Three holds of 29, 31 and 38 vf (about 15, 15 and 19 af).
  - Each drawing has **smaller wave amplitude**, ending in flat lines.
  - The bar tops shift from indigo to violet (#3d1a6e). This is a stepped decay, not continuous motion.
- **Our scene:** brain
- **Differences vs ours:**
  - Ours is bright yellow-to-green.
  - Add the cold "dying" palette (indigo to grey-blue to olive) and a stepped amplitude decay (about 0.65 s per step) down to flat lines.

### v4-S41 · start 152.69s · duration 1.25s · PENETRATING (Eva-00 biological interstices)
- **Shows:**
  - A field of vertical rectangular cells in columns, peach/salmon (#e0a060) shading to red-orange (#d05030) towards the right, with black column separators.
  - Right panel of orange outlined boxes:
    - **EVA-00-005 / TORSO : BIOLOGICAL INTERSTICE 3**;
    - **EVA-00-006 / ABDOMEN: BIOLOGICAL INTERSTICE 3**;
    - **EVA-00-007 / PELVIS : BIOLOGICAL INTERSTICE 3**;
    - **EVA-00-008 …**;
    - between them, small boxes "LAYER n : REAR" / "LAYER n : FRONT" (n is illegible).
  - A big orange outlined **PENETRATING** label at the left-centre.
- **Animation (frame-accurate):**
  - **PENETRATING is on 1 af and off 1 af (12 Hz)** the whole time.
  - The cell field is **eaten from the left**: a ragged staircase edge moves from 22 % to 84 % of the width in 1.17 s (about 0.5 widths/s, accelerating slightly). Cells vanish to black column by column, leaving only the label boxes.
- **Our scene:** none (new screen). The closest is hexpen (hex cells being eaten).
- **Differences vs ours:** a new screen: rectangular cells instead of hexes, a left-to-right erosion front, a 12 Hz strobing label, and the right-hand label stack.

### v4-S42–S43 · start 153.95s · duration 3.46s · NETWORK STATUS ANALYSIS (3-D hex net)
- **Shows:**
  - A perspective hex-grid floor: cyan-mint (#60e0c0) and blue lines, with many orange node ellipses and numbers (245, 329, 403, 0673…).
  - A floating white-pink (#f0d0e0) hexagon above with corner nodes 53, 62, 73, 74, 63, 84.
  - Orange outlined panels:
    - top-left: **NETWORK STATUS ANALYSIS**, then **EXTERNAL NETWORK: RIGHT** (later **2nd EXTERNAL NETWORK: RIGHT**) / **FROM: NERV COMMAND CONTROL**;
    - right and bottom stacks: "… RIGHT DIRECT CONNECTION / DISCONNECTED", "… / SUSPENDED", and similar.
  - Pale yellow (#f8e890) ray fans run from the top-hexagon nodes down to floor nodes.
- **Animation (frame-accurate):**
  - **Two stills alternate every af (12 Hz):**
    - A: the floor, labels and panels, with no rays;
    - B: the ray fans, with the panels absent.
  - Over the 3.4 s the network decays:
    - node labels disappear;
    - red **BREAK** labels appear (from about 156.2 s);
    - the ray fans thin from about 6 sources to one fan at the right vertex;
    - the floor turns more cyan.
  - A slight camera drift.
- **Our scene:** net3d
- **Differences vs ours:**
  - Ours draws the rays together with the grid in one frame and is fairly sparse.
  - The reference **splits rays and labels onto alternate anime frames**.
  - It has far denser orange node labels, the floating pink hexagon as the ray source, and DISCONNECTED/SUSPENDED status boxes.
  - The ray fans should decay over time.

### v4-S44–S45 · start 157.41s · duration 2.96s · MAGI network / main barrier (COLLAPSING)
- **Shows:**
  - Wide green-to-yellow-to-red gradient corridors forming a funnel to TOKYO-3, plus green **SUPPORT LINE** V-shapes.
  - Red MAGI node clusters: three black numbered slots (1/2/3, orange numerals) on a red cross/T shape:
    - **MATSUSHIRO** (MAGI 02), top;
    - **CHINA BEIJING** (MAGI 06), rotated 45°;
    - **GERMANY BERLIN** (MAGI 03), rotated 45°;
    - **U.S.A MASSACHUSETTS** (MAGI 04);
    - **GERMANY HAMBURG** (MAGI 05).
  - Centre: **1st. DEFENSE LINE / MAIN BARRIER / 2nd. DEFENSE LINE**, with diagonal **3rd. DEFENSE LINE** labels.
  - **TOKYO-3** at the bottom: a pale cyan (#a0f0e0) block **MAGI 01** with black slots 3/2/1, flanked by **FINAL DEFENSE ZONE**, **LEFT FLANK**, **RIGHT FLANK**.
- **Animation (frame-accurate):**
  - **Two stills alternate every af (12 Hz):**
    - A: a dense blue (#3050e0) line web over the left and right regions and MATSUSHIRO (the hack traces);
    - B: a clean map with two red-filled boxes **COLLAPSING** beside MAIN BARRIER.
  - The web drawing varies from cycle to cycle. Everything else is static.
- **Our scene:** netmap
- **Differences vs ours:**
  - Ours shows static blue lines and no COLLAPSING labels.
  - Alternate web and COLLAPSING every anime frame.
  - Draw nodes as red 3-slot clusters (some rotated 45°) with "MAGI 0n" in dim red behind them.
  - Draw the corridors as thick gradient tubes.

### v4-S46–S47 · start 160.37s · duration 2.42s · Protect 666 lattice (MAGI-01 ORIGINAL)
- **Shows:**
  - Rows of interlocking "666" loop glyphs in mixed colours per row: cream-yellow (#f0e0a0), mint (#70e0a0), orange (#e09030), red (#d03030).
  - A static double-line hex grid on top (orange #e0a040 and green #40c080 pairs).
  - A central red (#c03028) hexagon labelled **MELCHIOR-1** (top), **BALTHASAR-2** (left), **MAGI-01** (large), **ORIGINAL** and **CASPER-3**. It is partly covered by passing 666 rows.
- **Animation (frame-accurate):**
  - The 666 rows **slide horizontally in alternating directions** at about 1 to 2 px per af at 320 px (about 8 to 15 % of width per second), with ghost/motion trails.
  - **The central hexagon flashes bright pink-white on alternate anime frames** (12 Hz).
  - The hex grid is static.
- **Our scene:** magihex
- **Differences vs ours:**
  - Ours has regular red/yellow rows and a static hexagon.
  - Use per-row colours (cream, mint, orange, red), bigger loops with about 3 glyph groups per hex cell, rows sliding in opposite directions with trails, and the 12 Hz flash of the central hexagon.

### v4-S48 · start 162.79s · duration 2.69s · DANANG TYPE-B DEFENSE SCREEN
- **Shows:**
  - Concentric rings: olive (#a0a040) at the top, shading to red (#c02010) at the bottom.
  - Ringed by dense mint (#60e8a0) "666" chains laid along concentric arc bands that fill the frame.
  - Centre: a three-armed orange (#e06020) parallelogram blade with crosshatch:
    - hub **MAGI 01**;
    - arm labels **MELCHIOR-1** etc.;
    - lists **CELEBRUM / CELEBELLUM / CALLOSUM / OBLONGATA**.
  - Four corner boxes, orange outlined, with orange pill end bars:
    - **DANANG TYPE-B DEFENSE SCREEN / on MAGI-01 ORIGINAL**;
    - **TIME REMAINING TO COLLAPSE / 223,231 sec.**;
    - **PROTECT NO. 666 / on MAGI-01 ORIGINAL**;
    - **TIME SINCE SCREEN RAISED / 000,007 sec.**
- **Animation (frame-accurate):**
  - **The counters tick once per real second**: 223,231 → 223,230 → 223,229 and 000,007 → 000,008 → 000,009 (ticks 49 vf apart).
  - On each tick, a **dark ripple sweeps the 666 bands**: the outer-left band goes dark for 2 to 3 af, then the inner-left band 2 af, then the inner-right band 2 af, then the outer-right band 2 af.
  - Then there is a rest of about 11 af with everything lit. The sweep crosses the screen left to right in about 0.4 s, once per second.
- **Our scene:** protect
- **Differences vs ours:**
  - Text: ours says "TYPE-B" (it should be **DANANG TYPE-B**) and "PROJECT NO. 666" (it should be **PROTECT NO. 666**). Our counters use 200,109 and 005,000 formatting; use "223,231 sec." style and tick once per second.
  - Background: ours has a dark teal background with sparse cyan arcs. The reference is a dense green 666 chain field with olive-to-red rings.
  - Add the once-per-second band ripple.

### v4-S49–S50 · start 165.48s · duration 2.73s · ENERGY OBSERVATIONAL DATA
- **Shows:**
  - Top-left: orange outlined **ENERGY OBSERVATIONAL DATA**. A row of orange slash ticks runs under the top, with diagonal dotted guide lines.
  - A stepped "skyline" polygon: lime (#70e030) at the top to teal (#30b0a0) at the bottom. Its edges lean at the same angle as the ladders. It repeats twice across the width.
  - Wide orange (#f0a020) slanted ladder bars (rungs with black gaps).
  - A green tick ruler at the bottom.
  - Bottom boxes: **HIGH LEVEL ENERGY FIELD APPROACHING**, **GENERATING POINT : TERMINAL DOGMA : POINT 00**, **OBSERVED BY MAGI**.
  - Top-right boxes: **BLOOD TYPE : ANALYZING**, **RADIOACTIVITY : NEGATIVE**, **RADIANT HEAT : NEGATIVE**.
- **Animation (frame-accurate):**
  - **Two stills alternate every af (12 Hz):**
    - A: all three status boxes, skyline at height h;
    - B: only RADIOACTIVITY (shifted), skyline slightly taller with a red-brown haze on top.
  - Under the flicker, **the skyline and ladders rise** from about 20 % to about 85 % of the frame height over 2.6 s (about 29 % per second).
- **Our scene:** energy
- **Differences vs ours:**
  - Ours is very close in layout.
  - Make the skyline steps lean like the ladders instead of vertical column bars, and use a lime-to-teal gradient (not mint-cyan).
  - Make the ladders orange, wider, and less steep.
  - Use slash ticks and dotted diagonals instead of dashed horizontals.
  - Add the 12 Hz A/B alternation and the rising level.

### v4-S51 · start 168.21s · duration 0.98s · GENETIC PATTERN (compared with known data)
- **Shows:**
  - Four horizontal bands of dense "gene blocks" (small cell stacks with brackets and arrow ticks), **coloured per band**: cyan-to-blue, magenta-red, green, cyan-to-blue.
  - An orange baseline at **±00** through the red band.
  - Left scale **+40 … -40** with orange ticks.
  - Orange outlined **GENETIC PATTERN: / COMPARED with KNOWN DATA** at the top-right.
  - **BLOOD TYPE : ANALYZING** at the bottom-right.
- **Animation (frame-accurate):**
  - Most bands **scroll left by one block pitch (about 7 % of width) per af** (about 1.6 widths per second), with one band alternating.
  - **BLOOD TYPE : ANALYZING is on 1 af and off 1 af** (12 Hz).
- **Our scene:** genetic
- **Differences vs ours:**
  - Ours colours bars by x (a rainbow from left to right) and draws them sparse and static.
  - The reference colours **by band (row)**, draws denser, dimmer circuit-like glyphs, scrolls fast to the left, and blinks the ANALYZING box at 12 Hz.

### v4-S52 · start 169.19s · duration 0.44s · BLOOD TYPE : BLUE (identified)
- **Shows:**
  - The composition is tilted about −20°.
  - Orange (#f0a020) **PATTERN ANALYSIS : BACKGROUND**, with rows of binary digits above it.
  - Two teal (#40e0c0) stripes.
  - Large **BLOOD TYPE : BLUE**.
  - An outlined **IDENTIFIED** box, with small text "…GL-1·2·3" to its left.
- **Animation (frame-accurate):** **BLOOD TYPE : BLUE is on 1 af and off 1 af (12 Hz)**. Everything else is static.
- **Our scene:** bloodtype
- **Differences vs ours:**
  - Layout and colours match.
  - Make only the "BLOOD TYPE : BLUE" line strobe at 12 Hz, as a hard toggle. The other text stays steady.

### v4-S53–S54 · start 169.63s · duration 1.69s · PSYCHOGRAPHIC DISPLAY Phase 4, SHINJI IKARI
- **Shows:**
  - An orange outlined **PSYCHOGRAPHIC DISPLAY** with **Phase 4 LINK A⁺** under it.
  - An outlined box **EVA-01 PILOT : / SHINJI IKARI / DATA ANALYZED BY CASPER**.
  - Y axis **+01 to +12**, x axis **-10 to +110** (orange).
  - Green vertical gridlines with green "+" markers.
  - The trace (orange, #f8a030):
    1. a rising curve from 0 to +30;
    2. a dense scribble block filling +30 to +55 at full height;
    3. a **staircase** descent to +90;
    4. a small skyline blip at the bottom right.
- **Animation (frame-accurate):**
  - **Two stills alternate every af (12 Hz):**
    - A: grid, curves, and a scribble block. The scribble is one of about 6 drawings, cycled in a non-repeating order.
    - B: grid and red **APPROACHING LIMITS / DANGER** boxes, with no trace.
- **Our scene:** psycho
- **Differences vs ours:**
  - Ours (Toji variant) has a smooth sloped descent and a narrow scribble.
  - The reference has a **stepped** descent, a dense full-height scribble rectangle, a skyline blip at +90 to +110, and red warning boxes.
  - Trace and warnings appear on alternate anime frames, and the scribble drawing changes on every A frame.

### v4-S55 · start 171.32s · duration 0.52s · SOLENOID GRAPH PATTERN A⁺ / A⁻
- **Shows:**
  - Two side-by-side straight-on panels.
  - Left: **SOLENOID GRAPH PATTERN A⁺ / OBJECT: EVA-01 PILOT**, a green (#70f0a0) ribbon helix of many parallel strands, S-curving top to bottom.
  - Right: **SOLENOID GRAPH PATTERN A⁻ / OBJECT: EVA-01 ENTRY PLUG**, a mirrored red (#e01010) helix.
  - Centre ruler: **-100/+100 FIELD NEGATIVE**, **±0 ±0**, **FIELD POSITIVE +100/-100**.
  - Orange tick rulers and orange "+" markers.
  - Small solid label blocks (green on the left, red on the right) with tiny text.
- **Animation (frame-accurate):**
  - The **strand count grows** from about 10 to about 20 over 0.5 s, with a slight phase twist each af.
  - The label blocks fill with more text lines (typing).
- **Our scene:** solenoid
- **Differences vs ours:**
  - Ours is off-angle with thin single helices.
  - The reference has tall panels side by side with the ruler between them, a much thicker and denser ribbon, mirrored A⁺/A⁻ titles, and the green and red label blocks.
  - Animate strands being added and text typing in.

### v4-S56 · start 171.84s · duration 4.19s · End: black
- **Shows:** a 1-frame dark morph, then black to the end of the video. This is non-UI.

---

## Most important changes, ordered by impact

1. **Add a global "on ones" strobe clock (24 Hz, hard toggles, no easing) and let any layer be assigned to the even or odd anime-frame phase.** Two-still alternation (A on one frame, B on the next, 12 Hz full cycle) drives 12 of the 28 UI entries here:
   - trace, VANISHED, mentox, Asuka and Shinji psychographs, PENETRATING;
   - net3d (rays vs labels), netmap (web vs COLLAPSING), magihex hexagon, energy, genetic ANALYZING box, BLOOD TYPE: BLUE.
   
   Our versions are mostly static or eased. This is the single biggest fidelity gap.
2. **Express blink cycles in anime-frame counts with asymmetric duty cycles, not sines:**
   - MAGI panels 4 on / 2 off;
   - 審議中 9 / 3;
   - corner cell 5 / 3;
   - CAPTURE 18 / 1-2.
   
   Add a **per-frame random-subset strobe** for the MAGI CODE:132 variant (24 Hz).
3. **Add "snap on, fade, blank" pulses:** LOST (18 af cycle, 4-5 af fade) and REFUSED (7 af cycle). Fix danger's colour to pure red and its text to **REI-00**.
4. **Script state machines for the story screens:**
   - LOGICsys infection that propagates along links (green → random mixed cells → red);
   - MAGI hack and recovery (Melchior red, panels to blue, **blocky cell dissolve**, 否決, boot build-up);
   - coolant FULL → blank → STOP;
   - decontamination steps on an exact 12 af clock with a slow tilt.
5. **Text corrections:**
   - protect: **DANANG TYPE-B DEFENSE SCREEN** and **PROTECT NO. 666**, with counters ticking once per real second;
   - MAGI: CODE 239 / 378, EXTENTION 4088 / 6008;
   - harmonics: EVA 01 / SUBJECT: REI AYANAMI;
   - psycho variants: S.A.LANGLEY : EVA-02 PILOT and SHINJI IKARI / DATA ANALYZED BY CASPER.
6. **Palette fixes:**
   - trace: a much darker blood red with a dense black circuit maze, and a fast-scrolling background;
   - mentox: mint, not cyan; crimson, not pink;
   - genetic: colour per band, not a horizontal rainbow;
   - harmonics: 3 coloured bundles that converge;
   - intruder: soft deep-colour bands plus one stepped spear.
7. **Add new screens:** decontamination phases, CAPTURE target, PENETRATING (erosion front), LOST card, and the 3-subject mental-toxicity panel.
8. **Wipe and erosion motion:** left-to-right shutdown sweeps (chevron columns, PENETRATING) at about 0.4 to 0.5 widths/s, and the brainwave stepped decay to flat lines.
