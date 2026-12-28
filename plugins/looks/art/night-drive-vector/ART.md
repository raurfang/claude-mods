# Night Drive Vector art direction

The Night Drive horizon as smooth vector art: the same composition (horizon at y 226 of 288, sun
and palms pinned right, floor and mountains centred, stars at night) and the same palette.

The canvas is 1024x288, twice Night Drive's width, so any window narrower than about 3.5:1 scales
by height and keeps the horizon low; at 512 wide a 2.2:1 window scaled by width and the
mountains rose behind the transcript. The grid's lines are at half opacity, so the band above
the prompt stays calm.

```bash
uv run python plugins/looks/art/night-drive-vector/generate.py
```

It writes `looks/night-drive-vector/scenes/drive.svg` (then run
`node plugins/looks/scripts/build-bundled.mjs`) and two review files in
`previews/` (not committed): `scene.svg`, and `scene-dark.svg` with the dark rules forced, since a
local file always renders light.

- Colours are CSS classes (`f-` fill, `s-` stroke, `o-` gradient stop), each with a dawn and a
  night value switched by `prefers-color-scheme`.
- Sun: a vertical gradient under a halo (radial gradient) and a sunset glow band above the
  horizon. Its stripes are a mask of black bars that slide down and widen (`transform`, 18 s).
- Grid: converging lines start a little below the horizon. Twelve cross lines glide from the
  horizon to the bottom on an accelerating path (y = depth x t^2 as linear keyframes, 12 s),
  fading in over the first tenth. The first version ran 4 s and 7 s; the user found it
  distracting, so both are three times slower.
- Mountains: three ranges, far to near. Each ridge is peaks and saddles broken twice by midpoint
  displacement; each slope is a facet, lit when it falls to the right toward the sun, with a
  crease splitting long faces in two tones. Haze fades the bases into the horizon glow.
- Palms: a trunk of overlapping ring segments that taper and bend, a warm rim on the sun side,
  a coconut cluster, and eleven fronds: a curved rib with leaflets hanging from both sides,
  pulled down and swept toward the tip, shorter toward it. Plain filled fronds read as
  umbrellas.
- Night glow: the sun disc and the floor's lines (horizon, converging and cross lines) carry a
  neon glow at night, a blurred copy under the sharp line (`feGaussianBlur` + `feMerge`, both on
  the backdrop player's list, so the scene keeps moving). The filter sits in the dark CSS, on two
  groups with tight user-space regions (a horizontal line's zero-height box would hide it under a
  bounding-box region); the floor's fill stays outside the group. Deviation 1.2 on the sun and 1 on
  the floor: at 2 and drawn twice the sun's stripes filled in and the far grid became a teal sheet.
  Dawn has none: there the lavender grid only looked smudged and the stripes filled in.
- Since looks 0.27.0 the floor, the stripes and the stars move only while Claude works and stand
  otherwise, as in `../factory-floor/ART.md`. The stripes ran on SMIL `y` and `height` before, which
  no rule can hold. Checked on 2026-12-28 in Chrome with the scene code of Claude.app 20.3155.1, at
  six times in both modes: no colour channel is more than 12 of 255 from the earlier scene, and a held
  scene does not move. Not seen in the app yet.
- While Claude waits for the person, a neon PRESS START fades between full and a fifth over the sun, in
  2.4 s (since looks 0.35.0). The tubes are three strokes of different width and no filter, so they
  cost no blur. Checked on 2026-12-28 in Chromium with the scene code of Claude.app 20.3155.1, in both
  modes. Not seen in the app yet.
- Reduced motion: each cross line and stripe rests at its staggered place in the plain markup.
