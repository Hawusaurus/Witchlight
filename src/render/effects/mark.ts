import type { Enemy, SimulationState, Spell } from '../../sim';
import { glowCode, glowing, lighter } from '../palette';
import type { Paint, Picture } from '../picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotOf } from '../places';
import type { Sprites } from '../sprites';
import { FLIGHT, send } from './casts';
import { flash, groundLight, shockRing } from './flashes';
import { arrowHead, clamp, createBlobs, easeOut, isLeft, type Layers, ring, TURN } from './shapes';
import type { SpellShow } from './spells';
import type { Stage } from './stage';

const EDGE = glowCode('fox', 0);
const GOLD = [EDGE, glowCode('gold', 1), glowCode('gold', 3)] as const;
const SPARK: Layers = [
  [1.3, glowCode('fox', 0)],
  [0.2, glowCode('gold', 1)],
  [-1.2, glowCode('gold', 3)],
];
/** Seconds that the target takes to close around its enemy. */
const LOCK = 0.26;
const JUMP = 0.24;
const CLOSE = 0.3;
const HEADS = 4;
const blobs = createBlobs();

/** A ring with four arrows that point to the middle. */
function drawTarget(picture: Picture, { x, y }: Spot, radius: number, turn: number, seen: number): void {
  const steps = Math.ceil(radius * TURN * 1.1);
  const paintRing = (grow: number, size: number, paint: Paint): void => {
    for (let step = 0; step < steps; step += 1) {
      const quarter = ((step / steps) * HEADS) % 1;
      // The arrows sit in the gaps.
      if (quarter < 0.2 - grow * 0.03 || quarter > 0.8 + grow * 0.03) continue;
      const angle = turn + (step / steps) * TURN;
      const [left, top] = [Math.round(x + Math.cos(angle) * radius - grow), Math.round(y + Math.sin(angle) * radius - grow)];
      if (isLeft(left, top, seen)) picture.box(left, top, size, size, paint);
    }
  };
  paintRing(1, 4, EDGE);
  paintRing(0, 2, glowCode('gold', 1));
  if (seen < 0.4) return;
  /** All arrows in one colour. Their tips are `near` pixels away from the middle. */
  const paintHeads = (near: number, length: number, half: number, paint: Paint): void => {
    for (let head = 0; head < HEADS; head += 1) {
      const angle = turn + (head / HEADS) * TURN;
      arrowHead(picture, x + Math.cos(angle) * near, y + Math.sin(angle) * near, angle + Math.PI, length, half, paint);
    }
  };
  paintHeads(radius - 7.2, 11.8, 5.4, EDGE);
  paintHeads(radius - 5, 9, 4, glowCode('gold', 1));
  paintHeads(radius - 2, 5, 1.8, glowCode('gold', 3));
}

/** An arrow from the sky, and the target that it leaves on an enemy. */
export function castMark(stage: Stage, sprites: Sprites, from: Spot, spell: Spell, enemies: readonly Enemy[]): SpellShow {
  let place: Spot = spotOf(spell);
  /** Size of the enemy that it is on. */
  let tall = 32;
  /** Seconds since it is on this enemy. */
  let [locked, closing, time] = [0, 0, 0];

  const middle = (): Spot => ({ x: place.x, y: place.y + ENEMY_CHEST });
  const feet = (): Spot => ({ x: place.x, y: place.y + ENEMY_FEET });
  const measure = (enemy: Enemy | undefined): void => {
    if (enemy) tall = sprites[`${enemy.kind}-down`].height;
  };

  measure(enemies[0]);
  send(stage, 'arrow', from, middle);
  stage.later(FLIGHT, () => {
    flash(stage, middle(), 25, 8, GOLD, 0.22);
    groundLight(stage, feet(), 30, 0.35);
    shockRing(stage, feet(), 40, 5, [GOLD[0], GOLD[1]], 0.36);
    stage.spray({ ...feet(), height: 12 }, { kind: 'spark', count: 12, speed: [50, 120], rise: [50, 130], life: [0.4, 0.7] });
    stage.spray({ ...feet(), height: 12 }, { kind: 'goldStar', count: 8, speed: [70, 130], rise: [0, 50], life: [0.4, 0.7] });
    stage.shake(1.4, 'moment');
  });

  /** A spark flies in a bow to the next enemy. */
  function leap(start: Spot): void {
    const bowTo = (end: Spot): number => Math.min(36, 12 + 0.4 * Math.hypot(end.x - start.x, end.y - start.y));
    stage.play({
      layer: 'above',
      life: JUMP * 1.5,
      draw(picture, _t, age) {
        const end = middle();
        const [tip, back] = [clamp((age + 0.016) / JUMP), clamp((age + 0.016) / JUMP - 0.5)];
        const placeOn = (share: number): Spot => ({
          x: start.x + (end.x - start.x) * share,
          y: start.y + (end.y - start.y) * share - Math.sin(Math.PI * share) * bowTo(end),
        });
        for (let point = 0; point <= 22; point += 1) {
          const { x, y } = placeOn(back + ((tip - back) * point) / 22);
          blobs.add(x, y, 3.6 * (point / 22) ** 0.8);
        }
        blobs.draw(picture, SPARK);
      },
      update() {
        const end = middle();
        const share = stage.between(0, 1);
        stage.throwOne('goldStar', {
          x: start.x + (end.x - start.x) * share,
          y: start.y + (end.y - start.y) * share + 14,
          height: 14 + Math.sin(Math.PI * share) * bowTo(end),
          life: stage.between(0.3, 0.6),
        });
      },
    });
    stage.later(JUMP, () => {
      flash(stage, middle(), 17, 8, GOLD, 0.18);
      shockRing(stage, feet(), 28, 4, [GOLD[0], GOLD[1]], 0.3);
    });
  }

  return {
    get isOver() {
      return closing >= CLOSE;
    },
    end() {
      if (closing === 0) closing = 0.001;
    },
    jump(enemy) {
      const start = middle();
      flash(stage, start, 15, 8, GOLD, 0.16);
      place = stage.whereIs(enemy);
      measure(enemy);
      locked = 0;
      leap(start);
    },
    update(seconds: number, { enemies: all }: SimulationState) {
      time += seconds;
      locked += seconds;
      if (closing > 0) closing += seconds;
      // When it has fallen, its target closes where it was.
      const enemy = closing > 0 ? undefined : all.find(({ id }) => id === spell.targetId);
      if (enemy) place = stage.whereIs(enemy);
      if (closing === 0 && locked > LOCK && stage.often(7, seconds) > 0) {
        stage.throwOne('goldStar', {
          x: place.x + stage.between(-15, 15),
          y: place.y + ENEMY_FEET,
          height: stage.between(0, tall - 6),
          rise: 18,
          life: stage.between(0.4, 0.7),
        });
      }
    },
    drawBelow(picture) {
      const { x, y } = feet();
      const seen = 1 - closing / CLOSE;
      const beat = (time * 1.6) % 1;
      picture.glow(x, y, 24 * seen, 15 * seen, lighter);
      if (locked < LOCK || closing > 0) return;
      ring(picture, x, y, 11 + beat * 15, 2.4 * (1 - beat) + 0.6, 0.6, glowCode('gold', 1));
    },
    things: () => [],
    drawAbove(picture) {
      const { x, y } = feet();
      // Below the bar that shows its health.
      const size = tall / 2 + 1;
      const close = easeOut(clamp(locked / LOCK));
      const radius = size + (1 - close) * 34 + closing * 40 + Math.max(0, Math.sin(time * 10)) * 1.6;
      const turn = time * 1.7 + (1 - close) * 3.4;
      const target = { x: Math.round(x), y: Math.round(y - tall + 6 + size) };
      picture.glow(target.x, target.y, size + 4, size + 4, glowing);
      drawTarget(picture, target, radius, turn, 1 - closing / CLOSE);
    },
  };
}
