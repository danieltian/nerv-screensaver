# Scenes

Every full-screen scene, its file, its mood (the music's level under it, and until 2026-12-12 which music track it brought up, see `docs/AUDIO.md`) and its era weights (how often random mode picked it in each era, until 2026-12-11: random play is now uniform over the scene list, so they no longer change anything). The last column lists the reference shots it follows. They are catalogued frame by frame in `docs/video/`: search those files for the shot id, e.g. `v4-S10`.

- `dash` is the monitor wall: a BSP layout of the 45 widgets in `src/dash/widgets/`. The widgets `slant` (slot board), `life` and `pump` follow v4 shots too; `slant` and `life` share their drawing with the `slots` and `life` scenes.
- Every scene is shot straight on since 2026-12-12 (the scenes' off-angle camera was removed); the free cam still turns them. Scenes marked "— (original)" were the first to lose it (2026-12-11).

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
| `magihex` | Protect 696 lattice | tension | `{tv:1.6,eoe:2.4,rb:1}` | v1-S30, v3-S29, v4-S46–S47 |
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
| `life` | LIFE bars (safety line) | tension | `{tv:1.6,eoe:1.2,rb:0.6}` | v4-S18a |
| `plugdepth` | Entry plug gauges | tension | `{tv:1.4,eoe:1.2,rb:1}` | — (original) |
| `restraint` | Restraint release | tension | `{tv:1.4,eoe:1,rb:1.2}` | — (original) |
| `orbit` | Orbital tracking | plan | `{tv:1.2,eoe:1,rb:1.4}` | — (original) |
| `blast` | Blast radius | battle | `{tv:1.2,eoe:1.4,rb:1}` | — (original) |
| `geofront` | Base cross-section | plan | `{tv:1.3,eoe:1.2,rb:1.1}` | — (original) |
| `selfdestruct` | Self-destruct | battle | `{tv:1,eoe:1.8,rb:0.8}` | — (original) |
| `seismic` | Seismic array | tension | `{tv:1.3,eoe:1.1,rb:1}` | — (original) |
| `catapult` | Launch route | plan | `{tv:1.4,eoe:1,rb:1.2}` | — (original) |
| `radar` | Search radar | battle | `{tv:1.3,eoe:1.2,rb:1.1}` | — (original) |
| `sonar` | Lake sonar | plan | `{tv:1.2,eoe:1.1,rb:1.2}` | — (original) |
| `shelters` | Evacuation shelters | tension | `{tv:1.3,eoe:1.4,rb:0.9}` | — (original) |
| `recon` | Satellite recon | plan | `{tv:1.1,eoe:1,rb:1.4}` | — (original) |
| `thermal` | Thermal imaging | plan | `{tv:1.2,eoe:1,rb:1.3}` | — (original) |
| `bulkhead` | Bulkhead control | battle | `{tv:1.2,eoe:1.5,rb:1}` | — (original) |
| `turrets` | Weapon systems | battle | `{tv:1.3,eoe:1.3,rb:1.1}` | — (original) |
| `lissajous` | Sync oscilloscope | plan | `{tv:1.3,eoe:1.1,rb:1.2}` | — (original) |
| `cityshift` | City retraction | tension | `{tv:1.3,eoe:1.1,rb:1.2}` | — (original) |
| `weather` | Atmospheric data | plan | `{tv:1.1,eoe:0.9,rb:1.2}` | — (original) |
| `comms` | Communications | tension | `{tv:1.2,eoe:1.4,rb:1}` | — (original) |
| `cardio` | Pilot vital signs | tension | `{tv:1.2,eoe:1.1,rb:1.1}` | — (original) |
| `horizon` | Flight attitude | plan | `{tv:1.1,eoe:1,rb:1.3}` | — (original) |
| `bakelite` | Containment injection | plan | `{tv:1.2,eoe:1,rb:1}` | — (original) |
| `cable` | Umbilical cable | battle | `{tv:1.4,eoe:1.1,rb:1.2}` | — (original) |
| `cipher` | Decryption | tension | `{tv:1.1,eoe:1.4,rb:1.1}` | — (original) |
| `freight` | Freight elevators | plan | `{tv:1.2,eoe:1,rb:1.1}` | — (original) |
| `teletype` | Teleprinter | plan | `{tv:1.3,eoe:1,rb:0.9}` | — (original) |
| `jamming` | Electronic warfare | tension | `{tv:1.2,eoe:1.1,rb:1.2}` | — (original) |
| `satlink` | Satellite uplink | plan | `{tv:1.1,eoe:1,rb:1.3}` | — (original) |
| `traffic` | Traffic control | plan | `{tv:1.2,eoe:1.1,rb:1}` | — (original) |
| `grid` | Power grid | tension | `{tv:1.3,eoe:1.1,rb:1.1}` | — (original) |
| `perimeter` | Perimeter sensors | tension | `{tv:1.2,eoe:1.2,rb:1}` | — (original) |
| `spectrum` | Spectral analysis | plan | `{tv:1.1,eoe:1,rb:1.3}` | — (original) |
| `chrono` | Clock synchronization | plan | `{tv:1.1,eoe:1.1,rb:1.1}` | — (original) |
| `airlock` | Airlock cycle | plan | `{tv:1.2,eoe:1,rb:1}` | — (original) |
| `crane` | Gantry crane | plan | `{tv:1.2,eoe:1,rb:1.1}` | — (original) |
| `vault` | Vault locks | tension | `{tv:1.2,eoe:1.3,rb:1}` | — (original) |
| `radiation` | Radiation monitoring | tension | `{tv:1.3,eoe:1.3,rb:1}` | — (original) |
| `lifesupport` | Life support | plan | `{tv:1.2,eoe:1.1,rb:1.1}` | — (original) |
| `tapelib` | Tape library | plan | `{tv:1.3,eoe:1,rb:1}` | — (original) |
| `analyzer` | Logic analyzer | plan | `{tv:1.2,eoe:1,rb:1.2}` | — (original) |
| `access` | Access control | tension | `{tv:1.2,eoe:1.4,rb:1}` | — (original) |
| `firesupp` | Fire suppression | battle | `{tv:1.3,eoe:1.3,rb:1}` | — (original) |
| `selftest` | MAGI self-diagnostic | plan | `{tv:1.2,eoe:1.2,rb:1.2}` | — (original) |

## NERV versions (2026-12-12)

Every original scene (`plugdepth` and everything after it in the picker) also has a NERV version, `src/scenes/<id>.nerv.js`, redrawn in the 1995 monitors' language (DECISIONS.md §13, VISUALS.md → *The NERV versions*). Since 2026-12-15 either plays, at random, each time the scene starts (DECISIONS.md §17); `?ver=nerv` / `tools/shoot.mjs --ver nerv` capture the NERV version. Each keeps its original's timeline, variants (`?v=`) and sounds, and rolls the same random draws, so both versions show the same run. Stills are `videoframe_<n>.png` in the reference folder's `screenshots\`. The 25 marked in DECISIONS.md §15 were redesigned on 2026-12-15 after the owner's review. Sixteen of those were redrawn again the same day (§16): each now an instrument display the operators read, not a picture of the thing.

| id | device | stills | what it shows |
|---|---|---|---|
| `plugdepth` | the plug as a flat object (battery cel) on the LIFE axis | 7374, 57855 | a giant capsule sliding into a hazard-striped spine on twos, the LCL rising in it as one flat fill, a black 神経接続 / NERVE LINK band landing across it; pressure, O2 and temperature boxed in the corners |
| `restraint` | full-height colour bands | 104987 | a red band per lock group, its bolts black notches that close up as they let go, the band turning green; the released count giant in a black band; the whole field green with 拘束解除 / RELEASED at the end |
| `orbit` | wave weave | 3098, 4865 | the Earth's limb a giant flat arc, the fitted orbits a magenta weave sweeping the width and tightening in six steps onto a red impact slab, red at the fix; TIME TO IMPACT giant |
| `blast` | DANGER card | 8875 | a red field, the yield giant in black, a flat bull's-eye of damage discs cropped off one side stepping out, the revision in hard steps after one inverse cel; a 総員退避 / EVACUATE band |
| `geofront` | terrain contour lines + a signed ruler | 28217, 28400, 23195 | a full-frame section in line work: thin green strata, the 22 armour plates as orange lines numbered at the edge, rock draping over the arched cavern, the HQ pyramid hatched; a signed depth ruler (broken where the scale compresses), the route one bold line with boxed stops, the car a white tag stepping down on twos; the depth giant, the emergency stop a red slab, LOCK on green |
| `selfdestruct` | word card + MAGI slabs | 8875, 5747 | the MAGI vote as flat slabs, then a red card with the giant countdown; CANCELLED or NO SIGNAL |
| `seismic` | vertical signal traces | 5217 | one green trace per station, P and S ticks, a red time line, giant magnitude |
| `catapult` | the original's rail diagram, boxed labels | 17830 | the whole rail network in thin dim lines with circuit ticks, points as labelled diamonds, bays, exits and the level scale; the route lighting circuit by circuit in a brighter line as the points throw, fouling rails red, the car climbing on twos; giant speed and G, 発進 / LIFT-OFF |
| `radar` | the anime's scope (the 5th Angel frame) | 50300, 51226, 15515 | a square frame holding a fat ticked bearing ring and range arcs, in a still gradient field with + marks and a signed ruler; the search a ring segment stepping 10° on twos, contacts as + crosses with α / β / γ codes, the hostile a red 目標 plate with a bearing line, interceptors dashed to an IP box; a caption box, the escalation slab, TIME TO INTERCEPT giant, counts by type |
| `sonar` | contour lines with corner numbers | 9694, 10062, 10422 | the lake bed as contour and range lines with eight-digit corner numbers, each ping a straight line stepping up the chart, the fixes a fat track closing on the array; the depth giant, CLASSIFYING → CLASS UNKNOWN slab |
| `shelters` | PHASE columns | 102843, 96620 | the shelters as labelled plates in four columns, red with an occupancy stripe while open, a green gate slab sliding across to SEALED, a held gate amber with HOLD; the columns run into district boxes and one line into the status slab (避難完了 ALL SEALED); the sealed count giant |
| `recon` | topographic map | 27397 | red topo line work, hard zoom steps ×1–×64, ENHANCE, TARGET ACQUIRED |
| `thermal` | rainbow surface | 34356 | the heat field as flat posterised bands under green + crosses, the tracking box, OVER RANGE / SOURCE LOCKED |
| `bulkhead` | hazard bands | 3285 | a row of giant shutter doors dropping in held steps over the red breach, a jammed one half-down swapping red under 閉鎖不能; a green BREACH CONTAINED band |
| `turrets` | ANALYSIS PATTERN | 1166, 12250 | the target analysis window: an orange field, a stepped black ellipse with + crosshairs, the target a red boxed mark; each hit a white + with an orange A.T. field hex shard; the battery board down the side (rounds left, FIRING / RELOAD / OUT); ROUNDS FIRED giant; CEASE FIRE, or EFFECT: NONE / 効果なし across the ellipse |
| `lissajous` | wave weave | 3098 | one scope frame, the X-Y figure as a weave of its last drawings, giant ratio, SYNC LOCKED |
| `cityshift` | TOKYO-3 TOPOGRAPHICAL MAP | 26375, 877 | a plan of the city centre: six sectors with giant letters and nine labelled plates each, caldera contours at the corners, Lake Ashi hatched; each building UP → RELEASED (stripes) → SINKING (a depth bar) → STOWED (an X), a finished sector green, the jammed one red with FORCED; the stowed count giant |
| `weather` | contour lines with corner numbers | 9694, 10062 | isobars and level lines, eight-place corner numbers, giant AZ / EL |
| `comms` | MENTAL TOXICITY rows | 87242 | a full-width row per line, a giant number and a fat segmented level bar; a cut line red with a gap and 切断, re-lit yellow on its new trunk; the secure count giant |
| `cardio` | psychograph frame | 6492, 169946 | the line grid with crosses, one ECG trace, TACHYCARDIA boxes, sedative cells |
| `horizon` | psychographic display | 147840, 15169 | a flight profile: ten corridors bending in to a gate and the release run to the drop zone on the bottom scale; the flown track a white trace on twos jittering through a turbulence band, the transport a boxed + with its call sign and the unit hung under it; four hook plates, pitch, roll, altitude and speed as figures; the release countdown giant |
| `bakelite` | J.A. FUEL BUNDLE | 68039, 69981 | the cage's section as a hexagonal bundle of cells with its rings, spokes, grid and scales; eight labelled sections fill green from their bottom rows in held steps, then cure orange band by band; a leak blinks its band red; the fill % giant, four pump plates, SOLIDIFIED / 硬化完了 |
| `cable` | giant word card | 8875 | EXTERNAL flipping to INTERNAL, the cable as one thick line, the 5:00 countdown |
| `cipher` | flap-cell board, then system text | 66166, 10477, 70494 | the whole intercept, four lines of sixteen, as giant flap cells under one key search (the key bytes in hex cells, a trials counter, a key-space bar, a frequency strip, the status slab); each byte found locks its column in all four lines with one white cel; the retry turns the guesses red under KEY REJECTED; at DECRYPTED / 解読完了 the cells and the search fall away and the entire message is typed out big in green system type |
| `freight` | COOLANT CIRCULATION CYCLE | 83956, 84206 | the shafts as tall columns headed by giant numbers and a state cell, level lines across from SURFACE to CAGES; each car a labelled plate on its rope (number, ▲ / ▼, load), lit while it runs, green on arrival, its target bracketed; a brake trip turns its column red with STOP; the count at destination giant |
| `teletype` | orange data sheet | 7729, 8077 | one huge sheet of tractor-feed paper printing the report in big black type, the head a black slab, the paper feeding on twos; the job number giant |
| `jamming` | intruder bands | 104987 | the band as full-height colour bands, jammers red, boxed LINK labels, LINK LOST card |
| `satlink` | + grid, SAFETY LINE bars | 877, 57855, 60728 | an azimuth / elevation sky chart over the Hakone ridge mask; the two passes as named arcs, the dish a boxed + stepping in servo steps, green with LOCK, a search spiral when reacquiring; lock-chain bars against a SAFETY LINE; AZ / EL giant; 回線確立 / LINK ESTABLISHED |
| `traffic` | support-line bands (a traffic control board) | 17830, 108904 | the district's roads as fat road bands with dashed centre lines on black, the blocks plain and numbered; each stretch coloured by its flow (green, yellow, red), a signal box at each crossing; big triangles stepping along the three routes to the boxed exits; a jam a red stretch with a yellow detour; at closing hazard barriers drop across every road and the exits read CLOSED; the vehicles cleared giant |
| `grid` | support-line diagram (upright bus) | 17830 | supplies and feeders as thick lines, breakers as slabs, giant frequency |
| `perimeter` | giant boxed word + a column of labels | 153212, 14527 | one giant word (SECURE … BREACHED) and the zones as rows of beam bars |
| `spectrum` | sparse bars on an axis | 70494 | the spectrum as thin bars, picked lines boxed with their element, giant match % |
| `chrono` | red field with a giant time | 108904 | the master time giant on red, the stations locking in a black band |
| `airlock` | word card (DANGER) | 8875 | the step word giant in a black band, boxed Mincho above, the pressure below |
| `crane` | + grid floor, capture ellipse | 877, 81057, 81120 | the hall's plan: a + at every bay node, rulers, hatched equipment boxes, the route dashed; the bridge as two girders stepping on twos with the trolley, the load a boxed plate, its sway a white trace in a red limit ring; the set-down mark a framed ellipse turning green; the hoist height giant on a scale strip; HOLD; LOAD SET DOWN |
| `vault` | ringed dials, cut-tipped bars | 15515, 15995, 29739 | the door from the front: three lock dials turning in detents under each keyholder's code, twelve red bolts from the edges drawing back in held steps, the drawn count giant; unlocked, the board stays as it is (dials and codes green, the seal venting to 000 kPa, 12/12) under a green 解錠 / UNLOCKED slab, with no door opening; denied, an ACCESS DENIED / 認証拒否 slab in the same place and the bolts drive home |
| `radiation` | energy observation field | 165892 | the dose as a stepped green field, the excess barred orange, giant Mincho steps |
| `lifesupport` | stacked boxes + stepped line | 23228 | scrubber and fan boxes with lamps, CO2 as bars against a BORDER LINE |
| `tapelib` | START columns as tall slabs | 93823 | a wall of tall cartridge slabs, the accessor bar fetching one to a big drive slot on twos; RESTORING and the restored count giant |
| `analyzer` | psychograph frame, stepped traces | 169946, 169654 | the bus lines as stepped traces in the line grid, decode, a boxed glitch |
| `access` | MAGI board polygons | 5072, 119673 | the level's plan: rooms as dim polygons with their names, corridors to a B3 hub, every door a numbered gate bar; each badge read marks its own door (a green tick, a red ×n); the forced door blinks; the lockdown sweeps out as a ring, gates red, rooms filling red; gates locked giant; LEVEL SECURED or FALSE TRIGGER — RELEASED |
| `firesupp` | dot-noise field on a zone plan | 7983 | four zones with their names, detectors, dampers, the agent pipe and the cylinder plates; each zone's heat a field of granules, the fire zone filling and boiling; the seconds to release giant in a hazard-banded window over six sequence plates; at zero the zone floods white and the granules die out; MANUAL HOLD; FIRE EXTINGUISHED or DISCHARGE ABORTED |
| `selftest` | MAGI slabs + giant Mincho | 5747, 119694 | the three MAGI as flat slabs, giant 自己診断, the memory wall, the fault code |

## Variants, arcs and decisions

Several scenes pick a variant per showing. Pin one with `?v=` (or `tools/shoot.mjs --v`) where noted.

### Flashing words and warnings
- **danger** (`?v=danger|error|emerg|refused`; `?v=emerg-v3|emerg-v4` also pins the EMERGENCY timing):
  - DANGER stays on, with single-anime-frame dropouts on an 8-frame loop.
  - ERROR swaps the whole screen red ↔ black, in a thin extended face, ending on an inverse frame. The footage swaps every anime frame; ours holds each state 4 af (3 red flashes a second) at the owner's request (`errorStrobe()`, shared with `word`'s PASSWORD → ERROR).
  - EMERGENCY has static hazard bands and comes in two timings, picked at random:
    - v4-S02b: the bands on an asymmetric 0.5 s envelope (on, fade with [ ] brackets, off); the word ≈1.0 W long, scrolling at 0.41 W/s.
    - v3-S06: a video-rate loop of 4 frames at 30 fps (≈7.5 Hz): bright, bright, dim (≈55 %) with the bracket bars, black with only the bars; the word ≈1.06 W long with ≈0.4 W between repeats, scrolling at ≈1.6 W/s; both 非常事態 boxed.
  - REFUSED is a pulse card.
  - The scene returns `snd: v` (the variant name), which picks the variant's own sound cue.
- **alert** (`?v=<ALERTS word>`): the chevron entries are the red card with static V/Λ bands, cycling CAUTION bar → word → stepped fade.
- **warnbig**:
  - A stencil WARNING, rotated 11–15° and drawn in-scene.
  - The reference's 12-frame loop alternates a clean cel with 4 cached noise cels, at the footage's speed; the gold static is about half as dense and half as bright (owner).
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
- **netmap / net3d / magihex**: strict two-cel swaps every anime frame (netmap's two COLLAPSING tags excepted since 2026-12-15: on both cels, over the web, at the owner's request); net3d's one-cel elements (ray fans, node rings, status panels) at about half strength (owner); the yellow ray fans a little stronger since 2026-12-13 (.62 opacity, was .45: "a little more opaque"). Over the scene, the netmap web thickens, net3d's links are cut, and the "696" rows bury the MAGI badge (the footage reads 666; ours reads 696 at the owner's request).
- **protect**: nothing rotates. A 1 s cycle of hold → dark ripple → counters tick (`000,000 sec.`). It reads PROTECT NO. 696 (666 in the footage, changed at the owner's request); the mint field is groups of 6-9-6, turned upright in the lower half so none read 969.
- **intruder**: a stepped magenta spear probing forward, under the CRT flicker with its occasional tears (`crtFlicker`). As in v4-S34a it pulses (since 2026-12-13, owner: "supposed to pulse more"): a new size every 2–3 anime frames, 0.6–1.15× (each step a little on its own), swelling over the shot.
- **logic**: green → red state machine, ending in the MAIN close-up.

### Graphs
- **brain** (`?v=calm|active|red|dying`): four looks (calm, active, dark red, dying). Traces always scroll down; the dying look's held steps only shrink the signal (until 2026-12-13 they were still pictures, which read as "the lines not moving at all").
- **fieldlines**: a one-way relaxation with a colour sweep; readouts loop 5 values per anime frame and shrink to zero. The lines are evenly spaced contours that never cross or curl (owner, 2026-12-13: the start had "a bunch of curled circles" the footage doesn't): straight lines turned from horizontal to vertical, bent by twists that fade out (the hooks by the right gutter, the lower half's hill), then pinched to an X at zero at the centre gutter and collapsed onto it. Redrawn once per anime frame, as a cached path.
- **harmonics**: the bundle never travels; three colour copies converge, then snap to pale pink. Rei variant in 35 % of showings. Strands and ties are pre-rasterised masks, tinted and blitted per bundle (see DECISIONS §12, Frame rate).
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
  - Draws its own −25° perspective; the big digits and FULL/STOP follow it fully (tiled projective warp).
  - FULL / STOP state machine.
  - Pump-chart opener in 40 % of showings.
- **mentox**: the crimson count alternates base ↔ spike every anime frame. The three-subject panel opener appears in 45 % of showings.
- **life**: the LIFE board full frame. Four red bars of thin bricks creep up one brick at a time, each at its own irregular moments (0.2–1.7 s apart, the last step at 4–5.4 s); 0.25–0.4 s after the last one, with every bar over the SAFETY LINE, all four switch at once to mint with a big glow, heights unchanged, and hold 2 s. Longer cycles replay it with fresh climbs. The bars are filled at 72 % (red) and 62 % (mint) so they render near the footage's colours through the CRT glow.

### Text, maps, anatomy
- **sysboot**:
  - Prints live like a terminal: each line types out in a quick burst, Check rows hold before their OK, headers and reboots pause, and the page jumps up a whole line at each newline; an underscore cursor blinks while it waits. (The footage pans an already-printed page; changed at the owner's request.)
  - Three text sets: green JA reboot, red JA boot, MAGI.
- **dump** (`?v=soup|protein|hex`):
  - `soup` (48 %): a key=value crop jumping every anime frame, with single-field (1/60 s) red flashes 12, 10 and 8 af apart (the footage: whole anime frames 6, 5, 3 af apart).
  - `protein` (32 %): blocks flashed in, field-exact, then moving up a whole line at a time like a terminal, 6–13 lines a second.
  - `hex` (20 %): the red hex dump from the end of trace's montage, as page flips: runs of a new page every anime frame, then a page held 0.3–1.2 s, under the CRT flicker. No reference shot holds this screen; the timing borrows the soup's.
- **trace** (`?v=montage|path`):
  - `montage` (60 %): a different dense red board every anime frame for 1 s, ending on the legible red hex dump (1 af, still videoframe_72503: 8-digit addresses and two-digit bytes, 24 columns in 4:3, more on wider screens), noise (2 af) and one orange board (1 af); then INTRUDER TRACE PATH, with a shorter second burst later.
  - `path`: INTRUDER TRACE PATH alone: the maze jumps a quarter screen every anime frame under the orange overlay, which is on for 1 af and off for 1.
- **topo**: filled red relief with a lake and the octagonal Tokyo-3, panning down at 0.1 H/s (the footage's 0.65 H/s was too fast for the owner), with a quick CRT flicker on the map (a 0–6 % per-field shimmer, a 15 % one-field dip on 8 % of fields and a faint band rolling down every 1.9 s) and a soft phosphor glow (a blurred quarter-size copy added at 26 %). This is screen content scrolling, not the camera.
- **terrain**: static → the picture tuning in through thinning static, rolling and settling (not the footage's hard wipe) → triple needle that pops in one field.
- **schematic**: starts empty, then rows print in bursts to 21 by 1.4 s; about 21 static joint markers on the figures' joints. The figures are an original armoured giant (not the series' unit) in five views (front, front with core, three-quarter, back, side) as black negative space on the gradient plate, laid out after v1-S42 / v4-S01, under the CRT flicker.
- **neuron**:
  - The lists counter-scroll.
  - An original armoured giant (not the series' unit): a streaked helmet-and-shoulders profile on the left and the whole figure from a low three-quarter angle on the right, framed and coloured after the footage, under the CRT flicker.
  - Alarm state in 75 % of showings: the lists red out, then the middle block strobes at 12 Hz.
- **bodymesh** (`?v=head|hand`): a meshed human body 7.5 heads tall, lofted from smooth cross-section tubes with clean silhouettes and joint seams, pale ring markers (fingertips too); framings joined by a 0.37 s right-to-left hard wipe. The second close-up is the head (with the neck and a shoulder) or the reaching hand, picked at random (2026-12-13; it framed the crotch before).
- **deleted**:
  - `records`: in-scene bezel; DELETED wipes on twos.
  - `board`: slots breaking.

### Hex, Angel, new screens
- **hexemerg**: a steep perspective wall built in, cell by cell, then whole-wall strobing. Each hex outline goes through the wall's perspective, so the gaps are even. A flat variant in 28 % of showings.
- **hexpen**: erosion; then a replay; then PENETRATING. PENETRATING-only variant in 35 % of showings.
- **atstatus**: two stills swap; dashed ripples grow.
- **angel**: retimed; adds an "Nth ANGEL: A.T.Field; extended" callout and the 601 strobe.
- **torus**: ring fills in 10 hard colour steps, 1.5× the measured gaps, while its marks turn; the finished ring holds 6 s before the repeat.
- **capture**: maroon → green lock-on, with asymmetric blinks.
- **decon**:
  - Phases step exactly every 0.5 s.
  - The reference's slow camera tilt is replaced by hard reframes, because the camera never moves during a shot.
- **slots**: the orange slot board, breaking in accelerating bursts. The Λ/sine spike that appears on a wire after its slot splits holds still (the footage re-draws it every anime frame). Its drawing is shared with the `slant` widget (`slotBoard()` in `dash/widgets/slant.js`).
- **die**: a 2.6 s interstitial, in three variants: double-scrolling orange die, boiling orange layers, green collage with white flashes.
- **overlay**: an ambiguous original mechanical assembly in flat ochre cel tones. A red exterior overlay (plates, red-glass tint, L tags with leaders) and a cyan section overlay (chambers, shaft, piston, rotor, R tags with leaders) are both built from the device's own geometry. They run the 3-phase cycle (red, both, cyan; 1/32 s each), sitting on the device and now and then stepping a little apart and back.

### Not in the reference videos
- **Original screens (2026-12-11):** six screens the owner picked from a list of ideas; none of them is in the footage. They follow its conventions (flat cel colour, Mincho + condensed labels, motion on the anime-frame grid, hard two-cel flashing within the 3-per-second limit, the CRT flicker) and vary per showing. Their sound beds are borrowed (`KIN` in `audio/cues.js`).
  - **plugdepth** (`?v=warn|calm`): a plug section dropping into its socket beside an insertion-depth ladder, LCL fill / pressure / O₂ / temperature rows and eight nerve-link lamps. STANDBY → INSERTION → PLUG LOCK → LCL fill → PRESSURIZE; in about 45 % the pressure overshoots (OVER PRESSURE, venting) before STABLE.
  - **restraint** (`?v=stuck|clean`): 拘束具 解除, five groups of numbered lock bolts (safety locks, three bolt groups, umbilical bridge) letting go every 3–5 anime frames, each group header turning green as it clears; in about half one bolt sticks (NOT RELEASED, then RETRY). Ends ALL RELEASED.
  - **orbit**: the Earth's curve with an unidentified object's radar fixes, a descent line inside a 99 % cone, and an invented coast with nested 50/90/99 % impact ellipses that shrink in six hard steps until the impact point is fixed; a seven-segment T-IMPACT countdown.
  - **blast**: an invented relief map with ground zero, damage rings (TOTAL, SEVERE, MODERATE, LIGHT, thermal) stepping out, evacuation hatching by quadrant, a revised yield that pushes every ring out, a repeating shock front, and a 総員退避 / EVACUATE plate swapping twice a second.
  - **geofront**: a section under the city (strata, 22 armour plates, a cavern with a generic pyramid HQ and lower levels) with a lift car riding shafts and an inclined rail level by level, a seven-segment depth readout, and a 30 % emergency stop; ends LOCK.
  - A second set of ten (2026-12-11, "come up with 10 more screens"):
    - **seismic**: 8–12 station traces stepping left, P and S picks station by station, an inset map closing range circles on the epicentre; three events, each nearer and stronger, ending 震源確定 / EPICENTRE LOCKED.
    - **sonar**: a sonar waterfall scrolling down on twos with a tonal strengthening and drifting, a bearing plot with four active pings closing a track, classification bars falling to CLASS UNKNOWN; ends CONTACT LOCKED.
    - **catapult** (`?v=fault|clean`): an invented rail network from launch bays to surface exits; points throw, the route lights section by section, 24 gates flip, sometimes a point jams and the route is reset; then the car climbs at constant G to 発進 LIFT-OFF.
    - **bulkhead** (`?v=fail|clean`): a cutaway grid of sectors and levels; a breach spreads room by room while numbered bulkheads close round it (sometimes one jams and a second line closes); ends 隔壁閉鎖 完了 / BREACH CONTAINED.
    - **radar**: a search board of + crosses with α−05 … δ+05 codes (the A.T. field status board, 837 / 877; bearing across, range bands down), a 10° column band stepping across on twos, contacts as small boxed codes, one large return going NEW CONTACT → UNIDENTIFIED → 目標 TARGET (a red box), then TRACK LOCK (the band held red) with interceptors vectored to a white IP box and a countdown; the elevation tile in the same style. Until 2026-12-15 it was a PPI with a stepping sweep and afterglow wedges (owner: "too much like a modern day radar scope with the same symbology").
    - **turrets** (`?v=cease|none`): 12–20 numbered weapon buildings with round counters and READY / FIRING / RELOAD / OUT lamps, staggered volleys, an intercept map; ends CEASE FIRE or EFFECT: NONE.
    - **shelters** (`?v=straggler|clean`): 36–42 shelters with stepped occupancy bars and gates sealing faster and faster, a district map with sirens; sometimes gates are held for stragglers; ends ALL SHELTERS SEALED / 避難完了.
    - **recon**: an invented posterised ground image zooming ×1 → ×4 → ×16 → ×64 in held steps onto a compound, ENHANCE resolving block by block; ends TARGET ACQUIRED.
    - **thermal** (`?v=over|lock`): a fixed infrared view of invented country in 12 flat bands with an abstract heat source approaching in steps, a hard palette cut; ends OVER RANGE or SOURCE LOCKED.
    - **lissajous** (`?v=circle|line`): an X–Y scope whose figure tangles, catches on 5:2, 2:1, 3:2, then settles to a circle or a line as the phase rings in; ends SYNC LOCKED / 同期完了.
  - A third set of ten (2026-12-11, "generate 10 more"), each laid out for portrait too:
    - **cityshift** (`?v=jam|clean`): a block plan of six lettered sectors of nine buildings and an elevation along one row; sector by sector the buildings release, sink into their shafts on twos and are capped by armour plates; in about 45 % one jams part-way and is forced down. Ends ALL STRUCTURES STOWED / 収容完了.
    - **weather** (`?v=gust|calm`): a precipitation radar over an invented coast (echoes drifting a scan at a time, isobars, stations with wind barbs), six line-of-fire readouts, a ballistic-correction table and an aim reticle the correction steps across; sometimes a gust forces a recalculation. Ends CORRECTION APPLIED / 補正値確定.
    - **comms** (`?v=secure|lost`): ten external lines with signal bars and SECURE / NOISE / CUT chips, a crossbar patch matrix rerouting cut lines, a signal monitor and an event log; ends with the lines secured or LINE CUT / 回線切断.
    - **cipher** (`?v=clean|retry`): an intercepted ciphertext grid resolving letter by letter, a frequency analysis, three MAGI key searches racing and a candidate-key list; sometimes a wrong key forces a retry. Ends with the plaintext decoded.
    - **cardio** (`?v=stable|hold`): ECG and respiration traces, seven-segment heart rate, SpO₂, blood pressure and temperature, a heart-rate trend; the rate climbs into TACHYCARDIA, a sedative is injected, and it settles (or is held under watch).
    - **horizon** (`?v=release|abort`): a flight display (attitude ball, speed and altitude tapes) for a transport carrying a cargo unit on four hooks, a route to a drop zone; turbulence, then the sling release or an aborted drop.
    - **bakelite** (`?v=leak|clean`): a cage cross-section of eight sections filled from a nozzle manifold, four stepping pumps, a resin monitor and a cure curve; liquid rises in steps, then hardens section by section; in about 40 % a section leaks, is shut and refilled. Ends SOLIDIFIED / 硬化完了.
    - **cable** (`?v=cut|purge|reconnect`): a field map with the power cable paying out along its route, the reel, a tension chart and the connector face; the cable snags, tension goes OVER, and it is severed, purged, or severed and reconnected at a spare socket, with an internal-power clock running down.
    - **freight** (`?v=brake|clean`): seven shafts in elevation with cars stepping between levels, a call queue and dispatch list, group totals; sometimes a car's brake trips and it resumes.
    - **teletype** (`?v=jam|clean`): a dot-matrix printer printing a MAGI report line by line on twos onto tractor-feed paper, with job, line, column and buffer readouts; sometimes the paper jams and is cleared. Its kana and kanji are drawn at run time from a 16 px gothic face on the viewer's machine (no glyph data in the source). Its sound is the printer alone, mechanical only (owner's request): the scene drives the head, carriage, line feeds, form feed, stall and bell from its print schedule (`docs/AUDIO.md`).
  - A fourth set of ten (2026-12-11, "your new screens are really good, let's do 10 more new ones"):
    - **jamming** (`?v=held|lost`): the X-band spectrum and a waterfall under a sweep, then a barrage jammer burying two carriers; ECCM modes engage, the carriers hop with the jammer following, null steering and power boost go in. Ends LINK HELD / 通信確保 or LINK LOST / 回線喪失.
    - **satlink** (`?v=clean|reacq`): a polar sky plot with two passes; the dish slews in servo steps, locks, tracks the setting satellite and hands over to the next (or loses it and walks a search spiral). Ends LINK ESTABLISHED / 回線確立.
    - **traffic** (`?v=jam|clean`): the district's road map with signals, flow cells and three evacuation routes given green waves, then every road closed and the exits barred; sometimes an intersection jams and a detour opens. Ends ROADS CLEARED AND CLOSED / 道路閉鎖完了.
    - **grid** (`?v=stable|blackout`): a single-line diagram of the base's supply: a surge, a line trips, sectors are shed one by one, the generator synchronises and the sectors come back; sometimes the last will not reclose. Ends GRID STABLE / 系統安定 or BLACKOUT / 停電.
    - **perimeter** (`?v=contained|false`): the fence unrolled with beams, seismic pickups, cameras and shutters; a breach is tracked zone by zone and contained behind a shutter, or turns out a sensor fault. Ends TARGET TRACKED AND CONTAINED / 侵入者捕捉 or FALSE ALARM / 誤報.
    - **spectrum** (`?v=identified|nomatch`): an emission spectrum averaged scan by scan, lines picked with callouts, a library search with a rival that leads then falls back. Ends IDENTIFIED / 分析完了 or NO MATCH / 該当なし.
    - **chrono** (`?v=clean|isolate`): station clocks drifting against the master, a sync command, the stations slewing and locking one by one; sometimes one never locks and is cut off. Ends ALL CLOCKS SYNCHRONIZED / 同期完了 or STATION ISOLATED / 回線切離.
    - **airlock** (`?v=clean|leak`): a chamber between two blast doors: seal, purge, equalise, open; sometimes the inner seal leaks and the cycle repeats. Ends CYCLE COMPLETE — DOOR OPEN / 気圧均一 扉開放.
    - **crane** (`?v=clean|sway`): an overhead crane hoisting a crate, travelling, traversing and lowering it onto its mark, with a simulated swinging load; sometimes the swing passes the limit and the move holds until it is damped. Ends LOAD SET DOWN / 吊荷着床.
    - **vault** (`?v=open|denied`): three keyholders' codes, each turning a lock ring into line and drawing four bolts; the seal vents and the door swings. Ends UNLOCKED / 解錠, or ACCESS DENIED / 認証拒否 with the bolts driving home.
  - Seven more to make 100 (2026-12-11, "let's generate more to make the count an even 100"):
    - **radiation** (`?v=normal|sealed`): a 2×3 wall: base plan with dose contours, Geiger trace and pulse train, station table, gamma spectrum naming the nuclide, decontamination ladder, anonymous badge doses. A rising count, alert, a sealed sector, decontamination. Ends LEVELS NORMAL / 線量正常 or CONTAMINATION ZONE SEALED / 汚染区域封鎖.
    - **lifesupport** (`?v=nominal|fan`): the air loop (fans, four scrubbers, O₂ generators, humidifier) between gas readouts and the unit list; a scrubber saturates, CO₂ climbs, the standby comes in and the bed regenerates; sometimes a fan fails. Ends ATMOSPHERE NOMINAL / 環境正常 or REDUCED OCCUPANCY / 区画縮小.
    - **tapelib** (`?v=complete|fault`): three cartridge racks, the robot accessor's lane, four drives with turning reels and the job queue; an archive restore pipelined over three volumes; sometimes a cartridge fails to load and a copy is fetched. Ends RESTORE COMPLETE / 復元完了.
    - **analyzer** (`?v=decoded|violation`): a 16-channel timing diagram under a giant title band, protocol decode and trigger panel; armed, triggered, captured, decoded, a glitch found and zoomed. Ends CAPTURE DECODED / 解析完了 or TIMING VIOLATION / タイミング違反.
    - **access** (`?v=secured|false`): a secure level's floor plan and its access log (badge numbers only); repeated denials, a forced door, every gate locking in a sweep. Ends LEVEL SECURED / 区画封鎖 or FALSE TRIGGER — RELEASED / 誤検知 解除.
    - **firesupp** (`?v=extinguished|abort`): a giant discharge countdown beside the zone plan, agent banks and sequence; detection, confirmation, dampers, discharge, hold; sometimes a manual hold stops it. Ends FIRE EXTINGUISHED / 消火完了 or DISCHARGE ABORTED / 放出中止.
    - **selftest** (`?v=nominal|offline`): MAGI self-diagnostic on one flat board: POST on the three units, a March C− memory test sweeping 8 banks; one bank's faulty cells are flagged, the march halts, the bank is mapped out and the test re-runs; the units finish their checks, or one fails and is taken off-line. Ends ALL SYSTEMS NOMINAL / 自己診断 完了 or <UNIT> OFFLINE // 2 OF 3 OPERATIONAL.
  - **Layouts (2026-12-11):** every original screen keeps its information but takes one of twelve arrangements (`DECISIONS.md`, Varied compositions): side spine (turrets, recon, chrono, comms), triptych (selfdestruct, sonar, freight, lifesupport), split (lissajous, grid, cable, access), tile wall (radar, vault, radiation), overlay cards (orbit, airlock, thermal), top ribbon (seismic, jamming, cardio), L-shape (shelters, satlink, horizon, teletype), colour-field frame (plugdepth, bulkhead, crane, bakelite), whole board (catapult, perimeter, cityshift, selftest: drawn as one tilted or perspective plane until 2026-12-12, flat since at the owner's request), hero readout (blast, spectrum, weather, firesupp), columns (restraint, cipher, tapelib), poster (geofront, traffic, analyzer).
  - **selfdestruct**: three MAGI cabinets work through a check-list and vote (sometimes 2–1, the dissent OVERRULED), a hazard-striped 自爆 承認 banner, then a giant countdown; in 55 % an abort code halts it short (CANCELLED), otherwise one white flash and NO SIGNAL.
- **yashima**: the shot is seen down the scope: a burst on the crosshair that shrinks to a point as the beam leaves, with corkscrew streaks and blast rings, stepped on twos, and a starburst on a hit (owner's request; it used to be a beam from the screen's lower-left corner).

`title`, `seele`, `activate`, `yashima`, `tree` and the hex-wall entries of `alert` follow the series in general: none of the 173 reference stills (`NERV\screenshots`) shows these screens. They were retimed to the anime-frame grid where they flash.

## Portrait

Since 2026-12-11 every scene has its own layout when the screen is taller than wide (a phone held upright), chosen at draw time with `W < H`; landscape draws exactly as before. The common moves: stack side-by-side panels (multinom's two tables, solenoid's two panels, battery's boxes over the counter, reserve, mentox, netmap's funnel), fit giant words to the width on two lines (atproject, mentox, intruder, bloodtype), give a scene a narrower window on its board (deleted, slots, syncbars), turn a plot a quarter-turn (harmonics' strands run down the screen) or a figure onto the diagonal (bodymesh), and give perspective panels their own quad (coolant, levelwall). Scenes with an adaptive design space (the newer boards) already fitted.

## Brightness
The CRT glow brightens large flat areas about 1.5–1.8×. Several scenes therefore fill big areas at about 55–70 % of the colour sampled from the footage, so that the rendered result matches. Thin lines and text use the sampled colours.
