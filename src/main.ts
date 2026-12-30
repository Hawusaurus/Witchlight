import { createFixedStepper, createSimulation, STEP_SECONDS } from './sim';
import { createHand } from './ui/hand';
import { createHud } from './ui/hud';
import { showLoading } from './ui/loading';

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

  const hand = createHand(canvas, {
    pick: view.pick,
    pickTower: (x, y) => view.pickTower(x, y, state.towers),
    towers: () => state.towers,
    findPlacementProblem: simulation.findPlacementProblem,
    findBindingProblem: simulation.findBindingProblem,
    previewTower: view.previewTower,
    previewThread: view.previewThread,
    send,
  });
  const hud = createHud({
    findBindingProblem: simulation.findBindingProblem,
    hold: hand.hold,
    startWave: () => send({ type: 'start-wave' }),
    restart: () => send({ type: 'restart' }),
  });

  let ready = false;
  let previous = performance.now();
  const frame = (now: number): void => {
    const alpha = stepper.advance(Math.max(0, now - previous) / 1000);
    previous = now;
    if (state.phase === 'won' || state.phase === 'lost') hand.hold(undefined);
    hand.update();
    // Its keys work from the first update on, so it waits for the loading screen.
    if (ready) hud.update(state, hand);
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
