"""Night Transit: a small transit diagram in the top-right corner of the window.

Four lines in the theme's status inks (red danger, blue accent, yellow warning, green success),
drawn octilinear (only 0, 45 and 90 degrees) with round joins, station ticks and interchange
rings, over a faint river. The lines run off the top and right edges, and a radial mask fades
them out toward the transcript, so the map reads as a corner of a larger network. Two trains
crawl along the lines whose ends both leave the map, dwelling at each station, so a loop never
shows a jump. Station names are deploy-pipeline stops, for the dry humour in PRODUCT.md.

Code draws this one: a transit map is straight lines at fixed angles, which an image model
renders less exactly than a few dozen coordinates do. Day (white enamel) and night (midnight
enamel) are CSS classes switched by prefers-color-scheme.

    uv run python plugins/looks/art/night-transit/generate.py
"""

import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import write_svgs  # noqa: E402

# The shared canvas: 288 units are the window's height, so one unit is about 2 points in a
# typical window; pinned top-right (xMaxYMin) the map keeps its size in any window shape.
W, H = 1024, 288
# Where the map fades out: a circle around the top-right corner.
FADE_R0, FADE_R1 = 92, 150
LINE_W = 2.2
SCALE = 0.8
# Slow on purpose (Night Drive's lesson): about 3 units, 6 points, a second, 4 s at a station.
SPEED = 3.0
DWELL = 4.0

# class: (day, night)
COLOURS = {
    'red': ('#d0343a', '#ef5350'),
    'blue': ('#2563d9', '#4c8dff'),
    'yellow': ('#e0a400', '#f5c542'),
    'green': ('#24913f', '#43c16a'),
    'river': ('#d9e3f2', '#13254a'),
    'stop': ('#ffffff', '#eef2fb'),
    'ring': ('#0b1733', '#0a1530'),
    'label': ('#47546f', '#8f9bb8'),
    'hub': ('#0b1733', '#c3cce0'),
}

# Octilinear polylines; a line's first and last points sit outside the map or in the fade.
LINES = {
    'red': [(938, -8), (938, 22), (960, 44), (982, 66), (1032, 66)],
    'blue': [(1032, 4), (1000, 4), (960, 44), (960, 80)],
    'yellow': [(912, 44), (1032, 44)],
    'green': [(890, 96), (952, 96), (982, 66), (982, -8)],
}
# Stations: (x, y, lines through it, label, label anchor, label dx, dy).
STATIONS = [
    (938, 10, ['red'], 'REVIEW', 'end', -3.6, 1.2),
    (960, 44, ['red', 'blue', 'yellow'], 'MERGE CENTRAL', 'end', -5.2, 6.4),
    (982, 66, ['red', 'green'], 'STAGING', 'start', 4.6, 6.0),
    (1008, 66, ['red'], None, None, 0, 0),
    (982, 22, ['blue', 'green'], None, None, 0, 0),
    (982, 44, ['yellow', 'green'], None, None, 0, 0),
    (1008, 44, ['yellow'], None, None, 0, 0),
    (912, 44, ['yellow'], 'DRAFT', 'end', -3.6, 1.2),
    (960, 80, ['blue'], 'ROLLBACK', 'end', -3.6, 1.2),
    (1012, 4, ['blue'], None, None, 0, 0),
    (930, 96, ['green'], 'HOTFIX', 'middle', 0, 6.2),
    (982, 4, ['green'], None, None, 0, 0),
]
# Trains run on the lines that leave the map at both ends: the loop restarts off-canvas.
TRAINS = [('red', 0.30), ('green', 0.72)]


def css():
    day = ''.join(f'.f-{k}{{fill:{d}}}.s-{k}{{stroke:{d}}}' for k, (d, _) in COLOURS.items())
    night = ''.join(f'.f-{k}{{fill:{n}}}.s-{k}{{stroke:{n}}}' for k, (_, n) in COLOURS.items())
    return (
        f'{day}@media (prefers-color-scheme: dark){{{night}}}'
        '.lab{font:600 3.4px system-ui,-apple-system,"Helvetica Neue",sans-serif;letter-spacing:.45px}'
        '.hubl{font-weight:700}'
    )


def dist(a, b):
    return math.hypot(b[0] - a[0], b[1] - a[1])


def on_segment(p, a, b):
    return abs(dist(a, p) + dist(p, b) - dist(a, b)) < 1e-6


def route(name):
    """The line's polyline with its stations inserted in order: (point, is_station)."""
    pts = LINES[name]
    stops = [(s[0], s[1]) for s in STATIONS if name in s[2]]
    out = [(pts[0], False)]
    for a, b in zip(pts, pts[1:]):
        inner = sorted((p for p in stops if on_segment(p, a, b) and p != a and p != b), key=lambda p: dist(a, p))
        out += [(p, True) for p in inner]
        out.append((b, b in stops))
    return out


def fmt(v):
    """A coordinate or fraction with no trailing zeros: 938, 0.25, -22."""
    out = f'{v:.4f}'.rstrip('0').rstrip('.')
    return '0' if out == '-0' else out


def train(name, rest):
    """A train that runs the line's own path at SPEED and waits DWELL at each station, as SMIL
    animateMotion: keyPoints (fractions of the path's length) against keyTimes, calcMode linear,
    so a dwell is two key times at one key point and the train follows the line exactly.

    The group's transform parks it at a station, which is what shows when the desktop takes the
    animation out for reduced motion. animateMotion's offset is added after that transform, so
    the motion path is the line's path shifted by minus that station. `rest` (0-1 of the cycle)
    picks the station nearest that point of the loop and sets the begin offset."""
    r = route(name)
    events = []  # (time, distance along the line)
    t = d = 0.0
    events.append((t, d))
    for (a, _), (b, is_station) in zip(r, r[1:]):
        step = dist(a, b)
        t += step / SPEED
        d += step
        events.append((t, d))
        if is_station:
            t += DWELL
            events.append((t, d))
    total, length = t, d
    # The time each station is reached, from the route walk above.
    reached, t = [], 0.0
    for (a, _), (b, is_station) in zip(r, r[1:]):
        t += dist(a, b) / SPEED
        if is_station:
            reached.append((t, b))
            t += DWELL
    target = total * rest
    rx, ry = min(reached, key=lambda e: abs(e[0] - target))[1]
    path = 'M' + 'L'.join(f'{fmt(x - rx)} {fmt(y - ry)}' for x, y in LINES[name])
    key_times = ';'.join(fmt(tt / total) for tt, _ in events)
    key_points = ';'.join(fmt(dd / length) for _, dd in events)
    return (f'<g transform="translate({rx} {ry})">'
            f'<circle r="2.1" class="f-ring"/><circle r="1.5" class="f-stop"/><circle r=".75" class="f-{name}"/>'
            f'<animateMotion path="{path}" dur="{total:.1f}s" begin="{-total * rest:.1f}s" '
            f'repeatCount="indefinite" calcMode="linear" keyTimes="{key_times}" keyPoints="{key_points}"/>'
            '</g>')


def river():
    d = 'M1040 28C1010 34 996 52 972 58S930 70 912 92S880 118 860 124'
    return f'<path d="{d}" fill="none" class="s-river" stroke-width="9" stroke-linecap="round"/>'


def lines():
    out = []
    for name, pts in LINES.items():
        d = 'M' + 'L'.join(f'{x} {y}' for x, y in pts)
        out.append(f'<path d="{d}" fill="none" class="s-{name}" stroke-width="{LINE_W}" '
                   'stroke-linejoin="round" stroke-linecap="round"/>')
    return ''.join(out)


def stations():
    out = []
    for x, y, through, label, anchor, dx, dy in STATIONS:
        if len(through) > 1:
            r = 3.1 if label == 'MERGE CENTRAL' else 2.5
            out.append(f'<circle cx="{x}" cy="{y}" r="{r}" class="f-stop s-ring" stroke-width="1.1"/>')
        else:
            # A plain stop: a white dot on the line. Ticks 2.6 long on a 2.2 line read as squares.
            out.append(f'<circle cx="{x}" cy="{y}" r="1.05" class="f-stop"/>')
        if label:
            cls = 'lab f-hub hubl' if label == 'MERGE CENTRAL' else 'lab f-label'
            out.append(f'<text x="{x + dx}" y="{y + dy}" text-anchor="{anchor}" class="{cls}">{label}</text>')
    return ''.join(out)


def build():
    trains = [train(n, rest) for n, rest in TRAINS]
    mask = (
        '<defs>'
        f'<radialGradient id="fade" cx="{W}" cy="0" r="{FADE_R1}" gradientUnits="userSpaceOnUse">'
        f'<stop offset="{FADE_R0 / FADE_R1:.3f}" stop-color="#fff"/><stop offset="1" stop-color="#000"/>'
        '</radialGradient>'
        f'<mask id="corner" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">'
        f'<rect x="0" y="0" width="{W}" height="{H}" fill="url(#fade)"/></mask>'
        '</defs>'
    )
    # Drawn at full size above, shown at SCALE about the corner: at full size it reached 200
    # points down, behind the first lines of the transcript.
    corner = f'translate({W} 0) scale({SCALE}) translate({-W} 0)'
    body = mask + (f'<g mask="url(#corner)"><g transform="{corner}">{river()}{lines()}{stations()}'
                   f'{"".join(trains)}</g></g>')
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
        f'<style>{css()}</style>'
        f'<svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMin slice">{body}</svg>'
        '</svg>'
    )


def main():
    source = build()
    print(f'map: {len(source)} characters')
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    with open(os.path.join(HERE, 'previews', 'scene.svg'), 'w') as fh:
        fh.write(source.replace('height="100%">', 'height="100%" style="background:#eef1f6">', 1))
    # A local file always renders light, so the night preview forces the dark rules.
    dark = source.replace('@media (prefers-color-scheme: dark){', '@media all{')
    with open(os.path.join(HERE, 'previews', 'scene-dark.svg'), 'w') as fh:
        fh.write(dark.replace('height="100%">', 'height="100%" style="background:#0a1530">', 1))
    out = os.path.join(MOD, 'looks', 'night-transit', 'scenes')
    print('wrote', write_svgs(out, {'map': source}))


if __name__ == '__main__':
    main()
