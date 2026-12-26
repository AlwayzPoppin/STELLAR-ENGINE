import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({channel:'chrome'});
try {
  const p = await browser.newPage({viewport:{width:1366,height:850}});
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('requestfailed', r => console.log(r.url().slice(0,100),r.failure()));
  await p.goto('http://127.0.0.1:3002/');
  await p.waitForFunction(()=>window.useStore?.getState().hasHydrated);
  const button = (name, root=p) => root.getByRole('button',{name,exact:true});
  const mode = name => button(name,p.getByRole('toolbar',{name:'Top Toolbar'}));
  const tab = name => button(name,p.getByRole('navigation',{name:'Gameplay sections'}));
  const objects = () => p.evaluate(()=>window.useStore.getState().objects);
  const original = await objects();
  for (const name of ['Animate','Build','Gameplay']) {
    await mode(name).click();
    assert.equal(await mode(name).getAttribute('aria-pressed'),'true');
  }
  for (const name of ['Events','Variables','Quests','Scripts']) {
    await tab(name).click();
    assert.equal(await tab(name).getAttribute('aria-pressed'),'true');
  }
  await tab('Player Settings').click();
  await p.getByRole('region',{name:'Player Properties Inspector'}).waitFor();
  await p.getByText(/No scripts yet/).waitFor();
  assert.deepEqual(await objects(),original);
  console.log('Navigation preserves objects');
  await button('Create Script').click();
  const editor = p.locator('.monaco-editor .view-lines').first();
  await editor.waitFor();
  const first = (await objects()).filter(o=>o.type==='script');
  assert.equal(first.length,1);
  await editor.click({position:{x:12,y:10}});
  await p.keyboard.press('Control+a');
  await p.keyboard.insertText('// first script');
  await tab('Scripts').click();
  await button('Create Script').click();
  await editor.waitFor();
  const scripts = (await objects()).filter(o=>o.type==='script');
  assert.equal(scripts.length,2);
  assert.equal(scripts[0].scriptCode,'// first script');
  assert.equal(scripts[1].scriptCode,first[0].scriptCode);
  await mode('Build').click();
  await p.evaluate(id=>window.useStore.getState().openScript(id),first[0].id);
  await editor.waitFor();
  assert.equal(await mode('Gameplay').getAttribute('aria-pressed'),'true');
  assert.match(await editor.innerText(),/first/);
  await p.getByTitle('Start Physics & Logic Simulation').click();
  await p.locator('[data-stellar-viewport] canvas').first().waitFor({state:'visible'});
  assert.ok(await mode('Build').isDisabled());
  await p.getByTitle('Stop Simulation').click();
  await editor.waitFor();
  await p.reload();
  await p.getByTestId('recovery-modal-restore-btn').click();
  await mode('Gameplay').click();
  await tab('Scripts').click();
  assert.equal((await objects()).find(o=>o.id===first[0].id).scriptCode,'// first script');
  assert.deepEqual(errors,[]);
  console.log('PASS scripts, simulation and recovery');
} finally { await browser.close(); }
