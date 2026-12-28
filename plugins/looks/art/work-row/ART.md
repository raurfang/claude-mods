# Work row strips

The small picture a look shows in the chat while Claude works, one for each of the 13 scenes of the
bundled looks. `python3 plugins/looks/art/work-row/generate.py` writes them to
`hooks/looks/strips.generated.ts`; `hooks/lib/work-row.ts` picks one by the scene on screen.

## What the row allows

From the code of Claude.app 20.3155.1, and seen in the app on 2026-12-28 with the Night Drive Vector strip in
dark mode:

- The row is one line of text, about 20 px. A strip is 112 x 18 px and gets no pointer.
- It is drawn as an image, with no scrub. All 13 pass the app's check of an image's source.
- A mod's tree takes the place of the app's own mark and seconds. The mod draws the seconds itself, before the
  words, because the row cuts whatever does not fit at its right edge. That order was seen in the app on
  2026-12-28 with the Night Transit strip in dark mode.
- The words arrive in a block of the app's own, so no style of ours gives them an ellipsis. Tried with the app's
  own drawing code at 760, 420 and 300 px.
- The motion went on for over 30 seconds, through a second step. In one screenshot it
  had started over early in the turn, probably with a new row, so whatever moves is in view from the first frame.

## Rules

- Light and dark colours come from `prefers-color-scheme` in the strip. The app's code hands its own light or dark
  setting to the browser engine, so a strip should follow it; light mode has not been seen in the app.
- CSS animation only: under Reduce Motion one rule stops it, and SMIL would go on.
- The pixel strips move by whole pixels. Night Drive is on a 1 px grid, since a low car needs it; the animals and
  the insects of Pixel Almanac are on a 2 px grid.
- The seconds never go into the source: a changed source starts the motion over.
- `hooks/looks/bundled.generated.ts` is close to the 1 MB that the app reads of a module file, so the strips have
  a file of their own.

`cars.py` draws the two Night Drive strips from one outline, `strips.py` the other eleven. `previews/index.html`
shows them all at true size and enlarged, dark and light.
