# Breadboard art direction

A solderless breadboard in original pixel art: white in light mode, black in dark mode. Each role
colour is a jumper-wire colour with one job: blue the accent, green verified, yellow warning, red
error. The direction comes from `.impeccable/mocks/decision/breadboard.png`.

```bash
uv run --with pillow python plugins/looks/art/breadboard/generate.py
```

It writes `previews/{day,night}.png` (not committed; the right-hand part of a 16:10 window) and
`looks/breadboard/scenes/board.svg` (then run `node plugins/looks/scripts/build-bundled.mjs`). Shared code is in `../pixelsvg.py`.

## Where it shows

- One layer, 1024 x 288 art pixels, pinned bottom-right: 288 are the window's height.
- Bottom: a board section about 600 pixels wide. From the bottom up: the power rail (two rows in
  groups of five, a red line and + above, a blue line and - below), a five-row terminal block,
  the channel, and a second five-row block. The section's left end shows only on very wide
  windows; the sidebar covers it otherwise.
- Right edge: two columns of holes from the top down to the board, on the board's columns 1 and
  2, so the board turns the corner (one column in from the edge, which cut off the LED's glow).
  It first stood at 31% of the window, beside the conversation; the user moved it.
- Parts all sit within the rightmost 230 or so pixels, since the sidebar hides more of the board
  the narrower the window.
- Nothing in the middle of the window.

## Parts

- Two DIP chips over the channel, an 8-pin (a 555 timer, the classic LED blinker) and a 14-pin:
  black bodies covering the rows either side of the channel, as seen from above, pin stubs along
  the long edges in the darker metal (the lighter one vanished on the white board), a notch, a
  pin-1 dot and printing as short marks. Chips drawn between those rows were six pixels tall and
  read as bars.
- A tactile push button over the channel: a gray body, four legs, a black cap with a highlight.
- A four-digit seven-segment clock module over the channel, showing the local time as HH:MM
  (24-hour). Segments are two pixels thick, green when lit (red is the theme's error colour),
  nearly the face's colour when unlit (brighter ghosts made 12:34 read as 02:38). The colon is
  steady: a blink would be a flash. The generator draws every lit segment hidden, classed
  `s<digit><segment>`; the look writes the rule that shows the current time's at `/*clock*/`
  each time the scene is drawn, and the mod draws it again at the start of every minute.
- Jumpers: red and blue up from the rail, green and a yellow arc between the parts; blue, red and
  green on the strip, then a 220 ohm resistor (red, red, brown, gold) and the green LED.
- Holes are 2 x 2 with their top and left edge one step off the board, for depth. Pitch 5.
- Jumpers are two pixels thick, lit side toward the top left, with a one-pixel shadow and bare
  metal ends in the holes. The yellow arc's slope stays under a pixel per column, so its columns
  join without filling (filling broke it into dashes).
- The LED's light is two solid rings of green, never over a hole or a part; paler by day.
- Everything is drawn in code at real size: holes, wires and parts are small grids.

## Motion

Slow, and in whole pixels:

- Current pulses: a two-pixel white spark runs along each straight jumper at 8 pixels a second,
  up from the rail on the board and down toward the LED on the strip. Each jumper has its own
  cycle (7 to 13 s) and offset, so they never fire together.
- The button is pressed every 10 s: the cap drops a pixel, darker, for 0.6 s.
- The LED's glow breathes: its rings fade to 30% and back over 5 s each way.
- A click on the LED puts it out, rings and all, and the next one lights it (`tap` and `rest` classes,
  `TAP_CSS` in `../pixelsvg.py`). Every delay subtracts `--t`, the time the scene had run, so neither
  a click nor the clock's redraw each minute starts the pulses over.
- While Claude waits for the person the LED blinks amber, 1.8 s a turn and lit for 60% of it, and the
  clock says HEY in amber (seven segments have no W for WAIT). The pulses run on and the button goes on
  being pressed. The classes are `wait`, `call` and `calm` (`hooks/lib/tap.ts`). The amber
  shows also where a click had put the LED out, and after the wait the LED is out again.
  Checked on 2026-12-29 in Chromium with the scene code of Claude.app 20.3155.1, in
   both modes. Not seen in the app yet.
- Under reduced motion the pulses are hidden, the button rests up and the glow stays full. The
  clock still keeps time: it changes by redraw, not by animation.

Contrast: 18 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-21).
