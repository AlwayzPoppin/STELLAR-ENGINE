import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  p.setDefaultTimeout(60000);
  p.on('pageerror', err => errors.push(err.message));
  p.on('console', msg => {
    if (/couldn.t load texture|GLTFLoader:|ModelErrorBoundary/i.test(msg.text())) errors.push(msg.text());
  });
  await p.goto('http://127.0.0.1:3002/');
  const ready = () => p.waitForFunction(() => window.useStore?.getState().hasHydrated && window.useAssetStore?.getState().hasHydrated);
  const file = () => p.getByText('File',{exact:true}).first().click();
  const fresh = async () => {
    await file();
    await p.getByText('New Project',{exact:true}).first().click();
    await p.waitForFunction(() => window.useStore.getState().projectName === 'Untitled Project');
  };
  const history = async () => {
    await file();
    await p.getByText('Recovery history',{exact:true}).click();
    return p.locator('details[open] button span[title]');
  };
  await ready();
  await p.evaluate(() => {
    const s = window.useStore.getState();
    const box = s.objects.find(o => o.geometry === 'box');
    const legacy = { projectName: 'Legacy', activeSceneId: 'first', environment: s.environment,
      scenes: Object.fromEntries(['first','second'].map(id => [id,{id,name:id,objects:[
        {...box,id:'root',parentId:'asset_vault',name:id},
        {...box,id:'child',parentId:'root',name:id+' child'},
      ]}])),
      scriptedEvents: [{id:'spawn',name:'spawn',actions:[{type:'spawn_prefab',params:{
        prefabId:'root',prefabSceneId:'first',prefabName:'first',position:[3,2,1]}}]}] };
    localStorage.setItem('stellar-engine-previous-project', JSON.stringify(legacy));
  });
  await file();
  await p.getByText('Restore Previous Project',{exact:true}).click();
  await p.waitForFunction(() => window.useStore.getState().projectName==='Legacy');
  const migration = await p.evaluate(async () => {
    const state = window.useStore.getState;
    state().deleteScene('first');
    await state().executeScriptedEvent(state().scriptedEvents[0]);
    const s = state();
    return [Object.keys(s.scenes), s.projectPrefabs.length, s.objects.at(-2).name,
      s.objects.at(-1).name,s.objects.at(-1).parentId===s.objects.at(-2).id];
  });
  assert.deepEqual(migration,[['second'],2,'first','first child',true]);
  console.log('PASS legacy backup, duplicate scene IDs for templates, active source deletion and event spawn');
  await p.locator('#asset-upload').setInputFiles('public/SUN RAY.png');
  await p.waitForFunction(()=>window.useAssetStore.getState().assets.length===1);
  await p.evaluate(()=>window.useStore.getState().setProjectName('Large'));
  await fresh();
  for (const name of ['Middle','Latest']) {
    await p.evaluate(n=>window.useStore.getState().setProjectName(n),name);
    await fresh();
  }
  await p.reload();
  await ready();
  await p.getByTestId('recovery-modal-restore-btn').click();
  const rows = await history();
  assert.deepEqual(await rows.allTextContents(), ['Latest','Middle','Large']);
  await rows.nth(2).click();
  await p.waitForFunction(()=>window.useStore.getState().projectName==='Large');
  const verify = async () => assert.deepEqual(await p.evaluate(async()=>{
    const asset = window.useAssetStore.getState().assets[0];
    const blob = await (await fetch(asset.url)).blob();
    const image = await createImageBitmap(blob);
    const decoded = image.width > 0;
    image.close();
    return [blob.size,decoded,window.useStore.getState().projectPrefabs.length];
  }),[8918681,true,2]);
  await verify();
  console.log('PASS three rolling backups and decoded 8.9 MB texture after reload');
  const prior = await (await history()).allTextContents();

  await p.evaluate(()=>{
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value,...args) {
      const result = put.call(this,value,...args);
      if (value.id === 'stellar-engine-backup-history') {
        this.transaction.abort();
        IDBObjectStore.prototype.put = put;
      }
      return result;
    };
  });
  await p.getByText('New Project',{exact:true}).first().click();
  await p.getByText('Project was not replaced',{exact:true}).waitFor();
  await verify();
  assert.deepEqual(await (await history()).allTextContents(), prior);
  assert.equal(await p.evaluate(()=>window.useStore.getState().projectName),'Large');
  assert.deepEqual(errors,[]);
  console.log('PASS forced storage abort preserves active data and previous backup list');
  await p.keyboard.press('Escape');
  const keys = () => p.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const req = indexedDB.open('stellar-engine-asset-files');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const req = db.transaction('asset_files').objectStore('asset_files').getAllKeys();
    db.close();
    return new Promise((resolve,reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
  const before = await keys();
  await p.evaluate(async () => {
    await window.useStore.getState().loadProject(JSON.stringify({
      formatVersion:2, activeSceneId:'one', scenes:{ one:{ objects:[] } }, assets:[], environment:{},
      files:{ 'blob:null/first':'data:text/plain;base64,YQ==', 'blob:null/second':'invalid' }
    }));
  });
  assert.deepEqual(await keys(), before);
  await verify();
  assert.deepEqual(errors,[]);
  console.log('PASS failed import removes staged bytes and leaves original files intact');
} finally { await browser.close(); }
