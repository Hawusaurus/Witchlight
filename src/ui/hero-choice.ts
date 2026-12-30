import { classNames, type HeroChoice, type HeroClass, type Race, raceNames } from '../sim';
import type { Picture } from '../render/picture';
import type { Spot } from '../render/places';
import type { SpriteName } from '../render/sprites';
import type { Lettering } from './lettering';
import { type Box, drawButton, ink, isInside, type Panels } from './panels';
import { classTexts, raceTexts, texts } from './texts';

type Target =
  | { readonly type: 'race'; readonly race: Race }
  | { readonly type: 'class'; readonly heroClass: HeroClass }
  | { readonly type: 'ready' };

/** The page where a player picks an animal and a class. */
export interface HeroPage {
  readonly choice: HeroChoice;
  /** Returns whether the player is ready to play. */
  click(mouse: Spot | undefined): boolean;
  /** Returns whether this key does something. */
  press(key: string): boolean;
  update(seconds: number): void;
  draw(picture: Picture, mouse: Spot | undefined): void;
}

export const spellIcons: Readonly<Record<HeroClass, SpriteName>> = {
  witch: 'spell-hex',
  hunter: 'spell-mark',
  druid: 'spell-roots',
};

const PAGE = { width: 420, height: 252 };
const CARD = { width: 60, height: 68, gap: 4 };
/** Rows of cards, counted from the top of the page. */
const RACES = 40;
const CLASSES = 126;
/** How long a hero shows its spell after it was picked. */
const POSE_SECONDS = 0.6;

export function createHeroPage(panels: Panels, lettering: Lettering): HeroPage {
  let choice: HeroChoice = { race: 'fox', heroClass: 'witch' };
  let page: Box = { x: 110, y: 54, ...PAGE };
  let time = 0;
  let pose = 0;

  const cardBox = (row: number, index: number): Box => ({
    x: page.x + 14 + index * (CARD.width + CARD.gap),
    y: page.y + row,
    width: CARD.width,
    height: CARD.height,
  });
  const readyBox = (): Box => {
    const width = lettering.measure(texts.ready, 'font-big') + 60;
    return { x: Math.round(page.x + (page.width - width) / 2), y: page.y + page.height - 42, width, height: 30 };
  };

  function pick(change: Partial<HeroChoice>): void {
    choice = { ...choice, ...change };
    pose = POSE_SECONDS;
  }

  function findTarget(mouse: Spot | undefined): Target | undefined {
    if (!mouse) return undefined;
    const isAt = (box: Box): boolean => isInside(box, mouse.x, mouse.y);
    if (isAt(readyBox())) return { type: 'ready' };
    const race = raceNames.find((_, index) => isAt(cardBox(RACES, index)));
    if (race) return { type: 'race', race };
    const heroClass = classNames.find((_, index) => isAt(cardBox(CLASSES, index)));
    return heroClass && { type: 'class', heroClass };
  }

  function drawCard(picture: Picture, box: Box, hero: HeroChoice, name: string, key: number, isHovered: boolean, isPicked: boolean): void {
    panels.frame(picture, isPicked ? 'card-selected' : 'card', box);
    const casts = isPicked && pose > 0;
    const frame = casts ? (pose > POSE_SECONDS - 0.15 ? 0 : 1) : isPicked || isHovered ? time * 5 : 0;
    const [x, y] = [box.x + box.width / 2, box.y + 51 - (isHovered && !isPicked ? 1 : 0)];
    panels.put(picture, `${hero.race}-${hero.heroClass}-${casts ? 'cast' : 'down'}`, x, y, frame);
    lettering.write(picture, name, Math.round(x - lettering.measure(name) / 2), box.y + 55, ink.dark);
    lettering.write(picture, String(key), box.x + 4, box.y + 4, ink.soft);
  }

  /** The words to the right of a row of cards. */
  function drawAbout(picture: Picture, row: number, title: string, about: string, icon?: SpriteName): void {
    const x = page.x + 14 + 3 * (CARD.width + CARD.gap) + 8;
    const y = page.y + row + 3;
    if (icon) panels.put(picture, icon, x, y - 2);
    lettering.write(picture, title, x + (icon ? 30 : 0), y + 1, ink.dark, 'font-big');
    lettering.wrap(about, page.x + page.width - 14 - x).forEach((line, index) => {
      lettering.write(picture, line, x, y + 22 + index * 11, ink.soft);
    });
  }

  return {
    get choice() {
      return choice;
    },

    click(mouse) {
      const target = findTarget(mouse);
      if (target?.type === 'race') pick({ race: target.race });
      if (target?.type === 'class') pick({ heroClass: target.heroClass });
      return target?.type === 'ready';
    },

    press(key) {
      const number = Number(key) - 1;
      const race = raceNames[number];
      const heroClass = classNames[number - raceNames.length];
      if (race) pick({ race });
      if (heroClass) pick({ heroClass });
      return race !== undefined || heroClass !== undefined;
    },

    update(seconds) {
      time += seconds;
      pose = Math.max(0, pose - seconds);
    },

    draw(picture, mouse) {
      page = {
        ...PAGE,
        x: Math.round(picture.left + (picture.width - PAGE.width) / 2),
        y: Math.round(picture.top + (picture.height - PAGE.height) / 2),
      };
      const target = findTarget(mouse);
      panels.frame(picture, 'panel-paper', page);
      const titleX = Math.round(page.x + (page.width - lettering.measure(texts.heroTitle, 'font-big')) / 2);
      lettering.write(picture, texts.heroTitle, titleX, page.y + 13, ink.dark, 'font-big');

      raceNames.forEach((race, index) => {
        const isHovered = target?.type === 'race' && target.race === race;
        drawCard(picture, cardBox(RACES, index), { ...choice, race }, raceTexts[race].name, index + 1, isHovered, choice.race === race);
      });
      classNames.forEach((heroClass, index) => {
        const isHovered = target?.type === 'class' && target.heroClass === heroClass;
        const key = raceNames.length + index + 1;
        const { name } = classTexts[heroClass];
        drawCard(picture, cardBox(CLASSES, index), { ...choice, heroClass }, name, key, isHovered, choice.heroClass === heroClass);
      });

      // The words belong to the card at the mouse, so that players can read before they pick.
      const race = target?.type === 'race' ? target.race : choice.race;
      const heroClass = target?.type === 'class' ? target.heroClass : choice.heroClass;
      drawAbout(picture, RACES, raceTexts[race].bonus, raceTexts[race].about);
      drawAbout(picture, CLASSES, classTexts[heroClass].spell, classTexts[heroClass].about, spellIcons[heroClass]);
      const box = readyBox();
      drawButton(picture, panels, lettering, box, texts.ready, target?.type === 'ready', true);
      panels.put(picture, 'icon-key-space', box.x + box.width - 38, box.y + 8);
    },
  };
}
