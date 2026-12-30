"""Effects every species can use: solid drawings on fixed steps, only on empty
pixels where they must not cover the pet."""

import math

from .canvas import CX, FOOT, OUTLINE, Frame, grid

C = {
    'Z': '#9a8cff', 'z': '#7566d8',
    'B': '#8fd0f8', 'b': '#e6f6ff', 'W': '#ffffff',
    'D': '#b6a48e', 'A': '#fffef9', 'a': '#e4d8c2',
    's': '#f5b335', 'S': '#c9842a', 'H': '#ffd65c', 'h': '#c9a04a', 'F': '#fffbe0',
    'f': '#ffc54d', 'r': '#ff8a3d', 'L': '#ffe48a', 'l': '#d9a24e',
    'M': '#b08c7a', 'm': '#d2ae98', 'N': '#5e3e45', 'K': '#3a2433',
    'T': '#6b4330', 't': '#94623f',
    'E': '#ff5f8a', 'e': '#ffb3c6', 'R': '#c9386a', 'O': OUTLINE,
}

ZEDS = [
    ['ZZZZZ', '...ZZ', '..ZZ.', '.ZZ..', 'ZZZZZ'],
    ['ZZZZZZ', 'ZZZZZZ', '...ZZ.', '..ZZ..', '.ZZ...', 'ZZZZZZ', 'ZZZZZZ'],
    ['ZZZZZZZZ', 'ZZZZZZZZ', '....ZZZ.', '...ZZZ..', '..ZZZ...', '.ZZZ....', 'ZZZZZZZZ', 'ZZZZZZZZ'],
]


def zeds(F, f, top, x0):
    """Two z's rising up and to the right, half a loop apart, on 4-frame steps."""
    for k in range(2):
        step = (f // 4 + k * 4) % 8
        if step == 7:
            continue
        ph = step / 8
        grid(F, ZEDS[0 if ph < .33 else 1 if ph < .66 else 2], x0 + round(ph * 24),
             max(1, top - 4 - round(ph * 15)), C)


BUBBLES = [
    ['.BB.', 'BWbB', 'BbbB', '.BB.'],
    ['..BBB..', '.B...B.', 'BWW...B', 'BW....B', 'B....bB', '.B.bbB.', '..BBB..'],
    ['...BBBB...', '.BB....BB.', '.B......B.', 'B.WW.....B', 'B.W......B', 'B........B',
     'B......b.B', '.B....bbB.', '.BB..bbBB.', '...BBBB...'],
]


def bubble(F, f, mouth):
    """The sleep bubble swells with the breath out and is gone before the next in."""
    size = None if f < 17 else 0 if f < 21 else 1 if f < 25 else 2 if f < 30 else None
    if size is not None:
        grid(F, BUBBLES[size], mouth[0] + (1, 2, 4)[size], mouth[1] - (1, 2, 5)[size], C)


def _cloud(*balls):
    """A puff from circles (x, y, r): rim, fill, and shade on the lower right."""
    inside = {(x, y) for bx, by, r in balls
              for x in range(int(bx - r) - 1, int(bx + r) + 2) for y in range(int(by - r) - 1, int(by + r) + 2)
              if (x + .5 - bx) ** 2 + (y + .5 - by) ** 2 <= r * r}
    x0, y0 = min(x for x, _ in inside), min(y for _, y in inside)
    w, h = max(x for x, _ in inside) - x0 + 1, max(y for _, y in inside) - y0 + 1
    rows = [['.'] * w for _ in range(h)]
    for x, y in inside:
        edge = any(q not in inside for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
        shade = (x + 2, y + 2) not in inside or (x + 1, y + 3) not in inside
        rows[y - y0][x - x0] = 'D' if edge else 'a' if shade else 'A'
    return [''.join(r) for r in rows]


# (rows above the pore, drawing), one per step of a puff
PUFFS = [
    (1, _cloud((3, 3, 3))),
    (3, _cloud((4, 5, 4), (8, 5, 3))),
    (5, _cloud((5, 7, 4.5), (10, 5, 5), (14, 8, 3.5))),
    (7, _cloud((5, 8, 4), (11, 5.5, 5.2), (17, 8, 4))),
    (9, _cloud((4, 7, 3), (9, 4, 3.2))),
]


def puff_box(step, pore):
    """The rectangle (x0, y0, x1, y1) puff drawing `step` covers, or None."""
    if step is None or not 0 <= step < len(PUFFS):
        return None
    lift, g = PUFFS[step]
    x0, y0 = pore[0] - len(g[0]) // 2, max(1, pore[1] - lift - len(g))
    return x0, y0, x0 + len(g[0]) - 1, y0 + len(g) - 1


def puff(F, step, pore):
    """A puff over the pore it left from, laid behind the pet."""
    box = puff_box(step, pore)
    if box:
        grid(F, PUFFS[step][1], box[0], box[1], C, only_empty=True)


def spores(F, f, frames, top, count, glowing, spread, avoid=None):
    """Spores rising on fixed tracks from above the cap at rest, gone for the last
    quarter of their cycle; none is drawn inside `avoid`."""
    steps = frames // 2
    shown = steps * 3 // 4
    # under a tall cap they start behind it and come out over its top
    start, end = max(top - 4, 14), 3
    for i in range(count):
        phase = (f // 2 + i * 7) % steps
        if phase >= shown:
            continue
        y = start - phase * (start - end) // max(1, shown - 1)
        x = CX + (i * 5) % count * spread // count - spread // 2 + (phase // 3) % 2 * 2 + phase // 2
        if avoid and avoid[0] - 3 <= x <= avoid[2] + 2 and avoid[1] - 3 <= y <= avoid[3] + 3:
            continue
        if glowing:
            grid(F, ['.H.', 'HFH', '.h.'], x - 1, y - 1, C, only_empty=True)
        else:
            grid(F, ['ss', 'sS'], x, y, C, only_empty=True)


PAPER = [('#ff5f8a', '#c9386a'), ('#ffc54d', '#c9842a'), ('#8fd0f8', '#4c8fc4'), ('#9a8cff', '#6a58c8'),
         ('#7fd08a', '#3f9558')]
BITS = (['aab', 'abb'], ['.aa', 'aab', 'bb.'], ['aa', 'aa', 'bb'], ['aa.', 'aab', '.bb'])


def confetti(F, f):
    """Paper bits falling behind the pet from frame 4 on, each on a track of its own."""
    for i in range(18):
        t = f - 4 - i * 7 % 18 * .55
        x = 9 + i * 37 % 18 * 4.5 + (0, 1, 2, 1)[int(t) // 2 % 4]
        y = 2 + t * (2.7 + i % 3 * .3)
        if t >= 0 and y <= 57:
            a, b = PAPER[i % 5]
            grid(F, BITS[(i + int(t) // 3) % 4], round(x), round(y), {'a': a, 'b': b}, only_empty=True)


CLOUD = ['.......OOOOO........', '.....OOcccccOO......', '..OOOcccccccccOOO...', '.OcccccccccccccddO..',
         'OcccccccccccccddddO.', 'OccccccccccccddddddO', 'OcddcccccddddddddddO', '.OddddddddddddddddO.',
         '..OOOOOOOOOOOOOOOO..']
CLOUDLET = ['...OOOO...', '.OOcccdOO.', 'OccccdddOO', 'OdddddddO.', '.OOOOOOO..']
VAPOUR = {'O': OUTLINE, 'c': '#b9b4c6', 'd': '#8f88a3'}
WATER = {'b': '#5aa6e0', 'w': '#cfeaff', 'B': '#3d7fb8'}


def rain(F, f, first, last):
    """A small cloud raining beside the pet from frame `first` to `last`."""
    if not first <= f <= last:
        return
    if f in (first, last):
        grid(F, CLOUDLET, 73, 11, VAPOUR)
        return
    dx = (0, 0, 1, 1, 1, 0, 0, 0)[f // 2 % 8]
    if first + 3 <= f < last - 1:
        for i, x in enumerate((70, 75, 80, 85)):
            y = 19 + (f * 4 + i * 17) % 44
            if y < 57:
                grid(F, ['bw', 'bb', 'bB', 'BB'], x + dx, y, WATER, only_empty=True)
            else:
                grid(F, ['b..b'], x + dx - 1, FOOT, WATER, only_empty=True)
    grid(F, CLOUD, 68 + dx, 8, VAPOUR)


def tear(F, t, mouth, end=None):
    """A tear down the left cheek, `t` frames old, gone before it reaches the toes. With `end`,
    the last row it may reach, it rolls down to there and hangs until its time is up."""
    x, y = mouth[0] - 11, mouth[1] - 1 + 2 * t
    if end is not None:
        y = min(y, end - 3)  # it is 4 rows tall
    if y < 56:
        grid(F, ['.b.', 'bwb', 'bbB', '.B.'] if t else ['.b', '.b'], x, y, WATER)


LAMP = ['...MMMM...', '..mmMMNN..', '.mMMMMMNN.', 'MLLLLLLLLN', 'MLLLFFLLLN', 'MLLFFFFLLN',
        'MLLFffFLLN', 'MLLLffLLLN', 'MLLLLLLLLN', '.MMMMNNNN.', '..NNNNNN..']
FLICKER = [0, 1, 0, 2, 1, 0, 1, 2]
RAYS = [(-4, 5, 'H'), (-5, 5, 'H'), (-6, 5, 'H'), (-7, 5, 'h'), (13, 5, 'H'), (14, 5, 'H'), (15, 5, 'H'), (16, 5, 'h')]
SPARKS = [(-3, -1, 'H'), (-4, -2, 'H'), (-5, -3, 'h'), (12, -1, 'H'), (13, -2, 'H'), (14, -3, 'h'),
          (-3, 11, 'H'), (-4, 12, 'H'), (-5, 13, 'h'), (12, 11, 'H'), (13, 12, 'H'), (14, 13, 'h')]


def _lamp(frame, x, y, **swap):
    legend = dict(C, **{k: C[v] for k, v in swap.items()})
    grid(frame, LAMP, x, y, legend)
    for j, row in enumerate(LAMP):
        for i, ch in enumerate(row):
            if ch != '.':
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    frame.put(x + i + dx, y + j + dy, OUTLINE, only_empty=True)


def _glints(F, x, y, marks):
    for dx, dy, c in marks:
        F.put(x + dx, y + dy, C[c], only_empty=True)


def _pool(F, cx, half):
    for y, h in ((FOOT + 1, half), (FOOT + 2, half - 2)):
        for x in range(cx - h, cx + h):
            F.put(x, y, C['H'] if abs(x + .5 - cx) < h - 3 else C['h'], only_empty=True)


def lantern(F, hand, f, swing):
    """A stick over the shoulder with a lantern at its tip, on three swing positions."""
    hx, hy = hand
    for i in range(1, 14):
        F.put(hx + i, hy - i, C['T'])
        F.put(hx + i, hy - i - 1, C['t'])
    tx, ty = hx + 14, hy - 14
    grid(F, ['ttT', '..T'], tx, ty, C)
    F.put(tx + 2 + (swing > 0) - (swing < 0), ty + 2, C['K'])
    F.put(tx + 2 + swing, ty + 3, C['K'])
    x, y = tx - 2 + swing, ty + 4
    _glints(F, x, y, RAYS + SPARKS)
    _pool(F, x + 5, 8)
    step = FLICKER[f % 8]
    _lamp(F, x, y, F='Fff'[step], f='ffr'[step])


def resting_lantern(F, bright):
    """The lantern set down beside the nap, turned low."""
    x, y = 74, FOOT - len(LAMP)
    if bright:
        _glints(F, x, y, RAYS)
    _pool(F, x + 5, 7)
    _lamp(F, x, y, L='l', F='f' if bright else 'r', f='r', N='M')


HEART = ['..OOO...OOO..', '.OeeEO.OEEEO.', 'OeeEEEOEEEERO', 'OeEEEEEEEEERO', 'OEEEEEEEEERRO', '.OEEEEEEERRO.',
         '..OEEEEERRO..', '...OEEERRO...', '....OERRO....', '.....ORO.....', '......O......']
HEART_SMALL = ['.OO...OO.', 'OeEO.OEEO', 'OeEEOEERO', 'OEEEEEERO', '.OEEEERO.', '..OEERO..', '...ORO...', '....O....']
# (drawing, first frame, last frame, x, y at the first frame)
HEARTS = ((HEART, 0, 11, 66, 29), (HEART_SMALL, 3, 13, 84, 23), (HEART_SMALL, 7, 14, 71, 12))


def hearts():
    """The hearts on a pet, played once over it; the last frame is empty."""
    out = []
    for f in range(16):
        F = Frame()
        for g, first, last, x, y in HEARTS:
            if first <= f <= last:
                t = f - first
                grid(F, g, x + 2 * ((t // 3) % 2), y - t, C)
        out.append(F)
    return out, 12
