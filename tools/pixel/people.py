"""Heroes and creatures of Witchlight in the cute pixel style.

Every figure is put together from small hand-drawn grids (head, hat, body, feet, tail).
Each part gets its own soft outline, and a pose is just another set of offsets and grids.
"""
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
# Fox witch
# --------------------------------------------------------------------------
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
HAT = [
    "............PPPP....",
    "..........PPPPPPP...",
    ".........PPPPP.PP...",
    "........PPPPP...P...",
    "........PPPPPP......",
    ".......PPPPPPP......",
    ".......PPPPPPPP.....",
    "......PPPPPPPPP.....",
    "......gGGYGGGGgg....",
    "..PPPPPPPPPPPPPPPP..",
    "PPPPPPPPPPPPPPPPPPPP",
    ".PPPPPPPPPPPPPPPPPP.",
]
DRESS = [
    "...PPPPPP...",
    "..PPPPPPPP..",
    "..PPPPPPPP..",
    ".PPPPPPPPPP.",
    ".PPPPPPPPPP.",
    "PPPPPPPPPPPP",
    "LLLLLLLLLLLL",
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
HAPPY = [".K.", "K.K"]
BOOT = ["CCC", "BBB"]


def fox(up=0, foot=(0, 0), tail=0, tip=0, eye=EYE, cast=None, lean=0):
    f = Figure(34, 40) if cast is None else Figure(42, 42)
    c, y = (16, 26 - up) if cast is None else (22, 28 - up)
    ground = 35 if cast is None else 37
    f.part(round_off(FOX_TAIL, '3', '4', '2'), c + 5 + max(0, tail), y - 2 - tail, '1')
    for k, x in enumerate((c - 4, c + 1)):
        f.part(BOOT, x, ground - foot[k], 'A')
    f.part(round_off(DRESS, 'P', 'l', 'p'), c - 6, y + 1, 'q')
    f.dots(["GG", "gg"], c - 1, y + 3)
    # arm on the far side
    f.part(["lP", "PP", "Pp", "33"], c + 5, y + 3, 'q')
    # wand in the near hand
    if cast is None:
        f.part(["D..", ".D.", ".D.", "..D"], c - 11, y - 1 + 1, 'A')
        f.part(STAR, c - 14, y - 4, 'C')
        f.part(["Pl", "PP", "PP", "33"], c - 7, y + 3, 'q')
    # head and ears sit under the hat
    hx, hy = c - 7 + lean, y - 10
    ear = round_off(FOX_EAR, '3', '4', '2')
    f.part(ear, hx - 4, hy - 7 + (tip == 1), '1')
    f.part(flip(FOX_EAR), hx + 10, hy - 7 + (tip == -1), '1')
    f.part(round_off(FOX_HEAD, '3', '4', '3'), hx, hy, '1')
    if eye is HAPPY:
        f.dots(eye, hx + 2, hy + 5)
        f.dots(eye, hx + 9, hy + 5)
    else:
        f.dots(eye, hx + 3, hy + 4)
        f.dots(eye, hx + 9, hy + 4)
    f.dots(["XX"], hx + 1, hy + 8)
    f.dots(["XX"], hx + 11, hy + 8)
    hat = HAT if tip >= 0 else HAT[:1] + HAT[1:]
    f.part(round_off(hat, 'P', 'l', 'p'), hx - 3, hy - 10, 'q')
    if cast is not None:
        f.part(["33...", "PP...", "PPP..", ".PPPl", "..PPP"] if cast == 0 else
               ["33...", "33...", "PP...", "PPP..", ".PPP.", "..PPl", "..PPP"], c - 11, y - 2 * cast, 'q')
        f.part(["D", "D", "D", "C"], c - 11, y - 4 - 2 * cast, 'A')
        if cast == 0:
            f.part(STAR, c - 13, y - 8, 'C')
            f.dots(["Y"], c - 15, y - 9)
            f.dots(["Y"], c - 8, y - 9)
        else:
            f.part(BIG_STAR, c - 14, y - 12, 'C')
            for x, yy in ((c - 19, y - 9), (c - 14, y - 17), (c - 17, y - 2)):
                f.dots([".Y.", "YwY", ".Y."], x, yy)
    return f.im


# --------------------------------------------------------------------------
# Bear druid
# --------------------------------------------------------------------------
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
CROWN = [
    "..II...II..II...II..",
    "IIJJ.IIJJxIIJJ.IIJJ.",
    ".JJJjJJjxYxJJjjJJJj.",
    "...jj..jjxjj..jjj...",
]
BEAR_BODY = [
    "....JJJJJJJJJJ....",
    "..JJJJJJJJJJJJJJ..",
    ".JJJJJJJJJJJJJJJJ.",
    "JJJJJJJFFFFJJJJJJJ",
    "JJJJJFFFFFFFFJJJJJ",
    "JJJJFFFFFFFFFFJJJJ",
    "JJJJFFFFFFFFFFJJJJ",
    "JJJJFFFFFFFFFEJJJJ",
    "JJJJCFFFFFFFECJJJJ",
    ".JJ.CCEEEEEECC.JJ.",
]
SPROUT = [
    ".II...II.",
    "IIJJ.IJJJ",
    ".JJJjJJj.",
    "...jjj...",
    "....j....",
]


def bear(up=0, foot=(0, 0), sway=0, eye=("wK", "KK", "KK"), ear=0):
    f = Figure(38, 38)
    c = 17
    y = 24 - up
    for k, x in enumerate((c - 6, c + 2)):
        f.part(["CCCC", "CCCC", "BBBB"], x, 32 - foot[k], 'A')
    f.part(round_off(BEAR_BODY, 'J', 'I', 'j'), c - 9, y - 1, 'h')
    f.dots(["GG"], c - 1, y)
    # staff with a sprout
    f.part(["DC"] * 17, c + 12, 18 - (up > 0), 'A')
    f.part(SPROUT, c + 9 + sway, 13 - (up > 0), 'h')
    f.part(["JJJ.", "IJJJ", ".JJJ", ".DCC", ".CCB"], c + 8, y + 1, 'h')
    f.part([".JJJ", "IJJJ", "JJJ.", "DCC.", "CCB."], c - 12, y + 1 + (foot[0] > 0), 'h')
    hx, hy = c - 9, y - 12
    f.part(round_off(BEAR_EAR, 'C', 'D', 'C'), hx - 2, hy - 6 + ear, 'A')
    f.part(flip(BEAR_EAR), hx + 13, hy - 6 + ear, 'A')
    f.part(round_off(BEAR_HEAD, 'C', 'D', 'B'), hx, hy, 'A')
    f.dots(eye, hx + 3, hy + 5)
    f.dots(eye, hx + 13, hy + 5)
    f.dots(["KK"], hx + 8, hy + 8)
    f.dots(["XX"], hx + 2, hy + 9)
    f.dots(["XX"], hx + 14, hy + 9)
    f.part(CROWN, hx - 1, hy - 2, 'h')
    return f.im


# --------------------------------------------------------------------------
# Otter hunter
# --------------------------------------------------------------------------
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
OTTER_BODY = [
    "..JJJJJJ..",
    ".JJ0000JJ.",
    ".J000000J.",
    "7700000077",
    "7700000077",
    "BBBBBBBBBB",
    "7700000077",
    ".77000077.",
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


def otter(up=0, foot=(0, 0), tail=0, flutter=0, eye=EYE):
    f = Figure(34, 38)
    c = 16
    y = 24 - up
    f.part(round_off(OTTER_TAIL, '7', '8', '6'), c + 4, y + 1 - tail, 'A')
    for k, x in enumerate((c - 4, c + 1)):
        f.part(["777", "666"], x, 33 - foot[k], 'A')
    f.part(OTTER_BODY, c - 5, y + 1, 'A')
    f.part(["JJ", "77", "76"], c + 4, y + 3, 'A')
    f.part(BOW, c - 12, y - 1, 'A')
    f.part([".JJ", "777", "77."], c - 8, y + 3, 'A')
    hx, hy = c - 8, y - 10
    f.part([".77.", "7887", "7XX7", ".77."], hx - 2, hy, 'A')
    f.part([".77.", "7777", "7XX7", ".77."], hx + 14, hy, 'A')
    f.part(round_off(OTTER_HEAD, '7', '8', '7'), hx, hy, 'A')
    f.dots(eye, hx + 3, hy + 4)
    f.dots(eye, hx + 11, hy + 4)
    f.dots(["XX"], hx + 1, hy + 9)
    f.dots(["XX"], hx + 13, hy + 9)
    f.part(FEATHER, hx + 11, hy - 10 + flutter, '1')
    f.part(round_off(CAP, 'J', 'I', 'j'), hx, hy - 6, 'h')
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
STEP = ((0, 0), (2, 0), (0, 0), (0, 2))
UP = (0, 1, 0, 1)


def sprites():
    return {
        'fox-witch-down': Sprite([fox(UP[k], STEP[k], (0, 1, 0, -1)[k], (0, 1, 0, -1)[k]) for k in range(4)], (16, 37)),
        'fox-witch-cast': Sprite([fox(0, (0, 0), 0, 0, EYE, 0), fox(1, (0, 0), 2, 1, HAPPY, 1)], (22, 39)),
        'bear-druid-down': Sprite([bear(UP[k], STEP[k], (0, 1, 0, -1)[k]) for k in range(4)], (16, 35)),
        'otter-hunter-down': Sprite([otter(UP[k], STEP[k], (0, 1, 0, -1)[k], (0, 1, 0, 0)[k]) for k in range(4)], (16, 35)),
        'hollow-down': Sprite([hollow_down(k) for k in range(4)], (14, 32)),
        'hollow-up': Sprite([hollow_up(k) for k in range(4)], (14, 32)),
        'hollow-side': Sprite([hollow_side(k) for k in range(4)], (13, 32)),
        'hound-side': Sprite([hound_side(k) for k in range(4)], (16, 26)),
        'hound-down': Sprite([hound_down(k) for k in range(4)], (14, 28)),
        'hound-up': Sprite([hound_up(k) for k in range(4)], (14, 28)),
    }
