# Catalogue: video v1, scenes S01–S32

Source: `YTSave…Neon-Genesis-Evangelion-UI-Re-Sound-Design-Part-1…1080p.mp4` (60 fps, 2227 frames). This file covers segments S01–S32, which is 0.00–22.67 s, video frames 0–1359. S32 is a complete shot; S33 starts a different screen (LIFE SUPPORT SYSTEM).

**Conventions**
- "f" means a video frame (1/60 s). "af" means an anime frame (1/24 s). "Image" means one distinct drawing.
- In the native anime cadence each drawing is held 3,2,3,2… video frames, so 1 af = 2.5 f.
- **Some clips are sped up by the uploader.** Film footage can't show more than 24 distinct images per second, so the hold pattern tells us the speed:
  - S13–S22 run in a 1,2,2 cadence: 36 images/s, so they play at **1.5×**.
  - S30–S31 hold every image for 2 f: 30 images/s, so **≈1.25×**. This is confirmed in S31, where the "sec." counter ticks every 49 f (0.82 s), which is 1.02 s at 1.25×.
  - S12 changes on every frame: 60 images/s, so ≈2.5×.
  - S23–S29 and S32 are native (3,2 cadence).
  - For each scene I give the timing as it appears in the video **and** the true-speed timing (in af) to implement.
- Implementation hint: in our code `flip(t,hz)` changes state every 1/hz s. "1 af per state" is `flip(lt,24)`; "2 af per state" is `flip(lt,12)`. Most of our flashing currently uses hz between 1.1 and 2, i.e. 0.5–0.9 s per state. The reference states last **1/24 s**, about 15–20× faster.
- Colours were sampled from the 320×180 JPEG frames, so they are approximate (blur desaturates thin lines).
- Text: short labels are transcribed as shown. Long passages are summarized, and frame numbers are given so they can be read off the `jpg/` frames.
- Merged segments:
  - S02–S08: one glitch transition.
  - S16–S21: one scrolling boot screen. The segmenter split it at every scroll step.
  - S23–S24: the EMERGENCY hex wall. The camera reframes once.
  - S25–S27: the text dump. S27 is its last red flash frame.

---

### v1-S01 · start 0.00s · duration 3.98s · "EPILEPSY WARNING" title (uploader's)
Non-UI. This is the uploader's own title card, not NERV UI: white serif "EPILEPSY WARNING" typed in letter by letter (5 f per letter) on black. Skipped.

### v1-S02–S08 · start 3.98s · duration 0.60s · analog-glitch intro (uploader's transition)
- **Shows:** VHS tracking-noise glitch:
  - slivers of vertical colour bars: a white bar, a yellow #e0e010 + rust #c05010 pair, violet #a040ff and magenta #c02080 bars, with white dashes along the top edge;
  - a full white field cut by black vertical stripes;
  - a dark grey field (#3a3c3a) with a black vertical bar at the right, like a tube warming up.
- **Animation:** cuts of 1–2 f (1/60–1/30 s), held frames of 4 and 12 f. This isn't anime timing (sub-af holds), so it is an editor effect.
- **Our scene:** none (not NERV UI).
- **Differences vs ours:** none to fix. At most, a ≤0.5 s "tracking glitch" could be an optional inter-scene transition.

### v1-S09 · start 4.58s · duration 0.45s · UN "TOP SECRET" document cover
- **Shows:**
  - Flat royal-blue field (#2e2ac9) with centred white text.
  - Bold sans heading "TOP SECRET" with "EYES ONLY" beneath.
  - The UN emblem (polar-projection globe in olive wreaths) in white.
  - Heading "Report of United Nations Supreme Advisory Council".
  - Two small justified paragraphs. The first says viewing requires Level Five Security Clearance and the Council's permission. The second says unauthorized contact is punishable by life imprisonment (readable in f00276.jpg).
  - Layout: heading block in the top 25%, emblem at 25–60% height, body text at 70–95%.
- **Animation:** none. A single still held 27 f (0.45 s, ≈11 af), hard cut in and out.
- **Our scene:** none — new screen. The closest is `word`'s `topsecret` variant, a red 極秘 stamp on black, which is a different design.
- **Differences vs ours:** we have nothing blue and no document-cover screens. Add a `word` variant "UN TOP SECRET cover": blue field, white UN-style emblem (globe and wreath drawn procedurally), centred heading stack and two body paragraphs. It is static and shown briefly (≤1 s) as an interstitial between other screens.

### v1-S10 · start 5.03s · duration 0.72s · orange circuit board: numbered tags breaking
- **Shows:**
  - Burnt-orange board (#b54a0c, shading to #9d3807).
  - Thin dark-brown traces (#6a2006, about 1 px at 320 wide) running diagonally and horizontally, with small black oval vias.
  - About 30 black rounded-rectangle tags (#250b03), each with a 5-digit label in bright green (#70f08a, rounded bold sans):
    - left: a column of tags tilted about 30°, labels 00127–00138;
    - right: a staircase of horizontal tags stepping down-left, labels 00223–00240.
  - Tags are about 25% of the width long and 4% of the height tall. Static camera.
- **Animation:** tags are progressively "deleted".
  - Per tag: its green label vanishes and the tag goes blank black. After 2–4 f, the tag is cut into two dark-maroon pieces (#3a0804) with a notched end. The pieces slide apart along the tag axis by about 10–15% of the tag length. A small Λ-shaped spike appears on the nearest trace.
  - One tag shows the cut passing through it: the left half is already maroon and the label digits flash yellow (#f0c040) for 1 image before going.
  - The first break comes at 5.27 s (f316, tag 00234). After that a new tag starts breaking about every 4 f (in clusters, sometimes 2 at once). By the cut (f344) about 14 of the 30 tags are broken.
  - Changes land on irregular 1–3 f clusters, so the cadence is unclear (probably retimed).
- **Our scene:** none — new screen. Our `trace` has a similar red circuit background but different content.
- **Differences vs ours:** this is a new screen. Build it as:
  - an orange board with procedurally routed thin traces and vias;
  - two tag groups (one rotated about 30°) with sequential 5-digit labels;
  - a timeline that kills a random tag every ≈0.07–0.1 s: label off, then after 1 af a maroon split with the halves sliding apart, then a trace spike.
  - End when about half are gone. It suits the "intrusion / data destruction" mood.

### v1-S11 · start 5.75s · duration 0.60s · brainwave columns flat-lining
- **Shows:**
  - Black background. Six vertical gradient bars about 5.5% of the width each, spaced every 19%.
  - Bar gradient: dull yellow #a29917 at the top → green #4a8720 → grey-teal → black at the bottom, with faint vertical stripes.
  - Red labels (#ff2a2a), rotated 90° and reading bottom-to-top beside each bar: "TEMPORAL LOBE", "AMYGDALA", "HIPPOCAMPUS", "PARIETAL LOBE", "MOTOR CORTEX", "SENSORY CORTEX".
  - Index numbers "00"–"05" at a red horizontal line at 30% of the height, and "-00"…"-05" near the bottom.
  - A red vertical scale with tick marks at x ≈ 11%.
  - Bright mint traces (#a0ff9a, with glow), one per column, running the full height.
- **Animation:** no camera motion.
  - In the first ≈7 f (0.12 s) the traces' wiggles flatten: they are confined to the bottom 20% (around the "-0x" labels) and decay into **straight vertical lines (flat-line)**.
  - Over the whole 0.6 s the bar gradients slide down and turn alarm-red from the top. Top colour goes #a29917 → #9f3913 (red-orange); the middle goes green → yellow-green.
  - Changes are gradual (holds 1–5 f, no flashing).
- **Our scene:** `brain`.
- **Differences vs ours:**
  - Our bars are much brighter and wider (#e8d820/#60e040, about 40% of the column width). Make them duller, narrower, and fade to grey-teal before black.
  - Our traces are noisy over the full height all the time. In the reference they are straight lines whose only activity is a small wiggle at the bottom that dies out. Add a "flat-line" event: the wiggle amplitude decays to 0 over about 3 af, then the gradient shifts toward red from the top over about 0.6 s.
  - Labels are pure red, not orange.
  - Show the full-frame flat view; the reference has no bezel or tilt.

### v1-S12 · start 6.35s · duration 1.13s · field lines morphing to collapse
- **Shows:**
  - Black background with a fixed grid of thin horizontal lines: dim green (#5a9a5a) above the zero line, dim red (#6a1414) below, and a white zero axis at 50% height.
  - A white left axis at x ≈ 7% with tiny labels from 100 (top) to -100 (bottom) every 10.
  - Two dark vertical gaps in the grid at x ≈ 47% and 81%.
  - About 20 morphing field lines.
  - Four white 8-digit signed numbers in Helvetica, about 4.5% of the height:
    - top row (y ≈ 12%): "+ 40235432" at x ≈ 38–62% and "− 84786321" at x ≈ 70–93%;
    - bottom row (y ≈ 92%): "− 78425061" and "+ 54980216".
- **Animation:** every video frame is a new image (60/s, i.e. sped up ≈2.5×). It is a continuous 1.13 s morph:
  - **Geometry:** lines start as tangled, nearly horizontal curves with loops near x = 75–85%. They bend around the two gaps and progressively rotate to evenly spaced near-vertical lines pinched at the gaps. At the end only a few dim red verticals remain near x ≈ 50–60%, fading out.
  - **Colour sweep over time:**
    - violet #a050e0 (0–0.22 s);
    - blue (0.22–0.33 s);
    - cyan/mint (0.33–0.55 s);
    - cream #e0e0a0 (0.55–0.8 s);
    - dim red #801020, fading (0.8–1.13 s).
  - **Numbers:** they change every frame, cycling through 5 values (f381 = f386, f382 = f387…), while their magnitude **counts down toward zero**, about ×10 smaller every ≈10 f (≈0.4 s at true speed). Sequence: 40235432 → 00746210 → 00042740 → 00004073 → 00000058 / 00000000. Leading zeros are kept.
- **Our scene:** `fieldlines`.
- **Differences vs ours:**
  - Ours has fixed horizontal lines with per-line fixed colours (cyan-green top, orange/blue bottom), bending gently around 3 drifting Gaussian "lenses".
  - Ours has no background grid. Add the separate green-above/red-below grid with gaps.
  - The axis should read ±100 in steps of 10 (ours: ±80 in steps of 20).
  - Make the scene a one-way **morph**: rotate the lines from horizontal to vertical over ≈2.5 s at true speed, and sweep all lines' colour together violet → blue → cyan → cream → red, then fade.
  - Numbers: update every frame, cycling 5 values, with an exponential countdown to 00000000 (ours counts up at 13 Hz).

### v1-S13 · start 7.48s · duration 1.08s · WARNING plate with noise flicker
- **Shows:**
  - Close-up of a screen tilted about 11° counter-clockwise (rising to the right).
  - "WARNING" in a custom angular, stencil-like italic in bright pink-red (#c8143a, glow), on a black plate with a red outline. The W is built from slanted bars, the A has no crossbar, and the G is angular. The word spans about 90% of the width.
  - Below it, a black panel with dark-red rows of tiny illegible text (#5a0a14) and red/black diagonal hazard stripes down its right edge.
  - In the noisy images, the background around the plate and panel is covered in **yellow speckle noise** (#c8a64a dots, about 1 px at 320 wide, about 50% density). The plate interior and panel interior stay noise-free.
- **Animation:** 36 images/s (1.5×). Exact image order:
  - `A B A C A D A E F G F H | A D A E A B A C F I F J | A B A C A D A E F G F H | A D A K`
  - A = clean, bright WARNING.
  - B/C/D/E = the same bright WARNING plus noise. These are **4 pre-drawn noise cels, reused in rotation**.
  - F = dimmed WARNING (#610115, then darker the second time). G/I = dim + noise.
  - H/J = noise with the WARNING band **blacked out**.
  - So it is a 12-image loop (20 f = 0.33 s in the video, **0.5 s / 12 af at true speed**):
    1. 8 af of bright text with noise on every other frame;
    2. 1 af dim;
    3. 1 af dim + noise;
    4. 1 af dimmer;
    5. 1 af noise with the text gone.
- **Our scene:** `warnbig`.
- **Differences vs ours:**
  - Ours toggles clean ↔ noisy every 0.91 s (`flip(lt,1.1)`) with fresh random noise drawn everywhere. It should alternate **every af**, cycle 4 cached noise patterns, and keep noise off the plate and panel interiors.
  - Add the 12-af brightness loop (bright ×8, dim, dim+noise, dimmer, text-off band).
  - Tilt the other way: ours slopes down to the right; the reference rises about 11° to the right.
  - Ours uses a skewed Archivo Black. An angular stencil-cut WARNING would read much closer.
  - Make the hazard stripes static, not scrolling, and on the right edge only in this framing.

### v1-S14 · start 8.57s · duration 0.75s · DANGER / 危険 / ALERT banner
- **Shows:** flat, straight-on, full-frame (no bezel).
  - Crimson field (#8b0019–#a00012, slightly lighter at centre).
  - Black band from 35% to 67% of the height. "DANGER" in heavy Helvetica Bold, red #c70426, spanning x = 6–93% and about 26% of the height.
  - "危険" in heavy gothic, dark red (#5a0009) text with a dark-red outline box, centred at y ≈ 20% and y ≈ 83%. It is low contrast against the crimson.
  - Two "ALERT" tags in white-pink (#f0d8e0), outlined text in an outlined box: top-left (x 4–24%, y 6–15%) and bottom-right (x 76–96%, y 88–97%).
- **Animation:** 1.5× cadence. Everything stays **on**, with brief dropouts:
  - both ALERT tags disappear for 1–2 f at f518–519, f532 and f545–546;
  - DANGER **and** both ALERTs disappear for 1 f at f525, f539 and f552.
  - Period: 13.5 f (0.225 s), with the all-off dropout half a period after the ALERT-only one.
  - At true speed this is an 8-af loop (0.33 s): [ALERT off 1 af][3 af on][all off 1 af][3 af on].
- **Our scene:** `danger` (variant `danger`).
- **Differences vs ours:**
  - Layout matches closely (32% black band, 危険 boxes at 17%/83%, ALERT corners).
  - Animation is inverted: ours blinks DANGER and ALERT off for 0.59 s at a time (`flip(lt,1.7)`). The reference is almost always on, with 1-af dropouts on the 8-af loop above.
  - Colours: field darker crimson #9a0014 (ours #d4121a); DANGER #c70426 (ours #ec1620); 危険 lighter dark-red #5a0009 (ours #2a0003); ALERT white-pink.
  - Use the straight-on full-frame camera for this variant.

### v1-S15 · start 9.32s · duration 0.73s · ERROR full-screen flash
- **Shows:**
  - State A: full-screen red (#c90020–#d10034, faint horizontal gradient) with "ERROR" in a **thin, wide, extended sans** (uniform hairline-ish strokes, very wide letters) in dark maroon #6d000f. A thin maroon rectangle frames it: x 6–89%, y 42–60%.
  - State B: pure black.
  - The last frame (f600) is the inverse: black field with red (#d10034) ERROR text and red box. Then black (f601–602).
- **Animation:** red ↔ black alternate continuously, 26 states in 41 f (holds 2,2,1). That is 1.5× speed of **1 af red / 1 af black (12 Hz full cycle)** for about 1.1 s at true speed. It ends on 1 af of the inverse (red on black), then black.
- **Our scene:** `danger` (variant `error`).
- **Differences vs ours:**
  - Ours keeps the field red and only toggles the text, every 0.83 s (`flip(lt,1.2)`). The reference flashes the **whole screen** red/black every af.
  - The font should be thin and wide (extended, light weight), not Archivo Bold 700 with letter-spaced "E R R O R".
  - Box stroke should be thin.
  - Add the final inverse frame (red text on black).

### v1-S16–S21 · start 10.05s · duration 0.52s · Jet Alone OS reboot log (scrolling)
- **Shows:** full-screen green-on-black terminal, with no bezel.
  - Text green (#80f090 core, #579162 after blur), in a heavy, chunky PC-98-style bitmap mono font with a slight glow.
  - Line pitch about 2.8% of the height (≈36 lines per screen). Characters about 1.7% of the width (≈58 columns).
  - Content top to bottom (frames f603 and f633 show all of it):
    - header lines "CPU MODE High", "MEMORY Check 640TB + 2048TB OK", "JA Hi-SYS Re-BOOT!";
    - a Japanese title line naming the Jet Alone (ジェット・アローン) reboot operating system, "Ver.2.1.1b";
    - "Copyright(C) 2014,2015" plus three Japanese organisation names (the heavy-industry consortium, MITI, Defense Agency);
    - a check table, all "OK": CO-CPU (256seg), I/O VECTORS, CONSOLE DRIVERS, ROOTING TABLES, STATUS ANALYZER (SLAVE), VIRUS PROTECTION (GREEN). The check column misspells "Chech" on the last row;
    - "----- SYSTEM CONFIGURATION ----" table with columns addr / PSP / blks / size / owner/parameters. Owners include kozaic, ersdrv, smalldrv, <free>, shimem, hemm386, adam8b CON, <config>, share 7L:500;
    - "--- UMB total: 53 TB ---" and "23DB-9FFF 1 508464 <free>";
    - "----- HEMS ver14.0 (frame: C000h) -----" with handle/pages/size/name and "free 116 1856T", "total 128 2048T";
    - Japanese lines about the "KOZAIC7" Japanese-recognition system, "Ver.2.1 /R1 for JA_Hi-SYS", "(C)2014 Reset Co.,Ltd.", and that it was installed into the system;
    - "JA-SYS 拡張ドライバ Ver 1.00".
- **Animation:**
  - No typing. The whole page **pans up 4 px of 180 (2.2% of the height, ≈0.8 line) per image**, every image, 18 steps in 30 f.
  - Video: 36 steps/s ≈ 80% of the height per second. True speed: 24 steps/s, **≈53% of the screen height per second**, one step per af.
  - The shot starts mid-log and cuts while still scrolling.
- **Our scene:** `sysboot`.
- **Differences vs ours:**
  - Ours types out characters at 240 cps from the top in a thin Courier, and leaves the right 40% empty.
  - The reference is a full page of text panned upward at constant speed (2.2% of the height per af), so text enters at the bottom and leaves at the top. It uses a heavier, chunkier bitmap-style mono.
  - Add a "JA reboot" text variant (JA Hi-SYS header, Jet Alone title, KOZAIC7 lines, 640TB + 2048TB memory line). Drop the MAGI LINK row for that variant, and keep the "Chech" typo for authenticity.
  - The page should be wider than our ≈58-column layout uses, filling the frame edge to edge.

### v1-S22 · start 10.57s · duration 0.83s · MAGI chip-die texture, double-scroll
- **Shows:**
  - Full-frame monochrome micrograph of an integrated-circuit die: dense rectilinear logic blocks, bus lines and chevron/triangle shapes.
  - Rendered in burnt orange (#a93b14 highlights) to deep maroon (#5d0202 shadows).
  - It is a **double exposure of two copies** of the texture, both semi-transparent.
- **Animation:** 36 images/s (1.5×). Measured by phase correlation:
  - one layer jumps **left by 57 px of 320 (18% of the width) per image**;
  - the other jumps **down by 32 px of 180 (18% of the height) per image**;
  - both move at the same time, every image.
  - True speed: 18% of the width and 18% of the height per af. That is about 4.3 screen-widths per second sideways and 4.3 screen-heights per second downward: a very fast blur-free strobe scroll.
- **Our scene:** none — new screen.
- **Differences vs ours:** this is new. It is cheap to do: procedurally generate one orange "die" tile (offscreen canvas of rectangles, buses and triangles) and draw it twice at 50% alpha, scrolling left and down by 18% per af. Good as a 1-s interstitial before MAGI/hacking scenes.

### v1-S23–S24 · start 11.40s · duration 0.90s · EMERGENCY hex wall (build-up then wall flash)
- **Shows:**
  - A steep-perspective hex wall, receding to the left. Hexes on the right are about 45% of the height across; those at the far left about 12%. Thick black gaps (≈8% of the hex width) separate them.
  - Each hex is one of two kinds:
    - bright red (#eb1b2e–#ec2434) with near-black "EMERGENCY" (heavy condensed sans, along the hex's long axis, rotated about 60–70° by perspective) between a black ▲ above and a black ▼ below;
    - a red-static hex: dark red TV noise, averaging #430306, dots up to #c02030.
- **Animation:** native 24 fps; every af is a new drawing.
  - **Build-up**, 0–0.5 s:
    - starts on black with 1 lit hex + 1 static hex;
    - 1–3 more hexes pop in per af, spreading from upper-right to the left and down;
    - individual hexes switch lit ↔ static from one af to the next;
    - at 11.62 s (f697) the camera reframes once (closer, hexes further right), then the build continues until the wall is full (≈f719).
  - **Wall flash**, last 0.3 s: the whole wall alternates every af between "all lit (a few static)" and "all static with a single lit hex in a different place" (f724 and f729). The static frames alternate between brighter and darker noise.
- **Our scene:** `hexemerg`.
- **Differences vs ours:**
  - Ours is a front-on, already-full grid where lit cells pulse #ff2026 ↔ #c40c14 every 0.71 s with phase offsets, and about 22% of cells are static.
  - Add the **pop-in build** (≈1–3 hexes per af).
  - Make per-cell changes **lit ↔ static** (not bright ↔ less bright) on af boundaries, and end with the **whole-wall alternation every af**, keeping one lit hex during static frames.
  - Use a strong perspective/off-angle camera (ours is flat).
  - Colours are close; the triangles and text should be nearly black (#1a0005).

### v1-S25–S27 · start 12.30s · duration 1.35s · raw config-text dump with red flashes
- **Shows:**
  - Full-frame close-up of dense, run-on code text: warm light grey (#c8bcb6) on black, in a condensed serif monospace (Courier-like, narrow).
  - About 14–16 lines per screen height, with lines cropped at both edges.
  - The content is game-like key=value strings with no spaces, for example "LeftGauge=…", "RightToyBox=…", "midfriction=5", "pupprob=6", "WindStart=200", "[LEVELK039XX9]", "gkc\ktn_low.mid". f738 and f740–f785 are readable.
  - Interleaved full-frame flat **red** images (#ec181e).
- **Animation:** native 24 fps.
  - **Every af shows a different crop of the text.** Position jumps randomly (no consistent scroll; phase correlation finds no coherent motion), and scale varies a little (14–16 lines per screen).
  - Red full-frame flashes of **1 af** each at f753, f768, f780 and f788. Gaps between them are 6, 5 and 3 af.
  - A last 1-f red frame at f818 (S27) ends the shot.
  - The first 0.25 s has no red.
- **Our scene:** `dump` (closest; this would be a new variant).
- **Differences vs ours:**
  - Ours scrolls neat protein-alignment (green) or hex dump (red on dark) at 5–9 lines/s.
  - Add a variant: unformatted pale-grey serif mono key=value soup filling the frame, **jumping to a random crop every af**, with 1-af full-screen red #ec181e flashes at irregular 3–6 af intervals. This "data corruption" look is very different from a tidy scroll.

### v1-S28 · start 13.65s · duration 1.62s · network status 3-D view: fan layer ↔ label layer
- **Shows:** a 3-D perspective view looking across a hex-grid plane.
  - Plane: cyan/mint hex lines (#70e8d8; front lines thick, back lines thin and blue-grey).
  - A pale pink-white polyline (#f0c8d8) joins about 6 elevated nodes along the top, with orange numbers ("62", "73", "74", "63", "084"…).
  - Cel A: dense **pale-yellow fan lines** (#e8e0a0) radiating from each elevated node down to many grid points, plus small orange/red node numbers and red tags (#e02050).
  - Cel B: no fan lines. Instead:
    - orange node ellipses with numbers;
    - orange outlined label boxes on the left: "NETWORK STATUS ANALYSIS" and "…nd EXTERNAL NETWORK : RIGHT", with sub-lines "FROM NERV COMMAND CONTROL" and "TOKYO-3 CENTRAL …" (partly illegible);
    - a right-hand column of two-line orange boxes (second lines look like "DISCONNECTED" / "SUSPENDED", low-res);
    - a red "BREAK" tag appears late (f914).
- **Animation:** native 24 fps.
  - **A and B alternate every af** (A 3 f, B 2 f): a 12 Hz full cycle, constant for the whole shot.
  - The fan cel is redrawn every 2–3 flashes (every 4–6 af) with **progressively fewer fan lines**: dense at the start, about a third at the end, links being cut.
  - The label cel is redrawn every 3–4 flashes.
  - Slow camera drift: about 1.5% of the width per second.
- **Our scene:** `net3d`.
- **Differences vs ours:**
  - Ours draws fans, labels and grid together and **grows** fans over time, with an occasional DISCONNECTED box at 0.6 s per state.
  - Split into two cels:
    - A: grid + polyline + fans + small numbers;
    - B: grid + polyline + node ellipses + label boxes + right-hand box column.
  - Alternate A/B every af, and **remove** fan lines over time instead of adding them.
  - Camera: lower, closer, wider plane (grid fills the bottom 70%, hexes much larger in front), with about 6 elevated nodes in a ring.
  - Add the right-hand stacked box column and red tags.

### v1-S29 · start 15.27s · duration 1.77s · MAGI network map: intrusion lines ↔ COLLAPSING
- **Shows:** flat schematic, full frame.
  - Thick barrier walls with a vertical gradient: green (#60d040) at the top → yellow (#d0c030) → orange (#e07020) → red (#d02010) at the bottom. They form:
    - green V's at the top corners;
    - a central top box bounded by vertical green bars (x ≈ 37% and 63%) down to y ≈ 45%;
    - diagonal yellow→red walls splaying down to the bottom corners;
    - an inner house-shaped enclosure.
  - Five remote MAGI copies as red (#d02818) T/L-shaped blocks of three black cells numbered 1/2/3 in orange (#ffa030), with dark-red "MAGI 0x" inside:
    - "MATSUSHIRO" (MAGI 02, top centre);
    - "CHINA / BEIJING" (06, rotated);
    - "GERMANY / BERLIN" (03, rotated);
    - "U.S.A / MASSACHUSETTS" (04);
    - "GERMANY / HAMBURG" (05).
  - Orange outlined labels: "SUPPORT LINE" (×2), "1st. DEFENSE LINE", "MAIN BARRIER" (larger), "2nd. DEFENSE LINE", "3rd. DEFENSE LINE" (diagonal, ×2), "TOKYO-3", "FINAL DEFENSE ZONE" (×2), "LEFT FLANK", "RIGHT FLANK".
  - Centre bottom: pale cyan/white (#c8fff0) MAGI 01 block with black cells "2" (top), "3", "1" and teal "MAGI 01".
- **Animation:** native 24 fps; strict two-cel alternation **every af** (12 Hz full cycle) for the whole shot.
  - Cel A (3 f): bright blue intrusion lines (#4a60ff, some lighter #a0b8ff, 1 px). Each starts at a small blue dot on a remote MAGI cell and fans out as straight lines across the zone between that site and the barrier walls, clipped by the walls. There is a **new random set every A frame** (about 16% of pixels differ between consecutive A frames).
  - Cel B (2 f): no blue lines; instead two "COLLAPSING" tags (red #ff3040 text, red outline, dark-red fill) at about (27%, 58%) and (73%, 58%).
  - Slow camera drift upward of about 3% of the height per second.
- **Our scene:** `netmap`.
- **Differences vs ours:**
  - Ours shows lines accumulating over time, each randomly hidden 42% of the time at 20 Hz, and COLLAPSING blinking at 0.56 s per state after 5 s.
  - Make it a strict A/B alternation every af: all lines on A (fresh random set each time), none on B. COLLAPSING only on B, from the start.
  - Add the missing labels "3rd. DEFENSE LINE" (diagonal) and "FINAL DEFENSE ZONE" (×2).
  - Put "MAGI 0x" inside each red block, and colour "MAGI 01" teal.
  - Use a flat front-on camera; the reference has no bezel.
  - Clip the blue lines at the barrier walls.

### v1-S30 · start 17.03s · duration 1.93s · MAGI-01 hex under a "666" flood
- **Shows:**
  - Black background with a honeycomb lattice drawn in **double thin lines** (green #70d890 and yellow-orange #e0b040), plus fainter red diagonal lines behind. Hexes are about 30% of the height tall.
  - Rows of wide, vertically squashed, **outlined "666"** glyphs: each "6" about 2× wider than tall, with ghost/double offsets. Colours are mint #80e0a0, yellow #f0d070, orange #f0a030 and red #e03020, layered at different sizes.
  - Centre: a red-orange hexagon (#c84020, semi-transparent) with label boxes "MELCHIOR-1" (top), "BALTHASAR-2" (left), "CASPER-3" (bottom), and "MAGI-01" big with "(ORIGINAL)" under it.
- **Animation:** 30 images/s (≈1.25×).
  - **The centre hex two-cel flashes every image (≈1 af).** It alternates between bright (labels white-on-red, hex lighter) and dark (label boxes dark, "MAGI-01" in black on orange).
  - Some 666 rows scroll **left at ≈10% of the width per second**; others are nearly still (0–1 px per image).
  - Over the 1.9 s the 666 rows **multiply and overlay the MAGI hex**. By the end the hex is barely visible under the 666 text (compare f1024 and f1136).
- **Our scene:** `magihex`.
- **Differences vs ours:**
  - Ours draws the MAGI hex *on top* of the rows, always clean and static. Draw it *under* the 666 rows, flash it bright/dark every af, and add a density ramp so new 666 rows appear over time until the hex is buried.
  - Scroll speed and direction: mostly leftward, around 10% of the width per second, with some rows static. Ours scrolls 2.5–7.5% of the width per second in random directions.
  - Use double-line hex edges, and add ghosted double offsets on the 666 glyphs.
  - Show the full-frame flat view.

### v1-S31 · start 18.97s · duration 2.33s · PROTECT 666: Type-B defense screen
- **Shows:**
  - Corner boxes: dark fill, orange outline (#f08020), orange text, with small vertical orange pills on both sides of each box:
    - top-left: "DANANG(?) TYPE-B DEFENSE SCREEN" / "on MAGI-01 ORIGINAL";
    - top-right: "TIME REMAINING TO COLLAPSE" / "223,231 sec." (large);
    - bottom-left: "PROTECT NO. 666" (large) / "on MAGI-01 ORIGINAL";
    - bottom-right: "TIME SINCE SCREEN RAISED" / "000,007 sec." (large).
  - Centre: concentric rings with a vertical colour gradient (yellow-green at the top → red at the bottom, red glow at the bottom), cut by cardinal ⊃⊂ connectors (left, right, top, bottom).
  - Outer zone: arcs made of fat mint-green "666" glyphs (#60e0a0) filling the whole background to the frame edges.
  - Orange-red outlined trefoil of three parallelogram arms around a "MAGI 01" hub. The hub area is labelled "MELCHIOR-1"; one arm reads "CELEBRUM / CELEBELLUM / CALLOSUM / OBLONGATE", and the other arms carry the same four lines rotated.
- **Animation:** ≈1.25×, holds of 2 f, with a regular **≈1 s cycle at true speed** (49 f in the video):
  - **Hold**, ≈0.37 s video: everything static. Nothing rotates.
  - **Double wipe**, ≈0.42 s video, about 12 images:
    - starting at the left (180°), the green 666 arcs go dark sector by sector in **two dark wedges moving in opposite directions**, one through the bottom and one through the top;
    - each wedge spans about 45–90° and advances about 45° every image (2 f);
    - the wedges meet at the right (0°) and the ring relights.
    - Sweeps at f1146–1170, f1193–1219 and f1240–1268.
  - **Counter tick** right after each sweep (f1173, f1222, f1271):
    - the last two digits of both counters blank for 1 image ("223,2__", "000,0__");
    - the new value appears on the next image;
    - TIME REMAINING decrements by 1 (223,231 → 230 → 229 → 228) and TIME SINCE increments by 1 (007 → 008 → 009 → 010), i.e. **once per second** at true speed.
- **Our scene:** `protect`.
- **Differences vs ours:**
  - Ours rotates ten dashed rings at random speeds, orbits digits, decrements the remaining time by 0.731/s with decimals, and shows the elapsed time to the millisecond. The reference has **no rotation**. All motion is the 1-per-second double-wipe and the integer counters.
  - Replace the counters with integers in "000,000 sec." format, with "sec." suffix and 2-digit blank before each tick.
  - Add the outer field of green "666" arcs; this is the dominant texture, while ours is mostly black.
  - Inner rings should be a static, solid gradient yellow → red.
  - Title: "TYPE-B DEFENSE SCREEN" gains the "DANANG"-like prefix.
  - Add orange side-pills on the boxes.
  - The trefoil is a good match.

### v1-S32 · start 21.30s · duration 1.37s · A.T. FIELD PROJECT: LOST flashing
- **Shows:**
  - Extreme close-up of a screen tilted about 12° counter-clockwise (rising to the right), with no bezel visible.
  - Header "A.T.FIELD PROJE…" (cropped) in heavy condensed sans, orange-yellow #fcc957 with glow.
  - Rounded outlined boxes: "17th / ANGEL", "PILOT: none / EVA-02", "PILOT: S.IKARI / EVA-01".
  - Left: a column of binary digits (orange #da8a46, darkening down to #7e2b0a) bounded by a thick yellow diagonal bar. Right: another thick yellow bar with binary beyond.
  - "LOST" in huge heavy sans, crimson-pink #cf0038, filling the lower 60% of the frame from just right of the left bar to the right edge.
- **Animation:** native 24 fps. **LOST is on 1 af, off 1 af** (off 3 f, on 2 f) for the entire shot, from the very first frame: a 12 Hz full cycle. Nothing else moves; the camera is locked.
- **Our scene:** `atproject`.
- **Differences vs ours:**
  - Ours waits 3–4.5 s, then blinks LOST at 0.625 s per state for 3 s, then holds it steady. The reference flashes on/off **every af** and never settles. Use `flip(lt,24)`, from the start or after a short beat.
  - Colours: text more yellow (#fcc957 vs our #ffa61a); LOST deeper crimson-pink (#cf0038 vs #ff2a5a).
  - Use "17th ANGEL" as a candidate (ours randomises 12–17).
  - Drop the cyan bezel for this framing, crop the header off the top edge, and make the yellow side bars thicker and diagonal (from the tilt).

---

## Most important changes, by impact

1. **Make two-cel flashing run at anime-frame speed.** Almost every flashing element in these shots changes every 1/24 s (12 Hz full cycle). Ours flips every 0.5–0.9 s. Retime with `flip(lt,24)` (and the 8- and 12-af loops given above):
   - `danger` DANGER/ALERT dropouts and ERROR full-screen red/black;
   - `warnbig` noise;
   - `atproject` LOST;
   - `netmap` lines ↔ COLLAPSING;
   - `net3d` fans ↔ labels;
   - `magihex` hex label flash;
   - `hexemerg` lit ↔ static.
2. **Structure flashing screens as two alternating layers (A/B cels), not one layer blinking on a static base.** Each layer is complete on its own frame:
   - `netmap`: blue lines on A, COLLAPSING on B;
   - `net3d`: fan lines on A, labels and ellipses on B;
   - `warnbig`: clean on A, noise on B (with a pool of 4 cached noise cels);
   - `danger`/ERROR: whole screen red, then black.
3. **Give each screen a one-way "event" arc instead of steady-state ambience:**
   - `fieldlines`: morph horizontal → vertical with a colour sweep and numbers counting down to zero;
   - `brain`: flat-line, then bars turn red;
   - `net3d`: fan links disappear;
   - `magihex`: 666 floods over the MAGI hex;
   - `hexemerg`: hexes pop in, then the whole wall strobes;
   - the new circuit-tag screen: tags break one by one.
4. **`protect`:** stop all rotation. Add the outer green 666 arc field, the 1-per-second double-wipe, and integer "sec." counters that blank 2 digits and then tick.
5. **`sysboot`:** replace typing with a constant upward page pan (≈2.2% of the screen height per af, edge-to-edge text, chunky bitmap font), and add the Jet Alone reboot text variant.
6. **New screens/variants, all cheap to build:**
   - `dump` "corrupted text": random crop every af plus 1-af red full-frame flashes;
   - orange circuit board with breaking numbered tags (S10);
   - double-exposed die texture scrolling left and down at 18% of the screen per af (S22);
   - UN blue "TOP SECRET / EYES ONLY" cover (S09).
7. **Camera/framing:** these references are full-bleed close-ups with no monitor bezel. Use flat front-on views for `danger`, `netmap`, `magihex`, `protect`, `brain` and `fieldlines`. Use a tilt rising to the right for `warnbig` and `atproject`, and steep perspective for `hexemerg`. Reserve bezel shots for variety only.
8. **Colour/typography fixes:**
   - `danger`: darker crimson field #9a0014, low-contrast 危険 #5a0009, thin extended ERROR font;
   - `warnbig`: angular stencil WARNING, noise kept off the plate;
   - `atproject`: yellower text, crimson LOST;
   - `brain`: duller, narrower bars.
