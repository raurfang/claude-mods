"""The body the capped species share: a stem with feet and hands under a cap that is
its own layer, so it can lag a pixel or two behind the stem without opening a hole."""

import math

from . import canvas as c
from .canvas import CX, OUTLINE


class Key:
    """One pose: the cap's half width and height, its rim row, the stem's half width,
    the face's top row, the hands' row and lift, and the cap's tilt. With `up` the hands are in front of the
    cap's rim instead of at the sides; `wave` names how the right arm waves (canvas.WAVE)."""

    def __init__(self, a, h, rim, half, face, arm, lift=0, tilt=0, raised=False, up=False, wave=None):
        self.a, self.h, self.rim, self.half, self.face = a, h, rim, half, face
        self.arm, self.lift, self.tilt, self.raised, self.up, self.wave = arm, lift, tilt, raised, up, wave


def keys(a, h, rim=39, half=12, face=44, arm=52):
    """The fifteen poses from the rest pose. A squash keeps the volume: wider and lower."""
    k = {
        'rest': Key(a, h, rim, half, face, arm),
        'in': Key(a, h, rim - 2, half, face - 2, arm - 1),
        'squash': Key(a + 2, h - 2, rim + 2, half + 1, face + 2, arm + 2),
        'land': Key(a + 4, h - 5, rim + 4, half + 3, face + 3, arm + 3),
        'tall': Key(a - 2, h + 3, rim - 2, half - 1, face - 2, arm - 1),
        'air': Key(a, h, rim, half, face, arm, lift=4),
        'sleep': Key(a, h, rim, half, face, arm + 2, tilt=2),
        'sleep-in': Key(a, h, rim - 2, half, face - 2, arm + 1, tilt=2),
        'sleep-out': Key(a, h, rim + 2, half, face + 1, arm + 3, tilt=2),
        'lantern': Key(a, h, rim, half, face, arm, raised=True),
        'cheer': Key(a, h, rim, half, face, arm, lift=10, up=True),
        'wave': Key(a, h, rim, half, face, arm, up=True, wave='wave'),
        'wave-out': Key(a, h, rim, half, face, arm, up=True, wave='wave-out'),
        'slump': Key(a + 1, h - 1, rim + 3, half + 1, face + 2, arm + 5),
        'slump-in': Key(a, h - 1, rim + 2, half + 1, face + 1, arm + 4),
    }
    return k


def base(k, ramp, cap_low):
    """Stem, feet and hands. `cap_low` is the row the cap's underside ends on: the
    stem starts above it and its first rows lie in the cap's shade."""
    px = c.feet(ramp, k.half, 56)
    px.update(c.stem(ramp, k.half, min(cap_low - 6, k.rim)))
    for (x, y) in list(px):
        shade = 3 if y <= cap_low + 1 else 2 if y == cap_low + 2 else 1 if y == cap_low + 3 else 0
        if shade and px[x, y] in ramp:
            px[x, y] = ramp[min(6, ramp.index(px[x, y]) + shade)]
    hands = c.arms(ramp, k.half, k.arm, k.lift, k.raised, only_left=k.wave is not None)
    for (x, y) in hands:  # the crease where a hand lies on the stem
        for q in ((x - 1, y), (x + 1, y), (x, y + 1)):
            if q not in hands and q in px and abs(q[0] + .5 - CX) < k.half - 1:
                px[q] = ramp[min(6, max(4, ramp.index(px[q]) + 2 if px[q] in ramp else 5))]
    px.update(hands)
    return px


def dome(k, lag, ramp, power=2.2, step=lambda u, v, i: i):
    """The cap from above its rim: {pixel: (ramp step, u, v)}. (u, v) are fixed to the
    cap, so what is painted on it moves with it."""
    top, out = k.rim - k.h + 1 + lag, {}
    for y in range(top, k.rim + 1 + lag):
        t = (k.rim + lag + 1 - (y + .5)) / k.h
        half = max(5, round(k.a * max(0, 1 - t ** power) ** (1 / power)))
        if y == k.rim + lag:
            half -= 1
        lean = round(k.tilt * (1 - t * .4)) if k.tilt else 0
        for x in range(CX - half, CX + half):
            u, v = (x + .5 - CX) / k.a, -t * .96 + .06
            i = c.lit(u * .97, v)
            low = k.rim + lag - y
            i = min(6, i + (2 if low == 0 else 1 if low <= 2 else 0))
            out[x + lean, y] = (step(u, v, i), u, v)
    return out


def gills(k, lag, tones, rows=5):
    """The underside below the rim: ribs running to the stem, `tones` light to deep.
    Its last row bows down over the stem, in the cap's own shade there."""
    out = {}
    for j in range(rows):
        half = round((k.a - 2) * (1 - (j / rows) ** 2.2 * .42))
        for x in range(CX - half, CX + half):
            rib = (x - CX if x >= CX else CX - 1 - x) % 3
            near = abs(x + .5 - CX) < k.half
            i = min(3, (0 if rib == 1 else 1 if rib == 2 else 2) + (j == rows - 1) + (x > CX + k.a * .4) + near)
            out[x + (k.tilt and 2), k.rim + 1 + j + lag] = tones[i]
    return out


def hands_up(k, ramp):
    """Both hands thrown up in front of the cap's rim, or the one that waves, with an outline of their own: without
    it a cream hand is lost on the cream gills."""
    if k.wave is not None:
        return c.waving(ramp, CX + k.half - 2, k.arm, k.wave)
    out = {}
    for (x, y), v in c.arms(ramp, k.half, k.arm, k.lift).items():
        out[x + (-4 if x < CX else 4), y - 1] = v
    for x, y in list(out):
        for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            out.setdefault(q, OUTLINE)
    return out


def hand(k):
    """Where the raised hand holds the lantern's stick."""
    return CX + k.half + 4, k.arm - 4
