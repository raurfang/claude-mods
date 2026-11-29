"""The six moods of the capped species (fly agaric, chanterelle, morel, button).

Every capped species moves alike: the same steps, holds and effects. A species
file keeps its grids, legend and its own frame(); it describes how its moods
differ in a Rig, and gets its sheets from sheets(rig). This file is not a species
(it sets no SPECIES), so the registry skips it.
"""

from . import effects as fx
from .compose import CX, timeline


class Rig:
    """How one capped species plays the shared moods.

    frame       the species' frame(key, dy, cap_dy, eyes, mouth, look, lean, glow)
    hand        where the lantern stem's hand holds the stick, at rest
    zeds_top    the row the z's start from (about the cap's top)
    zeds_x      the column the z's start from, clear of the cap's right rim
    sleep_keys  the stem keys of the breath: (rest, in, out)
    sleep_lean  the nap's head tilt as a lean (0 when the nap keys are drawn tilted)
    nod_lean    the lean held while nodding off in drowsy
    bubble      where the sleep bubble grows from the mouth: 'down' or 'up'
    """

    def __init__(self, frame, hand, zeds_top=9, zeds_x=CX + 10,
                 sleep_keys=('sleep', 'sleep-in', 'sleep-out'), sleep_lean=0, nod_lean=-2,
                 bubble='down'):
        self.frame, self.hand = frame, hand
        self.zeds_top, self.zeds_x = zeds_top, zeds_x
        self.sleep_keys, self.sleep_lean, self.nod_lean = sleep_keys, sleep_lean, nod_lean
        self.bubble = bubble


def hop_cycle(high=False):
    """One hop as (key, dy, cap_dy, mouth, eyes) steps; `high` is the bounce."""
    if not high:
        return [
            ('squash', 0, 0, 'smile', 'open'), ('squash', 0, 0, 'smile', 'open'),  # anticipation
            ('tall', -1, 1, 'open', 'open'),  # take-off, the cap lags
            ('tall', -3, 0, 'open', 'open'),
            ('air', -4, 0, 'open', 'open'), ('air', -4, 0, 'open', 'open'),  # apex, held
            ('air', -2, 0, 'open', 'open'),  # the fall
            ('land', 0, 0, 'smile', 'open'), ('land', 0, 0, 'smile', 'open'),  # landing, held
            ('in', 0, 0, 'smile', 'open'),  # rebound
        ]
    return [
        ('land', 0, 0, 'smile', 'open'), ('land', 0, 0, 'smile', 'open'),
        ('tall', -2, 1, 'open', 'sparkle'),
        ('tall', -5, 0, 'open', 'sparkle'),
        ('air', -6, 0, 'open', 'sparkle'), ('air', -6, 0, 'open', 'sparkle'),
        ('air', -3, 0, 'open', 'sparkle'),
    ]


def bubble_size(f):
    """The sleep bubble swells with the breath out and is gone before the next in."""
    return None if f < 17 else (0 if f < 21 else (1 if f < 25 else (2 if f < 30 else None)))


def asleep(rig, lantern=False):
    """32 frames at 8 fps, one slow breath. Three heights: in (the stem a row taller,
    the cap up 1 px as one block), the rest frame between, out (a row shorter).
    The stem moves first and the cap follows a frame later."""
    mid, inn, out_ = rig.sleep_keys
    steps = timeline(
        (1, (mid, 0)),
        (1, (inn, 1)),  # the cap a frame late
        (12, (inn, 0)),
        (1, (mid, -1)),
        (1, (mid, 0)),
        (1, (out_, -1)),
        (14, (out_, 0)),
        (1, (mid, 1)),
    )
    frames = []
    for f, (key, lag) in enumerate(steps):
        F = rig.frame(key, cap_dy=lag, eyes='closed', mouth='sleep', lean=rig.sleep_lean)
        fx.zeds(F, f, 32, rig.zeds_top, x0=rig.zeds_x)
        fx.bubble(F, bubble_size(f), F.anchor['mouth'], grow=rig.bubble)
        if lantern:
            fx.resting_lantern(F, bright=8 <= f < 24)
        frames.append(F)
    return frames, 8


def drowsy(rig):
    """32 frames at 8 fps: leans held 3-5 frames, eyes half shut; it nods off and
    jolts awake once per loop."""
    seq = timeline(
        (3, (0, 'half', 0)), (3, (1, 'half', 0)), (5, (2, 'half', 0)), (3, (1, 'half', 0)),
        (3, (0, 'half', 0)), (3, (-1, 'half', 0)), (1, (-2, 'half', 0)),
        (4, (rig.nod_lean, 'closed', 1)),  # nodding off...
        (1, (-2, 'open', -1)),  # ...and jolting awake
        (3, (-1, 'half', 0)), (3, (0, 'half', 0)),
    )
    frames = []
    for f, (lean, eyes, nod) in enumerate(seq):
        F = rig.frame('rest', cap_dy=nod, eyes=eyes, mouth='o' if eyes == 'closed' else 'none', lean=lean)
        if f >= 20:
            fx.zeds(F, (f - 20) * 2, 32, rig.zeds_top, x0=rig.zeds_x)
        frames.append(F)
    return frames, 8


def hop(rig):
    """26 frames at 12 fps: hop, glance left, hop, glance right and blink."""
    seq = ([('rest', 0, 0, 'smile', 'open', 0)]
           + [s + (0,) for s in hop_cycle()]
           + [('rest', 0, 0, 'smile', 'open', -1)] * 2
           + [s + (0,) for s in hop_cycle()]
           + [('rest', 0, 0, 'smile', 'open', 1), ('rest', 0, 0, 'smile', 'blink', 0),
              ('rest', 0, 0, 'smile', 'open', 1)])
    return [rig.frame(k, dy, cd, eyes, mouth, look) for k, dy, cd, mouth, eyes, look in seq], 12


def bounce(rig):
    """21 frames at 16 fps: three high hops back to back, spores off the cap."""
    top = rig.frame('rest').anchor['top']  # the spores leave from the cap at rest
    frames = []
    for f, (k, dy, cd, mouth, eyes) in enumerate(hop_cycle(high=True) * 3):
        F = rig.frame(k, dy, cd, eyes, mouth)
        fx.spores(F, f, 21, top, 6, glowing=False)
        frames.append(F)
    return frames, 16


def lantern(rig):
    """32 frames at 16 fps: floats and bobs a pixel either way, the cap a frame
    behind; the gills (ridges, pits) glow in two solid steps; the lantern swings
    between three fixed positions; glowing spores rise."""
    bob = timeline((3, -2), (5, -3), (3, -2), (5, -1)) * 2
    swing = timeline((4, 0), (4, 1), (4, 0), (4, -1)) * 2
    top = rig.frame('rest').anchor['top'] - 3  # the cap's top at the float's height
    frames = []
    for f in range(32):
        dy = bob[f]
        lag = bob[f - 1] - dy if f else 0
        eyes = 'blink' if f in (20, 21) else 'sparkle'
        F = rig.frame('lantern', dy, lag, eyes, 'smile', glow=2 if dy == -3 else 1)
        fx.spores(F, f, 32, top, 8, glowing=True, spread=14)
        fx.lantern(F, (rig.hand[0], rig.hand[1] + dy), f, swing[f])
        frames.append(F)
    return frames, 16


def sheets(rig):
    return {
        'asleep': asleep(rig),
        'drowsy': drowsy(rig),
        'hop': hop(rig),
        'bounce': bounce(rig),
        'lantern': lantern(rig),
        'lantern-nap': asleep(rig, lantern=True),
    }
