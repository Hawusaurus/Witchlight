import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type Texture, Vector3 } from 'three/webgpu';
import {
  cameraPosition,
  cross,
  float,
  fract,
  fwidth,
  mix,
  normalize,
  sin,
  smoothstep,
  step,
  texture,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { type Clock, crisp, lift, paint, type Pool, put, type Value } from './pool';

/** 'open' while it is looking for a second tower, 'holds' when letting go would bind, 'refused' when it would not. */
export type ThreadMood = 'open' | 'holds' | 'refused';

export interface Thread {
  readonly from: Vector3;
  readonly to: Vector3;
  readonly mood: ThreadMood;
}

/** Seconds the light takes from both ends to the middle once two towers are bound. */
export const RUN = 0.8;
/** It speeds up on its way. */
const RUSH = 1.5;
/** Seconds until the light passes a point of the thread, given as a share of its length. */
export const passes = (share: number): number => (Math.min(share, 1 - share) * 2) ** (1 / RUSH) * RUN;
/** The thread in the player's hand, and the threads that are just turning into bindings. */
export const STRANDS = 6;

const BREADTH = 1;
/** Room for the knots of light at both ends. */
const AHEAD = 0.45;
/** Distance between the motes that run along the thread. */
const GAP = 1.3;

/** Threads of light, on ribbons that face the camera. */
export function createStrands(pool: Pool, time: Value, noise: Texture): Mesh {
  const [from, to, middle, mood] = [pool.column(0), pool.column(1), pool.column(2), pool.column(3)];
  const [holds, refused, run] = [mood.x, mood.y, mood.z];
  const strength = middle.w;

  const first = middle.xyz.sub(from.xyz);
  const second = to.xyz.sub(middle.xyz);
  const reach = first.length().add(second.length()).max(0.02).toVar();
  const along = mix(-AHEAD, reach.add(AHEAD), uv().y).toVar();
  const part = along.div(reach).clamp(0, 1).toVar();
  const spine = mix(mix(from.xyz, middle.xyz, part), mix(middle.xyz, to.xyz, part), part);
  const ahead = normalize(mix(first, second, part).add(vec3(0, 0.00001, 0))).toVar();
  const place = spine.add(ahead.mul(along.sub(part.mul(reach)))).toVar();
  const side = normalize(cross(ahead, cameraPosition.sub(place)));

  const x = uv().x.sub(0.5).mul(BREADTH);
  const y = along.toVertexStage();
  const length = reach.toVertexStage().toVar();
  const pixel = fwidth(x).max(0.0001).toVar();
  /** Distance to the nearer end. */
  const inside = y.min(length.sub(y)).toVar();
  const loose = smoothstep(0, 1.2, inside).toVar();
  const rough = texture(noise, vec2(y.mul(0.31), time.mul(0.23))).level(float(0)).g.sub(0.45).toVar();

  // Two strands wind around each other. Refused, they come apart.
  const swing = mix(0.075, 0.03, holds).add(refused.mul(0.05)).mul(loose);
  const turn = y.mul(mix(3.4, 6, holds)).sub(time.mul(5)).toVar();
  const off = x.add(rough.mul(refused.mul(0.24).add(0.08)).mul(loose)).toVar();
  const one = off.sub(sin(turn).mul(swing)).abs();
  const two = off.add(sin(turn.mul(1.13)).mul(swing)).abs();
  const thick = mix(0.026, 0.042, holds).sub(refused.mul(0.006));
  const torn = refused.mul(smoothstep(0.08, 0.2, rough)).mul(0.05);
  const strand = thick.sub(one).max(thick.mul(0.6).sub(two).sub(torn)).sub(torn.mul(0.5));

  // Motes run along it from the first tower to the other end, with the tail behind them.
  const pace = mix(1.6, 3.4, holds);
  const behind = fract(time.mul(pace).sub(y).div(GAP)).mul(GAP).toVar();
  const drop = float(0.085).mul(behind.sub(0.085).div(0.55).oneMinus().clamp(0, 1).pow(0.8));
  const mote = behind.lessThan(0.085).select(float(0.085).sub(vec2(off, behind.sub(0.085)).length()), drop.sub(off.abs()))
    .sub(refused.mul(0.2));
  const line = strand.max(mote).min(inside.add(0.02)).toVar();

  // A knot of light at each end.
  const beat = sin(time.mul(6)).mul(0.012);
  const far = vec2(off, inside.min(0)).length();
  const knot = mix(0.13, 0.17, holds).sub(refused.mul(0.04)).add(beat).sub(vec2(x, inside).length()).toVar();

  // Once two towers are bound, light runs in from both ends and leaves nothing behind.
  const front = run.mul(length).mul(0.5).sub(inside).toVar();
  const running = step(0.0001, run).toVar();
  const comet = front.lessThan(0).select(
    float(0.18).sub(vec2(x, front).length()),
    // The tail burns out behind it and never reaches past the tower.
    front.div(1.7).oneMinus().clamp(0, 1).min(inside.add(0.18).mul(2.5).clamp(0, 1)).mul(0.2).sub(0.02).sub(x.add(rough.mul(front).mul(0.14)).abs()),
  );
  const left = step(front, 0).max(running.oneMinus()).toVar();
  const shape = crisp(line, pixel).max(crisp(knot, pixel)).mul(left).toVar();
  const head = crisp(comet, pixel).mul(running).toVar();
  const hot = crisp(comet.sub(0.07), pixel).mul(running).max(crisp(mote.sub(0.035), pixel).max(crisp(knot.sub(0.06), pixel)).mul(left));

  const own = mix(mix(vec3(0.05, 0.95, 0.56), vec3(1.5, 0.82, 0.2), holds), vec3(1.5, 0.12, 0.03), refused);
  const pale = mix(vec3(1.7, 1.25, 0.5), vec3(1.7, 0.5, 0.14), refused);
  const cover = shape.max(head).mul(strength).toVar();
  // Darkness close around it keeps it readable on the bright path.
  const shade = smoothstep(0.17, 0.02, far).mul(0.5).mul(left).mul(strength);
  const halo = far.div(0.42).oneMinus().clamp(0, 1).pow(2.5).mul(mix(0.2, 0.42, holds).sub(refused.mul(0.06))).mul(left)
    .add(running.mul(vec2(x, front.min(0).add(front.max(0).mul(0.4))).length().div(0.5).oneMinus().clamp(0, 1).pow(2)).mul(0.55))
    .mul(strength);

  const material = paint(
    new MeshBasicNodeMaterial(),
    mix(mix(own, vec3(1.5, 0.82, 0.2), head), pale, hot).mul(cover).add(own.mul(halo).mul(cover.oneMinus())),
    cover.max(shade),
  );
  material.positionNode = lift(place.add(side.mul(uv().x.sub(0.5).mul(BREADTH))), 1).mul(step(0.001, strength));
  const strands = new Mesh(new PlaneGeometry(1, 1, 1, 32), material);
  strands.renderOrder = 10;
  return strands;
}

/** A binding whose light is still running. */
interface Run {
  readonly from: Vector3;
  readonly to: Vector3;
  start: number;
}

/** Moves the threads: the one in the player's hand swings, a bound one snaps tight. */
export function createThreads(pool: Pool, clock: Clock): { draw(thread: Thread | undefined): void; bind(from: Vector3, to: Vector3): void } {
  const from = new Vector3();
  const to = new Vector3();
  const middle = new Vector3();
  const speed = new Vector3();
  const rest = new Vector3();
  const runs: Run[] = Array.from({ length: STRANDS - 1 }, () => ({ from: new Vector3(), to: new Vector3(), start: -Infinity }));
  let strength = 0;
  let holds = 0;
  let refused = 0;
  let previous = 0;
  let next = 0;

  const add = (index: number, a: Vector3, b: Vector3, c: Vector3, power: number, x: number, y: number, z: number): void => {
    const i = index * 16;
    put(pool.data, i, a.x, a.y, a.z, 0);
    put(pool.data, i + 4, b.x, b.y, b.z, 0);
    put(pool.data, i + 8, c.x, c.y, c.z, power);
    put(pool.data, i + 12, x, y, z, 0);
  };

  return {
    draw(thread) {
      const now = clock.read();
      const passed = Math.min(0.04, Math.max(0, now - previous));
      previous = now;
      const ease = 1 - Math.exp(-passed * 16);
      let count = 0;

      if (thread) {
        from.copy(thread.from);
        to.copy(thread.to);
        holds += ((thread.mood === 'holds' ? 1 : 0) - holds) * ease;
        refused += ((thread.mood === 'refused' ? 1 : 0) - refused) * ease;
      } else {
        // Let go, it slips back to its tower.
        to.lerp(from, ease);
      }
      rest.addVectors(from, to).multiplyScalar(0.5);
      rest.y -= from.distanceTo(to) * (0.17 - 0.15 * holds + 0.03 * refused);
      if (strength <= 0) {
        middle.copy(rest);
        speed.set(0, 0, 0);
        if (thread) {
          holds = thread.mood === 'holds' ? 1 : 0;
          refused = thread.mood === 'refused' ? 1 : 0;
        }
      }
      strength = Math.min(1, Math.max(0, strength + (thread ? passed / 0.12 : -passed / 0.18)));
      if (strength > 0) {
        speed.addScaledVector(rest.sub(middle), (120 + 260 * holds) * passed).multiplyScalar(Math.exp(-passed * (7 + 9 * holds)));
        middle.addScaledVector(speed, passed);
        add(count, from, to, middle, strength, holds, refused, 0);
        count += 1;
      }

      for (const run of runs) {
        const age = now - run.start;
        if (age > RUN) continue;
        // The snap lets it tremble like a string.
        rest.addVectors(run.from, run.to).multiplyScalar(0.5);
        rest.y += Math.sin(age * 58) * Math.exp(-age * 6) * 0.09 * run.from.distanceTo(run.to);
        add(count, run.from, run.to, rest, 1, 1, 0, Math.max(0.001, (age / RUN) ** RUSH));
        count += 1;
      }
      pool.fill(count);
    },

    bind(a, b) {
      const run = runs[next];
      next = (next + 1) % runs.length;
      if (!run) return;
      run.from.copy(a);
      run.to.copy(b);
      run.start = clock.read();
      // The thread in the hand has become this one.
      strength = 0;
    },
  };
}
