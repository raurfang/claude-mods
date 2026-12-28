# Night Drive art direction

A synthwave horizon along the bottom of the window: a striped sun setting at the right edge behind
pixel mountains, a perspective grid floor running toward the viewer, two palm silhouettes by the
sun. Dark mode is the night drive; light mode is the same road at dawn.

```bash
uv run --with pillow python plugins/looks/art/night-drive/generate.py
```

It writes `previews/{dawn,night}.png` (not committed) and
`looks/night-drive/scenes/drive.svg` (then run `node plugins/looks/scripts/build-bundled.mjs`). Shared code is in `../pixelsvg.py`.

## Where it shows

- At the bottom, not along the top band the design card first named: with clear glass the top
  of the pane is where the newest transcript text sits, and the bottom holds the composer.
- Horizon at y 226 of 288. The sun and palms pin to the window's right edge (`xMaxYMax`), the
  floor and mountains to the centre (`xMidYMax`). Stars, night only, pin right and at 31%.

## The look

- Drawn in dawn colours; `NIGHT` maps each to its night colour, so both modes are designed:
  teal grid on near-black violet at night, lilac on lavender at dawn.
- Magenta is the theme's accent and never appears in the scene. The sun runs yellow to pink, the
  ridge rim is warm orange.
- Pixel-crisp: the sun is stepped bands with gaps that widen toward the horizon, no glow.
- Mountains are peaks joined by straight slopes; a per-pixel random walk read as grass.
- Grid lines are connected runs; flat outer lines start lower, and the flattest are left out,
  since near the horizon they stacked into solid bands.
- The palms are image-model pixel art (prompt in `prompts/`), snapped with
  `snap_to_grid.py --step 16` (11 px blocks found, cell purity 98.5%), recoloured to dawn on load.

## Motion

The grid's cross lines in four frames, each a quarter step nearer, cycled every 0.6 s, so the
floor moves toward the viewer one whole row at a time. Under reduced motion only frame 0 shows.
Some stars twinkle at night.

Since looks 0.27.0 all of it moves only while Claude works and stands otherwise, as in
`../factory-floor/ART.md`. The mod holds the scene at a whole tenth of a second, so every frame of
the floor starts 0.05 s early: held exactly between two frames, the floor could lose its lines.
Checked on 2026-12-28 in Chrome with the scene code of Claude.app 20.3155.1, at six times in both
modes: running or held, each picture equals the earlier scene to the pixel. Not seen in the app yet.

While Claude waits for the person, PRESS START blinks over the sun, as an arcade machine asks for its
player: 5 x 7 letters with a shadow, on for 1.3 s of every 2 s (since looks 0.35.0). It stands above the
palms. Checked on 2026-12-28 in Chromium with the scene code of Claude.app 20.3155.1, in both modes. Not seen in the app yet.
