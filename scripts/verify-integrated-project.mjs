import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function open() {
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (/texture|WebGL.*lost/i.test(m.text()) && ['warning','error'].includes(m.type())) console.log(m.text().slice(0, 150)); });
  await p.goto('http://127.0.0.1:3002/');
  await ready(p);
  return p;
}
async function ready(p) {
  await p.waitForFunction(() => window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated);
  await p.evaluate(async () => {
    const { _roots } = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    window.scene = () => _roots.get(document.querySelector('[data-stellar-viewport] canvas'))?.store.getState().scene;
    window.state = window.useStore.getState;
  });
}
async function verify(p) {
  await p.waitForFunction(() => window.state().objects.filter(o => o.id.startsWith('bulk-')).length === 1000);
  const result = await p.evaluate(async () => {
    const rows = window.state().objects.filter(o => o.id.startsWith('bulk-'));
    const assets = window.useAssetStore.getState().assets;
    const image = assets.find(a => a.type === 'image');
    const model = assets.find(a => a.type === 'model');
    const placed = window.state().objects.find(o => o.id === 'placed');
    return [rows.every((o,i) => o.id === 'bulk-'+i && o.position[0] === i%40),
      rows[0].material.map === image.url, placed.url === model.url,
      (await (await fetch(image.url)).blob()).size, (await (await fetch(model.url)).blob()).size];
  });
  assert.deepEqual(result, [true, true, true, 418334, 1926328]);
  await p.waitForFunction(() => {
    const root = window.scene();
    let texture = false, model = false, count = 0;
    root?.getObjectByName('bulk-0')?.traverse(o => { if (o.material?.map?.image?.width) texture = true; });
    root?.getObjectByName('placed')?.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position?.count > 36) model = true; });
    root?.traverse(o => { if (o.name.startsWith('bulk-')) count++; });
    return texture && model && count >= 1000;
  });
  console.log('1000 objects, linked files, mounted model geometry and decoded material map passed');
}
try {
  const p = await open();
  const history = await p.evaluate(() => {
    const s = window.state;
    const box = s().objects.find(o => o.geometry === 'box');
    const snapshot = () => JSON.stringify([s().objects.find(o => o.id === box.id).position, s().environment.gravity, s().gameplaySettings.fov]);
    const steps = [snapshot()];
    s().updateObject(box.id, { position: [3,4,5] });
    steps.push(snapshot());
    s().updateEnvironment({ gravity: -8 });
    steps.push(snapshot());
    s().updateGameplaySettings({ fov: 62 });
    steps.push(snapshot());
    for (const index of [2,1,0]) { s().undo(); if (snapshot() !== steps[index]) throw Error('undo '+index); }
    for (const index of [1,2,3]) { s().redo(); if (snapshot() !== steps[index]) throw Error('redo '+index); }
    s().selectObject(box.id);
    return new Set(steps).size;
  });
  assert.equal(history, 4);
  const mode = name => p.getByRole('toolbar', { name: 'Top Toolbar' }).getByRole('button', { name, exact: true }).click();
  await mode('Animate');
  await p.getByLabel('Animation target', { exact: true }).waitFor();
  const draft = await p.evaluate(() => {
    const s = window.state;
    const id = s().animationTargetId;
    if (!id) throw Error('Missing target');
    const before = JSON.stringify(s().tracks);
    s().updateKeyframe(id, 'position', 12, [3,4,5]);
    const after = JSON.stringify(s().tracks);
    s().undo();
    if (before !== JSON.stringify(s().tracks) || before === after) throw Error('keyframe undo');
    s().redo();
    if (after !== JSON.stringify(s().tracks)) throw Error('keyframe redo');
    return [id, after];
  });
  await mode('Gameplay');
  await p.getByRole('navigation', { name: 'Gameplay sections' }).waitFor();
  await mode('Build');
  await mode('Animate');
  assert.deepEqual(await p.evaluate(() => [window.state().animationTargetId, JSON.stringify(window.state().tracks)]), draft);
  await mode('Build');
  console.log('Transform, gravity, camera and timeline undo/redo plus workspace draft passed');
  await p.locator('#asset-upload').setInputFiles(['public/door+3d+model.glb', 'public/lens_flare.png']);
  await p.waitForFunction(() => window.useAssetStore.getState().assets.length === 2);
  await p.evaluate(() => {
    const assets = window.useAssetStore.getState().assets;
    const model = assets.find(a => a.type === 'model');
    const image = assets.find(a => a.type === 'image');
    const s = window.state();
    const box = s.objects.find(o => o.geometry === 'box');
    s.addObject({ id:'placed', name:'Door', type:'gltf', url:model.url, assetId:model.id, fileKey:model.fileKey,
      position:[0,0,0], rotation:[0,0,0], scale:[1,1,1] });
    s.addObjects(Array.from({ length:1000 }, (_, i) => ({ ...box, id:'bulk-'+i, name:'Bulk '+i,
      position:[i%40, 1, -Math.floor(i/40)], scale:[.5,.5,.5],
      material:i ? box.material : { ...box.material, map:image.url } })));
    s.selectObject(null);
  });
  await verify(p);
  p.once('dialog', d => d.accept('Integrated'));
  const download = p.waitForEvent('download');
  await p.getByText('File', { exact:true }).first().click();
  await p.getByText('Save Project As...', { exact:true }).first().click();
  const buffer = await readFile(await (await download).path());
  console.log('Saved bytes', buffer.length);
  await p.close();
  const b = await open();
  await b.getByText('File', { exact:true }).first().click();
  await b.locator('input[accept*=".stellar"]').first().setInputFiles({ name:'Integrated.stellar', mimeType:'application/json', buffer });
  await verify(b);
  await b.reload();
  await ready(b);
  await b.getByTestId('recovery-modal-restore-btn').click();
  await verify(b);
  assert.deepEqual(errors, []);
  console.log('PASS fresh context import and reload recovery');
} finally {
  await browser.close();
}
