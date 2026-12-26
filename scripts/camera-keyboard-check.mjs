import { chromium } from 'playwright';
import fs from 'node:fs';
(async () => {
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('framenavigated', frame => console.log('NAVIGATION', frame.url()));
  page.on('crash', () => console.log('PAGE CRASH'));
  page.on('console', message => { if (message.text().includes('[vite]')) console.log(message.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => document.querySelector('canvas'));
  await page.evaluate(async () => {
    const appModule = await fetch('/src/App.tsx').then(response => response.text());
    const storeModuleUrl = appModule.match(/import \{ useStore \} from "([^"]+)"/)[1];
    const { useStore } = await import(storeModuleUrl);
    window.checkStore = useStore;
    useStore.setState({ showRecoveryModal: false, activeScriptId: null, workspaceMode: 'level' });
    const { _roots } = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    for (let i = 0; i < 100 && !_roots.get(document.querySelector('canvas')); i++) await new Promise(r => setTimeout(r, 100));
    window.checkRoot = _roots.get(document.querySelector('canvas')).store;
    window.otherKeyResponses = 0;
    window.addEventListener('keydown', event => {
      if ('wasdqe'.includes(event.key.toLowerCase()) && event.key.length === 1) window.otherKeyResponses++;
    });
  });
  await page.waitForFunction(() => window.checkRoot.getState().controls);
  async function reset() {
    await page.evaluate(() => {
      document.activeElement?.blur();
      const state = window.checkStore.getState();
      window.checkStore.setState({ workspaceMode: 'level', activeScriptId: null, showRecoveryModal: false,
        gameplaySettings: { ...state.gameplaySettings, cameraFixed: false }, transformMode: 'scale' });
      const root = window.checkRoot.getState();
      root.camera.position.set(0, 6, 35);
      root.controls.target.set(0, 6, 0);
      root.controls.update();
      window.otherKeyResponses = 0;
    });
  }
  async function snapshot() {
    return page.evaluate(() => ({ position: window.checkRoot.getState().camera.position.toArray(),
      transform: window.checkStore.getState().transformMode, others: window.otherKeyResponses }));
  }
  async function hold(keys) {
    for (const key of keys) await page.keyboard.down(key);
    const start = await snapshot();
    await page.waitForTimeout(650);
    const after = await snapshot();
    for (const key of keys) await page.keyboard.up(key);
    return { ...after, startPosition: start.position };
  }
  const directions = { w: [0, 0, -1], s: [0, 0, 1], a: [-1, 0, 0], d: [1, 0, 0], q: [0, -1, 0], e: [0, 1, 0] };
  const keys = Object.keys(directions);
  const scenarios = keys.map(key => [key]);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) scenarios.push([keys[i], keys[j]]);
  scenarios.push(keys);
  const results = [];
  for (const combination of scenarios) {
    console.log('CHECK', combination.join('+'));
    await reset();
    const after = await hold(combination);
    const delta = after.position.map((v, i) => v - after.startPosition[i]);
    const expected = combination.reduce((sum, key) => sum.map((v, i) => v + directions[key][i]), [0, 0, 0]);
    const passed = expected.every((v, i) => v === 0 ? Math.abs(delta[i]) < 0.01 : Math.sign(delta[i]) === Math.sign(v) && Math.abs(delta[i]) > 0.01)
      && after.transform === 'scale' && after.others === 0;
    results.push({ keys: combination.join('+'), delta, passed });
    if (!passed) throw new Error(`Movement/conflict failure: ${JSON.stringify(results.at(-1))}`);
  }
  const typingChecks = [];
  for (const kind of ['input', 'textarea', 'select', 'contenteditable', 'nested-editable', 'monaco']) {
    await reset();
    await page.evaluate(kind => {
      document.getElementById('keyboard-fixture')?.remove();
      const host = document.createElement('div'); host.id = 'keyboard-fixture';
      host.style.cssText = 'position:fixed;top:100px;left:300px;z-index:999999;background:white;color:black';
      const element = document.createElement(['input', 'textarea', 'select'].includes(kind) ? kind : 'div');
      if (kind === 'select') element.innerHTML = '<option>Choose</option><option>Something</option>';
      if (kind.includes('editable')) element.contentEditable = 'true';
      if (kind === 'monaco') { host.className = 'monaco-editor'; element.tabIndex = 0; }
      host.append(element); document.body.append(host);
      if (kind === 'nested-editable') { const child = document.createElement('span'); child.textContent = 'nested'; element.append(child); }
      element.focus();
    }, kind);
    const after = await hold(keys);
    const passed = after.position.every((v, i) => Math.abs(v - [0, 6, 35][i]) < 0.01) && after.transform === 'scale';
    typingChecks.push({ kind, passed });
    if (!passed) throw new Error(`Typing moved camera: ${kind}`);
  }
  await page.evaluate(() => document.getElementById('keyboard-fixture')?.remove());
  await reset();
  await page.keyboard.down('w');
  await page.waitForTimeout(400);
  await page.locator('input').first().focus();
  const focused = await snapshot();
  await page.waitForTimeout(600);
  await page.keyboard.up('w');
  const stopped = await snapshot();
  const focusStopsHeldKey = focused.position.every((v, i) => Math.abs(v - stopped.position[i]) < 0.01);
  if (!focusStopsHeldKey) throw new Error('Held key continued movement after input focus');
  await reset();
  const modified = await hold(['Control', 'd']);
  if (modified.position.some((v, i) => Math.abs(v - [0, 6, 35][i]) > 0.01) || modified.others) throw new Error('Modified camera key leaked');
  for (const [key, mode] of [['1', 'select'], ['2', 'translate'], ['3', 'rotate'], ['4', 'scale']]) {
    await page.keyboard.press(key);
    if ((await snapshot()).transform !== mode) throw new Error(`Tool shortcut failed: ${key}`);
  }
  await reset();
  const countBefore = await page.evaluate(() => {
    const store = window.checkStore.getState();
    store.selectObject(store.objects.find(object => object.name === 'Default Cube').id);
    return store.objects.length;
  });
  await page.keyboard.press('Control+Shift+j');
  const countAfter = await page.evaluate(() => window.checkStore.getState().objects.length);
  if (countAfter !== countBefore + 1) throw new Error('Duplicate shortcut did not create exactly one copy');
  await reset();
  await page.evaluate(() => window.checkStore.setState({ workspaceMode: 'logic' }));
  const inactive = await hold(keys);
  if (inactive.position.some((v, i) => Math.abs(v - [0, 6, 35][i]) > 0.01)) throw new Error('Hidden viewport camera moved');
  const report = { results, typingChecks, focusStopsHeldKey, modifiedKeyBlocked: true, toolShortcutsPassed: true,
    duplicateShortcutExactlyOnce: true, inactiveCameraStopped: true, errors };
  fs.mkdirSync('node_modules/.cache/keyboard-review', { recursive: true });
  fs.writeFileSync('node_modules/.cache/keyboard-review/results.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
