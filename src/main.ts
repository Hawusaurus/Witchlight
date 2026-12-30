import { createFixedStepper, createSimulation, STEP_SECONDS } from './sim';
import { createHud } from './ui/hud';
import { showLoading } from './ui/loading';
import { createPlacement } from './ui/placement';

const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('The page has no #game canvas');

  const loading = showLoading();
  // Three.js is large, so the loading screen comes up before it is read.
  const { createGladeView } = await import('./render/glade-view');
  const view = await createGladeView(canvas);
  const simulation = createSimulation(Date.now(), { onEvent: view.handle });
  const { state, send } = simulation;
  const stepper = createFixedStepper(STEP_SECONDS, () => simulation.step());

  const placement = createPlacement(canvas, {
    pick: view.pick,
    findProblem: simulation.findPlacementProblem,
    preview: view.preview,
    send,
  });
  const hud = createHud({
    selectTower: placement.select,
    startWave: () => send({ type: 'start-wave' }),
    restart: () => send({ type: 'restart' }),
  });

  let ready = false;
  let previous = performance.now();
  const frame = (now: number): void => {
    const alpha = stepper.advance(Math.max(0, now - previous) / 1000);
    previous = now;
    if (state.phase === 'won' || state.phase === 'lost') placement.select(undefined);
    placement.update();
    // Its keys work from the first update on, so it waits for the loading screen.
    if (ready) hud.update(state, placement.selected, placement.problem);
    view.render(state, alpha);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // The first pictures take the longest, because the shaders are built for them.
  for (let count = 0; count < 3; count += 1) await nextFrame();
  ready = true;
  await loading.finish();
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'startup-error';
  message.textContent = 'Witchlight could not start its graphics. Updating your graphics driver may help.';
  document.body.replaceChildren(message);
});
