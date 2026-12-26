import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useStore } from './useStore';
import { useAssetStore } from './useAssetStore';
import { usesLuaRunner } from '../utils/scriptMode';

const source = 'https://example.invalid/original.glb';
const output = 'https://example.invalid/result.glb';
const state = useStore.getState;
const network = vi.fn();
function reply(data: object) {
  network.mockResolvedValueOnce(Response.json(data));
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', network.mockReset());
  useStore.setState({meshyApiKey:'fixture', aiGenerationTasks:[], objects:[]});
  useAssetStore.setState({assets:[],customAssets:[]});
  state().addObject({id:'model',name:'Example',type:'gltf',url:source,
    position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]});
  useAssetStore.getState().addAsset({id:'source',name:'Original',type:'model',url:source});
});
afterEach(()=>{vi.useRealTimers(); vi.unstubAllGlobals()});

it('keeps the original and shared asset for legacy keys', async()=>{
  for (const key of ['','empty',' msy_dummy_legacy ']) {
    state().setMeshyApiKey(key);
    await state().rigModelAsset('model');
    expect(await state().generateAiAsset('gate','stylized')).toBe('');
  }
  await vi.advanceTimersByTimeAsync(60000);
  expect(network).not.toHaveBeenCalled();
  expect(state().aiGenerationTasks).toEqual([]);
  expect(state().objects[0].url).toBe(source);
  expect(useAssetStore.getState().assets[0].url).toBe(source);
});

it('keeps one generation ID until refinement returns a model', async()=>{
  reply({result:'preview'});
  reply({status:'SUCCEEDED'});
  reply({result:'refined'});
  reply({status:'SUCCEEDED',model_urls:{glb:output}});
  const id=await state().generateAiAsset('gate','stylized');
  await vi.advanceTimersByTimeAsync(5000);
  expect(state().aiGenerationTasks[0]).toMatchObject({id,stage:'refine',status:'IN_PROGRESS'});
  await vi.advanceTimersByTimeAsync(5000);
  expect(state().aiGenerationTasks[0]).toMatchObject({id,status:'SUCCEEDED',url:output});
  expect(state().objects.filter(o=>o.url===output)).toHaveLength(1);
  expect(network).toHaveBeenCalledTimes(4);
});

it('keeps the source asset when rigging returns a separate model', async()=>{
  reply({result:'rig'});
  reply({status:'SUCCEEDED',result:{rigged_character_glb_url:output}});
  await state().rigModelAsset('model');
  await vi.advanceTimersByTimeAsync(5000);
  expect(state().objects[0].url).toBe(output);
  expect(useAssetStore.getState().assets.map(a=>a.url)).toEqual([source,output]);
});

it.each(['missing result','scene change','new target','request failed'])('rejects %s',async(reason)=>{
  reply({result:'rig'});
  if(reason==='request failed') network.mockRejectedValueOnce(new Error('offline'));
  else reply({status:'SUCCEEDED',model_url:reason==='missing result'?undefined:output});
  await state().rigModelAsset('model');
  await vi.advanceTimersByTimeAsync(1);
  if(reason==='scene change') useStore.setState({sceneId:'other'});
  if(reason==='new target') state().updateObject('model',{url:'other'});
  await vi.advanceTimersByTimeAsync(20000);
  expect(state().aiGenerationTasks[0].status).toBe('FAILED');
  expect(state().objects[0].url).toBe(reason==='new target'?'other':source);
  expect(useAssetStore.getState().assets.map(a=>a.url)).toEqual([source]);
  expect(network.mock.calls.length).toBeLessThanOrEqual(2);
});

it('keeps editing modes out of Lua playback and accepts explicit Lua',()=>{
  for(const ext of ['ts','py','txt','json']) expect(usesLuaRunner({name:'file.'+ext})).toBe(false);
  expect(usesLuaRunner({name:'legacy.js',scriptLanguage:'lua'})).toBe(true);
  expect(usesLuaRunner({name:'file.lua',scriptLanguage:'python'})).toBe(false);
});
