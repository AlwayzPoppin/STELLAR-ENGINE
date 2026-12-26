import { chromium } from 'playwright';
import fs from 'node:fs';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(process.env.STELLAR_URL ?? 'http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated && document.querySelector('canvas'));
  await page.evaluate(async () => {
    const { useStore } = window;
    window.auditStore = useStore;
    useStore.setState({ showRecoveryModal: false, isPlaying: false, activeScriptId: null, workspaceMode: 'level', selectedIds: ['sun-light'] });
    useStore.getState().updateEnvironment({ timeOfDay: 12, cloudsEnabled: false, lensFlareEnabled: true, lensFlareLayers: [{
      id: 'audit-layer', name: 'Audit', enabled: true, textureUrl: '/Lens_flares_001-clearcut.png', sunTextureUrl: '/Lens_flares_001-clearcut.png',
      offsetX: 0, offsetY: 0, scale: 3600, opacity: 1, autoSwitch: true,
    }] });
    const { _roots } = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    for (let i = 0; i < 100 && !_roots.get(document.querySelector('canvas')); i++) await new Promise(r => setTimeout(r, 100));
    window.auditRoot = _roots.get(document.querySelector('canvas')).store;
  });
  await page.waitForFunction(() => window.auditRoot.getState().controls);
  await page.evaluate(() => {
    window.auditStore.setState({ showRecoveryModal: false, isPlaying: false, activeScriptId: null, workspaceMode: 'level', selectedIds: ['sun-light'] });
    window.auditStore.getState().updateEnvironment({ timeOfDay: 12, cloudsEnabled: false, lensFlareEnabled: true, lensFlareLayers: [{
      id: 'audit-layer', name: 'Audit', enabled: true, textureUrl: '/Lens_flares_001-clearcut.png', sunTextureUrl: '/Lens_flares_001-clearcut.png',
      offsetX: 0, offsetY: 0, scale: 3600, opacity: 1, autoSwitch: true,
    }] });
  });
  async function aim(away = false) {
    await page.evaluate(away => {
      document.activeElement?.blur();
      const root = window.auditRoot.getState();
      root.camera.position.set(0, 6, 35);
      root.controls.target.set(...(away ? [350, 50, 0] : [0, Math.cos(0.32) * 380, Math.sin(0.32) * 380]));
      root.controls.update();
    }, away);
    await page.waitForTimeout(700);
  }
  async function state() {
    return page.evaluate(() => {
      const root = window.auditRoot.getState();
      const flares = root.scene.getObjectByName('Lens Flares');
      return { flares: flares.children.map(mesh => ({ name: mesh.name, visible: mesh.visible, opacity: mesh.material.opacity,
        position: mesh.position.toArray(), scale: mesh.scale.toArray(), quaternion: mesh.quaternion.toArray(),
        texture: mesh.material.map?.image?.src ?? '', hasTexture: Boolean(mesh.material.map) })),
        duplicateRenderer: Boolean(root.scene.getObjectByName('Sun Camera Flare')), camera: root.camera.position.toArray(),
        right: [root.camera.matrixWorld.elements[0], root.camera.matrixWorld.elements[1], root.camera.matrixWorld.elements[2]],
        layers: window.auditStore.getState().environment.lensFlareLayers };
    });
  }
  async function range(label, value) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(String(value));
    await field.press('Enter');
    await page.waitForTimeout(700);
    return state();
  }
  const checks = [];
  function check(name, passed, evidence) {
    checks.push({ name, passed, evidence });
    console.log(name, passed ? 'PASS' : JSON.stringify(evidence));
    if (!passed) throw new Error(`Failed: ${name}: ${JSON.stringify(evidence)}`);
  }
  await aim();
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares')?.children[0]?.material.map);
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares')?.children[0]?.material.opacity > 0.3);
  await page.evaluate(() => {
    const state = window.auditStore.getState();
    const sun = state.objects.find(object => object.type === 'SUN' || object.id === 'sun-light' || object.id === 'obj_sun');
    state.selectObject(sun.id);
  });
  await page.getByRole('button', {name:'Lens Flares Manager',exact:true}).click();
  const base = await state();
  check('one renderer, configured texture visible', base.flares.length === 1 && base.flares[0].visible && base.flares[0].opacity > 0.3 && !base.duplicateRenderer, base);
  const x = await range('Flare layer 1 placement X', 0.4);
  check('offset X moves rendered layer', Math.abs(x.flares[0].position[0] - base.flares[0].position[0]) > 0.1 && x.layers[0].offsetX === 0.4, x);
  const y = await range('Flare layer 1 placement Y', 0.3);
  check('offset Y moves rendered layer', Math.abs(y.flares[0].position[2] - x.flares[0].position[2]) > 0.1 && y.layers[0].offsetY === 0.3, y);
  const scale = await range('Flare layer 1 scale', 7200);
  check('scale doubles rendered geometry', Math.abs(scale.flares[0].scale[0] / base.flares[0].scale[0] - 2) < 0.01, scale);
  const opacity = await range('Flare layer 1 opacity', 0.5);
  check('opacity halves rendered strength', Math.abs(opacity.flares[0].opacity / base.flares[0].opacity - 0.5) < 0.01, opacity);
  const zero = await range('Flare layer 1 opacity', 0);
  check('zero opacity hides layer', !zero.flares[0].visible && zero.flares[0].opacity === 0, zero);
  await range('Flare layer 1 opacity', 1);
  await page.getByLabel('Flare layer 1 enabled', { exact: true }).uncheck();
  await page.waitForTimeout(400);
  check('layer disable removes layer', (await state()).flares.length === 0, await state());
  await page.getByLabel('Flare layer 1 enabled', { exact: true }).check();
  await page.getByRole('button', { name: 'Add Layer', exact: true }).click();
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children.length === 2);
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children.every(mesh => mesh.visible && mesh.material.map));
  check('all enabled layers render', (await state()).flares.length === 2 && (await state()).flares.every(flare => flare.visible), await state());
  await page.getByLabel('Remove flare layer 2', { exact: true }).last().click();
  check('remove layer removes rendering', (await state()).layers.length === 1, await state());
  for (const url of ['/lens_flare.png', '/SUN RAY.png', '/Lens_flares_001-clearcut.png']) {
    await page.getByLabel('Flare layer 1 texture', { exact: true }).selectOption(url);
    await page.waitForFunction(url => window.auditRoot.getState().scene.getObjectByName('Lens Flares')?.children[0]?.material.map?.image?.src?.endsWith(encodeURI(url)), url);
    check(`preset ${url}`, (await state()).flares[0].hasTexture, await state());
  }
  await page.getByLabel('Flare layer 1 texture', { exact: true }).selectOption('/lens_flare.png');
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children[0].material.map.image.src.endsWith('/lens_flare.png'));
  check('preset changes update the existing layer in place', (await state()).layers.length === 1 && (await state()).layers[0].sunTextureUrl === '/lens_flare.png', await state());
  await page.evaluate(async () => {
    const { useAssetStore } = window;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d'); const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,220,200,1)'); gradient.addColorStop(1, 'rgba(255,220,200,0)');
    context.fillStyle = gradient; context.fillRect(0, 0, 64, 64);
    window.auditCustomTexture = canvas.toDataURL();
    useAssetStore.getState().addAsset({ id: 'audit-custom-flare', name: 'Audit Flare Texture', type: 'image', category: 'Textures', source: 'user', url: window.auditCustomTexture });
  });
  await page.getByRole('button', { name: 'Assign Custom Flare Texture', exact: true }).click();
  await page.getByText('Audit Flare Texture', { exact: true }).click();
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children[0].material.map.image.src === window.auditCustomTexture);
  check('custom texture picker reaches rendered material', (await state()).flares[0].texture.startsWith('data:image/png'), { visible: (await state()).flares[0].visible });
  await page.getByLabel('Lens Flares Enabled', { exact: true }).uncheck();
  check('global disable hides all flares', (await state()).flares.length === 0, await state());
  await page.getByLabel('Lens Flares Enabled', { exact: true }).check();
  await range('Flare layer 1 placement X', 0); await range('Flare layer 1 placement Y', 0); await range('Flare layer 1 scale', 3600);
  await aim();
  const clear = await state();
  await page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const root = window.auditRoot.getState();
    const blocker = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 16), new THREE.MeshStandardMaterial());
    blocker.name = 'Audit Occluder';
    blocker.position.copy(root.camera.position).addScaledVector(root.controls.target.clone().sub(root.camera.position).normalize(), 45);
    root.scene.getObjectByName('export_scene').add(blocker); blocker.updateMatrixWorld(true);
  });
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children[0].material.opacity < 0.007);
  const blocked = await state();
  check('occlusion fades manager layer', blocked.flares[0].opacity < clear.flares[0].opacity * 0.05, { clear: clear.flares[0].opacity, blocked: blocked.flares[0].opacity });
  await page.evaluate(() => { const blocker = window.auditRoot.getState().scene.getObjectByName('Audit Occluder'); blocker.removeFromParent(); blocker.geometry.dispose(); blocker.material.dispose(); });
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children[0].material.opacity > 0.3325);
  const recovered = await state();
  check('unocclusion restores layer', recovered.flares[0].opacity > clear.flares[0].opacity * 0.95, recovered.flares[0].opacity);
  await page.keyboard.down('d'); await page.waitForTimeout(350); await page.keyboard.up('d');
  const moved = await state();
  const movement = moved.camera.map((value, index) => value - clear.camera[index]);
  check('camera movement updates flare projection', movement.reduce((sum, value, index) => sum + value * clear.right[index], 0) > 0
    && moved.flares[0].position[0] !== clear.flares[0].position[0], { movement, before: clear.flares[0].position, after: moved.flares[0].position });
  await aim(true);
  check('looking away hides flare', !(await state()).flares[0].visible, await state());
  await aim();
  await page.getByLabel('Flare layer 1 texture', { exact: true }).selectOption('/Lens_flares_001-clearcut.png');
  await page.waitForFunction(() => window.auditRoot.getState().scene.getObjectByName('Lens Flares').children[0].material.map.image.src.endsWith('/Lens_flares_001-clearcut.png'));
  await page.evaluate(() => window.auditStore.setState({ selectedIds: [] }));
  fs.mkdirSync('artifacts/flare-manager-review', { recursive: true });
  await page.screenshot({ path: 'artifacts/flare-manager-review/sun-final.png' });
  fs.writeFileSync('artifacts/flare-manager-review/results.json', JSON.stringify({ checks, errors }, null, 2));
  check('no browser or shader errors', errors.length === 0, errors);
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
