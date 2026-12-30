"""What petting earns: a bow, rubber boots, a crown. The pet wears all it has earned.

Each piece is laid over the drawn body, so a pet without one keeps every pixel of its
frames. A piece on the cap follows the cap (its squash, its lag, its tilt) and moves as a
whole when the pet leans; the boots follow the toes.
"""

from contextlib import contextmanager

from . import canvas as c
from .canvas import CX, FOOT, OUTLINE

STAGES = 3  # 1: the bow; 2: and the boots; 3: and the crown

BLUE = {'O': OUTLINE, 'a': '#c4e6ff', 'b': '#7fbdf2', 'c': '#4a8cd8', 'd': '#3263ab'}
GOLD = {'O': OUTLINE, 'a': '#fff6b8', 'b': '#ffd84f', 'c': '#efa92e', 'd': '#b8701f',
        'r': '#ff5f8a', 'q': '#ffc0d2', 'p': '#4a8cd8'}
BOW = ['.OOO.....OOO.',
       'OaabO...ObbcO',
       'OabbbOOObbccO',
       'OabbdObOdbccO',
       'OabbdOcOdbcdO',
       'ObbbbOOObccdO',
       'ObbcO...OccdO',
       '.OOO.....OOO.']
CROWN = ['.......O.......',
         '.O....OqO....O.',
         'OqO...OrO...OqO',
         'OaaO.OabbO.ObcO',
         'OaabOabbbcObbcO',
         'OaabbabbbbbbbcO',
         'OabpbbbrbbbpccO',
         'OabbbbbbbccccdO',
         '.OOOOOOOOOOOOO.']

_stage = 0


@contextmanager
def wearing(stage):
    """Draw every pet inside the block with the pieces of the first `stage` rewards."""
    global _stage
    _stage = stage
    try:
        yield
    finally:
        _stage = 0


def on_cap(sp, cap, lean):
    """The bow and the crown on a cap: (top row, half width, height, sideways shift of its
    top). `sp.BOW_AT` is the bow's middle in parts of the half width and height; `sp.CROWN_AT`
    is the crown's last row under the top, and how far beside the middle it sits."""
    top, a, h, tilt = cap
    out, shift = {}, c.sway(lean)

    def lay(art, tones, x, y):
        x += tilt + shift(y + len(art) // 2)
        for j, line in enumerate(art):
            for i, ch in enumerate(line):
                if ch != '.':
                    out[x + i, y + j] = c.rgb(tones[ch])

    if _stage >= 1:
        u, v = sp.BOW_AT
        lay(BOW, BLUE, round(CX + a * u) - 6, round(top + h * v) - 4)
    if _stage >= 3:
        low, beside = sp.CROWN_AT
        lay(CROWN, GOLD, CX - 7 + beside, top + low - 8)
    return out


def on_toes(toes, lean):
    """The boots over the toes `canvas.feet` drew from (half, top row): a light cuff, a
    shine on each toe, a sole."""
    if _stage < 2:
        return {}
    half, top = toes
    w, out, shift = max(7, half - 5), {}, c.sway(lean)
    for x0 in (CX - 3 - w, CX + 1):
        for x in range(x0 + 1, x0 + w + 1):
            out[x + shift(top - 1), top - 1] = c.rgb(OUTLINE)
        for y in range(top, FOOT + 1):
            for x in range(x0, x0 + w + 2):
                i, last = x - x0, w + 1
                if y == FOOT and i in (0, last):
                    continue
                if i in (0, last) or y == FOOT:
                    tone = 'O'
                elif y == top:
                    tone = 'a' if i <= w // 2 else 'b'
                elif y == top + 1:
                    tone = 'd'
                else:
                    tone = 'a' if (i, y) == (2, top + 2) else 'b' if i <= 2 else 'c' if i < w - 1 else 'd'
                out[x + shift(y), y] = c.rgb(BLUE[tone])
    return out
