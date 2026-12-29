"""Breadboard: a breadboard section across the bottom-right and a strip of holes down the right
edge, with jumper wires, two chips, a push button, a resistor and one green LED.

Pixel art. Light mode is a white breadboard, dark mode a black one. Each jumper's colour is one
of the theme's roles: blue the accent, green verified, yellow warning, red error.

Motion, all slow and in whole pixels: small current pulses run along the straight jumpers, each
on its own cycle; the button is pressed every ten seconds; the LED's glow breathes. Under reduced
motion the pulses are hidden, the button rests up and the glow stays full.

A click on the LED puts it out, glow and all, and the next one lights it again.

While Claude waits for the person the LED blinks amber and the clock says HEY.

Everything is drawn in day colours and NIGHT maps each one to its night colour. Holes, wires and
parts are straight edges and small grids, drawn in code at real size.

    uv run --with pillow python plugins/looks/art/breadboard/generate.py
"""

import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import TAP_CSS, Layer, Particle, assemble, delay_css, rgb, write_svgs  # noqa: E402

# 288 art pixels are the window's height. The layers are 1024 wide and pinned to the bottom-right,
# so they scale by the window's height alike and keep one pixel size on wide windows.
W, H = 1024, 288

# Day colour -> night colour. Every colour drawn must be a key here, and day keys are unique.
HOLE = ('#9aa0a8', '#030304')
HOLE_RIM = ('#d5d9de', '#2a2d33')    # the hole's top and left edge: depth
CHANNEL = ('#e1e4e8', '#0b0c0e')     # the groove down the middle of the board
RAIL_RED = ('#f0a5a8', '#6a2a2d')
RAIL_BLUE = ('#a8c1f0', '#244273')
SHADOW = ('#d9dce1', '#08090a')      # a wire's or part's shadow on the board
METAL = [('#e3e7eb', '#b9c0c7'), ('#a3aab2', '#7a828b')]
WIRES = {
    'red': [('#ff9a9d', '#ff8a8e'), ('#e5484d', '#ef4f54'), ('#a8262b', '#9c2328')],
    'blue': [('#9cbcff', '#8fb2ff'), ('#2f6fe0', '#3d7bf0'), ('#1d47a0', '#1c3f8a')],
    'green': [('#95e3ad', '#8fe9ab'), ('#2ea44f', '#38b95c'), ('#1d6e35', '#1d6a34')],
    'yellow': [('#ffe98a', '#ffe680'), ('#e3b008', '#f0bd14'), ('#9c7a00', '#8f7000')],
}
PULSE = ('#ffffff', '#ffffff')
LED = [('#e2ffe9', '#ecfff1'), ('#41d36b', '#5cf08a'), ('#1f8f45', '#2fae58'), ('#17693a', '#1e7a42')]
# The LED after a click: the same green plastic with no light in it.
LED_OFF = [('#8fb39b', '#5f7f6a'), ('#3f7350', '#2b5238'), ('#2f5a3d', '#203f2b'), ('#24472f', '#183021')]
# The LED while Claude waits for the person: its amber light, and the rings around it by day and by night.
AMBER = [('#fff3d1', '#fff6da'), ('#ffab1f', '#ffb938'), ('#d07c06', '#dd8d12'), ('#935603', '#a1640a')]
AMBER_DAY = [('#ffdc9c', '#ffdc9c'), ('#ffecca', '#ffecca')]
AMBER_NIGHT = [('#6b4510', '#6b4510'), ('#3b2a10', '#3b2a10')]
RESISTOR = [('#f2dfb6', '#cdb88d'), ('#e2c995', '#b39d71'), ('#b89e6a', '#8a7650')]
BANDS = {'red': ('#cf3a2f', '#c4352b'), 'brown': ('#7a4a2a', '#6c4024'), 'gold': ('#c9a227', '#b8931f')}
CHIP = [('#55595f', '#4a4e55'), ('#2e3034', '#2a2c31'), ('#1b1c1f', '#17181b')]   # epoxy: lit, body, shade
CHIP_INK = ('#8c9199', '#6f747c')    # the printing on a chip
BUTTON = [('#9aa0a7', '#5b6067'), ('#7b8188', '#43474d')]                       # body: lit, base
CAP = [('#767a81', '#5d6168'), ('#202124', '#18191c'), ('#141517', '#0e0f10')]  # cap: lit, up, down
# The clock: a black face, segments faint when unlit and green when lit. Green, not the red of
# most real displays: red is the theme's error colour.
FACE = ('#101113', '#0c0d0f')
SEGMENT = [('#17231c', '#132018'), ('#45d96f', '#5cf08a')]       # unlit (brighter read 12:34 as 02:38), lit
WORD = ('#ffb020', '#ffc04a')                                    # the clock's segments while Claude waits
GLOW_DAY = [('#c7ecd2', '#c7ecd2'), ('#dcf3e3', '#dcf3e3')]      # day only
GLOW_NIGHT = [('#1f4f2d', '#1f4f2d'), ('#173521', '#173521')]    # night only

ALL = ([HOLE, HOLE_RIM, CHANNEL, RAIL_RED, RAIL_BLUE, SHADOW, PULSE, CHIP_INK, FACE] + SEGMENT + METAL +
       [c for r in WIRES.values() for c in r] + LED + LED_OFF + AMBER + AMBER_DAY + AMBER_NIGHT + [WORD] + RESISTOR + list(BANDS.values()) + CHIP +
       BUTTON + CAP + GLOW_DAY + GLOW_NIGHT)
NIGHT = dict(ALL)
assert len(NIGHT) == len(ALL), 'two parts share a day colour'

DAY_BG, NIGHT_BG = '#eef0f2', '#141518'  # the theme's surface-0, for previews


def night_of(c):
    return NIGHT[c]


# ---------------------------------------------------------------- the grid

PITCH = 5
BOARD_COLS = 118                     # the board's width in columns: about 600 pixels


def col(c):
    """The x of column c, counted from the right edge."""
    return W - 8 - PITCH * c


TOP_ROWS = (206, 211, 216, 221, 226)     # the upper terminal block
BOTTOM_ROWS = (237, 242, 247, 252, 257)  # the lower terminal block
CHANNEL_Y = 230                          # the groove between them, four rows
RAIL_ROWS = (272, 278)                   # the power rail
# The strip down the right edge, on columns 1 and 2, so the board turns the corner; one column in
# from the edge, which cut off the LED's glow. It was at 31% of the window, beside the
# conversation, first; the user moved it to the right edge.
STRIP_COLS = (col(2), col(1))


def strip_rows():
    """The strip's hole rows, top to bottom: groups of five, a row's gap between groups, stopping
    a group's gap above the board."""
    return [12 + PITCH * k for k in range(52) if k % 6 != 5 and 12 + PITCH * k + 3 < TOP_ROWS[0] - 6]


def rail_cols():
    """The rail's columns: groups of five with a gap, as on a real board."""
    return [c for c in range(BOARD_COLS) if c % 6 != 5]


def hole(layer, x, y):
    """A 2 x 2 hole with its top and left edge one step off the board, for depth."""
    for dx in (-1, 0, 1):
        layer.set(x + dx, y - 1, HOLE_RIM[0])
    layer.set(x - 1, y, HOLE_RIM[0])
    layer.set(x - 1, y + 1, HOLE_RIM[0])
    for dx in (0, 1):
        for dy in (0, 1):
            layer.set(x + dx, y + dy, HOLE[0])


def glyph(layer, x, y, plus, c):
    for d in (-1, 0, 1):
        layer.set(x + d, y, c)
        if plus:
            layer.set(x, y + d, c)


# ---------------------------------------------------------------- wires

def tip(layer, x, y):
    """A bare lead pushed into the hole at (x, y)."""
    layer.set(x, y, METAL[0][0])
    layer.set(x + 1, y, METAL[1][0])
    layer.set(x, y + 1, METAL[1][0])
    layer.set(x + 1, y + 1, METAL[1][0])


def wire_line(layer, shadow, points, colour, vertical, ends=True):
    """Insulation two pixels thick along points: the lit side toward the top left, the shaded
    side away, and a shadow one pixel further out on the board."""
    hi, mid, lo = (c[0] for c in WIRES[colour])
    pts = set(points)
    for x, y in points:
        if vertical:
            layer.set(x, y, hi)
            layer.set(x + 1, y, mid)
            if (x + 2, y) not in pts:
                shadow.set(x + 2, y + 1, SHADOW[0])
        else:
            layer.set(x, y, hi)
            layer.set(x, y + 1, mid)
            if (x, y + 2) not in pts:
                shadow.set(x + 1, y + 2, SHADOW[0])
    # The shaded end at the far side, where the insulation turns down into the hole.
    for x, y in points if ends else ():
        if vertical and (x, y + 1) not in pts and (x, y - 1) in pts:
            layer.set(x + 1, y, lo)
        if not vertical and (x + 1, y) not in pts and (x - 1, y) in pts:
            layer.set(x, y + 1, lo)


class Pulse:
    """A two-pixel spark of current along a straight jumper: where it starts, which way it runs
    and how far."""

    def __init__(self, x, y, dx, dy, length, vertical):
        self.x, self.y, self.dx, self.dy, self.length, self.vertical = x, y, dx, dy, length, vertical

    def pixels(self):
        if self.vertical:
            return [(self.x + a, self.y + b, PULSE[0]) for a in (0, 1) for b in (0, 1)]
        return [(self.x + a, self.y + b, PULSE[0]) for a in (0, 1) for b in (0, 1)]


def jumper_v(layer, shadow, x, y0, y1, colour, up=False):
    """A straight jumper along a column between the holes at rows y0 and y1 (y0 above). Returns
    a pulse that runs down it, or up when up is set."""
    wire_line(layer, shadow, [(x, y) for y in range(y0 + 3, y1 - 1)], colour, True)
    tip(layer, x, y0)
    tip(layer, x, y1)
    layer.set(x, y0 + 2, METAL[1][0])   # bare wire between the hole and the insulation
    layer.set(x, y1 - 1, METAL[1][0])
    run = (y1 - 2) - (y0 + 3) - 1
    return Pulse(x, y1 - 3, 0, -1, run, True) if up else Pulse(x, y0 + 3, 0, 1, run, True)


def jumper_h(layer, shadow, x0, x1, y, colour):
    """A straight jumper along a row between the holes at columns x0 and x1 (x0 left). Returns a
    pulse that runs rightward along it."""
    wire_line(layer, shadow, [(x, y) for x in range(x0 + 3, x1 - 1)], colour, False)
    tip(layer, x0, y)
    tip(layer, x1, y)
    layer.set(x0 + 2, y, METAL[1][0])
    layer.set(x1 - 1, y, METAL[1][0])
    return Pulse(x0 + 3, y, 1, 0, (x1 - 2) - (x0 + 3) - 1, False)


def jumper_arc(layer, shadow, x0, y0, x1, y1, colour):
    """A jumper in a low arc from the hole at (x0, y0) to the one at (x1, y1), one pixel per
    column so it steps evenly."""
    pts = []
    for x in range(x0 + 3, x1 - 1):
        t = (x - x0) / (x1 - x0)
        y = y0 + (y1 - y0) * (3 * t * t - 2 * t * t * t) - 4 * math.sin(math.pi * t)
        pts.append((x, round(y)))
    # Its slope stays under one pixel per column, so the columns join without filling; filling
    # and a shaded end on every flat run were tried and broke the curve into dashes.
    assert all(abs(a[1] - b[1]) <= 1 for a, b in zip(pts, pts[1:]))
    wire_line(layer, shadow, pts, colour, False, ends=False)
    tip(layer, x0, y0)
    tip(layer, x1, y1)
    for (hx, hy), (wx, wy) in (((x0, y0), pts[0]), ((x1, y1), pts[-1])):
        bx = hx + 2 if wx > hx else hx - 1   # bare wire from the hole up to the insulation
        for y in range(min(hy, wy), max(hy, wy) + 1):
            layer.set(bx, y, METAL[1][0])


# ---------------------------------------------------------------- parts

def resistor(layer, shadow, x, y0, y1):
    """A 220 ohm resistor (red, red, brown, gold) standing along a column between two holes."""
    hi, mid, lo = (c[0] for c in RESISTOR)
    top, bottom = y0 + 6, y1 - 5
    for y in range(y0 + 2, top):
        layer.set(x, y, METAL[1][0])
    for y in range(bottom + 1, y1):
        layer.set(x, y, METAL[1][0])
    for y in range(top, bottom + 1):
        is_end = y in (top, bottom)
        for dx, c in ((-1, hi), (0, mid), (1, mid), (2, lo)):
            if not (is_end and dx in (-1, 2)):
                layer.set(x + dx, y, c)
        shadow.set(x + 3, y + 1, SHADOW[0])
    for y, band in zip(range(top + 2, bottom, 2), ('red', 'red', 'brown', 'gold')):
        for dx in (-1, 0, 1, 2):
            layer.set(x + dx, y, BANDS[band][0])
    tip(layer, x, y0)
    tip(layer, x, y1)


def led(layer, shadow, unlit, amber, xl, xr, y):
    """A green LED with its legs in the holes at (xl, y) and (xr, y), its dome above them. unlit gets
    the dome as it looks with no light, amber as it looks while Claude waits."""
    cx = (xl + xr + 1) / 2
    x0, x1 = round(cx - 3), round(cx + 2)
    dome_top, flange = y - 13, y - 7
    for target, colours in ((layer, LED), (unlit, LED_OFF), (amber, AMBER)):
        hi, mid, lo, dk = (c[0] for c in colours)
        for yy in range(dome_top, flange):
            a, b = (x0 + 1, x1 - 1) if yy == dome_top else (x0, x1)
            for xx in range(a, b + 1):
                target.set(xx, yy, lo if xx == b or yy == flange - 1 else mid)
        for xx, yy in ((x0 + 1, dome_top + 1), (x0 + 1, dome_top + 2), (x0 + 2, dome_top + 1)):
            target.set(xx, yy, hi)
        for xx in range(x0 - 1, x1 + 2):
            target.set(xx, flange, dk)
    for yy in range(dome_top, flange):
        shadow.set((x1 - 1 if yy == dome_top else x1) + 1, yy + 1, SHADOW[0])
    shadow.set(x1 + 2, flange + 1, SHADOW[0])
    for leg in (xl + 1, xr):
        for yy in range(flange + 1, y):
            layer.set(leg, yy, METAL[1][0])
    tip(layer, xl, y)
    tip(layer, xr, y)
    return cx, dome_top + 3


def glow(day, night, board, parts, cx, cy, by_day=GLOW_DAY, by_night=GLOW_NIGHT):
    """Two solid rings of light around the LED, never over a hole or a part; paler by day."""
    for y in range(int(cy) - 10, int(cy) + 11):
        for x in range(int(cx) - 10, int(cx) + 11):
            if (x, y) in parts.px or (x, y) in board.px:
                continue
            d = math.hypot(x - cx, (y - cy) * 1.1)
            for i, r in enumerate((6.0, 8.8)):
                if d < r:
                    day.set(x, y, by_day[i][0])
                    night.set(x, y, by_night[i][0])
                    break


# A chip or the button sits over the channel and covers the two rows beside it, as seen from
# above. The first chips sat between those rows, six pixels tall, and read as bars.
BODY_Y0, BODY_Y1 = TOP_ROWS[-1] - 1, BOTTOM_ROWS[0] + 1


def chip(layer, shadow, c_left, pins):
    """A DIP chip over the channel, pins // 2 to a side as silver stubs along its long edges, its
    notch at the left end, the pin-1 dot bottom left and a line of printing. c_left is the column
    of its leftmost pins."""
    lit, body, shade = (c[0] for c in CHIP)
    xs = [col(c_left - i) for i in range(pins // 2)]
    x0, x1, y0, y1 = xs[0] - 2, xs[-1] + 3, BODY_Y0, BODY_Y1
    for x in xs:   # the darker metal: the lighter one vanished on the white board
        for y in (y0 - 1, y1 + 1):
            layer.set(x, y, METAL[1][0])
            layer.set(x + 1, y, METAL[1][0])
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            layer.set(x, y, lit if y == y0 else shade if (y == y1 or x == x1) else body)
        shadow.set(x1 + 1, y + 1, SHADOW[0])
    for x in range(x0 + 1, x1 + 2):
        shadow.set(x, y1 + 2, SHADOW[0])
    cy = (y0 + y1) // 2
    for y in (cy - 1, cy, cy + 1):           # the notch: a dent in the left end
        layer.set(x0, y, shade)
    layer.set(x0 + 1, cy, shade)
    layer.set(x0 + 2, y1 - 2, CHIP_INK[0])   # the pin-1 dot
    layer.set(x0 + 3, y1 - 2, CHIP_INK[0])
    # Printing: a part number and a date code as rows of short marks.
    for row, marks in ((cy - 2, [(0, 3), (4, 2), (7, 3), (11, 2)]), (cy + 1, [(2, 2), (5, 4)])):
        mx = (x0 + x1) // 2 - 6
        for a, n in marks:
            for i in range(n):
                if x0 + 4 <= mx + a + i <= x1 - 2:
                    layer.set(mx + a + i, row, CHIP_INK[0])


def button(layer, shadow, c_left):
    """A tactile push button over the channel, legs at columns c_left and c_left - 2. Returns its
    cap, up and pressed, as pixel lists."""
    lit, base = (c[0] for c in BUTTON)
    xl, xr = col(c_left), col(c_left - 2)
    x0, x1, y0, y1 = xl - 3, xr + 4, BODY_Y0, BODY_Y1
    for x, side in ((x0 - 1, 0), (x1 + 1, 1)):   # four legs, two on each side
        for y in (y0 + 2, y1 - 2):
            layer.set(x, y, METAL[side][0])
            layer.set(x, y + 1, METAL[1][0])
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            edge = x in (x0, x1) or y in (y0, y1)
            layer.set(x, y, CHIP[2][0] if edge else (lit if y == y0 + 1 or x == x0 + 1 else base))
        shadow.set(x1 + 1, y + 1, SHADOW[0])
    for x in range(x0 + 1, x1 + 2):
        shadow.set(x, y1 + 1, SHADOW[0])
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    up, down = [], []
    for y in range(y0 + 1, y1):
        for x in range(x0 + 1, x1):
            d = math.hypot(x - cx, y - cy)
            if d < 4.2:
                is_lit = x - cx < 0 and y - cy < 0 and 1.6 < d < 3.4
                up.append((x, y, CAP[0][0] if is_lit else CAP[1][0]))
            if math.hypot(x - cx, y - cy - 0.7) < 3.7:     # pressed: smaller, lower, unlit
                down.append((x, y, CAP[2][0]))
    return up, down


# The segments of one digit, each a list of (x, y) in a digit 8 wide and 14 tall, two pixels
# thick, the ends of neighbouring segments left apart as on a real display.
SEGMENTS = {
    'a': [(x, y) for x in range(2, 6) for y in (0, 1)],
    'b': [(x, y) for x in (6, 7) for y in range(2, 6)],
    'c': [(x, y) for x in (6, 7) for y in range(8, 12)],
    'd': [(x, y) for x in range(2, 6) for y in (12, 13)],
    'e': [(x, y) for x in (0, 1) for y in range(8, 12)],
    'f': [(x, y) for x in (0, 1) for y in range(2, 6)],
    'g': [(x, y) for x in range(2, 6) for y in (6, 7)],
}
# What the clock says while Claude waits: seven segments make no W, so not WAIT.
HEY = ('bcefg', 'adefg', 'bcdfg', '')
CLOCK_MARK = '/*clock*/'     # where the look writes the rule that lights the current time


def display(layer, shadow, c_right):
    """A four-digit seven-segment display module over the channel, its right edge by column
    c_right, a steady colon in the middle. Draws every segment unlit and returns the lit ones as
    (class, pixels): the look lights the current time's segments when it draws the scene. The time and
    the colon have class `calm`: they go while Claude waits, and HEY stands in their place."""
    lit, body, shade = (c[0] for c in CHIP)
    x1 = col(c_right) + 3
    x0, y0 = x1 - 49, TOP_ROWS[3] - 1
    y1 = y0 + 19
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            layer.set(x, y, lit if y == y0 else shade if (y == y1 or x == x1) else body)
        shadow.set(x1 + 1, y + 1, SHADOW[0])
    for x in range(x0 + 1, x1 + 2):
        shadow.set(x, y1 + 1, SHADOW[0])
    for y in range(y0 + 2, y1 - 1):
        for x in range(x0 + 2, x1 - 1):
            layer.set(x, y, FACE[0])
    lit_segments = []
    for d in range(4):
        dx = x0 + 4 + d * 11 + (3 if d >= 2 else 0)
        for name, cells in SEGMENTS.items():
            pixels = [(dx + x, y0 + 3 + y, SEGMENT[1][0]) for x, y in cells]
            for x, y, _ in pixels:
                layer.set(x, y, SEGMENT[0][0])
            lit_segments.append((f'seg calm s{d}{name}', pixels))
    cx = x0 + 24
    colon = [(x, y, SEGMENT[1][0]) for y in (y0 + 6, y0 + 7, y0 + 11, y0 + 12) for x in (cx, cx + 1)]   # steady: a blink would be a flash
    word = [(x, y, WORD[0]) for cls, pixels in lit_segments if cls[-1] in HEY[int(cls[-2])] for x, y, _ in pixels]
    return lit_segments, colon, word


# ---------------------------------------------------------------- scene

NO_DELAY = delay_css(0, True)
GLOW = f'.glow{{animation:breathe 5s ease-in-out {NO_DELAY} infinite alternate}}' + '@keyframes breathe{from{opacity:1}to{opacity:.3}}'
CALL = f'.call{{animation:call 1.8s {NO_DELAY} infinite}}' + '@keyframes call{0%,59.9%{opacity:1}60%,100%{opacity:0}}'
PRESS = 10.0                 # seconds between button presses
PULSE_SPEED = 8.0            # pixels a second


def motion(pulses):
    css = [TAP_CSS, GLOW, CALL, f'.pulse,.bd{{opacity:0}}.seg{{display:none}}{CLOCK_MARK}',
           f'.bu{{animation:bu {PRESS:g}s {NO_DELAY} infinite}}.bd{{animation:bd {PRESS:g}s {NO_DELAY} infinite}}',
           '@keyframes bu{0%,5.9%{opacity:0}6%,100%{opacity:1}}@keyframes bd{0%,5.9%{opacity:1}6%,100%{opacity:0}}']
    for i, (p, period, delay) in enumerate(pulses):
        travel = p.length / PULSE_SPEED
        f = 100 * travel / period
        dx, dy = p.dx * p.length, p.dy * p.length
        css.append(f'.p{i}{{animation:p{i} {period:g}s steps({p.length}) infinite {delay_css(delay, True)}}}')
        css.append(f'@keyframes p{i}{{0%{{transform:translate(0,0);opacity:1}}'
                   f'{f:.2f}%{{transform:translate({dx}px,{dy}px);opacity:1}}'
                   f'{f + 0.01:.2f}%,100%{{transform:translate({dx}px,{dy}px);opacity:0}}}}')
    return ''.join(css)


ANCHOR = 'width="100%" height="100%" viewBox="0 0 {w} {h}" preserveAspectRatio="{par} slice"'


def build():
    board, glow_d, glow_n, shadow, parts, unlit, amber, amber_d, amber_n = (Layer(W, H) for _ in range(9))
    pulses = []
    # The rail: two rows of holes, a red line above them and a blue one below, + and - signs.
    for c in rail_cols():
        for y in RAIL_ROWS:
            hole(board, col(c), y)
    left = col(BOARD_COLS - 1) - 3
    for x in range(left, W):
        board.set(x, RAIL_ROWS[0] - 4, RAIL_RED[0])
        board.set(x, RAIL_ROWS[1] + 5, RAIL_BLUE[0])
    glyph(board, W - 4, RAIL_ROWS[0] - 4, True, RAIL_RED[0])
    glyph(board, W - 4, RAIL_ROWS[1] + 5, False, RAIL_BLUE[0])
    # The terminal blocks and the channel between them.
    for c in range(BOARD_COLS):
        for y in TOP_ROWS + BOTTOM_ROWS:
            hole(board, col(c), y)
    for x in range(left, W):
        board.set(x, CHANNEL_Y, HOLE_RIM[0])
        for y in range(CHANNEL_Y + 1, CHANNEL_Y + 4):
            board.set(x, y, CHANNEL[0])
    # The strip down the right edge.
    rows = strip_rows()
    for y in rows:
        for x in STRIP_COLS:
            hole(board, x, y)
    # Parts on the board, all within the rightmost 230 or so pixels: the sidebar hides the board's
    # left part, more of it the narrower the window.
    chip(parts, shadow, 12, 8)        # a 555 timer, the classic LED blinker
    chip(parts, shadow, 30, 14)
    cap_up, cap_down = button(parts, shadow, 19)
    segments, colon, word = display(parts, shadow, 34)
    pulses.append(jumper_v(parts, shadow, col(7), BOTTOM_ROWS[3], RAIL_ROWS[0], 'red', up=True))
    pulses.append(jumper_v(parts, shadow, col(14), BOTTOM_ROWS[1], RAIL_ROWS[1], 'blue', up=True))
    pulses.append(jumper_h(parts, shadow, col(21), col(15), BOTTOM_ROWS[2], 'green'))
    jumper_arc(parts, shadow, col(28), TOP_ROWS[2], col(11), TOP_ROWS[2], 'yellow')
    pulses.append(jumper_h(parts, shadow, col(43), col(27), TOP_ROWS[0], 'blue'))
    # The strip: three jumpers, the resistor and the LED, current running down toward it.
    c0, c1 = STRIP_COLS
    pulses.append(jumper_v(parts, shadow, c0, rows[2], rows[7], 'blue'))
    pulses.append(jumper_v(parts, shadow, c1, rows[10], rows[15], 'red'))
    pulses.append(jumper_v(parts, shadow, c0, rows[18], rows[23], 'green'))
    resistor(parts, shadow, c1, rows[21], rows[25])
    cx, cy = led(parts, shadow, unlit, amber, c0, c1, rows[-1])
    glow(glow_d, glow_n, board, parts, cx, cy)
    glow(amber_d, amber_n, board, parts, cx, cy, AMBER_DAY, AMBER_NIGHT)
    for key in list(shadow.px):        # a shadow never covers a hole
        if board.px.get(key) == HOLE[0]:
            del shadow.px[key]
    # Each pulse on its own cycle, so they never fire together.
    timed = [(p, period, -1.7 * i) for i, (p, period) in enumerate(zip(pulses, (7, 9, 11, 13, 8, 10, 12)))]
    assert len(timed) == len(pulses)
    particles = [Particle('parts', f'pulse p{i}', p.pixels(), delay) for i, (p, _, delay) in enumerate(timed)]
    particles += [Particle('parts', 'bu', cap_up, 0), Particle('parts', 'bd', cap_down, 0)]
    particles += [Particle('parts', cls, pixels, 0) for cls, pixels in segments]
    particles += [Particle('parts', 'colon calm', colon, 0), Particle('parts', 'wait', word, 0)]
    a = ' ' + ANCHOR.format(w=W, h=H, par='xMaxYMax')
    groups = [
        ('board', a, board, None, None),
        ('glow', ' class="glow rest calm"' + a, None, glow_d, glow_n),
        ('shadow', a, shadow, None, None),
        ('parts', a, parts, None, None),
        ('unlit', ' class="tap"' + a, unlit, None, None),
        # In a wait the dome is out, and the amber light comes and goes over it.
        ('out', ' class="wait"' + a, unlit, None, None),
        ('amber', ' class="wait call"' + a, amber, amber_d, amber_n),
    ]
    source = assemble(groups, particles, motion(timed), night_of, W, H)
    source = source.replace(f' style="animation-delay:{NO_DELAY}"', '')
    rest = Layer(W, H)   # the button up, and 12:34 on the clock, for the preview
    for x, y, c in cap_up:
        rest.set(x, y, c)
    sample = {0: '1', 1: '2', 2: '3', 3: '4'}
    on = {'1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc'}
    for x, y, c in colon:
        rest.set(x, y, c)
    for cls, pixels in segments:
        d, name = int(cls[-2]), cls[-1]
        if name in on[sample[d]]:
            for x, y, c in pixels:
                rest.set(x, y, c)
    assert CLOCK_MARK in source
    return source, [board, shadow, parts, rest], glow_d, glow_n


def preview(layers, glow_d, glow_n, is_night, path):
    """The right-hand part of the scene as a 16:10 window shows it."""
    vis_w = round(H * 1.6)
    img = Image.new('RGB', (vis_w, H), rgb(NIGHT_BG if is_night else DAY_BG))
    px = img.load()
    off = vis_w - W
    order = layers[:1] + [glow_n if is_night else glow_d] + layers[1:]
    for layer in order:
        for (x, y), c in layer.px.items():
            if 0 <= x + off < vis_w:
                px[x + off, y] = rgb(night_of(c) if is_night else c)
    img.save(path)


def main():
    source, layers, glow_d, glow_n = build()
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    preview(layers, glow_d, glow_n, False, os.path.join(HERE, 'previews', 'day.png'))
    preview(layers, glow_d, glow_n, True, os.path.join(HERE, 'previews', 'night.png'))
    print(f'board: {len(source)} characters')
    out = os.path.join(MOD, 'looks', 'breadboard', 'scenes')
    print('wrote', write_svgs(out, {'board': source}))


if __name__ == '__main__':
    main()
