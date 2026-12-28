# Night Transit art direction

Midnight-blue enamel at night, white enamel by day. The four status colours are transit-line
inks: red danger, blue accent, yellow warning, green success. The only decoration is a small
transit diagram in the top-right corner, drawn in the same inks, the direction picked from
`.impeccable/mocks/decision/night-transit.png`.

```bash
uv run python plugins/looks/art/night-transit/generate.py
```

- **Drawn in code.** The map is octilinear (0, 45 and 90 degrees), round-joined lines with white
  dots for stops and white rings for interchanges, over a faint river. An image model draws that
  less exactly than a few dozen coordinates do; the image-model route is for organic things.
- **Corner, small.** Pinned top-right on the shared 1024 x 288 canvas (288 units are the window's
  height) and shown at 80%. At full size it reached about 200 points down, behind the first
  lines of the transcript. A radial mask fades it toward the transcript; lines run off the top
  and right edges, so it reads as a corner of a larger network.
- **Trains.** Two, on the red and green lines, the two whose ends both leave the map, so the loop
  restarts out of sight. A CSS animation runs each along its line at 3 units (about 6 points) a
  second, with a key frame at every bend and station, and holds 4 s at each station. The group's
  `transform` parks a train at a station for reduced motion.
- **Only while Claude works.** Since 0.22.0 the trains stand where they are while Claude waits for
  the person or has nothing to do, on a stretch between two stations too, and go on from there. It
  works as in `../factory-floor/ART.md`. The trains ran on SMIL `animateMotion` before, which no
  rule can hold.
- **Signal.** Since 0.33.0 a two-lamp signal stands under Staging, off every line. Green while Claude
  works, red while it waits for the person's answer or a permission, both lamps out otherwise, so a
  wait no longer looks like a finished turn. A red glow behind it swells and fades every 2.8 s and is
  the one thing that moves during a wait; without animation it stands at 35%. The rule that hides
  the class `wait` comes ahead of the mark, since what the mod writes at the mark has to win. Checked on 2026-12-28 in Chromium with the scene code of
  Claude.app 20.3155.1, in both modes. Not seen in the app yet.
- **Checked** on 2026-12-27 in Chrome with the scene code of Claude.app 20.3155.1, at eight times of
  the loop in both modes: the trains are where SMIL had them, to less than a pixel, and a held map
  counts as moving. Not seen in the app yet.
- **Labels.** Deploy-pipeline stops (Draft, Review, Merge Central, Staging, Hotfix, Rollback), in
  muted 3.4-unit caps; only Merge Central is bold.

Contrast: 16 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-20).
