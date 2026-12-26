<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/f4f37bde-a0fe-430c-828e-b5c97de1b69c

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

## Task 1 — Project saving, loading, assets and recovery

Codex verified the local changes based on 71ec046 with an isolated Chrome session on port 3002. The temporary server and browser were closed. Port 3001 and user projects were left alone.

Run `node scripts/verify-project-recovery.mjs` with Vite serving 127.0.0.1 on port 3002. The test uses disposable browser storage. File → Restore Previous Project holds one prior project in the current browser origin. Keep downloaded .stellar copies for longer-term backups.

## Task 2 — Remove unsafe mocks and misleading claims

Codex verified the local changes based on 71ec046 in isolated Chrome on port 3002. The browser and temporary server were closed. Run `node scripts/verify-feature-claims.mjs` against Vite on 127.0.0.1 port 3002. The check intercepts Meshy requests. Successful responses are fixtures in `src/store/meshy.test.ts`. Live provider behavior was not tested. Existing aiUpscaling preference keys remain compatible.

## Task 3 — Simplify toolbar and viewport overlays

Codex verified the local changes based on 71ec046 in isolated Chrome on port 3002. The temporary browser and server were closed. Run `node scripts/verify-toolbar.mjs` with Vite on 127.0.0.1 port 3002. Performance Monitor uses the existing showFpsCounter preference. Terrain Sculpt has no viewport implementation and is marked unavailable.

## Task 4 — Simplify the Properties Inspector

Codex verified the local changes based on 71ec046 in isolated Chrome on port 3002. The temporary server and browser were closed. Run `node scripts/verify-inspector.mjs` against Vite on 127.0.0.1 port 3002 to check contextual sections, property edits, service selection and reload.

## Task 5 — Camera settings and keyboard handling

Codex verified the local changes based on 71ec046 in isolated Chrome. Test browsers closed. Vite remains on 127.0.0.1 port 3002 for user preview. Run `node scripts/verify-camera-settings.mjs` and `node scripts/camera-keyboard-check.mjs` there. Both camera selectors share gameplaySettings.cameraMode. Old environment modes are read on import. Play captures the editor pose and Stop restores it after orbit controls mount. Keyboard routing is centralized in useEditorKeyboard. Inspector, toolbar, recovery, TypeScript and 81 unit checks passed. Recovery emitted GLTF texture warnings.

## Task 6 — Reorganize primary workspaces

Codex verified the 71ec046 working tree in isolated Chrome on the existing port 3002. Browsers closed, user preview still running. Build, Animate and Gameplay share the existing scene. Gameplay contains Scripts, Events, Variables, Quests and a desktop Player Settings shortcut. Legacy script navigation opens Scripts without creating an object. Inferred facial mappings stay local until edited. Run `node scripts/verify-workspaces.mjs` for scene neutrality, script editing, simulation return and recovery. Toolbar, Inspector, camera, language controls, TypeScript and 87 unit tests passed. Animation target selection remains Task 7.

## Task 7 — Animation Suite and target selection

Codex verified the 71ec046 working tree in isolated Chrome. Test browsers closed, existing Vite user preview remains on 3002. Scripts previously became animation targets and panels chose independent fallbacks. Animate, Rig and Expressions now use a shared validated target. Target changes retain timeline drafts. Run scripts/verify-animation-targets.mjs, scripts/verify-editor-animation-playback.mjs and scripts/verify-animation-workspace.mjs with Node. Generated skinned fixtures passed playback, focus, hierarchy and runtime checks. Workspace navigation, recovery, TypeScript and 93 unit tests passed. Blair unavailable at the prior Downloads path. Full facial authoring and new skeleton persistence were outside this check.

## Task 8 — Consolidate project assets and prefabs

Codex verified the working tree based on 71ec046 in isolated Chrome on the existing port 3002. Test browsers closed. Vite remains available for user preview. Explorer previously moved originals into the vault and event spawning only created primitives. Save Prefab or drag an Explorer object into the Content Browser to copy its hierarchy. Click or drag a prefab to place an independent copy. Source scenes still own their vault templates. Clear Scene keeps them. Deleting the source scene removes its templates after confirmation unless referenced by a spawn action. Animations uses active scene clips and hierarchy playback. Run scripts/verify-prefabs.mjs, scripts/verify-content-browser.mjs, scripts/verify-project-recovery.mjs and scripts/verify-animation-workspace.mjs with Node. These passed along with TypeScript and 96 unit tests.

## Task 9 — Separate the global store into focused modules

Codex verified the working tree based on 71ec046 with isolated Chrome sessions on the existing user preview at port 3002. Test browsers closed. Vite remains running. The pre-refactor source backup is under node_modules/.cache/stellar-task9-baseline.

Keep importing useStore and its public helpers from src/store/useStore.ts. It composes one Zustand store with one undo history and persistence layer. Edit the relevant module under project, scene, selection, editor, environment, gameplay, animation, scripting, assets or preferences. Declare the shared contract in types.ts, include owned keys in the module's Pick, and use SliceContext for cross-module actions. Project storage, recovery and subscriptions live under project. No project migration is required.

All 290 initial entries matched the original in Chrome. All 292 template tokens matched, including whitespace inside generated scripts. TypeScript and all 290 Vitest tests passed with three workers. SkeletonSync now supplies a real scene target for its undo and redo checks. Run the project-recovery, workspaces, prefabs, animation-targets, editor-animation-playback and camera-settings verification scripts individually with Node. These passed, including a separate camera run after a zoom tolerance miss under concurrent load.

## Task 10 — Separate viewport rendering, gameplay and editing systems

Codex verified the working tree based on 71ec046 using isolated Chrome on the existing user preview at port 3002. Temporary browsers closed. User preview remains running. Source backup and isolated Vite build are in node_modules/.cache/stellar-task10-baseline and node_modules/.cache/task10-build.

Keep external imports on src/components/Viewport.tsx. The implementation in components/viewport/Viewport.tsx assembles the canvas. SceneRenderer owns the physics boundary, SceneObject registers the active body through PlayerBinding, and PlayerController calls GameplayCamera before camera-relative movement. Keep that update order and one controller. LightingSystem and Atmosphere share cloud uniforms through CloudLighting. The split preserves all 19 frame callbacks and 62 template tokens.

TypeScript, 290 tests and a Vite build passed. Vite warned about bundle size. Chrome checks covered toolbar, camera settings, character preview and movement, editor animation playback, animation workspace and prefab placement. Direct cube gizmo drag and keyboard undo restored the original height. Updated the movement test to match the Simulate accessible name. Generated rigs were used because the previous Blair file path is unavailable. Full visual parity for every effect and painting mode was not tested.

## Task 11 — Split the Inspector into focused modules

Codex verified the working tree based on 71ec046 with isolated Chrome on the existing user preview at port 3002. Test browsers closed. User preview remains running. Backup and isolated Vite build are in node_modules/.cache/stellar-task11-baseline and node_modules/.cache/task11-build.

Keep the public InspectorPanel import and flare presets. The 187-line inspector/InspectorPanel.tsx routes selections and preserves panel state. WorldProperties assembles world and lighting sections. Controls subscribe to the state they need. Section owns expansion, playerTarget resolves the player, CameraModeControl serves both camera views and useMaterialChange shares material edits.

Run node scripts/verify-inspector.mjs and node scripts/lens-flare-manager-check.mjs. Chrome passed object edits, player and camera controls, world settings, recovery, multi-selection, foliage, mesh picker opening and dismissal, empty selection and 20 flare checks. Object, player and lighting screenshots matched the baseline byte for byte. TypeScript, 290 tests and production build passed. The large bundle warning remains. Individual combinations of all effects and asset replacements were not exhaustively tested.

## Task 12 — Integrated regression and performance verification

Codex tested the dirty working tree based on 71ec046 using the existing port 3002 and isolated Chrome sessions. Test sessions closed, user preview remains running. The baseline is in node_modules/.cache/stellar-task12-baseline and test logs and isolated build in node_modules/.cache/t12. No runtime source changes. The original audit cleanup item remains separate following the Inspector split.

TypeScript, 290 Vitest tests, production build and 14 browser suites passed. Coverage included recovery, Content Browser, prefabs, workspace switching, feature claims with services intercepted, Inspector, toolbar, camera, character movement, animation targets, editor playback, animation workspace, lens flares and 27 gravity scenario checks. The gravity test used the cached Blair model matching the archived original. Vite warned about the 4.77 MB main JavaScript chunk (1.53 MB gzip).

Run node scripts/verify-viewport-performance.mjs alone on 3002. Chrome 159 headless, Radeon 660M, 1366 × 820 window, 814 × 473 drawing buffer. Five-second samples in development averaged 79.1 FPS Build, 79.2 Simulate and 67.2 with 100 extra cubes. Frame intervals at the 95th percentile were 27.7, 27.8 and 28.2 ms respectively. This establishes a local baseline only.

Open finding — top-right orientation gizmo retains six textures per Simulate cycle. Renderer texture counts rose 33 → 39 → 45 → 51. A separate WebGL allocation trace showed 48 unmatched texture allocations after eight cycles and a four-second wait. Disabling only GizmoHelper in an isolated browser response held the count at 27 across eight cycles. Inspect GizmoViewport axis head CanvasTexture disposal on unmount. Recheck for stable texture counts with the gizmo visible and interactive after each exit. No long-session memory budget or cross-device comparison was tested.

## Orientation gizmo texture leak — resolved

Codex verified the working tree based on 71ec046 in isolated Chrome on the existing port 3002. Sessions closed, user preview remains running. Baseline in node_modules/.cache/gizmo-baseline. OrientationGizmo releases its private sprite maps on unmount and computes pointer rays in the HUD camera. The original gizmo also missed axis clicks in the isolated test.

Run node scripts/verify-orientation-gizmo.mjs. Ten cycles previously grew from 33 to 93 textures. After cleanup all Build samples stayed at 33 and Simulate at 27. A separate eight-cycle WebGL trace confirmed six original textures retired and zero net growth. X-axis snap, scene selection, vertical drag, undo and TypeScript passed.

## Dead code and development artifact cleanup

Codex verified the working tree based on 71ec046 in isolated Chrome on the existing port 3002. Test sessions closed. User preview remains running. The recoverable baseline is in node_modules/.cache/stellar-cleanup-baseline. All 46 moved files matched the originals by hash. See artifacts/root-diagnostics for historical probes, screenshots and generated output. Previously ignored artifacts remain local. Keep new diagnostic captures under artifacts or node_modules/.cache.

Removed unused selectors, duplicate helpers, debug prints and discarded marquee calculations. Kept animation registry loading, final marquee selection, script output and serialization compatibility. Removed four unused development dependencies and restored optional platform entries required for npm ci. Existing dependency versions and integrity hashes were unchanged. An isolated npm ci with install scripts disabled, TypeScript, workspace and clean-install builds, 290 tests and eight Chrome checks passed. The large bundle warning remains.

The optional noUnusedLocals check now only flags the existing env binding in vite.config.ts. Left the shared server config untouched. The original marquee also selected the empty Starter Player at the origin. ToastContainer has no mount despite active toast producers. These are separate behavior issues.

## Notifications and marquee selection

Codex verified the 71ec046 working tree in isolated Chrome on the existing 3002 preview. Test browsers closed. User preview remains running. Baseline in node_modules/.cache/stellar-notify-baseline. Separate assistant and offline router edits occurred during testing and were left untouched.

The root now mounts ToastContainer once. Marquee bounds and group resolution exclude service folders, and additive drags use the pre-click selection. Run node scripts/verify-notifications-marquee.mjs for failed project load, warning, information, prefab success, expiry, dismissal, default selection, nested player groups, empty space, Shift selection and Explorer access. This passed with TypeScript, 284 current tests and the production build. The existing large chunk warning remains.

## Production bundle optimization

Codex owns isolated Chrome checks on the existing port 3002 preview. Baseline at 71ec046 plus working changes in node_modules/.cache/stellar-bundle. Scope covers simulation and animation panel loading.
Verified in isolated Chrome with node scripts/verify-production-bundle.mjs <build-directory>. Startup including the serialization worker fell from 4,707,339 to 2,323,852 bytes. First Simulate loads physics once. Animation panels load on Animate. The large chunk warning remains. TypeScript, 284 tests, movement, animation targets and ten gizmo simulation cycles passed. Test sessions closed, existing 3002 preview left running.

## Task 13 — Integrated regression and stability testing

Codex tested the 71ec046 working tree with local changes using isolated Chrome contexts on the existing 3002 preview. Runtime source matched the pre-test copy. The production test served built index-CLGDNmHR.js and Simulation-CwSna-NQ.js inside the isolated browser on the same origin. Logs, baseline and diagnostic scripts are local under node_modules/.cache/t13. No engine behavior was changed.

TypeScript, the production build and 284 unit tests passed. The 17 workflow suites passed on final runs, including 27 gravity checks with cached Blair. The notification assertion saw zero alerts immediately after finding the expected alert under concurrent load. The unmodified suite passed alone. Meshy calls were intercepted. The Vite large chunk warning remains.

Run node scripts/verify-integrated-project.mjs on 3002 for 1,000 added boxes, a door GLB and PNG map, Save As, fresh browser import, recovery, decoded texture and geometry checks, workspace draft preservation and undo/redo for transforms, gravity, FOV and keyframes. The fixture saved 3,520,713 bytes.

Run node scripts/verify-production-bundle.mjs dist --soak after a production build. This checks 50 physical drops and resets, renderer identity, authored data, GPU counts and lazy requests. The heap readings are diagnostic and require separate review even on a passing run. From cycles 5 to 50, 169 geometries, 33 textures and 19 programs were stable. Post-GC heap rose from 20.77 to 38.17 MiB. Stability remains open.

- Orientation gizmo. In a separate production run, cycles 5 to 15 retained 60 more 64 by 64 canvases and 10 more portal scenes through root subscriptions. The installed Fiber Portal subscribes to previousRoot without cleanup. In an isolated response with only the gizmo disabled, DOM nodes stayed at 665 through 50 cycles and heap still grew from 18.93 to 26.56 MiB. The earlier GPU texture disposal fix still passes.
- Post-processing. With no simulation, a 25-second idle interval increased retained EffectPass objects from 18 to 175. Heap paths lead through a single BloomEffect change listener array to old passes and scenes. The composer wrapper removes passes without detaching their effect listeners. Recheck both paths with heap snapshots after repairs.

Standalone development benchmark on Chrome 159, Radeon 660M averaged 72.9 FPS Build, 72.5 Simulate and 65.9 with 100 extra cubes. The loaded p95 interval was 34.7 ms. Test sessions closed. The existing 3002 preview remains running.

## Tasks 13A–13C — Rendering memory and stability

Codex owns isolated Chrome checks on existing 3002. Backup and diagnostics in node_modules/.cache/t13fix, working tree 71ec046.

Production build index-B6Mxr8lG passed isolated Chrome checks on 3002. The composer releases old passes after detaching reused effects. The gizmo keeps one HUD portal per viewport and removes the axis sprites during simulation. PortalEvents breaks Fiber 9.6's chain of previous event setters in both the HUD and sky portals. Recheck these workarounds on dependency upgrades, especially the protected EffectPass.setEffects API.

Run node scripts/verify-render-lifetimes.mjs and node scripts/verify-orientation-gizmo.mjs against Vite. Both passed alongside flare checks, TypeScript and 284 tests. Production diagnostics under node_modules/.cache/t13fix/recheck include idle.mjs, probe.mjs, count.cjs and logs. A 25-second idle interval, cycles 5 and 49 and the post-cycle 50 idle snapshot all showed one EffectPass, seven CanvasRenderingContext2D instances and one named setEvents closure. All 50 drops and resets passed. Heap rose 18.82 to 20.68 MiB between cycles 5 and 50. Compiled code was the largest increase. Sampled counts stayed at 169 geometries, 33 textures and 19 programs after warmup. Test browsers closed. Existing preview remains running.

## Task 14 — Project and asset durability

Codex is testing on existing port 3002 with isolated Chrome sessions. Working tree 71ec046 backup and logs under node_modules/.cache/t14.

Task 14 supersedes the recovery limit in Task 1 and scene ownership in Task 8. File > Restore Previous Project opens the newest backup. File > Recovery history appears with two or more entries and lists up to three project switches on this browser origin. Download .stellar copies for long-term retention. If IndexedDB cannot commit a backup, the switch stops. Old single backups are recognized. Legacy scene vaults migrate into projectPrefabs on load, retaining their source ID as a namespace for Gameplay events. Prefab deletion is project-wide and separate from scene undo.

Isolated Chrome passed verify-project-durability, verify-project-recovery, verify-prefabs and verify-integrated-project on 3002. Coverage included active and inactive source deletion, legacy migration, 8.9 MB PNG recovery, forced transaction rollback, partial import cleanup and 1,000 added objects with mounted GLB and decoded material. Earlier GLTF warnings did not recur. TypeScript, 284 tests and production build index-CmN2MdRT passed with the existing chunk warning. Test sessions closed. Existing server remains running.

## Task 15 — Stable version-control checkpoint

Codex owns the isolated checkpoint checkout and Chrome checks on loopback port 3002. Baseline 71ec046. Local working copies and diagnostic logs are in node_modules/.cache/t15. The checkpoint retains the three previously tracked compatibility models and the repository Vite defaults. It excludes private projects, recordings, generated test output and local network overrides.

To inspect the milestone without overwriting current work, use `git worktree add --detach ../stellar-task15 stellar-task15-stable`. In that directory use `npm ci`, `npm run lint`, `npm test -- run --maxWorkers=3 --minWorkers=1` and `npm run build`. For browser tests use installed Chrome and `npx vite --host 127.0.0.1 --port 3002 --strictPort`. Run `node scripts/verify-project-durability.mjs`, `node scripts/verify-render-lifetimes.mjs` and `node scripts/verify-production-bundle.mjs dist` separately. The optional character jump and gravity scripts need a local GLB via STELLAR_BLAIR_MODEL. No personal model is bundled with the tests.

## GitHub main integration

Codex integrated the Task 15 checkpoint with 4e98cee in an isolated checkout on port 3002. The stable editor already incorporates the zinc and blue styling, material defaults, debris emitter and celestial culling changes. Keep the locked dependencies, modular editor, legacy model URLs and archived diagnostics. The app metadata matches the editor description. The obsolete emitter patch stays removed from the repository. The server uses the checkpoint defaults without the unrestricted host override.

The original Task 15 tag and checkpoint branch identify the pre-merge version. Local integration logs and the checkout path are under node_modules/.cache/t15 in the original workspace.

## Tasks 17A and 17B — Local MCP and scene editing

See [Stellar MCP setup and permissions](mcp/README.md). Codex tested the local changes based on e9131c1 using the SDK stdio client and isolated Chrome contexts on port 3002. The regression covers paired session isolation, scene inspection, edits, permissions, undo and scene-change revocation. The temporary Vite server, test client and browser sessions were closed. Client registration remains optional and separate.

### Codex MCP demonstration — Relay Plaza

Codex registered stellar globally and used Codex app-server MCP calls for all 129 scene edits on the local Task 17 build based on e9131c1. Isolated Chrome sessions on 3002 handled pairing, export, reopening and simulation. All 49 scene entries matched after reopening and after Stop. The project and screenshots are in Downloads. Test sessions closed and temporary server stopped. Pair again for live editing.

### Task 17C — MCP assets and prefabs

Codex verified the five project asset tools in [the MCP guide](mcp/README.md) on the local e9131c1-based build with isolated Chrome sessions on port 3002. A GLB and image survived prefab placement, portable export and reopening. The live mesh now refreshes when texture slots change. Scene Undo excludes saved library entries. Temporary sessions and server closed. Local test artifacts are in node_modules/.cache/t17c.

### Task 17D — MCP gameplay integration

Codex verified [gameplay authoring and script permissions](mcp/README.md) on local changes based on e9131c1 using isolated Chrome sessions and Vite on 3002. The Relay Checkpoint export in Downloads was reopened and simulated. Its level-start chain completed the objective, awarded 50 points and hid the cube. Player inspector checks used a separate Starter Player fixture. Script access resets on disconnect. Temporary sessions and server closed. Test logs are in node_modules/.cache/t17d.

### Task 17E — MCP simulation and runtime diagnostics

Codex verified [simulation controls](mcp/README.md) on the local e9131c1-based build with isolated Chrome sessions on 3002. Direct Codex and SDK runs checked live Rapier motion, pause, resume, stop, ownership, diagnostics, restart, disconnect and restoration. The regression also checks export during preview and Undo. Simulation and diagnostic sharing require separate opt-ins. Temporary sessions and Vite closed. Test evidence is in node_modules/.cache/t17e.

### Task 17F — MCP visual verification

Codex verified [camera controls and viewport images](mcp/README.md#visual-verification-17f) on the local e9131c1-based build in isolated Chrome on port 3002. Relay Plaza was opened from an export. Direct Codex MCP calls returned two Build views, live simulation and the restored view after Stop. SDK checks covered framing, permissions, invalid poses and runtime camera protection. Temporary Vite and Chrome sessions closed. Evidence is in node_modules/.cache/t17f.

### Task 17G — MCP end-to-end verification

Codex tested the local e9131c1-based workspace through direct Codex MCP and the [SDK regression](mcp/README.md#integrated-regression-17g). Rendered captures exposed spatial culling overriding a gameplay visibility event. The integrated regression checks pixels before, during and after simulation, then repeats after a clean project import. SDK suite, 289 unit tests, TypeScript and production build passed. Isolated Chrome sessions and temporary Vite on 3002 closed. Evidence in node_modules/.cache/t17g.

## Task 18 — Stellar MCP checkpoint

Codex owns the local checkpoint `stellar-task18-mcp` based on e9131c1. Scope covers Tasks 17A–17G, the simulation and visibility fixes, and the end-to-end regression. Task 16 remains separate. Inspect without disturbing current work using `git worktree add --detach ../stellar-mcp-review stellar-task18-mcp`.

Verification uses an isolated checkout of the staged tree, temporary Vite on 127.0.0.1 port 3002 and isolated Chrome sessions. Run `npm ci`, start Vite as described in [the MCP guide](mcp/README.md), then run `node scripts/verify-mcp.mjs`. Local verification logs are under node_modules/.cache/t18 in the original workspace.

## Task 19 — Antigravity schema compatibility

Codex checked the local changes over 15b96dc after Antigravity released the files. The four tools absent from Antigravity's initial cache were the only schemas with tuple-style items. Fixed-length numeric arrays now cover eight fields. Fresh stdio discovery returned 33 tools, with 29 schemas unchanged. TypeScript, 289 tests and the isolated Chrome MCP regression passed. Codex closed its temporary Vite server on 3002 and released port 3002. Logs in node_modules/.cache/t19.

Antigravity's native retest on 3002 reported all 33 tools enabled. Codex matched the 33 distinct calls in the supplied report to the server manifest. All four previously missing tools worked, including a teleport event with XYZ coordinates. Antigravity verified permission gates, session isolation, simulation and native JPEG captures through Stop. Its apply_material and configure_player calls covered validation only. Successful writes for both are covered by the SDK regression. Antigravity closed its server and Codex confirmed the port was free.

## Task 20 — Stellar MCP release

The cross-client checkpoint is `stellar-task20-mcp-stable`. The earlier `stellar-task18-mcp` tag preserves the integration before the Antigravity schema change. See [MCP setup and verification](mcp/README.md) for pairing, permissions and the 33-tool regression. Codex uses an isolated release checkout, temporary loopback Vite on port 3002 and disposable Chrome sessions for verification. Local logs are under node_modules/.cache/t20.
