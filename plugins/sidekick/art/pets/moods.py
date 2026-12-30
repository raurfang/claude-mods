"""The nine moods, the same steps and holds for every species, so the family moves alike."""

from functools import lru_cache

from . import button, canvas as c, chanterelle, effects as fx, fly_agaric, morel, outfit, puffball, robot
from .canvas import Frame
from .characters import CAST

SPECIES = {m.NAME: m for m in (fly_agaric, chanterelle, puffball, morel, button, robot, *CAST)}
MOODS = ('asleep', 'drowsy', 'hop', 'bounce', 'lantern', 'lantern-nap', 'cheer', 'sad', 'call')
ONCE = ('cheer', 'sad')  # played once after a test run, not in a loop


def timeline(*steps):
    return [v for n, v in steps for _ in range(n)]


drawn = set()  # every body drawn so far, for test_art.py


@lru_cache(maxsize=None)
def outlined_body(name, key, lag, glow, lean):
    drawn.add((name, key, lag, glow, lean))
    px, anchor = SPECIES[name].draw(key, lag, glow)
    shift = c.sway(lean)
    return c.outlined(c.filled({(x + shift(y), y): v for (x, y), v in px.items()})), anchor


def frame(sp, key='rest', dy=0, lag=0, eyes='open', mouth='smile', look=0, lean=0, glow=0, nod=0):
    """One frame: the body in pose `key`, `dy` pixels off the ground (negative up), the
    cap `lag` pixels behind, the face on it, the ground shadow.
    `F.worn` is what the pet wears, as drawn."""
    body, a = outlined_body(sp.NAME, key, lag, glow, lean)
    px, shift, F = dict(body), c.sway(lean), Frame()
    mid, most = a['face'][0] + shift(a['face'][1] + 3), getattr(sp, 'LOOK', 2)
    fx_, fy = mid + look, a['face'][1] + nod
    boots, headwear = outfit.on_toes(a['toes'], lean), outfit.on_cap(sp, a['cap'], lean)
    px.update(boots)  # before the face: a mouth low in a squash lies over them
    style = getattr(sp, 'FACE_STYLE', None)
    c.face(px, mid + max(-most, min(most, look)), fy, eyes, mouth, style)
    cheek = style and style.cheek
    px.update({q: v for q, v in boots.items() if px[q] == c.blush(v, cheek)})  # the cheeks tint skin only
    for (x, y), v in {**px, **headwear}.items():
        F.put(x, y + dy, v)
    F.worn = {(x, y + dy): v for (x, y), v in {**boots, **headwear}.items()}
    for (x, y), v in a.get('over', {}).items():
        F.put(x, y + dy, v)
    c.shadow(F, -dy)
    F.anchor = {'mouth': (fx_ + 11, fy + 7 + dy), 'top': a['top'] + dy, 'hand': (a['hand'][0], a['hand'][1] + dy)}
    if 'head_end' in a:  # a character
        F.anchor['head_end'] = a['head_end'] + dy
    if 'pore' in a:
        F.anchor['pore'] = (a['pore'][0] + shift(a['pore'][1]), a['pore'][1] + dy)
    return F


def asleep(sp, lantern=False):
    """32 frames at 8 fps, one slow breath; the cap follows the stem a frame later."""
    steps = timeline((1, ('sleep', 0)), (1, ('sleep-in', 1)), (12, ('sleep-in', 0)), (1, ('sleep', -1)),
                     (1, ('sleep', 0)), (1, ('sleep-out', -1)), (14, ('sleep-out', 0)), (1, ('sleep', 1)))
    out = []
    for f, (key, lag) in enumerate(steps):
        F = frame(sp, key, lag=lag, eyes='closed', mouth='sleep')
        fx.zeds(F, f, frame(sp, 'sleep').anchor['top'], sp.ZEDS_X)
        fx.bubble(F, f, F.anchor['mouth'])
        if lantern:
            fx.resting_lantern(F, bright=8 <= f < 24)
        out.append(F)
    return out, 8


def drowsy(sp):
    """32 frames at 8 fps: a held sway, eyes half shut; it nods off and jolts awake."""
    seq = timeline((3, (0, 'half', 0)), (3, (2, 'half', 0)), (5, (4, 'half', 0)), (3, (2, 'half', 0)),
                   (3, (0, 'half', 0)), (3, (-2, 'half', 0)), (1, (-4, 'half', 0)), (4, (-4, 'closed', 1)),
                   (1, (-4, 'open', -1)), (3, (-2, 'half', 0)), (3, (0, 'half', 0)))
    out = []
    for f, (lean, eyes, nod) in enumerate(seq):
        F = frame(sp, 'rest', lag=nod, eyes=eyes, mouth='o' if eyes == 'closed' else 'none', lean=lean, nod=nod)
        if f >= 20:
            fx.zeds(F, (f - 20) * 2, frame(sp).anchor['top'], sp.ZEDS_X)
        out.append(F)
    return out, 8


HOP = [('squash', 0, 0, 'smile'), ('squash', 0, 0, 'smile'), ('tall', -2, 2, 'open'), ('tall', -6, 0, 'open'),
       ('air', -8, 0, 'open'), ('air', -8, 0, 'open'), ('air', -4, 0, 'open'), ('land', 0, 0, 'smile'),
       ('land', 0, 0, 'smile'), ('in', 0, 0, 'smile')]
HIGH = [('land', 0, 0, 'smile', 'open'), ('land', 0, 0, 'smile', 'open'), ('tall', -4, 2, 'open', 'sparkle'),
        ('tall', -9, 0, 'open', 'sparkle'), ('air', -12, 0, 'open', 'sparkle'),
        ('air', -12, 0, 'open', 'sparkle'), ('air', -6, 0, 'open', 'sparkle')]


def _puffed(frames, landings):
    """The puff after each landing, rising from where the pore was when it landed."""
    for f, F in enumerate(frames):
        since, land = min(((f - l) % len(frames), l) for l in landings)
        step = since if since < len(fx.PUFFS) else None
        fx.puff(F, step, frames[land].anchor['pore'])
        F.anchor['puff'] = fx.puff_box(step, frames[land].anchor['pore'])


def hop(sp):
    """26 frames at 12 fps: hop, glance left, hop, glance right and blink."""
    frames = ([frame(sp)] + [frame(sp, k, dy, lag, 'open', m) for k, dy, lag, m in HOP]
              + [frame(sp, look=-2)] * 2 + [frame(sp, k, dy, lag, 'open', m) for k, dy, lag, m in HOP]
              + [frame(sp, look=2), frame(sp, eyes='blink'), frame(sp, look=2)])
    frames[12] = frame(sp, look=-2)  # not the same object as 11: effects draw into frames
    if sp is puffball:
        _puffed(frames, [8, 20])
    return frames, 12


def bounce(sp):
    """21 frames at 16 fps: three high hops back to back, spores off the cap."""
    frames = [frame(sp, k, dy, lag, eyes, m) for k, dy, lag, m, eyes in HIGH * 3]
    if sp is puffball:
        _puffed(frames, [0, 7, 14])
    top = frame(sp).anchor['top']
    for f, F in enumerate(frames):
        fx.spores(F, f, 21, top, 6, glowing=False, spread=40, avoid=F.anchor.get('puff'))
    return frames, 16


def lantern(sp):
    """32 frames at 16 fps: it floats and bobs, the glow pulses, the lantern swings."""
    bob = timeline((3, -4), (5, -6), (3, -4), (5, -2)) * 2
    swing = timeline((4, 0), (4, 1), (4, 0), (4, -1)) * 2
    top = frame(sp).anchor['top'] - 6
    frames = [frame(sp, 'lantern', bob[f], (bob[f - 1] - bob[f]) // 2, 'blink' if f in (20, 21) else 'sparkle',
                    'smile', glow=2 if bob[f] == -6 else 1) for f in range(32)]
    for f, F in enumerate(frames):
        box = None
        if sp is puffball:
            pore, step = frames[f - f % 8].anchor['pore'], f % 8 if f % 8 < len(fx.PUFFS) else None
            fx.puff(F, step, pore)
            box = fx.puff_box(step, pore)
        fx.spores(F, f, 32, top, 8, glowing=True, spread=32, avoid=box)
        fx.lantern(F, F.anchor['hand'], f, swing[f])
    return frames, 16


JUMP = [('squash', 0, 0), ('land', 0, 0), ('tall', -4, 2), ('tall', -9, 0), ('cheer', -12, 0), ('cheer', -12, 0),
        ('cheer', -11, 0), ('cheer', -6, 0), ('land', 0, 0), ('squash', 0, 0)]


def cheer(sp):
    """36 frames at 14 fps, played once: two jumps with the hands up under confetti, then two
    more waves from the ground. It starts and ends at rest."""
    wave = [('cheer', 0, 0)] * 3 + [('rest', 0, 0)]
    steps = ([('rest', 0, 0, 'open', 'smile')]
             + [(*pose, 'happy', 'open') for pose in JUMP * 2 + [('in', 0, 0)] + wave * 2]
             + [('rest', 0, 0, 'happy', 'smile')] * 3 + [('rest', 0, 0, 'open', 'smile')] * 3)
    frames = [frame(sp, *step) for step in steps]
    for f, F in enumerate(frames):
        fx.confetti(F, f)
    return frames, 14


def sad(sp):
    """36 frames at 8 fps, played once: it slumps and sighs, a cloud rains beside it, two tears
    roll (down a mushroom's cheek and on; to the end of a character's head, where each hangs for
    the rest of its 7 frames); then it pulls itself together. It starts and ends at rest."""
    steps = timeline(
        (1, ('rest', 0, 'open', 'smile')), (1, ('rest', 0, 'open', 'o')), (1, ('squash', 0, 'sad', 'o')),
        (1, ('slump', 1, 'sad', 'frown')), (5, ('slump', 0, 'sad', 'frown')),
        (1, ('slump-in', 1, 'sad', 'frown')), (4, ('slump-in', 0, 'sad', 'frown')),
        (1, ('slump', -1, 'sad-shut', 'frown')), (5, ('slump', 0, 'sad', 'frown')),
        (1, ('slump-in', 1, 'sad', 'frown')), (4, ('slump-in', 0, 'sad', 'frown')),
        (4, ('slump', 0, 'sad-shut', 'frown')), (2, ('squash', 0, 'open', 'o')),
        (2, ('in', 0, 'open', 'smile')), (3, ('rest', 0, 'open', 'smile')))
    out = []
    for f, (key, lag, eyes, mouth) in enumerate(steps):
        F = frame(sp, key, lag=lag, eyes=eyes, mouth=mouth)
        fx.rain(F, f, 3, 30)
        since = min((f - start for start in (7, 19) if f >= start), default=None)
        if since is not None and since < 7 and not c.is_hovered():
            end = F.anchor.get('head_end')
            fx.tear(F, since, F.anchor['mouth'], end and end - getattr(sp, 'TEAR_SHORT', 0))
        out.append(F)
    return out, 8


CALL = [('squash', 0, 0, 'smile'), ('tall', -4, 2, 'open'), ('wave', -8, 0, 'open'), ('wave-out', -9, 0, 'open'),
        ('wave', -6, 0, 'open'), ('land', 0, 0, 'smile'), ('land', 0, 0, 'smile'), ('in', 0, 0, 'smile')]


def call(sp):
    """44 frames at 12 fps, while Claude waits for the person: three waves from the ground, two
    hops with the hand up, a short stand with a blink. It starts on a wave, the frame that
    stands under Reduce Motion."""
    wave = [('wave-out', 0, 0, 'open')] * 3 + [('wave', 0, 0, 'open')] * 3
    frames = [frame(sp, k, dy, lag, 'open', m) for k, dy, lag, m in wave * 3 + CALL * 2]
    frames += [frame(sp, eyes='blink' if f in (4, 5) else 'open') for f in range(10)]
    return frames, 12


def sheets(name, hover=False, stage=0):
    """Every mood of a species: {mood: (frames, fps)}; `hover` draws the hovered face, `stage`
    what petting has earned (outfit.py)."""
    with outfit.wearing(stage):
        return _sheets(name, hover)


def _sheets(name, hover):
    sp = SPECIES[name]
    make = {'asleep': asleep, 'drowsy': drowsy, 'hop': hop, 'bounce': bounce, 'lantern': lantern,
            'lantern-nap': lambda s: asleep(s, lantern=True), 'cheer': cheer, 'sad': sad, 'call': call}
    out = {}
    for mood in MOODS:
        if hover:
            with c.hovered(c.HOVER[mood]):
                out[mood] = make[mood](sp)
        else:
            out[mood] = make[mood](sp)
    return out
