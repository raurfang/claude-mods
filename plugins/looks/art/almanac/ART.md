# Pixel Almanac art direction

A 16-bit countryside behind the conversation pane, one scene per season, each in four parts of the
day for light mode and for dark mode. Every scene comes out of `generate.py`:

```bash
uv run --with pillow python plugins/looks/art/almanac/generate.py
```

It writes `previews/<season>-<light|dark>-<part>.png` (1x, for review, not committed) and
`looks/pixel-almanac/scenes/<season>.svg` (the SVG sources the mod draws; then run
`node plugins/looks/scripts/build-bundled.mjs`).

## Where the pixels come from

- Trees, bushes, crops, the snowman, clouds and the moon are image-model pixel art
  (gpt-image-2.5-flare through impeccable's `generate-image`, 2026-11-19), one image per
  season and side, each with `autumn-right` as its style reference. The prompts are in
  `prompts/`. Each image was snapped to a true grid with the pixel-art skill's
  `snap_to_grid.py --step 16 --repair` and the season's palette; the model drew 11 px blocks,
  cell purity 93-99%. The snapped results are `assets/*.png`, one art pixel per pixel.
- To redo an asset: generate on flat `#FF00FF`, snap with the season's palette, look at it at
  8x, then replace the file in `assets/`. Never shrink a model image any other way.
- The ground, fence, sky, suns, stars, particles and the snowman's hat are drawn in `generate.py`: straight lines and single
  pixels come out cleaner from code.

## Where it shows

- The scene's box is the whole window; the sidebar is opaque and covers about its left 29%. The
  glass is clear (`glass: { blur: 0, opacity: 0 }`), so the scene shows at full strength behind
  the conversation pane, and the app's page colour shows through its sky above the bands. Chosen by eye on
  2026-11-19 over a 70% tint, which left the scene at about 30% and muddied night colours.
- The middle of the pane holds the transcript and the bottom-centre the prompt box (opaque). The
  subject lives at the left and right edges and along the bottom.
- Three layers (and in winter the snowman's hat, pinned right), each a nested `<svg>` with `viewBox="0 0 512 288"` and `slice`, pinned left
  (`xMinYMax`), centre (`xMidYMax`) and right (`xMaxYMax`). All three scale by the same factor, so
  one art pixel is the same size in each; the root has no viewBox (user units are CSS pixels).

## The look

- **Canvas** 512x288 art pixels. At a typical pane one art pixel is 3 to 5 CSS pixels; a big
  tree is about 85 art pixels tall, under a third of the pane.
- **Light** from the top left for everything. Ramps are dark to light, 3-4 steps, hue-shifted:
  shadows lean toward plum or blue, highlights toward yellow.
- **Outline**: 1 px, the darkest step of the object's own ramp, never black.
- **Projection**: side view, ground at the bottom. Far hill lighter and less saturated than the near
  ground.
- **No translucency**. The dark mode's night colors are separate solid colors, worked out from the day ones in
  HSV (hue kept, saturation x0.75, value x0.55 + 0.06), then a fixed 15% blend toward moonlit
  blue `#3a4a7a`. Rotating the hue toward blue flipped golds to green or red, since gold sits
  opposite blue on the wheel. Emissive things
  (moon, stars, fireflies) keep their own colors. Every colour is a CSS class, and each part of
  the day restyles the classes, so the paths are not duplicated.

## Per season

| Season | Ground | Trees | Crops | Particles |
| --- | --- | --- | --- | --- |
| spring | fresh green | green crowns, pink blossom | tulip rows | pink petals |
| summer | deep green | dark green crowns | wheat and sunflowers | butterflies by day, fireflies by night |
| autumn | olive gold | orange, rust and gold crowns | pumpkins | falling leaves |
| winter | snow | bare branches with snow | a snowman | snowflakes |

The snowman stands in the right corner, mirrored to face the page. Left of the trees, where the asset has
him, the message box covered him and took his clicks (a 1000 x 662 window, 2026-12-27). A click puts his
top hat on or takes it off, and the snow falls on (`TAP_CSS` in `../pixelsvg.py`).

## The parts of the day

| Part | Light mode | Dark mode |
| --- | --- | --- |
| morning | the sun up on the left, a peach glow | a rose glow, the moon, a few glints |
| day | a cloud, clear sky | a cloud, a blue glow |
| evening | the sun low on the right, an amber glow, a cloud | a plum glow, glints, fireflies in summer |
| night | lilac sky, the moon | clear dark sky, the moon and stars, fireflies in summer |

- The mod picks the part by the local hour (`hooks/lib/daypart.ts`, hours per season) and puts its name on
  the root as a class. It never changes the mode. With no class, as in the library's gallery, light mode is
  the day and dark mode the night: how the scenes were before 1.3.0.
- `TINT` holds one light per mode and part, applied to every colour that is no light source. `SKY` holds the four
  bands of the glow, `SHOWN` what stands in the sky. The rules for the parts of light mode sit in
  a `prefers-color-scheme: light` query: outside one they would win over the plain rules of the dark night.
- The glow is flat bands with seven rows of dots at each edge. Full dithering took a scene to about
  120,000 characters; the app takes 131,072, and spells a still scene out about 4,000 longer.
- The transcript lies over the glow, so `generate.py` stops when the muted text has a contrast under 4.5 on a band.
- Nothing large in the sky behind the transcript: with transparent panels it fights the text. The cloud,
  the moon and the suns keep to the sides.

## While Claude waits for the person

A window from a 16-bit game says YOUR TURN in the top right, the same in every season and part of the day. Its arrow
asks for the button: it bobs one pixel, 0.9 s a turn, and the scene moves on around it. The window has the
colours of the look's message windows (`hooks/flair/pixel-almanac.ts`), light or dark with the mode.
It hangs above the evening sun, and keeps to the free margin at the right of the transcript.
Checked on 2026-12-29 in Chromium with the scene code of Claude.app 20.3155.1, in both modes. Not seen in the app yet.

## Motion

- CSS keyframes with `steps()`, so every move is whole art pixels. Slow: a falling leaf moves
  one pixel about every 0.3 s, a snowflake every 0.4 s, a cloud every 4 s.
- Each part of the day is a new drawing, which starts CSS animations over, so every season's delays subtract
  `--t` (`TAP_CSS`) and the leaves and flakes fall on from where they were.
- Under reduced motion the desktop removes the animation, so each particle's markup position is a
  resting place that reads as a still frame (a leaf mid-fall, a firefly lit).
