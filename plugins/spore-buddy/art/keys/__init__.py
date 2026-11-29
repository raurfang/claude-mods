"""Species drawn as key grids. Each module in this folder that sets SPECIES is one
ported species; generate.py uses it instead of the procedural drawing. Adding a
species is adding its file here: nothing in this folder lists them by name.

A species module provides:
    SPECIES            the name, as in generate.SPECIES ('fly-agaric')
    sheets()           {mood: (frames, fps)} for all six moods, frames being
                       compose.Frame objects
    PALETTE            every colour its body may use (faces and effects are added)
and, for a species that puffs on tool calls (only the puffball so far):
    pores(mood)        per frame, the pore's offset from the pore at rest
    tool_call()        (frames, fps) of the puff played once over the pet
"""

import importlib
import pkgutil

PORTED = {}
for _info in pkgutil.iter_modules(__path__):
    _mod = importlib.import_module(f'{__name__}.{_info.name}')
    if hasattr(_mod, 'SPECIES'):
        PORTED[_mod.SPECIES] = _mod


def hover_sheets(mod):
    """{mood: frames} of a species drawn with the hovered face (faces.HOVER): the
    frames the desktop shows while the pointer is over the pet."""
    from . import faces

    out = {}
    try:
        for mood, mapping in faces.HOVER.items():
            mod._CACHE.clear()
            with faces.hovered(mapping):
                out[mood] = mod.sheets()[mood][0]
    finally:
        mod._CACHE.clear()
    return out
