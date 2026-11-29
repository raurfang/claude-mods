"""Shared tools for species drawn as key grids (see ART.md, "Key grids").

A key grid is text: one character per art pixel, '.' transparent, every other
character a colour from the grid's legend. A frame is a stack of grids placed at
integer offsets. Nothing here scales, rotates or blends a shape.
"""

W, H = 48, 32  # one frame, in art pixels
CX = 19  # body centre line: the boundary between x 18 and x 19
GROUND = 31  # the row under the feet

OUTLINE = '#2a1a2f'
CHEEK = (255, 95, 138)  # the blush colour; laid at 45 % over the skin it sits on


class Part:
    """A grid with the frame position of its top-left pixel at rest."""

    def __init__(self, x, y, text):
        rows = text.strip('\n').split('\n')
        self.x, self.y = x, y
        self.rows = rows
        self.w = max(len(r) for r in rows)
        self.h = len(rows)

    def pixels(self):
        for j, row in enumerate(self.rows):
            for i, ch in enumerate(row):
                if ch != '.':
                    yield self.x + i, self.y + j, ch


def part(x, y, text):
    return Part(x, y, text)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def blush(rgb):
    """The cheek colour over one skin colour: the old 45 % blend, now a fixed solid."""
    return tuple(round(c + (k - c) * 0.45) for c, k in zip(rgb, CHEEK))


class Frame:
    """One frame being put together, plus anchors the effects use. A pet's frame is
    48x32; a boss-fight monster's is 16x16 (keys/monsters.py)."""

    def __init__(self, w=W, h=H):
        self.w, self.h = w, h
        self.px = {}
        self.anchor = {}

    def stamp(self, p, legend, dx=0, dy=0, rows=None):
        """Lay part p at its rest position moved by (dx, dy). `rows` maps a frame row
        (after dy) to an extra sideways shift, for leaning. A 'k' in a face is the
        blush: the solid cheek colour for the skin under it.

        Where a lean moves two neighbouring rows by different amounts, a fill pixel
        at the step can end up with nothing above or below it; the step gets an
        outline pixel there, so the silhouette stays closed."""
        laid = {}
        for x, y, ch in p.pixels():
            fy = y + dy
            fx = x + dx + (rows(fy) if rows else 0)
            if not (0 <= fx < self.w and 0 <= fy < self.h):
                continue
            if ch == 'k':
                under = self.px.get((fx, fy))
                if under is None:
                    continue
                self.px[(fx, fy)] = blush(under)
            else:
                self.px[(fx, fy)] = hexrgb(legend[ch])
                laid[(fx, fy)] = ch
        if rows:
            for (fx, fy), ch in laid.items():
                if ch == 'O':
                    continue
                for ny in (fy - 1, fy + 1):
                    if rows(ny) != rows(fy) and 0 <= ny < self.h and (fx, ny) not in self.px:
                        self.px[(fx, ny)] = hexrgb(OUTLINE)

    def put(self, x, y, colour, only_empty=False):
        if 0 <= x < self.w and 0 <= y < self.h and not (only_empty and (x, y) in self.px):
            self.px[(x, y)] = hexrgb(colour) if isinstance(colour, str) else colour

    def image(self):
        from PIL import Image
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            im.putpixel((x, y), tuple(c) + (255,))
        return im


# The lantern's glow, the same warm light in every species: tagged pixels (gills,
# ridges, pits, warts) are mixed toward a gold, two solid steps. A colour already
# lighter than the gold is mixed toward a pale gold instead, so the glow tints it
# without dimming it.
GLOW = {1: ('#ffb84a', 0.6), 2: ('#ffd76a', 0.8)}
GLOW_PALE = '#fff4c0'


def lum(h):
    r, g, b = hexrgb(h)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def glow(h, level, strength=1.0):
    """Colour h lit by the lantern at `level` 1 or 2: a fixed solid colour.
    `strength` below 1 lights it less, for a texture whose pattern must survive."""
    target, t = GLOW[level]
    t *= strength
    if lum(h) > lum(target):
        target = GLOW_PALE
    a, b = hexrgb(h), hexrgb(target)
    return '#' + ''.join('%02x' % round(x + (y - x) * t) for x, y in zip(a, b))


def glow_legend(legend, chars, level, strength=1.0):
    """The legend with the characters in `chars` lit at `level` (0 is unlit)."""
    if not level:
        return legend
    return dict(legend, **{ch: glow(legend[ch], level, strength) for ch in chars})


SHADOW_WIDTH = {0: 16, 1: 14, 2: 14, 3: 12, 4: 10, 5: 8, 6: 8}


def shadow(F, lift, core='#4f4054'):
    """The ground shadow: a flat solid line, narrower the higher the pet is.

    No translucency, so one colour has to serve both pages. It sits between them in
    lightness (darker than #ece8e0, lighter than #1e1b22), so it reads on both. It
    is laid only where nothing else is, so it never covers the feet."""
    half = SHADOW_WIDTH.get(lift, 6) // 2
    for x in range(CX - half + 1, CX + half - 1):
        F.put(x, GROUND, core, only_empty=True)


def timeline(*steps):
    """Expand (hold, value) pairs into one value per frame."""
    out = []
    for hold, value in steps:
        out += [value] * hold
    return out


def check_frames(frames, palette):
    """Every pixel opaque (a Frame has no alpha) and in the palette."""
    allowed = {hexrgb(c) if isinstance(c, str) else tuple(c) for c in palette}
    for i, F in enumerate(frames):
        bad = sorted({c for c in F.px.values() if tuple(c) not in allowed})
        if bad:
            raise AssertionError(f'frame {i}: colours outside the palette: {bad[:4]}')
