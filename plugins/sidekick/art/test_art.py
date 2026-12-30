"""Checks for the art. generate.py runs them after every build; they also run alone:

    uv run --with pillow python plugins/sidekick/art/test_art.py

The pets (art/pets/):
1. Every pixel of every frame, hovered ones included, is one of the declared colours
   (the ramps, the face, the effects) or a blush of one. A frame has no alpha.
2. Nothing touches the frame's top row or its side columns: the edge would cut it.
3. The body holds together in every frame, effects left out: one piece, no gap in its
   outline, no enclosed hole (a species with MAY_ENCLOSE: one, right of column 50).
4. The pet's box stays put: in no frame does a body stand lower than its feet row.
5. The hearts and the tool-call puff end on an empty frame; the two moods played once
   (cheer, sad) start and end on the pet at rest.
6. Each outfit petting earns (outfit.py): its colours declared, nothing at the frame's edge,
   and no pixel of a mouth hidden under it.
7. The characters (characters.py, robot.py): no raised arm in the box of an eye; a waving hand
   near the body (HAND_REACH, LONG_ARMS); every raised arm in one piece and at least 5 px thick
   from the shoulder to the hand, outline included; no tear below the row where the head ends in
   that frame, or above the row it starts from.
The monsters (monsters.py), each kind at each size:
8. The same for their colours, the frame's edge and their bodies (a beetle's legs may
   enclose a hole); the last knockedOut frame empty; the last hit frame the same as
   idle frame 0; the hovered idle frames filling exactly the plain ones' pixels, since
   the vector hover layer can repaint a pixel but never empty one.
All of it:
9. Every frame is the one that was approved: art/approved.json holds a hash per
   frame, and one per mood of each outfit. To accept a deliberate change, look at the new frames first, then rerun with
   --approve (generate.py --approve does the same) and commit approved.json with it.
"""

import hashlib
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import monsters  # noqa: E402
from pets import canvas, effects, moods, outfit, puffball  # noqa: E402
from pets.canvas import neighbours, pieces  # noqa: E402

APPROVED = os.path.join(HERE, 'approved.json')


def check_frames(frames, palette):
    """Every pixel in the palette (a Frame has no alpha)."""
    for i, F in enumerate(frames):
        bad = sorted(set(F.px.values()) - palette)
        if bad:
            raise AssertionError(f'frame {i}: colours outside the palette: {bad[:4]}')


def colours_in(value):
    """Every '#rrggbb' in a module constant, however deep."""
    if isinstance(value, str):
        return {canvas.rgb(value)} if len(value) == 7 and value[0] == '#' else set()
    if isinstance(value, dict):
        return set().union(*map(colours_in, value.values()))
    if isinstance(value, (list, tuple)):
        return set().union(set(), *map(colours_in, value))
    return set()


def palette(sp):
    skin = set().union(*(colours_in(v) for m in (canvas, sp) for v in vars(m).values()))
    return skin | {canvas.blush(c) for c in skin} | set().union(*(colours_in(v) for v in vars(effects).values()))


def shape_problems(px, w=canvas.W, h=canvas.H, foot=canvas.FOOT, may_enclose=False, handle=False):
    """What is wrong with one body, a {pixel: colour} without effects or shadow."""
    problems = []
    plum = {canvas.rgb(canvas.OUTLINE), canvas.rgb(canvas.OUTLINE_LIT)}
    gaps = sorted(p for p, c in px.items() if canvas.rgb(c) not in plum and any(q not in px for q in neighbours(*p)))
    if gaps:
        problems.append(f'no outline at {gaps[:3]}')
    if len(pieces(px)) > 1:
        problems.append(f'in {len(pieces(px))} pieces')
    empty = {(x, y) for x in range(-1, w + 1) for y in range(-1, h + 1)} - set(px)
    holes = [min(p) for p in pieces(empty) if (-1, -1) not in p]
    if holes and not may_enclose and not (handle and len(holes) == 1 and holes[0][0] > 50):
        problems.append(f'a hole at {holes[:3]}')
    low = max(y for _x, y in px)
    if low > foot:
        problems.append(f'stands on row {low}, below its feet row {foot}')
    return problems


def pet_sheets(name):
    out = {}
    for mood, (frames, _fps) in moods.sheets(name).items():
        out[mood] = frames
    for mood, (frames, _fps) in moods.sheets(name, hover=True).items():
        out[f'{mood}:hover'] = frames
    if name == puffball.NAME:
        out['tool-call'] = puffball.tool_call()[0]
    return out


# how far a waving hand's middle may be from the body's side, and how thin a raised arm may get
HAND_REACH, ARM_THICK = {'wave': 10, 'wave-out': 14}, 5
LONG_ARMS = {'led': {'wave': 12, 'wave-out': 17},  # its arms are wires
             'robot': {'wave': 14, 'wave-out': 18}}  # accepted as they are


def arm_problems(name, key, lag, glow, lean):
    """What is wrong with the raised arms of one body: `over` holds them and nothing else."""
    _px, a = moods.outlined_body(name, key, lag, glow, lean)
    arm = a.get('over')
    if not arm:
        return []
    x, y = a['face'][0] + canvas.sway(lean)(a['face'][1] + 3), a['face'][1]
    # each eye's whole box, from the sparkling eye's first row, which is the highest, to the last
    eyes = {(x + ex + i, y + j) for ex in canvas.EYE_X for i in range(5) for j in range(-1, 6)}
    problems = [f'{len(eyes & set(arm))} px of a raised arm on an eye'] if eyes & set(arm) else []
    most = LONG_ARMS.get(name, HAND_REACH).get(key)
    if most and a['hand'][0] - a['side'] > most:
        problems.append(f"the hand is {a['hand'][0] - a['side']} px from the body, over {most}")
    if len(pieces(arm)) != len(a['lines']):
        problems.append(f"{len(a['lines'])} raised, in {len(pieces(arm))} pieces")
    for line in a['lines']:
        thick = min(thickness(arm, q) for q in line)
        if thick < ARM_THICK:
            problems.append(f'a raised arm is {thick} px thick at its thinnest, under {ARM_THICK}')
    return problems


def thickness(px, q):
    """How long the shorter of the two straight runs through q is, along its row and its column.
    0 in a gap."""
    def run(dx, dy):
        n, (x, y) = 0, q
        while (x, y) in px:
            n, x, y = n + 1, x + dx, y + dy
        return n
    return max(0, min(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1)) - 1)


def tear_problems(sp):
    """Where a tear of `sad` is below the head as it is in that frame, or above the row the tear
    starts from, or where no tear shows."""
    count, problems, draw = 0, set(), effects.tear

    def watched(F, t, mouth, *args):
        nonlocal count
        alone = canvas.Frame()
        draw(alone, t, mouth, *args)
        rows, first, last = [y for _x, y in alone.px], mouth[1] - 1, F.anchor['head_end']
        count += bool(rows)
        if rows and max(rows) > last:
            problems.add(f'a tear on row {max(rows)}, below the head, which ends on row {last}')
        if rows and min(rows) < first:
            problems.add(f'a tear on row {min(rows)}, above row {first}, where it starts')
        draw(F, t, mouth, *args)

    effects.tear = watched
    try:
        moods.sad(sp)
    finally:
        effects.tear = draw
    return sorted(problems) if count else ['no tear shows']


def pet_check(name):
    """One species as it comes: what is wrong, and a hash per frame."""
    sp, problems = moods.SPECIES[name], []
    pal, sheets = palette(sp), pet_sheets(name)
    for mood, frames in sheets.items():
        try:
            check_frames(frames, pal)
        except AssertionError as e:
            problems.append(f'{name} {mood}: {e}')
        edge = [i for i, F in enumerate(frames) if any(y == 0 or x in (0, F.w - 1) for x, y in F.px)]
        if edge:
            problems.append(f'{name} {mood}: frames {edge} touch the frame edge')
    for mood in moods.ONCE:
        frames, rest = moods.sheets(name)[mood][0], moods.frame(sp).px
        if frames[0].px != rest or frames[-1].px != rest:
            problems.append(f'{name} {mood}: does not start and end at rest')
    for (body, key, lag, glow, lean) in sorted(moods.drawn):
        if body == name:
            px, anchor = moods.outlined_body(body, key, lag, glow, lean)
            problems += [f'{name} {key} (lag {lag}, lean {lean}): {p}'
                         for p in shape_problems(px, handle=getattr(sp, 'MAY_ENCLOSE', False))]
            if 'head_end' in anchor:  # a character
                problems += [f'{name} {key} (lag {lag}): {p}' for p in arm_problems(body, key, lag, glow, lean)]
    if 'head_end' in moods.frame(sp).anchor:
        problems += [f'{name} sad: {p}' for p in tear_problems(sp)]
    return problems, {name: {mood: [frame_hash(F) for F in frames] for mood, frames in sheets.items()}}


MOUTH = {canvas.rgb(canvas.FACE['m']), canvas.rgb(canvas.FACE['n'])}


def outfit_sheets(name, stage):
    return {mood + (':hover' if hover else ''): frames for hover in (False, True)
            for mood, (frames, _fps) in moods.sheets(name, hover, stage).items()}


def outfit_check(name):
    """One species in every outfit: what is wrong, and a hash per mood."""
    problems, pins = [], {}
    pal = palette(moods.SPECIES[name]) | colours_in(vars(outfit))
    style = getattr(moods.SPECIES[name], 'FACE_STYLE', None)
    mouth = MOUTH | (colours_in(canvas.BEAK_TONES) if style and style.beak else set())
    bare = outfit_sheets(name, 0)
    for stage in range(1, outfit.STAGES + 1):
        pins[f'{name}:outfit-{stage}'] = {}
        for mood, frames in outfit_sheets(name, stage).items():
            what = f'{name} {mood}, outfit {stage}'
            try:
                check_frames(frames, pal)
            except AssertionError as e:
                problems.append(f'{what}: {e}')
            # `worn` still has what the frame's edge cut off.
            if any(y < 1 or not 0 < x < F.w - 1 for F in frames for x, y in F.worn):
                problems.append(f'{what}: touches the frame edge')
            hidden = [i for i, (A, B) in enumerate(zip(bare[mood], frames))
                      if any(v in mouth and B.px[q] != v for q, v in A.px.items())]
            if hidden:
                problems.append(f'{what}: hides the mouth in frames {hidden}')
            joined = ''.join(map(frame_hash, frames)).encode()
            pins[f'{name}:outfit-{stage}'][mood] = [hashlib.sha256(joined).hexdigest()[:16]]
    return problems, pins


def once_problems():
    problems = []
    for what, frames in (('hearts', effects.hearts()[0]), ('tool-call puff', puffball.tool_call()[0])):
        if frames[-1].px:
            problems.append(f'{what}: the last frame is not empty')
        blank = [i for i, F in enumerate(frames[:-1]) if not F.px]
        if blank:
            problems.append(f'{what}: frames {blank} are empty before the end')
        if any(y == 0 or x == F.w - 1 for F in frames for x, y in F.px):
            problems.append(f'{what}: touches the frame edge')
    return problems


def frame_hash(F):
    return hashlib.sha256(F.image().tobytes()).hexdigest()[:16]


def hashes():
    """The monsters' and the effects' frames; the pets' come from pet_check."""
    out = {}
    for kind in monsters.KINDS:
        for size in monsters.SIZES:
            pins = {sheet: [frame_hash(F) for F in frames]
                    for sheet, (frames, _fps) in monsters.sheets(kind, size).items()}
            pins['idle:hover'] = [frame_hash(F) for F in monsters.hover(kind, size)]
            out[f'monster:{kind}:{size}'] = pins
    out['effects'] = {'hearts': [frame_hash(F) for F in effects.hearts()[0]]}
    return out


def monster_problems():
    """Everything wrong with the monster sheets, one line each (check 8)."""
    pal = set().union(*(colours_in(v) for m in (canvas, effects, monsters) for v in vars(m).values()))
    problems = []
    for kind in monsters.KINDS:
        for size, side in monsters.SIZES.items():
            what, sheets = f'{kind} {size}', monsters.sheets(kind, size)
            assert tuple(sheets) == monsters.SHEETS
            hovered, plain = monsters.hover(kind, size), sheets['idle'][0]
            for sheet, frames in {**{n: f for n, (f, _fps) in sheets.items()}, 'idle:hover': hovered}.items():
                try:
                    check_frames(frames, pal)
                except AssertionError as e:
                    problems.append(f'{what} {sheet}: {e}')
                if any((F.w, F.h) != (side, side) for F in frames):
                    problems.append(f'{what} {sheet}: a frame is not {side}x{side}')
                edge = [i for i, F in enumerate(frames) if any(y == 0 or x in (0, side - 1) for x, y in F.px)]
                if edge:
                    problems.append(f'{what} {sheet}: frames {edge} touch the frame edge')
            if sheets['knockedOut'][0][-1].px:
                problems.append(f'{what} knockedOut: the last frame is not empty')
            if sheets['hit'][0][-1].px != plain[0].px:
                problems.append(f'{what} hit: the last frame is not idle frame 0')
            moved = [i for i, (A, B) in enumerate(zip(plain, hovered)) if A.px.keys() != B.px.keys()]
            if moved or len(hovered) != len(plain):
                problems.append(f'{what} idle: hovered frames {moved} fill other pixels than the plain ones')
    for pose in sorted(monsters.drawn):
        px, _face = monsters.body(*pose)
        side = monsters.SIZES[pose[1]]
        problems += [f'{pose}: {p}' for p in
                     shape_problems(px, side, side, side - 3, may_enclose=pose[0] == 'beetle')]
    return problems


def run(approve=False):
    with ProcessPoolExecutor(min(len(moods.SPECIES), os.cpu_count() or 1)) as pool:
        checked = pool.map(pet_check, moods.SPECIES)
        outfits = list(pool.map(outfit_check, moods.SPECIES))
        checked = list(checked)
    problems = [p for bad, _pins in checked for p in bad] + once_problems()
    problems += [p for bad, _pins in outfits for p in bad]
    if problems:
        sys.exit('Pets:\n  ' + '\n  '.join(problems))
    problems = monster_problems()
    if problems:
        sys.exit('Monster art:\n  ' + '\n  '.join(problems))
    now = hashes()
    for _bad, pins in checked + outfits:
        now.update(pins)
    if approve or not os.path.exists(APPROVED):
        with open(APPROVED, 'w') as fh:
            json.dump(now, fh, indent=1, sort_keys=True)
            fh.write('\n')
        print('approved', sum(len(v) for m in now.values() for v in m.values()), 'frames ->',
              os.path.relpath(APPROVED, HERE))
        return
    with open(APPROVED) as fh:
        was = json.load(fh)
    changed = []
    for name, pins in now.items():
        for mood, hs in pins.items():
            old = was.get(name, {}).get(mood)
            if old is None:
                changed.append(f'{name} {mood}: not approved yet')
            elif len(old) != len(hs):
                changed.append(f'{name} {mood}: {len(old)} frames approved, now {len(hs)}')
            else:
                diff = [i for i, (a, b) in enumerate(zip(old, hs)) if a != b]
                if diff:
                    changed.append(f'{name} {mood}: frames {diff} changed')
    if changed:
        sys.exit('Approved frames changed (look at them, then rerun with --approve):\n  '
                 + '\n  '.join(changed))
    pets = sum(len(v) for name, m in now.items() if not name.startswith('monster:') and ':outfit-' not in name
               for v in m.values())
    mons = sum(len(v) for name, m in now.items() if name.startswith('monster:') for v in m.values())
    print(f'monsters: {len(monsters.KINDS)} kinds, {mons} frames, palette and shape ok')
    print(f'outfits: {outfit.STAGES} for each of {len(moods.SPECIES)} species, colours, edges and mouths ok')
    print('pets:', pets, 'frames, palette and shape ok; every frame matches art/approved.json')


if __name__ == '__main__':
    run(approve='--approve' in sys.argv)
