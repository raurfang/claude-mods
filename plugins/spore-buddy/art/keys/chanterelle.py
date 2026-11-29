"""Chanterelle (Sonnet): key grids and the six moods.

Two layers, like the fly agaric. The funnel is drawn over the stem and runs down
into it with no rim of its own, so the stem carries two hidden rows above its
top, as wide as the funnel's foot and drawn in its colours: a funnel a pixel
higher than its stem shows one of them as a row more of funnel, never a hole and
never a dark collar. The rest keys
(CAP, STEM, SLEEP_CAP, SLEEP_STEM, LANTERN_STEM) were cut from the procedural
generator's frame 0 and are pixel for pixel what the pet looked like, except one
joint pixel under each arm, so the hands touch the stem through a fill pixel. The
others were drawn from them by hand. The false gills ('x', '1', '3') are the
funnel's own colours under their own characters. The lantern's light is drawn into
LANTERN_CAP as a lit right flank, one fixed key; lighting the ridges themselves made
evenly spaced pale bars that shimmered as the funnel bobbed.
"""

from . import capped
from .compose import Frame, part, shadow
from .faces import face

SPECIES = 'chanterelle'

LEGEND = {
    'O': '#2a1a2f',
    # funnel, highlight -> deep
    'w': '#ffe892', 'v': '#fdbf3e', '2': '#ee9526', '4': '#be601f', '5': '#7d371c',
    # false gills: the funnel's own colours under their own characters
    'x': '#ee9526', '1': '#be601f', '3': '#7d371c',
    # the right flank lit by the lantern (LANTERN_CAP only)
    'y': '#ffcf5c', 'z': '#f5a83c',
    # stem
    '6': '#fff4c8', '7': '#ffe39a', '8': '#f4c766', '9': '#cc8f3f', 'a': '#8a5530',
}

# ---------------------------------------------------------------- caps
CAP = part(6, 10, '''
...OOOOOOOOOOOOOOOOO
..Ovvvvvv2222vv44442OOOO
.Ovvv2222222224444442222O
Ovvvv22222222244444444222O
Owwwwww2wwww2244wvvvvvvOO
.OOOvvwwwv22wwww234vvvO
....Ovvvvv22222224444O
.....Ovxvx2122224444O
.....Ovvvvv122223434O
......Ovxvv12222344O
......O212234444555O
......O222244434535O
......O222244434535O
''')

# anticipation squash: 1 px wider each side, the funnel a row shorter
CAP_WIDE = part(5, 12, '''
...OOOOOOOOOOOOOOOOOOO
..Ovvvvvv22222vv444442OOOO
.Ovvv222222222244444442222O
Ovvvv2222222222444444444222O
Owwwwww2wwwww22444wvvvvvvOO
.OOOvvwwwv222wwwww234vvvO
....Ovvvvv2222222224444O
.....Ovxvx221222224444O
......Ovxvvv122222344O
......O21222344444555O
......O22222444344535O
......O22222444344535O
''')

# landing squash: 2 px wider each side, the funnel two rows shorter
CAP_LAND = part(4, 14, '''
...OOOOOOOOOOOOOOOOOOOOO
..Ovvvvvv222222vvv444442OOOO
.Ovvv22222222222244444442222O
Ovvvv222222222222444444444222O
Owwwwww2wwwww2222444wvvvvvvOO
.OOOvvwwwv222wwwwwww234vvvO
....Ovvvvv222222222224444O
.....Ovxvx22122222224444O
......Ovxvvv12222222344O
......O2222244444344535O
......O2222244444344535O
''')

# take-off stretch: 1 px narrower each side, the funnel a row longer
CAP_TALL = part(7, 8, '''
...OOOOOOOOOOOOOOO
..Ovvvvvv222vv4442OOOO
.Ovvv22222222444442222O
Ovvvv222222224444444222O
Owwwwww2www224wvvvvvvOO
.OOOvvwwwv2www234vvvO
....Ovvvvv222224444O
.....Ovxvx12224444O
.....Ovxvx12224444O
.....Ovvvv12223434O
......Ovxv1222344O
......O2123444555O
......O2224443535O
......O2224443535O
''')

# the nap's funnel: tilted, cut from the old asleep frame 0 (the top a pixel right)
SLEEP_CAP = part(6, 10, '''
....OOOOOOOOOOOOOOOOO
...Ovvvvvv2222vv44442OOOO
..Ovvv2222222224444442222O
.Ovvvv22222222244444444222O
.Owwwwww2wwww2244wvvvvvvOO
..OOOvvwwwv22wwww234vvvO
.....Ovvvvv22222224444O
......Ovxvx2122224444O
......Ovvvvv122223434O
.......Ovxvv12222344O
.......O212234444555O
......O222244434535O
......O222244434535O
''')

# holding the lantern: the rest funnel with its right flank, the side that faces
# the lantern, lit warm ('y' at the edge, 'z' inside it), following the funnel's
# taper. One fixed key, held for the whole loop: no ridge changes between frames.
LANTERN_CAP = part(6, 10, '''
...OOOOOOOOOOOOOOOOO
..Ovvvvvv2222vv44442OOOO
.Ovvv2222222224444442222O
Ovvvv22222222244444444222O
Owwwwww2wwww2244wvvvvvvOO
.OOOvvwwwv22wwww234vvvO
....Ovvvvv2222222444yO
.....Ovxvx21222244zyO
.....Ovvvvv1222234zyO
......Ovxvv122223zyO
......O2122344445zyO
......O2222444345zyO
......O22224443453yO
''')

# ---------------------------------------------------------------- stems
STEM = part(10, 21, '''
..O222244434535O
..O222244434535O
...O6777777889O
..O667777777899O
..O667777777899O
.OO667777777899OO
O7777777777889888O
O88O7777777889O99O
.OOO7777777889OOO
...O7777OO7889O
....OOOO..OOOO
''')

# breath in, and the rebound after a landing: one more belly row under the eyes
STEM_IN = part(10, 20, '''
..O222244434535O
..O222244434535O
...O6777777889O
..O667777777899O
..O667777777899O
..O667777777899O
.OO667777777899OO
O7777777777889888O
O88O7777777889O99O
.OOO7777777889OOO
...O7777OO7889O
....OOOO..OOOO
''')

# anticipation squash: a row less, 1 px wider each side, the hands down at the toes
STEM_SQUASH = part(9, 22, '''
..O22222444344535O
..O22222444344535O
...O677777777889O
..O66777777777899O
..O66777777777899O
.OO66777777777899OO
O777777777777889888O
O88O777777777889O99O
.OOO77777OO77889OOO
....OOOOO..OOOOO
''')

# landing squash: two rows less, 2 px wider each side
STEM_LAND = part(8, 23, '''
..O2222244444344535O
..O2222244444344535O
..O6677777777777899O
..O6677777777777899O
.OO6677777777777899OO
O77777777777777889888O
O88O77777777777889O99O
.OOO777777OO777889OOO
....OOOOOO..OOOOOO
''')

# take-off stretch: a row more, 1 px narrower each side
STEM_TALL = part(10, 20, '''
...O2224443535O
...O2224443535O
....O67777889O
...O6677777899O
...O6677777899O
...O6677777899O
..OO6677777899OO
.O77777777889888O
.O88O77777889O99O
..OOO77777889OOO
....O777OO789O
.....OOO..OOO
''')

# in the air: the arms up a pixel, on the belly
STEM_AIR = part(10, 21, '''
..O222244434535O
..O222244434535O
...O6777777889O
..O667777777899O
.OO667777777899OO
O7766777777789988O
O88O7777777889O99O
.OOO7777777889OOO
...O7777777889O
...O7777OO7889O
....OOOO..OOOO
''')

# the nap: arms resting low, cut from the old asleep frame 0, joint pixels added
SLEEP_STEM = part(10, 21, '''
...O22244434535O
..O222244434535O
...O6777777889O
..O667777777899O
..O667777777899O
..O667777777899O
.OOO7777777889OOO
O7777777777889888O
O88O7777777889O99O
.OOO7777OO7889OOO
....OOOO..OOOO
''')

SLEEP_STEM_IN = part(10, 20, '''
...O22244434535O
..O222244434535O
...O6777777889O
..O667777777899O
..O667777777899O
..O667777777899O
..O667777777899O
.OOO7777777889OOO
O7777777777889888O
O88O7777777889O99O
.OOO7777OO7889OOO
....OOOO..OOOO
''')

# breath out: the funnel sinks a row over the stem's neck; the face stays put, so
# the bubble keeps clear of the toes
SLEEP_STEM_OUT = part(10, 21, '''
...O22244434535O
..O222244434535O
..O222244434535O
..O667777777899O
..O667777777899O
..O667777777899O
.OOO7777777889OOO
O7777777777889888O
O88O7777777889O99O
.OOO7777OO7889OOO
....OOOO..OOOO
''')

# holding the lantern's stick: the right arm reaches up and out (cut, joints added)
LANTERN_STEM = part(10, 21, '''
..O22224443453yO
..O22224443453yO
...O6777777889O
..O667777777899O
..O667777777899OOO
.OO667777777899O78O
O7777777777889877O
O88O7777777889O8O
.OOO7777777889OO
...O7777OO7889O
....OOOO..OOOO
''')

# stem key -> (part, where the face's top-left goes, the cap that sits on it)
KEYS = {
    'rest': (STEM, (14, 24), CAP),
    'in': (STEM_IN, (14, 23), CAP),
    'squash': (STEM_SQUASH, (14, 25), CAP_WIDE),
    'land': (STEM_LAND, (14, 25), CAP_LAND),
    'tall': (STEM_TALL, (14, 23), CAP_TALL),
    'air': (STEM_AIR, (14, 24), CAP),
    'sleep': (SLEEP_STEM, (14, 24), SLEEP_CAP),
    'sleep-in': (SLEEP_STEM_IN, (14, 23), SLEEP_CAP),
    'sleep-out': (SLEEP_STEM_OUT, (14, 24), SLEEP_CAP),
    'lantern': (LANTERN_STEM, (14, 24), LANTERN_CAP),
}
CAP_DROP = {'rest': 0, 'in': -1, 'squash': 0, 'land': 0, 'tall': 0, 'air': 0,
            'sleep': 0, 'sleep-in': -1, 'sleep-out': 1, 'lantern': 0}
HAND = (27, 26)  # where the lantern stem's hand holds the stick, at rest
ZEDS_X = 32  # the z's start clear of the funnel's rim, which reaches x 31


def lean_rows(lean):
    """A sway from the feet as whole rows moved sideways: the legs stay put. The
    breaks fall where the outline runs straight down on both sides (under the
    belly's second row, and over the toes), so no step opens a hole."""
    if lean == 0:
        return None
    s = 1 if lean > 0 else -1
    if abs(lean) == 1:
        return lambda y: s if y <= 29 else 0
    return lambda y: 2 * s if y <= 24 else (s if y <= 29 else 0)


def glow_legend(level):
    """No palette swap: the chanterelle's glow is drawn into LANTERN_CAP."""
    return LEGEND


def frame(key='rest', dy=0, cap_dy=0, eyes='open', mouth='smile', look=0, lean=0, glow=0):
    """One frame: the stem key, the face on it, the funnel over both, the shadow."""
    F = Frame()
    stem, (fx_, fy), cap = KEYS[key]
    rows = lean_rows(lean)
    legend = glow_legend(glow)
    F.stamp(stem, legend, 0, dy, rows)
    # the face moves with the rows under its eyes and mouth, not the top eye row
    shift = rows(fy + dy + 2) if rows else 0
    face(F, fx_ + look + shift, fy + dy, eyes, mouth)
    cy = dy + CAP_DROP[key] + cap_dy
    cap_shift = rows(cap.y + cap.h - 1 + cy) if rows else 0
    F.stamp(cap, legend, cap_shift, cy)
    shadow(F, -dy)
    F.anchor = {'mouth': (fx_ + look + shift + 4, fy + dy + 4), 'top': cap.y + cy}
    return F


# ---------------------------------------------------------------- moods
# The same timings as the fly agaric (capped.py), so the family moves alike; the
# z's start clear of the funnel's rim.
RIG = capped.Rig(frame, HAND, zeds_top=10, zeds_x=ZEDS_X)

_CACHE = {}


def sheets():
    if not _CACHE:
        _CACHE.update(capped.sheets(RIG))
    return _CACHE


PALETTE = (list(LEGEND.values()) + list(glow_legend(1).values()) + list(glow_legend(2).values()))
