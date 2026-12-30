"""Shared drawing for the pets: a 96x64 frame, light, outline, arms, feet and face.

A pose key is drawn once, on whole pixels, and frames move it by whole pixels: a
part that does not move keeps every pixel. Nothing is translucent.
"""

import math
from contextlib import contextmanager
from typing import NamedTuple

W, H = 96, 64  # one frame, in art pixels; the desktop shows one per CSS pixel
CX = 38  # body centre line: the boundary between x 37 and x 38
FOOT = 61  # the feet's last row; the ground shadow lies on the two rows under it

OUTLINE = '#2a1a2f'
OUTLINE_LIT = '#6a4b5e'  # the outline where the light falls on it, top left
SHADOW = '#4f4054'
CHEEK = (255, 95, 138)
LIGHT = (-.52, -.70, .49)

# highlight -> deep; shadows lean plum, highlights butter yellow
STEM = ['#fffdf4', '#fdf1da', '#f3dfbf', '#dfc3a0', '#c0a083', '#977a72', '#6f5860']
WHITE_STEM = ['#ffffff', '#f6f3ee', '#e6e0d8', '#cfc6c0', '#aca2a2', '#857a80', '#625862']
GOLD_STEM = ['#fffbe0', '#fff0b8', '#ffdc8c', '#f0bd62', '#cf9344', '#9c6636', '#6f4434']


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(h, str) else tuple(h)


def blush(c, cheek=None):
    """The cheek colour over one skin colour, as a fixed solid; a species' own `cheek`
    colour covers the skin as it is."""
    if cheek:
        return rgb(cheek)
    return tuple(round(a + (k - a) * .45) for a, k in zip(rgb(c), CHEEK))


class Frame:
    def __init__(self, w=W, h=H):
        self.w, self.h, self.px, self.anchor, self.worn = w, h, {}, {}, {}

    def put(self, x, y, colour, only_empty=False):
        if 0 <= x < self.w and 0 <= y < self.h and not (only_empty and (x, y) in self.px):
            self.px[x, y] = rgb(colour)

    def image(self):
        from PIL import Image
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for q, c in self.px.items():
            im.putpixel(q, c + (255,))
        return im


def grid(F, rows, x, y, legend, only_empty=False):
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != '.':
                F.put(x + i, y + j, legend[ch], only_empty)


# ---------------------------------------------------------------- light
def _hash(a, b):
    return math.sin(a * 12.9898 + b * 78.233) * 43758.5453 % 1


def mottle(u, v, scale=4):
    """Smooth noise in -0.5..0.5, fixed to the surface: it keeps the edges of the
    shading bands from being perfect arcs."""
    a, b = u * scale + 9, v * scale + 9
    i, j = math.floor(a), math.floor(b)
    f, g = a - i, b - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    top = _hash(i, j) * (1 - f) + _hash(i + 1, j) * f
    low = _hash(i, j + 1) * (1 - f) + _hash(i + 1, j + 1) * f
    return top * (1 - g) + low * g - .5


CUTS = (.86, .66, .42, .16, -.12, -.42)


def lit(u, v, rough=.16, cuts=CUTS):
    """The ramp step (0 lightest, 6 deepest) of a round surface at (u, v)."""
    z = math.sqrt(max(0, 1 - u * u - v * v))
    d = u * LIGHT[0] + v * LIGHT[1] + z * LIGHT[2] + mottle(u, v) * rough
    return sum(d < c for c in cuts)


def bounced(u, v):
    """Whether the cool light bounced off the ground shows here: a sliver along the
    lower right edge."""
    z2 = 1 - u * u - v * v
    return u > .35 and v > -.1 and 0 < z2 < .13


# ---------------------------------------------------------------- pixels
def neighbours(x, y):
    return (x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)


def pieces(points):
    """The points as connected pieces, a diagonal step not counting as connected."""
    left, out = set(points), []
    while left:
        stack = [left.pop()]
        piece = set(stack)
        while stack:
            for q in neighbours(*stack.pop()):
                if q in left:
                    left.remove(q)
                    piece.add(q)
                    stack.append(q)
        out.append(piece)
    return out


def rimmed(px):
    """The drawing with a 1 px outline round it, outside its edge."""
    out = dict(px)
    for x, y in px:
        for q in neighbours(x, y):
            out.setdefault(q, OUTLINE)
    return out


def closed(px, largest=None):
    """The drawing with its slits filled with the outline: where parts meet, a few enclosed
    pixels would let the page through. An opening of over `largest` pixels stays."""
    xs, ys = [x for x, _y in px], [y for _x, y in px]
    corner = min(xs) - 1, min(ys) - 1
    empty = {(x, y) for x in range(corner[0], max(xs) + 2) for y in range(corner[1], max(ys) + 2)} - set(px)
    slits = [p for p in pieces(empty) if corner not in p and (largest is None or len(p) <= largest)]
    return {**px, **{q: OUTLINE for p in slits for q in p}}


# ---------------------------------------------------------------- body
ARM = ['.aaab..', 'aaabbc.', 'aabbbcd', 'abbbccd', 'bbbccdd', '.bccdd.', '..cdd..']


def arms(ramp, half, row, lift=0, raised=False, only_left=False):
    """Two round hands at the sides; `raised` reaches the right one up and out."""
    px = {}
    for side in (-1,) if only_left else (-1, 1):
        base = 1 if side < 0 else 3
        x = CX - half - 4 if side < 0 else CX + half - 3
        y = row - 3 - lift
        if raised and side > 0:
            x, y = CX + half - 1, row - 6
        for j, line in enumerate(ARM):
            for i, ch in enumerate(line):
                if ch != '.':
                    px[x + i, y + j] = ramp[min(6, base + 'abcd'.index(ch))]
    return px


WAVE = {'wave': (6, -14), 'wave-out': (12, -10)}  # the waving hand, from its shoulder


def waving(ramp, x, y, key):
    """The right arm up from the shoulder (x, y) with a round hand, over the body and the
    cap, with an outline of its own."""
    dx, dy = WAVE[key]
    px = {}
    for i in range(-dy):  # the arm, 3 px wide, in the shade of the hand
        ax = x + round(dx * i / -dy)
        for j in range(3):
            px[ax + j, y - i] = ramp[(1, 2, 4)[j]]
    for j, line in enumerate(ARM):
        for i, ch in enumerate(line):
            if ch != '.':
                px[x + dx - 2 + i, y + dy - 3 + j] = ramp['abcd'.index(ch)]
    return rimmed(px)


def feet(ramp, half, top):
    """Two toes with a gap between them, the left one in the light."""
    px = {}
    w = max(7, half - 5)
    for side in (-1, 1):
        x0 = CX - 2 - w if side < 0 else CX + 2
        for y in range(top, FOOT + 1):
            for x in range(x0, x0 + w):
                if y >= FOOT - 1 and x in (x0, x0 + w - 1):
                    continue
                step = (2 if side < 0 else 3) + (x - x0) * 2 // w + (y == FOOT)
                px[x, y] = ramp[min(6, step)]
    return px


def stem(ramp, half, top, bottom=57):
    """The barrel stem every capped species stands on, a slight belly in it."""
    px = {}
    for y in range(top, bottom + 1):
        t = (y - top) / max(1, bottom - top)
        h = half - round(2 * (1 - math.sin(math.pi * min(1, .15 + t * .85))))
        for x in range(CX - h, CX + h):
            u = (x + .5 - CX) / h
            d = -u * .75 + .35 + mottle(u, t, 3) * .22 - max(0, t - .75) * .8
            px[x, y] = ramp[sum(d < c for c in (.92, .55, .15, -.12, -.3, -.6))]
    return px


def sway(lean):
    """A lean from the feet as whole rows moved sideways: the toes stay put."""
    if not lean:
        return lambda y: 0
    return lambda y: int(math.copysign(math.floor(abs(lean) * max(0, min(1, (58 - y) / 22)) + .5), lean))


def filled(px):
    """The drawing with its one-pixel gaps closed: a lean can open one where a hand
    rests against a toe."""
    out = dict(px)
    for (x, y) in px:
        q = (x + 1, y)
        if q not in px and sum(n in px for n in ((x + 2, y), (x + 1, y - 1), (x + 1, y + 1))) >= 2:
            out[q] = OUTLINE
    return out


def outlined(px, right=CX + 6, low=46):
    """The drawing with a 1 px outline cut into its edge, lighter at the top left: left
    of column `right` and above row `low`."""
    out = dict(px)
    for (x, y) in px:
        gone = [q for q in ((x - 1, y), (x, y - 1), (x + 1, y), (x, y + 1)) if q not in px]
        if gone:
            is_lit = ((x + 1, y) in px and (x, y + 1) in px) and x < right and y < low
            out[x, y] = OUTLINE_LIT if is_lit else OUTLINE
    return out


# ---------------------------------------------------------------- face
FACE = {
    'O': OUTLINE, 'W': '#ffffff', 'i': '#6f4d80', 'y': '#ffd76a', 'l': '#8a6673',
    'm': '#5a2235', 'n': '#f0607a', 'z': '#8a4a5a',
}
# one eye, 5 px wide, with the row it starts on; the right eye is the same drawing,
# so both catch the one light
EYES = {
    'open': (0, ['.OOO.', 'OWWOO', 'OWWOO', 'OOOOO', 'OOOiO', '.Oii.']),
    'sparkle': (-1, ['.OOO.', 'OWWWO', 'OWWOO', 'OWOOO', 'OOOyO', 'OOyWO', '.OOO.']),
    'half': (1, ['lllll', 'OOOOO', 'OWOOO', 'OOOiO', '.OOO.']),
    'blink': (3, ['OOOOO']),
    'closed': (3, ['O...O', 'OO.OO', '.OOO.']),
    'happy': (1, ['..O..', '.OOO.', 'OO.OO', 'O...O']),
    'sad': (0, ['...OO', '.OOOO', 'OWWOO', 'OWOOO', 'OOOiO', '.OOO.']),
    'sad-shut': (3, ['OOOOO', '.OOO.']),
}
# the sad eyes slant outwards, so the right one has a drawing of its own; the catch light
# stays on the left
RIGHT_EYES = {'sad': ['OO...', 'OOOO.', 'OWWOO', 'OWOOO', 'OOOiO', '.OOO.']}
EYE_X = (1, 14)
CHEEKS = ['kkkkk..........kkkkk', 'kkkkk..........kkkkk', '.kkk............kkk.']
MOUTHS = {
    'smile': ['m......m', '.mmmmmm.'],
    'open': ['mmmmmmmm', 'mWWWWWWm', '.mnnnnm.', '..mnnm..'],
    'o': ['........', '...mm...', '...mm...'],
    'sleep': ['........', '...zz...'],
    'frown': ['........', '..mmmm..', '.mm..mm.', '.m....m.'],
    'none': [],
}
# worn where the mouth is, open with an open or round mouth
BEAK = {'closed': ['.yyo.', 'yyyob', 'yooob', '.oob.', '..b..'],
        'open': ['.yyo.', 'yyyob', '.nnb.', '.nn..', '..b..']}
BEAK_TONES = {'y': '#ffc04a', 'o': '#f2902c', 'b': '#a5541c', 'n': '#f0607a'}


class FaceStyle(NamedTuple):
    """What a species changes about the face, its FACE_STYLE."""
    cheek: str = None  # a solid cheek colour instead of the blush
    mouth_dy: int = 0  # the mouth that many rows lower
    nose: tuple = None  # (dx, dy, rows), drawn in the outline colour
    beak: bool = False  # a beak instead of the mouth; mouth_dy and nose then do nothing


def PEEK(eyes, mouth):
    """Asleep and hovered: the closed eyes open under a heavy lid."""
    return ('half' if eyes == 'closed' else eyes), mouth


def DELIGHT(eyes, mouth):
    """Awake and hovered: sparkly eyes and an open grin, no blink or nod."""
    return 'sparkle', 'open'


def COMFORT(eyes, mouth):
    """Sad and hovered: it looks up, dry-eyed, and smiles."""
    return ('open' if eyes.startswith('sad') else eyes), ('smile' if mouth in ('frown', 'o') else mouth)


HOVER = {'asleep': PEEK, 'lantern-nap': PEEK,
         'drowsy': DELIGHT, 'hop': DELIGHT, 'bounce': DELIGHT, 'lantern': DELIGHT,
         'cheer': DELIGHT, 'sad': COMFORT, 'call': DELIGHT}
_hover = None


@contextmanager
def hovered(mapping):
    """Draw every face inside the block through `mapping` (PEEK, DELIGHT or COMFORT)."""
    global _hover
    _hover = mapping
    try:
        yield
    finally:
        _hover = None


def is_hovered():
    return _hover is not None


def face(px, x, y, eyes='open', mouth='smile', style=None):
    """A 20 px wide face, its top-left corner at (x, y), laid on the body's pixels."""
    if _hover:
        eyes, mouth = _hover(eyes, mouth)
    style = style or FaceStyle()
    for j, row in enumerate(CHEEKS):
        for i, ch in enumerate(row):
            q = x + i, y + 6 + j
            if ch == 'k' and q in px and px[q] not in (OUTLINE, OUTLINE_LIT):
                px[q] = blush(px[q], style.cheek)
    top, eye = EYES[eyes]
    for ex, drawing in zip(EYE_X, (eye, RIGHT_EYES.get(eyes, eye))):
        for j, row in enumerate(drawing):
            for i, ch in enumerate(row):
                if ch != '.':
                    px[x + ex + i, y + top + j] = FACE[ch]
    if style.beak:
        for j, row in enumerate(BEAK['open' if mouth in ('open', 'o') else 'closed']):
            for i, ch in enumerate(row):
                if ch != '.':
                    px[x + 8 + i, y + 4 + j] = BEAK_TONES[ch]
        return
    for j, row in enumerate(MOUTHS[mouth]):
        for i, ch in enumerate(row):
            if ch != '.':
                px[x + 6 + i, y + 6 + style.mouth_dy + j] = FACE[ch]
    if style.nose:
        dx, dy, rows = style.nose
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != '.':
                    px[x + dx + i, y + dy + j] = OUTLINE


def shadow(F, lift):
    """The ground shadow: solid, narrower the higher the pet is."""
    half = max(6, 15 - lift * 3 // 4)
    for y, h in ((FOOT + 1, half), (FOOT + 2, half - 3)):
        for x in range(CX - h, CX + h):
            F.put(x, y, SHADOW, only_empty=True)
