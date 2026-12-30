"""Fly agaric (Opus): a red cap with raised white spots, ribbed gills, a cream stem."""

import math

from . import canvas as c, capped
from .canvas import CX

NAME = 'fly-agaric'
CAP = ['#ffb08a', '#ff7a57', '#ee4a42', '#d0303c', '#a8233f', '#7d1b41', '#561539']
SPOT = ['#fffdf5', '#f8ecd8', '#e2cdb4', '#b99a90']
GILL = ['#f7e4c6', '#e2c69e', '#b99475', '#8a6758']
GLOW = {1: ['#fff3c4', '#ffdc84', '#f0a94e', '#b87440'], 2: ['#fffbe0', '#ffe9a0', '#ffc653', '#d08a40']}
KEYS = capped.keys(a=25, h=22)
ZEDS_X = 60
BOW_AT = (-.58, .34)
CROWN_AT = (5, 0)
# spots on the cap: longitude and latitude in degrees, size in pixels
SPOTS = [(-38, 40, 4.4), (12, 58, 3.9), (47, 30, 4.0), (2, 24, 3.4), (-68, 17, 3.3), (76, 12, 2.9),
         (27, 9, 2.8), (-26, 8, 2.9), (-14, 76, 2.4)]


def draw(key, lag, glow):
    k = KEYS[key]
    under = capped.gills(k, lag, GLOW.get(glow, GILL))
    px = {**under, **capped.base(k, c.STEM, k.rim + 3 + lag)}
    # the stem meets the gills in a shallow bow, not a straight cut
    px.update({q: v for q, v in under.items() if q[1] <= k.rim + lag + 3 - (abs(q[0] + .5 - CX) > k.half - 4)})
    cap = capped.dome(k, lag, CAP)
    for q, (i, u, v) in cap.items():
        px[q] = CAP[i]
        for lon, lat, r in SPOTS:
            la, lo = math.radians(lat), math.radians(lon)
            su, sv = math.cos(la) * math.sin(lo), -math.sin(la)
            squeeze = max(.45, math.cos(lo) ** .6)  # foreshortened towards the edges
            dx, dy = (u - su) * k.a / squeeze, (v - sv) * k.h
            wob = 1 + .07 * math.sin(4 * math.atan2(dy, dx) + lon)
            d = math.hypot(dx, dy) / (r * wob)
            if d < 1:
                tone = (0 if dx + dy < r * .45 else 1 if dx + dy < r * .95 else 2) + (u > .5)
                px[q] = SPOT[min(3, tone)]
            elif d < 1.4 and dy > 0 and dx + dy > r * .6:  # the shade a raised spot throws
                px[q] = CAP[min(6, i + 1)]
    return px, {'face': (CX - 10 + k.tilt // 2, k.face), 'top': k.rim - k.h + 1 + lag, 'hand': capped.hand(k),
                'cap': (k.rim - k.h + 1 + lag, k.a, k.h, k.tilt // 2), 'toes': (k.half, 56),
                'over': capped.hands_up(k, c.STEM) if k.up else {}}
