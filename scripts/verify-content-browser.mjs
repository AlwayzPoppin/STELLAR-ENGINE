import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const checks = [];
const errors = [];
const record = (name, pass, detail) => {
  checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`, detail ?? '');
  if (!pass) throw new Error(name);
};
const restoreRecoverySessionIfShown = async () => {
  const restore = page.getByTestId('recovery-modal-restore-btn');
  if (await restore.isVisible().catch(() => false)) await restore.click();
};
try {
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:3002\//, socket => {
    const server = socket.connectToServer();
    server.onMessage(message => {
      const data = String(message);
      if (!data.includes('"type":"update"') && !data.includes('"type":"full-reload"')) socket.send(message);
    });
  });
  page.on('pageerror', error => errors.push(error.stack));
  const legacyRequests = [];
  page.on('response', response => {
    if (response.url().endsWith('/brick+wall+3d+model.glb')) legacyRequests.push(response.status());
  });
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated);
  await page.getByRole('button', { name: 'Content Browser' }).waitFor();
  await restoreRecoverySessionIfShown();
  record('Fresh Content Browser opens on an empty project asset collection',
    await page.evaluate(() => window.useAssetStore.getState().assets.length === 0));
  record('Starter Content and My Assets switches are absent',
    !(await page.getByText(/Starter Content|My Assets/).count()));
  record('Empty collection shows an Import Assets action', await page.getByRole('button', { name: 'Import Assets' }).isVisible());

  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import Assets' }).click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles('public/brick+wall+3d+model.glb');
  await page.waitForFunction(() => window.useAssetStore.getState().assets.some(asset => asset.name === 'brick+wall+3d+model.glb'));
  record('Imported model appears in the project collection',
    await page.evaluate(() => window.useAssetStore.getState().assets.length === 1),
    await page.evaluate(() => ({ assets: window.useAssetStore.getState().assets.map(asset => asset.name) })));

  const search = page.getByPlaceholder('Search assets...');
  await search.fill('does-not-exist');
  record('Search keeps the collection and reports no matching results', await page.getByText(/No project assets match/).isVisible());
  await search.fill('brick');
  record('Search finds the imported model', await page.getByText('brick+wall+3d+model.glbMODELmodel').isVisible());

  await page.getByRole('button', { name: /Category:/ }).click();
  await page.getByRole('button', { name: 'Textures' }).click();
  record('Category filters the project collection', await page.getByText(/No project assets match/).isVisible());
  await page.getByRole('button', { name: /Category:/ }).click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await search.fill('');

  await page.locator('.w-24.h-28[draggable="true"]').dragTo(page.locator('canvas'), { targetPosition: { x: 400, y: 300 } });
  await page.waitForFunction(() => window.useStore.getState().objects.some(object => object.name === 'brick+wall+3d+model.glb'));
  record('Dragging an imported model creates a scene object that references the asset',
    await page.evaluate(() => {
      const object = window.useStore.getState().objects.find(item => item.name === 'brick+wall+3d+model.glb');
      return Boolean(object?.assetId && object?.fileKey && object?.url?.startsWith('blob:'));
    }));

  await page.evaluate(() => window.useStore.getState().addObject({
    id: 'legacy-starter-model-check', name: 'Previously placed Brick Wall', type: 'gltf',
    url: '/brick+wall+3d+model.glb', position: [3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    assetId: 'brick_wall',
  }));
  await page.waitForFunction(() => window.useStore.getState().objects.some(object => object.id === 'legacy-starter-model-check'));
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated);
  await restoreRecoverySessionIfShown();
  await page.waitForFunction(() => window.useStore.getState().objects.some(object => object.id === 'legacy-starter-model-check'));
  await page.waitForTimeout(1000);
  record('Save/reload restores the imported asset and its placed scene object', await page.evaluate(() => {
    const asset = window.useAssetStore.getState().assets.find(item => item.name === 'brick+wall+3d+model.glb');
    const object = window.useStore.getState().objects.find(item => item.name === 'brick+wall+3d+model.glb');
    return Boolean(asset?.url?.startsWith('blob:') && object?.url === asset.url && object?.fileKey === asset.fileKey);
  }));
  record('Previously placed starter URL survives reload and is requested',
    await page.evaluate(() => window.useStore.getState().objects.find(object => object.id === 'legacy-starter-model-check')?.url) === '/brick+wall+3d+model.glb' && legacyRequests.some(status => status === 200), legacyRequests);
  const legacyAssetChecks = await page.evaluate(async () => {
    const lookup = window.useAssetStore.getState().assetMap;
    const legacy = Object.entries(lookup).filter(([key, asset]) => key === asset.id && asset.source === 'system');
    return Promise.all(legacy.map(async ([id, asset]) => ({ id, status: (await fetch(asset.url, { method: 'HEAD' })).status })));
  });
  record('All 16 legacy starter model files remain resolvable for placed scenes',
    legacyAssetChecks.length === 16 && legacyAssetChecks.every(item => item.status === 200), legacyAssetChecks);

  await page.evaluate(() => window.useStore.getState().startNewScene());
  record('Starting a fresh scene does not repopulate starter assets or erase the workspace library', await page.evaluate(() =>
    window.useAssetStore.getState().assets.length === 1 && window.useAssetStore.getState().assets[0].name === 'brick+wall+3d+model.glb'));
  record('Runtime completed without browser errors', errors.length === 0, errors);
} finally {
  fs.mkdirSync('artifacts/content-browser-review', { recursive: true });
  fs.writeFileSync('artifacts/content-browser-review/checks.json', JSON.stringify({ checks, errors }, null, 2));
  await browser.close();
}
