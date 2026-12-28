# Factory Floor art direction

A factory floor in original pixel art. Dark mode is the night shift: dark concrete, the lamp and
the press's beacon lit. Light mode is the day shift: pale concrete, the lamp off. The direction
comes from `.impeccable/mocks/decision/factory-floor.png`.

```bash
uv run --with pillow python plugins/looks/art/factory-floor/generate.py
```

It writes `previews/{day,night}{,-idle}.png` (not committed) and
`looks/factory-floor/scenes/floor.svg` (then run `node plugins/looks/scripts/build-bundled.mjs`). Shared code is in `../pixelsvg.py`.

A smooth vector version was tried on request and dropped: flat gradients with no wear read as
clip art ("looks cheap").

## Where it shows

- Canvas 512 x 288 art pixels, the Night Drive scale: 288 art pixels are the window's height.
- Bottom-right, beside the composer: a press and a conveyor running off the right edge.
  Pinned `xMaxYMax`.
- Top-right: one lamp hanging from a ceiling pipe on strap clamps, within the top 44 rows.
  Pinned `xMaxYMin`.
- Nothing in the middle of the window and no floor texture: with clear glass, anything there
  sits behind the transcript.

## The look

- One projection: front view, with crates in a small oblique view (top and side two pixels deep).
- Light from the top left. Steel is a five-step ramp: a specular top row, a lit left column, a
  shaded right column, an occluded bottom row. Panels are recessed (dark top and left edges,
  lit bottom and right), rivets are a light pixel over a dark one.
- Wear: a few scuffs on the press, and a contact shadow under each crate on the belt.
- Outline: dark steel, never pure black. 1 px.
- Hazard yellow is the theme's accent. In the scene it appears only as stripes, whose top row
  catches the light.
- Status lamps keep their meaning: the beacon is steady green while the machine runs, in both
  modes, amber while Claude waits for the person, and its glass is dark while there is nothing to do. The panel's three buttons are green, amber and red.
- Night light is solid pixels, no translucency: the lamp's cone in two steps with a dithered
  edge and tail, the shade's inner lip lit warm, two rings of green around the beacon and its
  green on the press top.
- Everything is drawn in code: machines are straight edges, rivets and stripes, which the
  pixel-art rules say to draw at real size. No image-model art.
- Tried and dropped: a warning card above the slot (read as a padlock at 7 x 7, and a triangle
  merged with the striped lintel); a dithered outer ring on the beacon (read as noise).

## Motion

- Since 0.34.0 a wait for the person's answer or a permission shows apart from a finished turn: the
  dome is amber, and two rings of amber light around it blink, on for 1.2 s of every 2 s (classes
  `wait` and `glow`, `WAIT_CSS` in `../pixelsvg.py`). The rings show by day too and reach two pixels
  further than the green ones, since a wait has to be noticed. Without animation they stay on.
  Checked on 2026-12-28 in Chromium with the scene code of Claude.app 20.3155.1, in both modes:
  during a wait nothing else moves. Not seen in the app yet.
- The scene moves only while Claude works: the mod hears `session.state` and lets it run on `busy`
  alone, not on `waiting` (Claude waits for the person) or `idle`. A subagent in the background
  counts as work, a background shell does not.
- While it stands, every animation is held where it was, the rod is up and the beacon is out
  (classes `work` and `idle`, `WORK_CSS` in `../pixelsvg.py`, `paced` in `hooks/lib/tap.ts`). Every
  delay subtracts `--t`, the time the scene has worked, so the crates go on from where they stopped.
  The animations are held, not taken out: without them the app draws the scene another way.
- Checked on 2026-12-27 in Chrome with the scene code of Claude.app 20.3155.1: a held scene counts
  as moving, and at five times it differs from the running one in the rod and the beacon alone.
  Not seen in the app yet.
- Crates (copper and iron, alternating) leave the press's slot and step along the belt off the
  right edge at 3.2 art pixels a second, one whole pixel a step (`steps()` on a translate).
- Four belt frames, one pixel apart, cycled at the same rate: the tread marks move a pixel a
  frame and the roller spokes turn from + to x every two frames.
- The press's rod stamps once per crate, while the crate is still inside.
- Under reduced motion the crates rest spread along the belt, belt frame 0, rod up.

Contrast: 21 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-20).
