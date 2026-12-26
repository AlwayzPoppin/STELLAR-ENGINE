import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const p=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:3002/');
  const ready=async()=>{
    await p.waitForFunction(()=>window.useStore?.getState().hasHydrated && document.querySelector('canvas'));
    await p.evaluate(async()=>{
      window.s=window.useStore;
      const {_roots}=await import('/node_modules/.vite/deps/@react-three_fiber.js');
      window.root=()=>_roots.get(document.querySelector('canvas'))?.store.getState();
    });
    await p.waitForFunction(()=>window.root()?.controls);
  };
  await ready();
  const field=name=>p.getByLabel(name,{exact:true});
  const click=name=>p.getByText(name,{exact:true}).first().click();
  const gs=()=>p.evaluate(()=>window.s.getState().gameplaySettings);
  const pose=()=>p.evaluate(()=>{
    const c=window.root().camera;
    return {pos:c.position.toArray(),q:c.quaternion.toArray(),fov:c.fov};
  });
  const settle=async()=>p.evaluate(()=>new Promise(resolve=>{
    let frames=6;
    function tick(){if(--frames) requestAnimationFrame(tick);else resolve()}
    requestAnimationFrame(tick);
  }));
  const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  const play=async()=>{await p.getByTitle('Start Physics & Logic Simulation').click();await settle()};
  const stop=async()=>{await p.getByTitle('Stop Simulation').click();await p.waitForFunction(()=>!!window.root()?.controls);await settle()};
  await p.evaluate(()=>{
    const s=window.s.getState();
    s.addObject({...s.objects.find(o=>o.name==='Default Cube'),id:'pilot',name:'Pilot',
      parentId:'starter_player',position:[0,2,0],physics:'dynamic',characterActions:{cameraZoomEnabled:true,minCameraDistance:4,maxCameraDistance:6}});
  });
  await click('Starter Player');await click('Camera');
  await field('Camera Mode').selectOption('shift_lock');
  await click('Gameplay Settings');await click('Camera & Rules');
  assert.equal(await field('Camera Mode').inputValue(),'shift_lock');
  for(const mode of ['side_scroll','isometric_brawl','top_down','first_person','shift_lock','third_person']){
    await field('Camera Mode').selectOption(mode);
    assert.equal((await gs()).cameraMode,mode);
  }
  await field('Field of View').fill('64');
  await click('Capture Current View as Fixed Angle');
  const fixed=(await gs()).fixedCameraPosition;
  await p.keyboard.down('w');await settle();await p.keyboard.up('w');
  const before=await pose();
  console.log({fixed,before});
  assert.ok(distance(before.pos,fixed)>.1);
  await play();
  const runtime=await pose();
  assert.equal(runtime.fov,64);
  assert.ok(distance(runtime.pos,fixed)<.01);
  await p.keyboard.down('p');await p.keyboard.down('p');await p.keyboard.up('p');
  assert.ok(await p.evaluate(()=>window.s.getState().isPaused));
  await p.keyboard.press('p');
  await stop();
  const after=await pose();
  console.log({runtime,after});
  assert.ok(distance(before.pos,after.pos)<.01 && distance(before.q,after.q)<.01 && before.fov===after.fov);
  await field('Fixed Camera').uncheck();
  await play();
  await p.waitForTimeout(1300);
  // Vite may version the live module after edits. An unversioned import creates separate key state.
  const forward=()=>p.evaluate(async()=>{
    const live=performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/hooks/useEditorKeyboard.ts');
    return (await import(live.name)).playerKeys.w;
  });
  await p.keyboard.down('w');await p.keyboard.down('ArrowUp');await p.keyboard.up('w');
  assert.equal(await forward(),true);
  await p.keyboard.up('ArrowUp');
  assert.equal(await forward(),false);
  await settle();
  const wheel=async delta=>{
    await p.locator('[data-stellar-viewport] canvas').first().evaluate((el,delta)=>{
      for(let i=0;i<8;i++) el.dispatchEvent(new WheelEvent('wheel',{deltaY:delta,bubbles:true,cancelable:true}));
    },delta);
    await settle();return (await pose()).pos;
  };
  const near=await wheel(-100),far=await wheel(100),limit=await wheel(100);
  console.log({near,far,limit});
  assert.ok(Math.abs(distance(near,far)-2)<.08 && distance(far,limit)<.04);
  await stop();
  await p.evaluate(()=>window.s.getState().updateEnvironment({cameraMode:'side-scroller'}));
  assert.equal((await gs()).cameraMode,'side_scroll');
  assert.equal(await p.evaluate(()=>window.s.getState().environment.cameraMode),undefined);
  await p.reload();await ready();
  await p.getByTestId('recovery-modal-restore-btn').click();
  assert.equal((await gs()).cameraMode,'side_scroll');
  assert.equal((await gs()).fov,64);
  await p.evaluate(()=>{window.s.getState().selectObject('pilot');window.s.getState().setWorkspaceMode('animation')});
  await settle();await p.keyboard.press('Delete');
  assert.ok(await p.evaluate(()=>window.s.getState().objects.some(o=>o.id==='pilot')));
  const loadMode=async gameplaySettings=>p.evaluate(gameplaySettings=>{
    window.s.getState().loadProject(JSON.stringify({
      objects:[],environment:{cameraMode:'top-down'},gameplaySettings
    }));
    const state=window.s.getState();
    return [state.gameplaySettings.cameraMode,'cameraMode' in state.environment];
  },gameplaySettings);
  assert.deepEqual(await loadMode(undefined),['top_down',false]);
  assert.deepEqual(await loadMode({cameraMode:'first_person'}),['first_person',false]);
  assert.deepEqual(errors,[]);
  console.log('PASS');
} finally {await browser.close()}
