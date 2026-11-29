"""Fly agaric (Opus): key grids and the six moods.

Two layers. The cap is drawn over the stem; under the rim it has a window ('.')
where the stem shows between the gills, and the stem carries hidden rows above it,
so the cap can sit a pixel higher or lower than the stem without opening a hole.
The top two hidden rows are gill stripes: a cap a frame behind a sinking stem
shows one more row of gills there, not a dark collar of the stem's shadow.
The rest keys (FLY_CAP, FLY_STEM, SLEEP_*, LANTERN_STEM) were cut from the
procedural generator's frame 0 and are pixel for pixel what the pet looked like;
the others were drawn from them by hand.
"""

from . import capped
from . import compose
from .compose import CX, Frame, part, shadow
from .faces import face

SPECIES = 'fly-agaric'

LEGEND = {
    'O': '#2a1a2f',
    # cap, highlight -> deep
    '1': '#ffa27e', '2': '#f65c46', '3': '#d6323c', '4': '#9c2243', '5': '#62183f',
    # spots
    's': '#fffdf5', 't': '#f3e3cc', 'u': '#cdb59d',
    # gills: the lantern's glow lights these
    'h': '#f1d9b6', 'i': '#d9b88f', 'j': '#a98466',
    # stem
    'w': '#fffaf0', 'e': '#f6e7c8', 'd': '#e3c9a0', 'c': '#b9926f', 'b': '#7d5a55',
}
GILLS = 'hij'

# ---------------------------------------------------------------- caps
CAP = part(6, 9, '''
........OOOOOOOOOO
......OO11122tt233OO
....OO1111122su23333OO
...O111111122222333344O
..O21tst122222233333444O
.O211tsu22222233333tt445O
.O222tuu2222t333333tu445O
O22222222222su33334444455O
O2t22222223333333t4444555O
Otu22222333333334u44445tuO
O444444444444455555555555O
.Ojhihih..........ihihiiO
..OOijij..........ijijOO
....OOOO..........OOOO
''')

# anticipation squash: 1 px wider each side, the dome 1 row lower
CAP_WIDE = part(5, 11, '''
........OOOOOOOOOOOO
.....OOO111122tt2333OOO
...OO111111222su2333333OO
..O1111111122222233333444O
.O221tst112222222333334444O
.O211tsu2222222333333tt445O
O2222tuu22222t3333333tu4455O
O2t2222222222su3333t4444555O
Otu2222223333333334u44445tuO
O44444444444444555555555555O
.Ojhihih............ihihiiO
..OOijij............ijijOO
....OOOO............OOOO
''')

# landing squash: 3 px wider each side, the dome 2 rows lower
CAP_LAND = part(3, 13, '''
.........OOOOOOOOOOOOOO
......OOO1111122tt23333OOO
....OO1111111222su23333333OO
..OO21tst1112222222333334444OO
.O2211tsu222222223333333tt4455O
O22222tuu22222t333333333tu44455O
O2t22222222222su33333t444445555O
Otu222222333333333333u4444455tuO
O444444444444444555555555555555O
.Ojhihihi..............hihihiiO
..OOijiji..............jijijOO
....OOOOO..............OOOOO
''')

# take-off stretch: 1 px narrower each side, the dome 1 row taller
CAP_TALL = part(7, 7, '''
........OOOOOOOO
......OO1112tt23OO
....OO111112su2333OO
...O1111112222233344O
..O2tst12222233334444O
.O21tsu2222233333tt445O
.O22tuu2222t33333tu445O
.O222222222su333444455O
O2222222223333334444555O
O2t2222222333333t444555O
Otu2222333333334u4445tuO
O4444444444455555555555O
.Ojhihih........ihihiiO
..OOijij........ijijOO
....OOOO........OOOO
''')

# the nap's cap: tilted, cut from the old asleep frame 0
SLEEP_CAP = part(7, 9, '''
........OOOOOOOOOO
......OO11122tt233OO
....OO1111122su23333OO
...O111111122222333344O
..O21tst122222233333444O
.O211tsu22222233333tt445O
.O222tuu2222t333333tu445O
O22222222222su33334444455O
O2t22222223333333t4444555O
Otu22222333333334u44445tuO
O444444444444455555555555O
.Ojhihih..........ihihiiO
..Oijij..........ijijOOO
...OOOO..........OOOO
''')

# ---------------------------------------------------------------- stems
STEM = part(10, 18, '''
...OihihihihihO
...OihihihihihO
...OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccO
.OOwweeeeeeedccOO
OeewweeeeeeddccddO
OddOeeeeeeeddcOccO
.OOOeeeeeeeddcOOO
...OeeeeeeeddcO
...OeeeeOOeddcO
....OOOO..OOOO
''')

# breath in, and the rebound after a landing: one more body row above the arms
STEM_IN = part(10, 17, '''
...OihihihihihO
...OihihihihihO
...OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccO
..OwweeeeeeedccO
.OOwweeeeeeedccOO
OeewweeeeeeddccddO
OddOeeeeeeeddcOccO
.OOOeeeeeeeddcOOO
...OeeeeeeeddcO
...OeeeeOOeddcO
....OOOO..OOOO
''')

# anticipation squash: one body row less, 1 px wider each side, toes spread
STEM_SQUASH = part(9, 19, '''
...OhihihihihihiO
...OhihihihihihiO
...OdcccccccbbbbO
...OdcccccccbbbbO
...OeddddddddccbO
..OwweeeeeeeeddccO
.OOwweeeeeeeeedccOO
OeewweeeeeeeeddccddO
OddOeeeeeeeeeddcOccO
.OOOeeeeeeeeeddcOOO
...OeeeeeeeeeddcO
...OeeeeeOOeeddcO
....OOOOO..OOOOO
''')

# landing squash: two body rows less, 2 px wider each side
STEM_LAND = part(8, 20, '''
...OihihihihihihihO
...OihihihihihihihO
...OdcccccccccbbbbO
...OdcccccccccbbbbO
...OedddddddddccbbO
..OwweeeeeeeeeeddccO
.OOwweeeeeeeeeeedccOO
OeewweeeeeeeeeeddccddO
OddOeeeeeeeeeeeddcOccO
.OOOeeeeeeeeeeeddcOOO
...OeeeeeeOOeeeddcO
....OOOOOO..OOOOOO
''')

# take-off stretch: one body row more, 1 px narrower each side
STEM_TALL = part(11, 17, '''
...OhihihihiO
...OhihihihiO
...OdccccbbbO
...OdccccbbbO
...OeddddccbO
..OwweeeeddccO
..OwweeeeedccO
..OwweeeeedccO
.OOwweeeeedccOO
OeewweeeeddccddO
OddOeeeeeddcOccO
.OOOeeeeeddcOOO
...OeeeeeddcO
...OeeeOOddcO
....OOO..OOO
''')

# in the air: the rest stem with the arms up a pixel
STEM_AIR = part(10, 18, '''
...OihihihihihO
...OihihihihihO
...OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
.OOwweeeeeeedccOO
OeewweeeeeeedccddO
OddwweeeeeeddccccO
.OOeeeeeeeeddccOO
...OeeeeeeeddcO
...OeeeeeeeddcO
...OeeeeOOeddcO
....OOOO..OOOO
''')

# the nap: arms resting low, cut from the old asleep frame 0. The hands touch the
# stem through a fill pixel (row 27), so they do not float on a dark page.
SLEEP_STEM = part(10, 18, '''
....OhihihihihiO
....OhihihihihiO
....OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccO
..OwweeeeeeedccO
.OOwweeeeeeddccOO
OeeeeeeeeeeddccddO
OddOeeeeeeeddcOccO
.OOOeeeeeeeddcOOO
...OeeeeOOeddcO
....OOOO..OOOO
''')

SLEEP_STEM_IN = part(10, 17, '''
....OhihihihihiO
....OhihihihihiO
....OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccO
..OwweeeeeeedccO
..OwweeeeeeedccO
.OOwweeeeeeddccOO
OeeeeeeeeeeddccddO
OddOeeeeeeeddcOccO
.OOOeeeeeeeddcOOO
...OeeeeOOeddcO
....OOOO..OOOO
''')

SLEEP_STEM_OUT = part(10, 19, '''
....OhihihihihiO
....OhihihihihiO
....OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccO
.OOwweeeeeeddccOO
OeeeeeeeeeeddccddO
OddOeeeeeeeddcOccO
.OOOeeeeeeeddcOOO
...OeeeeOOeddcO
....OOOO..OOOO
''')

# holding the lantern's stick: the right arm reaches up and out
LANTERN_STEM = part(10, 18, '''
...OihihihihihO
...OihihihihihO
...OdccccccbbbO
...OdccccccbbbO
...OeddddddccbO
..OwweeeeeeddccO
..OwweeeeeeedccOOO
.OOwweeeeeeedccOedO
OeewweeeeeeddcceeO
OddOeeeeeeeddcOdO
.OOOeeeeeeeddcOO
...OeeeeeeeddcO
...OeeeeOOeddcO
....OOOO..OOOO
''')

# stem key -> (part, where the face's top-left goes, the cap that sits on it)
KEYS = {
    'rest': (STEM, (14, 23), CAP),
    'in': (STEM_IN, (14, 22), CAP),
    'squash': (STEM_SQUASH, (14, 24), CAP_WIDE),
    'land': (STEM_LAND, (14, 25), CAP_LAND),
    'tall': (STEM_TALL, (14, 22), CAP_TALL),
    'air': (STEM_AIR, (14, 23), CAP),
    'sleep': (SLEEP_STEM, (14, 23), SLEEP_CAP),
    'sleep-in': (SLEEP_STEM_IN, (14, 22), SLEEP_CAP),
    'sleep-out': (SLEEP_STEM_OUT, (14, 24), SLEEP_CAP),
    'lantern': (LANTERN_STEM, (14, 23), CAP),
}
CAP_DROP = {'rest': 0, 'in': -1, 'squash': 0, 'land': 0, 'tall': 0, 'air': 0,
            'sleep': 0, 'sleep-in': -1, 'sleep-out': 1, 'lantern': 0}
HAND = (27, 25)  # where the lantern stem's hand holds the stick, at rest


def lean_rows(lean):
    """A sway from the feet as whole rows moved sideways: the legs stay put."""
    if lean == 0:
        return None
    s = 1 if lean > 0 else -1
    if abs(lean) == 1:
        return lambda y: s if y <= 28 else 0
    return lambda y: 2 * s if y <= 24 else (s if y <= 28 else 0)


def glow_legend(level):
    """The gills lit from inside: the family glow (compose.glow), two solid steps."""
    return compose.glow_legend(LEGEND, GILLS, level)


def frame(key='rest', dy=0, cap_dy=0, eyes='open', mouth='smile', look=0, lean=0, glow=0):
    """One frame: the stem key, the face on it, the cap over both, the shadow."""
    F = Frame()
    stem, (fx, fy), cap = KEYS[key]
    rows = lean_rows(lean)
    legend = glow_legend(glow)
    F.stamp(stem, legend, 0, dy, rows)
    shift = rows(fy + dy) if rows else 0
    face(F, fx + look + shift, fy + dy, eyes, mouth)
    cap_shift = rows(cap.y + cap.h - 1 + dy) if rows else 0
    F.stamp(cap, legend, cap_shift, dy + CAP_DROP[key] + cap_dy)
    shadow(F, -dy)
    F.anchor = {'mouth': (fx + look + shift + 4, fy + dy + 4), 'top': cap.y + dy + CAP_DROP[key] + cap_dy}
    return F


# ---------------------------------------------------------------- moods
# the z's start a pixel further right than the default, off the cap's shoulder
RIG = capped.Rig(frame, HAND, zeds_x=CX + 11)

_CACHE = {}


def sheets():
    if not _CACHE:
        _CACHE.update(capped.sheets(RIG))
    return _CACHE


PALETTE = (list(LEGEND.values()) + list(glow_legend(1).values()) + list(glow_legend(2).values()))
