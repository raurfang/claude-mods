"""Pixel Almanac: four seasons, day and night, as SVG paths.

The trees, crops, clouds and moon are image-model pixel art snapped to a true grid
(assets/*.png, prompts in prompts/). The ground, fence, stars and particles are drawn
here. Writes previews/<season>-<day|night>.png (1x, the three layers merged as on a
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

from pixelsvg import TAP_CSS, Layer as BaseLayer, Particle, assemble, components, hexc, load as load_png, rgb, write_svgs  # noqa: E402

W, H = 512, 288
SEASONS = ('spring', 'summer', 'autumn', 'winter')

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

# Light sources keep their own colour at night.
EMISSIVE = set(STAR + MOON + FIREFLY)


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
)


# ---------------------------------------------------------------- scenes

def scene(season, sky):
    """Every layer of one season: for each anchor, pixels shown in both modes, day only and
    night only, plus particles. Colours are day colours; night ones come from CSS."""
    rng = random.Random(f'almanac-{season}')
    L = {k: Layer() for k in ('left', 'right', 'left-d', 'right-d', 'left-n', 'right-n', 'hat')}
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

    # Sky: clouds by day, the moon and stars by night.
    # Both stay in the right margin beside the transcript: anything in the sky behind text
    # fights it once the panels are transparent.
    _, cloud_small, moon = sky
    L['right-d'].paste(cloud_small, W - cloud_small.w - 6, 22)
    moon_x, moon_y = W - moon.w - 22, 18
    L['right-n'].paste(moon, moon_x, moon_y)
    srng = random.Random(f'almanac-stars-{season}')
    for i in range(20):
        side = 'left-n' if i % 2 else 'right-n'
        x = srng.randrange(4, 110) if side == 'left-n' else srng.randrange(W - 120, W - 4)
        y = srng.randrange(6, 150)
        if side == 'right-n' and moon_x - 4 <= x <= moon_x + moon.w + 4 and y <= moon_y + moon.h + 4:
            continue
        if i % 3 == 0:
            particles.append(Particle(side[:-2], 'twinkle', [(x, y, STAR[1])], -1.9 * i, mode='n'))
        else:
            star(L[side], x, y, i % 4 == 0)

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
            particles.append(Particle('right', 'blink', px, -0.7 * i, inner='drift', inner_delay=-1.3 * i, mode='n'))
        for i in range(2):
            x = rx + 14 + i * 22
            y = near_top(x) - 18 - i * 6
            wings = [(x - 1, y, BUTTERFLY[1]), (x + 1, y, BUTTERFLY[1]), (x, y, BUTTERFLY[0]),
                     (x - 1, y - 1, BUTTERFLY[2]), (x + 1, y - 1, BUTTERFLY[2])]
            particles.append(Particle('right', 'fly', wings, -4.0 * i, inner='bob', inner_delay=-1.1 * i, mode='d'))
    return L, particles


# ---------------------------------------------------------------- output

ANCHORS = {'left': 'xMinYMax', 'mid': 'xMidYMax', 'right': 'xMaxYMax'}
# The scene's box is the whole window and the sidebar covers its left part, so the left
# layer starts at 31% of the window: just inside the pane while the sidebar is open at its
# usual width. Its width stays 100%, so it scales exactly like the other layers.
OFFSETS = {'left': ' x="31%"', 'mid': '', 'right': ''}


def build(season, sky):
    L, particles = scene(season, sky)
    groups = [
        (key, f'{OFFSETS[key]} width="100%" height="100%" viewBox="0 0 {W} {H}" '
              f'preserveAspectRatio="{ANCHORS[key]} slice"',
         L[key], L.get(f'{key}-d'), L.get(f'{key}-n'))
        for key in ('mid', 'left', 'right')
    ]
    if not L['hat'].px:
        return assemble(groups, particles, MOTION, night, W, H), L, particles
    hat = f' class="tap" width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="{ANCHORS["right"]} slice"'
    groups.append(('hat', hat, L['hat'], None, None))
    return assemble(groups, particles, TAP_CSS + MOTION, night, W, H), L, particles


def preview(L, particles, mode, path):
    img = Image.new('RGB', (W, H), rgb('#121829' if mode == 'n' else '#d6e9f2'))
    px = img.load()
    for key in ('mid', 'left', 'right', f'left-{mode}', f'right-{mode}'):
        for (x, y), c in L[key].px.items():
            px[x, y] = rgb(night(c) if mode == 'n' else c)
    for p in particles:
        if p.mode in (None, mode):
            for x, y, c in p.pixels:
                if 0 <= x < W and 0 <= y < H:
                    px[x, y] = rgb(night(c) if mode == 'n' else c)
    img.save(path)


def main():
    pieces = components(load('sky'))
    # The two largest pieces are the clouds; the moon is the rightmost of the rest.
    clouds = [p[1] for p in pieces[:2]]
    moon = max(pieces[2:], key=lambda p: p[0])[1]
    sky = (clouds[0], clouds[1], moon)
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    sources = {}
    for season in SEASONS:
        source, L, particles = build(season, sky)
        sources[season] = source
        preview(L, particles, 'd', os.path.join(HERE, 'previews', f'{season}-day.png'))
        preview(L, particles, 'n', os.path.join(HERE, 'previews', f'{season}-night.png'))
        print(f'{season}: {len(source)} characters')
    out = os.path.join(MOD, 'looks', 'pixel-almanac', 'scenes')
    print('wrote', write_svgs(out, sources))


if __name__ == '__main__':
    main()
