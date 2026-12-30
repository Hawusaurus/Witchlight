import { createGladeView } from './render/glade-view';
import { createScreen } from './render/screen';
import { loadSprites } from './render/sprites';
import { createFixedStepper, createSimulation, type GameEvent, gladeMap, STEP_SECONDS } from './sim';
import { createCursor } from './ui/cursor';
import { createHud } from './ui/hud';
import { createProgress } from './ui/progress';

/** After a pause, for example behind another window, the game goes on from where it was. */
const LONGEST_FRAME = 0.1;

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const status = document.querySelector<HTMLElement>('#status');
  if (!canvas || !status) throw new Error('The page has no #game canvas or no #status');

  const sprites = await loadSprites();
  const screen = createScreen(canvas, gladeMap);
  const view = createGladeView(sprites);
  const listeners: ((event: GameEvent) => void)[] = [view.handle];
  const simulation = createSimulation(Date.now(), {
    onEvent: (event) => {
      for (const listener of listeners) listener(event);
    },
  });
  const hud = createHud(simulation, sprites, view.places, createProgress(window.localStorage));
  listeners.push(hud.handle);
  const stepper = createFixedStepper(STEP_SECONDS, () => simulation.step());

  let cursors = { scale: 0, point: '', grab: '' };
  const updateCursor = (): void => {
    if (cursors.scale !== screen.scale) {
      const { scale } = screen;
      cursors = { scale, point: createCursor(sprites, 'cursor', scale), grab: createCursor(sprites, 'cursor-grab', scale) };
    }
    const cursor = hud.isHolding ? cursors.grab : cursors.point;
    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
  };

  window.addEventListener('pointermove', ({ clientX, clientY }) => hud.point(screen.locate(clientX, clientY)));
  document.documentElement.addEventListener('pointerleave', () => hud.point(undefined));
  window.addEventListener('pointerdown', ({ button, clientX, clientY, shiftKey }) => {
    hud.point(screen.locate(clientX, clientY));
    if (button === 0) hud.click(shiftKey);
    else if (button === 2) hud.cancel();
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', (event) => {
    if (!event.repeat && !event.ctrlKey && !event.altKey && hud.press(event.key)) event.preventDefault();
  });

  let previous = performance.now();
  const frame = (now: number): void => {
    const seconds = Math.min(LONGEST_FRAME, Math.max(0, now - previous) / 1000);
    previous = now;
    const alpha = stepper.advance(seconds);
    view.update(seconds, simulation.state, alpha);
    hud.update(seconds);
    view.draw(screen.picture, simulation.state, alpha, hud.paintSquares);
    hud.draw(screen.picture);
    screen.show(view.mood);
    updateCursor();
    if (status.textContent !== hud.status) status.textContent = hud.status;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'startup-error';
  message.textContent = 'Witchlight could not start. Please try to install it again.';
  document.body.replaceChildren(message);
});
