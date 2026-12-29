# Mushroom Desk art direction

A desk by an arched window that looks out on a village with orange roofs. On it stand a toadstool lamp on a green
book and a cup of coffee.

License of the look and of the files in this folder: CC-BY-NC-4.0 (no commercial use).

```bash
uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \
  python plugins/looks/art/mushroom-desk/generate.py
```

It writes `looks/mushroom-desk/scenes/desk.svg` (then run `node plugins/looks/scripts/build-bundled.mjs`).

## Where the picture comes from

- OpenAI's `gpt-image-2.6-sunburst`, on 2026-12-28, in two steps: one made the group, and `prompts/desk-edge.txt`
  edited it so that the desk runs past both edges.
- `--from picture.png` turns the edited picture into `assets/desk.png`: it cuts away the magenta and the painted desk,
  shrinks the rest to 900 wide and snaps it to two palettes, one for the view and one for the room.
- The tracing is `../winter-cottage-traced`'s. The view keeps patches down to 170 asset pixels, all else down to 1900:
  the village is small and carries the picture, while the wood's grain only costs characters. The scene is about
  123,000 characters, and 128,000 once the app spells out closing tags. It takes 131,072.

## Where it shows

- Canvas 640 x 360, pinned `xMaxYMax`. In a 1000 x 662 window the message box leaves the last 96 units free, and the
  group is 94 wide.
- The desk runs along the whole foot, drawn in code. It is pale up to x = 520, since small text lies on it under the
  message box, and honey-coloured under the group.
- The wall is the page itself. By day another window's sun lies on it, in the free strip on the right. Bars of sun
  across the whole wall were tried: a reply's ground is the page's colour and would show as a box on them.

## Colours

Paper `#f7f1e3` and ink `#2e1d10`; dark mode is green-black. The accent is blue, since gold, green and red already
mean a warning, success and danger here.

## Light and motion

- The lamp is lit while Claude works, and the coffee steams. Both carry the class `work`, which
  `hooks/lib/tap.ts` hides while Claude waits or has nothing to do.
- Dark mode darkens the same picture. A map of the light (dusk in the room, blue in the panes, white where houses are
  lit, warm pools round the lamp) lies above the picture and a filter multiplies it in.
- Stars, lit house windows and five fireflies show at night only. The fireflies drift while Claude works.
- Under Reduce Motion the steam rests as a plume.
- No mushroom person: Spore Buddy is that.
- The strip in the chat while Claude works (`../work-row/strips.py`) shows the village behind the window: three
  toadstool lamps along the lane light one after the other, stay lit and go out together. Until 0.31.1 it was a
  mushroom with eyes that hopped over stones, which broke the rule above and read as specks at 18 px.
- While Claude waits for the person the lamp breathes, from dim to bright and back in 3.6 s, with its
  light on the wall and the desk, and the coffee does not steam (since looks 0.35.0). Since 0.35.1 it keeps
  two fifths of its light at the dimmest: at an eighth it looked out, as after a finished turn. The light
  inside the picture stays out: it goes through the night's filter, which would then run for every step.
  Checked on 2026-12-29 in Chromium with the scene code of Claude.app 20.3155.1, in both modes. Not seen
  in the app yet.
