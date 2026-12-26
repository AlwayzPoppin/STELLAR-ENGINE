import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:3002/');
  const ready=()=>page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
  await ready();
  const bar=page.getByRole('toolbar',{name:'Top Toolbar'});
  const click=name=>bar.getByText(name,{exact:true}).first().click();
  const cmd=async(group,label)=>{await click(group); await click(label)};
  const read=key=>page.evaluate(key=>window.useStore.getState()[key],key);
  const hud=page.getByLabel('Performance Monitor HUD');
  for(const width of [1536,1460,1440,1366,1280,1160,1024,900]){
    await page.setViewportSize({width,height:850});
    const layout=await bar.evaluate(el=>[el.scrollWidth,el.clientWidth,el.offsetHeight]);
    console.log(width,layout);
    assert.ok(layout[0]<=layout[1] && layout[2]<=(width>=1024?55:96));
  }
  await page.setViewportSize({width:1366,height:820});
  await page.waitForTimeout(800);
  await page.screenshot({path:'node_modules/.cache/task3-editor.png'});
  assert.equal(await hud.count(),0);
  for(const name of ['FOCUS (F)','Post-Proc','Renderer']) assert.equal(await page.getByText(name,{exact:true}).count(),0);
  await cmd('View','Performance Monitor');
  await hud.waitFor();
  await page.reload(); await ready();
  await page.getByTestId('recovery-modal-restore-btn').click();
  await hud.waitFor();
  await cmd('View','Performance Monitor');
  await hud.waitFor({state:'detached'});
  for(const [name,key] of [['Scene Grid','showGrid'],['Selection Overlays','showOverlays'],['Wireframe','wireframeMode'],['Physics Colliders','showPhysicsDebug'],['Spatial Partitioning','showSpatialDebug']]){
    const prev=await read(key);
    await cmd('View',name);
    assert.equal(await read(key),!prev);
    await cmd('View',name);
  }
  await page.evaluate(()=>{
    window.cameras=[];
    window.addEventListener('snap_camera',e=>window.cameras.push(e.detail.view));
    window.addEventListener('focus_camera',()=>window.cameras.push('focus'));
  });
  for(const view of ['Top','Front','Side']) await cmd('View',view);
  await cmd('Tools','Foliage Painter');
  assert.equal(await read('activeTool'),'foliage');
  await bar.getByTitle('Translate (2)').click();
  assert.equal(await read('activeTool'),'select');
  const initialCount=(await read('objects')).length;
  await cmd('Insert','Cube');
  assert.equal((await read('objects')).length,initialCount+1);
  await page.getByText('Default Cube',{exact:true}).first().click();
  const selected=(await read('selectedIds'))[0];
  assert.ok(selected);
  await cmd('View','Focus Selection');
  assert.deepEqual(await page.evaluate(()=>window.cameras),['top','front','side','focus']);
  await cmd('Tools','Hide Object');
  assert.equal((await read('objects')).find(o=>o.id===selected).visible,false);
  await cmd('Tools','Show Object');
  const count=(await read('objects')).length;
  await cmd('Tools','Duplicate Selected');
  assert.equal((await read('objects')).length,count+1);
  await page.evaluate(id=>window.useStore.getState().selectObject(id,true),selected);
  await click('Tools');
  await bar.getByText('Union',{exact:true}).waitFor();
  await click('Group Selected');
  await cmd('Tools','Ungroup Selected');
  await click('View');
  await page.keyboard.press('Escape');
  assert.equal(await bar.getByText('Scene Grid').count(),0);
  await bar.getByTitle('Toggle Snap Increment').click();
  assert.ok(await read('snapGrid'));
  await bar.getByTitle('Start Physics & Logic Simulation').click();
  await bar.getByTitle('Pause Simulation (P)').click();
  assert.ok(await read('isPaused'));
  await bar.getByTitle('Resume Simulation (P)').click();
  assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false);
  await bar.getByTitle('Stop Simulation').click();
  assert.equal(await read('isPlaying'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS');
} finally {await browser.close()}
