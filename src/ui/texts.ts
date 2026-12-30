import {
  type Element,
  type HeroChoice,
  type HeroClass,
  type PlacementProblem,
  type Race,
  raceOf,
  races,
  type Skill,
  skillGains,
  type SpellProblem,
  type TowerKind,
} from '../sim';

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

  'bonfire-king': { name: 'Bonfire King', about: 'Throws three comets at once.' },
  'briar-beast': { name: 'Briar Beast', about: 'Every third bite does not let go.' },
  'full-moon': { name: 'Full Moon', about: 'Its blade jumps from enemy to enemy.' },
  'twilight-garden': { name: 'Twilight Garden', about: 'Burns, slows, cuts and sends to sleep. Its hits hurt sleepers most.' },
  'blazing-bramble': { name: 'Blazing Burning Bramble', about: 'Throws comets over its burning thorns.' },
  'wild-bramble': { name: 'Wild Burning Bramble', about: 'Its burning vines grab enemies and hold them.' },
  'blazing-eclipse': { name: 'Blazing Eclipse', about: 'Two bursting beams of day for every night.' },
  'silver-eclipse': { name: 'Silver Eclipse', about: 'Its beams of night jump to the next enemies.' },
  'wild-nightbloom': { name: 'Wild Nightbloom', about: 'Holds the first enemies and sends others to sleep.' },
  'silver-nightbloom': { name: 'Silver Nightbloom', about: 'Sends more to sleep, and throws silver blades.' },

  'captured-sun': { name: 'The Captured Sun', about: 'So hot that everything near it burns. Throws little suns.' },
  'old-forest': { name: 'The Old Forest', about: 'The ground itself wakes up and holds on for long.' },
  'moon-queen': { name: 'The Moon Queen', about: 'Her blade dances through the whole crowd.' },
  'grand-blazing-bramble': { name: 'Grand Blazing Burning Bramble', about: 'Two comets at once over very hot thorns.' },
  'grand-wild-bramble': { name: 'Grand Wild Burning Bramble', about: 'Its burning vines hold on for long.' },
  'twin-bramble': { name: 'Twin Burning Bramble', about: 'Its vines hold enemies while comets rain on them.' },
  'grand-blazing-eclipse': { name: 'Grand Blazing Eclipse', about: 'Three bursting beams of day for every night.' },
  'grand-silver-eclipse': { name: 'Grand Silver Eclipse', about: 'Three jumping beams of night for every day.' },
  'twin-eclipse': { name: 'Twin Eclipse', about: 'Shoots two beams at once.' },
  'grand-wild-nightbloom': { name: 'Grand Wild Nightbloom', about: 'Hardly anyone walks past: vines for some, sleep for the rest.' },
  'grand-silver-nightbloom': { name: 'Grand Silver Nightbloom', about: 'Whole crowds fall asleep under its jumping blades.' },
  'twin-nightbloom': { name: 'Twin Nightbloom', about: 'Holds them, sends them to sleep and cuts them.' },
  'blazing-garden': { name: 'Blazing Twilight Garden', about: 'A Twilight Garden with comets that burst.' },
  'wild-garden': { name: 'Wild Twilight Garden', about: 'A Twilight Garden with vines that hold on.' },
  'silver-garden': { name: 'Silver Twilight Garden', about: 'A Twilight Garden with blades that jump.' },
};

/** What a part gets better at. */
export const partTexts: Readonly<Record<Element, { readonly name: string; readonly better: string }>> = {
  sun: { name: 'Sun', better: 'Burns more' },
  nature: { name: 'Nature', better: 'Slows more' },
  moon: { name: 'Moon', better: 'Grows faster' },
};

const percent = (share: number): string => `${Math.round(share * 100)}%`;

export const raceTexts: Readonly<Record<Race, { readonly name: string; readonly bonus: string; about(hero: HeroChoice): string }>> = {
  fox: { name: 'Fox', bonus: 'Toy fox', about: () => 'Leaves a toy where the spell lands. Enemies stop to play with it.' },
  bear: { name: 'Bear', bonus: 'Guardian', about: (hero) => `The Witchlight starts with ${raceOf(hero).light} more light.` },
  otter: { name: 'Otter', bonus: 'Holding hands', about: (hero) => `Merging towers costs ${percent(1 - (raceOf(hero).mergeShare ?? 1))} less.` },
};

export const classTexts: Readonly<Record<HeroClass, { readonly name: string; readonly spell: string; readonly about: string }>> = {
  witch: { name: 'Witch', spell: 'Hex', about: 'Draws a circle on the path. Enemies in it take much more damage.' },
  hunter: { name: 'Hunter', spell: 'Mark', about: 'All towers aim at one enemy and hurt it more. When it falls, the mark jumps on.' },
  druid: { name: 'Druid', spell: 'Roots', about: 'Roots grow out of the path and hold everything in their circle.' },
};

export const nameHero = ({ race, heroClass }: HeroChoice): string => `${raceTexts[race].name} ${classTexts[heroClass].name}`;

interface SkillText {
  readonly name: string;
  readonly about: string;
}
const animalSkills: Readonly<Record<Race, SkillText>> = {
  fox: { name: 'Better toy', about: 'The toy stays longer, and enemies play with it for longer.' },
  bear: { name: 'Big heart', about: `The Witchlight starts with ${races.bear.gain.light} more light.` },
  otter: { name: 'Firm grip', about: `Merging towers costs another ${percent(-races.otter.gain.mergeShare)} less.` },
};
const spellSkills: Readonly<Record<HeroClass, SkillText>> = {
  witch: { name: 'Darker hex', about: 'Enemies in the circle take even more damage.' },
  hunter: { name: 'Sharp eyes', about: 'The marked enemy takes even more damage.' },
  druid: { name: 'Deep roots', about: 'The roots hold on for longer.' },
};
const skillTexts: Readonly<Record<Exclude<Skill, 'spell' | 'animal'>, SkillText>> = {
  haste: { name: 'Quick paws', about: `The spell is ready again ${percent(skillGains.haste)} sooner.` },
  pockets: { name: 'Full pockets', about: `Every night starts with ${skillGains.pockets} more motes.` },
  tools: { name: 'Good tools', about: `Upgrades cost ${percent(skillGains.tools)} less.` },
};
/** What a skill is called and does for this hero. */
export function aboutSkill(skill: Skill, { race, heroClass }: HeroChoice): SkillText {
  if (skill === 'spell') return spellSkills[heroClass];
  return skill === 'animal' ? animalSkills[race] : skillTexts[skill];
}

export const nightTexts: readonly { readonly name: string; readonly about: string }[] = [
  { name: 'The first night', about: 'The dark comes to look.' },
  { name: 'Hound night', about: 'They are fast, and they come in packs.' },
  { name: 'The long march', about: 'Slow and tough, row after row.' },
  { name: 'The wild hunt', about: 'Everybody comes at once.' },
  { name: 'The longest night', about: 'Ten waves until dawn.' },
];

export const spellProblemTexts: Readonly<Record<SpellProblem, string>> = {
  gone: 'Nobody can cast this',
  calm: 'Save it for the next wave',
  wait: 'Not ready yet',
  nobody: 'No enemy is there',
  over: 'The night is over',
};

export const problemTexts: Readonly<Record<PlacementProblem, string>> = {
  kind: 'This tower only grows by merging',
  taken: 'A tower already stands here',
  motes: 'Not enough motes',
  over: 'The night is over',
};

export const texts = {
  begin: 'Let the night begin',
  heroTitle: 'Who guards the glade?',
  ready: 'Into the night',
  spellHint: 'Press Q, then click the path to cast your spell.',
  firstWave: 'First wave',
  nextWave: 'Next wave',
  playAgain: 'Play again',
  tryAgain: 'Try again',
  levelUp: 'Level up',
  learn: 'Learn this',
  farNight: 'Win the night before it first.',
  fullScreen: 'F11 for full screen',
  pickHint: 'Pick a tower, then click a stone square.',
  mergeHint: 'Two neighbours can merge: click the plus.',
  growHint: 'Merged towers can take in more neighbours, up to four.',
  upgradeHint: 'Click a tower to upgrade its parts.',
  highest: 'Highest level',
  won: { title: 'The night is over', about: 'Dawn finds the glade, and the Witchlight still burns.' },
  finished: { title: 'The glade is safe', about: 'This hero has won every night. The dark goes looking for another forest.' },
  lost: { title: 'The Witchlight went out', about: 'The glade lies cold, and the dark has come to stay.' },
} as const;
