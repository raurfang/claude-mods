"""Candy Console: a painted desk still life at the bottom-right, as vector plus a paint shader.

The still life (a pink mug, a potted plant, books, a lamp on a wooden shelf) is an image-model
gouache painting (prompt in prompts/desk.txt). A scene allows no raster, so the painting reaches
the desktop in two layers:

- an Svg: the painting snapped to a 20-colour palette and traced with vtracer in cutout mode, so
  dropping the magenta key leaves real holes. Mobile, Reduce Motion and any app that plays no
  shaders show this alone.
- a Shader (hooks/looks/candy-paint.ts, written here from SHADER): once at start and on resize
  it repaints the Svg's picture with a Kuwahara filter (oil-paint strokes), a slight edge wobble
  and paper grain; every frame it adds soft steam rising from the mug and, after a
  click, the lamp's light.

    # once, from a new painting:
    uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \\
        python plugins/looks/art/candy-console/generate.py --from painting.png
    # after that:
    uv run --python 3.12 --with vtracer==0.6.15 --with pillow --with numpy \\
        python plugins/looks/art/candy-console/generate.py

vtracer is pinned: a newer release dropped convert_raw_image_to_svg. 0.6.15 segfaults on import
under Python 3.14, so the generator runs under 3.12.
"""

import os
import re
import sys

import numpy as np
import vtracer
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import write_svgs  # noqa: E402

W, H = 1024, 288  # wide windows scale by height, so the still life keeps its size
# Low in the right margin beside the band over the prompt box. At the very bottom and 135 wide it
# overlapped the prompt box and the status line; at 105 wide with its bottom at 226 it floated
# too high (user, 2026-11-19). The band is see-through, so its right end may cover the shelf.
ART_W = 115  # scene units
BOTTOM = 250
KEY = np.array([255, 0, 255], float)
ASSET_WIDTH, COLOURS = 440, 20
# Neutrals the fitted palette lacks: without them the graphite lamp came out olive.
FIXED = ['#2b2a28', '#4a4844', '#6e6b65', '#9a968e']

# Dark mode: the room goes dusky and the lamp lights a pool on the shelf. A map of the light, DUSK
# where none falls and white where the lamp shines, is drawn just above the painting; a filter on
# both slides it over the painting and multiplies it in, inside the painting's own alpha, so the
# edges stay exact. (Drawing the painting twice needs an href, which the look checker refuses, or
# its paths twice; a layer clipped to a traced outline left bright fringes.) The light is ellipses
# in asset pixels as (centre x, y, radius x, y, degrees), each with its stops as (distance from the
# centre, how much light). The shader is given the same numbers.
DUSK = (0.36, 0.38, 0.5)
POOL = ((258, 178, 178, 92, 0), ((0, 1), (0.45, 0.8), (1, 0)))
BULB = ((309, 79, 46, 19, 24), ((0, 1), (0.75, 1), (1, 0)))


def prepare(raw):
    """The painting cropped, resized, with the key and its purple fringe out, snapped to a
    fitted palette plus the fixed neutrals: assets/desk.png, magenta where nothing is."""
    im = Image.open(raw).convert('RGB')
    a = np.asarray(im, float)
    fg = np.sqrt(((a - KEY) ** 2).sum(-1)) > 140
    ys, xs = np.nonzero(fg)
    im = im.crop((xs.min() - 4, ys.min() - 4, xs.max() + 5, ys.max() + 5))
    im = im.resize((ASSET_WIDTH, round(im.height * ASSET_WIDTH / im.width)), Image.LANCZOS)
    a = np.asarray(im, float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # The key, and pixels the key bled into (leaf gaps turned pink otherwise).
    # Pink mug and books stay: their blue sits within 20 of their green.
    bg = (np.sqrt(((a - KEY) ** 2).sum(-1)) <= 140) | ((r - g > 45) & (b - g > 35) & (b > 120))
    a[bg] = KEY
    fitted = Image.fromarray(a.astype(np.uint8)).quantize(
        colors=COLOURS + 1, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).getpalette()[:3 * (COLOURS + 1)]
    pal = np.array([fitted[i:i + 3] for i in range(0, len(fitted), 3)]
                   + [[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in FIXED], float)
    idx = ((a[:, :, None, :] - pal[None, None]) ** 2).sum(-1).argmin(-1)
    out = pal[idx].astype(np.uint8)
    out[bg] = KEY.astype(np.uint8)
    Image.fromarray(out).save(os.path.join(HERE, 'assets', 'desk.png'))


def trace():
    svg = vtracer.convert_raw_image_to_svg(
        open(os.path.join(HERE, 'assets', 'desk.png'), 'rb').read(), img_format='png', colormode='color',
        hierarchical='cutout', mode='spline', filter_speckle=14, color_precision=7, layer_difference=10,
        corner_threshold=60, length_threshold=4.0, max_iterations=10, splice_threshold=45, path_precision=1)
    paths = []
    for m in re.finditer(r'<path d="([^"]+)" fill="(#[0-9A-Fa-f]{6})"(?: transform="([^"]+)")?', svg):
        c = np.array([int(m.group(2)[i:i + 2], 16) for i in (1, 3, 5)], float)
        r, g, b = c
        # vtracer averages each cluster, so a leaf gap can come out as a key-and-leaf blend
        # (#ea36b6, #fa6ca9) that showed as magenta streaks in the leaves: the prepare() fringe
        # test drops those too. The mug's pinks (#fc8b8f) have blue close to green and stay.
        is_fringe = r - g > 45 and b - g > 35 and b > 120
        if np.sqrt(((c - KEY) ** 2).sum()) > 60 and not is_fringe:
            paths.append((m.group(1).strip(), m.group(3), m.group(2).lower()))
    return paths


def mug_rim():
    """The top of the mug's opening, in asset pixels: the topmost pinkish pixel in the left 18%,
    where the mug stands alone. At a quarter it found a pink speck on the plant's edge, and the
    steam rose behind the leaves."""
    a = np.asarray(Image.open(os.path.join(HERE, 'assets', 'desk.png')).convert('RGB')).astype(int)
    w = a.shape[1]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    pink = (r > 200) & (r - g > 50) & (b > g) & (np.sqrt(((a - KEY) ** 2).sum(-1)) > 60)
    ys, xs = np.nonzero(pink[:, : int(w * 0.18)])
    top = ys.min()
    return float(xs[ys <= top + 3].mean()), float(top), w, a.shape[0]


SHADER = '''// Generated by art/candy-console/generate.py: do not edit by hand, rerun the script.
// Candy Console's paint pass: once at start and on resize, the Svg's picture repainted with a
// Kuwahara filter (flat oil-paint strokes), a slight edge wobble and paper grain; every frame,
// soft steam rising from the mug and the desk lamp's light. Under Reduce Motion the Svg shows alone.
import {{ buffer, clamp, cos, dot, exp, floor, fract, length, max, min, mix, picture, scene, shader, sin, size, smoothstep, still, time, values, vec2, vec3, vec4 }} from 'claude-code/shader'

// flip: 1 after a click on the lamp, which is then the other way round, off by night and on by day.
// wait: 1 while Claude waits for the person. The lamp breathes then, whichever way round it was.
const {{ flip, wait }} = values({{ flip: [0, 1], wait: [0, 1] }})
const BREATH = 3.2

// Where the scene sits: a 1024x288 drawing pinned bottom-right, scaled to cover the window.
const SCENE_W = 1024
const SCENE_H = 288
const MUG_X = {mug_x:.2f}
const MUG_Y = {mug_y:.2f}
// The painting's top left corner and scale in the scene, and a spot on the mug's side that the
// lamp never lights: bright by day and dusky by night, which is how this file tells the mode.
const ART_X = {art_x:.2f}
const ART_Y = {art_y:.2f}
const ART_SCALE = {art_scale:.4f}
const SIDE_X = {side_x:.2f}
const SIDE_Y = {side_y:.2f}

function hash(p: vec2): number {{
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453)
}}

function noise(p: vec2): number {{
  const i = vec2(floor(p))
  const f = vec2(fract(p))
  const u = vec2(f * f * (3 - 2 * f))
  return mix(mix(hash(i), hash(vec2(i + vec2(1, 0))), u.x), mix(hash(vec2(i + vec2(0, 1))), hash(vec2(i + vec2(1, 1))), u.x), u.y)
}}

// One Kuwahara quadrant: mean colour and its variance over a 4x4 block of samples.
function quadrant(uv: vec2, step: vec2, sx: number, sy: number): vec4 {{
  let sum = vec4(0)
  let sq = vec3(0)
  for (let j = 0; j < 4; j++) {{
    for (let i = 0; i < 4; i++) {{
      const c = scene.sample(vec2(uv + vec2(i * sx, j * sy) * step))
      sum = vec4(sum + c)
      sq = vec3(sq + c.rgb * c.rgb)
    }}
  }}
  const mean = vec4(sum / 16)
  const v = vec3(sq / 16 - mean.rgb * mean.rgb)
  return vec4(mean.rgb, v.r + v.g + v.b)
}}

// How much of the lamp's light falls on a point of the painting, 0 to 1. In asset pixels, y down:
// the same ellipses as the light map in the Svg.
function lampLight(q: vec2): number {{
  {light}
}}

const paint = buffer({{ once: true }}, p => {{
  // A wobble of up to 0.75 points, so edges read as brushed rather than cut. The kernel spans
  // about 3 points: at 5 points and 1.5 points of wobble the painting went visibly soft.
  const wob = vec2(vec2(noise(vec2(p.point * 0.07)), noise(vec2(p.point * 0.07 + 31.7))) - 0.5)
  const uv = vec2(p.uv + wob * 1.5 / size)
  const step = vec2(0.75 / size)
  // The quadrant with the least variance wins: flat strokes that keep edges.
  let best = quadrant(uv, step, -1, -1)
  const b = quadrant(uv, step, 1, -1)
  if (b.a < best.a) {{
    best = b
  }}
  const c = quadrant(uv, step, -1, 1)
  if (c.a < best.a) {{
    best = c
  }}
  const d = quadrant(uv, step, 1, 1)
  if (d.a < best.a) {{
    best = d
  }}
  // Alpha: the larger of the brushed and the original, so the crisp Svg never peeks out.
  let a = scene.sample(p.uv).a
  for (let j = 0; j < 4; j++) {{
    for (let i = 0; i < 4; i++) {{
      a = max(a, scene.sample(vec2(uv + vec2(i - 1.5, j - 1.5) * step)).a)
    }}
  }}
  // Paper grain, two scales.
  const grain = 0.9 + 0.14 * noise(vec2(p.point * 0.9)) + 0.06 * noise(vec2(p.point * 0.23))
  const rgb = vec3(clamp(best.rgb * grain, 0, 1))
  return vec4(rgb * a, a)
}})

export default shader({{
  fps: 30,
  passes: [
    paint,
    picture(p => {{
      const base = paint.sample(p.uv)
      // The mug's rim in window points. Shader points run bottom-up, as in GL (the API's own
      // example flips a pointer's y for it): placing the rim top-down drew the steam mirrored,
      // near the top of the window.
      const k = max(size.x / SCENE_W, size.y / SCENE_H)
      const rim = vec2(size.x - (SCENE_W - MUG_X) * k, (SCENE_H - MUG_Y) * k)
      const d = vec2((p.point - rim) / k)
      // Steam: up to 18 scene units above the rim, swaying, fading with height.
      const h = clamp(d.y / 18, 0, 1)
      const sway = sin(d.y * 0.45 + time * 0.6) * 1.6 * h + noise(vec2(d.y * 0.2 - time * 0.4, 3)) * 1.4
      const wisp = exp(-((d.x - sway) * (d.x - sway)) / (1.2 + 3 * h))
      const fade = smoothstep(0, 0.15, h) * (1 - h) * smoothstep(-0.5, 0.5, d.y)
      // The lamp. The Svg shows it off by day and on by night; the click turns that round, so its
      // light is taken out of the picture, or added, by the factor the light map put there.
      const side = vec2(size.x - (SCENE_W - SIDE_X) * k, (SCENE_H - SIDE_Y) * k)
      const night = 1 - smoothstep(0.5, 0.75, paint.sample(vec2(side / size)).r)
      const breath = 0.5 - 0.5 * cos((time * 6.2832) / BREATH)
      const on = mix(mix(flip, 1 - flip, night), mix(0.2, 1, breath), wait)
      const q = vec2((SCENE_W - (size.x - p.point.x) / k - ART_X) / ART_SCALE, (SCENE_H - p.point.y / k - ART_Y) / ART_SCALE)
      const lit = lampLight(q)
      const dusk = vec3({dusk})
      const byNight = vec3((dusk + (1 - dusk) * lit * on) / (dusk + (1 - dusk) * lit))
      const byDay = vec3(1 + vec3(0.2, 0.1, -0.12) * lit * on)
      // On the painting alone, not the page behind it, whose colour is read at the window's empty top
      // left. From the Svg's own picture: the paper grain moves the painted page too far to compare.
      const isArt = smoothstep(0.03, 0.1, length(vec3(scene.sample(p.uv).rgb - scene.sample(vec2(0.01, 0.99)).rgb)))
      const lamp = mix(vec3(1), mix(byDay, byNight, night), isArt)
      const desk = vec3(min(base.rgb * lamp, vec3(base.a)))
      // A faint glow in the air under the shade.
      const air = vec2((q - vec2({glow})) / vec2(130, 100))
      const glow = exp(-dot(air, air) * 2) * on * mix(0.06, 0.12, night)
      const warm = vec3(1, 0.8, 0.45)
      const steam = mix(0.6, 0.3, night) * wisp * fade * (1 - still)
      const cream = vec3(0.95, 0.93, 0.88)
      // Over the painting, not under it: under, the plant's leaves hid it.
      const room = vec4(desk + warm * glow * (1 - desk), base.a + glow * (1 - base.a))
      // In a wait the lamp also casts amber: laid over the page, since light added to a pale page is not seen.
      const call = exp(-dot(air, air) * 2.6) * breath * wait * mix(0.62, 0.42, night)
      const called = vec4(room.rgb * (1 - call) + vec3(1, 0.7, 0.2) * call, room.a * (1 - call) + call)
      const out = vec4(called.rgb * (1 - steam) + cream * steam, called.a * (1 - steam) + steam)
{debug}      return out
    }}),
  ],
}})
'''


# Temporary markers to find why the steam does not show: a dot at the rim placed bottom-up
# (green while `still` is 0, red while it is 1), one at the rim placed top-down (blue), and a
# white dot pulsing with `time` 30 points in from the top-right corner if points run bottom-up.
DEBUG = False
DEBUG_BLOCK = '''      const up = exp(-dot(vec2(p.point - rim), vec2(p.point - rim)) / 20)
      const down = vec2(rim.x, size.y - (SCENE_H - MUG_Y) * k)
      const dn = exp(-dot(vec2(p.point - down), vec2(p.point - down)) / 20)
      const corner = vec2(size.x - 30, size.y - 30)
      const pulse = exp(-dot(vec2(p.point - corner), vec2(p.point - corner)) / 30) * (0.5 + 0.5 * sin(time * 3))
      const mark = vec3(vec3(still, 1 - still, 0) * up + vec3(0, 0.4, 1) * dn + vec3(1, 1, 1) * pulse)
      const m = clamp(up + dn + pulse, 0, 1)
      return vec4(mix(out.rgb, mark, m), max(out.a, m))
'''


def night(art_w, art_h):
    """What dark mode adds: the light map, drawn above the painting, and the filter that applies it."""
    up = art_h + 40  # the map's distance: the pool reaches 21 below the map, clear of the painting
    gradients, ellipses = '', ''
    for name, ((cx, cy, rx, ry, turn), stops) in (('pool', POOL), ('bulb', BULB)):
        gradients += (f'<radialGradient id="{name}">' + ''.join(
            f'<stop offset="{at:g}" stop-color="#fff" stop-opacity="{light:g}"/>' for at, light in stops)
            + '</radialGradient>')
        ellipses += (f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#{name})"'
                     + (f' transform="rotate({turn} {cx} {cy})"' if turn else '') + '/>')
    dusk = '#%02x%02x%02x' % tuple(round(v * 255) for v in DUSK)
    box = f'x="0" y="0" width="{art_w}" height="{art_h}"'
    return (f'<defs>{gradients}<filter id="lamp" filterUnits="userSpaceOnUse" x="0" y="-{up}" width="{art_w}" '
            f'height="{art_h + up}" color-interpolation-filters="sRGB"><feOffset dy="{up}" result="light"/>'
            '<feBlend in="SourceGraphic" in2="light" mode="multiply"/>'
            f'<feComposite {box} operator="in" in2="SourceAlpha"/></filter></defs>',
            f'<g class="n" transform="translate(0 -{up})"><rect {box} fill="{dusk}"/>{ellipses}</g>')


SIDE = (60, 178)  # asset pixels: the pink side of the mug, outside the pool


def light_code():
    """lampLight's body: the light map's ellipses and stops as shader arithmetic."""
    lines, dark = [], []
    for name, ((cx, cy, rx, ry, turn), stops) in (('pool', POOL), ('bulb', BULB)):
        c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
        x, y = f'(q.x - {cx})', f'(q.y - {cy})'
        if turn:
            x, y = f'({x} * {c:.4f} + {y} * {s:.4f})', f'({y} * {c:.4f} - {x} * {s:.4f})'
        lines.append(f'const {name} = length(vec2({x} / {rx}, {y} / {ry}))')
        falls = [f'{a[1] - b[1]:g} * clamp(({name} - {a[0]:g}) / {b[0] - a[0]:g}, 0, 1)'
                 for a, b in zip(stops, stops[1:]) if a[1] != b[1]]
        dark.append(f'({" + ".join(falls)})')
    lines.append(f'return 1 - {" * ".join(dark)}')
    return '\n  '.join(lines)


def build():
    paths = trace()
    rim_x, rim_y, art_w, art_h = mug_rim()
    scale = ART_W / art_w
    x0 = W - ART_W - 4
    y0 = BOTTOM - art_h * scale
    colours = sorted({c for _, _, c in paths})
    classes = {c: f'k{i:x}' for i, c in enumerate(colours)}
    body = ''.join(
        f'<path class="{classes[c]}" d="{d}"{f" transform={chr(34)}{t}{chr(34)}" if t else ""}/>' for d, t, c in paths)
    css = ''.join(f'.{classes[c]}{{fill:{c}}}' for c in colours)
    css += '.n{display:none}@media (prefers-color-scheme: dark){.r{filter:url(#lamp)}.n{display:inline}}'
    defs, layer = night(art_w, art_h)
    source = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
        f'<style>{css}</style>'
        f'<svg width="100%" height="100%" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMax slice">'
        f'<g transform="translate({x0:.1f} {y0:.1f}) scale({scale:.4f})" class="r">{defs}{body}{layer}</g></svg></svg>'
    )
    shader = SHADER.format(mug_x=x0 + rim_x * scale, mug_y=y0 + rim_y * scale,
                           art_x=x0, art_y=y0, art_scale=scale,
                           side_x=x0 + SIDE[0] * scale, side_y=y0 + SIDE[1] * scale, light=light_code(),
                           dusk=', '.join(f'{v:g}' for v in DUSK), glow=f'{BULB[0][0]}, {BULB[0][1] + 45}',
                           debug=DEBUG_BLOCK if DEBUG else '')
    return source, shader


def main():
    if '--from' in sys.argv:
        prepare(sys.argv[sys.argv.index('--from') + 1])
    source, shader = build()
    print(f'desk: {len(source)} characters')
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    with open(os.path.join(HERE, 'previews', 'scene.svg'), 'w') as fh:
        fh.write(source)
    with open(os.path.join(MOD, 'hooks', 'looks', 'candy-paint.ts'), 'w') as fh:
        fh.write(shader)
    out = os.path.join(MOD, 'looks', 'candy-console', 'scenes')
    print('wrote', write_svgs(out, {'desk': source}),
          'and candy-paint.ts')


if __name__ == '__main__':
    main()
