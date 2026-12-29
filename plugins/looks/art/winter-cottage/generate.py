"""Winter Cottage: a snowed-in log cottage with lit windows and a smoking chimney, bottom right.

Pixel art, drawn in code in day colours; night_of() gives each its night colour, and what gives
light keeps its own. See ART.md for the direction.

    uv run --with pillow python plugins/looks/art/winter-cottage/generate.py
"""

import math
import os
import random
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import TAP_CSS, Layer, Particle, assemble, hexc, rgb, write_svgs  # noqa: E402

W, H = 640, 360
DAY_BG, NIGHT_BG = '#dde3ee', '#191a2f'  # the theme's surface-0

# ---------------------------------------------------------------- palette: dark to light

INK = '#43222b'                   # the darkest line: door, windows, lantern
LOG = ['#4d2524', '#743522', '#9d4c23', '#c26a2c', '#df8c3e', '#f2b160']
STONE = ['#4f4650', '#6f6267', '#8f7f7d', '#ae9d94', '#cbbdb0']
SNOW = ['#98a3d6', '#b5bfe6', '#d0d8f3', '#e8ecfb', '#fffdf8']
RIM = '#a3aeda'                   # around snow, so that it stands off the pale page
DOOR = ['#6f1524', '#a01f2c', '#c5303a', '#dd5148']
GREEN = ['#16332f', '#22503f', '#356c4b', '#558a55']
BRASS = '#f0c25e'
FOREST = ['#ced6e6', '#bfcae0']
SMOKE = ['#bcc7dc', '#cdd6e6', '#f6f8fc']
FLAKE = {'far': '#f1f5fb', 'near': '#fefefe'}

# What gives light keeps its colour at night.
PANE = ['#e57f22', '#f7a42f', '#ffc94f', '#ffe791']
CAT = '#4b2220'
FLARE = '#ffc24a'                 # what the lantern casts while Claude waits
EMISSIVE = set(PANE) | {CAT}

NIGHT_FIXED = {
    SNOW[0]: '#3d4682', SNOW[1]: '#4c5795', SNOW[2]: '#616eac', SNOW[3]: '#7a87c1', SNOW[4]: '#9aa6d8', RIM: '#4a5590',
    FOREST[0]: '#20223d', FOREST[1]: '#282b4b',
    SMOKE[0]: '#373c60', SMOKE[1]: '#474e76', SMOKE[2]: '#626b96',
    FLAKE['far']: '#4b5480', FLAKE['near']: '#c3cce8',
}
DUSK = (0.36, 0.39, 0.62)         # what moonlight leaves of a colour
LAMP = (1.06, 0.84, 0.60)         # what a window's light leaves of it, close by


def night_of(c):
    if c in EMISSIVE:
        return c
    return NIGHT_FIXED.get(c) or hexc(a * k for a, k in zip(rgb(c), DUSK))


def lit(c, step):
    """The colour at night with `step` of 4 of the lamp's light on it."""
    t = step / 4
    rose = (44, 6, 0)                          # halfway from blue to amber is gray: go by way of rose
    return hexc(n + (a * w - n) * t + r * t * (1 - t) * a / 128
                for n, a, w, r in zip(rgb(night_of(c)), rgb(c), LAMP, rose))


# ---------------------------------------------------------------- tools

def rect(layer, x0, y0, x1, y1, c):
    for y in range(int(y0), int(y1) + 1):
        for x in range(int(x0), int(x1) + 1):
            layer.set(x, y, c)


def stamp(layer, x0, y0, rows, key):
    """A small part drawn by hand, a character a pixel."""
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != '.':
                layer.set(x0 + i, y0 + j, key[ch])


def smooth(seed, step):
    """Smooth noise over the integers, from -1 to 1."""
    rng = random.Random(seed)
    knots = [rng.uniform(-1, 1) for _ in range(W // step + 3)]

    def at(x):
        i, f = divmod(x / step, 1)
        f = f * f * (3 - 2 * f)
        return knots[int(i)] * (1 - f) + knots[int(i) + 1] * f
    return at


def lumps(seed, sx, sy):
    """Smooth noise over the plane, from -1 to 1, with lumps sx by sy pixels large."""
    knots = {}

    def knot(i, j):
        if (i, j) not in knots:
            knots[(i, j)] = random.Random(f'{seed},{i},{j}').uniform(-1, 1)
        return knots[(i, j)]

    def at(x, y):
        i, f = divmod(x / sx, 1)
        j, g = divmod(y / sy, 1)
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
        a = knot(i, j) * (1 - f) + knot(i + 1, j) * f
        b = knot(i, j + 1) * (1 - f) + knot(i + 1, j + 1) * f
        return a * (1 - g) + b * g
    return at


def curve(points, n=8):
    """A closed smooth line through the points."""
    out = []
    for i in range(len(points)):
        a, b, c, d = (points[(i + k) % len(points)] for k in (-1, 0, 1, 2))
        for s in range(n):
            t = s / n
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - u) * t * t
                                    + (3 * q - p - 3 * r + u) * t ** 3) for p, q, r, u in zip(a, b, c, d)))
    return out


def cells(points):
    """The pixels whose middle lies inside a polygon."""
    out = set()
    ys = [y for _, y in points]
    for y in range(math.floor(min(ys)), math.ceil(max(ys)) + 1):
        cuts = sorted(x0 + (y + 0.5 - y0) * (x1 - x0) / (y1 - y0)
                      for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]) if (y0 <= y + 0.5) != (y1 <= y + 0.5))
        for a, b in zip(cuts[::2], cuts[1::2]):
            out |= {(x, y) for x in range(math.ceil(a - 0.5), math.ceil(b - 0.5))}
    return out


def settle(tones):
    """Take single stray pixels into the tone around them, twice."""
    for _ in range(2):
        for p, c in sorted(tones.items()):
            near = [tones.get((p[0] + a, p[1] + b)) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            near = [n for n in near if n is not None]
            if near and near.count(c) == 0:
                tones[p] = max(sorted(set(near)), key=near.count)
    return tones


def snow(layer, shape, seed, bias=0.0, size=(9, 5), rim=True):
    """A heap of snow: light where it faces up and left, blue and lavender toward its foot."""
    lump = lumps(seed, *size)
    tones = {}
    for x, y in shape:
        up = next(n for n in range(1, 40) if (round(x - 0.45 * n), y - n) not in shape)
        down = next(n for n in range(1, 40) if (round(x + 0.3 * n), y + n) not in shape)
        v = 1 - (up - 1) / max(5, up + down - 1) + 0.34 * lump(x, y) + bias
        if down == 1 and up > 1:
            v -= 0.3
        tones[(x, y)] = 4 if v > 0.62 else 3 if v > 0.36 else 2 if v > 0.1 else 1 if v > -0.16 else 0
    for p, t in settle(tones).items():
        layer.set(*p, SNOW[t])
    if rim:                                  # above and beside it, never over what it lies on
        for x, y in shape:
            for n in ((x, y - 1), (x - 1, y), (x + 1, y)):
                if n not in shape and n not in layer.px:
                    layer.set(*n, RIM)


def shade(layer, spots, ramp, by=1):
    for p in spots:
        c = layer.px.get(p)
        if c in ramp:
            layer.set(*p, ramp[max(0, ramp.index(c) - by)])


# ---------------------------------------------------------------- layout

STRIP = 544                       # right of here the message box leaves the window free
BASE = 335                        # the foot of the walls


def at(u, v):
    """From the sketch the cottage was laid out on (570 wide, its foot at 465) to the scene."""
    return STRIP + 1.5 + (u - 40) * 0.1655, BASE + (v - 465) * 0.186


def spline(*points):
    return cells(curve([at(*p) for p in points]))


def polygon(*points):
    return cells([at(*p) for p in points])


FRONT = ((133, 470), (133, 322), (302, 140), (470, 322), (470, 470))
SIDE = ((470, 470), (470, 300), (541, 330), (541, 470))
# The snow on the gable's edge, and the roof's long side behind it.
GABLE = ((100, 338), (96, 316), (150, 262), (208, 186), (252, 126), (302, 100), (350, 122), (398, 182), (446, 248),
         (508, 322), (506, 342), (478, 338), (424, 276), (360, 196), (302, 146), (244, 200), (190, 268), (134, 334))
SLOPE = ((302, 104), (352, 112), (404, 146), (462, 188), (520, 244), (570, 300), (586, 330), (574, 352), (530, 350),
         (490, 340), (430, 262), (340, 150))
BOARDS = ((112, 344), (302, 144), (492, 344), (476, 356), (302, 172), (128, 356))
STACK = ((404, 104), (400, 170), (408, 246), (480, 246), (478, 170), (474, 104))
SMOKE_X, SMOKE_Y = (round(v) for v in at(438, 84))
DOOR_X, DOOR_W, DOOR_H = 584, 16, 27


# ---------------------------------------------------------------- parts

def logs(layer, shape, seed, dim=0):
    """Log courses five pixels high, round in section, each with its own tone, grain and knots."""
    x0, x1 = min(x for x, _ in shape), max(x for x, _ in shape)
    courses = {}
    for x, y in shape:
        n, r = divmod(BASE - y, 5)
        if n not in courses:
            rng = random.Random(f'{seed}{n}')
            courses[n] = (rng.choice((0, 0, 0, 1, -1)), smooth(f'{seed}{n}g', 9), smooth(f'{seed}{n}h', 6),
                          [(rng.randrange(x0, x1), rng.choice((2, 3))) for _ in range(2)])
        tone, grain, fine, knots = courses[n]
        step = (0, 2, 3, 3, 4)[r]
        if r in (2, 3):
            step += tone if grain(x) > -0.3 else 0
            if fine(x) < -0.5:
                step -= 1
        elif r == 4 and grain(x) > 0.35:
            step = 5
        elif r == 1 and grain(x) < -0.4:
            step = 1
        for kx, kr in knots:
            if r == kr and abs(x - kx) <= 1:
                step = 1 if x == kx else 2
        layer.set(x, y, LOG[max(0, min(5, step - dim))])


def log_ends(layer, x, top):
    """Sawn ends stacked up a corner, one a course."""
    for foot in range(BASE, top, -5):
        stamp(layer, x, foot - 4, ('.445.', '45545', '35345', '34453', '.223.'),
              {str(i): LOG[i] for i in range(6)})
        for ex in (x, x + 4):
            layer.set(ex, foot, LOG[0])


def window(layer, x0, y0, w, h, seed):
    """A cross window in a plank frame, a cap of snow on its head and a deeper one on its sill."""
    x1, y1 = x0 + w - 1, y0 + h - 1
    rect(layer, x0 - 1, y0 - 1, x1 + 1, y1 + 1, LOG[0])
    rect(layer, x0, y0, x1, y1, LOG[4])
    rect(layer, x1, y0, x1, y1, LOG[2])
    rect(layer, x0 + 1, y0 + 1, x1 - 1, y1 - 1, INK)
    px0, py0, px1, py1 = x0 + 2, y0 + 1, x1 - 2, y1 - 1
    mx, my = (px0 + px1) / 2, (py0 + py1) / 2
    for y in range(py0, py1 + 1):
        for x in range(px0, px1 + 1):
            d = math.hypot(x - mx, (y - my) * 0.9) + 0.35 * (y - my)
            layer.set(x, y, PANE[3] if d < 2 else PANE[2] if d < 3.8 else PANE[1] if d < 5.6 else PANE[0])
    for x in {math.floor(mx), math.ceil(mx)}:
        rect(layer, x, py0, x, py1, LOG[2])
    rect(layer, px0, round(my), px1, round(my), LOG[2])
    lump = smooth(f'sill{seed}', 3)
    for x in range(x0 - 2, x1 + 3):
        end = min(x - x0 + 2, x1 + 2 - x)
        # The sill's heap, then the cap on the frame's head.
        for y in range(y1 + 1 - (end > 0) - (end > 1 and lump(x) > -0.1), y1 + 3):
            layer.set(x, y, SNOW[1] if y == y1 + 2 else SNOW[4] if y <= y1 else SNOW[3])
        if end > 0:
            layer.set(x, y1 + 3, LOG[0])
        for y in range(y0 - 2 - (end > 1) + (end == 0), y0 + 1 - (end == 0)):
            layer.set(x, y, SNOW[2] if y == y0 else SNOW[4] if y < y0 - 1 else SNOW[3])
    return px0, py0, px1, py1


def icicles(layer, eave, spots):
    """Tapering icicles below the roof's snow at each x."""
    for x, n in spots:
        foot = max(y for px, y in eave if px == x)
        for i in range(1, n + 1):
            layer.set(x, foot + i, SNOW[4] if i < n - 1 else SNOW[2])
            if i <= n // 2:
                layer.set(x + 1, foot + i, SNOW[2])


def chimney(layer):
    """Field stones, each a cell around its own middle, lit from the left."""
    shape = polygon(*STACK)
    rng = random.Random('stones4')
    x0, y0 = min(x for x, _ in shape), min(y for _, y in shape)
    mids = []
    for row in range(8):
        for i in range(4):
            mids.append((x0 + i * 4.6 + (row % 2) * 2.3 - 0.6 + rng.uniform(-0.7, 0.7), y0 + row * 3.9 + 1 + rng.uniform(-0.5, 0.5),
                         rng.choice((2, 2, 3, 3, 1))))
    for x, y in shape:
        near = sorted((math.hypot(x - mx, (y - my) * 1.2), mx, my, tone) for mx, my, tone in mids)
        (d, mx, my, tone), (d2, *_) = near[:2]
        if d2 - d < 0.95:
            step = 0
        else:
            step = tone + (1 if x + y < mx + my - 0.8 else 0) - (1 if x + y > mx + my + 1.6 else 0)
        if x > x0 + 9:
            step -= 1
        layer.set(x, y, STONE[max(0, min(4, step))])
    for x, y in shape:
        for n in ((x - 1, y), (x + 1, y)):
            if n not in shape:
                layer.set(*n, STONE[0])
    snow(layer, spline((398, 116), (396, 100), (416, 86), (440, 84), (464, 92), (484, 100), (482, 116), (466, 112), (450, 118), (430, 110), (414, 122)),
         'stack', 0.1, (6, 4))


def door(layer):
    """A round-topped red door in a plank frame, with a wreath, a snowy hood and a stone step."""
    x0, x1, y0 = DOOR_X, DOOR_X + DOOR_W - 1, BASE - DOOR_H + 1
    mid = (x0 + x1) / 2

    def arch(x, y, r):
        dy = y0 + DOOR_W / 2 - y
        return abs(x - mid) <= r and (dy <= 0 or math.hypot(x - mid, dy) <= r + 0.3)
    r = DOOR_W / 2 - 0.5
    for y in range(y0 - 1, BASE + 1):
        for x in range(x0 - 1, x1 + 2):
            if arch(x, y, r - 2):
                k = (x - x0) % 4
                step = 1 if k == 3 else 3 if k == 0 and y < BASE - 3 else 2
                if not arch(x, y - 2, r - 2) or not arch(x - 1, y, r - 2):
                    step = 0                   # the frame's shadow
                layer.set(x, y, DOOR[step])
            elif arch(x, y, r):
                layer.set(x, y, LOG[5] if x < mid and arch(x, y, r - 1) is False else LOG[4] if x < mid else LOG[3])
            elif arch(x, y, r + 1):
                layer.set(x, y, LOG[0])
    stamp(layer, round(mid) - 4, y0 + 6, ('..gGg..', '.gGdgG.', 'gG...dg', 'Gd...gd', 'gG...gd', '.gdRdg.', '..RrR..', '..r.r..'),
          {'g': GREEN[2], 'G': GREEN[3], 'd': GREEN[1], 'r': DOOR[3], 'R': PANE[2]})
    rect(layer, x1 - 4, BASE - 9, x1 - 4, BASE - 8, BRASS)
    layer.set(x1 - 4, BASE - 7, DOOR[0])
    for x in range(x0 - 2, x1 + 3):              # snow on the arch
        top = next((y for y in range(y0 - 3, BASE) if arch(x, y, r + 1)), None)
        if top is None or top > y0 + 5:
            continue
        for y in range(top - 2 + (abs(x - mid) > r - 1), top + 1):
            layer.set(x, y, SNOW[2] if y == top else SNOW[4] if x < mid + 3 else SNOW[3])
    rect(layer, x0 - 1, BASE - 1, x1 + 1, BASE + 2, STONE[0])
    rect(layer, x0 - 1, BASE - 1, x1 + 1, BASE, STONE[3])
    rect(layer, x0 - 1, BASE - 1, x1 + 1, BASE - 1, SNOW[4])
    rect(layer, x0 + 4, BASE - 1, x1 - 5, BASE - 1, STONE[4])


def lantern(layer, x, y):
    stamp(layer, x, y, ('.kkk.', 'k...k', '....k', '..www', '.kkkkk', '.kyYyk', '.kYYyk', '.kyYyk', '.kkkkk', '..kkk'),
          {'k': INK, 'y': PANE[2], 'Y': PANE[3], 'w': SNOW[4]})


def front(layer):
    """The gable end: logs, boards under the snow, windows, door and lantern."""
    side, wall = polygon(*SIDE), polygon(*FRONT)
    logs(layer, side, 'side', 1)
    logs(layer, wall, 'front')
    log_ends(layer, round(at(133, 0)[0]) - 2, round(at(0, 335)[1]))
    log_ends(layer, round(at(470, 0)[0]) - 2, round(at(0, 345)[1]))
    boards = polygon(*BOARDS)
    snow_edge = spline(*GABLE)
    under = boards | snow_edge
    shade(layer, {(x + 1, y + n) for x, y in under for n in (1, 2, 3)} - under, LOG)
    shade(layer, {(x + 1, y + 1) for x, y in under} - under, LOG)
    for x, y in boards:
        layer.set(x, y, LOG[3] if (x, y + 1) in boards and (x, y + 2) in boards else LOG[1])
    for x, y in boards:
        if (x, y + 1) not in boards:
            layer.set(x, y + 1, LOG[0])
    slope = spline(*SLOPE)
    shade(layer, {(x, y + n) for x, y in slope for n in range(1, 5)} - slope, LOG)
    panes = {
        'attic': window(layer, 585, 286, 10, 10, 'a'),
        'left': window(layer, 567, 311, 13, 13, 'l'),
        'right': window(layer, 603, 311, 13, 13, 'r'),
    }
    door(layer)
    glow = lumps('glow', 4, 4)
    for (x, y), c in list(layer.px.items()):   # the lantern warms the logs by day too
        d = math.hypot(x - 581, y - 303) + 1.5 * glow(x, y)
        if c in LOG and LOG.index(c) > 0 and d < 8:
            layer.set(x, y, LOG[min(5, LOG.index(c) + (2 if d < 5 else 1))])
    lantern(layer, 578, 297)
    return slope, snow_edge, panes


def roof(layer, slope, edge):
    snow(layer, slope, 'slope', -0.12, (11, 6))
    # The gable's snow stands before the slope: a line of shade parts them.
    shade(layer, {(x + 1, y) for x, y in edge} | {(x + 2, y) for x, y in edge}, SNOW)
    snow(layer, edge, 'edge', 0.12, (8, 5))
    icicles(layer, slope | edge, ((555, 3), (558, 6), (563, 4), (569, 3), (607, 3), (613, 5), (619, 4), (624, 6), (628, 3), (632, 4)))


def bough(layer, x, y, reach, drop, seed, deep):
    """One bough from the trunk outward: needles hanging in points, a pad of snow along its back."""
    way = 1 if reach > 0 else -1
    n = abs(reach)
    tip = smooth(f'{seed}t', 2)
    back = smooth(f'{seed}b', 4)
    for i in range(round(n) + 1):
        t = i / max(1, n)
        px = round(x + way * i)
        top = y + drop * t ** 1.5
        thick = (deep - 0.45 * deep * t) if t < 0.92 else 2
        hang = thick + 1.9 * tip(i) + (1 if i % 3 == 1 else 0)
        pad = max(1.4, thick * (0.62 if way < 0 else 0.5) + 0.9 * back(i))
        for py in range(round(top - 1), round(top + hang) + 1):
            d = py - (top - 1)
            if d < pad:
                step = 4 if d < pad * 0.55 and way < 0 or d < 1 else 3 if d < pad * 0.8 else 2
                layer.set(px, py, SNOW[step - (way > 0 and d >= 1)])
            else:
                g = 2 if way < 0 and d < pad + 1.6 else 1 if d < pad + 2.6 else 0
                layer.set(px, py, GREEN[g])


def pine(layer, cx, base, height, seed):
    """A pine of drooping boughs, the lower ones behind the upper ones."""
    rng = random.Random(seed)
    out = Layer(W, H)
    rect(out, cx - 1, base - 7, cx + 1, base, LOG[0])
    rect(out, cx - 1, base - 7, cx - 1, base, LOG[2])
    top = base - height
    rows = max(5, height // 10)
    deep = 0.72 * height / rows               # how far a bough hangs: most of the way to the next
    for r in range(rows - 1, -1, -1):
        t = (r + 0.55) / rows
        y = top + 3 + (height - 13) * t
        reach = 2.4 + height * 0.27 * t
        for x in range(round(cx - reach * 0.75), round(cx + reach * 0.75) + 1):      # the dark inside
            rect(out, x, y + 1, x, y + deep - 1, GREEN[0])
        for way in (1, -1):
            bough(out, cx + way, y + rng.uniform(-2, 2), way * reach * rng.uniform(0.82, 1.14), rng.uniform(1.5, 4.5) + 5 * t, f'{seed}{r}{way}', deep * rng.uniform(0.85, 1.2))
        # One bough toward the viewer covers the trunk.
        w = 1.5 + reach * 0.42
        blob = cells(curve([(cx - w, y + 3), (cx - w * 0.5, y - 0.5), (cx + 0.5, y - 1.6), (cx + w * 0.8, y + 1), (cx + w, y + 3.6), (cx, y + deep * 0.75)]))
        for x, yy in blob:
            for n in (1, 2):
                if (x, yy + n) not in blob:
                    out.set(x, yy + n, GREEN[1 if n == 1 else 0])
        snow(out, blob, f'{seed}{r}', 0.12 if r % 2 else 0, (5, 4), rim=False)
    stamp(out, cx - 1, top - 1, ('.w.', '.w.', 'wwg', 'wgg', 'wwg', 'wgg', 'wwg', '.wg'), {'w': SNOW[4], 'g': GREEN[2]})
    edge = set(out.px)
    for x, y in edge:                          # a soft rim where snow meets the page
        if out.px[(x, y)] in SNOW:
            for n in ((x - 1, y), (x + 1, y), (x, y - 1)):
                if n not in out.px:
                    out.set(*n, RIM)
    layer.paste(out)


def ground_y():
    roll = smooth('ground', 58)

    def top(x):
        k = min(1, max(0, (STRIP + 2 - x) / 70))
        return round(BASE + 3 + k * k * (3 + 4 * roll(x)))
    return top


def ground(layer):
    """Three drifts, one before the other, each lit along its crest."""
    top, lump = ground_y(), lumps('ground', 46, 10)
    second = smooth('second', 71)
    tones = {}
    for x in range(W):
        crests = [top(x), BASE + 15 + 5 * second(x)]
        for y in range(crests[0], H):
            d = min(y - c for c in crests if y >= c)
            v = 1.0 - d / 15 + 0.34 * lump(x, y) - 0.1 * sum(y >= c for c in crests)
            tones[(x, y)] = 4 if v > 0.7 else 3 if v > 0.32 else 2 if v > -0.1 else 1
    for p, t in settle(tones).items():
        layer.set(*p, SNOW[t])


def forest(layer):
    """Two rows of far pines, flat, a step and two steps from the page's colour."""
    top = ground_y()
    for row, (tone, low, high, gap) in enumerate(((FOREST[0], 26, 46, 13), (FOREST[1], 14, 30, 11))):
        rng = random.Random(f'forest{row}')
        x = -4
        while x < W + 8:
            h = rng.randrange(low, high)
            for i in range(h):
                a = round(0.6 + i * 0.17 + (i % 7) * 0.55)
                for px in range(x - a, x + a + 1):
                    if 0 <= px < W:
                        layer.set(px, top(px) - h + i, tone)
            x += rng.randrange(gap - 5, gap + 5)
        for px in range(W):
            rect(layer, px, top(px) - 5 + 2 * row, px, top(px), tone)


def bank(layer):
    """The snow heaped against the walls, in front of their foot, open at the step."""
    for points, seed in ((((-14, 474), (30, 452), (90, 446), (130, 450), (168, 443), (214, 452), (256, 456), (270, 480), (190, 500), (60, 506)), 'bl'),
                         (((374, 480), (380, 456), (420, 446), (470, 452), (520, 450), (580, 446), (630, 452), (660, 476), (600, 504), (460, 500)), 'br')):
        shape = {(x, y) for x, y in spline(*points)}
        snow(layer, shape, seed, 0.16, (12, 5), rim=False)


def footprints(layer):
    for x, y in ((590, 341), (595, 344), (588, 347), (592, 351), (583, 354), (586, 358)):
        rect(layer, x, y, x + 2, y, SNOW[1])
        rect(layer, x + 1, y + 1, x + 3, y + 1, SNOW[0])
        rect(layer, x + 1, y + 2, x + 3, y + 2, SNOW[4])


def woodpile(layer):
    """Split logs, end on, under their own snow."""
    x0, y1 = 620, BASE + 1
    for row, (n, dx) in enumerate(((4, 0), (3, 2), (2, 5))):
        for i in range(n):
            x, y = x0 + dx + i * 5, y1 - 4 - row * 4
            stamp(layer, x, y, ('.000.', '04550', '05350', '04540', '.000.'), {'0': LOG[0], '3': LOG[3], '4': LOG[4], '5': LOG[5]})
    snow(layer, cells(curve([(619, 330), (621, 326), (625, 323), (629, 321.5), (634, 322.5), (638, 326), (640, 330), (637, 330), (634, 326.5), (629, 326), (624, 328.5)])),
         'pile', 0.12, (5, 3))


def cat(px1, py1):
    """A cat on the sill, a shape against the light."""
    shape = ('x..x', 'xxxx', 'xxxx', '.xx.', 'xxxx', 'xxxx')
    return [(px1 - 3 + x, py1 - len(shape) + 1 + r) for r, row in enumerate(shape) for x, ch in enumerate(row) if ch == 'x']


LANTERN = (581, 303)               # the middle of its glass


def flare(solid):
    """What the lantern lights while Claude waits for the person: two rings of solid colour, near and
    far, each as (by day, by night), and its glass at its brightest. The glass itself is in the near one."""
    edge = lumps('flare', 4, 4)
    rings = [(Layer(W, H), Layer(W, H)) for _ in range(2)]
    for (x, y), c in solid.px.items():
        if c in FOREST or c == CAT:
            continue
        d = math.hypot(x - LANTERN[0], y - LANTERN[1]) + 1.6 * edge(x, y)
        ring = 0 if d < 12 else 1 if d < 21 else None
        if ring is None:
            continue
        if c in PANE:
            warm = by_night = PANE[3] if d < 5 else c
        else:
            share = 0.62 if d < 6 else 0.42 if ring == 0 else 0.2
            warm = hexc(a + (b - a) * share for a, b in zip(rgb(c), rgb(FLARE)))
            by_night = hexc(a + (b - a) * share for a, b in zip(rgb(lit(c, 4 if d < 14 else 2)), rgb(FLARE)))
        rings[ring][0].set(x, y, warm)
        rings[ring][1].set(x, y, by_night)
        if by_night != warm:
            EMISSIVE.add(by_night)             # it is a night colour already
    return rings


def shine(night, solid, lights, pools):
    """Night only: what stands near a window or the lantern takes its light, in four steps."""
    edge = lumps('shine', 6, 5)
    for (x, y), c in solid.px.items():
        if c in EMISSIVE or c in FOREST:
            continue
        v = 0
        for lx, ly, reach, power in lights:
            v = max(v, power * (1 - math.hypot(x - lx, (y - ly) * 1.1) / reach))
        for lx, ly, rx, ry, power in pools:
            if c in SNOW + STONE and y > BASE - 3:
                v = max(v, power * (1 - math.hypot((x - lx) / rx, (y - ly) / ry)))
        step = max(0, min(4, round(v * 4.6 + 0.35 * edge(x, y))))
        if step:
            warm = lit(c, step)
            night.set(x, y, warm)
            EMISSIVE.add(warm)                 # it is a night colour already
    both = EMISSIVE & (set(solid.px.values()) - set(PANE) - {CAT})
    assert not both, f'lit colours that are day colours too: {both}'


# ---------------------------------------------------------------- motion

SMOKE_T, SMOKE_N, RISE = 32, 16, 104
CALL = 2.4                        # seconds from one flare of the lantern to the next, while Claude waits
STAGES = ((0, 9, 1.8), (9, 24, 2.8), (24, 44, 3.9), (44, 64, 4.6), (64, 78, 3.8), (78, 90, 2.8), (90, 100, 1.8))   # from %, to %, radius
BEND = ((0, 0), (18, 4), (45, -5), (72, 0), (100, -14))                 # the air stream: % of the way, pixels aside
SHEETS = (                                                              # name, colour, seconds, flakes, size
    ('w1', 'far', 128, 110, 1), ('w2', 'far', 100, 80, 1), ('w3', 'near', 76, 60, 1), ('w4', 'near', 60, 26, 2),
)


def motion():
    css = [TAP_CSS, '.pf{opacity:0}']
    # The lantern in a wait: the near light comes first and goes last, so it swells in two steps.
    css.append(f'.call{{animation:near {CALL}s calc(0s - var(--t)) infinite}}.far{{animation:far {CALL}s calc(0s - var(--t)) infinite}}'
               '@keyframes near{0%,69.9%{opacity:1}70%,100%{opacity:0}}@keyframes far{0%,14.9%{opacity:0}15%,54.9%{opacity:1}55%,100%{opacity:0}}')
    for i, (a, b, _) in enumerate(STAGES):
        css.append(f'.q{i}{{opacity:0;animation:rise {SMOKE_T}s steps({RISE}) infinite,q{i} {SMOKE_T}s infinite}}')
        stop = 97 if b == 100 else b
        before = '' if a == 0 else f'0%,{a - 0.1:g}%{{opacity:0}}'
        css.append(f'@keyframes q{i}{{{before}{a}%,{stop - 0.1:g}%{{opacity:1}}{stop}%,100%{{opacity:0}}}}')
    css.append(f'@keyframes rise{{from{{transform:translate(0,0)}}to{{transform:translate(0,-{RISE}px)}}}}')
    # Each leg of the bend takes one step a pixel, and every puff follows the same stream.
    legs = ''.join(f'{at}%{{transform:translate({x}px,0);animation-timing-function:steps({max(1, abs(to - x))})}}'
                   for (at, x), (_, to) in zip(BEND, BEND[1:] + BEND[-1:]))
    css.append(f'.sw{{animation:sw {SMOKE_T}s infinite}}@keyframes sw{{{legs}}}')
    # The drawn plume is for Reduce Motion, which takes the animations out.
    css.append('.plume{animation:gone 9s infinite}@keyframes gone{0%,100%{opacity:0}}')
    for name, _, seconds, _, _ in SHEETS:
        css.append(f'.{name}{{animation:fall {seconds}s steps({H}) infinite}}')
    css.append(f'@keyframes fall{{from{{transform:translate(0,0)}}to{{transform:translate(0,{H}px)}}}}')
    css.append('.dr{animation:dr 14s steps(6) infinite alternate}'
               '@keyframes dr{from{transform:translate(-3px,0)}to{transform:translate(3px,0)}}')
    css.append('.fl{opacity:0;animation:fl 11s infinite}'
               '@keyframes fl{0%,22%,31%,58%,64%,100%{opacity:0}22.1%,30.9%,58.1%,63.9%{opacity:1}}')
    return ''.join(css)


def puff(cx, cy, radius, seed):
    """One puff: a few round lobes, lit from the left."""
    rng = random.Random(f'puff{seed}')
    cx += rng.choice((-2, -1, 0, 1, 2)) if radius > 3 else 0
    lobes = [(cx, cy, radius)] + [
        (cx + math.cos(a) * radius * 0.75, cy + math.sin(a) * radius * 0.75, radius * rng.uniform(0.45, 0.7))
        for a in (rng.uniform(0, 2 * math.pi) for _ in range(3))]
    cells = {(x, y) for lx, ly, r in lobes
             for x in range(math.floor(lx - r), math.ceil(lx + r) + 1)
             for y in range(math.floor(ly - r), math.ceil(ly + r) + 1)
             if math.hypot(x - lx, y - ly) < r}
    out = []
    for x, y in sorted(cells):
        # Lit from the left alone: a dark foot under each puff made the column read as a stack.
        c = SMOKE[2] if (x - cx) + 0.3 * (y - cy) < -radius * 0.55 else SMOKE[1] if (x - cx) + 0.2 * (y - cy) < radius * 0.7 else SMOKE[0]
        out.append((x, y, c))
    return out


def smoke(particles):
    cx, cy = SMOKE_X, SMOKE_Y
    for i in range(SMOKE_N):
        for s, (_, _, radius) in enumerate(STAGES):
            particles.append(Particle('smoke', f'q{s}', puff(cx, cy, radius, i * 7 + s),
                                      -SMOKE_T * i / SMOKE_N, inner='sw', inner_delay=-SMOKE_T * i / SMOKE_N))
    plume = []
    for i in range(SMOKE_N):
        at = 100 * i / SMOKE_N
        stage = next(n for n, (_, to, _) in enumerate(STAGES) if at < to)
        leg = next(n for n in range(len(BEND) - 1) if at < BEND[n + 1][0])
        (a, x), (b, to) = BEND[leg], BEND[leg + 1]
        plume += puff(cx + round(x + (to - x) * (at - a) / (b - a)), cy - round(RISE * at / 100), STAGES[stage][2],
                      i * 7 + stage)
    particles.append(Particle('smoke', 'plume', plume, 0))
    return plume


def flakes(name, tone, count, size):
    """A sheet of snow, twice, one canvas height apart. Thin where the transcript stands."""
    rng = random.Random(f'snow{name}')
    pixels, spots = [], []
    while len(spots) < count:
        x, y = rng.randrange(2, W - 3), rng.randrange(0, H)
        keep = 1 if x > STRIP - 6 else 0.55 if x < 190 else 0.42
        if tone == 'near' and size == 2 and 190 <= x <= STRIP:
            keep = 0.1
        if rng.random() > keep or any(abs(x - a) + abs(y - b) < 14 for a, b in spots):
            continue
        spots.append((x, y))
        shape = ((0, 0),) if size == 1 else ((0, 0), (1, 0), (0, 1), (1, 1))
        for ox, oy in shape:
            pixels += [(x + ox, y + oy, FLAKE[tone]), (x + ox, y + oy - H, FLAKE[tone])]
    return pixels


class Tall(Particle):
    """A particle whose pixels may lie above the canvas, where the next sheet waits."""

    def layer(self, w, h):
        out = Layer(w, h)
        for x, y, c in self.pixels:
            out.px[(x, y)] = c
        return out


# ---------------------------------------------------------------- scene

def build():
    back, home, home_n = Layer(W, H), Layer(W, H), Layer(W, H)
    forest(back)
    ground(back)
    pine(home, 122, BASE + 8, 74, 'a')
    pine(home, 152, BASE + 6, 50, 'b')
    pine(home, 562, BASE, 66, 'c')
    house = Layer(W, H)
    slope, edge, panes = front(house)
    chimney(house)
    roof(house, slope, edge)
    woodpile(house)
    home.paste(house)
    bank(home)
    footprints(home)

    solid = Layer(W, H)
    solid.paste(back)
    solid.paste(home)

    def middle(p):
        return (p[0] + p[2]) / 2, (p[1] + p[3]) / 2
    shine(home_n, solid,
          [(*middle(panes['left']), 21, 1), (*middle(panes['right']), 21, 1), (*middle(panes['attic']), 17, 0.95), (582, 303, 17, 1.15), (591, 324, 24, 0.8)],
          [(591, BASE + 4, 34, 12, 1.0)])

    particles = []
    for name, tone, _, count, size in SHEETS:
        group = 'sky' if tone == 'far' else 'air'
        particles.append(Tall(group, name, flakes(name, tone, count, size), 0, inner='dr', inner_delay=-3.7 * int(name[1])))
    smoke(particles)
    for x, y in cat(*panes['right'][2:]):
        if home.px.get((x, y)) in PANE:
            home.set(x, y, CAT)
    # The front window's fire, a step dimmer now and then.
    fx0, fy0, fx1, fy1 = panes['left']
    dim = [(x, y, PANE[PANE.index(home.px[(x, y)]) - 1]) for y in range(fy0, fy1 + 1) for x in range(fx0, fx1 + 1)
           if home.px[(x, y)] in PANE[1:]]
    particles.append(Particle('home', 'fl', dim, 0))

    flares = flare(home)
    pin = f' width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMax slice"'
    groups = [('sky', pin, None, None, None), ('back', pin, back, None, None), ('smoke', pin, None, None, None),
              ('home', pin, home, None, home_n),
              ('flare', ' class="wait far"' + pin, None, *flares[1]), ('flare', ' class="wait call"' + pin, None, *flares[0]), ('air', pin, None, None, None)]
    source = assemble(groups, particles, motion(), night_of, W, H).replace(' style="animation-delay:0s"', '')
    return source, particles, back, home, home_n


def preview(particles, back, home, home_n, is_night, path):
    img = Image.new('RGB', (W, H), rgb(NIGHT_BG if is_night else DAY_BG))
    px = img.load()

    def put(cells):
        for x, y, c in cells:
            if 0 <= x < W and 0 <= y < H:
                px[x, y] = rgb(night_of(c) if is_night else c)

    def group(anchor, *classes):
        for p in particles:
            if p.anchor == anchor and p.cls in classes:
                put(p.pixels)
    group('sky', 'w1', 'w2')
    put((x, y, c) for (x, y), c in back.px.items())
    group('smoke', 'plume')
    put((x, y, c) for (x, y), c in home.px.items())
    if is_night:
        put((x, y, c) for (x, y), c in home_n.px.items())
    group('air', 'w3', 'w4')
    img.save(path)


def main():
    source, *parts = build()
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    for mode in ('day', 'night'):
        preview(*parts, mode == 'night', os.path.join(HERE, 'previews', f'{mode}.png'))
    print(f'cottage: {len(source)} characters')
    print('wrote', write_svgs(os.path.join(MOD, 'looks', 'winter-cottage', 'scenes'), {'cottage': source}))


if __name__ == '__main__':
    main()
