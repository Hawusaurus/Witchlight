import type { Element, PlacementProblem, TowerKind } from '../sim';

export const towerTexts: Readonly<Record<TowerKind, { readonly name: string; readonly about: string }>> = {
  lantern: { name: 'Lantern', about: 'Its little comets set enemies on fire.' },
  thorn: { name: 'Thorn', about: 'Slows and scratches everything nearby.' },
  crescent: { name: 'Crescent', about: 'Gets stronger with every wave.' },
  'midsummer-lamp': { name: 'Midsummer Lamp', about: 'Its big comets burn everything around them.' },
  'thorn-thicket': { name: 'Thorn Thicket', about: 'Hardly anything gets through its vines.' },
  'half-moon': { name: 'Half Moon', about: 'Sees the furthest and grows the strongest.' },
  'burning-bramble': { name: 'Burning Bramble', about: 'Everything it scratches keeps burning.' },
  eclipse: { name: 'Eclipse', about: 'A beam that switches between day and night.' },
  nightbloom: { name: 'Nightbloom', about: 'Its pollen sends enemies to sleep.' },
};

/** What a part gets better at. */
export const partTexts: Readonly<Record<Element, { readonly name: string; readonly better: string }>> = {
  sun: { name: 'Sun', better: 'Burns more' },
  nature: { name: 'Nature', better: 'Slows more' },
  moon: { name: 'Moon', better: 'Grows faster' },
};

export const problemTexts: Readonly<Record<PlacementProblem, string>> = {
  kind: 'This tower only grows by merging',
  taken: 'A tower already stands here',
  motes: 'Not enough motes',
  over: 'The night is over',
};

export const texts = {
  begin: 'Let the night begin',
  firstWave: 'First wave',
  nextWave: 'Next wave',
  playAgain: 'Play again',
  fullScreen: 'F11 for full screen',
  pickHint: 'Pick a tower, then click a stone square.',
  mergeHint: 'Two neighbours can merge: click the plus.',
  upgradeHint: 'Click a tower to upgrade its parts.',
  highest: 'Highest level',
  won: { title: 'The night is over', about: 'Dawn finds the glade, and the Witchlight still burns.' },
  lost: { title: 'The Witchlight went out', about: 'The glade lies cold, and the dark has come to stay.' },
} as const;
