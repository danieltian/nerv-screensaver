# Visuals

## Rendering pipeline (per frame)

1. Every scene draws on a 2D canvas (`cv`, device-pixel sized, at most 8.3 MP) in CSS pixel units. The context is `X`, with size `W×H`.
2. **Transitions:**
   - Run 0.8 s. The scene swaps at the midpoint behind a black frame, sometimes captioned (NO SIGNAL / 回線切断).
   - Tearing glitches cover the swap: horizontal strips of the canvas are copied onto itself with sideways offsets, plus additive colour bars.
   - Monitor walls also get random 0.14 s micro-glitches.
3. **Bloom pre-pass:** the canvas is drawn into a quarter-size canvas through `blur(2px)`.
4. **CRT pass** (WebGL1, one fragment shader), which also carries the off-angle camera.
   - Without WebGL, CSS overlays take over: scanlines, noise, vignette and a rolling band.

## CRT shader parameters (`render/crt.js`)

| effect | value |
|---|---|
| tube curvature | `uv = .5 + c·(1 + .028r² + .012r⁴)` |
| colour fringing | radial `.0016·d` plus an even **2 px** horizontal and **0.35 px** vertical misconvergence |
| soft focus | 20 % mix of a 4-tap 1.5 px blur |
| chroma smear | 16 % (NTSC-like colour bleed, luma kept) |
| glow | bloom texture ×0.42 plus an 8-tap wide halation ×0.5; overall 0.85 in cel eras, 1.1 in Rebuild |
| saturation | +10 % |
| scanlines | ~330 lines regardless of resolution; bright lines fatten |
| aperture grille | ±7 % RGB stripes |
| rolling bright band | +6 % |
| exposure flicker | ±1.75 %, with rare 7 % dips |
| film grain | luminance-weighted; cell = height/720 px |
| dust | rare specks |
| black lift and vignette | ×0.38 |
| gate weave | 0.03 % of the frame |
| line jitter | per scanline pair |

- The **CRT** button sets the effect amount to 0; the camera still works.
- **G** toggles glow.

## Camera (`render/camera.js`)

The 2D frame is texture-mapped through a 4-point **homography**: output uv → source uv. Outside the screen, the shader draws the monitor **bezel**:

| era | bezel colour |
|---|---|
| TV | teal |
| EoE, Rebuild | grey |

### Kinds

Yaw and pitch are in radians (0.9 ≈ 52°).

| kind | yaw | other | zoom |
|---|---|---|---|
| `ev` angled close-up | ±0.22–0.9 | pitch ±0.2 | 1.00–1.12 |
| `mon` whole monitor, bezel visible | ±0.32–1.0 | pitch ±0.16 | 0.92–1.02 |
| `tilt` dutch angle | ±0.1–0.45 | roll ±0.16–0.34 | 0.95–1.06 |
| `low` looking up at a monitor from below and to one side | ±0.45–0.95 | eye level near the lower edge (`fy` 0.72–0.82, image shifted down by `oy`), stronger perspective (`D` 1.3–1.6) | |
| `dash` push-in on part of the monitor wall | ±0.15–0.5 | | 1.2–1.45 |

- **How oblique:** the owner asked for steeper angles (2026-12-10). The upper limits went from 0.42 / 0.5 / 0.62 (`ev` / `mon` / `low`) to 0.9 / 1.0 / 0.95, about 52–57°. Near the top of the range, the far side of the panel is about half the height of the near side. The near side spills past the top and bottom of the frame, and the far side ends at the bezel with black beyond it. About 82–90 % of the panel stays in shot.
- **Portrait screens:** an off-axis shot is a close-up on one element of the screen, aimed by `render/focus.js` (a copy of the scene made from the same random state, drawn small at three moments; the busiest compact area that stays on screen), zoomed 1.75–2.3× (about a quarter of the screen in view) with a dutch angle and/or a wide lens, then fitted so no edge of the frame leaves the screen (`DECISIONS.md`, Portrait close-ups).
- **Straight on:** `FLAT` in `app.js` lists the scenes never shot off-angle: title, seele, tree, sysboot, and every original screen (owner, 2026-12-11). A scene's own camera request is ignored for them too, and the portrait close-ups come from the same choice, so they never get one either.
- **Free cam** (`ui/freecam.js`, owner, 2026-12-11, flown like a first-person camera since 2026-12-12): the values live in `GL.free.a` (`render/crt.js`): a position `x, y, z` in screen heights (the screen is the plane z = 0, centred on the origin, x right, y up; the camera stays at z ≥ 0.02), `yaw` (right), `pitch` (up, ±89°) and `roll` (clockwise; the picture turns the other way) in radians, and `fov`, the lens across the frame's height in degrees (8–120; straight on at z 2.2 with 25.6° frames the screen exactly, as the shots do). While `GL.free.on` the CRT pass draws it in place of the scene's shot (`GL.cam`) through `freeH` (`render/camera.js`): each pixel's ray is met with the screen's plane, so it holds however near the camera comes and wherever it looks; a ray that runs parallel to the plane or away from it has w ≤ 0 and the shader draws it black, past the bezel. Before drawing, the pass calls `GL.free.step`, which moves the camera by the keys held down, and on a touch screen by the pad's thumb stick (as far as it is pushed) and tilt buttons, over the real time since the last frame (so it moves while the show is paused): W/S along the line of sight, A/D level sideways, R/F plumb, at 0.7 of its distance from the nearest point of the screen per second (×3 with Shift), so it closes on an element smoothly; Q/E roll at about 70° a second. While it is on, `core/canvas.js` `setSharp` draws the 2D canvas finer than the screen (up to 8.3 MP, the 4K budget, and 3×) while the CRT pass's own canvas stays at the screen's resolution, so the scanlines, grille and grain keep their size.
- **The view** (2026-12-12): a close-up would still magnify the canvas's pixels (at 18× a stroke turned into blocks, and the CRT's fringes and line jitter into stair-steps), so the canvas holds only the part of the screen the camera sees, magnified to fill it. Before each frame is drawn, `glView` (`render/crt.js`) takes the shot's homography (the free cam's, or a scene shot's: a portrait close-up gains from it too), finds the part of the screen in the frame (`viewBox` in `render/camera.js`: the screen's square cut by the frame's four edges through the inverse homography, plus a 3 % margin for the curvature and the blur and glow taps) and sets it as the view (`setView`): the root transform becomes `VM = [VZ, 0, 0, VZ, −VX·VZ, −VY·VZ]`, VZ canvas pixels per CSS pixel. The scenes lay out in CSS pixels as before and are drawn at the view's resolution, sharp at any distance. The shader moves each screen point onto the canvas (`vw`) before sampling; its weave, line jitter, fringes, blur and glow are measured on the canvas, so they keep their size on screen, and only the screen's edge and the bezel stay where they are on the screen. A new view makes the scenes draw their caches again, so while the camera moves the view is a fifth larger than the shot and held until the shot leaves it or its resolution falls under 3/4 of the shot's; a moment after the camera stops it closes in on the shot. `?view=0` keeps the whole screen on the canvas (the old way) for comparison. Test URLs pin it with `?free=x,y,z,yaw,pitch,roll,fov` (angles in degrees).
- **Wide windows:** for windows wider than 16:9, `camH` moves the camera back (`D` × aspect ÷ 16:9). Without this, the near edge of an ultrawide panel would reach the camera at the steepest angles. The nearest corner stays at least 40 % of the camera distance away at every aspect ratio.
- **Testing:** `?cam=ev&yaw=0.9` (or `tools/shoot.mjs --cam ev --yaw 0.9`) pins how oblique a shot is; the side stays random.
- With `low`, the bottom stays level and everything above it converges toward the far side. This matches the internal-battery timer shot.
- **Stationary:** the user asked that the camera never pans or zooms. The angle is chosen once per shot, and only film gate weave (~1 px) moves.
- **When it's used:**
  - About 30 % of events (except title, SEELE, tree, sysboot) get `ev`, `ev`, `low` or `mon` at random.
  - Monitor walls get `dash` 20 % of the time.
  - Some scenes set their own:
    - `deleted` → `mon`
    - `bloodtype` → `tilt`; `coolant`, `warnbig`, `atproject`, `hexemerg`, `levelwall` draw their own perspective or tilt and set `cam: null`
    - `battery` → random from `low`, `low`, `ev`, `mon`, `tilt`, or flat

## Eras and palettes

| era | a (main) | b | g | r | w | c |
|---|---|---|---|---|---|---|
| tv | #ff7b00 | #ffc21a | #4dffb0 | #ff1e0f | #fff4e4 | #3d8bff |
| eoe | #ff3a1a | #ff9a1a | #3dffa0 | #ff0f28 | #fff1ea | #5aa0ff |
| rb | #ff6a1a | #36f0ff | #a4ff40 | #ff2058 | #f2f6ff | #a070ff |

- `A(key, alpha)` returns an era colour; `CEL()` is true for tv and eoe, which use flat cel styling.
- The era changes by itself, quietly, on about one scene change in five (`shiftEra` in `app.js`); the settings no longer choose or announce it (2026-12-11). Capture URLs pin it with `?era=`.

## Drawing conventions

- **Two-cel flashing:** `flip(t, hz)` is a hard boolean toggle. Use it, not alpha fades, for anything that "blinks" on the anime monitors.
- **Design space:** `DS()` sets a letterboxed 1600×900 coordinate space; call `X.restore()` after. Full-screen events are easier to lay out this way.
- **Label boxes:**
  - `lbox(text, x, y, size, colourKey, filled, align, bg)` draws a one-line outlined label.
  - `mbox([[text, scale], …], x, y, size, key, align, filled)` draws a stacked callout.
- **Other primitives:**
  - `seven()` draws seven-segment counters.
  - `chevrons()` and `stripes()` draw hazard bands.
  - `hexP()` draws hexagon paths.
  - `ruler()` draws tick scales.
  - `scribble(seed, …)` draws a full noise tangle: the psychograph flashes, a new seed on every flash.
- **Fonts:**

| helper | font |
|---|---|
| `FB` | heavy condensed |
| `FC` | narrow |
| `FT` | readout |
| `FV` | terminal |
| `FM` | Mincho |
| `FX` / `FF` | choose by CJK content |

- **Text:** `T` fills a line, `TS` fills it over an outline. `TI` takes `T`'s arguments plus an outline width last, and draws the line as a cached picture placed on whole device pixels. Use it for large words that stay the same for many frames (titles, headers, status bands). The GPU caches glyphs per size, and at 4K a board of big words at a dozen sizes overflows that cache, so the frame rasterises every glyph again (restraint's ending cost 11 ms a frame, its 1% low 68 fps). Changing numbers stay on `T` or `seven()`. Outlined text (`TS`, `strokeText`) is never cached by the browser, so a screen full of it is set once into a layer (`sysboot`).

## Reference material

- `screenshots\` in the reference folder outside the repo: 173 frames grabbed from the reference videos.
- `videos\` in the same folder: four reference compilations. Per-scene notes are in `docs/VIDEO-ANALYSIS.md`.
- `docs/SCENES.md`: which scene implements which reference.
