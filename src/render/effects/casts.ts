import { glowCode, glowing, lighter } from '../palette';
import type { Paint, Picture } from '../picture';
import type { Spot } from '../places';
import { flash } from './flashes';
import type { ParticleKind } from './particles';
import { arrowHead, brightStar, clamp, createBlobs, type Layers, TURN } from './shapes';
import type { Stage } from './stage';

/** Seconds from the hand of the hero to the target. The rules do not wait for it, so it has to be quick. */
export const FLIGHT = 0.24;

/** What flies from the hand of a hero to the place of its spell. */
interface Look {
  /** Radius of the tail at its head, and the share of the way that it covers. */
  readonly radius: number;
  readonly tail: number;
  readonly layers: Layers;
  /** Two thin strands of light wind around the tail, this many pixels away from it. */
  readonly swirl?: { readonly far: number; readonly colors: readonly [number, number] };
  /** The tail begins this share of the way behind the head. */
  readonly gap?: number;
  /** From the outline to the core. */
  readonly tones: readonly [Paint, Paint, Paint];
  /** What it leaves hanging in the air along its way. */
  readonly loses: readonly ParticleKind[];
  placeOn(from: Spot, to: Spot, share: number): Spot;
  drawHead(picture: Picture, spot: Spot, angle: number, age: number): void;
}

const VIOLET = [glowCode('plum', 0), glowCode('plum', 3), glowCode('gold', 3)] as const;
const GOLD = [glowCode('fox', 0), glowCode('gold', 1), glowCode('gold', 3)] as const;
const GREEN = [glowCode('leaf', 0), glowCode('grass', 4), glowCode('gold', 3)] as const;

const blobs = createBlobs();

/** A bow that is pulled towards a spot next to the way. */
const bow = (from: Spot, to: Spot, pull: Spot, share: number): Spot => {
  const back = 1 - share;
  return {
    x: from.x * back ** 2 + 2 * pull.x * back * share + to.x * share ** 2,
    y: from.y * back ** 2 + 2 * pull.y * back * share + to.y * share ** 2,
  };
};

const looks = {
  comet: {
    radius: 4.6,
    tail: 0.55,
    swirl: { far: 8, colors: [glowCode('gold', 2), glowCode('plum', 4)] },
    layers: [
      [1.4, glowCode('plum', 0)],
      [0.4, glowCode('plum', 2)],
      [-1.2, glowCode('plum', 3)],
      [-2.8, glowCode('plum', 4)],
    ],
    tones: VIOLET,
    loses: ['plumStar', 'goldStar', 'plumStar'],
    placeOn(from, to, share) {
      const [wayX, wayY] = [to.x - from.x, to.y - from.y];
      const far = Math.max(1, Math.hypot(wayX, wayY));
      const out = Math.sin(Math.PI * share);
      // It curls around its way like a corkscrew.
      const curl = Math.sin(share * TURN * Math.max(1.5, far / 130)) * Math.min(15, far * 0.12) * out;
      return {
        x: from.x + wayX * share - (wayY / far) * curl,
        y: from.y + wayY * share + (wayX / far) * curl - out * Math.min(26, far * 0.2),
      };
    },
    drawHead: (picture, { x, y }, _angle, age) => brightStar(picture, x, y, 5, 11, age * 22, VIOLET),
  },
  arrow: {
    radius: 2.8,
    tail: 0.5,
    gap: 0.06,
    layers: [
      [1.2, glowCode('fox', 1)],
      [0.2, glowCode('gold', 0)],
      [-1.2, glowCode('gold', 2)],
    ],
    tones: GOLD,
    loses: ['goldStar', 'ember'],
    /** Up into the sky, and down on its prey from above. */
    placeOn: (from, to, share) =>
      bow(from, to, { x: to.x + (from.x - to.x) * 0.22, y: Math.min(from.y, to.y) - 110 }, share),
    drawHead(picture, { x, y }, angle) {
      const [dirX, dirY] = [Math.cos(angle), Math.sin(angle)];
      const [endX, endY] = [x - dirX * 27, y - dirY * 27];
      for (const [grow, paint] of [[1.5, GOLD[0]], [0, GOLD[1]]] as const) {
        picture.line(x, y, endX, endY, 2 + grow * 2, paint);
        for (const side of [-1, 1]) {
          for (const at of [0, 4]) {
            const [rootX, rootY] = [endX + dirX * at, endY + dirY * at];
            const [tipX, tipY] = [rootX - dirX * 5 - dirY * 5 * side, rootY - dirY * 5 + dirX * 5 * side];
            picture.line(rootX, rootY, tipX, tipY, 1 + grow * 2, paint);
          }
        }
        const ahead = 4 + grow * 1.6;
        arrowHead(picture, x + dirX * ahead, y + dirY * ahead, angle, 12 + grow * 2, 6 + grow * 1.6, paint);
      }
      arrowHead(picture, x + dirX * 2, y + dirY * 2, angle, 8, 3, GOLD[2]);
    },
  },
  seed: {
    radius: 4,
    tail: 0.42,
    swirl: { far: 7, colors: [glowCode('gold', 2), glowCode('mint', 2)] },
    layers: [
      [1.3, glowCode('leaf', 1)],
      [0.2, glowCode('grass', 3)],
      [-1.2, glowCode('grass', 4)],
      [-2.4, glowCode('grass', 5)],
    ],
    tones: GREEN,
    loses: ['mintStar', 'leaf'],
    placeOn: (from, to, share) => bow(from, to, { x: from.x + (to.x - from.x) * 0.7, y: Math.min(from.y, to.y) - 60 }, share),
    drawHead: (picture, { x, y }, _angle, age) => brightStar(picture, x, y, 8, 10, age * 14, GREEN),
  },
} as const satisfies Record<string, Look>;

export type Missile = keyof typeof looks;

/** The strands around a tail. Half of the time they are behind it. */
function wind(
  picture: Picture,
  { swirl, placeOn }: Look,
  from: Spot,
  to: Spot,
  back: number,
  front: number,
  points: number,
  isFront: boolean,
): void {
  if (!swirl) return;
  const steps = points * 2;
  for (let step = 0; step <= steps; step += 1) {
    const share = back + ((front - back) * step) / steps;
    const { x, y } = placeOn(from, to, share);
    const wide = swirl.far * Math.sin(Math.PI * (step / steps)) ** 0.6;
    swirl.colors.forEach((color, strand) => {
      const angle = step * 0.17 + strand * Math.PI;
      if (Math.cos(angle) > 0 !== isFront) return;
      picture.box(x + Math.sin(angle) * wide * 0.5, y + Math.sin(angle) * wide, 2, 2, color);
    });
  }
}

/** Sends something shining to a spot that may move, and flashes where it starts. */
export function send(stage: Stage, missile: Missile, from: Spot, findTarget: () => Spot): void {
  const look: Look = looks[missile];
  flash(stage, from, 15, 8, look.tones, 0.2);
  const [star = 'goldStar'] = look.loses;
  const hand = { ...from, y: from.y + 20, height: 20 };
  stage.spray(hand, { kind: star, count: 7, speed: [40, 75], rise: [-10, 40], life: [0.35, 0.6] });
  /** Until its tail has arrived as well. */
  const life = FLIGHT * (1 + look.tail);
  let shed = 0;
  stage.play({
    layer: 'above',
    life,
    draw(picture, _t, age) {
      const to = findTarget();
      // Nobody sees the first picture of a flight that starts at 0.
      const [tip, back] = [clamp((age + 0.02) / FLIGHT), clamp((age + 0.02) / FLIGHT - look.tail)];
      const head = look.placeOn(from, to, tip);
      const end = look.placeOn(from, to, back);
      const points = Math.min(60, Math.max(8, Math.ceil(Math.hypot(head.x - end.x, head.y - end.y) / 3)));
      if (tip < 1) picture.glow(head.x, head.y, 24, 24, glowing);
      const front = Math.max(back, tip - (tip < 1 ? (look.gap ?? 0) : 0));
      wind(picture, look, from, to, back, front, points, false);
      for (let point = 0; point <= points; point += 1) {
        const t = point / points;
        const { x, y } = look.placeOn(from, to, back + (front - back) * t);
        blobs.add(x, y + Math.sin(age * 50 - point * 1.1) * 1.4 * (1 - t), look.radius * t ** 1.2);
      }
      blobs.draw(picture, look.layers);
      wind(picture, look, from, to, back, front, points, true);
      if (tip >= 1) return;
      const before = look.placeOn(from, to, tip - 0.03);
      look.drawHead(picture, head, Math.atan2(head.y - before.y, head.x - before.x), age);
    },
    update(_seconds, t) {
      const to = findTarget();
      const far = Math.hypot(to.x - from.x, to.y - from.y);
      // Stars stay behind at even distances, however far it flies.
      for (const now = clamp((t * life) / FLIGHT); shed < now; shed += 9 / Math.max(40, far)) {
        const { x, y } = look.placeOn(from, to, shed);
        const kind = look.loses[Math.floor(stage.between(0, look.loses.length))] ?? star;
        stage.throwOne(kind, {
          x: x + stage.between(-5, 5),
          y: y + 14,
          height: 14 + stage.between(-5, 5),
          speedX: stage.between(-16, 16),
          rise: stage.between(-12, 20),
          life: stage.between(0.3, 0.75),
        });
      }
    },
  });
  stage.play({
    layer: 'below',
    life: FLIGHT,
    draw(picture, t) {
      const to = findTarget();
      picture.glow(from.x + (to.x - from.x) * t, from.y + 20 + (to.y - from.y - 20) * t, 20, 14, lighter);
    },
  });
}
