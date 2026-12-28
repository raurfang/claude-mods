"""Puffball (Haiku): a round ball that is all body, with warts and a pore that puffs."""

import math

from . import canvas as c, effects as fx
from .canvas import CX, Frame

NAME = 'puffball'
SKIN = ['#fffdf4', '#fbf2de', '#efe1c6', '#dcc8aa', '#c0a78f', '#9d8580', '#78626e']
RIM = '#b9a0b8'
PORE = {'L': '#fff6e2', 'l': '#dcc8aa', 'd': '#7a5a58', 'D': '#4a2f3f'}
GLOW = {1: ['#fff3c4', '#ffe08a', '#f2b552'], 2: ['#fffbe0', '#ffe9a0', '#ffc653']}
EMBER = '#ff9d3d'  # deep in the pore while it glows
ZEDS_X = 58
BOW_AT = (-.58, .16)
CROWN_AT = (6, 12)  # beside the pore, which puffs
# half width, top and bottom of the ball, face row, hands' row and lift, tilt
KEYS = {
    'rest': (22, 20, 57, 34, 44, 0, 0), 'in': (22, 18, 57, 32, 43, 0, 0),
    'squash': (24, 24, 57, 37, 46, 0, 0), 'land': (27, 29, 57, 40, 48, 0, 0),
    'tall': (19, 15, 57, 31, 42, 0, 0), 'air': (22, 20, 57, 34, 42, 4, 0),
    'sleep': (22, 20, 57, 35, 47, 0, 3), 'sleep-in': (22, 18, 57, 33, 46, 0, 3),
    'sleep-out': (23, 23, 57, 37, 48, 0, 3), 'lantern': (22, 20, 57, 34, 44, 0, 0),
    'cheer': (22, 20, 57, 34, 44, 12, 0), 'wave': (22, 20, 57, 34, 44, 0, 0), 'wave-out': (22, 20, 57, 34, 44, 0, 0),
    'slump': (23, 23, 57, 38, 50, 0, 0), 'slump-in': (23, 22, 57, 37, 49, 0, 0),
}
MOUTH_OF_PORE = ['..LLLLLL..', '.LLddddLL.', 'LLdDDDDdLl', 'LldDDDDdll', '.lldddddl.', '..llllll..']
WART = {
    2: ['.ab.', 'abbc', 'bbcd', '.dd.'],
    3: ['.aab.', 'aabbc', 'abbcd', 'bbcdd', '.ddd.'],
}


def draw(key, lag, glow):
    rx, top, bottom, face, arm, lift, tilt = KEYS[key]
    ry = (bottom - top + 1) / 2
    cy = top + ry
    light = GLOW.get(glow)
    px, step = {}, {}
    for y in range(top, bottom + 1):
        t = (y + .5 - cy) / ry
        p = 2.2 if t < 0 else 2.5
        half = max(5, round(rx * max(0, 1 - abs(t) ** p) ** (1 / p)))
        for x in range(CX - half, CX + half):
            u = (x + .5 - CX) / rx
            i = c.lit(u, t)
            step[x, y] = i
            px[x, y] = RIM if c.bounced(u, t) and i >= 4 else SKIN[i]
    for (x, y) in list(px):  # folds where the ball gathers over the feet
        if y > bottom - 6 and (x - CX) % 5 in (0, 1) and y > bottom - 6 + abs((x - CX) // 5) % 2:
            px[x, y] = SKIN[6 if (x - CX) % 5 == 0 else 5 if x > CX + 4 else 4]
    for row, lat in enumerate((62, 41, 19, 0)):
        for n in range(-4, 5):
            lon = (n + (row % 2) / 2) * (54 if row == 0 else 35)
            if abs(lon) > 80 or (row == 0 and abs(lon) < 30):
                continue
            la, lo = math.radians(lat), math.radians(lon)
            edge = abs(math.cos(la) * math.sin(lo))
            wart = WART[3 if edge < .62 and row else 2]
            x0 = math.floor(CX + rx * math.cos(la) * math.sin(lo)) - len(wart[0]) // 2
            y0 = math.floor(cy - ry * math.sin(la) * .98) - len(wart) // 2
            for j, line in enumerate(wart):
                for k, ch in enumerate(line):
                    q = (x0 + k, y0 + j)
                    if ch == '.' or q not in step or (q[1] >= face - 3 and abs(q[0] + .5 - CX) < 12):
                        continue
                    if light:
                        px[q] = light['abcd'.index(ch) if ch != 'd' else 2]
                    else:
                        px[q] = SKIN[max(0, min(6, step[q] + {'a': -3, 'b': -1, 'c': 1, 'd': 2}[ch]))]
    for j, line in enumerate(MOUTH_OF_PORE):
        for k, ch in enumerate(line):
            q = (CX - 5 + k, top + 1 + j)
            if ch != '.' and q in px:
                px[q] = {'L': light[0], 'l': light[1], 'd': light[2], 'D': EMBER}[ch] if light else PORE[ch]
    px = {**c.feet(SKIN, rx - 8, bottom - 1), **px}
    hands = c.arms(SKIN, rx, arm, lift, raised=key == 'lantern', only_left=key in c.WAVE)
    for (x, y) in hands:
        for q in ((x - 1, y), (x + 1, y), (x, y + 1)):
            if q not in hands and q in step and abs(q[0] + .5 - CX) < rx - 1:
                px[q] = SKIN[min(6, step[q] + 2)]
    px.update(hands)
    if tilt:
        px = {(x + (tilt if y < top + 9 else 2 if y < top + 18 else 1 if y < arm - 4 else 0), y): v
              for (x, y), v in px.items()}
    return px, {'face': (CX - 10 + tilt // 2, face), 'top': top, 'pore': (CX + tilt, top + 1),
                'hand': (CX + rx + 4, arm - 4),
                'cap': (top, rx, bottom - top + 1, tilt), 'toes': (rx - 8, bottom),
                'over': c.waving(SKIN, CX + rx - 4, arm - 2, key) if key in c.WAVE else {}}


PORE_AT_REST = (CX, KEYS['rest'][1] + 1)


def pores(frames):
    """Per frame, the pore's offset from where the tool-call puff is drawn."""
    return [(F.anchor['pore'][0] - PORE_AT_REST[0], F.anchor['pore'][1] - PORE_AT_REST[1]) for F in frames]


def tool_call():
    """The puff on each tool call, alone, played once; the last frame is empty."""
    out = []
    for step in (0, 1, 2, 2, 3, 3, 4, None):
        F = Frame()
        fx.puff(F, step, PORE_AT_REST)
        out.append(F)
    return out, 12
