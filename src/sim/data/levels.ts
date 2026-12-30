import { type BurnData, type Element, type TowerData, type TowerKind, towers } from './towers';

/** One element of a tower, and how far the players have brought it. Every part starts at level 1. */
export interface Part {
  readonly element: Element;
  readonly level: number;
}

/** Price in motes of light for level 2 and for level 3. */
const upgradeCosts: readonly number[] = [30, 50];
export const HIGHEST_LEVEL = upgradeCosts.length + 1;

/** What the next level of a part costs, or undefined if there is none. */
export const upgradeCostOf = ({ level }: Part): number | undefined => upgradeCosts[level - 1];

/** What one level more adds, as a share of what the tower has at level 1. */
interface Gain {
  /** Damage of every hit. All parts of a tower share it. */
  readonly damage: number;
  /** Damage of the fire. */
  readonly burn?: number;
  /** How much enemies are slowed, and how long vines hold them. */
  readonly hold?: number;
  /** How long they sleep. */
  readonly sleep?: number;
  /** How much the tower grows with every wave. */
  readonly rise?: number;
}

/** Every element gets better at what it is good at. */
const gains: Readonly<Record<Element, Gain>> = {
  sun: { damage: 0.6, burn: 0.75 },
  nature: { damage: 0.5, hold: 0.15, sleep: 0.2 },
  moon: { damage: 0.55, rise: 0.5 },
};

/** What a tower can do with parts of these levels. */
export function statsOf(kind: TowerKind, parts: readonly Part[]): TowerData {
  const data: TowerData = towers[kind];
  /** Parts of the same element share its talent, so that upgrading two Suns does not count twice. */
  const talent = (name: Exclude<keyof Gain, 'damage'>): number => {
    const own = parts.filter(({ element }) => gains[element][name] !== undefined);
    return own.reduce((sum, { element, level }) => sum + ((level - 1) * (gains[element][name] ?? 0)) / own.length, 1);
  };
  const damage = parts.reduce((sum, { element, level }) => sum + ((level - 1) * gains[element].damage) / parts.length, 1);
  const [burn, hold, sleep, rise] = [talent('burn'), talent('hold'), talent('sleep'), talent('rise')];
  const { shots, thorns, pollen, heat } = data;
  const hotter = (fire: BurnData): BurnData => ({ ...fire, damage: fire.damage * burn });

  return {
    ...data,
    ...(shots && {
      shots: shots.map((shot) => ({
        ...shot,
        damage: shot.damage * damage,
        ...(shot.burn && { burn: hotter(shot.burn) }),
        ...(shot.rise && { rise: shot.rise * rise }),
      })),
    }),
    ...(thorns && {
      thorns: {
        ...thorns,
        damage: thorns.damage * damage,
        pace: thorns.pace - (1 - thorns.pace) * (hold - 1),
        ...(thorns.burn && { burn: hotter(thorns.burn) }),
        ...(thorns.grip && { grip: { ...thorns.grip, seconds: thorns.grip.seconds * hold } }),
      },
    }),
    ...(pollen && { pollen: { ...pollen, seconds: pollen.seconds * sleep, rise: pollen.rise * rise } }),
    ...(heat && { heat: hotter(heat) }),
  };
}
