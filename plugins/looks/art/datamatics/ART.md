# Datamatics art direction

Black and white only: white on black in dark mode, the inversion in light mode. The theme's
accent is the opposite of the ground, so the status hues (red, green, amber) are the only colour
on screen. The direction comes from the data-field world mock
(`.impeccable/mocks/worlds/ikeda-datamatics-{hero,board}.webp`): barcode fields, a sine line,
columns of numbers. The scene is original.

```bash
python3 plugins/looks/art/datamatics/generate.py
```

It writes `previews/scene{,-dark}.svg` (not committed; `inkscape` renders them to PNG) and
`looks/datamatics/scenes/field.svg` (then run `node plugins/looks/scripts/build-bundled.mjs`).

## Where it shows

- The shared 1024 x 288 canvas: 288 units are the window's height.
- Bottom: a barcode strip from y 262 down, full width (`xMidYMax`), with a sine line just above
  it and eight-digit labels riding over it. Rare bright bars rise to y 244.
- Top-right corner: a short barcode, a column of six numbers and a tick rule (`xMaxYMin`).
- Nothing in the middle of the window.

## The look

- Vector: barcodes are crisp lines, which code draws exactly.
- Three tones, each a CSS class swapped under `prefers-color-scheme: dark`: dim for most bars,
  mid, bright for the rare tall bars, the sine and its markers.
- The bars share one top, as a barcode strip does. Bars of every height were tried first and
  read as an audio meter.
- Density swells and thins along the strip (two waves whose periods divide the canvas), so
  stretches of packed hairlines alternate with open ones.

## Motion

Slow drift, never a flash: reading comes first.

- The strip slides left at 3 units a second (about 9 points) and loops without a seam: it is
  drawn twice, side by side.
- The sine drifts left at 5 units a second, so the two move at different speeds.
- The number column steps up one row every 3.5 s.
- Under reduced motion all three stand still.

Contrast: 18 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-20).
