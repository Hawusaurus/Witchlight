import { createPath, distanceBetween, gladeMap, heroClasses, type SimulationState, type Spell } from '../../sim';
import { colorCode, darker, EMPTY, glowCode, glowing } from '../palette';
import type { Picture } from '../picture';
import { ENEMY_FEET, type Spot, spotOf, type Thing, TILE } from '../places';
import type { Sprite } from '../sprites';
import { letters, outline, paintFrames } from './art';
import { FLIGHT, send } from './casts';
import { flash, groundLight, shockRing } from './hits';
import { arrowHead, clamp, easeOut, TURN } from './shapes';
import type { SpellShow } from './spells';
import type { Stage } from './stage';
import { type LivingVine, livingVineOf, SWAY_FRAMES, VINE_FRAMES } from './vines';

const RADIUS = heroClasses.druid.radius * TILE;
/** How far out the roots of the rim stand, and how far from the middle of the path at most. In tiles. */
const REACH = heroClasses.druid.radius * 0.94;
const BANK = 1.2;
/** Pixels between two roots of the rim, at least. */
const CLOSEST = 10;
const GROW = 0.13;
const SINK = 0.32;
/** Pixels between two of the roots that race to the circle, and seconds that they stay up. */
const STRIDE = 19;
const STAY = 0.24;
/** Shares of a root where flowers open. */
const BUDS = [0.36, 0.7] as const;
/** Drawn when the game starts, so that the first cast does not have to wait for them. */
const tallRoots = [livingVineOf('spiral', 'root', BUDS), livingVineOf('hook', 'root', BUDS)] as const;
const stub = livingVineOf('stub', 'root', BUDS);
const path = createPath(gladeMap.path);

const FLOWER = {
  p: glowCode('pink', 0),
  l: glowCode('pink', 1),
  w: glowCode('plum', 4),
  g: glowCode('gold', 1),
};
const flowers = [
  letters(['.../.p./...', '..l../.lgl./..p..', '..l../.lwl./lwgwl/.lwp./..p..'], FLOWER, colorCode('blood', 0)),
  letters(
    ['...../..p../.....', '...l.../..wwl../..wgp../...p...', '..ww.../.wwlwl./.llgglp/.wlggwl/.lwllp./...pp..'],
    FLOWER,
    colorCode('blood', 0),
  ),
] as const;

/** From dark to light. */
const BARK = [colorCode('wood', 1), colorCode('wood', 2), colorCode('wood', 4)] as const;

/** A root that comes out of the ground and dives back in. */
const arch = paintFrames(35, 21, 5, (picture, frame) => {
  const tall = [2, 5, 9, 12, 11][frame] ?? 0;
  for (const [thick, shift, code] of [[3, 0, BARK[0]], [2.1, 0.7, BARK[1]], [0.8, 1.7, BARK[2]]] as const) {
    for (let across = -10; across <= 10; across += 0.4) {
      const up = Math.sqrt(1 - (across / 10.6) ** 2);
      const wide = thick * (0.75 + 0.25 * up);
      picture.ellipse(across - shift * 0.3, 2 - tall * up - shift, wide, wide, code);
    }
  }
  if (frame > 2) {
    arrowHead(picture, -8, -tall - 3, -2.1, 6, 2.2, colorCode('bone', 1));
    arrowHead(picture, 6, -tall - 4, -1.2, 6, 2.2, colorCode('bone', 2));
  }
  outline(picture, colorCode('line', 0));
  // What is below the ground is not seen.
  picture.box(picture.left, 2, 35, 4, EMPTY);
}, 5);

/** `out` tells how far it is out of the ground, from 0 to 1. */
function drawArch(picture: Picture, x: number, y: number, out: number): void {
  for (const side of [-10, 10]) picture.ellipse(x + side, y + 1, 5, 2, colorCode('wood', 0));
  picture.stamp(arch, Math.min(4, out * 5), x, y);
}

/** One root of the circle, and the pixel where it stands. */
interface Root extends Thing {
  readonly x: number;
}

const COIL_FRAMES = 6;
const FEET_WIDTH = 12;

/** A root that winds around the feet of an enemy. Its front and its back are drawn on their own. */
function coil(isFront: boolean): Sprite {
  return paintFrames(37, 27, COIL_FRAMES, (picture, frame) => {
    const reach = (frame + 1) / COIL_FRAMES;
    for (const [grow, shift, code] of [[0, 0, BARK[0]], [-0.8, 0.5, BARK[1]], [-1.7, 0.9, BARK[2]]] as const) {
      for (let share = 0; share <= reach; share += 0.006) {
        const angle = 0.5 + share * TURN * 1.85;
        if (Math.sin(angle) > -0.12 !== isFront) continue;
        const wide = 2.9 * Math.max(0.3, 1 - share / reach) ** 0.45 + grow;
        const [x, y] = [Math.cos(angle) * FEET_WIDTH * (1.08 - share * 0.2), 1 - share * 10 + Math.sin(angle) * 3.6];
        if (wide > 0.3) picture.ellipse(x - shift * 0.6, y - shift, wide, wide, code);
      }
    }
    outline(picture, colorCode('line', 0));
    for (let spike = 1; spike < 7; spike += 1) {
      const share = spike / 7;
      const angle = 0.5 + share * TURN * 1.85;
      if (share > reach - 0.1 || Math.sin(angle) > -0.12 !== isFront) continue;
      const [x, y] = [Math.cos(angle) * FEET_WIDTH * (1.08 - share * 0.2), 1 - share * 10 + Math.sin(angle) * 3.6];
      const side = Math.cos(angle) < 0 ? -1 : 1;
      picture.box(x + side * 2, y - 3, 2, 2, colorCode('bone', 1));
      picture.dot(x + side * 4, y - 4, colorCode('bone', 2));
    }
  }, 6);
}
const [coilFront, coilBack] = [coil(true), coil(false)];

/** An enemy that is held by its feet. */
interface Held {
  readonly things: readonly Thing[];
  x: number;
  y: number;
  /** From 0 to 1: how far the roots have come up around it. */
  grown: number;
  age: number;
}

/** A seed of light, and the roots that burst out of the ground where it lands. */
export function castRoots(stage: Stage, from: Spot, spell: Spell): SpellShow {
  const spot = spotOf(spell);
  const [x, y] = [Math.round(spot.x), Math.round(spot.y + ENEMY_FEET)];
  const held = new Map<number, Held>();
  const roots: Root[] = [];
  let things: readonly Thing[] = roots;
  let [age, closing] = [0, 0];

  send(stage, 'seed', from, () => ({ x, y }));
  race();
  plant();
  groundLight(stage, { x, y }, RADIUS, 0.3);
  throwEarth(8, RADIUS * 0.4, 0);
  stage.later(FLIGHT, () => {
    const tones = [glowCode('leaf', 1), glowCode('grass', 4), glowCode('gold', 3)] as const;
    flash(stage, { x, y: y - 4 }, 24, 8, tones, 0.2);
    shockRing(stage, { x, y }, RADIUS + 10, 6, [tones[0], tones[1]], 0.36);
    throwEarth(16, RADIUS * 0.75, 1);
    stage.shake(2, 'moment');
  });

  function throwEarth(count: number, spread: number, strength: number): void {
    const up = [70 + strength * 40, 130 + strength * 70] as const;
    stage.spray({ x, y, height: 2 }, { kind: 'crumb', count, speed: [20, 70], rise: up, life: [0.4, 0.8], spread });
    stage.spray({ x, y, height: 2 }, { kind: 'leaf', count: count / 2, speed: [40, 90], rise: up, life: [0.7, 1.3], spread });
  }

  /** Roots dive in and out of the ground, all the way from the hero to the circle. */
  function race(): void {
    const [startX, startY] = [from.x, from.y + 26];
    const far = Math.hypot(x - startX, y - startY);
    const count = Math.floor((far - RADIUS) / STRIDE);
    if (count < 1) return;
    const [stepX, stepY] = [(x - startX) / far, (y - startY) / far];
    stage.play({
      layer: 'below',
      life: FLIGHT + STAY + SINK,
      draw(picture, _t, time) {
        for (let index = 0; index < count; index += 1) {
          const own = time - (index / count) * FLIGHT;
          const out = Math.min(easeOut(clamp(own / 0.08)), 1 - clamp((own - STAY) / 0.12));
          if (out <= 0) continue;
          const way = 12 + index * STRIDE;
          drawArch(picture, startX + stepX * way, startY + stepY * way + (index % 2 === 0 ? 2 : -2), out);
        }
      },
    });
  }

  /** How far a root is out of the ground, from 0 to 1. */
  const outOf = (since: number): number =>
    since <= 0 ? 0 : Math.min(easeOut(clamp(since / GROW)), 1 - clamp(closing / SINK));

  function addVine(vine: LivingVine, offsetX: number, offsetY: number, delay: number, blooms: number): void {
    const [left, foot, mirrored] = [x + offsetX, y + offsetY, offsetX > 0];
    const phase = stage.between(0, SWAY_FRAMES);
    roots.push({
      x: left,
      y: foot,
      draw(picture) {
        const out = outOf(age - delay);
        if (out <= 0) return;
        const sway = VINE_FRAMES + (Math.floor(phase + age * 6) % SWAY_FRAMES);
        const frame = out < 1 ? Math.floor(out * VINE_FRAMES) : sway;
        picture.ellipse(left, foot + 1, 7, 2.6, colorCode('wood', 0));
        picture.stamp(vine.sprite, frame, left, foot, { mirrored });
        if (closing > 0) return;
        vine.buds[frame]?.forEach((bud, index) => {
          if (index >= blooms) return;
          const open = (age - delay - 0.45 - index * 0.25 - phase * 0.05) * 9;
          const flower = flowers[1 - index];
          if (open > 0 && flower) picture.stamp(flower, Math.min(2, open), left + (mirrored ? -bud.x : bud.x), foot + bud.y);
        });
      },
    });
  }

  function addHump(offsetX: number, offsetY: number, delay: number): void {
    const [left, foot] = [x + offsetX, y + offsetY];
    const blooms = stage.between(0, 1) < 0.5;
    roots.push({
      x: left,
      y: foot,
      draw(picture) {
        const out = outOf(age - delay);
        if (out <= 0) return;
        drawArch(picture, left, foot, out);
        const open = (age - delay - 0.7) * 9;
        if (blooms && open > 0 && closing === 0) picture.stamp(flowers[0], Math.min(2, open), left, foot - 9);
      },
    });
  }

  /** Tall roots stand behind the path, low ones on it and in front of it, so that no enemy disappears behind them. */
  function plant(): void {
    const RIM = 11;
    for (let index = 0; index < RIM; index += 1) {
      const angle = ((index + stage.between(-0.2, 0.2)) / RIM) * TURN;
      const rim = { x: spell.x + Math.cos(angle) * REACH, z: spell.z + Math.sin(angle) * REACH };
      const near = path.nearest(rim.x, rim.z);
      const far = distanceBetween(rim, near);
      // Towers stand further out, and nothing may grow over them.
      const pull = Math.min(1, BANK / Math.max(0.01, far));
      const [across, down] = [
        (near.x + (rim.x - near.x) * pull - spell.x) * TILE,
        (near.z + (rim.z - near.z) * pull - spell.z) * TILE,
      ];
      // In the corners of the path, two of them can end up in the same place.
      if (roots.some((root) => Math.hypot(root.x - x - across, root.y - y - down) < CLOSEST)) continue;
      const delay = FLIGHT + stage.between(0, 0.07);
      if (far < 0.8) addHump(across, down, delay);
      else if (down < 0) addVine(index % 2 === 0 ? tallRoots[0] : tallRoots[1], across, down, delay, 2);
      else addVine(stub, across, down, delay, 1);
    }
    for (let index = 0; index < 5; index += 1) {
      const angle = ((index + stage.between(-0.25, 0.25)) / 5) * TURN;
      const far = RADIUS * stage.between(0.48, 0.62);
      const [across, down] = [Math.cos(angle) * far, Math.sin(angle) * far];
      const delay = 0.02 + stage.between(0, 0.1);
      if (index % 2 === 0) addVine(stub, across, down, delay, 0);
      else addHump(across, down, delay);
    }
  }

  function createHeld(): Held {
    const drawCoil = (picture: Picture, sprite: Sprite): void => {
      if (one.grown > 0) picture.stamp(sprite, Math.min(COIL_FRAMES - 1, one.grown * COIL_FRAMES), one.x, one.y);
    };
    const one: Held = {
      things: [
        {
          get y() {
            return one.y - 0.5;
          },
          draw: (picture) => drawCoil(picture, coilBack),
        },
        {
          get y() {
            return one.y + 0.5;
          },
          draw(picture) {
            drawCoil(picture, coilFront);
            const open = (one.age - 0.6) * 9;
            if (open > 0 && one.grown >= 1) picture.stamp(flowers[1], Math.min(2, open), one.x + 7, one.y - 3);
          },
        },
      ],
      x: 0,
      y: 0,
      grown: 0,
      age: 0,
    };
    return one;
  }

  return {
    get isOver() {
      return closing >= SINK;
    },
    end() {
      if (closing > 0) return;
      closing = 0.001;
      stage.spray({ x, y, height: 12 }, {
        kind: 'blossom',
        count: 18,
        speed: [15, 60],
        rise: [20, 70],
        life: [0.6, 1.2],
        spread: RADIUS * 0.7,
      });
      stage.spray({ x, y, height: 1 }, {
        kind: 'crumb',
        count: 10,
        speed: [10, 40],
        rise: [30, 70],
        life: [0.3, 0.5],
        spread: RADIUS * 0.8,
      });
    },
    update(seconds: number, { enemies }: SimulationState) {
      age += seconds;
      if (closing > 0) closing += seconds;
      for (const enemy of enemies) {
        if (closing > 0 || Math.hypot(enemy.x - spell.x, enemy.z - spell.z) > heroClasses.druid.radius) continue;
        const known = held.get(enemy.id) ?? createHeld();
        const place = stage.whereIs(enemy);
        Object.assign(known, { x: place.x, y: place.y + ENEMY_FEET, age: known.age + seconds });
        held.set(enemy.id, known);
      }
      for (const [id, one] of held) {
        const isHeld = closing === 0 && enemies.some((enemy) => enemy.id === id);
        one.grown = isHeld ? Math.min(1, one.grown + seconds / 0.14) : one.grown - seconds / 0.2;
        if (one.grown <= 0) held.delete(id);
      }
      if (closing === 0 && age > 0.5 && stage.often(7, seconds) > 0) {
        const angle = stage.between(0, TURN);
        const far = RADIUS * stage.between(0.3, 1);
        stage.throwOne(stage.between(0, 1) < 0.5 ? 'firefly' : 'mintStar', {
          x: x + Math.cos(angle) * far,
          y: y + Math.sin(angle) * far,
          height: stage.between(0, 14),
          rise: 26,
          life: stage.between(0.7, 1.3),
        });
      }
      things = [...roots, ...[...held.values()].flatMap((one) => one.things)];
    },
    drawBelow(picture) {
      const size = RADIUS * easeOut(clamp(age / 0.16)) * (1 - clamp(closing / SINK) ** 2);
      if (size < 2) return;
      picture.glow(x, y, size + 5, size + 5, darker);
      picture.glow(x, y, size * 0.8, size * 0.8, darker);
    },
    things: () => things,
    drawAbove(picture) {
      // At night, everything between the roots keeps the colours of the day.
      const size = (RADIUS + 14) * easeOut(clamp(age / 0.3)) * (1 - clamp(closing / SINK));
      if (size > 2) picture.glow(x, y - 8, size, size, glowing);
    },
  };
}
