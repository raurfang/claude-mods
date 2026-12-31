# Sidekick art direction

Five mushroom people, one per model family, and nine characters drawn for the looks of the `looks`
mod ("The characters"), animated frame by frame as pixel art. A character stands
while its look is on screen, a mushroom under any other look and without `looks`.
Every sheet comes out of `generate.py`, the one entry point. The pets are drawn by the
code in `art/pets/`, the boss fight's monsters by `art/monsters.py`. A change to
the look is a change there, followed by a rerun:

```bash
uv run --with pillow python plugins/sidekick/art/generate.py
```

It writes:

- `art/sheets/<species>-<mood>.png`: the frames side by side, the hovered ones above
  the plain ones.
- `hooks/pet/art/sheets/<species>.generated.ts`: the same pictures as base64 PNGs.
  Each species' file in `hooks/pet/art/` (such as `fly-agaric.ts` or `robot.ts`) imports its own.
- `hooks/pet/art/outfits/<species>.generated.ts`: what petting earns, as a layer over them.

It then runs `art/test_art.py`: every colour declared, nothing on the frame's edge, every
body in one piece with a closed outline and no hole (the cup's handle apart), the characters'
arms and tears inside their limits ("The characters"), and every frame identical to the approved
one in `art/approved.json`. After a deliberate change, look at the new frames and approve them with
`generate.py --approve`.

`mascotSvg(species, look)` in `hooks/pet/art/index.ts` turns a sheet into the `Svg`
source. `hooks/pet/choose.ts` picks the species from the look or the
model, and the pose from the effort; the art never touches it.

## The look: lantern-lit pixel folk

- **Frame**: 96x64 art pixels, drawn at 96x64 CSS pixels: one to one, so 2x2 screen
  pixels on a Retina display. (Up to 0.9.1 it was 48x32 at 2x.) A mushroom stands at
  x 11-65. The right-hand columns hold the lantern, the z's and the hearts.
- **Outline**: 1 px, plum `#2a1a2f`, never black, and a lighter plum `#6a4b5e` where the
  light falls on it, top left. On a light page it carries the silhouette, on a dark one
  the bright fills do.
- **Light**: one source, top left. Ramps have 7 steps and shift hue: shadows lean toward
  plum, highlights toward butter yellow. A little smooth noise fixed to the surface
  (`canvas.mottle`) keeps the edges of the shading bands from being perfect arcs. The
  puffball also has a sliver of cool light bounced off the ground at its lower right.
- **One family**: the four capped species share one body, and all five mushrooms share one
  face, so the cap or the ball is what says which species it is. The characters have the same
  eyes, light and outline ("The characters").
  - A stem with a slight belly, two toes with a gap between them, two round hands.
  - Eyes 5x6 px, both with the catch light at the top left, pink cheeks, an 8 px smile.
    The blush is one fixed colour per skin tone, not a translucent pixel.
- **Motion**: fifteen key poses, moved by whole pixels and held for whole frames. A pose is
  drawn once and cached, so a part that does not move keeps every pixel.
  - Poses: rest, breath in and out, an anticipation squash, a bolder landing squash, a
    take-off stretch, an air pose with the hands up, a head-tilted nap in three
    breaths, a pose holding the lantern, a pose with both hands thrown up in front of the
    cap's rim (outlined, or they are lost on the gills), a wave in two positions (the right arm
    drawn over the cap, outlined, in the light tones), and a slump in two breaths. A squash is wider and lower.
  - The cap is its own layer and lags the stem by a frame, 1-2 px: on take-off, on every
    breath and on each bob of the lantern float.
  - A lean (drowsy) is whole rows moved sideways, up to 4 px, the toes fixed.
  - The ground shadow is one solid colour, narrower the higher the pet is. `#4f4054` lies
    between the two page colours in lightness, so it reads on both.
  - Frames step discretely (`calcMode="discrete"`), so nothing smears between poses.
- **No translucent pixel** anywhere: glow, smoke and blush are solid steps.

### Species

| Model | Species | Silhouette | Palette | Texture | What glows at xhigh/max |
| --- | --- | --- | --- | --- | --- |
| Opus | fly agaric | wide dome | red to plum, cream spots | nine raised spots, shaded lower right | the cream gills under the rim |
| Sonnet | chanterelle | funnel, wavy rim, hollow top | apricot to rust | false gills running down into the stem | the flank facing the lantern |
| Haiku | puffball | a ball, no stem | bone white | warts in a staggered grid, a pore on top | warts and pore |
| Fable | morel | tall tapering egg | tan ridges, brown pits | honeycomb from a staggered lattice | the pits facing the lantern, in amber |
| any other | button | small plain dome | warm grey | a few rim fibres | the pinkish gills |

The puffball also puffs a cloud of spores out of its pore on every landing. On each
tool call a one-shot sheet (`puffball-tool-call.png`) plays once in a second `Svg`
laid over it, while the pet's own loop keeps running underneath. The puff is drawn
from the pore of a puffball at rest. `generate.py` also writes where the pore is in
every frame of every mood (`PORES`), and `puffSvg` moves the puff to the pore of the
frame the loop has reached. Inside the loops a puff rises from the pore where it was
released (the ball hops on without it) and stays behind the ball.

### The characters

| Character | Drawn for the look | What it is |
| --- | --- | --- |
| `robot` | Factory Floor | a steel robot with a screen for a face and a beacon on its head |
| `owl` | Night Transit | a train conductor with a signal paddle |
| `arcade` | Night Drive, Night Drive Vector | an arcade cabinet, the face on its screen |
| `led` | Breadboard | a green light-emitting diode with wires for arms |
| `plant` | Candy Console, which has the cup since 0.20.2; no look has the plant now | a potted plant, the face on the pot |
| `zebra` | Datamatics | a zebra cub in black, white and grey |
| `cup` | Mushroom Desk, which shows a mushroom since 0.20.1; Candy Console has the cup since 0.20.2 | a coffee cup |
| `fox` | Pixel Almanac | a fox cub in a scarf |
| `bear` | Winter Cottage, Winter Cottage Painted | a polar bear cub in a knitted hat |

**Sketches.** Each began as a sketch by OpenAI's `gpt-image-2.6-sunburst`, drawn from our own
prompts (`art/pets/sketches/prompts.md`) with our fly agaric as the only reference picture, and
snapped to its pixel grid. The robot was then drawn anew in code (`robot.py`), and no code reads
its sketch. The other eight are cut from theirs whenever the art is generated, so
`art/pets/sketches/<name>.png` is a source: a changed pixel there is a changed character, unless it
lies where nothing is shown: in a skipped row, under the painted-over face, or in a cleared box that
is no part either.

**How a sketch moves** (`cutout.py`; where each one is cut is in `characters.py`):

- Rows in `skipped_rows` never show: they make a tall sketch fit the frame. Boxes in `cleared` are
  left out of the trunk: the sketch's own hands, a handle, a tail.
- Near twins of one tone become one, and the sketch's own face is painted over with the skin
  round it. The face, the hands, and all feet but the LED's leads are drawn in code. The owl's
  wings and paddle, the fox's tail and the LED's leads are parts cut from the sketch.
- The rest is the trunk. A squash takes whole rows out of it, a stretch shows some rows twice,
  a wider pose shows some columns twice, a narrower one leaves some out. Each character lists
  which rows and columns, in the order they go. Nothing is resampled, and the face is laid on
  afterwards, so it stays whole.
- A top that lags behind loses or repeats a row near the top. A tilted head is whole rows moved
  sideways.
- The outline is drawn after the cut, and slits of up to 14 px between the parts are filled with it
  (`largest_slit`). A bigger opening stays open, and `test_art.py` reports it as a hole. Fill a
  bigger gap with a part, as the base of the fox's tail does, not with outline: that reads as a hole.
- A raised arm starts at the `shoulder` and bends at the `elbow`. On an animal whose arm has the
  colour of its body the arm must rise steeply: long and flat, it reads as a tail.
- The LED's dome, the cabinet's screen and its marquee brighten by the lantern, and dim asleep
  and sad. The robot's beacon does the same.

**What a species may set about its face** (all optional; a mushroom sets none):

| Attribute | Default | What it does |
| --- | --- | --- |
| `FACE_STYLE.cheek` | the blush | a solid cheek colour: a blush of the LED's green or the pot's yellow would not be pink |
| `FACE_STYLE.mouth_dy` | 0 | the mouth that many rows lower: the zebra's and the fox's, on the muzzle |
| `FACE_STYLE.nose` | none | a nose in the outline colour: the fox and the bear |
| `FACE_STYLE.beak` | no | a beak instead of the mouth, open when the mouth would be: the owl |
| `LOOK` | 2 | how many pixels a glance may move the face; the cabinet's screen has room for 1 |
| `TEAR_SHORT` | 0 | characters only: how many rows above the head's end a tear stops. The owl 2 (lower down it is blue on the wing's blue), the arcade cabinet 1 (a row lower it lies on the joystick's ball) |
| `MAY_ENCLOSE` | no | the body may enclose one hole, right of column 50. Only the cup: its handle |

`test_art.py` finds a species' colours in its own `vars()`, so a character, which is an object and
not a module, holds `FACE_STYLE` and its `COLOURS` on the object. `COLOURS` includes every colour of
the sketch that shows, so the check takes a stray one as declared: only the pins catch it.

**What `test_art.py` holds a character to**, besides what holds for every species:

- No raised arm in the box of an eye.
- Every raised arm is one piece, and at least 5 px thick with its outline at every point of its
  middle line, from the shoulder to the hand (the anchor's `lines`).
- In `wave` and `wave-out` the middle of the hand is at most 10 and 14 px from the body's side, the
  fox's distances. The LED, whose arms are wires, may reach 12 and 17 px, and the robot, whose arms
  were accepted as they are, 14 and 18 (`LONG_ARMS`).
- No pixel of a tear below the row where the head ends in that frame, its outline included (the
  anchor's `head_end`), and none above the row the tear starts from. A slumped head ends up to
  4 rows lower than one at rest. Where the body is all head, its end is that of the part which has the
  face: the screen with its frame, the lamp's rim, the pot. The owl's head ends at its collar, the
  cup's above its red foot. The tear rolls down in one to three steps, `TEAR_SHORT` rows
  short of that end, and hangs there until its 7 frames are over.

### Moods

The look picks the character; where it has none, the model picks the mushroom. The effort level
picks the pose while Claude works.
Between turns (`look.isAwake` false) every species plays its `asleep` sheet, or
`lantern-nap` after an xhigh/max turn (`moodOf` in `hooks/pet/art/index.ts`).

| Mood | When | Frames | fps | What happens |
| --- | --- | --- | --- | --- |
| asleep | idle, between turns | 32 | 8 | one slow breath per loop, head tilted: breath in and out 2 px either way, each held 12-14 frames; two z's rising on 4-frame steps; a bubble swells on the breath out |
| drowsy | low effort | 32 | 8 | sways from the feet in held steps, eyes half shut; nods off for 4 frames and jolts awake once per loop; z's |
| hop | medium, or no effort seen yet | 26 | 12 | two hops, 8 px high (anticipation, take-off, rise, apex, fall, landing squash, rebound); glances left, then right, and blinks between them |
| bounce | high effort | 21 | 16 | three hops of 12 px back to back; sparkly eyes in the air; spores rising off the cap |
| lantern | xhigh, max | 32 | 16 | floats 2-6 px, bobbing in held steps; the gills (warts, pits, flank) glow in two solid steps; glowing spores; a lantern on a stick swings between three positions |
| lantern-nap | idle after an xhigh/max turn | 32 | 8 | the `asleep` loop with the lantern set down beside it, turned low; its side glints are on for half the loop |
| cheer | once, after a test run that passed | 36 | 14 | two hops of 12 px with the hands up and the eyes shut for joy, confetti falling behind it, then two waves from the ground |
| sad | once, after a test run that failed | 36 | 8 | a slump with slanted eyes and a frown, two sighs, two tears; a small cloud rains beside it; then it pulls itself together |
| call | while Claude waits for the person | 44 | 12 | three waves from the ground with the right hand, two hops of 8-9 px with the hand up, a short stand with a blink |

Every species plays the same steps and holds (`pets/moods.py`). On the morel, spores
start behind the cap, because the cap leaves too little room above it.

### Feelings

`cheer` (2.6 s) and `sad` (4.5 s) play once over whatever the pet was doing, also when the
turn ends meanwhile. Both start and end on the pet at rest (`test_art.py` checks it), so the
change shows as a small jump only when the pet was in the air or asleep. Under Reduce
Motion they stand on that first frame.

`feelingAfter` in `hooks/pet/test-run.ts` reads the main loop's Bash calls: the command must
run tests, and the runner's summary line must say how they went, since a pipe such as
`| tail` hides the exit code. Without a summary, a failed command counts only when it ran
nothing but the tests. Anything unclear, a run in the background or a subagent's run shows
nothing. A test that is meant to fail first makes the pet sad too: the mod cannot tell.

Tried on 2026-12-27 on 747 test-like commands from this project's own sessions: no feeling
went the wrong way. Not seen in the app yet; `/sidekick cheer` and `/sidekick sad`
play them.

### The call

While Claude waits for an answer or a permission (`session.state` says `waiting`), the pet
plays `call` until the person answers. It comes before a feeling that still plays. A dialog the
person opened is no reason to call. The loop starts on a raised hand, which is what stands
under Reduce Motion. `/sidekick call` plays it twice.

The app hides the place beside the message box while Claude asks, so the pet that lives there
comes up to the band for the call: at the end it stands on, with no line and no buttons. The
pet of the band calls in its place and says that Claude is waiting. Seen in the app on
2026-12-28 with a probe: the band shows during a question and during a permission prompt, the
place beside the box during neither. The call itself was not seen there yet.

### Hover

On the desktop the face reacts while the pointer is over the pet. Asleep it peeks: the
closed eyes open under a heavy lid. Awake it is delighted: sparkly eyes and an open grin,
with no blink, half-shut eye or nod. The body, the glances, the holds and every effect
stay as they are. Sad, it looks up without a tear and smiles. `canvas.HOVER` maps each mood to
`PEEK`, `DELIGHT` or `COMFORT`.

The `Svg` mode that draws a PNG gets no pointer, so the SVG cannot react by itself. The
band does it instead:

- A pet's picture is two frames high: the hovered pet above, the plain one below. One
  `animateTransform` steps both, so both halves are always on the same frame.
- The band shows it through a window of one frame: a `Box` with `overflow="hidden"`,
  sized by an empty `Svg` (`PET_WINDOW`), because a Box's own sizes count in character
  cells. The picture hangs in it by `bottom={0}`, so the lower half shows.
- `hover={{ top: 0 }}` on that Box pins the picture's top edge instead, so the upper half
  shows. The keyed Box round the pet is the hover scope. The source does not change, so
  the loop keeps its place. (Seen in Chromium 156 with the app's CSS copied by hand; not
  yet with the mod itself in the app.)

### Hearts

The Pet button sends up hearts, the same for every species and mood: one outlined heart
(13x11) and two small ones (9x8) rise from beside the cap, in the columns the z's and
the lantern use. 16 frames at 12 fps; the last frame is empty. `heartsSvg` plays the
sheet once in its own `Svg` over the pet. The terminal shows a pink `♥` beside the face
for the same 1.3 seconds.

### The band's free space

The app keeps `(48px - 1 line) / 2`, about 14 px, free above and below the band. That
is the app's padding, not the mod's. When the pet's row is the only one, `register.tsx`
hooks `AbovePromptList` and wraps it in a Box with `marginY={-1}`, half a line on each
side, so the panel is 72 px high instead of 92. That Box has an empty sibling, because the
app drops a margin on the outermost Box and on an only child: 0.10.0 and 0.11.0 had none,
and their margin did nothing.

With another mod's row in the band, nothing wraps the stack. The app draws a line and a
gap between rows only while the stack comes back as it made it, so a wrapper leaves the
other mod's text right under the pet.

Checked on 2026-12-27 by running these trees through the layout functions of Claude.app
20.3155.1; not yet seen in the app. Whether the band's edge fade touches a high hop is open.

### Outfits

Petting earns three pieces, and the pet wears all it has earned: a blue bow at 10 pets, blue
rubber boots at 50, a gold crown at 100 (`hooks/pet/outfit.ts`; the drawings are in
`art/pets/outfit.py`). On the pet that earns one it plays `cheer` and says thank you. The
terminal pet says so too, and wears nothing.

- **A layer, not new pets**: each piece is laid over the drawn body, so the bare frames keep
  every pixel. `generate.py` writes what an outfit adds to every frame of every mood
  (`hooks/pet/art/outfits/`) and checks that the two together are the dressed frame.
- **Place**: the bow and the crown hang on the cap (its squash, lag and tilt) and move as a
  whole in a lean. Each species names its places (`BOW_AT`, `CROWN_AT`). The morel wears
  its crown low, since nothing is free over its cap in the highest hop; the puffball wears it
  beside its pore, which puffs.
- **Order**: the boots lie under the face, so a mouth low in a squash still shows, and the
  blush never tints them. Hands thrown up, the lantern and the effects lie over everything.
- **Not a scarf**: the capped species have their face on the stem right over the toes, and a
  scarf there read as a skirt.
- **In the band** the outfit is a second `<image>` in the pet's own `Svg`, moved by the one
  clock. **Beside the box** its Boxes come after the pet's, and those it covers whole are left
  out (`dressed` in `hooks/pet/rows.ts`).

`art/sheets/<species>-outfit.png` shows the pet at rest bare, with one piece, two and three.
Checked on 2026-12-28 with the test kit and in a browser; not seen in the app yet.

### Beside the message box

By default the desktop pet stands to the right of the message box (`userConfig.place`,
`/sidekick right`), with `/sidekick left` to the left of it. It goes to the band above the box when the gutter is narrower than
12 cells (about 94 px), during a boss fight, since the monsters and their line need the
band, while it calls (see "The call"), and always with `/sidekick band`. Beside the box there is no standing line of speech
(a bubble has it, see below) and no Pet or Hide button: a click pets the pet, `/sidekick` hides it. The terminal pet
keeps its row.

That place draws only `Box`, `Text` and `Client`, so `hooks/pet/beside.tsx`, a `Client`,
paints each frame as coloured Boxes. `generate.py` writes every sheet a second time, as
painted rows (`art/rows.py`, `hooks/pet/art/rows/`), and fails when a picture of them
differs from the PNG sheet by one pixel or takes over 620 Boxes. The largest, the morel
with its lantern, takes 574. In the whole outfit and with the hearts over it, its tree is about 87,000 characters;
a `Client` may draw 100,000 (`tests/beside.test.tsx` and `tests/outfit.test.tsx` hold it to that).

- Size: Boxes are placed in cells of the app's code font, 7.8 x 16 px at 13 px Anthropic
  Mono (`hooks/pet/place.ts`). Another code font or size scales the pet.
- Height: the feet stand `LIFT` (12 px) above the foot of the row under the message box.
- Gaps: a Box runs half a pixel under its right neighbour. Without that, edges that only
  meet leave hairlines on some screens.
- Room: only the `Client`'s place is told how wide the gutter is, so it posts `hasRoom`
  and the band draws the pet until that is true.
- Speech: a bubble over the pet (`hooks/pet/bubble.tsx`) has the band's line while the pointer
  is on the pet, and by itself while a feeling after a test run plays. It stays in the free
  strip the pet stands in, at most 24 cells wide and five lines high, so it covers neither the
  conversation nor another mod's row above the box. That place takes no `hover`, and a `Client`
  is cut at its own edge, so the `Client` posts whether the pointer is on it (and, left of the
  box, where it stands) and `register.tsx` draws the bubble beside it. Ink and paper are fixed
  colours, the pet's outline on cream, for light and dark grounds alike. Checked on 2026-12-27
  with the layout code of Claude.app 20.3155.1 in a browser; not seen in the app yet.
- Left of the box: the app gives mods a place only on the right, so the `Client` floats
  from a cell with no width there, as wide as the whole chat pane. `surface.beneath` names
  the rectangles it must not cover, the message box among them, and `leftOfBox`
  (`hooks/pet/place.ts`) takes the last free strip that ends at one. The pet is not
  mirrored, so the free room its frame keeps for the z's, the lantern and the hearts lies
  between it and the box: about 40 px while it hops, against 16 px on the right.
- A repeated picture is not drawn again: about half the ticks of a sleeping pet.
- If the `Client` fails (`ui.fault`), the pet stays in the band until the mod loads again.

Checked on 2026-12-27 with the test kit, against the PNG sheets pixel by pixel, and on a
page with the app's own Box styles; the left side also by running the layout code of
Claude.app 20.3155.1 on a page laid out like the chat pane. In the app itself only an earlier preview of the fly
agaric has been seen there, without the click, the hearts and the puff.

## Monsters

The boss fight puts code-review findings next to the pet as pixel monsters, one
kind per category of finding. The fight's rules, drawing code and generated
sheets live in `hooks/fight/` (`rules.ts`, `art.ts`, `demo.ts`, `art/`). They are drawn
by `art/monsters.py`, with the pets' light, outline and helpers.

- **Frame**: a square of 32 (small), 48 (medium) or 64 pixels (the boss, the band's full
  height), one art pixel per CSS pixel as on the pet. So each size is a drawing of its
  own: a kind is one function that places its shapes in units of a sixteenth of the frame
  and rounds them there, and the faces, stars and thin lines have a drawing per size.
  A bigger monster has more detail, not bigger pixels. (Up to 0.10.0 one 16x16 drawing
  was shown at zoom 2, 3 and 4.)
- **Shared with the pets**: the plum outline, lighter at the top left; light from the top
  left; ramps of 7 steps whose shadows lean plum; the ground shadow on the frame's bottom
  two rows, where the pet's lies; the 5x6 eyes with the catch light top left (4x5 and 3x4
  on the smaller two). Monsters scowl where the pets blush: a slanted brow, small fangs.
- **Layers**: legs, head, shell and arms are outlined one by one and then stacked, so a
  line parts them. Legs, stalks and antennae are 1-2 px of fill with the outline round
  them, so they read on both page colours.
- **One ramp per kind**, each looked at on `#f6f1ea` and on `#1e1b22`:

| Kind | Finding | View | Ramp |
| --- | --- | --- | --- |
| beetle | correctness, security, bugs | front: a domed shell split down the middle, the face on the head under it | violet-blue, a teal sheen top left |
| snail | efficiency | side, facing the pet; marches off facing right, the light still top left | ochre spiral shell, grey-green body |
| ghost | test coverage | front, floating off the ground | bone white, lilac shadow |
| slime | anything else | front, a dome on the ground | lime, lighter low on the right where the light comes out |

### Sheets

| Sheet | Frames | fps | What happens |
| --- | --- | --- | --- |
| idle | 4 | 4 | the beetle swings its antennae and the snail its stalks, the ghost bobs and its hem drifts, the slime swells |
| hit | 3 | 5 | a recoil of 2-3 px away from the pet, first in white (outline kept), then in colour with the eyes shut; the last frame is idle frame 0, so the sheet ends on the idle pose |
| knockedOut | 6 | 6 | played once: a squash (lower and wider, eyes shut), two frames of stars circling the head, a cloud, three small puffs, an empty last frame |
| march | 4 | 8 | a walk cycle in place; the travel is an `animateTransform` translate in the fight's TS, not baked into the frames. The beetle steps its legs, the snail's body slides forward under its shell, the ghost leans into the march, the slime hops |

### Hover (the vector variant)

While the pointer is over a monster its face changes: the beetle, the ghost and the slime
bare their teeth, the snail flinches with its eye squeezed shut. A tooltip shows the
finding (`<title>`). Both need the `Svg` mode with a pointer, which draws no PNG, so the
monsters stay vector by default while the pets are PNGs. The hovered pixels lie over the
plain ones inside the SVG, so they can repaint a pixel and never empty one.

### Output and checks

`generate.py` writes `art/sheets/monster-<kind>-<size>-<sheet>.png` and
`hooks/fight/art/<kind>.generated.ts`: per size and sheet, the SVG paths (`svg`, and on
`idle` the hover layer `hover`) and a base64 PNG for the png variant
(`userConfig.monsterArt`). The largest SVG, a boss snail, is about 27,000 characters of
the 131,072 an `Svg.source` may have.

`test_art.py` checks every kind, size and sheet: the frame's size, every pixel in the
declared colours, nothing on the frame's top row or side columns; every body in one piece
with a closed outline, no hole (a beetle's legs may enclose one) and no pixel below its
feet row; the last knockedOut frame empty; the last hit frame equal to idle frame 0; the
hovered idle frames filling exactly the plain ones' pixels. The frames are pinned in
`art/approved.json` as `monster:<kind>:<size>`, one entry per sheet plus `idle:hover`.

## Limits it is built for

- `Svg` has two modes on the desktop (`docs/research/desktop-svg-compatibility.md`).
  Interactive mode scrubs `<image>` out, so a PNG draws nothing there. Image mode (no
  `isInteractive`) draws a PNG and runs SMIL, and gets no pointer. The pets, the puff and
  the hearts use image mode; the vector monsters use interactive mode for their hover.
- `Svg.source` is capped at 131,072 characters; `generate.py` fails a sheet over it. The
  largest pet sheet, hover included, is about 20,000 characters. The SVG paths of 0.9.1
  took up to 59,000.
- `BesidePrompt`, the cell beside the message box, takes no `Svg` and no `Image` on the
  desktop. The pet stands there drawn from Boxes ("Beside the message box").
- The desktop keeps an `Svg` across a redraw only while its `source` and `alt` stay the
  same. A change restarts its loop at frame 0. So the pet's source depends on the species
  and mood alone, and its `alt` leaves out the speech line. The puff gets its own `Svg`.
- The frame the loop has reached is an estimate. `register.tsx` notes when the pet's
  current source was first drawn and counts frames from then. A mod reload, or the
  desktop rebuilding the band without a redraw from the mod, leaves that time stale until
  the mood next changes. Then a puff can start a few pixels off the pore.
- The terminal keeps the text faces from `terminalPet`, one per species, such as
  `(o.o)` and `{o.o}`. `Image` draws pixels only in kitty, Ghostty and iTerm2 3.5+, and
  would make the band several rows taller.

## How a pet is drawn

Files in `art/pets/`:

- `canvas.py`: the frame, the light, the outline, stem, feet and hands, the face.
- `outfit.py`: the bow, the boots and the crown, and how each hangs on the body.
- `capped.py`: the fifteen poses as a table of whole numbers (`keys`), the dome and the gills.
- `fly_agaric.py`, `chanterelle.py`, `morel.py`, `button.py`, `puffball.py`: each has its
  ramps and one function, `draw(key, lag, glow)`, that returns the body's pixels and where
  the face, the hand and the cap's top are.
- `robot.py`: the robot, rigid parts drawn in code.
- `cutout.py`: loads a sketch, cuts it into parts and moves them (`Rig`).
- `characters.py`: the eight characters cut from a sketch: rows, columns, ramps, and what only one does.
- `sketches/`: the nine sketches and their prompts.
- `effects.py`: z's, bubble, puff, spores, lantern, hearts, confetti, rain, tear.
- `moods.py`: the nine moods and the list of species.

Up to 0.9.1 the pets were character grids fixed by hand, because an earlier renderer
scaled a shape by a fraction in every frame and its outline and shading crawled. This
code does not bring that back: a pose is geometry with whole-number sizes, or a sketch cut on
whole rows and columns. It is drawn once, and frames only move and hold it. What drawing in
code costs: a single pixel cannot be nudged by hand. What it gives: a wider cap is one number,
in every pose at once, and 96x64 is past the size where hand-typed grids stay reliable.

To add a species, write its file with `draw`, `NAME`, `ZEDS_X`, `BOW_AT` and `CROWN_AT`, add it to `SPECIES` in
`moods.py`, then add its file in `hooks/pet/art/`, its entry in `SPECIES` in `hooks/pet/art/index.ts`
and its model in `hooks/pet/choose.ts`. Its name goes into `Mushroom` in `types/index.d.ts`.

To add a character cut from a sketch, leave out the file with `draw` and the entry in `SPECIES` of
`moods.py`:

1. Save the sketch as `sketches/<name>.png`: 60x60 px, RGBA, one image pixel per art pixel, with no
   half-transparent pixel, the character in the top left corner and everything else transparent.
2. Add a class for it in `characters.py` and list it in `CAST`, from which `moods.py` takes it.
   `last_row` is the row of the trunk's bottom outline, above the feet; `foot_rows` is what is left
   for them: 3 or 4, and 8 for the LED's leads. One row too low doubles the line over the feet.
3. Choose the rows and columns of the poses. The row of `face_at` and `hand_row` must be in none
   of `skipped_rows`, `squash_rows` and `lag_rows`, `head_end` not in `skipped_rows`, and the column
   `middle` in no pair of `wide_columns`: the drawing is placed by them.
4. Run `generate.py`. All species share one width beside the message box, columns 7 to 93 of the
   frame (`COLUMNS_USED` in `rows/hearts.generated.ts`). A character that fills a column outside
   them widens the place for every species, so keep it inside.
5. Add its file in `hooks/pet/art/`, its entry in `SPECIES` in `hooks/pet/art/index.ts`, its look in
   `BY_LOOK` in `hooks/pet/choose.ts` and its name in `Character` in `types/index.d.ts`.

## Prompts for concept art (ChatGPT Pro, Gemini Pro)

Use these to explore a different direction or a new species. They give a reference
to redraw from, not sprites to drop in. (The characters' sketches are used pixel by pixel; their
prompts are in `art/pets/sketches/prompts.md`.)

To use a result:

1. Find the art-pixel size of the image (the width of the thinnest outline run).
2. Snap every image pixel to the nearest palette colour first, then reduce each
   art-pixel cell to the colour that appears most often in it. Do not downscale with
   a resampling filter or let a quantizer choose: Pillow's `quantize()` dithers by
   default, so pass `dither=Image.Dither.NONE` if you use it.
3. Redraw what you like in `art/pets/` (shape, proportions, texture).

### Family model sheet

> Pixel art character model sheet, five tiny mushroom people standing in a row on a
> plain flat light background, each 50 pixels tall on a strict pixel grid, no
> anti-aliasing, no gradients, 1-pixel dark plum outline (#2a1a2f). All five share
> the same body: a short cream barrel-shaped stem with a slight belly, two stubby
> toes, round 7-pixel hands, a face on the stem just under the cap with two 5x6-pixel
> black eyes eight pixels apart, each with one white highlight pixel, pink cheeks and
> a small smile. Only the caps differ: (1) fly agaric, wide red dome with cream
> spots; (2) chanterelle, apricot-orange funnel with a wavy rim and ridges running
> down the stem; (3) puffball, a round bone-white ball with tiny warts and a pore on
> top, no stem; (4) morel, tall tapering tan honeycomb cap; (5) plain warm-grey button
> mushroom. Single light source from the top left, hue-shifted shading (shadows toward
> plum, highlights toward butter yellow), 7 colours per material. Cosy, readable at
> very small size, original style, not in the style of any existing game.

### One species, animation strip

> Pixel art animation strip, 8 frames in one row, of a tiny fly agaric mushroom
> person (red dome cap with cream spots, cream barrel stem, face on the stem, 5x6-pixel
> eyes with a white highlight, stubby arms), each frame 96x64 pixels on a strict grid,
> 1-pixel dark plum outline, no anti-aliasing. Frames: standing, crouching (squashed
> wide), take-off (stretched tall, arms up, mouth open), rising, peak with the cap
> lifting a pixel off the stem, falling, landing (squashed wide, cap pressing down),
> recovering. A small soft shadow on the ground that shrinks as it rises. Same
> character proportions in every frame. Plain flat background.

### Max-effort pose

> Pixel art, a tiny mushroom person 50 pixels tall floating a few pixels above the
> ground, holding a short wooden stick over its shoulder with a 10x11-pixel brass
> lantern swinging from the tip, warm light pooling on the ground beneath it. The
> gills under its cap glow soft yellow, and a thin stream of glowing spores rises from
> the cap. 1-pixel plum outline, single top-left light plus the lantern's glow, strict
> pixel grid, no anti-aliasing, plain dark background. Shown twice: on a light
> background and on a dark one.

### Notes for both tools

- Both drift off the grid. Ask for "strict pixel grid, no anti-aliasing" and check
  by zooming in.
- Ask for one character per image when consistency matters more than comparison.
- Give the palette hex values in the prompt. Without them both tools wander toward
  saturated defaults.
