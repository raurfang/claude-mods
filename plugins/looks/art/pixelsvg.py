"""Pixel art as SVG for the looks' backdrop scenes: the parts every look's generator shares.

A scene is a few layers of art pixels, each a nested <svg> pinned to one side of the window.
Every colour becomes a CSS class, so dark mode restyles the classes instead of repeating paths,
and every pixel is a 1-pixel stroked run, since the desktop scrubs <image> out of an Svg.
"""

import json
import os

SVG_LIMIT = 131_072  # the desktop caps Svg.source at this many characters


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(round(max(0, min(255, v)))) for v in c)


class Layer:
    """A sparse pixel map, colours as #rrggbb, clipped to w x h."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = {}

    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[(x, y)] = c

    def paste(self, other, dx=0, dy=0):
        for (x, y), c in other.px.items():
            self.set(x + dx, y + dy, c)

    def outline(self, colour):
        edge = set()
        for (x, y) in self.px:
            for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if (x + ox, y + oy) not in self.px:
                    edge.add((x + ox, y + oy))
        for x, y in edge:
            self.set(x, y, colour)


def load(path):
    """A snapped asset: every opaque pixel, its own size."""
    from PIL import Image  # only loading needs Pillow; the vector look's generator runs without it

    im = Image.open(path).convert('RGBA')
    layer = Layer(im.width, im.height)
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a >= 128:
                layer.px[(x, y)] = hexc((r, g, b))
    return layer


def components(layer):
    """The 8-connected pieces of a sheet as (left x, layer), largest first."""
    left = set(layer.px)
    pieces = []
    while left:
        seed = left.pop()
        stack, cells = [seed], [seed]
        while stack:
            x, y = stack.pop()
            for ox in (-1, 0, 1):
                for oy in (-1, 0, 1):
                    n = (x + ox, y + oy)
                    if n in left:
                        left.remove(n)
                        stack.append(n)
                        cells.append(n)
        x0 = min(x for x, _ in cells)
        y0 = min(y for _, y in cells)
        piece = Layer(max(x for x, _ in cells) - x0 + 1, max(y for _, y in cells) - y0 + 1)
        for (x, y) in cells:
            piece.px[(x - x0, y - y0)] = layer.px[(x, y)]
        pieces.append((x0, piece))
    pieces.sort(key=lambda p: -len(p[1].px))
    return pieces


class Particle:
    """A small sprite with a CSS animation class. Its pixels sit at its resting place,
    which is what shows under reduced motion. mode 'd' or 'n' shows it in one mode only."""

    def __init__(self, anchor, cls, pixels, delay, inner=None, inner_delay=0.0, mode=None):
        self.anchor, self.cls, self.pixels, self.delay = anchor, cls, pixels, delay
        self.inner, self.inner_delay, self.mode = inner, inner_delay, mode

    def layer(self, w, h):
        out = Layer(w, h)
        for x, y, c in self.pixels:
            out.set(x, y, c)
        return out


def svg_paths(layer, classes):
    """The layer as SVG markup in art pixels: one stroked path per colour class, a horizontal
    1-pixel line per run."""
    runs = {}
    for (x, y), c in sorted(layer.px.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        rs = runs.setdefault(c, [])
        if rs and rs[-1][1] == y and rs[-1][0] + rs[-1][2] == x:
            rs[-1][2] += 1
        else:
            rs.append([x, y, 1])
    out = []
    for c, rs in sorted(runs.items()):
        d, cx, cy = [], None, None
        for sx, sy, n in rs:
            d.append(f'M{sx} {sy}.5h{n}' if cx is None else f'm{sx - cx} {sy - cy}h{n}')
            cx, cy = sx + n, sy
        out.append(f'<path class="{classes[c]}" d="{"".join(d).replace(" -", "-")}"/>')
    return ''.join(out)


# A scene that answers a click, or is drawn anew by the hour, carries TAP_CSS at the start of its
# motion rules. What has class
# `tap` shows after a click, what has class `rest` until one. The mod (hooks/lib/tap.ts) writes at
# the mark which of the two shows, and --t: how long the scene had run when it was drawn anew.
# Every delay subtracts --t, so a new drawing carries the motion on instead of starting it over.
# While Claude waits for the person, class `wait` shows as well and class `calm` goes; the scene moves on.
TAP_MARK = '/*tap*/'
TAP_CSS = f'svg{{--t:0s}}.tap{{display:none}}.wait{{display:none}}{TAP_MARK}'

# A scene that moves only while Claude works carries WORK_CSS there instead. The mod holds its
# motion at --t while Claude has nothing to do, and shows class `idle` in place of class `work`.
# Drawn without the mod, the scene moves.
WORK_MARK = '/*work*/'
WORK_CSS = f'svg{{--t:0s}}.idle{{display:none}}{WORK_MARK}'
# Such a scene also shows that Claude waits for the person. It puts this ahead of WORK_CSS, since what
# the mod writes at the mark has to win. The mod shows class `wait` then and lets class `glow` move
# on while the rest is held.
WAIT_CSS = '.wait{display:none}'


def delay_css(seconds, is_carried):
    return f'calc({seconds:g}s - var(--t))' if is_carried else f'{seconds:g}s'


def particle_svg(p, classes, w, h, is_carried=False):
    body = svg_paths(p.layer(w, h), classes)
    if p.inner:
        body = f'<g class="{p.inner}" style="animation-delay:{delay_css(p.inner_delay, is_carried)}">{body}</g>'
    body = f'<g class="{p.cls}" style="animation-delay:{delay_css(p.delay, is_carried)}">{body}</g>'
    return f'<g class="{p.mode}">{body}</g>' if p.mode else body


MODES = '.n{display:none}@media (prefers-color-scheme: dark){.d{display:none}.n{display:inline}}'


def assemble(groups, particles, motion, night_of, w, h):
    """The whole scene's SVG source.

    groups: (key, svg attributes, layer for both modes, day-only layer, night-only layer), in
    drawing order; the attributes pin the nested <svg> (viewBox, preserveAspectRatio, offset).
    night_of: the dark-mode colour of each colour; a colour mapped to itself keeps its class's
    day stroke at night.
    """
    layers = [layer for g in groups for layer in g[2:] if layer is not None]
    colours = sorted({c for layer in layers for c in layer.px.values()} |
                     {c for p in particles for _, _, c in p.pixels})
    classes = {c: f'c{i:x}' for i, c in enumerate(colours)}
    day_css = ''.join(f'.{classes[c]}{{stroke:{c}}}' for c in colours)
    night_css = ''.join(f'.{classes[c]}{{stroke:{night_of(c)}}}' for c in colours if night_of(c) != c)
    css = f'{MODES}{motion}{day_css}@media (prefers-color-scheme: dark){{{night_css}}}'
    parts = []
    for key, attrs, both, day, night in groups:
        body = svg_paths(both, classes) if both is not None else ''
        for mode, layer in (('d', day), ('n', night)):
            if layer is not None and layer.px:
                body += f'<g class="{mode}">{svg_paths(layer, classes)}</g>'
        body += ''.join(particle_svg(p, classes, w, h, TAP_MARK in motion or WORK_MARK in motion) for p in particles if p.anchor == key)
        parts.append(f'<svg{attrs}>{body}</svg>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" shape-rendering="crispEdges">'
            f'<style>{css}</style>{"".join(parts)}</svg>')


def write_svgs(folder, sources):
    """One <key>.svg per source in folder (a look's scenes/ folder), with no trailing newline.

    Run scripts/build-bundled.mjs afterwards to rebuild hooks/looks/bundled.generated.ts."""
    for key, source in sources.items():
        if len(source) > SVG_LIMIT:
            raise SystemExit(f'{key}: {len(source)} characters, over the {SVG_LIMIT} limit')
    os.makedirs(folder, exist_ok=True)
    names = []
    for key, source in sources.items():
        with open(os.path.join(folder, f'{key}.svg'), 'w') as fh:
            fh.write(source)
        names.append(f'{key}.svg')
    return ', '.join(names)
