"""Button (any other model): a plain pale cap, pinkish gills, a white stem."""

import math

from . import canvas as c, capped
from .canvas import CX

NAME = 'button'
CAP = ['#fffefb', '#f7f1ea', '#e8ddd4', '#d0c1ba', '#ad9b9b', '#85747b', '#5f5059']
GILL = ['#dcb3a8', '#c2958c', '#96716f', '#6d5056']
GLOW = {1: ['#fff0c0', '#ffd488', '#ee9f5c', '#b06c50'], 2: ['#fffbe0', '#ffe6a0', '#ffbf60', '#cc8450']}
KEYS = capped.keys(a=21, h=18)
ZEDS_X = 58
BOW_AT = (-.56, .3)
CROWN_AT = (4, 0)
FIBRES = [(-.74, .22), (-.42, .34), (-.05, .2), (.26, .38), (.6, .27)]  # (u, how far up)


def draw(key, lag, glow):
    k = KEYS[key]
    under = capped.gills(k, lag, GLOW.get(glow, GILL), rows=4)
    px = {**under, **capped.base(k, c.WHITE_STEM, k.rim + 2 + lag)}
    # the stem meets the gills in a shallow bow, not a straight cut
    px.update({q: v for q, v in under.items() if q[1] <= k.rim + lag + 2 - (abs(q[0] + .5 - CX) > k.half - 4)})
    for (x, y), (i, u, v) in capped.dome(k, lag, CAP, power=2.5).items():
        # fine fibres up from the rim and a few flecks where the skin has browned
        fibre = any(x == CX + round(f * k.a) and v > -reach for f, reach in FIBRES)
        fleck = v < -.3 and c._hash(round(u * 11), round(v * 9)) > .93 and u > -.2
        px[x, y] = CAP[min(6, i + 1)] if fibre or fleck else CAP[i]
    return px, {'face': (CX - 10 + k.tilt // 2, k.face), 'top': k.rim - k.h + 1 + lag, 'hand': capped.hand(k),
                'cap': (k.rim - k.h + 1 + lag, k.a, k.h, k.tilt // 2), 'toes': (k.half, 56),
                'over': capped.hands_up(k, c.WHITE_STEM) if k.up else {}}
