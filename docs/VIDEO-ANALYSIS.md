# Video analysis

How the reference footage was studied frame by frame, what it shows about how NERV screens move, and where the per-scene notes are.

## The footage

| id | file (in `NERV\videos`) | size | rate | length | notes |
|---|---|---|---|---|---|
| v1 | `…-39XcJlXdIA_…UI-Re-Sound-Design-Part-1…` | 1920×1080 | 60 fps | 37.2 s | TV-series inserts. Some clips are sped up by the uploader (see v1 notes) |
| v2 | `…brpKGTnkVdI_Evangelion-UI-Sound-Designed…` | 640×480 | 25 fps | 20.2 s | |
| v3 | `…G29_YdqecHw_…Sound-Redesign-UI-and-Alerts…` | 1920×1080 | 30 fps | 21.6 s | |
| v4 | `…zI2Fme6k-Iw_Interfaces-of-Neon-Genesis-Evangelion-upscaled…` | 1920×1080 | 23.976 fps | 176.4 s | the broadest survey; slow pans |

The videos and the 173 stills live in a reference folder outside the repo: `videos\` and `screenshots\`. They are local reference material only and are never committed or published.

## Method

1. `tools/video/analyze.py` (ffmpeg + numpy) writes every frame twice: 96×54 grey for comparison, 320×180 JPEG for viewing.
2. **Repeated frames collapse into "drawings" with hold counts.** The pulldown shows up directly: native anime material holds each drawing 3, 2, 3, 2 … video frames at 60 fps. So when the hold pattern differs, the clip was re-timed.
3. **Scene cuts** are where a drawing differs from every recent one and the old picture doesn't return.
4. **Inside a scene, recurring drawings share a letter.**
   - `ABABAB` is two-cel flashing; `ABACADAE` is one base cel alternating with a pool of variants.
   - Toggle rates come from the hold counts.
5. The automatic segments were then checked by eye frame by frame (one catalogue per video or half-video, in `docs/video/`). Each entry records:
   - what the screen shows (layout, colours, exact text);
   - its animation, timed to the frame;
   - which of our scenes it corresponds to, and what to change.

## What the footage shows about NERV screens

- **Flashing is fast.** Nearly every flashing element changes on every anime frame, 1/24 s per state, which is a 12 Hz cycle. This covers LOST, DANGER/ALERT dropouts, ERROR, WARNING noise, COLLAPSING, network fans and labels, the MAGI hex and EMERGENCY hexes. Our first version flipped every 0.5–0.9 s, 10–20× too slow.
  - Use `flip(lt, 24)` for one anime frame per state and `flip(lt, 12)` for two.
  - `strobe(t, 60, [1, 2, 1, 2])` gives single-field transition flashes; `cycle(t, 24, n)` steps through a pool of n stills (all in `core/util.js`).
- **A flash swaps two complete pictures**, not one element blinking on a fixed base:
  - netmap: frame A shows the blue intrusion lines; frame B has no lines and shows COLLAPSING;
  - net3d: fan lines on A, labels on B;
  - WARNING: one clean cel and four pre-drawn noise cels reused in a fixed 12-frame loop.
- **Short-hold strobes cover cuts:**
  - three 1/60 s DELETE flashes at 20 Hz;
  - "601" strobing six times, then holding;
  - a sequence-alignment dump flashed for two single fields;
  - a green circuit texture re-randomised every field for half a second.
- **Screens play one-way events, not loops:**
  - field lines rotate from horizontal to vertical while their numbers count down to zero;
  - brainwaves flat-line, then the bars turn red;
  - network links get cut one by one;
  - "666" rows flood over the MAGI hex;
  - EMERGENCY hexes pop in, then the whole wall strobes;
  - lists build up in accelerating bursts.
- **Two speeds of motion:**
  - Cel animation changes on whole anime frames.
  - Parts the series composited on video move every 1/60 s field: page scrolls (boot logs at about 0.5 screen heights per second), map pans (0.65 H/s), static, level-meter jitter and wipes. Scroll those smoothly; quantise cel flashes with `quant()`.
- **Framing:** most inserts are full-bleed and head-on, with no monitor bezel. A few are tight close-ups tilted about 11–12° (WARNING, A.T. FIELD PROJECT) or in steep perspective (EMERGENCY hex wall). Bezel and off-angle camera shots stay as variety.

## Catalogues

| file | covers |
|---|---|
| `docs/video/v1-part1.md` | v1 0–22.7 s: TOP SECRET cover, circuit tags, brain, fieldlines, WARNING, DANGER/ERROR, JA boot log, die texture, EMERGENCY hexes, text dump, net3d, netmap, magihex, protect, A.T. FIELD PROJECT |
| `docs/video/v1-part2.md` | v1 22.7–37.2 s: reserve-energy staircase, VANISHED, Tokyo-3 map, terrain, schematic, harmonics, EVA overlay cel, level meter, dump flash, JA boot, DELETE, body mesh, circuit interstitial, 601, neuron |
| `docs/video/v2.md` | v2: A.T. Field cross grid, synapse map, psychic essence, deleted, MAGI, psychographs, multinominal, brain, fieldlines, SYNC columns, hex erosion, PENETRATING, protect |
| `docs/video/v3.md` | v3: UN cover, hex wall, pattern, password, alerts, deleted register, brain, fieldlines, battery, WARNING/DANGER, boot log, circuit texture, hex wall, dump, net3d, netmap, magihex |
| `docs/video/v4-part1.md` | v4 0–80.8 s: schematic, harmonics, EMERGENCY ticker, slot board, brain, fieldlines, level wall, neuron (and its alarm state), SYNC conversion and BORDER-LINE, 5th Angel torus, WARNING, LIFE bars, ALERT card, JA boot, DELETE, fuel bundle, pump, trace montage, PASSWORD, ERROR |
| `docs/video/v4-part2.md` | v4 80.8–176 s: CAPTURE, coolant, mentox, LOST, decontamination, MAGI (CODE variant), intruder, logic, harmonics, DANGER/REFUSED, brain, psychographs, PENETRATING, net3d, netmap, magihex, protect, energy, genetic, bloodtype, solenoid |

**Retiming notes from the catalogues:**
- v1 has clips sped up by the uploader: 1.5× (S13–S22), about 1.25× (S30–S31) and about 2.5× (S12).
- v4 is interpolated from 24 to 48 fps, so every second frame is synthetic; a "1 frame on, 3 off" pattern there is really 1 anime frame on, 1 off.
- Each catalogue states true-speed timings.

The per-scene index of all references is in `docs/SCENES.md`.
