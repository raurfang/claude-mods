"""The boss fight's monsters: four kinds, one per kind of code-review finding (ART.md,
"Monsters"), each drawn at three sizes.

One art pixel is one CSS pixel, as on the pets, so a small, a medium and a boss monster
are three drawings, not one drawing scaled. A kind is one function that places its
shapes on a frame `S` pixels wide in units of S / 16 and rounds them to whole pixels
there; the faces, stars and lines have a drawing of their own for each size. Within an
animation nothing is scaled: a frame is a pose, moved by whole pixels.
"""

import math
from functools import lru_cache

from pets import canvas as c, effects as fx
from pets.canvas import OUTLINE, OUTLINE_LIT, SHADOW, Frame, grid, mottle

SIZES = {'small': 32, 'medium': 48, 'boss': 64}  # one frame's side, in art pixels
KINDS = ('beetle', 'snail', 'ghost', 'slime')
SHEETS = ('idle', 'hit', 'knockedOut', 'march')

# highlight -> deep, as the pets' ramps: shadows lean plum
SHELL = ['#c4f7e6', '#84dcdf', '#8a9cf0', '#646bd6', '#4a44a8', '#352e7a', '#251f55']
HEAD = ['#cfd6ff', '#aab3f7', '#8a92ec', '#6f76dc', '#565bc0', '#433f97', '#332d70']
OCHRE = ['#fff2bd', '#ffe08c', '#f3bd57', '#d99a42', '#b57434', '#8a5230', '#63392c']
SLUG = ['#eef3cf', '#dce5b6', '#c3d09c', '#a5b588', '#869678', '#69776a', '#51595a']
BONE = ['#ffffff', '#fffaf0', '#f3ebe2', '#dfd2e2', '#c4b3da', '#a18dc4', '#7c69a3']
LIME = ['#fbffd2', '#e6fb95', '#c6ee62', '#a3d84c', '#7bbb42', '#54953f', '#3b7040']

FACE = {'O': OUTLINE, 'W': '#ffffff', 'i': '#6f4d80', 'm': '#5a2235', 'n': '#f0607a'}
STAR = {'s': '#fff3b0', 'g': '#ffc54d', 'h': '#d98a2e', 'O': OUTLINE}

# The face of each size: the eyes (both the same drawing, one light), the gap between
# them, a brow over the left eye (mirrored over the right one) and the mouths.
FACES = {
    'small': {
        'open': ['OO.', 'OOO', 'WOO', 'OOi'], 'shut': ['...', '...', 'OOO', '...'], 'gap': 4,
        'right': ['.OO', 'OOO', 'WOO', 'OOi'],
        'brow': [], 'mouth': ['mmmm', '.W..'], 'bared': ['mmmmmm', 'mWmmWm', '.mmmm.'], 'ouch': ['.mm.', 'm..m'],
    },
    'medium': {
        'open': ['.OOO', 'OWWO', 'OWOO', 'OOOO', '.Oi.'], 'shut': ['....', '....', 'O..O', '.OO.', '....'], 'gap': 5,
        'brow': ['OO...', '.OOO.'], 'mouth': ['mmmmmm', '.W..W.'],
        'bared': ['mmmmmmmm', 'mWWmmWWm', 'mWnnnnWm', '.mmmmmm.'], 'ouch': ['.mm.m', 'm..m.'],
    },
    'boss': {
        'open': ['.OOO.', 'OWWOO', 'OWWOO', 'OOOOO', 'OOOiO', '.Oii.'],
        'shut': ['.....', '.....', 'O...O', 'OO.OO', '.OOO.', '.....'], 'gap': 7,
        'brow': ['OO.....', 'OOOO...', '..OOOO.'], 'mouth': ['mmmmmmmmm', '.WW...WW.', '.W.....W.'],
        'bared': ['mmmmmmmmmmm', 'mWWmWWWmWWm', 'mWnnnnnnnWm', 'mmWmWWWmWmm', '.mmmmmmmmm.'],
        'ouch': ['.mm..mm.', 'mmmmmmmm', 'm..mm..m'],
    },
}
STARS = {
    'small': ['..g..', '.gsg.', 'gsssg', '.gsh.', '..h..'],
    'medium': ['...g...', '...g...', '..gsg..', 'ggsssgg', '..gsh..', '...h...', '...h...'],
    'boss': ['....g....', '....g....', '...gsg...', '..gsssg..', 'ggsssssgg', '..gsssh..', '...gsh...', '....h....',
             '....h....'],
}


# ---------------------------------------------------------------- shapes
def blob(cx, cy, rx, ry, p=2.2, q=None):
    """The pixels of a rounded shape, {(x, y): (u, v)}: exponent `p` above its middle,
    `q` below."""
    out = {}
    for y in range(round(cy - ry), round(cy + ry)):
        v = (y + .5 - cy) / ry
        e = p if v < 0 else q or p
        half = rx * max(0, 1 - abs(v) ** e) ** (1 / e)
        for x in range(round(cx - half), round(cx + half)):
            out[x, y] = ((x + .5 - cx) / rx, v)
    return out


def shaded(shape, ramp, rough=.12):
    return {q: ramp[c.lit(u, v, rough)] for q, (u, v) in shape.items()}


def inked(px, S):
    """One layer with its own outline, so where layers overlap a line parts them."""
    return c.outlined(px, right=S * .58, low=S * .72)


def limb(points, wide, colours):
    """A line `wide` pixels thick through whole-pixel points: light on its left side."""
    px = {}
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
            for dx in range(wide):
                for dy in range(wide):
                    px[x + dx, y + dy] = colours[min(dx, len(colours) - 1)]
    return px


def ringed(px):
    """A thin part with the outline round it, not cut into it."""
    out = {}
    for x, y in px:
        for q in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            out[q] = OUTLINE
    return {**out, **px}


def plugged(px, S):
    """The drawing with every enclosed gap filled with the outline's colour: a page
    showing through between the snail's neck and its shell reads as a hole."""
    empty = {(x, y) for x in range(-1, S + 1) for y in range(-1, S + 1)} - set(px)
    stack = [(-1, -1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in empty:
            empty.remove((x, y))
            stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return {**px, **{q: OUTLINE for q in empty}}


def recoil(size):
    """How far a hit throws a monster back, away from the pet, in pixels."""
    return max(2, SIZES[size] // 16 - 1)


# ---------------------------------------------------------------- the four kinds
# Each takes the size and a pose and returns the pixels, and the face's middle column and
# top row. Pose: `step` of the loop 0-3, `down` 0-1 how squashed,
# `walk`, and for the snail `right`, facing right.
WAVE = (0, 1, 2, 1)  # a loop's four steps, as a rise and a fall


def beetle(size, step=0, down=0, walk=False, **_):
    S = SIZES[size]
    k = S // 16
    m = S // 2
    ground = S - 2
    drop = round(2 * k * down)
    px = {}
    # legs: three to a side, the middle one longest; walking lifts every other one
    w = 1 if k == 2 else 2
    far = m - 2 - w - recoil(size)  # the longest leg stays in the frame in a recoil
    for side in (-1, 1):
        for n, (short, knee) in enumerate(((.7, 9.6), (0, 11.2), (1.4, 12.8))):
            out = far - round(short * k)
            up = (k if walk and (n + (side > 0)) % 2 == step // 2 else 0)
            hip = (m + side * 3 * k, round((8.6 + n) * k) + drop // 2)
            bend = (m + out if side > 0 else m - out - w, min(ground - 3, round(knee * k) + drop // 2) - up)
            foot = (bend[0] + (side if n == 2 else 0), ground - w - 1 - up)
            leg = limb((hip, bend, foot), w, (HEAD[3], HEAD[4]) if side < 0 else (HEAD[4], HEAD[5]))
            px.update(ringed(leg))
    # antennae with a club at the tip; the loop swings them
    top = round(1.9 * k) + drop
    swing = (0, 0, 1, 1)[step] * (k - 1)
    for side in (-1, 1):
        root = (m + side * round(1.6 * k) - (side > 0), top + k)
        mid = (m + side * round(2.7 * k) - (side > 0), top - round(.4 * k))
        tip = (m + side * (round(4.1 * k) + swing) - (side > 0), top - math.floor(.8 * k) + swing // 2)
        line = limb((root, mid, tip), 1, (HEAD[3],))
        r = 1 if k == 2 else 2
        for x in range(r + 1):
            for y in range(r + 1):
                if r == 1 or (x, y) != (2, 2):
                    line[tip[0] + x - (r if side < 0 else 0), tip[1] + y - 1] = HEAD[1 if x + y < r else 3]
        px.update(ringed(line))
    wide = round(.5 * k * down)
    head = blob(m, 10.7 * k + drop / 2, 4.5 * k + wide, 3.7 * k - drop / 3, 2.4, 2.8)
    px.update(inked(shaded(head, HEAD), S))
    # the shell: two wing cases, a groove along each, a plate where they meet
    cy, ry = 5.4 * k + drop * .8, 3.8 * k - drop / 5
    shell = blob(m, cy, 5.8 * k + wide, ry, 2.1, 4.5)
    cases = {}
    for (x, y), (u, v) in shell.items():
        s = c.lit(u, v, .1)
        bow = abs(u) / max(.2, math.sqrt(max(.04, 1 - v * v * .8)))
        if k > 2 and v > -.62 and abs(bow - .52) < .55 / (k * 5.7):
            s += 1
        cases[x, y] = SHELL[min(6, s)]
    for (x, y), (u, v) in shell.items():
        plate = v < -.52 and abs(x + .5 - m) < (-.45 - v) * 4.6 * k
        if plate:
            cases[x, y] = SHELL[5]
        elif x == m - 1 or (k == 4 and x == m and v > .5):
            cases[x, y] = OUTLINE
        elif x == m and k > 2 and v < .4:
            cases[x, y] = SHELL[1 if v < 0 else 2]
    px.update(inked(cases, S))
    return px, (m, round((9.4 if k == 2 else 9.6) * k + drop * .75))


def slime(size, step=0, down=0, walk=False, **_):
    S = SIZES[size]
    k, m, ground = S // 16, S // 2, S - 2
    rise = round(WAVE[step] * k / 3) - round(2.6 * k * down)
    wide = round(1.1 * k * down) + (round(k / 3) if not down and not WAVE[step] else 0)
    top = ground - 9 * k - rise
    body = {}
    for y in range(top, ground):
        t = (y + .5 - top) / (ground - top)
        spread = max(0, (t - .62) / .38)
        half = (5 * k + wide) * math.sqrt(1 - (1 - min(1, t / .8)) ** 2.1) + 1.1 * k * spread * spread * (3 - 2 * spread)
        if y == ground - 1:
            half -= 1
        for x in range(round(m - half), round(m + half)):
            body[x, y] = ((x + .5 - m) / (half + .01) * min(1, .62 + t * .5), t * 1.75 - .95)
    px = {}
    for (x, y), (u, v) in body.items():
        z = c.lit(u, v * .85, .12)
        # jelly: the light that went in at the top left comes out low on the right
        if (u - .45) ** 2 / .16 + (v - .3) ** 2 / .2 < 1 and z >= 3:
            z -= 1
        px[x, y] = LIME[min(6, z)]
    # a hard gloss, bubbles inside, and drips along the foot
    gx, gy = round(m - 3.1 * k), round(top + 1.5 * k)
    for x, y in blob(gx + .7 * k, gy + .5 * k, 1.1 * k, .7 * k, 2):
        if (x, y) in px:
            px[x, y] = '#ffffff'
    if k > 2:
        px[gx - k // 2, gy + round(1.8 * k)] = px[gx - k // 2, gy + round(1.8 * k) + 1] = '#ffffff'
    for bx, by, r in ((3.9, 4.2, .75), (3.0, 2.4, .45), (-4.1, 6.2, .5))[:k - 1]:
        ring = blob(m + bx * k, top + by * k + WAVE[step] // 2, r * k, r * k, 2)
        for q, (u, v) in ring.items():
            if q in px:
                px[q] = LIME[0] if u + v < -.3 else LIME[2 if u + v < .5 else 5]
    return inked(px, S), (m, round(top + 3.9 * k - (k * down)))


def ghost(size, step=0, down=0, walk=False, **_):
    S = SIZES[size]
    k, m = S // 16, S // 2
    top = round(1.6 * k) + round(2.6 * k * down)
    half = 4.7 * k + round(.8 * k * down)
    hem = round(12.4 * k)
    px, uv = {}, {}
    for y in range(top, hem + round(1.4 * k)):
        t = (y + .5 - top) / (4.9 * k)
        w = half * math.sqrt(max(0, 1 - (1 - min(1, t)) ** 2))
        flare = max(0, (y - 9.5 * k) / (4 * k)) * .7 * k
        for x in range(round(m - w - flare), round(m + w + flare)):
            # the hem's three lobes, their tips drifting with the loop
            u = (x + .5 - m) / (w + flare + .01)
            phase = (u + 1) * 1.5 + (WAVE[step] - 1) * .16 * (1 - u * u)
            if y >= hem + 1.3 * k * abs(math.sin(math.pi * phase)) - .3 * k:
                continue
            uv[x, y] = ((x + .5 - m) / (half + flare + .01), (y - top) / (hem - top) * 1.5 - .95)
    for q, (u, v) in uv.items():
        s = c.lit(u * .97, max(-.95, min(.55, v)) * .75, .12)
        x, y = q
        # folds running down into the hem
        fold = math.sin((x - m) / (1.25 * k) + .6)
        if y > 9.6 * k and fold > .72:
            s += 1
        px[q] = BONE[min(6, max(0, s))]
    px = inked(px, S)
    arms = {}
    for side in (-1, 1):
        lift = round(k * (.5 if (step // 2) == (side > 0) else 0))
        a = blob(m + side * (half + .1 * k), 8.2 * k - lift + 1.6 * k * down, 1.35 * k, 1.1 * k, 2)
        arms.update(inked({q: BONE[(1 if side < 0 else 3) + (u + v > .3) + (u + v > .9)] for q, (u, v) in a.items()}, S))
    return {**px, **arms}, (m, round(top + 3.6 * k - .6 * k * down))


def snail(size, step=0, down=0, walk=False, right=False, **_):
    S = SIZES[size]
    k, ground = S // 16, S - 2
    flip = (lambda x: S - 1 - x) if right else (lambda x: x)
    slide = round(WAVE[step] * k / 3) if walk else 0
    drop = round(1.9 * k * down)
    px = {}
    hx = 3.7 * k - slide  # the head's middle, facing left
    head_top = 5.3 * k + drop
    # stalks behind the head, an eye-knob on each
    w = 1 if k == 2 else 2
    sway = (0, 0, 1, 1)[step] * (k // 2)
    for n, (dx, up) in enumerate(((-.9 if k == 2 else -1.2, 2.5), (1.1, 2.8))):
        x0, y0 = round(hx + dx * k), round(head_top + k)
        tip = (x0 + (-sway if n == 0 else sway) + (-1 if n == 0 else 1), round(head_top - up * k) + drop // 2)
        line = limb(((x0, y0), tip), w, (SLUG[3], SLUG[4]))
        for q in blob(tip[0] + w / 2, tip[1], .62 * k, .62 * k, 2):
            line[q] = SLUG[1 if q[0] <= tip[0] and q[1] < tip[1] else 3]
        px.update({(flip(x), y): v for (x, y), v in ringed(line).items()})
    # foot and neck as one body
    foot = {}
    for y in range(round(11.4 * k), ground):
        t = (y + .5 - 11.4 * k) / (ground - 11.4 * k)
        x0 = 1.6 * k - slide + (1 - t) * .5 * k
        x1 = 14.6 * k - slide * .5 - (1 - t) ** 2 * 3.2 * k
        for x in range(round(x0), round(x1)):
            foot[x, y] = ((x - x0) / (x1 - x0) * 2 - 1, t * 1.3 - .55)
    neck = {}
    for (x, y), (u, v) in blob(hx, (head_top + ground) / 2, 2.55 * k, (ground - head_top) / 2, 2.6, 5).items():
        neck[x, y] = (u, v)
    body = {}
    for shape in (foot, neck):
        for (x, y), (u, v) in shape.items():
            body[flip(x), y] = SLUG[min(6, c.lit(-u * .9 if right else u * .9, v * .8, .12))]
    for (x, y) in list(body):  # the sole: a paler rim over it, grooves in it
        if y >= ground - round(1.1 * k):
            body[x, y] = SLUG[4 if (x + step) % (2 * k) else 5]
    px.update(inked(body, S))
    # the shell: one whorl winding in, shaded across its width
    cx, cy, r = 9.6 * k, 8.1 * k + drop * .35, 4.75 * k
    turns = {2: 2.05, 3: 2.35, 4: 2.6}[k]
    coil = {}
    for (x, y), (u, v) in blob(cx, cy, r, r, 2).items():
        rad, ang = math.hypot(u, v), math.atan2(v, u) / (2 * math.pi)
        at = rad * turns + ang + .22
        across = at % 1
        s = c.lit(-u if right else u, v, .1)
        s += (across < .2) * 2 - (.45 < across < .78) * 1
        s = max(0, min(6, s))
        if rad * turns < .32:
            s = 5
        ridge = k > 2 and across > .3 and round((ang * 24 + rad * 3)) % 3 == 0
        coil[flip(x), y] = OCHRE[min(6, s + ridge)]
    px.update(inked(coil, S))
    return plugged(px, S), (flip(round(hx - .35 * k)), round(head_top + 1.9 * k))


DRAW = {'beetle': beetle, 'slime': slime, 'ghost': ghost, 'snail': snail}


# ---------------------------------------------------------------- faces
def expression(px, size, kind, at, look):
    """The face on the body's own pixels: `look` is 'rest', 'bared' or 'ouch'. The snail
    is seen from the side: one eye, and it flinches instead of baring its teeth."""
    f, k = FACES[size], SIZES[size] // 16
    m, y = at[0], at[1]
    is_right = kind == 'snail-right'
    side_on = kind.startswith('snail')

    def lay(rows, x0, y0, flipped=False):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row[::-1] if flipped else row):
                if ch != '.' and (x0 + i, y0 + j) in px:
                    px[x0 + i, y0 + j] = FACE[ch]

    shut = look == 'ouch' or (side_on and look == 'bared')
    eye = f['shut' if shut else 'open']
    w, h, gap = len(eye[0]), len(eye), f['gap']
    if side_on:
        x = m - w // 2 + (1 if is_right else 0)
        lay(eye, x, y)
        mouth = f['ouch'] if shut else [f['mouth'][0][:k + 1]]
        mw = len(mouth[0])
        lay(mouth, m + (1 if is_right else -1) * round(1.1 * k) - mw // 2, y + h + max(1, k // 2))
        return
    left = m - gap // 2 - w
    right = m + gap - gap // 2
    lay(eye, left, y)
    lay(eye if shut else f.get('right', eye), right, y)
    if f['brow'] and not shut:
        bw = len(f['brow'][0])
        lay(f['brow'], left + w - bw + 1, y - len(f['brow']) + 1)
        lay(f['brow'], right - 1, y - len(f['brow']) + 1, flipped=True)
    mouth = f[{'rest': 'mouth', 'bared': 'bared', 'ouch': 'ouch'}[look]]
    lay(mouth, m - len(mouth[0]) // 2, y + h + (0 if look == 'bared' and k > 2 else 0 if k == 2 else 1))


# ---------------------------------------------------------------- frames
drawn = set()  # every pose drawn so far, for test_art.py


@lru_cache(maxsize=None)
def body(kind, size, step=0, down=0, walk=False):
    """One pose without face or shadow: (pixels, face position)."""
    drawn.add((kind, size, step, down, walk))
    right = kind == 'snail' and walk
    px, at = DRAW[kind](size, step=step, down=down, walk=walk, right=right)
    return px, at


def bounds(px):
    xs, ys = [x for x, _ in px], [y for _, y in px]
    return min(xs), min(ys), max(xs), max(ys)


def ground_shadow(F, px, dx=0, lift=0):
    """Solid, two rows, under the body where it stands; narrower the higher it is."""
    S = F.w
    left, _t, right, _b = bounds({q: 1 for q in px if q[1] > S * .45})
    m, half = (left + right + 1) / 2 + dx, (right - left + 1) / 2 - S // 16 - lift // 2
    for y, h in ((S - 2, half), (S - 1, half - S // 16)):
        for x in range(round(m - h), round(m + h)):
            F.put(x, y, SHADOW, only_empty=True)


def frame(kind, size, look='rest', step=0, down=0, walk=False, dx=0, dy=0, lean=0):
    S = SIZES[size]
    px, at = body(kind, size, step, down, walk)
    px = dict(px)
    expression(px, size, 'snail-right' if kind == 'snail' and walk else kind, at, look)
    F = Frame(S, S)
    for (x, y), v in px.items():
        F.put(x + dx + (round(lean * (1 - y / S)) if lean else 0), y + dy, v)
    ground_shadow(F, px, 0, -dy + (2 * (S // 16) if kind == 'ghost' else 0))
    return F


def flash(F):
    """The hit flash: every pixel but the outline and the shadow in white."""
    keep = {c.rgb(OUTLINE), c.rgb(OUTLINE_LIT), c.rgb(SHADOW)}
    F.px = {q: v if v in keep else c.rgb('#ffffff') for q, v in F.px.items()}
    return F


def stars(F, size, px, step):
    """Three stars circling over a knocked-out head, the far one behind it."""
    rows, k = STARS[size], F.w // 16
    left, top, right, _b = bounds(px)
    m, reach, n = (left + right) // 2, (right - left) // 2 - k, len(rows)
    y0 = max(1, top - n - k // 2)
    spots = (((-1, 1), (0, 0), (1, 1)), ((-.6, 0), (.2, 1), (.95, 0)))[step]
    for u, low in spots:
        x = min(max(1, m + round(u * reach) - n // 2), F.w - n - 1)
        grid(F, rows, x, y0 + low * k, STAR)


def cloud(size, big):
    """The cloud a monster vanishes in, then what is left of it."""
    S = SIZES[size]
    k, F = S // 16, Frame(S, S)
    m, y = S / 2, 9.5 * k
    if big:
        balls = [(m - 3.6 * k, y + .8 * k, 2.4 * k), (m, y - 1.2 * k, 3.4 * k), (m + 3.4 * k, y + .2 * k, 2.8 * k),
                 (m - .6 * k, y + 2 * k, 2.6 * k)]
        puffs = [balls]
    else:
        puffs = [[(m - 5 * k, y - 1.2 * k, 1.5 * k)], [(m + 4.6 * k, y - 2.4 * k, 1.7 * k), (m + 3.2 * k, y - 1.6 * k, 1 * k)],
                 [(m + .4 * k, y + 2.8 * k, 1.2 * k)]]
    for balls in puffs:
        rows = fx._cloud(*balls)
        x0 = min(math.floor(bx - r + .5) for bx, _y, r in balls)
        y0 = min(math.floor(by - r + .5) for _x, by, r in balls)
        grid(F, rows, x0, y0, fx.C)
    return F


# Frames per second. hit: 3 frames in the fight's 600 ms. knockedOut: 6 frames, the
# empty last one reached at 833 ms, inside the fight's 900 ms.
FPS = {'idle': 4, 'hit': 5, 'knockedOut': 6, 'march': 8}


def bob(kind, size, step):
    return -round(WAVE[step] * (SIZES[size] // 16) / 2) if kind == 'ghost' else 0


def idle(kind, size, look='rest'):
    """Four frames: antennae and stalks twitch, the ghost bobs, the slime swells."""
    return [frame(kind, size, look, step=s, dy=bob(kind, size, s)) for s in range(4)]


def march(kind, size):
    """Four frames of a walk in place; the fight's TypeScript moves the monster off."""
    k = SIZES[size] // 16
    if kind == 'slime':  # a hop: gather, off the ground, over, land
        return [frame(kind, size, step=0, down=.45), frame(kind, size, step=2, dy=-k),
                frame(kind, size, step=2, dy=-round(1.6 * k)), frame(kind, size, step=1)]
    if kind == 'ghost':
        return [frame(kind, size, step=s, dy=bob(kind, size, s), lean=1.6 * k) for s in range(4)]
    return [frame(kind, size, step=s, walk=True) for s in range(4)]


def sheets(kind, size):
    """{sheet: (frames, fps)} for one kind at one size, in SHEETS order."""
    back = recoil(size)
    hit = [flash(frame(kind, size, 'ouch', dx=back)), frame(kind, size, 'ouch', dx=back), frame(kind, size)]
    ko = []
    for step in range(3):
        F = frame(kind, size, 'ouch', down=1)
        if step:
            stars(F, size, body(kind, size, 0, 1)[0], step - 1)
        ko.append(F)
    ko += [cloud(size, True), cloud(size, False), Frame(SIZES[size], SIZES[size])]
    out = {'idle': idle(kind, size), 'hit': hit, 'knockedOut': ko, 'march': march(kind, size)}
    return {name: (frames, FPS[name]) for name, frames in out.items()}


def hover(kind, size):
    """The idle frames with the hovered face: teeth bared, or the snail's flinch."""
    return idle(kind, size, 'bared')
