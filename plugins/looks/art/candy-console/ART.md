# Candy Console art direction

Warm graphite with candy accents that only ever mark state, and one painted still life: a pink
mug with steam, a potted plant, two books and a notebook, a graphite lamp, all on a wooden shelf
low in the right margin beside the band over the prompt box (115 units wide, bottom at y 250 of
288). At the very bottom and 135 wide it overlapped the prompt box and the status line; at 105
wide with its bottom at 226 it floated too high.

```bash
uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \
    python plugins/looks/art/candy-console/generate.py            # add --from painting.png for a new one
```

## A painting through a vector-only backdrop

A `Backdrop` answer holds only `Box`, `Text`, `Svg` and one `Shader`, and the Svg is pure vector
(this build's types, 2026-11-19): no `<image>`, `data:`, base64 or `feImage`. So the painting
arrives in two layers:

1. **The Svg.** A gouache painting from gpt-image-2.5-flare through impeccable's
   `generate-image` on flat `#FF00FF` (`prompts/desk.txt`). `--from` crops it, resizes it to 440 px,
   keys out the magenta and the purple fringe it left in leaf gaps, and snaps it to a fitted
   20-colour palette plus four fixed neutrals (`assets/desk.png`). vtracer traces that in cutout
   mode, so dropping the key leaves holes: about 90k characters. Traced at 640 px or more, the
   brushwork came to 320k-590k; in stacked mode, dropping the key revealed a full base layer.
   Mobile, Reduce Motion and any app without shaders show this Svg alone, as a posterized
   painting.
2. **The Shader** (`hooks/looks/candy-paint.ts`, written from the template in `generate.py`).
   A buffer computed once at start and on resize repaints the Svg's picture: a Kuwahara filter
   (four 4x4 quadrants about 3 points across, the least varied wins) turns the posterized
   blotches back into flat paint strokes, a noise wobble of up to 0.75 points brushes the edges,
   and two scales of grain give paper. A 5-point kernel with 1.5 points of wobble went soft. Its
   alpha is the largest around each pixel, so the crisp Svg never peeks out. The picture pass
   adds steam over the painting: one soft wisp swaying up 18 units from the mug's
   rim, which the generator finds in the asset (topmost pink in the left 18%) and writes into the
   shader. Shader points run bottom-up, as in GL. Under Reduce Motion no shader
   plays and the Svg shows alone.

`claude plugin validate` costs it at 55 ms once on a weak GPU (13 ms on a fast one) and 10 ms
a frame for the steam and the lamp (3.1 ms fast), at 30 fps.

## Night

Dark mode is the same painting in a dusky room, with the lamp lit. A map of the light (`DUSK` where
none falls, white where the lamp shines: `POOL` on the shelf, `BULB` in the shade's opening) is drawn
just above the painting. A filter on both slides the map down over the painting and multiplies it in,
inside the painting's own alpha. The paths are not repeated, which would pass the 131,072 character
limit, and there is no `<use>`, since the look checker refuses every `href`. In light mode neither the
map nor the filter applies, and the lamp is off. Tried and dropped: a multiplied layer clipped to a
traced outline, which left bright fringes where the outline missed the painting's edge.

The shader paints the Svg's picture once, at start and at a new size. The app starts a new shader when
the mode changes (its backdrop component is keyed by the mode, read from the code of Claude.app
20.3155.1), so the night picture is painted too.

## The lamp's switch

A click on the lamp turns it the other way round: off by night, on by day. The hook counts the
clicks (`hooks/lib/tap.ts`) and hands the shader `flip`, 0 or 1, so the Svg stays the same and nothing
starts over. The picture pass knows the light at each point, since the generator writes `POOL` and
`BULB` into it as arithmetic. By night it divides the light map's factor out; by day it adds a warm
light. It tells the mode from the mug's side, which the lamp never reaches: red 0.98 by day and 0.35 by
night. Where the Svg shows alone (mobile, Reduce Motion) a click changes nothing.

The app passes no click to a backdrop while a question, a menu or a dialog is open in the session, the box
with buttons under a finished reply included. The mod cannot work around it.

## While Claude waits for the person

The lamp breathes, from 20% to full light and back in 3.2 s, whichever way a click left it, and casts amber
around it. The hook hands the shader `wait`, 0 or 1, so the Svg stays the same here too. The amber is laid
over the page, since light added to a pale page is not seen. Where the Svg shows alone (mobile, Reduce
Motion) there is no sign. The colours were looked at in a copy of the shader's arithmetic in Python
(2026-12-29); the shader itself has not been seen running with `wait` yet.

## Earlier tries

- A flat illustration (keyboard, mug, plant, books) traced cleanly but looked plain, the
  generated image cut the books at its edge, and placed low it sat behind the composer.
- vtracer 0.6.15 segfaults on import under Python 3.14; the generator runs under 3.12. A newer vtracer
  has no `convert_raw_image_to_svg`, so the version is pinned.
