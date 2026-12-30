import { createPath, distanceBetween, gladeMap, heroClasses, type SimulationState, type Spell } from '../../sim';
import { colorCode, darker, glowCode, glowing } from '../palette';
import { ENEMY_FEET, type Spot, spotOf, type Thing, TILE } from '../places';
import { flowers } from './art';
import { FLIGHT, send } from './casts';
import { createGrip, type Grip, moveGrip } from './grips';
import { flash, groundLight, shockRing } from './flashes';
import { clamp, easeOut, TURN } from './shapes';
import type { SpellShow } from './spells';
import type { Stage } from './stage';
import { drawArch, type LivingVine, livingVineOf, SWAY_FRAMES, VINE_FRAMES } from './vines';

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

/** One root of the circle, and the pixel where it stands. */
interface Root extends Thing {
  readonly x: number;
}

/** A seed of light, and the roots that burst out of the ground where it lands. */
export function castRoots(stage: Stage, from: Spot, spell: Spell): SpellShow {
  const spot = spotOf(spell);
  const [x, y] = [Math.round(spot.x), Math.round(spot.y + ENEMY_FEET)];
  const held = new Map<number, Grip>();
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
          drawArch(picture, 'root', startX + stepX * way, startY + stepY * way + (index % 2 === 0 ? 2 : -2), out);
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
        drawArch(picture, 'root', left, foot, out);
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
      const caught = new Map(
        enemies
          .filter((enemy) => closing === 0 && Math.hypot(enemy.x - spell.x, enemy.z - spell.z) <= heroClasses.druid.radius)
          .map((enemy) => [enemy.id, enemy]),
      );
      for (const id of caught.keys()) if (!held.has(id)) held.set(id, createGrip('root'));
      for (const [id, grip] of held) {
        moveGrip(stage, grip, caught.get(id), seconds);
        if (grip.grown <= 0) held.delete(id);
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
