import { type HeroChoice, HIGHEST_RANK, rankOf, type Skill, skillNames } from '../sim';
import type { Picture } from '../render/picture';
import type { Spot } from '../render/places';
import type { SpriteName } from '../render/sprites';
import { spellIcons } from './hero-choice';
import type { Lettering } from './lettering';
import { type Box, drawButton, ink, isInside, type Panels } from './panels';
import type { Progress } from './progress';
import { aboutSkill, nameHero, texts } from './texts';

/** The page where a hero reaches a new level and the player picks what it learns. */
export interface LearnPage {
  /** Shows this hero, which has just won a night. */
  open(hero: HeroChoice): void;
  /** Returns whether the hero has learned something. */
  click(mouse: Spot | undefined): boolean;
  press(key: string): boolean;
  /** The hero learns what the player has picked. */
  learn(): void;
  update(seconds: number): void;
  draw(picture: Picture, mouse: Spot | undefined): void;
  readonly title: string;
}

const PAGE = { width: 420, height: 260 };
const CARD = { width: 74, height: 62, gap: 5 };
const CARDS = 104;
/** Stars around the hero: where they are, seen from its feet, and when they twinkle. */
const STARS = [[-44, -30, 0], [-28, -46, 2.1], [30, -44, 1.2], [46, -26, 3.4], [-60, -12, 4.2], [62, -8, 5.1]] as const;

const iconOf = (skill: Skill, { race, heroClass }: HeroChoice): SpriteName => {
  if (skill === 'spell') return spellIcons[heroClass];
  return skill === 'animal' ? `skill-${race}` : `skill-${skill}`;
};

export function createLearnPage(panels: Panels, lettering: Lettering, progress: Progress): LearnPage {
  let hero: HeroChoice = progress.last;
  let picked: Skill = 'spell';
  let page: Box = { x: 110, y: 50, ...PAGE };
  let time = 0;

  const rank = (skill: Skill): number => rankOf({ ...hero, skills: progress.of(hero).skills }, skill);
  const isOpen = (skill: Skill): boolean => rank(skill) < HIGHEST_RANK;
  const titleOf = (): string => `${nameHero(hero)} reaches level ${progress.levelOf(hero) + 1}`;

  const cardBox = (index: number): Box => ({
    x: page.x + 15 + index * (CARD.width + CARD.gap),
    y: page.y + CARDS,
    width: CARD.width,
    height: CARD.height,
  });
  const learnBox = (): Box => {
    const width = lettering.measure(texts.learn, 'font-big') + 60;
    return { x: Math.round(page.x + (page.width - width) / 2), y: page.y + page.height - 40, width, height: 30 };
  };
  const findSkill = (mouse: Spot | undefined): Skill | undefined =>
    mouse && skillNames.find((_, index) => isInside(cardBox(index), mouse.x, mouse.y));

  const learn = (): void => progress.learn(hero, picked);

  return {
    get title() {
      return titleOf();
    },

    open({ race, heroClass }) {
      hero = { race, heroClass };
      picked = skillNames.find(isOpen) ?? 'spell';
      time = 0;
    },

    click(mouse) {
      const skill = findSkill(mouse);
      if (skill && isOpen(skill)) picked = skill;
      const isReady = mouse !== undefined && isInside(learnBox(), mouse.x, mouse.y);
      if (isReady) learn();
      return isReady;
    },

    press(key) {
      const skill = skillNames[Number(key) - 1];
      if (!skill) return false;
      if (isOpen(skill)) picked = skill;
      return true;
    },

    learn,

    update(seconds) {
      time += seconds;
    },

    draw(picture, mouse) {
      page = {
        ...PAGE,
        x: Math.round(picture.left + (picture.width - PAGE.width) / 2),
        y: Math.round(picture.top + (picture.height - PAGE.height) / 2),
      };
      const middle = page.x + page.width / 2;
      const center = (text: string, y: number, color: number, font?: 'font-big'): void =>
        lettering.write(picture, text, Math.round(middle - lettering.measure(text, font) / 2), y, color, font);
      panels.frame(picture, 'panel-paper', page);
      center(titleOf(), page.y + 13, ink.dark, 'font-big');

      // The hero is happy: it jumps and casts in turns.
      const feet = page.y + 94;
      const isUp = time % 1.6 < 0.5;
      const height = isUp ? Math.round(Math.sin(((time % 1.6) / 0.5) * Math.PI) * 7) : 0;
      panels.put(picture, `${hero.race}-${hero.heroClass}-${isUp ? 'cast' : 'down'}`, middle, feet - height, isUp ? 1 : time * 5);
      for (const [x, y, start] of STARS) {
        const phase = (time * 1.3 + start) % 2.4;
        if (phase < 1.7) panels.put(picture, 'icon-star', middle + x - 4, feet + y - Math.round(phase * 4));
      }

      const hovered = findSkill(mouse);
      skillNames.forEach((skill, index) => {
        const box = cardBox(index);
        const open = isOpen(skill);
        panels.frame(picture, !open ? 'card-disabled' : skill === picked ? 'card-selected' : 'card', box);
        const lift = open && skill === hovered && skill !== picked ? 1 : 0;
        const x = box.x + box.width / 2;
        panels.put(picture, iconOf(skill, hero), x - 12, box.y + 9 - lift);
        const { name } = aboutSkill(skill, hero);
        lettering.write(picture, name, Math.round(x - lettering.measure(name) / 2), box.y + 35, ink.dark);
        lettering.write(picture, String(index + 1), box.x + 4, box.y + 4, ink.soft);
        const reached = rank(skill);
        for (let gem = 0; gem < HIGHEST_RANK; gem += 1) {
          // The gem that the hero would get now blinks.
          const isLit = gem < reached || (gem === reached && skill === picked && time % 0.8 < 0.5);
          panels.put(picture, isLit ? 'gem-sun' : 'gem-empty', Math.round(x) - 12 + gem * 8, box.y + 48);
        }
      });

      const shown = hovered ?? picked;
      const { about } = aboutSkill(shown, hero);
      const lines = lettering.wrap(isOpen(shown) ? about : texts.highest, PAGE.width - 60);
      lines.forEach((line, index) => center(line, page.y + CARDS + CARD.height + 14 + index * 12, ink.soft));

      const box = learnBox();
      drawButton(picture, panels, lettering, box, texts.learn, mouse !== undefined && isInside(box, mouse.x, mouse.y), true);
      panels.put(picture, 'icon-key-space', box.x + box.width - 38, box.y + 8);
    },
  };
}
