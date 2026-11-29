"""Button (any other model): key grids and the six moods.

The button is the fly agaric's rig with a smaller plain cap: the same stem, the
same face anchors, the same hand, the same timing. Its stems are the fly agaric's
stem grids, drawn here in the white stem ramp (the stem characters w e d c b mean
the same ramp step in both legends). Only the caps are its own. The rest caps
(CAP, SLEEP_CAP) were cut from the procedural generator's frame 0 and are pixel
for pixel what the pet looked like; the squash, landing and stretch caps were
drawn from them by hand. The two rim fibres ('f') stay on the same pixels in
every cap.
"""

from . import capped
from . import fly_agaric as fa
from . import compose
from .compose import Frame, part, shadow
from .faces import face

SPECIES = 'button'

LEGEND = {
    'O': '#2a1a2f',
    # cap, highlight -> deep
    '1': '#fbfaf7', '2': '#e7e3dd', '3': '#c7c1b9', '4': '#968f8a', '5': '#635d60',
    # rim fibres: the cap's shade colour, drawn into every cap at the same pixels
    'f': '#968f8a',
    # gills: pinkish; the lantern's glow lights these
    'h': '#bc978d', 'i': '#93726e', 'j': '#6b5155',
    # stem, the fly agaric's grids in the white ramp
    'w': '#ffffff', 'e': '#f1efeb', 'd': '#d9d4cd', 'c': '#a9a29e', 'b': '#716a6c',
}
GILLS = 'hij'

# ---------------------------------------------------------------- caps
CAP = part(8, 11, '''
......OOOOOOOOOO
.....O1111222333O
...OO111122223333OO
..O2111122222333344O
..O1111222223333444O
.O222222222333334445O
O22222222333333444455O
O322222f33f3344444555O
O44444444444555555555O
.Ojiih..........ihjiO
..OOOj..........iOOO
.....O..........O
''')

# anticipation squash: 1 px wider each side at the rim, the dome a row lower and
# a row flatter
CAP_WIDE = part(7, 13, '''
......OOOOOOOOOOOO
....OO111112222333OO
...O2111122222333344O
..O111112222233334445O
.O22222222223333344455O
.O22222222333333444455O
O3222222f33f33344444555O
O4444444444445555555555O
.Ojiih............ihjiO
..OOOj............iOOO
.....O............O
''')

# landing squash: 3 px wider each side, the dome two rows lower and flatter
CAP_LAND = part(5, 15, '''
.......OOOOOOOOOOOOOO
....OOO11111222223333OOO
..OO21111112222223333444OO
.O222222222222333333444455O
O22222222223333333344444555O
O322222222f33f3333344444555O
O44444444444444555555555555O
.Ojihih..............ihijiO
..OOOOj..............iOOOO
......O..............O
''')

# take-off stretch: 1 px narrower each side, the dome a row taller
CAP_TALL = part(9, 9, '''
......OOOOOOOO
....OO11122233OO
...O111122223333O
..O21111222233344O
.O1111222223333444O
.O2222222233333444O
O222222222333334445O
O222222233333344455O
O32222f33f334444555O
O444444444455555555O
.Ojiih........ihjiO
..OOOj........iOOO
.....O........O
''')

# the nap's cap: tilted, cut from the old asleep frame 0
SLEEP_CAP = part(9, 11, '''
......OOOOOOOOOO
.....O1111222333O
...OO111122223333OO
..O2111122222333344O
..O1111222223333444O
.O222222222333334445O
O22222222333333444455O
O322222f33f3344444555O
O44444444444555555555O
.Ojiih..........ihjiO
..OOj..........iOOOO
....O..........O
''')

# stem key -> (part, where the face's top-left goes, the cap that sits on it)
KEYS = {
    'rest': (fa.STEM, (14, 23), CAP),
    'in': (fa.STEM_IN, (14, 22), CAP),
    'squash': (fa.STEM_SQUASH, (14, 24), CAP_WIDE),
    'land': (fa.STEM_LAND, (14, 25), CAP_LAND),
    'tall': (fa.STEM_TALL, (14, 22), CAP_TALL),
    'air': (fa.STEM_AIR, (14, 23), CAP),
    'sleep': (fa.SLEEP_STEM, (14, 23), SLEEP_CAP),
    'sleep-in': (fa.SLEEP_STEM_IN, (14, 22), SLEEP_CAP),
    'sleep-out': (fa.SLEEP_STEM_OUT, (14, 24), SLEEP_CAP),
    'lantern': (fa.LANTERN_STEM, (14, 23), CAP),
}
# each cap without its last row (the closure under the gills), for frames where the
# cap sits a pixel lower than its stem
OPEN = {c: part(c.x, c.y, '\n'.join(c.rows[:-1])) for c in (CAP, CAP_WIDE, CAP_LAND, CAP_TALL, SLEEP_CAP)}
CAP_DROP = fa.CAP_DROP
HAND = fa.HAND
lean_rows = fa.lean_rows


def glow_legend(level):
    """The pinkish gills lit from inside: the family glow (compose.glow), two solid steps."""
    return compose.glow_legend(LEGEND, GILLS, level)


def frame(key='rest', dy=0, cap_dy=0, eyes='open', mouth='smile', look=0, lean=0, glow=0):
    """One frame: the stem key, the face on it, the cap over both, the shadow."""
    F = Frame()
    stem, (fx_, fy), cap = KEYS[key]
    rows = lean_rows(lean)
    legend = glow_legend(glow)
    F.stamp(stem, legend, 0, dy, rows)
    shift = rows(fy + dy) if rows else 0
    face(F, fx_ + look + shift, fy + dy, eyes, mouth)
    cap_shift = rows(cap.y + cap.h - 1 + dy) if rows else 0
    # A cap a pixel lower than its stem (lagging a rise, or nodding) leaves out the
    # outline row that closes it onto the stem: the stem's shoulder now sits there,
    # and the two outlines side by side would double up.
    F.stamp(OPEN[cap] if cap_dy > 0 else cap, legend, cap_shift, dy + CAP_DROP[key] + cap_dy)
    shadow(F, -dy)
    F.anchor = {'mouth': (fx_ + look + shift + 4, fy + dy + 4),
                'top': cap.y + dy + CAP_DROP[key] + cap_dy}
    return F


# ---------------------------------------------------------------- moods
# The same steps and holds as the fly agaric's (capped.py), so the capped species
# move alike.
RIG = capped.Rig(frame, HAND)

_CACHE = {}


def sheets():
    if not _CACHE:
        _CACHE.update(capped.sheets(RIG))
    return _CACHE


PALETTE = (list(LEGEND.values()) + list(glow_legend(1).values()) + list(glow_legend(2).values()))
