"""Pixel Almanac: four seasons, each in four parts of the day, as SVG paths.

The trees, crops, clouds and moon are image-model pixel art snapped to a true grid
(assets/*.png, prompts in prompts/). The ground, fence, sky, suns, stars and particles are
drawn here. Writes previews/<season>-<light|dark>-<part>.png (1x, the layers merged as on a
16:9 pane) and looks/pixel-almanac/scenes/<season>.svg. Read ART.md first.

    uv run --with pillow python plugins/looks/art/almanac/generate.py
"""

import colorsys
import math
import os
import random
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import TAP_CSS, Layer as BaseLayer, Particle, components, hexc, load as load_png, particle_svg, rgb, svg_paths, write_svgs  # noqa: E402

W, H = 512, 288
SEASONS = ('spring', 'summer', 'autumn', 'winter')
PARTS = ('morning', 'day', 'evening', 'night')    # the mod's hours for them: hooks/lib/daypart.ts

# ---------------------------------------------------------------- colour


MOONLIGHT = (0x3A, 0x4A, 0x7A)


def night(h):
    """The night colour of a day colour: darker and a little less saturated in HSV, keeping its
    hue, then one fixed blend toward moonlit blue. A hue rotation toward blue was tried and
    dropped: gold sits opposite blue, so neighbouring golds flipped to green or red."""
    if h in EMISSIVE:
        return h
    r, g, b = (v / 255 for v in rgb(h))
    hue, sat, val = colorsys.rgb_to_hsv(r, g, b)
    c = [v * 255 for v in colorsys.hsv_to_rgb(hue, sat * 0.75, 0.06 + val * 0.55)]
    return hexc(tuple(v + (m - v) * 0.15 for v, m in zip(c, MOONLIGHT)))


WOOD = ['#3b2418', '#5e3a24', '#8a5a35', '#b07b4a']
GROUND = {
    'spring': (['#4f8a45', '#6eaa55', '#93c870'], ['#2f5a33', '#43803a', '#5f9e45', '#86c060']),
    'summer': (['#3f7a3e', '#58964a', '#79b25c'], ['#24492a', '#356b33', '#4e8a3c', '#6fa94e']),
    'autumn': (['#7f7d42', '#9d9851', '#bbb366'], ['#4f4f28', '#6a6a33', '#89853f', '#aaa14f']),
    'winter': (['#a9b8cd', '#c9d5e5', '#e9f0f7'], ['#8a9cb8', '#b3c2d8', '#d6e0ee', '#f5f8fb']),
}
SNOW = ['#8a9cb8', '#c2cfe0', '#e3eaf3', '#ffffff']
LEAVES = ['#d6702b', '#b4472a', '#d6ab30']
BLOSSOM = ['#ec93ad', '#fbd0dc']
COAL, FELT, SCARF = '#2a2730', '#4a4656', '#c43345'    # the snowman's hat
STAR = ['#6f7aa3', '#c9cde6', '#fffbea']
MOON = ['#a9a48c', '#d9d3b6', '#f6f1dc', '#fffbea']
FIREFLY = ['#7f9a3c', '#e6f56a']
BUTTERFLY = ['#7a3f8f', '#f0a04a', '#fbd85a']
# The window that says YOUR TURN while Claude waits, as (light mode, dark mode): line, frame, stud, paper and
# ink of a person's message in this look (hooks/flair/pixel-almanac.ts). The hour does not change it.
WINDOW = [('#3b2a24', '#3b2a24'), ('#a4663a', '#a4663a'), ('#f0b46a', '#f0b46a'), ('#fbf4e2', '#222b4d'), ('#141a28', '#f1ecdf')]

# Light sources keep their own colour in every part of the day.
EMISSIVE = set(STAR + MOON + FIREFLY)


# ---------------------------------------------------------------- parts of the day

def toward(c, to, k):
    return hexc(tuple(v + (t - v) * k for v, t in zip(c, rgb(to))))


def dim(sat, val, to, k):
    """A dark-mode light: like night(), with its own strength and its own blend."""
    def tint(h):
        hue, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in rgb(h)))
        return toward([c * 255 for c in colorsys.hsv_to_rgb(hue, s * sat, 0.06 + v * val)], to, k)
    return tint


def wash(gain, to, k):
    """A light-mode light: each channel scaled, then a blend toward the light's colour."""
    return lambda h: toward([min(255, c * g) for c, g in zip(rgb(h), gain)], to, k)


# The colour of everything that is no light source, from its day colour.
TINT = {
    ('light', 'morning'): wash((1.0, 0.95, 0.97), '#f3b3b8', 0.14),
    ('light', 'day'): lambda h: h,
    ('light', 'evening'): wash((1.02, 0.89, 0.76), '#f08a3c', 0.13),
    ('light', 'night'): wash((0.80, 0.82, 0.98), '#9aa0d8', 0.14),
    ('dark', 'morning'): dim(0.75, 0.56, '#94597c', 0.17),
    ('dark', 'day'): dim(0.86, 0.66, '#3f628c', 0.12),
    ('dark', 'evening'): dim(0.82, 0.56, '#8c4652', 0.17),
    ('dark', 'night'): night,
}

# The sky's four bands, from the hills up; above them and with None the app's page colour shows.
# The transcript lies over them: each keeps the muted text at a contrast of 4.5 or more (main()
# checks it).
SKY = {
    ('light', 'morning'): ('#fbd9b4', '#f9d3c4', '#efd6d8', '#e0deea'),
    ('light', 'day'): None,
    ('light', 'evening'): ('#fbc987', '#f9d3a4', '#f1dcc2', '#e3e4de'),
    ('light', 'night'): ('#c3c6e6', '#c8d0ea', '#cdd9ee', '#d1e1f0'),
    ('dark', 'morning'): ('#4e3149', '#3e304c', '#2c2a47', '#1d2138'),
    ('dark', 'day'): ('#243b5b', '#203350', '#1b2a45', '#162138'),
    ('dark', 'evening'): ('#582e35', '#472b40', '#312745', '#1f1e37'),
    ('dark', 'night'): None,
}
BAND_TOPS = (229, 211, 192, 171)
MUTED = {'light': '#414c62', 'dark': '#aaa493'}    # text-muted in look.json
PAGE = {'light': '#d6e9f2', 'dark': '#121829'}     # surface-0 in look.json

SUNRISE = ['#f2b48c', '#fad3a0', '#fff1c8']
SUNSET = ['#ee9a5c', '#f8c06c', '#fde59a']

# What comes and goes, by the class of its group; everything else is always there.
SHOWN = {
    ('light', 'morning'): {'sunrise', 'butterfly'},
    ('light', 'day'): {'cloud', 'butterfly'},
    ('light', 'evening'): {'sunset', 'cloud', 'butterfly'},
    ('light', 'night'): {'moon'},
    ('dark', 'morning'): {'moon', 'glint'},
    ('dark', 'day'): {'cloud', 'butterfly'},
    ('dark', 'evening'): {'glint', 'firefly'},
    ('dark', 'night'): {'moon', 'star', 'glint', 'firefly'},
}
COMES_AND_GOES = sorted(set().union(*SHOWN.values()))
# How a scene reads when nothing names the part of the day: outside the mod, in an older one.
UNNAMED = {'light': 'day', 'dark': 'night'}


# ---------------------------------------------------------------- layers

class Layer(BaseLayer):
    """A layer the size of the scene unless told otherwise."""

    def __init__(self, w=W, h=H):
        super().__init__(w, h)


def load(name):
    return load_png(os.path.join(HERE, 'assets', f'{name}.png'))


# ---------------------------------------------------------------- ground

def far_top(x):
    return 246 + round(4 * math.sin(x / 41.0) + 3 * math.sin(x / 15.0 + 1.0))


def near_top(x):
    """The near ground is level: the left layer sits at 31% of the window, so it does not line up
    with the centre layer's columns, and a rolling near ground would float or sink its trees."""
    return 262


def ground(season, rng):
    far, near = GROUND[season]
    layer = Layer()
    for x in range(W):
        yf = far_top(x)
        for y in range(yf, H):
            d = y - yf
            c = far[2] if d == 0 else far[1]
            if d > 2 and (x * 7 + y * 13) % 29 == 0:
                c = far[0]
            layer.set(x, y, c)
        yn = near_top(x)
        for y in range(yn, H):
            d = y - yn
            c = near[3] if d == 0 else near[2] if d < 3 else near[1] if d < 14 else near[0]
            if 3 <= d < 14 and (x * 11 + y * 5) % 23 == 0:
                c = near[0]
            layer.set(x, y, c)
        if season == 'winter':
            if rng.random() < 0.05:
                layer.set(x, yn - 1, '#6a6a33')
        elif rng.random() < 0.22:
            layer.set(x, yn - 1, near[2])
            if rng.random() < 0.35:
                layer.set(x, yn - 2, near[3])
    return layer


def plant(layer, asset, x0, season, rng):
    """Stand an asset on the near ground with its left edge at x0. Its bottom goes to the
    lowest ground under it, so nothing floats; grass (or snow) tufts cover the base."""
    bottom_cols = [x for x in range(asset.w) if (x, asset.h - 1) in asset.px]
    bottom = max(near_top(x0 + x) for x in bottom_cols) + 1
    y0 = bottom - asset.h
    layer.paste(asset, x0, y0)
    near = GROUND[season][1]
    for x in bottom_cols:
        if rng.random() < 0.45:
            c = SNOW[3] if season == 'winter' else near[2 + (rng.random() < 0.4)]
            layer.set(x0 + x, bottom - 1, c)
            if rng.random() < 0.3:
                layer.set(x0 + x, bottom - 2, c)
    return x0, y0, asset.w, asset.h


def mirrored(asset):
    out = BaseLayer(asset.w, asset.h)
    for (x, y), c in asset.px.items():
        out.set(asset.w - 1 - x, y, c)
    return out


def top_hat(layer, cx, y):
    """A top hat with a red band, its brim on row y, centred on cx."""
    for x in range(cx - 6, cx + 7):
        layer.set(x, y, COAL)
    for yy in range(y - 7, y):
        for x in range(cx - 4, cx + 5):
            layer.set(x, yy, SCARF if yy in (y - 1, y - 2) else FELT if x == cx - 3 and yy > y - 7 else COAL)
    for x in range(cx - 3, cx + 3):    # a little snow on its crown
        layer.set(x, y - 8, SNOW[3])


def fence(layer, x0, x1, season):
    base = min(near_top(x) for x in range(x0, x1 + 2))
    obj = Layer()
    for ry in (base - 7, base - 3):
        for x in range(x0, x1 + 2):
            obj.set(x, ry, WOOD[2])
            obj.set(x, ry + 1, WOOD[1])
    for px in range(x0, x1 + 1, 9):
        for y in range(base - 9, near_top(px) + 1):
            obj.set(px, y, WOOD[3] if y == base - 9 else WOOD[2])
            obj.set(px + 1, y, WOOD[1])
    obj.outline(WOOD[0])
    if season == 'winter':
        for (x, y) in list(obj.px):
            if (x, y - 1) not in obj.px:
                obj.set(x, y - 1, SNOW[3])
    layer.paste(obj)


def star(layer, x, y, bright):
    layer.set(x, y, STAR[2] if bright else STAR[1])
    if bright:
        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            layer.set(x + ox, y + oy, STAR[0])


LETTERS = {
    'Y': ('#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'),
    'O': ('.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'),
    'U': ('#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'),
    'R': ('####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'),
    'T': ('#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'),
    'N': ('#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'),
}
# Over the trees and under the moon, inside the right margin that a window 1000 x 662 leaves free.
SIGN_W, SIGN_H, SIGN_X, SIGN_Y = 41, 35, W - 47, 116


def sign():
    """The window of a 16-bit game that waits for its player: YOUR TURN, and apart the arrow that asks for the
    button. A pixel holds the class of its colour (w0-w4), which depends on the mode."""
    window, arrow = Layer(), Layer()
    for y in range(SIGN_H):
        for x in range(SIGN_W):
            ex, ey = min(x, SIGN_W - 1 - x), min(y, SIGN_H - 1 - y)
            if ex + ey < 2:
                continue
            edge = min(ex, ey)
            is_stud = 1 <= ex <= 2 and 1 <= ey <= 2
            window.set(SIGN_X + x, SIGN_Y + y, 'w0' if edge == 0 or ex + ey == 2 else 'w2' if is_stud else 'w1' if edge < 3 else 'w3')
    for row, word in enumerate(('YOUR', 'TURN')):
        for i, letter in enumerate(word):
            for y, cells in enumerate(LETTERS[letter]):
                for x, cell in enumerate(cells):
                    if cell == '#':
                        window.set(SIGN_X + 9 + 6 * i + x, SIGN_Y + 6 + 9 * row + y, 'w4')
    for y in range(3):
        for x in range(y, 5 - y):
            arrow.set(SIGN_X + SIGN_W - 11 + x, SIGN_Y + 24 + y, 'w4')
    return window, arrow


def disc(cx, cy, radius, ramp):
    layer = Layer()
    for y in range(-radius, radius + 1):
        for x in range(-radius, radius + 1):
            d = math.hypot(x, y)
            if d <= radius + 0.3:
                layer.set(cx + x, cy + y, ramp[2] if d < radius - 3.2 else ramp[1] if d < radius - 0.8 else ramp[0])
    return layer


def sky_bands():
    """The bands as flat rows and, over them, seven rows of dots that thicken toward each band's
    top edge. Pixels hold the band's class (k0-k3), since its colour depends on the part of the day."""
    flat, dots = Layer(), Layer()
    for i, top in enumerate(BAND_TOPS):
        for y in range(top, 256 if i == 0 else BAND_TOPS[i - 1]):
            for x in range(W):
                flat.set(x, y, f'k{i}')
        for up, step, first in ((11, 8, 0), (9, 4, 2), (7, 4, 0), (5, 4, 2), (3, 2, 0), (2, 2, 1), (1, 2, 0)):
            for x in range(first, W, step):
                dots.set(x, top - up, f'k{i}')
    return flat, dots


# ---------------------------------------------------------------- particles

MOTION = (
    '.leaf{animation:leaf 14s steps(46) infinite}'
    '@keyframes leaf{from{transform:translate(0,-23px)}to{transform:translate(0,23px)}}'
    '.sway{animation:sway 2.4s steps(4) infinite alternate}'
    '@keyframes sway{from{transform:translate(-2px,0)}to{transform:translate(2px,0)}}'
    '.petal{animation:petal 18s steps(46) infinite}'
    '@keyframes petal{from{transform:translate(-12px,-23px)}to{transform:translate(12px,23px)}}'
    '.snow{animation:snow 88s steps(220) infinite}'
    '@keyframes snow{from{transform:translate(0,-110px)}to{transform:translate(0,110px)}}'
    '.blink{animation:blink 4s infinite}'
    '@keyframes blink{0%,55%{opacity:1}56%,100%{opacity:0}}'
    '.drift{animation:drift 9s steps(3) infinite alternate}'
    '@keyframes drift{from{transform:translate(0,0)}to{transform:translate(3px,-3px)}}'
    '.twinkle{animation:twinkle 7s infinite}'
    '@keyframes twinkle{0%,85%{opacity:1}86%,100%{opacity:0}}'
    '.fly{animation:fly 12s steps(12) infinite alternate}'
    '@keyframes fly{from{transform:translate(-6px,0)}to{transform:translate(6px,0)}}'
    '.bob{animation:bob 3s steps(3) infinite alternate}'
    '@keyframes bob{from{transform:translate(0,0)}to{transform:translate(0,-3px)}}'
    '.call{animation:call .9s steps(2) calc(0s - var(--t)) infinite alternate}'
    '@keyframes call{from{transform:translate(0,0)}to{transform:translate(0,2px)}}'
)


# ---------------------------------------------------------------- scenes

def scene(season, sky):
    """Every layer of one season by name, plus particles. Colours are the light mode's day colours;
    the others come from CSS. A particle's mode is its class in SHOWN, or None for always there."""
    rng = random.Random(f'almanac-{season}')
    L = {k: Layer() for k in ('left', 'right', 'hat', 'cloud', 'moon', 'left-stars', 'right-stars')}
    particles = []
    L['mid'] = ground(season, rng)

    lx, ly, lw, lh = plant(L['left'], load(f'{season}-left'), 6, season, rng)
    right = load(f'{season}-right')
    if season == 'winter':
        # The snowman stood left of the trees, where the message box covers it in most windows and
        # takes its clicks. It stands in the corner now, under the big tree, facing the page.
        big, small, snowman = components(right)[:3]
        trees = BaseLayer(right.w - snowman[1].w, right.h)
        for x0, piece in (big, small):
            trees.paste(piece, x0 - snowman[1].w, right.h - piece.h)
        rx, ry, rw, rh = plant(L['right'], trees, W - trees.w - 18, season, rng)
        sx, sy, sw, _ = plant(L['right'], mirrored(snowman[1]), W - snowman[1].w - 2, season, rng)
        top_hat(L['hat'], sx + sw - 1 - 15, sy + 1)
    else:
        rx, ry, rw, rh = plant(L['right'], right, W - right.w, season, rng)
    fence(L['left'], lx + lw + 6, lx + lw + 96, season)

    # Sky: a cloud by day, the moon and stars by night, a sun at either end of the day.
    # The first two stay in the right margin beside the transcript: anything in the sky behind text
    # fights it once the panels are transparent.
    _, cloud_small, moon = sky
    L['cloud'].paste(cloud_small, W - cloud_small.w - 6, 22)
    moon_x, moon_y = W - moon.w - 22, 18
    L['moon'].paste(moon, moon_x, moon_y)
    srng = random.Random(f'almanac-stars-{season}')
    for i in range(20):
        side = 'left' if i % 2 else 'right'
        x = srng.randrange(4, 110) if side == 'left' else srng.randrange(W - 120, W - 4)
        y = srng.randrange(6, 150)
        if side == 'right' and moon_x - 4 <= x <= moon_x + moon.w + 4 and y <= moon_y + moon.h + 4:
            continue
        if i % 3 == 0:
            particles.append(Particle(side, 'twinkle', [(x, y, STAR[1])], -1.9 * i, mode='glint'))
        else:
            star(L[f'{side}-stars'], x, y, i % 4 == 0)

    def under_crowns(x, y, w, h, n, salt):
        prng = random.Random(f'{season}-{salt}')
        return [(int(x) + prng.randrange(int(w * 0.15), int(w * 0.85)),
                 y + int(h * 0.55) + prng.randrange(0, int(h * 0.2))) for _ in range(n)]

    if season == 'autumn':
        spots = [('left', p) for p in under_crowns(lx, ly, lw * 0.6, lh, 3, 'l')] + \
                [('right', p) for p in under_crowns(rx + rw * 0.35, ry, rw * 0.65, rh, 4, 'r')]
        for i, (anchor, (x, y)) in enumerate(spots):
            c = LEAVES[i % 3]
            particles.append(Particle(anchor, 'leaf', [(x, y, c), (x + 1, y, c), (x, y + 1, c), (x + 1, y + 1, '#6e2a1a')],
                                      -2.1 * i, inner='sway', inner_delay=-0.7 * i))
    elif season == 'spring':
        spots = [('left', p) for p in under_crowns(lx, ly, lw * 0.6, lh, 4, 'l')] + \
                [('right', p) for p in under_crowns(rx + rw * 0.3, ry, rw * 0.3, rh, 4, 'r')]
        for i, (anchor, (x, y)) in enumerate(spots):
            particles.append(Particle(anchor, 'petal', [(x, y, BLOSSOM[i % 2])], -2.3 * i, inner='sway', inner_delay=-0.5 * i))
    elif season == 'winter':
        frng = random.Random('flakes')
        for i in range(18):
            anchor = 'left' if i % 2 else 'right'
            x = frng.randrange(4, 120) if anchor == 'left' else frng.randrange(W - 130, W - 4)
            particles.append(Particle(anchor, 'snow', [(x, frng.randrange(110, 170), SNOW[3])], -4.9 * i,
                                      inner='sway', inner_delay=-0.9 * i))
    elif season == 'summer':
        frng = random.Random('fireflies')
        for i in range(7):
            x = rx + frng.randrange(6, int(rw * 0.45))
            y = near_top(x) - frng.randrange(8, 26)
            px = [(x, y, FIREFLY[1])] + [(x + ox, y + oy, FIREFLY[0]) for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            particles.append(Particle('right', 'blink', px, -0.7 * i, inner='drift', inner_delay=-1.3 * i, mode='firefly'))
        for i in range(2):
            x = rx + 14 + i * 22
            y = near_top(x) - 18 - i * 6
            wings = [(x - 1, y, BUTTERFLY[1]), (x + 1, y, BUTTERFLY[1]), (x, y, BUTTERFLY[0]),
                     (x - 1, y - 1, BUTTERFLY[2]), (x + 1, y - 1, BUTTERFLY[2])]
            particles.append(Particle('right', 'fly', wings, -4.0 * i, inner='bob', inner_delay=-1.1 * i, mode='butterfly'))
    return L, particles


# ---------------------------------------------------------------- output

ANCHORS = {'left': 'xMinYMax', 'mid': 'xMidYMax', 'right': 'xMaxYMax'}
# The scene's box is the whole window and the sidebar covers its left part, so the left
# layer starts at 31% of the window: just inside the pane while the sidebar is open at its
# usual width. Its width stays 100%, so it scales exactly like the other layers.
OFFSETS = {'left': ' x="31%"', 'mid': '', 'right': ''}


def pinned(key, body, extra=''):
    return (f'<svg{extra}{OFFSETS[key]} width="100%" height="100%" viewBox="0 0 {W} {H}" '
            f'preserveAspectRatio="{ANCHORS[key]} slice">{body}</svg>')


def part_rules(mode, part, classes):
    """What a part of the day changes against how the scene reads in that mode with none named."""
    base = UNNAMED[mode]
    tint, plain = TINT[mode, part], TINT[mode, base]
    rules = [f'.{part} .{k}{{stroke:{tint(c)}}}' for c, k in classes.items() if c not in EMISSIVE and tint(c) != plain(c)]
    if SKY[mode, part]:
        rules.append(f'.{part} .sky{{display:inline}}')
        rules += [f'.{part} .k{i}{{stroke:{c}}}' for i, c in enumerate(SKY[mode, part])]
    for names, display in ((SHOWN[mode, part] - SHOWN[mode, base], 'inline'), (SHOWN[mode, base] - SHOWN[mode, part], 'none')):
        if names:
            rules.append(','.join(f'.{part} .{n}' for n in sorted(names)) + f'{{display:{display}}}')
    return ''.join(rules)


def style(classes, motion):
    """The mod puts the part of the day on the root as a class; with none, light mode is the day and
    dark mode the night. Each mode's parts sit in a query of their own, or a light rule for a part
    would win over a plain dark one."""
    day, dark = SHOWN['light', 'day'], SHOWN['dark', 'night']
    listed = lambda names: ','.join(f'.{n}' for n in sorted(names))
    base = f'.sky,{listed(set(COMES_AND_GOES) - day)}{{display:none}}' + ''.join(f'.{k}{{stroke:{c}}}' for c, k in classes.items())
    unnamed = f'{listed(dark - day)}{{display:inline}}{listed(day - dark)}{{display:none}}' + \
        ''.join(f'.{k}{{stroke:{night(c)}}}' for c, k in classes.items() if night(c) != c)
    parts = ''.join(f'@media (prefers-color-scheme: {mode}){{{"".join(part_rules(mode, p, classes) for p in PARTS if p != UNNAMED[mode])}}}'
                    for mode in ('light', 'dark'))
    return f'{motion}{base}@media (prefers-color-scheme: dark){{{unnamed}}}{parts}'


def suns():
    return {'sunrise': disc(66, 168, 11, SUNRISE), 'sunset': disc(W - 22, 168, 12, SUNSET)}


def build(season, sky):
    L, particles = scene(season, sky)
    colours = sorted({c for layer in L.values() for c in layer.px.values()} | {c for p in particles for *_, c in p.pixels})
    classes = {c: f'c{i:x}' for i, c in enumerate(colours)}
    # The suns keep their colours in both modes, so theirs stay out of the tinted ones.
    sun_classes = {c: f'u{i}' for i, c in enumerate(SUNRISE + SUNSET)}
    bands = {f'k{i}': f'k{i}' for i in range(len(BAND_TOPS))}
    shown = lambda name, layer, by=classes: f'<g class="{name}">{svg_paths(layer, by)}</g>' if layer.px else ''
    flying = lambda side: ''.join(particle_svg(p, classes, W, H, True) for p in particles if p.anchor == side)
    sun = suns()

    body = pinned('mid', f'<g class="sky">{"".join(svg_paths(rows, bands) for rows in sky_bands())}</g>')
    body += pinned('left', shown('sunrise', sun['sunrise'], sun_classes)) + pinned('right', shown('sunset', sun['sunset'], sun_classes))
    body += pinned('mid', svg_paths(L['mid'], classes))
    body += pinned('left', svg_paths(L['left'], classes) + shown('star', L['left-stars']) + flying('left'))
    body += pinned('right', svg_paths(L['right'], classes) + shown('cloud', L['cloud']) + shown('moon', L['moon'])
                   + shown('star', L['right-stars']) + flying('right'))
    if L['hat'].px:
        body += pinned('right', svg_paths(L['hat'], classes), ' class="tap"')
    window, arrow = sign()
    ink = {f'w{i}': f'w{i}' for i in range(len(WINDOW))}
    body += pinned('right', svg_paths(window, ink) + f'<g class="call">{svg_paths(arrow, ink)}</g>', ' class="wait"')
    # Every season carries its motion over a new drawing, since each part of the day is one.
    css = style(classes, TAP_CSS + MOTION + ''.join(f'.{k}{{stroke:{c}}}' for c, k in sun_classes.items())
                + ''.join(f'.w{i}{{stroke:{c}}}' for i, (c, _) in enumerate(WINDOW))
                + '@media (prefers-color-scheme: dark){' + ''.join(f'.w{i}{{stroke:{n}}}' for i, (c, n) in enumerate(WINDOW) if n != c) + '}')
    source = ('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" shape-rendering="crispEdges">'
              f'<style>{css}</style>{body}</svg>')
    return source, L, particles


def preview(L, particles, mode, part, path):
    img = Image.new('RGB', (W, H), rgb(PAGE[mode]))
    px = img.load()
    tint = TINT[mode, part]
    shown = SHOWN[mode, part]
    draw = lambda pixels, colour: [px.__setitem__((x, y), rgb(colour(c))) for (x, y), c in pixels if 0 <= x < W and 0 <= y < H]
    lit = lambda c: c if c in EMISSIVE else tint(c)
    if SKY[mode, part]:
        for rows in sky_bands():
            draw(rows.px.items(), lambda k: SKY[mode, part][int(k[1:])])
    for name, layer in suns().items():
        if name in shown:
            draw(layer.px.items(), lambda c: c)
    for key, name in (('mid', None), ('left', None), ('right', None), ('left-stars', 'star'), ('right-stars', 'star'), ('cloud', 'cloud'), ('moon', 'moon')):
        if name is None or name in shown:
            draw(L[key].px.items(), lit)
    for p in particles:
        if p.mode is None or p.mode in shown:
            draw((((x, y), c) for x, y, c in p.pixels), lit)
    img.save(path)


def contrast(a, b):
    def luminance(h):
        r, g, b = (v / 3294.6 if v <= 10.31 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in rgb(h))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    lo, hi = sorted((luminance(a), luminance(b)))
    return (hi + 0.05) / (lo + 0.05)


def main():
    pieces = components(load('sky'))
    # The two largest pieces are the clouds; the moon is the rightmost of the rest.
    clouds = [p[1] for p in pieces[:2]]
    moon = max(pieces[2:], key=lambda p: p[0])[1]
    sky = (clouds[0], clouds[1], moon)
    for (mode, part), bands in SKY.items():
        for c in bands or ():
            if contrast(c, MUTED[mode]) < 4.5:
                raise SystemExit(f'{mode} {part}: muted text on {c} has a contrast of {contrast(c, MUTED[mode]):.2f}, under 4.5')
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    sources = {}
    for season in SEASONS:
        source, L, particles = build(season, sky)
        sources[season] = source
        for mode, part in TINT:
            preview(L, particles, mode, part, os.path.join(HERE, 'previews', f'{season}-{mode}-{part}.png'))
        print(f'{season}: {len(source)} characters')
    out = os.path.join(MOD, 'looks', 'pixel-almanac', 'scenes')
    print('wrote', write_svgs(out, sources))


if __name__ == '__main__':
    main()
