import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({viewport:{width:1600,height:1000}});
  const calls = [];
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'example.invalid') return route.fulfill({path:'public/door+3d+model.glb',headers:{'access-control-allow-origin':'*'}});
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/min/vs/'))
      return route.fulfill({path:'node_modules/monaco-editor/min/vs/'+url.pathname.split('/min/vs/')[1],headers:{'access-control-allow-origin':'*'}});
    if (url.hostname === 'api.meshy.ai') {
      calls.push(url.pathname);
      return route.fulfill({status:401,json:{},headers:{'access-control-allow-origin':'*'}});
    }
    return route.abort();
  });
  await page.addInitScript(()=>localStorage.setItem('meshy_api_key','msy_dummy_legacy'));
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
  const text = name=>page.getByText(name,{exact:true}).first();
  await text('AI Generator').click();
  await text('Meshy key required — open API Config').waitFor();
  await page.getByPlaceholder(/grunge/).fill('garden gate');
  const generate = page.getByRole('button',{name:/Generate 3D Asset/});
  assert.ok(await generate.isDisabled());
  assert.deepEqual(await page.evaluate(async()=>{
    const state=()=>window.useStore.getState();
    const model={id:'original',url:'https://example.invalid/source.glb',name:'source',type:'gltf',
      position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]};
    state().addObject(model);
    window.useAssetStore.getState().addAsset({id:'original',url:model.url,name:'source',type:'model'});
    await state().rigModelAsset(model.id);
    await state().generateAiAsset('gate','stylized');
    return [state().aiGenerationTasks.length,state().meshyApiKey];
  }),[0,'']);
  assert.equal(calls.length,0);
  await text('API Config').click();
  await page.getByPlaceholder(/Paste your msy/).fill('test-only');
  await text('Save API Key').click();
  await text('Meshy key saved · unverified').waitFor();
  await generate.click();
  await page.waitForFunction(()=>window.useStore.getState().aiGenerationTasks[0]?.status==='FAILED');
  await page.evaluate(()=>window.useStore.getState().rigModelAsset('original'));
  await page.waitForFunction(()=>window.useStore.getState().aiGenerationTasks.length===2 &&
    window.useStore.getState().aiGenerationTasks.every(t=>t.status==='FAILED'));
  assert.equal(calls.length,2);
  assert.deepEqual(await page.evaluate(()=>[window.useStore.getState().objects.find(o=>o.id==='original').url,
    ...window.useAssetStore.getState().assets.map(a=>a.url)]),Array(2).fill('https://example.invalid/source.glb'));
  await text('View').click();
  await page.getByTitle('Engine Preferences & Rendering Quality').click();
  await text('Fine-Tune Graphics').click();
  await text('Render Scaling & Sharpening').waitFor();
  await page.evaluate(()=>{
    window.useStore.getState().setPreferencesModalOpen(false);
    window.useAssetStore.getState().addAsset({id:'test',type:'script',name:'hello.ts',content:'let x: number = 1'});
    window.useStore.getState().setActiveScript('test');
  });
  await text('Editing only').waitFor();
  const select=page.locator('select').filter({has:page.locator('option[value="lua"]')});
  await select.selectOption('javascript');
  assert.ok(await page.getByRole('button',{name:/JS runs/}).isDisabled());
  await select.selectOption('lua');
  assert.ok(await page.getByRole('button',{name:'Run Lua'}).isEnabled());
  assert.deepEqual(errors,[]);
  console.log('PASS — isolated Chrome, no service requests left the browser');
} finally { await browser.close(); }
