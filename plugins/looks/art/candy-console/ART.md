# Candy Console art direction

Warm graphite with candy accents that only ever mark state, and one painted still life: a pink
mug with steam, a potted plant, two books and a notebook, a graphite lamp, all on a wooden shelf
low in the right margin beside the band over the prompt box (115 units wide, bottom at y 250 of
288). At the very bottom and 135 wide it overlapped the prompt box and the status line; at 105
wide with its bottom at 226 it floated too high.

```bash
uv run --python 3.12 --with vtracer --with pillow --with numpy \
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
   shader. Shader points run bottom-up, as in GL. `still` turns the steam off.

`claude plugin validate` costs it at 103 ms once on a weak GPU (13 ms on a fast one) and 8.9 ms
a frame for the steam (1.6 ms fast), at 30 fps.

## Earlier tries

- A flat illustration (keyboard, mug, plant, books) traced cleanly but looked plain, the
  generated image cut the books at its edge, and placed low it sat behind the composer.
- vtracer 0.6.15 segfaults on import under Python 3.14; the generator runs under 3.12.
