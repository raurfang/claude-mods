"""Effects every species can use, drawn as small solid grids on fixed steps.

Nothing here is translucent. The lantern's light is a few solid glint pixels and a
two-colour pool on the ground, laid only on empty pixels, never on a character.
"""

from .compose import CX, GROUND, Frame, part

LEGEND = {
    'Z': '#9a8cff',  # the z's
    'B': '#8fd0f8',  # sleep bubble rim: light, so it reads as a soap bubble, not a drop
    'b': '#e6f6ff',  # its sheen, opposite the catch light
    'W': '#ffffff',
    'D': '#b6a48e',  # puff rim
    'A': '#fffef9',  # puff fill
    's': '#f5b335',  # a spore
    'g': '#ffc23d',  # a glowing spore
    'M': '#9a7766',  # lantern metal, lit
    'N': '#5e3e45',  # lantern metal
    'K': '#3a2433',  # the lantern's cord
    'L': '#ffe48a',  # lantern glass, lit
    'l': '#d9a24e',  # lantern glass, turned low
    'F': '#fffbe0',  # flame, hottest
    'f': '#ffc54d',  # flame
    'r': '#ff8a3d',  # flame, coolest
    'T': '#6b4330',  # the stick
    'H': '#ffd65c',  # glints and pool of light
    'h': '#c9a04a',  # pool of light, outer
    'E': '#ff5f8a',  # a heart: the cheek pink, solid
    'e': '#ffb3c6',  # its catch light, top left
    'R': '#c9386a',  # its shadow, bottom right, leaning plum
    'O': '#2a1a2f',
}

ZEDS = {
    3: part(0, 0, '''
ZZZ
.Z.
ZZZ
'''),
    4: part(0, 0, '''
ZZZZ
..Z.
.Z..
ZZZZ
'''),
    5: part(0, 0, '''
ZZZZZ
...Z.
..Z..
.Z...
ZZZZZ
'''),
}


def zeds(F, f, n, top, x0=CX + 10):
    """Two z's rising up and to the right, half a loop apart. Each holds a step for
    4 frames and is gone for the last step instead of fading."""
    steps = n // 4
    for k in range(2):
        step = (f // 4 + k * steps // 2) % steps
        if step == steps - 1:
            continue
        ph = step / steps
        size = 3 if ph < 0.33 else (4 if ph < 0.66 else 5)
        F.stamp(ZEDS[size], LEGEND, x0 + round(ph * 12), top - 2 - round(ph * 7))


# Hollow, so the face shows through: a catch light top left and a sheen bottom
# right are what make a ring read as a bubble rather than a tear.
BUBBLES = [
    part(0, 0, 'B'),
    part(0, 0, '''
.B.
BWB
.B.
'''),
    part(0, 0, '''
.BB.
BW.B
B.bB
.BB.
'''),
]


def bubble(F, size, mouth, grow='down'):
    """The sleep bubble at one of its sizes. 'down' grows it down and right from the
    mouth, clear of the eye; 'up' grows it upward from the mouth, between the eyes,
    for a face that sits low on the body."""
    if size is None:
        return
    g = BUBBLES[size]
    mx, my = mouth
    if grow == 'up':
        F.stamp(g, LEGEND, mx + 1 - (g.w + 1) // 2, my - g.h)
    else:
        F.stamp(g, LEGEND, mx + 1, my - 1)


# The puff from the pore after a landing or a tool call, one drawing per step: rim D,
# fill A. Each is centred on the pore with its bottom row `lift` pixels above the
# pore's top edge. The path rises only 5 px, so from any pore the pet has when it
# puffs the cloud keeps its top outline inside the frame (row 0 stays empty).
PUFFS = [
    (1, part(0, 0, '''
.DD.
DAAD
.DD.
''')),
    (2, part(0, 0, '''
.DDD.
DAAAD
DAAAD
.DDD.
''')),
    (3, part(0, 0, '''
...DDD..
.DDAAAD.
DAAAAAAD
DAAAAAD.
.DDDDD..
''')),
    (4, part(0, 0, '''
....DDD...
..DDAAAD..
.DAAAAAADD
DAAAAAAAAD
.DAAAAAADD
..DDDDDD..
''')),
    (5, part(0, 0, '''
..DD.
.DAAD
DAAD.
.DD..
''')),
]


def puff_box(step, pore):
    """The rectangle (x0, y0, x1, y1) puff drawing `step` covers, or None."""
    if step is None or not 0 <= step < len(PUFFS):
        return None
    lift, g = PUFFS[step]
    px, py = pore
    x0, y0 = px - g.w // 2, py - lift - g.h
    return x0, y0, x0 + g.w - 1, y0 + g.h - 1


def puff(F, step, pore):
    """Puff drawing `step` (0-4) over the pore at (x, y): x is the centre line. The
    caller passes the pore the puff left from, so it floats up from where it was
    released instead of riding along with the pet; it is laid behind the pet, so a
    pet that hops on through its own puff covers it."""
    box = puff_box(step, pore)
    if box is None:
        return
    for x, y, ch in PUFFS[step][1].pixels():
        F.put(box[0] + x, box[1] + y, LEGEND[ch], only_empty=True)


def spores(F, f, n, top, count, glowing, spread=18, x0=CX, avoid=None):
    """Spores rising off the cap on fixed tracks. `top` is the cap's top row the
    spores leave from, the same for every frame of a loop: a released spore floats
    on its own, it does not hop with the cap. Each track starts 2 px clear above
    that row, steps up every 2 frames, stays inside the frame (row 1, or row 2 for
    a 2 px glowing spore) and is gone for the last quarter of its cycle. A glowing
    spore is 2 px of gold; a spore behind the body, or inside `avoid` (a rectangle
    (x0, y0, x1, y1), such as a puff with a pixel of margin), is not drawn."""
    steps = n // 2
    shown = steps * 3 // 4
    start = top - 2
    end = 2 if glowing else 1
    for i in range(count):
        phase = (f // 2 + i * 7) % steps
        if phase >= shown or start < end:
            continue
        y = start - (phase * (start - end)) // max(1, shown - 1)
        x = x0 + ((i * 11) % spread) - spread // 2 + (phase // 3) % 2 + phase // 5
        if avoid and avoid[0] - 1 <= x <= avoid[2] + 1 and avoid[1] - 2 <= y <= avoid[3] + 1:
            continue
        if glowing:
            F.put(x, y, LEGEND['g'], only_empty=True)
            F.put(x, y - 1, LEGEND['g'], only_empty=True)
        else:
            F.put(x, y, LEGEND['s'], only_empty=True)


LANTERN = part(0, 0, '''
.MMM.
MLLLN
MLFLN
MLfLN
MLLLN
.NNN.
''')


# A few deliberate glints around the lantern instead of a soft halo: a 2 px ray
# each side at the flame's height and four single pixels off the corners, light
# gold fading to the darker gold, relative to the lantern's top-left corner.
GLINTS = [(-3, 2, 'H'), (-4, 2, 'h'), (7, 2, 'H'), (8, 2, 'h'),
          (-2, -1, 'h'), (6, -1, 'h'), (-2, 6, 'h'), (6, 6, 'h')]


def glints(F, ox, oy, rays_only=False):
    """The lantern's light as solid glint pixels on empty pixels only, so it never
    covers the pet; `rays_only` keeps just the side rays, for the lantern turned low."""
    for dx, dy, c in (GLINTS[:4] if rays_only else GLINTS):
        F.put(ox + dx, oy + dy, LEGEND[c], only_empty=True)


def pool(F, cx, half):
    """A pool of light on the ground: a solid centre and darker ends."""
    for x in range(cx - half, cx + half + 1):
        F.put(x, GROUND, LEGEND['H'] if abs(x - cx) < half - 1 else LEGEND['h'], only_empty=True)


def lantern_body(F, ox, oy, glass, flame_top, flame_base, metal=None):
    """The 5x6 lantern with its top-left corner at (ox, oy), outlined where empty;
    `metal` paints its whole frame one colour."""
    legend = dict(LEGEND, L=glass, F=flame_top, f=flame_base)
    if metal:
        legend.update(M=metal, N=metal)
    F.stamp(LANTERN, legend, ox, oy)
    for x, y, _ch in list(LANTERN.pixels()):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            F.put(ox + x + dx, oy + y + dy, LEGEND['O'], only_empty=True)


FLICKER = [0, 1, 0, 2, 1, 0, 1, 2]
FLAME = ['F', 'f', 'r']


def lantern(F, hand, f, swing):
    """A stick over the shoulder with a lantern hanging from its tip, at one of three
    fixed swing positions (-1, 0, 1)."""
    hx, hy = hand
    for i in range(1, 8):
        F.put(hx + i, hy - i, LEGEND['T'])
    tx, ty = hx + 7, hy - 7
    F.put(tx + 1, ty, LEGEND['T'])  # the hook
    F.put(tx + 1 + (swing > 0), ty + 1, LEGEND['K'])  # the cord
    ox, oy = tx - 1 + swing, ty + 2
    flick = FLICKER[f % 8]
    glints(F, ox, oy)
    pool(F, ox + 2, 4)
    lantern_body(F, ox, oy, LEGEND['L'], LEGEND[FLAME[flick]], LEGEND['r' if flick == 2 else 'f'])


def resting_lantern(F, bright):
    """After a lantern turn the pet naps beside its lantern, turned low; `bright` is
    the one slow breath of light per loop. Its flame stays lit (two warm pixels) and
    its frame is the lit metal all round, so it reads on the dark page too."""
    ox, oy = CX + 16, GROUND - LANTERN.h
    if bright:
        glints(F, ox, oy, rays_only=True)
    pool(F, ox + 2, 3)
    lantern_body(F, ox, oy, LEGEND['l'], LEGEND['f'] if bright else LEGEND['r'], LEGEND['r'],
                 metal=LEGEND['M'])


# The hearts a pet gets (the Pet button): an outlined heart and a smaller one,
# plum outline like the bodies so they read on a light and a dark page.
HEART = part(0, 0, '''
.OO.OO.
OeEOEEO
OEEEERO
.OEERO.
..ORO..
...O...
''')
HEART_SMALL = part(0, 0, '''
.O.O.
OEOEO
OEERO
.ORO.
..O..
''')

# (part, first frame, last frame, x, y at the first frame, sway): each heart rises
# one pixel every 2 frames from beside the cap, sways a pixel every 3, and is gone
# after its last frame instead of fading. They stay right of the body (x 33-47),
# where the z's and the lantern live, below the top row and a pixel apart.
HEARTS = (
    (HEART, 0, 11, 33, 15, 1),
    (HEART_SMALL, 3, 13, 42, 12, 1),
    (HEART_SMALL, 7, 14, 35, 6, 1),
)
HEART_FRAMES = 16
HEART_FPS = 12


def hearts():
    """The hearts on a pet, alone, played once in their own Svg over the pet:
    frames 0-14 hold the hearts, frame 15 is empty, so the animation stops on it."""
    out = []
    for f in range(HEART_FRAMES):
        F = Frame()
        for p, first, last, x, y, sway in HEARTS:
            if first <= f <= last:
                t = f - first
                F.stamp(p, LEGEND, x + sway * ((t // 3) % 2), y - t // 2)
        out.append(F)
    return out, HEART_FPS


COLOURS = list(LEGEND.values())
