# The two Night Drive strips: one wedge car, once as smooth shapes and once on a 1 px grid.
import math

W, H = 112, 18
OX, OY = 30, 5.6  # the car's own origin in the strip; its ground is y=11 of a 40 by 11 box
BODY = [(1.0, 8.9), (0.5, 4.7), (1.6, 4.0), (6.2, 3.5), (14.2, 0.7), (19.6, 0.6), (28.4, 4.1), (38.6, 6.7), (39.8, 7.7), (39.2, 8.9)]
SIDE = [(0.6, 6.0), (38.0, 6.9), (39.8, 7.7), (39.2, 8.9), (1.0, 8.9)]
GLASS = [(9.6, 3.7), (14.8, 1.6), (19.3, 1.5), (25.8, 4.1), (25.6, 4.2)]
WH = [(8.0, 8.4, 2.6), (31.0, 8.4, 2.6)]
pt = lambda p: ' '.join(f'{x + OX:.2f},{y + OY:.2f}' for x, y in p)
PAL = {
    'light': dict(
        b0='#ff86c6',
        b1='#ec2f92',
        b2='#8b1fa8',
        lo='#5a1590',
        ed='#ffffff',
        g0='#1a7fb0',
        g1='#123a6e',
        ty='#1a1236',
        ri='#ffb0dc',
        un='#ff4fa3',
        tr='#ff2f6a',
        tc='#7a3fe0',
        s0='#ffb347',
        s1='#ff5a8a',
        s2='#d81f9f',
        ro='#54446e',
        da='#ff9fd0',
        pt='#5a2f8a',
        pl='#1f9f78',
        be='#ffb347',
    ),
    'dark': dict(
        b0='#ffb0dc',
        b1='#ff3fa0',
        b2='#9a2fd8',
        lo='#4a1a9a',
        ed='#ffe3f4',
        g0='#8af0ff',
        g1='#1f5fb8',
        ty='#0a0618',
        ri='#5fe3ff',
        un='#5fe3ff',
        tr='#ff3f6a',
        tc='#a86bff',
        s0='#ffe08a',
        s1='#ff7a6a',
        s2='#ff3fa8',
        ro='#7a4fd0',
        da='#ff9fd0',
        pt='#8a5ac0',
        pl='#2fcf98',
        be='#ffe9a8',
    ),
}
MOTION = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'


def palette():
    f = lambda m: ''.join(f'--{k}:{v};' for k, v in PAL[m].items())
    return 'svg{' + f('light') + '}@media (prefers-color-scheme:dark){svg{' + f('dark') + '}}'


def grad(i, cols, x2=0, y2=1):
    return (
        f'<linearGradient id="{i}" x1="0" y1="0" x2="{x2}" y2="{y2}">'
        + ''.join(f'<stop offset="{o}" style="stop-color:var(--{c});stop-opacity:{a}"/>' for o, c, a in cols)
        + '</linearGradient>'
    )


def vector():
    P = 56
    st = palette() + (
        f'.a{{animation:a 2.8s linear infinite}}@keyframes a{{to{{transform:translateX(-{P}px)}}}}.r{{animation:r .5s linear infinite}}@keyframes r{{to{{transform:translateX(-14px)}}}}'
        '.w{transform-box:fill-box;transform-origin:center;animation:w .5s linear infinite}@keyframes w{to{transform:rotate(360deg)}}'
        '.t{animation:t .9s ease-in-out infinite alternate}@keyframes t{from{opacity:.65}to{opacity:1}}'
        '.c{animation:c .45s ease-in-out infinite alternate}@keyframes c{to{transform:translateY(-.25px)}}'
    )
    d = (
        grad('b', [(0, 'b0', 1), (0.42, 'b1', 1), (1, 'b2', 1)])
        + grad('g', [(0, 'g0', 1), (1, 'g1', 1)])
        + grad('s', [(0, 's0', 1), (0.5, 's1', 1), (1, 's2', 1)])
        + grad('q', [(0, 'tr', 0), (1, 'tr', 1)], 1, 0)
        + grad('v', [(0, 'tc', 0), (1, 'tc', 1)], 1, 0)
        + grad('h', [(0, 'be', 0.75), (1, 'be', 0)], 1, 0)
        + '<radialGradient id="u"><stop offset="0" style="stop-color:var(--un);stop-opacity:.85"/><stop offset="1" style="stop-color:var(--un);stop-opacity:0"/></radialGradient>'
        + '<clipPath id="k"><path d="M80 0h32v6.2h-32zM80 7h32v2.3h-32zM80 10.300h32v1.900h-32zM80 13.300h32v1.400h-32zM80 15.700h32v.5h-32z"/></clipPath>'
    )
    sun = '<circle cx="98" cy="12.500" r="11" fill="url(#s)" clip-path="url(#k)"/>'
    fr = [
        (-7, 2.2, -4, -2.6),
        (-5.6, 4.6, -3.6, -0.6),
        (-3.6, -1.6, -1.4, -2.4),
        (3.8, -1.4, 1.6, -2.4),
        (7, 2.2, 4, -2.6),
        (5.6, 4.6, 3.6, -0.6),
    ]
    palm = lambda x: (
        f'<path d="M{x - 1.6:.1f} 16.500q.2-6 2-11.300l.9.200q-1.400 5.400-1.200 11.100z" style="fill:var(--pt)"/>'
        + ''.join(
            f'<path d="M{x + 0.8:.1f} 5.200q{cx} {cy} {dx} {dy} {-dx * 0.55:.1f} {-dy * 0.5 - 1.5:.1f} {-dx} {-dy}z" style="fill:var(--pl)"/>'
            for dx, dy, cx, cy in fr
        )
    )
    pal = ''.join(palm(12 + i * P) for i in range(4))
    road = (
        '<rect y="16.600" width="112" height="1.400" style="fill:var(--ro)"/><g class="r">'
        + ''.join(f'<rect x="{x}" y="17" width="7" height=".6" style="fill:var(--da)"/>' for x in range(0, W + 14, 14))
        + '</g>'
    )
    X = lambda v: f'{v + OX:.2f}'
    Y = lambda v: f'{v + OY:.2f}'
    car = (
        '<g class="t">'
        + f'<rect x="{X(-27)}" y="{Y(4.9)}" width="28" height=".9" fill="url(#q)"/><rect x="{X(-20)}" y="{Y(6.5)}" width="21" height=".6" fill="url(#v)"/></g>'
    )
    car += f'<ellipse cx="{X(20)}" cy="{Y(10.9)}" rx="23" ry="2.200" fill="url(#u)"/>'
    car += f'<polygon points="{pt([(38.6, 6.6), (56, 4.6), (56, 10.2), (39, 7.8)])}" fill="url(#h)"/>'
    car += '<g class="c">'
    # wing on two struts
    car += f'<polygon points="{pt([(-0.6, 1.5), (5.4, 1.9), (5.2, 2.6), (-0.8, 2.3)])}" style="fill:var(--b1)"/><polygon points="{pt([(1.4, 2.2), (2.3, 2.2), (3.0, 4.2), (1.9, 4.2)])}" style="fill:var(--lo)"/>'
    car += f'<polygon points="{pt(BODY)}" fill="url(#b)"/><polygon points="{pt(SIDE)}" style="fill:var(--lo)" opacity=".55"/>'
    car += f'<polygon points="{pt(GLASS)}" fill="url(#g)"/><polygon points="{pt([(16.9, 1.5), (17.7, 1.5), (18.5, 4.1), (17.4, 4.1)])}" style="fill:var(--b1)"/>'
    # louvres behind the window, strakes along the door
    car += ''.join(
        f'<path d="M{X(7.6 + i * 1.8)} {Y(3.75 - i * 0.62)}l1.300 .75" style="stroke:var(--lo)" stroke-width=".45"/>' for i in range(3)
    )
    car += ''.join(
        f'<path d="M{X(12.4 + i * 0.5)} {Y(5.35 + i * 0.75)}h{9 - i * 1.4:.1f}" style="stroke:var(--ty)" stroke-width=".4"/>'
        for i in range(3)
    )
    # the light along the shoulder and roof
    car += f'<polyline points="{pt([(6.2, 3.5), (14.2, 0.7), (19.6, 0.6), (28.4, 4.1), (38.6, 6.7)])}" fill="none" style="stroke:var(--ed)" stroke-width=".5" stroke-linejoin="round" opacity=".9"/>'
    car += f'<rect x="{X(0.4)}" y="{Y(4.8)}" width="1" height="1.300" style="fill:var(--tr)"/><polygon points="{pt([(35.2, 6.0), (38.4, 6.8), (38.2, 7.3), (35.4, 6.7)])}" style="fill:var(--be)"/>'
    for x, y, r in WH:
        car += (
            f'<circle cx="{X(x)}" cy="{Y(y)}" r="{r + 0.35}" style="fill:var(--ty)"/><g class="w"><circle cx="{X(x)}" cy="{Y(y)}" r="1.650" fill="none" style="stroke:var(--ri)" stroke-width=".5"/>'
            + ''.join(
                f'<path d="M{X(x)} {Y(y)}l{1.6 * math.cos(a):.2f} {1.6 * math.sin(a):.2f}" style="stroke:var(--ri)" stroke-width=".45"/>'
                for a in [k * 2 * math.pi / 5 for k in range(5)]
            )
            + '</g>'
        )
    car += '</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><style>{st}{MOTION}</style><defs>{d}</defs>{sun}<g class="a">{pal}</g>{road}{car}</svg>'


def inside(p, x, y):
    c = False
    j = len(p) - 1
    for i in range(len(p)):
        (a, b), (q, r) = p[i], p[j]
        if (b > y) != (r > y) and x < (q - a) * (y - b) / (r - b) + a:
            c = not c
        j = i
    return c


def pixel_car():
    w, h, top = 42, 12, 1
    g = [['.'] * w for _ in range(h)]  # column 1 is the box's x=0

    def put(x, y, c):
        if 0 <= x < w and 0 <= y < h:
            g[y][x] = c

    for y in range(h):
        for x in range(w):
            px, py = x - 1 + 0.5, y - top + 0.5
            if inside(BODY, px, py):
                g[y][x] = '2' if inside(SIDE, px, py) else '1'
            if inside(GLASS, px, py):
                g[y][x] = 'g' if py < 2.6 else 'G'
    # light on the upper edge, the shade under the sill
    for x in range(w):
        ys = [y for y in range(h) if g[y][x] in '12gG']
        if ys and x > 5:
            put(x, ys[0], '0')
        if ys:
            put(x, ys[-1], '3')
    for y in (2, 3, 4):
        if g[y][19] in 'gG':
            put(19, y, '1')
    for x in range(13, 22):
        put(x, 6, 'k')
    for x in range(14, 21):
        put(x, 8, 'k')
    for x in range(0, 7):
        put(x, 2, '1')
    for x in range(0, 3):
        put(x, 2, '0')
    put(3, 3, '3')
    put(3, 4, '3')
    put(1, 6, 'r')
    put(1, 7, 'r')
    put(2, 6, 'r')
    put(37, 7, 'l')
    put(38, 7, 'l')
    put(36, 7, 'l')
    disc = ['.kkk.', 'kkhkk', 'khhhk', 'kkhkk', '.kkk.']
    for cx in (7, 30):
        for y, row in enumerate(disc):
            for x, c in enumerate(row):
                if c != '.':
                    put(cx + x, 7 + y, c)
        # the arch over the wheel
        for x in range(1, 4):
            put(cx + x, 6, '3')
    # the nose, closed to a point
    for y, row in ((6, '1100'), (7, '1lll'), (8, '22222'), (9, '3333')):
        for x, c in enumerate(row):
            put(35 + x, y, c)
    for y in range(6, 10):
        for x in range(35 + {6: 4, 7: 4, 8: 5, 9: 4}[y], w):
            put(x, y, '.')
    return [''.join(r) for r in g]


PALM = [
    '...ll...ll...',
    '..llll.llll..',
    '.ll..lll..ll.',
    'll.lllllll.ll',
    'l.ll..t..ll.l',
    '..l...tt..l..',
    '.......t.....',
    '.......t.....',
    '......tt.....',
    '......t......',
    '......t......',
    '.....tt......',
    '.....tt......',
]


def pixel():
    P = 56
    m = {'0': 'b0', '1': 'b1', '2': 'b2', '3': 'lo', 'g': 'g0', 'G': 'g1', 'k': 'ty', 'h': 'ri', 'o': 'ty', 'r': 'tr', 'l': 'be', 't': 'pt'}

    def runs(g, ox, oy, m):
        o = ''
        for y, row in enumerate(g):
            x = 0
            while x < len(row):
                n = x
                while n < len(row) and row[n] == row[x]:
                    n += 1
                if row[x] != '.':
                    o += f'<rect class="{m[row[x]]}" x="{ox + x}" y="{oy + y}" width="{n - x}" height="1"/>'
                x = n
        return o

    st = palette() + ''.join(f'.{k}{{fill:var(--{k})}}' for k in PAL['dark'])
    st += f'.a{{animation:a 2.8s steps({P}) infinite}}@keyframes a{{to{{transform:translateX(-{P}px)}}}}.r{{animation:r .5s steps(14) infinite}}@keyframes r{{to{{transform:translateX(-14px)}}}}.c{{animation:c .8s step-end infinite}}@keyframes c{{0%{{transform:translateY(0)}}50%,100%{{transform:translateY(-1px)}}}}.t{{animation:t .6s step-end infinite}}@keyframes t{{0%{{opacity:1}}50%,100%{{opacity:.6}}}}'
    sun = ''
    for y in range(2, 16):
        half = int((11.2**2 - (y + 0.5 - 12.5) ** 2) ** 0.5)
        if y in (7, 10, 12, 14):
            continue
        sun += f'<rect class="{"s0" if y < 5 else "s1" if y < 9 else "s2"}" x="{98 - half}" y="{y}" width="{2 * half}" height="1"/>'
    palms = ''.join(runs(PALM, 5 + i * P, 3, {'l': 'pl', 't': 'pt'}) for i in range(4))
    road = (
        '<rect class="ro" x="0" y="16" width="112" height="2"/><g class="r">'
        + ''.join(f'<rect class="da" x="{x}" y="17" width="7" height="1"/>' for x in range(0, W + 14, 14))
        + '</g>'
    )
    trail = (
        '<g class="t">'
        + ''.join(
            f'<rect class="{c}" x="{x}" y="{y}" width="{w}" height="1"/>'
            for c, x, y, w in (('tr', 22, 10, 8), ('tr', 14, 10, 5), ('tr', 8, 10, 2), ('tc', 18, 11, 12), ('tc', 11, 11, 4))
        )
        + '</g>'
    )
    under = '<rect class="un" x="33" y="16" width="34" height="1"/><rect class="un" x="28" y="16" width="44" height="1" opacity=".45"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" shape-rendering="crispEdges"><style>{st}{MOTION}</style>{sun}<g class="a">{palms}</g>{road}{under}{trail}<g class="c">{runs(pixel_car(), 29, 4, m)}</g></svg>'
