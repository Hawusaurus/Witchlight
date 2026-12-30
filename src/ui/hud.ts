import {
  areNeighbours,
  type Command,
  findMerge,
  type GameEvent,
  gladeMap,
  listSquares,
  type Simulation,
  type Square,
  type Tower,
  type TowerKind,
  towerKinds,
  towers as towerData,
  upgradeCostOf,
} from '../sim';
import { EMPTY, glowCode, glowing, lighter } from '../render/palette';
import type { Picture } from '../render/picture';
import { ENEMY_FEET, type Spot, spotOf, TILE, type TowerPlaces } from '../render/places';
import type { Sprites } from '../render/sprites';
import { createLettering } from './lettering';
import { type Box, createPanels, ink, isInside, type UpgradeLayout } from './panels';
import { partTexts, problemTexts, texts, towerTexts } from './texts';

/** What the mouse can point at. */
type Target =
  | { readonly type: 'begin' | 'wave' | 'again' }
  | { readonly type: 'card'; readonly kind: TowerKind }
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
const NOTE_SECONDS = 1.4;
const kinds = towerKinds.filter((kind) => towerData[kind].parts.length === 1);
const squares = listSquares(gladeMap);
const neighbours = squares.flatMap((a) => squares.filter((b) => a.id < b.id && areNeighbours(a, b)).map((b) => [a, b] as const));

export function createHud(simulation: Simulation, sprites: Sprites, places: TowerPlaces): Hud {
  const { state } = simulation;
  const send = (command: Command): void => simulation.send(command);
  const lettering = createLettering(sprites);
  const panels = createPanels(sprites, lettering);

  /** Sprites have some room for movement above them, which the cards leave out. */
  const firstRows = new Map(
    kinds.map((kind) => [kind, Math.floor((sprites[kind].frames[0]?.findIndex((code) => code !== EMPTY) ?? 0) / sprites[kind].width)]),
  );

  let time = 0;
  let isTitle = true;
  let mouse: Spot | undefined;
  let held: TowerKind | undefined;
  /** The id of the tower whose window for upgrades is open. */
  let selected: number | undefined;
  /** A short message at the mouse. */
  let note = { text: '', left: 0 };
  /** Seconds that a sign goes on reacting to a change. */
  const stirs = { light: 0, motes: 0 };
  let lastMotes = state.motes;
  let hasMerged = false;
  let hasUpgraded = false;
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
    const open = parts.flatMap((part, index) => (upgradeCostOf(part) === undefined ? [] : [{ index, level: part.level }]));
    return open.sort((a, b) => a.level - b.level)[0]?.index;
  };

  /** All neighbours that can merge. Those the players cannot pay for are left out. */
  function findPairs(): readonly Pair[] {
    if (held || isTitle) return [];
    return neighbours.flatMap(([a, b]): readonly Pair[] => {
      const [first, second] = [towerOn(a), towerOn(b)];
      const kind = first && second && first !== second && findMerge(first.kind, second.kind);
      if (!kind || simulation.findMergeProblem(first.id, second.id)) return [];
      // The plus sits between two towers side by side, and outside of two that stand in a column.
      const outward = a.column === b.column ? (a.column === 0 ? -11 : 11) : 0;
      return [{ towers: [first, second], kind, x: ((a.x + b.x) / 2) * TILE + outward, y: ((a.z + b.z) / 2) * TILE + 3 }];
    });
  }

  const cardPanel = (): Box => {
    const width = kinds.length * (CARD.width + CARD.gap) - CARD.gap + 12;
    return { x: Math.round(edges.x + (edges.width - width) / 2), y: edges.y + edges.height - 43, width, height: 41 };
  };
  const cardBox = (index: number): Box => {
    const { x, y } = cardPanel();
    return { x: x + 6 + index * (CARD.width + CARD.gap), y: y + 4, width: CARD.width, height: CARD.height };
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
  const againBox = (): Box => centered(lettering.measure(texts.playAgain, 'font-big') + 26, 30, 130);

  function findTarget(): Target | undefined {
    if (!mouse) return undefined;
    const { x, y } = mouse;
    const isAt = (box: Box): boolean => isInside(box, x, y);
    if (isTitle) return isAt(beginBox()) ? { type: 'begin' } : undefined;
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
    if (state.phase === 'building' && isAt(waveBox())) return { type: 'wave' };
    const pair = findPairs().find((other) => Math.hypot(other.x - x, other.y - y) < 9);
    if (pair) return { type: 'merge', pair };
    const square = squares.find((spot) => Math.abs(spot.x * TILE - x) <= TILE / 2 && Math.abs(spot.z * TILE - y) <= TILE / 2);
    if (held) return square && { type: 'square', square };
    const tower = state.towers
      .toSorted((a, b) => b.z - a.z)
      .find((other) => {
        const foot = places.footOf(other);
        return Math.abs(foot.x - x) < 7 + other.squares.length * 5 && y < foot.y + 4 && y > foot.y - 26;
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
  }

  function upgrade(tower: Tower, part: number): void {
    const problem = simulation.findUpgradeProblem(tower.id, part);
    if (problem === 'motes' || problem === 'over') return say(problemTexts[problem]);
    if (!problem) send({ type: 'upgrade-part', tower: tower.id, part });
  }

  function putAway(): void {
    held = undefined;
    selected = undefined;
  }

  function begin(): void {
    isTitle = false;
    status = texts.pickHint;
  }

  function startWave(): void {
    held = undefined;
    send({ type: 'start-wave' });
  }

  /** A lighter circle with a dashed edge that slowly turns. */
  function drawRange(picture: Picture, x: number, y: number, kind: TowerKind): void {
    const radius = towerData[kind].range * TILE;
    const steps = Math.round(radius * 6.3);
    picture.ellipse(x, y, radius, radius, lighter);
    for (let step = 0; step < steps; step += 1) {
      if ((step + Math.floor(time * 10)) % 12 > 7) continue;
      const angle = (step / steps) * Math.PI * 2;
      picture.box(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 1, 2, glowCode('gold', 3));
    }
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
    sign(-6, 'icon-night', `${state.wave}/${state.waveCount}`, 0);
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

  function drawButton(picture: Picture, box: Box, text: string, isHovered: boolean, big = false): void {
    panels.frame(picture, isHovered ? 'button-hover' : 'button', box);
    lettering.write(picture, text, box.x + (big ? 13 : 10), box.y + (big ? 6 : 7), ink.dark, big ? 'font-big' : 'font');
  }

  function drawTitle(picture: Picture, target: Target | undefined): void {
    const { x, y } = centered(sprites.logo.width, 0, 58);
    panels.put(picture, 'logo', x, y + Math.round(Math.sin(time * 1.6) * 2));
    drawButton(picture, beginBox(), texts.begin, target?.type === 'begin', true);
    const hint = centered(lettering.measure(texts.fullScreen), 0, 340);
    lettering.write(picture, texts.fullScreen, hint.x + 1, hint.y + 1, glowCode('line', 0));
    lettering.write(picture, texts.fullScreen, hint.x, hint.y, ink.light);
  }

  function drawEnding(picture: Picture, target: Target | undefined): void {
    const { title, about } = state.phase === 'won' ? texts.won : texts.lost;
    const box = endingBox();
    panels.frame(picture, 'panel-paper', box);
    const middle = box.x + box.width / 2;
    lettering.write(picture, title, Math.round(middle - lettering.measure(title, 'font-big') / 2), box.y + 12, ink.dark, 'font-big');
    lettering.wrap(about, box.width - 40).forEach((line, index) => {
      lettering.write(picture, line, Math.round(middle - lettering.measure(line) / 2), box.y + 38 + index * 12, ink.soft);
    });
    drawButton(picture, againBox(), texts.playAgain, target?.type === 'again', true);
  }

  /** Tells new players what to do next. */
  function findHint(): string | undefined {
    if (held || state.phase !== 'building') return undefined;
    if (state.towers.length === 0 && state.wave === 1) return texts.pickHint;
    if (!hasMerged && findPairs().length > 0) return texts.mergeHint;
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
      const target = findTarget();
      switch (target?.type) {
        case 'begin':
          return begin();
        case 'wave':
          return startWave();
        case 'again':
          return send({ type: 'restart' });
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
        if (isTitle) begin();
        else if (isOver()) send({ type: 'restart' });
        else if (state.phase === 'building') startWave();
        return true;
      }
      if (key === 'Escape') {
        putAway();
        return true;
      }
      if (key.toLowerCase() === 'u' && !isTitle && !isOver()) {
        const target = findTarget();
        const tower = findSelected() ?? (target?.type === 'tower' ? target.tower : undefined);
        if (!tower) return false;
        const part = findNextPart(tower);
        if (part === undefined) say(texts.highest);
        else upgrade(tower, part);
        return true;
      }
      const kind = kinds[Number(key) - 1];
      if (!kind || isTitle || isOver()) return false;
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
          status = `Merged into ${towerTexts[event.tower.kind].name}`;
          return;
        case 'part-upgraded': {
          const { element, level } = event.part;
          hasUpgraded = true;
          status = `${towerTexts[event.tower.kind].name}: ${partTexts[element].name} is level ${level}`;
          return;
        }
        case 'wave-started':
          status = `Wave ${state.wave} of ${state.waveCount}`;
          return;
        case 'wave-survived':
          status = `Wave survived. ${state.motes} motes, ${state.light} light`;
          return;
        case 'won':
        case 'lost':
          putAway();
          status = `${texts[event.type].title}. ${texts[event.type].about}`;
          return;
        case 'restarted':
          status = texts.pickHint;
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
    },

    paintSquares(picture) {
      if (isTitle) return;
      const target = findTarget();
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
      if (isTitle) return drawTitle(screen, target);

      if (held && target?.type === 'square' && !towerOn(target.square)) {
        const { x, y } = places.footOn([target.square.id]);
        screen.stamp(sprites[held], time * 5, x, y - 1 - Math.round(Math.sin(time * 6) + 1), { recolor: glowing });
      }
      const pairs = isOver() ? [] : findPairs();
      pairs.forEach(({ x, y }, index) => panels.put(screen, 'icon-merge', x - 6, y - 6, time * 6 + index));

      drawSigns(screen);
      if (isOver()) return drawEnding(screen, target);
      drawCards(screen, target);
      if (state.phase === 'building') {
        const box = waveBox();
        drawButton(screen, box, waveText(), target?.type === 'wave');
        panels.put(screen, 'icon-key-space', box.x + box.width - 33, box.y + 5);
      }

      const panel = cardPanel();
      const own = findSelected();
      if (target?.type === 'card') {
        const box = cardBox(kinds.indexOf(target.kind));
        panels.about(screen, target.kind, box.x + box.width / 2, panel.y - 1, { size: 'card' });
      } else if (target?.type === 'merge') {
        const { kind, x, y } = target.pair;
        panels.about(screen, kind, x, y - 38, { price: towerData[kind].cost });
      } else if (own) {
        panels.upgrades(screen, layoutOf(own), own, tipOf(own).x, {
          hovered: target?.type === 'upgrade' ? target.part : undefined,
          next: findNextPart(own),
          motes: state.motes,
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
