import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { chromium } from 'playwright';
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = x;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(x).toString('base64');
      this.onloadend?.();
    });
  }
};
const scene = new THREE.Group();
scene.name = 'PreviewRig';
const geom = new THREE.BoxGeometry(1, 2, 0.6);
const skin = [],
  weights = [];
for (let i = 0; i < geom.attributes.position.count; i++) {
  skin.push(geom.attributes.position.getY(i) > 0 ? 1 : 0, 0, 0, 0);
  weights.push(1, 0, 0, 0);
}
geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
const mesh = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial({ color: '#ed8336' }));
mesh.name = 'Body';
const root = new THREE.Bone();
root.name = 'RootBone';
const arm = new THREE.Bone();
arm.name = 'SwingBone';
arm.position.y = 0.4;
root.add(arm);
mesh.add(root);
mesh.bind(new THREE.Skeleton([root, arm]));
scene.add(mesh);
const times = [0, 1, 2],
  q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.8).toArray();
geom.translate(0, 1, 0);
scene.userData.forwardAxis = '-Z';
const nose = new THREE.Mesh(
  new THREE.BoxGeometry(0.25, 0.25, 0.6),
  new THREE.MeshStandardMaterial({ color: '#42d7ff' }),
);
nose.position.set(0, 1.7, -0.5);
scene.add(nose);
const clips = [
  new THREE.AnimationClip('Walking', 2, [
    new THREE.QuaternionKeyframeTrack('SwingBone.quaternion', times, [0, 0, 0, 1, ...q, 0, 0, 0, 1]),
  ]),
  new THREE.AnimationClip('RestPose', 2, [
    new THREE.VectorKeyframeTrack('RootBone.scale', times, [1, 1, 1, 1, 1.1, 1, 1, 1, 1]),
  ]),
  new THREE.AnimationClip('FastMove', 2, [
    new THREE.VectorKeyframeTrack('RootBone.scale', times, [1, 1, 1, 1.3, 1.3, 1, 1, 1, 1]),
  ]),
  new THREE.AnimationClip('PreviewShift', 2, [
    new THREE.VectorKeyframeTrack('PreviewRig.position', times, [0, 0, 0, 2, 1, 0, 0, 0, 0]),
    new THREE.QuaternionKeyframeTrack('SwingBone.quaternion', times, [0, 0, 0, 1, ...q, 0, 0, 0, 1]),
  ]),
];
const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const checks = [],
  errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*.glb', (r) => r.fulfill({ body: Buffer.from(bytes), contentType: 'model/gltf-binary' }));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  const fixtureUrl = 'data:model/gltf-binary;base64,' + Buffer.from(bytes).toString('base64');
  await page.evaluate(async (url) => {
    window.s = window.useStore;
    const env = window.s.getState().environment;
    const object = {
      id: 'probe-player',
      name: 'Probe Character',
      type: 'gltf',
      url,
      parentId: 'starter_player',
      position: [0, 2, 0],
      rotation: [0, 0.6, 0],
      scale: [1, 1, 1],
      baseLocomotion: { idle: 'RestPose', walk: 'Walking', run: 'FastMove', jump: null, fall: null },
      activeAnimation: 'FastMove',
    };
    const floor = {
      id: 'test-floor',
      name: 'Temporary Test Floor',
      type: 'mesh',
      geometry: 'box',
      position: [0, -0.5, 0],
      rotation: [0, 0, 0],
      scale: [80, 1, 80],
      physics: 'fixed',
      material: { color: '#62737d' },
    };
    const other = {
      ...object,
      id: 'other-character',
      name: 'Other Character',
      parentId: null,
      position: [5, 0, 0],
      userData: { forwardAxis: '+Z' },
      characterActions: { orientationOffset: 0 },
    };
    window.s
      .getState()
      .loadProject(
        JSON.stringify({
          objects: [
            {
              id: 'starter_player',
              name: 'Starter Player',
              type: 'group',
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            },
            object,
            other,
            floor,
          ],
          environment: env,
        }),
      );
    window.s.setState({
      showRecoveryModal: false,
      isPlaying: false,
      isPaused: false,
      gameplaySettings: { ...window.s.getState().gameplaySettings, cameraMode: 'third_person', cameraFixed: true },
    });
    window.s.getState().setActivePlayerId('probe-player');
    window.s.getState().selectObject('probe-player');
    window.s.getState().setWorkspaceMode('animation');
    window.roots = (await import('/node_modules/.vite/deps/@react-three_fiber.js'))._roots;
    window.renderState = () => window.roots.get(document.querySelector('canvas'))?.store.getState();
    window.__STELLAR_ANIMATION_DEBUG__ = true;
  }, fixtureUrl);
  await page.waitForFunction(
    () =>
      window.renderState()?.scene.userData.modelAnimations?.['probe-player'] &&
      window.loadedAnimationsRegistry['probe-player']?.length === 4,
  );
  await page.evaluate(() => window.s.getState().setWorkspaceMode('level'));
  async function sample(id = 'probe-player') {
    return page.evaluate((id) => {
      const s = window.s.getState(),
        rs = window.renderState(),
        d = rs.scene.userData.modelAnimations[id],
        r = d.root,
        b = r.getObjectByName('RootBone'),
        a = r.getObjectByName('SwingBone'),
        m = r.getObjectByName('Body'),
        v = b.position.clone();
      m.getVertexPosition(0, v);
      m.localToWorld(v);
      const wq = r.getWorldQuaternion(r.quaternion.clone());
      const f = b.position.clone().set(0, 0, -1).applyQuaternion(wq);
      return {
        mode: d.mode,
        clip: d.clip,
        time: d.time,
        role: s.playerAnimationState,
        preview: s.hierarchyAnimationPreview,
        vertex: v.toArray(),
        rootPosition: r.position.toArray(),
        arm: a.quaternion.toArray(),
        scale: b.scale.toArray(),
        authored: JSON.stringify(s.objects.find((o) => o.id === id)),
        moving: (({ rigidBody, world, ...snapshot }) => snapshot)(rs.scene.userData.characterMovement || {}),
        forward: f.toArray(),
        local: r.parent.quaternion.toArray(),
        root: r.uuid,
        playing: s.isPlaying,
        actions: d.mixer.stats.actions,
        weight: d.weight,
      };
    }, id);
  }
  function check(name, pass, data) {
    if (data) {
      data = JSON.parse(JSON.stringify(data));
      if (data.authored) data.authored = '<authored snapshot>';
      if (data.a?.authored) data.a.authored = '<authored snapshot>';
      if (data.b?.authored) data.b.authored = '<authored snapshot>';
    }
    checks.push({ name, pass, data });
    console.log(name, pass ? 'PASS' : JSON.stringify(data));
    if (!pass) throw Error(name);
  }
  function moved(a, b) {
    return a.vertex.some((n, i) => Math.abs(n - b.vertex[i]) > 0.002);
  }
  async function preview(name, id = 'probe-player') {
    await page.getByRole('button', { name: `Play ${name} on ${id}`, exact: true }).click();
    await page.waitForFunction(
      ({ name, id }) =>
        window.renderState().scene.userData.modelAnimations[id]?.clip === name &&
        window.renderState().scene.userData.modelAnimations[id]?.mode === 'hierarchy',
      { name, id },
    );
    await page.waitForTimeout(180);
  }
  async function stopPreview(name, id = 'probe-player') {
    await page.getByRole('button', { name: `Stop ${name} on ${id}`, exact: true }).click();
    await page.waitForFunction((id) => window.renderState().scene.userData.modelAnimations[id]?.mode === '', id);
  }
  await page.getByTestId('animation-folder-probe-player').click();
  await page.getByTestId('animation-folder-other-character').click();
  const original = await sample();
  const otherBefore = await sample('other-character');
  await preview('Walking');
  const a = await sample();
  await page.waitForTimeout(220);
  const b = await sample();
  check(
    'Hierarchy Play visibly animates its owning character without Simulate',
    !b.playing && b.mode === 'hierarchy' && moved(a, b),
    { a, b },
  );
  check(
    'Preview does not touch another instance or saved assignments',
    !moved(otherBefore, await sample('other-character')) && original.authored === b.authored,
    { original, b },
  );
  await preview('PreviewShift');
  const shifted = await sample();
  await page.waitForTimeout(200);
  const shiftedLater = await sample();
  check(
    'Clip switch replaces the previous action and animates root and skin',
    shiftedLater.clip === 'PreviewShift' &&
      shiftedLater.actions.inUse === 1 &&
      shiftedLater.actions.total === 1 &&
      moved(shifted, shiftedLater),
    shiftedLater,
  );
  await page.screenshot({ path: 'artifacts/character-playback-review/hierarchy-preview.png' });
  await stopPreview('PreviewShift');
  const stopped = await sample();
  check(
    'Stop restores preview-modified pose and authored data',
    stopped.rootPosition.every((v) => v === 0) &&
      stopped.arm.every((v, i) => v === (i === 3 ? 1 : 0)) &&
      stopped.authored === original.authored,
    stopped,
  );
  await preview('Walking', 'other-character');
  const otherA = await sample('other-character');
  await page.waitForTimeout(200);
  const otherB = await sample('other-character');
  check(
    'Hierarchy Play resolves a second owning instance independent of selection',
    moved(otherA, otherB) && (await sample()).mode === '',
    otherB,
  );
  await stopPreview('Walking', 'other-character');
  await preview('Walking');
  await page.getByRole('button', { name: 'Simulate', exact: true }).click();
  await page.waitForFunction(() => window.renderState().scene.userData.characterMovement?.grounded);
  await page.waitForTimeout(3200);
  const idle = await sample();
  check(
    'Simulate waits three seconds at configured idle with no input or preview leakage',
    idle.role === 'idle' &&
      idle.clip === 'RestPose' &&
      idle.preview === null &&
      idle.mode === 'runtime' &&
      idle.actions.inUse === 1 &&
      Math.hypot(...[idle.moving.velocity[0], idle.moving.velocity[2]]) < 0.1,
    idle,
  );
  await page.screenshot({ path: 'artifacts/character-playback-review/runtime-idle.png' });
  async function keysDown(keys) {
    await page.evaluate(() => document.activeElement?.blur());
    for (const key of keys) await page.keyboard.down(key);
  }
  async function keysUp(keys) {
    for (const key of keys) await page.keyboard.up(key);
  }
  async function movingKeys(keys, label) {
    await keysDown(keys);
    await page.waitForTimeout(650);
    if (label === 'Rotated-camera forward') {
      const trace = await page.evaluate(async () => {
        const rows = [];
        for (let i = 0; i < 100; i++) {
          await new Promise(requestAnimationFrame);
          const s = window.s.getState(),
            d = window.renderState().scene.userData.modelAnimations['probe-player'],
            m = window.renderState().scene.userData.characterMovement;
          rows.push({
            role: s.playerAnimationState,
            modelRole: d.role,
            clip: d.clip,
            time: d.time,
            velocity: m.velocity,
            grounded: m.grounded,
          });
        }
        return rows;
      });
      fs.writeFileSync('artifacts/character-playback-review/movement-frame-trace.json', JSON.stringify(trace, null, 2));
    }
    const d = await sample();
    const intent = d.moving.intent;
    const dot = d.forward[0] * intent[0] + d.forward[2] * intent[2];
    check(
      label + ' movement faces its intended direction and selects configured locomotion',
      d.role === (keys.includes('Shift') ? 'sprint' : 'walk') &&
        d.clip === (keys.includes('Shift') ? 'FastMove' : 'Walking') &&
        dot > 0.97,
      { ...d, dot },
    );
    await keysUp(keys);
    await page.waitForTimeout(160);
    check(label + ' release returns to idle', (await sample()).clip === 'RestPose', await sample());
  }
  for (const [keys, label] of [
    [['w'], 'Forward'],
    [['s'], 'Backward'],
    [['a'], 'Left'],
    [['d'], 'Right'],
    [['w', 'd'], 'Forward-right diagonal'],
    [['s', 'a'], 'Backward-left diagonal'],
    [['w', 'Shift'], 'Sprint'],
  ])
    await movingKeys(keys, label);
  await page.evaluate(() => {
    window.s.setState({ gameplaySettings: { ...window.s.getState().gameplaySettings, cameraFixed: false } });
    const c = window.renderState().camera;
    c.rotation.set(0, Math.PI / 2, 0);
  });
  await movingKeys(['w'], 'Rotated-camera forward');
  await keysDown(['w']);
  await page.waitForTimeout(160);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(160);
  const blurred = await sample();
  check(
    'Focus loss clears pressed input and locomotion',
    !blurred.moving.keys.w && blurred.clip === 'RestPose',
    blurred,
  );
  await keysUp(['w']);
  await movingKeys(['d'], 'Focus recovery');
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.waitForTimeout(100);
  check(
    'Exit restores authored transform and runtime pose',
    (await sample()).authored === original.authored && (await sample()).mode === '',
    await sample(),
  );
  await page.evaluate(() => {
    const s = window.s.getState();
    s.deleteObject('test-floor');
    s.togglePlay();
  });
  await page.waitForTimeout(1300);
  const falling = await sample();
  check(
    'No-ground falling chooses supported airborne fallback without walking',
    !falling.moving.grounded &&
      falling.moving.velocity[1] < -1 &&
      falling.role === 'fall' &&
      falling.clip === 'RestPose' &&
      falling.moving.intent.every((v) => v === 0),
    falling,
  );
  await page.screenshot({ path: 'artifacts/character-playback-review/runtime-falling.png' });
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.waitForTimeout(150);
  await preview('Walking');
  await stopPreview('Walking');
  const saved = await page.evaluate(() => {
    const s = window.s.getState();
    return JSON.stringify({ scenes: s.scenes, activeSceneId: s.activeSceneId, environment: s.environment });
  });
  await page.evaluate((json) => window.s.getState().loadProject(json), saved);
  await page.waitForTimeout(300);
  if (!(await page.getByRole('button', { name: 'Play Walking on probe-player', exact: true }).count()))
    await page.getByTestId('animation-folder-probe-player').click();
  await preview('Walking');
  check('Project save/load reconnects hierarchy preview', (await sample()).mode === 'hierarchy', await sample());
  await stopPreview('Walking');
  await page.reload();
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  await page.evaluate(async () => {
    window.s = window.useStore;
    window.s.setState({ showRecoveryModal: false });
    window.roots = (await import('/node_modules/.vite/deps/@react-three_fiber.js'))._roots;
    window.renderState = () => window.roots.get(document.querySelector('canvas'))?.store.getState();
    window.__STELLAR_ANIMATION_DEBUG__ = true;
  });
  await page.waitForFunction(() => window.renderState()?.scene.userData.modelAnimations?.['probe-player']);
  await page.getByTestId('animation-folder-probe-player').click();
  await preview('Walking');
  check('Browser reload restores actual hierarchy Play', (await sample()).mode === 'hierarchy', await sample());
  await stopPreview('Walking');
  await page.evaluate(() => window.s.getState().togglePlay());
  await page.waitForTimeout(1100);
  check(
    'Reloaded no-ground runtime remains independent of preview',
    (await sample()).clip === 'RestPose' && (await sample()).role === 'fall',
    await sample(),
  );
  check('No runtime browser errors', errors.length === 0, errors);
  fs.writeFileSync('artifacts/character-playback-review/after.json', JSON.stringify({ checks, errors }, null, 2));
} finally {
  await browser.close();
}
