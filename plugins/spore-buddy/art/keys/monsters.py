"""Boss-fight monsters: four kinds of 16x16 pixel monster, one per kind of
code-review finding (ART.md, "Monsters").

Each kind is a few key grids (one character per art pixel, as for the pets), a
legend, and the timings of its four sheets. A key is one or more parts stamped in
order (a snail's body, then its shell). Frames are composed from the keys by
whole-pixel offsets; nothing is scaled. The hit flash, the knockout's squash, stars
and poof, and the ground shadow are shared and placed from the body's own bounds.

The face uses the pets' colours (faces.LEGEND): plum eyes with a white catch light
in the top-left corner, the dark mouth. Pixels a face change repaints have their
own characters, so a closed-eye or hovered frame comes from the same grids drawn
with a few legend entries swapped: it can only repaint, never empty or fill a pixel.

This module sets no SPECIES, so keys.PORTED does not take it for a pet.
"""

import copy
import functools

from . import faces
from .compose import OUTLINE, Frame, hexrgb, part

W = H = 16  # one monster frame, in art pixels
GROUND = 15  # the row under the feet, where the shadow lies

KINDS = ('beetle', 'snail', 'ghost', 'slime')
SHEETS = ('idle', 'hit', 'knockedOut', 'march')

SHADOW = '#4f4054'  # the pets' ground shadow
WHITE = faces.LEGEND['W']  # catch lights, teeth, and the hit flash
MOUTH = faces.LEGEND['m']

# Characters every kind's legend shares. 'O' is the outline and the lower row of an
# eye (the same plum). The upper row of an eye is 'c' (its catch light) and 'e':
# shut, both take the skin colour, which leaves the lower row as a closed lid.
# 'm' is mouth. Bared teeth: 't' (teeth) and 'u' are skin that turn white and
# mouth, opening the mouth around the 'm' pixels. 'L' is line art (antennae,
# legs): a 1 px line in a mid colour of the kind's ramp, not plum, since a line
# with no fill beside it would vanish on the dark page.
FACE = {'O': OUTLINE, 'c': WHITE, 'e': OUTLINE, 'm': MOUTH}


def legend(skin, **ramp):
    """A kind's legend: the shared face and its ramp. `skin` names the ramp colour
    under the face, which the face-change characters take ('u')."""
    return dict(FACE, t=ramp[skin], u=ramp[skin], **ramp)


def shut(colours):
    """Legend entries that close the eyes (a knockout, a flinch): skin over the
    eyes' upper row."""
    return {'c': colours['u'], 'e': colours['u']}


def bared(_colours):
    """Legend entries that bare the teeth."""
    return {'t': WHITE, 'u': MOUTH}


def key(text, top=0, left=0):
    """A grid of 16-column rows laid with its top-left pixel at frame (left, top)."""
    return part(left, top, text)


def moved(p, dx=0, dy=0):
    """Part p moved by whole pixels."""
    q = copy.copy(p)
    q.x, q.y = p.x + dx, p.y + dy
    return q


def grown(p, row):
    """Part p one row taller: grid row `row` (straight sides) drawn twice, the rows
    above it moved up one pixel. The bottom stays on the ground."""
    q = copy.copy(p)
    q.rows = p.rows[:row + 1] + p.rows[row:]
    q.h = len(q.rows)
    q.y = p.y - 1
    return q


def squashed(p, drop, widen):
    """Part p squashed: the grid rows in `drop` (straight sides) left out, so it is
    shorter by that many pixels with its bottom where it was, and grid column
    `widen` drawn twice, 1 px wider."""
    q = copy.copy(p)
    rows = [r for i, r in enumerate(p.rows) if i not in drop]
    q.rows = [r[:widen + 1] + r[widen:] for r in rows]
    q.h, q.w = len(q.rows), p.w + 1
    q.y = p.y + len(drop)
    return q


# --- beetle: correctness, security, bugs. Violet-blue shell, teal sheen. --------
# Front view: a domed shell split down the middle (x 7), a head under it with the
# face, antennae and legs as separate parts so they can twitch.

BEETLE_BODY = key('''
.....OOOOO......
...OOSADBBOO....
..OSSAADBBBCO...
.OSAAABDBBBCCO..
.OAABBBDBBCCCO..
.OBBBBBDBCCCDO..
.OBCCCCDCCCDDO..
..ODDDDDDDDDO...
...OAceAceBO....
...OAOOAOOBO....
...OButmtuBO....
....OOOOOOO.....
''', 2)

BEETLE_ANTENNAE = (key('''
...L.......L....
....L.....L.....
''', 0), key('''
..L.........L...
...LL.....LL....
''', 0))

BEETLE_LEGS = (key('''
.L...........L..
L.............L.
................
...L.......L....
''', 10), key('''
.L...........L..
LL...........LL.
................
....L.....L.....
''', 10))

BEETLE = {
    'legend': legend('A', S='#7fe6cf', A='#8a92ec', B='#5f66cf', C='#453f9e', D='#312b70',
                     L='#5f66cf'),
    'idle': [(BEETLE_BODY, BEETLE_ANTENNAE[0], BEETLE_LEGS[0]),
             (BEETLE_BODY, BEETLE_ANTENNAE[1], BEETLE_LEGS[0])],
    'march': [(BEETLE_BODY, BEETLE_ANTENNAE[0], BEETLE_LEGS[0]),
              (BEETLE_BODY, BEETLE_ANTENNAE[1], BEETLE_LEGS[1])],
    'squash': (squashed(BEETLE_BODY, (4, 5), 7),),
    'hover': bared,
}

# --- slime: everything else. Lime. ----------------------------------------------

SLIME_REST = key('''
......OOOO......
....OOAABBOO....
...OAABBBBBCO...
..OAABBBBBBBCO..
..OABceBBceBCO..
.OBBBOOBBOOBCCO.
.OBBBButtuBBCCO.
.OBBBBummuBCCDO.
.OCBBBBBBBBCDDO.
..OOOOOOOOOOOO..
''', 5)

SLIME = {
    'legend': legend('B', A='#eaffa0', B='#b4e655', C='#7cc142', D='#4a8c3e'),
    'idle': [(SLIME_REST,), (grown(SLIME_REST, 8),)],
    'march': [(SLIME_REST,), (squashed(SLIME_REST, (8,), 7),),
              (moved(grown(SLIME_REST, 8), dy=-1),), (grown(SLIME_REST, 8),)],
    'squash': (squashed(SLIME_REST, (3, 8), 7),),
    'hover': bared,
}

# --- ghost: test coverage. Bone white, lilac shadow. It floats. -----------------

GHOST_REST = key('''
.....OOOOOO.....
....OAAABBBO....
...OAABBBBBCO...
..OABceBBceBCO..
..OBBOOBBOOBCO..
..OBBButtuBBCO..
..OBBBummuBCCO..
..OBBBBBBBBCCO..
..OCBBBBBBCCDO..
..OCCOOCCOODDO..
...OO..OO..OO...
''', 2)


def lean(y):
    """The ghost leans into its march: its upper half 1 px ahead."""
    return 1 if y <= GHOST_REST.y + GHOST_REST.h // 2 else 0


GHOST = {
    'legend': legend('B', A='#fffbf2', B='#ece4d6', C='#c3b2d9', D='#8f7bb3'),
    'idle': [(GHOST_REST,), (moved(GHOST_REST, dy=-1),)],
    'march': [(GHOST_REST,), (moved(GHOST_REST, dy=-1),)],
    'lean': lean,
    'squash': (squashed(GHOST_REST, (7, 8), 7),),
    'hover': bared,
}

# --- snail: efficiency. Ochre spiral shell, grey-green body. --------------------
# Side view, facing the pet (left) while it stands; it marches off to the right,
# drawn again facing right with the light still from the top left.

SNAIL_BODY = key('''
.OOOO...........
OGGGHO..........
OGceHO..........
OGOOHO..........
OGGGHO..........
OmGHHO..........
OGGHHHHHHHHHHO..
OGHHHHHHHHHHHHO.
.OIIIIIIIIIIIIO.
..OOOOOOOOOOOO..
''', 5)

SNAIL_SHELL = key('''
........OOOO....
......OOAABBOO..
.....OAABBBBBCO.
.....OABDDDDBCO.
.....OADBBBBDCO.
.....OADBDDBDCO.
.....OBDBBDBDCO.
.....OBCDDDCDCO.
......OOCCCDOO..
........OOOO....
''', 3)

SNAIL_ANTENNAE = (key('''
.L..L...........
.L..L...........
''', 3), key('''
L..L............
.L..L...........
''', 3))

# Facing right, for the march: the same snail with the light still from the top
# left. Its head reaches back under the shell (hidden skin, columns 8-9), so when
# the body slides a pixel forward the neck stretches instead of opening a gap or
# doubling the outline against the shell. It ends at column 14, so the slide fits.
SNAIL_BODY_R = key('''
.........OOOOO..
........GGGGGHO.
........GGGceHO.
........GGGOOHO.
........GGGGGHO.
........GGGGHmO.
.OGGHHHHHHHHHHO.
OGHHHHHHHHHHHHO.
OIIIIIIIIIIIIO..
.OOOOOOOOOOOO...
''', 5)

SNAIL_SHELL_R = key('''
........OOOO....
......OOAABBOO..
.....OAABBBBBCO.
.....OABDDDDBCO.
.....OADBBBBDCO.
.....OADBDDBDCO.
.....OBDBDBBDCO.
.....OBDCDDDCCO.
......OODCCCOO..
........OOOO....
''', 3, -5)

SNAIL_ANTENNAE_R = key('''
..........L..L..
..........L..L..
''', 3)

SNAIL = {
    'legend': legend('G', A='#ffe39a', B='#e8b04f', C='#b97834', D='#7a4a2c',
                     G='#cfd9a8', H='#a2b386', I='#71806a', L='#71806a'),
    'idle': [(SNAIL_BODY, SNAIL_ANTENNAE[0], SNAIL_SHELL),
             (SNAIL_BODY, SNAIL_ANTENNAE[1], SNAIL_SHELL)],
    'march': [(SNAIL_BODY_R, SNAIL_ANTENNAE_R, SNAIL_SHELL_R),
              (moved(SNAIL_BODY_R, dx=1), moved(SNAIL_ANTENNAE_R, dx=1), SNAIL_SHELL_R)],
    'squash': (squashed(SNAIL_BODY, (1, 4), 12), SNAIL_SHELL),
    'hover': shut,  # a flinch: the eyes squeeze shut
}

ART = {'beetle': BEETLE, 'snail': SNAIL, 'ghost': GHOST, 'slime': SLIME}

# --- shared: shadow, flash, stars, poof ------------------------------------------

STAR = key('''
.g.
gsg
.g.
''')
STAR_LEGEND = {'s': faces.LEGEND['y'], 'g': '#f0a43a'}  # pale centre, gold arms

POOF = key('''
...OOO.OO...
..OpppOppO..
.OppppppppO.
OpppppppppqO
OppppppppqqO
.OppppppqqO.
..OOqqqqOO..
....OOOO....
''')
PUFF = key('''
.OO.
OppO
OpqO
.OO.
''')
POOF_LEGEND = {'O': OUTLINE, 'p': '#f6f0f7', 'q': '#c8bad8'}


def bounds(parts):
    """(left, top, right, bottom) of the parts' drawn pixels, inclusive."""
    pts = [(x, y) for p in parts for x, y, _c in p.pixels()]
    xs, ys = [x for x, _ in pts], [y for _, y in pts]
    return min(xs), min(ys), max(xs), max(ys)


def unlined(p):
    """Part p with its line art ('L') left out."""
    q = copy.copy(p)
    q.rows = [r.replace('L', '.') for r in p.rows]
    return q


def frame(kind, parts, dx=0, dy=0, colours=None, rows=None, shadow=True, lines=True):
    """One monster frame: the parts of a key moved by whole pixels, and the shadow
    on the ground under them (it does not move with dx, dy). `lines=False` leaves
    the line art out, for test_art.py's check that the body is closed."""
    F = Frame(W, H)
    for p in parts:
        F.stamp(p if lines else unlined(p), colours or ART[kind]['legend'], dx, dy, rows)
    if shadow:
        left, _top, right, _bottom = bounds(parts)
        for x in range(left + 2, right - 1):
            F.put(x, GROUND, SHADOW, only_empty=True)
    return F


def flash(F):
    """The hit flash: every pixel but the outline and shadow in the palette's white."""
    keep = {hexrgb(OUTLINE), hexrgb(SHADOW)}
    for p, c in F.px.items():
        if c not in keep:
            F.px[p] = hexrgb(WHITE)
    return F


def stars(F, parts, step):
    """Two stars circling over a knocked-out head, placed from its bounds."""
    left, top, right, _bottom = bounds(parts)
    cx = (left + right) // 2
    spots = [((left - 1, top - 2), (cx + 2, top - 3)), ((cx - 3, top - 3), (right - 1, top - 2))][step]
    for x, y in spots:
        x = min(max(0, x), W - STAR.w)
        F.stamp(moved(STAR, x, max(0, y)), STAR_LEGEND)


def poof(parts, big):
    """The cloud the monster vanishes in, centred on where its body stood."""
    left, top, right, bottom = bounds(parts)
    cx, cy = (left + right + 1) // 2, (top + bottom + 1) // 2
    F = Frame(W, H)
    if big:
        F.stamp(moved(POOF, cx - POOF.w // 2, cy - POOF.h // 2), POOF_LEGEND)
    else:
        for x, y in ((cx - 7, cy - 3), (cx + 3, cy - 4), (cx - 2, cy + 1)):
            F.stamp(moved(PUFF, x, y), POOF_LEGEND)
    return F


# Frames per second. hit: 3 frames in the fight's 600 ms. knockedOut: 6 frames,
# the empty last one reached at 833 ms, inside the fight's 900 ms. A march plays
# its walk cycle while the fight slides the sprite off: 4 fps for 2 frames, 8 for 4.
FPS = {'idle': 2, 'hit': 5, 'knockedOut': 6}


def sheets(kind, lines=True):
    """{sheet: (frames, fps)} for one kind, in SHEETS order. `lines=False` draws
    them without the line art (antennae, legs)."""
    art = ART[kind]
    draw = functools.partial(frame, kind, lines=lines)
    closed = dict(art['legend'], **shut(art['legend']))
    rest = art['idle'][0]
    idle = [draw(k) for k in art['idle']]
    hit = [flash(draw(rest, dx=1)), draw(rest, dx=1, colours=closed), draw(rest)]
    ko = []
    for step in range(3):
        F = draw(art['squash'], colours=closed)
        if step:
            stars(F, art['squash'], step - 1)
        ko.append(F)
    ko += [poof(rest, big=True), poof(rest, big=False), Frame(W, H)]
    march = [draw(k, rows=art.get('lean')) for k in art['march']]
    return {'idle': (idle, FPS['idle']), 'hit': (hit, FPS['hit']),
            'knockedOut': (ko, FPS['knockedOut']), 'march': (march, 8 if len(march) == 4 else 4)}


def hover(kind):
    """The idle frames with the hovered face: teeth bared, or a flinch."""
    art = ART[kind]
    colours = dict(art['legend'], **art['hover'](art['legend']))
    return [frame(kind, k, colours=colours) for k in art['idle']]


PALETTE = sorted({c for art in ART.values() for c in art['legend'].values()}
                 | set(STAR_LEGEND.values()) | set(POOF_LEGEND.values()) | {SHADOW, WHITE})
