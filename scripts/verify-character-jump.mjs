import fs from 'node:fs';
import { chromium } from 'playwright';
// Uses a fresh Chrome context; all ground/ledge/landing fixtures stay isolated.
const asset = process.argv[2] ?? process.env.STELLAR_BLAIR_MODEL;
if (!asset) throw Error('Set STELLAR_BLAIR_MODEL to the local Blair GLB path.');
const bytes = fs.readFileSync(asset),
  out = 'artifacts/character-playback-review';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const checks = [],
  traces = {},
  errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:3002\//, socket => {
    const server = socket.connectToServer();
    server.onMessage(message => {
      const text = String(message);
      if (!text.includes('"type":"update"') && !text.includes('"type":"full-reload"')) socket.send(message);
    });
  });
  page.on('pageerror', (e) => {
    errors.push({ message: e.message, stack: e.stack, time: Date.now() });
    console.log('BROWSER ERROR', e.stack);
  });
  await page.route('**/__blair.glb', (r) => r.fulfill({ body: bytes, contentType: 'model/gltf-binary' }));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  await page.evaluate(async () => {
    window.s = window.useStore;
    const env = window.s.getState().environment;
    window.s.getState().loadProject(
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
          {
            id: 'blair',
            name: 'Bliar.glb',
            type: 'gltf',
            url: '/__blair.glb',
            position: [0, 2, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            parentId: 'starter_player',
            baseLocomotion: { idle: 'Idle_3', walk: 'Walking', run: 'RunFast', jump: 'Regular_Jump', fall: null },
            walkSpeed: 2.5,
            runSpeed: 10,
            jumpHeight: 15,
            characterActions: {
              autoJump: false, doubleJump: false, sprintEnabled: true, crouchEnabled: false,
              dashEnabled: false, dashDistance: 5, dashCooldown: 1, autoClimb: false,
            },
          },
          {
            id: 'temporary-floor',
            name: 'Isolated Test Floor',
            type: 'mesh',
            geometry: 'box',
            position: [0, -0.5, 0],
            rotation: [0, 0, 0],
            scale: [80, 1, 80],
            physics: 'fixed',
            material: { color: '#62737d' },
          },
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
    window.s.getState().setActivePlayerId('blair');
    window.s.getState().selectObject('blair');
    window.s.getState().setWorkspaceMode('level');
    window.roots = (await import('/node_modules/.vite/deps/@react-three_fiber.js'))._roots;
    window.rs = () => window.roots.get(document.querySelector('canvas'))?.store.getState();
    window.__STELLAR_ANIMATION_DEBUG__ = true;
  });
  await page.waitForFunction(
    () => window.rs()?.scene.userData.modelAnimations?.blair && window.loadedAnimationsRegistry?.blair?.length === 20,
    undefined, { timeout: 60000 },
  );
  await page.evaluate(() => {
    window.s.getState().setWorkspaceMode('level');
    const c = window.rs().camera;
    c.position.set(3, 4, 6);
    c.lookAt(0, 2.8, 0);
  });
  function check(name, pass, data) {
    checks.push({ name, pass, data });
    console.log(name, pass ? 'PASS' : JSON.stringify(data));
    if (!pass) throw Error(name);
  }
  await page.getByRole('button', { name: 'Animation Assignments', exact: true }).click();
  const dashAnimationAssignment = page.getByLabel('Animation assignment Dash / Dodge');
  await page.waitForFunction(() => window.useStore.getState().objects.find(o => o.id === 'blair')?.availableAnimations?.length === 20);
  await dashAnimationAssignment.selectOption('Roll_Dodge_3');
  await page.waitForFunction(() => window.useStore.getState().objects.find(o => o.id === 'blair')?.animationMap?.dash === 'Roll_Dodge_3');
  check('Animation Assignments exposes loaded clips and stores explicit action mappings',
    await page.evaluate(() => window.useStore.getState().objects.find(o => o.id === 'blair')?.animationMap?.dash === 'Roll_Dodge_3'));
  await dashAnimationAssignment.selectOption('');
  await page.waitForFunction(() => !window.useStore.getState().objects.find(o => o.id === 'blair')?.animationMap?.dash);
  check('Automatic clip matching can be restored by clearing an assignment',
    await page.evaluate(() => !window.useStore.getState().objects.find(o => o.id === 'blair')?.animationMap?.dash));
  check('Animation Assignments shows Blair’s in-place airborne hold fallback',
    (await page.getByText('Airborne hold: Regular_Jump').count()) === 1);
  check('Automatic action matching resolves Blair’s dodge and vault clips',
    (await page.getByText('Current: Roll_Dodge_3').count()) === 1 &&
      (await page.getByText('Current: Parkour_Vault_2').count()) === 1);
  await page.evaluate(() => {
    const s = window.s.getState();
    window.s.setState({ gameplaySettings: { ...s.gameplaySettings, cameraFixed: false }, workspaceMode: 'level' });
    const c = window.rs().camera;
    c.position.set(3, 4, 6);
    c.lookAt(0, 2, 0);
  });
  await page.waitForTimeout(120);
  const editorCameraMove = async (key) => {
    const before = await page.evaluate(() => window.rs().camera.position.toArray());
    await down([key]);
    await page.waitForTimeout(180);
    await up([key]);
    await page.waitForTimeout(80);
    const after = await page.evaluate(() => window.rs().camera.position.toArray());
    return { before, after, distance: Math.hypot(...after.map((value, i) => value - before[i])) };
  };
  const cameraControls = {};
  for (const key of ['w', 's', 'a', 'd', 'q', 'e']) cameraControls[key] = await editorCameraMove(key);
  check('Editor camera keeps W/S/A/D/Q/E navigation outside simulation',
    Object.values(cameraControls).every(result => result.distance > 0.05), cameraControls);
  const diagonalCamera = await page.evaluate(async () => {
    const c = window.rs().camera, before = c.position.clone();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 180));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 80));
    return c.position.distanceTo(before);
  });
  check('Combined editor camera movement remains active', diagonalCamera > 0.05, diagonalCamera);
  await page.evaluate(() => {
    const s = window.s.getState();
    window.s.setState({ gameplaySettings: { ...s.gameplaySettings, cameraFixed: true } });
    const c = window.rs().camera;
    c.position.set(3, 4, 6);
    c.lookAt(0, 2.8, 0);
  });
  const walkField = page.locator('div[title^="Base walking movement speed"] input');
  const runField = page.locator('div[title^="Sprint movement speed"] input');
  const jumpField = page.locator('div[title^="Legacy Jump Power units"] input');
  await walkField.fill('3.5');
  await page.waitForFunction(() => window.s.getState().objects.find(o => o.id === 'blair')?.walkSpeed === 3.5);
  await runField.fill('12');
  await page.waitForFunction(() => window.s.getState().objects.find(o => o.id === 'blair')?.runSpeed === 12);
  await jumpField.fill('10');
  await page.waitForFunction(() => window.s.getState().objects.find(o => o.id === 'blair')?.jumpHeight === 10);
  check('Player Properties inputs write all three values to the selected player',
    (await page.evaluate(() => {
      const p = window.s.getState().objects.find(o => o.id === 'blair');
      return p.walkSpeed === 3.5 && p.runSpeed === 12 && p.jumpHeight === 10;
    })),
    await page.evaluate(() => {
      const p = window.s.getState().objects.find(o => o.id === 'blair');
      return { walkSpeed: p.walkSpeed, runSpeed: p.runSpeed, jumpPower: p.jumpHeight };
    }));
  await walkField.fill('2.5');
  await runField.fill('10');
  await jumpField.fill('15');
  const read = () => {
    const rs = window.rs(),
      d = rs.scene.userData.modelAnimations.blair,
      m = rs.scene.userData.characterMovement,
      s = window.s.getState(),
      r = d.root,
      h = r.getObjectByName('Hips');
    let mesh;
    r.traverse((n) => {
      if (n.isSkinnedMesh && !mesh) mesh = n;
    });
    const v = h.position.clone();
    mesh.getVertexPosition(0, v);
    mesh.localToWorld(v);
    return {
      role: s.playerAnimationState,
      objectId: m?.objectId,
      event: s.playerAnimationEvent,
      clip: d.clip,
      time: d.time,
      mode: d.mode,
      weight: d.weight,
      speed: d.speed,
      position: m?.position,
      velocity: m?.velocity,
      walkSpeed: m?.walkSpeed,
      runSpeed: m?.runSpeed,
      jumpPower: m?.jumpPower,
      crouched: m?.crouched,
      capsuleHalfHeight: m?.capsuleHalfHeight,
      dashActive: m?.dashActive,
      dashSweep: m?.dashSweep,
      mantleActive: m?.mantleActive,
      autoJump: m?.autoJump,
      jumpCount: m?.jumpCount,
      grounded: m?.animationGrounded,
      phase: m?.phase,
      accepted: m?.jumpAccepted,
      landed: m?.landed,
      keys: m?.keys,
      hips: h.position.toArray(),
      vertex: v.toArray(),
      heading: m?.heading,
      actions: { ...d.mixer.stats.actions },
      playing: s.isPlaying,
    };
  };
  const readSource = read.toString();
  const sample = () => page.evaluate((source) => (0, eval)('(' + source + ')')(), readSource);
  async function trace(ms) {
    return page.evaluate(
      async ({ source, ms }) => {
        const sample = (0, eval)('(' + source + ')'),
          rows = [],
          end = performance.now() + ms;
        do {
          await new Promise(requestAnimationFrame);
          rows.push({ ...sample(), stamp: performance.now() });
        } while (performance.now() < end);
        return rows;
      },
      { source: readSource, ms },
    );
  }
  async function down(keys) {
    await page.evaluate(() => document.activeElement?.blur());
    for (const key of keys) await page.keyboard.down(key);
  }
  async function up(keys) {
    for (const key of keys) await page.keyboard.up(key);
  }
  async function idle() {
    await page.waitForFunction(() => {
      const d = window.rs()?.scene.userData.modelAnimations?.blair,
        m = window.rs()?.scene.userData.characterMovement;
      return m?.animationGrounded && d.clip === 'Idle_3';
    });
    await page.waitForTimeout(180);
  }
  async function addDirectionalObstacle(id, height, depth = 1, width = 2, distance = 1.25) {
    return page.evaluate(async ({ id, height, depth, width, distance }) => {
      const T = await import('/node_modules/.vite/deps/three.js');
      const state = window.s.getState();
      const body = window.rs().scene.userData.characterMovement.rigidBody;
      const p = body.translation();
      const direction = window.rs().camera.getWorldDirection(new T.Vector3());
      direction.y = 0;
      direction.normalize();
      const position = [p.x + direction.x * distance, height / 2, p.z + direction.z * distance];
      state.addObject({
        id, name: id, type: 'mesh', geometry: 'box', position,
        rotation: [0, Math.atan2(direction.x, direction.z), 0],
        scale: [width, height, depth], physics: 'fixed',
      });
      return { position, direction: direction.toArray() };
    }, { id, height, depth, width, distance });
  }
  async function jump(label, keys = [], hold = false) {
    await idle();
    const before = await sample();
    await down([...keys, 'Space']);
    const rows = await trace(2100);
    await up([...keys, 'Space']);
    await idle();
    // Include the observed settled result; a stationary landing can finish after
    // the fixed capture window, especially during software-rendered recording.
    rows.push(await sample());
    traces[label] = rows;
    const roles = rows.map((r) => r.role);
    const firstFall = roles.indexOf('fall');
    check(
      label + ': immediate accepted jump, one descent, landing and no restart',
      (roles.includes('jump') && firstFall > 0 && !roles.slice(firstFall).includes('jump') && roles.includes('idle')) ||
        (keys.length > 0 &&
          roles.includes(keys.includes('Shift') ? 'sprint' : 'walk') &&
          firstFall > 0 &&
          !roles.slice(firstFall).includes('jump')),
      { roles: [...new Set(roles)], first: rows[0], last: rows.at(-1) },
    );
    check(
      label + ': held key triggers once and at most two actions during blend',
      rows.filter((r) => r.accepted).length <= 1 &&
        Math.min(...rows.map((r) => r.event)) === before.event + 1 &&
        Math.max(...rows.map((r) => r.actions.inUse)) <= 2 &&
        rows.at(-1).event === before.event + 2,
      { accepted: rows.filter((r) => r.accepted).length, before: before.event, end: rows.at(-1).event },
    );
    const ascent = rows.filter((r) => r.clip === 'Regular_Jump' && r.time > 0.15 && r.weight > 0.99);
    check(
      label + ': runtime root travel stays physics-owned on repeated jumps',
      ascent.length > 0 && ascent.every((r) => Math.abs(r.hips[0] - 0.36353975534439087) < 0.01 && r.hips[1] < 97.1),
      ascent.map((r) => r.hips),
    );
    return rows;
  }
  await page.getByTestId('animation-folder-blair').click();
  for (const name of ['Regular_Jump', 'Jump_Run']) {
    await page.getByRole('button', { name: `Play ${name} on blair`, exact: true }).click();
    await page.waitForTimeout(150);
    const a = await sample();
    await page.waitForTimeout(150);
    const b = await sample();
    check(
      'Hierarchy still previews ' + name,
      !b.playing && b.mode === 'hierarchy' && a.vertex.some((x, i) => Math.abs(x - b.vertex[i]) > 0.005),
      { a, b },
    );
    await page.getByRole('button', { name: `Stop ${name} on blair`, exact: true }).click();
  }
  const authored = await page.evaluate(() => JSON.stringify(window.s.getState().objects.find((o) => o.id === 'blair')));
  await page.getByRole('button', { name: 'Simulate', exact: true }).click();
  await idle();
  const measureTravel = async (keys, duration = 800) => {
    await idle();
    const start = await sample();
    await down(keys);
    const rows = await trace(duration);
    await up(keys);
    const end = await sample();
    const distance = Math.hypot(end.position.x - start.position.x, end.position.z - start.position.z);
    return { start, end, distance, seconds: duration / 1000, measuredSpeed: distance / (duration / 1000), rows };
  };
  const meanControlVelocity = (rows, role, key) => {
    const stable = rows.slice(5, -5).filter((row) => row.keys?.[key] && row.role === role);
    return stable.reduce((sum, row) => sum + Math.hypot(row.velocity[0], row.velocity[2]), 0) / Math.max(1, stable.length);
  };
  await idle();
  const typingStart = await sample();
  await walkField.focus();
  await page.keyboard.down('w');
  await page.waitForTimeout(220);
  await page.keyboard.up('w');
  await page.evaluate(() => document.activeElement?.blur());
  const typingEnd = await sample();
  check('Gameplay movement does not consume W while a property input is focused',
    Math.hypot(typingEnd.position.x - typingStart.position.x, typingEnd.position.z - typingStart.position.z) < 0.05);
  const walkMeasurement = await measureTravel(['w']);
  const walkControllerSpeed = meanControlVelocity(walkMeasurement.rows, 'walk', 'w');
  check('Configured Walk Speed drives physical travel and animation pace',
    Math.abs(walkControllerSpeed - 2.5) < 0.35 && Math.abs(walkMeasurement.measuredSpeed - 2.5) < 0.8 &&
      walkMeasurement.rows.some(r => r.role === 'walk' && Math.abs(r.speed - 0.5) < 0.05),
    { expected: 2.5, measured: walkMeasurement.measuredSpeed,
      meanControllerSpeed: walkControllerSpeed,
      animationRates: [...new Set(walkMeasurement.rows.filter(r => r.role === 'walk').map(r => r.speed))] });
  const diagonalMeasurement = await measureTravel(['w', 'd']);
  const diagonalVelocityRows = diagonalMeasurement.rows.slice(5, -5)
    .filter(r => r.keys?.w && r.keys?.d && r.role === 'walk');
  const meanDiagonalVelocity = diagonalVelocityRows.reduce((sum, r) =>
    sum + Math.hypot(r.velocity[0], r.velocity[2]), 0) / Math.max(1, diagonalVelocityRows.length);
  check('Diagonal player input remains normalized to configured Walk Speed',
    meanDiagonalVelocity <= 2.7 && diagonalMeasurement.measuredSpeed <= 3.5,
    { expectedMaximum: 2.5, meanDiagonalVelocity, measuredTravelSpeed: diagonalMeasurement.measuredSpeed });
  const runMeasurement = await measureTravel(['w', 'Shift']);
  const runControllerSpeed = meanControlVelocity(runMeasurement.rows, 'sprint', 'w');
  check('Configured Run Speed drives enabled sprint travel and animation pace',
    Math.abs(runControllerSpeed - 10) < 1 && Math.abs(runMeasurement.measuredSpeed - 10) < 2 &&
      runMeasurement.rows.some(r => r.role === 'sprint' && Math.abs(r.speed - 1) < 0.05),
    { expected: 10, measured: runMeasurement.measuredSpeed,
      meanControllerSpeed: runControllerSpeed,
      animationRates: [...new Set(runMeasurement.rows.filter(r => r.role === 'sprint').map(r => r.speed))] });
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, sprintEnabled: false,
  } }));
  const disabledSprintMeasurement = await measureTravel(['w', 'Shift']);
  check('Disabled Sprint ignores Shift and keeps Walk Speed', Math.abs(disabledSprintMeasurement.measuredSpeed - 2.5) < 0.8,
    { expected: 2.5, measured: disabledSprintMeasurement.measuredSpeed });
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, sprintEnabled: true,
  } }));
  await page.evaluate(() => {
    window.s.getState().addObject({
      id: 'player-two', name: 'Player Two', type: 'mesh', geometry: 'box',
      position: [10, 2, 0], rotation: [0, 0, 0], scale: [1, 1, 1], parentId: 'starter_player',
      walkSpeed: 0, runSpeed: 1, jumpHeight: 5,
      characterActions: { autoJump: false, doubleJump: false, sprintEnabled: true, crouchEnabled: false },
    });
    window.s.getState().setActivePlayerId('player-two');
  });
  await page.waitForFunction(() => window.rs()?.scene.userData.characterMovement?.objectId === 'player-two');
  await page.waitForTimeout(500);
  const secondStart = await sample();
  await down(['w']);
  const secondRows = await trace(500);
  await up(['w']);
  const secondEnd = await sample();
  check('Active-player switching uses the second player’s independent zero walk speed',
    secondEnd.objectId === 'player-two' && Math.hypot(secondEnd.position.x - secondStart.position.x,
      secondEnd.position.z - secondStart.position.z) < 0.1,
    { start: secondStart.position, end: secondEnd.position, configuredWalk: secondEnd.walkSpeed });
  await page.evaluate(() => {
    window.s.getState().setActivePlayerId('blair');
    window.s.getState().deleteObject('player-two');
  });
  await page.waitForFunction(() => window.rs()?.scene.userData.characterMovement?.objectId === 'blair');
  await idle();
  await page.evaluate(() => window.s.getState().updateObject('blair', { walkSpeed: 4.5 }));
  const liveSpeedMeasurement = await measureTravel(['w']);
  check('Editing Walk Speed during simulation changes the next movement segment',
    Math.abs(liveSpeedMeasurement.measuredSpeed - 4.5) < 1,
    { expected: 4.5, measured: liveSpeedMeasurement.measuredSpeed });
  await page.evaluate(() => window.s.getState().updateObject('blair', { walkSpeed: 2.5 }));
  const measureJumpHeight = async (power) => {
    await idle();
    await page.evaluate((value) => window.s.getState().updateObject('blair', { jumpHeight: value }), power);
    const before = await sample();
    const launchWindowTime = await page.evaluate(() => performance.now());
    await down(['Space']);
    let rows;
    if (power === 10) {
      rows = await trace(180);
      await page.evaluate(() => window.s.getState().updateObject('blair', { jumpHeight: 5 }));
      rows.push(...await trace(1320));
    } else {
      rows = await trace(1500);
    }
    await up(['Space']);
    const apex = rows.reduce((best, row) => row.position.y > best.position.y ? row : best, rows[0]);
    const risingIndex = rows.findIndex((row) => row.velocity[1] > 0.1);
    const apexVelocityIndex = risingIndex < 0 ? -1 : rows.findIndex((row, index) =>
      index > risingIndex && row.velocity[1] <= 0.1 && rows[index - 1].velocity[1] > 0.1);
    await idle();
    return { power, beforeY: before.position.y, apexY: apex.position.y, rise: apex.position.y - before.position.y,
      apexTime: apexVelocityIndex >= 0 ? rows[apexVelocityIndex].stamp - rows[risingIndex].stamp : null,
      launchWindowTime,
      roles: [...new Set(rows.map(r => r.role))] };
  };
  const powerTen = await measureJumpHeight(10);
  const powerFive = await measureJumpHeight(5);
  check('Jump Power changes physical collider trajectory on subsequent jumps',
    powerTen.rise > powerFive.rise + 0.2 && powerTen.rise > 0.25 && powerFive.rise > 0.05,
    { powerTen, powerFive });
  await page.evaluate(() => window.s.getState().updateObject('blair', { jumpHeight: 15 }));
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await idle();
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, crouchEnabled: true,
  } }));
  const standingHalfHeight = (await sample()).capsuleHalfHeight;
  await down(['c']);
  const crouchTrace = await trace(220);
  await up(['c']);
  check('Crouch input shrinks the physics capsule and uses its pose fallback',
    crouchTrace.some(r => r.crouched && r.capsuleHalfHeight < standingHalfHeight) &&
      crouchTrace.some(r => r.role === 'crouch' || r.role === 'crouch_walk'),
    crouchTrace.at(-1));
  await page.evaluate(() => window.s.getState().addObject({
    id: 'test-crouch-roof', name: 'Crouch clearance roof', type: 'mesh', geometry: 'box',
    position: [0, 1.25, 0], rotation: [0, 0, 0], scale: [6, 0.2, 6], physics: 'fixed',
  }));
  await page.waitForTimeout(250);
  await down(['c']);
  await page.waitForTimeout(180);
  await up(['c']);
  const blockedStand = await sample();
  check('Crouch stays active when a roof blocks standing', blockedStand.crouched, blockedStand);
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, crouchEnabled: false,
  } }));
  await page.waitForTimeout(180);
  const disabledUnderRoof = await sample();
  check('Disabling Crouch under a roof does not force the capsule through it', disabledUnderRoof.crouched,
    disabledUnderRoof);
  await page.evaluate(() => window.s.getState().deleteObject('test-crouch-roof'));
  await page.waitForTimeout(250);
  await page.waitForFunction(() => !window.rs()?.scene.userData.characterMovement?.crouched);
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions,
    dashEnabled: true, dashDistance: 4, dashCooldown: 1,
  } }));
  await idle();
  const dashStart = await sample();
  await down(['q']);
  const dashRows = await trace(500);
  await up(['q']);
  const dashEnd = await sample();
  const dashDistance = Math.hypot(dashEnd.position.x - dashStart.position.x, dashEnd.position.z - dashStart.position.z);
  const dashActionClips = [...new Set(dashRows.filter(r => r.dashActive).map(r => r.clip))];
  check('Dash uses configured distance and held Q triggers once', dashDistance > 2.8 && dashDistance < 4.6 &&
    dashRows.filter(r => r.dashActive).length > 0 &&
      (dashActionClips.length === 0 || dashActionClips.includes('Roll_Dodge_3')),
    { dashDistance, dashActionClips, start: dashStart.position, end: dashEnd.position,
      samples: dashRows.filter(r => r.dashActive).length,
      path: dashRows.map(r => ({p:r.position,v:r.velocity,on:r.dashActive,q:r.keys?.q,sweep:r.dashSweep})) });
  const repeatedDashDistances = [];
  for (let trial = 0; trial < 2; trial++) {
    await page.waitForTimeout(1050);
    await page.evaluate(() => {
      const body = window.rs().scene.userData.characterMovement.rigidBody;
      body.setTranslation({ x: 0, y: 0, z: 0 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
    await idle();
    const start = await sample();
    await down(['q']);
    const rows = await trace(500);
    await up(['q']);
    const end = await sample();
    repeatedDashDistances.push({
      distance: Math.hypot(end.position.x - start.position.x, end.position.z - start.position.z),
      path: rows.map(r => ({p:r.position,on:r.dashActive,sweep:r.dashSweep})),
    });
  }
  check('Dash remains consistent across cooldown-separated activations',
    repeatedDashDistances.every(result => result.distance > 2.8 && result.distance < 4.6), repeatedDashDistances);
  await idle();
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await addDirectionalObstacle('test-dash-wall', 2, 0.2, 4, 0.9);
  await page.waitForTimeout(150);
  const blockedDashStart = await sample();
  await down(['q']);
  const blockedDashRows = await trace(350);
  await up(['q']);
  const blockedDashEnd = await sample();
  const blockedDashDistance = Math.hypot(blockedDashEnd.position.x - blockedDashStart.position.x,
    blockedDashEnd.position.z - blockedDashStart.position.z);
  check('Dash sweep stops at a wall instead of crossing it', blockedDashDistance < 0.8,
    { blockedDashDistance, samples: blockedDashRows.filter(r => r.dashActive).length });
  await page.evaluate(() => window.s.getState().deleteObject('test-dash-wall'));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, dashEnabled: false,
  } }));
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await idle();
  const disabledDashStart = await sample();
  await down(['q']);
  const disabledDashRows = await trace(250);
  await up(['q']);
  const disabledDashEnd = await sample();
  check('Disabled Dash ignores Q during simulation',
    !disabledDashRows.some(r => r.dashActive) &&
      Math.hypot(disabledDashEnd.position.x - disabledDashStart.position.x,
        disabledDashEnd.position.z - disabledDashStart.position.z) < 0.05);
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, doubleJump: true,
  } }));
  await idle();
  const doubleBefore = await sample();
  await down(['Space']);
  await page.waitForTimeout(250);
  await up(['Space']);
  await page.waitForTimeout(80);
  await down(['Space']);
  await page.waitForTimeout(100);
  await up(['Space']);
  const doubleRows = await trace(300);
  const doubleAfter = await sample();
  check('Double Jump grants one additional airborne launch', doubleAfter.event === doubleBefore.event + 2 &&
    doubleRows.some(r => r.jumpCount === 2), { before: doubleBefore.event, after: doubleAfter.event, counts: [...new Set(doubleRows.map(r => r.jumpCount))] });
  await idle();
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions,
    doubleJump: false, dashEnabled: false, autoJump: false,
  } }));
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await idle();
  const lowObstacle = await addDirectionalObstacle('test-low-auto-jump', 0.5);
  await page.waitForTimeout(150);
  await down(['w']);
  const disabledAutoJumpRows = await trace(650);
  await up(['w']);
  check('Disabled Auto Jump does not trigger at a low obstacle',
    !disabledAutoJumpRows.some(r => r.accepted));
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    window.s.getState().updateObject('blair', { characterActions: {
      ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, autoJump: true,
    } });
  });
  await idle();
  const autoJumpStart = await sample();
  await down(['w']);
  const autoJumpRows = await trace(1400);
  await up(['w']);
  const autoJumpEnd = await sample();
  check('Auto Jump clears a low obstacle once while actively moving',
    autoJumpEnd.event === autoJumpStart.event + 2 &&
      autoJumpRows.some(r => ['jump', 'fall'].includes(r.role)),
    { obstacle: lowObstacle, roles: [...new Set(autoJumpRows.map(r => r.role))],
      events: { start: autoJumpStart.event, end: autoJumpEnd.event },
      debug: autoJumpRows.slice(-8).map(r => ({position:r.position, grounded:r.grounded, probe:r.autoJump})) });
  await idle();
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    window.s.getState().deleteObject('test-low-auto-jump');
  });
  await page.waitForTimeout(200);
  const tallObstacle = await addDirectionalObstacle('test-tall-auto-jump', 3, 0.7);
  await page.waitForTimeout(150);
  await down(['w']);
  const tallWallRows = await trace(800);
  await up(['w']);
  check('Auto Jump does not repeatedly jump against a tall wall',
    !tallWallRows.some(r => r.accepted) && tallWallRows.every(r => r.position.y < 0.5),
    { obstacle: tallObstacle, roles: [...new Set(tallWallRows.map(r => r.role))] });
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    window.s.getState().deleteObject('test-tall-auto-jump');
    window.s.getState().updateObject('blair', { characterActions: {
      ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, autoJump: false, autoClimb: true,
    } });
  });
  await page.waitForTimeout(200);
  await addDirectionalObstacle('test-auto-climb-ledge', 0.5);
  await page.waitForTimeout(150);
  await down(['w']);
  const mantleRows = await trace(1000);
  await up(['w']);
  check('Auto-Climb traverses a reachable ledge with a collision-checked mantle',
    mantleRows.some(r => r.mantleActive && r.clip === 'Parkour_Vault_2') &&
      Math.max(...mantleRows.map(r => r.position.y)) > 0.45,
    { roles: [...new Set(mantleRows.map(r => r.role))],
      actionClips: [...new Set(mantleRows.filter(r => r.mantleActive).map(r => r.clip))],
      maxY: Math.max(...mantleRows.map(r => r.position.y)),
      mantles: mantleRows.filter(r => r.mantleActive).length });
  await page.evaluate(() => {
    window.s.getState().updateObject('blair', { characterActions: {
      ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, autoClimb: false,
    } });
    window.s.getState().deleteObject('test-auto-climb-ledge');
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => window.s.getState().updateObject('blair', { characterActions: {
    ...window.s.getState().objects.find(o => o.id === 'blair').characterActions, autoClimb: true,
  } }));
  const blockedLedge = await addDirectionalObstacle('test-blocked-climb-ledge', 0.5);
  await page.evaluate(({ position }) => window.s.getState().addObject({
    id: 'test-blocked-climb-roof', name: 'Blocked mantle ceiling', type: 'mesh', geometry: 'box',
    position: [position[0], 1.45, position[2]], rotation: [0, 0, 0], scale: [3, 0.2, 3], physics: 'fixed',
  }), blockedLedge);
  await page.waitForTimeout(150);
  await down(['w']);
  const blockedMantleRows = await trace(800);
  await up(['w']);
  check('Auto-Climb rejects a ledge with insufficient head clearance',
    !blockedMantleRows.some(r => r.mantleActive) && Math.max(...blockedMantleRows.map(r => r.position.y)) < 0.35,
    { maxY: Math.max(...blockedMantleRows.map(r => r.position.y)),
      mantles: blockedMantleRows.filter(r => r.mantleActive).length });
  await page.evaluate(() => {
    window.s.getState().deleteObject('test-blocked-climb-ledge');
    window.s.getState().deleteObject('test-blocked-climb-roof');
  });
  await page.waitForTimeout(200);
  await idle();
  await page.evaluate(() => {
    const body = window.rs().scene.userData.characterMovement.rigidBody;
    body.setTranslation({ x: 0, y: 0, z: 0 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    window.s.getState().updateObject('blair', { characterActions: {
      ...window.s.getState().objects.find(o => o.id === 'blair').characterActions,
      doubleJump: false, dashEnabled: false, dashDistance: 5, autoJump: false, autoClimb: false,
    } });
  });
  await page.waitForTimeout(200);
  await page.waitForTimeout(3200);
  check('Grounded no-input entry remains idle', (await sample()).role === 'idle', await sample());
  await jump('Idle jump');
  await jump('Walking jump', ['w']);
  await jump('Running jump', ['w', 'Shift']);
  // Repeated taps in the same airborne cycle must not restart an unaccepted takeoff.
  await idle();
  await down(['Space']);
  await page.waitForTimeout(100);
  await up(['Space']);
  for (let i = 0; i < 3; i++) {
    await down(['Space']);
    await page.waitForTimeout(40);
    await up(['Space']);
    await page.waitForTimeout(40);
  }
  const tapTrace = await trace(1500);
  traces['Rapid jump taps'] = tapTrace;
  check(
    'Rapid taps without double-jump never restart takeoff',
    Math.max(...tapTrace.map((r) => r.event)) - Math.min(...tapTrace.map((r) => r.event)) <= 1,
    tapTrace.map((r) => ({ role: r.role, event: r.event, time: r.time })),
  );
  await idle();
  await down(['Space', 'w']);
  await page.waitForTimeout(200);
  await up(['w', 'Space']);
  await down(['d']);
  const steer = await trace(350);
  await up(['d']);
  await idle();
  check(
    'Airborne steering keeps physics movement and heading responsive',
    steer.some((r) => Math.abs(r.velocity[0]) + Math.abs(r.velocity[2]) > 2) &&
      steer.some((r) => Math.abs(r.heading[1]) > 0.5),
    steer.at(-1),
  );
  // Capture a short real Blair jump sequence, with a browser-only diagnostic caption.
  await page.evaluate(() => {
    window.s.setState({ gameplaySettings: { ...window.s.getState().gameplaySettings, cameraFixed: false } });
    const m = window.rs().scene.userData.characterMovement.position,
      c = window.rs().camera;
    c.position.set(m.x + 3, m.y + 2, m.z + 5);
    c.lookAt(m.x, m.y + 1, m.z);
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'jump-proof';
    el.style.cssText =
      'position:fixed;left:280px;top:90px;z-index:9999;background:#101824dd;color:white;padding:10px 14px;font:14px monospace;border-radius:6px';
    document.body.append(el);
    window.proofTimer = setInterval(() => {
      const s = window.s.getState(),
        d = window.rs()?.scene.userData.modelAnimations?.blair;
      if (d) el.textContent = s.playerAnimationState.toUpperCase() + ' • ' + d.clip + ' • ' + d.time.toFixed(2) + 's';
    }, 50);
  });
  const cdp = await page.context().newCDPSession(page),
    frames = [];
  cdp.on('Page.screencastFrame', (e) => {
    frames.push({ time: e.metadata.timestamp, data: e.data });
    cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 75,
    maxWidth: 1280,
    maxHeight: 900,
    everyNthFrame: 1,
  });
  await page.waitForTimeout(300);
  await jump('Recorded idle jump');
  await page.waitForTimeout(500);
  await cdp.send('Page.stopScreencast');
  fs.writeFileSync(out + '/jump-recording-frames.json', JSON.stringify(frames));
  await page.evaluate(() => {
    clearInterval(window.proofTimer);
    document.getElementById('jump-proof').remove();
  });
  // Isolated ledge and short drop: no jump key, no takeoff animation.
  await page.evaluate(() => {
    const s = window.s.getState();
    s.updateObject('temporary-floor', { position: [0, -2, 0] });
    s.addObject({
      id: 'temporary-ledge',
      name: 'Isolated Test Ledge',
      type: 'mesh',
      geometry: 'box',
      position: [0, -0.25, 0],
      rotation: [0, 0, 0],
      scale: [4, 0.5, 4],
      physics: 'fixed',
    });
    const b = window.rs().scene.userData.characterMovement.rigidBody;
    b.setTranslation({ x: 0, y: 0.1, z: 0 }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  await idle();
  await down(['w']);
  const ledge = await trace(2000);
  await up(['w']);
  traces['Walk off ledge'] = ledge;
  check(
    'Walking off ledge falls and lands without jump takeoff',
    ledge.some((r) => r.role === 'fall') && !ledge.some((r) => r.role === 'jump') && ledge.some((r) => r.landed),
    ledge.map((r) => ({ role: r.role, y: r.position.y, event: r.event })),
  );
  await idle();
  await page.evaluate(() => window.s.getState().deleteObject('temporary-ledge'));
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const b = window.rs().scene.userData.characterMovement.rigidBody;
    b.setTranslation({ x: 0, y: 12, z: 0 }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
  });
  const drop = await trace(2600);
  traces['Long drop'] = drop;
  const falling = drop.filter((r) => r.role === 'fall');
  check(
    'Long drop holds a stable airborne pose and returns to idle',
    falling.length > 10 &&
      falling.some((r) => r.clip === 'Regular_Jump (airborne hold)' && r.time >= 0.99) &&
      falling.every((r) => r.clip !== 'Walking' && r.clip !== 'RunFast') &&
      drop.some((r) => r.role === 'idle'),
    { roles: [...new Set(drop.map((r) => r.role))], last: drop.at(-1) },
  );
  // Prove an optional assigned landing clip runs once without locking locomotion.
  await page.evaluate(async () => {
    const T = await import('/node_modules/.vite/deps/three.js'),
      h = window.rs().scene.userData.modelAnimations.blair.root.getObjectByName('Hips');
    window.loadedAnimationsRegistry.blair.push(
      new T.AnimationClip('Landing', 0.4, [
        new T.QuaternionKeyframeTrack(
          'Hips.quaternion',
          [0, 0.2, 0.4],
          [...h.quaternion.toArray(), 0, 0, 0, 1, ...h.quaternion.toArray()],
        ),
      ]),
    );
    window.s.getState().updateObject('blair', { animationMap: { land: 'Landing' } });
  });
  await idle();
  const idleLanding = await jump('Assigned landing from idle');
  check(
    'Assigned idle landing completes once and returns to idle',
    idleLanding.some((r) => r.role === 'land' && r.clip === 'Landing') && idleLanding.at(-1).role === 'idle',
  );
  const landWithInput = await jump('Assigned landing while moving', ['w']);
  check(
    'Assigned landing plays once while movement stays responsive',
    landWithInput.some(
      (r) => r.role === 'land' && r.clip === 'Landing' && Math.hypot(r.velocity[0], r.velocity[2]) > 2,
    ) && landWithInput.filter((r) => r.role === 'land').length < 20,
    { roles: [...new Set(landWithInput.map((r) => r.role))] },
  );
  await page.evaluate(() => {
    window.s.getState().updateObject('blair', { animationMap: undefined });
    const clips = window.loadedAnimationsRegistry.blair;
    const i = clips.findIndex((c) => c.name === 'Landing');
    if (i >= 0) clips.splice(i, 1);
  });
  await down(['w']);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await up(['w']);
  await idle();
  check('Focus loss clears movement', !(await sample()).keys.w, await sample());
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.waitForTimeout(120);
  check(
    'Exit restores authored player transforms and assignments',
    (await page.evaluate(() => JSON.stringify(window.s.getState().objects.find((o) => o.id === 'blair')))) === authored,
  );
  await page.evaluate(() => {
    window.s.getState().deleteObject('temporary-floor');
    window.s.getState().togglePlay();
  });
  const noGround = await trace(2500);
  traces['No ground'] = noGround;
  check(
    'No-ground runtime falls indefinitely without locomotion or takeoff',
    noGround.some((r) => r.role === 'fall') &&
      !noGround.some((r) => ['walk', 'sprint', 'jump'].includes(r.role)) &&
      noGround.at(-1).clip === 'Regular_Jump (airborne hold)' &&
      noGround.at(-1).velocity[1] < -1,
    noGround.at(-1),
  );
  await page.screenshot({ path: out + '/blair-no-ground.png' });
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.waitForTimeout(120);
  await page.getByRole('button', { name: 'Play Regular_Jump on blair', exact: true }).click();
  await page.waitForTimeout(120);
  check('Hierarchy preview survives repeated Simulate transitions', (await sample()).mode === 'hierarchy');
  await page.getByRole('button', { name: 'Stop Regular_Jump on blair', exact: true }).click();
  // Re-import the serialized scene and restore its isolated ground for another jump.
  await page.evaluate(() => {
    const s = window.s.getState();
    const json = JSON.stringify({ scenes: s.scenes, activeSceneId: s.activeSceneId, environment: s.environment });
    s.loadProject(json);
    s.addObject({
      id: 'temporary-floor',
      name: 'Isolated Test Floor',
      type: 'mesh',
      geometry: 'box',
      position: [0, -0.5, 0],
      rotation: [0, 0, 0],
      scale: [80, 1, 80],
      physics: 'fixed',
    });
    s.setActivePlayerId('blair');
    s.togglePlay();
  });
  await idle();
  await jump('Saved scene jump');
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.reload();
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  await page.evaluate(async () => {
    window.s = window.useStore;
    window.s.setState({ showRecoveryModal: false });
    window.roots = (await import('/node_modules/.vite/deps/@react-three_fiber.js'))._roots;
    window.rs = () => window.roots.get(document.querySelector('canvas'))?.store.getState();
    window.__STELLAR_ANIMATION_DEBUG__ = true;
  });
  await page.waitForFunction(() => window.s?.getState().objects.some(o => o.id === 'blair'));
  const reloadedSettings = await page.evaluate(() => {
    const player = window.s.getState().objects.find(o => o.id === 'blair');
    return { walkSpeed: player.walkSpeed, runSpeed: player.runSpeed, jumpPower: player.jumpHeight,
      actions: player.characterActions };
  });
  check('Configured locomotion and action settings survive browser reload',
    reloadedSettings.walkSpeed === 2.5 && reloadedSettings.runSpeed === 10 && reloadedSettings.jumpPower === 15 &&
      reloadedSettings.actions?.sprintEnabled === true && reloadedSettings.actions?.crouchEnabled === false,
    reloadedSettings);
  await page.waitForFunction(() => window.rs()?.scene.userData.modelAnimations?.blair);
  await page.getByTestId('animation-folder-blair').click();
  await page.getByRole('button', { name: 'Play Regular_Jump on blair', exact: true }).click();
  await page.waitForTimeout(150);
  check('Browser reload reconnects actual hierarchy preview', (await sample()).mode === 'hierarchy');
  await page.getByRole('button', { name: 'Simulate', exact: true }).click();
  await idle();
  await jump('Browser reload jump');
  await page.evaluate(() => window.s.getState().stopPlay());
  await page.waitForTimeout(120);
  await page.evaluate(() => {
    window.s.getState().updateObject('blair', { scale: [2, 1, 2] });
    window.s.getState().togglePlay();
  });
  await page.waitForTimeout(2400);
  await idle();
  check('Wide capsule detects its actual grounded foot', (await sample()).grounded, await sample());
  await jump('Wide capsule jump');
  check('No browser runtime errors', errors.length === 0, errors);
  const clips = await page.evaluate(() => window.loadedAnimationsRegistry?.blair?.map((clip) => clip.name) ?? []);
  fs.writeFileSync(out + '/jump-after.json', JSON.stringify({ asset, clips, checks, traces, errors }, null, 2));
} finally {
  fs.writeFileSync(out + '/jump-check-progress.json', JSON.stringify({ checks, traces, errors }, null, 2));
  await browser.close();
}
