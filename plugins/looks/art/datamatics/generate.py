"""Datamatics: a barcode field along the bottom of the window with a sine line through it, and a
small column of numbers in the top-right corner. Black and white only; the theme's status hues
are the only colour on screen.

Vector, since barcodes are crisp lines. Motion is a drift, never a flash: the field slides
left at 8 units a second, the sine at a different speed, the number column steps up one row
every second or so. The mod runs them while Claude works and holds them otherwise, without the
samples on the sine. While Claude waits for the person, a label under the numbers asks for input. Light mode is the inversion: black bars on white.

    python3 plugins/looks/art/datamatics/generate.py

It writes previews/scene{,-dark}.svg (not committed; `inkscape` renders them to PNG) and
looks/datamatics/scenes/field.svg.
"""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))
from pixelsvg import WAIT_CSS, WORK_CSS, delay_css, write_svgs  # noqa: E402

W, H = 1024, 288   # the shared canvas: 288 units are the window's height

# name: (light mode, dark mode)
COLOURS = {
    'bright': ('#000000', '#ffffff'),
    'mid': ('#5e5e5e', '#9c9c9c'),
    'dim': ('#b4b4b4', '#3f3f3f'),
    'label': ('#707070', '#8a8a8a'),
    'paper': ('#ffffff', '#000000'),   # on the label that asks for input
}

FIELD_TOP = 244          # the tallest bars start here
BAND_TOP = 262           # the strip's common top
FIELD_SPEED = 8.0        # units a second
SINE_Y, SINE_AMP, SINE_PERIOD = 250, 8.0, 341.0
SINE_SPEED = 12.0
ROW_STEP = 1.2           # seconds between the number column's steps
FONT = 'ui-monospace,SFMono-Regular,Menlo,monospace'


def n(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')


def bars(rng):
    """One canvas width of bars, as one path per tone. Short dim bars are most of the field;
    tall bright ones are rare, so the field reads as data rather than a solid band."""
    paths = {'dim': [], 'mid': [], 'bright': []}
    x = 0.0
    while x < W:
        # Density swells and thins along the field (a sum of two waves whose periods divide the
        # canvas, so the loop stays seamless): hairlines packed tight, then open stretches.
        dense = 0.5 + 0.5 * math.sin(2 * math.pi * x / (W / 3)) * math.sin(2 * math.pi * x / (W / 7) + 1)
        w = rng.choice((0.35, 0.35, 0.5, 0.5, 0.8, 1.2, 2.0))
        r = rng.random()
        # A common top, as a barcode strip has; only the rare bright bars rise above it. Bars of
        # every height read as an audio meter.
        if r < 0.6:
            tone, top = 'dim', BAND_TOP + 1
        elif r < 0.93:
            tone, top = 'mid', BAND_TOP
        else:
            tone, top = 'bright', rng.uniform(FIELD_TOP, BAND_TOP - 4)
        if x + w <= W:
            paths[tone].append(f'M{n(x)} {n(top)}h{n(w)}V{H}h-{n(w)}Z')
        x += w + rng.uniform(0.3, 0.9) + (1 - dense) * rng.choice((0, 0.6, 1.5, 3.5))
    return paths


def labels(rng):
    """Eight-digit numbers riding above the field every so often."""
    out = []
    for x in range(40, W, 172):
        digits = ''.join(rng.choice('0123456789') for _ in range(8))
        out.append(f'<text x="{x}" y="{FIELD_TOP - 4}" class="lab">{digits}</text>')
    return ''.join(out)


def field():
    """The field twice side by side, sliding left one canvas width per loop, so it repeats
    without a seam."""
    rng = random.Random('datamatics-field')
    p = bars(rng)
    body = ''.join(f'<path class="f-{tone}" d="{"".join(d)}"/>' for tone, d in p.items())
    body += labels(rng)
    return (f'<g class="field"><g>{body}</g><g transform="translate({W} 0)">{body}</g></g>')


def sine():
    """A sine line across two canvas widths with sample markers on it, drifting left. The
    markers show only while Claude works."""
    pts = []
    for i in range(0, 2 * W + 1, 4):
        pts.append(f'{i} {n(SINE_Y - SINE_AMP * math.sin(2 * math.pi * i / SINE_PERIOD))}')
    d = 'M' + 'L'.join(pts)
    marks = []
    for i in range(3):
        x = SINE_PERIOD * (i + 0.25)
        for off in (0, SINE_PERIOD * 3):
            if x + off <= 2 * W:
                y = SINE_Y - SINE_AMP * math.sin(2 * math.pi * x / SINE_PERIOD)
                marks.append(f'<rect x="{n(x + off - 1.4)}" y="{n(y - 1.4)}" width="2.8" height="2.8" class="f-bright"/>')
    return f'<g class="sine"><path d="{d}" class="wave"/><g class="work">{"".join(marks)}</g></g>'


def column():
    """Top-right: a column of numbers that steps up one row at a time, with a short barcode
    and a tick rule. Rows repeat so the loop has no seam."""
    rng = random.Random('datamatics-column')
    rows = [f'{rng.randrange(10**7, 10**8)}.{rng.randrange(1000, 9999)}' for _ in range(8)]
    x, y0, lh = W - 10, 16, 5.6
    shown = 6
    text = ''.join(f'<text x="{x}" y="{n(y0 + i * lh)}" class="num">{r}</text>'
                   for i, r in enumerate(rows + rows[:shown]))
    clip = (f'<clipPath id="c-col"><rect x="{W - 80}" y="{n(y0 - lh)}" width="80" '
            f'height="{n(shown * lh)}"/></clipPath>')
    code_rng = random.Random('datamatics-code')
    code, cx = [], W - 64.0
    while cx < W - 10:
        w = code_rng.choice((0.5, 0.5, 0.8, 1.3))
        code.append(f'M{n(cx)} 4h{n(w)}v6h-{n(w)}Z')
        cx += w + code_rng.choice((0.5, 0.8, 1.2))
    ticks = ''.join(f'M{n(W - 64 + i * 2.7)} {n(y0 + shown * lh - 2)}v{1.6 if i % 5 else 3}'
                    for i in range(21))
    return (f'<defs>{clip}</defs><path class="f-mid" d="{"".join(code)}"/>'
            f'<g clip-path="url(#c-col)"><g class="col">{text}</g></g>'
            f'<path d="{ticks}" class="tick"/>')


def request():
    """Under the column, while Claude waits for the person: an inverted label with a cursor. The
    cursor alone blinks, and slowly."""
    x, y = W - 64, 55
    return (f'<g class="wait"><rect x="{x}" y="{y}" width="54" height="9" class="f-bright"/>'
            f'<text x="{x + 3}" y="{y + 6}" class="ask f-paper">AWAITING INPUT</text>'
            f'<rect x="{x + 45.5}" y="{y + 2.4}" width="2.6" height="4.2" class="f-paper glow"/></g>')


def colour_css(i):
    c = {k: v[i] for k, v in COLOURS.items()}
    return (''.join(f'.f-{k}{{fill:{v}}}' for k, v in c.items()) +
            f'.wave{{stroke:{c["bright"]}}}.tick{{stroke:{c["mid"]}}}'
            f'.lab{{fill:{c["label"]}}}.num{{fill:{c["label"]}}}')


def static_css():
    rows = 8
    start = delay_css(0, True)
    return (
        WAIT_CSS + WORK_CSS +
        f'.ask{{font:600 4px {FONT};letter-spacing:.5px}}.glow{{animation:glow 1.6s {start} infinite}}'
        '@keyframes glow{0%,59.9%{opacity:1}60%,100%{opacity:0}}'
        f'.lab,.num{{font:500 3.6px {FONT};letter-spacing:.5px}}.num{{text-anchor:end}}'
        '.wave{fill:none;stroke-width:.6}.tick{fill:none;stroke-width:.5}'
        f'.field{{animation:field {W / FIELD_SPEED:g}s linear {start} infinite}}'
        f'@keyframes field{{to{{transform:translateX(-{W}px)}}}}'
        f'.sine{{animation:sine {SINE_PERIOD * 3 / SINE_SPEED:g}s linear {start} infinite}}'
        f'@keyframes sine{{to{{transform:translateX(-{n(SINE_PERIOD * 3)}px)}}}}'
        # One row up every ROW_STEP seconds, the step itself a short slide.
        f'.col{{animation:col {rows * ROW_STEP:g}s steps({rows}) {start} infinite}}'
        f'@keyframes col{{to{{transform:translateY(-{n(rows * 5.6)}px)}}}}'
    )


def build(mode=None):
    """The scene's source; mode 0 (light) or 1 (dark) pins one mode, for the previews."""
    if mode is None:
        colours = f'{colour_css(0)}@media (prefers-color-scheme: dark){{{colour_css(1)}}}'
    else:
        colours = colour_css(mode)
    bottom = (f'<svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">'
              f'{field()}{sine()}</svg>')
    top = (f'<svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMin slice">'
           f'{column()}{request()}</svg>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
            f'<style>{static_css()}{colours}</style>{bottom}{top}</svg>')


def main():
    source = build()
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    for mode, name, bg in ((0, 'scene.svg', '#f7f7f7'), (1, 'scene-dark.svg', '#000000')):
        s = build(mode).replace('width="100%" height="100%">',
                                f'width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="{bg}"/>', 1)
        with open(os.path.join(HERE, 'previews', name), 'w') as fh:
            fh.write(s)
    out = os.path.join(MOD, 'looks', 'datamatics', 'scenes')
    print(f'field: {len(source)} characters; wrote', write_svgs(out, {'field': source}))


if __name__ == '__main__':
    main()
