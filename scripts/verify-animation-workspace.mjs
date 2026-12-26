import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { chromium } from 'playwright';
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = x;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((x) => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(x).toString('base64');
      this.onloadend?.();
    });
  }
};
const scene = new THREE.Group();
scene.name = 'PreviewRig';
const geom = new THREE.BoxGeometry(1, 2, 0.6);
const skin = [],
  weights = [];
for (let i = 0; i < geom.attributes.position.count; i++) {
  skin.push(geom.attributes.position.getY(i) > 0 ? 1 : 0, 0, 0, 0);
  weights.push(1, 0, 0, 0);
}
geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
const mesh = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial({ color: '#ed8336' }));
mesh.name = 'Body';
const root = new THREE.Bone();
root.name = 'RootBone';
const arm = new THREE.Bone();
arm.name = 'SwingBone';
arm.position.y = 0.4;
root.add(arm);
mesh.add(root);
const head = new THREE.Bone(); head.name='Head'; head.position.set(0,1,0);
const hand = new THREE.Bone(); hand.name='Hand'; hand.position.set(0.7,0.1,0);
const foot = new THREE.Bone(); foot.name='Foot'; foot.position.set(0,-0.9,0);
root.add(head,foot);arm.add(hand);
for(const bone of [head,hand,foot]) { const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12,12,12),new THREE.MeshStandardMaterial({color:'#82badb'}));bone.add(marker); }
mesh.bind(new THREE.Skeleton([root, arm,head,hand,foot]));
scene.add(mesh);
const times = [0, 1, 2],
  q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.8).toArray();
const clips = [
  new THREE.AnimationClip('Bob', 2, [
    new THREE.VectorKeyframeTrack('RootBone.position', times, [0, 0, 0, 0, 1, 0, 0, 0, 0]),
  ]),
  new THREE.AnimationClip('Wave', 2, [
    new THREE.QuaternionKeyframeTrack('SwingBone.quaternion', times, [0, 0, 0, 1, ...q, 0, 0, 0, 1]),
  ]),
  new THREE.AnimationClip('Stretch', 2, [
    new THREE.VectorKeyframeTrack('RootBone.scale', times, [1, 1, 1, 1.4, 1.6, 1, 1, 1, 1]),
  ]),
];
const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
const out='node_modules/.cache/animation-workspace-review';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000},recordVideo:{dir:out,size:{width:1440,height:1000}}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const checks=[];function check(name,pass,data){checks.push({name,pass,data});console.log(name,pass?'PASS':JSON.stringify(data));if(!pass)throw Error(name);}
try {
await page.goto('http://127.0.0.1:3002/');await page.waitForFunction(()=>window.useStore?.getState().hasHydrated);
await page.evaluate(async url=>{window.s=window.useStore;window.s.setState({showRecoveryModal:false,isPlaying:false,workspaceMode:'level'});const {_roots}=await import('/node_modules/.vite/deps/@react-three_fiber.js');window.r=()=>_roots.get(document.querySelector('canvas'))?.store.getState();window.s.getState().addObject({id:'focus-rig',name:'Focus Rig',type:'gltf',url,position:[3,1,-2],rotation:[0,0.4,0],scale:[1.5,1.5,1.5]});window.s.getState().addObject({id:'other-rig',name:'Other Rig',type:'gltf',url,position:[-4,1,0],rotation:[0,0,0],scale:[.8,.8,.8]});},'data:model/gltf-binary;base64,'+Buffer.from(bytes).toString('base64'));
await page.waitForFunction(()=>window.r()?.scene.getObjectByName('focus-rig')?.children.length);await page.waitForTimeout(1000);
const saved=await page.evaluate(()=>({camera:window.r().camera.position.toArray(),target:window.r().controls.target.toArray(),environment:JSON.stringify(window.s.getState().environment),objects:JSON.stringify(window.s.getState().objects)}));
await page.screenshot({path:`${out}/level-before.png`});
await page.evaluate(()=>{window.s.getState().selectObject('focus-rig');window.s.getState().setWorkspaceMode('animation');window.__STELLAR_ANIMATION_DEBUG__=true;});await page.waitForFunction(()=>window.s.getState().activeClonedScene?.userData.id==='focus-rig'&&window.r().scene.background?.getHex?.()===0);await page.waitForTimeout(800);
check('black isolated view',await page.evaluate(()=>window.r().scene.background.getHex()===0&&!window.r().scene.getObjectByName('other-rig').visible&&!window.r().scene.getObjectByName('ground')?.visible&&!!window.r().scene.getObjectByName('Animation Preview Lighting')));
await page.evaluate(()=>window.s.getState().setState);const baseline=await page.evaluate(()=>{const st=window.s.getState(),r=st.activeClonedScene;const b=[];r.traverse(n=>{if(n.isBone)b.push({name:n.name,p:n.position.toArray(),q:n.quaternion.toArray(),s:n.scale.toArray()});});return b;});
await page.evaluate(()=>window.s.setState({tracks:['Head','Hand','Foot','RootBone'].flatMap(boneName=>['position','rotation','scale'].map(property=>({boneName,property,keyframes:{0:property==='scale'?[1,1,1]:[0,0,0],30:property==='scale'?[1,1,1]:[0,0,0]}})))}));
for(const name of ['Head','Hand','Foot','RootBone']){
 await page.locator('[data-animation-bone="'+name+'"]').locator('span').evaluate(el=>el.click());await page.waitForTimeout(700);
 const data=await page.evaluate(name=>{const st=window.s.getState();st.activeClonedScene.updateWorldMatrix(true,true);const b=st.activeClonedScene.getObjectByName(name);return {selected:st.selectedBoneId,expected:b.getWorldPosition(window.r().camera.position.clone()).toArray(),target:window.r().controls.target.toArray(),distance:window.r().controls.getDistance()};},name);
 check(`${name} timeline focuses world position`,data.selected===name&&Math.hypot(...data.target.map((v,i)=>v-data.expected[i]))<.001,data);await page.screenshot({path:`${out}/${name}.png`});
}
const focusPose=await page.evaluate(()=>{const b=[];window.s.getState().activeClonedScene.traverse(n=>{if(n.isBone)b.push({name:n.name,p:n.position.toArray(),q:n.quaternion.toArray(),s:n.scale.toArray()});});return b;});check('focusing does not change bone transforms',JSON.stringify(focusPose)===JSON.stringify(baseline));
// A transform-channel keyframe owns its bone, and a same-bone click retains manual orbit.
await page.locator('[data-animation-bone="Hand"]').locator('span').evaluate(el=>el.click());await page.waitForTimeout(600);
const row=page.locator('[data-animation-track-group="Hand"]');await row.getByText('position',{exact:true}).evaluate(el=>el.click());await page.waitForTimeout(500);
await page.mouse.move(930,260);await page.mouse.down();await page.mouse.move(970,290,{steps:8});await page.mouse.up();await page.mouse.wheel(0,120);await page.waitForTimeout(400);const manual=await page.evaluate(()=>({camera:window.r().camera.position.toArray(),target:window.r().controls.target.toArray()}));
await row.getByTitle('Frame 30 Keyframe',{exact:true}).first().evaluate(el=>el.click());await page.waitForTimeout(500);const after=await page.evaluate(()=>({camera:window.r().camera.position.toArray(),target:window.r().controls.target.toArray()}));check('same-bone keyframe retains manual camera',Math.hypot(...after.camera.map((v,i)=>v-manual.camera[i]))<1e-8&&Math.hypot(...after.target.map((v,i)=>v-manual.target[i]))<1e-8,{manual,after});
for(const property of ['rotation','scale']) {await row.locator('[data-animation-channel="'+property+'"]').getByTitle('Frame 30 Keyframe',{exact:true}).evaluate(el=>el.click());await page.waitForTimeout(250);check(property+' keyframe retains bone and camera',await page.evaluate(manual=>{const r=window.r();return window.s.getState().selectedBoneId==='Hand'&&r.camera.position.distanceTo(r.camera.position.clone().fromArray(manual.camera))<1e-8;},manual));}
await page.locator('[data-animation-track-group="Foot"]').getByTitle('Frame 0 Keyframe',{exact:true}).first().evaluate(el=>el.click());await page.waitForTimeout(600);check('different-bone keyframe selects owner',await page.evaluate(()=>window.s.getState().selectedBoneId==='Foot'));
await page.mouse.move(930,260);await page.mouse.wheel(0,120);await page.keyboard.press('f');await page.waitForTimeout(500);check('F shortcut reframes selected bone',await page.evaluate(()=>{const r=window.r(),bone=window.s.getState().activeClonedScene.getObjectByName('Foot');bone.updateWorldMatrix(true,false);return r.controls.target.distanceTo(bone.getWorldPosition(r.camera.position.clone()))<.001;}));
await page.evaluate(()=>window.s.getState().setSelectedBoneId('not-a-bone'));await page.waitForTimeout(500);check('missing bone safe',errors.length===0,errors);
for(let i=0;i<3;i++){
 await page.evaluate(()=>window.s.getState().setWorkspaceMode('level'));await page.waitForTimeout(700);const restored=await page.evaluate(()=>({camera:window.r().camera.position.toArray(),target:window.r().controls.target.toArray(),env:JSON.stringify(window.s.getState().environment),other:window.r().scene.getObjectByName('other-rig').visible,lighting:!!window.r().scene.getObjectByName('Animation Preview Lighting')}));
 check(`level restored cycle ${i}`,Math.hypot(...restored.camera.map((v,j)=>v-saved.camera[j]))<.001&&Math.hypot(...restored.target.map((v,j)=>v-saved.target[j]))<.001&&restored.env===saved.environment&&restored.other&&!restored.lighting,restored);
 if(i<2){await page.evaluate(()=>{window.s.getState().selectObject('focus-rig');window.s.getState().setWorkspaceMode('animation');});await page.waitForTimeout(700);}
}
await page.screenshot({path:`${out}/level-after.png`});
await page.evaluate(()=>{window.s.getState().selectObject('focus-rig');window.s.getState().setWorkspaceMode('animation');});await page.waitForTimeout(700);await page.evaluate(()=>window.s.getState().setAnimationTargetId('other-rig'));await page.waitForFunction(()=>window.s.getState().activeClonedScene?.userData.id==='other-rig');await page.waitForTimeout(700);check('target switching preserves live instance and isolation',await page.evaluate(()=>!window.r().scene.getObjectByName('focus-rig').visible&&window.r().scene.getObjectByName('other-rig').visible));

await page.evaluate(()=>window.s.getState().setAnimationTargetId('focus-rig'));await page.waitForFunction(()=>window.s.getState().activeClonedScene?.userData.id==='focus-rig');await page.waitForTimeout(500);
await page.getByText('Bob',{exact:true}).first().evaluate(el=>el.click());await page.evaluate(()=>window.s.getState().setCurrentFrame(15));await page.waitForTimeout(250);await page.evaluate(()=>window.s.getState().setSelectedBoneId('Head'));await page.waitForTimeout(500);
check('focus uses animated pose at scrub time',await page.evaluate(()=>{const st=window.s.getState(),r=window.r(),head=st.activeClonedScene.getObjectByName('Head');st.activeClonedScene.updateWorldMatrix(true,true);return r.controls.target.distanceTo(head.getWorldPosition(r.camera.position.clone()))<.001;}));
await page.evaluate(()=>window.s.getState().setIsPlayingAnimation(true));await page.waitForTimeout(500);check('playback after focus advances',await page.evaluate(()=>window.r().scene.userData.editorAnimationPreview.frame>15));await page.evaluate(()=>window.s.getState().setIsPlayingAnimation(false));
await page.evaluate(()=>window.s.getState().setWorkspaceMode('level'));await page.waitForTimeout(500);await page.getByRole('button',{name:/Category:/}).click();
await page.getByRole('button',{name:'Animations',exact:true}).click();
await page.getByTitle('Focus Rig · Wave',{exact:true}).click();
await page.waitForTimeout(300);const hierarchyBefore=await page.evaluate(()=>window.r().scene.userData.modelAnimations['focus-rig'].time);await page.waitForTimeout(400);check('hierarchy clip preview still advances',await page.evaluate(t=>{const d=window.r().scene.userData.modelAnimations['focus-rig'];return d.mode==='hierarchy'&&d.clip==='Wave'&&d.time!==t;},hierarchyBefore));await page.getByTitle('Focus Rig · Wave',{exact:true}).click();
check('Content Browser stops hierarchy preview',await page.evaluate(()=>!window.s.getState().hierarchyAnimationPreview));
await page.evaluate(()=>{const st=window.s.getState();st.addObject({id:'runtime-floor',name:'Runtime Fixture Floor',type:'mesh',geometry:'box',position:[0,-1,0],rotation:[0,0,0],scale:[30,1,30],anchored:true,physics:'fixed'});st.setActivePlayerId('focus-rig');st.updateObject('focus-rig',{parentId:'starter_player',position:[8,3,0],animationMap:{idle:'Bob',walk_fwd:'Wave',run_fwd:'Stretch',jump:'Wave',fall:'Wave'}});st.updateGameplaySettings({cameraFixed:true,fixedCameraPosition:[0,8,15],fixedCameraRotation:[-.4,0,0]});st.togglePlay();});await page.waitForTimeout(1800);
await page.waitForFunction(()=>window.r().scene.userData.characterMovement,{},{timeout:10000});const runtimeBefore=await page.evaluate(()=>window.r().scene.userData.characterMovement.position);await page.keyboard.down('w');await page.waitForTimeout(600);const runtime=await page.evaluate(()=>{const d=window.r().scene.userData.characterMovement,m=window.r().scene.userData.modelAnimations['focus-rig'];return{position:d.position,heading:d.heading,modelQuaternion:m.root.getWorldQuaternion(window.r().camera.quaternion.clone()).toArray(),intent:d.intent,role:d.role,clip:m.clip,time:m.time,mode:m.mode};});await page.keyboard.up('w');check('runtime movement and locomotion preserved',Math.hypot(runtime.position.x-runtimeBefore.x,runtime.position.z-runtimeBefore.z)>.1&&runtime.mode==='runtime'&&runtime.time>0&&runtime.clip==='Wave'&&runtime.role==='walk',runtime);
check('runtime automatic facing follows movement',new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion().fromArray(runtime.modelQuaternion)).dot(new THREE.Vector3().fromArray(runtime.intent).normalize())>.9,runtime);await page.evaluate(()=>window.s.getState().stopPlay());
check('no browser errors',errors.length===0,errors);
fs.writeFileSync(`${out}/results.json`,JSON.stringify({checks,errors,baseline},null,2));
} finally {await context.close();await browser.close();}





