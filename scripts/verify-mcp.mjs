import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from 'playwright';
import WebSocket from 'ws';

const browser = await chromium.launch({ channel: 'chrome' });
const client = new Client({ name: 'Stellar regression', version: '1' });
const errors = [];
const call = async (name, args = {}, rejection) => {
  const reply = await client.callTool({ name, arguments: args });
  const text = reply.content[0].text;
  if (rejection) {
    assert.ok(reply.isError, name + ' unexpectedly succeeded');
    assert.match(text, rejection);
    return;
  }
  assert.ok(!reply.isError, text);
  return JSON.parse(text);
};
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      cwd: tmpdir(),
      args: [fileURLToPath(new URL('../mcp/server.mjs', import.meta.url))],
    }),
  );
  const { tools } = await client.listTools();
  assert.equal(new Set(tools.map((tool) => tool.name)).size, 33);
  // Antigravity drops the entire tool if any nested array uses tuple-style items.
  const vectors = {};
  function checkSchema(name, node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'array') {
      assert.ok(node.items && !Array.isArray(node.items) && !node.prefixItems, name);
      if (node.items.type === 'number') {
        assert.equal(node.minItems, 3, name);
        assert.equal(node.maxItems, 3, name);
        vectors[name] = (vectors[name] ?? 0) + 1;
      }
    }
    for (const value of Object.values(node)) checkSchema(name, value);
  }
  for (const tool of tools) checkSchema(tool.name, tool.inputSchema);
  assert.deepEqual(vectors, { update_object: 3, place_asset: 1, save_event: 2, set_camera: 2 });
  console.log('PASS 33 tool schemas, eight fixed-length numeric vectors');
  assert.deepEqual(await call('list_sessions'), []);
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('http://127.0.0.1:3002/');
  await p.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  const button = (name) => p.getByRole('button', { name, exact: true });
  await button('Agents').click();
  const pair = async (access, code = null) => {
    code ??= (await call('pair_editor')).code;
    await p.getByLabel('Pairing code').fill(code);
    const selector = p.getByLabel('Agent access');
    if ((await selector.inputValue()) !== access) await selector.selectOption(access);
    await button('Pair agent').click();
    await p.getByText('Stellar regression · ' + access, { exact: true }).waitFor();
    const [{ session, scene }] = await call('list_sessions');
    return { session, scene };
  };
  const { code } = await call('pair_editor');
  const [port, secret] = code.split('.');
  const denied = (origin) =>
    new Promise((resolve, reject) => {
      const socket = new WebSocket('ws://127.0.0.1:' + port, { origin });
      socket.on('open', () => socket.send(JSON.stringify({ secret })));
      socket.on('message', () => reject(Error('Unexpected pairing')));
      socket.on('error', (e) => (/401|403/.test(e.message) ? resolve() : reject(e)));
      socket.on('close', (status) =>
        status === 4001 ? resolve() : reject(Error('Unexpected close ' + status)),
      );
    });
  await denied('https://example.org');
  let target = await pair('Read only', code);
  await denied('http://127.0.0.1:3002');
  const inspect = () => call('inspect_scene', target);
  const edit = async (tool, params, rejection) =>
    call(tool, { ...target, revision: (await inspect()).revision, ...params }, rejection);
  await edit('create_object', { kind: 'box' }, /Read-only/);
  const search = (args = {}) => call('search_assets', { ...target, ...args });
  const gameplay = () => call('inspect_gameplay', target);
  assert.equal((await gameplay()).players.length, 0);
  await edit('set_variable', { key: 'points', value: 0 }, /Read-only/);
  await call('read_script', { ...target, id: 'logic' }, /script access/);
  const simulation = (args = {}) => call('inspect_simulation', { ...target, ...args });
  assert.equal((await simulation()).state, 'stopped');
  await edit('start_simulation', {}, /simulation control/);
  await call('simulation_logs', { ...target, runId: crypto.randomUUID() }, /diagnostics/);
  const empty = await search();
  assert.equal(empty.total, 0);
  await edit('save_prefab', { id: 'obj_1' }, /Read-only/);
  await edit('place_asset', { assetId: 'brick_wall' }, /Read-only/);
  await edit('apply_material', { id: 'obj_1', assetId: 'sample' }, /Read-only/);
  await button('Disconnect').click();
  await call('inspect_scene', target, /unavailable/);
  console.log('PASS stdio, discovery, origin, invalid pairing, read only, disconnect');
  target = await pair('Edit scene');
  await edit('start_simulation', {}, /simulation control/);
  await call('capture_viewport', target, /image sharing/);
  await edit('frame_object', { id: 'obj_1' }, /camera control/);
  await button('Disconnect').click();
  await p.getByLabel('Agent access').selectOption('Edit scene');
  await p.getByLabel('Share viewport images').check();
  await p.getByLabel('Allow editor camera control').check();
  await p.getByLabel('Allow simulation control').check();
  await p.getByLabel('Share runtime warnings and errors').check();
  target = await pair('Edit scene');
  const initialView = await call('inspect_camera', target);
  await edit('set_camera', { position: [1, 1, 1], target: [1, 1, 1] }, /camera limits/);
  const framed = await edit('frame_object', { id: 'obj_1' });
  assert.notDeepEqual(framed.camera.position, initialView.camera.position);
  const shot = await client.callTool({ name: 'capture_viewport', arguments: { ...target, maxSize: 512 } });
  assert.equal(shot.content[1].mimeType, 'image/jpeg');
  assert.equal(Math.max(...['width', 'height'].map((k) => JSON.parse(shot.content[0].text)[k])), 512);
  const restored = await edit('restore_camera');
  restored.camera.position.forEach((v, i) => assert.ok(Math.abs(v - initialView.camera.position[i]) < 1e-5));
  console.log('PASS viewport permissions, framing, image and restoration');
  await p.getByTitle('Start Physics & Logic Simulation').click();
  const manual = await simulation();
  await edit('frame_object', { id: 'obj_1' }, /Stop playback/);
  const liveView = await call('capture_viewport', { ...target, maxSize: 384 });
  assert.equal(liveView.runId, manual.runId);
  assert.equal(manual.owned, false);
  await call('stop_simulation', { ...target, runId: manual.runId }, /user-owned/);
  await p.getByTitle('Stop Simulation').click();
  await edit('set_variable', { key: 'probe', value: 0 });
  const trial = await edit('save_event', {
    name: 'Probe',
    triggerType: 'on_level_start',
    actions: [
      { type: 'set_variable', key: 'probe', value: 1 },
      { type: 'toggle_visibility', targetId: 'obj_2', visible: false },
    ],
  });
  await edit('update_object', { id: 'obj_1', position: [0, 50, 0] });
  const baseline = await inspect();
  const start = await edit('start_simulation', {});
  assert.ok(start.owned);
  const run = { ...target, runId: start.runId };
  await edit('start_simulation', {}, /already active/);
  const body = () => simulation({ objectId: 'obj_1' });
  let current;
  for (let i = 0; i < 80; i++) {
    current = await body();
    if (current.physics?.steps > 1 && current.physics.bodies.length) break;
    await p.waitForTimeout(100);
  }
  assert.ok(current.physics.bodies[0].velocity[1] < 0);
  assert.equal((await gameplay()).variables.probe, 1);
  await call('pause_simulation', run);
  await p.getByTitle('Resume Simulation (P)').waitFor();
  const paused = await body();
  await p.waitForTimeout(250);
  assert.deepEqual((await body()).physics, paused.physics);
  await edit('set_variable', { key: 'probe', value: 7 }, /playback/);
  await p.evaluate(() => {
    console.warn('test warning');
    console.error('test diagnostic');
  });
  const messages = await call('simulation_logs', { ...run, level: 'error' });
  assert.ok(messages.entries.some((e) => e.message === 'test diagnostic'));
  assert.ok(messages.entries.every((e) => e.level === 'error'));
  const file = p.waitForEvent('download');
  await p.evaluate(() => window.useStore.getState().saveProject());
  const project = JSON.parse(await readFile(await (await file).path(), 'utf8'));
  assert.equal(project.gameVariables.probe, 0);
  assert.notEqual(project.scenes[project.activeSceneId].objects.find((o) => o.id === 'obj_2').visible, false);
  await call('resume_simulation', run);
  await p.waitForTimeout(400);
  assert.ok((await body()).physics.steps > paused.physics.steps);
  await call('stop_simulation', run);
  assert.equal((await gameplay()).variables.probe, 0);
  assert.deepEqual((await inspect()).objects, baseline.objects);
  await p.evaluate(() => window.useStore.getState().undo());
  assert.notEqual((await inspect()).objects.find((o) => o.id === 'obj_1').position[1], 50);
  await p.evaluate(() => window.useStore.getState().redo());
  assert.deepEqual((await inspect()).objects, baseline.objects);
  const nextRun = await edit('start_simulation', {});
  await call('stop_simulation', run, /Stale/);
  assert.equal(
    (await call('simulation_logs', { ...target, runId: nextRun.runId })).entries.some(
      (e) => e.message === 'test diagnostic',
    ),
    false,
  );
  await button('Disconnect').click();
  await p.getByTitle('Start Physics & Logic Simulation').waitFor();
  assert.equal(await p.getByLabel('Share runtime warnings and errors').isChecked(), false);
  target = await pair('Edit and delete');
  assert.deepEqual((await inspect()).objects, baseline.objects);
  await edit('delete_gameplay', { kind: 'event', id: trial.eventId });
  await edit('delete_gameplay', { kind: 'variable', id: 'probe' });
  await button('Disconnect').click();
  target = await pair('Edit scene');
  console.log('PASS live physics, ownership, pause/resume, logs, preview export, undo, restart, disconnect');
  await edit('delete_object', { id: 'obj_1', count: 1 }, /permission/);
  await edit('update_object', { id: 'starter_player', name: 'Blocked' }, /protected/);
  await edit('update_object', { id: 'obj_1', scale: [1, 0, 1] }, /range/);
  await edit('update_object', { id: 'obj_1', script: 'bad' }, /invalid|unrecognized/i);
  await edit('create_object', { kind: 'box', scene: 'wrong' }, /Wrong/);
  const second = await browser.newPage();
  try {
    await second.goto('http://127.0.0.1:3002/');
    await second.waitForFunction(() => window.useStore?.getState().hasHydrated);
    await second.getByRole('button', { name: 'Agents', exact: true }).click();
    await second.getByLabel('Pairing code').fill((await call('pair_editor')).code);
    await second.getByRole('button', { name: 'Pair agent' }).click();
    await second.getByText('Stellar regression · Read only', { exact: true }).waitFor();
    const sessions = await call('list_sessions');
    assert.equal(sessions.length, 2);
    const other = sessions.find((s) => s.session !== target.session);
    const original = await call('inspect_scene', { session: other.session, scene: other.scene });
    const shape = await edit('create_object', { kind: 'sphere' });
    assert.ok(
      !(await call('inspect_scene', { session: other.session, scene: other.scene })).objects.some(
        (o) => o.id === shape.object.id,
      ),
    );
    assert.equal(original.access, 'Read only');
    await second.getByRole('button', { name: 'Disconnect' }).click();
    console.log('PASS independent paired editor sessions');
  } finally {
    await second.close();
  }
  // Import real binaries through the Content Browser. The synthetic material and
  // script exercise categories without depending on externally hosted files.
  const prior = (await search()).revision;
  await p.locator('#asset-upload').setInputFiles(['public/brick+wall+3d+model.glb', 'public/SEA FOAM 2.jpg']);
  await p.getByText('SEA FOAM 2.jpg', { exact: true }).waitFor();
  await p.getByText('brick+wall+3d+model.glb', { exact: true }).waitFor();
  await p.evaluate(() => {
    const assets = window.useAssetStore.getState();
    assets.addAsset({
      id: 'sample',
      name: 'Paint',
      type: 'material',
      material: { color: '#ffaa44', roughness: 0.4 },
    });
    assets.addAsset({ id: 'logic', name: 'Controller', type: 'script', content: '// private source' });
  });
  await edit('place_asset', { assetId: 'sample', revision: prior }, /Stale/);
  await edit('place_asset', { assetId: 'brick_wall' }, /Missing/);
  await edit('place_asset', { assetId: 'logic' }, /Only project/);
  const script = await call('inspect_asset', { ...target, assetId: 'logic' });
  assert.ok(!JSON.stringify(script).includes('private source'));
  const model = (await search({ query: 'BRICK', category: 'Models' })).assets[0];
  const texture = (await search({ category: 'Textures' })).assets[0];
  const wall = await edit('place_asset', { assetId: model.assetId, parentId: 'obj_1', position: [1, 0, 0] });
  assert.equal(wall.object.assetId, model.assetId);
  assert.equal(wall.object.parentId, 'obj_1');
  await edit('apply_material', { id: wall.object.id, assetId: 'sample' }, /mesh/);
  const painted = await edit('apply_material', { id: 'obj_1', assetId: 'sample' });
  assert.equal(painted.object.material.color, '#ffaa44');
  await edit('apply_material', { id: 'obj_1', assetId: texture.assetId });
  const mapped = await edit('apply_material', { id: 'obj_1', assetId: texture.assetId, slot: 'normal' });
  assert.equal(mapped.object.material.normalAssetId, texture.assetId);
  await p.evaluate(() => window.useStore.getState().undo());
  const source = (await inspect()).objects.find((o) => o.id === 'obj_1');
  assert.equal(source.material.baseAssetId, texture.assetId);
  assert.equal(source.material.normalAssetId, undefined);
  const saved = await edit('save_prefab', { id: 'obj_1' });
  const ref = { assetId: saved.prefab.assetId, prefabSceneId: saved.prefab.prefabSceneId };
  assert.equal((await search({ category: 'Prefabs' })).total, 1);
  const tree = await call('inspect_asset', { ...target, ...ref });
  assert.equal(tree.total, 2);
  assert.equal(tree.nodes[1].assetId, model.assetId);
  assert.ok(!JSON.stringify(tree).includes('blob:'));
  await edit('place_asset', { ...ref, prefabSceneId: 'wrong' }, /Missing/);
  const clone = await edit('place_asset', { ...ref, position: [3, 1, 0] });
  assert.ok(
    (await inspect()).objects.some(
      (o) => o.parentId === clone.object.id && o.assetId === model.assetId && o.id !== wall.object.id,
    ),
  );
  await p.evaluate(() => window.useStore.getState().undo());
  assert.ok(
    !(await inspect()).objects.some((o) => o.id === clone.object.id || o.parentId === clone.object.id),
  );
  assert.equal((await search({ category: 'Prefabs' })).total, 1);
  console.log('PASS project search, GLB, materials, maps, prefab copy, undo and permission checks');
  await edit('save_script', { name: 'Denied.lua', source: '-- denied' }, /script access/);
  await call('read_script', { ...target, id: 'logic' }, /script access/);
  assert.ok(!JSON.stringify(await gameplay()).includes('private source'));
  await edit('configure_player', { playerId: 'obj_2', walkSpeed: 4 }, /Starter Player/);
  await p.evaluate(() => {
    const s = window.useStore.getState();
    s.addObject({
      ...s.objects.find((o) => o.id === 'obj_2'),
      id: 'runner',
      name: 'Runner',
      parentId: 'starter_player',
      characterActions: { sprintEnabled: true, orientationOffset: 45 },
    });
    s.selectObject('runner');
  });
  await edit('configure_player', {
    playerId: 'runner',
    walkSpeed: 0,
    runSpeed: 12,
    jumpPower: 8,
    abilities: { dashEnabled: true, doubleJump: true },
  });
  for (const [label, value] of [
    ['Walk Speed', '0'],
    ['Run Speed', '12'],
    ['Jump Power', '8'],
  ]) {
    assert.equal(await p.getByLabel(label, { exact: true }).inputValue(), value);
  }
  assert.ok(await p.getByRole('checkbox', { name: /Double Jump/ }).isChecked());
  assert.equal(
    await p.evaluate(
      () =>
        window.useStore.getState().objects.find((o) => o.id === 'runner').characterActions.orientationOffset,
    ),
    45,
  );
  await edit('configure_player', { playerId: 'runner', jumpPower: -5 }, /invalid|small/i);
  await edit('configure_gameplay', { settings: { fov: 68, showCrosshair: false } });
  assert.equal((await gameplay()).settings.fov, 68);
  const oldRevision = (await gameplay()).revision;
  await edit('set_variable', { key: 'ready', value: false });
  await edit('set_variable', { key: 'ready', value: true, revision: oldRevision }, /Stale/);
  await edit('set_variable', { key: 'ready', value: 1 }, /type mismatch/);
  await edit('set_variable', { key: '__proto__', value: false }, /invalid|reserved/i);
  await edit('set_variable', { key: 'score', value: 0 });
  const { quest } = await edit('save_quest', {
    title: 'Checkpoint',
    objectives: [{ type: 'reach_area', description: 'Visit', targetName: 'Gate', targetCount: 1 }],
  });
  const q = await edit('save_quest', { id: quest.id, rewardXp: 55 });
  assert.deepEqual(q.quest.objectives, quest.objectives);
  const event = await edit('save_event', {
    name: 'Activate',
    triggerType: 'on_variable_changed',
    triggerTargetId: 'ready',
    actions: [
      { type: 'set_variable', key: 'score', value: 5 },
      { type: 'complete_objective', questId: quest.id, objectiveId: quest.objectives[0].id },
    ],
  });
  await edit('save_event', { id: event.eventId, name: 'Activate gate' });
  await edit(
    'save_event',
    {
      name: 'Cycle',
      triggerType: 'on_variable_changed',
      triggerTargetId: 'score',
      actions: [{ type: 'set_variable', key: 'ready', value: true }],
    },
    /Recursive/,
  );
  await edit(
    'save_event',
    {
      name: 'Invalid',
      triggerType: 'on_level_start',
      actions: [{ type: 'toggle_visibility', targetId: 'starter_player', visible: false }],
    },
    /protected/,
  );
  await edit('delete_gameplay', { kind: 'event', id: event.eventId }, /permission/);
  assert.equal((await gameplay()).events.find((e) => e.id === event.eventId).name, 'Activate gate');
  console.log(
    'PASS player inspector, gameplay settings, scripts disabled, quest editing, types, cycle protection',
  );
  const stale = (await inspect()).revision;
  const {
    object: { id },
  } = await edit('create_object', { kind: 'box' });
  await edit('update_object', { id, revision: stale, name: 'late' }, /Stale/);
  const patch = { id, name: 'Agent Box', position: [2, 3, 4], rotation: [0, 1, 0], scale: [2, 1, 1] };
  await edit('update_object', patch);
  const read = () => p.evaluate((id) => window.useStore.getState().objects.find((o) => o.id === id), id);
  for (const [k, v] of Object.entries(patch)) assert.deepEqual((await read())[k], v);
  await p.evaluate(() => window.useStore.getState().undo());
  assert.notEqual((await read()).name, patch.name);
  await p.evaluate(() => window.useStore.getState().redo());
  assert.equal((await read()).name, patch.name);
  const group = (await edit('create_object', { kind: 'group' })).object.id;
  await edit('parent_object', { id, parentId: group });
  assert.equal((await read()).parentId, group);
  await edit('parent_object', { id: group, parentId: id }, /cycle/);
  const copy = (await edit('duplicate_object', { id: group })).object.id;
  assert.ok((await inspect()).objects.some((o) => o.parentId === copy));
  await edit('parent_object', { id, parentId: null });
  assert.equal((await read()).parentId, null);
  await p.evaluate((id) => window.useStore.getState().updateObject(id, { locked: true }), id);
  await edit('update_object', { id, name: 'blocked' }, /Locked/);
  await p.evaluate(() => window.useStore.getState().togglePlay());
  await edit('create_object', { kind: 'sphere' }, /playback/);
  await p.evaluate(() => window.useStore.getState().stopPlay());
  console.log('PASS transforms, undo/redo, stale writes, hierarchy, duplicate, locks, simulation guard');
  await button('Disconnect').click();
  target = await pair('Edit and delete');
  await edit('save_event', {
    name: 'Arrival',
    triggerType: 'on_level_start',
    actions: [{ type: 'set_variable', key: 'ready', value: true }],
  });
  await edit('save_event', {
    name: 'Reward',
    triggerType: 'on_quest_complete',
    triggerTargetId: quest.id,
    actions: [{ type: 'set_variable', key: 'score', value: 50 }],
  });
  await p.evaluate(() => window.useStore.getState().togglePlay());
  const played = await gameplay();
  assert.equal(played.variables.score, 50);
  assert.equal(played.quests.find((item) => item.id === quest.id).status, 'completed');
  await edit('set_variable', { key: 'ready', value: false }, /playback/);
  await p.evaluate(() => window.useStore.getState().stopPlay());
  for (const name of ['Arrival', 'Reward']) {
    const entry = played.events.find((item) => item.name === name);
    await edit('delete_gameplay', { kind: 'event', id: entry.id });
  }
  console.log('PASS level start, variable trigger, objective completion, quest reward');
  await edit('delete_gameplay', { kind: 'variable', id: 'ready' }, /Referenced/);
  await edit('delete_gameplay', { kind: 'quest', id: quest.id }, /Referenced/);
  await edit('delete_gameplay', { kind: 'event', id: event.eventId });
  await edit('delete_gameplay', { kind: 'quest', id: quest.id });
  await edit('delete_gameplay', { kind: 'variable', id: 'ready' });
  assert.equal((await gameplay()).variables.ready, undefined);
  console.log('PASS gameplay deletion and reference protection');
  await edit('delete_object', { id: copy, count: 1 }, /size mismatch/);
  assert.equal((await edit('delete_object', { id: copy, count: 2 })).deleted.length, 2);
  assert.ok(!(await inspect()).objects.some((o) => o.id === copy || o.parentId === copy));
  await p.evaluate(() => window.useStore.getState().undo());
  assert.ok((await inspect()).objects.some((o) => o.parentId === copy));
  await button('Disconnect').click();
  await p.getByLabel('Agent access').selectOption('Edit scene');
  await p.getByLabel('Allow script reading and writing').check();
  target = await pair('Edit scene');
  const scriptId = (await edit('save_script', { name: 'Checkpoint.lua', source: '-- checkpoint' })).scriptId;
  await edit('save_script', { id: scriptId, source: '-- updated' });
  assert.equal((await call('read_script', { ...target, id: scriptId })).source, '-- updated');
  assert.equal((await call('read_script', { ...target, id: 'logic' })).source, '// private source');
  await button('Disconnect').click();
  assert.equal(await p.getByLabel('Share script source').isChecked(), false);
  target = await pair('Read only');
  await call('read_script', { ...target, id: scriptId }, /script access/);
  console.log('PASS script opt-in, update, source read and revocation');
  await p.evaluate(() => window.useStore.getState().createNewScene('Separate'));
  await p.getByLabel('Pairing code').waitFor();
  assert.deepEqual(await call('list_sessions'), []);
  assert.deepEqual(errors, []);
  console.log('PASS subtree deletion, undo, cross-scene revocation');
  await p.close();
  // Use separate storage for both the original project and the reopened export.
  await verifyProjectRoundTrip();
} finally {
  await client.close();
  await browser.close();
}

async function verifyProjectRoundTrip() {
  const { code } = await call('pair_editor');

  async function open() {
    const p = await browser.newPage({ viewport: { width: 1650, height: 960 } });
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(18000);
    await p.goto('http://127.0.0.1:3002/');
    await p.locator('canvas').first().waitFor();
    return p;
  }
  let p = await open();
  async function pair(page, key, access) {
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    await page.getByLabel('Pairing code').fill(key);
    await page.getByLabel('Agent access').selectOption(access);
    await page.getByLabel('Share viewport images').check();
    await page.getByLabel('Allow editor camera control').check();
    await page.getByLabel('Allow simulation control').check();
    await page.getByLabel('Share runtime warnings and errors').check();
    await page.getByRole('button', { name: 'Pair agent' }).click();
    await page.getByRole('button', { name: 'Disconnect' }).waitFor();
    await page.getByLabel('Close agent panel').click();
    const sessions = await call('list_sessions');
    if (sessions.length !== 1) throw Error('Unexpected sessions');
    const { scene, session } = sessions[0];
    return { scene, session };
  }
  let target = await pair(p, code, 'Edit scene');
  const inspect = () => call('inspect_scene', target);

  const edit = async (tool, args = {}) =>
    call(tool, { ...target, revision: (await inspect()).revision, ...args });
  const checkSim = () => call('inspect_simulation', { ...target, objectId: 'obj_1' });
  const game = () => call('inspect_gameplay', target);

  const capture = async (file) => {
    const result = await client.callTool({
      name: 'capture_viewport',
      arguments: { ...target, maxSize: 800 },
    });
    const img = result.content.find((c) => c.type === 'image');
    if (!img) throw Error(JSON.stringify(result.content).slice(0, 200));
    const counts = await p.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + data)).blob());
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const { data: rgba } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      const sums = [0, 0];
      for (let y = Math.floor(bitmap.height * 0.32); y < bitmap.height * 0.78; y++)
        for (let x = 0; x < bitmap.width; x++) {
          // The blue physics cube falls between the beacons at x = 0.
          // Ignore its center lane regardless of when the client pauses.
          if (Math.abs(x - bitmap.width / 2) < bitmap.width * 0.06) continue;
          const i = (y * bitmap.width + x) * 4;
          if (rgba[i + 2] - rgba[i] > 90 && rgba[i + 2] - rgba[i + 1] > 55)
            sums[Number(x >= bitmap.width / 2)]++;
        }
      return sums;
    }, img.data);
    console.log(file, counts);
    assert.ok(
      counts[0] > 500 && (file.endsWith('paused') ? counts[1] < 100 : counts[1] > 500),
      'Unexpected beacon pixels ' + counts,
    );
    return JSON.parse(result.content[0].text);
  };
  const marker = (await edit('create_object', { kind: 'torus' })).object.id;
  await edit('update_object', {
    id: marker,
    name: 'Relay beacon',
    position: [-2, 2, 0],
    scale: [1.4, 1.4, 1.4],
  });
  const { prefab } = await edit('save_prefab', { id: marker });
  const ref = { assetId: prefab.assetId, prefabSceneId: prefab.prefabSceneId };
  const twin = (await edit('place_asset', { ...ref, position: [2, 2, 0] })).object.id;
  await edit('update_object', { id: twin, name: 'Second beacon' });
  await edit('update_object', { id: 'obj_1', position: [0, 6, 0] });
  await edit('set_variable', { key: 'started', value: 0 });
  await edit('save_event', {
    name: 'Beacon start',
    triggerType: 'on_level_start',
    actions: [
      { type: 'set_variable', key: 'started', value: 1 },
      { type: 'toggle_visibility', targetId: twin, visible: false },
    ],
  });
  async function cycle(label) {
    const view = await inspect();
    assert.deepEqual(view.objects.find((o) => o.id === twin).position, [2, 2, 0]);
    assert.equal((await call('inspect_asset', { ...target, ...ref })).total, 1);
    assert.equal((await game()).variables.started, 0);
    await edit('set_camera', { position: [0, 3, 10], target: [0, 2.7, 0], fov: 50 });
    await capture(label + '-build');
    const begin = await edit('start_simulation');
    const run = { ...target, runId: begin.runId };
    let live;
    for (let i = 0; i < 60; i++) {
      live = await checkSim();
      if (live.physics?.steps > 4 && live.physics.bodies.length) break;
      await p.waitForTimeout(100);
    }
    assert.ok(live.physics?.steps > 4 && live.physics.bodies.length);
    assert.equal((await game()).variables.started, 1);
    assert.equal((await inspect()).objects.find((o) => o.id === twin).visible, false);
    await call('pause_simulation', run);
    const frozen = await checkSim();
    assert.equal((await capture(label + '-paused')).runId, begin.runId);
    assert.deepEqual((await checkSim()).physics, frozen.physics);
    await call('resume_simulation', run);
    await p.waitForTimeout(500);
    assert.ok((await checkSim()).physics.steps > frozen.physics.steps);
    const logs = await call('simulation_logs', { ...run, level: 'error' });
    assert.deepEqual(logs.entries, []);
    await call('stop_simulation', run);
    await capture(label + '-restored');
    await edit('restore_camera');
    assert.deepEqual((await inspect()).objects, view.objects);
    assert.equal((await game()).variables.started, 0);
    console.log('PASS', label, view.total, 'objects', live.physics.steps, 'steps', live.physics.bodies[0]);
  }
  await cycle('initial');
  const download = p.waitForEvent('download');
  await p.getByText('File', { exact: true }).first().click();
  await p.getByText('Save Project', { exact: true }).first().click();
  const project = await (await download).path();
  const bytes = await readFile(project);
  const old = target;
  await p.close();
  p = await open();
  await p.getByText('File', { exact: true }).first().click();
  await p
    .locator('input[accept*=".stellar"]')
    .first()
    .setInputFiles({ name: 'test.stellar', mimeType: 'application/json', buffer: bytes });
  await p.getByText('Second beacon', { exact: true }).first().waitFor();
  for (let i = 0; i < 30 && (await call('list_sessions')).length; i++) await p.waitForTimeout(100);
  assert.deepEqual(await call('list_sessions'), []);
  target = await pair(p, (await call('pair_editor')).code, 'Edit scene');
  assert.notEqual(old.session, target.session);
  await call('inspect_scene', old, /unavailable/);
  await cycle('reopened');
  assert.deepEqual(errors, []);
  console.log('PASS clean context project round trip, stale session denied');
}
