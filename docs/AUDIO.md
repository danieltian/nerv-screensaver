# Audio

All sound uses the Web Audio API. There are three parts: the **music engine** (two MP3s locked together), the **cues** (sound effects cut from the sound-design videos, used when `sfx/` has been extracted) and the **effects engine** (procedurally synthesized mechanical sounds, the fallback).

## Bus graph

```
effects → spk (console speakers) ┐
          pa  (hall PA horn)     │
          room (cage / hangar)   ├→ sbus (SOUND) ┐
          desk (console tops)    │               ├→ master (volume) → compressor → output
          line (intercom band)   ┘               │
music  → mbus (MUSIC) ───────────────────────────┘
          hall (3 s IR) and small (0.5 s IR) convolvers fed by sends
bed (mains hum, room tone, equipment fans) → sbus, fades with SOUND
cues (sfx/*.wav, dry) → cue → sbus
```

SOUND (the effects, `AU.fx`) and MUSIC (`AU.mus`) are separate switches (since 2026-12-13): each opens or closes its own bus, and the audio runs (`AU.on`, the context resumed, master at the volume) while either is on. The launch screen's 音響 SOUND and 音楽 MUSIC checkboxes set them at LAUNCH; S and M toggle them afterwards. Before, SOUND switched everything and MUSIC only the music under it.

## Music: two tracks, picked in the settings (since 2026-12-12)

*Decisive Battle* and *Spending Time In Preparation* play at once, locked to the sample (see *Measured alignment*), and a crossfader picks the one heard.

- **Which track:** the one picked in the 音楽 / MUSIC row (DECISIVE BATTLE or SPENDING TIME), saved as `nerv-track`; Decisive Battle unless another pick was saved (a saved `'auto'` from before is read as the default). The scenes no longer choose it (owner, 2026-12-12: "set the default music to Decisive Battle and remove the auto selector ... lower the crossfade time, since now the user is deliberately selecting which song they want").
- **A pick:** `musPick` starts a 1 s equal-power crossfade at once (`setValueCurveAtTime` with a sine for the incoming track and a cosine for the outgoing one, so the loudness holds steady through the middle). A pick made before the music has started is where it opens.
- **Level:** each scene's mood still sets the level on the track playing (`setMood` → `MOODLVL`: quieter under the title cards, 0.3; SEELE and Instrumentality 0.55; tension 0.85; the rest 1), and `cue(trk, level)` mid-scene brings it up; the level glides with τ = 0.9 s, waiting for a crossfade under way to end.
- **Until 2026-12-12** the crossfader followed the screens (decisive for alerts and combat, preparation for monitors and deliberation), with an AUTO setting beside the two songs: the scene had to want the other track for 3 s (hold), the move was a 6 s crossfade, and a track played at least 20 s (dwell); a pick crossfaded in 3 s.
- **Phrase timing was tried and dropped:** the tempo is a steady 100.06 BPM, but the beat shifts by about a third of a beat between 60 and 80 s, and the bass doesn't mark a consistent downbeat, so changes can't be put on bar lines reliably.
- **Fetching:** each file as a byte range, up to 0.8 s past its loop end: Decisive Battle (128 kb/s) its first 1,894,125 bytes, to 118.1 s; Spending Time (320 kb/s) its first 4,775,227, to 119.3 s. Both decode sample for sample like the whole files up to the loop end.

### The first crossfader (until 2026-12-11, history)

Both files are the same arrangement at the same tempo, measured at **100.04 BPM**. They play simultaneously, and each scene sets a target: `cue('db'|'st', level)`, or `setMood(m)` through `MOODMAP`.

| mood | track | level |
|---|---|---|
| battle | Decisive Battle | 1.0 |
| tension | Decisive Battle | 0.85 |
| plan, ambient | Spending Time In Preparation | 1.0 |
| organ, choir (SEELE, Instrumentality) | Spending Time | 0.55 |
| silent (title cards) | Spending Time | 0.3 |

- **Crossfade timing:**
  - Into Decisive Battle: the new track rises with τ = 0.1 s and the other falls with τ = 0.35 s.
  - Back to Spending Time: Decisive lingers (τ = 1.1 s) while Spending Time rises (τ = 0.7 s).

### Measured alignment

The measurements were made offline in Python/numpy: onset envelopes plus waveform cross-correlation at 44.1 kHz.

- **Offset mapping:** `time in Spending = 1.16331 + 1.00015635 × time in Decisive`. Spending Time starts 1.16 s later and runs 0.0156 % slower.
- **Loop:** jump from 117.3075 s back to 14.973 s in Decisive Battle; in Spending Time, 118.48871 → 16.1386 s.
  - Found by a feature-similarity search, then refined to the sample.
  - The splice error is 9.7 % for Decisive Battle and 6.3 % for Spending Time; it is bridged with an 80 ms crossfade baked into each buffer.
- **Runtime calibration (`musCal`):**
  - MP3 decoders trim encoder delay differently, so the offset is re-measured in the browser by cross-correlating at t = 40 s.
  - The measured value is accepted only if it is within ±45 ms of the expected one.
- **Speed match:** Spending Time plays at `playbackRate = loopLenSt / loopLenDb` (≈ 1.000152). In effect this is the time-stretch, and pitch changes by 0.27 cents.
- **Verified in Chromium:**

| check | result |
|---|---|
| alignment, every 4 s across the whole track and through the jump | within ±0.4 ms (mostly < 0.2 ms) |
| largest sample step at the jump | 0.038 (normal playback: 0.187) |
| level of a 50/50 mix | −1.24 dB (no phase cancellation) |

- **Loudness:** Spending Time is the thinner mix. It gets `0.9 × (rmsDb/rmsSt)^0.6`, about +2 dB.

### Where the music comes from

Sources are tried in order:

1. `fetch('music/…mp3')`, when served over HTTP (`npm start`), as byte ranges (above). Nothing after a loop's end ever plays, so the rest of each file is never downloaded: 1.2 MB less in all. A server that ignores the range sends the whole file, which works the same. If a file is ever replaced, `BYTES` in `music.js` must be measured again, like `LOOP`.
2. Copies the viewer loaded via **LOAD THE TWO MP3s**, or dropped on the screen, stored in IndexedDB as `trk-db` / `trk-st`. Files are matched by name (`/decisive/i`, `/prep|spending/i`).
3. Otherwise the settings panel shows **MUSIC FILES NOT FOUND** with the load button.

## Cues: the sound-design videos' own effects

The owner asked (2026-12-10) for the effects in the reference videos to replace the synthesized ones. Three of the four reference videos (v1 `-39XcJlXdIA`, v2 `brpKGTnkVdI`, v3 `G29_YdqecHw`) are fan-made sound redesigns of the NERV screens. v4 (Interfaces of NGE, upscaled) is left out, as asked.

**The new set (2026-12-11).** The owner added three more clips (`videos/new set/1–3.mp4`, 18–22 s each): fan sound designs of the same kind. Clips 1 and 3 are one picture edit (15 shots) with two different sound designs; clip 2 is a second edit (26 shots), mostly our screens and a few character shots. Shot times come from picture-cut detection (`ffmpeg` scene scores, flashes inside a shot merged), checked against frame sheets. A shot that is one of our screens belongs to that scene; shots like the newer screens give those scenes sounds of their own for the first time (beam over a map → recon and orbit, a rangefinder view → thermal and horizon, targeting over the city → radar and capture, scans → cardio, the boot log → teletype, a record page → cipher, the base pattern → genetic). Character shots belong to no scene; their category, and that of shots unlike any existing cue, was set by sound: the median of seven nearest catalogued cues on nine measures (spectral centroid and its spread, flatness, transient rate, low and high energy, peakiness, envelope spread). 55 cues were cut (one, a static burst, was too quiet); the library is now 120 cues, 2.37 MB as Opus, and 48 scenes have cues of their own.

**What the videos' audio is.** A dense, designed bed with no music: every shot has its own sound, which starts and stops on the picture cut (the spectrograms change exactly at the catalogue's cuts). So one shot gives one self-contained cue for the scene that draws it.

**Extraction** (`node tools/sfx/extract.mjs --ref <folder> [--only id,…]`, or `NERV_REF` in place of `--ref`):
- The cut list is `tools/sfx/cues.json`: 121 cues (65 from v1–v3, 56 from the new set), one per shot, with the catalogue's start and end, the scenes (and variants) that draw the shot, and a category.
- Each video's audio trails its picture by a steady amount, measured as the median distance from each catalogue cut to the biggest change in the sound near it: v1 33 ms, v2 72 ms, v3 64 ms. Each cut is placed at catalogue time + lag, then snapped to the sharpest spectral edge within ±45 ms. (Searching wider picked internal changes, such as the end of the first ALERT horn instead of its start.)
- Fades 3 ms in, 12 ms out. Level: RMS −18 dBFS, peak ≤ −1 dBFS, at most +12 dB of gain. A cue quieter than −45 dBFS is skipped (that dropped v1-S46c, the 0.13 s DELETE strobe).
- Writes `sfx/<id>.wav` (44.1 kHz 16-bit stereo, about 12 MB in all) and `sfx/index.json`. `sfx/` is tracked in git and deployed to GitHub Pages, but not to the claude.ai copy.
- Then encodes each cue as `sfx/<id>.ogg`, Ogg Opus at 128 kb/s (`tools/sfx/compress.mjs`, which can also be run alone), and records it in the index (`ogg`). GitHub Pages doesn't gzip audio, so the WAVs went out at full size: 12.2 MB. The Opus files total 1.28 MB. Decoded in the browser, each lines up with its WAV to within a sample, in length too, because Opus files carry their encoder delay, so beds still join and loop without a seam. The WAVs stay deployed as the fallback.

**Playback** (`src/audio/cues.js`):
- `cueLoad()` runs at audio start. Without `sfx/index.json` (the claude.ai copy) nothing changes.
- **Loading order (2026-12-11):** everything used to download at once at LAUNCH, the music and all 65 WAVs together (17.9 MB), so the music waited on the effects. Now:
  1. The music first, at high priority.
  2. The index, then the cues of the scene on screen, at once and at high priority. A scene whose cues haven't arrived asks for them and starts its bed when they come.
  3. Once the music is in (`musSettled`, or after 20 s at most), all the other cues in the background, four at a time at low priority.
  - Each cue comes as Opus where the browser can play it (`canPlayType`), else as the WAV, which is also the fallback when a decode fails.
  - On a throttled 4G connection (70 ms, 10 Mbps, DevTools throttling) the music was ready 7.7 s after LAUNCH instead of 15.4 s, and the first scene's bed after 3.7 s instead of 13.3 s.
- **Scene bed** (owner's correction, 2026-12-10: the sound must last the whole scene, not under a second):
  - **Why a bed:** the videos cut every 0.5–2.4 s (median 1.1 s), so one shot's sound is far shorter than one of our scenes (6–13 s).
  - **Building it:** when a scene comes on, the previous scene's bed is cut (30 ms fade). The new scene's own cues are shuffled and joined end to end with 30 ms equal-power crossfades, up to six cues.
  - **Looping:** the joined sound loops until the next scene comes on. The first cue plays whole, with the hit of its cut, at 0.8, then the level settles to 0.6. The loop starts 0.15 s into the first cue (or a fifth of it, for short cues), past the hit. The last 60 ms fold into the 60 ms before the loop start, so the loop point is seamless.
  - **Variants:** scenes return `snd` (`word`: the variant; `danger`: the variant; `alert`: `chev` or `hex`). A variant with no cue of its own uses the scene's other cues.
  - **Scenes with no shot in v1–v3** borrow the cues of the screens most like them (`KIN` in `cues.js`; for example `life` → battery + SYNC, `intruder` → trace + hex wall). Title, SEELE and Instrumentality have no bed and stay with the music.
  - **Monitor wall:** five random data cues at 0.2. They replace the ambient slices and the modelled machine room.
  - **Never stolen:** the voice limit (6) applies to events only. If the cues finish loading after a scene has started, that scene gets its bed then.
- **Events:** `sfx(name)` plays a cue of the name's category instead of the synthesized effect, unless the bed already holds a cue of that category: the bed carries it, as in the videos, where a shot's sound is all there is.
  - Frequent small events (`blip`, `tick`, `type`, `chatter`, `relay`, `stat`, `ok` …) play a random slice of 0.05–0.9 s with short fades.
  - At most 6 event voices sound at once.

| category | stands in for | cues from |
|---|---|---|
| alarm | `alarm`, `alarm3`, `klaxon` | WARNING, DANGER, ALERT, EMERGENCY, hex wall |
| error | `ng`, `fire` | ERROR, 696 flood, MAGI overrun, PENETRATING, 601 |
| stamp | `stamp`, `ok`, `lock`, `field` | covers, 極秘 stamp, PROTECT 696, A.T. Field |
| glitch | `stat` (scene change) | the uploader's analog glitch, TV static, circuit interstitial |
| collapse | `down` | field lines collapsing, VANISHED |
| data | `blip`, `tick`, `type`, `chatter`, `relay` | boot logs, text dumps, network views, registers |
| power | `charge`, `launch` | reserve energy, battery, schematic, harmonics, SYNC |
| signal | `bell`, `radio`, `roar` | brain, neuron, psychographs, essence, pattern, maps |

The categories were assigned from what each shot shows and its spectrogram, not by ear; retune them in `cues.json` and rerun the extractor.

**Levels** (audio test, offline render, 2.5 s windows): alarm cue −25.8 dB RMS against −24.6 for the synthesized `alarm`; error −22.4; stamp −28.8; collapse −22.5; power −24.8; signal −30.6; the sliced glitch and data cues −47 to −49.

**Bed levels:**
- Offline (1 s windows): scene beds measure about −21 dB RMS in their first second and −23 to −26 dB four seconds in. The monitor wall's bed measures −33 dB.
- In the running app, the music measured −14 to −19 dB over the same stretch, so a bed sits a few dB under the music.
- The audio test checks that each bed still sounds at 4–5 s, and that its loop point jumps no more than its own sample-to-sample steps.

## Effects: modal synthesis of mechanical parts

This set plays wherever no cue is loaded (the claude.ai copy). Since 2026-12-11 it also plays alongside the cues: the owner asked to "combine some generated sound effects with the extracted ones for some variety … using the extracted sound effects for reference; in particular, there's a lack of mechanical sounds" (once the cues loaded, every scene's sound and event had been a cue, so the mechanisms never played).

### With the cues (2026-12-11)

- **Reference profile** (`tools/sfx/profile.mjs` → `src/audio/profile.js`, rerun by the extractor): for each category of cut effect, the energy in eight octave bands (63 Hz–8 kHz) against the library's median, the transients a second and the crest factor. The cues run at 7–11 transients a second. Alarms lean bright (+4 dB at 4 kHz), signals heavy (+5 dB at 63 Hz), stamps dark (−7 dB at 8 kHz), glitches thin and bright.
- **Machinery under the beds** (`src/audio/machinery.js`): while a scene's bed of cues plays, synthesized mechanisms run under it, chosen, timed and coloured from the bed's categories:
  - *what*: a pool per category (data → keys, disks, counters, printer, punch, stepper, floppy, tape; power → servo, relay, stepper, fan, valve, latch, ratchet; stamp → latches, relays, detents, plugs, toggles, ratchet; signal → servo, tape, stepper, disk, fan, detents; …);
  - *how often*: an eighth of the category's transients a second (clamped to 0.4–1.6 a second), Poisson-timed;
  - *how it sounds*: an EQ from the profile (a low shelf from the 63–250 Hz bands, a peak at the strongest 500 Hz–2 kHz band, a high shelf from 4–8 kHz, each within ±6 dB), so the machinery leans the way the bed's cues do;
  - *how loud*: in the audio test its peaks sit 9–12 dB under the beds' (−18 to −22 dB against −7 to −13), and under the monitor wall's quiet bed it runs at 0.4 of that. It starts and stops with the bed.
- **Events:** each `sfx()` name now plays its synthesized mechanism instead of a cut cue part of the time (`SYNTH` in `cues.js`): relays 75 %, keystrokes 70 %, chatter 60 %, ticks 55 %, counters, locks, approvals and the lift 50 %, down to 10–25 % for alarms, buzzers, radio and the creature. When the bed already carries the category, the bed still carries it.
- **New mechanisms** (below): servo, stepper, hydraulic valve, ratchet, cooling fan, tape transport, card punch, each with its own `sfx()` name; `chatter` now also draws on the stepper, punch and tape.
- **Mechanical-only screens** (`MECH_ONLY` in `cues.js`): the Teleprinter is a dot-matrix printer, and the owner asked that its sound be "mechanical only". It has no cues, no borrowed bed and no machinery layer, and while it is on, every event name plays its synthesized mechanism. Its sound is the printer, driven by the scene's own print schedule: the head homes, each line is printed (`printLine`: the pins fire only over the line's words, the carriage runs under them and knocks at the end, panned along the rail in the line's direction, at the line's speed), the platen feeds a line after each, a form feed runs the page up at the end; a jam stops the line, stalls the carriage and rings the printer's bell twice; ON LINE resumes and ends it.
- **Decryption** doesn't take `n3-S04`: the owner heard a klaxon repeating in its background. That cue is a horn (partials near 880, 1320 and 2200 Hz), and in Decryption's 1.5 s bed it came round every loop; it stays with DELETED, whose shot it is. Without it the bed was a 0.7 s hum that still "carried" the data category, so Decryption's typing, ticks and counters stayed silent and the screen went nearly quiet; the owner wanted the klaxon gone, "not the rest". So its bed also takes the boot log's four cues (`ALSO` in `cues.js`: computer chatter with no sustained tone), about 4 s in all, and its wrong-key alarm stays.

### Method

Every effect is rendered once, at sound-on, into `AudioBuffer`s (`buildSmp`, about 0.3 s total). The sources and their findings:

- FoleyAutomatic (van den Doel, Kry & Pai 2001) and Traer, Cusimano & McDermott (DAFx 2019):
  - a **raised-cosine contact pulse** (`pulse`, area-normalised; a shorter τ makes a harder hit) drives a **bank of damped two-pole resonators** (`bank`)
  - 4–12 modes per part, frequencies log-uniform in a band, amplitude falling 2–4.5 dB/octave
- Klatzky, Pai & Krotkov, *Hearing Material*:
  - each mode's ring time is given in **cycles** `d`, with τ = d/f
  - plastic: d ≈ 3–8; steel parts and springs: d ≈ 15–150; gongs: hundreds
  - long rings on plastic parts are what made earlier versions sound "beepy"
- Every hit also gets:
  - a broadband **noise transient** (`burst`): octave bands at 0.5–8 kHz, where high bands decay in about 1 ms and low bands in about 6 ms
  - **contact bounces**: gaps shrinking ×0.5–0.7, amplitude falling ×0.3–0.5
  - **friction scrapes** (`scrape`) where parts slide
- Variation: each part's mode set is drawn once (`mset`), then perturbed for every strike (`mjit`: ±3–8 % frequency, ±25 % gain). Same mode sets every hit sound fake, and so do fully random ones.
- Periodic machines are **impact trains** into resonators, not oscillators: buzzer, bell trembler, klaxon cog, floppy stepper, print head.
- Motors (`motor`) are noise band-passed at 4 kHz and gated by the rotor phase to the 4th power, after Farnell's *Designing Sound* "motors" practical.

### Inventory (`AU.smp`)

| sample | components |
|---|---|
| `key` ×12, `space` ×2 | Model-M-style keystroke: fingertip touch → switch click (2–9 kHz housing) → bottom-out (cap 1.2–5 kHz d 3–6, plate "thock" 250–1200 Hz d 5–15, noise burst) → 1–2 bounces → spring ping → key-up after a lognormal ~100 ms hold; space adds stabiliser rattle |
| `toggle` ×3 | lever friction, over-centre snap, contact bounce, lever stop |
| `relay` ×3, `relayOff` ×2 | armature on core (steel 2–7 kHz d 15–40), cover radiation, 3 contact bounces within 1.2 ms; release brighter and quieter |
| `latch`, `latch2` | solenoid: heavy plunger, steel ring, mount "thunk", one rebound |
| `detent` ×3 | wiper scrape, ball into notch |
| `plug` ×2 | pins sliding, latch springs, shell seating against the panel |
| `count` ×3, `roll` ×2 | tally-counter pawl, number wheel, housing; carries roll extra wheels |
| `seek` ×4 | HDD actuator knock on the casting, sometimes doubled |
| `floppy` ×2 | head-load clack, stepper bursts (3 or 6 ms steps), recalibrate thuds, jacket rub |
| `printer` ×2 | dot-matrix column strikes at ~1.5 kHz weighted by pins fired, carriage return, line feed |
| `bellRing` ×2, `bellOne` | Farnell telephone-bell partials × 650 Hz plus a detuned twin, trembler at ~21 Hz |
| `buzz` ×3 | AC buzzer: armature at 100 Hz (50 Hz mains) with jitter, misses and a rattle-down |
| `horn` ×2 | klaxon: cog strikes on a steel diaphragm winding up from 110 to 330 per second, into a horn |
| `siren` | motor siren: air puffs chopped by the rotor, rising and falling, with turbulence |
| `impact` ×2 | heavy steel plate, deck thunk, micro-collisions, rumble tail |
| `knife` ×2 | knife switch: blade wipe, copper seat, slate panel, arc crackle |
| `trip`, `arc`, `thump`, `clank` ×3 | breaker trip; arc with 100 Hz buzz; panel thump; steel gate clatter |
| `lift` | freight lift: brake solenoid, brush motor winding up, gear mesh, shoe rumble, rail joints, brake set |
| `servo` ×3 | small brush motor (rotor-gated noise) through a gear train whose teeth mesh as an impact train into the gearbox modes; accelerates, brakes, hits its end stop |
| `stepper` ×3 | 18–60 steps, each the rotor snapping onto a detent (steel stator modes, body below), the rate rising and falling along the run |
| `hydra` ×2 | hydraulic valve and ram: solenoid clunk, oil rushing (band noise with flutter), ram seating with a heavy thud, valve shutting |
| `ratchet` ×3 | pawl dropping over 8–20 teeth, quick then slowing, with its scrape between |
| `fan` ×2 | cooling fan spinning up or running down: air chopped by 5–9 blades, bearing ticks |
| `tape` ×2 | tape transport: pinch roller, capstan motor and tape hiss, reel brakes |
| `punch` ×2 | card punch: 12–26 die strikes at 15–25 a second, chads, the card sliding out to its stop |
| `dmRun` ×2, `dmCarr`, `dmStop` ×3, `dmFeed` ×3, `dmFF` ×2, `dmHome` ×2, `dmStall` ×2, `dmBell` | the dot-matrix printer, one machine sharing its modes (needles, head, rubber platen, case, steppers, gears): 3 s of printing at 140 characters a second (9 columns a character and 2 blank, 1–9 pins a column), the carriage stepper (a seamless loop), the head reaching the end of a line and reversing, a line feed, a form feed with the tractor pins and paper, the head homing to its stop, a stall, a small bell. Everything outside the head uses damped parts (plastic, rubber-mounted: 2–7 cycles): the first version used the steel stator modes, which ring for up to half a second, and its line-end sounded "like dropping some metal balls down a metal tube" (owner). The reversal is now the motor braking (a dense growl) and the carriage's knock; feeds are a steady step buzz. Each falls 40 dB within 30–55 ms of its last hit (the stepper voice: 130 ms) |

### Effect names used by scenes (`sfx(name)`)

| name | sound |
|---|---|
| `blip` | counter tick |
| `chatter` | disk, typing, floppy or printer |
| `type` | one keystroke |
| `tick(hi)` | countdown wheel; buzzer in the last seconds |
| `ok` | toggle and relays |
| `ng` | two buzzer blasts |
| `alarm` | electric bell |
| `alarm3` | three klaxon horn blasts |
| `klaxon` | motor siren |
| `stamp` | knife switch |
| `stat` | screen change: two rotary detents and static |
| `lock` | plug seated, counter |
| `charge(d)` | knife switch, motor-generator spin-up, relay cascade, arc |
| `fire` | contactors, impact, arc, debris, spin-down |
| `field` | relay bank and buzz |
| `bell(f)` | gong strike |
| `radio` | intercom handset and squelch |
| `down` | breaker trip and spin-down |
| `roar` | creature |
| `launch` | freight lift and gate |
| `servo`, `stepper`, `hydraulic`, `ratchet`, `fan`, `tape`, `punch` | the newer mechanisms (2026-12-11) |
| `printLine(d, cps, runs, p0, p1)`, `lineFeed`, `formFeed`, `headHome`, `printJam`, `printOnline` | the Teleprinter's printer (always synthesized: they have no cue category) |
| `relay` | one relay |

- `chatS(name)` rate-limits repeated calls: 700 ms for chatter, 190 ms for anything else.
- `ambTick` adds background machine-room life on the monitor walls about every 8 s: typing, disk, floppy, printer, a toggle, a distant lift.

### Calibration (offline render, RMS)

| effect | RMS |
|---|---|
| alarms | about −22 dB |
| impacts | −28 to −30 dB |
| keys | about −41 dB |
| chatter | about −29 dB |

- The music sits around −10 dB.
- To re-check, render every effect into an `OfflineAudioContext` and measure peak and RMS. `tools/audio-test.mjs` does this.

### Sources

- FoleyAutomatic: https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf
- Traer, Cusimano & McDermott, DAFx 2019: http://mcdermottlab.mit.edu/papers/Traer_Cusimano_McDermott_2019_DAFx.pdf
- Klatzky, Pai & Krotkov, *Hearing Material*: https://www.cs.ubc.ca/labs/lci/papers/docs2000/pai-KlaPai00.pdf
- Cook & Lakatos, PhISEM: https://www.cs.princeton.edu/courses/archive/spr05/cos598E/bib/CookWASPAAFinal03.pdf
- STK Shakers: https://github.com/thestk/stk/blob/master/src/Shakers.cpp
- Andy Farnell, *Designing Sound*, practicals 6 (telephone bell), 19 (switches), 20 (clocks), 21 (motors): https://mitp-content-server.mit.edu/books/content/sectbyfn/books_pres_0/8375/designing_sound.zip/practical19.html
- Zhuang, Zhou & Tygar, *Keyboard Acoustic Emanations Revisited*: https://people.eecs.berkeley.edu/~tygar/papers/Keyboard_Acoustic_Emanations_Revisited/TISSEC.pdf
- Ganssle on switch bounce: https://www.ganssle.com/debouncing.htm
