"""Cut a species' procedural frame into key grids, the first step of porting it.

    uv run --with pillow python plugins/spore-buddy/art/cut_keys.py chanterelle
    uv run --with pillow python plugins/spore-buddy/art/cut_keys.py morel asleep

Prints, ready to paste into art/keys/<species>.py: a legend (one character per
colour and tag), the rest frame as grids with the face left out (a cap part and a
stem part for a capped species, one part otherwise), and where the face, the hand
and the pore are. 'asleep' cuts the tilted nap pose and 'lantern' the pose holding
the stick; the default is the upright rest of the hop's frame 0. The grids are
what the pet looked like, pixel for pixel; every other key is drawn from them by
hand. See ART.md, "Key grids".
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import generate as G  # noqa: E402

POSES = {
    'rest': {},
    'asleep': dict(arms=1, lean=1.0, eyes='closed', mouth='sleep'),
    'lantern': dict(lantern=True),
}
STEM_TAGS = {'stem', 'arm'}
CHARS = '123456789stuvwxyzghijklmnABCDEFGHIJKLMNQRSUVXYZ'


def main(species, pose='rest'):
    face_at = {}
    G.face = lambda B, cx, e0, eyes, mouth, look=0: face_at.setdefault('xy', (int(cx) - 5 + look, e0))
    p = G.P(**POSES[pose])
    B = G.Body()
    anchor = G.DRAW[species](B, p)
    body = B.sheared(p['lean'], anchor['bottom'] - 2, 16)
    outline = {(x + dx, y + dy) for (x, y) in body.px for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
               if (x + dx, y + dy) not in body.px}

    legend = {}

    def char(colour, tag):
        key = ('#%02x%02x%02x' % tuple(round(v) for v in colour[:3]), tag)
        if key not in legend:
            legend[key] = CHARS[len(legend)]
        return legend[key]

    capped = any(t in STEM_TAGS - {'arm'} for _c, t in body.px.values())
    parts = {'BODY': {}} if not capped else {'CAP': {}, 'STEM': {}}
    if capped:
        # the cap is everything that is not stem or arm; its outline reaches one
        # row below its lowest pixel, where the gills meet the stem
        low = max(y for (x, y), (_c, t) in body.px.items() if t not in STEM_TAGS) + 1
    for (x, y), (c, t) in body.px.items():
        name = 'BODY' if not capped else ('STEM' if t in STEM_TAGS else 'CAP')
        parts[name][(x, y)] = char(c, t)
    for q in outline:
        name = 'BODY' if not capped else ('CAP' if q[1] <= low else 'STEM')
        parts[name][q] = 'O'

    print('LEGEND = {\n    \'O\': \'#2a1a2f\',')
    for (colour, tag), ch in legend.items():
        print(f"    '{ch}': '{colour}',  # {tag}")
    print('}\n')
    for name, px in parts.items():
        xs = [x for x, _y in px]
        ys = [y for _x, y in px]
        print(f"{name} = part({min(xs)}, {min(ys)}, '''")
        for y in range(min(ys), max(ys) + 1):
            print(''.join(px.get((x, y), '.') for x in range(min(xs), max(xs) + 1)).rstrip('.'))
        print("''')\n")
    print(f"# face top-left {face_at.get('xy')}, hand {anchor['hand']}, pore {anchor['pore']}")
    if capped:
        print('# Give the stem two hidden rows above its top, and its sides under the gills, so the'
              '\n# cap can sit a pixel higher than the stem without opening a hole (fly_agaric.py).')


if __name__ == '__main__':
    main(*sys.argv[1:3])
