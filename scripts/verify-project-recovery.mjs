import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
async function open() {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if(m.type()==='error') console.log(m.text().slice(0,300)) });
  await page.goto('http://127.0.0.1:3002/');
  await ready(page);
  return page;
}
async function ready(p) {
  await p.waitForFunction(()=>window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated);
}
async function menu(p, name) {
  await p.getByText('File',{exact:true}).first().click();
  await p.getByText(name,{exact:true}).first().click();
}
async function load(p, data) {
  await p.getByText('File',{exact:true}).first().click();
  await p.locator('input[accept*=".stellar"]').first().setInputFiles({name:'fixture.stellar',mimeType:'application/json',buffer:Buffer.from(data)});
}
async function verify(p) {
  const result = await p.evaluate(async()=>{
    const s=window.useStore.getState(), a=window.useAssetStore.getState().assets;
    const o=Object.values(s.scenes).flatMap(sc=>sc.objects).find(o=>o.id==='placed');
    return [s.projectName,Object.keys(s.scenes).length,s.environment.gravity,s.gameplaySettings.fov,s.quests[0]?.title,
      s.scriptedEvents[0]?.id,s.gameVariables.score,s.tracks.length,s.foliageInstances.length,a.length,
      a.find(x=>x.type==='script')?.content,o?.type,o?.material?.opacity,o?.url===a.find(x=>x.type==='model')?.url,
      o?.url ? (await (await fetch(o.url)).blob()).size : 0];
  });

  assert.deepEqual(result,['Portable',2,0,64,'Quest','event',0,1,1,2,'//hello','gltf',0.35,true,1926328]);
}
try {
  const a=await open();
  assert.equal(await a.getByTestId('autosave-recovery-modal').count(),0);
  await a.locator('#asset-upload').setInputFiles([
    {name:'Door.glb',mimeType:'model/gltf-binary',buffer:await fs.readFile('public/door+3d+model.glb')},
    {name:'test.js',mimeType:'text/javascript',buffer:Buffer.from('//hello')}]);
  await a.waitForFunction(()=>window.useAssetStore.getState().assets.length===2);
  await a.evaluate(()=>{
    const [asset]=window.useAssetStore.getState().assets;
    const s=window.useStore.getState();
    s.addObject({id:'placed',name:'Door.glb',type:'gltf',url:asset.url,assetId:asset.id,fileKey:asset.fileKey,
      position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],material:{color:'#123456',opacity:0.35}});
    s.createNewScene('Other');
    s.updateEnvironment({gravity:0});
    s.updateGameplaySettings({fov:64});
    window.useStore.setState({quests:[{id:'q',title:'Quest',objectives:[]}],scriptedEvents:[{id:'event',actions:[]}],
      gameVariables:{score:0},tracks:[{boneName:'Hips',property:'position',keyframes:[]}],
      foliageInstances:[{id:'f',assetUrl:asset.url,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}]});
  });
  a.once('dialog',d=>d.accept('Portable'));
  const download=a.waitForEvent('download');
  await menu(a,'Save Project As...');
  const data=await fs.readFile(await (await download).path(),'utf8');
  assert.equal(Object.keys(JSON.parse(data).files).length,1);
  await a.close();
  const b=await open();
  await load(b,data);
  await b.waitForFunction(()=>window.useStore.getState().projectName==='Portable');
  await verify(b);
  await b.reload(); await ready(b);
  await b.getByTestId('recovery-modal-restore-btn').click();
  await verify(b);
  await b.evaluate(()=>{const store=window.useAssetStore.getState(); store.deleteAsset(store.assets[0].id)});
  await verify(b);
  const copy=b.waitForEvent('download');
  await menu(b,'Save Project');
  assert.equal(Object.keys(JSON.parse(await fs.readFile(await (await copy).path(),'utf8')).files).length,1);
  const id=await b.evaluate(()=>window.useStore.getState().sceneId);
  await load(b,'{"scenes":{},"environment":{}}');
  await b.waitForTimeout(500);
  assert.equal(await b.evaluate(()=>window.useStore.getState().sceneId),id);
  await verify(b);
  await b.reload(); await ready(b);
  await b.getByTestId('recovery-modal-start-fresh-btn').click();
  await b.waitForFunction(()=>window.useStore.getState().projectName==='Untitled Project');
  assert.equal(await b.evaluate(()=>window.useAssetStore.getState().assets.length),0);
  await menu(b,'Restore Previous Project');
  await b.waitForFunction(()=>window.useStore.getState().projectName==='Portable');
  await verify(b);
  await b.waitForTimeout(600);
  await b.evaluate(()=>{
    localStorage.setItem('stellar-engine-storage','{broken');
    localStorage.setItem('stellar-engine-storage:written-at',String(Date.now()+1000));
  });
  await b.reload(); await ready(b);
  await b.getByTestId('recovery-modal-restore-btn').click();
  await verify(b);
  assert.equal(await b.evaluate(()=>localStorage.getItem('stellar-engine-damaged-session')),'{broken');
  const legacy={activeSceneId:'old',scenes:{old:{id:'old',name:'Old',objects:[
    {id:'oldBox',type:'box',name:'Box',position:[0,1,0],rotation:[0,0,0],scale:[1,1,1]}
  ]}},environment:{gravity:-13}};
  await load(b,JSON.stringify(legacy));
  await b.waitForFunction(()=>window.useStore.getState().activeSceneId==='old');
  assert.equal(await b.evaluate(()=>window.useStore.getState().environment.gravity),-13);
  await menu(b,'New Project');
  await b.waitForFunction(()=>window.useStore.getState().projectName==='Untitled Project');
  await b.reload(); await ready(b);
  await b.getByTestId('recovery-modal-restore-btn').click();
  await menu(b,'Restore Previous Project');
  await b.waitForFunction(()=>window.useStore.getState().objects.some(o=>o.id==='oldBox'));
  assert.deepEqual(errors,[]);
  console.log('PASS');
} finally {await browser.close()}
