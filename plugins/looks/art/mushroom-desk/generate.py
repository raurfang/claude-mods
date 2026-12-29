"""Mushroom Desk: a desk by a window that looks out on a village, bottom right.

The window, the lamp, the book and the cup come from an image model (prompts/). A scene allows no
raster, so they are cut from their magenta ground and from the painted desk, snapped to a palette and
traced into paths. The desk, the light, the steam and the night are drawn here. See ART.md.

    # once, from a new picture:
    uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \\
        python plugins/looks/art/mushroom-desk/generate.py --from picture.png
    # after that, the same line without --from

The tracing is winter-cottage-traced's.
"""

import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [os.path.dirname(HERE), os.path.join(os.path.dirname(HERE), 'winter-cottage-traced')]

from generate import fit, outlines  # noqa: E402
from pixelsvg import WAIT_CSS, write_svgs  # noqa: E402

ASSET = os.path.join(HERE, 'assets', 'desk.png')
ASSET_W = 900                   # traced large, so that steps of whole asset pixels do not show
AREA, FINE, OFF = 1900, 170, 4.0  # smallest patch kept, the same inside the panes, how far a curve may stray
W, H = 640, 360                 # scene units; 360 are the window's height
# Right of x = 544 the message box leaves a 1000 x 662 window free.
ART_W, ART_X, ART_FOOT = 94, 545, 343.5
BACK, FRONT = 330.5, 347        # the desk's back and front edge
DUSK, OUTSIDE = '#6a6a94', '#4c5fae'  # what the night multiplies the room and the view by

# Places in the asset as shares of its width, from its top left corner.
PANES = (0.180, 0.180, 0.822, 0.937)
CAP = (0.215, 0.925)            # the middle of the lamp's cap
CUP = (0.742, 1.155)            # the middle of the coffee
# In the picture as it came, as shares of its width and height.
PAGES = ((0.360, 0.803), (0.452, 0.774), (0.452, 0.818), (0.360, 0.850))
HOUSES = ((0.348, 0.707, 0.050, 0.060), (0.572, 0.757, 0.030, 0.035), (0.645, 0.665, 0.028, 0.032), (0.592, 0.508, 0.026, 0.024))


def grown(mask, by):
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(by))) > 127


def reached(free, seeds):
    """The part of `free` connected to the seeds."""
    im = Image.fromarray((free * 255).astype(np.uint8)).copy()  # a view of an array takes no fill
    for seed in seeds:
        if im.getpixel(seed) == 255:
            ImageDraw.floodfill(im, seed, 128)
    return np.asarray(im) == 128


def prepare(raw):
    """The group without its magenta and its desk, shrunk and snapped to a fitted palette."""
    a = np.asarray(Image.open(raw).convert('RGB'), float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h, w = r.shape
    key = (np.minimum(r, b) - g) > 45
    # The desk: wood reached from the canvas edges, which the objects' dark outlines stop.
    top = int(h * 0.788)
    wood = (r > 128) & (r - b > 118) & (g < r * 0.74)  # cream and gold have more green or more blue
    wood[:top] = False
    seeds = [(x, y) for y in range(top + 4, h, 6) for x in (1, w - 2)] + [(x, h - 2) for x in range(0, w, 6)]
    desk = grown(reached(wood, seeds), 5)
    desk[int(h * 0.872):] = True
    # The book's pages have the wood's own colours.
    pages = Image.new('1', (w, h))
    ImageDraw.Draw(pages).polygon([(x * w, y * h) for x, y in PAGES], fill=1)
    solid = ~grown(key, 3) & (~desk | np.asarray(pages))
    # The two pieces that count, from a point inside each. Thinned first, so that the painted line of
    # the desk's back edge and the grain fall off.
    thin = ~grown(~solid, 11)
    solid &= grown(reached(thin, [(int(w * 0.26), int(h * 0.57)), (int(w * 0.70), int(h * 0.75))]), 13)
    fill, known = a.copy(), solid.copy()
    for _ in range(8):          # colour from inside bleeds out over the fringe
        near, count = np.zeros_like(fill), np.zeros(known.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(known, (dy, dx), (0, 1))
            near += np.roll(fill, (dy, dx), (0, 1)) * s[..., None]
            count += s
        grow = ~known & (count > 0)
        fill[grow] = near[grow] / count[grow][:, None]
        known |= grow
    ys, xs = np.nonzero(solid)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    size = (ASSET_W, round((box[3] - box[1]) * ASSET_W / (box[2] - box[0])))
    small = Image.fromarray(fill.astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)
    alpha = Image.fromarray((solid * 255).astype(np.uint8)).crop(box).resize(size, Image.LANCZOS)
    a = np.asarray(small.filter(ImageFilter.MedianFilter(7)), float)
    inside = np.asarray(alpha) > 127
    x0, y0, x1, y1 = (int(v * ASSET_W) for v in PANES)
    view = np.zeros_like(inside)
    view[y0:y1, x0:x1] = True
    # The view has its own colours: one palette for all would leave the sky two and the village none.
    pal = np.concatenate([fit(a[inside & view], 17), fit(a[inside & ~view], 19)])
    out = pal[((a[:, :, None] - pal[None, None]) ** 2).sum(-1).argmin(-1)].astype(np.uint8)
    out = Image.fromarray(out).filter(ImageFilter.ModeFilter(7))
    out.putalpha(alpha.point(lambda v: 255 if v > 127 else 0))
    os.makedirs(os.path.dirname(ASSET), exist_ok=True)
    out.save(ASSET)


def trace():
    im = Image.open(ASSET)
    alpha = np.asarray(im.getchannel('A')) > 0
    shape = Image.fromarray(np.where(alpha[..., None], 0, 255).astype(np.uint8).repeat(3, 2))
    body = ''.join(d for d, c in outlines(shape, 1.0, 400, 'cutout') if c < '#80')
    return body, outlines(im.convert('RGB'), OFF, AREA, fine=FINE, near=tuple(v * im.width for v in PANES))


def at(name, seconds, share):
    """The delay that starts a loop part-way, less the time the scene has run (hooks/lib/tap.ts)."""
    return f'animation-delay:calc({-seconds * share:.1f}s - var(--t))'


PUFFS, STEAM_T, RISE = 10, 10, 36
BREATH = 3.6                    # seconds from dim to bright and back, while Claude waits
# How far up: aside, size, how thick.
STREAM = ((0, 0, 0.6, 0), (0.15, 0.8, 0.85, 0.5), (0.45, -2.2, 1.2, 0.36), (0.75, 1.6, 1.6, 0.16), (1, -1, 2, 0))


def puff(share):
    for (a, *p), (b, *q) in zip(STREAM, STREAM[1:]):
        if share <= b:
            f = (share - a) / (b - a)
            x, size, thick = (u + (v - u) * f for u, v in zip(p, q))
            return f'transform:translate({x:.2f}px,{-RISE * share:.1f}px) scale({size:.2f});opacity:{thick:.2f}'


def motion():
    css = [f'.p{{animation:rise {STEAM_T}s linear infinite}}@keyframes rise{{{"".join(f"{s[0] * 100:g}%{{{puff(s[0])}}}" for s in STREAM)}}}']
    css += [f'.r{i}{{{puff(i / PUFFS + 0.06)}}}' for i in range(PUFFS)]
    css.append('.gl{animation:gl 7s ease-in-out infinite}@keyframes gl{0%,100%{opacity:1}50%{opacity:.84}}')
    css.append('.ff{animation:ff 11s ease-in-out infinite}@keyframes ff{0%,100%{transform:translate(0,0);opacity:.2}25%{transform:translate(14px,-16px);opacity:1}'
               '50%{transform:translate(26px,-4px);opacity:.3}75%{transform:translate(10px,10px);opacity:1}}')
    # While Claude waits for the person the lamp breathes, never so dim that it looks out. The light
    # inside the picture stays out: it would run the night's filter over the whole picture for every step.
    css.append(f'.glow{{animation:glow {BREATH}s ease-in-out infinite;{at("glow", BREATH, 0)}}}@keyframes glow{{0%,100%{{opacity:.4}}50%{{opacity:1}}}}')
    return ''.join(css)


def arch(grow=0):
    x0, y0, x1, y1 = (v * ASSET_W for v in PANES)
    x0, y0, x1, y1 = x0 - grow, y0 - grow, x1 + grow, y1 + grow
    r = (x1 - x0) / 2
    return f'M{x0:.0f} {y1:.0f}V{y0 + r:.0f}A{r:.0f} {r:.0f} 0 0 1 {x1:.0f} {y0 + r:.0f}V{y1:.0f}z'


def night(w, h):
    """What dark mode adds. A map of the light lies above the picture, outside the scene; the filter
    slides it down over the picture and multiplies it in, inside the picture's own edge."""
    up = h + 260
    cx, cy, x, y = CAP[0] * w, CAP[1] * w, CUP[0] * w, CUP[1] * w
    box = f'x="0" y="0" width="{w}" height="{h}"'
    lights = ''.join(f'<rect x="{(a - c / 2) * w:.0f}" y="{(b - d / 2) * w:.0f}" width="{c * w:.0f}" height="{d * w:.0f}"/>' for a, b, c, d in HOUSES)
    defs = (
        '<radialGradient id="pool"><stop offset="0" stop-color="#fff6e2"/><stop offset=".4" stop-color="#ffd9a0" stop-opacity=".8"/>'
        '<stop offset="1" stop-color="#d79a72" stop-opacity="0"/></radialGradient>'
        '<radialGradient id="glow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".62"/><stop offset=".45" stop-color="#ffb14d" stop-opacity=".25"/>'
        '<stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>'
        f'<filter id="night" filterUnits="userSpaceOnUse" x="0" y="-{up}" width="{w}" height="{h + up}" color-interpolation-filters="sRGB">'
        f'<feOffset dy="{up}" result="light"/><feBlend in="SourceGraphic" in2="light" mode="multiply"/>'
        f'<feComposite {box} operator="in" in2="SourceAlpha"/></filter>')
    light_map = (
        f'<g class="n" transform="translate(0 -{up})"><rect {box} fill="{DUSK}"/>'
        f'<g class="work"><circle cx="{cx:.0f}" cy="{cy + 60:.0f}" r="560" fill="url(#pool)"/><ellipse cx="{x:.0f}" cy="{y + 60:.0f}" rx="260" ry="190" fill="url(#pool)" opacity=".5"/></g>'
        f'<path d="{arch()}" fill="{OUTSIDE}"/><g fill="#fff">{lights}</g>'
        # The lamp stands before the panes, so its light comes last.
        f'<ellipse class="work" cx="{cx:.0f}" cy="{cy:.0f}" rx="205" ry="150" fill="url(#pool)"/></g>')
    rng = random.Random('stars')
    stars = ''.join(f'<circle cx="{sx * w:.0f}" cy="{sy * w:.0f}" r="{rng.choice((3, 4, 5))}"/>' for sx, sy in
                    ((0.31, 0.30), (0.42, 0.24), (0.25, 0.41), (0.45, 0.37), (0.55, 0.25), (0.62, 0.33), (0.35, 0.46), (0.545, 0.42)))
    panes = ''.join(f'<g transform="translate({(a - c / 2) * w:.0f} {(b - d / 2) * w:.0f})"><rect width="{c * w:.0f}" height="{d * w:.0f}" fill="#ffc954"/>'
                    f'<path d="M{c * w / 2:.0f} 0v{d * w:.0f}M0 {d * w / 2:.0f}h{c * w:.0f}" stroke="#7a4420" stroke-width="3"/></g>' for a, b, c, d in HOUSES)
    flies = ''.join(f'<circle class="ff" style="{at("ff", 11, i / 5)}" cx="{fx * w:.0f}" cy="{fy * w:.0f}" r="5"/>'
                    for i, (fx, fy) in enumerate(((0.60, 0.88), (0.69, 0.80), (0.76, 0.88), (0.45, 0.87), (0.56, 0.82))))
    over = f'<g class="n"><g fill="#fff6d8">{stars}</g>{panes}<g fill="#ffe98a">{flies}</g></g>'
    return defs, light_map, over


def cap(w):
    """The lit cap: a warm coat over the red, brightest low in the middle, where the bulb is."""
    x, y = CAP[0] * w, CAP[1] * w
    return (f'<path d="M{x - 186:.0f} {y + 96:.0f}C{x - 180:.0f} {y - 10:.0f} {x - 80:.0f} {y - 122:.0f} {x + 8:.0f} {y - 122:.0f}S{x + 180:.0f} {y + 6:.0f} {x + 188:.0f} {y + 78:.0f}'
            f'C{x + 190:.0f} {y + 124:.0f} {x + 60:.0f} {y + 134:.0f} {x:.0f} {y + 134:.0f}S{x - 188:.0f} {y + 140:.0f} {x - 186:.0f} {y + 96:.0f}z" fill="url(#lit)"/>')


def build():
    shape, patches = trace()
    w, h = Image.open(ASSET).size
    k = ART_W / w
    x0, y0 = ART_X, ART_FOOT - h * k
    colours = {c: f'k{i:x}' for i, c in enumerate(sorted({c for _, c in patches}))}
    defs, light_map, over = night(w, h)
    lamp_x, lamp_y = x0 + CAP[0] * ART_W, y0 + CAP[1] * ART_W
    # name: light, dark. The desk is pale on the left, where small text lies on it.
    stops = {'a0': ('#efd9b1', '#221a14'), 'a1': ('#e2a55c', '#3a281c'), 'b0': ('#e6c998', '#1d1611'), 'b1': ('#c9803c', '#2e1f16'), 'sh': ('#5a2c0e', '#080503')}
    css = WAIT_CSS + 'svg{--t:0s}.n{display:none}/*work*/'
    css += ''.join(f'.{c}{{fill:{v}}}' for v, c in colours.items())
    css += ''.join(f'.{c}{{stop-color:{day}}}' for c, (day, _) in stops.items())
    css += '.wl{opacity:.5}.gw{opacity:.55}.sm{stop-color:#fffdf6}' + motion()
    css += ('@media (prefers-color-scheme: dark){.n{display:inline}.d{display:none}.art{filter:url(#night)}.wl{opacity:.75}.gw{opacity:1}.sm{stop-color:#e9dcc4}'
            + ''.join(f'.{c}{{stop-color:{dark}}}' for c, (_, dark) in stops.items()) + '}')
    rng = random.Random('grain')
    grain = ''
    for y, count in ((334, 7), (339, 6), (343.5, 7), (351, 6), (356, 7)):
        for _ in range(count):
            x, long = rng.uniform(150, 620), rng.uniform(24, 90)
            grain += f'M{x:.0f} {y + rng.uniform(-1, 1):.1f}q{long / 2:.0f} {rng.uniform(-.9, .9):.1f} {long:.0f} 0'
    steam = ''.join(f'<circle class="p r{i}" style="{at("p", STEAM_T, i / PUFFS)}" cx="{rng.uniform(-1.3, 1.3):.1f}" cy="0" r="{rng.uniform(3.6, 5):.1f}" fill="url(#st)"/>'
                    for i in range(PUFFS))
    # The sun of another window on the wall, in the strip the transcript leaves free: a reply's ground
    # is the wall's own colour and would show as a box on it.
    sun = ('<g class="d" fill="#ffefc4" opacity=".62"><path d="M584 62l26-13v34l-26 13zM614 47l26-13v34l-26 13zM584 101l26-13v34l-26 13zM614 86l26-13v34l-26 13z"/></g>')
    on_wall = f'<circle class="wl" cx="{lamp_x:.1f}" cy="{lamp_y:.1f}" r="105" fill="url(#wall)"/>'
    on_desk = f'<ellipse class="wl" cx="{lamp_x + 8:.1f}" cy="{BACK + 9}" rx="84" ry="11" fill="url(#wall)"/>'
    around = f'<circle cx="{CAP[0] * w:.0f}" cy="{CAP[1] * w + 30:.0f}" r="330" class="gw" fill="url(#glow)"/>'

    def lit(light):
        return f'<g class="work">{light}</g><g class="wait glow">{light}</g>'

    scene = (
        sun
        + lit(on_wall)
        + f'<path d="M0 {BACK}H{W}V{FRONT}H0z" fill="url(#top)"/><path d="M0 {FRONT}H{W}V{H + 4}H0z" fill="url(#front)"/>'
        + f'<path class="gn" d="{grain}"/><path d="M0 {BACK}H{W}M0 {FRONT}H{W}" class="ed"/>'
        + lit(on_desk)
        + f'<ellipse cx="{x0 + .24 * ART_W:.1f}" cy="{ART_FOOT - 3}" rx="25" ry="3.4" fill="url(#shade)"/><ellipse cx="{x0 + .76 * ART_W:.1f}" cy="{ART_FOOT - 3.6}" rx="21" ry="3" fill="url(#shade)"/>'
        + f'<g transform="translate({x0:g} {y0:.2f}) scale({k:.5f})"><g class="art"><g clip-path="url(#cut)">'
        + ''.join(f'<path class="{colours[c]}" d="{d}"/>' for d, c in patches)
        + f'</g>{light_map}</g>{over}<g class="work"><g class="gl" style="{at("gl", 7, 0)}">{cap(w)}{around}</g></g>'
        + f'<g class="wait glow">{cap(w)}{around}</g></g>'
        + f'<g class="work" transform="translate({x0 + CUP[0] * ART_W:.1f} {y0 + CUP[1] * ART_W:.1f})">{steam}</g>')

    def across(name, a, b):
        return f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="520" x2="610"><stop class="{a}"/><stop class="{b}" offset="1"/></linearGradient>'

    more = (across('top', 'a0', 'a1') + across('front', 'b0', 'b1')
            + '<radialGradient id="shade"><stop class="sh" offset=".5" stop-opacity=".45"/><stop class="sh" offset="1" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="wall"><stop stop-color="#ffc56b" stop-opacity=".6"/><stop offset=".5" stop-color="#ffb14d" stop-opacity=".2"/><stop offset="1" stop-color="#ff9d3c" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="lit" cx=".5" cy=".85" r=".75"><stop stop-color="#fff0b8" stop-opacity=".8"/><stop offset=".5" stop-color="#ffb54a" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a2e" stop-opacity=".12"/></radialGradient>'
            '<radialGradient id="st"><stop class="sm" stop-opacity=".95"/><stop class="sm" offset=".5" stop-opacity=".5"/><stop class="sm" offset="1" stop-opacity="0"/></radialGradient>')
    css += '.gn,.ed{fill:none;stroke-width:.7;stroke-linecap:round;stroke:#a5662c;stroke-opacity:.35}.ed{stroke-width:1;stroke:#6b3a18;stroke-opacity:.55}'
    css += '@media (prefers-color-scheme: dark){.gn{stroke:#0c0806;stroke-opacity:.4}.ed{stroke:#0a0705;stroke-opacity:.9}}'
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
            f'<style>{css}</style><svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMax slice">'
            f'<defs><clipPath id="cut"><path d="{shape}"/></clipPath>{defs}{more}</defs>{scene}</svg></svg>')


def main():
    if '--from' in sys.argv:
        prepare(sys.argv[sys.argv.index('--from') + 1])
    source = build()
    print(f'{len(source)} characters')
    write_svgs(os.path.join(MOD, 'looks', 'mushroom-desk', 'scenes'), {'desk': source})


if __name__ == '__main__':
    main()
