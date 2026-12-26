import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const dir = process.argv[2] ?? 'dist';
const baseline = process.argv.includes('--baseline');
const assets = readdirSync(join(dir, 'assets'));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  // Substitute only built files in this isolated tab. Leave the running dev server intact.
  await page.route('http://127.0.0.1:3002/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ path: join(dir, 'index.html') });
    const name = path.slice('/assets/'.length);
    if (!path.startsWith('/assets/') || !assets.includes(name)) return route.continue();
    if (name.endsWith('.js')) requests.push(name);
    return route.fulfill({ path: join(dir, 'assets', name) });
  });
  // Three's observer lets the soak test check the live world without shipping a debug API.
  if (process.argv.includes('--soak')) await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (!detail.isScene) return;
      const original = detail.onBeforeRender;
      detail.onBeforeRender = function(renderer, ...args) {
        if (this.getObjectByName('export_scene')) {
          window.world = this;
          window.renderer = renderer;
        }
        return original.call(this, renderer, ...args);
      };
    });
  });
  const start = Date.now();
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated);
  await page.locator('[data-stellar-viewport] canvas').first().waitFor();
  if (process.argv.includes('--soak')) {
    await page.waitForFunction(() => window.world);
    console.log('Navigation to first world render observed (ms)', Date.now() - start);
  }
  await page.waitForTimeout(2000);
  function report(stage, names) {
    const files = names.map(name => readFileSync(join(dir, 'assets', name)));
    console.log(stage, files.reduce((n, f) => n + f.length, 0), 'bytes',
      files.reduce((n, f) => n + gzipSync(f).length, 0), 'gzip', names);
  }
  report('Startup', requests);
  report('All JS', assets.filter(n => n.endsWith('.js')));
  const count = prefix => requests.filter(n => n.startsWith(prefix + '-')).length;
  assert.equal(count('Simulation'), 0);
  assert.equal(count('AnimationSidebar'), 0);
  const soak = process.argv.includes('--soak');
  if (soak) {
    await page.evaluate(() => {
      const state = window.useStore.getState();
      const box = state.objects.find(o => o.geometry === 'box');
      state.addObject({ ...box, id: 'drop-test', name: 'Drop Test', anchored: false,
        physics: 'dynamic', position: [3, 6, 0], scale: [1, 1, 1] });
      window.authored = JSON.stringify(window.useStore.getState().objects);
      window.height = () => window.world.getObjectByName('drop-test')?.position.y;
      window.originalRenderer = window.renderer;
    });
    await page.waitForFunction(() => window.height() === 6);
  }
  const cdp = await page.context().newCDPSession(page);
  const samples = [];
  const cycles = soak ? 50 : 2;
  for (let i = 0; i < cycles; i++) {
    const click = Date.now();
    await page.getByRole('button', { name: 'Simulate', exact: true }).click();
    await page.getByText('TEST MODE ACTIVE').waitFor();
    if (soak) {
      await page.waitForFunction(() => window.height() < 5.9);
      if (i < 3 || i === cycles - 1) console.log('Cycle', i+1, 'click through 10cm drop (ms)', Date.now() - click);
      await page.waitForTimeout(500);
    } else await page.waitForTimeout(1500);
    if (!baseline) assert.equal(count('Simulation'), 1);
    await page.getByTitle('Stop Simulation').click();
    await page.getByText('TEST MODE ACTIVE').waitFor({ state: 'hidden' });
    if (soak) {
      await page.waitForFunction(() => window.height() === 6);
      await page.waitForTimeout(600);
      if (i === 0 || (i + 1) % 5 === 0) {
        await cdp.send('HeapProfiler.collectGarbage');
        const heap = await cdp.send('Runtime.getHeapUsage');
        const counts = await page.evaluate(() => {
          const gl = window.renderer;
          if (gl !== window.originalRenderer || gl.getContext().isContextLost() ||
              JSON.stringify(window.useStore.getState().objects) !== window.authored)
            throw Error('Renderer or authored objects changed');
          return { ...gl.info.memory, programs: gl.info.programs.length };
        });
        samples.push(counts);
        console.log(i + 1, counts, 'heap MiB', (heap.usedSize/1048576).toFixed(2),
          'backing MiB', (heap.backingStorageSize/1048576).toFixed(2));
      }
    }
  }
  if (soak) assert.deepEqual(samples.at(-1), samples[1]);
  await page.getByRole('toolbar', { name: 'Top Toolbar' }).getByRole('button', { name: 'Animate', exact: true }).click();
  await page.getByLabel('Animation target', { exact: true }).waitFor();
  if (!baseline) {
    for (const prefix of ['AnimationSidebar', 'BoneHierarchy', 'TimelinePanel']) assert.equal(count(prefix), 1);
  }
  assert.deepEqual(errors, []);
  console.log('Production simulation cycles and animation workspace passed');
} finally {
  await browser.close();
}
