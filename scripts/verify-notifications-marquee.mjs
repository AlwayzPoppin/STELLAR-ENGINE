import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('[data-stellar-viewport] canvas'));
  const notices = page.getByRole('region', { name: 'Notifications' });
  await page.evaluate(() => window.useStore.getState().loadProject('{'));
  const error = notices.getByRole('alert');
  await error.getByText('Could not load project').waitFor();
  assert.equal(await error.count(), 1);
  await error.waitFor({ state: 'detached', timeout: 6500 });
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(e => e.name.includes('/store/useToastStore.ts')).name;
    const { toast } = await import(url);
    toast.warn('Warning check', 'Persistent', 0);
    toast.info('Information check', 'Temporary', 1200);
  });
  await notices.getByText('Temporary').waitFor();
  await notices.getByText('Temporary').waitFor({ state: 'detached', timeout: 4000 });
  assert.ok(await notices.getByText('Persistent').isVisible());
  await notices.getByRole('button', { name: 'Dismiss notification' }).click();
  await notices.getByRole('status').waitFor({ state: 'detached', timeout: 1500 });
  console.log('PASS error, warning, info, manual dismissal and expiry');

  await page.evaluate(() => window.useStore.setState({ selectedIds: [], transformMode: 'select', activeTool: 'select' }));
  async function drag(expected, shift = false) {
    await page.waitForTimeout(500);
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(586, 216);
    await page.mouse.down();
    await page.mouse.move(811, 372, { steps: 15 });
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
    await page.waitForTimeout(300);
    const ids = await page.evaluate(() => window.useStore.getState().selectedIds);
    assert.deepEqual(ids.sort(), expected.sort());
    console.log('PASS marquee', ids);
  }
  await drag(['obj_1', 'obj_2']);
  await page.mouse.click(655, 296);
  assert.deepEqual(await page.evaluate(() => window.useStore.getState().selectedIds), ['obj_1']);
  await page.getByText('Starter Player', { exact: true }).first().click();
  await page.getByText(/Drag a character model/).waitFor();
  await page.evaluate(() => window.useStore.setState({ selectedIds: [], transformMode: 'select' }));
  await page.evaluate(() => {
    const s = window.useStore.getState();
    s.updateObject('obj_1', { parentId: 'starter_player' });
    s.updateObject('obj_2', { visible: false });
  });
  await drag(['obj_1']);
  await page.evaluate(() => {
    const s = window.useStore.getState();
    s.addObject({ id: 'rig', type: 'group', name: 'Rig', parentId: 'starter_player',
      position: [0,0,0], rotation: [0,0,0], scale: [1,1,1] });
    s.updateObject('obj_1', { parentId: 'rig' });
  });
  await drag(['rig']);
  await page.evaluate(() => window.useStore.setState({ selectedIds: ['obj_2'] }));
  await drag(['rig', 'obj_2'], true);
  await page.evaluate(() => window.useStore.getState().savePrefab('rig'));
  await notices.getByText('Prefab saved').waitFor();
  await notices.getByText('Prefab saved').waitFor({ state: 'detached', timeout: 6500 });
  await page.evaluate(() => {
    const s = window.useStore.getState();
    s.deleteObject('rig');
  });
  await drag([]);
  assert.deepEqual(errors, []);
  console.log('PASS prefab save notification and automatic dismissal');
} finally {
  await browser.close();
}
