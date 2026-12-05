#!/usr/bin/env python3
"""Spore Buddy sprite generator: the one entry point for the art.

Species with a file in art/keys/ (the fly agaric and the puffball so far) are
drawn from hand-fixed key grids, composed by whole-pixel offsets and holds. The
others are still drawn procedurally here, frame by frame, from shared geometry.
The output is deterministic; rerun it after any change:

    uv run --with pillow python plugins/spore-buddy/art/generate.py

Writes:
    art/sheets/<species>-<pose>.png         native 48x32 frames, side by side
    art/sheets/<species>-<pose>-hover.png   the pixels the hovered face repaints
    hooks/pet/art/sheets/<species>.generated.ts   the same sheets as SVG paths,
                                                  each with its hover layer
    art/sheets/monster-<kind>-<sheet>.png   the boss fight's 16x16 monsters
    hooks/fight/art/monsters.generated.ts   the same as SVG paths and as PNGs

and then checks the key-grid species (test_art.py): every pixel opaque and in the
palette, and every frame the same as the approved one in art/keys/approved.json.
After a deliberate change to the art, approve the new frames:

    uv run --with pillow python plugins/spore-buddy/art/generate.py --approve

See ART.md for the art direction this follows.
"""

import base64
import io
import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from keys import PORTED, hover_sheets  # noqa: E402  species drawn from key grids

W, H = 48, 32  # one frame, in art pixels
GROUND = 31  # boundary under the feet: the last row of the feet is 30
CX = 19.0  # body centre line, on a pixel boundary so even widths stay symmetric

SPECIES = ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button']
POSES = ['asleep', 'drowsy', 'hop', 'bounce', 'lantern', 'lantern-nap']


def hexc(h, a=1.0):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def ramp(*hs):
    return [hexc(h) for h in hs]


# ---------------------------------------------------------------- palette
# Ramps run highlight -> deep. Shadows lean toward plum, highlights toward
# butter yellow, so every species sits under the same warm lantern light.
OUTLINE = hexc('#2a1a2f')
EYE = hexc('#2a1a2f')
CATCH = hexc('#ffffff')
CHEEK = hexc('#ff5f8a', 0.45)
MOUTH = hexc('#5a2235')
TONGUE = hexc('#f0607a')
GROUND_SHADOW = hexc('#2a1a2f', 0.22)

STEM = ramp('#fffaf0', '#f6e7c8', '#e3c9a0', '#b9926f', '#7d5a55')
GOLD_STEM = ramp('#fff4c8', '#ffe39a', '#f4c766', '#cc8f3f', '#8a5530')
WHITE_STEM = ramp('#ffffff', '#f1efeb', '#d9d4cd', '#a9a29e', '#716a6c')

FLY_CAP = ramp('#ffa27e', '#f65c46', '#d6323c', '#9c2243', '#62183f')
FLY_GILL = ramp('#fff1da', '#f1d9b6', '#d9b88f', '#a98466')
SPOT = ramp('#fffdf5', '#f3e3cc', '#cdb59d')

CHAN = ramp('#ffe892', '#fdbf3e', '#ee9526', '#be601f', '#7d371c')

PUFF = ramp('#fffef9', '#f5eedf', '#e0d3bb', '#b6a48e', '#7e6c66')

MOREL_RIDGE = ramp('#f7dcab', '#e6ba7d', '#cc955b', '#96643a', '#5f3b2a')
MOREL_PIT = ramp('#a06e46', '#7d4d31', '#5c3425', '#3d2020')

BUTTON = ramp('#fbfaf7', '#e7e3dd', '#c7c1b9', '#968f8a', '#635d60')
BUTTON_GILL = ramp('#dcbcb1', '#bc978d', '#93726e', '#6b5155')

GLOW = ramp('#fffce0', '#ffe887', '#ffc94a')
HALO = (255, 214, 92)
SPORE = hexc('#f5b335')
BUBBLE = hexc('#a8dcff')
ZED = hexc('#9a8cff')
LANTERN_METAL = ramp('#9a7766', '#5e3e45', '#3a2433')
LANTERN_GLASS = hexc('#ffe48a')
LANTERN_GLASS_DIM = hexc('#d9a24e')
STICK = hexc('#6b4330')
FLAME = ramp('#fffbe0', '#ffc54d', '#ff8a3d')

LIGHT = (-0.5, -0.75, 0.45)
_n = math.sqrt(sum(c * c for c in LIGHT))
LIGHT = tuple(c / _n for c in LIGHT)


def lerp(a, b, t):
    return a + (b - a) * t


def lerpc(c1, c2, t):
    return tuple(lerp(c1[i], c2[i], t) for i in range(3)) + (lerp(c1[3], c2[3], t),)


def shade_index(d, n):
    """Light intensity d (-1..1) to a ramp index, 0 = highlight."""
    cuts = [0.93, 0.72, 0.42, 0.08]
    for i, c in enumerate(cuts):
        if d > c:
            return min(i, n - 1)
    return min(4, n - 1)


# ---------------------------------------------------------------- canvas
class Body:
    """The character's own pixels, before the outline: colour plus a tag."""

    def __init__(self):
        self.px = {}
        self.mouth = (0, 0)

    def paint(self, x, y, c, tag=None):
        self.px[(x, y)] = (c, tag)

    def blend(self, x, y, c):
        if (x, y) in self.px:
            old, tag = self.px[(x, y)]
            a = c[3]
            self.px[(x, y)] = (lerpc(old, c[:3] + (1.0,), a)[:3] + (1.0,), tag)

    def remove(self, x, y):
        self.px.pop((x, y), None)

    def has(self, x, y):
        return (x, y) in self.px

    def sheared(self, lean, pivot, span):
        if abs(lean) < 0.01:
            return self
        out = Body()
        out.mouth = self.mouth
        for (x, y), v in self.px.items():
            k = max(0.0, min(1.0, (pivot - y) / span))
            out.px[(x + round(lean * k), y)] = v
        return out


class Canvas:
    def __init__(self):
        self.px = [[(0.0, 0.0, 0.0, 0.0) for _ in range(W)] for _ in range(H)]

    def put(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.px[y][x] = (float(c[0]), float(c[1]), float(c[2]), float(c[3]))

    def blend(self, x, y, c):
        if not (0 <= x < W and 0 <= y < H):
            return
        r, g, b, a = self.px[y][x]
        sa = c[3]
        oa = sa + a * (1 - sa)
        if oa <= 0:
            return
        nr = (c[0] * sa + r * a * (1 - sa)) / oa
        ng = (c[1] * sa + g * a * (1 - sa)) / oa
        nb = (c[2] * sa + b * a * (1 - sa)) / oa
        self.px[y][x] = (nr, ng, nb, oa)

    def alpha(self, x, y):
        if 0 <= x < W and 0 <= y < H:
            return self.px[y][x][3]
        return 0.0

    def image(self):
        img = Image.new('RGBA', (W, H))
        img.putdata([
            (round(r), round(g), round(b), round(a * 255))
            for row in self.px for (r, g, b, a) in row
        ])
        return img


# ---------------------------------------------------------------- shapes
def dome(B, cx, cy, a, b, rmp, tag='cap'):
    """Upper half of an ellipse whose flat base is the boundary y = cy."""
    for y in range(math.floor(cy - b) - 1, math.ceil(cy)):
        for x in range(math.floor(cx - a) - 1, math.ceil(cx + a) + 1):
            px, py = x + 0.5, y + 0.5
            if py >= cy:
                continue
            nx, ny = (px - cx) / a, (py - cy) / b
            r2 = nx * nx + ny * ny
            if r2 > 1:
                continue
            nz = math.sqrt(1 - r2)
            d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            i = shade_index(d, len(rmp))
            if cy - py < 1.0:  # the rim row rolls under
                i = min(i + 1, len(rmp) - 1)
            B.paint(x, y, rmp[i], tag)


def ball(B, cx, cy, a, b, rmp, tag='body'):
    for y in range(math.floor(cy - b) - 1, math.ceil(cy + b) + 1):
        for x in range(math.floor(cx - a) - 1, math.ceil(cx + a) + 1):
            px, py = x + 0.5, y + 0.5
            nx, ny = (px - cx) / a, (py - cy) / b
            r2 = nx * nx + ny * ny
            if r2 > 1:
                continue
            nz = math.sqrt(1 - r2)
            d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            B.paint(x, y, rmp[shade_index(d, len(rmp))], tag)


def gills(B, cx, cy, a, rmp, rows=2):
    """The underside showing below the cap rim: radiating stripes."""
    for i in range(rows):
        y = int(cy) + i
        half = a - 1.2 - i * 2.4
        for x in range(math.floor(cx - half), math.ceil(cx + half)):
            px = x + 0.5
            if abs(px - cx) > half:
                continue
            edge = abs(px - cx) > half - 1.5
            stripe = (x + i) % 2 == 0
            c = rmp[2 if stripe else 1]
            if i == rows - 1 or edge:
                c = rmp[min(3, (2 if stripe else 1) + 1)]
            B.paint(x, y, c, 'gill')


def stem(B, cx, top, bottom, w, rmp, cast_rows=1):
    """A barrel stem with two stubby feet; lit from the left."""
    rows = bottom - top
    for y in range(top, bottom):
        t = (y - top) / max(1, rows - 1)
        half = w / 2 + 0.6 * math.sin(math.pi * min(t, 0.85))  # a little belly
        if y == bottom - 1:
            half -= 0.6  # rounded toes
        for x in range(math.floor(cx - half) - 1, math.ceil(cx + half) + 1):
            px = x + 0.5
            if abs(px - cx) > half:
                continue
            if y == bottom - 1 and abs(px - cx) < 0.9:
                continue  # the gap between the feet
            nx = (px - cx) / half
            i = 1
            if nx < -0.72:
                i = 0 if t < 0.7 else 1
            if nx > 0.45:
                i = 2
            if nx > 0.8:
                i = 3
            if y < top + cast_rows:
                i = min(i + 2, 4)
            elif y < top + cast_rows + 1:
                i = min(i + 1, 4)
            B.paint(x, y, rmp[i], 'stem')


def arms(B, cx, w, y, rmp, lift=0, lantern=False):
    """Two stubby nubs; with a lantern the right one reaches out. Returns the hand."""
    half = w / 2 + 0.6
    lx = math.floor(cx - half) - 2
    rx = math.ceil(cx + half)
    ly = y + lift
    for dx in range(2):
        B.paint(lx + dx, ly, rmp[1], 'arm')
        B.paint(lx + dx, ly + 1, rmp[2], 'arm')
    if not lantern:
        for dx in range(2):
            B.paint(rx + dx, y + lift, rmp[2], 'arm')
            B.paint(rx + dx, y + lift + 1, rmp[3], 'arm')
        return (rx + 1, y + lift)
    # the right arm reaches up and out to hold the lantern's stick
    for x, yy, i in ((rx, y + lift, 1), (rx + 1, y + lift, 1), (rx, y + lift + 1, 2),
                     (rx + 1, y + lift - 1, 1), (rx + 2, y + lift - 1, 2)):
        B.paint(x, yy, rmp[i], 'arm')
    return (rx + 2, y + lift - 1)


def face(B, cx, e0, eyes, mouth, look=0):
    """Shared face: 2x3 eyes four pixels apart, blush, a small mouth."""
    lx = int(cx) - 4 + look
    rx = int(cx) + 2 + look
    for ex in (lx, rx):
        if eyes in ('open', 'sparkle'):
            for dy in range(3):
                for dx in range(2):
                    B.paint(ex + dx, e0 + dy, EYE)
            B.paint(ex, e0, CATCH)
            if eyes == 'sparkle':
                B.paint(ex + 1, e0 + 2, hexc('#ffe08a'))
        elif eyes == 'half':
            for dy in (1, 2):
                for dx in range(2):
                    B.paint(ex + dx, e0 + dy, EYE)
            B.paint(ex, e0 + 1, CATCH)
            for dx in range(2):
                B.paint(ex + dx, e0, hexc('#5a3a4a'))
        elif eyes == 'blink':
            for dx in range(2):
                B.paint(ex + dx, e0 + 2, EYE)
        elif eyes == 'closed':
            for dx in range(2):
                B.paint(ex + dx, e0 + 2, EYE)
            outer = ex if ex == lx else ex + 1
            B.paint(outer, e0 + 1, EYE)
    # cheeks
    for x in (lx - 1, lx, rx + 1, rx + 2):
        B.blend(x, e0 + 3, CHEEK)
    m = e0 + 4
    mx = int(cx) - 1 + look
    B.mouth = (mx + 1, m)
    if mouth == 'smile':
        B.paint(mx - 1, m - 1, MOUTH)
        B.paint(mx, m, MOUTH)
        B.paint(mx + 1, m, MOUTH)
        B.paint(mx + 2, m - 1, MOUTH)
    elif mouth == 'open':
        B.paint(mx, m - 1, MOUTH)
        B.paint(mx + 1, m - 1, MOUTH)
        B.paint(mx, m, TONGUE)
        B.paint(mx + 1, m, TONGUE)
    elif mouth == 'o':
        B.paint(mx, m, MOUTH)
        B.paint(mx + 1, m, MOUTH)
    elif mouth == 'sleep':
        B.paint(mx, m, hexc('#8a4a5a'))


# ---------------------------------------------------------------- species
# Each draws its body for one frame's params and returns anchors the effects
# use: cap top, the hand, the spore pore, the glow tags.


def stem_geometry(p, hs=12, w=10):
    bottom = GROUND + p['dy']
    sh = round(hs * (1 - 0.55 * p['ky']))
    top = bottom - sh
    sw = w * (1 + p['kx'])
    return bottom, top, sw


def capped(B, p, cap_a, cap_b, cap_rmp, gill_rmp, stem_rmp, texture=None, hs=12):
    bottom, top, sw = stem_geometry(p, hs=hs)
    cy = top + 1 + p['capDy']
    a = cap_a * (1 + 0.6 * p['kx'])
    b = cap_b * (1 - 0.6 * p['ky'])
    gills(B, CX, cy, a, gill_rmp)
    stem(B, CX, top, bottom, sw, stem_rmp, cast_rows=cy + 2 - top)
    e0 = cy + 3
    hand = arms(B, CX, sw, e0 + 3, stem_rmp, lift=p['arms'], lantern=p['lantern'])
    face(B, CX, e0, p['eyes'], p['mouth'], p.get('look', 0))
    dome(B, CX, cy, a, b, cap_rmp)
    if texture:
        texture(B, CX, cy, a, b)
    return {'capTop': round(cy - b), 'cy': cy, 'hand': hand, 'bottom': bottom,
            'pore': (CX, round(cy - b))}


def fly_spots(B, cx, cy, a, b):
    spots = [(-0.52, -0.55, 1.7), (0.08, -0.84, 1.25), (0.56, -0.48, 1.5),
             (-0.02, -0.34, 1.0), (-0.86, -0.18, 0.9), (0.88, -0.16, 0.85),
             (0.34, -0.2, 0.7)]
    for u, v, r in spots:
        sx, sy = cx + u * a, cy + v * b
        for y in range(math.floor(sy - r) - 1, math.ceil(sy + r) + 1):
            for x in range(math.floor(sx - r) - 1, math.ceil(sx + r) + 1):
                d = math.hypot(x + 0.5 - sx, y + 0.5 - sy)
                if d > r or not B.has(x, y):
                    continue
                if B.px[(x, y)][1] != 'cap':
                    continue
                lower_right = (x + 0.5 - sx) + (y + 0.5 - sy) > r * 0.55
                c = SPOT[2] if lower_right else (SPOT[0] if d < r * 0.5 and u < 0.3 else SPOT[1])
                B.paint(x, y, c, 'spot')


def draw_fly(B, p):
    return capped(B, p, 12.5, 10.5, FLY_CAP, FLY_GILL, STEM, fly_spots)


def draw_button(B, p):
    def sheen(B, cx, cy, a, b):
        # a soft dent on top, and a few fibres at the rim
        for x in range(math.floor(cx - a * 0.5), math.ceil(cx + a * 0.6)):
            y = math.floor(cy - b * 0.18)
            if B.has(x, y) and (x % 3 == 0):
                B.paint(x, y, BUTTON[3], 'cap')
    return capped(B, p, 10.0, 8.5, BUTTON, BUTTON_GILL, WHITE_STEM, sheen)


def draw_chanterelle(B, p):
    bottom, top, sw = stem_geometry(p, hs=11)
    cy = top + 1 + p['capDy']
    hc = 9.5 * (1 - 0.6 * p['ky'])
    wt = 12.0 * (1 + 0.6 * p['kx'])
    wb = sw / 2 + 0.8
    cap_top = cy - hc
    stem(B, CX, top, bottom, sw, GOLD_STEM, cast_rows=2)
    e0 = cy + 3
    hand = arms(B, CX, sw, e0 + 3, GOLD_STEM, lift=p['arms'], lantern=p['lantern'])
    face(B, CX, e0, p['eyes'], p['mouth'], p.get('look', 0))
    # the funnel: wide wavy rim on top narrowing into the stem
    for y in range(math.floor(cap_top) - 2, int(cy) + 2):
        py = y + 0.5
        s = (cy + 1.5 - py) / (hc + 1.5)
        if s < 0 or s > 1.05:
            continue
        hw = wb + (wt - wb) * (min(s, 1.0) ** 1.7)
        for x in range(math.floor(CX - wt) - 2, math.ceil(CX + wt) + 2):
            px = x + 0.5
            nx = (px - CX) / max(hw, 0.1)
            wave = 0.9 * math.sin((px - CX) * 0.95 + 0.6)
            rim_y = cap_top + 2.0 + wave * 0.5
            # top face: an ellipse seen from slightly above, with a wavy edge
            ex = (px - CX) / (wt + wave * 0.4)
            ey = (py - rim_y) / 3.0
            in_top = ex * ex + ey * ey <= 1.0
            in_side = abs(nx) <= 1.0 and py >= rim_y
            if not (in_top or in_side):
                continue
            if in_top and py < rim_y + 2.0:
                # the hollow at the back, the lit lip in front
                inner = (ex * ex) / 0.5 + ((py - rim_y + 0.6) / 1.6) ** 2 <= 1.0
                if inner:
                    c = CHAN[3] if ex > 0.1 else CHAN[2]
                elif ey > 0.15:
                    c = CHAN[0] if ex < 0.35 else CHAN[1]
                else:
                    c = CHAN[1] if ex < 0.2 else CHAN[2]
                B.paint(x, y, c, 'cap')
                continue
            # the outside of the funnel: lit left, false gills running down
            i = 1 if nx < -0.35 else (2 if nx < 0.45 else 3)
            if py > cy - 1.0:
                i = min(i + 1, 4)
            ridge = (((nx + 1) * 4.0) % 1.0) < 0.24 and abs(nx) < 0.86
            if ridge:
                B.paint(x, y, CHAN[min(i + 1, 4)], 'ridge')
            else:
                B.paint(x, y, CHAN[i], 'cap')
    return {'capTop': round(cap_top), 'cy': cy, 'hand': hand, 'bottom': bottom,
            'pore': (CX, round(cap_top + 1))}


def draw_morel(B, p):
    bottom, top, sw = stem_geometry(p, hs=11, w=10)
    cy = top + 2 + p['capDy']
    a = 8.6 * (1 + 0.6 * p['kx'])
    b = 12.5 * (1 - 0.6 * p['ky'])
    stem(B, CX, top, bottom, sw, STEM, cast_rows=cy + 3 - top)
    e0 = cy + 4
    hand = arms(B, CX, sw, e0 + 3, STEM, lift=p['arms'], lantern=p['lantern'])
    face(B, CX, e0, p['eyes'], p['mouth'], p.get('look', 0))
    # an egg-shaped cap: tall top half, a short rounded underside
    sx, sy = 3.7 * (1 + 0.6 * p['kx']), 3.4 * (1 - 0.6 * p['ky'])
    for y in range(math.floor(cy - b) - 1, int(cy) + 3):
        for x in range(math.floor(CX - a) - 1, math.ceil(CX + a) + 1):
            px, py = x + 0.5, y + 0.5
            bb = b if py < cy else 2.2
            nx, ny = (px - CX) / a, (py - cy) / bb
            # taper toward the top
            taper = 1.0 - 0.32 * max(0.0, -ny)
            nx /= taper
            r2 = nx * nx + ny * ny
            if r2 > 1:
                continue
            nz = math.sqrt(max(0.0, 1 - r2))
            d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            # honeycomb: distance to the two nearest cells of a staggered lattice
            gx, gy = (px - CX) / sx, (py - cy) / sy
            best = []
            for j in range(math.floor(gy) - 1, math.floor(gy) + 3):
                off = 0.5 if j % 2 else 0.0
                for k in range(math.floor(gx - off) - 1, math.floor(gx - off) + 3):
                    ccx, ccy = k + off + 0.5, j + 0.5
                    best.append(math.hypot((gx - ccx) * sx, (gy - ccy) * sy))
            best.sort()
            ridge = best[1] - best[0] < 1.05
            i = shade_index(d, 5)
            if py >= cy:
                i = min(i + 1, 4)
            if ridge:
                B.paint(x, y, MOREL_RIDGE[i], 'cap')
            else:
                B.paint(x, y, MOREL_PIT[min(i, 3)], 'pit')
    return {'capTop': round(cy - b), 'cy': cy, 'hand': hand, 'bottom': bottom,
            'pore': (CX, round(cy - b))}


def draw_puffball(B, p):
    bottom = GROUND + p['dy']
    a = 10.5 * (1 + p['kx'])
    b = 9.0 * (1 - 0.8 * p['ky'])
    cy = bottom - b
    ball(B, CX, cy, a, b, PUFF)
    # the wrinkled foot it sits on
    for y in range(bottom - 2, bottom):
        half = a * (0.55 if y == bottom - 1 else 0.75)
        for x in range(math.floor(CX - half), math.ceil(CX + half)):
            if B.has(x, y):
                c = PUFF[3] if (x + y) % 3 else PUFF[4]
                if y == bottom - 1 and abs(x + 0.5 - CX) < 0.9:
                    B.remove(x, y)
                    continue
                B.paint(x, y, c, 'body')
    # warts on the upper half, each with a shadow beneath
    for j, wy in enumerate(range(math.floor(cy - b) + 2, math.floor(cy - b * 0.15), 3)):
        off = 1 if j % 2 else 0
        for wx in range(math.floor(CX - a) + 2 + off, math.ceil(CX + a) - 1, 3):
            nx, ny = (wx + 0.5 - CX) / a, (wy + 0.5 - cy) / b
            if nx * nx + ny * ny > 0.72:
                continue
            if B.has(wx, wy):
                B.paint(wx, wy, PUFF[0], 'wart')
            if B.has(wx, wy + 1):
                B.paint(wx, wy + 1, PUFF[2] if nx < 0.3 else PUFF[3], 'wart')
    # the pore on top that the spores puff out of
    top = math.floor(cy - b)
    pore_x = int(CX) - 1
    B.paint(pore_x, top + 1, PUFF[4], 'pore')
    B.paint(pore_x + 1, top + 1, PUFF[4], 'pore')
    B.paint(pore_x, top + 2, PUFF[3], 'pore')
    B.paint(pore_x + 1, top + 2, PUFF[3], 'pore')
    e0 = round(cy) - 1
    hand = arms(B, CX, a * 2 - 4, e0 + 3, PUFF, lift=p['arms'], lantern=p['lantern'])
    face(B, CX, e0, p['eyes'], p['mouth'], p.get('look', 0))
    return {'capTop': top, 'cy': cy, 'hand': hand, 'bottom': bottom,
            'pore': (CX, top)}


DRAW = {
    'fly-agaric': draw_fly,
    'chanterelle': draw_chanterelle,
    'puffball': draw_puffball,
    'morel': draw_morel,
    'button': draw_button,
}
GLOW_MIX = {'fly-agaric': 1.0, 'button': 1.0, 'chanterelle': 0.8, 'morel': 0.75, 'puffball': 0.7}
GLOW_HOT = {'morel': hexc('#ffad42'), 'puffball': hexc('#ffc94a')}
GLOW_TAGS = {
    'fly-agaric': {'gill'},
    'button': {'gill'},
    'chanterelle': {'ridge'},
    'morel': {'pit'},
    'puffball': {'wart', 'pore'},
}


# ---------------------------------------------------------------- effects
def frac(x):
    return x - math.floor(x)


def rnd(i, salt):
    """A fixed pseudo-random number in 0..1 for particle i."""
    return frac(math.sin(i * 12.9898 + salt * 78.233) * 43758.5453)


Z_GLYPHS = {
    3: ['###', '.#.', '###'],
    4: ['####', '..#.', '.#..', '####'],
    5: ['#####', '...#.', '..#..', '.#...', '#####'],
}


def draw_z(C, x, y, size, alpha):
    g = Z_GLYPHS[size]
    for j, row in enumerate(g):
        for i, ch in enumerate(row):
            if ch == '#':
                C.blend(x + i, y + j, ZED[:3] + (alpha,))


def zzz(C, t, anchor, count=2, speed=1.0, start=0.0):
    for k in range(count):
        ph = frac(t * speed + k / count)
        if ph < start:
            continue
        ph = (ph - start) / (1 - start)
        x = round(CX + anchor['leanX'] + 8 + ph * 12 + math.sin(ph * 6.28) * 1.2)
        y = round(anchor['capTop'] - 1 - ph * 11)
        size = 3 if ph < 0.33 else (4 if ph < 0.66 else 5)
        alpha = 1.0 if ph < 0.7 else max(0.0, 1 - (ph - 0.7) / 0.3)
        draw_z(C, x, y, size, alpha * 0.95)


def sleep_bubble(C, t, anchor):
    """A bubble that swells with each breath out and pops at the top."""
    f = t * 32
    mx, my = anchor['mouth']
    if f < 22:
        r = 0.6 + 2.4 * (f / 22)
        cx, cy = mx + 2.5 + r * 0.7, my - 0.5 - r * 0.4
        for y in range(math.floor(cy - r) - 1, math.ceil(cy + r) + 1):
            for x in range(math.floor(cx - r) - 1, math.ceil(cx + r) + 1):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r:
                    rim = d > r - 1.0
                    C.blend(x, y, BUBBLE[:3] + ((0.85 if rim else 0.25),))
        C.blend(round(cx - r * 0.45 - 0.5), round(cy - r * 0.45 - 0.5), CATCH[:3] + (0.9,))
    elif f < 24:
        cx, cy = mx + 5, my - 2
        for dx, dy in ((-2, -1), (2, -1), (-1, 1), (2, 1), (0, -2)):
            C.blend(cx + dx * (1 + (f >= 23)), cy + dy, BUBBLE[:3] + (0.8,))


def halo(C, x, y, radius, strength):
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            d = math.hypot(dx, dy)
            if d == 0 or d > radius + 0.3:
                continue
            a = strength * (1 - d / (radius + 1))
            if C.alpha(x + dx, y + dy) < 0.98:
                C.blend(x + dx, y + dy, HALO + (a,))


def spores(C, t, anchor, n, speed, glowing, spread=1.0):
    top = anchor['capTop']
    for i in range(n):
        ph = frac(t * speed + rnd(i, 1))
        x0 = CX + anchor['leanX'] + (rnd(i, 2) - 0.5) * 18 * spread
        x = round(x0 + ph * 5 * (rnd(i, 3) + 0.3) + math.sin(ph * 9 + i) * 1.3)
        y = round(top + 1 - ph * (top + 4))
        a = min(1.0, ph * 5) * (1 - max(0.0, ph - 0.65) / 0.35)
        if glowing:
            halo(C, x, y, 1, 0.35 * a)
            C.blend(x, y, hexc('#ffc23d')[:3] + (a,))
            C.blend(x, y - 1, GLOW[0][:3] + (a * 0.6,))
        else:
            C.blend(x, y, SPORE[:3] + (a * 0.95,))


def puffs(C, frames_since, anchor):
    """A puff of spore dust from the pore, right after a landing."""
    if frames_since is None or frames_since > 6:
        return
    px, py = anchor['pore']
    life = frames_since / 6
    for k, (dx, rise) in enumerate([(-3, 4), (0, 6), (3, 4), (-1, 8), (2, 7)]):
        r = 0.8 + life * 2.0
        cx = px + dx * (0.4 + life)
        cy = py - 1 - rise * life
        a = 0.75 * (1 - life)
        for y in range(math.floor(cy - r), math.ceil(cy + r) + 1):
            for x in range(math.floor(cx - r), math.ceil(cx + r) + 1):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r:
                    # a light puff with a faint plum rim: the fill reads on a
                    # dark page, the rim on a light one
                    if d > r - 0.9:
                        C.blend(x, y, OUTLINE[:3] + (0.3 * a,))
                    else:
                        C.blend(x, y, PUFF[0][:3] + (min(1.0, a * 1.2),))


LANTERN = [
    '.MMM.',
    'MgggM',
    'MgFgM',
    'MgfgM',
    'MgggM',
    '.MMM.',
]


def lantern(C, hand, t, swing):
    """A stick over the shoulder with a lantern swinging from its tip."""
    hx, hy = hand
    tip = (hx + 7, hy - 7)
    for i in range(1, 8):
        C.put(hx + i, hy - i, STICK)
    C.put(tip[0] + 1, tip[1], STICK)  # a little hook
    ox = tip[0] - 1 + swing  # lantern's left column
    oy = tip[1] + 2  # lantern's top row
    flick = [0, 1, 0, 2, 1, 0, 1, 2][int(t * 32) % 8]
    C.put(tip[0] + 1 + (1 if swing > 0 else 0), tip[1] + 1, LANTERN_METAL[2])  # the cord
    gx, gy = ox + 2, oy + 3
    halo(C, gx, gy, 6, 0.30 + 0.08 * (flick == 0))
    # a pool of light on the ground beneath it
    for x in range(gx - 6, gx + 7):
        a = 0.22 * (1 - abs(x - gx) / 7)
        C.blend(x, GROUND, HALO + (a,))
    lantern_body(C, ox, oy, LANTERN_GLASS, FLAME[flick], FLAME[2] if flick == 2 else FLAME[1])


def lantern_body(C, ox, oy, glass, flame_top, flame_base):
    """The 5x6 lantern with its top-left corner at (ox, oy), outlined."""
    for j, row in enumerate(LANTERN):
        for i, ch in enumerate(row):
            x, y = ox + i, oy + j
            if ch == 'M':
                C.put(x, y, LANTERN_METAL[0] if (i == 0 or j == 0) else LANTERN_METAL[1])
            elif ch == 'g':
                C.put(x, y, glass)
            elif ch == 'F':
                C.put(x, y, flame_top)
            elif ch == 'f':
                C.put(x, y, flame_base)
    for j, row in enumerate(LANTERN):
        for i, ch in enumerate(row):
            if ch == '.':
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ii, jj = i + dx, j + dy
                inside = 0 <= jj < len(LANTERN) and 0 <= ii < 5 and LANTERN[jj][ii] != '.'
                if not inside and C.alpha(ox + ii, oy + jj) < 0.6:
                    C.put(ox + ii, oy + jj, OUTLINE)


def resting_lantern(C, t):
    """After a lantern turn the pet naps with its lantern set down beside it, turned low."""
    ox, oy = round(CX) + 14, GROUND - len(LANTERN)
    glow = 0.5 + 0.5 * math.sin(2 * math.pi * t)  # one slow breath of light per loop
    gx, gy = ox + 2, oy + 3
    halo(C, gx, gy, 3, 0.10 + 0.06 * glow)
    for x in range(gx - 3, gx + 4):
        C.blend(x, GROUND, HALO + (0.12 * (1 - abs(x - gx) / 4),))
    lantern_body(C, ox, oy, LANTERN_GLASS_DIM, FLAME[2] if glow > 0.5 else LANTERN_GLASS_DIM, FLAME[2])


# ---------------------------------------------------------------- poses
def P(**kw):
    p = dict(dy=0, kx=0.0, ky=0.0, capDy=0, arms=0, lean=0.0, eyes='open',
             mouth='smile', lantern=False, look=0, glow=0.0)
    p.update(kw)
    return p


def hop_frames(peak):
    """One hop: rest, crouch, launch, rise, peak, fall, land, recover."""
    return [
        P(),
        P(kx=0.18, ky=0.14, capDy=1, arms=1),
        P(dy=-round(peak * 0.35), kx=-0.12, ky=-0.12, capDy=1, arms=-1, mouth='open'),
        P(dy=-round(peak * 0.8), kx=-0.06, ky=-0.06, arms=-2, mouth='open'),
        P(dy=-peak, capDy=-1, arms=-2, mouth='open'),
        P(dy=-round(peak * 0.6), kx=-0.05, ky=-0.05, capDy=-1, arms=-1, mouth='open'),
        P(kx=0.24, ky=0.16, capDy=1, arms=1),
        P(kx=-0.05, ky=-0.05),
    ]


def pose_frames(pose):
    """Frames, frames per second, and the indexes where a hop lands."""
    if pose in ('asleep', 'lantern-nap'):
        n = 32
        out = []
        for f in range(n):
            s = math.sin(2 * math.pi * f / n)
            out.append(P(kx=-0.05 * s, ky=0.07 * s, capDy=1 if s > 0.5 else 0, arms=1,
                         lean=1.0, eyes='closed', mouth='sleep'))
        return out, 8, []
    if pose == 'drowsy':
        n = 32
        out = []
        for f in range(n):
            s = math.sin(2 * math.pi * f / n)
            eyes, cap = 'half', 0
            if 21 <= f <= 24:
                eyes, cap = 'closed', 1  # nodding off...
            elif f == 25:
                eyes, cap = 'open', -1  # ...and jolting awake
            out.append(P(lean=2.6 * s, ky=0.04 * s, capDy=cap, eyes=eyes,
                         mouth='o' if eyes == 'closed' else 'flat'))
        return out, 8, []
    if pose == 'hop':
        cycle = hop_frames(4)
        out = (cycle + [P(look=-1), P(look=-1)] + cycle
               + [P(look=1), P(eyes='blink'), P(look=1), P()])
        return out, 12, [6, 16]  # 22 frames
    if pose == 'bounce':
        cycle = hop_frames(6)[1:]  # no rest: straight into the next crouch
        out = cycle * 3
        for p in out:
            if p['eyes'] == 'open':
                p['eyes'] = 'sparkle' if p['dy'] < 0 else 'open'
        return out, 16, [5, 12, 19]
    if pose == 'lantern':
        n = 32
        out = []
        for f in range(n):
            ph = 2 * math.pi * f / n
            dy = -2 + round(1.6 * math.sin(2 * ph))
            v = math.cos(2 * ph)
            out.append(P(dy=dy, kx=-0.04 * v, ky=-0.04 * v, capDy=1 if v > 0.6 else 0,
                         lantern=True, eyes='blink' if f in (20, 21) else 'sparkle', mouth='smile',
                         glow=0.7 + 0.3 * math.sin(ph * 2)))
        return out, 16, []
    raise ValueError(pose)


# ---------------------------------------------------------------- render
def outline(C, body):
    for (x, y) in body.px:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if (nx, ny) not in body.px:
                C.put(nx, ny, OUTLINE)


def render_frame(species, pose, p, f, n, landings):
    t = f / n
    C = Canvas()
    B = Body()
    anchor = DRAW[species](B, p)

    # glow: gills, ridges, pits or warts light up from inside
    glow_px = []
    if p['glow'] > 0:
        tags = GLOW_TAGS[species]
        for (x, y), (c, tag) in list(B.px.items()):
            if tag in tags:
                g = p['glow']
                mix = GLOW_MIX[species]
                hot = GLOW_HOT.get(species) or (GLOW[1] if g < 0.85 else GLOW[0])
                col = lerpc(c, hot, mix * (0.55 + 0.45 * g))
                B.px[(x, y)] = (col[:3] + (1.0,), tag)
                glow_px.append((x, y))

    anchor['mouth'] = B.mouth
    pivot = anchor['bottom'] - 2
    body = B.sheared(p['lean'], pivot, 16)
    shift = lambda y: lean_shift(p['lean'], pivot, y)
    # effects follow the sway: the cap, the mouth, the pore and the hand lean with it
    anchor['leanX'] = shift(anchor['capTop'])
    mx, my = anchor['mouth']
    anchor['mouth'] = (mx + shift(my), my)
    px, py = anchor['pore']
    anchor['pore'] = (px + shift(py), py)
    hx, hy = anchor['hand']
    anchor['hand'] = (hx + shift(hy), hy)

    # ground shadow, smaller the higher it jumps
    lift = GROUND - anchor['bottom']
    half = 8.5 - 0.45 * lift
    for x in range(math.floor(CX - half), math.ceil(CX + half)):
        edge = abs(x + 0.5 - CX) > half - 1.2
        C.blend(x, GROUND, GROUND_SHADOW[:3] + (GROUND_SHADOW[3] * (0.5 if edge else 1.0),))

    for (x, y), (c, _tag) in body.px.items():
        C.put(x, y, c)
    outline(C, body)

    if glow_px:
        for (x, y) in glow_px[::2]:
            halo(C, x + shift(y), y, 2, 0.10 * p['glow'])

    # effects
    if pose in ('asleep', 'lantern-nap'):
        zzz(C, t, anchor, count=2, speed=1.0)
        sleep_bubble(C, t, anchor)
    if pose == 'lantern-nap':
        resting_lantern(C, t)
    if pose == 'drowsy':
        zzz(C, t, anchor, count=1, speed=1.0, start=0.55)
    if pose == 'bounce':
        spores(C, t, anchor, 7, 1.0, glowing=False)
    if pose == 'lantern':
        spores(C, t, anchor, 14, 1.0, glowing=True, spread=0.8)
        swing = round(math.sin(2 * math.pi * t * 2 + 1.2))
        lantern(C, anchor['hand'], t, swing)
    if species == 'puffball' and landings:
        since = min(((f - l) % n) for l in landings)
        puffs(C, since, anchor)
    if species == 'puffball' and pose == 'lantern':
        puffs(C, f % 8, anchor)
    return C.image()


def strip(frames):
    """Key-grid frames side by side, as one sheet (48x32 pet frames, 16x16 monster
    frames: the frames' own size)."""
    w, h = frames[0].w, frames[0].h
    sheet = Image.new('RGBA', (w * len(frames), h))
    for f, F in enumerate(frames):
        sheet.paste(F.image(), (f * w, 0))
    return sheet


def render_sheet(species, pose):
    if species in PORTED:
        frames, fps = PORTED[species].sheets()[pose]
        return strip(frames), len(frames), fps
    frames, fps, landings = pose_frames(pose)
    n = len(frames)
    sheet = Image.new('RGBA', (W * n, H))
    for f, p in enumerate(frames):
        sheet.paste(render_frame(species, pose, p, f, n, landings), (f * W, 0))
    return sheet, n, fps


def lean_shift(lean, pivot, y):
    """How far a sway moves row y sideways: nothing at the feet, all of it 16 rows up."""
    return round(lean * max(0.0, min(1.0, (pivot - y) / 16)))


def pore_of(p):
    """Where the puffball's pore is in a frame with pose parameters p, sway included."""
    anchor = DRAW['puffball'](Body(), p)
    px, py = anchor['pore']
    return (px + lean_shift(p['lean'], anchor['bottom'] - 2, py), py)


# The tool-call puff is drawn from the pore of a puffball standing at rest.
PUFF_ORIGIN = pore_of(P())


def render_tool_call_puff():
    if 'puffball' in PORTED:
        frames, fps = PORTED['puffball'].tool_call()
        return strip(frames), len(frames), fps
    return render_tool_call_puff_procedural()


def render_tool_call_puff_procedural():
    """Haiku's puffball puffs on every tool call: the cloud alone, played once.

    It plays in its own Svg over the pet while the pet's loop keeps running, so
    it is drawn once, from PUFF_ORIGIN, and moved to the pore of whichever frame
    the loop is on (pore_offsets). Frames 0-6 are the puff, frame 7 is empty, so
    the animation stops on it (fill="freeze").
    """
    n = 8
    sheet = Image.new('RGBA', (W * n, H))
    for f in range(n):
        C = Canvas()
        if f < 7:
            puffs(C, f, {'pore': PUFF_ORIGIN})
        sheet.paste(C.image(), (f * W, 0))
    return sheet, n, 12


def pore_offsets(pose):
    """Per frame of a pose's loop, the pore's offset from PUFF_ORIGIN in art pixels."""
    if 'puffball' in PORTED:
        return PORTED['puffball'].pores(pose)
    frames, _fps, _landings = pose_frames(pose)
    ox, oy = PUFF_ORIGIN
    return [(round(x - ox), round(y - oy)) for (x, y) in map(pore_of, frames)]


def hover_strip(species, pose):
    """The pixels the hovered face repaints (ART.md, "Hover"), frames side by side:
    only where a hovered frame differs from the plain one, everything else empty.
    The desktop lays them over the plain sheet while the pointer is over the pet;
    test_art.py checks that a hovered frame never empties or fills a pixel, since an
    overlay can only repaint."""
    plain, _fps = PORTED[species].sheets()[pose]
    return overlay(plain, hover_sheets(PORTED[species])[pose])


def overlay(plain, hovered):
    """Frames side by side, holding only the pixels where `hovered` differs from
    `plain`: what a hover layer draws over the plain sheet."""
    w, h = plain[0].w, plain[0].h
    out = Image.new('RGBA', (w * len(plain), h))
    for f, (A, B) in enumerate(zip(plain, hovered)):
        for (x, y), c in B.px.items():
            if A.px.get((x, y)) != c:
                out.putpixel((f * w + x, y), tuple(c[:3]) + (255,))
    return out


def colour_key(c):
    """A pixel's paint: exact for opaque pixels; glow and dust (translucent) merged
    to 4 bits a channel and 16 alpha steps, which keeps the lantern sheets under the
    desktop Svg's 131,072-character cap."""
    r, g, b, a = c
    if a == 255:
        return f'#{r:02x}{g:02x}{b:02x}', 255
    q = lambda v: min(15, round(v / 17))
    return f'#{q(r):x}{q(g):x}{q(b):x}', max(1, min(15, round(a / 17))) * 17


def svg_paths(sheet):
    """The sheet as SVG markup in art pixels: one stroked path per paint, a horizontal
    1-pixel line per run of same-paint pixels. The pet draws with isInteractive, and the
    desktop's interactive mode scrubs <image> out and its frame allows no images, so the
    pixels have to be vector."""
    px = sheet.load()
    runs = {}
    for y in range(sheet.height):
        x = 0
        while x < sheet.width:
            c = px[x, y]
            if c[3] == 0:
                x += 1
                continue
            key = colour_key(c)
            start = x
            while x < sheet.width and px[x, y][3] and colour_key(px[x, y]) == key:
                x += 1
            runs.setdefault(key, []).append((start, y, x - start))
    out = []
    for (hexc, alpha), rs in sorted(runs.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        d, cx, cy = [], None, None
        for sx, sy, n in rs:
            if cx is None:
                d.append(f'M{sx} {sy}.5h{n}' if sy else f'M{sx} .5h{n}')
            else:
                d.append(f'm{sx - cx} {sy - cy}h{n}')
            cx, cy = sx + n, sy
        path = ''.join(d).replace(' -', '-')
        opacity = '' if alpha == 255 else ' stroke-opacity="' + f'{alpha / 255:.2f}'.lstrip('0') + '"'
        out.append(f'<path stroke="{hexc}"{opacity} d="{path}"/>')
    return ''.join(out)


SVG_LIMIT = 131_072  # the desktop caps Svg.source at this many characters

HEADER = [
    '// Generated by art/generate.py: do not edit by hand, rerun the script.',
    '// Each sheet is one animation, frames side by side, drawn as SVG paths in',
    "// art pixels: the desktop's Svg frame shows no embedded images.",
    '',
]


MONSTER_ZOOMS = (2, 3, 4)  # small, medium, boss: CSS pixels per art pixel


def png_base64(sheet, scale):
    """The sheet scaled by nearest neighbour to `scale` image pixels per art pixel,
    as a base64 PNG."""
    big = sheet.resize((sheet.width * scale, sheet.height * scale), Image.NEAREST)
    buf = io.BytesIO()
    big.save(buf, format='PNG', optimize=True)
    return base64.b64encode(buf.getvalue()).decode('ascii')


def render_monsters(sheets_dir):
    """The boss fight's monsters (keys/monsters.py, ART.md "Monsters").

    Writes art/sheets/monster-<kind>-<sheet>.png and
    hooks/fight/art/monsters.generated.ts. Each sheet is there twice: as SVG paths
    (the vector variant, with the hovered face as a `hover` layer on `idle`) and as
    PNGs for the png variant, one per zoom, each pre-scaled to zoom x 2 image pixels
    per art pixel (device pixels on a Retina screen), so the browser never has to
    upscale it."""
    from keys import monsters

    out_dir = os.path.join(MOD, 'hooks', 'fight', 'art')
    os.makedirs(out_dir, exist_ok=True)
    lines = [
        '// Generated by art/generate.py: do not edit by hand, rerun the script.',
        '// The boss fight\'s monsters: each sheet is one animation, 16x16 frames side by',
        '// side, as SVG paths in art pixels (`svg`, and on `idle` the hovered face as',
        '// `hover`) and as base64 PNGs pre-scaled to zoom x 2 image pixels per art pixel',
        '// (`png[zoom]`). See art/ART.md, "Monsters".',
        '',
        "import type { Kind, MonsterSheet, MonsterSheetData } from '../types'",
        '',
        'export const MONSTER_SHEETS: Record<Kind, Record<MonsterSheet, MonsterSheetData>> = {',
    ]
    for kind in monsters.KINDS:
        lines.append(f'  {kind}: {{')
        for name, (frames, fps) in monsters.sheets(kind).items():
            sheet = strip(frames)
            sheet.save(os.path.join(sheets_dir, f'monster-{kind}-{name}.png'), optimize=True)
            svg = svg_paths(sheet)
            hover = svg_paths(overlay(frames, monsters.hover(kind))) if name == 'idle' else ''
            assert len(svg) + len(hover) < SVG_LIMIT, f'monster {kind} {name}: svg over the Svg cap'
            pngs = {z: png_base64(sheet, z * 2) for z in MONSTER_ZOOMS}
            for z, b64 in pngs.items():
                image = f'<image href="data:image/png;base64,{b64}"/>'
                assert len(image) < SVG_LIMIT, f'monster {kind} {name} png {z}: {len(image)} chars, over the Svg cap'
            fields = [f'frames: {len(frames)}', f'fps: {fps}', f"svg: '{svg}'"]
            if hover:
                fields.append(f"hover: '{hover}'")
            fields.append('png: { ' + ', '.join(f"{z}: '{b64}'" for z, b64 in pngs.items()) + ' }')
            lines.append(f"    '{name}': {{ " + ', '.join(fields) + ' },')
            print(f'monster {kind:6} {name:10} {len(frames):2} frames @ {fps} fps  {len(svg):5} chars svg, '
                  f'{len(hover):4} hover, png ' + '/'.join(str(len(b)) for b in pngs.values()))
        lines.append('  },')
    lines += ['}', '']
    with open(os.path.join(out_dir, 'monsters.generated.ts'), 'w') as fh:
        fh.write('\n'.join(lines))
    print('wrote', os.path.relpath(out_dir, MOD))


def render_hearts(sheets_dir, out_dir):
    """The hearts on a pet (keys/effects.py, ART.md "Hearts"): one sheet for every
    species, played once in its own Svg over the pet. Writes art/sheets/hearts.png and
    hooks/pet/art/sheets/hearts.generated.ts."""
    from keys import effects

    frames, fps = effects.hearts()
    sheet = strip(frames)
    sheet.save(os.path.join(sheets_dir, 'hearts.png'), optimize=True)
    svg = svg_paths(sheet)
    assert len(svg) < SVG_LIMIT, f'hearts: {len(svg)} chars of svg, over the Svg cap'
    with open(os.path.join(out_dir, 'hearts.generated.ts'), 'w') as fh:
        fh.write('\n'.join(HEADER + [
            "import type { Sheet } from '../types'",
            '',
            '// The hearts on a pet, played once in their own Svg over the pet; the last',
            '// frame is empty, so the animation stops on it.',
            f"export const HEARTS: Sheet = {{ frames: {len(frames)}, fps: {fps}, svg: '{svg}' }}",
            '',
        ]))
    print(f'hearts {len(frames):3} frames @ {fps:2} fps  {len(svg):6} chars svg')


def main():
    sheets_dir = os.path.join(HERE, 'sheets')
    out_dir = os.path.join(MOD, 'hooks', 'pet', 'art', 'sheets')
    os.makedirs(sheets_dir, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)

    with open(os.path.join(out_dir, 'frame.generated.ts'), 'w') as fh:
        fh.write('\n'.join(HEADER + [
            '// One frame, in art pixels.',
            f'export const FRAME = {{ width: {W}, height: {H} }} as const',
            '',
        ]))

    for s in SPECIES:
        lines = HEADER + [
            "import type { Mood, Sheet } from '../types'",
            '',
            'export const SHEETS: Record<Mood, Sheet> = {',
        ]
        for pose in POSES:
            sheet, n, fps = render_sheet(s, pose)
            sheet.save(os.path.join(sheets_dir, f'{s}-{pose}.png'), optimize=True)
            svg = svg_paths(sheet)
            hover = hover_strip(s, pose)
            hover.save(os.path.join(sheets_dir, f'{s}-{pose}-hover.png'), optimize=True)
            hover_svg = svg_paths(hover)
            size = len(svg) + len(hover_svg)
            assert size < SVG_LIMIT, f'{s} {pose}: {size} chars of svg, over the Svg cap'
            lines.append(f"  '{pose}': {{ frames: {n}, fps: {fps}, svg: '{svg}', hover: '{hover_svg}' }},")
            print(f'{s:12} {pose:11} {n:3} frames @ {fps:2} fps  {len(svg):6} chars svg, {len(hover_svg):5} hover')
        lines.append('}')
        if s == 'puffball':
            sheet, n, fps = render_tool_call_puff()
            sheet.save(os.path.join(sheets_dir, 'puffball-tool-call.png'), optimize=True)
            svg = svg_paths(sheet)
            assert len(svg) < SVG_LIMIT, f'tool-call puff: {len(svg)} chars of svg, over the Svg cap'
            lines += [
                '',
                '// The puff on each tool call, played once in its own Svg over the pet. The',
                "// pet's loop keeps running under it, so the puff moves to the pore of the",
                '// frame the loop is on: PORES[mood][frame] is that offset, in art pixels,',
                '// from the pore the puff is drawn at.',
                f'export const TOOL_CALL: Sheet = {{ frames: {n}, fps: {fps}, svg: \'{svg}\' }}',
                '',
                'export const PORES: Record<Mood, ReadonlyArray<readonly [number, number]>> = {',
            ]
            for pose in POSES:
                track = ', '.join(f'[{dx}, {dy}]' for dx, dy in pore_offsets(pose))
                lines.append(f"  '{pose}': [{track}],")
            lines.append('}')
        lines.append('')
        with open(os.path.join(out_dir, f'{s}.generated.ts'), 'w') as fh:
            fh.write('\n'.join(lines))
    render_hearts(sheets_dir, out_dir)
    print('wrote', os.path.relpath(out_dir, MOD))
    render_monsters(sheets_dir)

    import test_art
    test_art.run(approve='--approve' in sys.argv)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--contact':
        # A zoomed contact sheet for looking at the art: argv[2] = output path.
        rows = []
        for s in SPECIES:
            for pose in POSES:
                sheet, n, fps = render_sheet(s, pose)
                rows.append(sheet)
        zoom = int(sys.argv[3]) if len(sys.argv) > 3 else 4
        width = max(r.width for r in rows)
        out = Image.new('RGBA', (width * zoom, H * len(rows) * zoom), (0, 0, 0, 0))
        for i, r in enumerate(rows):
            out.paste(r.resize((r.width * zoom, H * zoom), Image.NEAREST), (0, i * H * zoom))
        out.save(sys.argv[2])
    else:
        main()
