"""Night Drive: a synthwave horizon along the bottom of the window.

A striped sun sets at the right edge behind pixel mountains, a perspective grid floor runs
toward the viewer, and two palm silhouettes stand by the sun. Light mode is the same road at
dawn; dark mode is the night drive. Everything is drawn in dawn colours and NIGHT maps each one
to its night colour, so the two modes are designed rather than derived. While Claude waits for the
person, the road stands and PRESS START blinks over the sun.

The palms are image-model pixel art snapped to a true grid (assets/palms.png, prompt in
prompts/). The sun, mountains and grid are drawn here: they are straight lines and steps.

    uv run --with pillow python plugins/looks/art/night-drive/generate.py
"""

import os
import random
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import WAIT_CSS, WORK_CSS, Layer, Particle, assemble, components, delay_css, load, rgb, write_svgs  # noqa: E402

W, H = 512, 288
HORIZON = 226
SIGN_Y = 136     # above the palms

# Dawn colour -> night colour, by part. Every colour drawn must be a key here.
SUN_BANDS = [('#ffe28a', '#ffd23f'), ('#ffc27a', '#ff9a3c'), ('#ff9f8a', '#ff5f6d'), ('#ff7fa8', '#e8407f')]
FLOOR = ('#e6d5ef', '#1b1030')
FLOOR_HAZE = ('#f2e2f2', '#2a1747')
HORIZON_LINE = ('#ffb08a', '#ff7a4a')
GRID = ('#a98bd6', '#3de0d0')
FAR_RANGE = ('#c6a9dd', '#3a2466')
NEAR_RANGE = ('#a988cf', '#24164a')
RIDGE = ('#f6c7d8', '#ff8a5c')
PALM = [('#4a3570', '#140b26'), ('#5b4380', '#22143d'), ('#6d5394', '#33205a')]
STAR = ('#fff4d6', '#fff4d6')
SIGN = [('#d42a78', '#ff6fc8'), ('#b9a4ea', '#2b7f9c')]   # the letters and their shadow

NIGHT = dict(SUN_BANDS + [FLOOR, FLOOR_HAZE, HORIZON_LINE, GRID, FAR_RANGE, NEAR_RANGE, RIDGE, STAR] + PALM + SIGN)


def night_of(c):
    return NIGHT[c]


# ---------------------------------------------------------------- parts

def floor_and_grid(mid):
    """The floor below the horizon and the grid's lines that converge on the vanishing point.
    The cross lines are drawn per frame (see grid_frames)."""
    for y in range(HORIZON + 1, H):
        for x in range(W):
            mid.set(x, y, FLOOR_HAZE[0] if y <= HORIZON + 3 else FLOOR[0])
    for x in range(W):
        mid.set(x, HORIZON, HORIZON_LINE[0])
    vx = W // 2
    # Converging lines start 5 rows down, where neighbours are 3 px or more apart: nearer the
    # vanishing point they merge into dotted noise. A line's run per row is about |i| x 0.74 px
    # all the way down, so flatter outer lines start lower and the flattest are left out;
    # stacked near the horizon they read as solid bands.
    for i in range(-8, 9):
        bottom_x = vx + i * 46
        for y in range(HORIZON + 5 + max(0, abs(i) - 4) * 3, H):
            # A connected run from this row's x to the next row's: a flat line drawn one
            # pixel per row falls apart into dots.
            xa = round(vx + (bottom_x - vx) * (y - HORIZON) / (H - HORIZON))
            xb = round(vx + (bottom_x - vx) * (y + 1 - HORIZON) / (H - HORIZON))
            for x in range(min(xa, xb), max(xa, xb) + 1):
                mid.set(x, y, GRID[0])


def grid_frames():
    """Four frames of the grid's cross lines, each a quarter step nearer than the last, so
    cycling them moves the floor toward the viewer one whole pixel row at a time."""
    frames = []
    for p in range(4):
        frame = Layer(W, H)
        for n in range(11):
            d = (n + p / 4) / 10
            y = HORIZON + 1 + round((H - HORIZON - 1) * d * d)
            if HORIZON + 1 < y < H:
                for x in range(W):
                    frame.set(x, y, GRID[0])
        frames.append(frame)
    return frames


def sun(layer, cx, r):
    """A half sun on the horizon in stepped horizontal bands, cut by gaps that widen toward
    the horizon: the synthwave sun, drawn on whole pixels."""
    gaps = {3, 4, 5, 10, 11, 16, 17, 22, 28}
    for y in range(HORIZON - r, HORIZON):
        d = HORIZON - y
        if d in gaps:
            continue
        band = SUN_BANDS[min(3, (y - (HORIZON - r)) * 4 // r)][0]
        half = int((r * r - (d - 0.5) ** 2) ** 0.5)
        for x in range(cx - half, cx + half + 1):
            layer.set(x, y, band)


def ridge_line(rng, low, high, spacing):
    """Heights above the horizon: peaks and saddles joined by straight slopes, so each slope
    steps evenly on whole pixels. A random walk per pixel was tried and read as grass."""
    points, x = [], -rng.randrange(0, spacing)
    is_peak = True
    while x < W + spacing:
        points.append((x, rng.randrange(high // 2, high) if is_peak else rng.randrange(low, high // 2)))
        x += rng.randrange(spacing // 2, spacing)
        is_peak = not is_peak
    heights = []
    for px in range(W):
        for (x0, h0), (x1, h1) in zip(points, points[1:]):
            if x0 <= px < x1:
                heights.append(max(1, round(h0 + (h1 - h0) * (px - x0) / (x1 - x0))))
                break
    return heights


def mountains(mid, rng):
    for heights, (colour, _), rim in ((ridge_line(rng, 6, 32, 70), FAR_RANGE, False),
                                       (ridge_line(rng, 2, 16, 44), NEAR_RANGE, True)):
        for x, h in enumerate(heights):
            for y in range(HORIZON - h, HORIZON):
                mid.set(x, y, colour)
            if rim:
                mid.set(x, HORIZON - h, RIDGE[0])


def palms():
    sheet = load(os.path.join(HERE, 'assets', 'palms.png'))
    to_dawn = {night: dawn for dawn, night in PALM}
    sheet.px = {k: to_dawn[v] for k, v in sheet.px.items()}
    pieces = sorted(components(sheet)[:2], key=lambda p: p[0])
    return pieces[0][1], pieces[1][1]  # the tall one is drawn on the left of the sheet


LETTERS = {
    'P': ('####.', '#...#', '#...#', '####.', '#....', '#....', '#....'),
    'R': ('####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'),
    'E': ('#####', '#....', '#....', '####.', '#....', '#....', '#####'),
    'S': ('.####', '#....', '#....', '.###.', '....#', '....#', '####.'),
    'T': ('#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'),
    'A': ('.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'),
}


def sign(layer, cx, top):
    """PRESS START, as an arcade machine asks for its player: 5 x 7 letters with a shadow."""
    words = 'PRESS START'
    x0 = cx - (len(words) * 6 - 1) // 2
    for c, by in ((SIGN[1][0], 1), (SIGN[0][0], 0)):
        for i, letter in enumerate(words):
            for y, row in enumerate(LETTERS.get(letter, ())):
                for x, cell in enumerate(row):
                    if cell == '#':
                        layer.set(x0 + 6 * i + x + by, top + y + by, c)


# ---------------------------------------------------------------- scene

# The mod holds the scene at a whole tenth of a second, and a new frame comes every .6 s. Each frame
# starts half a tenth early, so the road never stands on the moment between two of them.
EARLY = 0.05

MOTION = (
    WAIT_CSS + WORK_CSS +
    '.g1,.g2,.g3{opacity:0}'
    '.g0,.g1,.g2,.g3{animation:grid 2.4s infinite}'
    + ''.join(f'.g{p}{{animation-delay:{delay_css(-((4 - p) % 4) * .6 - EARLY, True)}}}' for p in range(4)) +
    '@keyframes grid{0%,24.9%{opacity:1}25%,100%{opacity:0}}'
    '.twinkle{animation:twinkle 7s infinite}'
    '@keyframes twinkle{0%,85%{opacity:1}86%,100%{opacity:0}}'
    f'.glow{{animation:glow 2s infinite {delay_css(0, True)}}}@keyframes glow{{0%,64.9%{{opacity:1}}65%,100%{{opacity:0}}}}'
)

ANCHOR = 'width="100%" height="100%" viewBox="0 0 {w} {h}" preserveAspectRatio="{par} slice"'


def build():
    rng = random.Random('night-drive')
    back, mid, right, left_n, right_n = (Layer(W, H) for _ in range(5))
    sun_cx = W - 96
    sun(back, sun_cx, 46)
    floor_and_grid(mid)
    mountains(mid, rng)
    tall, short = palms()
    right.paste(tall, W - tall.w - 2, HORIZON + 8 - tall.h)
    right.paste(short, sun_cx - 46 - short.w + 14, HORIZON + 4 - short.h)
    particles = []
    srng = random.Random('night-drive-stars')
    for i in range(22):
        layer, key = (left_n, 'left') if i % 2 else (right_n, 'right')
        x = srng.randrange(4, 140) if key == 'left' else srng.randrange(W - 150, W - 4)
        y = srng.randrange(6, 150)
        if i % 3 == 0:
            particles.append(Particle(key, 'twinkle', [(x, y, STAR[0])], -1.7 * i, mode='n'))
        else:
            layer.set(x, y, STAR[0])
    frames = grid_frames()
    asks = Layer(W, H)
    sign(asks, sun_cx, SIGN_Y)
    groups = [
        ('back', ' ' + ANCHOR.format(w=W, h=H, par='xMaxYMax'), back, None, None),
        ('mid', ' ' + ANCHOR.format(w=W, h=H, par='xMidYMax'), mid, None, None),
    ] + [
        (f'g{p}', f' class="g{p}" ' + ANCHOR.format(w=W, h=H, par='xMidYMax'), frames[p], None, None)
        for p in range(4)
    ] + [
        ('right', ' ' + ANCHOR.format(w=W, h=H, par='xMaxYMax'), right, None, right_n),
        ('sign', ' class="wait glow" ' + ANCHOR.format(w=W, h=H, par='xMaxYMax'), asks, None, None),
        ('left', ' x="31%" ' + ANCHOR.format(w=W, h=H, par='xMinYMax'), None, None, left_n),
    ]
    source = assemble(groups, particles, MOTION, night_of, W, H)
    return source, [back, mid, frames[0], right], [left_n, right_n]


def preview(layers, night_layers, is_night, path):
    img = Image.new('RGB', (W, H), rgb('#140d2b' if is_night else '#f0e4ef'))
    px = img.load()
    for layer in layers + (night_layers if is_night else []):
        for (x, y), c in layer.px.items():
            px[x, y] = rgb(night_of(c) if is_night else c)
    img.save(path)


def main():
    source, layers, night_layers = build()
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    preview(layers, night_layers, False, os.path.join(HERE, 'previews', 'dawn.png'))
    preview(layers, night_layers, True, os.path.join(HERE, 'previews', 'night.png'))
    print(f'drive: {len(source)} characters')
    out = os.path.join(MOD, 'looks', 'night-drive', 'scenes')
    print('wrote', write_svgs(out, {'drive': source}))


if __name__ == '__main__':
    main()
