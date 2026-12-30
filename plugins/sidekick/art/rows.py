"""Sheets as painted rows, for the pet beside the message box (ART.md, "Beside the
message box"): that place draws Boxes and no pictures.

A sheet holds every distinct pixel row once, as strokes, and a picture is a list of 64 of
those rows. A stroke may run on under the strokes right of it, which needs fewer of them,
and `fewest` finds the fewest. The Client (hooks/pet/beside.tsx) turns strokes that repeat
from one row to the next into one Box.

Text format, base64 digits: a stroke is 4 digits, 24 bits: x (7), width (7), whether the
next stroke starts where it ends (1), colour (9). Rows are separated by a space. A picture
is 64 times 2 digits, the row's number. Colours are 6 hex digits each.
"""

from functools import lru_cache

from pets.canvas import H, W

DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
# A Client's tree is capped at 100,000 characters; a Box takes about 140 of them. The rest
# of the room is for the hearts and the puff over the pet.
MOST_BOXES = 620


def digits(n, count):
    return ''.join(DIGITS[n >> 6 * i & 63] for i in reversed(range(count)))


def number(text):
    n = 0
    for c in text:
        n = n << 6 | DIGITS.index(c)
    return n


def fewest(row):
    """The fewest strokes (x, end, colour) that paint `row`, in painting order, left to
    right. `row` holds a colour or None for each pixel."""
    out, x = [], 0
    while x < len(row):
        if row[x] is None:
            x += 1
            continue
        runs = []
        while x < len(row) and row[x] is not None:
            start = x
            while x < len(row) and row[x] == row[start]:
                x += 1
            runs.append((start, x, row[start]))

        @lru_cache(None)
        def best(a, b):
            if a > b:
                return ()
            start, end, colour = runs[a]
            found = (runs[a],) + best(a + 1, b)
            # Or this stroke runs on to a later run of its colour, under what is between.
            for m in range(a + 1, b + 1):
                if runs[m][2] == colour:
                    first, *rest = best(m, b)
                    joined = ((start, first[1], colour),) + best(a + 1, m - 1) + tuple(rest)
                    if len(joined) < len(found):
                        found = joined
            return found

        out += best(0, len(runs) - 1)
    return out


def encode(sheet):
    """The sheet (frames of W x H, in one row or two) as (colours, rows, pictures)."""
    px = sheet.load()
    colours, rows, pictures = {}, {}, []
    for top in range(0, sheet.height, H):
        for left in range(0, sheet.width, W):
            for y in range(H):
                line = [px[left + x, top + y] for x in range(W)]
                row = tuple('%02x%02x%02x' % c[:3] if c[3] else None for c in line)
                if row not in rows:
                    strokes = fewest(row)
                    starts = {s[0] for s in strokes}
                    text = ''.join(
                        digits(x << 17 | end - x << 10 | (end in starts) << 9 | colours.setdefault(c, len(colours)), 4)
                        for x, end, c in strokes)
                    rows[row] = (len(rows), text)
                pictures.append(digits(rows[row][0], 2))
    assert len(colours) < 512 and len(rows) < 4096, f'{len(colours)} colours, {len(rows)} rows'
    return ''.join(colours), ' '.join(text for _, text in rows.values()), ''.join(pictures)


def painted(colours, rows, pictures):
    """What the text draws: for each picture its pixels {(x, y): 'rrggbb'} and its Boxes."""
    rows = [[number(r[i:i + 4]) for i in range(0, len(r), 4)] for r in rows.split(' ')]
    out = []
    for at in range(0, len(pictures), 2 * H):
        px, boxes, above = {}, 0, set()
        for y in range(H):
            strokes = rows[number(pictures[at + 2 * y:at + 2 * y + 2])]
            boxes += len(set(strokes) - above)
            above = set(strokes)
            for s in strokes:
                colour = (s & 511) * 6
                for x in range(s >> 17, (s >> 17) + (s >> 10 & 127)):
                    px[x, y] = colours[colour:colour + 6]
        out.append((px, boxes))
    return out


def problems(sheet, text):
    """Every picture must be the sheet's, pixel for pixel, in few enough Boxes."""
    px, bad = sheet.load(), []
    for i, (drawn, boxes) in enumerate(painted(*text)):
        left, top = i * W % sheet.width, i * W // sheet.width * H
        real = {(x, y): '%02x%02x%02x' % px[left + x, top + y][:3]
                for y in range(H) for x in range(W) if px[left + x, top + y][3]}
        if drawn != real:
            bad.append(f'picture {i} is not the sheet\'s')
        if boxes > MOST_BOXES:
            bad.append(f'picture {i}: {boxes} Boxes, over {MOST_BOXES}')
    return bad
