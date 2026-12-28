"""Factory Floor: a press and a conveyor at the bottom-right, a hanging lamp at the top-right.

Pixel art. Crates leave the press's slot and step along the belt off the right edge, the tread
and rollers turn with them and the press stamps once per crate. Light mode is the day shift,
dark mode the night shift. Everything is drawn in day colours and NIGHT maps each one to its
night colour, so both modes are designed. Night-only layers add the light: the lamp's cone, the
beacon's glow and the green it throws on the press. The mod runs the scene while Claude works
and holds it otherwise, with the rod up and the beacon out, or amber with a slow blink while Claude
waits for the person.

Everything here is straight edges, rivets and stripes, so it is drawn in code at real size.

    uv run --with pillow python plugins/looks/art/factory-floor/generate.py
"""

import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(HERE))

from pixelsvg import WAIT_CSS, WORK_CSS, Layer, Particle, assemble, delay_css, rgb, write_svgs  # noqa: E402

W, H = 512, 288

# Day colour -> night colour. Every colour drawn must be a key here, and day keys are unique.
OUTLINE = ('#353a42', '#0c0e11')
S = [('#e4e9ee', '#6a7480'), ('#c3cbd3', '#525c67'), ('#a2acb7', '#404852'),
     ('#808b97', '#313840'), ('#606a76', '#252a31')]           # steel, specular to shadow
SLOT = ('#26292e', '#060708')
SLOT_DEEP = ('#1b1d21', '#020203')
SCREEN = ('#1f2a24', '#07110b')
READOUT = ('#4fbf6c', '#5cf08a')
READOUT_DIM = ('#2f6b40', '#227a42')
RUBBER_HI = ('#5a5e64', '#2a2d32')
RUBBER = ('#44474c', '#17191c')
TREAD = ('#303338', '#0b0c0e')
HAZARD = ('#f2b705', '#d9a300')
HAZARD_HI = ('#ffd451', '#f0c03a')
HAZARD_BK = ('#2b2b2b', '#121212')
COPPER = [('#ffc49a', '#e09466'), ('#f0a070', '#c47548'), ('#cc7444', '#97522e'),
          ('#9e522c', '#69361c'), ('#74391d', '#4a2412')]
IRON = [('#e0e7ee', '#8a96a3'), ('#bcc6d0', '#6a7581'), ('#919eac', '#4d5864'),
        ('#68747f', '#363e48'), ('#4a545e', '#262c33')]
GREEN = [('#b6f2c3', '#d5ffe0'), ('#2fb34f', '#4ade6a'), ('#1f7a36', '#2fa94c')]
DOME_OUT = [('#7f9a88', '#4a5a50'), ('#4e6b58', '#26332b'), ('#3a5243', '#1a241e')]  # unlit glass
AMBER = [('#fff0c2', '#fff3cf'), ('#ffb300', '#ffc02e'), ('#c27c00', '#d08a10')]  # the beacon in a wait
GLOW_A = [('#ffd27a', '#6e500f'), ('#f3dda6', '#382d12')]   # its rings, by day too: a wait has to show
TINT_A = [('#f7dfa4', '#94794a'), ('#e6d6ae', '#6b5d3f')]   # steel lit amber by it
BTN_AMBER = ('#ee8a00', '#ff9f1a')
BTN_RED = ('#e0464b', '#ff5a5f')
SHADE_HI = ('#8a96a2', '#46505a')
SHADE = ('#5d6874', '#2b3139')
SHADE_IN = ('#3a3f46', '#a08a52')   # the shade's inner lip: lit from the bulb at night
CABLE = ('#454a52', '#3d444d')      # one step lighter than the night ground, or it vanishes
HOSE = ('#2f3338', '#14171a')
HOSE_HI = ('#5a6068', '#2e343b')
BULB_OFF = ('#e3dfd3', '#e3dfd3')   # day only
# Night only: the day key is never shown, it only names the class.
BULB_ON = ('#ffe9a8', '#ffe9a8')
BULB_HOT = ('#fff8e0', '#fff8e0')
CONE = [('#3a3424', '#3a3424'), ('#2b2820', '#2b2820')]
GLOW_G = [('#1f4a2b', '#1f4a2b'), ('#19301f', '#19301f')]
TINT_G = [('#4f6e5c', '#4f6e5c'), ('#3c5548', '#3c5548')]   # steel lit green by the beacon

ALL = ([OUTLINE, SLOT, SLOT_DEEP, SCREEN, READOUT, READOUT_DIM, RUBBER_HI, RUBBER, TREAD, HAZARD,
        HAZARD_HI, HAZARD_BK, BTN_AMBER, BTN_RED, SHADE_HI, SHADE, SHADE_IN, CABLE, HOSE, HOSE_HI,
        BULB_OFF, BULB_ON, BULB_HOT] + S + COPPER + IRON + GREEN + DOME_OUT + CONE + GLOW_G + TINT_G
       + AMBER + GLOW_A + TINT_A)
NIGHT = dict(ALL)
assert len(NIGHT) == len(ALL), 'two parts share a day colour'

DAY_BG, NIGHT_BG = '#e8e6e1', '#1b1d1f'  # the theme's surface-0, for previews


def night_of(c):
    return NIGHT[c]


# ---------------------------------------------------------------- layout

BELT_LEN = 132                 # art pixels of belt between the press and the right edge
BODY_W = 39
BX1 = W - BELT_LEN - 1         # the press body's right column
BX0 = BX1 - BODY_W + 1
TOP, BOTTOM = 236, 277         # the press body's rows
SLOT_X0, SLOT_Y0 = BX1 - 12, 248
BELT_TOP = 262                 # the belt surface: three rows
DEPTH = 2                      # a crate's top and side, in pixels
CRATE_W, CRATE_H = 11, 10      # its front face
SPRITE_W = CRATE_W + DEPTH + 2  # with its outline
SPRITE_H = CRATE_H + DEPTH + 2
CRATE_Y = BELT_TOP - SPRITE_H + 1   # the sprite's top row; its outline's bottom row is on the belt
START = SLOT_X0 - SPRITE_W - 1      # a crate here is wholly behind the press body
TRAVEL = 168                   # START to off the right edge
CRATES = 4                     # even, so copper and iron alternate around the loop
SPACING = TRAVEL // CRATES
SPEED = 3.2                    # art pixels a second
LOOP = TRAVEL / SPEED
PERIOD = SPACING / SPEED       # one crate leaves the press this often
FIRST = SPACING // 2           # crate 0's resting offset past START
ROLLER_Y = BELT_TOP + 13
assert START + TRAVEL >= W and TRAVEL % CRATES == 0


def rect(layer, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            layer.set(x, y, c)


def bevel(layer, x0, y0, x1, y1, ramp):
    """An outlined steel block lit from the top left: a specular top row, a lit left column,
    a shaded right column and an occluded bottom row."""
    rect(layer, x0, y0, x1, y1, OUTLINE[0])
    rect(layer, x0 + 1, y0 + 1, x1 - 1, y1 - 1, ramp[2][0])
    rect(layer, x0 + 1, y0 + 1, x1 - 1, y0 + 1, ramp[0][0])
    if y1 - y0 > 6:
        rect(layer, x0 + 2, y0 + 2, x1 - 2, y0 + 2, ramp[1][0])
    rect(layer, x0 + 1, y0 + 2, x0 + 1, y1 - 1, ramp[1][0])
    rect(layer, x1 - 1, y0 + 2, x1 - 1, y1 - 1, ramp[3][0])
    rect(layer, x0 + 2, y1 - 1, x1 - 2, y1 - 1, ramp[3][0])


def recess(layer, x0, y0, x1, y1):
    """A panel set into steel: shadowed top and left edges, lit bottom and right."""
    rect(layer, x0, y0, x1, y0, S[4][0])
    rect(layer, x0, y0, x0, y1, S[4][0])
    rect(layer, x0 + 1, y1, x1, y1, S[1][0])
    rect(layer, x1, y0 + 1, x1, y1, S[1][0])


def rivet(layer, x, y):
    layer.set(x, y, S[0][0])
    layer.set(x + 1, y + 1, S[4][0])


def hazard(layer, x0, y0, x1, y1, lit_top=True):
    """Yellow and black stripes at 45 degrees, three pixels wide; the top row catches light."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if ((x + y) // 3) % 2:
                layer.set(x, y, HAZARD_BK[0])
            else:
                layer.set(x, y, HAZARD_HI[0] if lit_top and y == y0 else HAZARD[0])


# ---------------------------------------------------------------- the press

def press(front):
    bevel(front, BX0, TOP, BX1, BOTTOM, S)
    # Wear: a few scuffs low on the left and along the top edge.
    for x, y in ((BX0 + 3, BOTTOM - 4), (BX0 + 4, BOTTOM - 4), (BX0 + 2, BOTTOM - 7),
                 (BX0 + 12, TOP + 1), (BX0 + 13, TOP + 1), (BX1 - 6, TOP + 2)):
        front.set(x, y, S[3][0])
    # The door: a recessed panel with the screen, three lamp buttons, vents and a handle.
    dx0, dy0, dx1, dy1 = BX0 + 4, 248, BX0 + 22, BOTTOM - 3
    recess(front, dx0, dy0, dx1, dy1)
    sx0, sy0, sx1, sy1 = dx0 + 3, dy0 + 3, dx1 - 3, dy0 + 10
    rect(front, sx0, sy0, sx1, sy1, OUTLINE[0])
    rect(front, sx0 + 1, sy0 + 1, sx1 - 1, sy1 - 1, SCREEN[0])
    for i, h in enumerate((2, 4, 3, 5, 3, 2)):      # a level meter
        x = sx0 + 2 + 2 * i
        for y in range(sy1 - h, sy1):
            front.set(x, y, READOUT_DIM[0] if y == sy1 - h else READOUT[0])
    for i, c in enumerate((GREEN[1][0], BTN_AMBER[0], BTN_RED[0])):
        x = sx0 + 1 + 4 * i
        rect(front, x, sy1 + 3, x + 1, sy1 + 4, c)
        front.set(x + 1, sy1 + 5, S[4][0])
        front.set(x + 2, sy1 + 5, S[4][0])
        front.set(x + 2, sy1 + 4, S[4][0])
    for y in range(sy1 + 8, dy1 - 1, 2):
        rect(front, dx0 + 3, y, dx0 + 11, y, S[4][0])
        rect(front, dx0 + 4, y + 1, dx0 + 11, y + 1, S[1][0])
    hx = dx1 - 3
    rect(front, hx, sy1 + 8, hx, sy1 + 13, S[0][0])
    rect(front, hx + 1, sy1 + 8, hx + 1, sy1 + 13, S[3][0])
    front.set(hx + 1, sy1 + 14, S[4][0])
    for x, y in ((BX0 + 2, TOP + 3), (BX1 - 4, TOP + 3), (BX0 + 2, BOTTOM - 3), (BX1 - 4, BOTTOM - 3)):
        rivet(front, x, y)
    # No warning sign: a 7 x 7 card read as a padlock and a triangle merged with the slot's
    # striped lintel. The stripes already say it.
    # The slot: a hole through to the back layer, a striped lintel and an outline frame.
    for y in range(SLOT_Y0, BELT_TOP + 3):
        for x in range(SLOT_X0, BX1 + 1):
            front.px.pop((x, y), None)
    rect(front, SLOT_X0 - 1, SLOT_Y0 - 3, BX1, SLOT_Y0 - 3, OUTLINE[0])
    hazard(front, SLOT_X0 - 1, SLOT_Y0 - 2, BX1, SLOT_Y0 - 2)
    rect(front, SLOT_X0 - 1, SLOT_Y0 - 1, BX1, SLOT_Y0 - 1, OUTLINE[0])
    rect(front, SLOT_X0 - 1, SLOT_Y0, SLOT_X0 - 1, BELT_TOP + 2, OUTLINE[0])
    rect(front, SLOT_X0 - 1, BELT_TOP + 3, BX1, BELT_TOP + 3, OUTLINE[0])
    # A plinth two pixels wider each side, striped.
    rect(front, BX0 - 2, BOTTOM + 1, BX1 + 2, H - 1, OUTLINE[0])
    hazard(front, BX0 - 1, BOTTOM + 2, BX1 + 1, H - 2)
    # The rod's housing: a cylinder with two bands, and a hose down into the body.
    hx0 = SLOT_X0 - 16
    bevel(front, hx0, TOP - 11, hx0 + 14, TOP, S)
    for y in (TOP - 7, TOP - 3):
        rect(front, hx0 + 2, y, hx0 + 12, y, S[4][0])
        rect(front, hx0 + 2, y - 1, hx0 + 12, y - 1, S[0][0])
    hose = [(hx0 + 15, TOP - 8), (hx0 + 16, TOP - 8), (hx0 + 17, TOP - 8), (hx0 + 18, TOP - 7),
            (hx0 + 19, TOP - 6), (hx0 + 19, TOP - 5), (hx0 + 19, TOP - 4), (hx0 + 19, TOP - 3),
            (hx0 + 19, TOP - 2), (hx0 + 19, TOP - 1)]
    for x, y in hose:
        front.set(x, y, HOSE_HI[0])
    for x, y in hose:
        for n in ((x, y + 1), (x + 1, y)):
            if n not in {(a, b) for a, b in hose}:
                front.set(*n, HOSE[0])
    # The beacon on the top-left corner: a caged green dome, lit while the machine runs.
    bx = BX0 + 3
    rect(front, bx, TOP - 2, bx + 6, TOP - 1, OUTLINE[0])
    rect(front, bx + 1, TOP - 2, bx + 5, TOP - 2, S[3][0])
    dome = {TOP - 7: (2, 4), TOP - 6: (1, 5), TOP - 5: (1, 5), TOP - 4: (1, 5), TOP - 3: (1, 5)}
    for y, (a, b) in dome.items():
        front.set(bx + a - 1, y, OUTLINE[0])
        front.set(bx + b + 1, y, OUTLINE[0])
        for x in range(bx + a, bx + b + 1):
            front.set(x, y, GREEN[2][0] if x == bx + b else GREEN[1][0])
    rect(front, bx + 2, TOP - 8, bx + 4, TOP - 8, OUTLINE[0])
    front.set(bx + 1, TOP - 7, OUTLINE[0])
    front.set(bx + 5, TOP - 7, OUTLINE[0])
    front.set(bx + 2, TOP - 6, GREEN[0][0])
    front.set(bx + 2, TOP - 5, GREEN[0][0])
    rect(front, bx + 1, TOP - 4, bx + 5, TOP - 4, OUTLINE[0])  # the cage's band
    return hx0 + 7, bx


def beacon_as(front, bx, ramp):
    """The dome in another ramp, over the green one: DOME_OUT while the machine stands, AMBER while
    Claude waits for the person."""
    glass = dict(zip((c[0] for c in GREEN), (c[0] for c in ramp)))
    return [(x, y, glass[c]) for (x, y), c in front.px.items()
            if bx <= x <= bx + 6 and TOP - 8 <= y <= TOP - 1 and c in glass]


def beacon_light(night, front, bx, rings=GLOW_G, tint=TINT_G, reach=(5.2, 6.6)):
    """Two solid rings of light around the dome, and its light on the press top. Green shows at
    night only; amber shows in both modes and reaches further."""
    cx, cy = bx + 3, TOP - 5
    for y in range(TOP - 16, TOP):
        for x in range(bx - 8, bx + 15):
            if (x, y) in front.px:
                continue
            d = math.hypot(x - cx, y - cy)
            if d < reach[0]:
                night.set(x, y, rings[0][0])
            elif d < reach[1]:
                night.set(x, y, rings[1][0])
    for x in range(BX0 + 1, bx + 12):
        lit = abs(x - cx) < 5
        if front.px.get((x, TOP + 1)) == S[0][0]:
            night.set(x, TOP + 1, tint[0][0] if lit else tint[1][0])
        if lit and front.px.get((x, TOP + 2)) == S[1][0]:
            night.set(x, TOP + 2, tint[1][0])


def rod(cx, is_down):
    """The press rod above its housing with a crosshead; down is three pixels lower."""
    top = TOP - 11 - (6 if not is_down else 3)
    px = []
    for y in range(top, TOP - 11):
        px += [(cx - 2, y, OUTLINE[0]), (cx - 1, y, S[0][0]), (cx, y, S[2][0]), (cx + 1, y, S[3][0]),
               (cx + 2, y, OUTLINE[0])]
    for x in range(cx - 5, cx + 6):
        px += [(x, top - 4, OUTLINE[0]), (x, top, OUTLINE[0])]
        px += [(x, top - 3, S[0][0]), (x, top - 2, S[2][0] if x < cx + 4 else S[3][0]), (x, top - 1, S[3][0])]
    for y in range(top - 3, top):
        px += [(cx - 6, y, OUTLINE[0]), (cx + 6, y, OUTLINE[0])]
    return px


# ---------------------------------------------------------------- the belt

def rollers():
    return range(BX1 + 10, W + 4, 16)


def belt(back):
    """The slot's inside, the belt surface, its striped lip, the frame with rollers, and legs."""
    rect(back, SLOT_X0, SLOT_Y0, BX1, BELT_TOP - 1, SLOT[0])
    rect(back, SLOT_X0, SLOT_Y0, BX1, SLOT_Y0 + 1, SLOT_DEEP[0])
    rect(back, SLOT_X0, BELT_TOP, W - 1, BELT_TOP, RUBBER_HI[0])
    rect(back, SLOT_X0, BELT_TOP + 1, W - 1, BELT_TOP + 2, RUBBER[0])
    f0 = BX1 - 4  # starts under the press, so the two overlap rather than leave a slit
    rect(back, f0, BELT_TOP + 3, W - 1, BELT_TOP + 3, OUTLINE[0])
    hazard(back, f0, BELT_TOP + 4, W - 1, BELT_TOP + 6)
    rect(back, f0, BELT_TOP + 7, W - 1, BELT_TOP + 7, OUTLINE[0])
    rows = [S[0], S[1], S[2], S[2], S[2], S[2], S[2], S[2], S[3], S[4]]
    for i, c in enumerate(rows):
        rect(back, f0, BELT_TOP + 8 + i, W - 1, BELT_TOP + 8 + i, c[0])
    rect(back, f0, BELT_TOP + 18, W - 1, BELT_TOP + 18, OUTLINE[0])
    for cx in rollers():
        for y in range(ROLLER_Y - 4, ROLLER_Y + 5):
            for x in range(cx - 4, cx + 5):
                d = math.hypot(x - cx, y - ROLLER_Y)
                if 2.6 <= d < 3.7:
                    # The rim: dark where the frame's lip shades it, lit on its lower right.
                    back.set(x, y, S[1][0] if x > cx and y > ROLLER_Y else S[4][0])
                elif d < 2.6:
                    back.set(x, y, S[3][0])
        rivet(back, cx + 8, BELT_TOP + 10)
    for lx in range(BX1 + 18, W, 48):
        rect(back, lx, BELT_TOP + 19, lx + 4, H - 1, OUTLINE[0])
        rect(back, lx + 1, BELT_TOP + 19, lx + 1, H - 2, S[2][0])
        rect(back, lx + 2, BELT_TOP + 19, lx + 3, H - 2, S[3][0])
        rect(back, lx + 1, BELT_TOP + 19, lx + 3, BELT_TOP + 19, S[4][0])
        rect(back, lx - 1, H - 1, lx + 5, H - 1, OUTLINE[0])


def belt_frames():
    """Four frames, each one pixel of belt further right: tread marks that move a pixel a frame,
    and roller spokes that turn from + to x every two frames."""
    frames = []
    for p in range(4):
        frame = Layer(W, H)
        for x in range(SLOT_X0, W):
            if (x - SLOT_X0) % 4 == p:
                frame.set(x, BELT_TOP, RUBBER[0])
                rect(frame, x, BELT_TOP + 1, x, BELT_TOP + 2, TREAD[0])
        for cx in rollers():
            spokes = ((1, 0), (2, 0)) if p < 2 else ((1, 1), (2, 2))
            for a, b in spokes:
                for sx, sy in ((a, b), (-a, -b), (-b, a), (b, -a)):
                    frame.set(cx + sx, ROLLER_Y + sy, S[4][0])
            frame.set(cx, ROLLER_Y, S[0][0])
        frames.append(frame)
    return frames


def crate(kind):
    """A crate in a little oblique view: the front face, a lit top and a shaded side, each two
    pixels deep, an outline and a contact shadow on the belt. Copper has two bands, iron a
    brace and a stamped plate. Returned in sprite coordinates, outline included."""
    spec, hi, mid, lo, dk = (r[0] for r in (COPPER if kind == 'copper' else IRON))
    g = {}
    fx1, fy0, fy1 = CRATE_W - 1, DEPTH, DEPTH + CRATE_H - 1
    for i in range(1, DEPTH + 1):           # top and side faces, back to front
        for x in range(i, fx1 + i + 1):
            g[(x, fy0 - i)] = hi
        for y in range(fy0 - i, fy1 - i + 1):
            g[(fx1 + i, y)] = lo
    for y in range(fy0, fy1 + 1):
        for x in range(0, fx1 + 1):
            g[(x, y)] = mid
    for x in range(1, fx1 + 1):             # the top's front edge catches the light
        g[(x, fy0 - 1)] = spec
    for y in range(fy0, fy1 + 1):           # the front's lit left edge and shaded right edge
        g[(0, y)] = hi
        g[(fx1, y)] = lo
    if kind == 'copper':
        for y in (fy0 + 3, fy0 + 6):
            for x in range(0, fx1 + 1):
                g[(x, y)] = lo
            g[(1, y)] = g[(fx1 - 1, y)] = spec
            for i in range(1, DEPTH + 1):
                g[(fx1 + i, y - i)] = dk
    else:
        n = CRATE_H - 3
        for i in range(n + 1):
            a = 1 + round(i * (CRATE_W - 3) / n)
            g[(a, fy0 + 1 + i)] = lo
            g[(fx1 - a, fy0 + 1 + i)] = lo
        for x in range(3, fx1 - 2):          # a stamped plate in the middle
            g[(x, fy0 + 4)] = spec
            g[(x, fy0 + 5)] = hi
        for x, y in ((1, fy0 + 1), (fx1 - 1, fy0 + 1), (1, fy1 - 1), (fx1 - 1, fy1 - 1)):
            g[(x, y)] = spec
    shape = set(g)
    for (x, y) in shape:
        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + ox, y + oy) not in shape:
                g[(x + ox, y + oy)] = OUTLINE[0]
    g = {(x + 1, y + 1): c for (x, y), c in g.items()}  # the outline sits at -1
    # Contact shadow on the belt's top row, falling right, away from the light.
    for x in range(2, CRATE_W + 4):
        g[(x, SPRITE_H)] = RUBBER[0]
    return g


# ---------------------------------------------------------------- the lamp

def lamp(layer, day, night):
    """A ceiling pipe on straps along the top-right and one lamp hanging from it; lit at night."""
    px0 = W - 74
    for y, c in ((2, OUTLINE), (3, S[0]), (4, S[1]), (5, S[3]), (6, OUTLINE)):
        rect(layer, px0, y, W - 1, y, c[0])
    rect(layer, px0, 2, px0, 6, OUTLINE[0])
    rect(layer, px0 + 1, 3, px0 + 1, 5, S[4][0])
    for sx in (px0 + 8, W - 30):            # strap clamps up to the ceiling
        rect(layer, sx - 1, 0, sx + 3, 7, OUTLINE[0])
        rect(layer, sx, 2, sx + 2, 6, S[3][0])
        rect(layer, sx + 1, 0, sx + 1, 1, S[3][0])
        layer.set(sx, 3, S[1][0])
    lx = W - 44
    rect(layer, lx, 7, lx, 15, CABLE[0])
    rect(layer, lx - 1, 16, lx + 1, 18, OUTLINE[0])
    layer.set(lx, 17, S[2][0])
    for i, y in enumerate(range(19, 26)):
        hw = 2 + i
        rect(layer, lx - hw, y, lx + hw, y, OUTLINE[0])
        if y < 25:
            rect(layer, lx - hw + 1, y, lx + hw - 1, y, SHADE[0])
            rect(layer, lx - hw + 1, y, lx - hw + 2, y, SHADE_HI[0])
            if i == 1:
                rect(layer, lx - hw + 1, y, lx, y, SHADE_HI[0])
    rect(layer, lx - 7, 26, lx + 7, 26, SHADE_IN[0])
    layer.set(lx - 8, 26, OUTLINE[0])
    layer.set(lx + 8, 26, OUTLINE[0])
    rect(day, lx - 2, 26, lx + 2, 27, BULB_OFF[0])
    rect(night, lx - 2, 26, lx + 2, 27, BULB_ON[0])
    rect(night, lx - 1, 26, lx + 1, 26, BULB_HOT[0])
    # The light cone: an inner and an outer step, its edge and last rows dithered so it fades.
    for i, y in enumerate(range(28, 44)):
        inner = 3 + i // 2
        outer = inner + 3
        is_tail = i >= 12
        for x in range(lx - outer, lx + outer + 1):
            if abs(x - lx) <= inner and not is_tail:
                night.set(x, y, CONE[0][0])
            elif (x + y) % 2 == 0 or (i < 4 and not is_tail):
                night.set(x, y, CONE[1][0])


# ---------------------------------------------------------------- scene

def motion():
    frame = 1 / SPEED
    css = [WAIT_CSS, WORK_CSS, '.t1,.t2,.t3,.rd{opacity:0}',
           f'.t0,.t1,.t2,.t3{{animation:belt {4 * frame:g}s infinite}}']
    css += [f'.t{p}{{animation-delay:{delay_css(-((4 - p) % 4) * frame, True)}}}' for p in range(4)]
    css.append('@keyframes belt{0%,24.9%{opacity:1}25%,100%{opacity:0}}')
    for k in range(CRATES):
        offset = FIRST + SPACING * k
        css.append(f'.k{k}{{animation:k{k} {LOOP:g}s steps({TRAVEL}) infinite}}')
        css.append(f'@keyframes k{k}{{from{{transform:translate({-offset}px,0)}}'
                   f'to{{transform:translate({TRAVEL - offset}px,0)}}}}')
    # The rod is down for the first tenth of each period, timed to when a crate is at START.
    at_start = ((SPACING - FIRST) / SPEED) % PERIOD
    delay = -((PERIOD - at_start) % PERIOD)
    css.append(f'.ru{{animation:ru {PERIOD:g}s infinite {delay_css(delay, True)}}}'
               f'.rd{{animation:rd {PERIOD:g}s infinite {delay_css(delay, True)}}}')
    css.append('@keyframes ru{0%,9.9%{opacity:0}10%,100%{opacity:1}}'
               '@keyframes rd{0%,9.9%{opacity:1}10%,100%{opacity:0}}')
    # The amber light around the beacon: on for three fifths of two seconds. The dome stays lit.
    css.append(f'.glow{{animation:glow 2s infinite {delay_css(0, True)}}}'
               '@keyframes glow{0%,59.9%{opacity:1}60%,100%{opacity:0}}')
    return ''.join(css)


ANCHOR = 'width="100%" height="100%" viewBox="0 0 {w} {h}" preserveAspectRatio="{par} slice"'


def build():
    back, crates_layer, front, top, top_d, top_n = (Layer(W, H) for _ in range(6))
    belt(back)
    rod_x, beacon_x = press(front)
    glow = Layer(W, H)
    beacon_light(glow, front, beacon_x)
    lamp(top, top_d, top_n)
    particles = []
    rest = Layer(W, H)  # the crates where they rest, for the preview
    for k in range(CRATES):
        x0 = START + FIRST + SPACING * k
        g = crate('copper' if k % 2 == 0 else 'iron')
        pixels = [(x0 + x, CRATE_Y + y, c) for (x, y), c in g.items()]
        particles.append(Particle('crates', f'k{k}', pixels, -(FIRST + SPACING * k) / SPEED))
        for x, y, c in pixels:
            rest.set(x, y, c)
    particles.append(Particle('rod', 'ru', rod(rod_x, False), 0))
    particles.append(Particle('rod', 'rd', rod(rod_x, True), 0))
    dark = Layer(W, H)
    for x, y, c in rod(rod_x, False) + beacon_as(front, beacon_x, DOME_OUT):
        dark.set(x, y, c)
    amber, amber_glow = Layer(W, H), Layer(W, H)
    for x, y, c in beacon_as(front, beacon_x, AMBER):
        amber.set(x, y, c)
    beacon_light(amber_glow, front, beacon_x, GLOW_A, TINT_A, (6.4, 8.6))
    frames = belt_frames()
    bottom = ' ' + ANCHOR.format(w=W, h=H, par='xMaxYMax')
    groups = [('back', bottom, back, None, None)] + [
        (f't{p}', f' class="t{p}"' + bottom, frames[p], None, None) for p in range(4)
    ] + [
        ('crates', bottom, crates_layer, None, None),
        ('front', bottom, front, None, None),
        ('rod', ' class="work"' + bottom, None, None, glow),
        ('idle', ' class="idle"' + bottom, dark, None, None),
        ('glow', ' class="wait glow"' + bottom, amber_glow, None, None),
        ('wait', ' class="wait"' + bottom, amber, None, None),
        ('top', ' ' + ANCHOR.format(w=W, h=H, par='xMaxYMin'), top, top_d, top_n),
    ]
    source = assemble(groups, particles, motion(), night_of, W, H)
    # The particles carry their own animation-delay in a style attribute; the rod's sits in CSS.
    source = source.replace(f' style="animation-delay:{delay_css(0, True)}"', '')
    rod_up = Layer(W, H)
    for x, y, c in rod(rod_x, False):
        rod_up.set(x, y, c)
    standing = [back, frames[0], rest, front, dark, top]
    return source, [back, frames[0], rest, front, rod_up, top], [top_d], [glow, top_n], standing


def preview(layers, day_layers, night_layers, is_night, path):
    img = Image.new('RGB', (W, H), rgb(NIGHT_BG if is_night else DAY_BG))
    px = img.load()
    for layer in layers + (night_layers if is_night else day_layers):
        for (x, y), c in layer.px.items():
            px[x, y] = rgb(night_of(c) if is_night else c)
    img.save(path)


def main():
    source, layers, day_layers, night_layers, standing = build()
    os.makedirs(os.path.join(HERE, 'previews'), exist_ok=True)
    preview(layers, day_layers, night_layers, False, os.path.join(HERE, 'previews', 'day.png'))
    preview(layers, day_layers, night_layers, True, os.path.join(HERE, 'previews', 'night.png'))
    lamp_only = night_layers[1:]
    preview(standing, day_layers, lamp_only, False, os.path.join(HERE, 'previews', 'day-idle.png'))
    preview(standing, day_layers, lamp_only, True, os.path.join(HERE, 'previews', 'night-idle.png'))
    print(f'floor: {len(source)} characters')
    out = os.path.join(MOD, 'looks', 'factory-floor', 'scenes')
    print('wrote', write_svgs(out, {'floor': source}))


if __name__ == '__main__':
    main()
