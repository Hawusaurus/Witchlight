export function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
  ...children: SVGElement[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

/** A drawing that only decorates. */
export const drawing = (className: string, viewBox: string, ...children: SVGElement[]): SVGElement =>
  svg('svg', { viewBox, class: className, 'aria-hidden': 'true' }, ...children);

export const shape = (d: string, fill: string, className = ''): SVGElement =>
  svg('path', { d, fill, class: className });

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
const createTwigs = (d: string, fill: string, edge = '#b4ffde'): SVGElement =>
  svg(
    'g',
    {},
    svg('path', { d, fill: '#01060a', opacity: 0.6, transform: 'translate(0.3 1)' }),
    svg('path', { d, fill: edge, opacity: 0.8, transform: 'translate(-0.1 -0.45)' }),
    shape(d, fill),
  );

/** Dark glass between four twigs that cross at the corners. Ten units are one em. */
export function createFrame(width: number, height: number): SVGElement {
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

/** The twigs around the emblem. */
export function createRing(): SVGElement {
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
  return drawing('hud-emblem-ring', '0 0 59 61', createTwigs(ring, 'url(#hud-twig)'));
}

/** The twigs above and below the light and the motes. */
export function createBranches(): SVGElement {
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
  return drawing(
    'hud-vitals-back',
    '0 -4 166 68',
    shape('M30 5.6C70 4 120 5 160 4.6L140 55C100 56 60 55.6 30 57Z', 'url(#hud-shade)'),
    createTwigs(branches, 'url(#hud-branch)'),
  );
}

/** Two twigs that grow out of a small light, to go below a line of text. */
export function createFlourish(): SVGElement {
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
export const createAshes = (): SVGElement[] => [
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
export const createFlame = (): SVGElement =>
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
export const createMote = (): SVGElement =>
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
export function createLantern(): SVGElement {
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
    'hud-drawing',
    '0 0 76 66',
    svg('ellipse', { cx: 28, cy: 62.4, rx: 24, ry: 3.4, fill: '#02070a', opacity: 0.6 }),
    svg('circle', { cx: 50.5, cy: 40, r: 26, fill: 'url(#hud-lantern-halo)', class: 'hud-lit' }),
    shape(post, 'url(#hud-bark)'),
    shape(shine, '#a5f0c8', 'hud-lit'),
    svg('circle', { cx: 50.6, cy: 19.6, r: 1.9, fill: 'none', stroke: '#3c7d78', 'stroke-width': 1.1 }),
    shape(glass, '#0a2226'),
    shape(glass, 'url(#hud-lantern-glass)', 'hud-lit'),
    shape(fire, '#fffdf0', 'hud-lit'),
    shape(cage, 'url(#hud-iron)'),
    shape(cap, 'url(#hud-iron)'),
    shape(brush([39, 30.6, 0], [50.4, 29.4, 0.9], [62, 30.6, 0]), '#ffd27a', 'hud-lit'),
  );
}

/** A half-open wild rose that glows from inside. It is 28 units wide around its middle. */
function createRose(x: number, y: number, size: number): SVGElement {
  const outer = [
    'M-1 9C-8 8.4 -13 3 -14.4 -5.4C-15 -8 -12.6 -8.4 -10.8 -8.2C-9.6 -8.2 -9 -9.6 -7.6 -9.2C-5 -5 -3.6 2 -1 9Z',
    'M1 9C8 8.4 13.4 2.6 14.2 -6C14.4 -8.6 12.4 -8.8 10.8 -8.6C9.4 -8.4 8.8 -10 7.4 -9.6C5 -5 3.6 2 1 9Z',
  ];
  const back = 'M-9.4 0C-10.6 -5 -8.4 -9.6 -4.6 -11.6C-3 -12.4 -1.6 -11 -0.2 -11.4C1.4 -12.6 3.4 -12.8 4.8 -11.6C8.6 -9.4 10.4 -5 9.2 0C5 5 -5 5 -9.4 0Z';
  const inner = [
    'M-9.4 -3.4C-8.8 -5.6 -7.2 -5.2 -6.2 -5.6C-4.6 -6.2 -3.6 -5.2 -3 -4.2C-1 -2 1.4 1.4 1.4 6C-4.4 7.6 -9.6 3.4 -9.4 -3.4Z',
    'M9.4 -3.8C8.6 -5.8 7 -5.4 6 -5.6C4.6 -5.8 3.8 -4.8 3.2 -3.8C0.6 -1.4 -1.4 2 -1.2 6.4C4.6 7.8 9.8 3 9.4 -3.8Z',
  ];
  const front = [
    'M-13.6 -2.6C-12.6 -4 -11 -2.8 -9.8 -2.4C-6 -1.2 -1.8 2 0.8 6.4C1.8 9 1 11.2 0 12.4C-7.4 12.2 -13.4 6 -13.6 -2.6Z',
    'M13.8 -2.2C12.6 -3.8 11 -2.4 9.8 -2C6 -0.8 1.8 2.4 -0.8 7C-1.4 9.2 -0.8 11.2 0 12.4C7.6 12 13.6 6 13.8 -2.2Z',
  ];
  const petals = (list: readonly string[], fill: string): SVGElement[] =>
    list.map((d) => svg('path', { d, fill, stroke: '#f6eaff', 'stroke-width': 0.5, 'stroke-opacity': 0.8 }));
  return svg(
    'g',
    { transform: `translate(${x} ${y}) scale(${size})`, class: 'hud-rose' },
    shape('M-9 7C-5 11 5 11 9 7C7 12.6 2 13 0.4 17.4C-1.6 13 -7 12.6 -9 7Z', '#2f7a5c'),
    ...petals(outer, 'url(#hud-petal)'),
    ...petals([back], 'url(#hud-petal-inside)'),
    svg('circle', { cy: -4, r: 6.6, fill: 'url(#hud-rose-core)' }),
    ...petals(inner, 'url(#hud-petal-inside)'),
    ...petals(front, 'url(#hud-petal)'),
  );
}

/** The Thorn: canes that bend around a rose like a claw, in a ring of rune stones. */
export function createThorn(): SVGElement {
  const back = [
    brush([35, 46, 4.6], [29.6, 34, 4], [27, 21, 3.4], [28.6, 9.6, 2.6], [33.4, 6.4, 1.6], [37, 11.6, 0]),
    brush([41, 46, 4.6], [47.4, 36, 3.8], [49.6, 24, 3.2], [47, 13.4, 2.2], [42.6, 12.4, 1.2], [40.6, 17.4, 0]),
    thorn(27, 23, 196, 7.6),
    thorn(29, 9, -118, 7.4),
    thorn(49.6, 25, -14, 7.4),
    thorn(46.4, 12.6, -50, 7),
  ].join('');
  const canes = [
    brush(
      [30, 55, 4], [39, 50.4, 5.4], [52, 47.6, 5.8], [64, 40, 5.4], [68, 29.6, 4.6], [62.8, 21, 3.6], [56, 20.6, 2],
      [53.4, 26.4, 0],
    ),
    brush(
      [46, 55, 4], [37, 50, 5.4], [24, 46.6, 5.8], [12, 38, 5.4], [8.2, 26.6, 4.6], [13.6, 16.8, 3.6], [21, 17, 2],
      [23.2, 23, 0],
    ),
  ];
  const spikes = [
    thorn(17, 43, 142, 9.4),
    thorn(9.4, 33, 176, 9.4),
    thorn(8.6, 23.4, 208, 8.6),
    thorn(14.6, 17, 252, 8),
    thorn(59, 44.6, 38, 9.4),
    thorn(66.6, 36, 4, 9.4),
    thorn(67.4, 27, -28, 8.6),
    thorn(61.6, 20.6, -72, 7),
  ].join('');
  // Lines in the bark that wind around the canes.
  const bark = [
    brush([30, 50.6, 0], [23.6, 46, 0.8], [18, 44.6, 0]),
    brush([19, 41.6, 0], [13, 39.4, 0.8], [9.6, 34.6, 0]),
    brush([11.4, 32, 0], [8, 28, 0.7], [7.8, 22.6, 0]),
    brush([49, 50.6, 0], [55, 47, 0.8], [60, 44.8, 0]),
    brush([58, 42.6, 0], [63.6, 40.8, 0.8], [66.8, 36.4, 0]),
    brush([65, 34.4, 0], [68.4, 30.6, 0.7], [67.8, 25.4, 0]),
  ].join('');
  // The side that the rose shines on.
  const shine = [
    brush([28, 45.4, 0], [15, 36.6, 1.1], [11.2, 26.8, 1.4], [15.4, 19.4, 1], [20, 18.6, 0]),
    brush([49, 45.6, 0], [61, 38.4, 1.1], [64.8, 29.8, 1.4], [61.4, 23.6, 1], [57, 22.4, 0]),
    brush([32.6, 34, 0], [29.8, 21, 1.1], [30.8, 11, 0.9], [33, 8.4, 0]),
    brush([44.6, 36, 0], [47.2, 24, 1.1], [45, 14.6, 0]),
  ].join('');
  const stone = (x: number, y: number, size: number): SVGElement =>
    svg(
      'g',
      { transform: `translate(${x} ${y}) scale(${size})` },
      shape('M-9.6 -2.4L-9 4.4C-4 6.6 4 6.6 9 4.4L9.6 -2.4Z', 'url(#hud-stone-side)'),
      shape('M-6.4 -5.8C-2 -6.8 3 -6.6 6.6 -5.6L9.8 -2.4C5 -0.4 -5 -0.4 -9.8 -2.4Z', 'url(#hud-stone)'),
    );
  const runes = [
    brush([35.4, 55.2, 0], [35.8, 57.2, 1], [38, 58.2, 1.1], [40.2, 57.2, 1], [40.6, 55.2, 0]),
    brush([38, 57.8, 1], [38, 60, 0]),
    brush([16.6, 53, 0], [19.6, 52.8, 1], [19.8, 55.2, 1], [17.6, 56, 0]),
    brush([56.4, 52.4, 0], [57, 54.4, 1], [56, 56.4, 0]),
    brush([59.4, 52.2, 0], [60, 54.2, 1], [59, 56.2, 0]),
  ].join('');
  return drawing(
    'hud-drawing',
    '0 0 76 66',
    svg('ellipse', { cx: 38, cy: 58, rx: 34, ry: 4, fill: '#02070a', opacity: 0.6 }),
    svg('circle', { cx: 38, cy: 32, r: 30, fill: 'url(#hud-rose-halo)', class: 'hud-lit' }),
    svg('path', { d: back, fill: 'url(#hud-briar)', opacity: 0.8 }),
    shape(spikes, 'url(#hud-spike)'),
    ...canes.flatMap((d) => [
      svg('path', { d, fill: '#0d0a1a', opacity: 0.6, transform: 'translate(0.2 1.3)' }),
      shape(d, 'url(#hud-briar)'),
    ]),
    svg('path', { d: bark, fill: '#2a2148', opacity: 0.7 }),
    shape(shine, '#ffc4ec', 'hud-lit'),
    stone(18.4, 53.4, 0.9),
    stone(57.6, 53.4, 0.9),
    stone(38, 56, 1.1),
    shape(runes, '#e6bcff', 'hud-lit'),
    createRose(38, 33, 1),
  );
}

/** A thread of light, tied around a rose and a lantern. */
export function createKnot(): SVGElement {
  const cap = 'M57 5.6C59 8 65 9 67.2 13.6C60.6 12.4 53.4 12.4 46.8 13.6C49 9 55 8 57 5.6Z';
  const glass = 'M49.2 13.6C53.4 12.8 60.6 12.8 64.8 13.6C65.8 18 65 23.6 63 28.6H51C49 23.6 48.2 18 49.2 13.6Z';
  const fire = 'M57.2 16.6C58.4 19.4 60.6 21.4 60.2 24.4C59.8 26.8 58.6 27.8 57 27.8C55 27.8 53.8 26.4 53.8 24.4C53.8 21.8 56.4 20 57.2 16.6Z';
  const cage = [
    brush([49.6, 13, 1.3], [49, 19.6, 1.4], [51.2, 29, 1.3]),
    brush([64.4, 13, 1.3], [65, 19.6, 1.4], [62.8, 29, 1.3]),
    'M49.8 28H64.2L62.8 31.6C59 32.6 55 32.6 51.2 31.6Z',
    brush([57, 31.4, 2], [57, 34.6, 1.4], [57.6, 37, 0]),
  ].join('');
  const behind = [
    brush([38, 32.6, 1.6], [29, 25.6, 1.3], [18, 23, 1.1], [8.6, 25, 1.3], [4.8, 29.6, 1.7], [5.4, 33, 1.9]),
    brush([38, 32.6, 1.6], [47, 25.6, 1.3], [58, 23, 1.1], [67.4, 25, 1.3], [71.2, 29.6, 1.7], [70.6, 33, 1.9]),
  ].join('');
  const strands: readonly (readonly Point[])[] = [
    [
      [5, 31, 1.7], [6.4, 35.4, 2], [11, 39.6, 2.3], [20, 41.2, 2.4], [29.4, 38.6, 2.2], [35.6, 34, 1.9],
      [40, 30.4, 1.4],
    ],
    [
      [71, 31, 1.7], [69.6, 35.4, 2], [65, 39.6, 2.3], [56, 41.2, 2.4], [46.6, 38.6, 2.2], [40.4, 34, 1.9],
      [36, 30.4, 1.4],
    ],
    [[36.4, 31.6, 1.4], [38, 31.4, 2.4], [39.8, 33.4, 2.6], [38, 35.6, 2.4], [36.2, 35.2, 1.4]],
    [[37.6, 35, 1.6], [34, 40, 1.9], [35.2, 45.6, 1.5], [31, 49.4, 1], [27.6, 47.4, 0]],
    [[38.6, 35, 1.6], [42, 40, 1.9], [40.4, 44.6, 1.5], [44, 49.8, 1], [48, 48.4, 0]],
  ];
  const thread = (width: number): string =>
    strands.map((strand) => brush(...strand.map(([x, y, w]): Point => [x, y, w * width]))).join('');
  return drawing(
    'hud-drawing',
    '0 0 76 66',
    svg('circle', { cx: 19, cy: 21, r: 20, fill: 'url(#hud-rose-halo)', class: 'hud-lit' }),
    svg('circle', { cx: 57, cy: 21, r: 20, fill: 'url(#hud-lantern-halo)', class: 'hud-lit' }),
    svg('path', { d: behind, fill: 'url(#hud-thread)', opacity: 0.55, class: 'hud-thread' }),
    createRose(19, 20, 0.8),
    svg('circle', { cx: 57, cy: 4.4, r: 1.6, fill: 'none', stroke: '#3c7d78', 'stroke-width': 1 }),
    shape(glass, '#0a2226'),
    shape(glass, 'url(#hud-lantern-glass)', 'hud-lit'),
    shape(fire, '#fffdf0', 'hud-lit'),
    shape(cage, 'url(#hud-iron)'),
    shape(cap, 'url(#hud-iron)'),
    svg('path', { d: thread(1.4), fill: 'url(#hud-thread)', filter: 'url(#hud-blur)', class: 'hud-lit' }),
    shape(thread(1), 'url(#hud-thread)', 'hud-thread'),
    shape(thread(0.4), '#fffdf4', 'hud-lit'),
  );
}

/** A wreath of two twigs that wind around each other, one from the thorns and one from the light. */
export function createWreath(): SVGElement {
  /** A point on one of the two, clockwise from the bottom. They cross at every tenth of the way. */
  const at = (side: 1 | -1, turn: number, width = 1): Point => {
    const angle = turn * 2 * Math.PI;
    const swing = Math.sin(angle * 5) * side * (2.4 + Math.sin(angle * 2 + 1) * 0.8);
    return [
      43 - Math.sin(angle) * (39.6 + swing),
      49 + Math.cos(angle) * (45.6 + swing),
      (2.2 + Math.sin(angle * 3 + side) * 0.5) * width,
    ];
  };
  const wind = (side: 1 | -1, start: number): string =>
    brush(
      ...Array.from({ length: 61 }, (_, step) => at(side, start + step / 62, Math.min(1, step / 5, 12 - step / 5))),
    );
  const outwards = (turn: number, tilt: number): number => 90 + turn * 360 + tilt;
  const spike = (turn: number, tilt: number): string => {
    const [x, y] = at(1, turn);
    return thorn(x, y, outwards(turn, tilt), 6);
  };
  const leaf = (turn: number, tilt: number): string => {
    const [x, y] = at(-1, turn);
    const angle = (outwards(turn, tilt) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    return brush([x, y, 0.6], [x + dx * 4 - dy, y + dy * 4 + dx, 3], [x + dx * 8.4, y + dy * 8.4, 0]);
  };
  const briar = [
    wind(1, 0.02),
    ...[0.05, 0.24, 0.27, 0.45, 0.67, 0.83].map((turn, index) => spike(turn, index % 2 ? -24 : 24)),
  ].join('');
  const twig = [
    wind(-1, -0.03),
    ...[0.13, 0.19, 0.36, 0.56, 0.74, 0.93].map((turn, index) => leaf(turn, index % 2 ? 36 : -36)),
  ].join('');
  const crossings = [0.1, 0.3, 0.5, 0.7, 0.9].map((turn) => {
    const [cx, cy] = at(1, turn);
    return svg('circle', { cx, cy, r: 8 });
  });
  const oval = (fill: string): SVGElement => svg('ellipse', { cx: 43, cy: 49, rx: 40, ry: 46, fill });
  /** One twig lies below the other, but comes to the front at every second crossing. */
  const weave = (className: string, below: SVGElement, above: SVGElement): SVGElement => {
    const front = svg('g', { 'clip-path': 'url(#hud-wreath-front)' }, below.cloneNode(true) as SVGElement);
    return svg('g', { class: className }, below, above, front);
  };
  return drawing(
    'hud-frame',
    '0 0 86 98',
    svg('clipPath', { id: 'hud-wreath-front' }, ...crossings),
    oval('url(#hud-glass)'),
    oval('url(#hud-sheen)'),
    weave('', createTwigs(briar, 'url(#hud-briar)', '#e3ccff'), createTwigs(twig, 'url(#hud-twig)')),
    weave(
      'hud-frame-lit',
      createTwigs(briar, 'url(#hud-briar-lit)', '#ffffff'),
      createTwigs(twig, 'url(#hud-twig-lit)', '#ffffff'),
    ),
  );
}

/** Colours that several drawings share. */
export function createColors(): SVGElement {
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
    svg(
      'filter',
      { id: 'hud-blur', x: '-20%', y: '-60%', width: '140%', height: '220%' },
      svg('feGaussianBlur', { stdDeviation: 2 }),
    ),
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
    round('hud-rose-halo', [0, '#ffb3dc', 0.62], [0.42, '#b48cff', 0.3], [1, '#b48cff', 0]),
    round('hud-rose-core', [0, '#ffffff'], [0.45, '#fff0dc'], [1, '#ffb3dc', 0]),
    down('hud-petal', [0, '#d9c0ff'], [0.55, '#a97df2'], [1, '#6f4fc0']),
    down('hud-petal-inside', [0, '#ffd6ee'], [0.6, '#f7a3dc'], [1, '#c47de8']),
    down('hud-briar', [0, '#a08bc6'], [0.55, '#6a5494'], [1, '#3b335f']),
    right('hud-thread', [0, '#ffb3dc'], [0.5, '#fff3c8'], [1, '#9dffd6']),
    down('hud-briar-lit', [0, '#f4deff'], [1, '#c596ff']),
    down('hud-stone', [0, '#6fa9a6'], [1, '#3f7a80']),
    down('hud-stone-side', [0, '#28545f'], [1, '#142f3a']),
    down('hud-spike', [0, '#e6dcf2'], [1, '#a99ac8']),
    down('hud-bark', [0, '#3a8580'], [0.5, '#2a626a'], [1, '#1c414f']),
    round('hud-ember', [0, '#ff4a2e', 0.8], [0.4, '#ff4a2e', 0.25], [1, '#ff4a2e', 0]),
    down('hud-iron', [0, '#4a9a8e'], [1, '#1e5054']),
    down('hud-smoke', [0, '#8fb0c0', 0], [0.4, '#8fb0c0', 0.5], [1, '#a9c4d0', 0.8]),
  );
}
