"""Chanterelle (Sonnet): a golden trumpet, its wavy lip curling over a hollow, with
false gills that run down into the stem."""

import math

from . import canvas as c, capped
from .canvas import CX

NAME = 'chanterelle'
CAP = ['#fff0a6', '#ffd45c', '#fbb436', '#e8902a', '#c46a24', '#944a25', '#653226']
KEYS = capped.keys(a=25, h=20, rim=41)
ZEDS_X = 63
BOW_AT = (-.62, .3)
CROWN_AT = (5, 0)


def draw(key, lag, glow):
    k = KEYS[key]
    top = k.rim - k.h + 1 + lag
    foot = k.half + 1
    px = capped.base(k, c.GOLD_STEM, k.rim + lag - 1)
    lip = lambda x: 1.7 * math.sin((x - CX) * .34 + .8) + .9 * math.sin((x - CX) * .71)
    depth = 4.2  # how far the round mouth of the trumpet opens towards us
    for y in range(top - 3, k.rim + 2 + lag):
        s = max(0, min(1, (k.rim + 1 + lag - y) / (k.h - 2)))
        half = foot + (k.a - foot) * s ** 1.55
        for x in range(CX - k.a - 2, CX + k.a + 2):
            u = (x + .5 - CX) / k.a
            if abs(u) > 1:
                continue
            tilt = round(k.tilt * (.4 + s * .6)) if k.tilt else 0
            arc = math.sqrt(1 - u * u)
            back, front = top + 3 - depth * arc * .8 + lip(x) * .35, top + 4 + depth * arc * .75 + lip(x) * .6
            if back <= y < front:
                rim_front, rim_back = front - y <= 2.4, y - back < 1.1
                if rim_front:
                    i = (0 if u < .1 else 1 if u < .6 else 2) + (front - y <= 1)
                elif rim_back:
                    i = 1 if u < 0 else 2
                else:  # the hollow, deepest under the back lip on the lit side
                    i = 4 + (y - back < 2.6) - (u > .35)
                px[x + tilt, y] = CAP[i]
            elif y >= front and abs(x + .5 - CX) <= half:
                w = (x + .5 - CX) / half
                d = -w * .8 + .25 + c.mottle(w, s, 3) * .25 - (y - front < 2) * .55
                i = sum(d < t for t in (.95, .62, .2, -.12, -.42, -.75))
                # false gills: forked ridges, spread at the lip and gathered at the stem
                ridge = (math.asin(max(-1, min(1, w))) * 4.6 + 20) % 1
                fork = s > .5 and (math.asin(max(-1, min(1, w))) * 9.2 + 40) % 2 > 1.72
                if ridge < .26 or fork:
                    i = min(6, i + 2)
                elif ridge < .5:
                    i = max(0, i - 1)
                px[x + tilt, y] = CAP[i]
                if glow and w > .45:  # the flank that faces the lantern
                    px[x + tilt, y] = CAP[max(1, i - 2 - (glow == 2))]
    return px, {'face': (CX - 10 + k.tilt // 2, k.face + 1), 'top': top, 'hand': capped.hand(k),
                'cap': (top, k.a, k.h, k.tilt), 'toes': (k.half, 56),
                'over': capped.hands_up(k, c.GOLD_STEM) if k.up else {}}
