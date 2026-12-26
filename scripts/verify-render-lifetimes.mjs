import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Probe live effects and the HUD in an isolated Vite session without runtime debug hooks.
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (/shader error|maximum update depth/i.test(msg.text())) errors.push(msg.text()); });
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (!detail.isScene) return;
      const render = detail.onBeforeRender;
      detail.onBeforeRender = function(...args) {
        if (this.getObjectByName('SkyDome')) window.sky = this;
        if (this.getObjectByName('export_scene')) window.main = this;
        if (this.children.some(c => c.isOrthographicCamera)) window.hud = this;
        return render.call(this, ...args);
      };
    });
  });
  await page.goto('http://127.0.0.1:3002/');
  await page.waitForFunction(() => window.main && window.hud && window.sky && window.useStore?.getState().hasHydrated);
  const samples = await page.evaluate(async () => {
    const state = window.useStore.getState;
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const hud = window.hud;
    const events = hud.__r3f.root.getState().setEvents;
    const results = [];
    function sample(playing, sharpen) {
      const effects = [];
      window.main.traverse(obj => {
        for (const child of obj.__r3f?.children ?? []) {
          if (child.object?.blendMode) effects.push(child.object);
        }
      });
      const bloom = effects.find(e => e.name === 'BloomEffect');
      const sharp = effects.find(e => e.name === 'AIUpscalingEffect');
      if (!bloom || !effects.find(e => e.name === 'ToneMappingEffect')) throw Error('Missing core effects');
      if (!!sharp !== sharpen) throw Error('Sharpen toggle did not propagate');
      if (hud !== window.hud || hud.__r3f.root.getState().setEvents !== events) throw Error('HUD or event setter replaced');
      let sprites = 0;
      hud.traverse(o => { if (o.isSprite) sprites++; });
      if (sprites !== (playing ? 0 : 6)) throw Error('Unexpected HUD sprite count ' + sprites);
      results.push(bloom._listeners.change.length);
    }
    for (let i = 0; i < 4; i++) {
      state().setWorkspaceMode('animation');
      state().updateEnginePreferences({ aiUpscalingEnabled: true });
      await wait(650);
      sample(false, true);
      state().setWorkspaceMode('level');
      state().updateEnginePreferences({ aiUpscalingEnabled: false });
      await wait(650);
      sample(false, false);
      const sky = window.sky;
      const skyEvents = sky.__r3f.root.getState().setEvents;
      state().togglePlay();
      await wait(800);
      sample(true, false);
      state().stopPlay();
      await wait(700);
      sample(false, false);
      if (sky !== window.sky || sky.__r3f.root.getState().setEvents !== skyEvents)
        throw Error('Sky portal or its event setter replaced during simulation');
    }
    return results;
  });
  console.log('Bloom change listeners', samples);
  assert.ok(samples.every(n => n === 1));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
