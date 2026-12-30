import {
  type Binding,
  type BindingKind,
  type BindingProblem,
  bindings,
  findBinding,
  type PlacementProblem,
  type SimulationState,
  type TowerKind,
  towers,
} from '../sim';
import {
  createAshes,
  createBranches,
  createColors,
  createFlame,
  createFlourish,
  createFrame,
  createKnot,
  createLantern,
  createMote,
  createRing,
  createThorn,
  createWreath,
  drawing,
  shape,
  svg,
} from './drawings';
import type { Hand, Tool } from './hand';
import './hud.css';

export interface HudActions {
  /** Puts a tool into the player's hand, or takes it away with undefined. */
  hold(tool: Tool | undefined): void;
  startWave(): void;
  restart(): void;
  /** Why these towers cannot be bound, or undefined if they can. */
  findBindingProblem(from: number, to: number): BindingProblem | undefined;
}

type HandView = Pick<Hand, 'tool' | 'problem'>;

export interface Hud {
  /** Call once per frame. Changes the page only where something changed. */
  update(state: SimulationState, hand: HandView): void;
}

/** Why the tool in hand does not work where the mouse is. Once the game is over the ending says it all. */
const problemTexts = {
  tower: {
    path: 'Not on the path',
    forest: 'Too deep in the forest',
    altar: 'Too close to the Witchlight',
    tower: 'Too close to another tower',
    motes: 'Not enough motes',
    over: '',
  },
  thread: {
    kind: 'These two do not go together',
    bound: 'This tower is already bound',
    far: 'Too far apart',
    path: 'The thread has to cross the path',
    altar: 'Too close to the Witchlight',
    tower: 'Another tower is in the way',
    motes: 'Not enough motes',
    over: '',
  },
} as const satisfies { tower: Record<PlacementProblem, string>; thread: Record<BindingProblem, string> };

/** What screen readers hear when two towers have been bound. */
const bindingNews: Readonly<Record<BindingKind, string>> = {
  brambles: 'Burning brambles grow between the two towers',
};

const endings = {
  won: { title: 'The night is over', text: 'Dawn finds the glade, and the Witchlight still burns.' },
  lost: { title: 'The Witchlight has gone out', text: 'The glade lies cold, and the dark has come to stay.' },
} as const;

type Outcome = keyof typeof endings;

/** Below this share of its strength the Witchlight is in danger. */
const LOW_LIGHT = 0.3;
/** Motes count up at least this fast, per second, and never take much longer than half a second. */
const COUNT_SPEED = 30;
const COUNT_RATE = 4;
/** Milliseconds until the ending has come up and its button can be used. */
const ENDING_TIME = 2600;

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------------------
// Building the page
// ---------------------------------------------------------------------------

function html<K extends keyof HTMLElementTagNameMap>(
  name: K,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(name);
  element.className = className;
  element.append(...children);
  return element;
}

/** Text for screen readers only. */
const spoken = (text: string): HTMLElement => html('span', 'hud-spoken', text);

/** A real button. The mouse does not focus it, so that the space bar keeps starting the wave. */
function button(className: string, press: () => void, ...children: Node[]): HTMLButtonElement {
  const element = html('button', className, ...children);
  element.type = 'button';
  element.addEventListener('mousedown', (event) => event.preventDefault());
  element.addEventListener('click', press);
  return element;
}

/** The key that does the same. Screen readers get it from aria-keyshortcuts. */
function createKey(name: string): HTMLElement {
  const key = html('kbd', 'hud-key', name);
  key.setAttribute('aria-hidden', 'true');
  return key;
}

/** Passes a value on only when it is a new one, so that a frame without news costs nothing. */
function watch<T>(change: (value: T, before: T | undefined) => void): (value: T) => void {
  let known: { readonly value: T } | undefined;
  return (value) => {
    if (known && known.value === value) return;
    const before = known?.value;
    known = { value };
    change(value, before);
  };
}

// ---------------------------------------------------------------------------
// Parts of the display
// ---------------------------------------------------------------------------

interface Part {
  readonly element: HTMLElement;
  update(state: SimulationState): void;
}

/** The bar has the shape of a thorn. */
const THORN_BAR = 'M1 3.4C14 0.6 44 0.4 66 2.2C80 3.2 90 3.4 99 2.4C90 6.6 78 8.6 62 9.6C40 11 14 11.4 1.6 9C0.2 7.4 0 5 1 3.4Z';

/** What is left of the Witchlight, and the motes. */
function createVitals(): Part {
  const strength = html('span', 'hud-strength');
  const flame = html('div', 'hud-flame-size', createFlame());
  const flash = html('div', 'hud-emblem-flash');
  const fill = svg('rect', { width: 100, height: 12, class: 'hud-bar-fill' });
  const loss = svg('rect', { width: 100, height: 12, class: 'hud-bar-loss' });
  const bar = html(
    'div',
    'hud-bar',
    drawing(
      '',
      '0 0 100 12',
      svg('clipPath', { id: 'hud-bar-shape' }, svg('path', { d: THORN_BAR })),
      shape(THORN_BAR, '#0c2a2b'),
      svg('g', { 'clip-path': 'url(#hud-bar-shape)' }, loss, fill),
      svg('path', { d: THORN_BAR, fill: 'none', stroke: '#2f8a7e', 'stroke-width': 0.7 }),
    ),
  );
  const light = html('div', 'hud-light', strength, bar);
  light.setAttribute('role', 'meter');
  light.setAttribute('aria-label', 'Strength of the Witchlight');
  light.setAttribute('aria-valuemin', '0');

  const count = html('span', 'hud-count');
  const mote = html('div', 'hud-mote-box', createMote());
  const motes = html('div', 'hud-motes', mote, spoken('Motes of light: '), count);

  const disc = svg('circle', { cx: 29.4, cy: 30.6, r: 24.6, fill: 'url(#hud-disc)' });
  const emblem = html(
    'div',
    'hud-emblem',
    drawing('', '0 0 59 61', disc),
    flash,
    createRing(),
    flame,
  );
  const element = html('section', 'hud-vitals', createBranches(), emblem, light, motes);
  element.setAttribute('aria-label', 'Witchlight');

  let running: Animation[] = [];
  const flinch = (): void => {
    for (const animation of running) animation.cancel();
    running = [flash.animate({ opacity: [1, 0] }, { duration: 700, easing: 'ease-out' })];
    if (calm.matches) return;
    const shake = [
      'none',
      'translate(-0.32em, 0.1em) rotate(-7deg) scale(0.86)',
      'translate(0.24em, 0) rotate(5deg) scale(1.06)',
      'translate(-0.1em, 0) rotate(-2deg)',
      'none',
    ];
    running.push(
      emblem.animate({ transform: shake }, { duration: 460, easing: 'ease-out' }),
      strength.animate({ transform: ['scale(1.28)', 'none'] }, { duration: 420, easing: 'ease-out' }),
    );
  };

  const showLight = watch<number>((value, before) => {
    strength.textContent = String(value);
    light.setAttribute('aria-valuenow', String(value));
    if (before !== undefined && value < before) flinch();
  });
  const showShare = watch<number>((share) => {
    fill.style.transform = loss.style.transform = `scaleX(${share})`;
    flame.style.transform = `scale(${share > 0 ? 0.55 + share * 0.45 : 0})`;
    element.classList.toggle('is-low', share <= LOW_LIGHT);
  });
  const showFull = watch<number>((full) => light.setAttribute('aria-valuemax', String(full)));
  const showMotes = watch<number>((value) => (count.textContent = String(value)));

  let counted: number | undefined;
  let previous = 0;
  const countMotes = (target: number): number => {
    const now = performance.now();
    const seconds = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (counted === undefined || calm.matches || target <= counted) return (counted = target);
    counted = Math.min(target, counted + Math.max(COUNT_SPEED, (target - counted) * COUNT_RATE) * seconds);
    return Math.floor(counted);
  };
  const greetMotes = watch<number>((value, before) => {
    if (before === undefined || value < before || calm.matches) return;
    mote.animate({ transform: ['scale(1.5)', 'none'] }, { duration: 420, easing: 'ease-out' });
  });

  return {
    element,
    update(state) {
      showFull(state.fullLight);
      showLight(state.light);
      showShare(state.light / state.fullLight);
      greetMotes(state.motes);
      showMotes(countMotes(state.motes));
    },
  };
}

function createWave(): Part {
  const number = html('span', 'hud-wave-number');
  const element = html('div', 'hud-wave', number, createFlourish());
  const show = watch<string>((text) => (number.textContent = text));
  return { element, update: (state) => show(`Wave ${state.wave} of ${state.waveCount}`) };
}

/** What the player sees of each tower, in the order of their keys. */
const towerLooks: Readonly<Record<TowerKind, { readonly name: string; readonly draw: () => Element[] }>> = {
  lantern: { name: 'Lantern', draw: () => [createFrame(80, 98), createLantern()] },
  thorn: { name: 'Thorn', draw: () => [createFrame(80, 98), createThorn()] },
};
const towerKinds = Object.keys(towerLooks) as TowerKind[];

/** The binding that players start with. */
const firstBinding = Object.values(bindings).reduce((best, other) => (other.cost < best.cost ? other : best));
const [firstName, secondName] = firstBinding.towers.map((kind) => towerLooks[kind].name);

/** A tool that a player can pick up. */
interface CardLook {
  readonly tool: Tool;
  readonly name: string;
  readonly cost: number;
  /** Keys that do the same. */
  readonly keys: readonly string[];
  readonly draw: () => Element[];
}

const bindLook: CardLook = {
  tool: { type: 'thread' },
  name: 'Bind',
  cost: firstBinding.cost,
  keys: [String(towerKinds.length + 1), 'B'],
  draw: () => [createWreath(), createKnot(), html('span', 'hud-spark')],
};
const cardLooks: readonly CardLook[] = [
  ...towerKinds.map(
    (kind, index): CardLook => ({
      ...towerLooks[kind],
      tool: { type: 'tower', kind },
      cost: towers[kind].cost,
      keys: [String(index + 1)],
    }),
  ),
  bindLook,
];

const INVITATION = `Click a ${firstName}, then a ${secondName} across the path, to bind them`;

/** Whether two towers stand that could be bound, if there are enough motes. */
function hasPair({ towers: standing }: SimulationState, { findBindingProblem }: HudActions): boolean {
  return standing.some((tower, index) =>
    standing.slice(index + 1).some((other) => {
      const problem = findBindingProblem(tower.id, other.id);
      return !problem || problem === 'motes';
    }),
  );
}

/** Why a card is of no use right now, wherever the mouse is. */
const obstacleTexts = { pair: 'needs two unbound towers that go together', motes: 'not enough motes' } as const;

type Obstacle = keyof typeof obstacleTexts;

function findObstacle(state: SimulationState, { tool, cost }: CardLook, paired: boolean): Obstacle | undefined {
  if (tool.type === 'thread' && !paired) return 'pair';
  return state.motes < cost ? 'motes' : undefined;
}

const isSame = (a: Tool | undefined, b: Tool): boolean =>
  a?.type === 'tower' && b.type === 'tower' ? a.kind === b.kind : a?.type === b.type;

function createCard(look: CardLook, toggle: () => void) {
  const { tool, name, cost, keys, draw } = look;
  const element = button(
    `hud-card is-${tool.type}`,
    toggle,
    html('span', 'hud-card-glow'),
    ...draw(),
    html('span', 'hud-card-name', name),
    html('span', 'hud-price', createMote(), String(cost)),
    ...keys.slice(0, 1).map(createKey),
  );
  element.setAttribute('aria-keyshortcuts', keys.join(' '));
  const showHeld = watch<boolean>((held) => element.setAttribute('aria-pressed', String(held)));
  const showAffordable = watch<boolean>((affordable) => element.classList.toggle('is-too-expensive', !affordable));
  const showObstacle = watch<Obstacle | undefined>((obstacle) => {
    element.classList.toggle('is-muted', obstacle !== undefined);
    element.setAttribute('aria-label', `${name}, ${cost} motes${obstacle ? `, ${obstacleTexts[obstacle]}` : ''}`);
  });
  return {
    element,
    update(state: SimulationState, held: Tool | undefined, paired: boolean): void {
      showHeld(isSame(held, tool));
      showAffordable(state.motes >= cost);
      showObstacle(findObstacle(state, look, paired));
    },
  };
}

/** Why the tool in hand does not work, or an empty text. */
function findProblem(state: SimulationState, { tool, problem }: HandView, paired: boolean): string {
  if (!tool) return '';
  const texts: Readonly<Partial<Record<PlacementProblem | BindingProblem, string>>> = problemTexts[tool.type];
  const isPoor = tool.type === 'thread' && findObstacle(state, bindLook, paired) === 'motes';
  const reason = problem ?? (isPoor ? 'motes' : undefined);
  return (reason && texts[reason]) ?? '';
}

/** What to do with the tool in hand. */
function findHelp(tool: Tool, paired: boolean): string {
  if (tool.type === 'tower') return 'Click beside the path to place it. Right-click to cancel';
  if (!paired) return `First place a ${firstName} and a ${secondName}, one on each side of the path`;
  const { from } = tool;
  if (!from) return 'Click the first tower you want to bind. Right-click to cancel';
  const partners = towerKinds.filter((kind) => findBinding(from.kind, kind)).map((kind) => towerLooks[kind].name);
  return `Now click a ${partners.join(' or a ')} across the path`;
}

/** A framed button with a line of text, and the key that does the same. */
function createTextButton(className: string, press: () => void) {
  const label = html('span', 'hud-button-label');
  const element = button(`hud-button ${className}`, press, html('span', 'hud-button-glow'), label);
  let frame: SVGElement | undefined;
  return {
    element,
    /** The width is in em, because the frame is drawn for it. */
    write(text: string, width: number, key?: string): void {
      label.textContent = text;
      if (key) label.append(createKey(key));
      element.style.width = `${width}em`;
      frame?.remove();
      frame = createFrame(width * 10, 36);
      label.before(frame);
    },
  };
}

function createStart(startWave: () => void): Part {
  const { element, write } = createTextButton('hud-start', startWave);
  element.setAttribute('aria-keyshortcuts', 'Space');
  const showLabel = watch<boolean>((first) =>
    first ? write('Let the night begin', 17.4, 'Space') : write('Next wave', 12.4, 'Space'),
  );
  const showButton = watch<boolean>((building) => element.classList.toggle('is-away', !building));
  return {
    element,
    update({ phase, wave }) {
      const building = phase === 'building';
      showButton(building);
      // The label stays as it is while the button fades out.
      if (building) showLabel(wave === 1);
    },
  };
}

/** The quiet moment after the last wave, or after the light is gone. */
function createEnding(restart: () => void): Part {
  const title = html('h2', 'hud-ending-title');
  const text = html('p', 'hud-ending-text');
  const again = createTextButton('hud-again', restart);
  again.write('Play again', 11.4);
  const element = html(
    'div',
    'hud-ending',
    html('div', 'hud-ending-light'),
    html('div', 'hud-ending-emblem', html('div', 'hud-ending-halo'), createFlame(), ...createAshes()),
    title,
    createFlourish(),
    text,
    again.element,
  );
  element.setAttribute('role', 'dialog');
  title.id = 'hud-ending-title';
  text.id = 'hud-ending-text';
  element.setAttribute('aria-labelledby', title.id);
  element.setAttribute('aria-describedby', text.id);

  // The ring around the button is for those who play with the keyboard.
  let lastInput: string | undefined;
  for (const type of ['keydown', 'pointerdown'] as const) {
    window.addEventListener(type, () => (lastInput = type), { capture: true });
  }

  let waiting: ReturnType<typeof setTimeout> | undefined;
  const show = watch<Outcome | undefined>((outcome) => {
    clearTimeout(waiting);
    element.classList.toggle('is-on', outcome !== undefined);
    element.inert = outcome === undefined;
    // The old words stay while the ending fades out.
    if (!outcome) return;
    element.dataset.outcome = outcome;
    title.textContent = endings[outcome].title;
    text.textContent = endings[outcome].text;
    waiting = setTimeout(
      () => again.element.focus({ preventScroll: true, focusVisible: lastInput === 'keydown' }),
      ENDING_TIME,
    );
  });
  return { element, update: ({ phase }) => show(phase === 'won' || phase === 'lost' ? phase : undefined) };
}

/** Tells screen readers about the waves, the bindings and the ending. */
function createNews(): Part {
  const element = html('p', 'hud-spoken');
  element.setAttribute('role', 'status');
  const show = watch<string>((text) => (element.textContent = text));
  const showBinding = watch<Binding | undefined>((binding) => {
    if (binding) element.textContent = bindingNews[binding.kind];
  });
  return {
    element,
    update({ phase, wave, waveCount, bindings: bound }) {
      if (phase === 'won' || phase === 'lost') show(`${endings[phase].title}. ${endings[phase].text}`);
      else show(phase === 'wave' ? `Wave ${wave} of ${waveCount} has begun` : `Wave ${wave} of ${waveCount} is next`);
      showBinding(bound.at(-1));
    },
  };
}

/**
 * The in-game display. It only reads the state and passes on what the player
 * wants. Clicks go through to the game everywhere except on its buttons.
 */
export function createHud(actions: HudActions): Hud {
  let shown: { readonly state: SimulationState; readonly tool: Tool | undefined } | undefined;
  /** Whether two towers could be bound. Looked up again only when towers or bindings came or went. */
  let paired = false;
  const findPair = watch<string>(() => (paired = shown !== undefined && hasPair(shown.state, actions)));
  /** Whether the player has ever bound two towers. */
  let learned = false;
  const playing = (): boolean => shown?.state.phase === 'building' || shown?.state.phase === 'wave';
  const toggle = ({ tool }: CardLook): void => actions.hold(isSame(shown?.tool, tool) ? undefined : tool);

  const cards = cardLooks.map((look) => createCard(look, () => toggle(look)));
  const help = html('p', 'hud-help');
  const build = html('div', 'hud-build', help, html('div', 'hud-cards', ...cards.map(({ element }) => element)));
  const vitals = createVitals();
  const wave = createWave();
  const start = createStart(() => actions.startWave());
  const board = html('div', 'hud-board', vitals.element, wave.element, build, start.element);
  const ending = createEnding(() => actions.restart());
  const news = createNews();
  const parts = [vitals, wave, start, ending, news];
  document.body.append(html('div', 'hud', createColors(), board, ending.element, news.element));

  const showBoard = watch<boolean>((on) => {
    board.classList.toggle('is-away', !on);
    board.inert = !on;
  });
  const showHelp = watch<string>((text) => {
    help.classList.toggle('is-on', text !== '');
    // The old words stay while the line fades out.
    if (text) help.textContent = text;
  });
  const showProblem = watch<boolean>((isProblem) => help.classList.toggle('is-problem', isProblem));
  const showInvitation = watch<boolean>((inviting) => build.classList.toggle('is-inviting', inviting));

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || !playing()) return;
    if (event.key === 'Escape') {
      if (shown?.tool) actions.hold(undefined);
      return;
    }
    if (event.code === 'Space') {
      // A focused button already reacts to the space bar by itself.
      if (event.target instanceof HTMLButtonElement || shown?.state.phase !== 'building') return;
      event.preventDefault();
      actions.startWave();
      return;
    }
    const names = [event.key.toUpperCase(), event.code.replace(/^(Digit|Key)/, '')];
    const look = cardLooks.find(({ keys }) => keys.some((key) => names.includes(key)));
    if (look) toggle(look);
  });

  return {
    update(state, hand) {
      const { tool } = hand;
      shown = { state, tool };
      learned ||= state.bindings.length > 0;
      for (const part of parts) part.update(state);
      findPair(`${state.towers.at(-1)?.id} ${state.bindings.length}`);
      for (const card of cards) card.update(state, tool, paired);
      const inviting = !learned && !tool && !findObstacle(state, bindLook, paired);
      const problem = findProblem(state, hand, paired);
      const text = problem || (tool ? findHelp(tool, paired) : inviting ? INVITATION : '');
      showInvitation(inviting);
      showHelp(text);
      if (text) showProblem(problem !== '');
      showBoard(playing());
    },
  };
}
