import { createGladeView } from './render/glade-view';
import { createFixedStepper, createSimulation, STEP_SECONDS } from './sim';

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('The page has no #game canvas');

  const simulation = createSimulation(Date.now());
  const stepper = createFixedStepper(STEP_SECONDS, () => simulation.step());
  const view = await createGladeView(canvas);

  let previous = performance.now();
  const frame = (now: number): void => {
    const partialStep = stepper.advance(Math.max(0, now - previous) / 1000);
    previous = now;
    view.render((simulation.state.tick + partialStep) * STEP_SECONDS);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'startup-error';
  message.textContent = 'Witchlight could not start its graphics. Updating your graphics driver may help.';
  document.body.replaceChildren(message);
});
