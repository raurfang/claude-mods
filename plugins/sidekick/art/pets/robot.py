"""Robot (Factory Floor): a steel head with a screen for a face, a beacon on top, a
hazard band round the chest, yellow grippers and feet.

Its parts are rigid: a pose moves the head over the chest (it sinks into it in a squash,
and stands on a neck in a stretch) and bends the arms. No part is drawn anew for a pose."""

from pets import canvas as c
from pets.canvas import CX, OUTLINE

NAME = 'robot'
STEEL = ['#fff8e6', '#e2d3bf', '#c6b4a4', '#a69488', '#857670', '#695a5e', '#4d3e48']
YELLOW = ['#fff6b0', '#ffe45e', '#fcc92b', '#eda812', '#cb8014', '#985a1e', '#683c26']
SCREEN = ['#fffaea', '#fcefd3', '#f3dfbf', '#dfc6a4']
DARK = ['#54404a', '#3b2935']  # the hazard band's stripes, the neck
LAMP = {'on': ['#fff3b0', '#ffc53a', '#ff9420', '#dc6414', '#9c3f1c'],
        'off': ['#e8b184', '#bf7a50', '#9c5a44', '#7c443e', '#5c3238'],
        1: ['#fffbe0', '#ffe884', '#ffc544', '#f59a28', '#c96a1c'],
        2: ['#ffffff', '#fffbd0', '#ffe884', '#ffc84a', '#eb9a2c']}
ZEDS_X = 60
BOW_AT = (-.70, .02)
CROWN_AT = (2, 12)  # beside the beacon

HEAD_W, HEAD_H, HEAD = 17, 20, 23  # half width, height, top row at rest
CHEST = 42  # its top row, under the head's chin at rest
CORNER = (4, 2, 1, 1)


class Key:
    """One pose: how far the head sinks (negative: it rises on its neck), the chest's half
    width, where each hand is from its shoulder, whether it points up, the head's tilt."""

    def __init__(self, sink=0, half=12, left=(-1, 7), right=(1, 7), up=(False, False), tilt=0, lamp='on', chest=0):
        self.sink, self.half, self.left, self.right = sink, half, left, right
        self.up, self.tilt, self.lamp, self.chest = up, tilt, lamp, chest


DOWN, OUT = ((-1, 7), (1, 7)), ((-6, 3), (6, 3))
KEYS = {
    'rest': Key(), 'in': Key(-2),
    'squash': Key(2, 13, (-2, 7), (2, 7), chest=1), 'land': Key(5, 14, (-2, 6), (2, 6), chest=3),
    'tall': Key(-3, 11, (-1, 8), (1, 8), chest=-1), 'air': Key(-1, 12, *OUT),
    'sleep': Key(1, tilt=2, lamp='off'), 'sleep-in': Key(-1, tilt=2, lamp='off'),
    'sleep-out': Key(3, tilt=2, lamp='off'),
    'lantern': Key(0, 12, DOWN[0], (8, -2), (False, True)),
    'cheer': Key(-1, 12, (-8, -13), (8, -13), (True, True), lamp=1),
    'wave': Key(0, 12, DOWN[0], (10, -13), (False, True)),
    'wave-out': Key(0, 12, DOWN[0], (14, -9), (False, True), lamp=1),
    'slump': Key(4, 13, (0, 7), (0, 7), lamp='off', chest=2),
    'slump-in': Key(3, 13, (0, 7), (0, 7), lamp='off', chest=2),
}

CLAW = ['..aabb..', '.aabbbc.', 'aabbbbcc', 'abb..bcd', 'bb....cd', '.b....c.']
RIVET = ['.kk.', 'kabk', 'kbck', '.kk.']  # light, middle, shade, and the hollow round it
STUD = ['ab', 'kk']


def plate(x0, y0, w, h, ramp, corner=CORNER, light=2):
    """A steel plate with rounded corners, a light bevel at its top left and a dark one at
    its lower right, its outline cut in."""
    px = {}
    for j in range(h):
        cut = max(corner[j] if j < len(corner) else 0, corner[h - 1 - j] if h - 1 - j < len(corner) else 0)
        for i in range(cut, w - cut):
            d = light + (i / w) * 1.3 + (j / h) * .8 + c.mottle(i / 16, j / 16, 3) * .5
            step = round(d)
            if j == 1 or i == cut + 1:
                step -= 1 + (j == 1 and i < w * .6)
            if j >= h - 3 or i >= w - cut - 3:
                step += 1
            px[x0 + i, y0 + j] = ramp[max(0, min(6, step))]
    return c.outlined(px, right=x0 + w * 2 // 3, low=y0 + h * 2 // 3)


def beacon(top, x, tones):
    """The lamp in its socket: it reaches down behind the head, so it can ride 2 px up."""
    px = {}
    for j, half in enumerate((3, 4, 5, 5, 5)):
        for i in range(-half, half):
            u = (i + .5) / 5
            is_glint = i in (-3, -2) and j in (1, 2)
            step = 0 if is_glint else 1 if u + j * .12 < .1 else 2 if u < .55 else 3
            px[x + i, top + 1 + j] = tones[4 if j == 4 else step]
    out = c.rimmed(px)
    for j in range(5):
        for i in range(-8, 8):
            out[x + i, top + 6 + j] = OUTLINE if i in (-8, 7) else STEEL[(1 if j == 0 else 2) + (i > -3) + (i > 3)]
    return out


def arm(side, half, row, reach, up):
    """A round shoulder against the chest, a steel arm bent at the elbow, a gripper on it."""
    sx, dark = CX + side * (half + 3) - (side < 0), side > 0
    hx, hy = sx + reach[0], row + reach[1]
    pipe = {}
    path = [(sx + side * i, row) for i in range(abs(reach[0]) + 1)]
    path += [(hx, y) for y in range(row, hy, 1 if hy > row else -1)]
    for along in (False, True):  # the lying part, then the standing one over it
        for n, (x, y) in enumerate(path):
            if (n > abs(reach[0])) == along:
                for i in (-1, 0, 1):
                    q = (x + i, y) if along else (x, y + i)
                    pipe[q] = STEEL[(2, 3, 4)[i + 1] + dark]
                    if n == abs(reach[0]):  # the elbow
                        pipe.update({(x + i, y + j): STEEL[3 + dark] for j in (-1, 0, 1)})
    out = c.rimmed(pipe)
    ball = {}
    for j, w in enumerate((2, 3, 3, 3, 2)):
        for i in range(-w, w):
            d = i + j * 1.2
            step = 1 if d < 0 else 2 if d < 3 else 3 if d < 5 else 4
            ball[sx + i + dark, row - 2 + j] = STEEL[step + dark]
    out.update(c.rimmed(ball))
    claw = {}
    for j, line in enumerate(reversed(CLAW) if up else CLAW):
        for i, ch in enumerate(line):
            if ch != '.':
                claw[hx - 4 + i + dark, hy - 3 + j] = YELLOW[1 + dark + 'abcd'.index(ch)]
    out.update(c.rimmed(claw))
    return out, path


def rivets(px, points, art=RIVET):
    tones = {'a': STEEL[0], 'b': STEEL[2], 'c': STEEL[4], 'k': STEEL[5]}
    for x, y in points:
        for j, line in enumerate(art):
            for i, ch in enumerate(line):
                if ch != '.':
                    px[x + i, y + j] = tones[ch]


def chest(half, top):
    """The chest with the hazard band; the stripes lie on it, not on the frame."""
    px = plate(CX - half, top, 2 * half, 57 - top, STEEL, corner=(2, 1))
    for y in range(46, 53):
        for x in range(CX - half + 1, CX + half - 1):
            if y in (46, 52):
                px[x, y] = STEEL[5 if y == 52 else 4]
            else:
                dark = (x + y) % 8 < 4
                far = x > CX + half * .4
                px[x, y] = DARK[1 if far else 0] if dark else YELLOW[3 if far else 2]
    rivets(px, [(CX - half + 2, 54), (CX + half - 4, 54)], STUD)
    return px


def head(x, top):
    """The head's plate, a rivet in each corner, the screen."""
    px = plate(x - HEAD_W, top, 2 * HEAD_W, HEAD_H, STEEL, light=1.7)
    for i in range(-13, 13):
        for j in range(3, 17):
            if i in (-13, 12) or j in (3, 16):
                px[x + i, top + j] = STEEL[5 if i == -13 or j == 3 else 2]
            else:
                d = i / 26 + j / 20
                px[x + i, top + j] = SCREEN[0 if d < .15 else 1 if d < .75 else 2 if d < 1.12 else 3]
    rivets(px, [(x + i, top + j) for i in (-15, 11) for j in (2, 14)])
    return px


def draw(key, lag, glow):
    k = KEYS[key]
    top, x = HEAD + k.sink, CX + k.tilt
    px = c.outlined(c.feet(YELLOW, k.half + 2, 56))
    neck = {(CX + i, y): (OUTLINE if i in (-5, 4) else STEEL[5] if y % 2 else STEEL[3 + (i > 0)])
            for y in range(top + HEAD_H - 2, CHEST + 4) for i in range(-5, 5)}
    px.update(neck)
    px.update(chest(k.half, CHEST + k.chest))
    row = CHEST + 4 + k.chest
    over, lines = {}, []
    for side, reach, up in ((-1, k.left, k.up[0]), (1, k.right, k.up[1])):
        drawn, line = arm(side, k.half, row, reach, up)
        (over if up and key != 'lantern' else px).update(drawn)
        if up:
            lines.append(line)
    ears = {}
    for side in (-1, 1):
        for i in range(4):
            for j in range(9 if i < 2 else 7 if i < 3 else 5):
                y = top + 6 + (0 if i < 2 else 1 if i < 3 else 2) + j
                step = (1 if side < 0 else 3) + (j > 5) + (i == 0)
                ears[x + side * (HEAD_W + i) - (side < 0), y] = YELLOW[step]
    lamp = LAMP[glow or k.lamp]
    px.update(beacon(top - 8 + lag, x + k.tilt // 2, lamp))
    px.update(c.rimmed(ears))
    px.update(head(x, top))
    hand = (CX + k.half + 3 + k.right[0], row + k.right[1])
    return c.closed(px), {'face': (x - 10, top + 6), 'top': top - 8 + lag, 'hand': hand,
                          'side': CX + k.half - 1, 'head_end': top + HEAD_H - 1, 'lines': lines,
                          'cap': (top, HEAD_W, HEAD_H, k.tilt), 'toes': (k.half + 2, 56), 'over': over}
