"""Winter Cottage Painted: a snowed-in cottage in gouache, bottom right.

The cottage comes from an image model (prompts/), and a scene allows no raster, so it is cut from its
magenta ground, snapped to a palette and traced into paths. The snow, the smoke, the hills and the
light are drawn here. Dark mode darkens the same picture and leaves the windows lit. See ART.md.

    # once, from a new picture:
    uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \\
        python plugins/looks/art/winter-cottage-traced/generate.py --from painted.png
    # after that, the same line without --from

vtracer is pinned for the reasons in ../candy-console/generate.py.
"""

import io
import os
import random
import re
import sys

import numpy as np
import vtracer
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import TAP_CSS, delay_css, write_svgs  # noqa: E402

KEY = np.array([255, 0, 255], float)
ASSET_W = 920                   # traced large, so that steps of whole asset pixels do not show
LOOKS = {
    # snow, other: palette colours for the snow and for all else. area: the smallest patch kept, and
    # off: how far a curve may stray from the tracing, both in asset pixels. About 2.6 asset pixels
    # make one pixel of a Retina screen in a 1000 x 662 window.
    # hills: the drawn snow from far to near, by day and by night, matched to the picture's own.
    'painted': dict(look='winter-cottage-painted', snow=7, other=23, median=7, area=420, fine=80, off=3.4,
                    hills=(('#cdd5e9', '#343c68'), ('#d9ddf0', '#404878'), ('#e9e6f5', '#525a8c'), ('#cfd0eb', '#474f80'))),
}
W, H = 640, 360                 # scene units; 360 are the window's height
# Right of x = 544 the message box leaves a 1000 x 662 window free, so the cottage is 95 wide.
ART_W, ART_X = 95, 543.5
ART_FOOT = 341                  # where the picture is cut, under the drawn drift in front
CUT = 0.9                       # the picture's mound ends in a rounded rim: only this much is used
DUSK = '#626897'                # what the night multiplies the unlit picture by


def asset(kind):
    return os.path.join(HERE, 'assets', f'{kind}.png')


def prepare(kind, raw):
    """The cottage cropped and shrunk, its key and the key's fringe gone, snapped to a fitted palette."""
    im = Image.open(raw).convert('RGB')
    a = np.asarray(im, float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # How much key is in a pixel: snow and logs never have both red and blue far over green.
    key = np.clip((np.minimum(r, b) - g - 24) / 120, 0, 1)
    ys, xs = np.nonzero(key < 0.5)
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    mask = Image.fromarray(((key < 0.35) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
    # Colour from well inside bleeds out over the fringe, so no edge keeps a pink tint.
    solid = np.asarray(mask) > 0
    fill = a.copy()
    for _ in range(10):
        near = np.zeros_like(fill)
        count = np.zeros(solid.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(solid, (dy, dx), (0, 1))
            near += np.roll(fill, (dy, dx), (0, 1)) * s[..., None]
            count += s
        grow = ~solid & (count > 0)
        fill[grow] = near[grow] / count[grow][:, None]
        solid = solid | grow
    box = (box[0], box[1], box[2], box[1] + round((box[3] - box[1]) * CUT))
    size = (ASSET_W, round((box[3] - box[1]) * ASSET_W / (box[2] - box[0])))
    small = Image.fromarray(fill.astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)
    alpha = Image.fromarray(((key < 0.5) * 255).astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)
    a = np.asarray(small.filter(ImageFilter.MedianFilter(LOOKS[kind]['median'])), float)
    inside = np.asarray(alpha) > 127
    # The snow fills half the picture, so one palette for all would leave the lantern and wreath none.
    is_snow = (a[..., 2] >= a[..., 0] - 26) & (a.mean(-1) > 170)
    pal = np.concatenate([fit(a[inside & is_snow], LOOKS[kind]['snow']), fit(a[inside & ~is_snow], LOOKS[kind]['other'])])
    out = pal[((a[:, :, None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)].astype(np.uint8)
    os.makedirs(os.path.dirname(asset(kind)), exist_ok=True)
    out = Image.fromarray(out).filter(ImageFilter.ModeFilter(5))
    out.putalpha(alpha.point(lambda v: 255 if v > 127 else 0))
    out.save(asset(kind))


def fit(pixels, n):
    im = Image.fromarray(pixels.astype(np.uint8)[None])
    pal = im.quantize(colors=n, method=Image.Quantize.MEDIANCUT, kmeans=6, dither=Image.Dither.NONE).getpalette()[:3 * n]
    return np.array(pal, float).reshape(-1, 3)


def simplify(points, off):
    """Douglas and Peucker: the fewest of the points that stay within `off` of all of them."""
    keep = np.zeros(len(points), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        p, q, mid = points[a], points[b], points[a + 1:b]
        d = q - p
        length = np.hypot(*d)
        far = (np.abs(d[0] * (mid[:, 1] - p[1]) - d[1] * (mid[:, 0] - p[0])) / length if length > 0
               else np.hypot(*(mid - p).T))
        k = int(far.argmax())
        if far[k] > off:
            keep[a + 1 + k] = True
            stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return points[keep]


def curve(points, off):
    """A closed outline as smooth path data: a curve through the middle of each side, a real corner
    where the outline turns sharply. Relative whole numbers keep it short. None if nothing is left."""
    ring = points[:-1] if np.allclose(points[0], points[-1]) else points
    if len(ring) < 4:
        return None
    # Start at the point farthest from the first one, so the seam falls on a real vertex.
    ring = np.roll(ring, -int(np.hypot(*(ring - ring[0]).T).argmax()), 0)
    ring = simplify(np.concatenate([ring, ring[:1]]), off)[:-1]
    if len(ring) < 3:
        return None
    before, after = np.roll(ring, 1, 0), np.roll(ring, -1, 0)
    mids = np.rint((ring + after) / 2).astype(int)
    corners = np.rint(ring).astype(int)
    start = mids[-1]
    out, at = [f'M{start[0]} {start[1]}'], start
    for v, m, b, a in zip(corners, mids, before, after):
        u, w = v - b, a - v
        cos = (u @ w) / max(1e-6, np.hypot(*u) * np.hypot(*w))
        c, e = v - at, m - at
        if cos < 0.1:
            out.append(f'l{c[0]} {c[1]} {e[0] - c[0]} {e[1] - c[1]}')
        else:
            out.append(f'q{c[0]} {c[1]} {e[0]} {e[1]}')
        at = m
    return ''.join(out).replace(' -', '-') + 'z'


def outlines(image, off, area, order='stacked', fine=None, near=None):
    """Every patch of an RGB image, large ones under small ones: (path data, colour).
    Inside the box `near`, patches down to `fine` stay."""
    buf = io.BytesIO()
    image.save(buf, 'png')
    svg = vtracer.convert_raw_image_to_svg(
        buf.getvalue(), img_format='png', colormode='color', hierarchical=order, mode='polygon',
        filter_speckle=max(1, round((fine or area) ** 0.5)), color_precision=8, layer_difference=2, path_precision=0)
    found = []
    for d, colour, dx, dy in re.findall(
            r'<path d="([^"]+)" fill="(#[0-9A-Fa-f]{6})" transform="translate\((-?[\d.]+),(-?[\d.]+)\)"', svg):
        parts = []
        for ring in re.findall(r'M([^MZz]+)', d):
            points = np.array(re.findall(r'-?[\d.]+', ring), float).reshape(-1, 2) + (float(dx), float(dy))
            x, y = points.T
            is_near = near and near[0] < x.mean() < near[2] and near[1] < y.mean() < near[3]
            if abs(x @ np.roll(y, 1) - y @ np.roll(x, 1)) / 2 >= (fine if is_near else area):
                parts.append(curve(points, off))
        if any(parts):
            found.append((''.join(p for p in parts if p), colour.lower()))
    return found


def by_door(w, h):
    """The box with the lantern and the wreath, whichever side of the door the lantern hangs."""
    return w * 0.3, h * 0.42, w * 0.6, h * 0.8


def trace(kind):
    """The cottage's silhouette as one path, and its patches."""
    o, im = LOOKS[kind], Image.open(asset(kind))
    alpha = np.asarray(im.getchannel('A')) > 0
    shape = Image.fromarray(np.where(alpha[..., None], 0, 255).astype(np.uint8).repeat(3, 2))
    body = ''.join(d for d, c in outlines(shape, 1.0, 400, 'cutout') if c < '#80')
    return body, outlines(im.convert('RGB'), o['off'], o['area'], fine=o['fine'], near=by_door(im.width, im.height))


def lit(kind):
    """What gives light: its outline as path data, and each window or lantern as (x, y, reach)."""
    im = Image.open(asset(kind))
    a = np.asarray(im.convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    glass = (r > 244) & (g > 150) & (b < 110) & (np.asarray(im.getchannel('A')) > 0)
    # Close the bars between the panes, then take the pieces.
    whole = Image.fromarray((glass * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.MinFilter(11))
    left, spots = np.asarray(whole) > 127, []
    left = left.copy()
    while left.any():
        stack = [tuple(np.argwhere(left)[0])]
        left[stack[0]] = False
        cells = []
        while stack:
            y, x = stack.pop()
            cells.append((x, y))
            for q in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= q[0] < left.shape[0] and 0 <= q[1] < left.shape[1] and left[q]:
                    left[q] = False
                    stack.append(q)
        if len(cells) > 500:
            c = np.array(cells)
            spots.append(tuple(int(v) for v in (*(c.min(0) + c.max(0)) // 2, (c.max(0) - c.min(0)).max())))
    mask = Image.fromarray(np.where(glass[..., None], 0, 255).astype(np.uint8).repeat(3, 2))
    return ''.join(d for d, c in outlines(mask, 1.2, 60, 'cutout') if c < '#80'), spots


# ---------------------------------------------------------------- drawn parts

def wave(seed, step, size):
    """A slow line over the scene: points every `step`, up to `size` off zero."""
    rng = random.Random(seed)
    return [(x, rng.uniform(-size, size)) for x in range(-step, W + 2 * step, step)]


def hill(seed, y, step, size, lean=0.0):
    points = [(x, round(y + dy + lean * (x - W / 2) / W, 1)) for x, dy in wave(seed, step, size)]
    d = f'M{points[0][0]} {points[0][1]:g}'
    for (x, y0), (nx, ny) in zip(points[1:], points[2:]):
        d += f'Q{x} {y0:g} {(x + nx) / 2:g} {(y0 + ny) / 2:.1f}'
    return d + f'V{H + 4}H{points[0][0]}z'


def forest(seed, y, low, high, gap):
    """A row of far pines as one path: three tiers of boughs, in relative whole numbers."""
    rng = random.Random(seed)
    d, x = [], -6
    while x < W + 6:
        h = round(rng.uniform(low, high) / 3) * 3
        t = h // 3
        a, b, c = (round(h * f * rng.uniform(0.92, 1.08)) for f in (0.16, 0.25, 0.34))
        in1, in2 = a // 2, b // 2
        d.append(f'M{x} {y - h}q1 {t - 1} {a} {t}h{in1 - a}q2 {t - 1} {b - in1} {t}h{in2 - b}q2 {t - 1} {c - in2} {t}'
                 f'h{-2 * c}q{c - in2 - 2}-1 {c - in2}-{t}h{in2 - b}q{b - in1 - 2}-1 {b - in1}-{t}h{in1 - a}q{a - 1}-1 {a}-{t}z')
        x += round(rng.uniform(gap * 0.6, gap * 1.4))
    return ''.join(d).replace(' -', '-')


# name, seconds to fall, flakes, width: far flakes behind the cottage.
SHEETS = (('w1', 130, 100, 1.0), ('w2', 98, 70, 1.5), ('w3', 74, 46, 2.1), ('w4', 58, 22, 3.0))
STEPS = 12                      # drawings a second: snow this slow gains nothing from more


def flakes(name, count, width):
    """A sheet of snow, twice, one canvas height apart: dots as stroke ends, thin over the transcript."""
    rng = random.Random(f'snow{name}')
    spots = []
    while len(spots) < count:
        x, y = rng.randrange(2, W - 2), rng.randrange(H)
        keep = 1 if x > 536 else 0.5 if x < 190 else 0.36 if width < 2 else 0.12
        if rng.random() < keep and all(abs(x - a) + abs(y - b) > 13 for a, b in spots):
            spots.append((x, y))
    return ''.join(f'M{x} {y - up}h0' for up in (0, H) for x, y in sorted(spots))


PUFFS, SMOKE_T, RISE = 15, 27, 118
CALL = 2.8                      # seconds from one swell of the lantern to the next, while Claude waits
# How far up: aside, size, how thick.
STREAM = ((0, 0, 0.4, 0), (0.05, 0.5, 0.6, 0.8), (0.28, 3, 1.05, 0.62), (0.55, -2, 1.6, 0.38), (0.8, -7, 2.1, 0.16), (1, -14, 2.5, 0))


def stream(at):
    for (a, *p), (b, *q) in zip(STREAM, STREAM[1:]):
        if at <= b:
            f = (at - a) / (b - a)
            return [round(u + (v - u) * f, 2) for u, v in zip(p, q)]


def look(at):
    x, size, thick = stream(at)
    return f'transform:translate({x:g}px,{-RISE * at:.1f}px) scale({size:g});opacity:{thick:g}'


def motion():
    still = f';animation-delay:{delay_css(0, True)}'   # carried over a new drawing (hooks/lib/tap.ts)
    css = [TAP_CSS, '.f{fill:none;stroke:#fff;stroke-linecap:round}']
    for name, seconds, _, width in SHEETS:
        css.append(f'.{name}{{stroke-width:{width:g};animation:fall {seconds}s steps({seconds * STEPS}) infinite{still}}}')
    css.append(f'@keyframes fall{{to{{transform:translate(0,{H}px)}}}}')
    css.append(f'.dr{{animation:dr 13s ease-in-out infinite alternate{still}}}' '@keyframes dr{from{transform:translate(-4px,0)}to{transform:translate(4px,0)}}')
    css.append(f'@keyframes rise{{{"".join(f"{at * 100:g}%{{{look(at)}}}" for at, *_ in STREAM)}}}')
    for i in range(PUFFS):      # where each puff rests under Reduce Motion, then its place in the stream
        css.append(f'.p{i}{{{look(i / PUFFS + 0.03)};animation:rise {SMOKE_T}s linear infinite;animation-delay:{delay_css(-SMOKE_T * i / PUFFS, True)}}}')
    css.append(f'.fl{{animation:fl 9s ease-in-out infinite{still}}}' '@keyframes fl{0%,40%,70%,100%{opacity:1}30%{opacity:.82}55%{opacity:.9}84%{opacity:.78}}')
    # While Claude waits for the person the lantern swells and sinks, never so far that it looks as always.
    css.append(f'.call{{animation:call {CALL}s ease-in-out infinite{still}}}' '@keyframes call{0%,100%{opacity:.35}50%{opacity:1}}')
    return ''.join(css)


def light(kind, w, h):
    """What dark mode adds. A map of the light lies just above the picture, dusk where none falls; the
    filter slides it over the picture and multiplies it in, inside the picture's own edge."""
    glass, spots = lit(kind)
    up = h + 200                # clear of the pool before the door, which reaches below the picture
    box = f'x="0" y="0" width="{w}" height="{h}"'
    pools = ''.join(f'<circle cx="{x}" cy="{y}" r="{95 + reach * 0.9:.0f}" fill="url(#pool)"/>' for x, y, reach in spots)
    # The light that falls out on the snow before the door.
    pools += f'<ellipse cx="{w * 0.5:.0f}" cy="{h * 0.97:.0f}" rx="{w * 0.36:.0f}" ry="{h * 0.15:.0f}" fill="url(#pool)"/>'
    bloom = ''.join(f'<circle cx="{x}" cy="{y}" r="{70 + reach:.0f}" fill="url(#bloom)"/>' for x, y, reach in spots)
    defs = ('<radialGradient id="pool"><stop offset="0" stop-color="#fff0d4" stop-opacity=".95"/>'
            '<stop offset=".45" stop-color="#ffc98a" stop-opacity=".6"/><stop offset="1" stop-color="#c98a7a" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="bloom"><stop offset="0" stop-color="#ffc861" stop-opacity=".34"/>'
            '<stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="flare"><stop offset="0" stop-color="#fff6d2"/><stop offset=".14" stop-color="#ffd873" stop-opacity=".95"/>'
            '<stop offset=".45" stop-color="#ffb13d" stop-opacity=".5"/><stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>'
            f'<filter id="night" filterUnits="userSpaceOnUse" x="0" y="-{up}" width="{w}" height="{h + up}" '
            f'color-interpolation-filters="sRGB"><feOffset dy="{up}" result="light"/>'
            '<feBlend in="SourceGraphic" in2="light" mode="multiply"/>'
            f'<feComposite {box} operator="in" in2="SourceAlpha"/></filter>')
    light_map = (f'<g class="n" transform="translate(0 -{up})"><rect {box} fill="{DUSK}"/>{pools}'
                 f'<path fill="#fff" d="{glass}"/></g>')
    x0, y0, x1, y1 = by_door(w, h)
    (x, y, _), = [spot for spot in spots if x0 < spot[0] < x1 and y0 < spot[1] < y1]    # the lantern alone
    flare = f'<g class="wait"><circle class="call" cx="{x}" cy="{y}" r="190" fill="url(#flare)"/></g>'
    return defs, light_map, f'<g class="n"><g class="fl">{bloom}</g></g>{flare}'


def chimney(kind):
    """The middle of the chimney's cap, in asset pixels: the top of what stands in the right third."""
    alpha = np.asarray(Image.open(asset(kind)).getchannel('A')) > 0
    x0 = int(alpha.shape[1] * 0.6)
    tops = np.where(alpha[:, x0:].any(0), alpha[:, x0:].argmax(0), alpha.shape[0])
    high = np.nonzero(tops <= tops.min() + 14)[0]
    return x0 + (high.min() + high.max()) / 2, float(tops.min())


def build(kind):
    o = LOOKS[kind]
    shape, patches = trace(kind)
    w, h = Image.open(asset(kind)).size
    k = ART_W / w
    x0, y0 = ART_X, ART_FOOT - h * k
    colours = {c: f'k{i:x}' for i, c in enumerate(sorted({c for _, c in patches}))}
    defs, light_map, bloom = light(kind, w, h)
    cx, cy = chimney(kind)
    far, mid, near, rim = o['hills']
    pairs = {'h0': far, 'h1': mid, 'h2': near, 'h3': rim, 't0': ('#ced6e6', '#20223d'), 't1': ('#bfcade', '#282b4b')}
    css = ''.join(f'.{c}{{fill:{v}}}' for v, c in colours.items())
    css += ''.join(f'.{c}{{fill:{day}}}' for c, (day, _) in pairs.items())
    css += '.g1{stop-color:#fff}.f{stroke-opacity:.95}.w1,.w2{stroke-opacity:.62}.n{display:none}' + motion()
    css += ('@media (prefers-color-scheme: dark){.n{display:inline}.art{filter:url(#night)}.g1{stop-color:#8088b4}'
            '.f{stroke:#cfd8f4;stroke-opacity:.85}.w1,.w2{stroke:#8f9ac8;stroke-opacity:.5}'
            + ''.join(f'.{c}{{fill:{night}}}' for c, (_, night) in pairs.items()) + '}')

    def snow(i):
        name, _, count, width = SHEETS[i]
        return f'<g class="dr" style="animation-delay:{delay_css(-3.7 * i, True)}"><path class="f {name}" d="{flakes(name, count, width)}"/></g>'
    rng = random.Random('puffs')          # no two alike, or the stream reads as a string of beads
    puffs = ''.join(f'<circle class="p{i}" cx="{rng.uniform(-2.6, 2.6):.1f}" cy="{rng.uniform(-2, 2):.1f}" '
                    f'r="{rng.uniform(4.8, 7.6):.1f}" fill="url(#smoke)"/>' for i in range(PUFFS))
    foot = ART_FOOT - 5
    drift = f'M{x0 - 40:g} {H + 4}V{foot + 9}Q{x0 - 8:g} {foot + 3} {x0 + 14:g} {foot + 1.5}T{x0 + 52:g} {foot + 3.5}T{W + 6} {foot}V{H + 4}z'
    scene = (
        snow(0) + snow(1)
        + f'<path class="t0" d="{forest("far", 322, 26, 46, 15)}"/><path class="t1" d="{forest("near", 330, 18, 34, 14)}"/>'
        + f'<path class="h0" d="{hill("a", 322, 70, 5)}"/><path class="h1" d="{hill("b", 332, 90, 4)}"/>'
        + f'<g transform="translate({x0 + cx * k:.1f} {y0 + cy * k + 1:.1f})">{puffs}</g>'
        + f'<g transform="translate({x0:g} {y0:.2f}) scale({k:.5f})"><g class="art"><g clip-path="url(#cut)">'
        + ''.join(f'<path class="{colours[c]}" d="{d}"/>' for d, c in patches)
        + f'</g>{light_map}</g>{bloom}</g>'
        + f'<path class="h2" d="{drift}"/><path class="h3" d="{hill("c", 352, 80, 3)}"/>'
        + snow(2) + snow(3))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
            f'<style>{css}</style><svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMax slice">'
            f'<defs><clipPath id="cut"><path d="{shape}"/></clipPath>{defs}<radialGradient id="smoke">'
            '<stop class="g1" offset="0" stop-opacity=".95"/><stop class="g1" offset=".5" stop-opacity=".6"/>'
            f'<stop class="g1" offset="1" stop-opacity="0"/></radialGradient></defs>{scene}</svg></svg>')


def main():
    if '--from' in sys.argv:
        at = sys.argv.index('--from')
        for i, kind in enumerate(LOOKS):
            prepare(kind, sys.argv[at + 1 + i])
    for kind, o in LOOKS.items():
        source = build(kind)
        print(f'{kind}: {len(source)} characters, light at {lit(kind)[1]}')
        write_svgs(os.path.join(MOD, 'looks', o['look'], 'scenes'), {'cottage': source})


if __name__ == '__main__':
    main()
