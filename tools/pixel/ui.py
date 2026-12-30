"""Lettering, logo, icons and frames for the menus.

Letters are drawn as strips of text: a `#` is a pixel, a dot is empty, and a space separates two letters.
"""
import numpy as np
from pix import Art, Sprite

CHARACTERS = " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?'-+=/()%&"

# How wide a space is and how many empty pixels follow every other letter.
ADVANCE = {'font': {'space': 3, 'gap': 1}, 'font-big': {'space': 5, 'gap': 1}}

# Capitals in rows 0 to 6, small letters from row 2, two rows below the line.
SMALL = {
    'ABCDEFGHIJKLM': '''
.###. ####. .###. ####. #### #### .###. #...# ### ...# #...# #... #...#
#...# #...# #...# #...# #... #... #...# #...# .#. ...# #..#. #... ##.##
#...# #...# #.... #...# #... #... #.... #...# .#. ...# #.#.. #... #.#.#
##### ####. #.... #...# ###. ###. #.### ##### .#. ...# ##... #... #.#.#
#...# #...# #.... #...# #... #... #...# #...# .#. ...# #.#.. #... #...#
#...# #...# #...# #...# #... #... #...# #...# .#. #..# #..#. #... #...#
#...# ####. .###. ####. #### #... .###. #...# ### .##. #...# #### #...#
''',
    'NOPQRSTUVWXYZ': '''
#...# .###. ####. .###. ####. .###. ##### #...# #...# #.....# #...# #...# #####
##..# #...# #...# #...# #...# #...# ..#.. #...# #...# #..#..# #...# #...# ....#
##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #..#..# .#.#. .#.#. ...#.
#.#.# #...# ####. #...# ####. .###. ..#.. #...# #...# #..#..# ..#.. ..#.. ..#..
#..## #...# #.... #.#.# #.#.. ....# ..#.. #...# .#.#. #.#.#.# .#.#. ..#.. .#...
#..## #...# #.... #..#. #..#. #...# ..#.. #...# .#.#. .#...#. #...# ..#.. #....
#...# .###. #.... .##.# #...# .###. ..#.. .###. ..#.. .#...#. #...# ..#.. #####
''',
    'abcdefghijklm': '''
.... #... .... ...# .... .## .... #... # .# #... #. .....
.... #... .... ...# .... #.. .... #... . .. #... #. .....
.##. ###. .##. .### .##. ### .### ###. # .# #..# #. ####.
...# #..# #..# #..# #..# #.. #..# #..# # .# #.#. #. #.#.#
.### #..# #... #..# #### #.. #..# #..# # .# ##.. #. #.#.#
#..# #..# #..# #..# #... #.. #..# #..# # .# #.#. #. #.#.#
.### ###. .##. .### .### #.. .### #..# # .# #..# .# #.#.#
.... .... .... .... .... ... ...# .... . .# .... .. .....
.... .... .... .... .... ... .##. .... . #. .... .. .....
''',
    'nopqrstuvwxyz': '''
.... .... .... .... ... .... ... .... ..... ..... ..... .... ....
.... .... .... .... ... .... #.. .... ..... ..... ..... .... ....
###. .##. ###. .### #.# .### ### #..# #...# #...# #...# #..# ####
#..# #..# #..# #..# ##. #... #.. #..# #...# #...# .#.#. #..# ...#
#..# #..# #..# #..# #.. .##. #.. #..# .#.#. #.#.# ..#.. #..# .##.
#..# #..# #..# #..# #.. ...# #.. #..# .#.#. #.#.# .#.#. #..# #...
#..# .##. ###. .### #.. ###. .## .### ..#.. .#.#. #...# .### ####
.... .... #... ...# ... .... ... .... ..... ..... ..... ...# ....
.... .... #... ...# ... .... ... .... ..... ..... ..... .##. ....
''',
    '0123456789': '''
.##. .#. .##. .##. ...#. #### .##. #### .##. .##.
#..# ##. #..# #..# ..##. #... #..# ...# #..# #..#
#..# .#. ...# ...# .#.#. ###. #... ...# #..# #..#
#..# .#. ..#. .##. #..#. ...# ###. ..#. .##. .###
#..# .#. .#.. ...# ##### ...# #..# ..#. #..# ...#
#..# .#. #... #..# ...#. #..# #..# .#.. #..# #..#
.##. ### #### .##. ...#. .##. .##. .#.. .##. .##.
''',
    ".,:;!?'-+=/()%&": '''
. . . . # .##. # ... ..... .... ..# .# #. ##..# .##..
. . . . # #..# # ... ..... .... ..# #. .# ##..# #..#.
. . # # # ...# . ... ..#.. .... .#. #. .# ...#. #.#..
. . . . # ..#. . ... ..#.. #### .#. #. .# ..#.. .#...
. . . . # .#.. . ### ##### .... .#. #. .# .#... #.#.#
. . . . . .... . ... ..#.. #### #.. #. .# #..## #..#.
# # # # # .#.. . ... ..#.. .... #.. .# #. #..## .##.#
. # . # . .... . ... ..... .... ... .. .. ..... .....
''',
}

# Capitals in rows 0 to 13, small letters from row 5, four rows below the line.
BIG = {
    'ABCDEFGH': '''
...##...... #######.. ...####.. #######... ########. ########. ...####... ##.....##.
...###..... ########. ..######. ########.. ######### ######### ..######.. ###....###
....###.... .##...### .###..### .##...###. .##....## .##....## .###..###. .##....##.
...##.##... .##....## .##....## .##....##. .##.....# .##.....# .##....##. .##....##.
...##.##... .##....## ##....... .##.....## .##...... .##...... ##........ .##....##.
...##.##... .##...### ##....... .##.....## .##..#... .##..#... ##........ .##....##.
..##...##.. .#######. ##....... .##.....## .######.. .######.. ##........ .########.
..##...##.. .#######. ##....... .##.....## .######.. .######.. ##...##### .########.
.#########. .##...### ##....... .##.....## .##..#... .##..#... ##...##### .##....##.
.#########. .##....## ##....... .##.....## .##...... .##...... ##.....##. .##....##.
.##.....##. .##....## .##....## .##....##. .##.....# .##...... .##....##. .##....##.
##.......## .##...### .###..### .##...###. .##....## .##...... .###..###. .##....##.
###......## ########. ..######. ########.. ######### .###..... ..######.. .###...###
.##......## #######.. ...####.. #######... ########. ..##..... ...####... ..##....##
''',
    'IJKLMNOP': '''
##.. ..####. ##.....##. ##....... ###.......##. ###.....##. ...####... #######..
###. ..##### ###...###. ###...... ####.....###. ####....### ..######.. ########.
.##. ....##. .##..###.. .##...... .####...####. .####...##. .###..###. .##...###
.##. ....##. .##.###... .##...... .####...####. .####...##. .##....##. .##....##
.##. ....##. .#####.... .##...... .##.##.##.##. .##.##..##. ##......## .##....##
.##. ....##. .####..... .##...... .##.##.##.##. .##.##..##. ##......## .##....##
.##. ....##. .####..... .##...... .##..###..##. .##..##.##. ##......## .##...###
.##. ....##. .#####.... .##...... .##..###..##. .##..##.##. ##......## .#######.
.##. ....##. .##.###... .##...... .##...#...##. .##...####. ##......## .######..
.##. ....##. .##..##... .##...... .##.......##. .##...####. ##......## .##......
.##. ##..##. .##..###.. .##...... .##.......##. .##....###. .##....##. .##......
.##. ##.###. .##...##.. .##....## .##.......##. .##....###. .###..###. .##......
.### #####.. .###..#### .######## .###......### .###....##. ..######.. .###.....
..## .###... ..##...### #######.. ..##.......## ..##....##. ...####... ..##.....
''',
    'QRSTUVWXYZ': '''
...####... #######... ..#####.. ########## ##....##. ##.....##. ##........##. ##.....## ##......## .########
..######.. ########.. .#######. ########## ###...### ###....### ###.......### ###...### ###....### #########
.###..###. .##...###. ###...### ##..##..## .##....## .##....##. .##.......##. .##...##. .##....##. ##....###
.##....##. .##....##. ##.....## #...##...# .##....## .##....##. .##.......##. .###.###. .###..###. #.....##.
##......## .##....##. ##....... ....##.... .##....## .##....##. .##...#...##. ..##.##.. ..##..##.. .....###.
##......## .##...###. ####..... ....##.... .##....## ..##..##.. .##...#...##. ..#####.. ..######.. ....###..
##......## .#######.. .######.. ....##.... .##....## ..##..##.. .##..###..##. ...###... ...####... ....##...
##......## .######... ..######. ....##.... .##....## ..##..##.. .##..###..##. ...###... ....##.... ...###...
##......## .##.###... .....#### ....##.... .##....## ..##..##.. .##.##.##.##. ..#####.. ....##.... ..###....
##..##..## .##..##... .......## ....##.... .##....## ...####... ..####.####.. ..##.##.. ....##.... ..##.....
.##..####. .##..###.. ##.....## ....##.... .##....## ...####... ..####.####.. .###.###. ....##.... .###....#
.###..###. .##...##.. ###...### ....##.... .###..### ...####... ..###...###.. .##...##. ....##.... ###....##
..######## .###..#### .#######. ....###... ..######. ....##.... ...##...##... ###...### ....###... #########
...####.## ..##...### ..#####.. .....##... ...####.. ....##.... ...##...##... ##.....## .....##... ########.
''',
    'abcdefghi': '''
......... ##....... ........ .....##.. ........ ...###. ......... ##....... .##.
......... ###...... ........ .....###. ........ ..##### ......... ###...... ####
......... .##...... ........ ......##. ........ ..##.## ......... .##...... ####
......... .##...... ........ ......##. ........ ..##... ......... .##...... .##.
......... .##...... ........ ......##. ........ ..##... ......... .##...... ....
..#####.. .##.###.. ..####.. ..###.##. ..####.. ######. ..###.### .##.###.. ##..
.#######. .#######. .######. .#######. .######. ######. .######## .#######. ###.
.##...##. .###..### ###..### ###..###. ###..### ..##... ###..###. .###..##. .##.
..######. .##....## ##...... ##....##. ##....## ..##... ##....##. .##...##. .##.
.#######. .##....## ##...... ##....##. ######## ..##... ##....##. .##...##. .##.
##....##. .##....## ##...... ##....##. ##...... ..##... ##....##. .##...##. .##.
##...###. .###..### ###..### ###..###. ###...## ..##... ###..###. .##...##. .##.
######### .#######. .######. .######## .####### ..###.. .#######. .##...### .###
.####..## .##.###.. ..####.. ..###..## ..#####. ...##.. ..###.##. .##....## ..##
......... ......... ........ ......... ........ ....... ......##. ......... ....
......... ......... ........ ......... ........ ....... ##...###. ......... ....
......... ......... ........ ......... ........ ....... .######.. ......... ....
......... ......... ........ ......... ........ ....... ..####... ......... ....
''',
    'jklmnopqr': '''
...##. ##....... ##.. ............ ......... ........ ......... ......... .......
..#### ###...... ###. ............ ......... ........ ......... ......... .......
..#### .##...... .##. ............ ......... ........ ......... ......... .......
...##. .##...... .##. ............ ......... ........ ......... ......... .......
...... .##...... .##. ............ ......... ........ ......... ......... .......
..##.. .##..###. .##. ##..##..##.. ##..###.. ..####.. ##..###.. ..###.##. ##..##.
..###. .##.###.. .##. ###########. ########. .######. ########. .#######. #######
...##. .#####... .##. .##..##..##. .###..##. ###..### .###..### ###..###. .###.##
...##. .####.... .##. .##..##..##. .##...##. ##....## .##....## ##....##. .##....
...##. .####.... .##. .##..##..##. .##...##. ##....## .##....## ##....##. .##....
...##. .#####... .##. .##..##..##. .##...##. ##....## .##....## ##....##. .##....
...##. .##.###.. .##. .##..##..##. .##...##. ###..### .###..### ###..###. .##....
...##. .##..#### .### .##..##..### .##...### .######. .#######. .#######. .###...
...##. .##...### ..## .##..##...## .##....## ..####.. .##.###.. ..###.##. ..##...
...##. ......... .... ............ ......... ........ .##...... ......##. .......
##.##. ......... .... ............ ......... ........ .##...... ......##. .......
#####. ......... .... ............ ......... ........ .###..... ......### .......
.###.. ......... .... ............ ......... ........ ..##..... .......## .......
''',
    'stuvwxyz': '''
....... ...... ......... ......... ............. ......... ........ ........
....... ...#.. ......... ......... ............. ......... ........ ........
....... ..##.. ......... ......... ............. ......... ........ ........
....... ..##.. ......... ......... ............. ......... ........ ........
....... ..##.. ......... ......... ............. ......... ........ ........
.#####. ###### ##...##.. ##....##. ##........##. ##.....## ##...##. .#######
####### ###### ###..###. ###...### ###..##...### ###...### ###..### ########
##...## ..##.. .##...##. .##....## .##...##...## .###.###. .##...## #...###.
####... ..##.. .##...##. .##....## .##...##...## ..#####.. .##...## ...###..
.#####. ..##.. .##...##. ..##..##. .##..####..## ...###... .##...## ..###...
...#### ..##.. .##...##. ..##..##. ..##.####.##. ..#####.. .##...## .###....
##...## ..##.. .##..###. ..##..##. ..####..####. .###.###. .###.### ###....#
####### ..#### .######## ...####.. ...##....##.. ###...### ..###### ########
.#####. ...### ..###..## ....##... ...##....##.. ##.....## ...##.## #######.
....... ...... ......... ......... ............. ......... ......## ........
....... ...... ......... ......... ............. ......... ##...### ........
....... ...... ......... ......... ............. ......... .######. ........
....... ...... ......... ......... ............. ......... ..####.. ........
''',
    '0123456789': '''
..####.. ..##.. ..####.. ..####.. .....###. ######## ..####.. ######## ..####.. ..####..
.######. .###.. .######. .######. ....####. ######## .######. ######## .######. .######.
###..### ####.. ###..### ###..### ....####. ##.....# ###..### ##....## ###..### ###..###
##....## #.##.. ##....## ##....## ...##.##. ##...... ##....## #.....## ##....## ##....##
##....## ..##.. ......## ......## ...##.##. ##.###.. ##...... .....### ##....## ##....##
##....## ..##.. .....### .....### ..##..##. #######. ##.###.. .....##. ###..### ##....##
##....## ..##.. ....###. ...####. ..##..##. ###..### #######. ....###. .######. ###..###
##....## ..##.. ...###.. ...####. .##...##. ......## ###..### ....##.. .######. .#######
##....## ..##.. ..###... .....### ######### ......## ##....## ...###.. ###..### ..###.##
##....## ..##.. .###.... ......## ######### ......## ##....## ...##... ##....## ......##
##....## ..##.. ###..... ##....## ......##. ##....## ##....## ...##... ##....## ##....##
###..### ..##.. ##....## ###..### ......##. ###..### ###..### ..###... ###..### ###..###
.######. ###### ######## .######. .....#### .######. .######. ..##.... .######. .######.
..####.. ###### ######## ..####.. .....#### ..####.. ..####.. ..##.... ..####.. ..####..
''',
    ".,:;!?'-+=": '''
... ... ... ... ### ..####.. ### ...... ........ ........
... ... ... ... ### .######. ### ...... ........ ........
... ... ... ... ### ###..### .## ...... ........ ........
... ... ... ... ### ##....## .#. ...... ........ ........
... ... ... ... ### ......## ... ...... ........ ........
... ... ### ### ### .....### ... ...... ...##... ........
... ... ### ### .#. ....###. ... ...... ...##... ########
... ... ### ### .#. ...###.. ... ...... ...##... ########
... ... ... ... .#. ...##... ... ###### ######## ........
... ... ... ... ... ...##... ... ###### ######## ........
... ... ... ... ... ........ ... ...... ...##... ########
### ### ### ### ### ..###... ... ...... ...##... ########
### ### ### ### ### ..###... ... ...... ...##... ........
### ### ### ### ### ..###... ... ...... ........ ........
... .## ... .## ... ........ ... ...... ........ ........
... ##. ... ##. ... ........ ... ...... ........ ........
''',
    '/()%&': '''
......## ...## ##... .###....##. ..####.....
......## ..### ###.. #####...##. .######....
.....##. .###. .###. ##.##..##.. .##..##....
.....##. .##.. ..##. ##.##..##.. .##..##....
....##.. ##... ...## #####.##... .##.###....
....##.. ##... ...## .###..##... ..####.....
...##... ##... ...## .....##.... .####......
...##... ##... ...## ....##..... #####...##.
..##.... ##... ...## ...##..###. ##.###..##.
..##.... ##... ...## ...##.##### ##..###.##.
.##..... .##.. ..##. ..##..##.## ##...####..
.##..... .###. .###. ..##..##.## ###..####..
##...... ..### ###.. .##...##### .#########.
##...... ...## ##... .##....###. ..####..###
''',
}


KEY = {  # one letter per colour
    'K': ('line', 0), 'k': ('line', 1),
    'm': ('mint', 0), 'n': ('mint', 1), 'M': ('mint', 2), 'N': ('mint', 3),
    'a': ('gold', 0), 'g': ('gold', 1), 'G': ('gold', 2), 'W': ('gold', 3),
    'r': ('fox', 0), 'o': ('fox', 1), 'O': ('fox', 2), 'f': ('fox', 3), 'F': ('fox', 4),
    'b': ('blue', 0), 'B': ('blue', 1), 'c': ('blue', 2), 'C': ('blue', 3),
    'd': ('leaf', 0), 'l': ('leaf', 1), 'L': ('leaf', 2), 'e': ('leaf', 3), 'E': ('leaf', 4),
    's': ('stone', 0), 't': ('stone', 1), 'S': ('stone', 2), 'T': ('stone', 3), 'U': ('stone', 4),
    'h': ('bone', 0), 'i': ('bone', 1), 'w': ('bone', 2),
    'p': ('plum', 0), 'q': ('plum', 1), 'Q': ('plum', 2), 'P': ('plum', 3), 'R': ('plum', 4),
    'x': ('pink', 0), 'X': ('pink', 1),
    '1': ('wood', 0), '2': ('wood', 1), '3': ('wood', 2), '4': ('wood', 3), '5': ('wood', 4), '6': ('wood', 5),
}

# Everything stands on wood, paper or the forest floor, so each icon has its own dark edge.
ICONS = {
    'icon-light': '''
.....m.....
....mnm....
....mnnm...
.m.mnnnm...
.mmnnMnnmm.
.mnnMMMnnm.
mnnMMNMMnnm
mnMMNNNMMnm
mnMKNNNKMnm
mnMKNNNKMnm
.mnMNNNMnm.
..mmmmmmm..
''',
    'icon-mote': '''
.........a.
..OOOOO.aWa
.OaggggO.a.
OagGGGGgO..
OgGWWGGgO..
OgGWGGGgO..
OgGGGGggO..
OggGGGgaO.a
.OgggaaO...
..OOOOO....
''',
    'icon-moon': '''
....bbbb...
..bbBBb....
.bBBBb.....
.bBcBb...C.
bBccBb..CCC
bBcBBb...C.
bBcBBBb....
bBBBBBBbbbb
.bBBBBBBBb.
.bbBBBBBb..
...bbbbb...
''',
    'icon-sun': '''
.....O.....
.O..OOO..O.
..OOaaaOO..
..OagggaO..
.OagGGGgaO.
OOagGWGgaOO
.OagGGGgaO.
..OagggaO..
..OOaaaOO..
.O..OOO..O.
.....O.....
''',
    'icon-nature': '''
.......dddd
....dddEEEd
..ddeEEEeLd
.deEEEeLLLd
.dEEEeLeLd.
deEEeLeLLd.
deeLLeLLd..
dLLeLLLld..
.dLLLLld...
dLdddddd...
dd.........
''',
    'icon-night': '''
....KKKK...
..KKGGK....
.KGWGK.....
.KWGGK...C.
KGWGgK..CWC
KGGGgK...C.
KGGGggK....
KGGGgggKKKK
.KGGGggggK.
.KKggggaK..
...KKKKK...
''',
    'icon-lock': '''
...KKKKK...
..KUTTTSK..
.KUSKKKSSK.
.KTK...KSK.
KKKKKKKKKKK
KGGGGGGGGgK
KGggKKKggaK
KgggKKKgaaK
KggggKggaaK
KgaaaaaaaaK
.KKKKKKKKK.
''',
    'icon-key-space': '''
..KKKKKKKKKKKKKKKKKKKKK..
.KUUUUUUUUUUUUUUUUUUUUUK.
KUUUUUUUUUUUUUUUUUUUUUUTK
KUUUUKUUUUUUUUUUUUUKUUUTK
KUUUUKUUUUUUUUUUUUUKUUUTK
KUUUUKKKKKKKKKKKKKKKUUUTK
KTUUUUUUUUUUUUUUUUUUUUTTK
KSTTTTTTTTTTTTTTTTTTTTTSK
KSSSSSSSSSSSSSSSSSSSSSSSK
.KtSSSSSSSSSSSSSSSSSSStK.
..KKKKKKKKKKKKKKKKKKKKK..
''',
    'icon-mouse': '''
..KKKKKKK..
.KOOOKUUTK.
KOfOOKUUUTK
KOOOOKUUUTK
KOOOOKUUUTK
KKKKKKKKKKK
KUUUUUUUUTK
KUUUUUUUUTK
KUUUUUUUTTK
KTUUUUUTTSK
.KTTTTTTSK.
..KKKKKKK..
''',
    'spell-hex': '''
..................K.....
.................KGK....
.......KKKKK...KKGWGKK..
....KKKPPPQQKKKgGWWWGgK.
...KPPPPPPPQQQqKgGWGgK..
..KPPRRPPPPQQQQKgGgGgK..
.KPPRRwwwwwwwQQKaKKKaK..
.KPPRwwwwwwwwwQqKK..K...
KQPPRwwKKwKKwwQqqqK.....
KQPPwwKKKwKKKwwqqqK.....
KQQQwwKKKwKKKwiqqqK.....
KQQQiwwwwKwwwwiqqqK.....
KQQQQiiwwwwwiiqqqqK.....
KQQQQQQwKwKiqqqqqqK.....
.KQQQQQiiiiiqqqqqK......
.KqqqqqqqqqqqqqqqK......
..KqqqqqqqqqqqqqK.......
...KqqqqqqqqqqqK........
....KKKqqqqqKKK.........
.......KKKKK............
''',
    'spell-mark': '''
.................KK.....
.......KKKKK....KxXK....
.....KKaaaaaKK.KxXXKKK..
...KKaaGGGGGaaKxXXK5xxK.
..KaaGGGGGGgggKXXK5xXXK.
..KaGGGooooogK6XK5xXXxK.
.KaGGGooooooK6KK5xXXxK..
.KaGGooGGGGK6KggKXXxK...
KaGGooGGGGK6KooggKKK....
KaGGooGGoK6KGooggaK.....
KaGGooGGK6KGGooggaK.....
KaGGooGGoKoGGooggaK.....
KaGgooGGGGGGGooggaK.....
.KaggooGGGGGooggaK......
.KagggooooooogggaK......
..KagggooooogggaK.......
..KaagggggggggaaK.......
...KKaagggggaaKK........
.....KKaaaaaKK..........
.......KKKKK............
''',
    'spell-roots': '''
...........KKKKK........
..........KeeeeLK.......
.........KeeLLeeLK......
.......KKKeLLKKeLK......
......KwieeLK.KeLK......
.......KKeeLK.KeLK......
........KLeeLKLLK.......
..KKKK...KLeeLKK........
.KeeeLK...KeeLKK..KKKK..
KeLLLeLK..KeeLiwKKeeeLK.
KeLKKeeLKKLeeLKKKeeLLeLK
KeLKKLeLKKeeLLK.KeLLKeLK
.KLKKLeLKKeeLK.KeeLKKeLK
..KKKLeLKKeeLK.KeeLKKLK.
..KwiLeLLKeeLK.KeeLiwK..
...KKKKKKKKKKKKKKKKKKK..
....K333KK3333KK333K....
...K33223332233332233K..
..K222222222222222222K..
...KKKKKKKKKKKKKKKKKK...
''',
    'skill-haste': '''
.....KKKKKKKKKKKK.......
....K344444444443K......
.....KKKKKKKKKKKK.......
......KTUUUUUUTK...K....
......KTggggggTK..KGK...
......KTGGGGGgTK.KGWGK..
.......KTGGGGTK...KGK...
........KTGGTK.....K....
.........KGgK...........
........KTGTTK..........
.......KTTGTTTK.........
..K...KTTTGTTTTK........
.KGK..KTTGGGTTTK........
KGWGK.KTGGGGGgTK........
.KGK..KTgggggaTK........
..K..KKKKKKKKKKKK.......
....K344444444443K......
.....KKKKKKKKKKKK.......
''',
    'skill-pockets': '''
.........K..............
........KGK....K........
.......KGWGK..KGK.......
........KGK..KGWGK......
...KK....K..KKKGKKK.....
..KGgK.KKKKKGGKKGgaK....
..KgaKKGGgKGWWGKgaaK....
...KKKGWGgKGWGgKKKK.....
....K33GgaKKggaK333K....
...K5444444444444433K...
....KKKrrrrrrrrrKKK.....
....K444r66666r4443K....
...K44555rrrrr444433K...
..K4455544444444444333K.
..K4555444444444444332K.
..K4554444444444443332K.
..K444444444444433332K..
...K4444444433333322K...
....KK333333332222KK....
......KKKKKKKKKKKK......
''',
    'skill-tools': '''
.......KKKKKKK..........
.....KKTUUUUTTKK........
....KTUUTTTTTTSSK.......
....KTTTTSSSSSStK.......
....KSSStttttttsK.......
.....KKKK454KKKK........
........K543K....K......
........K543K...KCK.....
........K543K..KCWCK....
........K543K.KCWCBBK...
........K543KKCWCBBBbK..
........K543KKBCBBBbbK..
........K543K.KBBBbbK...
........K543K..KBbbK....
........K543K...KbK.....
........KrOrK....K......
........K543K...........
........K543K...........
........K332K...........
.........KKK............
''',
    'skill-fox': '''
...KK.........KK........
..KOOK.......KOOK.......
..KOfOK.....KOfOK.......
..KOFFOKKKKKOFFOK...KK..
..KOFOOOOOOOOOFOK..KOOK.
..KOOOOOOOOOOOOOK.KOOOoK
..KOOKKOOOOOKKOOK.KOOOoK
..KOKWKKOOOKKWKOK.KwOOoK
..KOKKKKOOOKKKKOK.KwwOoK
..KwOKKOwwwOKKOwK.KwwoK.
...KwwwwKKKwwwwK..KKoK..
....KwwwwKwwwwK..K3KK...
.....KKwwwwwKK..K33K....
....KooKKKKKooKK33K.....
...KOOOwwwwwOOOK3K......
...KOOwwwwwwwOOKK.......
....KKwwwwwwwKK.........
......KKKKKKK...........
''',
    'skill-bear': '''
....KKKKK....KKKKK......
...KXwwXXK..KXXXXXK.....
..KXwwXXXXKKXXXXXXxK....
.KXwwXXXXXXXXXXXXXxxK...
.KXwXXXXXXMXXXXXXXxxK...
.KXXXXXXXNMXXXXXXxxxK...
.KXXXXXXMNMMXXXXXxxxK...
.KXXXXXXMNNMMXXXXxxxK...
..KXXXXMMNNNMXXXxxxK....
...KXXXMNKNKMXXxxxK.....
....KXXMNKNKMXxxxK......
.....KXXMNNMXxxxK.......
......KXXXXXxxxK........
.......KXXXxxxK.........
........KXxxxK..........
.........KxxK...........
..........KK............
''',
}

STAR = '''
....K....
...KgK...
KKKGGgKKK
KGWWGGgaK
.KGWGGgK.
..KGGgK..
.KGGgGgK.
.KgKKKgK.
..K...K..
'''

# The levels of a part: a gem in the upgrade window, and a small pip at the foot of the tower.
GEM = """
...1...
..121..
.12341.
1234351
.13351.
..151..
...1...
"""
PIP = """
.000.
02330
02350
03550
.000.
"""
GEM_COLOURS = {  # edge, light, shine, body, shade
    'sun': [('fox', 1), ('gold', 2), ('gold', 3), ('gold', 1), ('fox', 3)],
    'nature': [('leaf', 0), ('leaf', 4), ('grass', 5), ('leaf', 3), ('leaf', 2)],
    'moon': [('blue', 0), ('blue', 3), ('gold', 3), ('blue', 2), ('blue', 1)],
    'empty': [('wood', 2), ('wood', 3), ('wood', 3), ('wood', 3), ('wood', 3)],
}


PLUS = ['''
.............
.............
.....KKK.....
....KGGgK....
...KKGWgKK...
..KGGGggggK..
..KGWGgggaK..
..KggGggaaK..
...KKGgaKK...
....KgaaK....
.....KKK.....
.............
.............
''', '''
.............
.....KKK.....
....KgGgK....
....KGWgK....
.KKKKGggKKKK.
.KgGGGgggggK.
.KGWWGggggaK.
.KggGGgggaaK.
.KKKKGgaKKKK.
....KggaK....
....KgaaK....
.....KKK.....
.............
''']
SPARKS = {  # where the plus twinkles in each frame
    1: [(1, 2)],
    2: [(1, 1), (1, 2), (1, 3), (0, 2), (2, 2), (11, 10)],
    3: [(11, 9), (11, 10), (11, 11), (10, 10), (12, 10)],
}

CURSOR = '''
..KKK.........
.KwwwK........
.KwwwK........
.KwwwK........
.KwwwKKK......
.KwwwKwwKKK...
.KwwwKwwKwwK..
.KwwwwwwKwwK..
KwKwwwwwwwwwK.
KwwwwwwwwwwwK.
KiwwwwwwwwwiK.
.KiwwwwwwwiK..
..KOOOOOOOK...
..KfOOOOOoK...
..KOOOOOooK...
...KKKKKKK....
'''

GRAB = '''
..............
..............
..............
..............
..KKKKKKKKK...
.KwwKwwKwwwK..
.KwwKwwKwwwwK.
.KwwwwwwwwwwK.
KwKwwwwwwwwwK.
KwwwwwwwwwwwK.
KiwwwwwwwwwiK.
.KiwwwwwwwiK..
..KOOOOOOOK...
..KfOOOOOoK...
..KOOOOOooK...
...KKKKKKK....
'''

CORNER = '''
.wwww
wwwww
wwkkk
wwk..
wwk..
'''


def gem(shape, name):
    """A gem in the colours of an element."""
    edge, light, shine, body, shade = GEM_COLOURS[name]
    return drawing(shape, {'0': ('line', 0), '1': edge, '2': light, '4': shine, '3': body, '5': shade})


def lettering(strips, w, h):
    """One frame for every character, in the order of CHARACTERS."""
    shapes = {' ': ['']}
    for letters, strip in strips.items():
        rows = [row.split() for row in strip.strip('\n').split('\n')]
        shapes |= {letter: [row[k] for row in rows] for k, letter in enumerate(letters)}
    ink = {'#': ('line', 0)}
    return Sprite([drawing('\n'.join(shapes[letter]), ink, w, h) for letter in CHARACTERS], (0, 0))


def drawing(text, key=KEY, w=0, h=0):
    """A picture from a grid of letters, as large as the grid unless told otherwise."""
    rows = text.strip('\n').split('\n')
    a = Art(w or len(rows[0]), h or len(rows))
    a.rows(0, 0, text, key)
    return a


def merge():
    """A golden plus that grows and twinkles."""
    frames = [drawing(PLUS[k > 0]) for k in range(4)]
    for k, sparks in SPARKS.items():
        frames[k].dots(sparks, 'gold', 3)
    return Sprite(frames, (0, 0))


def moon(face, light, rim, eyes, badge=None):
    """A full moon for every night: a sleeping one is still far away."""
    a = Art(21, 21)
    a.fill(a.ellipse(10, 10, 9, 9), *rim)
    a.fill(a.ellipse(9.4, 9.4, 7.6, 7.6), *face)
    a.fill(a.ellipse(7.4, 7.2, 4, 3.6), *light)
    for x, y, r in ((14.5, 6.5, 1.3), (5.5, 13.5, 1.5), (13.5, 14.5, 1)):
        a.fill(a.ellipse(x, y, r, r), *rim)
    a.outline()
    a.dots([(x + dx, 10 + dy) for x in (7, 13) for dx, dy in eyes], 'line', 0)
    a.dots([(9, 13), (10, 13), (11, 13)] if len(eyes) > 2 else [(9, 12), (10, 13), (11, 12)], 'line', 0)
    a.dots([(4, 12), (5, 12), (15, 12), (16, 12)], 'pink', 1)
    if badge:
        a.rows(12, 12, badge, KEY)
    return a


def paws():
    """Two paws that hold each other, as otters do when they sleep."""
    a = Art(24, 20)
    for flip, tones in ((1, (2, 1)), (-1, (3, 2))):
        side = Art(24, 20)
        at = lambda x: x if flip < 0 else 23 - x
        arm = side.line([(at(-2), 14), (at(6), 12), (at(10), 11)], [8, 8, 7])
        side.ball(at(11), 11, 5, 4.5, 'wood', tones)
        side.fill(arm, 'wood', tones[0])
        side.fill(arm & side.line([(at(-2), 17), (at(6), 15), (at(10), 14)], [3, 3, 2]), 'wood', tones[1])
        side.outline()
        a.stamp(side, 0, 0)
    for k in range(3):
        a.fill(a.ellipse(12.5 + k * 0.4, 8 + k * 3, 2.6, 1.5), 'wood', 4)
        a.fill(a.line([(10.5, 9.5 + k * 3), (15, 9.5 + k * 3)], [1, 1]), 'line', 0)
    a.dots([(11, 2), (12, 1), (12, 2), (12, 3), (13, 2), (6, 5), (18, 4)], 'gold', 2)
    a.dots([(12, 2)], 'gold', 3)
    return a


# --- logo

def grow(mask, r):
    """The mask with `r` more pixels around it."""
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r + 1:
                out |= moved(mask, dx, dy)
    return out


def moved(mask, dx, dy):
    """The mask, pushed right and down."""
    h, w = mask.shape
    out = np.zeros_like(mask)
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = mask[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]
    return out


def filled(mask, r):
    """The mask without holes and gaps that are narrower than twice `r`."""
    wide = np.pad(mask, r + 1)
    return ~grow(~grow(wide, r), r)[r + 1:-r - 1, r + 1:-r - 1]


def curve(points, steps=8):
    """A smooth line through the points."""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.arange(steps) / steps:
            out.append((2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) / 2)
    return out + [p[-1]]


STROKES = {  # points from the left end of the line on which the letters stand, then how thick the brush is
    'W': [([(4, -34), (8, -19), (14, -4)], [10, 8, 7]), ([(14, -4), (19, -14), (23, -25)], [7, 6, 7]),
          ([(23, -25), (27, -14), (32, -4)], [7, 8, 7]), ([(32, -4), (38, -18), (42, -30), (46, -34)], [7, 6, 6, 4])],
    'i': [([(1, -21), (5, -18), (5, -5), (9, -3)], [4, 8, 8, 5])],
    't': [([(2, -35), (6, -31), (6, -18), (7, -5), (11, -3), (16, -6)], [2, 7, 8, 8, 6, 3]), ([(0, -20), (7, -21), (14, -23)], [4, 6, 4])],
    'c': [([(17, -16), (11, -20), (5, -15), (4, -9), (8, -4), (13, -3), (18, -6)], [8, 7, 8, 8, 8, 6, 3])],
    'h': [([(-1, -40), (3, -37), (5, -32), (5, -3)], [2, 6, 8, 8]), ([(6, -14), (11, -20), (17, -17), (17, -4), (21, -3)], [5, 6, 8, 8, 5])],
    'g': [([(16, -17), (10, -20), (4, -15), (4, -8), (9, -4), (15, -8)], [7, 7, 8, 8, 7, 5]),
          ([(20, -22), (17, -17), (17, -8), (16, 3), (9, 6), (1, 2)], [3, 8, 8, 7, 6, 3])],
}
PLACES = [('W', 7, 55), ('i', 57, 55), ('t', 69, 54), ('c', 87, 56), ('h', 109, 55), ('i', 159, 55), ('g', 171, 55), ('h', 194, 54), ('t', 217, 56)]


def gild(a, mask):
    """Paints a letter like the golden buttons: cream at the top, gold below, and a thick edge under it."""
    lip = moved(mask, 0, 1) | moved(mask, 0, 2)
    a.fill(grow(mask | lip, 2), 'line', 0)
    a.fill(lip, 'fox', 1)
    rows = np.nonzero(mask.any(1))[0]
    height = (a.y - rows[0]) / (rows[-1] - rows[0] + 1) - (a.x - a.x[mask].min()) * 0.006
    a.fill(mask, 'gold', np.array([3, 2, 1, 0])[np.digitize(height, [0.3, 0.62, 0.9])])
    a.fill(mask & ~moved(mask, 1, 1), 'gold', 3)
    a.fill(mask & ~moved(mask, -1, -1), 'gold', 0)


def witch_hat(a, x, y, lean):
    """A tilted hat. The brim has its middle at x, y."""
    u = (a.x - x) * np.cos(lean) + (a.y - y) * np.sin(lean)
    v = (a.y - y) * np.cos(lean) - (a.x - x) * np.sin(lean)

    def turned(points):
        return a.poly([(x + px * np.cos(lean) - py * np.sin(lean), y + px * np.sin(lean) + py * np.cos(lean)) for px, py in points])
    brim = (u / 14) ** 2 + (v / 3.8) ** 2 <= 1
    cone = turned([(-8, 0), (-6, -8), (-2.4, -13.4), (3, -16.6), (9, -17.4), (13, -14.6), (14, -11.4), (10.4, -13), (6.6, -12), (6.4, -7), (8.6, 0)])
    a.fill(grow(brim | cone, 2), 'line', 0)
    a.fill(brim, 'plum', 1)
    a.fill(brim & (v < 0.4) & (u < 6), 'plum', 2)
    a.fill(brim & (v > 1.8), 'plum', 0)
    a.fill(cone, 'plum', 1)
    a.fill(cone & (u < 1 - v * 0.2), 'plum', 2)
    a.fill(cone & ~moved(cone, 1, 1) & (u < 4), 'plum', 3)
    a.fill(cone & (v > -5.4) & (v < -1.6), 'gold', 0)
    a.fill(cone & (v > -5.4) & (v < -1.6) & (u < -1), 'gold', 1)


def spirit(a, x, y):
    """The Witchlight as a tall flame that stands on y."""
    out = a.ellipse(x, y - 9.5, 9.6, 9.5) | a.poly([(x - 9.4, y - 11), (x - 7, y - 23), (x - 2.5, y - 31), (x + 2, y - 46), (x + 5, y - 32), (x + 8, y - 24), (x + 9.4, y - 11)])
    out |= a.poly([(x - 9.5, y - 9), (x - 11, y - 23), (x - 3, y - 19)]) | a.poly([(x + 9.5, y - 9), (x + 11, y - 28), (x + 3, y - 20)])
    lip = moved(out, 0, 2)
    a.fill(grow(out | lip, 2), 'line', 0)
    a.fill(lip, 'mint', 0)
    a.fill(out, 'mint', 1)
    a.fill(a.ellipse(x, y - 8.6, 7.4, 7.4) | a.poly([(x - 7.2, y - 10), (x - 2.6, y - 23), (x + 1.8, y - 36), (x + 4.4, y - 23), (x + 7.2, y - 10)]), 'mint', 2)
    a.fill(a.ellipse(x, y - 7.6, 5.6, 5.6) | a.poly([(x - 5.4, y - 9), (x + 1, y - 25), (x + 5.4, y - 9)]), 'mint', 3)
    x, y = int(x), int(y)
    a.fill(a.box(x - 4, y - 11, 2, 3) | a.box(x + 2, y - 11, 2, 3), 'line', 0)
    a.dots([(x - 4, y - 11), (x + 2, y - 11)], 'mint', 3)
    a.dots([(x - 1, y - 7), (x, y - 7)], 'mint', 0)
    a.dots([(x - 6, y - 8), (x - 5, y - 8), (x + 4, y - 8), (x + 5, y - 8)], 'pink', 1)


def toadstool(a, x, y):
    """A small red mushroom that stands on y."""
    stem = a.ellipse(x, y - 3.5, 3, 4)
    cap = a.ellipse(x, y - 7, 7, 5.6) & (a.y < y - 5)
    a.fill(grow(stem | cap, 2), 'line', 0)
    a.fill(stem, 'bone', 1)
    a.fill(stem & (a.x < x + 1), 'bone', 2)
    a.fill(cap, 'fox', 1)
    a.fill(cap & a.ellipse(x - 2, y - 9, 6, 4), 'fox', 2)
    a.fill(cap & (a.y > y - 6), 'fox', 0)
    for dx, dy in ((-4, -9), (0, -11), (3, -8)):
        a.fill(a.box(x + dx, y + dy, 2, 2), 'bone', 2)


def sprout(a, x, y):
    """Two leaves that grow out of a letter at x, y."""
    left = a.line([(x, y - 1), (x - 5, y - 5), (x - 9, y - 11)], [1, 8, 1])
    right = a.line([(x + 1, y - 1), (x + 6, y - 7), (x + 11, y - 15)], [1, 9, 1])
    a.fill(grow(left | right, 2) & (a.y < y), 'line', 0)
    for leaf in (left, right):
        a.fill(grow(leaf, 1) & (a.y < y), 'line', 0)
        a.fill(leaf, 'leaf', 3)
        a.fill(leaf & ~moved(leaf, 0, 2), 'leaf', 4)
        a.fill(leaf & ~moved(leaf, -1, -1), 'leaf', 2)


def logo():
    """The name of the game, with a hat on the W and the Witchlight itself as the l."""
    a = Art(238, 68)
    for letter, x, y in PLACES:
        mask = np.zeros((a.h, a.w), bool)
        for points, widths in STROKES[letter]:
            mask |= a.line([(x + px, y + py) for px, py in curve(points)], widths)
        gild(a, mask)
    turn = np.arctan2(a.y - 23.5, a.x - 63.5)
    gild(a, np.hypot(a.x - 63.5, a.y - 23.5) < 4.8 + 1.7 * np.cos(5 * turn + np.pi / 2))
    gild(a, a.ellipse(163, 23, 6, 6) & ~a.ellipse(166, 20.6, 4.6, 4.6))
    spirit(a, 145, 55)
    witch_hat(a, 16, 23, -0.25)
    toadstool(a, 9, 58)
    sprout(a, 224, 24)
    a.fill(filled(a.ramp >= 0, 3) & (a.ramp < 0), 'line', 0)
    return a


# --- frames: 24 pixels wide, the game repeats the 8 in the middle

def wood():
    """A wooden sign with a nail in every corner: light from above, shade below."""
    a = Art(24, 24)
    a.fill(a.box(0, 0, 24, 24, 4), 'wood', 0)
    inner = a.box(1, 1, 22, 22, 3)
    a.fill(inner, 'wood', 3)
    a.fill(inner & (a.y < 3), 'wood', 4)
    a.fill(inner & (a.y > 21), 'wood', 2)
    a.fill(a.box(3, 3, 18, 18), 'wood', 5)
    a.dots([(4, 4), (19, 4), (4, 19), (19, 19)], 'wood', 2)
    return a


def paper():
    """Parchment with worn edges and one folded corner."""
    a = Art(24, 24)
    a.fill(a.box(0, 0, 24, 24, 4), 'wood', 1)
    a.fill(a.box(1, 1, 22, 22, 3), 'bone', 1)
    a.fill(a.box(2, 1, 20, 20, 3), 'bone', 2)
    a.fill(a.box(18, 18, 5, 5), 'bone', 0)
    a.fill(a.x + a.y > 41.5, 'wood', 1)
    a.ramp[a.x + a.y > 42.5] = -1
    for x, y, dx, dy in ((0, 6, 1, 0), (23, 4, -1, 0), (5, 23, 0, -1), (18, 0, 0, 1)):
        a.ramp[y, x] = -1
        a.dots([(x + dx, y + dy)], 'wood', 1)
    return a


def bubble():
    """A speech bubble."""
    a = Art(24, 24)
    a.fill(a.box(0, 0, 24, 24, 5), 'line', 0)
    a.fill(a.box(1, 1, 22, 22, 4), 'bone', 1)
    a.fill(a.box(1, 1, 22, 19, 4), 'bone', 2)
    return a


def bubble_tail():
    """Stands on the lower edge of the bubble and hides the line there."""
    return drawing('''
KiiiiiiiK
.KiiiiiK.
.KiiiiK..
..KiiK...
..KiK....
...K.....
''')


def button(face, shine, low, lip, down=0):
    """A golden button. `down` pushes it into its lip."""
    a = Art(24, 24)
    a.fill(a.box(0, down, 24, 24 - down, 5), 'wood', 0)
    a.fill(a.box(1, 1 + down, 22, 22 - down, 4), *lip)
    a.fill(a.box(1, 1 + down, 22, 19, 4), *low)
    a.fill(a.box(1, 1 + down, 22, 18, 4), *shine)
    a.fill(a.box(1, 2 + down, 22, 17, 4), *face)
    return a


def card(edge, fill, band=1):
    """A slot for a tower."""
    a = Art(24, 24)
    a.fill(a.box(0, 0, 24, 24, 3), *edge)
    a.fill(a.box(band, band, 24 - 2 * band, 24 - 2 * band, 3 - band), *fill)
    return a


def sprites():
    """Everything the menus need, by name."""
    def flat(art):
        return Sprite([art], (0, 0))
    return {
        'logo': flat(logo()),
        'font': lettering(SMALL, 7, 9),
        'font-big': lettering(BIG, 13, 18),
        'panel-wood': flat(wood()),
        'panel-paper': flat(paper()),
        'bubble': flat(bubble()),
        'bubble-tail': flat(bubble_tail()),
        'button': flat(button(('gold', 1), ('gold', 2), ('gold', 0), ('fox', 1))),
        'button-hover': flat(button(('gold', 2), ('gold', 3), ('gold', 1), ('fox', 2))),
        'button-pressed': flat(button(('gold', 0), ('fox', 3), ('fox', 3), ('fox', 1), 2)),
        'card': flat(card(('wood', 2), ('wood', 4))),
        'card-selected': flat(card(('fox', 1), ('wood', 5), 2)),
        'card-disabled': flat(card(('wood', 2), ('bone', 0))),
        **{name: flat(drawing(text)) for name, text in ICONS.items()},
        **{f'gem-{name}': flat(gem(GEM, name)) for name in GEM_COLOURS},
        **{f'pip-{name}': flat(gem(PIP, name)) for name in GEM_COLOURS if name != 'empty'},
        'skill-otter': flat(paws()),
        # The nights: won, next, and still to come.
        'moon-won': flat(moon(('gold', 2), ('gold', 3), ('gold', 1), [(0, 0), (0, 1)], STAR)),
        'moon-next': flat(moon(('gold', 2), ('gold', 3), ('gold', 1), [(0, 0), (0, 1)])),
        'moon-far': flat(moon(('stone', 2), ('stone', 3), ('stone', 1), [(-1, 0), (0, 1), (1, 0)])),
        'icon-star': flat(drawing(STAR)),
        'icon-merge': merge(),
        'cursor': Sprite([drawing(CURSOR)], (3, 0)),
        'cursor-grab': Sprite([drawing(GRAB)], (3, 0)),
        'target-corner': flat(drawing(CORNER)),
    }
