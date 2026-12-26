import fs from 'node:fs';
import { chromium } from 'playwright';

const out = 'artifacts/jump-physics-review';
fs.mkdirSync(out, { recursive: true });
const asset = process.env.STELLAR_BLAIR_MODEL;
if (!asset) throw Error('Set STELLAR_BLAIR_MODEL to the local Blair GLB path.');
fs.mkdirSync('node_modules/.cache', { recursive: true });
fs.copyFileSync(asset, 'node_modules/.cache/blair-comparison.glb');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [], errors = [], checks = [];
const scenariosOnly = process.argv.includes('--scenarios');
const recordOnly = process.argv.includes('--record');
function check(name, pass, data) {
  checks.push({ name, pass, data });
  console.log(name, pass ? 'PASS' : JSON.stringify(data));
  if (!pass) throw Error(name);
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Hold this isolated page at its loaded revision while other workspace edits continue.
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:3002\//, socket => {
    const server = socket.connectToServer();
    server.onMessage(message => {
      const text = String(message);
      if (!text.includes('"type":"update"') && !text.includes('"type":"full-reload"')) socket.send(message);
    });
  });
  page.on('pageerror', error => errors.push(error.stack));
  await page.route('**/__blair.glb', route => route.fulfill({ status: 302, headers: { location: '/node_modules/.cache/blair-comparison.glb' } }));
  page.on('console', message => { if (message.text().includes('ModelErrorBoundary')) console.log(message.text()); });
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
  await page.evaluate(async () => {
    window.s = window.useStore;
    const env = window.s.getState().environment;
    window.s.getState().loadProject(JSON.stringify({ objects: [
      { id: 'starter_player', name: 'Starter Player', type: 'group', position: [0,0,0], rotation: [0,0,0], scale: [1,1,1] },
      { id: 'blair', name: 'Bliar.glb', type: 'gltf', url: '/__blair.glb', parentId: 'starter_player', position: [0,2,0], rotation: [0,0,0], scale: [1,1,1], baseLocomotion: { idle: 'Idle_3', walk: 'Walking', run: 'RunFast', jump: 'Regular_Jump', fall: null } },
      { id: 'floor', name: 'Isolated Floor', type: 'mesh', geometry: 'box', position: [0,-.5,0], rotation: [0,0,0], scale: [80,1,80], physics: 'fixed', material: { color: '#62737d' } },
      ...[1,10,80].map((mass,index) => ({ id: `box-${mass}`, name: `Box ${mass}kg`, type: 'mesh', geometry: 'box', position: [2+index*2,5.5,0], rotation: [0,0,0], scale: [1,1,1], physics: 'dynamic', physicsMass: mass, physicsRestitution: 0, material: { color: '#de8951' } })),
      { id: 'sphere', name: 'Sphere 10kg', type: 'mesh', geometry: 'sphere', position: [8,5.5,0], rotation: [0,0,0], scale: [1,1,1], physics: 'dynamic', physicsMass: 10, physicsRestitution: 0, material: { color: '#727af5' } },
    ], environment: { ...env, gravity: -9.81, timeOfDay: 12, cycleDuration: 86400 } }));
    window.s.setState({ showRecoveryModal: false, isPlaying: false, isPaused: false, gameplaySettings: { ...window.s.getState().gameplaySettings, cameraMode: 'third_person', cameraFixed: true } });
    window.s.getState().setActivePlayerId('blair');
    window.s.getState().selectObject('blair');
    window.s.getState().setWorkspaceMode('level');
    const fiber = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    window.rs = () => fiber._roots.get(document.querySelector('canvas'))?.store.getState();
    window.advanceFrame = fiber.advance;
    window.__STELLAR_ANIMATION_DEBUG__ = true;
  });
  try {
    await page.waitForFunction(() => window.loadedAnimationsRegistry?.blair?.length === 20, undefined, { timeout: 60000 });
  } catch (error) {
    console.log('FIXTURE STATE',await page.evaluate(()=>({workspace:window.s?.getState().workspaceMode,selected:window.s?.getState().selectedIds,target:window.s?.getState().animationTargetId,registry:Object.keys(window.loadedAnimationsRegistry??{}),models:window.rs()?.scene.children.map(child=>child.name),text:document.body.innerText.slice(-1400)})));
    await page.screenshot({path:out+'/startup-diagnostic.png'});
    throw error;
  }
  await page.evaluate(() => {
    window.s.getState().setWorkspaceMode('level');
    const c = window.rs().camera;
    c.position.set(4,3,13); c.lookAt(4,2.4,0);
    window.s.getState().togglePlay();
  });
  await page.waitForFunction(() => window.rs()?.scene.userData.characterMovement?.world);
  await page.waitForTimeout(2400);
  await page.evaluate(() => {
    window.rs().setFrameloop('never');
    const setFrameloop = window.rs().setFrameloop;
    window.rs().set({ setFrameloop: () => setFrameloop('never') });
    window.simTime = 0;
    window.frames = async (seconds, fps) => {
      for (let i=0; i<Math.round(seconds*fps); i++) {
        window.rs().clock.elapsedTime = window.simTime;
        window.simTime += 1/fps;
        window.advanceFrame(window.simTime, true, window.rs());
        if (i%4===0) await new Promise(resolve => setTimeout(resolve,0));
      }
    };
  });
  for (const gravity of scenariosOnly || recordOnly ? [] : [-9.81,-12.5,-14]) {
    for (const fps of [30,60,120]) {
      const result = await page.evaluate(async ({ gravity, fps }) => {
        window.s.getState().updateEnvironment({ gravity });
        await new Promise(resolve => setTimeout(resolve,100));
        const rs = window.rs(), world = rs.scene.userData.characterMovement.world;
        const bodies = {};
        world.bodies.forEach(body => { if (body.userData?.id) bodies[body.userData.id] = body; });
        const player = bodies.blair;
        player.setTranslation({ x:0, y:0, z:0 },true); player.setLinvel({x:0,y:0,z:0},true);
        await window.frames(.3,fps);
        const baseline = player.translation().y;
        const ids = ['box-1','box-10','box-80','sphere'];
        ids.forEach((id,index) => {
          bodies[id].setTranslation({ x:2+index*2,y:5.5,z:0 },true);
          bodies[id].setLinvel({ x:0,y:0,z:0 },true);
        });
        const rows = [], original = world.step.bind(world);
        let time = 0;
        world.step = (...args) => {
          const movement = rs.scene.userData.characterMovement;
          original(...args); time += world.timestep;
          rows.push({ t:time, y:player.translation().y, vy:player.linvel().y,
            accepted:movement.jumpAccepted, event:movement.event, role:movement.role,
            bodies:Object.fromEntries(ids.map(id=>[id,{y:bodies[id].translation().y,vy:bodies[id].linvel().y,mass:bodies[id].mass(),gravityScale:bodies[id].gravityScale(),damping:bodies[id].linearDamping()}])) });
        };
        try {
          document.activeElement?.blur();
          window.dispatchEvent(new KeyboardEvent('keydown',{ key:' ',code:'Space',bubbles:true }));
          await window.frames(2.4,fps);
          window.dispatchEvent(new KeyboardEvent('keyup',{ key:' ',code:'Space',bubbles:true }));
          await window.frames(.2,fps);
        } finally { world.step = original; }
        const start = rows.findIndex(row=>row.y>baseline+.01 && row.vy>0);
        const airborne = rows.slice(start);
        const apex = airborne.reduce((a,b)=>b.y>a.y?b:a,airborne[0]);
        const contact = airborne.find(row=>row.t>apex.t && row.y<=baseline+.02);
        const launchTime = airborne[0].t-world.timestep;
        return { gravity:world.gravity.y, fps, timestep:world.timestep, baseline,
          jump:{height:apex.y-baseline,timeToApex:apex.t-launchTime,airborneTime:contact?.t-launchTime},
          drops:Object.fromEntries(ids.map(id=>[id,{ mass:bodies[id].mass(),contactTime:rows.find(row=>row.bodies[id].y<=.52)?.t,
            halfSecondY:rows.find(row=>row.t>=.5)?.bodies[id].y }])),rows };
      }, { gravity, fps });
      results.push(result);
      console.log(JSON.stringify({ gravity, fps, jump:result.jump,drops:result.drops }));
      const name = `${gravity} at ${fps} FPS`;
      check(name+': configured masses reach the active colliders', Object.values(result.drops).every((drop,index)=>Math.abs(drop.mass-[1,10,80,10][index])<.001), result.drops);
      check(name+': physical jump follows world gravity at the fixed timestep',
        Math.abs(result.timestep-1/60)<.000001 &&
        Math.abs(result.jump.height-49/(2*Math.abs(gravity)))<.05 &&
        Math.abs(result.jump.timeToApex-7/Math.abs(gravity))<.02 &&
        Math.abs(result.jump.airborneTime-14/Math.abs(gravity))<.02,result.jump);
      check(name+': equal free fall across masses and shapes', Object.values(result.drops).every(drop=>Math.abs(drop.contactTime-Math.sqrt(10/Math.abs(gravity)))<.02),result.drops);
      fs.writeFileSync(out+'/measurements.json',JSON.stringify({results,checks,errors},null,2));
    }
  }
  if (!scenariosOnly && !recordOnly) for (const gravity of [-9.81,-12.5,-14]) {
    const runs = results.filter(result=>result.gravity===gravity);
    check(`${gravity}: 30/60/120 FPS agree`, ['height','timeToApex','airborneTime'].every(key=>Math.max(...runs.map(run=>run.jump[key]))-Math.min(...runs.map(run=>run.jump[key]))<.002));
  }
  if (recordOnly) {
    await page.evaluate(async () => {
      const s=window.s.getState();
      window.s.setState({sidebarVisible:false,inspectorVisible:false,bottomPanelVisible:false,gameplaySettings:{...s.gameplaySettings,cameraFixed:false}});
      await new Promise(resolve=>setTimeout(resolve,100));
      const THREE=await import('/node_modules/.vite/deps/three.js');
      const camera=new THREE.OrthographicCamera(-8,8,5,-4,.1,200);
      camera.position.set(20,3,4);camera.lookAt(0,3,4);camera.updateProjectionMatrix();
      window.rs().set({camera});
      const fill=new THREE.AmbientLight('#ffffff',1.5);fill.name='Temporary comparison fill';window.rs().scene.add(fill);
      window.s.setState({gameplaySettings:{...window.s.getState().gameplaySettings,cameraFixed:true,fixedCameraPosition:[20,3,4],fixedCameraRotation:[0,Math.PI/2,0]}});
      await new Promise(resolve=>setTimeout(resolve,100));
    });
    const clips=[];
    for (const [label,gravity] of [['before',-9.81],['after',-12.5]]) {
      const directory=out+`/${label}-frames`;fs.mkdirSync(directory,{recursive:true});
      await page.evaluate(async gravity => {
        window.s.getState().updateEnvironment({gravity});await new Promise(resolve=>setTimeout(resolve,100));
        const world=window.rs().scene.userData.characterMovement.world;
        const bodies={};world.bodies.forEach(body=>{if(body.userData?.id)bodies[body.userData.id]=body});window.recordBodies=bodies;
        const player=bodies.blair;player.setTranslation({x:0,y:0,z:0},true);player.setLinvel({x:0,y:0,z:0},true);
        await window.frames(.5,30);
        ['box-1','box-10','box-80','sphere'].forEach((id,index)=>{const body=bodies[id];body.setTranslation({x:0,y:5.5,z:2+index*2},true);body.setLinvel({x:0,y:0,z:0},true)});
        document.activeElement?.blur();window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));
      },gravity);
      const camera=await page.evaluate(()=>({position:window.rs().camera.position.toArray(),quaternion:window.rs().camera.quaternion.toArray()}));
      const samples=[];
      for(let frame=0;frame<70;frame++) {
        const sample=await page.evaluate(async () => {
          await window.frames(1/30,30);
          const rs=window.rs(),player=window.recordBodies.blair,d=rs.scene.userData.characterMovement;
          return {y:player.translation().y,vy:player.linvel().y,role:d.role,event:d.event,camera:rs.camera.position.toArray(),quaternion:rs.camera.quaternion.toArray()};
        });
        samples.push(sample);
        await page.locator('canvas').screenshot({path:directory+`/${String(frame).padStart(3,'0')}.png`});
      }
      await page.evaluate(async()=>{window.dispatchEvent(new KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true}));await window.frames(.2,30)});
      check(`${label}: comparison camera remains fixed`,samples.every(sample=>sample.camera.every((value,index)=>Math.abs(value-camera.position[index])<.00001)&&sample.quaternion.every((value,index)=>Math.abs(value-camera.quaternion[index])<.00001)));
      check(`${label}: comparison uses the intended physical side view`,camera.position.every((value,index)=>Math.abs(value-[20,3,4][index])<.00001)&&Math.abs(camera.quaternion[1]-Math.SQRT1_2)<.00001);
      check(`${label}: visible comparison contains accepted jump, descent and settled landing`,samples.some(sample=>sample.role==='jump')&&samples.some(sample=>sample.role==='fall')&&samples.at(-1).role==='idle');
      clips.push({label,gravity,camera,samples});
    }
    fs.writeFileSync(out+'/recording-traces.json',JSON.stringify(clips,null,2));
  }
  if (scenariosOnly) {
    // Operate the actual World Settings control while the physics world is active.
    await page.getByText('World Settings', { exact: true }).click();
    const inspector = page.getByRole('region', { name: 'World Settings Inspector' });
    await inspector.getByRole('button', { name: 'Expand All', exact: true }).click();
    const gravityInput = inspector.getByLabel('Gravity Y (m/s²)');
    for (const gravity of [-3,0,-12.5]) {
      await gravityInput.fill(String(gravity));
      await page.waitForFunction(value=>window.rs().scene.userData.characterMovement.world.gravity.y===value,gravity);
      check(`World Gravity UI updates active world to ${gravity}`,await gravityInput.inputValue()===String(gravity));
    }
    await gravityInput.fill('-4');
    await inspector.getByRole('button',{name:'Reset world gravity to default'}).click();
    await page.waitForFunction(()=>window.rs().scene.userData.characterMovement.world.gravity.y===-12.5);
    check('Reset restores authoritative world default',await gravityInput.inputValue()==='-12.5');

    const scenarios = await page.evaluate(async () => {
      const rs = window.rs(), world = rs.scene.userData.characterMovement.world;
      const bodies = {};world.bodies.forEach(body=>{if(body.userData?.id)bodies[body.userData.id]=body});
      const player = bodies.blair;
      const samples = {}, outcomes = [];
      const assert = (name,pass,data)=>{outcomes.push({name,pass,data})};
      async function capture(name,seconds,fps=30) {
        const rows=[],original=world.step.bind(world);let time=0;
        world.step=(...args)=>{original(...args);time+=world.timestep;const d=rs.scene.userData.characterMovement;rows.push({t:time,y:player.translation().y,vy:player.linvel().y,x:player.translation().x,role:d.role,event:d.event,phase:d.phase,grounded:d.animationGrounded,
          boxY:bodies['box-10'].translation().y,sphereY:bodies.sphere.translation().y,clip:rs.scene.userData.modelAnimations.blair.clip})};
        try{await window.frames(seconds,fps)}finally{world.step=original}
        samples[name]=rows;return rows;
      }
      const key=(type,key,code=key)=>window.dispatchEvent(new KeyboardEvent(type,{key,code,bubbles:true}));
      const teleport=async(y,x=0)=>{player.setTranslation({x,y,z:0},true);player.setLinvel({x:0,y:0,z:0},true);await window.frames(.4,30)};
      const setGravity=async(gravity)=>{window.s.getState().updateEnvironment({gravity});await new Promise(resolve=>setTimeout(resolve,100))};

      await setGravity(0);
      for(const body of [player,bodies['box-10'],bodies.sphere]) { body.setTranslation({x:body.translation().x,y:6,z:0},true);body.setLinvel({x:0,y:0,z:0},true); }
      const zero=await capture('Zero gravity',1);
      assert('Zero gravity has no downward acceleration for Blair, box or sphere',zero.every(row=>Math.abs(row.y-6)<.001&&Math.abs(row.boxY-6)<.001&&Math.abs(row.sphereY-6)<.001),zero.at(-1));

      await setGravity(-12.5);
      const box=bodies['box-10'],sphere=bodies.sphere;
      box.setGravityScale(0,true);sphere.setGravityScale(.5,true);
      box.setTranslation({x:4,y:6,z:0},true);box.setLinvel({x:0,y:0,z:0},true);
      sphere.setTranslation({x:8,y:6,z:0},true);sphere.setLinvel({x:0,y:0,z:0},true);
      await setGravity(-8);
      const overrides=await capture('Explicit body gravity overrides',.5);
      assert('World updates preserve native per-body gravity overrides',box.gravityScale()===0&&sphere.gravityScale()===.5&&Math.abs(overrides.at(-1).boxY-6)<.001&&Math.abs(overrides.at(-1).sphereY-5.5)<.025,overrides.at(-1));
      box.setGravityScale(1,true);sphere.setGravityScale(1,true);
      await setGravity(-12.5);
      box.setLinearDamping(2);sphere.setLinearDamping(0);
      box.setTranslation({x:4,y:6,z:0},true);box.setLinvel({x:0,y:0,z:0},true);
      sphere.setTranslation({x:8,y:6,z:0},true);sphere.setLinvel({x:0,y:0,z:0},true);
      const damping=await capture('Explicit damping',.5);
      assert('Damping is accounted for separately from gravity',damping.at(-1).boxY>damping.at(-1).sphereY+.1,damping.at(-1));box.setLinearDamping(0);

      await teleport(0);
      document.activeElement?.blur();key('keydown','d','KeyD');key('keydown',' ','Space');
      const moving=await capture('Moving jump',1.8);key('keyup',' ','Space');key('keyup','d','KeyD');await window.frames(.3,30);
      assert('Moving jump immediately takes off, descends and lands while steering',moving[0].vy>6&&moving.some(row=>row.role==='fall')&&moving.at(-1).role==='walk'&&moving.at(-1).x>5,moving.at(-1));

      window.s.getState().addObject({id:'raised-platform',name:'Temporary Raised Platform',type:'mesh',geometry:'box',position:[0,.5,0],rotation:[0,0,0],scale:[3,1,3],physics:'fixed'});
      await new Promise(resolve=>setTimeout(resolve,150));
      player.setTranslation({x:0,y:6,z:0},true);player.setLinvel({x:0,y:0,z:0},true);
      const raised=await capture('Raised platform landing',1.8);
      assert('Raised platform catches falling character and settles at its top',Math.abs(raised.at(-1).y-1)<.03&&raised.at(-1).grounded,raised.at(-1));
      key('keydown',' ','Space');const raisedJump=await capture('Raised platform jump',1.8);key('keyup',' ','Space');await window.frames(.2,30);
      assert('Jump lands back on raised platform',raisedJump[0].vy>6&&Math.abs(raisedJump.at(-1).y-1)<.03&&raisedJump.at(-1).grounded,raisedJump.at(-1));
      key('keydown','d','KeyD');const ledge=await capture('Walk off raised ledge',1.5);key('keyup','d','KeyD');await window.frames(.3,30);
      assert('Walking off a ledge selects fall without takeoff and lands on floor',ledge.some(row=>row.role==='fall')&&!ledge.some(row=>row.role==='jump')&&Math.abs(ledge.at(-1).y)<.04,ledge.at(-1));

      await teleport(18,10);box.setTranslation({x:12,y:18.5,z:0},true);box.setLinvel({x:0,y:0,z:0},true);sphere.setTranslation({x:14,y:18.5,z:0},true);sphere.setLinvel({x:0,y:0,z:0},true);
      const faster=await capture('Fast floor collision',2.5,15);
      // CCD/solver can permit brief shallow penetration; require no passage
      // through the floor and settled contact rather than zero penetration.
      assert('Faster falls keep CCD floor collisions at low rendering FPS',faster.every(row=>row.y>-.15&&row.boxY>.35&&row.sphereY>.35)&&Math.abs(faster.at(-1).y)<.03&&Math.abs(faster.at(-1).boxY-.5)<.02&&Math.abs(faster.at(-1).sphereY-.5)<.02,{last:faster.at(-1),minPlayer:Math.min(...faster.map(row=>row.y)),minBox:Math.min(...faster.map(row=>row.boxY)),minSphere:Math.min(...faster.map(row=>row.sphereY))});
      assert('All normal rigid bodies and Blair inherit world gravity with no hidden scale',player.gravityScale()===1&&box.gravityScale()===1&&sphere.gravityScale()===1,{world:world.gravity.y,playerScale:player.gravityScale()});

      window.s.getState().deleteObject('floor');window.s.getState().deleteObject('raised-platform');await new Promise(resolve=>setTimeout(resolve,150));
      player.setTranslation({x:0,y:10,z:0},true);player.setLinvel({x:0,y:0,z:0},true);box.setTranslation({x:4,y:6,z:0},true);box.setLinvel({x:0,y:0,z:0},true);
      const ungrounded=await capture('No ground',2);
      assert('No-ground falling remains valid without takeoff or locomotion',ungrounded.at(-1).y < -14 && ungrounded.at(-1).vy < -24 && !ungrounded.some(row=>['jump','walk','sprint'].includes(row.role)),ungrounded.at(-1));
      await window.frames(1.5,30);
      assert('Ordinary bodies continue falling; existing character respawn boundary is retained',box.translation().y < -65 && player.translation().y > -20,{boxY:box.translation().y,playerY:player.translation().y});
      return {outcomes,samples};
    });
    fs.writeFileSync(out+'/scenario-traces.json',JSON.stringify(scenarios.samples,null,2));
    for(const result of scenarios.outcomes)check(result.name,result.pass,result.data);

    // Verify the actual exported project, missing settings, reset and browser persistence.
    await gravityInput.fill('-3');
    const downloadEvent=page.waitForEvent('download');
    await page.evaluate(()=>window.s.getState().saveProject());
    const download=await downloadEvent;
    const saved=fs.readFileSync(await download.path(),'utf8');
    check('Project export preserves custom gravity',JSON.parse(saved).environment.gravity===-3);
    await page.evaluate(saved=>window.s.getState().loadProject(saved),saved);
    check('Project load preserves custom gravity',await page.evaluate(()=>window.s.getState().environment.gravity)===-3);
    await page.evaluate(()=>window.s.getState().createNewScene('Custom gravity scene'));
    check('New scene inherits intentional project-wide custom gravity',await page.evaluate(()=>window.s.getState().environment.gravity)===-3);
    await page.evaluate(()=>window.s.getState().startNewScene());
    check('New project uses the shared default',await page.evaluate(()=>window.s.getState().environment.gravity)===-12.5);
    await page.evaluate(()=>window.s.getState().createNewScene('Default gravity scene'));
    check('Fresh additional scene inherits the shared default',await page.evaluate(()=>window.s.getState().environment.gravity)===-12.5);
    const missing=JSON.parse(saved);delete missing.environment.gravity;
    await page.evaluate(json=>window.s.getState().loadProject(json),JSON.stringify(missing));
    check('Missing saved gravity inherits shared default',await page.evaluate(()=>window.s.getState().environment.gravity)===-12.5);
    for(const gravity of [0,-9.81,-3]) {
      const custom=JSON.parse(saved);custom.environment.gravity=gravity;
      await page.evaluate(json=>window.s.getState().loadProject(json),JSON.stringify(custom));
      check(`Saved ${gravity} remains explicit`,await page.evaluate(()=>window.s.getState().environment.gravity)===gravity);
    }
    await page.evaluate(()=>window.s.getState().updateEnvironment({gravity:0}));
    await page.waitForTimeout(350);await page.reload();
    await page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
    check('Browser reload preserves zero gravity',await page.evaluate(()=>window.useStore.getState().environment.gravity)===0);
    await page.evaluate(()=>window.useStore.getState().updateEnvironment({gravity:-3}));
    await page.waitForTimeout(350);await page.reload();
    await page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
    const reloadedGravity=await page.evaluate(()=>({gravity:window.useStore.getState().environment.gravity,autosave:JSON.parse(localStorage.getItem('stellar-engine-environment-autosave')||'null')?.gravity,workspace:JSON.parse(localStorage.getItem('stellar-engine-storage')||'null')?.state?.environment?.gravity}));
    check('Browser reload preserves custom gravity',reloadedGravity.gravity===-3,reloadedGravity);
    await page.evaluate(()=>{
      const state=window.useStore.getState(),environment={...state.environment};
      delete environment.gravity;window.useStore.setState({environment});
    });
    await page.waitForTimeout(350);await page.reload();
    await page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
    const hydratedGravity=await page.evaluate(()=>window.useStore.getState().environment.gravity);
    check('Hydrated missing gravity inherits shared default',hydratedGravity===-12.5,{gravity:hydratedGravity});
  }
  if (errors.length) throw Error(JSON.stringify(errors));
} finally {
  fs.writeFileSync(out+(scenariosOnly?'/scenarios.json':recordOnly?'/recording-checks.json':'/measurements.json'),JSON.stringify({results,checks,errors},null,2));
  await browser.close();
}
