# Audio

All sound uses the Web Audio API. There are three parts: the **music engine** (two MP3s locked together), the **cues** (sound effects cut from the sound-design videos, used when `sfx/` has been extracted) and the **effects engine** (procedurally synthesized mechanical sounds, the fallback).

## Bus graph

```
effects → spk (console speakers) ┐
          pa  (hall PA horn)     │
          room (cage / hangar)   ├→ sbus ┐
          desk (console tops)    │       ├→ master (volume) → compressor → output
          line (intercom band)   ┘       │
music  → mbus (MUSIC toggle) ────────────┘
          hall (3 s IR) and small (0.5 s IR) convolvers fed by sends
bed (mains hum, room tone, equipment fans) → sbus, fades with SOUND
cues (sfx/*.wav, dry) → cue → sbus
```

## Music: one track (since 2026-12-11)

At the owner's request only *Spending Time In Preparation* plays now, looped (118.48871 → 16.1386 s, an 80 ms crossfade baked into the buffer), at gain 1.27. Each scene's mood sets only its level (the table below, with *tension* at 0.9 and every track column read as Spending Time), gliding with τ = 0.9 s. The rest of this section describes the earlier two-track engine, kept for the record.

### The earlier engine: two tracks, one crossfader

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

1. `fetch('music/…mp3')`, when served over HTTP (`npm start`).
2. Copies the viewer loaded via **LOAD THE TWO MP3s**, or dropped on the screen, stored in IndexedDB as `trk-db` / `trk-st`. Files are matched by name (`/decisive/i`, `/prep|spending/i`).
3. Otherwise the settings panel shows **MUSIC FILES NOT FOUND** with the load button.

## Cues: the sound-design videos' own effects

The owner asked (2026-12-10) for the effects in the reference videos to replace the synthesized ones. Three of the four reference videos (v1 `-39XcJlXdIA`, v2 `brpKGTnkVdI`, v3 `G29_YdqecHw`) are fan-made sound redesigns of the NERV screens. v4 (Interfaces of NGE, upscaled) is left out, as asked.

**What the videos' audio is.** A dense, designed bed with no music: every shot has its own sound, which starts and stops on the picture cut (the spectrograms change exactly at the catalogue's cuts). So one shot gives one self-contained cue for the scene that draws it.

**Extraction** (`node tools/sfx/extract.mjs --ref <folder> [--only id,…]`, or `NERV_REF` in place of `--ref`):
- The cut list is `tools/sfx/cues.json`: 65 cues, one per shot, with the catalogue's start and end, the scenes (and variants) that draw the shot, and a category.
- Each video's audio trails its picture by a steady amount, measured as the median distance from each catalogue cut to the biggest change in the sound near it: v1 33 ms, v2 72 ms, v3 64 ms. Each cut is placed at catalogue time + lag, then snapped to the sharpest spectral edge within ±45 ms. (Searching wider picked internal changes, such as the end of the first ALERT horn instead of its start.)
- Fades 3 ms in, 12 ms out. Level: RMS −18 dBFS, peak ≤ −1 dBFS, at most +12 dB of gain. A cue quieter than −45 dBFS is skipped (that dropped v1-S46c, the 0.13 s DELETE strobe).
- Writes `sfx/<id>.wav` (44.1 kHz 16-bit stereo, about 13 MB in all) and `sfx/index.json`. `sfx/` is tracked in git and deployed to GitHub Pages, but not to the claude.ai copy.

**Playback** (`src/audio/cues.js`):
- `cueLoad()` runs at audio start. Without `sfx/index.json` (the claude.ai copy) nothing changes.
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

This is the fallback set: it plays wherever no cue is loaded.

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
