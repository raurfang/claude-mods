"""The face every species shares: 2x3 eyes four pixels apart, blush, a small mouth.

A face is 10x5 pixels. Its top-left corner is the left cheek's column on the eyes'
top row; each species file says where that is on each of its keys. A glance is the
same face placed 1 px left or right. 'k' is the blush: it takes the solid cheek
colour for whatever skin is under it (compose.blush), so a cheek on the lit side and
one in shade differ, as they did when the blush was translucent.
"""

from contextlib import contextmanager

from .compose import part

LEGEND = {
    'O': '#2a1a2f',  # eyes
    'W': '#ffffff',  # catch light
    'l': '#5a3a4a',  # a heavy eyelid
    'y': '#ffe08a',  # sparkle
    'm': '#5a2235',  # mouth
    'n': '#f0607a',  # tongue
    'z': '#8a4a5a',  # sleeping mouth
}

EYES = {
    'open': '''
.WO....WO.
.OO....OO.
.OO....OO.
''',
    'sparkle': '''
.WO....WO.
.OO....OO.
.Oy....Oy.
''',
    'half': '''
.ll....ll.
.WO....WO.
.OO....OO.
''',
    'blink': '''
..........
..........
.OO....OO.
''',
    'closed': '''
..........
.O......O.
.OO....OO.
''',
}

CHEEKS = part(0, 3, 'kk......kk')

MOUTHS = {
    'smile': '''
...m..m...
....mm....
''',
    'open': '''
....mm....
....nn....
''',
    'o': '''
..........
....mm....
''',
    'sleep': '''
..........
....z.....
''',
    'none': '''
..........
''',
}


# The face while the pointer is over the pet on the desktop (ART.md, "Hover"). Each
# maps the face a frame asks for to the hovered one. Asleep, it peeks: closed eyes
# open under a heavy lid, the z's go on. Awake, it is delighted: sparkly eyes and an
# open grin, with no blink or nod while hovered. Only eyes and mouth change, at the
# same place, so the hovered frame has the plain frame's silhouette.
def PEEK(eyes, mouth):
    return ('half' if eyes == 'closed' else eyes), mouth


def DELIGHT(eyes, mouth):
    return 'sparkle', 'open'


HOVER = {'asleep': PEEK, 'lantern-nap': PEEK,
         'drowsy': DELIGHT, 'hop': DELIGHT, 'bounce': DELIGHT, 'lantern': DELIGHT}

_hover = None


@contextmanager
def hovered(mapping):
    """Draw every face inside the block through `mapping` (PEEK or DELIGHT)."""
    global _hover
    _hover = mapping
    try:
        yield
    finally:
        _hover = None


def face(F, x, y, eyes='open', mouth='smile', mouth_dy=0):
    """Draw a face with its top-left corner at (x, y); `mouth_dy` moves the mouth
    alone, for a face that sits low on its body."""
    if _hover:
        eyes, mouth = _hover(eyes, mouth)
    F.stamp(part(x, y, EYES[eyes]), LEGEND)
    F.stamp(CHEEKS, LEGEND, x, y)
    F.stamp(part(x, y + 3 + mouth_dy, MOUTHS[mouth]), LEGEND)


COLOURS = list(LEGEND.values())
