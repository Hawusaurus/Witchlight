"""Heroes and creatures of Witchlight in the cute pixel style.

Every figure is put together from small hand-drawn grids (head, hat, body, feet, tail).
Each part gets its own soft outline, and a pose is just another set of offsets and grids.
"""
from typing import Callable, NamedTuple

from PIL import Image
from pix import Sprite
from style import rgba

# one letter per colour
KEY = {
    'K': ('line', 0), 'k': ('line', 1),
    '1': ('fox', 0), '2': ('fox', 1), '3': ('fox', 2), '4': ('fox', 3), '5': ('fox', 4),
    'q': ('plum', 0), 'p': ('plum', 1), 'P': ('plum', 2), 'l': ('plum', 3), 'L': ('plum', 4),
    'b': ('bone', 0), 'c': ('bone', 1), 'w': ('bone', 2),
    'g': ('gold', 0), 'G': ('gold', 1), 'Y': ('gold', 2),
    'A': ('wood', 0), 'B': ('wood', 1), 'C': ('wood', 2), 'D': ('wood', 3), 'E': ('wood', 4), 'F': ('wood', 5),
    'h': ('leaf', 0), 'i': ('leaf', 1), 'j': ('leaf', 2), 'J': ('leaf', 3), 'I': ('leaf', 4),
    '6': ('dirt', 0), '7': ('dirt', 1), '8': ('dirt', 2), '9': ('dirt', 3), '0': ('dirt', 4),
    's': ('dusk', 0), 't': ('dusk', 1), 'T': ('dusk', 2), 'y': ('stone', 1),
    'x': ('pink', 0), 'X': ('pink', 1),
    'm': ('mint', 1), 'M': ('mint', 2), 'n': ('mint', 3),
}
COL = {k: rgba(*v) for k, v in KEY.items()}


def flip(rows):
    w = max(map(len, rows))
    return [r.ljust(w, '.')[::-1] for r in rows]


def swap(rows, **m):
    return [''.join(m.get(c, c) for c in r) for r in rows]


def round_off(rows, base, lit, dark, reach=2):
    """Light from the top left: a lit rim there, a dark one at the bottom right. Only `base` changes."""
    w, h = max(map(len, rows)), len(rows)
    g = [r.ljust(w, '.') for r in rows]

    def full(x, y):
        return 0 <= x < w and 0 <= y < h and g[y][x] != '.'
    out = []
    for y in range(h):
        line = ''
        for x in range(w):
            c = g[y][x]
            if c == base:
                if not full(x + 1, y + 1) or not full(x + reach, y) or not full(x, y + reach):
                    c = dark
                elif not full(x - 1, y - 1) or not full(x - 1, y) and not full(x, y - 2):
                    c = lit
            line += c
        out.append(line)
    return out


class Figure:
    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w, h))
        self.w, self.h = w, h

    def part(self, rows, x, y, line=None, soft=None):
        """Draws a grid with an outline around it. `soft` is the outline on the lit side."""
        px = self.im.load()
        cells = {(x + i, y + j): c for j, r in enumerate(rows) for i, c in enumerate(r) if c != '.'}
        if line:
            edge = {}
            for (a, b) in cells:
                for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                    q = (a + dx, b + dy)
                    if q not in cells:
                        lit = dx < 0 or dy < 0
                        edge[q] = edge.get(q, True) and lit
            for (a, b), lit in edge.items():
                if 0 <= a < self.w and 0 <= b < self.h:
                    px[a, b] = COL[soft if lit and soft else line]
        for (a, b), c in cells.items():
            if 0 <= a < self.w and 0 <= b < self.h:
                px[a, b] = COL[c]
        return self

    def dots(self, rows, x, y):
        return self.part(rows, x, y)


EYE = ["wK", "KK", "KK"]
BLINK = ["..", "..", "KK"]

# --------------------------------------------------------------------------
# Heroes: any animal in any outfit
# --------------------------------------------------------------------------
# The animals. Bare fur in an outfit is written with these letters: f fur, a lit, d dark, e belly, v its shade.
FOX_HEAD = [
    "..3333333333..",
    ".333333333333.",
    "33333333333333",
    "33333333333333",
    "33333333333333",
    "w333333333333w",
    "www33333333www",
    "wwwww3333wwwww",
    ".wwwwwKKwwwww.",
    "..wwwwwwwwww..",
    "....wwwwww....",
]
FOX_EAR = [
    "k.......",
    "kk2.....",
    "3k33....",
    "33X33...",
    "33XX33..",
    ".33XX33.",
    ".333X333",
    "..333333",
]
FOX_TAIL = [
    "....www..",
    "...wwwww.",
    "..wwwwwww",
    "..3wwwwww",
    ".3333w333",
    ".33333333",
    "33333333.",
    "3333333..",
    "33333....",
]
BEAR_HEAD = [
    "....CCCCCCCCCC....",
    "..CCCCCCCCCCCCCC..",
    ".CCCCCCCCCCCCCCCC.",
    ".CCCCCCCCCCCCCCCC.",
    "CCCCCCCCCCCCCCCCCC",
    "CCCCCCCCCCCCCCCCCC",
    "CCCCCCCCCCCCCCCCCC",
    "CCCCCCFFFFFFCCCCCC",
    "CCCCCFFFKKFFFCCCCC",
    "CCCCCFFFFFFFFCCCCC",
    ".CCCCFFFFFFFFCCCC.",
    "..CCCCFFFFFFCCCC..",
    "....CCCCCCCCCC....",
]
BEAR_EAR = [
    "..CCC..",
    ".CCCCC.",
    "CCXXCCC",
    "CCXXXCC",
    "CCXXXCC",
    ".CCCCC.",
]
OTTER_HEAD = [
    "....77777777....",
    "..777777777777..",
    ".77777777777777.",
    ".77777777777777.",
    ".77777777777777.",
    ".77777777777777.",
    "777777wwww777777",
    "77wwwwKKKKwwww77",
    "7wwwwwwKKwwwwww7",
    "wwwwwwwwwwwwwwww",
    ".wwwwwwwwwwwwww.",
    "...wwwwwwwwww...",
]
OTTER_TAIL = [
    "......77",
    ".....777",
    "....7777",
    "...77777",
    "7777777.",
    "777777..",
    "77777...",
]


class Animal(NamedTuple):
    """Places on the head count from its top left corner. Those on the right side are the same, mirrored."""
    build: str          # 'slim' or 'broad': the cut of the clothes that fits
    line: str           # outline of the fur
    fur: dict
    head: list
    chin: int           # how many rows of the head are above the collar
    eye: tuple
    cheek: tuple
    ear: tuple          # x, y, then the left and the right one
    twitchy: bool       # the ears move
    foot: list
    tail: tuple = ()    # x and y from the collar, how far it swings to the side, then the grid

    @property
    def reach(self):
        """How much further out the hands of a broad animal are."""
        return 0 if self.build == 'slim' else 4


RACES = {
    'fox': Animal(
        build='slim', line='1', fur={'f': '3', 'a': '4', 'd': '2', 'e': 'w', 'v': 'c'},
        head=round_off(FOX_HEAD, '3', '4', '3'), chin=10, eye=(3, 4), cheek=(1, 8),
        ear=(-4, -7, round_off(FOX_EAR, '3', '4', '2'), flip(FOX_EAR)), twitchy=True,
        foot=["CCC", "BBB"], tail=(5, -2, 1, FOX_TAIL)),
    'bear': Animal(
        build='broad', line='A', fur={'f': 'C', 'a': 'D', 'd': 'B', 'e': 'F', 'v': 'E'},
        head=round_off(BEAR_HEAD, 'C', 'D', 'B'), chin=12, eye=(3, 5), cheek=(2, 9),
        ear=(-2, -6, round_off(BEAR_EAR, 'C', 'D', 'C'), flip(BEAR_EAR)), twitchy=False,
        foot=["CCCC", "CCCC", "BBBB"]),
    'otter': Animal(
        build='slim', line='A', fur={'f': '7', 'a': '8', 'd': '6', 'e': '0', 'v': '9'},
        head=round_off(OTTER_HEAD, '7', '8', '7'), chin=10, eye=(3, 4), cheek=(1, 9),
        ear=(-2, 0, [".77.", "7887", "7XX7", ".77."], [".77.", "7777", "7XX7", ".77."]), twitchy=False,
        foot=["777", "666"], tail=(4, 1, 0, OTTER_TAIL)),
}

# The hats. Each function draws one on a head of the width `w`, with its lowest row at `y`.
CONE = [
    "............PPPP....",
    "..........PPPPPPP...",
    ".........PPPPP.PP...",
    "........PPPPP...P...",
    "........PPPPPP......",
    ".......PPPPPPP......",
    ".......PPPPPPPP.....",
    "......PPPPPPPPP.....",
    "......gGGYGGGGgg....",
]
CAP = [
    "........JJJJ....",
    ".....JJJJJJJJ...",
    "...JJJJJJJJJJJ..",
    "..JJJJJJJJJJJJ..",
    ".JJJJJJJJJJJJJJ.",
    "IIIIIIIIIIIIIIII",
    ".IIIIIIIIIIIIII.",
]
FEATHER = [
    "....xx",
    "...xXx",
    "..xXX.",
    ".xXXx.",
    ".XXx..",
    "xXx...",
    "x.....",
]
CROWNS = {              # for the width of a head
    14: [
        "..II.II..II.II..",
        "IIJJIJJxIIJJIIJ.",
        ".JJJJjxYxJJjJJj.",
        "..jj.jjxjj..jj..",
    ],
    16: [
        "..II..II..II..II..",
        "IIJJIIJJxIIJJ.IIJ.",
        ".JJJJJjxYxJJjJJJj.",
        "..jj..jjxjj..jj...",
    ],
    18: [
        "..II...II..II...II..",
        "IIJJ.IIJJxIIJJ.IIJJ.",
        ".JJJjJJjxYxJJjjJJJj.",
        "...jj..jjxjj..jjj...",
    ],
}


def witch_hat(h, w, y):
    """The brim grows with the head, the cone does not."""
    side = '.' * (w > 16)
    brim = ['..PPPPPPPPPPPPPPPP..', 'PPPPPPPPPPPPPPPPPPPP', '.PPPPPPPPPPPPPPPPPP.']
    if side:
        brim = [r[:10] + 'PP' + r[10:] for r in brim]
    h.on_head(-10 - len(side), y - 11, round_off([side + r + side for r in CONE] + brim, 'P', 'l', 'p'), 'q')


def cap(h, w, y):
    """There are caps for foxes and for otters. The bear has to squeeze into one of an otter."""
    small = w < 16
    rows = [r[:5] + r[7:] for r in CAP] if small else CAP
    h.on_head(1 if small else 3, y - 10 - small + max(0, h.pose.tip), FEATHER, '1')
    h.on_head(-len(rows[0]) // 2, y - 6, round_off(rows, 'J', 'I', 'j'), 'h')


def crown(h, w, y):
    h.on_head(-1 - w // 2, y - 3, CROWNS[w], 'h')


# The clothes, in two cuts.
CLOTHES = {
    ('witch', 'slim'): round_off([
        "...PPPPPP...",
        "..PPPPPPPP..",
        "..PPPGGPPP..",
        ".PPPPggPPPP.",
        ".PPPPPPPPPP.",
        "PPPPPPPPPPPP",
        "LLLLLLLLLLLL",
    ], 'P', 'l', 'p'),
    ('witch', 'broad'): round_off([
        "....PPPPPPPPPP....",
        "..PPPPPPPPPPPPPP..",
        ".PPPPPPPPPPPPPPPP.",
        ".PPPPPPPGGPPPPPPP.",
        "PPPPPPPPggPPPPPPPP",
        "PPPPPPPPPPPPPPPPPP",
        "PPPPPPPPPPPPPPPPPP",
        "PPPPPPPPPPPPPPPPPP",
        "LLLLLLLLLLLLLLLLLL",
    ], 'P', 'l', 'p'),
    ('hunter', 'slim'): [
        "..IJJJJJ..",
        ".IJeeeeJj.",
        ".IJJeeJJj.",
        "IJJJeeJJJj",
        "IJJJJJJJJj",
        "BBBBGGBBBB",
        "IJJJJJJJJj",
        ".fffeeeff.",
    ],
    ('hunter', 'broad'): [
        "....IIJJJJJJJJ....",
        "..IJJJeeeeeeJJJj..",
        ".IJJJJeeeeeeJJJJj.",
        "IJJJJJJeeeeJJJJJJj",
        "IJJJJJJJeeJJJJJJJj",
        "IJJJJJJJJJJJJJJJJj",
        "BBBBBBBBGGBBBBBBBB",
        "AAAAAAAAggAAAAAAAA",
        "IJJJJJJJJJJJJJJJJj",
        ".fffveeeeeeeevffd.",
    ],
    ('druid', 'slim'): round_off([
        "...JJJJJJ...",
        "..JJJGGJJJ..",
        ".JJJeeeeJJJ.",
        ".JJeeeeeeJJ.",
        "JJJeeeeeeJJJ",
        "JJJeeeeeeJJJ",
        "JJJveeeevJJJ",
        ".JJ.vvvv.JJ.",
    ], 'J', 'I', 'j'),
    ('druid', 'broad'): round_off([
        "....JJJJJJJJJJ....",
        "..JJJJJJGGJJJJJJ..",
        ".JJJJJJJJJJJJJJJJ.",
        "JJJJJJJeeeeJJJJJJJ",
        "JJJJJeeeeeeeeJJJJJ",
        "JJJJeeeeeeeeeeJJJJ",
        "JJJJeeeeeeeeeeJJJJ",
        "JJJJeeeeeeeeevJJJJ",
        "JJJJfeeeeeeevfJJJJ",
        ".JJ.ffvvvvvvff.JJ.",
    ], 'J', 'I', 'j'),
}
# Arms at rest, left and right: x and y from the collar, then the grid.
ARMS = {
    ('witch', 'slim'): ((-7, 3, ["Pl", "PP", "PP", "ff"]), (5, 3, ["lP", "PP", "Pp", "ff"])),
    ('witch', 'broad'): ((-12, 1, [".PPP", "lPPP", "PPP.", "aff.", "ffd."]), (8, 1, ["PPP.", "lPPP", ".PPP", ".aff", ".ffd"])),
    ('hunter', 'slim'): ((-8, 3, [".JJ", "fff", "ff."]), (4, 3, ["JJ", "ff", "fd"])),
    ('hunter', 'broad'): ((-12, 1, [".JJJ", "IJJJ", "fff.", "aff.", "ffd."]), (8, 1, ["JJJ.", "IJJJ", ".fff", ".aff", ".ffd"])),
    ('druid', 'slim'): ((-7, 3, ["JI", "JJ", "JJ", "ff"]), (5, 3, ["JJ....", "IJJJ..", ".JJJff", "....fd"])),
    ('druid', 'broad'): ((-12, 1, [".JJJ", "IJJJ", "JJJ.", "aff.", "ffd."]), (8, 1, ["JJJ.", "IJJJ", ".JJJ", ".aff", ".ffd"])),
}
# The arm with the tool while casting. The witch and the druid raise it between the two pictures of a spell.
CASTING = {
    ('witch', 'slim'): (
        (-11, 0, ["ff...", "PP...", "PPP..", ".PPPl", "..PPP"]),
        (-11, -2, ["ff...", "ff...", "PP...", "PPP..", ".PPP.", "..PPl", "..PPP"])),
    ('witch', 'broad'): (
        (-15, 0, ["aff...", "PPP...", "PPPP..", ".PPPPl", "..PPPP", "...PPP"]),
        (-15, -2, ["aff...", "fff...", "PPP...", "PPPP..", ".PPPP.", "..PPPl", "..PPPP", "...PPP"])),
    ('hunter', 'slim'): (
        (-10, 2, [".ff......", "fffffffIJ", "fffffffJj"]),) * 2,
    ('hunter', 'broad'): (
        (-14, 2, [".fff...IJJ..", "afffffffJJJJ", "fffffffdJJJj"]),) * 2,
    ('druid', 'slim'): (
        (5, 0, [".....ff", "...JJff", ".JJJJ..", "IJJJ...", "JJ....."]),
        (5, -3, [".......ff", ".......ff", ".....JJJJ", "...JJJJ..", ".JJJJJ...", "IJJJ.....", "JJ......."])),
    ('druid', 'broad'): (
        (8, -1, ["...aff", "..JJff", "JJJJJ.", "IJJJ..", ".JJ..."]),
        (8, -4, [".....aff", ".....fff", "...JJJJJ", ".JJJJJ..", "JJJJ....", "IJJJ....", ".JJ....."])),
}

# What they hold.
STAR = [
    "..Y..",
    "GYYYG",
    ".GYG.",
    ".G.G.",
]
BIG_STAR = [
    "...Y...",
    "..YwY..",
    "GYYwYYG",
    ".GYYYG.",
    ".GYGYG.",
    ".G...G.",
]
BOW = [
    "..CD",
    ".CD.",
    "CD.w",
    "C..w",
    "D..w",
    "D..w",
    "C..w",
    "CD.w",
    ".CD.",
    "..CD",
]
LEVEL_BOW = [           # aims to the left
    "...DC",
    "..DC.",
    ".DC..",
    ".DC..",
    "DC...",
    "DB...",
    "DB...",
    "DB...",
    "DC...",
    ".DC..",
    ".DC..",
    "..DC.",
    "...DC",
]
LIFTED_BOW = [          # aims to the top left
    ".......DDDCC",
    ".....DDCCC..",
    "...DDC......",
    "...DC.......",
    "..DC........",
    ".DC.........",
    ".DC.........",
    "DC..........",
    "DC..........",
    "DC..........",
    "CC..........",
    "C...........",
]
ARROWHEAD = [
    "YYYYG",
    "YwYG.",
    "YYG..",
    "YG...",
    "G....",
]
SPROUT = [
    ".II...II.",
    "IIJJ.IJJJ",
    ".JJJjJJj.",
    "...jjj...",
    "....j....",
]
BUD = [
    "..X..",
    ".XXx.",
    ".XXx.",
    "IxxxJ",
    "JIxJj",
    ".JJj.",
]
BLOSSOM = [
    "....XXX....",
    "...XXXXX...",
    ".XXxXXXxXX.",
    "XXXXxYxXXXX",
    "XXXXYwYXXXx",
    ".XXxYYYxXx.",
    "..xXXxXXx..",
    "..XXX.XXx..",
    "...x...x...",
]
LEAVES = [
    "II.......II",
    "IJJJ...JJJJ",
    ".JJJjJjJJj.",
    "...jjjjj...",
]
HAPPY = [".K.", "K.K"]
SPARK = [".Y.", "YwY", ".Y."]


class Pose(NamedTuple):
    up: int = 0             # how high the body bounces
    foot: tuple = (0, 0)    # how high each foot is lifted
    wag: int = 0            # tail, or the leaves of the staff
    tip: int = 0            # ears and feather
    spell: int = -1         # which picture of the spell, or -1 at rest


def wand(h, spell):
    x = -11 - h.animal.reach
    if spell < 0:
        h.part(x, 0, ["D..", ".D.", ".D.", "..D"], 'A')
        h.part(x - 3, -4, STAR, 'C')
        return
    h.casting_arm()
    h.part(x, -4 - 2 * spell, ["D", "D", "D", "C"], 'A')
    if spell == 0:
        h.part(x - 2, -8, STAR, 'C')
        h.part(x - 4, -9, ["Y......Y"])
    else:
        h.part(x - 3, -12, BIG_STAR, 'C')
        h.sparks((x - 8, -9), (x - 3, -17), (x - 6, -2))


def bow(h, spell):
    """The string is only dots, because an outline would turn it into a rope."""
    x = -h.animal.reach
    if spell < 0:
        h.part(x - 12, -1, BOW, 'A')
        return
    if spell == 0:
        h.part(x - 15, 4, ["fffffff", "fffffff"], 'A')
        h.part(x - 15, -2, ['.' * min(k, 10 - k) + 'w' for k in range(11)])
        h.part(x - 18, -3, LEVEL_BOW, 'A')
        h.part(x - 21, 3, ["FFFFFFFFFFFF"], 'A')
        h.part(x - 24, 1, ["...G", ".YYG", "YwYG", ".YYG", "...G"], 'C')
    else:
        h.part(x - 16, -2, ["fff....", "ffff...", ".ffff..", "..ffff.", "...ffff", "....ffJ"], 'A')
        h.part(x - 18, -7, ['.' * 9 + 'w'] * 10 + ['w' * 10])
        h.part(x - 20, -8, LIFTED_BOW, 'A')
        h.part(x - 20, -8, ['.' * k + 'F' for k in range(11)], 'A')
        h.part(x - 22, -10, ARROWHEAD, 'C')
        h.sparks((x - 25, -4), (x - 25, -13), (x - 16, -14))
    h.casting_arm()


def staff(h, spell):
    x = 11 + h.animal.reach // 4
    if spell < 0:
        h.part(x, -6, ["DC"] * 17, 'A')
        h.part(x - 3 + h.pose.wag, -11, SPROUT, 'h')
        return
    if spell == 0:
        h.part(x, -8, ["DC"] * 17, 'A')
        h.part(x - 1, -13, BUD, 'h')
        h.part(x + 2, -17, ["Y...", "....", "....", "...Y"])
    else:
        h.part(x + 2, -11, ["DC"] * 17, 'A')
        h.part(x - 2, -13, LEAVES, 'h')
        h.part(x - 2, -21, BLOSSOM, '1')
        h.sparks((x - 6, -22), (x + 10, -21), (x + 8, -9))
    h.casting_arm()


class Outfit(NamedTuple):
    line: str           # outline of the clothes
    hat: Callable
    low: int            # how far the hat comes down over the forehead
    push: tuple         # how far its brim pushes ears at the side of the head out and down
    tool: Callable
    side: int           # -1 for a tool in the left hand, 1 in the right. The tail hangs on the other side
    spare: int          # the arm that only hangs down while casting: 0 left, 1 right, or -1 if both are busy


OUTFITS = {
    'witch': Outfit('q', witch_hat, 1, (-1, 2), wand, -1, 1),
    'hunter': Outfit('A', cap, 0, (0, 0), bow, -1, -1),
    'druid': Outfit('h', crown, 1, (0, 0), staff, 1, 0),
}
MIDDLE, FLOOR = 32, 56      # where a hero stands on its sheet, before that is cut to size
COLLAR = 11                 # how high the collar is above the floor


class Hero:
    """An animal in an outfit. All parts are placed from the middle of the collar."""

    def __init__(self, race, job, pose):
        self.animal, self.outfit, self.pose = RACES[race], OUTFITS[job], pose
        self.slim = self.animal.build == 'slim'
        self.cut = (job, self.animal.build)
        # The druid leans away from the blossom, or it would hide an ear.
        self.lean = -1 if self.outfit.side > 0 and pose.spell == 1 else 0
        self.figure = Figure(64, 64)

    def part(self, x, y, rows, line=None):
        self.figure.part(swap(rows, **self.animal.fur), MIDDLE + x, FLOOR - COLLAR - self.pose.up + y, line)

    def on_head(self, x, y, rows, line=None):
        self.part(x + self.lean, y - self.animal.chin, rows, line)

    def sparks(self, *places):
        for x, y in places:
            self.part(x, y, SPARK)

    def draw(self):
        if self.animal.tail:
            self.tail(*self.animal.tail)
        self.body()
        if self.pose.spell < 0:
            self.outfit.tool(self, -1)
            self.arms(0, 1)
            self.face()
        else:       # what casts the spell is in front of the face
            if self.outfit.spare >= 0:
                self.arms(self.outfit.spare)
            self.face()
            self.outfit.tool(self, self.pose.spell)
        return self.figure.im

    def tail(self, x, y, swing, rows):
        fur = self.animal.fur
        rows = round_off(rows, fur['f'], fur['a'], fur['d'])
        x += swing * max(0, self.pose.wag)
        if self.outfit.side > 0:
            x, rows = -x - len(rows[0]), flip(rows)
        self.part(x, y - self.pose.wag, rows, self.animal.line)

    def body(self):
        foot, clothes = self.animal.foot, CLOTHES[self.cut]
        for x, lifted in zip((-4, 1) if self.slim else (-6, 2), self.pose.foot):
            self.part(x, COLLAR + self.pose.up - len(foot) - lifted, foot, 'A')
        self.part(-(len(clothes[0]) // 2), 1 if self.slim else -1, clothes, self.outfit.line)

    def arms(self, *which):
        """Arms that hang down. A left hand without a tool swings along with the step."""
        for k in which:
            x, y, rows = ARMS[self.cut][k]
            swings = k == 0 and self.outfit.side > 0 and self.pose.foot[0] > 0
            self.part(x, y + swings, rows, self.outfit.line)

    def casting_arm(self):
        x, y, rows = CASTING[self.cut][self.pose.spell]
        self.part(x, y, rows, self.outfit.line)

    def face(self):
        """Ears, head and hat. The hat covers the lower part of the ears."""
        animal, w = self.animal, len(self.animal.head[0])
        x, y, left, right = animal.ear
        if y >= 0:
            x, y = x + self.outfit.push[0], y + self.outfit.push[1]
        tip = self.pose.tip * animal.twitchy
        self.on_head(x - w // 2, y + (tip > 0), left, animal.line)
        self.on_head(w // 2 - x - len(right[0]), y + (tip < 0), right, animal.line)
        self.on_head(-w // 2, 0, animal.head, animal.line)
        x, y = animal.eye
        self.twice(*((x - 1, y + 1, HAPPY) if self.pose.spell == 1 else (x, y, EYE)))
        self.twice(*animal.cheek, ["XX"])
        self.outfit.hat(self, w, self.outfit.low)

    def twice(self, x, y, rows):
        """The same on both sides of the face."""
        w = len(self.animal.head[0])
        self.on_head(x - w // 2, y, rows)
        self.on_head(w // 2 - x - len(rows[0]), y, rows)


def trimmed(frames, anchor):
    """Cuts away what is empty in every frame."""
    boxes = [f.getbbox() for f in frames]
    x, y = min(b[0] for b in boxes), min(b[1] for b in boxes)
    box = (x, y, max(b[2] for b in boxes), max(b[3] for b in boxes))
    return Sprite([f.crop(box) for f in frames], (anchor[0] - x, anchor[1] - y))


STEP = ((0, 0), (2, 0), (0, 0), (0, 2))
UP = (0, 1, 0, 1)
WAVE = (0, 1, 0, -1)
POSES = {
    'down': [Pose(UP[k], STEP[k], WAVE[k], WAVE[k]) for k in range(4)],
    'cast': [Pose(spell=0), Pose(up=1, wag=2, tip=1, spell=1)],
}


def heroes():
    """Every animal in every outfit."""
    return {
        f'{race}-{job}-{name}': trimmed([Hero(race, job, pose).draw() for pose in poses], (MIDDLE, FLOOR))
        for race in RACES for job in OUTFITS for name, poses in POSES.items()
    }


def hand(animal, job):
    """Where a spell starts: the shining tip of the tool, in pixels from the anchor. Less than 0 is up."""
    return {
        'witch': (-11 - animal.reach, -22),
        'hunter': (-21 - animal.reach, -21),
        'druid': (14 + animal.reach // 4, -29),
    }[job]


HANDS = {f'{race}-{job}': hand(animal, job) for race, animal in RACES.items() for job in OUTFITS}


# --------------------------------------------------------------------------
# Decoy, a toy that the fox leaves on the path
# --------------------------------------------------------------------------
TOY_HEAD = [
    "..444442444L4L..",
    ".44444444444444.",
    "4444444244444444",
    "4444444444444444",
    "4444444244444444",
    "w44444444444444w",
    "www4444444444www",
    ".wwwwwwKKwwwwww.",
    "...wwwwwwwwww...",
]
TOY_EAR = ["44...", "4444.", "4XX44", "4XX44", "44444"]
TOY_BODY = [
    "..444444..",
    ".44wwww44.",
    ".44wbww44.",
    "444wwww444",
    "444wbww444",
    "4444ww4444",
    ".44444444.",
]
TOY_TAIL = [
    "..ww",
    ".www",
    "33ww",
    "333.",
    "33..",
]
PATCHED_EAR = ["...PP", ".PlPp", "PPPlp", "PlPPp", "PPPPp"]      # sewn on again, from another cloth
BUTTON = [".KK.", "KyKK", "KKyK", ".KK."]


def decoy(k):
    """A plush fox that wobbles on its stick: the head goes first, the arms and legs follow."""
    f = Figure(28, 30)
    lean, late = (0, 1, 0, -1)[k], (-1, 0, 1, 0)[k]
    f.part(["DC"] * 7, 13, 21, 'A')
    f.part(TOY_TAIL, 20, 15 + late, '1')
    f.part(round_off(TOY_BODY, '4', '5', '3'), 9, 14, '1')
    for x in (8, 16):
        f.part([".44.", "4ww4", ".ww."], x + late, 19, '2')
    f.part([".44", "444", "ww."], 7, 15 - lean, '2')
    f.part(["44.", "443", ".ww"], 18, 15 + lean, '2')
    f.part(round_off(TOY_EAR, '4', '5', '3'), 5 + lean, 1, '1')
    f.part(PATCHED_EAR, 18 + lean, 1, 'q')
    f.part(round_off(TOY_HEAD, '4', '5', '3'), 6 + lean, 5, '1')
    f.dots(BUTTON, 8 + lean, 8)
    f.dots(BUTTON, 16 + lean, 8)
    f.dots(["XX"], 7 + lean, 11)
    f.dots(["XX"], 19 + lean, 11)
    return f.im


# --------------------------------------------------------------------------
# Hollow, the little deer spirit
# --------------------------------------------------------------------------
MASK_FRONT = [
    "....wwwwwwww....",
    "..wwwwwwwwwwww..",
    ".wwwwwwwwwwwwww.",
    "wwwwwwwwwwwwwwww",
    "wwwwwwwwwwwwwwww",
    "wwKKwwwwwwwwKKww",
    "wwKKKKwwwwKKKKww",
    "wwKKKKwwwwKKKKww",
    ".wKKKKwwwwKKKKw.",
    ".XXKKwwwwwwKKXX.",
    "...wwwKwwKwww...",
    "....wwwwwwww....",
]
ANTLER = [
    "c....c.",
    "cc..cc.",
    ".cc.c..",
    "..ccc..",
    "...ccc.",
    "....cc.",
]
DEER_EAR = [
    "PPP.",
    "pXXp",
    ".ppp",
]
ROBE = [
    "....pppppppp....",
    "..pppppppppppp..",
    ".pppppppppppppp.",
    ".pppppppppppppp.",
    "pppppppppppppppp",
    "pppppppppppppppp",
    "pppppppppppppppp",
]
HEMS = [
    ["pppppppppppppppp", "ppp.ppp.pppp.ppp", ".p...p...pp...p."],
    ["pppppppppppppppp", "pppp.ppp.ppp.ppp", ".pp...p...p...p."],
    ["pppppppppppppppp", "ppp.pppp.ppp.ppp", ".p...pp...p...p."],
    ["pppppppppppppppp", "ppp.ppp.ppp.pppp", ".p...p...p...pp."],
]
HOOF = ["ccc", "BBB"]


def robe(k):
    rows = round_off(ROBE + HEMS[k], 'p', 'P', 'q')
    out = [list(r) for r in rows]
    for x, y0 in ((4, 7), (11, 6)):         # two soft folds
        for y in range(y0, 8):
            out[y][x] = 'q'
    return [''.join(r) for r in out]


PATCH = ["lLl", "LlL", "lLl"]                # a plush toy has been mended before


def hollow_down(k):
    f = Figure(28, 34)
    c = 14
    up = (0, 1, 0, 1)[k]
    foot = ((0, 0), (2, 0), (0, 0), (0, 2))[k]
    y = 19 - up
    for n, x in enumerate((c - 5, c + 2)):
        f.part(HOOF, x, 30 - foot[n], 'A')
    f.part(robe(k), c - 8, y, 'K')
    f.dots(PATCH, c + 2, y + 6)
    hx, hy = c - 8, y - 9 + (k in (0, 2))
    f.part(ANTLER, hx - 2, hy - 4, 'B')
    f.part(flip(ANTLER), hx + 11, hy - 4, 'B')
    f.part(DEER_EAR, hx - 3, hy + 3 + (k % 2), 'K')
    f.part(flip(DEER_EAR), hx + 15, hy + 3 + (k % 2), 'K')
    f.part(round_off(MASK_FRONT, 'w', 'w', 'c'), hx, hy, 'B')
    f.dots(["YG", "GG"], hx + 3, hy + 6)
    f.dots(["YG", "GG"], hx + 11, hy + 6)
    return f.im


HOOD = [
    "....pppppppp....",
    "..pppppppppppp..",
    ".pppppppppppppp.",
    "pppppppppppppppp",
    "pppppppppppppppp",
    "pppppppppppppppp",
    "pppppppppppppppp",
    "pppppppppppppppp",
    ".pppppppppppppp.",
    "..pppppppppppp..",
    "....pppppppp....",
]


def hollow_up(k):
    f = Figure(28, 34)
    c = 14
    up = (0, 1, 0, 1)[k]
    foot = ((0, 0), (2, 0), (0, 0), (0, 2))[k]
    y = 19 - up
    for n, x in enumerate((c - 5, c + 2)):
        f.part(HOOF, x, 30 - foot[n], 'A')
    f.part(robe(k), c - 8, y, 'K')
    hx, hy = c - 8, y - 9 + (k in (0, 2))
    f.part(ANTLER, hx - 2, hy - 4, 'B')
    f.part(flip(ANTLER), hx + 11, hy - 4, 'B')
    f.part(swap(DEER_EAR, X='p'), hx - 3, hy + 3 + (k % 2), 'K')
    f.part(flip(swap(DEER_EAR, X='p')), hx + 15, hy + 3 + (k % 2), 'K')
    f.part(round_off(HOOD, 'p', 'P', 'q'), hx, hy, 'K')
    f.dots(["q", "q", "q", "q", "q", "q"], c, hy + 3)
    f.part([".ww.", "wwww", "wwwc", ".cc."], c - 2 + (0, 1, 0, -1)[k], y + 4, 'q')
    return f.im


MASK_SIDE = [
    "....wwwwwww.....",
    "..wwwwwwwwwww...",
    ".wwwwwwwwwwwww..",
    "wwwwwwwwwwwwww..",
    "wwwwwwwwwwwwww..",
    "wwwwwwKKwwwwwww.",
    "wwwwwwKKKKwwwwww",
    "wwwwwwKKKKwwwKww",
    ".wwwwwKKKKwwwwww",
    "..wwwXXKKwwwwww.",
    "....wwwwwwwww...",
]


def hollow_side(k):
    f = Figure(30, 34)
    c = 14
    up = (0, 1, 0, 1)[k]
    y = 19 - up
    steps = (((-7, 0), (2, 0)), ((-4, 0), (0, 2)), ((2, 0), (-7, 0)), ((0, 2), (-4, 0)))[k]
    for n, (dx, dy) in enumerate(steps):
        f.part(HOOF, c + dx, 30 - dy, 'A')
    f.part(robe(k), c - 9, y, 'K')
    f.dots(PATCH, c - 5, y + 5)
    hx, hy = c - 7, y - 8 + (k in (0, 2))
    f.part(swap(flip(ANTLER), c='b'), hx + 7, hy - 5, 'B')
    f.part(round_off(MASK_SIDE, 'w', 'w', 'c'), hx, hy, 'B')
    f.part(ANTLER, hx, hy - 4, 'B')
    f.part(["PPP.", "pXXp", ".pXp", "..pp"] if k % 2 else ["PP..", "pXp.", "pXXp", ".ppp"], hx - 2, hy + 3, 'K')
    f.dots(["YG", "GG"], hx + 7, hy + 6)
    return f.im


# --------------------------------------------------------------------------
# Hound, the puppy ghost
# --------------------------------------------------------------------------
PUP_BODY = [
    "...TTTTTTT...",
    ".TTTTTTTTTTT.",
    "TTTTTTTTTTTTT",
    "TTTTTTTTTTTTT",
    "TTTTTTTTTTTTT",
    "TTTTTTTTTTTTT",
    "TTTTTTTTTTTTT",
    ".TTTTTTTTTTT.",
]
PUP_HEAD = [        # dark fur all around, the bone mask only covers the face
    "....TTTTTT....",
    "..TTTTTTTTTT..",
    ".TTTTTTTTTTTT.",
    "TTTTTwwwTwwww.",
    "TTTTwwwwwwwww.",
    "TTTTwKKwwwwww.",
    "TTTTwKKKKwwwww",
    "TTTTwKKKKwwwKK",
    ".TTTwwKKKwwwKK",
    "..TTTXXwwwwww.",
    "....TTTwwww...",
]
PUP_TAILS = [       # a wisp that never stops flickering
    ["..l.....", ".ll.....", ".lP.....", ".PpT....", "..pTT...", "..TTTTTT", "...TTTTT"],
    ["........", "l.......", "llP.....", ".PPpT...", "..ppTT..", "..pTTTTT", "....TTTT"],
    ["........", "........", "........", "llP.....", ".lPppTT.", "..PpTTTT", "....TTTT"],
    ["...l....", "..ll....", "..lP....", "..PpT...", "...pTT..", "..TTTTTT", "...TTTTT"],
]
PUP_EARS = [        # floppy ear from the side: x, y on the head, grid
    (-2, 2, [".ppp..", "ppppp.", "ppppp.", "ppppp.", ".pppp.", ".ppp.."]),
    (-3, 1, ["..ppppp", "ppppppp", "pppppp.", ".ppp..."]),
    (-3, -1, ["pp.....", "pppp...", "pppppp.", ".pppppp", "...ppp."]),
    (-2, 2, ["..ppp.", ".ppppp", "pppppp", "ppppp.", ".ppp.."]),
]


def hound_side(k):
    f = Figure(34, 28)
    x = 8
    y = 14 - (0, 2, 3, 1)[k]
    legs = ([(1, 0), (4, 0), (7, 0), (10, 0)], [(-2, 1), (1, 2), (9, 1), (12, 3)],
            [(-1, 3), (2, 4), (9, 4), (12, 3)], [(4, 1), (6, 1), (6, 1), (8, 0)])[k]
    for i in (1, 3):
        f.part(["ttt", "ttt", "ttt"], x + legs[i][0], 23 - legs[i][1], 's')
    f.part(PUP_TAILS[k], x - 7, y - 3, 's')
    f.part(round_off(PUP_BODY, 'T', 'p', 't'), x, y + 1, 's')
    for i in (0, 2):
        f.part([".TT.", "TTTT", "TTTt"], x + legs[i][0] - 1, 23 - legs[i][1], 's')
    hx, hy = x + 6, y - 5 + (k in (0, 3))
    f.part(round_off(round_off(PUP_HEAD, 'T', 'p', 'T'), 'w', 'w', 'c'), hx, hy, 's')
    f.dots(["YG", "GG"], hx + 6, hy + 6)
    if k in (1, 2):
        f.part([".xx", "Xx."] if k == 1 else ["xx", "Xx"], hx + 9, hy + 10, 's')
        f.dots(["www", "cw."], hx + 8, hy + 9)
    ex, ey, ear = PUP_EARS[k]
    f.part(round_off(ear, 'p', 'P', 'q'), hx + ex, hy + ey, 's')
    return f.im


PUP_FACE = [
    "...TTTTTTTT...",
    ".TTTTTTTTTTTT.",
    "TTTTwwTTwwTTTT",
    "TTwwwwwwwwwwTT",
    "TwKKwwwwwwKKwT",
    "TwKKKKwwKKKKwT",
    "TwKKKKwwKKKKwT",
    "TwwKKKwwKKKwwT",
    "TTXXwwKKwwXXTT",
    ".TTwwwwwwwwTT.",
    "...TwwwwwwT...",
]
PUP_FLOP = [        # floppy ear from the front: x, y on the head, grid
    (-3, 1, ["..ppp", ".pppp", "ppppp", "pppp.", "pppp.", "ppp..", ".p..."]),
    (-5, 1, ["...ppp", ".ppppp", "pppppp", "pppp..", ".pp..."]),
    (-5, -2, ["pp....", "pppp..", "ppppp.", ".ppppp", "...ppp"]),
    (-4, 1, ["...pp", ".pppp", "ppppp", "ppppp", "pppp.", ".pp.."]),
]


def flop(f, k, hx, hy):
    ex, ey, ear = PUP_FLOP[k]
    f.part(round_off(ear, 'p', 'P', 'q'), hx + ex, hy + ey, 's')
    f.part(round_off(flip(ear), 'p', 'p', 'q'), hx + 14 - ex - len(ear[0]), hy + ey, 's')


PUP_WISP = [        # tail from the front or the back
    ["..l...", ".ll...", ".lPp..", "..PpT.", ".pTTT.", ".TTTT."],
    ["....l.", "...ll.", "..lPp.", ".pPpT.", ".pTTT.", ".TTTT."],
    ["...ll.", "..lPl.", ".pPp..", ".pTTT.", ".TTTT."],
    [".l....", ".ll...", "..lPp.", ".pPpT.", ".pTTT.", ".TTTT."],
]
PUP_ROUND = [
    "...TTTTTT...",
    ".TTTTTTTTTT.",
    "TTTTTTTTTTTT",
    "TTTTTTTTTTTT",
    "TTTTTTTTTTTT",
    "TTTTTTTTTTTT",
    ".TTTTTTTTTT.",
]
PAW = [".TT.", "TTTT", "TTTT"]


PUP_PLUME = [       # the tail wisp, close to us
    ["l......", "ll.....", "lPl....", ".PPp...", ".pPpT..", "..pTTT.", "..TTTT.", "...TT.."],
    [".....l.", "....ll.", "...lPl.", "..pPP..", ".TpPp..", ".TTTp..", ".TTTT..", "..TT..."],
    ["....ll.", "..llPl.", "..PPP..", ".TpPp..", ".TTTp..", ".TTTT..", "..TT..."],
    ["..l....", ".ll....", ".lPl...", "..PPp..", ".TpPp..", ".TTTT..", ".TTTT..", "..TT..."],
]


def hound_down(k):
    f = Figure(28, 30)
    c = 14
    y = 17 - (0, 2, 3, 1)[k]
    paws = ([(-5, 0), (1, 0)], [(-6, 3), (2, 2)], [(-5, 4), (1, 4)], [(-4, 0), (0, 1)])[k]
    hind = ([(-6, 1), (2, 1)], [(-4, 1), (0, 1)], [(-6, 2), (2, 2)], [(-6, 2), (2, 2)])[k]
    for dx, dy in hind:
        f.part(swap(PAW, T='t'), c + dx, 25 - dy, 's')
    f.part(PUP_WISP[k], c + 3, y - 9, 's')
    f.part(round_off(PUP_ROUND, 'T', 'p', 't'), c - 6, y + 2, 's')
    for dx, dy in paws:
        f.part(PAW, c + dx, 25 - dy, 's')
    hx, hy = c - 7, y - 6 + (k in (0, 3))
    f.part(round_off(PUP_FACE, 'T', 'p', 'T'), hx, hy, 's')
    f.dots(["YG", "GG"], hx + 3, hy + 5)
    f.dots(["YG", "GG"], hx + 9, hy + 5)
    if k in (1, 2):
        f.part(["xX", "xx"], hx + 6, hy + 9)
    flop(f, k, hx, hy)
    return f.im


def hound_up(k):
    f = Figure(28, 30)
    c = 14
    y = 17 - (0, 2, 3, 1)[k]
    fore = ([(-5, 1), (1, 1)], [(-6, 4), (2, 4)], [(-5, 4), (1, 4)], [(-4, 2), (0, 2)])[k]
    hind = ([(-6, 0), (2, 0)], [(-5, 0), (1, 1)], [(-6, 3), (2, 2)], [(-6, 1), (2, 0)])[k]
    for dx, dy in fore:
        f.part(swap(PAW, T='t'), c + dx, 24 - dy, 's')
    hx, hy = c - 7, y - 6 + (k in (0, 3))
    nape = [''.join('.' if c == '.' else 'T' for c in r) for r in PUP_FACE]
    f.part(round_off(nape, 'T', 'p', 't'), hx, hy, 's')
    flop(f, k, hx, hy)
    f.part(round_off(PUP_ROUND, 'T', 'p', 't'), c - 6, y + 2, 's')
    for dx, dy in hind:
        f.part(PAW, c + dx, 25 - dy, 's')
    f.part(PUP_PLUME[k], c - 3 + (-2, 1, 1, -1)[k], y + 1 + (k == 2), 's')
    return f.im


# --------------------------------------------------------------------------
def sprites():
    return {
        **heroes(),
        'decoy': trimmed([decoy(k) for k in range(4)], (14, 28)),
        'hollow-down': Sprite([hollow_down(k) for k in range(4)], (14, 32)),
        'hollow-up': Sprite([hollow_up(k) for k in range(4)], (14, 32)),
        'hollow-side': Sprite([hollow_side(k) for k in range(4)], (13, 32)),
        'hound-side': Sprite([hound_side(k) for k in range(4)], (16, 26)),
        'hound-down': Sprite([hound_down(k) for k in range(4)], (14, 28)),
        'hound-up': Sprite([hound_up(k) for k in range(4)], (14, 28)),
    }
