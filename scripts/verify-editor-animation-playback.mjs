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
const clips = [
  new THREE.AnimationClip('Bob', 2, [
    new THREE.VectorKeyframeTrack('RootBone.position', times, [0, 0, 0, 0, 1, 0, 0, 0, 0]),
  ]),
  new THREE.AnimationClip('Wave', 2, [
    new THREE.QuaternionKeyframeTrack('SwingBone.quaternion', times, [0, 0, 0, 1, ...q, 0, 0, 0, 1]),
  ]),
  new THREE.AnimationClip('Stretch', 2, [
    new THREE.VectorKeyframeTrack('RootBone.scale', times, [1, 1, 1, 1.4, 1.6, 1, 1, 1, 1]),
  ]),
];
const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
fs.mkdirSync('node_modules/.cache/animation-playback-review', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
process.on('uncaughtException', async (e) => {
  console.error(e);
  await browser.close();
  process.exit(1);
});
process.on('unhandledRejection', async (e) => {
  console.error(e);
  await browser.close();
  process.exit(1);
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.route('**/*.glb', async (r) => {
  await r.fulfill({ body: Buffer.from(bytes), contentType: 'model/gltf-binary' });
});
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text());
});
await page.goto(process.env.STELLAR_URL ?? 'http://127.0.0.1:3002/');
await page.waitForFunction(() => document.querySelector('canvas') && window.useStore?.getState().hasHydrated);
await page.evaluate(
  async (fixtureUrl) => {
    window.s = window.useStore;
    window.s.setState({ showRecoveryModal: false, isPlaying: false, isPaused: false, activeScriptId: null });
    window.s.getState().addObject({
      id: 'preview-rig',
      name: 'Playback Test Rig',
      type: 'gltf',
      url: fixtureUrl,
      position: [0, 1, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    window.s.getState().selectObject('preview-rig');
    window.s.getState().setWorkspaceMode('animation');
    window.previewScene = () => {
      let root = window.s.getState().activeClonedScene;
      while (root && !root.isScene) root = root.parent;
      return root;
    };
  },
  'data:model/gltf-binary;base64,' + Buffer.from(bytes).toString('base64'),
);
await page.waitForFunction(
  () =>
    window.s.getState().activeClonedScene?.userData.id === 'preview-rig' &&
    window.loadedAnimationsRegistry['preview-rig']?.length === 3,
  {},
  { timeout: 45000 },
);
await page.evaluate(() => {
  window.__STELLAR_ANIMATION_DEBUG__ = true;
});
const checks = [],
  errors = [];
page.on('pageerror', (e) => errors.push(e.message));
function check(name, pass, data) {
  checks.push({ name, pass, data });
  console.log(name, pass ? 'PASS' : JSON.stringify(data));
  if (!pass) throw Error(name);
}
async function transport(title) {
  await page.getByTitle(title, { exact: true }).evaluate((el) => el.click());
}
async function choose(name) {
  await page.getByText(name, { exact: true }).evaluate((el) => el.click());
  await page.waitForFunction((name) => window.previewScene()?.userData.editorAnimationPreview?.clip === name, name);
}
async function sample() {
  return page.evaluate(() => {
    const s = window.s.getState(),
      d = window.previewScene()?.userData.editorAnimationPreview,
      rig = s.activeClonedScene,
      bone = rig.getObjectByName('RootBone'),
      arm = rig.getObjectByName('SwingBone'),
      mesh = rig.getObjectByName('Body');
    let vertex;
    const v = bone.position.clone();
    mesh.getVertexPosition(0, v);
    mesh.localToWorld(v);
    vertex = v.toArray();
    return {
      clip: d?.clip,
      playing: s.isPlayingAnimation,
      frame: d?.frame,
      stateFrame: s.currentFrame,
      time: d?.time,
      speed: d?.speed,
      duration: d?.duration,
      updates: d?.updates,
      root: rig.uuid,
      position: bone.position.toArray(),
      rotation: arm.quaternion.toArray(),
      scale: bone.scale.toArray(),
      vertex,
      playhead: document.querySelector('[data-testid="animation-playhead"]')?.style.left,
    };
  });
}
async function playFrames() {
  const a = await sample();
  await transport('Play');
  await page.waitForFunction(
    (updates) => window.previewScene()?.userData.editorAnimationPreview?.updates > updates + 2,
    a.updates,
  );
  return { before: a, after: await sample() };
}
function moved(a, b) {
  return a.vertex.some((v, i) => Math.abs(v - b.vertex[i]) > 0.001);
}
for (const name of ['Bob', 'Wave', 'Stretch']) {
  await choose(name);
  await transport('Stop & Reset');
  const playing = await playFrames();
  check(
    name + ' Play advances playhead and visible skinned vertices',
    playing.after.frame !== playing.before.frame &&
      moved(playing.before, playing.after) &&
      playing.after.playhead !== playing.before.playhead,
    playing,
  );
  await transport('Pause');
  await page.waitForTimeout(250);
  const paused = await sample();
  await page.screenshot({ path: `node_modules/.cache/animation-playback-review/after-${name}-pose.png` });
  await page.waitForTimeout(350);
  const held = await sample();
  check(
    name + ' Pause freezes pose and retains time',
    !held.playing &&
      Math.abs(held.frame - paused.frame) < 1e-6 &&
      !moved(held, paused) &&
      Math.abs(held.stateFrame - held.frame) < 1e-6,
    { paused, held },
  );
  const resumed = await playFrames();
  check(
    name + ' Play resumes paused position',
    resumed.before.frame === held.frame && resumed.after.frame !== held.frame && moved(resumed.before, resumed.after),
    resumed,
  );
  await transport('Stop & Reset');
  await page.waitForTimeout(250);
  const stopped = await sample();
  check(
    name + ' Stop resets frame and pose',
    !stopped.playing &&
      stopped.frame === 0 &&
      stopped.stateFrame === 0 &&
      stopped.position.every((v) => v === 0) &&
      stopped.rotation.every((v, i) => v === (i === 3 ? 1 : 0)) &&
      stopped.scale.every((v) => v === 1),
    stopped,
  );
}
await choose('Bob');
await page.evaluate(() => window.s.getState().setCurrentFrame(15));
await page.waitForFunction(() => window.previewScene()?.userData.editorAnimationPreview?.frame === 15);
const fromSeek = await playFrames();
check(
  'Play starts at current seek position',
  fromSeek.before.frame === 15 && moved(fromSeek.before, fromSeek.after),
  fromSeek,
);
await transport('Pause');
await page.evaluate(() => (window.savedMixer = window.previewScene()?.userData.editorAnimationPreview.mixer));
for (let i = 0; i < 4; i++) {
  await playFrames();
  await transport('Pause');
}
check(
  'repeated Play/Pause reuses one mixer/action',
  await page.evaluate(() => {
    const d = window.previewScene()?.userData.editorAnimationPreview;
    return d.mixer === window.savedMixer && d.mixer.stats.actions.inUse === 1 && d.mixer.stats.actions.total === 1;
  }),
  await sample(),
);
await choose('Wave');
await playFrames();
await choose('Stretch');
await page.waitForTimeout(250);
check(
  'clip change replaces action cleanly while playing',
  await page.evaluate(() => {
    const d = window.previewScene()?.userData.editorAnimationPreview;
    return (
      d.action.getClip().name === 'Stretch' && d.mixer.stats.actions.inUse === 1 && d.mixer.stats.actions.total === 1
    );
  }),
  await sample(),
);
await transport('Stop & Reset');
await page
  .getByTitle('Clone this read-only animation to make it editable', { exact: true })
  .evaluate((el) => el.click());
await page.waitForFunction(() => window.previewScene()?.userData.editorAnimationPreview?.clip === 'Stretch_EDIT');
const customPlayed = await playFrames();
check('editable cloned clip visibly animates', moved(customPlayed.before, customPlayed.after), customPlayed);
await transport('Pause');
await transport('Stop & Reset');
await page.evaluate(() => window.s.getState().togglePlay());
await page.waitForTimeout(400);
await page.evaluate(() => window.s.getState().stopPlay());
await page.waitForTimeout(400);
await choose('Bob');
const afterTest = await playFrames();
check('playback survives Test Mode enter/exit', moved(afterTest.before, afterTest.after), afterTest);
await transport('Stop & Reset');
const saved = await page.evaluate(() => {
  const s = window.s.getState();
  return JSON.stringify({ scenes: s.scenes, activeSceneId: s.activeSceneId, environment: s.environment });
});
await page.evaluate((json) => {
  window.oldCanvas = document.querySelector('canvas');
  window.s.getState().loadProject(json);
  window.s.getState().selectObject('preview-rig');
  window.s.getState().setWorkspaceMode('animation');
}, saved);
await page.waitForFunction(() => document.querySelector('canvas') !== window.oldCanvas);
await page.waitForFunction(
  () => window.s.getState().activeClonedScene?.userData.id === 'preview-rig' && window.previewScene(),
);
await page.evaluate(() => (window.__STELLAR_ANIMATION_DEBUG__ = true));
await choose('Wave');
const afterLoad = await playFrames();
check('project load reconnects to correct new rig', moved(afterLoad.before, afterLoad.after), afterLoad);
await transport('Stop & Reset');
await page.reload();
await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
await page.evaluate(async (fixtureUrl) => {
  window.s = window.useStore;
  window.s.setState({ showRecoveryModal: false, isPlaying: false, isPaused: false });
  window.s.getState().selectObject('preview-rig');
  window.s.getState().setWorkspaceMode('animation');
  window.previewScene = () => {
    let root = window.s.getState().activeClonedScene;
    while (root && !root.isScene) root = root.parent;
    return root;
  };
  window.__STELLAR_ANIMATION_DEBUG__ = true;
});
await page.waitForFunction(
  () => window.s.getState().activeClonedScene?.userData.id === 'preview-rig' && window.previewScene(),
);
await choose('Stretch');
const afterReload = await playFrames();
check('browser reload restores loaded clips and playback', moved(afterReload.before, afterReload.after), afterReload);
await transport('Stop & Reset');
await choose('Stretch_EDIT');
const restoredCustom = await playFrames();
check(
  'persisted editable clip visibly animates after reload',
  moved(restoredCustom.before, restoredCustom.after),
  restoredCustom,
);
await transport('Stop & Reset');
check('no browser errors', errors.length === 0, errors);
fs.writeFileSync('node_modules/.cache/animation-playback-review/after.json', JSON.stringify({ checks, errors }, null, 2));
await browser.close();
