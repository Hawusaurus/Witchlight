"""Shared rules for the cute pixel style of Witchlight. Everyone draws with these colours."""

RAMPS = {  # dark to light
    'line':   ['2b1b3d', '46305c'],                                   # outlines: deep plum, never black
    'grass':  ['2f6b55', '3f8a57', '57a85b', '7cc465', 'a9dc7a', 'd6f09a'],
    'leaf':   ['1f4d4a', '2b6a57', '3c8a5f', '5dab66', '8fcb74'],
    'fir':    ['1d3f54', '285a68', '377a78', '55a088', '86c59c'],
    'wood':   ['4a2a32', '6b3f3a', '94593f', 'bf8149', 'e0ab66', 'f5d595'],
    'stone':  ['4b4768', '6b6a8c', '908fae', 'b7b8cc', 'dddfe6'],
    'dirt':   ['7a4f3f', 'a56f4b', 'c8935d', 'e3b878', 'f3d79f'],
    'plum':   ['4c2a66', '74409a', 'a562c8', 'd18fe6', 'f3c4f7'],
    'fox':    ['8c3328', 'c7502f', 'ec7d3c', 'f9ac5c', 'ffd699'],
    'gold':   ['f2b33d', 'ffd75e', 'fff0a6', 'fffbe8'],
    'mint':   ['1f8f86', '35c39a', '7cebb5', 'c9ffdc'],
    'bone':   ['b59d86', 'e3cfae', 'fff3d6'],
    'blue':   ['34418a', '4f6fc4', '7fb0ea', 'bfe3ff'],
    'pink':   ['e8748a', 'ffb0b0'],
    'blood':  ['6d1f3f', 'a82c4a', 'dc4a5c', 'f78d85'],
    'dusk':   ['241a3a', '3a2b57', '54427a', '7a63a8'],
}

def rgba(name, step=None):
    """rgba('grass', 2) or rgba('2b1b3d')"""
    h = name if step is None else RAMPS[name][step]
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
