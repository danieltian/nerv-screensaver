# Reference video v4: scene catalogue, part A (S01–S28, 0.00–80.81 s)

Source: `YTSave.to_YouTube_Media_zI2Fme6k-Iw_Interfaces-of-Neon-Genesis-Evangelion-upscaled_001_1080p.mp4` (47.952 fps).

## Reading notes

- **Units.** *vf* means a video frame at 47.952 fps (20.85 ms). *af* means an anime frame at 23.976 fps, which is 2 vf. `#k` is the frame index used in `scenes.txt`; the matching image is `jpg/f{k+1}.jpg`. Times are in seconds from the start of the video.
- **In-betweens.** The upscaler interpolated the 24 fps source up to 48 fps, so most real drawings last 2 vf and are separated by a blended vf. That is where most of the `x1` holds in `scenes.txt` come from. A few elements move on every vf: scrolls, the brainwave traces and the timecode flicker. I say which in each case.
- **Cuts.** Every cut has one morphed "smear" frame. The 1-frame segments S04, S07, S12, S14, S16 and S22 are only these smear frames, so I merged them into the neighbouring shot. S24–S26 are a smear, then one pure-white vf (#3428), then another smear (see S23b).
- **Framing.** The picture is 4:3, pillarboxed inside 16:9 (the active area is x = 40–280 of the 320-px frames). Percentages below are of the 4:3 picture.
- **Under-split segments.** The segmenter missed many real cuts. I split S02, S06, S09, S11, S17, S18, S20, S23 and S27 into lettered sub-shots (a, b, c…), giving 32 entries in total.
- **Repeats.** This compilation reuses footage, so several screens appear twice. Repeats are cross-referenced.

---

### v4-S01 · start 0.00s · duration 2.11s · EVA-01 schematic with POSITION / ACCORDANCE print-out
- **Shows:**
  - **Camera and centre:** straight-on and flat. In the centre (≈55% of picture width, ≈80% of height) is an EVA-01 front schematic on an irregular octagonal plate with bevelled corners. Unit-01's shapes (head with horn at top centre, shoulder pylons, arms, chest core ring, legs) are cut out in black.
  - **Plate gradient:** vertical rainbow over the cut-outs: dark brick red `#a02010` at the top, orange `#d06010`, yellow-green `#a8c020` at about 40%, green `#40c040`, cyan-blue `#3070d0`, deep blue `#2020a0` at the bottom.
  - **Plate details:** "EVA-01" sits in a darker red tab at top-left inside the plate. About 20 small glowing orange dots (`#ffa020`) mark joints.
  - **Text columns:** mint `#90fcb8` text with a heavy green glow, chunky LCD-style font, row pitch ≈4.5% of height.
    - Left column: "POSITION", then "R-01 L-01" … "R-21 L-21" (21 rows, reaching the bottom edge).
    - Right column: "ACCORD…" ×21. The word is clipped by the picture edge; the full word is ACCORDANCE.
- **Animation (frame-accurate):**
  - 0–0.42 s (#0–20): the schematic is shown alone.
  - #20 (0.42 s): "POSITION" appears.
  - Both columns then print in lockstep (the right column starts 1 vf later), in irregular bursts. Each row is complete within 1 vf, with at most one half-drawn in-between vf.
    - R-01 at 0.44 s and R-02 at 0.46 s.
    - R-03–05 at 0.58 s.
    - R-06–08 at 0.94 s.
    - R-09 at 1.06 s and R-10 at 1.08 s.
    - R-11–13 at 1.19–1.21 s.
    - R-14–16 by 1.34 s.
    - R-17–18 at 1.38–1.40 s.
    - R-19–21 at 1.42 s.
  - That is 21 rows in 1.0 s (about 21 rows/s on average, with pauses of 0.02–0.36 s), then 0.69 s static until the cut.
  - The schematic and its orange dots never change: no blinking.
- **Our scene:** schematic
- **Differences vs ours:**
  - Printing is far too slow. Ours shows 5 rows at once and adds 3 rows/s (left) and 2.6 rows/s (right), so it needs about 5 s to reach 21 rows. The reference starts empty and prints 21 rows in about 1 s in bursts (1–3 rows at a time, pauses up to 0.36 s), then holds.
  - Our right column flickers (`flip(lt+i*.1,.7)` dims rows). The reference ACCORDANCE column never flickers and prints row-for-row with the left column.
  - Ours has 9 "lights" blinking at 1.3 Hz. The reference has about 20 small static orange node dots. Make them static.
  - Remove the 12-px orange frame around the plate. The reference plate has no frame; its outline is just the bevelled-octagon silhouette.
  - Plate art: ours is random mirrored rectangles and rings. The reference reads clearly as Unit-01 (horned head at top centre, pylons, core ring mid-chest, legs). A hand-made silhouette path would read much better.
  - Gradient: ours is brighter and more saturated at the top (`#ff3a10`, `#ffb020`). The reference top is darker brick red, the yellow band is narrow and the bottom is deeper blue.
  - Text: the reference uses 21 rows filling the full height, bigger glyphs with a strong glow, and the right column runs off the right edge.

### v4-S02a · start 2.11s · duration 2.92s · Harmonic wave bundle: colour copies converge, then go pale
*(#101 is a cut smear. The shot runs #102–240. The same screen appears again in S08.)*
- **Shows:**
  - **Frame of the plot:** black background. A white rule runs across the top and another across the bottom with an axis labelled "-5 -4 -3 -2 -1 0 +1 +2 +3 +4 +5". There is a 4×3 grid of small "+" markers, a dotted vertical bar near x = -4.5 and short dashes near x = +4.8.
  - **Timecode** at top right: "±0:14:12387" in small pinkish-white digital type (`#f0d0d0`).
  - **The bundle:** about 16 parallel copies of one cosine period, staggered sideways into a wide ribbon. It runs plateau (-5…-2), fall (-2…+1), trough (+1…+3), rise (+3…+5) and fills the plot height. Each line carries small cross-ties, so the ribbon has a diamond-lattice texture.
  - **Colour copies:** the whole bundle is drawn three times, each copy one flat colour: magenta core `#c050c0`, a translucent red copy `#b02020` and a blue copy `#3070e0`, shifted sideways from each other.
- **Animation (frame-accurate):**
  - The red copy slides left and the blue copy slides right, back onto the magenta core, at roughly 5% of plot width per second. The steps fall every ~8–11 vf (4–5 af).
  - At 4.36 s (#209–210) the merged bundle turns, within 1–2 vf, into one pale pink-white bundle (`#f0d0d0`), held 0.65 s until the cut.
  - The lattice texture inside the ribbon crawls on every vf (shimmer) while the ribbon outline stays put.
  - **Timecode:** loops through 4 fixed values, ±0:14:12387 → ±0:38:50909 → ±0:01:97011 → ±0:02:18875. Each value lasts 1 af (2 vf, with a blended vf between). The loop is 8 vf (1/6 s) and repeats unchanged for the whole shot. It never counts.
- **Our scene:** harmonics
- **Differences vs ours:** see S08 (same screen).

### v4-S02b · start 5.03s · duration 2.23s · EMERGENCY ticker with 非常事態 bands
- **Shows:** an extreme close-up in three horizontal bands.
  - **Top band** (≈28% of height): bright red `#b80404` crossed by black diagonal stripes that converge into a V pointing at the centre. "非常事態" is written in dark red heavy type straight on the red, with no box.
  - **Middle band:** black, carrying a giant "EMERGENCY" in orange-red `#eb521a`. The type is Helvetica-Condensed-Bold-like, cap height ≈22% of picture height, and the word is about 1.0× the picture width. A thin red rule sits under it.
  - **Bottom band:** the mirror of the top (stripes form a ^), with "非常事態" inside a dark-red box.
- **Animation (frame-accurate):**
  - **Ticker:** "EMERGENCY" scrolls left smoothly on every vf at 2.05 px/vf (in the 320-px frame). That is ≈0.41 picture widths per second.
    - The gap between repeats is about 1/3 of the word, so a new "E" enters roughly every 3.3 s.
  - **Band blink:** 24-vf period (0.5 s, 2 Hz) with an asymmetric envelope:
    - Hard on for 13 vf (0.27 s).
    - Fade over 6 vf (0.125 s); during the fade, "[ ]" bracket ticks appear around the 非常事態 boxes.
    - Off for 5 vf (0.10 s); only four orange bracket ticks stay visible, at ≈30% and ≈70% of width, above and below.
    - The off phases begin at 5.40, 5.90, 6.40 and 6.90 s.
  - The stripes themselves never move.
- **Our scene:** danger (variant `emerg`)
- **Differences vs ours:**
  - Make the chevrons static. Ours scroll at `lt*80`.
  - Band timing: ours hard-toggles at `flip(lt,1.7)`, symmetric 0.29 s on and 0.29 s off. The reference has a 0.5 s period: 0.27 s on, 0.125 s fade, 0.10 s off.
  - Ticker: ours scrolls at W·0.22/s. The reference is ≈0.41 W/s, and the word is about 1.0× W wide with cap height ≈22% of H, so only 7–9 letters are ever visible. Ours fits the word into 0.8 W.
  - The top-band 非常事態 should have no box; only the bottom one is boxed. Add the "[ ]" brackets during the dimming phase. (Our off-state ticks at 30% and 70% W already match.)

### v4-S03–S04 · start 7.26s · duration 2.42s · Orange circuit slot board, "disconnect"
- **Shows:**
  - **Background:** orange field `#c05c10` with thin dark-brown wiring traces `#5a2000` and small dark via dots.
  - **Left half:** two rows of black slots at 45°, each carrying a rotated green 5-digit label: "00125"…"00138".
  - **Right half:** a descending staircase of horizontal black slots, each row offset left of the one above, labelled "00223"…"00240".
  - **Labels:** green `#60f080` on black, at the left end of each slot. A few slots have no label.
- **Animation (frame-accurate):**
  - The camera is static (shift measurement: 0 px). For the first 0.8 s only film grain moves.
  - Then slots **break** one at a time. On each break the label vanishes and the black slot turns dark red-brown (`#5a0800`) and splits into two shorter pieces with a gap. Each break is a hard switch with one blended vf.
  - Break times:
    - 00234 at 8.05 s, 00238 at 8.43 s, 00228 at 8.55 s.
    - Then 8.80, 8.93 and 9.05 s.
    - Then accelerating to one every 3–6 vf by 9.1–9.6 s; the diagonal slots break too.
  - About 15 slots are broken by the cut. One label (00231) flashes yellow at 9.51 s.
  - A second, slightly wider shot of the same board appears in S11c.
- **Our scene:** dash widget (`slant`)
- **Differences vs ours:**
  - In `slant`, the bars slide continuously along rows rotated by -0.5 rad. The reference has no sliding at all. The event is the **break**: the label switches off and the slot turns dark red and splits in two, on an accelerating schedule (one per 0.4 s at first, then several per 0.1 s).
  - Layout: use two orientations, a 45° block of slots on the left and a horizontal staircase on the right. Labels are green-on-black at the slot's left end; ours places green tags after each bar.
  - This board fills the whole screen for 2.4 s here, so it could be promoted to a full scene.

### v4-S05 · start 9.68s · duration 2.11s · Brainwave columns, calm, warming
*(#463 is the smear from S03.)*
- **Shows:**
  - **Columns:** six vertical gradient columns, smooth with no internal stripes: yellow `#ae9911` at the top, green `#568009` at mid-height, grey-teal `#375742`, fading to black at ≈85% of height.
  - **Labels:** each column has a vertical red label reading top-down: TEMPORAL LOBE, AMYGDALA, HIPPOCAMPUS, PARIETAL LOBE, MOTOR CORTEX, SENSORY CORTEX.
  - **Rulers and lines:** a red ruler with ticks sits just right of the first column. A red horizontal line crosses at ≈30% of height, with numbers "0", "01"…"05" beside it, and "0", "-01"…"-05" run along the bottom.
  - **Traces:** in the black gap right of each column is a thin green trace `#70f080`.
- **Animation (frame-accurate):**
  - The traces are straight vertical lines except for a noisy wiggle at the bottom. The wiggle is redrawn on every vf and sinks and decays off the bottom within ≈0.45 s (#464–486). After that the traces are flat.
  - Over the whole shot the column gradient warms from the top down, as one continuous slide:
    - The top goes yellow → orange-red (`#ae9911` → `#a0380b`).
    - The middle goes green → yellow (`#568009` → `#9c920f`).
    - The bottom goes teal → green.
  - No camera motion.
- **Our scene:** brain
- **Differences vs ours:** see S17b.

### v4-S06a · start 11.78s · duration 2.82s · Field lines relaxing, readouts converging to zero
- **Shows:**
  - **Axis:** white vertical axis with dotted ticks at left, scaled 100 … -100 in steps of 10 (labels 90…-100 visible).
  - **Field lines:** a stack of straight horizontal lines, pale green `#70d0a0` in the top half and dull red `#a04848` in the bottom half. They are interrupted by two narrow black vertical gaps at ≈45% and ≈78% of width, where the readouts sit.
  - **Curves:** about 18 contour-like curves overlaid on the lines.
  - **Readouts:** four white 8-digit readouts with sign, e.g. top "+74167849   -53594283" and bottom "-47605472   +38465202".
- **Animation (frame-accurate):**
  - **Curves:** a new drawing on every af (vf alternates clean and blended). The curves relax from twisted violet blobs (11.8 s) to blue-cyan (12.5 s) to white, and then into a regular set of vertical lines with a pinch at the centre (13.1–13.8 s).
  - **Colour drift:** as they settle the curves turn white, then orange (13.8 s), then dark red and dim (14.4 s). The lattice dissolves, leaving a red glow column, until the cut at 14.58 s.
  - **Readouts:** each one loops 5 values, one value per af (10-vf loop, ≈0.21 s).
    - Example sequence: +40235432 → +74167849 → +02040035 → +20138410 → +62840356 → back to +40235432.
    - About every 18–20 vf (≈0.4 s) the loop is swapped for one an order of magnitude smaller. The readouts end near zero (+00000021, -00000053, -00000088, +00000006).
- **Our scene:** fieldlines
- **Differences vs ours:**
  - Ours is one family of horizontal lines bent by 3 drifting Gaussian "lenses". The reference has two layers: straight horizontal field lines (green top half, red bottom half, cut by two vertical black gaps under the readouts) **and** a separate family of contour curves.
  - The motion is one-way relaxation, chaos → order over ~2 s, with a colour progression violet → cyan → white → orange → dark red and a fade. It is not a steady oscillation.
  - Readouts: ours count upward (`tk*137` at 13 Hz). The reference loops 5 values per af, and the loop shrinks by about 10× every ≈0.4 s down to ≈0.
  - Scale: the reference reads +100…-100 (ours ±80). Our numbers sit centred over the lines; move them into the black gaps.

### v4-S06b–S07 · start 14.60s · duration 1.58s · Perspective mint bar wall
*(#699 and #775 are smears.)*
- **Shows:**
  - An extreme off-angle view of a bar graph receding to the upper right: wide mint slats `#52feb0` separated by thin black gaps, filling the right half of the frame.
  - An orange `#e07030` dashed limit line runs along the top edge, with small "LEVEL 0x"-style markers on posts.
  - A column of tiny orange tick labels runs down the right edge.
  - Black background.
- **Animation (frame-accurate):**
  - The lit width (number of near slats) jumps on every 1–2 af, irregularly, between about 5 and 12 slats.
  - It swells and shrinks in bursts of ≈0.25–0.35 s (for example narrow at #718 → widest at #726 → narrow at #736 → wide at #742).
  - The axis and labels are static.
- **Our scene:** none — new screen. The closest is `energy` (green bars under orange dashed level lines), but that one is frontal and fills slowly.
- **Differences vs ours:** this would need a new screen: a flat bar chart drawn in strong perspective, whose bar count/heights jump every 1–2 af. Hard cel switches, no easing.

### v4-S08 · start 16.18s · duration 2.65s · Harmonic wave bundle: colour copies diverge
- **Shows:** the same screen as S02a, with the same timecode loop (±0:02:1864 / ±0:14:1238 / ±0:38:5090 / ±0:01:9701, 8-vf loop).
- **Animation (frame-accurate):**
  - #776–778 (3 vf): the bundle appears over-exposed white with a bloom halo.
  - #779: it turns magenta.
  - From about 16.4 s the blue copy slides out ahead to the left and the red copy lags to the right, about 12 px/s each in the 230-px plot (≈5% of plot width per second). The steps fall every 3 vf (≈16 Hz).
  - By 18.8 s the red and blue copies are offset by about ±0.5 axis units. The magenta core does not travel.
  - The lattice texture crawls on every vf. The timecode loops 4 values on ones (1/6 s loop).
- **Our scene:** harmonics
- **Differences vs ours:**
  - Ours scrolls the phase continuously (`lt*.35` rad/s). In the reference the bundle **does not travel**. Only the red and blue copies slide apart (S08) or back together (S02a) around a fixed magenta core, at about 5% of plot width per second, in small steps.
  - Colour model: ours is white, or a per-line magenta→blue gradient plus one red copy. The reference is three whole-bundle copies, each one flat colour (magenta core, red, blue). It also has a pale pink-white "merged" state (S02a end) and a 3-vf white over-exposed flash when the screen appears.
  - Timecode: ours counts up (`+137/s`). The reference flickers through 4 fixed values, one per af, looping every 1/6 s.
  - Line style: our lines are plain 2.2 px. The reference lines carry cross-ties that form a diamond lattice which crawls every frame.

### v4-S09a · start 18.83s · duration 5.00s · Synapse map (neuron lists scrolling)
*(#903 is a smear.)*
- **Shows** (left → right):
  - **Green list** (`#60f080`, small condensed caps). Entries seen: INCISORS, CUSPIDS, WISDOM TEETH, JAW, PALATE, TONGUE, UVULA, THROAT, TRACHEA, BRONCHI, ALVEOLAE, L PECTORAL, R PECTORAL, MITOCHONDRIA, PERSPIRATION, ESOPHAGUS, L EUSTACHIAN TUBE, R EUSTACHIAN TUBE, L HAMMER, L ANVIL, L STIRRUP, R HAMMER, R ANVIL, R STIRRUP, RIBS, R EYE, L EYE, NASAL BRIDGE, NASAL PASSAGES, OLFACTORY NERVES, MOUTH, MOLARS, GUMS.
  - The list is crossed by a red "SENSORY NEURON" header.
  - **Left rail:** lime-green `#90c040` with a stepped, notched outline. Red labels sit beside it: SYNAPSE-L, SGL 00, NOR 01, PG1, SENSORY ROOT, SPINAL NERVE, AXON CELL-B.
  - **Warm figure:** a side-view figure drawn as red/orange/yellow diagonal hatch strokes.
  - **Middle list** (red `#ff3020`): WRIST, R HAND, THUMB, FOREFINGER, MIDDLE FINGER, RING FINGER, LITTLE FINGER, CARPALS, METACARPALS, L HAND, …, L BUTTOCK, R BUTTOCK, R THIGH, R SHIN, CALF. Then a "MOTOR NEURON" header, then FOOT, TOES, TARSALS, METATARSALS.
  - **Blue figure:** a detailed side/three-quarter view of EVA-00 in blue-cyan cel shading. Red labels beside it: SYNAPSE-R, SGR, NOR, SPINAL CORD, PROTO TYPE, EVA-00.
  - **Right rail:** thin violet `#7020d0`.
  - **Right list:** green, under a red "PROTO NEURON" header. Entries seen: PELVIS, CORPUS CALLOSUM, PITUITARY GLAND, THYROID GLAND, SKULL, FOREHEAD, R/L SHOULDERBLADE, R/L ELBOW, WRIST, THUMB…, KNEE, KNEECAP, ANKLE, HEEL, FOOT, TOES, TARSALS, METATARSALS, L/R THIGH, L/R SHIN.
- **Animation (frame-accurate):**
  - The lists start nearly empty. Entries enter from the bottom (left and right lists) and from the top (middle list) from ≈19.4 s.
  - From ≈20.6 s all three scroll continuously. The two green lists scroll **up**; the red middle list scrolls **down**.
  - Speed is ≈1 px/vf in the 180-px frame: ≈27% of screen height per second, ≈11 rows/s. The steps are 2–3 px every 2–3 vf.
  - The figures, rails and labels are static. Camera drift is under 1%.
- **Our scene:** neuron
- **Differences vs ours:**
  - Ours: static lists with one white highlighted row stepping at 6 Hz. Reference: no highlight; the three lists **counter-scroll** (outer lists up, middle list down) at about 11 rows/s.
  - Rails: ours is a red left rail and a green right rail. The reference left rail is lime-green with a notched/stepped edge and the right rail is a thin violet bar.
  - Our magenta/purple streak field should become a warm red/orange/yellow hatched figure.
  - Our frontal stick figure in the middle should become a detailed side-view blue EVA silhouette with dark navy shading, placed right of centre.
  - The middle list sits between the two figures.
  - The alarm phase in S11b is a second state worth adding.

### v4-S09b · start 23.84s · duration 5.13s · Sync chevron board, wide: red to mint conversion
- **Shows:**
  - **Bars:** four groups of slanted bars on black. They are arranged as mirrored pairs forming stacked ^ chevrons ("/" bars on the left, "\" bars on the right) plus a group of parallel "/" columns. Unlit bars are dark red `#b0180c` with a lighter top edge and a small pale-orange end tab `#ffc080` at the lower-left end.
  - **Labels:** small orange-red labels between columns: "WT 00026"…"WT 00033", "A0131"…"A0138" (with "D101"…), "S22"…"S29".
  - **Wiring:** thin red-orange wiring, and a few labelled red blocks at the bottom ("GTC…", "MTA 0101").
- **Animation (frame-accurate):**
  - The camera pans slowly: content drifts left 0.375 px/vf (≈7.5% of picture width per second) and up ≈0.1 px/vf. Per the owner's rule, ignore the pan.
  - All red for ≈2 s. From 25.9 s bars convert to mint `#6cfeb8` one at a time, each a hard switch with one blended vf:
    - Column 1 fills top → bottom at ≈1 bar per 5 vf (≈10 bars/s).
    - Column 2 follows.
    - Column 3 fills bottom → up (a rising ^ front from 27.5 s).
  - About 70% is converted by 28.9 s.
- **Our scene:** syncbars
- **Differences vs ours:** see S13–S14.

### v4-S10 · start 28.97s · duration 5.99s · Sync chevron board, close-up at BORDER-LINE (level jitter)
- **Shows:**
  - **Columns:** the left column of mint bars (labels A13, A14, D22, D23, D24), the middle column (D23, D24, then the plate, then D25, D26) and the right column (C50, C51, C52). Bars are mint `#6cfeb8` or dark red `#b7200d`, each with an orange `#ffa020` end tab. Orange wiring.
  - **BORDER-LINE plate:** a red plate `#a01010` lying along the slant across the middle column, with orange text "BORDER-LINE" and orange/black hazard end caps.
  - **Other labels:** "ABSOLUTE-L" ×2 and vertical "ABSOLUTE LINE" ×2, plus tiny "AGTC01001" and "ATCA0108".
- **Animation (frame-accurate):**
  - #1390–1471 (1.7 s): all red, static.
  - #1472–1496: the left column converts to mint top → down, one bar every 4 vf (2 af).
  - The middle column gains a mint bar at #1536 and another at #1544.
  - From #1555 (32.4 s) to the end, the middle column's mint **level jitters on every af** (2 vf, one blended vf between): 1 → 3 → 2 → 3 → 1 → 4 → 2 … bars. It sometimes crosses the BORDER-LINE (D25 goes mint for one af) about every 4–10 vf.
  - The BORDER-LINE plate stays static.
- **Our scene:** syncbars
- **Differences vs ours:** see S13–S14.

### v4-S11a · start 34.95s · duration 1.21s · Sync chevron board erased
- **Shows:** the wide board from S09b, now mostly mint.
- **Animation (frame-accurate):**
  - The board is deleted in irregular blocks. Whole regions, wiring included, go black, roughly right → left and top → down, with a new state on every vf. The edges of the erased areas are arched/blocky.
  - By #1730 only a few fragments remain; at #1733 it cuts to the neuron map. Total time 1.15 s.
- **Our scene:** syncbars
- **Differences vs ours:** we have no exit state. Add a 1.1 s block-erase that blacks out regions on every frame, as the end of the conversion story.

### v4-S11b · start 36.16s · duration 2.38s · Synapse map, alarm state (red-out and strobing block)
- **Shows:** the S09a layout. At the start the lists are pale (white-green).
- **Animation (frame-accurate):**
  - Within ≈0.2 s every list turns dark red (`#c01010`).
  - Over the next 1.4 s the middle list's lines thicken and merge into a solid red block (brightness ramps from 40 to 80 of 255).
  - From #1815 (37.85 s) the block **strobes 1 vf on, 3 vf off**: a 4-vf period, 12 Hz, 25% duty, 8 flashes in 0.67 s. The rest of the frame stays lit. Cut at 38.54 s.
- **Our scene:** neuron
- **Differences vs ours:** this alarm state does not exist in ours: lists red-out, then the middle column fills into a block that strobes at 12 Hz with 25% duty.

### v4-S11c · start 38.54s · duration 2.63s · Orange circuit slot board (second shot)
- **Shows:** the board from S03, framed a little wider. Labels read 00223–00240 and 00125–00138.
- **Animation (frame-accurate):**
  - Held 61 vf (1.27 s).
  - Then more slots break at #1909 (39.81 s), #1934, #1954 and #1967, at intervals of 25, 20 and 13 vf, so the breaks accelerate.
  - Smear #1973, then the cut.
- **Our scene:** dash widget (`slant`)
- **Differences vs ours:** as in S03.

### v4-S11d · start 41.17s · duration 2.34s · Synapse map (repeat of S09a)
- **Shows:** the S09a screen with green lists.
- **Animation (frame-accurate):** the lists counter-scroll as in S09a, in 2–3 vf steps.
- **Our scene:** neuron
- **Differences vs ours:** as in S09a.

### v4-S11e–S12 · start 43.50s · duration 2.86s · Sync chevron board, wide (repeat, shorter)
*(#2222 is the smear.)*
- **Shows:** the S09b board.
- **Animation (frame-accurate):**
  - Red for ≈0.7 s.
  - Conversion to mint starts at the top-left at #2119 (44.2 s) and sweeps through as in S09b, with a hard switch per bar on every 2–4 vf. About 85% is mint by 46.3 s.
- **Our scene:** syncbars
- **Differences vs ours:** as in S13–S14.

### v4-S13–S14 · start 46.36s · duration 3.38s · BORDER-LINE close-up: jitter, then breakthrough
*(#2384 is the smear.)*
- **Shows:** the S10 close-up.
- **Animation (frame-accurate):**
  - #2223–2282 (1.25 s): static, with the level just above the plate.
  - From 47.61 s the level jitters again on every af. The "across the border" state (D25 mint) appears for 1 af at a time (#2309, #2315, #2325, #2337, #2343, #2349, #2353, #2357), so the gaps shrink from ≈12 to 4 vf.
  - **Breakthrough at 49.20 s (#2359):**
    - The whole middle column turns mint.
    - The BORDER-LINE plate inverts to pale cream `#f8f0b0` with orange text.
    - The nearby wiring turns pale.
  - From 49.49 s (#2373) the right column converts bar by bar, every ≈2 vf.
- **Our scene:** syncbars
- **Differences vs ours** (covering S09b, S10, S11a, S11e, S13):
  - **Model.** Ours lights bars up from nothing in either mint or red per column, unlit bars nearly invisible. In the reference every bar is always drawn: unlit is dark red `#b0180c` with an orange end tab, lit is mint `#6cfeb8`. The event is **conversion red → mint**.
  - **Layout.** The reference uses mirrored column pairs forming ^ chevrons, with labels between the columns (A13, D22…, WT 000xx, A013x) and orange wiring. Ours uses parallel single slants with "SYNC" tags; those tags are not in this reference.
  - **BORDER-LINE plate.**
    - Ours is a small rotated plate with scrolling stripes and text toggling orange/red at 1.6 Hz. The reference plate lies along the bar slant across a column: red with orange text and hazard end caps, completely static.
    - At breakthrough it inverts to pale cream and the column beyond it goes mint.
    - Add "ABSOLUTE-L" (×2) and a vertical "ABSOLUTE LINE".
  - **Timing.**
    - Ours fills at 0.9–2.2 bars/s, and the next bar flips at 4 Hz. The reference sweeps at ≈10 bars/s, one hard switch every 4–5 vf.
    - Then the level **jitters on every af** (±1–2 bars) around the BORDER-LINE for 1.5–2 s, with the crossings getting more frequent.
    - Then comes the breakthrough, and later a 1.1 s block-erase of the whole board (S11a).

### v4-S15–S16 · start 49.74s · duration 2.38s · 5th ANGEL A.T. Field / inner torus ring
*(#2498 is the smear.)*
- **Shows:**
  - **Background:** a vertical gradient, yellow-olive `#a0b020` at the top, green `#4c9a30` in the middle, steel blue `#457489` at the bottom. Orange tick rulers with small numerals run up the left side, and orange/pink "+" crosshairs form a grid outside the panel.
  - **Panel:** a navy square `#0a0a50` with a light-cyan border `#b0f0ff`, about 75% of picture height, with pink "+" marks in its corners.
  - **Ring:** a torus/annulus with a black centre disc. Small orange ticks mark N/E/S/W of the disc. At the centre: "INNER TORUS REACTOR" (underlined) / "active", in small orange type.
  - **Callout** overlapping the panel's top-right corner: "5th ANGEL:" / "A.T.Field; extended", orange on black inside an orange outline.
- **Animation (frame-accurate):**
  - #2385–2410 (0.54 s): the ring is only a thin red dotted/ticked outline on navy.
  - The ring then fills in **10 discrete colour steps**, each a hard switch, at #2411, 2423, 2427, 2432, 2438, 2445, 2452, 2460, 2468 and 2476. The gaps are 4–12 vf, mostly 7–8 vf (≈4 af ≈ 0.16 s). The fill runs:
    - Blue-violet first.
    - Then purple, as 12 black radial tick marks appear on the outer rim and a fine inner tick circle appears.
    - Then mauve-brown.
    - Finally a gold outer rim (`#c8a040`) fading radially to crimson (`#a01040`) at the inner edge.
  - The last state is held 22 vf (0.46 s). Total fill time is 1.35 s.
  - Everything else is static.
- **Our scene:** none — new screen. It is close in subject to `angel` and `atstatus`, but neither has this ring.
- **Differences vs ours:** this would be a new screen: an off-centre navy panel on a yellow-green-blue gradient, with a torus that steps through about 10 colour fills over ≈1.4 s (cel switches every ~4 af, no tweening) plus the "5th ANGEL: A.T.Field; extended" callout. A repeat of this shot is in S19.

### v4-S17a · start 52.11s · duration 1.63s · WARNING / damage control, noise strobe
*(#2498 is the smear. The shot runs #2499–2576.)*
- **Shows:** an off-angle shot tilted about -15°, rising to the right.
  - **WARNING:** a huge stencil-like geometric "WARNING" in red `#cf242d`, built from slashed parallelogram strokes, on a dark-red banner.
  - **Panel below:** small "DAMAGE CONTROL" and "CAUTION" labels, a dense dark-red table/grid panel, and red/black diagonal hazard stripes on its right edge.
  - **Background:** black.
- **Animation (frame-accurate):**
  - **Background noise:** a gold speckle layer (`#a08a20`) runs a strict **4-vf cycle (12 Hz)**: none → sparse → dense, filling all the black background → sparse. The dense frames are #2501, 2505, 2509 … 2545.
  - **WARNING panel:** on a ≈24-vf cycle (0.5 s, 2 Hz) it is bright for ≈14 vf, dims over ≈8 vf, then snaps back on (#2513–2521 dim, #2522 back; #2537–2545 dim, #2546 back).
  - The stripes are static.
- **Our scene:** warnbig
- **Differences vs ours:**
  - Ours toggles the noise at `flip(lt,1.1)` (≈0.45 s per state) and blacks out a band behind the word while noisy. The reference noise cycles at 12 Hz (none/sparse/dense/sparse, one vf each) and sits behind the graphics without blanking them.
  - Add the 2 Hz panel dim-and-snap.
  - Make the hazard stripes static (ours scroll).
  - Letterforms: the reference letters are slashed stencil shapes, not plain Archivo 900 skewed.

### v4-S17b–S18 · start 53.74s · duration 3.38s · Brainwave columns, active (blue)
*(#2577–2738. #2738 is a smear.)*
- **Shows:**
  - **Columns:** the S05 layout, framed one column further right, so TEMPORAL LOBE is off-screen. The gradient is olive `#49321a`-ish at the top, grey in the middle, blue `#1a1a55` lower, black at the bottom.
  - **Labels:** orange `#ff8a20`: AMYGDALA, HIPPOCAMPUS, PARIETAL LOBE, MOTOR CORTEX, SENSORY CORTEX, with "01"…"05" at a magenta-red line (≈30% of height) and "-01"…"-05" along the bottom. An orange ruler runs at the left.
  - **Traces:** thick white-cyan traces `#d8f0f0`. Channels 1, 2, 3 and 5 are noisy with large excursions. MOTOR CORTEX is a slow smooth sine.
- **Animation (frame-accurate):**
  - All traces **scroll downward at 2 px/vf** (in the 180-px frame), i.e. 0.53 screen heights per second, smooth on every vf.
  - Over the shot the column tops warm from olive to orange-brown (`#49321a` → `#71451a`) and the blue at the bottom drains to dark grey (`#1a1a55` → `#20242a`).
  - No camera motion.
- **Our scene:** brain
- **Differences vs ours** (covering S05 and S17b):
  - **Direction.** Our traces travel **upward** (phase `py*k + lt*sp`). The reference traces scroll **down**, at ≈0.53 H/s on every frame.
  - **Trace styles.** In the reference each channel keeps its own style: noisy, spiky or one smooth sine. It also has a calm variant (S05) where the traces are flat lines and a short wiggle drains off the bottom in ≈0.45 s.
  - **Columns.**
    - Ours: 5 columns, gradient yellow → green → dark green with dark vertical stripes.
    - Reference: 6 columns, smooth gradient (no stripes), fading to black at ≈85% of height.
    - Two palettes: yellow/green/teal (S05) and olive/grey/blue (S17b).
  - **Warming drift.** The gradient warms from the top down over 2–3 s (top → orange-red). That is a slow continuous colour drift, which ours lacks.
  - **Labels and numbers.** The reference labels are orange-red, with "01"…"05" at the red line and "-01"…"-05" at the bottom. TEMPORAL LOBE sits left of the ruler.

### v4-S18a · start 57.12s · duration 3.65s · LIFE bars: red, then green at SAFETY LINE
*(#2739–2913. #2914 is a smear.)*
- **Shows:**
  - "LIFE" in a red outlined rounded box at top-left.
  - An orange vertical axis with ticks and a "±0" label, and an orange horizontal SAFETY LINE (about 38% from the top) carrying a small "SAFETY LINE" pill.
  - Four wide bars made of thin horizontal bricks (about 20 per bar, gaps ≈1/3 of brick height), red `#d80b07` with a soft glow.
- **Animation (frame-accurate):**
  - While red, each bar independently steps up **one brick at a time** at irregular moments: bar 1 at 57.7/59.4/59.6 s, bar 2 at 57.9/59.4 s, bar 3 at 58.7/59.4/60.2 s. The intervals run 0.2–1.7 s.
  - At 60.48 s (#2900 is one smear vf, #2901 clean) **all bars switch to mint green `#7bffb9`** with a big green glow. Heights stay the same: 3 bars are above the line, 1 is at it.
  - Held 13 vf (0.27 s), then the cut.
- **Our scene:** dash widget (`life`)
- **Differences vs ours:**
  - Ours flips red/green every 2–5 s on a timer and rescales the heights on the flip: red bars sit well below the line, green bars well above.
  - In the reference the bars creep up one brick at a time while red. The switch to green happens once they cross the SAFETY LINE, and it doesn't change the heights.
  - Use 4 bars, thin bricks (≈20 per bar) and a strong green glow in the green state.

### v4-S18b · start 60.79s · duration 2.38s · ALERT card (red, black hazard chevrons)
- **Shows:**
  - A full red panel `#cf120a`.
  - Top and bottom hazard bands: black diagonal stripes converging into a V (top) and a ^ (bottom), with thin black rules separating them from the centre.
  - Centre: a giant black "ALERT" in heavy condensed sans, about 90% of picture width.
- **Animation (frame-accurate):** a **36-vf cycle (0.75 s)**, repeated 3 times:
  - **Caution bar, 7 vf (0.146 s):** a black horizontal bar with angled ends, with a tiny dark-red "CAUTION" below it.
  - **Blank red, 3 vf.**
  - **"ALERT", 15–16 vf (0.33 s):** solid black.
  - **Fade-out, 9 vf (0.19 s):** black → dark red → gone.
  - **Blank, 1–2 vf.**
  - The hazard bands never move.
- **Our scene:** alert (the chevron variant, `big:'ALERT'`)
- **Differences vs ours:**
  - Our chevron variant uses scrolling chevrons, a **black** centre band, "ALERT" in red/white blinking at 1.4 Hz with 72% duty, plus 使徒接近中 and an English subtitle.
  - The reference is **black text on a red panel**, static V/^ chevron bands, no Japanese and no subtitle. It runs the 0.75 s cycle: caution bar → blank → ALERT → 9-vf fade → blank.

### v4-S19 · start 63.17s · duration 2.17s · 5th ANGEL torus ring (repeat)
- **Shows:** the S15 screen.
- **Animation (frame-accurate):**
  - Held 14 vf.
  - Then the fill steps at #3043, 3059, 3064, 3069, 3075, 3082, 3091, 3100, 3107 and 3113, at gaps of 16, 5, 5, 6, 7, 9, 9, 7 and 6 vf.
  - The final state is held 20 vf.
  - The shot ends with **3 pure-black vf** (#3133–3135) before the next screen.
- **Our scene:** none — new screen (see S15).
- **Differences vs ours:** as in S15.

### v4-S20a · start 65.34s · duration 1.79s · Jet Alone boot log (red), scrolling
*(#3133–3135 are black.)*
- **Shows:** full-width red-orange text (thin glyphs ≈`#e03020`) on black, in a bitmap/PC-98-style mono font. The lines in the check block overlap vertically: the leading is tighter than the glyph height. Transcribed text (? marks uncertain readings):
  ```
  CPU MODE High
  MEMORY Check   640TB + 2048TB     OK
  JA Hi-SYS BOOT!
  ジェット・アローン起動用オペレーティングシステム, Ver.2.2.1c
  Copyright(C) 2014,2015 日本重化学工業共同体, 通産省, 防衛庁
  CO-CPU            Check     256seg    OK
  I/O VECTORS       Check               OK
  CONSOLE DRIVERS   Check               OK
  ROOTING TABLES    Check               OK
  STATUS ANALYZER   Check     SLAVE     OK
  VIRUS PROTECTION  Check     GREEN     OK
           -----  SYSTEM CONFIGURATION  ----
  addr  PSP  blks   size   owner/parameters
  0280  sys   1     5296   kozaic
  ...         ersdrv / smalldrv / <free> / <free>
             --- UMB total:  53 TB ---
  ...         shimem / hemm386? / smalldrv / adam8b CON? / <config> / share /L:500 / smalldrv
  2100-9FFF   1   508464   <free>
  ----- HEMS ver14.0 (frame: C000h) -----
  handle pages   size   name
    free   116   1856T
   total   128   2048T
  日本語認識システムKOZAIC7 Ver.2.1 /R1 for JA_Hi-SYS
  (C)2014 Reset Co.,Ltd.
  KOZAIC7をシステムに組み込みました。
  JA-SYS 起動ドライバ Ver.1.00 ?
  ```
- **Animation (frame-accurate):**
  - Nothing is typed. The whole, already-printed log **scrolls up 1 px/vf** (2 px per af, very steady): ≈27% of screen height per second, ≈9 lines/s.
  - New lines enter at the bottom.
  - The text dims slightly over the last 5 vf, then black at #3219.
- **Our scene:** sysboot
- **Differences vs ours:**
  - Ours types characters at 240 cps with a block cursor and a 30 Hz alpha flicker. The reference shows a fully printed log that **scrolls up smoothly** (≈9 lines/s), with no typing, no cursor and no flicker.
  - The red variant should read as the JA (Jet Alone) boot, with the Japanese copyright and KOZAIC7 lines.
  - Tighten the leading so the check-block lines touch or overlap, and use a bitmap-style font.
  - Make it 3 black frames → hard cut in.

### v4-S20b · start 67.13s · duration 0.52s · DELETE strobe
- **Shows:** a black screen with centred "DELETE" in red `#c00716`: bold, wide, Gill-Sans/Helvetica-Bold-Extended style, inside a red outlined rectangle (stroke ≈3% of box height). The box is ≈55% of picture width and ≈17% of picture height.
- **Animation (frame-accurate):**
  - It opens with 3 black vf (#3219–3221).
  - Then **1 vf on, 3 vf black**, 6 times (on at #3222, 3226, 3230, 3234, 3238, 3242). That is 12 Hz with 25% duty, for 0.5 s.
  - Hard cut to the fuel bundle.
- **Our scene:** word (variant `delete`)
- **Differences vs ours:**
  - Ours flips `DELETE` at 1.4 Hz (≈0.36 s on, 0.36 s off) and shows a "NN% FILENAME" counter. The reference is a 12 Hz, 25%-duty strobe (1 vf on, 3 vf off) for about 0.5 s, with no counter.
  - Use a heavier, wider face. The box outline is thin and red.

### v4-S21–S22 · start 67.65s · duration 2.38s · J.A. Fuel bundle: green → red rising
*(#3357 is the smear.)*
- **Shows:**
  - **Bundle:** a large **pointy-top** hexagon (vertices at top and bottom, vertical left and right sides) made of about 330 small hex cells. Cells are mint `#74d992` or dark crimson `#a01112`, with thin dark outlines. They sit **directly on the background**: no black backing and no outline around the big hexagon.
  - **Background:** horizontal colour bands, top to bottom: navy-purple `#2a2870`, crimson, an olive/yellow band `#7c6f23` at ≈55–65% height (strongest on the left), lower crimson.
  - **Grids:** a white polar grid (concentric circles plus radial lines centred below the frame) and an orange rectangular grid. Row numbers "38"…"02" (even, descending) run down the left; column numbers "01 03 05 07 09 11 13 15" run along the top.
  - **Orange markers** sit on vertical bars at left and right mid-height.
  - **Right labels**, orange in outlined boxes: "J.A. FUEL BUNDLE" (double outline, title), SPACER, FUEL PELLET, PENCIL, PRESSURE. Then a bracketed group of 9× "CONTROL ROD" (clipped by the picture edge). Then END CAP and END PLATE.
- **Animation (frame-accurate):**
  - All green for 45 vf (0.94 s). A first red cell appears at the bottom vertex.
  - Red then **rises from the bottom in hard steps** at #3289, 3302, 3325, 3338 and 3354 (every 13–23 vf, 0.27–0.48 s). Each step advances the front about one row; the front is ragged, with isolated red cells 1–2 rows ahead of it.
  - No flashing on any cell. It continues in S28.
- **Our scene:** fuel
- **Differences vs ours:** see S28.

### v4-S23a · start 70.03s · duration 1.02s · Circulation pump : reactor coolant
- **Shows:**
  - **Title:** "CIRCULATION PUMP:REACTOR COOLAN[T]" (clipped by the edge), orange `#d2683f` heavy condensed type, under/over an orange rule.
  - **Ruler:** an orange ruler at left from "+150" to "-30" in steps of 10, and an orange zero line.
  - **Bars:** 7 visible bars (PUMP:01…PUMP:07, labels in orange rounded outline boxes; the 7th is clipped). Each bar is a stack of flat mint slabs `#80ffce`, one slab per 10 units. Every bar has one slab **below** zero and 0–3 slabs above. All bars are low (≤ +30), leaving the top 75% of the chart empty and black.
- **Animation (frame-accurate):**
  - The bars cycle through **4 fixed states, one per af** (2 vf each, the blended vf showing sloped slab tops).
  - The loop is 8 vf = 1/6 s (6 Hz loop): #3358 → 3360 → 3362 → 3364 → 3366 (= 3358).
  - It repeats identically for the whole 1 s shot.
- **Our scene:** dash widget (`pump`). Our full scene `coolant` (COOLANT CIRCULATION CYCLE, No.1–5 big numerals) is a different screen.
- **Differences vs ours:**
  - Our `pump` widget random-walks each bar up to 55% of the height, with yellow segments above slab 9. The reference bars are all mint and very low (-10…+30 on a +150 scale). They always keep one slab below zero, and they **flicker through a 4-state loop on every af** rather than drifting.
  - The title has no spaces around the colon.
  - Consider making a full-screen `coolant` variant out of this design.

### v4-S23b–S26 · start 71.05s · duration 0.48s · Boot log reprise, then white flash
- **Shows:** the top of the JA boot log (MEMORY Check … KOZAIC7), red on black.
- **Animation (frame-accurate):**
  - #3407 is a smear. #3408–3426 (0.4 s) are static: no scroll here, just a slight dim.
  - #3427 is a smear, **#3428 is a pure white full frame (1 vf)**, #3429 is a smear into S27. This was most likely a 1-af white flash in the source.
- **Our scene:** sysboot
- **Differences vs ours:** a hard white flash (1 vf) between two screens is a transition we don't have. It would be a cheap way to punctuate a cut.

### v4-S27a · start 71.53s · duration 1.06s · Red trace / intrusion collage
- **Shows:** full-screen, very dark-to-mid red (`#500000`–`#c01010`) dense textures: circuit/board patterns, bands of tiny glyphs and pairs of ▲▼ triangles pointing at each other. There are no labels.
- **Animation (frame-accurate):**
  - **A different image on every vf.** About 20 images recur in no fixed order (for example A at #3430/3446, M at #3454/3470), with blended vf between them.
  - #3475–3479: a final burst of even denser textures (a grid of tiny glyphs, then noise).
  - #3480: an orange board image.
  - Cut to PASSWORD.
- **Our scene:** trace
- **Differences vs ours:**
  - Ours is one static red board with an INTRUDER TRACE PATH box, digits and two triangles flipping at 1.5 Hz.
  - The reference is a strobing montage: a new dense red image every 1–2 vf, ▲▼ triangles in some of them, and no text box or timers.
  - Suggest a `trace` variant: pre-render 6–10 dense red textures and cut between them on every frame for about 1 s.

### v4-S27b · start 72.59s · duration 1.15s · PASSWORD prompt
- **Shows:** a black screen with centred "PASSWORD" in orange `#c67044`: medium-weight Helvetica, ≈41% of picture width, cap height ≈5.5% of height. A solid orange block cursor follows the D.
- **Animation (frame-accurate):**
  - The text is static. The **cursor blinks at 12 Hz** on a 4-vf cycle: off, half (blend), on, half.
  - Nothing is typed and no response appears.
  - #3481 and #3535 are smears. It cuts to ERROR.
- **Our scene:** word (variant `password`)
- **Differences vs ours:**
  - Ours waits 1 s, types asterisks at 5/s, blinks the cursor at 2 Hz and then flashes ACCESS GRANTED/DENIED at 2 Hz.
  - The reference is just "PASSWORD" + a 12 Hz flickering cursor for about 1 s, followed by an ERROR strobe (S27c), with no asterisks and no grant/deny.

### v4-S27c · start 73.74s · duration 1.54s · ERROR strobe
- **Shows:** a full red frame `#ce000c` with "ERROR" in **thin**, wide geometric capitals (light-weight, Avant-Garde/Eurostile-like), dark red-black, inside a thin rectangle spanning ≈95% of the picture width at mid-height.
- **Animation (frame-accurate):**
  - A **4-vf cycle, 12 Hz**: ERROR frame 1 vf → smeared afterimage 1 vf → black 2 vf. The ERROR frames are #3540, 3544, 3548 … 3608.
  - About 18 flashes in 1.5 s, then a hard cut to the fuel bundle.
- **Our scene:** danger (variant `error`)
- **Differences vs ours:**
  - Ours flips at 1.2 Hz with equal on/off. The reference strobes at **12 Hz**, with one red frame per cycle and black in between.
  - Ours uses spaced bold "E R R O R"; the reference uses a light, wide, unspaced face. Make the outline rectangle almost full width.

### v4-S28 · start 75.28s · duration 5.53s · J.A. Fuel bundle: red to the top, then green refill
*(continues S21. Ends at #3874; S29 starts a new screen.)*
- **Shows:** the S21 screen.
- **Animation (frame-accurate):**
  - **Red rising:** the red front keeps rising in hard steps at #3621, 3643, 3656, 3679, 3692, 3716, 3724, 3771 and 3801 (every 8–47 vf, 0.17–0.98 s). The front is ragged, with scattered cells ahead of it.
  - At #3801 (79.27 s) **one green cell is left at the top vertex**, held 14 vf.
  - **Green refill:** green then refills **from the top down with a clean, straight horizontal front**: ≈1.5 rows per 4 vf (one step every 2 af), at #3815, 3824, 3832, 3840, 3844, 3848, 3852, 3856, 3861 and 3864.
  - By 80.58 s everything is mint except the bottom 1–2 rows, held 11 vf to the cut.
  - The refill takes ≈1.0 s; the red rise took ≈10 s (counted from S21).
- **Our scene:** fuel
- **Differences vs ours** (covering S21 and S28):
  - **Orientation.** Our big hexagon is flat-top (vertices left and right) on a black backing panel with a mint outline. The reference is **pointy-top**, with no backing and no outline: cells sit straight on the banded background.
  - **Background.** Ours runs red → orange → yellow → green. The reference runs navy-purple → crimson → olive band → crimson, under a white polar grid.
  - **Red cells.** Ours are bright `#e02818` and flash white at 8 Hz for 0.4 s as they turn. The reference reds are dark crimson `#a01112` and appear with no flash, in **hard row steps** every 0.2–1 s, with a ragged front and stray cells ahead of it.
  - **Ending.** Add the second phase: when only about one green cell is left, green refills top-down in ≈1 s as a clean line, one row step every 2 af.
  - Drop the "TEMP" readout; it is not in the reference.

---

## Most important changes, ordered by impact

1. **Add a fast strobe and use it for fast flashes.** Our `flip(t,1–2 Hz)` square waves are far slower than the reference. Add something like `strobe(t, 12, .25)`, i.e. 1 vf on and 3 off at 48 fps, or 1 af on and 1 af off. Use it for:
   - DELETE: 6 flashes in 0.5 s.
   - ERROR: 12 Hz, 1 lit frame per cycle.
   - The neuron alarm block: 1 on / 3 off.
   - The PASSWORD cursor: 12 Hz.
   - The WARNING noise: none/sparse/dense/sparse, one vf each.

   Keep the slower envelopes, but make them **asymmetric**:
   - EMERGENCY bands: 0.27 s on → 0.125 s fade → 0.1 s off, 2 Hz.
   - ALERT: 0.75 s cycle of caution bar → blank → ALERT → 9-vf fade.
   - WARNING panel: dims every 0.5 s.
2. **Make readouts loop instead of count.**
   - Harmonics timecode: 4 fixed values, one per af (1/6 s loop).
   - Fieldlines: a 5-value loop per af, whose magnitude drops by about 10× every ≈0.4 s toward 0.
   - Pump bars: a 4-state loop per af.
   - These "on ones" flickers are what make the screens feel alive. Steadily incrementing counters read as wrong.
3. **Replace random walks with state machines built from hard cel steps.**
   - Syncbars: red → mint conversion sweep (≈10 bars/s), then a level jittering ±1–2 bars every af around the BORDER-LINE, then breakthrough (plate inverts to cream, the next column converts), then a 1.1 s block-erase.
   - LIFE: bricks step up one at a time while red, then turn green on crossing the SAFETY LINE without any height change.
   - Fuel: a ragged red rise over about 10 s, then a clean top-down green refill in ≈1 s, with no white flashes.
   - AT ring: 10 colour-fill steps about every 4 af.
   - Slot board: breaks on an accelerating schedule.
4. **Fix scroll directions and speeds.**
   - Brain traces scroll **down** at ≈0.53 H/s on every frame; ours go up.
   - Neuron lists counter-scroll (green lists up, red list down) at ≈11 rows/s; ours are static with a highlight.
   - Sysboot scrolls an already-printed log up at ≈9 lines/s with no typing.
   - The EMERGENCY ticker runs at ≈0.41 W/s with a bigger word and static chevrons.
   - The harmonics bundle must not scroll. Only its red and blue copies slide apart or together, about 5%/s.
5. **Restyle the harmonics bundle as three flat-colour copies** (magenta core, red, blue), with a crawling lattice texture, a pale-pink merged state and a 3-vf white flash when the screen appears.
6. **Visual corrections with big payoff:**
   - Fuel: pointy-top hexagon, no backing, dark crimson reds, navy/crimson/olive background.
   - Neuron: lime-green notched left rail, violet right rail, warm hatched figure, detailed blue side-view EVA.
   - Schematic: no orange frame, static node dots, 21 rows printed in about 1 s in bursts.
   - ALERT: black text on a red panel with static V-chevron bands.
   - ERROR: thin wide face.
   - Brain: 6 smooth columns whose gradient warms from the top over 2–3 s.
7. **New screens to add:**
   - 5th ANGEL inner torus ring (stepped fill).
   - A red trace montage that cuts to a new dense red texture every frame for about 1 s.
   - A perspective mint bar wall whose bar count jumps every 1–2 af.
   - The orange slot board ("disconnect") as a full scene. Today it exists only as the `slant` widget.
8. **Transitions.**
   - Real cuts are hard cuts. The 1-frame morphs in this video are upscaler artefacts, so don't copy them.
   - Two genuine punctuation devices appear: 3 black frames before the boot screen, and a 1-vf pure-white flash between screens (#3428).
