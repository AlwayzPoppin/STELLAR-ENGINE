// Run by itself on Vite. Timings describe this machine, browser and renderer only.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('[data-stellar-viewport] canvas'));
  const result = await page.evaluate(async () => {
    const { _roots } = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    const canvas = document.querySelector('[data-stellar-viewport] canvas');
    const next = () => new Promise(resolve => requestAnimationFrame(resolve));
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const start = performance.now();
    while (!_roots.get(canvas)?.store.getState().controls) {
      if (performance.now() - start > 20000) throw Error('Editor camera did not initialize');
      await next();
    }
    const { gl } = _roots.get(canvas).store.getState();
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    const renderer = ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER);
    const state = window.useStore.getState;
    const initial = JSON.stringify(state().objects);
    const samples = [];
    async function sample(label) {
      await wait(1500);
      const times = [];
      let last = await next();
      const begin = last;
      let frame = gl.info.render.frame;
      while (last - begin < 5000) {
        const now = await next();
        if (now - begin > 15000) throw Error('Rendering stalled in ' + label);
        if (gl.info.render.frame === frame) continue;
        frame = gl.info.render.frame;
        times.push(now - last);
        last = now;
      }
      times.sort((a,b) => a-b);
      const percentile = p => Math.round(times[Math.ceil(times.length * p) - 1] * 10) / 10;
      samples.push({ label, frames: times.length, fps: +(1000 * times.length / (last - begin)).toFixed(1),
        medianMs: percentile(.5), p95Ms: percentile(.95), ...gl.info.memory,
        programs: gl.info.programs.length, objects: state().objects.length });
    }
    await sample('Build');
    for (let i = 1; i <= 3; i++) {
      state().togglePlay();
      await wait(600);
      if (!state().isPlaying) throw Error('Simulation did not start');
      if (i === 1) await sample('Simulate');
      state().stopPlay();
      await wait(600);
      if (state().isPlaying) throw Error('Simulation did not stop');
      await sample('Build after cycle ' + i);
    }
    if (initial !== JSON.stringify(state().objects)) throw Error('Simulation changed authored objects');
    // The isolated browser context is discarded after this synthetic load test.
    const cube = state().objects.find(o => o.geometry === 'box');
    if (!cube) throw Error('Default cube missing');
    state().addObjects(Array.from({ length: 100 }, (_, i) => ({
      ...cube, id: 'load-' + i, name: 'Load ' + i, physics: 'none',
      position: [(i % 10 - 4.5) * .52, .2, (Math.floor(i / 10) - 4.5) * .52],
      scale: [.4, .4, .4],
    })));
    state().selectObject(null);
    await sample('Build plus 100 cubes');
    const scene = _roots.get(canvas).store.getState().scene;
    const ids = new Set();
    scene.traverseVisible(node => {
      if (node.userData.id?.startsWith('load-')) ids.add(node.userData.id);
    });
    if (ids.size !== 100) throw Error('Only ' + ids.size + ' load objects mounted');
    if (ctx.isContextLost() || !canvas.isConnected) throw Error('Viewport lost its original canvas or context');
    return { renderer, buffer: [canvas.width, canvas.height], samples };
  });
  console.log(JSON.stringify({ chrome: browser.version(), ...result }, null, 2));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
