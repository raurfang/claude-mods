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

A drift, never a flash: reading comes first.

- The strip slides left at 8 units a second (about 25 points in a window 900 points high) and loops
  without a seam: it is drawn twice, side by side.
- The sine drifts left at 12 units a second, so the two move at different speeds.
- The number column steps up one row every 1.2 s.
- **Only while Claude works.** Since 0.31.0 all three stand where they are while Claude waits for the
  person or has nothing to do, and go on from there. The bright samples on the sine show only while it
  works; the wave stays. It works as in `../factory-floor/ART.md`. Before, the scene moved all the time
  at less than half these speeds, which was hard to tell from standing still.
- **Checked** on 2026-12-28 in Chromium with the scene code of the desktop app, at five times of the loop
  in both modes: a held scene differs from a running one by the samples alone and does not change in
  1.5 s. Not seen in the app yet.
- Under reduced motion all three stand still.

Contrast: 18 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-20).
- **While Claude waits for the person.** Since 0.35.0 an inverted label under the number column says
  AWAITING INPUT, so a wait does not look like a finished turn. No status hue: the scene stays black and
  white. Only its cursor blinks, on for 1 s of every 1.6 s. Checked on 2026-12-28 in Chromium with the
  scene code of Claude.app 20.3155.1: the cursor blinked in dark mode; in light mode only the drawing was seen. Not seen in the app yet.
