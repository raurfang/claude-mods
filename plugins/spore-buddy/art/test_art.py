"""Checks for the species drawn from key grids (art/keys/). generate.py runs them
after every build; they also run alone:

    uv run --with pillow python plugins/spore-buddy/art/test_art.py

1. Every pixel of every frame is opaque or empty (a key-grid frame has no alpha)
   and its colour is in the species' palette, the shared faces and effects, or a
   blush of one of those colours.
2. Nothing is drawn on row 0 of any frame, effects included: a puff or spore that
   reaches the top edge loses its outline there.
3. The body holds together in every frame (effects left out): no fill pixel next to
   transparency without an outline pixel between (an outline hole), and no small
   piece of fill joined to the rest only through outline (a hand that floats on a
   dark page).
4. Every frame is the frame that was approved: art/keys/approved.json holds a hash
   per frame, per mood, per ported species. A change to a grid, a timing or an
   effect that touches an approved frame fails here, so a later pass cannot change
   approved art without saying so. To accept a deliberate change, look at the new
   frames first, then rerun with --approve (generate.py --approve does the same)
   and commit approved.json with the art.
5. The hovered frames (ART.md, "Hover") pass checks 1, 2 and 4 too (as moods named
   "<mood>:hover"), and each fills exactly the pixels its plain frame fills: the
   desktop lays the hovered pixels over the plain sheet, and an overlay can repaint
   a pixel but cannot empty one.
6. The boss-fight monsters (keys/monsters.py, ART.md "Monsters"): every frame
   16x16, every pixel opaque or empty and in the monster palette, the shared
   faces or the ground shadow; the body closed in the idle, hit and march frames
   (check 3, with the antennae and legs left out: they are 1 px lines); the last
   knockedOut frame empty; the last hit frame the same as idle frame 0; the
   hovered idle frames filling exactly the plain ones' pixels. They are pinned
   like the pets, as "monster:<kind>" with one entry per sheet and "idle:hover".
7. The hearts on a pet (keys/effects.py, ART.md "Hearts"): every pixel opaque
   or empty and in the effects palette, nothing on row 0, no outline hole, a
   heart in every frame but the last, and the last frame empty, since the
   animation stops on it. They are pinned as "effects": {"hearts": [...]}.
"""

import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from keys import PORTED, effects, faces, hover_sheets, monsters  # noqa: E402
from keys.compose import OUTLINE, blush, check_frames, hexrgb  # noqa: E402

APPROVED = os.path.join(HERE, 'keys', 'approved.json')
SHADOW = ['#4f4054']


def palette(mod):
    base = [hexrgb(c) for c in mod.PALETTE + faces.COLOURS + effects.COLOURS + SHADOW]
    return base + [blush(c) for c in base]


EFFECTS = ('zeds', 'bubble', 'spores', 'lantern', 'resting_lantern', 'puff')


def body_sheets(mod):
    """The species' sheets drawn with every effect left out."""
    saved = {n: getattr(effects, n) for n in EFFECTS}
    try:
        for n in EFFECTS:
            setattr(effects, n, lambda *a, **k: None)
        getattr(mod, '_CACHE', {}).clear()
        return dict(mod.sheets())
    finally:
        for n, f in saved.items():
            setattr(effects, n, f)
        getattr(mod, '_CACHE', {}).clear()


def body_problems(F):
    """Outline holes and floating pieces in one body-only frame (the frame's own
    size: 48x32 for a pet, 16x16 for a monster)."""
    out = hexrgb(OUTLINE)
    shadow = {hexrgb(c) for c in SHADOW}
    fill = {p for p, c in F.px.items() if c != out and c not in shadow and p[1] != F.h - 1}
    holes = [(x, y) for (x, y) in fill
             for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
             if 0 <= q[0] < F.w and 0 <= q[1] < F.h and q not in F.px]
    pieces, left = [], set(fill)
    while left:
        stack = [left.pop()]
        piece = set(stack)
        while stack:
            x, y = stack.pop()
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in left:
                    left.remove(q)
                    piece.add(q)
                    stack.append(q)
        pieces.append(piece)
    floating = [min(p) for p in pieces if len(p) < 20]
    return sorted(set(holes))[:3], floating[:3]


def frame_hash(F):
    return hashlib.sha256(F.image().tobytes()).hexdigest()[:16]


def hashes():
    out = {}
    for name, mod in sorted(PORTED.items()):
        out[name] = {mood: [frame_hash(F) for F in frames] for mood, (frames, _fps) in mod.sheets().items()}
        if hasattr(mod, 'tool_call'):
            out[name]['tool-call'] = [frame_hash(F) for F in mod.tool_call()[0]]
        for mood, frames in hover_sheets(mod).items():
            out[name][f'{mood}:hover'] = [frame_hash(F) for F in frames]
    for kind in monsters.KINDS:
        pins = {sheet: [frame_hash(F) for F in frames] for sheet, (frames, _fps) in monsters.sheets(kind).items()}
        pins['idle:hover'] = [frame_hash(F) for F in monsters.hover(kind)]
        out[f'monster:{kind}'] = pins
    out['effects'] = {'hearts': [frame_hash(F) for F in effects.hearts()[0]]}
    return out


def hearts_problems():
    """Everything wrong with the hearts on a pet (check 7), one line each."""
    frames, _fps = effects.hearts()
    problems = []
    try:
        check_frames(frames, [hexrgb(c) for c in effects.COLOURS])
    except AssertionError as e:
        problems.append(f'hearts: {e}')
    top = [i for i, F in enumerate(frames) if any(y == 0 for (_x, y) in F.px)]
    if top:
        problems.append(f'hearts: frames {top} draw on row 0, the top edge')
    if frames[-1].px:
        problems.append('hearts: the last frame is not empty')
    for i, F in enumerate(frames[:-1]):
        if not F.px:
            problems.append(f'hearts: frame {i} is empty before the end')
        holes, _floating = body_problems(F)
        if holes:
            problems.append(f'hearts frame {i}: outline hole next to {holes}')
    return problems


MONSTER_BODY = ('idle', 'hit', 'march')  # knockedOut has stars and a poof, not a body


def monster_problems():
    """Everything wrong with the monster sheets, one line each (check 6)."""
    pal = [hexrgb(c) for c in monsters.PALETTE + faces.COLOURS + SHADOW]
    problems = []
    for kind in monsters.KINDS:
        sheets = monsters.sheets(kind)
        if tuple(sheets) != monsters.SHEETS:
            problems.append(f'{kind}: sheets {tuple(sheets)}, expected {monsters.SHEETS}')
            continue
        hovered = monsters.hover(kind)
        plain = sheets['idle'][0]
        bodies = monsters.sheets(kind, lines=False)  # antennae and legs are 1 px lines
        every = dict(sheets, **{'idle:hover': (hovered, 0)})
        for sheet, (frames, _fps) in every.items():
            sized = [i for i, F in enumerate(frames) if (F.w, F.h) != (16, 16) or F.image().size != (16, 16)]
            if sized:
                problems.append(f'{kind} {sheet}: frames {sized} are not 16x16')
            try:
                check_frames(frames, pal)
            except AssertionError as e:
                problems.append(f'{kind} {sheet}: {e}')
            if sheet in MONSTER_BODY:
                for i, F in enumerate(bodies[sheet][0]):
                    holes, floating = body_problems(F)
                    if holes:
                        problems.append(f'{kind} {sheet} frame {i}: outline hole next to {holes}')
                    if floating:
                        problems.append(f'{kind} {sheet} frame {i}: a piece joined only through outline at {floating}')
        if sheets['knockedOut'][0][-1].px:
            problems.append(f'{kind} knockedOut: the last frame is not empty')
        if sheets['hit'][0][-1].px != plain[0].px:
            problems.append(f'{kind} hit: the last frame is not idle frame 0')
        if len(hovered) != len(plain):
            problems.append(f'{kind} idle:hover: {len(hovered)} frames, idle has {len(plain)}')
        moved = [i for i, (A, B) in enumerate(zip(plain, hovered)) if A.px.keys() != B.px.keys()]
        if moved:
            problems.append(f'{kind} idle: hovered frames {moved} fill other pixels than the plain ones')
    return problems


def run(approve=False):
    for name, mod in sorted(PORTED.items()):
        pal = palette(mod)
        sheets = dict(mod.sheets())
        if hasattr(mod, 'tool_call'):
            sheets['tool-call'] = mod.tool_call()
        for mood, frames in hover_sheets(mod).items():
            plain = sheets[mood][0]
            moved = [i for i, (A, B) in enumerate(zip(plain, frames)) if A.px.keys() != B.px.keys()]
            if moved:
                sys.exit(f'{name} {mood}: hovered frames {moved} fill other pixels than the plain ones')
            sheets[f'{mood}:hover'] = (frames, 0)
        for mood, (frames, _fps) in sheets.items():
            try:
                check_frames(frames, pal)
            except AssertionError as e:
                sys.exit(f'{name} {mood}: {e}')
            top = [i for i, F in enumerate(frames) if any(y == 0 for (_x, y) in F.px)]
            if top:
                sys.exit(f'{name} {mood}: frames {top} draw on row 0, the top edge')
        for mood, (frames, _fps) in body_sheets(mod).items():
            for i, F in enumerate(frames):
                holes, floating = body_problems(F)
                if holes:
                    sys.exit(f'{name} {mood} frame {i}: outline hole next to {holes}')
                if floating:
                    sys.exit(f'{name} {mood} frame {i}: a piece joined only through outline at {floating}')
    problems = hearts_problems()
    if problems:
        sys.exit('Hearts:\n  ' + '\n  '.join(problems))
    problems = monster_problems()
    if problems:
        sys.exit('Monster art:\n  ' + '\n  '.join(problems))
    now = hashes()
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
    for name, moods in now.items():
        for mood, hs in moods.items():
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
    pets = sum(len(v) for name, m in now.items() if not name.startswith('monster:') for v in m.values())
    mons = sum(len(v) for name, m in now.items() if name.startswith('monster:') for v in m.values())
    print(f'monsters: {len(monsters.KINDS)} kinds, {mons} frames, palette and shape ok')
    print('key-grid art: palette ok,', pets + mons, 'frames match art/keys/approved.json')


if __name__ == '__main__':
    run(approve='--approve' in sys.argv)
