# Scenes

Every full-screen scene, its file, its mood (which music track it brings up, see `docs/AUDIO.md`) and its era weights (how often random mode picks it in each era). The last column lists the reference shots it follows. They are catalogued frame by frame in `docs/video/`: search those files for the shot id, e.g. `v4-S10`.

- `dash` is the monitor wall: a BSP layout of the 45 widgets in `src/dash/widgets/`. The widgets `slant` (slot board), `life` and `pump` follow v4 shots too.
- Keys 1–9 call `alert`, `magi`, `title`, `seele`, `battery`, `activate`, `angel`, `yashima` and `tree`; key 0 calls the monitor wall.

| id | name in the picker | mood | era weights | reference shots |
|---|---|---|---|---|
| `dash` | Monitors (wall of widgets) | by alert level | — | v4-S03–S04, v4-S11c, v4-S18a |
| `alert` | Alert | battle | `{tv:3,eoe:2,rb:2}` | v3-S05, v3-S06, v4-S18b |
| `danger` | Danger / Refused / Emergency | battle | `{tv:2.6,eoe:2,rb:1}` | v1-S14, v1-S15, v3-S06, v3-S11b, v3-S12, v4-S02b, v4-S27c, v4-S38b |
| `magi` | MAGI vote | plan | `{tv:2.4,eoe:2.5,rb:1.5}` | v2-S04, v4-S32–S33, v4-S35–S36 (+ S34 tail) |
| `title` | Title card | silent | `{tv:2.5,eoe:1.5,rb:1}` | — |
| `seele` | SEELE | organ | `{tv:1,eoe:3,rb:2}` | — |
| `battery` | Battery limit | tension | `{tv:3,eoe:2,rb:1}` | v3-S10 |
| `activate` | Activation | plan | `{tv:2.5,eoe:1,rb:2}` | — |
| `angel` | Angel detected | battle | `{tv:1.5,eoe:0.6,rb:3}` | v1-S64a |
| `yashima` | Yashima | plan | `{tv:1,eoe:0,rb:3}` | — |
| `tree` | Instrumentality | choir | `{tv:0.3,eoe:3,rb:1}` | — |
| `pattern` | Blood pattern | plan | `{tv:2.5,eoe:1,rb:1.5}` | v3-S03 |
| `bloodtype` | Blood type: Blue | battle | `{tv:2,eoe:1.2,rb:1.6}` | v4-S52 |
| `protect` | Type-B defense | plan | `{tv:0.8,eoe:3,rb:0.7}` | v1-S31, v2-S18, v3-S22, v4-S48 |
| `lost` | Signal lost | battle | `{tv:2,eoe:2,rb:1}` | v1-S33b, v4-S31c, v4-S38a |
| `psycho` | Psychograph | plan | `{tv:2.6,eoe:2,rb:1}` | v2-S05–S06, v2-S17, v4-S40b, v4-S53–S54 |
| `hexpen` | A.T. Field penetration | battle | `{tv:2,eoe:1.6,rb:1.4}` | v2-S14–S15, v2-S16, v4-S41 |
| `syncbars` | Sync columns | plan | `{tv:2.2,eoe:1.3,rb:1.5}` | v2-S10–S13, v4-S09b, v4-S10, v4-S11a, v4-S11e–S12, v4-S13–S14, v4-S31a |
| `brain` | Brainwave | plan | `{tv:2,eoe:1.6,rb:1}` | v1-S11, v2-S08, v3-S08, v4-S05, v4-S17b–S18, v4-S40a, v4-S40c |
| `fieldlines` | Field lines | plan | `{tv:1.8,eoe:1.2,rb:1.6}` | v1-S12, v2-S09, v3-S09, v4-S06a |
| `solenoid` | Solenoid graph | plan | `{tv:1.8,eoe:1.5,rb:1.1}` | v4-S55 |
| `energy` | Energy observation | tension | `{tv:2,eoe:1.4,rb:1.3}` | v4-S49–S50 |
| `fuel` | Fuel bundle | tension | `{tv:1.8,eoe:1.1,rb:1}` | v4-S21–S22, v4-S28 |
| `sysboot` | System boot | plan | `{tv:1.6,eoe:1.2,rb:1}` | v1-S16–S21, v1-S46b, v3-S13–S20, v4-S20a, v4-S23b–S26 |
| `intruder` | Intruder alert | battle | `{tv:2,eoe:2.6,rb:1}` | v4-S34a |
| `topo` | Tokyo-3 map | plan | `{tv:1.6,eoe:1.3,rb:1.3}` | v1-S33c |
| `word` | Password / Delete / Top secret / 601 | tension | `{tv:2,eoe:2,rb:1}` | v1-S09, v1-S33b, v1-S46c, v1-S64a, v3-S04, v4-S20b, v4-S27b, v3-S01 |
| `deleted` | Deleted records | tension | `{tv:2,eoe:2,rb:0.8}` | v2-S03, v3-S07 |
| `atstatus` | A.T. Field status | plan | `{tv:1.8,eoe:1,rb:1.3}` | v2-S01a |
| `coolant` | Coolant cycle | tension | `{tv:1.5,eoe:1,rb:0.8}` | v4-S23a, v4-S30 |
| `hexemerg` | Emergency hex wall | battle | `{tv:2.4,eoe:2.2,rb:1}` | v1-S23–S24, v3-S02, v3-S23–S24 |
| `schematic` | EVA schematic | plan | `{tv:2,eoe:1,rb:1.2}` | v1-S42, v4-S01 |
| `neuron` | Synapse map | plan | `{tv:1.8,eoe:1.6,rb:1}` | v1-S64b, v2-S01b, v4-S09a, v4-S11b, v4-S11d |
| `harmonics` | Harmonics | plan | `{tv:1.8,eoe:1.2,rb:1.4}` | v1-S43, v4-S02a, v4-S08, v4-S37 |
| `essence` | Psychic essence signal | tension | `{tv:1.8,eoe:2,rb:0.8}` | v2-S02 |
| `multinom` | Multinominal analysis | plan | `{tv:1.8,eoe:1.4,rb:1}` | v2-S07 |
| `warnbig` | Warning / damage control | battle | `{tv:1.8,eoe:2.2,rb:0.8}` | v1-S13, v3-S11a, v4-S17a |
| `dump` | Memory dump | plan | `{tv:1.6,eoe:1.2,rb:1.4}` | v1-S25–S27, v1-S46a, v3-S25–S26 |
| `trace` | Intruder trace path | battle | `{tv:1.8,eoe:2,rb:1}` | v1-S10, v3-S21, v4-S27a, v4-S34b |
| `netmap` | MAGI network | battle | `{tv:2,eoe:1.8,rb:1.2}` | v1-S29, v3-S28, v4-S44–S45 |
| `magihex` | Protect 666 lattice | tension | `{tv:1.6,eoe:2.4,rb:1}` | v1-S30, v3-S29, v4-S46–S47 |
| `atproject` | A.T. Field project | battle | `{tv:2,eoe:1.6,rb:1}` | v1-S32 |
| `terrain` | Terrain contours | plan | `{tv:1.6,eoe:1.2,rb:1.4}` | v1-S34–S41 |
| `logic` | LOGICsys | tension | `{tv:1.6,eoe:2,rb:1}` | v4-S34c |
| `genetic` | Genetic pattern | plan | `{tv:1.6,eoe:1.2,rb:1.5}` | v4-S51 |
| `mentox` | Mental toxicity | tension | `{tv:1.8,eoe:1.6,rb:0.8}` | v4-S31b, v4-S39 |
| `net3d` | Network status | tension | `{tv:1.4,eoe:1.2,rb:1.8}` | v1-S28, v3-S27, v4-S42–S43 |
| `bodymesh` | Wireframe body | plan | `{tv:1.6,eoe:1.4,rb:1.2}` | v1-S47 |
| `reserve` | Reserve energy (SEG) | tension | `{tv:1.6,eoe:1.3,rb:0.8}` | v1-S33a |
| `levelwall` | Level wall | tension | `{tv:1.5,eoe:1.1,rb:1}` | v1-S45, v4-S06b–S07 |
| `torus` | Inner torus (5th Angel) | battle | `{tv:1.6,eoe:1.2,rb:1}` | v4-S15–S16, v4-S19 |
| `capture` | Capture target | battle | `{tv:1.4,eoe:0.8,rb:1}` | v4-S29 |
| `decon` | Decontamination | plan | `{tv:1.4,eoe:1.4,rb:0.8}` | v4-S31d |
| `slots` | Circuit disconnect | tension | `{tv:1.6,eoe:1.4,rb:0.5}` | v1-S10, v3-S07, v4-S03–S04, v4-S11c |
| `die` | Circuit die (interstitial) | tension | `{tv:0.7,eoe:0.6,rb:0.4}` | v1-S22, v1-S48–S63, v3-S21 |
| `overlay` | EVA plate overlay | plan | `{tv:1.4,eoe:1,rb:0.6}` | v1-S44 |

## Variants, arcs and decisions

Several scenes pick a variant per showing. Pin one with `?v=` (or `tools/shoot.mjs --v`) where noted.

### Flashing words and warnings
- **danger** (`?v=danger|error|emerg|refused`):
  - DANGER stays on, with single-anime-frame dropouts on an 8-frame loop.
  - ERROR swaps the whole screen red ↔ black every anime frame, in a thin extended face, ending on an inverse frame.
  - EMERGENCY has static hazard bands on an asymmetric 0.5 s envelope and a ticker at 0.41 W/s.
  - REFUSED is a pulse card.
- **alert** (`?v=<ALERTS word>`): the chevron entries are the red card with static V/Λ bands, cycling CAUTION bar → word → stepped fade.
- **warnbig**:
  - A stencil WARNING, rotated 11–15° and drawn in-scene (`cam: null`).
  - The reference's 12-frame loop alternates a clean cel with 4 cached noise cels.
- **lost**: a VANISHED list strobing with black while rising at 21 % H/s, then the LOST pulse card.
- **atproject**: an extreme close-up with LOST flashing every other anime frame from the start.
- **word** (`?v=password|delete|topsecret|count|vanished|cover`):
  - `cover` is a blue classified cover with an **invented** seal (not the UN emblem), followed by the 極秘 stamp.
  - `count` is the "601" strobe.
  - `delete` is field-exact strobe bursts.

### MAGI and network
- **magi** (`?v=vote|hack|code`):
  - `vote`: asymmetric blinks (4/2, 審議中 9/3).
  - `hack`: the ep-13 intrusion timeline with a blocky blue dissolve.
  - `code`: CODE:132, a fresh random set of lit panels every anime frame.
- **netmap / net3d / magihex**: strict two-cel swaps every anime frame. Over the scene, the netmap web thickens, net3d's links are cut, and the "666" rows bury the MAGI badge.
- **protect**: nothing rotates. A 1 s cycle of hold → dark ripple → counters tick (`000,000 sec.`).
- **intruder**: a stepped magenta spear probing forward.
- **logic**: green → red state machine, ending in the MAIN close-up.

### Graphs
- **brain**: four looks (calm, active, dark red, dying). Traces always scroll down.
- **fieldlines**: a one-way relaxation with a colour sweep; readouts loop 5 values per anime frame and shrink to zero.
- **harmonics**: the bundle never travels; three colour copies converge, then snap to pale pink. Rei variant in 35 % of showings.
- **psycho**:
  - A fresh complete scribble on every flash (the owner's request), in the reference's B C D E F E F G order.
  - Asuka variant in two phases.
- **essence, multinom, genetic, solenoid**: retimed to the anime-frame grid. See the file headers.

### Bars and levels
- **syncbars**:
  - The red → mint conversion sweep at ≈10 bars/s.
  - Then the BORDER-LINE jitter, the breakthrough with the plate inverting to cream, and a 1.1 s block erase. The shots are hard cuts.
  - The v2 SYNC variant in 35 % of showings.
- **fuel**: pointy-top bundle; ragged red rise in hard row steps, then a clean top-down green refill.
- **battery**: the owner-approved internal-battery timer with its `low` camera, plus an EXTERNAL → INTERNAL switch-over intro.
- **reserve**: the SEG staircase, with SEG.1 and LIFE SUPPORT flashing at 12 Hz and escalating.
- **levelwall**: a perspective mint slab run whose lit count jumps every field or every 1–2 anime frames.
- **coolant**:
  - Draws its own −25° perspective.
  - FULL / STOP state machine.
  - Pump-chart opener in 40 % of showings.
- **mentox**: the crimson count alternates base ↔ spike every anime frame. The three-subject panel opener appears in 45 % of showings.

### Text, maps, anatomy
- **sysboot**:
  - An already-printed page panning up; no typing.
  - Three text sets: green JA reboot, red JA boot, MAGI.
- **dump**:
  - `soup` (60 %): a key=value crop jumping every anime frame, with 1-frame red flashes.
  - `protein` (40 %): blocks flashed in, field-exact.
- **topo**: filled red relief with a lake and the octagonal Tokyo-3, panning down at 0.65 H/s. This is screen content scrolling, not the camera.
- **terrain**: static → top-down roll-in → triple needle that pops in one field.
- **schematic**: starts empty, then rows print in bursts to 21 by 1.4 s; about 21 static joint markers.
- **neuron**:
  - The lists counter-scroll.
  - Two EVA-00 profiles.
  - Alarm state in 75 % of showings: the lists red out, then the middle block strobes at 12 Hz.
- **bodymesh**: a meshed body; framings joined by a 0.37 s right-to-left hard wipe.
- **deleted**:
  - `records`: in-scene bezel; DELETED wipes on twos.
  - `board`: slots breaking.

### Hex, Angel, new screens
- **hexemerg**: a steep perspective wall built in, cell by cell, then whole-wall strobing. A flat variant in 28 % of showings.
- **hexpen**: erosion; then a replay; then PENETRATING. PENETRATING-only variant in 35 % of showings.
- **atstatus**: two stills swap; dashed ripples grow.
- **angel**: retimed; adds an "Nth ANGEL: A.T.Field; extended" callout and the 601 strobe.
- **torus**: ring fills in 10 hard colour steps at the measured gaps.
- **capture**: maroon → green lock-on, with asymmetric blinks.
- **decon**:
  - Phases step exactly every 0.5 s.
  - The reference's slow camera tilt is replaced by hard reframes, because the camera never moves during a shot.
- **slots**: the orange slot board, breaking in accelerating bursts. Its drawing is shared with the `slant` widget (`slotBoard()` in `dash/widgets/slant.js`).
- **die**: a 2.6 s interstitial, in three variants: double-scrolling orange die, boiling orange layers, green collage with white flashes.
- **overlay**: an EVA bust under red and cyan plate layers, in a 3-phase 10.7 Hz cycle; the layers step apart.

### Not in the reference videos
`title`, `seele`, `activate`, `yashima`, `tree` and the hex-wall entries of `alert` follow the reference stills (`NERV\screenshots`) and the series in general. They were retimed to the anime-frame grid where they flash.

## Brightness
The CRT glow brightens large flat areas about 1.5–1.8×. Several scenes therefore fill big areas at about 55–70 % of the colour sampled from the footage, so that the rendered result matches. Thin lines and text use the sampled colours.
