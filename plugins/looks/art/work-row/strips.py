import random

W, H = 112, 18


def svg(style, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" shape-rendering="crispEdges"><style>{style}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>{body}</svg>'


def both(rules):  # name -> (attr, light, dark)
    return ''.join(f'.{n}{{fill:{l}}}' for n, (l, d) in rules.items()), ''.join(f'.{n}{{fill:{d}}}' for n, (l, d) in rules.items())


def css(rules, rest):
    l, d = both(rules)
    return l + f'@media (prefers-color-scheme:dark){{{d}}}' + rest


R = lambda c, x, y, w, h: f'<rect class="{c}" x="{x}" y="{y}" width="{w}" height="{h}"/>'


def transit():
    xs = [8, 40, 72, 104]
    c = {
        'ln': ('#d0343a', '#ef5350'),
        'ring': ('#0b1733', '#eef2fb'),
        'in': ('#ffffff', '#0a1530'),
        'tr': ('#2563d9', '#4c8dff'),
        'wi': ('#ffffff', '#eef2fb'),
    }
    # stands at each stop, runs between them, then back
    k = []
    n = 6
    stops = [0, 32, 64, 96, 64, 32]
    for i, s in enumerate(stops):
        a = 100 * i / n
        k.append(f'{a:.2f}%,{a + 6:.2f}%{{transform:translateX({s}px)}}')
    k.append('100%{transform:translateX(0)}')
    st = '.go{animation:go 9s cubic-bezier(.45,0,.55,1) infinite}@keyframes go{' + ''.join(k) + '}'
    b = R('ln', 8, 8, 96, 3) + ''.join(
        f'<g shape-rendering="auto"><circle class="ring" cx="{x}" cy="9.5" r="4.5"/><circle class="in" cx="{x}" cy="9.5" r="2.6"/></g>'
        for x in xs
    )
    b += (
        '<g class="go"><g shape-rendering="geometricPrecision"><rect class="tr" x="0" y="4.5" width="16" height="10" rx="3"/>'
        + ''.join(f'<rect class="wi" x="{x}" y="7" width="3" height="3.4" rx=".6"/>' for x in (2, 6.5, 11))
        + '</g></g>'
    )
    return svg(css(c, st), b)


def floor():
    P = 28
    mid = 56
    c = {
        'belt': ('#5a6068', '#5a6068'),
        'tick': ('#2b2d31', '#c9cdd2'),
        'leg': ('#8a96a2', '#454a52'),
        'cu': ('#c4713f', '#d98a52'),
        'cd': ('#7d3f1f', '#8a4a28'),
        'mk': ('#f6f5f2', '#fff1c9'),
        'pr': ('#4e545c', '#919eac'),
        'hd': ('#e0a400', '#f2b705'),
    }
    st = (
        f'.b{{animation:b 1.8s cubic-bezier(.4,0,.6,1) infinite}}@keyframes b{{0%,45%{{transform:translateX(0)}}100%{{transform:translateX({P}px)}}}}'
        '.p{animation:p 1.8s infinite}@keyframes p{0%,6%{transform:translateY(-3px)}16%,24%{transform:translateY(0)}38%,100%{transform:translateY(-3px)}}'
        '.m{animation:m 1.8s step-end infinite}@keyframes m{0%{opacity:0}17%,100%{opacity:1}}'
    )
    crate = lambda x, cls: (
        R('cd', x - 4, 7, 8, 8) + R('cu', x - 3, 8, 6, 6) + (f'<g{cls}>' + R('mk', x - 1, 10, 2, 2) + '</g>' if cls is not None else '')
    )
    b = '<g class="b">' + ''.join(crate(mid + i * P, None if i < 0 else (' class="m"' if i == 0 else '')) for i in (-3, -2, -1, 0, 1, 2))
    b += '</g>' + R('belt', 0, 15, W, 3)
    b += '<g class="b">' + ''.join(R('tick', x, 16, 3, 1) for x in range(-28, W, 7)) + '</g>'
    b += (
        '<g class="p">'
        + R('pr', mid - 1, -3, 2, 7)
        + R('hd', mid - 6, 4, 12, 2)
        + R('pr', mid - 4, 6, 8, 1)
        + '</g>'
        + R('pr', mid - 10, 0, 20, 2)
        + R('pr', mid - 10, 2, 2, 13)
        + R('pr', mid + 8, 2, 2, 13)
    )
    return svg(css(c, st), b)


SIT = ['....#.#.', '....#.#.', '....###.', '..####o#', '.######.', 't#####..', '.##.##..']
RUN = ['........', '...##...', '....###.', '.#####o#', 't######.', '##....##', '#......#']


def winter():
    U = 2
    c = {
        'fur': ('#8d7763', '#f1ecdf'),
        'eye': ('#141a28', '#121829'),
        'tail': ('#ffffff', '#ffffff'),
        'sn': ('#ffffff', '#dfe8f5'),
        'sh': ('#a9c3d3', '#8fa3c4'),
        'pi': ('#2f6b4a', '#3f8a63'),
        'cap': ('#ffffff', '#f1ecdf'),
    }

    def spr(g, oy):
        o = ''
        for y, row in enumerate(g):
            x = 0
            while x < 8:
                ch = row[x]
                n = x
                while n < 8 and row[n] == ch:
                    n += 1
                if ch != '.':
                    o += R({'#': 'fur', 'o': 'eye', 't': 'tail'}[ch], x * U, oy + y * U, (n - x) * U, U)
                x = n
        return o

    hops = 16
    step = 8
    T = hops * 0.75
    # one hop: sits half of it, then 4 cells in 4 whole-cell moves
    k = []
    for i in range(hops):
        for j, f in enumerate((0, 0.5, 0.625, 0.75, 0.875)):
            k.append(f'{100 * (i + f) / hops:.3f}%{{transform:translateX({-16 + i * step + j * 2}px)}}')
    st = (
        f'.x{{animation:x {T}s step-end infinite -2.25s}}@keyframes x{{{"".join(k)}100%{{transform:translateX(112px)}}}}'
        '.s{animation:s .75s step-end infinite}@keyframes s{0%{opacity:1}50%,100%{opacity:0}}'
        '.r{opacity:0;animation:r .75s step-end infinite}@keyframes r{0%{opacity:0;transform:translateY(0)}50%{opacity:1;transform:translateY(0)}62.5%{opacity:1;transform:translateY(-2px)}87.5%,100%{opacity:1;transform:translateY(0)}}'
    )

    def pine(x, h):
        o = ''
        for i in range(h):
            w = 2 + 2 * i
            o += R('cap' if i == 0 else 'pi', x - w / 2, 16 - 2 * (h - i), w, 2)
        return o

    b = (
        pine(24, 5)
        + pine(33, 3)
        + pine(84, 4)
        + '<g class="x"><g class="s">'
        + spr(SIT, 2)
        + '</g><g class="r">'
        + spr(RUN, 2)
        + '</g></g>'
    )
    b += R('sn', 0, 16, W, 2) + ''.join(R('sh', x, 16, 4, 2) for x in (10, 38, 52, 74, 98))
    return svg(css(c, st), b)


def cells(g, m, U=2, ox=0, oy=0):
    o = ''
    for y, row in enumerate(g):
        x = 0
        while x < len(row):
            ch = row[x]
            n = x
            while n < len(row) and row[n] == ch:
                n += 1
            if ch != '.':
                o += R(m[ch], ox + x * U, oy + y * U, (n - x) * U, U)
            x = n
    return o


# Whole-pixel moves: a class that goes through positions one after another.
def walk(name, pts, T):
    return (
        f'.{name}{{animation:{name} {T}s step-end infinite}}@keyframes {name}{{'
        + ''.join(f'{100 * i / len(pts):.3f}%{{transform:translate({x}px,{y}px)}}' for i, (x, y) in enumerate(pts))
        + '}'
    )


FLIP = lambda T: (
    f'.f1{{animation:f1 {T}s step-end infinite}}.f2{{opacity:0;animation:f2 {T}s step-end infinite}}@keyframes f1{{0%{{opacity:1}}50%,100%{{opacity:0}}}}@keyframes f2{{0%{{opacity:0}}50%,100%{{opacity:1}}}}'
)
two = lambda a, b: f'<g class="f1">{a}</g><g class="f2">{b}</g>'
STEM = lambda c, x, h: R(c, x, 16 - h, 2, h)


def spring():
    c = {
        'gr': ('#5f9e3f', '#5fa04a'),
        'st': ('#3f7a35', '#4a8a45'),
        't1': ('#e0455a', '#f07a8c'),
        't2': ('#e09a1f', '#ecc96a'),
        't3': ('#8a5ab0', '#bf9cf5'),
        'w': ('#d9722b', '#ffb36b'),
        'w2': ('#a8481a', '#e07a35'),
        'bd': ('#3a2a2a', '#f1ecdf'),
    }
    up = ['ww.ww', 'wvbvw', 'wwbww', '.wbw.']
    cl = ['.w.w.', '.wbw.', '.vbv.', '.wbw.']
    m = {'w': 'w', 'v': 'w2', 'b': 'bd'}
    n = 62
    pts = [(-10 + 2 * i, [0, 0, 2, 2, 4, 4, 4, 2, 2, 0][i % 10]) for i in range(n)]
    b = ''
    for x, h, t in ((12, 7, 't1'), (28, 5, 't2'), (48, 7, 't3'), (66, 5, 't1'), (82, 7, 't2'), (98, 5, 't3')):
        b += (
            STEM('st', x + 2, h)
            + R(t, x, 16 - h - 3, 6, 3)
            + R(t, x, 16 - h - 4, 2, 1)
            + R(t, x + 4, 16 - h - 4, 2, 1)
            + R('st', x + 4, 14, 2, 2)
        )
    b += R('gr', 0, 16, W, 2) + f'<g class="x">{two(cells(up, m), cells(cl, m))}</g>'
    return svg(css(c, walk('x', pts[14:] + pts[:14], 9.3) + FLIP(0.3)), b)


def summer():
    c = {
        'gr': ('#6a9a35', '#6f9a45'),
        'st': ('#4a7a2a', '#5a8a40'),
        'pe': ('#e0a000', '#f2c23a'),
        'ce': ('#6a3f1a', '#8a5a2a'),
        'y': ('#e8b010', '#ffd45a'),
        'k': ('#2a2018', '#0c1020'),
        'wi': ('#8fb4c8', '#cfe2f5'),
        'wh': ('#c99a3a', '#d9b25a'),
    }
    a = ['.ww....', '..ww...', '.ykyky.', 'kykykyk', '.ykyky.']
    z = ['.......', '.......', '.ykyky.', 'kykykyk', '.ykwwy.']
    m = {'w': 'wi', 'y': 'y', 'k': 'k'}
    pts = [(-16 + 2 * i, [2, 1, 0, 0, 1, 2, 3, 4, 4, 3][i % 10]) for i in range(66)]
    b = ''
    for x in (14, 50, 86):
        b += STEM('st', x + 3, 8) + R('pe', x, 3, 8, 6) + R('pe', x + 1, 2, 6, 8) + R('ce', x + 2, 4, 4, 4) + R('st', x + 5, 12, 3, 2)
    for x in (29, 38, 66, 75, 104):
        b += (
            STEM('st', x, 5)
            + R('wh', x, 5, 2, 7)
            + R('wh', x - 2, 7, 2, 2)
            + R('wh', x + 2, 6, 2, 2)
            + R('wh', x - 2, 10, 2, 1)
            + R('wh', x + 2, 9, 2, 2)
        )
    b += R('gr', 0, 16, W, 2) + f'<g class="x">{two(cells(a, m), cells(z, m))}</g>'
    return svg(css(c, walk('x', pts[17:] + pts[:17], 7.9) + FLIP(0.16)), b)


def autumn():
    c = {
        'gr': ('#a8722f', '#8a6a3a'),
        'l1': ('#d9722b', '#ef8a3f'),
        'l2': ('#c03a2a', '#e0605a'),
        'l3': ('#c9951a', '#ecc96a'),
        'sp': ('#5a4232', '#a08468'),
        's2': ('#3f2d22', '#7d644c'),
        'fa': ('#d8b48a', '#f0d8b0'),
        'k': ('#1a1210', '#121829'),
        'pu': ('#d9722b', '#ef8a3f'),
        'p2': ('#a84a18', '#c0602a'),
        'st': ('#4a7a2a', '#5fa04a'),
    }
    A = ['..sqsq..', '.sqsqsq.', 'sqsqsqff', 'qsqsqfkf', '.ssssffk']
    f1 = A + ['.f..f...']
    f2 = A + ['..f..f..']
    m = {'s': 'sp', 'q': 's2', 'f': 'fa', 'k': 'k'}
    pts = [(112 - 2 * i, 0) for i in range(66)]
    flip = '<g transform="translate(16,0) scale(-1,1)">'
    b = ''
    for x in (22, 78):
        b += (
            R('pu', x, 11, 10, 5) + R('pu', x + 1, 10, 8, 6) + R('p2', x + 3, 10, 1, 6) + R('p2', x + 6, 10, 1, 6) + R('st', x + 4, 8, 2, 2)
        )
    b += R('gr', 0, 16, W, 2)
    st = walk('x', pts[16:] + pts[:16], 14.5) + FLIP(0.44)
    for i, (x, l, d) in enumerate(((8, 'l1', 0), (40, 'l2', 1.1), (58, 'l3', 2.3), (70, 'l1', 3.1), (100, 'l2', 1.8))):
        p = [(x + [0, 2, 4, 4, 2, 0, 0, 2, 4, 2][k], -4 + 2 * k) for k in range(10)]
        b += f'<g class="v{i}"><rect class="{l}" x="0" y="0" width="4" height="2"/><rect class="{l}" x="2" y="2" width="2" height="1"/></g>'
        st += walk(f'v{i}', p, 3.6).replace('infinite', f'infinite -{d}s')
    b += f'<g class="x">{flip}{two(cells(f1, m, 2, 0, 4), cells(f2, m, 2, 0, 4))}</g></g>'
    return svg(css(c, st), b)


def bread():
    c = {
        'bd': ('#e4e2da', '#2a2c31'),
        'ho': ('#8a8d93', '#5a5e66'),
        'of': ('#a9c9ae', '#1f4a2b'),
        'on': ('#2ea44f', '#4fe07a'),
        'gw': ('#2ea44f', '#4fe07a'),
        'lg': ('#9ea4ad', '#8a96a2'),
    }
    n = 8
    T = 2.8
    st = ''
    b = R('bd', 0, 12, W, 6) + ''.join(R('ho', x, 14, 2, 2) for x in range(3, W, 7))
    for i in range(n):
        x = 7 + 14 * i
        hit = (i, 2 * n - 2 - i)
        N = 2 * n - 2
        # full at each hit, then out over 2.6 places, across the loop's end too
        lit = lambda t: max(0, 1 - min((t - q) % N for q in hit) / 2.6)
        ks = ''.join(f'{100 * j / (2 * N):.2f}%{{opacity:{lit(j / 2):.2f}}}' for j in range(2 * N + 1))
        st += f'.i{i}{{animation:i{i} {T}s step-end infinite}}@keyframes i{i}{{{ks}}}'
        b += R('lg', x - 2, 9, 1, 5) + R('lg', x + 1, 9, 1, 5)
        d = f'M{x - 3.5} 9.500v-4a3.500 3.500 0 0 1 7 0v4z'
        b += f'<g shape-rendering="geometricPrecision"><path class="of" d="{d}"/><g class="i{i}"><circle class="gw" cx="{x}" cy="6" r="6" opacity=".28"/><path class="on" d="{d}"/></g></g>'
    return svg(css(c, st), b)


def candy():
    C = [
        ('#ff3f7f', '#ff3f7f'),
        ('#f07a2a', '#ff8a4a'),
        ('#d9b81f', '#e8d36a'),
        ('#7fb81f', '#a9dc3c'),
        ('#2fa8c4', '#63cfe6'),
        ('#ff3f7f', '#ff3f7f'),
        ('#f07a2a', '#ff8a4a'),
        ('#d9b81f', '#e8d36a'),
    ]
    c = {f'q{i}': v for i, v in enumerate(C)}
    c['sh'] = ('#cfc8b8', '#4a473e')
    c['hi'] = ('#ffffff', '#ffffff')
    c['sd'] = ('#36332c', '#0c0b09')
    st = '.j{animation:j 1.6s cubic-bezier(.3,0,.4,1) infinite}@keyframes j{0%,45%,100%{transform:translateY(0)}20%{transform:translateY(-5.500px)}}'
    b = '<g shape-rendering="geometricPrecision">'
    for i in range(8):
        x = 8 + 13.7 * i
        b += f'<ellipse class="sd" cx="{x:.1f}" cy="15.600" rx="4" ry=".9" opacity=".25"/><g class="j" style="animation-delay:{i * 0.13 - 1.6:.2f}s"><circle class="q{i}" cx="{x:.1f}" cy="11" r="4.600"/><path class="hi" d="M{x - 2.700:.1f} 10.300a3 3 0 0 1 2.400-2.400" fill="none" style="fill:none;stroke:#fff;stroke-width:1.300;stroke-linecap:round;opacity:.75"/></g>'
    b += '</g>' + R('sh', 0, 16, W, 2)
    return svg(css(c, st), b)


def data():
    r = random.Random(7)
    P = 112
    bars = []
    x = 0
    while x < P - 4:
        w = r.choice([1, 1, 1, 2, 2, 3, 4])
        bars.append((x, w, r.choice([14, 14, 14, 9])))
        x += w + r.choice([1, 1, 2, 2, 3])
    c = {'k': ('#171717', '#e5e5e5'), 'g': ('#a3a3a3', '#525252'), 're': ('#d92d2f', '#ff4d4f')}
    off = []
    o = 0
    for s in (6, 0, 14, 2, 0, 20, 8, 0, 4, 16, 0, 12, 10, 0, 18, 2):
        o += s
        off.append((-o, 0))
    assert o == P, o
    st = (
        walk('a', off, 6.4)
        + '.h{animation:h 3.200s linear infinite alternate}@keyframes h{from{transform:translateX(0)}to{transform:translateX(110px)}}'
    )
    b = '<g class="a">' + ''.join(R('k', x + k, 1, w, h) for k in (0, P) for x, w, h in bars) + '</g>'
    b += R('g', 0, 16, W, 1) + '<g class="h">' + R('re', 0, 0, 2, 18) + '</g>'
    return svg(css(c, st), b)


COT = {
    'wa': ('#8a5a3a', '#6a4632'),
    'w2': ('#6a4028', '#4f3324'),
    'li': ('#ffb93f', '#ffd36a'),
    'sn': ('#ffffff', '#e4e9f7'),
    'sh': ('#aebbd6', '#8f97c0'),
    'ch': ('#7a6a6a', '#5f5560'),
    'sm': ('#8f98b4', '#a9a7bd'),
    'fl': ('#8fa0c4', '#f1f4ff'),
    'pi': ('#2f6b4a', '#3f7a5c'),
    'do': ('#4a2c1c', '#2f1d16'),
}


def cottage():
    st = ''
    b = ''
    for i in range(4):
        p = [
            (
                22 + 2 * k + (k // 3) * 2,
                max(0, 4 - [0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4][k]),
            )
            for k in range(32)
        ]
        st += (
            walk(f'm{i}', p, 9.6).replace('infinite', f'infinite -{i * 2.4:.1f}s')
            + f'.n{i}{{animation:n 9.6s step-end infinite -{i * 2.4:.1f}s}}'
        )
        b += f'<g class="n{i}"><g class="m{i}">' + R('sm', 0, 0, 4, 2) + R('sm', 2, -1 if i % 2 else 2, 4, 1) + '</g></g>'
    st += '@keyframes n{0%{opacity:.95}40%{opacity:.7}65%{opacity:.45}85%{opacity:.2}}.w{animation:w 2.6s step-end infinite}@keyframes w{0%{opacity:1}40%{opacity:.75}55%{opacity:1}80%{opacity:.85}}'
    for i in range(9):
        x = 34 + (i * 37) % 76
        p = [(x + [0, 0, 2, 2, 2, 0, 0, 0, -2][k], -2 + 2 * k) for k in range(9)]
        st += walk(f'z{i}', p, 3.6).replace('infinite', f'infinite -{(i * 1.3) % 3.6:.1f}s')
        b += f'<g class="z{i}">' + R('fl', 0, 0, 2 if i % 3 == 0 else 1, 2 if i % 3 == 0 else 1) + '</g>'
    for x, h in ((52, 4), (60, 3), (94, 5)):
        for i in range(h):
            b += R('sn' if i == 0 else 'pi', x - 1 - i, 16 - 2 * (h - i), 2 + 2 * i, 2)
    b += (
        R('ch', 20, 3, 4, 5)
        + R('sn', 20, 2, 4, 1)
        + R('wa', 4, 8, 22, 8)
        + R('w2', 4, 10, 22, 1)
        + R('w2', 4, 13, 22, 1)
        + R('sn', 2, 7, 26, 2)
        + R('sn', 5, 5, 20, 2)
        + R('sn', 9, 3, 11, 2)
        + R('sh', 2, 9, 26, 1)
    )
    b += (
        R('do', 18, 11, 4, 5)
        + '<g class="w">'
        + R('li', 7, 11, 3, 3)
        + R('li', 12, 11, 3, 3)
        + '</g>'
        + R('sn', 0, 16, W, 2)
        + ''.join(R('sh', x, 17, 6, 1) for x in (30, 46, 70, 86, 104))
    )
    return svg(css(COT, st), b)


def painted():
    st = '.w{animation:w 2.6s ease-in-out infinite}@keyframes w{0%,100%{opacity:1}50%{opacity:.75}}'
    b = '<g shape-rendering="geometricPrecision">'
    st += '.m{opacity:0;animation:m 8s linear infinite}@keyframes m{0%{opacity:0;transform:translate(0,2px) scale(.5)}8%{opacity:.8}60%{opacity:.4}100%{opacity:0;transform:translate(66px,1px) scale(1.350)}}.z{animation:z 4.200s linear infinite}@keyframes z{from{transform:translate(0,-3px)}50%{transform:translate(2.500px,7px)}to{transform:translate(0,18px)}}'
    for i in range(5):
        b += f'<g transform="translate(23,3)"><g class="m" style="animation-delay:-{i * 1.6:.1f}s"><ellipse class="sm" rx="3.600" ry="1.900"/><ellipse class="sm" cx="2.500" cy="-.8" rx="2.400" ry="1.500"/></g></g>'
    for i in range(10):
        b += f'<circle class="fl z" cx="{34 + (i * 37) % 76}" cy="0" r="{(0.7, 1, 0.6)[i % 3]}" style="animation-delay:-{(i * 1.3) % 4.2:.1f}s"/>'
    for x, h in ((53, 8), (61, 6), (95, 10)):
        b += f'<path class="pi" d="M{x} {16 - h}l{h * 0.32:.1f} {h * 0.5:.1f}h-{h * 0.14:.1f}l{h * 0.26:.1f} {h * 0.5:.1f}h-{h * 0.88:.1f}l{h * 0.26:.1f}-{h * 0.5:.1f}h-{h * 0.14:.1f}z"/><path class="sn" d="M{x} {16 - h}l{h * 0.2:.1f} {h * 0.3:.1f}q-{h * 0.2:.1f}-{h * 0.1:.1f}-{h * 0.4:.1f} 0z"/>'
    b += '<rect class="ch" x="20" y="2.500" width="3.500" height="6"/><rect class="sn" x="19.600" y="1.700" width="4.300" height="1.400" rx=".7"/><rect class="wa" x="5" y="8" width="20" height="8.500"/><path class="w2" d="M5 10.200h20v.6h-20zM5 12.500h20v.6h-20zM5 14.800h20v.6h-20z"/><path class="sh" d="M1.500 9.900q1-1.400 3-2.200L13 2.800q2-1 4 0l8.500 4.900q2 .8 3 2.200z"/><path class="sn" d="M1.500 9q1-1.200 3-2L13 2.200q2-1 4 0L25.500 7q2 .8 3 2-3 .9-5 .1-3 1-6 0-3 1-6 0-3 1-6 0-2 .7-4-.1z"/><path class="do" d="M18 16.500v-4q0-1.500 1.800-1.500t1.800 1.500v4z"/><g class="w"><rect class="li" x="7.500" y="11" width="3.200" height="3.200" rx=".4"/><rect class="li" x="12.500" y="11" width="3.200" height="3.200" rx=".4"/></g>'
    b += '<path class="sn" d="M0 16.200q14-1.200 30-.2t34-.2 48 .3v2h-112z"/></g>'
    return svg(css(COT, st), b)


def mushroom():
    # The village behind the desk's window: toadstool lamps along the lane light one after the other,
    # stay lit, and go out together. At rest (Reduce Motion) all of them are lit.
    T = 6
    lamps = [(35, 0.78), (50, 0.95), (65, 0.78)]
    c = {
        'ol': ('#5b2a0c', '#2a1206'),
        'cp': ('#b23a1c', '#8f2c12'),
        'hot': ('#f4561c', '#ff7a38'),
        'dt': ('#ffe9b8', '#ffe3a6'),
        'st': ('#d9b77c', '#a98852'),
        'sl': ('#fff0c8', '#ffedb8'),
        'gr': ('#8fa83a', '#6f9034'),
        'gd': ('#647f26', '#456024'),
        'rf': ('#ea6a1c', '#d85f1c'),
        'rd': ('#b8470f', '#9c3d10'),
        'wl': ('#f6dfae', '#d9bd86'),
        'tm': ('#7a3c12', '#5b2b0e'),
        'wi': ('#4f9cc4', '#ffd569'),
        'lf': ('#8fa32a', '#6f8a2b'),
        'lh': ('#c9bf35', '#9db03a'),
    }
    cap = 'M-5.900-5.700C-5.600-9.500-3-12 0-12S5.600-9.500 5.900-5.700Q5.900-5.300 5.400-5.300H-5.400Q-5.900-5.300-5.900-5.700z'
    st = f'.l{{animation:{T}s linear infinite}}'
    for i in range(len(lamps)):
        on = 6 + 22 * i
        st += f'.l{i}{{animation-name:l{i}}}@keyframes l{i}{{0%,{on}%{{opacity:0}}{on + 8}%,90%{{opacity:1}}98%,100%{{opacity:0}}}}'

    def lamp(i, x, s):
        return (
            f'<g transform="translate({x} 16) scale({s})"><ellipse class="l l{i}" cy="-6.500" rx="11" ry="10" fill="url(#g)"/>'
            '<path class="ol" d="M-2.400-6h4.800q-.3 2.600.7 5.200Q3.300.3 2.300.3h-4.600Q-3.300.3-3.100-.8q1-2.600.7-5.200z"/>'
            '<path class="st" d="M-1.600-6h3.200q-.2 2.800.6 5.500h-4.400q.8-2.700.6-5.500z"/>'
            '<path class="ol" d="M-6.700-5.600C-6.500-10-3.500-12.800 0-12.800S6.500-10 6.700-5.600Q6.700-4.500 5.500-4.500H-5.500Q-6.700-4.500-6.700-5.600z"/>'
            f'<path class="cp" d="{cap}"/>'
            f'<g class="l l{i}"><path class="hot" d="{cap}"/><path class="sl" d="M-1.600-4.500h3.200q0 2 .6 4h-4.400q.6-2 .6-4z"/></g>'
            '<ellipse class="dt" cx="-2.700" cy="-8.600" rx="1.300" ry="1.200"/><ellipse class="dt" cx="1.500" cy="-10" rx="1.200" ry="1"/><ellipse class="dt" cx="3.400" cy="-7.100" rx="1.100" ry="1"/></g>'
        )

    def house(x, s):
        return (
            f'<g transform="translate({x} 16) scale({s})"><path class="rd" d="M13.500-16h2.600v4h-2.600z"/><path class="tm" d="M2.500-7.500h15V0h-15z"/>'
            '<path class="wl" d="M3.300-7h3.700v7H3.300zM7.800-7h5v7h-5zM13.600-7h3.100v7h-3.100z"/><path class="tm" d="M4-4h2.300V0H4z"/><path class="wi" d="M8.700-5.200h3.200v3H8.700z"/>'
            '<path class="ol" d="M4.500-14.200h11q.6 0 .9.500l3.500 6.200q.4 1-.6 1H.7q-1 0-.6-1l3.500-6.200q.3-.5.9-.5z"/>'
            '<path class="rf" d="M4.800-13.400h10.400l3.600 6.200H1.200z"/><path class="rd" d="M3.800-11.600h12.400l.4.700H3.400zM2.600-9.500h14.800l.4.700H2.200z"/></g>'
        )

    def tree(x, s):
        return (
            f'<g transform="translate({x} 16) scale({s})"><path class="tm" d="M-1-6h2l.5 6h-3z"/>'
            '<path class="gd" d="M-6-7a3.500 3.500 0 0 1 2-5 4 4 0 0 1 7.500-.5A3.600 3.600 0 0 1 6-7a3 3 0 0 1-3.500 2.500h-5A3 3 0 0 1-6-7z"/>'
            '<path class="lf" d="M-5-8a3 3 0 0 1 2-3.500 3.400 3.400 0 0 1 6-.5A3 3 0 0 1 4.500-8q-2 1.500-4.500.8T-5-8z"/><path class="lh" d="M-2.800-10a2.200 2.200 0 0 1 3.600-1.800q-1 2-3.600 1.800z"/></g>'
        )

    b = (
        '<defs><radialGradient id="g"><stop offset=".3" stop-color="#ffb52e" stop-opacity=".6"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient></defs>'
        '<g shape-rendering="geometricPrecision">'
        + house(1, 0.98)
        + tree(105, 0.95)
        + house(78, 0.8)
        + ''.join(lamp(i, x, s) for i, (x, s) in enumerate(lamps))
        + '<path class="gd" d="M1.500 15.500h109q1.500 0 1.500 1.250T110.500 18h-109Q0 18 0 16.750t1.500-1.250z"/><path class="gr" d="M1.500 15.500h109q1 0 1.300.8H.2q.3-.8 1.300-.8z"/></g>'
    )
    return svg(css(c, st), b)
