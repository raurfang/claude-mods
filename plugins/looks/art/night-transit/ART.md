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
  restarts out of sight. SMIL `animateMotion` runs each along its line's own path at 3 units
  (about 6 points) a second; `keyPoints` against `keyTimes` (`calcMode="linear"`) hold 4 s at each
  station. The route sits in `animateMotion`'s `path` attribute, because the look checker refuses
  the word `href`, so `<mpath>` is out. The group's `transform` parks a train at a station for
  reduced motion, and the motion path is the line shifted by minus that station, since
  `animateMotion` adds its offset after the transform. A moving scene goes through the desktop's
  backdrop player, whose element list includes `animateMotion`.
- **Labels.** Deploy-pipeline stops (Draft, Review, Merge Central, Staging, Hotfix, Rollback), in
  muted 3.4-unit caps; only Merge Central is bold.

Contrast: 16 lines under the design system's bar, none that stops Desktop painting (measured
2026-11-20).
