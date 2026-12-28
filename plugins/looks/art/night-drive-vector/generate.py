"""Night Drive Vector: the Night Drive horizon as smooth vector art instead of pixels.

Same composition and palette as Night Drive: a sun setting at the right edge behind mountains,
two palms, a grid floor running toward the viewer, dawn in light mode. Here the sun is a
gradient with a halo and stripes that slide down and widen, the grid's cross lines glide on an
accelerating path, and the palms are curves. Day and night are CSS classes switched by
prefers-color-scheme, so one source serves both modes. While Claude waits for the person, the road
stands and a neon PRESS START fades in and out over the sun.

Every moving part keeps a resting position in its plain markup, which is what shows when the
desktop takes animation out for reduced motion.

    uv run python plugins/looks/art/night-drive-vector/generate.py
"""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import WAIT_CSS, WORK_CSS, delay_css, write_svgs  # noqa: E402

# 1024 wide, so any window narrower than about 3.5:1 scales the scene by its height (slice picks
# the larger factor) and the horizon keeps its designed height. At 512 wide, a 2.2:1 window
# scaled by width and the mountains rose behind the transcript (user screenshot, 2026-11-19).
W, H = 1024, 288
HORIZON = 226
SIGN_Y = 132     # above the palms
SUN_X, SUN_R = W - 96, 46
# Slow on purpose: at 4 s and 7 s the motion pulled the eye from the text (user, 2026-11-19).
FLOOR_T = 12.0  # seconds for one grid line to travel from the horizon to the bottom
GRID_LINES = 12
STRIPE_T = 18.0  # seconds for one sun stripe to slide from top to horizon
STRIPES = 7
# Neon glow on the bright lines at night: a blurred copy under the sharp one (feGaussianBlur +
# feMerge, both on the backdrop player's list). The scene never stops moving, so every frame
# re-blurs what the filter covers: it covers only the sun disc and the floor's lines, in tight
# regions, with a small deviation (user units, so it scales with the scene). Dawn has none: on the
# pale ground the lavender grid only looked smudged and the sun's sky-coloured stripes filled in.
NEON_FLOOR = 1.0
NEON_SUN = 1.2

# class: (dawn, night). Fills, strokes and gradient stops all take their colour from a class.
COLOURS = {
    'glow0': ('#ffc3a0', '#ff5f6d'),
    'sun0': ('#ffe8a3', '#ffd23f'),
    'sun1': ('#ffb38a', '#ff7a3c'),
    'sun2': ('#ff8fb1', '#e8407f'),
    'halo': ('#ffd9b0', '#ff4f7a'),
    'floor0': ('#f3e3f1', '#2a1747'),
    'floor1': ('#e2cfee', '#120a24'),
    'grid': ('#a98bd6', '#3de0d0'),
    # Mountains, far to near: each range a shadow face and a sun-lit face (the sun is to the
    # right, so slopes falling to the right face it).
    'far-s': ('#c6abdc', '#2c1b52'),
    'far-l': ('#d8c1e8', '#3d2870'),
    'mid-s': ('#b497d4', '#231545'),
    'mid-l': ('#c9aee2', '#34205f'),
    'near-s': ('#9f80c6', '#1a0f36'),
    'near-l': ('#b598d6', '#2a1a50'),
    'rim': ('#f7c9d9', '#ff8a5c'),
    'palm': ('#4a3570', '#0f0820'),
    'palm-ring': ('#3d2b5e', '#080412'),
    'palm-rim': ('#f0a6b8', '#ff6a4a'),
    'star': ('#fff4d6', '#fff4d6'),
    'tube': ('#e8649c', '#ff3fa8'),
    'gas': ('#b3205e', '#ffe0f2'),
}


def css():
    fill = ''.join(f'.f-{k}{{fill:{d}}}.s-{k}{{stroke:{d}}}.o-{k}{{stop-color:{d}}}' for k, (d, _) in COLOURS.items())
    dark = ''.join(f'.f-{k}{{fill:{n}}}.s-{k}{{stroke:{n}}}.o-{k}{{stop-color:{n}}}' for k, (_, n) in COLOURS.items())
    depth = HORIZON_DEPTH = H - HORIZON
    # The grid line's path: y = depth x t^2 (nearer lines move faster), as keyframes joined
    # linearly; it fades in over the first tenth so it never pops at the horizon.
    stops = ''.join(f'{int(t * 100)}%{{transform:translateY({depth * t * t:.2f}px)}}' for t in (0.25, 0.5, 0.75))
    return (
        f'{WAIT_CSS}{WORK_CSS}'
        '.n{display:none}'
        '@media (prefers-color-scheme: dark){.d{display:none}.n{display:inline}}'
        f'{fill}@media (prefers-color-scheme: dark){{{dark}.gn{{filter:url(#neon)}}.gs{{filter:url(#neon-sun)}}}}'
        f'.h{{animation:floor {FLOOR_T:g}s linear infinite}}'
        f'@keyframes floor{{0%{{transform:translateY(0);opacity:0}}10%{{opacity:1}}{stops}'
        f'100%{{transform:translateY({HORIZON_DEPTH}px);opacity:1}}}}'
        f'.st{{animation:st {STRIPE_T:g}s linear infinite}}'
        f'@keyframes st{{0%{{transform:{stripe_at(0)}}}100%{{transform:{stripe_at(1)}}}}}'
        '.tw{animation:tw 6s ease-in-out infinite alternate}'
        '@keyframes tw{0%,60%{opacity:1}100%{opacity:.25}}'
        f'.glow{{animation:glow 2.4s ease-in-out infinite {delay_css(0, True)}}}'
        '@keyframes glow{0%,55%,100%{opacity:1}72%,85%{opacity:.2}}'
    )


def gradients():
    return (
        '<defs>'
        f'<linearGradient id="sun" x1="0" y1="{HORIZON - SUN_R}" x2="0" y2="{HORIZON}" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" class="o-sun0"/><stop offset=".55" class="o-sun1"/><stop offset="1" class="o-sun2"/>'
        '</linearGradient>'
        f'<radialGradient id="halo" cx="{SUN_X}" cy="{HORIZON - 14}" r="{SUN_R * 2.1:g}" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" class="o-halo" stop-opacity=".55"/><stop offset="1" class="o-halo" stop-opacity="0"/>'
        '</radialGradient>'
        f'<linearGradient id="glow" x1="0" y1="{HORIZON - 34}" x2="0" y2="{HORIZON}" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" class="o-glow0" stop-opacity="0"/><stop offset="1" class="o-glow0" stop-opacity=".5"/>'
        '</linearGradient>'
        f'<linearGradient id="haze" x1="0" y1="{HORIZON - 22}" x2="0" y2="{HORIZON}" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" class="o-glow0" stop-opacity="0"/><stop offset="1" class="o-glow0" stop-opacity=".45"/>'
        '</linearGradient>'
        f'<linearGradient id="floor" x1="0" y1="{HORIZON}" x2="0" y2="{H}" gradientUnits="userSpaceOnUse">'
        '<stop offset="0" class="o-floor0"/><stop offset="1" class="o-floor1"/>'
        '</linearGradient>'
        + sun_mask()
        + neon('neon', NEON_FLOOR, 0, HORIZON - 5, W, H - HORIZON + 5)
        + neon('neon-sun', NEON_SUN, SUN_X - SUN_R - 7, HORIZON - SUN_R - 7, 2 * SUN_R + 14, SUN_R + 9)
        + '</defs>'
    )


def neon(fid, deviation, x, y, width, height):
    """The glow filter: the blurred copy, then the sharp line on top. User-space region, because
    a horizontal line has a zero-height bounding box, and a bounding-box region would hide it."""
    return (f'<filter id="{fid}" filterUnits="userSpaceOnUse" x="{x:g}" y="{y:g}" width="{width:g}" height="{height:g}">'
            f'<feGaussianBlur stdDeviation="{deviation:g}" result="b"/>'
            '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>')


def stripe_at(phase):
    """Where a stripe, a rect of height 1 at the top of the canvas, is on its way down the sun."""
    return f'translateY({HORIZON - SUN_R + SUN_R * phase:.2f}px) scaleY({.4 + 3.2 * phase:.2f})'


def sun_mask():
    """White where the sun shows, black stripes that slide down and widen as they near the
    horizon. Each stripe's own transform is its resting place."""
    rects = []
    for k in range(STRIPES):
        phase = k / STRIPES
        rects.append(
            f'<rect class="st" x="{SUN_X - SUN_R - 2}" y="0" width="{2 * SUN_R + 4}" height="1" fill="#000" '
            f'style="transform:{stripe_at(phase)};animation-delay:{delay_css(-STRIPE_T * phase, True)}"/>'
        )
    return (f'<mask id="stripes" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">'
            f'<rect x="0" y="0" width="{W}" height="{HORIZON}" fill="#fff"/>{"".join(rects)}</mask>')


def sun_layer():
    return (
        f'<circle cx="{SUN_X}" cy="{HORIZON - 14}" r="{SUN_R * 2.1:g}" fill="url(#halo)"/>'
        f'<rect x="0" y="{HORIZON - 34}" width="{W}" height="34" fill="url(#glow)"/>'
        # The group takes the night glow, so the striped disc is masked first and its stripes glow.
        f'<g class="gs"><circle cx="{SUN_X}" cy="{HORIZON}" r="{SUN_R}" fill="url(#sun)" mask="url(#stripes)"/></g>'
    )


def ridge(rng, low, high, spacing, rough):
    """Peaks and saddles, each slope then broken twice by midpoint displacement, so a ridge has
    shoulders and notches rather than one straight run."""
    points, x, is_peak = [], -rng.uniform(0, spacing), True
    while x < W + spacing:
        points.append((x, HORIZON - (rng.uniform(high * 0.6, high) if is_peak else rng.uniform(low, high * 0.45))))
        x += rng.uniform(spacing * 0.5, spacing)
        is_peak = not is_peak
    for _ in range(2):
        detailed = [points[0]]
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            mx = (x0 + x1) / 2 + rng.uniform(-0.12, 0.12) * (x1 - x0)
            my = min(HORIZON - 1, (y0 + y1) / 2 + rng.uniform(-rough, rough))
            detailed += [(mx, my), (x1, y1)]
        points = detailed
        rough /= 2
    return points


def faceted(points, name, rng):
    """A range as facets: each slope from the ridge down to the horizon is a face, lit when it
    falls to the right (toward the sun) and in shadow when it rises; a crease from each ridge
    point to a spot on the base splits long faces in two tones."""
    out = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        lit = y1 > y0  # falling to the right
        base = f'f-{name}-{"l" if lit else "s"}'
        out.append(f'<polygon class="{base}" points="{x0:.1f},{y0:.1f} {x1:.1f},{y1:.1f} {x1:.1f},{HORIZON} {x0:.1f},{HORIZON}"/>')
        if x1 - x0 > 6:
            top_x, top_y = (x0, y0) if y0 < y1 else (x1, y1)
            foot = x0 + (x1 - x0) * rng.uniform(0.3, 0.7)
            other = f'f-{name}-{"s" if lit else "l"}'
            far_x, far_y = (x1, y1) if top_x == x0 else (x0, y0)
            out.append(f'<polygon class="{other}" points="{top_x:.1f},{top_y:.1f} {far_x:.1f},{far_y:.1f} '
                       f'{far_x:.1f},{HORIZON} {foot:.1f},{HORIZON}"/>')
    return ''.join(out)


def mountains(rng):
    far = ridge(rng, 10, 40, 90, 5)
    mid = ridge(rng, 5, 26, 64, 4)
    near = ridge(rng, 2, 14, 42, 2.5)
    rim = ' '.join(f'{x:.1f},{y:.1f}' for x, y in near)
    return (
        faceted(far, 'far', rng)
        + faceted(mid, 'mid', rng)
        + faceted(near, 'near', rng)
        + f'<polyline class="s-rim" fill="none" stroke-width=".7" stroke-linejoin="round" points="{rim}"/>'
        # Haze over the bases, so the ranges sink into the horizon glow.
        + f'<rect x="0" y="{HORIZON - 22}" width="{W}" height="22" fill="url(#haze)"/>'
    )


def floor():
    vx = W / 2
    # The floor's fill stays out of the glow group: blurring it would cost a full-band blur for nothing.
    out = [f'<rect x="0" y="{HORIZON}" width="{W}" height="{H - HORIZON}" fill="url(#floor)"/>',
           '<g class="gn">',
           f'<rect class="f-rim" x="0" y="{HORIZON - .4}" width="{W}" height=".8"/>']
    # Converging lines: drawn from a little below the horizon, where they are still apart.
    for i in range(-22, 23):
        bx = vx + i * 46
        t0 = 0.06
        out.append(f'<line class="s-grid" stroke-width=".7" stroke-opacity=".5" x1="{vx + (bx - vx) * t0:.1f}" y1="{HORIZON + (H - HORIZON) * t0:.1f}" '
                   f'x2="{bx:.1f}" y2="{H}"/>')
    # Cross lines that glide toward the viewer. Each rests at its own staggered place.
    depth = H - HORIZON
    for k in range(GRID_LINES):
        phase = k / GRID_LINES
        out.append(f'<line class="s-grid h" stroke-width=".7" stroke-opacity=".5" x1="0" x2="{W}" y1="{HORIZON}" y2="{HORIZON}" '
                   f'style="transform:translateY({depth * phase * phase:.2f}px);animation-delay:{delay_css(-FLOOR_T * phase, True)}"/>')
    out.append('</g>')
    return ''.join(out)


def bezier(p0, p1, p2, t):
    a = (1 - t) * (1 - t)
    b = 2 * (1 - t) * t
    c = t * t
    return (a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1])


def palm(base_x, base_y, height, lean, rng, fronds=11):
    """A palm in silhouette, in detail: a trunk of overlapping ring segments that taper and bend,
    a warm rim on its side toward the sun, a coconut cluster, and fronds made of a curved rib
    with leaflets hanging from both sides, shorter toward the tip."""
    top = (base_x + lean, base_y - height)
    ctrl = (base_x + lean * 0.1, base_y - height * 0.55)
    base = (base_x, base_y)
    rings, rim = [], []
    segments = int(height / 3.2)
    sun_side = 1 if base_x < SUN_X else -1
    for k in range(segments):
        t0, t1 = k / segments, (k + 1) / segments + 0.012
        (ax, ay), (bx, by) = bezier(base, ctrl, top, t0), bezier(base, ctrl, top, t1)
        w0, w1 = 2.6 - 1.5 * t0, 2.6 - 1.5 * t1
        cls = 'f-palm-ring' if k % 2 else 'f-palm'
        rings.append(f'<polygon class="{cls}" points="{ax - w0:.2f},{ay:.2f} {bx - w1:.2f},{by:.2f} '
                     f'{bx + w1:.2f},{by:.2f} {ax + w0:.2f},{ay:.2f}"/>')
        rim.append(f'{ax + sun_side * w0 * 0.85:.2f},{ay:.2f}')
    leaves = []
    for j in range(fronds):
        a = math.pi * (0.03 + 0.94 * j / (fronds - 1))
        length = height * (0.42 + 0.1 * math.sin(j * 1.9))
        side = abs(math.cos(a))
        mid = (top[0] - math.cos(a) * length * 0.55, top[1] - length * (0.2 + 0.2 * math.sin(a)))
        tip = (top[0] - math.cos(a) * length, top[1] + length * (0.18 + 0.42 * side) - length * 0.25 * math.sin(a))
        rib = f'M{top[0]:.1f} {top[1]:.1f}Q{mid[0]:.1f} {mid[1]:.1f} {tip[0]:.1f} {tip[1]:.1f}'
        leaves.append(f'<path class="s-palm" fill="none" stroke-width=".9" stroke-linecap="round" d="{rib}"/>')
        steps = 13
        for s_i in range(1, steps):
            t = s_i / steps
            px, py = bezier(top, mid, tip, t)
            nx, ny = bezier(top, mid, tip, min(1, t + 0.04))
            dx, dy = nx - px, ny - py
            norm = math.hypot(dx, dy) or 1
            dx, dy = dx / norm, dy / norm
            leaf = length * 0.28 * (1 - t * 0.7)
            for sgn in (1, -1):
                # Perpendicular to the rib, pulled down by gravity, a little swept toward the tip.
                lx = -dy * sgn * leaf + dx * leaf * 0.35
                ly = dx * sgn * leaf + leaf * 0.55 + dy * leaf * 0.35
                ex, ey = px + lx, py + ly
                w = 0.55 * (1 - t * 0.5)
                leaves.append(f'<polygon class="f-palm" points="{px - dx * w:.2f},{py - dy * w:.2f} {ex:.2f},{ey:.2f} '
                              f'{px + dx * w:.2f},{py + dy * w:.2f}"/>')
    nuts = ''.join(f'<circle class="f-palm-ring" cx="{top[0] + ox:.1f}" cy="{top[1] + oy:.1f}" r="1.5"/>'
                   for ox, oy in ((-1.6, 2.2), (1.4, 2.6), (0, 3.6)))
    rim_line = f'<polyline class="s-palm-rim" fill="none" stroke-width=".5" points="{" ".join(rim)}"/>'
    return ''.join(rings) + rim_line + nuts + ''.join(leaves)


def stars(rng, side):
    out = []
    for i in range(11):
        x = rng.uniform(4, 140) if side == 'left' else rng.uniform(W - 150, W - 4)
        y = rng.uniform(6, 150)
        cls = 'f-star tw' if i % 3 == 0 else 'f-star'
        out.append(f'<circle class="{cls}" cx="{x:.1f}" cy="{y:.1f}" r="{rng.uniform(.35, .7):.2f}" '
                   f'style="animation-delay:{delay_css(-1.3 * i, True)}"/>')
    return f'<g class="n">{"".join(out)}</g>'


LETTERS = {  # in a box 5 wide and 8 high
    'P': 'M0 8V0H2.8A2.2 2.2 0 0 1 2.8 4.4H0',
    'R': 'M0 8V0H2.8A2.2 2.2 0 0 1 2.8 4.4H0M2.4 4.4L5 8',
    'E': 'M4.8 0H0V8H4.8M0 4H3.9',
    'S': 'M4.8 1.3C4.4 .4 3.6 0 2.5 0C1 0 .2 .8 .2 2C.2 3.2 1 3.7 2.5 4C4 4.3 4.9 4.8 4.9 6C4.9 7.3 3.9 8 2.4 8C1.2 8 .4 7.5 0 6.6',
    'T': 'M0 0H5M2.5 0V8',
    'A': 'M0 8L2.5 0L5 8M.9 5.4H4.1',
}


def sign():
    """PRESS START as neon tubes: a wide faint stroke, a narrower one and the bright gas. No filter,
    so it costs no blur."""
    words, step = 'PRESS START', 7
    x0 = SUN_X - (len(words) * step - 2) / 2
    letters = ''.join(f'<path transform="translate({x0 + i * step:g} {SIGN_Y})" d="{LETTERS[c]}"/>' for i, c in enumerate(words) if c != ' ')
    return ('<g class="wait glow" fill="none" stroke-linecap="round" stroke-linejoin="round">'
            f'<g class="s-tube" stroke-width="4" stroke-opacity=".16">{letters}</g>'
            f'<g class="s-tube" stroke-width="1.9" stroke-opacity=".6">{letters}</g>'
            f'<g class="s-gas" stroke-width=".7">{letters}</g></g>')


def nested(par, body, offset=''):
    return (f'<svg{offset} width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="{par} slice">'
            f'{body}</svg>')


def build():
    rng = random.Random('night-drive')
    srng = random.Random('night-drive-vector-stars')
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
        f'<style>{css()}</style>'
        + nested('xMaxYMax', gradients() + sun_layer())
        + nested('xMidYMax', floor() + mountains(rng))
        + nested('xMaxYMax', palm(W - 26, HORIZON + 8, 72, -12, rng) + palm(SUN_X - 54, HORIZON + 4, 48, 10, rng) + stars(srng, 'right') + sign())
        + nested('xMinYMax', stars(srng, 'left'), ' x="31%"')
        + '</svg>'
    )


def main():
    source = build()
    print(f'drive: {len(source)} characters')
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    with open(os.path.join(HERE, 'previews', 'scene.svg'), 'w') as fh:
        fh.write(source)
    # A local file always renders light, so the night preview forces the dark rules.
    dark = source.replace('@media (prefers-color-scheme: dark){', '@media all{')
    with open(os.path.join(HERE, 'previews', 'scene-dark.svg'), 'w') as fh:
        fh.write(dark.replace('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">',
                              '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" '
                              'style="background:#140d2b">', 1))
    out = os.path.join(MOD, 'looks', 'night-drive-vector', 'scenes')
    print('wrote', write_svgs(out, {'drive': source}))


if __name__ == '__main__':
    main()
