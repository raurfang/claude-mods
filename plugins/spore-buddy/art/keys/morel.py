"""Morel (Fable): key grids and the six moods.

Two layers, as the fly agaric. The cap is drawn over the stem; under its rim it
has a window ('.') where the stem shows, and the stem carries hidden rows above
it, so the cap can sit a pixel higher or lower than the stem without opening a
hole; all but the last hidden row take the colours of the cap's rim, so a cap a
frame behind a sinking stem reads a row deeper, not as a dark collar. CAP and STEM were cut from the procedural generator's frame 0 and are
pixel for pixel what the pet looked like, except two pixels: the hands join the
stem through a fill pixel (row 29), as in every other species, so they do not
float on a dark page;
LANTERN_STEM was cut from the old lantern frame and given arm joints; the others
were drawn from them by hand. The nap is the rest cap leaning 1 px as one block,
not the old sheared cap, so its honeycomb is the standing one.

The honeycomb is drawn into each cap key: ridges '1'-'5', pits 'p'-'s'. In
LANTERN_CAP the pits on the right flank, facing the lantern, are lit amber ('P'-'S'),
one fixed key; recolouring every pit turned the honeycomb to mush. The face sits
low on the short stem,
its mouth in the gap between the toes, and stays there in every key: a squash
takes rows out between the cap and the eyes.
"""

from . import capped
from .compose import Frame, part, shadow
from .faces import MOUTHS, face

SPECIES = 'morel'

LEGEND = {
    'O': '#2a1a2f',
    # ridges, highlight -> deep
    '1': '#f7dcab', '2': '#e6ba7d', '3': '#cc955b', '4': '#96643a', '5': '#5f3b2a',
    # pits, light -> deep
    'p': '#a06e46', 'q': '#7d4d31', 'r': '#5c3425', 's': '#3d2020',
    # pits lit by the lantern (LANTERN_CAP only), still darker than the ridges
    # round them, so the honeycomb holds
    'P': '#c87a3c', 'Q': '#b86a2c', 'R': '#b0602a', 'S': '#9a4e1e',
    # stem
    'w': '#fffaf0', 'e': '#f6e7c8', 'd': '#e3c9a0', 'c': '#b9926f', 'b': '#7d5a55',
}

# ---------------------------------------------------------------- caps
CAP = part(10, 9, '''
.......OOOO
......Op22rO
.....O1p22q3O
....Op11qq23rO
...Oppp2qq3rrsO
..O2pp12qq33rs4O
..Op112q22r334sO
.Oqqq2qq23rr3sssO
.Oqqq2qq33rr4sssO
O3222222333344455O
Oqq2qqr3rr3sss4ssO
Orq2qrr3rr3sss4ssO
Or333r33rr44s455sO
O44s44ss55ss55s55O
.OOss5ss55ss5ssOO
..O............O
''')

# anticipation squash: 1 px wider each side and blunter on top, the band of pits
# under the top cells one row shorter. Every cell is still where it was on CAP,
# a pixel wider where the squash spreads it
CAP_WIDE = part(9, 11, '''
.......OOOOOO
......Opp22rrO
.....O11p22q33O
....Opp11qq23rrO
...Opppp2qq3rrssO
..O2ppp12qq33rss4O
..Op1112q22r3344sO
.Oqqq22qq23rr3ssssO
O322222223333444455O
Oqq2qqqr3rr3ssss4ssO
Orq2qrrr3rr3ssss4ssO
Or333rr33rr44s4455sO
O44s444ss55ss555s55O
.OOss55ss55ss5sssOO
..O..............O
''')

# landing squash: 2 px wider each side, a row out of the top cells and one out of
# the band above the ridge, so the two rows of pits along the rim stay
CAP_LAND = part(8, 13, '''
........OOOOOO
......OOpp22rrOO
.....O11pp22qq34O
....Opp111qq233rrO
...O22pp122qq33rs4O
..Opp112qq22r3334ssO
..Oqqq2qqq23rrr3sssO
.O222222223333344455O
.Oq22qqr33rr3ssss4ssO
Orq22qrr33rr3ssss4sssO
Or3333r333rr444s4555sO
O44ss44sss55sss55s555O
.OOsss5sss55sss5sssOO
..O................O
''')

# take-off stretch: 1 px narrower each side below the top, one row taller
CAP_TALL = part(11, 7, '''
......OOOO
.....Op22rO
....O1p22q3O
...Op11qq23rO
...Opp2qq3rsO
..Oppp2qq3rrsO
..O2p12qq33s4O
.Op112q22r334sO
.Oqq2qq23rrsssO
.Oqq2qq33rrsssO
O32222233334455O
Oqq2qr3rr3ss4ssO
Orq2rr3rr3ss4ssO
Or33r33rr44455sO
O44s4ss55ss5s55O
.OOs5ss55ssssOO
..O..........O
''')

# holding the lantern: the rest cap with the pits on its right flank, the side
# that faces the lantern, lit amber ('Q'-'S'). One fixed key, held for the whole
# loop, so no pit changes colour between frames.
LANTERN_CAP = part(10, 9, '''
.......OOOO
......Op22rO
.....O1p22q3O
....Op11qq23rO
...Oppp2qq3rrsO
..O2pp12qq33RS4O
..Op112q22r334SO
.Oqqq2qq23rr3SSSO
.Oqqq2qq33rr4SSSO
O3222222333344455O
Oqq2qqr3rr3sSS4SSO
Orq2qrr3rr3sSS4SSO
Or333r33rr44S455SO
O44s44ss55ss55S55O
.OOss5ss55ss5ssOO
..O............O
''')

# ---------------------------------------------------------------- stems
STEM = part(10, 22, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OeedddddddcbbO
..OwweeeeeeedccO
...OeeeeeeeddcO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeOOeddcOccO
.OO.OOOO..OOOO.OO
''')

# breath in, and the rebound after a landing: one more lit row under the cap.
# The face stays put; the cap rises
STEM_IN = part(10, 21, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OeedddddddcbbO
..OeedddddddcbbO
..OwweeeeeeedccO
...OeeeeeeeddcO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeOOeddcOccO
.OO.OOOO..OOOO.OO
''')

# breath out: one row less, the cap lower
STEM_OUT = part(10, 23, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OwweeeeeeedccO
...OeeeeeeeddcO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeOOeddcOccO
.OO.OOOO..OOOO.OO
''')

# anticipation squash: one row less, 1 px wider each side, toes spread
STEM_SQUASH = part(9, 23, '''
..Oss55ss55ss5sssO
..Oss55ss55ss5sssO
..OddcccccccccbbbO
..OwweeeeeeeeedccO
...OeeeeeeeeeddcO
.OOOeeeeeeeeeddcOOO
OeeeeeeeeeeeeddcdddO
OddOeeeeeOOeeddcOccO
.OO.OOOOO..OOOOO.OO
''')

# landing squash: two rows less, 2 px wider each side
STEM_LAND = part(8, 24, '''
..Osss5sss55sss5sssO
..Osss5sss55sss5sssO
..OddcccccccccccbbbO
...OeeeeeeeeeeeddcO
.OOOeeeeeeeeeeeddcOOO
OeeeeeeeeeeeeeeddcdddO
OddOeeeeeeOOeeeddcOccO
.OO.OOOOOO..OOOOOO.OO
''')

# take-off stretch: one row more, the flare under the cap drawn in straight
STEM_TALL = part(10, 20, '''
...Os5ss55ssssO
...Os5ss55ssssO
...OddcccccbbbO
...OeedddddcbbO
...OeedddddcbbO
...OwweeeeedccO
...OeeeeeeeddcO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeOOeddcOccO
.OO.OOOO..OOOO.OO
''')

# in the air: the arms up a pixel
STEM_AIR = part(10, 22, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OeedddddddcbbO
..OwweeeeeeedccO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeeeeddcOccO
.OOOeeeeOOeddcOOO
....OOOO..OOOO
''')

# the nap's stem. The old asleep frame hung the arms a row lower, with their
# bottom outline off the frame; here they rest where they do standing, joined to
# the stem through a fill pixel so they do not float on a dark page
SLEEP_STEM = part(10, 22, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OeedddddddcbbO
..OwweeeeeeedccO
...OeeeeeeeddcO
.OOOeeeeeeeddcOOO
OeeeeeeeeeeddcdddO
OddOeeeeOOeddcOccO
.OO.OOOO..OOOO.OO
''')

# holding the lantern's stick: the right arm reaches up and out, cut from the old
# lantern frame 0, with both arms joined to the stem through a fill pixel
LANTERN_STEM = part(10, 22, '''
..Oss5ss55ss5ssO
..Oss5ss55ss5ssO
..OddcccccccbbbO
..OeedddddddcbbO
..OwweeeeeeedccO
...OeeeeeeeddcO.OO
.OOOeeeeeeeddcOOedO
OeeeeeeeeeeddcdeeO
OddOeeeeOOeddcOdO
.OO.OOOO..OOOO.O
''')

# stem key -> (part, where the face's top-left goes, the cap that sits on it)
KEYS = {
    'rest': (STEM, (14, 26), CAP),
    'in': (STEM_IN, (14, 26), CAP),
    'out': (STEM_OUT, (14, 26), CAP),
    'squash': (STEM_SQUASH, (14, 26), CAP_WIDE),
    'land': (STEM_LAND, (14, 26), CAP_LAND),
    'tall': (STEM_TALL, (14, 26), CAP_TALL),
    'air': (STEM_AIR, (14, 26), CAP),
    'sleep': (SLEEP_STEM, (14, 26), CAP),
    'lantern': (LANTERN_STEM, (14, 26), LANTERN_CAP),
}
CAP_DROP = {k: 0 for k in KEYS}
CAP_DROP.update({'in': -1, 'out': 1})
HAND = (27, 28)  # where the lantern stem's hand holds the stick, at rest


def lean_rows(lean, rim):
    """A sway as whole rows moved sideways. The face sits on the bottom of the
    stem with the feet, so it stays; the cap leans as one block, down to its
    rim row `rim`, and the neck under it steps back to the stem in a 45-degree
    diagonal."""
    if lean == 0:
        return None
    s = 1 if lean > 0 else -1
    if abs(lean) == 1:
        return lambda y: s if y <= rim else 0
    return lambda y: 2 * s if y <= rim else (s if y == rim + 1 else 0)


def glow_legend(level):
    """No palette swap: the morel's glow is drawn into LANTERN_CAP."""
    return LEGEND


def frame(key='rest', dy=0, cap_dy=0, eyes='open', mouth='smile', look=0, lean=0, glow=0):
    """One frame: the stem key, the face on it, the cap over both, the shadow."""
    F = Frame()
    stem, (fx_, fy), cap = KEYS[key]
    cy = dy + CAP_DROP[key] + cap_dy
    rows = lean_rows(lean, cap.y + cap.h - 1 + cy)
    legend = glow_legend(glow)
    F.stamp(stem, legend, 0, dy, rows)
    shift = rows(fy + dy) if rows else 0
    # the open mouth is a row taller at the bottom; on the morel's low face that
    # row would land on the outline between the toes, so it sits a row higher
    mdy = -1 if mouth == 'open' else 0
    face(F, fx_ + look + shift, fy + dy, eyes, mouth, mouth_dy=mdy)
    # the mouth's bottom row lies in the gap between the toes: close the outline
    # under it, as the procedural outline did around the face
    for i, ch in enumerate(MOUTHS[mouth].strip('\n').split('\n')[-1]):
        if ch != '.':
            F.put(fx_ + look + shift + i, fy + dy + 5 + mdy, LEGEND['O'], only_empty=True)
    F.stamp(cap, legend, rows(cap.y + cy) if rows else 0, cy)
    shadow(F, -dy)
    F.anchor = {'mouth': (fx_ + look + shift + 4, fy + dy + 4), 'top': cap.y + cy}
    return F


# ---------------------------------------------------------------- moods
# The shared moods (capped.py) with the morel's deltas: the breath uses its own
# in/out stems; the nap tilts the cap 1 px as one block (a lean) instead of a
# drawn tilted cap; nodding off it leans 1 px, not 2, since at a 2 px lean the
# neck step would land on the eyes' row; the bubble grows upward from the low
# mouth, between the eyes, so it does not run off the bottom of the frame.
RIG = capped.Rig(frame, HAND, sleep_keys=('sleep', 'in', 'out'), sleep_lean=1, nod_lean=-1, bubble='up')

_CACHE = {}


def sheets():
    if not _CACHE:
        _CACHE.update(capped.sheets(RIG))
    return _CACHE


PALETTE = (list(LEGEND.values()) + list(glow_legend(1).values()) + list(glow_legend(2).values()))
