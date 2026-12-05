# Spore Buddy art direction

Five mushroom people, one per model family, animated frame by frame as pixel art.
Every sheet comes out of `generate.py`, the one entry point. All five species are
drawn from hand-fixed key grids in `art/keys/` (see "Key grids" below). The
procedural drawing code still in `generate.py` no longer draws a sheet: it is what
`cut_keys.py` cuts a species' rest frame from. A change to the look is a change in
`art/keys/`, followed by a rerun:

```bash
uv run --with pillow python plugins/spore-buddy/art/generate.py
```

It writes:

- `art/sheets/<species>-<mood>.png`: native size, one frame after another.
- `hooks/pet/art/sheets/<species>.generated.ts`: the same sheets as SVG paths.
  Each species file in `hooks/pet/art/` (such as `fly-agaric.ts`) imports its own.

It then checks every species (`art/test_art.py`): every pixel opaque or empty and
in the palette, nothing drawn on the top row (an effect there loses its outline),
the body closed (no outline holes, no hand joined only through outline), and every
frame identical to the approved one in
`art/keys/approved.json`. After a deliberate change, look at the new frames and
approve them with `generate.py --approve`.

`mascotSvg(species, look)` in `hooks/pet/art/index.ts` turns a sheet into the `Svg`
source. The model and effort that pick the species and pose are read in
`hooks/pet/choose.ts`, which the art never touches.

## The look: lantern-lit pixel folk

- **Frame**: 48x32 art pixels, drawn at 96x64 CSS pixels (2x). The body stands at
  x 6-32. The right-hand columns hold the lantern, the z's and the spores.
- **Outline**: 1 px, plum `#2a1a2f`, never black. It keeps the silhouette on a light
  page. On a dark page the bright fills carry the shape, and plum reads softer than black.
- **Light**: one source, top left, for every species. Ramps are hue-shifted: shadows
  lean toward plum, highlights toward butter yellow. Every mushroom looks lit by
  the same warm lantern.
- **One family**: all five share one body and one face. The cap or ball is the only
  thing that says which species it is.
  - A barrel stem with a slight belly and two toes (a 2 px gap at the bottom).
  - Eyes 2x3 px, four pixels apart, each with a white catch light in the top-left corner.
  - Pink cheeks, and a 4 px smile. The blush is solid: one fixed colour per skin
    tone it sits on (the old 45 % blend of `#ff5f8a`, baked in), so a cheek on the
    shaded side is darker, as before, with no translucent pixel.
  - Stubby 2x2 arms.
- **Motion**: a few drawn key poses, moved by whole pixels and
  held for whole frames. Nothing is rescaled per frame, so the outline, the shading
  bands and the spots stay on the same pixels while a part does not move.
  - Keys: rest, breath in and out (a body row more or less), an anticipation
    squash, a bolder landing squash, a take-off stretch, an air pose with the arms
    up, and a pose holding the lantern. Squash and stretch are 1-4 px, never a scale.
  - Anticipation and landing squash are each held 2 frames; the apex is held 2; a
    1 px rebound follows the landing.
  - The cap is its own layer and lags the stem by one frame: on take-off, on every
    breath and on each bob of the lantern float.
  - A lean (drowsy) is whole rows moved sideways, 1 or 2 px, the legs fixed.
  - The ground shadow is one solid colour and steps narrower as the mushroom rises
    (14, 12, 10, 8, 6 px). `#4f4054` sits between the two page colours in
    lightness, darker than `#ece8e0` and lighter than `#1e1b22`, so it reads on
    both. Lighter end pixels were tried and dropped: on the dark page they were the
    brightest part and made the shadow read as a slab. No translucency means no
    shadow can look soft on both pages; this is the compromise.
  - Frames step discretely (`calcMode="discrete"`), so nothing smears between poses.

### Species

| Model | Species | Silhouette | Palette | Texture | What glows at xhigh/max |
| --- | --- | --- | --- | --- | --- |
| Opus | fly agaric | wide dome | red to plum, cream spots | seven warts, shaded lower right | the cream gills under the rim |
| Sonnet | chanterelle | funnel, wavy rim, hollow top | apricot to rust | false gills running down into the stem | the ridges |
| Haiku | puffball | a ball, no stem | bone white | warts in a staggered grid, a pore on top | warts and pore |
| Fable | morel | tall tapering egg | tan ridges, brown pits | honeycomb from a staggered lattice | the pits, in amber |
| any other | button | small plain dome | warm grey | a few rim fibres | the pinkish gills |

The puffball also puffs a cloud of spores out of its pore on every landing. On each
tool call a one-shot sheet (`puffball-tool-call.png`) plays once in a second `Svg`
laid over it, while the pet's own loop keeps running underneath. The puff is drawn
from the pore of a puffball at rest. `generate.py` also writes where the pore is in
every frame of every mood (`PORES`), and `puffSvg` moves the puff to the pore of the
frame the loop has reached. Inside the loops a puff rises from the pore where it was
released (the ball hops on without it), sits behind the ball, and climbs only 5 px,
so it never reaches the top row of the frame.

### Moods

The model picks the species. The effort level picks the pose while Claude works.
Between turns (`look.isAwake` false) every species plays its `asleep` sheet, or
`lantern-nap` after an xhigh/max turn (`moodOf` in `hooks/pet/art/index.ts`).

| Mood | When | Frames | fps | What happens |
| --- | --- | --- | --- | --- |
| asleep | idle, between turns | 32 | 8 | one slow breath per loop, head tilted: breath in held 13 frames (a body row more, the cap up 1 px as one block, a frame behind the stem), the rest frame between, breath out held 15; two z's rising on 4-frame steps; a hollow bubble (rim, catch light, sheen) swells on the breath out, clear of the eyes and of the ground row |
| drowsy | low effort | 32 | 8 | leans from the feet in held steps (0, 1, 2 px either way, 3-5 frames each), eyes half shut; nods off for 4 frames and jolts awake once per loop; z's |
| hop | medium, or no effort seen yet | 26 | 12 | two hops (anticipation 2, take-off, rise, apex 2, fall, landing squash 2, rebound); glances left, then right, and blinks between them |
| bounce | high effort | 21 | 16 | three high hops (6 px) back to back, the landing squash held 2; sparkly eyes in the air; spores on fixed tracks from 2 px above the cap at rest |
| lantern | xhigh, max | 32 | 16 | floats 1-3 px, bobbing in held steps, the cap a frame behind; gills glow in two solid steps; glowing spores; a lantern on a stick swings between three fixed positions held 4 frames; its light is a few solid glint pixels and a two-colour pool on the ground |
| lantern-nap | idle after an xhigh/max turn | 32 | 8 | the `asleep` loop, with the lantern set down beside it, turned low: its flame always shows two warm pixels and its frame is the lit metal, so it reads on the dark page; its side glints are on for half the loop |

Every species plays the same timings. The capped ones share one implementation
(`keys/capped.py`); the puffball has its own, with the same steps.

### Hover

On the desktop the face reacts while the pointer is over the pet. Asleep (`asleep`,
`lantern-nap`) it peeks: the closed eyes open under the heavy lid of the drowsy face,
the mouth stays as it was and the z's and the bubble go on. Awake (`drowsy`, `hop`,
`bounce`, `lantern`) it is delighted: sparkly eyes and the open grin, with no blink,
half-shut eye or nod while hovered. The body, the glances, the holds and every effect
stay as they are. The pet is not drawn bigger or brighter: a face is the one part
that reads at 2x, and a glow would need translucency.

- `faces.HOVER` maps each mood to `PEEK` or `DELIGHT`, which turn the eyes and mouth a
  frame asks for into the hovered ones. `keys.hover_sheets(mod)` draws a species'
  moods again through them.
- `generate.py` keeps only the pixels where a hovered frame differs from the plain
  one (`art/sheets/<species>-<mood>-hover.png`) and writes them as the sheet's
  `hover` paths, 400 to 2,300 characters a sheet.
- `mascotSvg` lays them over the plain paths inside the same sliding strip, so they
  are always on the frame the loop is on, and a `<style>` rule shows them only on
  `svg:hover`.
- An overlay can repaint a pixel but not empty one, so a hovered frame must fill
  exactly the pixels its plain frame fills. `test_art.py` checks that, runs the
  palette and top-row checks on the hovered frames, and pins them in `approved.json`
  as `<mood>:hover`.

### Hearts

The Pet button sends up hearts, the same for every species and mood: one outlined
heart (7x6) and two small ones (5x5) rise from beside the cap, right of the body
(x 33-47), in the columns the z's and the lantern use. Each rises 1 px every 2
frames and sways 1 px every 3, and is gone after its last frame instead of fading.
16 frames at 12 fps; frame 15 is empty.

- Pink `#ff5f8a` (the cheek colour), a catch light `#ffb3c6` top left and a shadow
  `#c9386a` bottom right, in the shared plum outline. On the dark page the fill
  carries the shape, as with the bodies.
- `keys/effects.py` holds the grids and the timeline (`HEARTS`, `hearts()`);
  `generate.py` writes `art/sheets/hearts.png` and `hooks/pet/art/sheets/hearts.generated.ts`.
- `heartsSvg` in `hooks/pet/art/index.ts` plays the sheet once in its own Svg over
  the pet, so the pet's loop keeps running under it, as with the tool-call puff.
- `test_art.py` checks the palette, the top row, the outline and the empty last
  frame, and pins the frames in `approved.json` as `effects` / `hearts`.
- The terminal shows a pink `♥` beside the face for the same 1.3 seconds.

## Monsters

The boss fight puts code-review findings next to the pet as pixel monsters, one
kind per category of finding. The fight's rules, drawing code and generated
sheets live in `hooks/fight/` (`rules.ts`, `art.ts`, `demo.ts`, `art/`). They are drawn the way the pets are: key grids in
`art/keys/monsters.py`, one character per art pixel, composed by whole-pixel
offsets, `calcMode="discrete"`, no translucent pixel.

- **Frame**: 16x16 art pixels. The same drawing is shown at zoom 2 (small, 32 CSS
  px), 3 (medium, 48 px) and 4 (the boss, 64 px, the band's full height). This is
  the one exception to one pixel scale per set, on purpose: the boss's chunky
  pixels are the joke. The ground shadow lies on row 15, the row the pet's shadow
  lies on when both stand on the band's ground line.
- **Shared with the pets**: the 1 px plum outline `#2a1a2f`, light from the top
  left, hue-shifted ramps whose shadows lean plum, the ground shadow `#4f4054`
  (a flat line 2 px in from the body's edge on each side), and the face colours of
  `faces.LEGEND`: plum eyes with a white catch light in the top-left corner, the
  dark mouth. Eyes are 2x2, not the pets' 2x3, to fit a 16 px face.
- **Line art**: antennae and legs are 1 px lines in a mid colour of the kind's
  ramp, not plum. A plum line with no fill beside it vanishes on the dark page.
- **One ramp per kind**, each read on `#ece8e0` and on `#1e1b22`:

| Kind | Finding | View | Ramp |
| --- | --- | --- | --- |
| beetle | correctness, security, bugs | front: a domed shell split down the middle, the face on the head under it | dark violet-blue, a teal sheen top left |
| snail | efficiency | side, facing the pet; marches off facing right, the light still top left | ochre spiral shell, grey-green body |
| ghost | test coverage | front, floating 2 px off the ground | bone white, lilac shadow |
| slime | anything else | front, a dome on the ground | lime |

### Sheets

| Sheet | Frames | fps | What happens |
| --- | --- | --- | --- |
| idle | 2 | 2 | a breath or a bob: the beetle and the snail twitch their antennae, the ghost bobs 1 px, the slime grows a row |
| hit | 3 | 5 | a 1 px recoil away from the pet, first in the palette's white (outline kept), then in colour with the eyes shut; the last frame is idle frame 0, so the sheet ends on the idle pose |
| knockedOut | 6 | 6 | played once: a squash (2 rows shorter, 1 px wider, eyes shut), two frames of stars circling the head, a poof, three small puffs, an empty last frame |
| march | 2-4 | 4-8 | a walk cycle in place; the travel is an `animateTransform` translate in the fight's TS, not baked into the frames. The beetle steps its legs, the snail's body slides forward under its shell, the ghost leans into the march, the slime hops |

The squash, the stars, the poof, the flash and the shadow are shared, placed from
the bounds of each kind's own grids (`monsters.bounds`), not from typed offsets.

### Hover (the vector variant)

While the pointer is over a monster its face changes: the beetle, the ghost and
the slime bare their teeth, the snail flinches with its eyes squeezed shut. Like
the pet's hover, only pixels already drawn are repainted, never emptied: the
pixels a face change repaints have their own characters in the grids (`t`, `u`
for the teeth, `c`, `e` for the eyes' upper row), so a hovered or eyes-shut frame
is the same grid drawn with a few legend entries swapped.

### Output and checks

`generate.py` writes `art/sheets/monster-<kind>-<sheet>.png` and
`hooks/fight/art/monsters.generated.ts`: per sheet, the SVG paths (`svg`, and on
`idle` the hover layer `hover`) and three base64 PNGs, one per zoom, pre-scaled by
nearest neighbour to zoom x 2 image pixels per art pixel, for the png variant
(`userConfig.monsterArt`). Each `svg + hover` and each PNG wrapped in an `<image>`
stays under the 131,072-character `Svg.source` cap; the largest is a few thousand
characters.

`test_art.py` checks every kind and sheet: every frame 16x16, every pixel opaque or
empty and in the monster palette, the shared face colours or the shadow; the body
closed in the idle, hit and march frames (the antennae and legs left out); the
last knockedOut frame empty; the last hit frame equal to idle frame 0; the hovered
idle frames filling exactly the plain ones' pixels. The frames are pinned in
`art/keys/approved.json` as `monster:<kind>`, one entry per sheet plus
`idle:hover`, and approved with `generate.py --approve` like the pets'.

## Limits it is built for

- Desktop draws the band's mascot with `Svg` and `isInteractive`. That mode scrubs the
  markup first: no `<image>`, no links other than `#...`, and a frame policy of
  `img-src 'none'`. So a PNG inside the SVG draws nothing there. Each sheet is SVG
  paths instead: one stroked path per colour, a 1-pixel line per run of pixels, in
  art-pixel units.
  - Image mode (no `isInteractive`) has no scrub, so it would draw a PNG, and it runs
    SMIL too (`docs/research/desktop-svg-compatibility.md`, measured 2026-11-21 on
    Claude 6.6395.1). The pet has not been tried that way: how image mode handles a
    redraw, and so the frame estimate below, is not measured.
  - `animateTransform` slides the strip left one frame at a time, and the outer
    `viewBox` crops it to one frame. It runs in both modes. Animating `x` on a
    nested `<svg>` did not step frames in Chromium, so the strip is a `<g>`.
  - `Svg.source` is capped at 131,072 characters; `generate.py` fails a sheet over
    it. No sheet has a translucent pixel, and all stay far under: the largest,
    the morel's lantern loop, is about 59,000 characters. (`svg_paths` still merges
    translucent pixels to 4 bits a channel and 16 alpha steps, for any that return.)
  - `shape-rendering="crispEdges"` keeps each art pixel a hard square. At the band's
    2x zoom an art pixel is 2x2 CSS pixels.
  - The PNGs in `art/sheets` are for looking at the art; the mod does not use them.
- Hover needs `isInteractive`: image mode gets no pointer, so `:hover` never fires
  there (`docs/research/desktop-svg-compatibility.md`). The reaction is a CSS rule in
  the source, so hovering changes neither `source` nor `alt`: no redraw from the mod,
  no reloaded frame, and the frame estimate below holds. While a tool-call puff's
  `Svg` lies over the pet (under a second), it most likely takes the pointer and the
  face goes back to plain for that moment (read from the layout, not checked in the
  app). The pointer is caught by the whole 96x64 box, not only by the
  drawn pixels. `begin="click"` is not used for petting: a click stays inside the
  frame and never reaches the mod, so the Pet button stays.
- The desktop keeps an `Svg`'s sandboxed frame across a redraw only while its
  `source` and `alt` stay the same. A change reloads the frame and restarts its loop at
  frame 0. So the pet's source depends on the species and mood alone, and its `alt`
  leaves out the speech line. The tool-call puff gets an `Svg` of its own.
- The frame the loop has reached is an estimate. `register.tsx` notes when the pet's
  current source was first drawn and counts frames from then. A mod reload, or the
  desktop rebuilding the band without a redraw from the mod (such as on a switch to
  another session and back), leaves that time stale until the mood next changes.
  Then a puff can start a few pixels off the pore. The loop itself does not jump.
- The terminal keeps the text faces from `terminalPet`, one per species, such as
  `(o.o)` and `{o.o}`.
  - `Image` draws pixels only in kitty, Ghostty and iTerm2 3.5+.
  - It needs several rows, which would make the terminal band taller.
  - The native sheets in `art/sheets/` are what a terminal version would use.

## Why seeded key grids, and not the alternatives

- **Not vector.** The previous mascot was a flat SVG. Pixel art gives the family more
  character at 48 px, and frame-by-frame animation goes past what a single SVG
  transform can do.
- **Not AI-generated raster.** 30 loops with about 860 frames have to share one body,
  one face and one light, frame for frame. Image models do not hold that consistency
  across a series. Their "pixel art" is also not on a real pixel grid.
- **Procedural geometry seeds hand-fixed key grids.** The procedural renderer drew
  every frame from shared geometry (a dome, ball, funnel or egg, shaded by one
  light), re-rasterizing it at fractional scales. The first frame looked right, but
  in a loop the outline steps, shading bands and spots landed on different pixels
  each frame and read as painted, then pixelated. Now that renderer draws the rest
  pose once, `cut_keys.py` cuts it into text grids, and every other key is drawn
  from those by hand, the way a pixel artist would in Aseprite. Frames only move and
  hold the keys.
  - What it costs: a proportion change (a wider cap) means redrawing each key of
    that part by hand, not changing one number. Colours stay one edit (the legend),
    and the face is shared by every species.
- **Not used for the art: the `impeccable` skill.** It directs UI design: pages,
  components, design systems. It does not draw sprites, so the critique was done by
  rendering contact sheets on light and dark grounds and adjusting from them.

## Key grids

All five species are drawn this way, one file each. Files in `art/keys/`:

- `compose.py`: `part`, `Frame`, the solid shadow, the family glow, `timeline`,
  palette checks.
- `faces.py`: the one face (eyes, blush, mouths) every species shares.
- `effects.py`: z's, sleep bubble, puff, spores, lantern with its glints and pool.
- `capped.py`: the six moods of every capped species (steps, holds, effects). A
  capped species describes how it differs in a `capped.Rig` and gets its sheets
  from `capped.sheets(RIG)`.
- `fly_agaric.py`, `chanterelle.py`, `morel.py`, `button.py` (capped) and
  `puffball.py` (one body, its own moods and the tool-call puff): grids, legend,
  `frame()` and the species' own deltas. `keys/__init__.py` finds every module in
  the folder that sets `SPECIES`; no list names them, so a new species is a new
  file and nothing else.
- `approved.json`: a hash per approved frame (written by `generate.py --approve`).

What each capped species changes through its `Rig` or its `frame()`:

- fly agaric: the reference; only its z's start a pixel further right
  (`zeds_x`), off the cap's shoulder.
- button: the fly agaric's stems in the white stem ramp, its own caps; a cap a
  pixel lower than its stem drops the cap's closing row (`OPEN`), so two outlines
  do not double up.
- chanterelle: the funnel sinks over the neck on the breath out; the z's start
  clear of its wide rim (`zeds_x`); the face moves with the rows under its eyes.
- morel: its own breath stems (`sleep_keys`); the nap tilts the rest cap 1 px as
  one block (`sleep_lean`) instead of a drawn tilted cap; it leans 1 px, not 2,
  while nodding off (`nod_lean`), so the neck step stays off the eyes; the bubble
  grows up from its low mouth (`bubble='up'`); the face stays put on every key,
  and its open mouth sits a row higher, since the row under it is the outline
  between the toes.

**The grid format.** `part(x, y, text)`: one character per art pixel, `.` for
transparent, and `(x, y)` the frame position of the grid's top-left pixel at rest
(the frame is 48x32; the body's centre line is the boundary at x 19, the row under
the feet is y 31). Each species has a `LEGEND` from character to `#rrggbb`. Pixels
that behave differently get their own character even when the colour is the same:
the puffball's warts and pore (`a`-`e`, `P`, `Q`) and the gills of the fly agaric
and the button (`h`, `i`, `j`) are what the lantern's glow repaints. That glow is
one family colour (`compose.glow`): each tagged colour mixed toward a warm gold in
two solid steps, toward a pale gold for colours already lighter than the gold.
The two steps follow the float (the brighter one while it is highest), each held at
least 4 frames. The morel and the chanterelle have no palette swap: a textured cap
recoloured whole turned to mush (the morel's honeycomb) or to shimmering pale bars
(the chanterelle's ridges). Each has a `LANTERN_CAP` instead, one fixed key held for
the whole loop, with only the flank facing the lantern lit (the morel's pits there
`P`-`S`, the chanterelle's right flank `y`, `z`). Rule for any species: the glow
never changes body pixels between frames except by the whole-pixel float, or by at
most two fixed glow keys held 4 frames or more. In a face, `k` is the blush: the
solid cheek colour for the skin under it.

**Composing a frame.** `Frame.stamp(part, legend, dx, dy, rows)` lays a grid at its
rest position moved by whole pixels; `rows`, if given, maps a frame row to an extra
sideways shift, which is how a lean is made. A species' `frame()` stamps, in order:
the body (or stem), the face at its anchor on that key, the cap, the shadow, then
effects with `only_empty` where they must not cover the body. Holds come from
`timeline((hold, value), ...)`. A capped species is two layers: the cap has a window
of `.` under its rim where the stem shows between the gills, and the stem carries
two hidden rows above its top, so a cap a pixel above or below its stem never
opens a hole. The hidden rows are what a cap a frame behind its stem shows, so they
are drawn as the cap's underside, not as the stem's shadow: gill stripes (fly
agaric, button), the funnel's foot (chanterelle), the cap's rim colours (morel).
Drawn as shadow they showed as a dark collar for one frame. Where a lean moves two
neighbouring rows by different amounts, `stamp` closes the step with an outline
pixel, so the silhouette never opens.

**Rules the grids keep.** 1 px plum outline, no doubled outline pixels and no new
L-corners (the armpit joints of the old frame 0 are the only ones); outline runs
that shrink steadily toward 45 degrees; at most about four colours per material; no
translucent pixel anywhere; spots, warts and texture are drawn into each key, not
recomputed; hands touch the body through a fill pixel, not only through the outline,
or they float on a dark page. Frame 0 of the asleep, hop and drowsy loops is the
procedural frame 0, cut by `cut_keys.py`, pixel for pixel, with these deliberate
exceptions (effects aside):

- the hands join the stem through one fill pixel each where the old frame joined
  them only by outline: the fly agaric's and the button's nap, the chanterelle's
  rest and nap, the morel's rest (row 29). Two pixels each.
- the morel's nap tilts the standing cap 1 px as one block, where the old frame
  sheared it, so its honeycomb stays the standing one.

`test_art.py` checks both on every build, in body-only frames: no fill pixel next
to transparency without an outline pixel between, and no small piece of fill
joined to the rest only through outline.

**Porting a species** (one agent, one file):

1. `uv run --with pillow python plugins/spore-buddy/art/cut_keys.py <species>`, and
   again with `asleep` and `lantern`. Paste the legend and grids into
   `art/keys/<species_with_underscores>.py`. Set `SPECIES = '<species>'`.
2. Give a capped species' stem its two hidden rows and its sides under the gills.
3. Draw the other keys from the rest grids by hand: breath in and out, the two
   squashes, the stretch, the air pose. A capped species copies the structure of
   `fly_agaric.py`: `KEYS`, `CAP_DROP`, `frame()`, `glow_legend()`, a
   `RIG = capped.Rig(frame, HAND, ...)`, `sheets()` and `PALETTE`. A single body
   copies `puffball.py`. `pores()` and `tool_call()` are only for a species that
   puffs on tool calls.
4. Look at every key at 16x on `#ece8e0` and on `#1e1b22`, single frames or short
   strips, and fix pixels until it holds up.
5. Run `generate.py`. It fails with "not approved yet" for the new species; check
   the frames, then run `generate.py --approve`, and commit the grids, the sheets,
   the generated TypeScript and `approved.json` together.

## Prompts for concept art (ChatGPT Pro, Gemini Pro)

Use these to explore a different direction or a new species. They give a reference
to redraw from, not sprites to drop in.

To use a result:

1. Find the art-pixel size of the image (the width of the thinnest outline run).
2. Snap every image pixel to the nearest palette colour first, then reduce each
   art-pixel cell to the colour that appears most often in it. Do not downscale with
   a resampling filter or let a quantizer choose: Pillow's `quantize()` dithers by
   default, so pass `dither=Image.Dither.NONE` if you use it.
3. Redraw what you like as key grids in `art/keys/` (shape, proportions, texture),
   following "Key grids" below.

### Family model sheet

> Pixel art character model sheet, five tiny mushroom people standing in a row on a
> plain flat light background, each 32 pixels tall on a strict pixel grid, no
> anti-aliasing, no gradients, 1-pixel dark plum outline (#2a1a2f). All five share
> the same body: a short cream barrel-shaped stem with a slight belly, two stubby
> toes, tiny 2x2-pixel arms, a face on the stem just under the cap with two 2x3-pixel
> black eyes four pixels apart, each with one white highlight pixel, pink cheeks and
> a small smile. Only the caps differ: (1) fly agaric, wide red dome with cream
> spots; (2) chanterelle, apricot-orange funnel with a wavy rim and ridges running
> down the stem; (3) puffball, a round bone-white ball with tiny warts and a pore on
> top, no stem; (4) morel, tall tapering tan honeycomb cap; (5) plain warm-grey button
> mushroom. Single light source from the top left, hue-shifted shading (shadows toward
> plum, highlights toward butter yellow), 4-5 colours per material. Cosy, readable at
> very small size, original style, not in the style of any existing game.

### One species, animation strip

> Pixel art animation strip, 8 frames in one row, of a tiny fly agaric mushroom
> person (red dome cap with cream spots, cream barrel stem, face on the stem, 2x3-pixel
> eyes with a white highlight, stubby arms), each frame 48x32 pixels on a strict grid,
> 1-pixel dark plum outline, no anti-aliasing. Frames: standing, crouching (squashed
> wide), take-off (stretched tall, arms up, mouth open), rising, peak with the cap
> lifting a pixel off the stem, falling, landing (squashed wide, cap pressing down),
> recovering. A small soft shadow on the ground that shrinks as it rises. Same
> character proportions in every frame. Plain flat background.

### Max-effort pose

> Pixel art, a tiny mushroom person 32 pixels tall floating a few pixels above the
> ground, holding a short wooden stick over its shoulder with a 5x6-pixel brass
> lantern swinging from the tip, warm light pooling on the ground beneath it. The
> gills under its cap glow soft yellow, and a thin stream of glowing spores rises from
> the cap. 1-pixel plum outline, single top-left light plus the lantern's glow, strict
> pixel grid, no anti-aliasing, plain dark background. Shown twice: on a light
> background and on a dark one.

### Notes for both tools

- Both drift off the grid. Ask for "strict pixel grid, no anti-aliasing" and check
  by zooming in.
- Ask for one character per image when consistency matters more than comparison.
- Give the palette hex values in the prompt. Without them both tools wander toward
  saturated defaults.
