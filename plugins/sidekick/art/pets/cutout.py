"""A character cut out of its sketch (sketches/<name>.png): a trunk with the face on it, and
hands, feet, tail or paddle as parts. A pose takes whole rows out of the trunk (a squash) or
repeats some (a stretch), widens it by whole columns, and moves the parts. Nothing is resampled."""

import os

from PIL import Image

from . import canvas as c
from .canvas import CX, FOOT, OUTLINE, rgb

SKETCHES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sketches')
SIDE = 60  # a sketch's width and height, the character in its top left corner
PLUM = rgb(OUTLINE)
ONE_TONE, ONE_PLUM = 90, 500  # squared distance under which two colours of a sketch are one
# rows it sinks (negative: it rises), columns it widens, lean of the head, what the hands do
POSES = {
    'rest': (0, 0, 0, 'down'), 'in': (-2, 0, 0, 'down'),
    'squash': (2, 1, 0, 'down'), 'land': (5, 3, 0, 'low'),
    'tall': (-3, -1, 0, 'down'), 'air': (0, 0, 0, 'out'),
    'sleep': (1, 0, 2, 'down'), 'sleep-in': (-1, 0, 2, 'down'), 'sleep-out': (3, 0, 2, 'down'),
    'lantern': (0, 0, 0, 'hold'), 'cheer': (0, 0, 0, 'cheer'),
    'wave': (0, 0, 0, 'wave'), 'wave-out': (0, 0, 0, 'wave-out'),
    'slump': (4, 1, 0, 'limp'), 'slump-in': (3, 1, 0, 'limp'),
}
LOWERED = {'down': (2, 0), 'low': (3, 0), 'out': (6, -4), 'limp': (1, 2)}
HAND = ['.aab.', 'aabbc', 'abbcc', 'bbccd', '.ccd.']


def inside(q, boxes):
    """Whether the pixel lies in one of the boxes (first column, first row, last column, last row)."""
    return any(x0 <= q[0] <= x1 and y0 <= q[1] <= y1 for x0, y0, x1, y1 in boxes)


def distance(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b))


def mix(a, b, t):
    """The colour `t` of the way from a to b."""
    return tuple(round(p + (q - p) * t) for p, q in zip(a, b))


def load(name):
    """A sketch as {pixel: colour}, near twins of one tone made one, the commoner tone kept."""
    im = Image.open(os.path.join(SKETCHES, f'{name}.png')).convert('RGBA')
    px = {(x, y): im.getpixel((x, y)) for x in range(im.width) for y in range(im.height)}
    px = {q: v[:3] for q, v in px.items() if v[3]}
    counts = {}
    for v in px.values():
        counts[v] = counts.get(v, 0) + 1
    kept, tone = [PLUM], {}
    for v in sorted(counts, key=lambda v: -counts[v]):
        near = min(kept, key=lambda k: distance(k, v))
        if distance(near, v) > (ONE_PLUM if near == PLUM else ONE_TONE):
            kept.append(v)
            near = v
        tone[v] = near
    return {q: tone[v] for q, v in px.items()}


def erased(px, boxes, first, across):
    """The sketch's own face painted over with the nearest skin from row `first` down; a row
    up or down counts `across` times as far as a column."""
    def is_near(q):
        return any(x0 - 9 <= q[0] <= x1 + 9 and y0 - 5 <= q[1] <= y1 + 5 for x0, y0, x1, y1 in boxes)

    def nearest(q):
        return min(skin, key=lambda p: ((p[0] - q[0]) ** 2 + (across * (p[1] - q[1])) ** 2, p))

    skin = [q for q in px if q[1] >= first and px[q] != PLUM and is_near(q) and not inside(q, boxes)]
    return {q: px[nearest(q)] if inside(q, boxes) else v for q, v in px.items()}


def hand(ramp, x, y, dark):
    """A round hand with its middle at (x, y), `dark` steps down the ramp."""
    return c.rimmed({(x - 2 + i, y - 2 + j): ramp[dark + 'abcd'.index(ch)]
                     for j, line in enumerate(HAND) for i, ch in enumerate(line) if ch != '.'})


def middle_line(a, b, bend):
    """The pixels along the middle of an arm from a to b, bent towards `bend` (None: straight)."""
    middle = bend or ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    return [tuple(round(p * (1 - t) ** 2 + 2 * m * t * (1 - t) + q * t * t) for p, m, q in zip(a, middle, b))
            for t in (n / 40 for n in range(41))]


def limb(ramp, line, width):
    """A round arm along its middle line, with an outline of its own."""
    step, span = {}, range(-1, width - 1)
    ends = (span[0], span[-1])
    for x, y in line:
        for i in span:
            for j in span:
                if i not in ends or j not in ends:
                    tone = 1 + (i + j > -1) + (i + j > 1) + (i + j > 2)
                    step[x + i, y + j] = min(tone, step.get((x + i, y + j), tone))
    return c.rimmed({q: ramp[s] for q, s in step.items()})


def edge(trunk, side, row):
    """The trunk's outermost column at this row, on one side."""
    xs = [x for x, y in trunk if y == row]
    return max(xs) if side > 0 else min(xs)


class Rig:
    """One character. Rows, columns and boxes are the sketch's own, boxes as in `inside`."""

    ZEDS_X = 60
    TEAR_SHORT = 0  # how many rows above the head's end a tear stops
    BOW_AT, CROWN_AT = (-.6, .1), (3, 0)  # see outfit.on_cap
    # the cut; every character also has: middle (the column that comes to stand on CX), last_row
    # (the trunk's), face_at (the face's top left), hand_row, and head_end: the head's last row,
    # its outline included. Where the body is all head, that of the part which has the face: the
    # screen with its frame, the lamp's rim, the pot; the owl's collar, the cup above its red foot.
    foot_rows = 3  # the rows left for the feet under the trunk
    face_boxes = []  # the sketch's own eyes, cheeks and mouth, painted over
    skin_across = 3  # how much further a row counts than a column there
    cleared = []  # what the trunk leaves out: the sketch's hands, a handle, a tail
    part_boxes = {}  # what moves by itself: name -> boxes
    # the poses
    skipped_rows = []  # never shown: they make a tall sketch fit the frame
    squash_rows, stretch_rows = [], []  # taken out or shown twice, in this order
    lag_rows = []  # the same for a top that lags behind
    wide_columns = []  # pairs, shown twice or taken out, in this order
    leg_rows = 0  # so many rows of a squash or a stretch are the legs', not the trunk's
    largest_slit = 14  # between the parts, filled; a bigger opening is meant
    # the hands: from the trunk's edge outwards and down
    raised = {'cheer': (5, -10), 'wave': (4, -11), 'wave-out': (8, -8), 'hold': (7, -4)}
    lowered = LOWERED
    # a raised arm: how far inside the trunk's edge and over the hand row it starts, and its
    # elbow, as shares of the way out and up to the hand (None: right under the hand)
    shoulder, elbow = (2, 0), None
    hand_ramp = feet_ramp = arm_ramps = None  # arm_ramps (left, right): the arms always show
    arm_width = 4
    # the cap an outfit hangs on: half width, and how far its top is under the drawing's
    cap_half, cap_drop = 16, 0
    face_style = c.FaceStyle()

    def __init__(self):
        # from a sketch row to its frame row, at rest and near the trunk's foot, where no row is skipped
        self.down = FOOT - self.foot_rows - self.last_row
        sketch = load(self.NAME)
        self.parts = {part: {q: v for q, v in sketch.items() if inside(q, boxes)}
                      for part, boxes in self.part_boxes.items()}
        trunk = {q: v for q, v in sketch.items() if q[1] <= self.last_row and not inside(q, self.cleared)}
        self.trunk = erased(trunk, self.face_boxes, self.face_at[1], self.skin_across)
        # test_art.py takes the declared colours from vars(), so from the object, not its class
        self.FACE_STYLE = self.face_style
        shown = {v for part in self.parts.values() for v in part.values()}
        shown |= {self.shine(v, q, glow) for q, v in self.trunk.items() for glow in (-1, 0, 1, 2)}
        self.COLOURS = [['#%02x%02x%02x' % v for v in sorted(shown)],
                        self.hand_ramp, self.feet_ramp, self.arm_ramps]

    # what a character may do in its own way
    def shine(self, colour, q, glow):
        """The colour of sketch pixel q: glow 1 and 2 by the lantern, -1 asleep or sad."""
        return colour

    def feet(self, half):
        return c.outlined(c.feet(self.feet_ramp, half, 56))

    def bend(self, px, key, face_row):
        """The trunk before it gets its outline."""
        return px

    def behind(self, key):
        """What stands behind the trunk and the feet."""
        return {}

    def arms(self, out, over, trunk, pose, row, key):
        """Draws the hands at `row`, a raised one into `over`. Returns where the right one is, and
        the middle line of each raised arm."""
        lines = []
        for side in (-1, 1):
            is_up = pose == 'cheer' or (side > 0 and pose in ('wave', 'wave-out', 'hold'))
            dx, dy = self.raised[pose] if is_up else self.lowered.get(pose, self.lowered['down'])
            x = edge(trunk, side, row)
            to = x + side * dx, row + dy
            px = {}
            if is_up or pose == 'out' or self.arm_ramps:
                ramp = self.arm_ramps[side > 0] if self.arm_ramps else self.hand_ramp
                start, bend = (x - side * 2, row), None
                if is_up:
                    start = x - side * self.shoulder[0], row - self.shoulder[1]
                    bend = to[0] + side, row + 1
                    if self.elbow:
                        bend = tuple(a + (b - a) * share for a, b, share in zip(start, to, self.elbow))
                line = middle_line(start, to, bend)
                px = limb(ramp, line, self.arm_width)
                if is_up:
                    lines.append(line)
            px.update(hand(self.hand_ramp, *to, side > 0))
            (over if is_up and pose != 'hold' else out).update(px)
        return to, lines

    def rows(self, sink, lag):
        """The sketch rows the trunk shows, top to bottom."""
        gone = self.skipped_rows + self.squash_rows[:max(0, sink)] + self.lag_rows[:max(0, lag)]
        twice = self.stretch_rows[:max(0, -sink)] + self.lag_rows[:max(0, -lag)]
        return [y for y in range(self.last_row + 1) if y not in gone for _ in range(2 if y in twice else 1)]

    def columns(self, wide):
        """The sketch columns the trunk shows, left to right."""
        changed = {x for pair in self.wide_columns[:abs(wide)] for x in pair}
        times = 2 if wide > 0 else 0
        return [x for x in range(SIDE) for _ in range(times if x in changed else 1)]

    def draw(self, key, lag, glow):
        sink, wide, tilt, pose = POSES[key]
        by_legs = max(-self.leg_rows, min(self.leg_rows, sink))
        rows, columns = self.rows(sink - by_legs, lag), self.columns(wide)
        top = FOOT - self.foot_rows + by_legs - len(rows) + 1
        left = CX - columns.index(self.middle)
        face_row = top + rows.index(self.face_at[1])
        lit = -1 if key.startswith(('sleep', 'slump')) else glow

        def lean(y):
            if not tilt or y > face_row + 10:
                return 0
            return 1 if y > face_row - 3 else 2 if y > (top + face_row) // 2 else 3

        px = {(left + i + lean(top + j), top + j): self.shine(self.trunk[x, y], (x, y), lit)
              for j, y in enumerate(rows) for i, x in enumerate(columns) if (x, y) in self.trunk}
        trunk = c.outlined(self.bend(px, key, face_row), low=face_row + 12)
        toes = 12 + max(0, wide - 1)
        out, over = {**self.behind(key), **self.feet(toes), **trunk}, {}
        hand_row = top + rows.index(self.hand_row)
        held, lines = self.arms(out, over, trunk, pose, hand_row, key)
        cap_top = top + self.cap_drop
        return c.closed(out, self.largest_slit), {
            'face': (CX - self.middle + self.face_at[0] + (tilt > 0), face_row), 'top': top, 'hand': held,
            'side': edge(trunk, 1, hand_row), 'lines': lines,
            # a squash may take the head's last row itself out
            'head_end': top + max(j for j, y in enumerate(rows) if y <= self.head_end),
            'cap': (cap_top, self.cap_half, face_row - cap_top + 10, tilt), 'toes': (toes, 56), 'over': over}
