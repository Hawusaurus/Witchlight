"""Small tools for drawing round, chunky pixel shapes with the shared colours. Needs only numpy and Pillow."""
import numpy as np
from PIL import Image
from style import RAMPS, rgba

class Sprite:
    """Frames of the same size, and the pixel in them that stands on the ground."""

    def __init__(self, frames, anchor):
        self.frames = [f.image() if isinstance(f, Art) else f for f in frames]
        self.anchor = anchor


LIGHT = np.array([-0.5, -0.68, 0.54])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


class Art:
    """A picture made of (ramp, step) pixels, so that light and shadow can move a pixel along its own colours."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.ramp = np.full((h, w), -1, int)
        self.step = np.zeros((h, w), int)
        self.y, self.x = np.mgrid[0:h, 0:w]
        self.y = self.y + 0.5
        self.x = self.x + 0.5

    names = list(RAMPS)

    # --- masks
    def ellipse(self, cx, cy, rx, ry):
        return ((self.x - cx) / rx) ** 2 + ((self.y - cy) / ry) ** 2 <= 1

    def box(self, x, y, w, h, r=0):
        m = (self.x > x) & (self.x < x + w) & (self.y > y) & (self.y < y + h)
        if r:
            for cx, cy, sx, sy in ((x + r, y + r, -1, -1), (x + w - r, y + r, 1, -1), (x + r, y + h - r, -1, 1), (x + w - r, y + h - r, 1, 1)):
                corner = ((self.x - cx) * sx > 0) & ((self.y - cy) * sy > 0)
                m &= ~(corner & ((self.x - cx) ** 2 + (self.y - cy) ** 2 > r * r))
        return m

    def poly(self, points):
        from PIL import ImageDraw
        i = Image.new('1', (self.w * 4, self.h * 4))
        ImageDraw.Draw(i).polygon([(px * 4, py * 4) for px, py in points], fill=1)
        a = np.asarray(i, np.uint8).reshape(self.h, 4, self.w, 4)
        # At least half of the 16 parts of a pixel.
        return a.sum(3, dtype=np.uint8).sum(1, dtype=np.uint8) >= 8

    def line(self, points, widths):
        """A thick, tapering line through the points."""
        m = np.zeros((self.h, self.w), bool)
        pts = np.array(points, float)
        places = np.linspace(0, 1, len(widths))
        for k in range(len(pts) - 1):
            a, b = pts[k], pts[k + 1]
            ts = np.linspace(0, 1, int(max(2, np.hypot(*(b - a)) * 3)))
            radii = np.maximum(np.interp((k + ts) / (len(pts) - 1), places, widths) / 2, 0.55)
            for t, r in zip(ts.tolist(), radii.tolist()):
                x, y = (a + (b - a) * t).tolist()
                # Only the pixels around the spot are looked at.
                near = (slice(max(0, int(y - r) - 1), max(0, int(y + r) + 2)), slice(max(0, int(x - r) - 1), max(0, int(x + r) + 2)))
                m[near] |= (self.x[near] - x) ** 2 + (self.y[near] - y) ** 2 <= r ** 2
        return m

    # --- painting
    def fill(self, mask, ramp, step):
        self.ramp[mask] = self.names.index(ramp)
        self.step[mask] = step if np.isscalar(step) else step[mask]

    def ball(self, cx, cy, rx, ry, ramp, steps, mask=None, cut=None):
        """A round shape. `steps` lists the tones from shadow to light, `cut` where one tone ends and the next begins."""
        m = self.ellipse(cx, cy, rx, ry) if mask is None else mask
        nx, ny = (self.x - cx) / rx, (self.y - cy) / ry
        nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
        shade = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
        cut = cut or np.linspace(0.05, 0.9, len(steps) + 1)[1:-1]
        self.fill(m, ramp, np.array(steps)[np.digitize(shade, cut)])
        return m

    def outline(self, ramp='line', step=0, own=False, corners=False):
        """One dark pixel around everything. With `own`, it takes the darkest tone of the colour next to it."""
        solid = self.ramp >= 0
        pad = np.pad(self.ramp, 1, constant_values=-1)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)) + (((-1, -1), (1, 1), (-1, 1), (1, -1)) if corners else ()):
            near = pad[1 + dy:self.h + 1 + dy, 1 + dx:self.w + 1 + dx]
            m = ~solid & (near >= 0) & (self.ramp < 0)
            if own:
                self.ramp[m] = near[m]
                self.step[m] = 0
            else:
                self.fill(m, ramp, step)

    def dots(self, points, ramp, step):
        for x, y in points:
            if 0 <= x < self.w and 0 <= y < self.h:
                self.ramp[int(y), int(x)] = self.names.index(ramp)
                self.step[int(y), int(x)] = step

    def rows(self, x, y, text, key):
        """Pixels as text: every letter stands for a colour in `key`, a dot is empty."""
        for j, row in enumerate(text.strip('\n').split('\n')):
            for i, c in enumerate(row):
                if c in key:
                    self.dots([(x + i, y + j)], *key[c])

    def stamp(self, other, x, y):
        """Puts another picture on top, with its top left corner at x, y."""
        x, y = int(round(x)), int(round(y))
        x0, y0, x1, y1 = max(0, x), max(0, y), min(self.w, x + other.w), min(self.h, y + other.h)
        if x1 <= x0 or y1 <= y0:
            return
        src = np.s_[y0 - y:y1 - y, x0 - x:x1 - x]
        dst = np.s_[y0:y1, x0:x1]
        m = other.ramp[src] >= 0
        self.ramp[dst][m] = other.ramp[src][m]
        self.step[dst][m] = other.step[src][m]

    def shift(self, mask, by):
        """Moves pixels up or down their own ramp: light and shadow without new colours."""
        top = np.array([len(RAMPS[n]) - 1 for n in self.names])[np.clip(self.ramp, 0, None)]
        self.step[mask] = np.clip(self.step + by, 0, top)[mask]

    def image(self):
        table = np.zeros((len(self.names), 6, 4), np.uint8)
        for r, n in enumerate(self.names):
            for s in range(len(RAMPS[n])):
                table[r, s] = rgba(n, s)
        out = np.zeros((self.h, self.w, 4), np.uint8)
        m = self.ramp >= 0
        out[m] = table[self.ramp[m], self.step[m]]
        return Image.fromarray(out, 'RGBA')

    @classmethod
    def read(cls, image):
        """Reads a finished sprite back in."""
        image = image.convert('RGBA')
        art = cls(*image.size)
        a = np.asarray(image)
        for r, n in enumerate(cls.names):
            for s in range(len(RAMPS[n])):
                m = (a == np.array(rgba(n, s), np.uint8)).all(2)
                art.ramp[m], art.step[m] = r, s
        return art
