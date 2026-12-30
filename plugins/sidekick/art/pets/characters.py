"""The eight characters cut out of a sketch: where each is cut, which rows and columns a pose
takes, its ramps, and what only it does. ART.md, "The characters", says which look each is for."""

from . import canvas as c
from .canvas import CX, FaceStyle
from .cutout import PLUM, Rig, edge, inside, middle_line, mix

CREAM = c.STEM
WIRES = (['#fff2a0', '#ffe04a', '#ffd21a', '#f2a50e', '#b8740e', '#7d4c12', '#5a3410'],
         ['#bfe4ff', '#7fc4f2', '#3fa0e8', '#1f7ed0', '#155ca0', '#123f70', '#102c50'])
CLAY = ['#fff0bc', '#ffdf86', '#fbc93f', '#f4b033', '#cf7f1b', '#9a5617', '#6d3a17']
ZEBRA = ['#ffffff', '#ffffff', '#ececec', '#cfcfd1', '#a9a8ae', '#7d7984', '#585260']
HOOF = ['#6e6272', '#57495c', '#483a4c', '#3f3142', '#382a3b', '#322435', '#2e2032']
RUST = ['#ffc27a', '#ff9f4d', '#f98b34', '#d8682a', '#a9502a', '#7f3d24', '#5e2c20']
FOX = ['#ffd9a0', '#ffb066', '#ff9340', '#e36a2e', '#b84e28', '#8a3a24', '#5e2c20']
PAW = ['#b07458', '#9a5c44', '#84473a', '#703a33', '#5e302e', '#4d2829', '#402228']
SNOW = ['#ffffff', '#ffffff', '#e8effc', '#c6d2f2', '#a3b0de', '#8390c4', '#6872a6']
TOE = ['#ffd77a', '#ffbe4a', '#f2a42c', '#d8841f', '#b0601a', '#844416', '#5e3014']
VIOLET = ['#d9a8ff', '#bd7dff', '#a45cf5', '#8440d6', '#662cb4', '#4d1f8c', '#3a1a68']
STICK = ('#c07a2a', '#8a4f1c')  # the owl's paddle: its light and its dark column


def without_outline(px):
    return {q: v for q, v in px.items() if v != PLUM}


class Owl(Rig):
    """A conductor with wings for hands, a signal paddle in the right one."""

    NAME = 'owl'
    middle, last_row, face_at, hand_row, head_end = 19, 43, (9, 20), 34, 33
    foot_rows = 4
    face_boxes = [(9, 19, 14, 28), (23, 19, 28, 28), (17, 23, 21, 28)]
    cleared = [(0, 29, 7, 41), (30, 16, 60, 60)]
    part_boxes = {'wing': [(0, 29, 8, 40)], 'disc': [(32, 19, 41, 27)]}
    squash_rows, stretch_rows, lag_rows = [33, 38, 41, 35, 13], [33, 41, 38], [2, 12]
    wide_columns = [(8, 29), (7, 30), (6, 31)]
    feet_ramp = TOE
    cap_half, cap_drop, BOW_AT, CROWN_AT = 16, 5, (-.62, .2), (4, 0)
    face_style = FaceStyle(beak=True)
    TEAR_SHORT = 2  # lower down it is blue on the wing's blue
    # sketch pixels: where the wing joins the body, and what the paddle is held by
    SHOULDER, GRIP = (8, 30), (35, 35)
    STICK_ROWS = range(-8, 4)  # the paddle's stick, from the grip
    # how far each pose moves the wings: outwards, down
    WING = {'low': (1, 1), 'limp': (0, 2), 'out': (1, -2), 'cheer': (0, -2), 'wave': (0, -2), 'wave-out': (3, 0)}

    def __init__(self):
        super().__init__()
        self.COLOURS.append(STICK)
        wing = without_outline(self.parts['wing'])
        tones = sorted(set(wing.values()), key=sum, reverse=True)
        self.darker = dict(zip(tones, tones[1:] + tones[-1:]))  # one tone down, for the right wing
        whole = max(c.pieces(wing), key=len)  # the box also holds a corner of the body
        self.wing = {q: v for q, v in wing.items() if q in whole}

    def arms(self, out, over, trunk, pose, row, key):
        dx, dy = self.WING.get(pose, (0, 0))
        y0 = row - 5  # the shoulder's row; its column is looked up 2 rows lower, on the straight side
        lines = []
        for side in (-1, 1):
            is_held = side > 0 and pose == 'hold'
            is_up = pose == 'cheer' or (side > 0 and pose in ('wave', 'wave-out'))
            x0 = edge(trunk, side, y0 + 2)
            px = {}
            for (x, y), v in self.wing.items():
                i, j = self.SHOULDER[0] - x, y - self.SHOULDER[1]  # from the shoulder, outwards and down
                if is_held or pose == 'out':  # held out: the wing on its side
                    q = x0 + side * (j - 1), y0 + 5 - i + (4 if is_held else 1)
                else:
                    q = x0 + side * (i - 1 + dx), y0 + (5 - j if is_up else j) + dy
                px[q] = self.darker[v] if side > 0 else v
            (over if is_up else out).update(c.rimmed(px))
            if is_up:  # from the shoulder to where the wing holds the paddle
                shoulder, grip = (x0 + side * (1 + dx), y0 + 4 + dy), (x0 + side * (4 + dx), y0 - 3 + dy)
                lines.append(middle_line(shoulder, grip, None))
        # the loop ends on the right wing, which holds the paddle
        if pose != 'hold' and not key.startswith('sleep'):
            if is_up:
                over.update(self.paddle(x0 + 4 + dx, y0 - 3 + dy))
            elif pose == 'out':
                out.update(self.paddle(x0 + 10, y0 + 6))
            else:
                out.update(self.paddle(x0 + 7 + dx, y0 + 8 + dy))
        return (x0 + 7 + dx, y0 + 5), lines

    def paddle(self, x, y):
        """The signal paddle, held at (x, y)."""
        px = {(x + i, y + j): STICK[i] for i in (0, 1) for j in self.STICK_ROWS}
        dx, dy = x - self.GRIP[0], y - self.GRIP[1]
        px.update({(i + dx, j + dy): v for (i, j), v in without_outline(self.parts['disc']).items()})
        return c.rimmed(px)


class Arcade(Rig):
    """A cabinet; its marquee and screen dim when it sleeps and light up by the lantern."""

    NAME = 'arcade'
    middle, last_row, face_at, hand_row, head_end = 21, 42, (11, 17), 34, 28
    TEAR_SHORT = 1  # a row lower it lies on the joystick's ball
    foot_rows = 4
    face_boxes = [(11, 17, 16, 25), (24, 17, 29, 25), (17, 23, 23, 24)]
    cleared = [(0, 28, 4, 40), (36, 28, 60, 40)]
    squash_rows, stretch_rows = [41, 38, 12, 13, 9], [38, 41, 29]
    wide_columns = [(8, 32), (6, 34), (9, 31)]
    hand_ramp = feet_ramp = VIOLET
    cap_half, cap_drop, BOW_AT, CROWN_AT = 16, 1, (-.8, .1), (6, 10)
    LOOK = 1  # the screen leaves the face no more room
    MARQUEE, SCREEN = (9, 4, 30, 10), (10, 15, 30, 27)

    def shine(self, colour, q, glow):
        is_sun = inside(q, [self.MARQUEE]) and colour[0] > 200
        if colour == PLUM or not (is_sun or inside(q, [self.SCREEN])):
            return colour
        if glow == -1:
            return mix(colour, (74, 48, 108), .6 if is_sun else .42)
        return mix(colour, (255, 255, 230), (0, .25, .45)[glow])


class Led(Rig):
    """A light-emitting diode: wires for arms, its two leads for legs, a dome that glows."""

    NAME = 'led'
    middle, last_row, face_at, hand_row, head_end = 18, 39, (8, 19), 37, 34
    foot_rows, leg_rows = 8, 4
    face_boxes = [(8, 18, 13, 28), (21, 18, 28, 28), (13, 24, 22, 27)]
    cleared = [(0, 35, 10, 60), (25, 35, 60, 60)]
    part_boxes = {'legs': [(10, 40, 25, 47)]}
    skipped_rows, squash_rows, stretch_rows, lag_rows = [12], [8, 10, 14], [8, 10, 14], [6, 11]
    wide_columns = [(6, 30), (4, 32), (7, 29)]
    raised = {'cheer': (12, -12), 'wave': (12, -13), 'wave-out': (17, -9), 'hold': (15, -2)}
    lowered = {'down': (7, 3), 'low': (9, 2), 'out': (11, -1), 'limp': (4, 3)}
    hand_ramp, arm_ramps, arm_width = CREAM, WIRES, 3
    cap_half, cap_drop, BOW_AT, CROWN_AT = 16, 0, (-.55, .16), (7, 2)
    face_style = FaceStyle(cheek='#fba0ac')

    def feet(self, half):
        px = {}
        for (x, y), v in self.parts['legs'].items():
            is_left = x < self.middle
            to = CX + x - self.middle + (12 - half if is_left else half - 12)  # 12: a half at rest
            px[to, y + self.down] = v
            if y == 41:  # the leads go on up behind the flange, for a stretch
                px.update({(to, y + self.down - n): v for n in range(1, 6)})
        return px

    def shine(self, colour, q, glow):
        if colour == PLUM or q[1] > 33:
            return colour
        if glow == -1:
            return mix(colour, (44, 72, 70), .45)
        return mix(colour, (236, 255, 214), (0, .28, .45)[glow])


class Plant(Rig):
    """A clay pot with a bush whose leaves hang when it sleeps or is sad."""

    NAME = 'plant'
    middle, last_row, face_at, hand_row, head_end = 26, 49, (16, 36), 43, 49
    face_boxes, skin_across = [(17, 36, 22, 44), (29, 36, 34, 44), (22, 41, 28, 44)], 1
    cleared = [(0, 40, 14, 60), (37, 40, 60, 60)]
    skipped_rows, squash_rows, stretch_rows = [4, 8, 13, 21, 24], [46, 31, 16, 11, 6], [46, 31, 10]
    lag_rows, wide_columns = [2, 10], [(15, 36), (12, 39), (9, 42)]
    raised = {'cheer': (8, -11), 'wave': (8, -12), 'wave-out': (12, -11), 'hold': (9, -4)}
    shoulder, elbow = (0, -1), (.8, .3)  # from the pot's side, a row lower: clear of the eyes and cheeks
    hand_ramp = feet_ramp = CLAY
    cap_half, cap_drop, BOW_AT, CROWN_AT = 15, 23, (-.85, .1), (-8, 0)  # on the pot's rim
    face_style = FaceStyle(cheek='#fb95a0')
    # how far each pose lets the tips of the leaves hang
    DROOP = {'slump': 5, 'slump-in': 5, 'sleep': 3, 'sleep-in': 3, 'sleep-out': 3, 'land': 2, 'tall': 1}

    def bend(self, px, key, face_row):
        droop = self.DROOP.get(key, 0)
        if not droop:
            return px
        rim = face_row - 9
        out = {q: v for q, v in px.items() if q[1] > rim}
        for (x, y), v in px.items():
            if y <= rim:
                out[x, y + int(droop * min(1, max(0, abs(x - CX) - 3) / 18) + .5)] = v
        tops = {}
        for x, y in out:
            tops[x] = min(y, tops.get(x, y))
        for x, y in tops.items():  # no tooth one column wide where a leaf hangs in steps
            if abs(x - CX) > 3:
                for row in range(y, min(tops.get(x - 1, y), tops.get(x + 1, y))):
                    del out[x, row]
        for x in {x for x, _y in out}:  # no slit where a leaf came down over the rim
            column = [y for i, y in out if i == x]
            for y in range(max(min(column), rim - 3), min(max(column), rim + 2)):
                out.setdefault((x, y), PLUM)
        return out


class Zebra(Rig):
    """A cub in black, white and grey."""

    NAME = 'zebra'
    middle, last_row, face_at, hand_row, head_end = 20, 49, (10, 23), 42, 38
    face_boxes = [(11, 22, 15, 28), (24, 22, 28, 28), (9, 29, 12, 31), (27, 29, 30, 31), (17, 32, 22, 33)]
    cleared = [(0, 40, 10, 60), (29, 40, 60, 60)]
    skipped_rows, squash_rows, stretch_rows = [2, 7, 14, 18, 43, 46], [44, 47, 41, 16, 12], [44, 41, 12]
    lag_rows, wide_columns = [5, 9], [(7, 32), (5, 34), (8, 31)]
    raised = {'cheer': (8, -14), 'wave': (8, -14), 'wave-out': (12, -12), 'hold': (10, -6)}
    shoulder, elbow = (2, 2), (.8, .3)  # steep: a low, flat arm in the body's white reads as a tail
    hand_ramp, feet_ramp = ZEBRA, HOOF
    cap_half, cap_drop, BOW_AT, CROWN_AT = 19, 6, (-.62, .02), (1, 0)
    face_style = FaceStyle(mouth_dy=3)  # on the muzzle


class Cup(Rig):
    """A coffee cup, its handle on the right."""

    NAME = 'cup'
    middle, last_row, face_at, hand_row, head_end = 20, 33, (10, 16), 28, 30
    foot_rows = 4
    face_boxes = [(10, 15, 15, 25), (22, 15, 28, 25), (15, 21, 22, 24)]
    cleared = [(0, 24, 6, 60), (32, 25, 60, 60)]
    squash_rows, stretch_rows = [27, 31, 13, 25, 29], [27, 13, 25]
    wide_columns = [(8, 30), (6, 33), (9, 29)]
    hand_ramp, feet_ramp = CREAM, RUST
    cap_half, cap_drop, BOW_AT, CROWN_AT = 18, 1, (-.8, .2), (2, 0)
    MAY_ENCLOSE = True  # the handle


class Fox(Rig):
    """A cub in a scarf, its tail behind it."""

    NAME = 'fox'
    middle, last_row, face_at, hand_row, head_end = 20, 45, (10, 21), 40, 32
    face_boxes = [(9, 20, 15, 29), (23, 20, 29, 29), (15, 26, 22, 29)]
    cleared = [(0, 36, 10, 60), (26, 36, 60, 60), (34, 30, 60, 30), (32, 31, 60, 31), (29, 32, 60, 60),
               (28, 34, 60, 60)]
    part_boxes = {'tail': [(34, 30, 41, 30), (33, 31, 41, 31), (31, 32, 41, 32), (30, 33, 41, 47),
                           (27, 44, 41, 47)]}
    skipped_rows, squash_rows, stretch_rows = [12], [43, 38, 41, 15, 9], [42, 38, 15]
    lag_rows, wide_columns = [5, 10], [(8, 31), (6, 33), (4, 35)]
    raised = {'cheer': (10, -10), 'wave': (10, -11), 'wave-out': (14, -8), 'hold': (13, -4)}
    hand_ramp, feet_ramp, arm_ramps = PAW, PAW, (FOX, FOX)
    cap_half, cap_drop, BOW_AT, CROWN_AT = 19, 6, (-.62, .06), (1, 0)
    face_style = FaceStyle(mouth_dy=1, nose=(8, 5, ['nnn', '.n.']))
    # where each pose moves the tail: right, down
    TAIL = {'in': (0, -1), 'squash': (1, 1), 'land': (3, 1), 'tall': (-1, 1), 'air': (2, -3), 'cheer': (2, -3),
            'wave': (1, -1), 'wave-out': (-1, 0), 'sleep-in': (0, -1), 'slump': (-1, 1), 'slump-in': (-1, 0)}

    def behind(self, key):
        dx, dy = self.TAIL.get(key, (0, 0))
        left = CX - self.middle
        # its base behind the body, shaded up to the scarf: without it that gap fills with the outline
        root = {(x + dx, y + dy): FOX[3 if y > 54 else 4] for x in range(CX + 4, CX + 12) for y in range(46, 59)}
        tail = {(left + x + dx, y + self.down + dy): v for (x, y), v in without_outline(self.parts['tail']).items()}
        return c.rimmed({**root, **tail})


class Bear(Rig):
    """A polar bear cub in a knitted hat and a scarf."""

    NAME = 'bear'
    middle, last_row, face_at, hand_row, head_end = 21, 51, (11, 27), 46, 38
    face_boxes = [(11, 26, 16, 36), (25, 26, 30, 36), (18, 30, 23, 35)]
    cleared = [(0, 42, 10, 60), (31, 42, 60, 60)]
    skipped_rows, squash_rows, stretch_rows = [3, 7, 12, 15, 18, 22, 45, 50], [47, 13, 43, 20, 49], [47, 13, 43]
    lag_rows, wide_columns = [4, 6], [(9, 32), (6, 35), (10, 31)]
    raised = {'cheer': (8, -14), 'wave': (8, -14), 'wave-out': (12, -12), 'hold': (10, -6)}
    shoulder, elbow = (2, 2), (.8, .3)  # as the zebra's
    hand_ramp = feet_ramp = SNOW
    cap_half, cap_drop, BOW_AT, CROWN_AT = 18, 10, (-.62, .12), (2, 12)
    face_style = FaceStyle(nose=(9, 4, ['nn', 'nn']))


CAST = [kind() for kind in (Owl, Arcade, Led, Plant, Zebra, Cup, Fox, Bear)]
