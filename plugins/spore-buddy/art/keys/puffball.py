"""Puffball (Haiku): key grids and the six moods, plus the tool-call puff.

One layer: the ball, its arms and feet are one grid per key. REST, SLEEP and
LANTERN were cut from the procedural generator's frame 0 and are pixel for pixel
what the pet looked like; the others were drawn from them by hand. Warts and the
pore have their own characters (lower case, P and Q) so the lantern's glow can
light them; they draw in the ramp's colours otherwise.
"""

from . import effects as fx
from . import compose
from .compose import CX, Frame, part, shadow, timeline
from .faces import face

SPECIES = 'puffball'

LEGEND = {
    'O': '#2a1a2f',
    'A': '#fffef9', 'B': '#f5eedf', 'C': '#e0d3bb', 'D': '#b6a48e', 'E': '#7e6c66',
    # warts and their shadows, and the pore: the same colours, but they glow
    'a': '#fffef9', 'b': '#f5eedf', 'c': '#e0d3bb', 'd': '#b6a48e', 'e': '#7e6c66',
    'P': '#7e6c66', 'Q': '#b6a48e',
}
GLOWS = 'abcdePQ'

REST = part(6, 12, '''
..........OOOOOO
.......OOOBBBBBCOOO
......OAAAABPPBBCCCO
.....OAAAAaBQQBCaCCDO
....OAAAAAcBBcBCdCCDDO
...OBAAABBBBBBCCCCCDDDO
..OBBaBBaBBaBCaCCaDDaDEO
..OBBcBBcBBcCCcCCdDDdEEO
..OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCCCDDDDDEEEEEO
.OOCCCCCCCCDDDDDDEEEEEEOO
OBBDCCCDDDDDDDDDEEEEEEECCO
OCCDDDDDDDDDDDEEEEEEEEEDDO
.OOODDDDDDDDEEEEEEEEEEOOO
....OEEEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

# breath in, and the rebound: one more row under the eyes
IN = part(6, 11, '''
..........OOOOOO
.......OOOBBBBBCOOO
......OAAAABPPBBCCCO
.....OAAAAaBQQBCaCCDO
....OAAAAAcBBcBCdCCDDO
...OBAAABBBBBBCCCCCDDDO
..OBBaBBaBBaBCaCCaDDaDEO
..OBBcBBcBBcCCcCCdDDdEEO
..OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCCCDDDDDEEEEEO
..OCCCCCCCCCCDDDDDEEEEEO
.OOCCCCCCCCDDDDDDEEEEEEOO
OBBDCCCDDDDDDDDDEEEEEEECCO
OCCDDDDDDDDDDDEEEEEEEEEDDO
.OOODDDDDDDDEEEEEEEEEEOOO
....OEEEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

# anticipation squash: 2 rows lower, 1 px wider each side, flatter on top
SQUASH = part(5, 14, '''
..........OOOOOOOO
.......OOOBBBBBBBCOOO
.....OOAAAAABPPBBCCCCOO
....OAAAAAAaBQQBCaCCCDDO
...OAAAAAAAcBBcBCdCCCDDDO
..OBAAAABBBBBBBCCCCCDDDDEO
..OBBBaBBaBBaBCaCCaDDaDEEO
..OBBBcBBcBBcCCcCCdDDdEEEO
..OBBBBBBBCCCCCCCCDDDDEEEO
.OOCCCCCCCCCDDDDDDDEEEEEEOO
OBBDCCCCDDDDDDDDDDEEEEEEECCO
OCCDDDDDDDDDDDDEEEEEEEEEEDDO
.OOODDDDDDDDDEEEEEEEEEEEOOO
....OEEEEEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDEDO
.......OOOODDOODEOOOO
...........OO..OO
''')

# landing squash: 4 rows lower, 2 px wider each side
LAND = part(3, 16, '''
...........OOOOOOOOOO
........OOOBBBBBBBBBCOOO
......OOAAAAAABPPBBCCCCDOO
.....OAAAAAAAaBQQBCaCCCDDDO
....OAAAAAAAAcBBcBCdCCCDDDDO
...OBaBBaBBaBBaBCaCCaCDaDDaEO
...OBcBBcBBcBBcCCcCCdDDdEEEEO
..OOCCCCCCCCCDDDDDDDEEEEEEEEOO
.OBBDCCCCDDDDDDDDDDDEEEEEEEECCO
.OCCDDDDDDDDDDDDDDEEEEEEEEEEDDO
..OOODDDDDDDDDDEEEEEEEEEEEEOOO
.....OEEEEEEEEEEEEEEEEEEEEO
......OEEEEEEEEEEEEEEEEEEO
.......OEDDEDDEDDEDDEDDEO
........OOOOODDOODEOOOOO
.............OO..OO
''')

# take-off stretch: 2 rows taller, 1 px narrower each side
STRETCH = part(7, 10, '''
.........OOOOOO
......OOOBBBBBCOOO
.....OAAAABPPBBCCCO
....OAAAAaBQQBCaCCDO
...OAAAAAcBBcBCdCCDDO
...OAAABBBBBBCCCCCDDO
..OBaBBaBBaBCaCCaDDaEO
..OBcBBcBBcCCcCCdDDdEO
..OBBBBBCCCCCCCDDDDEEO
..OCCCCCCCCCCDDDDDDEEO
..OCCCCCCCCCCDDDDDDEEO
..OCCCCCCCCCDDDDDEEEEO
..OCCCCCCCCCDDDDDEEEEO
.OOCCCCCCCDDDDDDEEEEEOO
OBBDCCDDDDDDDDDEEEEEECCO
OCCDDDDDDDDDDEEEEEEEEDDO
.OOODDDDDDDEEEEEEEEEOOO
....OEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEO
......OEDDEDDEDDEO
.......OODDOODEOO
.........OO..OO
''')

# in the air: rest with the arms up a pixel
AIR = part(6, 12, '''
..........OOOOOO
.......OOOBBBBBCOOO
......OAAAABPPBBCCCO
.....OAAAAaBQQBCaCCDO
....OAAAAAcBBcBCdCCDDO
...OBAAABBBBBBCCCCCDDDO
..OBBaBBaBBaBCaCCaDDaDEO
..OBBcBBcBBcCCcCCdDDdEEO
..OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
.OOCCCCCCCCCCDDDDDEEEEEOO
OBBCCCCCCCCDDDDDDEEEEEECCO
OCCDCCCDDDDDDDDDEEEEEEEDDO
.OODDDDDDDDDDDEEEEEEEEEOO
...ODDDDDDDDEEEEEEEEEEO
....OEEEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

# the nap: tilted, arms resting low, cut from the old asleep frame 0
SLEEP = part(6, 12, '''
...........OOOOOO
........OOOBBBBBCOOO
.......OAAAABPPBBCCCO
......OAAAAaBQQBCaCCDO
.....OAAAAAcBBcBCdCCDDO
....OBAAABBBBBBCCCCCDDDO
...OBBaBBaBBaBCaCCaDDaDEO
...OBBcBBcBBcCCcCCdDDdEEO
...OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCCCDDDDDEEEEEO
..OCCCCCCCCDDDDDDEEEEEEO
.OODCCCDDDDDDDDDEEEEEEEOO
OBBDDDDDDDDDDDEEEEEEEEECCO
OCCODDDDDDDDEEEEEEEEEEODDO
.OO.OEEEEEEEEEEEEEEEEO.OO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

SLEEP_IN = part(6, 11, '''
...........OOOOOO
........OOOBBBBBCOOO
.......OAAAABPPBBCCCO
......OAAAAaBQQBCaCCDO
.....OAAAAAcBBcBCdCCDDO
....OBAAABBBBBBCCCCCDDDO
...OBBaBBaBBaBCaCCaDDaDEO
...OBBcBBcBBcCCcCCdDDdEEO
...OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCCCDDDDDEEEEEO
..OCCCCCCCCCCDDDDDEEEEEO
..OCCCCCCCCDDDDDDEEEEEEO
.OODCCCDDDDDDDDDEEEEEEEOO
OBBDDDDDDDDDDDEEEEEEEEECCO
OCCODDDDDDDDEEEEEEEEEEODDO
.OO.OEEEEEEEEEEEEEEEEO.OO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

SLEEP_OUT = part(6, 13, '''
...........OOOOOO
........OOOBBBBBCOOO
.......OAAAABPPBBCCCO
......OAAAAaBQQBCaCCDO
.....OAAAAAcBBcBCdCCDDO
....OBAAABBBBBBCCCCCDDDO
...OBBaBBaBBaBCaCCaDDaDEO
...OBBcBBcBBcCCcCCdDDdEEO
...OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCDDDDDDEEEEEEO
.OODCCCDDDDDDDDDEEEEEEEOO
OBBDDDDDDDDDDDEEEEEEEEECCO
OCCODDDDDDDDEEEEEEEEEEODDO
.OO.OEEEEEEEEEEEEEEEEO.OO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

# holding the lantern's stick: the right arm reaches up and out
LANTERN = part(6, 12, '''
..........OOOOOO
.......OOOBBBBBCOOO
......OAAAABPPBBCCCO
.....OAAAAaBQQBCaCCDO
....OAAAAAcBBcBCdCCDDO
...OBAAABBBBBBCCCCCDDDO
..OBBaBBaBBaBCaCCaDDaDEO
..OBBcBBcBBcCCcCCdDDdEEO
..OBBBBBBCCCCCCCDDDDEEEO
..OCCCCCCCCCCCDDDDDDEEEO
..OCCCCCCCCCCDDDDDEEEEEOOO
.OOCCCCCCCCDDDDDDEEEEEEOBCO
OBBDCCCDDDDDDDDDEEEEEEEBBO
OCCDDDDDDDDDDDEEEEEEEEECO
.OOODDDDDDDDEEEEEEEEEEOO
....OEEEEEEEEEEEEEEEEO
.....OEEEEEEEEEEEEEEO
......OEDDEDDEDDEDDO
.......OOODDOODEOOO
..........OO..OO
''')

# key -> (part, where the face's top-left goes)
KEYS = {
    'rest': (REST, (14, 21)),
    'in': (IN, (14, 20)),
    'squash': (SQUASH, (14, 22)),
    'land': (LAND, (14, 23)),
    'stretch': (STRETCH, (14, 20)),
    'air': (AIR, (14, 21)),
    'sleep': (SLEEP, (14, 21)),
    'sleep-in': (SLEEP_IN, (14, 20)),
    'sleep-out': (SLEEP_OUT, (14, 22)),
    'lantern': (LANTERN, (14, 21)),
}
# the nap's keys are tilted 1 px right at the top, so the pore is too
PORE_DX = {'sleep': 1, 'sleep-in': 1, 'sleep-out': 1}
HAND = (31, 23)  # where the lantern key's hand holds the stick, at rest
# The pore of a puffball at rest: the tool-call puff is drawn from here, and
# PORES says how far the pore is from it in each frame of each mood.
PORE = (CX, 13)


def lean_rows(lean):
    """A sway from the feet as whole rows moved sideways: the base stays put."""
    if lean == 0:
        return None
    s = 1 if lean > 0 else -1
    if abs(lean) == 1:
        return lambda y: s if y <= 27 else 0
    return lambda y: 2 * s if y <= 21 else (s if y <= 27 else 0)


def glow_legend(level):
    """Warts and pore lit from inside: the family glow (compose.glow), two solid steps."""
    return compose.glow_legend(LEGEND, GLOWS, level)


def frame(key='rest', dy=0, face_dy=0, eyes='open', mouth='smile', look=0, lean=0, glow=0):
    F = Frame()
    body, (fx, fy) = KEYS[key]
    rows = lean_rows(lean)
    F.stamp(body, glow_legend(glow), 0, dy, rows)
    shift = rows(fy + dy) if rows else 0
    face(F, fx + look + shift, fy + dy + face_dy, eyes, mouth)
    shadow(F, -dy)
    pore_y = body.y + dy + 1
    F.anchor = {'mouth': (fx + look + shift + 4, fy + dy + face_dy + 4), 'top': body.y + dy,
                'pore': (CX + PORE_DX.get(key, 0) + (rows(pore_y) if rows else 0), pore_y)}
    return F


# ---------------------------------------------------------------- moods
def asleep(lantern=False):
    """32 frames at 8 fps, one slow breath: in (a row taller under the eyes, so the
    top and face rise 1 px), the rest frame between, out (a row shorter)."""
    keys = timeline((1, 'sleep'), (13, 'sleep-in'), (2, 'sleep'), (15, 'sleep-out'), (1, 'sleep'))
    out = []
    for f, key in enumerate(keys):
        F = frame(key, eyes='closed', mouth='sleep')
        fx.zeds(F, f, 32, 12)
        fx.bubble(F, None if f < 17 else (0 if f < 21 else (1 if f < 25 else (2 if f < 30 else None))),
                  F.anchor['mouth'])
        if lantern:
            fx.resting_lantern(F, bright=8 <= f < 24)
        out.append(F)
    return out, 8


def drowsy():
    seq = timeline(
        (3, (0, 'half', 0)), (3, (1, 'half', 0)), (5, (2, 'half', 0)), (3, (1, 'half', 0)),
        (3, (0, 'half', 0)), (3, (-1, 'half', 0)), (1, (-2, 'half', 0)),
        (4, (-2, 'closed', 1)),
        (1, (-2, 'open', -1)),
        (3, (-1, 'half', 0)), (3, (0, 'half', 0)),
    )
    out = []
    for f, (lean, eyes, nod) in enumerate(seq):
        F = frame('rest', face_dy=nod, eyes=eyes, mouth='o' if eyes == 'closed' else 'none', lean=lean)
        if f >= 20:
            fx.zeds(F, (f - 20) * 2, 32, 12)
        out.append(F)
    return out, 8


def hop_cycle(high=False):
    if not high:
        return [
            ('squash', 0, 'smile', 'open'), ('squash', 0, 'smile', 'open'),
            ('stretch', -1, 'open', 'open'),
            ('stretch', -3, 'open', 'open'),
            ('air', -4, 'open', 'open'), ('air', -4, 'open', 'open'),
            ('air', -2, 'open', 'open'),
            ('land', 0, 'smile', 'open'), ('land', 0, 'smile', 'open'),
            ('in', 0, 'smile', 'open'),
        ]
    return [
        ('land', 0, 'smile', 'open'), ('land', 0, 'smile', 'open'),
        ('stretch', -2, 'open', 'sparkle'),
        ('stretch', -5, 'open', 'sparkle'),
        ('air', -6, 'open', 'sparkle'), ('air', -6, 'open', 'sparkle'),
        ('air', -3, 'open', 'sparkle'),
    ]


def _puffed(frames, landings):
    """The puff on the frames after each landing, rising from the pore where it
    landed: the ball hops on without it."""
    n = len(frames)
    for f, F in enumerate(frames):
        since, land = min(((f - l) % n, l) for l in landings)
        step = since if since < len(fx.PUFFS) else None
        fx.puff(F, step, frames[land].anchor['pore'])
        F.anchor['puff'] = fx.puff_box(step, frames[land].anchor['pore'])
    return frames


def hop():
    seq = ([('rest', 0, 'smile', 'open', 0)]
           + [s + (0,) for s in hop_cycle()]
           + [('rest', 0, 'smile', 'open', -1)] * 2
           + [s + (0,) for s in hop_cycle()]
           + [('rest', 0, 'smile', 'open', 1), ('rest', 0, 'smile', 'blink', 0),
              ('rest', 0, 'smile', 'open', 1)])
    frames = [frame(k, dy, 0, eyes, mouth, look) for k, dy, mouth, eyes, look in seq]
    return _puffed(frames, [8, 20]), 12


def bounce():
    frames = [frame(k, dy, 0, eyes, mouth) for k, dy, mouth, eyes in hop_cycle(high=True) * 3]
    _puffed(frames, [0, 7, 14])
    for f, F in enumerate(frames):
        # off the ball at rest, a pixel clear of the puff
        fx.spores(F, f, 21, REST.y, 6, glowing=False, avoid=F.anchor.get('puff'))
    return frames, 16


def lantern():
    bob = timeline((3, -2), (5, -3), (3, -2), (5, -1)) * 2
    swing = timeline((4, 0), (4, 1), (4, 0), (4, -1)) * 2
    out = []
    for f in range(32):
        dy = bob[f]
        eyes = 'blink' if f in (20, 21) else 'sparkle'
        F = frame('lantern', dy, 0, eyes, 'smile', glow=2 if dy == -3 else 1)
        out.append(F)
    for f, F in enumerate(out):
        # a small puff every half second, rising from the pore where it left; the
        # glowing spores keep a pixel clear of it
        step = f % 8 if f % 8 < len(fx.PUFFS) else None
        pore = out[f - f % 8].anchor['pore']
        fx.puff(F, step, pore)
        fx.spores(F, f, 32, REST.y - 3, 8, glowing=True, spread=14, avoid=fx.puff_box(step, pore))
        fx.lantern(F, (HAND[0], HAND[1] + bob[f]), f, swing[f])
    return out, 16


_CACHE = {}


def sheets():
    if not _CACHE:
        _CACHE.update({
            'asleep': asleep(),
            'drowsy': drowsy(),
            'hop': hop(),
            'bounce': bounce(),
            'lantern': lantern(),
            'lantern-nap': asleep(lantern=True),
        })
    return _CACHE


def pores(mood):
    """Per frame of a mood, the pore's offset from PORE in art pixels."""
    frames, _fps = sheets()[mood]
    return [(F.anchor['pore'][0] - PORE[0], F.anchor['pore'][1] - PORE[1]) for F in frames]


def tool_call():
    """The puff on each tool call, alone, played once: drawn from PORE; frame 7 is
    empty, so the animation stops on it."""
    out = []
    for step in (0, 1, 2, 2, 3, 3, 4, None):
        F = Frame()
        fx.puff(F, step, PORE)
        out.append(F)
    return out, 12


PALETTE = list(LEGEND.values()) + list(glow_legend(1).values()) + list(glow_legend(2).values())
