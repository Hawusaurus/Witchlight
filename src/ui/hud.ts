import {
  areNeighbours,
  type Command,
  findMerge,
  type GameEvent,
  gladeMap,
  type HeroClass,
  listSquares,
  type Simulation,
  spellOf,
  type Square,
  type Tower,
  type TowerKind,
  towerKinds,
  towers as towerData,
} from '../sim';
import { EMPTY, glowCode, glowing, lighter } from '../render/palette';
import type { Picture } from '../render/picture';
import { ENEMY_CHEST, ENEMY_FEET, type Spot, spotOf, TILE, type TowerPlaces } from '../render/places';
import type { Sprites } from '../render/sprites';
import { createHeroPage, spellIcons } from './hero-choice';
import { createLearnPage } from './learn-page';
import { createLettering } from './lettering';
import { type Box, createPanels, drawButton, ink, isInside, type UpgradeLayout } from './panels';
import { createProgress, type Progress } from './progress';
import { classTexts, nameHero, nightTexts, partTexts, problemTexts, spellProblemTexts, texts, towerTexts } from './texts';

/** What the mouse can point at. */
type Target =
  | { readonly type: 'begin' | 'wave' | 'again' }
  | { readonly type: 'card'; readonly kind: TowerKind }
  | { readonly type: 'spell' }
  /** A spot for the spell in the hand. */
  | { readonly type: 'aim'; readonly spot: Spot }
  | { readonly type: 'merge'; readonly pair: Pair }
  | { readonly type: 'tower'; readonly tower: Tower }
  /** A row of the window for upgrades, or the space around the rows. */
  | { readonly type: 'upgrade'; readonly tower: Tower; readonly part: number }
  | { readonly type: 'window' }
  | { readonly type: 'square'; readonly square: Square };

/** Two neighbours that can become one tower. */
interface Pair {
  readonly towers: readonly [Tower, Tower];
  readonly kind: TowerKind;
  readonly x: number;
  readonly y: number;
}

export interface Hud {
  /** The mouse is at this pixel of the map, or has left the window. */
  point(spot: Spot | undefined): void;
  /** `keep` leaves the tower in the hand for the next square. */
  click(keep: boolean): void;
  /** Puts away what the player holds, and closes the window for upgrades. */
  cancel(): void;
  /** Returns whether this key does something. */
  press(key: string): boolean;
  handle(event: GameEvent): void;
  update(seconds: number): void;
  /** Marks on the ground, below everything that stands. */
  paintSquares(picture: Picture): void;
  draw(picture: Picture): void;
  /** Whether the player has a tower in the hand. */
  readonly isHolding: boolean;
  /** What just became important, for screen readers. */
  readonly status: string;
}

const CARD = { width: 34, height: 33, gap: 2 };
/** Between the towers and the spell. */
const SPELL_GAP = 6;
const NOTE_SECONDS = 1.4;
/** Which of the heroes this player is. */
const ME = 0;
/** The ring around a single enemy, in pixels. */
const MARK_RADIUS = 15;
const spellColors: Readonly<Record<HeroClass, number>> = {
  witch: glowCode('plum', 3),
  hunter: glowCode('gold', 2),
  // The lightest green, because the ring lies on grass.
  druid: glowCode('grass', 5),
};
const kinds = towerKinds.filter((kind) => towerData[kind].parts.length === 1);
const squares = listSquares(gladeMap);
const neighbours = squares.flatMap((a) => squares.filter((b) => a.id < b.id && areNeighbours(a, b)).map((b) => [a, b] as const));

export function createHud(simulation: Simulation, sprites: Sprites, places: TowerPlaces, progress: Progress = createProgress()): Hud {
  const { state } = simulation;
  const send = (command: Command): void => simulation.send(command);
  const lettering = createLettering(sprites);
  const panels = createPanels(sprites, lettering);
  const heroPage = createHeroPage(panels, lettering, progress);
  const learnPage = createLearnPage(panels, lettering, progress);

  /** Sprites have some room for movement above them, which the cards leave out. */
  const firstRows = new Map(
    kinds.map((kind) => [kind, Math.floor((sprites[kind].frames[0]?.findIndex((code) => code !== EMPTY) ?? 0) / sprites[kind].width)]),
  );

  let time = 0;
  /** The pages before the night. */
  let page: 'title' | 'learn' | 'heroes' | undefined = 'title';
  /** Whether the hero has just won the last night for the first time. */
  let isFinished = false;
  let mouse: Spot | undefined;
  let held: TowerKind | undefined;
  /** Whether the player is about to cast. */
  let isAiming = false;
  /** The id of the tower whose window for upgrades is open. */
  let selected: number | undefined;
  /** A short message at the mouse. */
  let note = { text: '', left: 0 };
  /** Seconds that a sign goes on reacting to a change. */
  const stirs = { light: 0, motes: 0, spell: 0 };
  let lastMotes = state.motes;
  let lastWait = 0;
  let hasMerged = false;
  /** Whether a merged tower has already taken in another one. */
  let hasGrown = false;
  let hasUpgraded = false;
  let hasCast = false;
  let status = '';
  let edges: Box = { x: 0, y: 0, width: 640, height: 360 };

  const isOver = (): boolean => state.phase === 'won' || state.phase === 'lost';
  const towerOn = ({ id }: Square): Tower | undefined => state.towers.find((tower) => tower.squares.includes(id));

  const findSelected = (): Tower | undefined => state.towers.find(({ id }) => id === selected);
  /** The spot above a tower that bubbles point at. */
  const tipOf = (tower: Tower): Spot => {
    const { x, y } = places.footOf(tower);
    return { x, y: y - sprites[tower.kind].height + 6 };
  };
  const layoutOf = (tower: Tower): UpgradeLayout => {
    const { x, y } = tipOf(tower);
    return panels.layoutUpgrades(edges, tower.kind, x, y);
  };
  /** The part with the lowest level, which the key upgrades next. */
  const findNextPart = ({ parts }: Tower): number | undefined => {
    const open = parts.flatMap((part, index) => (simulation.upgradeCostOf(part) === undefined ? [] : [{ index, level: part.level }]));
    return open.sort((a, b) => a.level - b.level)[0]?.index;
  };

  /** All neighbours that can merge. Those the players cannot pay for are left out. */
  function findPairs(): readonly Pair[] {
    if (held || isAiming || page) return [];
    /** Where big towers touch with more than one square, they still get a single plus in the middle. */
    const spots = new Map<string, { readonly towers: Pair['towers']; readonly at: Spot[] }>();
    for (const [a, b] of neighbours) {
      const [first, second] = [towerOn(a), towerOn(b)];
      if (!first || !second || first === second || simulation.findMergeProblem(first.id, second.id)) continue;
      // The plus sits between two towers side by side, and outside of two that stand in a column.
      const outward = a.column === b.column ? (a.column === 0 ? -11 : 11) : 0;
      const pair: Pair['towers'] = first.id < second.id ? [first, second] : [second, first];
      const key = pair.map(({ id }) => id).join();
      const spot = { x: ((a.x + b.x) / 2) * TILE + outward, y: ((a.z + b.z) / 2) * TILE + 3 };
      spots.set(key, { towers: pair, at: [...(spots.get(key)?.at ?? []), spot] });
    }
    return [...spots.values()].flatMap(({ towers, at }): readonly Pair[] => {
      const kind = findMerge(towers[0].kind, towers[1].kind);
      const middle = (axis: 'x' | 'y'): number => at.reduce((sum, spot) => sum + spot[axis], 0) / at.length;
      return kind ? [{ towers, kind, x: middle('x'), y: middle('y') }] : [];
    });
  }

  const cardPanel = (): Box => {
    const width = kinds.length * (CARD.width + CARD.gap) + SPELL_GAP + CARD.width + 12;
    return { x: Math.round(edges.x + (edges.width - width) / 2), y: edges.y + edges.height - 43, width, height: 41 };
  };
  const cardBox = (index: number): Box => {
    const { x, y } = cardPanel();
    return { x: x + 6 + index * (CARD.width + CARD.gap), y: y + 4, width: CARD.width, height: CARD.height };
  };
  const spellBox = (): Box => {
    const box = cardBox(kinds.length);
    return { ...box, x: box.x + SPELL_GAP };
  };
  const waveText = (): string => (state.wave === 1 ? texts.firstWave : texts.nextWave);
  const waveBox = (): Box => {
    const width = lettering.measure(waveText()) + 48;
    return { x: edges.x + edges.width - width - 6, y: edges.y + edges.height - 32, width, height: 24 };
  };
  const centered = (width: number, height: number, y: number): Box => ({
    x: Math.round(edges.x + (edges.width - width) / 2),
    y: edges.y + y,
    width,
    height,
  });
  const beginBox = (): Box => centered(lettering.measure(texts.begin, 'font-big') + 26, 30, 146);
  const endingBox = (): Box => centered(224, 118, 54);
  const againText = (): string => {
    if (state.phase === 'lost') return texts.tryAgain;
    return progress.canLearn(heroPage.choice) ? texts.levelUp : texts.playAgain;
  };
  const againBox = (): Box => centered(lettering.measure(againText(), 'font-big') + 26, 30, 130);

  function findTarget(): Target | undefined {
    if (!mouse) return undefined;
    const { x, y } = mouse;
    const isAt = (box: Box): boolean => isInside(box, x, y);
    if (page) return page === 'title' && isAt(beginBox()) ? { type: 'begin' } : undefined;
    if (isOver()) return isAt(againBox()) ? { type: 'again' } : undefined;
    const own = findSelected();
    if (own) {
      const { box, rows } = layoutOf(own);
      const part = rows.findIndex(isAt);
      if (part >= 0) return { type: 'upgrade', tower: own, part };
      if (isAt(box)) return { type: 'window' };
    }
    const card = kinds.findIndex((_, index) => isAt(cardBox(index)));
    if (kinds[card]) return { type: 'card', kind: kinds[card] };
    if (isAt(spellBox())) return { type: 'spell' };
    if (state.phase === 'building' && isAt(waveBox())) return { type: 'wave' };
    if (isAiming) return { type: 'aim', spot: mouse };
    const pair = findPairs().find((other) => Math.hypot(other.x - x, other.y - y) < 9);
    if (pair) return { type: 'merge', pair };
    const square = squares.find((spot) => Math.abs(spot.x * TILE - x) <= TILE / 2 && Math.abs(spot.z * TILE - y) <= TILE / 2);
    if (held) return square && { type: 'square', square };
    const tower = state.towers
      .toSorted((a, b) => b.z - a.z)
      .find((other) => {
        const foot = places.footOf(other);
        const size = other.squares.length;
        return Math.abs(foot.x - x) < 7 + size * 5 && y < foot.y + 4 && y > foot.y - 20 - size * 6;
      });
    if (tower) return { type: 'tower', tower };
    return square && { type: 'square', square };
  }

  const say = (text: string): void => {
    note = { text, left: NOTE_SECONDS };
  };

  function hold(kind: TowerKind): void {
    if (state.motes < towerData[kind].cost) say(problemTexts.motes);
    else held = held === kind ? undefined : kind;
    selected = undefined;
    isAiming = false;
  }

  /** Takes the spell into the hand, or puts it back. */
  function aim(): void {
    const hero = state.heroes[ME];
    if (!hero) return;
    const wasAiming = isAiming;
    putAway();
    if (state.phase !== 'wave') return say(spellProblemTexts.calm);
    if (hero.wait > 0) return say(spellProblemTexts.wait);
    isAiming = !wasAiming;
  }

  function cast({ x, y }: Spot): void {
    const [groundX, groundZ] = [x / TILE, (y - ENEMY_CHEST) / TILE];
    const problem = simulation.findSpellProblem(ME, groundX, groundZ);
    if (problem) return say(spellProblemTexts[problem]);
    send({ type: 'cast-spell', hero: ME, x: groundX, z: groundZ });
    isAiming = false;
  }

  function upgrade(tower: Tower, part: number): void {
    const problem = simulation.findUpgradeProblem(tower.id, part);
    if (problem === 'motes' || problem === 'over') return say(problemTexts[problem]);
    if (!problem) send({ type: 'upgrade-part', tower: tower.id, part });
  }

  function putAway(): void {
    held = undefined;
    isAiming = false;
    selected = undefined;
  }

  /** Goes to the heroes, or first to the new level of the one that has won a night. */
  function showHeroes(): void {
    if (progress.canLearn(heroPage.choice)) {
      learnPage.open(heroPage.choice);
      page = 'learn';
      status = learnPage.title;
      return;
    }
    heroPage.moveOn();
    page = 'heroes';
    status = texts.heroTitle;
  }

  /** Turns the page: from the title to the heroes, and from there into the night. */
  function begin(): void {
    // A player can also pick a hero who still has something to learn from another day.
    if (page !== 'heroes' || progress.canLearn(heroPage.choice)) return showHeroes();
    progress.play(heroPage.choice);
    send({ type: 'choose-night', night: heroPage.night });
    send({ type: 'choose-heroes', heroes: [heroPage.choice] });
    page = undefined;
    status = texts.pickHint;
  }

  /** After a night, the player can pick another hero. */
  function playAgain(): void {
    const { night } = state;
    send({ type: 'restart' });
    showHeroes();
    if (state.phase === 'lost') heroPage.stay(night);
  }

  function startWave(): void {
    held = undefined;
    send({ type: 'start-wave' });
  }

  /** A lighter circle with a dashed edge that slowly turns. */
  function drawCircle(picture: Picture, x: number, y: number, radius: number, color = glowCode('gold', 3)): void {
    const steps = Math.round(radius * 6.3);
    picture.ellipse(x, y, radius, radius, lighter);
    for (let step = 0; step < steps; step += 1) {
      if ((step + Math.floor(time * 10)) % 12 > 7) continue;
      const angle = (step / steps) * Math.PI * 2;
      picture.box(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 1, 2, color);
    }
  }
  const drawRange = (picture: Picture, x: number, y: number, kind: TowerKind): void =>
    drawCircle(picture, x, y, towerData[kind].range * TILE);

  /** Shows where the spell in the hand would land. */
  function drawAim(picture: Picture, { x, y }: Spot): void {
    const hero = state.heroes[ME];
    const spot = simulation.findSpellAim(ME, x / TILE, (y - ENEMY_CHEST) / TILE);
    if (!hero || !spot) return;
    const { radius } = spellOf(hero);
    const middle = spotOf(spot);
    drawCircle(picture, middle.x, middle.y + ENEMY_FEET, radius === undefined ? MARK_RADIUS : radius * TILE, spellColors[hero.heroClass]);
  }

  function drawSigns(picture: Picture): void {
    const sign = (x: number, icon: 'icon-light' | 'icon-mote' | 'icon-night', text: string, stir: number, color = ink.dark): number => {
      const width = lettering.measure(text) + 27;
      const y = edges.y + 6 + (stir > 0 ? Math.round(Math.sin(stir * 40)) : 0);
      const left = x < 0 ? edges.x + edges.width + x - width : edges.x + x;
      panels.frame(picture, 'panel-wood', { x: left, y, width, height: 20 });
      panels.put(picture, icon, left + 6, y + 4);
      lettering.write(picture, text, left + 20, y + 6, color);
      return x + width + 4;
    };
    const next = sign(6, 'icon-light', String(state.light), stirs.light, stirs.light > 0 ? ink.alarm : ink.dark);
    sign(next, 'icon-mote', String(state.motes), stirs.motes);
    sign(-6, 'icon-night', `Night ${state.night}: ${state.wave}/${state.waveCount}`, 0);
  }

  function drawCards(picture: Picture, target: Target | undefined): void {
    panels.frame(picture, 'panel-wood', cardPanel());
    kinds.forEach((kind, index) => {
      const box = cardBox(index);
      const { cost } = towerData[kind];
      const affordable = state.motes >= cost;
      const isHovered = target?.type === 'card' && target.kind === kind;
      panels.frame(picture, held === kind ? 'card-selected' : affordable ? 'card' : 'card-disabled', box);
      // Only the upper part of the tower fits, so it looks out of a window.
      const sprite = sprites[kind];
      const lift = isHovered || held === kind ? 1 : 0;
      const pixels = sprite.frames[held === kind ? Math.floor(time * 5) % sprite.frames.length : 0];
      const top = box.y + 4 - lift - (firstRows.get(kind) ?? 0);
      for (let row = firstRows.get(kind) ?? 0; pixels && row < box.y + box.height - 2 - top; row += 1) {
        for (let column = 0; column < sprite.width; column += 1) {
          const code = pixels[row * sprite.width + column] ?? EMPTY;
          const x = box.x + 17 - sprite.anchorX + column;
          if (code !== EMPTY && x > box.x + 1 && x < box.x + box.width - 2) picture.dot(x, top + row, glowing[code] ?? code);
        }
      }
      const price = String(cost);
      const width = lettering.measure(price) + 3;
      picture.box(box.x + box.width - 2 - width, box.y + box.height - 12, width, 10, ink.dark);
      const color = affordable ? glowCode('gold', 2) : glowCode('bone', 0);
      lettering.write(picture, price, box.x + box.width - width, box.y + box.height - 11, color);
      lettering.write(picture, String(index + 1), box.x + 3, box.y + 3, ink.soft);
    });
  }

  /** The spell fills up again from the bottom while it is not ready. */
  function drawSpell(picture: Picture, isHovered: boolean): void {
    const hero = state.heroes[ME];
    if (!hero) return;
    const box = spellBox();
    const isReady = hero.wait <= 0 && state.phase === 'wave';
    panels.frame(picture, isAiming ? 'card-selected' : 'card-disabled', box);
    const { reload } = spellOf(hero);
    const filled = Math.round((box.height - 4) * (1 - hero.wait / reload));
    if (isReady && !isAiming) panels.frame(picture, 'card', box);
    else if (!isAiming && filled > 0 && hero.wait > 0) {
      picture.box(box.x + 2, box.y + box.height - 2 - filled, box.width - 4, filled, glowCode('wood', 3));
    }
    const lift = isReady && (isHovered || isAiming) ? 1 : 0;
    const icon = spellIcons[hero.heroClass];
    const { width, height } = sprites[icon];
    panels.put(picture, icon, box.x + Math.round((box.width - width) / 2), box.y + Math.round((box.height - height) / 2) + 2 - lift);
    lettering.write(picture, 'Q', box.x + 3, box.y + 3, ink.soft);
    if (hero.wait > 0) {
      const seconds = String(Math.ceil(hero.wait));
      const wide = lettering.measure(seconds) + 3;
      picture.box(box.x + box.width - 2 - wide, box.y + box.height - 12, wide, 10, ink.dark);
      lettering.write(picture, seconds, box.x + box.width - wide, box.y + box.height - 11, glowCode('bone', 0));
    }
    // It shines for a moment as soon as it is ready again.
    if (stirs.spell <= 0) return;
    const reach = Math.round((0.5 - stirs.spell) * 12);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const [cornerX, cornerY] = [box.x + (x < 0 ? -reach : box.width - 1 + reach), box.y + (y < 0 ? -reach : box.height - 1 + reach)];
      picture.box(cornerX - 1, cornerY, 3, 1, spellColors[hero.heroClass]);
      picture.box(cornerX, cornerY - 1, 1, 3, spellColors[hero.heroClass]);
    }
  }

  function drawTitle(picture: Picture, target: Target | undefined): void {
    const { x, y } = centered(sprites.logo.width, 0, 58);
    panels.put(picture, 'logo', x, y + Math.round(Math.sin(time * 1.6) * 2));
    drawButton(picture, panels, lettering, beginBox(), texts.begin, target?.type === 'begin', true);
    const hint = centered(lettering.measure(texts.fullScreen), 0, 340);
    lettering.write(picture, texts.fullScreen, hint.x + 1, hint.y + 1, glowCode('line', 0));
    lettering.write(picture, texts.fullScreen, hint.x, hint.y, ink.light);
  }

  const endingTexts = (): { readonly title: string; readonly about: string } => {
    if (state.phase === 'lost') return texts.lost;
    return isFinished ? texts.finished : texts.won;
  };

  function drawEnding(picture: Picture, target: Target | undefined): void {
    const { title, about } = endingTexts();
    const box = endingBox();
    panels.frame(picture, 'panel-paper', box);
    const middle = box.x + box.width / 2;
    lettering.write(picture, title, Math.round(middle - lettering.measure(title, 'font-big') / 2), box.y + 12, ink.dark, 'font-big');
    lettering.wrap(about, box.width - 40).forEach((line, index) => {
      lettering.write(picture, line, Math.round(middle - lettering.measure(line) / 2), box.y + 38 + index * 12, ink.soft);
    });
    drawButton(picture, panels, lettering, againBox(), againText(), target?.type === 'again', true);
  }

  /** Tells new players what to do next. */
  function findHint(): string | undefined {
    if (state.phase === 'wave') return hasCast || isAiming || state.enemies.length < 3 ? undefined : texts.spellHint;
    if (held || state.phase !== 'building') return undefined;
    if (state.towers.length === 0 && state.wave === 1) return texts.pickHint;
    const pairs = findPairs();
    if (!hasMerged && pairs.length > 0) return texts.mergeHint;
    if (!hasGrown && pairs.some(({ kind }) => towerData[kind].parts.length > 2)) return texts.growHint;
    const canUpgrade = state.towers.some(({ id, parts }) => parts.some((_, part) => !simulation.findUpgradeProblem(id, part)));
    return !hasUpgraded && !selected && state.wave > 1 && canUpgrade ? texts.upgradeHint : undefined;
  }

  return {
    get isHolding() {
      return held !== undefined;
    },
    get status() {
      return status;
    },

    point(spot) {
      mouse = spot;
    },

    click(keep) {
      if (page === 'heroes') {
        if (heroPage.click(mouse)) begin();
        return;
      }
      if (page === 'learn') {
        if (learnPage.click(mouse)) showHeroes();
        return;
      }
      const target = findTarget();
      switch (target?.type) {
        case 'begin':
          return begin();
        case 'wave':
          return startWave();
        case 'again':
          return playAgain();
        case 'spell':
          return aim();
        case 'aim':
          return cast(target.spot);
        case 'card':
          return hold(target.kind);
        case 'merge': {
          const [first, second] = target.pair.towers;
          selected = undefined;
          return send({ type: 'merge-towers', towers: [first.id, second.id] });
        }
        case 'upgrade':
          return upgrade(target.tower, target.part);
        case 'window':
          return;
        case 'tower':
          selected = selected === target.tower.id ? undefined : target.tower.id;
          return;
        case 'square': {
          if (!held) return putAway();
          const problem = simulation.findPlacementProblem(held, target.square.id);
          if (problem) return say(problemTexts[problem]);
          send({ type: 'place-tower', tower: held, square: target.square.id });
          if (!keep || state.motes < 2 * towerData[held].cost) held = undefined;
          return;
        }
        default:
          putAway();
      }
    },

    cancel: putAway,

    press(key) {
      if (key === ' ' || key === 'Enter') {
        if (page === 'learn') learnPage.learn();
        if (page) begin();
        else if (isOver()) playAgain();
        else if (state.phase === 'building') startWave();
        return true;
      }
      if (page === 'heroes') return heroPage.press(key);
      if (page === 'learn') return learnPage.press(key);
      if (key === 'Escape') {
        putAway();
        return true;
      }
      if (page || isOver()) return false;
      if (key.toLowerCase() === 'q') {
        aim();
        return true;
      }
      if (key.toLowerCase() === 'u') {
        const target = findTarget();
        const tower = findSelected() ?? (target?.type === 'tower' ? target.tower : undefined);
        if (!tower) return false;
        const part = findNextPart(tower);
        if (part === undefined) say(texts.highest);
        else upgrade(tower, part);
        return true;
      }
      const kind = kinds[Number(key) - 1];
      if (!kind) return false;
      hold(kind);
      return true;
    },

    handle(event) {
      switch (event.type) {
        case 'light-hurt':
          stirs.light = 0.4;
          return;
        case 'tower-placed':
          status = `${towerTexts[event.tower.kind].name} placed`;
          return;
        case 'towers-merged':
          hasMerged = true;
          hasGrown ||= event.tower.parts.length > 2;
          status = `Merged into ${towerTexts[event.tower.kind].name}`;
          return;
        case 'part-upgraded': {
          const { element, level } = event.part;
          hasUpgraded = true;
          status = `${towerTexts[event.tower.kind].name}: ${partTexts[element].name} is level ${level}`;
          return;
        }
        case 'heroes-chosen': {
          const { name = '' } = nightTexts[state.night - 1] ?? {};
          status = `${nameHero(heroPage.choice)}. ${name}. ${texts.pickHint}`;
          return;
        }
        case 'spell-cast':
          hasCast = true;
          status = `${classTexts[event.spell.heroClass].spell} cast`;
          return;
        case 'wave-started':
          status = `Wave ${state.wave} of ${state.waveCount}`;
          return;
        case 'wave-survived':
          status = `Wave survived. ${state.motes} motes, ${state.light} light`;
          return;
        case 'won':
        case 'lost':
          putAway();
          if (event.type === 'won') {
            const { nightsWon } = progress.of(heroPage.choice);
            isFinished = state.night === state.nightCount && nightsWon < state.night;
            progress.win(heroPage.choice, state.night);
          }
          status = `${endingTexts().title}. ${endingTexts().about}`;
          return;
        default:
      }
    },

    update(seconds) {
      time += seconds;
      note.left = Math.max(0, note.left - seconds);
      stirs.light = Math.max(0, stirs.light - seconds);
      stirs.motes = state.motes > lastMotes ? 0.12 : Math.max(0, stirs.motes - seconds);
      lastMotes = state.motes;
      const wait = state.heroes[ME]?.wait ?? 0;
      stirs.spell = lastWait > 0 && wait <= 0 ? 0.5 : Math.max(0, stirs.spell - seconds);
      lastWait = wait;
      // A wave can end while the player is still aiming.
      if (state.phase !== 'wave') isAiming = false;
      heroPage.update(seconds);
      learnPage.update(seconds);
    },

    paintSquares(picture) {
      if (page) return;
      const target = findTarget();
      if (target?.type === 'aim') return drawAim(picture, target.spot);
      const shown = findSelected() ?? (target?.type === 'tower' ? target.tower : undefined);
      if (shown && target?.type !== 'merge') {
        const { x, y } = spotOf(shown);
        drawRange(picture, x, y + ENEMY_FEET, shown.kind);
      }
      if (target?.type === 'merge') {
        const [a, b] = target.pair.towers;
        const { x, y } = spotOf({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
        drawRange(picture, x, y + ENEMY_FEET, target.pair.kind);
      }
      if (!held) return;
      const pulse = Math.sin(time * 5) > 0;
      for (const square of squares) {
        if (towerOn(square)) continue;
        const [x, y] = [(square.x - 0.5) * TILE, (square.z - 0.5) * TILE];
        picture.box(x + 1, y + 1, 14, 13, lighter);
        if (!pulse) continue;
        for (const [dotX, dotY] of [[1, 1], [14, 1], [1, 13], [14, 13]] as const) {
          picture.dot(x + dotX, y + dotY, glowCode('gold', 3));
        }
      }
      if (target?.type !== 'square' || towerOn(target.square)) return;
      const { x, y } = spotOf(target.square);
      drawRange(picture, x, y + ENEMY_FEET, held);
      for (const [cornerX, cornerY] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        picture.box(cornerX < 0 ? x - 8 : x + 3, y + cornerY * 7 - 1, 5, 2, glowCode('bone', 2));
        picture.box(x + cornerX * 7 - 1, cornerY < 0 ? y - 8 : y + 3, 2, 5, glowCode('bone', 2));
      }
    },

    draw(screen) {
      edges = { x: screen.left, y: screen.top, width: screen.width, height: screen.height };
      const target = findTarget();
      if (page === 'title') return drawTitle(screen, target);
      if (page === 'heroes') return heroPage.draw(screen, mouse);
      if (page === 'learn') return learnPage.draw(screen, mouse);

      if (held && target?.type === 'square' && !towerOn(target.square)) {
        const { x, y } = places.footOn([target.square.id]);
        screen.stamp(sprites[held], time * 5, x, y - 1 - Math.round(Math.sin(time * 6) + 1), { recolor: glowing });
      }
      const pairs = isOver() ? [] : findPairs();
      pairs.forEach(({ x, y }, index) => panels.put(screen, 'icon-merge', x - 6, y - 6, time * 6 + index));

      drawSigns(screen);
      if (isOver()) return drawEnding(screen, target);
      drawCards(screen, target);
      drawSpell(screen, target?.type === 'spell');
      if (state.phase === 'building') {
        const box = waveBox();
        drawButton(screen, panels, lettering, box, waveText(), target?.type === 'wave');
        panels.put(screen, 'icon-key-space', box.x + box.width - 33, box.y + 5);
      }

      const panel = cardPanel();
      const own = findSelected();
      if (target?.type === 'card') {
        const box = cardBox(kinds.indexOf(target.kind));
        panels.about(screen, target.kind, box.x + box.width / 2, panel.y - 1, { size: 'card' });
      } else if (target?.type === 'spell') {
        const hero = state.heroes[ME];
        const box = spellBox();
        if (hero) panels.tell(screen, classTexts[hero.heroClass].spell, classTexts[hero.heroClass].about, box.x + box.width / 2, panel.y - 1);
      } else if (target?.type === 'merge') {
        const { kind, x, y } = target.pair;
        panels.about(screen, kind, x, y - 38, { price: simulation.mergeCostOf(kind) });
      } else if (own) {
        panels.upgrades(screen, layoutOf(own), own, tipOf(own).x, {
          hovered: target?.type === 'upgrade' ? target.part : undefined,
          next: findNextPart(own),
          motes: state.motes,
          costOf: (part) => simulation.upgradeCostOf(part),
        });
      } else if (target?.type === 'tower') {
        const { x, y } = tipOf(target.tower);
        panels.about(screen, target.tower.kind, x, y, { size: state.phase === 'wave' ? 'name' : 'tower' });
      } else if (note.left <= 0) {
        const hint = findHint();
        if (hint) panels.say(screen, hint, panel.x + panel.width / 2, panel.y - 1);
      }
      if (note.left > 0 && mouse) panels.say(screen, note.text, mouse.x, mouse.y - 6);
    },
  };
}
