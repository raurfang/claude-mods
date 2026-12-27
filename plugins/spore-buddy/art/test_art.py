"""Checks for the art. generate.py runs them after every build; they also run alone:

    uv run --with pillow python plugins/spore-buddy/art/test_art.py

The pets (art/pets/):
1. Every pixel of every frame, hovered ones included, is one of the declared colours
   (the ramps, the face, the effects) or a blush of one. A frame has no alpha.
2. Nothing touches the frame's top row or its side columns: the edge would cut it.
3. The body holds together in every frame, effects left out: one piece, no gap in its
   outline, no enclosed hole.
4. The pet's box stays put: in no frame does a body stand lower than its feet row.
5. The hearts and the tool-call puff end on an empty frame; the two moods played once
   (cheer, sad) start and end on the pet at rest.
6. Each outfit petting earns (outfit.py): its colours declared, nothing at the frame's edge,
   and no pixel of a mouth hidden under it.
The monsters (monsters.py), each kind at each size:
7. The same for their colours, the frame's edge and their bodies (a beetle's legs may
   enclose a hole); the last knockedOut frame empty; the last hit frame the same as
   idle frame 0; the hovered idle frames filling exactly the plain ones' pixels, since
   the vector hover layer can repaint a pixel but never empty one.
All of it:
8. Every frame is the one that was approved: art/approved.json holds a hash per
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


def neighbours(x, y):
    return (x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)


def pieces(points):
    left, out = set(points), []
    while left:
        stack = [left.pop()]
        piece = set(stack)
        while stack:
            for q in neighbours(*stack.pop()):
                if q in left:
                    left.remove(q)
                    piece.add(q)
                    stack.append(q)
        out.append(piece)
    return out


def shape_problems(px, w=canvas.W, h=canvas.H, foot=canvas.FOOT, may_enclose=False):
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
    if holes and not may_enclose:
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


def pet_problems(name):
    sp, problems = moods.SPECIES[name], []
    pal = palette(sp)
    for mood, frames in pet_sheets(name).items():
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
            px, _anchor = moods.outlined_body(body, key, lag, glow, lean)
            problems += [f'{name} {key} (lag {lag}, lean {lean}): {p}' for p in shape_problems(px)]
    return problems


MOUTH = {canvas.rgb(canvas.FACE['m']), canvas.rgb(canvas.FACE['n'])}


def outfit_sheets(name, stage):
    return {mood + (':hover' if hover else ''): frames for hover in (False, True)
            for mood, (frames, _fps) in moods.sheets(name, hover, stage).items()}


def outfit_check(name):
    """One species in every outfit: what is wrong, and a hash per mood."""
    problems, pins = [], {}
    pal = palette(moods.SPECIES[name]) | colours_in(vars(outfit))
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
                      if any(v in MOUTH and B.px[q] != v for q, v in A.px.items())]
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
    out = {name: {mood: [frame_hash(F) for F in frames] for mood, frames in pet_sheets(name).items()}
           for name in sorted(moods.SPECIES)}
    for kind in monsters.KINDS:
        for size in monsters.SIZES:
            pins = {sheet: [frame_hash(F) for F in frames]
                    for sheet, (frames, _fps) in monsters.sheets(kind, size).items()}
            pins['idle:hover'] = [frame_hash(F) for F in monsters.hover(kind, size)]
            out[f'monster:{kind}:{size}'] = pins
    out['effects'] = {'hearts': [frame_hash(F) for F in effects.hearts()[0]]}
    return out


def monster_problems():
    """Everything wrong with the monster sheets, one line each (check 7)."""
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
        outfits = list(pool.map(outfit_check, moods.SPECIES))
    problems = [p for name in moods.SPECIES for p in pet_problems(name)] + once_problems()
    problems += [p for bad, _pins in outfits for p in bad]
    if problems:
        sys.exit('Pets:\n  ' + '\n  '.join(problems))
    problems = monster_problems()
    if problems:
        sys.exit('Monster art:\n  ' + '\n  '.join(problems))
    now = hashes()
    for _bad, pins in outfits:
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
