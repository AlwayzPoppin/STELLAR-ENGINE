import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:3002/');
  const canvas = page.locator('[data-stellar-viewport] canvas').first();
  await canvas.waitFor();
  await page.evaluate(async () => {
    const { _roots } = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    const el = document.querySelector('[data-stellar-viewport] canvas');
    window.viewport = () => _roots.get(el)?.store.getState();
  });
  await page.waitForFunction(() => window.useStore.getState().hasHydrated && window.viewport()?.controls);
  await page.waitForTimeout(2500);
  const counts = await page.evaluate(async () => {
    const { gl } = window.viewport();
    const state = window.useStore.getState;
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const build = [gl.info.memory.textures], simulate = [];
    for (let i = 0; i < 10; i++) {
      state().togglePlay();
      await wait(650);
      if (!state().isPlaying) throw Error('Simulation did not start');
      simulate.push(gl.info.memory.textures);
      state().stopPlay();
      await wait(900);
      if (state().isPlaying || !window.viewport().controls || window.viewport().gl !== gl)
        throw Error('Editor did not restore the same renderer and camera controls');
      build.push(gl.info.memory.textures);
    }
    return { build, simulate };
  });
  console.log(counts);
  assert.equal(new Set(counts.build).size, 1);
  assert.equal(new Set(counts.simulate).size, 1);
  assert.equal(counts.build[0] - counts.simulate[0], 6);

  // Project the positive X head into the top-right 80px inset at the gizmo's 40px scale.
  const point = await page.evaluate(() => {
    const { camera, gl } = window.viewport();
    const rect = gl.domElement.getBoundingClientRect();
    const axis = camera.position.clone().set(1, 0, 0).applyQuaternion(camera.quaternion.clone().invert());
    return [rect.right - 80 + 40 * axis.x, rect.top + 80 - 40 * axis.y];
  });
  await page.mouse.click(...point);
  await page.waitForFunction(() => {
    const { camera, controls } = window.viewport();
    return camera.position.clone().sub(controls.target).normalize().x > .999;
  }, null, { timeout: 4000 });
  assert.deepEqual(errors, []);
  console.log('PASS stable textures and X-axis camera snap after 10 simulation cycles');
} finally {
  await browser.close();
}
