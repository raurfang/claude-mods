# Winter Cottage art direction

A small log cottage in falling snow, in pixel art. Every window is lit in both modes: light mode is a pale
winter afternoon, dark mode the same yard at night with the light falling on the walls and the snow.

```bash
uv run --with pillow python plugins/looks/art/winter-cottage/generate.py
```

It writes `previews/{day,night}.png` (not committed) and `looks/winter-cottage/scenes/cottage.svg` (then run
`node plugins/looks/scripts/build-bundled.mjs`). Shared code is in `../pixelsvg.py`.

## Where it shows

- Canvas 640 x 360 art pixels, pinned `xMaxYMax`. In a 1000 x 662 window the message box leaves the last 96
  art pixels free, so the cottage, the pine behind it, the chimney and the smoke stand right of x = 544.
- Two pines stand at x = 122 and 152, in the gap left of the message box (96 to 190 in the same window). Nearer
  the cottage they showed through the box as a green smear. Along the whole foot: snow, and two rows of forest
  a step darker than the page, so nothing strong lies behind the transcript.

## The look

- One big roof under a thick heap of snow, warm orange logs, a red door, a pine leaning in from behind. The
  proportions follow the painted version (`../winter-cottage-traced`); every pixel is drawn here, at real size.
  The first drawing had two roofs, a thin cap of snow, gray-brown logs and a near-black outline. It looked
  stiff, so none of the four came back.
- Projection: front view, with a strip of the side wall. Light from the top left.
- No black outline. Wood ends in the darkest step of its own ramp, snow in a thin blue rim (`RIM`), which keeps
  white snow off the pale page.
- Snow is one routine, `snow()`: warm white where a heap faces up and left, lavender blue toward its foot, with
  slow noise for lumps and stray pixels taken out. Logs are round in section and five pixels a course.
- Night: moonlight colours by one rule (`DUSK`), snow by hand in `NIGHT_FIXED`. `shine()` then warms every pixel
  near a window, the lantern or the step in four solid steps. Panes keep their day colour.
- No translucency and no dither.

## Motion

- Snow in four sheets, each drawn twice, one canvas height apart, and moved one whole pixel a step. The far
  sheets fall behind the cottage, slower and closer to the page's colour; the near ones in front.
- Smoke: puffs that rise a pixel a step along one bend, growing through four drawn sizes and shrinking through three.
- The left window's fire flickers slowly between two drawings. A cat sits in the right one.
- While Claude waits for the person the lantern by the door flares in two steps, 2.4 s a turn: first its near light,
  then a wider ring, and back. Both are solid colours mixed toward one amber, and stop at the cottage's edge. The
  snow and the smoke go on. Checked on 2026-12-29 in Chromium with the scene
  code of Claude.app 20.3155.1, in both modes. Not seen in the app yet.
- Under Reduce Motion the snow hangs still and a drawn plume stands over the chimney.
