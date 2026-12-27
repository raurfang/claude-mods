"""Morel (Fable): a tall egg of honeycomb, deep pits between pale ridges."""

import math

from . import canvas as c, capped
from .canvas import CX

NAME = 'morel'
RIDGE = ['#ffeec6', '#f6d8a0', '#e4ba7a', '#c8965c', '#9d6c46', '#704a3a', '#4d3232']
PIT = ['#9a6644', '#825038', '#6a3e31', '#53302c', '#402529', '#341f27', '#2e1b26']
AMBER = {1: ['#d98a3e', '#b4662e', '#8a4628'], 2: ['#f0a94c', '#cc7834', '#9c522c']}
KEYS = capped.keys(a=18, h=29, rim=42, half=12, face=46, arm=53)
KEYS['tall'].h, KEYS['land'].h, KEYS['land'].a = 31, 26, 21
KEYS['land'].face, KEYS['squash'].face = 48, 47
KEYS['slump'].face, KEYS['slump-in'].face = 46, 45
ZEDS_X = 56
BOW_AT = (-.6, .34)
CROWN_AT = (8, 0)  # worn low: nothing is free over the cap in the highest hop


def cells(u, v):
    """Distance from the nearest wall of the honeycomb, and where in its cell the
    point lies. The lattice is fixed to the cap."""
    gx, gy = math.asin(max(-1, min(1, u))) * 2.7, v * 4.1
    near = []
    for j in range(math.floor(gy) - 1, math.floor(gy) + 3):
        off = .5 if j % 2 else 0
        for i in range(math.floor(gx - off) - 1, math.floor(gx - off) + 3):
            px, py = i + off + .5 + (c._hash(i, j) - .5) * .34, j + .5 + (c._hash(j, i + 7) - .5) * .3
            near.append((math.hypot(gx - px, (gy - py) * 1.02), gx - px, gy - py))
    near.sort()
    return near[1][0] - near[0][0], near[0][1], near[0][2], gx - near[0][1]


def draw(key, lag, glow):
    k = KEYS[key]
    px = capped.base(k, c.STEM, k.rim + 1 + lag)
    top, bottom = k.rim - k.h + 1 + lag, k.rim + 2 + lag
    mid = top + k.h * .66
    for y in range(top, bottom + 1):
        up = y + .5 < mid
        t = abs(y + .5 - mid) / ((mid - top) if up else (bottom + 1 - mid))
        half = max(4, round(k.a * max(0, 1 - t ** (1.75 if up else 2.6)) ** (1 / (1.75 if up else 2.6))))
        if not up:
            half = max(half, k.half + 1)
        tilt = round(k.tilt * (.4 + .6 * (bottom - y) / k.h)) if k.tilt else 0
        for x in range(CX - half, CX + half):
            u = (x + .5 - CX) / k.a
            v = (y + .5 - mid) / k.h * 1.4
            i = c.lit(max(-.99, min(.99, (x + .5 - CX) / (half + .5))) * .92, max(-.9, min(.35, v)), rough=.08)
            i = min(6, i + (y >= bottom - 1))
            wall, dx, dy, centre = cells(max(-1, min(1, (x + .5 - CX) / (half * .5 + k.a * .5))), v)
            lit = glow and centre > .7  # whole pits, on the flank that faces the lantern
            if wall < .2:
                colour = RIDGE[max(0, i - 2) if lit else i]
            elif wall < .36 and dx + dy > 0:  # the lit far wall of a pit
                colour = RIDGE[min(6, i + 2)]
            else:
                colour = PIT[min(6, i + (1 if dy < -.08 or dx < -.2 else 0))]
                if lit:
                    colour = AMBER[glow][2 if dy < -.12 else 1 if dy < .12 else 0]
            px[x + tilt, y] = colour
    return px, {'face': (CX - 10 + k.tilt // 2, k.face), 'top': top, 'hand': capped.hand(k),
                'cap': (top, k.a, k.h, k.tilt), 'toes': (k.half, 56),
                'over': capped.hands_up(k, c.STEM) if k.up else {}}
