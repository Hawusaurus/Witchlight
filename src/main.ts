import { createFixedStepper, createSimulation, STEP_SECONDS } from './sim';
import { showLoading } from './ui/loading';

const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

async function start(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('The page has no #game canvas');

  const loading = showLoading();
  // Three.js is large, so the loading screen comes up before it is read.
  const { createGladeView } = await import('./render/glade-view');
  const simulation = createSimulation(Date.now());
  const stepper = createFixedStepper(STEP_SECONDS, () => simulation.step());
  const view = await createGladeView(canvas);

  let previous = performance.now();
  const frame = (now: number): void => {
    stepper.advance(Math.max(0, now - previous) / 1000);
    previous = now;
    view.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // The first pictures take the longest, because the shaders are built for them.
  for (let count = 0; count < 3; count += 1) await nextFrame();
  await loading.finish();
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'startup-error';
  message.textContent = 'Witchlight could not start its graphics. Updating your graphics driver may help.';
  document.body.replaceChildren(message);
});
