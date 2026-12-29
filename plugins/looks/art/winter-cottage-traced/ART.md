# Winter Cottage Painted art direction

A snowed-in cottage in gouache (`winter-cottage-painted`). The pixel art version is drawn in code in
`../winter-cottage`. Both share their colours, message style and sound (`hooks/flair/winter-cottage.ts`).
A third version in flat clean vector shapes was drawn and dropped on request; commit d997b99 has it.

```bash
uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \
  python plugins/looks/art/winter-cottage-traced/generate.py
```

It writes `looks/winter-cottage-painted/scenes/cottage.svg` (then run
`node plugins/looks/scripts/build-bundled.mjs`).

## Where the picture comes from

- The cottage alone was generated with OpenAI's `gpt-image-2.6-sunburst` at quality high, 1024 x 1024, from
  `prompts/`. `--from painted.png` turns such a picture into `assets/`: the magenta ground cut
  away, the picture shrunk to 920 wide and snapped to a small palette.
- A scene allows no raster, so the asset is traced into paths. `area`, `fine` and `off` in `LOOKS` trade
  detail for size. The app takes 131,072 characters and counts them after it spells out closing tags, which
  adds about 7,000 to the painted scene. Keep the source under 120,000.
- The snow, the smoke, the hills and the far forest are drawn in code.

## Where it shows

Canvas 640 x 360, pinned `xMaxYMax`. In a 1000 x 662 window the message box leaves the last 96 units free, and
the cottage is 95 wide. A drawn drift covers the edge where the picture's own mound is cut.

## Night

Dark mode darkens the same picture. A map of the light (dusk, warm pools around the windows and the lantern,
white where the panes are) lies above the picture and a filter multiplies it in. A soft bloom goes on top.

## Motion

- Four sheets of snow, twelve drawings a second: two behind the cottage, two in front, thin over the transcript.
- Fifteen soft puffs of smoke on one bending path. The bloom over the windows breathes slowly.
- While Claude waits for the person the lantern by the door swells and sinks, 2.8 s a turn, from 35% to full: a soft
  bloom on top of the picture, by day too. Checked on 2026-12-29 in Chromium with the scene
  code of Claude.app 20.3155.1, in both modes. Not seen in the app yet.
- Under Reduce Motion the snow hangs still and the puffs rest as a plume.
- No paint shader: it takes the picture once, which would freeze the snow and the smoke.
