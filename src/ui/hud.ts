import { type PlacementProblem, type SimulationState, type TowerKind, towers } from '../sim';
import './hud.css';

export interface HudActions {
  /** Picks a tower to place, or puts it away with undefined. */
  selectTower(kind: TowerKind | undefined): void;
  startWave(): void;
  restart(): void;
}

export interface Hud {
  /** Call once per frame. Changes the page only where something changed. */
  update(state: SimulationState, selected: TowerKind | undefined, problem: PlacementProblem | undefined): void;
}

const HELP = 'Click beside the path to place it. Right-click to cancel';

/** Once the game is over the ending says it all. */
const problemTexts: Readonly<Record<PlacementProblem, string>> = {
  path: 'Not on the path',
  forest: 'Too deep in the forest',
  altar: 'Too close to the Witchlight',
  tower: 'Too close to another tower',
  motes: 'Not enough motes',
  over: '',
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

function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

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

/** A drawing that only decorates. */
const drawing = (className: string, viewBox: string, ...children: SVGElement[]): SVGElement =>
  svg('svg', { viewBox, class: className, 'aria-hidden': 'true' }, ...children);

const shape = (d: string, fill: string, className = ''): SVGElement => svg('path', { d, fill, class: className });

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
// Drawing
// ---------------------------------------------------------------------------

/** A point on a stroke, and how wide the stroke is there. */
type Point = readonly [x: number, y: number, width: number];

const SMOOTHNESS = 9;

/** Outline of a brush stroke that swells and tapers along the way, like the letters of the title. */
function brush(...points: readonly Point[]): string {
  const at = (index: number): Point => points[Math.max(0, Math.min(points.length - 1, index))] ?? [0, 0, 0];
  const length = ([ax, ay]: Point, [bx, by]: Point): number => Math.hypot(bx - ax, by - ay) || 1;
  // The direction in a point leans towards the closer neighbour, so that tight curls stay clean.
  const slope = (index: number, axis: 0 | 1 | 2): number => {
    const [a, b, c] = [at(index - 1), at(index), at(index + 1)];
    const [before, after] = [length(a, b), length(b, c)];
    return (((b[axis] - a[axis]) / before) * after + ((c[axis] - b[axis]) / after) * before) / (before + after);
  };
  const line = Array.from({ length: (points.length - 1) * SMOOTHNESS + 1 }, (_, step): Point => {
    const index = Math.min(Math.floor(step / SMOOTHNESS), points.length - 2);
    const t = step / SMOOTHNESS - index;
    const [from, to] = [at(index), at(index + 1)];
    const span = length(from, to);
    const mix = (axis: 0 | 1 | 2): number =>
      from[axis] * (2 * t ** 3 - 3 * t ** 2 + 1) +
      to[axis] * (3 * t ** 2 - 2 * t ** 3) +
      (slope(index, axis) * (t ** 3 - 2 * t ** 2 + t) + slope(index + 1, axis) * (t ** 3 - t ** 2)) * span;
    return [mix(0), mix(1), Math.max(0, mix(2))];
  });
  const edge = (side: 1 | -1): string[] =>
    line.map(([x, y, width], index) => {
      const [a, b] = [line[Math.max(0, index - 1)], line[Math.min(line.length - 1, index + 1)]];
      if (!a || !b) return '';
      const reach = (width / 2 / length(a, b)) * side;
      return `${(x - (b[1] - a[1]) * reach).toFixed(2)} ${(y + (b[0] - a[0]) * reach).toFixed(2)}`;
    });
  return `M${[...edge(1), ...edge(-1).reverse()].join('L')}Z`;
}

/** A thorn that grows from a twig and bends a little. The angle is in degrees, 0 points right and 90 down. */
function thorn(x: number, y: number, angle: number, size: number): string {
  const [dx, dy] = [Math.cos((angle * Math.PI) / 180) * size, Math.sin((angle * Math.PI) / 180) * size];
  return brush(
    [x, y, size * 0.5], [x + dx * 0.5 - dy * 0.08, y + dy * 0.5 + dx * 0.08, size * 0.24], [x + dx, y + dy, 0],
  );
}

/** Twigs with a soft shadow below them and light on their upper edge. */
const createTwigs = (d: string, fill: string): SVGElement =>
  svg(
    'g',
    {},
    svg('path', { d, fill: '#01060a', opacity: 0.6, transform: 'translate(0.3 1)' }),
    svg('path', { d, fill: '#b4ffde', opacity: 0.8, transform: 'translate(-0.1 -0.45)' }),
    shape(d, fill),
  );

/** Dark glass between four twigs that cross at the corners. Ten units are one em. */
function createFrame(width: number, height: number): SVGElement {
  const top: Point[] = [
    [8.6, 10, 0],
    [5, 9.4, 0.8],
    [3.4, 6, 1.3],
    [6.4, 2.6, 1.7],
    [14, 1.6, 1.9],
    [width * 0.4, 0.4, 1.2],
    [width * 0.72, 1.7, 1.7],
    [width - 4, 0.6, 1.3],
    [width + 5, -3, 0],
  ];
  const side: Point[] = [
    [width - 0.4, -5.5, 0],
    [width + 0.5, 3, 1.4],
    [width - 0.9, height * 0.38, 1.7],
    [width + 0.4, height * 0.7, 1.2],
    [width - 0.6, height + 3.5, 0],
  ];
  const turned = (points: readonly Point[]): Point[] => points.map(([x, y, w]) => [width - x, height - y, w]);
  const twigs = [
    brush(...top),
    brush(...side),
    brush(...turned(top)),
    brush(...turned(side)),
    thorn(width * 0.3, 0.8, -62, 5),
    thorn(width * 0.8, 1.4, -118, 4.4),
    thorn(width * 0.7, height - 0.8, 118, 5),
    thorn(width * 0.2, height - 1.4, 62, 4.4),
    thorn(width - 0.6, height * 0.45, 28, 4.2),
    thorn(0.6, height * 0.55, 208, 4.2),
  ].join('');
  const corners = [
    [0.4, 2.6],
    [width * 0.4, 0.6],
    [width - 0.2, 1.4],
  ] as const;
  const glass = `M${[...corners, ...corners.map(([x, y]) => [width - x, height - y])].map(String).join('L')}Z`;
  return drawing(
    'hud-frame',
    `0 0 ${width} ${height}`,
    shape(glass, 'url(#hud-glass)'),
    shape(glass, 'url(#hud-sheen)'),
    createTwigs(twigs, 'url(#hud-twig)'),
    shape(twigs, 'url(#hud-twig-lit)', 'hud-frame-lit'),
  );
}

/** Two twigs that grow out of a small light, to go below a line of text. */
function createFlourish(): SVGElement {
  const twigs = [1, -1].flatMap((side) => {
    const x = (distance: number): number => 100 + distance * side;
    return [
      brush(
        [x(6), 5.4, 0], [x(18), 7.4, 1.7], [x(44), 5, 1.4], [x(72), 6.6, 1.1], [x(88), 4.4, 0.9], [x(94), 7, 0.8],
        [x(90), 9.8, 0.6], [x(86.6), 7.8, 0],
      ),
      thorn(x(33), 6, 90 - 28 * side, 4.4),
      thorn(x(58), 5.6, -90 + 30 * side, 4),
    ];
  });
  const light = 'M100 0.8C101 3.6 102.6 4.8 104 6.4C102.6 8.2 101 9.8 100 12.6C99 9.8 97.4 8.2 96 6.4C97.4 4.8 99 3.6 100 0.8Z';
  return drawing(
    'hud-flourish',
    '0 0 200 14',
    createTwigs(twigs.join(''), 'url(#hud-twig)'),
    shape(light, '#ffe7a6', 'hud-flourish-light'),
  );
}

/** What is left of the fire: burnt twigs, a last glow and smoke. */
const createAshes = (): SVGElement[] => [
  drawing(
    'hud-smoke',
    '0 0 80 100',
    shape(brush(
      [41, 80, 0], [45, 69, 1.4], [36, 56, 2.8], [44, 41, 3.6], [35, 26, 2.8], [42, 11, 1.8], [51, 6, 1],
      [55, 11, 0.6], [51, 14, 0],
    ), 'url(#hud-smoke)'),
    shape(brush(
      [38, 80, 0], [31, 71, 1], [33, 61, 1.7], [24, 50, 1.9], [28, 38, 1.2], [23, 29, 0.6], [18.6, 32, 0],
    ), 'url(#hud-smoke)'),
  ),
  drawing(
    'hud-ashes',
    '0 0 80 100',
    createTwigs(
      [
        brush([8, 97, 0], [24, 92.6, 5], [46, 87, 4.2], [68, 76, 0]),
        brush([73, 98, 0], [56, 92.6, 5.2], [36, 88, 4.4], [13, 75, 0]),
        brush([40, 99, 5], [42, 88, 4], [36, 70, 0]),
        thorn(24, 81, -80, 7),
        thorn(57, 81.6, -84, 7),
      ].join(''),
      '#38505d',
    ),
  ),
  drawing(
    'hud-embers',
    '0 0 80 100',
    svg('circle', { cx: 41, cy: 88, r: 15, fill: 'url(#hud-ember)' }),
    shape('M35 88.4C38 86.6 43 86.4 46.6 88C43.6 90.4 38 90.6 35 88.4Z', '#ff8a5a'),
  ),
];

/** The flame of the small app icon, build/icon.svg#small. */
const createFlame = (): SVGElement =>
  drawing(
    'hud-flame',
    '232 150 560 720',
    shape(
      'M512 856C364 856 278 762 284 646C288 548 360 500 356 402C354 366 344 346 316 322C402 326 446 384 448 470C492 396 452 316 494 238C526 180 594 160 664 196C612 204 594 240 608 296C626 366 690 420 700 506C716 484 722 458 716 430C756 494 752 580 742 654C728 772 646 856 512 856Z',
      'url(#hud-flame-outer)',
    ),
    shape(
      'M513 832C396 832 324 756 330 660C334 590 396 548 404 476C424 506 430 536 426 574C500 482 480 400 512 300C522 268 536 250 560 238C548 290 566 338 596 390C634 456 660 516 650 594C670 584 682 566 688 540C704 602 700 642 692 686C678 772 612 832 513 832Z',
      '#a6ffdb',
    ),
    shape(
      'M514 806C424 806 372 748 378 676C384 604 456 578 482 500C492 470 494 446 490 414C552 474 584 534 594 598C608 590 616 580 622 566C642 612 648 644 642 684C634 758 584 806 514 806Z',
      'url(#hud-flame-core)',
    ),
  );

/** A mote of light with the trail it leaves in the air. */
const createMote = (): SVGElement =>
  drawing(
    'hud-mote',
    '0 0 20 20',
    svg('circle', { cx: 10, cy: 10, r: 10, fill: 'url(#hud-mote-halo)' }),
    shape(brush(
      [12, 9, 3], [14.6, 12, 2.2], [12.4, 16, 1.6], [7.4, 16.4, 1.1], [4, 12.6, 0.7], [4.4, 8, 0],
    ), '#ffc860'),
    svg('circle', { cx: 11, cy: 8.8, r: 3.7, fill: '#fff4d0' }),
  );

/** The Lantern: a crooked post with a light on its hook. */
function createLantern(): SVGElement {
  const post = [
    brush(
      [25, 63, 10], [26, 55, 6.6], [21.5, 43, 5.6], [24.5, 30, 5], [23, 19, 4.8], [28, 9.6, 4.6], [39, 6, 4],
      [49, 9, 3], [52, 14.6, 1.8], [48.6, 17.6, 1], [46.4, 14.8, 0],
    ),
    brush([24, 25, 3.6], [18, 19, 2.4], [15.6, 12, 1.4], [18, 7.6, 0]),
    brush([26, 58, 5], [33, 61, 3], [40, 63.4, 0]),
    brush([24, 59, 5], [16, 61.6, 3], [10, 64, 0]),
    thorn(22, 45, 205, 6.4),
    thorn(38, 6, -70, 5.6),
    thorn(25.6, 34, -20, 5),
  ].join('');
  // The side that the lantern shines on.
  const shine = [
    brush([28.4, 55, 0], [27.6, 50, 1], [24, 43, 1.3], [26.6, 34, 1.1], [26.4, 28, 0]),
    brush([26, 24, 0], [25.2, 18, 1], [29.4, 11.6, 1.5], [36, 8.4, 1.2], [44, 8.6, 0]),
    brush([31, 60, 0], [34, 60.8, 0.7], [38, 62.4, 0]),
  ].join('');
  const fire = 'M50.6 34.4C52 38 55 40 54.6 43.6C54.2 46.4 52.6 47.6 50.4 47.6C48 47.6 46.4 46 46.4 43.6C46.4 40.6 49.6 38.6 50.6 34.4Z';
  const cap = 'M50.4 21.4C53 24 60.6 25.6 63.4 31.4C55 29.8 46 29.8 37.6 31.4C40.4 25.6 47.8 24 50.4 21.4Z';
  const glass = 'M40.6 31.4C46 30.4 55 30.4 60.4 31.4C61.6 37 60.6 43 58 48.4H43C40.4 43 39.4 37 40.6 31.4Z';
  const cage = [
    brush([41, 30.6, 1.6], [40.2, 38, 1.7], [43.2, 48.8, 1.6]),
    brush([60, 30.6, 1.6], [60.8, 38, 1.7], [57.8, 48.8, 1.6]),
    'M41.2 47.6H59.8L58 52.2C53 53.4 48 53.4 43 52.2Z',
    brush([50.5, 52, 2.6], [50.5, 55, 1.4], [51.4, 58, 0]),
  ].join('');
  return drawing(
    'hud-lantern',
    '0 0 76 66',
    svg('ellipse', { cx: 28, cy: 62.4, rx: 24, ry: 3.4, fill: '#02070a', opacity: 0.6 }),
    svg('circle', { cx: 50.5, cy: 40, r: 26, fill: 'url(#hud-lantern-halo)', class: 'hud-lantern-lit' }),
    shape(post, 'url(#hud-bark)'),
    shape(shine, '#a5f0c8', 'hud-lantern-lit'),
    svg('circle', { cx: 50.6, cy: 19.6, r: 1.9, fill: 'none', stroke: '#3c7d78', 'stroke-width': 1.1 }),
    shape(glass, '#0a2226'),
    shape(glass, 'url(#hud-lantern-glass)', 'hud-lantern-lit'),
    shape(fire, '#fffdf0', 'hud-lantern-lit'),
    shape(cage, 'url(#hud-iron)'),
    shape(cap, 'url(#hud-iron)'),
    shape(brush([39, 30.6, 0], [50.4, 29.4, 0.9], [62, 30.6, 0]), '#ffd27a', 'hud-lantern-lit'),
  );
}

/** Colours that several drawings share. */
function createColors(): SVGElement {
  type Stops = readonly (readonly [offset: number, color: string, opacity?: number])[];
  const stops = (list: Stops): SVGElement[] =>
    list.map(([offset, color, opacity = 1]) => svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
  const down = (id: string, ...list: Stops): SVGElement =>
    svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops(list));
  const right = (id: string, ...list: Stops): SVGElement => svg('linearGradient', { id }, ...stops(list));
  const round = (id: string, ...list: Stops): SVGElement => svg('radialGradient', { id }, ...stops(list));
  const sheen = stops([[0, '#4fd9ab', 0.16], [1, '#4fd9ab', 0]]);
  return svg(
    'svg',
    { class: 'hud-colors', 'aria-hidden': 'true' },
    down('hud-glass', [0, '#0a1d22', 0.86], [1, '#040b10', 0.92]),
    svg('radialGradient', { id: 'hud-sheen', cx: 0.5, cy: 0, r: 0.9 }, ...sheen),
    down('hud-twig', [0, '#4db898'], [1, '#1f6a68']),
    down('hud-twig-lit', [0, '#c4ffe2'], [1, '#59f2b4']),
    right('hud-shade', [0, '#040b10', 0.92], [0.6, '#040b10', 0.8], [1, '#040b10', 0]),
    right('hud-branch', [0, '#4db898'], [0.5, '#37998a'], [1, '#1f6a68']),
    round('hud-disc', [0, '#12433f'], [0.6, '#08201f'], [1, '#040d11']),
    right('hud-light', [0, '#c4ffe2'], [0.35, '#59f2b4'], [1, '#1fae9c']),
    right('hud-light-low', [0, '#ffd9a0'], [0.4, '#ff7a4a'], [1, '#ff4a2e']),
    down('hud-flame-outer', [0, '#7dffd2'], [0.5, '#35e6b4'], [1, '#12b5a0']),
    down('hud-flame-core', [0, '#ffffff'], [1, '#ffe7a6']),
    round('hud-mote-halo', [0, '#ffe7a6', 0.75], [0.45, '#ffc860', 0.28], [1, '#ffc860', 0]),
    round('hud-lantern-halo', [0, '#ffe7a6', 0.7], [0.35, '#8dffcf', 0.26], [1, '#59f2b4', 0]),
    round('hud-lantern-glass', [0, '#fff6d2'], [0.55, '#ffd27a'], [1, '#e08a3c']),
    down('hud-bark', [0, '#3a8580'], [0.5, '#2a626a'], [1, '#1c414f']),
    round('hud-ember', [0, '#ff4a2e', 0.8], [0.4, '#ff4a2e', 0.25], [1, '#ff4a2e', 0]),
    down('hud-iron', [0, '#4a9a8e'], [1, '#1e5054']),
    down('hud-smoke', [0, '#8fb0c0', 0], [0.4, '#8fb0c0', 0.5], [1, '#a9c4d0', 0.8]),
  );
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

  const ring = [
    brush(
      [14, 8.6, 0], [23, 4.6, 1.6], [36, 6.6, 2.2], [48, 15, 1.9], [53.4, 28, 2.4], [50.6, 42, 1.8], [42, 52, 1.4],
      [33, 56.6, 0],
    ),
    brush(
      [44, 55, 0], [32, 57.4, 1.7], [18, 53.4, 2.3], [7.6, 42, 1.9], [5, 28, 2.3], [9.6, 15.4, 1.7], [19, 7, 1.2],
      [27, 3, 0],
    ),
    thorn(49, 16, -30, 5),
    thorn(8, 43, 150, 5.4),
    thorn(9, 16, 215, 4.4),
    thorn(20, 54.4, 105, 4.6),
  ].join('');
  const branches = [
    brush(
      [30, 5.6, 0], [42, 6.8, 1.7], [60, 4.4, 1.6], [92, 6.4, 1.3], [126, 4.2, 1.2], [148, 6, 1.1], [160, 3.6, 1],
      [163.4, -2, 0.9], [159, -5.4, 0.7], [155, -2.6, 0.5], [157.4, 0, 0],
    ),
    brush([30, 57, 0], [42, 54.6, 1.8], [62, 56.6, 1.5], [88, 54.4, 1.2], [116, 56.2, 0.9], [134, 54, 0]),
    thorn(72, 4.9, -64, 5),
    thorn(118, 4.6, 66, 4),
    thorn(76, 55.4, 64, 4.4),
  ].join('');
  const back = drawing(
    'hud-vitals-back',
    '0 -4 166 68',
    shape('M30 5.6C70 4 120 5 160 4.6L140 55C100 56 60 55.6 30 57Z', 'url(#hud-shade)'),
    createTwigs(branches, 'url(#hud-branch)'),
  );
  const disc = svg('circle', { cx: 29.4, cy: 30.6, r: 24.6, fill: 'url(#hud-disc)' });
  const emblem = html(
    'div',
    'hud-emblem',
    drawing('', '0 0 59 61', disc),
    flash,
    drawing('hud-emblem-ring', '0 0 59 61', createTwigs(ring, 'url(#hud-twig)')),
    flame,
  );
  const element = html('section', 'hud-vitals', back, emblem, light, motes);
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

/** What the player sees of each tower. */
const towerLooks: Readonly<Record<TowerKind, { readonly name: string; readonly draw: () => SVGElement }>> = {
  lantern: { name: 'Lantern', draw: createLantern },
};
/** In the order of their keys, starting with 1. */
const towerKinds = Object.keys(towerLooks) as TowerKind[];

function createCard(kind: TowerKind, key: string, toggle: () => void) {
  const { name, draw } = towerLooks[kind];
  const { cost } = towers[kind];
  const price = html('span', 'hud-price', createMote(), String(cost));
  const element = button(
    'hud-card',
    toggle,
    html('span', 'hud-card-glow'),
    createFrame(80, 98),
    draw(),
    html('span', 'hud-card-name', name),
    price,
    createKey(key),
  );
  element.setAttribute('aria-keyshortcuts', key);
  const showSelected = watch<boolean>((selected) => element.setAttribute('aria-pressed', String(selected)));
  const showAffordable = watch<boolean>((affordable) => {
    element.classList.toggle('is-too-expensive', !affordable);
    element.setAttribute('aria-label', `${name}, ${cost} motes${affordable ? '' : ', not enough motes'}`);
  });
  return {
    element,
    update(state: SimulationState, selected: TowerKind | undefined): void {
      showSelected(selected === kind);
      showAffordable(state.motes >= cost);
    },
  };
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

/** Tells screen readers about the waves and the ending. */
function createNews(): Part {
  const element = html('p', 'hud-spoken');
  element.setAttribute('role', 'status');
  const show = watch<string>((text) => (element.textContent = text));
  return {
    element,
    update({ phase, wave, waveCount }) {
      if (phase === 'won' || phase === 'lost') show(`${endings[phase].title}. ${endings[phase].text}`);
      else show(phase === 'wave' ? `Wave ${wave} of ${waveCount} has begun` : `Wave ${wave} of ${waveCount} is next`);
    },
  };
}

/**
 * The in-game display. It only reads the state and passes on what the player
 * wants. Clicks go through to the game everywhere except on its buttons.
 */
export function createHud(actions: HudActions): Hud {
  let shown: { readonly state: SimulationState; readonly selected: TowerKind | undefined } | undefined;
  const playing = (): boolean => shown?.state.phase === 'building' || shown?.state.phase === 'wave';
  const toggle = (kind: TowerKind): void => actions.selectTower(shown?.selected === kind ? undefined : kind);

  const cards = towerKinds.map((kind, index) => createCard(kind, String(index + 1), () => toggle(kind)));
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
  const showHelp = watch<string | undefined>((text) => {
    help.classList.toggle('is-on', text !== undefined);
    if (text !== undefined) help.textContent = text;
  });
  const showProblem = watch<boolean>((isProblem) => help.classList.toggle('is-problem', isProblem));

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || !playing()) return;
    if (event.key === 'Escape') {
      if (shown?.selected) actions.selectTower(undefined);
      return;
    }
    if (event.code === 'Space') {
      // A focused button already reacts to the space bar by itself.
      if (event.target instanceof HTMLButtonElement || shown?.state.phase !== 'building') return;
      event.preventDefault();
      actions.startWave();
      return;
    }
    const kind = towerKinds.find((_, index) => event.key === String(index + 1) || event.code === `Digit${index + 1}`);
    if (kind) toggle(kind);
  });

  return {
    update(state, selected, problem) {
      shown = { state, selected };
      for (const part of parts) part.update(state);
      for (const card of cards) card.update(state, selected);
      const reason = problem && problemTexts[problem];
      showHelp(selected && (reason || HELP));
      if (selected) showProblem(Boolean(reason));
      showBoard(playing());
    },
  };
}
